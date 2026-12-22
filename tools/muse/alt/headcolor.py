"""A5: recolour the v30 hair and headpiece of a hybrid GLB from the turnaround, keeping v30's geometry, rig and face.

Usage: python headcolor.py turnaround.png hybrid.glb out.glb [--views front,side,back] [--parts hair,headpiece]
       [--power 4] [--hair-max-a 14 --hair-max-b 10] [--dx -0.0028 --dz -0.044]

The v30 head was coloured by hand (and its roses and collar came from other references), so its colour error stays
near 18 dE while the A1 head, projected from the turnaround, is near 8. Here the hair and headpiece vertices take
colours from the turnaround with the same visibility / background rules as the body (refviews.gather), plus a part
filter: hair only accepts dark pixels, the headpiece rejects skin-like pixels, so a strand that sits where the
reference shows the face does not turn pink. Rejected or unseen vertices are filled along the mesh; a piece with no
accepted vertex keeps its v30 colour. Textured primitives (strand density map) get COLOR_0 = reference / texture,
so colour x texture matches the reference at the vertices and the strand pattern survives.
--views lets a leave-one-out test colour from some views and score on another; front,side,back,mside with --mirror
(A23) adds the side view flipped for the character's right side, as reproject.py and bake.py (A22).
"""
import argparse
import io
import json
import struct

import numpy as np
import scipy.sparse as sp
import trimesh
from PIL import Image
from skimage.color import rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--views', default='front,side,back')
ap.add_argument('--parts', default='hair,headpiece')
ap.add_argument('--power', type=float, default=4, help='view weight facing**power (refviews.gather)')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--hair-max-l', type=float, default=45, help='hair accepts pixels with CIELAB L* below this')
ap.add_argument('--hair-max-a', type=float, default=None, help='hair also rejects redder pixels (bonnet, bow; A30)')
ap.add_argument('--hair-max-b', type=float, default=None, help='hair also rejects yellower pixels (skin in shade; A30)')
ap.add_argument('--mirror', default=None, help='mirrormask.py mask of the side pixels mside skips (A23)')
args = ap.parse_args()
PARTS = {'hair': {'Rounded scalp hair.001', 'Forelock 00', 'Tail 00'},
         'headpiece': {'Contoured velvet headpiece.001'}}
targets = set().union(*(PARTS[p] for p in args.parts.split(',')))
use = args.views.split(',')

raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    x = np.frombuffer(bytes(buf), dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0))
    x = x.reshape(a['count'], nc).astype(np.float64)
    if a.get('normalized'):
        x /= {5121: 255, 5123: 65535}[a['componentType']]
    return x


def image(i):
    bv = d['bufferViews'][d['images'][i]['bufferView']]
    im = Image.open(io.BytesIO(bytes(buf[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']]))).convert('RGB')
    return np.asarray(im).astype(np.float64) / 255


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# every mesh in the scene is an occluder (skinned meshes are in bind pose; the rig root carries dx/dz)
off = np.array([args.dx, 0, args.dz])
skinned = {n['mesh'] for n in d['nodes'] if 'mesh' in n and 'skin' in n}
occ, prims, body_pts = [], [], None
for mi, me in enumerate(d['meshes']):
    for p in me['primitives']:
        P = read(p['attributes']['POSITION']) + (off if mi in skinned else 0)
        F = read(p['indices']).reshape(-1, 3).astype(np.int64)
        occ.append(trimesh.Trimesh(P, F, process=False))
        if me['name'] == 'A1 projected body' and body_pts is None:
            body_pts = P
        if me['name'] in targets:
            prims.append((me['name'], p, P, F))
ref, views = refviews.load(args.ref, mirror=(args.mirror or True) if 'mside' in use else None)
views = {k: views[k] for k in use}

report = {}
for name, p, P, F in prims:
    m = trimesh.Trimesh(P, F, process=False)
    N = m.vertex_normals
    csum = np.zeros((len(P), 3))
    wsum = np.zeros(len(P))
    for k in use:  # one view at a time so the part filter can judge each sample
        c1, w1 = refviews.gather(ref, {k: views[k]}, P, N, occ, body_pts, args.power)
        c = c1 / np.maximum(w1, 1e-9)[:, None]
        lab = rgb2lab(np.clip(c, 0, 1)[None])[0]
        L, a = lab[:, 0], lab[:, 1]
        if name in PARTS['hair']:
            ok = L < args.hair_max_l
            if args.hair_max_a is not None:
                ok &= a < args.hair_max_a
            if args.hair_max_b is not None:
                ok &= lab[:, 2] < args.hair_max_b
        else:  # headpiece: red and black cloth, never skin (light and only mildly red)
            ok = (L < 60) | (a > 25)
        w1 = w1 * ok
        csum += c * w1[:, None]
        wsum += w1
    known = wsum > 1e-4
    col = np.where(known[:, None], csum / np.maximum(wsum, 1e-9)[:, None], 0)
    e = m.edges_unique
    A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])),
                      shape=(len(P),) * 2).tocsr()
    kf = known.astype(float)
    acc = col * kf[:, None]
    for _ in range(400):
        an, kn = A @ acc, A @ kf
        fill = (kf == 0) & (kn > 0)
        if not fill.any():
            break
        acc[fill] = an[fill] / kn[fill, None]
        kf[fill] = 1
    old = read(p['attributes']['COLOR_0'])
    new_lin = lin(np.clip(acc, 0, 1))
    mat = d['materials'][p['material']]
    ti = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if ti is not None and 'TEXCOORD_0' in p['attributes']:
        tex = lin(image(d['textures'][ti['index']]['source']))
        uv = read(p['attributes']['TEXCOORD_0'])
        h, w = tex.shape[:2]
        tv = tex[np.clip((uv[:, 1] % 1) * h, 0, h - 1).astype(int), np.clip((uv[:, 0] % 1) * w, 0, w - 1).astype(int)]
        new_lin = new_lin / np.maximum(tv, 0.05)
    new_lin = np.clip(new_lin, 0, 1)
    keep = kf == 0  # pieces nothing reached keep the v30 colour
    out = old.copy()
    out[~keep, :3] = new_lin[~keep]
    arr = out.astype('<f4')
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=34962))
    buf.extend(arr.tobytes())
    d['accessors'].append(dict(bufferView=len(d['bufferViews']) - 1, componentType=5126, count=len(arr),
                               type=f'VEC{arr.shape[1]}'))
    p['attributes']['COLOR_0'] = len(d['accessors']) - 1
    report.setdefault(name, []).append(dict(vertices=len(P), direct=round(float(known.mean()), 3),
                                            kept_v30=round(float(keep.mean()), 3)))
print(json.dumps(report))

# drop the replaced colour accessors and rewrite the buffer compactly
used_acc = sorted({v for me in d['meshes'] for p in me['primitives'] for v in
                   list(p['attributes'].values()) + [p['indices']] + [x for t in p.get('targets', []) for x in t.values()]}
                  | {s['inverseBindMatrices'] for s in d.get('skins', []) if 'inverseBindMatrices' in s}
                  | {x for an in d.get('animations', []) for s in an['samplers'] for x in (s['input'], s['output'])})
am = {o: n for n, o in enumerate(used_acc)}
d['accessors'] = [d['accessors'][i] for i in used_acc]
for me in d['meshes']:
    for p in me['primitives']:
        p['attributes'] = {k: am[v] for k, v in p['attributes'].items()}
        p['indices'] = am[p['indices']]
        if 'targets' in p:
            p['targets'] = [{k: am[v] for k, v in t.items()} for t in p['targets']]
for s in d.get('skins', []):
    if 'inverseBindMatrices' in s:
        s['inverseBindMatrices'] = am[s['inverseBindMatrices']]
for an in d.get('animations', []):
    for s in an['samplers']:
        s['input'], s['output'] = am[s['input']], am[s['output']]
used_bv = sorted({a['bufferView'] for a in d['accessors']} | {im['bufferView'] for im in d.get('images', [])})
out = bytearray()
bm = {}
for i in used_bv:
    v = d['bufferViews'][i]
    out.extend(bytes(-len(out) % 4))
    chunk = buf[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    v['byteOffset'] = len(out)
    out.extend(chunk)
    bm[i] = len(bm)
d['bufferViews'] = [d['bufferViews'][i] for i in used_bv]
for a in d['accessors']:
    a['bufferView'] = bm[a['bufferView']]
for im in d.get('images', []):
    im['bufferView'] = bm[im['bufferView']]
out.extend(bytes(-len(out) % 4))
d['buffers'] = [dict(byteLength=len(out))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(args.out)
