"""How self-consistent is the turnaround? Front vs mirrored back silhouettes (an orthographic 3D model would match exactly).

Usage: python consistency.py turnaround.png out.png out.json
Measures IoU and the mean outer-edge difference in rows 24..306 of the 652-px-high frame used by the v30 audit.
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
rowbg = np.median(im[:, :20], 1)
mask = np.abs(im - rowbg[:, None, :]).sum(2) > 36
mask = ndi.binary_opening(mask, iterations=1)
lab, n = ndi.label(mask)
sizes = ndi.sum(mask, lab, range(1, n + 1))
mask = ndi.binary_fill_holes(np.isin(lab, 1 + np.where(sizes > 2000)[0]))
segs = {'front': (141, 546), 'back': (1379, 1778)}


def crop(name):
    x0, x1 = segs[name]
    m = mask[:, x0 - 60:x1 + 60]
    rows = np.where(m.any(1))[0]
    feet = m[rows.max() - 110:rows.max() - 40]
    return m, np.mean(np.where(feet)[1]), rows.max() - rows.min()


F, cf, hf = crop('front')
B, cb, hb = crop('back')
B, cb = B[:, ::-1], B.shape[1] - 1 - cb
W = 600


def place(m, c):
    out = np.zeros((m.shape[0], W), bool)
    xs = np.arange(m.shape[1]) + int(round(W / 2 - c))
    ok = (xs >= 0) & (xs < W)
    out[:, xs[ok]] = m[:, ok]
    return out


Fp, Bp = place(F, cf), place(B, cb)
iou = lambda a, b: float((a & b).sum() / (a | b).sum())


def edges(m):
    L = np.array([np.where(r)[0].min() if r.any() else np.nan for r in m], float)
    R = np.array([np.where(r)[0].max() if r.any() else np.nan for r in m], float)
    return L, R


# rows 24..306 of the 668-px v30 frame (652 px head-to-sole, top margin 7) mapped to the native image
scale = 652 / hf
top = np.where(Fp.any(1))[0].min()
r0, r1 = int(top + (24 - 7) / scale), int(top + (306 - 7) / scale)
(Lf, Rf), (Lb, Rb) = edges(Fp), edges(Bp)
d = np.r_[np.abs(Lf - Lb)[r0:r1], np.abs(Rf - Rb)[r0:r1]]
res = dict(iou_full=round(iou(Fp, Bp), 4), iou_head=round(iou(Fp[:330], Bp[:330]), 4),
           edge_mae_native_px=round(float(np.nanmean(d)), 3), edge_mae_v30_px=round(float(np.nanmean(d)) * scale, 3),
           heights=dict(front=int(hf), back=int(hb)))
print(res)
json.dump(res, open(sys.argv[3], 'w'), indent=1)
out = np.zeros(Fp.shape + (3,), np.uint8) + 30
out[Fp & ~Bp] = (230, 80, 80)
out[Bp & ~Fp] = (80, 160, 240)
out[Fp & Bp] = (200, 200, 200)
Image.fromarray(out).save(sys.argv[2])
