"""A22: mask of the side-view pixels the mirrored side view ('mside', refviews.load(mirror=...)) must not sample.

Usage: python mirrormask.py turnaround.png hair.glb fit.glb mask.png [--dilate 6] [--grow 14] [--dark 0.22]
       [--meshes "A20 tail strands" [--dx -0.0028 --dz -0.044]] [--both]
  hair.glb  the generated hair kept on the model (hybrid.py --hair; both twin tails and the headdress)
  fit.glb   the fitted body (feet registration, as in reproject.py and bake.py)
  --meshes  (A23) only these meshes of hair.glb, a finished model whose skinned meshes are in the rig frame
            (--dx/--dz: hybrid.py's rig offset, added to them), e.g. the tails alone
  --both    (A23) also the side pixels where the meshes land in the mirrored view, for colouring the meshes'
            own surroundings: the long right tail must not take the mirrored dress behind the short left one

The turnaround never shows the character's right side, but the costume is close to mirror-symmetric, so the side
view flipped left-right stands in for it. The twin tails are not symmetric (the left one is short, A11), so the hair
is projected into the side view with the side registration, filled, dilated by --dilate px and grown by up to --grow
px through connected dark pixels (loose strand tips the fitted hair does not reach). Only the side segment is written;
refviews.load flips it with the image. The body (A22) masks all the hair; the hair and headdress (A23) only the tails.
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
ap.add_argument('hair')
ap.add_argument('fit')
ap.add_argument('out')
ap.add_argument('--dilate', type=int, default=6)
ap.add_argument('--grow', type=int, default=14)
ap.add_argument('--dark', type=float, default=0.22, help='max mean RGB (0..1) of a pixel the mask grows through')
ap.add_argument('--meshes', default=None, help='only these meshes (comma-separated) of a finished model')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--both', action='store_true', help='also where the meshes land in the mirrored view')
args = ap.parse_args()


def named_meshes(path, names):
    """Triangles (n, 3, 3) of the named meshes; skinned ones moved by the rig offset."""
    raw = open(path, 'rb').read()
    jl = struct.unpack('<I', raw[12:16])[0]
    d = json.loads(raw[20:20 + jl])
    buf = raw[28 + jl:]

    def read(i):
        a = d['accessors'][i]
        bv = d['bufferViews'][a['bufferView']]
        dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
        nc = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        return np.frombuffer(buf, dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, nc)

    skinned = {n['mesh'] for n in d['nodes'] if 'mesh' in n and 'skin' in n}
    tris = []
    for mi, me in enumerate(d['meshes']):
        if me['name'] not in names:
            continue
        for p in me['primitives']:
            P = read(p['attributes']['POSITION']).astype(np.float64)
            if mi in skinned:
                P = P + np.array([args.dx, 0, args.dz])
            tris.append(P[read(p['indices']).reshape(-1, 3)])
    assert tris, 'no such mesh'
    return np.concatenate(tris)


if args.meshes:
    T = named_meshes(args.hair, args.meshes.split(','))
else:
    hair = trimesh.load(args.hair, force='mesh', process=False)
    T = hair.vertices[hair.faces]
ref, views = refviews.load(args.ref, mirror=True if args.both else None)
H = ref.shape[0]
x0, x1 = refviews.SEG['side']
W = 1920 if args.both else ref.shape[1]  # the turnaround's own width (the mirrored canvas is wider)
fit = trimesh.load(args.fit, force='mesh', process=False)
im = Image.new('L', (W, H), 0)
dr = ImageDraw.Draw(im)
for k in ('side', 'mside') if args.both else ('side',):
    fx = refviews.feet_x(views, k, fit.vertices)
    px, py, _ = refviews.to_px(views, k, T.reshape(-1, 3), fx)
    if k == 'mside':
        px = x1 - (px - W)  # mirrored canvas column -> side column
    for t in np.stack([px, py], 1).reshape(-1, 3, 2):
        dr.polygon([tuple(v) for v in t], fill=255)
proj = ndi.binary_dilation(np.asarray(im) > 0, iterations=args.dilate)
dark = ref[:, :W].mean(2) < args.dark
grow = ndi.binary_dilation(proj, iterations=args.grow, mask=dark & ndi.binary_dilation(proj, iterations=args.grow))
mask = np.zeros((H, W), bool)
mask[:, x0:x1] = (proj | grow)[:, x0:x1]
print('hair projection', int(proj[:, x0:x1].sum()), 'mask', int(mask.sum()))
Image.fromarray((mask * 255).astype(np.uint8)).save(args.out)
print(args.out)
