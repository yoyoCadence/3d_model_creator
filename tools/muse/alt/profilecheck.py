"""The face in the side view against the drawing (A79): colour difference and how well the skin covers the drawn skin.

Usage: python profilecheck.py turnaround.png name=springcheck_dir ...   (shots of spring_profile.json, model with headpose.py)
Per model, for her left side and for her right side (mirrored: the drawing only shows the left one):
  face  mean dE2000 of the face, 42 px deep from forehead to chin        nose  of the 13 x 14 px around the tip of the nose
  skin  intersection over union of drawn and rendered skin from the bridge to the chin
"""
import sys

import numpy as np
from PIL import Image
from skimage.color import deltaE_ciede2000, rgb2lab

import refviews

PX, LEVEL, Y, H2 = 801, 692.865, 0.875, 0.06   # px per height, height of the nose, centre and half height of the shots
ref = Image.open(sys.argv[1]).convert('RGB')
w = refviews.placed(refviews.load(sys.argv[1])[1])['side']
size = w['bot'] - w['top']


def skin(a):
    return (a[..., 0] > 150) & (a[..., 0] - a[..., 2] > 14) & (a[..., 0] - a[..., 1] < 70)


for arg in sys.argv[2:]:
    name, d = arg.split('=')
    out = []
    for shot in ('side', 'mside'):
        b = Image.open(f'{d}/{shot}.png').convert('RGB')
        W, H = b.size
        k, cy = H / (2 * H2 * size), w['bot'] - Y * size
        A = np.asarray(ref.transform((W, H), Image.Transform.EXTENT, (w['cx'] - W / 2 / k, cy - H / 2 / k, w['cx'] + W / 2 / k, cy + H / 2 / k),
                                     Image.Resampling.BICUBIC)).astype(float)
        if shot == 'mside':
            b = b.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        B = np.array(b).astype(float)
        B[np.abs(B - B[5, 5]).max(-1) < 3] = 200, 200, 203   # the paper of the drawing instead of the page colour
        e, px = deltaE_ciede2000(rgb2lab(A / 255), rgb2lab(B / 255)), H / (2 * H2 * PX)

        def cut(a, x0, x1, y0, y1):   # px from the middle of the figure and from the nose
            top, low = (int(H / 2 - (LEVEL + y - Y * PX) * px) for y in (y1, y0))
            return a[top:low, int(W / 2 + x0 * px):int(W / 2 + x1 * px)]
        p, q = (cut(skin(a), -36, -10, -22, 4) for a in (A, B))
        out.append('face %5.2f  nose %5.2f  skin %.3f' % (cut(e, -42, 0, -30, 40).mean(), cut(e, -35, -22, -8, 6).mean(), (p & q).sum() / (p | q).sum()))
    print('%-6s left: %s   right: %s' % (name, *out))
