"""A59: the bows at the sides of the head as cloth: two loops that go round, a gathered knot, two ribbon tails.

Usage: python sidebow.py in.glb out.glb [--spec sidebow.json] [--atlas a.png]

The bows of A30 were balloons between drawn outlines, coloured from the pixels of the drawing: red smudges where a view
saw them edge on, and a hole between the knot and the tails. Here each loop is one band from the knot out, round the end
and back, as a net of points read from the side view (column, row) and the front and back views (px out); the tails begin
inside the knot. The picture is painted: light on the folds, gathers at the knot, shade under the loops.
The knot stays where the old one was; the tails take the weights (spring bones) of the old ones.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

from glbedit import Glb
from rings import quads

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('sidebow.json')))
ap.add_argument('--atlas')
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
S, TEX, NEW = spec['scale'], spec['texels'], 'A59 side bows'
BOW, TAILS = 'A30 bow', 'A28 face locks'
COL, ROW, OUT = spec['knot']


def positions(name):
    return np.array(g.view(g.mesh(name)['primitives'][0]['attributes']['POSITION']), float)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


P, piece = positions(BOW), g.pieces(BOW)
knots = [P[piece == k] for k in np.unique(piece) if np.ptp(P[piece == k], axis=0).max() * S < 9]
assert len(knots) == 2
place = {(1 if k[:, 0].mean() > 0 else -1): (k.min(0) + k.max(0)) / 2 for k in knots}


def model(Q, side):
    """[column, row, px out] -> mesh frame; side: 1 = her left"""
    q = Q - [COL, ROW, OUT]
    return place[side] + np.stack([side * q[..., 2], -q[..., 1], -q[..., 0]], -1) / S


def net(points, nu, nv):
    """smooth surface through lines of points -> function (u, v) of a fine grid"""
    N = np.array(points, float)
    du, dv = (np.linalg.norm(np.diff(N, axis=k), axis=-1).mean(1 - k) for k in (1, 0))
    ku, kv = (np.r_[0, np.cumsum(d)] for d in (du, dv))
    G = PchipInterpolator(ku / ku[-1], N, axis=1)(np.linspace(0, 1, nu))
    return PchipInterpolator(kv / kv[-1], G, axis=0)(np.linspace(0, 1, nv)), ku[-1], kv[-1]


def pick(G, u, v):
    return np.stack([ndi.map_coordinates(G[..., k], [v * (G.shape[0] - 1), u * (G.shape[1] - 1)], order=1) for k in range(G.shape[-1])], -1)


def normals(G):
    """in [column, row, out]; the outer side of a band whose u runs away from the knot"""
    return unit(np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)))


def ramp(x, stops):
    p, c = [s[0] for s in stops], np.array([s[1:] for s in stops], float)
    return np.stack([np.interp(x, p, c[:, k]) for k in range(3)], -1)


def tone(s, stops, some=None):
    """colour by the share of the piece that is darker"""
    e = np.linspace(0, 1, 201)
    q = np.quantile(s if some is None else s[some], e) + e * 1e-6
    return ramp(np.interp(s, q, e), stops)


LIGHT = unit(np.array([-0.3, -0.62, 0.72]))  # from above, a little from the front
rng = np.random.default_rng(59)
parts = []  # name, grid function side -> points, normals (outer), picture outside, picture inside, weights


def cells(px, most=2.2):
    return max(3, int(np.ceil(px / most)))


for L in spec['loops']:
    G, long, high = net(L['net'], 257, 97)
    n = normals(G)
    if n[48, 60, 2] < 0:
        n = -n
    u, v = np.meshgrid(np.linspace(0, 1, 257), np.linspace(0, 1, 97))
    t = np.minimum(u, 1 - u) * 2  # 0 at the knot .. 1 at the end of the loop
    number, deep, reach = L['pleats']
    G = G + n * (deep * np.sin(2 * np.pi * (number * v + 0.12)) * np.exp(-(t / reach) ** 2) * np.clip(t / 0.08, 0, 1))[..., None]
    n2 = normals(G)
    n = n2 * np.sign((n2 * n).sum(-1, keepdims=True))
    h, w = int(high * TEX), int(long * TEX)
    U, V = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    N = unit(pick(n, U, V))
    T = np.minimum(U, 1 - U) * 2
    s = 0.5 + 0.5 * (N @ LIGHT)
    s = ndi.gaussian_filter(s, 3) - 0.5 * np.exp(-T / 0.13)
    for at, far, much, wide in L['folds']:  # painted: narrow at the knot, dying away
        d = (V - at - 0.05 * T) / (wide * (0.5 + 1.2 * T))
        s = s - much * 0.6 * np.exp(-d ** 2) * np.exp(-(T / far / 1.6) ** 4) + much * 0.25 * np.exp(-(d - 1.9) ** 2) * np.exp(-(T / far / 1.6) ** 4)
    s = s + 0.12 * np.exp(-((T - 0.86) / 0.1) ** 2)  # the bend catches the light
    s = s + 0.015 * ndi.gaussian_filter(rng.standard_normal(s.shape), (3, 30)) * 60
    img = tone(s, spec['colours']['loop'], U < 0.55)
    rim = np.minimum(V, 1 - V) * high
    img = img + ([214, 104, 120] - img) * (0.45 * np.clip(1.6 - rim / 0.35, 0, 1))[..., None]
    inside = tone(ndi.gaussian_filter(0.5 - 0.5 * (N @ LIGHT), 3) + 0.5 * T, spec['colours']['inside'])
    inside = inside + ([190, 84, 100] - inside) * (0.55 * np.clip(1.6 - rim / 0.35, 0, 1))[..., None]
    a, b = np.meshgrid(np.linspace(0, 1, cells(long) + 1), np.linspace(0, 1, cells(high, 1.8) + 1))
    parts.append(dict(name=L['name'], P={k: pick(G, a, b) for k in (1, -1)}, n=unit(pick(n, a, b)), uv=(a, b), pics=(img, inside), old=False))

# --- knot: a cushion with grooves from front to back over it ---------------------------------------------------------------
B = spec['ball']
a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 21), np.linspace(-np.pi / 2, np.pi / 2, 11))


def ball(a, b):
    """a round the vertical, b from the bottom to the top"""
    sp = lambda x: np.sign(x) * np.abs(x) ** (2 / B['power'])
    d = np.stack([sp(np.cos(b)) * sp(np.cos(a)), -sp(np.sin(b)), sp(np.cos(b)) * sp(np.sin(a))], -1)
    deep = 1 - B['deep'] / B['size'][0] * (0.5 + 0.5 * np.cos(2 * np.pi * B['grooves'] * (d[..., 0] * 0.5 + 0.1 * d[..., 1]))) * np.cos(b)
    return np.array([COL, ROW, OUT]) + d * B['size'] * deep[..., None]


h, w = int(np.pi * 3.7 * TEX), int(2 * np.pi * 3.7 * TEX)
U, V = np.meshgrid((np.arange(w) + 0.5) / w * 2 * np.pi, ((np.arange(h) + 0.5) / h - 0.5) * np.pi)
Q = ball(U, V)
N = unit(np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0)))
N *= np.sign((N * (Q - [COL, ROW, OUT])).sum(-1, keepdims=True))
groove = np.cos(2 * np.pi * B['grooves'] * ((Q[..., 0] - COL) / B['size'][0] * 0.5 + 0.1 * (Q[..., 1] - ROW) / B['size'][1]))
s = ndi.gaussian_filter(0.5 + 0.5 * (N @ LIGHT), 2) - 0.16 * np.clip(groove, 0, 1) ** 2
pic = tone(s, spec['colours']['knot'], N[..., 2] > 0)
q = ball(a, b)
parts.append(dict(name='knot', P={1: q, -1: q}, n=None, uv=(a / 2 / np.pi, b / np.pi + 0.5), pics=(pic,), old=False))

# --- tails -----------------------------------------------------------------------------------------------------------------
for L in spec['tails']:
    r = np.array(L['rows'], float)
    end = np.array(L['end'], float)
    f = PchipInterpolator(r[:, 0], r[:, 1:])
    top, low = r[0, 0], r[-1, 0]

    def ribbon(u, v, side):
        """u across, v from the knot to the end"""
        row = top + v * (np.interp(u, *end.T) - top)
        k = f(np.minimum(row, low))
        o = k[..., 2:4] if side > 0 else k[..., 4:6]
        c = k[..., 0] + (k[..., 1] - k[..., 0]) * u
        out = o[..., 0] + (o[..., 1] - o[..., 0]) * u
        t = np.clip((row - top) / 20, 0, 1)
        return np.stack([c, row, out + t * (0.7 * np.sin(np.pi * u) + 0.35 * np.sin(2 * np.pi * u + row / 9))], -1)
    long, wide = low - top, 8.6
    h, w = int(long * TEX), int(wide * TEX)
    U, V = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    Q = ribbon(U, V, 1)
    N = normals(Q)
    N *= np.sign(N[h // 2, w // 2, 2])
    row = Q[..., 1]
    s = ndi.gaussian_filter(0.5 + 0.5 * (N @ LIGHT), 4)
    s = (s - s.mean()) / s.std() * 0.1 + 0.62
    s = s + 0.09 * np.sin(row / 11.5 + 1.5 * U) + 0.05 * np.sin(row / 5.1 + 2)
    fold = 0.36 + 0.1 * np.sin(row / 23)
    s = s - 0.2 * np.exp(-((U - fold) / 0.09) ** 2) + 0.1 * np.exp(-((U - fold - 0.2) / 0.12) ** 2)
    s = s - 0.42 * np.clip((99 - row) / 20, 0, 1)  # under the loops
    s = s + 0.012 * ndi.gaussian_filter(rng.standard_normal(s.shape), (40, 2)) * 40
    img = ramp(np.clip(s, 0, 1), spec['colours']['tail'])
    rim = np.minimum(np.minimum(U, 1 - U) * wide, (1 - V) * long)
    img = img + ([206, 96, 112] - img) * (0.4 * np.clip(1.6 - rim / 0.35, 0, 1) * np.clip((row - 88) / 10, 0, 1))[..., None]
    a, b = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 1, cells(long) + 1))
    parts.append(dict(name=L['name'], P={k: ribbon(a, b, k) for k in (1, -1)}, n='each', uv=(a, b), pics=(img, img * 0.86), old=True))

# --- atlas -----------------------------------------------------------------------------------------------------------------
tiles = [(i, k, im) for i, q in enumerate(parts) for k, im in enumerate(q['pics'])]
AW, x, y, line, spot = spec['atlas'], 0, 0, 0, {}
for i, k, im in sorted(tiles, key=lambda t: -len(t[2])):
    h, w = im.shape[0] + 8, im.shape[1] + 8
    if x + w > AW:
        x, y, line = 0, y + line, 0
    spot[i, k] = (x + 4, y + 4, im)
    x, line = x + w, max(line, h)
AH = y + line + -(y + line) % 16
atlas = np.tile(np.array([150.0, 56, 72]), (AH, AW, 1))
for x, y, im in spot.values():
    atlas[y - 4:y + im.shape[0] + 4, x - 4:x + im.shape[1] + 4] = np.pad(im, ((4, 4), (4, 4), (0, 0)), 'edge')
img = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=94, subsampling=0)

# --- mesh and weights ------------------------------------------------------------------------------------------------------
prim = g.mesh(TAILS)['primitives'][0]
old = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
at, was = old['POSITION'].astype(float) * S, g.pieces(TAILS)
order, used = list(np.unique(was)), []
assert len(order) == 4, 'the four ribbon tails and nothing else'
joints = sorted(set(old['JOINTS_0'].ravel()))
dense = np.stack([(old['WEIGHTS_0'].astype(float) * (old['JOINTS_0'] == j)).sum(1) for j in joints], 1)
dense /= dense.sum(1, keepdims=True)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
HEAD = names.index('head')
VV, FF, UV, JJ, WW = [], [], [], [], []


def push(Q, uv, flip, pic, weights):
    x, y, im = spot[pic]
    m, k = Q.shape[:2]
    f = quads(m, k - 1)
    FF.append((f[:, ::-1] if flip else f) + sum(map(len, VV)))
    VV.append(Q.reshape(-1, 3))
    UV.append(np.stack([(x + uv[0] * im.shape[1]) / AW, (y + uv[1] * im.shape[0]) / AH], -1).reshape(-1, 2))
    JJ.append(weights[0])
    WW.append(weights[1])


def facing(Q, n):
    """do the faces that quads() makes look along n (mesh frame)?"""
    f = quads(Q.shape[0], Q.shape[1] - 1)
    q = Q.reshape(-1, 3)
    c = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    return (c * n.reshape(-1, 3)[f[:, 0]]).sum() > 0


for i, q in enumerate(parts):
    for side in (1, -1):
        local = q['P'][side].copy()
        local[..., 2] = OUT + (local[..., 2] - OUT) * (spec['wide'][side < 0] if q['name'].endswith('loop') else 1)
        Q = model(local, side)
        if q['n'] is None:
            n = Q - place[side]
        elif isinstance(q['n'], str):
            n = normals(local)
            n = n * np.sign(n[len(n) // 2, 2, 2])
        else:
            n = q['n']
        if q['n'] is not None:
            n = np.stack([side * n[..., 2], -n[..., 1], -n[..., 0]], -1)
        if not q['old']:
            w = (np.tile([HEAD, 0, 0, 0], (Q[..., 0].size, 1)), np.tile([1.0, 0, 0, 0], (Q[..., 0].size, 1)))
        else:
            trees = [cKDTree(at[was == k]) for k in order]
            j = int(np.argmin([t.query(Q.reshape(-1, 3) * S)[0].mean() for t in trees]))  # the old tail at this place
            used.append(j)
            src = was == order[j]
            d, k = trees[j].query(Q.reshape(-1, 3) * S, k=8)
            d = 1 / (d + 1.0) ** 2
            d = (dense[src][k] * d[..., None]).sum(1) / d.sum(1)[:, None]
            top4 = np.argsort(-d, 1, kind='stable')[:, :4]
            d = np.take_along_axis(d, top4, 1)
            d = np.where(d < 1e-4, 0, d)
            w = (np.where(d > 0, np.array(joints)[top4], 0), d / d.sum(1, keepdims=True))
        flip = not facing(Q, n)
        push(Q, q['uv'], flip, (i, 0), w)
        if len(q['pics']) > 1:
            push(Q - n * spec['thick'] / S, q['uv'], not flip, (i, 1), w)
assert sorted(used) == [0, 1, 2, 3]
V, F, UV, J, W = (np.vstack(a) for a in (VV, FF, UV, JJ, WW))
size = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
F = F[size > 1e-12]
g.add_mesh(NEW, V, F, None, J, W, 'A50 headdress', uv=UV, image=jpg.getvalue(), instead=BOW)
g.drop(TAILS)

# --- the twin tails: the drawing has them behind the bow -----------------------------------------------------------------
M = spec['hair']
prim = g.mesh(M['mesh'])['primitives'][0]
at = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
X = at['POSITION'].astype(float)
for side in (1, -1):
    q = X - place[side]
    row, col, out = ROW - q[:, 1] * S, COL - q[:, 2] * S, OUT + side * q[:, 0] * S
    lim = np.interp(row, *np.array(M['limit'], float).T)
    t = np.clip((out - M['out'][0]) / (M['out'][1] - M['out'][0]), 0, 1)
    t = t * t * (3 - 2 * t) * (X[:, 0] * side > 0)
    move = t * (lim + M['soft'] * np.logaddexp(0, (col - lim) / M['soft']) - col)  # only what is in the way, in order
    X[:, 2] -= move / S
    print('tail, side %d: %d vertices moved back, up to %.1f px' % (side, (move > 0.05).sum(), move.max()))
at['POSITION'] = X.astype('<f4')
g.put(M['mesh'], at, np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int))
g.pack()
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
