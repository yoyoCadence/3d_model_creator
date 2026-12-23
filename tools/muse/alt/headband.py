"""A50: the headdress of A44 again, fold by fold.

Usage: python headband.py turnaround.png in.glb out.glb [--spec headband.json] [--atlas a.png]

A44 stretched flat strips between lines and gave them the drawn picture: few folds, smeared cloth where no view shows it.
Here the free edge of each ruffle is a curve in space through the points where the drawn edge turns (headband.json), with
the cloth hanging over between them. The cloth runs from the root line to that edge. Its picture is painted: the light on
the folds, the colours of the drawing; the band with its crossed cords, the black lace in front of it.

A64 (--spec headfold.json): the front ruffle traced point by point (the method of A57). With two turns per fold both flanks
of a fold hang over alike, which looks like a row of boxes; the drawn cloth falls to one side, away from the middle.

A65 (--spec headlace.json): the black trim in front of the band is lace with a scalloped edge.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline, PchipInterpolator

import refviews
from glbedit import Glb
from rings import clip, lacework, quads, scallop

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('headband.json')))
ap.add_argument('--atlas')
args = ap.parse_args()


def load(path):
    spec = json.load(open(path))
    if 'from' in spec:  # another spec with other values
        whole = load(Path(path).with_name(spec['from']))
        spec = {**whole, **spec, **{k: {**whole[k], **v} for k, v in spec.items() if isinstance(v, dict) and k in whole}}
    return spec


spec = load(args.spec)
MESH, NEW = spec.get('mesh', 'A44 headdress'), spec.get('name', 'A50 headdress')
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
body = np.array(g.view(g.mesh(spec.get('body', 'A1 projected body'))['primitives'][0]['attributes']['POSITION']), float) + OFF
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
LIGHT = np.array([-0.3, 0.75, 0.6]) / np.linalg.norm([-0.3, 0.75, 0.6])  # from her right, above, the front; behind: the back
UW = 1024


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# all shapes: x px to her left, y px up from the centre, z px forward (minus the column of a true side view)
def model(Q):
    """-> mesh frame"""
    return np.stack([(spec['at'] + Q[..., 0] - fv['cx']) / S + fx['front'], (fv['bot'] - spec['centre'] + Q[..., 1]) / S,
                     (Q[..., 2] + sv['cx']) / SS - fx['side']], -1) - OFF


def line(name, deg):
    t = np.array(spec['lines'][name], float)
    r, c = np.moveaxis(PchipInterpolator(t[:, 0], t[:, 1:])(np.abs(deg)), -1, 0)
    return np.stack([r * np.sin(np.radians(deg)), r * np.cos(np.radians(deg)), -c], -1)


def meander(turn, lean):
    """half a fold as cloth lies: its direction swings evenly to `turn` degrees and back. Beyond 90 it hangs over.
    -> functions s -> share of the way along the band and across it; lean > 1: the bend comes late (a wide start)"""
    t = np.linspace(0, 1, 401)
    a = np.radians(turn) * np.sin(np.pi * t ** lean)
    x, y = (np.r_[0, np.cumsum((f(a)[1:] + f(a)[:-1]) / 2)] for f in (np.cos, np.sin))
    return lambda s: (np.interp(s, t, x / x[-1]), np.interp(s, t, y / y[-1]))


def ruffle(name, root):
    """-> function (u 0 .. 1 from her right to her left, v 0 .. 1 from the root to the edge) -> points, height in the fold"""
    s = spec[name]
    F = np.array(s['folds'], float)
    mid = np.interp(F[:, 3], *np.array(spec['front']).T)
    E = np.stack([F[:, 1] - mid, spec['centre'] - F[:, 2], -F[:, 3]], -1)
    n = len(F) - 1
    k = np.linspace(0, 1, n + 1)
    # the middle of the edge, by its length, and how far the folds go to either side of it
    q = np.linspace(0, 1, 4001)
    M = PchipInterpolator(np.r_[0, (k[1:] + k[:-1]) / 2, 1], np.vstack([E[:1], (E[1:] + E[:-1]) / 2, E[-1:]]))(q)
    M = ndi.gaussian_filter1d(M, len(q) / n / 3, axis=0, mode='nearest')
    M += (E[0] - M[0]) * (1 - q[:, None]) + (E[-1] - M[-1]) * q[:, None]
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))]
    middle = lambda x: np.stack([np.interp(x, far, M[:, j]) for j in range(3)], -1)
    near = np.array([np.argmin(np.linalg.norm(M - e, axis=1)) for e in E])
    near[0], near[-1] = 0, len(q) - 1
    out = (E - M[near]) * np.array(s['deep'])[np.arange(n + 1) % 2][:, None]
    out[[0, -1]] = 0
    even = PchipInterpolator(np.arange(n + 1)[::2], far[near][::2])(np.arange(n + 1))
    pos = np.maximum.accumulate(s['even'] * even + (1 - s['even']) * far[near])
    start = PchipInterpolator(k, F[:, 0])
    bends = [meander(s['turn'], 1 / s['lean'] if i % 2 else s['lean']) for i in range(2)]

    def at(u, v, height=False):
        i = np.clip((u * n).astype(int), 0, n - 1)
        t = u * n - i
        x, y = (np.where(i % 2 == 0, bends[0](t)[j], bends[1](t)[j]) for j in (0, 1))
        x = np.where((i == 0) | (i == n - 1), t, x)  # the ends run into the knot
        edge = middle(pos[i] + (pos[i + 1] - pos[i]) * x) + out[i] * (1 - y)[..., None] + out[i + 1] * y[..., None]
        a, b, w = line(root, start(u)), middle(pos[i] + (pos[i + 1] - pos[i]) * t), v[..., None]
        q = unit(np.cross(line(root, start(u) + 1) - line(root, start(u) - 1), b - a))
        q *= np.where((q[..., :1] * a[..., :1] + q[..., 1:2] * a[..., 1:2]) < 0, -1, 1)
        P = a + (b - a) * w + (edge - b) * w ** s['gather'] + q * s['swell'] * 4 * w * (1 - w)
        return (P, ((edge - b) * q).sum(-1) * v ** s['gather']) if height else P
    return at


def traced(name, root):
    """the same function for an edge that is drawn point by point"""
    s = spec[name]
    T = np.array(s['trace'], float)
    E = np.stack([T[:, 0] - np.interp(T[:, 2], *np.array(spec['front']).T), spec['centre'] - T[:, 1], -T[:, 2]], -1)
    k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(E, axis=0), axis=1) ** 0.75)]
    grid = np.linspace(0, 1, 4001)
    fine = CubicSpline(k / k[-1], E, bc_type='natural')(grid)
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))]
    fine = np.stack([np.interp(grid * far[-1], far, fine[:, j]) for j in range(3)], -1)  # evenly spaced
    even = ndi.gaussian_filter1d(fine, s['round'] * len(grid), axis=0, mode='nearest')
    even += (fine[0] - even[0]) * np.exp(-grid / 0.03)[:, None] + (fine[-1] - even[-1]) * np.exp((grid - 1) / 0.03)[:, None]
    deg = np.degrees(np.arctan2(even[:, 0], even[:, 1]))
    deg = np.maximum.accumulate(-96 + (deg - deg[0]) * 192 / (deg[-1] - deg[0]))
    get = lambda f, u: np.stack([np.interp(u, grid, f[:, j]) for j in range(3)], -1)

    def at(u, v, height=False):
        start, edge, b, w = np.interp(u, grid, deg), get(fine, u), get(even, u), v[..., None]
        a = line(root, start)
        q = unit(np.cross(line(root, start + 1) - line(root, start - 1), b - a))
        q *= np.where((q[..., :1] * a[..., :1] + q[..., 1:2] * a[..., 1:2]) < 0, -1, 1)
        P = a + (b - a) * w + (edge - b) * w ** s['gather'] + q * s['swell'] * 4 * w * (1 - w)
        return (P, ((edge - b) * q).sum(-1) * v ** s['gather']) if height else P
    return at


def between(first, second, swell=0.0, wave=None):
    """a strip between two lines; wave(degrees, v) -> px along its normal"""
    def at(u, v):
        deg = (2 * u - 1) * 95.5
        a, b = line(first, deg), line(second, deg)
        n = unit(np.cross(line(first, deg + 1) - line(first, deg - 1), b - a))
        n *= np.where((n[..., :1] * a[..., :1] + n[..., 1:2] * a[..., 1:2]) < 0, -1, 1)
        h = swell * 4 * v * (1 - v) + (wave(deg, v) if wave else 0)
        return a + (b - a) * v[..., None] + n * h[..., None]
    return at


def shade(at, h, sign, light=LIGHT):
    """light on a strip, texel by texel: 0 dark .. 1 bright; sign: which side"""
    u, v = np.meshgrid((np.arange(UW) + 0.5) / UW, (np.arange(h) + 0.5) / h)
    e = 1e-3
    n = unit(np.cross(at(np.minimum(u + e, 1), v) - at(np.maximum(u - e, 0), v), at(u, np.minimum(v + e, 1)) - at(u, np.maximum(v - e, 0))))
    if 'turning' in spec:  # every view of the drawing has its light from the upper left of whoever looks
        deg = (2 * u - 1) * 95.5
        az = np.sign(deg) * np.radians(90) * np.clip((np.abs(deg) - spec['turning'][0]) / (spec['turning'][1] - spec['turning'][0]), 0, 1)
        x, y, z = light
        n, light = (n * np.stack([x * np.cos(az) + abs(z) * np.sin(az), 0 * az + y, np.sign(z) * (abs(z) * np.cos(az) - x * np.sin(az))], -1)).sum(-1), None
    s = 0.5 + 0.5 * sign * (n if light is None else n @ light)
    if at in (front, rear, behind):  # what lies low in the folds gets less light
        height = (rear if at is behind else at)(u, v, height=True)[1]
        deep = -sign if at is not front and 'trace' in spec['rear ruffle'] else sign  # the rear ruffle runs the other way (wrong in A50)
        s = s - deep * (spec['shadow'] if at is front else spec['rear ruffle'].get('shadow', spec['shadow'])) * np.clip(height / np.percentile(np.abs(height), 95), -1, 1)
        s = ndi.gaussian_filter1d(s, 5, axis=1, mode='nearest')
    return u, v, 0.5 + (s - spec['middle']) * spec['contrast']


def ramp(x, *stops):
    p, c = [s[0] for s in stops], np.array([s[1] for s in stops], float)
    return np.stack([np.interp(x, p, c[:, k]) for k in range(3)], -1)


RED = (0.08, (90, 27, 41)), (0.4, (122, 37, 52)), (0.68, (168, 60, 77)), (0.95, (206, 86, 103))
INNER = (0.1, (62, 20, 32)), (0.5, (104, 30, 44)), (0.9, (146, 44, 60))


def over(img, colour, w):
    return img + (np.array(colour, float) - img) * w[..., None]


tiles, parts = [], []


def strip(name, at, n, rows, h, paint, flip, sign, light=LIGHT):
    tiles.append((name, paint(*shade(at, h, sign, light))))
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, rows + 1))
    parts.append((name, model(at(u, v)), u, v, flip))


def cloth(colours, root, rim, more=0.0, crease=None):
    def paint(u, v, s):
        if crease:  # thin folds that start at the root and run out
            x = u[0] * 2 * np.pi
            thin = sum(np.sin(x * k + p) for k, p in ((47, 0.4), (71, 2.1), (103, 4.0))) / 3 + 0.4 * np.sin(x * 29 + 1)
            s = s - crease[0] * np.clip(thin, 0, 1) * np.exp(-(v / crease[1]) ** 2)
        img = ramp(s + more - root * np.exp(-v / 0.16), *colours)
        return over(img, (232, 112, 124), rim * np.clip((v - 0.93) / 0.05, 0, 1))
    return paint


front, rear = ((traced if 'trace' in spec[k] else ruffle)(k, r) for k, r in (('front ruffle', 'front root'), ('rear ruffle', 'band rear')))
nf, nr = (4 * len(spec[k]['trace']) if 'trace' in spec[k] else 12 * (len(spec[k]['folds']) - 1) for k in ('front ruffle', 'rear ruffle'))
lumps = lambda deg, v: 1.2 + v * 1.4 * np.cos(np.radians(deg) * 38 + 1.5 * np.sin(np.radians(deg) * 7)) + 0.6 * v * np.cos(np.radians(deg) * 23 + 1)
lace = between('band front', 'lace', wave=lumps)
if 'trim' in spec:  # flat lace: `ripple` px off the surface, longer by `reach`, shorter by `deep` between the lobes
    t = spec['trim']
    lobe = lambda u: scallop((u - 0.5) * t['lobes'], t['round'])
    flat = between('band front', 'lace', wave=lambda deg, v: t['off'] + v * t['ripple'] * np.cos(np.radians(deg) * 23 + 1.5 * np.sin(np.radians(deg) * 7)))
    lace = lambda u, v: flat(u, v * (t['reach'] - t['deep'] * (1 - lobe(u))))
band = between('band front', 'band rear', swell=1.2)


def black(u, v, s):
    if 'trim' in spec:
        P = lace(u[:1] * 0 + u[:1], np.ones_like(u[:1]))[0]
        x = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))][None]
        high = np.linalg.norm(lace(u, np.ones_like(v)) - lace(u, np.zeros_like(v)), axis=-1)
        img = ramp(np.clip(0.3 + 0.55 * s, 0, 1), *[(k, c) for k, *c in t['colours']])
        return lacework(img, x, (1 - v) * high, {**t, 'high': high}, t['dark'], t['light'])
    img = ramp(s, (0.2, (20, 18, 22)), (0.6, (42, 38, 44)), (0.95, (78, 72, 78)))
    return over(img, (104, 92, 98), 0.5 * np.clip((v - 0.88) / 0.06, 0, 1))


def laced(u, v, s):
    img = ramp(0.45 + 0.35 * np.sin(np.pi * v) * s, (0, (34, 28, 33)), (0.5, (62, 52, 59)), (0.8, (88, 76, 84)))
    deg = (2 * u - 1) * 95.5
    size = np.linalg.norm(line('band rear', deg) - line('band front', deg), axis=-1)  # px across
    y, every, half = v * size, spec['laces']['every'], spec['laces']['half']
    phase = (deg + every / 2) % every - every / 2
    px = np.radians(1) * 49
    t = np.clip((phase + half) / (2 * half), 0, 1)

    def cord(img, d, wide, colour, dark):
        img = over(img, dark, 0.7 * np.clip(1.5 - np.abs(d + 0.5) / wide, 0, 1))
        img = over(img, colour, np.clip(1.6 - np.abs(d) / wide, 0, 1))
        return over(img, (228, 116, 124), 0.6 * np.clip(1.2 - np.abs(d - 0.25 * wide) / (0.4 * wide), 0, 1))
    for way in (1, -1):
        k = t if way > 0 else 1 - t
        slope = 0.8 * size / (2 * half * px)
        d = (y - (0.07 + 0.8 * k) * size) / np.sqrt(1 + slope ** 2)
        d = np.where(np.abs(phase) < half, d, 9)
        img = cord(img, d, 0.55, (186, 66, 80), (36, 22, 28))
    img = cord(img, y - 0.6, 0.6, (178, 62, 76), (36, 22, 28))
    edge = size - y  # a dark roll along the back edge, lighter in its middle
    img = over(img, (38, 33, 38), np.clip(3.4 - edge, 0, 1))
    return over(img, (112, 94, 98), 0.8 * np.clip(1 - np.abs(edge - 1.6) / 0.5, 0, 1))


def behind(u, v):
    """the back of the rear ruffle goes further down, to the hair"""
    deg, (far, power) = (2 * u - 1) * 95.5, spec['rear ruffle'].get('foot', [0.6, 1.5])
    return rear(u, v) + (line('rear foot', deg) - line('band rear', deg)) * np.maximum(1 - v / far, 0)[..., None] ** power


def lining(u, v, s):
    return np.ones(u.shape + (3,)) * (24, 19, 23)


strip('front ruffle', front, nf, 8, 80, cloth(RED, 0.35, 0.75, crease=spec['front ruffle'].get('crease')), False, -1)
strip('front ruffle under', front, nf, 8, 48, cloth(INNER, 0.2, 0.3), True, 1)
fine = (spec['trim']['lobes'] * 8, 4, 72, 36) if 'trim' in spec else (288, 2, 24, 12)
strip('lace', lace, *fine[:3], black, False, -1)
strip('lace under', lace, *fine[:2], fine[3], black, True, 1)
strip('seam', between('band front', 'front root'), 96, 1, 8, lining, False, 1)
strip('seam under', between('band front', 'front root'), 96, 1, 8, lining, True, 1)
strip('lining', between('front root', 'inside'), 64, 2, 8, lining, False, 1)
strip('lining behind', between('front root', 'inside'), 64, 2, 8, lining, True, 1)
strip('band', band, 96, 5, 112, laced, True, 1)
strip('rear ruffle', rear, nr, 7, 72, cloth(RED, 0.3, 0.45, spec['rear ruffle'].get('tone', [0.06, 0])[0], spec['rear ruffle'].get('crease')), True, 1)
strip('rear ruffle behind', behind, nr, 7, 72, cloth(RED, 0.3, 0.45, spec['rear ruffle'].get('tone', [0.06, 0])[1], spec['rear ruffle'].get('crease')), False, -1, LIGHT * [1, 1, -1])

# --- atlas and mesh -----------------------------------------------------------------------------------------------------
AH = sum(len(t) + 4 for _, t in tiles)
AH += -AH % 16
atlas, place, y = np.zeros((AH, UW, 3)), {}, 2
for n, t in tiles:
    atlas[y - 2:y + len(t) + 2] = np.pad(t, ((2, 2), (0, 0), (0, 0)), 'edge')
    place[n] = (y, len(t))
    y += len(t) + 4
img = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=93, subsampling=0)
P, F, UV = [], [], []
for n, M, u, v, flip in parts:
    f = quads(M.shape[0], M.shape[1] - 1)
    F.append((f[:, ::-1] if flip else f) + sum(map(len, P)))
    P.append(M.reshape(-1, 3))
    y0, h = place[n]
    UV.append(np.stack([u, (y0 + v * h) / AH], -1).reshape(-1, 2))
P, F, UV = np.vstack(P), np.vstack(F), np.vstack(UV)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
J, W = np.zeros((len(P), 4), int), np.zeros((len(P), 4))
J[:, 0], W[:, 0] = names.index('head'), 1
# the scalp hair under it is a little smaller, so that it does not show beside the band
p = g.mesh('Rounded scalp hair.001')['primitives'][0]['attributes']['POSITION']
X = np.array(g.view(p), float) + OFF
x, h = (X[:, 0] - fx['front']) * S + fv['cx'] - spec['at'], X[:, 1] * S - (fv['bot'] - spec['centre'])
t = np.clip((h + 5) / 15, 0, 1)
X[:, 0] -= x / S * spec['scalp'] * t
X[:, 1] -= np.maximum(h, 0) / S * spec['scalp'] * t
g.view(p, g.buf)[:] = X - OFF
X = np.array(g.view(p))
g.d['accessors'][p].update(min=X.min(0).tolist(), max=X.max(0).tolist())
del X
if spec.get('hairline'):  # below this row in front (nearer than this depth) there is skin between the clumps, not scalp
    row, near = spec['hairline']
    prim = g.mesh('Rounded scalp hair.001')['primitives'][0]
    at = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
    X = at['POSITION'].astype(float) + OFF
    low = np.minimum(fv['bot'] - X[:, 1] * S - row, near - (sv['cx'] - (X[:, 2] + fx['side']) * SS))
    f = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
    extra = {k: [] for k in at}
    f = clip(f, low, 0, -1, np.zeros(len(X), bool), at, extra, len(names))
    full = 1 if at['WEIGHTS_0'].dtype.kind == 'f' else np.iinfo(at['WEIGHTS_0'].dtype).max
    extra['WEIGHTS_0'] = [(e * full).round() if full > 1 else e for e in extra['WEIGHTS_0']]
    at = {k: np.concatenate([v] + [e.astype(v.dtype) for e in extra[k]]) for k, v in at.items()}
    g.put('Rounded scalp hair.001', at, f)
g.add_mesh(NEW, P, F, None, J, W, None, uv=UV, image=jpg.getvalue(), instead=MESH)
g.pack()
g.save(args.out)
print(args.out, len(P), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
