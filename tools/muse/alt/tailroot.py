"""A72: the twin tails start gathered in a tie behind the hair bow, not as cut ends side by side on the head.

Usage: python tailroot.py in.glb out.glb [--spec tailroot.json]

Every clump of the tails is a tube of rings (tails.py). Its first px are laid anew: all clumps start as one narrow bundle
behind the knot of the bow, rise, fan out and meet their old line with the same direction. Rings there are doubled first, so
the arch is round. The picture and the springs of the tails stay as they are.

The back loops of the hair bows ('A59 side bows') turn about the knot towards the back, where the drawing shows them, and a
gathered band goes around the bundle. It belongs to the mesh of the bows and has its picture in an empty part of theirs.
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
from rings import quads

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('tailroot.json')))
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
PX, RING = 801, 13


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def turn(a, b, V):
    """V turned by the smallest rotation that takes the direction a to b"""
    c, x = (a * b).sum(-1, keepdims=True), np.cross(a, b)
    return V * c + np.cross(x, V) + x * (x * V).sum(-1, keepdims=True) / (1 + c)


def middle(R):
    C = R[:, :RING - 1].mean(1)
    return C, np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))] * PX


def denser(attrs, F, near):
    """a ring between every two rings of a clump whose way from its start is less than `near` px; -> attributes, faces"""
    new, faces, count = {k: [] for k in attrs}, [], 0
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
    n, piece = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(piece_of), len(piece_of))), directed=False)
    for i in range(n):
        v = np.where(piece == i)[0]
        assert np.array_equal(v, np.arange(v[0], v[0] + len(v))) and len(v) % RING == 0
        R = {k: a[v].reshape(-1, RING, a.shape[1]) for k, a in attrs.items()}
        C, s = middle(R['POSITION'].astype(float))
        if i in spec.get('drop', []):
            continue
        at = np.sort(np.r_[np.arange(len(s)), np.where(s[1:] < near)[0] + 0.5])
        lo, hi, half = np.floor(at).astype(int), np.ceil(at).astype(int), (at % 1 > 0)[:, None, None]
        for k, a in R.items():
            if k == 'JOINTS_0':  # the ring between takes the bones of the one nearer to the head
                b = a[lo]
            elif k == 'WEIGHTS_0':
                alike = (R['JOINTS_0'][lo] == R['JOINTS_0'][hi]).all(-1, keepdims=True)
                b = np.where(half & alike, a[lo] / 2 + a[hi] / 2, a[lo])
            else:
                b = np.where(half, a[lo] / 2 + a[hi] / 2, a[lo])
            new[k].append(b.reshape(-1, a.shape[-1]).astype(a.dtype))
        q = quads(len(at), RING - 1)
        old = quads(len(s), RING - 1)
        same = {tuple(sorted(x)) for x in (F[np.isin(F[:, 0], v)] - v[0]).tolist()} == {tuple(sorted(x)) for x in old.tolist()}
        assert same, 'faces of a clump are not those of tails.py'
        first = (F[np.isin(F[:, 0], v)] - v[0]).tolist()
        turned = not any(first[0] in ([a, b, c], [b, c, a], [c, a, b]) for a, b, c in old.tolist())
        faces.append((q[:, ::-1] if turned else q) + count)
        count += len(at) * RING
    return {k: np.concatenate(a) for k, a in new.items()}, np.concatenate(faces)


prim = g.mesh(spec['mesh'])['primitives'][0]
piece_of = np.array(g.view(prim['attributes']['POSITION']))
attrs, F = denser({k: np.array(g.view(i)) for k, i in prim['attributes'].items()}, np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int),
                  spec['dense'])
P = attrs['POSITION'].astype(float)
E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
count, piece = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(P), len(P))), directed=False)

new = P.copy()
roots, loose = {}, []
for i in range(count):
    v = np.where(piece == i)[0]
    C, s = middle(P[v].reshape(-1, RING, 3))
    if abs(abs(C[0, 0]) - spec['start']) < 0.001 and s[-1] > 60:
        roots[i] = v, C, s
    else:  # loose hairs: out of the tail as a point, not as a cut end
        R = P[v].reshape(-1, RING, 3)
        size = np.clip(s / spec['point'], 0.03, 1)[:, None, None]
        new[v] = (C[:, None] + (R - C[:, None]) * size).reshape(-1, 3)
        loose.append(i)
bundles = {}
for side in (-1, 1):
    t = spec['left' if side > 0 else 'right']
    mine = [i for i in roots if roots[i][1][0, 0] * side > 0]
    flip = np.array([side, 1, 1])
    knot, up = np.array(t['knot']) * flip, unit(np.array(t['direction']) * flip)
    # where a clump stood in the wide root says where it stands in the bundle
    start = np.array([roots[i][1][0] for i in mine])
    d = start - (start.max(0) + start.min(0)) / 2
    d /= np.abs(d).max(0).clip(1e-6)
    a = unit(np.cross(up, [0, 0, 1.0]))
    b = np.cross(a, up)
    for i, (dx, dy, dz) in zip(mine, d):
        v, C, s = roots[i]
        R = P[v].reshape(-1, RING, 3)
        n = int(np.searchsorted(s, t['spread']))
        T = unit(np.gradient(C, axis=0))
        r = np.hypot(dy, dz)
        q = (a * dy * -side * np.sign(np.dot(a, [side, 0, 0]) or 1) + b * dz) / max(r, 1)  # upper clumps lie further in, front ones in front
        K = knot + q * t['bundle'] / PX
        # up from the knot to the old line at `length`, on along it to `spread`; the rings at even steps
        at = lambda x: np.stack([np.interp(x, s, C[:, j]) for j in range(3)], -1)
        A, B = at(t['length']), at(t['length'] + 1) - at(t['length'] - 1)
        long = np.linalg.norm(A - K)
        u = np.linspace(0, 1, 60)[:, None]
        h = [2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u, -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2]
        way = np.r_[h[0] * K + h[1] * up * long * t['rise'] + h[2] * A + h[3] * unit(B) * long * t['meet'],
                    at(np.linspace(t['length'], s[n], 40)[1:])]
        run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]
        where = np.linspace(0, run[-1], n + 1)
        line = np.stack([np.interp(where, run, way[:, j]) for j in range(3)], -1)
        C2 = C.copy()
        C2[:n + 1] = line
        T2 = unit(np.gradient(C2, axis=0))
        size = t['narrow'] + (1 - t['narrow']) * np.clip(where / run[59] / t['full'], 0, 1)[:, None] ** 0.8
        k = slice(0, n + 1)
        O = R[k] - C[k, None]
        R2 = R.copy()
        O = turn(T[k, None], T2[k, None], O) * size[:, None]
        R2[k] = line[:, None] + O
        new[v] = R2.reshape(-1, 3)
        bundles.setdefault(side, []).append(R2)

moved = np.linalg.norm(new - P, axis=1) * PX
N = np.zeros_like(new)
f = np.cross(new[F[:, 1]] - new[F[:, 0]], new[F[:, 2]] - new[F[:, 0]])
np.add.at(N, F.ravel(), np.repeat(f, 3, 0))
grid = np.arange(len(P)).reshape(-1, RING)
N[grid[:, 0]] = N[grid[:, -1]] = N[grid[:, 0]] + N[grid[:, -1]]
old = attrs['NORMAL'].astype(float)
if (unit(N) * old).sum(1).mean() < 0:
    N = -N
near = np.isin(piece, list(roots) + loose) & (moved > 0.01)
near = near.reshape(-1, RING).any(1).repeat(RING)
attrs['POSITION'] = np.where(near[:, None], new, P).astype('<f4')
attrs['NORMAL'] = np.where(near[:, None], unit(N), old).astype('<f4')
g.put(spec['mesh'], attrs, F)

# --- the bow: its back loops follow the head round to the back, where the drawing shows them over the tied hair -------------
b = spec['bow']
prim = g.mesh(b['mesh'])['primitives'][0]
attrs = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
F = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
Q, N, which = attrs['POSITION'].astype(float), attrs['NORMAL'].astype(float), g.pieces(b['mesh'])
for side, loops in ((1, b['left']), (-1, b['right'])):
    v = np.isin(which, loops)
    x = Q[v] - np.array(b['pivot']) * [side, 1, 1]
    far = np.clip(np.linalg.norm(x, axis=1) * PX / b['soft'], 0, 1)
    a = np.radians(b['angle']) * far * far * (3 - 2 * far) * side
    ca, sa = np.cos(a), np.sin(a)
    around = lambda w: np.stack([w[:, 0] * ca + w[:, 2] * sa, w[:, 1], w[:, 2] * ca - w[:, 0] * sa], -1)
    y = around(x)
    y *= (1 + (b.get('grow', 1) - 1) * far)[:, None]
    Q[v], N[v] = y + np.array(b['pivot']) * [side, 1, 1], around(N[v])
attrs['POSITION'], attrs['NORMAL'] = Q.astype('<f4'), N.astype('<f4')

# --- a gathered band around the tied hair, where the clumps start --------------------------------------------------------------
if 'band' in spec:
    b = spec['band']
    wide, round_ = b['corners']
    x0, y0, tw, th = b['tile']
    names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
    more = {k: [] for k in attrs}
    faces, count = [F], len(Q)
    img = Image.open(io.BytesIO(g.image(spec['bow']['mesh']))).convert('RGB')
    AW, AH = img.size
    for side, rings in bundles.items():
        lines = [middle(R) for R in rings]
        axis = []
        for x in np.linspace(*b['from_to'], wide):
            pts = np.concatenate([np.stack([[np.interp(x, s, R[:, a, j]) for j in range(3)] for a in range(RING - 1)]) for (C, s), R in zip(lines, rings)])
            axis.append((pts.mean(0), pts))
        c = np.array([a[0] for a in axis])
        ax = unit(c[-1] - c[0])
        e1 = unit(np.cross(ax, [0, 0, 1.0]))
        e2 = np.cross(ax, e1)
        th_ = np.linspace(0, 2 * np.pi, round_ + 1)
        G = np.zeros((wide, round_ + 1, 3))
        for i, (m, pts) in enumerate(axis):
            q = pts - m
            x, y, v = q @ e1, q @ e2, i / (wide - 1)
            rad = np.array([(x * np.cos(a) + y * np.sin(a)).max() for a in th_])  # as far as the hair reaches that way
            rad = rad + (b['over'] + b['bulge'] * np.sin(np.pi * v) + b['deep'] * np.cos(b['pleats'] * th_) - (1.2 if i in (0, wide - 1) else 0)) / PX
            G[i] = m + rad[:, None] * (np.cos(th_)[:, None] * e1 + np.sin(th_)[:, None] * e2)
        n = unit(np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0)))
        n[:, 0] = n[:, -1] = unit(n[:, 0] + n[:, -1])
        f = quads(wide, round_)
        if (n * (G - c[:, None])).sum() < 0:
            n = -n
        q = G.reshape(-1, 3)
        if (np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]) * n.reshape(-1, 3)[f[:, 0]]).sum() < 0:
            f = f[:, ::-1]
        u, v = np.meshgrid(np.linspace(0, 1, round_ + 1), np.linspace(0, 1, wide))
        more['POSITION'].append(q)
        more['NORMAL'].append(n.reshape(-1, 3))
        more['TEXCOORD_0'].append(np.stack([(x0 + u * tw) / AW, (y0 + v * th) / AH], -1).reshape(-1, 2))
        more['JOINTS_0'].append(np.tile([names.index('head'), 0, 0, 0], (len(q), 1)))
        more['WEIGHTS_0'].append(np.tile([1, 0, 0, 0], (len(q), 1)))
        faces.append(f + count)
        count += len(q)
    for k in attrs:
        attrs[k] = np.concatenate([attrs[k], np.concatenate(more[k]).astype(attrs[k].dtype)])
    F = np.concatenate(faces)
    # its picture: light on the pleats, dark between them and towards the hair
    v, u = np.mgrid[:th, :tw] + 0.5
    s = 0.62 + 0.3 * np.cos(b['pleats'] * 2 * np.pi * u / tw + 0.5 * np.sin(np.pi * v / th)) + 0.1 * np.cos(np.pi * (2 * v / th - 1) / 2) - 0.45 * np.abs(2 * v / th - 1) ** 4
    stops = np.array(b['colours'], float)
    tile = np.stack([np.interp(s, stops[:, 0], stops[:, j]) for j in (1, 2, 3)], -1)
    pic = np.array(img)
    pic[y0 - 3:y0 + th + 3, x0 - 3:x0 + tw + 3] = np.pad(tile, ((3, 3), (3, 3), (0, 0)), 'edge').round()
    out = io.BytesIO()
    Image.fromarray(pic).save(out, 'JPEG', quality=94, subsampling=0)
    tex = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
    old = g.d['textures'][tex['index']].get('sampler')
    tex['index'] = g.add_texture(spec['bow']['mesh'], out.getvalue())
    if old is not None:
        g.d['textures'][tex['index']]['sampler'] = old
g.put(spec['bow']['mesh'], attrs, F)
g.pack(textures=True)
g.save(args.out)
print(f'{len(roots)} clumps, {near.sum()} of {len(P)} corners moved, at most {moved.max():.1f} px')
