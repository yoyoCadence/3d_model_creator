"""A77: move parts by a few px to where the drawing has them (placecheck.py says how far). Shape and picture stay as they are.

Usage: python place.py in.glb out.glb [--spec place.json] [--without NAME,NAME]

Spec, "moves": name; mesh; pieces (all if left out: numbers of glbedit.Glb.pieces); side = 1 her left, -1 her right; by = [x, y, z]
px (801 px = her height, x to her left, y up, z forward); fade = [[axis, 0 here, 1 there], ..] = where the move begins and where
it is whole, px along x, y or z, so that a part stays where it was at its seam.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from glbedit import Glb

K = 801.0
ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('place.json')))
ap.add_argument('--without', default='')
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
old = {}
for m in spec['moves']:
    if m['name'] in args.without.split(','):
        continue
    prims = g.mesh(m['mesh'])['primitives']
    assert len(prims) == 1, m['mesh'] + ' has more than one primitive'
    i = prims[0]['attributes']['POSITION']
    P = g.view(i, g.buf)
    p = old.setdefault(m['mesh'], P.astype(float) * K)  # every move looks at the places before all moves
    on = np.isin(g.pieces(m['mesh']), m['pieces']) if 'pieces' in m else np.ones(len(p), bool)
    if 'side' in m:
        on &= p[:, 0] * m['side'] > 0
    w = 1.0 * on
    for axis, a, b in m.get('fade', []):
        t = np.clip((p[:, 'xyz'.index(axis)] - a) / (b - a), 0, 1)
        w *= t * t * (3 - 2 * t)
    P[:] = P + (w[:, None] * m['by'] / K).astype('<f4')
    a = g.d['accessors'][i]
    a['min'], a['max'] = P.min(0).tolist(), P.max(0).tolist()
    print(f"{m['name']:22s} {int(on.sum()):6d} vertices, {int((w > 0.99).sum()):6d} of them by", m['by'], 'px')
g.save(args.out)
