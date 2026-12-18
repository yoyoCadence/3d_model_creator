"""A9: replace the flat choker band of a hybrid GLB with a lofted neck coloured from the turnaround.

Usage: python neck.py turnaround.png hybrid.glb out.glb [--top 0.845] [--clip 0.835] [--rings 40] [--seg 192]
       [--outset 0.0015] [--flare 4] [--views front,side,back] [--power 4] [--dx -0.0028] [--dz -0.044]
       [--views front,side,back,mside --mirror M]

hybrid.py closes the gap between the v30 neck and the A1 shoulders with a ring of one flat colour, sized on the
v30 neck where it already flares into the shoulders. In the scorer frame the ring is 33-48 px wide where the
reference choker is 25-30 px (about the width of the v30 neck column), and it is one dark colour where the reference
has a lace choker, a tied red bow and pale skin around it. The ring is also narrower than the open top of the A1
body (its neck stub was fused with the side locks and cut away), which it does not close. Here:
- the v30 neck (mesh geometry_0) is clipped at --clip, above its flare;
- a loft runs from a ring just outside (--outset) the v30 neck column at --top down to the open top edge of the
  A1 body, following that edge's outline and height around the neck axis. It stays a column down to the choker
  and flares into the shoulder only near the bottom (radius blend (1 - t)^--flare, t = 0 at the body edge);
  --rings x --seg vertices are about one reference pixel apart;
- every loft vertex takes its colour from the turnaround with the visibility and background rules of the body
  (refviews.gather; the whole scene, loft included, occludes). The bottom ring takes the body texture colour at
  the edge, so the seam matches. Vertices no view sees (the upward-facing shoulder slope) are filled over the loft
  from both: filling from the choker alone turns the slope into a dark collar;
- skin weights are copied from the nearest vertex of the v30 neck, the old band or the top of the body.
The rest of the file is unchanged.
"""
import argparse
import io
import json
import struct

import numpy as np
import scipy.sparse as sp
import trimesh
from PIL import Image
from scipy.spatial import cKDTree

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--top', type=float, default=0.845)
ap.add_argument('--clip', type=float, default=0.835)
ap.add_argument('--rings', type=int, default=40)
ap.add_argument('--seg', type=int, default=192)
ap.add_argument('--outset', type=float, default=0.0015)
ap.add_argument('--flare', type=float, default=4)
ap.add_argument('--views', default='front,side,back')
ap.add_argument('--power', type=float, default=4, help='view weight facing**power (refviews.gather)')
ap.add_argument('--mirror', default=None, help='mirrormask.py mask of the side pixels mside skips (A23)')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
args = ap.parse_args()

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


def add(arr, target, kind=None):
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=target))
    buf.extend(arr.tobytes())
    ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if kind == 'POSITION':
        acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


off = np.array([args.dx, 0, args.dz])
skinned = {n['mesh'] for n in d['nodes'] if 'mesh' in n and 'skin' in n}
occ, band, neck, body = [], None, None, None
for mi, me in enumerate(d['meshes']):
    for p in me['primitives']:
        P = read(p['attributes']['POSITION']) + (off if mi in skinned else 0)
        F = read(p['indices']).reshape(-1, 3).astype(np.int64)
        mat = d['materials'][p['material']]['name'] if 'material' in p else ''
        if mat == 'Choker band':
            band = (p, P)
            continue
        if me['name'] == 'geometry_0':
            neck = (p, P, F)
            F = F[P[F, 1].min(1) > args.clip]
        elif me['name'] == 'A1 projected body' and body is None:
            body = (p, P, F)
        occ.append(trimesh.Trimesh(P, F, process=False))
assert band and neck and body, 'needs a hybrid.py GLB with the choker band, the v30 neck and the A1 body'

# --- loft outline: v30 neck column at the top, open top edge of the A1 body at the bottom ---
NP = neck[1]
col = NP[(np.abs(NP[:, 1] - args.top) < 0.004) & (np.abs(NP[:, 0] - off[0]) < 0.04)]
cx, cz = (col[:, 0].max() + col[:, 0].min()) / 2, (col[:, 2].max() + col[:, 2].min()) / 2
th = np.linspace(0, 2 * np.pi, args.seg, endpoint=False)


def profile(pts, bins=96):
    """Radius (and height) of pts around the neck axis, per angle th: outermost point per angular bin, interpolated."""
    a = np.arctan2(pts[:, 0] - cx, pts[:, 2] - cz) % (2 * np.pi)
    r = np.hypot(pts[:, 0] - cx, pts[:, 2] - cz)
    b = (a / (2 * np.pi) * bins).astype(int) % bins
    ang, rad, hgt = [], [], []
    for k in range(bins):
        s = b == k
        if s.any():
            j = np.where(s)[0][np.argmax(r[s])]
            ang.append(a[j]), rad.append(r[j]), hgt.append(pts[j, 1])
    ang, rad, hgt = map(np.array, (ang, rad, hgt))
    o = np.argsort(ang)
    return (np.interp(th, ang[o], rad[o], period=2 * np.pi), np.interp(th, ang[o], hgt[o], period=2 * np.pi),
            len(ang))


r_top, _, n_top = profile(col)
r_top = r_top + args.outset
bm = trimesh.Trimesh(body[1], body[2], process=False)
bm.merge_vertices()  # weld UV seams so only the real open edges are boundaries
eu, cnt = np.unique(np.sort(bm.edges, axis=1), axis=0, return_counts=True)
bv = bm.vertices[np.unique(eu[cnt == 1])]
bv = bv[(bv[:, 1] > args.top - 0.06) & (np.hypot(bv[:, 0] - cx, bv[:, 2] - cz) < 0.1)]
r_bot, y_bot, n_bot = profile(bv)
t = np.linspace(0, 1, args.rings)[:, None]  # 0 = bottom (body edge), 1 = top (neck column)
s = (1 - t) ** args.flare  # a column first, then the shoulder slope near the body edge
R = r_top[None] + (r_bot - r_top)[None] * s
Y = y_bot[None] + (args.top - y_bot)[None] * t
LP = np.stack([cx + R * np.sin(th)[None], Y, cz + R * np.cos(th)[None]], -1).reshape(-1, 3)
n = args.seg
q = np.array([(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i)
              for r in range(args.rings - 1) for i in range(n)])
LF = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
loft = trimesh.Trimesh(LP, LF, process=False)
radial = np.c_[LP[:, 0] - cx, np.zeros(len(LP)), LP[:, 2] - cz]
if (np.einsum('ij,ij->i', loft.vertex_normals, radial) < 0).mean() > 0.5:
    LF = LF[:, ::-1]
    loft = trimesh.Trimesh(LP, LF, process=False)
LN = loft.vertex_normals
print('loft: top ring %.4f-%.4f (%d neck bins), bottom %.4f-%.4f at y %.3f-%.3f (%d edge bins), %d vertices'
      % (r_top.min(), r_top.max(), n_top, r_bot.min(), r_bot.max(), y_bot.min(), y_bot.max(), n_bot, len(LP)))

# --- colours from the turnaround ---
ref, views = refviews.load(args.ref, mirror=(args.mirror or True) if 'mside' in args.views.split(',') else None)
views = {k: views[k] for k in args.views.split(',')}
seen = {}
csum, wsum = refviews.gather(ref, views, LP, LN, occ + [loft], body[1], args.power, report=seen)
known = wsum > 1e-4
colr = np.where(known[:, None], csum / np.maximum(wsum, 1e-9)[:, None], 0)
direct = known.mean()
# bottom ring: body texture colour at the nearest body vertex (sRGB, like the reference)
bp = body[0]
tex_i = d['materials'][bp['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
iv = d['bufferViews'][d['images'][d['textures'][tex_i]['source']]['bufferView']]
tex = np.asarray(Image.open(io.BytesIO(bytes(buf[iv['byteOffset']:iv['byteOffset'] + iv['byteLength']]))).convert('RGB'))
ring = slice(0, args.seg)  # ring 0 is the bottom (t = 0)
uv = read(bp['attributes']['TEXCOORD_0'])[cKDTree(body[1]).query(LP[ring])[1]]
th_, tw_ = tex.shape[:2]
colr[ring] = tex[np.clip((uv[:, 1] % 1) * th_, 0, th_ - 1).astype(int),
                 np.clip((uv[:, 0] % 1) * tw_, 0, tw_ - 1).astype(int)] / 255
known[ring] = True
e = loft.edges_unique
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(LP),) * 2).tocsr()
kf = known.astype(float)
acc = colr * kf[:, None]
for _ in range(2000):
    an, kn = A @ acc, A @ kf
    fill = (kf == 0) & (kn > 0)
    if not fill.any():
        break
    acc[fill] = an[fill] / kn[fill, None]
    kf[fill] = 1
lin = np.where(acc <= 0.04045, acc / 12.92, ((acc + 0.055) / 1.055) ** 2.4)
print('coloured directly %.3f, per view %s' % (direct, json.dumps(seen)))

# --- skin weights from the nearest v30 neck / old band / body-top vertex (bind space) ---
src_p, src_j, src_w = [], [], []
for p, P in ((neck[0], neck[1]), (band[0], band[1]), (body[0], body[1])):
    sel = P[:, 1] > args.top - 0.08
    src_p.append(P[sel])
    src_j.append(read(p['attributes']['JOINTS_0'])[sel])
    src_w.append(read(p['attributes']['WEIGHTS_0'])[sel])
nn = cKDTree(np.vstack(src_p)).query(LP)[1]
J = np.vstack(src_j)[nn].astype('u1')
Wt = np.vstack(src_w)[nn]
Wt = (Wt / Wt.sum(1, keepdims=True)).astype('<f4')

# --- write: loft replaces the band primitive, v30 neck clipped ---
p = band[0]
p['attributes'] = dict(POSITION=add((LP - off).astype('<f4'), 34962, 'POSITION'), NORMAL=add(LN.astype('<f4'), 34962),
                       COLOR_0=add(np.c_[np.clip(lin, 0, 1), np.ones(len(LP))].astype('<f4'), 34962),
                       JOINTS_0=add(J, 34962), WEIGHTS_0=add(Wt, 34962))
p['indices'] = add(LF.astype('<u4').ravel(), 34963)
d['materials'][p['material']]['name'] = 'Projected neck'
NF = neck[2]
kept = NF[NP[NF, 1].min(1) > args.clip]
neck[0]['indices'] = add(kept.astype('<u4').ravel(), 34963)
print('v30 neck faces', len(NF), '->', len(kept))

# drop unused accessors / buffer views and rewrite the buffer compactly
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
print(args.out)
