"""A35: correct the depth of the front of the torso from features that two views of the turnaround show.

Usage: python twoview.py turnaround.png fit.glb out.glb [--spec twoview.json] [--passes 3] [--report r.json]
       [--sections sections.png]                              (horizontal sections before and after)
       python twoview.py turnaround.png fit.glb --check       (only the errors at the features)

The silhouette fit sees a mesh only at its outline. Inside it, a wrong depth stays hidden, because each view paints its
own picture on the mesh and is right again from its own side. A stripe that the front view shows at column x and the side
view at column u, on the same row, is one point in space: it says where the surface must be.
- the spec lists such points (pixels of turnaround.png: row, column on the character's left and right, side column);
- at each point the front surface of the mesh is measured, and the ratio r = wanted / present distance from a plane inside
  the torso (--plane, a column of the side view) is taken. A thin-plate spline through these ratios and through r = 1
  where the mesh is known to be right gives r for the whole front, separately for the left and the right half;
- the vertices in front of that plane move in z only: distance * r, r <= 1. The front outline cannot change, the back does not
  move, and the order of the points along z is kept, so the surface cannot fold.
- first, the ridge of the lace that the generator fused with the bust is smoothed away ("relax"): the lace is a mesh of
  its own since A34 (lace.py), and the groove behind the ridge would show below it.
--passes measures again and corrects what the smoothing left.
"""
import argparse
import json
import os

import numpy as np
import scipy.sparse as sp
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import RBFInterpolator

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out', nargs='?')
ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'twoview.json'))
ap.add_argument('--passes', type=int, default=3)
ap.add_argument('--smooth', type=float, default=0.02)
ap.add_argument('--check', action='store_true')
ap.add_argument('--report', default=None)
ap.add_argument('--sections', default=None)
args = ap.parse_args()

spec = json.load(open(args.spec))
m = trimesh.load(args.src, force='mesh', process=False)
V, F = np.array(m.vertices), m.faces
_, views = refviews.load(args.ref)
f, s = views['front'], views['side']
S, bot = f['bot'] - f['top'], f['bot']
Ss = s['bot'] - s['top']
ff, fs = refviews.feet_x(views, 'front', V), refviews.feet_x(views, 'side', V)


def model(row, col):
    return (col - f['cx']) / S + ff, (bot - row) / S


def side_z(u):
    return -((u - s['cx']) / Ss + fs)


def side_u(z):
    return s['cx'] - Ss * (z + fs)


def front(V, x, y):
    """largest z of the mesh at each (x, y)"""
    t = V[F]
    lo, hi, o = t[..., :2].min(1), t[..., :2].max(1), np.full(len(x), np.nan)
    for k, (a, b) in enumerate(zip(x, y)):
        A, B, C = t[(lo[:, 0] <= a) & (hi[:, 0] >= a) & (lo[:, 1] <= b) & (hi[:, 1] >= b)].transpose(1, 0, 2)
        with np.errstate(all='ignore'):
            d = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1])
            v = ((a - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (b - A[:, 1])) / d
            w = ((B[:, 0] - A[:, 0]) * (b - A[:, 1]) - (a - A[:, 0]) * (B[:, 1] - A[:, 1])) / d
        ok = (v >= 0) & (w >= 0) & (v + w <= 1)
        if ok.any():
            o[k] = (A[:, 2] + v * (B[:, 2] - A[:, 2]) + w * (C[:, 2] - A[:, 2]))[ok].max()
    return o


names, P = [], []  # row, half (+1 = character's left), column, side column
for n, pts in spec['features'].items():
    for row, cl, cr, u in pts:
        names += [n, n]
        P += [(row, 1, cl, u), (row, -1, cr, u)]
P = np.array(P, float)
px, py = model(P[:, 0], P[:, 2])
z0 = side_z(spec['plane'])
want = side_z(P[:, 3])
mid = spec['centre']
k = np.array(spec['kernel'], float)  # px across and along the figure that count as the same distance


def errors(V):
    return side_u(front(V, px, py)) - P[:, 3]


def table(e):
    return {n: [round(float(np.mean(e[[i for i, q in enumerate(names) if q == n]])), 1),
                round(float(np.abs(e[[i for i, q in enumerate(names) if q == n]]).max()), 1)] for n in spec['features']}


e0 = errors(V)
print('before', 'mean |error| %.1f px' % np.abs(e0).mean(), json.dumps(table(e0)))
if args.check:
    raise SystemExit


def rowcol(V):
    return bot - V[:, 1] * S, (V[:, 0] - ff) * S + f['cx']


row, col = rowcol(V)
q = spec['relax']
a, b, c, d = q['rows']
w = np.clip((row - a) / (b - a), 0, 1) * np.clip((d - row) / (d - c), 0, 1)
w *= np.clip((q['half'] + spec['fade'] - np.abs(col - mid)) / spec['fade'], 0, 1) * (V[:, 2] > z0)
i = np.where(w > 0)[0]
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V),) * 2).tocsr()
A.data[:] = 1
A = (sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A)[i]
for _ in range(q['steps']):
    V[i] += 0.5 * w[i, None] * (A @ V - V[i])
row, col = rowcol(V)
r0, r1, r2, r3 = spec['rows']  # full between r1 and r2, nothing outside r0 and r3
w = np.clip((row - r0) / (r1 - r0), 0, 1) * np.clip((r3 - row) / (r3 - r2), 0, 1)
lim = np.interp(row, *np.array(spec['limit'], float).T[:1], np.array(spec['limit'], float)[:, 1])
w *= np.clip((lim + spec['fade'] - np.abs(col - mid)) / spec['fade'], 0, 1)
near = (w > 0) & (V[:, 2] > z0)
fixed = np.array([(q, c) for q, cs in spec['fixed'] for c in cs], float)
for _ in range(args.passes):
    ratio = (want - z0) / (front(V, px, py) - z0)
    for h in (1, -1):
        a = (P[:, 1] == h) & np.isfinite(ratio)
        X = np.r_[np.c_[P[a, 0], np.abs(P[a, 2] - mid)], fixed] / k
        g = RBFInterpolator(X, np.r_[np.log(ratio[a]), np.zeros(len(fixed))], smoothing=args.smooth, degree=1)
        i = np.where(near & (h * (col - mid) > 0))[0]
        q = np.exp(np.clip(g(np.c_[row[i], np.minimum(np.abs(col[i] - mid), lim[i])] / k), np.log(.35), 0) * w[i])
        V[i, 2] = z0 + (V[i, 2] - z0) * q
e1 = errors(V)
print('after ', 'mean |error| %.1f px' % np.abs(e1).mean(), json.dumps(table(e1)))
if args.sections:
    q, rows, zoom = 5, spec['draw'], 2
    x0, x1, u0, u1 = 295, 405, 868, 975
    w, h = (x1 - x0) * q * zoom, (u1 - u0) * q * zoom
    img = Image.new('RGB', (w * len(rows), h), 'white')
    d = ImageDraw.Draw(img)
    font = ImageFont.load_default(30)
    for i, r in enumerate(rows):
        for U, colour in ((np.asarray(m.vertices), (150, 150, 150)), (V, (200, 30, 50))):
            cut = trimesh.intersections.mesh_plane(trimesh.Trimesh(U, F, process=False), [0, 1, 0], [0, (bot - r) / S, 0])
            a = ((cut[..., 0] - ff) * S + f['cx'] - x0) * q * zoom
            b = (side_u(cut[..., 2]) - u0) * q * zoom
            ok = (a.min(1) > 0) & (a.max(1) < w) & (b.min(1) > 0) & (b.max(1) < h)
            for a, b in zip(a[ok], b[ok]):
                d.line([i * w + a[0], b[0], i * w + a[1], b[1]], fill=colour, width=5)
        for row, _, c, u in P[np.abs(P[:, 0] - r) <= 1]:
            a, b = i * w + (c - x0) * q * zoom, (u - u0) * q * zoom
            d.ellipse([a - 9, b - 9, a + 9, b + 9], outline=(0, 110, 60), width=5)
        d.text((i * w + 20, h - 50), 'row %d' % r, fill='black', font=font)
        d.line([i * w, 0, i * w, h], fill=(200, 200, 200), width=2)
    img.resize((img.width // zoom, img.height // zoom), 1).save(args.sections)
trimesh.Trimesh(V, F, vertex_colors=m.visual.vertex_colors, process=False).export(args.out)
if args.report:
    json.dump(dict(points=len(P), mean_before=round(float(np.abs(e0).mean()), 2), mean_after=round(float(np.abs(e1).mean()), 2),
                   per_feature_mean_and_max=dict(before=table(e0), after=table(e1))), open(args.report, 'w'), indent=1)
