"""A58: paint the back of the head instead of projecting the drawing onto it.

The sheet of A46 carried the pixels of the back view. Seen from 45 degrees its sides are what the back view shows edge on:
a few pixels drawn out to thick, blurred stripes. Here the sheet is unfolded flat, and every texel is painted by what lies
there:
- strands run from the parting to the ties of the twin tails. Their colour is read from the drawing along their own line
  (averaged along the hair, not across it), so they stay crisp and simply go on where the drawing turns away;
- the red cords are lines on the surface with the same width everywhere; the panel, its band and the edge of the hair
  follow the drawn curves;
- short hairs at the nape are small triangles.
Shape, weights and bones stay; only the texture coordinates of this mesh change.

A73 (--spec backpanel.json --again): in.glb already has this picture; only the cloth above the edge of the hair is painted
again, the hair keeps what later steps made of it.

Usage: python backpaint.py turnaround.png in.glb out.glb [--spec backpaint.json] [--atlas a.png] [--again]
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

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('backpaint.json')))
ap.add_argument('--atlas')
ap.add_argument('--again', action='store_true')
args = ap.parse_args()
spec = json.load(open(args.spec))
if 'from' in spec:  # another spec with other values
    whole = json.load(open(Path(args.spec).with_name(spec['from'])))
    spec = {**whole, **spec, 'colours': {**whole['colours'], **spec.get('colours', {})}}
back = json.load(open(Path(__file__).with_name('backhair.json')))
NAME, PX = 'A46 back hair', 801.0
N, HV, HON = 128, 152, 40  # faces around; texels of the old picture from the middle to the rim, and beyond (backhair.py)
SIZE = spec['size']
C = {k: np.array(v, float) for k, v in spec['colours'].items()}
rng = np.random.default_rng(58)

g = Glb(args.src)
prim = g.mesh(NAME)['primitives'][0]
at = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
F = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
if args.again:  # the sheet without the short hairs, its rings as backhair.py lays them
    rings = spec['rings'] + spec['on'] + 1
    full = lambda a: np.insert(a, N, a[0], 0)[:rings * (N + 1)]  # Glb.put() dropped the one corner that no face uses
    P = full(at['POSITION']).astype(float) * PX
    deg = np.tile(np.linspace(-180, 180, N + 1), rings)
    s = np.repeat(np.r_[np.linspace(0, 1, spec['rings'] + 1), 1 + np.linspace(0, 1, spec['on'] + 1)[1:] * HON / HV], N + 1)
else:
    P = at['POSITION'].astype(float) * PX
    deg = at['TEXCOORD_0'][:, 0] * 360 - 180
    v = at['TEXCOORD_0'][:, 1] * (HV + HON)
    s = np.where(v <= HV, v / HV, 1 + (v - HV) / HON)
    rings = len(P) // (N + 1)
M, S, D = P.reshape(rings, N + 1, 3), s.reshape(rings, N + 1)[:, 0], deg.reshape(rings, N + 1)[0]

# --- the sheet unfolded: angle, and the way along the surface from the middle ----------------------------------------------
way = np.vstack([np.zeros(N + 1), np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=2), axis=0)])
flat = np.stack([way * np.sin(np.radians(D)), -way * np.cos(np.radians(D))], -1)  # px to her left, px down
half = np.abs(flat).max() * 1.02
UV = 0.5 + flat / half / 2


def around(table, k):
    """as in backhair.py"""
    t = np.array(table, float)
    a = np.r_[-t[1::1][::-1, 0], t[:, 0], 360 - t[:-1][::-1, 0]]
    q = np.r_[t[1::1][::-1, k], t[:, k], t[:-1][::-1, k]]
    f = PchipInterpolator(a, q)
    return lambda d: f(np.abs(d))


p = np.array(back['rim'], float)
R = around(np.c_[np.degrees(np.arctan2(p[:, 0], spec['centre'] - p[:, 1])), np.hypot(p[:, 0], spec['centre'] - p[:, 1])], 1)
rim_way = np.array([np.interp(1, S, way[:, k]) for k in range(N + 1)])


def drawn(d, sv):
    """angle and place on the sheet -> px to her left and row in the back view (backhair.py: the top is spread a little)"""
    rho = np.sin(np.clip(sv, 0, 1) * np.pi / 2)
    arc = way_at(d, np.clip(sv, 0, 1)) / np.interp(d, D, rim_way)
    share = np.clip((rho - 0.1) / 0.8, 0, 1)
    share = spec['spread'] * share ** 2 * (3 - 2 * share) * np.clip((95 - np.abs(d)) / 25, 0, 1)
    r = R(d) * np.minimum(rho * (1 - share) + arc * share, 1)
    return r * np.sin(np.radians(d)), spec['centre'] - r * np.cos(np.radians(d))


def grid(field, d, sv):
    k = [np.interp(sv, S, np.arange(rings)), (d + 180) / 360 * N]
    return ndi.map_coordinates(field, k, order=1, mode='nearest')


def way_at(d, sv):
    return grid(way, d, sv)


fine = np.linspace(0, S[-1], 400)
DD, SS = np.meshgrid(D, fine)
table = way_at(DD, SS)  # way for every angle, to be inverted
yy, xx = np.mgrid[0:SIZE, 0:SIZE]
fx, fy = ((xx + 0.5) / SIZE * 2 - 1) * half, ((yy + 0.5) / SIZE * 2 - 1) * half
TD, TW = np.degrees(np.arctan2(fx, -fy)), np.hypot(fx, fy)
k = (TD + 180) / 360 * N
k0 = np.clip(k.astype(int), 0, N - 1)
col = [np.interp(TW.ravel(), table[:, j], fine) for j in range(N + 1)]
col = np.array(col).reshape(N + 1, SIZE, SIZE)
TS = np.take_along_axis(col, k0[None], 0)[0] * (1 - (k - k0)) + np.take_along_axis(col, k0[None] + 1, 0)[0] * (k - k0)
on = TW <= np.interp(TD, D, way[-1]) + 3
X, Y = drawn(TD, TS)
Q = np.stack([grid(M[..., i], TD, TS) for i in range(3)], -1)

# --- strands ---------------------------------------------------------------------------------------------------------------
ties = PchipInterpolator(*np.array(spec['ties'], float).T, extrapolate=True)
deep, wide = spec['notch']


def strand(x, q):
    """row of the strand q (its row at the parting) at the distance x from it"""
    t = np.clip(x / spec['width'], 0, 1) ** spec['bend']
    return q - deep * (1 - np.exp(-x / wide)) * (1 - t) - (q - ties(q)) * t


ref = np.asarray(Image.open(args.ref).convert('RGB'), float)
qs, xs = np.arange(38, 136, 0.125), np.arange(0, spec['width'] + 0.01, 0.5)
XG, QG = np.meshgrid(xs, qs)
rows = strand(XG, QG)
edge = PchipInterpolator(*np.array(spec['cords'][0], float).T, extrapolate=True)
paint = np.zeros((SIZE, SIZE, 3))
ax = np.abs(X)
inv = np.array([np.interp(np.arange(0, 140, 0.25), strand(np.full(len(qs), x), qs), qs) for x in xs])  # strand at (x, row)
TQ = ndi.map_coordinates(inv, [np.clip(ax, 0, xs[-1]) / 0.5, np.clip(Y, 0, 139) / 0.25], order=1, mode='nearest')
for side in (1, -1):  # her left is at the left of the back view
    cx = spec['back'] - side * XG
    smp = np.stack([ndi.map_coordinates(ref[..., c], [rows - 0.5, cx - 0.5], order=3, mode='nearest') for c in range(3)], -1)
    # hair only: below the edge of the panel, not skin or ribbon
    ok = (rows > edge(XG) + 3.4) & (XG >= spec['read'][0]) & (XG <= spec['read'][1]) & (rows < 126)
    ok &= XG < np.interp(rows, p[p[:, 0].argmax():, 1], p[p[:, 0].argmax():, 0]) - 4  # inside the drawn hairline
    ok &= (smp[..., 0] - smp[..., 1] < 20) & (smp.sum(-1) < 330)
    ok = ndi.binary_erosion(ok, iterations=1).astype(float)
    # along the strand; where nothing was read, the nearest that was
    sm = lambda a: ndi.gaussian_filter1d(a, 5 / 0.5, axis=1, mode='nearest')
    along = np.stack([sm(smp[..., c] * ok) for c in range(3)], -1) / np.maximum(sm(ok), 1e-6)[..., None]
    i = ndi.distance_transform_edt(sm(ok) < 0.05, sampling=(3, 1), return_distances=False, return_indices=True)
    along = along[tuple(i)]
    along += 0.9 * (along - ndi.gaussian_filter1d(along, 1.6 / 0.125, axis=0))  # what the drawing's resolution took
    # single hairs
    lines = 0
    for step, size in ((0.45, 0.05), (1.1, 0.05)):
        a, b = (ndi.gaussian_filter1d(rng.standard_normal(len(qs)), step / 0.125 / 2, mode='nearest') for _ in range(2))
        mix = 0.5 + 0.5 * np.sin(XG / 13 + QG / 9)
        lines = lines + size * (a[:, None] / a.std() * mix + b[:, None] / b.std() * (1 - mix))
    along = along * (1 + lines)[..., None]
    here = X * side >= 0
    at_ = [(TQ[here] - qs[0]) / 0.125, ax[here] / 0.5]
    for c in range(3):
        paint[here, c] = ndi.map_coordinates(along[..., c], at_, order=1, mode='nearest')


def over(img, colour, a):
    a = np.clip(a, 0, 1)[..., None]
    return img * (1 - a) + np.asarray(colour) * a


wave = 0.25 * np.sin(Y / 2.3)
paint = over(paint, C['black'], 0.5 * np.exp(-((X - wave) / 1.1) ** 2) + 0.25 * np.exp(-(X / 3.5) ** 2))  # the parting
paint *= (1 - 0.35 * np.clip((ax - 40) / 6, 0, 1) * np.clip((Y - 60) / 10, 0, 1))[..., None]  # turning in behind the ties
paint *= (1 - 0.45 * np.clip((TS - 0.97) / 0.06, 0, 1) * (Y > 100))[..., None]
# --- panel, band, cords ----------------------------------------------------------------------------------------------------
drop = edge(np.minimum(ax, spec['width'])) - Y  # px over the edge of the hair
top = np.abs(TD) < 85
up = np.clip(drop / 14, 0, 1)[..., None]
panel = C['panel low'] * (1 - up) + C['panel'] * up
panel = panel * (1 - 0.15 * np.exp(-(X / 0.5) ** 2) - spec.get('sides', 0.12) * np.clip((ax - spec.get('sides_from', 20)) / 20, 0, 1))[..., None]
panel = panel * (1 + 0.035 * ndi.gaussian_filter(rng.standard_normal((SIZE, SIZE)), 1.2) / 0.23)[..., None]
paint = over(paint, C['black'], np.clip(1.6 - np.abs(drop + 1.4) / 0.9, 0, 1) * top)  # the shadow under the edge
paint = over(paint, panel, np.clip(drop / 0.3 + 0.5, 0, 1) * top)
inner = np.interp(TD, D, rim_way) - TW  # px from the band of the headdress
paint = over(paint, C['black'], np.clip(1.5 - np.abs(inner - 3.2) / 1.1, 0, 1) * (drop > 0) * top)
paint = over(paint, C['band'], np.clip(1.5 - np.abs(inner - 1.0) / 1.2, 0, 1) * (drop > 0) * top)
# places of drawn points on the sheet
wide_ = spec['cord']
flat_ = np.array([1, 1, spec['steep']])  # cords are round: on a steep part they are wider on the sheet
SD, SK = np.meshgrid(np.arange(-90, 90.01, 0.25), np.linspace(0, 1, 401))
SX, SY = drawn(SD, SK)
find = cKDTree(np.c_[SX.ravel(), SY.ravel()])
for line in reversed(spec['cords']):  # the edge of the hair last, on top
    q = np.array(line, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    u = np.linspace(0, t[-1], int(t[-1] * 12))
    q = np.c_[PchipInterpolator(t, q[:, 0])(u), PchipInterpolator(t, q[:, 1])(u)]
    for side in (1, -1):
        dist, i = find.query(q * [side, 1], k=8)
        w = 1 / (dist + 1e-3)
        d_, s_ = (SD.ravel()[i] * w).sum(1) / w.sum(1), (SK.ravel()[i] * w).sum(1) / w.sum(1)
        L = np.stack([grid(M[..., c], d_, s_) for c in range(3)], -1)
        L = ndi.gaussian_filter1d(L, spec['smooth'] * 12, axis=0, mode='nearest')
        r, j = cKDTree(L * flat_).query(Q * flat_, distance_upper_bound=3 * wide_ + 1)
        hit = np.isfinite(r) & on
        off = np.zeros((SIZE, SIZE))
        off[hit] = Q[hit][:, 1] - L[j[hit]][:, 1]  # over or under the middle of the cord
        r = np.where(hit, r, 99)
        paint = over(paint, C['black'], 0.6 * np.clip(1 - (r - wide_) / 1.0, 0, 1) * (off < 0.2))  # its shadow
        body = C['red'] * (1 - np.clip(-off / wide_, 0, 1)[..., None]) + C['red dark'] * np.clip(-off / wide_, 0, 1)[..., None]
        body = over(body, C['red light'], np.exp(-((off / wide_ - 0.25) / 0.35) ** 2))
        paint = over(paint, body, (wide_ - r) / 0.18 + 0.5)

i = ndi.distance_transform_edt(~on, return_distances=False, return_indices=True)
img = np.clip(paint[tuple(i)], 0, 255).round().astype(np.uint8)
if args.atlas:
    Image.fromarray(img).save(args.atlas)
if args.again:
    assert np.abs(UV.reshape(-1, 2) - full(at['TEXCOORD_0'])).max() < 1e-4, 'the picture of in.glb is laid out in another way'
    now = np.asarray(Image.open(io.BytesIO(g.image(NAME))).convert('RGB'), float)
    cloth = (np.clip((drop + spec['blend'][0]) / spec['blend'][1], 0, 1) * top)[..., None]
    img = (now + (img - now) * cloth).round().astype(np.uint8)
jpg = io.BytesIO()
Image.fromarray(img).save(jpg, 'JPEG', quality=94, subsampling=0)
if args.again:
    look = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
    look['index'] = g.add_texture(NAME, jpg.getvalue())
    g.pack(textures=True)
    g.save(args.out)
    print(args.out, 'cloth of the back panel painted again,', len(jpg.getvalue()) // 1024, 'KB')
    raise SystemExit

# --- short hairs at the nape -------------------------------------------------------------------------------------------------
tufts, tips = [], []
low = M[np.argmin(np.abs(S - 1))]  # the rim
order = np.argsort(np.where(np.abs(D) > 120, low[:, 0], 1e9))
order = order[np.abs(D[order]) > 120]
mid = low[np.argmax(np.abs(D)), 0]
rimx = low[order, 0] - mid
neck = M[-1][order]
for x, hang in spec['tufts']:
    e = [np.array([np.interp(-x + dx, rimx, low[order, c]) for c in range(3)]) for dx in (-1.0, 1.0)]  # (back view: mirrored)
    deepz = np.interp(-x, rimx, neck[:, 2])
    e = [q + [0, 0.6, 0] for q in e]
    m = (e[0] + e[1]) / 2
    tip = m + [0.35 * np.sign(x) * hang * 0.3, -hang - 0.6, 0.35 * (deepz - m[2])]
    tufts += [e[0], e[1], tip]
n0 = len(P)
T = np.array(tufts)
src = np.array([np.argmin(np.linalg.norm(P - q, axis=1)) for q in T])
new = {k: np.concatenate([a, a[src]]) for k, a in at.items()}
new['POSITION'] = np.concatenate([at['POSITION'], (T / PX).astype('<f4')])
dark = 0.5 + np.array([0, np.interp(180, D, rim_way) - 3]) / half / 2
new['TEXCOORD_0'] = np.concatenate([UV.reshape(-1, 2), np.tile(dark, (len(T), 1))]).astype(at['TEXCOORD_0'].dtype)
f = np.arange(len(T)).reshape(-1, 3) + n0
c = np.cross(T[1::3] - T[::3], T[2::3] - T[::3])
f[c[:, 2] > 0] = f[c[:, 2] > 0][:, ::-1]
look = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
g.put(NAME, new, np.vstack([F, f, f[:, ::-1]]))
look['index'] = g.add_texture(NAME, jpg.getvalue())
g.pack(textures=True)
g.save(args.out)
print(args.out, len(new['POSITION']), 'vertices,', len(F) + 2 * len(f), 'faces, picture', img.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
