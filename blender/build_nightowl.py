"""夜梟 RX-9 Night Owl: a slim stealth sniper with an owl's face (build_mecha.py --char nightowl).

Midnight plates over a gunmetal frame, violet where it folds, green light in the seams. The owl is in the outline: two dished discs of small
feathers round the eyes, ears swept up from the brow, wings of plate folded behind the arms like a mantle, talons for feet.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import anime_parts as ap
import build_character as bc
import chibi_parts as cp
import ink_parts as ip
import mecha_parts as mp
from build_character import key_loc, key_rot, make_mat, mirror_joints
from mecha_parts import At, Mv, Turn, cut, hull, plate, sym

H = 2.36


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.03, "noise_scale": 5, **k})          # noqa: E731
    M = dict(
        navy=m("navy", "#2B3760", 0.34), purple=m("purple", "#4F3D92", 0.32), lilac=m("lilac", "#A99ADF", 0.34), night=m("night", "#1C2340", 0.36),
        frame=m("frame", "#444A57", 0.40, metal=0.8), dark=m("dark", "#0F1118", 0.7), line=m("line", "#10131F", 0.75), chrome=m("chrome", "#CBD2DE", 0.16, metal=1.0),
        rubber=m("rubber", "#1B1D24", 0.82), gold=m("gold", "#E3AE4B", 0.28, metal=0.6), glass=m("glass", "#07261A", 0.06), glow=m("glow", "#2BFF84", 0.2, noise=0.0, emit_strength=1.15),
        cloth=m("cloth", "#2E3558", 0.88, noise=0.08, noise_scale=30), cloth_in=m("cloth_in", "#4A3A78", 0.88, noise=0.06, noise_scale=30), hem=m("hem", "#8E7FCB", 0.8),
        num=m("num", "#4F3D92", 0.32), badge=m("badge", "#4F3D92", 0.32), gun=m("gun", "#2B3760", 0.34), tag=m("tag", "#2B3760", 0.34))
    mp.LINE["mat"] = M["line"]
    for k in ("navy", "purple", "night", "num", "badge", "gun", "tag"):
        mp.worn(M[k], "#8790AE", 0.34)
    mp.worn(M["frame"], "#C9CED6", 0.7, 40)
    pictures(M)
    M["white"] = M["navy"]                                   # (the names mecha_parts asks for)
    return M


def rig():
    return mirror_joints({
        "hips": (0, 0, 1.12), "spine": (0, 0, 1.3), "chest": (0, 0, 1.52),
        "neck": (0, 0, 1.8), "head": (0, 0, 1.86), "head_top": (0, 0, 2.16),
        "shoulder.L": (0.26, 0, 1.7), "elbow.L": (0.42, 0.03, 1.42),
        "wrist.L": (0.53, 0.0, 1.15), "hand_end.L": (0.57, -0.02, 1.04),
        "hip.L": (0.13, 0, 1.05), "knee.L": (0.165, -0.070, 0.62),
        "ankle.L": (0.178, 0.062, 0.185), "toe.L": (0.182, -0.15, 0.05),
    })


# ---- pictures ------------------------------------------------------------------------------------------------------------------------------------
def pictures(M):
    p = ap.Picture(512, 512)
    mp.words(p, "RX-9", 0.50, 0.60, 0.26, "#E9E4FF", "DejaVuSansCondensed-Bold", lean=0.18)
    mp.words(p, "NIGHT OWL", 0.50, 0.38, 0.085, "#BFB3EE", "DejaVuSansCondensed-Bold", spread=0.10)
    ip.painted([M["num"]], p)

    def owl(d, X, Y):                                        # the badge: an owl's mask over a crescent
        for g in (-1, 1):
            d.polygon([(X(0.5 + g * x), Y(y)) for x, y in ((0.0, 0.56), (0.10, 0.66), (0.34, 0.86), (0.30, 0.62), (0.26, 0.42), (0.12, 0.28), (0.0, 0.18))], fill=255)

    def eyes(d, X, Y):
        for g in (-1, 1):
            x, y, r = 0.5 + g * 0.135, 0.50, 0.090
            d.ellipse([X(x - r), Y(y + r), X(x + r), Y(y - r)], fill=255)
        d.polygon([(X(0.46), Y(0.44)), (X(0.54), Y(0.44)), (X(0.5), Y(0.30))], fill=255)
    p = ap.Picture(384, 384)
    p.draw(owl, "#E9E4FF")
    p.draw(eyes, "#33286B")
    p.draw(lambda d, X, Y: [d.ellipse([X(0.5 + g * 0.135 - 0.042), Y(0.542), X(0.5 + g * 0.135 + 0.042), Y(0.458)], fill=255) for g in (-1, 1)], "#58FF9C")
    ip.painted([M["badge"]], p)
    p = ap.Picture(1024, 256)
    mp.words(p, "NO-9 LONGSIGHT", 0.5, 0.52, 0.36, "#E9E4FF", "DejaVuSansCondensed-Bold", spread=0.06, lean=0.18)
    ip.painted([M["gun"]], p)
    p = ap.Picture(512, 256)
    mp.words(p, "09", 0.5, 0.52, 0.62, "#BFB3EE", "DejaVuSansCondensed-Bold", lean=0.18)
    ip.painted([M["tag"]], p)
    # the tails: an owl's barred feather in cloth
    p = ap.Picture(512, 1536)
    U, W = p.grid()
    x = np.abs(U - 0.5) * 2
    rng = np.random.default_rng(3)
    for k in range(9):
        z = 0.94 - 0.105 * k
        d = W - (z - 0.045 * x + 0.004 * np.sin(U * 41 + k))
        p.lay(0.85 * np.clip((0.020 + 0.006 * math.sin(k * 2.1) - np.abs(d)) * 90 + 0.5, 0, 1) * np.clip((0.90 - x) * 9, 0, 1), "#1A1F38")
        p.lay(0.75 * np.clip((0.0045 - np.abs(d + 0.030)) * 220 + 0.5, 0, 1) * np.clip((0.90 - x) * 9, 0, 1), "#7D6FBE")
    p.lay(np.clip((0.016 - np.abs(U - 0.5)) * 160 + 0.5, 0, 1) * 0.8, "#8E7FCB")
    p.lay(0.18 * rng.random((p.h, p.w)) * (1 - W), "#A99ADF")
    p.a[-1, 0] = 0
    ip.painted([M["cloth"]], p)


# ---- head ------------------------------------------------------------------------------------------------------------------------------------------
HEAD = Vector((0, -0.006, 1.985))


def head(M):
    parts, C = [], HEAD
    F = At(C)
    add = lambda o: parts.extend((q, "head") for q in (o if isinstance(o, list) else [o]))                 # noqa: E731
    both = lambda o: (add(o), parts.extend(mp.mirror([(q, "head") for q in (o if isinstance(o, list) else [o])])))        # noqa: E731
    dome = hull("helmet", [(-0.072, cut(0.082, -0.040, 0.112, 0.030, 0.045)), (-0.010, cut(0.122, -0.074, 0.142, (0.040, 0.040), 0.055)), (0.066, cut(0.124, -0.082, 0.138, (0.048, 0.045), 0.055), 0.06), (0.108, cut(0.094, -0.056, 0.106, (0.040, 0.045), 0.045), 0.10), (0.128, cut(0.050, -0.018, 0.064, 0.024, 0.030), 0.08)],
                M["navy"], F, bevel=0.007, seams=[((0, 0.050, 0), (0, 1, 0.30), lambda c, n: c.z > -0.02), ((0, 0, 0.040), (0, 0.0, 1), lambda c, n: c.y > 0.05)])
    add(dome)
    add(hull("crown", [(0.0, [(-0.024, -0.105), (0.024, -0.105), (0.030, 0.080), (-0.030, 0.080)]), (0.020, [(-0.010, -0.080), (0.010, -0.080), (0.016, 0.066), (-0.016, 0.066)])], M["purple"], F @ Mv(0, 0.0, 0.112) @ Turn(x=-7), bevel=0.004, panels=[dict(at="top", edge=0.005, depth=0.003, mat=M["glow"])]))
    # the face below the discs
    add(hull("jaw", [(-0.098, sym([(0.0, -0.084), (0.034, -0.070), (0.050, -0.010), (0.0, 0.010)])), (-0.060, sym([(0.0, -0.110), (0.056, -0.088), (0.080, -0.010), (0.0, 0.010)])), (0.0, sym([(0.0, -0.100), (0.070, -0.080), (0.095, -0.010), (0.0, 0.010)]))], M["frame"], F, bevel=0.005))
    for sx in (-1, 1):
        for k in range(3):
            add(hull(f"slit{sx}{k}", [(-0.0028, cut(0.015 - 0.002 * k, -0.004, 0.010, 0.002)), (0.0028, cut(0.015 - 0.002 * k, -0.004, 0.010, 0.002))], M["glow"] if k == 0 else M["dark"], F @ Mv(0.030 * sx, -0.0990 + 0.0078 * k, -0.060 - 0.0125 * k) @ Turn(z=21 * sx), bevel=0))
    # the discs: a dish, and round its outer side two rows of small feathers
    e, d = C + Vector((0.0585, -0.098, 0.022)), Vector((0.30, -1, 0.05)).normalized()
    both(cp.turned("disc", [(-0.030, 0.050), (-0.018, 0.076), (0.004, 0.079), (0.010, 0.0745), (0.004, 0.066), (-0.008, 0.050), (-0.010, 0.040)], e, M["lilac"], tuple(d), n=40, sharp=35))
    D = At(e, (0, 0, 1), d)                                  # its -y looks out of the disc
    r = D.to_3x3()
    for row, (r0, r1, n, mat, back, tilt) in enumerate(((0.068, 0.112, 13, "purple", 0.014, 24), (0.060, 0.094, 12, "lilac", 0.002, 20))):
        for k in range(n):
            a = math.radians(-112 + (206 + 6 * row) * k / (n - 1) + 4 * row)        # from under the beak round to the brow
            way = r @ Vector((math.cos(a), math.tan(math.radians(tilt)), math.sin(a)))
            out = r @ Vector((math.cos(a) * math.tan(math.radians(tilt)), -1, math.sin(a) * math.tan(math.radians(tilt))))
            q = e + r @ Vector((r0 * math.cos(a), back, r0 * math.sin(a)))
            w, long = 0.0125 if row == 0 else 0.0110, (r1 - r0) * (1.18 if k > n - 4 else 1.0)
            both(hull(f"ruff{row}_{k}", [(0.0, [(-0.7 * w, -0.0020), (0.7 * w, -0.0020), (0.7 * w, 0.002), (-0.7 * w, 0.002)]), (0.62 * long, [(-w, -0.0025), (w, -0.0025), (w, 0.0015), (-w, 0.0015)]), (long, [(-0.25 * w, -0.0010), (0.25 * w, -0.0010), (0.25 * w, 0.001), (-0.25 * w, 0.001)])],
                      M[mat], At(q, way, out), bevel=0.0012, seg=1))
    both(cp.turned("eye_seat", [(-0.020, 0.046), (0.004, 0.049), (0.010, 0.046), (0.010, 0.040)], e, M["chrome"], tuple(d), n=36, sharp=28))
    both(mp.lens("eye", e + d * 0.006, d, 0.0385, M, n=36, depth=0.42))
    both(cp.turned("pupil", [(0.0128, 0.0128), (0.0146, 0.0118), (0.0158, 0.0070), (0.0160, 0.0004)], e + d * 0.006, M["glass"], tuple(d), n=24, sharp=60))
    both(cp.turned("eye_ring", [(0.0150, 0.0305), (0.0162, 0.0290), (0.0150, 0.0275)], e + d * 0.006, M["chrome"], tuple(d), n=32, sharp=60))
    # ears: they start as the brow between the eyes and sweep up past the crown
    for k, (o, way, long, w, mat) in enumerate((((0.010, -0.150, 0.052), (0.50, 0.56, 0.62), 0.330, 0.030, "purple"), ((0.050, -0.106, 0.098), (0.42, 0.66, 0.60), 0.225, 0.024, "navy"))):
        o, way = C + Vector(o), Vector(way).normalized()
        both(hull(f"ear{k}", [(0.0, [(-0.35 * w, -0.008), (0.30 * w, -0.008), (0.30 * w, 0.016), (-0.35 * w, 0.016)]), (0.34 * long, [(-0.95 * w, -0.012), (0.75 * w, -0.012), (0.75 * w, 0.016), (-0.95 * w, 0.016)]), (0.72 * long, [(-0.80 * w, -0.008), (0.55 * w, -0.008), (0.55 * w, 0.008), (-0.80 * w, 0.008)]), (long, [(-0.10 * w, -0.002), (0.10 * w, -0.002), (0.10 * w, 0.002), (-0.10 * w, 0.002)])],
                  M[mat], At(o, way, (0.35, -0.85, 0.35)), bevel=0.0035, panels=[dict(at=[(1, 0)], edge=0.008, depth=0.003, mat=M["lilac"])] if k == 0 else [], seams=[((0, 0, 0.60 * long), (0.35, 0, 1))]))
    # beak
    add(hull("beak", [(-0.066, sym([(0.0, -0.146), (0.0035, -0.140), (0.004, -0.126), (0.0, -0.122)])), (-0.040, sym([(0.0, -0.164), (0.012, -0.142), (0.017, -0.110), (0.0, -0.096)])), (0.006, sym([(0.0, -0.158), (0.013, -0.136), (0.021, -0.104), (0.0, -0.090)])), (0.050, sym([(0.0, -0.148), (0.006, -0.140), (0.010, -0.110), (0.0, -0.096)]))],
             M["gold"], F, bevel=0.003, seams=[((0, 0, -0.022), (0, 0.45, 1))]))
    # plates down the back of the neck
    for k in range(3):
        z = 0.022 - 0.046 * k
        add(hull(f"nape{k}", [(-0.034, sym([(0.0, 0.158), (0.050 - 0.006 * k, 0.140), (0.062 - 0.006 * k, 0.100), (0.0, 0.090)][::1])[::-1]), (0.018, sym([(0.0, 0.146), (0.052 - 0.006 * k, 0.130), (0.064 - 0.006 * k, 0.095), (0.0, 0.085)])[::-1])], M["purple" if k % 2 == 0 else "night"], F @ Mv(0, -0.012 * k, z), bevel=0.004))
    both(cp.turned("ear_drum", [(0, 0.030), (0.010, 0.031), (0.016, 0.026), (0.016, 0.018), (0.011, 0.016)], C + Vector((0.119, 0.034, 0.014)), M["frame"], (1, 0, 0), n=24, sharp=28))
    both(cp.turned("ear_lamp", [(0.010, 0.0165), (0.0135, 0.012), (0.0145, 0.001)], C + Vector((0.119, 0.034, 0.014)), M["glow"], (1, 0, 0), n=16))
    o = mp.bellows("neck", (0, 0.010, 1.750), (0, 0.004, 1.915), 0.056, M["rubber"], folds=5)
    parts.append((mp.share(o, "chest", "head", 1.78, 1.90), "skinned"))
    return parts


def cowl(M):
    """The scarf round his neck: two loose rolls of cloth, lower in front."""
    prof = [(0.088, 1.852), (0.100, 1.874), (0.122, 1.874), (0.146, 1.850), (0.155, 1.818), (0.146, 1.793), (0.150, 1.784), (0.176, 1.778), (0.196, 1.752), (0.198, 1.720), (0.180, 1.692), (0.150, 1.684)]
    P = ip.smooth([(r, 0.0, z) for r, z in prof], 34 if bc.DETAIL > 0.6 else 13)
    n, rows = 150 if bc.DETAIL > 0.6 else 44, []
    for j, (r, _, z) in enumerate(P):
        t, row = j / (len(P) - 1), []
        for i in range(n):
            a = 2 * math.pi * i / n
            front = 0.5 - 0.5 * math.sin(a)                  # 1 before him
            crease = lambda x: 0.55 - abs(math.sin(0.5 * x)) ** 0.7                     # noqa: E731  (round folds, sharp between them)
            f = 0.0120 * crease(7 * a + 8.5 * t + 0.8) + 0.0085 * crease(11 * a - 12.0 * t) + 0.0030 * math.sin(3 * a + 20 * t)
            q = r + f * math.sin(math.pi * t) ** 0.5
            row.append((q * 1.06 * math.cos(a), 0.012 + q * (0.92 + 0.06 * front) * math.sin(a), z - (0.030 + 0.050 * t) * front ** 1.5 + 0.004 * math.sin(7 * a + 6 * t)))
        rows.append(row)
    o = ip.grid_mesh("cowl", rows, M["cloth_in"], closed=True)
    bc.shade(o, True, 60)
    me = o.data                                              # faces outward: judged on its widest part
    if sum((f.normal.x * f.center.x + f.normal.y * f.center.y) * f.area for f in me.polygons if f.center.xy.length > 0.155) < 0:
        me.flip_normals()
    o["texel"] = 0.8
    return [(o, "chest")]


# ---- trunk -----------------------------------------------------------------------------------------------------------------------------------------
def trunk(M):
    parts, L = [], []
    add = lambda o, b="chest": parts.extend((q, b) for q in (o if isinstance(o, list) else [o]))             # noqa: E731
    lef = lambda o, b="chest": L.extend((q, b) for q in (o if isinstance(o, list) else [o]))                 # noqa: E731
    F = At((0, 0, 1.58))
    add(hull("chest_core", [(-0.140, cut(0.092, -0.080, 0.095, 0.03)), (-0.050, cut(0.150, -0.105, 0.125, 0.04)), (0.100, cut(0.185, -0.095, 0.125, 0.04)), (0.160, cut(0.115, -0.065, 0.095, 0.03))], M["frame"], F, bevel=0.007))
    br = hull("breast", [(-0.128, [(0.012, -0.104), (0.060, -0.094), (0.098, -0.044), (0.094, 0.030), (0.012, 0.030)]), (-0.055, [(0.012, -0.156), (0.104, -0.136), (0.156, -0.064), (0.150, 0.044), (0.012, 0.044)]), (0.052, [(0.012, -0.168), (0.128, -0.146), (0.200, -0.070), (0.194, 0.056), (0.012, 0.056)]), (0.122, [(0.012, -0.112), (0.110, -0.098), (0.166, -0.048), (0.160, 0.060), (0.012, 0.060)])],
              M["navy"], F, bevel=0.007, panels=[dict(at=[(1, 1)], edge=0.013, depth=0.004, mat=M["purple"])], seams=[((0, 0, 0.080), (0, 0.0, 1), None), ((0.060, 0, 0), (1, 0, 0.55), lambda c, n: n.y < -0.8 and c.z < 0.05)])
    lef(br)
    lef(mp.lit("breast_light", br, [(0.138, -0.5, 1.624), (0.020, -0.5, 1.512)], (0, 1, 0), 0.0075, M["glow"]))
    # the lamp in the middle: a lozenge in a gold seat
    Z = lambda k, h: [(-0.030 * k, 0.0), (0.0, -0.046 * h), (0.030 * k, 0.0), (0.0, 0.040 * h)]              # noqa: E731
    K = At((0, -0.183, 1.606), (0, -0.05, 1))
    add(plate("lamp_seat", Z(1.35, 1.35), 0.030, M["gold"], K, bevel=0.003, panels=[dict(at="top", edge=0.007, depth=0.006, mat=M["dark"])]))
    add(plate("lamp", Z(0.92, 0.92), 0.010, M["glow"], K @ Mv(0, -0.0005, 0), bevel=0.0045))
    lef(hull("rib", [(-0.044, cut(0.034, -0.060, 0.078, 0.016)), (0.040, cut(0.046, -0.080, 0.090, 0.018))], M["purple"], At((0.132, 0.0, 1.462), (0.34, 0, 1)), bevel=0.005, seams=[((0, 0, 0.004), (0, 0, 1))]))
    lef(mp.louvre("rib_vent", At((0.170, 0.010, 1.462), (0.34, 0, 1), (1, 0, -0.34)), 0.046, 0.024, 3, M, slat="chrome"))
    # collar: a plate on each shoulder, under the scarf
    lef(hull("collar", [(-0.012, [(0.0, -0.085), (0.080, -0.094), (0.112, -0.055), (0.112, 0.090), (0.080, 0.110), (0.0, 0.100)]), (0.020, [(0.004, -0.080), (0.074, -0.086), (0.100, -0.052), (0.100, 0.084), (0.072, 0.100), (0.004, 0.094)])],
             M["purple"], At((0.072, 0.005, 1.712), (-0.30, -0.04, 1)), bevel=0.005, panels=[dict(at="top", edge=0.014, depth=0.004, mat=M["night"])]))
    # belly
    o = mp.bellows("belly", (0, 0.008, 1.130), (0, 0.008, 1.455), 0.090, M["rubber"], folds=8, n=30, squash=0.84)
    parts.append((mp.share(o, "hips", "chest", 1.18, 1.44), "skinned"))
    for k, (z, b, w) in enumerate(((1.402, "chest", 0.086), (1.334, "spine", 0.079), (1.268, "spine", 0.074))):
        add(hull(f"belly{k}", [(-0.040, sym([(0.0, -0.106), (0.044, -0.096), (w * 0.94, -0.050), (w * 0.86, 0.0), (0.0, 0.0)])), (0.0, sym([(0.0, -0.126), (0.048, -0.114), (w * 1.06, -0.056), (w, 0.0), (0.0, 0.0)])), (0.028, sym([(0.0, -0.114), (0.045, -0.103), (w, -0.052), (w * 0.94, 0.0), (0.0, 0.0)]))],
                 M["night"] if k % 2 else M["navy"], At((0, 0, z)), bevel=0.0045), b)
    lef(mp.share(mp.cable("hose", [(0.105, -0.020, 1.430), (0.122, -0.035, 1.340), (0.112, -0.030, 1.250), (0.092, -0.020, 1.180)], 0.0125, M["rubber"], n=20, sides=8, ribs=16), "hips", "chest", 1.20, 1.41), "skinned")
    lef(mp.share(mp.cable("hose_b", [(0.075, 0.085, 1.440), (0.098, 0.105, 1.340), (0.092, 0.095, 1.250), (0.070, 0.060, 1.170)], 0.0125, M["rubber"], n=20, sides=8, ribs=16), "hips", "chest", 1.20, 1.42), "skinned")
    return parts + L + mp.mirror(L)


def hips(M):
    parts, L = [], []
    add = lambda o: parts.extend((q, "hips") for q in (o if isinstance(o, list) else [o]))                   # noqa: E731
    lef = lambda o: L.extend((q, "hips") for q in (o if isinstance(o, list) else [o]))                       # noqa: E731
    F = At((0, 0.004, 1.125))
    add(hull("pelvis", [(-0.090, cut(0.048, -0.060, 0.064, 0.024)), (-0.030, cut(0.108, -0.088, 0.092, 0.034)), (0.028, cut(0.134, -0.098, 0.100, 0.038)), (0.056, cut(0.108, -0.086, 0.090, 0.034))], M["frame"], F, bevel=0.007))
    add(hull("belt", [(-0.016, cut(0.142, -0.112, 0.110, 0.040)), (0.006, cut(0.152, -0.120, 0.118, 0.040)), (0.030, cut(0.142, -0.112, 0.110, 0.040))], M["purple"], F @ Mv(z=0.022), bevel=0.005, seams=[((0.082, 0, 0), (1, 0, 0), None), ((-0.082, 0, 0), (1, 0, 0), None)]))
    add(hull("cod", [(-0.185, sym([(0.0, -0.086), (0.012, -0.078), (0.018, -0.030), (0.0, -0.016)])), (-0.070, sym([(0.0, -0.148), (0.034, -0.126), (0.046, -0.050), (0.0, -0.030)])), (0.036, sym([(0.0, -0.158), (0.042, -0.136), (0.052, -0.060), (0.0, -0.040)])), (0.056, sym([(0.0, -0.142), (0.036, -0.124), (0.044, -0.060), (0.0, -0.040)]))],
             M["navy"], F, bevel=0.005, panels=[dict(at=[(1, 0), (1, 5)], edge=0.011, depth=0.004, mat=M["purple"])]))
    # skirts: long ones before the thighs, one at each side
    A = At((0.094, -0.134, 1.118), (0.06, 0.24, 1), (0.22, -1, 0.10))
    sk = plate("skirt_f", [(-0.046, 0.0), (-0.050, -0.110), (0.008, -0.235), (0.060, -0.165), (0.062, 0.0)], 0.020, M["navy"], A, bevel=0.005, panels=[dict(at="top", edge=0.013, depth=0.004, mat=M["purple"])])
    lef(sk)
    lef(mp.rod("skirt_f_hinge", A @ Vector((-0.040, 0.012, 0.006)), A @ Vector((0.054, 0.012, 0.006)), 0.0100, M["frame"], n=14))
    B = At((0.196, 0.004, 1.092), (-0.20, 0, 1), (1, 0, 0.12))
    sb = plate("skirt_s", [(-0.078, -0.120), (0.0, -0.205), (0.078, -0.120), (0.082, 0.020), (-0.082, 0.020)], 0.030, M["purple"], B, bevel=0.005, seams=[((0, 0, -0.030), (0, 0, 1))])
    lef(sb)
    r = B.to_3x3()
    lef(mp.lit("skirt_light", sb, [B @ Vector((-0.052, -0.3, -0.098)), B @ Vector((0.0, -0.3, -0.160)), B @ Vector((0.052, -0.3, -0.098))], r @ Vector((0, 1, 0)), 0.0060, M["glow"], steps=3))
    lef(mp.bolts("skirt_bolt", sb, mp.rows(B, (-0.060, 0.060), (0.0,)), r @ Vector((0, 1, 0)), 0.0055, M["chrome"]))
    D = At((0.070, 0.116, 1.124), (0.05, -0.20, 1), (0.14, 1, 0))
    lef(plate("skirt_b", [(-0.060, 0.0), (-0.056, -0.120), (0.004, -0.180), (0.058, -0.120), (0.060, 0.0)], 0.020, M["navy"], D, bevel=0.005, panels=[dict(at="top", edge=0.013, depth=0.004, mat=M["night"])]))
    return parts + L + mp.mirror(L)


# ---- back ------------------------------------------------------------------------------------------------------------------------------------------
ROOT, BEND = Vector((0.100, 0.205, 1.672)), Vector((0.345, 0.262, 1.812))       # a wing: where it is hung, and its bend


def feather(name, A, long, w, mat, M, edge=True, deep=None):
    """One blade of a wing, from the origin of A along its z; its -y is the side that shows."""
    q = lambda a, b, t: [(a * w, -t), (b * w, -t), (b * w, 0.6 * t), (a * w, 0.6 * t)]                      # noqa: E731
    out = [hull(name, [(0.0, q(-0.30, 0.30, 0.006)), (0.22 * long, q(-0.50, 0.50, 0.007)), (0.76 * long, q(-0.50, 0.44, 0.006)), (0.93 * long, q(-0.40, 0.14, 0.004)), (long, q(-0.30, -0.20, 0.0015))], M[mat], A, bevel=0.0022, seg=1,
                panels=[dict(at=[(1, 0)], edge=0.20 * w, depth=0.003, mat=M[deep])] if deep else [], seams=[((0, 0, 0.82 * long), (0.75, 0, 1))])]
    if edge:                                                 # the lit cutting edge
        s = lambda x, t: [(x * w - 0.0010, -t), (x * w + 0.0032, -0.3 * t), (x * w + 0.0032, 0.3 * t), (x * w - 0.0010, 0.6 * t)]        # noqa: E731
        out.append(hull(name + "_edge", [(0.24 * long, s(0.50, 0.0045)), (0.76 * long, s(0.44, 0.0040)), (0.93 * long, s(0.14, 0.0028)), (0.995 * long, s(-0.20, 0.0010))], M["glow"], A, bevel=0))
    return out


def wing(M):
    """The left one, folded: a strut up and out from the pack to the bend, seven long blades hanging from it, a row of short ones over their roots."""
    L = []
    add = lambda o: L.extend((q, "wing.L") for q in (o if isinstance(o, list) else [o]))                     # noqa: E731
    d = BEND - ROOT
    long = d.length
    face = Vector((0.30, 0.94, 0.14)).normalized()
    A = At(ROOT, d, face)
    add(mp.hinge("wing_root", ROOT, face, 0.040, 0.036, M, n=24))
    st = hull("wing_strut", [(0.010, cut(0.022, -0.018, 0.016, 0.007)), (0.09, cut(0.034, -0.026, 0.022, 0.010)), (long - 0.03, cut(0.029, -0.022, 0.020, 0.009)), (long + 0.018, cut(0.018, -0.015, 0.013, 0.006))], M["purple"], A, bevel=0.004, seams=[((0, 0, 0.13), (0.4, 0, 1))])
    add(st)
    r = A.to_3x3()
    add(mp.lit("wing_light", st, [A @ Vector((0.004, -0.3, 0.050)), A @ Vector((0.004, -0.3, long - 0.050))], r @ Vector((0, 1, 0)), 0.0065, M["glow"]))
    add(mp.hinge("wing_bend", BEND, face, 0.036, 0.034, M, n=24))
    for k in range(7):
        t = k / 6
        o = BEND.lerp(ROOT, 0.84 * t) + face * (0.002 + 0.0085 * k) - Vector((0, 0, 0.006))
        lean = math.radians(15 - 25 * t)                     # the outer ones lean out, the inner ones toward the spine
        way = Vector((math.sin(lean), 0.17 - 0.07 * t, -math.cos(lean))).normalized()
        add(feather(f"primary{k}", At(o, way, face), (0.80, 0.93, 0.98, 0.95, 0.86, 0.74, 0.60)[k], 0.088 - 0.004 * k, "navy" if k % 2 else "night", M, edge=k < 5))
    for k in range(6):
        t = k / 5
        o = BEND.lerp(ROOT, 0.80 * t) + face * (0.014 + 0.0085 * k) + Vector((0.004, 0, 0.004))
        lean = math.radians(17 - 27 * t)
        way = Vector((math.sin(lean), 0.17 - 0.07 * t, -math.cos(lean))).normalized()
        add(feather(f"covert{k}", At(o + face * 0.010, way, face), 0.315 - 0.022 * k, 0.074, "purple" if k % 2 == 0 else "lilac", M, edge=False))
    # a shield over the bend
    add(hull("wing_cap", [(-0.052, sym([(0.0, -0.030), (0.014, -0.024), (0.020, 0.0), (0.0, 0.004)])), (0.0, sym([(0.0, -0.040), (0.030, -0.030), (0.042, 0.0), (0.0, 0.004)])), (0.040, sym([(0.0, -0.028), (0.020, -0.020), (0.028, 0.0), (0.0, 0.004)]))], M["purple"], At(BEND + face * 0.030, (0.30, -0.10, 1), face), bevel=0.004))
    return L


def pack(M):
    parts, L = [], []
    add = lambda o: parts.extend((q, "chest") for q in (o if isinstance(o, list) else [o]))                  # noqa: E731
    lef = lambda o: L.extend((q, "chest") for q in (o if isinstance(o, list) else [o]))                      # noqa: E731
    F = At((0, 0.165, 1.590))
    b = hull("pack", [(-0.145, cut(0.050, -0.05, 0.030, 0.014)), (-0.070, cut(0.084, -0.06, 0.066, 0.024)), (0.090, cut(0.096, -0.06, 0.074, 0.026)), (0.130, cut(0.070, -0.06, 0.044, 0.018))], M["frame"], F, bevel=0.006, panels=[dict(at=[(1, 4)], edge=0.016, depth=0.005, mat=M["badge"])], seams=[((0, 0, 0.0), (0, 0, 1), lambda c, n: n.y < 0.5)])
    mp.mark(b, M["badge"], (0, 0.24, 1.602), (-1, 0, 0), (0, 0, 1), (0.118, 0.118), slot=b.data.materials.find("badge"))
    add(b)
    lef(mp.nozzle("lift", (0.046, 0.190, 1.462), (0.10, 0.40, -1), 0.030, 0.066, M, n=24, ribs=10))
    lef(mp.cable("pack_hose", [(0.066, 0.200, 1.700), (0.090, 0.235, 1.735), (0.128, 0.205, 1.735), (0.140, 0.140, 1.700)], 0.0105, M["rubber"], n=16, sides=8, ribs=11))
    return parts + L + mp.mirror(L)


def tails(M):
    """Three strips of cloth from under the pack: barred like feathers, torn at the ends."""
    parts = []
    n, m = ip.fewer(18, 8), ip.fewer(30, 10)
    for s, (x0, z1, w, name) in enumerate(((0.0, 0.50, 0.150, "clothTailM"), (0.118, 0.64, 0.128, "clothTailL"), (-0.118, 0.60, 0.128, "clothTailR"))):
        z0, rows = 1.452, []
        jag = lambda u, s=s: 0.055 * abs(2 * u - 1) ** 1.3 + 0.020 * abs(((u * 4.3 + 0.37 * s) % 1.0) * 2 - 1) + 0.010 * abs(((u * 9.1 + 0.2 * s) % 1.0) * 2 - 1)      # noqa: E731
        for j in range(m + 1):
            k, row = j / m, []
            for i in range(n + 1):
                u = i / n
                z = z0 + (z1 + jag(u) - z0) * k
                wide = w * (0.62 + 0.62 * k ** 0.7)
                x = x0 * (1 + 0.55 * k) + (u - 0.5) * wide
                y = 0.176 + 0.115 * k ** 0.9 - 0.018 * (0 if s == 0 else 1) - 0.55 * x * x + 0.013 * k * math.sin(u * math.pi * 3 + 1.3 * s)
                row.append((x, y, z))
            rows.append(row)
        o = ip.grid_mesh(name, rows, M["cloth"])
        if sum(f.normal.y for f in o.data.polygons) < 0:
            o.data.flip_normals()
        ip.paint_at(o, np.array([[(0.02 + 0.96 * i / n, 0.99 - 0.98 * j / m) for i in range(n + 1)] for j in range(m + 1)]).reshape(-1, 2), ip.widths(rows))
        ap.lined(o, 0.0045, M["cloth_in"], M["hem"])
        bc.spring(name, [rows[int(round(q * m))][n // 2] for q in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)], "chest")
        parts.append((o, "spring:" + name))
    parts.append((mp.rod("tail_bar", (-0.150, 0.166, 1.452), (0.150, 0.166, 1.452), 0.0105, M["chrome"], n=14), "chest"))
    return parts


# ---- arms ----------------------------------------------------------------------------------------------------------------------------------------------
def arm(J, M):
    L = []
    add = lambda o, b: L.extend((q, b) for q in (o if isinstance(o, list) else [o]))                         # noqa: E731
    sh, el, wr = (Vector(J[f"{k}.L"]) for k in ("shoulder", "elbow", "wrist"))
    u, f = "upper_arm.L", "forearm.L"
    add(mp.hinge("shoulder", sh + Vector((-0.030, 0, 0)), (1, 0, 0), 0.062, 0.056, M), "shoulder.L")
    A = At(sh, el - sh, (0.10, -1, 0))                       # z down the arm
    d = (el - sh).length
    add(hull("upper", [(-0.024, cut(0.042, -0.045, 0.045, 0.016)), (0.080, cut(0.046, -0.050, 0.050, 0.017)), (0.76 * d, cut(0.040, -0.044, 0.044, 0.015))], M["frame"], A, bevel=0.005), u)
    add(hull("upper_shell", [(0.090, cut(0.050, -0.055, 0.055, 0.020)), (0.135, cut(0.058, -0.064, 0.064, 0.022)), (0.220, cut(0.053, -0.058, 0.058, 0.020)), (0.246, cut(0.045, -0.049, 0.049, 0.016))], M["navy"], A, bevel=0.005,
             panels=[dict(at=[(1, 2)], edge=0.014, depth=0.004, mat=M["purple"])], seams=[((0, 0, 0.200), (0, 0.3, 1))]), u)
    x = A.to_3x3() @ Vector((1, 0, 0))
    add(mp.hinge("elbow", el, x, 0.045, 0.049, M, n=24), f)
    add(hull("elbow_spur", [(-0.040, cut(0.020, -0.010, 0.022, 0.008)), (0.004, cut(0.026, -0.010, 0.030, 0.009)), (0.092, cut(0.004, -0.002, 0.004, 0.002))], M["purple"], At(el, el - wr, (0, -1, 0)) @ Mv(0, 0.040, -0.006) @ Turn(x=-14), bevel=0.0035), f)
    B = At(el, wr - el, (0.15, -1, 0))
    e = (wr - el).length
    add(hull("fore", [(0.024, cut(0.035, -0.037, 0.037, 0.013)), (e - 0.008, cut(0.034, -0.036, 0.036, 0.012))], M["frame"], B, bevel=0.004), f)
    g = hull("gauntlet", [(0.036, cut(0.046, -0.050, 0.052, 0.018)), (0.084, cut(0.063, -0.068, 0.068, (0.026, 0.024))), (0.190, cut(0.058, -0.062, 0.062, (0.024, 0.022))), (e - 0.028, cut(0.046, -0.049, 0.049, 0.017))], M["purple"], B, bevel=0.005,
             panels=[dict(at=[(1, 0)], edge=0.013, depth=0.004, mat=M["night"])], seams=[((0, 0, 0.206), (0, 0, 1)), ((0, 0, 0.064), (0, 0, 1))])
    add(g, f)
    r = B.to_3x3()
    add(mp.lit("gauntlet_light", g, [B @ Vector((0.3, -0.008, 0.092)), B @ Vector((0.3, -0.008, 0.180))], r @ Vector((-1, 0, 0)), 0.0060, M["glow"]), f)
    add(cp.turned("wrist", [(-0.026, 0.030), (-0.026, 0.037), (-0.018, 0.041), (-0.005, 0.041), (0.003, 0.036), (0.012, 0.031), (0.012, 0.016)], wr, M["chrome"], tuple(wr - el), n=24, sharp=28), f)
    # the shoulder: a cap like a folded wing, two feathers of plate beneath it
    S = At(sh + Vector((0.066, 0.0, 0.030)), (-0.36, 0, 1), (0, -1, 0))
    for k in (1, 0):
        C = S @ Mv(0.012 + 0.012 * k, 0, -0.078 - 0.048 * k) @ Turn(y=-10 - 8 * k)
        w = 0.108 - 0.014 * k
        add(hull(f"pauldron_feather{k}", [(-0.082, [(0.004, -0.30 * w), (0.020, -0.24 * w), (0.028, 0.0), (0.020, 0.24 * w), (0.004, 0.30 * w)]), (-0.030, [(-0.010, -0.92 * w), (0.024, -0.82 * w), (0.044, 0.0), (0.024, 0.82 * w), (-0.010, 0.92 * w)]), (0.056, [(-0.012, -w), (0.024, -0.92 * w), (0.042, 0.0), (0.024, 0.92 * w), (-0.012, w)])], M["lilac"] if k == 0 else M["night"],
                 C @ Mv(0.026, 0, 0), bevel=0.0045), u)
    return L


def pauldron(J, M, mirrored=False):
    S = At(Vector(J["shoulder.L"]) + Vector((0.066, 0.0, 0.030)), (-0.36, 0, 1), (0, -1, 0))
    o = hull("pauldron", [(-0.078, [(-0.044, -0.090), (0.036, -0.082), (0.080, -0.006), (0.036, 0.082), (-0.044, 0.090)]), (-0.030, [(-0.056, -0.128), (0.050, -0.116), (0.092, 0.0), (0.050, 0.116), (-0.056, 0.128)]), (0.044, [(-0.062, -0.114), (0.028, -0.098), (0.058, 0.0), (0.028, 0.098), (-0.062, 0.114)]), (0.074, [(-0.050, -0.066), (0.000, -0.056), (0.018, 0.0), (0.000, 0.056), (-0.050, 0.066)])],
             M["purple"], S, bevel=0.007, panels=[dict(at="bottom", edge=0.010, depth=0.030, mat=M["dark"])], seams=[((0, 0, -0.034), (0, 0, 1))])
    li = mp.lit("pauldron_light", o, [S @ Vector((0.4, y, -0.052 + 0.014 * (abs(y) < 0.01))) for y in (-0.090, 0.0, 0.090)], S.to_3x3() @ Vector((-1, 0, 0)), 0.0065, M["glow"], steps=4)
    return o, li, S


def shoulders(J, M):
    """Both caps; the picture on them must not be mirrored."""
    out = []
    for s in (1, -1):
        o, li, S = pauldron(J, M)
        P = [(q, "upper_arm.L") for q in [o] + li]
        if s < 0:
            P = mp.mirror(P)
            for (q, _), nm in zip(P, ("pauldron.R", "pauldron_light.R")):
                q.name = nm
        c = S @ Vector((0.070, -0.052, 0.006))
        n = S.to_3x3() @ Vector((0.90, -0.42, 0.42))
        c.x, n.x = c.x * s, n.x * s
        right = Vector((0, 0, 1)).cross(n).normalized()
        mp.mark(P[0][0], M["num"], c, right, Vector((0, 0, 1)) - n * n.z / n.length_squared, (0.100, 0.100))
        out += P
    return out


def wrist_blade(J, M):
    """On the left forearm, folded back along it; it swings out over the fist."""
    el, wr = Vector(J["elbow.L"]), Vector(J["wrist.L"])
    B = At(el, wr - el, (1, 0.12, 0.35))                     # its -y looks out from the arm
    out = [hull("blade_sheath", [(0.050, cut(0.018, -0.090, -0.050, 0.007)), (0.085, cut(0.022, -0.096, -0.050, 0.008)), (0.240, cut(0.020, -0.092, -0.050, 0.008)), (0.262, cut(0.012, -0.080, -0.050, 0.005))], M["night"], B, bevel=0.0035, seams=[((0, 0, 0.15), (0, 0, 1))]),
           hull("blade", [(-0.215, [(-0.014, -0.082), (-0.012, -0.0835), (-0.010, -0.082), (-0.012, -0.0805)]), (-0.110, [(-0.015, -0.082), (0.0, -0.0855), (0.014, -0.082), (0.0, -0.0785)]), (0.060, [(-0.015, -0.082), (0.0, -0.0860), (0.017, -0.082), (0.0, -0.0780)])], M["chrome"], B, bevel=0.0),
           hull("blade_edge", [(-0.205, [(-0.0125, -0.0832), (-0.0095, -0.082), (-0.0125, -0.0808)]), (-0.110, [(0.0120, -0.0832), (0.0165, -0.082), (0.0120, -0.0808)]), (0.050, [(0.0150, -0.0832), (0.0195, -0.082), (0.0150, -0.0808)])], M["glow"], B, bevel=0.0)]
    out += mp.hinge("blade_pin", B @ Vector((0, -0.084, 0.232)), B.to_3x3() @ Vector((0, -1, 0)), 0.018, 0.016, M, n=18)
    return [(o, "forearm.L") for o in out]


# ---- legs ------------------------------------------------------------------------------------------------------------------------------------------------
def leg(J, M):
    L = []
    add = lambda o, b: L.extend((q, b) for q in (o if isinstance(o, list) else [o]))                         # noqa: E731
    hp, kn, an = (Vector(J[f"{k}.L"]) for k in ("hip", "knee", "ankle"))
    t, s, ft = "thigh.L", "shin.L", "foot.L"
    add(mp.hinge("hip", hp + Vector((0.004, 0, 0)), (1, 0, 0), 0.068, 0.062, M), t)
    A = At(kn, hp - kn, (0.05, -1, 0))                       # z up the thigh
    d = (hp - kn).length
    add(hull("thigh_core", [(0.026, cut(0.040, -0.044, 0.044, 0.015)), (d - 0.020, cut(0.052, -0.056, 0.056, 0.020))], M["frame"], A, bevel=0.005), t)
    th = hull("thigh", [(0.080, sym([(0.0, -0.070), (0.036, -0.062), (0.054, -0.024), (0.054, 0.038), (0.032, 0.064), (0.0, 0.066)]), -0.10), (0.140, sym([(0.0, -0.092), (0.044, -0.080), (0.069, -0.030), (0.069, 0.048), (0.040, 0.080), (0.0, 0.083)])), (0.300, sym([(0.0, -0.104), (0.052, -0.090), (0.082, -0.032), (0.082, 0.054), (0.046, 0.090), (0.0, 0.093)])), (0.372, sym([(0.0, -0.074), (0.036, -0.064), (0.058, -0.024), (0.060, 0.046), (0.034, 0.070), (0.0, 0.072)]), 0.0, 0.25)],
              M["navy"], A, bevel=0.006, panels=[dict(at=[(1, 2)], edge=0.018, depth=0.005, mat=M["tag"]), dict(at=[(1, 0), (1, 9)], edge=0.015, depth=0.004, mat=M["purple"])], seams=[((0, 0, 0.176), (0, 0.22, 1))])
    add(th, t)
    add(mp.hinge("knee", kn, (1, 0, 0), 0.054, 0.062, M), s)
    add(mp.hinge("knee_up", kn + Vector((0, 0.014, 0.060)), (1, 0, 0), 0.040, 0.052, M, n=22), t)
    K = At(kn + Vector((0, -0.050, 0.0)), (0, -0.16, 1), (0.03, -1, 0))
    add(hull("knee_guard", [(-0.112, sym([(0.0, -0.030), (0.012, -0.022), (0.016, 0.012), (0.0, 0.020)])), (-0.030, sym([(0.0, -0.062), (0.040, -0.040), (0.056, 0.018), (0.0, 0.030)])), (0.050, sym([(0.0, -0.058), (0.038, -0.036), (0.052, 0.016), (0.0, 0.030)])), (0.122, sym([(0.0, -0.042), (0.004, -0.036), (0.006, 0.004), (0.0, 0.010)]))],
             M["purple"], K, bevel=0.005, seams=[((0, 0, 0.040), (0, -0.2, 1))]), s)
    B = At(an, kn - an, (0.05, -1, 0))                       # z up the shin
    e = (kn - an).length
    add(hull("shin_core", [(0.030, cut(0.036, -0.040, 0.042, 0.014)), (e - 0.034, cut(0.042, -0.044, 0.046, 0.015))], M["frame"], B, bevel=0.004), s)
    sh = hull("shin", [(0.044, sym([(0.0, -0.088), (0.040, -0.066), (0.062, -0.014), (0.062, 0.044), (0.036, 0.080), (0.0, 0.084)]), 0.16), (0.110, sym([(0.0, -0.108), (0.050, -0.080), (0.080, -0.020), (0.080, 0.056), (0.046, 0.098), (0.0, 0.102)])), (0.270, sym([(0.0, -0.104), (0.050, -0.078), (0.082, -0.018), (0.082, 0.058), (0.046, 0.104), (0.0, 0.108)])), (0.372, sym([(0.0, -0.066), (0.034, -0.052), (0.056, -0.012), (0.056, 0.046), (0.032, 0.070), (0.0, 0.072)]), -0.20)],
              M["purple"], B, bevel=0.006, panels=[dict(at=[(1, 1)], edge=0.013, depth=0.004, mat=M["night"]), dict(at=[(1, 8)], edge=0.013, depth=0.004, mat=M["night"]), dict(at="bottom", edge=0.010, depth=0.026, mat=M["dark"])], seams=[((0, 0, 0.092), (0, 0.14, 1))])
    add(sh, s)
    r = B.to_3x3()
    add(mp.lit("shin_light", sh, [B @ Vector((0.4, 0.018, 0.128)), B @ Vector((0.4, 0.018, 0.262))], r @ Vector((-1, 0, 0)), 0.0070, M["glow"]), s)
    add(hull("shin_keel", [(0.060, sym([(0.0, -0.030), (0.008, -0.022), (0.012, 0.014), (0.0, 0.020)]), 0.3), (0.135, sym([(0.0, -0.034), (0.016, -0.022), (0.022, 0.014), (0.0, 0.020)])), (0.300, sym([(0.0, -0.030), (0.013, -0.020), (0.018, 0.014), (0.0, 0.020)])), (0.352, sym([(0.0, -0.012), (0.004, -0.006), (0.006, 0.014), (0.0, 0.020)]))],
             M["navy"], B @ Mv(0, -0.098, 0), bevel=0.0035, seams=[((0, 0, 0.215), (0, 0, 1))]), s)
    # the spur of the calf: it gives the leg the backward bend of a bird's
    add(hull("spur", [(-0.050, cut(0.022, -0.020, 0.040, 0.009)), (0.040, cut(0.030, -0.030, 0.052, 0.011)), (0.170, cut(0.018, -0.022, 0.026, 0.007)), (0.265, cut(0.004, -0.004, 0.004, 0.002))], M["navy"], B @ Mv(0, 0.112, 0.180) @ Turn(x=-22), bevel=0.004, panels=[dict(at=[(1, 4)], edge=0.009, depth=0.003, mat=M["lilac"])], seams=[((0, 0, 0.064), (0, -0.3, 1))]), s)
    add(mp.piston("calf_ram", B @ Vector((0.0, 0.078, 0.090)), an + Vector((0.0, 0.072, -0.060)), 0.0110, M), s)
    # the foot: an instep, three talons before and one behind
    add(mp.hinge("ankle", an, (1, 0, 0), 0.043, 0.050, M, n=24), ft)
    x0 = an.x + 0.004
    G = At((x0, 0, 0))
    add(hull("instep", [(0.024, cut(0.050, -0.110, 0.090, 0.018)), (0.066, cut(0.054, -0.112, 0.098, 0.020)), (0.128, cut(0.036, -0.022, 0.082, 0.014), 0.10)], M["navy"], G, bevel=0.005, panels=[dict(at=[(1, 0)], edge=0.012, depth=0.004, mat=M["purple"])], seams=[((0, 0.020, 0), (0, 1, 0.3), lambda c, n: c.z > 0.030)]), ft)
    for k, (ox, ang, lg) in enumerate(((-0.040, 15, 0.92), (0.002, 0, 1.08), (0.042, -17, 0.94))):
        T = G @ Mv(ox, -0.092, 0.046) @ Turn(z=-ang)
        add(talon(f"talon{k}", T, lg, M), ft)
    add(talon("talon_b", G @ Mv(0.0, 0.082, 0.046) @ Turn(z=180), 0.70, M), ft)
    Q = At(an + Vector((0.0, -0.046, 0.026)), (0, 0.45, 1), (0, -1, 0.45))
    add(hull("ankle_guard", [(-0.058, sym([(0.0, -0.022), (0.020, -0.012), (0.030, 0.020), (0.0, 0.026)])), (0.012, sym([(0.0, -0.034), (0.036, -0.016), (0.050, 0.022), (0.0, 0.026)])), (0.056, sym([(0.0, -0.018), (0.016, -0.006), (0.024, 0.018), (0.0, 0.022)]))], M["lilac"], Q, bevel=0.004), ft)
    return L


def talon(name, T, k, M):
    """A toe that reaches along -y of T: two joints and a hooked claw that stands on its point."""
    p = [T @ Vector(q) for q in ((0, 0.012, 0.0), (0, -0.070 * k, 0.014), (0, -0.140 * k, -0.004))]
    up = T.to_3x3() @ Vector((0, 0, 1))
    out = []
    for i, (a, b) in enumerate(zip(p, p[1:])):
        L = (b - a).length
        w = 0.0215 - 0.0030 * i
        out.append(hull(f"{name}_{i}", [(0.004, cut(w * 0.90, -0.018, 0.020, 0.007)), (0.60 * L, cut(w, -0.021 + 0.003 * i, 0.019, 0.007)), (L + 0.004, cut(w * 0.80, -0.014, 0.014, 0.005))], M["night"] if i else M["purple"], At(a, b - a, up), bevel=0.003, seg=1))
        x = T.to_3x3() @ Vector((1, 0, 0))
        out.append(mp.rod(f"{name}_pin{i}", b - x * 0.021, b + x * 0.021, 0.0125, M["frame"], n=12))
    secs = [(-0.140 * k, 0.000, 0.0125, 0.0150), (-0.178 * k, -0.004, 0.0105, 0.0120), (-0.206 * k, -0.022, 0.0070, 0.0080), (-0.220 * k, -0.0455, 0.0006, 0.0008)]
    A = T @ At((0, 0, 0), (0, -1, 0), (0, 0, 1))             # its z runs forward, its -y up
    out.append(hull(f"{name}_claw", [(-y, [(-w, -z + 0.4 * h), (-0.4 * w, -z - h), (0.4 * w, -z - h), (w, -z + 0.4 * h), (0.0, -z + h)]) for y, z, w, h in secs], M["gold"], A, bevel=0.0012, seg=1, sharp=40))
    return out


# ---- rifle ---------------------------------------------------------------------------------------------------------------------------------------------
UP = Vector((-0.10, -0.92, -0.42)).normalized()              # the way the right thumb points: up the grip
UP_L = Vector((0.10, -0.92, -0.42)).normalized()
GRIP, GRIP_L = Vector((-0.566, -0.096, 1.080)), Vector((0.566, -0.096, 1.080))
WRIST_R, WRIST_L = Vector((-0.53, 0.0, 1.15)), Vector((0.53, 0.0, 1.15))


def square(v, u):
    return (v - u * v.dot(u)).normalized()


BORE, BORE_L = square(Vector((-0.11, -0.03, -0.27)), UP), square(Vector((0.11, -0.03, -0.27)), UP_L)
GUN = At(GRIP, BORE, UP)                                     # the rifle as built: z along the barrel, -y on top
AXIS = GUN @ Mv(0, -0.078, 0)                                # ... about its bore
FORE = AXIS @ Vector((0, 0.088, 0.235))                      # the grip under the barrel for his left hand
FORE_UP = AXIS.to_3x3() @ Vector((0, -1, 0))


def rifle(M):
    """A long gun: a skeleton stock, a slim receiver, a fluted barrel with a brake, and a sight with two eyes, like his own."""
    parts = []
    add = lambda o: parts.extend((q, "rifle") for q in (o if isinstance(o, list) else [o]))                  # noqa: E731
    B, r = AXIS, AXIS.to_3x3()
    a, d = B.translation, r @ Vector((0, 0, 1))
    add(hull("grip", [(-0.022, cut(0.0155, -0.044, 0.080, 0.006)), (0.020, cut(0.0155, -0.044, 0.080, 0.006))], M["rubber"], GUN @ Turn(x=8), bevel=0.0035))
    rc = hull("receiver", [(-0.130, cut(0.024, -0.030, 0.024, 0.009)), (-0.100, cut(0.030, -0.040, 0.034, 0.011)), (0.150, cut(0.030, -0.040, 0.036, 0.011)), (0.196, cut(0.025, -0.032, 0.028, 0.009))], M["navy"], B, bevel=0.004, seams=[((0, 0, 0.050), (0, 0.35, 1)), ((0, 0, -0.070), (0, -0.35, 1))])
    add(rc)
    for s in (-1, 1):
        q = plate(f"side{s}", [(-0.100, -0.016), (0.120, -0.016), (0.136, 0.002), (0.120, 0.020), (-0.084, 0.020), (-0.100, 0.004)], 0.006, M["gun"], B @ Mv(0.0335 * s, -0.004, 0.0) @ side(s), bevel=0.0015, seg=1)
        mp.mark(q, M["gun"], B @ Vector((0.034 * s, -0.006, 0.014)), r @ Vector((0, 0, s)), r @ Vector((0, -1, 0)), (0.190, 0.0475))
        add(q)
    # stock: a spine, a strut below, the butt, a rest for the cheek
    add(hull("stock_spine", [(-0.345, cut(0.012, -0.026, 0.006, 0.004)), (-0.120, cut(0.014, -0.030, 0.010, 0.005))], M["frame"], B, bevel=0.003))
    add(hull("stock_strut", [(0.0, cut(0.010, -0.010, 0.010, 0.004)), (0.215, cut(0.010, -0.013, 0.013, 0.004))], M["frame"], B @ At((0, 0.074, -0.335), (0, -0.030, 0.215), (0, -1, 0)), bevel=0.003))
    add(hull("butt", [(-0.372, cut(0.016, -0.034, 0.096, 0.007)), (-0.350, cut(0.021, -0.040, 0.102, 0.009)), (-0.310, cut(0.018, -0.034, 0.088, 0.008))], M["purple"], B, bevel=0.0035, panels=[dict(at="bottom", edge=0.004, depth=-0.012, mat=M["rubber"])]))
    add(hull("cheek", [(-0.290, cut(0.016, -0.050, -0.020, 0.008)), (-0.270, cut(0.019, -0.056, -0.020, 0.009)), (-0.165, cut(0.019, -0.056, -0.020, 0.009)), (-0.145, cut(0.016, -0.048, -0.020, 0.007))], M["purple"], B, bevel=0.003))
    # shroud, open at the sides over a row of lit coils
    add(hull("shroud", [(0.180, cut(0.029, -0.036, 0.032, 0.012)), (0.210, cut(0.034, -0.041, 0.037, 0.013)), (0.480, cut(0.027, -0.031, 0.028, 0.011)), (0.520, cut(0.021, -0.024, 0.022, 0.008))], M["night"], B, bevel=0.004,
             panels=[dict(at=[(1, 2)], edge=0.010, depth=0.008, mat=M["dark"]), dict(at=[(1, 6)], edge=0.010, depth=0.008, mat=M["dark"])], seams=[((0, 0, 0.226), (0, 0, 1))]))
    for s in (-1, 1):
        for k in range(7):
            add(hull(f"coil{s}{k}", [(-0.0035, cut(0.004, -0.017, 0.013, 0.002)), (0.0035, cut(0.004, -0.017, 0.013, 0.002))], M["glow"] if k % 3 == 1 else M["frame"], B @ Mv((0.0262 - 0.0007 * k) * s, -0.002, 0.250 + 0.031 * k), bevel=0))
    flute = lambda q, i: -0.0022 * (math.cos(6 * q) > 0.1) if i in (3, 4) else 0.0                         # noqa: E731
    add(cp.turned("barrel", [(0.50, 0.0145), (0.515, 0.0175), (0.545, 0.0175), (0.560, 0.0145), (0.860, 0.0130), (0.875, 0.0130)], a, M["chrome"], tuple(d), n=36 if bc.DETAIL > 0.6 else 14, wave=flute if bc.DETAIL > 0.6 else None, sharp=26))
    add(cp.turned("brake", [(0.868, 0.0150), (0.874, 0.0205), (0.892, 0.0205), (0.895, 0.0165), (0.904, 0.0165), (0.907, 0.0205), (0.924, 0.0205), (0.927, 0.0165), (0.936, 0.0165), (0.939, 0.0205), (0.966, 0.0195), (0.972, 0.0170), (0.972, 0.0105), (0.950, 0.0100)], a, M["frame"], tuple(d), n=24, sharp=26))
    add(mp.face_to(cp.turned("muzzle", [(0.952, 0.0098), (0.956, 0.0060), (0.957, 0.0005)], a, M["glow"], tuple(d), n=14), a + d * 2))
    # sight: one tube, two eyes one over the other
    add(hull("rail", [(-0.090, cut(0.009, -0.008, 0.010, 0.002)), (0.300, cut(0.009, -0.008, 0.010, 0.002))], M["frame"], B @ Mv(0, -0.046, 0), bevel=0.0015, seg=1))
    C = B @ Mv(0, -0.080, 0.020)
    add(hull("scope", [(-0.110, cut(0.015, -0.016, 0.016, 0.007)), (-0.085, cut(0.020, -0.021, 0.021, 0.008)), (0.080, cut(0.020, -0.021, 0.021, 0.008)), (0.120, cut(0.026, -0.044, 0.024, 0.010)), (0.170, cut(0.026, -0.044, 0.024, 0.010))], M["purple"], C, bevel=0.0035, seams=[((0, 0, 0.0), (0, 0, 1)), ((0, 0, 0.128), (0, 0, 1))]))
    add(mp.lens("scope_eye", C @ Vector((0, -0.001, 0.170)), d, 0.0165, M, n=22))
    add(mp.lens("scope_eye_b", C @ Vector((0, -0.031, 0.170)), d, 0.0085, M, n=16))
    add(cp.turned("scope_cup", [(0.0, 0.0125), (0.0, 0.0155), (0.026, 0.0175), (0.026, 0.0140), (0.010, 0.0110)], C @ Vector((0, 0, -0.108)), M["rubber"], tuple(-d), n=20, sharp=30))
    for z in (-0.050, 0.055):
        add(hull(f"mount{z}", [(z - 0.012, cut(0.011, 0.012, 0.036, 0.003)), (z + 0.012, cut(0.011, 0.012, 0.036, 0.003))], M["frame"], C, bevel=0.002, seg=1))
    add(cp.turned("dial", [(0.0, 0.013), (0.012, 0.013), (0.014, 0.011), (0.014, 0.001)], C @ Vector((0, -0.020, -0.010)), M["frame"], tuple(r @ Vector((0, -1, 0))), n=18, sharp=30))
    add(hull("magazine", [(-0.030, cut(0.0170, -0.010, 0.094, 0.005, 0.010), 0.14), (0.030, cut(0.0170, -0.010, 0.094, 0.005, 0.010), 0.14)], M["purple"], B @ Mv(0, 0.030, 0.108), bevel=0.004, seams=[((0, 0.062, 0), (0, 1, 0))]))
    add(hull("guard", [(0.028, cut(0.005, 0.024, 0.070, 0.003)), (0.035, cut(0.005, 0.024, 0.070, 0.003))], M["frame"], B @ Mv(0, 0.010, 0.026), bevel=0.0015, seg=1))
    # the forward grip, and the bipod folded up behind it
    add(hull("fore_grip", [(-0.052, cut(0.0135, -0.016, 0.016, 0.006)), (0.052, cut(0.0145, -0.018, 0.018, 0.006))], M["rubber"], At(FORE, FORE_UP, d), bevel=0.0035))
    for s in (-1, 1):
        q = B @ Vector((0.016 * s, 0.034, 0.500))
        w = B @ Vector((0.022 * s, 0.040, 0.300))
        add(mp.rod(f"bipod{s}", q, w, 0.0060, M["frame"], n=10))
        add(mp.rod(f"bipod_foot{s}", w, w - d * 0.020, 0.0085, M["rubber"], n=10))
    bc.EXTRA_BONES["rifle"] = (GRIP, GRIP + BORE * 0.2, "hand.R")
    return parts


def side(s):
    from build_ironhawk import side as it
    return it(s)


def hands(J, M):
    N = {**M, "shell": M["purple"]}
    L = [(o, "hand.L") for o in mp.fist("handL", J["wrist.L"], GRIP_L, UP_L, 1, N, r=0.0175, size=0.90, shell="shell")]
    return L + [(o, "hand.R") for o in mp.fist("handR", J["wrist.R"], GRIP, UP, -1, N, r=0.0175, size=0.90, shell="shell")]


# ---- clips -----------------------------------------------------------------------------------------------------------------------------------------------------
READY = (Vector((-0.205, -0.220, 1.300)), Vector((0.60, -0.62, 0.42)))       # across the chest, muzzle high to his left
AIM = (Vector((-0.150, -0.330, 1.505)), Vector((0.0, -1.0, 0.0)))            # (in the world, once he has crouched)
FREE = (Vector((0.440, -0.180, 1.250)), Vector((0.10, -0.75, 0.55)))         # his left hand when it lets go


def gun(arm, f, point, way, up=(0, 0, 1), frame="chest", pole=(-1, 0.30, -0.70), free=0.0, pole_l=(1, 0.15, -0.9), at=FREE):
    """Both hands on the rifle, its grip at `point`. free: 1 = the left one is off it, at `at` (as seen from the chest)."""
    import bpy
    mp.level(arm, "R", (WRIST_R, GRIP, UP, BORE), f, point, way, up, pole, frame)
    bpy.context.scene.frame_set(f)
    pb, chest = arm.pose.bones["rifle"], arm.pose.bones["chest"]
    T, C = pb.matrix @ pb.bone.matrix_local.inverted(), chest.matrix @ chest.bone.matrix_local.inverted()
    q, ax = T @ FORE, T.to_3x3() @ FORE_UP
    if free:
        q, ax = q.lerp(C @ Vector(at[0]), free), ax.lerp(C.to_3x3() @ Vector(at[1]), free).normalized()
    s = arm.pose.bones["upper_arm.L"].head
    mp.level(arm, "L", (WRIST_L, GRIP_L, UP_L, BORE_L), f, q, square(q - s, ax), ax, C.to_3x3() @ Vector(pole_l), None)


def idle_keys(arm):
    """Still as a perched owl - only his head moves: a turn far to one side, held; a tilt; the other side."""
    P = arm.pose.bones
    for f, k, yaw, tilt in ((1, 0.0, 0, 0), (12, 0.5, 0, 0), (17, 0.7, 40, 7), (32, 1.0, 42, 9), (37, 0.9, 8, -12), (48, 0.6, 6, -14), (53, 0.4, -36, -5), (66, 0.1, -37, -6), (72, 0.0, 0, 0)):
        mp.stand(arm, rig(), f, drop=0.030 + 0.006 * k, apart=3)
        key_rot(P["spine"], f, x=3)
        key_rot(P["chest"], f, x=2 - 1.4 * k)
        key_rot(P["head"], f, x=-3, y=yaw, z=tilt)
        mp.wings(arm, f, 1.5 * k)
        gun(arm, f, READY[0] + Vector((0, 0, 0.005 * k)), READY[1])


def walk_keys(arm):
    bc.walk_keys(arm)
    for s in "LR":
        ip.still(arm, s)
    P = arm.pose.bones
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, x=-3, y=-2 * s)
        mp.wings(arm, f, 2 + 2.0 * c)
        gun(arm, f, READY[0] + Vector((0.008 * s, 0, 0.010 * c)), READY[1] + Vector((0, 0, 0.03 * s)))


def run_keys(arm):
    """Low and quiet, the wings opening a little with each stride."""
    bc.run_keys(arm)
    for s in "LR":
        ip.still(arm, s)
    P = arm.pose.bones
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, x=-14, y=-3 * s)
        mp.wings(arm, f, 13 + 5 * c, sweep=4)
        gun(arm, f, READY[0] + Vector((0.016 * s, -0.010, 0.016 * c)), READY[1] + Vector((0.04 * s, 0, -0.10 + 0.05 * s)))


def jump_keys(arm):
    """The wings throw themselves open as he leaves the ground and hold him on the way down."""
    bc.jump_keys(arm)
    for s in "LR":
        ip.still(arm, s)
    for f, w, d in ((1, 0, 0.0), (6, -4, -0.04), (9, 6, -0.03), (13, 46, 0.06), (18, 62, 0.08), (24, 52, 0.08), (28, 30, 0.05), (32, 8, -0.04), (40, 0, 0.0)):
        mp.wings(arm, f, w, sweep=0.10 * w)
        gun(arm, f, READY[0] + Vector((0, 0, d)), READY[1])


def wave_keys(arm):
    """The gun thrown up over his shoulder line and a round lobbed high from it."""
    P = arm.pose.bones
    for f, k, r in ((1, 0, 0), (7, 0.8, 0), (10, 1, 0), (12, 1, 1), (17, 1, 0.3), (24, 0.9, 0), (40, 0, 0)):
        mp.stand(arm, rig(), f, drop=0.030 + 0.050 * k + 0.015 * r, fwd=0.02 * k, feet={"L": (-0.07 * k, 0, 0), "R": (0.09 * k, 0, 0)}, apart=3)
        key_rot(P["spine"], f, x=3 - 5 * k - 3 * r)
        key_rot(P["chest"], f, x=2 - 6 * k - 5 * r, y=-10 * k)
        key_rot(P["head"], f, x=-3 - 6 * k, y=10 * k)
        mp.wings(arm, f, 26 * k + 10 * r, sweep=6 * k)
        gun(arm, f, READY[0].lerp(Vector((-0.190, -0.285, 1.440)), k) + Vector((0, 0.045, 0.015)) * r, READY[1].normalized().lerp(Vector((0.02, -0.80, 0.62 + 0.10 * r)), k))


def hit_keys(arm):
    bc.hit_keys(arm)
    for s in "LR":
        ip.still(arm, s)
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        mp.wings(arm, f, 30 * k, sweep=-8 * k)
        gun(arm, f, READY[0] + Vector((0.02, 0.0, 0.05)) * k, READY[1] + Vector((0, 0, 0.25)) * k)


@bc.hit(26)  # shot fired
def snipe_keys(arm):
    """Down on one leg, the gun to his cheek; the wings brace, he breathes out, fires, and the kick rides back through them."""
    P = arm.pose.bones
    #      frame, crouch, aim, kick
    for f, c, a, r in ((1, 0, 0, 0), (6, 0.55, 0.45, 0), (12, 1, 1, 0), (20, 1.03, 1, 0), (25, 1.03, 1, 0), (26, 1.0, 1, 0.4), (28, 0.97, 1, 1), (33, 1, 1, 0.35), (40, 1, 1, 0), (47, 0.5, 0.45, 0), (56, 0, 0, 0)):
        s = a * a * (3 - 2 * a)
        mp.stand(arm, rig(), f, drop=0.030 + 0.170 * c, fwd=0.03 * c - 0.012 * r, feet={"L": (-0.21 * c, 0, 0), "R": (0.20 * c, 0.030 * c, 26 * c)}, apart=3 + 3 * c)
        key_rot(P["hips"], f, y=-10 * s)
        key_rot(P["spine"], f, x=3 + 7 * s - 3 * r, y=-10 * s)
        key_rot(P["chest"], f, x=2 + 4 * s - 5 * r, y=-16 * s - 2 * r)
        key_rot(P["head"], f, x=-3 + 5 * s, y=33 * s + 2 * r, z=9 * s)
        mp.wings(arm, f, 34 * s + 12 * r, sweep=10 * s)
        if a == 0:
            gun(arm, f, READY[0], READY[1])
            continue
        import bpy
        bpy.context.scene.frame_set(f)
        low = ap.on(arm, "chest", f, READY[0])
        way = arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted() @ READY[1].normalized()
        gun(arm, f, low.lerp(AIM[0] + Vector((0, 0.055, 0.018)) * r, s), (way * (1 - s) + Vector((0, -1, 0.09 * r)) * s), frame=None, pole=(-1, 0.25, -0.55))


def _fire(arm, seq):
    """frame, drop (< 0: in the air), back, turn (- to his right), lean, rifle (grip and way of the barrel, in the world; None: across his chest), wings
    (lifted, swept back), kick, left and right foot (back, up, heel)"""
    P = arm.pose.bones
    for f, drop, back, tn, lean, point, way, (lift, sweep), r, fl, fr in seq:
        key_rot(P["hips"], f, y=0.35 * tn)
        mp.stand(arm, rig(), f, drop=drop, fwd=back, feet={"L": fl, "R": fr}, apart=4)
        key_rot(P["hips"], f, y=0.35 * tn)
        key_rot(P["spine"], f, x=3 + 0.5 * lean - 3 * r, y=0.30 * tn)
        key_rot(P["chest"], f, x=2 + 0.5 * lean - 6 * r, y=0.35 * tn - 3 * r)
        key_rot(P["head"], f, x=-3 - 0.6 * lean + 3 * r, y=-tn + 3 * r, z=-0.25 * tn)
        mp.wings(arm, f, lift + 14 * r, sweep=sweep)
        if point is None:
            gun(arm, f, READY[0], READY[1])
        else:
            gun(arm, f, Vector(point) + Vector((0, 0.060, 0.020)) * r, Vector(way) + Vector((0, 0, 0.12)) * r, frame=None, pole=(-1, 0.25, -0.55))


STILL = ((0, 0, 0), (0, 0, 0))


@bc.hit(13)  # shot fired
def snap_keys(arm):
    """From the chest to the shoulder in one swing, side on, and off."""
    a, b = ((-0.08, 0, 0), (0.07, 0.01, 6)), ((-0.17, 0, 0), (0.15, 0.025, 16))
    _fire(arm, [(1, 0.030, 0.0, 0, 0, None, None, (0, 0), 0, *STILL),
                (5, 0.075, 0.0, -14, 6, (-0.225, -0.215, 1.420), (0.42, -0.86, 0.22), (8, 14), 0, *a),
                (9, 0.115, 0.01, -30, 12, (-0.180, -0.275, 1.585), (0.04, -1.0, 0.01), (20, 4), 0, *b),
                (12, 0.118, 0.01, -31, 12, (-0.180, -0.278, 1.583), (0.0, -1.0, 0.0), (22, 2), 0, *b),
                (13, 0.116, 0.02, -31, 12, (-0.180, -0.278, 1.583), (0.0, -1.0, 0.0), (22, 2), 0.45, *b),
                (15, 0.110, 0.05, -33, 10, (-0.180, -0.278, 1.583), (0.0, -1.0, 0.0), (22, 2), 1.0, *b),
                (19, 0.112, 0.02, -30, 11, (-0.180, -0.276, 1.584), (0.0, -1.0, 0.0), (18, 2), 0.2, *b),
                (25, 0.070, 0.0, -14, 5, (-0.215, -0.230, 1.460), (0.36, -0.88, 0.22), (8, 4), 0, *a),
                (32, 0.030, 0.0, 0, 0, None, None, (0, 0), 0, *STILL)])


@bc.hit(21)  # shot fired
def hover_keys(arm):
    """Finisher: the wings throw him back into the air; he hangs there on them, and shoots down from it."""
    low, fly, land = ((-0.14, 0, 0), (0.13, 0.02, 14)), ((-0.16, 0.44, 24), (0.26, 0.42, 62)), ((-0.19, 0, 0), (0.20, 0.03, 22))
    _fire(arm, [(1, 0.030, 0.0, 0, 0, None, None, (0, 0), 0, *STILL),
                (5, 0.150, -0.01, -8, 14, (-0.215, -0.240, 1.300), (0.50, -0.78, 0.30), (2, 24), 0, *low),
                (9, 0.190, -0.02, -12, 18, (-0.210, -0.260, 1.270), (0.40, -0.86, 0.22), (0, 30), 0, *low),
                (13, -0.200, 0.05, -22, 4, (-0.190, -0.270, 1.850), (0.10, -0.98, -0.08), (66, 0), 0, (-0.12, 0.24, 30), (0.18, 0.28, 50)),
                (17, -0.350, 0.10, -28, 10, (-0.180, -0.240, 2.020), (0.0, -1.0, -0.15), (74, -4), 0, *fly),
                (20, -0.360, 0.10, -28, 10, (-0.180, -0.240, 2.030), (0.0, -1.0, -0.16), (72, -4), 0, *fly),
                (21, -0.360, 0.11, -28, 10, (-0.180, -0.240, 2.030), (0.0, -1.0, -0.16), (72, -4), 0.45, *fly),
                (23, -0.350, 0.17, -30, 4, (-0.180, -0.190, 2.020), (0.0, -1.0, -0.14), (74, -2), 1.0, *fly),
                (27, -0.150, 0.14, -24, 8, (-0.190, -0.210, 1.820), (0.10, -0.98, -0.06), (56, 0), 0.2, (-0.14, 0.18, 24), (0.20, 0.18, 44)),
                (30, 0.170, 0.08, -14, 18, (-0.210, -0.200, 1.360), (0.36, -0.90, 0.10), (26, 6), 0, *land),
                (36, 0.090, 0.02, -6, 7, (-0.215, -0.220, 1.360), (0.52, -0.74, 0.34), (8, 4), 0, (-0.08, 0, 0), (0.08, 0.01, 8)),
                (44, 0.030, 0.0, 0, 0, None, None, (0, 0), 0, *STILL)])


def recipe_nightowl():
    R = {"hips": (0.13, 0.1), "spine": (0.1, 0.08), "chest": (0.15, 0.11), "neck": 0.055, "shoulder": 0.07, "elbow": 0.05, "wrist": 0.045, "hip": 0.075, "knee": 0.06, "ankle": 0.05, "toe": 0.045}
    J, M, parts = everything()
    bc.STYLE["coat"] = 0.0                                   # satin paint, and cloth beside it
    bc.COLLIDER.update(scale=1.6, torso=1.4)                 # armour is much bulkier than the skin body
    return J, R, M, parts, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Snipe": snipe_keys, "Combo2": snap_keys, "Combo3": hover_keys}


def everything():
    M, J = mats(), rig()
    d = Vector((0.12, 0.02, 0.05))
    bc.EXTRA_BONES["wing.L"] = (ROOT, ROOT + d, "chest")
    m = lambda v: Vector((-v.x, v.y, v.z))                                           # noqa: E731
    bc.EXTRA_BONES["wing.R"] = (m(ROOT), m(ROOT + d), "chest")
    a, l, w = arm(J, M), leg(J, M), wing(M)                                          # noqa: E741
    r = mp.mirror(l)
    for side_, s in ((l, 1), (r, -1)):                       # his number on the outside of the thigh
        for o, _ in side_:
            if o.name.split(".")[0] in ("thigh", "thigh_m"):
                c = Vector(J["hip.L"]).lerp(Vector(J["knee.L"]), 0.50)
                mp.mark(o, M["tag"], (s * (c.x + 0.08), c.y + 0.012, c.z), (0, s, 0), (0, 0, 1), (0.130, 0.065), slot=o.data.materials.find("tag"))
    parts = trunk(M) + head(M) + cowl(M) + hips(M) + pack(M) + w + mp.mirror(w) + tails(M) + a + mp.mirror(a) + shoulders(J, M) + wrist_blade(J, M) + l + r + hands(J, M) + rifle(M)
    return J, M, mp.finish(parts)


STUDY = {"iall": lambda: everything()[2], "ihead": lambda: (lambda M: mp.finish(head(M) + cowl(M)))(mats())}
