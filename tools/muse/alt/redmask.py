"""A30: mask of the red cloth pixels in a row range, for baking hair where every red thing is a separate mesh.

Usage: python redmask.py turnaround.png out.png --rows 98,330 [--grow 2] [--add mask.png]
Red: CIELAB a* >= 14 and L* < 62 (as the red class of locks.py, a little wider), specks opened away, grown by --grow px.
--add merges another mask (its non-zero pixels), so that one --exclude file serves bake.py.
"""
import argparse

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('out')
ap.add_argument('--rows', required=True)
ap.add_argument('--grow', type=int, default=2)
ap.add_argument('--add', default=None)
args = ap.parse_args()
lab = rgb2lab(np.asarray(Image.open(args.ref).convert('RGB')))
red = ndi.binary_opening((lab[..., 1] >= 14) & (lab[..., 0] < 62))
r0, r1 = map(int, args.rows.split(','))
red[:r0] = red[r1:] = False
if args.grow:
    red = ndi.binary_dilation(red, iterations=args.grow)
if args.add:
    red |= np.asarray(Image.open(args.add).convert('L')) > 127
Image.fromarray((red * 255).astype(np.uint8)).save(args.out)
print('redmask: %d px -> %s' % (red.sum(), args.out))
