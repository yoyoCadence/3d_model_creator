"""A57: take the streaks out of the painted skin above the stockings.

The legs of A40 took the colour of the thighs from the few rows that the drawing shows between hem and lace and drew it up
and down; every small difference along the row became a stripe. This keeps how dark each height is and the slow change
round the leg, and takes the rest away.

Usage: python skinwash.py in.glb out.glb [--mesh "A40 legs"] [--pieces 0,14] [--round 0.12] [--along 3]

pieces = pieces of the mesh, each with its own rectangle in the picture, u round the leg; round = width of the blur round
the leg (share of the turn), along = blur along the leg (picture px)
"""
import argparse
import io

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--mesh', default='A40 legs')
ap.add_argument('--pieces', default='0,14')
ap.add_argument('--round', type=float, default=0.12)
ap.add_argument('--along', type=float, default=3)
args = ap.parse_args()

g = Glb(args.glb)
prim = g.mesh(args.mesh)['primitives'][0]
uv, piece = np.array(g.view(prim['attributes']['TEXCOORD_0']), float), g.pieces(args.mesh)
img = np.array(Image.open(io.BytesIO(g.image(args.mesh))).convert('RGB'), float)
for k in map(int, args.pieces.split(',')):
    box = uv[piece == k] * img.shape[1::-1]
    (x0, y0), (x1, y1) = box.min(0).round().astype(int), box.max(0).round().astype(int)
    part = img[y0:y1, x0:x1]
    before = np.abs(np.diff(part, axis=1)).mean()
    level = np.median(part, axis=1, keepdims=True)  # bits of lace or garter in a row do not count
    turn = ndi.gaussian_filter1d(np.clip(part - level, -25, 25), args.round * (x1 - x0), axis=1, mode='wrap')
    part = ndi.gaussian_filter1d(level + turn, args.along, axis=0, mode='nearest')
    grown = np.pad(part, ((2, 2), (2, 2), (0, 0)), 'edge')  # the margin round the rectangle
    grown[:, :2], grown[:, -2:] = grown[:, -4:-2], grown[:, 2:4]
    h, w = img.shape[:2]
    a, b, c, d = max(y0 - 2, 0), min(y1 + 2, h), max(x0 - 2, 0), min(x1 + 2, w)
    img[a:b, c:d] = grown[a - y0 + 2:b - y0 + 2, c - x0 + 2:d - x0 + 2]
    print(f'{args.mesh} piece {k}: {x1 - x0} x {y1 - y0} px, step from pixel to pixel {before:.2f} -> {np.abs(np.diff(part, axis=1)).mean():.2f}')
jpg = io.BytesIO()
Image.fromarray(img.round().clip(0, 255).astype(np.uint8)).save(jpg, 'JPEG', quality=95, subsampling=0)
look = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
look['index'] = g.add_texture(args.mesh, jpg.getvalue())
g.pack(textures=True)
g.save(args.out)
