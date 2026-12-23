"""A75: the thin locks of the bangs. A47 traced the wide clumps; between them the drawing has narrow ones that cover the skin.

- edges: the left and the right edge of some clumps move by a few px, by height, to where the drawing has them;
- wisps: tapered locks along points of the front view of the drawing. They lie behind the wide clumps, which are 15-20 px in
  front of the face, so their roots are hidden and their edges never cut through another clump.
All of it hangs on the bone of the head, like the clumps around it. The picture of a wisp is a dark lane of a clump's picture.

Usage: python wisps.py in.glb out.glb [--spec wisps.json]
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy import sparse
from scipy.interpolate import PchipInterpolator
from scipy.sparse.csgraph import connected_components

from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('wisps.json')))
args = ap.parse_args()
spec = json.load(open(args.spec))
PX = 801.0  # px of the drawing per height of the model
g = Glb(args.src)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
shift = np.array([spec['shift'], 0, 0])  # from the columns of the drawing to those of the model at rest
mix = np.array([[i, j, 6 - i - j] for i in range(7) for j in range(7 - i)]) / 6


class Clumps:
    """a mesh of hair and its separate clumps"""

    def __init__(self, name):
        self.name, prim = name, g.mesh(name)['primitives'][0]
        self.data = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
        self.P, self.F = self.data['POSITION'].astype(float) * PX, np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
        weld = np.unique(np.round(self.P, 3), axis=0, return_inverse=True)[1].ravel()
        e = weld[self.F[:, [0, 1, 1, 2]]].reshape(-1, 2)
        links = sparse.coo_matrix((np.ones(len(e)), e.T), shape=(weld.max() + 1,) * 2)
        self.part = connected_components(links, directed=False)[1][weld]

    def move(self, c):
        """the edges of the clump that ends at the place c['tip'] of the front view"""
        P, part = self.P, self.part
        far = {i: np.hypot(*((P[part == i][P[part == i][:, 1].argmin()] - shift)[:2] - c['tip'])) for i in np.unique(part)}
        i = min(far, key=far.get)
        assert far[i] < 1.5, (c, far[i])
        on = part == i
        dense = np.einsum('mc,fck->fmk', mix, P[self.F[on[self.F[:, 0]]]]).reshape(-1, 3)
        rows = np.arange(np.floor(dense[:, 1].min()), dense[:, 1].max() + 1)
        near = [dense[np.abs(dense[:, 1] - y) <= 1.0, 0] for y in rows]
        x, y = P[on, 0], P[on, 1]
        a, b = (np.interp(y, rows, [f(s) for s in near]) for f in (np.min, np.max))
        f = np.clip((x - a) / np.maximum(b - a, 0.2), 0, 1)
        at = lambda k: np.interp(y, *np.array(c.get(k, [[0, 0]]), float).T)
        P[on, 0] += at('left') * (1 - f) + at('right') * f
        P[on, 1] += at('up')

    def put(self, more=None, faces=None):
        self.data['POSITION'] = (self.P / PX).astype('<f4')
        if more:
            self.data = {k: np.concatenate([v, more[k]]) for k, v in self.data.items()}
            self.F = np.vstack([self.F, faces + len(self.P)])
        g.put(self.name, self.data, self.F)


hair = Clumps(spec['mesh'])
for c in spec['edges']:
    hair.move(c)
for name, edges in spec['others'].items():
    other = Clumps(name)
    for c in edges:
        other.move(c)
    other.put()

# --- wisps ------------------------------------------------------------------------------------------------------------------------
pos, nor, uv, faces, like = [], [], [], [], []
count = 0
for w in spec['wisps']:
    c = np.array(w['at'], float)
    q = c[:, :3] + shift
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    s = np.linspace(0, far[-1], spec['rings'])
    line = np.stack([PchipInterpolator(far, q[:, k])(s) for k in range(3)], 1)
    half = PchipInterpolator(far, c[:, 3])(s)[:, None] / 2
    way = unit(np.gradient(line, axis=0))
    across = unit(np.cross(way, [0, 0, 1.0]))
    out = np.cross(across, way)
    rings = np.stack([line - across * half, line + out * half * spec['ridge'], line + across * half], 1)  # edge, ridge, edge
    u0, v0, v1 = w['picture']
    lane = np.array([0, 0.5, 1]) * spec['lane']
    root = np.argmin(np.linalg.norm(hair.P - q[0], axis=1) + 1e3 * (np.abs(hair.data['WEIGHTS_0'].max(1) - 1) > 1e-3))
    for j in range(3):  # two sides to the front, one to the back
        k = (j + 1) % 3
        p = np.stack([rings[:, j], rings[:, k]], 1).reshape(-1, 3)
        i = np.arange(len(line) - 1)[:, None] * 2
        f = np.concatenate([i + [0, 1, 2], i + [1, 3, 2]])
        n = np.cross(p[1] - p[0], p[2] - p[0])
        if (n * (p[0] + p[1] - 2 * line[0])).sum() < 0:
            f, n = f[:, ::-1], -n
        pos.append(p)
        nor.append(np.tile(unit(n), (len(p), 1)))
        faces.append(f + count)
        uv.append(np.stack([np.tile(u0 + lane[[j, k]], len(line)), np.repeat(np.linspace(v0, v1, len(line)), 2)], 1))
        like.append(np.full(len(p), root))
        count += len(p)
pos, nor, uv, faces, like = (np.concatenate(z) for z in (pos, nor, uv, faces, like))
more = {k: v[like] for k, v in hair.data.items()}
more['POSITION'], more['NORMAL'], more['TEXCOORD_0'] = (pos / PX).astype('<f4'), nor.astype('<f4'), uv.astype('<f4')
hair.put(more, faces)
g.pack()
g.save(args.out)
print(args.out, len(spec['edges']) + sum(map(len, spec['others'].values())), 'clumps moved,', len(spec['wisps']), 'wisps,', len(faces), 'faces')
