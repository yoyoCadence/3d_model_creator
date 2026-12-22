"""A46: the hair on the back of the head as one smooth sheet. It replaces what was left of the generated hair.

Usage: python backhair.py turnaround.png in.glb out.glb [--spec backhair.json] [--atlas a.png]

Seen from behind the sheet is a disc: its rim follows the arch of the headdress and the hairline, its depth goes from the
rim to the furthest point in a smooth curve, which meets the drawn outline under the twin tail in the side view. Beyond
the rim it goes on under the ruffle, over the ear and onto the neck. The picture comes from the back view and, at the
sides, from the part that the side view shows between the bow and the tail; the rest is spread along the hair. The scalp
below is pushed in where it would come through.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from skimage.color import rgb2lab

import refviews
from glbedit import Glb, linear
from rings import clip, quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('backhair.json')))
ap.add_argument('--atlas')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
args = ap.parse_args()
spec = json.load(open(args.spec))
ref, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
g = Glb(args.src)
off = np.array([args.dx, 0, args.dz])
body = np.array(g.view(g.mesh('A1 projected body')['primitives'][0]['attributes']['POSITION']), float) + off
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
S, Ss = fv['bot'] - fv['top'], sv['bot'] - sv['top']
N, UW = 128, 1024  # faces and texels around
RINGS, ON = 28, 6  # from the middle to the rim, and beyond
H, HON = 152, 40  # texels likewise


def around(table, k):
    """a column of a table over the angle, both sides alike and smooth at the top and the nape"""
    t = np.array(table, float)
    a = np.r_[-t[1::1][::-1, 0], t[:, 0], 360 - t[:-1][::-1, 0]]
    v = np.r_[t[1::1][::-1, k], t[:, k], t[:-1][::-1, k]]
    f = PchipInterpolator(a, v)
    return lambda deg: f(np.abs(deg))


p = np.array(spec['rim'], float)
rim = np.c_[np.degrees(np.arctan2(p[:, 0], spec['centre'] - p[:, 1])), np.hypot(p[:, 0], spec['centre'] - p[:, 1])]
R, C0, power = around(rim, 1), around(spec['depth'], 1), around(spec['depth'], 2)
R1, C1 = around(spec['on'], 1), around(spec['on'], 2)


def depth(deg, rho):
    return C0(deg) + (spec['middle'] - C0(deg)) * np.sqrt(np.clip(1 - np.clip(rho, 0, 1) ** power(deg), 0, None))


def sheet(deg, s):
    """s 0 .. 1 from the middle to the rim, 1 .. 2 beyond -> (px to her left, row, side column)"""
    rho = np.sin(np.clip(s, 0, 1) * np.pi / 2)  # closer rings where the sheet turns to the side
    t = np.clip(s - 1, 0, 1)
    r = R(deg) * rho + (R1(deg) - R(deg)) * t
    c = depth(deg, rho) + (C1(deg) - C0(deg)) * t
    a = np.radians(deg)
    return np.stack([r * np.sin(a), spec['centre'] - r * np.cos(a), c], -1)


def model(Q):
    """-> mesh frame"""
    x = (spec['at'] + Q[..., 0] - fv['cx']) / S + fx['front']
    z = -((Q[..., 2] - sv['cx']) / Ss + fx['side'])
    return np.stack([x, (fv['bot'] - Q[..., 1]) / S, z], -1) - off


deg = np.linspace(-180, 180, N + 1)
s = np.r_[np.linspace(0, 1, RINGS + 1), 1 + np.linspace(0, 1, ON + 1)[1:]]
A, V = np.meshgrid(deg, s)
M = model(sheet(A, V))

# --- picture -------------------------------------------------------------------------------------------------------------
up = 4
h, w = ref.shape[:2]
big = np.asarray(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)).resize((w * up, h * up), Image.LANCZOS)).astype(float) / 255
lab = rgb2lab(big[:200 * up])
hair = (lab[..., 0] < 47) & (np.hypot(lab[..., 1], lab[..., 2]) < 14)
red = lab[..., 1] > 14


def look(img, px, py):
    at = [py * up - 0.5, px * up - 0.5]
    return np.stack([ndi.map_coordinates(img[..., k], at, order=1) for k in range(img.shape[-1])], -1)


rows = np.r_[(np.arange(H) + 0.5) / H, 1 + (np.arange(HON) + 0.5) / HON]
dd = ((np.arange(UW) + 0.5) / UW * 2 - 1) * 180
TA, TV = np.meshgrid(dd, rows)
Q = sheet(TA, TV)
n = np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0))
n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
n *= np.sign(n[H // 2, UW // 2, 2])
rho = np.sin(np.clip(TV, 0, 1) * np.pi / 2)
# read straight from behind, the arch of the headdress would be smeared over the top of the head, which only the steep
# last pixels show: there the picture is spread along the surface instead, by a share `spread`
arc = np.cumsum(np.linalg.norm(np.diff(Q[:H], axis=0, prepend=Q[:1]), axis=-1), axis=0)
arc = np.vstack([arc / arc[-1], np.ones((HON, UW))])
share = np.clip((rho - 0.1) / 0.8, 0, 1)
share = spec['spread'] * share ** 2 * (3 - 2 * share) * np.clip((95 - np.abs(TA)) / 25, 0, 1)
seen = np.minimum(rho * (1 - share) + arc * share, 1)
bx = spec['back'] - R(TA) * seen * np.sin(np.radians(TA))
by = spec['centre'] - R(TA) * seen * np.cos(np.radians(TA))
panel = (np.abs(TA) < 80) & (Q[..., 1] < 66)
edge = np.interp(np.abs(TA), [120, 150], [0.6, 3])  # px at the rim that are not read: the short hairs in the neck
good = np.stack([hair | (red & (np.arange(len(lab))[:, None] < 66 * up)), hair], -1).astype(float)
good = np.stack([ndi.binary_erosion(good[..., k] > 0.5, iterations=q) for k, q in ((0, 2), (1, 4))], -1).astype(float)
wb = np.maximum(np.clip(n[..., 2], 0, 1), 0.3 * panel) ** 2 * (look(good, bx, by)[..., 0] > 0.5) * (TV < 1) * (R(TA) * (1 - seen) > edge)
poly = Image.new('L', (w * up, 200 * up))
ImageDraw.Draw(poly).polygon([(x * up, y * up) for x, y in spec['side']], fill=1)
shown = np.dstack([np.asarray(poly, float) * good[..., 1]])
ws = np.clip(np.abs(n[..., 0]) - 0.75, 0, 1) * 4 * (look(shown, Q[..., 2], Q[..., 1])[..., 0] > 0.5) * ~panel
ws = ndi.gaussian_filter(ws, 3) * (ws > 0)
wb = ndi.gaussian_filter(wb, 2) * (wb > 0)
col = (look(big, bx, by) * wb[..., None] + look(big, Q[..., 2], Q[..., 1]) * ws[..., None]) / np.maximum(wb + ws, 1e-9)[..., None]
known = wb + ws > 0.02
print('seen %.2f (from behind %.2f, from the side %.2f)' % (known.mean(), (wb > 0.02).mean(), (ws > 0.02).mean()))
tri, gap = np.tile(col, (1, 3, 1)), np.tile(~known, (1, 3))
i = ndi.distance_transform_edt(gap, sampling=(1.0, 0.6), return_distances=False, return_indices=True)
full = tri[tuple(i)]
far = np.clip(ndi.distance_transform_edt(gap) / 6, 0, 1)[..., None]
soft = np.stack([ndi.gaussian_filter(full[..., k], (2, 7), mode='nearest') for k in range(3)], -1)
img = (full * (1 - far) + soft * far)[:, UW:2 * UW]
pic = Image.fromarray((np.clip(img, 0, 1) * 255).round().astype(np.uint8))
if args.atlas:
    pic.save(args.atlas)
jpg = io.BytesIO()
pic.save(jpg, 'JPEG', quality=94, subsampling=0)

# --- mesh ----------------------------------------------------------------------------------------------------------------
P = M.reshape(-1, 3)
F = quads(len(M), N)
size = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1)
F = F[size > 1e-12]  # one of the two at the middle
c = P[F].mean(1)
nz = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
if nz[np.argmin(c[:, 2]), 2] > 0:
    F = F[:, ::-1]
v = np.where(V <= 1, V * H, H + (V - 1) * HON) / (H + HON)
UV = np.stack([(A + 180) / 360, v], -1).reshape(-1, 2)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
J, W = np.zeros((len(P), 4), int), np.zeros((len(P), 4))
J[:, 0], W[:, 0] = names.index('head'), 1

# --- what lies below -----------------------------------------------------------------------------------------------------

def polar(X):
    """vertices (mesh frame) -> px to her left, px up, side column, distance and angle from the centre"""
    X = X.astype(float) + off
    x = (X[:, 0] - fx['front']) * S + fv['cx'] - spec['at']
    y = spec['centre'] - (fv['bot'] - X[:, 1] * S)
    return x, y, sv['cx'] - (X[:, 2] + fx['side']) * Ss, np.hypot(x, y), np.degrees(np.arctan2(x, y))


def tuck(X):
    """the vertices behind the end of the sheet and inside its outline, moved under it by `scalp` px"""
    x, y, c, r, a = polar(X)
    back = (c > np.maximum(C1(a), 940)) & ((np.abs(a) < spec['nape'][0]) | (r < R(a) + 1e-3))
    q = np.where(back, np.minimum(1, (R(a) - spec['scalp']) / np.maximum(r, 1e-6)), 1)
    deep = depth(a, np.minimum(r * q / R(a), 1)) - spec['scalp']
    c = np.where(back, np.minimum(c, deep), c)
    new = np.stack([(spec['at'] + x * q - fv['cx']) / S + fx['front'], (fv['bot'] - spec['centre'] + y * q) / S, -((c - sv['cx']) / Ss + fx['side'])], -1) - off
    move = np.linalg.norm(new - X, axis=1) * S
    return np.where(move[:, None] > 1e-2, new, X).astype('<f4'), move


for name in ('Rounded scalp hair.001', 'Sculpted skull and jaw'):
    prim = g.mesh(name)['primitives'][0]
    at = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
    f = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
    at['POSITION'], move = tuck(at['POSITION'])
    x, y, c, r, a = polar(at['POSITION'])
    keep = ~((c > C1(a) + 6) & (r < R(a) - 1))[f].all(1)  # what the sheet covers can go
    print('%s: %d of %d faces stay, vertices in by up to %.1f px' % (name, keep.sum(), len(f), move.max()))
    f = f[keep]
    if name.startswith('Rounded'):  # below the hairline there is skin
        f = f[~((np.abs(a) > 95) & (c > C1(a) + 4))[f].any(1)]  # behind the ear, where the sheet runs close to it
        extra = {k: [] for k in at}
        full = 1 if at['WEIGHTS_0'].dtype.kind == 'f' else np.iinfo(at['WEIGHTS_0'].dtype).max
        f = clip(f, r - R(a), 0, -1, (np.abs(a) < spec['nape'][0]) | (c < spec['nape'][1]), at, extra, len(names))
        extra['WEIGHTS_0'] = [(e * full).round() if full > 1 else e for e in extra['WEIGHTS_0']]  # all on the head
        at = {k: np.concatenate([v] + [e.astype(v.dtype) for e in extra[k]]) for k, v in at.items()}
        at['POSITION'], _ = tuck(at['POSITION'])
    else:  # that skin is drawn in the shade of the hair
        t = np.clip((c - spec['shade']['col'][0]) / np.diff(spec['shade']['col'])[0], 0, 1)
        t *= np.clip((spec['centre'] - y - spec['shade']['row'][0]) / np.diff(spec['shade']['row'])[0], 0, 1)
        was, to = (linear(np.array(spec['shade'][k]) / 255) for k in ('was', 'to'))
        tint = at['COLOR_0'][:, :3] * (1 + t[:, None] * (to / was - 1))
        at['COLOR_0'][:, :3] = np.minimum(tint, np.iinfo(at['COLOR_0'].dtype).max).round()
    g.put(name, at, f)
g.add_mesh('A46 back hair', P, F, None, J, W, 'A1 hair', uv=UV, image=jpg.getvalue(), instead='A1 hair')
g.pack()
g.save(args.out)
print(args.out, len(P), 'vertices,', len(F), 'faces, picture', img.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
