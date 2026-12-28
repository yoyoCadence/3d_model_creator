"""熔渣鬼王 Slag King (build_monsters.py --char imp_elite).

The biggest of the pack: the body and the way it moves are 熔渣鬼's (build_imp.py), but its skin has gone the red of old blood, its horns have grown
round on themselves, torn wings hang from its shoulders, its fists are lumps of basalt, and it wears the heads of the ones who came before it.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import build_character as bc
import build_imp as bi
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from build_character import key_rot
from build_imp import J, boxed, hot, j, two
from sdf import ball, blend, carve, egg, tube

H = 1.55
V = Vector


def mats():
    M = bi.mats(skin="#6E2A22", dim="#35161A", pale="#8E4130", worn="#B86B4C", slag="#3A3234", slag_dim="#221C20", rust="#5E2A1C", slag_worn="#857470",
                glass=("#17131A", "#2B1C22", "#9A2E12", "#FFC45E"), hot="#FF5A0C", core="#FFD27A", cracks=0.100)
    m = lambda n, c, r, **k: bc.make_mat(n, c, r, height=H, **{"noise": 0.08, "noise_scale": 8, **k})             # noqa: E731
    M.update(bone=m("bone", "#CDBE9C", 0.65, bump="stone", bump_strength=0.3), iron=m("iron", "#3E3A40", 0.45, metal=0.85, bump="metal", bump_strength=0.5),
             brass=m("brass", "#D0953A", 0.36, metal=0.9, bump="metal", bump_strength=0.25), hide=m("hide", "#7A2420", 0.72, bump="leather", bump_strength=0.6), hide_in=m("hide_in", "#93301F", 0.78, bump="leather", bump_strength=0.5),
             leather=m("leather", "#33231F", 0.85, bump="leather", bump_strength=0.7))
    p = mo.Paint(M["bone"])
    p.lay(p.mul(p.step(p.noise(9, 5), 0.42, 0.68), 0.55), "#8A6F4E")
    p.lay(p.mul(p.step(p.attr("pit"), 0.12, 0.8), 0.7), "#3A2A20")
    for k in ("iron", "brass"):
        p = mo.Paint(M[k])
        p.lay(p.mul(p.step(p.noise(10, 5), 0.48, 0.70), 0.6), "#5A2E1C" if k == "iron" else "#6A3A18", 0.7)
        p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(26, 3), 0.4)), 0.60, 0.95), 0.75), "#A7A0A0" if k == "iron" else "#FFD98C")
    for k in ("hide", "hide_in"):                             # the skin of the wings: thin, veined, burning away at the edge
        p = mo.Paint(M[k])
        p.lay(p.mul(p.step(p.noise(6, 5), 0.44, 0.70), 0.6), "#40151A")
        p.lay(p.mul(p.step(p.cracks(6, 0.10), 0.045, 0.010), 0.55), "#2B0F14")
        t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(15, 6, 0.7), 0.5), 0.55))
        p.lay(p.step(t, 0.55, 0.78), "#1C0D0C")
        p.glow(p.mul(p.step(t, 0.76, 0.90), p.step(p.noise(24, 4), 0.42, 0.58)), "#FF6A14", dark=False)
    p = mo.Paint(M["leather"])
    p.lay(p.mul(p.step(p.noise(9, 5), 0.48, 0.72), 0.5), "#5A4034")
    return M


# ---- the head ----------------------------------------------------------------------------------------------------------------------------------
def horns(M):
    """A ram's: out from the temples, back, down and round to the front. Before them a small straight pair, and a crown of iron nailed on."""
    c, out = bi.SKULL, []
    s = lambda x, y, z: np.array(c + np.array((x, y, z)))                             # noqa: E731
    for q in (-1, 1):
        P = np.array(ip.smooth([s(x * q, y, z) for x, y, z in ((0.074, 0.012, 0.070), (0.122, 0.052, 0.158), (0.182, 0.122, 0.168), (0.228, 0.166, 0.078), (0.252, 0.134, -0.048), (0.268, 0.030, -0.112), (0.292, -0.082, -0.078),
                                                               (0.322, -0.132, 0.014), (0.342, -0.098, 0.092), (0.352, -0.036, 0.112))], 44))
        g = np.linspace(0, 1, 45)
        rad = 0.050 * (1 - g) ** 0.55 + 0.0012 + 0.0060 * np.abs(np.sin(g * 40)) * (1 - g)
        o = fp.rope("ram", P, rad, M["glass"], sides=11)
        Z = sdf.points(o)
        k = np.argmin(np.linalg.norm(Z[:, None] - P[None], axis=2), axis=1) / (len(P) - 1)
        mo.note(o, "warmth", 0.04 + 0.92 * k ** 2.2)
        out.append((o, "head"))
        foot = mo.stone(170 + q, P[2], (0.062, 0.062, 0.024), (-18, 34 * q, 0), 0.85, 7, 0.012, 0.007)
        out.append((mo.piece("horn_foot", foot, M["slag"], 320, 0.0080, heat=0.45), "head"))
        P = np.array(ip.smooth([s(0.050 * q, -0.082, 0.098), s(0.062 * q, -0.112, 0.150), s(0.066 * q, -0.118, 0.205)], 8))
        o = fp.rope("stub", P, [0.0165 * (1 - t) ** 0.7 + 0.0008 for t in np.linspace(0, 1, 9)], M["glass"], sides=8)
        mo.note(o, "warmth", np.repeat(np.linspace(0, 1, 9) ** 1.4, 8)[:len(o.data.vertices)] if len(o.data.vertices) == 72 else 0.5)
        out.append((o, "head"))
    ring = [s(0.126 * math.sin(a), 0.030 - 0.138 * math.cos(a), 0.090 + 0.014 * math.cos(a) * -1 + 0.010) for a in np.linspace(-1.35, 1.35, 13)]
    import build_golem as bg
    out.append((bg.diadem("crown", ring, 0.040, 0.013, M["iron"]), "head"))
    for k, a in enumerate(np.linspace(-1.2, 1.2, 7)):
        d = np.array([math.sin(a), -math.cos(a), 0])
        b = s(0.126 * math.sin(a), 0.030 - 0.138 * math.cos(a), 0.114 - 0.014 * math.cos(a)) + d * 0.008
        L = (0.055, 0.075, 0.060, 0.115, 0.060, 0.075, 0.055)[k]
        out.append((mo.blade("tooth_iron", [b, b + d * 0.05 * L + (0, 0, 0.5 * L), b + d * 0.12 * L + (0.10 * L * (k % 2 - 0.5), 0, L)], (0.019, 0.015, 0.0008), (0.0055, 0.005, 0.001), tuple(d), M["iron"], 5), "head"))
        out.append((fp.stud("nail", V(b + d * 0.006 + (0, 0, -0.016)), 0.0075, M["brass"], tuple(d)), "head"))
    rng = np.random.default_rng(8)                            # a beard of splinters
    for x, L in ((-0.046, 0.060), (-0.024, 0.085), (0.0, 0.110), (0.024, 0.085), (0.046, 0.060)):
        out.append(bi.claw(rng, M, s(x, -0.128 + 1.6 * abs(x) ** 1.4, -0.138), (0.5 * x, -0.25, -1.0), L, 0.0125, (0, -0.10, 0), "head"))
    for q in (-1, 1):                                        # tusks
        P = np.array(ip.smooth([s(0.078 * q, -0.112, -0.090), s(0.094 * q, -0.150, -0.070), s(0.100 * q, -0.156, -0.022), s(0.092 * q, -0.150, 0.010)], 8))
        out.append((fp.rope("tusk", P, [0.0150 * (1 - t) ** 0.65 + 0.0008 for t in np.linspace(0, 1, 9)], M["bone"], sides=8), "head"))
    return out


def skull(M, c, k, turn, bone):
    """A little head on a cord: one of its own kind's."""
    R = mo.turned(turn)
    p = lambda x, y, z: np.array(c) + R @ (np.array((x, y, z)) * k)                   # noqa: E731
    f = blend(0.012 * k, egg(p(0, 0.10, 0.10), np.array((0.42, 0.46, 0.40)) * k, R), egg(p(0, -0.16, -0.22), np.array((0.27, 0.26, 0.24)) * k, R))
    f = carve(f, blend(0.003, *[egg(p(0.17 * q, -0.36, 0.02), np.array((0.12, 0.17, 0.115)) * k, R) for q in (-1, 1)]), 0.03 * k)
    f = carve(f, egg(p(0, -0.42, -0.16), np.array((0.045, 0.10, 0.07)) * k, R), 0.02 * k)
    f = carve(f, blend(0.002, *[egg(p(x, -0.42, -0.36), np.array((0.022, 0.12, 0.07)) * k, R) for x in (-0.12, -0.04, 0.04, 0.12)]), 0.01 * k)
    c, e = np.array(c), 0.62 * k
    out = [(mo.piece("trophy", boxed(f, c - e, c + e), M["bone"], 380, 0.072 * k, wear=0.08 * k), bone)]
    for q in (-1, 1):
        out.append((fp.rope("trophy_horn", [p(0.30 * q, 0.02, 0.34), p(0.42 * q, 0.05, 0.62), p(0.36 * q, -0.04, 0.88)], [0.085 * k, 0.055 * k, 0.004 * k], M["glass"], sides=6), bone))
    return out


def dress(M):
    """A cord of heads about the neck, a belt with a brass boss, a torn apron."""
    out = []
    a = np.linspace(-1.75, 1.75, 23)
    cord = np.array([(0.172 * math.sin(t), -0.010 - 0.175 * math.cos(t) * (1.0 if abs(t) < 1.57 else 0.7), 0.815 - 0.105 * max(0.0, math.cos(t)) ** 1.3) for t in a])
    cord = np.vstack([cord, [(0.10, 0.125, 0.86), (0.0, 0.140, 0.865), (-0.10, 0.125, 0.86)]])
    out.append((fp.rope("cord", cord, 0.0065, M["leather"], closed=True, sides=6), "chest"))
    for t, k in ((-0.92, 0.062), (-0.46, 0.070), (0.0, 0.084), (0.46, 0.070), (0.92, 0.062)):
        c = np.array((0.176 * math.sin(t), -0.016 - 0.186 * math.cos(t), 0.785 - 0.105 * math.cos(t) ** 1.3 - 0.35 * k))
        out += skull(M, c, k, (8, 0, math.degrees(t)), "chest")
    import build_golem as bg
    ring = [(0.166 * math.cos(t), 0.030 + 0.150 * math.sin(t), 0.500 - 0.012 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 44, endpoint=False)]
    field = lambda P: (np.hypot(P[:, 0] / 0.166, (P[:, 1] - 0.030) / 0.150) - 1) * 0.155           # noqa: E731
    out.append((ip.band("belt", field, np.array(ring), 0.050, M["leather"], lift=0.004, thick=0.008, closed=True), "hips"))
    c = V((0, -0.132, 0.505))
    out.append((bg.mo_ring("boss", c, (0, -1, 0.1), [(-0.010, 0.0), (0.012, 0.0), (0.014, 0.026), (0.008, 0.034), (0.012, 0.042), (0.006, 0.052), (-0.010, 0.054)], M["brass"], 32), "hips"))
    out.append((mo.piece("boss_fire", boxed(ball(np.array(c) + (0, -0.010, 0), 0.020), np.array(c) - 0.035, np.array(c) + 0.035), M["fire"], 140, 0.006), "hips"))
    for t in np.linspace(0, 2 * math.pi, 13)[1:-1]:
        t -= math.pi / 2
        out.append((fp.stud("stud", V((0.180 * math.cos(t), 0.030 + 0.164 * math.sin(t), 0.500 - 0.012 * math.sin(t))), 0.0110, M["brass"], (math.cos(t), math.sin(t), 0)), "hips"))
    for nm, mid, w, L in (("apronF", -math.pi / 2, 0.42, 0.285), ("apronB", math.pi / 2, 0.52, 0.250)):
        def at(u, t, mid=mid, w=w, L=L):
            g = mid + (u - 0.5) * 2 * w * (1 + 0.15 * t)
            r = 1.05 + 0.20 * t + 0.030 * math.sin(u * 19) * (0.3 + t)
            return (0.166 * r * math.cos(g), 0.030 + 0.150 * r * math.sin(g), 0.486 - L * t)
        o = mo.ragged(nm, at, 22, 12, M["hide"], M["hide_in"], 4, depth=0.40, seed=5 + len(nm), wall=0.006)
        big = max(o.data.polygons, key=lambda q: abs(q.center.y - 0.03))
        if big.normal.y * (big.center.y - 0.03) < 0:
            o.data.flip_normals()
        names = []
        for k, u in enumerate((0.2, 0.8)):
            names.append(f"{nm}{k}")
            bc.spring(names[-1], [at(u, t) for t in (0.08, 0.40, 0.70, 0.98)], "hips")
        out.append((o, "spring:" + ",".join(names)))
    return out


def fists(M):
    """Basalt grown over forearm and hand, its cracks alight, thorns over the knuckles."""
    e, w, h = j["elbow.L"], j["wrist.L"], j["hand_end.L"]
    d = (w - e) / np.linalg.norm(w - e)
    out = [(mo.piece("gauntlet", mo.stone(141, e * 0.36 + w * 0.64 + (0.012, 0.004, 0), (0.080, 0.090, 0.098), (-22, -16, 0), (1.22, 1.22), 12, 0.022, 0.012, bulge=0.014), M["slag"], 1300, 0.0088, heat=lambda P: 0.72 * (1 - sdf.step(np.abs((P - w) @ d), 0.0, 0.10))), "forearm.L"),
           (mo.piece("cuff_stone", mo.stone(142, e * 0.80 + w * 0.20 + (0.010, 0.006, 0), (0.058, 0.062, 0.030), (-22, -16, 0), (1.1, 1.1), 9, 0.014, 0.008), M["slag"], 420, 0.0088, heat=0.35), "forearm.L"),
           (mo.piece("knuckles", mo.stone(143, w * 0.62 + h * 0.38 + (0.034, 0.002, 0.004), (0.034, 0.082, 0.056), (-10, -10, 0), (0.95, 0.95), 9, 0.014, 0.009, bulge=0.010), M["slag"], 620, 0.0082, heat=0.45), "hand.L")]
    rng = np.random.default_rng(17)
    for k, y in enumerate((-0.052, 0.0, 0.052)):
        out.append(bi.claw(rng, M, w * 0.62 + h * 0.38 + (0.058, y, 0.008), (1.0, 0.3 * y / 0.05, -0.15), 0.078, 0.0170, (0, 0, -0.20), "hand.L"))
    for k in range(4):
        q = e * (0.62 - 0.17 * k) + w * (0.38 + 0.17 * k)
        out.append(bi.claw(rng, M, q + (0.050 + 0.008 * k, 0.070, 0.0), (0.55, 1.0, 0.45), 0.105 - 0.012 * k, 0.0175, (0, 0, 0.15), "forearm.L"))
    return out + mo.mirrored(out)


WING = [np.array(p) for p in ((0.062, 0.128, 0.795), (0.175, 0.215, 1.010), (0.335, 0.300, 1.240), (0.560, 0.330, 1.150), (0.720, 0.310, 0.930))]


def wings(M):
    """Torn hide between five fingers of bone, on a joint of its own at the shoulder blade."""
    out = []
    lead = np.array(ip.smooth(WING, 40))
    foot = [np.array(p) for p in ((0.050, 0.150, 0.640), (0.150, 0.250, 0.590), (0.300, 0.330, 0.560), (0.500, 0.365, 0.600), (0.700, 0.335, 0.760))]
    trail = np.array(ip.smooth(foot, 40))
    at_ = lambda u, A: np.array([np.interp(u * 40, np.arange(41), A[:, i]) for i in range(3)])          # noqa: E731

    def at(u, t):
        a, b = at_(u, lead), at_(u, trail)
        span = u * 4 % 1
        sag = 4 * span * (1 - span)                          # (between the fingers the skin hangs back and is cut out below)
        t2 = t * (1 - 0.24 * sag)
        return tuple(a + (b - a) * t2 + np.array([0, 0.045, 0]) * math.sin(math.pi * min(1, t2)) + np.array([0, 0.020, 0]) * sag * t)
    o = mo.ragged("wing", at, 56, 20, M["hide"], M["hide_in"], 11, depth=0.22, seed=3, wall=0.005)
    o["cloth"] = True
    out.append((o, "wingL"))
    out.append((fp.rope("wing_arm", lead, np.interp(np.linspace(0, 1, 41), [0, 0.30, 0.52, 0.8, 1.0], [0.030, 0.022, 0.024, 0.013, 0.003]) + 0.002 * np.sin(np.arange(41) * 1.3), M["skin"], sides=8), "wingL"))
    for u in (0.25, 0.5, 0.75):
        P = [np.array(at(u, t)) for t in np.linspace(0, 0.96, 9)]
        out.append((fp.rope("wing_finger", P, [0.0120 * (1 - t) ** 0.7 + 0.0022 for t in np.linspace(0, 1, 9)], M["skin"], sides=6), "wingL"))
    rng = np.random.default_rng(9)
    out.append(bi.claw(rng, M, lead[21] + (0, 0, 0.012), (0.15, -0.35, 1.0), 0.120, 0.0190, (0, -0.35, 0), "wingL"))
    out.append(bi.claw(rng, M, lead[-1], (0.6, 0.0, -1.0), 0.080, 0.0080, (0, 0, 0), "wingL"))
    for o, _ in out:
        if not o.data.attributes.get("warmth"):
            mo.note(o, "warmth", 0.10)
    for nm, q in (("wingL", 1), ("wingR", -1)):
        a = V(WING[0] * (q, 1, 1))
        bc.EXTRA_BONES[nm] = (a, a + V((0.10 * q, 0.08, 0.10)), "chest")
    return out + [(o, "wingR") for o, _ in mo.mirrored([(o, "wingL") for o, _ in out])]


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------
def spread(arm, keys):
    """keys: (frame, open, beat): degrees the wings swing outward and up from half folded."""
    P = arm.pose.bones
    for f, a, b in keys:
        for s, m in (("wingL", 1), ("wingR", -1)):
            key_rot(P[s], f, x=-0.35 * b, y=m * b, z=-m * a)


def winged(fn, *keys):
    def f(arm):
        fn(arm)
        spread(arm, keys)
    if hasattr(fn, "hit_frame"):
        f.hit_frame = fn.hit_frame
    return f


@bc.hit(38)
def dive_keys(arm):
    """Off the ground with one beat, hangs up there, folds the wings and comes down fists first; stays stuck for a while."""
    pose, C = bi.pose, bi.CROUCH
    pose(arm, 1, **C)
    pose(arm, 8, (0, -0.150, 0), (0, 0, 0), (26, 0, 0), (22, 0, 0), (-10, 0, 0), (-34, 0, 0), ((36, 0, -20), (-30, 0, 0), (0, 0, 0)), None, (-70, 96, -28), (-70, 96, -28))
    pose(arm, 12, (0, 0.04, 0), (0, 0, 0), (-8, 0, 0), (-10, 0, 0), (0, 0, 0), (-10, 0, 0), ((-150, 0, -20), (-30, 0, 0), (0, 0, 0)), None, (10, 10, 34), (10, 10, 34))
    for f, k in ((18, 0), (22, 1), (26, 0)):
        pose(arm, f, (0, 0.03 * k, 0), (6, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (12, 0, 0), ((-120 - 20 * k, 0, -34), (-70, 0, 0), (-10, 0, 0)), None, (-46, 62, 14), (-26, 54, 14))
    pose(arm, 31, (0, 0.04, 0), (40, 0, 0), (16, 0, 0), (10, 0, 0), (-10, 0, 0), (-30, 0, 0), ((-172, 0, 14), (-20, 0, 0), (0, 0, 0)), None, (-10, 30, 30), (4, 24, 30))
    low = ((0, -0.190, -0.02), (22, 0, 0), (38, 0, 0), (30, 0, 0), (-10, 0, 0), (-40, 0, 0), ((-96, 0, 10), (-8, 0, 0), (-10, 0, 0)), None, (-84, 92, -20), (-60, 92, -44))
    pose(arm, 38, *low)
    for f, k in ((44, 1), (50, -1), (56, 1)):                # tugs at its fists
        pose(arm, f, (0.012 * k, -0.185, -0.02), (22, 5 * k, 3 * k), (36, 0, 3 * k), (28, 0, 0), (-10, 0, 0), (-34, 8 * k, 6 * k), ((-96, 0, 10), (-10, 0, 0), (-10, 0, 0)), None, (-83, 90, -20), (-60, 90, -44))
    pose(arm, 62, (0, -0.090, 0.03), (0, 0, 0), (2, 0, 0), (0, 0, 0), (-6, 0, 0), (-10, 0, 0), ((-60, 0, -26), (-60, 0, 0), (0, 0, 0)), None, (-44, 62, -20), (-40, 60, -20))
    pose(arm, 72, **C)


def parts():
    M = mats()
    bc.COLLIDER.update(scale=1.1)
    P = bi.body(M) + bi.hands(M) + mo.drop(bi.head(M), "horn", "comb") + mo.drop(bi.crust(M), "bracer")
    return M, P + horns(M) + dress(M) + fists(M) + wings(M)


def recipe_imp_elite():
    R = {"hips": (0.14, 0.12), "spine": (0.14, 0.13), "chest": (0.16, 0.12), "neck": 0.08, "shoulder": 0.06, "elbow": 0.045, "wrist": 0.04, "hip": 0.075, "knee": 0.055, "ankle": 0.045, "toe": 0.03}
    M, P = parts()
    w = winged
    return J, R, M, P, H, {
        "Idle": w(bi.idle_keys, (1, 0, 0), (17, 5, 4), (27, 0, -3), (45, 6, 5), (55, 0, 0)), "Walk": w(bi.walk_keys, (1, 0, 0), (9, 5, 4), (17, 0, 0)), "Run": w(bi.run_keys, (1, -22, -14), (8, -10, 0), (15, -22, -14)),
        "Jump": w(bi.jump_keys, (1, 0, 0), (8, 30, 34), (13, 36, -38), (20, 34, 10), (30, 20, 22), (40, 0, 0)), "Wave": w(bi.wave_keys, (1, 0, 0), (12, 26, 14), (30, 26, 14), (40, 0, 0)), "Hit": w(bi.hit_keys, (1, 0, 0), (4, 22, 22), (20, 0, 0)),
        "Rake": w(bi.rake_keys, (1, 0, 0), (6, 26, 20), (11, 10, -14), (26, 0, 0)), "Combo2": w(bi.bite_keys, (1, 0, 0), (7, 34, 26), (12, -10, -16), (28, 0, 0)), "Combo3": w(bi.spit_keys, (1, 0, 0), (14, 38, 24), (18, 8, -12), (36, 0, 0)),
        "Dive": w(dive_keys, (1, 0, 0), (8, 34, 40), (12, 34, -44), (16, 36, 30), (19, 36, -30), (22, 36, 30), (25, 36, -30), (28, 34, 28), (32, -34, -16), (38, -26, -6), (42, 24, 20), (50, 6, 8), (60, 30, 24), (72, 0, 0))}
