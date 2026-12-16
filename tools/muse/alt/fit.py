"""A8: deform a mesh in the A1 frame so its outline matches the turnaround in every view (no faces deleted).

Usage: python fit.py turnaround.png a1_full.glb in.glb out.glb [--iters 3] [--max-move 25] [--smooth 40]
       [--views front,side,back] [--keep-head 1.25,1.6] [--anchor Y] [--report fit.json]
  a1_full.glb  the undeformed A1: its feet register each view (refviews.feet_x), as in carve/reproject/bake

Per view and per image row, the model silhouette is a set of runs (spans of covered pixels), and so is the reference
figure. Each model run gets an affine map along the row onto the reference span it overlaps: its left edge moves to
the left end of the overlapped reference runs, unless that reference run also covers another model run further left
(a gap the model has and the reference does not stays), and the same on the right. Edges that would move more than
--max-move px stay. A vertex takes the map of the run it projects into, so a slab that is too thick and off to the
side is narrowed and shifted, keeping its own structure, instead of being cut (A7) or collapsed onto the outline.

Only the horizontal image axis is used: front and back move world x (their maps are averaged), the side view moves
world z. Heights do not change, so the top of the head stays on the reference top, where the v30 scorer registers.
The displacement field is smoothed over the mesh graph (--smooth Jacobi steps) to remove row-to-row noise. The
silhouettes are re-rasterised and the fit repeated --iters times. Vertex colours are kept: re-project or bake after.

--keep-head R0,R1 fades the displacement to zero inside R0 times the skull ellipsoid of hair.py/carve.py (full
motion beyond R1): the v30 head stays where it is, and narrowing the A1 hair cap around it makes the v30 skull poke
through. --anchor Y fades it to zero below height Y; off by default, because the v30 scorer centres each view on
the boots and lower legs together, and pinning the boots while the legs move shifts that centre (5 px in the side
view of A1, where the feet registration and the scorer's disagree).
"""
import argparse
import json

import numpy as np
import scipy.sparse as sp
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('a1')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--iters', type=int, default=3)
ap.add_argument('--max-move', type=float, default=25)
ap.add_argument('--smooth', type=int, default=40)
ap.add_argument('--views', default='front,side,back')
ap.add_argument('--keep-head', default=None)
ap.add_argument('--anchor', type=float, default=None)
ap.add_argument('--report', default=None)
args = ap.parse_args()

ref = np.asarray(Image.open(args.ref).convert('RGB')).astype(np.float32) / 255
dist = np.abs(ref - np.median(ref[:, :20], 1)[:, None, :]).sum(2) * 255
fg = ndi.binary_opening(dist > 36, iterations=1)
lab, n = ndi.label(fg)
fg = np.isin(lab, 1 + np.where(ndi.sum(fg, lab, range(1, n + 1)) > 2000)[0])
H, W = fg.shape
_, views = refviews.load(args.ref)
reg = trimesh.load(args.a1, force='mesh', process=False).vertices
m = trimesh.load(args.src, force='mesh', process=False)
V0 = m.vertices.copy()
V = V0.copy()
F = m.faces

# row-normalised adjacency for Jacobi smoothing
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V),) * 2).tocsr()
A.data[:] = 1
A = sp.diags(1 / np.maximum(A.sum(1).A1, 1)) @ A
fade = np.ones(len(V0))
if args.anchor is not None:
    fade *= np.clip((V0[:, 1] - args.anchor) / 0.08, 0, 1)
if args.keep_head:
    r0, r1 = map(float, args.keep_head.split(','))
    r = np.linalg.norm((V0 - [0, 0.905, -0.03]) / [0.10, 0.11, 0.095], axis=1)
    fade *= np.clip((r - r0) / (r1 - r0), 0, 1)
fade = fade[:, None]


def runs(mask):
    """Label image of horizontal runs (1-based, row-major) and their (row, left, right) pixel indices."""
    start = mask & ~np.pad(mask, ((0, 0), (1, 0)))[:, :-1]
    labr = np.cumsum(start.ravel()).reshape(mask.shape) * mask
    r, c = np.nonzero(start)
    end = mask & ~np.pad(mask, ((0, 0), (0, 1)))[:, 1:]
    return labr, np.stack([r, c, np.nonzero(end)[1]], 1)


def view_fit(k, fx):
    """Per-vertex horizontal displacement (px) that maps the model runs of view k onto the reference runs."""
    px, py, _ = refviews.to_px(views, k, V, fx)
    img = Image.new('L', (W, H), 0)
    dr = ImageDraw.Draw(img)
    for tri in np.stack([px, py], -1)[F]:
        dr.polygon([tuple(p) for p in tri], fill=1)
    mm = np.asarray(img).astype(bool)
    x0, x1 = refviews.SEG[k]
    mm[:, :x0] = mm[:, x1:] = False
    rf = fg.copy()
    rf[:, :x0] = rf[:, x1:] = False
    mlab, mr = runs(mm)
    rlab, rr = runs(rf)
    tl = mr[:, 1] - 0.5
    tr = mr[:, 2] + 0.5
    moved = 0
    for i, (row, a, b) in enumerate(mr):
        S = np.unique(rlab[row, max(a - 1, 0):b + 2])
        S = S[S > 0] - 1
        if len(S) == 0:
            continue
        # left edge: leftmost overlapped reference run, unless it also spans another model run on the left
        j = S[np.argmin(rr[S, 1])]
        other = np.unique(mlab[row, rr[j, 1]:a])
        if not (other > 0).any():
            t = rr[j, 1] - 0.5
            if abs(t - tl[i]) <= args.max_move:
                tl[i] = t
        j = S[np.argmax(rr[S, 2])]
        other = np.unique(mlab[row, b + 1:rr[j, 2] + 1])
        if not (other > 0).any():
            t = rr[j, 2] + 0.5
            if abs(t - tr[i]) <= args.max_move:
                tr[i] = t
        moved += tl[i] != mr[i, 1] - 0.5 or tr[i] != mr[i, 2] + 0.5
    # vertex -> run (the nearest covered pixel in its row when rounding lands just outside)
    ri = np.clip(np.round(py).astype(int), 0, H - 1)
    ci = np.clip(np.round(px).astype(int), 0, W - 1)
    lv = mlab[ri, ci]
    miss = lv == 0
    if miss.any():
        _, (iy, ix) = ndi.distance_transform_edt(mlab == 0, return_indices=True)
        lv[miss] = mlab[iy[ri[miss], ci[miss]], ix[ri[miss], ci[miss]]]
    i = lv - 1
    a, b = mr[i, 1] - 0.5, mr[i, 2] + 0.5
    scale = np.clip((tr[i] - tl[i]) / (b - a), 0.3, 3)
    mid = (px - (a + b) / 2) * scale + (tl[i] + tr[i]) / 2
    iou = (mm & rf).sum() / (mm | rf).sum()
    return mid - px, dict(runs=len(mr), runs_moved=int(moved), iou=round(float(iou), 4))


report = []
ks = args.views.split(',')
for it in range(args.iters):
    D = np.zeros_like(V)
    nx = np.zeros(len(V))
    rep = {}
    for k in ks:
        fx = refviews.feet_x(views, k, reg)
        s = views[k]['bot'] - views[k]['top']
        d, rep[k] = view_fit(k, fx)
        d = d / s
        if k == 'front':
            D[:, 0] += d
            nx += 1
        elif k == 'back':
            D[:, 0] -= d
            nx += 1
        else:
            D[:, 2] -= d
    D[:, 0] /= np.maximum(nx, 1)
    for _ in range(args.smooth):
        D = 0.5 * D + 0.5 * (A @ D)
    D *= fade
    V = V + D
    mag = np.linalg.norm(D, axis=1)
    rep['moved_mm'] = dict(mean=round(float(mag.mean() * 1000), 3), p99=round(float(np.percentile(mag, 99) * 1000), 3),
                           max=round(float(mag.max() * 1000), 3))
    print('iter', it, json.dumps(rep))
    report.append(rep)
final = {}
for k in ks:
    _, final[k] = view_fit(k, refviews.feet_x(views, k, reg))
print('final', json.dumps(final))
total = np.linalg.norm(V - V0, axis=1)
print('total displacement mm: mean %.2f p99 %.2f max %.2f' % (total.mean() * 1000, np.percentile(total, 99) * 1000,
                                                             total.max() * 1000))
M = trimesh.Trimesh(V, F, vertex_colors=m.visual.vertex_colors, process=False)
M.export(args.out)
if args.report:
    json.dump(dict(iters=report, final=final), open(args.report, 'w'), indent=1)
