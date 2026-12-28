"""霜骨鐮衛 Frost Reaper, the monster of the frozen old city (build_monsters.py --char reaper).

One of the city's guards who never went off duty: bones and what the frost has left of cloak and armour, a splinter of living ice where the
heart was, and a scythe whose blade grew instead of being forged.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints
from build_golem import mo_ring
from sdf import ball, blend, carve, cone, egg, tube

H = 2.05
V = Vector
HEAD = np.array([0.0, -0.045, 1.735])


LOOK = dict(bone="#CFC4A8", cloth="#5A6C90", lining="#2A344E", rag="#76819A", faded="#37456A", steel="#5C6A80", wood="#33333F", rime="#D9E6F2",
            ice=("#1F6FA8", "#58B7E6", "#A9E4FA", "#F2FCFF"), lit="#37B4F0", deep=0.34, eye=("#9BEBFF", "#1E9CFF"))


def mats(**look):
    q = {**LOOK, **look}
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.08, "noise_scale": 6, **k})                # noqa: E731
    M = dict(
        bone=m("bone", q["bone"], 0.62, bump="stone", bump_strength=0.30), cloth=m("cloth", q["cloth"], 0.95, bump="wool", bump_strength=0.7),
        lining=m("lining", q["lining"], 0.95, bump="wool", bump_strength=0.5), rag=m("rag", q["rag"], 0.95, bump="wool", bump_strength=0.7),
        steel=m("steel", q["steel"], 0.36, metal=0.9, bump="metal", bump_strength=0.30), silver=m("silver", "#B9C4D2", 0.28, metal=0.95, bump="metal", bump_strength=0.12),
        leather=m("leather", "#3A2F30", 0.75, bump="leather", bump_strength=0.5), wood=m("wood", q["wood"], 0.65, bump="wood", bump_strength=0.6),
        ice=m("ice", q["ice"][1], 0.10, noise=0.05), eye=m("eye", q["eye"][0], 0.3, noise=0.0, emit_strength=1.8), dark=m("dark", "#0B0E18", 0.95))
    snow = (q["rime"], "#F6FBFF")
    p = mo.Paint(M["bone"])
    p.lay(p.mul(p.step(p.noise(7, 5), 0.46, 0.70), 0.45), "#8E8874")
    p.lay(p.mul(p.step(p.attr("pit"), 0.12, 0.8), 0.60), "#565A6C")
    p.lay(p.mul(p.step(p.attr("edge"), 0.30, 0.9), 0.55), "#F2EBD6")
    d = p.cracks(16, 0.06)
    p.lay(p.mul(p.mul(p.step(d, 0.030, 0.006), p.step(p.noise(5, 3), 0.48, 0.60)), 0.75), "#4A463F")
    p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(14, 5, 0.7), 1.4)), 1.42, 1.70), 0.75), snow[0], 0.85)
    for k in ("steel", "silver"):
        p = mo.Paint(M[k])
        p.lay(p.mul(p.step(p.noise(9, 5), 0.50, 0.70), 0.55), "#2E3646", 0.55)
        p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(30, 3), 0.5)), 0.55, 0.85), 0.8), "#D5DEE9")
        p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(11, 6, 0.7), 1.6)), 1.50, 1.85), 0.85), snow[0], 0.9)
    for k in ("cloth", "rag", "lining"):                      # faded in streaks, rimed toward the hem ("warmth": how near it is)
        p = mo.Paint(M[k])
        p.lay(p.mul(p.step(p.noise(5, 5, at=p.stretch((1, 1, 0.35))), 0.44, 0.70), 0.60), q["faded"])
        p.lay(p.mul(p.step(p.add(p.attr("warmth"), p.mul(p.noise(17, 6, 0.7), 0.75)), 0.94, 1.32), 0.85), snow[0])
    p = mo.Paint(M["ice"])                                    # deep at the root, white where it is thin; light caught inside
    t = p.attr("warmth")
    p.ch["color"] = p.ramp(p.add(t, p.mul(p.math("SUBTRACT", p.noise(9, 4), 0.5), 0.28)), *zip((0.0, 0.40, 0.72, 1.0), q["ice"]))
    p.lay(p.mul(p.step(p.cracks(9, 0.10), 0.030, 0.006), 0.35), "#E8FAFF")
    p.glow(p.mul(p.add(0.10, p.mul(p.inv(t), q["deep"])), p.step(p.noise(8, 4), 0.30, 0.65)), q["lit"], dark=False)
    p = mo.Paint(M["eye"])
    p.glow(1.0, q["eye"][1])
    return M


def rig():
    return mirror_joints({
        "hips": (0, 0.01, 1.02), "spine": (0, 0.02, 1.13), "chest": (0, 0.02, 1.32),
        "neck": (0, 0.015, 1.555), "head": (0, -0.005, 1.640), "head_top": (0, -0.02, 1.90),
        "shoulder.L": (0.188, 0.025, 1.500), "elbow.L": (0.285, 0.040, 1.205),
        "wrist.L": (0.345, -0.035, 0.940), "hand_end.L": (0.362, -0.060, 0.820),
        "hip.L": (0.100, 0.010, 0.970), "knee.L": (0.118, -0.025, 0.545),
        "ankle.L": (0.128, 0.030, 0.105), "toe.L": (0.140, -0.150, 0.030),
    })


J = rig()
WRIST = V(J["wrist.R"])
AIM = (V(J["wrist.R"]) - V(J["elbow.R"])).normalized()
UP = (V((0.10, -1.0, 0.32)) - AIM * V((0.10, -1.0, 0.32)).dot(AIM)).normalized()      # the way the shaft runs through the right fist at rest
GRIP = WRIST + AIM * 0.078
EDGE = (AIM - UP * AIM.dot(UP)).normalized()                                           # and the way the blade points: away from the wrist
HAND = {"R": (WRIST, GRIP, UP)}
HAND["L"] = tuple(V((-p.x, p.y, p.z)) for p in HAND["R"])


# ---- bones -----------------------------------------------------------------------------------------------------------------------------------
def boxed(f, lo, hi):
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    f.centre, f.reach = (lo + hi) / 2, (hi - lo) / 2
    return f


def long(a, b, r, ka=1.9, kb=1.8, side=(1, 0, 0), twin=True):
    """A long bone: a waisted shaft, a knuckle (or two side by side) at each end."""
    a, b, s = (np.array(p, dtype=float) for p in (a, b, side))
    m = (a + b) / 2
    ends = []
    for p, k in ((a, ka), (b, kb)):
        for q in ((-1, 1) if twin else (0,)):
            ends.append(ball(p + s * r * 0.75 * k * q * 0.7, r * k * (0.72 if twin else 1.0)))
    f = blend(r * 1.6, cone(a, m, r * 1.25, r * 0.92), cone(m, b, r * 0.92, r * 1.20), *ends)
    e = r * max(ka, kb) * 1.6 + 0.01
    return boxed(f, np.minimum(a, b) - e, np.maximum(a, b) + e)


def skull(M):
    c = HEAD
    s = lambda x, y, z: tuple(c + np.array((x, y, z)))                                # noqa: E731
    two = lambda fn: [fn(-1), fn(1)]                                                  # noqa: E731
    f = blend(0.022, egg(s(0, 0.030, 0.038), (0.080, 0.102, 0.084)), egg(s(0, -0.036, -0.030), (0.054, 0.056, 0.056)), egg(s(0, -0.064, -0.070), (0.034, 0.034, 0.026)))
    f = blend(0.018, f, *two(lambda q: tube([(*s(0.008 * q, -0.082, 0.010), 0.012), (*s(0.034 * q, -0.084, 0.018), 0.014), (*s(0.062 * q, -0.058, 0.010), 0.012), (*s(0.073 * q, -0.034, -0.012), 0.009)])),
              *two(lambda q: tube([(*s(0.030 * q, -0.082, -0.044), 0.011), (*s(0.056 * q, -0.062, -0.040), 0.013), (*s(0.073 * q, -0.022, -0.030), 0.009), (*s(0.076 * q, 0.012, -0.024), 0.008)])),
              tube([(*s(0, -0.084, 0.006), 0.009), (*s(0, -0.092, -0.012), 0.007)]))
    f = carve(f, blend(0.004, *two(lambda q: egg(s(0.0325 * q, -0.092, -0.014), (0.0265, 0.040, 0.0195), (0, 0.34 * q, 0.12 * q)))), 0.008)
    f = carve(f, blend(0.003, *two(lambda q: tube([(*s(0.0095 * q, -0.096, -0.050), 0.0100), (*s(0.003 * q, -0.100, -0.022), 0.0060)]))), 0.004)
    f = carve(f, blend(0.01, *two(lambda q: egg(s(0.096 * q, -0.030, -0.002), (0.024, 0.036, 0.036)))), 0.020)
    f = carve(f, blend(0.01, *two(lambda q: egg(s(0.066 * q, -0.046, -0.074), (0.024, 0.040, 0.024)))), 0.014)
    f = carve(f, egg(s(0, 0.02, -0.085), (0.040, 0.050, 0.040)), 0.012)
    out = [(mo.piece("skull", boxed(f, s(-0.095, -0.125, -0.115), s(0.095, 0.145, 0.135)), M["bone"], 2600, 0.0042, wear=0.006), "head")]
    jaw = blend(0.012, *two(lambda q: tube([(*s(0.066 * q, 0.004, -0.036), 0.010), (*s(0.060 * q, 0.000, -0.088), 0.014), (*s(0.040 * q, -0.050, -0.118), 0.013), (*s(0.0 * q, -0.082, -0.126), 0.0145)])))
    out.append((mo.piece("jaw", boxed(jaw, s(-0.09, -0.11, -0.15), s(0.09, 0.03, -0.015)), M["bone"], 700, 0.0042, wear=0.006), "head"))
    for row, z, tilt, n, y0, w in (("upper", -0.092, 0, 10, -0.074, 0.0300), ("lower", -0.106, 0, 10, -0.066, 0.0310)):
        for i in range(n):                                    # teeth, some of them gone
            if (row, i) in (("upper", 7), ("lower", 2), ("lower", 6)):
                continue
            a = math.radians(-78 + 156 * i / (n - 1))
            p = c + np.array([w * math.sin(a), y0 + 0.028 - 0.030 * math.cos(a), z])
            t = bc.rounded_box("tooth", tuple(p), (0.0062, 0.0055, 0.0135), M["bone"], bevel=0.0018, segs=1, rot=(0, 0, a))
            out.append((t, "head"))
    for q in (-1, 1):
        out.append((bc.ellipsoid("eye", s(0.0325 * q, -0.062, -0.014), (0.0082, 0.0070, 0.0082), M["eye"], 12, 8), "head"))
        out.append((bc.ellipsoid("socket", s(0.0325 * q, -0.052, -0.014), (0.026, 0.012, 0.022), M["dark"], 12, 8), "head"))
    return out


def cage(M):
    """Spine, ribs, breastbone, collar bones, pelvis; the splinter of ice behind the ribs."""
    out = []
    back = lambda z: 0.020 + 0.070 * math.sin((z - 1.02) / 0.52 * math.pi * 0.9)         # noqa: E731
    zs = np.linspace(1.045, 1.600, 14)
    v = []
    for z in zs:
        y = back(z)
        v.append(blend(0.010, egg((0, y, z), (0.026, 0.022, 0.0155)), cone((0, y + 0.018, z - 0.002), (0, y + 0.050, z - 0.014), 0.009, 0.005),
                       cone((-0.030, y + 0.010, z), (0.030, y + 0.010, z), 0.006, 0.006)))
    cord = tube([(0, back(z), z, 0.0135) for z in zs])
    f = boxed(lambda P: sdf.smin(np.min([g(P) for g in v], axis=0), cord(P), 0.006), (-0.045, -0.01, 1.02), (0.045, 0.155, 1.63))
    o = mo.piece("spine", f, M["bone"], 2200, 0.0062, wear=0.007)
    z = sdf.points(o)[:, 2]
    a, b, c = sdf.step(z, 1.09, 1.17), sdf.step(z, 1.28, 1.36), sdf.step(z, 1.53, 1.58)
    sdf.skin(o, {"hips": 1 - a, "spine": a * (1 - b), "chest": b * (1 - c), "neck": c})
    out.append((o, "skinned"))
    for i in range(7):
        z0 = 1.505 - 0.036 * i
        w, d = (0.098, 0.126, 0.142, 0.150, 0.150, 0.142, 0.126)[i], (0.075, 0.092, 0.104, 0.110, 0.108, 0.098, 0.080)[i]
        end = (0.022, 0.024, 0.026, 0.030, 0.042, 0.066, 0.094)[i]
        for q in (-1, 1):
            P = []
            for t in np.linspace(0, 1, 15):
                a = math.pi / 2 - t * math.radians(172 - (26 if i == 5 else 48 if i == 6 else 0))
                x, y = w * math.cos(a), 0.015 + d * math.sin(a) * (1.0 if a > 0 else 1.12)
                if t == 0:
                    x = 0.014
                if a < -1.0 and i < 5:
                    x = max(x, end)
                P.append((q * x, y, z0 - 0.075 * t ** 1.3 + 0.012 * math.sin(math.pi * t) + (0.020 * max(0, t - 0.8) / 0.2 if i > 2 else 0)))
            r = [0.0108 + 0.0026 * math.sin(math.pi * t) for t in np.linspace(0, 1, 15)]
            out.append((fp.rope("rib", P, r, M["bone"], sides=7), "chest"))
    st = blend(0.008, egg((0, -0.108, 1.470), (0.028, 0.012, 0.026)), egg((0, -0.115, 1.405), (0.019, 0.009, 0.058)), egg((0, -0.110, 1.335), (0.011, 0.007, 0.024)))
    out.append((mo.piece("sternum", boxed(st, (-0.035, -0.135, 1.30), (0.035, -0.09, 1.50)), M["bone"], 420, 0.005, wear=0.006), "chest"))
    for q in (-1, 1):
        k = tube([(0.018 * q, -0.106, 1.488, 0.011), (0.080 * q, -0.082, 1.508, 0.0085), (0.140 * q, -0.020, 1.520, 0.0085), (0.185 * q, 0.022, 1.518, 0.012)])
        out.append((mo.piece("clavicle", boxed(k, np.minimum((0.0, -0.13, 1.46), (0.21 * q, 0.05, 1.55)), np.maximum((0.0, -0.13, 1.46), (0.21 * q, 0.05, 1.55))), M["bone"], 320, 0.0055, wear=0.006), "chest"))
    two = lambda fn: [fn(-1), fn(1)]                                                  # noqa: E731
    pel = blend(0.022, egg((0, 0.045, 1.010), (0.040, 0.026, 0.060)), *two(lambda q: egg((0.080 * q, 0.020, 1.035), (0.026, 0.066, 0.070), (0, 0.55 * q, -0.55 * q))),
                *two(lambda q: ball((0.094 * q, 0.004, 0.965), 0.036)), *two(lambda q: tube([(0.086 * q, -0.012, 0.955, 0.017), (0.040 * q, -0.046, 0.935, 0.015), (0, -0.052, 0.938, 0.015)])),
                *two(lambda q: tube([(0.088 * q, 0.020, 0.945, 0.016), (0.058 * q, 0.020, 0.895, 0.016), (0.026 * q, -0.030, 0.915, 0.013)])))
    out.append((mo.piece("pelvis", boxed(pel, (-0.150, -0.085, 0.865), (0.150, 0.105, 1.125)), M["bone"], 1500, 0.0070, wear=0.008), "hips"))
    rng = np.random.default_rng(4)                            # the heart
    c = np.array([0.0, -0.025, 1.405])
    out += [(o, "chest") for o in shards(rng, M, c, [((0.05, -0.10, 1.0), 0.105, 0.030), ((-0.1, 0.05, -1.0), 0.090, 0.028), ((0.9, -0.3, 0.35), 0.070, 0.018), ((-0.9, -0.35, 0.3), 0.075, 0.019),
                                                     ((0.6, 0.3, -0.7), 0.062, 0.016), ((-0.6, -0.4, -0.7), 0.060, 0.016), ((0.2, -0.9, 0.1), 0.050, 0.016)], cold=0.0)]
    core = lambda P: np.linalg.norm(P - c, axis=1) - 0.034 + 0.010 * mo.fbm(P * 40, 2, 3)      # noqa: E731
    out.append((mo.piece("heart", boxed(core, c - 0.05, c + 0.05), M["eye"], 260, 0.007), "chest"))
    return out


def shards(rng, M, c, list_, cold=0.0):
    return [mo.crystal(rng, np.array(c, dtype=float), d, L, r, M["ice"], cold) for d, L, r in list_]


def growth(rng, M, c, way, n, L, r, spread=0.75, cold=0.0):
    return mo.growth(rng, M["ice"], c, way, n, L, r, spread, cold)


def fingers(wrist, centre, axis, sx, r, k=1.0):
    """The bones of a hand closed round a shaft (the pose of ink_parts.fist): the field of the fingers, the field of the palm."""
    w, c, a = V(wrist), V(centre), V(axis).normalized()
    u = (w - c) - a * (w - c).dot(a)
    u.normalize()
    v = a.cross(u) * (-sx)

    def at(deg, rad, along):
        g = math.radians(deg)
        return c + (u * math.cos(g) + v * math.sin(g)) * rad + a * along
    chains, palm = [], []
    for i in range(4):
        o = (1.5 - i) * 0.0185 * k
        q = (0.96, 1.04, 1.0, 0.84)[i]
        p = [at(24, r + 0.022 * k, o * 1.05), at(24 + 50 * q, r + 0.018 * k, o), at(24 + 112 * q, r + 0.013 * k, o), at(24 + 170 * q, r + 0.010 * k, o * 0.96), at(24 + 212 * q, r + 0.011 * k, o * 0.94)]
        chains.append(p)
        palm.append([w.lerp(at(0, r + 0.02 * k, o), 0.16), p[0]])
    chains.append([w.lerp(at(-40, r + 0.022 * k, 0.026 * k), 0.40), at(-58, r + 0.020 * k, 0.034 * k), at(-108, r + 0.013 * k, 0.038 * k), at(-152, r + 0.012 * k, 0.034 * k)])
    f = []
    for p in palm + chains:
        for a0, b0 in zip(p, p[1:]):
            f.append(blend(0.006, cone(a0, b0, 0.0068 * k, 0.0062 * k), ball(a0, 0.0092 * k), ball(b0, 0.0086 * k)))
    wristy = blend(0.008, *[ball(w + V(d) * 0.012, 0.0125) for d in ((1, 0, 0.3), (-1, 0, 0.2), (0, 1, -0.4), (0, -1, 0))])
    g = lambda P: np.minimum(np.min([h(P) for h in f], axis=0), wristy(P))                 # noqa: E731
    lo, hi = np.minimum(np.array(w), np.array(c)) - 0.065 * k, np.maximum(np.array(w), np.array(c)) + 0.065 * k
    return boxed(g, lo, hi)


def limbs(M):
    j = {k: np.array(v, dtype=float) for k, v in J.items()}
    P = []
    add = lambda n, f, t, b, step=0.0062: P.append((mo.piece(n, f, M["bone"], t, step, wear=0.007), b))                                                                      # noqa: E731
    add("humerus", long(j["shoulder.L"], j["elbow.L"] + (0, 0, 0.012), 0.0185, 1.9, 1.6), 620, "upper_arm.L")
    e, w = j["elbow.L"], j["wrist.L"]
    add("ulna", long(e + (0.004, 0.014, 0.010), w + (-0.012, 0.008, 0.012), 0.0118, 1.8, 1.3, twin=False), 380, "forearm.L", 0.0055)
    add("radius", long(e + (0.012, -0.012, -0.006), w + (0.012, -0.006, 0.010), 0.0125, 1.5, 1.7, twin=False), 380, "forearm.L", 0.0055)
    add("femur", long(j["hip.L"] + (0.012, 0, -0.005), j["knee.L"] + (0, 0.004, 0.020), 0.0235, 1.65, 1.65), 760, "thigh.L")
    k, a = j["knee.L"], j["ankle.L"]
    add("tibia", long(k + (-0.004, 0.002, -0.018), a + (-0.006, 0, 0.022), 0.0205, 1.7, 1.45), 620, "shin.L")
    add("fibula", long(k + (0.026, 0.016, -0.040), a + (0.022, 0.006, 0.020), 0.0092, 1.6, 1.8, twin=False), 260, "shin.L", 0.0055)
    add("patella", boxed(egg(k + (0, -0.040, 0.004), (0.029, 0.017, 0.032)), k + (-0.03, -0.06, -0.03), k + (0.03, -0.02, 0.04)), 160, "shin.L", 0.006)
    foot = [blend(0.014, ball(a + (0, 0.004, -0.004), 0.026), egg(a + (0.002, 0.034, -0.058), (0.024, 0.036, 0.030)), egg(a + (0.002, -0.028, -0.034), (0.030, 0.034, 0.022)))]
    for i in range(5):
        x = (-0.030, -0.014, 0.002, 0.017, 0.031)[i]
        L = (0.150, 0.168, 0.160, 0.146, 0.126)[i]
        p = [a + (x * 0.6, -0.045, -0.046), a + (x * 1.15, -0.045 - (L - 0.045) * 0.52, -0.074), a + (x * 1.3, -0.045 - (L - 0.045) * 0.82, -0.084), a + (x * 1.32, -L - 0.022, -0.094)]
        for q0, q1 in zip(p, p[1:]):
            foot.append(blend(0.006, cone(q0, q1, 0.0080, 0.0072), ball(q1, 0.0104)))
    f = lambda Q: np.minimum(foot[0](Q), np.min([g(Q) for g in foot[1:]], axis=0))        # noqa: E731
    add("foot", boxed(f, a + (-0.06, -0.21, -0.105), a + (0.065, 0.08, 0.03)), 1000, "foot.L", 0.0055)
    P += mo.mirrored(P)
    add("hand.R", fingers(*HAND["R"], -1, 0.0150), 1700, "hand.R", 0.0036)
    add("hand.L", fingers(*HAND["L"], 1, 0.0150), 1700, "hand.L", 0.0036)
    return P


# ---- what is left of the armour --------------------------------------------------------------------------------------------------------------
def shell(name, f, t, mat, lo, hi, keep, tris, step=0.0065, rim=None, bone=None, edge=0.0055):
    """A plate: the skin of f where keep(P) < 0, t thick, its edge rolled over a wire of `rim`."""
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    o = sdf.mesh(name, f, lo, hi, step, mat, keep=lambda P: keep(P) < 0, tris=tris)
    n = len(o.data.vertices)
    out = []
    if rim:
        import bmesh as bmx
        bm = bmx.new()
        bm.from_mesh(o.data)
        left = {e for e in bm.edges if e.is_boundary}
        while left:
            e = left.pop()
            path, v = [e.verts[0], e.verts[1]], e.verts[1]
            while True:
                nxt = next((q for q in v.link_edges if q in left), None)
                if nxt is None:
                    break
                left.discard(nxt)
                v = nxt.other_vert(v)
                path.append(v)
            if len(path) > 12:
                Q = np.array([q.co[:] for q in path])
                for _ in range(6):                           # (the cut runs in small steps)
                    Q[:-1] = 0.5 * Q[:-1] + 0.25 * (np.roll(Q[:-1], 1, 0) + np.roll(Q[:-1], -1, 0))
                    Q[-1] = Q[0]
                Q = Q[::max(1, len(Q) // 44)] + sdf.normals(f, Q[::max(1, len(Q) // 44)]) * t * 0.5
                out.append(fp.rope(name + "_rim", Q, edge, rim, closed=True, sides=6))
        bm.free()
    m = bc.solidify(o, t)
    m.offset = 1
    bc.apply_modifiers(o)
    ap.unline(o, n)
    bc.shade(o, True, 50)
    return [(q, bone) for q in [o, *out]]


def armour(M):
    P = []
    # left shoulder: three lames of an old pauldron, ice grown out of them
    s = np.array(J["shoulder.L"], dtype=float)
    out = np.array([0.80, 0.0, 0.60])
    out /= np.linalg.norm(out)
    for i, (d, r, lo) in enumerate(((0.086, (0.112, 0.106, 0.092), 0.0), (0.044, (0.122, 0.116, 0.098), 0.0), (0.000, (0.128, 0.124, 0.104), -0.14))):
        c = s + np.array([0.012, -0.002, 0.012]) + np.array([0.62, 0, -0.78]) * d
        f = egg(c, r)
        up = lambda Q, c=c, lo=lo: -((Q - c) @ out) + 0.030 + 0.10 * lo + 0.012 * np.abs(np.sin((Q[:, 1] - c[1]) * 16))   # noqa: E731
        P += shell(f"pauldron{i}", f, 0.006, M["steel"], c - 0.14, c + 0.14, up, 760, rim=M["silver"], bone="shoulder.L")
    rng = np.random.default_rng(21)
    top = s + np.array([0.040, 0.000, 0.098])
    P += [(o, "shoulder.L") for o in growth(rng, M, top, (0.42, 0.16, 1.0), 9, 0.270, 0.026, 0.95, 0.05)]
    P += [(o, "shoulder.L") for o in growth(rng, M, s + np.array([0.100, 0.02, 0.045]), (1.0, 0.1, 0.35), 5, 0.130, 0.017, 0.9, 0.1)]
    # right forearm: a vambrace; shins: greaves over the bare bone
    e, w = np.array(J["elbow.R"], dtype=float), np.array(J["wrist.R"], dtype=float)
    d = (w - e) / np.linalg.norm(w - e)
    L = np.linalg.norm(w - e)
    f = cone(e + d * 0.05, w - d * 0.015, 0.047, 0.033)
    cut = lambda Q: np.maximum(0.055 - (Q - e) @ d, (Q - e) @ d - (L - 0.022))          # noqa: E731
    P += shell("vambrace", f, 0.0050, M["steel"], np.minimum(e, w) - 0.07, np.maximum(e, w) + 0.07, cut, 900, 0.0062, bone="forearm.R")
    for t, r in ((0.062, 0.0500), (L - 0.030, 0.0385)):
        P.append((mo_ring("cuff", e + d * t, d, [(-0.007, r), (-0.004, r + 0.0045), (0.004, r + 0.0045), (0.007, r)], M["silver"], 28), "forearm.R"))
    k, a = np.array(J["knee.L"], dtype=float), np.array(J["ankle.L"], dtype=float)
    f = tube([(*(k + (0.004, 0, -0.03)), 0.050), (*(k * 0.6 + a * 0.4 + (0.006, 0.008, 0)), 0.056), (*(a + (0.004, 0, 0.055)), 0.040)])
    front = lambda Q: np.maximum(np.maximum(Q[:, 1] - 0.012 - 0.02 * np.cos((Q[:, 2] - 0.3) * 9), (a[2] + 0.075) - Q[:, 2]), Q[:, 2] - (k[2] - 0.045 + 0.030 * np.exp(-((Q[:, 0] - k[0]) / 0.03) ** 2)))          # noqa: E731
    P += shell("greave", f, 0.0055, M["steel"], (0.03, -0.12, 0.12), (0.23, 0.10, 0.60), front, 900, rim=M["silver"], bone="shin.L")
    cop = egg(k + (0.002, -0.022, 0.012), (0.050, 0.044, 0.052))
    P += shell("knee_cop", cop, 0.0055, M["steel"], k + (-0.08, -0.10, -0.07), k + (0.085, 0.04, 0.09), lambda Q: Q[:, 1] - (k[1] - 0.022), 420, rim=M["silver"], bone="shin.L", edge=0.0048)
    # the right leg's plate has gone, ice holds the bone together
    P += [(o, "shin.R") for o in growth(rng, M, np.array(J["knee.R"]) + (0.0, -0.035, -0.02), (-0.35, -1.0, 0.35), 6, 0.105, 0.017, 1.1, 0.1)]
    P += [(o, "forearm.L") for o in growth(rng, M, np.array(J["elbow.L"]) + (0.02, 0.025, -0.02), (0.55, 0.8, 0.15), 6, 0.135, 0.017, 0.9, 0.1)]
    # belt
    ring = [(0.150 * math.cos(a), 0.012 + 0.112 * math.sin(a), 1.060 + 0.012 * math.sin(a + 0.6)) for a in np.linspace(0, 2 * math.pi, 48, endpoint=False)]
    line = lambda Q: sdf.V((1, 1, 1))[0] * (np.hypot(Q[:, 0] / 0.150, (Q[:, 1] - 0.012) / 0.112) - 1) * 0.125             # noqa: E731
    P.append((ip.band("belt", line, np.array(ring), 0.046, M["leather"], lift=0.002, thick=0.006, closed=True), "hips"))
    P.append((mo_ring("buckle", (0, -0.112, 1.052), (0, -1, 0), [(-0.004, 0.018), (0.005, 0.020), (0.006, 0.030), (-0.004, 0.033)], M["silver"], 28), "hips"))
    P += [(o, "hips") for o in shards(rng, M, (0, -0.110, 1.052), [((0, -1, 0.05), 0.020, 0.015)], 0.3)]
    return P


# ---- the cloak ------------------------------------------------------------------------------------------------------------------------------
def hood_field():
    c = HEAD
    s = lambda x, y, z: tuple(c + np.array((x, y, z)))                                # noqa: E731
    f = blend(0.05, egg(s(0, 0.018, 0.022), (0.134, 0.162, 0.150)), cone(s(0, -0.050, 0.075), s(0, -0.112, 0.070), 0.092, 0.060), cone(s(0, 0.075, 0.085), s(0, 0.215, 0.030), 0.095, 0.050), cone(s(0, 0.205, 0.035), s(0, 0.275, -0.075), 0.050, 0.014),
              cone(s(0, 0.045, -0.05), (0, 0.040, 1.580), 0.108, 0.120), cone((0.0, 0.030, 1.575), (0.0, 0.015, 1.505), 0.120, 0.165))

    def g(P):
        q = P - c
        a = np.arctan2(q[:, 0], q[:, 1] - 0.02)
        return f(P) - 0.0100 * (np.abs(np.sin(a * 3.5 + 0.4 * np.sin(3 * a))) ** 0.8 - 0.45) * sdf.step(-q[:, 2], -0.09, 0.10) - 0.005 * mo.fbm(P * 11, 3, 6)
    return g


def cowl(M):
    """A cloth wound twice about the neck: what the hood runs into, and what hides that nothing holds the head on."""
    out = []
    for k, (z, r, y, tilt, fat) in enumerate(((1.545, 0.124, 0.006, 0.36, 0.036), (1.575, 0.100, 0.010, 0.30, 0.031))):
        ring = []
        for a in np.linspace(0, 2 * math.pi, 40, endpoint=False):
            ring.append((r * math.cos(a) * 1.08, y + r * math.sin(a) * 0.95, z + tilt * 0.10 * math.sin(a) + 0.006 * math.sin(3 * a + k)))
        path = np.array(ring)

        def f(P, path=path, fat=fat, k=k):
            d = np.full(len(P), 9.0)
            along = np.zeros(len(P))
            for i in range(len(path)):
                a0, b0 = path[i], path[(i + 1) % len(path)]
                ab = b0 - a0
                t = np.clip((P - a0) @ ab / (ab @ ab), 0, 1)
                e = np.linalg.norm((P - (a0 + t[:, None] * ab)) * (1, 1, 0.80), axis=1)
                q = e < d
                d, along = np.where(q, e, d), np.where(q, i + t, along)
            g = np.arctan2(P[:, 2] - z, np.hypot(P[:, 0], P[:, 1] - 0.006) - 0.11)
            return d - fat - 0.006 * np.sin(g * 5 + along * 0.33 + k) - 0.004 * np.sin(along * 0.95 + g * 2)
        o = mo.piece(f"cowl{k}", boxed(f, (-0.20, -0.18, 1.47), (0.20, 0.18, 1.66)), M["rag" if k == 0 else "cloth"], 1500, 0.0075, heat=0.35, wear=0.008)
        out.append((o, "chest"))
    return out


def hood(M):
    f, c = hood_field(), HEAD
    az = lambda P: np.degrees(np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - c[1] - 0.01)))      # noqa: E731

    def keep(P):
        z = P[:, 2] - c[2]
        w = 47 * np.sqrt(np.clip(1 - ((z + 0.030) / 0.118) ** 2, 0, 1)) ** 0.8
        w = np.where(z < -0.030, np.interp(z, [-0.20, -0.13, -0.030], [14, 38, 47]), w)
        hem = 1.515 + 0.020 * np.sin(P[:, 0] * 43) + 0.012 * np.sin(P[:, 1] * 61 + 1)
        return (az(P) > w) & (P[:, 2] > hem)
    o = sdf.mesh("hood", f, (-0.22, -0.26, 1.46), (0.22, 0.34, 1.97), 0.0070, M["cloth"], keep=keep, tris=2600)
    P = sdf.points(o)
    o.data.materials.append(M["lining"])
    m = bc.solidify(o, 0.006)
    m.offset, m.material_offset, m.material_offset_rim = -1, 1, 0
    bc.apply_modifiers(o)
    ap.unline(o, len(P))
    bc.shade(o, True, 55)
    z = sdf.points(o)[:, 2]
    mo.note(o, "warmth", 0.30 + 0.45 * sdf.step(z, 1.86, 1.93) + 0.4 * sdf.step(-z, -1.56, -1.52))
    k = sdf.step(sdf.points(o)[:, 2], 1.545, 1.640)
    sdf.skin(o, {"head": k, "chest": 1 - k})
    out = [(o, "skinned")]
    # a circlet of silver, its points grown on in ice
    zb = c[2] + 0.098
    band = [sdf.cast(f, [np.array([math.sin(a), -math.cos(a), 0]) * 0.3 + (0, c[1] + 0.02, zb + 0.020 * (1 - math.cos(a)) / 2)], (-math.sin(a), math.cos(a), 0), reach=0.3)[0][0] for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    out.append((ip.band("circlet", f, np.array(band), 0.018, M["silver"], lift=0.002, thick=0.005, closed=True), "head"))
    rng = np.random.default_rng(8)
    for k, a in enumerate(np.radians((-78, -48, -20, 0, 20, 48, 78))):
        p = sdf.cast(f, [np.array([math.sin(a), -math.cos(a), 0]) * 0.3 + (0, c[1] + 0.02, zb)], (-math.sin(a), math.cos(a), 0), reach=0.3)[0][0]
        L = (0.070, 0.105, 0.120, 0.165, 0.110, 0.115, 0.075)[k]
        out.append((mo.crystal(rng, p + (0, 0, -0.004), (0.30 * math.sin(a), -0.24 * math.cos(a), 1.0), L, 0.0125 + 0.004 * (k == 3), M["ice"], 0.05), "head"))
    return out


def cloak(M):
    out = []
    a0, a1 = math.radians(-14), math.radians(194)             # from the right side round the back to the left

    def at(u, t):
        a = a0 + (a1 - a0) * u
        z = 1.545 - 1.300 * t
        r = 0.165 + 0.075 * min(1, t * 5) + 0.185 * t
        fold = 0.020 * math.sin(a * 11 + 0.6) * (0.25 + t) + 0.012 * math.sin(a * 5 + 2.0) * t
        return ((r + fold) * math.cos(a) * (1.02 - 0.0 * t), 0.040 + (r + fold) * math.sin(a) * 0.80 + 0.050 * t, z - 0.030 * math.cos(2 * a) * (1 - t))
    o = mo.ragged("cloak", at, 66, 24, M["cloth"], M["lining"], 9, depth=0.42, seed=11)
    # its normal must look outward
    big = max(o.data.polygons, key=lambda q: q.center.y)
    if big.normal.y < 0:
        o.data.flip_normals()
    names = []
    for k, u in enumerate(np.linspace(0.04, 0.96, 7)):
        names.append(f"cloak{k}")
        bc.spring(names[-1], [at(u, t) for t in (0.05, 0.27, 0.50, 0.73, 0.96)], "chest")
    out.append((o, "spring:" + ",".join(names)))
    # rags round the hips
    def skirt(u, t):
        a = 2 * math.pi * u
        r = 0.150 + 0.095 * t + 0.012 * math.sin(a * 9) * (0.3 + t)
        return (r * math.cos(a), 0.012 + r * math.sin(a) * 0.80, 1.050 - 0.52 * t)
    o = mo.ragged("rags", skirt, 72, 14, M["rag"], M["lining"], 11, depth=0.55, seed=5, closed=True)
    names = []
    for k in range(8):
        names.append(f"rag{k}")
        bc.spring(names[-1], [skirt(k / 8, t) for t in (0.06, 0.36, 0.66, 0.95)], "hips")
    out.append((o, "spring:" + ",".join(names)))
    return out


# ---- the scythe -----------------------------------------------------------------------------------------------------------------------------
def scythe(M):
    """Built along UP from the grip, its blade toward EDGE."""
    third = UP.cross(EDGE)
    at = lambda a, b=0.0, c=0.0: np.array(GRIP + UP * a + EDGE * b + third * c)         # noqa: E731
    P = []
    add = lambda o: P.append((o, "scythe"))                                          # noqa: E731
    line = [at(s, 0.030 * math.sin((s + 0.80) * 3.1) * (0.4 if s < 0 else 1) - 0.030 * math.sin(0.80 * 3.1) * (0.4 if s < 0 else 1)) for s in np.linspace(-0.80, 0.84, 25)]
    add(fp.rope("shaft", line, [0.0125 + 0.0018 * math.sin(i * 1.9) for i in range(25)], M["wood"], sides=10))
    for a, w in ((-0.78, 0.030), (-0.30, 0.014), (0.13, 0.014), (0.56, 0.018)):
        i = int(round((a + 0.80) / 1.64 * 24))
        add(mo_ring("band", line[i], line[min(24, i + 1)] - line[max(0, i - 1)], [(-w / 2, 0.012), (-w / 2, 0.0175), (0, 0.0195), (w / 2, 0.0175), (w / 2, 0.012)], M["silver"], 22))
    rng = np.random.default_rng(31)
    for o in shards(rng, M, line[0], [(tuple(-UP), 0.10, 0.017), (tuple(-UP + EDGE * 0.6), 0.055, 0.011), (tuple(-UP - EDGE * 0.6), 0.05, 0.010)], 0.05):
        add(o)
    # the socket: a claw of steel
    top = line[-1]
    d = np.array(UP)
    f = blend(0.018, cone(top - d * 0.085, top + d * 0.020, 0.0200, 0.026), cone(top, top + np.array(EDGE) * 0.120 + d * 0.020, 0.026, 0.0130), cone(top + d * 0.01, top - np.array(EDGE) * 0.085 + d * 0.055, 0.021, 0.006))
    add(mo.piece("socket", boxed(f, np.min([top - 0.14, top - 0.14], axis=0), top + 0.15), M["steel"], 700, 0.0058, wear=0.006))
    add(crescent(M, at))
    for o in growth(rng, M, top + np.array(EDGE) * 0.035 + d * 0.01, tuple(np.array(EDGE) * 0.55 + d), 7, 0.150, 0.018, 0.9, 0.05):
        add(o)
    bc.EXTRA_BONES["scythe"] = (GRIP, GRIP + UP * 0.10, "hand.R")
    return P


def crescent(M, at, long_=1.0, wide_=1.0):
    """The blade: a crescent, thick along its back, facets struck off it. at(along the shaft, toward the edge, across) -> place."""
    n = 26 if bc.DETAIL > 0.6 else 14
    rows, cold = [], []
    for i in range(n + 1):
        t = i / n
        g = math.radians(96 - 128 * t)                       # along an arc that leaves the shaft square and curls down
        R = 0.52
        c0 = (0.84 + 0.020 - R * math.sin(math.radians(96)) * 0.62, 0.015 - R * math.cos(math.radians(96)))
        b, a = c0[1] + R * math.cos(g) * 1.18, c0[0] + R * math.sin(g) * 0.62
        b, a = c0[1] + R * math.cos(math.radians(96)) * 1.18 + (b - c0[1] - R * math.cos(math.radians(96)) * 1.18) * long_, 0.86 + (a - 0.86) * long_
        wide = 0.150 * wide_ * (1 - t) ** 0.62 * (0.75 + 0.45 * math.sin(math.pi * min(1, t * 1.25 + 0.12))) + 0.004
        ny, nx = math.sin(g) / 0.62, math.cos(g) / 1.18        # outward of the ellipse in (edge, up)
        q = math.hypot(nx, ny)
        nx, ny = nx / q, ny / q
        thick = 0.0150 * (1 - t) ** 0.5 * (1 + 0.25 * math.sin(i * 2.4)) + 0.0015
        jag = 0.016 * (1 - t) * (0.5 + 0.5 * math.sin(i * 2.1)) * (i % 2)
        back = at(a + ny * (wide * 0.36 + jag), b + nx * (wide * 0.36 + jag))
        mid = lambda s: at(a - ny * wide * 0.10, b - nx * wide * 0.10, s * thick)     # noqa: E731,B023
        edge = at(a - ny * wide * 0.64, b - nx * wide * 0.64)
        rows.append([back, mid(1), edge, mid(-1)])
        cold += [0.35 + 0.35 * t, 0.10 + 0.5 * t, 1.0, 0.10 + 0.5 * t]
    o = ip.grid_mesh("blade", rows, M["ice"], closed=True)
    mo.note(o, "warmth", np.array(cold)[:len(o.data.vertices)])
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 12)
    return o


# ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
def take(arm, side, f, point, up, pole, frame="chest", roll=0.0):
    ap.take(arm, side, HAND[side], f, point, up, pole, frame=frame, roll=roll)


def swing(arm, f, point, up, edge, pole=(-0.7, 0.5, -0.5), by=-0.34, pole2=(0.7, 0.3, -0.6)):
    """Both hands on the shaft. point (in the chest's own frame, so the arms can reach it): the right hand; up and edge (in the world): the way the shaft
    runs from there and the way the blade cuts. The left hand is `by` along it."""
    bpy.context.scene.frame_set(f)
    T = arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted()
    R = ap.frame_of(up, edge) @ ap.frame_of(UP, EDGE).inverted()
    ap.reach(arm, "R", f, ap.on(arm, "chest", f, point) + R @ (WRIST - GRIP), WRIST, T @ V(pole))
    bpy.context.scene.frame_set(f)
    ap.turn(arm, "hand.R", f, R)
    p, w = ap.along(arm, "scythe", f, GRIP, UP, by)
    take(arm, "L", f, p, w, T @ V(pole2), None)


def level(deg, rise=0.0):
    """Shaft and edge for a cut round the body to the left: 180 = out to the right, 270 = straight ahead, 360 = out to the left."""
    a = math.radians(deg)
    return (math.cos(a), math.sin(a), rise), (-math.sin(a), math.cos(a), 0.0)


def body(arm, f, hips=(0, 0, 0), sway=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), lL=(0, 0, 0), lR=(0, 0, 0)):
    P = arm.pose.bones
    key_loc(P["hips"], f, hips)
    for b, r in (("hips", sway), ("spine", spine), ("chest", chest), ("head", head)):
        key_rot(P[b], f, *r)
    for s, (th, sh, ft) in (("L", lL), ("R", lR)):
        key_rot(P[f"thigh.{s}"], f, x=th)
        key_rot(P[f"shin.{s}"], f, x=sh)
        key_rot(P[f"foot.{s}"], f, x=ft)


PLANTED = dict(point=(-0.360, -0.180, 1.130), up=(-0.05, 0.05, 1.0), pole=(-0.7, 0.7, -0.3))


def idle_keys(arm):
    P = arm.pose.bones
    for f, k in ((1, 0.0), (37, 1.0), (73, 0.0)):
        body(arm, f, (0.0, -0.030 - 0.008 * k, 0), (0, -8, 0), (8 + 1.5 * k, 0, 0), (10 - 2.5 * k, 4, 0), (-15 + 2 * k, 6 + 3 * k, 5 - 4 * k), (-14, 22, -8), (-4, 12, -8))
        take(arm, "R", f, **PLANTED, roll=-25)
        key_rot(P["upper_arm.L"], f, x=-14 - 4 * k, z=-16 - 2 * k)
        key_rot(P["forearm.L"], f, x=-34 - 4 * k)
        key_rot(P["hand.L"], f, x=-10 + 6 * k)


def walk_keys(arm):
    """Stooped, long slow strides, the scythe carried upright."""
    P, L = arm.pose.bones, bc._leg_len(arm)
    for f, ph in bc._cycle(30):
        s, c = math.sin(ph), math.cos(ph)
        body(arm, f, (0.014 * c, L * (0.025 * math.cos(2 * ph) - 0.030), 0), (0, 6 * s, 2 * c), (12, 0, 0), (9, -10 * s, 0), (-19, 4 * s, 0), (-27 * s - 4, 8 + 44 * max(0.0, c), -7 * s), (27 * s - 4, 8 + 44 * max(0.0, -c), 7 * s))
        take(arm, "R", f, (-0.330, -0.230 - 0.03 * s, 1.160), (-0.10, -0.22 - 0.05 * s, 1.0), (-0.7, 0.7, -0.3), roll=-20)
        key_rot(P["upper_arm.L"], f, x=22 * s - 8, z=-14)
        key_rot(P["forearm.L"], f, x=-30 - 12 * max(0.0, -s))
        key_rot(P["hand.L"], f, x=-8)


def run_keys(arm):
    """Bent low, the scythe trailing behind."""
    P, L = arm.pose.bones, bc._leg_len(arm)
    for f, ph in bc._cycle(18):
        s, c = math.sin(ph), math.cos(ph)
        body(arm, f, (0, L * (0.055 * abs(c) - 0.060), 0), (0, 7 * s, 0), (24, -4, 0), (14, -14 * s, 0), (-34, 6 * s, 0), (-20 - 42 * s, 26 + 66 * max(0.0, c), -4 * s), (-20 + 42 * s, 26 + 66 * max(0.0, -c), 4 * s))
        take(arm, "R", f, (-0.400, 0.120 + 0.05 * s, 1.180), (-0.30, 0.92, 0.16 + 0.05 * s), (-0.8, 0.3, 0.4), roll=40)
        key_rot(P["upper_arm.L"], f, x=40 * s + 10, z=-20)
        key_rot(P["forearm.L"], f, x=-62)
        key_rot(P["hand.L"], f, x=-12)


def jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "R")
    for f, q in ((1, 0), (9, -1), (13, 1), (19, 1), (26, 0.4), (30, -0.6), (40, 0)):
        take(arm, "R", f, (-0.360, -0.150 + 0.06 * q, 1.140 + 0.05 * q), (-0.25, 0.30 * q, 1.0), (-0.7, 0.7, -0.3), roll=-25)


def hit_keys(arm):
    bc.hit_keys(arm)
    ip.still(arm, "R")
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        take(arm, "R", f, (-0.360 - 0.06 * k, -0.180 + 0.16 * k, 1.130 + 0.05 * k), (-0.05 - 0.4 * k, 0.05 + 0.45 * k, 1.0), (-0.7, 0.7, -0.3), roll=-25)


def wave_keys(arm):
    bc.wave_keys(arm, "L")
    ip.still(arm, "R")
    for f in (1, 40):
        take(arm, "R", f, **PLANTED, roll=-25)


REST = ((0.0, -0.030, 0), (0, -8, 0), (8, 0, 0), (10, 4, 0), (-15, 6, 5), (-14, 22, -8), (-4, 12, -8))
READY = dict(point=(-0.250, -0.250, 1.160), up=(-0.45, -0.30, 0.85), edge=(-0.5, -0.85, 0), pole=(-0.8, 0.5, -0.3))


@bc.hit(16)
def reap_keys(arm):
    """The harvest: wound up to the right, then level round to the left."""
    body(arm, 1, *REST)
    swing(arm, 1, **READY)
    body(arm, 10, (-0.04, -0.09, 0.05), (0, -30, 0), (10, -14, 0), (8, -26, 0), (-14, 52, 0), (-34, 42, -10), (8, 34, -30))
    swing(arm, 10, (-0.280, -0.120, 1.260), *level(148, 0.30), pole=(-0.6, 0.3, -0.7))
    body(arm, 13, (-0.01, -0.11, -0.02), (0, -8, 0), (14, -4, 0), (12, -6, 0), (-18, 14, 0), (-40, 48, -8), (4, 36, -28))
    swing(arm, 13, (-0.260, -0.270, 1.230), *level(206, 0.14))
    body(arm, 16, (0.02, -0.14, -0.08), (0, 16, 0), (18, 8, 0), (14, 16, 0), (-24, -18, 0), (-52, 58, -6), (10, 38, -34))
    swing(arm, 16, (-0.090, -0.360, 1.220), *level(272, 0.02))
    body(arm, 19, (0.05, -0.13, -0.08), (0, 32, 0), (16, 18, 0), (12, 28, 0), (-20, -42, 0), (-50, 56, -6), (14, 36, -34))
    swing(arm, 19, (0.010, -0.340, 1.220), *level(338, 0.02), pole2=(0.8, 0.4, -0.4))
    body(arm, 24, (0.05, -0.12, -0.07), (0, 36, 0), (14, 20, 0), (10, 32, 0), (-18, -46, 0), (-46, 52, -6), (14, 34, -32))
    swing(arm, 24, (0.040, -0.320, 1.230), *level(372, 0.10), pole2=(0.8, 0.4, -0.4))
    body(arm, 38, *REST)
    swing(arm, 38, **READY)


@bc.hit(17)
def whirl_keys(arm):
    """Once right round with the scythe held out: the blade goes past twice and lands on the second pass."""
    body(arm, 1, (0, -0.08, 0), (0, -16, 0), (12, -8, 0), (10, -14, 0), (-16, 26, 0), (-34, 46, -12), (4, 34, -30))
    swing(arm, 1, (-0.260, -0.200, 1.230), *level(170, 0.25), pole=(-0.6, 0.3, -0.7))
    body(arm, 6, (0, -0.15, 0), (0, -22, 0), (18, -12, 0), (12, -20, 0), (-20, 44, 0), (-46, 62, -16), (6, 48, -40))
    swing(arm, 6, (-0.270, -0.160, 1.230), *level(166, 0.12), pole=(-0.6, 0.3, -0.7))
    body(arm, 11, (0, -0.06, 0), (0, 0, 0), (12, 0, 0), (8, 0, 0), (-14, 20, 0), (-58, 84, -20), (6, 18, -20))
    swing(arm, 11, (-0.190, -0.320, 1.260), *level(232, 0.06))
    body(arm, 17, (0, -0.13, 0), (0, 22, 0), (16, 10, 0), (12, 18, 0), (-22, -10, 0), (-50, 58, -8), (14, 38, -36))
    swing(arm, 17, (-0.030, -0.350, 1.230), *level(338, 0.0), pole2=(0.8, 0.4, -0.4))
    body(arm, 22, (0.03, -0.13, -0.05), (0, 34, 0), (14, 18, 0), (10, 30, 0), (-18, -46, 0), (-46, 54, -8), (14, 36, -34))
    swing(arm, 22, (0.040, -0.320, 1.230), *level(374, 0.08), pole2=(0.8, 0.4, -0.4))
    body(arm, 38, *REST)
    swing(arm, 38, **READY)
    bc.spin(arm, 4, 22)


@bc.hit(21)
def fall_keys(arm):
    """Rises on the wind, the scythe over its head, and brings the point down."""
    body(arm, 1, *REST)
    swing(arm, 1, **READY)
    body(arm, 7, (0, -0.22, 0.02), (0, -6, 0), (24, 0, 0), (18, 0, 0), (-34, 0, 0), (-58, 88, -30), (-40, 80, -40))
    swing(arm, 7, (-0.180, -0.300, 1.200), (-0.45, -0.25, 0.85), (-0.2, -1.0, 0.0), pole=(-0.8, 0.4, -0.3))
    body(arm, 14, (0, 0.30, 0.04), (0, 0, 0), (-12, 0, 0), (-14, 0, 0), (12, 0, 0), (-42, 74, 16), (-6, 52, 24))
    swing(arm, 14, (-0.060, -0.160, 1.840), (-0.10, 0.72, 0.70), (0, -0.70, 0.72), pole=(-0.9, -0.3, 0.1), pole2=(0.9, -0.4, 0.0))
    body(arm, 17, (0, 0.26, -0.02), (0, 0, 0), (-4, 0, 0), (-6, 0, 0), (6, 0, 0), (-50, 60, 10), (0, 40, 14))
    swing(arm, 17, (-0.050, -0.300, 1.760), (-0.05, -0.10, 1.0), (0, -1.0, -0.10), pole=(-0.9, -0.2, 0.0), pole2=(0.9, -0.3, -0.1))
    body(arm, 21, (0, -0.24, -0.12), (0, 0, 0), (30, 0, 0), (18, 0, 0), (-30, 0, 0), (-72, 82, -10), (4, 62, -44))
    swing(arm, 21, (-0.050, -0.400, 1.330), (0.0, -0.98, -0.06), (0, 0.06, -1.0), pole=(-0.8, 0.2, -0.3), pole2=(0.8, 0.2, -0.4))
    body(arm, 27, (0, -0.25, -0.12), (0, 0, 0), (32, 0, 0), (19, 0, 0), (-28, 0, 0), (-73, 84, -11), (4, 64, -46))
    swing(arm, 27, (-0.050, -0.395, 1.320), (0.0, -0.98, -0.08), (0, 0.08, -1.0), pole=(-0.8, 0.2, -0.3), pole2=(0.8, 0.2, -0.4))
    body(arm, 42, *REST)
    swing(arm, 42, **READY)


def parts():
    M = mats()
    bc.COLLIDER.update(scale=1.35, torso=1.0)
    return M, cage(M) + skull(M) + limbs(M) + armour(M) + hood(M) + cowl(M) + cloak(M) + scythe(M)


def recipe_reaper():
    R = {"hips": (0.13, 0.10), "spine": (0.07, 0.08), "chest": (0.15, 0.12), "neck": 0.05, "shoulder": 0.05, "elbow": 0.035, "wrist": 0.03, "hip": 0.055, "knee": 0.050, "ankle": 0.045, "toe": 0.03}
    M, P = parts()
    return J, R, M, P, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Reap": reap_keys, "Combo2": whirl_keys, "Combo3": fall_keys}
