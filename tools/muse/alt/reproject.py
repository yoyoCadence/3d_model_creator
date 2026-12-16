"""Re-colour the A1 body for the A2 hybrid with stricter visibility and background tests than project.py.

Works in the normalized frame (feet y=0, height 1, facing +Z) of to_glb.py output.
Usage: python reproject.py turnaround.png a1_model.glb v30.glb out_body.ply [--cut .83] [--head-occludes]

Why: project.py fills small holes in the figure mask, so the grey backdrop seen between hair strands counts as
figure and smears onto the shoulders. Here the mask is not hole-filled, and a pixel is background when it is close
to the row background in brightness AND hue (pale skin is only 41-66 away from the backdrop in RGB, but warm).
A body vertex takes a colour from a view only when it is in front of the full A1 mesh (incl. its twin tails) at
that pixel; --head-occludes also adds the v30 head, which does not match the reference and is off by default.
Unseen vertices are filled by diffusion over the body surface.
Depth buffers: per-triangle painter's algorithm (far to near) on a 2x supersampled canvas.
"""
import argparse
import json
import struct

import numpy as np
import scipy.sparse as sp
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('a1')
ap.add_argument('v30')
ap.add_argument('out')
ap.add_argument('--cut', type=float, default=0.83)  # colour domain; hybrid.py cuts lower (0.80)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--power', type=float, default=4)
ap.add_argument('--graze', type=float, default=0.25)
ap.add_argument('--erode', type=int, default=2)
ap.add_argument('--bg-tol', type=float, default=60, help='RGB sum distance (0-765) below which a neutral pixel counts as background')
ap.add_argument('--bg-chroma', type=float, default=12, help='max (R-B) difference to the background for a background pixel')
ap.add_argument('--ss', type=int, default=2)
ap.add_argument('--head-occludes', action='store_true', help='also treat the v30 head as an occluder (off: v30 tails do not match the reference)')
args = ap.parse_args()
HEAD = {'Curved crimson eye', 'Sculpted skull and jaw', 'Outer ear', 'Articulated eyelids', 'Rounded scalp hair.001',
        'Forelock 00', 'Tail 00', 'Contoured velvet headpiece.001'}

# ---------- reference ----------
ref = np.asarray(Image.open(args.ref).convert('RGB')).astype(np.float32) / 255
H = ref.shape[0]
rowbg = np.median(ref[:, :20], 1)
dist = np.abs(ref - rowbg[:, None, :]).sum(2) * 255
fg = ndi.binary_opening(dist > 36, iterations=1)
lab, n = ndi.label(fg)
fg = np.isin(lab, 1 + np.where(ndi.sum(fg, lab, range(1, n + 1)) > 2000)[0])
# background-like: close to the row background in brightness AND hue. Pale skin is as close to the grey backdrop
# in plain RGB distance (41-66) as noise, but it is warm (R-B ~ +35 vs -5), so hue separates the two.
rb = (ref[..., 0] - ref[..., 2]) * 255 - (rowbg[:, 0] - rowbg[:, 2])[:, None] * 255
bglike = (dist < args.bg_tol) & (np.abs(rb) < args.bg_chroma)
strict = fg & ~bglike  # no hole filling: gaps between strands stay background
SEG = {'front': (60, 640), 'side': (740, 1180), 'back': (1290, 1860)}
views = {}
for k, (x0, x1) in SEG.items():
    m = np.zeros_like(fg)
    m[:, x0:x1] = fg[:, x0:x1]
    ys, xs = np.nonzero(m)
    top, bot = ys.min(), ys.max()
    by, bx = np.nonzero(m[bot - 90:bot - 30])
    sm = np.zeros_like(fg)
    sm[:, x0:x1] = strict[:, x0:x1]
    views[k] = dict(top=top, bot=bot, cx=(bx.min() + bx.max()) / 2, sample=ndi.binary_erosion(sm, iterations=args.erode))
# camera yaw in three.js convention (camera at (sin a, 0, cos a)); side = 90 as in the v30 audit
YAW = dict(front=0, side=90, back=180)


def project(P, k):
    a = np.radians(YAW[k])
    right = np.array([np.cos(a), 0, -np.sin(a)])
    toward = np.array([np.sin(a), 0, np.cos(a)])
    return P @ right, P[:, 1], P @ toward  # x (image right), y (up), depth (larger = nearer)


# ---------- geometry ----------
a1 = trimesh.load(args.a1, force='mesh', process=False)
V, F = a1.vertices, a1.faces
keepf = (V[:, 1] < args.cut)[F].all(1)
sub = trimesh.Trimesh(V, F[keepf], vertex_colors=a1.visual.vertex_colors, process=False)
sub.remove_unreferenced_vertices()
body = sorted(sub.split(only_watertight=False), key=lambda p: -len(p.faces))[0]

raw = open(args.v30, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
binc = raw[28 + jl:]


def acc(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC3': 3}[a['type']]
    return np.frombuffer(binc, dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, nc)


hv, hf = [], []
for me in d['meshes']:
    if me['name'] not in HEAD:
        continue
    for p in me['primitives']:
        P = acc(p['attributes']['POSITION']).astype(float) + [args.dx, 0, args.dz]
        hf.append(acc(p['indices']).reshape(-1, 3).astype(np.int64) + sum(len(x) for x in hv))
        hv.append(P)
head = trimesh.Trimesh(np.vstack(hv), np.vstack(hf), process=False)
occluders = [a1, head] if args.head_occludes else [a1]


def to_px(x, y, k):
    v = views[k]
    s = v['bot'] - v['top']
    return x, v['bot'] - y * s, s


def zbuffer(k, feet_x):
    """Painter's z-buffer of all occluders on a supersampled canvas; returns depth image."""
    W2, H2 = ref.shape[1] * args.ss, H * args.ss
    img = Image.new('F', (W2, H2), -1e9)
    dr = ImageDraw.Draw(img)
    tris = []
    for mesh in occluders:
        x, y, z = project(mesh.vertices, k)
        _, py, s = to_px(x, y, k)
        px = (x - feet_x) * s + views[k]['cx']
        t = np.stack([px * args.ss, py * args.ss], -1)[mesh.faces]
        tris.append((t, z[mesh.faces].max(1)))
    T = np.concatenate([t for t, _ in tris])
    Z = np.concatenate([z for _, z in tris])
    order = np.argsort(Z)  # far first
    for i in order:
        dr.polygon([tuple(p) for p in T[i]], fill=float(Z[i]))
    return np.asarray(img)


bx, by, bz = None, None, None
N = body.vertex_normals
colors = np.zeros((len(body.vertices), 3))
weight = np.zeros(len(body.vertices))
for k in ('front', 'side', 'back'):
    # horizontal registration: centre of the feet (rows 30..90 px above the sole) on the boots centre
    x, y, z = project(body.vertices, k)
    _, py, s = to_px(x, y, k)
    feet = (py > views[k]['bot'] - 90) & (py < views[k]['bot'] - 30)
    feet_x = (x[feet].min() + x[feet].max()) / 2
    px = (x - feet_x) * s + views[k]['cx']
    zb = zbuffer(k, feet_x)
    ix = np.clip((px * args.ss).astype(int), 0, zb.shape[1] - 1)
    iy = np.clip((py * args.ss).astype(int), 0, zb.shape[0] - 1)
    near = ndi.minimum_filter(zb, size=3)  # tolerate rasterisation gaps at the vertex itself
    vis = z >= near[iy, ix] - 0.004
    a = np.radians(YAW[k])
    facing = N @ np.array([np.sin(a), 0, np.cos(a)])
    w = np.where(vis & (facing > args.graze), np.clip(facing, 0, 1) ** args.power, 0)
    w *= views[k]['sample'][np.clip(py.astype(int), 0, H - 1), np.clip(px.astype(int), 0, ref.shape[1] - 1)]
    x0 = np.clip(np.floor(px).astype(int), 0, ref.shape[1] - 2)
    y0 = np.clip(np.floor(py).astype(int), 0, H - 2)
    fx, fy = (px - x0)[:, None], (py - y0)[:, None]
    c = (ref[y0, x0] * (1 - fx) * (1 - fy) + ref[y0, x0 + 1] * fx * (1 - fy)
         + ref[y0 + 1, x0] * (1 - fx) * fy + ref[y0 + 1, x0 + 1] * fx * fy)
    colors += c * w[:, None]
    weight += w
    print(k, 'vertices coloured', int((w > 0).sum()))
known = weight > 1e-4
col = np.where(known[:, None], colors / np.maximum(weight, 1e-9)[:, None], 0)
e = body.edges_unique
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])),
                  shape=(len(body.vertices),) * 2).tocsr()
kf = known.astype(float)
acc_c = col * kf[:, None]
for _ in range(300):
    an, kn = A @ acc_c, A @ kf
    fill = (kf == 0) & (kn > 0)
    if not fill.any():
        break
    acc_c[fill] = an[fill] / kn[fill, None]
    kf[fill] = 1
print('coloured directly %.3f, after fill %.3f' % (known.mean(), (kf > 0).mean()))
body.visual = trimesh.visual.ColorVisuals(body, vertex_colors=(np.clip(acc_c, 0, 1) * 255).astype(np.uint8))
body.export(args.out)
