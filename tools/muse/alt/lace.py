"""A34: model the scalloped lace along the top of the corset as its own mesh.

Usage: python lace.py turnaround.png in.glb out.glb [--spec lace.json] [--seg 480] [--rows 9] [--pleat 0.0008]
       [--thickness 0.0008] [--clearance 0.003] [--lean 0.003] [--overlap 0.001] [--hem H]
       [--turn A B] [--report r.json]
       python lace.py turnaround.png in.glb --mask mask.png [--mask-add other.png]

The turnaround draws a lace edge that stands up from the corset all around: over the cups, down under the arms, level
across the back. In the A1 mesh it is fused with the bust, whose top is nearly level: the front view paints 8 px of lace
over 20 px of depth, the side view adds the chest seen edge-on, and from 45 degrees both turn into grey smears. Here:
- the lace is a closed ring around the torso. Per angle its lower edge is the drawn seam and its upper edge the drawn
  scallops (rows from the front, side and back view, chosen by where the surface faces);
- the lower edge lies on the body (rays from an axis inside the torso, first hit, so the arms do not count); the lace
  stands straight up from it, as the side view shows, or follows the body where that is wider;
- a thin closed solid with small pleats; vertex colours (unlit) only from lace pixels; weights: the body vertex next to
  the lower edge, one set per cross-section.
--mask writes the lace pixels of all three views for reproject.py / bake.py --exclude. Run before straps.py.
"""
import argparse
import json
import os

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out', nargs='?')
ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lace.json'))
ap.add_argument('--seg', type=int, default=480)
ap.add_argument('--rows', type=int, default=9)
ap.add_argument('--pleat', type=float, default=0.0008)
ap.add_argument('--thickness', type=float, default=0.0008)
ap.add_argument('--clearance', type=float, default=0.003)
ap.add_argument('--lean', type=float, default=0.003, help='how far the upper edge leans back over the cups')
ap.add_argument('--overlap', type=float, default=0.001, help='how far the lower edge reaches below the drawn seam')
ap.add_argument('--hem', type=float, default=None, help='put the lower edge this far inside the body (A35 uses 0.001)')
ap.add_argument('--turn', type=float, nargs=2, default=None, help='side columns between which the front tables give way to the side')
ap.add_argument('--colour-power', type=float, default=2)
ap.add_argument('--mask', default=None)
ap.add_argument('--mask-add', default=None)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report', default=None)
args = ap.parse_args()
spec = json.load(open(args.spec))
ref, views = refviews.load(args.ref, mirror=True)
lab = rgb2lab(np.clip(ref, 0, 1))
lower = {k: np.array(v, float).T for k, v in spec['lower'].items() if k != 'back'}
side_up = np.array(spec['upper']['side'], float).T


def contour(c0, c1, start, r1, skip=()):
    """columns and rows of the scalloped edge: upwards from the lower edge to where L* crosses 60 (between two rows)"""
    cols, e = np.arange(c0, c1), []
    for c in cols:
        r = int(np.interp(c, *start)) - 2
        while r > r1 and lab[r, c, 0] < 60:
            r -= 1
        a, b = lab[r + 1, c, 0], lab[r, c, 0]
        e.append(np.nan if r == r1 or b < 60 or a >= 60 or any(p <= c < q for p, q in skip)
                 else r + 1 - (60 - a) / (b - a) + 0.5)
    e = np.array(e)
    ok = ~np.isnan(e)
    return cols, np.interp(cols, cols[ok], e[ok])


front_up = contour(*spec['upper']['front'][:2], lower['front'], spec['upper']['front'][2])
ends = np.array(spec['upper']['front_ends'], float)
front_up = tuple(np.vstack([ends, np.stack(front_up, 1)])[np.argsort(np.r_[ends[:, 0], front_up[0]])].T)
back_up = contour(*spec['upper']['back'][:2], ([0], [spec['lower']['back']]), spec['upper']['back'][2],
                  skip=spec['upper']['back_straps'])

if args.mask:
    m = np.zeros(lab.shape[:2], bool)
    lo = np.interp(np.arange(305, 397), *lower['front'])
    for c, b in zip(range(305, 397), lo):
        m[int(np.interp(c, *front_up)) - 1:int(b) - 2, c] = True
    for c in range(888, 926):
        m[int(np.interp(c, *side_up)) - 1:int(np.interp(c, *lower['side'])) - 1, c] = True
    for c in range(*spec['upper']['back'][:2]):
        m[int(np.interp(c, *back_up)) - 1:spec['lower']['back'] - 2, c] = True
    # two rows above the seam stay: they are the dark ground the lower edge of the mesh lies on
    skin = ndi.binary_erosion(lab[..., 0] > 75)  # keep plain skin beside the lace
    m = ndi.binary_dilation(m, iterations=1) & ~skin
    for x0, y0, x1, y1 in spec['boxes']:
        m[y0:y1, x0:x1] = True
    m = m[:, :Image.open(args.ref).width]
    print('lace mask', int(m.sum()), 'px')
    if args.mask_add:
        m |= np.asarray(Image.open(args.mask_add).convert('L')) > 127
    Image.fromarray(m.astype(np.uint8) * 255).save(args.mask)
    raise SystemExit

g = Glb(args.glb)
off = np.array([args.dx, 0, args.dz])
body = g.mesh('A1 projected body')['primitives'][0]
BP = np.array(g.view(body['attributes']['POSITION']), float) + off
BF = np.array(g.view(body['indices'])).reshape(-1, 3).astype(int)
fx = {k: refviews.feet_x(views, k, BP) for k in ('front', 'side', 'back')}
s = views['side']['bot'] - views['side']['top']
bot, fs = views['front']['bot'], views['front']['bot'] - views['front']['top']
zc, reach = spec['axis']
xc = fx['front']
tri = BP[BF]
tri = tri[(tri[..., 1].min(1) > 0.69) & (tri[..., 1].max(1) < 0.80) & (np.abs(tri[..., 0]).max(1) < 0.09)]
A, E1, E2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
th = np.arange(args.seg) * 2 * np.pi / args.seg  # 0 = front, 90 degrees = the character's left
sn, cs = np.sin(th), np.cos(th)


def yrow(r):
    return (bot - np.asarray(r, float)) / fs


def radius(y, raw=False):
    """first exit of the horizontal ray at height y (one per angle) from the axis; raw = not smoothed"""
    out = np.full(len(th), np.nan)
    for i in range(len(th)):
        o, v = np.array([xc, y[i], zc]), np.array([sn[i], 0, cs[i]])
        h = np.cross(v, E2)
        det = np.einsum('ij,ij->i', E1, h)
        det = np.where(np.abs(det) < 1e-14, 1e-14, det)
        q0 = o - A
        u = np.einsum('ij,ij->i', q0, h) / det
        q = np.cross(q0, E1)
        w = q @ v / det
        t = np.einsum('ij,ij->i', E2, q) / det
        ok = (u >= -1e-6) & (w >= -1e-6) & (u + w <= 1 + 1e-6) & (t > 0.02) & (t < reach) & (det < 0)  # leaving the body
        if ok.any():
            out[i] = t[ok].min()
    ok = ~np.isnan(out)
    out = np.interp(np.arange(len(th)), np.nonzero(ok)[0], out[ok], period=len(th))
    out = np.minimum(out, spec['half_max'] / s / np.maximum(np.abs(sn), 1e-6))
    out = ndi.median_filter(out, 5, mode='wrap')
    return out if raw else ndi.gaussian_filter1d(out, 2, mode='wrap')


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- rows of both edges per angle; the radius decides which column a view shows there ---
r = np.full(len(th), 0.05)
for _ in range(8):
    x, z = r * sn, zc + r * cs
    cf, cb = views['front']['cx'] + x * s, views['back']['cx'] - x * s
    cz = views['side']['cx'] - (z + fx['side']) * s
    turn = smooth(cz, *(args.turn or spec['turn']))
    lo = np.interp(cf, *lower['front']) * (1 - turn) + np.interp(cz, *lower['side']) * turn
    up = np.interp(cf, *front_up) * (1 - turn) + np.interp(cz, *side_up) * turn
    behind = smooth(cz, 925, 940)
    lo = lo * (1 - behind) + spec['lower']['back'] * behind
    up = up * (1 - behind) + np.interp(cb, *back_up) * behind
    lo = ndi.gaussian_filter1d(lo, 2, mode='wrap')
    r = 0.5 * r + 0.5 * radius(yrow(lo))
lo = lo + args.overlap * fs
r = radius(yrow(lo))

v = np.linspace(0, 1, args.rows)
Y = yrow(lo) + (yrow(up) - yrow(lo)) * v[:, None]
lift = args.clearance * np.minimum(1, 0.3 + v / 0.3)[:, None]
surf = np.stack([np.minimum(radius(y, raw=True), r + 0.008) for y in Y])
R = np.maximum(r - args.lean * v[:, None] * smooth(cs, 0.3, 0.7), surf)
R[1:] = ndi.gaussian_filter(R[1:], (1, 3), mode=('nearest', 'wrap'))
over = np.clip(ndi.maximum_filter(surf, (3, 5), mode=('nearest', 'wrap')) - R, 0, None)  # smoothing must not let the body out
R += ndi.gaussian_filter(ndi.maximum_filter(over, (1, 7), mode=('nearest', 'wrap')), (0, 2), mode=('nearest', 'wrap')) + lift
wave = 0.6 * np.sin(th * 46 + 1.3 * np.sin(5 * th)) + 0.4 * np.sin(th * 71 + 2)
R += args.pleat * (v[:, None] ** 1.5) * wave
if args.hem is not None:
    R[0] = np.minimum(R[0], surf[0] - args.hem)  # no gap below the lace where the body has a step
S = np.stack([xc + R * sn, Y, zc + R * cs], -1)
N = np.stack([np.broadcast_to(sn, Y.shape), np.zeros_like(Y), np.broadcast_to(cs, Y.shape)], -1)
Q = S - N * args.thickness

n, k = args.seg, args.rows * args.seg
i, j = np.meshgrid(np.arange(args.rows - 1), np.arange(n), indexing='ij')
a, b = (i * n + j).ravel(), (i * n + (j + 1) % n).ravel()
F0 = np.concatenate([np.stack([a, b, b + n], 1), np.stack([a, b + n, a + n], 1)])
j, jn, top = np.arange(n), (np.arange(n) + 1) % n, (args.rows - 1) * n
rims = [np.stack([j, jn + k, jn], 1), np.stack([j, j + k, jn + k], 1),
        np.stack([top + j, top + jn, top + jn + k], 1), np.stack([top + j, top + jn + k, top + j + k], 1)]
F = np.concatenate([F0, F0[:, ::-1] + k] + rims)
P = np.vstack([S.reshape(-1, 3), Q.reshape(-1, 3)])
solid = trimesh.Trimesh(P, F, process=False)
assert solid.is_watertight and solid.is_winding_consistent, 'lace is not a closed solid'
if solid.volume < 0:
    F, F0 = F[:, ::-1], F0[:, ::-1]

# --- colours: lace pixels only ---
H, Wd = ref.shape[:2]
a0, a1 = refviews.SEG['side']
notlace = ndi.binary_dilation((lab[..., 0] > 58) & (lab[..., 1] < 25), np.ones((3, 3))) | (lab[..., 1] > 14)
own = {}
for key, boxes in spec['sample'].items():
    own[key] = np.zeros((H, Wd), bool)
    for x0, y0, x1, y1 in boxes:
        own[key][y0:y1, x0:x1] = True
    own[key] &= ~notlace
own['mside'] = np.zeros((H, Wd), bool)
own['mside'][:, Wd - (a1 - a0):] = own['side'][:, a0:a1][:, ::-1]
outer = trimesh.Trimesh(S.reshape(-1, 3), F0, process=False)
vv = {q: dict(views[q], sample=own[q] & views[q]['sample']) for q in views}
c, w = refviews.gather(ref, vv, outer.vertices, np.asarray(outer.vertex_normals), [outer], BP, args.colour_power, graze=0.1)
known = w > 1e-4
c = c / np.maximum(w, 1e-9)[:, None]
e = outer.edges_unique
kf, acc = known.astype(float), c * known[:, None]
while (kf == 0).any():
    sm, cnt = np.zeros_like(acc), np.zeros(len(kf))
    for p, q in ((0, 1), (1, 0)):
        np.add.at(sm, e[:, p], acc[e[:, q]] * kf[e[:, q], None])
        np.add.at(cnt, e[:, p], kf[e[:, q]])
    new = (kf == 0) & (cnt > 0)
    acc[new] = sm[new] / cnt[new, None]
    kf[new] = 1

near = cKDTree(BP).query(np.stack([xc + r * sn, yrow(lo), zc + r * cs], 1))[1]
J = np.tile(np.array(g.view(body['attributes']['JOINTS_0']))[near], (2 * args.rows, 1))
W = np.array(g.view(body['attributes']['WEIGHTS_0']), float)[near]
W = np.tile(W / W.sum(1, keepdims=True), (2 * args.rows, 1))
g.add_mesh(spec['name'], P - off, F, np.tile(np.clip(acc, 0, 1), (2, 1)), J, W, 'A1 projected body')
g.save(args.out)
rep = dict(vertices=len(P), faces=len(F), direct_colour=round(float(known.mean()), 3),
           height=[round(float(q), 4) for q in np.percentile(Y[-1] - Y[0], [0, 50, 100])],
           radius=[round(float(q), 4) for q in np.percentile(r, [0, 50, 100])])
print(spec['name'], json.dumps(rep))
if args.report:
    json.dump(dict(rep, lower=np.round(lo, 1).tolist(), upper=np.round(up, 1).tolist()), open(args.report, 'w'))
