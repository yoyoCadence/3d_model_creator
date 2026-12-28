"""燼石衛 Ember Sentinel, the monster of the ember ruins (build_monsters.py --char golem).

Something woke up in the arena's old heart and put on what lay about: sandstone blocks, two drums of a fallen column, the bronze of the inlaid
floor, a strip of the ruins' red banner. Between the stones shows what holds them together: cooled lava, still hot in its cracks.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import anime_parts as ap
import build_character as bc
import forge_parts as fp
import monster_parts as mo
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints

H = 2.45
V = Vector


LOOK = dict(stone="#A98F6B", pale="#BCA581", brown="#83694D", bronze="#C08F3C", red="#8E2622", light="#E2D2AE", dark="#4E3D2D", moss=("#444C24", "#66703A"), most=(1.0, 0.9, 1.0), soot="#3B2A22",
            embers=(6.5, 0.055), hot="#FF7A1E", core="#FFD27A", sun=("#FF8A24", 1.0), patina=0.55)


def mats(**look):
    c = {**LOOK, **look}
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.10, "noise_scale": 4, **k})               # noqa: E731
    M = dict(
        stone=m("stone", c["stone"], 0.92, bump="stone", bump_strength=0.7), pale=m("pale", c["pale"], 0.90, bump="stone", bump_strength=0.6),
        brown=m("brown", c["brown"], 0.94, bump="stone", bump_strength=0.8), core=m("core", "#2B211E", 0.85, bump="stone", bump_strength=1.0),
        bronze=m("bronze", c["bronze"], 0.38, metal=0.9, bump="metal", bump_strength=0.25), fire=m("fire", "#FFB347", 0.5, noise=0.0, emit_strength=1.6),
        red=m("red", c["red"], 0.88, bump="wool", bump_strength=0.6), hemgold=m("hemgold", "#C79A45", 0.6, bump="cloth", bump_strength=0.3), dark=m("dark", "#1B1513", 0.9))
    for k, most in zip(("stone", "pale", "brown"), c["most"]):
        p = mo.weathered(M[k], c["light"], c["dark"], c["moss"], soot=c["soot"], most=most)
        mo.embers(p, *c["embers"], hot=c["hot"], core=c["core"])
    p = mo.Paint(M["pale"])                                   # the sun of the ruins' floor, cut round the heart and alight
    k = mo.sunburst(p, HEART, 0.200, 0.330, 16, 0.017, 0.62, ring=(0.184,), front=-0.17)
    p.lay(k, "#3B2A22")
    p.glow(p.mul(k, p.step(p.noise(8, 4), 0.30, 0.55)), *c["sun"])
    p = mo.Paint(M["core"])
    p.lay(p.mul(p.step(p.noise(9, 4), 0.45, 0.7), 0.6), "#4A3A34")
    mo.embers(p, 11.0, 0.085, where=p.add(0.5, p.mul(p.attr("warmth"), 0.5)), hot="#FF5A10", core="#FFB347")
    p = mo.Paint(M["red"])                                    # the same sun on the cloth, in gold; faded, singed below
    p.lay(p.mul(p.step(p.noise(6, 5), 0.45, 0.72), 0.5), "#6A1D1A")
    k = mo.sunburst(p, (0, 0, 0.735), 0.042, 0.088, 12, 0.016, 0.6, ring=(0.030,), front=9.0)
    p.lay(p.mul(k, p.step(p.noise(30, 3), 0.30, 0.48)), "#C9A04E")
    p.lay(p.mul(p.step(p.add(p.height(), p.mul(p.noise(9, 4), 0.14)), 0.56, 0.44), 0.75), "#2A1512")
    p = mo.Paint(M["fire"])                                   # the heart: white-hot, dark flakes swimming on it
    p.glow(p.step(p.noise(17, 5, 0.7), 0.40, 0.56), p.ramp(p.noise(11, 3), (0.34, "#E8480C"), (0.52, "#FF8A1E"), (0.70, "#FFD98A")))
    p = mo.Paint(M["bronze"])
    p.lay(p.mul(p.step(p.noise(12, 5), 0.52, 0.70), c["patina"]), "#4E6B52", 0.8)
    p.lay(p.mul(p.step(p.noise(5, 4), 0.50, 0.75), 0.5), "#6B4A22")
    return M


def rig():
    return mirror_joints({
        "hips": (0, 0.02, 0.98), "spine": (0, 0.02, 1.16), "chest": (0, 0.02, 1.42),
        "neck": (0, -0.05, 1.78), "head": (0, -0.12, 1.84), "head_top": (0, -0.15, 2.18),
        "shoulder.L": (0.50, 0.02, 1.76), "elbow.L": (0.70, 0.05, 1.29),
        "wrist.L": (0.76, -0.05, 0.87), "hand_end.L": (0.78, -0.10, 0.60),
        "hip.L": (0.20, 0.01, 0.94), "knee.L": (0.27, -0.03, 0.54),
        "ankle.L": (0.29, 0.03, 0.17), "toe.L": (0.31, -0.24, 0.06),
    })


# ---- the trunk -------------------------------------------------------------------------------------------------------------------------------
HEART = np.array([0.0, -0.225, 1.585])


def heat_at(c, near, far, most=1.0):
    c = np.asarray(c, dtype=float)
    return lambda P: most * (1 - sdf.step(np.linalg.norm(P - c, axis=1), near, far))


def ring(name, c, axis, r, w, t, mat, n=56):
    """A band of metal round `axis`: r its inner radius, w its width across, t how far it stands off."""
    return mo_ring(name, c, axis, [(-w / 2, r), (-w / 2, r + t * 0.7), (-w * 0.3, r + t), (w * 0.3, r + t), (w / 2, r + t * 0.7), (w / 2, r)], mat, n)


def mo_ring(name, c, axis, prof, mat, n=56):
    o = ap.lathe(name, prof, V((0, 0, 0)), mat, n if bc.DETAIL > 0.6 else n // 2)
    q = V((0, 0, 1)).rotation_difference(V(axis).normalized()).to_matrix().to_4x4()
    q.translation = V(c)
    o.data.transform(q)
    bc.shade(o, True, 35)
    return o


def trunk(M):
    P = []
    bore = lambda P_: np.maximum(np.hypot(P_[:, 0] - HEART[0], P_[:, 2] - HEART[2]) - 0.118, P_[:, 1] + 0.13)          # noqa: E731
    slab = mo.stone(3, (0, -0.02, 1.60), (0.405, 0.245, 0.235), taper=(1.18, 1.12), chips=10, soft=0.030, rough=0.008, bulge=0.02)
    slab = mo.within(slab, bore, 0.012)
    P.append((mo.piece("chest", slab, M["pale"], 3600, 0.0095, heat=heat_at(HEART, 0.10, 0.46, 0.95)), "chest"))
    P.append((mo_ring("heart_ring", (0, -0.262, HEART[2]), (0, -1, 0), [(-0.05, 0.104), (0.006, 0.108), (0.016, 0.116), (0.018, 0.128), (0.010, 0.142), (-0.05, 0.146)], M["bronze"], 64), "chest"))
    heart = lambda Q: np.linalg.norm((Q - HEART - (0, 0.055, 0)) * (1, 1.25, 1), axis=1) - 0.108 + 0.012 * mo.fbm(Q * 22, 3, 4)          # noqa: E731
    heart.centre, heart.reach = HEART + (0, 0.055, 0), np.full(3, 0.13)
    P.append((mo.piece("heart", heart, M["fire"], 700, 0.008), "chest"))
    for k in range(8):                                        # studs round it
        a = 2 * math.pi * k / 8
        P.append((fp.stud("stud", V((0.158 * math.cos(a), -0.272, HEART[2] + 0.158 * math.sin(a))), 0.013, M["bronze"], (0, -1, 0)), "chest"))
    hot = heat_at((0, -0.02, 1.36), 0.05, 0.42, 0.8)
    for sx in (-1, 1):                                        # collar, flanks, shoulder blades
        P.append((mo.piece("collar", mo.stone(20 + sx, (0.255 * sx, -0.02, 1.845), (0.155, 0.185, 0.075), (4, 12 * sx, 6 * sx), 0.86, 9, 0.020), M["stone"], 900), "chest"))
        P.append((mo.piece("flank", mo.stone(24 + sx, (0.262 * sx, 0.015, 1.315), (0.085, 0.160, 0.085), (0, -14 * sx, 5 * sx), 1.05, 9, 0.016), M["brown"], 650, heat=hot), "chest"))
        P.append((mo.piece("blade", mo.stone(31 + sx, (0.205 * sx, 0.245, 1.665), (0.170, 0.075, 0.205), (-10, 5 * sx, 8 * sx), (0.82, 0.8), 10, 0.016), M["stone"], 1000), "chest"))
    for k, (x, y, z, h, rx, ry) in enumerate(((0.03, 0.300, 1.86, 0.135, -34, 5), (-0.05, 0.330, 1.66, 0.120, -46, -7), (0.02, 0.300, 1.47, 0.095, -58, 4))):      # a crest of broken paving down the back
        P.append((mo.piece("crest", mo.stone(36 + k, (x, y, z), (0.095 - 0.012 * k, 0.046, h), (rx, ry, 0), (0.55, 0.7), 9, 0.014), M["brown" if k % 2 else "pale"], 420), "chest"))
    P.append((mo.piece("belly", mo.stone(41, (0.0, -0.020, 1.285), (0.215, 0.185, 0.082), (4, 0, 3), 1.08, 10, 0.019), M["stone"], 900, heat=hot), "spine"))
    P.append((mo.piece("waist", mo.stone(43, (0.0, 0.0, 1.118), (0.195, 0.165, 0.066), (-3, 0, -5), 1.06, 9, 0.017), M["brown"], 750, heat=hot), "spine"))
    P.append((mo.piece("hips", mo.stone(47, (0, 0.012, 0.955), (0.262, 0.185, 0.098), (0, 0, 0), (1.10, 1.05), 10, 0.021), M["stone"], 1100, heat=lambda Q: 0.6 * hot(Q)), "hips"))
    # the red-hot stuff between them
    return P


def core(J, M):
    j = {k: np.array(v, dtype=float) for k, v in J.items()}
    lump = lambda f: (lambda Q: f(Q) + 0.016 * mo.fbm(Q * 11, 3, 9))                                                  # noqa: E731
    out = []
    body = lump(sdf.tube([(0, 0.02, 0.92, 0.150), (0, 0.01, 1.12, 0.150), (0, 0.01, 1.34, 0.185), (0, 0.02, 1.62, 0.21), (0, -0.03, 1.86, 0.10)]))
    o = mo.piece("core", body, M["core"], 1500, 0.014, heat=1.0, box=((-0.27, -0.25, 0.74), (0.27, 0.27, 2.0)))
    Q = sdf.points(o)
    a, b, c = sdf.step(Q[:, 2], 1.00, 1.12), sdf.step(Q[:, 2], 1.30, 1.42), sdf.step(Q[:, 2], 1.78, 1.88)
    sdf.skin(o, {"hips": 1 - a, "spine": a * (1 - b), "chest": b * (1 - c), "neck": c})
    out.append((o, "skinned"))
    arm = [("shoulder.L", j["chest"] * 0.4 + j["shoulder.L"] * 0.6), ("upper_arm.L", j["shoulder.L"]), ("forearm.L", j["elbow.L"]), ("hand.L", j["wrist.L"]), (None, j["wrist.L"] * 0.35 + j["hand_end.L"] * 0.65)]      # (short of the fist: the capital ends higher than the hand)
    f = lump(sdf.tube([(*p, r) for (_, p), r in zip(arm, (0.13, 0.125, 0.098, 0.085, 0.05))]))
    a = mo.piece("core_arm", f, M["core"], 1000, 0.014, heat=0.8, box=((0.10, -0.24, 0.46), (0.94, 0.22, 1.95)))
    mo.bend(a, arm, 0.06)
    leg = [("hips", (0.06, 0.02, 0.98)), ("thigh.L", j["hip.L"]), ("shin.L", j["knee.L"]), ("foot.L", j["ankle.L"]), (None, (0.30, -0.14, 0.08))]
    f = lump(sdf.tube([(*p, r) for (_, p), r in zip(leg, (0.13, 0.118, 0.10, 0.09, 0.07))]))
    l = mo.piece("core_leg", f, M["core"], 1000, 0.014, heat=0.7, box=((-0.10, -0.26, 0.0), (0.46, 0.22, 1.14)))
    mo.bend(l, leg, 0.06)
    pair = [(a, "skinned"), (l, "skinned")]
    return out + pair + mo.mirrored(pair)


# ---- the head --------------------------------------------------------------------------------------------------------------------------------
def head(M):
    """A helmet of one block: a brow like a lintel over the eyes, a nose guard, a jaw set under it."""
    c = np.array([0, -0.215, 1.955])
    P = []
    skull = mo.stone(52, c + (0, 0.035, 0.028), (0.142, 0.158, 0.142), (0, 0, 0), (0.84, 0.86), 6, 0.036, 0.008)
    brow = mo.stone(53, c + (0, -0.118, 0.038), (0.158, 0.062, 0.040), (-10, 0, 0), (0.92, 0.9), 5, 0.018, 0.006)
    nose = mo.stone(54, c + (0, -0.140, -0.040), (0.026, 0.036, 0.082), (7, 0, 0), (0.72, 0.8), 0, 0.012, 0.003)
    cheek = [mo.stone(55 + s, c + (0.104 * s, -0.085, -0.055), (0.040, 0.082, 0.075), (3, 0, 7 * s), (1.0, 1.0), 4, 0.018, 0.005) for s in (-1, 1)]
    face = mo.stone(57, c + (0, -0.060, -0.060), (0.115, 0.078, 0.092), (4, 0, 0), (1.05, 1.0), 5, 0.020, 0.005)
    f = mo.join(0.016, skull, face, brow, nose, *cheek)
    eyes = [mo.turned((0, -13 * s, 0)) for s in (-1, 1)]

    def socket(Q):
        d = np.full(len(Q), 9.0)
        for s, R in zip((-1, 1), eyes):
            q = (Q - c - (0.052 * s, -0.115, -0.012)) @ R
            d = np.minimum(d, np.max(np.abs(q) - (0.036, 0.075, 0.021), axis=1))
        return d
    f = mo.within(f, socket, 0.010)
    crest = lambda Q: np.where(Q[:, 2] > c[2] + 0.085, np.abs(np.abs(Q[:, 0]) - 0.040), 1.0)                          # noqa: E731
    f = mo.groove(crest, 0.009, 0.010)(f)
    P.append((mo.piece("helm", f, M["pale"], 2600, 0.0068, heat=lambda Q: 0.75 * (1 - sdf.step(np.linalg.norm((Q - c - (0, -0.11, -0.015)) * (0.8, 1, 1.5), axis=1), 0.05, 0.16))), "head"))
    for s in (-1, 1):                                         # the eyes: two coals far back in their sockets
        e = mo.stone(60 + s, c + (0.053 * s, -0.085, -0.013), (0.036, 0.022, 0.020), (0, -13 * s, 0), 1.0, 0, 0.008, 0.0)
        P.append((mo.piece("eye", e, M["fire"], 160, 0.006), "head"))
    jaw = mo.stone(63, c + (0, -0.060, -0.162), (0.118, 0.098, 0.048), (-7, 0, 0), (1.14, 1.05), 5, 0.022, 0.006)
    P.append((mo.piece("jaw", jaw, M["stone"], 800, 0.0085, heat=lambda Q: 0.5 * sdf.step(Q[:, 2], c[2] - 0.165, c[2] - 0.12)), "head"))
    band = [c + (x, y, z) for x, y, z in ((-0.150, 0.050, 0.088), (-0.158, -0.090, 0.086), (-0.085, -0.182, 0.084), (0, -0.196, 0.083), (0.085, -0.182, 0.084), (0.158, -0.090, 0.086), (0.150, 0.050, 0.088))]
    P.append((diadem("band", band, 0.034, 0.013, M["bronze"]), "head"))
    P.append((mo.piece("jewel", mo.stone(66, c + (0, -0.206, 0.088), (0.022, 0.014, 0.030), (0, 45, 0), 1.0, 0, 0.006, 0.0), M["fire"], 160, 0.005), "head"))
    for s in (-1, 1):                                         # what is left of a crown: two horns of bronze
        P.append((fp.rope("horn", [c + (0.128 * s, -0.115, 0.095), c + (0.160 * s, -0.122, 0.150), c + (0.170 * s, -0.095, 0.215), c + (0.155 * s, -0.050, 0.270)], [0.020, 0.018, 0.012, 0.003], M["bronze"], sides=8), "head"))
    return P


def diadem(name, pts, w, t, mat):
    import ink_parts as ip
    line = ip.smooth([tuple(p) for p in pts], 5)
    Q = np.array(line, dtype=float)
    T = np.gradient(Q, axis=0)
    out = np.cross(T, (0, 0, 1.0))
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    if (out[len(Q) // 2] @ (0, -1, 0)) < 0:
        out = -out
    up = np.array([0, 0, 1.0])
    rows = [[q - up * w / 2, q + o * t * 0.7 - up * w / 2, q + o * t - up * w * 0.3, q + o * t + up * w * 0.3, q + o * t * 0.7 + up * w / 2, q + up * w / 2] for q, o in zip(Q, out)]
    o = ip.grid_mesh(name, rows, mat, closed=True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 35)
    return o


# ---- the limbs -------------------------------------------------------------------------------------------------------------------------------
def shoulders(M):
    P = []
    # left: a drum of a fallen column, its end dressed with bronze. right: a boulder nobody ever cut, grown over
    d = mo.drum(71, (0.375, 0.02, 1.865), (0.815, 0.035, 1.800), 0.212, 14, 0.020, 5, 0.018)
    P.append((mo.piece("drum", d, M["pale"], 3000, 0.0098, heat=heat_at((0.44, 0, 1.62), 0.02, 0.24, 0.8)), "shoulder.L"))
    w = V((0.44, 0.015, -0.065)).normalized()
    P.append((ring("drum_ring", V((0.375, 0.02, 1.865)) + w * 0.375, w, 0.196, 0.034, 0.030, M["bronze"], 64), "shoulder.L"))
    r = mo.stone(73, (-0.590, 0.02, 1.845), (0.245, 0.235, 0.190), (6, -14, 18), (0.80, 0.82), 12, 0.050, 0.020, bulge=0.05)
    P.append((mo.piece("boulder", r, M["brown"], 2400, 0.011, heat=heat_at((-0.46, 0, 1.62), 0.02, 0.26, 0.8)), "shoulder.R"))
    P.append((mo.piece("boulder2", mo.stone(74, (-0.440, 0.150, 1.985), (0.105, 0.100, 0.080), (20, 10, 30), 0.8, 9, 0.030, 0.012), M["stone"], 600), "shoulder.R"))
    P += tuft(M)
    return P


def tuft(M):
    """Dry grass that took root on the boulder."""
    rng, P = np.random.default_rng(5), []
    if "grass" not in M:
        M["grass"] = make_mat("grass", "#9A8B45", 0.9, height=H, noise=0.2)
    import ink_parts as ip
    for k in range(26):
        a, r = rng.uniform(0, 2 * math.pi), rng.uniform(0, 0.055)
        b = np.array([-0.655 + r * math.cos(a), 0.045 + r * math.sin(a), 2.005 - r * 0.3])
        g, L = rng.uniform(0, 2 * math.pi), rng.uniform(0.09, 0.19)
        d = np.array([math.cos(g), math.sin(g), 0]) * rng.uniform(0.25, 0.75)
        side = np.array([-math.sin(g), math.cos(g), 0]) * 0.0055
        rows = []
        for t in (0.0, 0.5, 1.0):
            p = b + (d * t * t + np.array([0, 0, 1.0]) * (t - 0.25 * t * t)) * L
            q = side * (1 - 0.85 * t)
            n = np.array([math.cos(g), math.sin(g), 0]) * 0.0025 * (1 - t)
            rows.append([p - q, p + n, p + q, p - n])
        o = ip.grid_mesh("grass", rows, M["grass"], closed=True)
        o["cloth"] = True
        P.append((o, "shoulder.R"))
    return P


def limbs(J, M):
    j = {k: np.array(v, dtype=float) for k, v in J.items()}
    P = []
    warm = lambda p, k=0.75: heat_at(p, 0.03, 0.17, k)                                                                 # noqa: E731
    both = [
        ("bicep", mo.stone(81, (0.612, 0.035, 1.515), (0.130, 0.136, 0.138), (2, -22, 8), (1.05, 1.0), 9, 0.019), "brown", 900, "upper_arm.L", warm(j["elbow.L"])),
        ("elbow", mo.stone(82, (0.715, 0.100, 1.285), (0.082, 0.075, 0.088), (-10, -14, 0), 0.9, 10, 0.016), "stone", 450, "forearm.L", 0.0),
        ("thigh", mo.stone(83, (0.238, -0.012, 0.765), (0.142, 0.150, 0.138), (4, -10, 0), (1.06, 1.06), 10, 0.022), "stone", 1100, "thigh.L", warm(j["knee.L"])),
        ("knee", mo.stone(84, (0.268, -0.148, 0.560), (0.092, 0.052, 0.092), (-6, 0, 0), 0.92, 10, 0.014), "pale", 600, "shin.L", 0.0),
        ("greave", mo.stone(85, (0.285, 0.005, 0.330), (0.150, 0.155, 0.150), (0, -3, 0), (0.88, 0.88), 10, 0.022), "stone", 1200, "shin.L", warm(j["knee.L"], 0.6)),
        ("foot", mo.stone(86, (0.300, -0.070, 0.090), (0.158, 0.215, 0.090), (0, 0, 4), (0.86, 0.74), 10, 0.020), "brown", 1100, "foot.L", warm((0.29, 0.02, 0.2), 0.6)),
        ("toe_a", mo.stone(87, (0.225, -0.300, 0.058), (0.062, 0.060, 0.055), (0, 0, -6), 0.86, 5, 0.020), "stone", 300, "foot.L", 0.0),
        ("toe_b", mo.stone(88, (0.362, -0.292, 0.055), (0.066, 0.062, 0.052), (0, 0, 10), 0.86, 5, 0.020), "stone", 300, "foot.L", 0.0),
    ]
    both = [(mo.piece(n, f, M[m], t, 0.0105, heat=h), b) for n, f, m, t, b, h in both]
    P += both + mo.mirrored(both)
    # the left arm ends in a hand, the right one in the capital of a column
    lf = mo.stone(91, (0.745, -0.002, 1.075), (0.172, 0.180, 0.195), (6, -7, 3), (0.86, 0.86), 10, 0.022)
    lines = lambda Q: np.where(np.abs(Q[:, 2] - 1.06) < 0.055, np.abs(np.abs(Q[:, 2] - 1.06) - 0.045), 1.0)              # noqa: E731
    P.append((mo.piece("vambrace", mo.groove(lines, 0.009, 0.010)(lf), M["stone"], 1700, 0.0095, heat=warm(j["elbow.L"], 0.8)), "forearm.L"))
    P.append((ring("cuff.L", (0.754, -0.034, 0.912), V((0.06, -0.10, -0.42)), 0.140, 0.044, 0.024, M["bronze"], 48), "forearm.L"))
    P += hand(M)
    a, b = np.array([-0.708, 0.032, 1.235]), np.array([-0.752, -0.040, 0.930])
    P.append((mo.piece("shaft", mo.drum(93, a, b, 0.172, 12, 0.018, 6, 0.016, r1=0.188), M["pale"], 2200, 0.0095, heat=lambda Q: 0.8 * sdf.step(Q[:, 2], 1.12, 1.24)), "forearm.R"))
    w = (b - a) / np.linalg.norm(b - a)
    P.append((ring("cuff.R", a + w * 0.285, w, 0.176, 0.046, 0.026, M["bronze"], 56), "forearm.R"))
    cap = [mo.stone(95, (-0.762, -0.062, 0.815), (0.222, 0.222, 0.060), (6, 4, 4), 0.84, 6, 0.016, 0.006), mo.stone(96, (-0.770, -0.078, 0.665), (0.262, 0.262, 0.105), (6, 4, 4), (1.0, 1.0), 8, 0.030, 0.010)]
    P.append((mo.piece("capital", cap[0], M["pale"], 900), "hand.R"))
    face = lambda Q: np.where(np.abs(Q[:, 2] - 0.665) < 0.085, np.abs(np.abs(Q[:, 2] - 0.665) - 0.060), 1.0)              # noqa: E731
    P.append((mo.piece("abacus", mo.groove(face, 0.010, 0.012)(cap[1]), M["stone"], 2000, 0.0095, heat=warm((-0.76, -0.06, 0.83), 0.8)), "hand.R"))
    return P


def hand(M):
    P = [(mo.piece("palm", mo.stone(101, (0.772, -0.068, 0.770), (0.118, 0.142, 0.092), (8, -4, 0), (0.95, 0.95), 9, 0.016), M["stone"], 900, heat=0.0), "hand.L")]
    for k, y in enumerate((-0.166, -0.068, 0.030)):           # three fingers half closed
        P.append((mo.piece("finger_a", mo.stone(110 + k, (0.806, y - 0.005, 0.660), (0.056, 0.045, 0.074), (4, 6, 0), 0.95, 5, 0.017, 0.005), M["brown"], 280, 0.0085), "hand.L"))
        P.append((mo.piece("finger_b", mo.stone(114 + k, (0.772, y - 0.012, 0.558), (0.050, 0.041, 0.066), (6, 34, 0), 0.92, 5, 0.016, 0.005), M["stone"], 260, 0.0085), "hand.L"))
    P.append((mo.piece("thumb", mo.stone(118, (0.680, -0.186, 0.690), (0.046, 0.050, 0.086), (20, 24, 0), 0.9, 5, 0.018, 0.005), M["brown"], 300, 0.0085), "hand.L"))
    return P


# ---- the banner ------------------------------------------------------------------------------------------------------------------------------
def banner(M):
    """A strip of the ruins' red banner before and behind, held by a belt of bronze plates; torn below."""
    import ink_parts as ip
    P, rng = [], np.random.default_rng(12)
    for side, y0, z0, w0, w1, drop in (("F", -0.232, 0.985, 0.128, 0.150, 0.62), ("B", 0.232, 0.985, 0.160, 0.200, 0.70)):
        s = -1 if side == "F" else 1
        nx, nz, rows = 15, 26, []
        tear = [0.02 + 0.10 * rng.random() * (1 + (i % 2)) for i in range(nx)]
        for a in range(nz):
            t = a / (nz - 1)
            row = []
            for i in range(nx):
                u = 2 * i / (nx - 1) - 1
                x = u * (w0 + (w1 - w0) * t)
                z = z0 - t * (drop - tear[i] * t ** 3)
                wave = 0.012 * math.sin(3.1 * u + 1.2 * t) * t + 0.010 * math.sin(7 * u) * t
                row.append((x, y0 + s * (0.035 * t + wave - 0.030 * u * u), z))
            rows.append(row)
        o = ip.grid_mesh(f"banner{side}", rows, M["red"])
        o.data.materials.append(M["hemgold"])
        for i, f in enumerate(o.data.polygons):
            c = i % (nx - 1)
            if c in (0, nx - 2) or i // (nx - 1) in (2,):
                f.material_index = 1
        bc.solidify(o, 0.008)
        bc.apply_modifiers(o)
        bc.shade(o, True, 60)
        o["cloth"] = True
        names = []
        for k, u in enumerate((-0.6, 0.6)):
            names.append(f"banner{side}{k}")
            pts = [(u * (w0 + (w1 - w0) * t), y0 + s * 0.035 * t, z0 - drop * t) for t in (0.12, 0.40, 0.68, 0.98)]
            bc.spring(names[-1], pts, "hips")
        P.append((o, "spring:" + ",".join(names)))
        for u in (-0.75, 0, 0.75):
            P.append((fp.stud("rivet", V((u * w0, y0 + s * 0.012 - s * 0.03 * u * u, z0 - 0.012)), 0.015, M["bronze"], (0, s, 0)), "hips"))
    belt = [(0.282 * math.cos(a), 0.0 + 0.222 * math.sin(a), 1.004) for a in np.linspace(0, 2 * math.pi, 56, endpoint=False)]
    P.append((fp.rope("belt", belt, 0.017, M["bronze"], closed=True, sides=8), "hips"))
    return P


# ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
def pose(arm, f, hips=(0, 0, 0), sway=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), L=None, R=None, lL=(0, 0, 0), lR=(0, 0, 0)):
    """One key of the whole body. L, R: (upper arm xyz, forearm xyz, hand xyz, shoulder z); lL, lR: thigh, shin, foot bend."""
    P = arm.pose.bones
    key_loc(P["hips"], f, hips)
    key_rot(P["hips"], f, *sway)
    key_rot(P["spine"], f, *spine)
    key_rot(P["chest"], f, *chest)
    key_rot(P["head"], f, *head)
    for s, a in (("L", L), ("R", R)):
        u, e, h, sh = a or ((0, 0, 0), (0, 0, 0), (0, 0, 0), 0)
        key_rot(P[f"upper_arm.{s}"], f, *u)
        key_rot(P[f"forearm.{s}"], f, *e)
        key_rot(P[f"hand.{s}"], f, *h)
        key_rot(P[f"shoulder.{s}"], f, 0, 0, sh)
    for s, (th, sh, ft) in (("L", lL), ("R", lR)):
        key_rot(P[f"thigh.{s}"], f, x=th)
        key_rot(P[f"shin.{s}"], f, x=sh)
        key_rot(P[f"foot.{s}"], f, x=ft)


def idle_keys(arm):
    for f, k in ((1, 0.0), (37, 1.0), (73, 0.0)):
        pose(arm, f, (0, -0.012 * k, 0), (0, 0, 0), (4 + 1.5 * k, 0, 0), (5 - 3 * k, 0, 0), (-7 + 2 * k, 3 * k, 0),
             ((-4 - 3 * k, 0, -6 - 2 * k), (-16, 0, 0), (0, 0, 0), 0), ((-2 - 3 * k, 0, 6 + 2 * k), (-14, 0, 0), (0, 0, 0), 0), (-6, 12 + 1 * k, -6), (-6, 12 + 1 * k, -6))


def walk_keys(arm):
    """A heavy roll from foot to foot, the shoulders swung against the hips."""
    P, Lg = arm.pose.bones, bc._leg_len(arm)
    for f, ph in bc._cycle(32):
        s, c = math.sin(ph), math.cos(ph)
        pose(arm, f, (0.045 * c, Lg * (0.030 * math.cos(2 * ph) - 0.03), 0), (0, 7 * s, 4 * c), (7, 0, -3 * c), (5, -13 * s, -4 * c), (-9, 7 * s, 3 * c),
             ((20 * s, 0, -9), (-20 - 10 * max(0.0, -s), 0, 0), (0, 0, 0), -3 * c), ((-20 * s, 0, 9), (-20 - 10 * max(0.0, s), 0, 0), (0, 0, 0), -3 * c),
             (-24 * s - 4, 8 + 40 * max(0.0, c), -7 * s), (24 * s - 4, 8 + 40 * max(0.0, -c), 7 * s))


def run_keys(arm):
    P, Lg = arm.pose.bones, bc._leg_len(arm)
    for f, ph in bc._cycle(20):
        s, c = math.sin(ph), math.cos(ph)
        pose(arm, f, (0.03 * c, Lg * (0.055 * abs(c) - 0.06), 0), (0, 10 * s, 5 * c), (16, 0, 0), (9, -18 * s, -4 * c), (-20, 8 * s, 0),
             ((34 * s + 6, 0, -14), (-44, 0, 0), (0, 0, 0), 0), ((-34 * s + 6, 0, 14), (-34, 0, 0), (0, 0, 0), 0),
             (-14 - 36 * s, 24 + 56 * max(0.0, c), -4 * s), (-14 + 36 * s, 24 + 56 * max(0.0, -c), 4 * s))


def hit_keys(arm):
    for f, k in ((1, 0.0), (4, 1.0), (10, 0.7), (22, 0.0)):
        pose(arm, f, (0, -0.03 * k, -0.05 * k), (0, 6 * k, 0), (4 - 14 * k, 0, 0), (5 - 9 * k, 9 * k, 0), (-7 - 12 * k, 0, 7 * k),
             ((-20 * k, 0, -6 - 16 * k), (-16 - 24 * k, 0, 0), (0, 0, 0), 0), ((-14 * k, 0, 6 + 12 * k), (-14 - 24 * k, 0, 0), (0, 0, 0), 0), (-6 - 8 * k, 12 + 16 * k, -6), (-6 - 8 * k, 12 + 16 * k, -6))


@bc.hit(20)
def smash_keys(arm):
    """Both fists over the head and down in front."""
    rest = ((-4, 0, -6), (-16, 0, 0), (0, 0, 0), 0), ((-2, 0, 6), (-14, 0, 0), (0, 0, 0), 0)
    pose(arm, 1, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), *rest, (-6, 12, -6), (-6, 12, -6))
    pose(arm, 8, (0, -0.06, 0.03), (0, 0, 0), (-4, 0, 0), (-8, 0, 0), (2, 0, 0), ((-100, 0, 8), (-40, 0, 0), (0, 0, 0), -14), ((-100, 0, -8), (-36, 0, 0), (0, 0, 0), 14), (-18, 34, -16), (-10, 26, -16))
    pose(arm, 15, (0, 0.04, 0.09), (0, 0, 0), (-13, 0, 0), (-16, 0, 0), (12, 0, 0), ((-168, 0, 12), (-46, 0, 0), (0, 0, 0), -22), ((-168, 0, -12), (-40, 0, 0), (0, 0, 0), 22), (6, 4, -10), (4, 6, -10))
    pose(arm, 17, (0, 0.02, 0.0), (0, 0, 0), (4, 0, 0), (0, 0, 0), (2, 0, 0), ((-140, 0, 12), (-22, 0, 0), (0, 0, 0), -14), ((-140, 0, -12), (-20, 0, 0), (0, 0, 0), 14), (-18, 20, -2), (0, 14, -14))
    pose(arm, 20, (0, -0.24, -0.12), (0, 0, 0), (34, 0, 0), (26, 0, 0), (-30, 0, 0), ((-62, 0, 14), (-6, 0, 0), (-14, 0, 0), 4), ((-62, 0, -14), (-6, 0, 0), (-14, 0, 0), -4), (-58, 66, -8), (-20, 62, -40))
    pose(arm, 25, (0, -0.25, -0.12), (0, 0, 0), (36, 0, 0), (27, 0, 0), (-28, 0, 0), ((-60, 0, 14), (-9, 0, 0), (-14, 0, 0), 4), ((-60, 0, -14), (-9, 0, 0), (-14, 0, 0), -4), (-59, 68, -9), (-21, 64, -41))
    pose(arm, 40, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), *rest, (-6, 12, -6), (-6, 12, -6))


@bc.hit(17)
def swing_keys(arm):
    """The column's capital swung round from behind the right shoulder."""
    L0, R0 = ((-4, 0, -6), (-16, 0, 0), (0, 0, 0), 0), ((-2, 0, 6), (-14, 0, 0), (0, 0, 0), 0)
    pose(arm, 1, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), L0, R0, (-6, 12, -6), (-6, 12, -6))
    pose(arm, 11, (-0.05, -0.08, 0.03), (0, -22, 0), (4, -14, 0), (2, -26, -4), (-4, 40, 0), ((-46, 0, -18), (-50, 0, 0), (0, 0, 0), 0), ((40, 0, 72), (-34, 0, 0), (0, 0, 0), 12), (-20, 30, -10), (2, 26, -26))
    pose(arm, 14, (0, -0.06, -0.02), (0, -4, 0), (8, -2, 0), (6, -4, 0), (-8, 10, 0), ((-20, 0, -30), (-46, 0, 0), (0, 0, 0), 0), ((-20, 0, 80), (-22, 0, 0), (0, 0, 0), 10), (-24, 32, -8), (-2, 28, -22))
    pose(arm, 17, (0.04, -0.10, -0.08), (0, 20, 0), (12, 14, 0), (10, 26, 4), (-12, -30, 0), ((24, 0, -36), (-40, 0, 0), (0, 0, 0), 0), ((-84, 0, 48), (-10, 0, 0), (0, 0, 0), 0), (-36, 42, -4), (10, 26, -30))
    pose(arm, 22, (0.05, -0.12, -0.08), (0, 30, 0), (14, 20, 0), (10, 36, 6), (-12, -44, 0), ((32, 0, -34), (-36, 0, 0), (0, 0, 0), 0), ((-96, 0, 0), (-30, 0, 0), (0, 0, 0), -10), (-38, 46, -6), (14, 26, -32))
    pose(arm, 38, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), L0, R0, (-6, 12, -6), (-6, 12, -6))


@bc.hit(26)
def quake_keys(arm):
    """Draws itself up, arms wide, and stamps: the ground answers."""
    L0, R0 = ((-4, 0, -6), (-16, 0, 0), (0, 0, 0), 0), ((-2, 0, 6), (-14, 0, 0), (0, 0, 0), 0)
    pose(arm, 1, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), L0, R0, (-6, 12, -6), (-6, 12, -6))
    pose(arm, 9, (0, -0.14, -0.02), (0, 0, 0), (18, 0, 0), (16, 0, 0), (-22, 0, 0), ((-30, 0, 20), (-70, 0, 0), (0, 0, 0), 0), ((-30, 0, -20), (-70, 0, 0), (0, 0, 0), 0), (-34, 50, -16), (-34, 50, -16))
    pose(arm, 19, (-0.06, 0.05, 0.05), (0, 0, -6), (-14, 0, 0), (-18, 0, 0), (-14, 0, 0), ((-24, 0, -84), (-66, 0, 0), (0, 0, 0), -16), ((-24, 0, 84), (-60, 0, 0), (0, 0, 0), 16), (-78, 86, -10), (2, 6, -6))
    pose(arm, 22, (-0.05, 0.05, 0.03), (0, 0, -5), (-12, 0, 0), (-16, 0, 0), (-12, 0, 0), ((-28, 0, -88), (-64, 0, 0), (0, 0, 0), -16), ((-28, 0, 88), (-58, 0, 0), (0, 0, 0), 16), (-82, 84, -8), (2, 6, -6))
    pose(arm, 26, (0.02, -0.20, -0.06), (0, 0, 0), (22, 0, 0), (18, 0, 0), (-26, 0, 0), ((14, 0, -34), (-30, 0, 0), (0, 0, 0), 6), ((14, 0, 34), (-26, 0, 0), (0, 0, 0), -6), (-50, 62, -12), (-30, 58, -28))
    pose(arm, 32, (0.02, -0.21, -0.06), (0, 0, 0), (24, 0, 0), (19, 0, 0), (-26, 0, 0), ((16, 0, -32), (-32, 0, 0), (0, 0, 0), 6), ((16, 0, 32), (-28, 0, 0), (0, 0, 0), -6), (-51, 64, -13), (-31, 60, -29))
    pose(arm, 48, (0, 0, 0), (0, 0, 0), (4, 0, 0), (5, 0, 0), (-7, 0, 0), L0, R0, (-6, 12, -6), (-6, 12, -6))


def parts():
    M, J = mats(), rig()
    return M, J, trunk(M) + head(M) + shoulders(M) + limbs(J, M) + banner(M) + core(J, M)


def recipe_golem():
    R = {"hips": (0.20, 0.17), "spine": (0.18, 0.16), "chest": (0.28, 0.20), "neck": 0.10, "shoulder": 0.12, "elbow": 0.10, "wrist": 0.10, "hip": 0.14, "knee": 0.14, "ankle": 0.14, "toe": 0.08}
    M, J, P = parts()
    return J, R, M, P, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Hit": hit_keys, "Smash": smash_keys, "Combo2": swing_keys, "Combo3": quake_keys}


STUDY = {"all": lambda: parts()[2], "head": lambda: head(mats()), "trunk": lambda: (lambda M: trunk(M) + head(M))(mats())}
