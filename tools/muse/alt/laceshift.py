"""A81: where the laces of the boots lie in the drawing, compared with those of the model, by rows of the front view.

Usage: python laceshift.py turnaround.png SHOTS_DIR   (needs front.png of spring_legwear.json, REFVIEWS_FEET)
For each boot and row: the correlation of the redness as it is, the best one within 4 px, and the way there in px of the drawing.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

import refviews

MIDDLE, Y, HALF = {'right': 298.5, 'left': 2 * 350.15 - 298.5}, 0.13, 0.10
view = refviews.placed(refviews.load(sys.argv[1])[1])['front']
drawing, shot = Image.open(sys.argv[1]).convert('RGB'), Image.open(sys.argv[2] + '/front.png').convert('RGB')
w, h = shot.size
scale = view['bot'] - view['top']
k = h / (2 * HALF * scale)                      # px of the shot in a px of the drawing
x0, y0 = view['cx'] - w / 2 / k, view['bot'] - Y * scale - h / 2 / k
same = drawing.transform((w, h), Image.Transform.EXTENT, (x0, y0, x0 + w / k, y0 + h / k), Image.Resampling.BICUBIC)
ref, model = (ndi.gaussian_filter(rgb2lab(np.asarray(q))[..., 1], 0.45 * k) for q in (same, shot))
far = int(4 * k)
corr = lambda a, b: np.corrcoef(a.ravel(), b.ravel())[0, 1]
for side, middle in MIDDLE.items():
    now = []
    for row in range(660, 772, 8):
        y1, y2, x1, x2 = (int(q * k) for q in (row - y0, row + 16 - y0, middle - 10 - x0, middle + 10 - x0))
        m = model[y1:y2, x1:x2]
        now.append(corr(ref[y1:y2, x1:x2], m))
        best = max((corr(ref[y1 + dy:y2 + dy, x1 + dx:x2 + dx], m) - 0.002 * (abs(dx) + abs(dy)) / k, dx / k, dy / k)
                   for dy in range(-far // 2, far // 2 + 1, 2) for dx in range(max(-far, -x1), min(far, w - x2) + 1, 2))
        print(f'{side} row {row + 8}: corr {now[-1]:.2f}, best {best[0]:.2f}, the drawing lies {best[1]:+.1f} px across, {best[2]:+.1f} px down')
    print(f'{side}: mean corr {np.mean(now):.2f}')
