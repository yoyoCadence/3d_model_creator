"""Toolbox for the great beasts (build_monsters.py: the dragon, the nine-tailed fox): figures that do not stand like people. A skeleton with joints of
its own between the shared ones (a long neck, toes, a tail, the fingers of a wing), poses worked out in world space - a foot is told where to stand
and the leg follows - and moves written as a handful of numbers per key, smoothed between them before the pose is worked out, so that a foot that
stands still in two keys stands still between them.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Euler, Matrix, Vector

import build_character as bc
import ink_parts as ip
import monster_parts as mo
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
        self.D, self.shift, self.size = {}, {}, {}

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
            if n in self.size:                                # (swells: along the bone's own axes; what hangs on it goes along)
                pb.scale = self.size[n]
                pb.keyframe_insert("scale", frame=f)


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


# ---- a coat -----------------------------------------------------------------------------------------------------------------------------------------------
def boxed(f, lo, hi):
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    f.centre, f.reach = (lo + hi) / 2, (hi - lo) / 2
    return f


def scatter(P, gap, rng):
    """Points of P no nearer to one another than gap (one number each), in no order."""
    gap = np.broadcast_to(gap, len(P)) * (1.0 if bc.DETAIL > 0.6 else 1.28)
    keep = []
    for i in rng.permutation(len(P)):
        if not keep or np.min(np.linalg.norm(P[keep] - P[i], axis=1)) > gap[i]:
            keep.append(i)
    return np.array(keep)


def lock(mat, root, n, way, L, w, thick, lift=0.35, sag=0.25, field=None, night=0.0, warm=0.0, curl=0.0, across=4, name="lock"):
    """One lock of the coat: out of the skin at `root` (n: its normal), along `way`, falling a little. night, warm: at the root and at the tip."""
    way, n = unit(way), unit(n)
    t = np.linspace(0, 1, 6)
    side = np.cross(way, n)
    P = np.array([root - n * 0.012 + (way * u + n * lift * (u - 0.75 * u * u) + np.array([0, 0, -sag]) * u * u + side * curl * u * u) * L for u in t])
    if field is not None:
        P[1:] = ip.push_out(field, P[1:], thick * 0.35)
    P = ip.smooth(P, 6)
    o = ip.clump(name, P, np.array([n + way * 0.05] * len(P)), [0.45 * w, 0.95 * w, w, 0.72 * w, 0.0], [0.3 * thick, thick, thick, 0.7 * thick, 0.0], mat, across=across)
    Q = sdf.points(o)
    u = np.linalg.norm(Q[:, None] - P[None], axis=2).argmin(1) / (len(P) - 1)
    mo.note(o, "root", np.clip(1 - 1.5 * u, 0, 1))
    mo.note(o, "night", np.interp(u, [0, 1], np.broadcast_to(night, 2)))
    mo.note(o, "warmth", np.interp(u, [0, 1], np.broadcast_to(warm, 2)))
    g = np.empty(len(Q) * 3, np.float32)
    o.data.attributes["grain"].data.foreach_get("vector", g)
    g = g.reshape(-1, 3)
    a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.stack([g[:, 0], g[:, 2], g[:, 1] / 0.045], axis=1).astype(np.float32).ravel())
    # lit as the body it covers, more than lock by lock
    me = o.data
    own = np.empty(len(Q) * 3, np.float32)
    me.vertices.foreach_get("normal", own)
    N = 0.35 * own.reshape(-1, 3) + 0.80 * n
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    a = me.attributes.new("field_normal", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", N.astype(np.float32).ravel())
    return o


def brush(name, field, pts, widths, mat, lift=0.0016, n=14, across=4, ease=0):
    """A stroke of paint laid on a surface: fine edges at any resolution of the mesh below. ease: rounds of smoothing along it, where
    the surface below has steps (the rims of the eyes)."""
    P = np.array(ip.smooth([tuple(p) for p in pts], n))
    P = sdf.snap(field, P, 0.0, steps=10, most=0.05)
    N = sdf.normals(field, P)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.cross(T, N)
    w = np.interp(np.linspace(0, 1, n + 1), np.linspace(0, 1, len(widths)), widths)
    K = np.linspace(-1, 1, across + 1)
    Z = np.array([P[i] + S[i] * w[i] / 2 * k for i in range(n + 1) for k in K])
    Z = sdf.snap(field, Z, 0.0, steps=6, most=0.02)
    for _ in range(ease):
        G = Z.reshape(n + 1, across + 1, 3)
        G[1:-1] = 0.25 * G[:-2] + 0.5 * G[1:-1] + 0.25 * G[2:]
    if ease:                                                  # (and out again wherever that sank it)
        Z = Z + sdf.normals(field, Z) * np.maximum(-field(Z), 0)[:, None]
    off = np.tile(lift * (1 - 1.7 * np.abs(K) ** 4), n + 1)
    Z = Z + sdf.normals(field, Z) * off[:, None]
    m = across + 1
    o = ip.grid_mesh(name, [[tuple(p) for p in Z[i:i + m]] for i in range(0, len(Z), m)], mat)
    me = o.data
    me.update()
    if np.mean([p.normal @ Vector(tuple(N[p.vertices[0] // m])) for p in me.polygons]) < 0:
        me.flip_normals()
    bc.shade(o, True, 180)
    o["cloth"] = True
    o["texel"] = 1.6
    return o


# ---- on four feet ---------------------------------------------------------------------------------------------------------------------------------------
def step(ph, stand):
    """One foot's round: on the ground for `stand` of it (1 ahead .. -1 behind), then through the air: (forward, height)."""
    ph %= 1.0
    if ph < stand:
        return 1 - 2 * ph / stand, 0.0
    u = (ph - stand) / (1 - stand)
    return -1 + 2 * (u * u * (3 - 2 * u)), math.sin(math.pi * u)


def legs(p, v, hock, ball, wrist, paw, hang=0.11, tall=0.80, slide=(-0.10, 0.08), pole=0.05):
    """Four legs to where a pose wants their feet: v["HL"], "HR", "FL", "FR" = (x, y, z of the ball of the foot, the lean of the long foot in
    degrees (more = heel up), the bend of the toes). The shoulder blades swing and rise with the forelegs: hang: how far behind the shoulder
    a foot stands at rest, tall: how far below it."""
    for s, q in (("L", 1), ("R", -1)):
        m = np.array([q, 1.0, 1.0])
        x, y, z, lean, toe = v["H" + s]
        at = np.array([x, y, z])
        got = p.reach(f"thigh.{s}", f"shin.{s}", at + turn_matrix(-lean) @ ((hock - ball) * m), np.array([2 * pole * q, -1, 0.10]))
        p.aim(f"foot.{s}", at - got, (1, 0, 0), (1, 0, 0))
        p.face(f"toes.{s}", x=toe)
        x, y, z, lean, toe = v["F" + s]
        at = np.array([x, y, z])
        to = at + turn_matrix(-lean) @ ((wrist - paw) * m)
        sh = p.at(f"upper_arm.{s}")
        p.move(f"upper_arm.{s}", np.array([0, np.clip(0.34 * (to[1] - sh[1] - hang), *slide), np.clip(0.5 * (tall - (sh[2] - to[2])), 0, 0.10)]))
        got = p.reach(f"upper_arm.{s}", f"forearm.{s}", to, np.array([pole * q, 1, 0.05]))
        p.aim(f"hand.{s}", at - got, (1, 0, 0), (1, 0, 0))
        p.face(f"paw.{s}", x=toe)


def gait(arm, solve, start, frames, stand, reach, lift, phases, body_at, lead=0.0, n=16, x=0.135, hind=0.62, fore=-0.56, z=0.070, heel=(46, 30), swing=(40, 70), toes=(28, 34)):
    """A round of steps on four feet. stand: the share of it a foot is on the ground; reach, lift: how far ahead / behind it goes, and how high;
    phases {HL, HR, FL, FR: where in the round each is}; body_at(t): the rest of the pose; hind, fore, x, z: where the feet stand;
    (x, z: one number, or one for the hind feet and one for the fore); heel: how the long foot (hind, fore) leans as it leaves the ground, swing: in the air, toes: how they bend there."""
    keys, x, z = [], np.broadcast_to(x, 2), np.broadcast_to(z, 2)
    for i in range(n + 1):
        t = i / n
        k = {}
        for foot, off in phases.items():
            q, i0 = (1 if foot[1] == "L" else -1), 0 if foot[0] == "H" else 1
            y, up = step(t + off, stand)
            y0 = fore if i0 else hind
            behind = max(0.0, -y - 0.35)
            k[foot] = (x[i0] * q, y0 - reach * y - lead * i0, z[i0] + lift * up, heel[i0] * behind * (up == 0) + swing[i0] * up, toes[i0] * up)
        k.update(body_at(t))
        keys.append((1 + round(i * (frames - 1) / n), k))
    film(arm, start, keys, solve, 2, loop=True)
