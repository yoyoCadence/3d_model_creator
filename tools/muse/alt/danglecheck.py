"""A37: do the hanging parts swing, and do they stay out of the body while they do?

Usage: python danglecheck.py model.glb name=springcheck_dir [name=springcheck_dir ...] [--ref dir] [--report r.json] [--inside]

Reads the vertex dumps of springcheck.cjs (spring_dangle.json). Per moment and loose piece: how far the lowest tenth of
the piece is from where the rigid part would be (--ref: the same script with the model without these springs), and how
deep its vertices lie under the nearest surface (body, skull). Depth and distance in px of the turnaround (1/801
of the height). A47: the front hair counts too, when the model has it (springcheck.cjs then needs its name); A49: the twin
tails when they are among the dumps; A59: the bows at the sides of the head (spring_sidebow.json). --inside (A47): the body
is open at the neck, and near its rim the nearest faces look the wrong way; so a vertex only counts when the surfaces also
lie on both sides of it along two horizontal lines. What already lies under the surface in the first dump (the roots) does not count.
"""
import json
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from glbedit import Glb

SURF = ('A1 projected body', 'Sculpted skull and jaw')
PARTS = ('A28 face locks', 'A29 choker ribbon', 'A36 sleeve bows')
args = sys.argv[1:]
ref, out_path, report = None, None, {}
inside_too = '--inside' in args
args = [a for a in args if a != '--inside']
if '--report' in args:
    i = args.index('--report')
    out_path = args[i + 1]
    del args[i:i + 2]
if '--ref' in args:
    i = args.index('--ref')
    ref = json.load(open(args[i + 1] + '/springcheck.json'))['dumps']
    del args[i:i + 2]
g = Glb(args[0])
PARTS = tuple(m for m in PARTS + ('A47 front hair',) if g.mesh(m))
first = next(iter(json.load(open(args[1].split('=')[1] + '/springcheck.json'))['dumps'].values()))
PARTS += tuple(m for m in ('A45 tails',) if m in first)  # A49: the twin tails when they were dumped too
if 'A55 skin' in first:  # A59: later models, with what was dumped of them
    SURF = ('A55 skin', 'Sculpted skull and jaw')
    PARTS = tuple(m for m in PARTS + ('A59 side bows',) if m in first)
faces, piece = {}, {}
for m in SURF + PARTS:
    p = g.mesh(m)['primitives'][0]
    n = g.d['accessors'][p['attributes']['POSITION']]['count']
    F = faces[m] = np.array(g.view(p['indices'])).reshape(-1, 3).astype(int)
    if m in PARTS:
        E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
        piece[m] = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), directed=False)[1]


def between(P, T):
    """is there surface T on both sides of the points P, along x and along z?"""
    out = np.ones(len(P), bool)
    for u, w in ((0, 2), (2, 0)):
        a, b, c = (T[:, i][:, [u, 1]] for i in range(3))
        e, f = b - a, c - a
        det = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]
        ok = np.abs(det) > 1e-14
        a, e, f, det, z = a[ok], e[ok], f[ok], det[ok], T[ok][:, :, w]
        for i in np.nonzero(out)[0]:
            q = P[i, [u, 1]] - a
            s, t = (q[:, 0] * f[:, 1] - q[:, 1] * f[:, 0]) / det, (e[:, 0] * q[:, 1] - e[:, 1] * q[:, 0]) / det
            hit = (s >= 0) & (t >= 0) & (s + t <= 1)
            d = (z[:, 0] + s * (z[:, 1] - z[:, 0]) + t * (z[:, 2] - z[:, 0]))[hit] - P[i, w]
            out[i] = (d > 0).any() and (d < 0).any()
    return out


def depths(dump):
    """signed depth under the nearest surface point, per part vertex"""
    C, N, tris = [], [], []
    for m in SURF:
        P = np.reshape(dump[m], (-1, 3))
        T = P[faces[m]]
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        ok = np.linalg.norm(n, axis=1) > 1e-12
        tris.append(T[ok])
        C.append(T[ok].mean(1))
        N.append(n[ok] / np.linalg.norm(n[ok], axis=1)[:, None])
    C, N = np.vstack(C), np.vstack(N)
    tree, out = cKDTree(C), {}
    for m in PARTS:
        P = np.reshape(dump[m], (-1, 3))
        d, i = tree.query(P, k=5)
        s = np.median(((P[:, None] - C[i]) * N[i]).sum(2), 1)  # five faces vote: single normals are noisy
        out[m] = np.where(d[:, 0] < 0.03, -s, 0) * 801
        if inside_too:
            k = np.nonzero(out[m] > 1)[0]
            out[m][k[~between(P[k], np.vstack(tris))]] = 0
    return out


for a in args[1:]:
    name, folder = a.split('=')
    dumps = json.load(open(folder + '/springcheck.json'))['dumps']
    base = None
    total = []
    for key, dump in dumps.items():
        D = depths(dump)
        base = base or {m: D[m] > 1 for m in PARTS}
        row = []
        for m in PARTS:
            for k in range(piece[m].max() + 1):
                s = piece[m] == k
                P = np.reshape(dump[m], (-1, 3))[s]
                deep = np.where(base[m][s], 0, D[m][s])
                swing = 0
                if ref:
                    R = np.reshape(ref[key][m], (-1, 3))[s]
                    y0 = np.reshape(ref['idle'][m], (-1, 3))[s][:, 1]
                    low = y0 <= np.quantile(y0, 0.1)
                    swing = np.linalg.norm(P[low].mean(0) - R[low].mean(0)) * 801
                row.append((m[:3] + str(k), swing, max(0, deep.max()), int((deep > 2).sum())))
        total.append((key, row))
        report.setdefault(name, {})[key] = {n: dict(swing=round(float(s), 1), depth=round(float(d), 1), vertices=c) for n, s, d, c in row}
        bad = [f'{n}:{d:.0f}px/{c}' for n, _, d, c in row if c > 5]
        print(f'{name:6s} {key:7s} swing max {max(r[1] for r in row):5.1f} px  vertices >2 px under a surface '
              f'{sum(r[3] for r in row):5d}  {" ".join(bad)}')
    print(f'{name:6s} total  >2 px: {sum(r[3] for _, row in total for r in row)}')
if out_path:
    json.dump(report, open(out_path, 'w'), indent=1)
