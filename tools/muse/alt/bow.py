"""A30: model the two side bows (knot and two loops) as their own mesh, from the outlines drawn in the turnaround.

Usage: python bow.py turnaround.png in.glb out.glb [--spec bow.json] [--segments 40] [--power 2.4] [--colour-power 2]
       [--parent head] [--dx -0.0028 --dz -0.044]

In the A1 mesh the bow is fused with the bonnet frill, the side hair and the ribbon tails (hairtrim.py cuts that lump
away with --bow). The turnaround draws it from the side, the front and the back, so each loop gets its outline in two
views: per row, a superellipse (exponent --power) whose z range is the loop's width in the side view and whose x range
is its width in the front view (each character side its own). The loft matches both drawn outlines by construction.
The knot is an ellipsoid. Vertex colours (unlit) come from the front, side, back and mirrored side views, facing-
weighted, only from pixels that belong to the bow (side: inside the outlines; front and back: red pixels inside the
boxes, or with "front": "outlines" in the spec everything inside the front outlines); what no view sees is filled along the mesh. The mesh is rigid on the --parent bone.
"""
import argparse
import json
import os
import struct

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from skimage.color import rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bow.json'))
ap.add_argument('--segments', type=int, default=40)
ap.add_argument('--power', type=float, default=2.4)
ap.add_argument('--colour-power', type=float, default=2)
ap.add_argument('--parent', default='head')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
args = ap.parse_args()
spec = json.load(open(args.spec))
NAME = spec['name']

raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = bytearray(raw[28 + jl:28 + jl + struct.unpack('<I', raw[20 + jl:24 + jl])[0]])
assert not any(me['name'] == NAME for me in d['meshes']), 'the input already has ' + NAME


def add(arr, target, bounds=False):
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=target))
    buf.extend(arr.tobytes())
    ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if bounds:
        acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


off = np.array([args.dx, 0, args.dz])
a = d['accessors'][next(me for me in d['meshes'] if me['name'] == 'A1 projected body')['primitives'][0]['attributes'][
    'POSITION']]
bv = d['bufferViews'][a['bufferView']]
body = np.lib.stride_tricks.as_strided(
    np.frombuffer(bytes(buf), '<f4', offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)),
    (a['count'], 3), (bv.get('byteStride', 0) or 12, 4)).astype(float) + off
ref, views = refviews.load(args.ref, mirror=True)
fx = {k: refviews.feet_x(views, k, body) for k in ('front', 'side')}


def to_model(k, px, py):
    v = views[k]
    s = v['bot'] - v['top']
    return (np.asarray(px) - v['cx']) / s + fx[k], (v['bot'] - np.asarray(py)) / s


def extent(poly, rows):
    """left and right edge of the polygon at each row"""
    p = np.asarray(poly, float)
    q = np.roll(p, -1, 0)
    lo, hi = np.full(len(rows), np.inf), np.full(len(rows), -np.inf)
    for (x0, y0), (x1, y1) in zip(p, q):
        if y0 == y1:
            continue
        t = (rows - y0) / (y1 - y0)
        inside = (t >= 0) & (t <= 1)
        x = x0 + t * (x1 - x0)
        lo[inside], hi[inside] = np.minimum(lo, x)[inside], np.maximum(hi, x)[inside]
    return lo, hi


def loft(cx, rx, cz, rz, y):
    """closed surface of stacked superellipses; first and last ring are closed by a fan"""
    n, m = args.segments, len(y)
    t = np.arange(n) * 2 * np.pi / n
    c, s = (np.sign(f) * np.abs(f) ** (2 / args.power) for f in (np.cos(t), np.sin(t)))
    P = np.stack([cx[:, None] + rx[:, None] * c, np.repeat(y[:, None], n, 1), cz[:, None] + rz[:, None] * s], -1)
    P = np.vstack([P.reshape(-1, 3), [[cx[0], y[0], cz[0]], [cx[-1], y[-1], cz[-1]]]])
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij')
    a, b = i * n + j, i * n + (j + 1) % n
    F = np.concatenate([np.stack([a, b, b + n], -1).reshape(-1, 3), np.stack([a, b + n, a + n], -1).reshape(-1, 3)])
    j = np.arange(n)
    F = np.vstack([F, np.stack([np.full(n, m * n), (j + 1) % n, j], 1),
                   np.stack([np.full(n, m * n + 1), (m - 1) * n + j, (m - 1) * n + (j + 1) % n], 1)])
    mesh = trimesh.Trimesh(P, F, process=False)
    if mesh.volume < 0:
        mesh.invert()
    return mesh


parts = []
for side in 'LR':
    for lobe in spec['lobes'].values():
        ys, yf = np.array(lobe['side'])[:, 1], np.array(lobe[side])[:, 1]
        n = int(round(ys.max() - ys.min())) + 1
        t = np.linspace(0.01, 0.99, n)
        rs, rf = ys.min() + t * np.ptp(ys), yf.min() + t * np.ptp(yf)
        (s0, s1), (f0, f1) = extent(lobe['side'], rs), extent(lobe[side], rf)
        h0, y = to_model('side', s0, rs)
        h1, _ = to_model('side', s1, rs)
        x0, x1 = to_model('front', f0, rf)[0], to_model('front', f1, rf)[0]
        parts.append(loft((x0 + x1) / 2, (x1 - x0) / 2, -(h0 + h1) / 2, (h1 - h0) / 2, y))
    (sx, sy, sr, sh), (kx, _, kr, _) = spec['knot']['side'], spec['knot'][side]
    s = views['side']['bot'] - views['side']['top']
    ball = trimesh.creation.icosphere(subdivisions=3)
    ball.vertices = ball.vertices * np.array([kr, sh, sr]) / s + [to_model('front', kx, sy)[0], to_model('side', sx, sy)[1],
                                                                  -to_model('side', sx, sy)[0]]
    parts.append(ball)

# pixels that belong to the bow, per view
H, W = ref.shape[:2]
lab = rgb2lab(np.clip(ref, 0, 1))
im = Image.new('L', (W, H))
dr = ImageDraw.Draw(im)
for lobe in spec['lobes'].values():
    dr.polygon([tuple(p) for p in lobe['side']], fill=255)
sx, sy, rx, ry = spec['knot']['side']
dr.ellipse([sx - rx, sy - ry, sx + rx, sy + ry], fill=255)
own = {'side': np.asarray(im) > 0}
if spec.get('side') == 'red':
    own['side'] &= (lab[..., 1] > 15) & (lab[..., 0] < 45)
x0, x1 = refviews.SEG['side']
own['mside'] = np.zeros((H, W), bool)
own['mside'][:, W - (x1 - x0):] = own['side'][:, x0:x1][:, ::-1]
for k in ('front', 'back'):
    m = np.zeros((H, W), bool)
    for bx0, by0, bx1, by1 in spec['boxes'][k]:
        m[by0:by1, bx0:bx1] = lab[by0:by1, bx0:bx1, 1] > 18
    own[k] = ndi.binary_erosion(m)
if spec.get('front') == 'outlines':  # A33: everything inside the front outlines, not only red
    im = Image.new('L', (W, H))
    dr = ImageDraw.Draw(im)
    for side in 'LR':
        for lobe in spec['lobes'].values():
            dr.polygon([tuple(p) for p in lobe[side]], fill=255)
        kx, ky, rx, ry = spec['knot'][side]
        dr.ellipse([kx - rx, ky - ry, kx + rx, ky + ry], fill=255)
    own['front'] = np.asarray(im) > 0
for k in views:
    views[k] = dict(views[k], sample=own[k])

V, F, C, n0 = [], [], [], 0
rep = {}
for i, m in enumerate(parts):
    N = np.asarray(m.vertex_normals)
    c, w = refviews.gather(ref, views, m.vertices, N, parts, body, args.colour_power, graze=0.1)
    known = w > 1e-4
    c = c / np.maximum(w, 1e-9)[:, None]
    e = m.edges_unique
    kf, acc = known.astype(float), c * known[:, None]
    while (kf == 0).any() and kf.any():  # fill along the mesh, ring by ring
        s, cnt = np.zeros_like(acc), np.zeros(len(kf))
        for p, q in ((0, 1), (1, 0)):
            np.add.at(s, e[:, p], acc[e[:, q]] * kf[e[:, q], None])
            np.add.at(cnt, e[:, p], kf[e[:, q]])
        new = (kf == 0) & (cnt > 0)
        if not new.any():
            break
        acc[new] = s[new] / cnt[new, None]
        kf[new] = 1
    rep['part %d' % i] = dict(vertices=len(w), direct=round(float(known.mean()), 3))
    V.append(m.vertices)
    F.append(np.asarray(m.faces) + n0)
    C.append(acc)
    n0 += len(w)
print('bow', json.dumps(rep))
P, F, C = np.vstack(V), np.vstack(F), np.clip(np.vstack(C), 0, 1)
N = np.vstack([np.asarray(m.vertex_normals) for m in parts])
C = np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4)

names = [d['nodes'][j]['name'] for j in d['skins'][0]['joints']]
J, Wt = np.zeros((len(P), 4), 'u1'), np.zeros((len(P), 4), '<f4')
J[:, 0], Wt[:, 0] = names.index(args.parent), 1
d['materials'].append({'name': NAME, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}},
                       'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0,
                                                'roughnessFactor': 1}})
prim = dict(attributes=dict(POSITION=add((P - off).astype('<f4'), 34962, True), NORMAL=add(N.astype('<f4'), 34962),
                            COLOR_0=add(np.c_[C, np.ones(len(P))].astype('<f4'), 34962), JOINTS_0=add(J, 34962),
                            WEIGHTS_0=add(Wt, 34962)),
            indices=add(F.astype('<u4').ravel(), 34963), material=len(d['materials']) - 1)
d['meshes'].append(dict(name=NAME, primitives=[prim]))
hair = next(i for i, n in enumerate(d['nodes']) if 'mesh' in n and d['meshes'][n['mesh']]['name'] == 'A1 hair')
d['nodes'].append(dict(name=NAME, mesh=len(d['meshes']) - 1, skin=d['nodes'][hair].get('skin', 0)))
parent = next((n for n in d['nodes'] if hair in n.get('children', [])), None)
(parent['children'] if parent else d['scenes'][d.get('scene', 0)]['nodes']).append(len(d['nodes']) - 1)
print('%s: %d vertices, %d faces' % (NAME, len(P), len(F)))
buf.extend(bytes(-len(buf) % 4))
d['buffers'] = [dict(byteLength=len(buf))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print(args.out)
