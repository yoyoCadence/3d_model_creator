"""方塊遊俠 Cube Ranger: an explorer with a crystal pick, a lantern and a chick in the pack. Built by build_voxel.py --char cuberanger."""
import math

import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import mecha_parts as mp
import voxel_parts as vx
from build_character import key_loc, key_rot
from voxel_parts import Mat, Part, V

D = Vector((math.sin(math.radians(20)), -0.03, -math.cos(math.radians(20)))).normalized()      # the way the left arm hangs
SH = Vector((0.205, 0.0, 0.885))
ARM = 0.345
mir = lambda p: Vector((-p[0], p[1], p[2]))              # noqa: E731

JOINTS = bc.mirror_joints({
    "hips": (0, 0, 0.62), "spine": (0, 0, 0.72), "chest": (0, 0, 0.84), "neck": (0, 0, 0.935), "head": (0, 0, 0.975), "head_top": (0, 0, 1.365),
    "shoulder.L": tuple(SH), "elbow.L": tuple(SH + D * ARM * 0.5 + Vector((0, 0.010, 0))), "wrist.L": tuple(SH + D * ARM), "hand_end.L": tuple(SH + D * (ARM + 0.08)),
    "hip.L": (0.105, 0, 0.58), "knee.L": (0.105, -0.008, 0.335), "ankle.L": (0.105, 0.012, 0.105), "toe.L": (0.105, -0.135, 0.045),
})
RADII = dict(hips=(0.17, 0.13), spine=(0.17, 0.13), chest=(0.18, 0.14), hip=0.075, knee=0.075, ankle=0.085)
GRIP_L = SH + D * (ARM + 0.045)
GRIP_R = mir(GRIP_L)
WRIST_R, UP = mir(SH + D * ARM), Vector((0, -1, 0))


def mats():
    return {
        "skin": Mat("#C98A62", "#E9B48A", "#F7D0A8", "#FFE2C2", rough=0.62, vary=0.05), "blush": Mat("#E88A78", "#F4A48E", vary=0.05), "freckle": Mat("#C77F56", vary=0.0),
        "hair": Mat("#3E1F12", "#6E3A1E", "#9A5529", "#C97B3C", "#E8A95C", rough=0.55, vary=0.10), "brow": Mat("#4A2616", "#6B3A20", vary=0.05),
        "lash": Mat("#24140F", rough=0.4, vary=0.0), "white": Mat("#F4F7FA", rough=0.25, vary=0.0), "iris": Mat("#3A1C08", "#8A4A12", "#E08A1E", "#FFC94D", rough=0.18, vary=0.0),
        "shine": Mat("#FFFFFF", rough=0.10, glow=0.35, vary=0.0), "mouth": Mat("#7A2A26", "#B4504A", vary=0.0), "teeth": Mat("#FFF8EC", rough=0.35, vary=0.0),
        "coat": Mat("#7C5224", "#AC7B3C", "#D3A65E", "#EBC98B", rough=0.80, vary=0.11), "hide": Mat("#3B2114", "#5D3820", "#80522F", "#A67346", rough=0.62, vary=0.12),
        "seam": Mat("#F3DDB0", "#FFF0CE", rough=0.85, vary=0.05), "fleece": Mat("#CDB58F", "#EBD9B8", "#FFF6E2", rough=0.95, vary=0.22),
        "shirt": Mat("#C2B08E", "#E9DCC0", "#FFF8E6", rough=0.85, vary=0.06), "pants": Mat("#2F3A22", "#4A5A32", "#687B45", "#879A5C", rough=0.88, vary=0.13),
        "scarf": Mat("#0B5A5E", "#158A88", "#27B5A8", "#6FE0CC", rough=0.85, vary=0.10), "knit": Mat("#E9D9B4", "#FFF3D4", rough=0.9, vary=0.08),
        "felt": Mat("#6A4A28", "#98703F", "#BF9558", "#DEBB82", rough=0.90, vary=0.09), "band": Mat("#33190F", "#542C1A", "#74452A", rough=0.55, vary=0.10),
        "gold": Mat("#8A5A12", "#D79A24", "#FFD25E", "#FFEDA6", rough=0.30, metal=0.85, vary=0.10), "steel": Mat("#4B535E", "#7F8A97", "#B6C0CB", "#E6ECF2", rough=0.34, metal=0.8, vary=0.12),
        "iron": Mat("#23252C", "#3C404A", "#5B616E", rough=0.45, metal=0.7, vary=0.12), "wood": Mat("#4F2D14", "#7C4A22", "#A86C35", "#CC9450", rough=0.75, vary=0.16),
        "crystal": Mat("#0B6E8E", "#18A9C9", "#4FE0EC", "#C8FFFB", rough=0.12, glow=0.42, vary=0.16), "glass": Mat("#1F5B78", "#3FA3C2", "#9BE6F2", "#F0FFFF", rough=0.08, vary=0.0),
        "flame": Mat("#E8560C", "#FF8A1E", "#FFB53C", "#FFE59A", rough=0.4, glow=0.8, vary=0.10), "red": Mat("#7A1F1C", "#B23A2E", "#DB5B45", "#F08A6C", rough=0.88, vary=0.11),
        "rope": Mat("#8A6A3A", "#C7A15C", "#E9CC8C", rough=0.92, vary=0.16), "sole": Mat("#17120F", "#2A211C", "#433630", rough=0.9, vary=0.10),
        "paper": Mat("#C9AE7C", "#EAD6AA", "#FBEFD0", rough=0.9, vary=0.08), "ink": Mat("#8A4B2C", vary=0.0),
        "chick": Mat("#E09A18", "#FFC93A", "#FFE272", "#FFF3B0", rough=0.88, vary=0.08), "beak": Mat("#D8621C", "#F58B34", vary=0.0), "leaf": Mat("#2F7D3A", "#62B84E", "#A8E070", rough=0.7, vary=0.1),
    }


wave = lambda a, b, t: np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1))      # noqa: E731


def torso():
    p = Part("torso", (-0.24, -0.21, 0.48), (0.24, 0.21, 0.96), [("hips",), (0.690, 0.030, "spine"), (0.795, 0.030, "chest")])
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    p.put(p.box((-0.165, -0.12, 0.525), (0.165, 0.12, 0.645), 0.03), "pants", 0.45)
    p.put(p.box((-0.150, -0.12, 0.60), (0.150, 0.12, 0.945), 0.03), "shirt", 0.60 + 0.25 * np.sin(z * 210) * (ax < 0.07))
    for k in range(5):                                    # buttons
        p.sprite(["B"], 0.0, 0.855 - 0.045 * k, {"B": ("hide", 0.35)})
    # the coat: open over the shirt, drawn in at the belt, its skirts flaring below
    tail = np.clip((0.645 - z) / 0.12, 0, 1)
    coat = np.maximum(p.box((-0.18, -0.135, 0.63), (0.18, 0.135, 0.96), 0.045), -(p.box((-0.15, -0.12, 0.5), (0.15, 0.12, 1.0), 0.03)))
    hem = 0.51 + 0.015 * (np.floor((x + 0.3) / 0.06) % 2)
    flare = (np.maximum(ax / (0.172 + 0.040 * tail), np.abs(y) / (0.130 + 0.040 * tail)) < 1) & (np.maximum(ax / (0.150 + 0.036 * tail), np.abs(y) / (0.108 + 0.036 * tail)) > 1) & (z < 0.645) & (z > hem)
    gap = (y < 0) & (ax < 0.030 + 0.32 * np.clip(z - 0.70, 0, 0.2) + 0.30 * np.clip(0.60 - z, 0, 1))
    vent = (y > 0) & (ax < 0.016) & (z < 0.60)
    body = (coat <= 1e-6) | flare
    tone = 0.50 + 0.20 * wave(0.60, 0.95, z) - 0.10 * (z < 0.60) + 0.05 * np.sin(x * 70) * np.sin(z * 55)
    p.put(body & ~gap & ~vent, "coat", tone)
    edge = body & ~gap & (y < 0) & (ax < 0.030 + 0.32 * np.clip(z - 0.70, 0, 0.2) + 0.30 * np.clip(0.60 - z, 0, 1) + 0.0151)
    p.dye(edge, "coat", 0.95)
    p.dye(body & (z < hem + 0.0151), "coat", 0.90)
    p.dye(body & (z > hem + 0.0301) & (z < hem + 0.0451) & (np.floor((x - y) / V) % 3 != 0), "coat", 0.18)      # stitching
    # collar flaps, chest pockets, a compass badge
    for sx in (-1, 1):
        f = sx < 0
        p.sprite(["CCCCC", "CCCCC", "CCCC.", ".CCC.", ".CC..", "..C.."], -0.150 if f else 0.075, 0.930, {"C": ("coat", 0.86, 1)}, flip=not f)
        p.sprite(["DDDDD", "DDGDD", "LLLLL", "LLLLL", "LLLLL", "SSSSS"], -0.165 if f else 0.090, 0.810, {"D": ("coat", 0.30, 1), "G": ("gold", 0.7, 1), "L": ("coat", 0.72, 1), "S": ("coat", 0.42, 1)})
        p.sprite(["DDDDDD", "DDGGDD", "LLLLLL", "LLLLLL", "SSSSSS"], -0.180 if f else 0.090, 0.600, {"D": ("coat", 0.26, 1), "G": ("gold", 0.6, 1), "L": ("coat", 0.62, 1), "S": ("coat", 0.36, 1)}, flip=not f)
    # the pack's straps
    strap = body & (np.abs(ax - 0.1125) < 0.023) & (z > 0.70)
    s2 = np.maximum(p.box((-0.195, -0.150, 0.70), (0.195, 0.150, 0.975), 0.045), -coat) <= 1e-6
    p.put(s2 & (np.abs(ax - 0.1125) < 0.023), "hide", 0.42 + 0.25 * (np.abs(ax - 0.1125) < 0.008))
    p.sprite(["GG.", "GG."], -0.135, 0.855, {"G": ("steel", 0.7, 1)})
    p.sprite([".GG", ".GG"], 0.090, 0.855, {"G": ("steel", 0.7, 1)})
    # belt
    b = (z > 0.6301) & (z < 0.6749)
    p.put(b & (p.box((-0.195, -0.150, 0.58), (0.195, 0.150, 0.72), 0.03) <= 1e-6), "band", 0.45 + 0.35 * (np.abs(z - 0.6525) < 0.008) * (np.floor((x + y) / V) % 4 == 0))
    p.sprite(["GGGGGG", "GDDDDG", "GGGGGG"], -0.045, 0.675, {"G": ("gold", 0.72, 1), "D": ("gold", 0.25)})
    # pouches, a coil of rope on his right hip
    for x0, x1, y0, y1, m in ((0.120, 0.210, -0.180, -0.105, "hide"), (0.180, 0.240, -0.045, 0.060, "hide"), (-0.195, -0.120, 0.105, 0.180, "hide")):
        q = p.put(p.box((x0, y0, 0.555), (x1, y1, 0.645), 0.015), m, 0.55)
        p.dye(q & (z > 0.615), m, 0.85)
        p.dye(q & (z > 0.600) & (z < 0.615), m, 0.12)
    p.sprite(["GG", "GG"], 0.150, 0.630, {"G": ("gold", 0.7, 1)})
    for k, r in enumerate((0.075, 0.060)):
        d = np.maximum(np.abs(np.hypot(y - 0.015, z - 0.585) - r) - 0.011, np.abs(x + 0.2175 - 0.0 * k) - 0.016)
        p.put(d, "rope", 0.45 + 0.40 * (np.floor(np.arctan2(z - 0.585, y - 0.015) * 4.0) % 2))
    p.put(p.box((-0.240, 0.0, 0.615), (-0.180, 0.030, 0.690)), "hide", 0.7)
    return p


def head():
    p = Part("head", (-0.30, -0.27, 0.93), (0.30, 0.30, 1.44), "head")
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    skull = p.box((-0.210, -0.195, 0.975), (0.210, 0.195, 1.395), 0.045)
    jaw = np.maximum(skull, (ax + 0.55 * np.clip(1.035 - z, 0, 1) - 0.197))
    p.put(jaw, "skin", 0.62 + 0.10 * wave(1.0, 1.2, z) - 0.18 * wave(1.02, 0.98, z) - 0.10 * wave(0.12, 0.2, ax))
    for sx in (-1, 1):
        q = p.put(p.box((min(0.195 * sx, 0.240 * sx), -0.045, 1.080), (max(0.195 * sx, 0.240 * sx), 0.030, 1.170), 0.015), "skin", 0.62)
        p.dye(q & (ax > 0.225) & (np.abs(y + 0.0075) < 0.016) & (np.abs(z - 1.125) < 0.024), "blush", 0.2)
    # ---- the face
    eye = {"K": ("lash", 0.5, 1), "k": ("lash", 0.5), "W": ("white", 0.5), "w": ("skin", 0.30), "H": ("shine", 0.5), "h": ("iris", 1.0), "D": ("iris", 0.12), "M": ("iris", 0.56), "L": ("iris", 0.84), "P": ("lash", 0.5)}
    right = ["KKKKKK",
             "KDDDDK",
             "WHHDDM",
             "WHHPPM",
             "WMPPML",
             "MMPPML",
             "LLLLhL",
             ".LhhL."]
    left = ["KKKKKK",
            "KDDDDK",
            "MHHDDW",
            "MHHPPW",
            "LMPPMW",
            "LMPPMM",
            "LLLhLL",
            ".LhhL."]
    p.sprite(right, -0.150, 1.185, eye)
    p.sprite(left, 0.060, 1.185, eye)
    p.sprite(["K."], -0.165, 1.170, eye), p.sprite([".K"], 0.135, 1.170, eye)
    brow = {"B": ("brow", 0.7)}
    p.sprite([".BBBB.", "B....."], -0.150, 1.230, brow)
    p.sprite([".BBBB.", ".....B"], 0.060, 1.245, brow)
    p.sprite(["NN"], -0.015, 1.080, {"N": ("skin", 0.90, 1)})
    p.sprite(["nn"], -0.015, 1.065, {"n": ("skin", 0.25)})
    p.sprite(["M......M", "MTTTTTTM", ".MMMMMM."], -0.060, 1.035, {"M": ("mouth", 0.35), "T": ("teeth", 0.5)})
    p.sprite(["bbb", "bbb"], -0.180, 1.065, {"b": ("blush", 0.5)}), p.sprite(["bbb", "bbb"], 0.135, 1.065, {"b": ("blush", 0.5)})
    p.sprite(["f.f", ".f."], -0.165, 1.065, {"f": ("freckle", 0.5)}), p.sprite(["f.f", ".f."], 0.120, 1.065, {"f": ("freckle", 0.5)})
    p.sprite(["PPPP", "PSSP"], 0.120, 1.035, {"P": ("shirt", 0.75, 1), "S": ("shirt", 0.2, 1)})      # a plaster
    for rows, xx in ((["ssssss"] * 7 + ["KKKKKK"], -0.150), (["ssssss"] * 7 + ["KKKKKK"], 0.060)):
        p.lid(rows, xx, 1.183, -0.1968, {"s": ("skin", 0.55), "K": ("lash", 0.5)})
    # ---- hair: a cap, a fringe of locks, sideburns, layered ends behind
    n = lambda a, k: np.sin(np.floor(a / 0.030) * 12.9898 + k) * 0.5 + 0.5           # noqa: E731  (one value to each lock)
    around = np.where(np.abs(y) > 0.19, x, y)
    ring = np.exp(-((z - 1.255 - 0.012 * np.sin(around * 90)) / 0.026) ** 2)
    tone = 0.36 + 0.24 * n(around, 1.0) + 0.30 * ring - 0.22 * wave(1.10, 1.0, z)
    full = 0.030 * np.maximum(np.sin(np.pi * np.clip((1.40 - z) / 0.40, 0, 1)), 0) ** 0.8         # fuller at the ears, drawn in at the nape
    def cap(g):
        ex, ey = np.maximum(ax - (0.165 + full), 0), np.maximum(np.abs(y - 0.0075) - (0.150 + full), 0)
        return (np.hypot(ex, ey) < 0.060 + g) & (z < 1.410)
    hem = 0.990 + 0.060 * n(around, 3.0) + 0.09 * wave(0.12, 0.02, y)
    back = cap(0) & (y > 0.030) & (z > hem)
    side = cap(0) & (y <= 0.030) & (y > -0.105) & (z > 1.155 + 0.030 * n(y, 5.0)) & (ax > 0.18)
    front = cap(0) & (y <= -0.105) & (z > 1.300)
    p.put(back | side | front, "hair", tone)
    lift = np.sin(np.floor(around / 0.060 + 0.5) * 12.9898 + 7.0) * 0.5 + 0.5                                 # every other lock lies over its neighbours, and ends higher
    p.put(cap(0.0151) & (y > 0.030) & (lift > 0.35) & (z > hem + 0.045 + 0.06 * n(around, 9.0)), "hair", tone + 0.10)
    p.put(cap(0.0301) & (y > 0.10) & (lift > 0.72) & (z > hem + 0.120), "hair", tone + 0.16)
    #            x0     wide  tip z   proud
    for x0, w, tip, up in ((-0.210, 3, 1.200, 1), (-0.165, 2, 1.245, 0), (-0.135, 3, 1.230, 1), (-0.090, 2, 1.275, 0), (-0.060, 3, 1.245, 1), (-0.015, 2, 1.285, 0),
                           (0.015, 3, 1.230, 1), (0.060, 2, 1.260, 0), (0.090, 3, 1.245, 1), (0.135, 2, 1.215, 0), (0.165, 3, 1.230, 1)):
        for k in range(int(round((1.395 - tip) / V))):
            zz, thin = tip + k * V, max(0, w - 1 - k)
            lo, hi = x0 + (thin * V if x0 >= 0 else 0), x0 + w * V - (thin * V if x0 < 0 else 0)
            p.put((x > lo) & (x < hi) & (z > zz) & (z < zz + V) & (y < -0.18) & (y > -0.195 - V * (1 + up)), "hair", tone + 0.10 * up + 0.10 * (x < lo + V))
    for sx in (-1, 1):                                    # sideburns
        a, b = sorted((0.195 * sx, 0.240 * sx))
        for y0, tip in ((-0.180, 1.065), (-0.135, 1.035), (-0.090, 1.095)):
            q = (x > a) & (x < b) & (y > y0) & (y < y0 + 0.045) & (z > tip) & (z < 1.38)
            p.put(q & ((z > tip + 0.03) | (y < y0 + 0.03)), "hair", tone + 0.05)
    # his tail of hair, tied with teal
    tail = bc.spring("hairTail", [(0, 0.225, 1.170), (0, 0.285, 1.110), (0, 0.300, 1.020), (0, 0.285, 0.945)], "head")
    q = Part("tail", (-0.09, 0.18, 0.90), (0.09, 0.39, 1.23), "head")
    line = [(0, 0.225, 1.170), (0, 0.285, 1.120), (0, 0.305, 1.040), (0, 0.292, 0.945)]
    d = q.path(line, [0.040, 0.056, 0.050, 0.014])
    q.put(d, "hair", 0.42 + 0.30 * np.exp(-((q.t - 0.45) / 0.14) ** 2) + 0.14 * (np.floor(q.x / 0.030) % 2) - 0.2 * q.t)
    q.put(q.box((-0.045, 0.210, 1.125), (0.045, 0.270, 1.185), 0.015), "scarf", 0.7)
    q.hang((q.y > 0.24) & (q.z < 1.12), tail)
    return [p, q]


def hat():
    p = Part("hat", (-0.39, -0.39, 1.29), (0.39, 0.39, 1.65), "head")
    x, y, z = p.x, p.y, p.z
    r = np.sqrt((x / 0.360) ** 2 + ((y - 0.005) / 0.375) ** 2)
    curl = 1.365 + 0.062 * np.clip((np.abs(x) - 0.19) / 0.17, 0, 1) ** 1.5 - 0.030 * np.clip(-(y + 0.18) / 0.19, 0, 1) - 0.015 * np.clip((y - 0.18) / 0.19, 0, 1)
    brim = (r < 1) & (z > curl) & (z < curl + 0.030)
    p.put(brim, "felt", 0.62 - 0.16 * (z < curl + 0.015) + 0.06 * np.sin(np.arctan2(y, x) * 9))
    p.dye(brim & (r > 0.945), "band", 0.75)
    t = np.clip((np.floor(z / 0.045 + 0.34) * 0.045 - 1.38) / 0.21, 0, 1)
    crown = p.box((-0.200, -0.190, 1.30), (0.200, 0.190, 1.590), 0.06) <= 1e-6
    crown &= (np.abs(x) < 0.198 - 0.040 * t) & (np.abs(y) < 0.190 - 0.030 * t) & (z > 1.365)
    dent = (np.abs(x) < 0.035 + 0.02 * (y < 0)) & (np.abs(y) < 0.135) & (z > 1.545 + 0.03 * np.clip((y + 0.1) / 0.2, 0, 1))
    pinch = (np.abs(x) < 0.030) & (z > 1.560)              # the crease from front to back
    p.put(crown & ~dent & ~pinch, "felt", 0.55 + 0.22 * t + 0.05 * np.sin(x * 60 + y * 40))
    grown = (np.abs(x) < 0.213 - 0.040 * t) & (np.abs(y) < 0.205 - 0.030 * t) & (np.hypot(np.maximum(np.abs(x) - 0.14, 0), np.maximum(np.abs(y) - 0.13, 0)) < 0.076 - 0.03 * t)
    p.put(grown & (z > 1.38) & (z < 1.44), "band", 0.45 + 0.4 * (np.abs(z - 1.4325) < 0.008) * (np.floor((x + y) / V) % 3 != 0))
    # goggles pushed up on the band
    for sx in (-1, 1):
        rr = np.hypot(x - 0.0825 * sx, z - 1.4475)
        p.put((rr < 0.0665) & (y > -0.255) & (y < -0.17), "gold", 0.60 + 0.3 * (z > 1.47))
        p.dye((rr < 0.0665) & (rr > 0.052) & (y < -0.240) & (np.floor(np.arctan2(z - 1.4475, x - 0.0825 * sx) * 2.55) % 2 == 0), "gold", 0.25)
        glass = (rr < 0.050) & (y < -0.225)
        p.cut(glass & (y < -0.240))
        p.dye(glass & (y > -0.240), "glass", 0.55 - 0.45 * (z - 1.4475) / 0.05 * -1)
        for a, b in ((-0.030, 0.015), (-0.015, 0.030), (0.0, 0.030)):
            p.dye(glass & (np.abs(x - 0.0825 * sx - a) < 0.0076) & (np.abs(z - 1.4475 - b) < 0.0076) & (y > -0.240), "shine", 0.5)
    p.put(p.box((-0.0225, -0.240, 1.440), (0.0225, -0.180, 1.470)), "gold", 0.4)
    p.put(grown & (np.abs(z - 1.4475) < 0.016) & (np.abs(x) > 0.12), "hide", 0.35)
    # a long feather from a clasp at the band on his left, laid back
    f = Part("feather", (-0.12, -0.03, -0.03), (0.12, 0.03, 0.36), "head", vx.at((0.205, 0.070, 1.435), vx.frame((-0.40, -0.62, -0.95), (1, 0.1, -0.2))))
    u = np.clip(f.z / 0.33, 0, 1)
    mid = 0.055 * u ** 2.0
    wide = 0.050 * np.sin(np.pi * np.clip(u * 0.93 + 0.05, 0, 1)) ** 0.75
    barb = np.abs(f.x - mid) < wide - 0.016 * (np.floor((f.z - np.abs(f.x - mid) * 0.8) / V) % 4 == 0)
    f.put(barb & (np.abs(f.y) < V) & (f.y > 0) & (f.z > 0.03) & (f.z < 0.33), "red", 0.30 + 0.75 * u + 0.12 * (np.floor((f.z - np.abs(f.x - mid)) / 0.030) % 2))
    f.dye((np.abs(f.x - mid) < 0.0076) & (f.z > 0), "knit", 0.8)
    f.dye((u > 0.86), "knit", 0.9)
    f.put((np.abs(f.x - mid) < 0.0076) & (f.y > -V) & (f.y < 0) & (f.z > -0.015) & (f.z < 0.27), "knit", 0.5)
    p.put(p.box((0.195, 0.045, 1.395), (0.240, 0.105, 1.455), 0.0), "gold", 0.7)
    p.sprite(["CC", "CC"], 0.060, 1.440, {"C": ("crystal", 0.7, 1)}, way="+x")
    return [p, f]


def scarf():
    p = Part("scarf", (-0.24, -0.24, 0.84), (0.24, 0.24, 1.02), "chest")
    x, y, z = p.x, p.y, p.z
    a = np.arctan2(x, -y)
    out = p.box((-0.195, -0.180, 0.885), (0.195, 0.165, 0.975), 0.045)
    fold = np.sin(a * 7 + z * 120)
    p.put(np.maximum(out, -p.box((-0.10, -0.09, 0.8), (0.10, 0.09, 1.1), 0.03)) - 0.006 * (fold > 0.55), "scarf", 0.50 + 0.22 * fold + 0.15 * wave(0.9, 0.98, z))
    drape = p.box((-0.120, -0.210, 0.840), (0.135, -0.135, 0.930), 0.03)
    p.put(drape, "scarf", 0.62 + 0.25 * np.sin((x * 0.6 + z) * 130))
    # two tails from a knot at the nape, over the pack
    k = Part("tails", (-0.18, 0.12, 0.40), (0.18, 0.42, 1.02), "chest")
    for i, (x0, x1, w, end, m) in enumerate(((0.030, 0.0825, 0.045, 0.495, 0), (-0.030, -0.0525, 0.0375, 0.615, 1))):
        line = [(x0, 0.150, 0.960), (x0 * 0.6 + x1 * 0.4, 0.255, 0.960), (x1, 0.330, 0.885), (x1, 0.345, 0.5 * (0.885 + end)), (x1, 0.345, end)]
        names = bc.spring(f"scarfTail{i}", line, "chest")
        flat = [(0.0, p_[1], p_[2]) for p_ in line]
        kx = np.interp(k.y, [0.15, 0.33], [x0, x1])
        keep = k.x.copy()
        k.x = k.x * 0
        d = k.path(flat, [0.018] * 5)
        k.x = keep
        s = (d < 0) & (np.abs(k.x - kx) < w) & (k.z > end)
        run = np.where(k.y > 0.30, 0.885 - k.z + 0.18, k.y - 0.15)
        stripe = (np.floor((0.60 - (k.z - end)) / 0.030) % 2 == 0) & (k.z < end + 0.120) & (k.z > end + 0.03)
        k.put(s, "scarf", 0.42 + 0.20 * np.sin(run * 60 + i) + 0.16 * (np.abs(k.x - kx) > w - 0.016))
        k.dye(s & stripe, "knit", 0.6)
        k.cut(s & (k.z < end + 0.030) & (np.floor((k.x + 0.3) / V) % 2 == 0))
        k.dye(s & (k.z < end + 0.030), "knit", 0.8)
        k.hang(s, names)
    k.put(k.box((-0.045, 0.135, 0.930), (0.060, 0.195, 0.990), 0.015), "scarf", 0.75)
    k.free[k.box((-0.045, 0.135, 0.930), (0.060, 0.195, 0.990), 0.015) <= 1e-6] = 0
    n = Part("neck", (-0.09, -0.09, 0.87), (0.09, 0.12, 1.02), "neck")
    n.put(n.box((-0.075, -0.075, 0.885), (0.075, 0.090, 1.005), 0.03), "skin", 0.30)
    return [p, k, n]


def pack():
    p = Part("pack", (-0.27, 0.09, 0.48), (0.27, 0.36, 0.99), "chest")
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    b = p.put(p.box((-0.150, 0.120, 0.630), (0.150, 0.285, 0.870), 0.03), "hide", 0.50 + 0.16 * wave(0.64, 0.86, z) + 0.05 * np.sin(x * 60) * np.sin(z * 70))
    flap = p.put(np.maximum(p.box((-0.165, 0.105, 0.60), (0.165, 0.300, 0.885), 0.03), 0.765 + 0.030 * (ax < 0.09) * -1 - z), "red", 0.52 + 0.20 * wave(0.76, 0.88, z))
    p.dye(flap & (z < 0.750 + 0.030 * (ax > 0.09) + 0.0001) & (y > 0.28), "red", 0.95)
    p.dye(flap & (np.abs(z - 0.8025) < 0.008) & (y > 0.28) & (np.floor(x / V) % 3 != 0), "seam", 0.8)
    for sx in (-1, 1):
        s = (np.abs(x - 0.0975 * sx) < 0.0151) & (y > 0.285)
        p.put(s & (y < 0.315) & (z > 0.66) & (z < 0.855), "band", 0.65)
        p.sprite(["GG", "gg", "GG"], 0.0975 * sx - 0.015, 0.765, {"G": ("gold", 0.8, 1), "g": ("gold", 0.3)}, way="+y")
    p.sprite(["..DD..", ".DLLD.", "DLSSLD", "DLSSLD", ".DLLD.", "..DD.."], -0.045, 0.735, {"D": ("gold", 0.35, 1), "L": ("gold", 0.8, 1), "S": ("crystal", 0.75, 1)}, way="+y")
    # side pockets: a bottle on his left, maps on his right
    for sx in (-1, 1):
        lo, hi = sorted((0.135 * sx, 0.210 * sx))
        q = p.put(p.box((lo, 0.150, 0.630), (hi, 0.255, 0.735), 0.015), "hide", 0.68)
        p.dye(q & (z > 0.705), "band", 0.8)
    p.put(np.maximum(np.hypot(x - 0.180, y - 0.2025) - 0.0315, np.abs(z - 0.765) - 0.060), "glass", 0.62)
    p.put(np.maximum(np.hypot(x - 0.180, y - 0.2025) - 0.0200, np.abs(z - 0.840) - 0.022), "wood", 0.85)
    for i, (yy, zz) in enumerate(((0.1875, 0.900), (0.2250, 0.870))):
        q = p.put(np.maximum(np.hypot(x + 0.1725, y - yy) - 0.0215, np.maximum(0.70 - z, z - zz)), "paper", 0.6 + 0.2 * i)
        p.dye(q & (np.abs(z - zz + 0.0525) < 0.008), "red", 0.6)
    # the bedroll slung below
    r = np.hypot(y - 0.2175, z - 0.5625)
    roll = p.put(np.maximum(r - 0.0690, ax - 0.2101), "red", 0.42 + 0.25 * (np.floor(ax / 0.030) % 2))
    p.dye(roll & (np.abs(ax - 0.1650) < 0.0151), "knit", 0.7)
    spiral = np.floor(r / V + np.arctan2(z - 0.5625, y - 0.2175) / (2 * np.pi) * 2) % 2 == 0
    p.dye(roll & (ax > 0.195), "knit", 0.75), p.dye(roll & (ax > 0.195) & spiral, "red", 0.35)
    p.put((np.abs(r - 0.0750) < 0.0101) & (np.abs(ax - 0.0975) < 0.0151), "band", 0.6)
    # a pan at his left hand's side of the pack
    return p


def chick():
    p = Part("chick", (-0.15, 0.15, 0.84), (0.06, 0.36, 1.08), "chest")
    c = (-0.0525, 0.2475)
    x, y, z = p.x - c[0], p.y - c[1], p.z
    body = p.put(p.box((c[0] - 0.0526, c[1] - 0.0526, 0.870), (c[0] + 0.0526, c[1] + 0.0526, 0.990), 0.020), "chick", 0.55 + 0.30 * wave(0.89, 0.985, z))
    p.dye(body & (z < 0.915) & (y > 0.03) & (np.abs(x) < 0.03), "chick", 1.0)
    legend = {"E": ("lash", 0.5), "e": ("shine", 0.5), "B": ("beak", 0.7, 1), "b": ("beak", 0.2, 1), "p": ("blush", 0.6)}
    p.sprite(["eE..Ee"[::1], "EE..EE", "p.BB.p", "..bb.."], c[0] - 0.045, 0.975, legend, way="+y")
    for sx in (-1, 1):
        lo, hi = sorted((c[0] + 0.0526 * sx, c[0] + 0.0676 * sx))
        p.put(p.box((lo, c[1] - 0.030, 0.900), (hi, c[1] + 0.030, 0.945)), "chick", 0.30)
    p.put(p.box((c[0] - 0.0075, c[1] - 0.0075, 0.990), (c[0] + 0.0075, c[1] + 0.0075, 1.005)), "leaf", 0.3)
    p.put(p.box((c[0] - 0.0375, c[1] - 0.0075, 1.005), (c[0] - 0.0075, c[1] + 0.0225, 1.020)), "leaf", 0.75)
    p.put(p.box((c[0] + 0.0075, c[1] - 0.0225, 1.005), (c[0] + 0.0375, c[1] + 0.0075, 1.020)), "leaf", 0.95)
    return p


def arm():
    p = Part("arm.L", (-0.12, -0.12, -0.48), (0.12, 0.12, 0.09), [("forearm.L",), (-ARM * 0.5, 0.034, "upper_arm.L")], vx.at(SH, vx.frame(D)))
    x, y, z = p.x, p.y, p.z
    m = np.maximum(np.abs(x), np.abs(y))
    p.put(p.box((-0.045, -0.045, -0.36), (0.045, 0.045, -0.20), 0.0), "skin", 0.55)
    s = p.put(p.box((-0.060, -0.060, -0.240), (0.060, 0.060, 0.060), 0.030), "coat", 0.52 + 0.16 * wave(-0.2, 0.05, z) + 0.08 * np.sin(z * 100 + x * 30))
    p.dye(s & (np.abs(z + 0.0075) < 0.008) & (np.floor((x + y) / V) % 3 != 0), "coat", 0.15)
    cuff = p.put(p.box((-0.075, -0.075, -0.255), (0.075, 0.075, -0.210), 0.015), "fleece", 0.62)
    p.dye(cuff & (z > -0.225), "coat", 0.92)
    # a badge on the shoulder: a compass rose
    p.sprite([".SSSS.", "SDDRDS", "SDRRDS", "SDWWDS", "SDWDDS", ".SSSS."], -0.045, -0.030, {"S": ("gold", 0.7, 1), "D": ("scarf", 0.2, 1), "R": ("red", 0.8, 1), "W": ("white", 0.5, 1)}, way="+x")
    # glove: flared cuff with a strap, the fingers bare
    g = np.clip((z + 0.345) / 0.060, 0, 1)
    p.put((m < 0.0525 + 0.022 * g) & (z > -0.345) & (z < -0.285), "hide", 0.48 + 0.25 * g)
    p.dye((m > 0.05) & (np.abs(z + 0.2925) < 0.008), "band", 0.9)
    p.put((m < 0.0601) & (np.abs(z + 0.3375) < 0.0151), "band", 0.35)
    p.sprite(["GG", "GG"], -0.015, -0.3225, {"G": ("gold", 0.75, 1)}, way="+x")
    a, p = p, Part("hand.L", (-0.09, -0.09, -0.45), (0.09, 0.09, -0.28), "hand.L", p.M)               # (a block of its own that turns inside the cuff)
    x, y, z = p.x, p.y, p.z
    f = p.put(p.box((-0.045, -0.045, -0.435), (0.045, 0.045, -0.300), 0.0151), "hide", 0.60)
    p.dye(f & (z < -0.390), "skin", 0.62)
    p.dye(f & (z < -0.390) & (np.floor((y + 0.045) / 0.030) % 2 == 1), "skin", 0.42)
    p.dye(f & (x > 0.030) & (np.abs(z + 0.3675) < 0.016) & (np.floor((y + 0.045) / V) % 2 == 0), "steel", 0.8)     # knuckle studs
    p.put(p.box((-0.060, -0.060, -0.405), (-0.015, -0.030, -0.360), 0.0), "hide", 0.75)                               # thumb
    return a, p


def leg():
    p = Part("leg.L", (0.0, -0.12, 0.10), (0.24, 0.12, 0.62), [("foot.L",), (0.105, 0.012, "shin.L"), (0.335, 0.034, "thigh.L")])
    x, y, z = p.x - 0.105, p.y, p.z
    puff = 0.012 * np.exp(-((z - 0.2775) / 0.020) ** 2)
    m = np.maximum(np.abs(x) - 0.075 - puff, np.abs(y) - 0.0825 - puff)
    q = p.put((m < 0) & (z > 0.165) & (z < 0.600) & (np.hypot(np.maximum(np.abs(x) - 0.055, 0), np.maximum(np.abs(y) - 0.06, 0)) < 0.030 + puff), "pants",
              0.42 + 0.22 * wave(0.2, 0.55, z) + 0.10 * np.sin(z * 95 + y * 40) * (z < 0.32))
    # knee pad, cargo pocket on the outside
    p.sprite(["HHHHHH", "HLLLLH", "HLGGLH", "HLLLLH", "HHHHHH", ".HHHH."], 0.060, 0.390, {"H": ("hide", 0.40, 1), "L": ("hide", 0.72, 1), "G": ("steel", 0.75, 1)})
    p.dye(q & (np.abs(z - 0.3375) < 0.016) & (y > -0.07), "hide", 0.35)
    p.sprite(["DDDDDDD", "DDDGDDD", "LLLLLLL", "LLLLLLL", "LLLLLLL", "SSSSSSS"], -0.045, 0.510, {"D": ("pants", 0.22, 1), "G": ("gold", 0.7, 1), "L": ("pants", 0.72, 1), "S": ("pants", 0.4, 1)}, way="+x")
    return p


def boot():
    p = Part("boot.L", (0.0, -0.24, -0.015), (0.225, 0.15, 0.27), [("foot.L",), (0.135, 0.018, "shin.L")])
    x, y, z = p.x - 0.105, p.y, p.z
    ax = np.abs(x)
    sole = p.put(np.maximum(np.maximum(ax - 0.0826, np.abs(y + 0.0375) - 0.1426), np.maximum(z - 0.030, -z)), "sole", 0.45)
    corner = (ax > 0.067) & (np.abs(y + 0.0375) > 0.127)
    p.cut(corner)
    p.dye(sole & (z > 0.015), "sole", 0.95)
    p.cut(sole & (z < 0.015) & (np.floor((y + 0.3) / 0.030) % 2 == 0) & (ax > 0.052))
    shell = p.box((0.105 - 0.075, -0.180, 0.0), (0.105 + 0.075, 0.090, 0.120), 0.030)
    q = p.put((shell <= 1e-6) & (z > 0.030), "hide", 0.45 + 0.15 * wave(0.03, 0.12, z))
    p.dye(q & (y < -0.120), "band", 0.62 + 0.2 * (z > 0.075))
    p.dye(q & (np.abs(y + 0.1275) < 0.008), "seam", 0.6)
    shaft = p.put(p.box((0.105 - 0.075, -0.090, 0.06), (0.105 + 0.075, 0.090, 0.225), 0.0151), "hide", 0.52 + 0.12 * np.sin(z * 90))
    p.dye(shaft & (y > 0.075) & (ax < 0.03), "band", 0.5)
    for k, zz in enumerate((0.105, 0.135, 0.165)):
        p.sprite(["LL..LL", ".LLLL."] if k % 2 else ["L.LL.L", "LL..LL"], 0.060, zz + 0.030, {"L": ("seam", 0.75, 1)})
    cuff = p.put(p.box((0.105 - 0.090, -0.105, 0.195), (0.105 + 0.090, 0.105, 0.240), 0.0151), "fleece", 0.62)
    return p


def pick():
    d = mir(D)
    z = (UP - d * UP.dot(d)).normalized()
    M = vx.at(GRIP_R - z * 0.24, Matrix((d, z.cross(d), z)).transposed())
    p = Part("pick", (-0.33, -0.09, -0.06), (0.33, 0.09, 0.72), "hand.R", M)
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    p.put(np.maximum(np.maximum(ax, np.abs(y)) - 0.0151, np.maximum(-z, z - 0.62)), "wood", 0.45 + 0.35 * (np.floor((z + 0.02 * np.sin(y * 200)) / 0.045) % 2) * 0.6 + 0.2 * (x > 0))
    grip = (np.maximum(ax, np.abs(y)) < 0.0301) & ~((ax > V) & (np.abs(y) > V))
    p.put(grip & (z > 0.150) & (z < 0.330), "hide", 0.40 + 0.35 * (np.floor((z + x * 0.8) / V) % 3 == 0))
    p.put(grip & (((z > 0.0) & (z < 0.045)) | ((z > 0.345) & (z < 0.360))), "gold", 0.65)
    p.put(p.box((-0.015, -0.015, -0.030), (0.015, 0.015, 0.0)), "crystal", 0.6)
    # the head: a steel eye, two crystal blades curving down to their points
    arc = 0.615 - 0.95 * ax ** 2
    half = np.interp(ax, [0.03, 0.10, 0.20, 0.285], [0.050, 0.046, 0.032, 0.008])
    thick = np.interp(ax, [0.03, 0.12, 0.285], [0.031, 0.031, 0.0155])
    blade = (np.abs(z - arc) < half) & (np.abs(y) < thick) & (ax < 0.285)
    facet = (z - arc) / np.maximum(half, 1e-3)
    p.put(blade, "crystal", np.clip(0.40 + 0.32 * facet + 0.25 * (ax > 0.22) - 0.18 * (np.floor((ax * 1.2 + z) / 0.045) % 2), 0, 1))
    p.put(p.box((-0.060, -0.045, 0.555), (0.060, 0.045, 0.675), 0.0151), "steel", 0.45 + 0.35 * wave(0.56, 0.67, z))
    p.put((np.abs(ax - 0.0675) < 0.0151) & (np.abs(z - arc) < 0.060) & (np.abs(y) < 0.0451), "gold", 0.70)
    for way in ("-y", "+y"):
        p.sprite([".GG.", "GCCG", "GCCG", ".GG."], -0.030, 0.645, {"G": ("gold", 0.6, 1), "C": ("crystal", 0.85, 1)}, way=way)
    p.put(p.box((-0.015, -0.015, 0.675), (0.015, 0.015, 0.705)), "gold", 0.8)
    return p


def lantern():
    bc.spring("lantern", [GRIP_L, GRIP_L - Vector((0, 0, 0.20))], "hand.L")
    p = Part("lantern", (-0.12, -0.12, -0.33), (0.12, 0.12, 0.06), "spring_lantern_0", vx.at(GRIP_L))
    x, y, z = p.x, p.y, p.z
    ax, ay = np.abs(x), np.abs(y)
    m = np.maximum(ax, ay)
    r = np.hypot(x, z + 0.045)
    p.put((np.abs(r - 0.052) < 0.0101) & (ay < V) & (y > 0) & (z > -0.060), "iron", 0.8)                                  # bail
    p.put((m < 0.030) & (z > -0.090) & (z < -0.075), "gold", 0.7)
    for k, w in enumerate((0.045, 0.060, 0.075)):
        p.put((m < w + 1e-4) & (z > -0.105 - k * V) & (z < -0.090 - k * V), "iron", 0.75 - 0.15 * k)
    p.dye((m > 0.0601) & (z > -0.135) & (z < -0.12) & ((ax > 0.06) & (ay > 0.06)), "gold", 0.8)
    p.put((m < 0.0601) & (z > -0.240) & (z < -0.135), "flame", np.clip(1.0 - 4.5 * np.hypot(np.minimum(ax, ay), (z + 0.200) * 0.7), 0.0, 1))
    post = (ax > 0.0449) & (ay > 0.0449) & (m < 0.0751) & (np.minimum(ax, ay) < 0.0751)
    p.put(post & (z > -0.240) & (z < -0.135), "iron", 0.45)
    p.put((m < 0.0751) & (np.abs(z + 0.1875) < 0.0076) & (m > 0.0599) & (np.minimum(ax, ay) > 0.03), "iron", 0.5)
    for k, w in enumerate((0.0751, 0.0601)):
        p.put((m < w) & (z > -0.255 - k * V) & (z < -0.240 - k * V), "iron" if k == 0 else "gold", 0.6)
    return p


def parts():
    bc.COLLIDER["extra"] += [("pack_onlyscarfTail", "chest", (-0.06, 0.185, 0.76), (0.06, 0.185, 0.76), 0.120),
                             ("roll_onlyscarfTail", "chest", (-0.15, 0.2175, 0.5625), (0.15, 0.2175, 0.5625), 0.075)]
    (a, h), l, b = arm(), leg(), boot()
    out = [torso(), scarf(), head(), hat(), pack(), chick(), a, a.mirrored("arm.R"), h, h.mirrored("hand.R"), l, l.mirrored("leg.R"), b, b.mirrored("boot.R"), pick(), lantern()]
    return [q for p in out for q in (p if isinstance(p, list) else [p])]


# ---- clips ----------------------------------------------------------------------------------------------------------------------------------------------

REST = (Vector((-0.300, -0.200, 0.800)), Vector((-0.14, 0.62, 0.80)))                 # the pick over his shoulder: (hand, way of the shaft)


def take(arm, f, point=REST[0], up=REST[1], pole=(-0.7, 0.5, -0.6), frame="chest", roll=0.0):
    ap.take(arm, "R", (WRIST_R, GRIP_R, UP), f, point, up, pole, frame=frame, roll=roll)


def lamp(arm, f, out=12, fwd=-18, bend=-50, swing=0):
    """The lantern arm: held a little out, the forearm forward."""
    P = arm.pose.bones
    key_rot(P["upper_arm.L"], f, x=fwd, z=-out)
    key_rot(P["forearm.L"], f, x=bend)
    ap.turn(arm, "hand.L", f, Matrix.Rotation(math.radians(swing), 3, "X"))               # (the fist hangs from the wrist, or the lantern would stick out)


def free(arm):
    """Forget the shared clip's keys of both arms."""
    act = arm.animation_data.action
    for c in [c for c in act.fcurves if any(b in c.data_path for b in ("upper_arm.", "forearm.", "hand."))]:
        act.fcurves.remove(c)


def idle_keys(arm):
    P = arm.pose.bones
    for f, k, s in ((1, 0.0, 0.0), (16, 0.7, 1.0), (31, 0.0, 0.0), (46, 0.7, -1.0), (61, 0.0, 0.0)):
        key_loc(P["hips"], f, (0.004 * s, -0.006 * k, 0))
        key_rot(P["hips"], f, y=5, z=-1.2 * s)
        key_rot(P["spine"], f, z=1.0 * s, x=1.0 * k)
        key_rot(P["chest"], f, x=-2.5 * k, y=3)
        key_rot(P["head"], f, x=1.8 * k, z=2.5 * s, y=-6 + 3 * s)
        for q, sx in (("L", 1), ("R", -1)):
            key_rot(P[f"thigh.{q}"], f, x=-2 * k, z=-3 * sx + 1.2 * s)
            key_rot(P[f"shin.{q}"], f, x=4 * k)
            key_rot(P[f"foot.{q}"], f, x=-2 * k, z=3 * sx)
        lamp(arm, f, 14 + 2 * s, -16 - 3 * k, -48 - 4 * k)
        take(arm, f, REST[0] + Vector((0, 0, 0.008 * k)), REST[1] + Vector((0, 0.03 * k, 0)))


def walk_keys(arm):
    bc.walk_keys(arm)
    free(arm)
    P = arm.pose.bones
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, y=-4 * s, z=2.5 * s)
        lamp(arm, f, 14, -14 + 12 * s, -40 - 6 * s)
        take(arm, f, REST[0] + Vector((0, 0.012 * s, 0.008 * c)), REST[1] + Vector((0, 0.05 * s, 0)))


def run_keys(arm):
    """Leaning in, the pick carried low beside him with its head in front, the lantern flying."""
    bc.run_keys(arm)
    free(arm)
    P = arm.pose.bones
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, x=-13, y=-4 * s, z=2 * s)
        lamp(arm, f, 26, 30 * s - 8, -62)
        take(arm, f, (-0.330, -0.060 + 0.055 * s, 0.640 + 0.010 * c), (-0.24, -0.88, 0.34 + 0.08 * s), pole=(-0.7, 0.8, 0.1))


def jump_keys(arm):
    bc.jump_keys(arm)
    free(arm)
    low, high = (Vector((-0.330, -0.030, 0.640)), Vector((-0.25, -0.80, 0.35))), (Vector((-0.390, -0.090, 0.930)), Vector((-0.45, 0.10, 1.0)))
    for f, k, z in ((1, None, 14), (9, 0.0, 10), (13, 0.7, 45), (19, 1.0, 70), (26, 0.8, 55), (30, 0.3, 30), (40, None, 14)):
        p, u = REST if k is None else (low[0].lerp(high[0], k), low[1].lerp(high[1], k))
        lamp(arm, f, z, -16, -48 if k is None else -30)
        take(arm, f, p, u, pole=(-0.7, 0.6, -0.3))


def wave_keys(arm):
    """Lifts the lantern high and swings it: over here!"""
    P = arm.pose.bones
    for f, k, w in ((1, 0, 0), (8, 1, 0), (14, 1, 1), (20, 1, -1), (26, 1, 1), (32, 1, -1), (40, 0, 0)):
        key_rot(P["upper_arm.L"], f, x=-16 * (1 - k) - 30 * k, z=-14 - 100 * k)
        key_rot(P["forearm.L"], f, x=-48 * (1 - k), z=-(18 + 16 * w) * k)
        key_rot(P["hips"], f, y=5, z=2 * w * k)
        key_rot(P["chest"], f, z=5 * k, y=3 + 5 * k)
        key_rot(P["head"], f, z=-7 * k + 2 * w, y=-6 + 10 * k, x=-6 * k)
        key_loc(P["hips"], f, (0, 0.012 * k * abs(w), 0))
        ap.turn(arm, "hand.L", f, Matrix.Rotation(math.radians(-14 * w * k), 3, "Y"))
        take(arm, f)


def hit_keys(arm):
    bc.hit_keys(arm)
    free(arm)
    P = arm.pose.bones
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        key_rot(P["head"], f, x=-13 * k, z=6 * k)
        lamp(arm, f, 14 + 45 * k, -16 + 10 * k, -48 + 20 * k)
        take(arm, f, REST[0].lerp(Vector((-0.360, -0.200, 0.800)), k), REST[1].lerp(Vector((-0.55, 0.20, 0.90)), k))


def _strike(arm, seq):
    """frame, drop, forward, twist (+ to his left), lean, hand and shaft (seen from the chest), left foot forward, right foot back, lamp out, and how far
    the feet are drawn up"""
    P = arm.pose.bones
    J = {k: Vector(v) for k, v in JOINTS.items()}
    for f, drop, fwd, tn, lean, hand, shaft, fl, fr, out, *up in seq:
        ul, ur = up[0] if up else (0, 0)
        key_rot(P["hips"], f, y=tn * 0.3)
        mp.stand(arm, J, f, drop=drop, fwd=-fwd, feet={"L": (fl, ul, 60 * ul), "R": (fr, ur, 110 * ur if ur else 24 if fr > 0.08 else 0)})
        key_rot(P["hips"], f, y=tn * 0.3, x=lean * 0.25)
        key_rot(P["spine"], f, y=tn * 0.3, x=lean * 0.45)
        key_rot(P["chest"], f, y=tn * 0.4, x=lean * 0.45)
        key_rot(P["head"], f, y=-tn * 0.75, x=-lean * 0.55)
        lamp(arm, f, out, -16 + lean * 0.8, -48)
        take(arm, f, *(REST if hand is None else (hand, shaft)), pole=(-0.8, 0.3, -0.5))


@bc.hit(14)  # the crystal bites the ground in front of him
def swing_keys(arm):
    """Off the shoulder, up on his toes, and down with everything he has."""
    _strike(arm, [(1, 0.000, 0.00, 5, 0, None, None, 0.00, 0.00, 14),
                  (6, 0.050, -0.04, -26, -4, (-0.360, 0.020, 0.900), (-0.25, 0.85, 0.35), 0.06, 0.02, 40),
                  (10, 0.000, 0.03, -20, -12, (-0.330, -0.060, 1.180), (-0.16, 0.62, 0.72), -0.05, 0.06, 65),
                  (12, 0.030, 0.10, 4, 8, (-0.290, -0.270, 1.060), (-0.02, -0.55, 0.85), -0.16, 0.10, 60),
                  (14, 0.105, 0.15, 24, 27, (-0.230, -0.330, 0.690), (0.10, -0.96, -0.36), -0.20, 0.13, 45),
                  (18, 0.110, 0.15, 25, 29, (-0.225, -0.325, 0.665), (0.10, -0.95, -0.42), -0.20, 0.13, 42),
                  (24, 0.050, 0.07, 12, 10, (-0.290, -0.240, 0.760), (-0.10, -0.40, 0.90), -0.10, 0.06, 26),
                  (31, 0.000, 0.00, 5, 0, None, None, 0.00, 0.00, 14)])


@bc.hit(13)  # the crystal crosses his front
def side_keys(arm):
    """Backhand: hauled round from his left, the lamp swinging the other way."""
    _strike(arm, [(1, 0.000, 0.00, 5, 0, None, None, 0.00, 0.00, 14),
                  (5, 0.040, 0.00, 24, 6, (-0.170, -0.330, 0.820), (0.72, -0.60, -0.32), -0.04, 0.04, 36),
                  (9, 0.065, -0.02, 38, 8, (-0.120, -0.330, 0.800), (0.94, 0.06, -0.34), -0.02, 0.07, 58),
                  (11, 0.065, 0.05, 16, 8, (-0.180, -0.350, 0.850), (0.68, -0.72, -0.12), -0.10, 0.09, 62),
                  (13, 0.050, 0.11, -12, 4, (-0.290, -0.310, 0.930), (-0.08, -0.99, 0.08), -0.17, 0.11, 66),
                  (15, 0.040, 0.11, -32, -2, (-0.360, -0.150, 0.990), (-0.80, -0.48, 0.34), -0.17, 0.10, 70),
                  (18, 0.030, 0.09, -40, -6, (-0.360, -0.020, 1.010), (-0.78, 0.42, 0.46), -0.14, 0.08, 60),
                  (24, 0.020, 0.04, -14, -2, (-0.330, -0.160, 0.900), (-0.40, 0.10, 0.90), -0.05, 0.04, 32),
                  (31, 0.000, 0.00, 5, 0, None, None, 0.00, 0.00, 14)])


@bc.hit(19)  # boots and crystal hit the ground together
def slam_keys(arm):
    """Finisher: a great jump with the pick over his head, knees up, and down on top of it."""
    _strike(arm, [(1, 0.000, 0.00, 5, 0, None, None, 0.00, 0.00, 14),
                  (5, 0.110, -0.02, -20, 12, (-0.350, 0.000, 0.900), (-0.28, 0.82, 0.48), 0.02, 0.04, 40),
                  (9, 0.115, -0.03, -28, -4, (-0.330, -0.040, 1.130), (-0.16, 0.74, 0.64), 0.02, 0.05, 62),
                  (12, -0.100, 0.02, -22, -12, (-0.325, -0.060, 1.180), (-0.16, 0.70, 0.68), -0.02, 0.06, 72, (0.10, 0.12)),
                  (15, -0.280, 0.08, -14, -14, (-0.320, -0.080, 1.190), (-0.14, 0.62, 0.76), -0.08, 0.10, 78, (0.42, 0.30)),
                  (17, -0.140, 0.13, 8, 10, (-0.285, -0.280, 1.080), (-0.02, -0.48, 0.87), -0.16, 0.14, 62, (0.20, 0.14)),
                  (19, 0.155, 0.17, 28, 34, (-0.225, -0.330, 0.660), (0.10, -0.93, -0.40), -0.24, 0.15, 42),
                  (25, 0.150, 0.17, 27, 32, (-0.225, -0.328, 0.665), (0.10, -0.93, -0.38), -0.24, 0.15, 40),
                  (31, 0.060, 0.08, 12, 12, (-0.290, -0.240, 0.760), (-0.10, -0.40, 0.90), -0.12, 0.07, 26),
                  (39, 0.000, 0.00, 5, 0, None, None, 0.00, 0.00, 14)])


SPEC = dict(joints=JOINTS, radii=RADII, mats=mats(), parts=parts, emit=1.6, lod_texels=4,
            clips={"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Swing": swing_keys, "Combo2": side_keys, "Combo3": slam_keys})
