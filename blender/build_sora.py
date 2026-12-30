"""蒼嵐・ソラ (Sora), wind archer: the recipe behind `build_anime.py --char sora`."""
from __future__ import annotations

import functools
import math

import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import ink_parts as ip
import mecha_parts as mp  # noqa: E402  (its stand())
from build_character import cyl_between, ellipsoid, key_loc, key_rot, make_mat, mirror_joints, rounded_box, torus  # noqa: F401
from sdf import blend, egg, mirrored, step, tube  # noqa: F401

H = 1.62
EYES = dict(x=0.168, z=-0.066, w=0.106, up=0.092, low=0.066, tilt=0.020, gaze=-0.006, iris=0.080, lash=0.021, wing=0.020,
            brow=[(0.070, 0.098), (0.120, 0.116), (0.185, 0.120), (0.250, 0.098)], brow_w=[0.007, 0.014, 0.012, 0.001],
            blush="#F2938F", hatch="#D9605F", lid="#EDAFA0", nose="#DB8F80", white_shade="#B9C4E4",
            iris_dark="#123A66", iris_mid="#2596C4", iris_light="#6FE6E4", glow="#B8FFF2", pupil="#0C1B38")


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.0, **k})      # noqa: E731
    return dict(
        face=m("face", "#FCE3D4", 0.65), skin=m("skin", "#FCE3D4", 0.65), eye=m("eye", "#FFFFFF", 0.3), lash=m("lash", "#1E2140", 0.5), lash_soft=m("lash_soft", "#9A6472", 0.5),
        crease=m("crease", "#D69684", 0.6), brow=m("brow", "#33416F", 0.5), mouth=m("mouth", "#A5484E", 0.5), lip=m("lip", "#F0A79C", 0.5),
        hair=m("hair", "#43579A", 0.5), hair_in=m("hair_in", "#2B3666", 0.6), sky=m("sky", "#5DB8E6", 0.6), white=m("white", "#F7F5F0", 0.7), sleeve=m("sleeve", "#F7F5F0", 0.7), skirt=m("skirt", "#F7F5F0", 0.7), over=m("over", "#5DB8E6", 0.6), scarf=m("scarf", "#5DB8E6", 0.6),
        sky_dark=m("sky_dark", "#3687BC", 0.6), tights=m("tights", "#2C3863", 0.75), boot=m("boot", "#F2F0EC", 0.5), sole=m("sole", "#2A3560", 0.6), leather=m("leather", "#34406E", 0.55),
        string=m("string", "#E8FFFB", 0.4, emit_strength=0.5), navy=m("navy", "#2A3560", 0.7),
        gold=m("gold", "#E6B94E", 0.38, metal=0.0), wind=m("wind", "#6FF0E0", 0.2, emit_strength=1.6))


def rig():
    return mirror_joints({
        "hips": (0, 0, 0.86), "spine": (0, 0, 0.98), "chest": (0, 0, 1.12),
        "neck": (0, 0, 1.268), "head": (0, 0, 1.318), "head_top": (0, 0, 1.58),
        "shoulder.L": (0.118, 0, 1.232), "elbow.L": (0.246, 0.012, 1.010),
        "wrist.L": (0.342, -0.020, 0.816), "hand_end.L": (0.374, -0.034, 0.745),
        "hip.L": (0.072, 0, 0.82), "knee.L": (0.084, -0.015, 0.46),
        "ankle.L": (0.09, 0.015, 0.085), "toe.L": (0.09, -0.10, 0.025),
    })


HEAD_C, HEAD_H = (0, -0.014, 1.443), 0.236


def head_parts(M, chest=None):
    head = ap.AnimeHead(HEAD_C, HEAD_H, (0, 0.016, 1.262), 0.032, m=0.0, chest=chest)
    ip.painted([M["face"]], ap.face_sheet(EYES))
    p = ap.Picture(1024, 512)
    ap.paint_eye(p, 0, -1, EYES)
    ap.paint_eye(p, 512, 1, EYES)
    ip.painted([M["eye"]], p)
    o = head.skin(M["face"], 1.20, 4.2, tris=5600)
    o["texel"] = 2.4
    parts = [(ap.face_uv(head, o), "skinned")]
    parts += ap.eyes(head, M, EYES) + ap.mouth(head, M) + [ap.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    return head, parts


# ---- hair: a short layered bob ---------------------------------------------------------------------------------------------------------
def hair(head, M):
    h, c = head.h, np.array(head.c)
    ip.painted([M["hair"]], ap.strand_sheet("#2C3A70", "#6F86C8", "#86C6EC", ring="#93A9EA"))
    at = lambda *p: c + np.array(p) * h                                              # noqa: E731
    r = lambda x: x * h                                                              # noqa: E731
    # the outline of the whole bob: a full crown, a little wider at the cheeks, drawn in again at the nape
    vol = blend(r(0.12), egg(at(0, 0.070, 0.150), (r(0.400), r(0.470), r(0.415))), egg(at(0, 0.085, -0.080), (r(0.420), r(0.430), r(0.330))))
    scalp = ap.grow(head.face, r(0.030))
    whorl = np.array([0.0, 0.120])                          # (x, y) the locks run out from
    parts = []

    def hairline(P):
        x, y, z = np.abs(P[:, 0] - c[0]) / h, (P[:, 1] - c[1]) / h, (P[:, 2] - c[2]) / h
        return np.where(y < -0.05, z > np.interp(x, [0, 0.20, 0.30, 0.36], [0.250, 0.180, 0.030, -0.05]), np.where(y < 0.16, z > 0.05, z > -0.30))
    inner = ap.sdf.mesh("hair_cap", scalp, at(-0.5, -0.55, -0.5), at(0.5, 0.65, 0.62), 0.005, M["hair_in"], keep=hairline, tris=1500)
    parts.append((inner, "head"))

    def path(az, z_end, lift, tip=(0.0, 0.0), z0=0.572, n=16, sway=0.0, inward=0.0):
        """A lock from the whorl down over the outline: az degrees from the back, tip: how far its end leaves it (out, round)."""
        zs = [z for z in (0.47, 0.34, 0.18, 0.0, -0.16) if z > z_end + 0.10] + [z_end + 0.06, z_end]
        P = [np.array([*(c[:2] + whorl * h), c[2] + z0 * h]) + 0.05 * h * np.array([math.sin(math.radians(az)), math.cos(math.radians(az)), 0])]
        for i, z in enumerate(zs):
            u = i / (len(zs) - 1)
            a = math.radians(az + sway * math.sin(u * 3.0) + tip[1] * max(0.0, u - 0.55) / 0.45)
            d = np.array([math.sin(a), math.cos(a), 0.0])
            o = np.array([c[0], c[1] + 0.07 * h, c[2] + max(z, -0.30) * h])
            q = ap.sdf.cast(vol, [o + d * h], -d, reach=h)[0][0]
            q[2] = c[2] + z * h
            q += d * h * (lift + tip[0] * max(0.0, u - 0.5) ** 2 * 4 - inward * max(0.0, -0.18 - z))
            P.append(q)
        return ip.smooth(P, n)

    ring = c[2] + 0.255 * h
    back = []

    def add(name, P, w, th, kind, bone, ring_z=ring, taper=(0.35, 0.75, 1.0, 1.0, 0.92, 0.70, 0.40, 0.0), mat="hair", lean=0.0):
        o = P - np.array([c[0], c[1] + 0.07 * h, 0])
        n = o * (1, 1, 0) / np.maximum(np.linalg.norm(o[:, :2], axis=1, keepdims=True), 1e-9)
        n = n + np.array([0, 0, 1.0]) * step(P[:, 2], c[2] + 0.30 * h, c[2] + 0.58 * h)[:, None] * 1.6
        parts.append((ap.lock(name, P, n, [w * t for t in taper], [th * t for t in (0.5, 0.8, 1.0, 1.0, 1.0, 0.9, 0.6, 0.0)], M[mat], kind=kind, ring_z=ring_z), bone))

    chains = []
    for k, az in enumerate((-100, -60, -20, 20, 60, 100)):
        P = path(az, -0.40, 0.0)
        chains.append(f"hairBob{k}")
        bc.spring(chains[-1], ip.smooth(P[P[:, 2] < c[2] - 0.02 * h], 2), "head")
    bob = "spring:" + ",".join(chains)
    rng = np.random.default_rng(3)
    for k in range(12):                                      # under layer, down to the nape
        az = -112 + 224 * k / 11
        add(f"under{k}", path(az, -0.455 + 0.05 * abs(az) / 112 + rng.uniform(-0.02, 0.02), -0.035, tip=(0.05, rng.uniform(-5, 5)), inward=0.55), r(0.185), r(0.050), k, bob)
    for k in range(11):                                      # the main layer turns in under the ears and flicks out at the ends
        az = -108 + 216 * k / 10 + rng.uniform(-3, 3)
        flick = 0.085 if k % 2 else 0.035
        add(f"bob{k}", path(az, -0.330 + rng.uniform(-0.035, 0.03) - 0.03 * (k % 2), 0.004 + 0.012 * (k % 2), tip=(flick, rng.uniform(4, 13) * (1 if k % 2 else -1)), inward=0.25), r(0.195), r(0.062), k + 1, bob)
    for k in range(9):                                       # short layer over the crown
        az = -96 + 192 * k / 8 + rng.uniform(-4, 4)
        add(f"crown{k}", path(az, -0.075 + rng.uniform(-0.05, 0.05), 0.030 + 0.012 * (k % 2), tip=(0.055, rng.uniform(5, 14) * (1 if k % 2 else -1))), r(0.200), r(0.058), k + 2, "head")

    # fringe: from the whorl over the forehead, swept to her right, a gap over the left eye
    def fringe(x, z_end, lift, sweep=0.0, x0=None, y_out=0.0):
        x0 = 0.45 * x if x0 is None else x0
        y = lambda q: 1.45 * q * q                                                     # the forehead falls away to the sides   # noqa: E731
        pts = [at(0.10 * x, 0.085, 0.578), at(x0, -0.120, 0.548), at(0.80 * x, -0.325 + y(0.8 * x), 0.405), at(0.96 * x, -0.430 + y(x), 0.240), at(x + 0.45 * sweep, -0.445 + y(x), 0.120), at(x + sweep, -0.440 + y(x + sweep), z_end)]
        P = ip.smooth(pts, 16)
        top = P[:, 2] > c[2] + 0.13 * h
        P[top] = ap.sdf.snap(vol, P[top], r(lift), steps=6)
        P = ip.push_out(head.face, P, r(0.045 + lift))
        P[-5:, 1] -= r(y_out) * np.linspace(0, 1, 5)
        return ip.smooth(P[::2], 16)
    for k, (x, z, lift, sweep, w) in enumerate(((-0.372, -0.100, 0.004, 0.010, 0.140), (0.372, -0.120, 0.004, -0.010, 0.140), (-0.300, -0.030, 0.012, -0.020, 0.150), (0.300, -0.050, 0.012, 0.025, 0.150), (-0.205, 0.015, 0.022, -0.045, 0.155), (0.215, 0.010, 0.022, 0.030, 0.150),
                                                (-0.105, -0.005, 0.030, -0.040, 0.150), (0.120, 0.040, 0.030, 0.035, 0.140), (0.010, -0.035, 0.040, -0.035, 0.150))):
        P = fringe(x, z, lift, sweep)
        n = np.array([(1.1 * (p[0] - c[0]) / h, -1.0, 2.2 * max(0.0, (p[2] - c[2]) / h - 0.25)) for p in P])
        parts.append((ap.lock(f"fringe{k}", P, n, [r(w) * t for t in (0.4, 0.8, 1.0, 1.0, 0.86, 0.60, 0.30, 0.0)], [r(0.052) * t for t in (0.5, 0.8, 1.0, 1.0, 0.9, 0.7, 0.45, 0.0)], M["hair"], kind=k, ring_z=ring), "head"))
    for k, (x, z, sweep, w) in enumerate(((-0.055, 0.055, 0.045, 0.040), (0.165, 0.075, -0.040, 0.036), (-0.255, 0.030, 0.030, 0.036))):        # loose strands over it
        P = fringe(x, z, 0.055, sweep)[3:]
        n = np.array([(1.1 * (p[0] - c[0]) / h, -1.0, 2.2 * max(0.0, (p[2] - c[2]) / h - 0.25)) for p in P])
        parts.append((ap.lock(f"wisp{k}", P, n, [r(w) * t for t in (0.0, 0.7, 1.0, 1.0, 0.8, 0.5, 0.0)], [r(0.022) * t for t in (0.0, 0.8, 1.0, 1.0, 0.8, 0.5, 0.0)], M["hair"], kind=k + 1, ring_z=ring, across=4), "head"))

    for sx, s in ((-1, "R"), (1, "L")):                      # long locks before the ears, down to the collar
        pts = [at(0.13 * sx, -0.06, 0.550), at(0.300 * sx, -0.180, 0.360), at(0.372 * sx, -0.235, 0.120), at(0.392 * sx, -0.250, -0.120), at(0.385 * sx, -0.265, -0.360), at(0.362 * sx, -0.285, -0.560), at(0.350 * sx, -0.300, -0.700)]
        P = ip.smooth(pts, 20)
        bc.spring(f"lock{s}", ip.smooth(P[P[:, 2] < c[2] - 0.12 * h], 3), "head")
        n = np.array([(0.9 * sx, -0.75, 0.25)] * len(P))
        parts.append((ap.lock(f"side{s}", P, n, [r(0.150) * t for t in (0.4, 0.8, 1.0, 1.0, 0.95, 0.8, 0.5, 0.0)], [r(0.060) * t for t in (0.5, 0.8, 1.0, 1.0, 0.9, 0.7, 0.45, 0.0)], M["hair"], kind=1 + (sx > 0), ring_z=ring), f"spring:lock{s}"))
        pts = [at(0.300 * sx, -0.06, 0.40), at(0.398 * sx, -0.115, 0.150), at(0.425 * sx, -0.120, -0.080), at(0.420 * sx, -0.130, -0.260), at(0.440 * sx, -0.150, -0.420)]
        P = ip.smooth(pts, 14)
        parts.append((ap.lock(f"cheek{s}", P, np.array([(1.0 * sx, -0.35, 0.1)] * len(P)), [r(0.160) * t for t in (0.4, 0.9, 1.0, 0.95, 0.7, 0.4, 0.0)], [r(0.055) * t for t in (0.5, 0.9, 1.0, 1.0, 0.8, 0.5, 0.0)], M["hair"], kind=2 + (sx > 0), ring_z=ring), bob))
    for k, pts in enumerate(([(0.01, 0.02, 0.560), (0.0, -0.040, 0.640), (0.045, -0.030, 0.735), (0.120, 0.010, 0.745), (0.165, 0.030, 0.700)], [(0.0, 0.06, 0.560), (-0.02, 0.05, 0.630), (-0.075, 0.070, 0.690), (-0.130, 0.090, 0.680)])):
        P = ip.smooth([at(*p) for p in pts], 12)
        parts.append((ap.lock(f"ahoge{k}", P, np.array([(0, -0.6, 1.0)] * len(P)), [r(0.050) * t for t in (0.8, 1.0, 1.0, 0.8, 0.5, 0.0)], [r(0.026) * t for t in (0.9, 1.0, 1.0, 0.8, 0.5, 0.0)], M["hair"], kind=k, across=4), "head"))
    ap.sharpen_hair(parts)
    return parts + bow_ribbon(head, M)


def bow_ribbon(head, M):
    """The big ribbon at the back of her head: two folded loops, a knot, swallow-tailed ends."""
    h, c = head.h, np.array(head.c)
    k0 = c + np.array([0.0, 0.565, 0.300]) * h
    parts = []
    for sx, s in ((-1, "R"), (1, "L")):
        b = lambda x, y, z: k0 + np.array([x * sx, y, z]) * h                         # noqa: E731
        P = ip.smooth([b(0.02, -0.005, 0.0), b(0.16, 0.055, 0.060), b(0.36, 0.045, 0.120), b(0.475, 0.0, 0.140), b(0.440, -0.050, 0.120), b(0.30, -0.060, 0.080), b(0.13, -0.040, 0.035), b(0.02, -0.02, 0.0)], 24)
        side = np.array([(-0.32 * sx, 0.10, 1.0)] * len(P))
        parts.append((ap.tape(f"ribbon_loop{s}", P, side, [r_ * h for r_ in (0.07, 0.19, 0.30, 0.34, 0.31, 0.22, 0.12, 0.06)], M["sky"], rim=M["white"], thick=0.004, across=4, crown=0.030 * h, up=(0, 1.0, 0)), "head"))
        T = ip.smooth([b(0.0, 0.015, -0.02), b(0.075, 0.075, -0.200), b(0.150, 0.085, -0.480), b(0.225, 0.120, -0.760), b(0.285, 0.165, -1.000)], 16)
        name = bc.spring(f"capeRibbon{s}", ip.smooth(T, 4), "head")
        parts.append((ap.tape(f"ribbon_tail{s}", T, (1.0, 0.15 * sx, 0.12), [0.05 * h, 0.13 * h, 0.17 * h, 0.19 * h, 0.21 * h], M["sky"], rim=M["white"], thick=0.003, across=4, end=0.09 * h), name))
    parts.append((rounded_box("ribbon_knot", Vector(k0 + np.array([0, 0.012, 0.0]) * h), (0.042 * h, 0.040 * h, 0.060 * h), M["sky"], 0.007, 3), "head"))
    parts.append((torus("ribbon_ring", Vector(k0 + np.array([0, 0.012, 0.0]) * h), 0.052 * h, 0.012 * h, M["gold"], rot=(math.pi / 2, 0, 0), seg=20, mseg=6), "head"))
    return parts


# ---- body ---------------------------------------------------------------------------------------------------------------------------------
def figure(J):
    """A slim, trained young woman."""
    torso = blend(0.045, egg((0, 0.004, 1.140), (0.101, 0.074, 0.135)), egg((0, 0.004, 1.010), (0.080, 0.062, 0.110)), egg((0, 0.008, 0.875), (0.124, 0.094, 0.100)),
                  mirrored(egg((0.047, -0.050, 1.143), (0.054, 0.052, 0.054))), mirrored(egg((0.056, 0.040, 0.850), (0.062, 0.060, 0.066))),
                  mirrored(tube([(0.024, 0.018, 1.284, 0.024), (0.066, 0.010, 1.262, 0.028), (0.112, 0.003, 1.232, 0.034)])))

    def arm(s, sx):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        lp = lambda a, b, t, r: (*(a + (b - a) * t), r)                              # noqa: E731
        d = (wr - el) / np.linalg.norm(wr - el)
        return tube([lp(sh, el, 0.0, 0.0350), lp(sh, el, 0.35, 0.0325), lp(sh, el, 0.75, 0.0285), lp(sh, el, 1.0, 0.0265), lp(el, wr, 0.25, 0.0275), lp(el, wr, 0.7, 0.0215), (*(wr + d * 0.004), 0.0180)])

    def leg(s, sx):
        x = lambda v: v * sx                                                          # noqa: E731
        return blend(0.02, tube([(x(0.071), 0.004, 0.835, 0.074), (x(0.075), -0.002, 0.700, 0.0655), (x(0.080), -0.010, 0.550, 0.0500), (x(0.084), -0.014, 0.465, 0.0425), (x(0.085), -0.004, 0.395, 0.0420),
                                 (x(0.087), 0.006, 0.300, 0.0415), (x(0.089), 0.014, 0.170, 0.0290), (x(0.090), 0.016, 0.085, 0.0260)]), egg((x(0.086), 0.022, 0.340), (0.040, 0.036, 0.085)))
    return ap.Figure(J, torso, arm, leg)


# ---- clothes ----------------------------------------------------------------------------------------------------------------------------
def hem_sheet(base, ground, n=2048, m=512, waves=11):
    """A skirt's picture: a coloured hem with a gold line, and curling gusts of wind above it. base: colour of the band."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    p.lay(0.35 * step(W, 0.70, 1.0), ground)                                          # (shade under the belt)
    p.lay(np.clip((0.150 - W) * m / 2, 0, 1), base)
    p.lay(np.clip((0.012 - np.abs(W - 0.172)) * m / 2, 0, 1), "#E6B94E")
    asp = n / m * 0.30                                       # the cloth is about 1.3 m round and 0.25 m deep

    def curls(d, X, Y):
        for i in range(waves):
            x0 = (i + 0.5) / waves
            for f, (dx, dz, r, turns) in enumerate(((0.0, 0.0, 0.085, 1.45), (0.022, 0.070, 0.050, 1.25))):
                pts = []
                for t in np.linspace(0, 1, 60):
                    g = -0.5 * math.pi + turns * 2 * math.pi * t
                    q = r * (1 - 0.80 * t)
                    pts.append((x0 + dx + q * math.cos(g) / asp * 0.30, 0.300 + dz + q * math.sin(g)))
                tail = [(x0 + dx - 0.040 * (1 - t) ** 1.0, 0.300 + dz - r + 0.018 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 16)]
                P = tail + pts
                for k in range(len(P) - 1):
                    w = 0.0095 * math.sin(math.pi * min(1.0, 0.12 + 0.9 * k / len(P))) * (1 - 0.35 * f)
                    a, b = P[k], P[k + 1]
                    d.line([X(a[0]), Y(a[1]), X(b[0]), Y(b[1])], fill=255, width=max(1, int(w * m * 3)))
    p.draw(curls, base)
    p.a[-1, 0] = 0
    return p


def scarf_sheet(n=256, m=1024):
    """The scarf's ends run out into white, with gusts and a gold line."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    p.lay(0.92 * step(1 - W, 0.52, 0.93), "#F7F5F0")
    p.lay(np.clip((0.010 - np.abs(W - 0.060)) * m / 2, 0, 1), "#E6B94E")
    p.lay(np.clip((0.0045 - np.abs(W - 0.092)) * m / 2, 0, 1), "#E6B94E")

    def gusts(d, X, Y):
        for (x0, z0, r, sgn) in ((0.36, 0.200, 0.16, 1), (0.66, 0.315, 0.13, -1), (0.40, 0.425, 0.10, 1)):
            pts = [(x0 - sgn * 0.34 * (1 - t), z0 - r / 4 * 1.0 + 0.01 * math.sin(3 * t)) for t in np.linspace(0, 1, 12)]
            for t in np.linspace(0, 1, 50):
                g, q = -math.pi / 2 + 1.35 * 2 * math.pi * t, r * (1 - 0.8 * t)
                pts.append((x0 + sgn * q * math.cos(g), z0 + q * math.sin(g) / 4))
            for k in range(len(pts) - 1):
                w = 0.032 * math.sin(math.pi * min(1.0, 0.12 + 0.9 * k / len(pts)))
                d.line([X(pts[k][0]), Y(pts[k][1]), X(pts[k + 1][0]), Y(pts[k + 1][1])], fill=255, width=max(1, int(w * n * 3)))
    p.draw(gusts, "#3687BC")
    p.a[-1, 0] = 0
    return p


BOX = lambda x, y0, y1, z0, z1: ((-x, y0, z0), (x, y1, z1))                           # noqa: E731


def top(J, fig, M):
    """Blouse with gathered puff sleeves, corset with gold trims and lacing, chest guard with its strap, belt."""
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    puffs = []
    for s, sx in (("L", 1), ("R", -1)):
        sh, el = np.array(J[f"shoulder.{s}"]), np.array(J[f"elbow.{s}"])
        d = (el - sh) / np.linalg.norm(el - sh)
        c = sh + d * 0.026 + np.array([0.004 * sx, 0, 0.002])
        e = egg(c, (0.0485, 0.0520, 0.0560), rot=(0, 0, 0))

        def puff(P, e=e, c=c, d=d):                          # gathered toward the band
            q = P - c
            a = q @ d
            side = q - a[:, None] * d
            g = np.arctan2(side @ np.array([0, 1.0, 0]), side @ np.cross(d, (0, 1.0, 0)))
            return e(P) - 0.0024 * np.sin(g * 13) * step(np.abs(a), 0.008, 0.045)
        puffs.append(puff)
    cloth = blend(0.018, ap.grow(fig.torso, 0.006), *puffs)
    shirt = lambda P: cloth(P) - 0.0016 * np.sin(P[:, 0] * 150 + 3 * np.sin(P[:, 2] * 30)) * step(-P[:, 2], -1.135, -1.095) * step(-P[:, 1], 0.0, 0.04)          # noqa: E731  (drawn in under the bust)
    neck = lambda P: np.hypot(P[:, 0] / 0.050, (P[:, 1] - 0.006) / 0.052) < 1         # noqa: E731
    o = fig.shell("blouse", shirt, BOX(0.22, -0.16, 0.14, 0.93, 1.33), M["white"], keep=lambda P: (P[:, 2] > 1.06) & ~((P[:, 2] > 1.25) & neck(P)), step_mm=5.0, tris=3800, hand=False)
    add(o)
    for s, sx in (("L", 1), ("R", -1)):
        ring = ap.round_limb(ap.grow(fig.arms[s], 0.002), J[f"shoulder.{s}"], J[f"elbow.{s}"], 0.325)
        for nm, w, lift, mat in (("cuff", 0.018, 0.0010, "sky"), ("cuff_line", 0.005, 0.0042, "gold")):
            add(fig.skin(ip.band(f"{nm}{s}", ap.grow(fig.arms[s], 0.002), ring, w, M[mat], lift=lift, thick=0.003, across=3, closed=True)))

    corset = ap.grow(fig.torso, 0.0115)
    peak = lambda x, y: np.where(y < 0, 1.092 + 0.004 * np.exp(-(x / 0.022) ** 2) - 0.012 * np.exp(-((np.abs(x) - 0.052) / 0.030) ** 2), 1.092 + 0.020 * step(y, 0.0, 0.06))      # noqa: E731
    o = fig.shell("corset", corset, BOX(0.16, -0.14, 0.13, 0.90, 1.16), M["sky"], keep=lambda P: (P[:, 2] > 0.918) & (P[:, 2] < peak(P[:, 0], P[:, 1])), step_mm=4.5, tris=2600, wall=0.004, rim=M["gold"], hand=False)
    add(o)
    line = ap.ring_path(corset, 1.09, tilt=lambda a: float(peak(np.array([0.1 * math.cos(a)]), np.array([0.09 * math.sin(a)]))[0]) - 1.09, n=72, start=math.pi / 2)
    add(fig.skin(ip.band("corset_top", corset, line, 0.0085, M["gold"], lift=0.0015, thick=0.003, across=2, closed=True), False))
    panel = lambda z: ap.sdf.cast(corset, [(0, -0.3, z)], (0, 1, 0))[0][0]             # noqa: E731
    P = np.array([panel(z) for z in np.linspace(1.092, 0.950, 12)])
    add(fig.skin(ip.band("busk", corset, P, [0.050, 0.044, 0.038, 0.036, 0.040], M["white"], lift=0.0012, thick=0.002, across=4), False))
    for sx in (-1, 1):
        E = np.array([ap.sdf.cast(corset, [(sx * w, -0.3, z)], (0, 1, 0))[0][0] for z, w in zip(np.linspace(1.090, 0.950, 12), np.interp(np.linspace(0, 1, 12), [0, 0.33, 0.66, 1], [0.0255, 0.0205, 0.0185, 0.0205]))])
        add(fig.skin(ip.band(f"busk_edge{sx}", corset, E, 0.0045, M["gold"], lift=0.0024, thick=0.002, across=2), False))
        for g in (52, 104):                                  # seams
            az = math.radians(-90 + sx * g)
            Q = np.array([ap.sdf.cast(corset, [np.array([math.cos(az) * 0.3, math.sin(az) * 0.3, z])], (-math.cos(az), -math.sin(az), 0))[0][0] for z in np.linspace(1.076, 0.940, 9)])
            add(fig.skin(ip.band(f"seam{sx}{g}", corset, Q, 0.0045, M["sky_dark"], lift=0.0006, thick=0.0012, across=2), False))
    for i, z in enumerate(np.linspace(1.074, 0.972, 5)):     # lacing
        for sx in (-1, 1):
            a, b = np.array([0.0175 * sx, z]), np.array([-0.0175 * sx, z - 0.019])
            Q = np.array([ap.sdf.cast(corset, [(x, -0.3, h)], (0, 1, 0))[0][0] for x, h in (a + (b - a) * t for t in np.linspace(0, 1, 6))])
            add(fig.skin(ip.band(f"lace{i}{sx}", corset, Q, 0.0036, M["navy"], lift=0.0034 + 0.0012 * (sx > 0), thick=0.0016, across=2), False))

    # the archer's guard over the left breast, its strap over the right shoulder
    over = ap.grow(shirt, 0.0035)
    guard = lambda P: (((P[:, 0] - 0.040) / 0.066) ** 2 + ((P[:, 2] - 1.146 - 0.25 * (P[:, 0] - 0.04)) / 0.056) ** 2 < 1) & (P[:, 1] < -0.01)       # noqa: E731
    add(fig.shell("guard", ap.grow(shirt, 0.0062), BOX(0.13, -0.16, 0.02, 1.06, 1.23), M["leather"], keep=guard, step_mm=4.0, tris=900, wall=0.004, rim=M["gold"], hand=False))
    g = np.linspace(0, 2 * math.pi, 49)
    edge = np.stack([0.040 + 0.063 * np.cos(g), np.full(49, -0.3), 1.146 + 0.0530 * np.sin(g) + 0.25 * 0.063 * np.cos(g)], axis=1)
    E = ap.sdf.cast(ap.grow(shirt, 0.0062), edge, (0, 1, 0))[0]
    add(fig.skin(ip.band("guard_rim", ap.grow(shirt, 0.0062), E, 0.0065, M["gold"], lift=0.0010, thick=0.0025, across=2, closed=True), False))
    strap = [(-0.050, -0.09, 1.225), (-0.074, -0.045, 1.262), (-0.076, 0.010, 1.284), (-0.062, 0.055, 1.255), (-0.030, 0.085, 1.190), (0.030, 0.090, 1.110), (0.085, 0.060, 1.060), (0.112, 0.0, 1.072), (0.100, -0.050, 1.100)]
    front = [(-0.012, -0.09, 1.176)]
    Q = ip.smooth(front + strap, 56)
    add(fig.skin(ip.band("strap", over, Q, 0.017, M["leather"], lift=0.0026, thick=0.003, across=3), False))
    for sx in (-1, 1):
        add(fig.skin(ip.band(f"strap_edge{sx}", over, ap.beside(over, Q, 0.0072 * sx), 0.0034, M["gold"], lift=0.0048, thick=0.0016, across=2), False))
    k = int(0.13 * len(Q))
    q = ap.sdf.snap(over, Q[k][None], 0.008)[0]
    add(fig.skin(rounded_box("strap_buckle", Vector(q), (0.013, 0.0035, 0.013), M["gold"], 0.003, 2, rot=(0.35, 0, 0.5)), False))

    for z in (1.226, 1.202, 1.178):                          # buttons
        q = ap.sdf.cast(shirt, [(0.0015, -0.3, z)], (0, 1, 0))[0][0]
        add(fig.skin(ellipsoid(f"button{z}", Vector(q + (0, -0.0008, 0)), (0.0046, 0.0026, 0.0046), M["gold"], 12, 6), False))

    belt = ap.grow(fig.torso, 0.0125)
    line = ap.ring_path(belt, 0.930, tilt=lambda a: 0.004 * math.sin(a), n=52, start=math.pi / 2)
    add(ip.band("belt", belt, line, 0.026, M["leather"], lift=0.0010, thick=0.004, across=3, closed=True), "hips")
    for dz in (-0.0105, 0.0105):
        add(ip.band(f"belt_line{dz}", belt, line + np.array([0, 0, dz]), 0.0035, M["gold"], lift=0.0050, thick=0.0015, across=2, closed=True), "hips")
    f = ap.sdf.cast(belt, [(0, -0.3, 0.926)], (0, 1, 0))[0][0] + np.array([0, -0.0055, 0])
    add(rounded_box("buckle", Vector(f), (0.020, 0.006, 0.017), M["gold"], 0.005, 3), "hips")
    add(ellipsoid("buckle_gem", Vector(f) + Vector((0, -0.006, 0)), (0.0095, 0.005, 0.0085), M["wind"], 16, 10), "hips")
    for sx in (-1, 1):                                       # little wings either side of it
        for i, (dx, dz, ln) in enumerate(((0.020, 0.004, 0.036), (0.020, -0.002, 0.029), (0.020, -0.008, 0.021))):
            a = f + np.array([dx * sx, 0, dz])
            b = ap.sdf.snap(belt, (a + np.array([ln * sx, 0.02, 0.010 - 0.007 * i]))[None], 0.007)[0]
            P = ip.smooth([a, (a + b) / 2 + np.array([0, -0.004, 0.002]), b], 8)
            add(ip.clump(f"buckle_wing{sx}{i}", P, np.array([(0.3 * sx, -1.0, 0)] * len(P)), [0.006, 0.0095, 0.008, 0.0], [0.002, 0.003, 0.002, 0.0], M["gold"], across=4), "hips")
    return parts, shirt


def skirts(J, fig, M):
    ip.painted([M["skirt"]], hem_sheet("#5DB8E6", "#C9D3EA"))
    ip.painted([M["over"]], hem_sheet("#F7F5F0", "#3687BC", waves=9))
    chains = bc.radial_springs("skirt", 0.915, 0.665, 0.130, 0.232, n=14, segs=3, parent="hips", yscale=0.86)
    under = ap.grow(fig.lower, 0.003)
    a = ap.pleated("skirt", M["skirt"], M["sky"], 0.932, 0.110, 0.690, 0.212, lambda d: 0.700, pleats=24, amp=0.013, rows=10, under=under, start=90.0)
    b = ap.pleated("overskirt", M["over"], M["gold"], 0.934, 0.1175, 0.690, 0.236, lambda d: 0.785 - 0.150 * float(step(d, 40, 165)), pleats=20, amp=0.012, opening=16, spread=52, rows=10, under=under, clear=0.0125)
    a["texel"] = b["texel"] = 1.5
    return [(a, chains), (b, chains)]


def legs(J, fig, M):
    parts = [(fig.shell("tights", ap.grow(fig.lower, 0.002), BOX(0.20, -0.14, 0.14, 0.36, 0.93), M["tights"], keep=lambda P: (P[:, 2] < 0.925) & (P[:, 2] > 0.368), step_mm=6.5, tris=2400, hand=False), "skinned")]
    for s, sx in (("L", 1), ("R", -1)):
        p = lambda x, y, z: (sx * (0.0895 + x), y, z)                                 # noqa: E731
        shaft = blend(0.012, tube([(sx * 0.0845, -0.006, 0.405, 0.0490), (sx * 0.0865, 0.006, 0.310, 0.0475), (sx * 0.0885, 0.014, 0.180, 0.0350), (*p(0, 0.014, 0.095), 0.0325)]), egg((sx * 0.086, 0.024, 0.335), (0.044, 0.041, 0.090)))
        foot = blend(0.022, ap.cone(p(0, 0.014, 0.092), p(0, -0.020, 0.074), 0.033, 0.032), egg(p(0, 0.030, 0.062), (0.029, 0.032, 0.036)), ap.cone(p(0, -0.030, 0.062), p(0.002, -0.095, 0.038), 0.031, 0.030),
                     egg(p(0.001, -0.112, 0.034), (0.034, 0.042, 0.026)))
        whole = blend(0.030, shaft, foot)
        floor = lambda P: np.interp(P[:, 1], [-0.16, -0.085, -0.020, 0.060], [0.014, 0.012, 0.030, 0.040])       # noqa: E731
        creased = lambda P, whole=whole: whole(P) - 0.0014 * np.sin((P[:, 2] - 0.4 * P[:, 1]) * 330) * np.exp(-((P[:, 2] - 0.118) / 0.022) ** 2)       # noqa: E731
        boot = lambda P, f=creased, floor=floor: np.maximum(f(P), (floor(P) - P[:, 2]) * 0.95)       # noqa: E731
        lo, hi = (min(p(-0.07, 0, 0)[0], p(0.07, 0, 0)[0]), -0.175, -0.005), (max(p(-0.07, 0, 0)[0], p(0.07, 0, 0)[0]), 0.085, 0.425)
        crest = lambda x, y: 0.392 + 0.016 * np.exp(-((x - sx * 0.0845) / 0.022) ** 2) * (y < 0)         # noqa: E731
        parts.append((fig.shell(f"boot{s}", boot, (lo, hi), M["boot"], keep=lambda P: P[:, 2] < crest(P[:, 0], P[:, 1]), step_mm=5.0, tris=2000, hand=False), "skinned"))
        sole = lambda P, foot=foot, floor=floor: np.maximum(np.maximum(foot(P) - 0.0045 + 0.0 * P[:, 0], P[:, 2] - floor(P) - 0.006), np.maximum(floor(P) - 0.012 - P[:, 2], 0.001 - P[:, 2]))       # noqa: E731
        parts.append((ap.sdf.mesh(f"sole{s}", sole, lo, (hi[0], hi[1], 0.07), 0.0042, M["sole"], tris=700, rounds=1), f"foot.{s}"))
        heel = lambda P: np.maximum(np.hypot((P[:, 0] - p(0, 0, 0)[0]) / 0.92, P[:, 1] - 0.032) - np.interp(P[:, 2], [0, 0.034], [0.0215, 0.0275]), np.maximum(P[:, 2] - 0.034, 0.001 - P[:, 2]))     # noqa: E731
        parts.append((ap.sdf.mesh(f"heel{s}", heel, (lo[0], 0.0, -0.005), (hi[0], 0.075, 0.045), 0.0042, M["sole"], tris=260, rounds=1), f"foot.{s}"))
        kn, an = J[f"knee.{s}"], J[f"ankle.{s}"]
        # turned-down top with a gold edge
        cuff = ap.grow(shaft, lambda P: 0.0050 + 0.010 * step(-P[:, 2], -0.400, -0.352))
        low = lambda x, y: 0.352 - 0.020 * np.exp(-((x - sx * 0.0845) / 0.030) ** 2) * (y < 0)       # noqa: E731
        parts.append((fig.shell(f"boot_cuff{s}", cuff, (lo, hi), M["sky"], keep=lambda P: (P[:, 2] < crest(P[:, 0], P[:, 1]) + 0.002) & (P[:, 2] > low(P[:, 0], P[:, 1])), step_mm=4.5, tris=1100, wall=0.0035, rim=M["gold"], hand=False), "skinned"))
        ring = ap.ring_path(cuff, 0.352, tilt=lambda a: -0.020 * math.exp(-(0.049 * math.cos(a) / 0.030) ** 2) * (math.sin(a) < 0) + 0.004, centre=(sx * 0.0845, -0.002), n=48, start=math.pi / 2)
        parts.append((fig.skin(ip.band(f"cuff_edge{s}", cuff, ring, 0.006, M["gold"], lift=0.0012, thick=0.0025, across=2, closed=True), False), "skinned"))
        front = np.array([ap.sdf.cast(shaft, [(sx * (0.0845 + 0.004 * t), -0.3, 0.330 - 0.195 * t)], (0, 1, 0))[0][0] for t in np.linspace(0, 1, 12)])
        parts.append((fig.skin(ip.band(f"placket{s}", whole, front, [0.022, 0.020, 0.018, 0.016], M["sky"], lift=0.0010, thick=0.0018, across=3), False), "skinned"))
        for i, z in enumerate((0.300, 0.262, 0.224, 0.186)):         # clasps over it
            c = ap.sdf.cast(shaft, [(sx * 0.0865, -0.3, z)], (0, 1, 0))[0][0]
            Q = np.array([ap.sdf.cast(shaft, [(sx * 0.0865 + x, -0.3, z + 0.0)], (0, 1, 0))[0][0] for x in np.linspace(-0.0155, 0.0155, 6)])
            parts.append((fig.skin(ip.band(f"clasp{s}{i}", whole, Q, 0.0052, M["gold"], lift=0.0034, thick=0.0018, across=2), False), "skinned"))
            del c
        for z, tl in ((0.118, 0.30),):                       # ankle strap
            ring = ap.ring_path(whole, z, tilt=lambda a: -0.012 * math.sin(a), centre=(sx * 0.0895, 0.010), n=40, start=math.pi / 2)
            parts.append((fig.skin(ip.band(f"ankle{s}", whole, ring, 0.0130, M["leather"], lift=0.0014, thick=0.0028, across=3, closed=True), False), "skinned"))
            del tl
        c = ap.sdf.cast(whole, [(sx * 0.3, 0.012, 0.120)], (-sx, 0, 0), reach=0.3)[0][0] + np.array([0.004 * sx, 0, 0])
        parts.append((ellipsoid(f"ankle_gem{s}", Vector(c), (0.0045, 0.0085, 0.0085), M["wind"], 14, 8), f"shin.{s}"))
        for i, (ln, up, w) in enumerate(((0.088, 0.62, 0.0170), (0.074, 0.34, 0.0165), (0.056, 0.04, 0.0145))):          # wings at the ankles
            d = np.array([0.36 * sx, 0.86, up])
            d /= np.linalg.norm(d)
            a = c + np.array([0.001 * sx, 0.004, 0.004 - 0.006 * i])
            P = ip.smooth([a, a + d * ln * 0.5 + np.array([0.007 * sx, 0, -0.003]), a + d * ln + np.array([0, 0, 0.010])], 10)
            parts.append((ip.clump(f"ankle_wing{s}{i}", P, np.array([(1.0 * sx, -0.25, 0.1)] * len(P)), [0.45 * w, w, w, 0.75 * w, 0.0], [0.002, 0.0032, 0.0032, 0.0025, 0.0], M["white"] if i else M["sky"], across=4), f"shin.{s}"))
        del kn, an
    return parts


def sleeves(J, fig, M):
    """Right: a detached bell sleeve. Left, the bow arm: a glove to above the elbow and a bracer."""
    parts = []
    arms = lambda P: np.minimum(fig.arms["L"](P), fig.arms["R"](P))                  # noqa: E731
    cut = {s: ((np.array(J[f"wrist.{s}"]) - np.array(J[f"elbow.{s}"])), np.array(J[f"wrist.{s}"])) for s in "LR"}

    def bare(P):
        t = [(P - np.array(J[f"shoulder.{s}"])) @ (np.array(J[f"elbow.{s}"]) - np.array(J[f"shoulder.{s}"])) / 0.0657 for s in "LR"]
        l, r = P[:, 0] > 0, P[:, 0] < 0
        ok = lambda s: (P - cut[s][1]) @ cut[s][0] < 0.0                             # noqa: E731
        return (l & (t[0] > 0.30) & (t[0] < 0.80) & ok("L")) | (r & (t[1] > 0.30) & ok("R"))
    parts.append((fig.shell("arm_skin", arms, BOX(0.38, -0.08, 0.06, 0.78, 1.20), M["skin"], keep=bare, step_mm=5.5, tris=1500), "skinned"))
    sh, el, wr = (np.array(J[f"{j}.L"]) for j in ("shoulder", "elbow", "wrist"))
    ua, fa = el - sh, wr - el
    glove = ap.grow(fig.arms["L"], 0.0028)
    parts.append((fig.shell("glove_arm", glove, ((0.12, -0.08, 0.78), (0.39, 0.06, 1.16)), M["leather"], keep=lambda P: ((P - sh) @ ua / (ua @ ua) > 0.70) & ((P - wr) @ fa < 0.0005), step_mm=5.5, tris=1100, wall=0.003, rim=M["gold"]), "skinned"))
    ring = ap.round_limb(glove, sh, el, 0.72)
    parts.append((fig.skin(ip.band("glove_edge", glove, ring, 0.0065, M["gold"], lift=0.0012, thick=0.0025, across=2, closed=True)), "skinned"))
    brace = ap.grow(fig.arms["L"], lambda P: 0.0075 + 0.0035 * step((P - el) @ fa / (fa @ fa), 0.75, 0.2))
    t = lambda P: (P - el) @ fa / (fa @ fa)                                          # noqa: E731
    parts.append((fig.shell("bracer", brace, ((0.20, -0.08, 0.78), (0.39, 0.06, 1.06)), M["boot"], keep=lambda P: (t(P) > 0.17 - 0.09 * step(P[:, 0] - (el[0] + (wr[0] - el[0]) * t(P)), 0.0, 0.03)) & (t(P) < 0.90), step_mm=4.5, tris=1100, wall=0.004, rim=M["gold"]), "skinned"))
    for i, u in enumerate((0.28, 0.80)):
        ring = ap.round_limb(brace, el, wr, u)
        parts.append((fig.skin(ip.band(f"bracer_band{i}", brace, ring, 0.013, M["sky"], lift=0.0014, thick=0.0022, across=3, closed=True)), "skinned"))
        parts.append((fig.skin(ip.band(f"bracer_line{i}", brace, ring, 0.0040, M["gold"], lift=0.0040, thick=0.0014, across=2, closed=True)), "skinned"))
    a = ap.sdf.cast(brace, [el + fa * 0.54 + np.array([0.2, -0.10, 0.08])], (-0.2, 0.10, -0.08), reach=0.3)[0][0]
    parts.append((fig.skin(ellipsoid("bracer_gem", Vector(a), (0.0085, 0.0085, 0.0125), M["wind"], 14, 8)), "skinned"))

    # the bell sleeve: from under the elbow to past the wrist, hanging a little lower behind
    sh, el, wr = (np.array(J[f"{j}.R"]) for j in ("shoulder", "elbow", "wrist"))
    fa = wr - el
    ln = np.linalg.norm(fa)
    d = fa / ln
    x = np.cross(d, (0, 1.0, 0))
    x /= np.linalg.norm(x)
    y = np.cross(d, x)
    ip.painted([M["sleeve"]], sleeve_sheet())
    n, rows, pics = ip.fewer(48, 20), [], []
    m = ip.fewer(12, 6)
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n):
            g = 2 * math.pi * i / n
            r = np.interp(k, [0, 0.12, 0.35, 0.7, 1.0], [0.0290, 0.0330, 0.0390, 0.0520, 0.0660])
            low = 0.5 - 0.5 * math.cos(g - math.pi * 0.0)    # 1 on the back of the arm
            r = r * (1 + 0.055 * math.cos(7 * g) * k ** 1.5) + 0.010 * low * k ** 2
            along = 0.04 + (1.10 + 0.16 * low) * k
            row.append(el + d * ln * along + (x * math.cos(g) + y * math.sin(g) * 0.92) * r)
            pics.append((i / n * 0.998 + 0.001, 1 - k * 0.998))
        rows.append(row)
    o = ip.grid_mesh("bell", rows, M["sleeve"], closed=True)
    ip.paint_at(o, np.array(pics), ip.widths(rows))
    f = o.data.polygons[len(o.data.polygons) // 2]
    if np.array(f.normal) @ (np.array(f.center) - (el + d * ((np.array(f.center) - el) @ d))) < 0:
        o.data.flip_normals()
    o.data.materials.append(M["sky"])
    bc.solidify(o, 0.003, rim_mat_offset=1).offset = -1
    nn = len(o.data.vertices)
    bc.apply_modifiers(o)
    o["wall"], o["cloth"], o["texel"] = nn, True, 1.4
    bc.shade(o, True, 60)
    parts.append((fig.skin(o, hand=False), "skinned"))
    ring = np.array([el + d * ln * 0.09 + (x * math.cos(g) + y * math.sin(g)) * 0.045 for g in np.linspace(0, 2 * math.pi, 33)])
    tube_ = ap.cone(el, wr, 0.0292, 0.0292)
    parts.append((fig.skin(ip.band("bell_band", tube_, ring, 0.012, M["sky"], lift=0.0022, thick=0.003, across=3, closed=True)), "skinned"))
    parts.append((fig.skin(ip.band("bell_line", tube_, ring, 0.004, M["gold"], lift=0.0052, thick=0.0016, across=2, closed=True)), "skinned"))
    return parts


def sleeve_sheet(n=1024, m=512):
    p = ap.Picture(n, m)
    U, W = p.grid()
    p.lay(np.clip((0.130 - W) * m / 2, 0, 1), "#5DB8E6")
    p.lay(np.clip((0.010 - np.abs(W - 0.155)) * m / 2, 0, 1), "#E6B94E")
    p.lay(0.55 * np.clip((0.35 + 0.35 * np.cos(U * 2 * math.pi * 7 + math.pi) - 0.45) / 0.2, 0, 1) * step(1 - W, 0.25, 0.7) * (W > 0.165), "#C9D3EA")        # shade in the folds
    p.a[-1, 0] = 0
    return p


def scarf(J, fig, shirt, M):
    """Wound twice round her neck, knotted at the left; two long ends stream behind."""
    ip.painted([M["scarf"]], scarf_sheet())
    parts = []

    def coil(z, rx, ry, r, tilt, ph, lobes=5):
        g = np.linspace(0, 2 * math.pi, 41)
        return [(rx * math.cos(a), 0.006 + ry * math.sin(a), z + tilt * math.sin(a) + 0.004 * math.sin(2 * a + ph), r * (1 + 0.09 * math.sin(lobes * a + ph))) for a in g]
    f = blend(0.006, tube(coil(1.262, 0.066, 0.064, 0.0225, 0.012, 0.4)), tube(coil(1.288, 0.057, 0.056, 0.0200, 0.018, 2.2)), tube(coil(1.276, 0.071, 0.067, 0.0130, -0.014, 4.0)))

    def ridged(P):                                       # folds running round with the cloth, meeting at the knot
        g = np.arctan2(P[:, 1], P[:, 0])
        return f(P) - 0.0024 * np.sin(P[:, 2] * 300 + 1.6 * np.sin(g * 2 + 0.6) + 0.8 * np.sin(g * 3))
    o = ap.sdf.mesh("scarf_wrap", ridged, (-0.12, -0.12, 1.21), (0.12, 0.125, 1.345), 0.0040, M["sky"], tris=2600)
    P = ap.sdf.points(o)
    up = step(P[:, 2], 1.265, 1.325) * 0.45
    ap.sdf.skin(o, {"chest": 1 - up, "neck": up})
    parts.append((o, "skinned"))
    k = np.array([0.052, 0.062, 1.272])
    knot = blend(0.010, egg(k, (0.022, 0.018, 0.024), rot=(0.3, 0.2, 0.6)), egg(k + (0.010, 0.010, -0.014), (0.016, 0.014, 0.018)))
    parts.append((ap.sdf.mesh("scarf_knot", knot, k - 0.045, k + 0.045, 0.004, M["sky"], tris=420), "chest"))
    for i, (ends, w) in enumerate((([(0.060, 0.074, 1.262), (0.096, 0.130, 1.225), (0.126, 0.182, 1.120), (0.146, 0.218, 0.980), (0.160, 0.248, 0.830), (0.172, 0.278, 0.680), (0.182, 0.304, 0.540)], [0.030, 0.056, 0.078, 0.088, 0.092, 0.096]),
                                   ([(0.052, 0.078, 1.258), (0.060, 0.128, 1.200), (0.058, 0.174, 1.090), (0.052, 0.204, 0.960), (0.050, 0.230, 0.830), (0.048, 0.254, 0.715)], [0.028, 0.050, 0.070, 0.078, 0.082, 0.084]))):
        P = ip.smooth(ends, 26)
        name = bc.spring(f"clothScarf{i}", ip.smooth(ends, 6), "chest")
        q = np.linspace(0, 1, len(P))
        side = np.stack([0.80 + 0.12 * np.sin(q * 7 + i), -0.52 + 0.25 * np.sin(q * 6 + 1 + i), 0.10 * np.cos(q * 5)], axis=1)
        out = np.array([0.45, 0.85, 0.2])
        o = ap.tape(f"scarf_end{i}", P, side, w, M["scarf"], rim=M["white"], thick=0.003, across=6, end=0.030, uv=((0.02, 0.004), (0.98, 0.996)), crown=0.010, up=out)
        o["texel"] = 1.4
        parts.append((o, name))
    # brooch: a gust in gold round a gem, where the scarf is pinned to the guard's strap
    c = ap.sdf.cast(lambda P: np.minimum(ridged(P), shirt(P)), [(0.0, -0.3, 1.262)], (0, 1, 0))[0][0]
    parts.append((ellipsoid("brooch_gem", Vector(c + (0, -0.006, 0)), (0.0100, 0.0065, 0.0125), M["wind"], 18, 12), "chest"))
    parts.append((torus("brooch_ring", Vector(c + (0, -0.003, 0)), 0.0135, 0.0030, M["gold"], rot=(math.pi / 2, 0, 0), scale=(1, 1.15, 1), seg=22, mseg=6), "chest"))
    for sx in (-1, 1):
        for i, (ln, up_) in enumerate(((0.042, 0.018), (0.033, 0.004))):
            a = c + np.array([0.012 * sx, -0.003, 0.002 - 0.005 * i])
            P = ip.smooth([a, a + np.array([ln * 0.5 * sx, -0.003, up_ * 0.35]), a + np.array([ln * sx, 0.006, up_])], 8)
            parts.append((ip.clump(f"brooch_wing{sx}{i}", P, np.array([(0.2 * sx, -1.0, 0.1)] * len(P)), [0.005, 0.0085, 0.007, 0.0], [0.002, 0.003, 0.002, 0.0], M["gold"], across=4), "chest"))
    return parts


# ---- bow, arrows, hands -------------------------------------------------------------------------------------------------------------------------
D_L = (Vector((0.374, -0.034, 0.745)) - Vector((0.342, -0.020, 0.816))).normalized()                     # the way her left forearm points
GRIP = Vector((0.342, -0.020, 0.816)) + D_L * 0.064 + Vector((-0.007, 0, -0.003))                         # where the hand holds the bow
UP = Vector((0.05, -0.90, 0.42)).normalized()                                                            # its upper limb
BACK = (-D_L - UP * UP.dot(-D_L)).normalized()                                                          # from the bow to the string, toward the archer
ACROSS = UP.cross(BACK)
BRACE, NOCK_UP, DRAW, ARROW = 0.150, 0.043, 0.350, 0.640


def bw(t, q, w=0.0):
    """A point of the bow: t along it, q toward the string, w across."""
    return GRIP + UP * t + BACK * q + ACROSS * w


NOCK = bw(NOCK_UP, BRACE)


def arrow(prefix, tail, way, M, ln=ARROW, vane=None, head=True):
    """An arrow from its nock along `way`."""
    tail, way = Vector(tail), Vector(way).normalized()
    side = way.orthogonal().normalized()
    out = [cyl_between(f"{prefix}_shaft", tail, tail + way * ln, 0.0030, 0.0030, M["white"], 7)]
    for k in range(3):
        r = Matrix.Rotation(2 * math.pi * k / 3 + 0.4, 3, way) @ side
        P = [tail + way * u + r * 0.003 for u in np.linspace(0.012, 0.085, 5)]
        grid = [[tuple(p), tuple(p + r * h - way * 0.010 * (h > 0.001))] for p, h in zip(P, (0.012, 0.0150, 0.0135, 0.0090, 0.0006))]
        o = ip.grid_mesh(f"{prefix}_vane{k}", grid, vane or M["sky"])
        if bc.DETAIL == 1:
            bc.solidify(o, 0.0014)
            bc.apply_modifiers(o)
        out.append(o)
    if head:
        P = ip.smooth([tail + way * (ln - 0.012), tail + way * (ln + 0.012), tail + way * (ln + 0.050)], 6)
        out.append(ip.clump(f"{prefix}_head", P, np.array([tuple(side)] * 7), [0.006, 0.0175, 0.0], [0.004, 0.0050, 0.0], M["gold"], across=4))
    return out


def bow(M):
    parts = []
    add = lambda o, bone="hand.L": parts.append((o, bone))                           # noqa: E731
    curve = [(0.075, -0.016), (0.130, -0.022), (0.200, -0.010), (0.300, 0.030), (0.400, 0.085), (0.480, 0.128), (0.530, BRACE - 0.002), (0.566, 0.140), (0.590, 0.112)]
    out = np.array(tuple(ACROSS))
    for sg, nm in ((1, "up"), (-1, "low")):
        P = ip.smooth([bw(sg * t, q) for t, q in curve], 26)
        t = np.gradient(P, axis=0)
        n = np.cross(t, out)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        n *= np.sign(n @ np.array(tuple(-BACK)))[:, None]
        add(ip.clump(f"limb_{nm}", P, n, [0.021, 0.027, 0.027, 0.024, 0.020, 0.015, 0.011, 0.007], [0.0085, 0.0085, 0.0075, 0.0060, 0.0050, 0.0045, 0.0040, 0.0030], M["boot"], across=6))
        add(ip.clump(f"limb_line_{nm}", P[2:19] + n[2:19] * 0.0080, n[2:19], [0.0, 0.0075, 0.0085, 0.0065, 0.0], 0.0016, M["gold"], across=2))
        add(ip.clump(f"limb_blue_{nm}", P[1:22] - n[1:22] * 0.0024, -n[1:22], [0.004, 0.019, 0.018, 0.013, 0.004], 0.0022, M["sky"], across=2))
        for u in (0.070, 0.532):                         # gold bindings
            i = int(np.argmin(np.abs(np.array([(Vector(p) - GRIP).dot(UP) * sg for p in P]) - u)))
            r = 0.0145 if u < 0.2 else 0.0085
            add(ellipsoid(f"binding_{nm}{u}", Vector(P[i]), (r * 1.05, r * 0.75, r * 0.95), M["gold"], 14, 8, rot=UP.to_track_quat("Z", "Y").to_euler()))
        for i, (ln, lift, w) in enumerate(((0.205, 0.30, 0.026), (0.165, 0.52, 0.025), (0.125, 0.76, 0.022), (0.085, 1.02, 0.018))):       # a wing on the front of each limb
            d = (UP * sg * math.cos(lift) - BACK * math.sin(lift)).normalized()
            a = bw(sg * (0.074 - 0.013 * i), -0.018)
            P2 = ip.smooth([a, a + d * ln * 0.45 - BACK * 0.012, a + d * ln - BACK * 0.004], 12)
            add(ip.clump(f"wing_{nm}{i}", P2, np.array([tuple(ACROSS)] * 13), [0.5 * w, w, w, 0.75 * w, 0.0], [0.003, 0.0045, 0.0045, 0.003, 0.0], M["white"] if i % 2 else M["sky"], across=4))
    riser = blend(0.010, tube([(*bw(-0.082, -0.017), 0.0115), (*bw(-0.045, -0.004), 0.0130), (*bw(0.0, 0.002), 0.0125), (*bw(0.040, -0.003), 0.0130), (*bw(0.082, -0.017), 0.0115)]), egg(bw(0.052, -0.016), (0.013, 0.014, 0.016)), egg(bw(-0.052, -0.016), (0.012, 0.013, 0.014)))
    add(ap.sdf.mesh("riser", riser, np.array(GRIP) - 0.13, np.array(GRIP) + 0.13, 0.0042, M["leather"], tris=700))
    for sg in (1, -1):
        add(ellipsoid(f"bow_gem{sg}", bw(sg * 0.052, -0.030), (0.009, 0.009, 0.009) if sg < 0 else (0.0115, 0.0115, 0.0115), M["wind"], 14, 9))
        add(torus(f"bow_gem_ring{sg}", bw(sg * 0.052, -0.026), 0.0125 if sg > 0 else 0.0100, 0.0028, M["gold"], rot=(-BACK).to_track_quat("Z", "Y").to_euler(), seg=20, mseg=6))
    for sg in (1, -1):                                       # the string: its middle goes with the arrow's nock
        n = 5
        for i in range(n):
            a, b = (NOCK.lerp(bw(sg * 0.532, BRACE + 0.003), (i + e) / n) for e in (0, 1))
            o = cyl_between(f"string{sg}{i}", a, b, 0.0014, 0.0014, M["string"], 5, cap=False)
            Q = ap.sdf.points(o)
            total = (bw(sg * 0.532, BRACE + 0.003) - NOCK).length
            w = 1 - np.clip(np.linalg.norm(Q - np.array(NOCK), axis=1) / total, 0, 1)
            ap.sdf.skin(o, {"hand.L": 1 - w, "nock": w})
            add(o, "skinned")
    for o in arrow("arrow", NOCK, -BACK, M):
        add(o, "nock")
    bc.EXTRA_BONES["nock"] = (NOCK, NOCK + BACK * 0.05, "hand.L")
    return parts


QUIVER = ((0.040, 0.124, 0.985), (-0.108, 0.142, 1.236))


def quiver(fig, M):
    """On her back, held by the strap: arrows over the right shoulder."""
    a, b = np.array(QUIVER[0]), np.array(QUIVER[1])
    d = (b - a) / np.linalg.norm(b - a)
    body = ap.cone(a, b, 0.0290, 0.0370)
    cut = lambda P: np.maximum(np.maximum(body(P), (P - b) @ d), 0.0245 - np.hypot(np.linalg.norm(np.cross(P - b, d), axis=1), np.minimum((P - b) @ d + 0.03, 0) * 3))        # noqa: E731
    parts = [(ap.sdf.mesh("quiver", cut, np.minimum(a, b) - 0.05, np.maximum(a, b) + 0.05, 0.0050, M["leather"], tris=1100, rounds=2), "chest")]
    for i, (t, w, m) in enumerate(((0.955, 0.016, "gold"), (0.84, 0.005, "gold"), (0.50, 0.020, "sky"), (0.465, 0.004, "gold"), (0.535, 0.004, "gold"), (0.06, 0.018, "gold"))):
        ring = ap.round_limb(body, a, b, t, n=24)
        parts.append((ip.band(f"quiver_ring{i}", body, ring, w, M[m], lift=0.0012 if m != "gold" or w > 0.01 else 0.0036, thick=0.003, across=2, closed=True), "chest"))
    parts.append((ellipsoid("quiver_end", Vector(a - d * 0.026), (0.013, 0.013, 0.013), M["gold"], 14, 9), "chest"))
    side = np.cross(d, (0, 1.0, 0))
    side /= np.linalg.norm(side)
    up = np.cross(side, d)
    for i, (x, y, ln) in enumerate(((0.0, 0.012, 0.150), (0.016, 0.002, 0.128), (-0.015, 0.004, 0.138), (0.008, -0.014, 0.112), (-0.009, -0.013, 0.120))):
        tail = b + side * x + up * y + d * ln
        way = -(d + side * 0.12 * (x / 0.016) + up * 0.02)
        for o in arrow(f"q{i}", tail, way, M, ln=ln + 0.02, vane=M["sky"] if i % 2 else M["white"], head=False):
            parts.append((o, "chest"))
    return parts


def hands(J, M):
    out = []
    o = ip.fist("hand.L", J["wrist.L"], GRIP, UP, 1, M["leather"], r=0.0125, size=0.90, step_mm=3.0, tris=1200)
    o.data.materials.append(M["skin"])                       # an archer's glove: the finger ends are bare
    c, a = GRIP, UP
    u = Vector(J["wrist.L"]) - c
    u = (u - a * u.dot(a)).normalized()
    v = a.cross(u) * -1
    for f in o.data.polygons:
        q = Vector(f.center) - c
        g = math.degrees(math.atan2(q.dot(v), q.dot(u))) % 360
        if 112 < g < 262:
            f.material_index = 1
    out.append((o, "hand.L"))
    w, e = Vector(J["wrist.R"]), Vector(J["hand_end.R"])
    out.append((ap.open_hand("hand.R", w, e - w, (0.18, -1.0, 0.0), (1.0, 0.25, 0.0), M["skin"], k=0.93), "hand.R"))
    return out


def gear(J, fig, M):
    return bow(M) + quiver(fig, M) + hands(J, M)


def costume(J, fig, M):
    parts, shirt = top(J, fig, M)
    return parts + skirts(J, fig, M) + legs(J, fig, M) + sleeves(J, fig, M) + scarf(J, fig, shirt, M) + gear(J, fig, M)


# ---- clips ----------------------------------------------------------------------------------------------------------------------------------------
REST_BOW = ap.frame_of(UP, BACK)
WRIST_L = Vector((0.342, -0.020, 0.816))


def hold(arm, f, grip, up, back, pole=(0.55, 1.0, -0.25), frame=None):
    """The bow hand at `grip`, the bow's upper limb along `up`, the string toward `back`. frame: a bone these are given in
    (as they stand in the rest pose), so that the bow goes along with it."""
    R = ap.frame_of(up, back) @ REST_BOW.inverted()
    grip = Vector(grip)
    if frame:
        import bpy
        bpy.context.scene.frame_set(f)
        T = arm.pose.bones[frame].matrix.to_3x3() @ arm.data.bones[frame].matrix_local.to_3x3().inverted()
        R, pole = T @ R, T @ Vector(pole)
        grip = ap.on(arm, frame, f, grip)
    wrist = grip + R @ (WRIST_L - GRIP)
    ap.reach(arm, "L", f, wrist, WRIST_L, pole)
    ap.turn(arm, "hand.L", f, R)


CARRY = dict(grip=(0.284, -0.120, 0.802), up=(0.07, -0.46, 0.88), back=(-0.05, 0.85, 0.45))                 # at her side, the upper limb forward


def quiet(fn):
    """A clip without an arrow on the string (it hides in the nock, scaled to nothing)."""
    @functools.wraps(fn)
    def g(arm):
        fn(arm)
        n = arm.pose.bones["nock"]
        n.location, n.scale = (0, 0, 0), (0.001,) * 3
        for path in ("location", "scale"):
            n.keyframe_insert(path, frame=1)
        n.scale = (1, 1, 1)
    return g


def idle_keys(arm):
    """Weight on her right leg, the bow at her side."""
    P = arm.pose.bones
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        key_loc(P["hips"], f, (0.012, -0.012 - 0.006 * k, 0))
        key_rot(P["hips"], f, z=2.0, y=6)
        key_rot(P["spine"], f, x=1.0, z=-2.5)
        key_rot(P["chest"], f, x=-3.0 - 2.2 * k, z=-1.5, y=-3)
        key_rot(P["head"], f, x=2.5 + 1.8 * k, z=3.0 + 1.0 * k, y=-4)
        key_rot(P["thigh.L"], f, x=-9, z=-3)
        key_rot(P["shin.L"], f, x=13)
        key_rot(P["foot.L"], f, x=-4)
        key_rot(P["thigh.R"], f, x=1.5, z=-1.0)
        key_rot(P["shin.R"], f, x=2)
        key_rot(P["upper_arm.R"], f, x=4 + 1.5 * k, z=-10)
        key_rot(P["forearm.R"], f, x=-20 - 3 * k, y=-6)
        key_rot(P["hand.R"], f, x=-6)
        g = Vector(CARRY["grip"]) + Vector((0, 0, 0.006 * k))
        hold(arm, f, g, CARRY["up"], CARRY["back"], frame="chest")


def walk_keys(arm):
    bc.walk_keys(arm)
    ip.still(arm, "L")
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        hold(arm, f, (0.288, -0.095 + 0.075 * -s, 0.800 + 0.012 * abs(s)), (0.07, -0.50 - 0.10 * s, 0.84), CARRY["back"], frame="chest")


def run_keys(arm):
    """The bow low and level beside her, the free arm driving."""
    bc.run_keys(arm)
    ip.still(arm, "L")
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        hold(arm, f, (0.292, -0.075 - 0.050 * s, 0.862 + 0.012 * c), (0.10, -0.93, 0.36 - 0.05 * s), (0.0, 0.36, 0.93), pole=(0.7, 1.0, 0.0), frame="chest")


def jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "L")
    for f, g, up, back in ((1, CARRY["grip"], CARRY["up"], CARRY["back"]), (9, (0.285, 0.02, 0.83), (0.12, -0.75, 0.62), (0, 0.6, 0.75)), (13, (0.40, -0.22, 1.10), (0.20, -0.50, 0.84), (0, 0.84, 0.50)),
                           (19, (0.46, -0.20, 1.22), (0.26, -0.40, 0.88), (0, 0.88, 0.40)), (26, (0.42, -0.14, 1.08), (0.24, -0.55, 0.80), (0, 0.80, 0.55)), (30, (0.33, -0.05, 0.90), (0.14, -0.70, 0.70), (0, 0.7, 0.7)),
                           (40, CARRY["grip"], CARRY["up"], CARRY["back"])):
        hold(arm, f, g, up, back, frame="chest")


def wave_keys(arm):
    bc.wave_keys(arm, side="R")
    ip.still(arm, "L")
    for f in (1, 8, 14, 20, 26, 32, 40):
        hold(arm, f, CARRY["grip"], CARRY["up"], CARRY["back"], frame="chest")


def hit_keys(arm):
    bc.hit_keys(arm)
    ip.still(arm, "L")
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        g = Vector(CARRY["grip"]).lerp(Vector((0.36, -0.20, 0.98)), k)
        hold(arm, f, g, (0.16 + 0.15 * k, -0.46 - 0.2 * k, 0.87 - 0.2 * k), CARRY["back"], frame="chest")


def _loose(arm, seq):
    """frame, turn (side on to the target), lean, stance, bow hand, string drawn, arrow there, right hand (1: at the nock), and: the bow laid over (0..1),
    how low she is (< 0: in the air)"""
    P, L, J = arm.pose.bones, bc._leg_len(arm), rig()
    n = P["nock"]
    grip_r = Vector((0.374, -0.034, 0.745)) * Vector((-1, 1, 1))                     # the fingers of her right hand
    for f, k, lean, st, grip, pull, shown, right, *more in seq:
        cant, low = more or (0.0, 0.0)
        key_loc(P["hips"], f, (0.012 * (1 - st), -0.012 - 0.030 * L * st, 0))
        key_rot(P["hips"], f, y=6 - 34 * k, z=2.0 * (1 - k))
        key_rot(P["spine"], f, y=-14 * k, x=1.0 + 3 * lean, z=-2.5 * (1 - k))
        key_rot(P["chest"], f, y=-3 - 21 * k, x=-3.0 * (1 - k) + 2 * lean, z=-1.5 * (1 - k))
        key_rot(P["neck"], f, y=20 * k)
        key_rot(P["head"], f, y=-4 + 44 * k, x=2.5, z=3.0 * (1 - k) + 5.0 * k)
        for s, sx in (("L", 1), ("R", -1)):                 # feet apart along the line to the target
            key_rot(P[f"thigh.{s}"], f, x=(-9 if s == "L" else 1.5) * (1 - st) - (20 if s == "L" else -6) * st, z=(-3 if s == "L" else -1.0) * (1 - st) - 9 * sx * st, y=0)
            key_rot(P[f"shin.{s}"], f, x=(13 if s == "L" else 2) * (1 - st) + (16 if s == "L" else 14) * st)
            key_rot(P[f"foot.{s}"], f, x=(-4 if s == "L" else 0) * (1 - st) + (4 if s == "L" else -16) * st)
        if more:                                             # low down, or off the ground with one leg behind her
            up = max(0.0, -low)
            mp.stand(arm, J, f, drop=low + 0.012, feet={"L": (-0.13 * st - 0.30 * up, up * 1.60, 30 * up), "R": (0.14 * st + 0.80 * up, up * 1.30, 10 * st + 120 * up)}, apart=8 * st)
        n.location, n.scale = (0, pull, 0), ((1, 1, 1) if shown else (0.001,) * 3)
        for path in ("location", "scale"):
            n.keyframe_insert(path, frame=f)
        if grip is None:
            hold(arm, f, CARRY["grip"], CARRY["up"], CARRY["back"], frame="chest")
            key_rot(P["upper_arm.R"], f, x=4, z=-10)
            key_rot(P["forearm.R"], f, x=-20, y=-6)
            key_rot(P["hand.R"], f, x=-6)
            continue
        up = Vector((0.10 - 0.95 * cant, -0.30 * (1 - k), 1.0 - 0.75 * cant))
        hold(arm, f, Vector(grip) - Vector((0, 0, low)), up, (0.02, 1.0, 0.0), pole=(0.8, 0.1, -0.55))
        if right == 1:
            right = ap.on(arm, "nock", f, NOCK) + Vector((0, 0.004, -0.012))
        else:
            right = Vector(right) - Vector((0, 0, low))
        ap.reach(arm, "R", f, right, grip_r, (-0.75, 0.75, 0.10 + 0.25 * k))
        key_rot(P["hand.R"], f, x=0)


@bc.hit(24)  # the arrow has left the string
def shoot_keys(arm):
    """Side on to the target: nock, raise, draw to the cheek, loose."""
    _loose(arm, [(1, 0.0, 0.0, 0.0, None, 0.0, 0, None),
                 (5, 0.35, 0.3, 0.5, (0.120, -0.330, 0.980), 0.0, 0, (-0.150, 0.060, 1.330)),                # up to the quiver
                 (9, 0.75, 0.4, 0.9, (0.015, -0.440, 1.130), 0.0, 1, 1),
                 (13, 1.0, 0.2, 1.0, (-0.050, -0.520, 1.272), 0.10, 1, 1),
                 (18, 1.0, 0.0, 1.0, (-0.066, -0.560, 1.280), 0.33, 1, 1),
                 (22, 1.0, -0.1, 1.0, (-0.068, -0.565, 1.281), DRAW, 1, 1),
                 (23, 1.0, -0.1, 1.0, (-0.068, -0.566, 1.281), DRAW, 1, 1),
                 (24, 1.0, -0.2, 1.0, (-0.064, -0.572, 1.279), 0.0, 0, (-0.105, 0.110, 1.345)),
                 (27, 1.0, -0.2, 1.0, (-0.050, -0.560, 1.266), 0.0, 0, (-0.190, 0.200, 1.300)),
                 (34, 0.0, 0.0, 0.0, None, 0.0, 0, None)])


@bc.hit(14)  # the arrow has left the string
def snap_keys(arm):
    """A quick one from a crouch, the bow laid over flat."""
    _loose(arm, [(1, 0.0, 0.0, 0.0, None, 0.0, 0, None),
                 (4, 0.35, 0.5, 0.7, (0.110, -0.340, 1.000), 0.0, 0, (-0.150, 0.060, 1.330), 0.3, 0.06),
                 (8, 0.80, 0.8, 1.0, (0.010, -0.470, 1.120), 0.0, 1, 1, 0.8, 0.12),
                 (12, 0.95, 0.6, 1.0, (-0.040, -0.540, 1.170), 0.30, 1, 1, 1.0, 0.15),
                 (13, 0.95, 0.6, 1.0, (-0.040, -0.542, 1.170), 0.31, 1, 1, 1.0, 0.15),
                 (14, 0.95, 0.5, 1.0, (-0.036, -0.548, 1.170), 0.0, 0, (-0.170, 0.060, 1.200), 1.0, 0.15),
                 (18, 0.90, 0.5, 1.0, (-0.020, -0.535, 1.150), 0.0, 0, (-0.260, 0.160, 1.150), 0.9, 0.13),
                 (27, 0.0, 0.0, 0.0, None, 0.0, 0, None)])


@bc.hit(22)  # the arrow has left the string
def leap_keys(arm):
    """Finisher: she springs up side on, draws at the top of the leap, looses, and comes down on one knee."""
    _loose(arm, [(1, 0.0, 0.0, 0.0, None, 0.0, 0, None),
                 (5, 0.45, 0.6, 0.8, (0.090, -0.340, 0.990), 0.0, 0, (-0.150, 0.060, 1.330), 0.0, 0.10),
                 (10, 0.85, 0.5, 1.0, (0.000, -0.450, 1.130), 0.05, 1, 1, 0.0, 0.14),
                 (13, 1.0, 0.0, 1.0, (-0.050, -0.520, 1.280), 0.16, 1, 1, 0.0, -0.14),
                 (17, 1.0, -0.2, 1.0, (-0.066, -0.560, 1.290), 0.33, 1, 1, 0.0, -0.32),
                 (21, 1.0, -0.2, 1.0, (-0.068, -0.565, 1.281), DRAW, 1, 1, 0.0, -0.33),
                 (22, 1.0, -0.3, 1.0, (-0.064, -0.572, 1.279), 0.0, 0, (-0.105, 0.110, 1.345), 0.0, -0.31),
                 (25, 1.0, 0.0, 1.0, (-0.050, -0.560, 1.266), 0.0, 0, (-0.190, 0.200, 1.300), 0.0, -0.14),
                 (28, 0.9, 0.7, 1.0, (-0.030, -0.540, 1.230), 0.0, 0, (-0.260, 0.200, 1.240), 0.1, 0.17),
                 (32, 0.7, 0.5, 0.8, (0.020, -0.480, 1.150), 0.0, 0, (-0.270, 0.080, 1.120), 0.1, 0.10),
                 (40, 0.0, 0.0, 0.0, None, 0.0, 0, None)])


def recipe_sora():
    M, J = mats(), rig()
    R = {"hips": (0.118, 0.092), "spine": (0.086, 0.068), "chest": (0.110, 0.082), "neck": 0.032, "shoulder": 0.036, "elbow": 0.028, "wrist": 0.022, "hip": 0.072, "knee": 0.047, "ankle": 0.036, "toe": 0.030}
    bc.COLLIDER.update(scale=1.12, shin=0.052)
    # the skirt and the quiver as the scarf's ends feel them
    bc.COLLIDER["extra"] += [("softSkirt_onlyclothScarf", "hips", (0, 0.0, 0.90), (0, 0.05, 0.70), 0.165), ("softBack_onlyclothScarf_onlycapeRibbon", "chest", (0, 0.02, 1.16), (0, 0.02, 0.98), 0.095), ("softQuiver_onlyclothScarf", "chest", *QUIVER, 0.046)]
    fig = figure(J)
    clothes = costume(J, fig, M)
    head, p = head_parts(M, ap.grow(fig.torso, 0.0))
    parts = clothes[:1] + p + hair(head, M) + clothes[1:]
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys}
    clips = {k: quiet(f) for k, f in clips.items()}
    clips.update(Shoot=shoot_keys, Combo2=snap_keys, Combo3=leap_keys)
    return J, R, M, parts, H, clips


STUDY = {"shead": lambda: head_parts(mats())[1], "shair": lambda: (lambda M: (lambda hd: hd[1] + hair(hd[0], M))(head_parts(M)))(mats()), "sall": lambda: recipe_sora()[3],
         "sfig": lambda: (lambda J: [(ap.sdf.mesh("fig", figure(J).field, (-0.4, -0.2, 0.0), (0.4, 0.2, 1.35), 0.007, mats()["skin"]), "skinned")])(rig())}
