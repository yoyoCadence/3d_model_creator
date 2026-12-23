"""A54: the sleeves - puffed sleeve with a laced slit, ruffles above and below, bow - as one clean mesh per arm.

Usage: python armsleeve.py turnaround.png in.glb out.glb [--spec armsleeve.json] [--upper sleeve.json] [--skirt skirt.json]
       [--atlas a.png]

The outlines of A36 and A38 are right, but the pictures on them were gathered from single drawn pixels: blotches where two
views meet, flat ruffles with smeared folds, lacing that lies on the sleeve like tape. Turned upright, the four drawn arms
(front and back view, left and right) agree to about a pixel, so they are a good ruler. Here:
- the sleeve is a tube with a sunk slit on the outer side. Its folds are soft shading in the drawing, so that shading is
  taken over as such: lightness of the cloth in the front and the back view, without the pixels of ribbons and edges,
  smoothed, blended by how squarely a view sees the cloth, then turned into the cloth colours of the drawing;
- the four ruffles are cloth in round folds with narrow creases, painted by light on the folds;
- lacing: cords that stand off the sleeve; bow: ribbons between the drawn outline and its hole, front view and side view.
Weights: by the distance down the arm (upper arm to forearm over the elbow; for the skin above see armweights.py); every
ribbon of the bow keeps those of the old one, with its spring bones.

A61 (--spec cuffhem.json) is a spec "from" another one with some values changed: it takes the place of the mesh `bows`, and
a ruffle with "trace" follows the drawn hem point by point, with folds that lie over each other.
A67 (--spec sleeveruffle.json): the ruffles above and below the red cord are cups (widest half way up, the edge curls in) with
more and uneven folds; "puff" = the panel under the lacing swells between the cords; the loops of the bow lie on the ruffle.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb
from rings import quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
here = Path(__file__)
ap.add_argument('--spec', default=str(here.with_name('armsleeve.json')))
ap.add_argument('--upper', default=str(here.with_name('sleeve.json')), help='frame and outlines of the bow')
ap.add_argument('--skirt', default=str(here.with_name('skirt.json')))
ap.add_argument('--atlas')
args = ap.parse_args()


def read_spec(path):
    s = json.load(open(path))
    if 'from' in s:  # another spec with other values; "change" = by the name of the flounce
        whole = read_spec(Path(path).with_name(s['from']))
        whole['flounces'] = {k: {**q, **s['change'].get(k, {})} for k, q in whole['flounces'].items()}
        whole['colours'].update(s.pop('colours', {}))
        s = {**whole, **s}
    return s


spec = read_spec(args.spec)
bow, base = (json.load(open(p)) for p in (args.upper, args.skirt))
ref, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv, bv = (views[k] for k in ('front', 'side', 'back'))
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
BODY, BOWS = spec.get('skin', 'A1 projected body'), spec.get('bows', 'A36 sleeve bows')
NEW, TEX = spec['name'], spec['texels']
body = np.array(g.view(g.mesh(BODY)['primitives'][0]['attributes']['POSITION']), float) + OFF
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
MID = base['mirror'] / 2
x0 = (MID - fv['cx']) / S + fx['front']
COL = spec['colours']
CENTRE = np.array(bow['frame']['centre'], float)
AX = np.array(bow['frame']['axis'], float)
AX /= np.linalg.norm(AX)
UX = np.array([AX[1], -AX[0]])
CS = bow['frame']['side']


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# arm frame: t down the arm from the red band, u outwards across it, w forward (px of the drawing); always her left arm
def world(P):
    """arm frame -> px from the middle, turnaround row, side column"""
    xy = CENTRE + P[..., :1] * AX + P[..., 1:2] * UX
    return np.stack([xy[..., 0] - MID, xy[..., 1], CS - P[..., 2]], -1)


def arm(Q):
    d = np.stack([Q[..., 0] + MID, Q[..., 1]], -1) - CENTRE
    return np.stack([d @ AX, d @ UX, CS - Q[..., 2]], -1)


def model(P, side):
    Q = world(P)
    return np.stack([x0 + side * Q[..., 0] / S, (fv['bot'] - Q[..., 1]) / S, (sv['cx'] - Q[..., 2]) / SS - fx['side']], -1) - OFF


def local(V, side):
    V = V.astype(float) + OFF
    return arm(np.stack([side * (V[..., 0] - x0) * S, fv['bot'] - V[..., 1] * S, sv['cx'] - (V[..., 2] + fx['side']) * SS], -1))


UP = np.array([-AX[1], -UX[1], 0])  # up in the arm frame (rows grow downwards)


def normals(at, a, b, ea, eb, out):
    """outer normal of a surface at(a, b) in the arm frame; out = where outside is"""
    n = np.cross(at(a + ea, b) - at(a - ea, b), at(a, b + eb) - at(a, b - eb))
    return unit(n) * np.where((n * out).sum(-1, keepdims=True) < 0, -1, 1)


def light(n, out):
    """0 .. 1: from above and the left of whoever faces the place"""
    ahead = unit(out - (out * UP).sum(-1, keepdims=True) * UP)
    return 0.5 + 0.5 * (n * unit(0.75 * ahead + 0.5 * UP + 0.3 * np.cross(ahead, UP))).sum(-1)


def ramp(x, stops):
    p, c = [s[0] for s in stops], np.array([s[1:] for s in stops], float)
    return np.stack([np.interp(x, p, c[:, k]) for k in range(3)], -1)


def over(img, colour, w):
    return img + (np.asarray(colour, float) - img) * np.clip(w, 0, 1)[..., None]


def rank(s, some=None):
    q = np.linspace(0, 1, 201)
    x = s if some is None else s[some]
    return np.interp(s, np.quantile(x, q) + q * 1e-6, q)


# --- sleeve -------------------------------------------------------------------------------------------------------------
T_ = np.array(spec['tube'], float)
tube_k = [PchipInterpolator(T_[:, 0], T_[:, i]) for i in range(1, 5)]
SL = np.array(spec['slit'], float)
G0, G1 = spec['gather']


def slit(t, w):
    """px from the edge of the slit, inside > 0"""
    half, mid = (np.interp(t, SL[:, 0], SL[:, k]) for k in (1, 2))
    return np.where(t > SL[0, 0], half - np.abs(w - mid), -9.0)


def tube(phi, t, plain=False):
    t = np.clip(t, T_[0, 0], T_[-1, 0])
    u0, u1, wh, wc = (f(t) for f in tube_k)
    c, s = np.cos(phi), np.sin(phi)
    p = 2 / 2.25  # a little fuller than an ellipse
    c, s = np.sign(c) * np.abs(c) ** p, np.sign(s) * np.abs(s) ** p
    P = np.stack([t + 0 * phi, (u0 + u1) / 2 + (u1 - u0) / 2 * c, wc + wh * s], -1)
    if plain:
        return P
    deep = np.interp(t, SL[:, 0], SL[:, 3]) * np.clip(slit(t, P[..., 2]) / 1.2, 0, 1) * (c > 0)
    turns = np.clip(np.minimum(t - G0, G1 - t) / 1.5, 0, 1) * 0.55 * np.cos((t - G0 + 1.2 * np.sin(phi * 2 + 1)) / (G1 - G0) * 2 * np.pi * 3)
    if 'puff' in spec:  # the panel under the lacing swells between the cords: [t, px]
        half, mid = (np.interp(t, SL[:, 0], SL[:, k]) for k in (1, 2))
        deep = -PchipInterpolator(*np.array(spec['puff'], float).T)(np.clip(t, spec['puff'][0][0], spec['puff'][-1][0])) \
            * np.clip(1 - ((P[..., 2] - mid) / half) ** 2, 0, 1) ** 0.8 * (c > 0)
    r = np.stack([0 * c, c, s], -1)
    return P + r * (turns - deep)[..., None]


out_of = lambda phi: np.stack([0 * phi, np.cos(phi), np.sin(phi)], -1)
lab = rgb2lab(np.clip(ref, 0, 1))
cloth = (lab[..., 0] < 44) & (lab[..., 1] < 12) & (lab[..., 2] < 10)
red = ndi.binary_dilation((lab[..., 1] > 16) & (lab[..., 2] > 2) & (lab[..., 0] < 60), iterations=2)
cloth = ndi.binary_erosion(cloth, iterations=1) & ~red
soft = 0.7
Lm = ndi.gaussian_filter(np.where(cloth, lab[..., 0], 0), soft)
Mm = ndi.gaussian_filter(cloth.astype(float), soft)


def drawn(P, n, side):
    """lightness of the cloth as the front and the back view show it -> value, weight"""
    Q = world(P)
    val, wt = 0, 0
    for col, face in ((MID + side * Q[..., 0], n[..., 2]), (bv['cx'] + fv['cx'] - MID - side * Q[..., 0], -n[..., 2])):
        at = [Q[..., 1] - 0.5, col - 0.5]
        m = ndi.map_coordinates(Mm, at, order=1)
        v = ndi.map_coordinates(Lm, at, order=3) / np.maximum(m, 0.05)
        w = np.clip(face - 0.12, 0, 1) ** 2 * np.clip((m - 0.35) / 0.4, 0, 1)
        val, wt = val + v * w, wt + w
    return val, wt


tiles, parts = {}, []


def grid(name, P, u, v, sides, flip, weight='t', home=None):  # home: where the same points of the old mesh are
    parts.append(dict(name=name, P=P, u=u, v=v, sides=sides, flip=flip, weight=weight, home=home))


TW, TH = 112 * TEX, int((T_[-1, 0] - T_[0, 0]) * TEX)
phi, t = np.meshgrid((np.arange(TW) + 0.5) / TW * 2 * np.pi, T_[0, 0] + (np.arange(TH) + 0.5) / TEX)
P = tube(phi, t)
n = normals(tube, phi, t, 0.02, 0.5, out_of(phi))
flat = normals(lambda a, b: tube(a, b, True), phi, t, 0.05, 1.5, out_of(phi))
in_ = slit(t, P[..., 2]) * (np.cos(phi) > 0) - 9 * (np.cos(phi) <= 0)
ls = [np.array(rgb2lab(np.array([[c[1:]]], float) / 255))[0, 0, 0] for c in COL['cloth']]
smooth = lambda a, s: ndi.gaussian_filter(a, s, mode=('nearest', 'wrap'))
for side in (1, -1):
    val, wt = drawn(P, flat, side)
    free = np.clip((-in_ - 1.0) / 2, 0, 1)  # the edge of the slit is a line of its own
    val, wt = val * free, wt * free
    a = smooth(val, 3) + 0.01 * smooth(val, 9)
    a = a / np.maximum(smooth(wt, 3) + 0.01 * smooth(wt, 9), 1e-9)
    far = smooth(val, 26) / np.maximum(smooth(wt, 26), 1e-6)
    k = smooth(np.clip(smooth(np.minimum(wt, 0.3), 9) / 0.12, 0, 1), 6)
    L = far + 1.12 * (a - far) * k + 5 * (1 - k) * (light(n, out_of(phi)) - 0.72)
    img = np.stack([np.interp(L, ls, [c[1 + j] for c in COL['cloth']]) for j in range(3)], -1)
    # the band into which it is gathered
    b = np.clip(np.minimum(t - G0, G1 - t) / 0.7 + 0.5, 0, 1)
    s = light(n, out_of(phi)) + 0.12 * smooth(np.random.default_rng(3).normal(size=t.shape), (3, 26)) / 0.02
    img = over(img, ramp(rank(s, b > 0.9), COL['gather']), b)
    img = over(img, COL['dark'], 0.6 * np.clip(1.3 - np.abs(t - G0) / 0.6, 0, 1))
    # slit: a darker inset, a seam along its edge
    s = 0.6 + 0.25 * np.clip(in_ / 7, 0, 1) + 0.15 * np.sin(t / 26 + 1)
    s = s - 0.5 * np.exp(-np.clip(in_, 0, None) / 1.3)
    low = np.clip((t - 98) / 4, 0, 1)  # lace at its lower end
    dots = np.clip(1.4 - np.hypot((t % 3.2) - 1.6, ((P[..., 2] + 1.6 * (np.floor(t / 3.2) % 2)) % 3.2) - 1.6) / 0.75, 0, 1)
    pan = ramp(np.clip(s, 0, 1), COL['panel'])
    if 'panel_red' in spec:  # red lining that shows along the edge of the slit: colour, how much, px, from t on
        c_, much, reach, start = spec['panel_red']
        pan = over(pan, c_, much * np.exp(-np.clip(in_, 0, None) / reach) * np.clip((t - start) / 12, 0, 1))
    pan = over(pan, over(np.broadcast_to(np.array(COL['dark'], float), pan.shape), COL['edge'], spec.get('dots', 0.75) * dots), low)
    img = over(img, pan, np.clip(in_ / 0.35 + 0.5, 0, 1))
    img = over(img, COL['dark'], 0.8 * np.clip(1.5 - np.abs(in_) / 0.5, 0, 1))
    img = over(img, COL['edge'], 0.45 * np.clip(1.4 - np.abs(in_ + 1.1) / 0.45, 0, 1) * np.clip((t - 18) / 8, 0, 1))
    tiles['tube', side] = img
nt, na = int((T_[-1, 0] - T_[0, 0]) / 1.5), 72
u, v = np.meshgrid(np.linspace(0, 1, na + 1), np.linspace(0, 1, nt + 1))
grid('tube', tube(u * 2 * np.pi, T_[0, 0] + v * (T_[-1, 0] - T_[0, 0])), u, v, 'own', None)
# its lower end is closed, round the wrist
a, k = np.meshgrid(np.linspace(0, 2 * np.pi, 37), np.linspace(1, 0.02, 4))
P = tube(a, 0 * a + T_[-1, 0], True)
m = P[:, :-1].mean((0, 1), keepdims=True)
P = m + (P - m) * k[..., None]
P[..., 0] -= 5 * (1 - k)
grid('end', P[::-1], a / 2 / np.pi, k, 'one', 'end')
tiles['end', 0] = np.tile(np.array(COL['dark'], float), (8, 8, 1))


# --- ruffles ------------------------------------------------------------------------------------------------------------
def ring(r, deg):
    a = np.abs((deg + 180) % 360 - 180)
    tt = np.array(r['t'], float)
    x = PchipInterpolator(tt[:, 0], tt[:, 1])(a)
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    return np.stack([x, sum(r['u']) / 2 + (r['u'][1] - r['u'][0]) / 2 * c, r['wc'] + r['w'] * s], -1)


def traced(q):
    """the same for an edge that is drawn point by point: trace = [angle, t, px outwards], also back under itself"""
    T = np.array(q['trace'], float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([T, T[:1] + [360, 0, 0]]), axis=0) * [0.5, 1, 1], axis=1))]
    s /= s[-1]
    T[:, 0] -= 360 * s[:-1]
    hem = CubicSpline(s, np.vstack([T, T[:1]]), bc_type='periodic')
    root = lambda a: ndi.gaussian_filter1d(hem(np.arange(1024) / 1024)[:, 0], 25, mode='wrap')[np.round(a * 1024).astype(int) % 1024] * (1 - q['even'])
    grid_ = root(np.arange(1024) / 1024)
    most = np.abs(T[:, 2]).max()

    def at(a, v):
        a, v = np.broadcast_arrays(a % 1, np.clip(v, 0, 1))
        d, t_, o = np.moveaxis(hem(a), -1, 0)
        top = np.interp(a, np.arange(1024) / 1024, grid_, period=1)
        deg = top + (d - top) * v ** q.get('spread', 0.8) + 360 * a
        w = v ** q['gather']
        p0, p1, p2 = (ring(r, deg) for r in q['rings'])
        z = v[..., None]
        P = p0 * (1 - z) ** 2 + 2 * (2 * p1 - (p0 + p2) / 2) * z * (1 - z) + p2 * z ** 2
        out = out_of(np.radians(deg))
        P = P + out * (o * w)[..., None]
        P[..., 0] += (t_ - ring(q['rings'][2], d + 360 * a)[..., 0]) * v ** 1.5
        return P, o / most * w, out
    return at


def inside_of(at, outer, room):
    """keep a ruffle inside another one, easing out again below its edge"""
    A_, T_0, step = 360, 108, 0.5
    P = outer(*np.meshgrid(np.arange(3000) / 3000, np.linspace(0, 1, 160)))[0]
    middle = lambda t: np.interp(t, [112, 124, 136], [-7.5, -10.5, -12.5])
    far = lambda P: (np.degrees(np.arctan2(P[..., 2] + 2, P[..., 1] - middle(P[..., 0]))) % 360, np.hypot(P[..., 1] - middle(P[..., 0]), P[..., 2] + 2))
    m = np.full((120, A_), 99.0)
    d, r = far(P)
    np.minimum.at(m, (np.clip(((P[..., 0] - T_0) / step).astype(int), 0, 119), d.astype(int) % A_), r)
    m = ndi.minimum_filter(m, (3, 3), mode=('nearest', 'wrap'))
    cone = -0.9 * np.hypot(*np.mgrid[-1:2, -1:2] * np.array([0.5, 0.45])[:, None, None])
    for _ in range(40):
        m = ndi.grey_erosion(np.pad(m, ((1, 1), (0, 0)), constant_values=99), structure=cone, mode='wrap')[1:-1]
    m = ndi.gaussian_filter(np.minimum(m, 60), 1.5, mode=('nearest', 'wrap'))

    def kept(a, v):
        P, lift, out = at(a, v)
        d, r = far(P)
        x = r - (ndi.map_coordinates(m, [np.clip((P[..., 0] - T_0) / step - 0.5, 0, 119), d - 0.5], order=1, mode='grid-wrap') - room)
        s = 1.5  # soft
        r_ = np.where(x > -s, r - x - s ** 2 / (np.maximum(x, -s) + 2 * s), r)
        k = (r_ / np.maximum(r, 1e-6))[..., None]
        c = np.stack([P[..., 0], middle(P[..., 0]), 0 * r - 2], -1)
        return c + (P - c) * k * [1, 1, 1] + [0, 0, 0], lift, out
    return kept


def flounce(q):
    """-> function (a 0 .. 1 round the arm, v 0 .. 1 root to edge) -> point, height in the fold, direction out"""
    if 'trace' in q:
        at = traced(q)
        return inside_of(at, flounce(spec['flounces'][q['within'][0]]), q['within'][1]) if 'within' in q else at
    n = q['folds'][0] * 2
    k = np.arange(n)
    A = q['folds'][1] + (k + q.get('uneven', 0.42) * np.sin(2.4 * k + n)) * 360 / n
    A = np.r_[A, A[0] + 360]
    size = 1 + 0.3 * np.sin(1.9 * k + 1)
    O = np.where(k % 2, -q['in'], q['out']) * size
    H = np.where(k % 2, -1, 1) * q['low'] * (1 + 0.3 * np.sin(1.7 * k)) + q.get('ragged', 0) * np.sin(2.9 * k + 1)
    O, H = np.r_[O, O[0]], np.r_[H, H[0]]
    even = np.linspace(A[0], A[0] + 360, n + 1)
    root = A + (even - A) * q['even']
    b = q['round']

    def puff(s):  # from the top of a fold to the bottom of the next crease: wide round tops, narrow creases
        return s + b * np.sin(np.pi * s) / np.pi, (1 - np.cos(np.pi * s)) / 2

    bends = [puff, lambda s: tuple(1 - z for z in puff(1 - s))]
    R = q['rings']
    sign = np.sign(R[2]['t'][0][1] - R[0]['t'][0][1])

    def at(a, v):
        a, v = np.broadcast_arrays(a % 1, np.clip(v, 0, 1))
        k_ = a * n
        i = np.clip(k_.astype(int), 0, n - 1)
        s = k_ - i
        x, y = (np.where(i % 2 == 0, bends[0](s)[j], bends[1](s)[j]) for j in (0, 1))
        top = root[i] + (root[i + 1] - root[i]) * s
        deg = top + (A[i] + (A[i + 1] - A[i]) * x - top) * v
        w = v ** q['gather']
        p0, p1, p2 = (ring(r, deg) for r in R)
        c = 2 * p1 - (p0 + p2) / 2  # through the middle ring
        z = v[..., None]
        P = p0 * (1 - z) ** 2 + 2 * c * z * (1 - z) + p2 * z ** 2
        out = out_of(np.radians(deg))
        P = P + out * ((O[i] + (O[i + 1] - O[i]) * y) * w)[..., None]
        P[..., 0] += sign * (H[i] + (H[i + 1] - H[i]) * y) * v ** 1.5
        return P, (1 - 2 * np.where(i % 2 == 0, y, 1 - y)) * w, out
    return at


for name, q in spec['flounces'].items():
    at = flounce(q)
    point = lambda a, v: at(a, v)[0]
    around = np.linalg.norm(np.diff(point(np.linspace(0, 1, 1500), 0.8), axis=0), axis=1).sum()
    high = np.linalg.norm(np.diff(point(0.13, np.linspace(0, 1, 40)), axis=0), axis=1).sum()
    w, h = int(around * TEX * 0.8), int(high * TEX)
    a, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    P, lift, out = at(a, v)
    n = np.cross(point(a + 4e-4, v) - point(a - 4e-4, v), point(a, v + 0.01) - point(a, v - 0.01))
    turned = np.sign((n * out).sum(-1).mean())
    n = unit(n) * turned
    rng = np.random.default_rng(len(name))
    f = np.fft.rfftfreq(w, 1 / w)
    crease = np.fft.irfft(np.fft.rfft(rng.normal(size=w)) * (f > 14) * np.exp(-(f / q.get('fine', 70)) ** 2), w)
    s = light(n, out) + q.get('depth', 0.22) * lift
    s = ndi.gaussian_filter1d(s, 3, axis=1, mode='wrap') + q['crease'] * crease / crease.std() * (1 - v) ** q.get('fade', 0.7) - q['under'] * np.exp(-v / 0.14)
    img = ramp(rank(s, (v > q.get('hidden', 0)) & (lift > -0.45)) ** q['dark'], COL[q['colour']])  # tones of what shows, not of the creases
    up = (1 - v) * high
    img = over(img, COL['dark'] if q['colour'] != 'red ruffle' else COL['red ruffle'][0][1:], q.get('seam', 0.55) * np.clip(1.4 - np.abs(up - 1.1 * q['hem']) / 0.3, 0, 1))
    img = over(img, np.array(COL[q['colour']][-1][1:]) * 1.12, q.get('rim', 0.6) * np.clip(1.4 - np.abs(up - 0.25) / 0.45, 0, 1))
    inner = 0.75 * light(-n, -out) - 0.2 * lift
    inner = ndi.gaussian_filter1d(inner, 3, axis=1, mode='wrap')
    dark = ramp(0.45 * rank(inner), COL[q['colour']]) * (0.55 + 0.35 * v)[..., None]
    if 'lining' in q:
        dark = ramp(rank(inner), COL[q['lining']])
    tiles[name, 0], tiles[name + ' in', 0] = img, dark[::2, ::2]
    na, nv = q.get('columns', q['folds'][0] * 2 * 9), max(5, int(high / 3))
    a, v = np.meshgrid(np.linspace(0, 1, na + 1), np.linspace(0, 1, nv + 1))
    P, _, out = at(a, v)
    P[:, -1] = P[:, 0]
    n = np.cross(point(a + 4e-4, v) - point(a - 4e-4, v), point(a, np.minimum(v + 0.01, 1)) - point(a, np.maximum(v - 0.01, 0)))
    n = unit(n) * turned
    grid(name, P + 0.2 * n, a, v, 'one', None)
    grid(name + ' in', P - 0.2 * n, a, v, 'one', 'in')

# --- red band round the arm -----------------------------------------------------------------------------------------------
b0, b1 = spec['band']['t']


def belt(a, v):
    t = b0 + (b1 - b0) * v
    P = tube(a, 0 * a, True)
    n = out_of(a)
    P = P + n * (spec['band']['off'] + 0.5 * np.sin(np.pi * np.clip(v, 0, 1)))[..., None]
    P[..., 0] = t + 0.5 * np.sin(3 * a) * 0.6
    return P


w, h = 100 * TEX, 4 * TEX
a, v = np.meshgrid((np.arange(w) + 0.5) / w * 2 * np.pi, (np.arange(h) + 0.5) / h)
s = 0.45 + 0.25 * np.sin(np.pi * v) - 0.35 * v + 0.12 * np.sin(5 * a) + 0.07 * np.sin(11 * a + 1)
tiles['band', 0] = over(ramp(np.clip(s, 0, 1), COL['ribbon']), COL['ribbon'][0][1:], 0.6 * np.clip(1.4 - np.minimum(v, 1 - v) * 4 / 0.3, 0, 1))
a, v = np.meshgrid(np.linspace(0, 1, 97), np.linspace(0, 1, 5))
grid('band', belt(a * 2 * np.pi, v), a, v, 'one', None)

# --- lacing ---------------------------------------------------------------------------------------------------------------
tt, pp = np.meshgrid(np.linspace(10, 118, 433), np.radians(np.linspace(-80, 80, 321)), indexing='ij')
outer = world(tube(pp, tt))
seek = cKDTree(np.stack([outer[..., 2].ravel(), outer[..., 1].ravel()], 1))  # side column, row
flat_uv = np.stack([tt.ravel(), pp.ravel()], 1)
C = spec['cords']
strands = [(l, C['wide'], C['thick']) for l in C['lines']] + [(l, C['wide'], 0.3) for l in C['bars']]
SIDES, cordline = 8, []
for i, (line, wide, thick) in enumerate(strands):
    line = np.array(line, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
    m = max(5, int(s[-1] / 1.1))
    x = np.linspace(0, s[-1], 4 * m + 1)  # straight from hole to hole, seen from the side
    way = np.stack([np.interp(x, s, line[:, 0]), np.interp(x, s, line[:, 1]), PchipInterpolator(s, line[:, 2])(x)], 1)
    way = ndi.gaussian_filter1d(way, 2.5, axis=0, mode='nearest')[::4]
    d, k = seek.query(way[:, :2], k=4)
    q = (flat_uv[k] * (1 / (d + 0.02))[..., None]).sum(1) / (1 / (d + 0.02)).sum(1)[:, None]
    q = ndi.gaussian_filter1d(q, 1, axis=0, mode='nearest')
    out = normals(lambda a, b: tube(a, b, True), q[:, 1], q[:, 0], 0.1, 2, out_of(q[:, 1]))
    out = unit(ndi.gaussian_filter1d(out, 2, axis=0, mode='nearest'))
    P = tube(q[:, 1], q[:, 0], True) + out * way[:, 2:]
    cordline.append(P)
    T = unit(np.gradient(P, axis=0))
    out = unit(out - (out * T).sum(-1, keepdims=True) * T)
    B = np.cross(T, out)
    f = np.linspace(0, 2 * np.pi, SIDES + 1)[:, None, None]
    end = np.clip(np.minimum(np.arange(m + 1), np.arange(m + 1)[::-1]) / 1.0, 0.05, 1)[None, :, None]
    Q = P[None] + (np.cos(f) * B[None] + np.sin(f) * out[None] * thick * 2) * wide / 2 * end
    N = unit(np.cos(f) * B[None] * thick * 2 + np.sin(f) * out[None])
    s_ = ndi.zoom(light(N, np.broadcast_to(out[None], N.shape)), (24 / (SIDES + 1), 5), order=1, grid_mode=True, mode='nearest')
    tiles['cord', i] = ramp(np.clip(s_ * 1.05 - 0.22, 0, 1), COL['cord'])
    u, v = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(0, 1, SIDES + 1))
    grid(('cord', i), Q, u, v, 'one', 'cord')


# --- bow ------------------------------------------------------------------------------------------------------------------
def share(P, knot):
    """place of the points of an outline: 0 at the knot, 1 at the far end, 2 back at the knot"""
    P = np.array(P, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    far = int(np.argmax(np.hypot(*(P - knot).T)))
    return np.where(s <= s[far], s / max(s[far], 1e-6), 1 + (s - s[far]) / max(s[-1] - s[far], 1e-6)), P


def spatial(front, side, x):
    """curve from its outlines in the front [column, row] and in the side view [column, row]"""
    (a, F), (b, G) = share(front, bow['knot']['front'][:2]), share(side, bow['knot']['side'][:2])
    F, G = PchipInterpolator(a, F)(x), PchipInterpolator(b, G)(x)
    return arm(np.stack([F[..., 0] - MID, (F[..., 1] + G[..., 1]) / 2 + bow['bow_dy'], G[..., 0]], -1))


def ribbon(key, A, B, thick, sides, dim, bulge=0.5, home=None):
    """cloth between the curves A and B (n x 3): two sheets with a slight bulge"""
    m = 5
    k = np.linspace(0, 1, m)[:, None, None]
    P = A[None] * (1 - k) + B[None] * k
    n = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
    n = unit(ndi.gaussian_filter1d(n, 1.5, axis=1, mode='nearest'))
    n = n * np.where((n * np.array([0.0, 1.0, 0.0])).sum(-1).mean() < 0, -1, 1)  # one side is the outer one
    P = P + n * (bulge * np.sin(np.pi * k))
    lng = np.linalg.norm(np.diff(P[2], axis=0), axis=1).sum()
    wid = np.linalg.norm(B - A, axis=1).max()
    h, w = max(12, int(wid * TEX * 1.3)), max(24, int(lng * TEX))
    N = unit(np.stack([ndi.zoom(n[..., j], (h / m, w / len(A)), order=1, grid_mode=True, mode='nearest') for j in range(3)], -1))
    v = ((np.arange(h) + 0.5) / h)[:, None]
    x = ((np.arange(w) + 0.5) / w)[None]
    rim = np.minimum(v, 1 - v) * wid
    u, vv = np.meshgrid(np.linspace(0, 1, len(A)), k[:, 0, 0])
    for j, (sg, how) in enumerate(((1, False), (-1, True))):
        view = np.array([0.0, 0.6, 0.0]) + np.array([0, 0, 1.0]) * np.sign((sg * N)[..., 2:])
        s = light(sg * N, view + 0 * N)
        even = spec['ribbon'].get('even', 0)  # A67: how much the two sides of a ribbon are alike, as in the drawing
        s = s * (1 - even) + 0.7 * even + 0.1 * np.sin(np.pi * v) + dim(x)
        tones.append((key + (j,), s, 0.75 * np.clip(1.6 - rim / 0.4, 0, 1)))
        grid(key + (j,), P + sg * thick / 2 * n, u, vv, sides, how, 'bow', home and home[0][None] * (1 - k) + home[1][None] * k)


def off_sleeve(P, clear):
    """push points out until they are clear of the sleeve"""
    P = P.copy()
    u0, u1, wh, wc = (f(np.clip(P[..., 0], T_[0, 0], T_[-1, 0])) for f in tube_k)
    du, dw = (P[..., 1] - (u0 + u1) / 2) / ((u1 - u0) / 2 + clear), (P[..., 2] - wc) / (wh + clear)
    k = np.maximum(1 / np.maximum(np.hypot(du, dw), 1e-6), 1)
    P[..., 1], P[..., 2] = (u0 + u1) / 2 + du * k * ((u1 - u0) / 2 + clear), wc + dw * k * (wh + clear)
    return P


def off_ruffle(P, clear):
    """A67: the loops lie on the ruffle below the cord: pushed to the front or the back, so that the outline in the front view
    stays; less and less below its edge"""
    R = spec['flounces']['lower']['rings']
    P = P.copy()
    um, uw, ww = (np.interp(P[..., 0], [r['t'][0][1] for r in R], [f(r) for r in R]) for f in
                  (lambda r: sum(r['u']) / 2, lambda r: (r['u'][1] - r['u'][0]) / 2, lambda r: r['w']))
    least = np.sqrt(np.clip(1 - ((P[..., 1] - um) / (uw + clear)) ** 2, 0, 1)) * (ww + clear)
    much = np.clip((P[..., 0] - 0.5) / 5, 0, 1) * np.clip(1 - (P[..., 0] - R[2]['t'][0][1]) / 12, 0, 1)
    face = np.sign(P[..., 2].mean())
    P[..., 2] += face * much * np.maximum(least - face * P[..., 2], 0)
    return P


tones = []
x = np.linspace(0.02, 1.98, 49)
for name, q in bow['loops'].items():
    A, B, home = spatial(q['front'], q['side'], x), spatial(q['front_hole'], q['side_hole'], x), None
    if 'loops off' in spec:
        home = A, B
        A, B = (off_ruffle(P, spec['loops off']) for P in home)
    ribbon(('loop', name), A, B, spec['ribbon']['loop thick'], 'one', lambda x: -0.25 * np.exp(-np.minimum(x, 1 - x) / 0.09), home=home)
for name, q in bow['tails'].items():
    for sides in (('left', 'right') if 'front_right' in q else ('one',)):
        front = q['front_right'] if sides == 'right' else q['front']
        E = []
        for k in (0, 1):
            F, G = np.array(front[k], float), np.array(q['side'][k], float)
            a, b = (np.r_[0, np.cumsum(np.hypot(*np.diff(z, axis=0).T))] for z in (F, G))
            z = np.linspace(0, 1, 25)
            F, G = PchipInterpolator(a / a[-1], F)(z), PchipInterpolator(b / b[-1], G)(z)
            E.append(off_sleeve(arm(np.stack([F[:, 0] - MID, (F[:, 1] + G[:, 1]) / 2 + bow['bow_dy'], G[:, 0]], -1)), spec['ribbon']['clear'] + 0.6 * k))
        ribbon(('tail', name, sides), E[0], E[1], 0.7, sides, lambda x: -0.3 * np.exp(-x / 0.12) + 0.06 * np.sin(9 * x), 0.7)
q = np.linspace(0, 1, 201)
lev = np.quantile(np.concatenate([s[::3, ::3].ravel() for _, s, _ in tones]), q) + q * 1e-6
for key, s, rim in tones:
    tiles[key] = over(ramp(np.interp(s, lev, q) ** spec['ribbon'].get('dark', 1.35), COL['ribbon']), COL['ribbon'][0][1:], rim)
kf, ks = bow['knot']['front'], bow['knot']['side']
K = arm(np.array([kf[0] - MID, (kf[1] + ks[1]) / 2 + bow['bow_dy'], ks[0]]))
a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 17), np.linspace(0.02, np.pi - 0.02, 9))
D = np.stack([np.cos(b), np.sin(b) * np.cos(a), np.sin(b) * np.sin(a)], -1)
D = np.sign(D) * np.abs(D) ** 0.8  # squarish
grid(('knot', 0), K + D * [2.9, 2.3, 2.7], a / 2 / np.pi, b / np.pi, 'one', 'out', 'bow')
a, b = np.meshgrid((np.arange(96) + 0.5) / 96 * 2 * np.pi, (np.arange(48) + 0.5) / 48 * np.pi)
N = np.stack([np.cos(b), np.sin(b) * np.cos(a), np.sin(b) * np.sin(a)], -1)
tiles['knot', 0] = ramp(np.clip(1.2 * light(N, N + 0.0) - 0.22 + 0.05 * np.sin(4 * a), 0, 1), COL['ribbon'])

# shade of the lacing and the ribbons on the sleeve
near = cKDTree(np.concatenate(cordline + [ndi.zoom(p['P'], (3, 3, 1), order=1).reshape(-1, 3) for p in parts if p['name'][0] == 'tail' and p['sides'] != 'right']) + 0.9 * -UP)
P = tube(phi, t)
some = np.cos(phi) > -0.2
d = np.full(t.shape, 9.0)
d[some] = near.query(P[some], distance_upper_bound=9)[0]
dim = (1 - 0.42 * np.exp(-(np.minimum(d, 9) / 2.4) ** 2))[..., None]
for side in (1, -1):
    tiles['tube', side] = tiles['tube', side] * dim

# --- atlas ----------------------------------------------------------------------------------------------------------------
AW, x_, y_, line, spot = spec['atlas'], 0, 0, 0, {}
for k, im in sorted(tiles.items(), key=lambda z: -len(z[1])):
    if im.shape[1] + 4 > AW:
        tiles[k] = im = np.stack([ndi.zoom(im[..., j], (1, (AW - 8) / im.shape[1]), order=1) for j in range(3)], -1)
    h, w = im.shape[0] + 4, im.shape[1] + 4
    if x_ + w > AW:
        x_, y_, line = 0, y_ + line, 0
    spot[k] = (x_ + 2, y_ + 2)
    x_, line = x_ + w, max(line, h)
AH = y_ + line + -(y_ + line) % 16
atlas = np.tile(np.array([60.0, 48, 52]), (AH, AW, 1))
for k, (x_, y_) in spot.items():
    im = tiles[k]
    atlas[y_ - 2:y_ + im.shape[0] + 2, x_ - 2:x_ + im.shape[1] + 2] = np.pad(im, ((2, 2), (2, 2), (0, 0)), 'edge')
img = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=92, subsampling=0)

# --- mesh and weights -----------------------------------------------------------------------------------------------------
names = [g.d['nodes'][i].get('name', '') for i in g.d['skins'][0]['joints']]
read = lambda m: {k: np.array(g.view(i)) for k, i in g.mesh(m)['primitives'][0]['attributes'].items()}
skin, old = read(BODY), read(BOWS)
lo, hi = spec['bend']
if BOWS == 'A36 sleeve bows':
    piece = g.pieces(BOWS)
    OLD_PIECES = [('loop', k) for k in bow['loops']] + [('tail', k) for k in bow['tails']] + [('knot', 0)]  # as sleeve.py wrote them, her left first
    assert piece.max() + 1 == 2 * len(OLD_PIECES)
else:  # a mesh of this script: the same ribbons
    piece = None
joints = sorted(set(old['JOINTS_0'][old['WEIGHTS_0'] > 0]) | {names.index(n + s) for n in ('upper_arm', 'forearm') for s in ('.L', '.R')})
dense = lambda d: np.stack([(d['WEIGHTS_0'] * (d['JOINTS_0'] == j)).sum(1) for j in joints], 1)
V, F, UV, W = [], [], [], []
for side, s in ((1, '.L'), (-1, '.R')):
    up_, fore = (joints.index(names.index(n + s)) for n in ('upper_arm', 'forearm'))
    was = local(old['POSITION'], side)
    for p in parts:
        if p['sides'] == 'left' and side < 0 or p['sides'] == 'right' and side > 0:
            continue
        P = p['P']
        m, n = P.shape[:2]
        key = p['name'] if isinstance(p['name'], tuple) else (p['name'], side if p['sides'] == 'own' else 0)
        x_, y_ = spot[key]
        th, tw = tiles[key].shape[:2]
        V.append(model(P, side).reshape(-1, 3))
        f = quads(m, n - 1)
        # which way round: the outer sheet looks away from the arm (cords, knot: from their own middle)
        T = V[-1][f]
        fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        if p['flip'] in (None, 'in'):
            o = P * 1.0
            o = o - np.stack([o[..., 0], np.broadcast_to(o[..., 1].mean(1, keepdims=True), (m, n)), np.broadcast_to(o[..., 2].mean(1, keepdims=True), (m, n))], -1)
        elif p['flip'] in ('cord', 'out'):
            o = P - P.mean((0,) if p['flip'] == 'cord' else (0, 1), keepdims=True)
        elif p['flip'] == 'end':
            o = np.zeros_like(P) + [1.0, 0, 0]
        else:
            du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
            nn = np.cross(du, dv)
            nn = nn * np.where((nn * np.array([0.0, 1.0, 0.0])).sum(-1).mean() < 0, -1, 1)
            o = nn * (-1 if p['flip'] else 1)
        o = model(o + P, side) - model(P, side)
        good = (fn * o.reshape(-1, 3)[f].mean(1)).sum()
        if (good < 0) != (p['flip'] == 'in'):
            f = f[:, ::-1]
        F.append(f + sum(map(len, V[:-1])))
        UV.append(np.stack([(x_ + p['u'] * tw) / AW, (y_ + p['v'] * th) / AH], -1).reshape(-1, 2))
        Q = P.reshape(-1, 3)
        if p['weight'] == 'bow' and piece is None:
            d, i = cKDTree(was).query(Q if p['home'] is None else p['home'].reshape(-1, 3))
            assert d.max() < (0.02 if p['home'] is None else 1.2), (p['name'], d.max())
            w = dense(old)[i]
        elif p['weight'] == 'bow':
            of = piece == OLD_PIECES.index(p['name'][:2]) + (0 if side > 0 else len(OLD_PIECES))  # from the same ribbon only
            d, i = cKDTree(was[of]).query(Q, k=8)
            k = 1 / (d + 0.5) ** 2
            w = (dense(old)[of][i] * k[..., None]).sum(1) / k.sum(1)[:, None]
        else:
            t = Q[:, 0] - 0.35 * np.clip(Q[:, 0] - 95, 0, None)
            e = np.clip((t - lo) / (hi - lo), 0, 1)
            e = e * e * (3 - 2 * e)
            w = np.zeros((len(Q), len(joints)))
            w[:, up_], w[:, fore] = 1 - e, e
        W.append(w)
V, F, UV, W = (np.vstack(a) for a in (V, F, UV, W))
order = np.argsort(-W, 1, kind='stable')[:, :4]
w4 = np.take_along_axis(W, order, 1)
w4 = np.where(w4 < 1e-3, 0, w4)
J = np.where(w4 > 0, np.array(joints)[order], 0)
W = w4 / w4.sum(1, keepdims=True)

# --- what is inside goes --------------------------------------------------------------------------------------------------
prim = g.mesh(BODY)['primitives'][0]
B = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
gone = np.zeros(len(B), bool)
for side in (1, -1) if spec['body'] else ():
    q = local(skin['POSITION'], side)
    inside = (q[:, 0] > spec['body'][0]) & (q[:, 0] < spec['body'][1]) & (q[:, 1] > -38) & (q[:, 1] < 24) & (np.abs(q[:, 2]) < 28)
    gone |= inside[B].all(1)
if gone.any():
    g.put(BODY, skin, B[~gone])
g.add_mesh(NEW, V, F, None, J, W, BOWS, uv=UV, image=jpg.getvalue(), instead=BOWS)
for name in spec['drop']:
    if g.mesh(name):
        g.drop(name)
g.pack()
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB; faces of the body that go:', int(gone.sum()))
