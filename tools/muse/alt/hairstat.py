"""A63: how light the hair is and how strong its lines are, in the drawing and in renders of springcheck.cjs (spring_hair.json).

Usage: python hairstat.py turnaround.png spring_hair.json NAME=renders ...

Boxes in pixels of the front view. Per box: lightness (CIELAB) at 10, 50 and 90 % of the hair pixels, and the standard
deviation of what is left without the slow change (4 px): the contrast of the strands.
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

MID, FEET, S, Z = 351.9, 807.5, 801, 2
BOX = {'bangs': ('f', 300, 58, 402, 108), 'lock R': ('f', 296, 100, 325, 160), 'lock L': ('f', 376, 100, 410, 160), 'tail': ('t', 205, 100, 290, 330)}
shots = {s['shot']: s for s in json.load(open(sys.argv[2]))['script'] if 'shot' in s}
ref = Image.open(sys.argv[1]).convert('RGB')


def stat(im):
    lab = rgb2lab(np.asarray(im) / 255.)
    L = lab[..., 0]
    m = ndi.binary_erosion((L < 47) & (np.hypot(lab[..., 1], lab[..., 2]) < 14), iterations=3)
    w = ndi.gaussian_filter(m.astype(float), 4)
    fine = (L - ndi.gaussian_filter(L * m, 4) / np.maximum(w, 1e-6))[m]
    return '%s  lines %.1f' % (' '.join('%2.0f' % v for v in np.percentile(L[m], [10, 50, 90])), fine.std())


for name, (shot, *b) in BOX.items():
    size = ((b[2] - b[0]) * Z, (b[3] - b[1]) * Z)
    print('%-7s drawing  %s' % (name, stat(ref.crop(b).resize(size, Image.LANCZOS))))
    s = shots[shot]
    for a in sys.argv[3:]:
        k, d = a.split('=')
        im = Image.open('%s/%s.png' % (d, shot)).convert('RGB')
        px = 2 * s['h'] * S / im.height
        at = [((v - MID - s['x'] * S) / px + im.width / 2) if i % 2 == 0 else ((v - FEET + s['y'] * S) / px + im.height / 2) for i, v in enumerate(b)]
        print('%-7s %-8s %s' % ('', k, stat(im.resize(size, Image.LANCZOS, box=tuple(at)))))
