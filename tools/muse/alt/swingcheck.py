"""A42: does the skirt swing, how high does it fly, and do the legs come through it?

Usage: python swingcheck.py name=model.glb=springcheck_dir ... [--report r.json]

Reads the dumps of springcheck.cjs (spring_swing.json: "A39 skirt" and "A40 legs", from A51 on also its mesh with the tiers, as an extra mesh). Per moment:
- hem: how far the hem has risen from the first dump, less what the waistband has: median, lowest and highest over 36
  directions (px of the turnaround, 1/801 of the height);
- through: vertices of the legs (and of the shorts on them, A43) that lie outside the outermost tier at their own height and direction, and how far (px);
- bows: share of the vertices of the waist bows that are more than 1.5 px under the tiers (some always are: roots, backs),
  where the mesh of A52 was dumped, too.
"""
import json
import sys

import numpy as np

from glbedit import Glb

# mesh with the tiers, its pieces: over, red, under; the waistband
WHERE = [('A76 skirt tiers', (8, 10, 12), 0), ('A69 skirt tiers', (8, 10, 12), 0), ('A68 skirt tiers', (8, 10, 12), 0), ('A66 skirt tiers', (8, 10, 12), 0), ('A61 skirt tiers', (8, 10, 12), 0), ('A62 skirt tiers', (8, 10, 12), 0), ('A57 skirt tiers', (8, 10, 12), 0), ('A51 skirt tiers', (6, 8, 10), 0), ('A39 skirt', (4, 5, 6), 1)]
args = sys.argv[1:]
out = None
if '--report' in args:
    i = args.index('--report')
    out = args[i + 1]
    del args[i:i + 2]
B = 36


def sector(P, c):
    return ((np.arctan2(P[:, 0] - c[0], P[:, 2] - c[2]) / (2 * np.pi) + 0.5) * B).astype(int) % B


report = {}
for a in args:
    name, model, folder = a.split('=')
    g = Glb(model)
    mesh, TIERS, band = next(w for w in WHERE if g.mesh(w[0]))
    F = np.array(g.view(g.mesh(mesh)['primitives'][0]['indices'])).reshape(-1, 3).astype(int)
    piece = g.pieces(mesh)
    faces = F[np.isin(piece[F[:, 0]], TIERS)]
    hem = piece == TIERS[-1]
    a = g.mesh('A39 skirt')['primitives'][0]['attributes']
    thigh = [i for i, j in enumerate(g.d['skins'][0]['joints']) if g.d['nodes'][j]['name'].startswith('thigh.')]
    shorts = (np.array(g.view(a['WEIGHTS_0'])) * np.isin(np.array(g.view(a['JOINTS_0'])), thigh)).sum(1) > 0.5
    first = None
    for key, dump in json.load(open(folder + '/springcheck.json'))['dumps'].items():
        P, L, X = (np.reshape(dump[m], (-1, 3)) for m in (mesh, 'A40 legs', 'A39 skirt'))
        L = np.vstack([L, X[shorts]])
        c = P[piece == band].mean(0)  # the waistband
        low = np.array([P[hem][sector(P[hem], c) == k][:, 1].min() for k in range(B)])
        first = low - c[1] if first is None else first
        up = (low - c[1] - first) * 801
        # radius of the surface in the direction and at the height of each leg vertex: densely sampled faces
        T = P[faces]
        w = np.array([[i, j, 6 - i - j] for i in range(7) for j in range(7 - i)]) / 6
        Q = np.einsum('wk,fkd->wfd', w, T).reshape(-1, 3)
        cell = lambda X: (np.floor((np.arctan2(X[:, 0] - c[0], X[:, 2] - c[2]) / (2 * np.pi) + 0.5) * 180).astype(int) % 180) * 1000 \
            + np.clip(np.floor(X[:, 1] * 250).astype(int) + 100, 0, 999)
        rad = np.zeros(180000)
        np.maximum.at(rad, cell(Q), np.hypot(Q[:, 0] - c[0], Q[:, 2] - c[2]))
        under = None
        bows = next((m for m in ('A70 bows', 'A66 bows', 'A52 bows') if m in dump), None)
        if bows or mesh == 'A51 skirt tiers':  # all tiers, by direction and height
            K = np.reshape(dump[bows], (-1, 3)) if bows else X[np.isin(g.pieces('A39 skirt'), range(1, 25))]
            Q = np.einsum('wk,fkd->wfd', w, P[F]).reshape(-1, 3)
            every = np.zeros(180000)
            np.maximum.at(every, cell(Q), np.hypot(Q[:, 0] - c[0], Q[:, 2] - c[2]))
            under = float((every[cell(K)] - np.hypot(K[:, 0] - c[0], K[:, 2] - c[2]) > 1.5 / 801).mean())
        gap = np.hypot(L[:, 0] - c[0], L[:, 2] - c[2]) - rad[cell(L)]
        gap = np.where(rad[cell(L)] > 0, gap, 0) * 801
        bad = gap > 1
        report.setdefault(name, {})[key] = dict(hem_median=round(float(np.median(up)), 1), hem_max=round(float(up.max()), 1),
                                                hem_min=round(float(up.min()), 1), through=int(bad.sum()), depth=round(float(gap.max()), 1), **({} if under is None else {'bows': round(under, 3)}))
        print(f'{name:8s} {key:8s} hem {np.median(up):6.1f} px ({up.min():6.1f} .. {up.max():6.1f})   legs through: {bad.sum():5d} vertices, {gap.max():5.1f} px' + ('' if under is None else f'   bows under: {under:.1%}'))
if out:
    json.dump(report, open(out, 'w'), indent=1)
