"""可可 Cocoa: a chocolate knight boy as a designer toy (build_chibi.py --char cocoa).

A breastplate cast like a chocolate bar, a caramel cape with his crest, a cookie for a shield, a dipped biscuit with a pretzel guard for a sword,
and a cupcake worn as a crown.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import chibi_parts as cp
import ink_parts as ip
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints
from build_pudding import heart
from sdf import V, blend, carve, cone, egg, grow, mirrored, step, tube

H = 1.04
EYES = dict(x=0.208, z=-0.078, w=0.118, up=0.150, low=0.122, tilt=0.010, gaze=-0.006, iris=0.116, lash=0.025, wing=0.018, spikes=1, texel=5.0, spark="star",
            brow=[(0.092, 0.150), (0.170, 0.186), (0.255, 0.190), (0.325, 0.166)], brow_w=[0.010, 0.026, 0.026, 0.005],
            blush="#FF9A84", lid="#E8A58C", nose="#DB8A72", white_shade="#D8C8BC", iris_dark="#5E2A0C", iris_mid="#C8751E", iris_light="#FFD483", glow="#FFEBB8", pupil="#2C1206",
            smear=((0.262, -0.262, 0.030, 0.015), (0.300, -0.232, 0.012, 0.009)))
HEAD_C, HEAD_H = (0, 0.0, 0.750), 0.410


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.0, **k})      # noqa: E731
    return dict(
        skin=m("skin", "#FFC7AA", 0.55, emit_strength=0.13), eye=m("eye", "#FFFFFF", 0.25, emit_strength=0.06), lash=m("lash", "#3B1D12", 0.5), lash_soft=m("lash_soft", "#934A34", 0.5), crease=m("crease", "#DE9A7E", 0.6),
        brow=m("brow", "#5C3220", 0.5), mouth=m("mouth", "#8C2B2F", 0.4), hair=m("hair", "#7E4A2E", 0.40), hair_in=m("hair_in", "#4E2A1A", 0.5),
        choco=m("choco", "#6A3B22", 0.24), dark=m("dark", "#452415", 0.24), milk=m("milk", "#9A6240", 0.34), cream=m("cream", "#FFF1DC", 0.42), white=m("white", "#FFFBF2", 0.5), caramel=m("caramel", "#E8952F", 0.36), cape=m("cape", "#E8952F", 0.42),
        lining=m("lining", "#FFE3B5", 0.55), biscuit=m("biscuit", "#E2AC62", 0.62), cookie=m("cookie", "#D9A05A", 0.68), crust=m("crust", "#B47437", 0.6), pretzel=m("pretzel", "#A85A22", 0.28), gold=m("gold", "#F2C45A", 0.28, metal=0.4),
        cherry=m("cherry", "#D3203A", 0.16), red=m("red", "#E2354A", 0.3), leaf=m("leaf", "#5DBB63", 0.45), stem=m("stem", "#6E8B3A", 0.5), sock=m("sock", "#FFF6E6", 0.6), shorts=m("shorts", "#8A5535", 0.6), paper=m("paper", "#F3B35A", 0.55), glaze=m("glaze", "#6A3B22", 0.20),
        mint=m("mint", "#8FE0C8", 0.4), pink=m("pink", "#F8A6C4", 0.4))


def rig():
    J = mirror_joints({
        "hips": (0, 0, 0.315), "spine": (0, 0, 0.383), "chest": (0, 0, 0.457),
        "neck": (0, 0, 0.523), "head": (0, 0, 0.553), "head_top": (0, 0, 0.955),
        "shoulder.L": (0.073, 0.002, 0.485), "elbow.L": (0.150, 0.026, 0.426),
        "wrist.L": (0.204, -0.050, 0.402), "hand_end.L": (0.226, -0.088, 0.390),
        "hip.L": (0.049, 0, 0.295), "knee.L": (0.056, -0.005, 0.174),
        "ankle.L": (0.061, 0.005, 0.058), "toe.L": (0.063, -0.058, 0.020),
    })
    J["elbow.R"], J["wrist.R"], J["hand_end.R"] = Vector((-0.153, 0.020, 0.424)), Vector((-0.216, -0.042, 0.400)), Vector((-0.247, -0.074, 0.392))
    return J


# ---- head -------------------------------------------------------------------------------------------------------------------------------------
def head_parts(M):
    head = cp.ChibiHead(HEAD_C, HEAD_H, (0, 0.006, 0.505), 0.036)
    ip.painted([M["skin"]], cp.face_sheet(EYES))
    ip.painted([M["eye"]], cp.eye_sheet(EYES))
    ip.painted([M["mouth"]], cp.grin_sheet())
    o = head.skin(M["skin"], 0.497, 5.2, tris=5200)
    o["texel"] = 2.0
    parts = [(cp.face_uv(head, o), "skinned")]
    parts += ap.eyes(head, M, EYES) + cp.grin(head, M, w=0.064, z=-0.292, deep=0.060, lift=0.014, lean=0.012) + [cp.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    return head, parts


SPIKE = (0.45, 0.85, 1.0, 1.05, 1.0, 0.86, 0.60, 0.30, 0.0)


def hair(head, M):
    """Short and thick, tousled: rows of blunt locks whose ends lift off the head."""
    h, hr = head.h, cp.Hair(head)
    ip.painted([M["hair"]], ap.strand_sheet("#4F2A19", "#B37650", "#C58A5C", ring="#C08A62", seed=6))
    r = lambda x: x * h                                                              # noqa: E731
    ring = hr.at(0, 0, 0.290)[2]
    parts, rng = [], np.random.default_rng(7)

    def keep(P):
        x, y, z = np.abs(P[:, 0] - head.c[0]) / h, (P[:, 1] - head.c[1]) / h, (P[:, 2] - head.c[2]) / h
        return np.where(y < 0.02, z > np.interp(x, [0, 0.25, 0.40, 0.48], [0.34, 0.30, 0.19, 0.06]), np.where(y < 0.16, z > 0.03, z > -0.28))
    parts.append((sdf.mesh("hair_cap", grow(hr.vol, -0.012), hr.at(-0.62, -0.62, -0.5), hr.at(0.62, 0.70, 0.62), 0.008, M["hair_in"], keep=keep, tris=1300), "head"))

    def add(name, P, w, th, kind, taper=SPIKE, ring_z=ring, out=None, across=6, bone="head", **k):
        out = hr.out(P) if out is None else out
        parts.append((ap.lock(name, P, out, [r(w) * t for t in taper], [r(th) * t for t in (0.45, 0.8, 1.0, 1.0, 1.0, 0.95, 0.8, 0.5, 0.0)], M["hair"], kind=kind, ring_z=ring_z, across=across, **k), bone))

    def tuft(name, az, el, long, w, k, rise=0.35, turn=0.0, lift=0.02, top=80, th=0.058, **q):
        """From the whorl down to (az, el), then on for `long`, turning out by `rise` and aside by `turn` (radians)."""
        P = [hr.on(az * 0.5 if abs(az) < 90 else az, top, 0.0)] + [hr.on(az, e, lift + 0.012) for e in np.linspace(top - 22, el, 4)]
        t = P[-1] - P[-2]
        t /= np.linalg.norm(t)
        n = sdf.normals(hr.vol, P[-1][None])[0]
        s = np.cross(t, n)
        for a, b in ((0.5, 0.45), (1.0, 1.0)):
            g, u = rise * b, turn * b
            P.append(P[4] + h * long * a * (math.cos(g) * (t * math.cos(u) + s * math.sin(u)) + n * math.sin(g)))
        add(name, ip.smooth(P, 14), w, th, k, **q)
    for k in range(9):                                       # the nape
        az = 100 + 160 * k / 8
        tuft(f"nape{k}", az, -33 - 5 * math.cos(math.radians(az - 180)), 0.130 + 0.03 * (k % 2), 0.200, k, rise=0.25, turn=rng.uniform(-0.25, 0.25), lift=-0.018, top=20, th=0.050, ring_z=None)
    for k in range(9):
        az = 92 + 176 * k / 8 + rng.uniform(-3, 3)
        tuft(f"low{k}", az, -12 + rng.uniform(-4, 4), 0.190 + 0.05 * (k % 2), 0.225, k + 1, rise=0.55 + 0.25 * (k % 2), turn=rng.uniform(0.15, 0.40) * (1 if k % 2 else -1), lift=-0.004, th=0.066)
    for k in range(8):
        az = 88 + 184 * k / 7 + rng.uniform(-4, 4)
        tuft(f"mid{k}", az, 20 + rng.uniform(-4, 4), 0.200 + 0.05 * (k % 2), 0.240, k + 2, rise=0.62 + 0.22 * (k % 2), turn=rng.uniform(0.15, 0.45) * (-1 if k % 2 else 1), lift=0.022, th=0.070)
    for k, az in enumerate((104, 148, 190, 232, 268)):       # the crown
        tuft(f"crown{k}", az, 50, 0.235, 0.240, k, rise=0.46, turn=0.34 * (1 if k % 2 else -1), lift=0.040, top=88, th=0.072)
    # fringe, swept to his left, with one broad lock over the brow
    F = ((-56, -14, 10, 0.200, 0.004), (54, -12, 8, 0.200, 0.004), (-41, 2, 12, 0.205, 0.018), (39, 1, 10, 0.210, 0.016), (-26, 9, 12, 0.210, 0.032), (25, 6, 11, 0.215, 0.032), (-10, 7, 14, 0.215, 0.046), (9, 9, 13, 0.195, 0.050), (-69, -22, 6, 0.190, -0.004), (67, -22, 5, 0.190, -0.004))
    for k, (az, el, sweep, w, lift) in enumerate(F):
        P = hr.path([(0.25 * az - 14, 84, 0.0), (0.60 * az - 9, 66, lift + 0.020), (0.86 * az - 5, 44, lift + 0.034), (az, 25, lift + 0.028), (az + 0.45 * sweep, 0.45 * (25 + el), lift + 0.014), (az + sweep, el, lift + 0.004)], 16)
        add(f"fringe{k}", P, w, 0.060, k)
    for sx, s in ((-1, "R"), (1, "L")):                      # before the ears
        P = hr.path([(56 * sx, 70, 0.0), (74 * sx, 40, 0.024), (80 * sx, 12, 0.016), (80 * sx, -8, 0.008), (76 * sx, -24, 0.002), (71 * sx, -36, 0.012)], 14)
        add(f"side{s}", P, 0.165, 0.055, 1 + (sx > 0), taper=(0.4, 0.85, 1.0, 1.0, 0.92, 0.74, 0.48, 0.22, 0.0))
    P = ip.smooth([hr.at(*p) for p in ((-0.10, 0.04, 0.500), (-0.13, 0.02, 0.640), (-0.215, -0.01, 0.725), (-0.300, -0.03, 0.715))], 12)
    add("ahoge", P, 0.100, 0.050, 2, out=np.array([(0.2, -1.0, 0.35)] * len(P)), taper=(0.8, 1.0, 1.05, 0.95, 0.80, 0.6, 0.4, 0.2, 0.0), ring_z=None, across=4)
    return parts + crown(hr, M)


def crown(hr, M):
    """A cupcake sitting askew on his head: fluted paper, a swirl of cream, a cherry, a wafer stuck in it."""
    ax = Vector((0.40, -0.16, 0.90)).normalized()
    b, K = Vector(hr.on(52, 66, 0.050)), 1.28
    parts = []

    def add(o):
        """All of it is measured for a cake of 9 cm and set up K times as large."""
        o.data.transform(Matrix.Translation(b) @ Matrix.Scale(K, 4) @ Matrix.Translation(-b))
        parts.append((o, "head"))
    n = 22
    flute = lambda a, i: 0.0034 * (1 - abs(((a * n / math.pi) % 2) - 1) * 2) * (1.0 if 0 < i < 5 else 0.4)      # noqa: E731
    add(cp.turned("cup", [(-0.006, 0.0435), (0.000, 0.0450), (0.016, 0.0495), (0.032, 0.0545), (0.0400, 0.0570), (0.0400, 0.0535), (0.030, 0.0500)], b, M["paper"], tuple(ax), n=2 * n, wave=flute, sharp=25))
    add(cp.turned("cup_line", [(0.0100, 0.0498), (0.0108, 0.0512), (0.0150, 0.0526), (0.0158, 0.0515)], b, M["red"], tuple(ax), n=2 * n, wave=lambda a, i: flute(a, 2), sharp=25))
    add(cp.swirl("whip", b + ax * 0.0300, 0.0585, 0.078, M["cream"], turns=2.5, ribs=6, thick=0.0215, twist=6.0, axis=tuple(ax), n=80, ring=14))
    c = b + ax * 0.112
    add(sdf.mesh("cherry", cp.placed(carve(egg((0, 0, 0), (1, 1, 0.94)), egg((0, 0, 1.10), (0.30, 0.30, 0.30)), 0.4), c, ax.to_track_quat("Z", "Y").to_matrix(), 0.0180),
                 np.array(c) - 0.022, np.array(c) + 0.022, 0.0026, M["cherry"], tris=420))
    side = np.array([0.6, -0.5, 0.0])
    P = ip.smooth([np.array(c + ax * 0.012), np.array(c + ax * 0.030) + side * 0.004, np.array(c + ax * 0.048) + side * 0.016], 7)
    add(ip.clump("cherry_stem", P, np.array([(0, -1.0, 0.1)] * len(P)), [0.0036, 0.0030, 0.0034, 0.0050], [0.0030] * 4, M["stem"], across=4))
    # sugar strands on the cream, a rolled wafer in it
    w = b + ax * 0.055 + Vector((0.026, 0.020, 0))
    d = (ax + Vector((0.45, 0.35, 0))).normalized()
    add(cp.turned("wafer", [(-0.012, 0.0072), (0.054, 0.0072), (0.0545, 0.0060), (0.050, 0.0045), (0.030, 0.0040)], w, M["biscuit"], tuple(d), n=16, sharp=30))
    for k in range(4):                                       # its dark spiral
        t = np.linspace(0, 1, 13)
        g = 2 * math.pi * (0.9 * t + k / 4)
        R = np.array(d.to_track_quat("Z", "Y").to_matrix())
        L = np.stack([0.0076 * np.cos(g), 0.0076 * np.sin(g), -0.004 + 0.056 * t], axis=1)
        o = ap.tape(f"wafer_line{k}", L @ R.T + np.array(w), np.stack([-np.sin(g), np.cos(g), 0 * g], axis=1) @ R.T, 0.0034, M["choco"], thick=0.0010, across=2)
        add(o)
    return parts


# ---- body -------------------------------------------------------------------------------------------------------------------------------------
def figure(J):
    torso = blend(0.026, egg((0, 0.002, 0.455), (0.066, 0.053, 0.060)), egg((0, 0.0, 0.392), (0.062, 0.052, 0.058)), egg((0, 0.004, 0.322), (0.078, 0.066, 0.052)),
                  mirrored(tube([(0.014, 0.005, 0.505, 0.019), (0.048, 0.003, 0.490, 0.026)])))

    def arm(s, sx):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        d = (wr - el) / np.linalg.norm(wr - el)
        return tube([(*sh, 0.0300), (*(sh + 0.5 * (el - sh)), 0.0285), (*el, 0.0265), (*(el + 0.55 * (wr - el)), 0.0245), (*(wr + d * 0.004), 0.0180)])

    def leg(s, sx):
        x = lambda v: v * sx                                                          # noqa: E731
        return tube([(x(0.046), 0.004, 0.295, 0.0460), (x(0.052), 0.0, 0.228, 0.0430), (x(0.056), -0.003, 0.170, 0.0385), (x(0.059), 0.002, 0.112, 0.0350), (x(0.061), 0.005, 0.058, 0.0310)])
    return cp.ChibiFigure(J, torso, arm, leg)


# ---- pictures ---------------------------------------------------------------------------------------------------------------------------------
def cape_sheet(n=1024, m=1024):
    """The cape's outside: his crest - a crown over a heart between two sprigs - and a border that follows the hem. u across, v up."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    p.lay(0.50 * (1 - step(W, 0.0, 0.75)), "#C96F16")
    wave = 0.020 * np.abs(np.cos(U * math.pi * 9))
    for z, w, c in ((0.080, 0.013, "#FFF1DC"), (0.118, 0.0045, "#FFF1DC")):
        p.lay(np.clip((w - np.abs(W - z - wave)) * m / 2, 0, 1), c)
    for x in (0.055, 0.945):
        p.lay(np.clip((0.0065 - np.abs(U - x)) * n / 2, 0, 1) * (W > 0.10), "#FFF1DC")

    def crest(d, X, Y):
        cx, cz = 0.5, 0.440
        d.polygon([(X(cx + a), Y(cz + b)) for a, b in ((-0.105, 0.085), (-0.125, 0.205), (-0.066, 0.150), (0.0, 0.232), (0.066, 0.150), (0.125, 0.205), (0.105, 0.085))], fill=255)
        for a, b in ((-0.125, 0.212), (0.0, 0.240), (0.125, 0.212)):
            d.ellipse([X(cx + a - 0.016), Y(cz + b + 0.016), X(cx + a + 0.016), Y(cz + b - 0.016)], fill=255)
        d.rectangle([X(cx - 0.105), Y(cz + 0.070), X(cx + 0.105), Y(cz + 0.050)], fill=255)
        heart(d, X, Y, cx, cz - 0.045, 0.165, 0.150)
        for s in (-1, 1):
            for k in range(6):                               # cocoa leaves along a stalk
                g = math.radians(250 - 24 * k)
                q = (cx + s * -0.205 * math.cos(g) * 1.0, cz + 0.045 + 0.205 * math.sin(g))
                t = g - math.pi / 2 + 0.55
                e = (-s * math.cos(t) * 0.036, math.sin(t) * 0.036)
                f = (-e[1] * 0.36, e[0] * 0.36)
                d.polygon([(X(q[0] + a), Y(q[1] + b)) for a, b in ((-e[0], -e[1]), (f[0], f[1]), (e[0], e[1]), (-f[0], -f[1]))], fill=255)
    p.draw(crest, "#FFF1DC")
    p.a[-1, 0] = 0
    return p


def waffle_sheet(n=768, m=768, cells=9):
    """The lining, stamped like a wafer."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    a, b = ((U + W) * cells) % 1, ((U - W) * cells) % 1
    g = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b))
    p.lay(0.75 * np.clip((0.085 - g) * 30, 0, 1), "#E3A85C")
    p.a[-1, 0] = 0
    return p


def cookie_sheet(n=768):
    """Baked: pale in the middle, browner at the rim, mottled, a heart piped on it."""
    p, rng = ap.Picture(n, n), np.random.default_rng(3)
    U, W = p.grid()
    r = np.hypot(U - 0.5, W - 0.5) * 2
    p.lay(0.75 * step(r, 0.62, 1.0), "#A9662C")
    p.lay(0.40 * (1 - step(r, 0.0, 0.7)), "#F0C583")
    for _ in range(150):
        x, y, s = rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0.006, 0.026)
        p.lay(0.28 * np.exp(-((U - x) ** 2 + (W - y) ** 2) / s ** 2), "#A9662C" if rng.random() < 0.6 else "#F6D29A")
    p.a[-1, 0] = 0
    return p


def sock_sheet(n=512, m=1024):
    p = ap.Picture(n, m)
    U, W = p.grid()
    for z, w in ((0.80, 0.045), (0.68, 0.022)):
        p.lay(np.clip((w - np.abs(W - z)) * m / 2, 0, 1), "#E8952F")
    p.a[-1, 0] = 0
    return p


# ---- clothes -----------------------------------------------------------------------------------------------------------------------------------
BOX = lambda x, y, z0, z1: ((-x, -y, z0), (x, y, z1))                                 # noqa: E731
WAIST = 0.392


def armour(J, fig, M):
    """A cream shirt, over it the chocolate bar he wears for a breastplate."""
    parts = []

    def on(obj, hand=False):
        fig.skin(obj, hand)
        return (obj, "skinned")
    shirt = grow(fig.torso, 0.0040)
    parts.append((fig.shell("shirt", shirt, BOX(0.13, 0.10, 0.36, 0.55), M["cream"], keep=lambda P: (P[:, 2] > 0.372) & (np.hypot(P[:, 0], P[:, 1] - 0.005) > 0.030), step_mm=5.0, tris=1000), "skinned"))
    CX, CZ, Z0 = 0.0265, 0.0250, 0.4850

    def plate(P):
        """Squares standing out of it in front, plain behind."""
        x, z = P[:, 0] / CX, (Z0 - P[:, 2]) / CZ
        cell = lambda q: step(0.5 - np.abs(q - np.floor(q) - 0.5), 0.035, 0.170)     # noqa: E731
        on_ = step(-P[:, 1], 0.004, 0.020) * (np.abs(x) < 2.0) * (z > 0) * (z < 3.0)
        return fig.torso(P) - 0.0100 - 0.0042 * cell(x) * cell(z) * on_
    smooth = grow(fig.torso, 0.0100)
    arm_ = blend(0.02, *fig.arms.values())
    neck = lambda P: np.hypot(P[:, 0], (P[:, 1] + 0.004) * 0.92) > 0.0480            # noqa: E731
    parts.append((fig.shell("plate", plate, BOX(0.11, 0.09, 0.395, 0.535), M["choco"], keep=lambda P: (P[:, 2] > 0.4045 + 0.016 * np.minimum(1, (P[:, 0] / 0.075) ** 2)) & neck(P) & (np.abs(P[:, 0]) < 0.0740 - 0.20 * np.clip(P[:, 2] - 0.455, 0, 0.04)), step_mm=2.5, tris=4200, wall=0.0045), "skinned"))
    low = np.array([sdf.cast(smooth, [np.array([0.4 * math.sin(a), -0.4 * math.cos(a), 0.4045 + 0.016 * min(1, (0.075 * math.sin(a) / 0.075) ** 2)])], (-math.sin(a), math.cos(a), 0), reach=0.5)[0][0] for a in np.linspace(-math.pi, math.pi, 61)])
    parts.append(on(ip.band("plate_hem", smooth, low, 0.0105, M["caramel"], lift=0.0012, thick=0.0040, across=3, closed=True)))
    top = np.array([sdf.cast(smooth, [np.array([0.0480 * math.sin(a), -0.004 - 0.0480 / 0.92 * math.cos(a), 0.62])], (0, 0, -1), reach=0.3)[0][0] for a in np.linspace(-math.pi, math.pi, 49)])
    parts.append(on(ip.band("plate_neck", smooth, top, 0.0095, M["caramel"], lift=0.0012, thick=0.0040, across=3, closed=True)))
    # a standing collar and a scarf of cream
    o = cp.turned("collar", [(0.0, 0.0385), (0.002, 0.0415), (0.012, 0.0405), (0.018, 0.0425), (0.0195, 0.0410), (0.0170, 0.0370)], (0, 0.005, 0.512), M["white"], n=40, wave=lambda a, i: 0.0012 * math.cos(16 * a) if i > 1 else 0.0, sharp=180)
    parts.append(on(o))
    q = sdf.cast(plate, [(0.0, -0.3, 0.4965)], (0, 1, 0))[0][0]
    parts += cp.bow("tie", q + (0, -0.006, 0.004), 0.037, (0, -1, 0.35), M["red"], M["gold"], tris=700, bone="chest", fat=0.95)
    # pauldrons: chocolate domes with cream running over them
    for s, sx in (("L", 1), ("R", -1)):
        sh, el = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow"))
        d = (el - sh) / np.linalg.norm(el - sh)
        ax = d * 0.42 + np.array([0.42 * sx, -0.05, 0.90])
        ax /= np.linalg.norm(ax)
        c = sh + d * 0.020 + np.array([0.004 * sx, 0, 0.000])
        x = np.cross(ax, (0, 1, 0))
        x /= np.linalg.norm(x)
        y = np.cross(ax, x)
        dome = lambda P, c=c, ax=ax, x=x, y=y: egg((0, 0, 0), (0.0470, 0.0480, 0.0430))(np.stack([(P - c) @ x, (P - c) @ y, (P - c) @ ax], axis=1))          # noqa: E731
        ang = lambda P, c=c, x=x, y=y: np.arctan2((P - c) @ y, (P - c) @ x)          # noqa: E731
        drip = lambda P: 0.0140 - 0.0095 * np.abs(np.cos(2.5 * ang(P) + 0.6)) ** 1.6 - 0.0040 * np.cos(ang(P) * 2 + 1.0)       # noqa: E731
        box = (c - 0.06, c + 0.06)
        bone = f"upper_arm.{s}"
        parts.append((sdf.mesh(f"pauldron{s}", dome, *box, 0.0036, M["choco"], keep=lambda P, c=c, ax=ax: (P - c) @ ax > -0.006, tris=760), bone))
        bc.solidify(parts[-1][0], 0.004).offset = -1
        bc.apply_modifiers(parts[-1][0])
        icing = sdf.mesh(f"pauldron_cream{s}", grow(dome, 0.0030), *box, 0.0030, M["cream"], keep=lambda P, c=c, ax=ax: (P - c) @ ax > drip(P) + 0.0165, tris=800)
        bc.solidify(icing, 0.0036).offset = -1
        bc.apply_modifiers(icing)
        parts.append((icing, bone))
        rim = np.array([sdf.snap(dome, (c + (x * math.cos(g) + y * math.sin(g)) * 0.047 - ax * 0.004)[None], 0.0)[0] for g in np.linspace(0, 2 * math.pi, 33)])
        parts.append((ip.band(f"pauldron_rim{s}", dome, rim, 0.0085, M["caramel"], lift=0.0008, thick=0.0030, across=2, closed=True), bone))
        top_ = c + ax * 0.0468
        parts.append((cp.put(bc.torus(f"pauldron_ring{s}", (0, 0, 0), 0.0078, 0.0026, M["gold"], seg=ip.fewer(18, 10), mseg=ip.fewer(6, 4)), top_ - ax * 0.0015, Vector(ax).to_track_quat("Z", "Y").to_matrix()), bone))
        parts.append((sdf.mesh(f"pauldron_stud{s}", sdf.egg(top_ - ax * 0.001, (0.0072, 0.0072, 0.0072)), top_ - 0.012, top_ + 0.012, 0.0022, M["cherry"], tris=140), bone))
        # shirt sleeves, gauntlets
        wr = np.array(J[f"wrist.{s}"])
        e = (wr - el) / np.linalg.norm(wr - el)
        sleeve = lambda P, s=s, el=el, e=e, sh=sh, d=d: fig.arms[s](P) - 0.0035 - 0.0060 * np.exp(-((P - el) @ (e + d) / 0.030) ** 2) - 0.0012 * np.cos(((P - sh) @ d + (P - el) @ e) * 260)           # noqa: E731
        parts.append((fig.shell(f"sleeve{s}", sleeve, (np.minimum(np.minimum(sh, el), wr) - 0.05, np.maximum(np.maximum(sh, el), wr) + 0.05), M["cream"], keep=lambda P, sh=sh, d=d, e=e, wr=wr: ((P - sh) @ d > 0.006) & ((P - wr) @ e < -0.030), step_mm=3.8, tris=1100, hand=False), "skinned"))
        prof = [(-0.048, 0.0262), (-0.0475, 0.0330), (-0.0420, 0.0345), (-0.0380, 0.0325), (-0.0365, 0.0290), (-0.020, 0.0250), (-0.004, 0.0215), (0.004, 0.0190), (0.004, 0.0160)]
        parts.append(on(cp.turned(f"gauntlet{s}", prof, wr, M["choco"], tuple(e), n=30, sharp=50), hand=True))
        parts.append(on(cp.put(bc.torus(f"gauntlet_trim{s}", (0, 0, 0), 0.0328, 0.0036, M["caramel"], seg=ip.fewer(28, 14), mseg=ip.fewer(7, 5)), wr - e * 0.0440, Vector(e).to_track_quat("Z", "Y").to_matrix())))
        k = wr - e * 0.018 + np.array([0.35 * sx, -0.2, 0.85]) * 0.0245
        parts.append(on(sdf.mesh(f"gauntlet_stud{s}", sdf.ball(k, 0.0060), k - 0.009, k + 0.009, 0.0021, M["gold"], tris=100)))
    return parts, plate


def tunic(J, fig, M):
    """Below the belt: a short pleated skirt under a coat of chocolate glaze; shorts; the belt with its buckle and a sweet hanging from it."""
    chains = bc.radial_springs("skirt", WAIST - 0.018, 0.268, 0.084, 0.136, n=10, segs=2, parent="hips", yscale=0.92)
    under = grow(blend(0.016, fig.torso, *fig.legs.values()), 0.007)
    skirt = ap.pleated("tunic", M["cream"], M["caramel"], WAIST, 0.062, 0.262, 0.139, lambda d: 0.262, yscale=0.92, pleats=18, amp=0.010, rows=7, under=under, flare=0.80, wall=0.0030, start=90.0)
    rng = np.random.default_rng(5)
    drops = [(2 * math.pi * (i + rng.uniform(-0.2, 0.2)) / 11, rng.uniform(0.016, 0.038), rng.uniform(0.17, 0.22)) for i in range(11)]

    def coat(a, k):
        dz = 0.0
        for c, long, w in drops:
            q = (a - c + math.pi) % (2 * math.pi) - math.pi
            dz = max(dz, long * math.sqrt(max(0.0, 1 - (q / w) ** 2)) if abs(q) < w else 0.0)
        z = WAIST + 0.004 + (0.327 - dz - WAIST - 0.004) * k
        t = max(0.0, (WAIST + 0.002 - z) / (WAIST + 0.002 - 0.262))
        r = 0.062 + (0.139 - 0.062) * t ** 0.80 + 0.0085 + 0.003 * math.sin(math.pi * min(1, k))
        return (r * math.cos(a), r * math.sin(a) * 0.92, z)
    ice = cp.icing("glaze", M["glaze"], coat, cols=140, rows=7, wall=0.0058, strands=dict(colours=("#F0507A", "#4FCBA8", "#FFC53D", "#FFF1DC", "#5FB7E8"), count=44, base="#3E1F12", size=(0.0068, 0.0025)))
    skirt["texel"], ice["texel"] = 1.0, 1.4
    parts = [(skirt, chains), (ice, chains)]
    shorts = lambda P: fig.lower(P) - 0.0050 - 0.0045 * np.exp(-((P[:, 2] - 0.232) / 0.022) ** 2) - 0.0010 * np.cos(np.arctan2(P[:, 1], np.abs(P[:, 0]) - 0.052) * 10) * step(-P[:, 2], -0.27, -0.23)      # noqa: E731
    parts.append((fig.shell("shorts", shorts, BOX(0.12, 0.10, 0.19, 0.36), M["shorts"], keep=lambda P: (P[:, 2] > 0.212) & (P[:, 2] < 0.345), step_mm=4.6, tris=1500, wall=0.004), "skinned"))
    for s, sx in (("L", 1), ("R", -1)):
        ring = ap.round_limb(grow(fig.legs[s], 0.0070), J[f"hip.{s}"], J[f"knee.{s}"], (J[f"hip.{s}"][2] - 0.2135) / (J[f"hip.{s}"][2] - J[f"knee.{s}"][2]), n=28, out=0.09)
        o = ip.band(f"shorts_cuff{s}", grow(fig.legs[s], 0.0070), ring, 0.0120, M["caramel"], lift=0.0010, thick=0.0035, across=2, closed=True)
        parts.append((fig.skin(o), "skinned"))
    # belt: a wafer with a gold buckle
    prof = [(-0.0100, 0.0660), (-0.0105, 0.0725), (-0.0065, 0.0742), (0.0065, 0.0742), (0.0105, 0.0720), (0.0100, 0.0640)]
    b = cp.turned("belt", prof, (0, 0, WAIST + 0.004), M["biscuit"], n=44, sharp=40, wave=lambda a, i: 0.0010 * (1 if math.cos(22 * a) > 0 else -1) if i in (2, 3) else 0.0)
    for v in b.data.vertices:
        v.co.y *= 0.90
    parts.append((fig.skin(b), "skinned"))
    c = np.array([0.0, -0.0690, WAIST + 0.004])
    R = Vector((0, -1, 0)).to_track_quat("Z", "Y").to_matrix()
    parts.append((cp.turned("buckle", [(0.0, 0.0205), (0.0040, 0.0205), (0.0066, 0.0185), (0.0060, 0.0150), (0.0040, 0.0140)], c, M["gold"], (0, -1, 0), n=30, sharp=50), "hips"))
    parts.append((sdf.mesh("buckle_heart", cp.placed(hearty, c + (0, -0.0042, 0), cp.frame((0, -1, 0)), 0.0115), c - 0.02, c + 0.02, 0.0020, M["cherry"], tris=300), "hips"))
    # a wrapped sweet on a cord at his right hip
    q = np.array([-0.0800, -0.034, WAIST - 0.022])
    nm = bc.spring("clothSweet", [(-0.074, -0.030, WAIST - 0.002), (-0.088, -0.040, WAIST - 0.028), (-0.096, -0.046, WAIST - 0.056)], "hips")
    k = np.array([-0.0950, -0.0445, WAIST - 0.046])
    d = Vector((0.72, -0.60, 0.10)).normalized()
    parts.append((sdf.mesh("sweet", blend(0.004, sdf.ball(k, 0.0165)), k - 0.02, k + 0.02, 0.0030, M["pink"], tris=300), nm))
    for sg in (-1, 1):
        parts.append((cp.turned(f"sweet_twist{sg}", [(0.0135, 0.0060), (0.0165, 0.0050), (0.0220, 0.0095), (0.0290, 0.0150), (0.0285, 0.0125), (0.0200, 0.0050)], k, M["mint"], tuple(d * sg), n=28, wave=lambda a, i: 0.0020 * math.cos(7 * a) if i in (2, 3, 4) else 0.0, sharp=60), nm))
    P = ip.smooth([q + (0.004, 0.006, 0.022), q + (-0.008, -0.004, 0.012), k + (0, 0, 0.014)], 6)
    parts.append((ap.tape("sweet_cord", P, (0.6, -0.7, 0), 0.0050, M["gold"], thick=0.0025, across=2), nm))
    return parts


def hearty(P):
    """A plump heart of radius about 1, facing -y."""
    Q = np.stack([np.abs(P[:, 0]), P[:, 1] * 1.7, P[:, 2]], axis=1)
    return sdf.smin(cone((0.0, 0, -0.72), (0.42, 0, 0.28), 0.10, 0.52)(Q), egg((0, 0, 0.02), (0.42, 0.44, 0.42))(Q), 0.25) * 0.75


def cape(J, fig, M):
    """Caramel outside, wafer inside, held by a biscuit star; its hem runs in soft waves."""
    ip.painted([M["cape"]], cape_sheet())
    ip.painted([M["lining"]], waffle_sheet())
    body = grow(fig.torso, 0.0165)
    n, m = ip.fewer(44, 22), ip.fewer(16, 7)
    G, pics = [], []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            u = 2 * i / n - 1
            half = 1.12 + 0.02 * k
            a = u * half                                                              # angle from straight behind
            hem = 0.135 + 0.0085 * abs(math.cos(u * math.pi * 4.5)) + 0.030 * abs(u) ** 2.2
            z = 0.500 + (hem - 0.500) * k
            r = 0.060 + 0.112 * k ** 0.80 + 0.0085 * math.sin(a * 9.5 + 0.4) * k ** 0.8
            y = 0.92 * r * math.cos(a) + 0.012 + 0.026 * k
            row.append((1.10 * r * math.sin(a), y, z + 0.010 * (1 - k) * (1 - u * u)))
            pics.append((0.5 + 0.5 * u, 1 - k))
        G.append(ip.push_out(body, row, 0.0) if k < 0.5 else np.array(row))
    o = ip.grid_mesh("cape", np.array(G), M["cape"])
    ip.paint_at(o, np.array(pics) * 0.996 + 0.002, ip.widths(G))
    ap.facing(o, (0.0, -0.05))
    o = ap.lined(o, 0.0042, M["lining"], M["cream"])
    o["texel"] = 1.5
    names = []
    for k, u in enumerate((-0.94, -0.47, 0.0, 0.47, 0.94)):
        a = u * 1.12
        pts = [(1.10 * (0.060 + 0.112 * t ** 0.80) * math.sin(a), 0.92 * (0.060 + 0.112 * t ** 0.80) * math.cos(a) + 0.012 + 0.026 * t, 0.500 - 0.350 * t) for t in (0.10, 0.36, 0.66, 1.0)]
        names.append(f"capeC{k}")
        bc.spring(names[-1], pts, "chest")
    parts = [(o, "spring:" + ",".join(names))]
    # its collar, lying over the shoulders, and the two clasps
    shoulders = grow(blend(0.02, fig.torso, *fig.arms.values()), 0.0150)
    ring = [sdf.snap(shoulders, np.array([[0.070 * math.sin(a), 0.004 + 0.062 * math.cos(a), 0.512]]), 0.0, steps=12)[0] for a in np.linspace(-1.75, 1.75, 25)]
    c = ip.band("cape_collar", shoulders, ring, [0.020, 0.030, 0.034, 0.036, 0.034, 0.030, 0.020], M["caramel"], lift=0.0010, thick=0.0050, across=4, rim=M["cream"])
    parts.append((fig.skin(c), "skinned"))
    for sx in (-1, 1):
        q = V(ring[0] if sx < 0 else ring[-1]) + np.array([0, -0.0055, 0.0])
        nrm = np.array([0.45 * sx, -0.85, 0.35])
        nrm /= np.linalg.norm(nrm)
        parts.append((sdf.mesh(f"clasp{sx}", cp.placed(starry, q, cp.frame(tuple(nrm)), 0.0155), q - 0.02, q + 0.02, 0.0021, M["biscuit"], tris=420), "chest"))
        parts.append((sdf.mesh(f"clasp_drop{sx}", sdf.ball(q + nrm * 0.0050, 0.0052), q - 0.012, q + 0.012, 0.0019, M["cherry"], tris=100), "chest"))
    return parts


def starry(P):
    """A soft five-pointed star facing -y."""
    a = np.arctan2(P[:, 0], P[:, 2])
    r = np.hypot(P[:, 0], P[:, 2])
    edge = 0.74 + 0.24 * np.cos(5 * a)
    d = (r - edge) * 0.72
    return sdf.smin(np.maximum(d, np.abs(P[:, 1]) - 0.24), egg((0, 0, 0), (0.55, 0.34, 0.55))(P), 0.12) - 0.05


# ---- legs ---------------------------------------------------------------------------------------------------------------------------------------
def legs(J, fig, M):
    ip.painted([M["sock"]], sock_sheet())
    parts = []
    for s, sx in (("L", 1), ("R", -1)):
        o = fig.shell(f"sock{s}", grow(fig.legs[s], 0.0015), ((min(0, 0.13 * sx), -0.07, 0.06), (max(0, 0.13 * sx), 0.07, 0.25)), M["sock"], keep=lambda P: (P[:, 2] > 0.105) & (P[:, 2] < 0.222), step_mm=4.5, tris=700)
        P = sdf.points(o)
        ip.paint_at(o, np.stack([np.full(len(P), 0.5), (P[:, 2] - 0.105) / 0.110], axis=1))                     # (past 1 at the top: held back there, the stripes would come out ragged)
        parts.append((o, "skinned"))
        # boots
        a, x0 = V(J[f"ankle.{s}"]), 0.063 * sx
        last = blend(0.024, egg((x0, -0.046, 0.030), (0.0430, 0.0510, 0.0340)), egg((x0, 0.012, 0.034), (0.0390, 0.0390, 0.0370)), cone((a[0], 0.006, 0.050), (0.0600 * sx, 0.003, 0.120), 0.0385, 0.0430))
        solid = lambda P, last=last: np.maximum(last(P), 0.0110 - P[:, 2])           # noqa: E731
        box = ((x0 - 0.065, -0.12, 0.0), (x0 + 0.065, 0.08, 0.16))
        parts.append((fig.shell(f"boot{s}", solid, box, M["choco"], keep=lambda P: (P[:, 2] < 0.124) & (P[:, 2] > 0.0113), step_mm=4.0, tris=1500, wall=0.003), "skinned"))
        parts.append((fig.skin(cp.slab(f"boot_sole{s}", last, 0.0, 0.0145, (x0, -0.020), M["biscuit"], grow=0.0030, round_=0.0035)), "skinned"))
        cap = lambda P, last=last: grow(last, 0.0028)(P)                             # noqa: E731  a toe-cap dipped in caramel
        parts.append((fig.shell(f"toecap{s}", cap, box, M["milk"], keep=lambda P: (P[:, 1] < -0.0600 - 0.006 * np.cos(P[:, 0] * 160)) & (P[:, 2] > 0.0130), step_mm=3.6, tris=420, wall=0.0030), "skinned"))
        ring = lambda z, last=last, sx=sx: np.array([sdf.cast(last, [np.array([0.0600 * sx + 0.09 * math.cos(g), 0.004 + 0.09 * math.sin(g), z])], (-math.cos(g), -math.sin(g), 0), reach=0.09)[0][0] for g in np.linspace(-math.pi / 2, 1.5 * math.pi, 33)])      # noqa: E731
        cuff = cp.turned(f"boot_cuff{s}", [(0.0, 0.0405), (-0.001, 0.0470), (0.006, 0.0525), (0.016, 0.0530), (0.024, 0.0490), (0.026, 0.0430), (0.022, 0.0390)], (0.0597 * sx, 0.003, 0.1040), M["cream"], n=40, wave=lambda a_, i: 0.0022 * math.cos(9 * a_) if i in (1, 2, 3) else 0.0, sharp=180)
        parts.append((fig.skin(cuff), "skinned"))
        strap = ring(0.0720)
        parts.append((fig.skin(ip.band(f"boot_strap{s}", last, strap, 0.0120, M["dark"], lift=0.0010, thick=0.0032, across=2, closed=True)), "skinned"))
        q = sdf.cast(last, [np.array([a[0] + 0.012 * sx, -0.2, 0.0715])], (0, 1, 0), reach=0.3)[0][0]
        nrm = sdf.normals(last, q[None])[0]
        parts.append((fig.skin(cp.turned(f"boot_buckle{s}", [(0.002, 0.0098), (0.0062, 0.0098), (0.0078, 0.0080), (0.0070, 0.0052), (0.0045, 0.0045)], q, M["gold"], tuple(nrm), n=20, sharp=50)), "skinned"))
    return parts


# ---- sword and shield -----------------------------------------------------------------------------------------------------------------------------
GRIP = Vector((-0.2590, -0.0900, 0.3960))
UP = Vector((-0.42, -0.26, 0.86)).normalized()
GRIP_L = Vector((0.2360, -0.0930, 0.3900))
UP_L = Vector((0.18, 0.12, 0.98)).normalized()


def pretzel_path(n=90):
    """The knot, 2 wide: a long rope whose ends cross twice and lie back on it."""
    P = [(-0.38, -0.46, 0.06), (-0.10, 0.02, 0.10), (0.13, 0.26, -0.08), (0.50, 0.62, 0.0), (0.92, 0.42, 0.0), (0.96, -0.08, 0.0), (0.58, -0.50, 0.0), (0.0, -0.66, 0.0),
         (-0.58, -0.50, 0.0), (-0.96, -0.08, 0.0), (-0.92, 0.42, 0.0), (-0.50, 0.62, 0.0), (-0.13, 0.26, 0.08), (0.10, 0.02, 0.10), (0.38, -0.46, 0.06)]
    return ip.smooth(P, n)


def sword(M):
    """A flat biscuit, dipped in dark chocolate, strewn with sugar; a pretzel for a guard, a sweet for a pommel."""
    parts, R = [], UP.to_track_quat("Z", "Y").to_matrix()
    front = Vector((0.55, -0.83, 0.0))
    front = (front - UP * front.dot(UP)).normalized()
    side = UP.cross(front).normalized()
    F = np.array([tuple(side), tuple(front), tuple(UP)]).T   # local x: across the blade, y: its flat, z: along it
    add = lambda o: parts.append((o, "sword"))                                       # noqa: E731
    W = lambda f: cp.placed(f, GRIP, F)                                              # noqa: E731
    at = lambda x, y, z: np.array(GRIP) + F @ np.array([x, y, z])                    # noqa: E731
    lo, hi = np.array(GRIP) - 0.45, np.array(GRIP) + 0.45

    def bar(w, t, z0, z1, grow_=0.0):
        """A flat bar with rounded edges and a rounded point."""
        def f(P):
            z = P[:, 2]
            k = np.clip((z - (z1 - 0.062)) / 0.062, 0, 1)
            half = w * np.sqrt(np.clip(1 - k ** 2.2, 0.0, 1))
            x = np.maximum(np.abs(P[:, 0]) - np.maximum(half - 0.7 * t, 0.0), 0)
            d = np.hypot(x, P[:, 1]) - t * (0.55 + 0.45 * np.sqrt(np.clip(1 - k ** 3, 0, 1)))
            return np.maximum(np.maximum(d, z - z1), z0 - z) - grow_
        return f
    top = 0.365
    corner = lambda q: (np.minimum.reduce([at(x, y, z) for x in (-0.05, 0.05) for y in (-0.05, 0.05) for z in q]), np.maximum.reduce([at(x, y, z) for x in (-0.05, 0.05) for y in (-0.05, 0.05) for z in q]))         # noqa: E731
    biscuit = lambda P: np.maximum(np.maximum(np.hypot(np.maximum(np.abs(P[:, 0]) - 0.0150, 0), P[:, 1]) - 0.0082, P[:, 2] - 0.150), 0.026 - P[:, 2])       # noqa: E731
    add(sdf.mesh("blade_base", W(biscuit), *corner((0.02, 0.16)), 0.0034, M["biscuit"], tris=360))
    edge = lambda P: 0.100 - 0.030 * np.exp(-((P[:, 0] - 0.010) / 0.0065) ** 2) - 0.016 * np.exp(-((P[:, 0] + 0.013) / 0.0060) ** 2) * (P[:, 1] < 0.004) - 0.020 * np.exp(-((P[:, 0] + 0.004) / 0.0060) ** 2) * (P[:, 1] > 0.0)       # noqa: E731
    coat = lambda P: np.maximum(bar(0.0245, 0.0112, 0.05, top)(P), edge(P) - P[:, 2]) + 0.0008 * np.cos(P[:, 2] * 95) * step(P[:, 2], 0.12, 0.18)        # noqa: E731
    add(sdf.mesh("blade", W(coat), *corner((0.04, top + 0.01)), 0.0036, M["dark"], tris=1900))
    rng, dots = np.random.default_rng(8), []
    while len(dots) < 46:
        q = (rng.uniform(-0.019, 0.019), 0.013 if len(dots) % 2 else -0.013, rng.uniform(0.150, top - 0.022))
        if all(math.dist(q, p) > 0.0125 for p in dots):
            dots.append(q)
    if bc.DETAIL > 0.3:
        for k, c in enumerate(("red", "mint", "gold", "white", "pink")):
            D = np.array(dots[k::5])
            g = rng.uniform(0, math.pi, len(D))
            way = np.stack([np.cos(g), 0 * g, np.sin(g)], axis=1) @ F.T
            add(cp.seeds(f"strand_{c}", W(coat), D @ F.T + np.array(GRIP), (0.0052, 0.0021, 0.0026), M[c], way))
    # the pretzel, its salt, and a caramel rope wound round the handle
    P = pretzel_path(ip.fewer(90, 40))
    g0 = 0.0190
    K = np.stack([P[:, 0] * 0.0560, P[:, 2] * 0.045, g0 + (P[:, 1] + 0.02) * 0.0330], axis=1)
    rad = 0.0084 * np.interp(np.linspace(0, 1, len(K)), [0, 0.06, 0.25, 0.5, 0.75, 0.94, 1], [0.55, 0.80, 0.92, 1.25, 0.92, 0.80, 0.55])
    knot = tube([(*q, w) for q, w in zip(K, rad)])
    add(sdf.mesh("pretzel", W(knot), np.minimum.reduce([at(x, y, z) for x in (-0.07, 0.07) for y in (-0.03, 0.03) for z in (-0.02, 0.06)]), np.maximum.reduce([at(x, y, z) for x in (-0.07, 0.07) for y in (-0.03, 0.03) for z in (-0.02, 0.06)]), 0.0030, M["pretzel"], tris=1900))
    if bc.DETAIL > 0.3:
        i = np.linspace(8, len(K) - 9, 17).astype(int)
        S = K[i] + np.stack([0 * i, np.where(np.arange(len(i)) % 2, -0.010, 0.010), 0.003 * np.cos(i)], axis=1)
        add(cp.seeds("salt", W(knot), S @ F.T + np.array(GRIP), (0.0030, 0.0026, 0.0024), M["white"], tuple(F[:, 0])))
    add(cp.turned("handle", [(-0.052, 0.0086), (-0.050, 0.0098), (0.018, 0.0098), (0.020, 0.0086)], GRIP, M["biscuit"], tuple(UP), n=16))
    n = ip.fewer(60, 24)
    t = np.linspace(0, 1, n + 1)
    a = 2 * math.pi * 6 * t
    L = np.stack([0.0102 * np.cos(a), 0.0102 * np.sin(a), -0.048 + 0.062 * t], axis=1) @ F.T + np.array(GRIP)
    add(ip.clump("handle_wrap", L, (L - np.array(GRIP)) - ((L - np.array(GRIP)) @ np.array(UP))[:, None] * np.array(UP), [0.0062, 0.0062], [0.0024, 0.0024], M["caramel"], across=3))
    pom = at(0, 0, -0.063)
    add(sdf.mesh("pommel", sdf.ball(pom, 0.0165), pom - 0.02, pom + 0.02, 0.0032, M["cherry"], tris=360))
    add(cp.put(bc.torus("pommel_ring", (0, 0, 0), 0.0110, 0.0036, M["gold"], seg=ip.fewer(20, 10), mseg=ip.fewer(7, 5)), at(0, 0, -0.050), R))
    bc.EXTRA_BONES["sword"] = (GRIP, GRIP + UP * 0.08, "hand.R")
    return parts


SHIELD_C, SHIELD_N = np.array([0.2640, -0.1220, 0.3900]), np.array([0.46, -0.88, 0.06])


def shield(M):
    """A cookie with a bite out of it, chips and a piped heart, a rope of caramel round the rim."""
    ip.painted([M["cookie"]], cookie_sheet())
    n = SHIELD_N / np.linalg.norm(SHIELD_N)
    R, parts = np.array(cp.frame(tuple(n))), []
    add = lambda o: parts.append((o, "forearm.L"))                                   # noqa: E731
    W = lambda f: cp.placed(f, SHIELD_C, R)                                          # noqa: E731
    r = 0.0920
    bites = [(0.074, 0.077, 0.026), (0.094, 0.042, 0.022), (0.046, 0.100, 0.021)]

    def disc(P):
        a = np.arctan2(P[:, 2], P[:, 0])
        rr = np.hypot(P[:, 0], P[:, 2])
        out = r + 0.0016 * np.sin(5 * a + 1) + 0.0011 * np.sin(9 * a)
        y = P[:, 1] + 0.0120 * (1 - (rr / r) ** 2)            # domed toward the front (-y)
        lump = 0.0012 * np.sin(P[:, 0] * 130 + 1) * np.sin(P[:, 2] * 118) + 0.0008 * np.sin(P[:, 0] * 260 + P[:, 2] * 210)
        q = np.hypot(np.maximum(rr - (out - 0.0085), 0), y) - 0.0085 - lump
        for x, z, w in bites:
            q = -sdf.smin(-q, np.hypot(P[:, 0] - x, P[:, 2] - z) - w, 0.004)
        return q
    o = sdf.mesh("cookie", W(disc), SHIELD_C - 0.115, SHIELD_C + 0.115, 0.0040, M["cookie"], tris=3400, rounds=3)
    Q = (sdf.points(o) - SHIELD_C) @ R
    ip.paint_at(o, np.clip(np.stack([0.5 + Q[:, 0] / (2.1 * r), 0.5 + Q[:, 2] / (2.1 * r)], axis=1), 0.004, 0.996))
    o["texel"] = 1.4
    add(o)
    rng = np.random.default_rng(12)
    k, tries, chips = 0, 0, []
    while len(chips) < 11 and tries < 4000:                  # chocolate chips round the heart
        tries += 1
        a, q = rng.uniform(0, 2 * math.pi), rng.uniform(0.050, 0.079)
        c = np.array([q * math.cos(a), q * math.sin(a)])
        if all(np.hypot(*(c - e)) > 0.024 for e in chips) and all(math.hypot(c[0] - x, c[1] - z) > w + 0.010 for x, z, w in bites):
            chips.append(c)
    for k, c in enumerate(chips):
        p = np.array([c[0], -0.0195 + 0.0120 * (np.hypot(*c) / r) ** 2, c[1]])
        chip = lambda P, p=p, k=k: egg(p, (0.0084 + 0.0014 * (k % 3), 0.0066, 0.0080))(P)       # noqa: E731
        w = SHIELD_C + R @ p
        add(sdf.mesh(f"chip{k}", W(chip), w - 0.013, w + 0.013, 0.0030, M["dark"], tris=130))
    t = np.linspace(0, 2 * math.pi, ip.fewer(56, 26) + 1)
    X = np.stack([0.0330 * 16 * np.sin(t) ** 3 / 16, 0 * t, 0.0330 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t) + 2.2) / 15.5], axis=1)
    X[:, 1] = -0.0205 + 0.0120 * (np.hypot(X[:, 0], X[:, 2]) / r) ** 2 - 0.0008
    pipe = tube([(*q, 0.0046 + 0.0007 * math.sin(26 * i)) for i, q in enumerate(X)])
    add(sdf.mesh("piping", W(pipe), SHIELD_C - 0.05, SHIELD_C + 0.05, 0.0026, M["white"], tris=1100))
    # straps behind
    for z in (-0.026, 0.026):
        P = ip.smooth([(-0.034, -0.004, z), (-0.022, 0.020, z), (0.0, 0.028, z), (0.022, 0.020, z), (0.034, -0.004, z)], 10) @ R.T + SHIELD_C
        add(ap.tape(f"strap{z}", P, tuple(R @ np.array([0, 0, 1.0])), 0.0130, M["choco"], thick=0.003, across=2))
    return parts


def hands(J, M):
    r = ip.fist("handR", J["wrist.R"], GRIP, UP, -1, M["dark"], r=0.0110, size=0.82, step_mm=2.7, tris=1100)
    l = ip.fist("handL", J["wrist.L"], GRIP_L, UP_L, 1, M["dark"], r=0.0075, size=0.80, step_mm=2.7, tris=900)
    return [(r, "hand.R"), (l, "hand.L")]


def costume(J, fig, M):
    parts, plate = armour(J, fig, M)
    return parts + tunic(J, fig, M) + cape(J, fig, M) + legs(J, fig, M) + sword(M) + shield(M) + hands(J, M)


def everything():
    M, J = mats(), rig()
    fig = figure(J)
    head, p = head_parts(M)
    return J, M, fig, p + hair(head, M) + costume(J, fig, M)


# ---- clips -----------------------------------------------------------------------------------------------------------------------------------------
WRIST_R, WRIST_L = Vector((-0.216, -0.042, 0.400)), Vector((0.204, -0.050, 0.402))
ELBOW_L, SHOULDER_L = Vector((0.150, 0.026, 0.426)), Vector((0.073, 0.002, 0.485))
BEND_L = (ELBOW_L - SHOULDER_L).normalized() - (WRIST_L - ELBOW_L).normalized()       # the side his left elbow points to at rest


def take(arm, f, point=GRIP, up=UP, pole=(-0.5, 0.8, -0.3), frame="chest", roll=0.0):
    ap.take(arm, "R", (WRIST_R, GRIP, UP), f, point, up, pole, frame=frame, roll=roll)


def guard(arm, f, by=(0, 0, 0), pole=None):
    """The shield arm: his wrist moved `by` from where it rests, as seen from the chest."""
    import bpy
    bpy.context.scene.frame_set(f)
    T = arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted()
    ap.reach(arm, "L", f, ap.on(arm, "chest", f, WRIST_L + Vector(by)), WRIST_L, T @ Vector(pole or BEND_L))
    key_rot(arm.pose.bones["hand.L"], f)


def free(arm):
    ip.still(arm, "R")
    ip.still(arm, "L")


def idle_keys(arm):
    """Feet apart, chest out; the sword rises and sinks with his breath."""
    P = arm.pose.bones
    for f, k, s in ((1, 0.0, 0.0), (16, 0.6, 1.0), (31, 1.0, 0.0), (46, 0.6, -1.0), (61, 0.0, 0.0)):
        key_loc(P["hips"], f, (0.003 * s, -0.004 - 0.004 * k, 0))
        key_rot(P["hips"], f, y=-6, z=-1.0 * s)
        key_rot(P["spine"], f, z=0.8 * s, x=-1.0)
        key_rot(P["chest"], f, x=-3.0 * k - 1.0, y=2)
        key_rot(P["head"], f, x=2.0 + 1.8 * k, z=-2.0 * s, y=5)
        for q, sx in (("L", 1), ("R", -1)):
            key_rot(P[f"thigh.{q}"], f, z=-5 * sx + 1.0 * s, x=-1.5)
            key_rot(P[f"shin.{q}"], f, x=3)
            key_rot(P[f"foot.{q}"], f, z=5 * sx, x=-1.5)
        take(arm, f, GRIP + Vector((0, 0, 0.006 * k)), UP + Vector((0.03 * s, -0.05 * k, 0)))
        guard(arm, f, (0.0, 0.0, 0.007 * k))


def walk_keys(arm):
    bc.walk_keys(arm)
    free(arm)
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(2 * ph)
        take(arm, f, GRIP + Vector((0, -0.022 * s, 0.006 * c)), UP + Vector((0, -0.05 - 0.16 * s, -0.05)))
        guard(arm, f, (0.0, 0.016 * s, 0.006 * c))


def run_keys(arm):
    """Behind his shield, the blade trailing."""
    bc.run_keys(arm)
    free(arm)
    P = arm.pose.bones
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, x=-14, y=-4 * s)
        take(arm, f, (-0.236, 0.018 + 0.030 * s, 0.398 + 0.006 * c), (-0.46, 0.80, 0.34 + 0.08 * s), pole=(-0.7, 0.6, 0.2))
        guard(arm, f, (-0.040, -0.018 + 0.014 * s, 0.036 + 0.006 * c))


def jump_keys(arm):
    bc.jump_keys(arm)
    free(arm)
    for f, p, up, g in ((1, GRIP, UP, (0, 0, 0)), (9, (-0.240, 0.010, 0.392), (-0.50, 0.55, 0.45), (-0.02, 0.0, -0.01)), (13, (-0.262, -0.060, 0.520), (-0.52, 0.10, 0.90), (0.02, -0.01, 0.060)), (19, (-0.262, -0.050, 0.545), (-0.56, 0.30, 0.85), (0.03, -0.01, 0.075)),
                        (26, (-0.262, -0.060, 0.500), (-0.50, 0.0, 0.90), (0.02, 0.0, 0.040)), (30, (-0.245, -0.050, 0.400), (-0.50, -0.30, 0.70), (-0.02, 0.0, 0.0)), (40, GRIP, UP, (0, 0, 0))):
        take(arm, f, p, up)
        guard(arm, f, g)


def wave_keys(arm):
    """A salute: the sword held high and swung from side to side."""
    P = arm.pose.bones
    for f, k, w in ((1, 0, 0), (8, 1, 0), (14, 1, 1), (20, 1, -1), (26, 1, 1), (32, 1, -1), (40, 0, 0)):
        key_rot(P["chest"], f, z=-4 * k, x=-4 * k)
        key_rot(P["head"], f, z=5 * k + 2 * w, x=-3 * k, y=-5 * k)
        key_loc(P["hips"], f, (0, 0.004 * k * abs(w), 0))
        take(arm, f, GRIP.lerp(Vector((-0.262, -0.062, 0.535)), k), UP.lerp(Vector((-0.42 + 0.30 * w, -0.14, 1.0)), k), pole=(-0.6, 0.7, -0.4))
        guard(arm, f, (-0.030 * k, -0.012 * k, 0.018 * k))


def hit_keys(arm):
    cp.hit_keys(arm)
    free(arm)
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        take(arm, f, GRIP.lerp(Vector((-0.250, -0.020, 0.430)), k), UP.lerp(Vector((-0.70, 0.35, 0.60)), k))
        guard(arm, f, (-0.050 * k, -0.018 * k, 0.050 * k))


def _cut(arm, seq):
    """frame, turn (+ to his left), lean, stance, forward, down, right hand and blade (as his chest sees them), shield, and how far his feet are drawn up"""
    P = arm.pose.bones
    for f, tn, lean, st, fwd, down, right, up, g, *air in seq:
        air = air[0] if air else 0.0
        lunge = st * step(np.array([-fwd]), 0.0, 0.070)[0]
        back = st * step(np.array([fwd]), 0.0, 0.020)[0]
        key_loc(P["hips"], f, (0, -down, -fwd))
        key_rot(P["hips"], f, y=16 * tn)
        key_rot(P["spine"], f, y=12 * tn, x=7 * lean)
        key_rot(P["chest"], f, y=18 * tn, x=8 * lean)
        key_rot(P["head"], f, y=-34 * tn, x=-9 * lean + 2, z=-3 * tn)
        key_rot(P["thigh.L"], f, x=-34 * lunge - 14 * back - 44 * air, y=-10 * tn * st)
        key_rot(P["shin.L"], f, x=30 * lunge + 18 * back + 62 * air)
        key_rot(P["foot.L"], f, x=4 * lunge - 6 * back + 14 * air)
        key_rot(P["thigh.R"], f, x=26 * lunge - 8 * back - 10 * air, z=5 * st, y=-10 * tn * st)
        key_rot(P["shin.R"], f, x=16 * lunge + 20 * back + 58 * air)
        key_rot(P["foot.R"], f, x=-12 * lunge - 10 * back + 26 * air)
        if right is None:
            take(arm, f)
        else:
            take(arm, f, right, up, pole=(-0.7, 0.6, 0.1) if tn < 0 else (-0.7, 0.35, -0.3))
        guard(arm, f, g)


@bc.hit(17)  # the blade passes in front of him
def slash_keys(arm):
    """Winds up over his shoulder behind the shield, then steps in and cuts down across the body."""
    _cut(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, (0, 0, 0)),
               (6, -0.60, -0.2, 0.6, 0.010, 0.004, (-0.262, -0.010, 0.530), (-0.62, 0.40, 0.70), (-0.040, -0.010, 0.030)),
               (11, -1.0, -0.3, 1.0, 0.020, 0.010, (-0.262, 0.040, 0.560), (-0.56, 0.80, 0.42), (-0.060, -0.010, 0.040)),
               (13, -1.0, -0.3, 1.0, 0.020, 0.010, (-0.262, 0.045, 0.562), (-0.54, 0.84, 0.36), (-0.060, -0.010, 0.040)),
               (15, 0.0, 0.4, 1.0, -0.035, 0.018, (-0.250, -0.120, 0.520), (-0.55, -0.45, 0.72), (-0.020, 0.0, 0.010)),
               (17, 0.75, 1.0, 1.0, -0.070, 0.026, (-0.150, -0.185, 0.430), (-0.18, -0.96, 0.06), (0.020, 0.030, -0.010)),
               (20, 1.05, 1.0, 1.0, -0.080, 0.030, (-0.050, -0.175, 0.372), (0.72, -0.62, -0.32), (0.030, 0.050, -0.010)),
               (25, 0.95, 0.8, 0.9, -0.070, 0.026, (-0.055, -0.170, 0.376), (0.78, -0.52, -0.30), (0.030, 0.045, -0.008)),
               (31, 0.30, 0.3, 0.4, -0.020, 0.008, (-0.200, -0.130, 0.400), (-0.10, -0.75, 0.55), (0.010, 0.010, 0.0)),
               (36, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, (0, 0, 0))])


@bc.hit(13)  # the blade passes in front of him
def backhand_keys(arm):
    """The cut back up the other way: from low at his left hip to high on his right."""
    _cut(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, (0, 0, 0)),
               (5, 0.80, 0.6, 0.8, -0.010, 0.030, (-0.060, -0.170, 0.385), (0.78, -0.45, -0.36), (0.030, 0.040, -0.010)),
               (9, 1.10, 0.7, 1.0, 0.005, 0.040, (-0.045, -0.160, 0.372), (0.92, -0.10, -0.38), (0.040, 0.060, -0.010)),
               (11, 0.50, 0.5, 1.0, -0.035, 0.028, (-0.090, -0.185, 0.400), (0.66, -0.72, -0.20), (0.020, 0.040, 0.0)),
               (13, -0.30, 0.2, 1.0, -0.060, 0.015, (-0.200, -0.175, 0.470), (-0.10, -0.96, 0.24), (0.0, 0.010, 0.010)),
               (15, -0.90, -0.2, 1.0, -0.062, 0.005, (-0.262, -0.080, 0.540), (-0.72, -0.40, 0.56), (-0.040, -0.010, 0.030)),
               (18, -1.10, -0.4, 1.0, -0.050, 0.002, (-0.266, 0.010, 0.570), (-0.74, 0.30, 0.60), (-0.060, -0.010, 0.040)),
               (24, -0.45, 0.0, 0.5, -0.020, 0.004, (-0.240, -0.100, 0.470), (-0.30, -0.40, 0.86), (-0.020, 0.0, 0.010)),
               (31, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, (0, 0, 0))])


@bc.hit(19)  # sword and boy land together
def hop_keys(arm):
    """Finisher: a hop with a whole turn in it, the sword coming round and down on top."""
    _cut(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, (0, 0, 0)),
               (5, -0.60, 0.9, 0.9, 0.010, 0.050, (-0.262, -0.010, 0.500), (-0.60, 0.55, 0.58), (-0.040, -0.010, 0.030)),
               (9, -1.0, 0.5, 1.0, 0.015, 0.055, (-0.262, 0.040, 0.540), (-0.54, 0.80, 0.42), (-0.060, -0.010, 0.040)),
               (12, -0.60, -0.4, 1.0, -0.010, -0.110, (-0.264, 0.020, 0.590), (-0.62, 0.50, 0.60), (-0.050, 0.0, 0.040), 0.7),
               (15, -0.40, -0.5, 1.0, -0.040, -0.190, (-0.262, 0.010, 0.610), (-0.50, 0.45, 0.74), (0.0, 0.020, 0.030), 1.0),
               (17, 0.20, 0.3, 1.0, -0.060, -0.090, (-0.246, -0.120, 0.550), (-0.38, -0.35, 0.86), (0.020, 0.030, 0.010), 0.6),
               (19, 0.85, 1.5, 1.0, -0.080, 0.055, (-0.135, -0.190, 0.400), (0.06, -0.93, -0.36), (0.040, 0.060, -0.010)),
               (25, 0.80, 1.4, 1.0, -0.080, 0.050, (-0.137, -0.188, 0.404), (0.06, -0.94, -0.34), (0.040, 0.058, -0.010)),
               (31, 0.30, 0.5, 0.5, -0.025, 0.018, (-0.210, -0.140, 0.410), (-0.12, -0.70, 0.62), (0.010, 0.010, 0.0)),
               (39, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, (0, 0, 0))])
    bc.spin(arm, 10, 18)


def recipe_cocoa():
    R = {"hips": (0.080, 0.068), "spine": (0.070, 0.058), "chest": (0.076, 0.062), "neck": 0.036, "shoulder": 0.034, "elbow": 0.029, "wrist": 0.024, "hip": 0.046, "knee": 0.039, "ankle": 0.036, "toe": 0.032}
    J, M, fig, parts = everything()
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Slash": slash_keys, "Combo2": backhand_keys, "Combo3": hop_keys}
    return J, R, M, parts, H, clips


STUDY = {"chead": lambda: (lambda M: (lambda hd: hd[1] + hair(hd[0], M))(head_parts(M)))(mats()), "call": lambda: everything()[3],
         "cbody": lambda: (lambda J, M: costume(J, figure(J), M))(rig(), mats()), "cgear": lambda: (lambda M: sword(M) + shield(M))(mats())}
