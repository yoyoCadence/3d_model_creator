"""螺甲蟹衛 Conch Guard, the monster of the drowned palace (build_monsters.py --char crab).

The dragon kings of the old stories keep shrimps for soldiers and crabs for generals. This one is a hermit crab as tall as a man, and it has taken
the palace's biggest conch for a house: one claw grown into a shield it holds before its face, the other round the shaft of a trident, a pearl in a
cage on a hook over its shoulder to see by. When it has had enough it goes indoors.

The conch is one distance field - a tube wound round an axis and growing as it goes; where a place lies along the winding ("turn") and round the
tube ("girth") is noted on every vertex, and its pattern is painted by those two. Six legs, each told where to put its point.
"""
from __future__ import annotations

import math
import os

import numpy as np

import beast_parts as be
import build_character as bc
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from beast_parts import boxed, turn_matrix, unit
from build_character import make_mat, mirror_joints
from sdf import ball, blend, carve, cone, egg, smin, step, tube

H = 1.8
A = lambda *p: np.array(p, dtype=float)                                                # noqa: E731
X, Y, Z = np.eye(3)
SIDES = (("L", 1), ("R", -1))

# ---- joints -----------------------------------------------------------------------------------------------------------------------------------------
HIP, SPINE, CHEST, NECK, HEAD, TOP = A(0, 0.10, 0.64), A(0, 0.02, 0.66), A(0, -0.08, 0.68), A(0, -0.27, 0.72), A(0, -0.34, 0.76), A(0, -0.38, 0.98)
RSH, REL, RWR, REND = A(-0.21, -0.27, 0.62), A(-0.42, -0.40, 0.68), A(-0.42, -0.60, 0.66), A(-0.42, -1.36, 0.66)                      # the shield claw
LSH, LEL, LWR, LEND = A(0.21, -0.27, 0.62), A(0.42, -0.38, 0.67), A(0.45, -0.58, 0.66), A(0.45, -1.02, 0.66)                              # the one with the trident
RHINGE, LHINGE = RWR + A(0, -0.34, 0.13), LWR + A(0, -0.20, 0.055)
EYE = lambda q: (A(0.058 * q, -0.355, 0.785), A(0.120 * q, -0.440, 1.005))                              # a stalk, from and to              # noqa: E731
JAW = lambda q: (A(0.045 * q, -0.375, 0.640), A(0.050 * q, -0.430, 0.500))                              # noqa: E731
LEGS = [(A(0.17, -0.19, 0.555), 44.0), (A(0.19, -0.10, 0.550), 10.0), (A(0.18, -0.01, 0.555), -26.0)]                       # where each begins, how far ahead of sideways it points
OUT = [A(math.cos(math.radians(a)), -math.sin(math.radians(a)), 0) for _, a in LEGS]
LEG = lambda k: [LEGS[k][0], LEGS[k][0] + OUT[k] * 0.30 + Z * 0.215, LEGS[k][0] + OUT[k] * 0.565 - Z * 0.040, LEGS[k][0] + OUT[k] * 0.640 - Z * 0.535]          # noqa: E731
BONES = [["leg1a", "leg1b", "leg1c"], ["thigh", "shin", "foot"], ["leg3a", "leg3b", "leg3c"]]


# ---- the conch: a tube wound round an axis ---------------------------------------------------------------------------------------------------------------
class Conch:
    def __init__(self, mouth=(0.050, 0.095, 0.700), axis=(-0.15, 0.42, 0.90), growth=1.72, high=1.04, off=0.115, wide=0.285, tall=0.335, knobs=9, spikes=0.0, seed=4):
        self.K = math.log(growth) / (2 * math.pi)
        self.D = unit(axis)                                    # toward the point
        self.T = unit(A(0, -1, -0.10) - self.D * (A(0, -1, -0.10) @ self.D))                              # the way the tube goes at its mouth
        self.E = np.cross(self.D, self.T)                      # and from the axis to the middle of the mouth
        self.E = self.E if self.E[0] < 0 else -self.E
        self.high, self.off, self.wide, self.tall, self.knobs = high, off, wide, tall, knobs
        self.O = np.asarray(mouth) - self.E * off + self.D * high
        self.mouth = np.asarray(mouth)
        self.spikes = [cone(p, p + w * L, r, 0.003) for p, w, L, r in self._spikes(spikes)] if spikes else []

    def at(self, turn, girth, k=1.0):
        """The place at a turn (radians, 0 at the mouth, less toward the point) and round the tube (0 outermost, + toward the point)."""
        s = math.exp(self.K * min(turn, 0.0))
        r = self.off + self.wide * k * math.cos(girth)
        return self.O + (self.E * math.cos(turn) + self.T * math.sin(turn)) * r * s - self.D * (self.high - self.tall * k * math.sin(girth)) * s

    def _spikes(self, size):
        out = []
        for i in range(self.knobs * 2):
            t = -2 * math.pi * (i + 0.35) / self.knobs
            p, q = self.at(t, 0.80, 0.94), self.at(t, 0.80, 1.5)
            s = math.exp(self.K * t)
            out.append((p, unit(q - p + self.D * 0.02), size * s, 0.045 * s))
        return out

    def _round(self, P, m):
        q = P - self.O
        z = -(q @ self.D)
        x, y = q @ self.E, q @ self.T
        r, phi = np.hypot(x, y), np.arctan2(y, x)
        return z, r, phi, y, phi - 2 * math.pi * m

    def _tube(self, P, m, k=1.0, plain=False):
        """The m-th winding from the mouth: (distance, turn, girth)."""
        z, r, phi, y, turn = self._round(P, m)
        s = np.exp(self.K * np.minimum(turn, 0))
        u, v = r - self.off * s, self.high * s - z
        g = np.arctan2(v, u)
        a = s * k * (1 + (0 if plain else 0.20 * step(turn, -0.45, 0.0)))
        if not plain:                                          # low cords along it, knobs on its shoulder
            a = a * (1 + 0.010 * np.cos(11 * g) + 0.085 * np.exp(-((g - 0.80) / 0.34) ** 2) * np.maximum(0, np.cos(self.knobs * turn)) ** 2 * step(turn, 0, -0.5))
        ru, rv = u / (self.wide * a), v / (self.tall * a)
        k0, k1 = np.hypot(ru, rv), np.hypot(ru / (self.wide * a), rv / (self.tall * a))
        d = np.where(k1 < 1e-6, -self.wide * a, k0 * (k0 - 1) / np.maximum(k1, 1e-6))
        if m == 0 and not plain:                               # it ends at its mouth
            d = np.where(phi > math.pi / 2, np.maximum(d, r), np.where(phi > 0, np.maximum(d, y), d))
        return d, turn, g

    def hollow(self, P):
        z, r, phi, y, turn = self._round(P, 0)
        k = 0.87 * step(turn, -2.7, -1.0)
        d, _, _ = self._tube(P, 0, np.maximum(k, 0.02), plain=True)
        return np.where(phi > math.pi * 0.75, 1.0, d)

    def __call__(self, P):
        d = None
        for m in range(6):
            e = self._tube(P, m)[0]
            d = e if d is None else smin(d, e, 0.020 * math.exp(-self.K * 2 * math.pi * m))
        for c in self.spikes:
            d = smin(d, c(P), 0.030)
        return -smin(-d, self.hollow(P), 0.014)

    def where(self, P):
        """turn, girth, how near a seam between two windings, how far inside the mouth - for each point."""
        T = [self._tube(P, m) for m in range(6)]
        d = np.array([t[0] for t in T])
        i = d.argmin(0)
        two = np.sort(d, axis=0)
        n = np.arange(len(P))
        inside = step(self.hollow(P), 0.020, 0.004)
        return np.array([t[1] for t in T])[i, n], np.array([t[2] for t in T])[i, n], step(two[1] - two[0], 0.030, 0.006), inside

    def lift(self, turn, girth, off=0.0):
        """A place on its surface, and the way out."""
        p = self.at(turn, girth)
        p = sdf.snap(self, p[None], off, steps=12, most=0.06)[0]
        return p, sdf.normals(self, p[None])[0]


# ---- colours ------------------------------------------------------------------------------------------------------------------------------------------
LOOK = dict(skin="#C23A22", deep="#5C1420", light="#E98A4E", belly="#EED3AC", joint="#C98A6A", knob="#F3D9A8", tip="#24161A", mark="#5FB9C4", mark_glow=0.0,
            shell="#E7D6B6", flame="#A8472A", flame2="#5E2A2A", spire="#F0C9B8", algae=("#6E7F3E", "#A9A65A"), eye=("#FFB92E", "#FF7A1E"), gold="#C99A3F", patina=("#3E7A68", 0.7),
            sash="#B3202A", wood="#5A2A22")


def mats(**look):
    c = {**LOOK, **look}
    m = lambda n, c_, r, **k: make_mat(n, c_, r, height=H, **{"noise": 0.06, "noise_scale": 4, **k})               # noqa: E731
    M = dict(
        skin=m("skin", c["skin"], 0.42), joint=m("joint", c["joint"], 0.5), conch=m("conch", c["shell"], 0.46), eye=m("eye", "#0B0A10", 0.08, noise=0.0, emit_strength=1.0),
        gold=m("gold", c["gold"], 0.32, metal=0.92, bump="metal", bump_strength=0.18), pearl=m("pearl", "#F3ECE6", 0.16, noise=0.0), lamp=m("lamp", "#FFF3D8", 0.3, noise=0.0, emit_strength=1.2),
        wood=m("wood", c["wood"], 0.55), sash=m("sash", c["sash"], 0.75, bump="wool", bump_strength=0.4), shell=m("shell", "#CFC6B4", 0.80, bump="stone", bump_strength=0.4),
        weed=m("weed", "#3F6A3A", 0.6), coral=m("coral", "#D8545E", 0.72, bump="stone", bump_strength=0.5), flower=m("flower", "#8E4FA8", 0.45), whisker=m("whisker", c["skin"], 0.5))
    p = mo.Paint(M["skin"])                                   # the shell of the crab itself
    under = p.mul(p.step(p.add(p.up(), p.mul(p.math("SUBTRACT", p.noise(7, 4), 0.5), 0.5)), -0.05, -0.55), p.inv(p.attr("tip")))
    p.lay(p.mul(p.step(p.noise(4.2, 5, 0.6), 0.45, 0.64), 0.85), c["deep"])
    p.lay(p.mul(p.step(p.noise(8.5, 5, 0.65), 0.54, 0.70), 0.75), c["light"])
    p.lay(p.mul(p.step(p.noise(30, 3, 0.6), 0.58, 0.70), 0.55), c["light"])
    p.lay(p.mul(p.step(p.noise(24, 3, 0.6), 0.60, 0.70), 0.55), c["deep"])
    p.lay(p.mul(p.step(p.attr("pit"), 0.08, 0.6), 0.85), c["deep"])
    p.lay(p.mul(p.attr("band"), 0.9), c["mark"])                                         # (the pale blue stripes hermit crabs have on their legs)
    p.lay(p.mul(under, 0.85), c["belly"])
    p.lay(p.mul(p.step(p.attr("edge"), 0.25, 0.8), 0.45), c["light"])
    p.lay(p.mul(p.attr("knob"), 0.92), c["knob"])
    p.lay(p.mul(p.step(p.attr("tip"), 0.35, 0.75), 0.96), c["tip"], 0.28)
    if c["mark_glow"]:
        p.glow(p.mul(p.attr("band"), c["mark_glow"]), c["mark"], dark=False)
    p.relief(p.add(p.mul(p.noise(38, 4, 0.65), 0.5), p.mul(p.noise(12, 3), 0.8)), 0.45, 0.008)
    mo.pores(p, 100.0, c["deep"] if not c["mark_glow"] else "#120B16")
    p = mo.Paint(M["joint"])
    p.lay(p.mul(p.step(p.noise(12, 4), 0.42, 0.66), 0.7), c["deep"])
    p.lay(p.mul(p.step(p.attr("pit"), 0.1, 0.7), 0.6), c["deep"])
    p = mo.Paint(M["conch"])                                  # the conch: flames along the winding, broken by bands round the tube
    turn, girth, mouth = p.attr("turn"), p.attr("girth"), p.attr("mouth")
    wob = p.add(p.mul(p.math("SUBTRACT", p.noise(5, 4), 0.5), 2.4), p.mul(p.math("SINE", p.mul(girth, 2.6)), 0.75))
    flame = p.math("SINE", p.add(p.mul(turn, 8.0), wob))
    band = p.math("COSINE", p.add(p.mul(girth, 5.5), p.mul(p.math("SUBTRACT", p.noise(9, 3), 0.5), 0.7)))
    p.lay(p.mul(p.step(p.noise(3.0, 4), 0.40, 0.70), 0.5), c["spire"])
    p.lay(p.mul(p.step(p.add(flame, p.mul(band, 0.45)), 0.10, 0.42), 0.88), c["flame"])
    p.lay(p.mul(p.step(p.add(flame, p.mul(band, 0.65)), 0.75, 1.15), 0.75), c["flame2"])
    p.lay(p.mul(p.step(p.math("SINE", p.mul(girth, 22.0)), 0.86, 0.97), 0.35), c["flame2"])
    p.lay(p.mul(p.step(turn, -13.0, -21.0), 0.75), c["spire"])                                       # (worn smooth at the point)
    p.lay(p.mul(p.step(p.attr("edge"), 0.35, 0.9), 0.55), "#FBF1DC")
    p.lay(p.mul(p.step(p.add(p.attr("seam"), p.mul(p.noise(14, 4), 0.5)), 0.55, 1.0), 0.80), "#4A3A34", 0.9)
    k = p.step(p.add(p.up(), p.mul(p.noise(5.0, 6, 0.7), 2.4)), 2.05, 2.35)
    p.lay(p.mul(k, 0.75), c["algae"][0], 0.95)
    p.lay(p.mul(p.mul(k, p.step(p.noise(30, 3), 0.45, 0.62)), 0.75), c["algae"][1])
    p.lay(p.mul(mouth, 0.97), p.ramp(p.add(p.noise(6, 3), p.mul(p.up(), 0.10)), (0.30, "#F7D9CE"), (0.45, "#F3B7B0"), (0.56, "#DCE8D8"), (0.70, "#D3C1E6")), 0.16)
    grow = p.math("SINE", p.add(p.mul(turn, 62.0), p.mul(p.noise(7, 3), 6.0)))
    p.relief(p.mul(p.inv(mouth), p.add(p.mul(grow, 0.35), p.add(p.mul(p.math("COSINE", p.mul(girth, 22.0)), 0.30), p.mul(p.noise(34, 5, 0.65), 0.7)))), 0.55, 0.010)
    mo.pores(p, 120.0, "#6A4636", most=0.75)
    p = mo.Paint(M["eye"])                                    # black, a slit of light lying across it
    s = p.attr("warmth")
    p.glow(p.step(s, 0.30, 0.75), p.ramp(s, (0.3, c["eye"][1]), (0.85, c["eye"][0]), (1.0, "#FFF0C0")), 1.0, dark=False)
    p = mo.Paint(M["gold"])
    p.lay(p.mul(p.step(p.noise(10, 5), 0.48, 0.70), c["patina"][1]), c["patina"][0], 0.75)
    p.lay(p.mul(p.step(p.attr("edge"), 0.2, 0.8), 0.6), "#FFD77A")
    p = mo.Paint(M["lamp"])
    p.glow(p.add(0.75, p.mul(p.noise(9, 3), 0.4)), p.ramp(p.noise(5, 3), (0.35, "#FFD9A0"), (0.55, "#FFF1CC"), (0.70, "#CDEFFF")), 0.95, dark=False)
    p = mo.Paint(M["wood"])
    p.lay(p.mul(p.step(p.noise(5, 5, at=p.stretch((0.6, 6, 6))), 0.45, 0.62), 0.7), "#2E1512")
    p = mo.Paint(M["sash"])
    p.lay(p.mul(p.step(p.noise(8, 4), 0.45, 0.70), 0.6), "#5E0F1C")
    p = mo.Paint(M["shell"])
    p.lay(p.mul(p.step(p.noise(12, 4), 0.48, 0.70), 0.6), "#8C7F6E")
    p.lay(p.mul(p.step(p.attr("warmth"), 0.4, 0.0), 0.9), "#2B1D22")
    p = mo.Paint(M["pearl"])
    p.lay(p.mul(p.step(p.up(), 0.5, -0.5), 0.5), "#D8BCCB")
    p = mo.Paint(M["weed"])
    p.lay(p.mul(p.step(p.noise(9, 4), 0.45, 0.65), 0.6), "#7C8A34")
    p = mo.Paint(M["coral"])
    p.lay(p.mul(p.step(p.attr("warmth"), 0.55, 1.0), 0.85), "#F7C9B8")
    p = mo.Paint(M["flower"])
    p.lay(p.mul(p.step(p.attr("warmth"), 0.45, 0.95), 0.9), "#F2C6E8")
    p.glow(p.mul(p.step(p.attr("warmth"), 0.7, 1.0), 0.18), "#E79BFF", dark=False)
    p = mo.Paint(M["whisker"])
    p.lay(p.mul(p.step(p.math("SINE", p.mul(p.attr("warmth"), 60.0)), 0.1, 0.5), 0.8), c["belly"])
    return M


# ---- making things ------------------------------------------------------------------------------------------------------------------------------------
def knobbed(f, C, h, w):
    """Knobs raised on a field: at C (n, 3), h high, w wide (one number, or one for each)."""
    C = np.asarray(C, dtype=float)
    h, w = np.broadcast_to(np.asarray(h, dtype=float), len(C)), np.broadcast_to(np.asarray(w, dtype=float), len(C))
    far = 2.2 * w.max()

    def up(P, k=h):
        out = np.zeros(len(P))
        for i in range(0, len(P), 20000):
            d2 = ((P[i:i + 20000, None] - C[None]) ** 2).sum(2)
            out[i:i + 20000] = (np.exp(-d2 / w ** 2) * k).max(1)
        return out

    def g(P):
        d = f(P)
        near = np.abs(d) < far
        if near.any():
            d = d.copy()
            d[near] -= up(P[near])
        return d
    g.centre, g.reach, g.up = f.centre, f.reach + h.max(), up
    return g


def seeds(f, gap, on, seed=1, size=0.024):
    """Places on a field no nearer to one another than gap, where on(P, N) says so."""
    V, _ = sdf.nets(f, f.centre - f.reach, f.centre + f.reach, size)
    V = V[on(V, sdf.normals(f, V))]
    return V[be.scatter(V, gap, np.random.default_rng(seed))]


def part(name, f, mat, tris, h=0.009, tip=None, band=None, texel=1.0, wear=0.012):
    """A field as a mesh, with the notes the crab's paint reads."""
    o = mo.piece(name, f, mat, tris=tris, step=h, wear=wear)
    P = sdf.points(o)
    mo.note(o, "tip", 0.0 if tip is None else tip(P))
    mo.note(o, "band", 0.0 if band is None else band(P))
    mo.note(o, "knob", np.clip((f.up(P, 1.0) - 0.42) * 2.6, 0, 1) if hasattr(f, "up") else 0.0)
    o["texel"] = texel
    return o


def ell(c, r, rot=None):
    return egg(c, r, rot)


# ---- the crab ------------------------------------------------------------------------------------------------------------------------------------------
def body(M, king=False):
    top = blend(0.05, ell((0, -0.13, 0.665), (0.255, 0.245, 0.150)), ell((0.115, -0.20, 0.660), (0.130, 0.170, 0.130)), ell((-0.115, -0.20, 0.660), (0.130, 0.170, 0.130)),
                ell((0, 0.07, 0.655), (0.185, 0.20, 0.150)), ell((0, -0.31, 0.735), (0.085, 0.095, 0.055)))
    def f(P):                                                 # the grooves on its back: across behind the head, and down either side of the middle
        d = top(P)
        x, y = np.abs(P[:, 0]), P[:, 1]
        a = np.abs(y - (-0.165 - 0.55 * x + 1.7 * x * x)) / 0.020
        b = np.abs(x - (0.075 + 0.10 * (y + 0.05))) / 0.016
        up = step(P[:, 2], 0.66, 0.74)
        return d + up * (0.016 * np.exp(-a * a) + 0.010 * np.exp(-b * b) * step(y, -0.15, -0.09))
    horns = [cone((0.075 * q, -0.375, 0.765), (0.088 * q, -0.450, 0.800), 0.026, 0.004) for q in (1, -1)] + [cone((0, -0.375, 0.775), (0, -0.470, 0.805), 0.030, 0.004)]
    horns += [cone(A(x * q, y, z), A(x * q, y, z) + unit((0.55 * q, -0.75, 0.42)) * L, 0.024, 0.004) for q in (1, -1) for x, y, z, L in ((0.150, -0.335, 0.735, 0.075), (0.205, -0.275, 0.720, 0.070), (0.238, -0.190, 0.705, 0.060))]
    g = blend(0.022, f, *horns)
    boxed(g, (-0.33, -0.52, 0.47), (0.33, 0.30, 0.86))
    C = seeds(g, 0.050, lambda P, N: (N[:, 2] > 0.35) & (P[:, 1] < 0.0) & (np.abs(P[:, 0]) > 0.05), 3)
    g = knobbed(g, C, 0.010, 0.017)
    o = part("carapace", g, M["skin"], 6200, 0.008)
    P = sdf.points(o)
    back = step(P[:, 1], -0.02, 0.10)
    parts = [(sdf.skin(o, {"hips": back, "chest": 1 - back}), "skinned")]
    b = blend(0.05, ell((0.035, 0.115, 0.690), (0.200, 0.150, 0.215)), ell((0.06, 0.24, 0.72), (0.20, 0.16, 0.22)))
    folds = lambda P: b(P) + 0.007 * np.cos((P[:, 1] + 0.35 * (P[:, 2] - 0.7) ** 2) * 105)                       # noqa: E731
    parts.append((part("soft", boxed(folds, (-0.20, -0.07, 0.42), (0.30, 0.44, 0.98)), M["joint"], 900, 0.012), "hips"))
    # below: the breastplate between the legs, in segments
    s = blend(0.02, *[ell((0, y, 0.545), (w, 0.050, 0.050)) for y, w in ((-0.27, 0.10), (-0.19, 0.135), (-0.10, 0.145), (-0.01, 0.135))])
    parts.append((part("breast", boxed(s, (-0.17, -0.34, 0.47), (0.17, 0.06, 0.62)), M["joint"], 700, 0.011), "chest"))
    return parts


def face(M):
    out = []
    for s, q in SIDES:
        a, b = EYE(q)
        w = unit(b - a)
        k = tube([(*a, 0.030), (*(a + (b - a) * 0.35 + A(0.004 * q, 0.006, 0)), 0.021), (*(a + (b - a) * 0.8), 0.027), (*b, 0.034)])
        out.append((part("stalk", boxed(k, np.minimum(a, b) - 0.05, np.maximum(a, b) + 0.05), M["skin"], 420, 0.006, band=lambda P: step(np.abs((P - a) @ w / np.linalg.norm(b - a) - 0.55), 0.16, 0.10)), f"eye.{s}"))
        c = b + w * 0.012
        o = bc.ellipsoid("eye", tuple(c), (0.047, 0.047, 0.052), M["eye"], 20, 14)
        P = sdf.points(o)
        look = unit(A(0.30 * q, -1.0, 0.05))                  # the slit: level, bent down toward the nose - it means business
        N = unit_rows(P - c)
        side = unit(np.cross(look, Z))
        u, v = N @ side * q, N @ np.cross(side, look)
        v = v + 0.22 * u * -1 + 0.05
        mo.note(o, "warmth", np.clip(1 - np.hypot(u / 0.92, v / 0.36), 0, 1) ** 0.6 * (N @ look > 0))
        out.append((o, f"eye.{s}"))
        # a lid like a brow over it
        lid = lambda P, c=c: np.maximum(np.abs(np.linalg.norm(P - c, axis=1) - 0.0545) - 0.0045, 0.004 - ((P - c) @ unit(A(-0.28 * q, 0.42, 1.0)) - 0.012))                       # noqa: E731
        out.append((part("lid", boxed(lid, c - 0.065, c + 0.065), M["skin"], 420, 0.0055), f"eye.{s}"))
        # the jaws in front of its mouth, and the feelers
        a, b = JAW(q)
        j = blend(0.012, tube([(*a, 0.034), (*(a * 0.45 + b * 0.55 + A(0.016 * q, -0.012, 0)), 0.034), (*b, 0.016)]), tube([(*(b + A(0, 0, 0.012)), 0.018), (*(b + A(-0.020 * q, -0.040, -0.030)), 0.008)]))
        out.append((part("jaw", boxed(j, np.minimum(a, b) - 0.07, np.maximum(a, b) + 0.06), M["skin"], 420, 0.007), f"jaw.{s}"))
        for i in range(4):                                    # (bristles)
            p = a + (b - a) * (0.25 + 0.22 * i) + A(-0.004 * q, -0.030, 0)
            out.append((fp.rope("bristle", [p, p + A(-0.012 * q, -0.022, -0.012), p + A(-0.022 * q, -0.030, -0.034)], [0.0045, 0.0035, 0.0008], M["joint"], sides=4), f"jaw.{s}"))
        root = A(0.100 * q, -0.375, 0.735)
        out.append((part("base", boxed(tube([(*root, 0.026), (*(root + A(0.030 * q, -0.055, 0.020)), 0.020), (*(root + A(0.040 * q, -0.100, 0.045)), 0.015)]), root - 0.14, root + 0.14), M["skin"], 260, 0.007), "head"))
        p0 = root + A(0.040 * q, -0.100, 0.045)
        way = [p0, p0 + A(0.10 * q, -0.13, 0.15), p0 + A(0.24 * q, -0.17, 0.27), p0 + A(0.40 * q, -0.12, 0.33), p0 + A(0.56 * q, 0.02, 0.32)]
        nm = f"tailFeel{s}"
        bc.spring(nm, [tuple(v) for v in way], "head")
        L = ip.smooth([tuple(v) for v in way], 22)
        o = fp.rope("feeler", L, np.linspace(0.011, 0.0022, len(L)), M["whisker"], sides=5)
        mo.note(o, "warmth", np.linspace(0, 1, len(o.data.vertices)))
        o["texel"] = 0.7
        out.append((o, "spring:" + nm))
        for i in (0, 1):                                      # and the little forked pair between the eyes
            p = A(0.026 * q, -0.395, 0.775)
            out.append((fp.rope("feelerlet", ip.smooth([tuple(p), tuple(p + A(0.014 * q, -0.045, 0.055)), tuple(p + A((0.030 + 0.03 * i) * q, -0.070 - 0.02 * i, 0.105 - 0.03 * i))], 7), np.linspace(0.0065, 0.0016, 8), M["skin"], sides=4), "head"))
    return out


def unit_rows(V):
    return V / np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9)


def leg(M, k):
    """One of the left side's: a flat thigh with spines along its ridge, a shin, and the long point it walks on."""
    P, o = LEG(k), OUT[k]
    side, out = np.cross(Z, o), []
    r = [(0.047, 0.043), (0.040, 0.031), (0.028, 0.004)]
    for i in range(3):
        a, b = P[i], P[i + 1]
        w, L = unit(b - a), np.linalg.norm(b - a)
        n = unit(np.cross(side, w)) if i < 2 else unit(np.cross(side, w))
        n = n if (n @ (Z if i < 2 else o)) > 0 else -n        # (up, or for the point: outward)
        r0, r1 = r[i]
        def seg(Q, a=a, w=w, L=L, n=n, r0=r0, r1=r1, i=i):
            q = Q - a
            s = q @ w
            t = np.clip(s / L, 0, 1)
            bow = [0.012, 0.010, 0.030][i] * np.sin(math.pi * t)
            rad = r0 + (r1 - r0) * t + [0.010, 0.006, 0.004][i] * np.sin(math.pi * np.minimum(1, t * 1.15)) ** 2
            u, v = q @ n - bow, q @ side
            lim = [0.93, 0.955, 1.0][i]                       # (short of the next one: the joint shows)
            d = np.maximum(0, np.maximum(-s, s - L * lim))
            return np.hypot(np.maximum(np.hypot(u / [1.42, 1.30, 1.25][i], v) - rad, 0), d) + np.minimum(np.maximum(np.hypot(u / [1.42, 1.30, 1.25][i], v) - rad, np.maximum(-s, s - L * lim)), 0)
        thorn = []
        for t in ([0.30, 0.52, 0.74, 0.92] if i == 0 else [0.30, 0.55, 0.80] if i == 1 else []):
            p = a + w * L * min(t, 0.84) + n * (r0 * 1.30)
            thorn.append(cone(p, p + unit(n + w * 0.9) * 0.046, 0.013, 0.003))
        f = blend(0.012, seg, *thorn) if thorn else seg
        boxed(f, np.minimum(a, b) - 0.095, np.maximum(a, b) + 0.095)
        if i < 2:
            f = knobbed(f, seeds(f, 0.045, lambda V, N, n=n: (N @ n > 0.1) & (N @ n < 0.92), 7 + 3 * k + i, 0.018), 0.0055, 0.011)
        along = lambda V, a=a, w=w, L=L: (V - a) @ w / L                                                              # noqa: E731
        o_ = part(f"leg{k}{i}", f, M["skin"], [900, 640, 560][i], 0.0075, tip=(lambda V: step(along(V), 0.60, 0.80)) if i == 2 else None,
                  band=(lambda V: np.maximum(step(np.abs(along(V) - 0.12), 0.075, 0.045), step(np.abs(along(V) - 0.74), 0.060, 0.035)) * (i > 0) + (i == 0) * step(np.abs(along(V) - 0.70), 0.060, 0.035)))
        out.append((o_, BONES[k][i] + ".L"))
        if i:                                                 # the pale skin inside the joint
            out.append((bc.ellipsoid("joint", tuple(a), (r0 * [0, 1.02, 1.08][i],) * 3, M["joint"], 10, 7), BONES[k][i] + ".L"))
    return out


def claw_field(W, size, big):
    """A claw reaching ahead (-Y) from the wrist W, opening up and down, its broad outer face to the right (x < 0): (palm with the lower finger, upper finger)."""
    p = lambda x, y, z: W + A(x, y, z) * size                                                                         # noqa: E731
    thick = 1.0 if big else 0.92
    palm = blend(0.05 * size, egg(p(0, -0.245, 0.0), A(0.128 * thick, 0.255, 0.225) * size), egg(p(0, -0.07, 0.0), A(0.085, 0.095, 0.105) * size), egg(p(0.0, -0.37, -0.085), A(0.108 * thick, 0.15, 0.125) * size),
                 tube([(*p(0, -0.42, -0.110), 0.092 * size), (*p(0.004, -0.58, -0.135), 0.066 * size), (*p(0.012, -0.70, -0.105), 0.042 * size), (*p(0.018, -0.785, -0.035), 0.008 * size)]))
    palm = blend(0.020 * size, palm, *[egg(p(0.004, y, z), A(0.036, 0.034, 0.030) * size) for y, z in ((-0.47, -0.045), (-0.54, -0.070), (-0.60, -0.076), (-0.655, -0.070))])
    slot = egg(p(0, -0.475, 0.055), A(0.20, 0.115, 0.062) * size)
    palm = carve(palm, slot, 0.02 * size)
    boxed(palm, p(-0.19, -0.83, -0.27), p(0.19, 0.06, 0.27))
    top = blend(0.03 * size, tube([(*p(0, -0.345, 0.120), 0.078 * size), (*p(0, -0.47, 0.185), 0.074 * size), (*p(0.006, -0.61, 0.175), 0.056 * size), (*p(0.014, -0.725, 0.105), 0.034 * size), (*p(0.018, -0.785, 0.025), 0.007 * size)]))
    top = blend(0.018 * size, top, *[egg(p(0.004, y, z), A(0.030, 0.030, 0.030) * size) for y, z in ((-0.49, 0.110), (-0.56, 0.112), (-0.625, 0.103), (-0.68, 0.078))])
    boxed(top, p(-0.13, -0.83, -0.03), p(0.13, -0.24, 0.29))
    return palm, top


def arms(M):
    out = []
    # the shield claw: rows of knobs on its outer face, a comb of spines along its back
    palm, top = claw_field(RWR, 1.0, True)
    comb = [cone(RWR + A(-0.01, y, z), RWR + A(-0.025, y - 0.02, z + 0.052), 0.021, 0.004) for y, z in ((-0.06, 0.105), (-0.13, 0.165), (-0.21, 0.205), (-0.29, 0.213))]
    comb += [cone(RWR + A(-0.01, y, z), RWR + A(-0.025, y - 0.02, z - 0.045), 0.020, 0.004) for y, z in ((-0.10, -0.140), (-0.19, -0.200), (-0.29, -0.212), (-0.39, -0.200), (-0.48, -0.185))]
    f = blend(0.014, palm, *comb)
    f.centre, f.reach = palm.centre, palm.reach + A(0.02, 0.0, 0.05)
    out_ = lambda P, N: (N[:, 0] < -0.25) & (P[:, 1] > RWR[1] - 0.60)                                         # noqa: E731
    C = seeds(f, 0.046, out_, 5)
    k = 0.75 + 0.5 * np.random.default_rng(2).random(len(C))
    f = knobbed(f, C, 0.0125 * k, 0.0175 * k)
    horn = lambda P: step(RWR[1] - P[:, 1], 0.63, 0.73)                                                                  # noqa: E731
    out.append((part("palmR", f, M["skin"], 5200, 0.0085, tip=horn, texel=1.15), "hand.R"))
    spine = [cone(RWR + A(-0.005, y, z), RWR + A(-0.015, y - 0.030, z + 0.045), 0.018, 0.004) for y, z in ((-0.38, 0.215), (-0.46, 0.250), (-0.545, 0.245), (-0.625, 0.215))]
    g = blend(0.012, top, *spine)
    g.centre, g.reach = top.centre, top.reach + A(0.02, 0.0, 0.05)
    g = knobbed(g, seeds(g, 0.042, out_, 6), 0.0095, 0.015)
    out.append((part("fingerR", g, M["skin"], 2300, 0.008, tip=horn, texel=1.1), "claw.R"))
    out.append((bc.ellipsoid("joint", tuple(RHINGE + A(0, 0.012, -0.01)), (0.075, 0.062, 0.062), M["joint"], 12, 8), "hand.R"))
    # the other one: slim, closed round the shaft
    palm, top = claw_field(LWR, 0.60, False)
    f = knobbed(palm, seeds(palm, 0.036, lambda P, N: N[:, 2] > 0.2, 8, 0.018), 0.0065, 0.011)
    horn = lambda P: step(LWR[1] - P[:, 1], 0.37, 0.43)                                                                  # noqa: E731
    out.append((part("palmL", f, M["skin"], 1900, 0.0075, tip=horn), "hand.L"))
    out.append((part("fingerL", top, M["skin"], 900, 0.007, tip=horn), "claw.L"))
    for s, sh, el, wr, k in (("L", LSH, LEL, LWR, 0.82), ("R", RSH, REL, RWR, 1.18)):
        q = 1 if s == "L" else -1
        for name, a, b, r0, r1, n in (("upper_arm", sh, el, 0.058, 0.072, 700), ("forearm", el, wr, 0.066, 0.084, 800)):
            w = unit(b - a)
            f = blend(0.03, cone(a + w * 0.01, b - w * 0.035, r0 * k, r1 * k), ell(a * 0.35 + b * 0.65 + A(0, 0, 0.012), (r1 * k * 1.02,) * 3))
            f = blend(0.012, f, *[cone(p, p + unit(A(0.4 * q, -0.5, 1)) * 0.05 * k, 0.017 * k, 0.004) for p in (a * 0.55 + b * 0.45 + Z * r1 * k * 0.85, a * 0.2 + b * 0.8 + A(0.3 * q, 0, 0.9) * r1 * k)])
            boxed(f, np.minimum(a, b) - 0.14, np.maximum(a, b) + 0.14)
            f = knobbed(f, seeds(f, 0.045, lambda P, N: N[:, 2] > 0.25, 9, 0.02), 0.008, 0.014)
            out.append((part(name, f, M["skin"], n, 0.0085, band=lambda P: step(np.abs((P - a) @ w / np.linalg.norm(b - a) - 0.16), 0.07, 0.045) if name == "forearm" else np.zeros(len(P))), f"{name}.{s}"))
            out.append((bc.ellipsoid("joint", tuple(b), (r1 * k * 0.86,) * 3, M["joint"], 12, 8), f"{name}.{s}"))
    return out


GRIP = LWR + A(0, -0.355, 0.022)


def trident(M, king=False):
    """Across its own claw (along x): the head on the +x side."""
    out, at = [], lambda s, y=0.0, z=0.0: GRIP + A(s, y, z)                                                                # noqa: E731
    tail, neck = -0.66, 0.92
    n = ip.fewer(16, 6)
    out.append((fp.rope("shaft", [at(tail + (neck - tail) * i / n) for i in range(n + 1)], 0.0175, M["wood"], sides=10), "hand.L"))
    ring = lambda s, r, w, m="gold": (fp.rope("ring", [at(s - w), at(s - w * 0.6), at(s + w * 0.6), at(s + w)], [r * 0.80, r, r, r * 0.80], M[m], sides=12), "hand.L")                       # noqa: E731
    out += [ring(tail + 0.01, 0.027, 0.030), ring(-0.30, 0.0225, 0.014), ring(0.30, 0.0225, 0.014), ring(0.62, 0.0225, 0.014), ring(neck - 0.02, 0.031, 0.045), ring(neck - 0.09, 0.024, 0.012)]
    out.append((mo.spike("foot", at(tail - 0.015), (-1, 0, 0), 0.085, 0.020, M["gold"], sides=6), "hand.L"))
    # the head: a crescent, three prongs with barbs (flat in the plane of x and y)
    c = at(neck + 0.03)
    arc = [c + A(0.055 + 0.105 * (1 - math.cos(a)), 0.150 * math.sin(a), 0) for a in np.linspace(-1.35, 1.35, ip.fewer(17, 9))]
    out.append((fp.rope("fork", arc, 0.017, M["gold"], sides=8), "hand.L"))
    out.append((fp.rope("neck", [c + A(-0.03, 0, 0), c + A(0.065, 0, 0)], [0.024, 0.020], M["gold"], sides=8), "hand.L"))
    for y, L, a in ((0, 0.34, 0.055), (0.146, 0.235, 0.135), (-0.146, 0.235, 0.135)):
        p = c + A(a, y, 0)
        out.append((mo.blade("prong", [p, p + A(L * 0.5, y * 0.10, 0), p + A(L, y * 0.10, 0)], [0.013, 0.014, 0.017, 0.0], [0.013, 0.011, 0.008, 0.0], (0, 0, 1), M["gold"], n=6), "hand.L"))
        e = p + A(L * 0.82, y * 0.10, 0)                      # the barbed point
        for q in (-1, 1):
            out.append((mo.blade("barb", [e + A(0.055, 0, 0), e + A(-0.005, 0.021 * q, 0), e + A(-0.060, 0.046 * q, 0)], [0.012, 0.011, 0.0], [0.007, 0.006, 0.0], (0, 0, 1), M["gold"], n=4), "hand.L"))
    if king:
        for y in (0.076, -0.076):
            out.append((bc.ellipsoid("gem", tuple(c + A(0.085, y, 0.0)), (0.026,) * 3, M["pearl"], 12, 9), "hand.L"))
    # a red tassel under it
    root = at(neck - 0.105)
    for i, (y, z) in enumerate(((0.020, 0.012), (-0.020, 0.012), (0.0, -0.022))):
        nm = f"scarfTuft{i}"
        P = [root + A(0, y, z), root + A(-0.05, y * 2.6, z * 2.6), root + A(-0.13, y * 3.4, z * 3.4), root + A(-0.22, y * 3.2, z * 3.2)]
        bc.spring(nm, [tuple(v) for v in P], "hand.L")
        for j in range(4 if bc.DETAIL > 0.6 else 3):
            e = A(0, 0.010 * math.cos(1.6 * j + i), 0.010 * math.sin(1.6 * j + i))
            out.append((mo.blade("tuft", [P[0] + e * 0.3, P[1] + e * 1.4, P[2] + e * 2.4, P[3] + e * (2.8 + 0.6 * (j % 2))], [0.008, 0.017, 0.016, 0.002], [0.005, 0.007, 0.005, 0.001], (0, y + 1e-3, z), M["sash"], n=7), "spring:" + nm))
    return out


# ---- its house -----------------------------------------------------------------------------------------------------------------------------------------------
def house(M, S, tris=9500):
    pts = np.array([S.at(t, g, 1.18) for t in np.linspace(-6.4, 0, 40) for g in np.linspace(-math.pi, math.pi, 12)] + [S.O])
    lo, hi = pts.min(0) - 0.06, pts.max(0) + 0.06
    f = lambda P: S(P)                                                                                                    # noqa: E731
    boxed(f, lo, hi)
    o = mo.piece("conch", f, M["conch"], tris=tris, step=0.0125, wear=0.014, keep=None)
    t, g, seam, mouth = S.where(sdf.points(o))
    for n, v in (("turn", t), ("girth", g), ("seam", seam), ("mouth", mouth)):
        mo.note(o, n, v)
    o["texel"] = 0.85
    return [(o, "conch")]


def rim(M, S, r=0.016, studs=9):
    """A band of gold round the mouth: the palace's mark on it."""
    n = ip.fewer(44, 20)
    P = [S.at(-0.02, g, 1.13) + S.T * 0.004 for g in np.linspace(-2.35, 2.15, n)]
    out = [(fp.rope("rim", P, r, M["gold"], sides=8), "conch")]
    for g in np.linspace(-1.9, 1.7, studs):
        p, w = S.lift(-0.13, g)
        out.append((bc.ellipsoid("stud", tuple(p + w * 0.004), (0.017,) * 3, M["pearl"], 10, 7), "conch"))
    return out


def crust(M, S, seed=11, n=15, weed=True):
    """What has settled on it: barnacles, a branch of coral, a sea flower, weed."""
    import build_kraken as bk
    rng, out = np.random.default_rng(seed), []
    for i in range(n):
        near = ((-2.6, 0.2), (-1.3, -0.5), (-7.4, 0.3))[i % 3]
        p, w = S.lift(near[0] + rng.normal(0, 0.16), near[1] + rng.normal(0, 0.16), -0.003)
        out.append((bk.barnacle(M, p, w + rng.normal(0, 0.12, 3), rng.uniform(0.018, 0.036)), "conch"))
    p, w = S.lift(-1.75, 1.00)                                # coral, on its left shoulder
    twigs = []
    def grow(a, d, L, r, left):
        b = a + d * L
        m = (a + b) / 2 + rng.normal(0, 0.010, 3)
        twigs.append(([a, m, b], [r, r * 0.88, r * 0.76], left))
        if left:
            e = unit(np.cross(d, rng.normal(0, 1, 3)))
            for q in (-1, 1):
                grow(b, unit(d + e * q * rng.uniform(0.45, 0.80) + Z * 0.12), L * rng.uniform(0.66, 0.86), r * 0.72, left - 1)
    grow(p - w * 0.015, unit(w + Z * 0.8), 0.090, 0.021, 3 if bc.DETAIL > 0.6 else 2)
    for P, r, left in twigs:
        o = fp.rope("coral", P if left else [*P, P[-1] + unit(P[-1] - P[-2]) * r[-1] * 0.8], r if left else [*r, r[-1] * 0.45], M["coral"], sides=6)
        k = len(o.data.vertices)
        mo.note(o, "warmth", (3 - left) / 3 * np.linspace(0.75, 1, k))
        out.append((o, "conch"))
    p, w = S.lift(-3.45, 0.62)                                # the sea flower, on the other
    e1 = unit(np.cross(w, X))
    e2 = np.cross(w, e1)
    out.append((fp.rope("stem", [p - w * 0.01, p + w * 0.030, p + w * 0.062], [0.040, 0.030, 0.036], M["flower"], sides=10), "conch"))
    m = 16 if bc.DETAIL > 0.6 else 9
    for i in range(m):
        a = 2 * math.pi * i / m
        d = e1 * math.cos(a) + e2 * math.sin(a)
        k = 0.9 + 0.35 * (i % 2)
        q = p + w * 0.060 + d * 0.022
        o = fp.rope("petal", ip.smooth([tuple(q), tuple(q + d * 0.030 * k + w * 0.034), tuple(q + d * 0.066 * k + w * 0.046), tuple(q + d * 0.090 * k + w * 0.026)], 5), np.linspace(0.0085, 0.004, 6), M["flower"], sides=4)
        mo.note(o, "warmth", np.linspace(0, 1, len(o.data.vertices)))
        out.append((o, "conch"))
    for i, (t, g, L) in enumerate(((-2.95, -0.15, 0.36), (-3.62, -0.35, 0.30), (-1.05, 0.35, 0.26)) if weed else ()):
        p, w = S.lift(t, g, -0.004)
        nm, side = f"scarfWeed{i}", unit(np.cross(w, Z))
        P = [p, p + w * 0.05 - Z * L * 0.25, p + w * 0.055 - Z * L * 0.6, p + w * 0.045 - Z * L]
        bc.spring(nm, [tuple(v) for v in P], "conch")
        for j, (o, k) in enumerate(((-0.6, 1.0), (0.5, 0.78), (0.1, 0.55))[:3 if bc.DETAIL > 0.6 else 2]):
            Q = [v + side * (0.022 * o + 0.012 * math.sin(2.1 * n + 2 * j)) * (0.4 + n * 0.5) * 1.3 - Z * (k - 1) * L * n / 3 * -1 for n, v in enumerate(P)]
            out.append((mo.blade("weed", Q, [0.006, 0.015, 0.011, 0.013, 0.002], [0.003, 0.003, 0.003, 0.002, 0.001], tuple(w + side * 0.4 * o), M["weed"], n=10), "spring:" + nm))
    return out


def lamp(M, S):
    """A pearl in a cage, on a hook at the door."""
    p, w = S.lift(-0.42, 0.62)
    e = A(-0.265, -0.150, 1.150)
    hook = ip.smooth([tuple(p - w * 0.02), tuple(p + w * 0.045 + Z * 0.05), tuple(p * 0.45 + e * 0.55 + A(-0.035, 0.01, 0.09)), tuple(e + A(0, 0.035, 0.055)), tuple(e + A(0.004, -0.030, 0.035)), tuple(e + A(0.004, -0.030, 0.0))], 14)
    out = [(fp.rope("hook", hook, np.linspace(0.016, 0.009, len(hook)), M["gold"], sides=7), "conch"), (bc.ellipsoid("boss", tuple(p), (0.034,) * 3, M["gold"], 12, 8), "conch")]
    q = A(*hook[-1])
    P = [q, q - Z * 0.06, q - Z * 0.125, q - Z * 0.23]
    bc.spring("lanternPearl", [tuple(v) for v in P], "conch")
    c = q - Z * 0.165
    B = "spring:lanternPearl"
    out.append((fp.rope("chain", [q, q - Z * 0.105], 0.0050, M["gold"], sides=5), B))
    out.append((bc.ellipsoid("glow", tuple(c), (0.041,) * 3, M["lamp"], 16, 11), B))
    for i in range(6):
        a = 2 * math.pi * i / 6
        d = A(math.cos(a), math.sin(a), 0)
        out.append((fp.rope("cage", [c + Z * 0.060, c + d * 0.036 + Z * 0.044, c + d * 0.052, c + d * 0.036 - Z * 0.044, c - Z * 0.060], 0.0048, M["gold"], sides=4), B))
    out += [(bc.ellipsoid("cap", tuple(c + Z * 0.060), (0.026, 0.026, 0.013), M["gold"], 10, 6), B), (bc.ellipsoid("cap", tuple(c - Z * 0.060), (0.020, 0.020, 0.012), M["gold"], 10, 6), B)]
    out.append((mo.blade("tail", [c - Z * 0.062, c - Z * 0.10, c - Z * 0.150], [0.006, 0.013, 0.001], [0.006, 0.010, 0.001], (0, 1, 0), M["sash"], n=5), B))
    return out


# ---- skeleton -----------------------------------------------------------------------------------------------------------------------------------------------
def rig(S):
    a = LEG(1)
    J = mirror_joints({"hips": tuple(HIP), "spine": tuple(SPINE), "chest": tuple(CHEST), "neck": tuple(NECK), "head": tuple(HEAD), "head_top": tuple(TOP),
                       "shoulder.L": tuple(LSH), "elbow.L": tuple(LEL), "wrist.L": tuple(LWR), "hand_end.L": tuple(LEND), "hip.L": tuple(a[0]), "knee.L": tuple(a[1]), "ankle.L": tuple(a[2]), "toe.L": tuple(a[3])})
    J.update({"shoulder.R": tuple(RSH), "elbow.R": tuple(REL), "wrist.R": tuple(RWR), "hand_end.R": tuple(REND)})
    chains = be.both([([n + ".L" for n in BONES[k]], [tuple(p) for p in LEG(k)], "hips") for k in (0, 2)] + [(["eye.L"], [tuple(p) for p in EYE(1)], "head"), (["jaw.L"], [tuple(p) for p in JAW(1)], "head")])
    chains += [(["claw.R"], [RHINGE, RWR + A(0, -0.76, 0.06)], "hand.R"), (["claw.L"], [LHINGE, LWR + A(0, -0.46, 0.03)], "hand.L"), (["conch"], [S.mouth, S.mouth + (S.O - S.mouth) * 0.9], "hips")]
    be.rig(chains)
    return J


# ---- poses ---------------------------------------------------------------------------------------------------------------------------------------------------
# hip: how far the body is moved; pel, ch, hd: how body, front and head are turned (deg); sh: the conch by itself; ey: the eyes' stalks (forward, apart, back and forth);
# jw: the jaws; rw, lw: where the wrists are (carried by the front); ra, la: (how far to its left the claw points, up, rolled); rc, lc: open (deg);
# f0..f5: the points of the feet (left: front, middle, back; right); tuck: how far it has gone indoors.
FEET = [LEG(k)[3] * A(q, 1, 1) for _, q in SIDES for k in range(3)]
STAND = dict(hip=(0, 0, 0), pel=(0, 0, 0), ch=(0, 0, 0), hd=(0, 0, 0), sh=(0, 0, 0), ey=(0, 0, 0), jw=0.0, tuck=0.0,
             rw=(-0.36, -0.52, 0.60), ra=(66, 6, 0), rc=0.0, lw=(0.46, -0.44, 0.66), la=(28, 4, -96), lc=2.0, **{f"f{i}": tuple(p) for i, p in enumerate(FEET)})


def claw_turn(az, el, roll):
    """A claw that reaches ahead at rest: turned to its left, up, and about itself."""
    return turn_matrix(0, 0, az) @ turn_matrix(-el, 0, 0) @ turn_matrix(0, roll, 0)


def solve(p, v):
    t = float(np.clip(v["tuck"], 0, 1))
    p.move("hips", v["hip"])
    p.turn("hips", *v["pel"])
    p.turn("spine", *(0.4 * np.array(v["ch"])))
    p.turn("chest", *(0.6 * np.array(v["ch"])))
    B = p.of("hips")
    p.move("spine", B @ A(0, 0.34, 0.02) * t)
    p.turn("neck", *(0.4 * np.array(v["hd"])))
    p.turn("head", *(0.6 * np.array(v["hd"])))
    p.turn("conch", *v["sh"])
    s = 1 - 0.30 * t
    p.size["spine"] = (s, s, s)
    for n, q in SIDES:
        f, w, d = v["ey"]
        p.turn(f"eye.{n}", x=f + d * q + 70 * t, y=w * q)
        p.turn(f"jaw.{n}", x=-v["jw"], y=0.6 * v["jw"] * q)
    C = p.of("chest")
    for n, rest, (w, a, c) in (("R", (REND, RWR), (v["rw"], v["ra"], v["rc"])), ("L", (LEND, LWR), (v["lw"], v["la"], v["lc"]))):
        q = 1 if n == "L" else -1
        p.reach(f"upper_arm.{n}", f"forearm.{n}", p.at("chest", w), C @ A(q, 0.5, 0.55))
        p.D[f"hand.{n}"] = C @ claw_turn(*a)
        p.D[f"claw.{n}"] = p.of(f"hand.{n}") @ turn_matrix(-c)
    for i in range(6):
        k, n, q = i % 3, "LR"[i // 3], 1 if i < 3 else -1
        a, b, c = [f"{x}.{n}" for x in BONES[k]]
        g = 1 - 0.55 * t
        p.size[a] = (g, g, g)
        p.move(a, B @ A(-0.09 * q, 0.22 - 0.05 * k, 0.03) * t)
        root, foot = p.at(a), np.asarray(v[f"f{i}"], dtype=float)
        o = foot - root
        o[2] = 0
        o = unit(o)
        lean = 0.075 + 0.10 * np.clip(foot[2] - 0.02, 0, 0.5)
        p.reach(a, b, foot + Z * 0.495 - o * lean, Z + 0.45 * o)
        side0, side1 = np.cross(Z, OUT[k] * A(q, 1, 1)), np.cross(Z, o)
        p.aim(c, foot - p.at(c), side1, side0)


def foot(i, dx=0.0, dy=0.0, dz=0.0):
    return tuple(FEET[i] + A(dx, dy, dz))


def feet(dx=0.0, dy=0.0, spread=0.0, dz=0.0):
    """All six: moved, and further apart."""
    return {f"f{i}": tuple(FEET[i] * A(1 + spread, 1, 1) + A(dx, dy, dz)) for i in range(6)}


def idle_keys(arm):
    """It breathes, looks about with one eye after the other, chews."""
    keys = []
    for i in range(9):
        t = i / 8
        s, c = math.sin(2 * math.pi * t), math.cos(2 * math.pi * t)
        keys.append((1 + 12 * i, dict(hip=(0.006 * s, 0, 0.012 * s), pel=(1.2 * s, 0, 0), ch=(-1.5 * s, 0, 1.5 * c), hd=(0, 0, [0, 6, 8, 3, 0, -5, -8, -4, 0][i]), sh=(2.0 * c, 1.0 * s, 0), ey=(3 * s, 3 * c, [0, 8, 2, -9, -3, 6, 10, -4, 0][i]),
                                      jw=5 + 5 * math.sin(6 * math.pi * t), rw=(-0.36, -0.52, 0.60 + 0.012 * s), rc=2 + 2 * c, lw=(0.46, -0.44, 0.66 + 0.010 * s), la=(28, 4 + 2 * s, -96 + 2 * c))))
    be.film(arm, STAND, keys, solve, loop=True)


def scuttle(arm, frames, stride, lift, lean, bob, n=12, stand=0.58, sway=2.0, **more):
    """Three feet and three feet by turns."""
    keys = []
    for i in range(n + 1):
        t = i / n
        s, c = math.sin(2 * math.pi * t), math.cos(2 * math.pi * t)
        k = dict(hip=(0.012 * c, 0, bob * math.cos(4 * math.pi * t)), pel=(lean, sway * 0.7 * c, sway * s), ch=(-0.4 * lean, 0, -sway * 0.8 * s), sh=(-lean * 0.3 + 2.5 * math.sin(4 * math.pi * t - 0.7), 2.0 * s, 0), ey=(4 * math.sin(4 * math.pi * t), 0, 0),
                 jw=5 + 4 * s, rw=(-0.36, -0.52, 0.60 + 0.010 * c), lw=(0.46, -0.44, 0.66 - 0.012 * c), la=(28, 4, -96 + 3 * s))
        for j in range(6):
            fwd, up = be.step(t + (0.0 if j in (0, 2, 4) else 0.5) + 0.04 * (j % 3), stand)
            k[f"f{j}"] = foot(j, 0.02 * up * (1 if j < 3 else -1), -stride * fwd, lift * up)
        for a, b in more.items():
            k[a] = tuple(np.array(k.get(a, STAND[a])) + b)
        keys.append((1 + round(i * (frames - 1) / n), k))
    be.film(arm, STAND, keys, solve, 1 if frames < 20 else 2, loop=True)


def walk_keys(arm):
    scuttle(arm, 29, 0.17, 0.12, 2, 0.010)


def run_keys(arm):
    scuttle(arm, 17, 0.27, 0.17, 7, 0.016, n=8, stand=0.52, sway=3.5, la=A(-6, 0, 26))


GUARD = dict(rw=(-0.33, -0.55, 0.64), ra=(74, 10, 0))


def jump_keys(arm):
    """(The game drives this clip by height: take-off 13, top 19, falling 26, touch-down 28.)"""
    crouch = dict(hip=(0, 0, -0.15), pel=(3, 0, 0), sh=(-5, 0, 0), ey=(10, 0, 0), **feet(0, 0, 0.06))
    drawn = {f"f{i}": tuple(FEET[i] * A(0.82, 0.8, 1) + A(0, 0.02, 0.24)) for i in range(6)}
    reach = {f"f{i}": tuple(FEET[i] * A(1.04, 1, 1) + A(0, 0, 0.02)) for i in range(6)}
    be.film(arm, STAND, [(1, {}), (8, crouch), (13, dict(hip=(0, 0, 0.06), pel=(-6, 0, 0), sh=(7, 0, 0), ey=(-10, 0, 0), **feet(0, 0, -0.10, 0.06))), (19, dict(hip=(0, 0, 0.08), pel=(2, 0, 0), sh=(2, 0, 0), jw=14, rc=16, **drawn)), (26, dict(hip=(0, 0, 0.06), pel=(4, 0, 0), sh=(-6, 0, 0), **reach)),
                         (29, crouch), (40, {})], solve)


def hit_keys(arm):
    be.film(arm, STAND, [(1, {}), (4, dict(hip=(0.02, 0.09, -0.05), pel=(-8, 5, 6), ch=(-7, 0, -8), hd=(-8, 0, -10), sh=(9, -4, 0), ey=(-26, 10, 0), jw=26, rw=(-0.42, -0.46, 0.68), ra=(40, 18, 0), rc=22, la=(34, 12, -84))),
                         (9, dict(hip=(0.015, 0.07, -0.05), pel=(-4, 2, 3), ch=(-3, 0, -4), sh=(-5, 2, 0), ey=(12, -4, 0), jw=12, rw=(-0.39, -0.49, 0.64), ra=(54, 12, 0), rc=8)), (20, {})], solve)


@bc.hit(14)
def wave_keys(arm):
    """It rears, claws apart, and clacks: three times."""
    up = dict(hip=(0, 0.05, 0.07), pel=(-15, 0, 0), hd=(6, 0, 0), sh=(6, 0, 0), ey=(-6, 12, 0), jw=20, rw=(-0.52, -0.40, 0.80), ra=(6, 52, 0), lw=(0.52, -0.40, 0.78), la=(20, 20, -120), **{f"f{i}": foot(i, 0.05 * q, -0.12, 0.40) for i, q in ((0, 1), (3, -1))})
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0, -0.08), pel=(4, 0, 0))), (14, {**up, "rc": 34}), (17, {**up, "rc": -2}), (22, {**up, "rc": 36}), (25, {**up, "rc": -2}), (30, {**up, "rc": 36}), (33, {**up, "rc": -2}), (38, {**up, "rc": 6}), (50, {})], solve)


@bc.hit(20)
def smash_keys(arm):
    """The shield claw up over its head, shut like a fist, and down; it sticks there a moment."""
    high = dict(hip=(0.02, 0.09, 0.08), pel=(-17, -4, -8), ch=(-6, 0, -8), hd=(12, 0, 8), sh=(9, 0, 0), ey=(8, 6, 0), jw=22, rw=(-0.34, -0.26, 0.96), ra=(6, 78, 20), rc=-2, la=(30, 14, -80), **{f"f{i}": foot(i, 0, -0.06, 0.16) for i in (0, 3)})
    low = dict(hip=(0.0, -0.16, -0.17), pel=(17, 3, 9), ch=(9, 0, 8), hd=(-18, 0, -8), sh=(-9, 0, 0), ey=(4, 0, 0), jw=6, rw=(-0.24, -0.66, 0.46), ra=(16, -8, 40), rc=-2, la=(40, 8, -70), **feet(0, 0, 0.04))
    be.film(arm, STAND, [(1, {}), (10, high), (16, {**high, "hip": (0.02, 0.11, 0.10), "ra": (6, 88, 20)}), (18, dict(hip=(0.01, -0.02, 0.04), pel=(-2, 0, 0), ch=(0, 0, 0), sh=(4, 0, 0), jw=26, rw=(-0.30, -0.60, 0.92), ra=(10, 40, 30), rc=-2)), (20, low),
                         (28, {**low, "hip": (0.01, -0.15, -0.16)}), (33, {**low, "hip": (0.0, -0.13, -0.15), "sh": (-5, 3, 0), "pel": (15, 5, 9)}), (36, {**low, "hip": (0.02, -0.12, -0.13), "sh": (-5, -3, 0), "pel": (13, -3, 7)}), (50, {})], solve)


@bc.hit(16)
def thrust_keys(arm):
    """Back on its hind legs, and forward behind the trident."""
    back = dict(hip=(0, 0.15, -0.03), pel=(-3, 0, 20), ch=(0, 0, 12), hd=(0, 0, -26), sh=(4, 0, 0), ey=(6, 0, 0), rw=(-0.30, -0.56, 0.64), ra=(70, 4, 0), lw=(0.42, -0.16, 0.76), la=(-76, 2, -6), **feet(0, 0.03))
    out = dict(hip=(0, -0.24, -0.07), pel=(5, 0, -16), ch=(2, 0, -14), hd=(-2, 0, 22), sh=(-7, 0, 0), ey=(-4, 0, 0), jw=20, rw=(-0.42, -0.38, 0.62), ra=(40, 0, 0), lw=(0.24, -0.66, 0.70), la=(-62, 0, -6), f0=foot(0, 0, -0.26), f3=foot(3, 0, -0.18), f1=foot(1, 0, -0.10), f4=foot(4, 0, -0.10))
    be.film(arm, STAND, [(1, {}), (9, back), (13, {**back, "hip": (0, 0.17, -0.04)}), (16, out), (21, {**out, "hip": (0, -0.23, -0.07)}), (36, {})], solve)


@bc.hit(18)
def bubble_keys(arm):
    """It swells, and blows - six bubbles, swinging its face from one side to the other (18 to 34)."""
    full = dict(hip=(0, 0.06, 0.06), pel=(-11, 0, 0), ch=(-5, 0, 0), sh=(7, 0, 0), ey=(-16, 6, 0), jw=4, rw=(-0.50, -0.46, 0.60), ra=(26, 0, 0), la=(16, 6, -100))
    blow = lambda y: dict(hip=(0, -0.05, -0.03), pel=(5, 0, 0.4 * y), ch=(3, 0, 0.4 * y), hd=(4, 0, 0.6 * y), sh=(-4, 0, 0), ey=(10, 8, 0), jw=34, rw=(-0.54, -0.42, 0.58), ra=(14, -4, 0), la=(10, 4, -100))           # noqa: E731
    be.film(arm, STAND, [(1, {}), (9, full), (15, {**full, "hip": (0, 0.08, 0.08)}), (18, blow(-24)), (22, blow(-12)), (26, blow(0)), (30, blow(12)), (34, blow(24)), (48, {})], solve)


def reel_keys(arm):
    """Its guard broken: thrown back, the claw flung wide, its eyes going round (held from 8 to 44; up again by 58)."""
    keys = [(1, {}), (4, dict(hip=(0, 0.12, -0.02), pel=(-14, 0, -10), ch=(-8, 0, -8), sh=(12, 0, 0), ey=(-30, 14, 0), jw=30, rw=(-0.52, -0.30, 0.74), ra=(-30, 34, 0), rc=26, la=(40, 20, -80)))]
    for i, f in enumerate((8, 14, 20, 26, 32, 38, 44)):
        s, c = math.sin(math.pi * i / 2), math.cos(math.pi * i / 2)
        keys.append((f, dict(hip=(0.03 * s, 0.10, -0.13), pel=(-6 + 3 * c, 5 * s, -6), ch=(-3, 0, -6 + 4 * s), hd=(4, 0, 8 * s), sh=(5 * c, 6 * s, 0), ey=(-14 + 20 * c, 6, 24 * s), jw=16 + 6 * c, rw=(-0.52, -0.34, 0.52), ra=(-22 + 3 * s, -22, 0), rc=18, la=(44, -4, -76 + 4 * s), **feet(0, 0, 0.08))))
    be.film(arm, STAND, keys + [(58, {})], solve)


INDOORS = dict(tuck=1.0, ey=(20, -8, 0), rw=(-0.24, -0.40, 0.64), ra=(78, 2, 0), rc=-2, lw=(0.18, -0.30, 0.66), la=(-84, 0, -20), **{f"f{i}": tuple(FEET[i] * A(0.36, 0.30, 0) + A(0, -0.16, 0.36)) for i in range(6)})


def fall_keys(arm):
    """In at the door, all of it, the claw for a lid; the conch comes down, rocks, and lies on its side."""
    be.film(arm, STAND, [(1, {}), (6, dict(hip=(0, 0.06, 0.05), pel=(-10, 0, 0), ey=(-26, 10, 0), jw=30, rw=(-0.50, -0.36, 0.76), ra=(10, 30, 0), rc=24)), (14, {**INDOORS, "hip": (0, 0.04, -0.06), "pel": (-2, 0, 0)}), (18, {**INDOORS, "hip": (0, 0.02, -0.33), "pel": (6, 6, 0)}),
                         (23, {**INDOORS, "hip": (0.06, 0.0, -0.24), "pel": (0, 26, 6)}), (28, {**INDOORS, "hip": (0.16, 0.0, -0.30), "pel": (0, 62, 14)}), (33, {**INDOORS, "hip": (0.14, 0.0, -0.27), "pel": (0, 52, 12)}), (38, {**INDOORS, "hip": (0.16, 0.0, -0.30), "pel": (0, 60, 14)}), (48, {**INDOORS, "hip": (0.16, 0.0, -0.30), "pel": (0, 58, 14)})], solve)


# ---- all of it ------------------------------------------------------------------------------------------------------------------------------------------------
def crab(M, king=False):
    P = body(M, king) + face(M) + arms(M)
    for k in range(3):
        L = leg(M, k)
        P += L + mo.mirrored(L)
    return P


def parts():
    S = Conch()
    J, M = rig(S), mats()
    P = crab(M) + house(M, S)
    if not os.environ.get("ONLY"):
        P += trident(M) + rim(M, S) + crust(M, S) + lamp(M, S)
    return J, M, P


R = {"hips": (0.22, 0.20), "spine": (0.22, 0.20), "chest": (0.26, 0.20), "neck": 0.10, "shoulder": 0.07, "elbow": 0.07, "wrist": 0.09, "hip": 0.05, "knee": 0.04, "ankle": 0.03, "toe": 0.02}
MOVES = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Smash": smash_keys, "Combo2": thrust_keys, "Combo3": bubble_keys, "Reel": reel_keys, "Fall": fall_keys}


def recipe_crab():
    bc.STYLE["origin"] = True
    J, M, P = parts()
    return J, R, M, P, H, MOVES
