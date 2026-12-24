"""Toolbox for the great beasts (build_monsters.py: the dragon, the nine-tailed fox): figures that do not stand like people. A skeleton with joints of
its own between the shared ones (a long neck, toes, a tail, the fingers of a wing), poses worked out in world space - a foot is told where to stand
and the leg follows - and moves written as a handful of numbers per key, smoothed between them before the pose is worked out, so that a foot that
stands still in two keys stands still between them.
"""
from __future__ import annotations

import math

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

import build_character as bc
import sdf


def unit(v):
    v = np.asarray(v, dtype=float)
    return v / max(np.linalg.norm(v), 1e-9)


def turn_matrix(x=0.0, y=0.0, z=0.0):
    """Degrees about the axes of the world, x first."""
    return np.array(Euler((math.radians(x), math.radians(y), math.radians(z)), "XYZ").to_matrix())


def frame(way, up):
    """Right-handed axes: along `way`, `up` made square to it, and across."""
    a = unit(way)
    b = np.asarray(up, dtype=float)
    b = unit(b - a * (a @ b))
    return np.stack([a, b, np.cross(a, b)], axis=1)


# ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------------------
def rig(chains, parents=(), tails=()):
    """Joints beyond the shared 19. chains: [(names, points, parent)] - one bone from each point to the next, each hanging on the one before.
    parents: {shared bone: the bone it hangs on instead}; tails: {shared bone: where it now ends} (a neck of several bones: the shared `neck` is
    its first, `head` hangs on the last)."""
    for names, pts, parent in chains:
        for n, a, b in zip(names, pts, pts[1:]):
            bc.EXTRA_BONES[n] = (tuple(a), tuple(b), parent)
            parent = n
    bc.REJOIN.update(parents=dict(parents), tails=dict(tails))


def both(chains):
    """The chains of the left side, and the right one's."""
    r = lambda n: n[:-2] + ".R" if n.endswith(".L") else n                                            # noqa: E731
    return chains + [([r(n) for n in names], [(-p[0], p[1], p[2]) for p in pts], r(parent)) for names, pts, parent in chains]


def lump(parts, bones, soft=0.03):
    """Skin an object to the bones nearest: bones {name: (a, b, radius of the flesh round it)}."""
    P = sdf.points(parts)
    near = []
    for a, b, r in bones.values():
        a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
        ab = b - a
        t = np.clip((P - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
        near.append(np.maximum(np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - r, -0.6 * r))
    near = np.array(near)
    w = np.exp(-(near - near.min(0)) / soft)
    return sdf.skin(parts, dict(zip(bones, w)))


# ---- poses ---------------------------------------------------------------------------------------------------------------------------------------------------
class Pose:
    """One pose of the armature: every bone's turn away from its rest, in world axes. Set the bones from the hips outward, then key()."""

    def __init__(self, arm):
        self.arm = arm
        B = [b for b in arm.data.bones if not b.name.startswith(("spring_", "col_", "cap_"))]
        self.names = [b.name for b in B]                                                              # (parents come before their children)
        self.up = {b.name: b.parent.name if b.parent else None for b in B}
        self.rest = {b.name: np.array(b.matrix_local.to_3x3()) for b in B}
        self.head0 = {b.name: np.array(b.head_local) for b in B}
        self.tail0 = {b.name: np.array(b.tail_local) for b in B}
        self.last = {}
        self.clear()

    def clear(self):
        self.D, self.shift = {}, {}

    def of(self, name):
        """The bone's turn as posed so far (its own, or carried along by what it hangs on)."""
        if name is None:
            return np.eye(3)
        return self.D[name] if name in self.D else self.of(self.up[name])

    def at(self, name, p=None):
        """Where a point that rests at p (its head, if none is given) goes with the bone."""
        p = self.head0[name] if p is None else np.asarray(p, dtype=float)
        h = self.head0[name]
        q = self.up[name]
        place = (h if q is None else self.at(q, h)) + self.shift.get(name, 0)
        return place + self.of(name) @ (p - h)

    def move(self, name, v):
        self.shift[name] = np.asarray(v, dtype=float)

    def turn(self, name, x=0.0, y=0.0, z=0.0):
        """Turned relative to what it hangs on, about the world's axes (as carried along by that)."""
        self.D[name] = self.of(self.up[name]) @ turn_matrix(x, y, z)

    def face(self, name, x=0.0, y=0.0, z=0.0):
        """Turned relative to the world, whatever the rest of the body does."""
        self.D[name] = turn_matrix(x, y, z)

    def aim(self, name, way, up, rest_up, rest_way=None):
        """Point the bone along `way`, the side that is `rest_up` at rest toward `up`."""
        self.D[name] = frame(way, up) @ frame(self.tail0[name] - self.head0[name] if rest_way is None else rest_way, rest_up).T

    def reach(self, upper, lower, to, pole, end=None):
        """Two bones to a point (kept in reach), the joint between them toward `pole`. end: the rest place that is to get there (the lower one's end)."""
        a0, b0 = self.head0[upper], self.head0[lower]
        c0 = self.tail0[lower] if end is None else np.asarray(end, dtype=float)
        a, la, lb = self.at(upper), np.linalg.norm(b0 - a0), np.linalg.norm(c0 - b0)
        d = np.asarray(to, dtype=float) - a
        n = min(np.linalg.norm(d), (la + lb) * 0.995)
        d = unit(d)
        k = np.clip((la * la + n * n - lb * lb) / (2 * la * n), -1, 1)
        p = np.asarray(pole, dtype=float)
        p = unit(p - d * (p @ d))
        b = a + d * la * k + p * la * math.sqrt(1 - k * k)
        c = a + d * n
        n0, n1 = np.cross(b0 - a0, c0 - b0), np.cross(b - a, c - b)
        self.D[upper] = frame(b - a, n1) @ frame(b0 - a0, n0).T
        self.D[lower] = frame(c - b, n1) @ frame(c0 - b0, n0).T
        return c

    def key(self, f):
        P = self.arm.pose.bones
        for n in self.names:
            M, D, up = self.rest[n], self.of(n), self.of(self.up[n])
            q = Matrix((M.T @ up.T @ D @ M).tolist()).to_quaternion()
            if n in self.last and self.last[n].dot(q) < 0:
                q.negate()
            self.last[n] = q.copy()
            pb = P[n]
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=f)
            if n in self.shift or self.up[n] is None:
                pb.location = Vector(M.T @ up.T @ np.asarray(self.shift.get(n, (0, 0, 0)), dtype=float))
                pb.keyframe_insert("location", frame=f)


# ---- moves ---------------------------------------------------------------------------------------------------------------------------------------------------
def _slopes(t, y, loop):
    """Tangents that never overshoot a key (flat at a peak, as an animator's "auto clamped" handles)."""
    h, d = np.diff(t), np.diff(y, axis=0) / np.diff(t)[:, None]
    if loop:
        h, d = np.concatenate([h[-1:], h, h[:1]]), np.concatenate([d[-1:], d, d[:1]])
    m = np.zeros_like(y)
    a, b, ha, hb = d[:-1], d[1:], h[:-1, None], h[1:, None]
    same = a * b > 0
    with np.errstate(divide="ignore", invalid="ignore"):
        w1, w2 = 2 * hb + ha, hb + 2 * ha
        inner = np.where(same, (w1 + w2) / (w1 / a + w2 / b), 0.0)
    if loop:
        return inner
    m[1:-1] = inner
    return m


def film(arm, start, keys, solve, every=2, loop=False):
    """Key a move. start: every number of a pose {name: value or tuple}; keys: [(frame, {what differs from start}), ...]; solve(pose, numbers)
    works one pose out. Every `every` frames gets a key of its own."""
    names = list(start)
    size = [np.size(start[n]) for n in names]
    row = lambda k: np.concatenate([np.ravel(np.asarray(k.get(n, start[n]), dtype=float)) for n in names])            # noqa: E731
    for _, k in keys:
        assert set(k) <= set(names), f"no such number in a pose: {set(k) - set(names)}"
    t, y = np.array([f for f, _ in keys], dtype=float), np.array([row(k) for _, k in keys])
    m, pose = _slopes(t, y, loop), Pose(arm)
    at = sorted(set(range(int(t[0]), int(t[-1]) + 1, every)) | {int(f) for f in t})
    for f in at:
        i = min(int(np.searchsorted(t, f, side="right")) - 1, len(t) - 2)
        h = t[i + 1] - t[i]
        s = (f - t[i]) / h
        v = y[i] * (1 + 2 * s) * (1 - s) ** 2 + m[i] * h * s * (1 - s) ** 2 + y[i + 1] * s * s * (3 - 2 * s) + m[i + 1] * h * s * s * (s - 1)
        out, j = {}, 0
        for n, k in zip(names, size):
            out[n] = v[j] if k == 1 and np.ndim(start[n]) == 0 else v[j:j + k]
            j += k
        pose.clear()
        solve(pose, out)
        pose.key(f)
