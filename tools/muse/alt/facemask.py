"""A23: mask of the face in the turnaround, so the hair bake does not paint skin or the eyes on the hair.

Usage: python facemask.py turnaround.png mask.png [--views front,side] [--above 0.80] [--min 150] [--up 16]
       [--dilate 3]

The generated hair (bake.py of the A1 hair) and the v30 face do not line up exactly, so hair beside the cheek lands
on face pixels in the side view and takes the cheek and the yellow eye; with the mirrored side view (A22, A23) the
same happens on the right side. Per view (front and side; the back view shows the nape, not the face): pale skin
pixels (CIELAB L* > 65, 4 < a* < 25, b* > 4; red ribbons and the grey backdrop fail it) above --above of the figure
height, opened, pieces under --min px dropped, each piece's convex hull (the mouth) extended --up px upwards (the
eyes sit under the bangs, above the pale skin) and dilated by --dilate px. Give it to bake.py --exclude.
"""
import argparse

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab
from skimage.morphology import convex_hull_image

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('out')
ap.add_argument('--views', default='front,side')
ap.add_argument('--above', type=float, default=0.80, help='only above this height (model units; 0.80 = body cut)')
ap.add_argument('--min', type=int, default=150, help='drop skin pieces smaller than this (px)')
ap.add_argument('--up', type=int, default=16, help='extend each face piece this many px upwards (the eyes)')
ap.add_argument('--dilate', type=int, default=3)
args = ap.parse_args()

ref, views = refviews.load(args.ref)
H, W = ref.shape[:2]
lab = rgb2lab(ref)
skin = (lab[..., 0] > 65) & (lab[..., 1] > 4) & (lab[..., 1] < 25) & (lab[..., 2] > 4)
mask = np.zeros((H, W), bool)
for k in args.views.split(','):
    x0, x1 = refviews.SEG[k]
    v = views[k]
    s = np.zeros_like(skin)
    top = int(v['bot'] - args.above * (v['bot'] - v['top']))
    s[:top, x0:x1] = skin[:top, x0:x1]
    s = ndi.binary_opening(s, iterations=1)
    lab_, n = ndi.label(s)
    for i in range(1, n + 1):
        piece = lab_ == i
        if piece.sum() >= args.min:
            hull = convex_hull_image(piece)
            up = hull.copy()
            for dy in range(1, args.up + 1):
                up[:-dy] |= hull[dy:]  # a pixel is in when the hull is within dy below it
            mask |= up
if args.dilate > 0:  # scipy repeats until nothing changes when iterations < 1
    mask = ndi.binary_dilation(mask, iterations=args.dilate)
for k in args.views.split(','):
    x0, x1 = refviews.SEG[k]
    print(k, 'masked pixels', int(mask[:, x0:x1].sum()))
Image.fromarray((mask * 255).astype(np.uint8)).save(args.out)
print(args.out)
