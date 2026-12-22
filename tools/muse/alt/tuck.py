"""A29: push a mesh back (-z) where an added mesh hangs in front of it (the choker ribbon tails on the chest).

Usage: python tuck.py in.glb front.ply out.glb [--clear 0.0015] [--margin 0.002] [--falloff 0.008] [--ramp-y 0.004]
       [--depth 0.02] [--smooth 10] [--y0 Y] [--report r.json]
  in.glb     the fitted A1 mesh in the model frame (fit.py / armpose.py output: feet y=0, height 1, facing +z)
  front.ply  the added mesh in the same frame (locks.py --export)

The A1 generator fused the choker ribbon into the chest, and the silhouette fit (A8) then pulled the chest forward
onto the drawn ribbon, which the side view shows as the front of the figure: at the ribbon the A1 chest is 3-12 mm in
front of where the drawing puts the ribbon's back. The ribbon is now its own mesh (locks.py), so the fused fin is
taken out of the body: per turnaround row (slabs 1/801 high), the added mesh's x range and its back-most z; a vertex
within --margin of that x range and in front of (back z - --clear), but less than --depth in front of it (the A1 hair
locks that hang further forward beside the chest stay), moves back to it. The motion fades to zero over --falloff in
x beyond the margin and --ramp-y in height beyond the mesh's rows, and vertices above --y0 (the v30 neck and collar
replace the A1 there, hybrid.py --cut 0.80) do not move. The required motion is then smoothed over the mesh graph
(--smooth Jacobi steps) and the deeper of the two kept, so the flat bed under the ribbon gets soft edges. Vertex
colours are kept: re-project and bake after, with the ribbon's pixels excluded (locks.py --mask).
"""
import argparse
import json

import numpy as np
import scipy.sparse as sp
import trimesh

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('front')
ap.add_argument('out')
ap.add_argument('--clear', type=float, default=0.0015)
ap.add_argument('--margin', type=float, default=0.002)
ap.add_argument('--falloff', type=float, default=0.008)
ap.add_argument('--ramp-y', type=float, default=0.004)
ap.add_argument('--depth', type=float, default=0.02)
ap.add_argument('--smooth', type=int, default=10)
ap.add_argument('--y0', type=float, default=0.80)
ap.add_argument('--report', default=None)
args = ap.parse_args()

m = trimesh.load(args.src, force='mesh', process=False)
V0 = m.vertices.copy()
R = trimesh.load(args.front, force='mesh', process=False).vertices
dy = 1 / 801
b = np.floor(R[:, 1] / dy).astype(int)
bins = np.arange(b.min(), b.max() + 1)
xmin = np.full(len(bins), np.nan)
xmax, zb = xmin.copy(), xmin.copy()
for i, k in enumerate(bins):
    s = b == k
    if s.any():
        xmin[i], xmax[i], zb[i] = R[s, 0].min(), R[s, 0].max(), R[s, 2].min()
ok = ~np.isnan(xmin)
yc = (bins + 0.5) * dy
xmin, xmax, zb = (np.interp(yc, yc[ok], a[ok]) for a in (xmin, xmax, zb))

y = V0[:, 1]
lo, hi = yc[0], yc[-1]
wy = np.clip(1 - np.maximum(lo - y, y - hi) / args.ramp_y, 0, 1) * (y <= args.y0)
x0, x1, zl = np.interp(y, yc, xmin), np.interp(y, yc, xmax), np.interp(y, yc, zb) - args.clear
out = np.maximum(x0 - args.margin - V0[:, 0], V0[:, 0] - x1 - args.margin)
wx = np.clip(1 - out / args.falloff, 0, 1)
z = V0[:, 2]
req = np.where((z > zl) & (z < zl + args.depth), zl - z, 0) * wx * wy

F = m.faces
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V0),) * 2).tocsr()
A.data[:] = 1
A = sp.diags(1 / np.maximum(A.sum(1).A1, 1)) @ A
sm = req.copy()
for _ in range(args.smooth):
    sm = 0.5 * sm + 0.5 * (A @ sm)
dz = np.minimum(req, sm) * (y <= args.y0)
V = V0.copy()
V[:, 2] += dz
moved = dz < -1e-5
rep = dict(moved=int(moved.sum()), required=int((req < -1e-5).sum()),
           dz_mm=dict(mean=round(float(-dz[moved].mean() * 1000), 2) if moved.any() else 0,
                      max=round(float(-dz.min() * 1000), 2)),
           y=[round(float(lo), 4), round(float(hi), 4)])
print('tuck', json.dumps(rep))
trimesh.Trimesh(V, F, vertex_colors=m.visual.vertex_colors, process=False).export(args.out)
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
