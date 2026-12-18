"""A16: per-face view selection for the turnaround bake (Lempitsky & Ivanov 2007, Waechter et al. 2014 style).

bake.py normally gives each texel the facing**power weighted average of the views that see it. Where the model and
the drawings are not registered (generated frills, fingers fused to the skirt), two views disagree and the average
mixes them. Here each face takes one view (or none: the vertex-colour fallback) by alpha-expansion on a Potts MRF
over the face adjacency graph (data cost 1 - mean texel weight, seam cost lam x shared edge length / mean), so
neighbouring texels come from the same picture; labels are softened across seams through the vertices.
gather_views can also drop points near occlusion edges (guard band). Needs PyMaxflow only for select().
Result on Kurumi (art/muse/alt/kurumi-a16): sharper in the views used, not better in a held-out view.
"""
import numpy as np
from scipy import ndimage as ndi

import refviews


def gather_views(ref, views, P, N, occluders, reg_points, power=4, graze=0.25, ss=2, tol=0.004, guard=0, gdepth=0.02):
    """refviews.gather split per view: {k: (colour, weight)}. guard > 0 also drops points within `guard` reference
    pixels of a surface nearer than the point by more than gdepth (occlusion edges, where misregistration paints the
    occluder onto what lies behind it)."""
    H, W = ref.shape[:2]
    out = {}
    for k in [k for k in refviews.ORDER if k in views]:
        fx = refviews.feet_x(views, k, reg_points)
        px, py, z = refviews.to_px(views, k, P, fx)
        zb = refviews.zbuffer(views, k, fx, occluders, (H, W), ss)
        ix = np.clip((px * ss).astype(int), 0, zb.shape[1] - 1)
        iy = np.clip((py * ss).astype(int), 0, zb.shape[0] - 1)
        near = ndi.minimum_filter(zb, size=3)  # as refviews.gather
        vis = z >= near[iy, ix] - tol
        if guard > 0:
            far = ndi.maximum_filter(zb, size=2 * int(round(guard * ss)) + 1)
            vis &= far[iy, ix] <= z + gdepth
        facing = N @ refviews.toward(k)
        w = np.where(vis & (facing > graze), np.clip(facing, 0, 1) ** power, 0)
        w *= views[k]['sample'][np.clip(py.astype(int), 0, H - 1), np.clip(px.astype(int), 0, W - 1)]
        if 'gain' in views[k]:
            w = w * views[k]['gain']  # refviews.load(mirror_gain=...)
        out[k] = (refviews.bilinear(ref, px, py), w)
    return out


def face_edges(F, V):
    """Pairs of faces sharing an edge, and the shared edge lengths."""
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    fid = np.tile(np.arange(len(F)), 3)
    key = e[:, 0].astype(np.int64) * (len(V) + 1) + e[:, 1]
    o = np.argsort(key, kind='stable')
    key, fid, e = key[o], fid[o], e[o]
    same = key[1:] == key[:-1]
    a, b = fid[:-1][same], fid[1:][same]
    length = np.linalg.norm(V[e[:-1][same, 0]] - V[e[:-1][same, 1]], axis=1)
    keep = a != b
    return a[keep], b[keep], length[keep]


def aexpansion(D, ea, eb, ew, sweeps=4):
    """Minimise sum_f D[f, l_f] + sum_edges ew [l_a != l_b] by alpha-expansion (Boykov, Veksler & Zabih 2001)."""
    import maxflow
    n, L = D.shape
    lab = D.argmin(1)

    def energy(lab):
        return D[np.arange(n), lab].sum() + (ew * (lab[ea] != lab[eb])).sum()

    E = energy(lab)
    for _ in range(sweeps):
        changed = False
        for al in range(L):
            g = maxflow.Graph[float]()
            nodes = g.add_nodes(n)
            # x = 1 (sink side): take alpha; x = 0: keep. Pairwise E(x_a, x_b) with E(1, 1) = 0 written as
            # A + (C - A) x_a - C x_b + (B + C - A)(1 - x_a) x_b (Kolmogorov & Zabih 2004)
            c1 = D[:, al].copy()
            c0 = D[np.arange(n), lab].copy()
            la, lb = lab[ea], lab[eb]
            A, B, C = ew * (la != lb), ew * (la != al), ew * (al != lb)
            for idx, t in ((ea, C - A), (eb, -C)):
                np.add.at(c1, idx, np.maximum(t, 0))
                np.add.at(c0, idx, np.maximum(-t, 0))
            pw = B + C - A
            g.add_grid_tedges(nodes, c1, c0)
            m = pw > 1e-12
            g.add_edges(ea[m], eb[m], pw[m], np.zeros(m.sum()))
            g.maxflow()
            new = np.where(g.get_grid_segments(nodes), al, lab)
            En = energy(new)
            if En < E - 1e-9:
                lab, E, changed = new, En, True
        if not changed:
            break
    return lab, E


def select(face, F, V, per_view, blend=0.05, lam=0.05, sweeps=4):
    """Label per face: 0 = none (fallback colour), 1.. = the views of per_view in order. face: face id per texel."""
    keys = list(per_view)
    nf = len(F)
    cnt = np.maximum(np.bincount(face, minlength=nf), 1)
    Q = np.stack([np.bincount(face, per_view[k][1], minlength=nf) / cnt for k in keys], 1)
    D = np.c_[np.full(nf, 1 - blend), 1 - Q]
    D[:, 1:][Q <= 0] = 1.0 + 1e-3
    ea, eb, el = face_edges(F, V)
    lab, E = aexpansion(D, ea, eb, lam * el / el.mean(), sweeps)
    names = ['none'] + keys
    return lab, keys, dict(energy=round(float(E), 2), seams=int((lab[ea] != lab[eb]).sum()), edges=len(ea),
                           share={names[i]: round(float((lab == i).mean()), 4) for i in range(len(names))})


def soft_labels(F, nv, lab, L):
    """Per-vertex label distribution: the mean one-hot label of the incident faces."""
    oh = np.eye(L)[lab]
    vs = np.zeros((nv, L))
    vc = np.zeros(nv)
    for j in range(3):
        np.add.at(vs, F[:, j], oh)
        np.add.at(vc, F[:, j], 1)
    return vs / np.maximum(vc, 1)[:, None]


def texels(fw, bary, per_view, fallback, lab, keys, nv, F, blend):
    """Texel colours from the selected views: sum_k a_k w_k c_k + blend a_none f over the same weights, where a is the
    texel's interpolated vertex label distribution. Texels with no weight left keep None (caller's blend)."""
    vl = soft_labels(F, nv, lab, len(keys) + 1)
    a = (vl[fw] * bary[..., None]).sum(1)
    num = fallback * (blend * a[:, :1])
    den = blend * a[:, 0].copy()
    for j, k in enumerate(keys):
        c, w = per_view[k]
        num += c * (a[:, j + 1] * w)[:, None]
        den += a[:, j + 1] * w
    ok = den > 1e-6
    return num, den, ok
