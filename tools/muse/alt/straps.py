"""A32: model the two shoulder straps (flat band and standing lace ruffle) as their own mesh.

Usage: python straps.py turnaround.png in.glb out.glb [--spec straps.json] [--arch 0.001] [--pleat 0.0015]
       [--pleat-length 0.0065] [--band 0.3] [--thickness 0.0008] [--clearance 0.003] [--max-tuck 0.009]
       [--tuck-radius 0.012] [--passes 1] [--sink 0] [--report r.json]
       python straps.py turnaround.png in.glb --mask mask.png [--mask-add other.png]

The turnaround draws a narrow band over each shoulder with a pleated ruffle along its outer edge. In the A1 mesh the
strap is fused with the shoulder, so it is flat paint with torn edges. Here:
- both edges of the strap are curves from the drawing: x per pixel row from the front and the back view (dark run around
  a seed, so the ruffle keeps its drawn scallops), z from the side view, which shows the strap as a band 5-9 px wide: the
  cloth is tilted, its outer edge lies nearer to the arm. Over the shoulder the edges run at the height drawn in front;
- the outer part (--band = the share of the flat band) gets uneven pleats of --pleat. The cloth is a thin closed solid
  (--thickness), so it also shows from below;
- vertex colours (unlit) are the drawing itself: front rows in front, back rows behind. The crest, which no view shows,
  repeats the rows next to it mirrored;
- weights: the nearest body vertex below the strap, one set per cross-section, so it cannot shear;
- the body gives way: where its surface is above the strap (rays from an axis inside the shoulder) it moves inwards to
  --clearance below it, fading out over --tuck-radius. Where that takes more than --max-tuck (at the top of the bust) the
  strap runs over the body instead. --passes measures the moved body again and tucks what still stands above.
--mask writes the drawn strap pixels, for reproject.py / bake.py --exclude: the body bake must not paint them on the skin.
"""
import argparse
import json
import os
import struct

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out', nargs='?')
ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'straps.json'))
ap.add_argument('--arch', type=float, default=0.001, help='outward bulge of the ruffle')
ap.add_argument('--clearance', type=float, default=0.003)
ap.add_argument('--max-tuck', type=float, default=0.009, help='0 = leave the body')
ap.add_argument('--thickness', type=float, default=0.0008)
ap.add_argument('--pleat', type=float, default=0.0015)
ap.add_argument('--pleat-length', type=float, default=0.0065)
ap.add_argument('--band', type=float, default=0.3)
ap.add_argument('--tuck-radius', type=float, default=0.012)
ap.add_argument('--passes', type=int, default=1, help='measure and tuck again (A33 uses 3)')
ap.add_argument('--sink', type=int, default=0, help='rows the front end goes on behind the lace (A35 uses 6)')
ap.add_argument('--axis', type=float, nargs=2, default=[-0.02, 0.765], metavar=('Z', 'Y'), help='axis of the rays')
ap.add_argument('--columns', type=int, default=13)
ap.add_argument('--step', type=float, default=0.0008, help='distance of the cross-sections')
ap.add_argument('--dark', type=float, default=58, help='CIELAB L* below which a pixel belongs to the strap')
ap.add_argument('--box-dark', type=float, default=72, help='the same in the boxes of the mask (skin there is above 80)')
ap.add_argument('--grow', type=int, default=2, help='dilation of the mask, px')
ap.add_argument('--mask', default=None)
ap.add_argument('--mask-add', default=None)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report', default=None)
args = ap.parse_args()
spec = json.load(open(args.spec))
ref, views = refviews.load(args.ref)
light = rgb2lab(np.clip(ref, 0, 1))[..., 0]
dark = light < args.dark


def edges(k, side):
    """rows, inner and outer edge (px) of the strap in view k; the inner edge is the straight line of the spec"""
    r0, r1 = spec[k]['rows']
    seed, slope = spec[k][side]
    rows = np.arange(r0, r1 + 1)
    i0, i1 = spec[k][side + '_inner']
    inner = i0 + (i1 - i0) * (rows - r0) / (r1 - r0)
    out = 1 if (k == 'front') == (side == 'L') else -1  # image direction from the neck to the arm
    outer = []
    for r in rows:
        x = int(round(seed + slope * (r - r0)))
        while dark[r, x]:
            x += out
        outer.append(x + (out < 0))
    return rows, inner, ndi.median_filter(np.array(outer, float), 3)


if args.mask:
    m = np.zeros(dark.shape, bool)
    for k in ('front', 'back'):
        for side in 'RL':
            for r, a, b in zip(*edges(k, side)):
                m[r, int(min(a, b)) - 1:int(np.ceil(max(a, b))) + 1] = True
    for x0, y0, x1, y1 in spec['boxes']:
        m[y0:y1, x0:x1] |= light[y0:y1, x0:x1] < args.box_dark
    m = ndi.binary_dilation(m, iterations=args.grow)
    print('strap mask', int(m.sum()), 'px')
    if args.mask_add:
        m |= np.asarray(Image.open(args.mask_add).convert('L')) > 127
    Image.fromarray(m.astype(np.uint8) * 255).save(args.mask)
    raise SystemExit

raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = bytearray(raw[28 + jl:28 + jl + struct.unpack('<I', raw[20 + jl:24 + jl])[0]])
NAME = spec['name']
assert not any(me['name'] == NAME for me in d['meshes']), 'the input already has ' + NAME


def view(i, mem=None):
    """strided view of an accessor, on a copy of buf or on mem"""
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.lib.stride_tricks.as_strided(
        np.frombuffer(bytes(buf) if mem is None else mem, dt, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)),
        (a['count'], n), (bv.get('byteStride', 0) or dt.itemsize * n, dt.itemsize))


def add(arr, target, bounds=False):
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=target))
    buf.extend(arr.tobytes())
    ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if bounds:
        acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


off = np.array([args.dx, 0, args.dz])
body = [p for me in d['meshes'] if me['name'] == 'A1 projected body' for p in me['primitives']]
BP = [np.array(view(p['attributes']['POSITION']), float) + off for p in body]
BF = [np.array(view(p['indices'])).reshape(-1, 3).astype(int) for p in body]
fx = {k: refviews.feet_x(views, k, BP[0]) for k in views}
cz, cy = args.axis
tri = np.concatenate([P[F] for P, F in zip(BP, BF)])
tri = tri[(tri[..., 1].min(1) > cy - 0.09) & (np.abs(tri[..., 0]).max(1) < 0.09)]


def to_x(k, px):
    v = views[k]
    return ((px - v['cx']) / (v['bot'] - v['top']) + fx[k]) * (-1 if k == 'back' else 1)


def surface(phi, x, reach=0.075, tri=tri):
    """distance from the axis to the outermost body surface at angle phi (0 = +z, 90 degrees = up), per ray"""
    dz, dy = np.cos(phi), np.sin(phi)
    rho = np.full(len(x), np.nan)
    A, E1, E2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    for i in range(len(x)):
        D = np.array([0, dy[i], dz[i]])
        h = np.cross(D, E2)
        det = np.einsum('ij,ij->i', E1, h)
        det = np.where(np.abs(det) < 1e-14, 1e-14, det)
        s = np.array([x[i], cy, cz]) - A
        u = np.einsum('ij,ij->i', s, h) / det
        q = np.cross(s, E1)
        v = q @ D / det
        t = np.einsum('ij,ij->i', E2, q) / det
        ok = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 0) & (t < reach)
        if ok.any():
            rho[i] = t[ok].max()
    return rho


def fill(a, sigma):
    """fill gaps along axis 0 and smooth (median, then Gaussian) along the strap"""
    a = a.copy()
    i = np.arange(len(a))
    for c in range(a.shape[1]):
        ok = ~np.isnan(a[:, c])
        a[:, c] = np.interp(i, i[ok], a[ok, c])
    a = ndi.median_filter(a, (9, 3), mode='nearest')
    return ndi.gaussian_filter(a, (sigma, 0.7), mode='nearest')


rep, V, F, C, J, W, base_pts, base_dir, cloth, left = {}, [], [], [], [], [], [], [], [], []
bw = view(body[0]['attributes']['WEIGHTS_0']).astype(float)
bj = np.array(view(body[0]['attributes']['JOINTS_0']))
if d['accessors'][body[0]['attributes']['WEIGHTS_0']].get('normalized'):
    bw = bw / bw.sum(1, keepdims=True)
tree = cKDTree(BP[0])
sv = np.linspace(0, 1, args.columns)
m = len(sv)
pxs = 1 / (views['front']['bot'] - views['front']['top'])


def resample(a, arc, u):
    return np.stack([np.interp(u, arc, c) for c in a.reshape(len(a), -1).T], 1).reshape((len(u),) + a.shape[1:])


for side in 'RL':
    # both edges as 3-D curves: x from the front and back rows, z from the side view, over the crest a low arch
    E, rows_, half = [], [], []
    for k in ('front', 'back'):
        r, ei, eo = edges(k, side)
        sd = np.array(spec['side_' + k], float)
        e = np.stack([np.stack([to_x(k, ex), (views[k]['bot'] - r - 0.5) * pxs, -to_x('side', np.interp(r, sd[:, 0], sd[:, c]))], 1)
                      for ex, c in ((ei, 1), (eo, 2))], 1)
        if k == 'front' and args.sink:  # straight on at the slope of the last rows; the width stays
            go = (e[-1] - e[-5]) / 4 * [0, 1, 1]
            e = np.concatenate([e, e[-1] + go * np.arange(1, args.sink + 1)[:, None, None]])
        E.append(e[::-1] if k == 'front' else e)
        rows_.append((r, ei, eo))
    a, b = E[0][-1], E[1][0]
    t = np.linspace(0, 1, 42)[1:-1, None, None]
    arch = a * (1 - t) + b * t
    ytop = (views['front']['bot'] - np.array(spec['crest'])) * pxs
    h = np.sin(np.pi * t[..., 0]) ** 0.5
    arch[..., 1] = np.minimum(a[:, 1], b[:, 1]) * (1 - h) + np.maximum(ytop, np.minimum(a[:, 1], b[:, 1])) * h
    e = np.concatenate([E[0], arch, E[1]])
    nf, nb = len(E[0]), len(E[1])
    e = ndi.gaussian_filter1d(e, 1.5, axis=0, mode='nearest')
    e[:nf - 2, :, 0], e[len(e) - nb + 2:, :, 0] = E[0][:-2, :, 0], E[1][2:, :, 0]  # keep the drawn scallops
    c = e.mean(1)
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    n = int(arc[-1] / args.step) + 1
    u = np.linspace(0, arc[-1], n)
    uf, ub = arc[nf - 1], arc[len(e) - nb]
    e = resample(e, arc, u)
    S = e[:, :1] * (1 - sv)[None, :, None] + e[:, 1:] * sv[None, :, None]  # the flat strap
    # the body surface below it, along the rays from the axis. Where the body would have to give way by more than
    # --max-tuck (the A1 bust starts higher than drawn) the strap runs over it instead
    ph, rs = np.arctan2(S[..., 1] - cy, S[..., 2] - cz), np.hypot(S[..., 1] - cy, S[..., 2] - cz)
    ph = np.where(ph < -np.pi / 2, ph + 2 * np.pi, ph)
    rb = fill(surface(ph.ravel(), S[..., 0].ravel()).reshape(n, m), 5)
    dirs = np.stack([np.zeros_like(ph), np.sin(ph), np.cos(ph)], -1)
    up = np.maximum(rb - rs + args.clearance - args.max_tuck, 0)
    up = ndi.gaussian_filter(ndi.maximum_filter(up, (7, 3)), (4, 1), mode='nearest')
    S, rs = S + dirs * up[..., None], rs + up
    N = np.cross(np.gradient(S, axis=0), np.gradient(S, axis=1))
    N = ndi.gaussian_filter(N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-12), (4, 1, 0), mode='nearest')
    N /= np.linalg.norm(N, axis=2, keepdims=True)
    N *= np.sign((N * (S - [0, cy, cz])[..., :] * [0, 1, 1]).sum(2).mean())  # away from the shoulder
    t = np.clip((sv - args.band) / (1 - args.band), 0, 1)
    end = np.clip(np.minimum(u, u[-1] - u) / 0.006, 0, 1)[:, None]  # both ends sink into the lace
    w = 2 * np.pi * u / args.pleat_length
    wave = 0.7 * np.sin(w + 0.9 * np.sin(0.37 * w)) + 0.3 * np.sin(1.62 * w + 1)  # uneven pleats
    H = end * (args.arch * np.sin(np.pi * t) + args.pleat * t * wave[:, None]) - 0.002 * (1 - end)
    P = S + N * H[..., None]
    Q = P - N * args.thickness
    # colours: the drawing at the same row and share of the width, half a pixel inside its edges; the crest repeats the
    # rows next to it mirrored
    col = []
    for (rows, ei, eo), rr in ((rows_[0], rows_[0][0][0] + np.abs(uf - u) / pxs), (rows_[1], rows_[1][0][0] + np.abs(u - ub) / pxs)):
        if rows is rows_[0][0]:
            rr = np.where(u < uf, (views['front']['bot'] - e[:, 0, 1] / pxs), rr)
        else:
            rr = np.where(u > ub, (views['back']['bot'] - e[:, 0, 1] / pxs), rr)
        rr = np.clip(rr, rows[0] + 0.5, rows[-1] + 0.5)
        a, b = np.interp(rr - 0.5, rows, ei), np.interp(rr - 0.5, rows, eo)
        s = np.sign(b - a)
        a, b = a + s * 0.7, b - s * 0.7
        px = a[:, None] * (1 - sv) + b[:, None] * sv
        col.append(refviews.bilinear(ref, px.ravel(), np.repeat(rr, m)).reshape(n, m, 3))
    c = np.where((u < (uf + ub) / 2)[:, None, None], col[0], col[1])
    nn = tree.query(S[:, int(0.3 * m)])[1]
    g = np.arange(n * m).reshape(n, m)
    f = np.concatenate([np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:]], -1).reshape(-1, 3),
                        np.stack([g[:-1, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 3)])
    rim = np.r_[g[:, 0], g[-1, 1:], g[-2::-1, -1], g[0, -2:0:-1]]  # closed outline; the cloth is a thin solid
    a, b, k = rim, np.roll(rim, -1), n * m
    f = np.concatenate([f, f[:, ::-1] + k, np.stack([a, a + k, b], 1), np.stack([b, a + k, b + k], 1)])
    if trimesh.Trimesh(np.vstack([P.reshape(-1, 3), Q.reshape(-1, 3)]), f, process=False).volume < 0:
        f = f[:, ::-1]  # outward
    F.append(f + sum(len(v) for v in V))
    V.append(np.vstack([P.reshape(-1, 3), Q.reshape(-1, 3)]))
    C.append(np.tile(c.reshape(-1, 3), (2, 1)))
    J.append(np.tile(np.repeat(bj[nn], m, 0), (2, 1)))
    W.append(np.tile(np.repeat(bw[nn], m, 0), (2, 1)))
    need = np.clip(rb - rs + args.clearance, 0, args.max_tuck)
    need = ndi.gaussian_filter(ndi.maximum_filter(need, (5, 3)), (3, 1), mode='nearest')
    base_pts.append((np.stack([S[..., 0], np.full_like(ph, cy), np.full_like(ph, cz)], -1) + dirs * rb[..., None]).reshape(-1, 3))
    base_dir.append((dirs * need[..., None]).reshape(-1, 3))
    cloth.append((S, ph, rs, dirs))
    over = (rb - rs)[(u > 0.006) & (u < u[-1] - 0.006)]
    rep[side] = dict(length=round(float(u[-1]), 4), sections=n, body_above_strap=[round(float(q), 4) for q in np.percentile(over, [0, 25, 50, 75, 100])],
                     tuck_max=round(float(need.max()), 4), strap_raised_max=round(float(up.max()), 4))

if args.max_tuck > 0:
    t2 = cKDTree(np.vstack(base_pts))
    D = np.vstack(base_dir)
    TP = BP
    for step in range(args.passes):
        moved = []
        for P in TP:
            dist, j = t2.query(P)
            w = np.clip(1 - dist / args.tuck_radius, 0, 1)
            w = w * w * (3 - 2 * w)
            moved.append(P - D[j] * w[:, None])
        TP = moved
        if step + 1 < args.passes:  # what still stands above the strap: faces are larger than the strap is wide
            tri2 = np.concatenate([P[F] for P, F in zip(TP, BF)])
            tri2 = tri2[(tri2[..., 1].min(1) > cy - 0.09) & (np.abs(tri2[..., 0]).max(1) < 0.09)]
            D, pts = [], []
            for S, ph, rs, dirs in cloth:
                rb = surface(ph.ravel(), S[..., 0].ravel(), tri=tri2).reshape(ph.shape)
                need = np.nan_to_num(np.clip(rb - rs + args.clearance, 0, args.max_tuck))
                need = ndi.gaussian_filter(ndi.maximum_filter(need, 3), 1, mode='nearest')
                D.append((dirs * need[..., None]).reshape(-1, 3))
                pts.append((np.stack([S[..., 0], np.full_like(ph, cy), np.full_like(ph, cz)], -1)
                            + dirs * np.where(np.isnan(rb), rs, rb)[..., None]).reshape(-1, 3))
            D, t2 = np.vstack(D), cKDTree(np.vstack(pts))
            left.append(round(float(np.linalg.norm(D, axis=1).max()), 4))
    mem = bytearray(buf)
    for p, P in zip(body, TP):
        arr = view(p['attributes']['POSITION'], mem)
        arr[:] = (P - off).astype('<f4')
        a = d['accessors'][p['attributes']['POSITION']]
        a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    buf = bytearray(bytes(mem))
    if left:
        rep['still_to_tuck_after_pass'] = left

P, F, C = np.vstack(V), np.vstack(F), np.clip(np.vstack(C), 0, 1)
C = np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4)
N = np.asarray(trimesh.Trimesh(P, F, process=False).vertex_normals)
W = np.vstack(W)
W = (W / W.sum(1, keepdims=True)).astype('<f4')
d['materials'].append({'name': NAME, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}},
                       'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0,
                                                'roughnessFactor': 1}})
prim = dict(attributes=dict(POSITION=add((P - off).astype('<f4'), 34962, True), NORMAL=add(N.astype('<f4'), 34962),
                            COLOR_0=add(np.c_[C, np.ones(len(P))].astype('<f4'), 34962),
                            JOINTS_0=add(np.vstack(J).astype('u1'), 34962), WEIGHTS_0=add(W, 34962)),
            indices=add(F.astype('<u4').ravel(), 34963), material=len(d['materials']) - 1)
d['meshes'].append(dict(name=NAME, primitives=[prim]))
bn = next(i for i, n in enumerate(d['nodes']) if 'mesh' in n and d['meshes'][n['mesh']]['name'] == 'A1 projected body')
d['nodes'].append(dict(name=NAME, mesh=len(d['meshes']) - 1, skin=d['nodes'][bn].get('skin', 0)))
parent = next((n for n in d['nodes'] if bn in n.get('children', [])), None)
(parent['children'] if parent else d['scenes'][d.get('scene', 0)]['nodes']).append(len(d['nodes']) - 1)
print('%s: %d vertices, %d faces' % (NAME, len(P), len(F)), json.dumps(rep))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
buf.extend(bytes(-len(buf) % 4))
d['buffers'] = [dict(byteLength=len(buf))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print(args.out)
