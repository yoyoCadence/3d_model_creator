"""The fifth arena, 沉珠海宮: a palace drowned on the sea bed, lit by the pearl it was built for.

    blender -b --factory-startup --python-exit-code 1 -P blender/build_deep.py -- --out assets/level/deep.glb [--fast]

Writes the GLB and, beside it, the JSON the game plays on (heightmap, colliders, tide, light). A round court (r 9.2) on the sand:
  north  steps up to a great clam with the pearl in it, a fan of shell 9 m high behind, two sea horses of bronze
  east   a ship on her side: broken planking, ribs, a mast with its rag of sail, her cargo in the sand
  west   the coral garden
  south  the way in: half an arch, the head of the Sea King's statue, and his hand with the trident
On the diagonals four sea gates (tide.js): now and then a current runs from one of them straight across the court to the one facing it.
A stone shaped like a keel stands in each arm of its way: behind that nobody is swept off. The ground is one function, height().
What lives here (life_*) is modelled at the origin; the game sets it swimming (site/js/game/sea.js). Built with scenery.py.
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(__file__))
import build_level as bl  # noqa: E402
import scenery as sc  # noqa: E402
from build_character import link, reset_scene  # noqa: E402
from build_sky import beam, curl, curve, frame, inlay, paver, plain, raw, rect, shape, strap, sweep  # noqa: E402

SIZE, RES = 64.0, 193
UP = np.array((0.0, 0.0, 1.0))
COURT = 9.2
LANE = 2.3                                                   # half the width of a current
GATE = 22.4                                                  # how far out the sea gates stand (on the diagonals)
KEEL = 13.6                                                  # and the stones that part the water
STEPS = ((7.4, 0.28), (6.5, 0.56), (5.6, 0.84))              # the dais in the north: radius, height; about DAIS
DAIS = (0.0, 21.6)
DIAG = [math.pi / 4 + k * math.pi / 2 for k in range(4)]
BRAZIERS = [(s * 2.45, t * 7.75) for t in (1, -1) for s in (1, -1)]
RNG = random.Random(5)
PAINT = dict(sand="#D8C59C", dark="#8C7A62", weed="#5F7F52", shell="#F1E6D2")


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def lane(x, y):
    """Distance from the middle of the nearest current."""
    return min(abs(x - y), abs(x + y)) * math.sqrt(0.5)


# ----------------------------------------------------------------------------------------
# ground
# ----------------------------------------------------------------------------------------

def height(x, y):
    r = math.hypot(x, y)
    if r < COURT + 0.05:
        return 0.0
    way = min(abs(x), abs(y))
    dune = 0.20 + 0.26 * math.sin(x * 0.34 + 1.1) * math.cos(y * 0.30 - 0.4) + 0.09 * math.sin(x * 0.9 - y * 0.6)
    k = smooth(COURT + 0.1, 13.5, r) * (0.18 + 0.82 * smooth(1.6, 3.6, way)) * (0.15 + 0.85 * smooth(LANE - 0.3, LANE + 2.4, lane(x, y)))
    z = max(0.0, dune) * k
    garden = smooth(5.6, 2.0, math.hypot((x + 19.8) * 0.85, y * 0.62))                      # the coral stands on a rise
    z += 0.75 * garden
    z -= 0.10 * smooth(3.4, 1.0, math.hypot(x - DAIS[0], (y - DAIS[1]) * 0.9) - 4.6)
    return z + 2.6 * smooth(24.6, 31.0, r) ** 1.3


def seabed(st):
    n = 176
    A = np.linspace(0, 2 * np.pi, n, endpoint=False)
    R = np.concatenate([np.linspace(COURT - 0.05, 26, 44), 26 * (78 / 26) ** np.linspace(0, 1, 15)[1:]])
    V = np.array([(r * math.cos(a), r * math.sin(a), (height(r * math.cos(a), r * math.sin(a)) if r < 31 else 2.6 - 7.5 * smooth(31, 60, r))) for r in R for a in A])
    out = np.hypot(V[:, 0], V[:, 1]) > 33
    V[:, 2] += out * 1.6 * sc.fbm(V * (0.09, 0.09, 0), 3, 7)
    F = [[j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n] for j in range(len(R) - 1) for i in range(n)]
    sand, dark, weed, shell = (sc.rgb(PAINT[k]) for k in ("sand", "dark", "weed", "shell"))
    P = V * (1, 1, 0)
    mix = lambda C, to, k: C * (1 - k[:, None]) + to * k[:, None]                          # noqa: E731
    ripple = np.sin((V[:, 0] * 0.8 + V[:, 1] * 0.6) * 4.6 + 3.0 * sc.fbm(P * 0.22, 2, 3))
    C = np.repeat(sand[None], len(V), 0) * (1 + 0.07 * ripple + 0.10 * sc.fbm(P * 1.3, 3, 4))[:, None]
    C = mix(C, shell, sc.step(sc.fbm(P * 0.30, 3, 5), 0.10, 0.50) * 0.5)
    C = mix(C, dark, sc.step(sc.fbm(P * 0.24, 3, 6), 0.05, 0.45) * 0.55)
    r = np.hypot(V[:, 0], V[:, 1])
    C = mix(C, weed, sc.step(r + 5 * sc.fbm(P * 0.3, 3, 8), 20, 29) * 0.6)
    st.add("ground", V, F, tone=C / sc.lin(sc.LEVELS["sand"]), spread=0)


def reef(st):
    """The wall round the arena (the game clamps to r = 25): coral rock in beds, low where the gates stand, growths all over it."""
    rng = random.Random(3)
    dip = lambda a, at, wide: math.exp(-(math.remainder(a - at, 2 * math.pi) / wide) ** 4)        # noqa: E731

    def tall(a):
        w = float(sc.fbm(np.array([[2.2 * math.cos(a), 2.2 * math.sin(a), 0.0]]), 3, 5)[0])
        h = 7.4 + 5.6 * w
        for g in DIAG:
            h *= 1 - 0.42 * dip(a, g, 0.16)
        return h * (1 - 0.72 * dip(a, math.pi / 2, 0.24)) * (1 - 0.45 * dip(a, -math.pi / 2, 0.17))

    def foot(a):
        w = float(sc.fbm(np.array([[1.7 * math.cos(a), 1.7 * math.sin(a), 4.0]]), 2, 6)[0])
        return 29.4 + 1.5 * w + 4.0 * dip(a, math.pi / 2, 0.36)
    V, F = sc.canyon(rng, foot, tall, 260, (0.8, 1.9), 3.2)
    V[:, 2] += 1.4
    st.add("rock", V, F, spread=0, bury=False, tone=crust(V, 0.55))
    for a, r, s, h in ((0.98, 27.6, 1.5, 5.5), (0.56, 27.8, 1.4, 4.4), (2.14, 27.8, 1.7, 6.2), (2.60, 27.4, 1.3, 4.6), (-2.62, 27.6, 1.5, 5.4), (-2.10, 27.8, 1.4, 4.2), (-0.98, 27.6, 1.5, 5.0), (-0.52, 27.8, 1.6, 5.8), (3.05, 27.8, 1.8, 6.6), (0.12, 28.4, 1.6, 5.4)):
        x, y = r * math.cos(a), r * math.sin(a)
        V, F = sc.crag(rng, s, h, 18, rng.randint(5, 7), rng.uniform(-0.05, 0.05))
        st.add("rock", V * (1.25, 1.0, 1.0), F, at=(x, y, height(x, y) - 0.6), yaw=a + rng.uniform(-0.5, 0.5), bury=False, tone=crust(V + r * 3, 0.5))
        for _ in range(3):
            b = rng.uniform(0, 6.28)
            growth(st, rng, x + s * 0.7 * math.cos(b), y + s * 0.7 * math.sin(b), height(x, y) - 0.7 + h * rng.uniform(0.86, 0.98), rng.uniform(0.5, 1.0))
    for k in range(64):                                      # boulders at its foot
        a = 2 * math.pi * (k + rng.uniform(-0.4, 0.4)) / 64
        r, s = rng.uniform(24.4, 27.4), rng.choice((0.25, 0.35, 0.5, 0.7, 0.9, 1.2))
        if min(abs(math.remainder(a - g, 2 * math.pi)) for g in DIAG) < 0.16 or abs(a - math.pi / 2) < 0.40:
            continue
        x, y = r * math.cos(a), r * math.sin(a)
        V, F = sc.rock(rng, (s * rng.uniform(1.0, 1.5), s, s * rng.uniform(0.7, 1.1)), 3 if s > 1.0 else 2 if s > 0.4 else 1, 13, 0.09)
        st.add("rock", V, F, at=(x, y, height(x, y) + s * 0.2), yaw=rng.uniform(0, 6), tone=crust(V + k, 0.6), soil=0.2)
        if s > 0.45 and rng.random() < 0.8:
            growth(st, rng, x, y, height(x, y) + s * 0.85, 0.45 + 0.5 * s)


def crust(V, much=0.5):
    """Colours of rock that has been under water for an age: pink and violet algae, sponge, a little green."""
    n = sc.fbm(V * 0.7, 3, 51)
    C = np.ones((len(V), 3)) * (0.88 + 0.22 * sc.noise3(V * 1.9, 52))[:, None]
    for col, seed, lo in (("#C97A8E", 53, 0.10), ("#8B6FA8", 54, 0.16), ("#D59A62", 55, 0.24), ("#6E9A86", 56, 0.20)):
        k = sc.step(sc.fbm(V * 0.8 + seed, 3, seed), lo, lo + 0.16) * much
        C = C * (1 - k[:, None]) + sc.rgb(col) / sc.rgb("#8A7F86") * 0.9 * k[:, None]
    return np.clip(C * (1 + 0.10 * n)[:, None], 0, 2.2)


# ----------------------------------------------------------------------------------------
# what grows here
# ----------------------------------------------------------------------------------------

HUES = {"rose": ("#D8385E", "#FFA9B4"), "flame": ("#E8501C", "#FFC46A"), "violet": ("#6E34B8", "#D79CF6"), "gold": ("#DE8A12", "#FFE27A"), "bone": ("#CDB594", "#FFF3DC"), "teal": ("#0E837F", "#7DF0D2"), "wine": ("#94163F", "#F0708E")}


def shades(hue, k):
    """Colour per vertex, k: 0 old .. 1 the growing tip."""
    a, b = (sc.rgb(c) for c in HUES[hue])
    k = np.clip(k, 0, 1)[:, None]
    return a * (1 - k) + b * k


def staghorn(st, rng, at, h, hue, spread=1.0):
    """A thicket of round branches, each forking twice, pale at the tips."""
    out, K, fine = [], [], h > 1.0

    def limb(p, d, ln, r, depth):
        P, v, m = [np.array(p)], np.array(d, dtype=float), 3 if fine and depth < 1 else 2
        for _ in range(m):
            v = v + np.array([rng.gauss(0, 0.16), rng.gauss(0, 0.16), rng.gauss(0.16, 0.10)])
            v /= np.linalg.norm(v)
            P.append(P[-1] + v * ln / m)
        n = (6 if depth == 0 else 5 if depth == 1 else 4) if fine else 4 if depth == 0 else 3
        V, F = sc.tube(P, np.linspace(1.0, 0.60, m + 1) * r, n)
        out.append((V, F))
        K.append(np.clip(np.r_[np.repeat(np.linspace(0, 1, m + 1), n), np.ones(len(V))][:len(V)] * 0.34 + depth * 0.33 - 0.04, 0, 1))
        if depth < (2 if h > 0.55 else 1):
            for k in range(3 if depth == 0 else 2):
                a = rng.uniform(0, 6.28)
                w = v * 0.75 + np.array([math.cos(a), math.sin(a), rng.uniform(0.1, 0.7)]) * 0.75 * spread
                limb(P[m - 1 + (k > 0)], w / np.linalg.norm(w), ln * rng.uniform(0.62, 0.85), r * 0.74, depth + 1)
    n = rng.randint(5, 7) if fine else rng.randint(3, 5)
    for k in range(n):
        a = 2 * math.pi * k / n + rng.uniform(-0.3, 0.3)
        d = np.array([math.cos(a) * 0.75 * spread, math.sin(a) * 0.75 * spread, 0.85])
        limb((0.10 * h * math.cos(a), 0.10 * h * math.sin(a), -0.06), d / np.linalg.norm(d), h * 0.45, 0.062 * h, 0)
    st.add("coral", *sc.merge(*out), at=at, tone=shades(hue, np.concatenate(K)), spread=0.05)


def table(st, rng, at, r, h, hue):
    """A table coral: a stem that opens into a plate of fine ridges with a frilled edge."""
    seg = 48 if r > 0.9 else 24
    s = rng.randrange(99)
    wave = lambda A, q, z: q * (1 + 0.10 * np.sin(3 * A + s) + 0.06 * np.sin(7 * A + 2 * s) * (q > 0.4 * r) + 0.030 * np.sin((22 if seg > 30 else 9) * A) * (q > 0.5 * r))              # noqa: E731
    prof = [(0.30 * r, -0.15), (0.16 * r, 0.25 * h), (0.17 * r, 0.55 * h), (0.42 * r, 0.80 * h), (0.80 * r, 0.93 * h), (1.0 * r, 0.985 * h), (1.0 * r, 1.0 * h), (0.86 * r, 1.0 * h), (0.6 * r, 0.985 * h), (0.3 * r, 0.96 * h)]
    V, F = sc.cap(*sc.lathe(prof, seg, wave), seg)
    q = np.hypot(V[:, 0], V[:, 1]) / r
    V[:, 2] += 0.03 * r * np.sin(np.arctan2(V[:, 1], V[:, 0]) * 5 + s) * q ** 2
    st.add("coral", V, F, at=at, yaw=rng.uniform(0, 6), tone=shades(hue, sc.step(q, 0.45, 1.05) * (0.45 + 0.5 * (V[:, 2] > 0.94 * h)) + 0.12 * np.abs(np.sin(np.arctan2(V[:, 1], V[:, 0]) * 12))), spread=0.04)


def brain(st, rng, at, r, hue):
    """A boulder coral, its maze of furrows in the colours."""
    V, F = sc.rock(rng, (r, r, r * 0.78), 4 if r > 0.9 else 3 if r > 0.30 else 2, 19, 0.03)
    q = np.abs(sc.fbm(V / r * 3.1 + rng.randrange(99), 2, 61))
    k = sc.step(q, 0.02, 0.16)
    n = V / np.linalg.norm(V, axis=1, keepdims=True)
    st.add("coral", V - n * (0.05 * r * (1 - k))[:, None], F, at=at, yaw=rng.uniform(0, 6), tone=shades(hue, 0.15 + 0.55 * k), spread=0.04)


def tubes(st, rng, at, h, hue, n=7):
    """Tube sponges: a cluster of open chimneys."""
    out, K, seg = [], [], 11 if h > 1.0 else 7
    for k in range(n):
        a, q = 2.4 * k, 0.17 * h * math.sqrt(k + 0.3)
        hh, r = h * rng.uniform(0.55, 1.0) * (1 - 0.04 * k), h * rng.uniform(0.085, 0.12)
        prof = [(0.7 * r, -0.1), (0.85 * r, 0.3 * hh), (1.0 * r, 0.7 * hh), (1.18 * r, 0.96 * hh), (1.12 * r, hh), (0.86 * r, 0.985 * hh), (0.66 * r, 0.80 * hh), (0.60 * r, 0.62 * hh)]
        V, F = sc.lathe(prof, seg, lambda A, q_, z, s=k: q_ * (1 + 0.05 * np.sin(3 * A + s + z * 9)))
        V, F = sc.cap(V, F, seg)
        V[:, 0] += q * math.cos(a) + 0.25 * V[:, 2] * math.cos(a) * (0.3 + 0.1 * k)
        V[:, 1] += q * math.sin(a) + 0.25 * V[:, 2] * math.sin(a) * (0.3 + 0.1 * k)
        out.append((V, F))
        ring = np.repeat(np.arange(len(prof)), seg)
        K.append(np.r_[np.array([0.0, 0.1, 0.3, 0.7, 1.0, 0.7, -0.0, -0.0])[ring], 0])
    V, F = sc.merge(*out)
    K = np.concatenate(K)
    C = shades(hue, K)
    st.add("coral", V, F, at=at, yaw=rng.uniform(0, 6), tone=C, spread=0.05)


def fan(st, rng, at, h, hue, yaw=None):
    """A sea fan: a net of branches in one plane."""
    out, K, deep = [], [], 4 if h > 1.3 else 3

    def limb(p, a, ln, r, depth):
        P, m = [np.array(p)], 2 if h > 1.0 and depth < 3 else 1
        for _ in range(m):
            a += rng.gauss(0, 0.16)
            P.append(P[-1] + np.array([math.sin(a), 0, math.cos(a)]) * ln / m + (0, rng.gauss(0, 0.012) * h, 0))
        V, F = sc.tube(P, np.linspace(r, r * 0.72, m + 1), 3 if depth > 1 else 4)
        out.append((V * 1.0, F))
        K.append(np.full(len(V), depth / deep))
        if depth < deep:
            for s in (-1, 1) if depth else (-1, 0, 1):
                limb(P[-1], a * 0.92 + s * rng.uniform(0.26, 0.46), ln * rng.uniform(0.66, 0.86), r * 0.68, depth + 1)
            if depth in (1, 2):
                limb(P[m - 1], a + rng.choice((-1, 1)) * rng.uniform(0.5, 0.8), ln * 0.6, r * 0.55, depth + 1)
    limb((0, 0, -0.08), rng.uniform(-0.1, 0.1), 0.26 * h, 0.040 * h, 0)
    V, F = sc.merge(*out)
    V[:, 1] += 0.10 * h * (V[:, 0] / h) ** 2 * 2
    st.add("coral", V, F, at=at, yaw=rng.uniform(0, 6) if yaw is None else yaw, tone=shades(hue, np.concatenate(K)), spread=0.05)


def growth(st, rng, x, y, z, s):
    """Something or other, about s high."""
    k, hue = rng.random(), rng.choice(("rose", "flame", "violet", "gold", "wine", "teal", "bone"))
    at = (x, y, z)
    if k < 0.34:
        staghorn(st, rng, at, s, hue)
    elif k < 0.50:
        table(st, rng, at, s * 0.62, s * 0.55, hue)
    elif k < 0.66:
        tubes(st, rng, at, s * 0.85, hue, 5)
    elif k < 0.84:
        fan(st, rng, at, s * 1.1, hue)
    else:
        brain(st, rng, at, s * 0.42, hue)


class Weed:
    """Everything soft: kelp, sea grass of the larger kind, tentacles. One mesh; uv.y is how far it gives (metres^0.5), uv.x its beat."""

    def __init__(self):
        self.V, self.F, self.C, self.UV = [], [], [], []

    def strip(self, P, W, side, c0, c1, give, beat, curl_=0.0):
        """A ribbon along P (n, 3), half widths W, across `side`; coloured c0 .. c1; give: per point."""
        n, k = len(self.V), len(P)
        for i in range(k):
            t = i / (k - 1)
            c = c0 * (1 - t) + c1 * t
            for s in (-1, 1):
                self.V.append(P[i] + side * s * W[i] + UP * curl_ * W[i])
                self.C.append(c * (0.86 if s < 0 else 1.0))
                self.UV.append((beat, give[i]))
        self.F += [[n + 2 * i, n + 2 * i + 1, n + 2 * i + 3, n + 2 * i + 2] for i in range(k - 1)]

    def kelp(self, rng, x, y, z, h, tone=1.0):
        """A tall one: a stalk, long leaves off it by turns with a small float at the foot of each."""
        c0, c1 = sc.rgb("#33521F") * tone, sc.rgb("#A8AE3E") * tone
        a0, beat = rng.uniform(0, 6.28), rng.random()
        if rng.random() < 0.55:                              # the strap kind: long blades straight from the foot
            for k in range(rng.randint(7, 10)):
                a, L = a0 + 2.4 * k, h * rng.uniform(0.45, 1.0)
                o, tw, T = np.array([math.cos(a), math.sin(a), 0]), rng.uniform(-1.2, 1.2), np.linspace(0, 1, 9)
                lean = rng.uniform(0.05, 0.22) * L
                P = [np.array((x, y, z)) + o * (0.10 + lean * t ** 1.5 + 0.12 * math.sin(t * 9 + k)) + UP * L * t * (1 - 0.06 * t) for t in T]
                w = (0.12 + 0.012 * L) * np.array([0.25, 0.85, 1.1, 0.95, 1.12, 0.98, 1.0, 0.72, 0.05]) * rng.uniform(0.8, 1.2)
                n = len(self.V)
                self.strip(P, w, np.array([-o[1], o[0], 0]), c0, c1 * rng.uniform(0.75, 1.1), (L * T) ** 0.5, beat + 0.03 * k, 0.30 * (-1) ** k)
                for i, t in enumerate(T):                    # (each turned a little on itself, its edges in waves)
                    m, e = P[i], (np.array([-o[1], o[0], 0]) * math.cos(tw * t) + o * math.sin(tw * t)) * w[i]
                    self.V[n + 2 * i], self.V[n + 2 * i + 1] = m - e + o * 0.05 * (-1) ** i, m + e - o * 0.05 * (-1) ** i
            return
        lean = np.array([math.cos(a0), math.sin(a0), 0]) * 0.10 * h
        stalk = lambda t: np.array((x, y, z)) + lean * t ** 1.6 + UP * h * t + np.array([math.sin(t * 7 + a0), math.cos(t * 6), 0]) * 0.03 * h * t      # noqa: E731
        T = np.linspace(0, 1, 9)
        side = np.array([-math.sin(a0), math.cos(a0), 0])
        self.strip([stalk(t) for t in T], 0.05 + 0 * T, side, c0, c0 * 1.4, (h * T) ** 0.5, beat)
        m = max(12, int(h * 3.2))
        for k in range(m):
            t = 0.06 + 0.92 * (k + rng.uniform(0, 0.6)) / m
            a, L = a0 + math.pi * k + 0.35 * (k // 2) + rng.uniform(-0.2, 0.2), rng.uniform(1.1, 1.8) * min(1.0, 0.5 + h / 16) * (1.15 - 0.45 * t)
            o, p = np.array([math.cos(a), math.sin(a), 0]), stalk(min(t, 1))
            q = np.linspace(0, 1, 5)
            P = [p + o * L * (0.70 * u - 0.12 * u * u) + UP * L * (0.95 * u - 0.55 * u * u) for u in q]
            give = (h * t + L * q) ** 0.5
            w = 0.155 * L ** 0.5 * np.array([0.25, 0.95, 1.05, 0.72, 0.04]) * (1.0 + 0.2 * rng.random())
            self.strip(P, w, np.cross(UP, o), c0 * 1.3, c1 * rng.uniform(0.8, 1.15), give, beat + 0.02 * k, 0.35 * (-1) ** k)

    def ribbon(self, rng, x, y, z, h, hues):
        """A blade of eel grass, waved along its edges."""
        c0, c1 = sc.rgb(hues[0]), sc.rgb(hues[1])
        a = rng.uniform(0, 6.28)
        o, T = np.array([math.cos(a), math.sin(a), 0]), np.linspace(0, 1, 7)
        P = [np.array((x, y, z)) + o * h * 0.28 * t * t + UP * h * t for t in T]
        self.strip(P, 0.055 * h ** 0.5 * np.array([0.7, 1.0, 1.05, 1.0, 0.85, 0.55, 0.04]), np.array([-o[1], o[0], 0]), c0, c1, (h * T) ** 0.5, rng.random(), 0.25)

    def anemone(self, rng, x, y, z, s, hues):
        c0, c1 = sc.rgb(hues[0]), sc.rgb(hues[1])
        for k in range(46):
            a, q = 2.39996 * k, math.sqrt((k + 0.5) / 46)
            o = np.array([math.cos(a), math.sin(a), 0])
            L, T = s * rng.uniform(0.55, 0.8), np.linspace(0, 1, 4)
            P = [np.array((x, y, z)) + o * s * 0.36 * q + (o * (0.25 + 0.75 * q) * t + UP * (1.15 - 0.75 * q) * t * (1 - 0.35 * q * t)) * L for t in T]
            side = np.array([-o[1], o[0], 0])
            for sd in (side, np.cross(side, UP + o * 0.3)):
                self.strip(P, 0.040 * s * np.array([1.0, 0.9, 0.8, 0.7]), sd / np.linalg.norm(sd), c0, c1, 0.75 * (s * T) ** 0.5, rng.random())

    def build(self):
        return raw("weed", self.V, self.F, np.array(self.C), self.UV, "#FFFFFF")


WEED = Weed()


def forest(st):
    """Kelp beyond the reef, some inside its foot; eel grass in clumps; anemones on the rocks."""
    rng = random.Random(77)
    for k in range(118):
        a = 2 * math.pi * (k + rng.uniform(-0.5, 0.5)) / 118
        r = rng.choice((25.6, 26.4, 31.0, 33.0, 36.0, 40.0)) + rng.uniform(-0.8, 0.8)
        if min(abs(math.remainder(a - g, 2 * math.pi)) for g in DIAG) < (0.17 if r < 28 else 0.05) or abs(math.remainder(a - math.pi / 2, 2 * math.pi)) < 0.40 and r < 38 or abs(math.remainder(a, 2 * math.pi)) < 0.42 and r < 28:
            continue
        x, y = r * math.cos(a), r * math.sin(a)
        WEED.kelp(rng, x, y, height(x, y) - 0.2 if r < 30 else 1.5, rng.uniform(5.0, 9.5) if r < 28 else rng.uniform(11, 20), rng.uniform(0.75, 1.1))
    for x, y, h in ((-3.4, -22.6, 5.0), (3.0, -23.0, 6.0), (0.2, -24.2, 7.0), (-1.8, -24.0, 4.2), (4.6, -21.6, 3.4), (-5.0, -21.2, 3.0), (9.6, -20.6, 4.4), (-10.2, -20.4, 4.0), (-22.6, 6.4, 5.0), (-23.0, -6.0, 5.4), (22.8, 7.6, 5.0), (22.6, -7.4, 4.6)):
        WEED.kelp(rng, x, y, height(x, y) - 0.1, h, rng.uniform(0.85, 1.1))
    spots = [(-11.6, 5.4), (-11.9, -5.2), (11.9, 5.6), (12.0, -5.4), (5.6, 12.6), (-5.7, 12.5), (5.4, -12.2), (-5.6, -12.3), (-15.2, 7.4), (-20.6, 7.6), (-21.5, -7.6), (9.3, 18.9), (-9.4, 18.8), (9.2, -19.6), (-9.6, -19.4), (21.4, 8.6), (21.6, -8.8), (-14.6, -7.2), (2.4, -20.4), (-2.6, -21.0), (3.6, -17.4), (-3.4, -16.6), (0.4, -23.2)]
    for x0, y0 in spots:
        for _ in range(rng.randint(9, 15)):
            x, y = x0 + rng.gauss(0, 0.45), y0 + rng.gauss(0, 0.45)
            if lane(x, y) > LANE + 0.35 and math.hypot(x, y) > COURT + 0.6:
                WEED.ribbon(rng, x, y, height(x, y) - 0.05, rng.uniform(0.6, 1.5), ("#2F6B4A", "#9BD07A") if (x0 + y0) % 2 < 1 else ("#7A3550", "#E08A9A"))


# ----------------------------------------------------------------------------------------
# the court
# ----------------------------------------------------------------------------------------

def fish(L=1.0):
    """The outline of a fish, nose to +x (counter-clockwise)."""
    t = np.linspace(0, 1, 12)
    body = 0.19 * np.sin(np.pi * t ** 0.62) ** 0.9 + 0.012
    x = 0.5 - 0.78 * t
    top = np.c_[x, body]
    tail = [(-0.50, 0.17), (-0.42, 0.0), (-0.50, -0.17)]
    return np.concatenate([top, tail, np.c_[x, -body][::-1]]) * L


def flat(st, mat, outline, at, yaw, z0, z1, **kw):
    P = np.asarray(outline, dtype=float)
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1))
    st.add(mat, *sc.prism(P if area > 0 else P[::-1], z0, z1, 0.003), at=at, yaw=yaw, spread=0, shade=False, **kw)


def court(st):
    rng = random.Random(29)
    bl.add_cyl(0, 0, COURT + 0.02, -0.3, 0.06, walkable=True)
    V, F = sc.lathe([(COURT + 0.03, -0.4), (COURT + 0.03, 0.010)], 80)
    st.add("slate", *sc.cap(V, F, 80), tone=0.5, spread=0)
    rings = (1.95, 2.80, 3.75, 4.95, 6.10, 7.05, 8.15, 9.18)
    for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
        dark = i in (1, 4)
        n, off = max(8, int(2 * math.pi * r1 / (0.92 if dark else 1.16))), rng.random()
        for k in range(n):
            a0, a1 = 2 * math.pi * (k + off) / n, 2 * math.pi * (k + 1 + off) / n
            paver(st, rng, "slate" if dark else "stone", r0, r1, a0, a1, 0.0, 0.060 + rng.uniform(-0.005, 0.004), 0.0 if dark else 0.10 + 0.04 * i)
    crest(st)
    for r in (1.95, 2.80, 3.75, 6.10, 7.05):
        st.add("brass", *sc.lathe([(r + 0.020, 0.040), (r + 0.014, 0.064), (r - 0.014, 0.064), (r - 0.020, 0.040)], 96), spread=0, shade=False)
    for k in range(18):                                      # the running wave
        a = 2 * math.pi * (k + 0.5) / 18
        out = np.array((math.cos(a), math.sin(a), 0))
        inlay(st, "brass", curl(0.86), out * 3.30 + UP * 0.061, a + math.pi / 2, 0.050, 0.007)
    for k in range(14):                                      # fish, one after the other round the outer ring
        a = 2 * math.pi * (k + 0.5) / 14
        out, s = np.array((math.cos(a), math.sin(a), 0)), 1.0 if k % 2 else 0.80
        flat(st, "brass", fish(1.15 * s), out * 6.57, a + math.pi / 2, 0.05, 0.066)
        flat(st, "nacre", fish(0.92 * s), out * 6.57, a + math.pi / 2, 0.05, 0.069)
        flat(st, "slate", sc.sector(0, 0.032, 0, 2 * math.pi, 8)[:-2], out * 6.57 + np.array((-out[1], out[0], 0)) * 0.30 * s + out * 0.03, 0, 0.05, 0.071)
    # sand the sea has brought in over the edge
    for k in range(9):
        a, r, s = rng.uniform(0, 6.28), rng.uniform(8.5, 9.3), rng.uniform(0.7, 1.5)
        q = r * math.cos(a), r * math.sin(a)
        if lane(*q) < LANE + 0.4:
            continue
        V, F = sc.lathe([(1.0, -0.02), (0.72, 0.030), (0.35, 0.055)], 18, lambda A, q_, z, k=k: q_ * (1 + 0.22 * np.sin(2 * A + k) + 0.12 * np.sin(5 * A + 2 * k)))
        V, F = sc.cap(V, F, 18)
        st.add("ground", V * (s, s * 0.6, 1), F, at=(*q, 0.056), yaw=a + math.pi / 2, tone=sc.rgb(PAINT["sand"]) / sc.lin(sc.LEVELS["sand"]), spread=0.02, shade=False)


def crest(st):
    """A scallop let into the middle of the floor: ribs of mother-of-pearl and rose marble in a ring of waves, a pearl at the hinge."""
    z = 0.060
    V, F = sc.lathe([(1.94, 0.0), (1.94, z - 0.010), (1.928, z)], 72)
    st.add("slate", *sc.cap(V, F, 72), tone=0.92, spread=0)
    for r0, r1 in ((1.80, 1.86), (1.72, 1.742)):
        st.add("brass", *sc.lathe([(r1, 0.0), (r1, z + 0.002), (r1 - 0.004, z + 0.005), (r0 + 0.004, z + 0.005), (r0, z + 0.002), (r0, 0.0)], 72), spread=0, shade=False)
    hinge, n, wide = np.array((0.0, -1.12)), 11, 1.16
    edge = lambda a: 2.36 * (0.80 + 0.20 * math.cos(a * 1.1))                              # noqa: E731
    for k in range(n):                                       # one rib each, its end round
        a0, a1 = -wide + 2 * wide * k / n, -wide + 2 * wide * (k + 1) / n
        am, L = (a0 + a1) / 2, edge((a0 + a1) / 2)
        P = [hinge + 0.34 * np.array((math.sin(a), math.cos(a))) for a in (a1, am, a0)]
        for t in np.linspace(-1, 1, 7):
            a, r = am + (a1 - a0) / 2 * t, L * (1 - 0.055 * t * t)
            P.append(hinge + r * np.array((math.sin(a), math.cos(a))))
        P = np.array(P)
        c = P.mean(0)
        flat(st, "brass", P, (0, 0, 0), 0, z - 0.004, z + 0.006)
        flat(st, "nacre" if k % 2 == 0 else "rose", c + (P - c) * (0.90, 0.955), (0, 0, 0), 0, z - 0.004, z + 0.011)
    for s in (-1, 1):                                        # the ears of the shell
        P = np.array([(0.05, -1.36), (0.66, -1.36), (0.50, -0.98), (0.26, -0.86)]) * (s, 1)
        flat(st, "brass", P, (0, 0, 0), 0, z - 0.004, z + 0.006)
        c = P.mean(0)
        flat(st, "nacre", c + (P - c) * 0.80, (0, 0, 0), 0, z - 0.004, z + 0.010)
    V, F = sc.lathe([(0.24, 0.0), (0.24, z + 0.018), (0.205, z + 0.026)], 28)
    st.add("brass", *sc.cap(V, F, 28), at=(*hinge, 0), spread=0, shade=False)
    V, F = sc.lathe([(0.18 * math.cos(t), z + 0.026 + 0.06 * math.sin(t)) for t in np.linspace(0, 1.45, 6)], 22)
    st.add("pearl", *sc.cap(V, F, 22), at=(*hinge, 0), spread=0, shade=False)


def currents(st):
    """The ways of the water, marked in the ground: kerbs either side with runes in them that light when it is about to come."""
    rng = random.Random(8)
    for a in DIAG:
        d, n = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
        for s in (-1, 1):
            t, k = 3.9, 0
            while t < GATE - 1.6:
                p = d * t + n * s * LANE
                inside = math.hypot(p[0], p[1]) < COURT - 0.35
                if not inside and math.hypot(p[0], p[1]) < COURT + 0.4:
                    t += 0.62
                    continue
                z = 0.060 if inside else height(p[0], p[1]) + 0.050
                if not inside:
                    st.add("slate", *sc.block(rng, (0.34, 0.15, 0.13), 0.02, 0), at=p + UP * (z - 0.13), yaw=a + rng.uniform(-0.03, 0.03), tone=rng.uniform(0.85, 1.05), soil=0.05)
                P = np.array([(-0.20, 0), (-0.08, -0.040), (0.08, -0.040), (0.20, 0), (0.08, 0.040), (-0.08, 0.040)]) if k % 2 else np.array([(-0.10, 0), (0, -0.075), (0.10, 0), (0, 0.075)])
                if inside:
                    flat(st, "brass", P * 1.32, p, a, z - 0.01, z + 0.004)
                flat(st, "rune_tide", P, p, a, z - 0.01, z + 0.008)
                t, k = t + (0.62 if inside else 0.76), k + 1
        # the stone that parts it: a keel, sharp at both ends
        p = d * KEEL
        z = height(p[0], p[1])
        q = np.linspace(-1, 1, 11)
        half = lambda w, l: np.concatenate([np.c_[q * l, -w * (1 - np.abs(q) ** 1.8)], np.c_[q[::-1] * l, w * (1 - np.abs(q[::-1]) ** 1.8)][1:-1]])      # noqa: E731
        st.add("stone", *sc.prism(half(0.78, 1.72), -0.2, 0.22, 0.05), at=p + UP * z, yaw=a, tone=0.86, soil=0.2)
        st.add("stone", *sc.prism(half(0.56, 1.38), 0.2, 1.62, 0.05), at=p + UP * z, yaw=a, tone=0.97, soil=0.3)
        for zz, w in ((0.42, 0.045), (1.42, 0.06)):
            st.add("brass", *sc.prism(half(0.575, 1.405), zz - w, zz + w, 0.01), at=p + UP * z, yaw=a, spread=0)
        st.add("stone", *sc.prism(half(0.64, 1.50), 1.60, 1.78, 0.05), at=p + UP * z, yaw=a, tone=0.90)
        st.add("stone", *sc.prism(half(0.30, 0.95), 1.76, 1.92, 0.08), at=p + UP * z, yaw=a, tone=0.95)
        for s in (-1, 1):                                    # a wave rolling up each cheek, and the rune in it
            R = np.stack([d * s, -n * s, UP], 1)             # (its face outward)
            for u, k, m in ((0.0, 0.62, "rune_tide"), (-0.66, 0.36, "brass"), (0.62, 0.36, "brass")):
                y = 0.56 * (1 - abs(u / 1.38) ** 1.8) + 0.012
                st.add(m, *sc.ribbon(curl(k), 0.050, 0.012), at=p + UP * (z + 0.92) + n * (-s) * -1 * y * (1 if s > 0 else 1) * s * 1.0 + d * s * u, rot=R, spread=0, shade=False)
        for u, r in ((0.0, 0.52), (0.62, 0.40), (-0.62, 0.40)):
            q_ = p + d * u
            bl.add_cyl(q_[0], q_[1], r, z - 0.3, z + 1.9)


def capital(st, rng, at, h, tone, r=0.36):
    """A capital like an opening shell: ribs that flare under a square slab."""
    seg = 40
    wave = lambda A, q, z: q * (1 + 0.055 * (np.abs(np.cos(A * 5)) - 0.6) * (z > h + 0.10) * (z < h + 0.52))        # noqa: E731
    st.add("stone", *sc.lathe([(r, h), (r + 0.030, h + 0.012), (r + 0.030, h + 0.045), (r + 0.005, h + 0.06), (r + 0.01, h + 0.12), (r + 0.05, h + 0.26), (r + 0.13, h + 0.39), (r + 0.22, h + 0.47), (r + 0.20, h + 0.52), (0.2, h + 0.53)], seg, wave), at=at, tone=tone, spread=0.02)
    st.add("brass", *sc.lathe([(r + 0.012, h + 0.062), (r + 0.045, h + 0.075), (r + 0.045, h + 0.105), (r + 0.012, h + 0.118)], 32), at=at, spread=0)


def colonnade(st):
    """Eight pairs of columns round the court, beams across those that still stand."""
    rng = random.Random(7)
    R, H = 11.5, 4.5
    whole = {0: 1, 1: 0, 2: 1, 3: 1, 4: 0, 5: 1, 6: 0, 7: 0}                                   # (by eighths: E+, N-E .. going round)
    for e in range(8):
        k, side = e // 2, 1 if e % 2 == 0 else -1
        base = k * math.pi / 2 + (0 if side > 0 else math.pi / 2)
        A = [base + side * math.radians(q) for q in (13.5, 28.5)]
        tops = []
        for j, a in enumerate(A):
            p = np.array([R * math.cos(a), R * math.sin(a), 0.0])
            z = height(p[0], p[1]) - 0.04
            p[2] = z
            stands = whole[e] or j == 1 and e == 4
            h = H - 0.53 - z if stands else rng.uniform(1.3, 2.7)
            tone = rng.uniform(0.86, 1.0)
            bl.add_cyl(p[0], p[1], 0.50, z - 0.3, z + h + 0.5)
            st.add("stone", *sc.block(rng, (0.58, 0.58, 0.16), 0.03, 1), at=p + UP * 0.10, yaw=a, tone=tone, soil=0.25)
            st.add("stone", *sc.lathe([(0.46, 0.25), (0.535, 0.27), (0.555, 0.32), (0.535, 0.37), (0.475, 0.39), (0.465, 0.41), (0.50, 0.435), (0.49, 0.475), (0.435, 0.49)], 26), at=p, tone=tone)
            st.add("stone", *sc.shaft(rng, h - 0.48, 0.42, 0.355, 14, 2 if not stands else 3, not stands), at=p + UP * 0.48, tone=tone)
            if stands:
                capital(st, rng, p, h, tone)
                st.add("stone", *sc.block(rng, (0.62, 0.62, 0.085), 0.022, 1), at=p + UP * (h + 0.60), yaw=a, tone=tone)
                tops.append(p + UP * (h + 0.685))
            else:
                for _ in range(2):                           # drums that rolled off
                    b, d = rng.uniform(-0.9, 0.9) + a, rng.uniform(1.0, 1.9)
                    q = p + (d * math.cos(b), d * math.sin(b), 0)
                    if lane(q[0], q[1]) < LANE + 0.5:
                        continue
                    V, F = sc.shaft(rng, rng.uniform(0.4, 0.85), 0.38, 0.37, 14, 1, True)
                    V, F = sc.cap(V, F, 42, last=False)
                    Q = np.array(Matrix.Rotation(rng.uniform(0, 6.28), 3, "Z") @ Matrix.Rotation(math.pi / 2 - rng.uniform(0.03, 0.12), 3, "Y"))
                    st.add("stone", V, F, at=(q[0], q[1], height(q[0], q[1]) + 0.28), rot=Q, tone=tone, soil=0.3)
            barnacles(st, rng, p, 0.43, 0.6, min(h, 2.4), 16)
            if rng.random() < 0.75:
                b = a + rng.uniform(-2.2, 2.2)
                growth(st, rng, p[0] + 0.72 * math.cos(b), p[1] + 0.72 * math.sin(b), height(p[0], p[1]) - 0.02, rng.uniform(0.35, 0.7))
        if len(tops) == 2:                                   # the beam: three courses, a frieze of waves
            a_, b_ = tops
            d = (b_ - a_) / np.linalg.norm(b_ - a_)
            out = np.array([d[1], -d[0], 0])
            if out @ a_ < 0:
                out = -out
            a_, b_ = a_ - d * 0.55, b_ + d * 0.55
            L = np.linalg.norm(b_ - a_)
            mid, yaw = (a_ + b_) / 2, math.atan2(d[1], d[0])
            for w, hh, zz in ((0.40, 0.155, 0.155), (0.36, 0.17, 0.48), (0.47, 0.08, 0.73), (0.54, 0.05, 0.86)):
                m = 3 if hh > 0.1 else 2
                for i in range(m):
                    st.add("stone", *sc.block(rng, (L / 2 / m - 0.004, w, hh), 0.022, 1 if rng.random() < 0.5 else 0), at=mid + d * L * ((i + 0.5) / m - 0.5) + UP * zz, yaw=yaw, tone=rng.uniform(0.86, 1.0))
            for s in (-1, 1):
                Rm = np.stack([d * s, np.cross(UP, d * s), UP], 1)
                for i in range(5):
                    st.add("brass", *sc.ribbon(curl(0.36, 9, 1.1), 0.030, 0.010), at=mid + d * L * ((i + 0.5) / 5 - 0.5) * 0.94 + UP * 0.47 - Rm[:, 1] * 0.366, rot=Rm, spread=0, shade=False)
            for _ in range(3):
                u = rng.uniform(-0.45, 0.45)
                growth(st, rng, *(mid + d * L * u + UP * 0.86), rng.uniform(0.25, 0.5))
            for i in range(5):                               # weed hanging off it, swaying
                u = rng.uniform(-0.48, 0.48)
                q = mid + d * L * u + UP * 0.10 + out * 0.42 * rng.choice((-1, 1))
                T = np.linspace(0, 1, 5)
                ln = rng.uniform(0.6, 1.5)
                WEED.strip([q - UP * ln * t for t in T], 0.07 * np.array([1, 1.1, 1.0, 0.8, 0.1]), d, sc.rgb("#3C6B46"), sc.rgb("#8FB65E"), 0.7 * (ln * T) ** 0.5, rng.random())


def barnacles(st, rng, p, r, z0, z1, n):
    """White cones in patches on a round thing."""
    out = []
    a0, c0 = rng.uniform(0, 6.28), rng.uniform(z0, z1)
    for _ in range(n):
        a, z, s = a0 + rng.gauss(0, 0.45), c0 + rng.gauss(0, 0.22), rng.uniform(0.018, 0.045)
        if z < z0 or z > z1:
            continue
        V, F = sc.lathe([(1.3 * s, 0), (0.75 * s, 1.1 * s), (0.45 * s, 1.0 * s)], 6)
        V, F = sc.cap(V, F, 6, bump=-0.5 * s)
        o = np.array([math.cos(a), math.sin(a), 0])
        R = np.stack([np.cross(UP, o), UP, o], 1)
        out.append((V @ R.T + p + o * (r - 0.02) + UP * z, F))
    if out:
        st.add("shellwork", *sc.merge(*out), spread=0.05, shade=False)


def paths(st):
    """Flags along the four ways, broken up and half under sand."""
    rng = random.Random(11)
    for k, far in enumerate((13.4, 14.6, 13.6, 21.4)):
        a = k * math.pi / 2
        d, s = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        P = np.array([(t + rng.uniform(-0.22, 0.22), v + rng.uniform(-0.18, 0.18)) for i, t in enumerate(np.arange(8.9, far + 1, 0.72)) for v in np.arange(-1.85, 1.9, 0.76) + 0.38 * (i % 2)])
        for Q in sc.paving(P, (COURT + 0.10, -2.0, far, 2.0), 0.05):
            c = Q.mean(0)
            gone = smooth(COURT + 1, 22, c[0]) * 0.55
            if abs(c[1]) - 1.35 - 0.25 * math.sin(c[0] * 1.7 + k) > 0 or rng.random() < gone:
                continue
            W = np.array([d * u + s * v for u, v in Q])
            z = [height(*p) + 0.036 + rng.uniform(-0.012, 0.008) for p in W]
            m = min(z)
            st.add("stone", *sc.prism(W, m - 0.12, m, 0.016, np.array(z) - m), tone=rng.uniform(0.74, 0.96), soil=0.05)


def gates(st):
    """Four rings of carved stone in the reef; what stands in them is water (material "tidegate": tide.js)."""
    rng = random.Random(19)
    r0, r1, zc = 2.35, 3.15, 1.95
    disks = [[], [], [], []]
    for k, a in enumerate(DIAG):
        o = np.array((math.cos(a), math.sin(a), 0))
        s = np.array((-math.sin(a), math.cos(a), 0))
        c = o * GATE + UP * zc
        R = np.stack([s, UP, o], 1)                          # (ring drawn in x-y, its axis outward)
        n = 16
        for i in range(n):                                   # voussoirs
            b0, b1 = 2 * math.pi * i / n + 0.012, 2 * math.pi * (i + 1) / n - 0.012
            if math.sin((b0 + b1) / 2) * r1 < -zc - 0.4:
                continue
            key = i % 4 == 0 and False
            V, F = sc.prism(sc.sector(r0 + 0.02, r1 + (0.12 if key else 0) + rng.uniform(-0.03, 0.05), b0, b1, 4), -0.55, 0.55, 0.05)
            V2 = V * (1, 1, -1)
            st.add("stone", V, F, at=c, rot=R, tone=rng.uniform(0.84, 1.0), soil=0.4)
            st.add("stone", V2, [q[::-1] for q in F], at=c, rot=R, tone=rng.uniform(0.84, 1.0), soil=0.4)
        for zz in (-0.57, 0.57):                             # brass hoops, and runes between them on the court side
            for q0, q1 in ((r0 + 0.02, r0 + 0.09), (r1 - 0.16, r1 - 0.10)):
                V, F = sc.lathe([(q1, zz - 0.02), (q1, zz + 0.02), (q0, zz + 0.02), (q0, zz - 0.02), (q1, zz - 0.02)], 48)
                st.add("brass", V, F, at=c, rot=R, spread=0, shade=False)
        for i in range(12):
            b = 2 * math.pi * (i + 0.5) / 12
            p = c + (s * math.cos(b) + UP * math.sin(b)) * (r0 + r1) / 2 - o * 0.556
            if p[2] < height(p[0], p[1]) + 0.2:
                continue
            up = s * math.cos(b) + UP * math.sin(b)
            Rm = np.stack([np.cross(up, -o) * -1, o, up], 1)
            if np.linalg.det(Rm) < 0:
                Rm[:, 0] *= -1
            for stroke in sc.GLYPHS[i % len(sc.GLYPHS)]:
                st.add("rune_tide", *sc.ribbon(np.array(stroke, dtype=float) * 0.40, 0.045, 0.012), at=p, rot=Rm, spread=0, shade=False)
        V, F = valve(1.15, 9, 0.24)                          # a shell on the crown of it
        Rm = np.stack([s, UP, o * 1.0], 1)
        st.add("nacre", V, F, at=c + UP * (r1 - 0.25) - o * 0.62, rot=np.stack([s, UP, -o], 1) if np.linalg.det(np.stack([s, UP, -o], 1)) > 0 else np.stack([-s, UP, -o], 1), tone=shell_tone(V, 1.15), spread=0)
        bl.add_box(c[0], c[1], 0.62, 3.2, a, -0.5, 5.6)
        m = 40
        q = np.concatenate([[(0.0, 0.0)], [(t * r0 * math.cos(b), t * r0 * math.sin(b)) for t in (0.33, 0.66, 1.02) for b in np.linspace(0, 2 * np.pi, m, endpoint=False)]])
        W = c + q[:, :1] * s + q[:, 1:] * UP + o * 0.05
        disks[k] = (W, [[0, 1 + i, 1 + (i + 1) % m] for i in range(m)] + [[1 + j * m + i, 1 + (j + 1) * m + i, 1 + (j + 1) * m + (i + 1) % m, 1 + j * m + (i + 1) % m] for j in range(2) for i in range(m)], q / r0)
        for sd in (-1, 1):                                   # rocks heaped against its shoulders, a lamp before each
            for j in range(4):
                q_ = o * (GATE + rng.uniform(-0.2, 1.5)) + s * sd * (3.4 + 0.9 * j + rng.uniform(0, 0.4))
                w = rng.uniform(0.8, 1.4) * (1.15 - 0.12 * j)
                V, F = sc.rock(rng, (w, w * 0.9, w * rng.uniform(1.0, 1.7)), 3, 13, 0.09)
                st.add("rock", V, F, at=(q_[0], q_[1], height(q_[0], q_[1]) + 0.3 * w), yaw=rng.uniform(0, 6), tone=crust(V + j * 7 + k, 0.55), soil=0.2)
                if j < 3 and rng.random() < 0.8:
                    growth(st, rng, q_[0] - o[0] * 0.4 * w, q_[1] - o[1] * 0.4 * w, height(q_[0], q_[1]) + 1.05 * w, rng.uniform(0.5, 0.95))
            q_ = o * (GATE - 1.4) + s * sd * 3.35
            lamp(st, q_[0], q_[1], 1.5)
    V, F, C, UV, n = [], [], [], [], 0
    for k, (W, G, q) in enumerate(disks):
        V += list(W)
        F += [[i + n for i in f] for f in G]
        C += [(k / 4 + 0.05, 0, 0)] * len(W)
        UV += list(q * 0.5 + 0.5)
        n += len(W)
    return raw("tidegate", V, F, C, UV, "#3FB6C8")


def lamp(st, x, y, h=1.6, solid=True):
    """A pearl in a claw of bronze on a twisted stem."""
    z = height(x, y)
    if solid:
        bl.add_cyl(x, y, 0.17, z - 0.2, z + h + 0.25)
    at = (x, y, z)
    q = np.linspace(0, 1, 14)
    st.add("bronze", *sc.cap(*sc.lathe([(0.24, -0.1), (0.24, 0.05), (0.15, 0.10), (0.08, 0.16), (0.055, 0.22)], 12), 12), at=at, spread=0.02, soil=0.05)
    for k in range(3):
        a = 2 * math.pi * k / 3 + q * 5.0
        P = np.c_[0.040 * np.cos(a), 0.040 * np.sin(a), 0.14 + (h - 0.14) * q]
        st.add("bronze", *sc.tube(P, 0.034, 6), at=at, spread=0.02)
        b = 2 * math.pi * k / 3
        o = np.array((math.cos(b), math.sin(b), 0))
        P = [o * u + UP * w for u, w in ((0.03, h - 0.02), (0.13, h + 0.02), (0.185, h + 0.12), (0.17, h + 0.22), (0.13, h + 0.27))]
        st.add("bronze", *sc.tube(P, np.linspace(0.028, 0.008, 5), 6), at=at, spread=0.02)
    V, F = sc.lathe([(0.145 * math.cos(t), h + 0.15 + 0.145 * math.sin(t)) for t in np.linspace(-1.5, 1.5, 9)], 14)
    st.add("glow_pearl", *sc.cap(V, F, 14), at=at, spread=0, shade=False)


# ----------------------------------------------------------------------------------------
# shells
# ----------------------------------------------------------------------------------------

def valve(R, ribs=11, depth=0.22, wide=1.15, nr=11, per=5, thick=0.035, rib=0.030):
    """A scallop: hinge at the origin, opening to +y in the x-y plane, bulging to +z, hollow behind."""
    A = np.linspace(-wide, wide, ribs * per + 1)
    U = np.linspace(0.04, 1, nr) ** 0.85
    w = np.cos(np.linspace(-np.pi, np.pi * (2 * ribs - 1), len(A)))                          # (+1 on the back of a rib)
    top, low = [], []
    for u in U:
        r = R * u * (0.80 + 0.20 * np.cos(A * 1.1)) * (1 + 0.018 * w * u ** 3)
        dome = depth * R * math.sin(math.pi * min(1, u ** 0.72 * 0.97)) ** 0.85 * (1 - 0.70 * np.abs(A / wide) ** 2.4)
        z = dome + rib * R * u ** 0.8 * (np.abs(w + 1) / 2) ** 0.7 + 0.004 * R * math.sin(u * 60)
        P = np.c_[r * np.sin(A), r * np.cos(A), z]
        top.append(P)
        low.append(P - (0, 0, thick * R * (1.1 - 0.7 * u)))
    m, V = len(A), np.concatenate(top + low)
    F = []
    for j in range(nr - 1):
        for i in range(m - 1):
            F.append([(j + 1) * m + i, j * m + i, j * m + i + 1, (j + 1) * m + i + 1])
            F.append([(nr + j) * m + i, (nr + j + 1) * m + i, (nr + j + 1) * m + i + 1, (nr + j) * m + i + 1])
    lip, lo = (nr - 1) * m, (2 * nr - 1) * m
    F += [[lip + i, lip + i + 1, lo + i + 1, lo + i] for i in range(m - 1)]
    for j in range(nr - 1):                                  # its straight sides
        a, b = j * m, (j + 1) * m
        F.append([a, b, nr * m + b, nr * m + a])
        F.append([b + m - 1, a + m - 1, nr * m + a + m - 1, nr * m + b + m - 1])
    ears = []
    for s in (-1, 1):
        P = np.array([(0.02, -0.03), (0.30, -0.03), (0.25, 0.09), (0.20, 0.17), (0.06, 0.13)]) * R * (s, 1)
        ears.append(sc.prism(P if s > 0 else P[::-1], -0.02 * R, 0.035 * R, 0.008 * R))
    return sc.merge((V, F), *ears)


def shell_tone(V, R, old=0.0):
    """Rose at the hinge, cream, then bands of coral towards the lip."""
    r = np.hypot(V[:, 0], V[:, 1]) / R
    a = np.arctan2(V[:, 0], V[:, 1])
    c = [sc.rgb(k) for k in ("#E59AA0", "#FBE9DC", "#F4B79C", "#FFF4E6")]
    k = sc.step(r, 0.05, 0.45)[:, None]
    C = c[0] * (1 - k) + c[1] * k
    band = 0.5 + 0.5 * np.sin(r * 24 + 0.8 * np.sin(a * 3))
    q = (sc.step(band, 0.45, 0.9) * sc.step(r, 0.35, 0.95) * 0.75)[:, None]
    C = C * (1 - q) + c[2] * q
    e = sc.step(r, 0.93, 0.99)[:, None]
    C = C * (1 - e) + c[3] * e
    if old:
        n = (sc.step(sc.fbm(V * 1.1, 3, 33), 0.12, 0.40) * old)[:, None]
        C = C * (1 - n) + sc.rgb("#7FA08A") * n
    return C


def giant(R, folds=5, up=1):
    """Half a giant clam: hinge at the origin, opening to -y, a bowl below z = 0 (up: the lid, the same turned over), its lip in great waves."""
    n, m, wide = 13, folds * 10 + 1, 1.42
    A = np.linspace(-wide, wide, m)
    w = np.cos((A / wide) * np.pi * folds)
    fade = np.clip(1.25 - np.abs(A / wide) ** 3, 0, 1)
    out, inn = [], []
    for u in np.linspace(0.05, 1, n):
        r = R * u * (0.86 + 0.14 * np.cos(A * 1.3)) * (1 + 0.075 * w * up * u ** 2 * fade)
        x, y = 1.12 * r * np.sin(A), -r * np.cos(A)
        bowl = -0.40 * R * math.sin(math.pi * u ** 0.62 * 0.985) ** 0.8 * (1 - 0.45 * np.abs(A / wide) ** 3)
        z = bowl + 0.135 * R * w * up * u ** 1.8 * fade
        scale = 0.018 * R * abs(math.sin(u * 17)) * u        # the frills across the ribs outside
        out.append(np.c_[x, y, z - scale])
        inn.append(np.c_[x * 0.985, y * 0.985, z + 0.055 * R * (1.2 - u)])
    V = np.concatenate(out + inn) * (1, 1, up)
    F = []
    for j in range(n - 1):
        for i in range(m - 1):
            F.append([j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1])
            F.append([(n + j + 1) * m + i, (n + j) * m + i, (n + j) * m + i + 1, (n + j + 1) * m + i + 1])
    a, b = (n - 1) * m, (2 * n - 1) * m
    F += [[a + i + 1, a + i, b + i, b + i + 1] for i in range(m - 1)]
    F += [[j * m, n * m + j * m, n * m + (j + 1) * m, (j + 1) * m] for j in range(n - 1)] + [[(j + 1) * m - 1, (j + 2) * m - 1, n * m + (j + 2) * m - 1, n * m + (j + 1) * m - 1] for j in range(n - 1)]
    inside = np.r_[np.zeros(n * m), np.ones(n * m)]
    u = np.tile(np.repeat(np.linspace(0.05, 1, n), m), 2)
    if up < 0:
        F = [q[::-1] for q in F]
    # x mirrored winding: opening to -y
    return V, [q[::-1] for q in F], inside, u


def mantle(R, folds=5):
    """The soft lip of the living clam, ruffled, in peacock colours."""
    n, m, wide = 6, folds * 14 + 1, 1.34
    A = np.linspace(-wide, wide, m)
    w = np.cos((A / wide) * np.pi * folds)
    V, C = [], []
    cols = [sc.rgb(c) for c in ("#12305C", "#1C7FA8", "#38D6C2", "#7A4FD0", "#F2A7E8", "#FBE3F6")]
    for j, u in enumerate(np.linspace(0, 1, n)):
        r = R * (0.60 + 0.42 * u) * (0.86 + 0.14 * np.cos(A * 1.3)) * (1 + 0.06 * w * u)
        z = R * (-0.16 + 0.20 * math.sin(u * 2.2)) + 0.125 * R * w * u ** 1.5 + 0.030 * R * u * np.sin(A * 47) + 0.02 * R * np.sin(A * 31 + 2) * u
        V.append(np.c_[1.12 * r * np.sin(A), -r * np.cos(A), z])
        spot = (np.sin(A * 60 + j * 2.1) * np.sin(A * 23 + j) > 0.45)[:, None]
        C.append(np.where(spot, cols[2] if j < 4 else cols[4], cols[j]) * np.ones((m, 1)))
    F = [[j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1] for j in range(n - 1) for i in range(m - 1)]
    return np.concatenate(V), F, np.concatenate(C)


def conch(turns=4.2, n=17, m=14):
    """A whelk about 1 m long lying along +x, its mouth to -y; as V, F, colours."""
    T = np.linspace(0, 1, int(turns * n) + 1)
    V, C = [], []
    k = 0.052
    B = np.linspace(0, 2 * np.pi, m, endpoint=False)
    for t in T:
        th = 2 * np.pi * turns * t
        g = math.exp((t - 1) * turns * 2 * np.pi * k * 1.6)
        lip = 1 + 0.45 * smooth(0.93, 1.0, t)
        r, c, x = 0.215 * g * lip, 0.17 * g, 0.95 - 0.80 * g
        o = np.array((0, math.cos(th), math.sin(th)))
        ridge = 1 + 0.10 * (np.cos(B - 0.6) > 0.80) * abs(math.sin(th * 3.5))
        V.append(np.array((x, 0, 0)) + o * c + (r * ridge * np.cos(B))[:, None] * o + (r * 1.28 * np.sin(B))[:, None] * np.array((1.0, 0, 0)))
        a, b = sc.rgb("#F6E3C8"), sc.rgb("#D98A62")
        q = (0.5 + 0.5 * np.sin(B * 3 + 0.6)) ** 2 * 0.8
        C.append(a * (1 - q[:, None]) + b * q[:, None])
    F = [[j * m + i, (j + 1) * m + i, (j + 1) * m + (i + 1) % m, j * m + (i + 1) % m] for j in range(len(T) - 1) for i in range(m)]
    mouth = V[-1].mean(0) - np.array((0, math.sin(2 * np.pi * turns) * 0, 0))
    e, n0 = (len(T) - 1) * m, len(T) * m
    V += [mouth + (V[-1] - mouth) * 0.80 - 0.02, (mouth + (V[-1] - mouth) * 0.55) * 1.0]
    C += [np.repeat(sc.rgb("#F2A79A")[None], m, 0), np.repeat(sc.rgb("#8A3A42")[None], m, 0)]
    for r0, r1 in ((e, n0), (n0, n0 + m)):
        F += [[r0 + i, r1 + i, r1 + (i + 1) % m, r0 + (i + 1) % m] for i in range(m)]
    F.append([n0 + m + i for i in range(m)])
    return np.concatenate(V), F, np.concatenate(C)


# ----------------------------------------------------------------------------------------
# north: the pearl
# ----------------------------------------------------------------------------------------

def north(st):
    rng = random.Random(23)
    x0, y0 = DAIS
    last = 0.0
    for i, (r, h) in enumerate(STEPS):                       # round steps, cut stones with a brass line on each edge
        bl.add_cyl(x0, y0, r, h - 0.7, h, walkable=True)
        n = int(2 * math.pi * r / 1.25)
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            if math.sin((a0 + a1) / 2) > 0.72:
                continue
            P = sc.sector(r - 1.05, r + rng.uniform(-0.012, 0.012), a0 + 0.004, a1 - 0.004, 3)
            st.add("stone", *sc.prism(P, last - 0.35 if i == 0 else last - 0.02, h, 0.028), at=(x0, y0, 0), tone=rng.uniform(0.86, 1.0), soil=0.12 if i == 0 else 0.03)
        st.add("brass", *sc.lathe([(r - 0.16, h - 0.01), (r - 0.16, h + 0.005), (r - 0.20, h + 0.005), (r - 0.20, h - 0.01)], 96), at=(x0, y0, 0), spread=0, shade=False)
        last = h
    r, h = STEPS[-1]
    n = 18
    for q0, q1, mat in ((3.4, r - 1.0, "slate"), (0.0, 3.4, "stone")):
        for k in range(n):
            P = sc.sector(max(q0, 0.5), q1 - 0.01, 2 * math.pi * k / n + 0.004, 2 * math.pi * (k + 1) / n - 0.004, 2)
            st.add(mat, *sc.prism(P, h - 0.1, h - 0.004, 0.012), at=(x0, y0, 0), tone=rng.uniform(0.86, 1.02))
    for k in range(26):                                      # waves round the top
        a = 2 * math.pi * (k + 0.5) / 26
        if math.sin(a) < 0.62:
            out = np.array((math.cos(a), math.sin(a), 0))
            inlay(st, "brass", curl(0.72), np.array((x0, y0, h)) + out * 4.02, a + math.pi / 2, 0.045, 0.006)
    # the fan of shell behind
    R = 8.6
    V, F = valve(R, 15, 0.16, 1.02, 15, 6, 0.018, 0.026)
    lean = 0.16
    up = np.array((0, math.sin(lean), math.cos(lean)))
    ax = np.stack([(-1.0, 0, 0), up, np.cross((-1.0, 0, 0), up)], 1)
    st.add("nacre", V, F, at=(0, 26.3, 0.35), rot=ax, tone=shell_tone(V, R, 0.45), spread=0, bury=False)
    bl.add_box(0, 27.3, 7.6, 0.9, 0, -0.5, 8.0)
    for s in (-1, 1):                                        # great whorls of stone at its foot
        P = np.array(curl(2.3, 17, 1.2)) * (s, 1)
        q = np.c_[P[:, 0] - 0.0, 0 * P[:, 0], P[:, 1]] + np.array((s * -0.0, 0, 0))
        st.add("bronze", *sc.tube(np.array((s * 4.15, 25.4, 1.42)) + q * (1, 1, 1), np.linspace(0.30, 0.17, len(q)), 9), spread=0.02, soil=0.2)
        for k in range(4):
            growth(st, rng, s * rng.uniform(3.4, 7.6), 25.5 + rng.uniform(-0.5, 0.7), 0.8 if k < 2 else 0.35, rng.uniform(0.6, 1.3))
    # the clam and its pearl
    R, at = 3.0, np.array((0, 23.6, h + 1.02))
    V, F, inside, u = giant(R)
    pale, old = sc.rgb("#FFF6EA"), sc.rgb("#C3B49C")
    def coat(V, inside, u):                                                               # noqa: E306
        k = inside[:, None]
        rough = (old * (0.75 + 0.45 * sc.noise3(V * 2.3, 9))[:, None]) * (1 - 0.35 * np.abs(np.sin(u * 17))[:, None] ** 6)
        rough = rough * crust(V * 1.4, 0.45)
        return pale * (1 - 0.35 * (1 - u[:, None])) * k + rough * (1 - k)
    st.add("nacre", V, F, at=at, tone=coat(V, inside, u), spread=0, bury=False)
    M, G, C = mantle(R)
    st.add("mantle", M, G, at=at, tone=C, spread=0, bury=False)
    V, F, inside, u = giant(R, up=-1)
    tilt = np.array(Matrix.Rotation(math.radians(-52), 3, "X"))
    st.add("nacre", V, F, at=at + (0, 0.10, 0.05), rot=tilt, tone=coat(V, inside, u), spread=0, bury=False)
    M = M * (1, 1, -1)
    st.add("mantle", M * (0.98, 0.98, 1), [q[::-1] for q in G], at=at + (0, 0.10, 0.05), rot=tilt, tone=C, spread=0, bury=False)
    for k in range(9):                                       # rocks it sits among
        a = math.pi * (1.0 + (k + 0.5) / 9)
        q = np.array((2.35 * math.cos(a) * 1.15, 22.6 + 1.75 * math.sin(a)))
        s = rng.uniform(0.36, 0.55)
        V, F = sc.rock(rng, (s * 1.25, s, s * 0.8), 2, 13, 0.09)
        st.add("rock", V, F, at=(*q, h + 0.10), yaw=rng.uniform(0, 6), tone=crust(V + k, 0.6), bury=False)
        if k % 2:
            growth(st, rng, *q, h + 0.42, rng.uniform(0.25, 0.5))
    bl.add_cyl(0, 22.5, 2.75, h - 0.5, h + 5.0)
    p = np.array(PEARL)
    V, F = sc.lathe([(PEARL_R * math.cos(t), PEARL_R * math.sin(t)) for t in np.linspace(-1.5, 1.52, 22)], 40)
    st.add("glow_moon", *sc.cap(V, F, 40), at=p, spread=0, shade=False, bury=False)
    for s in (-1, 1):
        seahorse(st, s * 5.7, 15.7, s)
        lamp(st, s * 3.1, 14.9, 1.7)


PEARL, PEARL_R = (0.0, 22.05, 2.32), 0.92


def seahorse(st, x, y, side):
    """A sea horse of old bronze on its block."""
    import sdf
    z = height(x, y)
    bl.add_cyl(x, y, 0.72, z - 0.3, z + 4.2)
    rng = random.Random(9)
    for h, w, b in ((0.10, 0.78, 0.14), (0.52, 0.60, 0.30), (0.88, 0.70, 0.07)):
        st.add("stone", *sc.block(rng, (w, w, b), 0.03, 1), at=(x, y, z + h), soil=0.25, tone=0.95)
    if "f" not in seahorse.__dict__:
        body = [(-0.16, 2.34, 0.21), (0.02, 2.24, 0.165), (0.17, 2.02, 0.170), (0.16, 1.74, 0.24), (0.00, 1.42, 0.335), (0.02, 1.12, 0.30), (0.13, 0.86, 0.205), (0.19, 0.62, 0.150), (0.12, 0.38, 0.118),
                (-0.08, 0.24, 0.100), (-0.29, 0.28, 0.086), (-0.37, 0.46, 0.072), (-0.27, 0.60, 0.060), (-0.15, 0.54, 0.050), (-0.16, 0.44, 0.042)]
        trunk = sdf.tube([(0, a, b, r) for a, b, r in body])
        rings = lambda P: trunk(P) - 0.020 * np.abs(np.cos((P[:, 2] + 0.5 * P[:, 1]) * 21)) ** 1.5 * (P[:, 2] < 2.12)                    # noqa: E731
        spine = [sdf.ball((0, a + r * 0.98, b), 0.045) for a, b, r in [(0.20 * 1.0, 2.0, 0.17), (0.17, 1.80, 0.22), (0.10, 1.60, 0.29), (0.05, 1.0, 0.27)]]
        snout = sdf.blend(0.05, sdf.cone((0, -0.24, 2.33), (0, -0.66, 2.17), 0.115, 0.072), sdf.ball((0, -0.68, 2.165), 0.092))
        cheek = sdf.mirrored(sdf.egg((0.12, -0.16, 2.30), (0.10, 0.15, 0.13)))
        eye = sdf.mirrored(sdf.ball((0.155, -0.26, 2.40), 0.062))
        crown = [sdf.cone((0, -0.10, 2.50), (0, -0.06, 2.72), 0.075, 0.035)] + [sdf.cone((0, -0.08, 2.60), (0.13 * math.cos(b), -0.06 + 0.13 * math.sin(b), 2.76), 0.040, 0.022) for b in np.linspace(0, 2 * np.pi, 5, endpoint=False)]
        fin = [sdf.sheet((0, 0.26, 1.62), (0, 0.24, 1.10), (0, 0.78, 1.52), 0.022), sdf.sheet((0, 0.24, 1.10), (0, 0.66, 1.16), (0, 0.78, 1.52), 0.022)] + [sdf.cone((0, 0.26, 1.60 - 0.12 * i), (0, 0.80 - 0.035 * i, 1.55 - 0.10 * i), 0.034, 0.020) for i in range(5)]
        ear = sdf.mirrored(sdf.sheet((0.10, 0.02, 2.30), (0.34, 0.16, 2.44), (0.30, 0.20, 2.18), 0.022))
        f = sdf.blend(0.035, rings, snout, cheek, *spine)
        solid = lambda P: np.min([f(P), eye(P), ear(P), *[c(P) for c in crown], *[c(P) for c in fin]], axis=0)                                # noqa: E731
        seahorse.f = shape(sdf, solid, (-0.5, -0.85, 0.05), (0.5, 0.9, 2.85), 0.028, 4200)
    V, F = seahorse.f
    old = sc.step(sc.fbm(V * 2.2, 3, 12), 0.0, 0.35)[:, None]
    tone = np.array((0.95, 0.80, 0.52)) * (1 - old) + np.array((0.80, 1.0, 0.94)) * old
    st.add("bronze", V, F, at=(x, y, z + 0.90), yaw=-side * 1.12, scale=1.18, tone=tone, spread=0.01)


# ----------------------------------------------------------------------------------------
# east: the ship
# ----------------------------------------------------------------------------------------

SHIP = dict(at=(20.4, -0.3, -0.75), yaw=math.radians(98), heel=math.radians(13), trim=math.radians(5))
LONG = 7.6


def hull(t, q, side):
    """A point of the hull: t -1 (stern) .. 1 (stem), q 0 (keel) .. 1 (rail); side 1: port."""
    full = 1 - (max(0, t) ** 2.5) * 0.985 - (max(0, -t) ** 3.0) * 0.42
    B = 2.35 * full * (1 - max(0.0, 1 - q) ** 2.6) ** 0.62 * (1 - 0.13 * q ** 5)
    keel = 1.7 * max(0, t - 0.55) ** 1.7 + 0.9 * max(0, -t - 0.7) ** 1.5
    rail = 3.55 + 0.95 * t * t + 0.35 * max(0, t) ** 3
    return np.array((LONG * t + 1.25 * max(0, t - 0.6) * q * 1.6, side * B, keel + (rail - keel) * q ** 1.18))


def aboard():
    """Turns the ship's own axes (ahead, port, up) into the world's."""
    return np.array(Matrix.Rotation(SHIP["yaw"], 3, "Z") @ Matrix.Rotation(SHIP["trim"] * -1, 3, "Y") @ Matrix.Rotation(-SHIP["heel"] * -1, 3, "X"))


def east(st):
    rng = random.Random(31)
    R, O = aboard(), np.array(SHIP["at"])
    put = lambda mat, V, F, **kw: st.add(mat, V, F, at=O, rot=R, **{"spread": 0.10, **kw})                     # noqa: E731   (in her own axes: the grain runs along her)
    holes = ((0.16, 0.50, 0.20, 0.27, 1), (-0.52, 0.30, 0.10, 0.16, 1), (0.62, 0.72, 0.09, 0.14, 1), (-0.1, 0.8, 0.16, 0.2, -1))

    def gone(t, q, s):
        for a, b, w, h, sd in holes:
            if sd == s and ((t - a) / w) ** 2 + ((q - b) / h) ** 2 < 1 + 0.35 * math.sin(t * 40 + q * 23):
                return True
        return False
    n = 13
    for s in (1, -1):
        for i in range(n):                                   # strakes, in boards
            cuts = [-1.0]
            while cuts[-1] < 0.97:
                cuts.append(min(1.0, cuts[-1] + rng.uniform(0.42, 0.78)))
            for t0, t1 in zip(cuts, cuts[1:]):
                q0, q1 = i / n + 0.004, (i + 1) / n - 0.004
                if s < 0 and q1 < 0.45 or rng.random() < 0.035 and i > 3:
                    continue
                T = np.linspace(t0 + 0.002, t1 - 0.002, 9)
                keep = [not gone(t, (q0 + q1) / 2, s) for t in T]
                runs, run = [], []
                for t, k in zip(T, keep):
                    if k:
                        run.append(t)
                    elif run:
                        runs, run = runs + [run], []
                for T in runs + ([run] if run else []):
                    if len(T) < 2:
                        continue
                    sag = 0.10 * rng.random() ** 6
                    V = []
                    for t in T:
                        a, b = hull(t, q0, s), hull(t, q1, s)
                        nrm = np.array((0, s * (b[2] - a[2]), -s * (b[1] - a[1]) * s))
                        nrm = nrm / (np.linalg.norm(nrm) + 1e-9) * (0.075 + 0.012 * (i % 2) + sag)
                        V += [a, b, b + nrm, a + nrm]
                    m = len(T)
                    F = [[4 * j + k, 4 * j + (k + 1) % 4, 4 * (j + 1) + (k + 1) % 4, 4 * (j + 1) + k] for j in range(m - 1) for k in range(4)] + [[3, 2, 1, 0], [4 * m - 4, 4 * m - 3, 4 * m - 2, 4 * m - 1]]
                    if s > 0:
                        F = [q[::-1] for q in F]
                    V = np.array(V)
                    moss = sc.step(sc.fbm(V * 0.8, 2, 71), 0.0, 0.4)[:, None] * 0.55
                    put("wood", V, F, tone=(np.ones(3) * (1 - moss) + np.array((0.62, 0.95, 0.70)) * moss) * rng.uniform(0.72, 1.05))
    for k in range(17):                                      # frames
        t = -0.94 + 1.80 * k / 16
        for s in (1, -1):
            top = 1.0 if rng.random() < 0.6 else rng.uniform(1.03, 1.10)
            P = np.array([hull(t, q, s) * (1, 0.955, 1) for q in np.linspace(0.02, top, 9)])
            put("wood", *sweep(P, rect(0.17, 0.20), (1, 0, 0)), tone=0.62)
    for q, w in ((0.60, 0.13), (0.80, 0.15), (1.0, 0.20)):   # wales and the rail
        for s in (1, -1):
            run = [t for t in np.linspace(-1, 1, 25)]
            P = np.array([hull(t, q, s) + (0, s * 0.10, 0) for t in run])
            put("wood_dark", *sweep(P, rect(w, w * 1.15, 0.02)), tone=0.95)
    P = np.array([hull(t, 0.0, 1) * (1, 0, 1) - (0, 0, 0.1) for t in np.linspace(-1, 1, 15)] + [hull(1, q, 1) * (1, 0, 1) + (0.08, 0, 0) for q in np.linspace(0.15, 1.08, 7)])
    put("wood_dark", *sweep(P, rect(0.24, 0.34, 0.03), (0, 1, 0)), tone=0.9)
    for i in range(11):                                      # the deck, what there is of it
        y = -1.75 + 0.35 * i
        for t0, t1 in ((-0.72, -0.25), (-0.24, 0.02), (0.30, 0.76)):
            if rng.random() < 0.22 or abs(y) > hull((t0 + t1) / 2 + 0.18 * np.sign(t0 + t1), 0.8, 1)[1]:
                continue
            a, b = np.array((LONG * t0, y, 2.62 + 0.5 * t0 * t0)), np.array((LONG * t1, y, 2.62 + 0.5 * t1 * t1))
            put("wood", *sweep([a, (a + b) / 2, b], rect(0.33, 0.07)), tone=rng.uniform(0.7, 0.95))
    # the stern: a transom with a gallery of windows, one lantern still alight
    W, zr = hull(-1, 1, 1)[1], hull(-1, 1, 1)[2]
    for i in range(9):
        z0, z1 = 0.95 + i * 0.39, 0.95 + (i + 1) * 0.39 - 0.01
        y0, y1 = (hull(-1, min(1, ((z - 0.15) / (zr - 0.15)) ** 0.85), 1)[1] for z in (z0, z1))
        V, F = sc.prism([(-y0, z0), (y0, z0), (y1, z1), (-y1, z1)], 0, 0.09, 0.008)
        put("wood", np.c_[-LONG - V[:, 2], -V[:, 0], V[:, 1]], F, tone=rng.uniform(0.75, 1.0))
    for i in range(4):
        y = (i - 1.5) * 0.62
        for mat, w, h, d in (("brass", 0.25, 0.40, 0.115), ("lamp", 0.19, 0.34, 0.125)):
            P = np.array([(w * math.cos(b), h * 0.5 + w * math.sin(b)) for b in np.linspace(0, math.pi, 7)] + [(-w, -h * 0.55), (w, -h * 0.55)])
            V, F = sc.prism(P, 0, d, 0.006)
            put(mat, np.c_[-LONG - V[:, 2], -V[:, 0] + y, V[:, 1] + 3.15], F, spread=0, shade=False)
        put("brass", np.array([(-LONG - 0.14, y + a, 3.15 + b) for a, b in ((-0.012, -0.2), (0.012, -0.2), (0.012, 0.36), (-0.012, 0.36))]), [[3, 2, 1, 0]], spread=0, shade=False)
    for s in (-1, 1):
        P = np.array(curl(0.85, 13, 1.15)) * (s, 1)
        put("brass", *sc.tube(np.c_[np.full(len(P), -LONG - 0.12), P[:, 0] * -1 + s * -0.0 + s * 0.95, P[:, 1] + 2.30], np.linspace(0.05, 0.03, len(P)), 6), spread=0)
    p = np.array((-LONG - 0.35, 0.0, zr + 0.35))
    put("wood_dark", *sweep([p + (0.35, 0, -0.5), p + (0.1, 0, 0.0), p + (0, 0, 0.12)], rect(0.09, 0.09), (0, 1, 0)))
    V, F = sc.lathe([(0.12, 0.0), (0.17, 0.06), (0.15, 0.40), (0.10, 0.47)], 8)
    put("lamp", V + p + (0, 0, 0.14), F, spread=0, shade=False)
    for z in (0.10, 0.58):
        V, F = sc.lathe([(0.19, 0), (0.21, 0.03), (0.17, 0.07), (0.06, 0.12)], 8)
        put("brass", *sc.cap(V + p + (0, 0, z), F, 8), spread=0)
    # the bow: a sprit snapped short, a scroll under it
    a = hull(1, 1, 1) * (1, 0, 1)
    put("wood_dark", *sc.tube([a + (-1.6, 0, -0.25), a + (0.2, 0, 0.20), a + (2.1, 0.05, 0.85), a + (3.0, 0.05, 1.12)], [0.17, 0.17, 0.14, 0.10], 9, 3, 0.05))
    P = np.array(curl(1.25, 15, 1.3))[::-1] * (1, -1)
    put("brass", *sc.tube(np.c_[P[:, 0] + a[0] + 0.75, 0 * P[:, 0], P[:, 1] + a[2] - 0.55], np.linspace(0.06, 0.13, len(P)), 7), spread=0)
    # masts: a stump, and the rest of it lying over the rail towards the court with its yard and a rag of sail
    m0 = np.array((0.9, 0.0, 0.6))
    put("wood_dark", *sc.tube([m0, m0 + (0, 0, 2.4), m0 + (0.05, 0.04, 4.9)], [0.25, 0.24, 0.22], 10, 5, 0.05))
    put("wood_dark", *sc.tube([(-4.4, 0, 0.6), (-4.4, 0, 3.4), (-4.55, -0.1, 7.2), (-4.7, -0.1, 8.6)], [0.20, 0.19, 0.14, 0.10], 9, 6, 0.05))
    yard = [np.array((-4.62, 0.16 + 2.0 * k, 6.6 - 0.30 * k * (1 if k > 0 else 0.6))) for k in (-1.1, 0, 1.15)]
    put("wood_dark", *sc.tube(yard, [0.07, 0.10, 0.07], 7, 7, 0.05))
    V, F, UV = sc.cloth(3.9, 2.9, 16, 16, 2.4, 0.10, 5, 0.34)
    V = np.c_[V[:, 1] + 0.25 * np.sin(V[:, 2] * -1.1), V[:, 0], V[:, 2] - 0.10 * V[:, 0]]
    put("sail", V + yard[1] + (-0.05, 0.05, 0.02), F, uv=UV, spread=0, tone=1 - 0.4 * sc.step(sc.fbm(V * 1.1, 2, 9), 0.0, 0.5)[:, None] * np.array((0.6, 0.2, 0.5)))
    top, foot = np.array((17.9, 3.2, 3.55)), np.array((12.35, 4.35, 0.42))
    q = np.linspace(-0.12, 1, 7)[:, None]
    st.add("wood_dark", *sc.tube(top * (1 - q) + foot * q, np.linspace(0.23, 0.13, 7), 9, 8, 0.05), spread=0.03)
    c = top * 0.45 + foot * 0.55
    along = (foot - top) / np.linalg.norm(foot - top)
    cross = np.cross(UP, along)
    cross /= np.linalg.norm(cross)
    e0, e1 = c - cross * 1.9 + (0, 0, 0.55), c + cross * 2.2 + (0, 0, -0.95)
    st.add("wood_dark", *sc.tube([e0, c + (0, 0, 0.16), e1], [0.06, 0.10, 0.06], 7, 9, 0.05), spread=0.03)
    V, F, UV = sc.cloth(2.7, 1.45, 14, 10, 2.0, 0.10, 8, 0.42)
    st.add("sail", V + (-0.6, 0, 0), F, at=c + (0, 0, 0.16), yaw=math.atan2(cross[1], cross[0]), uv=UV, spread=0, tone=0.9)
    bl.add_box(20.3, -0.1, 2.25, 8.0, math.radians(8), -0.5, 4.5)
    bl.add_cyl(foot[0] + 0.3, foot[1], 0.35, -0.2, 1.1)
    bl.add_cyl(13.9, 4.0, 0.35, -0.2, 2.0)
    bl.add_cyl(15.6, 3.7, 0.35, -0.2, 3.0)
    # her anchor, propped against her side
    p = np.array((16.3, -5.0, height(16.3, -5.0) - 0.10))
    d = np.array((0.38, 0.10, 0.92))
    d /= np.linalg.norm(d)
    s = np.cross(UP, d)
    s /= np.linalg.norm(s)
    st.add("iron", *sc.tube([p, p + d * 1.5, p + d * 3.0], [0.13, 0.11, 0.09], 8, 1, 0.05), spread=0)
    arc = [p + s * 1.12 * math.sin(b) + d * (1.12 - 1.12 * math.cos(b)) for b in np.linspace(-1.35, 1.35, 13)]
    st.add("iron", *sc.tube(arc, 0.135 - 0.05 * np.abs(np.linspace(-1, 1, 13)), 8, 2, 0.05), spread=0)
    for e, b in ((0, -1.35), (-1, 1.35)):
        tip, w = arc[e], np.cross(s, d)
        inw = d * 0.4 - s * np.sign(b) * 0.9
        V = np.array([tip + inw * 0.36 + w * 0.0, tip + w * 0.24 - inw * 0.05, tip - inw * 0.30, tip - w * 0.24 - inw * 0.05])
        V = np.concatenate([V, V + s * np.sign(b) * 0.05])
        F = [[0, 1, 2, 3], [7, 6, 5, 4]] + [[i, 4 + i, 4 + (i + 1) % 4, (i + 1) % 4] for i in range(4)]
        st.add("iron", V, F, spread=0)
        st.add("iron", V, [q[::-1] for q in F], spread=0)
    w = np.cross(s, d)
    st.add("wood_dark", *sc.tube([p + d * 2.65 - w * 0.95, p + d * 2.65, p + d * 2.65 + w * 0.95], [0.07, 0.11, 0.07], 8, 3, 0.03), spread=0)
    ring = [p + d * 3.12 + (s * math.cos(b) + d * math.sin(b)) * 0.20 for b in np.linspace(0, 2 * np.pi, 13)]
    st.add("iron", *sc.tube(ring, 0.040, 6), spread=0)
    bl.add_cyl(p[0] + 0.2, p[1], 0.5, -0.2, 2.6)
    chest(st, rng, 15.6, -2.9, 2.5, True)
    chest(st, rng, 14.4, 2.4, 3.6, False)
    for (x, y), yaw, pitch in (((16.4, 0.4), 2.7, 0.10), ((14.6, 6.3), 4.4, 0.16)):         # two of her guns
        V, F = sc.lathe([(0.001, -0.10), (0.09, -0.06), (0.10, 0.0), (0.20, 0.02), (0.215, 0.10), (0.19, 0.16), (0.185, 0.62), (0.205, 0.65), (0.205, 0.72), (0.165, 0.75), (0.135, 1.50), (0.18, 1.62), (0.175, 1.70), (0.105, 1.70), (0.10, 1.45)], 18)
        Q = np.array(Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(math.pi / 2 - pitch, 3, "Y"))
        st.add("bronze", V, F, at=(x, y, height(x, y) + 0.20), rot=Q, tone=(0.9, 0.85, 0.7), soil=0.12, bury=False)
        bl.add_cyl(x + 0.8 * math.cos(yaw), y + 0.8 * math.sin(yaw), 0.45, -0.2, 0.7)
    for k in range(16):                                      # loose planks and coral on her
        a = rng.uniform(-6.5, 7.0)
        x, y = 17.2 - abs(rng.gauss(0, 1.1)), a
        if min(abs(y - 0.4), abs(y + 5), abs(y + 2.9)) < 0.9 or abs(y) < 1.2:
            continue
        L, b = rng.uniform(0.5, 1.3), rng.uniform(0, 6.28)
        o = np.array((math.cos(b), math.sin(b), rng.uniform(-0.12, 0.25))) * L
        c = np.array((x, y, height(x, y) + 0.10 + abs(o[2]) * 0.6))
        beam(st, "wood", c - o, c + o, 0.24, 0.07, tone=rng.uniform(0.7, 0.95))
    for t, q in ((-0.80, 0.86), (-0.35, 0.66), (0.44, 0.84), (0.36, 0.30), (0.80, 0.60), (-0.62, 0.62), (0.0, 1.02), (0.55, 1.02), (-0.25, 1.02)):
        p = hull(t, q, 1) @ R.T + O
        growth(st, rng, p[0] - 0.05, p[1], p[2], rng.uniform(0.35, 0.75))


def chest(st, rng, x, y, yaw, opened):
    """A sea chest, its gold showing."""
    z = height(x, y) - 0.06
    c, s = math.cos(yaw), math.sin(yaw)
    W = lambda u, v, w: np.array((x + u * c - v * s, y + u * s + v * c, z + w))           # noqa: E731
    Rz = np.array(Matrix.Rotation(yaw, 3, "Z"))
    for v in (-1, 1):
        beam(st, "wood", W(-0.52, v * 0.32, 0.27), W(0.52, v * 0.32, 0.27), 0.05, 0.52, tone=0.9)
    for u in (-1, 1):
        beam(st, "wood", W(u * 0.50, -0.32, 0.27), W(u * 0.50, 0.32, 0.27), 0.05, 0.52, tone=0.85)
    beam(st, "wood_dark", W(-0.5, 0, 0.05), W(0.5, 0, 0.05), 0.62, 0.05)
    for u in (-0.38, 0.38):
        for v in (-1, 1):
            beam(st, "brass", W(u, v * 0.350, 0.02), W(u, v * 0.350, 0.54), 0.02, 0.09, (c, s, 0), spread=0)
    ang = 1.95 if opened else 0.0
    P = [(math.cos(b) * 0.36, math.sin(b) * 0.28) for b in np.linspace(0, math.pi, 9)]
    Q = P + [(0.88 * a, 0.86 * b) for a, b in P[::-1]]
    V, F = sc.prism(Q, -0.53, 0.53, 0.0)
    V = np.concatenate([V, V[:0]])
    A = np.c_[V[:, 2], V[:, 0], V[:, 1]]                     # (along u, v, up)
    A[:, 1] -= 0.36
    hinge = np.array(Matrix.Rotation(-ang, 3, "X"))
    A = A @ hinge.T + (0, 0.36, 0.54)
    st.add("wood", A @ Rz.T + (x, y, z), F, tone=0.95)
    st.add("wood", A @ Rz.T + (x, y, z), [q[::-1] for q in F], tone=0.6)
    if opened:
        V, F = sc.rock(rng, (0.46, 0.28, 0.20), 3, 21, 0.10)
        st.add("brass", V, F, at=W(0, 0, 0.44), yaw=yaw, spread=0, tone=0.95)
        coins = []
        for k in range(46):
            a, q = rng.uniform(0, 6.28), 0.9 * math.sqrt(rng.random())
            u, v = q * math.cos(a) * 0.9, -0.10 + q * math.sin(a) * (1.0 if k < 28 else 0.35)
            on = abs(u) < 0.42 and abs(v) < 0.25
            p = W(u, v if on else v - 0.45, 0.55 + 0.05 * rng.random() if on else 0.0)
            if not on:
                p[2] = height(p[0], p[1]) + 0.02
            V, F = sc.cap(*sc.lathe([(0.045, -0.006), (0.045, 0.006)], 8), 8)
            Rm = np.array(Matrix.Rotation(rng.gauss(0, 0.35), 3, "X") @ Matrix.Rotation(rng.gauss(0, 0.35), 3, "Y"))
            coins.append((V @ Rm.T + p, F))
        st.add("brass", *sc.merge(*coins), spread=0, shade=False)
    bl.add_box(x, y, 0.55, 0.38, yaw, -0.2, z + 0.75)


# ----------------------------------------------------------------------------------------
# west: the coral garden
# ----------------------------------------------------------------------------------------

def west(st):
    rng = random.Random(43)
    on = lambda x, y, d=0.0: (x, y, height(x, y) - d)                                       # noqa: E731
    solid = lambda x, y, r, h: bl.add_cyl(x, y, r, height(x, y) - 0.3, height(x, y) + h)    # noqa: E731
    for x, y, r, h, hue in ((-21.4, 1.4, 2.5, 3.5, "violet"), (-20.2, 0.2, 1.75, 2.2, "teal"), (-21.6, -2.6, 2.0, 2.7, "rose"), (-19.2, 4.4, 1.5, 1.7, "flame"), (-18.6, -4.8, 1.35, 1.4, "gold"), (-23.4, 5.0, 2.2, 3.0, "wine")):
        table(st, rng, on(x, y, 0.05), r, h, hue)
        solid(x, y, 0.55 + 0.12 * r, h)
    for x, y, h, hue in ((-18.0, 2.0, 1.9, "flame"), (-19.4, -2.2, 2.1, "gold"), (-22.8, -5.2, 2.5, "rose"), (-17.4, -2.6, 1.15, "violet"), (-20.8, 6.4, 1.8, "teal"), (-16.6, 4.9, 1.1, "rose"), (-24.0, 0.0, 2.8, "bone")):
        staghorn(st, rng, on(x, y, 0.05), h, hue, 1.1)
        solid(x, y, 0.42 + 0.12 * h, h * 0.9)
    for x, y, r, hue in ((-17.2, 0.4, 0.62, "teal"), (-16.6, -5.0, 0.72, "gold"), (-22.6, 3.4, 1.0, "bone"), (-19.7, -6.4, 0.95, "violet"), (-15.7, 2.6, 0.42, "rose")):
        brain(st, rng, on(x, y, -0.25 * r), r, hue)
        solid(x, y, r * 0.95, r)
    for x, y, h, hue, yaw in ((-20.6, -4.0, 2.7, "wine", 1.2), (-22.2, 7.2, 3.0, "violet", 2.0), (-18.4, 6.4, 1.8, "rose", 2.2), (-24.2, -3.2, 3.2, "flame", 1.4), (-17.6, -6.6, 1.7, "gold", 1.0), (-19.0, 1.1, 1.6, "rose", 1.7)):
        fan(st, rng, on(x, y, 0.02), h, hue, yaw)
    for x, y, h, hue in ((-20.0, 2.6, 2.2, "gold"), (-18.3, -0.9, 1.5, "wine"), (-22.4, -0.8, 2.6, "teal"), (-17.0, 6.0, 1.3, "violet"), (-21.0, -7.0, 1.7, "flame")):
        tubes(st, rng, on(x, y, 0.05), h, hue)
        solid(x, y, 0.45, h * 0.8)
    for x, y, s, hues in ((-16.4, 0.9, 0.62, ("#2C8C86", "#D6FFE2")), (-16.9, -1.2, 0.5, ("#A03A72", "#FFC8E8")), (-18.6, 3.2, 0.7, ("#C8662A", "#FFE9A8")), (-18.9, -3.4, 0.62, ("#5648B4", "#D2C8FF")), (-15.5, -3.6, 0.5, ("#2C8C86", "#D6FFE2")), (-15.6, 5.6, 0.55, ("#A03A72", "#FFC8E8"))):
        z = height(x, y)
        st.add("coral", *sc.cap(*sc.lathe([(0.42 * s, -0.1), (0.36 * s, 0.10 * s), (0.44 * s, 0.24 * s), (0.36 * s, 0.27 * s)], 14), 14), at=(x, y, z), tone=sc.rgb(hues[0]), spread=0)
        WEED.anemone(rng, x, y, z + 0.22 * s, s, hues)
    for k in range(46):                                      # and the small growth between
        a, q = rng.uniform(0, 6.28), math.sqrt(rng.uniform(0.02, 1))
        x, y = -20.2 + 5.0 * q * math.cos(a), 7.6 * q * math.sin(a)
        if abs(y) < 1.6 and x > -16.5:
            continue
        growth(st, rng, x, y, height(x, y) - 0.03, rng.uniform(0.35, 0.95))
    fine, small = conch(), conch(n=11, m=9)
    for x, y, s, yaw, z in ((-15.9, -2.2, 2.0, 0.6, 0.42), (-18.0, 5.4, 1.2, 2.6, 0.24), (13.0, -4.0, 1.0, 4.0, 0.20), (8.9, 17.2, 1.3, 2.0, 0.26), (-5.0, -14.4, 0.9, 1.0, 0.18)):
        V, F, C = fine if s > 1.5 else small
        st.add("shellwork", V * s, F, at=(x, y, height(x, y) + z * 0.86), rot=np.array(Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(-0.10, 3, "Y")), tone=C, spread=0.02, bury=False)
        if s > 1.5:
            bl.add_cyl(x + 0.5 * s * math.cos(yaw), y + 0.5 * s * math.sin(yaw), 0.6, -0.2, 1.3)
    U, G = valve(1.0, 11, 0.24, nr=8, per=4)
    for k in range(40):                                      # shells lying about
        a, r = rng.uniform(0, 6.28), rng.uniform(10.2, 23)
        x, y, s = r * math.cos(a), r * math.sin(a), rng.uniform(0.10, 0.30)
        if k < 3:
            (x, y), s = ((-14.7, -6.4), (12.9, 9.0), (-8.2, 14.6))[k], 0.75
        if math.hypot(x - DAIS[0], y - DAIS[1]) < 7.8 or lane(x, y) < LANE and abs(r - KEEL) < 2.2:
            continue
        Rm = np.array(Matrix.Rotation(rng.uniform(0, 6.28), 3, "Z") @ Matrix.Rotation(rng.uniform(-0.25, 0.35), 3, "X"))
        st.add("nacre", U * s, G, at=(x, y, height(x, y) + 0.01), rot=Rm, tone=shell_tone(U, 1.0), spread=0.05, bury=False) if k < 3 else st.add("shellwork", *_small(U, G, s), at=(x, y, height(x, y) + 0.01), rot=Rm, tone=rng.uniform(0.85, 1.0), spread=0.08, bury=False)


def _small(U, G, s):
    """A cheap scallop for the sand."""
    if "f" not in _small.__dict__:
        _small.f = valve(1.0, 7, 0.26, 1.15, 4, 2, 0.05, 0.05)
    V, F = _small.f
    return V * s, F


# ----------------------------------------------------------------------------------------
# south: the way in, and what is left of the Sea King
# ----------------------------------------------------------------------------------------

def south(st):
    rng = random.Random(61)
    y, wide, spring = -14.9, 2.95, 3.3
    for s in (-1, 1):                                        # piers, and the arch as far as it stands
        x = s * wide
        z = height(x, y)
        whole = s < 0
        h = spring if whole else 2.1
        bl.add_box(x, y, 0.66, 0.66, 0, z - 0.3, z + h + 0.4)
        st.add("stone", *sc.block(rng, (0.78, 0.78, 0.20), 0.035, 1), at=(x, y, z + 0.10), tone=0.9, soil=0.3)
        bl.masonry(st, rng, x, y, 0, 0.60, 0.60, z + 0.30, z + h - 0.24, 0.46, 0.62, 0.0 if whole else 1.6, 0.95, 0.35)
        if whole:
            st.add("stone", *sc.block(rng, (0.76, 0.76, 0.12), 0.03, 1), at=(x, y, z + h - 0.12), tone=0.95)
        barnacles(st, rng, np.array((x, y, z)), 0.60, 0.5, 1.6, 0)
    zc = height(-wide, y) + spring
    r0, r1, n = wide - 0.52, wide + 0.50, 15
    for i in range(n):
        b0, b1 = math.pi * i / n + 0.006, math.pi * (i + 1) / n - 0.006
        if (b0 + b1) / 2 < math.radians(64):                 # (from the right-hand pier it has fallen)
            continue
        V, F = sc.prism(sc.sector(r0, r1 + rng.uniform(-0.03, 0.04), b0, b1, 3), -0.52, 0.52, 0.04)
        for m, G in ((1, F), (-1, [q[::-1] for q in F])):
            st.add("stone", np.c_[V[:, 0], -V[:, 2] * m, V[:, 1]], G, at=(0, y, zc), tone=rng.uniform(0.85, 1.0), soil=0)
    for m in (-1, 1):                                        # a shell over its crown, waves along it
        V, F = valve(0.95, 9, 0.22)
        ax = np.stack([(-m * -1.0, 0, 0), (0, 0, 1.0), np.cross((-m * -1.0, 0, 0), (0, 0, 1.0))], 1)
        st.add("nacre", V, F, at=(0, y - m * -0.0 + ax[1, 2] * 0.50, zc + r0 + 0.02), rot=ax, tone=shell_tone(V, 0.95, 0.4), spread=0)
        for i in range(7):
            b = math.radians(100 + 11 * i)
            o = np.array((math.cos(b), 0, math.sin(b)))
            ax2 = np.stack([np.cross(ax[:, 2], o) * -1, -ax[:, 2], o], 1)
            if np.linalg.det(ax2) < 0:
                ax2[:, 0] *= -1
            st.add("brass", *sc.ribbon(curl(0.42, 9, 1.1), 0.036, 0.012), at=np.array((0, y, zc)) + o * (r0 + r1) / 2 + ax[:, 2] * 0.525, rot=ax2, spread=0, shade=False)
    for x, yy, s, yaw in ((3.6, -13.2, 0.55, 0.4), (4.6, -14.0, 0.50, 1.2), (3.9, -16.6, 0.6, 2.0), (2.75, -17.1, 0.45, 2.6), (5.0, -15.6, 0.40, 0.9)):       # its stones on the sand
        st.add("stone", *sc.block(rng, (s, s * 0.8, s * 0.62), 0.04, 2), at=(x, yy, height(x, yy) + 0.3 * s), rot=np.array(Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(rng.uniform(-0.3, 0.3), 3, "X")), tone=rng.uniform(0.8, 0.95), soil=0.25)
        bl.add_cyl(x, yy, s * 0.95, -0.2, height(x, yy) + s * 0.9)
    for k in range(5):
        growth(st, rng, -0.8 - 0.55 * k + rng.uniform(-0.1, 0.1), y + rng.uniform(-0.25, 0.25), zc + math.sqrt(max(0.1, (r1 - 0.05) ** 2 - (0.8 + 0.55 * k) ** 2)), rng.uniform(0.3, 0.55))
    king(st, rng)
    hand(st, rng)
    for x, yy, h in ((-3.3, -19.8, 1.6), (3.3, -20.2, 1.6), (-3.2, -11.6, 1.5), (3.3, -11.4, 1.5)):
        lamp(st, x, yy, h)
    for k in range(18):                                      # corals about them
        x, yy = rng.choice((-1, 1)) * rng.uniform(4.6, 11.0), -rng.uniform(16.0, 22.6)
        if math.hypot(abs(x) - 6.6, yy + 18.2) < 1.9 or lane(x, yy) < LANE + 0.6:
            continue
        growth(st, rng, x, yy, height(x, yy) - 0.03, rng.uniform(0.4, 1.1))


def king(st, rng):
    """The head of the statue, sunk to the beard, looking back at the pearl."""
    import sdf
    S, C, E = sdf.ball, sdf.cone, sdf.egg
    face = sdf.blend(0.22, E((0, 0.15, 2.35), (0.98, 1.12, 1.12)), E((0, -0.38, 1.90), (0.80, 0.82, 1.10)), sdf.mirrored(E((0.47, -0.88, 1.86), (0.26, 0.24, 0.22))))
    face = sdf.blend(0.10, face, C((-0.52, -1.06, 2.42), (0.52, -1.06, 2.42), 0.13, 0.13), sdf.mirrored(C((0.10, -1.16, 2.40), (0.60, -0.98, 2.55), 0.10, 0.07)))
    face = sdf.carve(face, sdf.mirrored(E((0.37, -1.27, 2.20), (0.25, 0.22, 0.135))), 0.10)
    eyes = sdf.mirrored(E((0.37, -1.02, 2.19), (0.215, 0.165, 0.125)))
    lids = sdf.mirrored(sdf.tube([(0.15, -1.13, 2.17, 0.032), (0.27, -1.19, 2.29, 0.040), (0.42, -1.18, 2.31, 0.040), (0.58, -1.05, 2.20, 0.030)]))
    low = sdf.mirrored(sdf.tube([(0.17, -1.13, 2.13, 0.024), (0.36, -1.17, 2.065, 0.028), (0.57, -1.05, 2.14, 0.024)]))
    nose = sdf.blend(0.07, C((0, -1.13, 2.42), (0, -1.40, 1.93), 0.095, 0.135), sdf.mirrored(S((0.125, -1.27, 1.90), 0.085)))
    nose = sdf.carve(nose, sdf.mirrored(E((0.075, -1.36, 1.80), (0.045, 0.07, 0.05))), 0.03)
    lips = sdf.blend(0.03, sdf.tube([(-0.27, -1.05, 1.575, 0.045), (-0.08, -1.19, 1.63, 0.062), (0.08, -1.19, 1.63, 0.062), (0.27, -1.05, 1.575, 0.045)]), sdf.tube([(-0.22, -1.06, 1.53, 0.045), (0, -1.17, 1.475, 0.078), (0.22, -1.06, 1.53, 0.045)]))
    locks = []

    def lock(P, r0, r1, wave=0.06, ph=0.0, n=9):
        P = np.array(P, dtype=float)
        T = np.linspace(0, 1, n)
        k = np.linspace(0, 1, len(P))
        Q = np.stack([np.interp(T, k, P[:, i]) for i in range(3)], 1)
        side = np.array([1.0, 0.35, 0.0])
        Q += np.sin(T * 8.5 + ph)[:, None] * side * wave * (0.3 + T)[:, None]
        locks.append(sdf.tube([(*q, r0 * (1 - t) + r1 * t) for q, t in zip(Q, T)]))
    for s in (-1, 1):
        lock([(s * 0.05, -1.28, 1.735), (s * 0.40, -1.22, 1.64), (s * 0.68, -1.06, 1.30), (s * 0.78, -1.02, 0.86)], 0.115, 0.045, 0.03, 0)           # moustache
        for i in range(7):                                   # beard, in two depths
            x = s * (0.10 + 0.135 * i)
            y0 = -1.10 + 0.055 * i * i * 0.42
            lock([(x * 0.86, y0 + 0.06, 1.34 + 0.055 * i), (x * 1.05, y0 - 0.10, 0.80), (x * 1.12, y0 - 0.06, 0.20), (x * 0.92, y0 + 0.02, -0.40)], 0.135, 0.06, 0.055, i * 1.3 + s)
        for i in range(4):
            x = s * (0.05 + 0.20 * i)
            lock([(x, -1.02 + 0.04 * i, 1.30), (x * 1.1, -1.22 + 0.05 * i, 0.72), (x * 1.0, -1.18 + 0.05 * i, 0.05)], 0.12, 0.05, 0.05, i * 2.1)
        for i in range(8):                                   # hair, swept back in waves
            b = 0.32 + 0.30 * i
            o = np.array((math.sin(b), -math.cos(b)))
            lock([(s * o[0] * 0.62, o[1] * 0.70 - 0.02, 3.18), (s * o[0] * 1.00, o[1] * 1.08 + 0.08, 2.72), (s * (o[0] * 1.12 + 0.02), o[1] * 0.95 + 0.30, 1.95), (s * (o[0] * 1.15 + 0.06), o[1] * 0.8 + 0.42, 0.9), (s * o[0] * 1.05, o[1] * 0.8 + 0.5, -0.2)] if i > 1 else
                 [(s * (0.08 + 0.25 * i), -0.72, 3.02), (s * (0.42 + 0.22 * i), -0.98, 2.86), (s * (0.80 + 0.1 * i), -0.80, 2.60), (s * 1.06, -0.42, 2.20), (s * 1.10, -0.25, 1.65)], 0.17, 0.09, 0.06, i * 1.7)
    hair = lambda P: np.min([g(P) for g in locks], axis=0)                                 # noqa: E731
    cap_ = E((0, 0.20, 2.52), (1.03, 1.12, 1.03))
    neck = C((0, 0.35, 1.3), (0, 0.45, -0.5), 0.80, 0.95)
    f = lambda P: np.min([sdf.smin(np.min([face(P), eyes(P), nose(P)], axis=0), lips(P), 0.03), lids(P), low(P), sdf.smin(hair(P), np.minimum(cap_(P), neck(P)), 0.05)], axis=0)        # noqa: E731
    worn = lambda P: f(P) + 0.012 * sc.fbm(P * 3.1, 2, 3) + 0.05 * sc.step(sc.fbm(P * 1.1, 2, 44), 0.30, 0.42)                       # noqa: E731
    V, F = shape(sdf, worn, (-1.5, -1.65, -0.35), (1.5, 1.6, 3.75), 0.048, 12000)
    x, y, k = 6.9, -18.3, 1.12
    yaw = math.pi - 0.34                                     # (front -y; it looks to the north, a little inward)
    R = np.array(Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(-0.20, 3, "X") @ Matrix.Rotation(0.15, 3, "Y"))
    at = np.array((x, y, height(x, y) - 0.62))
    n = sc.fbm(V * 1.2, 3, 13)
    alga = (sc.step(n, 0.06, 0.34) * 0.55)[:, None]
    st.add("statue", V, F, at=at, rot=R, scale=k, tone=np.ones(3) * (1 - alga) + np.array((0.58, 0.86, 0.74)) * alga, spread=0, soil=0.45, bury=False)
    A = np.linspace(0, 2 * np.pi, 60, endpoint=False)        # the crown: a band and tall points like coral
    lift = 0.10 * np.cos(A * 2)
    prof = [(1.17, 2.86), (1.20, 2.90), (1.20, 3.10), (1.17, 3.14), (1.10, 3.14), (1.10, 2.86)]
    V, F = sc.lathe(prof + prof[:1], 60)
    V = V * (0.97, 1.06, 1) + (0, 0.10, 0)
    st.add("brass", V, F, at=at, rot=R, scale=k, spread=0)
    for i in range(15):
        b = 2 * np.pi * (i + 0.5) / 15 + math.pi / 2
        o = np.array((math.cos(b) * 0.97, math.sin(b) * 1.06, 0)) * 1.15 + (0, 0.10, 0)
        h = (0.95, 0.50)[i % 2] * (0.45 if i in (3, 9) else 1)
        P = [o + UP * 3.10, o * 1.05 + UP * (3.10 + 0.5 * h), o * 1.16 + UP * (3.10 + h)]
        st.add("brass", *sc.tube(P, [0.085, 0.065, 0.028], 7), at=at, rot=R, scale=k, spread=0)
        if i % 2 == 0 and h > 0.6:
            side = np.array((-o[1], o[0], 0)) / 1.15
            for sd in (-1, 1):
                st.add("brass", *sc.tube([P[1], P[1] + side * sd * 0.14 + UP * 0.12, P[1] + side * sd * 0.18 + UP * 0.32], [0.05, 0.042, 0.020], 6), at=at, rot=R, scale=k, spread=0)
            V, F = sc.lathe([(0.075 * math.cos(t), 0.075 * math.sin(t)) for t in np.linspace(-1.5, 1.5, 6)], 10)
            st.add("pearl", *sc.cap(V, F, 10), at=at + R @ ((o * 1.03 + UP * 3.0) * k), scale=k, spread=0, shade=False)
    bl.add_cyl(x, y, 1.65, -0.5, 4.2)
    for i in range(5):
        growth(st, rng, x + rng.uniform(-1.7, 1.7), y + 1.6 + rng.uniform(-0.5, 0.4), height(x, y) - 0.03, rng.uniform(0.3, 0.7))


def hand(st, rng):
    """His hand, still holding the trident."""
    import sdf
    S, C, E = sdf.ball, sdf.cone, sdf.egg
    fingers = []
    for i in range(4):                                       # round a staff along z
        z, r = 0.36 - 0.245 * i, (0.130, 0.138, 0.132, 0.115)[i]
        q = [0.315 * k for k in ((1, 1, 1, 0.98)[i],)][0]
        P = [(q * 1.05 * math.cos(b), q * 1.05 * math.sin(b), z - 0.05 * j / 6, r * (1.0 + 0.10 * (j in (2, 5)) - 0.02 * j)) for j, b in enumerate(np.linspace(math.radians(70), math.radians(-190), 8))]
        fingers.append(sdf.tube(P))
    palm = sdf.blend(0.16, E((0.02, 0.44, 0.0), (0.36, 0.20, 0.52)), C((0.0, 0.52, -0.10), (0.0, 1.02, -0.42), 0.33, 0.29), E((-0.22, 0.32, -0.22), (0.16, 0.22, 0.26)))
    thumb = sdf.tube([(-0.26, 0.36, 0.08, 0.16), (-0.38, 0.10, 0.36, 0.145), (-0.20, -0.22, 0.47, 0.135), (0.08, -0.36, 0.48, 0.115)])
    arm = sdf.blend(0.12, C((0.0, 1.0, -0.40), (0.04, 2.0, -0.95), 0.28, 0.42), C((0.04, 2.0, -0.95), (0.06, 3.3, -1.65), 0.42, 0.50))
    cuff = lambda P: np.maximum(np.abs((P - (0.0, 1.22, -0.52)) @ np.array((0.0, 0.872, -0.489))) - 0.10, np.linalg.norm(np.cross(P - (0.0, 1.22, -0.52), np.array((0.0, 0.872, -0.489))), axis=1) - 0.385)       # noqa: E731
    f = lambda P: np.minimum(sdf.blend(0.07, sdf.blend(0.05, palm, thumb), arm)(P), np.min([sdf.smin(g(P), palm(P), 0.04) for g in fingers], axis=0))         # noqa: E731
    worn = lambda P: f(P) + 0.010 * sc.fbm(P * 3.3, 2, 5) + 0.04 * sc.step(sc.fbm(P * 1.3, 2, 45), 0.30, 0.42)                       # noqa: E731
    V, F = shape(sdf, worn, (-0.75, -0.65, -2.4), (0.75, 3.9, 0.85), 0.050, 4600)
    G = shape(sdf, cuff, (-0.5, 0.8, -1.0), (0.5, 1.7, 0.0), 0.030, 900)
    k = 1.30
    x, y = -6.7, -18.4
    lean = np.array(Matrix.Rotation(-0.30, 3, "Z") @ Matrix.Rotation(math.radians(-48), 3, "X"))          # the staff leans to +y, over the court
    wrist = lean @ (np.array((0.05, 2.7, -1.35)) * k)
    at = np.array((x, y, height(x, y))) - wrist * (0, 0, 1) + (0, 0, -0.15)
    n = sc.fbm(V * 1.2, 3, 14)
    alga = (sc.step(n, 0.06, 0.34) * 0.55)[:, None]
    st.add("statue", V, F, at=at, rot=lean, scale=k, tone=np.ones(3) * (1 - alga) + np.array((0.58, 0.86, 0.74)) * alga, spread=0, soil=0.4, bury=False)
    st.add("brass", *G, at=at, rot=lean, scale=k, spread=0, bury=False)
    put = lambda mat, V, F, **kw: st.add(mat, V, F, at=at, rot=lean, scale=k, **{"spread": 0, "bury": False, **kw})                   # noqa: E731
    put("bronze", *sc.tube([(0, 0, -3.2), (0, 0, 0), (0, 0, 3.4)], [0.135, 0.135, 0.125], 12), tone=(0.95, 0.82, 0.55))
    for z in (-0.9, 0.75, 1.9, 3.25):
        put("brass", *sc.lathe([(0.14, z - 0.12), (0.19, z - 0.07), (0.17, z), (0.19, z + 0.07), (0.14, z + 0.12)], 14))
    V, F = sc.lathe([(0.12, 3.35), (0.24, 3.45), (0.30, 3.62), (0.22, 3.80), (0.10, 3.90)], 16)
    put("brass", *sc.cap(V, F, 16))
    flat_ = lambda V: V * (1, 0.55, 1)                                                                             # noqa: E731
    for s in (-1, 0, 1):                                     # three prongs, barbed
        P = [(0, 0, 3.6), (0, 0, 4.4), (0, 0, 5.35)] if s == 0 else [(s * 0.10, 0, 3.62), (s * 0.52, 0, 3.72), (s * 0.66, 0, 4.05), (s * 0.60, 0, 4.55), (s * 0.60, 0, 5.05)]
        V, F = sc.tube(P, [0.115, 0.105, 0.09] if s == 0 else [0.10, 0.10, 0.10, 0.095, 0.08], 9, tip=False)
        put("brass", flat_(V), F)
        a = np.array(P[-1])
        V, F = sc.lathe([(0.08, 0.0), (0.20, -0.10), (0.17, 0.04), (0.10, 0.34), (0.012, 0.66)], 10)
        put("brass", flat_(V) + a, F)
    bl.add_cyl(at[0], y, 0.95, -0.4, 3.6)
    tip = at + lean @ (np.array((0, 0, -1.9)) * k)
    bl.add_cyl(tip[0], tip[1], 0.35, -0.4, 1.4)


# ----------------------------------------------------------------------------------------
# beyond, and what swims
# ----------------------------------------------------------------------------------------

def horizon(st):
    """Seamounts, and the towers of the drowned city to the north; the water between does the rest (fog)."""
    rng = random.Random(83)
    for k in range(13):
        a = 2 * math.pi * (k + rng.uniform(-0.25, 0.25)) / 13 + 0.2
        if abs(math.remainder(a - math.pi / 2, 2 * math.pi)) < 0.45:
            continue
        r, s, h = rng.uniform(58, 84), rng.uniform(5, 10), rng.uniform(16, 34)
        V, F = sc.crag(rng, s, h, 15, 6, rng.uniform(-0.03, 0.03))
        q = np.clip(V[:, 2] / h, 0, 1)                      # (mountains, not towers)
        V[:, :2] *= (1.55 - 1.30 * q ** 0.8 + 0.22 * sc.fbm(V * 0.12 + k, 2, 21))[:, None]
        st.add("far", V * (1.4, 1, 1), F, at=(r * math.cos(a), r * math.sin(a), -6), yaw=a, tone=0.55, spread=0.1, shade=False)
    for x, y, s, h in ((0, 74, 3.4, 40), (-9.5, 68, 2.5, 30), (9.8, 70, 2.6, 32), (-18, 63, 2.1, 23), (18.5, 62, 2.0, 21), (-27, 72, 2.6, 28), (27.5, 74, 2.5, 26), (-13.5, 80, 2.4, 37), (14, 82, 2.4, 36)):
        z = -5.0
        seg = 20
        body = [(1.25 * s, 0), (1.18 * s, 0.10 * h), (1.0 * s, 0.12 * h), (0.92 * s, 0.50 * h), (1.12 * s, 0.52 * h), (1.12 * s, 0.545 * h), (0.80 * s, 0.56 * h), (0.74 * s, 0.78 * h), (1.05 * s, 0.80 * h), (1.05 * s, 0.82 * h)]
        st.add("far", *sc.lathe(body, seg), at=(x, y, z), spread=0.06, shade=False, tone=0.95)
        dome = [(1.02 * s * math.cos(t) ** 0.75, 0.82 * h + 1.35 * s * math.sin(t)) for t in np.linspace(0, 1.50, 6)]
        V, F = sc.lathe(dome, 30, lambda A, q, w: q * (1 + 0.05 * np.cos(A * 10)))
        st.add("far", V, F, at=(x, y, z), spread=0.06, shade=False, tone=(0.95, 0.72, 0.68))
        st.add("far", *sc.tube([(x, y, z + 0.82 * h + 1.2 * s), (x, y, z + h + 0.9 * s)], [0.16 * s, 0.02], 6), spread=0, shade=False, tone=(1.0, 0.85, 0.5))
        lit = []
        for tier, (z0, r_) in enumerate(((0.30, 0.965), (0.42, 0.945), (0.66, 0.785))):
            for i in range(9):
                b = -math.pi / 2 + (i - 4) * 0.36 + 0.18 * tier
                if rng.random() < 0.35:
                    continue
                o = np.array((math.cos(b), math.sin(b), 0))
                sd = np.array((-o[1], o[0], 0))
                c = np.array((x, y, z + z0 * h)) + o * r_ * s * 1.015
                w, hh = 0.09 * s, 0.24 * s
                lit.append((np.array([c - sd * w - UP * hh, c + sd * w - UP * hh, c + sd * w + UP * hh * 0.6, c + UP * hh, c - sd * w + UP * hh * 0.6]), [[0, 1, 2, 3, 4]]))
        if lit:
            st.add("lamp", *sc.merge(*lit), spread=0, shade=False)


def life(st):
    """What swims, each at the origin with its nose to -y; the game moves them (sea.js). uv: (how far along, how far out or down)."""
    def ringed(P, prof, m=8):
        """Rings along y: P (n: y, z), prof (n: half width, half height)."""
        B = np.linspace(0, 2 * np.pi, m, endpoint=False)
        V = [np.c_[w * np.cos(B), np.full(m, y), z + h * np.sin(B)] for (y, z), (w, h) in zip(P, prof)]
        F = [[j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i] for j in range(len(P) - 1) for i in range(m)]
        return np.concatenate(V), F
    # a reef fish 0.42 m long
    y = np.array((-0.21, -0.18, -0.12, -0.04, 0.04, 0.10, 0.145))
    V, F = ringed(np.c_[y, 0 * y], [(0.006, 0.010), (0.022, 0.040), (0.036, 0.078), (0.038, 0.092), (0.028, 0.066), (0.014, 0.032), (0.006, 0.020)])
    n = len(V)
    fins = np.array([(0, 0.14, 0.015), (0, 0.235, 0.085), (0, 0.205, 0.0), (0, 0.235, -0.085), (0, 0.14, -0.015), (0, -0.09, 0.075), (0, 0.02, 0.150), (0, 0.09, 0.085), (0, 0.08, 0.040), (0, 0.0, -0.085), (0, 0.075, -0.135), (0, 0.09, -0.045),
                     (0.034, -0.05, -0.01), (0.085, 0.03, -0.045), (0.034, -0.01, -0.035), (-0.034, -0.05, -0.01), (-0.085, 0.03, -0.045), (-0.034, -0.01, -0.035)])
    V = np.concatenate([V, fins])
    F += [[n, n + 1, n + 2], [n, n + 2, n + 4], [n + 2, n + 3, n + 4], [n + 5, n + 6, n + 7, n + 8], [n + 9, n + 11, n + 10], [n + 12, n + 13, n + 14], [n + 15, n + 17, n + 16]]
    a, b, w = sc.rgb("#FF8A1E"), sc.rgb("#1E4C9A"), sc.rgb("#FFF7E6")
    band = np.abs(V[:, 1:2] + 0.085) < 0.024
    C = np.where(band, w, a * (V[:, 2:3] > -0.05) + w * (V[:, 2:3] <= -0.05) * 0.9)
    C = np.where(V[:, 1:2] > 0.14, sc.rgb("#FFE27A"), C)
    raw("life_fish", V, F, C, np.c_[(V[:, 1] + 0.21) / 0.44, np.zeros(len(V))], "#FFFFFF")
    # a jelly: bell 1 m across, frilled arms, long threads
    seg = 26
    prof = [(0.0, 0.40), (0.16, 0.385), (0.32, 0.32), (0.44, 0.20), (0.50, 0.04), (0.485, -0.06), (0.40, -0.03), (0.30, 0.06), (0.12, 0.13)]
    V, F = sc.lathe([(max(r, 1e-3), z) for r, z in prof], seg, lambda A, q, z: q * (1 + 0.05 * np.cos(A * 13) * (q > 0.42)))
    F = [q[::-1] for q in F]
    ring = np.repeat(np.arange(len(prof)), seg)
    glow = np.array((0.42, 0.40, 0.42, 0.55, 0.95, 1.0, 0.55, 0.35, 0.4))[ring]
    C = np.c_[glow, 0 * glow, 0 * glow]                      # r: how strongly it shows
    UV = np.c_[np.hypot(V[:, 0], V[:, 1]), np.maximum(0, -V[:, 2])]
    V, F, C, UV = [V], list(F), [C], [UV]
    m = seg * len(prof)

    def ribbon(P, W, side, c):
        nonlocal m
        k = len(P)
        V.append(np.concatenate([[p - side[i] * W[i], p + side[i] * W[i]] for i, p in enumerate(P)]))
        C.append(np.repeat(np.c_[c, 0 * c, 0 * c], 2, 0))
        UV.append(np.repeat(np.c_[np.hypot(P[:, 0], P[:, 1]), np.maximum(0, -P[:, 2])], 2, 0))
        F.extend([[m + 2 * i, m + 2 * i + 1, m + 2 * i + 3, m + 2 * i + 2] for i in range(k - 1)])
        m += 2 * k
    for k in range(5):
        a = 2 * math.pi * k / 5
        T = np.linspace(0, 1, 13)
        P = np.c_[(0.09 + 0.05 * T) * np.cos(a + T * 2.0), (0.09 + 0.05 * T) * np.sin(a + T * 2.0), 0.10 - 1.25 * T]
        side = np.c_[np.cos(a + T * 9), np.sin(a + T * 9), 0 * T]
        ribbon(P, 0.085 * np.sin(np.pi * (0.10 + 0.88 * T)) + 0.01, side, 0.85 - 0.5 * T)
    for k in range(14):
        a = 2 * math.pi * (k + 0.5) / 14
        T = np.linspace(0, 1, 9)
        L = 1.7 + 0.8 * math.sin(k * 2.3)
        P = np.c_[0.475 * np.cos(a) * (1 - 0.15 * T), 0.475 * np.sin(a) * (1 - 0.15 * T), -0.05 - L * T]
        ribbon(P, 0.011 * (1 - 0.8 * T) + 0.002, np.repeat([[-math.sin(a), math.cos(a), 0]], 9, 0), 0.9 - 0.8 * T)
    raw("life_jelly", np.concatenate(V), F, np.concatenate(C), np.concatenate(UV), "#9FD8FF")
    # a manta, 2 m from tip to tip (the game makes it larger)
    X = np.linspace(0, 1, 11)
    front = -0.34 + 0.30 * X ** 1.5 + 0.16 * X ** 5
    back = 0.40 - 0.30 * X ** 0.55 + 0.10 * X ** 3
    thick = 0.105 * (1 - X ** 1.1) ** 1.2 + 0.005
    Q = np.linspace(0, 1, 7)
    V, F, C = [], [], []
    for sd in (1, -1):
        for lay in (1, -1):
            n = sum(len(v) for v in V)
            G = np.array([[(sd * x, f + (b - f) * q, lay * t * math.sin(math.pi * q ** 0.75) ** 0.8 * (1.0 if lay > 0 else 0.7)) for q in Q] for x, f, b, t in zip(X, front, back, thick)])
            V.append(G.reshape(-1, 3))
            f_ = [[n + i * 7 + j, n + (i + 1) * 7 + j, n + (i + 1) * 7 + j + 1, n + i * 7 + j + 1] for i in range(10) for j in range(6)]
            F += f_ if sd * lay > 0 else [q[::-1] for q in f_]
            if lay > 0:
                x, y = np.abs(V[-1][:, 0]), V[-1][:, 1]
                patch = sc.step(0.16 - np.abs(np.hypot(x - 0.24, (y + 0.16) * 1.3)), 0.0, 0.06)[:, None]
                C.append(sc.rgb("#1E3350") * (1 - patch) + sc.rgb("#B8CFDC") * patch)
            else:
                C.append(np.repeat(sc.rgb("#DCEBF0")[None], len(V[-1]), 0))
    n = sum(len(v) for v in V)
    for sd in (1, -1):                                       # horns
        V.append(np.array([(sd * 0.10, -0.30, 0.02), (sd * 0.19, -0.27, 0.02), (sd * 0.17, -0.50, -0.03), (sd * 0.13, -0.49, -0.05)]))
        F += [[n, n + 1, n + 2, n + 3]]                      # (drawn from both sides in the game)
        C.append(np.repeat(sc.rgb("#24405E")[None], 4, 0))
        n += 4
    T, K = sc.tube([(0, 0.36, 0.01), (0, 0.8, 0.02), (0, 1.35, 0.0)], [0.022, 0.012, 0.004], 5)
    V.append(T)
    F += [[i + n for i in q] for q in K]
    C.append(np.repeat(sc.rgb("#24405E")[None], len(T), 0))
    V, C = np.concatenate(V), np.concatenate(C)
    raw("life_manta", V, F, C, np.c_[(V[:, 1] + 0.5) / 1.8, np.abs(V[:, 0])], "#FFFFFF")


# ----------------------------------------------------------------------------------------
# export
# ----------------------------------------------------------------------------------------

GAME = {
    "name": "沉珠海宮",
    "sky": {"zenith": "#1d8fae", "horizon": "#0d5f7e", "ground": "#083b52", "sun": "#d8fff4"},
    "sunDir": [-0.34, 0.90, 0.28], "sun": {"color": "#bff2e2", "intensity": 2.1},
    "hemi": {"sky": "#62c6dc", "ground": "#3b6a70", "intensity": 0.70}, "ambient": {"color": "#7cc6d8", "intensity": 0.18},
    "fog": {"color": "#0d5f7e", "near": 7, "far": 108}, "env": 0.26, "exposure": 1.0, "air": "motes",
    "fire": {"spill": 0.16, "cold": 1},
}


def materials():
    return dict(
        stone=dict(tex="stone", color="#D6CBB6", tile=1.7, bump=0.7, cull=True), slate=dict(tex="stone", color="#3F7290", tile=1.5, bump=0.6), rose=dict(tex="stone", color="#E79AA8", tile=1.5, bump=0.3, rough=0.55),
        statue=dict(tex="stone", color="#CFC8B8", tile=2.6, bump=0.55, angle=70), rock=dict(tex="strata", color="#8A7F86", tile=2.6, bump=1.0, angle=50), ground=dict(tex="sand", color="#FFFFFF", tile=2.4, rough=0.97, bump=0.9, angle=180),
        coral=dict(tex="cinder", bare=True, color="#FFFFFF", tile=0.7, bump=0.55, rough=0.62, angle=65), nacre=dict(color="#FFFFFF", rough=0.26, metal=0.10, angle=70), mantle=dict(color="#FFFFFF", rough=0.35, two_sided=True, angle=80),
        pearl=dict(color="#FFF6F0", rough=0.12, metal=0.05, angle=80), shellwork=dict(color="#F0E8DA", rough=0.55, angle=60, two_sided=True),
        brass=dict(color="#E9B44C", rough=0.34, metal=0.85, angle=40), bronze=dict(tex="stone", color="#79AD9C", tile=1.4, bump=0.3, rough=0.5, metal=0.45, angle=55), iron=dict(tex="stone", color="#6A4C40", tile=1.0, bump=0.7, rough=0.8, metal=0.2, angle=50),
        wood=dict(tex="timber", grain=True, color="#9A7A5C", tile=1.5, bump=0.9, rough=0.85), wood_dark=dict(tex="timber", grain=True, color="#5E4636", tile=1.5, bump=0.9, rough=0.85, angle=50), sail=dict(tex="stone", color="#CFC4A4", tile=2.0, bump=0.2, rough=0.95, two_sided=True, angle=80),
        lamp=dict(color="#FFD28A", rough=0.8, emit=1.4), glow_pearl=dict(color="#C8FFF2", rough=0.6, emit=1.3), glow_moon=dict(color="#FFF3E4", rough=0.3, emit=1.0, angle=80), rune_tide=dict(color="#58F0E0", rough=0.6, emit=1.0),
        far=dict(color="#A9A59C", rough=1.0, angle=45),
    )


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/deep.glb")
    reset_scene()
    bl.ground_z = bl.height = height                         # (its pieces stand on this ground)
    st = sc.Stage(materials(), height, "#9C8F6E")
    for x, y in BRAZIERS:                                    # the braziers, which the game builds itself
        bl.add_cyl(x, y, 0.42, 0, 1.8)
    for part in (seabed, court, currents, colonnade, paths, north, east, west, south, reef, forest, horizon):
        part(st)
    objs = [gates(st)] + st.build(ao=2.0 if "--fast" not in argv else 0, dark=0.36, skip=("far",)) + [WEED.build()]
    life(st)
    objs += [o for o in bpy.data.objects if o.name.startswith("life_")]
    tris = {o.name.replace("level_", ""): sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs}
    for o in objs:
        ca = o.data.color_attributes                         # the exporter takes the render colour (bmesh layers do not set it)
        ca.active_color_index = ca.render_color_index = ca.find("Col")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO")
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm = np.array([[height(x, -z) for x in xs] for z in xs])                              # rows run along three.js z
    data = {"size": SIZE, "res": RES, "heightmap": [round(float(v), 2) for v in hm.ravel()],
            "colliders": bl.COLLIDERS, "platforms": bl.PLATFORMS, "bounds_r": 24.5,
            # (the game lands a wave at 0.72 x these)
            "spawns": {"player": [0.0, 0.07, 3.0], "enemies": [[0.0, 0.0, -17.6], [17.2, 0.0, -1.2], [-17.2, 0.0, 1.2], [0.0, 0.0, 17.6]]},
            "flames": bl.FLAMES, "braziers": [[round(x, 3), round(-y, 3)] for x, y in BRAZIERS],
            "theme": {**GAME, "sea": {"pearl": [PEARL[0], PEARL[2], -PEARL[1], PEARL_R]},
                      # the currents: from (x, z) at each gate towards the middle; half: how wide to either side; keel: where the stones stand
                      "tide": {"half": LANE, "gate": GATE - 0.6, "keel": KEEL, "ways": [[round(math.cos(a), 5), round(-math.sin(a), 5)] for a in DIAG]}}}
    with open(out.replace(".glb", ".json"), "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print(f"LEVEL {len(objs)} draw calls, {sum(tris.values())} tris {tris}, {len(bl.COLLIDERS)} colliders, {len(bl.PLATFORMS)} platforms -> {out}")


if __name__ == "__main__":
    main()
