"""熔渣鬼 Slag Imp, the monster of the magma altar (build_monsters.py --char imp).

What crawls out where the lava cools too quickly: a skin of basalt over something still molten, teeth, claws and horns of volcanic glass, plates of
old slag stuck to its back. Small, quick, never alone.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import build_character as bc
import forge_parts as fp
import monster_parts as mo
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints
from sdf import ball, blend, carve, cone, egg, tube

H = 1.25
V = Vector
SKULL = np.array([0.0, -0.150, 0.935])
two = lambda fn: [fn(-1), fn(1)]                                                      # noqa: E731


LOOK = dict(skin="#4C413F", dim="#2C2527", pale="#705B51", worn="#92796A", slag="#574641", slag_dim="#352B2B", rust="#834A2A", slag_worn="#9A7F6C",
            glass=("#1C1822", "#33262E", "#7E3414", "#FFB04A"), hot="#FF6A14", core="#FFC766", cracks=0.115)


def mats(**look):
    q = {**LOOK, **look}
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.10, "noise_scale": 8, **k})                # noqa: E731
    M = dict(
        skin=m("skin", q["skin"], 0.80, bump="stone", bump_strength=0.55), slag=m("slag", q["slag"], 0.90, bump="stone", bump_strength=0.9),
        glass=m("glass", "#2A2430", 0.12, noise=0.03), fire=m("fire", "#FFB347", 0.5, noise=0.0, emit_strength=1.7), dark=m("dark", "#160E0C", 0.95))
    p = mo.Paint(M["skin"])
    p.lay(p.mul(p.step(p.noise(7, 5), 0.42, 0.66), 0.55), q["dim"])
    p.lay(p.mul(p.step(p.noise(4, 4), 0.50, 0.72), 0.45), q["pale"])
    d = p.cracks(9.0, 0.10)                                    # scales: a net of dull cracks everywhere, alight where it is hot
    p.lay(p.mul(p.step(d, 0.055, 0.015), 0.60), "#2B2020")
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(30, 4), 0.5)), 0.60, 0.95), 0.6), q["worn"])
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.75), 0.7), "#2A1D1C")
    mo.embers(p, 9.0, q["cracks"], warp=0.10, hot=q["hot"], core=q["core"])
    p = mo.Paint(M["slag"])
    p.lay(p.mul(p.step(p.noise(8, 5), 0.44, 0.66), 0.6), q["slag_dim"])
    p.lay(p.mul(p.step(p.noise(6, 5), 0.52, 0.70), 0.55), q["rust"])
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(26, 4), 0.6)), 0.50, 0.80), 0.8), q["slag_worn"])
    p.lay(p.mul(p.step(p.attr("pit"), 0.05, 0.55), 0.8), "#2A1D1C")
    mo.embers(p, 8.0, 0.075)
    p = mo.Paint(M["glass"])                                  # black at the root, honey-coloured and lit where it is thin
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(14, 4), 0.5), 0.25))
    p.ch["color"] = p.ramp(t, *zip((0.0, 0.45, 0.72, 1.0), q["glass"]))
    p.glow(p.mul(p.step(t, 0.55, 1.0), 0.75), "#FF6A14", dark=False)
    p = mo.Paint(M["fire"])
    p.glow(p.step(p.noise(24, 5, 0.7), 0.36, 0.52), p.ramp(p.noise(15, 3), (0.34, "#F0500C"), (0.52, "#FF9A2A"), (0.70, "#FFE09A")))
    return M


def rig():
    return mirror_joints({
        "hips": (0, 0.040, 0.500), "spine": (0, 0.045, 0.565), "chest": (0, 0.015, 0.690),
        "neck": (0, -0.050, 0.810), "head": (0, -0.080, 0.840), "head_top": (0, -0.140, 1.130),
        "shoulder.L": (0.165, -0.005, 0.765), "elbow.L": (0.310, 0.035, 0.560),
        "wrist.L": (0.375, -0.055, 0.345), "hand_end.L": (0.390, -0.095, 0.200),
        "hip.L": (0.090, 0.040, 0.455), "knee.L": (0.150, -0.055, 0.275),
        "ankle.L": (0.150, 0.045, 0.085), "toe.L": (0.165, -0.115, 0.025),
    })


J = rig()
j = {k: np.array(v, dtype=float) for k, v in J.items()}
hot = lambda c, near, far, most=1.0: (lambda P: most * (1 - sdf.step(np.linalg.norm(P - np.asarray(c, dtype=float), axis=1), near, far)))     # noqa: E731


def boxed(f, lo, hi):
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    f.centre, f.reach = (lo + hi) / 2, (hi - lo) / 2
    return f


def flesh(P):
    """Lumps under the skin."""
    return 0.0065 * mo.fbm(P * 13, 3, 4) + 0.0030 * np.abs(mo.fbm(P * 34, 2, 9))


# ---- the body: one skin --------------------------------------------------------------------------------------------------------------------------
def body(M):
    trunk = blend(0.05, egg((0, 0.030, 0.545), (0.150, 0.130, 0.125)), egg((0, -0.015, 0.600), (0.155, 0.150, 0.120)), egg((0, 0.020, 0.720), (0.178, 0.125, 0.100)), cone((0, 0.0, 0.76), (0, -0.075, 0.865), 0.105, 0.090))
    f = trunk
    for q in (-1, 1):
        s = np.array([q, 1, 1])
        sh, el, wr = j["shoulder.L"] * s, j["elbow.L"] * s, j["wrist.L"] * s
        f = blend(0.040, f, ball(sh + (0.006 * q, 0, 0.004), 0.072), tube([(*sh, 0.062), (*(sh * 0.45 + el * 0.55 + (0.006 * q, 0.004, 0)), 0.046), (*el, 0.038)]))
        f = blend(0.018, f, ball(el + (0, 0.010, 0), 0.043), tube([(*el, 0.038), (*(el * 0.62 + wr * 0.38 + (0.012 * q, 0, 0)), 0.054), (*wr, 0.036)]))
        h, k, a = j["hip.L"] * s, j["knee.L"] * s, j["ankle.L"] * s
        f = blend(0.030, f, tube([(*(h + (0.004 * q, 0, 0.0)), 0.088), (*(h * 0.45 + k * 0.55), 0.068), (*k, 0.052)]))
        f = blend(0.016, f, ball(k + (0, -0.010, 0.002), 0.054), tube([(*k, 0.050), (*(k * 0.62 + a * 0.38 + (0.004 * q, 0.022, 0)), 0.054), (*a, 0.036)]))
    f = blend(0.016, f, *[egg((0.060 * q, -0.150 + 0.012 * abs(q), 0.700), (0.062, 0.030, 0.040), (0, 0, 0.35 * q)) for q in (-1, 1)])         # a chest
    crease = lambda P: np.where(P[:, 1] < 0, np.abs(P[:, 2] - 0.655 - 0.6 * P[:, 0] ** 2 / 0.15), 1.0)                                               # noqa: E731
    base = f
    f = lambda P: base(P) + flesh(P) + 0.010 * np.clip(1 - (crease(P) / 0.012) ** 2, 0, 1)                                                          # noqa: E731
    warm = lambda P: np.max([hot((0, -0.165, 0.570), 0.03, 0.17)(P), hot((0, -0.10, 0.83), 0.03, 0.13, 0.8)(P), *[hot(j[b] * (q, 1, 1), 0.02, 0.10, 0.75)(P) for b in ("elbow.L", "knee.L") for q in (-1, 1)],
                             0.22 * sdf.step(P[:, 2], 0.95, 0.4)], axis=0)                                                                                 # noqa: E731
    o = mo.piece("body", boxed(f, (-0.44, -0.24, 0.05), (0.44, 0.21, 0.93)), M["skin"], 9000, 0.0095, heat=warm, wear=0.010)
    P = sdf.points(o)
    seg = {"hips": ("hips", "spine"), "spine": ("spine", "chest"), "chest": ("chest", "neck"), "neck": ("neck", "head")}
    ends = {k: (j[a], j[b]) for k, (a, b) in seg.items()}
    for s, q in (("L", 1), ("R", -1)):
        m = np.array([q, 1, 1])
        for bone, a, b in (("upper_arm", "shoulder", "elbow"), ("forearm", "elbow", "wrist"), ("hand", "wrist", "hand_end"), ("thigh", "hip", "knee"), ("shin", "knee", "ankle"), ("foot", "ankle", "toe")):
            ends[f"{bone}.{s}"] = (j[a + ".L"] * m, j[b + ".L"] * m)
    wide = {"hips": 0.115, "spine": 0.120, "chest": 0.110, "neck": 0.075, "upper_arm": 0.045, "forearm": 0.042, "hand": 0.035, "thigh": 0.066, "shin": 0.048, "foot": 0.035}
    near = []
    for b, (a0, b0) in ends.items():
        ab = b0 - a0
        t = np.clip((P - a0) @ ab / (ab @ ab), 0, 1)
        near.append(np.maximum(np.linalg.norm(P - (a0 + t[:, None] * ab), axis=1) - wide[b.split(".")[0]], -0.02))
    near = np.array(near)
    w = np.exp(-(near - near.min(0)) / 0.020)
    sdf.skin(o, dict(zip(ends, w)))
    return [(o, "skinned")]


def claw(rng, M, root, way, L, r, curl, bone, heat=0.0):
    """A hook of glass."""
    w = np.array(way, dtype=float) / np.linalg.norm(way)
    c = np.array(curl, dtype=float)
    pts, rad, t = [], [], np.linspace(0, 1, 6)
    for u in t:
        pts.append(np.array(root) + (w * u + c * u * u) * L)
        rad.append(r * (1 - u) ** 0.75 + 0.0008)
    o = fp.rope("claw", pts, rad, M["glass"], sides=6)
    P = sdf.points(o)
    mo.note(o, "warmth", np.clip(((P - np.array(root)) @ w) / L * 0.85 + heat, 0, 1))
    return (o, bone)


def hands(M):
    out, rng = [], np.random.default_rng(3)
    w, e = j["wrist.L"], j["hand_end.L"]
    d = (e - w) / np.linalg.norm(e - w)
    f = blend(0.020, ball(w + d * 0.004, 0.037), egg(w + d * 0.058 + (0.004, 0, 0), (0.034, 0.052, 0.044)))
    tips = []
    for k, (y, L) in enumerate(((-0.040, 0.080), (-0.002, 0.088), (0.036, 0.076))):
        a = w + d * 0.080 + (0.010, y, 0)
        b = a + np.array([0.022, y * 0.45, -0.50 * L])
        c = b + np.array([-0.014, y * 0.30, -0.52 * L])
        f = blend(0.012, f, tube([(*a, 0.021), (*b, 0.0185), (*c, 0.0145)]), ball(b, 0.0205))
        tips.append((c, c - b))
    a, b, c = w + d * 0.040 + (-0.012, -0.034, 0), w + d * 0.075 + (-0.042, -0.062, 0), w + d * 0.115 + (-0.048, -0.066, 0)
    f = blend(0.012, f, tube([(*a, 0.021), (*b, 0.018), (*c, 0.014)]))
    tips.append((c, c - b))
    g = f
    f = lambda P: g(P) + 0.6 * flesh(P)                                              # noqa: E731
    out.append((mo.piece("hand", boxed(f, w + (-0.10, -0.12, -0.24), w + (0.085, 0.10, 0.055)), M["skin"], 1500, 0.0062, heat=hot(w + d * 0.05, 0.02, 0.08, 0.45), wear=0.007), "hand.L"))
    for c, v in tips:
        v = v / np.linalg.norm(v)
        out.append(claw(rng, M, c - v * 0.006, v, 0.078, 0.0135, (-0.30, -0.04, -0.05), "hand.L"))
    # feet: three broad toes
    a = j["ankle.L"]
    f = blend(0.026, ball(a + (0, 0, 0.004), 0.040), egg(a + (0.002, 0.018, -0.045), (0.036, 0.044, 0.036)), egg(a + (0.006, -0.062, -0.044), (0.050, 0.066, 0.032)))
    tips = []
    for x, y in ((-0.034, -0.125), (0.008, -0.142), (0.048, -0.122)):
        b, c = a + (x * 0.7 + 0.002, -0.080, -0.046), a + (x, y, -0.060)
        f = blend(0.014, f, tube([(*b, 0.026), (*c, 0.0195)]))
        tips.append((c, (x * 0.9, -1.0, -0.12)))
    g2 = f
    f = lambda P: np.maximum(g2(P) + 0.6 * flesh(P), 0.004 - P[:, 2])                # noqa: E731
    out.append((mo.piece("foot", boxed(f, a + (-0.075, -0.18, -0.09), a + (0.095, 0.08, 0.06)), M["skin"], 1300, 0.0072, heat=0.0, wear=0.008), "foot.L"))
    for c, v in tips:
        out.append(claw(rng, M, c + (0, 0.004, 0.002), v, 0.052, 0.0140, (0, 0, -0.16), "foot.L"))
    return out + mo.mirrored(out)


# ---- the head ----------------------------------------------------------------------------------------------------------------------------------
def head(M):
    c, out, rng = SKULL, [], np.random.default_rng(12)
    s = lambda x, y, z: tuple(c + np.array((x, y, z)))                                # noqa: E731
    f = blend(0.040, egg(s(0, 0.030, 0.030), (0.150, 0.140, 0.112)), egg(s(0, -0.040, -0.052), (0.150, 0.118, 0.072)), cone(s(0, 0.06, -0.03), s(0, 0.085, -0.075), 0.095, 0.090))
    f = blend(0.022, f, *two(lambda q: tube([(*s(0.016 * q, -0.142, 0.018), 0.022), (*s(0.070 * q, -0.122, 0.046), 0.028), (*s(0.128 * q, -0.060, 0.066), 0.022)])),
              *two(lambda q: egg(s(0.112 * q, -0.076, -0.024), (0.036, 0.044, 0.030), (0, 0.3 * q, 0.5 * q))), egg(s(0, -0.142, -0.010), (0.030, 0.026, 0.026)))
    f = blend(0.018, f, tube([(*s(-0.112, -0.050, -0.105), 0.026), (*s(-0.060, -0.118, -0.122), 0.027), (*s(0, -0.138, -0.126), 0.029), (*s(0.060, -0.118, -0.122), 0.027), (*s(0.112, -0.050, -0.105), 0.026)]))
    base = f
    for q in (-1, 1):                                         # ears like torn flakes
        a, b, e = s(0.140 * q, 0.020, 0.010), s(0.235 * q, 0.070, 0.075), s(0.150 * q, 0.060, 0.050)
        f = blend(0.014, f, sdf.sheet(a, b, e, 0.0085))
    lip = lambda x: -0.074 + 2.6 * x * x                                              # noqa: E731

    def mouth(P):
        q = P - c
        wide = np.clip(1 - (q[:, 0] / 0.128) ** 2, 0, 1)
        half = 0.027 * wide ** 0.6 + 0.001
        return np.maximum(np.maximum(np.abs(q[:, 2] - lip(q[:, 0])) - half, q[:, 1] + 0.030), np.abs(q[:, 0]) - 0.128)
    f = carve(f, mouth, 0.008)
    f = carve(f, blend(0.004, *two(lambda q: egg(s(0.066 * q, -0.142, 0.006), (0.034, 0.040, 0.0175), (0, 0.42 * q, 0.35 * q)))), 0.008)
    f = carve(f, blend(0.003, *two(lambda q: egg(s(0.011 * q, -0.168, -0.014), (0.0055, 0.012, 0.0085), (0, -0.4 * q, 0)))), 0.004)
    g = f
    f = lambda P: g(P) + 0.75 * flesh(P)                                             # noqa: E731
    warm = lambda P: np.maximum(hot(s(0, -0.13, -0.075), 0.03, 0.12, 0.8)(P), np.max([hot(s(0.066 * q, -0.13, 0.006), 0.015, 0.055, 0.7)(P) for q in (-1, 1)], axis=0))                  # noqa: E731
    out.append((mo.piece("head", boxed(f, s(-0.27, -0.22, -0.175), s(0.27, 0.215, 0.165)), M["skin"], 6200, 0.0066, heat=warm, wear=0.008), "head"))
    maw = lambda P: np.maximum(base(P) + 0.040, np.abs(P[:, 2] - c[2] - lip(P[:, 0])) - 0.042)                                                                # noqa: E731
    out.append((mo.piece("maw", boxed(maw, s(-0.15, -0.16, -0.14), s(0.15, 0.02, 0.0)), M["fire"], 700, 0.009), "head"))
    for q in (-1, 1):
        out.append((bc.ellipsoid("eye", s(0.063 * q, -0.112, 0.006), (0.0225, 0.0140, 0.0150), M["fire"], 14, 10), "head"))
    # teeth: splinters set anyhow
    for row, n in ((1, 9), (-1, 8)):
        for i in range(n):
            u = (i + 0.5) / n * 2 - 1
            x = u * 0.108
            z = c[2] + lip(np.array(x)) + row * 0.027 * max(0.05, 1 - (x / 0.128) ** 2) ** 0.6
            p = sdf.cast(base, [(x, c[1] - 0.30, z + row * 0.006)], (0, 1, 0), reach=0.4)[0][0]
            big = 1.45 if (row < 0 and i in (1, 6)) or (row > 0 and i in (2, 6)) else 1.0
            L = 0.030 * big * rng.uniform(0.8, 1.2)
            out.append(claw(rng, M, p + (0, 0.015, row * 0.004), (rng.uniform(-0.12, 0.12), -0.18, -row), L, 0.0088 * (0.8 + 0.2 * big), (0, 0.10, 0), "head", heat=-0.15))
    for q in (-1, 1):                                         # horns: up, back, then forward
        P = [s(0.084 * q, 0.000, 0.100), s(0.122 * q, 0.026, 0.158), s(0.160 * q, 0.046, 0.225), s(0.168 * q, 0.030, 0.292), s(0.146 * q, -0.012, 0.338), s(0.128 * q, -0.045, 0.350)]
        import ink_parts as ip
        P = np.array(ip.smooth(P, 5))
        t = np.linspace(0, 1, len(P))
        r = 0.032 * (1 - t) ** 0.62 + 0.0012 + 0.0022 * np.abs(np.sin(t * 24)) * (1 - t)
        o = fp.rope("horn", P, r, M["glass"], sides=9)
        Z = sdf.points(o)
        k = np.argmin(np.linalg.norm(Z[:, None] - P[None], axis=2), axis=1) / (len(P) - 1)
        mo.note(o, "warmth", k ** 1.6)
        out.append((o, "head"))
        ring = mo.stone(70 + q, s(0.088 * q, 0.004, 0.106), (0.042, 0.042, 0.018), (0, 32 * q, 0), 0.8, 7, 0.010, 0.006)
        out.append((mo.piece("horn_foot", ring, M["slag"], 260, 0.0075, heat=0.35), "head"))
    for k, (x, y, z, a) in enumerate(((0, -0.02, 0.140, 0), (0.0, 0.055, 0.135, -25), (0.010, 0.120, 0.095, -52))):       # a comb of plates
        out.append((mo.piece("comb", mo.stone(77 + k, s(x, y, z), (0.017, 0.032, 0.034 - 0.004 * k), (a, 0, 0), (0.5, 0.6), 7, 0.007, 0.004), M["slag"], 160, 0.0075, heat=0.25), "head"))
    return out


# ---- slag, tail --------------------------------------------------------------------------------------------------------------------------------
def crust(M):
    out, rng = [], np.random.default_rng(6)
    rows = [((0, 0.128, 0.790), (0.062, 0.030, 0.048), (-26, 0, 0), "chest"), ((0, 0.150, 0.705), (0.070, 0.030, 0.050), (-6, 0, 0), "chest"), ((0, 0.158, 0.615), (0.062, 0.028, 0.046), (8, 0, 0), "spine"),
            ((0, 0.150, 0.530), (0.050, 0.026, 0.040), (22, 0, 0), "hips")]
    for k, (c, h, r, b) in enumerate(rows):
        out.append((mo.piece("plate", mo.stone(20 + k, c, h, r, (0.8, 0.7), 9, 0.012, 0.007, bulge=0.012), M["slag"], 420, 0.0085, heat=lambda P: 0.55 * sdf.step(-P[:, 1], -0.135, -0.105)), b))
        out += [(o, b) for o in mo.growth(rng, M["glass"], np.array(c) + (0, 0.012, 0.008), (0, 0.85, 0.75), 3, 0.095 - 0.012 * k, 0.0140, 0.7, -0.05)]
    sides = []
    for k, (c, h, r, b) in enumerate([((0.108, 0.105, 0.760), (0.052, 0.026, 0.046), (-14, 6, -30), "chest"), ((0.120, 0.112, 0.670), (0.046, 0.024, 0.040), (2, 4, -34), "chest"), ((0.108, 0.112, 0.585), (0.040, 0.022, 0.034), (12, 0, -32), "spine")]):
        sides.append((mo.piece("plate_s", mo.stone(30 + k, c, h, r, (0.85, 0.7), 9, 0.011, 0.006, bulge=0.008), M["slag"], 300, 0.0085, heat=0.18), b))
    sides.append((mo.piece("pauldron", mo.stone(41, (0.205, 0.000, 0.815), (0.072, 0.074, 0.036), (0, 28, 0), (0.78, 0.78), 10, 0.014, 0.008, bulge=0.014), M["slag"], 620, 0.0085, heat=lambda P: 0.6 * sdf.step(-P[:, 2], -0.80, -0.77)), "shoulder.L"))
    sides.append((mo.piece("pauldron2", mo.stone(42, (0.258, 0.010, 0.752), (0.058, 0.066, 0.026), (0, 46, 0), (0.8, 0.8), 9, 0.012, 0.007, bulge=0.010), M["slag"], 420, 0.0085, heat=0.25), "upper_arm.L"))
    e, w = j["elbow.L"], j["wrist.L"]
    m = e * 0.42 + w * 0.58
    sides.append((mo.piece("bracer", mo.stone(43, m + (0.040, 0.012, 0), (0.026, 0.050, 0.074), (-22, -16, 0), (0.9, 0.9), 10, 0.011, 0.007, bulge=0.010), M["slag"], 460, 0.0085, heat=0.22), "forearm.L"))
    sides.append((mo.piece("shin_plate", mo.stone(44, (0.156, -0.052, 0.190), (0.036, 0.022, 0.066), (-28, 0, 0), (1.15, 1.0), 9, 0.011, 0.006, bulge=0.010), M["slag"], 380, 0.0085, heat=0.2), "shin.L"))
    sides += [(o, "forearm.L") for o in mo.growth(rng, M["glass"], e + (0.004, 0.036, 0.0), (0.25, 1.0, 0.35), 3, 0.090, 0.0125, 0.6, -0.05)]
    sides += [(o, "shoulder.L") for o in mo.growth(rng, M["glass"], (0.215, 0.012, 0.842), (0.45, 0.15, 1.0), 4, 0.090, 0.0135, 0.8, -0.05)]
    out += sides + mo.mirrored(sides)
    # the tail, a clinker at its end
    T = [(0, 0.130, 0.500), (0, 0.230, 0.455), (0, 0.330, 0.445), (0, 0.425, 0.480), (0, 0.500, 0.555)]
    import ink_parts as ip
    Q = np.array(ip.smooth(T, 6))
    t = np.linspace(0, 1, len(Q))
    f0 = tube([(*p, r) for p, r in zip(Q, 0.050 * (1 - t) ** 0.8 + 0.014)])
    f = lambda P: f0(P) + 0.7 * flesh(P)                                             # noqa: E731
    o = mo.piece("tail", boxed(f, (-0.075, 0.05, 0.37), (0.075, 0.54, 0.60)), M["skin"], 1200, 0.0085, heat=lambda P: 0.75 * sdf.step(P[:, 1], 0.33, 0.47), wear=0.008)
    bc.spring("tail", T, "hips")
    out.append((o, "spring:tail"))
    tip = mo.piece("clinker", mo.stone(50, (0, 0.512, 0.578), (0.040, 0.040, 0.046), (30, 10, 0), (0.8, 0.8), 10, 0.014, 0.008), M["slag"], 420, 0.0085, heat=0.8)
    out.append((tip, "spring:tail"))
    out += [(o, "spring:tail") for o in mo.growth(rng, M["glass"], (0, 0.530, 0.600), (0, 0.65, 0.8), 5, 0.085, 0.0135, 0.9, -0.05)]
    return out


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------
def pose(arm, f, hips=(0, 0, 0), sway=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), L=((0, 0, 0), (0, 0, 0), (0, 0, 0)), R=None, lL=(0, 0, 0), lR=(0, 0, 0)):
    """One key of the whole body. L, R: turns of upper arm, forearm, hand (R: None = L mirrored); lL, lR: bend of thigh, shin, foot."""
    P = arm.pose.bones
    key_loc(P["hips"], f, hips)
    for b, r in (("hips", sway), ("spine", spine), ("chest", chest), ("neck", neck), ("head", head)):
        key_rot(P[b], f, *r)
    R = R or tuple((a[0], -a[1], -a[2]) for a in L)
    for s, a in (("L", L), ("R", R)):
        for b, r in zip(("upper_arm", "forearm", "hand"), a):
            key_rot(P[f"{b}.{s}"], f, *r)
    for s, a in (("L", lL), ("R", lR)):
        for b, r in zip(("thigh", "shin", "foot"), a):
            key_rot(P[f"{b}.{s}"], f, x=r)


CROUCH = dict(hips=(0, -0.045, 0), spine=(10, 0, 0), chest=(12, 0, 0), neck=(-6, 0, 0), head=(-16, 0, 0), L=((-16, 0, -10), (-34, 0, 0), (0, 0, 0)), lL=(-26, 40, -14), lR=(-26, 40, -14))


def idle_keys(arm):
    """Never still: bobbing, the head jerking from side to side, the claws working."""
    for f, k, look, tilt, g in ((1, 0, 0, 0, 0), (9, 1, 0, 0, 1), (17, 0, 14, 10, 0), (21, 0.2, 16, 12, 1), (27, 1, 15, 10, 0), (35, 0, -16, -8, 1), (39, 0.3, -18, -12, 0), (47, 1, -12, -8, 1), (55, 0, 0, 0, 0)):
        pose(arm, f, (0, -0.045 - 0.014 * k, 0), (0, 0, 0), (10 + 2 * k, 0, 0), (12 - 3 * k, 0.3 * look, 0), (-6, 0, 0), (-16 + 3 * k, look, tilt),
             ((-16 - 5 * k, 0, -10 - 4 * g), (-34 - 10 * k, 0, 0), (-14 * g, 0, 0)), None, (-26 - 5 * k, 40 + 9 * k, -14 - 4 * k), (-26 - 5 * k, 40 + 9 * k, -14 - 4 * k))


def walk_keys(arm):
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(ph)
        pose(arm, f, (0.014 * c, -0.050 + 0.014 * math.cos(2 * ph), 0), (0, 8 * s, 6 * c), (16, 0, -4 * c), (14, -12 * s, 0), (-8, 0, 0), (-22, 6 * s, -4 * c),
             ((24 * s - 16, 0, -10), (-36, 0, 0), (0, 0, 0)), ((-24 * s - 16, 0, 10), (-36, 0, 0), (0, 0, 0)),
             (-30 - 28 * s, 42 + 34 * max(0.0, c), -14 - 4 * s), (-30 + 28 * s, 42 + 34 * max(0.0, -c), -14 + 4 * s))


def run_keys(arm):
    """On all fours: the hands reach and pull, the hind legs shove."""
    for f, ph in bc._cycle(14):
        s, c = math.sin(ph), math.cos(ph)                     # s = 1: stretched in the air; -1: gathered, the feet landing beside the hands
        s2 = math.sin(ph + 0.5)
        pose(arm, f, (0, -0.075 + 0.055 * s, 0), (26 - 10 * c, 0, 0), (26 - 12 * s, 0, 0), (14 - 8 * s, 0, 0), (-22, 0, 0), (-44 + 8 * s, 0, 0),
             ((-74 - 52 * s2, 0, 8), (-26 + 14 * s, 0, 0), (10 - 22 * s, 0, 0)), ((-66 - 52 * math.sin(ph + 0.15), 0, -8), (-26 + 14 * s, 0, 0), (10 - 22 * s, 0, 0)),
             (-66 + 62 * s2, 66 - 42 * s, -14 + 26 * s), (-60 + 62 * math.sin(ph + 0.2), 66 - 42 * s, -14 + 26 * s))


def jump_keys(arm):
    up = dict(spine=(-4, 0, 0), chest=(-8, 0, 0), neck=(0, 0, 0), head=(-6, 0, 0), L=((-120, 0, -24), (-44, 0, 0), (-20, 0, 0)))
    pose(arm, 1, **CROUCH)
    pose(arm, 8, (0, -0.130, 0), (0, 0, 0), (24, 0, 0), (20, 0, 0), (-10, 0, 0), (-28, 0, 0), ((34, 0, -16), (-30, 0, 0), (0, 0, 0)), None, (-66, 92, -28), (-66, 92, -28))
    pose(arm, 13, (0, 0.02, 0), **up, lL=(8, 8, 30), lR=(8, 8, 30))
    pose(arm, 20, (0, 0.04, 0), **up, lL=(-62, 70, 12), lR=(-40, 60, 12))
    pose(arm, 30, (0, -0.120, 0), (0, 0, 0), (26, 0, 0), (18, 0, 0), (-10, 0, 0), (-28, 0, 0), ((-40, 0, -20), (-26, 0, 0), (0, 0, 0)), None, (-62, 88, -28), (-62, 88, -28))
    pose(arm, 40, **CROUCH)


def hit_keys(arm):
    pose(arm, 1, **CROUCH)
    pose(arm, 4, (0, -0.02, -0.05), (-10, 12, 0), (-14, 0, 0), (-16, 12, 0), (-8, 0, 0), (-14, 0, 12), ((-70, 0, -30), (-40, 0, 0), (-20, 0, 0)), None, (-34, 34, -6), (-10, 30, -14))
    pose(arm, 9, (0, -0.05, -0.05), (-6, 8, 0), (-6, 0, 0), (-8, 8, 0), (-6, 0, 0), (-8, 0, 8), ((-50, 0, -24), (-40, 0, 0), (-10, 0, 0)), None, (-34, 40, -8), (-16, 36, -14))
    pose(arm, 20, **CROUCH)


def wave_keys(arm):
    pose(arm, 1, **CROUCH)
    for f, k in ((10, 0), (15, 1), (20, 0), (25, 1), (30, 0)):
        pose(arm, f, (0, -0.045 - 0.02 * k, 0), (0, 0, 0), (6, 0, 0), (6, 0, 0), (-6, 0, 0), (-16, 0, 10 * (1 - 2 * k)), ((-150, 0, -20 + 14 * k), (-26, 0, 0), (0, 0, 0)), None, (-26 - 6 * k, 40 + 12 * k, -14 - 6 * k), (-26 - 6 * k, 40 + 12 * k, -14 - 6 * k))
    pose(arm, 40, **CROUCH)


@bc.hit(11)
def rake_keys(arm):
    """One hop forward, the right claws from over the shoulder."""
    pose(arm, 1, **CROUCH)
    pose(arm, 6, (0, -0.090, 0.02), (0, -22, 0), (6, -12, 0), (4, -24, 0), (-6, 0, 0), (-12, 44, 0), ((-46, 0, -10), (-50, 0, 0), (0, 0, 0)), ((-150, 0, 34), (-66, 0, 0), (30, 0, 0)), (-50, 66, -18), (-20, 60, -36))
    pose(arm, 11, (0, -0.050, -0.10), (8, 26, 0), (24, 12, 0), (18, 26, 0), (-10, 0, 0), (-32, -40, 0), ((30, 0, -26), (-44, 0, 0), (0, 0, 0)), ((-62, 0, -20), (-14, 0, 0), (-34, 0, 0)), (-66, 58, 6), (10, 26, -20))
    pose(arm, 15, (0, -0.090, -0.09), (8, 34, 0), (26, 16, 0), (20, 32, 0), (-10, 0, 0), (-34, -52, 0), ((34, 0, -26), (-44, 0, 0), (0, 0, 0)), ((-24, 0, -26), (-30, 0, 0), (-30, 0, 0)), (-64, 70, -4), (6, 40, -30))
    pose(arm, 26, **CROUCH)


@bc.hit(12)
def bite_keys(arm):
    """Throws itself forward, both arms wide, teeth first."""
    pose(arm, 1, **CROUCH)
    pose(arm, 7, (0, -0.120, 0.05), (0, 0, 0), (4, 0, 0), (-8, 0, 0), (-10, 0, 0), (4, 0, 0), ((40, 0, -52), (-60, 0, 0), (0, 0, 0)), None, (-60, 90, -28), (-44, 84, -38))
    pose(arm, 12, (0, 0.015, -0.16), (28, 0, 0), (24, 0, 0), (14, 0, 0), (-16, 0, 0), (-54, 0, 0), ((-92, 0, -34), (-20, 0, 0), (-20, 0, 0)), None, (-20, 22, 20), (24, 26, 24))
    pose(arm, 15, (0, -0.060, -0.17), (22, 0, 0), (26, 0, 0), (16, 0, 0), (-10, 0, 0), (-32, 0, 0), ((-84, 0, 14), (-52, 0, 0), (-30, 0, 0)), None, (-62, 60, -4), (-34, 60, -14))
    pose(arm, 28, **CROUCH)


@bc.hit(18)
def spit_keys(arm):
    """Swells up, leans back, and spits."""
    pose(arm, 1, **CROUCH)
    pose(arm, 8, (0, -0.080, 0.02), (0, 0, 0), (16, 0, 0), (18, 0, 0), (4, 0, 0), (-4, 0, 0), ((-30, 0, 12), (-90, 0, 0), (0, 0, 0)), None, (-44, 66, -22), (-44, 66, -22))
    pose(arm, 14, (0, -0.020, 0.05), (-6, 0, 0), (-18, 0, 0), (-22, 0, 0), (-18, 0, 0), (-20, 0, 0), ((26, 0, -46), (-40, 0, 0), (0, 0, 0)), None, (-10, 32, -14), (-10, 32, -14))
    pose(arm, 18, (0, -0.070, -0.07), (4, 0, 0), (22, 0, 0), (20, 0, 0), (6, 0, 0), (-34, 0, 0), ((48, 0, -34), (-30, 0, 0), (0, 0, 0)), None, (-54, 62, -10), (-22, 54, -32))
    pose(arm, 23, (0, -0.080, -0.07), (4, 0, 0), (24, 0, 0), (22, 0, 0), (6, 0, 0), (-32, 0, 0), ((40, 0, -30), (-34, 0, 0), (0, 0, 0)), None, (-56, 66, -12), (-24, 58, -34))
    pose(arm, 36, **CROUCH)


def parts():
    M = mats()
    bc.COLLIDER.update(scale=1.1)
    return M, body(M) + hands(M) + head(M) + crust(M)


def recipe_imp():
    R = {"hips": (0.14, 0.12), "spine": (0.14, 0.13), "chest": (0.16, 0.12), "neck": 0.08, "shoulder": 0.06, "elbow": 0.045, "wrist": 0.04, "hip": 0.075, "knee": 0.055, "ankle": 0.045, "toe": 0.03}
    M, P = parts()
    return J, R, M, P, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Rake": rake_keys, "Combo2": bite_keys, "Combo3": spit_keys}
