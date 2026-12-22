"""A44: the headdress as geometry: front ruffle, laced band, rear ruffle. In the generated hair it is one lumpy sheet.

Usage: python headdress.py turnaround.png in.glb out.glb [--spec headdress.json] [--atlas a.png]

Every strip lies between two lines that run from ear to ear (headdress.json). The front and the back view give a line's
distance from the middle, the side view its depth, so three flat drawings fix it in space. The free edge of a ruffle is
cut where the drawing has it, column by column, and the folds stand out where the edge goes up and down. The picture of a
strip comes from the front view on top and from the side view at the sides (both sides from the one that is drawn); the
rear ruffle has a back of its own from the back view. The faces of the generated hair that these replace are removed.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.color import rgb2lab

import refviews
from glbedit import Glb
from rings import clip, quads, seam

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('headdress.json')))
ap.add_argument('--atlas')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
args = ap.parse_args()
spec = json.load(open(args.spec))
ref, loaded = refviews.load(args.ref, mirror=True)
views = refviews.edges(loaded)  # columns and rows count from the edge of the picture
fv, sv = views['front'], views['side']
S = fv['bot'] - fv['top']
g = Glb(args.src)
off = np.array([args.dx, 0, args.dz])
body = np.array(g.view(g.mesh('A1 projected body')['primitives'][0]['attributes']['POSITION']), float) + off
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
up = 4
H, Wd = ref.shape[:2]
big = np.asarray(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)).resize((Wd * up, H * up), Image.LANCZOS)).astype(float) / 255
Lab = rgb2lab(big)
RED = (Lab[..., 1] > 17) & (Lab[..., 0] < 62)  # the ruffles; skin is lighter, hair has no chroma
UW, N, END = 768, 192, np.radians(spec['end'])


def look(img, px, py, order=1):
    at = [py * up - 0.5, px * up - 0.5]
    if img.ndim == 2:
        return ndi.map_coordinates(img.astype(float), at, order=order, mode='nearest')
    return np.stack([ndi.map_coordinates(img[..., k], at, order=order, mode='nearest') for k in range(3)], -1)


def line(name, a):
    """r and side column of a line at the angles a"""
    t = np.array(spec['lines'][name], float)
    return PchipInterpolator(np.radians(t[:, 0]), t[:, 1:])(np.clip(np.abs(a), 0, np.radians(t[-1, 0])))


def sheet(lines, a, v, hang=False):
    """points as (px to her left, row, side column) between two lines, or through three; v may pass 0 .. 1. hang: on top
    a point past the outer line is further down (or up) but not further forward: there the folds go up and down"""
    p, *m, q = (line(n, a) for n in lines)
    out = []
    for i in (0, 1):
        w = v
        if hang and i:
            w = v + (np.minimum(v, 1) - v) * np.clip((np.radians(62) - np.abs(a)) / np.radians(28), 0, 1)
        out.append(p[..., i] + (q[..., i] - p[..., i]) * w)
        if m:
            w = np.clip(w, 0, 1)
            out[i] += 4 * w * (1 - w) * (m[0][..., i] - (p[..., i] + q[..., i]) / 2)
    return np.stack([out[0] * np.sin(a), spec['centre'] - out[0] * np.cos(a), out[1]], -1)


def front(Q):
    t = np.array(spec['front'])
    return np.interp(Q[..., 2], t[:, 0], t[:, 1]) + Q[..., 0], Q[..., 1]


def side(Q):
    return Q[..., 2], Q[..., 1]


def back(Q):
    return spec['back'] - Q[..., 0], Q[..., 1]


def model(Q):
    """-> mesh frame"""
    x = (spec['at'] + Q[..., 0] - fv['cx']) / S + fx['front']
    z = -((Q[..., 2] - sv['cx']) / (sv['bot'] - sv['top']) + fx['side'])
    return np.stack([x, (fv['bot'] - Q[..., 1]) / S, z], -1) - off


aa = ((np.arange(UW) + 0.5) / UW * 2 - 1) * END


def picture(lines, h, reach, hang=False, only=None, hidden=None):
    """texture of a strip up to v = reach -> colours, where they are red, both h x UW, joined from the views"""
    v = (np.arange(h) + 0.5) / h * reach
    A, V = np.meshgrid(aa, v)
    Q = sheet(lines, A, V, hang)
    if only:
        px, py = only(Q)
        return look(big, px, py), look(RED, px, py) > 0.5, np.ones((h, UW), bool)
    col, red, ok = [], [], []
    for view, face in ((front, np.cos(A)), (side, np.abs(np.sin(A)))):
        px, py = view(Q)
        col.append(look(big, px, py))
        red.append(look(RED, px, py) > 0.5)
        ok.append((face > 0.3) & (~hidden(view, Q, A) if hidden else True))
    if lines[1] == 'band':  # what lies behind the highest line is not in the front view
        ok[0] &= np.gradient(np.hypot(Q[..., 0], spec['centre'] - Q[..., 1]), axis=0) > 0.6 * np.abs(np.gradient(Q[..., 2], axis=0))
    out, r, known = np.zeros((h, UW, 3)), np.zeros((h, UW), bool), np.zeros((h, UW), bool)
    diff = ndi.gaussian_filter(np.abs(col[0] - col[1]).sum(-1), 1) + 0.3 * (red[0] != red[1])
    lo, hi = (int((np.radians(d) / END + 1) / 2 * UW) for d in (34, 62))
    for s in (1, -1):  # her left as it is, her right turned round
        flip = lambda x: x[:, ::s]
        cut = seam(flip(diff), flip(ok[0]), flip(ok[1]), lo, hi)
        w = np.clip((cut[:, None] - np.arange(UW)[None]) / 8 + 0.5, 0, 1)  # share of the front view
        half = np.arange(UW)[None] >= UW // 2
        c = flip(col[0]) * w[..., None] + flip(col[1]) * (1 - w[..., None])
        flip(out)[:] = np.where(half[..., None], c, flip(out))
        flip(r)[:] = np.where(half, np.where(w > 0.5, flip(red[0]), flip(red[1])), flip(r))
        flip(known)[:] = np.where(half, np.where(w > 0.5, flip(ok[0]), flip(ok[1])), flip(known))
    return out, r, known


def copied(img, known, turn):
    """on top of the band the lacing goes on as it is drawn at the side: turned round at `turn` degrees"""
    deg = np.degrees(aa)
    from_ = np.where(np.abs(deg) < turn, np.sign(deg) * (2 * turn - np.abs(deg)), deg)
    x = np.clip((np.radians(from_) / END + 1) / 2 * UW - 0.5, 0, UW - 1)
    v = np.arange(len(img))
    other = np.stack([ndi.map_coordinates(img[..., k], np.meshgrid(v, x, indexing='ij'), order=1) for k in range(3)], -1)
    w = np.clip(ndi.distance_transform_edt(~known) / 5, 0, 1)[..., None]
    return spread(img, known) * (1 - w) + other * w


def spread(img, known):
    """what no view shows takes the colour of the nearest place that one does"""
    i = ndi.distance_transform_edt(~known, sampling=(1, 2), return_distances=False, return_indices=True)
    return img[tuple(i)]


def edge(red, reach, lo=0.72):
    """v at which the red of a ruffle ends, column by column"""
    h = len(red)
    first = int(lo / reach * h)
    solid = ndi.binary_closing(red, np.ones((3, 5)))
    e = np.array([first + (np.argmin(np.r_[c[first:], False]) if c[first] else 0) for c in solid.T], float) / h * reach
    return ndi.gaussian_filter1d(ndi.median_filter(e, 5, mode='nearest'), 1.5, mode='nearest')


tiles, parts = [], []


def strip(name, lines, h, rows, free=False, hang=False, reach=1.0, only=None, hidden=None, under=0.0, folds=0.0, flip=False, turn=0):
    img, red, known = picture(lines, h, reach, hang, only, hidden)
    a = np.linspace(-END, END, N + 1)
    top = np.ones(N + 1)
    if free:
        e = edge(red, reach)
        known &= ndi.binary_erosion(red, np.ones((3, 3)), iterations=3, border_value=1)  # not the pale rim of the drawing
        top = np.interp(a, aa, e)
    img = copied(img, known, turn) if turn else spread(img, known)
    v = np.linspace(0, 1, rows + 1)
    A, V = np.meshgrid(a, v)
    V = V * top
    Q = sheet(lines, A, V, hang)
    M = model(Q)
    if folds:  # across the sheet, growing towards the free edge: where the edge hangs over, the fold comes forward
        n = np.cross(np.gradient(M, axis=1), np.gradient(M, axis=0))
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        wave = top - ndi.gaussian_filter1d(top, N / 24, mode='nearest')
        wave = wave / max(np.abs(wave).max(), 1e-6)
        fade = np.clip((END - np.abs(a)) / np.radians(12), 0, 1)
        if hang:  # not where they go up and down already
            fade = fade * np.clip((np.abs(a) - np.radians(30)) / np.radians(28), 0, 1)
        M = M + n * ((folds * wave * fade)[None] * v[:, None] ** 1.3)[..., None] / S
    print('%-12s edge %.2f .. %.2f, seen %.2f' % (name, top.min(), top.max(), known.mean()))
    tiles.append((name, img))
    parts.append((name, M, A, V / reach, flip))
    if under:
        tiles.append((name + ' under', img * under))
        parts.append((name + ' under', M, A, V / reach, not flip))


def behind_band(view, Q, A):
    r2, c2 = np.moveaxis(line('rear root', A), -1, 0)
    r = np.hypot(Q[..., 0], spec['centre'] - Q[..., 1])
    return r < r2 + 0.7 if view is front else Q[..., 2] < c2 + 0.7


strip('front ruffle', ['front root', 'front fold', 'front edge'], 72, 10, free=True, hang=True, reach=1.45, under=0.42, folds=3)
strip('band', ['front root', 'band', 'rear root'], 56, 8, flip=True, turn=42)
strip('rear ruffle', ['rear root', 'rear edge'], 64, 6, free=True, reach=1.35, hidden=behind_band, folds=3, flip=True)
strip('rear back', ['rear foot', 'rear edge'], 64, 6, free=True, reach=1.35, only=back, folds=3)

# --- atlas and mesh -----------------------------------------------------------------------------------------------------
AH = sum(len(t) + 4 for _, t in tiles)
AH += -AH % 16
atlas, at, y = np.zeros((AH, UW, 3)), {}, 2
for n, t in tiles:
    atlas[y - 2:y + len(t) + 2] = np.pad(t, ((2, 2), (0, 0), (0, 0)), 'edge')
    at[n] = (y, len(t))
    y += len(t) + 4
img = Image.fromarray((np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=93, subsampling=0)
P, F, UV = [], [], []
for n, M, A, V, flip in parts:
    f = quads(M.shape[0], N)
    F.append((f[:, ::-1] if flip else f) + sum(map(len, P)))
    P.append(M.reshape(-1, 3))
    y0, h = at[n]
    UV.append(np.stack([(A / END + 1) / 2, (y0 + np.clip(V, 0, 1) * h) / AH], -1).reshape(-1, 2))
P, F, UV = np.vstack(P), np.vstack(F), np.vstack(UV)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
head = names.index('head')
J, W = np.zeros((len(P), 4), int), np.zeros((len(P), 4))
J[:, 0], W[:, 0] = head, 1

# --- the generated headdress --------------------------------------------------------------------------------------------
prim = g.mesh('A1 hair')['primitives'][0]
attrs = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
f = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)


def polar(X):
    """vertices (mesh frame) -> r, angle, side column"""
    X = X + off
    x = (X[:, 0] - fx['front']) * S + fv['cx'] - spec['at']
    y = spec['centre'] - (fv['bot'] - X[:, 1] * S)
    return np.hypot(x, y), np.arctan2(x, y), sv['cx'] - (X[:, 2] + fx['side']) * (sv['bot'] - sv['top'])


r, a, col = polar(attrs['POSITION'].astype(float))
foot, rim = line('rear foot', a), line('rear edge', a)
im = Image.open(io.BytesIO(g.image('A1 hair'))).convert('RGB')
uv = np.array(attrs['TEXCOORD_0'], float)[f].mean(1) % 1
hue = rgb2lab(np.asarray(im)[(uv[:, 1] * im.height).astype(int), (uv[:, 0] * im.width).astype(int)][None] / 255.0)[0]
top = np.abs(a) < np.radians(spec['dome']['clear'])
tail = r > rim[:, 0] + 6  # the roots of the twin tails stand outside the headdress
gone = (~tail & ((col < foot[:, 1] + 1.5) |  # in front of the foot of the rear ruffle, all the way down
                 ((r > foot[:, 0] + 1) & (col < rim[:, 1] + 6) & ~top & (np.abs(a) < END))))[f].any(1)
gone |= (tail & (col < spec['dome']['tails']))[f].any(1)
gone |= (hue[:, 1] > 14) & top[f].all(1) & (r[f].max(1) > foot[f][:, :, 0].max(1) + 2)  # the generated ruffle further back
F0 = f[~gone]
# above the back of the head only what is inside the foot of the ruffle stays, cut along it
mine = top[F0].any(1)
extra = {k: [] for k in attrs}
rel = np.where(top | (r < foot[:, 0]), r - foot[:, 0], -1)
F1 = clip(F0[mine], rel, 1.5, -1, np.zeros(len(r), bool), attrs, extra, len(names))
extra = {k: np.concatenate(v) if v else attrs[k][:0] for k, v in extra.items()}
new = {k: np.concatenate([v, extra[k].astype(v.dtype)]) for k, v in attrs.items()}
F1 = np.vstack([F0[~mine], F1])
# loose crumbs
n = len(new['POSITION'])
E = np.r_[F1[:, [0, 1]], F1[:, [1, 2]]]
_, spot = np.unique(new['POSITION'].round(5), axis=0, return_inverse=True)
_, piece = connected_components(coo_matrix((np.ones(len(E)), (spot.ravel()[E[:, 0]], spot.ravel()[E[:, 1]])), (n, n)), directed=False)
piece = piece[spot.ravel()][F1[:, 0]]
small = np.bincount(piece)[piece] < 40
F1 = F1[~small]
# the generated back of the head is flat on top, like a helmet: down to a dome from the foot of the ruffle to the back.
# Seen from behind nothing moves


def lower(P, inside=0):
    """-> the same vertices, no further back than the dome"""
    r, a, col = polar(P.astype(float))
    foot = line('rear foot', a)
    dome = foot[:, 1] + (spec['dome']['back'] - foot[:, 1]) * np.sqrt(1 - np.clip(r / foot[:, 0], 0, 1) ** spec['dome']['power'])
    t = np.clip((np.radians(spec['dome']['fade'][1]) - np.abs(a)) / np.radians(np.diff(spec['dome']['fade'])[0]), 0, 1)
    push = np.maximum(col - dome + inside, 0) * t * t * (3 - 2 * t) * (r < foot[:, 0] + 3)
    P = P.copy()
    P[:, 2] += push / (sv['bot'] - sv['top'])
    return P, push


used = np.zeros(n, bool)
used[F1.ravel()] = True
new['POSITION'], push = lower(new['POSITION'])
print('A1 hair: %d of %d faces stay, %d crumbs; top of the head down by up to %.0f px' % (len(F1), len(f), small.sum(), push[used].max()))
g.put('A1 hair', new, F1)
for name in ('Rounded scalp hair.001', 'Sculpted skull and jaw'):  # the head under it, a little deeper
    p = g.mesh(name)['primitives'][0]
    v = {k: np.array(g.view(i)) for k, i in p['attributes'].items()}
    f = np.array(g.view(p['indices'])).reshape(-1, 3).astype(int)
    if name.startswith('Sculpted'):  # the skin comes through the scalp hair there: no skin where it is covered
        r, a, col = polar(v['POSITION'].astype(float))
        bare = (np.abs(a) < np.radians(spec['dome']['fade'][0])) & (col > line('rear foot', a)[:, 1] - 12)
        bare |= (r * -np.cos(a) < spec['dome']['skin'][0] - spec['centre']) & (col > spec['dome']['skin'][1])
        f = f[~bare[f].any(1)]
    v['POSITION'] = lower(v['POSITION'], spec['dome']['over'])[0].astype('<f4')
    g.put(name, v, f)
g.add_mesh('A44 headdress', P, F, None, J, W, 'A1 hair', uv=UV, image=jpg.getvalue())
g.pack()
g.save(args.out)
print(args.out, len(P), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
