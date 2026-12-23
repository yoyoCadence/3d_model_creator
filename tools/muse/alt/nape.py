"""A74: the nape. What the camera behind her sees below the hair: the lower edge of the back hair, the neck and the jaw.

- strands: the ten equal triangles of A58 on the edge of the hair are replaced by small tapered locks of different length and
  width; at both sides of the neck a few longer ones that both the front and the back view of the drawing show;
- sheet: the lowest part of the picture of the back hair is painted again. Its strands ran in circles (nothing in the drawing
  says how they go on where the head turns away); now they follow the edge of the hair up to the ties;
- neck: as wide as drawn, darker at its sides and below the hair; the jaw 2 px narrower on her left, like the drawing.
Bones, weights and the other meshes stay.

Usage: python nape.py in.glb out.glb [--spec nape.json]
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator

from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('nape.json')))
args = ap.parse_args()
spec = json.load(open(args.spec))
PX = 801.0  # px of the drawing per height of the model
g = Glb(args.src)
rng = np.random.default_rng(spec['seed'])
ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def table(rows, x):
    r = np.array(rows, float)
    return np.interp(x, r[:, 0], r[:, 1])


# --- the picture: strands of the lowest part ----------------------------------------------------------------------------------
h = spec['sheet']
prim = g.mesh(h['mesh'])['primitives'][0]
hair = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
F = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
look = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
bv = g.d['bufferViews'][g.d['images'][g.d['textures'][look['index']]['source']]['bufferView']]
raw = bytes(g.buf[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
img = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB')).astype(float)
H, W = img.shape[:2]
yy, xx = np.mgrid[:H, :W].astype(float)
a = np.abs(xx + 0.5 - W / 2)
side = xx + 0.5 > W / 2
top, low = table(h['top'], a), table(h['edge'], a)
t = (yy - top) / (low - top)  # 0 at the upper line, 1 at the edge of the hair
# light and colour along the lines without the circles: the mean over a long piece of every line
T = np.linspace(0, 1, 161)
cols = np.arange(W)
lines = top[0] + (low[0] - top[0]) * T[:, None]  # row of line T in every column
flat = np.stack([ndi.map_coordinates(img[..., k], [lines, np.broadcast_to(cols, lines.shape)], order=1) for k in range(3)], -1)
far = a[0] > h['mean_to']
weight = np.where(far, 1e-6, 1.0)
soft = lambda z, s: ndi.gaussian_filter1d(z, s, axis=1, mode='nearest')
mean = np.empty_like(flat)
for half in (slice(0, W // 2), slice(W // 2, W)):
    w = np.broadcast_to(weight[half][None, :, None], flat[:, half].shape)
    mean[:, half] = soft(flat[:, half] * w, h['along']) / soft(w, h['along'])
mean = ndi.gaussian_filter1d(mean, 5, axis=0, mode='nearest')
# strands: fine lines over T that change slowly along the hair, another set on both sides
places = np.linspace(0, W / 2, h['stations'])
fine = np.zeros((2, len(T), W))
for s in range(2):
    for width, share in h['widths']:
        n = ndi.gaussian_filter1d(rng.normal(size=(len(T) + 40, len(places))), width, axis=0)[20:-20]
        n /= n.std()
        k = np.clip(a[0] / places[1], 0, len(places) - 1.001)
        i, f = k.astype(int), ease(k - k.astype(int))
        fine[s] += share * (n[:, i] * (1 - f) + n[:, i + 1] * f) / np.sqrt((1 - f) ** 2 + f ** 2)
row = np.clip(t, 0, 1) * (len(T) - 1)
at = lambda z: ndi.map_coordinates(z, [row, xx], order=1)
new = np.stack([at(mean[..., k]) for k in range(3)], -1)
new = new * (1 + h['contrast'] * np.where(side, at(fine[1]), at(fine[0])))[..., None]
mid = 1 - h['parting'][1] * np.exp(-(a / h['parting'][0]) ** 2)
new *= mid[..., None]
cover = ease(t / h['blend'][0]) * ease((1.0 - t) / h['blend'][1]) * (a < h['to'][1]) * ease((h['to'][1] - a) / (h['to'][1] - h['to'][0]))
img = (img + (new - img) * cover[..., None]).clip(0, 255)
jpg = io.BytesIO()
Image.fromarray(img.round().astype(np.uint8)).save(jpg, 'JPEG', quality=94, subsampling=0)

# --- jaw: a little narrower on one side, as drawn --------------------------------------------------------------------------------
w = spec['cheek']
prim = g.mesh(w['mesh'])['primitives'][0]
face = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
V = face['POSITION'].astype(float) * PX
out = V[:, 0] - spec['strands']['front']
V[:, 0] -= w['in'] * table(w['heights'], V[:, 1]) * ease((out - w['across'][0]) / (w['across'][1] - w['across'][0]))
face['POSITION'] = (V / PX).astype('<f4')
i = prim['attributes']['POSITION']
a, bv = g.d['accessors'][i], g.d['bufferViews'][g.d['accessors'][i]['bufferView']]
assert bv.get('byteStride', 12) == 12
start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
g.buf[start:start + face['POSITION'].nbytes] = face['POSITION'].tobytes()  # in place: the morph targets stay as they are
a['min'], a['max'] = face['POSITION'].min(0).tolist(), face['POSITION'].max(0).tolist()

# --- locks at the edge ----------------------------------------------------------------------------------------------------------
q = spec['strands']
drop = q['drop']  # corners at the end of the mesh: the triangles of A58, both sides of each in the faces
F = F[F.max(1) < len(hair['POSITION']) - drop]
hair = {k: v[:-drop] for k, v in hair.items()}
P = hair['POSITION'].astype(float) * PX
back = P[P[:, 1] < q['below'] * PX]


def edge(x):
    """the lowest place of the hair at x, seen from behind"""
    near = back[np.abs(back[:, 0] - q['middle'] - x) < 2.0]
    best = near[np.argsort(near[:, 1])[:6]]
    return np.array([q['middle'] + x, best[:, 1].mean(), best[:, 2].min()])


pos, nor, uv, faces = [], [], [], []
count = 0


def lock(line, wide, away):
    """a tapered lock with three sides along the points of line; wide = half its width there, away = its outer side"""
    global count
    way = unit(np.gradient(line, axis=0))
    across = unit(np.cross(way, away))
    up = np.cross(across, way)
    rings = np.stack([line - across * wide, line + up * wide * 0.7, line + across * wide], 1)  # left, ridge, right
    m = len(line)
    u0, v0 = rng.uniform(*q['patch'][0]) * rng.choice([-1, 1]) + W / 2, rng.uniform(*q['patch'][1])
    for j in range(3):  # three sides, each with its own corners
        k = (j + 1) % 3
        p = np.stack([rings[:, j], rings[:, k]], 1).reshape(-1, 3)
        e = np.arange(m - 1)[:, None] * 2 + count
        f = np.concatenate([e + [0, 1, 2], e + [1, 3, 2]])
        c = np.cross(p[1] - p[0], p[2] - p[0])
        if (c * (p[0] + p[1] - 2 * line[0])).sum() < 0:
            f, c = f[:, ::-1], -c
        pos.append(p)
        nor.append(np.tile(unit(c), (len(p), 1)))
        faces.append(f)
        lane = np.array([[0, 0.5], [0.5, 1], [1, 0]][j]) * q['patch'][2]
        uv.append(np.stack([np.repeat(u0 + np.linspace(0, 1, m) * q['patch'][3], 2), v0 + np.tile(lane, m)], 1) / [W, H])
        count += len(p)


shape = np.array(q['shape'])  # [place along, share of the width]
mirror = [[-v[0], v[1], -v[2], v[3], v[4]] for v in q['both']]
for x, hang, out, ahead, width in q['locks'] + mirror + q['both']:
    hang, out, ahead, width = (v * rng.uniform(1 - q['vary'], 1 + q['vary']) for v in (hang, out, ahead, width))
    r = edge(x) + [0, q['in'], q['in'] * 0.6]
    tip = r + [out, -hang - q['in'], ahead]
    bend = r + [out * 0.15, -(hang + q['in']) * 0.55, ahead * 0.35]
    s = shape[:, :1]
    lock((1 - s) ** 2 * r + 2 * s * (1 - s) * bend + s ** 2 * tip, shape[:, 1:] * width / 2, unit(np.array([x * 0.25, 0, -8.0])))
# locks beside the jaw: along the outline of the face as the front view shows it, and free ones along given points
bone = g.mesh(q['face'])['primitives'][0]
jaw = np.array(g.view(bone['attributes']['POSITION'])).astype(float) * PX
JF = np.array(g.view(bone['indices'])).reshape(-1, 3).astype(int)
mix = np.array([[i, j, 4 - i - j] for i in range(5) for j in range(5 - i)]) / 4
jaw = np.einsum('mc,fck->fmk', mix, jaw[JF]).reshape(-1, 3)  # denser than its corners
rows = np.arange(q['outline'][0], q['outline'][1], 1.0)


def outline(s):
    """height -> how far out the face reaches on side s, and how far to the front that place is"""
    r = []
    for y in rows:
        near = jaw[np.abs(jaw[:, 1] - y) < 1.0]
        far = np.argsort(-s * near[:, 0])[:4]
        r.append([s * near[far, 0].mean(), near[far, 2].mean()])
    return ndi.gaussian_filter1d(np.array(r), 2, axis=0, mode='nearest')


for s in (-1, 1):
    rim = outline(s)
    for w in q['jaw']:
        e = np.linspace(0, 1, 12)
        y = w['from'] + (w['to'] - w['from']) * e
        off = table(w['off'], e)
        line = np.stack([s * (np.interp(y, rows, rim[:, 0]) + off), y, np.interp(y, rows, rim[:, 1]) - w['behind']], 1)
        lock(line, table(w['wide'], e)[:, None] / 2, np.array([0, 0, -1.0]))
for w in q['free']:
    c = np.array(w['at'], float) + [q['front'], 0, 0]
    e = np.linspace(0, 1, 9)
    line = np.stack([PchipInterpolator(np.linspace(0, 1, len(c)), c[:, k])(e) for k in range(3)], 1)
    lock(line, table(w['wide'], e)[:, None] / 2, np.array([0, 0, 1.0]))
pos, nor, uv, faces = np.concatenate(pos), np.concatenate(nor), np.concatenate(uv), np.concatenate(faces)
n0 = len(P)
like = np.array([np.argmin(np.linalg.norm(P - p, axis=1)) for p in pos])
more = {k: v[like] for k, v in hair.items()}
more['POSITION'], more['NORMAL'], more['TEXCOORD_0'] = (pos / PX).astype('<f4'), nor.astype('<f4'), uv.astype(hair['TEXCOORD_0'].dtype)
g.put(h['mesh'], {k: np.concatenate([v, more[k]]) for k, v in hair.items()}, np.vstack([F, faces + n0]))
look['index'] = g.add_texture(h['mesh'], jpg.getvalue())

# --- neck -----------------------------------------------------------------------------------------------------------------------
n = spec['neck']
prim = g.mesh(n['mesh'])['primitives'][0]
skin = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
V = skin['POSITION'].astype(float) * PX
on = (V[:, 1] > n['wide'][0][0] * PX) & (np.abs(V[:, 0] - n['middle']) < n['radius'])
wide = table(n['wide'], V[:, 1] / PX)
V[on, 0] = n['middle'] + (V[on, 0] - n['middle']) * wide[on] + n['shift'] * (wide[on] - 1) / max(wide.max() - 1, 1e-9)
skin['POSITION'] = (V / PX).astype('<f4')
N = skin['NORMAL'].astype(float)
behind = ease((0.35 - N[:, 2]) / 0.7) * on * ease((V[:, 1] / PX - n['wide'][0][0]) / 0.006)
dim = 1 - n['sides'] * np.abs(N[:, 0]) ** 2.5 * behind
C = skin['COLOR_0'].astype(float)
full = 65535.0 if skin['COLOR_0'].dtype.kind == 'u' else 1.0
C[:, :3] *= dim[:, None]
under = np.array(n['under'], float) / 255
under = np.where(under <= 0.04045, under / 12.92, ((under + 0.055) / 1.055) ** 2.4) * full
s = (table(n['shadow'], V[:, 1] / PX) * behind)[:, None]
C[:, :3] += (under - C[:, :3]) * s
skin['COLOR_0'] = C.round().astype(skin['COLOR_0'].dtype) if full > 1 else C.astype(skin['COLOR_0'].dtype)
g.put(n['mesh'], skin, np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int))
g.pack(textures=True)
g.save(args.out)
print(args.out, len(q['locks']) + 2 * len(q['both'] + q['jaw']) + len(q['free']), 'locks,', len(faces), 'faces, picture', len(jpg.getvalue()) // 1024, 'KB')
