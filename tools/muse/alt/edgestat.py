"""A64: how far the lower edge of the red front ruffle is from the drawing, in renders of springcheck.cjs (spring_hair.json).

Usage: python edgestat.py turnaround.png spring_hair.json NAME=renders ...

For every column of the front view between the knots (step 0.25 px): the lowest red pixel. Printed in px of the drawing: the
mean and the 90 % distance to the drawn one, and how alike the two lines rise and fall (correlation without the slow arch).
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

MID, FEET, S, Z = 351.9, 807.5, 801, 4
BOX = (312, 36, 394, 78)
shot = next(s for s in json.load(open(sys.argv[2]))['script'] if s.get('shot') == 'f')
size = ((BOX[2] - BOX[0]) * Z, (BOX[3] - BOX[1]) * Z)


def edge(im):
    lab = rgb2lab(np.asarray(im) / 255.)
    red = ndi.binary_opening((lab[..., 1] > 20) & (lab[..., 0] > 22), iterations=2)
    part, n = ndi.label(red)  # the cloth, not single specks
    red = np.isin(part, 1 + np.nonzero(np.bincount(part.ravel())[1:] > 150)[0])
    row = np.where(red.any(0), red.shape[0] - 1 - red[::-1].argmax(0), np.nan)
    return row / Z + BOX[1]


ref = edge(Image.open(sys.argv[1]).convert('RGB').crop(BOX).resize(size, Image.LANCZOS))
for a in sys.argv[3:]:
    k, d = a.split('=')
    im = Image.open(d + '/f.png').convert('RGB')
    px = 2 * shot['h'] * S / im.height
    at = [((v - MID - shot.get('x', 0) * S) / px + im.width / 2) if i % 2 == 0 else ((v - FEET + shot['y'] * S) / px + im.height / 2) for i, v in enumerate(BOX)]
    e = edge(im.resize(size, Image.LANCZOS, box=tuple(at)))
    ok = np.isfinite(e) & np.isfinite(ref)
    x, d = np.arange(len(e))[ok], np.abs(e - ref)[ok]
    wave = [v[ok] - np.polyval(np.polyfit(x, v[ok], 2), x) for v in (ref, e)]
    print('%-6s columns %d of %d  mean %.2f px  90%% %.2f px  waves alike %.2f' % (k, ok.sum(), len(e), d.mean(), np.percentile(d, 90), np.corrcoef(*wave)[0, 1]))
