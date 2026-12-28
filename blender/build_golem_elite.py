"""炎冠石將 Emberlord, the captain of the ember sentinels (build_monsters.py --char golem_elite).

The same stones as 燼石衛 (build_golem.py), but these stood in the fire until they were black. The gold of the arena has run together on it: a sun
carried on its back, a crown of flames, a brazier for a shoulder, a hammer made of what was a column's capital.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import build_character as bc
import build_golem as bg
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf

H = 2.75
V = Vector
SUN = np.array([0.0, 0.470, 2.060])                          # the middle of the disc on its back
TILT = math.radians(-7)                                      # (its top leans back)


def mats():
    M = bg.mats(stone="#50474A", pale="#645857", brown="#3E3638", bronze="#E8AE42", red="#8A1420", light="#A2917F", dark="#1C1718", moss=("#6E6763", "#938B83"), most=(0.55, 0.45, 0.6), soot="#120D0D",
                embers=(5.2, 0.105), hot="#FF5A0E", core="#FFE7A8", sun=("#FFB43C", 1.25), patina=0.12)
    p = mo.Paint(M["bronze"])                                # beaten: bright where hands and weather went over it
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(24, 3), 0.4)), 0.65, 1.0), 0.6), "#FFE2A0")
    m = bc.make_mat("lining", "#3A0C14", 0.92, height=H, bump="wool", bump_strength=0.4)
    M["lining"] = m
    p = mo.Paint(m)
    p.lay(p.step(p.add(p.attr("warmth"), p.mul(p.noise(15, 6, 0.7), 0.7)), 0.95, 1.30), "#160A0A")
    m = bc.make_mat("cape", "#94182A", 0.90, height=H, bump="wool", bump_strength=0.55)
    M["cape"] = m
    p = mo.Paint(m)                                          # a great sun in gold thread, the hem burnt and still glowing
    p.lay(p.mul(p.step(p.noise(4, 5, at=p.stretch((1, 1, 0.35))), 0.44, 0.72), 0.55), "#5A0E1A")
    k = mo.sunburst(p, (0, 0, 0.98), 0.115, 0.250, 16, 0.026, 0.66, ring=(0.092, 0.268), front=9.0)
    p.lay(p.mul(k, p.step(p.noise(30, 3), 0.26, 0.42)), "#E0A948", 0.5)
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(15, 6, 0.7), 0.5), 0.6))
    p.lay(p.step(t, 0.62, 0.80), "#1D0D0C")
    p.glow(p.mul(p.step(t, 0.84, 0.92), p.step(p.noise(26, 4), 0.46, 0.58)), "#FF6A14", dark=False)
    return M


def out_of(a, r, lift=0.0):
    """A place on the disc: a turned from straight up, r from its middle."""
    x, z = r * math.sin(a), r * math.cos(a)
    return SUN + (x, z * -math.sin(TILT) + lift, z * math.cos(TILT))


def sun(M):
    """The disc: a hoop of gold, fire in its groove, rays by turns straight and like flames."""
    P, G = [], M["bronze"]
    axis = V((0, math.cos(TILT), math.sin(TILT)))
    hoop = [(-0.022, 0.300), (-0.030, 0.312), (-0.030, 0.336), (-0.012, 0.344), (-0.012, 0.366), (-0.030, 0.374), (-0.030, 0.398), (-0.018, 0.412), (0.020, 0.404), (0.026, 0.356), (0.020, 0.306)]
    P.append((bg.mo_ring("hoop", SUN, axis, [*hoop, hoop[0]], G, 96), "chest"))
    P.append((bg.mo_ring("hoop_fire", SUN, axis, [(-0.019, 0.340), (-0.020, 0.355), (-0.019, 0.370)], M["fire"], 72), "chest"))
    for k in range(24):
        P.append((fp.stud("stud", V(out_of(2 * math.pi * (k + 0.5) / 24, 0.324, -0.030)), 0.0085, G, (0, -1, 0)), "chest"))
    for r, w in ((0.322, 0.006), (0.388, 0.007)):            # behind: two fine rings, beads between them
        P.append((bg.mo_ring("hoop_line", SUN, axis, [(0.016, r - 1.5 * w), (0.030, r - w * 0.6), (0.030, r + w * 0.6), (0.014, r + 1.5 * w)], G, 72), "chest"))
    for k in range(20):
        P.append((fp.stud("bead", V(out_of(2 * math.pi * (k + 0.5) / 20, 0.355, 0)) + V((0, 0.024, 0)), 0.013, M["fire"] if k % 5 == 0 else G, (0, 1, 0)), "chest"))
    for k in range(20):
        a = 2 * math.pi * k / 20
        if abs(a - math.pi) < 0.95:                          # (none down behind the cape)
            continue
        if k % 2 == 0:
            L = 0.300 if k % 4 == 0 else 0.235
            line, w = [out_of(a, 0.400), out_of(a, 0.400 + L * 0.5), out_of(a, 0.400 + L)], (0.036, 0.040, 0.026, 0.012, 0.001)
        else:
            L = 0.235
            line = [out_of(a + q, 0.400 + L * t) for t, q in ((0, 0), (0.25, 0.055), (0.5, -0.045), (0.75, 0.035), (1.0, -0.030))]
            w = (0.030, 0.036, 0.027, 0.016, 0.001)
        P.append((mo.blade("ray", line, w, (0.015, 0.014, 0.010, 0.004), (0, -1, 0), G, 16), "chest"))
    for s in (-1, 1):                                        # two arms of gold hold it to the shoulder blades
        a = [(0.150 * s, 0.250, 1.760), (0.215 * s, 0.345, 1.800), (0.235 * s, 0.470, 1.850)]
        P.append((fp.rope("stay", ip.smooth(a, 8), 0.024, G, sides=8), "chest"))
        P.append((fp.rope("stay", ip.smooth([(0.150 * s, 0.250, 1.90), (0.235 * s, 0.385, 2.08), (0.270 * s, 0.462, 2.23)], 8), 0.022, G, sides=8), "chest"))
    return P


def cape(M):
    a = lambda u: (u - 0.5) * 2                                                       # noqa: E731

    def at(u, t):
        q = a(u)
        w = 0.330 + 0.250 * t ** 0.8
        fold = 0.022 * math.cos(q * 13 + 0.5) * (0.35 + t) + 0.014 * math.sin(q * 7 + 1) * t
        return (q * w, 0.330 + 0.060 * min(1, t * 6) + 0.135 * t + fold - 0.10 * q * q * (1 - 0.45 * t), 1.830 - 1.500 * t + 0.045 * q * q * (1 - t))
    o = mo.ragged("cape", at, 60, 26, M["cape"], M["lining"], 7, depth=0.24, seed=17, wall=0.010)
    if max(o.data.polygons, key=lambda q: q.center.y).normal.y < 0:
        o.data.flip_normals()
    names = []
    for k, u in enumerate(np.linspace(0.06, 0.94, 6)):
        names.append(f"cape{k}")
        bc.spring(names[-1], [at(u, t) for t in (0.10, 0.34, 0.58, 0.80, 0.98)], "chest")
    P = [(o, "spring:" + ",".join(names))]
    bar = [np.array(at(u, 0.0)) + (0, 0.004, 0.004) for u in np.linspace(0, 1, 13)]
    P.append((fp.rope("cape_bar", bar, 0.017, M["bronze"], sides=8), "chest"))
    for u in np.linspace(0.08, 0.92, 7):
        P.append((fp.stud("cape_stud", V(at(u, 0.012)) + V((0, 0.018, 0)), 0.020, M["bronze"], (0, 1, 0)), "chest"))
    return P


def crown(M):
    """Seven flames of gold on the band of the helmet."""
    c, P = np.array([0, -0.215, 1.955]), []
    for k, a in enumerate(np.radians((-104, -68, -34, 0, 34, 68, 104))):
        L = (0.150, 0.190, 0.225, 0.310, 0.225, 0.190, 0.150)[k]
        d = np.array([math.sin(a), -math.cos(a), 0])
        b = c + (0.150 * math.sin(a), 0.030 - 0.195 * math.cos(a) * (1.0 if abs(a) < 1 else 0.7), 0.085)
        side = np.array([math.cos(a), math.sin(a), 0]) * (1 if k % 2 else -1)
        line = [b + d * (0.004 + 0.10 * L * t) + (0, 0, L * t) + side * q * L for t, q in ((0, 0), (0.28, 0.060), (0.55, -0.040), (0.80, 0.035), (1.0, -0.010))]
        P.append((mo.blade("crown", line, (0.042, 0.047, 0.037, 0.022, 0.0010), (0.010, 0.009, 0.007, 0.002), tuple(d), M["bronze"], 14), "head"))
    return P


def shoulders(M):
    """Left: the drum of a column with a brazier let into it. Right: three plates of black stone edged with gold, thorns on them."""
    P, G = [], M["bronze"]
    d = mo.drum(71, (0.375, 0.02, 1.845), (0.835, 0.035, 1.790), 0.222, 14, 0.020, 5, 0.018)
    P.append((mo.piece("drum", d, M["pale"], 3000, 0.0098, heat=bg.heat_at((0.44, 0, 1.60), 0.02, 0.28, 0.9)), "shoulder.L"))
    w = V((0.46, 0.015, -0.055)).normalized()
    for t, wide in ((0.375, 0.046), (0.070, 0.040)):
        P.append((bg.ring("drum_ring", V((0.375, 0.02, 1.845)) + w * t, w, 0.206, wide, 0.034, G, 64), "shoulder.L"))
    c = np.array([0.610, 0.027, 2.010])
    bowl = [(-0.030, 0.070), (0.000, 0.120), (0.040, 0.168), (0.085, 0.196), (0.112, 0.204), (0.124, 0.198), (0.118, 0.182), (0.080, 0.166), (0.050, 0.132), (0.040, 0.0)]
    P.append((bg.mo_ring("bowl", c, (0.05, 0, 1.0), bowl, G, 48), "shoulder.L"))
    for k in range(8):
        a = 2 * math.pi * k / 8
        q = c + (0.200 * math.cos(a), 0.200 * math.sin(a), 0.100)
        P.append((mo.spike("bowl_thorn", q, (math.cos(a), math.sin(a), 0.75), 0.082, 0.022, G, 4), "shoulder.L"))
    coal = lambda Q: np.linalg.norm((Q - c - (0, 0, 0.066)) * (1, 1, 2.4), axis=1) - 0.150 + 0.022 * mo.fbm(Q * 16, 3, 4)        # noqa: E731
    coal.centre, coal.reach = c + (0, 0, 0.066), np.array([0.175, 0.175, 0.080])
    P.append((mo.piece("coals", coal, M["fire"], 700, 0.011), "shoulder.L"))
    bc.EXTRA_BONES["beacon"] = (V(c + (0, 0, 0.09)), V(c + (0, 0, 0.19)), "shoulder.L")
    rng = np.random.default_rng(4)
    for k, (c, h, r) in enumerate((((-0.560, 0.020, 1.965), (0.250, 0.250, 0.062), (2, -12, 4)), ((-0.735, 0.020, 1.845), (0.170, 0.235, 0.056), (0, -38, 2)), ((-0.815, 0.022, 1.690), (0.125, 0.205, 0.050), (0, -58, 0)))):
        P.append((mo.piece("plate", mo.stone(200 + k, c, h, r, (0.86, 0.86), 6, 0.018, 0.008, bulge=0.025), M["brown" if k % 2 else "stone"], 1300, 0.0105, heat=bg.heat_at((-0.45, 0, 1.66), 0.05, 0.36, 0.7)), "shoulder.R"))
        R = mo.turned(r)
        P.append((mo.piece("plate_gold", mo.stone(210 + k, np.array(c) - R @ np.array((0, 0, h[2] * 0.62)), (h[0] + 0.012, h[1] + 0.012, 0.021), r, 1.0, 4, 0.010, 0.002), G, 520, 0.0100), "shoulder.R"))
        for q in ((-0.45, -0.55), (-0.45, 0.55), (-0.62, 0.0)) if k < 2 else ((-0.2, -0.5), (-0.2, 0.5)):
            b = np.array(c) + R @ np.array((h[0] * q[0], h[1] * q[1], h[2] * 0.80))
            P.append((mo.spike("thorn", b, R @ np.array((-0.45, 0.25 * q[1], 1.0)), 0.150 - 0.03 * k, 0.034, G, 4, rng.uniform(0, 1)), "shoulder.R"))
    boulder = mo.stone(73, (-0.500, 0.02, 1.830), (0.185, 0.205, 0.130), (6, -14, 18), 0.86, 9, 0.040, 0.016, bulge=0.03)
    P.append((mo.piece("boulder", boulder, M["brown"], 1100, 0.012, heat=bg.heat_at((-0.46, 0, 1.70), 0.02, 0.28, 0.9)), "shoulder.R"))
    return P


def trims(M):
    """Gold on the limbs, and on the capital that is now a hammer."""
    P, G = [], M["bronze"]
    both = [(mo.piece("trim", mo.stone(300 + k, c, h, r, 1.0, 4, 0.012, 0.002), G, 520, 0.0100), b) for k, (c, h, r, b) in enumerate((
        ((0.288, 0.006, 0.225), (0.168, 0.172, 0.022), (0, -3, 0), "shin.L"), ((0.281, 0.005, 0.440), (0.146, 0.150, 0.018), (0, -3, 0), "shin.L"),
        ((0.232, -0.012, 0.862), (0.150, 0.158, 0.018), (4, -10, 0), "thigh.L")))]
    both.append((mo.spike("knee_thorn", (0.268, -0.196, 0.575), (0, -1, 0.40), 0.120, 0.044, G, 4, math.pi / 4), "shin.L"))
    P += both + mo.mirrored(both)
    lines = [((0.760, -0.004, 0.985), (0.150, 0.160, 0.018), (6, -7, 3)), ((0.735, -0.002, 1.180), (0.168, 0.176, 0.018), (6, -7, 3))]
    P += [(mo.piece("trim", mo.stone(310 + k, c, h, r, 1.0, 4, 0.012, 0.002), G, 520, 0.0100), "forearm.L") for k, (c, h, r) in enumerate(lines)]
    c, r = np.array([-0.770, -0.078, 0.665]), (6, 4, 4)
    R = mo.turned(r)
    for z, h in ((0.078, 0.022), (-0.078, 0.022)):
        P.append((mo.piece("hammer_gold", mo.stone(320, c + R @ np.array((0, 0, z)), (0.274, 0.274, h), r, 1.0, 4, 0.012, 0.002), G, 800, 0.0105), "hand.R"))
    for d in ((-1, 0, 0), (0, -1, 0), (0, 1, 0), (1, 0, 0)):
        w = R @ np.array(d, dtype=float)
        P.append((mo.spike("hammer_thorn", c + w * 0.255, w, 0.150 if d[0] >= 0 else 0.190, 0.082, G, 4, math.pi / 4), "hand.R"))
    P.append((mo.spike("hammer_foot", c - R @ np.array((0, 0, 0.100)), -(R @ np.array((0, 0, 1.0))), 0.100, 0.110, G, 4, math.pi / 4), "hand.R"))
    gorget = [(0.300 * math.cos(a), -0.02 + 0.215 * math.sin(a), 1.800 + 0.030 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 44, endpoint=False)]
    P.append((fp.rope("gorget", gorget, 0.022, G, closed=True, sides=8), "chest"))
    for k in range(7):                                       # a pendant of rays under it
        a = math.radians(-90 + (k - 3) * 17)
        b = np.array([0.300 * math.cos(a), -0.02 + 0.215 * math.sin(a), 1.788 + 0.030 * math.sin(a)])
        P.append((mo.spike("collar_ray", b + (0, -0.012, 0), (0.25 * math.cos(a), -0.42, -1.0), 0.115 - 0.014 * abs(k - 3), 0.021, G, 4, math.pi / 4), "chest"))
    return P


@bc.hit(24)
def rite_keys(arm):
    """Stoops, takes hold of the ground, and hauls it up with both arms."""
    pose = bg.pose
    L0, R0 = ((-4, 0, -6), (-16, 0, 0), (0, 0, 0), 0), ((-2, 0, 6), (-14, 0, 0), (0, 0, 0), 0)
    low, up = (-52, 70, -18), (-14, 16, -4)
    pose(arm, 1, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), L0, R0, (-6, 12, -6), (-6, 12, -6))
    pose(arm, 11, (0, -0.22, -0.04), (0, 0, 0), (26, 0, 0), (20, 0, 0), (-26, 0, 0), ((-34, 0, -40), (-34, 0, 0), (0, 0, 0), 6), ((-34, 0, 40), (-30, 0, 0), (0, 0, 0), -6), low, low)
    pose(arm, 16, (0, -0.23, -0.04), (0, 0, 0), (28, 0, 0), (21, 0, 0), (-26, 0, 0), ((-38, 0, -44), (-30, 0, 0), (0, 0, 0), 8), ((-38, 0, 44), (-26, 0, 0), (0, 0, 0), -8), (-53, 72, -19), (-53, 72, -19))
    pose(arm, 24, (0, 0.03, 0.05), (0, 0, 0), (-10, 0, 0), (-14, 0, 0), (-6, 0, 0), ((-112, 0, -58), (-44, 0, 0), (-10, 0, 0), -20), ((-112, 0, 58), (-40, 0, 0), (-10, 0, 0), 20), up, up)
    pose(arm, 34, (0, 0.02, 0.05), (0, 0, 0), (-11, 0, 0), (-15, 0, 0), (-4, 0, 0), ((-118, 0, -62), (-40, 0, 0), (-14, 0, 0), -22), ((-118, 0, 62), (-36, 0, 0), (-14, 0, 0), 22), up, up)
    pose(arm, 50, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), L0, R0, (-6, 12, -6), (-6, 12, -6))


def parts():
    M, J = mats(), bg.rig()
    P = mo.drop(bg.trunk(M), "crest", "collar") + mo.drop(bg.head(M), "horn") + bg.limbs(J, M) + bg.banner(M) + bg.core(J, M)
    return M, J, P + sun(M) + cape(M) + crown(M) + shoulders(M) + trims(M)


def recipe_golem_elite():
    R = {"hips": (0.20, 0.17), "spine": (0.18, 0.16), "chest": (0.28, 0.20), "neck": 0.10, "shoulder": 0.12, "elbow": 0.10, "wrist": 0.10, "hip": 0.14, "knee": 0.14, "ankle": 0.14, "toe": 0.08}
    M, J, P = parts()
    return J, R, M, P, H, {"Idle": bg.idle_keys, "Walk": bg.walk_keys, "Run": bg.run_keys, "Hit": bg.hit_keys, "Smash": bg.smash_keys, "Combo2": bg.swing_keys, "Combo3": bg.quake_keys, "Rite": rite_keys}
