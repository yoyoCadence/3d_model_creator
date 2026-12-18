"""Re-colour the A1 body for the A2 hybrid with stricter visibility and background tests than project.py.

Works in the normalized frame (feet y=0, height 1, facing +Z) of to_glb.py output.
Usage: python reproject.py turnaround.png a1_model.glb v30.glb out_body.ply [--cut .83] [--head-occludes] [--views front,back]
       [--exclude handmask.png] [--views front,side,back,mside --mirror mirrormask.png]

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

import refviews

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
ap.add_argument('--views', default='front,side,back', help='colour from these views only (leave-one-out checks)')
ap.add_argument('--head-occludes', action='store_true', help='also treat the v30 head as an occluder (off: v30 tails do not match the reference)')
ap.add_argument('--exclude', default=None, help='mask PNG of reference pixels never sampled (handmask.py, A18)')
ap.add_argument('--mirror', default=None, help='mirrormask.py mask of the side pixels mside skips (A22)')
ap.add_argument('--mirror-gain', type=float, default=1.0, help='weight factor of the mside view (A22)')
args = ap.parse_args()
HEAD = {'Curved crimson eye', 'Sculpted skull and jaw', 'Outer ear', 'Articulated eyelids', 'Rounded scalp hair.001',
        'Forelock 00', 'Tail 00', 'Contoured velvet headpiece.001'}

# ---------- reference ----------
ref, views = refviews.load(args.ref, args.bg_tol, args.bg_chroma, args.erode, args.exclude,
                          mirror=(args.mirror or True) if 'mside' in args.views.split(',') else None,
                          mirror_gain=args.mirror_gain)
views = {k: views[k] for k in args.views.split(',')}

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


N = body.vertex_normals
seen = {}
colors, weight = refviews.gather(ref, views, body.vertices, N, occluders, body.vertices, args.power, args.graze,
                                 args.ss, report=seen)
for k, n in seen.items():
    print(k, 'vertices coloured', n)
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
