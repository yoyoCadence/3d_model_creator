"""A73: the headdress from behind: the red ruffle runs down to the hair bow in front of the tied hair, with the black roll of
the band along its root.

Usage: python headrear.py in.glb out.glb [--spec headrear.json]

The rear ruffle of headband.py ends at the knot, but the tails (tailroot.py) start behind it, so from behind they hid its last
third. Here the lower ends of the ruffle swing back around the tied hair. The roll that closes the band lies under the ruffle
from behind; it is painted on the ruffle along its root, as wide as drawn. Shape elsewhere, corners and weights stay.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('headrear.json')))
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
PX = 801
prim = g.mesh(spec['mesh'])['primitives'][0]
attrs = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
F = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
count, piece = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(attrs['POSITION']),) * 2), directed=False)
P, N, UV = (attrs[k].astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def normals(Q):
    n = np.zeros_like(Q)
    f = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
    for k in range(3):
        np.add.at(n, F[:, k], f)
    return unit(n)


# --- the lower ends swing back ------------------------------------------------------------------------------------------------
Q, e, rows = P.copy(), spec['ends'], spec['rows']
grids, edge = {}, {}
for i in reversed(spec['ruffle']):  # the back first
    v = np.where(piece == i)[0]
    assert np.array_equal(v, np.arange(v[0], v[0] + len(v))) and len(v) % rows == 0
    G = P[v].reshape(rows, -1, 3)
    wide = np.ones(G.shape[1])  # of the roll
    for side in (0, 1):  # both ends of the strip: from where the edge is `from` high to the last corner
        S = G if side else G[:, ::-1]
        first = np.where(S[-1, :, 1] > e['from'])[0].max()
        way = np.linalg.norm(np.diff(S[-1, first:], axis=0), axis=1)
        s = np.r_[0, np.cumsum(way)] / way.sum()
        sign = np.sign(S[-1, -1, 0])
        k = np.stack([np.interp(s, *np.array(e[a]).T) for a in ('x', 'y', 'z')], -1) / PX * [sign, 1, 1]
        way = np.linspace(0, 1, rows)[:, None]
        if i == spec['ruffle'][-1]:  # the back: its root goes along, but stays nearer to the hair than the edge
            X = S[:, first:] + np.stack([0 * way + k[:, 0], 0 * way + k[:, 1], (e['root'] + (1 - e['root']) * way) * k[:, 2]], -1)
            X = X[:1] + (X - X[:1]) * np.interp(s, *np.array(e['narrow']).T)[None, :, None]
            edge[side] = X[-1] - S[-1, first:]
            S[:, first:] = X
        else:  # the front stays sewn to the band and ends where the back ends
            S[:, first:] += way[..., None] * edge[side]
        w = wide if side else wide[::-1]
        w[first:] = np.interp(s, *np.array(spec['roll']['ends']).T)
    Q[v] = G.reshape(-1, 3)
    grids[i] = v
moved = np.linalg.norm(Q - P, axis=1)
n0, n1 = normals(P), normals(Q)
turned = moved > 0
near = np.zeros(len(P), bool)
near[F[turned[F].any(1)].ravel()] = True  # corners beside a moved one turn too
c, x = (n0 * n1).sum(-1, keepdims=True), np.cross(n0, n1)
N = np.where(near[:, None], unit(N * c + np.cross(x, N) + x * (x * N).sum(-1, keepdims=True) / np.maximum(1 + c, 0.05)), N)

# --- the roll along the root, painted on the back of the ruffle ------------------------------------------------------------------
r = spec['roll']
img = Image.open(io.BytesIO(g.image(spec['mesh']))).convert('RGB')
W, H = img.size
pic = np.array(img, float)
v = grids[r['piece']]
G, T = Q[v].reshape(rows, -1, 3), UV[v].reshape(rows, -1, 2)
seen = np.linalg.norm(np.diff(G[..., :2], axis=0), axis=-1) * PX  # px across as the back view sees it
far = np.vstack([np.zeros(G.shape[1]), np.cumsum(seen, axis=0)])
y0, y1 = np.sort(T[[0, -1], 0, 1]) * H
top = T[0, 0, 1] < T[-1, 0, 1]
lines = np.arange(int(np.floor(y0)) - 1, int(np.ceil(y1)) + 1)
order = np.argsort(T[0, :, 0])
for line in lines:
    k = np.clip(((line + 0.5) - y0) / (y1 - y0), 0, 1)
    k = (k if top else 1 - k) * (rows - 1)
    i = min(int(k), rows - 2)
    d = far[i] * (1 - (k - i)) + far[i + 1] * (k - i)  # px from the root at this line
    d = np.interp((np.arange(W) + 0.5) / W, T[0, order, 0], d[order])
    width = r['px'] * np.interp((np.arange(W) + 0.5) / W, T[0, order, 0], wide[order])
    s = np.interp(d / width, *np.array(r['light']).T)
    colour = np.stack([np.interp(s, [0, 1], c) for c in zip(r['dark'], r['bright'])], -1)
    a = np.clip((width - d) / r['soft'] + 0.5, 0, 1)
    shade = 1 - r['shadow'] * np.exp(-np.maximum(d - width, 0) / r['shadow_px']) * np.minimum(width / r['px'] * 1.5, 1)  # on the ruffle beside it
    pic[line] = pic[line] * shade[:, None] * (1 - a[:, None]) + colour * a[:, None]
out = io.BytesIO()
Image.fromarray(np.clip(pic, 0, 255).round().astype(np.uint8)).save(out, 'JPEG', quality=94, subsampling=0)
tex = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
old = g.d['textures'][tex['index']].get('sampler')
tex['index'] = g.add_texture(spec['mesh'], out.getvalue())
if old is not None:
    g.d['textures'][tex['index']]['sampler'] = old
attrs['POSITION'], attrs['NORMAL'] = Q.astype('<f4'), N.astype('<f4')
g.put(spec['mesh'], attrs, F)

# --- room for the cloth: the hair beside it goes forward, all clumps together, so that none comes out in front of another ---------
h = spec['press']
prim = g.mesh(h['mesh'])['primitives'][0]
tail = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
T = tail['POSITION'].astype(float)
ease = lambda x: x * x * (3 - 2 * x)
push = h['px'] * ease(np.interp(np.abs(T[:, 0]), h['out'], [1, 0])) * ease(np.interp(T[:, 1], h['heights'], [0, 1, 1, 0]))
T[:, 2] += push / PX
tail['POSITION'] = T.astype('<f4')
g.put(h['mesh'], tail, np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int))
g.pack(textures=True)
g.save(args.out)
print(args.out, (moved > 0).sum(), 'corners of the ruffle moved, at most %.1f px;' % (moved.max() * PX),
      'the hair at most %.1f px' % push.max())
