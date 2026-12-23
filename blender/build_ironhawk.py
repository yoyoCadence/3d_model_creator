"""鐵鷹 MK-II Iron Hawk: a heavy assault mech with a hawk's head (build_mecha.py --char ironhawk).

White armour over a gunmetal frame, orange for what moves and navy for what opens. The hawk is in the outline: a hooked brow over the visor,
three blades swept back from each temple, feathers of plate on the shoulders, two folded wings on the pack.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import chibi_parts as cp
import ink_parts as ip
import mecha_parts as mp
from build_character import key_loc, key_rot, make_mat, mirror_joints
from mecha_parts import At, Mv, Turn, cut, hull, plate, sym

H = 2.42


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.03, "noise_scale": 5, **k})          # noqa: E731
    M = dict(
        white=m("white", "#E9ECEF", 0.36), orange=m("orange", "#F0600A", 0.34), navy=m("navy", "#26365A", 0.36), grey=m("grey", "#8C95A1", 0.42, metal=0.25),
        frame=m("frame", "#4A505B", 0.42, metal=0.75), dark=m("dark", "#15171B", 0.7), line=m("line", "#474D57", 0.75), chrome=m("chrome", "#D5DAE0", 0.16, metal=1.0),
        rubber=m("rubber", "#202328", 0.82), gold=m("gold", "#F2B632", 0.30, metal=0.35), glass=m("glass", "#0B2A38", 0.08), red=m("red", "#D2322B", 0.35),
        glow=m("glow", "#22CCFF", 0.2, noise=0.0, emit_strength=1.3), glow_o=m("glow_o", "#FF8A28", 0.2, noise=0.0, emit_strength=1.3),
        num=m("num", "#E9ECEF", 0.36), crest=m("crest", "#26365A", 0.36), chest=m("chest", "#E9ECEF", 0.36), warn=m("warn", "#F2C230", 0.42), knee=m("knee", "#F0600A", 0.34), gun=m("gun", "#8C95A1", 0.42, metal=0.25))
    mp.LINE["mat"] = M["line"]
    for k in ("white", "num", "chest"):
        mp.worn(M[k], "#8B929B", 0.42)
    for k in ("orange", "navy", "crest", "knee"):
        mp.worn(M[k], "#D9DCE0", 0.36)
    mp.worn(M["frame"], "#C9CED6", 0.75, 40)
    mp.worn(M["grey"], "#E4E7EA", 0.6)
    pictures(M)
    return M


def rig():
    return mirror_joints({
        "hips": (0, 0, 1.15), "spine": (0, 0, 1.35), "chest": (0, 0, 1.6),
        "neck": (0, 0, 1.9), "head": (0, 0, 1.96), "head_top": (0, 0, 2.3),
        "shoulder.L": (0.34, 0.01, 1.77), "elbow.L": (0.505, 0.03, 1.455),
        "wrist.L": (0.60, -0.045, 1.175), "hand_end.L": (0.632, -0.075, 1.05),
        "hip.L": (0.155, 0, 1.08), "knee.L": (0.195, -0.045, 0.635),
        "ankle.L": (0.215, 0.030, 0.165), "toe.L": (0.225, -0.21, 0.05),
    })


# ---- pictures ------------------------------------------------------------------------------------------------------------------------------------
def hawk(d, X, Y, cx, cy, s, k=1.0):
    """The squadron's badge: a hawk stooping, wings raised. s: half its width; k: height over width of the picture's unit."""
    P = lambda a, b: (X(cx + a * s), Y(cy + b * s * k))                              # noqa: E731
    for g in (-1, 1):
        for i, (a0, b0, a1, b1, w) in enumerate(((0.10, 0.16, 1.00, 0.86, 0.17), (0.10, 0.02, 0.92, 0.50, 0.16), (0.10, -0.12, 0.76, 0.18, 0.15), (0.08, -0.26, 0.54, -0.08, 0.13))):
            d.polygon([P(g * a0, b0 + w * 0.5), P(g * (a0 + 0.62 * (a1 - a0)), b0 + 0.80 * (b1 - b0) + w * 0.5), P(g * a1, b1), P(g * (a0 + 0.70 * (a1 - a0)), b0 + 0.58 * (b1 - b0) - w * 0.35), P(g * a0, b0 - w * 0.42)], fill=255)
    d.polygon([P(-0.085, 0.24), P(0.085, 0.24), P(0.07, -0.40), P(0.17, -0.74), P(0.0, -0.62), P(-0.17, -0.74), P(-0.07, -0.40)], fill=255)
    d.polygon([P(-0.10, 0.27), P(-0.04, 0.45), P(0.08, 0.46), P(0.16, 0.36), P(0.24, 0.24), P(0.13, 0.28), P(0.10, 0.27)], fill=255)


def pictures(M):
    p = ap.Picture(512, 512)
    mp.words(p, "07", 0.50, 0.60, 0.34, "#26365A", lean=0.18)
    mp.words(p, "IRON HAWK", 0.50, 0.34, 0.075, "#26365A", spread=0.12)
    U, W = p.grid()
    p.lay(((np.abs(U - 0.5) < 0.40) & (np.abs(W - 0.265) < 0.010)) * 1.0, "#F0600A")
    ip.painted([M["num"]], p)
    p = ap.Picture(512, 512)
    p.draw(lambda d, X, Y: hawk(d, X, Y, 0.5, 0.52, 0.44), "#F4F6F8")
    ip.painted([M["crest"]], p)
    p = ap.Picture(1024, 256)
    mp.words(p, "MK-II", 0.18, 0.62, 0.34, "#26365A", lean=0.18)
    mp.words(p, "TACTICAL UNIT 07", 0.185, 0.24, 0.115, "#5B6673", "DejaVuSansCondensed-Bold")
    mp.words(p, "CAUTION", 0.84, 0.62, 0.17, "#D2322B", "DejaVuSansCondensed-Bold")
    mp.words(p, "REACTOR HATCH", 0.84, 0.38, 0.10, "#5B6673", "DejaVuSansCondensed-Bold")
    ip.painted([M["chest"]], p)
    p = ap.Picture(512, 256)
    mp.stripes(p, (0, 0, 1, 1), ("#F2C230", "#1E2229"), pitch=0.52)
    p.a[-1, 0] = 0
    ip.painted([M["warn"]], p)
    p = ap.Picture(256, 256)
    U, W = p.grid()
    for z, w in ((0.74, 0.045), (0.60, 0.022)):
        p.lay((np.abs(W - z - 0.9 * np.abs(U - 0.5)) < w) * 1.0, "#F4F6F8")
    ip.painted([M["knee"]], p)
    p = ap.Picture(1024, 256)
    mp.words(p, "BR-07 HAWKEYE", 0.5, 0.55, 0.30, "#F4F6F8", "DejaVuSansCondensed-Bold", spread=0.06, lean=0.18)
    ip.painted([M["gun"]], p)


# ---- head ------------------------------------------------------------------------------------------------------------------------------------------
def head(M):
    parts, C = [], Vector((0, -0.012, 2.040))
    F = At(C)
    add = lambda o: parts.extend((q, "head") for q in (o if isinstance(o, list) else [o]))                 # noqa: E731
    both = lambda o: (add(o), parts.extend(mp.mirror([(q, "head") for q in (o if isinstance(o, list) else [o])])))        # noqa: E731
    # helmet: high behind, falling to the brow
    add(hull("helmet", [(-0.012, cut(0.108, -0.060, 0.150, 0.030, 0.045)), (0.045, cut(0.120, -0.118, 0.158, (0.052, 0.050), 0.050), 0.10), (0.100, cut(0.104, -0.100, 0.140, (0.048, 0.060), 0.050), 0.20), (0.136, cut(0.062, -0.040, 0.105, (0.030, 0.045), 0.035), 0.16)],
             M["white"], F, bevel=0.007, panels=[dict(at="top", edge=0.014, depth=0.004, mat=M["navy"])],
             seams=[((0, 0.045, 0), (0, 1, 0.25), lambda c, n: c.z > 0.03), ((0.050, 0, 0), (1, 0, 0), lambda c, n: c.y < 0.02 and c.z > 0.055 and n.z > 0.2), ((-0.050, 0, 0), (1, 0, 0), lambda c, n: c.y < 0.02 and c.z > 0.055 and n.z > 0.2)]))
    # the face behind the visor, and the mask below with its breathing slits
    add(hull("face", [(-0.100, sym([(0.0, -0.118), (0.040, -0.100), (0.058, -0.030), (0.050, 0.060), (0.0, 0.070)])), (-0.052, sym([(0.0, -0.142), (0.066, -0.108), (0.084, -0.030), (0.075, 0.080), (0.0, 0.090)])), (0.060, sym([(0.0, -0.118), (0.076, -0.088), (0.094, -0.030), (0.085, 0.080), (0.0, 0.090)]))],
             M["frame"], F, bevel=0.005))
    for sx in (-1, 1):
        for k in range(3):
            z = -0.046 - 0.0155 * k
            add(hull(f"slit{sx}{k}", [(z - 0.0032, cut(0.021 - 0.003 * k, -0.006, 0.006, 0.002)), (z + 0.0032, cut(0.021 - 0.003 * k, -0.006, 0.006, 0.002))], M["dark"], F @ Mv(0.046 * sx, -0.114 + 0.008 * k, 0) @ Turn(z=27 * sx), bevel=0))
    add(hull("chin", [(-0.126, sym([(0.0, -0.118), (0.020, -0.110), (0.034, -0.075), (0.0, -0.060)])), (-0.104, sym([(0.0, -0.136), (0.040, -0.116), (0.058, -0.066), (0.0, -0.050)])), (-0.086, sym([(0.0, -0.128), (0.036, -0.112), (0.052, -0.066), (0.0, -0.050)]))], M["white"], F, bevel=0.004))
    # visor: one lit blade folded round the face, dark glass about it
    V = lambda y, x, back: sym([(0.0, y), (x, y + 0.044), (x + 0.024, back), (0.0, back + 0.02)])        # noqa: E731
    add(hull("visor_glass", [(-0.026, V(-0.1450, 0.072, -0.030)), (0.060, V(-0.1420, 0.082, -0.030))], M["glass"], F, bevel=0.003))
    add(hull("visor", [(-0.0080, V(-0.1490, 0.074, -0.030), -0.10), (0.0190, V(-0.1475, 0.080, -0.030), -0.10)], M["glow"], F, bevel=0.002, seg=1))
    # the brow over it, drawn down toward the middle
    add(hull("brow", [(0.046, sym([(0.0, -0.176), (0.022, -0.162), (0.098, -0.112), (0.124, -0.026), (0.0, -0.020)]), 0.02, 0.0), (0.066, sym([(0.0, -0.182), (0.026, -0.166), (0.104, -0.114), (0.129, -0.026), (0.0, -0.020)]), 0.04), (0.088, sym([(0.0, -0.140), (0.022, -0.130), (0.084, -0.090), (0.112, -0.026), (0.0, -0.020)]), 0.06)],
             M["orange"], F, bevel=0.004, seams=[((0.056, 0, 0), (1, -0.4, 0), None), ((-0.056, 0, 0), (1, 0.4, 0), None)]))
    # a hooked beak between the eyes
    add(hull("beak", [(-0.078, sym([(0.0, -0.176), (0.004, -0.168), (0.005, -0.152), (0.0, -0.148)])), (-0.052, sym([(0.0, -0.190), (0.013, -0.168), (0.019, -0.136), (0.0, -0.120)])), (-0.012, sym([(0.0, -0.182), (0.019, -0.158), (0.029, -0.126), (0.0, -0.110)])), (0.044, sym([(0.0, -0.166), (0.008, -0.156), (0.012, -0.130), (0.0, -0.110)]))], M["orange"], F, bevel=0.0035,
             seams=[((0, 0, -0.034), (0, 0.45, 1))]))
    # cheeks
    both(hull("cheek", [(-0.092, [(-0.010, -0.040), (0.012, -0.036), (0.014, 0.030), (-0.008, 0.034)]), (-0.030, [(-0.016, -0.070), (0.012, -0.058), (0.020, 0.050), (-0.012, 0.055)]), (0.030, [(-0.016, -0.052), (0.014, -0.040), (0.022, 0.060), (-0.012, 0.062)])],
              M["white"], F @ Mv(0.098, -0.046, 0.0) @ Turn(z=-10), bevel=0.004, panels=[dict(at=[(1, 1)], edge=0.010, depth=0.003, mat=M["grey"])]))
    # ears: a drum with a lit sensor, and three blades swept back from it
    E = C + Vector((0.112, 0.022, 0.020))
    x = Vector((1, 0, 0))
    both(cp.turned("ear", [(0, 0.052), (0.012, 0.054), (0.020, 0.048), (0.020, 0.041), (0.026, 0.040), (0.032, 0.034), (0.032, 0.022), (0.026, 0.020)], E, M["frame"], tuple(x), n=28, sharp=28))
    both(cp.turned("ear_light", [(0.026, 0.0215), (0.030, 0.017), (0.0315, 0.001)], E, M["glow"], tuple(x), n=20))
    for k, (a, long, w, mat) in enumerate(((62, 0.205, 0.040, "orange"), (38, 0.175, 0.036, "white"), (14, 0.140, 0.032, "white"))):
        r = math.radians(a)
        d = Vector((0.13 - 0.04 * k, math.cos(r), math.sin(r)))
        both(hull(f"blade{k}", [(0.018, [(-0.006, -w * 0.62), (0.005, -w * 0.62), (0.007, w * 0.55), (-0.006, w * 0.55)]), (long * 0.60, [(-0.0045, -w * 0.62), (0.004, -w * 0.62), (0.005, w * 0.60), (-0.004, w * 0.60)]), (long, [(-0.002, -w * 0.10), (0.002, -w * 0.10), (0.002, w * 0.36), (-0.002, w * 0.36)])],
                  M[mat], At(E + Vector((0.014 - 0.003 * k, 0.012, 0.002)), d, (0, -math.sin(r), math.cos(r))), bevel=0.0025, seg=1, seams=[((0, 0, 0.045), (0, 0.35, 1))]))
    # crest and the camera on it
    add(hull("crest", [(0.0, [(-0.013, -0.095), (0.013, -0.095), (0.016, 0.125), (-0.016, 0.125)], 0.0), (0.040, [(-0.009, -0.050), (0.009, -0.050), (0.011, 0.165), (-0.011, 0.165)], 0.22), (0.072, [(-0.005, 0.030), (0.005, 0.030), (0.006, 0.205), (-0.006, 0.205)], 0.30)],
             M["orange"], F @ Mv(0, 0.0, 0.118), bevel=0.004, seams=[((0, 0, 0.026), (0, -0.25, 1))]))
    add(mp.lens("crest_eye", C + Vector((0, -0.097, 0.128)), (0, -1, 0.1), 0.014, M, n=16))
    # antennae
    for a, b in (((0.128, 0.036, 0.062), (0.150, 0.110, 0.285)),):
        a, b = C + Vector(a), C + Vector(b)
        both(cp.turned("antenna", [(0, 0.0072), (0.028, 0.0072), (0.034, 0.0036), ((b - a).length * 0.97, 0.0022), ((b - a).length * 0.97, 0.0042), ((b - a).length, 0.0030)], a, M["chrome"], tuple(b - a), n=8, sharp=30))
    # neck: ball, bellows, two rams
    o = mp.bellows("neck", (0, 0.012, 1.835), (0, 0.004, 1.975), 0.072, M["rubber"], folds=5)
    parts.append((mp.share(o, "chest", "head", 1.86, 1.97), "skinned"))
    both(mp.piston("neck_ram", (0.060, 0.052, 1.855), (0.062, 0.042, 1.975), 0.0095, M))
    return parts


# ---- trunk -----------------------------------------------------------------------------------------------------------------------------------------
def trunk(M):
    parts, L = [], []
    add = lambda o, b="chest": parts.extend((q, b) for q in (o if isinstance(o, list) else [o]))             # noqa: E731
    lef = lambda o, b="chest": L.extend((q, b) for q in (o if isinstance(o, list) else [o]))                 # noqa: E731
    F = At((0, 0, 1.66))
    # the inner chest, all frame
    add(hull("chest_core", [(-0.150, cut(0.150, -0.105, 0.120, 0.04)), (-0.050, cut(0.215, -0.135, 0.155, 0.05)), (0.120, cut(0.245, -0.120, 0.160, 0.05)), (0.180, cut(0.150, -0.085, 0.120, 0.04))], M["frame"], F, bevel=0.008))
    # breast plates: a keel in the middle, falling away to the sides and under
    lef(hull("breast", [(-0.128, [(0.070, -0.150), (0.150, -0.128), (0.182, -0.050), (0.176, 0.040), (0.070, 0.040)]), (-0.075, [(0.070, -0.206), (0.196, -0.176), (0.258, -0.090), (0.250, 0.050), (0.070, 0.050)]), (0.062, [(0.070, -0.214), (0.214, -0.186), (0.288, -0.086), (0.282, 0.070), (0.070, 0.070)]), (0.134, [(0.070, -0.146), (0.186, -0.128), (0.252, -0.060), (0.246, 0.070), (0.070, 0.070)])],
             M["white"], F, bevel=0.008, panels=[dict(at=[(1, 1)], edge=0.014, depth=0.005, mat=M["grey"])],
             seams=[((0, 0, 0.022), (0, 0.0, 1), lambda c, n: n.y < -0.9), ((0.176, 0, 0), (1, 0.0, -0.10), lambda c, n: n.y < -0.8 and c.z < 0.022), ((0, 0, 0.098), (0, 0, 1), None)]))
    # cockpit hatch between them, the reactor under it
    add(hull("hatch", [(0.012, cut(0.052, -0.190, 0.0, 0.012)), (0.050, cut(0.066, -0.236, 0.0, 0.016)), (0.116, cut(0.072, -0.216, 0.0, 0.016)), (0.158, cut(0.056, -0.140, 0.0, 0.014))], M["navy"], F, bevel=0.006,
             panels=[dict(at=[(1, 0)], edge=0.013, depth=0.004, mat=M["navy"])], seams=[((0, 0, 0.082), (0, 0, 1), lambda c, n: n.y < -0.5)]))
    add(plate("hatch_mark", [(-0.030, 0.0), (0.0, -0.022), (0.030, 0.0), (0.030, 0.010), (0.0, -0.012), (-0.030, 0.010)], 0.004, M["orange"], F @ Mv(0, -0.2305, 0.090) @ Turn(x=-17), bevel=0.001, seg=1))
    c = Vector((0, -0.170, 1.615))
    O = [(0.094 * math.cos(math.radians(a)), 0.094 * math.sin(math.radians(a))) for a in range(-90, 270, 60)]
    add(plate("reactor_seat", O, 0.085, M["orange"], At(c + Vector((0, 0.050, 0))), bevel=0.007, panels=[dict(at="top", edge=0.010, depth=0.012, mat=M["frame"])]))
    add(cp.turned("reactor_ring", [(0.0, 0.066), (0.034, 0.066), (0.040, 0.061), (0.040, 0.052), (0.030, 0.047), (0.016, 0.046)], c + Vector((0, 0.006, 0)), M["chrome"], (0, -1, 0), n=40, sharp=28))
    add(cp.turned("reactor", [(0.014, 0.0475), (0.023, 0.040), (0.029, 0.026), (0.031, 0.001)], c + Vector((0, 0.006, 0)), M["glow"], (0, -1, 0), n=36))
    for k in range(6):                                       # claws holding the lens
        a = math.radians(60 * k)
        N = At(c + Vector((0.050 * math.cos(a), -0.030, 0.050 * math.sin(a))), (math.cos(a), 0, math.sin(a)))
        add(hull(f"reactor_claw{k}", [(-0.020, cut(0.0045, -0.006, 0.006, 0.002)), (0.016, cut(0.0085, -0.009, 0.006, 0.003))], M["frame"], N, bevel=0.0015, seg=1))
    # intakes under the breast plates, ribs below
    lef(mp.louvre("intake", At((0.166, -0.176, 1.556), (0.10, 0.36, 1), (0.42, -1, -0.30)), 0.058, 0.034, 4, M, mat="orange", slat="frame"))
    lef(hull("rib", [(-0.034, cut(0.052, -0.070, 0.090, 0.018)), (0.040, cut(0.066, -0.092, 0.100, 0.020))], M["orange"], At((0.205, 0.0, 1.530), (0.30, 0, 1)), bevel=0.006, panels=[dict(at=[(0, 2)], edge=0.012, depth=0.004, mat=M["frame"])]))
    # collar
    lef(hull("collar", [(-0.012, [(0.0, -0.100), (0.100, -0.110), (0.128, -0.070), (0.128, 0.110), (0.090, 0.130), (0.0, 0.120)]), (0.024, [(0.004, -0.096), (0.092, -0.102), (0.114, -0.066), (0.114, 0.104), (0.082, 0.118), (0.004, 0.112)])],
             M["orange"], At((0.080, 0.005, 1.812), (-0.26, -0.05, 1)), bevel=0.006, panels=[dict(at="top", edge=0.016, depth=0.004, mat=M["white"])]))
    add(hull("gorget", [(-0.030, sym([(0.0, -0.150), (0.062, -0.120), (0.085, -0.040), (0.0, -0.030)])), (0.036, sym([(0.0, -0.128), (0.066, -0.104), (0.092, -0.040), (0.0, -0.030)]))], M["white"], At((0, 0.0, 1.835)), bevel=0.005, seams=[((0, 0, 0.004), (0, 0, 1))]))
    # belly: three plates that slide over each other, hoses and rams beside them
    o = mp.bellows("belly", (0, 0.01, 1.175), (0, 0.01, 1.545), 0.118, M["rubber"], folds=8, n=32, squash=0.86)
    parts.append((mp.share(o, "hips", "chest", 1.22, 1.52), "skinned"))
    for k, (z, b, w) in enumerate(((1.488, "chest", 0.106), (1.412, "spine", 0.100), (1.336, "spine", 0.096))):
        add(hull(f"belly{k}", [(-0.042, sym([(0.0, -0.138), (0.060, -0.126), (w * 0.94, -0.070), (w * 0.88, -0.010), (0.0, -0.010)])), (0.0, sym([(0.0, -0.160), (0.064, -0.146), (w * 1.06, -0.076), (w, -0.010), (0.0, -0.010)])), (0.030, sym([(0.0, -0.146), (0.060, -0.134), (w, -0.072), (w * 0.94, -0.010), (0.0, -0.010)]))],
                 M["grey"] if k else M["white"], At((0, 0, z)), bevel=0.005, panels=[dict(at=[(1, 0), (1, 7)], edge=0.010, depth=0.003, mat=M["frame"])]), b)
    for sx in (1,):
        o = mp.cable("hose", [(0.135, -0.040, 1.520), (0.160, -0.070, 1.430), (0.152, -0.066, 1.330), (0.120, -0.045, 1.235)], 0.0155, M["rubber"], n=22, sides=8, ribs=16)
        L.append((mp.share(o, "hips", "chest", 1.24, 1.50), "skinned"))
        o = mp.cable("hose_b", [(0.105, 0.075, 1.540), (0.140, 0.120, 1.430), (0.130, 0.115, 1.320), (0.095, 0.070, 1.225)], 0.0165, M["rubber"], n=22, sides=8, ribs=16)
        L.append((mp.share(o, "hips", "chest", 1.24, 1.52), "skinned"))
    return parts + L + mp.mirror(L)


def hips(M):
    parts, L = [], []
    add = lambda o: parts.extend((q, "hips") for q in (o if isinstance(o, list) else [o]))                   # noqa: E731
    lef = lambda o: L.extend((q, "hips") for q in (o if isinstance(o, list) else [o]))                       # noqa: E731
    F = At((0, 0.005, 1.165))
    add(hull("pelvis", [(-0.095, cut(0.062, -0.075, 0.080, 0.03)), (-0.035, cut(0.140, -0.108, 0.112, 0.04)), (0.030, cut(0.172, -0.122, 0.124, 0.045)), (0.066, cut(0.140, -0.108, 0.112, 0.04))], M["frame"], F, bevel=0.008))
    add(hull("belt", [(-0.020, cut(0.186, -0.142, 0.140, 0.05)), (0.008, cut(0.198, -0.152, 0.148, 0.05)), (0.036, cut(0.188, -0.143, 0.140, 0.05))], M["navy"], F @ Mv(z=0.024), bevel=0.006, seams=[((0.105, 0, 0), (1, 0, 0), None), ((-0.105, 0, 0), (1, 0, 0), None)]))
    # the codpiece with the V of the squadron
    add(hull("cod", [(-0.170, sym([(0.0, -0.120), (0.026, -0.104), (0.034, -0.040), (0.0, -0.020)])), (-0.060, sym([(0.0, -0.186), (0.046, -0.158), (0.060, -0.060), (0.0, -0.040)])), (0.046, sym([(0.0, -0.194), (0.058, -0.168), (0.070, -0.080), (0.0, -0.060)])), (0.070, sym([(0.0, -0.176), (0.050, -0.156), (0.062, -0.080), (0.0, -0.060)]))],
             M["white"], F, bevel=0.006, panels=[dict(at=[(1, 0), (1, 5)], edge=0.012, depth=0.004, mat=M["orange"])], seams=[((0, 0, -0.078), (0, 0, 1))]))
    add(mp.lens("belt_light", Vector((0, -0.186, 1.205)), (0, -1, 0.1), 0.016, M, glow="glow_o", rim="gold", n=20))
    # skirts: front pair, hip boxes, rear pair, each hung from a visible hinge
    A = At((0.122, -0.150, 1.168), (0.06, -0.20, 1), (0.16, -1, 0))
    sk = plate("skirt_f", [(-0.056, -0.226), (0.034, -0.250), (0.070, -0.206), (0.072, 0.0), (-0.060, 0.0)], 0.026, M["white"], A, bevel=0.005, panels=[dict(at="top", edge=0.016, depth=0.005, mat=M["warn"])], seams=[])
    k = sk.data.materials.find("warn")
    for f in sk.data.polygons:                               # its stripes run on from one skirt to the other
        if f.material_index == k:
            f.material_index = 0
    mp.mark(sk, M["warn"], A @ Vector((0.005, 0, -0.118)), A.to_3x3() @ Vector((1, 0, 0)), A.to_3x3() @ Vector((0, 0, 1)), (0.40, 0.20), slot=0, which=lambda c, A=A: (A.inverted() @ c).y > 0.002)
    lef(sk)
    lef(plate("skirt_f_foot", [(-0.050, -0.012), (0.040, -0.034), (0.064, -0.004), (0.064, 0.016), (-0.050, 0.030)], 0.018, M["orange"], A @ Mv(0.003, -0.020, -0.206), bevel=0.003))
    lef(mp.rod("skirt_f_hinge", A @ Vector((-0.050, -0.010, 0.004)), A @ Vector((0.060, -0.010, 0.004)), 0.0125, M["frame"], n=14))
    B = At((0.205, 0.005, 1.170), (0.16, 0, 1), (1, 0, -0.1))
    sb = plate("skirt_s", [(-0.105, -0.150), (-0.070, -0.205), (0.070, -0.205), (0.105, -0.150), (0.100, 0.010), (-0.100, 0.010)], 0.050, M["white"], B, bevel=0.007, panels=[dict(at="top", edge=0.020, depth=0.006, mat=M["orange"])])
    lef(sb)
    lef(mp.louvre("skirt_vent", B @ Mv(0, -0.002, -0.130), 0.052, 0.026, 3, M, slat="grey"))
    lef(mp.bolts("skirt_bolt", sb, mp.rows(B, (-0.088, 0.088), (-0.004, -0.150)), B.to_3x3() @ Vector((0, 1, 0)), 0.0060, M["chrome"]))
    D = At((0.092, 0.142, 1.172), (0.05, 0.22, 1), (0.10, 1, 0))
    lef(plate("skirt_b", [(-0.078, 0.0), (-0.078, -0.190), (-0.040, -0.232), (0.070, -0.232), (0.074, 0.0)], 0.026, M["white"], D, bevel=0.006, panels=[dict(at="top", edge=0.017, depth=0.005, mat=M["navy"])]))
    lef(mp.rod("skirt_b_hinge", D @ Vector((-0.062, -0.010, 0.004)), D @ Vector((0.060, -0.010, 0.004)), 0.0125, M["frame"], n=14))
    add(hull("tail_block", [(-0.090, cut(0.034, -0.02, 0.030, 0.010)), (0.040, cut(0.042, -0.02, 0.046, 0.012))], M["grey"], At((0, 0.140, 1.170)), bevel=0.005, panels=[dict(at=[(0, 4)], edge=0.009, depth=0.004, mat=M["frame"])]))
    return parts + L + mp.mirror(L)


def pack(M):
    """Behind: the engine block, two big thrusters, two small, and the wings folded down beside them."""
    parts, L = [], []
    add = lambda o: parts.extend((q, "chest") for q in (o if isinstance(o, list) else [o]))                  # noqa: E731
    lef = lambda o: L.extend((q, "chest") for q in (o if isinstance(o, list) else [o]))                      # noqa: E731
    F = At((0, 0.215, 1.665))
    add(hull("pack", [(-0.150, cut(0.080, -0.07, 0.040, 0.02)), (-0.080, cut(0.128, -0.07, 0.085, 0.030)), (0.110, cut(0.140, -0.07, 0.092, 0.032)), (0.158, cut(0.110, -0.07, 0.055, 0.024))], M["frame"], F, bevel=0.007, panels=[dict(at=[(1, 4)], edge=0.020, depth=-0.010, mat=M["white"])],
             seams=[((0, 0, 0.050), (0, 0, 1), None)]))
    b = plate("pack_badge", [(-0.066, -0.066), (0.066, -0.066), (0.066, 0.066), (-0.066, 0.066)], 0.007, M["crest"], At((0, 0.215 + 0.1075, 1.690), (0, 0, 1), (0, 1, 0)), bevel=0.003, seg=1)
    mp.mark(b, M["crest"], (0, 0.30, 1.690), (-1, 0, 0), (0, 0, 1), (0.128, 0.128))
    add(b)
    add(mp.louvre("pack_vent", At((0, 0.215 + 0.082, 1.555), (0, -0.28, 1), (0, 1, 0.28)), 0.062, 0.028, 4, M, slat="grey"))
    q = Vector((0.170, 0.275, 1.640))
    d = Vector((0.10, 0.30, -1)).normalized()
    lef(hull("engine", [(-0.030, cut(0.050, -0.052, 0.052, 0.022)), (0.060, cut(0.064, -0.066, 0.066, 0.026)), (0.165, cut(0.058, -0.060, 0.060, 0.024)), (0.205, cut(0.034, -0.040, 0.040, 0.016))], M["orange"], At(q, -d, (0, 1, 0.3)), bevel=0.006,
             panels=[dict(at=[(1, 0)], edge=0.016, depth=0.005, mat=M["white"]), dict(at="top", edge=0.010, depth=0.012, mat=M["dark"])], seams=[((0, 0, 0.030), (0, 0, 1))]))
    lef(mp.nozzle("thruster", q + d * 0.026, d, 0.066, 0.125, M))
    lef(mp.nozzle("vernier", (0.052, 0.262, 1.515), (0, 0.35, -1), 0.030, 0.055, M, n=22, ribs=10))
    o = mp.cable("pack_hose", [(0.085, 0.290, 1.800), (0.120, 0.325, 1.845), (0.165, 0.290, 1.850), (0.178, 0.235, 1.815)], 0.013, M["rubber"], n=18, sides=8, ribs=12)
    lef(o)
    # the wing: a root on a drum, four feathers, the outermost longest
    r = Vector((0.205, 0.205, 1.745))
    bc.EXTRA_BONES["wing.L"] = (r, r + Vector((0.12, 0.08, 0.05)), "chest")
    bc.EXTRA_BONES["wing.R"] = (Vector((-r.x, r.y, r.z)), Vector((-r.x - 0.12, r.y + 0.08, r.z + 0.05)), "chest")
    win = lambda o: L.extend((q, "wing.L") for q in (o if isinstance(o, list) else [o]))                     # noqa: E731
    win(mp.hinge("wing_root", r, (0.75, 0.55, 0.10), 0.046, 0.034, M, n=24))
    for k, (a, long, w, mat) in enumerate(((58, 0.40, 0.066, "orange"), (30, 0.50, 0.064, "white"), (4, 0.56, 0.060, "white"), (-20, 0.50, 0.054, "navy"))):
        g = math.radians(a)
        way = Vector((0.62 * math.cos(g), 0.52 * math.cos(g) + 0.10, math.sin(g) - 0.34)).normalized()
        out = Vector((0.55, -0.80, 0.0)).cross(way)
        face = Vector((-0.62, 0.74, 0.20))
        A = At(r + Vector((0.020, 0.018 + 0.011 * k, -0.004 * k)), way, face)
        win(hull(f"feather{k}", [(0.030, [(-0.5 * w, -0.008), (0.45 * w, -0.008), (0.45 * w, 0.006), (-0.5 * w, 0.006)]), (0.58 * long, [(-0.62 * w, -0.007), (0.52 * w, -0.007), (0.52 * w, 0.005), (-0.62 * w, 0.005)]), (long, [(-0.54 * w, -0.003), (-0.36 * w, -0.003), (-0.36 * w, 0.002), (-0.54 * w, 0.002)])],
                 M[mat], A, bevel=0.0025, seg=1, panels=[dict(at=[(0, 0)], edge=0.012, depth=0.003, mat=M["grey"] if mat != "navy" else M["orange"])], seams=[((0, 0, 0.66 * long), (0.55, 0, 1))]))
    return parts + L + mp.mirror(L)


# ---- arms ----------------------------------------------------------------------------------------------------------------------------------------------
def arm(J, M):
    """The left one; its shoulder plate and markings come later, for they differ."""
    L = []
    add = lambda o, b: L.extend((q, b) for q in (o if isinstance(o, list) else [o]))                         # noqa: E731
    sh, el, wr = (Vector(J[f"{k}.L"]) for k in ("shoulder", "elbow", "wrist"))
    u, f = "upper_arm.L", "forearm.L"
    add(mp.hinge("shoulder", sh + Vector((-0.040, 0, 0)), (1, 0, 0), 0.082, 0.070, M), "shoulder.L")
    A = At(sh, el - sh, (0.10, -1, 0))                       # z down the arm
    d = (el - sh).length
    add(hull("upper", [(-0.030, cut(0.058, -0.060, 0.060, 0.022)), (0.100, cut(0.062, -0.066, 0.066, 0.022)), (0.70 * d, cut(0.054, -0.058, 0.058, 0.020))], M["frame"], A, bevel=0.006, seams=[((0, 0, 0.11), (0, 0, 1))]), u)
    add(hull("upper_shell", [(0.105, cut(0.070, -0.074, 0.074, 0.026)), (0.150, cut(0.079, -0.083, 0.083, 0.028)), (0.245, cut(0.074, -0.078, 0.078, 0.026)), (0.270, cut(0.064, -0.068, 0.068, 0.022))], M["white"], A, bevel=0.006,
             panels=[dict(at=[(1, 2)], edge=0.018, depth=0.005, mat=M["navy"]), dict(at=[(1, 0)], edge=0.018, depth=0.005, mat=M["grey"])]), u)
    # elbow: a drum across, the knob outside it
    x = A.to_3x3() @ Vector((1, 0, 0))
    add(mp.hinge("elbow", el, x, 0.058, 0.062, M), f)
    add(hull("elbow_cap", [(-0.052, cut(0.036, -0.010, 0.030, 0.012)), (0.0, cut(0.046, -0.010, 0.042, 0.014)), (0.052, cut(0.030, -0.010, 0.028, 0.010))], M["orange"], At(el, wr - el, (0, -1, 0)) @ Mv(0, 0.050, -0.004), bevel=0.005), f)
    B = At(el, wr - el, (0.15, -1, 0))
    e = (wr - el).length
    add(hull("fore", [(0.030, cut(0.046, -0.048, 0.048, 0.018)), (e - 0.008, cut(0.044, -0.046, 0.046, 0.016))], M["frame"], B, bevel=0.005), f)
    g = hull("gauntlet", [(0.042, cut(0.062, -0.066, 0.070, 0.024)), (0.092, cut(0.086, -0.090, 0.094, (0.034, 0.030))), (0.190, cut(0.084, -0.088, 0.090, (0.034, 0.030))), (e - 0.030, cut(0.066, -0.068, 0.070, 0.024))], M["orange"], B, bevel=0.007,
             panels=[dict(at=[(1, 2)], edge=0.020, depth=0.006, mat=M["white"]), dict(at=[(1, 4)], edge=0.022, depth=0.006, mat=M["frame"])], seams=[((0, 0, 0.205), (0, 0, 1)), ((0, 0, 0.072), (0, 0, 1))])
    add(g, f)
    add(hull("gauntlet_ridge", [(0.064, cut(0.020, -0.020, 0.010, 0.008)), (0.110, cut(0.026, -0.030, 0.010, 0.010)), (0.225, cut(0.018, -0.022, 0.010, 0.008))], M["white"], B @ Mv(0, -0.084, 0), bevel=0.004, seams=[((0, 0, 0.15), (0, 0, 1))]), f)
    add(mp.bolts("gauntlet_bolt", g, mp.rows(B, (0.3,), (0.102, 0.180), -0.052) + mp.rows(B, (0.3,), (0.102, 0.180), 0.056), x * -1, 0.0055, M["chrome"]), f)
    add(mp.piston("arm_ram", el + x * 0.0 + Vector((0.0, 0.074, 0.052)), el.lerp(wr, 0.32) + Vector((0, 0.108, 0.0)), 0.012, M), f)
    add(cp.turned("wrist", [(-0.030, 0.038), (-0.030, 0.047), (-0.020, 0.052), (-0.006, 0.052), (0.004, 0.046), (0.014, 0.040), (0.014, 0.020)], wr, M["chrome"], tuple(wr - el), n=26, sharp=28), f)
    return L


def shoulder(J, M):
    """The left pauldron: a big folded shell, two feathers of plate under it, a vernier behind."""
    L = []
    add = lambda o: L.extend((q, "upper_arm.L") for q in (o if isinstance(o, list) else [o]))                # noqa: E731
    sh = Vector(J["shoulder.L"])
    A = At(sh + Vector((0.088, 0.0, 0.040)), (-0.30, 0, 1), (0, -1, 0))
    for k in (1, 0):                                         # the lower feathers first
        B = A @ Mv(0.022 + 0.016 * k, 0, -0.105 - 0.060 * k) @ Turn(y=-10 - 9 * k)
        w = 0.150 - 0.020 * k
        add(hull(f"pauldron_feather{k}", [(-0.075, [(-0.016, -w * 0.72), (0.020, -w * 0.62), (0.034, 0.0), (0.020, w * 0.62), (-0.016, w * 0.72)]), (0.070, [(-0.016, -w), (0.034, -w * 0.94), (0.056, 0.0), (0.034, w * 0.94), (-0.016, w)])], M["orange"] if k == 0 else M["navy"], B @ Mv(0.040, 0, 0), bevel=0.005,
                 seams=[((0, 0, -0.030), (0, 0, 1), lambda c, n: n.x > 0.4)]))
    # the shell: a roof falling outward and forward
    pl = hull("pauldron", [(-0.120, [(-0.060, -0.176), (0.082, -0.158), (0.110, -0.090), (0.110, 0.090), (0.082, 0.150), (-0.060, 0.166)]), (-0.075, [(-0.072, -0.196), (0.094, -0.178), (0.130, -0.098), (0.130, 0.098), (0.094, 0.168), (-0.072, 0.184)]), (0.048, [(-0.090, -0.188), (0.054, -0.170), (0.088, -0.094), (0.088, 0.094), (0.054, 0.160), (-0.090, 0.176)]), (0.112, [(-0.084, -0.120), (0.006, -0.108), (0.030, -0.060), (0.030, 0.060), (0.006, 0.100), (-0.084, 0.112)])],
             M["white"], A, bevel=0.009, panels=[dict(at=[(1, 2)], edge=0.026, depth=0.007, mat=M["orange"]), dict(at="top", edge=0.020, depth=0.006, mat=M["grey"]), dict(at="bottom", edge=0.014, depth=0.060, mat=M["dark"])],
             seams=[((0, 0.0, -0.062), (0, 0, 1), None), ((0, 0.128, 0), (0, 1, 0), lambda c, n: n.x > 0.3 or n.z > 0.5)])
    add(pl)
    add(mp.bolts("pauldron_bolt", pl, [A @ Vector((0.4, y, z)) for y in (-0.083, 0.083) for z in (-0.050, 0.030)], A.to_3x3() @ Vector((-1, 0, 0)), 0.0072, M["chrome"]))
    add(mp.nozzle("pauldron_vernier", A @ Vector((0.020, 0.160, -0.016)), A.to_3x3() @ Vector((0.15, 1, -0.45)), 0.034, 0.060, M, n=22, ribs=10))
    return L, A


def pod(J, M, A):
    """Six missiles on the left shoulder, behind a door that has swung up."""
    out = []
    add = lambda o: out.extend((q, "upper_arm.L") for q in (o if isinstance(o, list) else [o]))              # noqa: E731
    P = At(A @ Vector((-0.020, -0.010, 0.198)), (-0.04, 0, 1), (0, -1, 0))
    add(hull("pod_mount", [(-0.095, cut(0.036, -0.050, 0.050, 0.012)), (-0.050, cut(0.050, -0.066, 0.066, 0.014))], M["frame"], P, bevel=0.005))
    add(hull("pod", [(-0.062, cut(0.092, -0.128, 0.120, 0.014, 0.030)), (-0.040, cut(0.104, -0.140, 0.136, 0.016, 0.034)), (0.052, cut(0.104, -0.140, 0.136, 0.016, 0.034)), (0.074, cut(0.090, -0.126, 0.118, 0.014, 0.030))], M["white"], P, bevel=0.006,
             panels=[dict(at=[(1, 0)], edge=0.007, depth=0.016, mat=M["frame"]), dict(at=[(1, 2)], edge=0.018, depth=0.005, mat=M["navy"]), dict(at=[(1, 6)], edge=0.018, depth=0.005, mat=M["navy"]), dict(at="top", edge=0.022, depth=0.005, mat=M["grey"])], seams=[((0, 0.052, 0), (0, 1, 0))]))
    for i in range(3):
        for j in range(2):
            c = P @ Vector((-0.054 + 0.054 * i, -0.124, -0.017 + 0.046 * j))
            f = P.to_3x3() @ Vector((0, -1, 0))
            add(cp.turned(f"tube{i}{j}", [(-0.002, 0.0215), (0.018, 0.0215), (0.018, 0.0178), (-0.008, 0.0178)], c, M["dark"], tuple(f), n=20, sharp=30))
            add(cp.turned(f"missile{i}{j}", [(-0.006, 0.0150), (0.010, 0.0150), (0.022, 0.0100), (0.029, 0.0042), (0.030, 0.0005)], c, M["red"], tuple(f), n=16, sharp=60))
    D = P @ Mv(0, -0.150, 0.082) @ Turn(x=-24)
    add(hull("pod_door", [(0.0, cut(0.096, -0.006, 0.006, 0.003)), (0.078, cut(0.088, -0.006, 0.006, 0.003))], M["orange"], D, bevel=0.003, panels=[dict(at=[(0, 0)], edge=0.012, depth=0.003, mat=M["frame"])]))
    add(mp.rod("pod_hinge", D @ Vector((-0.080, 0, -0.002)), D @ Vector((0.080, 0, -0.002)), 0.009, M["chrome"], n=12))
    return out


# ---- legs ------------------------------------------------------------------------------------------------------------------------------------------------
def leg(J, M):
    L = []
    add = lambda o, b: L.extend((q, b) for q in (o if isinstance(o, list) else [o]))                         # noqa: E731
    hp, kn, an = (Vector(J[f"{k}.L"]) for k in ("hip", "knee", "ankle"))
    t, s, ft = "thigh.L", "shin.L", "foot.L"
    add(mp.hinge("hip", hp + Vector((0.004, 0, 0)), (1, 0, 0), 0.088, 0.078, M), t)
    A = At(kn, hp - kn, (0.05, -1, 0))                       # z up the thigh
    d = (hp - kn).length
    add(hull("thigh_core", [(0.030, cut(0.052, -0.058, 0.058, 0.020)), (d - 0.020, cut(0.066, -0.072, 0.072, 0.026))], M["frame"], A, bevel=0.006), t)
    th = hull("thigh", [(0.092, sym([(0.0, -0.092), (0.050, -0.082), (0.074, -0.034), (0.074, 0.050), (0.044, 0.084), (0.0, 0.086)])), (0.140, sym([(0.0, -0.112), (0.056, -0.100), (0.088, -0.040), (0.088, 0.060), (0.050, 0.098), (0.0, 0.100)])), (0.330, sym([(0.0, -0.124), (0.066, -0.110), (0.106, -0.044), (0.106, 0.070), (0.060, 0.110), (0.0, 0.112)])), (0.400, sym([(0.0, -0.104), (0.056, -0.092), (0.086, -0.038), (0.086, 0.060), (0.050, 0.094), (0.0, 0.096)]))],
             M["white"], A, bevel=0.007, panels=[dict(at=[(1, 2)], edge=0.022, depth=0.006, mat=M["navy"]), dict(at=[(1, 0), (1, 9)], edge=0.020, depth=0.005, mat=M["grey"])], seams=[((0, 0, 0.196), (0, 0.18, 1))])
    add(th, t)
    add(mp.bolts("thigh_bolt", th, [A @ Vector((0.4, y, z)) for y in (-0.030, 0.054) for z in (0.152, 0.318)], A.to_3x3() @ Vector((-1, 0, 0)), 0.0060, M["chrome"]), t)
    # the knee: two drums, and the guard before them
    add(mp.hinge("knee", kn, (1, 0, 0), 0.070, 0.080, M), s)
    add(mp.hinge("knee_up", kn + Vector((0, 0.012, 0.075)), (1, 0, 0), 0.052, 0.068, M, n=22), t)
    B = At(an, kn - an, (0.06, -1, 0))                       # z up the shin
    e = (kn - an).length
    K = At(kn + Vector((0, -0.066, 0.0)), (0, -0.10, 1), (0.03, -1, 0))
    g = hull("knee_guard", [(-0.130, sym([(0.0, -0.040), (0.026, -0.026), (0.034, 0.030), (0.0, 0.040)])), (-0.030, sym([(0.0, -0.078), (0.060, -0.050), (0.078, 0.026), (0.0, 0.040)])), (0.066, sym([(0.0, -0.072), (0.058, -0.044), (0.072, 0.024), (0.0, 0.040)])), (0.112, sym([(0.0, -0.034), (0.040, -0.016), (0.050, 0.020), (0.0, 0.036)]))],
             M["orange"], K, bevel=0.007, seams=[((0, 0, 0.078), (0, -0.2, 1))])
    add(g, s)
    add(hull("knee_core", [(-0.030, sym([(0.0, -0.092), (0.018, -0.080), (0.022, -0.050), (0.0, -0.044)])), (0.044, sym([(0.0, -0.090), (0.026, -0.074), (0.030, -0.050), (0.0, -0.044)]))], M["white"], K, bevel=0.004), s)
    # the shin: a keel in front, flaring to the ankle
    add(hull("shin_core", [(0.040, cut(0.050, -0.052, 0.056, 0.02)), (e - 0.040, cut(0.056, -0.058, 0.062, 0.02))], M["frame"], B, bevel=0.005), s)
    add(hull("shin", [(0.052, sym([(0.0, -0.160), (0.076, -0.122), (0.126, -0.030), (0.126, 0.066), (0.074, 0.132), (0.0, 0.138)]), 0.14), (0.128, sym([(0.0, -0.176), (0.084, -0.136), (0.142, -0.034), (0.142, 0.082), (0.082, 0.154), (0.0, 0.160)])), (0.300, sym([(0.0, -0.148), (0.072, -0.112), (0.118, -0.030), (0.118, 0.080), (0.070, 0.152), (0.0, 0.158)])), (0.402, sym([(0.0, -0.104), (0.056, -0.080), (0.084, -0.024), (0.084, 0.060), (0.052, 0.106), (0.0, 0.110)]))],
             M["white"], B, bevel=0.008, panels=[dict(at=[(1, 2)], edge=0.022, depth=0.008, mat=M["frame"]), dict(at=[(1, 1)], edge=0.017, depth=0.005, mat=M["orange"]), dict(at=[(1, 8)], edge=0.017, depth=0.005, mat=M["orange"]), dict(at="bottom", edge=0.016, depth=0.040, mat=M["dark"])],
             seams=[((0, 0, 0.112), (0, 0.12, 1)), ((0, 0.040, 0), (0, 1, 0.0), lambda c, n: c.z > 0.30)]), s)
    for k in range(5):                                       # cooling fins in the side of the calf
        add(hull(f"fin{k}", [(-0.0035, cut(0.012, -0.040, 0.038, 0.006)), (0.0035, cut(0.012, -0.040, 0.038, 0.006))], M["grey"], B @ Mv(0.1335 - 0.0036 * k, 0.022, 0.160 + 0.026 * k) @ Turn(x=-14, y=-8), bevel=0.0015, seg=1), s)
    add(mp.nozzle("calf_jet", B @ Vector((0, 0.120, 0.190)), B.to_3x3() @ Vector((0, 0.55, -1)), 0.044, 0.080, M, n=26, ribs=12), s)
    add(hull("calf_hood", [(-0.020, cut(0.060, -0.040, 0.040, 0.016)), (0.060, cut(0.056, -0.050, 0.030, 0.016)), (0.115, cut(0.036, -0.040, 0.004, 0.012))], M["orange"], B @ Mv(0, 0.142, 0.212), bevel=0.005, panels=[dict(at="bottom", edge=0.008, depth=0.020, mat=M["dark"])]), s)
    add(mp.piston("calf_ram", B @ Vector((0.040, 0.082, 0.100)), an + Vector((0.040, 0.098, -0.052)), 0.0125, M), s)
    add(mp.piston("calf_ram_in", B @ Vector((-0.040, 0.082, 0.100)), an + Vector((-0.040, 0.098, -0.052)), 0.0125, M), s)
    # the foot: toes, instep, heel, on a sole of their own
    x0 = an.x + 0.006
    add(mp.hinge("ankle", an, (1, 0, 0), 0.052, 0.070, M, n=24), ft)
    G = At((x0, 0, 0))
    add(hull("instep", [(0.034, cut(0.082, -0.150, 0.080, 0.024)), (0.076, cut(0.080, -0.146, 0.082, 0.026)), (0.128, cut(0.056, -0.050, 0.070, 0.022), 0.0)], M["white"], G, bevel=0.007, panels=[dict(at=[(1, 0)], edge=0.014, depth=0.005, mat=M["navy"])], seams=[((0, -0.020, 0), (0, 1, 0.3), lambda c, n: abs(n.x) > 0.5)]), ft)
    add(hull("toe", [(0.026, sym([(0.0, -0.318), (0.062, -0.292), (0.094, -0.226), (0.092, -0.136), (0.0, -0.128)])), (0.058, sym([(0.0, -0.310), (0.060, -0.286), (0.092, -0.222), (0.090, -0.136), (0.0, -0.128)])), (0.098, sym([(0.0, -0.206), (0.042, -0.196), (0.066, -0.176), (0.068, -0.130), (0.0, -0.124)]))], M["orange"], G, bevel=0.007, seams=[((0, 0, 0.050), (0, 0, 1), lambda c, n: n.z < 0.5), ((0.030, 0, 0), (1, 0.12, 0), lambda c, n: n.z > 0.3), ((-0.030, 0, 0), (1, -0.12, 0), lambda c, n: n.z > 0.3)]), ft)
    add(hull("heel", [(0.024, cut(0.066, 0.076, 0.158, 0.010, 0.026)), (0.066, cut(0.068, 0.070, 0.162, 0.010, 0.028)), (0.106, cut(0.050, 0.066, 0.122, 0.010, 0.020))], M["grey"], G, bevel=0.006, seams=[((0, 0, 0.050), (0, 0, 1))]), ft)
    add(hull("sole", [(0.0, sym([(0.0, -0.312), (0.060, -0.288), (0.094, -0.224), (0.088, 0.060), (0.066, 0.160), (0.0, 0.166)])), (0.010, sym([(0.0, -0.322), (0.066, -0.296), (0.101, -0.228), (0.094, 0.062), (0.072, 0.166), (0.0, 0.172)])), (0.030, sym([(0.0, -0.318), (0.064, -0.292), (0.098, -0.226), (0.090, 0.060), (0.070, 0.162), (0.0, 0.168)]))], M["rubber"], G, bevel=0.003, seg=1, seams=[((0, y, 0), (0, 1, 0), lambda c, n: abs(n.x) > 0.5, 0.012, 0.006) for y in (-0.19, -0.12, -0.05, 0.02)]), ft)
    Q = At(an + Vector((0.0, -0.062, 0.030)), (0, 0.45, 1), (0, -1, 0.45))
    add(hull("ankle_guard", [(-0.066, sym([(0.0, -0.030), (0.040, -0.014), (0.056, 0.030), (0.0, 0.036)])), (0.020, sym([(0.0, -0.040), (0.050, -0.020), (0.070, 0.030), (0.0, 0.036)])), (0.050, sym([(0.0, -0.022), (0.036, -0.006), (0.050, 0.026), (0.0, 0.032)]))], M["orange"], Q, bevel=0.005), ft)
    return L


# ---- rifle and shield -----------------------------------------------------------------------------------------------------------------------------------------
GRIP = Vector((-0.640, -0.150, 1.098))                       # his right hand's: inside the fist
UP = Vector((-0.10, -0.92, -0.42)).normalized()              # the way the thumb points: up the grip
GRIP_L = Vector((0.640, -0.150, 1.098))
UP_L = Vector((0.10, -0.92, -0.42)).normalized()


def rifle(M, J):
    """A beam rifle as long as his arm. Its own frame: z along the barrel, -y on top."""
    parts = []
    add = lambda o: parts.extend((q, "rifle") for q in (o if isinstance(o, list) else [o]))                  # noqa: E731
    el, wr = Vector(J["elbow.R"]), Vector(J["wrist.R"])
    z = (wr - el).normalized()
    z = (z - UP * z.dot(UP)).normalized()                    # the barrel runs on from the forearm, square to the grip
    G = At(GRIP, z, UP)
    add(hull("grip", [(-0.026, cut(0.0175, -0.050, 0.095, 0.007)), (0.022, cut(0.0175, -0.050, 0.095, 0.007))], M["rubber"], G @ Turn(x=8), bevel=0.004))
    B = G @ Mv(0, -0.092, 0)                                 # the axis of the bore
    add(hull("receiver", [(-0.200, cut(0.034, -0.040, 0.030, 0.012)), (-0.165, cut(0.043, -0.054, 0.042, 0.014)), (0.150, cut(0.043, -0.054, 0.046, 0.014)), (0.215, cut(0.036, -0.044, 0.036, 0.012))], M["grey"], B, bevel=0.005,
             panels=[dict(at="bottom", edge=0.010, depth=0.012, mat=M["dark"])], seams=[((0, 0, 0.060), (0, 0.35, 1)), ((0, 0, -0.110), (0, -0.35, 1)), ((0, 0.020, 0), (0, 1, 0), lambda c, n: abs(n.x) > 0.7)]))
    for s in (-1, 1):
        q = plate(f"side{s}", [(-0.150, -0.020), (0.120, -0.020), (0.142, 0.004), (0.120, 0.028), (-0.120, 0.028), (-0.150, 0.006)], 0.008, M["gun"], B @ Mv(0.048 * s, -0.004, -0.010) @ side(s), bevel=0.002, seg=1)
        r = B.to_3x3()
        mp.mark(q, M["gun"], B @ Vector((0.049 * s, -0.008, -0.012)), r @ Vector((0, 0, s)), r @ Vector((0, -1, 0)), (0.21, 0.052))
        add(q)
    add(hull("shroud", [(0.200, cut(0.041, -0.050, 0.046, 0.016)), (0.240, cut(0.047, -0.056, 0.052, 0.018)), (0.430, cut(0.040, -0.046, 0.040, 0.016)), (0.462, cut(0.032, -0.036, 0.032, 0.012))], M["white"], B, bevel=0.005,
             panels=[dict(at=[(1, 2)], edge=0.013, depth=0.010, mat=M["dark"]), dict(at=[(1, 6)], edge=0.013, depth=0.010, mat=M["dark"])], seams=[((0, 0, 0.262), (0, 0, 1))]))
    for s in (-1, 1):
        for k in range(5):
            add(hull(f"cool{s}{k}", [(-0.004, cut(0.006, -0.028, 0.024, 0.003)), (0.004, cut(0.006, -0.028, 0.024, 0.003))], M["glow_o"] if k == 2 else M["frame"], B @ Mv(0.036 * s, -0.002, 0.292 + 0.027 * k), bevel=0))
    a = B.translation
    d = B.to_3x3() @ Vector((0, 0, 1))
    add(cp.turned("barrel", [(0.44, 0.020), (0.455, 0.023), (0.66, 0.020), (0.67, 0.027), (0.684, 0.030), (0.735, 0.030), (0.745, 0.026), (0.745, 0.015), (0.715, 0.014)], a, M["frame"], tuple(d), n=26, sharp=28))
    add(cp.turned("coil", [(0.500, 0.0225), (0.502, 0.0270), (0.512, 0.0270), (0.514, 0.0225), (0.540, 0.0225), (0.542, 0.0270), (0.552, 0.0270), (0.554, 0.0225), (0.580, 0.0225), (0.582, 0.0270), (0.592, 0.0270), (0.594, 0.0220)], a, M["gold"], tuple(d), n=22, sharp=28))
    add(mp.face_to(cp.turned("muzzle", [(0.722, 0.0135), (0.727, 0.0090), (0.728, 0.0005)], a, M["glow"], tuple(d), n=16), a + d * 2))
    add(mp.rod("under_barrel", a + B.to_3x3() @ Vector((0, 0.038, 0.40)), a + B.to_3x3() @ Vector((0, 0.030, 0.640)), 0.0095, M["chrome"], n=12))
    add(hull("sight_rib", [(-0.150, cut(0.012, -0.010, 0.010, 0.003)), (0.400, cut(0.012, -0.010, 0.010, 0.003))], M["frame"], B @ Mv(0, -0.060, 0), bevel=0.002, seg=1))
    C = B @ Mv(0, -0.094, 0.020)
    add(hull("scope", [(-0.085, cut(0.021, -0.022, 0.022, 0.009)), (-0.060, cut(0.026, -0.027, 0.028, 0.010)), (0.075, cut(0.026, -0.027, 0.028, 0.010)), (0.100, cut(0.030, -0.031, 0.030, 0.012))], M["navy"], C, bevel=0.004, seams=[((0, 0, 0.030), (0, 0, 1))]))
    add(mp.lens("scope_eye", C @ Vector((0, 0, 0.100)), d, 0.0205, M, glow="glow_o", n=20))
    add(hull("magazine", [(-0.036, cut(0.024, -0.010, 0.128, 0.006, 0.012), 0.12), (0.036, cut(0.024, -0.010, 0.128, 0.006, 0.012), 0.12)], M["orange"], B @ Mv(0, 0.040, 0.118), bevel=0.005, seams=[((0, 0.080, 0), (0, 1, 0)), ((0, 0.098, 0), (0, 1, 0))]))
    add(hull("guard", [(0.026, cut(0.006, 0.030, 0.082, 0.004)), (0.034, cut(0.006, 0.030, 0.082, 0.004))], M["frame"], B @ Mv(0, 0.012, 0.030), bevel=0.002, seg=1))
    add(hull("stock", [(-0.360, cut(0.022, -0.030, 0.086, 0.010)), (-0.335, cut(0.027, -0.036, 0.092, 0.012)), (-0.250, cut(0.026, -0.036, 0.052, 0.012)), (-0.190, cut(0.024, -0.034, 0.026, 0.010))], M["white"], B, bevel=0.005, panels=[dict(at="bottom", edge=0.006, depth=-0.012, mat=M["rubber"])], seams=[((0, 0, -0.316), (0, 0, 1))]))
    bc.EXTRA_BONES["rifle"] = (GRIP, GRIP + z * 0.2, "hand.R")
    return parts


def side(s):
    """The frame of a plate lying on the s side of a barrel: its x along the barrel (mirrored so that lettering reads), its z up."""
    X, Z = Vector((0, 0, s)), Vector((0, -1, 0))
    Y = Z.cross(X)
    return Matrix((X, Y, Z)).transposed().to_4x4()


SHIELD = (Vector((0.735, -0.030, 1.300)), Vector((0.30, -0.06, -1)), Vector((1, -0.32, 0.26)))      # its middle, the way its point looks, the way it faces


def shield(M):
    """A wing for a shield: long, pointed below, layered in feathers toward the back."""
    parts = []
    add = lambda o: parts.extend((q, "forearm.L") for q in (o if isinstance(o, list) else [o]))              # noqa: E731
    c, down, face = SHIELD
    S = At(c, -down, face)                                   # x to one side, z up, -y outward
    O = lambda k: [(0.0, -0.420 * k), (0.090 * k, -0.300 * k), (0.150 * k, 0.040 * k), (0.128 * k, 0.215 * k), (0.060 * k, 0.262 * k), (-0.060 * k, 0.262 * k), (-0.128 * k, 0.215 * k), (-0.150 * k, 0.040 * k), (-0.090 * k, -0.300 * k)]       # noqa: E731
    o = plate("shield", O(1.0), 0.028, M["white"], S, bow=0.0, bevel=0.007, panels=[dict(at="top", edge=0.020, depth=-0.006, mat=M["white"])], seams=[((0, -0.120, 0), (0, 1, 0)), ((0, 0.150, 0), (0, 1, 0))])
    add(o)
    add(plate("shield_edge", O(1.06), 0.014, M["orange"], S @ Mv(0, 0.006, -0.004), bevel=0.005))
    add(plate("shield_core", [(0.0, -0.340), (0.046, -0.235), (0.080, 0.050), (0.066, 0.200), (-0.066, 0.200), (-0.080, 0.050), (-0.046, -0.235)], 0.016, M["navy"], S @ Mv(0, -0.016, 0), bevel=0.005, panels=[dict(at="top", edge=0.010, depth=0.003, mat=M["navy"])]))
    r = S.to_3x3()
    b = plate("shield_badge", [(-0.062, -0.060), (0.062, -0.060), (0.062, 0.060), (-0.062, 0.060)], 0.004, M["crest"], S @ Mv(0, -0.0175, 0.115), bevel=0.0015, seg=1)
    mp.mark(b, M["crest"], S @ Vector((0, -0.0175, 0.115)), r @ Vector((1, 0, 0)), r @ Vector((0, 0, 1)), (0.124, 0.124))
    add(b)
    for k in range(3):                                       # chevrons under the badge
        z = 0.010 - 0.052 * k
        w = 0.050 - 0.009 * k
        add(plate(f"chevron{k}", [(-w, z), (0.0, z - 0.034), (w, z), (w, z + 0.016), (0.0, z - 0.018), (-w, z + 0.016)], 0.005, M["orange"], S @ Mv(0, -0.0175, 0), bevel=0.0015, seg=1))
    for s in (-1, 1):
        add(mp.bolts(f"shield_bolt{s}", o, [S @ Vector((x * s, -0.3, z)) for x, z in ((0.098, 0.205), (0.120, 0.070), (0.092, -0.150), (0.055, -0.280))], r @ Vector((0, 1, 0)), 0.0075, M["chrome"]))
    # what holds it: a mount on the forearm, a handle for the hand
    add(hull("shield_mount", [(-0.060, cut(0.040, -0.010, 0.060, 0.010)), (0.060, cut(0.040, -0.010, 0.060, 0.010))], M["frame"], S @ Mv(0, 0.030, 0.060), bevel=0.005))
    return parts


def hands(M, J):
    L = [(o, "hand.L") for o in mp.fist("handL", J["wrist.L"], GRIP_L, UP_L, 1, M, r=0.0200, size=1.0)]
    bar = [(mp.rod("bar", GRIP_L - UP_L * 0.075, GRIP_L + UP_L * 0.075, 0.0185, M["rubber"], n=14), "hand.L")]
    R = [(o, "hand.R") for o in mp.fist("handR", J["wrist.R"], GRIP, UP, -1, M, r=0.0200, size=1.0)]
    return L + bar + R


# ---- clips -----------------------------------------------------------------------------------------------------------------------------------------------------
WRIST_L = Vector((0.60, -0.045, 1.175))
WRIST_R = Vector((-0.60, -0.045, 1.175))
BORE = Vector((-0.095, -0.075, -0.280))                      # the forearm's way at rest ...
BORE = (BORE - UP * BORE.dot(UP)).normalized()               # ... squared to the grip: where the barrel points (see rifle())


def hold(arm, f, point, way, up=(0, 0, 1), pole=(-1, 0.35, -0.6), frame="chest"):
    mp.level(arm, "R", (WRIST_R, GRIP, UP, BORE), f, point, way, up, pole, frame)


def guard(arm, f, by=(0, 0, 0), pole=(1, 0.5, -0.2), turn=(0, 0, 0)):
    """The shield arm: his wrist moved `by` from where it rests, as seen from the chest."""
    import bpy
    bpy.context.scene.frame_set(f)
    T = arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted()
    ap.reach(arm, "L", f, ap.on(arm, "chest", f, WRIST_L + Vector(by)), WRIST_L, T @ Vector(pole))
    key_rot(arm.pose.bones["hand.L"], f, *turn)


LOW = (Vector((-0.40, -0.30, 1.335)), Vector((0.02, -0.80, -0.60)))      # the rifle at the ready, muzzle down
SHIELD_AT = (-0.075, -0.135, 0.105)


def idle_keys(arm):
    """Weight on both feet, reactor idling: he settles a little, and his head sweeps from side to side."""
    P = arm.pose.bones
    for f, k, s in ((1, 0.0, 0.0), (18, 0.8, 1.0), (28, 1.0, 1.0), (46, 0.7, -1.0), (56, 0.3, -1.0), (72, 0.0, 0.0)):
        mp.stand(arm, rig(), f, drop=0.018 + 0.008 * k, feet={"L": (-0.035, 0, 0), "R": (0.045, 0, 0)}, apart=4)
        key_rot(P["hips"], f, y=-6)
        mp.wings(arm, f, 2.5 * k)
        key_rot(P["spine"], f, x=1.5)
        key_rot(P["chest"], f, x=-1.2 * k, y=1.5)
        key_rot(P["head"], f, x=1.0, y=5 + 11 * s)
        hold(arm, f, LOW[0] + Vector((0, 0, 0.006 * k)), LOW[1])
        guard(arm, f, Vector(SHIELD_AT) + Vector((0, 0, 0.006 * k)))


def walk_keys(arm):
    bc.walk_keys(arm)
    ip.still(arm, "R")
    ip.still(arm, "L")
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(2 * ph)
        hold(arm, f, LOW[0] + Vector((0, -0.030 * s, 0.010 * c)), LOW[1] + Vector((0, 0, -0.05 * s)))
        guard(arm, f, Vector(SHIELD_AT) + Vector((0, 0.045 * s, 0.010 * c)))


def run_keys(arm):
    """Leaning into it, the shield before him, the rifle low at his side."""
    bc.run_keys(arm)
    ip.still(arm, "R")
    ip.still(arm, "L")
    P = arm.pose.bones
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, x=-12, y=-3 * s)
        mp.wings(arm, f, 8 + 4 * c, sweep=6)
        hold(arm, f, (-0.44, -0.20 - 0.045 * s, 1.300 + 0.012 * c), (0.05, -0.90, -0.42 + 0.05 * s))
        guard(arm, f, (-0.170, -0.230 + 0.030 * s, 0.215 + 0.012 * c), pole=(1, 0.3, -0.4))


def jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "R")
    ip.still(arm, "L")
    for f, p, w, g in ((1, LOW[0], LOW[1], SHIELD_AT), (9, (-0.45, -0.16, 1.300), (0.0, -0.85, -0.52), (-0.02, -0.06, 0.03)), (13, (-0.47, -0.24, 1.360), (-0.05, -0.80, -0.60), (0.03, -0.12, 0.16)), (19, (-0.48, -0.24, 1.400), (-0.05, -0.75, -0.66), (0.06, -0.12, 0.20)),
                       (26, (-0.46, -0.26, 1.370), (0.0, -0.80, -0.60), (0.02, -0.12, 0.15)), (30, (-0.42, -0.28, 1.300), (0.0, -0.86, -0.50), (-0.04, -0.12, 0.06)), (40, LOW[0], LOW[1], SHIELD_AT)):
        hold(arm, f, p, w)
        guard(arm, f, g)
    for f, w in ((1, 0), (6, -6), (9, 4), (13, 26), (19, 34), (26, 22), (32, 2), (40, 0)):
        mp.wings(arm, f, w, sweep=0.2 * w)


def wave_keys(arm):
    """Rifle to the vertical, the shield struck twice against the chest."""
    P = arm.pose.bones
    for f, k, w in ((1, 0, 0), (9, 1, 0), (14, 1, 1), (18, 1, 0), (23, 1, 1), (28, 1, 0), (40, 0, 0)):
        key_rot(P["chest"], f, x=-4 * k + 1.5 * w, y=3 * k)
        key_rot(P["head"], f, x=-5 * k + 3 * w, y=4 * k)
        mp.stand(arm, rig(), f, drop=0.018 + 0.006 * w, feet={"L": (-0.035, 0, 0), "R": (0.045, 0, 0)}, apart=4)
        mp.wings(arm, f, 16 * k + 5 * w)
        p = LOW[0].lerp(Vector((-0.500, -0.300, 1.560)), k)
        hold(arm, f, p, LOW[1].lerp(Vector((-0.10, -0.16, 1.0)), k), up=Vector((0, 0, 1)).lerp(Vector((0.1, 1.0, 0.2)), k))
        guard(arm, f, Vector(SHIELD_AT).lerp(Vector((-0.300 - 0.030 * w, -0.260 + 0.055 * w, 0.330)), k), pole=(1, 0.2, -0.5))


def hit_keys(arm):
    bc.hit_keys(arm)
    ip.still(arm, "R")
    ip.still(arm, "L")
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        hold(arm, f, LOW[0].lerp(Vector((-0.45, -0.24, 1.42)), k), LOW[1].lerp(Vector((-0.20, -0.80, -0.20)), k))
        guard(arm, f, Vector(SHIELD_AT).lerp(Vector((-0.21, -0.23, 0.30)), k))


@bc.hit(17)  # shot fired
def aim_keys(arm):
    """Shoulders the rifle over the edge of his shield, fires; the kick runs back through the arm into the chest."""
    P = arm.pose.bones
    #      frame, aim, kick, crouch
    for f, a, r, c in ((1, 0, 0, 0), (6, 0.55, 0, 0.6), (11, 1, 0, 1), (16, 1, 0, 1), (17, 1, 0.35, 1), (19, 1, 1, 1), (23, 1, 0.35, 1), (28, 1, 0, 1), (34, 0.6, 0, 0.6), (42, 0, 0, 0)):
        mp.stand(arm, rig(), f, drop=0.018 + 0.095 * c + 0.004 * r, fwd=0.030 * c - 0.014 * r, feet={"L": (-0.035 - 0.150 * c, 0, 0), "R": (0.045 + 0.150 * c, 0.022 * c, 12 * c)}, apart=4 + 2 * c)
        mp.wings(arm, f, 18 * a + 8 * r, sweep=8 * a)
        key_rot(P["hips"], f, y=-6 - 8 * a)
        key_rot(P["spine"], f, x=1.5 + 4 * a - 3 * r, y=-4 * a)
        key_rot(P["chest"], f, x=3 * a - 5 * r, y=1.5 - 6 * a - 3 * r)
        key_rot(P["head"], f, x=1 - 3 * a + 2 * r, y=5 + 12 * a, z=-4 * a)
        s = a * a * (3 - 2 * a)
        low, aim = LOW[0], Vector((-0.365, -0.540 + 0.050 * r, 1.590 + 0.020 * r - 0.085 * c))
        w = (LOW[1] * (1 - s) + Vector((0.0, -1.0, 0.0 + 0.10 * r)) * s).normalized()
        hold(arm, f, low.lerp(aim, s), w, pole=(-1, 0.3, -0.9), frame="chest" if a == 0 else None)
        guard(arm, f, Vector(SHIELD_AT).lerp(Vector((-0.210, -0.300, 0.230)), s), pole=(1, 0.2, -0.5))


def _fire(arm, seq):
    """frame, drop (< 0: in the air), forward, turn (- to his right), lean, rifle (grip and way of the barrel, in the world; None: at the ready), shield
    arm, wings (lifted, swept back), kick, left and right foot (back, up, heel)"""
    P = arm.pose.bones
    for f, drop, fwd, tn, lean, point, way, by, (lift, sweep), r, fl, fr in seq:
        key_rot(P["hips"], f, y=-6 + 0.35 * tn)
        mp.stand(arm, rig(), f, drop=0.018 + drop, fwd=-fwd, feet={"L": fl, "R": fr}, apart=5)
        mp.wings(arm, f, lift + 10 * r, sweep=sweep)
        key_rot(P["hips"], f, y=-6 + 0.35 * tn)
        key_rot(P["spine"], f, x=1.5 + 0.5 * lean - 3 * r, y=0.30 * tn)
        key_rot(P["chest"], f, x=0.5 * lean - 6 * r, y=1.5 + 0.35 * tn - 4 * r)
        key_rot(P["head"], f, x=1 - 0.6 * lean + 3 * r, y=5 - tn, z=-0.10 * tn)
        if point is None:
            hold(arm, f, LOW[0], LOW[1])
        else:
            hold(arm, f, Vector(point) + Vector((0, 0.070, 0.026)) * r, Vector(way) + Vector((0, 0, 0.12)) * r, pole=(-1, 0.3, -0.9), frame=None)
        guard(arm, f, by, pole=(1, 0.2, -0.5))


STILL = ((-0.035, 0, 0), (0.045, 0, 0))


@bc.hit(13)  # shot fired
def jab_keys(arm):
    """Drawn back beside the hip behind the shield, then the whole arm punched forward with the shot."""
    a, b, c = ((-0.09, 0, 0), (0.10, 0.01, 6)), ((-0.12, 0, 0), (0.16, 0.02, 12)), ((-0.24, 0, 0), (0.20, 0.035, 20))
    _fire(arm, [(1, 0.0, 0.0, 0, 0, None, None, SHIELD_AT, (0, 0), 0, *STILL),
                (5, 0.060, 0.0, -14, 2, (-0.460, -0.200, 1.380), (0.06, -0.92, -0.38), (-0.100, -0.200, 0.150), (6, 10), 0, *a),
                (9, 0.105, -0.02, -34, 4, (-0.480, -0.060, 1.330), (0.08, -0.99, -0.04), (-0.170, -0.280, 0.230), (2, 22), 0, *b),
                (11, 0.110, -0.02, -36, 4, (-0.480, -0.050, 1.330), (0.06, -1.0, -0.02), (-0.175, -0.285, 0.235), (0, 24), 0, *b),
                (13, 0.120, 0.09, 16, 12, (-0.330, -0.640, 1.420), (0.0, -1.0, 0.0), (-0.020, 0.010, 0.160), (22, 0), 0.45, *c),
                (15, 0.116, 0.07, 12, 9, (-0.335, -0.630, 1.420), (0.0, -1.0, 0.0), (-0.020, 0.020, 0.160), (24, 0), 1.0, *c),
                (20, 0.115, 0.08, 13, 10, (-0.335, -0.635, 1.415), (0.0, -1.0, -0.02), (-0.030, 0.000, 0.150), (18, 0), 0.1, *c),
                (26, 0.060, 0.03, 0, 3, (-0.420, -0.440, 1.340), (0.02, -0.90, -0.42), (-0.070, -0.110, 0.110), (8, 0), 0, *a),
                (33, 0.0, 0.0, 0, 0, None, None, SHIELD_AT, (0, 0), 0, *STILL)])


@bc.hit(21)  # shot fired
def boost_keys(arm):
    """Finisher: up on his jets, wings wide, shield aside, and one big shot down from there."""
    low, fly, land = ((-0.14, 0, 0), (0.15, 0.02, 12)), ((-0.10, 0.42, 26), (0.24, 0.44, 58)), ((-0.22, 0, 0), (0.19, 0.03, 18))
    _fire(arm, [(1, 0.0, 0.0, 0, 0, None, None, SHIELD_AT, (0, 0), 0, *STILL),
                (5, 0.120, 0.0, -12, 10, (-0.460, -0.200, 1.300), (0.05, -0.86, -0.50), (-0.110, -0.220, 0.140), (0, 22), 0, *low),
                (9, 0.155, 0.0, -22, 14, (-0.480, -0.080, 1.260), (0.06, -0.93, -0.36), (-0.160, -0.270, 0.200), (0, 30), 0, *low),
                (13, -0.210, 0.02, -14, 4, (-0.420, -0.420, 1.780), (0.02, -1.0, -0.08), (-0.040, -0.080, 0.180), (58, 0), 0, (-0.08, 0.24, 24), (0.14, 0.28, 44)),
                (17, -0.350, 0.02, 0, 8, (-0.350, -0.580, 1.980), (0.0, -1.0, -0.15), (0.090, 0.030, 0.200), (68, -4), 0, *fly),
                (20, -0.360, 0.02, 2, 9, (-0.350, -0.585, 1.985), (0.0, -1.0, -0.16), (0.100, 0.040, 0.200), (66, -4), 0, *fly),
                (21, -0.360, 0.01, 2, 9, (-0.350, -0.585, 1.985), (0.0, -1.0, -0.16), (0.100, 0.040, 0.200), (66, -4), 0.45, *fly),
                (23, -0.350, -0.05, -4, 3, (-0.355, -0.530, 1.980), (0.0, -1.0, -0.14), (0.100, 0.050, 0.200), (70, -2), 1.0, *fly),
                (27, -0.140, -0.03, -6, 6, (-0.370, -0.500, 1.760), (0.02, -0.98, -0.18), (0.020, -0.040, 0.180), (48, 0), 0.2, (-0.12, 0.17, 22), (0.18, 0.18, 40)),
                (30, 0.150, 0.03, -8, 16, (-0.430, -0.420, 1.280), (0.03, -0.88, -0.46), (-0.110, -0.180, 0.150), (22, 6), 0, *land),
                (36, 0.070, 0.01, -3, 6, (-0.420, -0.360, 1.310), (0.02, -0.84, -0.54), (-0.090, -0.150, 0.120), (6, 2), 0, (-0.08, 0, 0), (0.09, 0.01, 6)),
                (44, 0.0, 0.0, 0, 0, None, None, SHIELD_AT, (0, 0), 0, *STILL)])


def recipe_ironhawk():
    R = {"hips": (0.17, 0.13), "spine": (0.14, 0.11), "chest": (0.2, 0.15), "neck": 0.07, "shoulder": 0.085, "elbow": 0.065, "wrist": 0.055, "hip": 0.095, "knee": 0.08, "ankle": 0.065, "toe": 0.055}
    J, M, parts = everything()
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Aim": aim_keys, "Combo2": jab_keys, "Combo3": boost_keys}
    return J, R, M, parts, H, clips


def everything():
    M, J = mats(), rig()
    sh, A = shoulder(J, M)
    right = mp.mirror(sh)
    for o, _ in right:                                       # his number, on the front of the right one
        if o.name.startswith("pauldron") and "feather" not in o.name and "bolt" not in o.name and "vernier" not in o.name:
            mp.mark(o, M["num"], (-0.418, -0.19, 1.800), (1, 0, 0), (0, 0, 1), (0.150, 0.150))
    for o, _ in sh:
        if o.name == "pauldron":
            mp.mark(o, M["num"], (0.418, -0.19, 1.800), (1, 0, 0), (0, 0, 1), (0.150, 0.150))
    a, l = arm(J, M), leg(J, M)
    parts = trunk(M) + head(M) + hips(M) + pack(M) + a + mp.mirror(a) + sh + right + pod(J, M, A) + l + mp.mirror(l) + hands(M, J) + rifle(M, J) + shield(M)
    return J, M, mp.finish(parts)


STUDY = {"iall": lambda: everything()[2], "ihead": lambda: mp.finish(head(mats())), "itrunk": lambda: (lambda M: mp.finish(trunk(M) + hips(M) + pack(M) + head(M)))(mats()),
         "ileg": lambda: (lambda M, J: mp.finish(leg(J, M)))(mats(), rig()), "iarm": lambda: (lambda M, J: mp.finish(arm(J, M) + shoulder(J, M)[0] + hands(M, J) + rifle(M, J) + shield(M)))(mats(), rig())}
