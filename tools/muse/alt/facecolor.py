"""A24: give the v30 face skin the turnaround's face colour, flattening the shading painted into its unlit texture.

Usage: python facecolor.py turnaround.png facemask.png in.glb out.glb [--views front,side] [--sigma 0.01]
       [--meshes 'Sculpted skull and jaw,Articulated eyelids,Outer ear'] [--texture] [--report r.json]
       [--project [--project-views front,side,mside] [--power 4] [--prior 1] [--min-cover 0.25] [--dx .. --dz ..]]

The v30 face is unlit: colour = base texture x COLOR_0. Its texture ('Rosewater 18') paints a light falloff: a pale
front strip and darker, redder sides, so the cheek in the side view is CIELAB about (72, 18, 12) where the drawing is
(82, 8, 7), and the front is warmer than the drawing too (a* 12 against 8). Target: the mean colour of the
turnaround's skin pixels inside the face mask (facemask.py; skin as there: L* > 65, 4 < a* < 25, b* > 4) over --views.
Per vertex of each mesh's first primitive (the skin; the eyelids' second is the lashes): the final colour, its
low-frequency part = a Gaussian average (--sigma, metres) over the skin-like vertices nearby (L* > 60, a* < 30: the
brows, lash line and mouth do not count), and COLOR_0 is multiplied by target / low-frequency part, per linear RGB
channel. The tone becomes the target everywhere; what is finer than --sigma (brows, nostrils, mouth line, the blush
spots, partly) stays. COLOR_0 stays within [0, 1], so where the texture alone is darker than the target (the sides
and back of the skull) the colour stops short of it; the report counts those vertices.
--texture: the first mesh's texture takes the rest. Its gain above 1 (per vertex and channel) is interpolated over
its triangles in UV space (u wraps; texels no triangle covers take the nearest covered one) and multiplied into the
texture; then every mesh is recoloured as above against the new texture. Without it the texture is not touched.
--project (A25): the target is per vertex instead of one mean. The drawing's face is not flat (the edges of the front
face are about L* 77 against 83 in the middle, the skin under the bangs 72, the side view darker towards the ear).
Per view in --project-views, the reference face skin is smoothed by normalised convolution (Gaussian of --sigma at the
view's scale; pixels where less than --min-cover of the neighbourhood is skin are not sampled) and projected onto the
vertices with refviews.gather (visibility against every mesh, weight facing**--power; mside is the side view
mirrored for the character's right). Per vertex, target = Gaussian average (--sigma) of the projected colours weighted
by their view weights, plus the mean target at weight --prior, so unseen vertices fall back to the mean.
Geometry, rig and shape keys are untouched.
"""
import argparse
import io
import json
import struct

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('mask')
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--views', default='front,side', help='views whose face skin gives the target (front, side)')
ap.add_argument('--sigma', type=float, default=0.01, help='Gaussian radius of the low-frequency tone (model units)')
ap.add_argument('--meshes', default='Sculpted skull and jaw,Articulated eyelids,Outer ear')
ap.add_argument('--texture', action='store_true', help="move the gain that COLOR_0 cannot hold into the first "
                "mesh's texture")
ap.add_argument('--project', action='store_true', help='per-vertex target projected from the reference (A25)')
ap.add_argument('--project-views', default='front,side,mside')
ap.add_argument('--power', type=float, default=4, help='--project: view weight facing**power (refviews.gather)')
ap.add_argument('--prior', type=float, default=1.0, help='--project: weight of the mean target per vertex')
ap.add_argument('--min-cover', type=float, default=0.25, help='--project: least skin share of a sampled pixel')
ap.add_argument('--dx', type=float, default=-0.0028, help='rig offset of the skinned meshes (hybrid.py)')
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report')
args = ap.parse_args()


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lab_of(x):
    s = np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.clip(x, 0, None) ** (1 / 2.4) - 0.055)
    return rgb2lab(np.clip(s, 0, 1).reshape(-1, 1, 3))[:, 0]


# 1. target: the turnaround's face skin
ref, views = refviews.load(args.ref)
lab = rgb2lab(np.clip(ref, 0, 1))
fm = np.asarray(Image.open(args.mask).convert('L')) > 127
skin = fm & (lab[..., 0] > 65) & (lab[..., 1] > 4) & (lab[..., 1] < 25) & (lab[..., 2] > 4)
use = np.zeros_like(skin)
for k in args.views.split(','):
    x0, x1 = refviews.SEG[k]
    use[:, x0:x1] = skin[:, x0:x1]
target = lin(ref[use]).mean(0)
rep = dict(target_lab=lab_of(target)[0].round(2).tolist(), pixels=int(use.sum()), views=args.views, sigma=args.sigma,
           meshes={})
print('target Lab', rep['target_lab'], 'from', rep['pixels'], 'px')

# 2. the face meshes
raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])
CT = {5126: np.dtype('<f4'), 5125: np.dtype('<u4'), 5123: np.dtype('<u2'), 5121: np.dtype('u1')}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def layout(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt, nc = CT[a['componentType']], NC[a['type']]
    return a, dt, nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0), bv.get('byteStride', 0) or dt.itemsize * nc


def read(i):
    a, dt, nc, off, st = layout(i)
    x = np.array(np.lib.stride_tricks.as_strided(np.frombuffer(bytes(buf), dt, offset=off), (a['count'], nc),
                                                 (st, dt.itemsize))).astype(np.float64)
    if a.get('normalized'):
        x /= {5121: 255, 5123: 65535}[a['componentType']]
    return x


def write(i, x):
    a, dt, nc, off, st = layout(i)
    if a.get('normalized'):
        x = np.round(np.clip(x, 0, 1) * {5121: 255, 5123: 65535}[a['componentType']])
    x = np.asarray(x).astype(dt).reshape(a['count'], nc)
    for r in range(a['count']):
        buf[off + r * st:off + r * st + nc * dt.itemsize] = x[r].tobytes()


def tex_index(mat):
    t = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    return None if t is None else d['textures'][t['index']]['source']


def image(i):
    bv = d['bufferViews'][d['images'][i]['bufferView']]
    if i in new_images:
        return new_images[i]
    im = Image.open(io.BytesIO(bytes(buf[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])))
    return lin(np.asarray(im.convert('RGB')).astype(np.float64) / 255)


def sample(tex, uv):
    h, w = tex.shape[:2]
    return tex[np.clip((uv[:, 1] % 1) * h, 0, h - 1).astype(int), np.clip((uv[:, 0] % 1) * w, 0, w - 1).astype(int)]


def gains(P, final, tgt):
    """per vertex: tgt / the Gaussian average of the skin-like final colours nearby; and the skin-like test"""
    L = lab_of(final)
    sk = (L[:, 0] > 60) & (L[:, 1] < 30)
    base = np.empty_like(final)
    tree = cKDTree(P)
    for i, nb in enumerate(tree.query_ball_point(P, 3 * args.sigma)):
        wgt = np.exp(-np.sum((P[nb] - P[i]) ** 2, 1) / (2 * args.sigma ** 2)) * sk[nb]
        base[i] = (final[nb] * wgt[:, None]).sum(0) / wgt.sum() if wgt.sum() > 0 else final[sk].mean(0)
    return tgt / np.maximum(base, 1e-4), sk, L


def uv_field(uv, tri, val, h, w):
    """val (per vertex) interpolated over the triangles in UV space; u wraps; uncovered texels take the nearest"""
    acc, cnt = np.zeros((h, 2 * w, val.shape[1])), np.zeros((h, 2 * w))
    px = np.stack([uv[:, 0] * w - 0.5, uv[:, 1] * h - 0.5], 1)
    for t in tri:
        q = px[t]
        x0, y0 = np.floor(q.min(0)).astype(int)
        x1, y1 = np.ceil(q.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, 2 * w - 1), min(y1, h - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        m = np.array([[q[0, 0] - q[2, 0], q[1, 0] - q[2, 0]], [q[0, 1] - q[2, 1], q[1, 1] - q[2, 1]]])
        if abs(np.linalg.det(m)) < 1e-9:
            continue
        b = np.linalg.solve(m, np.stack([gx.ravel() - q[2, 0], gy.ravel() - q[2, 1]]))
        b = np.vstack([b, 1 - b.sum(0)])
        inside = (b >= -1e-6).all(0)
        if not inside.any():
            continue
        yy, xx = gy.ravel()[inside], gx.ravel()[inside]
        acc[yy, xx] += b[:, inside].T @ val[t]
        cnt[yy, xx] += 1
    acc, cnt = acc[:, :w] + acc[:, w:], cnt[:, :w] + cnt[:, w:]
    cov = cnt > 0
    acc[cov] /= cnt[cov][:, None]
    _, (iy, ix) = ndi.distance_transform_edt(~cov, return_indices=True)
    return acc[iy, ix], int(cov.sum())


def mesh_of(name):
    return [m for m in d['meshes'] if m['name'] == name][0]['primitives'][0]


def projected(names):
    """--project: per-vertex targets of the named meshes' first primitives (see the module docstring)"""
    import trimesh
    pv = args.project_views.split(',')
    refm, vws = refviews.load(args.ref, mirror=True if 'mside' in pv else None)
    x0, x1 = refviews.SEG['side']
    sk = skin if refm.shape[1] == skin.shape[1] else np.concatenate([skin, skin[:, x0:x1][:, ::-1]], 1)
    seg = dict(refviews.SEG, mside=(skin.shape[1], skin.shape[1] + x1 - x0))
    lr = lin(refm.astype(np.float64))
    off = np.array([args.dx, 0, args.dz])
    skinned = {n['mesh'] for n in d['nodes'] if 'mesh' in n and 'skin' in n}
    occ, pts, body = [], {}, None
    for mi, me in enumerate(d['meshes']):
        for pi, p in enumerate(me['primitives']):
            P = read(p['attributes']['POSITION']) + (off if mi in skinned else 0)
            F = read(p['indices']).reshape(-1, 3).astype(np.int64)
            occ.append(trimesh.Trimesh(P, F, process=False))
            if me['name'] == 'A1 projected body' and body is None:
                body = P
            if me['name'] in names and pi == 0:
                pts[me['name']] = occ[-1]
    out, info = {}, {}
    for k in pv:
        a, b = seg[k]
        m = np.zeros(sk.shape)
        m[:, a:b] = sk[:, a:b]
        spx = args.sigma * (vws[k]['bot'] - vws[k]['top'])
        den = ndi.gaussian_filter(m, spx)
        low = np.stack([ndi.gaussian_filter(lr[..., c] * m, spx) for c in range(3)], -1)
        low /= np.maximum(den, 1e-6)[..., None]
        vk = dict(vws[k], sample=np.zeros_like(m, bool))
        vk['sample'][:, a:b] = den[:, a:b] > args.min_cover
        info[k] = int(vk['sample'].sum())
        for name, mesh in pts.items():
            c, w = refviews.gather(low, {k: vk}, mesh.vertices, mesh.vertex_normals, occ, body, args.power)
            cs, ws = out.get(name, (0, 0))
            out[name] = (cs + c, ws + w)
    res = {}
    for name, mesh in pts.items():
        cs, ws = out[name]
        P = mesh.vertices
        acc, wt = np.zeros((len(P), 3)) + args.prior * target, np.zeros(len(P)) + args.prior
        for i, nb in enumerate(cKDTree(P).query_ball_point(P, 3 * args.sigma)):
            g = np.exp(-np.sum((P[nb] - P[i]) ** 2, 1) / (2 * args.sigma ** 2))
            acc[i] += (g[:, None] * cs[nb]).sum(0)
            wt[i] += (g * ws[nb]).sum()
        res[name] = acc / wt[:, None]
        rep.setdefault('project', {})[name] = dict(seen=int((ws > 0).sum()), vertices=len(P),
                                                   target_lab_mean=lab_of(res[name]).mean(0).round(2).tolist())
    rep.setdefault('project', {})['sampled_px'] = info
    return res


new_images = {}
names = args.meshes.split(',')
vtarget = projected(names) if args.project else {}
if args.texture:  # pass 1: the first mesh's gain above 1 goes into its texture
    p = mesh_of(names[0])
    ti = tex_index(d['materials'][p['material']])
    P, C, uv = read(p['attributes']['POSITION']), read(p['attributes']['COLOR_0']), read(p['attributes']['TEXCOORD_0'])
    tex = image(ti)
    g, sk, _ = gains(P, sample(tex, uv) * C[:, :3], vtarget.get(names[0], target))
    extra = np.maximum(C[:, :3] * g, 1)
    tri = read(p['indices']).astype(int).reshape(-1, 3)
    field, covered = uv_field(uv, tri, extra, *tex.shape[:2])
    new = tex * field
    new_images[ti] = np.clip(new, 0, 1)
    rep['texture'] = dict(image=d['images'][ti].get('name'), texels_covered=covered,
                          texels_clipped=int((new > 1).any(2).sum()),
                          max_gain=field.reshape(-1, 3).max(0).round(3).tolist(),
                          vertices_over_1=int((C[:, :3] * g > 1).any(1).sum()))
    print('texture %r: gain up to %s, %d texels clip' % (rep['texture']['image'], rep['texture']['max_gain'],
                                                        rep['texture']['texels_clipped']))

done = set()
for name in names:  # pass 2: COLOR_0 against the (new) texture
    p = mesh_of(name)
    ci = p['attributes']['COLOR_0']
    if ci in done:
        continue
    done.add(ci)
    P = read(p['attributes']['POSITION'])
    C = read(ci)
    ti = tex_index(d['materials'][p['material']])
    T = np.ones((len(P), 3)) if ti is None else sample(image(ti), read(p['attributes']['TEXCOORD_0']))
    g, sk, L = gains(P, T * C[:, :3], vtarget.get(name, target))
    clipped = (C[:, :3] * g > 1).any(1)  # the texture alone is darker than the target there
    C[:, :3] = np.clip(C[:, :3] * g, 0, 1)
    write(ci, C)
    after = lab_of(T * C[:, :3])
    rep['meshes'][name] = dict(vertices=len(P), skin_like=int(sk.sum()), before_lab=L[sk].mean(0).round(2).tolist(),
                               after_lab=after[sk].mean(0).round(2).tolist(), mean_gain=g.mean(0).round(3).tolist(),
                               clipped=int(clipped.sum()), clipped_skin_like=int((clipped & sk).sum()))
    print('%s: %d vertices (%d skin-like), Lab %s -> %s' % (name, len(P), sk.sum(), L[sk].mean(0).round(1).tolist(),
                                                           after[sk].mean(0).round(1).tolist()))

if new_images:  # re-encode the changed images and repack the buffer (bufferViews keep their order)
    for i, x in new_images.items():
        s = np.where(x <= 0.0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - 0.055)
        bio = io.BytesIO()
        Image.fromarray(np.round(np.clip(s, 0, 1) * 255).astype(np.uint8)).save(bio, 'PNG')
        d['images'][i]['mimeType'] = 'image/png'
        new_images[i] = bio.getvalue()
    swap = {d['images'][i]['bufferView']: b for i, b in new_images.items()}
    out = bytearray()
    for j, v in enumerate(d['bufferViews']):
        out.extend(bytes(-len(out) % 4))
        chunk = swap.get(j, buf[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
        v['byteOffset'], v['byteLength'] = len(out), len(chunk)
        out.extend(chunk)
    out.extend(bytes(-len(out) % 4))
    buf = out
    d['buffers'] = [dict(byteLength=len(buf))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
print(args.out)
