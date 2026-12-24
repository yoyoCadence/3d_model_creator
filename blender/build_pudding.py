"""布丁 Pudding: a dessert magical girl as a designer toy (build_chibi.py --char pudding).

Twin tails under two whipped-cream buns, a pleated skirt with icing poured over it, a big mint bow behind, and a candy-cane staff
with a macaron and a strawberry on top.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import anime_parts as ap
import build_character as bc
import chibi_parts as cp
import ink_parts as ip
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints
from sdf import V, blend, cone, egg, grow, mirrored, step, tube

H = 1.02
EYES = dict(x=0.212, z=-0.072, w=0.122, up=0.162, low=0.128, tilt=0.012, gaze=-0.006, iris=0.122, lash=0.030, wing=0.030, spikes=2, texel=5.0, spark="heart",
            brow=[(0.105, 0.170), (0.180, 0.194), (0.262, 0.186), (0.322, 0.156)], brow_w=[0.004, 0.017, 0.019, 0.004],
            blush="#FF8FA6", lid="#EFA9A0", nose="#E88F86", white_shade="#CFC3E6", iris_dark="#3E1F78", iris_mid="#8E4FD0", iris_light="#F4A6EE", glow="#FFD0F2", pupil="#2A1258")
HEAD_C, HEAD_H = (0, 0.0, 0.745), 0.415


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.0, **k})      # noqa: E731
    return dict(
        skin=m("skin", "#FFCCB8", 0.55, emit_strength=0.13), eye=m("eye", "#FFFFFF", 0.25, emit_strength=0.06), lash=m("lash", "#4A2440", 0.5), lash_soft=m("lash_soft", "#A04A5C", 0.5), crease=m("crease", "#E8A294", 0.6),
        brow=m("brow", "#C95F88", 0.5), mouth=m("mouth", "#8C2B3A", 0.4), hair=m("hair", "#F79CBC", 0.38), hair_in=m("hair_in", "#DB7199", 0.5), twin=m("twin", "#F79CBC", 0.38), cream=m("cream", "#FFF4E4", 0.42), icing=m("icing", "#FFF4E4", 0.35),
        pink=m("pink", "#F8A6C4", 0.5), skirt=m("skirt", "#F792B6", 0.55), deep=m("deep", "#E8658F", 0.45), mint=m("mint", "#8FE0C8", 0.42), mint_dark=m("mint_dark", "#56BFA4", 0.42), red=m("red", "#E2354A", 0.26), seed=m("seed", "#FFE08A", 0.4),
        leaf=m("leaf", "#5DBB63", 0.45), white=m("white", "#FFFDF8", 0.55), stocking=m("stocking", "#FFFDF8", 0.6), choco=m("choco", "#6B3A24", 0.35), gold=m("gold", "#F2C45A", 0.3, metal=0.35), cane=m("cane", "#FFFDF8", 0.18), cane_red=m("cane_red", "#E2354A", 0.18))


def rig():
    J = mirror_joints({
        "hips": (0, 0, 0.31), "spine": (0, 0, 0.38), "chest": (0, 0, 0.455),
        "neck": (0, 0, 0.518), "head": (0, 0, 0.548), "head_top": (0, 0, 0.955),
        "shoulder.L": (0.070, 0.002, 0.482), "elbow.L": (0.148, 0.008, 0.424),
        "wrist.L": (0.206, -0.012, 0.357), "hand_end.L": (0.228, -0.020, 0.317),
        "hip.L": (0.047, 0, 0.29), "knee.L": (0.054, -0.005, 0.170),
        "ankle.L": (0.058, 0.005, 0.055), "toe.L": (0.060, -0.055, 0.020),
    })
    # the right arm holds the staff out beside her
    J["elbow.R"], J["wrist.R"], J["hand_end.R"] = Vector((-0.150, 0.024, 0.424)), Vector((-0.212, -0.046, 0.420)), Vector((-0.240, -0.084, 0.418))
    return J


# ---- head -------------------------------------------------------------------------------------------------------------------------------------
def head_parts(M):
    head = cp.ChibiHead(HEAD_C, HEAD_H, (0, 0.006, 0.500), 0.034)
    ip.painted([M["skin"]], cp.face_sheet(EYES))
    ip.painted([M["eye"]], cp.eye_sheet(EYES))
    ip.painted([M["mouth"]], cp.grin_sheet())
    o = head.skin(M["skin"], 0.492, 5.2, tris=5200)
    o["texel"] = 2.0
    parts = [(cp.face_uv(head, o), "skinned")]
    parts += ap.eyes(head, M, EYES) + cp.grin(head, M) + [cp.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    return head, parts


ROUND = (0.45, 0.85, 1.0, 1.05, 1.02, 0.92, 0.70, 0.36, 0.0)
FULL = (0.6, 0.9, 1.0, 1.0, 1.0, 1.0, 0.85, 0.5, 0.0)
BUN = (108, 36)


def hair(head, M):
    h = head.h
    hr = cp.Hair(head)
    sheet = lambda seed: ap.strand_sheet("#DD6F9A", "#FFC9DC", "#FFDCE8", ring="#FFD6E4", seed=seed)            # noqa: E731
    ip.painted([M["hair"]], sheet(5))
    ip.painted([M["twin"]], sheet(8))
    r = lambda x: x * h                                                              # noqa: E731
    ring = hr.at(0, 0, 0.300)[2]
    parts = []

    def keep(P):
        x, y, z = np.abs(P[:, 0] - head.c[0]) / h, (P[:, 1] - head.c[1]) / h, (P[:, 2] - head.c[2]) / h
        return np.where(y < 0.02, z > np.interp(x, [0, 0.25, 0.40, 0.48], [0.34, 0.30, 0.17, 0.02]), np.where(y < 0.16, z > -0.02, z > -0.30))
    parts.append((sdf.mesh("hair_cap", grow(hr.vol, -0.012), hr.at(-0.62, -0.62, -0.5), hr.at(0.62, 0.70, 0.62), 0.008, M["hair_in"], keep=keep, tris=1500), "head"))

    def add(name, P, w, th, kind, bone="head", mat="hair", taper=ROUND, ring_z=ring, out=None, across=6, **k):
        out = hr.out(P) if out is None else out
        parts.append((ap.lock(name, P, out, [r(w) * t for t in taper], [r(th) * t for t in (0.45, 0.8, 1.0, 1.0, 1.0, 0.95, 0.8, 0.5, 0.0)], M[mat], kind=kind, ring_z=ring_z, across=across, **k), bone))

    # behind: parted down the middle and drawn up to the buns
    for sx, s in ((-1, "R"), (1, "L")):
        bun = (BUN[0] * sx, BUN[1])
        S = [(-176, 64, 0.215), (-174, 40, 0.240), (-174, 17, 0.250), (-175, -6, 0.245), (178, -27, 0.230), (158, -40, 0.215), (136, -44, 0.200), (113, -42, 0.185), (95, -30, 0.165), (76, 4, 0.170), (66, 30, 0.180)]
        for k, (az, el, w) in enumerate(S):
            P = hr.arc((az * sx, el), bun, lift=(-0.034, 0.030), bulge=0.024 if k < 9 else 0.010, n=12)
            add(f"back{s}{k}", P, w, 0.052, k + (sx > 0), taper=(0.62, 0.90, 1.0, 1.04, 1.0, 0.90, 0.76, 0.60, 0.48), ring_z=None, span=(0.92, 0.42))
        for k, (az, long, w) in enumerate(((172, 0.17, 0.150), (150, 0.15, 0.140), (128, 0.13, 0.130))):  # short hair in the nape
            P = hr.path([(az * sx, -14, -0.060), (az * sx, -34, -0.050)], 8, free=[hr.nape(az * sx, -0.045, -0.360), hr.nape(az * sx, -0.075 + 0.02 * k, -0.360 - long)])
            add(f"nape{s}{k}", P, w, 0.045, k + 2 * (sx > 0), ring_z=None)
        for k, (az, el, w) in enumerate(((150, 80, 0.20), (70, 80, 0.20), (52, 62, 0.19))):             # over the crown
            add(f"top{s}{k}", hr.arc((az * sx, el), bun, lift=(0.000, 0.035), bulge=0.020, n=10), w, 0.050, k + 1, taper=(0.35, 0.8, 1.0, 1.0, 1.0, 0.9, 0.75, 0.6, 0.5), ring_z=None, span=(0.92, 0.42))
    # a full fringe in round-ended locks
    F = ((-51, -20, -6, 0.205, 0.004), (51, -20, 6, 0.205, 0.004), (-37, -4, -4, 0.205, 0.016), (37, -4, 4, 0.205, 0.016), (-22, 7, -5, 0.210, 0.030), (23, 7, 5, 0.210, 0.030), (8, 5, 4, 0.200, 0.044), (-7, 9, -5, 0.195, 0.040))
    for k, (az, el, sweep, w, lift) in enumerate(F):
        P = hr.path([(0.30 * az, 84, 0.0), (0.62 * az, 66, lift + 0.012), (0.88 * az, 44, lift + 0.022), (az, 24, lift + 0.016), (az + 0.45 * sweep, 0.45 * (24 + el), lift + 0.006), (az + sweep, el, lift - 0.012)], 16)
        add(f"fringe{k}", P, w, 0.058, k, taper=ROUND)
    # locks before the ears, with a curl at the end
    for sx, s in ((-1, "R"), (1, "L")):
        P = hr.path([(48 * sx, 74, 0.0), (66 * sx, 44, 0.026), (72 * sx, 14, 0.020), (72 * sx, -12, 0.016)], 18, free=[(0.462 * sx, -0.200, -0.300), (0.440 * sx, -0.235, -0.480), (0.400 * sx, -0.250, -0.620), (0.445 * sx, -0.285, -0.705)])
        n = bc.spring(f"hairSide{s}", [hr.at(0.490 * sx, -0.130, -0.10), hr.at(0.462 * sx, -0.200, -0.300), hr.at(0.420 * sx, -0.245, -0.690)], "head")
        add(f"side{s}", P, 0.165, 0.060, 1 + (sx > 0), bone=n, out=np.array([(0.9 * sx, -0.75, 0.1)] * len(P)), taper=(0.4, 0.85, 1.0, 1.0, 1.0, 0.92, 0.75, 0.45, 0.0))
    # one curl standing up at the crown
    P = ip.smooth([hr.at(*p) for p in ((0.0, 0.03, 0.520), (0.02, 0.02, 0.660), (0.10, 0.00, 0.745), (0.185, -0.010, 0.705), (0.180, -0.015, 0.630), (0.135, -0.015, 0.640))], 16)
    add("ahoge", P, 0.075, 0.045, 2, out=np.array([(0.2, -1.0, 0.1)] * len(P)), taper=(0.8, 1.0, 1.05, 1.0, 0.9, 0.75, 0.5, 0.3, 0.0), ring_z=None, across=4)
    q, d = hr.on(33, 33, 0.085), np.array([0.42, -0.80, 0.42])
    parts += cp.strawberry("pin", q, 0.0195, M, axis=(0.25, -0.35, 1.0), bone="head", tris=420, pips=4)
    for k, (x, z) in enumerate(((-0.036, -0.012), (0.034, 0.002))):  # two pearls of sugar beside it
        o = sdf.mesh(f"pearl{k}", sdf.ball(q + (x, 0.006 + 0.10 * abs(x), z), 0.0082), q + (x, 0.006, z) - np.array([0.012] * 3), q + (x, 0.012, z) + np.array([0.012] * 3), 0.0028, M["cream"], tris=120)
        parts.append((o, "head"))
    return parts + buns(head, hr, M, add)


def buns(head, hr, M, add):
    """Two coils like whipped cream, a bow under each, and the tails falling from them."""
    h, parts = head.h, []
    for sx, s in ((-1, "R"), (1, "L")):
        b = hr.on(BUN[0] * sx, BUN[1], -0.03)
        d = Vector((0.62 * sx, 0.12, 0.78)).normalized()
        parts.append((cp.swirl(f"bun{s}", b, 0.205 * h, 0.330 * h, M["hair"], turns=2.3, ribs=5, twist=3.0 * sx, axis=d, thick=0.092 * h, uv=True, n=70, ring=12), "head"))
        root = Vector(b) + Vector((0.030 * sx, 0.004, -0.012))
        lead = [root, hr.at(0.660 * sx, 0.150, 0.170), hr.at(0.790 * sx, 0.170, -0.120), hr.at(0.800 * sx, 0.165, -0.470), hr.at(0.745 * sx, 0.150, -0.790), hr.at(0.800 * sx, 0.120, -1.010)]
        name = bc.spring(f"hairTwin{s}", ip.smooth(lead, 5), "head")
        L = ip.smooth(lead, 30)
        t = np.linspace(0, 1, 31)
        for k, (dx, dy, end, w, ph) in enumerate(((0.045, -0.055, 1.0, 0.215, 0.0), (-0.060, -0.045, 0.90, 0.200, 1.2), (0.105, 0.020, 0.93, 0.205, 2.1), (-0.020, 0.075, 0.97, 0.215, 3.2), (-0.090, 0.030, 0.80, 0.180, 4.0), (0.060, 0.085, 0.86, 0.180, 5.0))):
            m = int(round(30 * end))
            open_ = np.interp(t[: m + 1], [0, 0.10, 0.45, 0.80, 1.0], [0.45, 0.55, 1.15, 0.95, 0.70])
            wave = 0.030 * h * np.sin(2 * math.pi * 1.15 * t[: m + 1] + ph)
            P = L[: m + 1] + np.stack([(dx * h * open_) * sx + wave * sx, dy * h * open_ + 0.4 * wave, 0 * wave], axis=1)
            curl = step(t[: m + 1] / t[m], 0.80, 1.0)                                # the ends turn out and up
            P += np.stack([0.11 * h * curl * sx * (1 if dx > 0 else -0.6), -0.02 * h * curl, 0.06 * h * curl ** 2], axis=1)
            out = np.array([((dx + 0.05) * 9 * sx, dy * 9 - 0.15, 0.1)] * (m + 1))
            add(f"twin{s}{k}", P, w, 0.080, k, bone=name, mat="twin", out=out, taper=(0.45, 0.80, 1.0, 1.06, 1.05, 0.95, 0.75, 0.42, 0.0), ring_z=hr.at(0, 0, 0.02 - 0.03 * k)[2], across=5)
        parts += cp.bow(f"hairbow{s}", hr.at(0.665 * sx, -0.135, 0.235), 0.084, (0.30 * sx, -1.0, 0.20), M["mint"], M["mint_dark"], up=(-0.30 * sx, 0.1, 1.0), tris=1000)
    return parts


# ---- body -------------------------------------------------------------------------------------------------------------------------------------
def figure(J):
    """A bell of a body, soft arms, legs that taper a little."""
    torso = blend(0.026, egg((0, 0.002, 0.455), (0.062, 0.050, 0.058)), egg((0, 0.0, 0.392), (0.057, 0.048, 0.058)), egg((0, 0.004, 0.318), (0.078, 0.066, 0.052)),
                  mirrored(tube([(0.014, 0.005, 0.500, 0.018), (0.046, 0.003, 0.486, 0.024)])))

    def arm(s, sx):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        d = (wr - el) / np.linalg.norm(wr - el)
        return tube([(*sh, 0.0290), (*(sh + 0.5 * (el - sh)), 0.0270), (*el, 0.0250), (*(el + 0.55 * (wr - el)), 0.0230), (*(wr + d * 0.004), 0.0170)])

    def leg(s, sx):
        x = lambda v: v * sx                                                          # noqa: E731
        return tube([(x(0.045), 0.004, 0.290, 0.0450), (x(0.050), 0.0, 0.225, 0.0415), (x(0.054), -0.003, 0.165, 0.0370), (x(0.056), 0.002, 0.110, 0.0345), (x(0.058), 0.005, 0.055, 0.0300)])
    return cp.ChibiFigure(J, torso, arm, leg)


# ---- pictures ---------------------------------------------------------------------------------------------------------------------------------
def heart(d, X, Y, x, y, w, h, fill=255):
    t = np.linspace(0, 2 * math.pi, 40)
    d.polygon([(X(x + w * 16 * math.sin(a) ** 3 / 32), Y(y + h * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a) + 2) / 30)) for a in t], fill=fill)


def skirt_sheet(n=2048, m=512, count=22):
    """Pink pleats: a ground that deepens downward, a cream line, a row of hearts between two rows of dots."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    p.lay(0.55 * (1 - step(W, 0.0, 0.7)), "#E8658F")
    p.lay(np.clip((0.018 - np.abs(W - 0.085)) * m / 2, 0, 1), "#FFF4E4")
    p.lay(np.clip((0.006 - np.abs(W - 0.150)) * m / 2, 0, 1), "#FFF4E4")
    p.draw(lambda d, X, Y: [heart(d, X, Y, (i + 0.42) / count, 0.265, 0.016, 0.110) for i in range(count)], "#FFF4E4")
    p.a[-1, 0] = 0
    return p


def lace_sheet(n=2048, m=512, count=44):
    """White lace: a row of eyelets along the scallops."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    p.lay(0.30 * step(W, 0.35, 0.9), "#F2A9C4")
    p.draw(lambda d, X, Y: [d.ellipse([X((i + 0.5) / count - 0.0032), Y(0.155 + 0.026), X((i + 0.5) / count + 0.0032), Y(0.155 - 0.026)], fill=255) for i in range(count)], "#F7B7CF")
    p.lay(0.8 * np.clip((0.008 - np.abs(W - 0.275)) * m / 2, 0, 1), "#F7B7CF")
    p.a[-1, 0] = 0
    return p


def stocking_sheet(n=512, m=1024):
    """Candy stripes round a leg: v from the ankle to the thigh."""
    p = ap.Picture(n, m)
    U, W = p.grid()
    for i in range(5):
        p.lay(np.clip((0.034 - np.abs(W - (0.28 + 0.145 * i))) * m / 2, 0, 1), "#F792B6")
    p.a[-1, 0] = 0
    return p


# ---- clothes -----------------------------------------------------------------------------------------------------------------------------------
def dress(J, fig, M):
    """The bodice with its collar, the puffed sleeves, and what hangs from the waist."""
    parts, BOX = [], lambda x, y, z0, z1: ((-x, -y, z0), (x, y, z1))                 # noqa: E731
    top = grow(fig.torso, 0.0055)
    parts.append((fig.shell("bodice", top, BOX(0.13, 0.10, 0.36, 0.53), M["pink"], keep=lambda P: (P[:, 2] > 0.372) & (P[:, 2] < 0.522) & (np.abs(P[:, 0]) < 0.080), step_mm=4.5, tris=1200), "skinned"))

    def on(obj):
        fig.skin(obj)
        return (obj, "skinned")
    # a cream front with chocolate buttons
    path = [sdf.cast(top, [(0.0, -0.3, z)], (0, 1, 0))[0][0] for z in np.linspace(0.500, 0.392, 9)]
    parts.append(on(ip.band("bib", top, path, [0.050, 0.046, 0.040, 0.036, 0.034], M["cream"], lift=0.0010, thick=0.0025, across=6)))
    for k, z in enumerate((0.447, 0.424, 0.402)):
        q = sdf.cast(top, [(0.0, -0.3, z)], (0, 1, 0))[0][0]
        parts.append(on(cp.turned(f"button{k}", [(0.0, 0.0062), (0.0030, 0.0062), (0.0044, 0.0046), (0.0036, 0.0030), (0.0034, 0.0002)], q + (0, -0.0020, 0), M["choco"], (0, -1, 0), n=14)))
    # collar: a mint cape-let with a lace edge
    def collar(P):
        cone_ = np.hypot(P[:, 0] / 1.16, (P[:, 1] - 0.004)) - (0.036 + 1.02 * (0.522 - P[:, 2]))
        return np.maximum(cone_, -(P[:, 2] - 0.430))
    under = grow(blend(0.02, fig.torso, *fig.arms.values()), 0.010)
    cape = lambda P: sdf.smin(under(P), collar(P) + 0.004, 0.020)                    # noqa: E731
    ring = lambda P: np.arctan2(P[:, 0], -P[:, 1])                                   # noqa: E731
    low = lambda a: 0.470 + 0.006 * np.cos(2 * a) - 0.012 * np.exp(-((np.abs(a) - 0.50) / 0.34) ** 2) + 0.010 * np.exp(-(a / 0.22) ** 2)       # noqa: E731
    parts.append((fig.shell("collar", cape, BOX(0.17, 0.13, 0.43, 0.535), M["mint"], keep=lambda P: (P[:, 2] > low(ring(P))) & (np.hypot(P[:, 0], P[:, 1] - 0.005) > 0.0385), step_mm=4.0, tris=1300, wall=0.004), "skinned"))
    A = np.linspace(-math.pi, math.pi, 97)
    edge = np.array([sdf.cast(cape, [np.array([0.4 * math.sin(a), -0.4 * math.cos(a), low(np.array([a]))[0] + 0.001])], (-math.sin(a), math.cos(a), 0), reach=0.5)[0][0] for a in A])
    parts.append(on(cp.scallops("collar_lace", cape, edge, 0.0072, M["white"], lift=-0.0015)))
    parts.append(on(ip.band("collar_line", cape, edge + (0, 0, 0.0110), 0.0034, M["white"], lift=0.0006, thick=0.0012, across=2, closed=True)))
    o = bc.torus("neckband", (0, 0.005, 0.5225), 0.0385, 0.0062, M["white"], seg=ip.fewer(40, 18), mseg=ip.fewer(8, 5))
    ip.paint_at(o, np.zeros((len(o.data.vertices), 2)))
    parts.append(on(o))
    return parts, top, cape


def sleeves(J, fig, M):
    """Puffs gathered into a mint band, with a frill below it."""
    parts = []
    for s, sx in (("L", 1), ("R", -1)):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        d = (el - sh) / np.linalg.norm(el - sh)
        c = sh + d * 0.034
        x = np.cross(d, (0, 1, 0))
        x /= np.linalg.norm(x)
        y = np.cross(d, x)

        def puff(P, c=c, d=d, x=x, y=y):
            q = P - c
            t, a = q @ d, np.arctan2(q @ y, q @ x)
            r = np.linalg.norm(q - t[:, None] * d, axis=1)
            fold = 0.0016 * np.cos(11 * a) * step(np.abs(t), 0.006, 0.034)
            return egg((0, 0, 0), (0.0435, 0.0435, 0.0400))(np.stack([r, 0 * r, t], axis=1)) + fold
        lo, hi = c - 0.06, c + 0.06
        parts.append((fig.shell(f"puff{s}", puff, (lo, hi), M["pink"], keep=lambda P, c=c, d=d: (P - c) @ d < 0.034, step_mm=3.8, tris=1100, hand=False), "skinned"))
        rot = Vector(d).to_track_quat("Z", "Y").to_matrix()
        o = cp.put(bc.torus(f"puff_band{s}", (0, 0, 0), 0.0290, 0.0058, M["mint"], seg=ip.fewer(28, 14), mseg=ip.fewer(8, 5)), c + d * 0.0345, rot)
        parts.append((fig.skin(o, hand=False), "skinned"))
        f = cp.turned(f"frill{s}", [(0.0, 0.028), (0.006, 0.034), (0.013, 0.0395), (0.0155, 0.0400), (0.014, 0.0370), (0.006, 0.0315), (0.0, 0.026)], c + d * 0.036, M["white"], tuple(d), n=48, wave=lambda a, i: 0.0022 * math.cos(12 * a) * min(1.0, i / 2) * (1 if i < 5 else 0.6), sharp=180)
        parts.append((fig.skin(f, hand=False), "skinned"))
        parts.append((fig.shell(f"arm{s}", fig.arms[s], (np.minimum(el, wr) - 0.05, np.maximum(c, el) + 0.05), M["skin"], keep=lambda P, c=c, d=d, el=el, wr=wr: ((P - c) @ d > 0.030) & ((P - el) @ ((wr - el) / np.linalg.norm(wr - el)) < 0.062), step_mm=4.0, tris=560, hand=False), "skinned"))
        # glove cuffs
        e = (wr - el) / np.linalg.norm(wr - el)
        g = cp.turned(f"cuff{s}", [(-0.036, 0.0215), (-0.035, 0.0300), (-0.029, 0.0325), (-0.022, 0.0290), (-0.018, 0.0225), (-0.004, 0.0192), (0.004, 0.0165)], wr, M["white"], tuple(e), n=36, wave=lambda a, i: 0.0018 * math.cos(9 * a) if i in (1, 2) else 0.0, sharp=180)
        parts.append((fig.skin(g, hand=True), "skinned"))
        o = cp.put(bc.torus(f"cuff_ring{s}", (0, 0, 0), 0.0222, 0.0038, M["mint"], seg=ip.fewer(24, 12), mseg=ip.fewer(7, 5)), wr - e * 0.017, Vector(e).to_track_quat("Z", "Y").to_matrix())
        parts.append((fig.skin(o, hand=False), "skinned"))
    return parts


WAIST = 0.392


def skirts(J, fig, M):
    ip.painted([M["skirt"]], skirt_sheet())
    ip.painted([M["white"]], lace_sheet())
    ip.painted([M["icing"]], cp.sprinkles_sheet(("#F0507A", "#4FCBA8", "#F7B733", "#9A6CE0", "#4FB2EA"), 0.80, 0.150, count=95, clear=0.34, base="#E3BFA6"))
    n = 12
    chains = bc.radial_springs("skirt", WAIST - 0.022, 0.205, 0.082, 0.182, n=n, segs=3, parent="hips", yscale=0.92)
    legs_ = grow(fig.lower, 0.004)
    lace = ap.pleated("petticoat", M["white"], M["white"], WAIST, 0.050, 0.200, 0.176, lambda d: 0.170 + 0.0075 * abs(math.cos(math.radians(d * 12))), yscale=0.92, pleats=30, amp=0.007, rows=8, under=legs_, flare=0.72, wall=0.0022, start=90.0)
    pink = ap.pleated("skirt", M["skirt"], M["cream"], WAIST + 0.002, 0.056, 0.200, 0.188, lambda d: 0.196, yscale=0.92, pleats=22, amp=0.012, rows=9, under=legs_, flare=0.68, wall=0.0030, clear=0.008, start=90.0)
    rng = np.random.default_rng(2)
    drops = [(2 * math.pi * (i + rng.uniform(-0.22, 0.22)) / 13, rng.uniform(0.020, 0.050), rng.uniform(0.135, 0.175)) for i in range(13)]

    def coat(a, k):
        """Icing: thick, running down the pleats in drops of unlike length."""
        dz = 0.0
        for c, long, w in drops:
            q = (a - c + math.pi) % (2 * math.pi) - math.pi
            dz = max(dz, long * math.sqrt(max(0.0, 1 - (q / w) ** 2)) if abs(q) < w else 0.0)
        hem = 0.290 - dz
        z = WAIST + 0.004 + (hem - WAIST - 0.004) * k
        t = max(0.0, (WAIST + 0.002 - z) / (WAIST + 0.002 - 0.200))
        r = 0.056 + (0.188 - 0.056) * t ** 0.68 + 0.0085 + 0.003 * math.sin(math.pi * min(1, k))
        return (r * math.cos(a), r * math.sin(a) * 0.92, z)
    ice = cp.icing("icing", M["icing"], coat, None, cols=156, rows=9, wall=0.0060)
    lace["texel"] = 1.1
    pink["texel"] = ice["texel"] = 1.5
    parts = [(lace, chains), (pink, chains), (ice, chains)]
    # waistband and the bows
    band = cp.turned("waistband", [(-0.010, 0.0600), (-0.011, 0.0655), (-0.004, 0.0672), (0.004, 0.0668), (0.011, 0.0640), (0.011, 0.0585)], (0, 0, WAIST + 0.004), M["mint"], n=36, sharp=60)
    for v in band.data.vertices:
        v.co.y *= 0.90
    parts.append((fig.skin(band), "skinned"))
    parts += cp.bow("sash", (0, 0.086, WAIST + 0.010), 0.108, (0, 1, 0.16), M["mint"], M["mint_dark"], tris=1500, fat=0.95, droop=0.16, bone="hips")
    for sx, s in ((-1, "R"), (1, "L")):                      # its long ends
        P = ip.smooth([(0.012 * sx, 0.092, WAIST), (0.040 * sx, 0.140, WAIST - 0.036), (0.066 * sx, 0.196, WAIST - 0.108), (0.082 * sx, 0.222, WAIST - 0.200), (0.098 * sx, 0.232, WAIST - 0.262)], 14)
        nm = bc.spring(f"clothSash{s}", ip.smooth(P, 4), "hips")
        parts.append((ap.tape(f"sash_end{s}", P, (0.95, 0.10 * sx, 0.10 * sx), [0.030, 0.044, 0.052, 0.056, 0.060], M["mint"], thick=0.0035, rim=M["white"], across=4, end=0.022, crown=0.005, up=(0, 1.0, 0.3)), nm))
    # a strawberry in front, set in cream
    q = np.array([0.0, -0.066, WAIST + 0.002])
    parts.append((cp.turned("brooch", [(0.0, 0.0215), (0.006, 0.0215), (0.0105, 0.0165), (0.011, 0.0005)], q, M["cream"], (0, -1, 0), n=40, wave=lambda a, i: 0.0016 * math.cos(10 * a) if i < 3 else 0, sharp=180), "hips"))
    parts += cp.strawberry("berry", q + (0, -0.0150, -0.0005), 0.0145, M, axis=(0, -0.30, 1.0), bone="hips", tris=420)
    return parts


def chest_bow(J, fig, cape, M):
    q = sdf.cast(cape, [(0.0, -0.3, 0.492)], (0, 1, 0))[0][0]
    parts = cp.bow("tie", q + (0, -0.006, 0), 0.046, (0, -1, 0.30), M["red"], M["cream"], tris=900, bone="chest", fat=0.9)
    for sx in (-1, 1):
        P = ip.smooth([(0.004 * sx, q[1] - 0.004, 0.486), (0.012 * sx, q[1] - 0.010, 0.466), (0.020 * sx, q[1] - 0.010, 0.440)], 8)
        parts.append((ap.tape(f"tie_end{sx}", P, (1, 0, 0.25 * sx), [0.010, 0.016, 0.020], M["red"], thick=0.0025, across=2, end=0.007), "chest"))
    return parts


# ---- legs ---------------------------------------------------------------------------------------------------------------------------------------
def legs(J, fig, M):
    ip.painted([M["stocking"]], stocking_sheet())
    parts = []
    for s, sx in (("L", 1), ("R", -1)):
        leg = grow(fig.legs[s], 0.0015)
        o = fig.shell(f"stocking{s}", leg, ((min(0, 0.13 * sx), -0.07, 0.03), (max(0, 0.13 * sx), 0.07, 0.33)), M["stocking"], keep=lambda P: (P[:, 2] > 0.045) & (P[:, 2] < 0.300), step_mm=4.5, tris=1100)
        P = sdf.points(o)
        ip.paint_at(o, np.stack([np.full(len(P), 0.5), np.clip((P[:, 2] - 0.045) / 0.255, 0.004, 0.996)], axis=1))
        parts.append((o, "skinned"))
        parts += shoe(J, fig, s, sx, M)
    return parts


def shoe(J, fig, s, sx, M):
    """A round-toed red shoe with a strap and a heart on it."""
    a = V(J[f"ankle.{s}"])
    x0, out = 0.060 * sx, []
    last = blend(0.022, egg((x0, -0.040, 0.026), (0.0385, 0.0470, 0.0290)), egg((x0, 0.012, 0.030), (0.0340, 0.0350, 0.0330)), cone((a[0], 0.006, 0.040), (a[0], 0.006, 0.058), 0.0330, 0.0330))
    solid = lambda P: np.maximum(last(P), 0.0095 - P[:, 2])                          # noqa: E731
    mouth = lambda P: P[:, 2] < 0.0505 - 0.55 * np.clip(-P[:, 1] - 0.010, 0, 0.032)  # noqa: E731
    box = ((x0 - 0.06, -0.11, 0.0), (x0 + 0.06, 0.07, 0.08))
    sock = grow(last, -0.0030)
    out.append((fig.shell(f"shoe{s}", solid, box, M["red"], keep=lambda P: mouth(P) & (P[:, 2] > 0.0098), step_mm=3.6, tris=1300, wall=0.003), "skinned"))
    out.append((fig.shell(f"instep{s}", sock, box, M["stocking"], keep=lambda P: P[:, 2] > 0.022, step_mm=4.5, tris=420), "skinned"))
    ip.paint_at(out[-1][0], np.full((len(out[-1][0].data.vertices), 2), (0.5, 0.05)))
    out.append((fig.skin(cp.slab(f"sole{s}", last, 0.0, 0.0125, (x0, -0.018), M["cream"], grow=0.0024)), "skinned"))
    rim = []
    for g in np.linspace(-math.pi / 2, 1.5 * math.pi, 41):  # the edge of the opening
        d = np.array([math.cos(g), math.sin(g), 0.0])
        lo, hi = 0.0, 0.06
        for _ in range(24):
            m = 0.5 * (lo + hi)
            q = np.array([[a[0], -0.004, 0.0]]) + d * m
            q[0, 2] = 0.0505 - 0.55 * np.clip(-q[0, 1] - 0.010, 0, 0.032)
            lo, hi = (m, hi) if solid(q)[0] < 0 else (lo, m)
        rim.append(q[0])
    out.append((fig.skin(ip.band(f"shoe_rim{s}", solid, rim, 0.0050, M["deep"], lift=0.0005, thick=0.0022, across=2, closed=True)), "skinned"))
    strap = [sdf.cast(grow(last, 0.0005), [np.array([x0 + 0.08 * math.cos(g), -0.0185, 0.030 + 0.08 * math.sin(g)])], (-math.cos(g), 0, -math.sin(g)), reach=0.1)[0][0] for g in np.linspace(math.radians(-6), math.radians(186), 15)]
    out.append((fig.skin(ip.band(f"strap{s}", last, strap, 0.0105, M["red"], lift=0.0010, thick=0.0030, across=3)), "skinned"))
    q = sdf.cast(last, [np.array([x0, -0.066, 0.12])], (0, 0.10, -1), reach=0.12)[0][0]
    out += [(o, f"foot.{s}") for o, _ in cp.bow(f"shoe_bow{s}", q + (0, -0.001, 0.003), 0.0190, (0, -1.0, 0.75), M["mint"], M["cream"], tris=360, fat=1.1)]
    return out


# ---- staff ----------------------------------------------------------------------------------------------------------------------------------------
GRIP = Vector((-0.2560, -0.1000, 0.4180))
UP = Vector((-0.20, -0.20, 1.0)).normalized()
STAFF = (0.285, 0.330)          # how far it reaches below and above the hand


def staff(M):
    """A stick of twisted candy, wrapped with a ribbon; on it a macaron, a crown of cream and a strawberry."""
    parts, at = [], lambda q: GRIP + UP * q                                          # noqa: E731
    R = UP.to_track_quat("Z", "Y").to_matrix()
    add = lambda o: parts.append((o, "staff"))                                       # noqa: E731
    lo, hi = -STAFF[0], STAFF[1]
    n, m = ip.fewer(120, 44), ip.fewer(16, 8)                # twisted in relief: four red ropes, four white
    rows, turns = [], 7.0
    for i in range(n + 1):
        z = lo + (hi - lo) * i / n
        q = 0.0082 * min(1.0, math.sqrt(max(0.0, 1 - max(0.0, (lo + 0.008 - z) / 0.008) ** 2)) + 0.02)
        g = 2 * math.pi * turns * i / n
        rows.append([(q * (1 + 0.10 * abs(math.sin(2 * (2 * math.pi * j / m)))) * math.cos(2 * math.pi * j / m + g), q * (1 + 0.10 * abs(math.sin(2 * (2 * math.pi * j / m)))) * math.sin(2 * math.pi * j / m + g), z) for j in range(m)])
    o = cp.put(ip.grid_mesh("cane", rows, M["cane"], closed=True), GRIP, R)
    if sum((f.center - GRIP - UP * (f.center - GRIP).dot(UP)).dot(f.normal) for f in o.data.polygons) < 0:
        o.data.flip_normals()
    o.data.materials.append(M["cane_red"])
    for k, f in enumerate(o.data.polygons):
        f.material_index = 1 if (k % m) * 4 // m % 2 == 0 else 0
    add(o)
    add(sdf.mesh("cane_foot", sdf.ball(at(lo), 0.0150), at(lo) - Vector((0.02,) * 3), at(lo) + Vector((0.02,) * 3), 0.0035, M["pink"], tris=260))
    add(cp.put(bc.torus("cane_foot_ring", (0, 0, 0), 0.0105, 0.0040, M["gold"], seg=20, mseg=7), at(lo + 0.0165), R))
    # the head
    for q, r1, r2, mt in ((hi - 0.052, 0.0110, 0.0046, "gold"), (hi - 0.030, 0.0125, 0.0058, "mint"), (hi - 0.010, 0.0110, 0.0046, "gold")):
        add(cp.put(bc.torus(f"collar{q:.3f}", (0, 0, 0), r1, r2, M[mt], seg=ip.fewer(22, 12), mseg=ip.fewer(8, 5)), at(q), R))
    r = 0.0500
    parts.extend(cp.macaron("macaron", at(hi + 0.028), r, M, axis=tuple(UP), bone="staff", shell="pink", fill="cream"))
    add(cp.swirl("dollop", at(hi + 0.056), 0.0400, 0.056, M["cream"], turns=1.9, ribs=6, thick=0.0165, twist=6.0, axis=tuple(UP), n=60, ring=14))
    parts.extend(cp.strawberry("staff_berry", at(hi + 0.112), 0.0270, M, axis=tuple(UP), bone="staff", tris=800, pips=6))
    # two little wings of sugar and a bow with ends
    front = Vector((0, -1, 0)) - UP * Vector((0, -1, 0)).dot(UP)
    for sx in (-1, 1):
        side = UP.cross(front).normalized() * sx
        for k, (ln, rise, w) in enumerate(((0.066, 0.052, 0.022), (0.056, 0.026, 0.019), (0.042, 0.004, 0.016))):
            a = np.array(at(hi - 0.028)) + np.array(side) * 0.010
            P = ip.smooth([a, a + np.array(side) * ln * 0.55 + np.array(UP) * rise * 0.35, a + np.array(side) * ln + np.array(UP) * rise], 9)
            add(ip.clump(f"wing{sx}{k}", P, np.array([tuple(front)] * len(P)), [w * 0.5, w * 0.95, w * 1.1, w, w * 0.72, w * 0.1], [0.0055, 0.0075, 0.0075, 0.0065, 0.0045, 0.001], M["white"], across=5))
    parts.extend(cp.bow("staff_bow", at(hi - 0.032) + front * 0.013, 0.036, tuple(front), M["red"], M["gold"], up=tuple(UP), tris=700, bone="staff"))
    bc.EXTRA_BONES["staff"] = (GRIP, GRIP + UP * 0.08, "hand.R")
    return parts


def hands(J, M):
    r = ip.fist("handR", J["wrist.R"], GRIP, UP, -1, M["white"], r=0.0086, size=0.80, step_mm=2.7, tris=1100)
    w, e = V(J["wrist.L"]), V(J["elbow.L"])
    l = cp.paw("handL", w, (w - e) + np.array([0.01, 0, -0.03]), (-0.25, -1.0, 0.0), (-1.0, 0.25, -0.35), M["white"], k=1.16)
    for o in (r, l):
        ip.paint_at(o, np.zeros((len(o.data.vertices), 2)))
    return [(r, "hand.R"), (l, "hand.L")]


def costume(J, fig, M):
    parts, top, cape = dress(J, fig, M)
    return parts + sleeves(J, fig, M) + skirts(J, fig, M) + chest_bow(J, fig, cape, M) + legs(J, fig, M) + staff(M) + hands(J, M)


def everything():
    M, J = mats(), rig()
    fig = figure(J)
    head, p = head_parts(M)
    return J, M, fig, p + hair(head, M) + costume(J, fig, M)


# ---- clips -----------------------------------------------------------------------------------------------------------------------------------------
WRIST_R = Vector((-0.212, -0.046, 0.420))


def take(arm, f, point=GRIP, up=UP, pole=(-0.5, 0.8, -0.3), frame="chest", roll=0.0):
    ap.take(arm, "R", (WRIST_R, GRIP, UP), f, point, up, pole, frame=frame, roll=roll)


def idle_keys(arm):
    """A little sway from foot to foot, the staff nodding with it."""
    P = arm.pose.bones
    for f, k, s in ((1, 0.0, 0.0), (16, 0.7, 1.0), (31, 0.0, 0.0), (46, 0.7, -1.0), (61, 0.0, 0.0)):
        key_loc(P["hips"], f, (0.004 * s, -0.004 * k, 0))
        key_rot(P["hips"], f, z=-1.6 * s)
        key_rot(P["spine"], f, z=1.2 * s, x=1.0 * k)
        key_rot(P["chest"], f, x=-2.0 * k, z=1.2 * s)
        key_rot(P["head"], f, x=1.5 * k, z=3.2 * s + 1.0, y=1.5 * s)
        for q, sx in (("L", 1), ("R", -1)):
            key_rot(P[f"thigh.{q}"], f, z=1.6 * s)
        key_rot(P["upper_arm.L"], f, x=4 * k, z=-38 + 3 * s)
        key_rot(P["forearm.L"], f, x=-10 - 3 * k, z=-6)
        key_rot(P["hand.L"], f, z=-22 - 5 * s)
        take(arm, f, GRIP + Vector((0, 0, 0.004 * k)), UP + Vector((0.02 * s, -0.03 * k, 0)))


def walk_keys(arm):
    bc.walk_keys(arm)
    ip.still(arm, "R")
    P = arm.pose.bones
    for f, ph in bc._cycle(24):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["head"], f, y=-5 * s, z=3.0 * s, x=-1)
        key_rot(P["upper_arm.L"], f, x=24 * s, z=-16)
        take(arm, f, GRIP + Vector((0, -0.014 * s, 0.006 * c)), UP + Vector((0, -0.10 - 0.10 * s, 0)))


def run_keys(arm):
    """The staff held low and level beside her, its head in front."""
    bc.run_keys(arm)
    ip.still(arm, "R")
    P = arm.pose.bones
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        key_rot(P["upper_arm.L"], f, x=34 * s, z=-30)
        key_rot(P["forearm.L"], f, x=-55)
        take(arm, f, (-0.226, -0.052 + 0.026 * s, 0.392 + 0.006 * c), (-0.30, -0.80, 0.50 + 0.05 * s), pole=(-0.6, 0.8, 0.1))


def jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "R")
    for f, p, up in ((1, GRIP, UP), (9, (-0.226, -0.040, 0.380), (-0.35, -0.55, 0.75)), (13, (-0.262, -0.075, 0.500), (-0.42, -0.25, 1.0)), (19, (-0.268, -0.080, 0.520), (-0.50, -0.25, 1.0)),
                     (26, (-0.262, -0.080, 0.480), (-0.40, -0.30, 1.0)), (30, (-0.240, -0.070, 0.400), (-0.30, -0.45, 0.90)), (40, GRIP, UP)):
        take(arm, f, p, up)


def wave_keys(arm):
    bc.wave_keys(arm, side="L")
    ip.still(arm, "R")
    for f in (1, 8, 14, 20, 26, 32, 40):
        take(arm, f)


def hit_keys(arm):
    cp.hit_keys(arm)
    ip.still(arm, "R")
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        take(arm, f, GRIP.lerp(Vector((-0.215, -0.125, 0.452)), k), UP.lerp(Vector((-0.32, 0.10, 1.0)), k))


@bc.hit(20)  # the staff's head passes the front for the second time
def twirl_keys(arm):
    """Winds up, then spins on her toes with the staff at arm's length, sugar flying, and lands with a hop."""
    P = arm.pose.bones
    #      frame, turn, crouch, out (how far the staff is swung out), toes
    seq = [(1, 0, 0.0, 0.0, 0.0), (5, 42, 0.8, 0.5, 0.0), (8, 20, 0.3, 1.0, 0.6), (11, -60, 0.0, 1.0, 1.0), (14, -150, 0.0, 1.0, 1.0), (17, -240, 0.0, 1.0, 1.0), (20, -330, 0.0, 1.0, 1.0), (23, -410, 0.0, 1.0, 1.0), (26, -480, 0.1, 0.9, 0.8),
           (29, -540, 0.35, 0.7, 0.3), (33, -640, 0.55, 0.35, 0.0), (36, -710, 0.2, 0.1, 0.0), (40, -720, 0.0, 0.0, 0.0)]
    for f, a, low, out, toes in seq:
        key_loc(P["hips"], f, (0, 0.020 * toes - 0.030 * low, 0))
        key_rot(P["hips"], f, y=a, z=4 * out)
        key_rot(P["spine"], f, y=-8 * out, x=4 * low)
        key_rot(P["chest"], f, y=-10 * out, z=3 * out)
        key_rot(P["head"], f, y=10 * out, x=-5 * out + 4 * low, z=-6 * out)
        key_rot(P["thigh.L"], f, x=-26 * low - 4 * toes)
        key_rot(P["shin.L"], f, x=46 * low + 6 * toes)
        key_rot(P["foot.L"], f, x=-20 * low + 34 * toes)
        key_rot(P["thigh.R"], f, x=-26 * low + 16 * toes, z=6 * toes)
        key_rot(P["shin.R"], f, x=46 * low + 62 * toes)
        key_rot(P["foot.R"], f, x=-20 * low + 30 * toes)
        key_rot(P["upper_arm.L"], f, z=-38 - 42 * out, x=0)
        key_rot(P["forearm.L"], f, x=-10 * (1 - out), z=-6 - 10 * out)
        key_rot(P["hand.L"], f, z=-22 * (1 - out))
        take(arm, f, GRIP.lerp(Vector((-0.270, -0.075, 0.470)), out), UP.lerp(Vector((-0.93, -0.30, 0.26)), out), pole=(-0.3, 0.8, -0.5))


def _tap(arm, seq):
    """frame, turn (+ to her left), lean, crouch, up, staff (hand and way, as her chest sees them), left arm out, right leg lifted behind, knees drawn up"""
    P = arm.pose.bones
    for f, tn, ln, low, up, point, way, out, kick, tuck in seq:
        key_loc(P["hips"], f, (0, up - 0.030 * low, 0))
        key_rot(P["hips"], f, y=0.3 * tn, x=0.2 * ln)
        key_rot(P["spine"], f, y=0.3 * tn, x=0.4 * ln)
        key_rot(P["chest"], f, y=0.4 * tn, x=0.4 * ln)
        key_rot(P["head"], f, y=-0.8 * tn, x=-0.6 * ln)
        key_rot(P["thigh.L"], f, x=-26 * low - 48 * tuck)
        key_rot(P["shin.L"], f, x=46 * low + 66 * tuck)
        key_rot(P["foot.L"], f, x=-20 * low + 20 * tuck + 34 * kick)
        key_rot(P["thigh.R"], f, x=-26 * low - 10 * tuck + 34 * kick, z=5 * kick)
        key_rot(P["shin.R"], f, x=46 * low + 62 * tuck + 30 * kick)
        key_rot(P["foot.R"], f, x=-20 * low + 30 * tuck + 34 * kick)
        key_rot(P["upper_arm.L"], f, z=-38 - 42 * out, x=0)
        key_rot(P["forearm.L"], f, x=-10 * (1 - out), z=-6 - 10 * out)
        key_rot(P["hand.L"], f, z=-22 * (1 - out))
        take(arm, f, *((GRIP, UP) if point is None else (point, way)), pole=(-0.3, 0.8, -0.5))


@bc.hit(13)  # the staff's head comes round to the front
def pirouette_keys(arm):
    """One turn back the other way on the left foot, the other leg out behind, the staff held level."""
    _tap(arm, [(1, 0, 0, 0.0, 0.0, None, None, 0.0, 0.0, 0.0),
               (5, -34, 5, 0.9, 0.0, (-0.262, -0.020, 0.455), (-0.70, 0.45, 0.50), 0.3, 0.0, 0.0),
               (8, -20, 6, 0.5, 0.0, (-0.270, -0.050, 0.465), (-0.88, 0.10, 0.36), 0.8, 0.3, 0.0),
               (11, 10, 8, 0.0, 0.016, (-0.268, -0.085, 0.470), (-0.92, -0.32, 0.20), 1.0, 1.0, 0.0),
               (16, 16, 8, 0.0, 0.018, (-0.262, -0.100, 0.470), (-0.86, -0.48, 0.18), 1.0, 1.0, 0.0),
               (19, 18, 5, 0.4, 0.0, (-0.255, -0.110, 0.455), (-0.70, -0.60, 0.40), 0.8, 0.4, 0.0),
               (24, 8, 2, 0.5, 0.0, (-0.255, -0.105, 0.435), (-0.40, -0.40, 0.82), 0.3, 0.0, 0.0),
               (31, 0, 0, 0.0, 0.0, None, None, 0.0, 0.0, 0.0)])
    bc.spin(arm, 6, 19)


@bc.hit(19)  # the strawberry meets the ground
def bonk_keys(arm):
    """Finisher: way up, once round with her knees tucked, and the staff brought down in front of her like a mallet."""
    _tap(arm, [(1, 0, 0, 0.0, 0.0, None, None, 0.0, 0.0, 0.0),
               (5, -24, 8, 1.1, 0.0, (-0.262, 0.000, 0.450), (-0.42, 0.66, 0.62), 0.3, 0.0, 0.0),
               (9, -34, 4, 1.2, 0.0, (-0.258, 0.030, 0.500), (-0.34, 0.78, 0.52), 0.5, 0.0, 0.0),
               (12, -20, -6, 0.0, 0.130, (-0.250, 0.000, 0.560), (-0.30, 0.50, 0.81), 1.0, 0.0, 0.6),
               (15, -10, -8, 0.0, 0.230, (-0.246, -0.010, 0.580), (-0.24, 0.38, 0.89), 1.0, 0.0, 1.0),
               (17, 8, 8, 0.0, 0.130, (-0.256, -0.120, 0.510), (-0.36, -0.40, 0.84), 0.9, 0.0, 0.7),
               (19, 26, 22, 1.3, 0.0, (-0.180, -0.175, 0.380), (-0.12, -0.95, -0.28), 1.0, 0.0, 0.0),
               (25, 25, 20, 1.2, 0.0, (-0.182, -0.173, 0.384), (-0.12, -0.96, -0.26), 0.9, 0.0, 0.0),
               (31, 10, 7, 0.6, 0.0, (-0.258, -0.110, 0.415), (-0.50, -0.45, 0.74), 0.3, 0.0, 0.0),
               (39, 0, 0, 0.0, 0.0, None, None, 0.0, 0.0, 0.0)])
    bc.spin(arm, 10, 18, -1)


def recipe_pudding():
    R = {"hips": (0.078, 0.066), "spine": (0.064, 0.054), "chest": (0.068, 0.056), "neck": 0.034, "shoulder": 0.030, "elbow": 0.026, "wrist": 0.020, "hip": 0.044, "knee": 0.037, "ankle": 0.031, "toe": 0.028}
    J, M, fig, parts = everything()
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Twirl": twirl_keys, "Combo2": pirouette_keys, "Combo3": bonk_keys}
    return J, R, M, parts, H, clips


STUDY = {"phead": lambda: head_parts(mats())[1], "phair": lambda: (lambda M: (lambda hd: hd[1] + hair(hd[0], M))(head_parts(M)))(mats()), "pall": lambda: everything()[3],
         "pbody": lambda: (lambda J, M: costume(J, figure(J), M))(rig(), mats()), "pstaff": lambda: staff(mats())}
