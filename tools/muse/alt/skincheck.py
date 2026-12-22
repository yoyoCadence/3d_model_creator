"""A31: skin showing through the hair, counted in springcheck.cjs shots of the back of the head.

Usage: python skincheck.py name=shots_dir ... [--shots t0,t1,...] [--box 0,0,640,560] [--max N]
Counts the pixels with a skin colour (CIELAB L* > 60, 6 < a* < 30, b* > 6; the backdrop is greyer) inside the box of
every shot (default: all PNGs of the folder). --max N: exit 1 when a shot has more than N (a regression check).
"""
import argparse
import glob
import os
import sys

import numpy as np
from PIL import Image
from skimage.color import rgb2lab

ap = argparse.ArgumentParser()
ap.add_argument('dirs', nargs='+')
ap.add_argument('--shots', default=None)
ap.add_argument('--box', default='0,0,640,560')
ap.add_argument('--max', type=int, default=None)
args = ap.parse_args()
x0, y0, x1, y1 = map(int, args.box.split(','))
bad = False
for item in args.dirs:
    name, folder = item.split('=', 1)
    files = ([os.path.join(folder, s + '.png') for s in args.shots.split(',')] if args.shots
             else sorted(glob.glob(os.path.join(folder, '*.png'))))
    n = {}
    for f in files:
        lab = rgb2lab(np.asarray(Image.open(f).convert('RGB'))[y0:y1, x0:x1])
        n[os.path.basename(f)[:-4]] = int(((lab[..., 0] > 60) & (lab[..., 1] > 6) & (lab[..., 1] < 30) & (lab[..., 2] > 6)).sum())
    bad |= args.max is not None and max(n.values()) > args.max
    print('%-12s max %6d  %s' % (name, max(n.values()), n))
sys.exit(int(bad))
