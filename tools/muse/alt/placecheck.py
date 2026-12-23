"""A76: is every part where the drawing has it? For each part (mesh) and view: the shift, in px, that brings the picture of the
model closest to the drawing around that part.

Usage: python placecheck.py turnaround.png DIR [--reach 6] [--part NAME] [--by piece] [--csv out.csv]
(DIR = output of tonecheck.py, for --by piece also run with --by piece)

A part that has to go the same way in the front view and the other way in the back view stands beside its place; the same way
on the screen in both views means that the middle of a view is taken wrongly (or that the part is drawn differently).
Needs REFVIEWS_FEET like every tool that places parts (refviews.placed).
gain = how much of the colour difference the shift takes away. Without much gain the shift says nothing.
"""
import argparse
import csv
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

import refviews
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('dir')
ap.add_argument('--reach', type=int, default=6)
ap.add_argument('--part')
ap.add_argument('--by', choices=['mesh', 'piece'], default='mesh')
ap.add_argument('--csv')
args = ap.parse_args()
folder = Path(args.dir)
_, views = refviews.load(args.ref)
views = refviews.placed(views)
ref = Image.open(args.ref).convert('RGB')
names = [m['name'] for m in Glb(folder / 'ids.glb').d['meshes']]
N = 2  # texels per px


def cut(image, x0, y0, k, w, h, soft=0):
    """the picture with N texels per px: x0, y0 = its upper left corner in the picture, k = pixels of the picture per px"""
    a = np.asarray(image, float)
    if soft:
        a = ndi.gaussian_filter(a, (soft * k, soft * k, 0))
    y, x = np.mgrid[:h * N, :w * N]
    return np.stack([ndi.map_coordinates(a[..., c], [y0 + (y + 0.5) / N * k - 0.5, x0 + (x + 0.5) / N * k - 0.5], order=1, mode='nearest')
                     for c in range(3)], -1)


rows = []
for view in ('front', 'back', 'side'):
    v = views[view]
    size = v['bot'] - v['top']
    im, ids = (Image.open(folder / d / f'{view}.png').convert('RGB') for d in ('colour', 'ids'))
    k = im.size[1] / (1.04 * size)
    w, h = int(im.size[0] / k), int(1.04 * size)
    A = rgb2lab(cut(ref, v['cx'] - w / 2, v['bot'] - 1.02 * size, 1, w, h) / 255)
    B = rgb2lab(cut(im, 0, 0, k, w, h, 0.45) / 255)
    j = np.asarray(ids).astype(int)
    c = j[np.minimum(((np.arange(h * N) + 0.5) / N * ids.size[1] / im.size[1] * k).astype(int), len(j) - 1)][:, np.minimum(((np.arange(w * N) + 0.5) / N * ids.size[0] / im.size[0] * k).astype(int), j.shape[1] - 1)]
    piece = (c[..., 1] - 8) // 16 + 16 * ((c[..., 2] - 8) // 16)
    code = np.where((np.abs((c - 8) % [12, 16, 16]) < 1).all(-1), (c[..., 0] - 8) // 12 * 256 + (piece if args.by == 'piece' else 0), -1)
    back = {n: np.median(X[:40].reshape(-1, 3), 0) for n, X in (('A', A), ('B', B))}
    B = np.where((np.linalg.norm(B - back['B'], axis=-1) < 2)[..., None], back['A'], B)  # both on the same backdrop
    for i in np.unique(code[code >= 0]):
        name, mask = names[i // 256] if i // 256 < len(names) else '', code == i
        if not name or args.part and args.part != name or mask.sum() < 60 * N * N:
            continue
        lab, n = ndi.label(ndi.binary_dilation(mask, iterations=3))
        for q in range(1, n + 1):
            m = ndi.binary_dilation(mask & (lab == q), iterations=4 * N)
            if (mask & (lab == q)).sum() < 60 * N * N:
                continue
            yy, xx = np.nonzero(m)
            r = args.reach * N
            ok = (yy >= r) & (yy < h * N - r) & (xx >= r) & (xx < w * N - r)
            yy, xx = yy[ok], xx[ok]
            some = np.random.default_rng(0).permutation(len(yy))[:9000]
            area, mid = len(yy) / N / N, (xx.mean(), yy.mean())
            yy, xx = yy[some], xx[some]
            a = A[yy, xx]
            cost = np.array([[np.minimum(np.linalg.norm(a - B[yy - dy, xx - dx], axis=1), 30).mean() for dx in range(-r, r + 1)] for dy in range(-r, r + 1)])
            y, x = np.unravel_index(cost.argmin(), cost.shape)

            def fine(line, p):
                if 0 < p < len(line) - 1:
                    l, o, u = line[p - 1:p + 2]
                    return p + 0.5 * (l - u) / max(l - 2 * o + u, 1e-9)
                return p
            rows.append(dict(part=name[:18] + f' #{i % 256}' * (args.by == 'piece'), view=view, x=round(mid[0] / N - w / 2), y=round(1.02 * size - mid[1] / N), px=round(area),
                             right=round((fine(cost[y], x) - r) / N, 1), up=round(-(fine(cost[:, x], y) - r) / N, 1),
                             now=round(cost[r, r], 2), then=round(cost.min(), 2), gain=round(100 * (1 - cost.min() / cost[r, r]))))
rows.sort(key=lambda r: -r['px'] * (r['now'] - r['then']))
print('part                     view    x    y     px  right    up    now   then  gain %')
for r in rows:
    print(f"{r['part'][:24]:24s} {r['view']:5s} {r['x']:4d} {r['y']:4d} {r['px']:6d} {r['right']:6.1f} {r['up']:5.1f} {r['now']:6.2f} {r['then']:6.2f} {r['gain']:5d}")
if args.csv:
    with open(args.csv, 'w', newline='') as f:
        o = csv.DictWriter(f, rows[0].keys())
        o.writeheader()
        o.writerows(rows)
