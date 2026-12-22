"""A53: the corset, from the lace at the neckline to the waist, as one surface with painted panels and corded lacing.

Usage: python corset.py turnaround.png in.glb out.glb [--spec corset.json] [--skirt skirt.json] [--atlas a.png]

Down to row 272 the corset was part of the generated body with the drawn pictures projected on it, below that a ring of
A39: a seam at row 272, pictures that are stretched at 45 degrees, ragged outlines where arm and trunk had grown
together. Here it is one ring. Its shape is that of the old parts (nearest hit of rays from an axis in the trunk), the
same on both sides, smoothed, and fitted to the drawn outlines. The borders of the panels are lines read from the front,
the side or the back view, turned into directions round the axis, so a panel keeps its width from every side. Lacing and
the small bow are cords that lie on it. Old faces of the body inside the new corset go; weights go from hips to chest by height.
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

import refviews
from glbedit import Glb
from rings import quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('corset.json')))
ap.add_argument('--skirt', default=str(Path(__file__).with_name('skirt.json')))
ap.add_argument('--atlas')
ap.add_argument('--piping', default='100,5.729577951308232', help='A55: degrees from the front where the red piping of the back starts, and over which it fades in')
args = ap.parse_args()
spec, base = json.load(open(args.spec)), json.load(open(args.skirt))
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
BODY, OLD, LACE, NEW = 'A1 projected body', 'A39 skirt', 'A34 bust lace', 'A53 corset'
prim = {n: g.mesh(n)['primitives'][0] for n in (BODY, OLD)}
data = {n: {k: np.array(g.view(i)) for k, i in p['attributes'].items()} for n, p in prim.items()}
face = {n: np.array(g.view(p['indices'])).reshape(-1, 3).astype(int) for n, p in prim.items()}
fx = {k: refviews.feet_x(loaded, k, data[BODY]['POSITION'].astype(float) + OFF) for k in ('front', 'side')}
x0 = (base['mirror'] / 2 - fv['cx']) / S + fx['front']
axis = lambda r: np.interp(r, *np.array(spec['axis'], float).T)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# px frame: x towards her left from the mirror line, turnaround row, z forward from the axis
def px(V):
    V = V.astype(float) + OFF
    row = fv['bot'] - V[..., 1] * S
    return np.stack([(V[..., 0] - x0) * S, row, axis(row) - (sv['cx'] - (V[..., 2] + fx['side']) * SS)], -1)


def model(P):
    return np.stack([x0 + P[..., 0] / S, (fv['bot'] - P[..., 1]) / S, (P[..., 2] - axis(P[..., 1]) + sv['cx']) / SS - fx['side']], -1) - OFF


# --- shape --------------------------------------------------------------------------------------------------------------
NA = 180  # directions, 2 degrees apart
A = np.arange(NA) * 2 * np.pi / NA


def rays(Q, F, rows, least=12.0):
    """nearest hit of the rays from the axis with the mesh, by row and direction: the triangles are cut at the row"""
    out = np.full((len(rows), NA), np.nan)
    d = np.stack([np.sin(A), np.cos(A)], 1)[:, None]
    for i, r in enumerate(rows):
        T = Q[F]
        h = T[:, :, 1] - r - 1e-4
        k = (h.min(1) < 0) & (h.max(1) > 0)
        T, h = T[k][:, :, [0, 2]], h[k]
        ends = []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            on = h[:, a] * h[:, b] < 0
            w = np.where(on, h[:, a] / np.where(on, h[:, a] - h[:, b], 1), np.nan)[:, None]
            ends.append(T[:, a] + (T[:, b] - T[:, a]) * w)
        ends = np.stack(ends, 1)
        ends = ends[~np.isnan(ends[..., 0])].reshape(-1, 2, 2)
        p, e = ends[None, :, 0], (ends[:, 1] - ends[:, 0])[None]
        den = d[..., 0] * e[..., 1] - d[..., 1] * e[..., 0]
        den = np.where(np.abs(den) < 1e-9, 1e-9, den)
        t = (p[..., 0] * e[..., 1] - p[..., 1] * e[..., 0]) / den
        u = (p[..., 0] * d[..., 1] - p[..., 1] * d[..., 0]) / den
        t = np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > least), t, np.inf).min(1)
        out[i] = np.where(np.isfinite(t), t, np.nan)
    return out


piece = g.pieces(OLD)
Q = {n: px(d['POSITION']) for n, d in data.items()}
ring = np.isin(piece[face[OLD][:, 0]], spec['drop'])
rows = np.arange(198, 297.0)
cut = spec['joint']
R = np.vstack([rays(Q[BODY], face[BODY], rows[rows < cut]), rays(Q[OLD], face[OLD][ring], rows[rows >= cut])])
R[(R > spec['most'])] = np.nan  # the arm
both = np.stack([R, R[:, -np.arange(NA) % NA]])
known = np.isfinite(both).any(0)
R = np.nansum(both, 0) / np.maximum(np.isfinite(both).sum(0), 1)
blur = lambda m, s: ndi.gaussian_filter(m, s, mode=('nearest', 'wrap'))
fill = blur(R, 4) / np.maximum(blur(known.astype(float), 4), 1e-3)
R = blur(np.where(known, R, fill), spec['smooth'])
# to the drawn outlines: x by the half width of the front view, z in front by the outermost column of the side view
X, Z = R * np.sin(A), R * np.cos(A)
half = np.interp(rows, *np.array(spec['half'], float).T)
X = X * ndi.gaussian_filter1d(half / np.abs(X).max(1), 1.5)[:, None]
ahead = axis(rows) - np.interp(rows, *np.array(spec['front'], float).T)
k = ndi.gaussian_filter1d(ahead / Z.max(1), 1.5)[:, None]
Z = np.where(Z > 0, Z * k, Z)
a_ = np.unwrap(np.arctan2(X, Z), axis=1)
r_ = np.hypot(X, Z)
R = np.stack([np.interp(A, np.r_[a - 2 * np.pi, a, a + 2 * np.pi], np.tile(r, 3)) for a, r in zip(a_, r_)])
limit = np.interp(rows, *np.array(spec['inside'], float).T)
R = np.minimum(R, limit[:, None])


def radius(a, row):
    a, row = np.broadcast_arrays(np.asarray(a, float), np.asarray(row, float))
    return ndi.map_coordinates(np.c_[R, R[:, :1]], [np.clip(row, rows[0], rows[-1]) - rows[0], (a % (2 * np.pi)) / (2 * np.pi) * NA], order=1, mode='nearest')


def at(a, row, lift=0.0):
    r = radius(a, row) + lift
    return np.stack([r * np.sin(a), row + 0 * r, r * np.cos(a)], -1)


# --- lines of the drawing as directions, 0 (front) .. pi (back), by row --------------------------------------------------
half_a = np.linspace(0, np.pi, 721)
fine = np.arange(198, 297, 0.25)
tab = at(half_a[None], fine[:, None])


def direction(view, where, row):
    """direction on her left side of a point of the front view (px from the middle), side view (column) or back view"""
    i = int(np.clip(round((row - fine[0]) * 4), 0, len(fine) - 1))
    if view == 'side':
        z = np.minimum.accumulate(tab[i, :, 2])
        return np.interp(-(axis(row) - where), -z, half_a)
    m = np.argmax(tab[i, :, 0])
    if view == 'front':
        return np.interp(where, np.maximum.accumulate(tab[i, :m + 1, 0]), half_a[:m + 1])
    return np.interp(where, np.maximum.accumulate(tab[i, m:, 0][::-1]), half_a[m:][::-1])


def border(name):
    """direction by row of a line of the spec: points [view, px or column, row]"""
    P = [(r, direction(v, w, r)) for v, w, r in spec['lines'][name]]
    P.sort()
    r, a = np.array(P).T
    f = PchipInterpolator(r, a)
    return lambda row: f(np.clip(row, r[0], r[-1]))


def level(points):
    """row by direction of a line that goes round"""
    P = sorted((direction(v, w, r), r) for v, w, r in points)
    a, r = np.array(P).T
    f = PchipInterpolator(a, r)
    return lambda x: f(np.clip(x, a[0], a[-1]))


# seam between the corset and the lace that stands on it
_neck = level(spec['neck'])
edge = ndi.gaussian_filter1d(_neck(np.minimum(A, 2 * np.pi - A)), 0.8, mode='wrap')
top = lambda a: np.interp(a % (2 * np.pi), np.r_[A, 2 * np.pi], np.r_[edge, edge[0]])


def normal(a, row):
    e = 0.02
    n = unit(np.cross(at(a - e, row) - at(a + e, row), at(a, row - 0.7) - at(a, row + 0.7)))
    out = np.stack([np.sin(a), 0 * a, np.cos(a)], -1)
    return n * np.sign((n * out).sum(-1, keepdims=True))


# --- picture ------------------------------------------------------------------------------------------------------------
UW, UH = spec['width'], spec['height']
BOT = spec['bottom']


def ramp(x, stops):
    p, c = [s[0] for s in stops], np.array([s[1:] for s in stops], float)
    return np.stack([np.interp(x, p, c[:, k]) for k in range(3)], -1)


def over(img, colour, w):
    return img + (np.asarray(colour, float) - img) * np.clip(w, 0, 1)[..., None]


a = np.broadcast_to(((np.arange(UW) + 0.5) / UW * 2 * np.pi)[None], (UH, UW))
v = np.broadcast_to(((np.arange(UH) + 0.5) / UH)[:, None], (UH, UW))
begin = top(a) - spec['under lace']
row = begin + (BOT - begin) * v
b = np.minimum(a, 2 * np.pi - a)  # both sides alike
r = radius(a, row)
P = at(a, row)
n = np.stack([ndi.gaussian_filter(k, (4, 4), mode=('nearest', 'wrap')) for k in np.moveaxis(normal(a, row), -1, 0)], -1)
turn = np.stack([np.sin(a), 0 * a, np.cos(a)], -1)
left = np.stack([-np.cos(a), 0 * a, np.sin(a)], -1)
s = 0.5 + 0.5 * (unit(n) * unit(0.75 * turn - [0, 0.5, 0] + 0.3 * left)).sum(-1)
E = {k: border(k)(row) for k in spec['lines']}
off = {k: (b - E[k]) * r for k in E}  # px along the ring behind a line
slope = np.abs(np.gradient(begin[0], (a[0, 1] - a[0, 0])) / r.mean(0))
down = (row - begin - spec['under lace']) / np.sqrt(1 + ndi.gaussian_filter1d(slope, 12, mode='wrap')[None] ** 2)  # px below the lace
cup = ndi.gaussian_filter1d(level(spec['cup'])(b[0]), 14, mode='wrap')[None]  # seam under the bust
under = row - cup

bust = np.clip(0.5 - under / 6, 0, 1)
s = s - 0.16 * np.where(under > 0, np.exp(-np.clip(under, 0, None) / 4), np.exp(-np.clip(-under, 0, None) / 7))
for name, wide, much in spec['creases']:
    s = s - much * np.exp(-((np.abs(off[name]) / wide) ** 2))
rng = np.random.default_rng(53)
for v_, x1, r1, x2, r2, bend, much in spec['folds']:  # wrinkles at the waist: dark line with a light one above it
    p1, p2 = direction(v_, x1, r1), direction(v_, x2, r2)
    t = np.clip((b - min(p1, p2)) / abs(p2 - p1), -0.3, 1.3)
    if p1 > p2:
        t = 1 - t
    line = r1 + (r2 - r1) * t + bend * 4 * t * (1 - t)
    on = np.clip(np.minimum(t, 1 - t) * 5, 0, 1)
    d = row - line
    s = s + much * on * (0.7 * np.exp(-((d + 2.6) / 2.2) ** 2) - np.exp(-(d / 1.6) ** 2))
s = s + ndi.gaussian_filter(rng.normal(size=s.shape), (18, 5), mode=('nearest', 'wrap')) / 0.03 * spec['noise']


def tones(region, name, power=1.0):
    q = np.linspace(0, 1, 201)
    x = s[region][::11]
    lev = np.quantile(x, q) + q * 1e-6
    return ramp(np.interp(s, lev, q) ** power, spec['colours'][name])


soft = lambda d: np.clip(d / 0.35 + 0.5, 0, 1)  # inside where d > 0, px
strip1 = np.minimum(off['strip 1 in'], -off['strip 1 out'])
strip2 = np.minimum(off['strip 2 in'], -off['strip 2 out'])
beads = np.minimum(off['strip 1 out'], -off['strip 2 in'])
panel = -off['strip 1 in']
red = np.maximum(strip1, strip2)
# sheer lace over the upper end of the red, scalloped; the red has a wavy edge between the cups too
way = np.cumsum(np.r_[0, np.hypot(np.diff(r[0]), r[0, 1:] * np.diff(a[0]))])[None]  # px along the neckline
band = np.interp(np.degrees(b), *np.array(spec['band'], float).T)
hem = down - band - np.interp(np.degrees(b), [45, 62], [0.9, 0]) * np.abs(np.sin(np.minimum(way, way[0, -1] - way) / 3.6 * np.pi))
sheer = np.degrees(b) < spec['sheer']
red = np.where((row < cup) & (off['strip 1 in'] < 3), np.minimum(red, off['strip 1 in'] - 0.7 * np.abs(np.sin(row * 0.9))), red)
img = tones(under > 0, 'black')
img = over(img, tones((under < 0) & (hem > 0) & (b < 2), 'cup black'), np.clip(0.5 - under, 0, 1) * (b < 2))
img = over(img, tones(panel > 0, 'panel'), soft(panel) * (row > cup + 2))
img = over(img, over(tones((red > 0) & (under > 0), 'red'), tones((red > 0) & (under < 3), 'red cup'), bust), soft(red))
# strip of beaded lace between the two red ones
w = soft(beads)
img = over(img, tones(beads > 0, 'lace'), w)
c = np.interp(beads, [0, 2.4], [1, 0])
q = (row % 4.6) - 2.3
mid = (off['strip 1 out'] + off['strip 2 in']) / 2
ring_ = np.abs(np.hypot(mid / 1.1, q / 1.3) - 1.0)
img = over(img, spec['colours']['bead'], 0.55 * w * np.clip(1.5 - ring_ / 0.28, 0, 1))
img = over(img, spec['colours']['dark'], 0.9 * w * np.clip(1.4 - beads / 0.35, 0, 1))
# stitching and shade at the borders of the red
img = over(img, spec['colours']['dark'], 0.55 * np.clip(1.3 - np.abs(red) / 0.4, 0, 1))
# sheer lace, then the piping it hangs from
sheer = sheer & (under < -0.8)
w = soft(-hem) * sheer
net = np.maximum(0, np.cos(way * 2 * np.pi / 2.1) * np.cos(down * 2 * np.pi / 2.1)) ** 2
img = over(img, over(tones(sheer & (hem < 0), 'band'), spec['colours']['dark'], 0.35 * net), w * 0.82)
img = over(img, spec['colours']['dark'], 0.8 * sheer * np.clip(1.6 - np.abs(hem) / 0.35, 0, 1))
img = over(img, spec['colours']['dark'], 0.75 * np.clip(3.4 - down, 0, 1) * np.where(sheer, 1, np.clip(1.4 - down, 0, 1)))
img = over(img, spec['colours']['piping'], 0.85 * sheer * np.clip(1.6 - np.abs(down - 1.5) / 0.45, 0, 1))
# seams
for name, a0, a1 in spec['seams']:
    d = off[name]
    w = 0.5 * np.clip((row - cup - 1) / 2, 0, 1)
    img = over(img, spec['colours']['dark'], w * 1.4 * np.clip(1.4 - np.abs(d) / 0.45, 0, 1))
    img = over(img, spec['colours']['piping'], w * np.clip(1.3 - np.abs(d - 0.9) / 0.4, 0, 1))
w = (b > np.radians(20)) * (b < np.radians(100)) * soft(off['strip 2 out'])
img = over(img, spec['colours']['dark'], w * 0.9 * np.clip(1.4 - np.abs(under) / 0.5, 0, 1))
img = over(img, spec['colours']['piping'], w * 0.45 * np.clip(1.3 - np.abs(under + 1) / 0.4, 0, 1))
# back: red edges of the lacing and the piping under the lace
d = np.abs(off['back lacing'])
img = over(img, tones(d < 2, 'red'), np.clip(1.5 - d / 0.6, 0, 1))
img = over(img, spec['colours']['dark'], 0.6 * np.clip(1.2 - np.abs(d - 1.5) / 0.4, 0, 1))
starts, fades = np.radians([float(v) for v in args.piping.split(',')])
w = np.clip((b - starts) / fades, 0, 1) * soft(-off['back lacing'])
img = over(img, spec['colours']['red'][2][1:], 0.85 * w * np.clip(1.8 - np.abs(down - 1.9 - 1.6 * np.clip((np.pi - b - 0.8) / 0.6, 0, 1)) / 0.6, 0, 1))

# --- cords --------------------------------------------------------------------------------------------------------------
strokes = []
for q in spec['cords']:
    for side in (1, -1) if q.get('mirror') else (1,):
        W = np.array(q['way'], float)  # px from the middle, row, px off the surface
        t = np.r_[0, np.cumsum(np.hypot(*np.diff(W[:, :2], axis=0).T))]
        m = max(4, int(t[-1] / 0.9))
        f = PchipInterpolator(t, W)(np.linspace(0, t[-1], m + 1))
        if q.get('round'):
            f = ndi.gaussian_filter1d(f, 1.2, axis=0, mode='nearest')
        ang = np.array([np.sign(x) * direction(q['view'], abs(x), y) if q['view'] == 'front' else
                        np.pi + np.sign(x) * (np.pi - direction('back', abs(x), y)) for x, y in f[:, :2]])
        ang = np.where(np.abs(f[:, 0]) < 1e-9, 0 if q['view'] == 'front' else np.pi, ang)
        out = normal(side * ang, f[:, 1])
        out = unit(ndi.gaussian_filter1d(out, 2, axis=0, mode='nearest'))
        C = at(side * ang, f[:, 1]) + out * f[:, 2:]
        strokes.append(dict(C=C, out=out, wide=np.interp(np.linspace(0, 1, m + 1), *np.array(q['wide'], float).T), thick=q.get('thick', 0.5), long=t[-1]))
# their shade on the corset
flat = np.stack([np.sin(a) * r, row, np.cos(a) * r], -1)
near = cKDTree(np.concatenate([q['C'] - q['out'] * 0.5 + [0, 0.9, 0] for q in strokes]))
some = (panel > -12) | (b > np.radians(140))
d = np.full(s.shape, 9.0)
d[some] = near.query(flat[some], distance_upper_bound=9)[0]
img = img * (1 - 0.45 * np.exp(-(np.minimum(d, 9) / 1.7) ** 2))[..., None]

# --- the lace that stands on the neckline ---------------------------------------------------------------------------------
LW, LH = UW, spec['lace height']
nl, ml = spec['lace mesh']
fine_a = np.linspace(0, 2 * np.pi, 3601)
seam = at(fine_a, top(fine_a))
arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(seam, axis=0), axis=1))]
lobes = []
for v_, w_, h_ in spec['lobes']:
    r_ = 215.0
    for _ in range(8):  # the row of the neckline at that place
        r_ = float(_neck(np.array([direction(v_, w_, r_)]))[0])
    lobes.append((np.interp(direction(v_, w_, r_), fine_a, arc), h_))
lobes = sorted(lobes + [(arc[-1] - c, h) for c, h in lobes if 0.5 < c < arc[-1] / 2 - 0.5])
lc, lh = np.array(lobes).T
lc, lh = np.r_[lc[-1] - arc[-1], lc, lc[0] + arc[-1]], np.r_[lh[-1], lh, lh[0]]
mid_ = (lc[1:] + lc[:-1]) / 2


def lobe(x):
    """height of the lace and place in its lobe (-1..1) at a place on the neckline"""
    k = np.clip(np.searchsorted(mid_, x), 1, len(lc) - 2)
    q = np.where(x < lc[k], (x - lc[k]) / (lc[k] - mid_[k - 1]), (x - lc[k]) / (mid_[k] - lc[k]))
    q = np.clip(q, -1, 1)
    a = np.interp(x, arc, fine_a)
    dip = np.interp(np.degrees(np.minimum(a, 2 * np.pi - a)), *np.array(spec['dip'], float).T)
    low_ = dip * np.interp(x, lc, lh)
    return low_ + (lh[k] - low_) * np.sqrt(1 - np.abs(q) ** 2.4), q


def lace(x, h):
    """point of the lace: x px along the neckline, h px above it"""
    a = np.interp(x, arc, fine_a)
    e = 0.12
    t = at(a + e, top(a + e)) - at(a - e, top(a - e))
    out = unit(t[..., [2, 1, 0]] * [-1, 0, 1])
    out = out * np.sign((out * np.stack([np.sin(a), 0 * a, np.cos(a)], -1)).sum(-1, keepdims=True))
    lean = np.interp(np.degrees(np.minimum(a, 2 * np.pi - a)), *np.array(spec['tilt'], float).T)[..., None]
    t = unit(t * np.array([1, 0, 1]) + t * [0, 1, 0] * lean)
    up = unit(np.cross(t, out))
    up = up * -np.sign(up[..., 1:2])
    H, q = lobe(x)
    s = h / np.maximum(H, 1e-6)
    wave = spec['curl'] * (1 - q ** 2 * 1.6) + 0.35 * np.sin(x * 2 * np.pi / 2.9)
    return at(a, top(a) + 0.4) + up * (h[..., None] - 0.4) + out * (0.5 + spec['lean'] * h + wave * s ** 1.3)[..., None], out


x = np.broadcast_to(((np.arange(LW) + 0.5) / LW * arc[-1])[None], (LH, LW))
H, q = lobe(x)
h = np.broadcast_to(((np.arange(LH) + 0.5) / LH)[:, None], (LH, LW)) * H
k = LW / arc[-1]  # texels per px
rim = np.minimum(H - h, ndi.distance_transform_edt(np.pad(np.arange(80)[:, None] / k < H[0][None], ((0, 1), (0, 0))))[np.clip((h * k).astype(int), 0, 79), np.arange(LW)[None]] / k)
b_ = np.interp(x, arc, fine_a)
b_ = np.degrees(np.minimum(b_, 2 * np.pi - b_))
open_ = np.interp(b_, *np.array(spec['open'], float).T)  # how light the holes are: skin shows in front
rng = np.random.default_rng(7)
pitch = spec['pitch']
line = np.round((h - 2.2) / (pitch * 0.86))
cell = np.round(x / pitch - 0.5 * (line % 2))
hole = np.hypot(x - (cell + 0.5 * (line % 2)) * pitch, h - 2.2 - line * pitch * 0.86)
lucky = rng.uniform(0.55, 1.0, (40, 400))[line.astype(int) % 40, cell.astype(int) % 400]
hole = np.clip(1.35 - hole / (pitch * 0.3), 0, 1) * lucky * (line >= 0) * np.clip((rim - 1.1) / 0.5, 0, 1)
gr = spec['colours']
mix = lambda name, w: np.array(gr[name][0], float) + (np.array(gr[name][1], float) - gr[name][0]) * w[..., None]
lpic = mix('lace ground', open_)
lpic = lpic * (0.92 + 0.16 * np.sin(x * 2 * np.pi / 2.9 + 0.8) * np.clip(h / 3, 0, 1))[..., None]
lpic = lpic + (mix('lace hole', open_) - lpic) * hole[..., None]
lpic = over(lpic, gr['lace rim'], np.clip(1.7 - rim / 0.55, 0, 1))
lpic = over(lpic, gr['lace rim'], 0.75 * np.clip(1.6 - h / 1.3, 0, 1))

SIDES, TH = 8, 24
for q in strokes:
    C, out = q['C'], unit(q['out'] * [1, -1, 1])
    T = unit(np.gradient(C, axis=0) * [1, -1, 1])
    out = unit(out - (out * T).sum(-1, keepdims=True) * T)
    B = np.cross(T, out)
    phi = np.linspace(0, 2 * np.pi, SIDES + 1)[:, None, None]
    k = np.clip(np.minimum(np.arange(len(C)), np.arange(len(C))[::-1]) / 1.2, 0.02, 1)[None, :, None]
    w = q['wide'][None, :, None] / 2 * k
    off_ = np.cos(phi) * B[None] * w + np.sin(phi) * out[None] * w * q['thick'] * 2
    q['P'] = C[None] + off_ * [1, -1, 1]
    N = unit(np.cos(phi) * B[None] * q['thick'] * 2 + np.sin(phi) * out[None])
    s_ = 0.5 + 0.5 * (N * unit(0.75 * out + [0, 0.55, 0])[None]).sum(-1)
    m = max(8, int(q['long'] * 8))
    s_ = ndi.zoom(s_, (TH / s_.shape[0], m / s_.shape[1]), order=1)
    q['tile'] = ramp(np.clip(s_ * 0.75 + 0.22, 0, 1), spec['colours']['cord'])
TOP = UH + 4 + LH + 4
x, y, line = 0, TOP, 0
for q in strokes:
    h, w = q['tile'].shape[0] + 4, q['tile'].shape[1] + 4
    if x + w > UW:
        x, y = 0, y + h
    q['at'] = (x + 2, y + 2)
    x, line = x + w, y + h
AH = line + -line % 16
atlas = np.zeros((AH, UW, 3))
atlas[:UH] = img
atlas[UH:UH + 2], atlas[UH + 2:UH + 4] = img[-1], lpic[0]
atlas[UH + 4:TOP - 4], atlas[TOP - 4:TOP - 2] = lpic, lpic[-1]
for q in strokes:
    (x, y), t = q['at'], q['tile']
    atlas[y - 2:y + len(t) + 2, x - 2:x + t.shape[1] + 2] = np.pad(t, ((2, 2), (2, 2), (0, 0)), 'edge')
pic = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
if args.atlas:
    pic.save(args.atlas)
jpg = io.BytesIO()
pic.save(jpg, 'JPEG', quality=92, subsampling=0)

# --- mesh and weights ---------------------------------------------------------------------------------------------------
na, nr = spec['mesh']
u, v = np.meshgrid(np.linspace(0, 1, na + 1), np.linspace(0, 1, nr + 1))
ang = np.where(u == 1, 0, u) * 2 * np.pi
y = top(ang) - spec['under lace']
G = at(ang, y + (BOT - y) * v)
polar = np.arctan2(Q[BODY][:, 0], Q[BODY][:, 2])
far = np.hypot(Q[BODY][:, 0], Q[BODY][:, 2])
pit = np.array([spec['arm pit'][k] for k in ('arm', 'trunk')], float).mean(0)  # middle of the gap between arm and trunk
trunk = (far < np.interp(Q[BODY][:, 1], *np.array(spec['trunk'], float).T)) & (np.abs(Q[BODY][:, 0]) < np.interp(Q[BODY][:, 1], pit[:, 1], pit[:, 0]))
inner = trunk & (Q[BODY][:, 1] > top(polar) + spec['below'])
names = [g.d['nodes'][i].get('name', '') for i in g.d['skins'][0]['joints']]
joints = [names.index('hips'), names.index('chest')]


def like(P):
    """weights by row: hips below, chest above. The old ones changed over within 25 px, and the front, 35 px from the
    axis, folded over itself when the trunk leaned forward in a run"""
    lo, hi = spec['bend']
    t = np.clip((P[:, 1] - lo) / (hi - lo), 0, 1)
    t = t * t * (3 - 2 * t)
    return np.stack([1 - t, t], 1)


V, F, UV, WW = [model(G).reshape(-1, 3)], [quads(nr + 1, na)], [np.stack([u, v * UH / AH], -1).reshape(-1, 2)], [like(G.reshape(-1, 3))]
u, v = np.meshgrid(np.linspace(0, 1, nl + 1), np.linspace(0, 1, ml + 1))
x = u * arc[-1]
h = v * lobe(x)[0]
L, out = lace(x, h)
L[:, -1], out[:, -1] = L[:, 0], out[:, 0]
w = like(L[0])
for sheet, turned in ((L, False), (L - out * (0.55 * (1 - 0.8 * v))[..., None], True)):  # cloth with two faces
    F.append((quads(ml + 1, nl)[:, ::-1] if not turned else quads(ml + 1, nl)) + sum(map(len, V)))
    V.append(model(sheet).reshape(-1, 3))
    UV.append(np.stack([u, (UH + 4 + v * LH) / AH], -1).reshape(-1, 2))
    WW.append(np.repeat(w[None], ml + 1, 0).reshape(-1, len(joints)))
for q in strokes:
    m, k = q['P'].shape[:2]
    F.append(quads(m, k - 1) + sum(map(len, V)))
    V.append(model(q['P']).reshape(-1, 3))
    (x, y), t = q['at'], q['tile']
    U_, V_ = np.meshgrid(np.linspace(0, 1, k), np.linspace(0, 1, m))
    UV.append(np.stack([(x + U_ * t.shape[1]) / UW, (y + V_ * t.shape[0]) / AH], -1).reshape(-1, 2))
    WW.append(np.repeat(like(q['C'])[None], m, 0).reshape(-1, len(joints)))
V, F, UV, W = (np.vstack(x) for x in (V, F, UV, WW))
W, joints = np.pad(W, ((0, 0), (0, max(0, 4 - W.shape[1])))), joints + [0] * (4 - len(joints))
order = np.argsort(-W, 1, kind='stable')[:, :4]
w4 = np.take_along_axis(W, order, 1)
w4 = np.where(w4 < 1e-3, 0, w4)
J = np.where(w4 > 0, np.array(joints)[order], 0)
W = w4 / w4.sum(1, keepdims=True)

# --- what is inside goes ------------------------------------------------------------------------------------------------
gone = (inner & (Q[BODY][:, 1] > top(polar) + 2))[face[BODY]].all(1)
# skin behind the lace lies close to it or further in
high = Q[BODY][:, 1] - top(polar)
most = np.where(inner, radius(polar, Q[BODY][:, 1]) - spec['sink'], radius(polar, top(polar)) - np.interp(high, [-11, -5], [-1.0, spec['skin']]))
inner = trunk & (high > -11) & (Q[BODY][:, 1] > 200)
r = np.minimum(far, most)[inner]  # the rest of them hang on skin or arm: under it
q = np.stack([r * np.sin(polar[inner]), Q[BODY][inner, 1], r * np.cos(polar[inner])], -1)
data[BODY]['POSITION'][inner] = model(q).astype(np.float32)
g.put(BODY, data[BODY], face[BODY][~gone])
drop = np.isin(piece, spec['drop'])
g.grow(OLD, drop, {k: v[:0] for k, v in data[OLD].items()}, np.zeros((0, 3), int))
g.add_mesh(NEW, V, F, None, J, W, BODY, uv=UV, image=jpg.getvalue(), instead=LACE)
g.pack()
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB; faces of the body that go:', int(gone.sum()))
