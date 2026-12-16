"""A7: trim a mesh in the A1 frame to the turnaround's visual hull.

Usage: python carve.py turnaround.png a1_full.glb in.glb out.glb [--tol 5] [--below Y] [--keep-head]
       [--views front,side,back] [--min-faces 50]
  a1_full.glb  the uncarved A1: its feet register each view (refviews.feet_x), as in reproject/bake
  --tol PX     a face goes when its centre lands more than PX reference pixels outside the figure in any view
  --below Y    only faces below height Y may go (keeps the top of the head: the model's top is pinned to the
               reference top, and the v30 scorer scales every render by its topmost dark pixel)
  --keep-head  faces inside the skull ellipsoid of hair.py --cap are never cut: the scalp is one shell with the
               tail roots, and a cut there opens a hole through which the v30 skull shows

Multi-view image-to-3D does not reproduce the input silhouettes exactly: the A1 twin tails are thick slabs that
stick out of the reference outline by up to ~12 px (the whole figure has a 2-5 px rim). Every point of the real
figure projects inside the figure mask in all three orthographic views, so anything further out cannot be right.
The mask is the plain figure test (background distance > 36, not hole-filled), so gaps between strands count as
outside. Pieces under --min-faces faces left floating after the cut are dropped. Vertex colours are kept.
"""
import argparse

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ndi

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('a1')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--tol', type=float, default=5)
ap.add_argument('--below', type=float, default=None)
ap.add_argument('--keep-head', action='store_true')
ap.add_argument('--views', default='front,side,back')
ap.add_argument('--min-faces', type=int, default=50)
args = ap.parse_args()

ref = np.asarray(Image.open(args.ref).convert('RGB')).astype(np.float32) / 255
dist = np.abs(ref - np.median(ref[:, :20], 1)[:, None, :]).sum(2) * 255
fg = ndi.binary_opening(dist > 36, iterations=1)
lab, n = ndi.label(fg)
fg = np.isin(lab, 1 + np.where(ndi.sum(fg, lab, range(1, n + 1)) > 2000)[0])
out_px = ndi.distance_transform_edt(~fg)  # distance (px) to the nearest figure pixel
_, views = refviews.load(args.ref)
reg = trimesh.load(args.a1, force='mesh', process=False).vertices
m = trimesh.load(args.src, force='mesh', process=False)

C = m.vertices[m.faces].mean(1)
keep = np.ones(len(C), bool)
H, W = fg.shape
for k in args.views.split(','):
    px, py, _ = refviews.to_px(views, k, C, refviews.feet_x(views, k, reg))
    d = out_px[np.clip(np.round(py).astype(int), 0, H - 1), np.clip(np.round(px).astype(int), 0, W - 1)]
    print(k, 'faces outside by more than %g px: %d' % (args.tol, (d > args.tol).sum()))
    keep &= d <= args.tol
if args.below is not None:
    keep |= C[:, 1] >= args.below
if args.keep_head:
    keep |= np.linalg.norm((C - [0, 0.905, -0.03]) / [0.10, 0.11, 0.095], axis=1) < 1
M = trimesh.Trimesh(m.vertices, m.faces[keep], vertex_colors=m.visual.vertex_colors, process=False)
M.remove_unreferenced_vertices()
parts = sorted((p for p in M.split(only_watertight=False) if len(p.faces) >= args.min_faces), key=lambda p: -len(p.faces))
M = trimesh.util.concatenate(parts)
print(args.out, len(m.faces), '->', len(M.faces), 'faces,', len(parts), 'pieces')
M.export(args.out)
