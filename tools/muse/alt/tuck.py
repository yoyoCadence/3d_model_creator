"""A29: push the chest back to the drawn side profile once the ribbon that hangs in front of it is a separate mesh.

Usage: python tuck.py turnaround.png in.glb out.glb --exclude mask.png [--grow 2] [--rows 160,191] [--ramp 3]
       [--min-run 12] [--curve 2.5] [--smooth 10] [--report r.json]
  in.glb    the fitted A1 mesh in the model frame (fit.py / armpose.py output: feet y=0, height 1, facing +z)
  --exclude the pixels of the separate mesh (locks.py --mask), grown by --grow px

In the side view the choker ribbon tails are the front of the figure. The A1 generator fused them (and hair) into the
upper chest, and the silhouette fit (A8, fit.py) pulled the chest further onto them. fit.py cannot undo this: the
fused lumps reach as far as the hair in front of them, so the chest is not an edge of the model's silhouette. But a
point of the body cannot be outside the figure: the side-view figure without the ribbon's pixels bounds the chest for
every x. Per row, the front edge is the left end of the first run of at least --min-run figure pixels that are not
excluded (the drawn hair strands in front are narrower; where the run touches the excluded pixels, --grow - 1 px
further left: the mask is grown over the skin), smoothed over the rows. A
vertex in front of the edge moves back to it, or --curve * x^2 behind it (1/m, model height 1: the straps at |x| 0.042
are drawn 3-4 px behind the skin at the middle; constant beyond |x| 0.06, the shoulder). The motion fades out over --ramp rows outside --rows. It is smoothed
over the mesh graph (--smooth Jacobi steps) and the deeper of the two kept, so the edge of the region has no crease.
Vertex colours are kept: re-project and bake after, with the same pixels excluded.
"""
import argparse
import json

import numpy as np
import scipy.sparse as sp
import trimesh
from PIL import Image
from scipy import ndimage as ndi

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--exclude', required=True)
ap.add_argument('--grow', type=int, default=2)
ap.add_argument('--rows', default='160,191')
ap.add_argument('--ramp', type=float, default=3)
ap.add_argument('--min-run', type=int, default=12)
ap.add_argument('--curve', type=float, default=2.5)
ap.add_argument('--smooth', type=int, default=10)
ap.add_argument('--report', default=None)
args = ap.parse_args()

m = trimesh.load(args.src, force='mesh', process=False)
V, F = m.vertices.copy(), m.faces
ref, views = refviews.load(args.ref)
v = views['side']
s = v['bot'] - v['top']
fx = refviews.feet_x(views, 'side', V)
x0, x1 = refviews.SEG['side']
dist = np.abs(ref - np.median(ref[:, :20], 1)[:, None, :]).sum(2) * 255
fig = ndi.binary_opening(dist > 36, iterations=1)
ex = np.asarray(Image.open(args.exclude).convert('L')) > 127
r0, r1 = map(int, args.rows.split(','))
rows = np.arange(r0 - int(args.ramp), r1 + int(args.ramp) + 1)
edge = []
for r in rows:
    line = np.r_[0, (fig[r, x0:x1] & ~ex[r, x0:x1]).astype(int), 0]
    a, b = np.where(np.diff(line) == 1)[0], np.where(np.diff(line) == -1)[0]
    p = x0 + a[np.argmax(b - a >= args.min_run)]
    edge.append(p - (args.grow - 1) * ex[r, p - 1])
edge = ndi.gaussian_filter1d(np.array(edge, float), 1.5, mode='nearest')
zlim = -((edge - 0.5 - v['cx']) / s + fx)  # the side view's image right is -z

row = v['bot'] - V[:, 1] * s
w = np.clip(1 - np.maximum(r0 - row, row - r1) / args.ramp, 0, 1)
lim = np.interp(row, rows, zlim) - args.curve * np.minimum(np.abs(V[:, 0]), 0.06) ** 2
req = np.minimum(lim - V[:, 2], 0) * w
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V),) * 2).tocsr()
A.data[:] = 1
A = sp.diags(1 / np.maximum(A.sum(1).A1, 1)) @ A
sm = req.copy()
for _ in range(args.smooth):
    sm = 0.5 * sm + 0.5 * (A @ sm)
dz = np.minimum(req, sm)
V[:, 2] += dz
hit = (req < -1e-4) & (V[:, 1] < 0.80)  # hybrid.py cuts the body at 0.80
rep = dict(vertices=int(hit.sum()), mean_mm=round(float(-req[hit].mean() * 1000), 2),
           max_mm=round(float(-req[hit].min() * 1000), 2), edge_px={int(r): round(float(p), 1) for r, p in zip(rows, edge)})
print('tuck', json.dumps(rep))
trimesh.Trimesh(V, F, vertex_colors=m.visual.vertex_colors, process=False).export(args.out)
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
