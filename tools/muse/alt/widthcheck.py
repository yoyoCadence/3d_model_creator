"""A62: width of the figure in the front view, row by row, against the drawing.

Usage: python widthcheck.py turnaround.png [--rows 281,334] name=model.glb ...

A mean colour difference over the whole figure hardly sees a waist that is 5 px too wide on each side. This counts it:
model minus drawing in turnaround pixels, without the parts that hang beside the body (arms, hands, hair).
"""
import argparse

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import refviews
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('models', nargs='+')
ap.add_argument('--rows', default='281,334')
ap.add_argument('--without', default='sleeve,hand,tail,hair,side bow')
args = ap.parse_args()
rows = np.arange(*map(int, args.rows.split(',')))
_, loaded = refviews.load(args.ref)
view = refviews.edges(loaded)['front']
S = view['bot'] - view['top']
OFF = np.array([-0.0028, 0, -0.044])
im = np.asarray(Image.open(args.ref).convert('RGB')).astype(float)
drawn = []
for r in rows:
    lab, _ = ndi.label(np.abs(im[r] - [200, 201, 205]).max(-1) >= 22)  # what is joined to the middle of the figure
    c = np.nonzero(lab == lab[351])[0]
    drawn.append(c[-1] + 1 - c[0])
for item in args.models:
    name, path = item.split('=', 1)
    g = Glb(path)
    span = np.tile([1e9, -1e9], (len(rows), 1))
    for mesh in g.d['meshes']:
        if any(k in mesh['name'].lower() for k in args.without.split(',')):
            continue
        for p in mesh['primitives']:
            P = np.array(g.view(p['attributes']['POSITION']), float) + OFF
            f = np.array(g.view(p['indices'])).reshape(-1, 3)
            e = np.vstack([f[:, [0, 1]], f[:, [1, 2]]])
            A, B = P[e[:, 0]], P[e[:, 1]]
            ra, rb = view['bot'] - A[:, 1] * S, view['bot'] - B[:, 1] * S
            for i, r in enumerate(rows + 0.013):  # not through a vertex
                m = (ra - r) * (rb - r) < 0
                x = (A[m, 0] + (B[m, 0] - A[m, 0]) * (ra[m] - r) / (ra[m] - rb[m])) * S
                x = x[np.abs(x) < 150]
                if len(x):
                    span[i] = min(span[i, 0], x.min()), max(span[i, 1], x.max())
    d = span[:, 1] - span[:, 0] - drawn
    print(f'{name:8s} mean {np.abs(d).mean():.1f} px, most {np.abs(d).max():.1f} px;', ' '.join(f'{r}:{x:+.0f}' for r, x in list(zip(rows, d))[::4]))
