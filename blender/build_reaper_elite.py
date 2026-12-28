"""霜冕死王 Frost Regent, the lord of the pale reapers (build_monsters.py --char reaper_elite).

The bones, the hood and the way it moves are 霜骨鐮衛's (build_reaper.py). This one was a king: black cloth with a silver star on its back, armour on
both sides, a crown of silver and amethyst ice, two fans of ice on its shoulder blades like wings, and a scythe with a blade on either side.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import build_character as bc
import build_reaper as br
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from build_character import key_rot
from sdf import blend, cone, egg

H = br.H
V = Vector


def mats():
    M = br.mats(bone="#C3B9B4", cloth="#2B2738", lining="#3D1F56", rag="#4A4260", faded="#14121C", steel="#3A3C4E", wood="#241E2C", rime="#CFC6F2",
                ice=("#3A1F9C", "#8256E8", "#C3A4FF", "#F6EEFF"), lit="#8A45FF", deep=0.62, eye=("#F0D0FF", "#C054FF"))
    p = mo.Paint(M["cloth"])                                 # a star of silver thread on the cloak
    k = mo.sunburst(p, (0, 0, 1.055), 0.030, 0.185, 8, 0.013, 0.5, ring=(0.066, 0.200, 0.214), front=9.0)
    p.lay(p.mul(k, p.step(p.noise(34, 3), 0.24, 0.40)), "#B8BCD0", 0.45)
    return M


def crown(M):
    """Over the hood: a band of silver, tall points on it, amethyst grown between."""
    f, c, out = br.hood_field(), br.HEAD, []
    zb = c[2] + 0.094
    at = lambda a, z: sdf.cast(f, [np.array([math.sin(a), -math.cos(a), 0]) * 0.3 + (0, c[1] + 0.02, z)], (-math.sin(a), math.cos(a), 0), reach=0.3)[0][0]        # noqa: E731
    ring = [at(a, zb + 0.010 * (1 - math.cos(a))) for a in np.linspace(0, 2 * math.pi, 44, endpoint=False)]
    out.append((ip.band("crown_band", f, np.array(ring), 0.030, M["silver"], lift=0.002, thick=0.007, closed=True), "head"))
    for dz in (-0.017, 0.017):
        r2 = [at(a, zb + dz + 0.010 * (1 - math.cos(a))) + np.array([math.sin(a), -math.cos(a), 0]) * 0.007 for a in np.linspace(0, 2 * math.pi, 44, endpoint=False)]
        out.append((fp.rope("crown_line", r2, 0.0040, M["silver"], closed=True, sides=6), "head"))
    rng = np.random.default_rng(3)
    for k, a in enumerate(np.radians((-128, -92, -58, -28, 0, 28, 58, 92, 128))):
        d = np.array([math.sin(a), -math.cos(a), 0])
        p = at(a, zb + 0.010 * (1 - math.cos(a))) + d * 0.005
        L = (0.100, 0.135, 0.160, 0.185, 0.270, 0.185, 0.160, 0.135, 0.100)[k]
        line = [p + d * (0.10 + 0.05 * (1 - math.cos(a))) * L * t * (2.2 - 1.6 * t) + (0, 0, L * t) for t in (0, 0.35, 0.7, 1.0)]
        out.append((mo.blade("point", line, (0.013, 0.016, 0.012, 0.007, 0.0006), (0.0050, 0.0055, 0.0040, 0.0015), tuple(d), M["silver"], 10), "head"))
        if k in (3, 4, 5):
            out += [(o, "head") for o in br.shards(rng, M, p + d * 0.006, [(tuple(d), 0.018 if k != 4 else 0.026, 0.009 if k != 4 else 0.014)], 0.25)]
    for a in np.radians((-110, -75, -43, -14, 14, 43, 75, 110)):
        d = np.array([math.sin(a), -math.cos(a), 0])
        out += [(o, "head") for o in br.shards(rng, M, at(a, zb + 0.012), [(tuple(d * 0.42 + (0, 0, 1.0)), 0.085 + 0.05 * math.cos(a), 0.0115)], 0.05)]
    return out


FEATHERS = ((82, 0.70), (64, 0.78), (46, 0.76), (28, 0.68), (10, 0.58), (-8, 0.47), (-26, 0.36))


def wings(M):
    """Seven blades of ice a side, on a bone of their own (wingL, wingR) so that they can be spread."""
    out = []
    for s, nm in ((1, "wingL"), (-1, "wingR")):
        rng = np.random.default_rng(40 + s)
        root = np.array([0.105 * s, 0.175, 1.430])
        bc.EXTRA_BONES[nm] = (V(root), V(root + (0.10 * s, 0.05, 0.04)), "chest")
        for k, (deg, L) in enumerate(FEATHERS):
            a = math.radians(deg)
            d = np.array([math.cos(a) * s * 0.92, 0.34 + 0.05 * k, math.sin(a)])
            d /= np.linalg.norm(d)
            up = np.array([-math.sin(a) * s, 0.0, math.cos(a)])
            b = root + np.array([0.012 * s * k, 0.010 * k, 0.030 - 0.016 * k])
            line = [b + d * L * t - up * 0.13 * L * t * t for t in (0, 0.3, 0.65, 1.0)]
            w = 0.040 - 0.0022 * k
            n = np.cross(d, up)
            o = mo.blade("feather", line, (0.35 * w, 0.85 * w, w, 0.92 * w, 0.62 * w, 0.0006), (0.010, 0.0095, 0.008, 0.006, 0.0008), tuple(n), M["ice"], 9)
            mo.note(o, "warmth", 0.02 + 0.95 * np.clip(np.linalg.norm(sdf.points(o) - b, axis=1) / L, 0, 1) ** 1.3)
            out.append((o, nm))
        out += [(o, nm) for o in br.growth(rng, M, root + (0.02 * s, 0.03, 0.0), (0.7 * s, 0.7, 0.35), 8, 0.150, 0.020, 1.1, 0.05)]
    return out


def armour(M):
    """What the other one has on its left, on both sides; plates about the hips; a gorget with a stone in it."""
    P = br.armour(M)
    keep = [(o, b) for o, b in P if b in ("shoulder.L", "shin.L", "forearm.R")]
    lone = [(o, b) for o, b in P if b in ("shin.R", "forearm.L")]     # (the ice that held the bare side together)
    P = mo.drop([q for q in P if q in keep or q[1] == "hips"], "never") + mo.mirrored([q for q in keep])
    for o, _ in lone:
        bc.bpy.data.objects.remove(o)
    # faulds: plates to either side, pointed below, a smaller one behind each
    def skirt(P_):
        return (np.hypot(P_[:, 0], (P_[:, 1] - 0.012) / 0.80) - (0.176 + 0.62 * np.clip(1.075 - P_[:, 2], 0, 1) ** 1.35)) * 0.72
    az = lambda P_: np.degrees(np.arctan2(P_[:, 0], -(P_[:, 1] - 0.012) / 0.80))        # noqa: E731
    for k, (mid, half, z0, L) in enumerate(((62, 30, 1.058, 0.300), (-62, 30, 1.058, 0.300), (118, 27, 1.054, 0.240), (-118, 27, 1.054, 0.240))):
        keep_ = lambda Q, mid=mid, half=half, z0=z0, L=L: np.maximum(np.maximum(np.abs(az(Q) - mid) - half, 0) * 0.01 + (np.abs(az(Q) - mid) > half) * 0.01 - 0.005, np.maximum(Q[:, 2] - z0, (z0 - L * (1 - 0.62 * (np.abs(az(Q) - mid) / half) ** 1.4)) - Q[:, 2]))      # noqa: E731,B023
        P += br.shell(f"fauld{k}", skirt, 0.0055, M["steel"], (-0.36, -0.30, 0.70), (0.36, 0.32, 1.08), keep_, 640, 0.0080, rim=M["silver"], bone="hips", edge=0.0050)
    rng = np.random.default_rng(6)
    P.append((br.mo_ring("brooch", (0, -0.158, 1.530), (0, -1, 0.15), [(-0.006, 0.020), (0.006, 0.022), (0.008, 0.032), (-0.004, 0.036)], M["silver"], 28), "chest"))
    P += [(o, "chest") for o in br.shards(rng, M, (0, -0.156, 1.530), [((0, -1, 0.15), 0.026, 0.019)], 0.25)]
    return P


def scythe(M):
    """Longer and heavier, a second blade turned the other way, silver wound up the shaft."""
    G, UP, E = np.array(br.GRIP), np.array(br.UP), np.array(br.EDGE)
    third = np.cross(UP, E)
    at = lambda a, b=0.0, c=0.0: G + UP * a + E * b + third * c                        # noqa: E731
    P = []
    add = lambda o: P.append((o, "scythe"))                                          # noqa: E731
    bend = lambda s: 0.020 * math.sin((s + 0.80) * 3.1) * (0.4 if s < 0 else 1) - 0.020 * math.sin(0.80 * 3.1) * (0.4 if s < 0 else 1)                        # noqa: E731
    line = [at(s, bend(s)) for s in np.linspace(-0.80, 0.88, 25)]
    add(fp.rope("shaft", line, [0.0145 + 0.0016 * math.sin(i * 1.9) for i in range(25)], M["wood"], sides=10))
    Q = np.array(ip.smooth([tuple(p) for p in line], 120))
    t = np.linspace(0, 1, 121)
    for lo, hi in ((0.03, 0.40), (0.56, 0.90)):              # a wire of silver
        i = np.where((t >= lo) & (t <= hi))[0]
        add(fp.rope("wire", [Q[a] + (E * math.cos(a * 0.62) + third * math.sin(a * 0.62)) * 0.0165 for a in i], 0.0030, M["silver"], sides=5))
    for a, w in ((-0.78, 0.034), (-0.12, 0.020), (0.13, 0.020), (0.60, 0.030)):
        i = int(round((a + 0.80) / 1.68 * 24))
        add(br.mo_ring("band", line[i], line[min(24, i + 1)] - line[max(0, i - 1)], [(-w / 2, 0.014), (-w / 2, 0.0200), (0, 0.0235), (w / 2, 0.0200), (w / 2, 0.014)], M["silver"], 22))
    rng = np.random.default_rng(31)
    for o in br.shards(rng, M, line[0], [(tuple(-UP), 0.15, 0.020), (tuple(-UP + E * 0.6), 0.075, 0.012), (tuple(-UP - E * 0.6), 0.07, 0.011)], 0.05):
        add(o)
    top = line[-1]
    f = blend(0.018, cone(top - UP * 0.110, top + UP * 0.040, 0.0220, 0.032), cone(top, top + E * 0.150 + UP * 0.020, 0.030, 0.0150), cone(top, top - E * 0.130 + UP * 0.020, 0.028, 0.0130))
    add(mo.piece("socket", br.boxed(f, top - 0.18, top + 0.18), M["steel"], 760, 0.0060, wear=0.006))
    add(mo.blade("tine", [top + UP * 0.02, top + UP * 0.10, top + UP * 0.26], (0.020, 0.024, 0.001), (0.012, 0.010, 0.001), tuple(third), M["silver"], 6))
    big = br.crescent(M, lambda a, b=0.0, c=0.0: at(a + 0.02, b + bend(0.88) * 0.8, c * 1.2), 1.22, 1.35)
    add(big)
    add(br.crescent(M, lambda a, b=0.0, c=0.0: at(0.88 + (a - 0.86) * 0.9, -b * 0.92 + bend(0.88), c), 0.62, 0.92))
    for o in br.growth(rng, M, top + UP * 0.02, tuple(UP), 9, 0.140, 0.019, 1.1, 0.05):
        add(o)
    bc.EXTRA_BONES["scythe"] = (br.GRIP, br.GRIP + br.UP * 0.10, "hand.R")
    return P


# ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
def spread(arm, keys):
    """keys: (frame, how far open, degrees; lift). 0 is the way the wings were built."""
    P = arm.pose.bones
    for f, a, *up in keys:
        for s, m in (("wingL", 1), ("wingR", -1)):
            key_rot(P[s], f, x=(up[0] if up else 0), y=-a * m * 0.9, z=-a * m * 0.35)


def winged(fn, *keys):
    def f(arm):
        fn(arm)
        spread(arm, keys)
    if hasattr(fn, "hit_frame"):
        f.hit_frame = fn.hit_frame
    return f


@bc.hit(19)
def hurl_keys(arm):
    """Sends the scythe out spinning (the game takes the bone from here), holds the hand open for it, and takes it back."""
    body, swing, level, take = br.body, br.swing, br.level, br.take
    body(arm, 1, *br.REST)
    swing(arm, 1, **br.READY)
    body(arm, 12, (-0.05, -0.12, 0.06), (0, -36, 0), (12, -16, 0), (8, -28, 0), (-14, 62, 0), (-36, 46, -10), (8, 38, -34))
    swing(arm, 12, (-0.290, -0.090, 1.260), *level(136, 0.26), pole=(-0.6, 0.3, -0.7))
    body(arm, 16, (0.0, -0.13, -0.03), (0, -2, 0), (16, 0, 0), (12, 0, 0), (-20, 4, 0), (-46, 54, -8), (6, 38, -30))
    swing(arm, 16, (-0.240, -0.300, 1.260), *level(222, 0.10))
    body(arm, 19, (0.03, -0.14, -0.10), (0, 20, 0), (18, 10, 0), (12, 18, 0), (-22, -28, 0), (-54, 60, -6), (12, 38, -34))
    swing(arm, 19, (-0.100, -0.400, 1.300), *level(268, 0.04))
    for f, k in ((24, 0.0), (40, 1.0), (54, 0.3)):           # one hand out for it
        body(arm, f, (0.02, -0.10, -0.05), (0, 14 - 4 * k, 0), (12, 6, 0), (8, 10, 0), (-18, -20 + 6 * k, 3 * k), (-42, 48, -6), (10, 34, -30))
        take(arm, "R", f, (-0.160 - 0.02 * k, -0.420, 1.330 + 0.03 * k), (-0.30, -0.20, 0.95), (-0.8, 0.3, -0.5), roll=-10)
        P = arm.pose.bones
        key_rot(P["upper_arm.L"], f, x=16 + 4 * k, z=-34 - 5 * k)
        key_rot(P["forearm.L"], f, x=-40)
        key_rot(P["hand.L"], f, x=-6)
    body(arm, 58, (0.0, -0.13, 0.05), (0, -10, 0), (4, -4, 0), (2, -8, 0), (-6, 14, 0), (-26, 44, -16), (4, 36, -34))
    swing(arm, 58, (-0.300, -0.240, 1.260), (-0.62, 0.10, 0.80), (-0.5, -0.85, 0), pole=(-0.8, 0.5, -0.3))
    body(arm, 70, *br.REST)
    swing(arm, 70, **br.READY)


def parts():
    M = mats()
    bc.COLLIDER.update(scale=1.35, torso=1.0)
    hood = br.hood(M)
    for o, _ in hood[1:]:
        bc.bpy.data.objects.remove(o)
    cloak = br.cloak(M)
    m = cloak[0][0].data.materials                           # (its faces look inward: black and the star go outside, the violet in)
    m[0], m[1] = M["lining"], M["cloth"]
    P = br.cage(M) + br.skull(M) + br.limbs(M) + armour(M) + hood[:1] + br.cowl(M) + cloak
    return M, P + crown(M) + wings(M) + scythe(M)


def recipe_reaper_elite():
    R = {"hips": (0.13, 0.10), "spine": (0.07, 0.08), "chest": (0.15, 0.12), "neck": 0.05, "shoulder": 0.05, "elbow": 0.035, "wrist": 0.03, "hip": 0.055, "knee": 0.050, "ankle": 0.045, "toe": 0.03}
    M, P = parts()
    w = lambda fn, *k: winged(fn, *k)                                                # noqa: E731
    return br.J, R, M, P, H, {
        "Idle": w(br.idle_keys, (1, 0), (37, 7, -3), (73, 0)), "Walk": w(br.walk_keys, (1, -6), (16, 0), (31, -6)), "Run": w(br.run_keys, (1, -26, 14), (10, -20, 14), (19, -26, 14)),
        "Jump": w(br.jump_keys, (1, 0), (9, -20), (16, 26), (26, 14), (40, 0)), "Wave": w(br.wave_keys, (1, 0), (12, 22), (28, 22), (40, 0)), "Hit": w(br.hit_keys, (1, 0), (4, -26), (10, 14), (20, 0)),
        "Reap": w(br.reap_keys, (1, 0), (10, 16), (16, -20), (24, -12), (38, 0)), "Combo2": w(br.whirl_keys, (1, 0), (6, -28), (12, 20), (22, 26), (38, 0)),
        "Combo3": w(br.fall_keys, (1, 0), (7, -30), (14, 34), (18, 24), (21, -24), (42, 0)), "Hurl": w(hurl_keys, (1, 0), (12, 14), (19, -18), (30, 26), (50, 22), (58, -10), (70, 0))}
