"""A43: what is under the skirt. A39 closed it with a flat dark lid at the height of the thigh tops and a dark panel
between the legs. That is enough while the skirt hangs, but it flies up in a jump (A42), and then the lid stays behind as
an angular black slab, and the backdrop shows between two tiers.

Usage: python petticoat.py in.glb out.glb      (in: A41, before dangle.py --spec dangle_petticoat.json)

In the mesh "A39 skirt" the lid and the panel make room for four dark parts:
- shorts: a leg tube round the top of each thigh, on the thigh bone below and on the hips above, and the hips between them;
- a steep lid from the innermost tier up to the hips, so that it is out of sight when its rim rises with the skirt;
- the inside of the innermost tier (seen between the legs) and of the red tier (seen through the slit).
"""
import sys

import numpy as np
import trimesh
from scipy.interpolate import PchipInterpolator

from glbedit import Glb

MESH, LEGS = 'A39 skirt', 'A40 legs'
RED, INNER, LID, PANEL, ROUND = 5, 7, 8, 9, 289  # pieces of the mesh, vertices per row (skirt.py)
src, out = sys.argv[1:]
g = Glb(src)
attr = {k: np.array(g.view(i)) for k, i in g.mesh(MESH)['primitives'][0]['attributes'].items()}
piece = g.pieces(MESH)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
legs = np.array(g.view(g.mesh(LEGS)['primitives'][0]['attributes']['POSITION']), float)
grid = lambda k: attr['POSITION'][piece == k].reshape(-1, ROUND, 3).astype(float)
axis = lambda P: (P.reshape(-1, 3).min(0) + P.reshape(-1, 3).max(0)) / 2
V, F, JW = [], [], []


def rows(P, facing, thigh=None, low=0.0):
    """rings (rows, around, 3), the last point of a ring being the first again; facing: 1 outwards, -1 inwards / down.
    thigh: joint that the points below `low` hang on, over 0.1 into the hips"""
    m, n = P.shape[:2]
    a = (np.arange(m - 1)[:, None] * n + np.arange(n - 1)).ravel()
    f = np.vstack([np.c_[a, a + n, a + 1], np.c_[a + 1, a + n, a + n + 1]])
    c, q = P.mean((0, 1)), P.reshape(-1, 3)
    nrm = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    if (nrm * (q[f].mean(1) - c)).sum() * facing < 0:
        f = f[:, ::-1]
    F.append(f + sum(map(len, V)))
    V.append(q)
    h = np.zeros(len(q)) if thigh is None else np.clip((q[:, 1] - low) / 0.1, 0, 1)
    h = 1 - h * h * (3 - 2 * h) if thigh is not None else h
    JW.append((np.c_[np.where(h < 1, names.index('hips'), 0), np.where(h > 0, names.index(thigh or 'hips'), 0), np.zeros((len(q), 2))],
               np.c_[1 - h, h, np.zeros((len(q), 2))]))


t = np.linspace(0, 2 * np.pi, 49)
oval = lambda c, rx, rz: np.stack([c[0] + rx * np.sin(t), np.full(len(t), c[1]), c[2] + rz * np.cos(t)], -1)
top = legs[legs[:, 1] > legs[:, 1].max() - 0.012]
mid = axis(grid(RED))[0]
for s, bone in ((1, 'thigh.L'), (-1, 'thigh.R')):
    q = top[(top[:, 0] - mid) * s > 0]
    c, r = axis(q), (q.max(0) - q.min(0)) / 2
    y = legs[:, 1].max()
    #        height, wider than the thigh, how far the middle has moved to that of the hips
    form = np.array([(-0.012, 1.04, 0), (0.005, 1.05, 0), (0.03, 1.08, 0.08), (0.055, 1.08, 0.16), (0.08, 0.98, 0.25), (0.1, 0.6, 0.3), (0.105, 0.05, 0.3)])
    form = PchipInterpolator(np.arange(len(form)), form)(np.linspace(0, len(form) - 1, 19)) + [y, 0, 0]
    to = np.array([mid, 0, axis(grid(4))[2] + 0.008])
    rows(np.stack([oval([*(c + (to - c) * m)[[0]], h, (c + (to - c) * m)[2]], r[0] * w, r[2] * w) for h, w, m in form]), 1, bone, y - 0.012)
hip = np.array([mid, y + 0.087, axis(grid(4))[2] + 0.006])
a = np.radians([-88, -65, -40, -15, 10, 35, 60, 88])
rows(np.stack([oval(hip + [0, 0.06 * np.sin(v), 0], 0.08 * np.cos(v), 0.066 * np.cos(v)) for v in a]), 1)
rim = grid(LID)[0]
turn = np.arctan2(rim[:, 0] - hip[0], rim[:, 2] - hip[2])
ring = lambda h, rx, rz: np.stack([hip[0] + rx * np.sin(turn), np.full(ROUND, h), hip[2] + rz * np.cos(turn)], -1)
lid = np.stack([rim, ring(y + 0.066, 0.1, 0.084), ring(y + 0.1, 0.05, 0.04)])
n0 = len(V)
rows(lid, -1)
down = np.cross(*(np.diff(V[n0][F[n0] - sum(map(len, V[:n0]))], axis=1).transpose(1, 0, 2)))[:, 1].mean()
if down > 0:
    F[n0] = F[n0][:, ::-1]
P = grid(INNER)
c = axis(P)
rows(c + (P - c) * [0.985, 1, 0.985], -1)
P = grid(RED)
c = axis(P)
P = P[:, np.r_[0:ROUND - 1:6, ROUND - 1]]  # coarse, and a little inside the pleats
P = P[[i for i in range(0, len(P), 3) if P[i, :, 1].min() > 0.462]]
rows(c + (P - c) * [0.955, 1, 0.955], -1)

V, F = np.vstack(V), np.vstack(F)
N = np.array(trimesh.Trimesh(V, F, process=False).vertex_normals)
dark = attr['TEXCOORD_0'][np.where(piece == PANEL)[0][0]]
add = dict(POSITION=V, NORMAL=N, TEXCOORD_0=np.tile(dark, (len(V), 1)), JOINTS_0=np.vstack([j for j, _ in JW]), WEIGHTS_0=np.vstack([w for _, w in JW]))
assert set(add) == set(attr) and np.linalg.norm(N, axis=1).min() > 0.5
g.grow(MESH, np.isin(piece, (LID, PANEL)), add, F + len(piece))
g.pack()
g.save(out)
k = g.pieces(MESH)
print(out, len(V), 'vertices,', len(F), 'faces; new pieces', sorted(set(k[-len(V):])))
