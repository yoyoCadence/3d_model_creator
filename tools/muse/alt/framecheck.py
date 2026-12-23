"""A74: colour difference to the drawing inside boxes of the front and the back view (spring_frame.json shots).

Usage: python framecheck.py turnaround.png name=shots_dir ...
The boxes are px of the drawing: columns from the middle of the view, heights of the model. Both pictures are softened to the
resolution of the drawing first. Printed: mean CIELAB distance, and the lightness of both.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

import refviews

BOX = {'forehead (above the lashes)': ('front', -30, 30, 0.886, 0.905), 'face below the lashes': ('front', -26, 26, 0.845, 0.880),
       'beside the jaw, her right': ('front', -34, -13, 0.836, 0.862), 'beside the jaw, her left': ('front', 11, 32, 0.836, 0.862),
       'nape': ('back', -20, 18, 0.832, 0.852)}
_, views = refviews.load(sys.argv[1])
views = refviews.edges(views)
ref = Image.open(sys.argv[1]).convert('RGB')
for item in sys.argv[2:]:
    name, folder = item.split('=', 1)
    print(name)
    for box, (view, x0, x1, y0, y1) in BOX.items():
        v = views[view]
        size = v['bot'] - v['top']
        im = Image.open(f'{folder}/{view}.png').convert('RGB')
        W, H = im.size
        k = H / (0.13 * size)
        top = v['bot'] - 0.935 * size
        draw = ref.transform((W, H), Image.Transform.EXTENT, (v['cx'] - W / 2 / k, top, v['cx'] + W / 2 / k, top + H / k), Image.Resampling.BICUBIC)
        a, b = (rgb2lab(ndi.gaussian_filter(np.asarray(p, float), (0.45 * k, 0.45 * k, 0)) / 255) for p in (draw, im))
        part = (slice(int((0.935 - y1) * size * k), int((0.935 - y0) * size * k)), slice(int(W / 2 + x0 * k), int(W / 2 + x1 * k)))
        a, b = a[part], b[part]
        print(f'  {box:30s} dE {np.linalg.norm(a - b, axis=-1).mean():6.2f}   L drawing {a[..., 0].mean():5.1f} model {b[..., 0].mean():5.1f}')
