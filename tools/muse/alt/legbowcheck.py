"""A58: do the ribbon tails of the stocking and boot bows swing, and do they stay out of the leg?

Usage: python legbowcheck.py model.glb springcheck_dir ref_dir [--report r.json]

Reads the dumps of springcheck.cjs (spring_legbows.json) of the model and of the same model before dangle.py (ref_dir: the
tails rigid on the leg). Per moment and tail: how far its lowest tenth is from where the rigid tail would be, and how deep
its vertices lie under the stocking or the shaft of the boot, less how deep they lie in the first dump (px of the turnaround, 1/801 of
the height).
"""
import json
import sys

import numpy as np
from scipy.spatial import cKDTree

from glbedit import Glb

TAILS = {'A40 legs': {'StockLF': (9, 10), 'StockLB': (11, 12), 'StockRF': (23, 24), 'StockRB': (25, 26)},
         'A41 boots': {'BootLO': (15, 16), 'BootLI': (17, 18), 'BootRO': (36, 37), 'BootRI': (38, 39)}}
LEG = {'A40 legs': (1, 15), 'A41 boots': (0, 21)}  # tube of the stocking, shaft of the boot: left, right
BARY = np.array([[i, j, 4 - i - j] for i in range(5) for j in range(5 - i)]) / 4
args = sys.argv[1:]
out = None
if '--report' in args:
    i = args.index('--report')
    out = args[i + 1]
    del args[i:i + 2]
g = Glb(args[0])
new, ref = (json.load(open(a + '/springcheck.json'))['dumps'] for a in args[1:3])
report, first = {}, {}
for m, tails in TAILS.items():
    F, piece = np.array(g.view(g.mesh(m)['primitives'][0]['indices'])).reshape(-1, 3).astype(int), g.pieces(m)
    for key, dump in new.items():
        P, R = (np.reshape(x[key][m], (-1, 3)) for x in (new, ref))
        for name, ks in tails.items():
            s = np.isin(piece, ks)
            leg = F[piece[F[:, 0]] == LEG[m]['R' in name]]
            rest = np.reshape(ref['idle'][m], (-1, 3))[:, 1]
            low = s & (rest <= np.quantile(rest[s], 0.1))
            # nearest point of the finely sampled faces near by, and on which side of its face the vertex is
            T = P[leg]
            T = T[np.linalg.norm(T.mean(1) - P[s].mean(0), axis=1) < 0.08]
            Q = np.einsum('wk,fkd->fwd', BARY, T).reshape(-1, 3)
            dist, i = cKDTree(Q).query(P[s])
            t = T[i // len(BARY)]
            n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            deep = np.where(((P[s] - Q[i]) * n).sum(1) < 0, dist, 0) * 801
            first.setdefault(name, deep)
            report.setdefault(name, {})[key] = dict(swing=round(float(np.linalg.norm(P[low] - R[low], axis=1).mean() * 801), 1),
                                                    deep=round(float((deep - first[name]).max()), 1))
for name, r in report.items():
    print(f'{name:8s} swing ' + ' '.join(f"{x['swing']:5.1f}" for x in r.values()) + '\n         deep  ' + ' '.join(f"{x['deep']:5.1f}" for x in r.values()))
print('moments:', ' '.join(next(iter(report.values()))))
if out:
    json.dump(report, open(out, 'w'), indent=1)
