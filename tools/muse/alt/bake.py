"""A3: bake the turnaround into a UV texture on a decimated mesh (instead of per-vertex colours).

Usage: python bake.py turnaround.png a1_full.glb src_mesh out.glb [--faces 40000] [--tex 2048] [--cut Y]
       [--views front,side,back] [--blend 0.05] [--power 4] [--select mrf --lam 0.05] [--guard PX] [--exclude M]
       [--views front,side,back,mside --mirror M]
  a1_full.glb  full-resolution A1 in the v30 frame (to_glb.py output): occluder and feet registration
  src_mesh     mesh to bake, with filled vertex colours used where no view sees a texel
               (reproject.py output for the A2 body, or the A1 GLB itself)
  --cut Y      keep only the largest piece below y (as hybrid.py does)
  --views      colour from these views only (leave-one-out tests; src_mesh colours should come from the same views)
  --select mrf one view per face instead of the per-texel average (texsel.py, A16; needs PyMaxflow); --lam seam cost
  --guard PX   drop texels within PX reference pixels of a nearer occluder edge (texsel.gather_views, A16)
  --exclude M  mask PNG of reference pixels no texel samples (handmask.py: the hands, A18)
  --mirror M   with mside in --views: the side view flipped stands in for the unseen right side; M (mirrormask.py)
               masks the side pixels it must not use (the asymmetric twin tails, A22)
  --fallback-hair  (A25, hair bakes) source colours that are not hair, yellowish (b* > 15 and above a*) or pale and
               not red (L* > 55, a* < 25), are refilled along the mesh from their neighbours before they serve as the
               unseen-texel colour: the A1 projection gave some hair vertices the eye, skin or backdrop colour
  --nearest-fill Y0 Y1 X  (A34) between these heights and within X of the middle (the torso) texels that --exclude takes from their view get the colour of the
               nearest well-seen texels in 3D: vertex colours run along the large A1 triangles, so next to an excluded
               dark part they leave dark fingers on the skin. Skin wins unless other texels are --fill-skin
               times nearer: what is excluded there (straps, lace) stands on skin. Texels no view sees then take
               the nearest of all these
  --fill-box Y0 Y1 X0 X1  (A36, repeatable) the same between two distances from the middle: the arms
  --fill-line X Y NX NY  (A36) in the boxes: a line across the arm in the front plane (|x|, y). Texels on the side of
               (NX, NY) take dark cloth only, the others skin only: the sleeve ends there
  --fill-cloth Y X  (A36) below this height and within X of the middle the --nearest-fill band takes dark cloth only (the side of the bodice under the lace)
  --fill-blend B  (A35) share of the vertex colour in that band where a view sees the texel (elsewhere --blend). On a slope
               the views weigh little (facing**4), and the vertex colours carry the lace over large triangles

Texel colours come straight from the reference at each texel's 3D position (refviews.gather: depth test against the
full A1, facing weight, hue-aware background test), so detail no longer depends on the vertex count. Texels no view
sees take the interpolated vertex colour of the decimated source. Output: GLB with POSITION/NORMAL/TEXCOORD_0, a
JPEG base colour texture (sRGB) and an unlit material.
"""
import argparse
import io
import json
import struct

import numpy as np
import trimesh
import xatlas
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
import texsel

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('a1')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--faces', type=int, default=40000)
ap.add_argument('--tex', type=int, default=2048)
ap.add_argument('--cut', type=float, default=None)
ap.add_argument('--tol', type=float, default=0.006, help='depth tolerance: decimated surface vs full-resolution occluder')
ap.add_argument('--blend', type=float, default=0.05, help='weight of the vertex-colour fallback in every texel')
ap.add_argument('--quality', type=int, default=92)
ap.add_argument('--name', default='A3 baked')
ap.add_argument('--views', default='front,side,back')
ap.add_argument('--power', type=float, default=4, help='view weight facing**power (refviews.gather)')
ap.add_argument('--select', default='blend', choices=['blend', 'mrf'], help='per-texel average or one view per face')
ap.add_argument('--lam', type=float, default=0.05, help='--select mrf: seam cost per mean edge length')
ap.add_argument('--guard', type=float, default=0, help='occlusion-edge guard band in reference pixels (0: off)')
ap.add_argument('--gdepth', type=float, default=0.02, help='--guard: an occluder this much nearer counts')
ap.add_argument('--report', default=None, help='JSON with the texel coverage (and the face labels of --select mrf)')
ap.add_argument('--exclude', default=None, help='mask PNG of reference pixels never sampled (handmask.py, A18)')
ap.add_argument('--mirror', default=None, help='mirrormask.py mask of the side pixels mside skips (A22)')
ap.add_argument('--mirror-gain', type=float, default=1.0, help='weight factor of the mside view (A22)')
ap.add_argument('--fallback-hair', action='store_true', help='refill non-hair source colours before the fallback (A25)')
ap.add_argument('--fallback-max-l', type=float, default=None,
                help='--fallback-hair: anything lighter is not hair (A30: hair mixed with the backdrop)')
ap.add_argument('--fallback-red-below', type=float, default=None,
                help='--fallback-hair: below this height red (a* > 14) is not hair either (A30: ribbon tails)')
ap.add_argument('--nearest-fill', type=float, nargs=3, default=None, metavar=('Y0', 'Y1', 'X'))
ap.add_argument('--fill-box', type=float, nargs=4, action='append', default=[], metavar=('Y0', 'Y1', 'X0', 'X1'))
ap.add_argument('--fill-line', type=float, nargs=4, default=None, metavar=('X', 'Y', 'NX', 'NY'))
ap.add_argument('--fill-cloth', type=float, nargs=2, default=None, metavar=('Y', 'X'))
ap.add_argument('--fill-skin', type=float, default=4)
ap.add_argument('--fill-blend', type=float, default=None, help='--blend for the seen texels of the --nearest-fill band')
args = ap.parse_args()

ref, views = refviews.load(args.ref, exclude=args.exclude,
                          mirror=(args.mirror or True) if 'mside' in args.views.split(',') else None,
                          mirror_gain=args.mirror_gain)
views = {k: views[k] for k in args.views.split(',')}
occ = trimesh.load(args.a1, force='mesh', process=False)
src = trimesh.load(args.src, force='mesh', process=False)
col = src.visual.vertex_colors[:, :3].astype(np.float64) / 255
V, F = src.vertices, src.faces
if args.cut is not None:
    keepf = (V[:, 1] < args.cut)[F].all(1)
    sub = trimesh.Trimesh(V, F[keepf], vertex_colors=src.visual.vertex_colors, process=False)
    sub.remove_unreferenced_vertices()
    src = sorted(sub.split(only_watertight=False), key=lambda p: -len(p.faces))[0]
    col = src.visual.vertex_colors[:, :3].astype(np.float64) / 255
    V, F = src.vertices, src.faces

if args.fallback_hair:
    import scipy.sparse as sp
    clab = rgb2lab(col[None])[0]
    known = ~(((clab[:, 2] > 15) & (clab[:, 1] < clab[:, 2])) | ((clab[:, 0] > 55) & (clab[:, 1] < 25)))
    if args.fallback_max_l is not None:
        known &= clab[:, 0] < args.fallback_max_l
    if args.fallback_red_below is not None:
        known &= ~((clab[:, 1] > 14) & (V[:, 1] < args.fallback_red_below))
    print('fallback-hair: refill %d of %d source colours' % ((~known).sum(), len(col)))
    e = trimesh.Trimesh(V, F, process=False).edges_unique
    A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])),
                      shape=(len(V),) * 2).tocsr()
    kf = known.astype(float)
    col = col * kf[:, None]
    for _ in range(400):
        an, kn = A @ col, A @ kf
        grow = (kf == 0) & (kn > 0)
        if not grow.any():
            break
        col[grow] = an[grow] / kn[grow, None]
        kf[grow] = 1

# 1. decimate; colours from the nearest source vertex; drop degenerate faces
if args.faces and len(F) > args.faces:
    import fast_simplification
    Vd, Fd = fast_simplification.simplify(V.astype(np.float32), F, target_count=args.faces)
    col = col[cKDTree(V).query(Vd)[1]]
    V, F = Vd.astype(np.float64), Fd
m = trimesh.Trimesh(V, F, process=False)
m.update_faces(m.nondegenerate_faces(height=1e-9))
used = np.unique(m.faces)
remap = np.full(len(m.vertices), -1)
remap[used] = np.arange(len(used))
V, F, col = m.vertices[used], remap[m.faces], col[used]
m = trimesh.Trimesh(V, F, process=False)
Nv = m.vertex_normals
print('mesh', len(V), 'vertices', len(F), 'faces')

# 2. UV atlas (xatlas splits vertices on seams; vmap points back to the welded vertex)
atlas = xatlas.Atlas()
atlas.add_mesh(V.astype(np.float32), F.astype(np.uint32))
po = xatlas.PackOptions()
po.resolution = args.tex
po.padding = 4
po.bilinear = True
atlas.generate(pack_options=po)
vmap, Fuv, UV = atlas[0]
Fuv = Fuv.astype(np.int64)
print('atlas', len(vmap), 'vertices', atlas.chart_count, 'charts, utilization %.2f' % np.ravel(atlas.utilization)[0])

# 3. rasterise face ids in texture space, then barycentrics per texel
T = args.tex
idimg = Image.new('I', (T, T), 0)
dr = ImageDraw.Draw(idimg)
uvpx = UV * T
for i, f in enumerate(Fuv):
    dr.polygon([tuple(p) for p in uvpx[f]], fill=i + 1)
ids = np.asarray(idimg)
ty, tx = np.nonzero(ids)
face = ids[ty, tx] - 1
p = np.c_[tx + 0.5, ty + 0.5]
a, b, c = uvpx[Fuv[face, 0]], uvpx[Fuv[face, 1]], uvpx[Fuv[face, 2]]
v0, v1, v2 = b - a, c - a, p - a
d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
den = d00 * d11 - d01 * d01
den[np.abs(den) < 1e-12] = 1e-12
w1 = (d11 * d20 - d01 * d21) / den
w2 = (d00 * d21 - d01 * d20) / den
bary = np.clip(np.c_[1 - w1 - w2, w1, w2], 0, 1)
bary /= bary.sum(1, keepdims=True)
fw = vmap[Fuv[face]]  # welded vertex ids of each texel's face
P = (V[fw] * bary[..., None]).sum(1)
N = (Nv[fw] * bary[..., None]).sum(1)
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
fallback = (col[fw] * bary[..., None]).sum(1)
print('texels', len(P))

# 4. colour from the reference, vertex colour where unseen
pv = texsel.gather_views(ref, views, P, N, [occ], occ.vertices, args.power, tol=args.tol, guard=args.guard,
                         gdepth=args.gdepth)
csum = sum(c * w[:, None] for c, w in pv.values())
wsum = sum(w for c, w in pv.values())
info = dict(seen={k: int((w > 0).sum()) for k, (c, w) in pv.items()}, any=round(float((wsum > 1e-4).mean()), 4))
print('texels seen per view', info['seen'], 'any view %.3f' % info['any'])
blend = np.full(len(P), args.blend)
if args.nearest_fill:
    r2, v2_ = refviews.load(args.ref, mirror=(args.mirror or True) if 'mside' in views else None, mirror_gain=args.mirror_gain)
    full = texsel.gather_views(r2, {k: v2_[k] for k in views}, P, N, [occ], occ.vertices, args.power, tol=args.tol,
                               guard=args.guard, gdepth=args.gdepth)
    full = sum(w for c, w in full.values())
    band = (P[:, 1] > args.nearest_fill[0]) & (P[:, 1] < args.nearest_fill[1]) & (np.abs(P[:, 0]) < args.nearest_fill[2])
    for y0, y1, x0, x1 in args.fill_box:
        band |= (P[:, 1] > y0) & (P[:, 1] < y1) & (np.abs(P[:, 0]) > x0) & (np.abs(P[:, 0]) < x1)
    lost = band & (wsum < 0.5 * full)
    good = np.nonzero(band & (wsum > 0.25))[0]
    src_c = csum[good] / wsum[good, None]
    sl = rgb2lab(np.clip(src_c, 0, 1))
    pick = []
    for part in ((sl[:, 0] > 62) & (sl[:, 1] < 20), (sl[:, 0] <= 62) | (sl[:, 1] >= 20)):  # skin, cloth
        dist, j = cKDTree(P[good[part]]).query(P[lost], 24)
        gw = np.exp(-0.5 * ((dist - dist[:, :1]) / 0.0008) ** 2)
        pick.append((dist[:, 0], (src_c[part][j] * gw[..., None]).sum(1) / gw.sum(1)[:, None]))
    fallback[lost] = np.where((pick[0][0] < args.fill_skin * pick[1][0])[:, None], pick[0][1], pick[1][1])
    want = np.zeros(len(P), int)  # 1: cloth only, 2: skin only
    if args.fill_cloth:
        want[band & (P[:, 1] < args.fill_cloth[0]) & (np.abs(P[:, 0]) < args.fill_cloth[1])] = 1
    if args.fill_line:
        x, y, nx, ny = args.fill_line
        for y0, y1, x0, x1 in args.fill_box:
            arm = (P[:, 1] > y0) & (P[:, 1] < y1) & (np.abs(P[:, 0]) > x0) & (np.abs(P[:, 0]) < x1)
            want[arm] = np.where((np.abs(P[arm, 0]) - x) * nx + (P[arm, 1] - y) * ny > 0, 1, 2)
    kinds = {1: (sl[:, 0] <= 62) & (sl[:, 1] < 12), 2: (sl[:, 0] > 62) & (sl[:, 1] < 20)}

    def near(to, k):  # colours of the nearest seen texels of that kind and place
        part = kinds[k] & (want[good] == k)
        dist, j = cKDTree(P[good[part]]).query(P[to], 24)
        gw = np.exp(-0.5 * ((dist - dist[:, :1]) / 0.0008) ** 2)
        return (src_c[part][j] * gw[..., None]).sum(1) / gw.sum(1)[:, None]

    for k in (1, 2):
        if (lost & (want == k)).any():
            fallback[lost & (want == k)] = near(lost & (want == k), k)
    if args.fill_blend is not None:
        blend[band] = args.fill_blend
    blend[lost] = 1e3
    dark = band & (full < 1e-4)
    done = np.r_[good, np.nonzero(lost)[0]]
    done_c = np.vstack([src_c, fallback[lost]])
    dist, j = cKDTree(P[done]).query(P[dark], 24)
    gw = np.exp(-0.5 * ((dist - dist[:, :1]) / 0.0008) ** 2)
    fallback[dark] = (done_c[j] * gw[..., None]).sum(1) / gw.sum(1)[:, None]
    for k in (1, 2):
        if (dark & (want == k)).any():
            fallback[dark & (want == k)] = near(dark & (want == k), k)
    print('nearest-fill: %d excluded, %d unseen texels' % (lost.sum(), dark.sum()))
texel = (csum + fallback * blend[:, None]) / (wsum + blend)[:, None]
if args.select == 'mrf':
    Fw = vmap[Fuv]  # faces on the welded vertices: the atlas splits vertices on chart seams
    lab, keys, info['select'] = texsel.select(face, Fw, V, pv, args.blend, args.lam)
    print('select', info['select'])
    num, den, ok = texsel.texels(fw, bary, pv, fallback, lab, keys, len(V), Fw, args.blend)
    texel[ok] = num[ok] / den[ok, None]
if args.report:
    json.dump(info, open(args.report, 'w'), indent=1)
img = np.zeros((T, T, 3))
filled = np.zeros((T, T), bool)
img[ty, tx] = texel
filled[ty, tx] = True
# pad charts: every empty texel takes its nearest filled texel (avoids seams under bilinear/mip sampling)
_, (iy, ix) = ndi.distance_transform_edt(~filled, return_indices=True)
img = img[iy, ix]
tex = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
jpg = io.BytesIO()
tex.save(jpg, 'JPEG', quality=args.quality, subsampling=0)

# 5. GLB: positions/normals/uv per atlas vertex, JPEG texture, unlit material
Vo = V[vmap].astype('<f4')
No = Nv[vmap]
No = (No / np.maximum(np.linalg.norm(No, axis=1, keepdims=True), 1e-9)).astype('<f4')
bad = np.linalg.norm(No, axis=1) < 0.5
No[bad] = [0, 1, 0]
UVo = UV.astype('<f4')
idx = Fuv.astype('<u4').ravel()
buf = bytearray()
views_, accs = [], []


def add(arr, target=None, kind=None):
    buf.extend(bytes(-len(buf) % 4))
    v = dict(buffer=0, byteOffset=len(buf), byteLength=len(arr) if isinstance(arr, bytes) else arr.nbytes)
    if target:
        v['target'] = target
    buf.extend(arr if isinstance(arr, bytes) else arr.tobytes())
    views_.append(v)
    if isinstance(arr, bytes):
        return len(views_) - 1
    a = dict(bufferView=len(views_) - 1, componentType={np.dtype('<f4'): 5126, np.dtype('<u4'): 5125}[arr.dtype],
             count=len(arr), type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if kind == 'POSITION':
        a.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
    accs.append(a)
    return len(accs) - 1


attrs = dict(POSITION=add(Vo, 34962, 'POSITION'), NORMAL=add(No, 34962), TEXCOORD_0=add(UVo, 34962))
ind = add(idx, 34963)
imgv = add(jpg.getvalue())
gl = dict(asset=dict(version='2.0', generator='tools/muse/alt/bake.py'), scene=0, scenes=[dict(nodes=[0])],
          nodes=[dict(name=args.name, mesh=0)],
          meshes=[dict(name=args.name, primitives=[dict(attributes=attrs, indices=ind, material=0)])],
          materials=[dict(name=args.name, extensions=dict(KHR_materials_unlit={}),
                          pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=1))],
          textures=[dict(source=0, sampler=0)], samplers=[dict(magFilter=9729, minFilter=9987)],
          images=[dict(bufferView=imgv, mimeType='image/jpeg')],
          extensionsUsed=['KHR_materials_unlit'], accessors=accs, bufferViews=views_,
          buffers=[dict(byteLength=len(buf))])
js = json.dumps(gl, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
buf.extend(bytes(-len(buf) % 4))
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
print(args.out, len(F), 'faces', '%.2f MB' % ((len(js) + len(buf)) / 2 ** 20))
