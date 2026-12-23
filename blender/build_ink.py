"""Ink-wash wuxia style (水墨武俠) - original character 「墨白」 Mo Bai, a wandering swordsman.

Modelled in an ink palette (paper white, wash greys, ink black, one red accent) so it reads even in PBR;
the full look comes from the real-time ink shader (site/js/viewer.js, setShading('ink')): luminance ->
three ink tones, red accents preserved, paper grain, thick brush outlines on a paper background.

Both heroes (Mo Bai and Qing Lian 青蓮, the lady with the umbrella) are built from the same organic parts: ink_parts.py
(head, jacket with wide sleeves, pleated skirts, hands, locks of hair, on the distance fields of sdf.py) and pictures
painted by ink_brush.py (bamboo and a seal on his robe, lotus on her skirt, plum on the umbrella).

Usage: blender -b --factory-startup -P blender/build_ink.py -- --char mobai --out assets/models/ink/mobai.glb
"""
from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_character as bc  # noqa: E402
import anime_parts as ap  # noqa: E402
import ink_brush  # noqa: E402
import ink_parts as ip  # noqa: E402
from build_anime import strand  # noqa: E402
from build_character import (build_body, cyl_between, ellipsoid, key_loc, key_rot, make_mat,  # noqa: E402
                             mirror_joints, rounded_box, set_mat, shade, solidify, torus)

bc.STYLE.update(gradient=(0.95, 1.03), ao_in_albedo=0.25, normal_map=False, coat=0.0)


def smooth_path(pts, n):
    """n + 1 points evenly along a Catmull-Rom curve through pts (three-point ribbons bend like cardboard)."""
    P = [Vector(p) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for s in range(16):
            t = s / 16
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    L = [0.0]
    for p, q in zip(out, out[1:]):
        L.append(L[-1] + (q - p).length)
    res, j = [], 0
    for i in range(n + 1):
        s = L[-1] * i / n
        while j < len(L) - 2 and L[j + 1] < s:
            j += 1
        res.append(out[j].lerp(out[j + 1], min(1.0, max(0.0, (s - L[j]) / max(1e-9, L[j + 1] - L[j])))))
    return res


# ----------------------------------------------------------------------------------------
# 墨白 Mo Bai - wandering swordsman
# ----------------------------------------------------------------------------------------

# long, level eyes under straight brows that rise to the temple
MOBAI_EYES = dict(x=0.156, z=-0.020, w=0.094, up=0.034, low=0.019, tilt=0.028, gaze=-0.004, iris=0.041, lash=0.017, wing=0.022,
                  brow=[(0.055, 0.070), (0.110, 0.087), (0.180, 0.110), (0.250, 0.122), (0.305, 0.108)], brow_w=[0.013, 0.023, 0.024, 0.015, 0.003])


def mobai_mats(H=1.85):
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **k)                      # noqa: E731
    return dict(
        skin=m("skin", "#EBD3BD", 0.6, noise=0.015), white=m("white", "#F4F1EA", 0.75, noise=0.04, noise_scale=8), coat=m("coat", "#F1EDE4", 0.75, noise=0.04, noise_scale=8),
        grey=m("grey", "#D6D1C8", 0.75, noise=0.05, noise_scale=8), wash=m("wash", "#8F8B84", 0.7, noise=0.05), dark=m("dark", "#2A2A2C", 0.6, noise=0.04),
        ink=m("ink", "#141416", 0.5, noise=0.03), sheen=m("sheen", "#6C6A67", 0.5, noise=0.05), red=m("red", "#B8322A", 0.5, noise=0.03), jade=m("jade", "#7FB59A", 0.25, noise=0.03),
        steel=m("steel", "#D4DAE0", 0.25, metal=0.9, noise=0.03, edge=0.3), silver=m("silver", "#C9CDD2", 0.3, metal=0.8, noise=0.03, edge=0.3),
        bronze=m("bronze", "#8A6A3A", 0.4, metal=0.8, noise=0.05, edge=0.25),
        lip=m("lip", "#B0746A", 0.5, noise=0.0), lip_dark=m("lip_dark", "#63382F", 0.5, noise=0.0), eye_white=m("eye_white", "#F4F0E8", 0.4, noise=0.0),
        iris=m("iris", "#2E2523", 0.3, noise=0.0), fold=m("fold", "#8A6E62", 0.7, noise=0.0))


def mobai_rig():
    """At rest both arms are bent, forearms forward and down, so that the sleeves' bags hang free of them."""
    return mirror_joints({
        "hips": (0, 0, 0.98), "spine": (0, 0, 1.12), "chest": (0, 0, 1.3),
        "neck": (0, 0.004, 1.475), "head": (0, 0, 1.52), "head_top": (0, 0, 1.8),
        "shoulder.L": (0.170, 0, 1.425), "elbow.L": (0.312, 0.028, 1.184),
        "wrist.L": (0.394, -0.128, 1.002), "hand_end.L": (0.418, -0.182, 0.944),
        "hip.L": (0.09, 0, 0.93), "knee.L": (0.1, -0.015, 0.52),
        "ankle.L": (0.105, 0.015, 0.09), "toe.L": (0.105, -0.12, 0.03),
    })


def mobai_body():
    """The figure under the robe: a long flat trunk, square shoulders."""
    return ip.blend(0.05, ip.egg((0, 0.006, 1.285), (0.142, 0.094, 0.180)), ip.egg((0, 0.002, 1.090), (0.126, 0.090, 0.150)), ip.mirrored(ip.egg((0.062, -0.046, 1.340), (0.066, 0.046, 0.058))),
                    ip.mirrored(ip.tube([(0.030, 0.020, 1.466, 0.034), (0.085, 0.014, 1.448, 0.038), (0.150, 0.004, 1.420, 0.045)])))


def mobai_head(M):
    head = ip.Head((0, -0.006, 1.632), 0.243, (0, 0.018, 1.440), 0.043, fem=0.0, chest=ip.grow(mobai_body(), -0.007))
    parts = [(head.skin(M["skin"], 1.345, 5.0, tris=7600), "skinned")]
    parts += ip.eyes(head, M, MOBAI_EYES)
    parts += ip.lips(head, M["lip"], M["lip_dark"], w=0.068, up=0.011, low=0.015)
    parts += [ip.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    return head, parts


def mobai_jacket(J, M):
    """White robe top with wide sleeves dyed black toward the hem, a black collar crossed left over right over a white one."""
    jacket = ip.Jacket(J, mobai_body(), dict(r=(0.047, 0.050, 0.046), past=0.026, drop=0.34, back=0.70, start=0.60, thick=0.034, hang=(0.030, 0.150)))

    def neck(P):
        v = (np.abs(P[:, 0]) < np.interp(P[:, 2], [1.352, 1.376, 1.440, 1.462], [0.0, 0.012, 0.052, 0.060])) & (P[:, 1] < -0.03) & (P[:, 2] > 1.352)
        return v | ((np.hypot(P[:, 0] / 0.060, (P[:, 1] - 0.000) / 0.074) < 1) & (P[:, 2] > 1.40))
    jacket.chains()
    top = jacket.build("jacket", M["white"], M["wash"], 1.045, neck, step_mm=9.0, tris=7000)
    Q = ip.sdf.points(top)
    deep = np.zeros(len(Q))
    for a in jacket.arms.values():                       # the sleeves stood in ink up to the forearm
        on = ip.step(a["sx"] * Q[:, 0], 0.19, 0.24)
        deep = np.maximum(deep, on * ip.step(a["cuff"].z - Q[:, 2], 0.03, 0.30))
    ip.wash(top, deep)
    half = [(0.054, -0.062, 1.440), (0.062, 0.0, 1.462), (0.043, 0.058, 1.472), (0.0, 0.072, 1.475)]
    ring = half + [(-x, y, z) for x, y, z in half[-2::-1]]
    path = smooth_path([(-0.004, -0.13, 1.360), (-0.016, -0.13, 1.380)] + ring[::-1] + [(0.012, -0.13, 1.378), (-0.030, -0.13, 1.300), (-0.074, -0.13, 1.200), (-0.098, -0.12, 1.120)], 72)
    lift = np.interp(np.linspace(0, 1, 73), [0, 0.12, 0.5, 1], [0.0005, 0.002, 0.003, 0.0045])
    collar = [ip.band("collar", jacket.field, path, 0.034, M["dark"], lift=lift, thick=0.004),
              ip.band("collar_red", jacket.field, [p + Vector((0, 0, 0.026)) if p.z < 1.43 else p + Vector((0, 0, 0.016)) for p in path[5:]], 0.013, M["red"], lift=lift[5:] - 0.0012, thick=0.002, across=2)]
    out = [(top, "skinned")] + [(o, "skinned") for o in collar]
    for o, _ in out:
        P = ip.skin_points(o)
        W = jacket.weights(P, low=(1.26, 1.15))
        k = ip.step(-P[:, 2], -1.12, -1.05)
        W["hips"], W["spine"] = W["spine"] * k, W["spine"] * (1 - k)
        ip.sdf.skin(o, W)
    return jacket, out


SWORD_R, SWORD_DIR = Vector((-0.424, -0.180, 0.943)), Vector((-0.20, -0.84, -0.50))                                  # grip, and the way the blade points
SHEATH_L, SHEATH_DIR = Vector((0.424, -0.180, 0.943)), Vector((0.16, 0.86, -0.49))                                   # where the left hand holds the scabbard, toward its tip


def mobai_hands(J, M):
    return [(ip.fist("hand.R", J["wrist.R"], SWORD_R, SWORD_DIR, -1, M["skin"], r=0.014, size=1.12), "hand.R"),
            (ip.fist("hand.L", J["wrist.L"], SHEATH_L, -SHEATH_DIR, 1, M["skin"], r=0.017, size=1.12), "hand.L")]


def turned(objs, at, d, hint=(0, 0, 1)):
    """Parts modelled along +Z at the origin, put at `at` with their Z along d."""
    m = Matrix.Translation(Vector(at)) @ _frame(d, hint).to_matrix().to_4x4()
    for o in objs:
        o.data.transform(m)
    return objs


def jian(M, blade=0.78):
    """A straight sword along +Z, the hand at the origin: flat grip bound in cord, winged guard, a blade with a ridge, a red tassel."""
    grip = ip.sdf.mesh("grip", lambda P: ip.egg((0, 0, 0), (0.0150, 0.0115, 9.0))(P) * 1.0 + 0.0009 * np.sin(P[:, 2] / 0.0021), (-0.022, -0.018, -0.078), (0.022, 0.018, 0.062), 0.0028, M["ink"], rounds=2, tris=1200)
    guard = ip.sdf.mesh("guard", ip.blend(0.008, ip.egg((0, 0, 0.068), (0.026, 0.017, 0.013)), ip.mirrored(ip.cone((0.012, 0, 0.066), (0.050, 0, 0.082), 0.011, 0.006))), (-0.07, -0.03, 0.04), (0.07, 0.03, 0.11), 0.0035, M["silver"], tris=700)
    pommel = ip.sdf.mesh("pommel", ip.blend(0.006, ip.egg((0, 0, -0.086), (0.021, 0.014, 0.012)), ip.egg((0, 0, -0.072), (0.013, 0.011, 0.010))), (-0.03, -0.03, -0.11), (0.03, 0.03, -0.05), 0.0035, M["silver"], tris=400)
    rows = []
    for k in range(13):                                  # diamond section, narrowing evenly, a point like a leaf
        u = k / 12
        z = 0.076 + blade * u
        w = 0.0175 * (1 - 0.28 * u) * (1.0 if u < 0.92 else max(0.02, (1 - u) / 0.08) ** 0.6)
        h = 0.0042 * (1 - 0.35 * u) * (1.0 if u < 0.95 else 0.45)
        rows.append([(w, 0, z), (0, h, z), (-w, 0, z), (0, -h, z)])
    steel = ip.grid_mesh("blade", rows, M["steel"], closed=True)
    shade(steel, True, 20)
    cord = strand("tassel_cord", [(0, 0, -0.094, 0.0028), (0.003, 0.004, -0.112, 0.0028), (0.006, 0.012, -0.124, 0.0028)], M["red"])
    return [grip, guard, pommel, steel, cord]


def scabbard(M, ln=0.80):
    """Along +Z from its mouth at z = -0.05: black lacquer, silver bands."""
    body = ip.sdf.mesh("scabbard", lambda P: np.maximum(ip.egg((0, 0, 0), (0.0215, 0.0130, 60.0))(P), np.abs(P[:, 2] - (ln / 2 - 0.05)) - ln / 2), (-0.03, -0.02, -0.07), (0.03, 0.02, ln), 0.006, M["ink"], rounds=2, tris=700)
    out = [body]
    for i, (z, w, g) in enumerate(((-0.044, 0.016, 1.10), (0.085, 0.010, 1.10), (0.27, 0.010, 1.10), (ln - 0.075, 0.034, 1.12))):
        out.append(ip.sdf.mesh(f"scab_band{i}", lambda P, z=z, w=w, g=g: np.maximum(ip.egg((0, 0, 0), (0.0215 * g, 0.0130 * g + 0.0006, 60.0))(P), np.abs(P[:, 2] - z) - w / 2),
                               (-0.03, -0.022, z - w / 2 - 0.008), (0.03, 0.022, z + w / 2 + 0.008), 0.004, M["silver"], rounds=2, tris=260))
    return out


def mobai_hair(head, jacket, skirt, M):
    """Everything combed up into a silver crown on the crown of the head, a long ponytail and two ribbons falling from it."""
    h, c = head.h, Vector(head.c)
    H = np.array(c)
    scalp = ip.grow(head.face, 0.0075)
    apex = np.array([0, 0.170, 0.500])                   # where it is all tied (fractions of h)

    def grooved(P):
        q = P - (H + apex * h)
        return scalp(P) - 0.0012 * np.sin(np.arctan2(q[:, 0], q[:, 1]) * 40) * ip.step(np.linalg.norm(q, axis=1), 0.04, 0.09)
    hx, hz = [0, 0.09, 0.17, 0.235, 0.285, 0.33, 0.36], [0.330, 0.338, 0.318, 0.215, 0.110, 0.030, -0.03]                    # a man's hairline: higher at the temples

    def hairline(P):
        x, y, z = np.abs(P[:, 0] - c.x) / h, (P[:, 1] - c.y) / h, (P[:, 2] - c.z) / h
        ear = np.interp(y, [-0.13, -0.10, -0.03, 0.005, 0.05, 0.14, 0.19], [0.20, -0.10, -0.13, 0.02, 0.055, 0.045, -0.235])                    # sideburns, round the ear, down the nape
        return np.where(y < -0.115, z > np.interp(x, hx, hz), z > ear)
    cap = ip.sdf.mesh("hair_cap", grooved, c - Vector((0.45, 0.5, 0.4)) * h, c + Vector((0.45, 0.55, 0.6)) * h, 0.0045, M["ink"], keep=hairline, tris=3200)
    parts = [(cap, "head")]
    rng = np.random.default_rng(4)
    # locks from the hairline all round, up over the skull to the tie
    starts = [(0.030, -0.365, 0.322), (0.105, -0.350, 0.328), (0.185, -0.315, 0.290), (0.245, -0.255, 0.195), (0.292, -0.170, 0.095), (0.318, -0.062, -0.075), (0.338, 0.075, 0.066),
              (0.322, 0.205, -0.060), (0.270, 0.310, -0.120), (0.185, 0.385, -0.150), (0.090, 0.425, -0.185)]
    for sx in (-1, 1):
        for k, s0 in enumerate(starts):
            s0 = np.array(s0)
            mid = s0 * 0.45 + apex * 0.55 + np.array([0.10 * s0[0] / 0.33, 0.06 * np.sign(s0[1] - 0.05), 0.10])
            near = s0 * 0.12 + apex * 0.88
            P = on_head(scalp, head, np.array([s0, s0 * 0.75 + mid * 0.25, mid, near, apex + (0, 0, 0.01)]) * (sx, 1, 1), 0.0014 + 0.0013 * (k % 2), 16)
            n = ip.sdf.normals(scalp, P)
            w = 0.027 if k < 8 else 0.030
            parts.append((ip.clump(f"comb{sx}{k}", P, n, [(0.72 if k < 4 else 0.30) * w, 0.95 * w, w, 0.9 * w, 0.6 * w, 0.35 * w], [0.0006, 0.0045, 0.0072, 0.0072, 0.006, 0.004], M["ink"], across=4), "head"))
            if k in (1, 3, 5, 8):
                Q = on_head(scalp, head, np.array([s0 * 0.8 + mid * 0.2, mid, near]) * (sx, 1, 1) + (0.012 * sx, 0, 0), 0.0082, 10)[1:-2]
                parts.append((ip.clump(f"sheen{sx}{k}", Q, ip.sdf.normals(scalp, Q), [0.0, 0.0028, 0.0034, 0.0], 0.0013, M["sheen"], across=2), "head"))
    # loose locks before the ears, down to the collarbones, and a wisp over the brow
    cloth = lambda P: np.minimum(jacket.field(P), skirt.field(P))                    # noqa: E731
    for sx, s in ((-1, "R"), (1, "L")):
        top = on_head(scalp, head, np.array([(0.170, -0.330, 0.330), (0.262, -0.262, 0.205), (0.318, -0.190, 0.050), (0.322, -0.185, -0.110)]) * (sx, 1, 1), 0.005, 12)
        for k, (dx, end, w) in enumerate(((0.0, 1.335, 0.0165), (0.012, 1.400, 0.0085))):
            hang = np.array([(0.079, -0.056, 1.540), (0.078 + dx, -0.074, 1.480), (0.082 + dx, -0.104, 0.5 * (1.48 + end)), (0.080 + dx, -0.122, end)]) * (sx, 1, 1)
            P = ip.push_out(cloth, ip.smooth(np.concatenate([top[: -1 - k], hang]), 26), 0.010 + 0.003 * k)
            P = ip.smooth(P[::3], 24)
            n = np.array([(0.6 * sx, -1, 0.0)] * len(P)) * 0.6 + 0.4 * np.clip(ip.sdf.normals(scalp, P), -1, 1)
            if k == 0:
                bc.spring(f"lock{s}", ip.smooth(P[P[:, 2] < c.z - 0.10 * h], 4), "head")
            parts.append((ip.clump(f"lock{s}{k}", P, n, [0.004, 0.55 * w, w, w, 0.85 * w, 0.5 * w, 0.0], [0.003, 0.0055, 0.007, 0.0065, 0.005, 0.0], M["ink"], across=4), f"spring:lock{s}"))
    wisp = on_head(scalp, head, np.array([(0.075, -0.360, 0.345), (0.120, -0.395, 0.260), (0.142, -0.420, 0.150), (0.120, -0.440, 0.060)]), 0.007, 12)
    parts.append((ip.clump("wisp", wisp, np.array([(0.2, -1, 0)] * len(wisp)), [0.003, 0.007, 0.0065, 0.0], [0.002, 0.004, 0.0035, 0.0], M["ink"], across=4), "head"))

    # the crown: a silver cuff round the knot with a leaf in front, a jade pin through it
    A = H + apex * h
    up = Vector((0, 0.28, 0.96)).normalized()
    side = Vector((1, 0, 0))
    fwd = up.cross(side)
    base = Vector(A) + up * 0.002
    rows = []
    for j in range(5):
        v = j / 4
        rows.append([base + up * (0.044 * v * (1.0 + 0.55 * max(0.0, -math.sin(a)) ** 3)) + side * (math.cos(a) * (0.030 + 0.005 * v)) + fwd * (math.sin(a) * (0.028 + 0.005 * v)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)])
    cuff = ip.grid_mesh("crown", rows, M["silver"], closed=True)
    if sum((q.center - base).dot(q.normal) for q in cuff.data.polygons) < 0:
        cuff.data.flip_normals()
    solidify(cuff, 0.0032)
    bc.apply_modifiers(cuff)
    shade(cuff, True, 40)
    parts += [(cuff, "head"), (torus("crown_ring", base + up * 0.004, 0.0315, 0.0036, M["silver"], rot=Vector((0, 0, 1)).rotation_difference(up).to_euler()), "head"),
              (ellipsoid("topknot", base + up * 0.030, (0.027, 0.026, 0.026), M["ink"], 18, 10), "head"),
              (ellipsoid("crown_jade", base + up * 0.030 - fwd * -0.0 + Vector((0, -0.034, 0.002)), (0.0075, 0.005, 0.0095), M["jade"], 12, 8), "head"),
              (cyl_between("hairpin", base + up * 0.026 - side * 0.090, base + up * 0.030 + side * 0.085, 0.0040, 0.0030, M["jade"], 8), "head"),
              (ellipsoid("hairpin_bead", base + up * 0.026 - side * 0.094, (0.0095, 0.0085, 0.0085), M["jade"], 10, 8), "head")]
    # the ponytail springs up and back out of it and falls to the waist
    root = np.array(base + up * 0.046)

    def fall(x, back, end):
        """One lock of it: x its place across, back its place from the head outward."""
        return ip.smooth([root + (0.10 * x, -0.004, -0.004), root + (0.30 * x, 0.024 + 0.3 * back, 0.030 + 0.5 * back), root + (0.75 * x, 0.072 + 0.8 * back, 0.012 + 0.6 * back),
                          (x, 0.176 + back, 1.690), (1.10 * x, 0.196 + back, 1.560), (1.10 * x, 0.176 + back, 1.400), (0.92 * x, 0.158 + back, 1.240), (0.66 * x, 0.152 + 0.8 * back, 1.100 + 0.5 * (end - 1.02)),
                          (0.36 * x, 0.150 + 0.5 * back, end)], 30)
    names = []
    for k, x in enumerate((-0.030, 0.0, 0.030)):
        P = fall(x, 0.012, 1.02)
        names.append(f"hairTail{'ABC'[k]}")
        bc.spring(names[-1], ip.smooth(P[7:], 6), "head")
    tail = "spring:" + ",".join(names)
    for layer, (count, back, w) in enumerate(((6, 0.0, 0.036), (6, 0.014, 0.030), (4, 0.026, 0.025))):
        for k in range(count):
            x = (-0.046 + 0.092 * k / (count - 1)) * (1 - 0.18 * layer) + rng.uniform(-0.003, 0.003)
            P = fall(x, back + 0.004 * (k % 2) - 0.10 * abs(x), 1.02 + 1.6 * abs(x) + rng.uniform(-0.05, 0.05))
            P[:, 0] += 0.010 * np.sin(np.linspace(0, 4.6, len(P))) + np.sin(np.linspace(0, 1, len(P)) * rng.uniform(4, 7) + rng.uniform(0, 6)) * np.linspace(0, 0.008, len(P))
            t = np.gradient(P, axis=0)
            n = np.stack([np.full(len(P), 9 * x), -t[:, 2] / np.linalg.norm(t, axis=1), t[:, 1] / np.linalg.norm(t, axis=1)], axis=1)                                   # square to it, away from the head
            parts.append((ip.clump(f"tail{layer}{k}", P, n, [0.35 * w, 0.85 * w, w, w, 0.90 * w, 0.68 * w, 0.40 * w, 0.0], [0.006, 0.0095, 0.011, 0.011, 0.0095, 0.0065, 0.0], M["ink"], across=4), tail))
            if layer == 2 and k in (0, 2):
                Q = P[4:-5] + n[4:-5] / np.linalg.norm(n[4:-5], axis=1, keepdims=True) * 0.0108
                parts.append((ip.clump(f"tail_sheen{k}", Q, n[4:-5], [0.0, 0.0034, 0.0040, 0.0026, 0.0], 0.0014, M["sheen"], across=2), tail))
    for sx, s in ((-1, "R"), (1, "L")):                  # ribbons tied under the crown
        P = ip.smooth([base + Vector(v) for v in ((0.022 * sx, 0.026, 0.006), (0.046 * sx, 0.062, 0.010), (0.068 * sx, 0.098, -0.060), (0.078 * sx, 0.112, -0.220), (0.082 * sx, 0.106, -0.420), (0.088 * sx, 0.110, -0.640 - 0.05 * sx))], 26)
        P = ip.push_out(cloth, P, 0.016)
        o = ip.strip(f"ribbon{s}", P, (1, 0.35 * sx, 0), [0.010, 0.020, 0.024, 0.026, 0.028], M["grey"], thick=0.002)
        ip.wash(o, ip.step(-ip.sdf.points(o)[:, 2], -1.40, -1.12))
        parts.append((o, bc.spring(f"scarfRibbon{s}", ip.smooth(P[3:], 6), "head")))
    return parts


def mobai_robe(J, jacket, M):
    """The robe below the belt: an outer coat open in front with ink bamboo round it, a white one inside; belt, pendant, boots."""
    bc.COLLIDER.update(scale=2.05, inside=True, foot=0.10, shin=0.094)                    # the legs stay inside at a run (cap_in_ capsules, dense chains)
    chains = bc.radial_springs("robe", 0.90, 0.115, 0.165, 0.320, n=16, segs=5, parent="hips", yscale=0.85)
    under = ip.Skirt(1.075, 0.105, 0.122, 0.314, pleats=18, amp=0.007)
    over = ip.Skirt(1.085, 0.165, 0.133, 0.312, pleats=14, amp=0.009, fold_z=0.115, opening=lambda k: 1.5 + 15.0 * k ** 1.2)
    parts = []
    o = under.build("robe_inner", M["grey"], M["wash"], cols=132, rows=16, hidden=(30, 0.40))
    o["texel"] = 0.6
    parts.append((ip.wash(o, 0.55 * ip.step(-ip.sdf.points(o)[:, 2], -0.40, -0.12)), chains))
    o = over.build("robe_outer", M["coat"], M["wash"], cols=144, rows=16, under=jacket.body)
    Q = ip.sdf.points(o)
    ip.wash(o, ip.step(-Q[:, 2], -0.50, -0.16))
    around = (np.arctan2(Q[:, 1], Q[:, 0]) + math.pi / 2) % (2 * math.pi) / (2 * math.pi)
    ip.paint_at(o, np.stack([around, (Q[:, 2] - 0.165) / 0.90], axis=1))
    o["texel"] = 1.35
    parts.append((o, chains))

    waist = lambda P: smin2(over.field(P), jacket.body(P) - 0.008)                   # noqa: E731
    ring = [over.point(a, 1.072, 0.006) for a in np.linspace(-math.pi / 2, 1.5 * math.pi, 73)]
    parts.append((ip.band("belt", waist, ring, 0.068, M["ink"], lift=0.0055, thick=0.0045, across=5, closed=True), "hips"))
    for k, dz in enumerate((0.0235, -0.0235)):
        parts.append((ip.band(f"belt_line{k}", waist, [p + Vector((0, 0, dz)) for p in ring], 0.0055, M["red"], lift=0.0105, thick=0.002, across=2, closed=True), "hips"))
    front = lambda x, z: Vector(ip.sdf.cast(waist, [(x, -0.3, z)], (0, 1, 0))[0][0])                                     # noqa: E731
    parts.append((rounded_box("buckle", front(0, 1.072) + Vector((0, -0.013, 0)), (0.021, 0.0045, 0.023), M["silver"], 0.006, 3), "hips"))
    parts.append((ellipsoid("buckle_jade", front(0, 1.072) + Vector((0, -0.018, 0)), (0.0115, 0.0045, 0.013), M["jade"], 14, 10), "hips"))
    for k, (deg, fan, ln) in enumerate(((13, 2.0, 0.60), (19, 4.5, 0.50))):           # the belt's ends lie on the robe and move with its cloth
        P = [over.point(math.radians(-90 + deg + fan * u), 1.045 - (ln - 0.02) * u, 0.012 + 0.004 * k + 0.005 * u) for u in np.linspace(0, 1, 17)]
        a = math.radians(-90 + deg)
        parts.append((ip.strip(f"belt_tail{k}", P, (-math.sin(a), math.cos(a), 0), [0.028, 0.034, 0.036, 0.038], M["ink"], thick=0.003), chains))
    # a jade ring and a red tassel at his right hip
    p = [over.point(math.radians(-90 - 24), z, 0.016) for z in (1.040, 0.975, 0.950, 0.925, 0.905, 0.760)]
    a = math.radians(-90 - 24)
    parts += [(cyl_between("pendant_cord", p[0], p[1], 0.0022, 0.0022, M["red"], 6), chains),
              (torus("pendant", p[2], 0.018, 0.0062, M["jade"], rot=_frame(Vector((math.cos(a), math.sin(a), 0.1)), (0, 0, 1))), chains),
              (strand("pendant_tassel", [(*p[3], 0.003), (*p[4], 0.0085), (*p[4].lerp(p[5], 0.5), 0.0105), (*p[5], 0.007)], M["red"]), chains)]
    for s in ("L", "R"):                                 # the robe as the sleeves and ribbons feel it
        hip, kn, an = (J[f"{j}.{s}"] for j in ("hip", "knee", "ankle"))
        bc.COLLIDER["extra"] += [(f"softSkirtUp{s}_onlyscarf_onlysleeve", f"thigh.{s}", hip, kn, 0.17)]
        kn, an = Vector(kn), Vector(an)
        parts.append((ip.sdf.mesh(f"boot.{s}", ip.blend(0.03, ip.cone(kn + Vector((0, 0.004, -0.10)), an + Vector((0, 0.004, 0.03)), 0.058, 0.043), ip.cone(an + Vector((0, 0.004, 0.03)), an + Vector((0, 0.002, -0.03)), 0.043, 0.041)),
                                  (kn.x - 0.09, -0.12, 0.05), (kn.x + 0.09, 0.12, kn.z - 0.03), 0.008, M["ink"], tris=700), f"shin.{s}"))
    bc.COLLIDER["extra"] += [("softSkirt_onlyscarf_onlysleeve", "hips", (0, 0, 1.00), (0, 0.02, 0.45), 0.20), ("softBack_onlyhair_onlyscarf", "spine", (0, 0, 1.38), (0, 0.01, 1.05), 0.120)]
    return over, parts


def recipe_mobai():
    H = 1.85
    J = mobai_rig()
    R = {"hips": (0.13, 0.1), "spine": (0.085, 0.065), "chest": (0.09, 0.065), "neck": 0.02, "shoulder": 0.018, "elbow": 0.016, "wrist": 0.013,
         "hip": 0.058, "knee": 0.045, "ankle": 0.028, "toe": 0.016}                      # (nothing of the body shows above the belt)
    M = mobai_mats(H)
    ip.painted([M["coat"]], ink_brush.bamboo_grove())
    ip.dip(M["coat"], "#343335")
    ip.dip(M["white"], "#343335")
    ip.dip(M["grey"], "#4E4C4A")
    parts = [(build_body(J, R, M["white"]), None)]
    head, p = mobai_head(M)
    parts += p
    jacket, p = mobai_jacket(J, M)
    parts += p
    robe, p = mobai_robe(J, jacket, M)
    parts += p
    parts += mobai_hair(head, jacket, robe, M)
    parts += mobai_hands(J, M)
    parts += [(shoe(J, s, M), f"foot.{s}") for s in ("L", "R")]
    parts += [(o, "hand.R") for o in turned(jian(M), SWORD_R, SWORD_DIR, (1, 0, 0))]
    end = SWORD_R - SWORD_DIR.normalized() * 0.122
    P = ip.smooth([end, end + Vector((0.0, 0.004, -0.030)), end + Vector((0.0, 0.008, -0.090)), end + Vector((0.0, 0.010, -0.165))], 12)
    parts.append((ip.clump("tassel", P, np.array([(-1.0, 0.1, 0)] * len(P)), [0.008, 0.019, 0.022, 0.024, 0.020], [0.006, 0.010, 0.011, 0.011, 0.007], M["red"], across=5), bc.spring("scarfTassel", ip.smooth(P, 3), "hand.R")))
    parts += [(o, "hand.L") for o in turned(scabbard(M), SHEATH_L, SHEATH_DIR, (1, 0, 0))]
    clips = {"Idle": mobai_idle_keys, "Walk": mobai_walk_keys, "Run": mobai_run_keys, "Jump": mobai_jump_keys, "Wave": mobai_wave_keys, "Hit": mobai_hit_keys, "Slash": mobai_slash_keys, "Combo2": mobai_rise_keys, "Combo3": mobai_flight_keys}
    return J, R, M, parts, H, clips


def _arm(arm, side, f, ux, uz, fx, hx=0.0, uy=0.0, hz=0.0):
    P, sx = arm.pose.bones, 1 if side == "L" else -1
    key_rot(P[f"upper_arm.{side}"], f, x=ux, y=uy * sx, z=uz * sx)                       # (uz > 0: toward the body)
    key_rot(P[f"forearm.{side}"], f, x=fx)
    key_rot(P[f"hand.{side}"], f, x=hx, z=hz * sx)


def mobai_idle_keys(arm):
    """Weight on one leg, the sword low and out, the scabbard held back."""
    P = arm.pose.bones
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        key_loc(P["hips"], f, (0, -0.012 * k, 0))
        key_rot(P["hips"], f, y=-6)
        key_rot(P["spine"], f, x=-1.0, y=-3)
        key_rot(P["chest"], f, x=-2.0 * k, y=-4)
        key_rot(P["head"], f, x=1.5 + 1.2 * k, y=11, z=-1.5)
        _arm(arm, "R", f, -4 - 1.5 * k, 7, 10 - 2 * k, 10)
        _arm(arm, "L", f, 9 + 1.0 * k, 9, 2 - 2 * k, 6)
        for s, a, b in (("R", -6, 9), ("L", 3, 3)):
            key_rot(P[f"thigh.{s}"], f, x=a)
            key_rot(P[f"shin.{s}"], f, x=b)
            key_rot(P[f"foot.{s}"], f, x=-a - b)


def mobai_walk_keys(arm):
    """The shared walk; the sword arm swings less, held away from the robe."""
    bc.walk_keys(arm)
    ip.still(arm, "L")
    ip.still(arm, "R")
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        _arm(arm, "R", f, 0 - 9 * s, 4, 9 - 5 * max(0.0, s), 8)
        _arm(arm, "L", f, 4 + 12 * s, 6, 4 - 7 * max(0.0, -s), 6)


def mobai_run_keys(arm):
    """Leaning into it, the blade trailing low behind him, the scabbard back."""
    bc.run_keys(arm)
    ip.still(arm, "L")
    ip.still(arm, "R")
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(ph)
        _arm(arm, "R", f, 38 - 5 * s, -10 - 2 * c, 20 + 3 * c, 40 + 3 * s)
        _arm(arm, "L", f, 20 + 14 * s, 0, -8 + 6 * c, -4)


def mobai_jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "L")
    ip.still(arm, "R")
    for f, (rx, rz, re, rh), (lx, lz, le) in ((1, (0, 5, 9, 8), (6, 8, 3)), (9, (30, -6, 8, 26), (26, 0, -4)), (13, (18, -36, 10, 26), (0, -28, 6)), (19, (20, -50, 8, 30), (-10, -44, 0)),
                                              (26, (8, -38, 8, 24), (-6, -34, 2)), (30, (-6, -10, -2, 14), (16, -8, -4)), (40, (0, 5, 9, 8), (6, 8, 3))):
        _arm(arm, "R", f, rx, rz, re, rh)
        _arm(arm, "L", f, lx, lz, le)


def mobai_hit_keys(arm):
    """Knocked half a step back, the scabbard arm up before him."""
    P, L = arm.pose.bones, bc._leg_len(arm)
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        key_rot(P["spine"], f, x=-10 * k, y=-5 * k)
        key_rot(P["chest"], f, x=-7 * k, y=-8 * k)
        key_rot(P["head"], f, x=-5 * k, y=6 * k, z=4 * k)
        _arm(arm, "R", f, 24 * k, 5 - 30 * k, 9 - 18 * k, 8)
        _arm(arm, "L", f, 6 - 44 * k, 8 + 10 * k, 3 - 56 * k)
        for s, a in (("L", -6), ("R", -14)):
            key_rot(P[f"thigh.{s}"], f, x=a * k)
            key_rot(P[f"shin.{s}"], f, x=20 * k)
        key_loc(P["hips"], f, (0, -0.05 * L * k, -0.06 * L * k))


def mobai_wave_keys(arm):
    """A swordsman's greeting: the blade raised upright before his face, then lowered with a nod."""
    P = arm.pose.bones
    for f, k, nod in ((1, 0.0, 0.0), (12, 1.0, 0.0), (24, 1.0, 1.0), (32, 1.0, 1.0), (40, 0.9, 0.2), (56, 0.0, 0.0)):
        key_rot(P["spine"], f, x=5 * nod)
        key_rot(P["chest"], f, x=5 * nod, y=5 * k)
        key_rot(P["head"], f, x=9 * nod, y=-3 * k)
        _arm(arm, "R", f, -4 - 6 * k, 7 - 7 * k, 10 - 61 * k, 10 - 52 * k, uy=60 * k, hz=-19 * k)
        _arm(arm, "L", f, 9, 9, 2, 6)


@bc.hit(15)  # the blade comes down across the front
def mobai_slash_keys(arm):
    """Drawn back over the shoulder, a step in, a cut from high right to low left that carries the whole body round."""
    P = arm.pose.bones
    #      f, body turn, lean, arm x, arm z, elbow, wrist, front leg, step
    seq = [(1, 0, 0, 0, 5, 9, 8, 0, 0), (7, -30, -6, -112, -34, -36, -20, -14, -0.01), (11, -34, -8, -134, -30, -44, -28, -20, -0.01), (15, 14, 14, -62, 18, 8, 16, -34, -0.07),
           (18, 34, 18, -26, 38, 12, 24, -36, -0.09), (25, 38, 14, -16, 40, 6, 20, -30, -0.07), (40, 0, 0, 0, 5, 9, 8, 0, 0)]
    for f, turn, lean, ax, az, el, wr, leg, dip in seq:
        key_loc(P["hips"], f, (0, dip, 0))
        key_rot(P["hips"], f, y=0.45 * turn, x=0.25 * lean)
        key_rot(P["spine"], f, y=0.35 * turn, x=0.40 * lean)
        key_rot(P["chest"], f, y=0.45 * turn, x=0.45 * lean)
        key_rot(P["head"], f, y=-0.85 * turn, x=-0.6 * lean)
        _arm(arm, "R", f, ax, az, el, wr)
        _arm(arm, "L", f, 6 + 0.6 * abs(turn), 8 - 0.5 * abs(turn), 3, 0)
        key_rot(P["thigh.R"], f, x=leg)
        key_rot(P["shin.R"], f, x=-0.9 * leg)
        key_rot(P["thigh.L"], f, x=-0.55 * leg)
        key_rot(P["shin.L"], f, x=-0.25 * leg)


def _robe_blow(arm, f, tn, ln, down, fwd, grip, way, hand, left, leg, air=0.0):
    """One key of a blow in a long robe: turn (+ left), lean, hips down and forward; what the right hand holds and which way it runs, as the chest sees
    them (None: as it rests); the left arm (upper arm x, z, forearm x[, hand x]); the front leg; feet off the ground."""
    P = arm.pose.bones
    key_loc(P["hips"], f, (0, -down, -fwd))
    key_rot(P["hips"], f, y=0.45 * tn, x=0.25 * ln)
    key_rot(P["spine"], f, y=0.35 * tn, x=0.40 * ln)
    key_rot(P["chest"], f, y=0.45 * tn, x=0.45 * ln)
    key_rot(P["head"], f, y=-0.95 * tn, x=-0.6 * ln)
    key_rot(P["thigh.L"], f, x=leg - 14 * air)
    key_rot(P["shin.L"], f, x=-0.9 * leg + 30 * air)
    key_rot(P["foot.L"], f, x=16 * air)
    key_rot(P["thigh.R"], f, x=-0.55 * leg + 10 * air)
    key_rot(P["shin.R"], f, x=-0.25 * leg + 16 * air)
    key_rot(P["foot.R"], f, x=30 * air)
    _arm(arm, "L", f, *left)
    if grip is None:
        _arm(arm, "R", f, *way)
    else:
        ap.take(arm, "R", hand, f, grip, way, (-0.70, 0.55, -0.35), frame="chest")


@bc.hit(13)  # the blade crosses his front on the way up
def mobai_rise_keys(arm):
    """The cut turned round: from low at his left, up and out to the right, the sleeve flying after it."""
    P = arm.pose.bones
    J = mobai_rig()
    hand = (Vector(J["wrist.R"]), SWORD_R, SWORD_DIR.normalized())
    #   frame, turn (+ to his left), lean, down, forward, grip and blade (as his chest sees them; None: at his side), left arm, front leg
    for f, tn, ln, down, fwd, grip, way, (lx, lz, le), leg in (
            (1, 0, 0, 0, 0, None, (0, 5, 9, 8), (6, 8, 3), 0),
            (5, 30, 12, 0.05, 0.0, (-0.130, -0.330, 1.080), (0.72, -0.40, -0.56), (24, -4, -4), -20),
            (9, 46, 16, 0.08, 0.01, (-0.060, -0.330, 1.050), (0.88, -0.02, -0.48), (30, -10, -6), -26),
            (11, 20, 10, 0.08, -0.05, (-0.150, -0.440, 1.150), (0.62, -0.74, -0.26), (24, -14, -4), -32),
            (13, -10, 2, 0.06, -0.10, (-0.330, -0.440, 1.320), (-0.02, -0.96, 0.28), (14, -26, 0), -34),
            (15, -34, -6, 0.03, -0.11, (-0.500, -0.220, 1.480), (-0.55, -0.42, 0.72), (0, -44, 4), -28),
            (19, -46, -10, 0.02, -0.10, (-0.520, 0.000, 1.520), (-0.60, 0.42, 0.68), (-8, -52, 4), -22),
            (26, -26, -4, 0.02, -0.05, (-0.480, -0.180, 1.300), (-0.50, -0.30, 0.80), (0, -22, 2), -12),
            (38, 0, 0, 0, 0, None, (0, 5, 9, 8), (6, 8, 3), 0)):
        _robe_blow(arm, f, tn, ln, down, fwd, grip, way, hand, (lx, lz, le), leg)


@bc.hit(17)  # the whole length of him behind the point
def mobai_flight_keys(arm):
    """Finisher: the blade drawn back level beside his cheek, the scabbard held out before him; then he is in the air behind its point."""
    J = mobai_rig()
    hand = (Vector(J["wrist.R"]), SWORD_R, SWORD_DIR.normalized())
    for f, tn, ln, down, fwd, grip, way, left, leg, *air in (
            (1, 0, 0, 0, 0, None, (0, 5, 9, 8), (6, 8, 3), 0),
            (5, -26, 4, 0.08, 0.02, (-0.330, -0.020, 1.300), (0.10, -0.95, 0.30), (-50, 6, -20), -16),
            (9, -46, 0, 0.12, 0.05, (-0.290, 0.090, 1.440), (0.38, -0.92, 0.06), (-88, 16, -12), -24),
            (13, -50, 0, 0.13, 0.05, (-0.290, 0.105, 1.445), (0.42, -0.90, 0.05), (-90, 18, -10), -26),
            (15, -8, 14, -0.05, -0.12, (-0.240, -0.260, 1.430), (0.10, -0.99, 0.02), (-20, -20, -4), -30, 0.6),
            (17, 30, 26, -0.12, -0.24, (-0.200, -0.600, 1.440), (-0.42, -0.90, 0.14), (44, -34, 0), -40, 1.0),
            (20, 32, 24, -0.05, -0.25, (-0.200, -0.605, 1.435), (-0.44, -0.89, 0.12), (46, -36, 0), -42, 0.6),
            (23, 30, 18, 0.09, -0.24, (-0.205, -0.600, 1.420), (-0.42, -0.90, 0.08), (40, -30, 0), -38),
            (28, 24, 14, 0.09, -0.22, (-0.220, -0.560, 1.380), (-0.36, -0.93, 0.0), (32, -22, 0), -34),
            (40, 0, 0, 0, 0, None, (0, 5, 9, 8), (6, 8, 3), 0)):
        _robe_blow(arm, f, tn, ln, down, fwd, grip, way, hand, left, leg, air[0] if air else 0.0)


# ----------------------------------------------------------------------------------------
# 青蓮 Qing Lian - wandering swordswoman with an oil-paper umbrella (Mo Bai's companion)
# ----------------------------------------------------------------------------------------

def _frame(z, hint):
    """Euler with local Z along `z` and local Y leaning towards `hint`."""
    z = Vector(z).normalized()
    x = Vector(hint).cross(z).normalized()
    return Matrix((x, z.cross(x), z)).transposed().to_euler()


def lotus(prefix, c, up, M, scale=1.0):
    """Two rings of cupped petals around a seed pod."""
    up = Vector(up).normalized()
    side = up.cross(Vector((0, 0, 1)) if abs(up.z) < 0.9 else Vector((1, 0, 0))).normalized()
    fwd = up.cross(side)
    out = [(cyl_between(f"{prefix}_pod", c, c + up * 0.014 * scale, 0.011 * scale, 0.013 * scale, M["pod"], 12))]
    for ring, (n, tilt, rad, size, mat) in enumerate(((6, 0.45, 0.012, 0.032, "lotus_in"), (8, 0.95, 0.018, 0.038, "lotus_out"))):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * ring) / n
            radial = side * math.cos(a) + fwd * math.sin(a)
            d = (up * math.cos(tilt) + radial * math.sin(tilt)).normalized()
            pc = c + radial * rad * scale + d * size * 0.8 * scale
            out.append(ellipsoid(f"{prefix}_petal{ring}{k}", pc, (0.014 * scale, 0.005 * scale, size * scale), M[mat], 12, 8,
                                 rot=_frame(d, radial)))
    return out


def umbrella(prefix, base, d, M, R=0.46, length=0.86, gores=16):
    """Oil-paper umbrella: alternating paper gores, ribs + stretchers underneath, red rim and finial."""
    d = Vector(d).normalized()
    apex = base + d * length
    rot = Vector((0, 0, 1)).rotation_difference(d).to_euler()
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=gores * 2, radius1=R, radius2=0.02, depth=0.15)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4], cuts=3)
    for v in bm.verts:  # slight scallop between ribs
        a = math.atan2(v.co.y, v.co.x)
        k = (0.075 - v.co.z) / 0.15
        v.co.z -= 0.012 * abs(math.sin(a * gores / 2)) * k
    can = bc.mesh_from_bmesh(f"{prefix}_canopy", bm)
    set_mat(can, M["paper"], [M["paper_b"]])
    for poly in can.data.polygons:
        c = poly.center
        poly.material_index = int(((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi) * gores)) % 2
    ip.paint_at(can, [(0.5 + 0.5 * v.co.x / R, 0.5 + 0.5 * v.co.y / R) for v in can.data.vertices])                # (seen from above)
    can.rotation_euler = rot
    can.location = apex - d * 0.075
    bc.apply_transform(can)
    solidify(can, 0.004)
    bc.apply_modifiers(can)
    shade(can, True, 180)
    can["texel"] = 1.5                                   # (it carries a painting)
    out = [can]
    side, fwd = rot.to_matrix() @ Vector((1, 0, 0)), rot.to_matrix() @ Vector((0, 1, 0))       # (the ribs run where the paper is not scalloped)
    rim_c = apex - d * 0.15
    runner = base + d * (length * 0.62)
    for k in range(gores):
        a = 2 * math.pi * k / gores
        r_dir = side * math.cos(a) + fwd * math.sin(a)
        tip = rim_c + r_dir * R - d * 0.008
        out.append(cyl_between(f"{prefix}_rib{k}", apex - d * 0.014, tip, 0.0035, 0.003, M["bamboo"], 6))
        mid = apex.lerp(tip, 0.55) - d * 0.004
        out.append(cyl_between(f"{prefix}_stretcher{k}", runner, mid, 0.0025, 0.0025, M["bamboo"], 5))
    out += [
        torus(f"{prefix}_rim", rim_c, R, 0.006, M["red"], rot=rot, seg=gores * 4, mseg=6),
        cyl_between(f"{prefix}_shaft", base - d * 0.1, apex + d * 0.03, 0.009, 0.008, M["bamboo"], 10),
        cyl_between(f"{prefix}_runner", runner - d * 0.02, runner + d * 0.02, 0.016, 0.016, M["dark"], 12),
        cyl_between(f"{prefix}_handle", base - d * 0.1, base + d * 0.06, 0.013, 0.013, M["dark"], 12),
        ellipsoid(f"{prefix}_finial", apex + d * 0.04, (0.016, 0.016, 0.016), M["red"], 12, 8),
    ]
    out.append(strand(f"{prefix}_tassel", [(*(base - d * 0.1), 0.004), (*(base - d * 0.1 + Vector((0.0, 0.005, -0.035))), 0.007),
                                         (*(base - d * 0.1 + Vector((0.002, 0.008, -0.075))), 0.0)], M["red"]))
    return out


# shape of her eyes (fractions of the head's height; x from the nose outward): long, a little lifted, a flick at the corner
QINGLIAN_EYES = dict(x=0.158, z=-0.030, w=0.098, up=0.046, low=0.026, tilt=0.030, gaze=-0.004, iris=0.047, lash=0.019, wing=0.034, shadow="rouge",
                     brow=[(0.062, 0.078), (0.110, 0.108), (0.170, 0.122), (0.235, 0.112), (0.285, 0.080)], brow_w=[0.007, 0.016, 0.015, 0.010, 0.002])


def qinglian_mats(H=1.7):
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **k)                      # noqa: E731
    return dict(
        skin=m("skin", "#F0D9C6", 0.6, noise=0.015), white=m("white", "#F4F1EA", 0.75, noise=0.04, noise_scale=8),
        grey=m("grey", "#DAD5CC", 0.75, noise=0.05, noise_scale=8), wash=m("wash", "#9C978F", 0.7, noise=0.05),
        dark=m("dark", "#2E2D2F", 0.6, noise=0.04), ink=m("ink", "#141416", 0.5, noise=0.03), red=m("red", "#B8322A", 0.5, noise=0.03), sheen=m("sheen", "#6C6A67", 0.5, noise=0.05),
        jade=m("jade", "#7FB59A", 0.25, noise=0.03), lip=m("lip", "#B0403E", 0.45, noise=0.0), lip_dark=m("lip_dark", "#6E2424", 0.5, noise=0.0),
        eye_white=m("eye_white", "#F6F2EA", 0.4, noise=0.0), iris=m("iris", "#3A2C28", 0.3, noise=0.0), fold=m("fold", "#8A6E62", 0.7, noise=0.0),
        rouge=m("rouge", "#C8584E", 0.6, noise=0.0),
        paper=m("paper", "#EFE6D2", 0.8, noise=0.1, noise_scale=30), paper_b=m("paper_b", "#C9BFAA", 0.8, noise=0.1, noise_scale=30),
        bamboo=m("bamboo", "#8C7448", 0.6, noise=0.06), lotus_in=m("lotus_in", "#C83A4A", 0.5, noise=0.04),
        lotus_out=m("lotus_out", "#DE5A6C", 0.5, noise=0.05), pod=m("pod", "#C9B458", 0.6, noise=0.05))


def qinglian_head(M):
    """Head, neck and collarbones in one surface; painted eyes, brows and lips."""
    chest = ip.grow(qinglian_body(), -0.007)
    head = ip.Head((0, -0.005, 1.495), 0.220, (0, 0.016, 1.325), 0.034, fem=1.0, chest=chest)
    parts = [(head.skin(M["skin"], 1.245, 5.0, tris=7600), "skinned")]
    parts += ip.eyes(head, M, QINGLIAN_EYES)
    parts += ip.lips(head, M["lip"], M["lip_dark"])
    parts += [ip.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    return head, parts


def qinglian_rig():
    """Her arms rest where she carries them: the right one bent, the umbrella's handle before the shoulder; clips move it a little
    from there. (Modelled hanging and bent by the clips, the sleeve and the wrist folded up.)"""
    J = mirror_joints({
        "hips": (0, 0, 0.92), "spine": (0, 0, 1.05), "chest": (0, 0, 1.2),
        "neck": (0, 0, 1.36), "head": (0, 0, 1.4), "head_top": (0, 0, 1.66),
        "shoulder.L": (0.142, 0, 1.314), "elbow.L": (0.272, 0.012, 1.085),
        "wrist.L": (0.352, -0.030, 0.868), "hand_end.L": (0.374, -0.050, 0.796),
        "hip.L": (0.085, 0, 0.88), "knee.L": (0.09, -0.012, 0.49),
        "ankle.L": (0.095, 0.012, 0.085), "toe.L": (0.095, -0.11, 0.03),
    })
    J.update({"elbow.R": (-0.212, 0.030, 1.063), "wrist.R": (-0.188, -0.166, 1.182), "hand_end.R": (-0.180, -0.228, 1.222)})
    return J


GRIP_R, UMBRELLA_DIR = Vector((-0.176, -0.212, 1.194)), Vector((-0.30, 0.56, 0.86))        # where her right hand holds the umbrella


def qinglian_body():
    """The figure under the jacket: ribs, bust, sloping shoulders."""
    return ip.blend(0.045, ip.egg((0, 0.004, 1.17), (0.118, 0.084, 0.175)), ip.mirrored(ip.egg((0.049, -0.050, 1.212), (0.056, 0.055, 0.060))),
                    ip.mirrored(ip.tube([(0.028, 0.018, 1.350, 0.027), (0.072, 0.012, 1.334, 0.030), (0.124, 0.004, 1.310, 0.036)])))


def qinglian_jacket(J, M):
    """White jacket with wide sleeves, a dark collar crossed left over right, a red one just showing inside it."""
    jacket = ip.Jacket(J, qinglian_body(), dict(r=(0.038, 0.040, 0.038), past=0.030, drop=0.31, back=0.80, start=0.62, thick=0.031))

    def neck(P):                                         # the V in front and the hole round the neck: up to the middle of the collar
        v = (np.abs(P[:, 0]) < np.interp(P[:, 2], [1.268, 1.290, 1.340, 1.352], [0.0, 0.012, 0.045, 0.052])) & (P[:, 1] < -0.03) & (P[:, 2] > 1.268)
        return v | ((np.hypot(P[:, 0] / 0.052, (P[:, 1] + 0.004) / 0.066) < 1) & (P[:, 2] > 1.30))
    jacket.chains()
    top = jacket.build("jacket", M["white"], M["wash"], 1.17, neck, step_mm=8.0, tris=6500)
    half = [(0.046, -0.06, 1.340), (0.053, 0.0, 1.352), (0.036, 0.052, 1.358), (0.0, 0.064, 1.360)]             # from her left collarbone round the back
    ring = half + [(-x, y, z) for x, y, z in half[-2::-1]]
    # from under the crossing up her right side, round the neck, and down her left side over it to the right
    path = smooth_path([(-0.004, -0.11, 1.275), (-0.014, -0.11, 1.292)] + ring[::-1] + [(0.010, -0.11, 1.290), (-0.022, -0.11, 1.236), (-0.058, -0.11, 1.180)], 64)
    lift = np.interp(np.linspace(0, 1, 65), [0, 0.12, 0.5, 1], [0.0005, 0.002, 0.003, 0.0045])
    collar = [ip.band("collar", jacket.field, path, 0.027, M["dark"], lift=lift, thick=0.0035),
              ip.band("collar_red", jacket.field, [p + Vector((0, 0, 0.0215)) if p.z < 1.33 else p + Vector((0, 0, 0.013)) for p in path[5:]], 0.012, M["red"], lift=lift[5:] - 0.0012, thick=0.002, across=2)]
    out = [(top, "skinned")] + [(o, "skinned") for o in collar]
    for o, _ in out:
        ip.sdf.skin(o, jacket.weights(ip.sdf.points(o)))
    return jacket, out


def qinglian_hands(J, M):
    hl = Vector(J["hand_end.L"]) + Vector((-0.004, -0.004, 0.012))
    return [(ip.fist("hand.R", J["wrist.R"], GRIP_R, UMBRELLA_DIR, -1, M["skin"], r=0.013), "hand.R"),
            (ip.fist("hand.L", J["wrist.L"], hl, (0.05, -0.95, 0.40), 1, M["skin"], r=0.006), "hand.L")]


def on_head(field, head, pts, off, n=16):
    """A smooth path over the hair: points in fractions of the head's height from its centre, laid `off` metres above `field`."""
    P = np.array(head.c) + ip.smooth(pts, n) * head.h
    return ip.sdf.snap(field, P, off, steps=10)


def qinglian_hair(head, jacket, skirt, M):
    """Half-up: combed from the centre parting over the ears into a high bun, the rest falling down her back in locks."""
    h, c = head.h, Vector(head.c)
    H = np.array(c)
    scalp = ip.grow(head.face, 0.007)

    def grooved(P):                                      # combed toward the bun
        q = P - (H + np.array([0, 0.18, 0.52]) * h)
        return scalp(P) - 0.0011 * np.sin(np.arctan2(q[:, 0], q[:, 1]) * 34) * ip.step(np.linalg.norm(q, axis=1), 0.05, 0.1)

    def hairline(P):
        x, y, z = np.abs(P[:, 0] - c.x) / h, (P[:, 1] - c.y) / h, (P[:, 2] - c.z) / h
        front = z > np.interp(x, [0, 0.10, 0.20, 0.27, 0.32, 0.36], [0.330, 0.318, 0.255, 0.150, 0.045, -0.02])
        return np.where(y < 0.0, front, np.where(y < 0.20, z > 0.055, z > -0.22))
    cap = ip.sdf.mesh("hair_cap", grooved, c - Vector((0.45, 0.5, 0.4)) * h, c + Vector((0.45, 0.55, 0.6)) * h, 0.0045, M["ink"], keep=hairline, tris=3000)
    parts = [(cap, "head")]
    rng = np.random.default_rng(7)
    front = np.array([(0.008, -0.372, 0.335), (0.120, -0.372, 0.300), (0.235, -0.285, 0.190), (0.318, -0.110, 0.085), (0.338, 0.080, 0.075), (0.270, 0.300, 0.060), (0.115, 0.440, 0.050), (0.0, 0.470, 0.030)])
    crown = np.array([(0.008, 0.130, 0.500), (0.110, 0.140, 0.485), (0.220, 0.160, 0.410), (0.300, 0.200, 0.270), (0.290, 0.290, 0.170), (0.190, 0.400, 0.120), (0.080, 0.470, 0.080), (-0.010, 0.480, 0.040)])
    for sx in (-1, 1):
        for k in range(8):
            u = k / 7
            path = (front * (1 - u) + crown * u) * (sx, 1, 1)
            P = on_head(scalp, head, path, 0.0015 + 0.0012 * (k % 2), 18)
            n = ip.sdf.normals(scalp, P)
            parts.append((ip.clump(f"comb{sx}{k}", P, n, [0.010, 0.024, 0.030, 0.030, 0.026, 0.010], [0.004, 0.0065, 0.0075, 0.007, 0.004], M["ink"], across=4), "head"))
            if k in (1, 3, 6):                           # dry-brush lights
                Q = on_head(scalp, head, (front * (0.93 - u) + crown * (u + 0.07)) * (sx, 1, 1), 0.0075, 14)[2:-3]
                parts.append((ip.clump(f"sheen{sx}{k}", Q, ip.sdf.normals(scalp, Q), [0.0, 0.0030, 0.0036, 0.0022, 0.0], 0.0014, M["sheen"], across=2), "head"))
    # locks before the ears, down over the chest
    cloth = lambda P: np.minimum(jacket.field(P), skirt.field(P))                    # noqa: E731
    for sx, s in ((-1, "R"), (1, "L")):
        top = on_head(scalp, head, np.array([(0.060, -0.385, 0.320), (0.185, -0.335, 0.245), (0.285, -0.235, 0.090), (0.318, -0.185, -0.070), (0.315, -0.175, -0.200)]) * (sx, 1, 1), 0.004, 12)
        for k, (dx, ln, w) in enumerate(((0.0, 0.0, 0.0195), (0.014, 0.075, 0.0100))):
            hang = np.array([(0.070, -0.062, 1.372), (0.074 + dx, -0.082, 1.300), (0.078 + dx, -0.120, 1.200), (0.080 + dx, -0.138, 1.080 + 0.5 * ln), (0.074 + dx, -0.142, 0.960 + ln)]) * (sx, 1, 1)
            P = ip.push_out(cloth, ip.smooth(np.concatenate([top[: -1 - k], hang]), 30), 0.010 + 0.003 * k)
            P = ip.smooth(P[::3], 28)
            n = np.array([(0.55 * sx, -1, 0.0)] * len(P)) * 0.6 + 0.4 * np.clip(ip.sdf.normals(scalp, P), -1, 1)
            if k == 0:
                low = P[P[:, 2] < c.z - 0.10 * h]
                bc.spring(f"lock{s}", ip.smooth(low, 5), "head")
            parts.append((ip.clump(f"lock{s}{k}", P, n, [0.006, 0.55 * w, w, w, 0.85 * w, 0.55 * w, 0.0], [0.003, 0.006, 0.0075, 0.0070, 0.0055, 0.0], M["ink"], across=4), f"spring:lock{s}"))

    # the long back hair: an under layer and an over layer of locks, on five chains
    def fall(az, z_end, lift, x_spread=1.0):
        a = math.radians(az)
        s_, c_ = math.sin(a), math.cos(a)
        pts = [H + np.array([0.30 * s_, 0.10 + 0.36 * c_, 0.13]) * h, H + np.array([0.33 * s_, 0.12 + 0.36 * c_, -0.10]) * h]
        pts = [ip.sdf.snap(scalp, p[None], o, steps=10)[0] for p, o in zip(pts, (-0.007, 0.004 + lift))]     # (from under the combed hair)
        for z, wide in ((1.36, 0.076), (1.26, 0.094), (1.15, 0.102), (1.05, 0.104), (z_end + 0.08, 0.098), (z_end, 0.088)):
            y = max(0.075, skirt.point(math.pi / 2, min(z, 1.19)).y if z < 1.25 else 0.0) + 0.022
            pts.append(np.array([wide * s_ * x_spread, 0.030 + (y - 0.030) * (0.55 + 0.45 * c_) + lift, z]))
        P = ip.smooth(pts, 30)
        P[8:] = ip.push_out(cloth, P[8:], 0.012 + lift)
        return P
    names = []
    for k, az in enumerate((-74, -37, 0, 37, 74)):
        P = fall(az, 0.90, 0.006)
        names.append(f"hair{'ABCDE'[k]}")
        bc.spring(names[-1], ip.smooth(P[P[:, 2] < c.z - 0.30 * h], 5), "head")
    back = "spring:" + ",".join(names)
    for layer, (count, lift, w, z0) in enumerate(((9, 0.0, 0.040, 0.885), (8, 0.0085, 0.032, 0.925))):
        for k in range(count):
            az = -80 + 160 * (k + 0.5 * layer * 0) / (count - 1) + rng.uniform(-4, 4)
            P = fall(az, z0 + 0.05 * (abs(az) / 80) + rng.uniform(-0.03, 0.03), lift + 0.002 * (k % 2))
            wob = np.sin(np.linspace(0, 1, len(P)) * rng.uniform(5, 8) + rng.uniform(0, 6)) * np.linspace(0, 0.007, len(P))
            P[:, 0] += wob
            a = math.radians(az)
            n = np.array([(0.8 * math.sin(a), math.cos(a), 0.05)] * len(P))
            parts.append((ip.clump(f"back{layer}{k}", P, n, [0.4 * w, 0.8 * w, w, w, 0.95 * w, 0.8 * w, 0.5 * w, 0.0], [0.005, 0.009, 0.0105, 0.010, 0.009, 0.006, 0.0], M["ink"], across=4), back))
            if layer and k % 2:
                Q = P[3:-4] + n[3:-4] * 0.0105
                parts.append((ip.clump(f"back_sheen{k}", Q, n[3:-4], [0.0, 0.0034, 0.0040, 0.0026, 0.0], 0.0015, M["sheen"], across=2), back))

    tie = Vector(on_head(scalp, head, np.array([(0, 0.40, 0.045), (0, 0.48, 0.035), (0, 0.5, 0.03)]), 0.010, 2)[1])          # where the two sides are tied
    parts.append((ellipsoid("tie", tie, (0.013, 0.008, 0.010), M["red"], 12, 8), "head"))
    for sx in (-1, 1):
        P = [tie + Vector(v) for v in ((0, 0.002, 0), (0.006 * sx, 0.012, -0.035), (0.013 * sx, 0.018, -0.090), (0.016 * sx, 0.030, -0.150))]
        parts.append((ip.strip(f"tie_end{sx}", ip.smooth(P, 10), (1, 0.2 * sx, 0), [0.006, 0.011, 0.012, 0.013], M["red"], thick=0.0018), "head"))

    # bun, jade pin, lotus with dangling beads
    bun = c + Vector((0, 0.035, 0.135))
    parts += [
        (ellipsoid("bun", bun + Vector((0, 0, 0.012)), (0.045, 0.042, 0.058), M["ink"], 24, 14, rot=(-0.2, 0, 0)), "head"),
        (torus("bun_coil", bun + Vector((0, 0, -0.018)), 0.050, 0.016, M["ink"], rot=(0.25, 0, 0)), "head"),
        (torus("bun_coil2", bun + Vector((0, -0.004, 0.026)), 0.037, 0.012, M["ink"], rot=(0.15, 0.12, 0)), "head"),
        (torus("bun_cord", bun + Vector((0, -0.002, 0.004)), 0.0475, 0.0045, M["red"], rot=(0.2, 0, 0)), "head"),
        (cyl_between("hairpin", bun + Vector((-0.1, 0.01, 0.0)), bun + Vector((0.1, 0.0, 0.03)), 0.0045, 0.0035, M["jade"], 8), "head"),
        (ellipsoid("hairpin_bead", bun + Vector((-0.105, 0.01, -0.002)), (0.01, 0.01, 0.01), M["jade"], 10, 8), "head"),
    ]
    for k in range(5):                                   # the hair wound round it
        a0 = 2 * math.pi * k / 5
        pts = [bun + Vector((0.047 * math.cos(a0 + 2.2 * u) * (1 - 0.35 * u * u), 0.044 * math.sin(a0 + 2.2 * u) * (1 - 0.35 * u * u), -0.028 + 0.088 * u)) for u in np.linspace(0, 1, 9)]
        parts.append((ip.clump(f"bun_wind{k}", pts, [p - bun for p in pts], [0.004, 0.016, 0.020, 0.014, 0.0], 0.0055, M["ink"], across=4), "head"))
    pin = bun + Vector((0.07, -0.02, -0.03))
    parts += [(o, "head") for o in lotus("hair_lotus", pin, (0.6, -0.4, 0.7), M, scale=0.7)]
    for k in range(3):
        p0 = pin + Vector((0.01 + 0.008 * k, 0.0, -0.01))
        p1 = p0 + Vector((0.01, -0.005, -0.06 - 0.025 * k))
        parts.append((strand(f"buyao{k}", [(*p0, 0.0015), (*p1, 0.0015)], M["red"]), "head"))
        parts.append((ellipsoid(f"buyao_bead{k}", p1, (0.005, 0.005, 0.006), M["jade"] if k % 2 else M["red"], 8, 6), "head"))
    for sx in (-1, 1):
        parts.append((ellipsoid(f"earring{sx}", c + Vector((0.322 * sx, 0.055, -0.235)) * h, (0.0055, 0.0055, 0.0095), M["jade"], 10, 8), "head"))
        parts.append((cyl_between(f"earring_hook{sx}", c + Vector((0.322 * sx, 0.055, -0.160)) * h, c + Vector((0.322 * sx, 0.055, -0.21)) * h, 0.0012, 0.0012, M["jade"], 6), "head"))
    fz = 0.225                                           # lotus mark on the forehead
    for k, (ox, oz, tip) in enumerate(((0, 0.0, (0, 0.036)), (-0.010, 0.0, (-0.030, 0.022)), (0.010, 0.0, (0.030, 0.022)))):
        parts.append((ip.stroke(f"huadian{k}", head, [(ox * 0.4, fz + oz), (ox * 0.4 + tip[0] * 0.5, fz + tip[1] * 0.5), (tip[0], fz + tip[1])], [0.004, 0.012, 0.001], M["red"], off=0.0008, n=8), "head"))
    return parts


def qinglian_dress(J, jacket, M):
    """Chest-high pleated skirt in two layers, red sash with a bow, and the long scarf over both arms."""
    # the legs stay inside at a run (cap_in_ capsules, dense chains: see recipe_mobai)
    bc.COLLIDER.update(scale=1.7, inside=True, foot=0.09, shin=0.095)
    chains = bc.radial_springs("robe", 0.95, 0.13, 0.17, 0.325, n=16, segs=5, parent="hips", yscale=0.85)
    under = ip.Skirt(1.20, 0.115, 0.122, 0.322, pleats=26, amp=0.007)
    over = ip.Skirt(1.21, 0.300, 0.134, 0.3035, pleats=26, amp=0.009, fold_z=0.115, opening=lambda k: 2.0 + 20.0 * k ** 1.25)
    parts = []
    o = under.build("skirt_inner", M["grey"], M["wash"], cols=156, rows=16, hidden=(34, 0.42))
    o["texel"] = 0.6
    parts.append((ip.wash(o, ip.step(-ip.sdf.points(o)[:, 2], -0.46, -0.13)), chains))
    o = over.build("skirt_outer", M["white"], M["wash"], cols=156, rows=15, under=jacket.body)
    Q = ip.sdf.points(o)
    ip.wash(o, 0.85 * ip.step(-Q[:, 2], -0.62, -0.26))
    around = (np.arctan2(Q[:, 1], Q[:, 0]) + math.pi / 2) % (2 * math.pi) / (2 * math.pi)     # from the opening, toward her left
    ip.paint_at(o, np.stack([around, (Q[:, 2] - 0.30) / 0.60], axis=1))
    o["texel"] = 1.35
    parts.append((o, chains))

    waist = lambda P: smin2(over.field(P), jacket.body(P) - 0.008)                   # noqa: E731
    ring = [over.point(a, 1.184, 0.006) for a in np.linspace(-math.pi / 2, 1.5 * math.pi, 73)]
    parts.append((ip.band("sash", waist, ring, 0.044, M["red"], lift=0.0055, thick=0.004, across=5, closed=True), "chest"))
    parts.append((ip.band("sash_line", waist, [p + Vector((0, 0, 0.004)) for p in ring], 0.006, M["dark"], lift=0.0098, thick=0.002, across=2, closed=True), "chest"))
    knot = Vector(ip.sdf.cast(waist, [(0, -0.3, 1.184)], (0, 1, 0))[0][0]) + Vector((0, -0.012, 0))
    parts.append((rounded_box("sash_knot", knot + Vector((0, -0.002, 0)), (0.013, 0.009, 0.015), M["red"], 0.007, 3), "chest"))
    for sx in (-1, 1):                                   # the bow's loops: out and back again, standing a little off the sash
        loop = ip.smooth([knot + Vector(v) for v in ((0.004 * sx, -0.004, 0.0), (0.034 * sx, -0.018, 0.010), (0.068 * sx, -0.014, 0.002), (0.078 * sx, 0.0, -0.010),
                                                       (0.062 * sx, 0.006, -0.010), (0.030 * sx, 0.004, -0.002), (0.004 * sx, 0.004, 0.0))], 20)
        side = np.array([(0.22 * sx * math.sin(math.pi * u), 0.0, 1.0) for u in np.linspace(0, 1, 21)])
        parts.append((ip.strip(f"sash_loop{sx}", loop, side, [0.012, 0.026, 0.036, 0.038, 0.034, 0.024, 0.012], M["red"], thick=0.0025), "chest"))
        # the tails lie on the skirt and move with its cloth (on chains of their own they sank into it)
        ln = 0.70 + 0.05 * sx
        P = [knot + Vector((0.006 * sx, 0.0, -0.010))]
        P += [over.point(math.radians(-90 + sx * (4.0 + 5.0 * u)), 1.165 - (ln - 0.02) * u, 0.013 + 0.005 * u) for u in np.linspace(0.02, 1, 18)]
        o = ip.strip(f"sash_tail{sx}", P, (1, 0, 0), [0.010, 0.020, 0.024, 0.026, 0.028], M["red"], thick=0.0025)
        parts.append((o, chains))

    # one scarf, from hand to hand: behind the back at the waist, over the crook of each arm, down to the shins
    left = [(0.375, 0.150, 0.300, 0.6, -0.8, 0), (0.368, 0.110, 0.480, 0.6, -0.8, 0), (0.352, 0.075, 0.740, 0.6, -0.8, 0), (0.335, 0.050, 0.960, 0.6, -0.8, 0.1),
            (0.318, 0.018, 1.045, 0.45, -0.5, -0.6), (0.285, 0.040, 1.090, 0.4, 0.0, -0.9), (0.240, 0.090, 1.080, 0.2, 0.0, -1), (0.130, 0.160, 1.030, 0, 0, -1)]
    mid = [(0.0, 0.185, 1.005, 0, 0, -1)]
    right = [(-0.120, 0.160, 1.030, 0, 0, -1), (-0.205, 0.100, 1.075, -0.2, 0.0, -1), (-0.250, 0.040, 1.105, -0.2, -0.6, -0.6), (-0.268, -0.030, 1.085, -0.2, -1, -0.15),
             (-0.292, -0.020, 0.960, -0.5, -0.85, 0), (-0.312, 0.015, 0.740, -0.6, -0.8, 0), (-0.330, 0.060, 0.480, -0.6, -0.8, 0), (-0.340, 0.100, 0.300, -0.6, -0.8, 0)]
    S = ip.smooth(left + mid + right, 96)
    P, side = S[:, :3], S[:, 3:]
    cloth = lambda Q: np.minimum(jacket.field(Q), over.field(Q))                     # noqa: E731
    P = ip.push_out(cloth, P, 0.011)
    for _ in range(3):
        P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
        P = ip.push_out(cloth, P, 0.010)
    o = ip.strip("scarf", P, side, 0.085, M["grey"], thick=0.0025, rim=M["wash"], across=4)
    Q = ip.sdf.points(o)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    at = arc[np.argmin(((Q[:, None] - P[None]) ** 2).sum(2), axis=1)]                # where along the scarf
    ip.wash(o, np.maximum(ip.step(-at, -0.55, -0.02), ip.step(at, arc[-1] - 0.55, arc[-1] - 0.02)))
    W = {}
    for s, end in (("L", 0), ("R", 1)):
        el = np.array(J[f"elbow.{s}"])
        e0 = arc[np.argmin(((P - el) ** 2).sum(1) + 10 * (P[:, 1] < el[1] - 0.05 if s == "L" else P[:, 1] * 0))]
        crook = [i for i in range(len(P)) if (P[i, 0] > 0) == (s == "L") and P[i, 2] > 0.98]
        crook = crook[0] if s == "L" else crook[-1]
        hang = P[:crook + 1][::-1] if s == "L" else P[crook:]
        bc.spring(f"scarf{s}", ip.smooth(hang, 6), f"forearm.{s}")
        d = (arc[crook] - at) if s == "L" else (at - arc[crook])                    # beyond the crook, toward the end
        back = abs(arc[crook] - arc[len(P) // 2])                                  # from the crook to the middle of the back
        on = ip.step(-d, -0.02, 0.04)                                              # 1 behind the crook
        fore = ip.step(d, -0.10, -0.01) * on
        upper = ip.step(d, -0.95 * back, -0.08) * on - fore
        mine = (Q[:, 0] > 0) == (s == "L")
        W[f"forearm.{s}"], W[f"upper_arm.{s}"] = fore * mine, np.clip(upper, 0, 1) * mine
        ln = arc[crook] if s == "L" else arc[-1] - arc[crook]
        u = np.clip(d / ln, 0, 0.9999) * 6
        for i in range(6):
            hat = np.clip(1 - np.abs(u - (i + 0.5)), 0, 1)
            hat = np.where(u < 0.5, 1.0, hat) if i == 0 else hat
            hat = np.where(u > 5.5, 1.0, hat) if i == 5 else hat
            W[f"spring_scarf{s}_{i}"] = hat * (1 - on) * mine
        del e0, end
    W["chest"] = np.clip(1 - sum(W.values()), 0, 1)
    ip.sdf.skin(o, W)
    parts.append((o, "skinned"))
    # the skirt as the scarf and the sleeves feel it
    for s in ("L", "R"):
        hip, kn, an = (J[f"{j}.{s}"] for j in ("hip", "knee", "ankle"))
        bc.COLLIDER["extra"] += [(f"softSkirtUp{s}_onlyscarf_onlysleeve", f"thigh.{s}", hip, kn, 0.17), (f"softSkirtLow{s}_onlyscarf", f"shin.{s}", kn, an, 0.18)]
    bc.COLLIDER["extra"] += [("softSkirt_onlyscarf_onlysleeve", "hips", (0, 0, 1.05), (0, 0.02, 0.45), 0.22), ("softBack_onlyhair", "hips", (0, 0, 1.12), (0, 0.01, 0.80), 0.165)]
    return over, parts


def smin2(a, b, k=0.02):
    return ip.sdf.smin(a, b, k)


def shoe(J, s, M):
    """A cloth shoe with an upturned toe."""
    an = Vector(J[f"ankle.{s}"])
    p = lambda x, y, z: (an.x + x, an.y + y, z)                                      # noqa: E731
    f = ip.blend(0.03, ip.egg(p(0, 0.012, 0.045), (0.030, 0.038, 0.042)), ip.cone(p(0, 0.0, 0.030), p(0, -0.085, 0.026), 0.030, 0.033), ip.cone(p(0, -0.085, 0.026), p(0, -0.138, 0.040), 0.028, 0.013),
                 ip.cone(p(0, -0.138, 0.040), p(0, -0.152, 0.062), 0.012, 0.006))
    flat = lambda P: np.maximum(f(P), 0.004 - P[:, 2])                               # noqa: E731
    return ip.sdf.mesh(f"shoe.{s}", flat, (an.x - 0.07, an.y - 0.19, -0.01), (an.x + 0.07, an.y + 0.08, 0.13), 0.006, M["dark"], tris=900)


def recipe_qinglian():
    H = 1.7
    J = qinglian_rig()
    R = {"hips": (0.12, 0.095), "spine": (0.095, 0.075), "chest": (0.12, 0.09), "neck": 0.038,
         "shoulder": 0.042, "elbow": 0.034, "wrist": 0.028, "hip": 0.075, "knee": 0.05,
         "ankle": 0.036, "toe": 0.03}
    M = qinglian_mats(H)
    ip.painted([M["white"]], ink_brush.lotus_pond())                               # then the hem is dipped, so the stems stand in the wash
    ip.dip(M["white"], "#6F6C68")
    ip.painted([M["paper"], M["paper_b"]], ink_brush.plum_branch())
    ip.dip(M["grey"], "#4E4C4A")
    under = dict(R, chest=(0.08, 0.06), neck=0.018, shoulder=0.016, elbow=0.014, wrist=0.012, spine=(0.08, 0.06))      # nothing of it shows above the skirt
    parts = [(build_body(J, under, M["white"]), None)]
    head, p = qinglian_head(M)
    parts += p
    jacket, p = qinglian_jacket(J, M)
    parts += p
    skirt, p = qinglian_dress(J, jacket, M)
    parts += p
    parts += qinglian_hair(head, jacket, skirt, M)
    parts += qinglian_hands(J, M)
    parts += [(shoe(J, s, M), f"foot.{s}") for s in ("L", "R")]
    parts += [(o, "hand.R") for o in umbrella("umbrella", GRIP_R + UMBRELLA_DIR.normalized() * 0.03, UMBRELLA_DIR, M)]
    g = Vector(J["hand_end.L"]) + Vector((-0.004, -0.004, 0.012))                    # red lotus in the left hand
    ax = Vector((0.05, -0.95, 0.40)).normalized()
    top = g + ax * 0.15 + Vector((0, 0, 0.02))
    parts.append((strand("lotus_stem", [(*(g - ax * 0.07), 0.0045), (*g, 0.0045), (*(g + ax * 0.09), 0.0045), (*top, 0.004)], M["jade"]), "hand.L"))
    parts += [(o, "hand.L") for o in lotus("lotus", top, (0.1, -0.9, 0.75), M, scale=1.0)]
    clips = {"Idle": qinglian_idle_keys, "Walk": qinglian_walk_keys, "Run": qinglian_run_keys, "Jump": qinglian_jump_keys,
             "Wave": qinglian_wave_keys, "Hit": qinglian_hit_keys, "Dance": qinglian_dance_keys, "Combo2": qinglian_bloom_keys, "Combo3": qinglian_whirl_keys}
    return J, R, M, parts, H, clips


def _carry(arm, keys):
    """The umbrella arm stays where it rests and only gives a little: keys = [(frame, upper arm x, upper arm z, forearm x)]."""
    ip.still(arm, "R")
    P = arm.pose.bones
    for f, ux, uz, fx in keys:
        key_rot(P["upper_arm.R"], f, x=ux, z=uz)
        key_rot(P["forearm.R"], f, x=fx)
        key_rot(P["hand.R"], f, x=-0.6 * (ux + fx))


def qinglian_idle_keys(arm):
    """Weight on one leg, the lotus held before her."""
    P = arm.pose.bones
    ip.still(arm, "L")
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        key_loc(P["hips"], f, (0, -0.010 * k, 0))
        key_rot(P["hips"], f, z=1.5)
        key_rot(P["spine"], f, x=-1.5, z=-2.5)
        key_rot(P["chest"], f, x=-2.0 * k, z=-1.0)
        key_rot(P["head"], f, x=2.0 + 1.5 * k, y=-6, z=3.0 + 1.0 * k)
        key_rot(P["upper_arm.L"], f, x=-8 - 1.5 * k, z=7)
        key_rot(P["forearm.L"], f, x=-52 - 2.5 * k, z=10)
        key_rot(P["hand.L"], f, x=16)
        key_rot(P["thigh.L"], f, x=-5, z=2)
        key_rot(P["shin.L"], f, x=8)
        key_rot(P["foot.L"], f, x=-3)
    _carry(arm, [(f, -1.5 * k, 0, -1.5 * k) for f, k in ((1, 0.0), (31, 1.0), (61, 0.0))])


def qinglian_walk_keys(arm):
    bc.walk_keys(arm)
    ip.still(arm, "L")
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        key_rot(arm.pose.bones["upper_arm.L"], f, x=-2 + 13 * s, z=6)
        key_rot(arm.pose.bones["forearm.L"], f, x=-26 - 9 * max(0.0, -s))
    _carry(arm, [(f, 2 * math.sin(ph), 0, 2 * math.cos(2 * ph)) for f, ph in bc._cycle(24)])


def qinglian_run_keys(arm):
    bc.run_keys(arm)
    ip.still(arm, "L")
    for f, ph in bc._cycle(16):                          # the free arm streams behind her
        s, c = math.sin(ph), math.cos(ph)
        key_rot(arm.pose.bones["upper_arm.L"], f, x=30 + 9 * s, z=-10 - 3 * c)
        key_rot(arm.pose.bones["forearm.L"], f, x=-14 + 5 * c)
    _carry(arm, [(f, -6 + 3 * math.sin(ph), 0, 4 + 3 * math.cos(2 * ph)) for f, ph in bc._cycle(16)])


def qinglian_jump_keys(arm):
    """The umbrella goes up like a parachute."""
    bc.jump_keys(arm)
    ip.still(arm, "L")                                   # the free arm opens out like a wing (overhead, its sleeve fell over her face)
    P = arm.pose.bones
    for f, x, z, el in ((1, 0, 0, 0), (9, 26, 4, -14), (13, 8, -34, -10), (19, 4, -52, -16), (26, 6, -44, -12), (30, 16, -14, -22), (40, 0, 0, 0)):
        key_rot(P["upper_arm.L"], f, x=x, z=z)
        key_rot(P["forearm.L"], f, x=el)
        key_rot(P["hand.L"], f, z=z * 0.3)
    _carry(arm, [(1, 0, 0, 0), (9, 10, 0, 6), (13, -22, 4, -8), (19, -34, 8, -14), (26, -20, 6, -8), (30, 4, 0, 6), (40, 0, 0, 0)])


def qinglian_wave_keys(arm):
    bc.wave_keys(arm, side="L")
    _carry(arm, [(1, 0, 0, 0), (14, 2, 0, 2), (32, 2, 0, 2), (40, 0, 0, 0)])


def qinglian_hit_keys(arm):
    bc.hit_keys(arm)
    _carry(arm, [(1, 0, 0, 0), (4, -12, 6, -8), (9, -8, 4, -5), (20, 0, 0, 0)])


@bc.hit(21)  # open sleeve sweeps the front a quarter into the turn
def qinglian_dance_keys(arm):
    """A slow full turn with the sleeve opened out, umbrella lifted."""
    P = arm.pose.bones
    seq = [(1, 0, 0), (12, 1, 0), (24, 1, 120), (36, 1, 240), (48, 1, 360), (60, 0, 360)]
    for f, k, spin in seq:
        key_rot(P["hips"], f, y=spin)
        key_rot(P["upper_arm.L"], f, z=-58 * k, x=-15 * k)
        key_rot(P["forearm.L"], f, z=-22 * k)
        key_rot(P["upper_arm.R"], f, x=-20 * k, z=5 * k)  # the umbrella up over her head while turning
        key_rot(P["forearm.R"], f, x=-12 * k)
        key_rot(P["hand.R"], f, x=22 * k)
        key_rot(P["chest"], f, z=6 * k, x=-5 * k)
        key_rot(P["head"], f, z=10 * k, x=-6 * k)


@bc.hit(12)  # the open umbrella, driven forward
def qinglian_bloom_keys(arm):
    """The umbrella comes off her shoulder and is thrust out level, a wall of oiled paper; her sleeve streams behind."""
    ip.still(arm, "L")
    hand, rest, held = (Vector(qinglian_rig()["wrist.R"]), GRIP_R, UMBRELLA_DIR.normalized()), (0, 0, 0), (-8, 7, -52, 16)
    for f, tn, ln, down, fwd, grip, way, left, leg in (
            (1, 0, 0, 0, 0, None, rest, held, 0),
            (5, -22, -3, 0.04, 0.02, (-0.210, -0.150, 1.200), (-0.42, 0.40, 0.81), (-46, 0, -44, 10), -14),
            (8, -30, -5, 0.05, 0.04, (-0.220, -0.110, 1.190), (-0.30, 0.10, 0.95), (-50, 4, -40, 6), -18),
            (10, -4, 5, 0.05, -0.06, (-0.190, -0.290, 1.190), (-0.18, -0.72, 0.67), (-10, -24, -30, 0), -26),
            (12, 26, 14, 0.05, -0.16, (-0.160, -0.400, 1.130), (-0.50, -0.86, 0.10), (40, -40, -8, 0), -36),
            (17, 27, 14, 0.05, -0.16, (-0.160, -0.402, 1.128), (-0.51, -0.85, 0.09), (44, -36, -8, 0), -36),
            (23, 10, 5, 0.03, -0.07, (-0.180, -0.290, 1.180), (-0.30, -0.42, 0.86), (12, -20, -30, 8), -18),
            (34, 0, 0, 0, 0, None, rest, held, 0)):
        _robe_blow(arm, f, tn, ln, down, fwd, grip, way, hand, left, leg)


@bc.hit(18)  # the rim of the umbrella sweeps the front
def qinglian_whirl_keys(arm):
    """Finisher: the umbrella lifts her off the ground, and she goes round once in the air with it held out level like a blade."""
    ip.still(arm, "L")
    hand, rest, held = (Vector(qinglian_rig()["wrist.R"]), GRIP_R, UMBRELLA_DIR.normalized()), (0, 0, 0), (-8, 7, -52, 16)
    for f, tn, ln, down, fwd, grip, way, left, leg, *air in (
            (1, 0, 0, 0, 0, None, rest, held, 0),
            (5, 18, 6, 0.09, 0.02, (-0.190, -0.200, 1.170), (-0.28, 0.42, 0.86), (-24, 8, -56, 10), -18),
            (9, 26, 6, 0.11, 0.02, (-0.195, -0.190, 1.180), (-0.32, 0.46, 0.83), (-16, 12, -62, 10), -22),
            (12, 4, -4, -0.10, -0.01, (-0.200, -0.180, 1.330), (-0.14, 0.10, 0.98), (-20, -36, -22, 0), -16, 0.8),
            (15, -8, -4, -0.24, -0.05, (-0.260, -0.150, 1.320), (-0.74, 0.02, 0.67), (0, -68, -10, 0), -14, 1.0),
            (18, -10, 5, -0.12, -0.09, (-0.330, -0.170, 1.200), (-0.95, -0.24, 0.18), (8, -78, -6, 0), -22, 0.7),
            (21, -6, 9, 0.08, -0.10, (-0.330, -0.160, 1.180), (-0.95, -0.20, 0.20), (8, -70, -6, 0), -28),
            (27, 0, 5, 0.06, -0.06, (-0.270, -0.170, 1.180), (-0.72, 0.10, 0.68), (0, -44, -20, 4), -18),
            (40, 0, 0, 0, 0, None, rest, held, 0)):
        _robe_blow(arm, f, tn, ln, down, fwd, grip, way, hand, left, leg, air[0] if air else 0.0)
    bc.spin(arm, 10, 22)


STUDY = {"mhead": lambda: mobai_head(mobai_mats())[1], "mall": lambda: recipe_mobai()[3][1:],
         "mjacket": lambda: (lambda M, J: mobai_head(M)[1] + mobai_jacket(J, M)[1] + mobai_hands(J, M))(mobai_mats(), mobai_rig()),
         "qjacket": lambda: (lambda M, J: qinglian_head(M)[1] + qinglian_jacket(J, M)[1] + qinglian_hands(J, M))(qinglian_mats(), qinglian_rig()),
         "qall": lambda: recipe_qinglian()[3][1:],
         "qhands": lambda: qinglian_hands(qinglian_rig(), qinglian_mats()),
         "qhead": lambda: qinglian_head(qinglian_mats())[1]}         # pieces to look at on their own
bc.RECIPES.update(mobai=recipe_mobai, qinglian=recipe_qinglian)

if __name__ == "__main__":
    bc.main()
