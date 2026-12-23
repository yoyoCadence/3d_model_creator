"""Voxel toolkit (build_cuberanger.py, build_witch.py; run through build_voxel.py).

A figure is a set of `Part`s, each a voxel grid of its own that may stand at any angle, so that a limb is a clean block
along its bone and not a staircase across one big grid. All voxels are the same size (V). A voxel holds a material, a tone
(where it lies on the material's colour ramp) and what moves it.

The surface is one mesh with one texture atlas, T x T texels to a voxel's face: colour, soft shading from what stands near,
rounded voxel edges in the normal map, roughness, metal and glow. The triangles therefore only follow the shape: any flat
patch is one rectangle, however many colours it has.
"""
import json
import math
import os
import tempfile
import time
import zlib

import bpy
import numpy as np
from mathutils import Matrix, Vector

import build_character as bc

V = 0.015                                                 # edge of a voxel, m
T = 8                                                     # texels along it (a figure may ask for fewer)
GUTTER = 2
STEP = 2                                                  # cloth is cut every so many voxels to bend


class Mat:
    """ramp: colours from the darkest tone (0) to the lightest (1). vary: how much one voxel's tone may differ from the next.
    glow: 0..1 of its own colour given off (the material's strength is the figure's `emit`)."""

    def __init__(self, *ramp, rough=0.82, metal=0.0, glow=0.0, vary=0.10):
        self.ramp = np.array([[int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)] for h in ramp], np.float32)
        self.rough, self.metal, self.glow, self.vary = rough, metal, glow, vary

    def colour(self, tone):
        t = np.clip(tone, 0, 1) * (len(self.ramp) - 1)
        i = np.minimum(t.astype(int), max(len(self.ramp) - 2, 0))
        j = np.minimum(i + 1, len(self.ramp) - 1)
        f = (t - i)[..., None]
        return self.ramp[i] * (1 - f) + self.ramp[j] * f


def frame(down, front=(0, -1, 0)):
    """Rotation of a part whose own -z runs along `down`, its -y toward `front`."""
    z = -Vector(down).normalized()
    y = -Vector(front)
    y = (y - z * y.dot(z)).normalized()
    return Matrix((y.cross(z), y, z)).transposed()


def at(o, R=None):
    return Matrix.Translation(Vector(o)) @ (R.to_4x4() if R is not None else Matrix())


def steps(z, stops):
    """Weights along a limb. stops: [(bone,), (z, half width, next bone), ...] going up; smooth from one bone to the next around z."""
    out, last = {stops[0][0]: np.ones_like(z)}, stops[0][0]
    for z0, h, nxt in stops[1:]:
        t = np.clip((z - (z0 - h)) / (2 * h), 0, 1)
        t = t * t * (3 - 2 * t)
        out[nxt] = out.get(nxt, 0) + out[last] * t
        out[last] = out[last] * (1 - t)
        last = nxt
    return out


class Part:
    def __init__(self, name, lo, hi, bone, M=None):
        """lo, hi: the box it needs, in its own frame. bone: a bone's name, or the stops of `steps` along its own z."""
        self.name, self.bone, self.M = name, bone, M or Matrix()
        self.i0 = np.floor(np.array(lo) / V + 1e-6).astype(int) - 1
        n = np.ceil(np.array(hi) / V - 1e-6).astype(int) + 1 - self.i0
        self.n = tuple(n)
        c = [(np.arange(k) + i + 0.5) * V for k, i in zip(n, self.i0)]
        self.x, self.y, self.z = (a.astype(np.float32) for a in np.meshgrid(*c, indexing="ij"))
        self.mat = np.zeros(self.n, np.int16)
        self.tone = np.zeros(self.n, np.float32)
        self.free = np.zeros(self.n, np.uint8)            # > 0: hangs on self.chains[that]
        self.chains = {}
        self.sheets = []

    def moves(self, cloth):
        """A number for whatever this part's voxels move along with: the same for all parts fixed to one bone."""
        return zlib.crc32((self.name if cloth or not isinstance(self.bone, str) else "bone " + self.bone).encode())

    @property
    def solid(self):
        return self.mat > 0

    # ---- shapes: fields, < 0 inside
    def box(self, lo, hi, r=0.0):
        c, h = [(a + b) / 2 for a, b in zip(lo, hi)], [(b - a) / 2 - r for a, b in zip(lo, hi)]
        q = [np.abs(a - k) - e for a, k, e in zip((self.x, self.y, self.z), c, h)]
        return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r

    def ball(self, c, r):
        r = (r, r, r) if np.isscalar(r) else r
        return (np.sqrt(sum(((a - k) / e) ** 2 for a, k, e in zip((self.x, self.y, self.z), c, r))) - 1) * min(r)

    def rod(self, a, b, r, r2=None):
        a, ab = np.array(a, float), np.array(b, float) - np.array(a, float)
        d = [q - k for q, k in zip((self.x, self.y, self.z), a)]
        t = np.clip(sum(p * k for p, k in zip(d, ab)) / max(ab @ ab, 1e-12), 0, 1)
        self.t = t
        return np.sqrt(sum((p - t * k) ** 2 for p, k in zip(d, ab))) - (r + ((r if r2 is None else r2) - r) * t)

    def path(self, pts, rs, squash=None):
        """The solid swept along a line of points (radius rs at each); leaves the place along it in self.t (0..1)."""
        best = np.full(self.n, 9.0, np.float32)
        at_ = np.zeros(self.n, np.float32)
        for k in range(len(pts) - 1):
            d = self.rod(pts[k], pts[k + 1], rs[k], rs[k + 1])
            s = d < best
            best[s], at_[s] = d[s], (k + self.t[s]) / (len(pts) - 1)
        self.t = at_
        return best

    # ---- paint
    def put(self, mask, mat, tone=0.55):
        if mask.dtype != bool:
            mask = mask <= 1e-6
        self.mat[mask] = MAT[mat]
        self.tone[mask] = tone[mask] if isinstance(tone, np.ndarray) else tone
        return mask

    def dye(self, mask, mat=None, tone=None):
        """Only voxels already there."""
        if mask.dtype != bool:
            mask = mask <= 1e-6
        mask = mask & self.solid
        if mat:
            self.mat[mask] = MAT[mat]
        if tone is not None:
            self.tone[mask] = tone[mask] if isinstance(tone, np.ndarray) else tone
        return mask

    def shade(self, mask, by):
        mask = (mask if mask.dtype == bool else mask <= 1e-6) & self.solid
        self.tone[mask] += by[mask] if isinstance(by, np.ndarray) else by

    def cut(self, mask):
        self.mat[mask if mask.dtype == bool else mask <= 1e-6] = 0

    def cell(self, x, y, z):
        return tuple(int(math.floor(a / V + 1e-6)) - i for a, i in zip((x, y, z), self.i0))

    def skin(self, way):
        """Voxels that are the first met coming from `way` ('-y', '+z', ...)."""
        ax, s = "xyz".index(way[1]), self.solid
        if way[0] == "+":
            s = np.flip(s, ax)
        first = s & (np.cumsum(s, axis=ax) == 1)
        return np.flip(first, ax) if way[0] == "+" else first

    def sprite(self, rows, x, z, legend, way="-y", proud=0, sink=0, flip=False):
        """Pixels painted on the face seen from `way`: rows from the top, the first pixel's corner at (x, z) (for the +-x faces: y, z; for +-z: x, y).
        legend: letter -> (material, tone) or (material, tone, voxels proud). proud: laid on top instead of dyed."""
        ax = "xyz".index(way[1])
        a, b = [k for k in (0, 1, 2) if k != ax]
        ia, ib = int(round(x / V)) - self.i0[a], int(round(z / V)) - self.i0[b]
        s = self.solid
        for r, row in enumerate(rows):
            for q, ch in enumerate(row[::-1] if flip else row):
                if ch not in legend:
                    continue
                m, t, *up = legend[ch]
                up = up[0] if up else proud
                i, j = ia + q, ib - 1 - r
                if not (0 <= i < self.n[a] and 0 <= j < self.n[b]):
                    continue
                col = [0, 0, 0]
                col[a], col[b], col[ax] = i, j, slice(None)
                hit = np.flatnonzero(s[tuple(col)])
                if not len(hit):
                    continue
                k = hit[0] if way[0] == "-" else hit[-1]
                d = -1 if way[0] == "-" else 1
                for e in range(0, up + 1):
                    col[ax] = k + d * e
                    if 0 <= col[ax] < self.n[ax]:
                        self.mat[tuple(col)], self.tone[tuple(col)] = MAT[m], t

    def hang(self, mask, names):
        """These voxels hang on spring chains (names from bc.spring) and bend with them."""
        k = len(self.chains) + 1
        self.free[mask] = k
        self.chains[k] = [n.replace("spring:", "") for n in (names if isinstance(names, (list, tuple)) else [names])]

    def lid(self, rows, x, z, y, legend, flip=False):
        """An eyelid: a sheet of pixels rolled up at height z, y being just before the eye; the Blink shape pulls it down over the eye."""
        self.sheets.append(([r[::-1] if flip else r for r in rows], x, z, y, legend))

    def mirrored(self, name, swap=lambda b: b.replace(".L", ".R")):
        """The same part on the other side (x -> -x, in the world)."""
        q = Part.__new__(Part)
        q.__dict__.update(self.__dict__)
        q.name = name
        S = Matrix.Diagonal((-1, 1, 1, 1))
        q.M = S @ self.M @ S
        q.i0 = np.array((-(self.i0[0] + self.n[0]), self.i0[1], self.i0[2]))
        for k in ("x", "y", "z", "mat", "tone", "free"):
            setattr(q, k, np.flip(getattr(self, k), 0).copy())
        q.x = -q.x
        q.bone = swap(self.bone) if isinstance(self.bone, str) else [tuple(swap(b) if isinstance(b, str) else b for b in s) for s in self.bone]
        q.chains, q.sheets = {k: [swap(n) for n in v] for k, v in self.chains.items()}, []
        return q


MAT, MATS = {}, [None]


def palette(mats):
    MAT.clear()
    del MATS[1:]
    for k, m in mats.items():
        MAT[k] = len(MATS)
        MATS.append(m)


def noise(shape, cell, rng):
    """Smooth noise in -1..1 over a grid, `cell` voxels to a wave."""
    n = [int(math.ceil(s / cell)) + 2 for s in shape]
    g = rng.uniform(-1, 1, n).astype(np.float32)
    for ax, s in enumerate(shape):
        p = np.arange(s) / cell
        i = p.astype(int)
        f = p - i
        f = (f * f * (3 - 2 * f)).reshape([-1 if a == ax else 1 for a in range(3)]).astype(np.float32)
        g = np.take(g, i, ax) * (1 - f) + np.take(g, i + 1, ax) * f
    return g


# ---- faces -------------------------------------------------------------------------------------------------------------------------------------------

def _rects(cls):
    """Cover the cells of a 2D array with rectangles of one class (0: nothing). The way round that needs fewer."""
    def run(c):
        c, out = c.copy(), []
        for i, j in zip(*np.nonzero(c)):
            k = c[i, j]
            if not k:
                continue
            h = 1
            while j + h < c.shape[1] and c[i, j + h] == k:
                h += 1
            w = 1
            while i + w < c.shape[0] and (c[i + w, j:j + h] == k).all():
                w += 1
            c[i:i + w, j:j + h] = 0
            out.append((i, j, w, h))
        return out
    a, b = run(cls), [(i, j, w, h) for j, i, h, w in run(cls.T)]
    return a if len(a) <= len(b) else b


AXES = {(0, 1): (1, 2), (0, -1): (2, 1), (1, 1): (2, 0), (1, -1): (0, 2), (2, 1): (0, 1), (2, -1): (1, 0)}      # face -> (u, v), u x v = outward


def buried(vol, o, P, N, reach=3):
    """Faces with something in front of them whichever way one looks, all within `reach` voxels: never to be seen."""
    i = lambda q: tuple(np.clip(np.floor((q - o) / V).astype(int), 0, np.array(vol.shape) - 1).T)      # noqa: E731
    a = Vector((1, 0, 0)) if abs(N[0]) < 0.9 else Vector((0, 1, 0))
    n = Vector(N)
    a = np.array(n.cross(a).normalized())
    b = np.cross(N, a)
    out = np.ones(len(P), bool)
    if vol is None:
        return ~out
    for up, ring in ((1.0, 1), (0.75, 6), (0.35, 8)):
        for k in range(ring):
            w = 2 * math.pi * k / ring
            way = N * up + (a * math.cos(w) + b * math.sin(w)) * math.sqrt(1 - up * up)
            way /= np.abs(way).max()
            hit = np.zeros(len(P), bool)
            for d in range(1, reach + 1):
                hit |= vol[i(P + way * V * (d - 0.4))]
            out &= hit
    return out


def faces_of(part, hidden=None):
    """hidden: tells the faces not worth having (points, normal, whether they are cloth -> mask). -> cells: dict of arrays (one entry per visible voxel face), rects: [(axis, dir, layer, i, j, w, h, class)]"""
    S = np.pad(part.solid, 1)
    M = np.pad(part.mat, 1)
    kind = np.pad(part.free.astype(np.int32) + 1, 1) * S
    cells, rects = [], []
    for (ax, d), (u, v) in AXES.items():
        s, m, c = (a.transpose(ax, u, v) for a in (S, M, kind))
        top = np.roll(s, -d, 0)                           # what lies above each face
        seen = s & ~top
        for k in np.flatnonzero(seen.any((1, 2))):
            f, t, here, mm = seen[k].copy(), top[k], s[k], m[k]
            if hidden:
                ii, jj = np.nonzero(f)
                q = np.zeros((len(ii), 3))
                q[:, ax], q[:, u], q[:, v] = k - 1 + (d > 0), ii - 0.5, jj - 0.5
                n = np.zeros(3)
                n[ax] = d
                R = np.array(part.M)
                f[ii, jj] = ~hidden((q + part.i0) * V @ R[:3, :3].T + R[:3, 3], R[:3, :3] @ n, c[k][ii, jj] > 1)
            ii, jj = np.nonzero(f)
            if not len(ii):
                continue
            side = [t[ii - 1, jj], t[ii + 1, jj], t[ii, jj - 1], t[ii, jj + 1]]       # -u +u -v +v
            diag = lambda a, b: t[ii + a, jj + b]         # noqa: E731
            lev = [np.where(side[p] & side[q], 3, side[p].astype(int) + side[q] + diag(a, b))
                   for p, q, a, b in ((0, 2, -1, -1), (1, 2, 1, -1), (0, 3, -1, 1), (1, 3, 1, 1))]
            edge = []
            for (a, b), up in zip(((-1, 0), (1, 0), (0, -1), (0, 1)), side):
                flat = here[ii + a, jj + b]
                edge.append(np.where(up, 0, np.where(~flat, 3, np.where(mm[ii + a, jj + b] == mm[ii, jj], 1, 2))))     # 0 inner corner, 1 same, 2 other colour, 3 outer edge
            p = np.zeros((len(ii), 3), int)
            p[:, ax], p[:, u], p[:, v] = k - 1, ii - 1, jj - 1
            cells.append(dict(vox=p, near=np.stack(lev, 1), edge=np.stack(edge, 1), ax=ax, d=d, uv=np.stack([ii, jj], 1), layer=k))
            for i, j, w, h in _rects(np.where(f, c[k], 0)):
                rects.append((ax, d, k, i, j, w, h, len(cells) - 1))
    return cells, rects


# ---- the whole figure ---------------------------------------------------------------------------------------------------------------------------------

def _blur(a, sigma):
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k = (k / k.sum()).astype(np.float32)
    for ax in range(3):
        a = np.moveaxis(a, ax, -1)
        p = np.pad(a, [(0, 0), (0, 0), (r, r)])
        a = np.moveaxis(sum(p[..., i:i + a.shape[-1]] * w for i, w in enumerate(k)), -1, ax)
    return a


def _sample(vol, o, P):
    q = (P - o) / V - 0.5
    i = np.floor(q).astype(int)
    f = (q - i).astype(np.float32)
    n = np.array(vol.shape)
    out = np.zeros(len(P), np.float32)
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                j = i + (a, b, c)
                ok = ((j >= 0) & (j < n)).all(1)
                w = np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
                jj = np.clip(j, 0, n - 1)
                out += np.where(ok, vol[jj[:, 0], jj[:, 1], jj[:, 2]] * w, 0)
    return out


def crowding(parts):
    """How full the space is, near and far, with every part in place: two blurred volumes and their origin."""
    pts, who = [], []
    off = np.array([[a, b, c] for a in (-.25, .25) for b in (-.25, .25) for c in (-.25, .25)]) * V
    for p in parts:
        s = p.solid
        c = np.stack([p.x[s], p.y[s], p.z[s]], 1)
        c = (c[:, None] + off[None]).reshape(-1, 3)
        R = np.array(p.M)
        pts.append(c @ R[:3, :3].T + R[:3, 3])
        who.append(np.repeat(np.where(p.free[s] > 0, p.moves(True), p.moves(False)), len(off)))
    pts, who = np.concatenate(pts), np.concatenate(who)
    o = pts.min(0) - 20 * V
    n = np.ceil((pts.max(0) - o) / V).astype(int) + 20
    vol = np.zeros(n, np.float32)
    i = np.floor((pts - o) / V).astype(int)
    vol[i[:, 0], i[:, 1], i[:, 2]] = 1
    full = {}
    for g in np.unique(who):                              # what moves as one, each by itself
        full[g] = np.zeros(n, bool)
        j = i[who == g]
        full[g][j[:, 0], j[:, 1], j[:, 2]] = True
    vol[:, :, :max(0, int(-o[2] / V))] = 1                # the ground
    return [(_blur(vol, 2.2), 2.2), (_blur(vol, 5.0), 5.0)], o, full


def shadow(vols, o, P, N):
    """1: open sky, 0: buried."""
    out = np.ones(len(P), np.float32)
    for (vol, sigma), k in zip(vols, (0.62, 0.50)):
        b = _sample(vol, o, P + N * sigma * 1.5 * V)
        out *= 1 - k * np.clip((b - 0.07) / 0.55, 0, 1)
    return out


def rises(parts):
    """Where two parts that stand on the same grid have a face in the same place, the later one is to lie a hair's breadth above. -> part: how many"""
    seen, out = [], {}
    for p in parts:
        out[id(p)] = 0
        R = np.array(p.M)
        if np.abs(R - np.eye(4)).max() > 1e-6:
            continue
        s, keys = p.solid, []
        for ax in range(3):
            for d in (-1, 1):
                q = np.argwhere(s & ~np.roll(s, -d, ax)) + p.i0
                keys.append((((q[:, 0] + 200) * 400 + q[:, 1] + 200) * 400 + q[:, 2] + 200) * 6 + ax * 2 + (d > 0))
        keys = np.concatenate(keys)
        for r, k in seen:
            if np.isin(keys, k).any():
                out[id(p)] = max(out[id(p)], r + 1)
        seen.append((out[id(p)], keys))
    return out


class Atlas:
    def __init__(self, size):
        self.size, self.blocks = size, []

    def ask(self, w, h):
        self.blocks.append((w * T + 2 * GUTTER, h * T + 2 * GUTTER))
        return len(self.blocks) - 1

    def lay(self):
        """Shelves, tall blocks first; a block lies down if it is taller than wide. -> [(x, y, turned)], height used"""
        order = sorted(range(len(self.blocks)), key=lambda i: (-self.blocks[i][1], -self.blocks[i][0]))
        out, x, y, high = [None] * len(order), 0, 0, 0
        for i in order:
            w, h = self.blocks[i]
            if x + w > self.size:
                x, y, high = 0, y + high, 0
            out[i] = (x, y)
            x, high = x + w, max(high, h)
        self.used = y + high
        return out


def build(name, parts, size=2048, seed=7, edge=1.0):
    """Every part as one mesh + the atlas' pictures. -> object, {picture: array}"""
    rng = np.random.default_rng(seed)
    vols, o, full = crowding(parts)
    atlas = Atlas(size)
    P, W, F, UV, KEY = [], [], [], [], []                 # vertices, their weights, faces, corner uvs, Blink offsets
    lift = rises(parts)
    jobs = []                                             # what to paint: per part (cells, colours...), and where
    for p in parts:
        p.tone += p.solid * (noise(p.n, 5, rng) * 0.05 + rng.uniform(-1, 1, p.n).astype(np.float32) * 0.5 * np.array([0] + [m.vary for m in MATS[1:]], np.float32)[p.mat])
        cells, rects = faces_of(p, lambda q, n, cloth: np.where(cloth, buried(full.get(p.moves(True)), o, q, n), buried(full.get(p.moves(False)), o, q, n)))
        R = np.array(p.M)
        world = lambda q: q @ R[:3, :3].T + R[:3, 3]      # noqa: E731
        lay = {}
        for ax, d, k, i, j, w, h, base in rects:
            b = atlas.ask(w, h)
            lay.setdefault(base, []).append((b, i, j, w, h))
            u, v = AXES[(ax, d)]
            grp = p.free[tuple(np.array([k - 1 if a == ax else (i - 1 if a == u else j - 1) for a in range(3)]))]
            us, vs = [0, w], [0, h]
            if grp:                                       # cloth: every voxel bends
                us = [c for c in range(w + 1) if c in (0, w) or (c + i) % STEP == 0]
                vs = [c for c in range(h + 1) if c in (0, h) or (c + j) % STEP == 0]
            elif not isinstance(p.bone, str) and ax != 2:   # limb: cut across where one bone hands over to the next
                a0, n_ = (i, w) if u == 2 else (j, h)
                z = (np.arange(n_ + 1) + a0 - 1 + p.i0[2]) * V
                cuts = [c for c in range(1, n_) if any(z0 - hw - 1e-6 < z[c] < z0 + hw + 1e-6 for z0, hw, _ in p.bone[1:])]
                if u == 2:
                    us = [0, *cuts, w]
                else:
                    vs = [0, *cuts, h]
            start, e = len(P), 0.00012    # (a hair larger, or pinholes show between large and small neighbours)
            for vv in vs:
                for uu in us:
                    q = np.zeros(3)
                    q[ax] = k - 1 + (d > 0)
                    q[u], q[v] = i - 1 + uu, j - 1 + vv
                    q = (q + p.i0) * V
                    w_ = grp and (p, grp) or (p.bone if isinstance(p.bone, str) else ("z", p, q[2]))
                    q[u] += e * ((uu == w) - (uu == 0) * 1.0)
                    q[v] += e * ((vv == h) - (vv == 0) * 1.0)
                    q[ax] += d * 0.00025 * lift[id(p)]
                    P.append(world(q))
                    W.append(w_)
                    KEY.append(0.0)
            nu = len(us)
            for b_ in range(len(vs) - 1):
                for a_ in range(nu - 1):
                    f = [start + b_ * nu + a_, start + b_ * nu + a_ + 1, start + (b_ + 1) * nu + a_ + 1, start + (b_ + 1) * nu + a_]
                    F.append(f)
                    UV.append([(b, us[a_], vs[b_]), (b, us[a_ + 1], vs[b_]), (b, us[a_ + 1], vs[b_ + 1]), (b, us[a_], vs[b_ + 1])])
        jobs.append((p, cells, lay))
    print("  lying over others:", {p.name: lift[id(p)] for p in parts if lift[id(p)]})
    lids = []
    for p in parts:
        for rows, x, z, y, legend in p.sheets:
            w, h = len(rows[0]), len(rows)
            b = atlas.ask(w, h)
            lids.append((b, rows, legend))
            start = len(P)
            for (a_, up) in ((0, 0), (w, 0), (w, 1), (0, 1)):
                P.append(np.array(p.M @ Vector((x + a_ * V, y, z - (0 if up else 0.0008)))))
                W.append(p.bone)
                KEY.append(0.0 if up else -(h * V - 0.0008))
            F.append([start, start + 1, start + 2, start + 3])
            UV.append([(b, 0, 0), (b, w, 0), (b, w, h), (b, 0, h)])
    spot = atlas.lay()
    assert atlas.used <= size, f"the atlas is full: {atlas.used} of {size} rows"
    n = size
    pic = {k: np.zeros((n, n, c), np.float32) for k, c in (("basecolor", 3), ("orm", 3), ("normal", 3), ("emissive", 3))}
    done = np.zeros((n, n), bool)
    grid = (np.arange(T) + 0.5) / T
    gu, gv = np.meshgrid(grid, grid)                      # [row (v), column (u)]
    ring = [np.where(a < k / T, 1.0, 0.0) for k in (1, 2) for a in (gu, 1 - gu, gv, 1 - gv)]      # the outermost texels on each side, and two rows of them

    def paint(col, rough, metal, glow, ao, edges, x0, y0):
        """col (N, 3), ao (N, 4 corners), edges (N, 4 sides), x0, y0: where each cell goes"""
        k = len(col)
        A = ao[:, 0, None, None] * (1 - gu) * (1 - gv) + ao[:, 1, None, None] * gu * (1 - gv) + ao[:, 2, None, None] * (1 - gu) * gv + ao[:, 3, None, None] * gu * gv
        tilt, lum = np.zeros((k, T, T, 2), np.float32), np.ones((k, T, T), np.float32)
        for s, (axis, sign) in enumerate(((0, -1), (0, 1), (1, -1), (1, 1))):
            e = edges[:, s, None, None]
            tilt[..., axis] += sign * edge * (ring[s] * np.choose(e, (0.0, 0.14, 0.30, 0.52)) + ring[4 + s] * np.choose(e, (0.0, 0.0, 0.0, 0.20)))
            lum *= 1 + edge * ring[s] * np.choose(e, (0.0, -0.045, -0.10, 0.09))
        N = np.concatenate([tilt, np.ones((k, T, T, 1), np.float32)], -1)
        N /= np.linalg.norm(N, axis=-1, keepdims=True)
        c = col[:, None, None] * lum[..., None]
        s = (1 - A)[..., None]                            # in the shade: darker, and a little richer in colour
        c = c * (1 - 0.62 * s)
        c = c + (c - c.mean(-1, keepdims=True)) * 0.35 * s
        c = c * (1 - glow[:, None, None, None]) + col[:, None, None] * glow[:, None, None, None]
        yy = (y0[:, None, None] + np.arange(T)[None, :, None])
        xx = (x0[:, None, None] + np.arange(T)[None, None, :])
        pic["basecolor"][yy, xx] = np.clip(c, 0, 1)
        pic["orm"][yy, xx] = np.stack([A, np.broadcast_to(rough[:, None, None], A.shape), np.broadcast_to(metal[:, None, None], A.shape)], -1)
        pic["normal"][yy, xx] = N * 0.5 + 0.5
        pic["emissive"][yy, xx] = col[:, None, None] * glow[:, None, None, None]
        done[yy, xx] = True
    props = [np.array([0] + [getattr(m, a) for m in MATS[1:]], np.float32) for a in ("rough", "metal", "glow")]
    for p, cells, lay in jobs:
        R = np.array(p.M)
        colours = np.zeros((*p.n, 3), np.float32)
        for k in np.unique(p.mat[p.solid]):
            s = p.mat == k
            colours[s] = MATS[k].colour(np.round(p.tone[s] * 12) / 12)
        for ci, c in enumerate(cells):
            vx = c["vox"]
            i3 = (vx[:, 0], vx[:, 1], vx[:, 2])
            ax, d = c["ax"], c["d"]
            u, v = AXES[(ax, d)]
            nrm = np.zeros(3)
            nrm[ax] = d
            nw = R[:3, :3] @ nrm
            ao = []
            for q, (a, b) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
                g = vx + p.i0 + 0.0
                g[:, ax] += d > 0
                g[:, u] += a
                g[:, v] += b
                ao.append(shadow(vols, o, g * V @ R[:3, :3].T + R[:3, 3], nw) * np.array((1.0, 0.86, 0.72, 0.58))[c["near"][:, q]])
            x0, y0 = np.full(len(vx), -1), np.full(len(vx), -1)
            for b, i, j, w, h in lay.get(ci, ()):
                a, e = c["uv"][:, 0] - i, c["uv"][:, 1] - j
                s = (a >= 0) & (a < w) & (e >= 0) & (e < h)
                x0[s], y0[s] = spot[b][0] + GUTTER + a[s] * T, spot[b][1] + GUTTER + e[s] * T
            m = p.mat[i3]
            paint(colours[i3], np.clip(props[0][m] + rng.uniform(-0.05, 0.05, len(m)).astype(np.float32), 0.05, 1), props[1][m], props[2][m], np.stack(ao, 1).astype(np.float32), c["edge"], x0, y0)
    for b, rows, legend in lids:
        w, h = len(rows[0]), len(rows)
        for r, row in enumerate(rows):
            for q, ch in enumerate(row):
                m, t = legend[ch]
                mm = MATS[MAT[m]]
                one = lambda a: np.array([a], np.float32)        # noqa: E731
                paint(mm.colour(np.array([t], np.float32)), one(mm.rough), one(mm.metal), one(0), np.full((1, 4), 0.92, np.float32), np.ones((1, 4), int),
                      np.array([spot[b][0] + GUTTER + q * T]), np.array([spot[b][1] + GUTTER + (h - 1 - r) * T]))
    for _ in range(GUTTER + 2):                           # spread the colours over the gutters
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            new = np.roll(done, s, ax) & ~done
            for a in pic.values():
                a[new] = np.roll(a, s, ax)[new]
            done |= new
    pic["normal"][~done] = (0.5, 0.5, 1.0)

    me = bpy.data.meshes.new("voxels")
    me.from_pydata([tuple(q) for q in P], [], F)
    uv = me.uv_layers.new(name="UVMap")
    co = [((spot[b][0] + GUTTER + a * T) / n, (spot[b][1] + GUTTER + e * T) / n) for f in UV for b, a, e in f]
    uv.data.foreach_set("uv", np.array(co, np.float32).ravel())
    me.update()
    obj = bc.link(bpy.data.objects.new(f"{name}_mesh", me))
    groups, cloth, limb = {}, {}, {}
    for i, w in enumerate(W):
        if isinstance(w, str):
            groups.setdefault((w, 1.0), []).append(i)
        elif w[0] == "z":
            limb.setdefault((id(w[1].bone), round(w[2], 5)), (w[1].bone, w[2], []))[2].append(i)
        else:
            cloth.setdefault((id(w[0]), w[1]), (w[0].chains[w[1]], []))[1].append(i)
    for bone, z, idx in limb.values():
        for b, k in steps(np.array([z]), bone).items():
            if k[0] > 1e-4:
                groups.setdefault((b, round(float(k[0]), 4)), []).extend(idx)
    for (b, k), idx in groups.items():
        (obj.vertex_groups.get(b) or obj.vertex_groups.new(name=b)).add(idx, k, "REPLACE")
    for chains, idx in cloth.values():
        bc.spring_weights(obj, chains, verts=idx)
    if any(KEY):
        obj.shape_key_add(name="Basis")
        sk = obj.shape_key_add(name="Blink")
        for i, k in enumerate(KEY):
            if k:
                sk.data[i].co.z += k
    print(f"[{name}] {sum(int(p.solid.sum()) for p in parts)} voxels, {len(F) * 2} triangles, atlas {atlas.used}/{size} rows")
    return obj, pic


def save_pictures(pic, name, folder):
    from PIL import Image
    os.makedirs(folder, exist_ok=True)
    out = {}
    for k, a in pic.items():
        out[k] = os.path.join(folder, f"{name}_{k}.png")
        Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).save(out[k], optimize=True)
    return out


def export(name, spec, out, study=False, lod=False):
    """spec: joints, radii, mats, parts() -> [Part], clips, emit, texels (along a voxel; fewer for a figure with more surface)"""
    global T
    T = spec.get("texels", T)
    t0 = time.time()
    out = os.path.abspath(out)
    bc.reset_scene()
    palette(spec["mats"])
    parts = spec["parts"]()
    obj, pic = build(name, parts, spec.get("size", 2048))
    paths = save_pictures(pic, name, tempfile.mkdtemp() if study or lod else os.path.join(os.path.dirname(out), "textures"))
    obj.data.materials.append(bc.final_material(name, paths, spec.get("emit", 1.0)))
    arm = bc.build_armature(spec["joints"], spec.get("radii"))
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    obj.parent = arm
    arm.animation_data_create()
    clips = bc.with_base_clips(spec["clips"])
    for clip, fn in clips.items():
        act = bpy.data.actions.new(clip)
        arm.animation_data.action = act
        fn(arm)
        act.use_fake_user = True
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, int(act.frame_range[0]), act)
        track.mute = True
        arm.animation_data.action = None
    bc.reset_pose(arm)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_animations=True, export_animation_mode="ACTIONS",
                              export_skins=True, export_yup=True, export_image_format="AUTO", export_tangents=False, export_morph_normal=False)
    bc.set_clip_extras(out, bc.clip_extras(clips))
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    stats = {"character": name, "voxels": sum(int(p.solid.sum()) for p in parts), "voxel_size_m": V, "parts": len(parts), "vertices": len(obj.data.vertices), "triangles": tris,
             "bones": sum(not b.name.startswith(("spring_", "col_", "cap_")) for b in arm.data.bones), "spring_chains": len(bc.SPRINGS), "materials": 1,
             "texture_size": spec.get("size", 2048), "animations": list(clips), "height_m": round(max((v.co).z for v in obj.data.vertices), 3),
             "hits": bc.clip_extras(clips), "build_seconds": round(time.time() - t0, 1), "glb_bytes": os.path.getsize(out)}
    if not (study or lod):
        with open(out.replace(".glb", ".stats.json"), "w") as f:
            json.dump(stats, f, indent=2)
    print("STATS", json.dumps(stats))
