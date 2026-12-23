"""A55: choker (band, two ruffles, bow with tails) and shoulder straps as one mesh with painted cloth.

Usage: python yoke.py turnaround.png in.glb out.glb [--spec yoke.json] [--skirt skirt.json] [--atlas a.png]

Replaces the meshes of A29, A32 and A33, whose colours were projected from the drawing. in.glb has the skin of bust.py:
the straps lie on it, and everything here takes its weights from the skin below it, so that cloth and skin move as one;
the tails of the bow keep the spring bones of the old ones. The method is that of the sleeves (armsleeve.py): shape from
lines of the drawing, colour from the light on the shape, by rank, in the colours that the drawing has there.

A65 (--spec yokelace.json): the ruffles are lace with scalloped edges, as drawn. Runs on a finished model: `mesh` is the one
to replace, the springs of the bow's tails are read from it.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import LinearNDInterpolator, PchipInterpolator
from scipy.spatial import cKDTree

import refviews
from glbedit import Glb
from rings import lacework, quads, scallop

here = Path(__file__)
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(here.with_name('yoke.json')))
ap.add_argument('--skirt', default=str(here.with_name('skirt.json')))
ap.add_argument('--atlas')
args = ap.parse_args()
spec, base = (json.load(open(p)) for p in (args.spec, args.skirt))
if 'from' in spec:  # another spec with other values
    whole = json.load(open(Path(args.spec).with_name(spec['from'])))
    more = {k: {**whole['frills'][k], **v} for k, v in spec['frills'].items()}
    spec = {**whole, **spec, 'frills': {**whole['frills'], **more}}
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
MID = base['mirror'] / 2
OFF = np.array([-0.0028, 0, -0.044])
SKIN, TAILS, NEW, TEX, COL = 'A55 skin', 'A29 choker ribbon', spec['name'], spec['texels'], spec['colours']
CHOKER = spec.get('mesh', 'A33 choker')
g = Glb(args.src)
read = lambda m: {k: np.array(g.view(i)) for k, i in g.mesh(m)['primitives'][0]['attributes'].items()}
skin, old = read(SKIN), read(TAILS if 'mesh' not in spec else CHOKER)
if 'mesh' in spec:  # of the whole mesh only the tails: what hangs on their bones
    tie = [i for i, j in enumerate(g.d['skins'][0]['joints']) if spec['tie'] in g.d['nodes'][j].get('name', '')]
    of = (np.isin(old['JOINTS_0'], tie) & (old['WEIGHTS_0'] > 0)).any(1)
    old = {k: v[of] for k, v in old.items()}
some = skin['POSITION'].astype(float) + OFF
x0 = (MID - fv['cx']) / S + refviews.feet_x(loaded, 'front', some)
fs = refviews.feet_x(loaded, 'side', some)


def px(V):
    V = V.astype(float) + OFF
    return np.stack([(V[..., 0] - x0) * S, fv['bot'] - V[..., 1] * S, sv['cx'] - (V[..., 2] + fs) * SS], -1)


def model(P):
    return np.stack([x0 + P[..., 0] / S, (fv['bot'] - P[..., 1]) / S, (sv['cx'] - P[..., 2]) / SS - fs], -1) - OFF


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


UP = np.array([0, -1.0, 0])
smooth01 = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
B = px(skin['POSITION'])
BN = unit(skin['NORMAL'].astype(float) * [1, -1, -1])
body = cKDTree(B)


def off_skin(P, clear):
    """push points out until they are `clear` px off the skin"""
    d, i = body.query(P, k=6)
    w = (1 / (d + 0.3) ** 2)[..., None]
    q, n = (B[i] * w).sum(-2) / w.sum(-2), unit((BN[i] * w).sum(-2))
    return P + n * np.clip(clear - ((P - q) * n).sum(-1, keepdims=True), 0, None)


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


tiles, parts = {}, []


def grid(name, P, u, v, N, both=False, weight='skin'):
    """N = direction of the outside at the points; both = on her right side as well, mirrored"""
    parts.append(dict(name=name, P=P, u=u, v=v, N=N, both=both, weight=weight))


# --- frills ---------------------------------------------------------------------------------------------------------------
def frill(surface, q, closed):
    """cloth gathered at v = 0 of surface(a, v) -> point, normal: -> function (a, v) -> point, height in the fold"""
    n = q['folds'][0] * 2
    k = np.arange(n + 1)
    A = (k + (0.36 * np.sin(2.4 * k + n) if closed else 0.36 * np.sin(2.4 * k + n) * np.sin(np.pi * k / n)) + q['folds'][1] * 2) / n
    even = (k + q['folds'][1] * 2) / n
    if closed:
        A[-1] = A[0] + 1
    root = A + (even - A) * q['even']
    O = np.where(k % 2, -q['in'], q['out']) * (1 + 0.3 * np.sin(1.9 * k + 1))
    H = np.where(k % 2, -1, 1) * q['low'] * (1 + 0.3 * np.sin(1.7 * k))
    if closed:
        O[-1], H[-1] = O[0], H[0]
    b = q['round']

    def puff(s):  # from the top of a fold to the bottom of the next crease: wide round tops, narrow creases
        return s + b * np.sin(np.pi * s) / np.pi, (1 - np.cos(np.pi * s)) / 2

    bends = [puff, lambda s: tuple(1 - z for z in puff(1 - s))]

    def at(a, v):
        a, v = np.broadcast_arrays(np.asarray(a, float), np.clip(v, 0, 1))
        k_ = (a % 1 if closed else np.clip(a, 0, 1)) * n
        if 'lace' in q:  # shorter between the lobes, which hang down (or stand up)
            lobe = scallop(k_ / 2 * q['lace']['lobes'], q['lace']['round'])
            v = v * (1 - q['lace']['deep'] * (1 - lobe))
        i = np.clip(k_.astype(int), 0, n - 1)
        s = k_ - i
        x, y = (np.where(i % 2 == 0, bends[0](s)[j], bends[1](s)[j]) for j in (0, 1))
        top = root[i] + (root[i + 1] - root[i]) * s
        way = top + (A[i] + (A[i + 1] - A[i]) * x - top) * v
        P, N, E = surface(way, v)
        w = v ** q['gather']
        P = P + N * ((O[i] + (O[i + 1] - O[i]) * y) * w)[..., None] + E * ((H[i] + (H[i + 1] - H[i]) * y) * v ** 1.5)[..., None]
        if 'lace' in q:
            P = P - UP * (q['lace']['hang'] * (lobe - 0.6) * v ** 2)[..., None]
        return P, (1 - 2 * np.where(i % 2 == 0, y, 1 - y)) * w, N
    return at


def make(name, at, q, both, closed):
    """textures and the two sheets of a frill"""
    clear = lambda P, v: P if not q['clear'] else off_skin(P, q['clear'] * np.clip(v * 4, 0, 1)[..., None] - 0.3)
    point = lambda a, v: at(a, v)[0]
    around = np.linalg.norm(np.diff(point(np.linspace(0, 1, 1500), 0.8), axis=0), axis=1).sum()
    high = np.linalg.norm(np.diff(point(0.13, np.linspace(0, 1, 40)), axis=0), axis=1).sum()
    w, h = min(int(around * TEX * 0.8), spec['atlas'] - 8), int(high * TEX)
    a, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    P, lift, out = at(a, v)
    cross = lambda a, v: np.cross(point(a + 4e-4, v) - point(a - 4e-4, v), point(a, np.minimum(v + 0.01, 1)) - point(a, np.maximum(v - 0.01, 0)))
    n = cross(a, v)
    turned = np.sign((n * out).sum(-1).mean())
    n = unit(n) * turned
    mode = 'wrap' if closed else 'nearest'
    f = np.fft.rfftfreq(w, 1 / w)
    crease = np.fft.irfft(np.fft.rfft(np.random.default_rng(len(name)).normal(size=w)) * (f > 14) * np.exp(-(f / 70) ** 2), w)
    s = light(n, out) + 0.22 * lift
    s = ndi.gaussian_filter1d(s, 3, axis=1, mode=mode) + q['crease'] * crease / crease.std() * (1 - v) ** 0.7 - q['under'] * np.exp(-v / 0.14)
    img = ramp(rank(s, lift > -0.45) ** q['dark'], COL[q['colour']])
    up = (1 - v) * high
    if 'lace' in q:
        img = lacework(img, a * around, up, {**q['lace'], 'high': high}, COL['dark'], COL[q['colour']][-1][1:])
    img = img if 'lace' in q else over(img, COL['dark'], 0.55 * np.clip(1.4 - np.abs(up - 1.1 * q['hem']) / 0.3, 0, 1))
    img = img if 'lace' in q else over(img, np.array(COL[q['colour']][-1][1:]) * 1.1, 0.55 * np.clip(1.4 - np.abs(up - 0.25) / 0.4, 0, 1))
    inner = ndi.gaussian_filter1d(0.75 * light(-n, -out) - 0.2 * lift, 3, axis=1, mode=mode)
    tiles[name] = img
    img = ramp(0.45 * rank(inner), COL[q['colour']]) * (0.6 + 0.35 * v)[..., None]
    if 'lace' in q:
        img = lacework(img, a * around, up, {**q['lace'], 'high': high}, np.array(COL['dark']) * 0.75, COL[q['colour']][3][1:])
    tiles[name + ' in'] = img[::2, ::2]
    na, nv = q['folds'][0] * 2 * (q['lace']['columns'] if 'lace' in q else 7), max(4, int(high / 2.4))
    a, v = np.meshgrid(np.linspace(0, 1, na + 1), np.linspace(0, 1, nv + 1))
    P, _, out = at(a, v)
    n = unit(cross(a, v)) * turned
    if closed:
        P[:, -1], n[:, -1] = P[:, 0], n[:, 0]
    P = clear(P, v)
    grid(name, P + 0.15 * n, a, v, n, both)
    grid(name + ' in', P - 0.15 * n, a, v, -n, both)


def table(t, x):
    t = np.array(t, float)
    return np.stack([PchipInterpolator(t[:, 0], t[:, i])(x) for i in range(1, t.shape[1])], -1)


def ring(r, a):
    """point of a ring round the neck; a = 0 in front, 0.25 on her left"""
    deg = np.abs((a * 360 + 180) % 360 - 180)
    c, s = np.cos(a * 2 * np.pi), np.sin(a * 2 * np.pi)
    p = 2 / 2.15
    c, s = np.sign(c) * np.abs(c) ** p, np.sign(s) * np.abs(s) ** p
    return np.stack([r['half'] * s, table(r['row'], deg)[..., 0], sum(r['col']) / 2 - (r['col'][1] - r['col'][0]) / 2 * c], -1)


def around(rings):
    def flat(a, v):
        p0, p1, p2 = (ring(r, a) for r in rings)
        z = v[..., None]
        return p0 * (1 - z) ** 2 + 2 * (2 * p1 - (p0 + p2) / 2) * z * (1 - z) + p2 * z ** 2

    def surface(a, v):
        P = flat(a, v)
        E = unit(flat(a, np.minimum(v + 0.02, 1)) - flat(a, np.maximum(v - 0.02, 0)))
        N = unit(np.cross(flat(a + 1e-3, v) - flat(a - 1e-3, v), E))
        out = np.stack([np.sin(a * 2 * np.pi), 0 * a - 0.4, -np.cos(a * 2 * np.pi)], -1)
        return P, N * np.where((N * out).sum(-1, keepdims=True) < 0, -1, 1), E
    return surface


for name in ('collar', 'top'):
    q = spec['frills'][name]
    make(name, frill(around(q['rings']), q, True), q, False, True)

# --- band -----------------------------------------------------------------------------------------------------------------
b = spec['band']


def belt(a, v):
    P0, P1 = ring(b['top'], a), ring(b['bottom'], a)
    P = P0 + (P1 - P0) * v[..., None]
    out = np.stack([np.sin(a * 2 * np.pi), 0 * a, -np.cos(a * 2 * np.pi)], -1)
    return P + out * (0.5 + 0.35 * np.sin(np.pi * v))[..., None], out


w, h = 110 * TEX, 10 * TEX
a, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
P, out = belt(a, v)
n = unit(np.cross(belt(a + 1e-3, v)[0] - belt(a - 1e-3, v)[0], belt(a, v + 0.02)[0] - belt(a, v - 0.02)[0]))
n = n * np.where((n * out).sum(-1, keepdims=True) < 0, -1, 1)
deg = np.abs((a * 360 + 180) % 360 - 180)
s = 0.55 + 0.25 * np.cos(np.radians((a * 360 - 150))) + 0.2 * np.sin(np.pi * v) - 0.25 * v
img = ramp(np.clip(s, 0, 1), COL['band'])
shown = smooth01((deg - b['quiet'][0]) / (b['quiet'][1] - b['quiet'][0]))
dots = np.maximum(0, np.cos((a * 110 + v * 9) * np.pi / 1.3) * np.cos((a * 110 - v * 9) * np.pi / 1.3)) ** 2  # lace in front
img = over(img, COL['collar'][4][1:], 0.5 * dots * (1 - shown))
row = np.linalg.norm(ring(b['bottom'], a) - ring(b['top'], a), axis=-1)
edge = np.minimum(v, 1 - v) * row
red = np.clip(1.5 - np.abs(edge - b['lines']) / 0.55, 0, 1)
for at_, wide in b['bars']:
    d = np.abs((a * 360 - at_ + 180) % 360 - 180) / 360 * 110
    red = np.maximum(red, np.clip(1.5 - d / (wide / 2), 0, 1) * (edge > b['lines'] - 0.3))
tone = ramp(np.clip(0.35 + 0.6 * s * (1 - 0.3 * v), 0, 1), COL['line'])
img = over(img, COL['dark'], 0.5 * np.clip(1.3 - np.abs(edge - b['lines'] - 1.1) / 0.4, 0, 1) * shown)
tiles['band'] = over(img, np.array(tone), red * shown)
a, v = np.meshgrid(np.linspace(0, 1, 81), np.linspace(0, 1, 6))
P, out = belt(a, v)
grid('band', P, a, v, out)

# --- straps ---------------------------------------------------------------------------------------------------------------
q = spec['strap']
R0, C0 = q['centre']
mine = np.abs(np.abs(B[:, 0]) - 33) < 17  # both sides of the skin are alike
turn = np.arctan2(B[mine, 2] - C0, -(B[mine, 1] - R0))  # 0 = up, + backwards
gone = np.hypot(B[mine, 2] - C0, B[mine, 1] - R0)
far = LinearNDInterpolator(np.stack([np.abs(B[mine, 0]), turn * 25], 1), gone)


def on_skin(x, t):
    r = far(x, t * 25)
    assert np.isfinite(r).all(), 'the strap leaves the skin'
    return np.stack([np.broadcast_to(x, np.shape(r)), R0 - r * np.cos(t), C0 + r * np.sin(t)], -1)


nodes = []
for view, x, r in q['nodes']:
    t = np.linspace(-2.4, 0, 500) if view == 'front' else np.linspace(0, 3.0, 500)
    if view == 'top':
        nodes.append([0.0, x])
        continue
    p = far(np.full(500, x), t * 25)
    rows = R0 - p * np.cos(t)
    nodes.append([t[np.nanargmin(np.abs(rows - r))], x])
nodes = np.array(sorted(nodes))
inner = PchipInterpolator(nodes[:, 0], nodes[:, 1])
t = np.linspace(nodes[0, 0], nodes[-1, 0], 800)
P = on_skin(inner(t), t)
P = ndi.gaussian_filter1d(P, 6, axis=0, mode='nearest')
s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
long_, course = s[-1], (s / s[-1], t)
turn_at = lambda a: np.interp(a, *course)
print('strap', long_.round(1), 'px long')


def skin_at(a, x_more):
    """point on the skin beside the inner edge of the strap, its normal"""
    t = turn_at(np.clip(a, 0, 1))
    f = lambda t, d: on_skin(np.clip(inner(t) + d, 17, 49), np.clip(t, nodes[0, 0], nodes[-1, 0]))
    P = (f(t, x_more) + f(t - 0.03, x_more) + f(t + 0.03, x_more)) / 3
    T, X = f(t + 0.06, x_more) - f(t - 0.06, x_more), f(t, x_more + 1.5) - f(t, x_more - 1.5)
    N = unit(np.cross(X, T))
    out = np.stack([0 * t, -np.cos(t), np.sin(t)], -1)
    return P, N * np.where((N * out).sum(-1, keepdims=True) < 0, -1, 1), unit(X)


def lay(a, v):
    P, N, _ = skin_at(a, v * q['wide'])
    return P + N * (q['lift'] * np.clip(np.minimum(v, 1 - v) * 8, 0, 1) + 0.35 * np.sin(np.pi * v) - 0.4 * (np.minimum(v, 1 - v) < 0.01))[..., None], N


def hang(a, v):
    P, N, X = skin_at(a, 0 * v + q['wide'] - 0.4)
    lng, off = np.moveaxis(table(q['ruffle'], np.clip(a, 0, 1)), -1, 0)
    k = np.radians(off) * (1.25 - 0.5 * v)
    E = X * np.cos(k)[..., None] + N * np.sin(k)[..., None]
    return P + N * q['lift'] + E * (lng * v)[..., None], unit(N * np.cos(k)[..., None] - X * np.sin(k)[..., None]), E


w, h = int(long_ * TEX), int(q['wide'] * TEX * 1.4)
a, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
s = 0.55 + 0.25 * np.cos((a - 0.42) * 2 * np.pi) + 0.18 * np.sin(np.pi * v) - 0.2 * v + 0.05 * np.sin(a * 60)
img = ramp(np.clip(s, 0, 1), COL['strap'])
edge = np.minimum(v, 1 - v) * q['wide']
img = over(img, COL['dark'], 0.55 * np.clip(1.4 - np.abs(edge - 0.8) / 0.25, 0, 1))
tiles['strap'] = over(img, COL['dark'], 0.8 * np.clip(1.4 - edge / 0.3, 0, 1))
a, v = np.meshgrid(np.linspace(0, 1, 71), np.array([0, 0.1, 0.35, 0.65, 0.9, 1]))
P, N = lay(a, v)
grid('strap', P, a, v, N, True)
f = spec['frills']['strap']
make('strap ruffle', frill(hang, f, False), f, True, False)


# --- bow ------------------------------------------------------------------------------------------------------------------
W = spec['bow']


def share(P, knot):
    """place of the points of an outline: 0 at the knot, 1 at the far end, 2 back at the knot"""
    P = np.array(P, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    far = int(np.argmax(np.hypot(*(P - knot).T)))
    return np.where(s <= s[far], s / max(s[far], 1e-6), 1 + (s - s[far]) / max(s[-1] - s[far], 1e-6)), P


tones = []


def ribbon(key, A, B, thick, dim, bulge, weight):
    """cloth between the curves A and B (n x 3): two sheets with a slight bulge"""
    m = 5
    k = np.linspace(0, 1, m)[:, None, None]
    P = A[None] * (1 - k) + B[None] * k
    n = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
    n = unit(ndi.gaussian_filter1d(n, 1.5, axis=1, mode='nearest'))
    n = n * np.where(n[..., 2].mean() > 0, -1, 1)  # the outer side looks forward
    P = P + n * (bulge * np.sin(np.pi * k))
    lng = np.linalg.norm(np.diff(P[2], axis=0), axis=1).sum()
    wid = np.linalg.norm(B - A, axis=1).max()
    h, w = max(16, int(wid * TEX * 1.3)), max(24, int(lng * TEX))
    N = unit(np.stack([ndi.zoom(n[..., j], (h / m, w / len(A)), order=1, grid_mode=True, mode='nearest') for j in range(3)], -1))
    v, x = ((np.arange(h) + 0.5) / h)[:, None], ((np.arange(w) + 0.5) / w)[None]
    rim = np.minimum(v, 1 - v) * wid
    u, vv = np.meshgrid(np.linspace(0, 1, len(A)), k[:, 0, 0])
    for j, sg in enumerate((1, -1)):
        s = light(sg * N, np.array([0, -0.3, -1.0]) * sg + 0 * N) + 0.12 * np.sin(np.pi * v) + dim(x)
        tones.append((key + (j,), s, 0.75 * np.clip(1.6 - rim / 0.35, 0, 1), 1 if sg > 0 else 0.75))
        grid(key + (j,), P + sg * thick / 2 * n, u, vv, sg * n, weight=weight)


x = np.linspace(0.02, 1.98, 45)
for side, l in W['loops'].items():
    E = []
    for name, more in (('outer', 0), ('hole', W['hole'])):
        a, F = share(l[name], W['knot'][:2])
        F = PchipInterpolator(a, F)(x)
        E.append(np.stack([F[:, 0] - MID, F[:, 1], table(W['col'], F[:, 1])[:, 0] + more], 1))
    ribbon(('loop', side), *E, W['thick'], lambda x: -0.25 * np.exp(-np.minimum(x, 1 - x) / 0.1), 0.4, 'knot')
for side, l in W['tails'].items():
    E = []
    for i, line in enumerate(l):
        F = np.array(line, float)
        a = np.r_[0, np.cumsum(np.hypot(*np.diff(F, axis=0).T))]
        F = PchipInterpolator(a / a[-1], F)(np.linspace(0, 1, 27))
        P = np.stack([F[:, 0] - MID, F[:, 1], table(W['tail col'], F[:, 1])[:, 0] + W['tail turn'] * (i == 0) * np.linspace(0, 1, 27) ** 0.5], 1)
        E.append(off_skin(P, W['clear']))
    if 'lace' in spec['frills']['collar']:  # the tails hang in front of the ruffle
        lobes = next(p['P'] for p in parts if p['name'] == 'collar').reshape(-1, 3)
        need = np.zeros(27)
        for i in range(27):
            for P in (E[0][i], E[1][i], (E[0][i] + E[1][i]) / 2):
                hit = np.hypot(*(lobes[:, :2] - P[:2]).T) < 2.2
                if hit.any():
                    need[i] = max(need[i], P[2] - lobes[hit, 2].min() + 1.0)
        need = ndi.maximum_filter1d(need, 5)
        for i in range(1, 27):  # and come back to the skin slowly
            need[i] = max(need[i], need[i - 1] - 0.12)
        need = ndi.gaussian_filter1d(need, 2, mode='nearest')
        E = [P - np.stack([0 * need, 0 * need, need], 1) for P in E]
    ribbon(('tail', side), *E, 0.6, lambda x: -0.3 * np.exp(-x / 0.1) + 0.05 * np.sin(8 * x), 0.5, 'tail')
q = np.linspace(0, 1, 201)
lev = np.quantile(np.concatenate([s[::3, ::3].ravel() for _, s, _, front in tones if front == 1]), q) + q * 1e-6
for key, s, rim, front in tones:
    tiles[key] = over(ramp(front * np.interp(s, lev, q) ** 1.2, COL['ribbon']), COL['ribbon'][0][1:], rim)
K = np.array(W['knot'], float) - [MID, 0, 0]
a, c = np.meshgrid(np.linspace(0, 2 * np.pi, 17), np.linspace(0.02, np.pi - 0.02, 9))
D = np.stack([np.sin(c) * np.sin(a), -np.cos(c), -np.sin(c) * np.cos(a)], -1)
D = np.sign(D) * np.abs(D) ** 0.8  # squarish
grid('knot', K + D * W['size'], a / 2 / np.pi, c / np.pi, D, weight='knot')
a, c = np.meshgrid((np.arange(96) + 0.5) / 96 * 2 * np.pi, (np.arange(48) + 0.5) / 48 * np.pi)
N = np.stack([np.sin(c) * np.sin(a), -np.cos(c), -np.sin(c) * np.cos(a)], -1)
tiles['knot'] = ramp(np.clip(1.2 * light(N, N + 0.0) - 0.25 + 0.05 * np.sin(4 * a), 0, 1), COL['ribbon'])

# --- atlas ----------------------------------------------------------------------------------------------------------------
AW, x_, y_, line, spot = spec['atlas'], 0, 0, 0, {}
for k, im in sorted(tiles.items(), key=lambda z: -len(z[1])):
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


def dense(d):
    w = np.zeros((len(d['POSITION']), len(names)))
    np.add.at(w, (np.arange(len(w))[:, None], d['JOINTS_0'].astype(int)), d['WEIGHTS_0'].astype(float))
    return w


under, was = dense(skin), dense(old)
tail = px(old['POSITION'])


def like(tree, W, Q, k=8):
    d, i = tree.query(Q, k=k)
    w = 1 / (d + 0.5) ** 2
    return (W[i] * w[..., None]).sum(1) / w.sum(1)[:, None]


knot = like(body, under, ring(b['bottom'], np.array([0.0])) + [0, -5, 4])
V, F, UV, WT = [], [], [], []
for p in parts:
    m, n = p['P'].shape[:2]
    x_, y_ = spot[p['name']]
    th, tw = tiles[p['name']].shape[:2]
    for side in (1, -1) if p['both'] else (1,):
        Q = p['P'] * [side, 1, 1]
        f = quads(m, n - 1)
        T = Q.reshape(-1, 3)[f]
        fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        if (fn * (p['N'] * [side, 1, 1]).reshape(-1, 3)[f].mean(1)).sum() < 0:
            f = f[:, ::-1]
        F.append(f + sum(map(len, V)))
        V.append(model(Q).reshape(-1, 3))
        UV.append(np.stack([(x_ + p['u'] * tw) / AW, (y_ + p['v'] * th) / AH], -1).reshape(-1, 2))
        Q = Q.reshape(-1, 3)
        if p['weight'] == 'skin':
            w = like(body, under, Q)
        else:
            w = np.repeat(knot, len(Q), 0)
            if p['weight'] == 'tail':
                of = np.sign(tail[:, 0] + MID - W['knot'][0]) == np.sign(Q[:, 0].mean() + MID - W['knot'][0])
                k = smooth01((Q[:, 1] - 158) / 12)[:, None]
                w = w * (1 - k) + like(cKDTree(tail[of]), was[of], Q) * k
        WT.append(w)
V, F, UV, WT = (np.vstack(a) for a in (V, F, UV, WT))
order = np.argsort(-WT, 1, kind='stable')[:, :4]
w4 = np.take_along_axis(WT, order, 1)
w4 = np.where(w4 < 1e-3, 0, w4)
J = np.where(w4 > 0, order, 0)
g.add_mesh(NEW, V, F, None, J, w4 / w4.sum(1, keepdims=True), CHOKER, uv=UV, image=jpg.getvalue(), instead=CHOKER)
for name in spec['drop']:
    g.drop(name)
g.pack(textures=True)
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
