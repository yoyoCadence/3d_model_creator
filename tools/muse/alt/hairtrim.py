"""A30: cut out of the A1 hair what is a separate mesh by now: hair in front of the bonnet, fused ribbon tails, scraps.

Usage: python hairtrim.py turnaround.png in.glb out.glb --ribbons mask.png [--margin 1] [--push-to 98 --squash 0.1] [--sigma 3]
       [--ribbon-tol 2] [--ribbon-from 98] [--bow bow.json] [--neck 0.065,0.843] [--parts front,ribbons,neck] [--min-faces 70]
       [--report r.json]
  in.glb     a hybrid GLB before locks.py adds the face locks; only the mesh 'A1 hair' changes
  --ribbons  the pixels of the ribbon tails (redmask.py, rows 98-165)

The A1 hair is one generated shell. Beside the face it fuses the side hair, the bonnet frill and the bow's ribbon tails
into one lump, which close-ups show as torn red and black patches; the v30 bangs and the A28 locks and ribbons already
draw all of these except the bonnet and the bow. The cuts:
- front: in the side view the bonnet frill, the bow and its tails are one connected red region. Per row, everything of
  the A1 hair further forward than the front edge of that region (minus --margin px, smoothed by --sigma rows) goes:
  above row --push-to it is pushed back to that edge (its depth in front is scaled by --squash), so the front view,
  which does not see depth, keeps its frill and hair and shows no gaps; below it is cut away;
  hair that the front view shows outside the bonnet and bow (with --bow: the twin-tail roots) is split off along that
  outline and pushed behind the bow instead; below the tails the last edge holds, and above the row where the frill reaches furthest forward nothing is cut (that
  is the bonnet itself).  Both sides of the head use the drawn left side (as A22);
- ribbons: hair that projects, in the front or back view, outside the figure without the ribbon tails by more than
  --ribbon-tol px at the rows of the tails (carve.py kept it: the tails were part of the figure); from row
  --ribbon-from, the lower edge of the bow, which stays, and only as far back as the tails reach in the side view
  (the twin-tail roots are right behind them);
- bow (only with --bow bow.json, the outlines bow.py lofts; done first): the generated bow, which bow.py replaces: hair
  further out than --bow-x that projects into the 'cut' outline in the side view, or into the loops (grown by
  --bow-grow px) in the front view;
- neck: |x| < X below height Y (torn pieces of the lace collar; neck.py draws the collar).
The cuts split the triangles along the boundary (linear in the signed distance; UVs, normals and weights are
interpolated, joints taken from the nearer end), so the edge is smooth. Pieces under --min-faces faces left over are
dropped. It runs after springs.py: cutting the hair before it moves the measured tail roots, and the cached strand
layout (A20) no longer fits them.
"""
import argparse
import json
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
ap.add_argument('--ribbons', required=True)
ap.add_argument('--margin', type=float, default=1)
ap.add_argument('--push-to', type=int, default=98, help='0: cut only')
ap.add_argument('--squash', type=float, default=0.1)
ap.add_argument('--sigma', type=float, default=3)
ap.add_argument('--ribbon-tol', type=float, default=2)
ap.add_argument('--ribbon-from', type=int, default=98)
ap.add_argument('--bow', default=None)
ap.add_argument('--bow-grow', type=float, default=2)
ap.add_argument('--bow-x', type=float, default=0.055)
ap.add_argument('--neck', default='0.065,0.843')
ap.add_argument('--parts', default='front,ribbons,neck')
ap.add_argument('--min-faces', type=int, default=70)
ap.add_argument('--dx', type=float, default=-0.0028, help='rig offset of the skinned meshes (hybrid.py)')
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report', default=None)
args = ap.parse_args()
parts = args.parts.split(',')

ref, views = refviews.load(args.ref)
raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = bytearray(raw[28 + jl:28 + jl + struct.unpack('<I', raw[20 + jl:24 + jl])[0]])
DT = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt, nc = np.dtype(DT[a['componentType']]), {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    st = bv.get('byteStride', 0) or dt.itemsize * nc
    return np.array(np.lib.stride_tricks.as_strided(np.frombuffer(bytes(buf), dt, offset=bv.get('byteOffset', 0) + a.get(
        'byteOffset', 0)), (a['count'], nc), (st, dt.itemsize)))


def add(arr, like, target):
    """append arr with the component type of accessor `like`"""
    a = {k: v for k, v in d['accessors'][like].items() if k not in ('byteOffset', 'min', 'max', 'sparse')}
    arr = arr.astype(DT[a['componentType']])
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=target))
    buf.extend(arr.tobytes())
    a.update(bufferView=len(d['bufferViews']) - 1, count=len(arr))
    if 'min' in d['accessors'][like]:
        a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    d['accessors'].append(a)
    return len(d['accessors']) - 1


off = np.array([args.dx, 0, args.dz])
mesh = {me['name']: me['primitives'] for me in d['meshes']}
fit = read(mesh['A1 projected body'][0]['attributes']['POSITION']) + off
prims = mesh['A1 hair']
assert len(prims) == 1 and 'targets' not in prims[0]
prim = prims[0]
assert set(prim['attributes']) <= {'POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0', 'COLOR_0'}, prim['attributes']
FLOAT = [k for k in prim['attributes'] if k not in ('POSITION', 'JOINTS_0', 'WEIGHTS_0')]
at = {k: read(i) for k, i in prim['attributes'].items()}
V = at['POSITION'].astype(float) + off
F = read(prim['indices']).astype(int).reshape(-1, 3)
# weights as a dense vertex x joint table, so that the cut can interpolate them
nj = len(d['skins'][0]['joints'])
Wd = np.zeros((len(V), nj))
np.add.at(Wd, (np.arange(len(V))[:, None], at['JOINTS_0'].astype(int)), at['WEIGHTS_0'].astype(float))
C = np.hstack([Wd] + [at[k].astype(float) for k in FLOAT])


def clip(V, F, C, f):
    """keep f > 0; triangles that cross f = 0 are split there"""
    pos = f > 0
    n = pos[F].sum(1)
    keep = [F[n == 3]]
    nv, base, cache = [], len(V), {}

    def cut(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in cache:
            t = f[k[0]] / (f[k[0]] - f[k[1]])
            cache[k] = base + len(nv)
            nv.append(np.r_[V[k[0]] * (1 - t) + V[k[1]] * t, C[k[0]] * (1 - t) + C[k[1]] * t])
        return cache[k]

    new = []
    for tri in F[(n == 1) | (n == 2)]:
        p = pos[tri]
        i = int(np.argmax(p)) if p.sum() == 1 else int(np.argmin(p))  # the odd one out
        a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
        ab, ac = cut(a, b), cut(a, c)
        new += [(a, ab, ac)] if p.sum() == 1 else [(ab, b, c), (ab, c, ac)]
    if nv:
        nv = np.array(nv)
        V, C = np.vstack([V, nv[:, :3]]), np.vstack([C, nv[:, 3:]])
        keep.append(np.array(new))
    return V, np.vstack(keep), C


def px_of(k, V):
    return refviews.to_px(views, k, V, refviews.feet_x(views, k, fit))[:2]


def main_red(k, rows):
    """largest connected red region of view k above row `rows`: bonnet and bow (not the red eye)"""
    x0, x1 = refviews.SEG[k]
    seg = np.zeros_like(red)
    seg[:rows, x0:x1] = red[:rows, x0:x1]
    comp, _ = ndi.label(ndi.binary_opening(seg) if k == 'front' else seg, np.ones((3, 3)))
    size = np.bincount(comp.ravel())
    size[0] = 0
    return comp == size.argmax()


def push_back(V, f):
    """move the vertices with f < 0 (px in front of their target in the side view) back to the target"""
    V = V.copy()
    V[:, 2] += np.minimum(f, 0) * (1 - args.squash) / s  # image right in the side view = -z
    return V


rep = dict(faces_in=len(F))
s = views['side']['bot'] - views['side']['top']
lab = rgb2lab(np.clip(ref, 0, 1))
red = (lab[..., 1] >= 18) & (lab[..., 0] < 62)
bow = json.load(open(args.bow)) if args.bow else None
big = main_red('side', 200)  # head rows: the sleeves and skirt are red too
rows = np.where(big.any(1))[0]
edge = ndi.gaussian_filter1d(big[rows].argmax(1).astype(float), args.sigma, mode='nearest') - args.margin
brim = rows[int(edge.argmin())]
OUT = None
if 'front' in parts and bow:  # the twin-tail roots: a part of their own, behind the bow
    fr = main_red('front', args.ribbon_from)
    y = np.where(fr.any(1))[0]
    lo, hi = fr[y].argmax(1), fr.shape[1] - 1 - fr[y][:, ::-1].argmax(1)
    (px, py), (qx, _) = px_of('side', V), px_of('front', V)
    f = np.maximum(np.interp(py, y, lo) - qx, qx - np.interp(py, y, hi)) - args.margin
    f = np.minimum(f, np.maximum(py - bow['knot']['side'][1], np.interp(py, rows, edge) - px))
    f = np.minimum(f, np.minimum(args.push_to - py, py - brim))
    OUT = clip(V, F, C, f)
    V, F, C = clip(V, F, C, -f)
    OUT = (push_back(OUT[0], px_of('side', OUT[0])[0] - max(p[0] for p in bow['cut'])),) + OUT[1:]
    rep['tail roots'] = dict(faces=len(OUT[1]))
if bow:
    def outside(k, polygons):
        """px outside (positive) the polygons drawn in view k, for the current vertices"""
        im = Image.new('L', (ref.shape[1], ref.shape[0]))
        for p in polygons:
            ImageDraw.Draw(im).polygon([tuple(q) for q in p], fill=255)
        m = np.asarray(im) > 0
        return refviews.bilinear((ndi.distance_transform_edt(~m) - ndi.distance_transform_edt(m))[..., None],
                                 *px_of(k, V))[:, 0]

    V, F, C = clip(V, F, C, np.maximum(outside('side', [bow['cut']]), (args.bow_x - np.abs(V[:, 0])) * s))
    # what the front view paints with the bow, down to the rear edge of its loops
    f = outside('front', [lobe[q] for lobe in bow['lobes'].values() for q in 'LR']) - args.bow_grow
    f = np.maximum(f, px_of('side', V)[0] - max(p[0] for p in bow['cut']))
    V, F, C = clip(V, F, C, np.maximum(f, (args.bow_x - np.abs(V[:, 0])) * s))
    rep['bow'] = dict(faces=len(F))
if 'front' in parts:
    px, py = px_of('side', V)
    f = np.maximum(px - np.interp(py, rows, edge), brim - py)
    V = push_back(V, np.where(py < args.push_to, f, 0))
    V, F, C = clip(V, F, C, np.where(py < args.push_to, np.maximum(f, 0.01), f))
    rep['front'] = dict(rows=[int(brim), int(rows[-1])], edge_px={int(r): round(float(e), 1)
                                                                  for r, e in zip(rows[::10], edge[::10])}, faces=len(F))
if OUT:
    F = np.vstack([F, OUT[1] + len(V)])
    V, C = np.vstack([V, OUT[0]]), np.vstack([C, OUT[2]])
if 'ribbons' in parts:
    dist = np.abs(ref - np.median(ref[:, :20], 1)[:, None, :]).sum(2) * 255
    rib = np.asarray(Image.open(args.ribbons).convert('L')) > 127
    x0, x1 = refviews.SEG['side']
    rr = np.where(rib[:, x0:x1].any(1))[0]
    rr = rr[rr >= args.ribbon_from]
    back = x0 + np.where(rib[rr[0]:rr[-1], x0:x1].any(0))[0].max()
    for k in ('front', 'back'):
        fig = ndi.binary_opening(dist > 36, iterations=1) & ~rib
        sd = ndi.distance_transform_edt(~fig) - ndi.distance_transform_edt(fig)  # px outside the figure without the tails
        px, py, _ = refviews.to_px(views, k, V, refviews.feet_x(views, k, fit))
        f = args.ribbon_tol - refviews.bilinear(sd[..., None], px, py)[:, 0]
        sx, _, _ = refviews.to_px(views, 'side', V, refviews.feet_x(views, 'side', fit))
        f = np.maximum(f, np.maximum(np.maximum(rr[0] - py, py - rr[-1]), sx - back))
        V, F, C = clip(V, F, C, f)
        rep['ribbons ' + k] = dict(rows=[int(rr[0]), int(rr[-1])], back_px=int(back), faces=len(F))
if 'neck' in parts:
    X, Y = map(float, args.neck.split(','))
    V, F, C = clip(V, F, C, np.maximum(np.abs(V[:, 0]) - X, V[:, 1] - Y))
    rep['neck'] = dict(faces=len(F))
# connected pieces by position: the UV atlas splits vertices at its seams
_, weld = np.unique(np.round(V, 6), axis=0, return_inverse=True)
Fw = weld.reshape(-1)[F]
cc = trimesh.graph.connected_components(trimesh.Trimesh(np.zeros((weld.max() + 1, 3)), Fw, process=False).edges,
                                        nodes=np.unique(Fw))
label = np.zeros(weld.max() + 1, int)
for i, c in enumerate(cc):
    label[c] = i
count = np.bincount(label[Fw[:, 0]])
F = F[count[label[Fw[:, 0]]] >= args.min_faces]
used = np.unique(F)
new = np.zeros(len(V), int)
new[used] = np.arange(len(used))
V, C, F = V[used], C[used], new[F]
J = np.argsort(-C[:, :nj], 1)[:, :4]
Wt = np.take_along_axis(C[:, :nj], J, 1)
Wt /= Wt.sum(1, keepdims=True)
J[Wt == 0] = 0
out = dict(POSITION=V - off, JOINTS_0=J, WEIGHTS_0=Wt)
col = nj
for k in FLOAT:
    w = at[k].shape[1]
    out[k] = C[:, col:col + w]
    col += w
    if k == 'NORMAL':
        out[k] = out[k] / np.maximum(np.linalg.norm(out[k], axis=1, keepdims=True), 1e-12)
for k, i in list(prim['attributes'].items()):
    prim['attributes'][k] = add(out[k], i, 34962)
if d['accessors'][prim['indices']]['componentType'] == 5123 and len(V) > 65535:
    d['accessors'][prim['indices']]['componentType'] = 5125
prim['indices'] = add(F.ravel(), prim['indices'], 34963)
rep['faces_out'] = len(F)
print('hairtrim', json.dumps(rep))
buf.extend(bytes(-len(buf) % 4))
d['buffers'] = [dict(byteLength=len(buf))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
