"""Give the face the profile of the side drawing: nose, bridge and lips move forwards, nothing moves up, down or
sideways, so that the front view stays as it is (A79).

The side drawing shows the head turned towards the viewer by about 20 degrees (headpose.py). For the rows of the spec the
outline of the face, turned like that, is brought to the drawn one: every row has a push (px, along +z) that fades out
sideways, and the pushes are found by a few rounds of measuring the outline and adding what is missing. The mesh is made
finer around the nose first (midpoints of the edges, every attribute and morph target halfway), because its vertices are
2-3 px apart there. The other meshes of the face (eyes, lids, lashes, brows) get the same push where they are.

Usage: python faceprofile.py in.glb out.glb [--spec faceprofile.json]
Spec, lengths in px (801 per height), y from `level` upwards, x from the middle of the figure forwards:
  turn    how far the head is turned in the drawing, degrees
  middle  x of the middle of the face
  fine    [[x0, y0, x1, y1, longest edge], ...]  where the mesh is made finer
  rows    [[y, edge, width, power], ...]  drawn outline at y, how far the push reaches sideways (px, at 1/e) and how flat
          it is on top (2 = bell, 4 and more = plateau); edge null = the push between those of the rows around it
"""
import argparse
import json
import os

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation as R

from glbedit import Glb

PX = 801.0
FACE = 'Sculpted skull and jaw'


def world(d, i, up):
    """matrix of node i in the rest pose"""
    M = np.eye(4)
    while i is not None:
        n, L = d['nodes'][i], np.eye(4)
        L[:3, :3] = R.from_quat(n.get('rotation', [0, 0, 0, 1])).as_matrix() * np.array(n.get('scale', [1, 1, 1]))
        L[:3, 3] = n.get('translation', [0, 0, 0])
        assert 'matrix' not in n
        M, i = L @ M, up.get(i)
    return M


def head_frame(g):
    """(where the mesh of the head stands in the rest pose, joint of the head), px: the head was moved back on its bone (A26)"""
    d = g.d
    up = {c: i for i, n in enumerate(d['nodes']) for c in n.get('children', [])}
    head = next(i for i, n in enumerate(d['nodes']) if n.get('name') == 'head')
    skin = d['skins'][0]
    bind = np.array(g.view(skin['inverseBindMatrices']))[skin['joints'].index(head)].reshape(4, 4).T
    M = world(d, head, up)
    T = M @ bind
    assert np.abs(T[:3, :3] - np.eye(3)).max() < 1e-3, 'the head is turned in the rest pose'
    return T[:3, 3] * PX, M[:3, 3] * PX


def outline(P, F, turn, rows, frame):
    """how far the face turned by `turn` degrees reaches forwards, at the heights `rows`"""
    a = np.radians(turn)
    at, joint = frame
    P = P + at - joint
    z = P[:, 2] * np.cos(a) - P[:, 0] * np.sin(a) + joint[2]
    P = P + joint
    E = np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, ::2]], axis=1), axis=0)
    y0, y1, z0, z1 = P[E[:, 0], 1], P[E[:, 1], 1], z[E[:, 0]], z[E[:, 1]]
    out = []
    for y in rows:
        k = (np.minimum(y0, y1) <= y) & (np.maximum(y0, y1) >= y) & (y0 != y1)
        t = (y - y0[k]) / (y1[k] - y0[k])
        out.append((z0[k] + t * (z1[k] - z0[k])).max())
    return np.array(out)


def finer(P, F, cols, boxes, level):
    """split the edges inside the boxes at their middle; cols = arrays of the vertices, which get the mean of both ends"""
    for x0, y0, x1, y1, longest in boxes:
        for _ in range(3):
            E, at = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], axis=1), axis=0, return_inverse=True)
            M = (P[E[:, 0]] + P[E[:, 1]]) / 2
            cut = (M[:, 0] > x0) & (M[:, 0] < x1) & (M[:, 1] - level > y0) & (M[:, 1] - level < y1) & (M[:, 2] > 30)
            cut &= np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) > longest
            if not cut.any():
                break
            new = np.where(cut, len(P) + np.cumsum(cut) - 1, -1)
            m = new[at.ravel()].reshape(3, -1).T   # per face the new vertices on its edges 01, 12, 20
            P = np.r_[P, M[cut]]
            cols = [np.r_[c, ((c[E[cut, 0]].astype(float) + c[E[cut, 1]]) / 2).astype(c.dtype)] for c in cols]
            out = []
            for f, e in zip(F, m):
                n = (e >= 0).sum()
                if n == 0:
                    out.append(f)
                elif n == 3:
                    out += [(f[0], e[0], e[2]), (e[0], f[1], e[1]), (e[2], e[1], f[2]), (e[0], e[1], e[2])]
                else:
                    r = next(i for i in range(3) if (e[i] >= 0) and (n == 1 or e[(i + 2) % 3] < 0))
                    a, b, c = f[r], f[(r + 1) % 3], f[(r + 2) % 3]
                    p, q = e[r], e[(r + 1) % 3]
                    out += [(a, p, c), (p, b, c)] if n == 1 else [(p, b, q), (a, p, q), (a, q, c)]
            F = np.array(out)
    return P, F, cols


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'), ap.add_argument('dst')
    ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'faceprofile.json'))
    args = ap.parse_args()
    spec = json.load(open(args.spec))
    level, mid = spec['level'], spec['middle']
    g = Glb(args.src)
    frame = head_frame(g)
    p = g.mesh(FACE)['primitives'][0]
    names = list(p['attributes'])
    cols = [np.array(g.view(p['attributes'][k])) for k in names] + [np.array(g.view(t['POSITION'])) for t in p['targets']]
    F = np.array(g.view(p['indices'])).reshape(-1, 3).astype(int)
    P = cols[0].astype(float) * PX
    n0 = len(P)
    P, F, cols = finer(P, F, cols, spec['fine'], level)
    print('vertices', n0, '->', len(P))

    rows = np.array([r[0] for r in spec['rows']], float)
    order = np.argsort(rows)
    rows = rows[order]
    edge = np.array([np.nan if r[1] is None else r[1] for r in spec['rows']], float)[order]
    width, power = (PchipInterpolator(rows, np.array([r[i] for r in spec['rows']], float)[order]) for i in (2, 3))
    held = ~np.isnan(edge)
    push = np.zeros(len(rows))

    def move(Q):
        y = np.clip(Q[:, 1] - level, rows[0], rows[-1])
        inside = (Q[:, 1] - level > rows[0]) & (Q[:, 1] - level < rows[-1]) & (Q[:, 2] > 30)
        d = PchipInterpolator(rows, push)(y)
        return np.where(inside, d * np.exp(-(np.abs(Q[:, 0] - mid) / width(y)) ** power(y)), 0)

    for i in range(12):
        now = outline(P + move(P)[:, None] * [0, 0, 1], F, spec['turn'], rows + level, frame)
        if i == 0:
            first = now
        push[held] += (edge - now)[held] / np.cos(np.radians(spec['turn']))
        push = np.clip(push, 0, spec['most'])
        push[~held] = np.interp(rows[~held], rows[held], push[held])
        push[[0, -1]] = 0
    now = outline(P + move(P)[:, None] * [0, 0, 1], F, spec['turn'], rows + level, frame)
    print('     y   drawn  before   after    push')
    for q in zip(rows, edge, first, now, push):
        print('%6.1f  %6.1f  %6.1f  %6.1f  %6.2f' % q)

    d = move(P)
    Q = P + d[:, None] * [0, 0, 1]
    # normals: of the moved surface where it moved, over vertices at the same place
    _, same = np.unique(np.round(P, 3), axis=0, return_inverse=True)
    same = same.ravel()
    N = np.zeros((same.max() + 1, 3))
    np.add.at(N, same[F].ravel(), np.repeat(np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]), 3, axis=0))
    N = N[same]
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    old = cols[names.index('NORMAL')].astype(float)
    old /= np.maximum(np.linalg.norm(old, axis=1, keepdims=True), 1e-12)
    t = np.clip(d / 0.5, 0, 1)[:, None]
    N = old * (1 - t) + N * t
    cols[names.index('NORMAL')] = (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)).astype('<f4')
    cols[0] = (Q / PX).astype('<f4')
    for k, i in zip(names, range(len(names))):
        was = g.d['accessors'][p['attributes'][k]]
        p['attributes'][k] = g.add(np.ascontiguousarray(cols[i]), 34962, k == 'POSITION')
        if was.get('normalized'):
            g.d['accessors'][-1]['normalized'] = True
    for t, c in zip(p['targets'], cols[len(names):]):
        assert list(t) == ['POSITION']
        t['POSITION'] = g.add(np.ascontiguousarray(c), 34962, True)
    p['indices'] = g.add(F.astype('<u4').ravel(), 34963)
    for name in spec['along']:
        for q in g.mesh(name)['primitives']:
            A = np.array(g.view(q['attributes']['POSITION'])).astype(float) * PX
            m = move(A)
            print(name, 'moved up to %.2f px' % m.max())
            q['attributes']['POSITION'] = g.add(((A + m[:, None] * [0, 0, 1]) / PX).astype('<f4'), 34962, True)
    g.pack()
    g.save(args.dst)
    print(args.dst)


if __name__ == '__main__':
    main()
