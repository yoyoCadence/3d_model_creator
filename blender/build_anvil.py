"""鐵砧・布蘭 (Brann "Anvil"), the armoured smith: the recipe behind `build_fantasy.py --char anvil`."""
from __future__ import annotations

import math

import bmesh
import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import forge_parts as fp
import ink_parts as ip
from anime_parts import facing, lathe, lined
from build_character import cyl_between, key_loc, key_rot, make_mat, mirror_joints, rounded_box, torus
from forge_parts import polygon, relief, rope, stud, unit
from sdf import blend, carve, cone, egg, mirrored, step, tube

H = 1.88
HEAD_C, HEAD_H = (0, -0.016, 1.692), 0.264


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **k)                         # noqa: E731
    metal = dict(metal=0.9, edge=0.38, bump="metal")
    return dict(
        skin=m("skin", "#D39A74", 0.55, noise=0.05), lip=m("lip", "#A5614E", 0.5, noise=0.0), lip_dark=m("lip_dark", "#5A2D24", 0.5, noise=0.0),
        eye_white=m("eye_white", "#EFE9DE", 0.5, noise=0.0), iris=m("iris", "#7A4A1C", 0.5, noise=0.0), ink=m("ink", "#1D120D", 0.4, noise=0.0), wash=m("wash", "#7A4B38", 0.6, noise=0.0), fold=m("fold", "#8E5B43", 0.6, noise=0.0),
        beard=m("beard", "#6E4123", 0.7, noise=0.22, noise_scale=30, bump="strand", bump_strength=0.7), beard_lit=m("beard_lit", "#8C5830", 0.7, noise=0.20, noise_scale=30, bump="strand", bump_strength=0.7),
        steel=m("steel", "#AEB6C0", 0.36, noise=0.08, noise_scale=5, bump_strength=0.10, **metal), dark_steel=m("dark_steel", "#727B88", 0.42, noise=0.12, noise_scale=6, bump_strength=0.14, **metal),
        inner=m("inner", "#4B4F57", 0.7, metal=0.5, noise=0.05), brass=m("brass", "#D0A044", 0.33, noise=0.07, bump_strength=0.08, **{**metal, "edge": 0.10}), mail=m("mail", "#8D949D", 0.45, metal=0.85, noise=0.10, bump="mail", bump_strength=0.9),
        crimson=m("crimson", "#9B2A2C", 0.8, noise=0.10, noise_scale=10, bump="wool", bump_strength=0.32), cape=m("cape", "#93262A", 0.82, noise=0.08, noise_scale=7, bump="wool", bump_strength=0.32), cape_in=m("cape_in", "#5A1A20", 0.85, noise=0.08),
        crest=m("crest", "#B0302E", 0.7, noise=0.20, noise_scale=40, bump="strand", bump_strength=0.7),
        fur=m("fur", "#6A5442", 0.85, noise=0.25, noise_scale=40, bump="strand", bump_strength=0.7), fur_lit=m("fur_lit", "#8E7560", 0.85, noise=0.25, noise_scale=40, bump="strand", bump_strength=0.7),
        quilt=m("quilt", "#54423A", 0.85, noise=0.08, noise_scale=12, bump="quilt", bump_strength=0.85), leather=m("leather", "#5E3C25", 0.62, noise=0.14, noise_scale=14, edge=0.03, bump="leather", bump_strength=0.3),
        dark_leather=m("dark_leather", "#36261C", 0.6, noise=0.12, noise_scale=14, edge=0.02, bump="leather", bump_strength=0.3),
        wood=m("wood", "#8A5C36", 0.7, noise=0.14, noise_scale=18, edge=0.08, bump="wood", bump_strength=0.25), wood_dark=m("wood_dark", "#5F3E26", 0.8, noise=0.15, noise_scale=18, bump="wood", bump_strength=0.3),
        ember=m("ember", "#FF8A2E", 0.4, noise=0.0, emit_strength=1.6))


UPPER, FORE = 0.293, 0.255                                   # lengths of the arm's bones
HAND_R, HAND_L = unit((-0.30, -0.88, -0.24)), unit((0.02, -0.95, -0.28))


def rig():
    J = mirror_joints({
        "hips": (0, 0, 0.955), "spine": (0, 0, 1.095), "chest": (0, 0, 1.275),
        "neck": (0, 0.004, 1.500), "head": (0, 0.000, 1.555), "head_top": (0, 0, 1.830),
        "shoulder.L": (0.222, 0, 1.430), "elbow.L": (0.345, 0.018, 1.165), "wrist.L": (0.432, -0.050, 0.935), "hand_end.L": (0.462, -0.078, 0.850),
        "hip.L": (0.112, 0, 0.905), "knee.L": (0.135, -0.016, 0.500), "ankle.L": (0.148, 0.020, 0.105), "toe.L": (0.152, -0.135, 0.030),
    })
    # both arms rest bent: the right hand on the hammer that stands beside him, the left behind the shield
    for s, wrist, pole, way in (("R", (-0.440, -0.150, 1.040), (-0.60, 0.80, 0.0), HAND_R), ("L", (0.392, -0.178, 1.085), (0.72, 0.70, -0.1), HAND_L)):
        J[f"elbow.{s}"] = Vector(fp.two_bone(J[f"shoulder.{s}"], wrist, UPPER, FORE, pole))
        J[f"wrist.{s}"], J[f"hand_end.{s}"] = Vector(wrist), Vector(np.array(wrist) + way * 0.095)
    return J


# ---- the smith's badge ---------------------------------------------------------------------------------------------------------------------
ANVIL = [(-0.47, 0.30), (0.20, 0.30), (0.32, 0.29), (0.58, 0.21), (0.44, 0.12), (0.24, 0.05), (0.13, -0.05), (0.14, -0.15), (0.27, -0.22), (0.31, -0.34), (-0.31, -0.34), (-0.27, -0.22), (-0.14, -0.15),
         (-0.13, -0.05), (-0.22, 0.06), (-0.40, 0.10), (-0.47, 0.13)]
SPARKS = [(-0.24, 0.50, 0.075), (0.02, 0.62, 0.105), (0.28, 0.50, 0.075)]


def lozenge(x, z, r):
    return [(x + r * 0.62, z), (x, z + r), (x - r * 0.62, z), (x, z - r)]


def badge(d, X, Y, u, v, w, k=1.0, grow=0.0):
    """Paint the anvil and its three sparks, w wide (a fraction of the picture's width), its middle at (u, v); k: the picture's width over its height."""
    for pts in [ANVIL] + [lozenge(*q) for q in SPARKS]:
        c = np.mean(pts, axis=0)
        d.polygon([(X(u + w * (c[0] + (x - c[0]) * (1 + grow) + 0.0)), Y(v + w * k * (c[1] + (z - c[1]) * (1 + grow)))) for x, z in pts], fill=255)


def cloth_sheet(n, m, wide, tall, badge_w, badge_z, folds, seed=3):
    """Crimson cloth wide x tall metres: folds in shade, a gold border with a row of hammer marks at the hem, the badge."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    a, b = np.minimum(U, 1 - U) * wide, W * tall             # metres from the sides and from the hem
    p.lay(0.42 * np.clip((np.cos(U * 2 * math.pi * folds) - 0.30) / 0.6, 0, 1), "#4F1319")
    p.lay(0.45 * step(-W, -0.30, 0.0), "#4A1218")            # darker (and dustier) toward the hem
    line = lambda d, at, w: np.clip((w - np.abs(d - at)) * n / wide / 2 + 0.5, 0, 1)      # noqa: E731
    k = wide / 0.62                                          # one design for cape and tabard
    e, f = 0.030 * k, 0.092 * k
    for q, w in ((e, 0.0052 * k), (e + 0.016 * k, 0.0022 * k)):
        p.lay(np.maximum(line(a, q, w) * (b > q), line(b, q, w) * (a > q)), "#D0A044")
    p.lay(line(b, f, 0.0030 * k) * (a > e + 0.016 * k), "#D0A044")
    count = max(3, round((wide - 2 * e) / (0.052 * k)))

    def marks(d, X, Y):
        for i in range(count):
            u = (e + 0.016 * k + (wide - 2 * e - 0.032 * k) * (i + 0.5) / count) / wide
            z = (e + 0.016 * k + f) / 2 / tall
            r = 0.013 * k
            for x0, z0, x1, z1 in ((-1.0, 0.25, 1.0, 1.0), (-0.28, -1.05, 0.28, 0.3)):   # a hammer, head up
                d.rectangle([X(u + r * x0 / wide), Y(z + r * z1 / tall), X(u + r * x1 / wide), Y(z + r * z0 / tall)], fill=255)
    p.draw(marks, "#D0A044")
    p.draw(lambda d, X, Y: badge(d, X, Y, 0.5 - 0.02, badge_z, badge_w, wide / tall, 0.14), "#4A1218", blur=1.5)
    p.draw(lambda d, X, Y: badge(d, X, Y, 0.5 - 0.02, badge_z, badge_w, wide / tall), "#D9AC50")
    p.a[-1, 0] = 0
    return p


def shield_sheet(n=1024):
    """Planks, two crimson quarters worn at the edges, gold lines."""
    p, rng = ap.Picture(n, n), np.random.default_rng(8)
    U, W = p.grid()
    x, z = (U - 0.5) * 2, (W - 0.5) * 2
    r = np.hypot(x, z)
    planks = 7
    i = np.floor((x + 1) / 2 * planks)
    tone = rng.uniform(-1, 1, planks + 1)[i.astype(int).clip(0, planks)]
    grain = sum(np.sin(z * f + 3.1 * i * f + 2.5 * np.sin(x * 9 + i) + a * np.sin(x * planks * math.pi)) for f, a in ((3.0, 5.0), (7.0, 8.0), (13.0, 13.0))) / 3
    p.lay(np.clip(0.30 * np.maximum(0, tone) + 0.20 * np.clip(grain, 0, 1), 0, 1), "#4B2F1C")
    p.lay(np.clip(0.25 * np.maximum(0, -tone) + 0.15 * np.clip(-grain, 0, 1), 0, 1), "#B5814F")
    seam = np.abs(((x + 1) / 2 * planks) % 1.0 - 0.5)
    red = (x * z > 0) & (r < 0.885)
    edge = np.minimum(np.abs(x), np.abs(z))
    worn = np.sin(z * 31 + 4 * np.sin(x * 17)) * np.sin(x * 43 + 3 * np.sin(z * 23)) + 0.5 * np.sin(z * 90 + x * 60)
    p.lay(red * np.clip((edge - 0.012 - 0.012 * worn) * 60, 0, 1) * np.clip(1.15 - 0.55 * step(worn * r, 0.75, 1.1), 0, 1), "#9B2A2C")
    p.lay(red * 0.35 * np.clip(-grain * 2 - 0.4, 0, 1), "#5E171B")
    p.lay(np.clip((0.007 - np.abs(r - 0.885)) * n / 3, 0, 1), "#D0A044")
    p.lay(np.clip((seam - 0.485) * 90, 0, 1), "#2B1A10")
    for _ in range(26):                                      # old blows
        a, b = rng.uniform(-0.8, 0.8, 2)
        q, ln = rng.uniform(-0.9, 0.9), rng.uniform(0.04, 0.16)
        p.draw(lambda d, X, Y: d.line([X(0.5 + a / 2), Y(0.5 + b / 2), X(0.5 + (a + ln * math.cos(q)) / 2), Y(0.5 + (b + ln * math.sin(q)) / 2)], fill=200, width=int(rng.integers(3, 8))), "#C79A66" if rng.random() < 0.5 else "#3A2416")
    p.a[-1, 0] = 0
    return p


# ---- body --------------------------------------------------------------------------------------------------------------------------------------
def figure(J):
    """A smith's build: a barrel of a chest, heavy shoulders and legs."""
    torso = blend(0.055, egg((0, 0.008, 1.315), (0.200, 0.138, 0.165)), egg((0, 0.004, 1.130), (0.160, 0.122, 0.140)), egg((0, 0.010, 0.965), (0.172, 0.134, 0.120)),
                  mirrored(egg((0.085, -0.070, 1.345), (0.100, 0.060, 0.075))), mirrored(egg((0.090, 0.066, 1.345), (0.100, 0.064, 0.110))), mirrored(egg((0.075, 0.062, 0.930), (0.085, 0.080, 0.085))),
                  mirrored(tube([(0.035, 0.026, 1.520, 0.046), (0.115, 0.014, 1.482, 0.052), (0.205, 0.004, 1.440, 0.062)])))

    def arm(s, sx):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        lp = lambda a, b, t, r: (*(a + (b - a) * t), r)                              # noqa: E731
        return tube([lp(sh, el, 0.0, 0.0700), lp(sh, el, 0.35, 0.0660), lp(sh, el, 0.75, 0.0560), lp(sh, el, 1.0, 0.0520), lp(el, wr, 0.25, 0.0570), lp(el, wr, 0.7, 0.0440), lp(el, wr, 1.02, 0.0360)])

    def leg(s, sx):
        x = lambda v: v * sx                                                          # noqa: E731
        return blend(0.02, tube([(x(0.104), 0.006, 0.920, 0.106), (x(0.116), -0.002, 0.760, 0.0960), (x(0.128), -0.012, 0.600, 0.0740), (x(0.135), -0.016, 0.505, 0.0650), (x(0.137), -0.004, 0.430, 0.0620),
                                 (x(0.141), 0.008, 0.330, 0.0610), (x(0.145), 0.016, 0.200, 0.0470), (x(0.148), 0.020, 0.105, 0.0430)]), egg((x(0.139), 0.028, 0.365), (0.058, 0.052, 0.100)))
    return ap.Figure(J, torso, arm, leg, k=0.040)


BOX = lambda x, y0, y1, z0, z1: ((-x, y0, z0), (x, y1, z1))                           # noqa: E731


def around(fig):
    """The fields the armour lies on."""
    keel = lambda P: 0.0110 * np.exp(-(np.hypot(P[:, 0], 0.006) - 0.006) / 0.020) * step(-P[:, 1], 0.03, 0.08) * step(P[:, 2], 1.04, 1.16)       # noqa: E731
    shell = blend(0.05, ap.grow(fig.torso, 0.026), egg((0, -0.006, 1.318), (0.232, 0.176, 0.176)), egg((0, 0.000, 1.150), (0.186, 0.152, 0.140)))
    return dict(cuirass=lambda P: shell(P) - keel(P), padding=blend(0.030, ap.grow(fig.torso, 0.012), *(ap.grow(a, 0.011) for a in fig.arms.values())))


# ---- head --------------------------------------------------------------------------------------------------------------------------------------
EYES = dict(x=0.150, z=-0.018, w=0.080, up=0.036, low=0.022, tilt=0.004, gaze=0.0, iris=0.042, lash=0.013, wing=0.006,
            brow=[(0.050, 0.052), (0.110, 0.074), (0.180, 0.082), (0.250, 0.066)], brow_w=[0.030, 0.046, 0.040, 0.012])


def head_parts(M):
    c, h = np.array(HEAD_C), HEAD_H
    head = ip.Head(HEAD_C, h, (0, 0.022, 1.475), 0.066, fem=-0.25)
    s = lambda x, y, z: tuple(c + np.array((x, y, z)) * h)                            # noqa: E731
    r = lambda v: v * h                                                               # noqa: E731
    # a broad, broken nose, cheekbones, a heavy brow
    head.face = blend(r(0.035), head.face, egg(s(0, -0.415, -0.145), (r(0.052), r(0.056), r(0.042))), mirrored(egg(s(0.048, -0.385, -0.165), (r(0.034), r(0.040), r(0.028)))), mirrored(egg(s(0.200, -0.285, -0.115), (r(0.085), r(0.070), r(0.055)))),
                      mirrored(cone(s(0.055, -0.385, 0.082), s(0.215, -0.310, 0.085), r(0.036), r(0.026))))
    head.field = blend(r(0.07), head.face, head.field)
    o = head.skin(M["skin"], 1.470, 4.8, tris=4200)
    o["texel"], o["least"] = 2.0, 0.65
    bm = bmesh.new()                                         # what the helmet covers
    bm.from_mesh(o.data)
    P = lambda f: (np.array(f.calc_center_median()) - c) / h                          # noqa: E731
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (lambda p: p[2] > 0.27 or p[1] > 0.02 and p[2] > -0.25)(P(f))], context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    cut = [(-0.262, 0.045), (-0.235, -0.030), (-0.222, -0.105), (-0.190, -0.190)]                     # an old cut across the cheek
    fp.complexion(head, o, M["skin"], [(0.215, -0.165, 0.095, 0.080, "#B4452E", 0.42), (0, -0.150, 0.070, 0.055, "#B5402A", 0.45), (0.150, -0.078, 0.095, 0.026, "#7C3F30", 0.40), (0.155, 0.045, 0.120, 0.042, "#84452F", 0.34),
                                        (0, 0.060, 0.030, 0.060, "#8A4A34", 0.30), (0, -0.330, 0.200, 0.060, "#7E4430", 0.30)],
                  [(cut, 0.013, "#E9B79A", 1.2), ([(q + 0.007, z) for q, z in cut], 0.005, "#9A4A38", 1.0)]
                  + [([(sx * 0.262, -0.010 + dz), (sx * 0.300, -0.012 + 2.1 * dz)], 0.005, "#8C4C38", 1.0) for sx in (-1, 1) for dz in (0.012, 0.0, -0.014)])
    parts = [(o, "skinned")] + ip.eyes(head, M, EYES)
    parts += ip.lips(head, M["lip"], M["lip_dark"], w=0.070, up=0.011, low=0.020)
    return head, parts


def whiskers(head, M):
    """Brows, a moustache in two sweeps, a full beard gathered below the chin in a brass ring."""
    h, c = head.h, np.array(head.c)
    parts = []
    add = lambda o, bone="head": parts.append((o, bone))                             # noqa: E731
    axis = c + np.array([0, 0.06, 0]) * h
    away = lambda P, up=0.0: unit_rows((P - axis) * (1, 1, 0) + np.array([0, 0, up * h]))        # noqa: E731
    for sx in (-1, 1):
        for i, (a, b, w) in enumerate((((0.050, 0.046), (0.170, 0.108), 0.046), ((0.095, 0.060), (0.225, 0.094), 0.044), ((0.150, 0.074), (0.285, 0.050), 0.036))):
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.016)
            P = head.at([sx * a[0], sx * m[0], sx * b[0]], [a[1], m[1], b[1]], 0.0025)
            P[1] += (0, -0.0045, 0)
            P = ip.smooth(P, 8)
            add(ip.clump(f"brow_hair{sx}{i}", P, away(P, 0.12), [0.4 * w * h, w * h, 0.8 * w * h, 0.0], [0.004, 0.0065, 0.005, 0.0], M["beard"], across=4))
    # the mass under the locks
    s = lambda x, y, z: tuple(c + np.array((x, y, z)) * h)                            # noqa: E731
    r = lambda v: v * h                                                               # noqa: E731
    mass = blend(r(0.09), mirrored(tube([(*s(0.300, -0.020, -0.120), r(0.040)), (*s(0.275, -0.110, -0.290), r(0.070)), (*s(0.180, -0.230, -0.420), r(0.095)), (*s(0.060, -0.300, -0.500), r(0.115))])), egg(s(0, -0.315, -0.560), (r(0.150), r(0.105), r(0.170))))
    mass = carve(mass, egg(s(0, -0.420, -0.275), (r(0.115), r(0.110), r(0.052))), r(0.03))
    o = ap.sdf.mesh("beard_mass", mass, s(-0.45, -0.55, -0.85), s(0.45, 0.20, 0.0), 0.0060, M["beard"], tris=800)
    add(o)
    ring = c + np.array([0, -0.345, -0.770]) * h
    rng = np.random.default_rng(2)
    skin = lambda P: np.minimum(mass(P), head.field(P))                               # noqa: E731
    for layer, (n, wide, z0, z1, low, off) in enumerate(((13, 80, -0.420, -0.330, -0.760, 0.002), (12, 62, -0.355, -0.250, -0.690, 0.006), (11, 46, -0.285, -0.150, -0.600, 0.010))):
        for i in range(n):
            q = 2 * (i + 0.5) / n - 1
            if layer == 2 and abs(q) < 0.62 or layer == 1 and abs(q) < 0.30:         # (here is the mouth)
                continue
            a = math.radians(wide) * q                       # round the jaw, from ear to ear
            d = np.array([math.sin(a), -math.cos(a), 0.0])
            z = z0 + (z1 - z0) * abs(q) ** 1.5
            top, ok = ap.sdf.cast(skin, [axis + d * h + (0, 0, z * h)], -d, reach=h)
            if not ok[0]:
                continue
            top = top[0]
            end = ring + (d[0] * (0.030 + 0.045 * abs(q)) , -0.012 * (1 - abs(q)) + 0.050 * abs(q) ** 1.5, 0.016 + (0.770 + low) * h + 0.085 * h * abs(q) ** 1.4 + rng.uniform(-0.008, 0.008))
            down = top * 0.72 + end * 0.28 + d * 0.010
            down[2] = top[2] * 0.62 + end[2] * 0.38
            P = ip.smooth([top - d * 0.003 + (0, 0, 0.004), top + d * 0.005 - (0, 0, 0.010), down, 0.35 * down + 0.65 * end + d * 0.008, end], 11)
            P[1:] = ip.push_out(skin, P[1:], off)
            w = (0.125 + rng.uniform(-0.012, 0.018)) * h
            add(ip.clump(f"beard{layer}{i}", P, away(P), [0.35 * w, 0.8 * w, w, 0.9 * w, 0.55 * w, 0.0], [0.006, 0.011, 0.013, 0.011, 0.007, 0.0], M["beard_lit" if (layer == 1) ^ (i % 3 == 1) else "beard"], across=4))
    for i in range(7):                                       # down the middle, through the ring, a tuft below it
        a = 2 * math.pi * i / 7
        k = np.array([math.cos(a), 0.75 * math.sin(a), 0.0])
        P = ip.smooth([c + np.array([0.09 * k[0], -0.33 + 0.045 * k[1], -0.52]) * h, c + np.array([0.075 * k[0], -0.350 + 0.05 * k[1], -0.66]) * h, ring + k * 0.0125, ring + k * 0.0190 - (0, 0, 0.030), ring + k * 0.0060 - (0, 0, 0.066)], 12)
        add(ip.clump(f"beard_tail{i}", P, np.array([unit(k + (0, 0, 0.01))] * len(P)), [0.026, 0.026, 0.014, 0.020, 0.0], [0.010, 0.010, 0.007, 0.009, 0.0], M["beard_lit" if i % 2 else "beard"], across=4))
    add(lathe("beard_ring", [(-0.0140, 0.0170), (-0.0130, 0.0205), (-0.0090, 0.0205), (-0.0080, 0.0185), (0.0080, 0.0185), (0.0090, 0.0205), (0.0130, 0.0205), (0.0140, 0.0170)], Vector(ring), M["brass"], n=ip.fewer(20, 10)))
    for i, x in enumerate((-0.034, 0.034, 0.0)):             # under the lip
        P = ip.smooth(ip.push_out(skin, np.concatenate([head.at([x, x * 1.1], [-0.318, -0.372], 0.001), [ring + (x * 0.5 * h, -0.010, 0.26 * h), ring + (x * 0.2 * h, -0.006, 0.12 * h)]]), 0.004), 9)
        add(ip.clump(f"lip_tuft{i}", P, away(P), [0.030 * h, 0.075 * h, 0.085 * h, 0.05 * h, 0.0], [0.003, 0.008, 0.010, 0.007, 0.0], M["beard_lit" if i == 2 else "beard"], across=4))
    for sx in (-1, 1):                                       # moustache
        for i, (pts, w) in enumerate((([(0.012, -0.232), (0.090, -0.248), (0.165, -0.330), (0.205, -0.450), (0.190, -0.540)], 0.078), ([(0.014, -0.218), (0.085, -0.220), (0.170, -0.280), (0.235, -0.390)], 0.060))):
            P = head.at([sx * x for x, _ in pts], [max(z, -0.40) for _, z in pts], 0.006)
            P[:, 2] = c[2] + np.array([z for _, z in pts]) * h
            P[:, 1] = np.minimum(P[:, 1], np.interp(P[:, 2], [c[2] - 0.56 * h, c[2] - 0.30 * h, c[2]], [c[1] - 0.415 * h, c[1] - 0.395 * h, 0])) - 0.004 * i
            P = ip.smooth(P, 12)
            add(ip.clump(f"moustache{sx}{i}", P, away(P, 0.05), [0.5 * w * h, w * h, w * h, 0.7 * w * h, 0.0], [0.006, 0.011, 0.012, 0.008, 0.0], M["beard_lit" if i else "beard"], across=5))
    return parts


def unit_rows(V):
    return V / np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9)


def helmet(head, M):
    """An open-faced helmet: bowl, cheek guards, nape flaring out, brass round the face, a crest of red horsehair, mail at the neck."""
    h, c = head.h, np.array(head.c)
    parts = []
    add = lambda o, bone="head": parts.append((o, bone))                             # noqa: E731
    s = lambda x, y, z: tuple(c + np.array((x, y, z)) * h)                            # noqa: E731
    flare = lambda P: 0.020 * step(-P[:, 2], -(c[2] - 0.12 * h), -(c[2] - 0.36 * h)) * step(P[:, 1], c[1] + 0.05 * h, c[1] + 0.40 * h)        # noqa: E731
    bowl_ = blend(0.030, egg(s(0, 0.050, 0.130), (0.412 * h, 0.500 * h, 0.440 * h)), egg(s(0, 0.030, -0.110), (0.392 * h, 0.462 * h, 0.480 * h)))
    f = lambda P: bowl_(P) - flare(P) - 0.0050 * np.exp(-(P[:, 0] / 0.0070) ** 2) * step(P[:, 2], c[2] + 0.18 * h, c[2] + 0.30 * h)          # noqa: E731
    az = lambda P: np.degrees(np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - c[1])))         # noqa: E731  (0 in front)
    brow, side = 0.155, 47.0

    def low(a):                                              # the lower edge: cheek guards come down to the jaw, the nape to the neck
        return np.interp(a, [side, 60, 78, 95, 115, 145, 180], [-0.330, -0.395, -0.350, -0.215, -0.185, -0.300, -0.335])

    def keep(P):
        a, z = az(P), (P[:, 2] - c[2]) / h
        return (z > low(a)) & ~((a < side + 5.0 * step(-z, 0.0, 0.30)) & (z < brow))
    o = ap.sdf.mesh("helmet", f, s(-0.60, -0.70, -0.60), s(0.60, 0.80, 0.70), 0.0052, M["steel"], keep=keep, tris=2700)
    edge = o
    o.data.materials.append(M["inner"])
    n, close = len(o.data.vertices), ap.near_edge(o, 2) if bc.DETAIL == 1 else None
    m = bc.solidify(o, 0.0050)
    m.offset, m.material_offset, m.material_offset_rim = -1, 1, 0
    bc.apply_modifiers(o)
    ap.unline(o, n, close)
    bc.shade(o, True, 45)
    add(edge)
    out = lambda a, z: ap.sdf.cast(f, [np.array([c[0] + math.sin(math.radians(a)) * h, c[1] - math.cos(math.radians(a)) * h, c[2] + z * h])], (-math.sin(math.radians(a)), math.cos(math.radians(a)), 0), reach=h)[0][0]       # noqa: E731
    # brass round the face, over the brow and along the lower edge
    face = [out(-side - 5.0 * step(np.array([-z]), 0.0, 0.30)[0], z) for z in np.linspace(-0.335, brow - 0.02, 9)] + [out(a, brow + 0.012 * math.cos(math.radians(a) * 1.9)) for a in np.linspace(-side + 2, side - 2, 17)] \
        + [out(side + 5.0 * step(np.array([-z]), 0.0, 0.30)[0], z) for z in np.linspace(brow - 0.02, -0.335, 9)]
    add(rope("face_edge", ap.sdf.snap(f, np.array(face), 0.0010), 0.0052, M["brass"]))
    under = [out(a, float(low(abs((a + 180) % 360 - 180)))) for a in np.linspace(side + 4, 360 - side - 4, 52)]
    add(rope("helmet_edge", ap.sdf.snap(f, np.array(under), 0.0008), 0.0046, M["brass"]))
    band = np.array([out(a, brow + 0.075 + 0.012 * math.cos(math.radians(a) * 1.0)) for a in np.linspace(0, 360, 61)])
    add(ip.band("brow_band", f, band, 0.022, M["brass"], lift=0.0012, thick=0.0034, across=3, closed=True))
    for i in range(16):
        q = band[int(round((i + 0.5) * 60 / 16))]
        add(stud(f"brow_rivet{i}", q + ap.sdf.normals(f, q[None])[0] * 0.0042, 0.0046, M["steel"], ap.sdf.normals(f, q[None])[0], 0.6))
    # nasal: a blade of steel from the brow down over the nose
    P = np.array([out(0, z) for z in (0.225, 0.150)] + [np.array(s(0, -0.470, 0.060)), np.array(s(0, -0.505, -0.030)), np.array(s(0, -0.508, -0.095))])
    P[:, 1] -= 0.0045
    P = ip.smooth(P, 12)
    q = np.linspace(0, 1, 13)
    w = np.interp(q, [0, 0.25, 0.7, 0.92, 1.0], [0.017, 0.0105, 0.0085, 0.0125, 0.0060])
    rows = [[(x * w[i], P[i][1] - 0.0050 * (1 - abs(x)) + 0.0028 * abs(x), P[i][2]) for x in (-1, -0.45, 0, 0.45, 1)] for i in range(13)]
    o = ip.grid_mesh("nasal", rows, M["steel"])
    if o.data.polygons[0].normal.y > 0:
        o.data.flip_normals()
    bc.solidify(o, 0.0040).offset = -1
    bc.apply_modifiers(o)
    bc.shade(o, True, 40)
    add(o)
    for i in (0, 2):
        add(stud(f"nasal_rivet{i}", P[i] - (0, 0.0050, 0), 0.0045, M["brass"], (0, -1, 0), 0.6))
    for sx in (-1, 1):                                       # a roundel at the hinge of each cheek guard
        q = out(sx * 88, -0.015)
        n = ap.sdf.normals(f, q[None])[0]
        o = lathe(f"hinge{sx}", [(-0.004, 0.0200), (0.0025, 0.0205), (0.0040, 0.0180), (0.0030, 0.0140), (0.0055, 0.0110), (0.0080, 0.0070), (0.0092, 0.0008)], Vector((0, 0, 0)), M["brass"], n=ip.fewer(22, 10))
        o.data.transform(Matrix.Translation(Vector(q)) @ Vector((0, 0, 1)).rotation_difference(Vector(n)).to_matrix().to_4x4())
        add(o)
    # the crest: a brass keel over the bowl with horsehair standing in it, the end of it a tail
    arc = [out(0, 0.300)]
    for t in np.linspace(38, 172, 15):                       # degrees, from the front over the top to the back
        d = np.array([0, -math.cos(math.radians(t)), math.sin(math.radians(t))])
        o_ = np.array(s(0, 0.050, 0.110))
        arc.append(ap.sdf.cast(f, [o_ + d * h], -d, reach=h)[0][0])
    arc = ip.smooth(np.array(arc[1:]), 40)
    T = np.gradient(arc, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.stack([0 * T[:, 0], -T[:, 2], T[:, 1]], axis=1)
    N *= np.sign((N * (arc - np.array(s(0, 0.05, 0.05)))).sum(1))[:, None]
    rows = [[tuple(p + n * a + np.array([b, 0, 0])) for a, b in ((-0.002, -0.0125), (0.0090, -0.0110), (0.0155, -0.0075), (0.0155, 0.0075), (0.0090, 0.0110), (-0.002, 0.0125))] for p, n in zip(*ip.thin_out(arc, N, least=9))]
    o = ip.grid_mesh("crest_keel", rows, M["brass"])
    ap.facing(o, s(0, 0.05, 0.05))
    bc.shade(o, True, 40)
    add(o)
    rng = np.random.default_rng(6)
    tail = bc.spring("hairCrest", [arc[34], arc[34] + (0, 0.075, -0.015), arc[34] + (0, 0.120, -0.085), arc[34] + (0, 0.135, -0.180)], "head")
    for i in range(19):
        k = i / 18
        j = min(39, int(1 + 38 * k))
        p, n, t = arc[j], N[j], T[j]
        tall = 0.062 + 0.030 * math.sin(math.pi * min(1.0, 0.25 + 0.80 * k))
        for l, x in enumerate((-0.0060, 0.0, 0.0060)):
            u = unit(n + t * (0.22 + 0.55 * k) + np.array([x * 9, 0, 0]))
            P = [p + n * 0.012 + (x, 0, 0), p + n * 0.012 + (x, 0, 0) + u * 0.45 * tall, p + (x, 0, 0) + u * tall * 0.85 + t * tall * 0.22, p + u * tall * (1.0 + rng.uniform(-0.08, 0.10)) + t * tall * 0.55 + (x * 1.5, 0, 0)]
            if k > 0.80:
                f_ = (k - 0.80) / 0.20
                P += [P[-1] + np.array([x * 1.2, 0.052, -0.050]) * (0.4 + 0.6 * f_), P[-1] + np.array([x * 1.5, 0.070, -0.140 - 0.020 * l]) * (0.4 + 0.6 * f_)]
            P = ip.smooth(P, 7 if k <= 0.80 else 12)
            out_ = np.array([np.array([1.0 if x >= 0 else -1.0, 0, 0]) * (1 if x else 0) + (np.cross(t, (1, 0, 0)) * 0 + n if not x else n * 0.25)] * len(P))
            add(ip.clump(f"crest{i}{l}", P, unit_rows(out_), [0.016, 0.026, 0.028, 0.020, 0.0], [0.006, 0.010, 0.010, 0.007, 0.0], M["crest"] if (i + l) % 4 else M["crimson"], across=3), tail if k > 0.80 else "head")
    # mail hanging from the nape round the neck
    n, m = ip.fewer(40, 20), ip.fewer(7, 3)
    rows = []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            a = 68 + (360 - 136) * i / n
            b = math.radians(a)
            top = out(a, float(low(abs((a + 180) % 360 - 180))) + 0.05)
            foot = np.array([0.128 * math.sin(b), 0.012 - 0.116 * math.cos(b), 1.480 + 0.012 * math.cos(b)])
            q = top * (0.955, 0.955, 1) * (1 - k) + foot * k
            row.append(q - (0, 0, 0.006 * math.sin(i * 2.1) * k))
        rows.append(row)
    o = facing(ip.grid_mesh("aventail", rows, M["mail"]), (0.0, 0.01))
    Q = ap.sdf.points(o)
    up = step(Q[:, 2], 1.485, 1.600)
    ap.sdf.skin(o, {"head": up, "neck": (1 - up) * 0.45, "chest": (1 - up) * 0.55})
    parts.append((o, "skinned"))
    return parts


# ---- armour of the body ------------------------------------------------------------------------------------------------------------------------
def trunk(J, fig, F, M):
    """Quilted coat, cuirass with the badge, gorget, belt, lames and tassets, a skirt of mail."""
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    cuir, pad = F["cuirass"], F["padding"]
    J_ = {k: np.array(v) for k, v in J.items()}

    def sleeves(P):
        ok = (np.abs(P[:, 0]) > 0.150) & (P[:, 2] > 0.9)
        for s in "LR":
            el, wr = J_[f"elbow.{s}"], J_[f"wrist.{s}"]
            ok &= ~((P[:, 0] * (1 if s == "L" else -1) > 0) & ((P - el) @ (wr - el) / ((wr - el) @ (wr - el)) > 0.80))
        return ok
    add(fig.shell("sleeves", pad, ((-0.55, -0.26, 0.98), (0.55, 0.20, 1.56)), M["quilt"], keep=sleeves, step_mm=7.0, tris=2100, hand=False))

    def plates(P):
        hole = ((P[:, 1] - 0.004) / 0.112) ** 2 + ((P[:, 2] - 1.405) / 0.125) ** 2 < 1
        neck = (np.hypot(P[:, 0] / 0.112, (P[:, 1] - 0.008) / 0.104) < 1) & (P[:, 2] > 1.38)
        return (P[:, 2] > 1.070) & ~(hole & (np.abs(P[:, 0]) > 0.150)) & ~neck
    add(fig.shell("cuirass", cuir, BOX(0.30, -0.27, 0.27, 1.03, 1.56), M["steel"], keep=plates, step_mm=6.0, tris=3400, wall=0.005, rim=M["brass"], hand=False))
    # a second plate over the belly, drawn up to a point in the middle
    over = ap.grow(cuir, 0.0065)
    top = lambda x: 1.190 + 0.085 * np.exp(-np.abs(x) / 0.045) - 0.020 * step(np.abs(x), 0.10, 0.19)          # noqa: E731
    add(fig.shell("belly_plate", over, BOX(0.30, -0.27, 0.05, 1.03, 1.32), M["steel"], keep=lambda P: (P[:, 2] > 1.066) & (P[:, 2] < top(P[:, 0])) & (P[:, 1] < -0.02), step_mm=6.0, tris=1000, wall=0.0045, rim=M["brass"], hand=False))
    ang = np.radians(np.linspace(-90, 90, 41))
    edge = np.array([ap.sdf.cast(over, [(0.4 * math.sin(a) * 0.98, -0.4 * math.cos(a) - 0.02, float(top(0.19 * math.sin(a))))], (-math.sin(a), math.cos(a), 0), reach=0.4)[0][0] for a in ang])
    edge = edge[(edge[:, 1] < -0.022)]
    add(fig.skin(rope("belly_edge", ap.sdf.snap(over, edge, 0.0010), 0.0048, M["brass"]), False))
    for sx in (-1, 1):
        for i, x in enumerate((0.060, 0.115, 0.160)):
            q = ap.sdf.cast(over, [(sx * x, -0.4, float(top(x)) - 0.020)], (0, 1, 0))[0][0]
            nn = ap.sdf.normals(over, q[None])[0]
            add(fig.skin(stud(f"belly_rivet{sx}{i}", q, 0.0062, M["brass"], nn, 0.7), False))
    # the badge on the breast
    k, z0 = 0.150, 1.352
    flat = lambda P: (P[:, 0] + 0.006, P[:, 2] - z0)                                  # noqa: E731
    lo, hi = (-0.12, -0.26, 1.27), (0.12, -0.12, 1.47)
    add(fig.skin(relief("badge", cuir, polygon([(k * x, k * z) for x, z in ANVIL]), flat, (lo, hi), M["brass"], lift=0.0055, tris=1300), False))
    for i, q in enumerate(SPARKS):
        add(fig.skin(relief(f"badge_spark{i}", cuir, polygon([(k * x, k * z) for x, z in lozenge(*q)]), flat, (lo, hi), M["ember"], lift=0.0050, step_mm=1.8, tris=160), False))
    # straps and buckles where front and back plate meet
    for sx in (-1, 1):
        for i, z in enumerate((1.115, 1.215)):
            ring = np.array([ap.sdf.cast(cuir, [(sx * 0.4 * math.cos(a), 0.4 * math.sin(a), z)], (-sx * math.cos(a), -math.sin(a), 0), reach=0.4)[0][0] for a in np.radians(np.linspace(-24, 30, 9))])
            add(fig.skin(ip.band(f"side_strap{sx}{i}", cuir, ring, 0.022, M["leather"], lift=0.0075, thick=0.0040, across=3), False))
            nn = ap.sdf.normals(cuir, ring[4][None])[0]
            b = rounded_box(f"side_buckle{sx}{i}", Vector(ring[4] + nn * 0.0125), (0.0035, 0.0140, 0.0150), M["brass"], 0.003, 2, rot=(0, 0, math.atan2(nn[1], nn[0])))
            add(fig.skin(b, False))
    # gorget
    n, m = ip.fewer(40, 20), ip.fewer(5, 3)
    rows, prof = [], [(1.440, 0.150), (1.466, 0.140), (1.486, 0.124), (1.506, 0.112), (1.524, 0.110), (1.534, 0.114)]
    for z, r in (prof if m > 3 else prof[::2] + prof[-1:]):
        rows.append([(1.06 * r * math.cos(a), 0.008 + r * 0.98 * math.sin(a), z - 0.020 * max(0.0, -math.sin(a)) ** 2 * (1 if z > 1.47 else 1.6)) for a in (2 * math.pi * i / n for i in range(n))])
    o = facing(ip.grid_mesh("gorget", rows, M["steel"], closed=True), (0.0, 0.008))
    lined(o, 0.0050, M["inner"], M["brass"], plate=True)
    add(fp.shares(o, chest=0.85, neck=0.15))
    add(fp.shares(rope("gorget_edge", rows[-1], 0.0058, M["brass"], closed=True), chest=0.85, neck=0.15))

    # lames below the waist, tassets over the thighs
    for i, (z0, z1, r0, r1) in enumerate(((0.985, 0.905, 0.196, 0.214), (1.040, 0.948, 0.184, 0.206), (1.088, 0.996, 0.176, 0.198))):
        rows = []
        for j in range(3):
            k = j / 2
            row = []
            for q in range(n):
                a = 2 * math.pi * q / n
                r = r0 + (r1 - r0) * k ** 1.3
                row.append((r * math.cos(a), 0.006 + r * 0.80 * math.sin(a), z0 + (z1 - z0) * k + 0.018 * k * (abs(math.cos(a)) - 0.5) - 0.014 * k * math.exp(-((a - 1.5 * math.pi) / 0.22) ** 2)))
            rows.append(row)
        o = facing(ip.grid_mesh(f"lame{i}", rows, M["steel"], closed=True), (0.0, 0.006))
        lined(o, 0.0045, M["inner"], M["brass"], plate=True)
        up = [0.0, 0.10, 0.35][i]
        add(fp.shares(o, hips=1 - up, spine=up) if up else o, "skinned" if up else "hips")
        o = rope(f"lame_edge{i}", np.array(rows[-1]), 0.0046, M["brass"], closed=True)
        add(fp.shares(o, hips=1 - up, spine=up) if up else o, "skinned" if up else "hips")
        for sx in (-1, 1):
            for a in (62, 118):
                a = math.radians(-a if sx > 0 else a)
                p = np.array([r1 * math.cos(a) * 1.0, 0.006 + r1 * 0.80 * math.sin(a), z1 + 0.026])
                o = stud(f"lame_rivet{i}{sx}{a:.1f}", p, 0.0058, M["brass"])
                add(fp.shares(o, hips=1 - up, spine=up) if up else o, "skinned" if up else "hips")
    for s, sx in (("L", 1), ("R", -1)):
        hip, kn = J_[f"hip.{s}"], J_[f"knee.{s}"]
        for i, (s0, s1, r0, r1, dip) in enumerate(((0.090, 0.185, 0.128, 0.134, 0.040), (0.015, 0.118, 0.134, 0.141, 0.030), (-0.035, 0.040, 0.140, 0.150, 0.018))):
            o, e = fp.arm_plate(f"tasset{s}{i}", hip + (0, 0.004, 0), kn - hip, (0.66 * sx, -0.75, 0.05), s0, s1, r0, r1, dip, M["steel"], M["inner"], M["brass"], spread=50, m=3, n=16, ridge=0.045)
            t = [0.72, 0.52, 0.34][i]
            add(fp.shares(o, **{f"thigh_{s}": t, "hips": 1 - t}))
            add(fp.shares(rope(f"tasset_edge{s}{i}", e, 0.0046, M["brass"]), **{f"thigh_{s}": t, "hips": 1 - t}))
            for q in (0.14, 0.86):
                add(fp.shares(stud(f"tasset_rivet{s}{i}{q}", e[int(q * (len(e) - 1))] - unit(kn - hip) * 0.018, 0.0056, M["brass"]), **{f"thigh_{s}": t, "hips": 1 - t}))
    # the skirt of mail under them
    n, m = ip.fewer(64, 28), ip.fewer(7, 4)
    rows = []
    for j in range(m + 1):
        k = j / m
        row = []
        for q in range(n):
            a = 2 * math.pi * q / n
            r = 0.176 + 0.052 * k + 0.0045 * k * math.sin(9 * a)
            tooth = 0.018 * abs(((q / n * 16) % 1.0) - 0.5) * 2
            row.append((r * 1.04 * math.cos(a), 0.008 + r * 0.82 * math.sin(a), 0.985 + (0.742 + tooth - 0.985) * k))
        rows.append(row)
    under = ap.grow(fig.lower, 0.010)
    rows = [ip.push_out(under, np.array(r), 0.006) for r in rows]
    o = facing(ip.grid_mesh("mail_skirt", rows, M["mail"], closed=True), (0.0, 0.008))
    lined(o, 0.0040, M["mail"], M["mail"], plate=True)
    add(fig.skin(o, False))
    # belt with its buckle, two pouches
    belt = lambda P: np.maximum(np.hypot(P[:, 0] / 0.192, (P[:, 1] - 0.004) / 0.158) - 1, 0 * P[:, 0] - 1) * 0.17                    # noqa: E731
    ring = np.array([(0.192 * math.cos(a), 0.004 + 0.158 * math.sin(a), 1.052 - 0.012 * max(0.0, -math.sin(a))) for a in np.linspace(math.pi / 2, 2.5 * math.pi, 45)])
    add(ip.band("belt", belt, ring, 0.044, M["leather"], lift=0.0015, thick=0.0065, across=4, closed=True), "hips")
    for dz in (-0.0185, 0.0185):
        add(rope(f"belt_line{dz}", ring * (1.045, 1.052, 1) + np.array([0, 0, dz]), 0.0026, M["brass"], closed=True, sides=5), "hips")
    b = np.array([0, 0.004 - 0.158 - 0.010, 1.040])
    turn_ = Matrix.Rotation(math.pi / 2, 4, "X")
    o = lathe("buckle", [(-0.008, 0.0440), (0.0030, 0.0460), (0.0060, 0.0430), (0.0050, 0.0360), (0.0030, 0.0340), (0.0030, 0.0220), (0.0065, 0.0205), (0.0070, 0.0165), (0.0045, 0.0150)], Vector((0, 0, 0)), M["brass"], n=ip.fewer(32, 14))
    o.data.transform(Matrix.Translation(Vector(b)) @ turn_)
    add(o, "hips")
    add(bc.ellipsoid("buckle_gem", Vector(b + (0, -0.004, 0)), (0.0155, 0.0085, 0.0155), M["ember"], ip.fewer(18, 8), ip.fewer(10, 5)), "hips")
    for i in range(8):
        a = 2 * math.pi * (i + 0.5) / 8
        add(stud(f"buckle_stud{i}", b + (0.0285 * math.cos(a), -0.0045, 0.0285 * math.sin(a)), 0.0042, M["steel"]), "hips")
    for i, a in enumerate((-152, 158, 22)):
        a = math.radians(a)
        d = np.array([math.cos(a), math.sin(a), 0])
        q = np.array([0.192 * d[0], 0.004 + 0.158 * d[1], 1.010]) + d * 0.030
        size = (0.026, 0.040, 0.042) if i < 2 else (0.022, 0.034, 0.036)
        add(rounded_box(f"pouch{i}", Vector(q), size, M["dark_leather"], 0.014, 3, rot=(0, 0, a), taper_bottom=1.08), "hips")
        add(rounded_box(f"pouch_flap{i}", Vector(q + d * 0.004 + (0, 0, 0.020)), (size[0] + 0.002, size[1] + 0.004, 0.024), M["leather"], 0.010, 3, rot=(0, 0, a)), "hips")
        add(stud(f"pouch_stud{i}", q + d * (size[0] + 0.006) + (0, 0, 0.004), 0.0062, M["brass"]), "hips")
    return parts


def mantle(F, M):
    """Fur round the back of the neck, over the top of the cape."""
    parts, rng = [], np.random.default_rng(4)
    spine = [(1.12 * 0.148 * math.sin(a), 0.008 + 0.150 * math.cos(a), 1.500 - 0.010 * (a / 1.9) ** 2) for a in np.linspace(-1.75, 1.75, 11)]
    roll = lambda P, f=tube([(*p, r) for p, r in zip(spine, np.interp(np.linspace(-1, 1, 11), [-1, -0.7, 0, 0.7, 1], [0.012, 0.028, 0.034, 0.028, 0.012]))]): f(P * (1, 1, 1))        # noqa: E731
    parts.append((ap.sdf.mesh("fur_roll", roll, (-0.24, -0.12, 1.42), (0.24, 0.24, 1.57), 0.0090, M["fur"], tris=700, rounds=2), "chest"))
    for layer, (n, r0, z0, ln) in enumerate(((19, 0.150, 1.480, 0.100), (18, 0.138, 1.512, 0.092), (16, 0.118, 1.526, 0.080))):
        for i in range(n):
            q = 2 * (i + 0.5) / n - 1
            a = math.radians(104) * q + rng.uniform(-0.05, 0.05)
            d, t = np.array([math.sin(a), math.cos(a), 0.0]), np.array([math.cos(a), -math.sin(a), 0.0])
            p = np.array([0, 0.008, z0 - 0.010 * q * q]) + d * (1.12, 1.0, 1) * r0
            k = ln * (1 + rng.uniform(-0.15, 0.18)) * (1 - 0.30 * abs(q) ** 3)
            side = t * rng.uniform(-0.28, 0.28) * k
            drop = (0.95, 0.55, 0.30)[layer]
            P = ip.smooth([p - d * 0.012, p + d * 0.26 * k + (0, 0, 0.10 * k), p + d * 0.50 * k + side * 0.35 + (0, 0, -0.30 * drop * k), p + d * (0.86 - 0.36 * drop) * k + side + (0, 0, -0.95 * drop * k)], 6)
            P = ip.push_out(F["cuirass"], P, 0.012)
            N = np.cross(unit_rows(np.gradient(P, axis=0)), t)
            N *= np.sign(N @ (d + (0, 0, 1)))[:, None]
            w = 0.064 + rng.uniform(-0.008, 0.010)
            parts.append((ip.clump(f"fur{layer}{i}", P, N, [0.7 * w, w, 0.85 * w, 0.5 * w, 0.0], [0.010, 0.015, 0.013, 0.008, 0.0], M["fur_lit" if (i + layer) % 3 == 0 else "fur"], across=3), "chest"))
    return parts


def cloths(J, F, M):
    """The cape on his back, the strip of cloth in front: both with the badge."""
    parts = []
    ip.painted([M["cape"]], cloth_sheet(1536, 1792, 0.62, 1.10, 0.40, 0.545, 5.0))
    ip.painted([M["crimson"]], cloth_sheet(512, 1280, 0.20, 0.56, 0.52, 0.46, 2.0))
    n, m = ip.fewer(48, 16), ip.fewer(22, 8)
    rows, pics = [], []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            u = 2 * i / n - 1
            z = 1.495 - 0.050 * abs(u) ** 2.2 + (0.345 - 1.495) * k + 0.030 * abs(u) ** 2 * k
            wide = 0.185 + 0.135 * k ** 0.9
            fold = (0.004 + 0.022 * k) * math.cos(u * math.pi * 5.0)
            y = 0.125 + 0.052 * step(np.array([k]), 0.0, 0.16)[0] + 0.105 * k - (0.030 + 0.085 * k) * u * u + fold
            row.append((u * wide, y, z))
            pics.append((0.002 + 0.996 * i / n, 0.998 - 0.996 * k))
        rows.append(row)
    rows = np.array(rows)
    for j in range(m + 1):
        rows[j] = ip.push_out(F["cuirass"], rows[j], 0.011)
    o = ip.grid_mesh("cape", rows, M["cape"])
    if sum(f.normal.y for f in o.data.polygons) < 0:
        o.data.flip_normals()
    ip.paint_at(o, np.array(pics), ip.widths(rows))
    lined(o, 0.0045, M["cape_in"], M["brass"])
    o["texel"] = 1.2
    names = []
    for i, u in enumerate((-0.92, -0.46, 0.0, 0.46, 0.92)):
        c = int(round((u + 1) / 2 * n))
        names.append(f"capeB{i}")
        bc.spring(names[-1], [rows[int(round(q * m))][c] for q in (0.14, 0.31, 0.48, 0.65, 0.82, 1.0)], "chest")
    parts.append((o, "spring:" + ",".join(names)))
    # the strip in front hangs from the belt over the lames
    n, m = ip.fewer(12, 6), ip.fewer(16, 7)
    rows, pics = [], []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            u = 2 * i / n - 1
            z = 1.030 - 0.585 * k - 0.030 * (1 - abs(u)) * k ** 3
            row.append((u * (0.082 + 0.022 * k), -0.158 - 0.030 * min(1.0, 3.2 * k) - 0.008 * k + 0.012 * u * u + 0.006 * k * math.cos(u * math.pi * 2), z))
            pics.append((0.004 + 0.992 * i / n, 0.996 - 0.992 * k))
        rows.append(row)
    o = ip.grid_mesh("tabard", rows, M["crimson"])
    if sum(f.normal.y for f in o.data.polygons) > 0:
        o.data.flip_normals()
    ip.paint_at(o, np.array(pics), ip.widths(rows))
    lined(o, 0.0045, M["cape_in"], M["brass"])
    o["texel"] = 1.3
    names = []
    for i, x in enumerate((-0.055, 0.055)):
        names.append(f"clothTab{i}")
        bc.spring(names[-1], [(x, -0.186, 0.925), (x, -0.190, 0.800), (x, -0.193, 0.670), (x, -0.196, 0.545), (x, -0.196, 0.435)], "hips")
    parts.append((o, "spring:" + ",".join(names)))
    return parts


# ---- armour of the limbs ---------------------------------------------------------------------------------------------------------------------------
def arms(J, fig, F, M):
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    J_ = {k: np.array(v) for k, v in J.items()}
    for s, sx in (("L", 1), ("R", -1)):
        sh, el, wr = (J_[f"{j}.{s}"] for j in ("shoulder", "elbow", "wrist"))
        d = unit(el - sh)
        up = {f"upper_arm_{s}": 0.62, f"shoulder_{s}": 0.38}
        # the great round shoulder plates
        u = unit((0.80 * sx, -0.02, 0.60))
        v = unit(np.array([0, 1.0, 0]) - u * u[1])
        w = np.cross(u, v)
        w *= np.sign(w[2])                                   # toward the neck, and up
        c = sh + (0.014 * sx, 0.002, -0.006)
        reach = lambda g: math.radians(94 - 17 * max(0.0, math.sin(g)) + 7 * max(0.0, -math.sin(g)))              # noqa: E731
        swell = lambda t, g: 0.0060 * math.exp(-((t - 0.60) / 0.035) ** 2) + 0.0040 * math.exp(-((t - 0.30) / 0.03) ** 2)         # noqa: E731
        o, e = fp.bowl(f"pauldron{s}", c, (u, v, w), (0.132, 0.164, 0.146), reach, M["steel"], M["inner"], M["brass"], raised=swell, m=13, n=38)
        o["texel"] = 1.3
        add(fp.shares(o, **up))
        add(fp.shares(rope(f"pauldron_edge{s}", e, 0.0086, M["brass"], closed=True, sides=8), **up))
        for i in range(14):
            g = 2 * math.pi * (i + 0.5) / 14
            th = reach(g) * 0.80
            p = c + u * 0.132 * math.cos(th) + (v * 0.164 * math.cos(g) + w * 0.146 * math.sin(g)) * math.sin(th)
            add(fp.shares(stud(f"pauldron_rivet{s}{i}", p, 0.0080, M["brass"], unit(p - c), 0.7), **up))
        o = lathe(f"pauldron_boss{s}", [(-0.006, 0.0400), (0.0030, 0.0420), (0.0070, 0.0385), (0.0060, 0.0310), (0.0100, 0.0265), (0.0190, 0.0170), (0.0225, 0.0010)], Vector((0, 0, 0)), M["brass"], n=ip.fewer(28, 12))
        o.data.transform(Matrix.Translation(Vector(c + u * 0.1315)) @ Vector((0, 0, 1)).rotation_difference(Vector(u)).to_matrix().to_4x4())
        add(fp.shares(o, **up))
        # a standing guard toward the neck
        rows = []
        n = ip.fewer(22, 10)
        for j in range(3):
            row = []
            for i in range(n + 1):
                q = 2 * i / n - 1
                g = 0.5 * math.pi + 0.95 * q
                th = math.radians(62)
                p = c + u * 0.132 * math.cos(th) + (v * 0.164 * math.cos(g) + w * 0.146 * math.sin(g)) * math.sin(th)
                row.append(p - unit(p - c) * 0.004 + (unit(p - c) * 0.6 + np.array([-0.18 * sx, 0, 0.72])) * 0.044 * (1 - abs(q) ** 2.4) * (j / 2))
            rows.append(row)
        o = facing(ip.grid_mesh(f"neck_guard{s}", rows, M["steel"]), tuple(c + u * 0.5))
        lined(o, 0.0050, M["steel"], M["brass"], plate=True)
        add(fp.shares(o, **up))
        add(fp.shares(rope(f"neck_guard_edge{s}", np.array(rows[-1]), 0.0052, M["brass"]), **up))
        # two lames below, round the upper arm
        out = unit(np.array([0.85 * sx, 0.05, 0.50]))
        for i, (s0, s1, r0, r1, dip, t) in enumerate(((0.118, 0.172, 0.088, 0.097, 0.018, 0.97), (0.070, 0.132, 0.098, 0.110, 0.018, 0.85))):
            o, e = fp.arm_plate(f"arm_lame{s}{i}", sh, d, out, s0, s1, r0, r1, dip, M["steel"], M["inner"], M["brass"], spread=122, m=3, n=22, ridge=0.03)
            w_ = {f"upper_arm_{s}": t, f"shoulder_{s}": 1 - t}
            add(fp.shares(o, **w_))
            add(fp.shares(rope(f"arm_lame_edge{s}{i}", e, 0.0050, M["brass"]), **w_))
        # elbow
        fd = unit(wr - el)
        point = unit(d - fd)                                 # the way the elbow points
        side = unit(np.cross(d, fd))
        o, e = fp.bowl(f"couter{s}", el + point * 0.004, (point, unit(np.cross(side, point)), side), (0.078, 0.082, 0.072), lambda g: math.radians(82), M["steel"], M["inner"], M["brass"], n=22, m=6, wall=0.0045,
                       raised=lambda t, g: 0.004 * math.exp(-((t - 0.55) / 0.06) ** 2))
        half = {f"upper_arm_{s}": 0.5, f"forearm_{s}": 0.5}
        add(fp.shares(o, **half))
        add(fp.shares(rope(f"couter_edge{s}", e, 0.0050, M["brass"], closed=True), **half))
        add(fp.shares(stud(f"couter_boss{s}", el + point * 0.080, 0.0140, M["brass"], point, 0.6), **half))
        # forearm plate and the flared cuff of the gauntlet
        fa = wr - el
        t = lambda P, el=el, fa=fa: (P - el) @ fa / (fa @ fa)                         # noqa: E731
        brace = lambda P, s=s, t=t: fig.arms[s](P) - 0.0190 - 0.0040 * step(-t(P), -0.45, -0.15)          # noqa: E731
        lo, hi = np.minimum(el, wr) - 0.12, np.maximum(el, wr) + 0.12
        add(fig.shell(f"vambrace{s}", brace, (lo, hi), M["steel"], keep=lambda P, t=t: (t(P) > 0.20) & (t(P) < 0.80), step_mm=5.5, tris=760, wall=0.0045, rim=M["brass"], hand=False))
        add(fig.skin(rope(f"vambrace_edge{s}", ap.round_limb(brace, el, wr, 0.21), 0.0050, M["brass"], closed=True), False))
        cuff = lambda P, s=s, t=t: fig.arms[s](P) - 0.0230 - 0.0230 * step(-t(P), -0.96, -0.52)          # noqa: E731
        add(fig.shell(f"cuff{s}", cuff, (lo, hi), M["steel"], keep=lambda P, t=t: (t(P) > 0.53) & (t(P) < 0.985), step_mm=5.5, tris=900, wall=0.0045, rim=M["brass"], hand=False))
        add(fig.skin(rope(f"cuff_edge{s}", ap.round_limb(cuff, el, wr, 0.54), 0.0058, M["brass"], closed=True), False))
        ring = ap.round_limb(cuff, el, wr, 0.88)
        add(fig.skin(ip.band(f"cuff_band{s}", cuff, ring, 0.0130, M["brass"], lift=0.0010, thick=0.0030, across=3, closed=True), False))
        for i in range(8):
            q = ap.round_limb(cuff, el, wr, 0.66)[int((i + 0.5) * 36 / 8)]
            add(fig.skin(stud(f"cuff_rivet{s}{i}", q, 0.0056, M["brass"], ap.sdf.normals(cuff, q[None])[0], 0.7), False))
    return parts


def hands(J, M):
    """Leather gloves with steel over the backs, both closed: the right round the hammer, the left round the grip of the shield."""
    out = []
    for s, sx, c, a, way in (("R", -1, GRIP, UP, HAND_R), ("L", 1, GRIP_L, UP_L, HAND_L)):
        out.append((ip.fist(f"hand.{s}", J[f"wrist.{s}"], c, a, sx, M["dark_leather"], r=0.0190 if s == "R" else 0.0150, size=1.24, step_mm=4.0, tris=1300), f"hand.{s}"))
        # which way the back of the hand faces: across the shaft and the hand, away from the body
        w, a_, g = np.array(J[f"wrist.{s}"]), np.array(a), np.array(c)
        back = unit(np.cross(a_, way)) * (1 if s == "R" else -1)
        back *= np.sign(back[0]) * sx
        for i, (t, ln, wd) in enumerate(((0.012, 0.034, 0.036), (0.036, 0.032, 0.040), (0.060, 0.030, 0.042))):
            m = w + way * t + back * (0.034 + 0.004 * i)
            rows = []
            for j in range(4):
                k = j / 3 - 0.5
                rows.append([m + way * ln * k + a_ * wd * x - back * (0.020 * abs(x) ** 2.2 + 0.006 * k * 2 * (i == 2)) for x in np.linspace(-1, 1, 7)])
            o = facing(ip.grid_mesh(f"hand_plate{s}{i}", rows, M["steel"]), tuple(g))
            lined(o, 0.0040, M["inner"], M["brass"], plate=True)
            out.append((o, f"hand.{s}"))
    return out


def legs(J, fig, M):
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    add(fig.shell("trousers", ap.grow(fig.lower, 0.0070), BOX(0.27, -0.17, 0.19, 0.40, 1.00), M["quilt"], keep=lambda P: (P[:, 2] < 0.95) & (P[:, 2] > 0.420), step_mm=7.0, tris=1500, hand=False))
    for s, sx in (("L", 1), ("R", -1)):
        kx, ax = 0.135 * sx, 0.1480 * sx
        leg = fig.legs[s]
        # greave: closed round the calf, a ridge down the shin
        ridge = lambda P, sx=sx: 0.0085 * np.exp(-(np.hypot(P[:, 0] - sx * np.interp(P[:, 2], [0.1, 0.5], [0.148, 0.135]), 0.006) - 0.006) / 0.014) * (P[:, 1] < 0.0)              # noqa: E731
        gre = lambda P, leg=leg, ridge=ridge: leg(P) - 0.0165 - 0.0060 * step(-P[:, 2], -0.180, -0.110) - 0.006 * step(P[:, 2], 0.39, 0.45) - ridge(P)          # noqa: E731
        lo, hi = (min(kx, ax) - 0.12, -0.14, 0.06), (max(kx, ax) + 0.12, 0.15, 0.52)
        top = lambda P, kx=kx: 0.430 + 0.030 * np.exp(-((P[:, 0] - kx) / 0.040) ** 2) * (P[:, 1] < 0)          # noqa: E731
        add(fig.shell(f"greave{s}", gre, (lo, hi), M["steel"], keep=lambda P, top=top: (P[:, 2] > 0.118) & (P[:, 2] < top(P)), step_mm=5.5, tris=1300, wall=0.0045, rim=M["brass"], hand=False))
        add(fig.skin(rope(f"greave_foot{s}", ap.ring_path(gre, 0.121, centre=(ax, 0.016), n=30), 0.0052, M["brass"], closed=True), False))
        for i, z in enumerate((0.200, 0.340)):               # straps behind
            ring = ap.ring_path(gre, z, centre=(sx * 0.143, 0.012), n=26, start=math.pi / 2)
            add(fig.skin(ip.band(f"greave_strap{s}{i}", gre, ring, 0.018, M["leather"], lift=0.0012, thick=0.0036, across=3, closed=True), False))
            q = ap.sdf.cast(gre, [(sx * 0.40, 0.004, z)], (-sx, 0, 0), reach=0.40)[0][0] + np.array([0.0055 * sx, 0, 0])
            add(fig.skin(rounded_box(f"greave_buckle{s}{i}", Vector(q), (0.0035, 0.0125, 0.0130), M["brass"], 0.003, 2), False))
        # knee: a round cop with a fan at its outer side
        kc = np.array([kx, -0.020, 0.508])
        axes = ((0, -1, 0.06), (1, 0, 0), (0, 0, 1))
        o, e = fp.bowl(f"knee{s}", kc, [unit(a) for a in axes], (0.088, 0.086, 0.086), lambda g: math.radians(90), M["steel"], M["inner"], M["brass"], n=24, m=7, wall=0.0045, raised=lambda t, g: 0.0045 * math.exp(-((t - 0.52) / 0.05) ** 2))
        half = {f"thigh_{s}": 0.35, f"shin_{s}": 0.65}
        add(fp.shares(o, **half))
        add(fp.shares(rope(f"knee_edge{s}", e, 0.0056, M["brass"], closed=True), **half))
        add(fp.shares(stud(f"knee_boss{s}", kc + (0, -0.090, 0.004), 0.0170, M["brass"], (0, -1, 0), 0.55), **half))
        rows = []
        for j in range(4):
            k = j / 3
            rows.append([kc + (sx * (0.074 + 0.012 * math.sin(math.pi * k)), 0.030 + 0.050 * k * math.cos(a), 0.062 * k * math.sin(a) * 1.05) for a in (2 * math.pi * i / ip.fewer(18, 9) for i in range(ip.fewer(18, 9)))])
        o = facing(ip.grid_mesh(f"knee_fan{s}", rows, M["steel"], closed=True), tuple(kc))
        lined(o, 0.0045, M["inner"], M["brass"], plate=True)
        add(fp.shares(o, **half))
        add(fp.shares(stud(f"knee_side{s}", kc + (sx * 0.078, 0.030, 0), 0.0130, M["brass"], (sx, 0, 0), 0.7), **half))
        # boot, and steel over the foot
        p = lambda x, y, z: (sx * (0.1490 + x), y, z)                                 # noqa: E731
        foot = blend(0.030, cone(p(0, 0.018, 0.115), p(0, -0.020, 0.095), 0.052, 0.050), egg(p(0, 0.040, 0.068), (0.0500, 0.052, 0.060)), cone(p(0, -0.036, 0.080), p(0.004, -0.118, 0.054), 0.050, 0.044), egg(p(0.003, -0.150, 0.044), (0.0450, 0.076, 0.033)))
        shaft = tube([(*p(0, 0.020, 0.100), 0.048), (*p(-0.002, 0.016, 0.200), 0.050)])
        boot = lambda P, f=blend(0.03, foot, shaft): np.maximum(f(P), (0.018 - P[:, 2]) * 0.95)        # noqa: E731
        lo, hi = (min(p(-0.09, 0, 0)[0], p(0.09, 0, 0)[0]), -0.260, -0.005), (max(p(-0.09, 0, 0)[0], p(0.09, 0, 0)[0]), 0.130, 0.24)
        o = ap.sdf.mesh(f"boot{s}", boot, lo, hi, 0.0060, M["dark_leather"], keep=lambda P: P[:, 2] < 0.190, tris=760)
        up = step(ap.sdf.points(o)[:, 2], 0.105, 0.185)
        add(ap.sdf.skin(o, {f"foot.{s}": 1 - up, f"shin.{s}": up}))
        ends = [ap.sdf.cast(foot, [(ax + 0.003 * sx, -0.055 + 0.3 * d, 0.030)], (0, -d, 0), reach=0.3)[0][0][1] for d in (-1, 1)]
        k = ip.fewer(17, 8)
        y = ends[0] + (ends[1] - ends[0]) * (0.5 - 0.5 * np.cos(np.linspace(0.12, math.pi - 0.12, k)))
        side = [ap.sdf.cast(foot, np.stack([np.full(k, ax + 0.2 * d), y, np.full(k, 0.030)], axis=1), (-d, 0, 0), reach=0.2)[0] for d in (-1, 1)]
        rim = np.concatenate([[(ax + 0.003 * sx, ends[0], 0.030)], side[1], [(ax, ends[1], 0.030)], side[0][::-1]])              # its outline, a little wider than the boot
        t = np.roll(rim, -1, 0) - np.roll(rim, 1, 0)
        rim = rim + unit_rows(np.stack([t[:, 1], -t[:, 0], 0 * t[:, 0]], axis=1)) * 0.0085
        mid = np.array([ax + 0.003 * sx, 0.0, 0.0])          # (it narrows toward its long axis, not toward a point)
        rows = [np.stack([mid[0] + (rim[:, 0] - mid[0]) * w, -0.065 + (rim[:, 1] + 0.065) * l, np.full(len(rim), z)], axis=1) for w, l, z in ((0.02, 0.60, 0.002), (0.96, 0.98, 0.002), (1.0, 1.0, 0.007), (1.0, 1.0, 0.021), (0.88, 0.95, 0.027))]
        o = facing(ip.grid_mesh(f"sole{s}", rows, M["dark_leather"], closed=True), (mid[0], -0.065, 0.014))
        bc.shade(o, True, 40)
        add(o, f"foot.{s}")
        # each plate of the foot runs up under the one behind it, whose front edge stands proud
        for i, (y0, y1) in enumerate(((-0.260, -0.112), (-0.146, -0.078), (-0.112, -0.042), (-0.077, 0.000))):
            pl = lambda P, i=i, y0=y0, foot=foot: foot(P) - 0.0055 - 0.0010 * i - (0.0062 * (1 - step(P[:, 1], y0, y0 + 0.048)) if i else 0)          # noqa: E731
            add(ap.sdf.mesh(f"sabaton{s}{i}", pl, lo, (hi[0], 0.02, 0.17), 0.0050, M["steel"], keep=lambda P, y0=y0, y1=y1: (P[:, 1] > y0) & (P[:, 1] < y1) & (P[:, 2] > 0.026), tris=480 if i else 760, rounds=2), f"foot.{s}")
            if i:
                front = np.array([ap.sdf.cast(pl, [(ax + sx * 0.004 + 0.2 * math.cos(b), y0 + 0.001, 0.030 + 0.2 * math.sin(b))], (-math.cos(b), 0, -math.sin(b)), reach=0.2)[0][0] for b in np.linspace(0.0, math.pi, 19)])
                add(rope(f"sabaton_edge{s}{i}", front, 0.0042, M["brass"]), f"foot.{s}")
        back = np.array([ap.sdf.cast(pl, [(ax + 0.2 * math.cos(b), -0.001, 0.036 + 0.2 * math.sin(b))], (-math.cos(b), 0, -math.sin(b)), reach=0.2)[0][0] for b in np.linspace(0.0, math.pi, 19)])
        add(rope(f"sabaton_back{s}", back, 0.0046, M["brass"]), f"foot.{s}")
    return parts


# ---- what he carries --------------------------------------------------------------------------------------------------------------------------------------
WRIST_R, WRIST_L = Vector((-0.440, -0.150, 1.040)), Vector((0.392, -0.178, 1.085))
GRIP = WRIST_R + Vector(HAND_R) * 0.082                      # the middle of the closed right hand
UP = Vector((0, 0, 1))                                       # along the hammer, away from its head
GRIP_L = WRIST_L + Vector(HAND_L) * 0.080
SHIELD_R = 0.335


def shield_frame():
    """(middle, across, up, the way it faces)."""
    J = rig()
    el, wr = np.array(J["elbow.L"]), np.array(J["wrist.L"])
    d = unit(wr - el)
    n = np.array([0.97, -0.20, 0.10])
    n = unit(n - d * (n @ d))
    u = unit(np.array([0, 0, 1.0]) - n * n[2])
    return el + (wr - el) * 0.70 + n * 0.088, unit(np.cross(u, n)), u, n


SC, SX, SU, SN = shield_frame()
UP_L = Vector(unit(SU - HAND_L * (SU @ HAND_L)))


def shield(J, fig, M):
    """Round, of seven planks: crimson quarters, iron straps and rim, a steel boss."""
    ip.painted([M["wood"]], shield_sheet())
    R, parts = SHIELD_R, []
    add = lambda o: parts.append((o, "forearm.L"))                                   # noqa: E731
    dome = lambda r: 0.050 * (1 - (r / R) ** 2)                                       # noqa: E731
    at = lambda r, a, h=0.0: SC + (SX * math.cos(a) + SU * math.sin(a)) * r + SN * (dome(r) + h)            # noqa: E731
    n, m = ip.fewer(56, 24), ip.fewer(9, 3)

    def ring(name, r0, r1, h, mat, wall, inner=None, rim=None, steps=2, paint=False):
        rows, pics = [], []
        for j in range(steps + 1):
            r = r0 + (r1 - r0) * j / steps
            for i in range(n):
                a = 2 * math.pi * i / n
                pics.append((0.5 - 0.498 * r / R * math.cos(a), 0.5 + 0.498 * r / R * math.sin(a)))
            rows.append([at(r, 2 * math.pi * i / n, h) for i in range(n)])
        o = ip.grid_mesh(name, rows, mat, closed=True)
        if sum(np.array(f.normal) @ SN for f in o.data.polygons) < 0:
            o.data.flip_normals()
        if paint:
            ip.paint_at(o, np.array(pics))
        lined(o, wall, inner or mat, rim or mat)
        del o["cloth"], o["wall"]
        o["least"] = 1.0                                         # (its outline shows from afar)
        return o
    o = ring("shield", 0.030, R, 0.0, M["wood"], 0.016, M["wood_dark"], M["dark_steel"], m, True)
    o["texel"] = 1.35
    add(o)
    add(ring("shield_hoop", 0.292, R + 0.002, 0.0045, M["dark_steel"], 0.0060))
    add(rope("shield_rim", [at(R + 0.002, 2 * math.pi * i / 56, -0.004) for i in range(56)], 0.0135, M["dark_steel"], closed=True, sides=7))
    add(rope("shield_line", [at(0.291, 2 * math.pi * i / 64, 0.0040) for i in range(64)], 0.0042, M["brass"], closed=True, sides=5))
    for o, _ in parts[-2:]:
        o["least"] = 1.0
    for i in range(16):
        add(stud(f"shield_rivet{i}", at(0.314, 2 * math.pi * (i + 0.5) / 16, 0.005), 0.0088, M["brass"], SN, 0.7))
    for i in range(4):                                       # iron straps from the boss to the hoop
        a = math.pi / 2 * i
        c_, s_ = SX * math.cos(a) + SU * math.sin(a), -SX * math.sin(a) + SU * math.cos(a)
        rows = []
        for r, w in ((0.080, 0.020), (0.130, 0.0165), (0.190, 0.0150), (0.240, 0.0165), (0.272, 0.0260), (0.300, 0.0300)):
            rows.append([SC + c_ * r + s_ * w * x + SN * (dome(math.hypot(r, w * x)) + 0.0030 + 0.0025 * (1 - x * x)) for x in (-1, -0.5, 0, 0.5, 1)])
        o = ip.grid_mesh(f"shield_strap{i}", rows, M["dark_steel"])
        if np.array(o.data.polygons[4].normal) @ SN < 0:
            o.data.flip_normals()
        lined(o, 0.0050, M["dark_steel"], M["dark_steel"], plate=True)
        add(o)
        for r in (0.135, 0.235):
            add(stud(f"shield_strap_rivet{i}{r}", SC + c_ * r + SN * (dome(r) + 0.0050), 0.0075, M["brass"], SN, 0.7))
    o = lathe("shield_boss", [(0.000, 0.1000), (0.0060, 0.0990), (0.0085, 0.0900), (0.0080, 0.0760), (0.0230, 0.0700), (0.0400, 0.0560), (0.0520, 0.0360), (0.0580, 0.0160), (0.0600, 0.0010)], Vector((0, 0, 0)), M["steel"], n=ip.fewer(36, 16))
    q = Matrix((SX, SU, SN)).transposed().to_4x4()
    o.data.transform(Matrix.Translation(Vector(at(0.0, 0.0, -0.008))) @ q)
    add(o)
    add(rope("boss_ring", [at(0.0, 0, 0.004) + (SX * math.cos(a) + SU * math.sin(a)) * 0.0750 for a in np.linspace(0, 2 * math.pi, 41)[:-1]], 0.0060, M["brass"], closed=True))
    add(stud("boss_tip", at(0.0, 0, 0.0520), 0.0150, M["brass"], SN, 0.7))
    for i in range(8):
        a = 2 * math.pi * (i + 0.5) / 8
        add(stud(f"boss_rivet{i}", at(0.0, 0, 0.0010) + (SX * math.cos(a) + SU * math.sin(a)) * 0.0885, 0.0066, M["brass"], SN, 0.7))
    # behind: battens, a pad, the strap round his forearm, the grip
    for x in (-0.150, 0.150):
        rows = [[SC + SX * (x + 0.020 * b) + SU * z + SN * (dome(math.hypot(x, z)) - 0.016 - e) for b, e in ((-1, 0.0), (-0.9, 0.012), (0.9, 0.012), (1, 0.0))] for z in np.linspace(-0.270, 0.270, ip.fewer(9, 5))]
        o = facing(ip.grid_mesh(f"batten{x}", rows, M["wood_dark"]), tuple(SC + SN * 0.3))
        bc.shade(o, True, 30)
        add(o)
    J_ = {k: np.array(v) for k, v in J.items()}
    el, wr = J_["elbow.L"], J_["wrist.L"]
    brace = ap.grow(fig.arms["L"], 0.026)
    for i, t in enumerate((0.36,)):
        ring_ = ap.round_limb(brace, el, wr, t)
        ring_ = ring_ + SN * (0.030 * np.clip((ring_ - (el + (wr - el) * t)) @ SN / 0.07, 0, 1))[:, None]
        add(ip.band(f"arm_strap{i}", brace, ring_, 0.040, M["leather"], lift=0.0005, thick=0.0055, across=3, closed=True))
    g, a = np.array(GRIP_L), np.array(UP_L)
    add(rope("grip_bar", [g + a * z + SN * e for z, e in ((-0.088, 0.050), (-0.080, 0.018), (-0.062, 0.003), (0, 0), (0.062, 0.003), (0.080, 0.018), (0.088, 0.050))], 0.0125, M["leather"], sides=8))
    return parts


def hammer(M):
    """A smith's war hammer whose head is an anvil: a square face in front, a horn behind, embers in its sides."""
    parts = []
    add = lambda o, bone="hammer": parts.append((o, bone))                           # noqa: E731
    at = lambda z, x=0.0, y=0.0: Vector((GRIP.x + x, GRIP.y + y, GRIP.z + z))        # noqa: E731
    hz = -GRIP.z + 0.112                                     # the middle of the head
    top = 0.150
    # shaft
    for i, (a, b, r, mat) in enumerate(((hz, -0.520, 0.0200, "wood_dark"), (-0.520, -0.300, 0.0205, "dark_leather"), (-0.300, -0.140, 0.0190, "wood_dark"), (-0.140, top - 0.020, 0.0205, "dark_leather"))):
        add(cyl_between(f"shaft{i}", at(a), at(b), r, r, M[mat], ip.fewer(16, 8), cap=False))
        if mat == "dark_leather":
            t = np.linspace(0, 1, 48)
            g = t * 2 * math.pi * (b - a) / 0.030
            P = np.stack([GRIP.x + 0.0212 * np.cos(g), GRIP.y + 0.0212 * np.sin(g), GRIP.z + a + (b - a) * t], axis=1)
            if bc.DETAIL == 1:
                add(rope(f"winding{i}", P, 0.0024, M["leather"], sides=4))
    for i, z in enumerate((-0.520, -0.300, -0.140)):
        add(torus(f"shaft_ring{i}", at(z), 0.0215, 0.0048, M["brass"], seg=ip.fewer(16, 8), mseg=ip.fewer(6, 4)))
    add(lathe("pommel", [(top - 0.030, 0.0205), (top - 0.026, 0.0265), (top - 0.014, 0.0265), (top - 0.010, 0.0215), (top + 0.004, 0.0240), (top + 0.020, 0.0330), (top + 0.036, 0.0330), (top + 0.050, 0.0230), (top + 0.056, 0.0010)], at(0), M["brass"], n=ip.fewer(22, 10)))
    add(bc.ellipsoid("pommel_gem", at(top + 0.053), (0.0125, 0.0125, 0.0090), M["ember"], ip.fewer(14, 8), ip.fewer(8, 5)))
    # head
    box = lambda name, y, half, mat, bevel=0.010, z=0.0: add(rounded_box(name, at(hz + z, y=y), half, M[mat], bevel, ip.fewer(3, 1)))        # noqa: E731
    box("hammer_core", 0.010, (0.0640, 0.0920, 0.0780), "dark_steel", 0.012)
    box("hammer_band0", -0.076, (0.0700, 0.0110, 0.0840), "brass", 0.005)
    box("hammer_band1", 0.086, (0.0700, 0.0110, 0.0840), "brass", 0.005)
    box("hammer_neck", -0.110, (0.0600, 0.0350, 0.0740), "steel", 0.012)
    box("hammer_block", -0.156, (0.0760, 0.0300, 0.0900), "steel", 0.010)
    box("hammer_face", -0.192, (0.0840, 0.0125, 0.0980), "steel", 0.006)
    q = np.array(at(hz))
    horn = blend(0.020, cone(q + (0, 0.090, -0.004), q + (0, 0.170, 0.012), 0.066, 0.046), cone(q + (0, 0.170, 0.012), q + (0, 0.268, 0.044), 0.046, 0.0075))
    flat = lambda P: P[:, 2] - (q[2] + 0.052 + 0.02 * step(P[:, 1], q[1] + 0.20, q[1] + 0.27))          # noqa: E731
    add(ap.sdf.mesh("hammer_horn", lambda P: np.maximum(np.maximum(horn(P), flat(P)), q[1] + 0.092 - P[:, 1]), q + (-0.09, 0.080, -0.10), q + (0.09, 0.300, 0.09), 0.0050, M["steel"], tris=560, rounds=1))
    add(lathe("hammer_socket", [(hz + 0.074, 0.0380), (hz + 0.082, 0.0390), (hz + 0.092, 0.0330), (hz + 0.110, 0.0285), (hz + 0.150, 0.0245), (hz + 0.158, 0.0275), (hz + 0.168, 0.0275), (hz + 0.172, 0.0210)], at(0), M["steel"], n=ip.fewer(20, 10)))
    flame = [(0.0, 0.62), (0.17, 0.26), (0.34, 0.30), (0.36, -0.10), (0.20, -0.42), (0.0, -0.52), (-0.20, -0.42), (-0.36, -0.10), (-0.30, 0.16), (-0.14, 0.06)]
    for sx in (-1, 1):
        plane = lambda P, sx=sx: sx * (P[:, 0] - GRIP.x) - 0.0640                     # noqa: E731
        fl = lambda P: (P[:, 1] - (GRIP.y + 0.006), P[:, 2] - (GRIP.z + hz))          # noqa: E731
        a = np.array(at(hz, x=sx * 0.064 - 0.012, y=-0.060))
        add(relief(f"hammer_ember{sx}", plane, polygon([(0.085 * x, 0.085 * z) for x, z in flame]), fl, (a - (0.0, 0, 0.066), a + (0.024, 0.132, 0.066)), M["ember"], lift=0.0035, soft=0.001, step_mm=2.2, tris=260))
        add(rope(f"hammer_ring{sx}", [at(hz + 0.060 * math.sin(g), x=sx * 0.0650, y=0.006 + 0.060 * math.cos(g)) for g in np.linspace(0, 2 * math.pi, 29)[:-1]], 0.0048, M["brass"], closed=True))
        for y in (-0.156,):
            for z in (-0.055, 0.055):
                add(stud(f"hammer_rivet{sx}{z}", at(hz + z, x=sx * 0.0760, y=y), 0.0085, M["brass"], (sx, 0, 0), 0.6))
        for y in (-0.076, 0.086):
            for z in (-0.060, 0.0, 0.060):
                add(stud(f"band_rivet{sx}{y}{z}", at(hz + z, x=sx * 0.0700, y=y), 0.0056, M["steel"], (sx, 0, 0), 0.6))
    # two strips of red cloth tied below the pommel
    k = np.array(at(top - 0.036))
    add(torus("cloth_knot", Vector(k), 0.0225, 0.0065, M["crest"], seg=ip.fewer(18, 9), mseg=ip.fewer(8, 4)))
    for i, (dx, dy, ln) in enumerate(((0.6, 0.8, 0.230), (0.95, 0.25, 0.180))):
        P = ip.smooth([k + (0.016 * dx, 0.016 * dy, 0), k + (0.040 * dx, 0.040 * dy, -0.030), k + (0.050 * dx, 0.050 * dy, -0.110), k + (0.046 * dx, 0.046 * dy, -ln)], 12)
        name = bc.spring(f"scarfHammer{i}", ip.smooth(P, 3), "hammer")
        o = ap.tape(f"hammer_cloth{i}", P, np.array([(-dy, dx, 0.0)] * len(P)), [0.018, 0.030, 0.034, 0.036], M["crest"], thick=0.003, across=3, end=-0.022)
        add(o, name)
    bc.EXTRA_BONES["hammer"] = (GRIP, GRIP + UP * 0.10, "hand.R")
    return parts


def everything():
    M, J = mats(), rig()
    fig = figure(J)
    F = around(fig)
    head, p = head_parts(M)
    body = trunk(J, fig, F, M)
    return J, M, fig, body[1:2] + p + whiskers(head, M) + helmet(head, M) + body[:1] + body[2:] + cloths(J, F, M) + mantle(F, M) + arms(J, fig, F, M) + hands(J, M) + legs(J, fig, M) + shield(J, fig, M) + hammer(M)


# ---- moves -------------------------------------------------------------------------------------------------------------------------------------
def grip(arm, f, by=0.0, flip=0.0):
    """How the hammer lies in the right hand: held `by` nearer its head than at rest, and turned over by `flip` degrees (180: the thumb toward the head)."""
    b = arm.pose.bones["hammer"]
    B = b.bone.matrix_local.to_3x3()
    axis = Vector(HAND_R)
    axis = (axis - UP * axis.dot(UP)).normalized()
    R = B.inverted() @ Matrix.Rotation(math.radians(flip), 3, axis) @ B
    b.location = R @ Vector((0, by, 0))
    b.keyframe_insert("location", frame=f)
    ap._key(b, f, R.to_quaternion())


def hold(arm, f, point, thumb, face, pole, frame=None):
    """The right hand round a shaft at `point`, the thumb along it, the knuckles toward `face` (the way the hammer strikes)."""
    import bpy
    point, thumb, face, pole = (Vector(v) for v in (point, thumb, face, pole))
    if frame:
        bpy.context.scene.frame_set(f)
        T = arm.pose.bones[frame].matrix.to_3x3() @ arm.data.bones[frame].matrix_local.to_3x3().inverted()
        thumb, face, pole, point = T @ thumb, T @ face, T @ pole, ap.on(arm, frame, f, point)
    R = ap.frame_of(thumb, face) @ ap.frame_of(UP, HAND_R).inverted()
    ap.reach(arm, "R", f, point + R @ (WRIST_R - GRIP), WRIST_R, pole)
    ap.turn(arm, "hand.R", f, R)


def guard(arm, f, wrist, face, pole=(0.8, 0.45, -0.35), frame=None):
    """The shield: his left wrist at `wrist`, the shield turned toward `face` as far as the forearm lets it."""
    import bpy
    wrist, face, pole = Vector(wrist), Vector(face), Vector(pole)
    bpy.context.scene.frame_set(f)
    if frame:
        T = arm.pose.bones[frame].matrix.to_3x3() @ arm.data.bones[frame].matrix_local.to_3x3().inverted()
        face, pole, wrist = T @ face, T @ pole, ap.on(arm, frame, f, wrist)
    ap.reach(arm, "L", f, wrist, WRIST_L, pole)
    bpy.context.scene.frame_set(f)
    fo = arm.pose.bones["forearm.L"]
    R = fo.matrix.to_3x3() @ fo.bone.matrix_local.to_3x3().inverted()
    d = (fo.tail - fo.head).normalized()
    n = R @ Vector(SN)
    n, w = (n - d * n.dot(d)).normalized(), (face - d * face.dot(d)).normalized()
    ap.turn(arm, "forearm.L", f, Matrix.Rotation(math.atan2(d.dot(n.cross(w)), n.dot(w)), 3, d) @ R)
    key_rot(arm.pose.bones["hand.L"], f)


PLANTED = dict(point=tuple(GRIP), thumb=(0, 0, 1), face=tuple(HAND_R), pole=(-0.60, 0.80, 0.0))                 # the hammer stands on its head
AT_SIDE = dict(wrist=tuple(WRIST_L), face=tuple(SN), pole=(0.72, 0.70, -0.1))


def stance(P, f, k=1.0):
    """Feet apart, weight even: k = 1 standing at rest, 0 left to the caller."""
    for s, sx in (("L", 1), ("R", -1)):
        key_rot(P[f"thigh.{s}"], f, x=-3 * k, z=5.0 * sx * k)
        key_rot(P[f"shin.{s}"], f, x=5 * k)
        key_rot(P[f"foot.{s}"], f, x=-2 * k, z=-5.0 * sx * k, y=7 * sx * k)


def idle_keys(arm):
    """Broad and still, a hand on the hammer that stands beside him, the shield at his side."""
    P = arm.pose.bones
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        key_loc(P["hips"], f, (0.004, -0.010 - 0.005 * k, 0))
        key_rot(P["hips"], f, y=-4)
        key_rot(P["spine"], f, x=-1.5, y=1)
        key_rot(P["chest"], f, x=-2.0 - 2.2 * k, y=2)
        key_rot(P["head"], f, x=2.5 + 1.8 * k, y=2 + 1.5 * k)
        stance(P, f)
        grip(arm, f)
        hold(arm, f, **PLANTED)
        guard(arm, f, Vector(AT_SIDE["wrist"]) + Vector((0.004, -0.004, 0.006)) * k, AT_SIDE["face"], AT_SIDE["pole"])


def walk_keys(arm):
    """The hammer over his shoulder."""
    bc.walk_keys(arm)
    [ip.still(arm, s) for s in "LR"]
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        grip(arm, f, 0.26, 180)
        hold(arm, f, (-0.292, -0.262, 1.408 + 0.004 * s), (-0.02, 0.87, 0.49), (0.10, -0.45, 0.88), (-0.75, 0.15, -0.65), frame="chest")
        guard(arm, f, (0.380, -0.150 + 0.045 * s, 1.080), (0.96, -0.26, 0.08), (0.72, 0.70, -0.1), frame="chest")


def run_keys(arm):
    """Behind the shield, the hammer low at his side, head first."""
    bc.run_keys(arm)
    [ip.still(arm, s) for s in "LR"]
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        grip(arm, f, 0.42, 180)
        hold(arm, f, (-0.415, 0.030 + 0.050 * s, 1.030 + 0.010 * c), (-0.04, -0.97, -0.20 + 0.04 * s), (0.02, -0.25, -0.95), (-0.45, 0.9, 0.2), frame="chest")
        guard(arm, f, (0.235, -0.300 + 0.020 * s, 1.215 + 0.008 * c), (0.62, -0.78, 0.10), (0.75, 0.15, -0.60), frame="chest")


def jump_keys(arm):
    bc.jump_keys(arm)
    [ip.still(arm, s) for s in "LR"]
    for f, p, th, face, w, n in ((1, (-0.415, -0.020, 1.030), (-0.04, -0.97, -0.20), (0.02, -0.25, -0.95), (0.300, -0.250, 1.160), (0.75, -0.65, 0.10)),
                                 (9, (-0.420, 0.140, 1.080), (-0.10, -0.90, -0.42), (0.02, -0.40, -0.90), (0.300, -0.220, 1.150), (0.75, -0.65, 0.10)),
                                 (13, (-0.420, -0.260, 1.330), (-0.15, -0.45, 0.88), (0.0, -0.88, -0.45), (0.250, -0.330, 1.300), (0.45, -0.88, 0.15)),
                                 (19, (-0.420, -0.240, 1.500), (-0.20, 0.10, 0.97), (0.0, -0.99, 0.10), (0.230, -0.340, 1.280), (0.40, -0.90, 0.05)),
                                 (26, (-0.430, -0.200, 1.350), (-0.20, -0.35, 0.90), (0.0, -0.92, -0.35), (0.260, -0.320, 1.250), (0.50, -0.85, 0.0)),
                                 (30, (-0.430, -0.080, 1.130), (-0.10, -0.90, 0.35), (0.0, -0.36, -0.93), (0.290, -0.270, 1.180), (0.70, -0.70, 0.05)),
                                 (40, (-0.415, -0.020, 1.030), (-0.04, -0.97, -0.20), (0.02, -0.25, -0.95), (0.300, -0.250, 1.160), (0.75, -0.65, 0.10))):
        grip(arm, f, 0.42, 180)
        hold(arm, f, p, th, face, (-0.70, 0.60, -0.35), frame="chest")
        guard(arm, f, w, n, (0.75, 0.25, -0.60), frame="chest")


def wave_keys(arm):
    """The hammer raised in salute."""
    P = arm.pose.bones
    for f, k, w in ((1, 0.0, 0), (7, 0.55, 0), (12, 1.0, 1), (17, 1.0, -1), (22, 1.0, 1), (27, 1.0, -1), (33, 0.55, 0), (40, 0.0, 0)):
        key_loc(P["hips"], f, (0.004, -0.010, 0))
        key_rot(P["hips"], f, y=-4)
        key_rot(P["spine"], f, x=-1.5 - 2 * k, y=1, z=3 * k)
        key_rot(P["chest"], f, x=-2.0 - 4 * k, y=2 + 5 * k, z=4 * k)
        key_rot(P["head"], f, x=2.5 - 4 * k, y=2 - 8 * k, z=-4 * k)
        stance(P, f)
        grip(arm, f, 0.40 * k, 180 * k)
        if k == 0:
            hold(arm, f, **PLANTED)
        elif k < 1:
            hold(arm, f, (-0.520, -0.330, 1.330), (-0.80, -0.10, 0.62), (0.0, -0.97, 0.05), (-0.70, 0.55, -0.45))
        else:
            hold(arm, f, (-0.455, -0.130, 1.840 + 0.028 * w), (-0.10 + 0.02 * w, 0.02, 1.0), (0.10, -0.98, 0.10), (-0.92, -0.15, -0.35))
        guard(arm, f, Vector(AT_SIDE["wrist"]) + Vector((0.02, 0.02, 0.02)) * k, AT_SIDE["face"], AT_SIDE["pole"])


def hit_keys(arm):
    bc.hit_keys(arm)
    [ip.still(arm, s) for s in "LR"]
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        grip(arm, f, 0.10 * k)
        hold(arm, f, GRIP.lerp(Vector((-0.440, -0.300, 1.120)), k), (0.0, -0.20 * k, 1.0), HAND_R, PLANTED["pole"], frame="chest")
        guard(arm, f, WRIST_L.lerp(Vector((0.270, -0.330, 1.260)), k), Vector(SN).lerp(Vector((0.45, -0.88, 0.10)), k), (0.75, 0.40, -0.40), frame="chest")


def _blow(arm, seq):
    """frame, turn (+ to his left), lean, stance, forward, down; the hammer: point, thumb (its head lies that way), face, elbow, by, flip; the shield:
    wrist, face; and how far his legs are drawn up in the air"""
    P = arm.pose.bones
    for f, tn, lean, st, fwd, down, point, thumb, face, elbow, by, flip, wrist, turned, *air in seq:
        air = air[0] if air else 0.0
        lunge = st * float(step(np.array([-fwd]), 0.0, 0.20)[0])
        r = 1 - st
        key_loc(P["hips"], f, (0.004 * r, -0.010 * r - down, -fwd))
        key_rot(P["hips"], f, y=-4 * r + 12 * tn, x=5 * lean * st)
        key_rot(P["spine"], f, y=r + 10 * tn, x=-1.5 * r + 13 * lean)
        key_rot(P["chest"], f, y=2 * r + 15 * tn, x=-2.0 * r + 14 * lean)
        key_rot(P["neck"], f, y=-10 * tn, x=-6 * lean)
        key_rot(P["head"], f, y=2 * r - 20 * tn, x=2.5 * r - 14 * lean)
        key_rot(P["thigh.L"], f, x=-3 * r + st * (-26 - 38 * lunge) - 34 * air, z=5.0 * r + 3 * st, y=-10 * tn * st)
        key_rot(P["shin.L"], f, x=5 * r + st * (24 + 42 * lunge) + 58 * air)
        key_rot(P["foot.L"], f, x=-2 * r + st * (2 - 9 * lunge) + 22 * air, z=-5.0 * r, y=7 * r)
        key_rot(P["thigh.R"], f, x=-3 * r + st * (4 + 28 * lunge) - 16 * air, z=-5.0 * r - 6 * st, y=-10 * tn * st)
        key_rot(P["shin.R"], f, x=5 * r + st * (18 + 12 * lunge) + 52 * air)
        key_rot(P["foot.R"], f, x=-2 * r + st * (-16 + 4 * lunge) + 30 * air, z=5.0 * r, y=-7 * r)
        grip(arm, f, by, flip)
        if point is None:
            hold(arm, f, **PLANTED)
            guard(arm, f, **AT_SIDE)
        else:
            hold(arm, f, point, thumb, face, elbow)
            guard(arm, f, wrist, turned)


@bc.hit(21)  # the hammer's face on the ground (or on what stood there)
def attack_keys(arm):
    """The hammer swung up over his shoulder behind the raised shield, then brought down with a long step."""
    _blow(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, None, 0.0, 0, None, None),
                (5, -0.35, 0.1, 0.4, 0.01, 0.03, (-0.500, -0.230, 1.230), (-0.75, 0.05, 0.62), (0.0, -1.0, 0.0), (-0.70, 0.65, -0.20), 0.05, 95, (0.300, -0.340, 1.210), (0.60, -0.80, 0.10)),
                (9, -0.80, -0.3, 0.8, 0.04, 0.05, (-0.440, -0.060, 1.620), (-0.22, 0.45, 0.86), (-0.05, -0.90, 0.42), (-0.80, -0.10, -0.40), 0.10, 180, (0.210, -0.430, 1.320), (0.30, -0.95, 0.10)),
                (14, -1.00, -0.7, 1.0, 0.05, 0.06, (-0.350, 0.060, 1.850), (0.10, 0.86, 0.45), (0.0, -0.42, 0.90), (-0.75, -0.62, 0.10), 0.10, 180, (0.200, -0.450, 1.370), (0.22, -0.97, 0.12)),
                (17, -0.35, -0.2, 1.0, -0.08, 0.06, (-0.300, -0.260, 1.930), (0.06, 0.36, 0.93), (0.0, -0.92, 0.38), (-0.80, -0.45, -0.10), 0.09, 180, (0.260, -0.420, 1.290), (0.45, -0.88, 0.10)),
                (19, 0.35, 0.6, 1.0, -0.17, 0.13, (-0.235, -0.700, 1.500), (0.04, -0.70, 0.70), (0.0, -0.70, -0.70), (-0.85, 0.10, -0.30), 0.06, 180, (0.360, -0.250, 1.130), (0.75, -0.62, 0.10)),
                (21, 0.80, 1.0, 1.0, -0.22, 0.20, (-0.190, -0.800, 0.720), (0.05, -0.90, -0.42), (0.0, -0.42, -0.90), (-0.80, 0.35, 0.30), 0.06, 180, (0.460, -0.110, 1.010), (0.90, -0.42, 0.10)),
                (25, 0.75, 0.95, 1.0, -0.22, 0.20, (-0.195, -0.795, 0.725), (0.05, -0.90, -0.42), (0.0, -0.42, -0.90), (-0.80, 0.35, 0.30), 0.06, 180, (0.460, -0.110, 1.010), (0.90, -0.42, 0.10)),
                (32, 0.20, 0.35, 0.5, -0.08, 0.08, (-0.500, -0.420, 1.080), (-0.80, -0.35, 0.10), (0.05, -0.90, -0.10), (-0.70, 0.65, 0.0), 0.05, 95, (0.420, -0.170, 1.070), (0.90, -0.40, 0.10)),
                (40, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, None, 0.0, 0, None, None)])


@bc.hit(13)  # the hammer crosses his front
def sweep_keys(arm):
    """Backhand: coiled to his left with the hammer low by the hip, then the whole body unwinds and it sweeps the front level."""
    _blow(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, None, 0.0, 0, None, None),
                (5, 0.70, 0.35, 0.9, 0.00, 0.08, (0.020, -0.480, 1.000), (0.80, -0.55, -0.20), (0.45, 0.80, -0.10), (-0.55, -0.55, -0.55), 0.05, 180, (0.420, -0.120, 1.120), (0.90, -0.40, 0.10)),
                (9, 1.15, 0.45, 1.0, 0.02, 0.11, (0.170, -0.400, 1.030), (0.93, 0.30, -0.12), (-0.30, 0.92, -0.05), (-0.40, -0.75, -0.45), 0.07, 180, (0.400, 0.020, 1.180), (0.95, 0.10, 0.20)),
                (11, 0.55, 0.45, 1.0, -0.06, 0.12, (-0.020, -0.640, 1.060), (0.72, -0.68, -0.06), (-0.70, -0.68, 0.0), (-0.70, -0.40, -0.50), 0.05, 180, (0.440, -0.060, 1.150), (0.95, -0.25, 0.10)),
                (13, -0.25, 0.40, 1.0, -0.13, 0.13, (-0.290, -0.690, 1.100), (-0.12, -0.99, 0.02), (-0.99, 0.12, 0.0), (-0.85, 0.05, -0.50), 0.04, 180, (0.400, -0.200, 1.150), (0.80, -0.58, 0.10)),
                (15, -0.95, 0.20, 1.0, -0.13, 0.11, (-0.560, -0.420, 1.180), (-0.90, -0.40, 0.14), (-0.40, 0.90, 0.10), (-0.70, 0.60, -0.35), 0.04, 180, (0.260, -0.360, 1.200), (0.45, -0.88, 0.10)),
                (18, -1.15, 0.05, 1.0, -0.10, 0.08, (-0.600, -0.120, 1.270), (-0.72, 0.62, 0.30), (0.60, 0.76, 0.10), (-0.50, 0.80, -0.30), 0.05, 180, (0.190, -0.420, 1.240), (0.25, -0.96, 0.10)),
                (25, -0.45, 0.05, 0.5, -0.04, 0.04, (-0.520, -0.300, 1.100), (-0.80, -0.20, 0.35), (0.10, -0.95, 0.10), (-0.70, 0.65, -0.10), 0.05, 95, (0.360, -0.240, 1.090), (0.80, -0.58, 0.10)),
                (34, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, None, 0.0, 0, None, None)])


@bc.hit(20)  # hammer and man come down together
def slam_keys(arm):
    """Finisher: sinks behind the shield with the hammer far back overhead, springs, and lands with all his weight behind it."""
    _blow(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, None, 0.0, 0, None, None),
                (5, -0.45, 0.35, 0.7, 0.02, 0.13, (-0.500, -0.160, 1.180), (-0.60, 0.35, 0.70), (0.0, -0.90, 0.35), (-0.75, 0.55, -0.25), 0.12, 140, (0.260, -0.390, 1.180), (0.40, -0.90, 0.10)),
                (9, -0.95, -0.55, 1.0, 0.05, 0.13, (-0.330, 0.040, 1.830), (0.12, 0.90, 0.36), (0.0, -0.35, 0.93), (-0.75, -0.60, 0.10), 0.14, 180, (0.180, -0.470, 1.330), (0.18, -0.97, 0.15)),
                (12, -0.95, -0.75, 1.0, -0.02, -0.16, (-0.310, 0.050, 1.880), (0.12, 0.88, 0.40), (0.0, -0.38, 0.92), (-0.75, -0.60, 0.10), 0.12, 180, (0.200, -0.460, 1.400), (0.20, -0.96, 0.20), 0.5),
                (16, -0.45, -0.55, 1.0, -0.12, -0.34, (-0.270, -0.120, 1.990), (0.06, 0.55, 0.83), (0.0, -0.83, 0.55), (-0.80, -0.50, 0.0), 0.10, 180, (0.280, -0.400, 1.360), (0.45, -0.88, 0.15), 1.0),
                (18, 0.25, 0.55, 1.0, -0.20, -0.12, (-0.220, -0.640, 1.720), (0.04, -0.58, 0.81), (0.0, -0.81, -0.58), (-0.85, 0.05, -0.20), 0.08, 180, (0.400, -0.240, 1.200), (0.80, -0.58, 0.10), 0.7),
                (20, 0.85, 1.25, 1.0, -0.26, 0.30, (-0.170, -0.830, 0.600), (0.05, -0.92, -0.39), (0.0, -0.39, -0.92), (-0.80, 0.35, 0.30), 0.06, 180, (0.480, -0.060, 0.960), (0.92, -0.38, 0.10)),
                (26, 0.80, 1.15, 1.0, -0.26, 0.29, (-0.172, -0.826, 0.606), (0.05, -0.92, -0.39), (0.0, -0.39, -0.92), (-0.80, 0.35, 0.30), 0.06, 180, (0.480, -0.070, 0.965), (0.92, -0.38, 0.10)),
                (33, 0.25, 0.40, 0.6, -0.10, 0.11, (-0.500, -0.420, 1.060), (-0.80, -0.35, 0.10), (0.05, -0.90, -0.10), (-0.70, 0.65, 0.0), 0.05, 95, (0.420, -0.170, 1.060), (0.90, -0.40, 0.10)),
                (42, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, None, 0.0, 0, None, None)])


def recipe_anvil():
    R = {"hips": (0.180, 0.140), "spine": (0.175, 0.140), "chest": (0.205, 0.165), "neck": 0.075, "shoulder": 0.075, "elbow": 0.060, "wrist": 0.045, "hip": 0.106, "knee": 0.070, "ankle": 0.050, "toe": 0.045}
    bc.COLLIDER.update(scale=1.20, shin=0.085)
    J, M, fig, parts = everything()
    # what the cape feels of his armour: the back plate, the shoulders; the crest's tail the fur
    cape, crest = "_onlycapeB", "_onlyhairCrest"
    bc.COLLIDER["extra"] += [*[(f"softBack{s}{cape}", "chest", (x, 0.026, 1.42), (x, 0.012, 1.08), 0.165) for s, x in (("L", 0.085), ("R", -0.085))], ("softMail" + cape, "hips", (0, 0.0, 1.00), (0, 0.0, 0.76), 0.225), ("softFur" + crest, "chest", (0, 0.03, 1.48), (0, 0.03, 1.36), 0.175)]
    for s in "LR":
        bc.COLLIDER["extra"].append((f"softGreave{s}{cape}", f"shin.{s}", J[f"knee.{s}"], J[f"ankle.{s}"], 0.115))
    # and the strip of cloth in front his thighs in their tassets
    for s, sx in (("L", 1), ("R", -1)):
        hip, kn = np.array(J[f"hip.{s}"]), np.array(J[f"knee.{s}"])
        bc.COLLIDER["extra"].append((f"softTasset{s}_onlyclothTab", f"thigh.{s}", tuple(hip + (kn - hip) * 0.15), tuple(hip + (kn - hip) * 0.60), 0.185))
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Attack": attack_keys, "Combo2": sweep_keys, "Combo3": slam_keys}
    return J, R, M, parts, H, clips


STUDY = {"head": lambda: (lambda M: (lambda hd: hd[1] + whiskers(hd[0], M) + helmet(hd[0], M))(head_parts(M)))(mats()), "face": lambda: (lambda M: (lambda hd: hd[1] + whiskers(hd[0], M))(head_parts(M)))(mats()),
         "fig": lambda: (lambda J: [(ap.sdf.mesh("fig", figure(J).field, (-0.6, -0.30, 0.0), (0.6, 0.25, 1.60), 0.008, mats()["skin"]), "skinned")])(rig()),
         "trunk": lambda: (lambda J, M: (lambda fig: trunk(J, fig, around(fig), M) + cloths(J, around(fig), M) + mantle(around(fig), M))(figure(J)))(rig(), mats()),
         "arms": lambda: (lambda J, M: (lambda fig: trunk(J, fig, around(fig), M)[:2] + arms(J, fig, around(fig), M) + hands(J, M))(figure(J)))(rig(), mats()),
         "legs": lambda: (lambda J, M: legs(J, figure(J), M))(rig(), mats()), "gear": lambda: (lambda J, M: shield(J, figure(J), M) + hammer(M) + hands(J, M))(rig(), mats()),
         "all": lambda: everything()[3]}
