"""翠羽・萊拉 (Lyra "Verdant"), the ranger of the grove: the recipe behind `build_fantasy.py --char verdant`."""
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
from build_character import key_loc, key_rot, make_mat, mirror_joints, rounded_box, torus
from forge_parts import rope, stud, unit
from sdf import blend, cone, egg, mirrored, smin, step, tube

H = 1.74
HEAD_C, HEAD_H = (0, -0.012, 1.572), 0.232
BOX = lambda x, y0, y1, z0, z1: ((-x, y0, z0), (x, y1, z1))                           # noqa: E731


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **k)                         # noqa: E731
    cloth = dict(bump="wool", bump_strength=0.32)
    return dict(
        skin=m("skin", "#EFC3A4", 0.5, noise=0.03), lip=m("lip", "#C2655A", 0.45, noise=0.0), brow=m("brow", "#5A2A18", 0.7, noise=0.0), iris_rim=m("iris_rim", "#123D30", 0.2, noise=0.0), iris_lit=m("iris_lit", "#63C39A", 0.2, noise=0.0), eye_shade=m("eye_shade", "#B9A79E", 0.35, noise=0.0), lip_dark=m("lip_dark", "#7A3630", 0.5, noise=0.0),
        eye_white=m("eye_white", "#F4F0E8", 0.5, noise=0.0), iris=m("iris", "#2C8C63", 0.5, noise=0.0), ink=m("ink", "#35190F", 0.5, noise=0.0), wash=m("wash", "#A3614B", 0.6, noise=0.0), fold=m("fold", "#B0745A", 0.6, noise=0.0),
        hair=m("hair", "#8A3A1E", 0.55, noise=0.20, noise_scale=36, bump="strand", bump_strength=0.7), hair_lit=m("hair_lit", "#B4582A", 0.55, noise=0.18, noise_scale=36, bump="strand", bump_strength=0.7),
        cloak=m("cloak", "#1F6F5C", 0.82, noise=0.08, noise_scale=7, **cloth), cloak_in=m("cloak_in", "#174A40", 0.85, noise=0.08, **cloth),
        skirt=m("skirt", "#1A5748", 0.82, noise=0.08, noise_scale=8, **cloth), leaf=m("leaf", "#2F8A66", 0.75, noise=0.08, noise_scale=10, **cloth), tights=m("tights", "#24413A", 0.85, noise=0.08, noise_scale=10, **cloth),
        linen=m("linen", "#EADFC6", 0.85, noise=0.06, noise_scale=9, **cloth), thread=m("thread", "#CFA44C", 0.55, noise=0.08, noise_scale=30, **cloth),
        leather=m("leather", "#74502F", 0.6, noise=0.14, noise_scale=14, edge=0.04, bump="leather", bump_strength=0.3), dark_leather=m("dark_leather", "#402B1C", 0.6, noise=0.12, noise_scale=14, edge=0.02, bump="leather", bump_strength=0.3),
        gold=m("gold", "#DDB557", 0.33, metal=0.9, noise=0.06, edge=0.08, bump="metal", bump_strength=0.08),
        wood=m("wood", "#7E5735", 0.7, noise=0.20, noise_scale=22, edge=0.10, bump="wood", bump_strength=0.35), vine=m("vine", "#4C7A3A", 0.7, noise=0.15, noise_scale=20), sprig=m("sprig", "#5DAA5A", 0.6, noise=0.12, noise_scale=14),
        plume=m("plume", "#2E9A78", 0.6, noise=0.06), crystal=m("crystal", "#2FD6C8", 0.12, noise=0.05, emit_strength=0.9), potion=m("potion", "#54D184", 0.2, noise=0.0, emit_strength=0.45), cork=m("cork", "#A98355", 0.9, noise=0.1))


UPPER, FORE = 0.263, 0.227
HAND_R = unit((-0.30, -0.93, -0.12))


def rig():
    J = mirror_joints({
        "hips": (0, 0, 0.945), "spine": (0, 0, 1.075), "chest": (0, 0, 1.225),
        "neck": (0, 0.004, 1.398), "head": (0, 0, 1.440), "head_top": (0, 0, 1.710),
        "shoulder.L": (0.142, 0, 1.345), "elbow.L": (0.262, 0.014, 1.112), "wrist.L": (0.342, -0.038, 0.906), "hand_end.L": (0.368, -0.058, 0.830),
        "hip.L": (0.084, 0, 0.900), "knee.L": (0.094, -0.014, 0.495), "ankle.L": (0.100, 0.016, 0.090), "toe.L": (0.101, -0.115, 0.028),
    })
    wrist = (-0.308, -0.190, 1.105)                          # her right hand rests on the staff that stands beside her
    J["elbow.R"] = Vector(fp.two_bone(J["shoulder.R"], wrist, UPPER, FORE, (-0.10, 0.75, -0.62)))
    J["wrist.R"], J["hand_end.R"] = Vector(wrist), Vector(np.array(wrist) + HAND_R * 0.085)
    return J


WRIST_R, WRIST_L = Vector((-0.308, -0.190, 1.105)), Vector((0.342, -0.038, 0.906))
GRIP, UP = WRIST_R + Vector(HAND_R) * 0.068 + Vector((0.004, 0, 0)), Vector((0, 0, 1))        # the staff in her hand, its crystal up


def unit_rows(V):
    return V / np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9)


# ---- pictures ---------------------------------------------------------------------------------------------------------------------------------
def leaf_shape(x, y, a, ln, w):
    """Outline of a leaf from (x, y) along the angle a, in metres."""
    t = np.linspace(0, 1, 13)
    s = w * np.sin(np.pi * t ** 0.8) ** 1.2
    c, d = math.cos(a), math.sin(a)
    up = [(x + c * ln * k - d * q, y + d * ln * k + c * q) for k, q in zip(t, s)]
    return up + [(x + c * ln * k + d * q, y + d * ln * k - c * q) for k, q in zip(t[::-1], s[::-1])]


def vine(p, path, wide, tall, amp, step_, width, colour, flip=1):
    """An embroidered tendril along a line through (x, y) metres: a wave with a leaf in each bend."""
    path = np.array(path, dtype=float)
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    q = np.arange(0, s[-1], 0.004)
    P = np.stack([np.interp(q, s, path[:, k]) for k in (0, 1)], axis=1)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.stack([-T[:, 1], T[:, 0]], axis=1) * flip
    W = P + N * (amp * np.sin(2 * math.pi * q / step_))[:, None]

    def go(d, X, Y):
        px = lambda pts: [(X(a / wide), Y(b / tall)) for a, b in pts]                 # noqa: E731
        d.line(px(W), fill=255, width=max(2, int(width / wide * abs(X(1) - X(0)))), joint="curve")
        for i in range(int(s[-1] / step_ * 2)):
            j = int((i + 0.30) * step_ / 2 / 0.004)
            if j >= len(W) - 2:
                break
            side = 1 if i % 2 == 0 else -1
            a = math.atan2(*(T[j] * 0.75 - N[j] * side * 0.9)[::-1])
            d.polygon(px(leaf_shape(*W[j], a, 1.9 * amp, 0.55 * amp)), fill=255)
            e = W[j] + N[j] * side * 0.9 * amp
            r = 0.16 * amp
            d.ellipse([X((e[0] - r) / wide), Y((e[1] + r) / tall), X((e[0] + r) / wide), Y((e[1] - r) / tall)], fill=255)
    p.draw(go, colour)


def plume_shape(d, X, Y, wide, tall, x, y, a, ln, w, fill=255):
    """A feather for the crest: a slim leaf with notches, the quill left open."""
    t = np.linspace(0, 1, 25)
    s = w * np.sin(np.pi * np.clip(t * 0.93 + 0.05, 0, 1)) ** 0.8 * (1 - 0.18 * (np.floor(t * 9) % 2))
    c, e = math.cos(a), math.sin(a)
    for sg in (-1, 1):
        up = [(x + c * ln * k - e * q * sg, y + e * ln * k + c * q * sg) for k, q in zip(t, 0.10 * w + s)]
        lo = [(x + c * ln * k - e * q * sg, y + e * ln * k + c * q * sg) for k, q in zip(t[::-1], np.full(25, 0.10 * w))]
        d.polygon([(X(u / wide), Y(v / tall)) for u, v in up + lo], fill=fill)


def cloak_sheet(wide, tall, n=1792, m=1792):
    p = ap.Picture(n, m)
    U, W = p.grid()
    a, b = np.minimum(U, 1 - U) * wide, W * tall
    p.lay(0.40 * np.clip((np.cos(U * 2 * math.pi * 9) - 0.25) / 0.65, 0, 1), "#0F4238")
    p.lay(0.42 * step(-W, -0.32, 0.0), "#0E3A33")
    line = lambda d, at, w: np.clip((w - np.abs(d - at)) * n / wide / 2 + 0.5, 0, 1)      # noqa: E731
    for q, w in ((0.012, 0.0030), (0.082, 0.0016)):
        p.lay(np.maximum(line(a, q, w) * (b > q), line(b, q, w) * (a > q)), "#CFA44C")
    e = 0.047
    for x0, fl in ((e, 1), (wide - e, -1)):
        vine(p, [(wide / 2 + (0.02 if fl > 0 else -0.02) * -1, e), (x0, e), (x0, tall * 0.97)], wide, tall, 0.016, 0.115, 0.0034, "#D9B25C", fl)
    # the crest: a crystal in an open ring of gold, three feathers hanging from it
    x, y, R = wide / 2, tall * 0.60, 0.082

    def ring(d, X, Y):
        a = np.radians(np.linspace(118, 422, 90))
        for r0, r1 in ((R - 0.0095, R + 0.0035), (R + 0.0085, R + 0.0115)):
            w = lambda r: r1 - (r1 - r0) * np.sin((a - a[0]) / (a[-1] - a[0]) * np.pi) ** 0.5       # noqa: E731, B023
            out = [(x + r1 * math.cos(q), y + r1 * math.sin(q)) for q in a]
            d.polygon([(X(u / wide), Y(v / tall)) for u, v in out + [(x + r * math.cos(q), y + r * math.sin(q)) for q, r in zip(a[::-1], w(0)[::-1])]], fill=255)
        for q in (118, 62):                                  # its two ends, turned out to leaves
            e = math.radians(q)
            sg = 1 if q > 90 else -1
            d.polygon([(X(u / wide), Y(v / tall)) for u, v in leaf_shape(x + (R - 0.002) * math.cos(e), y + (R - 0.002) * math.sin(e), e + sg * 0.35, 0.050, 0.0095)], fill=255)
        for q in (238, 270, 302):                            # beads the feathers hang by
            e = math.radians(q)
            u, v, r = x + (R + 0.018) * math.cos(e), y + (R + 0.018) * math.sin(e), 0.0062
            d.ellipse([X((u - r) / wide), Y((v + r) / tall), X((u + r) / wide), Y((v - r) / tall)], fill=255)

    def fan(d, X, Y):
        for q, lean, ln in ((238, -7, 0.150), (302, 7, 0.150), (270, 0, 0.215)):
            e = math.radians(q)
            plume_shape(d, X, Y, wide, tall, x + (R + 0.027) * math.cos(e), y + (R + 0.027) * math.sin(e), math.radians(270 + lean), ln, 0.0205)
    for draw in (fan, ring):
        p.draw(draw, "#0F3D34", blur=3)
    for draw in (fan, ring):
        p.draw(draw, "#D9B25C")
    gem = lambda k: (lambda d, X, Y: d.polygon([(X((x + q * 0.026 * k) / wide), Y((y + r * 0.046 * k) / tall)) for q, r in ((1, 0.15), (0, 1.0), (-1, 0.15), (0, -1.0))], fill=255))       # noqa: E731
    p.draw(gem(1.22), "#D9B25C")
    p.draw(gem(1.0), "#7FE6D8")
    p.a[-1, 0] = 0
    return p


def leaf_sheet(n=512, m=1024):
    """A leaf of cloth: midrib and veins in gold thread, darker toward the edge."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    x = np.abs(U - 0.5) * 2
    p.lay(0.50 * step(x, 0.45, 1.0), "#17503F")
    p.lay(0.35 * step(W, 0.45, 1.0), "#17503F")
    p.lay(0.35 * step(-W, -0.45, -0.05), "#63B87A")

    def veins(d, X, Y):
        wd = X(1) - X(0)
        d.line([(X(0.5), Y(1.0)), (X(0.5), Y(0.03))], fill=255, width=int(0.028 * wd))
        for i in range(8):
            z = 0.90 - 0.105 * i
            for s in (-1, 1):
                d.line([(X(0.5 + s * q), Y(z - 0.16 * q - 0.22 * q * q)) for q in np.linspace(0, 0.44, 9)], fill=255, width=int(0.013 * wd), joint="curve")
    p.draw(veins, "#CFA44C")
    p.lay(np.clip((x - 0.90) / 0.02, 0, 1) * 0.95, "#CFA44C")
    p.a[-1, 0] = 0
    return p


def plume_sheet(n=256, m=768):
    p = ap.Picture(n, m)
    U, W = p.grid()
    x = np.abs(U - 0.5) * 2
    p.lay(0.75 * step(-W, -0.30, 0.0), "#E2C468")
    p.lay(0.55 * step(W, 0.72, 1.0), "#0F4A44")
    barb = np.sin((W * 1.0 + 0.16 * x) * 2 * math.pi * 26)
    p.lay(0.45 * np.clip(barb * 1.6, 0, 1), "#12594C")
    p.lay(0.35 * np.clip(-barb * 1.6 - 0.3, 0, 1), "#7FE0B4")
    p.lay(np.clip((0.07 - x) / 0.02, 0, 1), "#F0E2B8")
    p.a[-1, 0] = 0
    return p


# ---- body --------------------------------------------------------------------------------------------------------------------------------------
def figure(J):
    torso = blend(0.040, egg((0, 0.004, 1.240), (0.118, 0.087, 0.150)), egg((0, 0.002, 1.080), (0.092, 0.075, 0.120)), egg((0, 0.012, 0.930), (0.140, 0.106, 0.110)),
                  mirrored(egg((0.056, -0.060, 1.262), (0.063, 0.062, 0.064))), mirrored(egg((0.060, 0.050, 0.905), (0.072, 0.070, 0.074))),
                  mirrored(tube([(0.026, 0.018, 1.392, 0.029), (0.080, 0.010, 1.370, 0.032), (0.138, 0.002, 1.345, 0.039)])))

    def arm(s, sx):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        lp = lambda a, b, t, r: (*(a + (b - a) * t), r)                              # noqa: E731
        return tube([lp(sh, el, 0.0, 0.0405), lp(sh, el, 0.35, 0.0370), lp(sh, el, 0.75, 0.0315), lp(sh, el, 1.0, 0.0290), lp(el, wr, 0.25, 0.0315), lp(el, wr, 0.7, 0.0245), lp(el, wr, 1.02, 0.0195)])

    def leg(s, sx):
        x = lambda v: v * sx                                                          # noqa: E731
        return blend(0.02, tube([(x(0.079), 0.004, 0.915, 0.080), (x(0.084), 0.000, 0.760, 0.0720), (x(0.090), -0.010, 0.600, 0.0550), (x(0.094), -0.014, 0.500, 0.0465), (x(0.095), -0.004, 0.430, 0.0440),
                                 (x(0.097), 0.006, 0.330, 0.0440), (x(0.099), 0.014, 0.200, 0.0325), (x(0.100), 0.016, 0.100, 0.0300)]), egg((x(0.097), 0.022, 0.360), (0.042, 0.038, 0.085)))
    return ap.Figure(J, torso, arm, leg, k=0.034)


# ---- head --------------------------------------------------------------------------------------------------------------------------------------
EYES = dict(x=0.156, z=-0.030, w=0.092, up=0.049, low=0.030, tilt=0.020, gaze=-0.003, iris=0.052, lash=0.017, wing=0.018,
            brow=[(0.066, 0.098), (0.115, 0.112), (0.175, 0.119), (0.240, 0.106), (0.292, 0.074)], brow_w=[0.014, 0.021, 0.018, 0.012, 0.002])


def head_parts(M):
    head = ip.Head(HEAD_C, HEAD_H, (0, 0.018, 1.395), 0.034, fem=1.0)
    o = head.skin(M["skin"], 1.350, 4.6, tris=5200)
    o["texel"] = 2.4
    bm = bmesh.new()                                         # what the hair and the hood cover
    bm.from_mesh(o.data)
    P = lambda f: (np.array(f.calc_center_median()) - head.c) / head.h                # noqa: E731
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (lambda p: p[1] > 0.10 and p[2] > -0.15 or p[2] > 0.40)(P(f))], context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    rng = np.random.default_rng(12)
    freckles = []
    for _ in range(34):
        x, z = rng.normal(0, 0.115), -0.120 + rng.normal(0, 0.028)
        freckles.append(([(x, z), (x + 0.002, z)], rng.uniform(0.006, 0.010), "#B87552", 0.8))
    fp.complexion(head, o, M["skin"], [(0.215, -0.150, 0.095, 0.062, "#E26F5A", 0.40), (0, -0.160, 0.050, 0.040, "#DE7058", 0.32), (0.160, 0.036, 0.120, 0.036, "#B5664E", 0.34), (0.255, 0.000, 0.040, 0.030, "#2E8C70", 0.25),
                                        (0, -0.335, 0.060, 0.022, "#B9705A", 0.35)], freckles)
    parts = [(o, "skinned")] + ip.eyes(head, M, EYES) + ip.lips(head, M["lip"], M["lip_dark"], w=0.070, up=0.017, low=0.023, smile=0.009)
    return head, parts


def hair(head, over, M):
    """Auburn: a swept fringe under the hood, loose locks before the right shoulder, a plait before the left. over: the field of what they fall on."""
    h, c = head.h, np.array(head.c)
    scalp = ap.grow(head.face, 0.006)
    axis = c + np.array([0, 0.06 * h, 0])
    parts = []
    add = lambda o, bone="head": parts.append((o, bone))                             # noqa: E731

    def at(az, z, off):
        a = math.radians(az)
        d = np.array([math.sin(a), -math.cos(a), 0])
        return ap.sdf.cast(scalp, [axis + d * h + (0, 0, z * h)], -d, reach=h)[0][0] + d * off
    away = lambda P: unit_rows((P - axis) * (1, 1, 0.25))                             # noqa: E731

    def edge(P):
        x, y, z = np.abs(P[:, 0] - c[0]) / h, (P[:, 1] - c[1]) / h, (P[:, 2] - c[2]) / h
        return (z > np.interp(x, [0, 0.10, 0.20, 0.27, 0.32, 0.36], [0.330, 0.318, 0.255, 0.150, 0.045, -0.02])) & (y < 0.25)
    add(ap.sdf.mesh("hair_cap", scalp, c - np.array((0.45, 0.5, 0.2)) * h, c + np.array((0.45, 0.40, 0.6)) * h, 0.0060, M["hair"], keep=edge, tris=800))
    # the fringe, parted over her left eye
    sweeps = [([(12, 0.420), (-4, 0.375), (-22, 0.250), (-38, 0.080), (-47, -0.060)], 0.064), ([(14, 0.440), (-14, 0.390), (-38, 0.260), (-56, 0.070), (-64, -0.130)], 0.074), ([(16, 0.450), (-26, 0.410), (-52, 0.270), (-70, 0.060), (-74, -0.190)], 0.078),
              ([(10, 0.410), (4, 0.345), (-8, 0.235), (-20, 0.130)], 0.046), ([(16, 0.420), (26, 0.355), (38, 0.220), (49, 0.050), (54, -0.080)], 0.062), ([(16, 0.440), (36, 0.380), (55, 0.240), (66, 0.040), (71, -0.170)], 0.070),
              ([(18, 0.450), (46, 0.400), (66, 0.250), (78, 0.030), (80, -0.200)], 0.074), ([(14, 0.415), (20, 0.350), (28, 0.250), (33, 0.150)], 0.036)]
    for i, (way, w) in enumerate(sweeps):
        n = len(way)
        P = ip.smooth([at(a, z, (0.004, 0.012, 0.016, 0.014, 0.010)[k] + 0.0018 * (i % 3)) for k, (a, z) in enumerate(way)], 12)
        w *= 1.35 * h
        add(ip.clump(f"fringe{i}", P, away(P), [0.45 * w, 0.9 * w, 1.05 * w, 0.8 * w, 0.45 * w, 0.0][: n + 1], [0.005, 0.009, 0.010, 0.008, 0.005, 0.0], M["hair_lit" if i in (1, 4) else "hair"], across=5))
    # locks from the temples down over the front of the capelet
    chains = {}
    for sx, s in ((-1, "R"), (1, "L")):
        tops = [at(sx * a, z, o) for a, z, o in ((38, 0.330, 0.008), (49, 0.120, 0.013), (52, -0.120, 0.016))]
        if s == "R":
            for k, (dx, end, w) in enumerate(((0.0, 1.110, 0.034), (0.022, 1.150, 0.028), (-0.018, 1.165, 0.026), (0.036, 1.205, 0.020))):
                hang = [(-0.074 - 0.3 * dx, -0.074, 1.462), (-0.076 - 0.6 * dx, -0.108, 1.400), (-0.090 - dx, -0.140, 1.300), (-0.090 - dx, -0.150, 0.5 * (1.290 + end)), (-0.080 - 0.8 * dx, -0.150, end)]
                P = ip.smooth(tops + [np.array(q) for q in hang], 24)
                P[8:] = ip.push_out(over, P[8:], 0.010 + 0.003 * k)
                P = ip.smooth(P[::3], 20)
                P[:, 0] += 0.004 * np.sin(np.linspace(0, 7 + k, len(P)))
                if k == 0:
                    chains[s] = bc.spring("lockR", ip.smooth(P[P[:, 2] < c[2] - 0.30 * h], 5), "head")
                out = unit_rows(np.stack([np.full(len(P), -0.45), np.full(len(P), -1.0), np.zeros(len(P))], axis=1) * 0.6 + 0.4 * away(P))
                add(ip.clump(f"lockR{k}", P, out, [0.5 * w, 0.9 * w, w, w, 0.8 * w, 0.5 * w, 0.0], [0.006, 0.010, 0.011, 0.010, 0.008, 0.005, 0.0], M["hair_lit" if k == 1 else "hair"], across=5), chains[s])
        else:
            hang = [(0.074, -0.076, 1.460), (0.078, -0.110, 1.400), (0.090, -0.140, 1.300), (0.090, -0.152, 1.200), (0.084, -0.152, 1.105)]
            P = ip.smooth(tops + [np.array(q) for q in hang], 60)
            P[20:] = ip.push_out(over, P[20:], 0.019)
            P = ip.smooth(P[::6], 60)
            low = P[P[:, 2] < c[2] - 0.30 * h]
            chains[s] = bc.spring("braidL", ip.smooth(low, 5), "head")
            out = unit_rows(np.stack([np.full(len(P), 0.45), np.full(len(P), -1.0), np.zeros(len(P))], axis=1) * 0.6 + 0.4 * away(P))
            T = unit_rows(np.gradient(P, axis=0))
            side = np.cross(T, out)
            k0 = int(np.nonzero(P[:, 2] < c[2] - 0.05 * h)[0][0])
            grow_ = np.clip((np.arange(len(P)) - k0) / 8, 0, 1)
            taper = np.interp(np.linspace(0, 1, len(P)), [0, 0.75, 1.0], [1.0, 0.95, 0.62])
            for j in range(3):                               # three strands wound over each other
                ph = np.maximum(0, np.arange(len(P)) - k0) / 7.2 * 2 * math.pi / 2 + 2 * math.pi * j / 3
                Q = P + side * (0.0135 * np.cos(ph) * grow_ * taper)[:, None] + out * (0.0070 * np.sin(2 * ph) * grow_ * taper)[:, None]
                add(rope(f"plait{j}", Q, 0.0118 * taper, M["hair_lit" if j == 1 else "hair"], sides=7), chains[s])
            e, t = P[-1], T[-1]
            for z, r in ((0.0, 0.0165), (-0.012, 0.0150)):
                add(torus(f"plait_ring{z}", Vector(e - t * z), r, 0.0042, M["gold"], seg=ip.fewer(18, 9), mseg=ip.fewer(6, 4)), chains[s])
            for j in range(5):
                g = 2 * math.pi * j / 5
                q = np.array([math.cos(g), 0.7 * math.sin(g), 0])
                Q = ip.smooth([e + q * 0.007, e + q * 0.014 - (0, 0, 0.022), e + q * 0.005 - (0, 0, 0.062)], 7)
                add(ip.clump(f"plait_tail{j}", Q, np.array([unit(q + (0, 0, 0.01))] * len(Q)), [0.012, 0.018, 0.012, 0.0], [0.006, 0.008, 0.005, 0.0], M["hair_lit" if j % 2 else "hair"], across=3), chains[s])
            Q = ip.smooth([e + (0.012, -0.012, 0.004), e + (0.018, -0.018, -0.040), e + (0.022, -0.016, -0.110)], 9)
            add(plume("plait_plume", Q, (0.85, -0.5, 0.0), 0.027, M), chains[s])
    return parts


def plume(name, P, side, w, M, thick=0.0016):
    """A feather along P with its picture on it."""
    return ap.tape(name, P, np.array([unit(side)] * len(P)), [0.25 * w, 0.75 * w, w, w, 0.9 * w, 0.60 * w, 0.06 * w], M["plume"], thick=thick, across=4, uv=((0.0, 0.0), (1.0, 1.0)), crown=0.10 * w, up=unit(np.cross(unit(side), P[-1] - P[0])))


# ---- hood, capelet, cloak --------------------------------------------------------------------------------------------------------------------------
def mantle_field(J, fig):
    """What the capelet lies on: it follows the shoulders and hangs from there, wide enough for the arms under it."""
    top = blend(0.060, ap.grow(fig.torso, 0.024), ap.grow(fig.arms["L"], 0.026), ap.grow(fig.arms["R"], 0.026), cone((0, 0.014, 1.440), (0, 0.010, 1.360), 0.070, 0.116))
    body = ap.grow(fig.torso, 0.021)
    slope = {sx: (np.array(J[f"elbow.{s}"]) - np.array(J[f"shoulder.{s}"])) / (J[f"shoulder.{s}"][2] - J[f"elbow.{s}"][2]) for s, sx in (("L", 1), ("R", -1))}
    z0 = 1.318

    def f(P):
        d, Q = np.maximum(0, z0 - P[:, 2]), P.copy()
        for sx, v in slope.items():
            on = step(P[:, 0] * sx, 0.03, 0.17) * d
            Q[:, 0] -= on * np.clip(v[0], -0.75, 0.75)
            Q[:, 1] -= on * np.clip(v[1], -0.4, 0.4)
        Q[:, :2] = (Q[:, :2] - (0, 0.01)) / (1 + 0.45 * d)[:, None] + (0, 0.01)
        Q[:, 2] = np.maximum(P[:, 2], z0)
        a = np.arctan2(P[:, 0], -(P[:, 1] - 0.01))
        fold = 0.0085 * step(d, 0.0, 0.13) * (np.abs(np.sin(a * 8 + 0.4 * np.sin(3 * a))) ** 0.8 - 0.4)
        return smin(top(Q), body(P), 0.03) * 0.9 - fold
    return f


OPEN = lambda z: 0.012 + 0.42 * np.maximum(0, 1.372 - z)                              # noqa: E731  (half the capelet's opening in front)
HEM = lambda x, y: 1.225 - 0.045 * step(y, -0.02, 0.10) - 0.020 * step(np.abs(x), 0.10, 0.20)          # noqa: E731


def hood_field(F):
    """The hood, and the yoke it runs out into on the capelet F."""
    c, h = np.array(HEAD_C), HEAD_H
    s = lambda x, y, z: tuple(c + np.array((x, y, z)) * h)                            # noqa: E731
    f = blend(0.055, egg(s(0, 0.105, 0.095), (0.515 * h, 0.605 * h, 0.590 * h)), cone(s(0, 0.24, 0.30), s(0, 0.64, 0.05), 0.360 * h, 0.190 * h),
              cone(s(0, 0.24, -0.12), (0, 0.030, 1.425), 0.420 * h, 0.108), cone((0, 0.016, 1.450), (0, 0.012, 1.385), 0.088, 0.122))

    def folded(P):
        q = (P - c) / h
        g = smin(f(P) + 0.045 * step(1.478 - P[:, 2], 0.0, 0.075), F(P) - 0.0045, 0.045)      # lies flat where it ends
        a = np.arctan2(q[:, 0], q[:, 1] - 0.1)               # folds running from the point of the hood down to the collar
        return g - 0.0105 * (np.abs(np.sin(a * 3.5 + 0.3 * np.sin(3 * a))) ** 0.8 - 0.45) * step(q[:, 1], -0.10, 0.35) * step(-q[:, 2], -0.35, 0.30) * step(q[:, 2], -0.95, -0.60)
    return folded


def arch(z):
    """Half the hood's opening, degrees from the front, at the height z (metres)."""
    q = (np.asarray(z, dtype=float) - HEAD_C[2]) / HEAD_H
    w = 63 * np.sqrt(np.clip(1 - ((q + 0.10) / 0.62) ** 2, 0, 1)) ** 0.85
    return np.where(q < -0.10, np.interp(q, [-0.80, -0.45, -0.10], [36, 55, 63]), w)


YOKE = lambda deg: np.interp(deg, [0, 30, 60, 90, 130, 180], [1.378, 1.387, 1.418, 1.435, 1.400, 1.350])          # noqa: E731  (where the hood ends, by degrees from the front)


def hood(fig, F, M):
    c, h, f = np.array(HEAD_C), HEAD_H, hood_field(F)
    az = lambda P: np.degrees(np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - c[1] - 0.05 * h)))       # noqa: E731

    def skinned(o):                                          # it turns with the head, its yoke stays on the shoulders
        P = ap.sdf.points(o)
        up = step(P[:, 2], 1.410, 1.520)
        W = fig.weights(P, False)
        W = {k: w * (1 - up) for k, w in W.items()}
        W["head"] = up
        ap.sdf.skin(o, W)
        return o, "skinned"
    o = ap.sdf.mesh("hood", f, (-0.21, -0.20, 1.335), (0.21, 0.32, 1.76), 0.0062, M["cloak"], keep=lambda P: (az(P) > arch(P[:, 2])) & (P[:, 2] > YOKE(az(P))) & (np.abs(P[:, 0]) < 0.185), tris=3000)
    o["texel"] = 1.15
    o.data.materials.append(M["cloak_in"])
    n, edge = len(o.data.vertices), ap.near_edge(o, 5) if bc.DETAIL == 1 else None
    m = bc.solidify(o, 0.0050)
    m.offset, m.material_offset, m.material_offset_rim = -1, 1, 0
    bc.apply_modifiers(o)
    ap.unline(o, n, edge)
    bc.shade(o, True, 50)
    out = [skinned(o)]

    def at(deg, z):
        a = math.radians(deg)
        d = np.array([math.sin(a), -math.cos(a), 0])
        return ap.sdf.cast(f, [np.array([c[0], c[1] + 0.05 * h, z]) + d * 0.3], -d, reach=0.3)[0][0]
    top = HEAD_C[2] + 0.519 * HEAD_H
    zs = np.concatenate([np.linspace(1.386, 1.520, 9), 1.520 + (top - 1.520) * np.sin(np.linspace(0, math.pi / 2, 13)[1:])])
    side = np.array([at(float(arch(z)), z) for z in zs])
    path = ip.smooth(np.concatenate([side, side[:-1][::-1] * (-1, 1, 1)]), 56)
    out.append(skinned(ip.band("hood_trim", f, path, 0.0165, M["thread"], lift=0.0012, thick=0.0026, across=3)))
    out.append(skinned(rope("hood_edge", ap.sdf.snap(f, path, 0.0002), 0.0040, M["gold"])))
    e = float(arch(1.386))
    ring = np.array([at(g, float(YOKE(min(g, 360 - g)))) for g in np.linspace(e, 360 - e, 60)])
    out.append(skinned(rope("yoke_edge", ap.sdf.snap(f, ring, 0.0002), 0.0034, M["gold"])))
    return out


def capelet(J, fig, F, M):
    parts = []
    add = lambda o: parts.append((fig.skin(o, False), "skinned"))                    # noqa: E731

    def keep(P):
        front = P[:, 1] < 0
        return (P[:, 2] > HEM(P[:, 0], P[:, 1])) & (P[:, 2] < 1.456) & ~(front & (np.abs(P[:, 0]) < OPEN(P[:, 2]))) & (np.hypot(P[:, 0], P[:, 1] - 0.012) > 0.094)
    o = fig.shell("capelet", F, ((-0.42, -0.28, 1.13), (0.42, 0.24, 1.46)), M["cloak"], keep=keep, step_mm=7.0, tris=3000, wall=0.0045, rim=M["gold"], hand=False)
    o["texel"] = 1.15
    parts.append((o, "skinned"))
    # the border: along the front edges and round the hem
    path = []
    for z in np.linspace(1.368, 1.232, 8):
        path.append(ap.sdf.cast(F, [(float(OPEN(z)), -0.4, z)], (0, 1, 0))[0][0])
    a0 = math.atan2(path[-1][1], path[-1][0])
    for a in np.linspace(a0, math.pi - a0, 64)[1:-1]:
        d = np.array([math.cos(a), math.sin(a), 0])
        q = np.array([0, 0, 1.2])
        for _ in range(4):
            q = ap.sdf.cast(F, [np.array([0, 0, 0]) + d * 0.45 + (0, 0, float(HEM(np.array([q[0]]), np.array([q[1]]))[0]))], -d, reach=0.45)[0][0]
        path.append(q)
    path = np.array(path)
    path = ip.smooth(np.concatenate([path, path[:8][::-1] * (-1, 1, 1)]), 84)
    inner = ap.sdf.snap(F, path + 0, 0.0)
    add(rope("capelet_edge", ap.sdf.snap(F, path, 0.0004), 0.0040, M["gold"]))
    away = ap.beside(F, inner, 0.013)
    if np.mean(away[20:60, 2]) < np.mean(inner[20:60, 2]):
        away = ap.beside(F, inner, -0.013)
    add(ip.band("capelet_trim", F, away, 0.0150, M["thread"], lift=0.0010, thick=0.0024, across=3))
    # the clasp: a crystal in gold, two feathers under it
    q = ap.sdf.cast(F, [(0.0, -0.4, 1.352)], (0, 1, 0))[0][0] + np.array([0, -0.006, 0])
    turn_ = Matrix.Rotation(math.pi / 2, 4, "X")
    o = lathe("clasp", [(-0.006, 0.0260), (0.0030, 0.0275), (0.0060, 0.0250), (0.0050, 0.0200), (0.0080, 0.0185), (0.0085, 0.0150), (0.0050, 0.0140)], Vector((0, 0, 0)), M["gold"], n=ip.fewer(28, 12))
    o.data.transform(Matrix.Translation(Vector(q)) @ turn_)
    parts.append((o, "chest"))
    parts.append((bc.ellipsoid("clasp_gem", Vector(q + (0, -0.006, 0)), (0.0140, 0.0085, 0.0140), M["crystal"], ip.fewer(16, 8), ip.fewer(9, 5)), "chest"))
    for i in range(8):
        a = 2 * math.pi * i / 8
        parts.append((stud(f"clasp_stud{i}", q + (0.0225 * math.cos(a), -0.0055, 0.0225 * math.sin(a)), 0.0030, M["gold"], (0, -1, 0)), "chest"))
    for sx in (-1, 1):
        P = ip.smooth([q + (0.010 * sx, 0.002, -0.018), q + (0.024 * sx, 0.000, -0.052), q + (0.040 * sx, 0.006, -0.112)], 9)
        parts.append((plume(f"clasp_plume{sx}", P, (0.92, 0.0, 0.30 * sx), 0.024, M), "chest"))
    return parts


CLOAK = dict(z0=1.330, z1=0.300, a0=13.0, a1=167.0)


def cloak(J, fig, F, M):
    C = CLOAK
    n, m = ip.fewer(72, 22), ip.fewer(24, 9)
    rows = []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            u = i / n
            a = math.radians(C["a1"] + (C["a0"] - C["a1"]) * u)
            r = 0.128 + 0.227 * k ** 0.85
            fold = (0.003 + 0.020 * k) * (abs(math.sin(u * math.pi * 9)) ** 0.8 - 0.55)
            r += fold
            row.append((r * 1.02 * math.cos(a), 0.012 + r * (0.80 + 0.10 * k) * math.sin(a), C["z0"] + (C["z1"] - C["z0"]) * k + 0.018 * k * math.cos((u - 0.5) * math.pi * 2)))
        rows.append(row)
    rows = np.array(rows)
    under = blend(0.03, ap.grow(fig.torso, 0.012), ap.grow(fig.lower, 0.02))
    for j in range(m + 1):
        z = rows[j][:, 2]
        inside = (z > 1.165) & (F(rows[j]) > -0.010)         # it comes out from beneath the capelet
        if inside.any():
            rows[j][inside] = ap.sdf.snap(F, rows[j][inside], -0.010, steps=8)
            rows[j][:, 2] = z
        rows[j] = ip.push_out(under, rows[j], 0.004 + 0.010 * j / m)
        if j:                                                # and falls away from there no faster than cloth does
            a, b = rows[j - 1], rows[j]
            r0, r1 = (np.linalg.norm(q[:, :2] - (0, 0.012), axis=1) for q in (a, b))
            most = r0 + 0.62 * (a[:, 2] - b[:, 2])
            b[:, :2] = (0, 0.012) + (b[:, :2] - (0, 0.012)) * np.minimum(1, most / r1)[:, None]
    wide = np.linalg.norm(np.diff(rows[int(0.7 * m)], axis=0), axis=1).sum()
    ip.painted([M["cloak"]], cloak_sheet(wide, C["z0"] - C["z1"]))
    pics = np.array([[(0.002 + 0.996 * i / n, 0.998 - 0.996 * j / m) for i in range(n + 1)] for j in range(m + 1)]).reshape(-1, 2)
    o = ip.grid_mesh("cloak", rows, M["cloak"])
    if sum(f.normal.y for f in o.data.polygons) < 0:
        o.data.flip_normals()
    ip.paint_at(o, pics, ip.widths(rows))
    lined(o, 0.0042, M["cloak_in"], M["gold"])
    o["texel"] = 1.25
    names = []
    for i, u in enumerate((0.03, 0.22, 0.41, 0.59, 0.78, 0.97)):
        names.append(f"capeC{i}")
        bc.spring(names[-1], [rows[int(round(q * m))][int(round(u * n))] for q in (0.13, 0.30, 0.47, 0.64, 0.82, 1.0)], "chest")
    return [(o, "spring:" + ",".join(names))]


# ---- clothes -----------------------------------------------------------------------------------------------------------------------------------
def dress(J, fig, M):
    """Linen shirt, leather bodice laced in front, belts, a skirt of leaves."""
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    J_ = {k: np.array(v) for k, v in J.items()}

    def sleeve(s):
        sh, el, wr = J_[f"shoulder.{s}"], J_[f"elbow.{s}"], J_[f"wrist.{s}"]
        d, e = el - sh, wr - el

        def f(P):
            t, q = (P - sh) @ d / (d @ d), (P - el) @ e / (e @ e)
            along = np.where(q > 0, 1 + q, np.minimum(t, 1))
            full = np.interp(along, [0.0, 0.35, 0.75, 1.10, 1.32, 1.46, 1.60], [0.012, 0.018, 0.024, 0.027, 0.020, 0.006, 0.006])
            w = np.cross(d / np.linalg.norm(d), [0, 1, 0])
            g = np.arctan2((P - sh) @ np.array([0, 1.0, 0]), (P - sh) @ w)
            fold = np.interp(along, [0.2, 0.8, 1.3, 1.46], [0.0, 0.0020, 0.0036, 0.0010]) * np.sin(g * 9 + 4 * along) + 0.0022 * np.sin(along * 34 + 2 * g) * np.interp(along, [0.6, 1.0, 1.3], [0, 1, 0])
            return fig.arms[s](P) - full - fold
        return f
    shirt = blend(0.028, ap.grow(fig.torso, 0.0055), sleeve("L"), sleeve("R"))

    def keep(P):
        ok = (P[:, 2] > 1.02) | (np.abs(P[:, 0]) > 0.16)
        for s in "LR":
            el, wr = J_[f"elbow.{s}"], J_[f"wrist.{s}"]
            ok &= ~((fig.arms[s](P) < 0.05) & (fig.torso(P) > 0.02) & ((P - el) @ (wr - el) / ((wr - el) @ (wr - el)) > 0.50))
        return ok & ~((np.hypot(P[:, 0], P[:, 1] - 0.014) < 0.048) & (P[:, 2] > 1.38))
    add(fig.shell("shirt", shirt, ((-0.46, -0.27, 0.93), (0.42, 0.18, 1.44)), M["linen"], keep=keep, step_mm=6.0, tris=4200, hand=False))
    # bodice
    body = ap.grow(fig.torso, 0.0095)
    top = lambda x, y: np.where(y < 0, 1.262 + 0.040 * np.exp(-((np.abs(x) - 0.062) / 0.040) ** 2) - 0.012 * np.exp(-(x / 0.02) ** 2), 1.290)           # noqa: E731
    low = lambda x, y: 1.020 - 0.045 * np.exp(-(np.abs(x) / 0.050)) * (y < 0)         # noqa: E731
    box = BOX(0.22, -0.18, 0.16, 0.93, 1.34)
    add(fig.shell("bodice", body, box, M["leather"], keep=lambda P: (P[:, 2] < top(P[:, 0], P[:, 1])) & (P[:, 2] > low(P[:, 0], P[:, 1])) & (np.abs(P[:, 0]) < 0.17), step_mm=5.0, tris=2600, wall=0.0045, rim=M["gold"], hand=False))

    def ring(z_of, off, n=64):
        out = []
        for a in np.linspace(-math.pi / 2, 1.5 * math.pi, n, endpoint=False):
            d = np.array([math.cos(a), math.sin(a), 0])
            q = np.array([0.0, -0.1, 1.2])
            for _ in range(4):
                q = ap.sdf.cast(body, [d * 0.3 + (0, 0, float(z_of(np.array([q[0]]), np.array([q[1]]))[0]))], -d, reach=0.3)[0][0]
            out.append(q)
        return ap.sdf.snap(body, np.array(out), off)
    for nm, z_of in (("top", top), ("low", lambda x, y: low(x, y) + 0 * x)):
        add(fig.skin(rope(f"bodice_{nm}", ring(z_of, 0.0010), 0.0040, M["gold"], closed=True), False))
    for sx in (-1, 1):                                       # seams, eyelets, the lace
        for i, (x0, x1) in enumerate(((0.050, 0.030), (0.094, 0.066))):
            P = np.array([ap.sdf.cast(body, [(sx * (x1 + (x0 - x1) * t), -0.35, 1.012 + (0.226 if i == 0 else 0.250) * t)], (0, 1, 0))[0][0] for t in np.linspace(0, 1, 12)])
            add(fig.skin(rope(f"seam{sx}{i}", ap.sdf.snap(body, P, 0.0005), 0.0026, M["dark_leather"], sides=5), False))
    holes = {}
    for i in range(6):
        z = 1.030 + 0.038 * i
        for sx in (-1, 1):
            q = ap.sdf.cast(body, [(sx * (0.0165 + 0.0008 * i), -0.35, z)], (0, 1, 0))[0][0]
            holes[i, sx] = q + np.array([0, -0.0035, 0])
            add(fig.skin(torus(f"eyelet{i}{sx}", Vector(q + (0, -0.0010, 0)), 0.0046, 0.0016, M["gold"], rot=(math.pi / 2, 0, 0), seg=ip.fewer(10, 6), mseg=ip.fewer(5, 3)), False))
    for i in range(5):
        for sx in (-1, 1):
            a, b = holes[i, sx], holes[i + 1, -sx]
            mid = (a + b) / 2 + (0, -0.0035 - 0.0015 * (sx > 0), 0)
            add(fig.skin(rope(f"lace{i}{sx}", ip.smooth([a, mid, b], 6), 0.0019, M["linen"], sides=4), False))
    for sx in (-1, 1):                                       # its bow
        k = (holes[5, 1] + holes[5, -1]) / 2 + (0, -0.004, 0)
        loop = [k, k + (0.016 * sx, -0.004, 0.009), k + (0.030 * sx, -0.003, 0.003), k + (0.020 * sx, -0.003, -0.007), k]
        add(fig.skin(rope(f"lace_loop{sx}", ip.smooth(loop, 12), 0.0019, M["linen"], sides=4), False))
        add(fig.skin(rope(f"lace_end{sx}", ip.smooth([k, k + (0.012 * sx, -0.005, -0.018), k + (0.016 * sx, -0.004, -0.046)], 7), 0.0019, M["linen"], sides=4), False))
    # skirt: pleats, and leaves lying over them
    around = lambda z, off: 0.112 + 0.120 * np.clip((1.002 - z) / 0.34, 0, 1.15) ** 0.85 + off * (0.20 + 0.80 * np.clip((1.002 - z) / 0.10, 0, 1))          # noqa: E731
    chains = bc.radial_springs("skirt", 0.965, 0.640, 0.135, 0.262, n=12, segs=3, parent="hips", yscale=0.86)
    under = ap.grow(fig.lower, 0.004)
    ip.painted([M["leaf"]], leaf_sheet())
    ip.painted([M["plume"]], plume_sheet())
    a = ap.pleated("skirt", M["skirt"], M["gold"], 1.000, 0.112, 0.660, 0.232, lambda d: 0.690 - 0.045 * float(step(np.array([d]), 60, 170)[0]), pleats=20, amp=0.013, rows=9, under=under, start=90.0)
    a["texel"] = 1.1
    parts.append((a, chains))
    for layer, (degs, z1, off, w) in enumerate((((0, 45, 90, 135, 180, 225, 270, 315), 0.610, 0.020, 0.072), ((24, 68, 112, 156, 204, 248, 292, 336), 0.675, 0.030, 0.066))):
        for i, deg in enumerate(degs):
            if layer == 0 and deg == 0:
                z1_ = 0.660
            else:
                z1_ = z1 - 0.030 * abs(math.sin(math.radians(deg / 2)))
            n, m = ip.fewer(6, 3), ip.fewer(11, 5)
            rows, pics = [], []
            for j in range(m + 1):
                k = j / m
                wd = w * float(np.interp(k, [0, 0.12, 0.40, 0.65, 0.85, 0.95, 1.0], [0.62, 0.72, 1.0, 0.92, 0.55, 0.24, 0.02]))
                z = 1.002 + (z1_ - 1.002) * k
                r = around(z, off) + 0.012 * k ** 3
                row = []
                for q in range(n + 1):
                    u = 2 * q / n - 1
                    a_ = math.radians(deg - 90) + u * wd / r
                    rr = r - 0.010 * u * u * min(1, 2 * k) + 0.004 * (1 - abs(u)) * min(1, 3 * k)
                    row.append((rr * math.cos(a_), rr * math.sin(a_) * 0.86, z + 0.006 * abs(u) * k))
                    pics.append((0.5 + 0.496 * u, 0.998 - 0.996 * k))
                rows.append(row)
            rows = np.array(rows)
            for j in range(m + 1):
                rows[j] = ip.push_out(under, rows[j], 0.006 + off * (0.2 + 0.3 * min(1, 4 * j / m)))
            o = facing(ip.grid_mesh(f"leaf{layer}{i}", rows, M["leaf"]), (0.0, 0.0))
            ip.paint_at(o, np.array(pics), ip.widths(rows))
            lined(o, 0.0030, M["skirt"], M["thread"])
            o["texel"] = 1.25
            parts.append((o, chains))
    # belts
    on_leaves = lambda P: (np.hypot(P[:, 0], P[:, 1] / 0.86) - around(P[:, 2], 0.031) - 0.002) * 0.88              # noqa: E731
    waist = lambda P: smin(np.minimum(fig.torso(P), fig.lower(P)) - 0.0150, on_leaves(P), 0.012)                   # noqa: E731
    rings = {}
    for nm, z, tl, wd, mat, f in (("belt", 1.010, 0.0, 0.036, "dark_leather", waist), ("belt_low", 0.952, 0.034, 0.022, "leather", on_leaves)):
        R = ap.ring_path(f, z, tilt=lambda a, tl=tl: -0.010 * max(0.0, -math.sin(a)) - tl * math.cos(a), centre=(0.0, 0.002), n=48, start=math.pi / 2)
        rings[nm] = R
        add(ip.band(nm, f, R, wd, M[mat], lift=0.0010, thick=0.0046, across=3, closed=True), "hips")
        for dz in (-0.5, 0.5):
            Q = ap.sdf.snap(f, ap.beside(f, np.concatenate([R[-3:-1], R[:-1], R[:2]]), dz * (wd - 0.008))[2:-2], 0.0060)
            add(rope(f"{nm}_line{dz}", Q, 0.0018, M["thread"], closed=True, sides=4), "hips")
        if nm == "belt":
            q = ap.sdf.cast(f, [(0.0, -0.4, z - 0.010)], (0, 1, 0))[0][0] + np.array([0, -0.0075, 0])
            o = lathe("buckle", [(-0.004, 0.0250), (0.0030, 0.0262), (0.0055, 0.0240), (0.0045, 0.0190), (0.0030, 0.0180), (0.0030, 0.0130), (0.0060, 0.0118), (0.0062, 0.0095), (0.0040, 0.0088)], Vector((0, 0, 0)), M["gold"], n=ip.fewer(24, 12))
            o.data.transform(Matrix.Translation(Vector(q)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
            add(o, "hips")
            add(bc.ellipsoid("buckle_gem", Vector(q + (0, -0.003, 0)), (0.0090, 0.0055, 0.0090), M["crystal"], ip.fewer(12, 6), ip.fewer(8, 4)), "hips")

    def ring_at(deg, dz, out):                               # a point on the low belt, degrees from the front toward her left
        R = rings["belt_low"]
        g = np.degrees(np.arctan2(R[:, 0], -(R[:, 1] - 0.002)))
        q = R[int(np.argmin(np.abs((g - deg + 180) % 360 - 180)))]
        a = math.radians(deg - 90)
        return q + np.array([math.cos(a) * out, math.sin(a) * out, dz])
    for i, (deg, size) in enumerate(((-64, (0.018, 0.032, 0.034)), (-112, (0.017, 0.028, 0.030)))):
        a = math.radians(deg - 90)
        d = np.array([math.cos(a), math.sin(a), 0])
        q = ring_at(deg, -0.026, 0.0235)
        add(rounded_box(f"pouch{i}", Vector(q), size, M["leather"], 0.011, 3, rot=(0, 0, a), taper_bottom=1.10), "hips")
        add(rounded_box(f"pouch_flap{i}", Vector(q + d * 0.004 + (0, 0, 0.016)), (size[0] + 0.002, size[1] + 0.003, 0.019), M["dark_leather"], 0.008, 3, rot=(0, 0, a)), "hips")
        add(stud(f"pouch_stud{i}", q + d * (size[0] + 0.006) + (0, 0, 0.003), 0.0055, M["gold"], d), "hips")
    for i, (deg, mat) in enumerate(((52, "crystal"), (68, "potion"), (84, "crystal"))):          # vials in loops
        q = ring_at(deg, -0.002, 0.0165)
        add(lathe(f"vial{i}", [(-0.040, 0.0010), (-0.038, 0.0080), (-0.030, 0.0105), (-0.004, 0.0105), (0.006, 0.0070), (0.014, 0.0062)], Vector(q), M[mat], n=ip.fewer(12, 7)), "hips")
        add(lathe(f"vial_cork{i}", [(0.012, 0.0072), (0.017, 0.0076), (0.028, 0.0068), (0.029, 0.0008)], Vector(q), M["cork"], n=ip.fewer(9, 5)), "hips")
        add(torus(f"vial_band{i}", Vector(q + (0, 0, -0.014)), 0.0112, 0.0018, M["gold"], seg=ip.fewer(14, 7), mseg=ip.fewer(5, 3)), "hips")
        add(torus(f"vial_neck{i}", Vector(q + (0, 0, 0.010)), 0.0074, 0.0016, M["gold"], seg=ip.fewer(12, 6), mseg=ip.fewer(5, 3)), "hips")
    return parts


def arms(J, fig, M):
    """Laced bracers with a gold leaf, hands: the right one closed round the staff."""
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    J_ = {k: np.array(v) for k, v in J.items()}
    for s, sx in (("L", 1), ("R", -1)):
        el, wr = J_[f"elbow.{s}"], J_[f"wrist.{s}"]
        fa = wr - el
        t = lambda P, el=el, fa=fa: (P - el) @ fa / (fa @ fa)                         # noqa: E731
        brace = lambda P, s=s, t=t: fig.arms[s](P) - 0.0075 - 0.0045 * step(-t(P), -0.52, -0.40)          # noqa: E731
        lo, hi = np.minimum(el, wr) - 0.10, np.maximum(el, wr) + 0.10
        add(fig.shell(f"bracer{s}", brace, (lo, hi), M["leather"], keep=lambda P, t=t: (t(P) > 0.40) & (t(P) < 0.985), step_mm=4.2, tris=1000, wall=0.0035, rim=M["gold"], hand=False))
        for q, r in ((0.41, 0.0036), (0.978, 0.0032)):
            add(fig.skin(rope(f"bracer_edge{s}{q}", ap.round_limb(brace, el, wr, q), r, M["gold"], closed=True), False))
        for q in (0.52, 0.86):
            add(fig.skin(ip.band(f"bracer_strap{s}{q}", brace, ap.round_limb(brace, el, wr, q), 0.0105, M["dark_leather"], lift=0.0008, thick=0.0024, across=2, closed=True), False))
        # a leaf of gold on the outer side
        d, out = unit(fa), unit(np.array([sx, -0.25, 0.1]) - unit(fa) * (np.array([sx, -0.25, 0.1]) @ unit(fa)))
        v = np.cross(d, out)
        mid = ap.sdf.cast(brace, [el + fa * 0.69 + out * 0.1], -out, reach=0.1)[0][0]
        shape = fp.polygon([(0.0, -0.030), (0.0085, -0.014), (0.0100, 0.002), (0.0060, 0.017), (0.0, 0.031), (-0.0060, 0.017), (-0.0100, 0.002), (-0.0085, -0.014)])
        add(fig.skin(fp.relief(f"bracer_leaf{s}", brace, lambda x, z, f=shape: np.maximum(f(x, z), 0.0011 - np.abs(x) - 0.6 * np.maximum(0, -0.02 - z)), lambda P, m=mid, v=v, d=d: ((P - m) @ v, (P - m) @ d), (mid - 0.040, mid + 0.040), M["gold"], lift=0.0032, soft=0.0007, step_mm=1.8, tris=320), False))
    o = ip.fist("hand.R", J["wrist.R"], GRIP, UP, -1, M["dark_leather"], r=0.0165, size=0.92, step_mm=3.0, tris=1200)
    o.data.materials.append(M["skin"])                       # a glove without fingers
    u = (WRIST_R - GRIP)
    u = (u - UP * u.dot(UP)).normalized()
    v = UP.cross(u)
    for f in o.data.polygons:
        q = Vector(f.center) - GRIP
        g = math.degrees(math.atan2(q.dot(v), q.dot(u))) % 360
        if 112 < g < 262:
            f.material_index = 1
    add(o, "hand.R")
    w, e = J_["wrist.L"], J_["hand_end.L"]
    add(ap.open_hand("hand.L", w, e - w, (-0.18, -1.0, 0.0), (-1.0, 0.25, 0.0), M["skin"], k=0.95), "hand.L")
    return parts


def legs(J, fig, M):
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    add(fig.shell("leggings", ap.grow(fig.lower, 0.0025), BOX(0.21, -0.14, 0.15, 0.36, 0.98), M["tights"], keep=lambda P: (P[:, 2] < 0.93) & (P[:, 2] > 0.420), step_mm=6.5, tris=1700, hand=False))
    for s, sx in (("L", 1), ("R", -1)):
        leg, ax = fig.legs[s], 0.100 * sx
        p = lambda x, y, z: (sx * (0.1005 + x), y, z)                                 # noqa: E731
        foot = blend(0.024, cone(p(0, 0.016, 0.098), p(0, -0.018, 0.080), 0.0365, 0.0350), egg(p(0, 0.032, 0.062), (0.0325, 0.036, 0.042)), cone(p(0, -0.030, 0.066), p(0.002, -0.100, 0.042), 0.0345, 0.0320), egg(p(0.001, -0.124, 0.037), (0.0335, 0.048, 0.026)))
        crease = lambda P: 0.0013 * np.sin((P[:, 2] - 0.4 * P[:, 1]) * 300) * np.exp(-((P[:, 2] - 0.130) / 0.026) ** 2) + 0.0010 * np.sin(P[:, 2] * 190 + 14 * P[:, 0]) * np.exp(-((P[:, 2] - 0.23) / 0.05) ** 2)          # noqa: E731
        shaft = lambda P, leg=leg: leg(P) - 0.0085 - 0.004 * step(P[:, 2], 0.30, 0.45)  # noqa: E731
        whole = lambda P, f=blend(0.026, foot, lambda P, sh=shaft: np.maximum(sh(P), 0.095 - P[:, 2])): f(P) - crease(P)                                                  # noqa: E731
        boot = lambda P, f=whole: np.maximum(f(P), (0.020 - P[:, 2]) * 0.95)          # noqa: E731
        lo, hi = (min(p(-0.08, 0, 0)[0], p(0.08, 0, 0)[0]), -0.200, -0.005), (max(p(-0.08, 0, 0)[0], p(0.08, 0, 0)[0]), 0.100, 0.500)
        kx = 0.0945 * sx
        crest = lambda x, y, kx=kx: 0.452 + 0.022 * np.exp(-((x - kx) / 0.026) ** 2) * (y < 0)         # noqa: E731
        o = fig.shell(f"boot{s}", boot, (lo, hi), M["leather"], keep=lambda P, c=crest: P[:, 2] < c(P[:, 0], P[:, 1]) - 0.01, step_mm=5.0, tris=2000, hand=False)
        o["texel"] = 1.1
        add(o)
        # turned-down top
        cuff = lambda P, sh=shaft: sh(P) - 0.0045 - 0.012 * step(-P[:, 2], -0.462, -0.392)              # noqa: E731
        low = lambda x, y, kx=kx: 0.392 - 0.030 * np.exp(-((x - kx) / 0.032) ** 2) * (y < 0)            # noqa: E731
        add(fig.shell(f"boot_cuff{s}", cuff, (lo, hi), M["dark_leather"], keep=lambda P, c=crest, low=low: (P[:, 2] < c(P[:, 0], P[:, 1])) & (P[:, 2] > low(P[:, 0], P[:, 1])), step_mm=4.6, tris=1100, wall=0.0038, rim=M["gold"], hand=False))
        for nm, fz in (("low", low), ("top", crest)):
            R = []
            for a in np.linspace(math.pi / 2, 2.5 * math.pi, 40, endpoint=False):
                d, q = np.array([math.cos(a), math.sin(a), 0]), np.array([kx, -0.05, 0.4])
                for _ in range(3):
                    q = ap.sdf.cast(cuff, [np.array([kx, -0.004, float(fz(q[0], q[1]))]) + d * 0.12], -d, reach=0.12)[0][0]
                R.append(q)
            add(fig.skin(rope(f"boot_{nm}{s}", ap.sdf.snap(cuff, np.array(R), 0.0004), 0.0034, M["gold"], closed=True), False))
        # lacing up the front
        pts = {}
        for i in range(7):
            z = 0.150 + 0.034 * i
            for q in (-1, 1):
                x = np.interp(z, [0.1, 0.5], [0.100, 0.0945]) * sx + q * 0.0125
                w = ap.sdf.cast(whole, [(x, -0.3, z)], (0, 1, 0))[0][0]
                pts[i, q] = w + np.array([0, -0.0022, 0])
                add(fig.skin(stud(f"boot_eye{s}{i}{q}", w, 0.0040, M["gold"], ap.sdf.normals(whole, w[None])[0], 0.7), False))
        for i in range(6):
            for q in (-1, 1):
                a, b = pts[i, q], pts[i + 1, -q]
                add(fig.skin(rope(f"boot_lace{s}{i}{q}", ip.smooth([a, (a + b) / 2 + (0, -0.0040 - 0.001 * (q > 0), 0), b], 5), 0.0018, M["linen"], sides=4), False))
        for nm, x0, dy in (("back", 0.0, 1), ("out", 0.030 * sx, 0)):          # seams
            Z = np.linspace(0.150, 0.385, 14)
            if dy:
                P = np.array([ap.sdf.cast(whole, [(np.interp(z, [0.1, 0.5], [0.100, 0.0945]) * sx, 0.3, z)], (0, -1, 0))[0][0] for z in Z])
            else:
                P = np.array([ap.sdf.cast(whole, [(sx * 0.35, 0.012 + 0.05 * (z - 0.15), z)], (-sx, 0, 0), reach=0.35)[0][0] for z in Z])
            add(fig.skin(rope(f"boot_{nm}{s}", ap.sdf.snap(whole, P, 0.0004), 0.0022, M["dark_leather"], sides=5), False))
        ring = ap.ring_path(whole, 0.268, tilt=lambda a: -0.008 * math.sin(a), centre=(0.0975 * sx, 0.008), n=30, start=math.pi / 2)
        add(fig.skin(ip.band(f"calf{s}", whole, ring, 0.0130, M["dark_leather"], lift=0.0014, thick=0.0028, across=3, closed=True), False))
        ring = ap.ring_path(whole, 0.112, tilt=lambda a: -0.010 * math.sin(a), centre=(ax, 0.010), n=30, start=math.pi / 2)
        add(fig.skin(ip.band(f"ankle{s}", whole, ring, 0.0150, M["dark_leather"], lift=0.0014, thick=0.0030, across=3, closed=True), False))
        q = ap.sdf.cast(whole, [(sx * 0.3, 0.010, 0.112)], (-sx, 0, 0), reach=0.3)[0][0] + np.array([0.0050 * sx, 0, 0])
        add(fig.skin(rounded_box(f"ankle_buckle{s}", Vector(q), (0.0030, 0.0105, 0.0100), M["gold"], 0.003, 2), False))
        # sole and heel
        k = ip.fewer(15, 7)
        ends = [ap.sdf.cast(foot, [(ax, -0.045 + 0.3 * d, 0.034)], (0, -d, 0), reach=0.3)[0][0][1] for d in (-1, 1)]
        y = ends[0] + (ends[1] - ends[0]) * (0.5 - 0.5 * np.cos(np.linspace(0.12, math.pi - 0.12, k)))
        side = [ap.sdf.cast(foot, np.stack([np.full(k, ax + 0.2 * d), y, np.full(k, 0.034)], axis=1), (-d, 0, 0), reach=0.2)[0] for d in (-1, 1)]
        rim = np.concatenate([[(ax, ends[0], 0)], side[1], [(ax, ends[1], 0)], side[0][::-1]])
        t = np.roll(rim, -1, 0) - np.roll(rim, 1, 0)
        rim = rim + unit_rows(np.stack([t[:, 1], -t[:, 0], 0 * t[:, 0]], axis=1)) * 0.0022
        z0 = np.interp(rim[:, 1], [-0.10, -0.04, 0.02], [0.003, 0.008, 0.018])
        rows = [np.stack([ax + (rim[:, 0] - ax) * w, -0.045 + (rim[:, 1] + 0.045) * l, z0 + dz], axis=1) for w, l, dz in ((0.02, 0.6, 0.0), (0.96, 0.98, 0.0), (1.0, 1.0, 0.004), (1.0, 1.0, 0.012), (0.88, 0.95, 0.018))]
        o = facing(ip.grid_mesh(f"sole{s}", rows, M["dark_leather"], closed=True), (ax, -0.045, 0.014))
        bc.shade(o, True, 40)
        add(o, f"foot.{s}")
        rows = [[(ax + 0.030 * w * math.cos(a), 0.034 + 0.030 * w * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, ip.fewer(16, 8), endpoint=False)] for w, z in ((0.05, 0.002), (0.90, 0.002), (0.94, 0.005), (1.0, 0.026))]
        o = facing(ip.grid_mesh(f"heel{s}", rows, M["dark_leather"], closed=True), (ax, 0.034, 0.014))
        bc.shade(o, True, 40)
        add(o, f"foot.{s}")
    return parts


# ---- the staff -----------------------------------------------------------------------------------------------------------------------------------
def leaf(name, p, d, up, ln, w, mat):
    """A small leaf at p along d, its face toward `up`."""
    d, up = unit(d), np.array(up, dtype=float)
    side = unit(np.cross(d, up))
    n = np.cross(side, d)
    rows = []
    for t in np.linspace(0, 1, 6):
        q = np.array(p) + d * ln * t + n * (0.10 * ln * math.sin(math.pi * t))
        rows.append([q + side * w * x * math.sin(math.pi * min(1, 0.06 + 0.94 * t) ** 0.8) + n * abs(x) * 0.18 * w for x in (-1, 0, 1)])
    o = ip.grid_mesh(name, rows, mat)
    bc.solidify(o, 0.0016)
    bc.apply_modifiers(o)
    bc.shade(o, True, 60)
    return o


def staff(M):
    """Living wood: a root worn smooth by the hand, its crown grown round a crystal that never touches it."""
    parts = []
    add = lambda o, bone="staff": parts.append((o, bone))                            # noqa: E731
    at = lambda z, x=0.0, y=0.0: np.array([GRIP.x + x, GRIP.y + y, z])                # noqa: E731
    top = 1.660
    t = np.linspace(0, 1, 46)
    zs = 0.030 + (top - 0.030) * t
    calm = 1 - np.exp(-((zs - GRIP.z) / 0.13) ** 2)          # straight where it is held
    P = np.stack([GRIP.x + calm * (0.0045 * np.sin(zs * 9) + 0.0030 * np.sin(zs * 23 + 1)), GRIP.y + calm * (0.0045 * np.cos(zs * 8 + 0.5) + 0.0028 * np.sin(zs * 19)), zs], axis=1)
    r = 0.0158 + 0.0045 * step(zs, 1.30, 1.66) + calm * 0.0022 * np.abs(np.sin(zs * 17)) ** 6
    for i, ph in enumerate((0.0, 2.1, 4.2)):                 # three stems grown into one
        g = zs * 11 + ph
        w = 0.0062 * calm
        add(rope(f"stem{i}", P + np.stack([w * np.cos(g), w * np.sin(g), 0 * g], axis=1), r * (1 - 0.18 * calm), M["wood"], sides=8))
    add(lathe("ferrule", [(0.004, 0.0030), (0.006, 0.0120), (0.030, 0.0215), (0.075, 0.0225), (0.080, 0.0250), (0.088, 0.0250), (0.092, 0.0215)], Vector(at(0)), M["gold"], n=ip.fewer(16, 8)))
    for z, rr in ((0.905, 0.0225), (1.245, 0.0225), (1.600, 0.0275)):
        add(lathe(f"collar{z}", [(-0.013, rr - 0.003), (-0.012, rr + 0.0015), (-0.007, rr + 0.0015), (-0.005, rr - 0.0005), (0.005, rr - 0.0005), (0.007, rr + 0.0015), (0.012, rr + 0.0015), (0.013, rr - 0.003)], Vector(at(z)), M["gold"], n=ip.fewer(18, 9)))
    wrap = [(-0.081, 0.0170), (-0.080, 0.0208), (-0.070, 0.0208), (-0.045, 0.0172), (0.045, 0.0172), (0.070, 0.0208), (0.080, 0.0208), (0.081, 0.0170)]
    add(lathe("staff_grip", wrap, Vector(at(GRIP.z)), M["dark_leather"], n=ip.fewer(18, 8)))
    if bc.DETAIL == 1:
        q = np.linspace(0, 1, 60)
        g = q * 2 * math.pi * 9
        e = 0.0004 + np.interp(-0.076 + 0.152 * q, *np.array(wrap).T)
        add(rope("staff_winding", np.stack([GRIP.x + e * np.cos(g), GRIP.y + e * np.sin(g), GRIP.z - 0.076 + 0.152 * q], axis=1), 0.0020, M["leather"], sides=4))
    # the crown
    arcs = [([(0.0, 0.0, -0.040), (-0.030, 0.000, 0.020), (-0.074, 0.000, 0.075), (-0.098, 0.004, 0.155), (-0.080, 0.006, 0.235), (-0.030, 0.004, 0.290), (0.020, 0.000, 0.292), (0.036, -0.002, 0.262)], (0.0165, 0.0150, 0.0135, 0.0110, 0.0085, 0.0060, 0.0040, 0.0020)),
            ([(0.0, 0.0, -0.040), (0.028, 0.002, 0.015), (0.070, 0.004, 0.060), (0.096, 0.002, 0.125), (0.092, -0.002, 0.195), (0.066, -0.004, 0.236), (0.044, -0.004, 0.228)], (0.0155, 0.0140, 0.0120, 0.0095, 0.0070, 0.0045, 0.0020)),
            ([(0.0, 0.004, -0.030), (0.006, 0.034, 0.030), (0.004, 0.066, 0.090), (-0.004, 0.070, 0.150), (-0.006, 0.050, 0.190)], (0.0120, 0.0100, 0.0080, 0.0055, 0.0018)),
            ([(0.0, -0.004, -0.030), (-0.006, -0.032, 0.026), (-0.004, -0.060, 0.080), (0.004, -0.064, 0.130), (0.006, -0.048, 0.164)], (0.0115, 0.0095, 0.0075, 0.0050, 0.0018))]
    for i, (pts, rr) in enumerate(arcs):
        Q = ip.smooth([at(top + z, x, y) for x, y, z in pts], 22 if i < 2 else 14)
        add(rope(f"crown{i}", Q, np.interp(np.linspace(0, 1, len(Q)), np.linspace(0, 1, len(rr)), rr), M["wood"], sides=8))
        for k, j in enumerate((0.45, 0.72) if i < 2 else (0.70,)):
            a = int(j * (len(Q) - 1))
            d = unit(Q[a + 1] - Q[a - 1])
            o = unit(Q[a] - at(top + 0.12))
            add(leaf(f"crown_leaf{i}{k}", Q[a] + o * 0.006, d * 0.6 + o * 0.9 + (0, 0, 0.2), np.cross(d, o) + d * 0.3, 0.046 - 0.006 * k, 0.0125, M["sprig" if k else "vine"]))
    c = at(top + 0.140)
    rings = [(-0.074, 0.0004), (-0.026, 0.0300), (0.014, 0.0350), (0.088, 0.0004)]
    rows = [[c + (rr * math.cos(2 * math.pi * i / 6), rr * math.sin(2 * math.pi * i / 6), z) for i in range(6)] for z, rr in rings]
    o = facing(ip.grid_mesh("crystal", rows, M["crystal"], closed=True), tuple(c))
    bc.shade(o, False)
    add(o)
    for i in range(4):                                       # splinters afloat round it
        a = 2 * math.pi * i / 4 + 0.6
        q, k = c + (0.056 * math.cos(a), 0.044 * math.sin(a), -0.020 + 0.024 * (i % 3)), 0.30 + 0.06 * (i % 2)
        rows = [[q + (rr * k * math.cos(2 * math.pi * j / 4), rr * k * math.sin(2 * math.pi * j / 4), z * k) for j in range(4)] for z, rr in ((-0.05, 0.0004), (0.0, 0.0260), (0.06, 0.0004))]
        o = facing(ip.grid_mesh(f"splinter{i}", rows, M["crystal"], closed=True), tuple(q))
        bc.shade(o, False)
        add(o)
    # a vine climbing it, feathers on a cord
    q = np.linspace(0, 1, 40)
    g, z = q * 2 * math.pi * 2.6 + 0.8, 1.275 + 0.315 * q
    V_ = np.stack([GRIP.x + 0.0250 * np.cos(g), GRIP.y + 0.0250 * np.sin(g), z], axis=1)
    add(rope("vine", V_, 0.0034 * (1 - 0.4 * q), M["vine"], sides=5))
    for i in range(7):
        a = int((i + 0.5) / 7 * 39)
        d = unit(V_[a] - at(V_[a][2]))
        add(leaf(f"vine_leaf{i}", V_[a], d * 0.8 + (0, 0, 0.55), (-d[1], d[0], 0.3), 0.030 + 0.004 * (i % 3), 0.0090, M["sprig" if i % 2 else "vine"]))
    k = at(1.585)
    add(torus("cord", Vector(k), 0.0285, 0.0040, M["thread"], seg=ip.fewer(18, 9), mseg=ip.fewer(6, 4)))
    for i, (dx, dy, ln) in enumerate(((-0.75, -0.65, 0.190), (-0.98, 0.10, 0.160))):
        d = np.array([dx, dy, 0])
        a = k + d * 0.030
        C = ip.smooth([a, a + d * 0.010 - (0, 0, 0.028), a + d * 0.012 - (0, 0, 0.060)], 7)
        F_ = ip.smooth([C[-1], C[-1] + d * 0.004 - (0, 0, 0.5 * ln), C[-1] + d * 0.010 - (0, 0, ln)], 12)
        name = bc.spring(f"scarfPlume{i}", ip.smooth(np.concatenate([C, F_[1:]]), 4), "staff")
        add(rope(f"plume_cord{i}", C, 0.0016, M["thread"], sides=4), name)
        add(stud(f"plume_bead{i}", C[-1] + (0, 0, 0.004), 0.0070, M["crystal"], (0, 0, 1)), name)
        add(plume(f"staff_plume{i}", F_, (-dy, dx, 0.0), 0.036, M), name)
    bc.EXTRA_BONES["staff"] = (GRIP, GRIP + UP * 0.10, "hand.R")
    return parts


def everything():
    M, J = mats(), rig()
    fig = figure(J)
    F = mantle_field(J, fig)
    head, p = head_parts(M)
    cloth = dress(J, fig, M)
    return J, M, fig, cloth + p + hair(head, lambda P: np.minimum(F(P), fig.torso(P) - 0.012), M) + hood(fig, F, M) + capelet(J, fig, F, M) + cloak(J, fig, F, M) + arms(J, fig, M) + legs(J, fig, M) + staff(M)


# ---- moves -------------------------------------------------------------------------------------------------------------------------------------
HAND = (WRIST_R, GRIP, UP)
BY = (-0.10, 0.75, -0.62)


def lean(arm, f, point, up, pole=BY, by=0.0, frame=None):
    """The staff in her right hand at `point`, its crystal toward `up`; by: slid that far up through the hand."""
    ap.slide(arm, "staff", f, by)
    ap.take(arm, "R", HAND, f, point, up, pole, frame)


def planted(arm, f, hand_y=0.0, tip=(-0.334, -0.262, 0.004), pole=BY):
    """Its foot on the ground at `tip`, the hand on it as high as that leaves it."""
    t, x = Vector(tip), Vector((GRIP.x, GRIP.y + hand_y))
    ln = GRIP.z - 0.004
    p = Vector((x.x, x.y, t.z + math.sqrt(ln * ln - (x.x - t.x) ** 2 - (x.y - t.y) ** 2)))
    lean(arm, f, p, p - t, pole)


def open_palm(arm, f, wrist, way, palm, pole=(0.8, 0.45, -0.35), frame=None):
    """Her left hand: the wrist there, the fingers that way, the palm turned toward `palm`."""
    import bpy
    wrist, way, palm, pole = (Vector(v) for v in (wrist, way, palm, pole))
    if frame:
        bpy.context.scene.frame_set(f)
        T = arm.pose.bones[frame].matrix.to_3x3() @ arm.data.bones[frame].matrix_local.to_3x3().inverted()
        way, palm, pole, wrist = T @ way, T @ palm, T @ pole, ap.on(arm, frame, f, wrist)
    ap.reach(arm, "L", f, wrist, WRIST_L, pole)
    rest = Vector((0.026, -0.020, -0.076)).normalized()
    ap.turn(arm, "hand.L", f, ap.frame_of(way, palm) @ ap.frame_of(rest, Vector((-1.0, 0.25, 0.0))).inverted())


def stand(P, f, k=1.0, breath=0.0):
    """Weight on the left leg, the right knee loose."""
    key_loc(P["hips"], f, (0.022 * k, -0.012 * k - 0.004 * breath, 0))
    key_rot(P["hips"], f, y=-5 * k, z=-2.5 * k)
    key_rot(P["spine"], f, x=-1.5 * k, y=2 * k, z=2.5 * k)
    key_rot(P["chest"], f, x=-1.5 * k - 1.8 * breath, y=3 * k, z=1.5 * k)
    key_rot(P["head"], f, x=1.5 * k + 1.4 * breath, y=3 * k, z=-2.0 * k)
    key_rot(P["thigh.L"], f, x=-1 * k, z=-1.0 * k)
    key_rot(P["shin.L"], f, x=2 * k)
    key_rot(P["foot.L"], f, y=6 * k)
    key_rot(P["thigh.R"], f, x=-11 * k, z=-6 * k, y=-6 * k)
    key_rot(P["shin.R"], f, x=19 * k)
    key_rot(P["foot.R"], f, x=-7 * k, y=-8 * k)


def idle_keys(arm):
    P = arm.pose.bones
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        stand(P, f, 1.0, k)
        planted(arm, f)
        key_rot(P["upper_arm.L"], f, x=4 - 1.5 * k, z=13 + 1.5 * k)
        key_rot(P["forearm.L"], f, x=-16 - 2 * k)
        key_rot(P["hand.L"], f, x=-6 * k)


def walk_keys(arm):
    """The staff goes out with the left foot and stays on its spot while she passes it."""
    bc.walk_keys(arm)
    ip.still(arm, "R")
    P = arm.pose.bones
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(ph)
        key_rot(P["thigh.L"], f, x=-24 * s, z=-2)
        key_rot(P["thigh.R"], f, x=24 * s, z=2)
        key_rot(P["upper_arm.L"], f, x=22 * s, z=17)
        planted(arm, f, -0.030 - 0.085 * s, (-0.352, -0.300 - 0.260 * s, 0.004 + 0.085 * max(0.0, c)))


def run_keys(arm):
    """The staff level at her side, the crystal ahead."""
    bc.run_keys(arm)
    ip.still(arm, "R")
    P = arm.pose.bones
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["upper_arm.L"], f, x=36 * s, z=25)
        lean(arm, f, (-0.325, 0.020 - 0.050 * s, 1.030 + 0.010 * c), (0.10 + 0.03 * s, -0.93, 0.34 + 0.03 * c), (-0.40, 0.90, 0.0), 0.10, "chest")


def jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "R")
    side = (0.10, -0.93, 0.34)
    for f, p, up, by in ((1, (-0.325, 0.020, 1.030), side, 0.10), (9, (-0.320, 0.080, 1.020), (0.08, -0.95, 0.20), 0.10), (13, (-0.340, -0.190, 1.270), (-0.10, -0.55, 0.83), 0.05), (19, (-0.370, -0.230, 1.420), (-0.22, -0.18, 0.96), 0.0),
                         (26, (-0.360, -0.200, 1.330), (-0.18, -0.45, 0.88), 0.05), (30, (-0.335, -0.060, 1.110), (0.0, -0.85, 0.52), 0.10), (40, (-0.325, 0.020, 1.030), side, 0.10)):
        lean(arm, f, p, up, (-0.50, 0.80, -0.20), by, "chest")


def wave_keys(arm):
    P = arm.pose.bones
    for f, k, w in ((1, 0.0, 0), (7, 0.5, 0), (12, 1.0, 1), (17, 1.0, -1), (22, 1.0, 1), (27, 1.0, -1), (33, 0.5, 0), (40, 0.0, 0)):
        stand(P, f)
        planted(arm, f)
        key_rot(P["chest"], f, x=-1.5 - 2 * k, y=3 - 5 * k, z=1.5 - 4 * k)
        key_rot(P["head"], f, x=1.5 - 2 * k, y=3 - 4 * k, z=-2.0 + 7 * k)
        if k == 0:
            open_palm(arm, f, (0.345, -0.050, 0.915), (0.20, -0.35, -0.92), (-0.95, 0.15, -0.20), (0.35, 0.90, 0.0))
        elif k < 1:
            open_palm(arm, f, (0.400, -0.270, 1.180), (0.25, -0.50, 0.80), (-0.55, -0.70, -0.30), (0.75, 0.30, -0.60))
        else:
            open_palm(arm, f, (0.372 + 0.022 * w, -0.185, 1.560), (0.12 + 0.30 * w, -0.10, 1.0), (-0.10, -1.0, -0.10), (0.85, 0.10, -0.55))


def hit_keys(arm):
    bc.hit_keys(arm)
    [ip.still(arm, s) for s in "LR"]
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        lean(arm, f, GRIP.lerp(Vector((-0.235, -0.255, 1.190)), k), (0.42 * k, -0.10 * k, 1.0), BY, 0.0, "chest")
        open_palm(arm, f, WRIST_L.lerp(Vector((0.170, -0.300, 1.260)), k), Vector((0.26, -0.20, -0.76)).lerp(Vector((-0.40, -0.35, 0.80)), k), Vector((-1.0, 0.25, 0.0)).lerp(Vector((0.10, -1.0, -0.2)), k), (0.7, 0.6, -0.3), "chest")


REST_L = ((0.345, -0.050, 0.915), (0.20, -0.35, -0.92), (-0.95, 0.15, -0.20), (0.35, 0.90, 0.0))                # her left hand at her side


def _spell(arm, seq):
    """frame, turn (+ to her left), lean, stance, forward, down, staff: hand, crystal toward, elbow, by; left hand: wrist, fingers, palm, elbow; and how
    far her legs are drawn up in the air"""
    P = arm.pose.bones
    for f, tn, ln, st, fwd, down, point, up, elbow, by, wrist, way, palm, side, *air in seq:
        air = air[0] if air else 0.0
        lunge = st * float(step(np.array([-fwd]), 0.0, 0.16)[0])
        r = 1 - st
        stand(P, f, r)
        key_loc(P["hips"], f, (0.022 * r, -0.012 * r - down, -fwd))
        key_rot(P["hips"], f, y=-5 * r + 12 * tn, x=4 * ln * st, z=-2.5 * r)
        key_rot(P["spine"], f, y=2 * r + 11 * tn, x=-1.5 * r + 10 * ln, z=2.5 * r)
        key_rot(P["chest"], f, y=3 * r + 16 * tn, x=-1.5 * r + 11 * ln, z=1.5 * r)
        key_rot(P["neck"], f, y=-10 * tn, x=-5 * ln)
        key_rot(P["head"], f, y=3 * r - 20 * tn, x=1.5 * r - 11 * ln, z=-2.0 * r)
        key_rot(P["thigh.L"], f, x=-1 * r + st * (-22 - 34 * lunge) - 24 * air, z=-1.0 * r + 2 * st, y=-10 * tn * st)
        key_rot(P["shin.L"], f, x=2 * r + st * (20 + 32 * lunge) + 46 * air)
        key_rot(P["foot.L"], f, x=st * (2 - 4 * lunge) + 26 * air, y=6 * r)
        key_rot(P["thigh.R"], f, x=-11 * r + st * (6 + 24 * lunge) + 8 * air, z=-6 * r - 4 * st, y=-6 * r - 10 * tn * st)
        key_rot(P["shin.R"], f, x=19 * r + st * (16 + 8 * lunge) + 34 * air)
        key_rot(P["foot.R"], f, x=-7 * r + st * (-18 + 2 * lunge) + 44 * air, y=-8 * r)
        if point is None:
            planted(arm, f)
        else:
            lean(arm, f, point, up, elbow, by)
        open_palm(arm, f, wrist, way, palm, side)


@bc.hit(18)  # the light leaves the crystal
def cast_keys(arm):
    """She gathers light over the crystal with the staff drawn back, then sends it off with a step."""
    _spell(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, 0.0, (0.345, -0.050, 0.915), (0.20, -0.35, -0.92), (-0.95, 0.15, -0.20), (0.35, 0.90, 0.0)),
                 (5, -0.25, -0.1, 0.4, 0.01, 0.02, (-0.300, -0.220, 1.200), (0.06, -0.12, 0.99), (-0.60, 0.70, -0.35), 0.0, (0.200, -0.300, 1.120), (-0.45, -0.60, 0.60), (-0.60, -0.20, 0.70), (0.75, 0.40, -0.45)),
                 (9, -0.70, -0.4, 0.8, 0.04, 0.05, (-0.330, -0.080, 1.330), (0.22, 0.12, 0.97), (-0.75, 0.35, -0.50), 0.0, (0.060, -0.370, 1.400), (-0.65, -0.35, 0.70), (-0.55, 0.10, 0.80), (0.80, 0.0, -0.55)),
                 (13, -1.00, -0.6, 1.0, 0.05, 0.06, (-0.350, 0.030, 1.420), (0.30, 0.30, 0.91), (-0.80, 0.10, -0.55), 0.0, (0.110, -0.420, 1.500), (-0.20, -0.75, 0.62), (-0.35, -0.70, -0.60), (0.80, 0.0, -0.55)),
                 (16, -0.10, 0.1, 1.0, -0.09, 0.07, (-0.290, -0.330, 1.440), (0.12, -0.55, 0.83), (-0.80, 0.25, -0.50), 0.0, (0.300, -0.330, 1.330), (0.25, -0.85, 0.45), (0.0, -0.45, -0.90), (0.75, 0.40, -0.45)),
                 (18, 0.75, 0.8, 1.0, -0.17, 0.12, (-0.170, -0.660, 1.330), (0.08, -0.965, 0.25), (-0.80, 0.10, -0.55), 0.0, (0.460, 0.060, 1.190), (0.80, 0.45, -0.10), (0.35, -0.60, -0.70), (0.45, 0.85, -0.20)),
                 (24, 0.70, 0.75, 1.0, -0.17, 0.12, (-0.172, -0.650, 1.340), (0.08, -0.960, 0.28), (-0.80, 0.10, -0.55), 0.0, (0.470, 0.070, 1.170), (0.80, 0.45, -0.15), (0.35, -0.60, -0.70), (0.45, 0.85, -0.20)),
                 (31, 0.20, 0.2, 0.5, -0.06, 0.05, (-0.290, -0.370, 1.230), (0.03, -0.45, 0.89), (-0.60, 0.60, -0.40), 0.0, (0.420, -0.030, 1.030), (0.55, -0.10, -0.80), (-0.70, -0.20, -0.50), (0.45, 0.85, -0.10)),
                 (40, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, 0.0, (0.345, -0.050, 0.915), (0.20, -0.35, -0.92), (-0.95, 0.15, -0.20), (0.35, 0.90, 0.0))])


@bc.hit(14)  # the crystal crosses her front
def arc_keys(arm):
    """The staff swept round level from her left, light flung off its end."""
    _spell(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, 0.0, *REST_L),
                 (5, 0.55, 0.1, 0.6, 0.00, 0.04, (-0.130, -0.340, 1.170), (0.60, -0.45, 0.66), (-0.75, 0.25, -0.60), 0.0, (0.330, -0.170, 1.150), (0.45, -0.60, 0.66), (-0.30, -0.70, -0.60), (0.80, 0.30, -0.45)),
                 (9, 1.05, 0.0, 0.9, 0.03, 0.07, (-0.040, -0.370, 1.190), (0.92, 0.02, 0.40), (-0.70, -0.10, -0.70), 0.0, (0.400, 0.080, 1.220), (0.80, 0.35, 0.48), (0.10, -0.70, -0.70), (0.60, 0.70, -0.40)),
                 (12, 0.25, 0.4, 1.0, -0.07, 0.08, (-0.110, -0.540, 1.220), (0.56, -0.81, 0.16), (-0.80, 0.0, -0.60), 0.0, (0.430, 0.040, 1.190), (0.85, 0.20, 0.48), (0.10, -0.70, -0.70), (0.60, 0.70, -0.40)),
                 (14, -0.35, 0.4, 1.0, -0.13, 0.09, (-0.240, -0.590, 1.250), (-0.06, -0.99, 0.12), (-0.85, 0.10, -0.50), 0.0, (0.440, -0.020, 1.180), (0.88, -0.05, 0.47), (0.0, -0.70, -0.70), (0.55, 0.75, -0.35)),
                 (17, -0.95, 0.0, 1.0, -0.12, 0.07, (-0.460, -0.330, 1.320), (-0.84, -0.42, 0.34), (-0.60, 0.65, -0.45), 0.0, (0.330, -0.250, 1.180), (0.40, -0.80, 0.45), (-0.30, -0.45, -0.85), (0.80, 0.30, -0.50)),
                 (22, -1.00, -0.1, 0.9, -0.10, 0.06, (-0.480, -0.250, 1.320), (-0.78, -0.24, 0.58), (-0.55, 0.70, -0.45), 0.0, (0.320, -0.260, 1.170), (0.38, -0.82, 0.42), (-0.30, -0.45, -0.85), (0.80, 0.30, -0.50)),
                 (28, -0.40, 0.0, 0.4, -0.04, 0.03, (-0.360, -0.320, 1.180), (-0.30, -0.16, 0.94), (-0.60, 0.60, -0.40), 0.0, (0.360, -0.120, 1.020), (0.30, -0.50, -0.80), (-0.70, -0.20, -0.50), (0.45, 0.85, -0.10)),
                 (36, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, 0.0, *REST_L)])


@bc.hit(20)  # both hands forward
def bloom_keys(arm):
    """Finisher: the staff goes up in one hand, light in the other, and lifts her off her feet; then she throws it all forward."""
    _spell(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, 0.0, *REST_L),
                 (5, -0.25, 0.6, 0.8, 0.01, 0.10, (-0.300, -0.250, 1.060), (0.06, -0.24, 0.97), (-0.65, 0.65, -0.40), 0.0, (0.230, -0.300, 1.040), (-0.30, -0.60, 0.74), (-0.50, -0.20, 0.84), (0.80, 0.40, -0.45)),
                 (9, -0.45, -0.3, 1.0, 0.03, 0.10, (-0.310, -0.200, 1.470), (0.14, 0.02, 0.99), (-0.90, 0.10, -0.40), 0.0, (0.300, -0.230, 1.420), (0.10, -0.15, 0.98), (-0.70, -0.70, 0.10), (0.90, 0.15, -0.40)),
                 (13, -0.60, -0.8, 1.0, 0.02, -0.08, (-0.290, -0.120, 1.700), (0.20, 0.12, 0.97), (-0.95, -0.10, -0.30), 0.0, (0.300, -0.140, 1.700), (0.0, 0.05, 1.0), (-0.85, -0.50, 0.10), (0.95, 0.0, -0.30), 0.7),
                 (17, -0.50, -0.7, 1.0, -0.01, -0.17, (-0.270, -0.160, 1.790), (0.16, 0.0, 0.99), (-0.95, -0.10, -0.30), 0.0, (0.290, -0.170, 1.790), (0.0, 0.0, 1.0), (-0.75, -0.65, 0.10), (0.95, 0.0, -0.30), 1.0),
                 (20, 0.45, 0.9, 1.0, -0.17, -0.02, (-0.170, -0.640, 1.350), (0.05, -0.98, 0.17), (-0.80, 0.10, -0.55), 0.0, (0.110, -0.470, 1.370), (0.10, -0.35, 0.93), (0.05, -0.95, -0.30), (0.80, 0.20, -0.55), 0.4),
                 (23, 0.45, 0.9, 1.0, -0.18, 0.12, (-0.172, -0.640, 1.280), (0.05, -0.98, 0.18), (-0.80, 0.10, -0.55), 0.0, (0.110, -0.470, 1.300), (0.10, -0.35, 0.93), (0.05, -0.95, -0.30), (0.80, 0.20, -0.55)),
                 (28, 0.42, 0.8, 1.0, -0.17, 0.11, (-0.180, -0.625, 1.290), (0.05, -0.97, 0.22), (-0.80, 0.10, -0.55), 0.0, (0.120, -0.455, 1.300), (0.10, -0.40, 0.91), (0.05, -0.95, -0.30), (0.80, 0.20, -0.55)),
                 (34, 0.12, 0.2, 0.5, -0.06, 0.05, (-0.290, -0.370, 1.210), (0.03, -0.45, 0.89), (-0.60, 0.60, -0.40), 0.0, (0.300, -0.180, 1.080), (0.30, -0.70, -0.60), (-0.60, -0.40, -0.60), (0.55, 0.80, -0.10)),
                 (43, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, None, 0.0, *REST_L)])


def recipe_verdant():
    R = {"hips": (0.128, 0.098), "spine": (0.092, 0.074), "chest": (0.116, 0.086), "neck": 0.034, "shoulder": 0.039, "elbow": 0.030, "wrist": 0.023, "hip": 0.078, "knee": 0.050, "ankle": 0.038, "toe": 0.034}
    bc.COLLIDER.update(scale=1.12, shin=0.056)
    J, M, fig, parts = everything()
    cape, front = "_onlycapeC", "_onlylockR_onlybraidL"
    bc.COLLIDER["extra"] += [("softBack" + cape, "chest", (0, 0.006, 1.30), (0, 0.006, 1.12), 0.110), ("softSkirt" + cape, "hips", (0, 0.0, 0.94), (0, 0.0, 0.74), 0.225),
                             ("softChest" + front, "chest", (0, -0.030, 1.33), (0, -0.030, 1.15), 0.120)]
    for s in "LR":                                           # her heels kick up under the cloak
        bc.COLLIDER["extra"].append((f"softBoot{s}{cape}", f"shin.{s}", J[f"knee.{s}"], J[f"ankle.{s}"], 0.092))
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Cast": cast_keys, "Combo2": arc_keys, "Combo3": bloom_keys}
    return J, R, M, parts, H, clips


STUDY = {"head": lambda: (lambda M, J: (lambda hd, F: hd[1] + hair(hd[0], F, M) + hood(figure(rig()), F, M))(head_parts(M), mantle_field(J, figure(J))))(mats(), rig()), "face": lambda: head_parts(mats())[1],
         "fig": lambda: (lambda J: [(ap.sdf.mesh("fig", figure(J).field, (-0.5, -0.30, 0.0), (0.5, 0.25, 1.50), 0.007, mats()["skin"]), "skinned")])(rig()),
         "dress": lambda: (lambda J, M: dress(J, figure(J), M) + arms(J, figure(J), M))(rig(), mats()),
         "cape": lambda: (lambda J, M: (lambda fig: capelet(J, fig, mantle_field(J, fig), M) + cloak(J, fig, mantle_field(J, fig), M) + hood(fig, mantle_field(J, fig), M))(figure(J)))(rig(), mats()),
         "legs": lambda: (lambda J, M: legs(J, figure(J), M))(rig(), mats()), "staff": lambda: staff(mats()), "all": lambda: everything()[3]}
