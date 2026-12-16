# Usage: python mv_inputs.py turnaround.png out_dir  -> front_rgba.png, left_rgba.png, back_rgba.png (Hunyuan3D-2mv view names)
# Build RGBA view crops (front/left/back) from the turnaround using a background-difference mask.
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(int)
rowbg = np.median(im[:, :20], 1)
mask = np.abs(im - rowbg[:, None, :]).sum(2) > 36
mask = ndi.binary_opening(mask, iterations=1)
lab, n = ndi.label(mask)
sizes = ndi.sum(mask, lab, range(1, n + 1))
mask = np.isin(lab, 1 + np.where(sizes > 2000)[0])
holes, nh = ndi.label(~mask)
hs = ndi.sum(np.ones_like(mask), holes, range(1, nh + 1))
mask |= np.isin(holes, 1 + np.where(hs < 300)[0])  # fill only small holes, keep gaps between hair and arms
segs = {'front': (60, 640), 'left': (740, 1180), 'back': (1290, 1860)}
for name, (x0, x1) in segs.items():
    cx, S = {'front': 343, 'left': 950, 'back': 1578}[name], 900
    rgba = np.zeros((S, S, 4), np.uint8)
    xs = np.arange(cx - S // 2, cx + S // 2)
    ok = (xs >= 0) & (xs < im.shape[1])
    y0 = (S - im.shape[0]) // 2
    rgba[y0:y0 + im.shape[0], ok, :3] = im[:, xs[ok]]
    m = mask[:, xs[ok]].copy()
    # keep only the figure belonging to this segment
    m[:, :max(0, x0 - (cx - S // 2))] = False
    m[:, x1 - (cx - S // 2):] = False
    rgba[y0:y0 + im.shape[0], ok, 3] = m * 255
    Image.fromarray(rgba).save(f'{out}/{name}_rgba.png')
    print(name, m.sum())
