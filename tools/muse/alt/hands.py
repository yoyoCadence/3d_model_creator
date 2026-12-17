"""A18: replace the generated hands of a hybrid GLB with the modelled v30 hands.

Usage: python hands.py hybrid.glb v30.glb out.glb [--cut 0.005] [--rule all] [--weight 0.5] [--pale 0.4] [--pale-t -0.03]
       [--crumbs 200] [--report r.json]

The image-to-3D body has no separate fingers: each hand is a paddle or a fan of fingers fused into the skirt, and the
projected texture puts skirt colour on the fingers and skin colour on the skirt next to them. The v30 hands (meshes
'Tapered palm' and 'Tapered palm.001': palm, five fingers, nails) are skinned to the same skeleton the hybrid uses
(hybrid.py keeps the v30 joints where they are), so they drop in unchanged. Here:
- in 'A1 projected body', a face goes when all (--rule any: any) of its vertices have hand.L/R weight > --weight and
  lie past the wrist, more than --cut along the forearm -> hand joint axis from the hand joint (the projected sleeve
  cuff ends there);
- inside the cuff (from --pale-t along the axis, hand + forearm weight > --weight) the generated wrist is still
  there and pokes out of the cuff as pale slivers next to the v30 wrist: faces there whose baked colour is skin-like
  (luminance > --pale, red above blue) go too (--pale 0 keeps them). Cutting further up the arm instead (--cut -0.01
  with --rule any) also takes the cuff and leaves the v30 wrist bare;
- pieces of the body left with fewer than --crumbs faces that mostly lie past the wrist and lean on a hand bone
  (finger tips cut off from the rest) go too;
- the two v30 hand meshes are copied with their materials (unlit vertex colour: skin and nails), joint indices
  remapped by joint name to the hybrid's skin, as nodes 'Hand L' and 'Hand R'.
Nothing else in the file changes.
"""
import argparse
import io
import json
import struct

import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components

ap = argparse.ArgumentParser()
ap.add_argument('glb')
ap.add_argument('v30')
ap.add_argument('out')
ap.add_argument('--cut', type=float, default=0.005, help='past the hand joint along the forearm->hand axis (model units)')
ap.add_argument('--weight', type=float, default=0.5, help='hand.L/R skin weight above which a body vertex is hand')
ap.add_argument('--crumbs', type=int, default=200, help='drop hand-weighted body pieces smaller than this (faces)')
ap.add_argument('--rule', choices=('all', 'any'), default='all',
                help='drop a face when all (or any) of its vertices are hand vertices past the cut')
ap.add_argument('--pale', type=float, default=0.4,
                help='also drop wrist faces (inside the cuff, from --pale-t along the axis) whose baked colour is '
                     'skin-like with luminance above this (0 = off)')
ap.add_argument('--pale-t', type=float, default=-0.03)
ap.add_argument('--body', default='A1 projected body')
ap.add_argument('--meshes', default='Tapered palm,Tapered palm.001', help='v30 hand meshes (left, right)')
ap.add_argument('--report')
args = ap.parse_args()


def load(path):
    raw = open(path, 'rb').read()
    jl = struct.unpack('<I', raw[12:16])[0]
    d = json.loads(raw[20:20 + jl])
    bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
    return d, bytearray(raw[28 + jl:28 + jl + bl])


d, buf = load(args.glb)
dv, bufv = load(args.v30)


def reader(d, buf):
    def read(i, raw=False):
        a = d['accessors'][i]
        bv = d['bufferViews'][a['bufferView']]
        dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
        nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        isz = np.dtype(dt).itemsize
        stride = bv.get('byteStride', 0) or isz * nc
        x = np.lib.stride_tricks.as_strided(np.frombuffer(bytes(buf), dt, offset=off), (a['count'], nc), (stride, isz))
        x = np.array(x)
        if raw:
            return x
        x = x.astype(np.float64)
        if a.get('normalized'):
            x /= {5121: 255, 5123: 65535}[a['componentType']]
        return x
    return read


read, readv = reader(d, buf), reader(dv, bufv)


def add(arr, target, kind=None, normalized=False):
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=target))
    buf.extend(arr.tobytes())
    ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('<u2'): 5123, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if normalized:
        acc['normalized'] = True
    if kind == 'POSITION':
        acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


# joints in the bind pose (world = inverse of the inverse bind matrix)
skin = d['skins'][0]
ibm = read(skin['inverseBindMatrices']).reshape(-1, 4, 4)
jname = [d['nodes'][j]['name'] for j in skin['joints']]
jpos = {n: np.linalg.inv(m.T)[:3, 3] for n, m in zip(jname, ibm)}

# 1. cut the generated hands off the body
bme = [m for m in d['meshes'] if m['name'] == args.body][0]
prim = bme['primitives'][0]
P = read(prim['attributes']['POSITION'])
J = read(prim['attributes']['JOINTS_0']).astype(int)
W = read(prim['attributes']['WEIGHTS_0'])
F = read(prim['indices']).astype(np.int64).reshape(-1, 3)
names = np.array(jname)
drop = np.zeros(len(F), bool)


def face_colour():
    """Baked base colour per face (mean of the texels at the corners pulled halfway to the centroid):
    luminance and red minus blue."""
    from PIL import Image
    tex = d['textures'][d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]
    bv = d['bufferViews'][d['images'][tex['source']]['bufferView']]
    im = np.asarray(Image.open(io.BytesIO(bytes(buf[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])))
                    .convert('RGB')).astype(np.float64) / 255
    uv = read(prim['attributes']['TEXCOORD_0'])[F]
    uv = 0.5 * uv + 0.5 * uv.mean(1, keepdims=True)
    x = np.clip((uv[..., 0] * im.shape[1]).astype(int), 0, im.shape[1] - 1)
    y = np.clip((uv[..., 1] * im.shape[0]).astype(int), 0, im.shape[0] - 1)
    c = im[y, x].mean(1)
    return c @ [0.299, 0.587, 0.114], c[:, 0] - c[:, 2]


lum, rb = face_colour() if args.pale else (None, None)

handw = np.zeros(len(P))
beyond = np.zeros(len(P), bool)
rep = {}
for side in 'LR':
    h, f = jpos['hand.' + side], jpos['forearm.' + side]
    axis = (h - f) / np.linalg.norm(h - f)
    w = sum(W[:, k] * (names[J[:, k]] == 'hand.' + side) for k in range(4))
    handw += w
    beyond |= ((P - h) @ axis > args.cut) & (w > 0)
    past = ((P - h) @ axis > args.cut) & (w > args.weight)
    cut = past[F].all(1) if args.rule == 'all' else past[F].any(1)
    drop |= cut
    rep[side] = dict(cut_faces=int(cut.sum()))
    if args.pale:
        wf = sum(W[:, k] * (names[J[:, k]] == 'forearm.' + side) for k in range(4))
        zone = ((w + wf)[F].mean(1) > args.weight) & (((P - h) @ axis)[F].mean(1) > args.pale_t)
        pale = zone & (lum > args.pale) & (rb > 0.03) & ~cut
        drop |= pale
        rep[side]['pale_faces'] = int(pale.sum())
# crumbs: small pieces left past the wrist that lean on a hand bone (the sleeve cuffs are small pieces too, but end
# at the wrist)
keep = ~drop
Fk = F[keep]
n = len(P)
adj = sp.coo_matrix((np.ones(len(Fk) * 3), (np.r_[Fk[:, 0], Fk[:, 1], Fk[:, 2]], np.r_[Fk[:, 1], Fk[:, 2], Fk[:, 0]])),
                    shape=(n, n))
_, lab = connected_components(adj, directed=False)
flab = lab[Fk[:, 0]]
size = np.bincount(flab, minlength=lab.max() + 1)
hw = np.bincount(flab, weights=handw[Fk].mean(1), minlength=lab.max() + 1) / np.maximum(size, 1)
past_share = np.bincount(flab, weights=beyond[Fk].all(1), minlength=lab.max() + 1) / np.maximum(size, 1)
crumb = (size[flab] < args.crumbs) & (hw[flab] > args.weight) & (past_share[flab] > 0.5)
idx = np.nonzero(keep)[0]
drop[idx[crumb]] = True
rep['crumb_faces'] = int(crumb.sum())
rep['body_faces'] = [int(len(F)), int((~drop).sum())]
prim['indices'] = add(F[~drop].ravel().astype('<u4'), 34963)
print('body faces %d -> %d (hands %d + %d, pale %d + %d, crumbs %d)' % (
    len(F), (~drop).sum(), rep['L']['cut_faces'], rep['R']['cut_faces'], rep['L'].get('pale_faces', 0),
    rep['R'].get('pale_faces', 0), rep['crumb_faces']))

# 2. copy the v30 hands
vskin = dv['skins'][0]
vname = [dv['nodes'][j]['name'] for j in vskin['joints']]
jmap = np.array([jname.index(nm) for nm in vname])
matmap = {}
scene = d['scenes'][d.get('scene', 0)]['nodes']
for mname, node in zip(args.meshes.split(','), ('Hand L', 'Hand R')):
    vm = [m for m in dv['meshes'] if m['name'] == mname][0]
    prims = []
    for p in vm['primitives']:
        q = dict(mode=p.get('mode', 4), attributes={})
        for k, a in p['attributes'].items():
            x = readv(a, raw=True)
            if k == 'JOINTS_0':
                x = jmap[x.astype(int)].astype('<u2')
                q['attributes'][k] = add(np.ascontiguousarray(x), 34962)
            elif dv['accessors'][a]['componentType'] != 5126:  # normalized integers (colours, weights): as stored
                q['attributes'][k] = add(np.ascontiguousarray(x), 34962, normalized=dv['accessors'][a].get('normalized', False))
            else:
                q['attributes'][k] = add(np.ascontiguousarray(x.astype('<f4')), 34962, k)
        q['indices'] = add(readv(p['indices'], raw=True).ravel().astype('<u4'), 34963)
        if p['material'] not in matmap:
            d['materials'].append(json.loads(json.dumps(dv['materials'][p['material']])))
            matmap[p['material']] = len(d['materials']) - 1
        q['material'] = matmap[p['material']]
        prims.append(q)
    d['meshes'].append(dict(name=mname, primitives=prims))
    d['nodes'].append(dict(name=node, mesh=len(d['meshes']) - 1, skin=0))
    scene.append(len(d['nodes']) - 1)
    rep[node] = dict(mesh=mname, vertices=int(sum(dv['accessors'][p['attributes']['POSITION']]['count'] for p in vm['primitives'])))
if 'KHR_materials_unlit' not in d.setdefault('extensionsUsed', []):
    d['extensionsUsed'].append('KHR_materials_unlit')

# 3. drop unused accessors and buffer views, write
used_acc = sorted({v for me in d['meshes'] for p in me['primitives'] for v in
                   list(p['attributes'].values()) + [p['indices']] + [x for t in p.get('targets', []) for x in t.values()]}
                  | {s['inverseBindMatrices'] for s in d.get('skins', []) if 'inverseBindMatrices' in s}
                  | {x for an in d.get('animations', []) for s in an['samplers'] for x in (s['input'], s['output'])})
am = {o: i for i, o in enumerate(used_acc)}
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
bmap = {}
for i in used_bv:
    v = d['bufferViews'][i]
    out.extend(bytes(-len(out) % 4))
    chunk = buf[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    v['byteOffset'] = len(out)
    out.extend(chunk)
    bmap[i] = len(bmap)
d['bufferViews'] = [d['bufferViews'][i] for i in used_bv]
for a in d['accessors']:
    a['bufferView'] = bmap[a['bufferView']]
for im in d.get('images', []):
    im['bufferView'] = bmap[im['bufferView']]
out.extend(bytes(-len(out) % 4))
d['buffers'] = [dict(byteLength=len(out))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(out), 0x004E4942) + bytes(out))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
print(args.out)
