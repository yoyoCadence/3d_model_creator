"""A48: the features of the face as in the drawn front view: eyes, lashes, lids, brows, mouth, chin and the face colour.

The v30 face keeps its topology, bones, UVs and morph targets; only positions, targets and pictures change:
- eyes: the grids (39 x 66 eye, 27 x 85 lid, 2 x 79 lash, tubes for lines and brows) get the traced outlines; the depth
  is a quadratic fit of the old eye surface plus the old offset of each layer. Blink and HalfBlink are made again.
- irises: they were painted by vertex colours on that grid (sawtooth edges); now a picture, painted from distances and
  then corrected until, reduced to the size of the drawing, it equals the drawing (iterative back-projection).
- mouth: the default smile and jaw weights become 0; the closed slit is bent to the traced line, which is painted.
- skin: the skin pixels of the drawing, hair and features left out and filled in, baked to the old UVs where the face
  looks to the front.

Usage: python features.py turnaround.png in.glb out.glb [--spec features.json] [--paint folder]
"""
import io
import json
import sys
from pathlib import Path

import numpy as np
import scipy.ndimage as ndi
from PIL import Image
from scipy.interpolate import PchipInterpolator

import refviews
from glbedit import Glb, linear

args = sys.argv[1:]
folder = args.pop(args.index('--paint') + 1) if '--paint' in args else None
spec = args.pop(args.index('--spec') + 1) if '--spec' in args else Path(__file__).with_name('features.json')
args = [a for a in args if a not in ('--paint', '--spec')]
drawing, src, dst = args
spec = json.load(open(spec))
OFF = np.array([-0.0028, 0, -0.044])
FACE, EYES, LIDS = 'Sculpted skull and jaw', 'Curved crimson eye', 'Articulated eyelids'

g = Glb(src)
d = g.d
ref, loaded = refviews.load(drawing)
view = refviews.edges(loaded)
body = np.array(g.view(g.mesh('A1 projected body')['primitives'][0]['attributes']['POSITION']), float) + OFF
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
fv, sv = view['front'], view['side']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
ref = np.asarray(Image.open(drawing).convert('RGB'), float)


def px(X):
    """mesh frame -> column and row of the front view, column of the side view (smaller = further to the front)"""
    X = X + OFF
    return np.stack([(X[:, 0] - fx['front']) * S + fv['cx'], fv['bot'] - X[:, 1] * S, sv['cx'] - (X[:, 2] + fx['side']) * SS], -1)


def mesh(Q):
    return np.stack([(Q[:, 0] - fv['cx']) / S + fx['front'], (fv['bot'] - Q[:, 1]) / S,
                     (sv['cx'] - Q[:, 2]) / SS - fx['side']], -1) - OFF


class Part:
    """a primitive with its base shape and targets in pixels; put() writes them back"""

    def __init__(self, name, i):
        self.p = g.mesh(name)['primitives'][i]
        X = np.array(g.view(self.p['attributes']['POSITION']), float)
        self.Q = px(X)
        self.T = [px(X + np.array(g.view(t['POSITION']), float)) for t in self.p.get('targets', [])]
        self.F = np.array(g.view(self.p['indices'])).reshape(-1, 3).astype(int)

    def get(self, key):
        return np.array(g.view(self.p['attributes'][key]))

    def write(self, holder, key, A):
        g.view(holder[key], g.buf)[:] = A
        a = d['accessors'][holder[key]]
        if 'min' in a:
            A = np.array(g.view(holder[key]))
            a['min'], a['max'] = A.min(0).tolist(), A.max(0).tolist()

    def put(self):
        X = mesh(self.Q)
        self.write(self.p['attributes'], 'POSITION', X)
        for t, Q in zip(self.p.get('targets', []), self.T):
            self.write(t, 'POSITION', mesh(Q) - X)


def curve(P):
    """row as a function of the column through the traced points"""
    P = np.array(sorted(P), float)
    f = PchipInterpolator(P[:, 0], P[:, 1])
    return lambda x: f(np.clip(x, P[0, 0], P[-1, 0]))


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


face, lines, eye, lid, lash = Part(FACE, 0), Part(EYES, 0), Part(EYES, 1), Part(LIDS, 0), Part(LIDS, 1)
part = g.pieces(FACE)


def first(Q, F, at):
    """column in the side view of the foremost surface at points of the front view (rays along z)"""
    tri = Q[F]
    a, u, v = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    den = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
    ok = abs(den) > 1e-9
    a, u, v, den = a[ok], u[ok], v[ok], den[ok]
    out = np.full(len(at), np.nan)
    for i, p in enumerate(at):
        w = p - a[:, :2]
        s = (w[:, 0] * v[:, 1] - w[:, 1] * v[:, 0]) / den
        t = (u[:, 0] * w[:, 1] - u[:, 1] * w[:, 0]) / den
        k = (s >= -1e-6) & (t >= -1e-6) & (s + t <= 1 + 1e-6)
        if k.any():
            out[i] = (a[:, 2] + s * u[:, 2] + t * v[:, 2])[k].min()
    return out


# ---- mouth and chin -------------------------------------------------------------------------------------------------
line = curve(spec['mouth'])
M = np.array(spec['mouth'])
slit = part == 1  # the inside of the mouth: a closed straight slit in the base shape
lo, hi, row = face.Q[slit][:, 0].min(), face.Q[slit][:, 0].max(), np.median(face.Q[slit][:, 1])
x, y = face.Q[:, 0], face.Q[:, 1]
mid, wide = (M[0, 0] + M[-1, 0]) / 2, (M[-1, 0] - M[0, 0]) / (hi - lo)
near = np.exp(-((y - row) / 5) ** 2 / 2)
nx = x + near * np.exp(-(np.clip(abs(x - (lo + hi) / 2) - (hi - lo) / 2, 0, None) / 4) ** 2) * (mid + (x - (lo + hi) / 2) * wide - x)
beyond = np.clip(np.maximum(M[0, 0] - nx, nx - M[-1, 0]), 0, None)
ny = y + near * np.exp(-(beyond / 3) ** 2) * (line(nx) - row)
flat = abs(y - row) < 1  # shut
ny = np.where(flat & (beyond < 0.5), line(nx) - (y - row) * 0.1, ny)  # the lips overlap a little
chin = spec['chin']
ny -= chin['up'] * smooth(chin['from'], face.Q[part == 0][:, 1].max(), ny) * (face.Q[:, 2] < 935)
for A in [face.Q] + face.T:
    A[:, 0] += nx - x
    A[:, 1] += ny - y
    A[slit, 2] += 0.4  # behind the lips
face.put()
g.mesh(FACE)['weights'] = [0, 0]
g.mesh(EYES)['weights'] = [0, 0]

# ---- hairline: the scalp cap came down to the brow at her right temple, where the drawing shows skin --------------------
cap = Part('Rounded scalp hair.001', 0)
h = spec['hairline']
near = (cap.Q[:, 2] < h['depth']) & (cap.Q[:, 1] > h['row']) & (cap.Q[:, 0] < 349)
q = cap.Q[near]
to = q.copy()
to[:, 1] = q[:, 1] - 0.8 * smooth(h['from'], h['full'], q[:, 0]) * (q[:, 1] - h['row'])
skull = (face.Q, face.F[part[face.F[:, 0]] == 0])
to[:, 2] += np.nan_to_num(first(*skull, to[:, :2]) - first(*skull, q[:, :2]))
cap.Q[near] = to
cap.put()

# ---- eyes -----------------------------------------------------------------------------------------------------------
def pieces(q):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    E = np.r_[q.F[:, [0, 1]], q.F[:, [1, 2]]]
    n = len(q.Q)
    return connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), directed=False)[1]


ps, pl, pa, pi = pieces(eye), pieces(lid), pieces(lash), pieces(lines)
skull = (face.Q, face.F[part[face.F[:, 0]] == 0])
LAYER = dict(eye=0.0, lid=0.35, line=0.45, corner=0.55, shut=0.7, lash=0.95)  # pixels in front of the eye surface
report = {}
turned = np.zeros(len(lines.F), bool)
for e in spec['eyes']:
    k = e['piece']
    i = np.nonzero(ps == k)[0]
    old = eye.Q[i].copy()
    A = lambda q: np.c_[np.ones(len(q)), q[:, 0] - 349, q[:, 1] - 102, (q[:, 0] - 349) ** 2, (q[:, 1] - 102) ** 2, (q[:, 0] - 349) * (q[:, 1] - 102)]
    fit = np.linalg.lstsq(A(old), old[:, 2], rcond=None)[0]
    report[e['name']] = dict(fit=float(abs(A(old) @ fit - old[:, 2]).max()))
    grid = np.stack(np.meshgrid(np.arange(314.5, 383.5, 1.0), np.arange(84.5, 111.5, 1.0)), -1).reshape(-1, 2)
    grid = grid[(grid[:, 0] < 349) == (k == 0)]
    c = first(*skull, grid)
    from scipy.interpolate import LinearNDInterpolator
    behind = LinearNDInterpolator(grid[~np.isnan(c)], c[~np.isnan(c)])

    def place(xy, layer):
        """depth: on the eye surface, but in front of the skull"""
        z = A(xy) @ fit
        b = behind(xy)
        return np.c_[xy, np.where(np.isnan(b), z, np.minimum(z, b - 0.25)) - LAYER[layer]]

    up, down, top, under = curve(e['upper']), curve(e['lower']), curve(e['lash top']), curve(e['lash bottom'])
    a, b = sorted((e['upper'][0][0], e['upper'][-1][0]))
    # the eye itself
    x0, x1 = old[:, 0].min(), old[:, 0].max()
    rows = np.repeat(np.arange(39), 66) / 38
    x = a + (old[:, 0] - x0) / (x1 - x0) * (b - a)
    eye.Q[i] = place(np.c_[x, up(x) - 0.2 + rows * (down(x) - up(x) + 0.2)], 'eye')
    for T in eye.T:
        T[i] = eye.Q[i]
    # the lid: rolled up behind the lashes, unrolled over the whole eye; the lashes close to an arc above its lower edge
    ends = sorted((e['upper'][0], e['upper'][-1]))
    s_ = lambda x: np.clip((x - a) / (b - a), 0, 1)
    arc = lambda x: ends[0][1] + (ends[1][1] - ends[0][1]) * s_(x) + e['closed'] * 4 * s_(x) * (1 - s_(x))
    i = np.nonzero(pl == k)[0]
    x = a + (lid.Q[i, 0] - lid.Q[i, 0].min()) / np.ptp(lid.Q[i, 0]) * (b - a)
    rows = np.repeat(np.arange(27), 85) / 26
    roof = up(x) - 0.45 * (up(x) - np.minimum(top(x), up(x)))
    lid.Q[i] = place(np.c_[x, roof + 0.02 * rows], 'lid')
    away = s_(x) if k == 0 else 1 - s_(x)  # from the outer corner, where the lid also hides the dark strip
    x2 = x + (-1 if k == 0 else 1) * (e['corner width'] + 0.3) * (1 - away) ** 3
    lid.T[0][i] = place(np.c_[x2, roof + rows * (down(x) + 0.9 * np.sqrt(away) * (1 - away) * 2 + 0.35 - roof)], 'shut')
    lid.T[1][i] = place(np.c_[x, roof + rows * 0.55 * (arc(x) - roof)], 'lid')
    # the lashes: a strip between two edges, wide at the outer corner
    i = np.nonzero(pa == 2 * 2 * k)[0] if (pa == 2 * 2 * k).sum() == 158 else np.nonzero(pa == np.argsort(-np.bincount(pa))[k])[0]
    assert len(i) == 158 and (lash.Q[i, 0].mean() < 349) == (k == 0)
    P = np.array(sorted(e['lash top']))
    x = P[0, 0] + (lash.Q[i, 0] - lash.Q[i, 0].min()) / np.ptp(lash.Q[i, 0]) * (P[-1, 0] - P[0, 0])
    L = np.array(sorted(e['lash bottom']))
    out = (x > L[0, 0]) & (x < L[-1, 0])
    low = np.where(out, under(x), up(x))
    high = np.minimum(top(x), low - 0.05)
    lower = np.arange(158) % 2 == 0
    shut = np.where((x > a) & (x < b), arc(x) - up(x), 0)
    lash.Q[i] = place(np.c_[x, np.where(lower, low, high)], 'lash')
    for T, part_, thin in ((lash.T[0], 1.0, 0.6), (lash.T[1], 0.55, 0.85)):
        T[i] = place(np.c_[x, np.where(lower, low, low + (high - low) * thin) + shut * part_], 'lash')
    # the three single lashes: folded into the corner
    for j in np.unique(pa):
        i = np.nonzero(pa == j)[0]
        if len(i) == 4 and (lash.Q[i, 0].mean() < 349) == (k == 0):
            c = np.array([[(L[0, 0] + L[-1, 0]) / 2, 0]])
            c[0, 1] = (top(c[0, 0]) + under(c[0, 0])) / 2
            lash.Q[i] = place(c + (lash.Q[i, :2] - lash.Q[i, :2].mean(0)) * 0.1, 'lid')
            for T in lash.T:
                T[i] = lash.Q[i]
    # the lines: fold of the lid, lower rim, dark outer corner, brow
    side = [j for j in np.unique(pi) if (lines.Q[pi == j, 0].mean() < 349) == (k == 0)]
    size = {j: (pi == j).sum() for j in side}
    tubes = sorted((j for j in side if size[j] == 287), key=lambda j: lines.Q[pi == j, 1].mean())
    brow = [j for j in side if size[j] == 189][0]
    rim = [j for j in side if size[j] == 62][0]
    for j, pts, n, r in ((tubes[0], e['crease'], 41, 0.16), (tubes[1], [[q, down(q) + 0.1] for q in np.linspace(a, b, 40)], 41, 0.12),
                         (brow, e['brow'], 27, spec['brow width'] / 2)):
        i = np.nonzero(pi == j)[0].reshape(n, 7)
        ring = lines.Q[i]
        away = lines.T if j == brow else []
        moved = [T[i] - ring for T in away]
        f = curve(pts)
        p0, p1 = min(q[0] for q in pts), max(q[0] for q in pts)
        c = ring.mean(1)
        t = (c[:, 0] - c[:, 0].min()) / np.ptp(c[:, 0])
        x = p0 + t * (p1 - p0)
        slope = (f(x + 0.05) - f(x - 0.05)) / (np.minimum(x + 0.05, p1) - np.maximum(x - 0.05, p0))
        thick = r * np.clip(np.minimum(t, 1 - t) / 0.3, 0.12, 1) ** 0.6
        th = np.arange(7) / 6 * 2 * np.pi
        n2 = np.stack([-slope, np.ones(n)], -1) / np.hypot(slope, 1)[:, None]
        C = place(np.c_[x, f(x)], 'line')
        lines.Q[i] = C[:, None] + thick[:, None, None] * (np.cos(th)[None, :, None] * np.c_[n2, np.zeros(n)][:, None]
                                                         + np.sin(th)[None, :, None] * np.array([0, 0, 0.6]))
        for T, m in zip(lines.T, moved or [0, 0]):
            T[i] = lines.Q[i] + m
    i = np.nonzero(pi == rim)[0].reshape(31, 2)
    c = lines.Q[i].mean(1)
    P = np.array(e['corner'], float)
    t = (c[:, 0] - c[:, 0].min()) / np.ptp(c[:, 0])
    t = t if k == 0 else 1 - t  # 0 at the corner of the eye
    x = P[0, 0] + t * (P[1, 0] - P[0, 0])
    w = e['corner width'] * (1 - t) ** 0.8
    sign = -1 if k == 0 else 1
    lines.Q[i[:, 0]] = place(np.c_[x - sign * 0.1, down(x)], 'corner')
    lines.Q[i[:, 1]] = place(np.c_[x + sign * w * 0.85, down(x) + w * 0.35], 'corner')
    for T in lines.T:
        T[i] = lines.Q[i]
    # v30 has this strip of the right eye the wrong way round, so a viewer that culls back faces never showed it
    f = lines.F[pi[lines.F[:, 0]] == rim]
    q = lines.Q[f][:, :, :2]
    u, v = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    if (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]).sum() > 0:
        turned |= pi[lines.F[:, 0]] == rim

# ---- pictures -------------------------------------------------------------------------------------------------------
UP = 12  # texels per pixel of the drawing in the skin picture
X0, Y0, X1, Y1 = 296, 56, 404, 148
crop = ref[Y0:Y1, X0:X1]


def lab(rgb):
    from skimage.color import rgb2lab
    return rgb2lab(np.clip(rgb, 0, 255) / 255)


def inside(poly, x, y):
    n, hit = len(poly), np.zeros(np.shape(x), bool)
    for i in range(n):
        (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
        if ay != by:
            hit ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
    return hit


def grid(x0, y0, x1, y1, k):
    return np.meshgrid(x0 + (np.arange((x1 - x0) * k) + 0.5) / k, y0 + (np.arange((y1 - y0) * k) + 0.5) / k)


def reduce(im, k):
    """to the size of the drawing: its blur, then the mean over each pixel"""
    im = np.stack([ndi.gaussian_filter(im[..., c], 0.45 * k, mode='nearest') for c in range(3)], -1)
    h, w = im.shape[0] // k, im.shape[1] // k
    return im.reshape(h, k, w, k, 3).mean((1, 3))


def enlarge(im, k):
    return np.stack([ndi.zoom(im[..., c], k, order=3, mode='nearest', grid_mode=True) for c in range(3)], -1)


def match(im, target, mask, k, steps=5, limit=60, soft=0.7):
    """iterative back-projection: a correction, smoothed over `soft` pixels against ringing, that brings the reduced
    picture to the drawing where mask is 1"""
    add = np.zeros(target.shape)
    for _ in range(steps):
        e = (target - reduce(np.clip(im + enlarge(add, k), 0, 255), k)) * mask[..., None]
        add += np.stack([ndi.gaussian_filter(e[..., c], soft) for c in range(3)], -1) * 0.9
        add = np.clip(add, -limit, limit)
    return np.clip(im + enlarge(add, k), 0, 255)


# skin: bright, warm pixels inside the face, without hair, eyes, brows and their blurred edges
Xp, Yp = grid(X0, Y0, X1, Y1, 1)
L = lab(crop)
jaw = [[318, 84], [380, 84], [380.5, 112], [377, 122], [371, 130], [361, 136], [349.5, 140], [338, 136], [327, 129.5], [321, 122], [317.5, 112]]
skin = inside(jaw, Xp, Yp) & (L[..., 0] > 74) & (L[..., 1] > 2) & (L[..., 1] < 22)
for e in spec['eyes']:
    ring = [[p[0], p[1] - 1.2] for p in sorted(e['lash top'])] + [[p[0], p[1] + 1.6] for p in sorted(e['lower'], reverse=True)]
    skin &= ~inside(ring, Xp, Yp)
mouth = (abs(Xp - 349.2) < 11.5) & (abs(Yp - 125.5) < 4.5)
skin = ndi.binary_opening(skin, np.ones((2, 2))) & ndi.binary_erosion(skin | mouth, np.ones((3, 3)))
use = (skin & ~((abs(Xp - 349.2) < 10.4) & (Yp > 121.8) & (Yp < 129.2))).astype(float)
fill, weight = np.zeros_like(crop), np.zeros(use.shape)
brow = 1 - smooth(97, 101, Yp)  # under the hair: only small patches of shaded skin are seen there
nose = np.exp(-(((Xp - 349) / 5.5) ** 4 + ((Yp - 115) / 7) ** 4))
for s in (0.5, 2.2, 4, 8, 25):  # sharp at the nose only; each hole from the narrowest blur that reaches it
    w = ndi.gaussian_filter(use, s)
    c = np.stack([ndi.gaussian_filter(crop[..., q] * use, s) for q in range(3)], -1) / np.maximum(w, 1e-9)[..., None]
    a = np.clip(w / 0.35, 0, 1) * (1 - weight) * (nose if s < 1 else 1 if s > 5 else 1 - brow)
    fill += c * a[..., None]
    weight += a
fill /= np.maximum(weight, 1e-9)[..., None]
fill = np.stack([ndi.gaussian_filter(fill[..., q], 0.6) for q in range(3)], -1)
paint = enlarge(fill, UP)
x, y = grid(X0, Y0, X1, Y1, UP)
m = curve(spec['mouth'])(x)
t = np.clip((x - M[0, 0]) / (M[-1, 0] - M[0, 0]), 0, 1)
end = smooth(0, 0.06, t) * smooth(0, 0.06, 1 - t)
corner = abs(2 * t - 1)
wide = 0.42 + 0.25 * corner ** 3
ink = np.exp(-np.clip(abs(y - m) - wide * 0.5, 0, None) ** 2 / (2 * 0.24 ** 2)) * end
tint = np.array([[196, 138, 132]]) * (1 - corner[..., None] ** 2) + np.array([[122, 72, 70]]) * corner[..., None] ** 2
lip = np.exp(-((y - m - 1.3) / 0.8) ** 2) * smooth(0, 0.3, t) * smooth(0, 0.3, 1 - t) * (y > m)
paint = paint * (1 - 0.3 * lip[..., None]) + np.array([214, 158, 152]) * 0.3 * lip[..., None]
paint = paint * (1 - ink[..., None]) + tint * ink[..., None]
soft = ndi.gaussian_filter(mouth.astype(float), 0.8)
paint = match(paint, crop, soft, UP, steps=3, limit=30)

# bake it to the picture of the face (shared with the lids), the vertex colours go into the picture
im = Image.open(io.BytesIO(g.image(FACE))).convert('RGB')
W, H = im.size
base = linear(np.asarray(im) / 255.)
uv, C, N = face.get('TEXCOORD_0').astype(float), face.get('COLOR_0')[:, :3] / 65535, face.get('NORMAL').astype(float)
Qf = face.Q
new, done = base.copy(), np.zeros((H, W), bool)
to8 = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - 0.055) * 255
for f in face.F[part[face.F[:, 0]] == 0]:
    q = uv[f] * [W, H]
    x0, y0 = np.floor(q.min(0)).astype(int) - 1
    x1, y1 = np.ceil(q.max(0)).astype(int) + 1
    gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(max(y0, 0), min(y1, H)) + 0.5)
    u, v = q[1] - q[0], q[2] - q[0]
    den = u[0] * v[1] - u[1] * v[0]
    if abs(den) < 1e-9:
        continue
    s = ((gx - q[0, 0]) * v[1] - (gy - q[0, 1]) * v[0]) / den
    t = (u[0] * (gy - q[0, 1]) - u[1] * (gx - q[0, 0])) / den
    pad = 1.0 / np.sqrt(abs(den))  # about one texel around the triangle
    k = (s > -pad) & (t > -pad) & (s + t < 1 + pad)
    if not k.any():
        continue
    B = np.stack([1 - s[k] - t[k], s[k], t[k]], -1)
    core = (B > -1e-6).all(1)
    ix, iy = (np.floor(gx[k]).astype(int)) % W, np.floor(gy[k]).astype(int)
    take = core | ~done[iy, ix]
    B, ix, iy = B[take], ix[take], iy[take]
    done[iy, ix] |= core[take]
    P, n = B @ Qf[f], B @ N[f]
    front = smooth(0.3, 0.62, n[:, 2] / np.linalg.norm(n, axis=1)) * smooth(Y0 + 6, Y0 + 24, P[:, 1])
    at = [(P[:, 1] - Y0) * UP - 0.5, (P[:, 0] - X0) * UP - 0.5]
    c = np.stack([ndi.map_coordinates(paint[..., q_], at, order=1, mode='nearest') for q_ in range(3)], -1)
    new[iy, ix] = base[iy, ix] * (B @ C[f]) * (1 - front[:, None]) + linear(c / 255) * front[:, None]
for q in (face, lid):
    c = q.get('COLOR_0')
    keep = c[part == 1] if q is face else None
    c[:, :3] = 65535
    if keep is not None:
        c[part == 1] = keep
    q.write(q.p['attributes'], 'COLOR_0', c)


def replace(name, i, rgb):
    out = io.BytesIO()
    Image.fromarray(np.clip(rgb + 0.5, 0, 255).astype(np.uint8)).save(out, 'JPEG', quality=93, subsampling=0)
    t = d['materials'][g.mesh(name)['primitives'][i]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    image = d['images'][d['textures'][t]['source']]
    g.buf.extend(bytes(-len(g.buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(g.buf), byteLength=len(out.getvalue())))
    g.buf.extend(out.getvalue())
    g.buf.extend(bytes(-len(g.buf) % 4))
    image.update(bufferView=len(d['bufferViews']) - 1, mimeType='image/jpeg')
    return len(out.getvalue())


kb = [replace(FACE, 0, to8(new))]

# the eyes: 24 x 16 pixels of the drawing each, one above the other
K, EW, EH = 40, 24, 16
sheet = np.zeros((2 * EH * K, EW * K, 3))
euv = eye.get('TEXCOORD_0').astype(float)
mix = lambda a, b, t: a + (np.asarray(b, float) - a) * np.asarray(t)[..., None]
for n, e in enumerate(spec['eyes']):
    ex = int(round(np.mean([p[0] for p in e['upper']]))) - EW // 2
    ey = 95
    x, y = grid(ex, ey, ex + EW, ey + EH, K)
    (cx, cy), (rx, ry) = e['iris']['at'], e['iris']['radius']
    u, v = (x - cx) / rx, (y - cy) / ry
    r, ang = np.hypot(u, v), np.arctan2(v, u)
    up = curve(e['upper'])(x)
    c = np.full(x.shape + (3,), 236.) + [0, -6, -4]
    aa = 0.05 / rx * 2
    streak = 0.5 + 0.5 * np.sin(ang * 46 + 2 * np.sin(ang * 7)) * np.sin(ang * 17 + 1)
    if e['iris']['kind'] == 'red':
        i = mix(np.full(c.shape, [78., 24, 34]), [160, 28, 42], smooth(-0.55, 0.25, v))
        i = mix(i, [232, 128, 132], smooth(0.1, 0.6, v) * smooth(1.02, 0.6, r))
        i = mix(i, [255, 150, 120], 0.25 * streak * smooth(0.35, 0.7, r) * smooth(0.95, 0.8, r) * smooth(-0.4, 0.6, v))
        i = mix(i, [62, 8, 20], smooth(1.35, 0.7, np.hypot(u / 0.33, (v + 0.06) / 0.36)))
        i = mix(i, [206, 20, 36], 0.7 * smooth(0.32, 0.1, np.hypot(u / 1.6, v - 0.36)))
        i = mix(i, [50, 26, 36], smooth(0.8, 0.95, r))
        lights = [[325.4, 103.9, 0.55, 0.7, 0.95], [326.5, 99.7, 0.5, 0.6, 0.45]]
    else:
        i = mix(np.full(c.shape, [178., 122, 38]), [226, 176, 62], smooth(-0.6, 0.2, v))
        i = mix(i, [248, 218, 112], smooth(0.1, 0.8, v) * smooth(0.98, 0.6, r))
        i = mix(i, [255, 236, 150], 0.22 * streak * smooth(0.3, 0.6, r) * smooth(0.95, 0.8, r))
        dial = np.zeros(x.shape)
        for h in range(12):  # the clock: hour marks and two hands
            q = np.radians(30 * h)
            along, off = u * np.sin(q) - v * np.cos(q), abs(u * np.cos(q) + v * np.sin(q)) * rx
            long = 0.7 if h % 3 == 0 else 0.77
            dial = np.maximum(dial, smooth(0.16, 0.1, off) * smooth(long - 0.01, long + 0.01, along) * smooth(0.89, 0.87, along))
        for q, size, w in ((np.radians(-38), 0.62, 0.16), (np.radians(62), 0.48, 0.2)):
            along, off = u * np.sin(q) - v * np.cos(q), abs(u * np.cos(q) + v * np.sin(q)) * rx
            dial = np.maximum(dial, smooth(w + 0.03, w - 0.03, off) * smooth(-0.02, 0.02, along) * smooth(size + 0.02, size - 0.02, along))
        i = mix(i, [122, 78, 30], 0.75 * dial)
        i = mix(i, [150, 100, 36], 0.7 * smooth(0.06, 0.0, abs(r - 0.93)))
        i = mix(i, [54, 38, 30], smooth(1.1, 0.85, np.hypot(u * rx, v * ry) / 1.15))
        i = mix(i, [92, 60, 30], smooth(0.9, 0.99, r))
        lights = [[370.6, 106.2, 0.75, 0.6, 0.85], [364.7, 100.2, 0.55, 0.6, 0.35]]
    for lx, ly, a, b, s in lights:
        i = mix(i, [255, 246, 238], s * smooth(1.08, 0.92, np.hypot((x - lx) / a, (y - ly) / b)))
    c = mix(c, i, smooth(1 + aa, 1 - aa, r))
    c *= (1 - 0.42 * smooth(1.9, 0.1, y - up))[..., None]  # shadow of the upper lid
    xp, yp = grid(ex, ey, ex + EW, ey + EH, 1)
    target = ref[ey:ey + EH, ex:ex + EW]
    P = [[p[0], p[1]] for p in sorted(e['upper'])] + [[p[0], p[1]] for p in sorted(e['lower'], reverse=True)]
    fine = inside(P, x, y).astype(float).reshape(EH, K, EW, K).mean((1, 3))
    mask = (ndi.uniform_filter(fine, 3) > 0.97).astype(float)
    dark = lab(target)
    hair = (dark[..., 0] < 45) & (np.hypot(dark[..., 1], dark[..., 2]) < 14) & (np.hypot((xp - cx) / rx, (yp - cy) / ry) > 1)
    mask *= 1 - ndi.gaussian_filter(ndi.binary_dilation(hair).astype(float), 0.5)
    before = np.abs(reduce(c, K) - target)[mask > 0.5].mean()
    c = match(c, target, ndi.gaussian_filter(mask, 0.5) * (mask > 0), K, limit=50)
    report[e['name']].update(before=float(before), after=float(np.abs(reduce(c, K) - target)[mask > 0.5].mean()), pixels=int((mask > 0.5).sum()))
    sheet[n * EH * K:(n + 1) * EH * K] = c
    i = ps == e['piece']
    euv[i] = (eye.Q[i, :2] - [ex, ey]) / [EW, 2 * EH] + [0, n / 2]
kb.append(replace(EYES, 1, sheet))
eye.write(eye.p['attributes'], 'TEXCOORD_0', euv)
c = eye.get('COLOR_0')
c[:] = 65535
eye.write(eye.p['attributes'], 'COLOR_0', c)

# line colours; the clock of the old eye (its marks stood in front of the iris) goes: it is in the picture now
c = lines.get('COLOR_0')
rgb = lambda *q: np.r_[np.round(linear(np.array(q) / 255.) * 65535), 65535].astype(c.dtype)
gone = np.zeros(len(c), bool)
for j in np.unique(pi):
    i = pi == j
    n = i.sum()
    if n == 14:
        gone |= i
    elif n == 287:
        rows = lines.Q[i, 1].mean()
        c[i] = rgb(176, 124, 118) if rows < 98 else rgb(206, 158, 152)
    elif n == 189:
        c[i] = rgb(92, 62, 62)
    else:
        c[i] = rgb(46, 32, 36)
lines.write(lines.p['attributes'], 'COLOR_0', c)
for q in (eye, lid, lash, lines):
    q.put()
lines.F[turned] = lines.F[turned][:, ::-1]
F = lines.F[~gone[lines.F[:, 0]]]
lines.p['indices'] = g.add(F.astype('<u4').ravel(), 34963)
g.pack()
g.save(dst)
report['jpeg bytes'] = kb
print(json.dumps(report))
if folder:
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    for name, im in (('skin', paint), ('eyes', sheet), ('uv', to8(new)), ('mask', enlarge(np.repeat(use[..., None] * 255, 3, -1), 6))):
        Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(folder / (name + '.png'))
