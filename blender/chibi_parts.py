"""Head, body, hands and sweets for the chibi toys (build_chibi.py), on the distance-field tools of anime_parts.py / ink_parts.py.

- ChibiHead: a big round head in one surface - full cheeks low down, a flat front for the eyes, a small chin - with the stub of
  neck the figure stands it on; `eyes()`, `grin()` and `face_sheet()` dress it
- ChibiFigure: the same smooth weights as anime_parts.Figure, measured on a twin blown up to human size
- paw(), bow(), swirl(), strawberry(), macaron(), scallops(), icing(): short fingers and everything made of sugar
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import ink_parts as ip
import sdf
from sdf import V, blend, carve, cone, egg, mirrored, step, tube


# ---- head -----------------------------------------------------------------------------------------------------------------------------
class ChibiHead(ap.AnimeHead):
    """h: chin to crown; all in fractions of it from the centre c. It is wider than it is high."""

    def __init__(self, c, h, neck_base, neck_r):
        self.c, self.h, self.fem = V(c), h, 1.0
        s = lambda *p: tuple(self.c + np.array(p) * h)       # noqa: E731
        r = lambda *x: tuple(q * h for q in x) if len(x) > 1 else x[0] * h            # noqa: E731
        self.skull = egg(s(0, 0.045, 0.075), r(0.515, 0.485, 0.425))
        f = blend(r(0.14), self.skull, egg(s(0, -0.070, -0.135), r(0.478, 0.390, 0.275)), egg(s(0, -0.140, -0.265), r(0.365, 0.300, 0.205)))
        f = blend(r(0.12), f, egg(s(0, -0.250, -0.402), r(0.105, 0.100, 0.076)))
        # the front is flattened where the eyes go, or they would slide round the cheeks
        f = carve(f, mirrored(egg(s(0.215, -0.585, -0.070), r(0.200, 0.130, 0.175), rot=(0, 0, 0.30))), r(0.16))
        f = blend(r(0.075), f, egg(s(0, -0.444, -0.188), r(0.024, 0.028, 0.020)))
        self.face = f
        nb, top = V(neck_base), V(s(0, 0.06, -0.28))
        self.field = blend(r(0.04), f, tube([(*top, neck_r * 1.02), (*nb, neck_r)]))
        self.neck_base, self.neck_top, self.neck_r = nb, top, neck_r

    def skin(self, mat, low, step_mm=5.0, tris=None):
        c, h = self.c, self.h
        obj = sdf.mesh("head", self.field, (c[0] - 0.62 * h, c[1] - 0.62 * h, low - 0.004), (c[0] + 0.62 * h, c[1] + 0.62 * h, c[2] + 0.56 * h), step_mm / 1000, mat,
                       keep=lambda P: P[:, 2] > low, tris=tris)
        P = sdf.points(obj)
        k = 1 - step(self.face(P), 0.002, 0.030 * h)         # (all that is face turns with the head, its underside too)
        k = np.maximum(k, step(P[:, 2], self.neck_base[2] + 0.4 * (c[2] - 0.5 * h - self.neck_base[2]), c[2] - 0.40 * h))
        sdf.skin(obj, {"head": k, "neck": 1 - k})
        obj.vertex_groups.new(name="facemask").add(np.nonzero(k > 0.6)[0].tolist(), 1.0, "REPLACE")
        return obj


SPAN = 0.60              # half the width of the face picture, in fractions of h; its middle lies at z = -0.10


def face_uv(head, obj):
    """The face picture seen from the front, its margins wrapped on round the back of the head."""
    P = sdf.points(obj)
    x, z = head.flat(P)
    back = np.maximum(0.0, (P[:, 1] - head.c[1]) / head.h)
    x = x + np.where(x < 0, -1, 1) * back
    ip.paint_at(obj, np.stack([np.clip(0.5 + x / (2 * SPAN), 0.004, 0.996), np.clip(0.5 + (z + 0.10) / (2 * SPAN), 0.004, 0.996)], axis=1))
    return obj


def face_sheet(L, n=1024):
    """Blush, the shade of the lids, the tip of the nose."""
    p = ap.Picture(n, n)
    U, W = p.grid()
    x, z = (U - 0.5) * 2 * SPAN, (W - 0.5) * 2 * SPAN - 0.10
    ax = np.abs(x)
    p.lay(0.80 * np.exp(-(((ax - 0.315) / 0.078) ** 2 + ((z + 0.245) / 0.050) ** 2) ** 1.25), L["blush"])
    p.lay(0.45 * np.exp(-((ax - 0.295) / 0.020) ** 2 - ((z + 0.228) / 0.011) ** 2), "#FFF6F0")                   # a spot of light on the cheek
    p.lay(0.45 * np.exp(-((ax - L["x"]) / (0.98 * L["w"])) ** 4 - ((z - L["z"] - 0.98 * L["up"]) / 0.030) ** 2), L["lid"])
    p.lay(0.55 * np.exp(-(x / 0.017) ** 2 - ((z + 0.203) / 0.008) ** 2), L["nose"])
    for a, b, w, h in L.get("smear", ()):                    # chocolate on the cheek
        p.lay(np.clip((1 - np.hypot((x - a - 0.35 * (z - b)) / w, (z - b) / h)) * 9, 0, 1), "#7A4526")
    return p


def shape(kind, x, z):
    """How far (roughly) a point lies outside a little heart or a four-pointed star of radius 1."""
    if kind == "heart":
        ax = np.abs(x)
        return np.hypot(ax - 0.05, (z + 0.12) - 0.80 * np.sqrt(np.clip(ax, 0, None) + 1e-6)) - 0.80
    return (np.abs(x) + 1e-9) ** 0.55 + (np.abs(z) + 1e-9) ** 0.55 - 1.0


def paint_eye(p, x0, L):
    """anime_parts.paint_eye with more light in it: a big window, a glow rising from below, and a little star or heart (L["spark"])."""
    ap.paint_eye(p, x0, 1, dict(L, lights=False))
    n = p.h
    q = ap.Picture(n, n)
    q.rgb, q.a = p.rgb[:, x0:x0 + n].copy(), np.ones((n, n))
    s = (np.arange(n) + 0.5) / n
    X, Z = np.meshgrid((s - 0.5) * 2 * ap.EYE_HALF, (0.5 - s) * 2 * ap.EYE_HALF)
    r = L["iris"]
    nx, nz = X / (0.93 * r), Z / (1.12 * r)
    aa = 2 * ap.EYE_HALF / n / r
    cover = lambda d, k=1.0: np.clip(0.5 - d * k / aa, 0, 1)                         # noqa: E731
    inside = cover(np.hypot(nx, nz) - 0.90)
    q.lay(0.70 * inside * step(-nz, 0.35, 1.05), L["iris_light"])
    q.lay(0.60 * inside * cover(np.hypot(nx / 0.62, (nz + 0.60) / 0.22) - 1.0, 0.22), L["glow"])
    q.lay(cover(np.hypot((nx + 0.34) / 0.30, (nz - 0.40) / 0.30) - 1.0, 0.30), "#FFFFFF")                        # the window
    q.lay(cover(np.hypot((nx - 0.10) / 0.10, (nz - 0.66) / 0.10) - 1.0, 0.10), "#FFFFFF")
    q.lay(cover(shape(L["spark"], (nx - 0.44) / 0.24, (nz + 0.42) / 0.21), 0.20), "#FFFFFF")
    p.rgb[:, x0:x0 + n] = q.rgb


def eye_sheet(L, n=768):
    p = ap.Picture(2 * n, n)
    paint_eye(p, 0, L)
    paint_eye(p, n, L)
    return p


def grin_sheet(n=512):
    """Inside a laughing mouth: dark above, the tongue below, the edge of the teeth."""
    p = ap.Picture(n, n, "#8C2B3A")
    U, W = p.grid()
    p.lay(step(W, 0.45, 1.0) * 0.45, "#5E1526")
    p.lay(np.clip((1 - np.hypot((U - 0.5) / 0.40, (W - 0.02) / 0.50)) * 12, 0, 1), "#F58A94")
    p.lay(0.6 * np.clip((1 - np.hypot((U - 0.46) / 0.13, (W - 0.30) / 0.07)) * 5, 0, 1), "#FFC2C4")
    p.lay(np.clip((W - (0.80 + 0.5 * (U - 0.5) ** 2)) * n / 3, 0, 1), "#FFFFFF")
    return p


def grin(head, M, w=0.075, z=-0.290, deep=0.082, lift=0.016, lean=0.0):
    """An open smile: flat above, round below, its corners up."""
    up = ip.line([(-w, z + lift), (-0.55 * w, z + 0.10 * lift), (0, z - 0.10 * lift), (0.55 * w, z + 0.10 * lift), (w, z + lift + lean)])
    lo = ip.line([(-w, z + lift), (-0.82 * w, z - 0.52 * deep), (-0.36 * w, z - 0.94 * deep), (0.0, z - deep), (0.36 * w, z - 0.94 * deep), (0.82 * w, z - 0.52 * deep), (w, z + lift + lean)])
    o = ip.decal("mouth", head, up, lo, M["mouth"], off=0.0009, n=16, m=5)
    o["texel"] = 4.0
    n, m = ip.fewer(16, 5), ip.fewer(5, 1)
    x, _ = head.flat(sdf.points(o))
    v = 1 - np.repeat(np.arange(m + 1) / m, n + 1)
    ip.paint_at(o, np.stack([np.clip(0.5 + x / (2 * w), 0.004, 0.996), np.clip(v, 0.004, 0.996)], axis=1))
    out = [(o, "head")]
    edge = [(-w - 0.006, z + lift + 0.004)] + [up(u) for u in (0.12, 0.3, 0.5, 0.7, 0.88)] + [(w + 0.006, z + lift + lean + 0.004)]
    out.append((ip.stroke("mouth_top", head, edge, [0.006, 0.010, 0.012, 0.012, 0.012, 0.010, 0.006], M["lash_soft"], off=0.0016, n=14), "head"))
    out.append((ip.stroke("mouth_low", head, [lo(u) for u in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)], [0.003, 0.007, 0.008, 0.008, 0.007, 0.003], M["lash_soft"], off=0.0013, n=14), "head"))
    return out


def ear(head, sx, mat, x=0.500, y=0.020, z=-0.105):
    h, c = head.h, Vector(head.c)
    s = lambda a, b, d: c + Vector((a * sx, b, d)) * h                              # noqa: E731
    f = blend(0.03 * h, egg(s(x, y, z), (0.034 * h, 0.062 * h, 0.080 * h), rot=(-0.12, 0, 0.35 * sx)), egg(s(x - 0.03, y - 0.01, z - 0.02), (0.04 * h, 0.05 * h, 0.05 * h)))
    f = carve(f, egg(s(x + 0.036, y - 0.018, z + 0.004), (0.022 * h, 0.036 * h, 0.050 * h), rot=(-0.12, 0, 0.35 * sx)), 0.02 * h)
    q = s(x, y, z)
    return (sdf.mesh(f"ear{sx}", f, q - Vector((1, 1, 1)) * 0.13 * h, q + Vector((1, 1, 1)) * 0.13 * h, 0.013 * h, mat, rounds=6, tris=300), "head")


# ---- hair -------------------------------------------------------------------------------------------------------------------------------
class Hair:
    """Locks laid over a volume round the head, by angles from its middle: az from the front (+ her left), el from the horizon."""

    def __init__(self, head):
        h, self.head = head.h, head
        at = lambda *p: V(head.c) + np.array(p) * h                                  # noqa: E731
        self.at, self.h = at, h
        self.c = at(0, 0.030, 0.050)
        r = lambda *x: tuple(q * h for q in x)                                       # noqa: E731
        self.vol = blend(0.14 * h, egg(at(0, 0.045, 0.085), r(0.560, 0.530, 0.470)), egg(at(0, 0.020, -0.120), r(0.522, 0.440, 0.300)))

    def on(self, az, el, lift=0.0):
        a, e = np.radians(az), np.radians(el)
        d = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
        return sdf.cast(self.vol, [self.c + d * 1.4 * self.h], -d, reach=1.4 * self.h, steps=40)[0][0] + d * lift * self.h

    def path(self, pts, n=14, free=()):
        """pts: (az, el, lift) over the head; free: further points, in fractions of h from the head's centre."""
        P = [self.on(*p) for p in pts] + [self.at(*p) for p in free]
        return ip.smooth(P, n)

    def arc(self, a, b, lift=(0.0, 0.0), n=12, bulge=0.0):
        """The short way over the head from one direction to another."""
        def way(p):
            x, e = np.radians(p[0]), np.radians(p[1])
            return np.array([math.sin(x) * math.cos(e), -math.cos(x) * math.cos(e), math.sin(e)])
        u, v = way(a), way(b)
        g = math.acos(np.clip(u @ v, -1, 1))
        out = []
        for t in np.linspace(0, 1, n + 1):
            d = (math.sin((1 - t) * g) * u + math.sin(t * g) * v) / math.sin(g)
            q = sdf.cast(self.vol, [self.c + d * 1.4 * self.h], -d, reach=1.4 * self.h, steps=40)[0][0]
            out.append(q + d * self.h * (lift[0] + (lift[1] - lift[0]) * t + bulge * math.sin(math.pi * t)))
        return np.array(out)

    def nape(self, az, lift, z):
        """A point (fractions of h) beside the neck, under the edge of the hair."""
        a = math.radians(az)
        d = np.array([math.sin(a), -math.cos(a), 0.0])
        q = sdf.cast(self.vol, [np.array([*self.c[:2], self.head.c[2] - 0.30 * self.h]) + d * self.h], -d, reach=self.h, steps=40)[0][0] + d * lift * self.h
        q[2] = self.head.c[2] + z * self.h
        return tuple((q - V(self.head.c)) / self.h)

    def out(self, P):
        return sdf.normals(self.vol, P)


# ---- the body ----------------------------------------------------------------------------------------------------------------------------
TWIN = 2.5               # a chibi's limbs against those the widths in anime_parts.Figure.weights were made for


class ChibiFigure(ap.Figure):
    def __init__(self, J, torso, arm, leg, k=0.016):
        super().__init__(J, torso, arm, leg, k)
        big = lambda f: (lambda P: f(P / TWIN) * TWIN)                               # noqa: E731
        self.twin = ap.Figure.__new__(ap.Figure)
        self.twin.J = {n: Vector(p) * TWIN for n, p in J.items()}
        self.twin.torso, self.twin.arms = big(torso), {s: big(f) for s, f in self.arms.items()}

    def weights(self, P, hand=True):
        return self.twin.weights(np.asarray(P) * TWIN, hand)


# ---- hands -------------------------------------------------------------------------------------------------------------------------------
def paw(name, wrist, d, thumb, palm, mat, k=1.0, curl=1.0, step_mm=2.8, tris=1000):
    """A small open hand: a round palm and short fat fingers, a little apart."""
    w, d = V(wrist), V(d) / np.linalg.norm(V(d))
    l = V(thumb) - d * (V(thumb) @ d)
    l /= np.linalg.norm(l)
    n = V(palm) - d * (V(palm) @ d) - l * (V(palm) @ l)
    n /= np.linalg.norm(n)
    p = lambda along, across, down: w + (d * along + l * across + n * down) * k       # noqa: E731
    fingers = []
    for i, long in enumerate((0.92, 1.0, 0.94, 0.80)):
        across = (1.5 - i) * 0.0118
        q, g, path = p(0.030, across, 0.0), 0.10 * curl, [(*p(0.022, across * 0.9, 0), 0.0066 * k)]
        for seg, r in ((0.0110, 0.0066), (0.0100, 0.0062), (0.0070, 0.0054)):
            q = q + (d * math.cos(g) + n * math.sin(g) + l * 0.09 * (1.5 - i)) * seg * long * k
            path.append((*q, r * k))
            g += 0.30 * curl
        fingers.append(tube(path))
    body = blend(0.012 * k, cone(w - d * 0.020 * k, p(0.004, 0, 0), 0.0165 * k, 0.0160 * k), sdf.egg(p(0.018, 0, 0.001), (0.0215 * k, 0.0215 * k, 0.0125 * k), rot=np.stack([l, d, np.cross(l, d)], axis=1)))
    body = blend(0.010 * k, body, tube([(*p(0.010, 0.013, 0.002), 0.0090 * k), (*p(0.022, 0.0245, 0.005), 0.0076 * k), (*p(0.033, 0.0285, 0.009), 0.0062 * k)]))
    f = lambda P: sdf.smin(body(P), np.min([g(P) for g in fingers], axis=0), 0.006 * k)       # noqa: E731
    lo, hi = np.minimum(w, w + d * 0.075 * k) - 0.036 * k, np.maximum(w, w + d * 0.075 * k) + 0.036 * k
    return sdf.mesh(name, f, lo, hi, step_mm / 1000, mat, tris=tris, rounds=3)


# ---- placing ------------------------------------------------------------------------------------------------------------------------------
def frame(front, up=(0, 0, 1)):
    """3x3: x to its left, y away from the viewer, z up, for something that faces `front`."""
    y = -Vector(front).normalized()
    x = y.cross(Vector(up)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def placed(f, at, R=None, k=1.0):
    """A field made round the origin, set up elsewhere."""
    at, R = V(at), np.eye(3) if R is None else np.array(R)
    return lambda P: f((P - at) @ R / k) * k


def put(obj, at, R=None, k=1.0):
    """The same for an object."""
    M = (R if R is not None else Matrix.Identity(3)).to_4x4()
    obj.data.transform(Matrix.Translation(Vector(at)) @ M @ Matrix.Scale(k, 4))
    if "field_normal" in obj.data.attributes:
        a = obj.data.attributes["field_normal"].data
        N = np.empty(len(a) * 3, dtype=np.float32)
        a.foreach_get("vector", N)
        a.foreach_set("vector", (N.reshape(-1, 3) @ np.array(M.to_3x3()).T).astype(np.float32).ravel())
    return obj


# ---- ribbons ---------------------------------------------------------------------------------------------------------------------------------
def bow(name, at, size, front, mat, knot, up=(0, 0, 1), droop=0.10, fat=1.0, tris=900, bone="head", step_mm=None):
    """A plump bow: two loops with folds running out of the knot, hollow at their ends. size: half its width."""
    R, k = frame(front, up), size
    shell = blend(0.16, cone((0.02, 0, 0), (0.30, 0, 0), 0.10, 0.17), egg((0.60, 0.02, 0.0), (0.40, 0.20 * fat, 0.40)))

    def loop(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        Q[:, 2] = Q[:, 2] + droop * Q[:, 0] ** 1.5
        x = Q[:, 0]
        body = shell(Q)
        a = np.arctan2(Q[:, 2], np.maximum(x, 1e-6))
        fold = sum(np.exp(-((a - c) / 0.085) ** 2) for c in (-0.30, 0.02, 0.34))
        body = body + 0.030 * fold * step(x, 0.08, 0.30) * (1 - step(x, 0.55, 0.98))
        hole = egg((1.02, 0.02, 0.0), (0.24, 0.11 * fat, 0.27))(Q)
        return -sdf.smin(-body, hole, 0.06)
    h = (step_mm or 1000 * size / 24) / 1000
    o = sdf.mesh(name, placed(loop, at, R, k), V(at) - 1.25 * size, V(at) + 1.25 * size, h, mat, tris=tris, rounds=5)
    q = sdf.mesh(name + "_knot", placed(egg((0, -0.03, 0), (0.135, 0.17 * fat, 0.20)), at, R, k), V(at) - 0.4 * size, V(at) + 0.4 * size, 0.045 * size, knot, tris=max(80, tris // 6), rounds=4)
    return [(o, bone), (q, bone)]


def scallops(name, field, path, r, mat, lift=0.0, bone="skinned", closed=True, flat=0.55, n=7):
    """A row of little half-round tongues along a path on `field` (lace, or drops of cream)."""
    P = np.asarray(path, float)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    k = max(3, round(L[-1] / (1.72 * r)))
    s = (np.arange(k) + (0 if closed else 0.5)) * L[-1] / k
    Q = np.stack([np.interp(s, L, P[:, i]) for i in range(3)], axis=1)
    N = sdf.normals(field, Q)
    T = np.stack([np.interp((s + 1e-3) % L[-1], L, P[:, i]) - np.interp((s - 1e-3) % L[-1], L, P[:, i]) for i in range(3)], axis=1)
    out, seg = [], ip.fewer(n, 5)
    for q, nn, t in zip(Q, N, T):
        t = t / max(np.linalg.norm(t), 1e-9)
        out.append((q + nn * lift, nn, t))
    rows_v, faces, c = [], [], 0
    for q, nn, t in out:                                     # each a flattened dome
        b = np.cross(nn, t)
        ring = [q + r * (t * math.cos(a) + b * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 2 * seg, endpoint=False)]
        mid = [q + 0.62 * r * (t * math.cos(a) + b * math.sin(a)) + nn * r * flat * 0.78 for a in np.linspace(0, 2 * math.pi, 2 * seg, endpoint=False)]
        m = 2 * seg
        rows_v += ring + mid + [q + nn * r * flat]
        for i in range(m):
            j = (i + 1) % m
            faces.append((c + i, c + j, c + m + j, c + m + i))
            faces.append((c + m + i, c + m + j, c + 2 * m))
        c += 2 * m + 1
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in rows_v], [], faces)
    me.update()
    o = bc.link(bpy.data.objects.new(name, me))
    bc.set_mat(o, mat)
    bc.shade(o, True, 180)
    o["cloth"] = True
    if faces and np.array(me.polygons[1].normal) @ out[0][1] < 0:
        me.flip_normals()
    return o


# ---- sweets ------------------------------------------------------------------------------------------------------------------------------------
def swirl(name, base, r, height, mat, turns=2.6, ribs=6, thick=None, twist=5.0, axis=(0, 0, 1), n=84, ring=14, tip=(0.0, 0.0), uv=None, flat=0.90):
    """Whipped cream from a star nozzle: a ribbed rope laid in a narrowing coil and drawn up into a tip. r: radius of the lowest coil's outside."""
    thick = thick or height / (turns + 0.9) * 0.62
    n, ring = ip.fewer(n, 26), ip.fewer(ring, 8)
    t = np.linspace(0, 1, n + 1)
    k = t ** 0.92
    R = (r - thick) * (1 - k) ** 0.80 * (1 - step(t, 0.86, 1.0))
    a = 2 * math.pi * turns * t
    z = thick * flat + (height - thick) * k ** 1.02
    P = np.stack([R * np.cos(a) + tip[0] * step(t, 0.8, 1), R * np.sin(a) + tip[1] * step(t, 0.8, 1), z], axis=1)
    w = thick * np.interp(t, [0, 0.03, 0.10, 0.6, 0.86, 0.95, 1.0], [0.25, 0.75, 1.0, 0.86, 0.60, 0.34, 0.02])
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = np.array([0, 0, 1.0]) - T * T[:, 2:3]
    up /= np.maximum(np.linalg.norm(up, axis=1, keepdims=True), 1e-6)
    side = np.cross(T, up)
    rows = []
    for i in range(n + 1):
        b = np.linspace(0, 2 * math.pi, ring, endpoint=False)
        q = w[i] * (1 + 0.15 * np.cos(ribs * b + twist * a[i] / ribs * 1.0) * step(t[i], 0.0, 0.06))
        rows.append([tuple(P[i] + side[i] * math.cos(g) * m + up[i] * math.sin(g) * m * flat) for g, m in zip(b, q)])
    o = ip.grid_mesh(name, rows, mat, closed=True)
    ap.facing(o, (0.0, 0.0, 0.4 * height))
    # (a coil also has faces that look inward: decide by the rope itself)
    c = np.array([f.center for f in o.data.polygons])
    N = np.array([f.normal for f in o.data.polygons])
    near = P[np.argmin(((c[:, None] - P[None]) ** 2).sum(2), axis=1)]
    if ((c - near) * N).sum() < 0:
        o.data.flip_normals()
    if uv is not None:
        ip.paint_at(o, np.stack([np.tile((np.arange(ring) + 0.5) / ring, n + 1), np.repeat(0.97 - 0.62 * t, ring)], axis=1))
    Z = Vector(axis).normalized()
    return put(o, base, Z.to_track_quat("Z", "Y").to_matrix())


def seeds(name, field, pts, size, mat, way):
    """Small drops set into a surface: strawberry pips, sprinkles, chips."""
    import bpy
    vs, fs = [], []
    P = sdf.snap(field, np.array(pts, float), 0.0, steps=8)
    N = sdf.normals(field, P)
    w = np.broadcast_to(np.asarray(way, float), P.shape)
    for p, nn, d in zip(P, N, w):
        d = d - nn * (d @ nn)
        d = d / max(np.linalg.norm(d), 1e-9)
        b = np.cross(nn, d)
        c = len(vs)
        a = np.linspace(0, 2 * math.pi, 6, endpoint=False)
        vs += [tuple(p + size[0] * d * math.cos(g) + size[1] * b * math.sin(g) - nn * 0.2 * size[2]) for g in a] + [tuple(p + nn * size[2])]
        fs += [(c + i, c + (i + 1) % 6, c + 6) for i in range(6)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    if np.array(me.polygons[0].normal) @ N[0] < 0:
        me.flip_normals()
    o = bc.link(bpy.data.objects.new(name, me))
    bc.set_mat(o, mat)
    bc.shade(o, True, 180)
    o["cloth"] = True
    return o


def strawberry(name, at, r, M, axis=(0, 0, 1), bone="head", tris=700, leaves=6, pips=5):
    """Point down along -axis, its leaves on top. M: red, seed, leaf."""
    R = Vector(axis).normalized().to_track_quat("Z", "Y").to_matrix()
    f = blend(0.55, egg((0, 0, 0.12), (0.98, 0.98, 0.72)), egg((0, 0, -0.62), (0.46, 0.46, 0.55)))
    dots = []
    for j in range(pips):
        z = 0.52 - 1.42 * j / max(1, pips - 1)
        m = max(3, round(8 * math.sqrt(max(0.05, 1 - ((z + 0.05) / 1.12) ** 2))))
        dots += [(math.cos(2 * math.pi * (i + 0.5 * (j % 2)) / m) * 0.9, math.sin(2 * math.pi * (i + 0.5 * (j % 2)) / m) * 0.9, z) for i in range(m)]
    D = sdf.snap(f, np.array(dots), 0.0, steps=10)
    dimpled = (lambda P: f(P) + 0.055 * np.exp(-(((P[:, None] - D[None]) ** 2).sum(2)).min(1) / 0.016)) if bc.DETAIL == 1 else f
    w = lambda g: placed(g, at, R, r)                                                # noqa: E731
    out = [(sdf.mesh(name, w(dimpled), V(at) - 1.45 * r, V(at) + 1.45 * r, r / 9.5, M["red"], tris=tris, rounds=3), bone)]
    A = V(at)
    if bc.DETAIL > 0.3:
        out.append((seeds(name + "_pips", w(dimpled), D @ np.array(R).T * r + A, (0.090 * r, 0.050 * r, 0.050 * r), M["seed"], tuple(-Vector(axis))), bone))
    for i in range(leaves):
        a = 2 * math.pi * i / leaves + 0.3
        d, s = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        P = ip.smooth([d * 0.05 + (0, 0, 0.90), d * 0.45 + (0, 0, 0.93), d * 0.92 + (0, 0, 0.62), d * 1.20 + (0, 0, 0.52)], 6)
        o = ip.clump(f"{name}_leaf{i}", (P @ np.array(R).T) * r + A, np.repeat([np.array(R) @ (d * 0.5 + np.array([0, 0, 1.0]))], len(P), axis=0), [q * r for q in (0.30, 0.55, 0.62, 0.50, 0.0)], [0.10 * r] * 4 + [0.0], M["leaf"], across=4)
        out.append((o, bone))
    P = ip.smooth([(0, 0, 0.88), (0.04, 0, 1.10), (0.16, 0.04, 1.32)], 5)
    out.append((ip.clump(name + "_stalk", (P @ np.array(R).T) * r + A, np.repeat([np.array(R) @ np.array([0, -1.0, 0])], len(P), axis=0), [0.16 * r, 0.13 * r, 0.10 * r], [0.10 * r] * 3, M["leaf"], across=4), bone))
    return out


def turned(name, prof, at, mat, axis=(0, 0, 1), n=24, wave=None, sharp=40):
    """A turned piece: [(z, radius)] round `axis`; wave(a, i) -> what is added to row i's radius at angle a."""
    n = ip.fewer(n, 10)
    a = 2 * np.pi * np.arange(n) / n
    rows = [[((r + (wave(x, i) if wave else 0.0)) * math.cos(x), (r + (wave(x, i) if wave else 0.0)) * math.sin(x), z) for x in a] for i, (z, r) in enumerate(prof)]
    o = ip.grid_mesh(name, rows, mat, closed=True)
    c = np.array([f.center for f in o.data.polygons])
    N = np.array([f.normal for f in o.data.polygons])
    mid = np.array([0, 0, 0.5 * (prof[0][0] + prof[-1][0])])
    if ((c - mid) * N).sum() < 0:
        o.data.flip_normals()
    bc.shade(o, True, sharp)
    return put(o, at, Vector(axis).normalized().to_track_quat("Z", "Y").to_matrix())


def macaron(name, at, r, M, axis=(0, 0, 1), bone="head", shell="pink", fill="cream"):
    """Two smooth domes with their ruffled feet, cream between."""
    out = []
    ruffle = lambda x, i: (0.030 * r * math.sin(17 * x + i) + 0.018 * r * math.sin(29 * x + 2 * i)) if i in (0, 1) else 0.0      # noqa: E731
    Z = Vector(axis).normalized()
    for s in (1, -1):
        prof = [(0.13, 0.90), (0.19, 0.985), (0.255, 0.955), (0.27, 1.0), (0.38, 0.985), (0.52, 0.87), (0.62, 0.62), (0.665, 0.32), (0.675, 0.02)]
        out.append((turned(f"{name}{s}", [(z * r, q * r) for z, q in prof], at, M[shell], tuple(Z * s), n=30, wave=ruffle, sharp=60), bone))
    out.append((turned(name + "_fill", [(z * r, q * r) for z, q in ((-0.17, 0.80), (-0.09, 0.915), (0.0, 0.94), (0.09, 0.915), (0.17, 0.80))], at, M[fill], tuple(Z), n=24), bone))
    return out


def icing(name, mat, point, cols=120, rows=9, wall=0.006, strands=None):
    """A coat of icing over a skirt: point(a, k) -> its surface at angle a, k = 0 the top .. 1 its hem at that angle, which runs into drops. The edge is a
    thick round lip. strands: sugar strands strewn over it (see strewn). They are painted in metres, as if the front half were unrolled flat and the back
    half were its mirror image: no seam, and nothing stretched where the skirt is narrow."""
    cols, rows = ip.fewer(cols, 48), ip.fewer(rows, 5)
    A = 2 * np.pi * np.arange(cols) / cols - math.pi / 2
    G = np.array([[point(a, j / rows) for a in A] for j in range(rows + 1)], float)
    d = G[-1] - G[-2]
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    t = np.roll(G[-1], -1, axis=0) - np.roll(G[-1], 1, axis=0)
    out = np.cross(t, d)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    if (out * (G[-1] - G[-1].mean(0)))[:, :2].sum() < 0:
        out = -out
    lip = [G[-1] + d * wall * q + out * wall * p for q, p in ((0.55, -0.12), (0.75, -0.50), (0.45, -0.95), (-0.5, -1.0))]
    fat = [G[j] + out * wall * 0.45 * math.sin(math.pi * min(1.0, max(0.0, (j / rows - 0.55) / 0.45)) * 0.55) for j in range(rows + 1)]
    R = np.array(fat + lip)
    o = ip.grid_mesh(name, R, mat, closed=True)
    c = max(o.data.polygons[: cols * rows], key=lambda f: f.center.y)
    if c.normal.y < 0:
        o.data.flip_normals()
    if strands:
        r = np.linalg.norm(R[:, :, :2] - R[0, :, :2].mean(0), axis=2)
        down = np.concatenate([np.zeros((1, cols)), np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=2), axis=0)])
        cone = (r[rows].mean() - r[0].mean()) / down[rows].mean()                # how much of a full circle the unrolled skirt takes up
        s = r[0].mean() / cone + down
        a = np.arcsin(np.clip(np.sin(A + math.pi / 2), -1, 1)) * cone            # 0 in front, there and back again behind
        x, y = s * np.sin(a), -s * np.cos(a)
        x0, x1, y0, y1 = x.min() - 0.004, x.max() + 0.004, y.min() - 0.004, y.max() + 0.004
        ip.paint_at(o, np.stack([(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)], axis=2).reshape(-1, 2))
        front = np.argsort(a[np.cos(A + math.pi / 2) > -1e-9])
        ways, ends = a[np.cos(A + math.pi / 2) > -1e-9][front], s[rows][np.cos(A + math.pi / 2) > -1e-9][front]

        def clear(X, Y):
            """How far a point of the picture lies inside the coat, metres."""
            S, W = math.hypot(X + x0, Y + y0), math.atan2(X + x0, -(Y + y0))
            return min(S - s[0].min(), S * (ways[-1] - abs(W)), *(float(np.interp(W + q, ways, ends)) - S for q in (-0.03, 0.0, 0.03)))
        ip.painted([mat], strewn(x1 - x0, y1 - y0, clear, **strands))
    o["cloth"] = True
    bc.shade(o, True, 180)
    return o


def strewn(wide, high, clear, colours, count=60, seed=3, size=(0.0070, 0.0026), base=None, n=2048):
    """Sugar strands strewn over icing, each with its shadow. wide, high: the ground the picture covers, metres; clear(x, y): how far a point is from the
    edge of the coat; size: half the length and half the thickness of a strand."""
    m = max(64, int(round(n * high / wide)))
    p, rng = ap.Picture(n, m), np.random.default_rng(seed)
    L, tries = [], 0
    while len(L) < count and tries < 20000:
        x, y, a, tries = rng.uniform(0, wide), rng.uniform(0, high), rng.uniform(0, math.pi), tries + 1
        if min(clear(x + s * math.cos(a) * size[0], y + s * math.sin(a) * size[0]) for s in (-1, 0, 1)) > 2.0 * size[1] and all(math.hypot(x - q[0], y - q[1]) > 2.7 * size[0] for q in L):
            L.append((x, y, a, len(L) % len(colours)))

    def draw(which, dz, grow, k=3):
        px, r = n * k / wide, size[1] * grow

        def f(d, X, Y):
            for x, y, a, c in L:
                if which is None or c == which:
                    u, v = math.cos(a) * size[0], math.sin(a) * size[0]
                    E = [(X((x + s * u) / wide), Y((y + s * v + dz) / high)) for s in (-1, 1)]
                    d.line(E, fill=255, width=int(round(2 * r * px)))
                    for q in E:
                        d.ellipse([q[0] - r * px, q[1] - r * px, q[0] + r * px, q[1] + r * px], fill=255)
        return f
    if base:
        p.draw(draw(None, -0.0012, 1.25), base, blur=1.0)
    for i, colour in enumerate(colours):
        p.draw(draw(i, 0, 1.0), colour)
    p.a[-1, 0] = 0
    return p


def slab(name, field, z0, z1, centre, mat, grow=0.0, round_=0.003, n=40):
    """A sole: the outline of `field` between two heights, its edges rounded."""
    n = ip.fewer(n, 18)
    A = 2 * np.pi * np.arange(n) / n
    d = np.stack([np.cos(A), np.sin(A), 0 * A], axis=1)
    lo, hi = np.zeros(n), np.full(n, 0.2)
    c = np.array([*centre, 0.5 * (z0 + z1)])
    for _ in range(24):
        m = 0.5 * (lo + hi)
        inside = field(c + d * m[:, None]) < grow
        lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
    rows = []
    for z, back in ((z0, 0.03), (z0, round_), (z0 + 0.35 * round_, 0.25 * round_), (z0 + round_, 0.0), (z1 - round_, 0.0), (z1 - 0.35 * round_, 0.25 * round_), (z1, round_), (z1, 0.03)):
        q = c + d * np.maximum(0.0005, lo - back)[:, None]
        q[:, 2] = z
        rows.append(q)
    o = ap.facing(ip.grid_mesh(name, rows, mat, closed=True), tuple(c))
    bc.shade(o, True, 60)
    return o


# ---- clips -----------------------------------------------------------------------------------------------------------------------------------------
def hit_keys(arm):
    """bc.hit_keys with less in the neck: this head is as big as the body under it."""
    bc.hit_keys(arm)
    P = arm.pose.bones
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        bc.key_rot(P["spine"], f, x=-11 * k)
        bc.key_rot(P["chest"], f, x=-7 * k, y=8 * k)
        bc.key_rot(P["head"], f, x=-9 * k, z=7 * k)
