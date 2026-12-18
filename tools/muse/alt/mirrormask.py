"""A22: mask of the side-view pixels the mirrored side view ('mside', refviews.load(mirror=...)) must not sample.

Usage: python mirrormask.py turnaround.png hair.glb fit.glb mask.png [--dilate 6] [--grow 14] [--dark 0.22]
  hair.glb  the generated hair kept on the model (hybrid.py --hair; both twin tails and the headdress)
  fit.glb   the fitted body (feet registration, as in reproject.py and bake.py)

The turnaround never shows the character's right side, but the costume is close to mirror-symmetric, so the side
view flipped left-right stands in for it. The twin tails are not symmetric (the left one is short, A11), so the hair
is projected into the side view with the side registration, filled, dilated by --dilate px and grown by up to --grow
px through connected dark pixels (loose strand tips the fitted hair does not reach). Only the side segment is written;
refviews.load flips it with the image.
"""
import argparse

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
args = ap.parse_args()

ref, views = refviews.load(args.ref)
H, W = ref.shape[:2]
hair = trimesh.load(args.hair, force='mesh', process=False)
fit = trimesh.load(args.fit, force='mesh', process=False)
fx = refviews.feet_x(views, 'side', fit.vertices)
px, py, _ = refviews.to_px(views, 'side', hair.vertices, fx)
im = Image.new('L', (W, H), 0)
dr = ImageDraw.Draw(im)
for t in np.stack([px, py], 1)[hair.faces]:
    dr.polygon([tuple(v) for v in t], fill=255)
proj = ndi.binary_dilation(np.asarray(im) > 0, iterations=args.dilate)
dark = ref.mean(2) < args.dark
grow = ndi.binary_dilation(proj, iterations=args.grow, mask=dark & ndi.binary_dilation(proj, iterations=args.grow))
x0, x1 = refviews.SEG['side']
mask = np.zeros((H, W), bool)
mask[:, x0:x1] = (proj | grow)[:, x0:x1]
print('hair projection', int(proj[:, x0:x1].sum()), 'mask', int(mask.sum()))
Image.fromarray((mask * 255).astype(np.uint8)).save(args.out)
print(args.out)
