"""A18: mask of the turnaround pixels that show the hands, so the body bake does not paint them onto the skirt.

Usage: python handmask.py turnaround.png v30.glb fit.glb mask.png [--dilate 8] [--grow 12] [--dx -0.0028] [--dz -0.044]
  v30.glb  the v30 file whose hand meshes ('Tapered palm', 'Tapered palm.001') sit where the reference hands are
           (armpose.py output)
  fit.glb  the fitted body (feet registration, as in reproject.py and bake.py)
  --dx/--dz  hybrid.py's offset of the v30 rig onto the body (the v30 file is in its own frame)

Per view (front, side, back) the hand meshes are projected with the projection's own registration and filled; the
mask is the warm, bright (skin) pixels within --dilate px of that, grown by up to --grow px through connected skin
pixels so whole fingers are in. reproject.py and bake.py take it with --exclude: no body point takes a colour from
those pixels (they fall back to the colours around them), because after hands.py the hands are separate meshes.
"""
import argparse
import json
import struct

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('v30')
ap.add_argument('fit')
ap.add_argument('out')
ap.add_argument('--meshes', default='Tapered palm,Tapered palm.001')
ap.add_argument('--dilate', type=int, default=8)
ap.add_argument('--grow', type=int, default=12)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
args = ap.parse_args()

raw = open(args.v30, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = raw[28 + jl:]


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
    nc = {'SCALAR': 1, 'VEC3': 3}[a['type']]
    return np.frombuffer(buf, dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, nc)


tris = []
for name in args.meshes.split(','):
    for p in [m for m in d['meshes'] if m['name'] == name][0]['primitives']:
        tris.append(read(p['attributes']['POSITION']).astype(np.float64)[read(p['indices']).reshape(-1, 3)])
tris = np.concatenate(tris) + np.array([args.dx, 0, args.dz])
ref, views = refviews.load(args.ref)
fit = trimesh.load(args.fit, force='mesh', process=False)
H, W = ref.shape[:2]
skin = (ref.mean(2) > 0.55) & (ref[..., 0] - ref[..., 2] > 0.04)
mask = np.zeros((H, W), bool)
for k in ('front', 'side', 'back'):
    fx = refviews.feet_x(views, k, fit.vertices)
    px, py, _ = refviews.to_px(views, k, tris.reshape(-1, 3), fx)
    im = Image.new('L', (W, H), 0)
    dr = ImageDraw.Draw(im)
    for t in np.stack([px, py], 1).reshape(-1, 3, 2):
        dr.polygon([tuple(v) for v in t], fill=255)
    near = ndi.binary_dilation(np.asarray(im) > 0, iterations=args.dilate)
    m = near & skin
    m = ndi.binary_dilation(m, iterations=args.grow, mask=skin & ndi.binary_dilation(near, iterations=args.grow))
    mask |= m
    print(k, 'hand pixels', int(m.sum()))
Image.fromarray((mask * 255).astype(np.uint8)).save(args.out)
print(args.out)
