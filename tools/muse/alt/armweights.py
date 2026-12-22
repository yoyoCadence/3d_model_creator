"""A54: weights of the skin round the shoulders, solved over the surface instead of carried over point by point.

Usage: python armweights.py turnaround.png in.glb out.glb [--spec armsleeve.json] [--corset corset.json] [--upper sleeve.json]
       [--skirt skirt.json]

The weights of A4 came from the nearest points of another mesh: the change from chest to upper arm lies 20 px beyond the
joint, within 15 px, and on her right side it reaches down into the sleeve. A raised arm tears a notch into the shoulder.
Here the skin below the strap and the trunk stay with the chest, the arm from the sleeve on goes with the upper arm, and
in between the share is the smooth (harmonic) function on the surface, the same for both arms.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve

import refviews
from glbedit import Glb

here = Path(__file__)
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(here.with_name('armsleeve.json')))
ap.add_argument('--corset', default=str(here.with_name('corset.json')))
ap.add_argument('--upper', default=str(here.with_name('sleeve.json')))
ap.add_argument('--skirt', default=str(here.with_name('skirt.json')))
args = ap.parse_args()
spec, corset, upper, base = (json.load(open(p)) for p in (args.spec, args.corset, args.upper, args.skirt))
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv = views['front']
S = fv['bot'] - fv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
BODY = 'A1 projected body'
prim = g.mesh(BODY)['primitives'][0]
data = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
F = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
P = data['POSITION'].astype(float) + OFF
x0 = (base['mirror'] / 2 - fv['cx']) / S + refviews.feet_x(loaded, 'front', P)
names = [g.d['nodes'][i].get('name', '') for i in g.d['skins'][0]['joints']]
CENTRE = np.array(upper['frame']['centre'], float)
AX = np.array(upper['frame']['axis'], float)
AX /= np.linalg.norm(AX)
pit = np.array([corset['arm pit'][k] for k in ('arm', 'trunk')], float).mean(0)  # x, row: middle of the gap
q = spec['shoulder']

# one vertex per place: the picture's seams are no seams of the skin
_, first, same = np.unique((P * 2e5).round().astype(int), axis=0, return_index=True, return_inverse=True)
same = same.ravel()
P1, F1 = P[first], same[F]
E = np.unique(np.sort(np.concatenate([F1[:, [0, 1]], F1[:, [1, 2]], F1[:, [2, 0]]]), 1), axis=0)
E = E[E[:, 0] != E[:, 1]]
k = 1 / np.maximum(np.linalg.norm(P1[E[:, 0]] - P1[E[:, 1]], axis=1), 1e-5)
n = len(P1)
A = coo_matrix((np.r_[k, k], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr()
L = diags(np.asarray(A.sum(1)).ravel()) - A
row = fv['bot'] - P1[:, 1] * S
dense = np.zeros((len(P), len(names)))
np.add.at(dense, (np.arange(len(P))[:, None], data['JOINTS_0']), data['WEIGHTS_0'])
for side, s in ((1, '.L'), (-1, '.R')):
    arm, chest = names.index('upper_arm' + s), names.index('chest')
    x = (P1[:, 0] - x0) * S * side
    t = np.stack([x + base['mirror'] / 2 - CENTRE[0], row - CENTRE[1]], 1) @ AX
    trunk = (x < q['strap']) | ((row > pit[:, 1].min()) & (x < np.interp(row, pit[:, 1], pit[:, 0])))
    sleeve = ~trunk & (t > q['sleeve'])
    free = ~trunk & ~sleeve
    w = np.where(sleeve, 1.0, np.where(trunk & (x > 0), dense[first][:, arm], 0))
    i, j = np.where(free)[0], np.where(~free)[0]
    w[i] = spsolve(L[i][:, i].tocsc() + diags(np.full(len(i), 1e-9)), -(L[i][:, j] @ w[j]))
    new = (free | sleeve)[same]
    dense[new] = 0
    dense[new, arm], dense[new, chest] = w[same][new], 1 - w[same][new]
    print(s, 'solved', int(free.sum()), 'fixed on the arm', int(sleeve.sum()))
top = np.argsort(-dense, 1, kind='stable')[:, :4]
w = np.take_along_axis(dense, top, 1)
w = np.where(w < 1e-3, 0, w)
data['JOINTS_0'] = np.where(w > 0, top, 0).astype(data['JOINTS_0'].dtype)
data['WEIGHTS_0'] = (w / w.sum(1, keepdims=True)).astype(data['WEIGHTS_0'].dtype)
g.put(BODY, data, F)
g.pack()
g.save(args.out)
print(args.out)
