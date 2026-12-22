"""A33: rebuild the neck column where it is drawn, and model the choker (two lace ruffles and the band) as its own mesh.

Usage: python collar.py turnaround.png in.glb out.glb [--spec collar.json] [--seg 192] [--neck-step 3] [--neck-rings 24] [--pleat 0.0012]
       [--thickness 0.0008] [--clearance 0.0025] [--max-tuck 0.009] [--tuck-radius 0.012] [--flare 20] [--report r.json]
       python collar.py turnaround.png in.glb --mask mask.png [--mask-add other.png]

neck.py lofts from the v30 neck down to the A1 shoulders and paints the choker on that loft. The v30 neck is 1.5 times as
wide as the drawn one and sits 0.018 too far forward, the loft flares into the shoulders, and its sides show hair. Here:
- the 'Projected neck' loft and the v30 neck column are replaced by a skin column with the drawn width (front view) and
  the drawn front and back edge (side view). It starts inside the skull and closes the open top of the A1 body with a
  flat flare that the choker's lower ruffle covers. Colours: the drawn neck skin per view; the rim takes the body texture;
- the choker is a loft through four elliptical rings (top edge, band top, band bottom, bottom edge): half widths from the
  front and back views, front and back edge from the side view, rows per side (the choker tilts). Top and bottom edge
  follow the drawn scallops; the lower ruffle has uneven pleats of --pleat. It is a thin closed solid;
- choker colours (vertex colours, unlit) come from the front, side, back and mirrored side views, only from choker pixels;
- the body gives way below the lower ruffle as in straps.py: up to --max-tuck, beyond that the ruffle runs over it;
- weights: the old loft's, at the same height and direction from the neck axis.
--mask writes the choker pixels below its band, for reproject.py / bake.py --exclude. Run before straps.py.
"""
import argparse
import io
import json
import os
import struct

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out', nargs='?')
ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'collar.json'))
ap.add_argument('--seg', type=int, default=192)
ap.add_argument('--neck-step', type=int, default=3, help='the neck column keeps every n-th segment')
ap.add_argument('--neck-rings', type=int, default=24)
ap.add_argument('--pleat', type=float, default=0.0012)
ap.add_argument('--thickness', type=float, default=0.0008)
ap.add_argument('--clearance', type=float, default=0.0025)
ap.add_argument('--max-tuck', type=float, default=0.009)
ap.add_argument('--tuck-radius', type=float, default=0.012)
ap.add_argument('--flare', type=float, default=20)
ap.add_argument('--top', type=float, default=0.862, help='top of the neck column (inside the skull)')
ap.add_argument('--colour-power', type=float, default=2)
ap.add_argument('--mask', default=None)
ap.add_argument('--mask-add', default=None)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report', default=None)
args = ap.parse_args()
spec = json.load(open(args.spec))
NAME = spec['name']

if args.mask:
    light = rgb2lab(np.clip(refviews.load(args.ref)[0], 0, 1))
    m = np.zeros(light.shape[:2], bool)
    for x0, y0, x1, y1 in spec['boxes']:
        m[y0:y1, x0:x1] = light[y0:y1, x0:x1, 0] < 72
    m = ndi.binary_dilation(m, iterations=2)
    print('collar mask', int(m.sum()), 'px')
    if args.mask_add:
        m |= np.asarray(Image.open(args.mask_add).convert('L')) > 127
    Image.fromarray(m.astype(np.uint8) * 255).save(args.mask)
    raise SystemExit

raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = bytearray(raw[28 + jl:28 + jl + struct.unpack('<I', raw[20 + jl:24 + jl])[0]])
assert not any(me['name'] == NAME for me in d['meshes']), 'the input already has ' + NAME


def view(i, mem=None):
    """strided view of an accessor, on a copy of buf or on mem"""
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.lib.stride_tricks.as_strided(
        np.frombuffer(bytes(buf) if mem is None else mem, dt, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)),
        (a['count'], n), (bv.get('byteStride', 0) or dt.itemsize * n, dt.itemsize))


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
meshes = {me['name']: me for me in d['meshes']}
body, loft = meshes['A1 projected body']['primitives']
assert d['materials'][loft['material']]['name'] == 'Projected neck', 'needs a neck.py GLB'
BP = np.array(view(body['attributes']['POSITION']), float) + off
BF = np.array(view(body['indices'])).reshape(-1, 3).astype(int)
ref, views = refviews.load(args.ref, mirror=True)
fx = {k: refviews.feet_x(views, k, BP) for k in ('front', 'side')}
s = views['side']['bot'] - views['side']['top']
bot = views['front']['bot']


def zcol(px):
    return -((np.asarray(px, float) - views['side']['cx']) / s + fx['side'])


def yrow(r):
    return (bot - np.asarray(r, float)) / (bot - views['front']['top'])


th = np.arange(args.seg) * 2 * np.pi / args.seg  # 0 = front, 90 degrees = the character's left
sn, cs = np.sin(th), np.cos(th)
x0 = fx['front']


def loop(half, z_front, z_back, y):
    zc, rz = (z_front + z_back) / 2, (z_front - z_back) / 2
    return np.stack([x0 + half / s * sn, np.broadcast_to(y, th.shape), zc + rz * cs], 1)


def contour(name, ring):
    """height of a scalloped edge per angle: the drawn contour, front view in front, back view behind"""
    dark = rgb2lab(np.clip(ref, 0, 1))[..., 0] < 60
    base = ring['rows'][0] * (1 + cs) / 2 + ring['rows'][1] * (1 - cs) / 2
    rows = []
    for k, sign in (('front', 1), ('back', -1)):
        c0, c1, r0, r1 = spec['contour'][name][k]
        step = 1 if r1 > r0 else -1
        cols, e = np.arange(c0, c1), []
        for c in cols:
            r = r0
            while r != r1 and dark[r, c]:
                r += step
            e.append(np.nan if r in (r0, r1) else r - 0.5 * step)
        e = np.array(e, float)
        ok = ~np.isnan(e)
        e = ndi.median_filter(np.interp(cols, cols[ok], e[ok]), 3)
        px = views[k]['cx'] + sign * ring['half'] * sn
        rows.append(np.interp(px, cols + 0.5, e))
    w = np.clip(0.5 + cs / 0.5, 0, 1)
    row = rows[0] * w + rows[1] * (1 - w)
    side = np.clip((np.abs(sn) - 0.85) / 0.15, 0, 1)  # the columns run together there
    return yrow(ndi.gaussian_filter1d(row * (1 - side) + np.clip(row, base - 3, base + 3) * side, 1, mode='wrap'))


# --- the body below: rays from a point on the neck axis ---
def surface(C, D, tri, reach=0.09):
    """distance from C along the unit directions D to the outermost triangle"""
    A, E1, E2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    rho = np.full(len(D), np.nan)
    for i, v in enumerate(D):
        h = np.cross(v, E2)
        det = np.einsum('ij,ij->i', E1, h)
        det = np.where(np.abs(det) < 1e-14, 1e-14, det)
        q0 = C - A
        u = np.einsum('ij,ij->i', q0, h) / det
        q = np.cross(q0, E1)
        w = q @ v / det
        t = np.einsum('ij,ij->i', E2, q) / det
        ok = (u >= -1e-6) & (w >= -1e-6) & (u + w <= 1 + 1e-6) & (t > 0) & (t < reach)
        if ok.any():
            rho[i] = t[ok].max()
    return rho


# --- neck column: from inside the skull down to the open top edge of the body ---
(r0, f0, b0), (r1, f1, b1) = spec['neck']['side']
y = args.top - (args.top - yrow(166)) * np.linspace(0, 1, args.neck_rings)[::-1] ** 2.2  # rings dense at the rim
row = bot - y * (bot - views['front']['top'])
zf, zb = (zcol(np.interp(row, [r0, r1], q)) for q in ((f0, f1), (b0, b1)))
column = np.stack([loop(spec['neck']['half'], zf[i], zb[i], y[i]) for i in range(len(y))])
bm = trimesh.Trimesh(BP, BF, process=False)
bm.merge_vertices()
eu, cnt = np.unique(np.sort(bm.edges, axis=1), axis=0, return_counts=True)
axis = column[0].mean(0)
rim = bm.vertices[np.unique(eu[cnt == 1])]
rim = rim[(rim[:, 1] > args.top - 0.08) & (np.hypot(rim[:, 0] - axis[0], rim[:, 2] - axis[2]) < 0.1)]
a = np.arctan2(rim[:, 0] - axis[0], rim[:, 2] - axis[2]) % (2 * np.pi)
r = np.hypot(rim[:, 0] - axis[0], rim[:, 2] - axis[2])
b = (a / (2 * np.pi) * 96).astype(int) % 96
far = np.array([np.where(b == k)[0][np.argmax(r[b == k])] for k in np.unique(b)])
far = far[np.argsort(a[far])]
edge = np.stack([np.interp(th, a[far], rim[far, c], period=2 * np.pi) for c in range(3)], 1)
t = (y - y[0]) / (y[-1] - y[0])
f = ((1 - t) ** args.flare)[:, None, None]
NP = column * (1 - f) + np.stack([edge[:, 0], edge[:, 1], edge[:, 2]], 1)[None] * f
NP[..., 1] = edge[:, 1] + (args.top - edge[:, 1]) * t[:, None]
out = (edge - axis) * [1, 0, 1]
hem = edge + out / np.linalg.norm(out, axis=1, keepdims=True) * 0.002 - [0, 0.006, 0]
NP = np.concatenate([hem[None], NP])  # one more ring inside the body: the interpolated rim does not match its vertices
NP = NP[:, ::args.neck_step]
nseg = NP.shape[1]


def grid_faces(rows, n, flip=False):
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(n), indexing='ij')
    a, b = (i * n + j).ravel(), (i * n + (j + 1) % n).ravel()
    F = np.concatenate([np.stack([a, b, b + n], 1), np.stack([a, b + n, a + n], 1)])
    return F[:, ::-1] if flip else F


NF = grid_faces(len(NP), nseg)
neck = trimesh.Trimesh(NP.reshape(-1, 3), NF, process=False)
rad = neck.vertices - axis
if (np.asarray(neck.vertex_normals)[:, [0, 2]] * rad[:, [0, 2]]).sum(1).mean() < 0:
    NF = NF[:, ::-1]
    neck = trimesh.Trimesh(NP.reshape(-1, 3), NF, process=False)

# --- choker ---
R = spec['rings']
keys = []
for name in ('top_edge', 'band_top', 'band_bottom', 'bottom_edge'):
    q = R[name]
    if name in spec['contour']:
        yy = contour(name, q)
    else:
        side = q.get('at_side', sum(q['rows']) / 2)
        yy = yrow(side + np.where(cs > 0, q['rows'][0] - side, q['rows'][1] - side) * cs ** 2)
    keys.append(loop(q['half'], zcol(q['side'][0]), zcol(q['side'][1]), yy))
steps = (8, 14, 16)
S, part = [], []
for i, n in enumerate(steps):
    q = np.linspace(0, 1, n, endpoint=i == len(steps) - 1)[:, None, None]
    S.append(keys[i] * (1 - q) + keys[i + 1] * q)
    part += [(i, float(v)) for v in q[:, 0, 0]]
S = np.concatenate(S)
part = np.array(part)
S[..., 1] += (np.where(part[:, 0] == 2, np.sin(np.pi * part[:, 1]), 0) * spec['arch'] / s)[:, None]
m = len(S)
C0 = np.array([x0, 0.775, axis[2]])
D = S - C0
rs = np.linalg.norm(D, axis=2)
D /= rs[..., None]
low = np.where(part[:, 0] == 2)[0]
near = (BP[:, 1] > 0.74) & (np.hypot(BP[:, 0] - axis[0], BP[:, 2] - axis[2]) < 0.1)
tri = np.concatenate([BP[BF[near[BF].all(1)]], NP.reshape(-1, 3)[NF]])
rb = np.full((m, args.seg), np.nan)
sub = np.arange(0, args.seg, 2)
got = surface(C0, D[low][:, sub].reshape(-1, 3), tri).reshape(len(low), -1)
for i, l in enumerate(low):
    ok = ~np.isnan(got[i])
    if ok.any():
        rb[l] = np.interp(np.arange(args.seg), sub[ok], got[i][ok], period=args.seg)
sm = ndi.gaussian_filter(rb[low], (1, 2), mode=('nearest', 'wrap'))
rb[low] = np.where(np.isnan(sm), rb[low], sm)
gap = np.where(np.isnan(rb), -1, rb - rs + args.clearance)
gap *= np.where(part[:, 0] == 2, np.clip(part[:, 1] / 0.25, 0, 1), 0)[:, None]  # the band stays where it is
up = np.clip(gap - args.max_tuck, 0, None)
up = ndi.gaussian_filter(ndi.maximum_filter(up, (3, 5), mode=('nearest', 'wrap')), (1, 3), mode=('nearest', 'wrap'))
S = S + D * up[..., None]
need = np.clip(gap - up, 0, args.max_tuck)
need = ndi.gaussian_filter(ndi.maximum_filter(need, (3, 5), mode=('nearest', 'wrap')), (1, 2), mode=('nearest', 'wrap'))

CF = grid_faces(m, args.seg)
N = np.asarray(trimesh.Trimesh(S.reshape(-1, 3), CF, process=False).vertex_normals)
if (N[:, [0, 2]] * (S.reshape(-1, 3) - axis)[:, [0, 2]]).sum(1).mean() < 0:
    CF, N = CF[:, ::-1], -N
N = N.reshape(S.shape)
w = th * 24
wave = 0.7 * np.sin(w + 0.9 * np.sin(5 * th)) + 0.3 * np.sin(37 * th + 1)
amp = np.where(part[:, 0] == 2, part[:, 1], np.where(part[:, 0] == 0, 0.5 * (1 - part[:, 1]), 0)) * args.pleat
P = S + N * (amp[:, None] * wave[None])[..., None]
Q = P - N * args.thickness
k = m * args.seg
j = np.arange(args.seg)
jn = (j + 1) % args.seg
e0, e1 = j, (m - 1) * args.seg + j
rimf = np.concatenate([np.stack([j, jn, jn + k], 1), np.stack([j, jn + k, j + k], 1)])
l0 = (m - 1) * args.seg
rimg = np.concatenate([np.stack([l0 + j, l0 + jn + k, l0 + jn], 1), np.stack([l0 + j, l0 + j + k, l0 + jn + k], 1)])
for flip in (False, True):  # the two rims close the solid with a consistent winding
    rims = np.concatenate([rimf, rimg])
    F = np.concatenate([CF, CF[:, ::-1] + k, rims[:, ::-1] if flip else rims])
    solid = trimesh.Trimesh(np.vstack([P.reshape(-1, 3), Q.reshape(-1, 3)]), F, process=False)
    if solid.is_watertight and solid.is_winding_consistent:
        break
assert solid.is_watertight and solid.is_winding_consistent, 'choker is not a closed solid'
if solid.volume < 0:
    F = F[:, ::-1]


# --- colours ---
def sample_masks(boxes, skip=()):
    H, W = ref.shape[:2]
    a0, a1 = refviews.SEG['side']
    own = {}
    for v in ('front', 'side', 'back'):
        q = np.zeros((H, W), bool)
        for bx0, by0, bx1, by1 in boxes[v]:
            q[by0:by1, bx0:bx1] = True
        for bx0, by0, bx1, by1 in skip:
            q[by0:by1, bx0:bx1] = False
        own[v] = q
    own['mside'] = np.zeros((H, W), bool)
    own['mside'][:, W - (a1 - a0):] = own['side'][:, a0:a1][:, ::-1]
    return own


def coloured(mesh, own, occluders, fixed=None):
    vv = {v: dict(views[v], sample=own[v] & views[v]['sample']) for v in views}
    c, w = refviews.gather(ref, vv, mesh.vertices, np.asarray(mesh.vertex_normals), occluders, BP, args.colour_power, graze=0.1)
    known = w > 1e-4
    c = c / np.maximum(w, 1e-9)[:, None]
    if fixed is not None:
        c[fixed[0]], known[fixed[0]] = fixed[1], True
    e = mesh.edges_unique
    kf, acc = known.astype(float), c * known[:, None]
    while (kf == 0).any() and kf.any():
        sm, n = np.zeros_like(acc), np.zeros(len(kf))
        for p, q in ((0, 1), (1, 0)):
            np.add.at(sm, e[:, p], acc[e[:, q]] * kf[e[:, q], None])
            np.add.at(n, e[:, p], kf[e[:, q]])
        new = (kf == 0) & (n > 0)
        if not new.any():
            break
        acc[new] = sm[new] / n[new, None]
        kf[new] = 1
    return np.clip(acc, 0, 1), float(known.mean())


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


outer = trimesh.Trimesh(S.reshape(-1, 3), CF, process=False)
lab = rgb2lab(np.clip(ref, 0, 1))
own = sample_masks(spec['sample'], spec['skip'])
for bx0, by0, bx1, by1 in spec['dark']:
    own['front'][by0:by1, bx0:bx1] &= (lab[by0:by1, bx0:bx1, 0] < 35) & (lab[by0:by1, bx0:bx1, 1] < 12)
skin = ndi.binary_dilation((lab[..., 0] > 50) & (lab[..., 1] < 25), np.ones((3, 3)))  # and backdrop between the scallops
cc, direct = coloured(outer, {v: q & ~skin for v, q in own.items()}, [outer])
tex_i = d['materials'][body['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
iv = d['bufferViews'][d['images'][d['textures'][tex_i]['source']]['bufferView']]
tex = np.asarray(Image.open(io.BytesIO(bytes(buf[iv['byteOffset']:iv['byteOffset'] + iv['byteLength']]))).convert('RGB')) / 255
uv = view(body['attributes']['TEXCOORD_0'])[cKDTree(BP).query(NP[1])[1]] % 1
rim_c = tex[(uv[:, 1] * (tex.shape[0] - 1)).astype(int), (uv[:, 0] * (tex.shape[1] - 1)).astype(int)]
bright = rgb2lab(rim_c)[:, 0] > 70  # the rim may still hold a dark pixel of the drawn lace
jj = np.arange(nseg)
rim_c = np.stack([np.interp(jj, jj[bright], rim_c[bright, q], period=nseg) for q in range(3)], 1)
ns = sample_masks(spec['neck_skin'])
nc, ndirect = coloured(neck, {v: q & (lab[..., 0] > 55) for v, q in ns.items()}, [neck], (np.arange(2 * nseg), np.tile(rim_c, (2, 1))))
nc = ndi.gaussian_filter(nc.reshape(len(NP), nseg, 3), (60 / args.neck_rings, 6 / args.neck_step, 0), mode=('nearest', 'wrap', 'nearest'))
nc[:2] = rim_c
nc = nc.reshape(-1, 3)

# --- weights: the old loft at the same height and direction ---
LP = np.array(view(loft['attributes']['POSITION']), float) + off
top = LP[LP[:, 1] > LP[:, 1].max() - 0.01].mean(0)


def feature(P, c):
    v = P[:, [0, 2]] - c[[0, 2]]
    return np.c_[0.01 * v / np.maximum(np.linalg.norm(v, axis=1), 1e-9)[:, None], P[:, 1]]


tree = cKDTree(feature(LP, top))
lj, lw = np.array(view(loft['attributes']['JOINTS_0'])), np.array(view(loft['attributes']['WEIGHTS_0']), float)


def weights(P):
    q = tree.query(feature(P, axis))[1]
    return lj[q].astype('u1'), (lw[q] / lw[q].sum(1, keepdims=True)).astype('<f4')


# --- the body gives way ---
mem = bytearray(buf)
t2 = cKDTree((C0 + D[low] * np.where(np.isnan(rb[low]), rs[low], rb[low])[..., None]).reshape(-1, 3))
move = (D[low] * need[low][..., None]).reshape(-1, 3)


def tucked(P):
    dist, q = t2.query(P)
    w = np.clip(1 - dist / args.tuck_radius, 0, 1)
    return P - move[q] * (w * w * (3 - 2 * w))[:, None]


arr = view(body['attributes']['POSITION'], mem)
arr[:] = (tucked(BP) - off).astype('<f4')
a = d['accessors'][body['attributes']['POSITION']]
a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
buf = bytearray(bytes(mem))
NPt = tucked(NP.reshape(-1, 3))
hold = np.clip((NPt[:, 1] - 0.806) / 0.004, 0, 1)[:, None]  # the column itself keeps its shape
NPt = NPt * (1 - hold) + NP.reshape(-1, 3) * hold


def primitive(P, F, C, mat):
    J, W = weights(P)
    N = np.asarray(trimesh.Trimesh(P, F, process=False).vertex_normals)
    return dict(attributes=dict(POSITION=add((P - off).astype('<f4'), 34962, True), NORMAL=add(N.astype('<f4'), 34962),
                                COLOR_0=add(np.c_[linear(C), np.ones(len(P))].astype('<f4'), 34962),
                                JOINTS_0=add(J, 34962), WEIGHTS_0=add(W, 34962)),
                indices=add(F.astype('<u4').ravel(), 34963), material=mat)


loft.update(primitive(NPt, NF, nc, loft['material']))
d['materials'].append({'name': NAME, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}},
                       'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}})
d['meshes'].append(dict(name=NAME, primitives=[primitive(np.vstack([P.reshape(-1, 3), Q.reshape(-1, 3)]), F, np.tile(cc, (2, 1)),
                                                         len(d['materials']) - 1)]))
bn = next(i for i, n in enumerate(d['nodes']) if 'mesh' in n and d['meshes'][n['mesh']]['name'] == 'A1 projected body')
d['nodes'].append(dict(name=NAME, mesh=len(d['meshes']) - 1, skin=d['nodes'][bn].get('skin', 0)))
parent = next((n for n in d['nodes'] if bn in n.get('children', [])), None)
(parent['children'] if parent else d['scenes'][d.get('scene', 0)]['nodes']).append(len(d['nodes']) - 1)
# the v30 neck column (geometry_0) is replaced: take its node out of the scene
gone = [i for i, n in enumerate(d['nodes']) if 'mesh' in n and d['meshes'][n['mesh']]['name'] == 'geometry_0']
for n in d['nodes'] + d['scenes']:
    for key in ('children', 'nodes'):
        if key in n:
            n[key] = [q for q in n[key] if q not in gone]
            if not n[key]:
                del n[key]
for i in gone:
    del d['nodes'][i]['mesh']
    d['nodes'][i].pop('skin', None)
rep = dict(neck_vertices=len(NPt), choker_vertices=2 * k, choker_direct_colour=round(direct, 3), neck_direct_colour=round(ndirect, 3),
           tuck_max=round(float(need.max()), 4), raised_max=round(float(up.max()), 4))
print(NAME, json.dumps(rep))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
buf.extend(bytes(-len(buf) % 4))
d['buffers'] = [dict(byteLength=len(buf))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print(args.out)
