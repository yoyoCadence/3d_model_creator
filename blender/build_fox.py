"""狐面靈 Kitsune Wraith, the monster of the shrine above the clouds (build_monsters.py --char fox).

Whoever kept the shrine is long gone; the mask, the robe and three tails still go their rounds. Nothing holds it up, its hem goes out in blue
fox-fire, and three small flames keep it company.
"""
from __future__ import annotations

import math

import bpy
import numpy as np
from mathutils import Vector

import anime_parts as ap
import build_character as bc
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints
from sdf import ball, blend, carve, cone, egg, tube

H = 1.95
V = Vector
C = np.array([0.0, -0.030, 1.615])                          # the middle of the head
two = lambda fn: [fn(-1), fn(1)]                                                      # noqa: E731


LOOK = dict(robe="#453F7C", lining="#221D47", cloud="#2B2658", hem=("#4C7FD8", "#A9E6FF"), hem_glow=("#16348C", "#2376E6", "#6CC8FF"), white="#EDE8E0", red="#C9361F", mask="#F4EEE2",
            stroke="#C8301B", rim="#C99A3A", fur="#F2EEE8", fur_dim="#CFCBE0", tip=("#8FD0FF", "#3FA4FF"), skin="#B9C6E4", skin_dim="#8D9CCB", finger=("#A8E4FF", "#45ACFF"),
            flame=("#C4F0FF", "#57B8FF", "#1F63EE", "#1A2FB0"))


def burning(m, dim, hem, glow):
    """Cloth woven with clouds, its hem going out in fire."""
    p = mo.Paint(m)
    p.lay(p.mul(p.step(p.noise(5, 5, at=p.stretch((1, 1, 0.4))), 0.44, 0.72), 0.45), dim)
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(13, 6, 0.7), 0.5), 0.55))
    p.lay(p.step(t, 0.42, 0.80), hem[0])
    p.lay(p.step(t, 0.80, 1.10), hem[1])
    p.glow(p.mul(p.step(t, 0.45, 1.0), 0.95), p.ramp(t, *zip((0.42, 0.74, 1.0), glow)), dark=False)
    return p


def mats(**look):
    c = {**LOOK, **look}
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.06, "noise_scale": 6, **k})                # noqa: E731
    M = dict(
        robe=m("robe", c["robe"], 0.90, bump="wool", bump_strength=0.5), lining=m("lining", c["lining"], 0.95, bump="wool", bump_strength=0.4),
        white=m("white", c["white"], 0.85, bump="wool", bump_strength=0.4), red=m("red", c["red"], 0.70, bump="cloth", bump_strength=0.3), straw=m("straw", "#D8B878", 0.88, bump="cloth", bump_strength=0.5),
        gold=m("gold", "#D9A441", 0.30, metal=0.9, bump="metal", bump_strength=0.10), mask=m("mask", c["mask"], 0.34, noise=0.02), fur=m("fur", c["fur"], 0.80, noise=0.05, bump="strand", bump_strength=0.7),
        skin=m("skin", c["skin"], 0.55, noise=0.05), flame=m("flame", c["flame"][1], 0.5, noise=0.0, emit_strength=1.7), dark=m("dark", "#0C0A1C", 0.95))
    for k in ("robe", "lining"):
        burning(M[k], c["cloud"], c["hem"], c["hem_glow"])
    p = mo.Paint(M["fur"])
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(16, 4), 0.5), 0.35))
    p.lay(p.mul(p.step(p.noise(9, 4), 0.50, 0.75), 0.20), c["fur_dim"])
    p.lay(p.step(t, 0.50, 0.95), c["tip"][0])
    p.glow(p.mul(p.step(t, 0.55, 1.0), 0.85), c["tip"][1], dark=False)
    p = mo.Paint(M["mask"])                                  # lacquer: vermilion strokes, a flame on the brow, gold round the eyes
    at = lambda x, z: (x, C[2] + z)                                                   # noqa: E731
    L = []
    for q in (-1, 1):
        L += [(*at(0.012 * q, 0.028), *at(0.052 * q, 0.060), 0.0062, 0.0014), (*at(0.052 * q, 0.060), *at(0.086 * q, 0.070), 0.0052, 0.0006),        # brows
              (*at(0.098 * q, -0.018), *at(0.058 * q, -0.030), 0.0066, 0.0008), (*at(0.096 * q, -0.036), *at(0.052 * q, -0.046), 0.0060, 0.0008), (*at(0.088 * q, -0.053), *at(0.048 * q, -0.060), 0.0052, 0.0008)]  # whiskers
    L += [(*at(0, 0.060), *at(0, 0.100), 0.0080, 0.0006), (*at(0.0, 0.058), *at(0.013, 0.084), 0.0062, 0.0006), (*at(0.0, 0.058), *at(-0.013, 0.084), 0.0062, 0.0006)]
    p.lay(p.capsules(L, front=C[1] - 0.02), c["stroke"], 0.30)
    E = [(*at((0.044 + dx) * q, 0.013 + dz), *at((0.072 + dx) * q, 0.028 + dz), 0.0145, 0.0060) for q in (-1, 1) for dx, dz in ((0, 0),)]
    p.lay(p.capsules(E, front=C[1] - 0.02), c["rim"], 0.30)
    p.lay(p.capsules([(*at(0, -0.030), *at(0, -0.036), 0.0100, 0.0060)], front=C[1] - 0.150), "#1C1622", 0.25)                     # nose
    p.lay(p.capsules([(*at(0.004 * q, -0.0565), *at(0.040 * q, -0.0600), 0.0032, 0.0010) for q in (-1, 1)], front=C[1] - 0.04), "#7A1A12")
    p.lay(p.mul(p.step(p.cracks(7, 0.10), 0.010, 0.003), p.step(p.noise(4, 3), 0.52, 0.60)), "#B8A98C")                             # the lacquer has cracked
    p = mo.Paint(M["flame"])
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(20, 3), 0.5), 0.4))
    p.glow(1.0, p.ramp(t, *zip((0.0, 0.22, 0.6, 1.0), c["flame"])), dark=False)
    p = mo.Paint(M["skin"])
    t = p.attr("warmth")
    p.lay(p.mul(p.step(p.noise(12, 4), 0.45, 0.70), 0.4), c["skin_dim"])
    p.lay(p.step(t, 0.2, 0.9), c["finger"][0])
    p.glow(p.mul(p.step(t, 0.25, 1.0), 0.9), c["finger"][1], dark=False)
    return M


def rig():
    return mirror_joints({
        "hips": (0, 0, 0.98), "spine": (0, 0, 1.11), "chest": (0, 0, 1.28),
        "neck": (0, 0.004, 1.450), "head": (0, 0, 1.505), "head_top": (0, -0.010, 1.80),
        "shoulder.L": (0.150, 0, 1.400), "elbow.L": (0.300, 0.030, 1.170),
        "wrist.L": (0.385, -0.130, 0.995), "hand_end.L": (0.412, -0.205, 0.915),
        "hip.L": (0.08, 0, 0.92), "knee.L": (0.085, 0.020, 0.56), "ankle.L": (0.085, 0.080, 0.24), "toe.L": (0.085, 0.020, 0.16),
    })


J = rig()
j = {k: np.array(v, dtype=float) for k, v in J.items()}


def boxed(f, lo, hi):
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    f.centre, f.reach = (lo + hi) / 2, (hi - lo) / 2
    return f


def trunk():
    return blend(0.05, egg((0, 0.006, 1.270), (0.128, 0.088, 0.170)), egg((0, 0.002, 1.090), (0.112, 0.084, 0.140)), *two(lambda q: tube([(0.028 * q, 0.018, 1.440, 0.034), (0.080 * q, 0.012, 1.424, 0.038), (0.135 * q, 0.004, 1.398, 0.044)])))


# ---- robe ----------------------------------------------------------------------------------------------------------------------------------------
def jacket(M):
    body = trunk()
    jk = ip.Jacket(J, body, dict(r=(0.046, 0.050, 0.048), past=-0.004, drop=0.46, back=0.62, start=0.55, thick=0.036, hang=(0.030, 0.150)))
    neck = lambda P: ((np.abs(P[:, 0]) < np.interp(P[:, 2], [1.300, 1.340, 1.412, 1.436], [0.0, 0.016, 0.052, 0.060])) & (P[:, 1] < -0.03) & (P[:, 2] > 1.300)) | ((np.hypot(P[:, 0] / 0.060, P[:, 1] / 0.074) < 1) & (P[:, 2] > 1.375))   # noqa: E731
    jk.chains()
    top = jk.build("jacket", M["robe"], M["lining"], 1.030, neck, step_mm=9.0, tris=6000)
    under = sdf.mesh("under", sdf.grow(body, -0.006), (-0.10, -0.13, 1.26), (0.10, 0.10, 1.47), 0.009, M["white"], keep=lambda P: (P[:, 1] < 0.06) & (P[:, 2] > 1.27), tris=500)
    half = [(0.054, -0.060, 1.414), (0.062, 0.0, 1.436), (0.043, 0.056, 1.446), (0.0, 0.070, 1.449)]
    ring = half + [(-x, y, z) for x, y, z in half[-2::-1]]
    path = ip.smooth([(-0.004, -0.13, 1.325), (-0.016, -0.13, 1.350)] + ring[::-1] + [(0.012, -0.13, 1.348), (-0.030, -0.13, 1.275), (-0.070, -0.13, 1.180), (-0.090, -0.12, 1.110)], 60)
    lift = np.interp(np.linspace(0, 1, 61), [0, 0.12, 0.5, 1], [0.0005, 0.002, 0.003, 0.0045])
    up = lambda d: [(x, y, z + (d if z < 1.405 else d * 1.4)) for x, y, z in path]       # noqa: E731
    cloth = [top, under, ip.band("collar", jk.field, path, 0.036, M["red"], lift=lift, thick=0.004), ip.band("collar_in", jk.field, up(0.017)[4:], 0.018, M["white"], lift=lift[4:] - 0.0012, thick=0.002, across=2)]
    out = []
    for o in cloth:
        P = ip.skin_points(o)
        W = jk.weights(P, low=(1.24, 1.13))
        k = sdf.step(-P[:, 2], -1.10, -1.04)
        W["hips"], W["spine"] = W["spine"] * k, W["spine"] * (1 - k)
        sdf.skin(o, W)
        deep = np.zeros(len(P))
        for a in jk.arms.values():
            low = min(a["low"].z, a["inner"].z)
            deep = np.maximum(deep, sdf.step(a["sx"] * P[:, 0], 0.17, 0.24) * sdf.step(P[:, 2], a["cuff"].z - 0.02, low))
        mo.note(o, "warmth", deep if o is top else 0)
        out.append((o, "skinned"))
    return jk, out


def skirt_at(u, t, off=0.0):
    a = 2 * math.pi * u - math.pi / 2
    r = float(np.interp(t, [0, 0.12, 0.45, 0.75, 1.0], [0.120, 0.138, 0.215, 0.215, 0.150])) + off
    r += 0.014 * math.sin(a * 9 + 0.4) * (0.35 + t) + 0.014 * math.sin(a * 5 + 1) * t
    return (r * math.cos(a), r * math.sin(a) * 0.86 + 0.30 * t ** 2.2, 1.075 - 0.930 * t)


def robe(M):
    out, names = [], []
    for k in range(8):
        names.append(f"ghost{k}")
        bc.spring(names[-1], [skirt_at(k / 8, t) for t in (0.10, 0.34, 0.58, 0.80, 0.99)], "hips")
    chains = "spring:" + ",".join(names)
    out.append((mo.ragged("robe", lambda u, t: skirt_at(u, t * 0.80, 0.012), 72, 18, M["robe"], M["lining"], 9, depth=0.38, seed=7, closed=True), chains))
    out.append((mo.ragged("robe_in", lambda u, t: skirt_at(u + 0.03, t, -0.012), 60, 18, M["robe"], M["lining"], 7, depth=0.46, seed=21, closed=True), chains))
    # the straw rope of the shrine round its waist, its ends down in front, folded papers from it
    n, w = 96, 0.0135
    for s in range(3):
        P = []
        for i in range(n):
            a = 2 * math.pi * i / n
            g = a * 9 + 2 * math.pi * s / 3
            r = 0.136 + 0.0105 * math.cos(g)
            P.append((r * math.cos(a), r * math.sin(a) * 0.86, 1.060 + 0.0105 * math.sin(g) + 0.012 * math.sin(a)))
        out.append((fp.rope("shimenawa", P, w, M["straw"], closed=True, sides=7), "hips"))
        out[-1][0]["least"] = 1.0                            # (thinned out further it comes apart)
    out.append((bc.ellipsoid("knot", (0, -0.140, 1.046), (0.030, 0.024, 0.028), M["straw"], 14, 10), "hips"))
    for q in (-1, 1):
        P = [np.array(skirt_at(0.018 * q * (1 + 1.4 * t), t, 0.034)) for t in (0.03, 0.10, 0.18, 0.27, 0.36)]
        out.append((fp.rope("rope_end", ip.smooth(P, 8), [0.011] * 7 + [0.017, 0.003], M["straw"], sides=7), chains))
    for k, a in enumerate((-0.17, -0.09, 0.09, 0.17, 0.33, 0.50, 0.67)):         # shide
        rows, x = [], 0.0
        c0 = np.array(skirt_at(a % 1, 0.045, 0.026))
        d = np.array([math.cos(2 * math.pi * a - math.pi / 2), 0.86 * math.sin(2 * math.pi * a - math.pi / 2), 0])
        d /= np.linalg.norm(d)
        side = np.array([-d[1], d[0], 0])
        for i in range(4):
            z = -0.052 * i
            for e in (0, 1):
                m = np.array(skirt_at(a % 1, 0.045 - (z - 0.050 * e) / 0.930, 0.024 + 0.004 * (i % 2)))
                m = m + side * (0.018 * ((i % 2) * 2 - 1) * 0.55)
                rows.append([m - side * 0.018, m + side * 0.018])
        o = ip.grid_mesh("shide", rows, M["white"])
        bc.solidify(o, 0.0025)
        bc.apply_modifiers(o)
        bc.shade(o, True, 20)
        o["cloth"] = True
        out.append((o, chains))
    return out


# ---- the mask --------------------------------------------------------------------------------------------------------------------------------------
def head(M, oni=False):
    """oni: the mask of an ogre, its mouth open on two rows of gold."""
    s = lambda x, y, z: tuple(C + np.array((x, y, z)))                                # noqa: E731
    f = blend(0.030, egg(s(0, 0.0, 0.020), (0.104, 0.094, 0.104)), egg(s(0, -0.018, -0.032), (0.080, 0.078, 0.066)), cone(s(0, -0.070, -0.020), s(0, -0.162, -0.038), 0.046, 0.0165))
    f = blend(0.020, f, *two(lambda q: egg(s(0.062 * q, -0.052, -0.030), (0.036, 0.034, 0.028))), cone(s(0, -0.075, 0.060), s(0, -0.140, -0.016), 0.020, 0.010))
    if oni:                                                  # brows that knot over the nose, high cheeks
        f = blend(0.012, f, *two(lambda q: tube([(*s(0.012 * q, -0.110, 0.020), 0.013), (*s(0.046 * q, -0.100, 0.048), 0.015), (*s(0.088 * q, -0.062, 0.070), 0.010)])), *two(lambda q: egg(s(0.066 * q, -0.072, -0.026), (0.026, 0.024, 0.018), (0, 0.4 * q, 0))))
    face = f
    for q in (-1, 1):                                        # ears: thin shells, cupped forward
        f = blend(0.012, f, sdf.sheet(s(0.026 * q, -0.010, 0.092), s(0.092 * q, -0.004, 0.066), s(0.090 * q, 0.012, 0.218), 0.0105))
    f = carve(f, blend(0.004, *two(lambda q: egg(s(0.066 * q, -0.030, 0.122), (0.017, 0.020, 0.050), (0, 0.16 * q, 0)))), 0.010)
    slit = lambda q: tube([(*s(0.036 * q, -0.120, 0.010), 0.0062), (*s(0.058 * q, -0.110, 0.0185), 0.0090), (*s(0.080 * q, -0.092, 0.032), 0.0030)])          # noqa: E731
    f = carve(f, blend(0.002, *two(slit)), 0.003)
    f = carve(f, sdf.grow(egg(s(0, 0.018, 0.0), (0.090, 0.090, 0.110)), 0.0), 0.004)
    grin = [(-0.074, -0.058, -0.036), (-0.050, -0.094, -0.058), (-0.018, -0.142, -0.066), (0.0, -0.156, -0.066)]
    grin = np.array(ip.smooth([s(*p) for p in grin] + [s(-x, y, z) for x, y, z in grin[-2::-1]], 24))
    if oni:
        f = carve(f, tube([(*p, 0.0125 * min(1.0, 0.25 + 3 * t * (1 - t) * 1.3)) for p, t in zip(grin, np.linspace(0, 1, 25))]), 0.003)
    m = sdf.mesh("mask", f, s(-0.125, -0.195, -0.115), s(0.125, 0.05, 0.245), 0.0048, M["mask"], keep=lambda P: P[:, 1] < C[1] + 0.018 + 0.06 * np.clip((P[:, 2] - C[2] - 0.05) / 0.1, 0, 1), tris=5200, rounds=2)
    mo.note(m, "warmth", 0)
    m["texel"] = 2.6                                         # (its strokes are fine)
    out = [(m, "head")]
    if oni:
        T = np.gradient(grin, axis=0)
        for i in range(3, 22):
            n = np.cross(T[i], (0, 0, 1.0))
            n = n / np.linalg.norm(n) * (1 if n[1] < 0 else -1)
            for row in (1, -1):
                big = abs(i - 12) == (4 if row > 0 else 5)
                L = 0.026 if big else 0.0115
                p = grin[i] - n * 0.0045 + (0, 0, row * 0.0105)
                out.append((fp.rope("fang", [p, p + n * 0.0025 + (0, 0, -row * L * 0.5), p + n * 0.0050 + (0, 0, -row * L)], [0.0052 if big else 0.0044, 0.0040 if big else 0.0036, 0.0006], M["gold"], sides=6), "head"))
    out.append((mo.piece("void", boxed(blend(0.02, egg(s(0, 0.020, 0.0), (0.094, 0.086, 0.108)), cone(s(0, 0.02, -0.06), (0, 0.006, 1.44), 0.052, 0.050)), s(-0.12, -0.09, -0.19), s(0.12, 0.13, 0.13)), M["dark"], 900, 0.010), "head"))
    for q in (-1, 1):                                        # what looks out of it
        e = tube([(*s(0.040 * q, -0.085, 0.0110), 0.0060), (*s(0.060 * q, -0.078, 0.0190), 0.0078), (*s(0.076 * q, -0.066, 0.0290), 0.0040)])
        out.append((mo.piece("eye", boxed(e, np.minimum(s(0.02 * q, -0.11, -0.01), s(0.095 * q, -0.05, 0.045)), np.maximum(s(0.02 * q, -0.11, -0.01), s(0.095 * q, -0.05, 0.045))), M["flame"], 200, 0.0045, heat=0.12), "head"))
        out.append((fp.rope("inner_ear", ip.smooth([s(0.060 * q, -0.022, 0.090), s(0.068 * q, -0.012, 0.125), s(0.080 * q, 0.002, 0.172)], 6), [0.011, 0.013, 0.012, 0.010, 0.007, 0.004, 0.001], M["red"], sides=6), "head"))
        # cord, bell and tassel at the temple
        a = np.array(s(0.103 * q, -0.018, 0.012))
        out.append((bc.ellipsoid("boss", tuple(a), (0.009, 0.010, 0.010), M["gold"], 12, 8), "head"))
        P = [a + (0.004 * q, -0.004, -0.004), a + (0.012 * q, -0.010, -0.060), a + (0.014 * q, -0.012, -0.115), a + (0.015 * q, -0.012, -0.150), a + (0.016 * q, -0.012, -0.235)]
        nm = f"scarfTassel{'L' if q > 0 else 'R'}"
        bc.spring(nm, [P[0], P[2], P[4]], "head")
        out.append((fp.rope("cord", P[:4], 0.0032, M["red"], sides=5), "spring:" + nm))
        out.append((bc.ellipsoid("bell", tuple(P[2]), (0.0125, 0.0125, 0.0130), M["gold"], 14, 10), "spring:" + nm))
        out.append((fp.rope("tassel", [P[3] + (0, 0, z) for z in (0.004, -0.006, -0.030, -0.070, -0.088)], [0.004, 0.0085, 0.0100, 0.0125, 0.0100], M["red"], sides=9), "spring:" + nm))
    return face, out + mane(M) + ruff(M)


def soft(o, centre):
    """Fur is shaded as the body it covers, not lock by lock: normals straight out from `centre` (one point for every vertex)."""
    N = sdf.points(o) - centre
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    a = o.data.attributes.new("field_normal", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", N.astype(np.float32).ravel())
    return o


def ruff(M):
    """A collar of the same white fur, high about the neck."""
    rng, out = np.random.default_rng(31), []
    body = trunk()
    for row, (z, r, n, L) in enumerate(((1.500, 0.066, 17, 0.105), (1.468, 0.080, 19, 0.115))):
        for i in range(n):
            g = 2 * math.pi * (i + 0.5 * row) / n + rng.uniform(-0.06, 0.06)
            d = np.array([math.cos(g), math.sin(g), 0])
            a = np.array([0, 0.004, z]) + d * r * (1, 0.95, 1)
            ln = L * rng.uniform(0.85, 1.15) * (1.25 if d[1] < -0.8 else 1.0)
            P = ip.smooth([a - d * 0.012, a + d * 0.030 + (0, 0, 0.006), a + d * (0.040 + 0.16 * ln) + (0, 0, -0.45 * ln), a + d * (0.040 + 0.16 * ln) + (0, 0, -ln)], 8)
            P = ip.push_out(body, P, 0.010 + 0.010 * (1 - row))
            o = ip.clump("ruff", P, np.array([d * (1, 1, 1) + (0, 0, 0.45)] * len(P)), [0.024, 0.040, 0.036, 0.0], [0.008, 0.016, 0.012, 0.0], M["fur"], across=4)
            mo.note(o, "warmth", 0)
            out.append((soft(o, np.array([0, 0.004, z - 0.10])), "chest"))
    return out


def mane(M):
    """A long white mane from the crown, over the back of the head and down to the waist."""
    rng, out, names = np.random.default_rng(9), [], []
    skull = egg(tuple(C + (0, 0.028, 0.012)), (0.108, 0.106, 0.118))
    cap = sdf.mesh("mane_cap", skull, tuple(C + (-0.13, -0.10, -0.13)), tuple(C + (0.13, 0.16, 0.15)), 0.008, M["fur"], keep=lambda P: P[:, 1] > C[1] - 0.006 - 0.10 * np.clip((P[:, 2] - C[2] - 0.07) / 0.05, 0, 1), tris=900)
    mo.note(cap, "warmth", 0)
    out.append((cap, "head"))
    for k, x in enumerate((-0.075, 0.0, 0.075)):
        names.append(f"hairMane{k}")
        bc.spring(names[-1], [(x * 0.9, 0.135, 1.555), (x, 0.158, 1.42), (x * 1.15, 0.165, 1.27), (x * 1.1, 0.170, 1.12), (x, 0.175, 0.97)], "head")
    body = trunk()
    for i in range(34):
        g = math.radians(-128 + 256 * (i + 0.5) / 34 + rng.uniform(-3, 3))            # round the head, 0 = straight behind
        lay = i % 2
        root = C + np.array([0.030 * math.sin(g), 0.010, 0.125])
        rim = C + np.array([0.112 * math.sin(g), 0.028 + 0.112 * math.cos(g), 0.030])
        L = (0.36 + 0.30 * max(0.0, math.cos(g)) + rng.uniform(-0.05, 0.05)) * (1.0 if lay else 0.86)
        if abs(g) > 1.25:                                    # (those before the ears end above the shoulder)
            L = 0.215 + rng.uniform(-0.02, 0.02)
        down = rim + np.array([0.012 * math.sin(g), 0.020 * math.cos(g) + 0.010, -min(0.14, 0.45 * L)])
        end = np.array([down[0] * (0.92 + 0.2 * abs(math.sin(g))), max(down[1] + 0.02, 0.10 * math.cos(g)), rim[2] - L])
        mid = (down + end) / 2 + np.array([0.012 * math.sin(g), 0.014, 0])
        P = ip.smooth([root, root * 0.45 + rim * 0.55 + (0.022 * math.sin(g), 0.022 * math.cos(g), 0.030), rim, down, mid, end], 20)
        P = ip.push_out(skull, P, 0.004 + 0.004 * lay)
        P = ip.push_out(body, P, 0.030 + 0.006 * lay)
        P[:, 0] += 0.006 * np.sin(np.linspace(0, 7, len(P)) + i) * np.linspace(0, 1, len(P))
        n = np.array([(math.sin(g), math.cos(g), 0.35)] * len(P))
        w = 0.040 + 0.006 * lay
        o = ip.clump("mane", P, n, [0.4 * w, w, w, w, 0.9 * w, 0.6 * w, 0.0], [0.004, 0.009, 0.011, 0.011, 0.010, 0.007, 0.0], M["fur"], across=4)
        Q = sdf.points(o)
        mo.note(o, "warmth", 0.75 * sdf.step(rim[2] - Q[:, 2], L * 0.55, L * 1.02))
        out.append((o, "spring:" + ",".join(names)))
    return out


def brush(x):
    """The line of one of the three tails; x: which side."""
    return [(0.035 * x, 0.115, 1.000), (0.13 * x, 0.290, 0.890), (0.30 * x, 0.480 + 0.04 * (x == 0), 0.930 + 0.05 * (x == 0)), (0.43 * x, 0.600 + 0.07 * (x == 0), 1.120 + 0.08 * (x == 0)), (0.44 * x, 0.590 + 0.09 * (x == 0), 1.360 + 0.10 * (x == 0))]


def tails(M, lines=None):
    """Brushes of fur, their tips alight: a full soft body, and locks that only break its outline."""
    rng, out = np.random.default_rng(14), []
    for k, T in enumerate(lines or [brush(x) for x in (-1, 0, 1)]):
        nm = f"tail{k}"
        bc.spring(nm, T, "hips")
        Q = ip.smooth(T, 40)
        t = np.linspace(0, 1, 41)
        r = np.interp(t, [0, 0.12, 0.30, 0.50, 0.70, 0.86, 0.95, 1.0], [0.022, 0.034, 0.060, 0.086, 0.092, 0.070, 0.038, 0.004])
        D = np.gradient(Q, axis=0)
        D /= np.linalg.norm(D, axis=1, keepdims=True)

        def close(P, Q=Q):
            return np.argmin(np.linalg.norm(P[:, None] - Q[None], axis=2), axis=1)
        sides, rows = 18, []
        U = []
        u = np.cross(D[0], (0, 0, 1.0))
        for a in range(41):                                  # (a frame that does not twist)
            u = u - D[a] * (u @ D[a])
            u /= np.linalg.norm(u)
            U.append((u, np.cross(D[a], u)))
            rows.append([Q[a] + (U[a][0] * math.cos(g) + U[a][1] * math.sin(g)) * r[a] * (1 + 0.055 * math.sin(6 * g + a * 0.35) + 0.035 * math.sin(11 * g - a * 0.5)) for g in np.linspace(0, 2 * math.pi, sides, endpoint=False)])
        step = 1 if bc.DETAIL > 0.6 else 2
        core = ip.grid_mesh("tail", rows[::step], M["fur"], closed=True)
        near = close(sdf.points(core)) / 40
        along = near * 0.95
        ring = np.tile(np.linspace(0, 2 * math.pi, sides, endpoint=False), len(rows[::step]))
        ip.grain(core, 0.09 * ring[:len(near)], along)
        bc.shade(core, True, 180)
        mo.note(core, "warmth", sdf.step(near, 0.62, 0.98))
        out.append((core, "spring:" + nm))
        for a in range(5, 41, 5):
            m = 7 if a < 35 else 6
            for b in range(m):
                g = 2 * math.pi * (b + 0.5 * ((a // 5) % 2)) / m + rng.uniform(-0.2, 0.2)
                o_ = U[a][0] * math.cos(g) + U[a][1] * math.sin(g)
                n = int(rng.uniform(6, 9))
                L = n / 40 * 0.95
                line, off = [], (0.70, 0.98, 1.06, 1.10)
                for q, h in zip((0, 0.35, 0.7, 1.0), off):
                    e = a + n * q
                    c = Q[min(40, int(round(e)))] + (D[-1] * (e - 40) / 40 * 0.95 if e > 40 else 0)
                    line.append(c + o_ * max(r[min(40, int(round(e)))], 0.030 * (1 - q) + 0.004) * h + (o_ * 0.010 if q == 1.0 else 0))
                P = ip.smooth(line, 7)
                w = 0.026 + 0.34 * r[a]
                o = ip.clump("tuft", P, np.array([o_] * len(P)), [0.3 * w, w, 0.85 * w, 0.0], [0.004, 0.012, 0.010, 0.0], M["fur"], across=2)
                Z = sdf.points(o)
                e = close(Z)
                mo.note(o, "warmth", sdf.step(e / 40, 0.62, 0.98))
                out.append((soft(o, Q[e] - D[e] * 0.02), "spring:" + nm))
    return out


def hands(M):
    """Long hands, half open."""
    w, e = j["wrist.L"], j["hand_end.L"]
    d = (e - w) / np.linalg.norm(e - w)
    out_ = np.cross(d, (0, 0, 1.0))
    out_ /= np.linalg.norm(out_)                             # across the hand
    dn = np.cross(d, out_)
    if dn[2] > 0:
        dn = -dn                                             # toward the palm
    if out_[0] < 0:
        out_ = -out_
    f = blend(0.014, tube([(*(w - d * 0.055), 0.022), (*w, 0.0195), (*(w + d * 0.020), 0.021)]), egg(w + d * 0.050, (0.027, 0.034, 0.022)))
    tips = []
    for k, (x, L) in enumerate(((-0.024, 0.076), (-0.008, 0.088), (0.009, 0.084), (0.025, 0.068))):
        a = w + d * 0.074 + out_ * x
        b = a + d * L * 0.46 + out_ * x * 0.40 - dn * 0.004
        c = b + d * L * 0.42 + out_ * x * 0.15 + dn * (0.018 + 0.006 * k)
        f = blend(0.008, f, tube([(*a, 0.0100), (*b, 0.0088), (*c, 0.0066)]), ball(b, 0.0096))
        tips.append((c, c - b))
    a, b, c = w + d * 0.026 - out_ * 0.022 + dn * 0.004, w + d * 0.058 - out_ * 0.046 + dn * 0.012, w + d * 0.086 - out_ * 0.052 + dn * 0.022
    f = blend(0.010, f, tube([(*a, 0.0115), (*b, 0.0095), (*c, 0.0070)]))
    tips.append((c, c - b))
    warm = lambda P: np.max([1 - sdf.step(np.linalg.norm(P - c_, axis=1), 0.004, 0.045) for c_, _ in tips], axis=0)                 # noqa: E731
    out = [(mo.piece("hand", boxed(f, w - 0.085, w + (0.13, 0.10, 0.09)) if False else boxed(f, np.minimum(w, e) - 0.095, np.maximum(w, e) + 0.075), M["skin"], 1500, 0.0052, heat=warm, wear=0.006), "hand.L")]
    for c_, v in tips:
        v = v / np.linalg.norm(v)
        o = fp.rope("nail", [c_ - v * 0.003, c_ + v * 0.012 + dn * 0.001, c_ + v * 0.026 + dn * 0.005, c_ + v * 0.036 + dn * 0.011], [0.0060, 0.0050, 0.0030, 0.0006], M["flame"], sides=6)
        mo.note(o, "warmth", 0.5)
        out.append((o, "hand.L"))
    return out + mo.mirrored(out)


WISPS = [np.array(p) for p in ((0.46, -0.16, 1.44), (-0.50, 0.02, 1.52), (-0.36, -0.30, 0.74))]


def wisps(M):
    """Small flames that go with it, each on a bone of its own."""
    out = []
    for k, c in enumerate(WISPS):
        r = (0.050, 0.043, 0.047)[k]

        def f(P, c=c, r=r, k=k):
            q = P - c
            up = np.clip(q[:, 2] / r, -1, 4)
            x = q[:, 0] - 0.30 * r * np.sin(up * 1.7 + k * 2) * np.clip(up, 0, 4) * 0.5
            y = q[:, 1] - 0.22 * r * np.cos(up * 1.5 + k) * np.clip(up, 0, 4) * 0.5
            wide = r * np.clip(np.where(up < 0, np.sqrt(np.clip(1 - up ** 2, 0, 1)), np.clip(1 - up / 3.2, 0, 1) ** 1.25), 0, 1)
            return (np.hypot(x, y) - wide) * 0.6
        o = mo.piece("wisp", boxed(f, c - (1.5 * r, 1.5 * r, 1.15 * r), c + (1.5 * r, 1.5 * r, 3.3 * r)), M["flame"], 420, 0.0075, heat=lambda P, c=c, r=r: sdf.step(P[:, 2] - c[2], -0.6 * r, 2.9 * r))
        bc.EXTRA_BONES[f"wisp{k}"] = (V(c), V(c) + V((0, 0, 0.08)), "hips")
        out.append((o, f"wisp{k}"))
    return out


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------------
def circle(arm, frames, turns=1.0, wide=1.0, lift=0.0):
    """The flames go round it: frames: keys, the first and the last of a loop."""
    a, b = frames[0], frames[-1]
    n = max(4, int(round(abs(turns) * 12)))
    for k, c in enumerate(WISPS):
        P = arm.pose.bones[f"wisp{k}"]
        r0, g0 = math.hypot(c[0], c[1]), math.atan2(c[1], c[0])
        for i in range(n + 1):
            t = i / n
            g = g0 + 2 * math.pi * turns * t
            env = math.sin(math.pi * t) if (wide != 1.0 or lift) else 0.0
            r = r0 * (1 + (wide - 1) * env)
            p = (r * math.cos(g), r * math.sin(g), c[2] + 0.05 * math.sin(4 * math.pi * t + k * 2) - 0.05 * math.sin(k * 2) + lift * env)
            key_loc(P, a + (b - a) * t, tuple(np.array(world(p, c))))


def world(p, c):
    """key_loc's own axes (right, up, forward) for a step in the world."""
    d = np.array(p) - c
    return (d[0], d[2], d[1])


def hand(arm, side, f, target, pole=(0.6, 0.6, -0.6), tilt=(0, 0, 0)):
    """The wrist to `target`, in the chest's own frame (as it stands at rest); for the right side everything is mirrored."""
    m = V((1, 1, 1)) if side == "L" else V((-1, 1, 1))
    flip = lambda p: V((p[0] * m.x, p[1], p[2]))                                      # noqa: E731
    bpy.context.scene.frame_set(f)
    T = arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted()
    ap.reach(arm, side, f, ap.on(arm, "chest", f, flip(target)), V(J[f"wrist.{side}"]), T @ flip(pole))
    key_rot(arm.pose.bones[f"hand.{side}"], f, tilt[0], tilt[1] * m.x, tilt[2] * m.x)


REST = (0.250, -0.270, 1.150)


def body(arm, f, hips=(0, 0, 0), lean=0, yaw=0, roll=0, spine=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), L=REST, R=None, tiltL=(0, 0, 0), tiltR=None, legs=0):
    P = arm.pose.bones
    key_loc(P["hips"], f, hips)
    key_rot(P["hips"], f, lean, yaw, roll)
    for b, r in (("spine", spine), ("chest", chest), ("head", head)):
        key_rot(P[b], f, *r)
    for s in "LR":
        key_rot(P[f"thigh.{s}"], f, x=legs)
        key_rot(P[f"shin.{s}"], f, x=legs * 0.7)
    hand(arm, "L", f, L, tilt=tiltL)
    hand(arm, "R", f, R or L, tilt=tiltR or tiltL)


def idle_keys(arm):
    """Hangs in the air; the head goes over to one side as if it listened."""
    for f, k, h in ((1, 0, 0), (13, 0.7, 0), (25, 1, 1), (37, 0.6, 1.1), (49, 0, 1), (61, -0.6, 0.2), (73, 0, 0)):
        body(arm, f, (0, 0.030 * k, 0), 2 + 1.5 * k, 0, 1.5 * k, (3, 0, 0), (4 - 2 * k, 0, 0), (-7, 7 * h, 17 * h), (0.250, -0.270 - 0.012 * k, 1.150 + 0.022 * k), None, (14 + 8 * k, 0, 0))
    circle(arm, (1, 73))


def walk_keys(arm):
    for f, ph in bc._cycle(32):
        s, c = math.sin(ph), math.cos(ph)
        body(arm, f, (0.018 * s, 0.022 * c, 0), 11, 4 * s, 4 * s, (6, 0, 0), (4, -5 * s, 0), (-18, 3 * s, 5 * s), (0.255, -0.250 + 0.02 * s, 1.150 + 0.012 * c), (0.255, -0.250 - 0.02 * s, 1.150 - 0.012 * c), (12, 0, 0), legs=8)
    circle(arm, (1, 33))


def run_keys(arm):
    """Laid flat on the wind, sleeves and tails streaming."""
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(ph)
        body(arm, f, (0.02 * s, -0.02 + 0.025 * c, 0), 34, 3 * s, 7 * s, (8, 0, 0), (6, -4 * s, 0), (-44, 2 * s, 4 * s), (0.330, -0.040 + 0.02 * c, 1.020 + 0.02 * s), (0.330, -0.040 - 0.02 * c, 1.020 - 0.02 * s), (-26, 0, 0), legs=20)
    circle(arm, (1, 25))


def jump_keys(arm):
    for f, y, l, t in ((1, 0, 4, (14, 0, 0)), (7, -0.10, 14, (20, 0, 0)), (13, 0.04, -8, (-10, 0, 0)), (22, 0.06, -4, (-14, 0, 0)), (30, -0.08, 12, (10, 0, 0)), (40, 0, 4, (14, 0, 0))):
        k = max(0.0, y) / 0.06
        body(arm, f, (0, y, 0), l, 0, 0, (3, 0, 0), (4, 0, 0), (-7 - 0.5 * l, 0, 0), (0.250 + 0.12 * k, -0.270 + 0.16 * k, 1.150 + 0.26 * k), None, t, legs=2 * l)
    circle(arm, (1, 40))


def wave_keys(arm):
    for f, k, q in ((1, 0, 0), (10, 1, 0), (15, 1, 1), (20, 1, -1), (25, 1, 1), (30, 1, 0), (40, 0, 0)):
        body(arm, f, (0, 0.01 * q, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 8 * k, 14 * k), REST, (0.250 + 0.05 * k + 0.03 * q, -0.270, 1.150 + 0.38 * k), (14, 0, 0), (-20 * k, 0, 14 * q))
    circle(arm, (1, 40))


def hit_keys(arm):
    """Blown back like a cloth on a line."""
    for f, k in ((1, 0.0), (4, 1.0), (10, 0.75), (22, 0.0)):
        body(arm, f, (0, 0.03 * k, -0.09 * k), 2 - 24 * k, 14 * k, 8 * k, (3 - 8 * k, 0, 0), (4 + 14 * k, 8 * k, 0), (-7 + 26 * k, -10 * k, 12 * k), (0.250 + 0.08 * k, -0.270 - 0.12 * k, 1.150 + 0.12 * k), (0.250 + 0.12 * k, -0.270 - 0.06 * k, 1.150 + 0.05 * k), (14 + 20 * k, 0, 0), legs=-20 * k)
    circle(arm, (1, 22), 0.0)


@bc.hit(15)
def cast_keys(arm):
    """Gathers fire between the hands and pushes it away."""
    body(arm, 1, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    body(arm, 9, (0, 0.05, 0.06), -10, 14, 0, (-4, 6, 0), (-6, 10, 0), (12, -26, 0), (0.070, -0.250, 1.240), (0.210, -0.170, 1.190), (-24, 0, -20), None, legs=-6)
    body(arm, 12, (0, 0.04, 0.02), -2, 8, 0, (0, 3, 0), (0, 5, 0), (2, -14, 0), (0.080, -0.330, 1.290), (0.120, -0.290, 1.280), (-40, 0, -10), None)
    body(arm, 15, (0, -0.01, -0.13), 17, 0, 0, (8, 0, 0), (8, 0, 0), (-28, 0, 0), (0.085, -0.560, 1.400), None, (-62, 0, 0), None, legs=22)
    body(arm, 21, (0, -0.01, -0.12), 15, 0, 0, (7, 0, 0), (7, 0, 0), (-26, 0, 0), (0.100, -0.550, 1.390), None, (-58, 0, 0), None, legs=18)
    body(arm, 34, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    circle(arm, (1, 34), 1.0, wide=1.35)


@bc.hit(13)
def sleeve_keys(arm):
    """The right sleeve across like a whip."""
    body(arm, 1, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    body(arm, 8, (-0.03, 0.02, 0.05), -4, -26, -6, (0, -10, 0), (-2, -18, 0), (0, 46, 0), (0.160, -0.300, 1.180), (0.520, 0.120, 1.380), (10, 0, 0), (-10, 0, 0))
    body(arm, 13, (0.03, -0.03, -0.12), 14, 20, 4, (6, 8, 0), (6, 16, 0), (-22, -36, 0), (0.330, -0.120, 1.060), (0.130, -0.560, 1.330), (-10, 0, 0), (-34, 0, 0), legs=16)
    body(arm, 17, (0.04, -0.03, -0.12), 14, 34, 6, (6, 12, 0), (6, 24, 0), (-20, -52, 0), (0.360, -0.040, 1.060), (-0.200, -0.440, 1.280), (-16, 0, 0), (-30, 0, 0), legs=14)
    body(arm, 32, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    circle(arm, (1, 32), 0.0)


@bc.hit(18)
def bloom_keys(arm):
    """Once round with both arms out, flames and tails flung wide."""
    body(arm, 1, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    body(arm, 7, (0, -0.10, 0), 12, -14, 0, (10, 0, 0), (12, 0, 0), (-10, 10, 0), (0.060, -0.250, 1.130), (0.060, -0.230, 1.170), (20, 0, 0), None, legs=14)
    body(arm, 13, (0, 0.12, 0), -4, 0, 0, (-4, 0, 0), (-8, 0, 0), (4, 0, 0), (0.590, -0.060, 1.390), None, (-10, 0, 0), None)
    body(arm, 18, (0, 0.14, 0), -6, 0, 0, (-4, 0, 0), (-8, 0, 0), (2, 0, 0), (0.610, -0.080, 1.440), None, (-20, 0, 0), None)
    body(arm, 24, (0, 0.10, 0), -2, 0, 0, (0, 0, 0), (-4, 0, 0), (-2, 0, 0), (0.560, -0.140, 1.360), None, (-10, 0, 0), None)
    body(arm, 40, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    circle(arm, (1, 40), 2.0, wide=2.3, lift=0.10)
    bc.spin(arm, 5, 25)


def parts():
    M = mats()
    bc.COLLIDER.update(scale=1.45)
    jk, P = jacket(M)
    _, h = head(M)
    return M, P + robe(M) + h + hands(M) + tails(M) + wisps(M)


def recipe_fox():
    R = {"hips": (0.13, 0.11), "spine": (0.12, 0.09), "chest": (0.14, 0.10), "neck": 0.05, "shoulder": 0.05, "elbow": 0.05, "wrist": 0.035, "hip": 0.06, "knee": 0.05, "ankle": 0.04, "toe": 0.03}
    M, P = parts()
    return J, R, M, P, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Foxfire": cast_keys, "Combo2": sleeve_keys, "Combo3": bloom_keys}
