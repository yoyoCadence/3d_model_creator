"""方塊魔女 Voxel Witch: a crooked hat with her cat on its brim, two braids, a cape full of stars, a broom to ride. Built by build_voxel.py --char witch."""
import math

import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import mecha_parts as mp  # noqa: E402
import voxel_parts as vx
from build_character import key_loc, key_rot
from voxel_parts import Mat, Part, V

D = Vector((math.sin(math.radians(21)), -0.03, -math.cos(math.radians(21)))).normalized()
SH = Vector((0.180, 0.0, 0.885))
ARM = 0.330
mir = lambda p: Vector((-p[0], p[1], p[2]))              # noqa: E731

JOINTS = bc.mirror_joints({
    "hips": (0, 0, 0.62), "spine": (0, 0, 0.71), "chest": (0, 0, 0.83), "neck": (0, 0, 0.930), "head": (0, 0, 0.975), "head_top": (0, 0, 1.365),
    "shoulder.L": tuple(SH), "elbow.L": tuple(SH + D * ARM * 0.5 + Vector((0, 0.010, 0))), "wrist.L": tuple(SH + D * ARM), "hand_end.L": tuple(SH + D * (ARM + 0.08)),
    "hip.L": (0.090, 0, 0.58), "knee.L": (0.090, -0.008, 0.335), "ankle.L": (0.090, 0.012, 0.105), "toe.L": (0.090, -0.130, 0.045),
})
RADII = dict(hips=(0.15, 0.12), spine=(0.14, 0.11), chest=(0.15, 0.12), hip=0.072, knee=0.066, ankle=0.060)
GRIP_L = SH + D * (ARM + 0.045)
GRIP_R, WRIST_L, WRIST_R = mir(GRIP_L), SH + D * ARM, mir(SH + D * ARM)
UP = Vector((0, -1, 0))                                   # the way a thumb points at rest
GRIP_AT = 0.735                                           # where along the broom she holds it


def mats():
    return {
        "skin": Mat("#C98E76", "#EDBFA2", "#FBDCC4", "#FFEBDB", rough=0.60, vary=0.05), "blush": Mat("#E9808C", "#F7A6AC", vary=0.05),
        "hair": Mat("#20123F", "#3B2170", "#6A3BA8", "#A65AC6", "#E58CCB", "#FFC4DC", rough=0.48, vary=0.07), "brow": Mat("#2A1748", vary=0.0),
        "lash": Mat("#170E22", rough=0.4, vary=0.0), "white": Mat("#F6F8FF", rough=0.25, vary=0.0), "iris": Mat("#06382A", "#0F7A52", "#2FC781", "#A8FFC0", rough=0.16, vary=0.0),
        "shine": Mat("#FFFFFF", rough=0.10, glow=0.35, vary=0.0), "mouth": Mat("#8A2440", "#D0607A", vary=0.0),
        "dress": Mat("#301A5C", "#4F2C8E", "#7446BF", "#A077E4", rough=0.78, vary=0.09), "night": Mat("#0F0A24", "#1E1440", "#34225F", "#523A88", rough=0.82, vary=0.11),
        "lining": Mat("#5E123E", "#99235F", "#D24688", "#F589B6", rough=0.62, vary=0.10), "lace": Mat("#B8A6D6", "#E4DAF4", "#FFFAFF", rough=0.85, vary=0.08),
        "gold": Mat("#8A5A12", "#D79A24", "#FFD25E", "#FFEDA6", rough=0.28, metal=0.85, vary=0.09), "star": Mat("#F0A92C", "#FFD95A", "#FFF3B0", rough=0.45, glow=0.35, vary=0.05),
        "sock": Mat("#B99BE0", "#E6D8FA", rough=0.85, vary=0.08), "boot": Mat("#130E1C", "#271C36", "#43325A", "#6B5488", rough=0.42, vary=0.10),
        "wood": Mat("#3E2312", "#6B4020", "#97602F", "#C08D4C", rough=0.75, vary=0.18), "straw": Mat("#8C5E1E", "#C8912F", "#EDBF55", "#FFE597", rough=0.90, vary=0.24),
        "potion": Mat("#0F7A2C", "#2FBF36", "#7CEB45", "#D9FF9A", rough=0.10, glow=0.42, vary=0.10), "glass": Mat("#4C8298", "#93C3D2", "#E6FAFF", rough=0.06, vary=0.04),
        "cork": Mat("#7A5230", "#B0804E", "#D2A872", rough=0.92, vary=0.2), "paper": Mat("#CDB489", "#F2E3BE", rough=0.9, vary=0.1),
        "cat": Mat("#0C0A12", "#1D1A28", "#343044", "#565070", rough=0.60, vary=0.10), "eyecat": Mat("#B8E03A", "#F2FF7A", rough=0.2, glow=0.5, vary=0.0), "pink": Mat("#D86A88", "#F7A0B4", vary=0.0),
        "teal": Mat("#0E5A66", "#1B8E94", "#4CCDC4", rough=0.85, vary=0.1), "gem": Mat("#0E8A5A", "#2FE08A", "#C0FFD8", rough=0.08, glow=0.45, vary=0.06),
    }


ease = lambda a, b, t: np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1))      # noqa: E731
MOON = ["..mmm..", ".mmm...", "mmm....", "mmm....", "mmm...m", ".mmmmm.", "..mmm.."]
STAR = ["..s..", ".sSs.", "sSSSs", ".sSs.", ".s.s."]


def torso():
    p = Part("torso", (-0.21, -0.21, 0.54), (0.21, 0.18, 0.99), [("hips",), (0.685, 0.030, "spine"), (0.795, 0.030, "chest")])
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    waist = 0.018 * np.exp(-((z - 0.70) / 0.045) ** 2)
    q = np.hypot(np.maximum(ax - (0.105 - waist), 0), np.maximum(np.abs(y) - (0.075 - waist * 0.6), 0)) < 0.0302
    p.put(q & (z > 0.57) & (z < 0.960), "lace", 0.60 + 0.12 * np.sin(z * 180) * (ax > 0.03))
    bust = (np.hypot(np.maximum(ax - 0.080, 0), np.maximum(np.abs(z - 0.840) - 0.024, 0)) < 0.030) & (y < -0.09) & (y > -0.1351)
    p.put(bust, "dress", 0.70)
    c = q & (z < 0.885 - 0.015 * (ax < 0.03))
    p.dye(c, "dress", 0.42 + 0.22 * ease(0.62, 0.88, z) + 0.10 * (np.floor((ax + 0.0075) / 0.030) % 2))
    edge = (z > 0.870 - 0.015 * (ax < 0.03)) & (z < 0.8851)
    p.dye(edge & (q | bust), "gold", 0.70)
    p.dye((q | bust) & (np.abs(ax - 0.0675) < 0.008) & (z < 0.87) & (np.abs(y) > 0.05), "gold", 0.45)                   # boning
    front = (ax < 0.0301) & (y < 0) & (z < 0.870) & (z > 0.66)
    p.dye(front & (q | bust), "night", 0.55)
    p.sprite(["L..L", ".LL.", "L..L", "...."] * 3 + ["L..L", ".LL."], -0.030, 0.870, {"L": ("lace", 0.9, 1)})
    # a bow with a gem at the throat, its ends falling
    for sx in (-1, 1):
        for x0, x1, z0, z1 in ((0.015, 0.045, 0.915, 0.945), (0.045, 0.105, 0.900, 0.960)):
            a, b = sorted((x0 * sx, x1 * sx))
            s = p.put(p.box((a, -0.165, z0), (b, -0.090, z1)), "lining", 0.62 + 0.2 * (x0 > 0.03))
            p.dye(s & (np.abs(z - 0.930) < 0.008) & (ax > 0.045), "lining", 0.30)
        p.put((np.abs(ax - 0.030 - (0.915 - z) * 0.35) < 0.0151) & (x * sx > 0) & (y < -0.12) & (y > -0.1501) & (z > 0.840) & (z < 0.915), "lining", 0.55)
    p.sprite([".GG.", "GEEG", "GEEG", ".GG."], -0.030, 0.960, {"G": ("gold", 0.7, 1), "E": ("gem", 0.7, 1)})
    # belt, three vials at her right, the book of spells at her left
    b = (z > 0.6449) & (z < 0.6751)
    p.put(b & (np.hypot(np.maximum(ax - 0.105, 0), np.maximum(np.abs(y) - 0.075, 0)) < 0.0452), "boot", 0.55)
    p.sprite(["GGGG", "G..G", "GGGG"], -0.030, 0.690, {"G": ("gold", 0.75, 1)})
    for k, m in enumerate(("lining", "potion", "teal")):
        cx, cy = -0.150 - 0.0075 * (k == 1), -0.0675 + 0.045 * k
        v = p.put((np.abs(x - cx) < 0.0151) & (np.abs(y - cy) < 0.0151) & (z > 0.585) & (z < 0.645), m, 0.62)
        p.dye(v & (z > 0.630), "glass", 0.7)
        p.put((np.abs(x - cx) < 0.0151) & (np.abs(y - cy) < 0.0151) & (z > 0.645) & (z < 0.660), "cork", 0.6)
    k = Part("book", (0.12, -0.06, 0.50), (0.27, 0.12, 0.69), "hips")
    bk = k.put(k.box((0.180, -0.030, 0.510), (0.240, 0.075, 0.645)), "lining", 0.38)
    k.dye(bk & (np.abs(k.x - 0.210) < 0.0151) & ((k.y > 0.06) | (k.z > 0.630) | (k.z < 0.525)), "paper", 0.7)
    k.dye(bk & (k.x > 0.225) & ((k.z > 0.630) | (k.z < 0.525) | (k.y < -0.015) | (k.y > 0.060)), "gold", 0.55)
    k.sprite([".mm.", "mm..", "mm..", ".mm."], 0.0, 0.615, {"m": ("gold", 0.8, 1)}, way="+x")
    k.put(k.box((0.165, 0.0, 0.645), (0.210, 0.045, 0.675)), "boot", 0.6)
    n = Part("neck", (-0.09, -0.09, 0.87), (0.09, 0.09, 1.02), "neck")
    n.put(n.box((-0.060, -0.060, 0.900), (0.060, 0.060, 1.005), 0.03), "skin", 0.40)
    n.dye(np.abs(n.z - 0.9525) < 0.008, "night", 0.5)
    return [p, k, n]


SKIRT = ((0.665, 0.115), (0.620, 0.155), (0.540, 0.215), (0.450, 0.262), (0.360, 0.292), (0.290, 0.300))                    # height, half width
half = lambda z: np.interp(z, [a for a, _ in SKIRT[::-1]], [b for _, b in SKIRT[::-1]])      # noqa: E731


def skirt():
    chains = bc.radial_springs("skirt", 0.640, 0.330, 0.140, 0.296, n=10, segs=3, parent="hips", yscale=0.90)
    p = Part("skirt", (-0.345, -0.315, 0.27), (0.345, 0.315, 0.69), "hips")
    x, y, z = p.x, p.y / 0.90, p.z
    a = np.arctan2(x, -y)
    r = (np.abs(x) ** 2.5 + np.abs(y) ** 2.5) ** (1 / 2.5)
    fold = np.cos(a * 11)
    deep = ease(0.62, 0.36, z)
    R = half(z) + 0.008 * fold * deep
    tone = 0.48 + 0.17 * fold * deep + 0.10 * ease(0.40, 0.62, z)
    # petticoat, dress, and over it a dark layer cut into points and open in front
    frill = 0.015 * (np.floor(a * 33 / (2 * np.pi) * 2) % 2)
    p.put((r < R - 0.012) & (r > R - 0.036) & (z > 0.300 + frill) & (z < 0.420), "lace", 0.50 + 0.30 * (np.floor(a * 33 / (2 * np.pi) * 2) % 2))
    d = (r < R) & (r > R - 0.0285) & (z > 0.345) & (z < 0.660)
    p.put(d, "dress", tone)
    p.dye(d & (z < 0.360), "gold", 0.65)
    p.dye(d & (z > 0.375) & (z < 0.390) & (np.floor(a * 44 / (2 * np.pi)) % 2 == 0), "gold", 0.80)
    for k in range(11):                                   # stars between the trim and the points
        c = (k + 0.5) * 2 * np.pi / 11 - np.pi
        h = 0.428 + 0.022 * (k % 2)
        da = (a - c + np.pi) % (2 * np.pi) - np.pi
        s = np.abs(da) * R / V + np.abs(z - h) / V < 1.7
        p.dye(d & s, "star", 0.6)
    q = np.abs(((a * 7 / (2 * np.pi)) + 0.5) % 1.0 - 0.5) * 2                                   # 0 in the middle of a point, 1 between two
    tip = 0.465 + 0.090 * q
    o = (r < R + 0.0151) & (r > R - 0.006) & (z > tip) & (z < 0.660) & ~((np.abs(a) < 0.30 + 0.9 * (0.66 - z)) & (y < 0))
    p.put(o, "night", 0.52 + 0.16 * fold * deep + 0.15 * (0.62 - z))
    p.dye(o & (z < tip + 0.018), "gold", 0.55)
    p.hang(p.solid & (p.z < 0.645), [c for c in chains.split(":")[1].split(",")])
    return p


def cape():
    back = lambda z: np.interp(z, [0.21, 0.33, 0.45, 0.66, 0.93], [0.352, 0.335, 0.285, 0.185, 0.135])      # noqa: E731
    wide = lambda z: np.interp(z, [0.21, 0.45, 0.80, 0.93], [0.345, 0.300, 0.215, 0.165])                    # noqa: E731
    curve = lambda x, z: back(z) - (0.030 + 0.10 * (0.93 - z)) * (x / wide(z)) ** 2                          # noqa: E731
    names = []
    for k, u in enumerate((-0.88, -0.45, 0.0, 0.45, 0.88)):
        names.append(bc.spring(f"cape{k}", [(u * wide(h), curve(u * wide(h), h), h) for h in (0.93, 0.76, 0.58, 0.40, 0.23)], "chest"))
    p = Part("cape", (-0.375, 0.03, 0.18), (0.375, 0.42, 0.96), "chest")
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    jag = 0.225 + 0.045 * np.abs(((x / 0.12) % 1.0) * 2 - 1)
    on = (ax < wide(z)) & (z < 0.945) & (z > jag)
    f = y - curve(x, z) - 0.006 * np.cos(x / 0.021) * ease(0.8, 0.3, z)
    p.put(on & (f > -0.0151) & (f < 0.0), "lining", 0.45 + 0.16 * np.cos(x / 0.021) + 0.15 * (z < 0.4))
    s = p.put(on & (f >= 0.0) & (f < 0.0151 + 0.004 * (z < 0.66)), "night", 0.42 + 0.14 * np.cos(x / 0.021) * ease(0.85, 0.5, z) + 0.40 * ease(0.60, 0.22, z))
    border = (wide(z) - ax < 0.0151) | (z < jag + 0.0151)
    p.dye(s & border, "gold", 0.62)
    # the sky on it: a moon, stars, and one constellation joined up
    way = {"m": ("star", 0.75), "s": ("star", 0.55), "S": ("star", 0.95), "d": ("sock", 0.4), "w": ("sock", 0.9)}
    p.sprite(["....mmmm.....", "..mmmm.......", ".mmmm........", ".mmm.........", "mmmm.........", "mmmm.........", "mmmm.........", "mmmmm.......m", ".mmmmm.....mm", ".mmmmmmmmmmm.", "..mmmmmmmmm..", "....mmmmm...."],
             -0.105, 0.765, way, way="+y")
    p.sprite(STAR, 0.015, 0.735, way, way="+y")
    for i, (sx, sz) in enumerate(((-0.165, 0.600), (0.150, 0.660), (-0.045, 0.525), (0.090, 0.480), (-0.195, 0.420), (0.195, 0.450), (-0.090, 0.375), (0.045, 0.345), (0.165, 0.330), (-0.150, 0.825 - 0.09), (0.120, 0.795), (-0.240, 0.330), (0.240, 0.360))):
        p.sprite([".s.", "sSs", ".s."] if i % 3 == 0 else ["S"], round(sx / V) * V, round(sz / V) * V, way, way="+y")
    dots = [(-0.0225, 0.5175), (0.0975, 0.4725), (0.0525, 0.3375), (-0.0825, 0.3675), (-0.0225, 0.5175)]
    for (x0, z0), (x1, z1) in zip(dots, dots[1:]):
        n = int(max(abs(x1 - x0), abs(z1 - z0)) / V)
        for k in range(1, n):
            if k % 2:
                p.sprite(["d"], math.floor((x0 + (x1 - x0) * k / n) / V) * V, math.floor((z0 + (z1 - z0) * k / n) / V) * V + V, way, way="+y")
    p.hang(p.solid & (z < 0.93), names)
    # a short mantle over the shoulders with a stand-up collar and a clasp each side
    m = Part("mantle", (-0.27, -0.21, 0.78), (0.27, 0.24, 1.02), "chest")
    x, y, z = m.x, m.y, m.z
    ax = np.abs(x)
    a = np.arctan2(x, y)
    g = 0.060 * ease(0.955, 0.86, z)
    r = np.hypot(np.maximum(ax - 0.120, 0), np.maximum(np.abs(y - 0.0075) - 0.060, 0))
    low = 0.855 + 0.030 * np.abs(((a * 9 / (2 * np.pi)) % 1.0) * 2 - 1)
    shell = (r < 0.052 + g) & (r > 0.020 + g) & (z < 0.960) & (z > low) & ~((y < 0) & (ax < 0.075 + 0.6 * (0.96 - z)))
    top = (r < 0.052 + g) & (z > 0.930) & (z < 0.960) & ~((y < 0) & (ax < 0.090))
    m.put(shell | top, "night", 0.62 + 0.16 * np.cos(a * 18))
    m.dye((shell | top) & (z < low + 0.0151), "gold", 0.62)
    col = (r < 0.036) & (r > 0.012) & (z > 0.945) & (z < 0.990) & ~((y < 0) & (ax < 0.105))
    m.put(col, "night", 0.35), m.dye(col & (z > 0.975), "gold", 0.6)
    for sx in (-1, 1):
        m.sprite([".GG.", "GEEG", ".GG."], 0.120 * sx - 0.030, 0.930, {"G": ("gold", 0.8, 1), "E": ("gem", 0.8, 1)})
    return [p, m]


def head():
    p = Part("head", (-0.30, -0.27, 0.93), (0.30, 0.30, 1.44), "head")
    x, y, z = p.x, p.y, p.z
    ax = np.abs(x)
    skull = np.maximum(p.box((-0.210, -0.195, 0.975), (0.210, 0.195, 1.395), 0.045), ax + 0.75 * np.clip(1.050 - z, 0, 1) - 0.200)
    p.put(skull, "skin", 0.66 + 0.10 * ease(1.0, 1.2, z) - 0.16 * ease(1.02, 0.98, z) - 0.08 * ease(0.12, 0.2, ax))
    eye = {"K": ("lash", 0.5, 1), "k": ("lash", 0.5), "W": ("white", 0.5), "H": ("shine", 0.5), "h": ("iris", 1.0), "D": ("iris", 0.10), "M": ("iris", 0.50), "L": ("iris", 0.80), "P": ("lash", 0.5)}
    right = ["KKKKKK",
             "KDDDDK",
             "WHHDDM",
             "WHHPPM",
             "WMPPML",
             "MMPPHL",
             "LLLLhL",
             ".LhhL."]
    left = ["KKKKKK",
            "KDDDDK",
            "MHHDDW",
            "MHHPPW",
            "LMPPMW",
            "LMPPHM",
            "LLLhLL",
            ".LhhL."]
    p.sprite(right, -0.150, 1.185, eye), p.sprite(left, 0.060, 1.185, eye)
    p.sprite(["K.", ".K", "k."], -0.180, 1.200, eye), p.sprite([".K", "K.", ".k"], 0.150, 1.200, eye)                    # lashes flicked up
    p.sprite([".BBB.", "B...."], -0.150, 1.230, {"B": ("brow", 0.5)}), p.sprite([".BBB.", "....B"], 0.075, 1.230, {"B": ("brow", 0.5)})
    p.sprite(["NN"], -0.015, 1.080, {"N": ("skin", 0.92, 1)})
    p.sprite(["M....M", ".MMMM.", "..mF.."], -0.045, 1.035, {"M": ("mouth", 0.2), "m": ("mouth", 0.9), "F": ("white", 0.5)})      # one small fang
    p.sprite(["bbb", "bbb"], -0.180, 1.065, {"b": ("blush", 0.6)}), p.sprite(["bbb", "bbb"], 0.135, 1.065, {"b": ("blush", 0.6)})
    p.sprite(["k"], 0.120, 1.050, eye)                    # a mole
    for xx in (-0.150, 0.060):
        p.lid(["ssssss"] * 7 + ["KKKKKK"], xx, 1.183, -0.1968, {"s": ("skin", 0.60), "K": ("lash", 0.5)})
    # ---- hair: a full bob cut straight in front, its ends turned in and going pink
    n = lambda a, k, w=0.030: np.sin(np.floor(a / w + 0.5) * 12.9898 + k) * 0.5 + 0.5           # noqa: E731
    around = np.where(np.abs(y) > 0.19, x, y)
    ring = np.exp(-((z - 1.270 - 0.010 * np.sin(around * 80)) / 0.024) ** 2)
    tone = 0.14 + 0.12 * n(around, 1.0) + 0.26 * ring + 0.50 * ease(1.17, 0.99, z)
    full = 0.040 * np.maximum(np.sin(np.pi * np.clip((1.40 - z) / 0.44, 0, 1)), 0) ** 0.8
    def cap(g):
        ex, ey = np.maximum(ax - (0.165 + full), 0), np.maximum(np.abs(y - 0.0075) - (0.150 + full), 0)
        return (np.hypot(ex, ey) < 0.060 + g) & (z < 1.410)
    hem = 0.975 + 0.045 * n(around, 3.0)
    p.put(cap(0) & (y > -0.120) & (z > hem) & ((ax > 0.165) | (y > 0.09) | (z > 1.3)), "hair", tone)
    p.put(cap(0.0151) & (y > 0.0) & (n(around, 7.0, 0.060) > 0.40) & (z > hem + 0.045), "hair", tone + 0.07)
    p.put(cap(0) & (y <= -0.045) & (z > 1.30), "hair", tone)
    for k, x0 in enumerate(np.arange(-0.195, 0.19, 0.045)):                                       # the fringe, one lock to three voxels
        t_, up = 1.230 + 0.015 * ((k * 5) % 3 == 0), k % 2
        s = (x > x0) & (x < x0 + 0.045) & (y < -0.18) & (y > -0.210 - V * up) & (z > t_) & (z < 1.39)
        s &= (z > t_ + 0.0151) | (np.abs(x - x0 - 0.0225) < 0.008)
        p.put(s, "hair", tone + 0.08 * up + 0.05 * (np.abs(x - x0 - 0.0225) < 0.008) + 0.16 * ease(1.29, 1.23, z))
    for sx in (-1, 1):                                    # locks framing the face
        lo, hi = sorted((0.180 * sx, 0.240 * sx))
        s = (x > lo) & (x < hi) & (y < -0.105) & (y > -0.2251) & (z > 1.065 + 0.6 * np.abs(y + 0.1725)) & (z < 1.38)
        p.put(s, "hair", tone + 0.06)
    # ---- a braid each side, brought forward over the shoulder
    out = [p]
    for s, sx in (("L", 1), ("R", -1)):
        line = [(0.225 * sx, -0.090, 1.080), (0.222 * sx, -0.150, 0.985), (0.195 * sx, -0.198, 0.880), (0.174 * sx, -0.212, 0.770), (0.165 * sx, -0.214, 0.660), (0.162 * sx, -0.212, 0.570)]
        ch = bc.spring(f"braid{s}", line[1:], "head")
        q = Part(f"braid{s}", (min(0.09 * sx, 0.30 * sx), -0.30, 0.49), (max(0.09 * sx, 0.30 * sx), -0.03, 1.14), "head")
        d = q.path(line, [0.040, 0.044, 0.042, 0.038, 0.034, 0.030])
        cx = np.interp(q.z, [c[2] for c in line[::-1]], [c[0] for c in line[::-1]])
        side = np.sign(q.x - cx)
        plait = ((1.08 - q.z) / 0.060 + 0.25 * side) % 1.0                                       # two strands crossing over
        d = d + 0.013 * (plait < 0.24)
        q.put(np.where(q.z > 0.585, d, 9), "hair", 0.20 + 0.62 * ease(1.05, 0.62, q.z) + 0.16 * (plait - 0.5))
        q.put(np.maximum(np.maximum(np.abs(q.x - 0.1635 * sx), np.abs(q.y + 0.213)) - 0.0301, np.abs(q.z - 0.6000) - 0.0151), "lining", 0.70)
        for e in (-1, 1):                                 # its ribbon
            q.put((np.abs(q.x - 0.1635 * sx - e * 0.0375) < 0.0225) & (q.y < -0.225) & (q.y > -0.256) & (np.abs(q.z - 0.6000) < 0.010 + 0.45 * np.abs(q.x - 0.1635 * sx - 0.0 * e)), "lining", 0.55)
        q.put(q.rod((0.1635 * sx, -0.213, 0.580), (0.1635 * sx, -0.213, 0.520), 0.034, 0.012), "hair", 0.92 + 0.10 * (np.floor(q.x / V) % 2))
        q.hang(q.z < 0.985, ch)
        out.append(q)
    return out


def hat():
    p = Part("hat", (-0.45, -0.45, 1.26), (0.45, 0.45, 1.92), "head")
    x, y, z = p.x, p.y, p.z
    a, r = np.arctan2(y, x), np.hypot(x, y - 0.010)
    rim = 0.405 + 0.010 * np.sin(a * 3 + 1)
    sag = np.clip((r - 0.225) / 0.18, 0, 1) ** 1.4 * (0.045 + 0.028 * np.sin(a * 3 + 0.4) + 0.020 * np.sin(a * 2 - 1.0))
    flat = 1.365 - sag
    brim = (r < rim) & (z > flat) & (z < flat + 0.030)
    p.put(brim, "night", 0.66 + 0.12 * np.sin(r * 90 + a * 2))
    p.dye(brim & (z < flat + 0.015), "lining", 0.36)
    p.dye(brim & (r > rim - 0.0155), "gold", 0.60)
    path = [(0, 0.010, 1.350), (0, 0.012, 1.470), (0.012, 0.028, 1.580), (0.045, 0.060, 1.680), (0.105, 0.092, 1.755), (0.180, 0.110, 1.785), (0.250, 0.112, 1.755), (0.292, 0.108, 1.700)]
    d = p.path(path, [0.215, 0.180, 0.148, 0.114, 0.082, 0.058, 0.038, 0.020])
    t = p.t
    crease = 0.010 * np.sin(t * 34 + 1.3 * np.sin(a)) * ease(0.18, 0.35, t)
    crown = (d - crease < 0) & (z > 1.365)
    p.put(crown, "night", 0.58 + 11.0 * crease + 0.18 * t + 0.05 * np.sin(a * 5))
    p.put((d - 0.0155 < 0) & (z > 1.380) & (z < 1.440) & (t < 0.3), "lining", 0.55 + 0.2 * (z > 1.425))
    p.sprite(["GGGGGGG", "G.....G", "G.....G", "G.....G", "GGGGGGG"], -0.0525 - 0.0, 1.4475, {"G": ("gold", 0.75, 1)})
    way = {"m": ("star", 0.75), "s": ("star", 0.45), "S": ("star", 0.95), "t": ("teal", 0.45), "T": ("teal", 0.85), "x": ("lace", 0.9)}
    p.sprite(["..mmm", ".mm..", "mm...", "mm...", ".mm..", "..mmm"], -0.045, 1.590, way)
    p.sprite([".s.", "sSs", ".s."], 0.060, 1.530, way), p.sprite(["S"], -0.105, 1.500, way), p.sprite(["S"], 0.030, 1.635, way)
    p.sprite(["x.x.x.x", "tTtTtTt", "xtTtTtx", "tTtTtTt", "xtTtTtx", "x.x.x.x"], -0.045, 1.560, way, way="+y")                # a patch
    p.sprite([".s.", "sSs", ".s."], -0.120, 1.500, way, way="+y"), p.sprite(["S"], 0.090, 1.515, way, way="+y"), p.sprite(["S"], 0.0, 1.680, way, way="+y")
    p.sprite([".s.", "sSs", ".s."], -0.045, 1.560, way, way="-x"), p.sprite(["S"], 0.060, 1.500, way, way="-x"), p.sprite(["S"], -0.090, 1.485, way, way="+x")
    # a star on a thread from the tip
    end = Vector((0.2925, 0.1050, 1.695))
    bc.spring("lanternStar", [end, end - Vector((0, 0, 0.12))], "head")
    q = Part("charm", (-0.075, -0.045, -0.18), (0.075, 0.045, 0.03), "spring_lanternStar_0", vx.at(end))
    q.put((np.abs(q.x + 0.0075) < 0.0076) & (np.abs(q.y + 0.0075) < 0.0076) & (q.z > -0.075) & (q.z < 0.010), "gold", 0.4)
    q.put(q.box((-0.0451, -0.0301, -0.1501), (0.0301, 0.0151, -0.0749)), "star", 0.5)
    ok = np.zeros(q.n, bool)
    for r_, row in enumerate(["..s..", "sssss", ".sss.", ".sss.", "s...s"]):
        for c_, ch in enumerate(row):
            if ch == "s":
                ok |= (np.abs(q.x - (-0.0375 + c_ * V)) < 0.0076) & (np.abs(q.z - (-0.0825 - r_ * V)) < 0.0076)
    q.cut((q.z < -0.075) & ~(ok & (np.abs(q.y + 0.0075) < 0.016)))
    q.dye(ok & (np.abs(q.x + 0.0075) < 0.009) & (np.abs(q.z + 0.1050) < 0.009), "star", 1.0)
    return [p, q]


def cat():
    """Loafing on the brim at her left, its tail hanging over the edge."""
    c = (0.300, -0.045, 1.350)
    p = Part("cat", (c[0] - 0.09, c[1] - 0.18, c[2] - 0.03), (c[0] + 0.105, c[1] + 0.12, c[2] + 0.24), "head", vx.at(c) @ Matrix.Rotation(math.radians(14), 4, "Z") @ vx.at((-c[0], -c[1], -c[2])))
    x, y, z = p.x - c[0], p.y - c[1], p.z - c[2]
    ax = np.abs(x)
    b = p.put(p.box((c[0] - 0.060, c[1] - 0.075, c[2]), (c[0] + 0.060, c[1] + 0.090, c[2] + 0.090), 0.030), "cat", 0.45 + 0.35 * ease(0.02, 0.09, z))
    p.put((np.abs(ax - 0.030) < 0.0151) & (y > -0.120) & (y < -0.06) & (z > 0.0) & (z < 0.030), "cat", 0.60)               # paws
    p.dye((np.abs(ax - 0.030) < 0.0151) & (y < -0.105) & (z < 0.030), "lace", 0.7)
    h = p.put(p.box((c[0] - 0.060, c[1] - 0.150, c[2] + 0.045), (c[0] + 0.060, c[1] - 0.045, c[2] + 0.150), 0.0151), "cat", 0.50 + 0.25 * ease(0.09, 0.15, z))
    for sx in (-1, 1):
        lo, hi = sorted((0.015 * sx, 0.060 * sx))
        p.put((x > lo) & (x < hi) & (y > -0.105) & (y < -0.075) & (z > 0.150) & (z < 0.165), "cat", 0.65)
        p.put((np.abs(x - 0.0450 * sx) < 0.0151) & (y > -0.105) & (y < -0.075) & (z >= 0.165) & (z < 0.180), "cat", 0.80)
        p.dye((np.abs(x - 0.0375 * sx) < 0.008) & (y < -0.090) & (z > 0.150) & (z < 0.165), "pink", 0.6)
    p.sprite(["EE....EE", "EK....KE", "EE.PP.EE", "...ww..."], c[0] - 0.060, c[2] + 0.120, {"E": ("eyecat", 0.7), "K": ("lash", 0.5), "P": ("pink", 0.7, 1), "w": ("cat", 1.0)})
    p.put((np.maximum(ax - 0.0451, np.abs(y + 0.0825) - 0.0451) < 0) & (z > 0.030) & (z < 0.045), "lining", 0.7)
    p.put((ax < 0.0151) & (np.abs(y + 0.1350) < 0.0151) & (z > 0.015) & (z < 0.045), "gold", 0.8)
    line = [(c[0] + 0.060, c[1] + 0.080, c[2] + 0.030), (c[0] + 0.118, c[1] + 0.086, c[2] + 0.005), (c[0] + 0.128, c[1] + 0.088, c[2] - 0.060), (c[0] + 0.126, c[1] + 0.088, c[2] - 0.130), (c[0] + 0.142, c[1] + 0.088, c[2] - 0.175)]
    name = bc.spring("lockCat", line[1:], "head")
    q = Part("cattail", (c[0], c[1] + 0.03, c[2] - 0.225), (c[0] + 0.195, c[1] + 0.15, c[2] + 0.075), "head")
    q.put(q.path(line, [0.020, 0.018, 0.017, 0.017, 0.015]), "cat", 0.62)
    q.dye(q.z < c[2] - 0.150, "lace", 0.6)
    q.hang((q.x > c[0] + 0.115) & (q.z < c[2]), name)
    return [p, q]


def arm():
    p = Part("arm.L", (-0.135, -0.135, -0.45), (0.135, 0.135, 0.105), [("forearm.L",), (-ARM * 0.5, 0.030, "upper_arm.L")], vx.at(SH, vx.frame(D)))
    x, y, z = p.x, p.y, p.z
    m = np.maximum(np.abs(x), np.abs(y))
    rr = np.hypot(np.maximum(np.abs(x) - 0.022, 0), np.maximum(np.abs(y) - 0.022, 0)) + 0.022
    p.put((m < 0.0451) & (z < 0.0) & (z > -0.300), "dress", 0.55 + 0.14 * np.sin(z * 120))
    puff = 0.062 + 0.020 * np.sin(np.pi * np.clip((z + 0.090) / 0.15, 0, 1))
    s = p.put((rr < puff) & (z > -0.090) & (z < 0.060), "lace", 0.62 + 0.22 * np.cos(np.arctan2(y, x) * 8))
    p.put((m < 0.0601) & (np.abs(z + 0.0900) < 0.0151), "lining", 0.65)
    # the sleeve opens like a bell, lined
    g = np.clip((-0.180 - z) / 0.150, 0, 1)
    w = 0.050 + 0.062 * g ** 1.3
    wave_ = 0.004 * np.cos(np.arctan2(y, x) * 8) * g
    bell = (rr < w + wave_) & (z < -0.180) & (z > -0.330)
    inside = (rr < w + wave_ - 0.030) & (z < -0.255)
    p.put(bell, "dress", 0.58 + 0.16 * np.cos(np.arctan2(y, x) * 8) * g - 0.05 * g)
    p.dye(bell & (z < -0.315), "gold", 0.68)
    p.dye(bell & (z > -0.300) & (z < -0.285), "night", 0.55)
    p.dye(bell & ((rr < w + wave_ - 0.016) | inside), "lining", 0.42)
    p.cut(bell & inside & (z < -0.285))
    a, p = p, Part("hand.L", (-0.09, -0.09, -0.45), (0.09, 0.09, -0.24), "hand.L", p.M)               # (a block of its own that turns inside the sleeve)
    x, y, z = p.x, p.y, p.z
    f = p.put(p.box((-0.045, -0.045, -0.420), (0.045, 0.045, -0.270), 0.0151), "skin", 0.62)
    p.dye(f & (z < -0.375) & (np.floor((y + 0.045) / 0.030) % 2 == 1), "skin", 0.44)
    p.dye(f & (z < -0.405) & (x < 0), "lining", 0.75)
    p.sprite(["G"], 0.0, -0.360, {"G": ("gem", 0.8, 1)}, way="+x")
    p.dye(f & (x > 0.030) & (np.abs(z + 0.3675) < 0.008), "gold", 0.8)
    p.put(p.box((-0.060, -0.060, -0.390), (-0.015, -0.030, -0.345)), "skin", 0.74)
    return a, p


def leg():
    p = Part("leg.L", (0.0, -0.105, 0.09), (0.195, 0.105, 0.60), [("foot.L",), (0.110, 0.012, "shin.L"), (0.335, 0.032, "thigh.L")])
    x, y, z = p.x - 0.090, p.y, p.z
    r = np.hypot(np.maximum(np.abs(x) - 0.030, 0), np.maximum(np.abs(y) - 0.030, 0)) + 0.030
    q = p.put((r < 0.0605) & (z < 0.585) & (z > 0.12), "sock", 0.60)
    p.dye(q & (np.floor(z / 0.030) % 2 == 0), "dress", 0.42)
    p.put((r < 0.070) & (z > 0.420) & (z < 0.450), "lining", 0.6)                                    # garter
    p.dye(q & (z > 0.450), "skin", 0.60)
    b = Part("boot.L", (0.0, -0.315, -0.015), (0.18, 0.12, 0.255), [("foot.L",), (0.130, 0.018, "shin.L")])
    x, y, z = b.x - 0.090, b.y, b.z
    ax = np.abs(x)
    r = np.hypot(np.maximum(ax - 0.030, 0), np.maximum(np.abs(y) - 0.030, 0)) + 0.030
    s = b.put((r < 0.0700 + 0.010 * ease(0.16, 0.22, z)) & (z > 0.045) & (z < 0.225), "boot", 0.50 + 0.12 * np.sin(z * 100))
    foot = (ax < 0.062 - 0.18 * np.clip(-0.135 - y, 0, 1)) & (y < 0.03) & (y > -0.225) & (z > 0.015) & (z < 0.105 - 0.18 * np.clip(-0.06 - y, 0, 1))
    b.put(foot, "boot", 0.55 + 0.15 * (z > 0.06))
    b.put(b.path([(0.090, -0.215, 0.045), (0.090, -0.250, 0.055), (0.090, -0.268, 0.085), (0.090, -0.255, 0.115)], [0.026, 0.020, 0.015, 0.010]), "boot", 0.72)           # curled toe
    b.put((np.abs(x) < 0.0076 + 0.0076) & (np.abs(y + 0.2475) < 0.0151) & (np.abs(z - 0.1200) < 0.0151), "gold", 0.8)
    b.put((ax < 0.050) & (y > -0.20) & (y < 0.045) & (z > 0.0) & (z < 0.015), "gold", 0.35)
    b.cut((z < 0.015) & (y > -0.090) & (y < 0.0))
    b.put((ax < 0.045) & (y > 0.0) & (y < 0.060) & (z > 0.0) & (z < 0.050), "boot", 0.30)               # heel
    for k in range(4):
        b.sprite(["L..L", ".LL."], 0.060, 0.210 - 0.030 * k, {"L": ("sock", 0.8, 1)})
    b.put((r < 0.0865) & (z > 0.195) & (z < 0.225), "lining", 0.55), b.dye((r < 0.0865) & (z > 0.2099) & (z < 0.225) & (r > 0.07), "gold", 0.6)
    b.sprite(["GGGG", "G..G", "GGGG"], 0.060, 0.120, {"G": ("gold", 0.75, 1)})
    return [p, b]


def broom():
    d = mir(D)
    z = (UP - d * UP.dot(d)).normalized()
    M = vx.at(GRIP_R - z * GRIP_AT, Matrix((d, z.cross(d), z)).transposed())
    bc.EXTRA_BONES["broom"] = (tuple(GRIP_R), tuple(GRIP_R + z * 0.20), "hand.R")
    p = Part("broom", (-0.15, -0.15, -0.03), (0.15, 0.15, 1.32), "broom", M)
    x, y, z = p.x, p.y, p.z
    knot = 0.006 * np.sin(z * 26) ** 8
    line = [(0, 0, 0.30), (0.004, 0, 0.60), (-0.004, 0, 0.90), (0.010, 0, 1.10), (0.024, 0.0, 1.20)]
    p.put(p.path(line, [0.022, 0.0215, 0.0215, 0.022, 0.026]) - knot, "wood", 0.50 + 0.22 * np.sin(z * 60 + y * 90) + 0.12 * (x > 0))
    grip = np.maximum(np.abs(x), np.abs(y)) < 0.0301
    p.put(grip & ~((np.abs(x) > V) & (np.abs(y) > V)) & (z > 0.660) & (z < 0.810), "lining", 0.42 + 0.3 * (np.floor((z + x) / V) % 3 == 0))
    # straw, bound twice, flaring and uneven at the ends
    a, r = np.arctan2(y, x), np.hypot(x, y)
    flare = np.interp(z, [0.0, 0.12, 0.24, 0.330, 0.375], [0.108, 0.102, 0.074, 0.040, 0.030])
    ends = 0.030 * (np.sin(np.floor(x / V) * 12.9 + np.floor(y / V) * 78.2) * 0.5 + 0.5)
    s = p.put((r < flare) & (z > ends) & (z < 0.375), "straw", 0.50 + 0.30 * np.sin(a * 13 + 4 * r / 0.1) * 0.7 - 0.25 * ease(0.22, 0.34, z) + 0.12 * ease(0.1, 0.0, z))
    p.cut(s & (r > flare - 0.016) & (z < 0.18) & (np.sin(a * 9 + 1) > 0.75))
    for h in (0.270, 0.330):
        p.put((r < np.interp(h, [0.24, 0.33], [0.080, 0.050])) & (np.abs(z - h) < 0.0151), "lining", 0.62)
    p.sprite(["RR...RR", "RRR.RRR", "RRRGRRR", "RRR.RRR", "RR...RR"], -0.0525, 0.375, {"R": ("lining", 0.75, 1), "G": ("gold", 0.8, 1)}, way="-x")
    # a gem in a gold crescent at the top
    p.put((np.abs(np.hypot(x - 0.030, z - 1.245) - 0.050) < 0.0105) & (np.abs(y) < V) & ~((x > 0.02) & (np.abs(z - 1.245) < 0.040)), "gold", 0.70)
    p.put(p.ball((0.036, 0.0, 1.245), 0.027), "gem", 0.55 + 0.35 * (z > 1.25))
    return p


def flask():
    d = D
    z = (UP - d * UP.dot(d)).normalized()
    bc.EXTRA_BONES["flask"] = (tuple(GRIP_L), tuple(GRIP_L + z * 0.12), "hand.L")
    p = Part("flask", (-0.12, -0.12, -0.24), (0.12, 0.12, 0.12), "flask", vx.at(GRIP_L, Matrix((d, z.cross(d), z)).transposed()))
    x, y, z = p.x, p.y, p.z
    c = -0.135
    r = np.sqrt(x ** 2 + y ** 2 + ((z - c) * 1.05) ** 2)
    b = p.put((r < 0.086) & (z > -0.210), "glass", 0.75)
    fill = (z < -0.120 + 0.012 * np.sin(x * 60))
    p.dye(b & fill, "potion", 0.40 + 0.5 * ease(-0.20, -0.12, z))
    p.dye(b & fill & (np.sin(np.floor(x / V) * 12.9 + np.floor(z / V) * 78.2 + np.floor(y / V) * 37.7) > 0.86), "potion", 1.0)
    p.dye(b & (np.abs(z + 0.0975) < 0.008) & (x < 0), "shine", 0.5)
    p.put((np.hypot(x, y) < 0.030) & (z > -0.075) & (z < 0.060), "glass", 0.55)
    p.put((np.hypot(x, y) < 0.043) & (z > 0.045) & (z < 0.060), "glass", 0.9)
    p.put((np.hypot(x, y) < 0.031) & (z > 0.060) & (z < 0.090), "cork", 0.6)
    p.put((np.hypot(x, y) < 0.043) & (np.abs(z + 0.0675) < 0.008), "lining", 0.7)
    for way in ("-x", "+x", "-y", "+y"):
        p.sprite(["pppp", "pSSp", "pSSp", "pppp"], -0.030, -0.120, {"p": ("paper", 0.7, 1), "S": ("dress", 0.3, 1)}, way=way) if way == "-y" else None
    return p


def parts():
    bc.COLLIDER.update(scale=1.10)
    bc.COLLIDER["extra"] += [("softSkirt_onlycape", "hips", (0, 0.0, 0.56), (0, 0.0, 0.36), 0.250), ("softBust_onlybraid", "chest", (-0.06, -0.03, 0.84), (0.06, -0.03, 0.84), 0.140)]
    (a, h), (l, b) = arm(), leg()
    out = [torso(), skirt(), cape(), head(), hat(), cat(), a, a.mirrored("arm.R"), h, h.mirrored("hand.R"), l, l.mirrored("leg.R"), b, b.mirrored("boot.R"), broom(), flask()]
    return [q for p in out for q in (p if isinstance(p, list) else [p])]


# ---- clips ----------------------------------------------------------------------------------------------------------------------------------------------

BROOM = (Vector((-0.330, -0.175, 0.755)), Vector((-0.04, -0.02, 1.0)))                 # upright beside her
FLASK = (Vector((0.255, -0.250, 0.770)), Vector((0.05, -0.05, 1.0)))


def take(arm, side, f, point, up, pole=None, frame="chest", roll=0.0):
    sx = 1 if side == "L" else -1
    ap.take(arm, side, ((WRIST_L, GRIP_L, UP) if side == "L" else (WRIST_R, GRIP_R, UP)), f, point, up, pole or (0.75 * sx, 0.5, -0.5), frame=frame, roll=roll)


def free(arm, legs=False):
    act = arm.animation_data.action
    names = ("upper_arm.", "forearm.", "hand.") + (("thigh.", "shin.", "foot.", "hips", "spine", "chest", "head") if legs else ())
    for c in [c for c in act.fcurves if any(b in c.data_path for b in names)]:
        act.fcurves.remove(c)


def place(arm, bone, f, at, R):
    """Key a loose bone (the broom) to stand anywhere in the world: its head at `at`, turned by R from its rest."""
    import bpy
    ap.turn(arm, bone, f, R)
    bpy.context.scene.frame_set(f)
    pb = arm.pose.bones[bone]
    M = Matrix.Translation(at) @ (R @ pb.bone.matrix_local.to_3x3()).to_4x4()
    pb.matrix = M
    pb.keyframe_insert("location", frame=f)


def idle_keys(arm):
    P = arm.pose.bones
    for f, k, s in ((1, 0.0, 0.0), (16, 0.7, 1.0), (31, 0.0, 0.0), (46, 0.7, -1.0), (61, 0.0, 0.0)):
        key_loc(P["hips"], f, (0.005 * s, -0.006 * k, 0))
        key_rot(P["hips"], f, y=-5, z=-1.8 * s)
        key_rot(P["spine"], f, z=1.4 * s, x=1.0 * k)
        key_rot(P["chest"], f, x=-2.5 * k, z=0.6 * s)
        key_rot(P["head"], f, x=1.8 * k, z=3.5 * s + 1.5, y=5 + 2 * s)
        for q, sx in (("L", 1), ("R", -1)):
            key_rot(P[f"thigh.{q}"], f, x=-2 * k, z=1.8 * s)
            key_rot(P[f"shin.{q}"], f, x=4 * k)
            key_rot(P[f"foot.{q}"], f, x=-2 * k)
        take(arm, "R", f, BROOM[0] + Vector((0, 0, 0.004 * k)), BROOM[1] + Vector((0.02 * s, 0, 0)))
        take(arm, "L", f, FLASK[0] + Vector((0.006 * s, 0, 0.008 * k)), FLASK[1] + Vector((0.16 * s, 0.05 * k, 0)))      # swirls the potion


def walk_keys(arm):
    bc.walk_keys(arm)
    free(arm)
    P = arm.pose.bones
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, y=-4 * s, z=3 * s)
        take(arm, "R", f, BROOM[0] + Vector((-0.01, 0.020 * s, 0.045 + 0.008 * c)), BROOM[1] + Vector((-0.05, -0.16 - 0.10 * s, 0)))
        take(arm, "L", f, FLASK[0] + Vector((0, 0.020 * -s, 0.010 * c)), FLASK[1] + Vector((0.10 * s, 0, 0)))


def run_keys(arm):
    """Why run? She stands on the broom and rides it, left foot first, arms out for balance."""
    P = arm.pose.bones
    rest = (UP - mir(D) * UP.dot(mir(D))).normalized()
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(ph)
        key_loc(P["hips"], f, (0, 0.130 + 0.018 * s, 0.0))
        key_rot(P["hips"], f, y=-58, x=0, z=2 * c)
        key_rot(P["spine"], f, y=14, x=9 + 2 * s, z=4)
        key_rot(P["chest"], f, y=20, x=7 - 2 * s, z=3)
        key_rot(P["head"], f, y=22, x=-9, z=-5 + 2 * c)
        flat = Matrix.Rotation(math.radians(-58), 3, "Z") @ Matrix.Rotation(math.radians(3 * c), 3, "X")
        soles = []
        for q, sx, out, th, sh in (("L", 1, 27, -34, 52), ("R", -1, 25, -40, 62)):
            key_rot(P[f"thigh.{q}"], f, x=th - 4 * s, z=-out * sx)
            key_rot(P[f"shin.{q}"], f, x=sh + 7 * s)
            ap.turn(arm, f"foot.{q}", f, flat)
            soles.append(ap.on(arm, f"foot.{q}", f, (0.090 * sx, -0.045, 0.0)))
        take(arm, "R", f, (-0.400, 0.010, 0.830 + 0.02 * c), (-0.40, -0.60, 0.70), pole=(-0.4, 0.6, -0.7))
        take(arm, "L", f, (0.375, -0.130, 0.900 - 0.02 * c), (0.25 + 0.1 * c, 0.05, 1.0), pole=(0.5, 0.6, -0.6))
        # the broom under her soles, bristles behind
        up = soles[0] - soles[1]
        up = Vector((0.25 * up.x, up.y, up.z)).normalized()
        mid = (soles[0] + soles[1]) / 2 - Vector((0, 0, 0.024))
        R = ap.frame_of(up, Vector((1, 0, 0.12 * s))) @ ap.frame_of(rest, mir(D)).inverted()
        place(arm, "broom", f, mid + up * (GRIP_AT - 0.70), R)


def jump_keys(arm):
    bc.jump_keys(arm)
    free(arm)
    for f, k in ((1, 0.0), (9, -0.5), (13, 0.7), (19, 1.0), (26, 0.8), (30, 0.1), (40, 0.0)):
        u = max(k, 0)
        take(arm, "R", f, BROOM[0] + Vector((-0.030 * u, 0.02 * u, 0.120 * k)), BROOM[1] + Vector((-0.45 * u, -0.10 * u, 0)))
        take(arm, "L", f, FLASK[0] + Vector((0.060 * u, 0.06 * u, 0.170 * k)), FLASK[1] + Vector((0.30 * u, 0, 0)))


def wave_keys(arm):
    """Holds the potion up to the light and shakes it."""
    P = arm.pose.bones
    for f, k, w in ((1, 0, 0), (8, 1, 0), (14, 1, 1), (20, 1, -1), (26, 1, 1), (32, 1, -1), (40, 0, 0)):
        key_rot(P["hips"], f, y=-5, z=3 * w * k)
        key_rot(P["chest"], f, z=-4 * k, x=-3 * k)
        key_rot(P["head"], f, z=7 * k + 2 * w + 1.5 * (1 - k), y=5 - 12 * k, x=-6 * k)
        key_loc(P["hips"], f, (0, 0.010 * k * abs(w), 0))
        take(arm, "R", f, *BROOM)
        take(arm, "L", f, FLASK[0].lerp(Vector((0.375, -0.150, 0.985)), k), FLASK[1] + Vector((0.55 * w * k, 0, 0)))


def hit_keys(arm):
    bc.hit_keys(arm)
    free(arm)
    P = arm.pose.bones
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        key_rot(P["head"], f, x=-12 * k, z=6 * k)
        take(arm, "R", f, BROOM[0] + Vector((-0.02 * k, 0.02 * k, 0.06 * k)), BROOM[1] + Vector((-0.45 * k, 0.05 * k, 0)))
        take(arm, "L", f, FLASK[0] + Vector((0.10 * k, 0.06 * k, 0.03 * k)), FLASK[1] + Vector((0.55 * k, 0, 0)))


@bc.hit(20)  # the potion leaves her hand
def cast_keys(arm):
    """Shakes the flask, winds up on one leg and throws it; a new one is up her sleeve."""
    P = arm.pose.bones
    #      f  low  turn lean  hand (from the chest)     the flask's top        back leg
    seq = [(1, 0.0, -5, 0, FLASK[0], FLASK[1], 0),
           (5, 0.2, -2, 0, Vector((0.285, -0.230, 0.840)), Vector((0.55, 0, 1)), 0),
           (8, 0.2, -2, 0, Vector((0.285, -0.230, 0.840)), Vector((-0.45, 0, 1)), 0),
           (13, 0.4, 32, -9, Vector((0.330, 0.060, 1.000)), Vector((0.30, 0.65, 0.8)), 18),
           (17, 0.1, 18, -4, Vector((0.300, -0.030, 1.160)), Vector((0.15, 0.35, 1.0)), 30),
           (20, 0.4, -24, 12, Vector((0.195, -0.350, 0.960)), Vector((0.05, -0.95, 0.35)), 42),
           (25, 0.5, -32, 15, Vector((0.120, -0.330, 0.760)), Vector((-0.10, -0.90, -0.30)), 34),
           (34, 0.2, -12, 4, Vector((0.225, -0.250, 0.740)), Vector((0.0, -0.20, 1.0)), 8),
           (42, 0.0, -5, 0, FLASK[0], FLASK[1], 0)]
    for f, low, tn, lean, hand, up, bk in seq:
        key_loc(P["hips"], f, (0, -0.045 * low, 0.05 * lean / 15))
        key_rot(P["hips"], f, y=tn * 0.35)
        key_rot(P["spine"], f, y=tn * 0.3, x=lean * 0.5)
        key_rot(P["chest"], f, y=tn * 0.35, x=lean * 0.5)
        key_rot(P["head"], f, y=-tn * 0.8 + 3, x=-lean * 0.6, z=3)
        key_rot(P["thigh.R"], f, x=-24 * low, y=-tn * 0.3)
        key_rot(P["shin.R"], f, x=46 * low)
        key_rot(P["foot.R"], f, x=-22 * low)
        key_rot(P["thigh.L"], f, x=-24 * low + bk, y=-tn * 0.3)
        key_rot(P["shin.L"], f, x=46 * low + bk * 1.2)
        key_rot(P["foot.L"], f, x=-22 * low + bk * 0.3)
        take(arm, "R", f, BROOM[0] + Vector((-0.02, 0.0, 0.04 * low)), BROOM[1] + Vector((-0.25 * abs(tn) / 32, 0, 0)))
        take(arm, "L", f, hand, up, pole=(0.8, 0.4, -0.4))
    pb = P["flask"]
    for f, k in ((1, 1), (19, 1), (20, 0.02), (33, 0.02), (36, 1.2), (39, 1)):
        pb.scale = (k, k, k)
        pb.keyframe_insert("scale", frame=f)


def _swat(arm, seq):
    """frame, low, turn (+ to her left), lean, forward, up; the broom (hand and way of its handle, as her chest sees them; its straw is the other end);
    the flask arm (hand); left and right foot back and up"""
    P = arm.pose.bones
    J = {k: Vector(v) for k, v in JOINTS.items()}
    for f, low, tn, lean, fwd, up, hand, way, fl, (bl, ul), (br, ur) in seq:
        key_rot(P["hips"], f, y=tn * 0.35)
        mp.stand(arm, J, f, drop=0.045 * low - up, fwd=-fwd, feet={"L": (bl, ul, 70 * ul), "R": (br, ur, 70 * ur)})
        key_rot(P["hips"], f, y=tn * 0.35, x=lean * 0.2)
        key_rot(P["spine"], f, y=tn * 0.3, x=lean * 0.4)
        key_rot(P["chest"], f, y=tn * 0.35, x=lean * 0.4)
        key_rot(P["head"], f, y=-tn * 0.8 + 3, x=-lean * 0.6, z=3)
        take(arm, "R", f, hand, way)
        take(arm, "L", f, FLASK[0] + Vector(fl), FLASK[1], pole=(0.8, 0.4, -0.4))


@bc.hit(14)  # the straw goes by in front
def sweep_keys(arm):
    """The broom swung round like a bat, magic flying off the straw."""
    side, still = Vector((0.03, 0.03, 0.05)), (0.0, 0.0)
    _swat(arm, [(1, 0.0, -5, 0, 0.0, 0.0, BROOM[0], BROOM[1], (0, 0, 0), still, still),
                (5, 0.6, -26, 2, -0.01, 0.0, (-0.320, -0.120, 0.880), (0.55, -0.40, 0.73), side, (-0.03, 0), (0.03, 0)),
                (9, 0.8, -38, 2, -0.02, 0.0, (-0.330, -0.030, 0.900), (0.80, -0.55, 0.22), side * 1.5, (-0.04, 0), (0.05, 0)),
                (12, 0.7, -8, 6, 0.04, 0.0, (-0.300, -0.200, 0.880), (0.62, 0.78, 0.05), side * 1.5, (-0.10, 0), (0.07, 0)),
                (14, 0.7, 22, 9, 0.08, 0.0, (-0.200, -0.310, 0.860), (0.20, 0.97, 0.05), side * 2, (-0.13, 0), (0.09, 0)),
                (17, 0.6, 42, 6, 0.08, 0.0, (-0.060, -0.330, 0.860), (-0.75, 0.60, 0.05), side * 2, (-0.13, 0), (0.09, 0)),
                (22, 0.5, 40, 4, 0.07, 0.0, (-0.070, -0.325, 0.850), (-0.72, 0.60, 0.22), side * 1.5, (-0.11, 0), (0.07, 0)),
                (28, 0.3, 14, 1, 0.03, 0.0, (-0.230, -0.240, 0.830), (-0.15, 0.10, 0.98), side, (-0.04, 0), (0.03, 0)),
                (36, 0.0, -5, 0, 0.0, 0.0, BROOM[0], BROOM[1], (0, 0, 0), still, still)])


@bc.hit(20)  # the straw comes down in front of her
def swat_keys(arm):
    """Finisher: a jump with the broom right back over her shoulder, and everything she has brewed goes into the swing."""
    side, still = Vector((0.03, 0.03, 0.06)), (0.0, 0.0)
    _swat(arm, [(1, 0.0, -5, 0, 0.0, 0.0, BROOM[0], BROOM[1], (0, 0, 0), still, still),
                (5, 1.8, -20, 10, 0.0, 0.0, (-0.330, -0.090, 0.860), (0.10, -0.60, 0.79), side, (-0.02, 0), (0.04, 0)),
                (9, 2.0, -30, 4, -0.02, 0.0, (-0.330, -0.030, 1.020), (0.24, -0.93, -0.28), side * 2, (-0.02, 0), (0.05, 0)),
                (13, 0.0, -24, -12, 0.02, 0.17, (-0.320, -0.050, 1.120), (0.22, -0.90, -0.38), side * 2.5, (-0.04, 0.22), (0.10, 0.26)),
                (16, 0.0, -14, -14, 0.06, 0.27, (-0.310, -0.090, 1.150), (0.18, -0.80, -0.57), side * 2.5, (-0.08, 0.36), (0.16, 0.38)),
                (18, 0.0, 4, 8, 0.10, 0.15, (-0.270, -0.270, 1.080), (0.05, 0.30, -0.95), side * 2, (-0.14, 0.17), (0.16, 0.20)),
                (20, 2.4, 22, 26, 0.13, 0.0, (-0.190, -0.330, 0.800), (0.0, 0.96, 0.28), side, (-0.18, 0), (0.14, 0)),
                (26, 2.3, 21, 24, 0.13, 0.0, (-0.192, -0.328, 0.805), (0.0, 0.96, 0.30), side, (-0.18, 0), (0.14, 0)),
                (32, 0.9, 6, 8, 0.05, 0.0, (-0.260, -0.250, 0.820), (-0.05, 0.35, 0.93), side * 0.5, (-0.07, 0), (0.06, 0)),
                (40, 0.0, -5, 0, 0.0, 0.0, BROOM[0], BROOM[1], (0, 0, 0), still, still)])


SPEC = dict(joints=JOINTS, radii=RADII, mats=mats(), parts=parts, emit=1.6, texels=7, lod_texels=3,
            clips={"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Cast": cast_keys, "Combo2": sweep_keys, "Combo3": swat_keys})
