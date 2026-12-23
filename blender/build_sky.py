"""The fourth arena, 雲海神苑: a shrine garden on islands floating over a sea of cloud, by day.

    blender -b --factory-startup --python-exit-code 1 -P blender/build_sky.py -- --out assets/level/sky.glb [--fast]

Writes the GLB and, beside it, the JSON the game plays on (heightmap, colliders, vents, light). Set out like 熔淵祭壇, with cloud where
that has lava: a round island (the court, r 6.7) and four more round it, a bridge to each:
  north  the great torii and the shrine        east   the old cherry tree, a tea bench under a parasol
  south  a walk through small torii, a censer   west   a pond that runs over the edge, pines, a stone pagoda
Vents (court corners) and wind stones (between the outer islands) throw whoever steps on them into the air: the way across, and up
for a dive. The ground is one function, height(); past an island's edge it drops away, and below BRINK there is nothing to stand on
until CLOUD. Built with scenery.py; leaves are cards with blender/textures/foliage.png (tools/scene/foliage.py).
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_level as bl  # noqa: E402
import scenery as sc  # noqa: E402
from build_character import link, reset_scene  # noqa: E402

SIZE, RES = 64.0, 257          # 0.25 m samples: the edges are sheer
CLOUD = -3.0                   # where a fall ends (the wind takes it from there)
SEA = -1.75                    # the cloud one sees
BRINK = -0.5                   # ground lower than this is no ground
R_MAIN = 11.0
SAT0, SAT1, SAT_A = 14.5, 23.9, math.radians(29)      # the outer islands: from .. to, half their angle
ARCH = (9.9, 15.6, 1.45, 0.52)                        # a bridge: from .. to, half width, rise
STONES = 17.6                                         # wind stones: how far out (on the diagonals)
STONE_R = 1.3
VENT_AT = 9.0                                         # vents of the court, on the diagonals too
POND = (-19.6, 1.6)
UP = np.array((0.0, 0.0, 1.0))
RNG = random.Random(5)
VENTS = []

PAINT = dict(grass=("#6F9A45", "#9DB45A", "#507A39"), earth="#A8906C", petal="#F3BFD0", moss="#7C9850")


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


# ----------------------------------------------------------------------------------------
# ground
# ----------------------------------------------------------------------------------------

def bank_main(x, y):
    a = math.atan2(y, x)
    return R_MAIN + 0.26 * math.sin(3 * a + 0.4) + 0.16 * math.sin(5 * a + 1.9) + 0.09 * math.sin(11 * a) - math.hypot(x, y)


def bank_sat(k, x, y):
    """Distance in from the edge of outer island k (0 east, 1 north, 2 west, 3 south): a piece of a ring, its corners round."""
    r, a = math.hypot(x, y), math.remainder(math.atan2(y, x) - k * math.pi / 2, 2 * math.pi)
    e = 0.22 * math.sin(a * 13 + k * 2.1) + 0.14 * math.sin(r * 1.9 + a * 9 + k)
    return smin(smin(r - SAT0, SAT1 - r, 3.0), (SAT_A - abs(a)) * r, 3.4) + e * smooth(0.0, 0.12, abs(a) - 0.02)


def bank_stone(x, y):
    q = STONES * math.sqrt(0.5)
    return STONE_R - math.hypot(abs(x) - q, abs(y) - q)


def pond(x, y):
    """Distance in from the pond's shore; its brook runs out over the western edge."""
    dx, dy = x - POND[0], (y - POND[1]) * 0.86
    a = math.atan2(dy, dx)
    d = 2.35 + 0.30 * math.sin(2 * a + 0.6) + 0.18 * math.sin(3 * a + 2.2) - math.hypot(dx, dy)
    return max(d, 0.52 + 0.06 * math.sin(x * 3) - abs(y - POND[1] - 0.25 * math.sin((x - POND[0]) * 0.8))) if x < POND[0] - 1.2 else d


def pieces(x, y):
    """[(distance in from the edge, height of the ground there)]"""
    r, a = math.hypot(x, y), math.atan2(y, x)
    out = [(bank_main(x, y), 0.0)]
    k = round(a / (math.pi / 2)) % 4
    if r > 12:
        b = bank_sat(k, x, y)
        way = min(abs(x), abs(y))
        roll = 0.10 + 0.13 * math.sin(x * 0.55 + 1.0) * math.cos(y * 0.5) + 0.05 * math.sin(x * 1.3 - y * 0.9)
        top = max(0.0, roll * smooth(0.3, 2.4, b) * smooth(1.4, 3.4, way))
        if k == 2:
            top += (-0.34 - top) * smooth(-0.25, 0.42, pond(x, y))
        out += [(b, top), (bank_stone(x, y), 0.0)]
    t, side = (abs(x), abs(y)) if k % 2 == 0 else (abs(y), abs(x))
    if ARCH[0] < t < ARCH[1]:
        u = (t - ARCH[0]) / (ARCH[1] - ARCH[0]) * 2 - 1
        out.append((ARCH[2] - side, ARCH[3] * (1 - u * u)))
    return out


def height(x, y):
    P = pieces(x, y)
    on = [top for b, top in P if b >= 0]
    return max(on) if on else max(-6.0, max(top + 8 * b for b, top in P))


def edge(x, y):
    """Distance in from the nearest edge of whatever lies here (< 0 over the cloud), bridges left out."""
    return max(b for b, _ in (pieces(x, y)[:3] if math.hypot(x, y) > 12 else pieces(x, y)[:1]))


def polar(c, bank, n, far=14.0):
    """Radius of an island about c in n directions."""
    out = []
    for a in np.linspace(0, 2 * np.pi, n, endpoint=False):
        lo, hi = 0.0, far
        for _ in range(26):
            m = 0.5 * (lo + hi)
            lo, hi = (m, hi) if bank(c[0] + m * math.cos(a), c[1] + m * math.sin(a)) > 0 else (lo, m)
        out.append(lo)
    return np.array(out)


# ----------------------------------------------------------------------------------------
# joinery
# ----------------------------------------------------------------------------------------

def frame(d, up=UP):
    """Axes of something running along d: d, left, up (as columns)."""
    d = np.asarray(d, dtype=float) / np.linalg.norm(d)
    s = np.cross(up, d)
    s = s / np.linalg.norm(s) if np.linalg.norm(s) > 1e-6 else np.array((0.0, 1.0, 0.0))
    return np.stack([d, s, np.cross(d, s)], 1)


def beam(st, mat, a, b, w, h, up=UP, bevel=0.012, **kw):
    """A squared timber from a to b, w wide, h high."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    st.add(mat, *sc.block(RNG, (np.linalg.norm(b - a) / 2, w / 2, h / 2), bevel, 0, 0.0), at=(a + b) / 2, rot=frame(b - a, up), **{"spread": 0.03, **kw})


def sweep(P, prof, up=UP, caps=True, size=None):
    """A profile [(left, up)], counter-clockwise seen from ahead, carried along the points P. size: its scale at each."""
    P, prof = np.asarray(P, dtype=float), np.asarray(prof, dtype=float)
    T, m, V = np.gradient(P, axis=0), len(prof), []
    for i, p in enumerate(P):
        R = frame(T[i], up)
        q = prof * (1 if size is None else size[i])
        V.append(p + q[:, :1] * R[:, 1] + q[:, 1:] * R[:, 2])
    F = [[j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i] for j in range(len(P) - 1) for i in range(m)]
    if caps:
        F += [list(range(m))[::-1], [(len(P) - 1) * m + i for i in range(m)]]
    return np.concatenate(V), F


def strap(st, mat, half, at, yaw=0.0):
    """A band round a post: a plain box, open above and below."""
    x, y, z = half
    V = np.array([(i * x, j * y, k * z) for k in (-1, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], dtype=float)
    st.add(mat, V, [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)] + [[4, 5, 6, 7]], at=at, yaw=yaw, spread=0)


def rect(w, h, bevel=0.0):
    w, h, b = w / 2, h / 2, bevel
    return [(w - b, -h), (w, -h + b), (w, h - b), (w - b, h), (-w + b, h), (-w, h - b), (-w, -h + b), (-w + b, -h)] if b else [(w, -h), (w, h), (-w, h), (-w, -h)]


def knob(st, at, s=1.0):
    """The gilt onion on a railing post."""
    st.add("brass", *sc.lathe([(0.050, 0.0), (0.058, 0.012), (0.050, 0.026), (0.034, 0.034), (0.034, 0.046), (0.062, 0.075), (0.066, 0.100), (0.050, 0.135), (0.022, 0.165), (0.002, 0.190)], 8), at=at, scale=s, spread=0)


def railing(st, P, h=0.78, solid=True, ends=(True, True), post=0.10):
    """Vermilion posts at the points P and three rails between them; gilt knobs where it starts and stops."""
    P = np.asarray(P, dtype=float)
    for i, p in enumerate(P):
        last = i in (0, len(P) - 1)
        tall = h + (0.10 if last and ends[i > 0] else 0.0)
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        yaw = math.atan2(d[1], d[0])
        st.add("red", *sc.block(RNG, (post / 2, post / 2, tall / 2 + 0.05), 0.010, 0, 0.0), at=p + UP * (tall / 2 - 0.05), yaw=yaw, spread=0.03)
        if last and ends[i > 0]:
            strap(st, "brass", (post / 2 + 0.008, post / 2 + 0.008, 0.035), p + UP * (tall - 0.05), yaw)
            knob(st, p + UP * tall)
        else:
            strap(st, "brass", (post / 2 + 0.006, post / 2 + 0.006, 0.022), p + UP * 0.10, yaw)
    for a, b in zip(P, P[1:]):
        beam(st, "red", a + UP * h, b + UP * h, 0.085, 0.062)
        beam(st, "red", a + UP * (h * 0.60), b + UP * (h * 0.60), 0.045, 0.055)
        beam(st, "red", a + UP * (h * 0.24), b + UP * (h * 0.24), 0.045, 0.055)
        if solid:
            c, d = (a + b) / 2, b - a
            bl.add_box(c[0], c[1], np.linalg.norm(d[:2]) / 2 + 0.04, 0.07, math.atan2(d[1], d[0]), min(a[2], b[2]) - 0.3, max(a[2], b[2]) + h)


def rope(st, a, b, sag, r0, r1, papers=4, turns=9):
    """A shimenawa from a to b, thicker in the middle, zigzags of paper and tassels of straw hanging from it."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    n = turns * 6
    q = np.linspace(0, 1, n + 1)
    C = a + (b - a) * q[:, None] - UP * (sag * 4 * q * (1 - q))[:, None]
    r = r0 + (r1 - r0) * np.sin(np.pi * q) ** 0.8
    R = frame(b - a)
    for k in range(3):
        w = 2 * np.pi * (q * turns + k / 3)
        st.add("straw", *sc.tube(C + (r * 0.55)[:, None] * (np.cos(w)[:, None] * R[:, 1] + np.sin(w)[:, None] * R[:, 2]), r * 0.62, 6), spread=0.04, tone=(0.96, 1.0, 0.92)[k], shade=False)
    side = R[:, 0]
    for i in range(papers):
        t = (i + 1) / (papers + 1)
        p = np.array([np.interp(t, q, C[:, j]) for j in range(3)]) - UP * (np.interp(t, q, r) * 1.05)
        shide(st, p, side, 0.30 * r1 / 0.10 * 0.62 + 0.12)
        if i < papers - 1:
            u = (i + 1.5) / (papers + 1)
            p = np.array([np.interp(u, q, C[:, j]) for j in range(3)]) - UP * (np.interp(u, q, r) * 0.8)
            s = 0.5 + 3.4 * r1
            st.add("straw", *sc.lathe([(0.020, 0.0), (0.030, -0.03), (0.022, -0.05), (0.055, -0.24), (0.060, -0.30), (0.01, -0.29)], 9), at=p, scale=s, spread=0.05, shade=False)


def shide(st, p, side, h):
    """One folded paper: four leaves, each a step aside of the last."""
    out = np.cross(side, UP)
    w, l, V, F = h * 0.36, h * 0.34, [], []
    for k in range(4):
        o = side * ((-0.35 if k % 2 else 0.35) * w) + out * (0.018 * (k % 2 * 2 - 1))
        z = -k * l * 0.74
        n = len(V)
        V += [p + o - side * w / 2 + UP * z, p + o + side * w / 2 + UP * (z - 0.06 * h), p + o + side * w / 2 + UP * (z - l), p + o - side * w / 2 + UP * (z - l + 0.06 * h)]
        F.append([n, n + 1, n + 2, n + 3])
    st.add("paper", V, F, spread=0, tone=np.repeat((1.0, 0.90, 1.0, 0.90), 4), shade=False)


def curl(s=1.0, n=13, turns=1.3):
    """A lucky cloud: a long tail that rolls up into a whorl."""
    t = np.linspace(0, 1, n)
    a, r = -math.pi / 2 + t * 2 * np.pi * turns, 0.27 * (1 - 0.76 * t)
    return np.concatenate([[(-0.82, -0.12), (-0.56, -0.22), (-0.28, -0.265)], np.c_[r * np.cos(a), r * np.sin(a)]]) * s


def inlay(st, mat, stroke, at, yaw=0.0, wide=0.03, h=0.006, flip=False):
    """A stroke let into a floor."""
    q = np.asarray(stroke, dtype=float) * ((-1, 1) if flip else (1, 1))
    R = np.array(Matrix.Rotation(yaw, 3, "Z")) @ np.array(((1, 0, 0), (0, 0, 1), (0, -1, 0)), dtype=float)
    V, F = sc.ribbon(q, wide, h)
    st.add(mat, V * (1, 1, 1), F, at=at, rot=R, spread=0, shade=False)


# ----------------------------------------------------------------------------------------
# leaves
# ----------------------------------------------------------------------------------------

class Leaves:
    """Cards of blossom or needles, lit as the round heads they make up."""

    def __init__(self):
        self.V, self.N, self.C, self.UV = [], [], [], []
        self.rng = np.random.default_rng(3)

    def clump(self, c, r, cards, kind=0, tone=1.0, middle=None, flat=0.72, size=1.0, under=0.62):
        """kind 0: blossom, 1: pine. middle: of the whole crown, which shades it too."""
        g, c = self.rng, np.asarray(c, dtype=float)
        for k in range(cards):
            z = 1 - 2 * (k + 0.5) / cards                    # (spread evenly over the ball, then loosened)
            a = 2.39996 * k + g.uniform(-0.5, 0.5)
            q = math.sqrt(max(0, 1 - z * z))
            d = np.array((q * math.cos(a), q * math.sin(a), z)) + g.normal(0, 0.16, 3)
            d /= np.linalg.norm(d)
            p = c + d * (r, r, r * flat) * g.uniform(0.55, 0.92)
            n = d * 0.8 + g.normal(0, 0.42, 3) + (UP * 0.55 if kind else 0)
            n /= np.linalg.norm(n)
            t = np.cross(n, (0.0, 0.0, 1.0) if abs(n[2]) < 0.92 else (1.0, 0.0, 0.0))
            t /= np.linalg.norm(t)
            b, w = np.cross(n, t), g.uniform(0, 6.28)
            t, b = t * math.cos(w) + b * math.sin(w), b * math.cos(w) - t * math.sin(w)
            s = r * size * g.uniform(0.50, 0.68)
            self.V += [p - t * s - b * s, p + t * s - b * s, p + t * s + b * s, p - t * s + b * s]
            crown = d if middle is None else (p - middle) / max(1e-6, np.linalg.norm(p - middle))
            m = d * 0.55 + crown * 0.65 + UP * 0.25
            self.N += [m / np.linalg.norm(m)] * 4
            lit = under + (1 - under) * float(np.clip(0.55 + 0.6 * m[2] / np.linalg.norm(m), 0, 1))
            col = np.array((1.0, 1.0, 1.0)) * lit * g.uniform(0.93, 1.05) * tone
            col = col * (1.0, 0.80 + 0.20 * lit, 0.84 + 0.16 * lit) if kind == 0 else col
            self.C += [col] * 4
            u, v = (g.integers(2) + 2 * kind) / 4, g.integers(2) / 2
            e = 0.004
            self.UV += [(u + e, v + e), (u + 0.25 - e, v + e), (u + 0.25 - e, v + 0.5 - e), (u + e, v + 0.5 - e)]

    def build(self):
        n = len(self.V) // 4
        me = bpy.data.meshes.new("level_leaf")
        me.from_pydata([tuple(v) for v in self.V], [], [[4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3] for i in range(n)])
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(self.UV, dtype=np.float32).ravel())
        col = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        col.data.foreach_set("color", np.c_[np.clip(np.array(self.C), 0, 1), np.ones(4 * n)].astype(np.float32).ravel())
        m = bpy.data.materials.new("leaf")
        m.use_nodes, m.use_backface_culling, m.blend_method, m.alpha_threshold = True, False, "CLIP", 0.42
        nt, b = m.node_tree, m.node_tree.nodes["Principled BSDF"]
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(f"{sc.TEXTURES}/foliage.png", check_existing=True)
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
        b.inputs["Roughness"].default_value = 0.95
        me.materials.append(m)
        o = link(bpy.data.objects.new("level_leaf", me))
        me.use_auto_smooth = True
        me.polygons.foreach_set("use_smooth", np.ones(n, dtype=bool))
        me.normals_split_custom_set([tuple(v) for v in self.N])
        return o


LEAVES = Leaves()


def curve(a, ta, b, n=7, sag=0.0):
    """Points from a, leaving along ta, to b."""
    q = np.linspace(0, 1, n)[:, None]
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    m = a + np.asarray(ta, dtype=float) * np.linalg.norm(b - a) * 0.55
    return a * (1 - q) ** 2 + 2 * m * q * (1 - q) + b * q * q - UP * sag * 4 * q * (1 - q)


def cherry(st, rng, at, h, spread, r0, limbs=5, lean=(0.0, 0.0), cards=15, kind=0):
    """An old cherry: a wrung trunk that forks low, limbs reaching out wide and level, heads of blossom at every end."""
    at = np.asarray(at, dtype=float)
    fork = 0.36 * h
    q = np.linspace(0, 1, 8)
    T = np.c_[lean[0] * q ** 1.4 + 0.10 * r0 * 4 * np.sin(q * 5 + 1), lean[1] * q ** 1.4 + 0.08 * r0 * 4 * np.cos(q * 4), -0.25 + (fork + 0.25) * q]
    R = r0 * (1 - 0.30 * q) + 0.75 * r0 * np.exp(-q * 8)
    wood = [sc.tube(T, R, 12 if r0 > 0.4 else 9, rng.randrange(99), 0.30)]
    for k in range(6):                                       # roots
        a = 2 * np.pi * (k + rng.uniform(-0.25, 0.25)) / 6
        d, n = np.array([math.cos(a), math.sin(a), 0]) * r0, rng.uniform(0.8, 1.25)
        wood.append(sc.tube([d * 0.5 + (0, 0, 0.9 * r0), d * 1.2 + (0, 0, 0.34 * r0), d * 2.0 * n + (0, 0, 0.06 * r0), d * 3.0 * n - (0, 0, 0.32 * r0)], np.array([0.42, 0.34, 0.24, 0.10]) * r0, 7, k, 0.20))
    heads, top = [], T[-1]
    middle = top + (0, 0, 0.18 * h)
    s = spread / 5.0

    def twig(p, e, r, n=6, up=0.4):
        P = curve(p, (e - p) / np.linalg.norm(e - p) * 0.7 + UP * up, e, n)
        P[1:-1] += np.array([[rng.gauss(0, 0.05), rng.gauss(0, 0.05), rng.gauss(0, 0.05)] for _ in range(n - 2)]) * s * 2
        wood.append(sc.tube(P, np.linspace(r, r * 0.35, n), 6 if r > 0.09 else 4, rng.randrange(99), 0.18))
        return P
    for k in range(limbs):
        a = 2 * np.pi * (k + rng.uniform(-0.22, 0.22)) / limbs + 0.4
        o = np.array([math.cos(a), math.sin(a), 0])
        side = np.array([-o[1], o[0], 0])
        P = twig(top - (0, 0, rng.uniform(0.0, 0.10) * h), top + o * spread * rng.uniform(0.62, 0.80) + (0, 0, h * rng.uniform(0.26, 0.40)), r0 * 0.46, 8, 0.55)
        heads.append((P[-1], rng.uniform(1.15, 1.4) * s))
        for j, i in enumerate((3, 4, 5, 6, 7)):
            sgn = 1 if (j + k) % 2 else -1
            e = P[i] + side * sgn * spread * rng.uniform(0.24, 0.40) + o * spread * rng.uniform(0.05, 0.22) + (0, 0, h * rng.uniform(0.02, 0.16))
            Q = twig(P[i], e, r0 * 0.20, 5)
            heads += [(Q[-1], rng.uniform(0.95, 1.3) * s), (Q[2] + (0, 0, 0.25 * s), rng.uniform(0.7, 0.95) * s)]
    for k in range(3):                                       # and the crown
        a = 2.1 * k + 0.9
        P = twig(top, top + np.array([math.cos(a) * 0.26 * spread, math.sin(a) * 0.26 * spread, h * rng.uniform(0.46, 0.58)]), r0 * 0.40, 7, 0.9)
        heads += [(P[-1], 1.45 * s), (P[4], 1.1 * s), (P[-2] + (0.9 * s * math.cos(a + 1.4), 0.9 * s * math.sin(a + 1.4), 0), 1.2 * s)]
    st.add("bark", *sc.merge(*wood), at=at, spread=0, tone=rng.uniform(0.9, 1.0))
    for c, r in heads:
        LEAVES.clump(at + c, r, cards, kind, 1.0, at + middle)


def pine(st, rng, at, h, yaw=0.0, r0=0.20):
    """A black pine as gardeners train them: a trunk in bends, level boughs, pads of needles like clouds."""
    at = np.asarray(at, dtype=float)
    q = np.linspace(0, 1, 12)
    bend = 0.22 * h * np.sin(q * 6.2) * (0.35 + 0.65 * q)
    T = np.c_[bend * math.cos(yaw) + 0.10 * h * q, bend * math.sin(yaw), -0.2 + (h * 0.94 + 0.2) * q]
    wood = [sc.tube(T, r0 * (1 - 0.72 * q) + 0.6 * r0 * np.exp(-q * 12), 9, rng.randrange(99), 0.34)]
    for k in range(4):
        a = 2 * np.pi * k / 4 + yaw
        d = np.array([math.cos(a), math.sin(a), 0]) * r0
        wood.append(sc.tube([d * 0.5 + (0, 0, 0.8 * r0), d * 1.4 + (0, 0, 0.2 * r0), d * 2.8 - (0, 0, 0.3 * r0)], np.array([0.42, 0.3, 0.1]) * r0, 6, k, 0.2))
    pads = [(T[-1] + (0, 0, 0.05 * h), 0.21 * h)]
    for k in range(7):
        t = 0.34 + 0.56 * k / 6
        p = np.array([np.interp(t, q, T[:, i]) for i in range(3)])
        a = yaw + 2.5 * k + rng.uniform(-0.3, 0.3)
        o = np.array([math.cos(a), math.sin(a), 0])
        L = h * (0.44 - 0.26 * t) * rng.uniform(0.9, 1.15)
        P = curve(p, o * 0.9 + UP * 0.35, p + o * L + (0, 0, rng.uniform(-0.02, 0.05) * h), 6)
        wood.append(sc.tube(P, np.linspace(r0 * 0.42 * (1.2 - t), 0.022, 6), 6, k, 0.2))
        pads += [(P[-1] + (0, 0, 0.03 * h), h * (0.22 - 0.09 * t)), (P[3] + np.array([-o[1], o[0], 0]) * 0.07 * h * (-1) ** k + (0, 0, 0.04 * h), h * (0.17 - 0.07 * t))]
    st.add("bark", *sc.merge(*wood), at=at, spread=0, tone=0.72)
    for c, r in pads:
        LEAVES.clump(at + c, r * 1.05, 15, 1, 1.0, None, 0.34, 1.0, 0.45)


# ----------------------------------------------------------------------------------------
# islands
# ----------------------------------------------------------------------------------------

def isles():
    """(centre, bank, corners) of every island."""
    mid = 0.5 * (SAT0 + SAT1)
    out = [((0.0, 0.0), bank_main, 140)]
    for k in range(4):
        a = k * math.pi / 2
        out.append(((mid * math.cos(a), mid * math.sin(a)), lambda x, y, k=k: bank_sat(k, x, y), 104))
    return out


def turf(x, y, n):
    """Colours of the ground at points: lawn, worn earth by the paths, petals under the cherries. n: fine noise."""
    P = np.c_[x, y, 0 * x]
    lawn, dry, deep, earth, petal = (*(sc.rgb(c) for c in PAINT["grass"]), sc.rgb(PAINT["earth"]), sc.rgb(PAINT["petal"]))
    mix = lambda C, to, k: C * (1 - k[:, None]) + to * k[:, None]                    # noqa: E731
    C = np.repeat(lawn[None], len(x), 0) * (1 + 0.14 * n)[:, None]
    C = mix(C, dry, sc.step(sc.fbm(P * 0.22, 3, 5), 0.0, 0.5) * 0.75)
    C = mix(C, deep, sc.step(sc.fbm(P * 0.5, 3, 9), 0.05, 0.5) * 0.7)
    r, way = np.hypot(x, y), np.minimum(np.abs(x), np.abs(y))
    C = mix(C, earth, (1 - sc.step(way + 0.5 * n, 1.1, 2.0)) * 0.85)
    C = mix(C, earth, (1 - sc.step(np.abs(r - 8.0) + 0.6 * n, 1.0, 2.0)) * 0.75)
    for tx, ty, _, spread, *_ in CHERRIES:
        C = mix(C, petal, (1 - sc.step(np.hypot(x - tx, y - ty) + 1.6 * n, 0.25 * spread, 1.10 * spread)) * 0.72)
    return C


def grounds(st):
    """Each island's top out to its lip, and the cliff under it."""
    rng = random.Random(41)
    for c, bank, n in isles():
        R = polar(c, bank, n)
        A = np.linspace(0, 2 * np.pi, n, endpoint=False)
        D = np.c_[np.cos(A), np.sin(A)]
        levels = (-0.012, 0.0, 0.02, 0.05, 0.10, 0.17, 0.26, 0.37, 0.50, 0.65, 0.82)
        if c == (0.0, 0.0):
            levels = levels[:8] + (0.42,)
        rows = []
        for i, f in enumerate(levels):
            Q = np.array(c) + D * (R * (1 - f))[:, None]
            z = np.array([height(x, y) if f > 0 else 0.0 for x, y in Q])
            if i < 2:                                        # the lip hangs over, ragged
                z = z - (0.20, 0.035)[i] - 0.09 * sc.noise3(np.c_[Q * 2.3, 0 * z], 12) * (i == 0)
                Q = Q + D * (0.10 - 0.06 * i) * (0.6 + 0.8 * sc.noise3(np.c_[Q * 1.9, 0 * z], 13))[:, None]
            rows.append(np.c_[Q, z])
        V = np.concatenate(rows)
        m = len(rows)
        F = [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for j in range(m - 1) for i in range(n)]
        if c != (0.0, 0.0):
            V = np.concatenate([V, [(*c, height(*c))]])
            F += [[(m - 1) * n + i, (m - 1) * n + (i + 1) % n, m * n] for i in range(n)]
        fine = sc.fbm(V * (1.1, 1.1, 0), 3, 11)
        st.add("ground", V, F, tone=turf(V[:, 0], V[:, 1], fine) / sc.lin(sc.LEVELS["sand"]), spread=0)
        cliff(st, rng, c, R, A, D, n)


def cliff(st, rng, c, R, A, D, n, deep=3.6):
    """Beds of weathered rock from the lip down into the cloud: some stand out, some are eaten back; moss on what the light reaches."""
    s = rng.randrange(999)
    e = np.c_[np.array(c) + D * R[:, None], 0 * A]
    split = np.abs(sc.fbm(e * 0.55 + s, 3, s)) ** 0.7        # cracks running down
    zs, z = [-0.08], -0.08
    while z > -deep:
        z -= rng.uniform(0.22, 0.75)
        zs.append(z)
    rows, C = [], []
    rock, dark, moss = sc.rgb("#FFFFFF"), sc.rgb("#A79C98"), sc.rgb(PAINT["moss"]) / sc.rgb("#A39A92")
    for i in range(len(zs) - 1):
        z0, z1, back = zs[i], zs[i + 1], rng.uniform(-0.20, 0.16) - (0.0 if i else 0.10)
        b = min(0.07, 0.25 * (z0 - z1))
        for z, k in ((z0 - 0.01, -0.09), (z0 - b, 0.01), (z1 + b, 0.0)):
            z -= 0.12 * (i == 0 and k > 0)
            q = np.c_[e[:, :2], np.full(n, z)]
            o = 0.06 + back + k + 0.30 * (split - 0.55) + 0.42 * sc.fbm(q * (0.5, 0.5, 0.9) + s, 3, s + 2) + 0.10 * sc.fbm(q * 2.4, 2, s + 4) - 0.20 * -z * (0.4 + 0.12 * -z)
            if i == 0 and k:                                 # (tucked in under the lip of turf)
                o = np.minimum(o, -0.06 if k < 0 else 0.03)
            rows.append(np.c_[e[:, :2] + D * o[:, None], np.full(n, z) + 0.07 * sc.fbm(q * 1.2, 2, s + 6) * (i > 0)])
            g = sc.step(z + 0.55 * sc.noise3(q * 1.7, s + 7), -0.75, -0.02) * (0.9 if k > -0.05 else 0.4)
            t = (0.70 if k < -0.05 else 1.0) * (0.86 + 0.26 * sc.noise3(q * (0.8, 0.8, 2.6), s + 8))
            col = (rock * (1 - g[:, None]) + moss * g[:, None]) * t[:, None]
            C.append(col * (1 - 0.35 * split[:, None] ** 3) + 0 * dark)
    m, w = len(rows), n + 1                                  # (the beds run on over ledge and face: unrolled as one piece, a seam behind)
    rows, C = [np.concatenate([q, q[:1]]) for q in rows], [np.concatenate([q, q[:1]]) for q in C]
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([e, e[:1]])[:, :2], axis=0), axis=1))])
    along *= round(along[-1] / 2.4) / along[-1]
    down = np.concatenate([[0], np.cumsum([np.linalg.norm(b - a, axis=1).mean() for a, b in zip(rows, rows[1:])])]) / 2.4
    UV = np.concatenate([np.c_[along, np.full(w, -v)] for v in down])
    F = [[j * w + i + 1, j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1] for j in range(m - 1) for i in range(n)]
    st.add("rock", np.concatenate(rows), F, tone=np.concatenate(C), spread=0, bury=False, uv=UV)


def boulders(st):
    """Stones along the edges, a few in the grass; the larger ones stand in the way."""
    rng = random.Random(17)
    for c, bank, n in isles():
        R, k = polar(c, bank, n), 0
        while k < n:
            a = 2 * math.pi * k / n
            s = rng.choice((0.10, 0.14, 0.18, 0.26, 0.34))
            r = R[int(k)] - s * rng.uniform(0.1, 0.8)
            x, y = c[0] + r * math.cos(a), c[1] + r * math.sin(a)
            k += rng.uniform(1.6, 6.5) * (n / 150)
            if min(abs(x), abs(y)) < 1.9 or pond(x, y) > -0.6:
                continue
            V, F = sc.rock(rng, (s * rng.uniform(1.0, 1.6), s, s * rng.uniform(0.6, 0.95)), 2 if s > 0.2 else 1, 11, 0.05)
            g = sc.step(V[:, 2] / s + 0.6 * sc.fbm(V * 5, 2, 3), 0.35, 0.8)[:, None] * 0.8
            st.add("rock", V, F, at=(x, y, height(x, y) + s * 0.12), bury=False, yaw=rng.uniform(0, 6.28), tone=(np.ones((len(V), 3)) * (1 - g) + sc.rgb(PAINT["moss"]) / sc.rgb("#A39A92") * g) * rng.uniform(0.85, 1.05), soil=0.05)
    for x, y, s in ROCKS:
        z = height(x, y)
        bl.add_cyl(x, y, 0.80 * s, z - 0.3, z + 0.95 * s)
        V, F = sc.rock(rng, (s, s * 0.85, s * 1.05), 3, 13, 0.06, 0.03)
        g = sc.step(V[:, 2] / s + 0.5 * sc.fbm(V * 2.5, 2, 3), 0.40, 0.85)[:, None] * 0.75
        st.add("rock", V, F, at=(x, y, z + 0.25 * s), yaw=rng.uniform(0, 6.28), tone=np.ones((len(V), 3)) * (1 - g) + sc.rgb(PAINT["moss"]) / sc.rgb("#A39A92") * g, soil=0.15)


CHERRIES = ((19.6, 1.9, 7.6, 5.2, 0.62), (-6.9, 18.6, 4.4, 2.7, 0.26), (6.8, -18.4, 4.6, 2.9, 0.27), (-18.0, -6.6, 4.3, 2.6, 0.25), (17.0, -6.9, 3.9, 2.3, 0.22))
PINES = ((-21.2, 5.6, 4.0, 0.5), (-15.9, 6.6, 3.0, 2.4), (6.9, 18.9, 4.3, 1.2), (-6.6, -19.2, 3.8, 3.8), (20.4, 7.4, 3.4, 5.0))
ROCKS = ((-17.0, 3.7, 0.62), (-22.0, -1.4, 0.70), (22.1, -3.6, 0.75), (8.3, 20.3, 0.55), (-8.6, -20.4, 0.60), (-16.4, -3.4, 0.45))


def trees(st):
    rng = random.Random(23)
    for i, (x, y, h, spread, r0) in enumerate(CHERRIES):
        z = height(x, y)
        bl.add_cyl(x, y, r0 * 1.15, z - 0.2, z + h)
        cherry(st, rng, (x, y, z), h, spread, r0, 6 if i == 0 else 4, (0.5, -0.3) if i == 0 else (rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4)), 17 if i == 0 else 12)
    for x, y, h, yaw in PINES:
        z = height(x, y)
        bl.add_cyl(x, y, 0.30, z - 0.2, z + h)
        pine(st, rng, (x, y, z), h, yaw)
    # a rope round the old one
    x, y, h, _, r0 = CHERRIES[0]
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    z = height(x, y) + 1.25
    q = (1.25 + 0.25) / (0.36 * h + 0.25)
    c = (x + 0.5 * q ** 1.4 + 0.10 * r0 * 4 * math.sin(q * 5 + 1), y - 0.3 * q ** 1.4 + 0.08 * r0 * 4 * math.cos(q * 4))
    r = r0 * (1 - 0.30 * q) + 0.75 * r0 * math.exp(-q * 8) + 0.05
    for k in range(3):
        w = a * 9 + 2 * np.pi * k / 3
        P = np.c_[c[0] + (r + 0.045 * np.cos(w)) * np.cos(a), c[1] + (r + 0.045 * np.cos(w)) * np.sin(a), z + 0.045 * np.sin(w)]
        V, F = sc.tube(np.concatenate([P, P[:2]]), 0.052, 6, tip=False)
        st.add("straw", V, F, spread=0.03, shade=False)
    for k in range(6):
        b = 2 * np.pi * k / 6 + 0.3
        o = np.array((math.cos(b), math.sin(b), 0))
        shide(st, np.array((*c, z)) + o * (r + 0.07) - UP * 0.07, np.array((-o[1], o[0], 0)), 0.34)


def petals(st):
    """Fallen ones, thick under the trees, a few everywhere."""
    rng = random.Random(3)
    V, F, T = [], [], []

    def drop(x, y, z):
        a, s, n = rng.uniform(0, 6.28), rng.uniform(0.022, 0.036), len(V)
        c, q = math.cos(a) * s, math.sin(a) * s
        t = rng.uniform(-0.3, 0.3) * s
        V.extend([(x + c, y + q, z + t), (x - q * 0.7, y + c * 0.7, z), (x - c, y - q, z - t + 0.004), (x + q * 0.7, y - c * 0.7, z)])
        F.append([n, n + 1, n + 2, n + 3])
        T.extend([rng.uniform(0.86, 1.0)] * 4)
    for tx, ty, _, spread, _ in CHERRIES:
        for _ in range(int(70 * spread)):
            a, r = rng.uniform(0, 6.28), 1.15 * spread * math.sqrt(rng.random())
            x, y = tx + r * math.cos(a), ty + r * math.sin(a)
            if edge(x, y) > 0.1 and pond(x, y) < -0.1:
                drop(x, y, height(x, y) + 0.018)
    for _ in range(330):
        a, r = rng.uniform(0, 6.28), 10.5 * math.sqrt(rng.random())
        x, y = r * math.cos(a), r * math.sin(a)
        if edge(x, y) > 0.1:
            drop(x, y, 0.074 if r < 6.7 else 0.052 if r < 9.2 else 0.02)
    st.add("petal", V, F, tone=np.array(T), spread=0, shade=False)


# ----------------------------------------------------------------------------------------
# the court
# ----------------------------------------------------------------------------------------

def court(st):
    rng = random.Random(29)
    bl.add_cyl(0, 0, 6.75, -0.3, 0.06, walkable=True)
    V, F = sc.lathe([(6.77, -0.3), (6.77, 0.012)], 72)
    st.add("slate", *sc.cap(V, F, 72), tone=0.55, spread=0)
    rings = (1.62, 2.50, 3.30, 4.30, 5.30, 6.20, 6.73)
    for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
        n, off = max(8, int(2 * math.pi * r1 / (1.12 if i != 5 else 1.0))), rng.random()
        for k in range(n):
            a0, a1 = 2 * math.pi * (k + off) / n, 2 * math.pi * (k + 1 + off) / n
            paver(st, rng, "slate" if i in (2, 5) else "stone", r0, r1, a0, a1, 0.0, 0.060 + rng.uniform(-0.006, 0.005), 0.0 if i in (2, 5) else 0.12)
    crest(st)
    for r in (2.50, 3.30, 4.30, 6.20):
        st.add("brass", *sc.lathe([(r + 0.020, 0.040), (r + 0.014, 0.064), (r - 0.014, 0.064), (r - 0.020, 0.040)], 96), spread=0, shade=False)
    for k in range(16):                                      # whorls of cloud, gilt, in the dark ring
        a = 2 * math.pi * (k + 0.5) / 16
        out = np.array((math.cos(a), math.sin(a), 0))
        inlay(st, "brass", curl(1.00), out * 3.80 + UP * 0.061, a + math.pi / 2, 0.045, 0.007, k % 2 == 0)
        inlay(st, "brass", curl(0.52, 10, 1.0), out * 4.05 + UP * 0.061 + np.array((-out[1], out[0], 0)) * (0.52 if k % 2 == 0 else -0.52), a + math.pi / 2, 0.030, 0.007, k % 2 == 1)
    for i, (r0, r1, gone) in enumerate(((6.86, 7.95, 0.02), (7.95, 9.05, 0.22), (9.05, 9.90, 0.68))):                       # loose flags out in the grass
        n = int(2 * math.pi * r1 / 1.3)
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 + 0.5 * i) / n
            near = min(abs(r1 * math.cos(a)), abs(r1 * math.sin(a))) < 1.6
            if rng.random() < gone * (0.0 if near else 1.0) or math.hypot(abs(r1 * math.cos(a)) - VENT_AT * 0.7071, abs(r1 * math.sin(a)) - VENT_AT * 0.7071) < 1.7:
                continue
            paver(st, rng, "stone", r0, r1, 2 * math.pi * (k + 0.5 * i) / n, 2 * math.pi * (k + 1 + 0.5 * i) / n, -0.10, 0.040 - 0.006 * i + rng.uniform(-0.010, 0.008), 0.25, 0.05)
    for k in range(8):                                       # lanterns either side of every way in
        a = math.radians(22.5 + 45 * k)
        lantern(st, rng, 8.55 * math.cos(a), 8.55 * math.sin(a), 0.0, 1.12, a)
    for k in range(4):                                       # vents in the corners
        a = math.pi / 4 + k * math.pi / 2
        vent(st, VENT_AT * math.cos(a), VENT_AT * math.sin(a), 0.0)
        for s in (-1, 1):                                    # rails beside the bridges; between them the edge lies open
            b0 = k * math.pi / 2
            P = []
            for j in range(3):
                b = b0 + s * (0.158 + 0.115 * j)
                r = _reach(b)
                P.append((r * math.cos(b), r * math.sin(b), 0.0))
            railing(st, P)


def _reach(a):
    """How far out a railing on the round island can stand in direction a."""
    r = R_MAIN + 1
    while bank_main(r * math.cos(a), r * math.sin(a)) < 0.32:
        r -= 0.02
    return r


def paver(st, rng, mat, r0, r1, a0, a1, z0, z1, crack, soil=0.0):
    g = 0.012
    P = sc.sector(r0 + g, r1 - g, a0 + g / r1, a1 - g / r1, 2)
    pieces_ = [P]
    if rng.random() < crack:
        a = rng.uniform(0, math.pi)
        pieces_ = sc.split(P, P.mean(0), (math.cos(a), math.sin(a)), 0.004)
    tone = rng.uniform(0.86, 1.0)
    for Q in pieces_:
        t = (rng.uniform(-0.003, 0.003), rng.uniform(-0.003, 0.003))
        st.add(mat, *sc.prism(Q, z0, z1, 0.012, (Q - Q.mean(0)) @ np.array(t)), tone=tone * rng.uniform(0.97, 1.02), soil=soil)


def crest(st):
    """A cherry flower in rose and white marble, its outline gilt."""
    z = 0.060
    V, F = sc.lathe([(1.60, 0.0), (1.60, z - 0.010), (1.588, z)], 64)
    st.add("slate", *sc.cap(V, F, 64), tone=0.92, spread=0)
    ring = lambda r0, r1, h: st.add("brass", *sc.lathe([(r1, 0.0), (r1, h - 0.003), (r1 - 0.004, h), (r0 + 0.004, h), (r0, h - 0.003), (r0, 0.0)], 64), spread=0, shade=False)   # noqa: E731
    ring(1.50, 1.555, z + 0.005)
    ring(1.42, 1.440, z + 0.005)
    for k in range(5):
        a = math.pi / 2 + 2 * math.pi * k / 5
        t = np.linspace(-1, 1, 21)
        q = np.sqrt(np.maximum(0, 1 - np.abs(t) ** 2.4))
        out = 0.34 + 0.98 * q - 0.20 * np.maximum(0, 1 - np.abs(t) * 4.5)
        L = np.c_[np.r_[0.16, out], np.r_[0.0, -0.60 * t]]   # (clockwise in t: counter-clockwise outline)
        W = np.c_[L[:, 0] * math.cos(a) - L[:, 1] * math.sin(a), L[:, 0] * math.sin(a) + L[:, 1] * math.cos(a)]
        area = 0.5 * np.sum(W[:, 0] * np.roll(W[:, 1], -1) - W[:, 1] * np.roll(W[:, 0], -1))
        W = W if area > 0 else W[::-1]
        c = W.mean(0)
        st.add("brass", *sc.prism(W, z - 0.004, z + 0.005, 0.003), spread=0, shade=False)
        st.add("rose", *sc.prism(c + (W - c) * 0.935, z - 0.004, z + 0.008, 0.003), spread=0.03, shade=False)
        for s in (-0.20, 0.0, 0.20):                         # stamens
            d = np.array((math.cos(a + s), math.sin(a + s)))
            e = 0.78 - 1.2 * abs(s)
            inlay(st, "brass", [(0.22, 0.0), (0.5 * e + 0.1, 0.0), (e, 0.0)], UP * (z + 0.007), a + s, 0.018, 0.004)
            V, F = sc.lathe([(0.030, 0.0), (0.030, 0.008), (0.024, 0.011)], 10)
            st.add("brass", *sc.cap(V, F, 10), at=(d[0] * (e + 0.02), d[1] * (e + 0.02), z + 0.002), spread=0, shade=False)
    V, F = sc.lathe([(0.20, 0.0), (0.20, z + 0.010), (0.19, z + 0.014)], 24)
    st.add("brass", *sc.cap(V, F, 24), spread=0, shade=False)


def vent(st, x, y, z, stone=False):
    """Where the wind comes up: a slotted disc in a gilt ring, whorls round it, a glow in the slots."""
    VENTS.append([round(x, 3), round(z, 3), round(-y, 3), 0.95])
    at = np.array((x, y, z))
    V, F = sc.lathe([(1.16, -0.20), (1.16, 0.045), (1.145, 0.058)], 40)
    st.add("slate", *sc.cap(V, F, 40), at=at, tone=0.9, spread=0)
    lip = lambda r0, r1, h, mat: st.add(mat, *sc.lathe([(r1, 0.0), (r1, h - 0.006), (r1 - 0.008, h), (r0 + 0.008, h), (r0, h - 0.006), (r0, 0.03)], 40), at=at, spread=0, shade=False)          # noqa: E731
    lip(1.02, 1.10, 0.078, "brass")
    lip(0.24, 0.30, 0.074, "brass")
    for k in range(9):                                       # slots, swept like a fan
        a = 2 * math.pi * k / 9
        t = np.linspace(0, 1, 6)
        r, b = 0.36 + 0.58 * t, a + 0.75 * t
        L = np.c_[r * np.cos(b), r * np.sin(b)]
        w = 0.055 + 0.075 * t
        n = np.c_[-np.sin(b + 0.7), np.cos(b + 0.7)] * w[:, None]
        out = np.concatenate([L - n, (L + n)[::-1]])
        st.add("rune_wind", *sc.prism(out, 0.05, 0.063, 0.004), at=at, spread=0, shade=False)
    if not stone:
        for k in range(8):
            a = 2 * math.pi * k / 8 + 0.2
            inlay(st, "brass", curl(0.46, 8, 1.0), at + (1.32 * math.cos(a), 1.32 * math.sin(a), 0.036), a + math.pi / 2, 0.030, 0.006)
        V, F = sc.lathe([(1.58, -0.1), (1.58, 0.020), (1.565, 0.034)], 44)
        st.add("stone", *sc.cap(V, F, 44), at=at, spread=0, tone=0.95)


def wind_stones(st):
    """The stepping stones between the outer islands: a vent on a rock that hangs in the air."""
    rng = random.Random(61)
    q = STONES * math.sqrt(0.5)
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        at = np.array((sx * q, sy * q, 0.0))
        vent(st, at[0], at[1], 0.0, True)
        st.add("stone", *sc.lathe([(1.10, -0.42), (1.30, -0.30), (1.345, -0.16), (1.345, -0.045), (1.325, -0.020), (1.12, -0.020)], 40), at=at, spread=0)
        for k in range(10):
            a = 2 * math.pi * k / 10
            o = np.array((math.cos(a), math.sin(a), 0))
            R = np.stack([np.cross(UP, o), -o, UP], 1)       # (its face to the outside)
            st.add("brass", *sc.ribbon(curl(0.24, 6, 0.85), 0.020, 0.008), at=at + o * 1.343 - UP * 0.10, rot=R, spread=0, shade=False)
        V, F = sc.rock(rng, (1.12, 1.05, 1.5), 3, 15, 0.09, 0.05)
        V[:, 2] = np.where(V[:, 2] > 0, V[:, 2] * 0.12, V[:, 2] * (1.0 + 0.2 * (i % 2)))
        V[:, :2] /= np.maximum(1, np.linalg.norm(V[:, :2], axis=1, keepdims=True) / 1.12)          # (no corner beyond the slab)
        g = sc.step(V[:, 2] + 0.4 * sc.fbm(V * 3, 2, 5), -0.5, 0.0)[:, None] * 0.7
        st.add("rock", V, F, at=at - UP * 0.44, tone=np.ones((len(V), 3)) * (1 - g) + sc.rgb(PAINT["moss"]) / sc.rgb("#A39A92") * g, spread=0, bury=False)


def lantern(st, rng, x, y, z, s=1.0, yaw=0.0, solid=True):
    """A stone lantern: foot, stem with its rings, table, fire box, a roof that curls at the corners, a jewel."""
    if solid:
        bl.add_cyl(x, y, 0.30 * s, z - 0.2, z + 1.95 * s)
    at, tone = (x, y, z), rng.uniform(0.88, 1.0)
    hexa = lambda P, **kw: st.add("stone", *sc.cap(*sc.lathe(P, 6), 6), at=at, yaw=yaw, scale=s, tone=tone, spread=0.02, **kw)     # noqa: E731
    hexa([(0.36, -0.1), (0.36, 0.10), (0.33, 0.13), (0.28, 0.14)], soil=0.14)
    st.add("stone", *sc.lathe([(0.27, 0.14), (0.25, 0.20), (0.17, 0.25), (0.125, 0.28), (0.115, 0.50), (0.150, 0.53), (0.155, 0.57), (0.115, 0.60), (0.110, 0.86), (0.135, 0.90)], 14), at=at, scale=s, tone=tone, spread=0.02)
    hexa([(0.15, 0.88), (0.24, 0.95), (0.34, 1.00), (0.345, 1.07), (0.31, 1.09)])
    for k in range(6):                                       # the box: six posts, light between them
        a = yaw + math.pi / 3 * k
        st.add("stone", *sc.block(RNG, (0.032 * s, 0.032 * s, 0.155 * s), 0.006, 0, 0.0), at=(x + 0.215 * s * math.cos(a), y + 0.215 * s * math.sin(a), z + 1.235 * s), yaw=a, tone=tone, spread=0.02)
    st.add("lamp", *sc.lathe([(0.165, 1.08), (0.170, 1.39)], 6), at=at, yaw=yaw, scale=s, spread=0, shade=False)
    hexa([(0.26, 1.375), (0.265, 1.43), (0.20, 1.44)])
    prof = [(0.27, 1.405), (0.47, 1.425), (0.475, 1.465), (0.36, 1.535), (0.22, 1.625), (0.115, 1.73), (0.085, 1.75)]
    V, F = sc.lathe(prof, 12)
    r, a = np.hypot(V[:, 0], V[:, 1]), np.arctan2(V[:, 1], V[:, 0])
    c = np.abs(np.remainder(a + math.pi / 6, math.pi / 3) - math.pi / 6) / (math.pi / 6)     # 0 at a corner, 1 half way between
    V[:, :2] *= (1 - 0.134 * c)[:, None]
    V[:, 2] += 0.085 * (1 - c) * sc.step(r, 0.25, 0.47)
    st.add("stone", *sc.cap(V, F, 12), at=at, yaw=yaw, scale=s, tone=tone, spread=0.02)
    for k in range(6):                                       # the curls
        b = yaw + math.pi / 3 * k
        o = np.array((math.cos(b), math.sin(b), 0))
        P = [o * u + UP * w for u, w in ((0.42, 1.515), (0.475, 1.555), (0.500, 1.605), (0.475, 1.645), (0.440, 1.630))]
        st.add("stone", *sc.tube(np.array(P) * s + at, np.array([0.034, 0.032, 0.029, 0.025, 0.020]) * s, 5), tone=tone, spread=0.02)
    st.add("stone", *sc.lathe([(0.085, 1.74), (0.115, 1.77), (0.090, 1.80), (0.070, 1.81), (0.105, 1.86), (0.100, 1.92), (0.055, 1.985), (0.002, 2.03)], 12), at=at, scale=s, tone=tone, spread=0.02)


# ----------------------------------------------------------------------------------------
# bridges and gates
# ----------------------------------------------------------------------------------------

def bridges(st):
    """Four arched bridges of red timber."""
    t0, t1, w, rise = ARCH
    z = lambda t: rise * (1 - ((t - t0) / (t1 - t0) * 2 - 1) ** 2)                   # noqa: E731
    rng = random.Random(8)
    for k in range(4):
        a = k * math.pi / 2
        d, s = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
        ts = np.arange(t0 + 0.12, t1 - 0.05, 0.235)
        for i, t in enumerate(ts):                           # the boards
            slope = math.atan((z(t + 0.05) - z(t - 0.05)) / 0.1)
            R = np.stack([s, -d * math.cos(slope) - UP * math.sin(slope), UP * math.cos(slope) - d * math.sin(slope)], 1)
            if np.linalg.det(R) < 0:
                R[:, 0] *= -1
            V, F = sc.block(rng, (w + rng.uniform(-0.015, 0.02), 0.110, 0.035), 0.010, 0, 0.002)
            st.add("wood", V, F, at=d * t + UP * (z(t) - 0.035 + rng.uniform(-0.004, 0.004)), rot=R, tone=rng.uniform(0.82, 1.0))
        q = np.linspace(t0 - 0.05, t1 + 0.05, 15)
        for o in (-1, 1):
            P = np.array([d * t + s * o * (w - 0.10) + UP * (z(t) - 0.21) for t in q])
            st.add("red", *sweep(P, rect(0.17, 0.28, 0.012)), spread=0.02, bury=False)
            P = np.array([d * t + s * o * (w + 0.015) + UP * (z(t) - 0.035) for t in q])
            st.add("red", *sweep(P, rect(0.10, 0.12, 0.010)), spread=0.02, bury=False)
            P = [d * t + s * o * (w - 0.06) + UP * z(t) for t in np.linspace(t0 + 0.10, t1 - 0.10, 7)]
            railing(st, P, 0.80, post=0.115)
        for t in (13.0,):                                    # legs down into the cloud
            for o in (-1, 1):
                p = d * t + s * o * (w - 0.12)
                st.add("red", *sc.tube([p + s * o * 0.32 - UP * 3.4, p + UP * (z(t) - 0.30)], [0.135, 0.120], 10), spread=0.02, bury=False)
                st.add("iron", *sc.lathe([(0.150, -0.06), (0.150, 0.06)], 10), at=p + s * o * 0.09 - UP * 0.72, spread=0, bury=False)
            beam(st, "red", d * t - s * (w + 0.35) - UP * 0.62, d * t + s * (w + 0.35) - UP * 0.62, 0.10, 0.20, bury=False)
            beam(st, "red", d * t - s * (w - 0.05) + UP * (z(t) - 0.42), d * t + s * (w - 0.05) + UP * (z(t) - 0.42), 0.16, 0.18, bury=False)


def torii(st, x, y, h, w, yaw=0.0, great=False, tone=1.0):
    """A gate across a path that runs along y (before yaw): w between its posts, h to the top of the upper lintel's middle."""
    z = height(x, y)
    c, s = math.cos(yaw), math.sin(yaw)
    R = np.array(((c, -s, 0), (s, c, 0), (0, 0, 1)))
    at = np.array((x, y, z))
    r = 0.052 * h if great else 0.055 * h
    W = lambda P: np.asarray(P, dtype=float) @ R.T + at      # noqa: E731
    zn, zs = 0.735 * h, 0.915 * h
    for o in (-1, 1):
        foot, head = np.array((o * w / 2, 0, 0)), np.array((o * (w / 2 - 0.030 * h), 0, zs))
        p = W([foot])[0]
        bl.add_cyl(p[0], p[1], r * 1.15, z - 0.2, z + h)
        q = np.linspace(0, 1, 6)[:, None]
        st.add("red", *sc.tube(W(foot * (1 - q) + head * q), r * (1.0 - 0.14 * q[:, 0]), 18), spread=0.01, tone=tone)
        st.add("iron", *sc.lathe([(r * 1.07, -0.05), (r * 1.09, 0.02), (r * 1.09, 0.085 * h), (r * 1.02, 0.09 * h)], 18), at=W([foot])[0], spread=0)
        st.add("stone", *sc.lathe([(r * 1.75, -0.12), (r * 1.75, 0.03), (r * 1.50, 0.075), (r * 1.15, 0.085)], 20), at=W([foot])[0], spread=0.02, soil=0.05)
        for e in (0.70, 0.785):                              # gilt bands above and below the tie beam
            v = foot * (1 - e / 0.915) + head * e / 0.915
            st.add("brass", *sc.lathe([(r * 0.94, -0.012 * h * 0.6), (r * 0.97, -0.006 * h), (r * 0.97, 0.006 * h), (r * 0.94, 0.012 * h * 0.6)], 18), at=W([v])[0], spread=0)
        for v in (-1, 1):                                    # wedges
            beam(st, "iron", W([(o * (w / 2 - 0.022 * h) + v * r * 0.95, -0.10 * h * 0.35, zn + 0.034 * h)])[0], W([(o * (w / 2 - 0.022 * h) + v * r * 0.95, 0.10 * h * 0.35, zn + 0.034 * h)])[0], r * 0.7, 0.020 * h, spread=0)
    beam(st, "red", W([(-w / 2 - 0.115 * h, 0, zn)])[0], W([(w / 2 + 0.115 * h, 0, zn)])[0], 0.052 * h, 0.066 * h, tone=tone)
    for o in (-1, 1):
        e = W([(o * (w / 2 + 0.115 * h), 0, zn)])[0]
        beam(st, "brass", e - R[:, 0] * o * 0.012 * h, e + R[:, 0] * o * 0.004, 0.056 * h, 0.070 * h, spread=0)
    X = np.linspace(-1, 1, 17)
    L = w / 2 + 0.215 * h
    lift = lambda u: 0.055 * h * np.abs(u) ** 2.4                                      # noqa: E731
    line = lambda k, z0, l: W(np.c_[X * l * k, 0 * X, z0 + lift(X * k)])              # noqa: E731
    a = 0.030 * h
    st.add("red", *sweep(line(0.93, zs + a, L), rect(0.074 * h, 0.060 * h, 0.006)), spread=0.01, tone=tone)
    st.add("red", *sweep(line(1.0, zs + a + 0.055 * h, L), [(0.044 * h, -0.026 * h), (0.058 * h, 0.020 * h), (0.0, 0.032 * h), (-0.058 * h, 0.020 * h), (-0.044 * h, -0.026 * h)]), spread=0.01, tone=tone)
    st.add("roof", *sweep(line(1.012, zs + a + 0.088 * h, L), [(0.066 * h, -0.012 * h), (0.066 * h, 0.000), (0.0, 0.022 * h), (-0.066 * h, 0.000), (-0.066 * h, -0.012 * h)]), spread=0)
    for o in (-1, 1):                                        # gilt ends
        P = line(1.0, zs + a + 0.055 * h, L * 1.004)
        i, j = (0, 1) if o < 0 else (-1, -2)
        v = (P[i] - P[j]) / np.linalg.norm(P[i] - P[j])
        st.add("brass", *sweep([P[i] - v * 0.030 * h, P[i] + v * 0.006 * h] if o > 0 else [P[i] + v * 0.006 * h, P[i] - v * 0.030 * h], [(0.047 * h, -0.028 * h), (0.061 * h, 0.021 * h), (0.0, 0.034 * h), (-0.061 * h, 0.021 * h), (-0.047 * h, -0.028 * h)]), spread=0)
    beam(st, "red", W([(0, 0, zn + 0.02 * h)])[0], W([(0, 0, zs + 0.01 * h)])[0], 0.062 * h, 0.050 * h, up=R[:, 1], tone=tone)
    if not great:
        return
    for f in (-1, 1):                                        # a tablet on both sides, a whorl on it instead of a name
        o = np.array((0, f * 0.052 * h, 0.825 * h))
        U = R @ np.array(((-f, 0, 0), (0, -f, 0), (0, 0, 1)), dtype=float).T
        st.add("iron", *sc.block(RNG, (0.27, 0.035, 0.36), 0.010, 0, 0.0), at=W([o])[0], rot=U, spread=0)
        for e in (((-0.28, -0.37), (0.28, -0.37)), ((-0.28, 0.37), (0.28, 0.37)), ((-0.28, -0.37), (-0.28, 0.37)), ((0.28, -0.37), (0.28, 0.37))):
            p, q = (W([o])[0] + U @ np.array((u, 0, v)) for u, v in e)
            beam(st, "brass", p, q, 0.10, 0.055, up=U[:, 1], spread=0)
        for v, k in ((0.15, 1), (-0.13, -1)):
            st.add("brass", *sc.ribbon(curl(0.44, 13, 1.25) * (k, 1), 0.040, 0.014), at=W([o])[0] + U @ np.array((-0.05 * k, -0.034, v)), rot=U, spread=0, shade=False)
    rope(st, W([(-w / 2 + r + 0.02, -0.02, zn - 0.080 * h)])[0], W([(w / 2 - r - 0.02, -0.02, zn - 0.080 * h)])[0], 0.22, 0.05, 0.13, 4, 12)


def north(st):
    torii(st, 0.0, 16.2, 6.4, 4.7, great=True)
    shrine(st)
    rng = random.Random(6)
    for o in (-1, 1):
        lantern(st, rng, o * 5.4, 17.3, height(o * 5.4, 17.3), 1.25, 0.3)
        lantern(st, rng, o * 5.6, 20.6, height(o * 5.6, 20.6), 1.25, 0.3)
        guardian(st, o * 3.3, 17.6, o)


def guardian(st, x, y, side):
    """A lion-dog on its block, turned a little to the path."""
    import sdf
    z = height(x, y)
    bl.add_box(x, y, 0.42, 0.60, 0, z - 0.2, z + 1.8)
    for h, w, l, b in ((0.10, 0.52, 0.70, 0.12), (0.44, 0.40, 0.58, 0.24), (0.72, 0.46, 0.64, 0.05)):
        st.add("stone", *sc.block(random.Random(4), (w, l, b), 0.025, 0), at=(x, y, z + h), soil=0.1)
    up = z + 0.77
    if "f" not in guardian.__dict__:
        S, C = sdf.ball, sdf.cone
        body = sdf.blend(0.10, sdf.egg((0, 0.20, 0.24), (0.20, 0.27, 0.23)), C((0, 0.10, 0.34), (0, -0.14, 0.62), 0.20, 0.17), S((0, -0.17, 0.62), 0.17))
        half = [C((0.12, -0.24, 0.52), (0.13, -0.30, 0.05), 0.075, 0.055), sdf.egg((0.13, -0.35, 0.045), (0.075, 0.10, 0.045)),
                sdf.egg((0.20, 0.18, 0.16), (0.10, 0.20, 0.16)), C((0.21, 0.05, 0.05), (0.21, -0.10, 0.04), 0.06, 0.05), sdf.egg((0.21, -0.14, 0.045), (0.07, 0.09, 0.045))]
        legs = lambda P: np.min([sdf.mirrored(f)(P) for f in half], axis=0)            # noqa: E731
        head = sdf.blend(0.05, S((0, -0.24, 0.92), 0.20), sdf.egg((0, -0.42, 0.86), (0.13, 0.13, 0.10)), sdf.egg((0, -0.34, 0.99), (0.17, 0.10, 0.05)))
        jaw = sdf.egg((0, -0.38, 0.755), (0.10, 0.12, 0.040))
        ears = sdf.mirrored(sdf.egg((0.17, -0.18, 1.06), (0.05, 0.08, 0.10), (0.3, 0, 0.5)))
        nose, eyes = sdf.egg((0, -0.545, 0.905), (0.055, 0.035, 0.035)), sdf.mirrored(S((0.085, -0.405, 0.965), 0.036))
        mane = []
        rng = random.Random(2)
        for i, (r, zz, m) in enumerate(((0.24, 0.98, 9), (0.27, 0.84, 11), (0.26, 0.70, 11), (0.22, 0.57, 8))):          # curls down the neck
            for k in range(m):
                a = math.pi * (0.02 + 0.96 * (k + 0.5 * (i % 2)) / m) if i < 3 else math.pi * (0.1 + 0.8 * k / m)
                mane.append(S((r * 1.02 * math.cos(a), -0.16 + r * 0.95 * math.sin(a), zz + rng.uniform(-0.01, 0.01)), 0.070))
        mane += [S((0.10 * o, -0.20 + 0.10 * i, 1.10 - 0.015 * i), 0.068) for o in (-1, 0, 1) for i in range(3)]
        tail = [C((0, 0.42, 0.18), (0, 0.50, 0.40), 0.06, 0.09)] + [S((0.10 * math.cos(b), 0.48 + 0.03 * math.sin(b * 2), 0.52 + 0.12 * math.sin(b)), 0.075) for b in np.linspace(0, 2 * np.pi, 7, endpoint=False)] + [S((0, 0.49, 0.68), 0.07)]
        solid = lambda P: np.minimum(sdf.smin(sdf.smin(body(P), legs(P), 0.05), np.minimum(head(P), jaw(P)), 0.03), np.min([sdf.blend(0.02, *mane)(P), sdf.blend(0.03, *tail)(P), ears(P), nose(P), eyes(P)], axis=0))   # noqa: E731
        guardian.f = shape(sdf, solid, (-0.45, -0.72, -0.02), (0.45, 0.75, 1.32), 0.022, 2900)
    V, F = guardian.f
    st.add("stone", V, F if side > 0 else F, at=(x, y, up), yaw=-side * 0.22, tone=0.93, spread=0.01)


def shape(sdf, f, lo, hi, h, tris):
    """An implicit body as V, F."""
    o = sdf.mesh("tmp", f, lo, hi, h, bpy.data.materials.get("tmp") or bpy.data.materials.new("tmp"), tris=tris, rounds=2)
    V, F = np.array([v.co for v in o.data.vertices]), [list(p.vertices) for p in o.data.polygons]
    bpy.data.objects.remove(o)
    seen, G = set(), []                                      # (thinning can leave a face twice over: the exporter chokes on that)
    for q in F:
        if len(set(q)) == len(q) and frozenset(q) not in seen:
            seen.add(frozenset(q))
            G.append(q)
    return V, G


# ----------------------------------------------------------------------------------------
# the shrine
# ----------------------------------------------------------------------------------------

HALL = 21.3                                                  # y under the ridge


def shrine(st):
    rng = random.Random(14)
    x1, y0, y1, top = 4.45, 18.75, 23.05, 0.32
    bl.add_box(0, (y0 + y1) / 2, x1, (y1 - y0) / 2, 0, -0.3, top, walkable=True)
    st.add("slate", *sc.block(rng, (x1 - 0.06, (y1 - y0) / 2 - 0.06, 0.20), 0.01, 0, 0.0), at=(0, (y0 + y1) / 2, top - 0.225), tone=0.6)
    for sgn, along, across, L in ((1, 0, (y1 - y0) / 2, x1), (1, 1, x1, (y1 - y0) / 2)):       # kerb of long stones, paving inside
        for o in (-1, 1):
            n = int(2 * L / 1.1)
            for k in range(n):
                u = -L + 2 * L * (k + 0.5) / n
                p = (u, (y0 + y1) / 2 + o * (across - 0.16)) if along == 0 else (o * (across - 0.16), (y0 + y1) / 2 + u)
                half = (L / n - 0.006, 0.16, 0.20) if along == 0 else (0.16, L / n - 0.006, 0.20)
                st.add("stone", *sc.block(rng, half, 0.018, 0), at=(*p, top - 0.20), tone=rng.uniform(0.88, 1.0), soil=0.08)
    for i in range(11):
        for j in range(5):
            st.add("stone", *sc.block(rng, (0.366, 0.366, 0.05), 0.012, 0), at=(-3.75 + 0.75 * i, y0 + 0.70 + 0.735 * j, top - 0.055 + rng.uniform(-0.004, 0.004)), tone=rng.uniform(0.80, 0.96))
    st.add("stone", *sc.block(rng, (1.7, 0.20, 0.09), 0.02, 0), at=(0, y0 - 0.20, 0.07), tone=0.95, soil=0.05)       # step
    bl.add_box(0, y0 - 0.20, 1.7, 0.20, 0, -0.2, 0.16, walkable=True)

    fl, fx, f0, f1 = 0.66, 3.50, 19.85, 22.75                # the floor
    bl.add_box(0, (f0 + f1) / 2, fx, (f1 - f0) / 2, 0, top, fl, walkable=True)
    bl.add_box(0, HALL, 2.72, 0.92, 0, fl, 5.0)
    for i in range(29):
        st.add("wood", *sc.block(rng, (0.119, (f1 - f0) / 2, 0.035), 0.008, 0, 0.001), at=(-fx + 0.122 + 0.2413 * i, (f0 + f1) / 2, fl - 0.035), tone=rng.uniform(0.86, 1.0))
    for a, b in (((-fx, f0), (fx, f0)), ((-fx, f1), (fx, f1)), ((-fx, f0), (-fx, f1)), ((fx, f0), (fx, f1))):
        beam(st, "red", (*a, fl - 0.13), (*b, fl - 0.13), 0.12, 0.13)
    for x in np.linspace(-fx + 0.1, fx - 0.1, 7):
        for y in (f0 + 0.05, f1 - 0.05):
            beam(st, "red", (x, y, top - 0.02), (x, y, fl - 0.10), 0.12, 0.12, up=np.array((0.0, 1.0, 0.0)))
    st.add("wood", *sc.block(rng, (1.15, 0.17, 0.085), 0.012, 0), at=(0, f0 - 0.17, top + 0.085), tone=0.9)           # a tread before it
    bl.add_box(0, f0 - 0.17, 1.15, 0.17, 0, top, top + 0.17, walkable=True)
    for o in (-1, 1):
        railing(st, [(o * 1.25, f0 + 0.08, fl), (o * 2.35, f0 + 0.08, fl), (o * (fx - 0.08), f0 + 0.08, fl), (o * (fx - 0.08), (f0 + f1) / 2, fl), (o * (fx - 0.08), f1 - 0.08, fl)], 0.62, ends=(True, True))

    bx, b0, b1, wt = 2.60, 20.42, 22.18, 3.02                # the body
    X = (-bx, -0.92, 0.92, bx)
    st.add("plaster", *sc.block(rng, (bx - 0.03, (b1 - b0) / 2 - 0.03, (wt - fl) / 2), 0.004, 0, 0.0), at=(0, (b0 + b1) / 2, (wt + fl) / 2), spread=0)
    for x in X:
        for y in (b0, b1):
            st.add("red", *sc.lathe([(0.135, fl), (0.135, wt + 0.2)], 16), at=(x, y, 0), spread=0.01)
            for zz, k in ((fl + 0.05, 0.05), (2.52, 0.035)):
                st.add("brass", *sc.lathe([(0.137, zz - k), (0.150, zz - k + 0.01), (0.150, zz + k - 0.01), (0.137, zz + k)], 16), at=(x, y, 0), spread=0)
    for y in (b0 - 0.02, b1 + 0.02):                         # rails round the body
        for zz, h in ((fl + 0.09, 0.16), (1.20, 0.12), (2.52, 0.16), (wt + 0.05, 0.20)):
            beam(st, "red", (-bx - 0.25, y, zz), (bx + 0.25, y, zz), 0.13, h)
    for x in (-bx, bx):
        for zz, h in ((fl + 0.09, 0.16), (1.20, 0.12), (2.52, 0.16), (wt + 0.05, 0.20)):
            beam(st, "red", (x, b0 - 0.25, zz), (x, b1 + 0.25, zz), 0.13, h)
    for o in (-1, 1):                                        # latticed windows either side, green bars; and at the ends
        c = o * 1.76
        for i in range(11):
            beam(st, "green", (c - 0.60 + 0.12 * i, b0 - 0.035, 1.26), (c - 0.60 + 0.12 * i, b0 - 0.035, 2.44), 0.050, 0.050, up=np.array((0.0, 1.0, 0.0)))
        for i in range(11):
            beam(st, "green", (o * (bx + 0.035), 20.72 + 0.116 * i, 1.26), (o * (bx + 0.035), 20.72 + 0.116 * i, 2.44), 0.050, 0.050, up=np.array((1.0, 0.0, 0.0)))
        d = o * 0.425                                        # doors: panels below, lattice above, gilt fittings
        st.add("red", *sc.block(rng, (0.415, 0.035, 0.86), 0.006, 0, 0.0), at=(d, b0 - 0.04, 1.60), tone=0.55, spread=0)
        for zz, h in ((0.80, 0.09), (1.36, 0.07), (2.41, 0.09)):
            beam(st, "red", (d - 0.415, b0 - 0.082, zz), (d + 0.415, b0 - 0.082, zz), 0.04, h)
        for u in (-0.385, 0.385):
            beam(st, "red", (d + u, b0 - 0.082, 0.76), (d + u, b0 - 0.082, 2.45), 0.04, 0.065, up=np.array((0.0, 1.0, 0.0)))
        for i in range(1, 6):
            beam(st, "red", (d - 0.385 + 0.1283 * i, b0 - 0.078, 1.38), (d - 0.385 + 0.1283 * i, b0 - 0.078, 2.38), 0.018, 0.018, up=np.array((0.0, 1.0, 0.0)), bevel=0)
        for i in range(1, 8):
            beam(st, "red", (d - 0.385, b0 - 0.080, 1.38 + 0.125 * i), (d + 0.385, b0 - 0.080, 1.38 + 0.125 * i), 0.018, 0.018, bevel=0)
        st.add("brass", *sc.ribbon(curl(0.42, 11, 1.1) * (o, 1), 0.030, 0.010), at=(d - 0.02 * o, b0 - 0.076, 1.07), spread=0, shade=False)
        V, F = sc.lathe([(0.050, 0.0), (0.050, 0.014), (0.032, 0.026)], 14)
        st.add("brass", *sc.cap(V, F, 14), at=(o * 0.075, b0 - 0.10, 1.36), rot=np.array(Matrix.Rotation(math.pi / 2, 3, "X")), spread=0)
    roof(st, wt)
    porch(st, fl, top)


def roof(st, wt):
    """A gabled roof, long over the front, its slopes hollow: tiles in rolls, a heavy ridge with logs across it, crossed finials."""
    half, zr = 4.05, 5.45
    sides = ((-1, 3.35, 3.10), (1, 2.05, 3.42))              # (front/back, how far it reaches, height of its eave)
    n = 13
    t = np.linspace(0, 1, n)

    def line(sgn, reach, ze, lift=0.0):
        return np.c_[HALL + sgn * reach * t, ze + (zr - ze) * (1 - t) ** 1.62 + lift]
    sag = lambda x, k: 0.20 * (np.abs(x) / half) ** 3 * k                              # noqa: E731
    for sgn, reach, ze in sides:
        L, X = line(sgn, reach, ze), np.linspace(-half, half, 13)
        V = np.array([(x, y, z + sag(x, tt)) for (y, z), tt in zip(L, t) for x in X])
        m = len(X)
        F = [[j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i] for j in range(n - 1) for i in range(m - 1)]
        up = [q[::-1] for q in F] if sgn < 0 else F
        up = up if _up(V, up[0]) else [q[::-1] for q in up]
        st.add("roof", V, up, spread=0, tone=0.80)
        st.add("plaster", V - UP * 0.17, [q[::-1] for q in up], spread=0, tone=0.95)
        for x in (-half, half):                              # the edge of its thickness, at the gable
            Q = np.array([(x, y, z + sag(x, tt)) for (y, z), tt in zip(L, t)])
            e = np.concatenate([Q, Q - UP * 0.17])
            st.add("red", e, [[i, i + 1, n + i + 1, n + i] if (x > 0) == (sgn < 0) else [i + 1, i, n + i, n + i + 1] for i in range(n - 1)], spread=0)
        rolls = 31
        for k in range(rolls):                               # rolls of tile, a gilt disc on the end of each
            x = -half + 0.10 + (2 * half - 0.20) * k / (rolls - 1)
            P = np.array([(x, y, z + sag(x, tt) + 0.012) for (y, z), tt in zip(L, t)])
            prof = [(0.066, 0.0), (0.046, 0.048), (0.0, 0.066), (-0.046, 0.048), (-0.066, 0.0)]
            V, F = sweep(P, prof, caps=False)
            st.add("roof", V, [q for i, q in enumerate(F) if i % 5 != 4], spread=0.05)
            e = P[-1] - P[-2]
            V, F = sc.lathe([(0.070, 0.0), (0.070, 0.030), (0.050, 0.040)], 10)
            st.add("brass" if k % 2 == 0 else "roof", *sc.cap(V, F, 10), at=P[-1] + UP * 0.018, rot=np.array(Vector(e).to_track_quat("Z", "Y").to_matrix()), spread=0)
        P = np.array([(x, L[-1, 0], L[-1, 1] - 0.10 + sag(x, 1.0)) for x in X])        # eave board
        st.add("red", *sweep(P, rect(0.07, 0.16, 0.006)), spread=0.01)
        rafters = 25
        for k in range(rafters):
            x = -half + 0.22 + (2 * half - 0.44) * k / (rafters - 1)
            i0 = 5 if sgn < 0 else 6
            Q = np.array([(x, y, z + sag(x, tt) - 0.215) for (y, z), tt in zip(L, t)])[i0:]
            Q[-1] += (0, sgn * 0.06, -0.005)
            st.add("red", *sweep(Q[::2] if len(Q) % 2 else np.r_[Q[:1], Q[1::2]], rect(0.075, 0.090)), spread=0.02)
            st.add("brass", *sc.block(RNG, (0.041, 0.006, 0.049), 0.002, 0, 0.0), at=Q[-1] + (0, sgn * 0.004, 0), spread=0)
        for x in (-half + 0.06, half - 0.06):                # barge boards
            P = np.array([(x, y, z + sag(x, tt) - 0.20) for (y, z), tt in zip(L, t)])
            P[-1] += (0, sgn * 0.10, 0)
            st.add("red", *sweep(P, rect(0.09, 0.27, 0.010), size=np.linspace(1.12, 0.92, n)), spread=0.01)
            o = 1 if x > 0 else -1
            for i in (3, n - 1):
                a, b = P[i] * 0.62 + P[i - 1] * 0.38, P[i]
                beam(st, "brass", a + (o * 0.022, 0, 0), b + (o * 0.022, 0, 0), 0.062, 0.275, spread=0)
    for o in (-1, 1):                                        # gable ends: plaster, a post and tie beams, a pendant
        x = o * 2.62
        tri = np.array([(x, HALL - 1.55, wt + 0.10), (x, HALL + 1.50, wt + 0.10), (x, HALL + 0.55, 4.62), (x, HALL, 5.22), (x, HALL - 0.62, 4.62)])
        st.add("plaster", tri, [list(range(5)) if o > 0 else list(range(5))[::-1]], spread=0)
        beam(st, "red", (x + o * 0.04, HALL, wt), (x + o * 0.04, HALL, 5.2), 0.16, 0.12, up=np.array((1.0, 0.0, 0.0)))
        beam(st, "red", (x + o * 0.04, HALL - 1.05, 3.95), (x + o * 0.04, HALL + 0.98, 3.95), 0.12, 0.18)
        x = o * (half - 0.0)
        out = [(-0.02, 0.16), (0.16, 0.10), (0.24, -0.06), (0.15, -0.16), (0.19, -0.30), (0.06, -0.36), (0.0, -0.52)]
        P = np.array([(u, v) for u, v in out] + [(-u, v) for u, v in out[-2:0:-1]] + [(0.02, 0.16)][:0])
        P = P[::-1] if 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1)) < 0 else P
        V, F = sc.prism(P, -0.02, 0.03, 0.012)
        R = np.stack([np.array((0.0, o, 0.0)), UP, np.array((o, 0.0, 0.0))], 1)
        st.add("brass", V, F, at=(x, HALL, zr - 0.42 + 0.20), rot=R, spread=0)
    zt = zr + 0.02                                           # the ridge
    X = np.linspace(-half - 0.12, half + 0.12, 13)
    for w, h, z, mat in ((0.46, 0.16, 0.08, "roof"), (0.34, 0.16, 0.23, "roof"), (0.42, 0.07, 0.345, "red")):
        st.add(mat, *sweep([(x, HALL, zt + z + sag(x, 0.55)) for x in X], rect(w, h, 0.012)), spread=0)
    for k in range(5):
        x = (-2 + k) * 1.32
        z = zt + 0.52 + sag(x, 0.55)
        P = [(x, HALL + u, z) for u in (-0.62, -0.58, -0.2, 0.2, 0.58, 0.62)]
        st.add("red", *sc.tube(P, [0.10, 0.125, 0.150, 0.150, 0.125, 0.10], 12), spread=0.01)
        for o in (-1, 1):
            V, F = sc.lathe([(0.134, -0.10), (0.137, 0.03), (0.110, 0.055)], 14)
            st.add("brass", *sc.cap(V, F, 14), at=(x, HALL + o * 0.56, z), rot=np.array(Matrix.Rotation(-o * math.pi / 2, 3, "X")), spread=0)
    for o in (-1, 1):                                        # crossed finials
        x = o * (half + 0.02)
        for v in (-1, 1):
            a, b = np.array((x + v * 0.035, HALL - v * 0.62, zt + 0.05)), np.array((x + v * 0.035, HALL + v * 0.86, zt + 1.62))
            beam(st, "red", a, b, 0.07, 0.24, up=np.cross(b - a, (1.0, 0, 0)))
            d = (b - a) / np.linalg.norm(b - a)
            beam(st, "brass", b - d * 0.20, b + d * 0.012, 0.080, 0.25, up=np.cross(b - a, (1.0, 0, 0)), spread=0)


def _up(V, q):
    return np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]])[2] > 0


def porch(st, fl, top):
    """Two posts under the long eave, the rope between them, bell, offertory box, lamps."""
    y = 19.05
    for o in (-1, 1):
        bl.add_cyl(o * 1.55, y, 0.13, top, 3.4)
        st.add("stone", *sc.block(RNG, (0.22, 0.22, 0.06), 0.02, 0), at=(o * 1.55, y, top + 0.05))
        st.add("red", *sc.block(RNG, (0.105, 0.105, 1.26), 0.018, 0, 0.0), at=(o * 1.55, y, top + 0.10 + 1.26), spread=0.01)
        st.add("brass", *sc.block(RNG, (0.114, 0.114, 0.07), 0.008, 0, 0.0), at=(o * 1.55, y, top + 0.20), spread=0)
        for k, (w, zz) in enumerate(((0.16, 2.92), (0.26, 3.04))):                     # brackets
            st.add("red", *sc.block(RNG, (w, 0.10, 0.06), 0.015, 0, 0.0), at=(o * 1.55, y, zz), spread=0.01)
        beam(st, "red", (o * 1.55, y, 2.76), (o * 1.55, 20.42, 2.90), 0.13, 0.18)
        hanging(st, o * 2.25, y + 0.05, 2.55)
    beam(st, "red", (-1.95, y, 2.72), (1.95, y, 2.72), 0.15, 0.22)
    beam(st, "red", (-2.6, y, 3.15), (2.6, y, 3.15), 0.15, 0.15)
    for o in (-1, 1):
        beam(st, "brass", (o * 1.95 - o * 0.10, y, 2.72), (o * 1.95 + o * 0.006, y, 2.72), 0.16, 0.23, spread=0)
    for o in (-1.0, 1.0):                                    # carved whorls between the beams
        st.add("brass", *sc.ribbon(curl(0.50, 13, 1.2) * (o, 1), 0.045, 0.02), at=(o * 0.62, y - 0.02, 2.93), spread=0, shade=False)
    rope(st, (-1.44, y - 0.10, 2.62), (1.44, y - 0.10, 2.62), 0.20, 0.04, 0.115, 4, 9)
    V, F = sc.lathe([(0.02, 0.17), (0.10, 0.14), (0.135, 0.04), (0.140, 0.0), (0.135, -0.05), (0.10, -0.12), (0.03, -0.15)], 16)       # bell
    st.add("brass", V, F, at=(0, y + 0.42, 2.38), spread=0)
    for k in range(3):
        q = np.linspace(0, 1, 26)
        w = 2 * np.pi * (q * 7 + k / 3)
        P = np.c_[0.022 * np.cos(w), y + 0.42 + 0.022 * np.sin(w), 2.26 - 1.10 * q]
        st.add(("cloth", "paper", "cloth")[k], *sc.tube(P, 0.024, 5), spread=0, shade=False)
    st.add("cloth", *sc.lathe([(0.03, 0.0), (0.05, -0.05), (0.075, -0.30), (0.02, -0.29)], 9), at=(0, y + 0.42, 1.18), spread=0)
    bx, by, bz = 0.0, 20.12, fl                              # the box, slatted on top
    bl.add_box(bx, by, 0.60, 0.24, 0, fl - 0.1, fl + 0.52)
    st.add("wood", *sc.block(RNG, (0.58, 0.22, 0.22), 0.012, 0, 0.0), at=(bx, by, bz + 0.24), tone=0.72)
    for o in (-1, 1):
        beam(st, "wood", (bx - 0.62, by + o * 0.22, bz + 0.48), (bx + 0.62, by + o * 0.22, bz + 0.48), 0.05, 0.07, tone=0.85)
        beam(st, "wood", (bx + o * 0.60, by - 0.24, bz + 0.48), (bx + o * 0.60, by + 0.24, bz + 0.48), 0.05, 0.07, tone=0.85)
        beam(st, "wood", (bx + o * 0.52, by - 0.24, bz + 0.03), (bx + o * 0.52, by + 0.24, bz + 0.03), 0.09, 0.07, tone=0.7)
    for i in range(9):
        beam(st, "wood", (bx - 0.52 + 0.13 * i, by - 0.20, bz + 0.475), (bx - 0.52 + 0.13 * i, by + 0.20, bz + 0.475), 0.035, 0.035, tone=0.9)
    st.add("brass", *sc.ribbon(curl(0.40, 11, 1.1), 0.032, 0.010), at=(bx - 0.03, by - 0.222, bz + 0.25), spread=0, shade=False)


def hanging(st, x, y, z):
    """A bronze lamp on a chain."""
    at = (x, y, z)
    st.add("brass", *sc.tube([(x, y, z + 0.18), (x, y, z + 0.62)], 0.010, 5), spread=0)
    st.add("brass", *sc.cap(*sc.lathe([(0.10, -0.19), (0.12, -0.17), (0.12, -0.15), (0.095, -0.14)], 6), 6), at=at, spread=0)
    st.add("lamp", *sc.lathe([(0.082, -0.15), (0.082, 0.06)], 6), at=at, spread=0, shade=False)
    for k in range(6):
        a = math.pi / 3 * k
        st.add("brass", *sc.block(RNG, (0.010, 0.010, 0.11), 0.002, 0, 0.0), at=(x + 0.092 * math.cos(a), y + 0.092 * math.sin(a), z - 0.045), yaw=a, spread=0)
    st.add("brass", *sc.lathe([(0.10, 0.055), (0.185, 0.065), (0.180, 0.085), (0.10, 0.13), (0.04, 0.17), (0.035, 0.20), (0.002, 0.23)], 6), at=at, spread=0)


# ----------------------------------------------------------------------------------------
# east, south, west
# ----------------------------------------------------------------------------------------

def east(st):
    """Under the old tree: a bench with a red cloth, a paper parasol, tea."""
    rng = random.Random(19)
    x, y = 17.2, -2.9
    z = height(x, y)
    bl.add_box(x, y, 0.95, 0.42, 0.35, z - 0.2, z + 0.46, walkable=False)
    R = np.array(Matrix.Rotation(0.35, 3, "Z"))
    W = lambda u, v, w: np.array((x, y, z)) + R @ np.array((u, v, w), dtype=float)     # noqa: E731
    st.add("cloth", *sc.block(rng, (0.93, 0.40, 0.030), 0.012, 0, 0.004), at=W(0, 0, 0.445), yaw=0.35, spread=0)
    st.add("wood", *sc.block(rng, (0.90, 0.38, 0.03), 0.010, 0), at=W(0, 0, 0.385), yaw=0.35)
    for o in (-1, 1):                                        # cloth falling over the front
        V, F, UV = sc.cloth(1.84, 0.24, 16, 4, 5.0, 0.012, 3, 0.0)
        st.add("cloth", V, F, at=W(0, o * 0.405, 0.46), yaw=0.35, spread=0, tone=0.92)
        for u in (-0.78, 0.78):
            beam(st, "wood", W(u, o * 0.30, 0.0), W(u, o * 0.30, 0.37), 0.07, 0.07, up=R[:, 1])
    p = W(-0.25, 0.75, 0)
    bl.add_cyl(p[0], p[1], 0.08, z - 0.2, z + 2.4)
    top = np.array((0.10, -0.42, 2.72))
    pole = np.array([p + top * t for t in np.linspace(0, 1, 5)])
    st.add("wood", *sc.tube(pole, [0.034, 0.032, 0.030, 0.028, 0.026], 8), tone=0.8)
    st.add("stone", *sc.block(rng, (0.20, 0.20, 0.09), 0.03, 0), at=p + UP * 0.05)
    ax = top / np.linalg.norm(top)
    T = np.array(Vector(ax).to_track_quat("Z", "Y").to_matrix())
    n = 24
    V, F = sc.lathe([(0.045, 0.02), (0.40, -0.10), (0.80, -0.245), (1.20, -0.42), (1.50, -0.58)], n)
    a = np.arange(len(V)) % n
    V[:, 2] -= 0.030 * (np.hypot(V[:, 0], V[:, 1]) / 1.5) * (a % 2)
    tone = np.where((np.arange(len(V)) // n == 3)[:, None], np.array((1.0, 5.0, 5.0)) * 0.85, 1.0)
    st.add("cloth", V, F, at=pole[-1], rot=T, tone=np.where((np.arange(len(V)) // n == 3)[:, None], 1.0, tone), spread=0)
    st.add("wood", V - (0, 0, 0.02), [q[::-1] for q in F], at=pole[-1], rot=T, spread=0, tone=1.0)
    for k in range(n // 2):
        b = 2 * np.pi * 2 * k / n
        P = [(r * math.cos(b), r * math.sin(b), h - 0.035) for r, h in ((0.05, 0.02), (0.40, -0.10), (0.80, -0.245), (1.20, -0.42), (1.53, -0.59))]
        st.add("iron", np.asarray(sc.tube(P, 0.010, 4)[0]), sc.tube(P, 0.010, 4)[1], at=pole[-1], rot=T, spread=0)
    st.add("brass", *sc.lathe([(0.06, 0.0), (0.055, 0.05), (0.03, 0.07), (0.03, 0.10), (0.002, 0.14)], 10), at=pole[-1], rot=T, spread=0)
    st.add("roof", *sc.cap(*sc.lathe([(0.17, 0.0), (0.19, 0.015), (0.19, 0.03), (0.17, 0.028)], 14), 14), at=W(0.35, 0.02, 0.477), spread=0, tone=0.5)           # a tray, two cups
    for u in (0.29, 0.42):
        st.add("paper", *sc.lathe([(0.018, 0.0), (0.030, 0.012), (0.036, 0.05), (0.030, 0.048), (0.004, 0.02)], 10), at=W(u, 0.04 - u * 0.1, 0.505), spread=0)


def south(st):
    """Five small gates one behind the other, and a bronze censer before the edge."""
    rng = random.Random(27)
    for k in range(6):
        torii(st, 0.0, -16.1 - 0.98 * k, 3.15, 2.75, tone=1.0 - 0.02 * (k % 2))
    x, y = 0.0, -22.6
    z = height(x, y)
    bl.add_cyl(x, y, 0.62, z - 0.2, z + 1.4)
    V, F = sc.lathe([(0.80, -0.1), (0.80, 0.12), (0.77, 0.15)], 32)
    st.add("stone", *sc.cap(V, F, 32), at=(x, y, z), soil=0.08)
    prof = [(0.10, 0.44), (0.36, 0.50), (0.50, 0.64), (0.53, 0.80), (0.47, 0.93), (0.42, 0.97), (0.43, 1.01), (0.54, 1.05), (0.56, 1.08), (0.54, 1.11), (0.44, 1.10), (0.40, 0.98), (0.02, 0.94)]
    st.add("bronze", *sc.lathe(prof, 30), at=(x, y, z), spread=0)
    st.add("brass", *sc.lathe([(0.535, 0.745), (0.548, 0.755), (0.548, 0.785), (0.535, 0.795)], 30), at=(x, y, z), spread=0)
    for k in range(3):                                       # three feet, two ears, whorls on the belly
        a = 2 * math.pi * k / 3 + math.pi / 2
        o = np.array((math.cos(a), math.sin(a), 0))
        st.add("bronze", *sc.tube(np.array([o * 0.34 + UP * 0.56, o * 0.47 + UP * 0.42, o * 0.44 + UP * 0.26, o * 0.50 + UP * 0.14]) + (x, y, z), [0.11, 0.095, 0.065, 0.085], 9), spread=0)
    for o in (-1, 1):
        P = np.array([(o * 0.50, 0, 1.06), (o * 0.62, 0, 1.12), (o * 0.66, 0, 1.28), (o * 0.58, 0, 1.40), (o * 0.44, 0, 1.38), (o * 0.42, 0, 1.24), (o * 0.46, 0, 1.08)]) + (x, y, z)
        st.add("bronze", *sc.tube(P, 0.040, 7), spread=0)
    for k in range(8):
        a = 2 * math.pi * k / 8
        o = np.array((math.cos(a), math.sin(a), 0))
        R = np.stack([np.cross(UP, o), -o, UP], 1)
        st.add("brass", *sc.ribbon(curl(0.30, 11, 1.1), 0.026, 0.014), at=np.array((x, y, z + 0.66)) + o * 0.505, rot=R, spread=0, shade=False)
    st.add("ash", *sc.cap(*sc.lathe([(0.42, 0.985), (0.25, 1.01)], 20), 20), at=(x, y, z), spread=0)
    for k in range(11):                                      # joss sticks, lit
        a, r = rng.uniform(0, 6.28), rng.uniform(0.03, 0.28)
        p = np.array((x + r * math.cos(a), y + r * math.sin(a), z + 1.0))
        e = p + (rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), rng.uniform(0.20, 0.34))
        st.add("cloth", *sc.tube([p, e], 0.007, 4), spread=0, shade=False)
        st.add("lamp", *sc.lathe([(0.010, 0.0), (0.010, 0.022), (0.002, 0.026)], 5), at=e, spread=0, shade=False)
    for o in (-1, 1):
        lantern(st, rng, o * 3.0, -16.6, height(o * 3.0, -16.6), 1.15, 0.2)
        lantern(st, rng, o * 3.0, -21.6, height(o * 3.0, -21.6), 1.15, 0.2)


def west(st):
    """The pond, its stones, the brook over the edge, a stone pagoda."""
    rng = random.Random(35)
    A = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    c = np.array(POND)
    k = 0
    while k < 72:                                            # stones round the shore, close together
        a = A[int(k)]
        r = 0.0
        while pond(c[0] + r * math.cos(a), c[1] + r * math.sin(a)) > 0.05 and r < 5:
            r += 0.03
        s = rng.choice((0.14, 0.18, 0.22, 0.30))
        k += 1.1 + s * 6.5
        x, y = c[0] + r * math.cos(a), c[1] + r * math.sin(a)
        if x < c[0] - 1.6 and abs(y - c[1]) < 0.75:
            continue
        V, F = sc.rock(rng, (s * 1.35, s, s * 0.85), 2, 11, 0.05)
        g = sc.step(V[:, 2] / s, 0.35, 0.8)[:, None] * rng.uniform(0.0, 0.8)
        st.add("rock", V, F, at=(x, y, 0.0), yaw=a + math.pi / 2, tone=(np.ones((len(V), 3)) * (1 - g) + sc.rgb(PAINT["moss"]) / sc.rgb("#A39A92") * g) * rng.uniform(0.85, 1.05))
    x = c[0] - 2.2
    while edge(x, c[1]) > 0.2:                               # and along the brook
        for o in (-1, 1):
            s = rng.uniform(0.11, 0.17)
            y = c[1] + 0.25 * math.sin((x - c[0]) * 0.8) + o * (0.50 + s * 0.4)
            st.add("rock", *sc.rock(rng, (s * 1.4, s, s * 0.9), 1, 9, 0.04), at=(x, y, 0.02), tone=rng.uniform(0.85, 1.05))
        x -= rng.uniform(0.26, 0.36)
    for t in (0.0, 1.0, 2.0, 3.0):                           # stepping stones across the pond
        x, y = c[0] + 1.35 - 0.95 * t + 0.0, c[1] - 0.95 + 0.62 * t + 0.10 * math.sin(t * 3)
        bl.add_cyl(x, y, 0.36, -0.5, 0.06, walkable=True)
        V, F = sc.lathe([(0.34, -0.45), (0.40, -0.05), (0.385, 0.045), (0.35, 0.060)], 11)
        V[:, :2] *= (1.08, 0.95)
        st.add("stone", *sc.cap(V, F, 11), at=(x, y, 0), yaw=t, tone=0.9)
    pagoda(st, -17.6, -3.0, rng)


def pagoda(st, x, y, rng):
    """Five roofs of stone, each a little smaller."""
    z = height(x, y)
    bl.add_box(x, y, 0.52, 0.52, 0.3, z - 0.2, z + 4.2)
    at = lambda h: (x, y, z + h)                                                       # noqa: E731
    for h, w, b in ((0.06, 0.66, 0.10), (0.22, 0.54, 0.08)):
        st.add("stone", *sc.block(rng, (w, w, b), 0.02, 1), at=at(h), yaw=0.3, soil=0.10, tone=0.95)
    h, w = 0.30, 0.36
    for k in range(5):
        b = 0.26 if k == 0 else 0.13
        st.add("stone", *sc.block(rng, (w, w, b), 0.015, 0), at=at(h + b), yaw=0.3, tone=0.95)
        if k == 0:                                           # a niche in each side
            for f in range(4):
                R = np.array(Matrix.Rotation(0.3 + f * math.pi / 2, 3, "Z"))
                st.add("slate", *sc.ribbon([(0, -0.12), (0, 0.0), (0, 0.12)], 0.20, 0.004), at=np.array(at(h + b)) + R @ np.array((0, -w, 0)), rot=R, tone=0.35, spread=0, shade=False)
        h += 2 * b
        prof = [(w * 1.15, 0.0), (w * 1.95, 0.035), (w * 1.97, 0.085), (w * 1.45, 0.150), (w * 0.95, 0.215)]
        V, F = sc.lathe([(r * math.sqrt(2), q) for r, q in prof], 16)
        a = np.arctan2(V[:, 1], V[:, 0])
        m = np.abs(np.remainder(a + math.pi / 4, math.pi / 2) - math.pi / 4)           # 0 half way, pi/4 ... measured from a corner
        rr = np.hypot(V[:, 0], V[:, 1])
        V[:, :2] *= (math.cos(math.pi / 4) / np.cos(math.pi / 4 - m))[:, None]
        V[:, 2] += 0.075 * (1 - m / (math.pi / 4)) ** 2 * sc.step(rr, w * 1.6, w * 2.7)
        st.add("stone", *sc.cap(V, F, 16), at=at(h), yaw=0.3, tone=rng.uniform(0.86, 0.96))
        h += 0.20
        w *= 0.86
    st.add("stone", *sc.lathe([(0.11, h - 0.05), (0.12, h + 0.08), (0.06, h + 0.12), (0.085, h + 0.16), (0.055, h + 0.20), (0.075, h + 0.24), (0.05, h + 0.28), (0.065, h + 0.32), (0.04, h + 0.36), (0.07, h + 0.42), (0.05, h + 0.50), (0.002, h + 0.58)], 12), at=(x, y, z), tone=0.95)


def paths(st):
    """Stones let into the grass from each bridge inward."""
    rng = random.Random(11)
    for k, far in enumerate((18.4, 18.55, 17.4, 21.7)):
        a = k * math.pi / 2
        d, s = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        P = np.array([(t + rng.uniform(-0.20, 0.20), v + rng.uniform(-0.16, 0.16)) for i, t in enumerate(np.arange(14.4, far + 1, 0.66)) for v in np.arange(-1.75, 1.8, 0.70) + 0.35 * (i % 2)])
        for Q in sc.paving(P, (15.25, -1.9, far, 1.9), 0.055):
            c = Q.mean(0)
            if abs(c[1]) - 1.15 - 0.2 * math.sin(c[0] * 1.7 + k) > (0 if rng.random() < 0.8 else 0.4):
                continue
            W = np.array([d * u + s * v for u, v in Q])
            if min(edge(*p) for p in W) < 0.25:
                continue
            z = [height(*p) + 0.034 + rng.uniform(-0.006, 0.006) for p in W]
            m = min(z)
            st.add("stone", *sc.prism(W, m - 0.10, m, 0.016, np.array(z) - m), tone=rng.uniform(0.80, 1.0), soil=0.04)


# ----------------------------------------------------------------------------------------
# water and cloud (the game puts its shaders on these by name: site/js/game/clouds.js)
# ----------------------------------------------------------------------------------------

def plain(name, col):
    m = bpy.data.materials.new(name)
    m.use_nodes, m.use_backface_culling = True, False
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*sc.rgb(col), 1)
    return m


def raw(name, V, F, C, UV, col):
    """A mesh that carries data for a shader: C (n, 3) as vertex colours, UV (n, 2)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], F)
    idx = np.array([i for q in F for i in q])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(UV, dtype=np.float32)[idx].ravel())
    c = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    lin = np.clip(np.asarray(C, dtype=float), 0, 1)
    c.data.foreach_set("color", np.c_[lin, np.ones(len(lin))][idx].astype(np.float32).ravel())
    me.materials.append(plain(name, col))
    me.polygons.foreach_set("use_smooth", np.ones(len(F), dtype=bool))
    return link(bpy.data.objects.new(name, me))


def sea():
    """The cloud: a disc of rings out to the horizon. Red: how far from the rock (it thins out there); green: how near the horizon."""
    r = np.concatenate([np.arange(8.6, 28.0, 0.82), 28.0 * (150 / 28.0) ** (np.linspace(0, 1, 20))])
    n = 136
    A = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = np.array([(q * math.cos(a), q * math.sin(a), SEA) for q in r for a in A])
    e = np.array([-(max([bank_main(x, y), bank_stone(x, y) - 0.25] + [bank_sat(k, x, y) for k in range(4)])) if math.hypot(x, y) < 27 else 9.0 for x, y, _ in V])
    m = len(r)
    F = [[j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n] for j in range(m - 1) for i in range(n)]
    F = [q for q in F if e[q].max() > -1.1]
    C = np.c_[np.clip((e + 0.9) / 2.6, 0, 1), np.clip((np.repeat(r, n) - 30) / 110, 0, 1), 0 * e]
    return raw("cloudsea", V, F, C, V[:, :2], "#FFFFFF")


def water():
    """The pond with its brook, and the fall."""
    s, V, F, at = 0.25, [], [], {}

    def vert(i, j):
        if (i, j) not in at:
            at[i, j] = len(V)
            V.append((POND[0] + i * s, POND[1] + j * s, -0.055))
        return at[i, j]
    for i in range(-30, 14):
        for j in range(-14, 14):
            x, y = POND[0] + (i + 0.5) * s, POND[1] + (j + 0.5) * s
            if pond(x, y) > -0.28 and bank_sat(2, x, y) > -0.05:
                F.append([vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)])
    V = np.array(V)
    d = np.array([pond(x, y) for x, y, _ in V])
    pool = raw("water", V, F, np.c_[np.clip(d / 1.2, 0, 1), np.clip((POND[0] - 1.6 - V[:, 0]) / 1.5, 0, 1), 0 * d], V[:, :2], "#4F8F94")
    x0 = POND[0] - 2
    while bank_sat(2, x0, POND[1]) > 0.0:
        x0 -= 0.02
    y0 = POND[1] + 0.25 * math.sin((x0 - POND[0]) * 0.8)
    rows, UV, C, run, prev = [], [], [], 0.0, None
    for dx, z in ((0.55, -0.050), (0.25, -0.055), (0.0, -0.085), (-0.16, -0.17), (-0.27, -0.33), (-0.36, -0.60), (-0.43, -1.0), (-0.49, -1.6), (-0.54, -2.4), (-0.58, -3.3)):
        run += 0 if prev is None else math.hypot(dx - prev[0], z - prev[1])
        prev = (dx, z)
        w = 0.40 + 0.18 * smooth(0, -2.4, z)
        for k in range(7):
            u = -1 + k / 3
            rows.append((x0 + dx - 0.05 * (1 - u * u), y0 + w * u, z))
            UV.append((u * w, run))
            C.append((1 - abs(u) ** 3, smooth(-1.0, -2.4, z), 0))
    F = [[7 * j + k + 1, 7 * j + k, 7 * j + k + 7, 7 * j + k + 8] for j in range(9) for k in range(6)]
    for P, w, side in THREADS:
        n, run = len(rows), 0.0
        for i, p in enumerate(P):
            run += 0 if i == 0 else float(np.linalg.norm(p - P[i - 1]))
            for u in (-1, 0, 1):
                rows.append(tuple(p + side * w[i] * u))
                UV.append((u * 0.5, run * 0.6))
                C.append((1 - abs(u) * 0.75, (i / (len(P) - 1)) ** 1.6, 0))
        F += [[n + 3 * j + k + 1, n + 3 * j + k, n + 3 * j + k + 3, n + 3 * j + k + 4] for j in range(len(P) - 1) for k in range(2)]
    fall = raw("water_fall", rows, F, C, UV, "#E8F4F8")
    return [pool, fall], [round(x0 - 0.5, 2), round(-y0, 2)]


# ----------------------------------------------------------------------------------------
# far away
# ----------------------------------------------------------------------------------------

SUN = np.array((-0.62, -0.46, 0.62)) / np.linalg.norm((0.62, 0.46, 0.62))
HAZE = "#C9E1FA"
THREADS = []                                                 # falls off the distant islands: points down the middle, half widths, a way across


def paint(V, F, shade_, lit, haze, k0=0.35):
    """Colours of a lump seen from the court: light and haze both in them (the game does not light what is far)."""
    N = np.zeros_like(V)
    for q in F:
        N[q] += np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]])
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    k = np.clip(k0 + (1 - k0) * (N @ SUN), 0, 1)[:, None]
    C = np.asarray(shade_) * (1 - k) + np.asarray(lit) * k
    return C * (1 - haze) + sc.rgb(HAZE) * haze, N


def horizon(st):
    """Two ranges of mountains with their feet in the cloud, one great white peak behind the shrine, islands hanging in the
    distance, banks of cumulus."""
    quads = lambda n, m: [[j * n + (a + 1) % n, j * n + a, (j + 1) * n + a, (j + 1) * n + (a + 1) % n] for j in range(m - 1) for a in range(n)]    # noqa: E731
    rng = random.Random(44)
    haze = sc.rgb(HAZE)
    for i, (r, count, lo, hi, w0) in enumerate(((96, 15, 7, 19, 0.17), (132, 13, 16, 33, 0.21))):
        n, m = 256, 9
        A = np.linspace(0, 2 * np.pi, n, endpoint=False)
        e = np.c_[np.cos(A) * (3 + i), np.sin(A) * (3 + i), np.full(n, 5.0 * i)]
        crest = np.full(n, -9.0)
        for k in range(count):                               # each a hill of its own, one before the other
            c, w, h = 2 * np.pi * (k + rng.uniform(-0.3, 0.3)) / count, w0 * rng.uniform(0.8, 1.35), rng.uniform(lo, hi)
            d = np.abs(np.angle(np.exp(1j * (A - c)))) / w
            h *= 1 - 0.62 * np.exp(-((math.remainder(c - 1.44, 2 * math.pi)) / 0.34) ** 2)                   # low before the great peak
            crest = np.maximum(crest, h * (1 - d ** 1.12) + 9 * (d - 1) * (d > 1))
        crest += (3.4 + 2.2 * i) * sc.fbm(e * 3.6, 5, 5 + i, 0.6) * (crest > -6)
        P = []
        for j in range(m):
            t = j / (m - 1)
            gully = np.abs(sc.fbm(np.c_[e[:, :2] * 5.5, np.full(n, t * 0.8)], 4, 25 + i, 0.6))
            rr = r + 20 * t - 9.0 * (1 - t ** 1.6) * (1 - 2.4 * gully)
            P.append(np.c_[rr * np.cos(A), rr * np.sin(A), -10 + (np.maximum(crest, -9.5) + 10) * t ** 0.92])
        V, F = np.array(P).reshape(-1, 3), quads(n, m)
        C, N = paint(V, F, sc.rgb(("#35588A", "#5B80B4")[i]), sc.rgb(("#86AE92", "#9DBBD0")[i]), 0.0, 0.12)
        z = np.clip(0.10 + 0.20 * i + 0.92 * np.exp(-np.maximum(V[:, 2] + 1.5, 0) / (4.6 + 3 * i)), 0, 1)[:, None]
        st.add("far", V, F, tone=C * (1 - z) + haze * z, spread=0)
    peak(st, quads)
    rng = random.Random(12)
    for a, r, z, s, kind in ((66, 54, 9.0, 5.8, "pagoda"), (121, 60, 14, 4.4, "cherry"), (24, 66, 17, 5.2, "cherry"), (166, 50, 6.0, 4.6, "pine"), (-38, 60, 12, 5.0, "cherry"), (-128, 56, 9.0, 5.2, "torii"), (141, 84, 25, 6.0, "pine"), (-78, 74, 19, 6.0, "pine")):
        isle(st, rng, (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), z), s, kind, 0.10 + r / 330)
    cumulus(st)


def peak(st, quads):
    """The great mountain in the north: a long hollow slope, snow on its shoulders running down the furrows."""
    n, c, haze = 180, np.array((18.0, 196.0)), sc.rgb(HAZE)
    A = np.linspace(0, 2 * np.pi, n, endpoint=False)
    e = np.c_[np.cos(A), np.sin(A), 0 * A]
    zs = np.concatenate([[-14, -6, 0, 5], np.linspace(9, 62, 17), [64.0, 65.0, 64.0]])
    P = []
    for j, z in enumerate(zs):
        u = np.clip(z / 65.0, 0, 1)
        r = 10.5 + 60 * (1 - u) + 36 * (1 - u) ** 3 if j < len(zs) - 2 else (9.0, 6.0)[j - len(zs) + 2]
        g = np.abs(sc.fbm(np.c_[e[:, :2] * 6.5, np.full(n, u * 0.5)], 4, 71, 0.55))
        r = r * (1 + 0.17 * (g - 0.30) * (1 - 0.7 * u) * (z > -10))
        P.append(np.c_[c[0] + r * np.cos(A), c[1] + r * np.sin(A), z + (5.5 * sc.fbm(e * 1.5, 3, 72) * max(0, j - len(zs) + 6) / 5)])
    V, F = np.array(P).reshape(-1, 3), quads(n, len(zs))
    C, N = paint(V, F, sc.rgb("#3F66A8"), sc.rgb("#86A4CE"), 0.0, 0.10)
    snow, _ = paint(V, F, sc.rgb("#9FBDEB"), sc.rgb("#FFFFFF"), 0.0, 0.30)
    furrow = sc.fbm(np.c_[np.tile(e[:, :2], (len(zs), 1)) * 5.0, V[:, 2] * 0.012], 3, 73, 0.45)
    s = sc.step(V[:, 2] + 26 * furrow, 34, 40)[:, None]
    C = C * (1 - s) + snow * s
    z = np.clip(0.06 + 0.94 * np.exp(-np.maximum(V[:, 2] - 1, 0) / 11), 0, 1)[:, None]
    st.add("far", V, F, tone=C * (1 - z) + haze * z, spread=0)


def isle(st, rng, at, s, kind, haze):
    """An island hanging in the distance: a green top, a root of rock, something on it, a thread of water."""
    at = np.array(at)
    rock, lit = sc.rgb("#5C6078"), sc.rgb("#D2C2AC")

    def put(V, F, dark, light, k0=0.35):
        C, _ = paint(V, F, sc.rgb(dark), sc.rgb(light), haze, k0)
        st.add("far", V, F, at=at, tone=C, spread=0)
    V, F = sc.rock(rng, (s, s * rng.uniform(0.75, 0.95), s), 4 if at[2] < 10 else 3, 17, 0.17, 0.09)
    d = V[:, 2] < 0
    V[:, 2] = np.where(d, V[:, 2] * 1.35, V[:, 2] * 0.10)
    V[:, :2] *= np.where(d, 1 - 0.30 * np.abs(V[:, 2] / s), 1.0)[:, None]
    V[:, 2] += np.where(d, 0.55 * sc.fbm(V * (1.6, 1.6, 0.4) / s * 2, 3, 7) * s * 0.35, 0)
    C, N = paint(V, F, rock, lit, 0.0)
    g = sc.step(V[:, 2] / s + 0.05 * sc.fbm(V, 2, 3), -0.10, 0.0)[:, None]
    lawn = sc.rgb("#5D7F4A") * 0.35 + sc.rgb("#A9BF6C") * 0.65
    C = C * (0.80 + 0.40 * sc.noise3(V * (0.9, 0.9, 2.6), 5) - 0.16 * (np.abs(sc.fbm(V * 1.1, 3, 6)) < 0.10))[:, None]
    C = C * (1 - g) + lawn * (0.86 + 0.28 * sc.noise3(V * 1.4, 9))[:, None] * g
    st.add("far", V, F, at=at, tone=C * (1 - haze) + sc.rgb(HAZE) * haze, spread=0)
    top = 0.09 * s
    puff = lambda x, y, z, r, c0, c1: put(*(lambda q: (q[0] + (x, y, z), q[1]))(sc.rock(rng, (r, r, r * 0.8), 2 if at[2] < 10 else 1, 13, 0.16)), c0, c1, 0.45)                    # noqa: E731
    for k in range(5 if kind in ("pagoda", "torii") else 8):
        a, q = 2.4 * k + rng.uniform(-0.4, 0.4), s * math.sqrt((k + 0.6) / 9) * 0.86
        x, y, r = q * math.cos(a), q * math.sin(a), s * rng.uniform(0.15, 0.24)
        if kind in ("pagoda", "torii") and q < 0.42 * s:
            continue
        pink = kind == "cherry" and k % 4 != 3 or kind != "cherry" and k % 4 == 1
        put(*sc.tube([(x, y, top - 0.3), (x, y, top + r)], [0.05 * s, 0.03 * s], 5), "#4A3A3C", "#8A6A5C")
        for j in range(3):
            puff(x + rng.uniform(-0.5, 0.5) * r, y + rng.uniform(-0.5, 0.5) * r, top + r * (1.2 + 0.45 * j), r * (1.0 - 0.18 * j), "#C77C9A" if pink else "#3F6650", "#FFDCE6" if pink else "#8FAE66")
    if kind == "pagoda":
        h, w = top, 0.24 * s
        for k in range(5):
            put(*(lambda q: (q[0] + (0, 0, h + 0.10 * s), q[1]))(sc.block(rng, (w * 0.62, w * 0.62, 0.11 * s), 0.02, 0, 0.0)), "#8E3A34", "#E0563C")
            h += 0.20 * s
            V, F = sc.lathe([(w * 1.0, 0.0), (w * 1.75, 0.0), (w * 1.80, 0.035 * s), (w * 1.1, 0.10 * s), (w * 0.6, 0.15 * s)], 8)
            a = np.arctan2(V[:, 1], V[:, 0])
            V[:, 2] += 0.05 * s * np.abs(np.cos(2 * a)) ** 4 * (np.hypot(V[:, 0], V[:, 1]) > w * 1.3)
            V, F = sc.cap(V, F, 8)
            put(V + (0, 0, h), F, "#31485A", "#6F93A0")
            h += 0.10 * s
            w *= 0.88
        put(*sc.tube([(0, 0, h), (0, 0, h + 0.55 * s)], [0.022 * s, 0.010 * s], 6), "#8A6A30", "#F0C868")
    if kind == "torii":
        y = np.array((0, 0, top))
        for o in (-1, 1):
            put(*sc.tube([y + (o * 0.30 * s, 0, -0.1), y + (o * 0.27 * s, 0, 0.62 * s)], 0.035 * s, 8), "#8E3A34", "#E0563C")
        for z, l, w in ((0.50, 0.40, 0.05), (0.64, 0.50, 0.075)):
            put(*(lambda q: (q[0] + y + (0, 0, z * s), q[1]))(sc.block(rng, (l * s, 0.035 * s, w * s * 0.5), 0.02, 0, 0.0)), "#8E3A34", "#E0563C")
    a = math.atan2(-at[1], -at[0]) + rng.uniform(-0.5, 0.5)  # a thread of water, on the side one sees
    o, side = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
    q = np.linspace(0, 1, 9)
    THREADS.append(([at + o * s * (0.93 + 0.05 * math.sqrt(t)) + UP * (0.02 * s - 1.5 * s * t ** 1.2) for t in q], 0.050 * s * (1 + 1.3 * q), side))


def cumulus(st):
    """Heaps of cloud standing out of the sea of it: four shapes, set about at different sizes, near ones among them."""
    import sdf
    rng = random.Random(33)
    heaps = []
    for k in range(4):
        balls = []
        for i in range(46):
            u = rng.uniform(-1, 1)
            top = (1 - abs(u) ** 1.5) * (0.62 + 0.34 * math.sin(u * 4.4 + k * 2.1)) + 0.10
            z = top * rng.random() ** 0.55
            balls.append(sdf.ball((u * 1.5, rng.uniform(-0.5, 0.5) * (1 - 0.6 * z), z), rng.uniform(0.13, 0.30) * (1.2 - 0.55 * z)))
        f = sdf.blend(0.025, *balls)
        boil = lambda P, f=f, k=k: f(P) - 0.17 * (0.5 - np.abs(sc.noise3(P * 5.2 + k * 9, 41) - 0.5)) - 0.09 * (0.5 - np.abs(sc.noise3(P * 11.5, 42) - 0.5)) + 0.11        # noqa: E731
        heaps.append([shape(sdf, boil, (-2.0, -0.95, -0.22), (2.0, 0.95, 1.45), 0.050, n) for n in (950, 560)])
    shade_, lit = sc.rgb("#8DB0E2"), sc.rgb("#FFFFFF")
    spots = [(a + rng.uniform(-9, 9), rng.uniform(33, 43), rng.uniform(2.4, 4.6), 0) for a in range(20, 380, 45)] + [(a + rng.uniform(-7, 7), rng.uniform(56, 78), rng.uniform(6, 10.5), 0) for a in range(0, 360, 40)] + [(a + rng.uniform(-8, 8), rng.uniform(88, 118), rng.uniform(12, 21), 1) for a in range(18, 378, 40)]
    for i, (a, r, s, k) in enumerate(spots):
        V, F = heaps[i % 4][k]
        b = math.radians(a)
        R = np.array(Matrix.Rotation(b + math.pi / 2 + rng.uniform(-0.35, 0.35) + (math.pi if i % 2 else 0), 3, "Z"))
        W = V * (s, s, s * rng.uniform(0.70, 1.0)) @ R.T
        C, N = paint(W, F, shade_, lit, 0.0, 0.34)
        low = (1 - sc.step(V[:, 2] + 0.25 * sc.fbm(V * 3, 2, 3), 0.0, 0.62))[:, None]
        C = C * (1 - 0.45 * low) + sc.rgb("#B9D0EF") * 0.45 * low
        z = 0.04 + max(0, r - 34) / 200
        st.add("far_cloud", W, F, at=(r * math.cos(b), r * math.sin(b), SEA - 0.12 * s), tone=C * (1 - z) + sc.rgb(HAZE) * z, spread=0)


# ----------------------------------------------------------------------------------------

GAME = {
    "name": "雲海神苑",
    "sky": {"zenith": "#0a4cc0", "horizon": "#b9dafa", "ground": "#d3e6f8", "sun": "#fff1d0", "clouds": 0.42, "cloud": "#ffffff"},
    "sunDir": [-0.62, 0.62, 0.46], "sun": {"color": "#ffeccc", "intensity": 3.5},
    "hemi": {"sky": "#a9ccff", "ground": "#c9d2dc", "intensity": 0.62}, "ambient": {"color": "#dfe9ff", "intensity": 0.12},
    "fog": {"color": "#d3e6f8", "near": 45, "far": 260}, "env": 0.30, "exposure": 0.92, "air": "petals", "open": True,
}


def materials():
    return dict(
        stone=dict(tex="stone", color="#CFC6B6", tile=1.7, bump=0.7, cull=True), slate=dict(tex="stone", color="#707A8E", tile=1.5, bump=0.6), rose=dict(tex="stone", color="#E7A7B8", tile=1.5, bump=0.3, rough=0.6),
        rock=dict(tex="strata", color="#A39A92", tile=2.4, bump=1.0, angle=48), ground=dict(tex="sand", color="#FFFFFF", tile=2.2, rough=0.97, bump=0.8, angle=180),
        red=dict(color="#C9351C", rough=0.40, angle=40), green=dict(color="#2F7A60", rough=0.5), wood=dict(tex="timber", color="#B48A62", tile=1.2, bump=0.8, rough=0.8),
        roof=dict(tex="stone", color="#4C6A78", tile=1.2, bump=0.45, rough=0.48, angle=50), plaster=dict(tex="stone", color="#F6F1E6", tile=3.0, bump=0.12, rough=0.9), straw=dict(tex="timber", color="#EBD29A", tile=0.5, bump=0.9, rough=0.95, angle=60),
        brass=dict(color="#E9B44C", rough=0.34, metal=0.85, angle=40), bronze=dict(tex="stone", color="#7F9A86", tile=1.4, bump=0.3, rough=0.5, metal=0.45, angle=50), iron=dict(color="#2E2C33", rough=0.55, metal=0.35, angle=40),
        cloth=dict(color="#C9312C", rough=0.9, two_sided=True, angle=60), paper=dict(color="#FBF8F0", rough=0.9, two_sided=True, angle=20), ash=dict(color="#B9B2AA", rough=1.0), petal=dict(color="#FBD3DF", rough=0.9, two_sided=True),
        bark=dict(tex="bark", color="#8C6E66", tile=0.9, rough=0.95, bump=1.0, angle=70), lamp=dict(color="#FFD28A", rough=0.8, emit=1.4), rune_wind=dict(color="#8FE9FF", rough=0.6, emit=1.0),
        far=dict(color="#FFFFFF", rough=1.0, angle=180), far_cloud=dict(color="#FFFFFF", rough=1.0, angle=180),
    )


def meadow_map(n=100):
    """Where the grass grows, 0..9 a cell, row by row along three.js z: on the turf, off the paths and stones, thinner at the brink."""
    s, rows = 50.0 / n, []
    for j in range(n):
        row = ""
        for i in range(n):
            x, y = -25 + (i + 0.5) * s, 25 - (j + 0.5) * s
            r, e, way = math.hypot(x, y), edge(x, y), min(abs(x), abs(y))
            k = smooth(0.05, 0.6, e) * smooth(7.6, 9.6, r) * smooth(1.3, 2.3, way)
            q = STONES * math.sqrt(0.5)
            if bank_stone(x, y) > -0.2 or pond(x, y) > -0.35 or math.hypot(abs(x) - VENT_AT * 0.7071, abs(y) - VENT_AT * 0.7071) < 1.7 or abs(x) < 4.6 and y > 18.0:
                k = 0
            k *= 0.45 + 0.55 * float(sc.noise3(np.array([[x * 0.6, y * 0.6, 3.0]]), 8)[0]) if k else 1
            row += str(int(round(9 * k)))
        rows.append(row)
    return "".join(rows)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/sky.glb")
    reset_scene()
    bl.ground_z = bl.height = height                         # (its pieces stand on this ground)
    st = sc.Stage(materials(), height, PAINT["earth"])
    for k in range(4):                                       # the braziers, which the game builds itself
        a = 2 * math.pi * k / 4 + math.pi / 4
        bl.add_cyl(6.2 * math.cos(a), 6.2 * math.sin(a), 0.42, 0, 1.8)
    for part in (grounds, court, wind_stones, bridges, paths, north, east, south, west, trees, boulders, petals, horizon):
        part(st)
    objs = st.build(ao=2.0 if "--fast" not in argv else 0, dark=0.42, skip=("far", "far_cloud", "petal"))
    wet, fall = water()
    objs += [LEAVES.build(), sea()] + wet
    tris = {o.name.replace("level_", ""): sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs}
    for o in objs:
        ca = o.data.color_attributes
        ca.active_color_index = ca.render_color_index = ca.find("Col")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO")
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm = [round(height(x, -z), 2) for z in xs for x in xs]   # rows run along three.js z
    data = {"size": SIZE, "res": RES, "heightmap": [int(v) if v == int(v) else v for v in hm],
            "colliders": bl.COLLIDERS, "platforms": bl.PLATFORMS, "bounds_r": 25.0,
            # (the game lands a wave at 0.72 x these: just past the bridges)
            "spawns": {"player": [0.0, 0.07, 3.0], "enemies": [[0.0, 0.0, -21.6], [23.0, 0.0, 0.0], [-22.4, 0.0, 0.0], [0.0, 0.0, 21.8]]},
            "flames": bl.FLAMES, "vents": VENTS, "grass": {"n": 0.95, "h": 0.24, "base": "#a6c062", "tip": "#d9e892", "map": meadow_map()},
            "theme": {**GAME, "lava": {"kind": "cloud", "y": CLOUD, "brink": BRINK, "sea": SEA, "falls": [fall]}}}
    with open(out.replace(".glb", ".json"), "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print(f"LEVEL {len(objs)} draw calls, {sum(tris.values())} tris {tris}, {len(bl.COLLIDERS)} colliders, {len(bl.PLATFORMS)} platforms -> {out}")


if __name__ == "__main__":
    main()
