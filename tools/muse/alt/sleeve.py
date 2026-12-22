"""A36: the ruffles, the red band and the bow of the two sleeves as their own meshes, on a plain arm.

Usage: python sleeve.py turnaround.png fit.glb out.glb --tube             (before reproject.py: plain arm below the parts)
       python sleeve.py turnaround.png --mask mask.png [--mask-add o.png] (their pixels, for reproject.py / bake.py --exclude)
       python sleeve.py turnaround.png in.glb out.glb [--spec sleeve.json] [--seg 168] [--rows 7] [--report r.json]

The generated mesh fuses ruffle, band and bow into one torn lump. The turnaround draws them from the front, the side and
the back, so each gets its shape from two views:
- --tube replaces the arm between two cross-sections by a loft. Its width comes from the front view, its depth from the
  side view, and at both ends it runs into the measured sections of the mesh;
- the ruffles are closed rings around the band (an ellipse across the arm). The upper one stands up along the arm, the
  lower one hangs down; the direction per angle is in the spec, the length is where that direction, seen in the view that
  shows the angle, leaves the dark cloth (upper) or meets the drawn hem (lower);
- a loop of the bow is a strip between its outer outline and the outline of its hole. Front and side view give x and z of
  the same edge; the points are matched by their share of the way from the knot to the tip and back. So the hole stays open;
- colours only from pixels that belong to the part (dark cloth, red ribbon); weights of the nearest arm vertices.
"""
import argparse
import json
import os

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src', nargs='?')
ap.add_argument('out', nargs='?')
ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sleeve.json'))
ap.add_argument('--tube', action='store_true')
ap.add_argument('--mask', default=None)
ap.add_argument('--mask-add', default=None)
ap.add_argument('--seg', type=int, default=168)
ap.add_argument('--rows', type=int, default=7)
ap.add_argument('--thickness', type=float, default=0.8, help='px')
ap.add_argument('--clear', type=float, default=1.2, help='px between the ribbon tails and the sleeve')
ap.add_argument('--colour-power', type=float, default=2)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report', default=None)
args = ap.parse_args()

spec = json.load(open(args.spec))
ref, views = refviews.load(args.ref, mirror=True)
lab = rgb2lab(np.clip(ref, 0, 1))
fv, sv, bv = views['front'], views['side'], views['back']
S = fv['bot'] - fv['top']
H, Wd = ref.shape[:2]
fr = spec['frame']
ax2 = np.array(fr['axis'], float) / np.linalg.norm(fr['axis'])  # down the arm, image coordinates
out2 = np.array([ax2[1], -ax2[0]])  # outwards across the arm

if args.mask:
    im = Image.new('L', (Wd, H))
    d = ImageDraw.Draw(im)
    red = np.zeros((H, Wd), bool)

    def both(poly):  # the polygon on the left arm and its mirror images in the front and the back view
        p = np.array(poly, float)
        q = np.c_[spec['mirror'] - p[:, 0], p[:, 1]]
        b = bv['cx'] + fv['cx']  # front column x of a point is back column b - x
        return [p, q, np.c_[b - p[:, 0], p[:, 1]], np.c_[b - q[:, 0], q[:, 1]]]

    for poly in spec['mask']['front']:
        for p in both(poly):
            d.polygon([tuple(q) for q in p], fill=255)
    tails = [t['side'][0] + t['side'][1][::-1] for t in spec['tails'].values()]
    for poly in spec['mask']['side'] + tails:
        d.polygon([tuple(q) for q in poly], fill=255)
    for x0, y0, x1, y1 in spec['mask']['red']['front']:
        for p in both([[x0, y0], [x1, y1]]):
            a, b = sorted(p[:, 0].astype(int))
            red[y0:y1, a:b + 1] = lab[y0:y1, a:b + 1, 1] > 12
    for x0, y0, x1, y1 in spec['mask']['red']['side']:
        red[y0:y1, x0:x1] = lab[y0:y1, x0:x1, 1] > 12
    m = np.asarray(im) > 0
    m = ndi.binary_dilation(m | red, iterations=2)[:, :Image.open(args.ref).width]
    print('sleeve mask', int(m.sum()), 'px')
    if args.mask_add:
        m |= np.asarray(Image.open(args.mask_add).convert('L')) > 127
    Image.fromarray(m.astype(np.uint8) * 255).save(args.mask)
    raise SystemExit

off = np.array([args.dx, 0, args.dz])
if args.tube:
    mesh = trimesh.load(args.src, force='mesh', process=False)
    BP, BF = np.array(mesh.vertices), np.array(mesh.faces)
else:
    g = Glb(args.src)
    prim = g.mesh('A1 projected body')['primitives'][0]
    BP = np.array(g.view(prim['attributes']['POSITION']), float) + off
fx = {k: refviews.feet_x(views, k, BP) for k in ('front', 'side', 'back')}


def mx(px):
    return (np.asarray(px, float) - fv['cx']) / S + fx['front']


def my(row):
    return (fv['bot'] - np.asarray(row, float)) / S


def mz(px):
    return -((np.asarray(px, float) - sv['cx']) / (sv['bot'] - sv['top']) + fx['side'])


C = np.array([mx(fr['centre'][0]), my(fr['centre'][1]), mz(fr['side'])])
A = np.array([ax2[0], -ax2[1], 0])  # model frame, left arm
E = np.array([out2[0], -out2[1], 0])
Z = np.array([0, 0, 1.0])
mirror_x = 2 * mx(spec['mirror'] / 2)


def flip(P):
    return np.asarray(P) * [-1, 1, 1] + [mirror_x, 0, 0]


def ring_faces(n, m):
    """quads between m rings of n points"""
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij')
    a, b = (i * n + j).ravel(), (i * n + (j + 1) % n).ravel()
    return np.concatenate([np.stack([a, b, b + n], 1), np.stack([a, b + n, a + n], 1)])


def solid(T, closed=True):
    """grid of rows x points (closed around) -> thin closed solid; returns vertices and faces (front sheet first)"""
    m, n = T.shape[:2]
    F0 = ring_faces(n, m)
    N = np.asarray(trimesh.Trimesh(T.reshape(-1, 3), F0, process=False).vertex_normals)
    P = np.vstack([T.reshape(-1, 3), T.reshape(-1, 3) - N * args.thickness / S])
    k, j = n * m, np.arange(n)
    jn, top = (j + 1) % n, (m - 1) * n
    F = np.concatenate([F0, F0[:, ::-1] + k, np.stack([j, jn + k, jn], 1), np.stack([j, j + k, jn + k], 1),
                        np.stack([top + j, top + jn, top + jn + k], 1), np.stack([top + j, top + jn + k, top + j + k], 1)])
    return P, F


def rim(F, ok):
    """longest closed boundary of the faces F through the vertices ok, as vertex numbers"""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    k = np.sort(e, 1) @ [1 << 32, 1]
    _, i, n = np.unique(k, return_index=True, return_counts=True)
    nxt = {}
    e = e[i[n == 1]]
    for p, q in e[ok[e].all(1)]:
        nxt.setdefault(p, []).append(q)
    best = []
    while nxt:
        p0 = p = next(iter(nxt))
        loop = []
        while p in nxt:
            loop.append(p)
            q = nxt[p].pop()
            if not nxt[p]:
                del nxt[p]
            p = q
        if p == p0 and len(loop) > len(best):
            best = loop
    return np.array(best)


def zipper(a, qa, b, qb):
    """triangles between two closed loops a and b (vertex numbers) with their positions qa, qb around the axis"""
    def turned(k, q):  # anticlockwise, from the point nearest to angle 0; angles made monotone
        if (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum() < 0:
            k, q = k[::-1], q[::-1]
        i = int(np.argmin(np.abs(np.arctan2(q[:, 1], q[:, 0]))))
        q = np.roll(q, -i, axis=0)
        g_ = np.maximum.accumulate(np.unwrap(np.arctan2(q[:, 1], q[:, 0])))
        return np.r_[np.roll(k, -i), k[i]], np.r_[g_, max(g_[0] + 2 * np.pi, g_[-1])]

    (a, ga), (b, gb) = turned(a, qa), turned(b, qb)
    i = j = 0
    F = []
    while i < len(a) - 1 or j < len(b) - 1:
        if j == len(b) - 1 or (i < len(a) - 1 and ga[i + 1] < gb[j + 1]):
            F.append([a[i], a[i + 1], b[j]])
            i += 1
        else:
            F.append([a[i], b[j + 1], b[j]])
            j += 1
    return np.array(F)


if args.tube:
    t = spec['tube']
    ts = np.arange(t['t0'], t['t1'] + 0.01, 1.0)
    th = np.arange(96) * 2 * np.pi / 96
    keep = np.ones(len(BF), bool)
    add_v, add_f, n0 = [], [], len(BP)
    for left in (True, False):
        P = BP if left else flip(BP)
        q = (P - C) * S
        tt, u, v = q @ A, q @ E, q[:, 2]
        near = (u > t['reach'][0]) & (u < t['reach'][1]) & (np.abs(v) < t['reach'][1])
        inside = near & (tt > t['t0']) & (tt < t['t1'])
        cu = np.interp(ts, t['t'], (np.array(t['u0']) + t['u1']) / 2)
        hu = np.interp(ts, t['t'], (np.array(t['u1'], float) - t['u0']) / 2)
        side = np.array([t['side0'], t['side1']], float)
        cv = np.interp(ts, t['t'], (mz(side).mean(0) - C[2]) * S)
        hv = np.interp(ts, t['t'], (side[1] - side[0]) / 2)
        up, v0, slope = t['tips']
        tip = near & (tt > t['t0'] - up) & (tt <= t['t0'] + 3) & (-v > v0 + slope * (t['t0'] - tt))
        inside |= tip
        e = 2 / 2.3
        c, s = np.sign(np.cos(th)) * np.abs(np.cos(th)) ** e, np.sign(np.sin(th)) * np.abs(np.sin(th)) ** e
        U, Vv = cu[:, None] + hu[:, None] * c, cv[:, None] + hv[:, None] * s
        for k, ramp in ((0, t['ramp'][0]), (-1, t['ramp'][1])):  # both ends: the section of the mesh itself
            tri = np.stack([tt, u, v], 1)[BF[(near & ~tip)[BF].all(1)]]
            w0 = ts[k]
            tri = tri[(tri[..., 0].min(1) <= w0) & (tri[..., 0].max(1) >= w0)]
            pts = []
            for a, b in ((0, 1), (1, 2), (2, 0)):
                x = tri[(tri[:, a, 0] - w0) * (tri[:, b, 0] - w0) < 0]
                f = ((w0 - x[:, a, 0]) / (x[:, b, 0] - x[:, a, 0]))[:, None]
                pts.append(x[:, a, 1:] * (1 - f) + x[:, b, 1:] * f)
            pts = np.vstack(pts) - [cu[k], cv[k]]
            ang, rad = np.arctan2(pts[:, 1], pts[:, 0]), np.hypot(*pts.T)
            r = np.full(96, np.nan)
            for i in range(96):
                near_a = np.abs((ang - th[i] + np.pi) % (2 * np.pi) - np.pi) < 0.05
                if near_a.any():
                    r[i] = np.median(rad[near_a])
            ok = ~np.isnan(r)
            r = np.interp(np.arange(96), np.nonzero(ok)[0], r[ok], period=96)
            r = ndi.gaussian_filter1d(ndi.median_filter(r, 7, mode='wrap'), 1, mode='wrap')
            w = np.clip(1 - np.abs(ts - w0) / ramp, 0, 1)[:, None]
            w = w * w * (3 - 2 * w)
            U = U * (1 - w) + (cu[k] + r * np.cos(th)) * w
            Vv = Vv * (1 - w) + (cv[k] + r * np.sin(th)) * w
        T = C + (ts[:, None, None] * A + U[..., None] * E + Vv[..., None] * Z) / S
        F = ring_faces(96, len(ts))
        cen = C + (ts[:, None] * A + cu[:, None] * E + cv[:, None] * Z) / S
        n = np.cross(T.reshape(-1, 3)[F[0, 1]] - T.reshape(-1, 3)[F[0, 0]], T.reshape(-1, 3)[F[0, 2]] - T.reshape(-1, 3)[F[0, 0]])
        if n @ (T.reshape(-1, 3)[F[0, 0]] - cen[0]) < 0:
            F = F[:, ::-1]
        T = T.reshape(-1, 3)
        if not left:
            T, F = flip(T), F[:, ::-1]
        drop = inside[BF].any(1) & near[BF].all(1)
        keep &= ~drop
        allv = np.vstack([BP] + add_v + [T])
        for w0, ring in ((ts[0], np.arange(96)), (ts[-1], np.arange(96) + 96 * (len(ts) - 1))):  # close the gaps to the body
            at = near & (np.abs(tt - w0) < up + 4)
            touch = np.zeros(len(BP), bool)
            touch[BF[drop]] = True
            loop = rim(BF[~drop], touch & at)
            at_uv = np.array([np.interp(w0, ts, cu), np.interp(w0, ts, cv)])
            k = int(ring[0] // 96)
            Z_ = zipper(loop, np.stack([u, v], 1)[loop] - at_uv, ring + n0, np.stack([U[k], Vv[k]], 1) - at_uv)
            n = np.cross(allv[Z_[:, 1]] - allv[Z_[:, 0]], allv[Z_[:, 2]] - allv[Z_[:, 0]])
            c = C + (w0 * A + np.interp(w0, ts, cu) * E + np.interp(w0, ts, cv) * Z) / S
            c = c if left else flip(c)
            if (n * (allv[Z_].mean(1) - c)).sum() < 0:
                Z_ = Z_[:, ::-1]
            add_f.append(Z_)
            print('  end', w0, 'rim', len(loop), 'points, gap', round(float(np.abs(tt[loop] - w0).max()), 1), 'px')
        add_v.append(T)
        add_f.append(F + n0)
        n0 += len(T)
        print('arm', 'L' if left else 'R', int(drop.sum()), 'faces replaced by', len(F))
    V, F = np.vstack([BP] + add_v), np.vstack([BF[keep]] + add_f)
    col = np.asarray(mesh.visual.vertex_colors)
    col = np.vstack([col, col[cKDTree(BP).query(np.vstack(add_v))[1]]])
    used = np.unique(F)
    new = np.full(len(V), -1)
    new[used] = np.arange(len(used))
    trimesh.Trimesh(V[used], new[F], vertex_colors=col[used], process=False).export(args.out)
    raise SystemExit

# --- the two ruffles and the band ---------------------------------------------------------------------------------------
th = np.arange(args.seg) * 2 * np.pi / args.seg  # 0 = outer side, 90 degrees = front, 180 = towards the body
cs, sn = np.cos(th), np.sin(th)
deg = np.degrees((th + np.pi) % (2 * np.pi) - np.pi)


def around(table):  # value per angle
    x, y = np.array(table, float).T
    return np.interp(deg if x[0] < 0 else np.abs(deg), x, y)


a, b = np.array(fr['half']) / S
base = C + a * cs[:, None] * E + b * sn[:, None] * Z
nrm = cs[:, None] * E / a + sn[:, None] * Z / b
nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
cloth = (lab[..., 0] < 60) & (lab[..., 1] < 40)


def px_front(P):
    return np.stack([(P[..., 0] - fx['front']) * S + fv['cx'], fv['bot'] - P[..., 1] * S], -1)


def px_back(P):
    return np.stack([bv['cx'] - (P[..., 0] + fx['back']) * S, bv['bot'] - P[..., 1] * S], -1)


def px_side(P):
    return np.stack([sv['cx'] - (P[..., 2] + fx['side']) * S, sv['bot'] - P[..., 1] * S], -1)


def leaves(px, D, lo, hi):
    """length at which the direction D (per angle) leaves the dark cloth in a view"""
    L = np.arange(lo - 3, hi + 0.01, 0.25)
    q = px(base[:, None] + D[:, None] * L[None, :, None] / S)
    dark = ndi.map_coordinates(cloth.astype(float), [q[..., 1] - 0.5, q[..., 0] - 0.5], order=1) > 0.5
    end = np.where(dark.all(1), len(L) - 1, np.argmin(dark, 1))
    return np.clip(L[end], lo, hi)


def meets(px, D, hem, lo, hi):
    """length at which it crosses the drawn hem"""
    o, e = px(base), px(base + D / S)
    d = e - o
    h = np.array(hem, float)
    best = np.full(len(o), np.nan)
    for p, q in zip(h[:-1], h[1:]):
        s = q - p
        det = d[:, 0] * s[1] - d[:, 1] * s[0]
        with np.errstate(all='ignore'):
            t = ((p[0] - o[:, 0]) * s[1] - (p[1] - o[:, 1]) * s[0]) / det
            w = ((p[0] - o[:, 0]) * d[:, 1] - (p[1] - o[:, 1]) * d[:, 0]) / det
        ok = (w >= -1e-6) & (w <= 1 + 1e-6) & (t > 0)
        best = np.where(ok & (np.isnan(best) | (t < best)), t, best)
    return np.clip(np.nan_to_num(best, nan=lo), lo, hi)


def tier(which, left):
    k = spec[which]
    f, puff, pleat = (around(k[q]) for q in ('flare', 'puff', 'pleat'))
    along = -A if which == 'upper' else np.array([0, -1.0, 0])
    D = along + f[:, None] * nrm
    lo, hi = k['limit']
    if which == 'upper':
        lf, lb, ls = (leaves(p, D, lo, hi) for p in ((px_front, px_back, px_side) if left else
                                                     (lambda q: px_front(flip(q)), lambda q: px_back(flip(q)), px_side)))
        w = np.clip((cs - 0.5) / 0.35, 0, 1)
        L = np.where(sn >= 0, lf, lb) * (1 - w) + ls * w
    else:
        L = meets(px_front, D, k['hem'], lo, hi)
    L = ndi.gaussian_filter1d(ndi.median_filter(L, 3, mode='wrap'), 1.2, mode='wrap')
    v = np.linspace(0, 1, args.rows)[:, None]
    wave = 0.6 * np.sin(12 * th + 1.2 * np.sin(3 * th)) + 0.4 * np.sin(19 * th + 1)
    curve = f * L * ((1 - puff) * (0.35 * v + 0.65 * v ** 2) + puff * (1 - (1 - v) ** 2))
    T = base + (along * (L * v)[..., None] + nrm * (curve + pleat * v ** 1.5 * wave)[..., None]) / S
    return T, L


rep = {}


def ruffles(left):
    parts = []  # (kind, vertices, faces, number of front-sheet vertices)
    for which in ('upper', 'lower'):
        T, L = tier(which, left)
        rep['%s %s' % ('L' if left else 'R', which)] = [round(float(q), 1) for q in np.percentile(L, [0, 50, 100])]
        P, F = solid(T)
        if trimesh.Trimesh(P, F, process=False).volume < 0:
            F = F[:, ::-1]
        parts.append(('cloth', P, F, T.shape[0] * T.shape[1]))
    q = np.linspace(0, 2 * np.pi, 9)[:-1]
    P = np.stack([base + (nrm * (1.0 + 0.9 * np.cos(p)) + A * 1.3 * np.sin(p)) / S for p in q]).reshape(-1, 3)
    F = ring_faces(args.seg, 9) % (8 * args.seg)
    if trimesh.Trimesh(P, F, process=False).volume < 0:
        F = F[:, ::-1]
    return parts + [('red', P, F, len(P))]


def polar(P):
    """position along the arm, angle (as px at a radius of 15) and distance from the axis, px"""
    q = (P - C) * S
    return np.stack([q @ A, 15 * np.arctan2(q[:, 2], q @ E)], 1), np.hypot(q @ E, q[:, 2])


def heights(tris):
    """distance of the cloth from the axis of the arm: search tree over (along, around) and the distances"""
    bary = np.array([[i, j, 8 - i - j] for i in range(9) for j in range(9 - i)]) / 8
    at, r = polar((bary @ np.vstack([q[np.linalg.norm(q.mean(1) - C, axis=1) < 60 / S] for q in tris])).reshape(-1, 3))
    at, r = at[r < 30], r[r < 30]
    turn = 30 * np.pi
    return cKDTree(np.vstack([at, at + [0, turn], at - [0, turn]])), np.tile(r, 3)


# --- the bow ------------------------------------------------------------------------------------------------------------
def way(p, tip_from, n):
    """n points along an open polyline from the knot to its farthest point and back"""
    p = np.array(p, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    i = int(np.argmax(np.linalg.norm(p - tip_from, axis=1)))
    q = np.r_[np.linspace(0, s[i], n // 2, endpoint=False), np.linspace(s[i], s[-1], n - n // 2)]
    return np.stack([np.interp(q, s, c) for c in p.T], 1)


def edge(front, side, n, loop):
    if loop:
        f, s = way(front, spec['knot']['front'][:2], n), way(side, spec['knot']['side'][:2], n)
    else:
        f, s = (np.stack([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, 200), c) for c in even(p).T], 1) for p in (front, side))
    e = np.stack([mx(f[:, 0]), my((f[:, 1] + s[:, 1]) / 2 + spec['bow_dy']), mz(s[:, 0])], 1)
    return ndi.gaussian_filter1d(e, 1.0, axis=0, mode='nearest')


def even(p):
    p = np.array(p, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, s[-1], 200), s, c) for c in p.T], 1)


def lift(T, under):
    """push the grid T (length x width) away from the arm where it is closer than --clear to the cloth under it"""
    tree, r = under
    at, d = polar(T.reshape(-1, 3))
    top = np.array([r[i].max() if i else 0 for i in tree.query_ball_point(at, 1.5)])
    push = np.clip(top + args.clear - d, 0, None).reshape(T.shape[:2])
    push = ndi.gaussian_filter(np.maximum(push, ndi.grey_dilation(push, (3, 3))), (1.5, 1), mode='nearest')
    q = (T - C) @ np.stack([E, Z]).T
    return T + (q / np.linalg.norm(q, axis=2, keepdims=True) * push[..., None] / S) @ np.stack([E, Z])


def strip(e0, e1, belly, under):
    """thin closed solid between two edges; belly bends it so that it does not look like cardboard"""
    v = np.linspace(0, 1, 6)
    T = e0[:, None] * (1 - v)[None, :, None] + e1[:, None] * v[None, :, None]
    drawn, T = T, lift(T, under)
    m, n = T.shape[:2]
    g_ = np.arange(m * n).reshape(m, n)
    F0 = np.concatenate([np.stack([g_[:-1, :-1], g_[1:, :-1], g_[1:, 1:]], -1).reshape(-1, 3),
                         np.stack([g_[:-1, :-1], g_[1:, 1:], g_[:-1, 1:]], -1).reshape(-1, 3)])
    N = np.asarray(trimesh.Trimesh(T.reshape(-1, 3), F0, process=False).vertex_normals).reshape(m, n, 3)
    if (N * (T - C)).sum() < 0:
        F0, N = F0[:, ::-1], -N
    T = T + N * (belly * np.sin(np.pi * v))[None, :, None] / S
    P = np.vstack([T.reshape(-1, 3), (T - N * args.thickness / S).reshape(-1, 3)])
    rim = np.r_[g_[:, 0], g_[-1, 1:], g_[-2::-1, -1], g_[0, -2:0:-1]]
    p, q, k = rim, np.roll(rim, -1), m * n
    F = np.concatenate([F0, F0[:, ::-1] + k, np.stack([p, p + k, q], 1), np.stack([q, p + k, q + k], 1)])
    t = trimesh.Trimesh(P, F, process=False)
    if not t.is_winding_consistent:
        F = np.concatenate([F0, F0[:, ::-1] + k, np.stack([p, q, p + k], 1), np.stack([q, q + k, p + k], 1)])
    if trimesh.Trimesh(P, F, process=False).volume < 0:
        F = F[:, ::-1]
    return P, F, np.vstack([drawn.reshape(-1, 3)] * 2)


def ribbon(under, left):
    """loops, tails and knot of the bow: (kind, vertices, faces, the same vertices where they are drawn)"""
    parts = []
    for lo in spec['loops'].values():
        parts.append(('red', *strip(edge(lo['front'], lo['side'], 48, True), edge(lo['front_hole'], lo['side_hole'], 48, True), 0.6, under)))
    for ta in spec['tails'].values():
        fr_ = ta['front'] if left else ta.get('front_right', ta['front'])
        parts.append(('red', *strip(*(edge(fr_[i], ta['side'][i], 32, False) for i in (0, 1)), 0.8, under)))
    kx, ky, krx, kry = spec['knot']['front']
    sx, sy, srx, _ = spec['knot']['side']
    ball = trimesh.creation.icosphere(subdivisions=2)
    P = ball.vertices * [krx / S, kry / S, srx / S] + [mx(kx), my((ky + sy) / 2 + spec['bow_dy']), mz(sx)]
    return parts + [('red', P, np.array(ball.faces), P)]


# --- both arms, colours, weights ----------------------------------------------------------------------------------------
own = dict(cloth=(lab[..., 0] < 58) & (lab[..., 1] < 12), red=(lab[..., 1] > 22) & (lab[..., 0] < 62) & (lab[..., 0] > 24))
own['cloth'] = ndi.binary_erosion(own['cloth'])
tree = cKDTree(BP)
J0 = np.array(g.view(prim['attributes']['JOINTS_0']))
W0 = np.array(g.view(prim['attributes']['WEIGHTS_0']), float)
out = {False: [], True: []}
Fb = np.array(g.view(prim['indices'])).reshape(-1, 3)
for left in (True, False):
    parts = ruffles(left)
    bow_from = len(parts)
    _, P, F, n = parts[1]  # the bow lies on the sleeve and the lower ruffle
    under = heights([(BP if left else flip(BP))[Fb], P[F[(F < n).all(1)]]])
    parts += ribbon(under, left)
    meshes = [trimesh.Trimesh(P if left else flip(P), F if left else F[:, ::-1], process=False) for _, P, F, _ in parts]
    drawn = [trimesh.Trimesh(n if left else flip(n), m.faces, process=False) for (_, _, _, n), m in zip(parts[bow_from:], meshes[bow_from:])]
    where = tree.query(C if left else flip(C), 200)[1]
    for i, ((kind, P, F, n), m) in enumerate(zip(parts, meshes)):
        vv = {k: dict(views[k], sample=own[kind] & views[k]['sample']) for k in views}
        if i < bow_from:
            c, w = refviews.gather(ref, vv, m.vertices, np.asarray(m.vertex_normals), meshes, BP, args.colour_power, graze=0.1)
        else:  # the bow takes its colours where it is drawn, not where lift() put it
            Q = n if left else flip(n)
            c, w = refviews.gather(ref, vv, Q, np.asarray(m.vertex_normals), drawn, BP, args.colour_power, graze=0.1)
        known = w > 1e-4
        c = c / np.maximum(w, 1e-9)[:, None]
        e = m.edges_unique
        kf, acc = known.astype(float), c * known[:, None]
        while (kf == 0).any() and kf.any():
            sm, cnt = np.zeros_like(acc), np.zeros(len(kf))
            for p, q in ((0, 1), (1, 0)):
                np.add.at(sm, e[:, p], acc[e[:, q]] * kf[e[:, q], None])
                np.add.at(cnt, e[:, p], kf[e[:, q]])
            new = (kf == 0) & (cnt > 0)
            if not new.any():
                break
            acc[new] = sm[new] / cnt[new, None]
            kf[new] = 1
        rep['%s %d %s' % ('L' if left else 'R', i, kind)] = round(float(known.mean()), 2)
        # rigid on the arm: the mean weights of the arm around the band
        joint = np.zeros(256)
        np.add.at(joint, J0[where].ravel(), W0[where].ravel())
        top = np.argsort(-joint)[:4]
        w4 = joint[top] / joint[top].sum()
        out[i >= bow_from].append((m.vertices, np.array(m.faces), np.clip(acc, 0, 1), np.tile(top, (len(P), 1)), np.tile(w4, (len(P), 1))))
for bow, name in ((False, spec['name']), (True, spec['bow_name'])):
    n0, F = 0, []
    for o in out[bow]:
        F.append(o[1] + n0)
        n0 += len(o[0])
    P, Cc, J, W = (np.vstack([o[k] for o in out[bow]]) for k in (0, 2, 3, 4))
    g.add_mesh(name, P - off, np.vstack(F), Cc, J, W, 'A1 projected body')
    rep[name] = dict(vertices=len(P), faces=int(sum(len(f) for f in F)))
g.save(args.out)
print('sleeve', json.dumps(rep))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
