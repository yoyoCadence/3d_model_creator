"""緋槍・カイ (Kai), flame lancer: the recipe behind `build_anime.py --char kai`."""
from __future__ import annotations

import math

import bmesh
import numpy as np
from mathutils import Vector

import anime_parts as ap
import build_character as bc
import ink_parts as ip
from anime_parts import facing, lathe, lined
from build_character import cyl_between, ellipsoid, key_loc, key_rot, make_mat, mirror_joints, rounded_box, torus  # noqa: F401
from sdf import blend, egg, mirrored, step, tube  # noqa: F401

H = 1.80
EYES = dict(x=0.160, z=-0.062, w=0.100, up=0.053, low=0.035, tilt=0.034, gaze=-0.010, iris=0.057, lash=0.018, wing=0.010, spikes=0, blush_k=0.35,
            brow=[(0.054, 0.040), (0.115, 0.074), (0.190, 0.098), (0.268, 0.078)], brow_w=[0.016, 0.029, 0.024, 0.001],
            blush="#F6D3BE", hatch="#F8DAC6", lid="#DFA48F", nose="#CE8A76", white_shade="#C0B8CC",
            iris_dark="#6B1512", iris_mid="#D9481B", iris_light="#FFC04A", glow="#FFE9A8", pupil="#240708")


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.0, **k})      # noqa: E731
    return dict(
        face=m("face", "#F8DAC6", 0.65), skin=m("skin", "#F8DAC6", 0.65), eye=m("eye", "#FFFFFF", 0.3), lash=m("lash", "#17131C", 0.5), lash_soft=m("lash_soft", "#7A4A48", 0.5),
        crease=m("crease", "#C98570", 0.6), brow=m("brow", "#1C1822", 0.5), mouth=m("mouth", "#8E3F40", 0.5), lip=m("lip", "#E5A590", 0.5), scar=m("scar", "#D08A78", 0.6),
        hair=m("hair", "#2B2734", 0.5), hair_red=m("hair_red", "#B92F38", 0.5), tail=m("tail", "#2B2734", 0.5), hair_in=m("hair_in", "#17141D", 0.6),
        coat=m("coat", "#2E2C3A", 0.7), tails=m("tails", "#2E2C3A", 0.7), crimson=m("crimson", "#B92F38", 0.65), sash=m("sash", "#B92F38", 0.65), dark_red=m("dark_red", "#7E1F2B", 0.7),
        pants=m("pants", "#3D3A49", 0.8), boot=m("boot", "#221F2A", 0.5), sole=m("sole", "#15131A", 0.6), leather=m("leather", "#1D1A24", 0.55), steel=m("steel", "#D5DBE4", 0.3), steel_in=m("steel_in", "#8D92A8", 0.35), dark_steel=m("dark_steel", "#6C7089", 0.4),
        shaft=m("shaft", "#A3222C", 0.45), gold=m("gold", "#DDAE4E", 0.38), flame=m("flame", "#F2541B", 0.3, emit_strength=0.25))


SPEAR_BUTT, SPEAR_TIP = 1.045, 1.105                          # how far the spear reaches below and above the hand


def rig():
    J = mirror_joints({
        "hips": (0, 0, 0.965), "spine": (0, 0, 1.105), "chest": (0, 0, 1.275),
        "neck": (0, 0, 1.462), "head": (0, 0, 1.520), "head_top": (0, 0, 1.785),
        "shoulder.L": (0.160, 0, 1.412), "elbow.L": (0.302, 0.014, 1.152),
        "wrist.L": (0.408, -0.028, 0.920), "hand_end.L": (0.442, -0.044, 0.838),
        "hip.L": (0.088, 0, 0.92), "knee.L": (0.100, -0.015, 0.510),
        "ankle.L": (0.106, 0.016, 0.092), "toe.L": (0.106, -0.115, 0.025),
    })
    # his right arm stands bent, holding the spear upright beside him
    J["elbow.R"], J["wrist.R"], J["hand_end.R"] = Vector((-0.265, 0.075, 1.152)), Vector((-0.368, -0.148, 1.078)), Vector((-0.404, -0.227, 1.054))
    return J


HEAD_C, HEAD_H = (0, -0.012, 1.656), 0.256


def head_parts(M):
    head = ap.AnimeHead(HEAD_C, HEAD_H, (0, 0.022, 1.448), 0.0510, m=1.3)
    ip.painted([M["face"]], ap.face_sheet(EYES))
    p = ap.Picture(1024, 512)
    ap.paint_eye(p, 0, -1, EYES)
    ap.paint_eye(p, 512, 1, EYES)
    ip.painted([M["eye"]], p)
    o = head.skin(M["face"], 1.390, 4.4, tris=5400)
    bm = bmesh.new()                                         # the nape inside the coat, which would come through it when he leans
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < 1.475 and v.co.y > 0.014 for v in f.verts)], context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    o["texel"] = 2.4
    parts = [(ap.face_uv(head, o), "skinned")]
    parts += ap.eyes(head, M, EYES) + [ap.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    parts.append((ip.stroke("mouth", head, [(-0.050, -0.314), (-0.022, -0.321), (0.010, -0.320), (0.040, -0.310), (0.056, -0.298)], [0.003, 0.008, 0.0085, 0.007, 0.002], M["mouth"], off=0.0010), "head"))          # half a smile
    parts.append((ip.stroke("lip", head, [(-0.020, -0.347), (0.002, -0.351), (0.024, -0.346)], [0.001, 0.007, 0.001], M["lip"], off=0.0007, n=10), "head"))
    parts.append((ip.stroke("scar", head, [(-0.236, -0.130), (-0.216, -0.176), (-0.190, -0.216)], [0.001, 0.010, 0.001], M["scar"], off=0.0008, n=10), "head"))
    return head, parts


# ---- hair: spikes swept back, a long tail from the back of the head ----------------------------------------------------------------------
def hair(head, M):
    h, c = head.h, np.array(head.c)
    ip.painted([M["hair"]], ap.strand_sheet("#15121B", "#5A5470", "#4A3440", ring="#7A7496"))
    ip.painted([M["hair_red"]], ap.strand_sheet("#7A1A26", "#DE5448", "#D9483C", ring="#EE8A74", seed=8))
    ip.painted([M["tail"]], ap.strand_sheet("#15121B", "#5A5470", "#CC333C", ring="#7A7496", seed=11))
    at = lambda *p: c + np.array(p) * h                                              # noqa: E731
    r = lambda x: x * h                                                              # noqa: E731
    vol = blend(r(0.12), egg(at(0, 0.075, 0.155), (r(0.385), r(0.450), r(0.405))), egg(at(0, 0.090, -0.080), (r(0.385), r(0.400), r(0.320))))
    scalp = ap.grow(head.face, r(0.030))
    whorl = np.array([0.0, 0.060])
    ring = c[2] + 0.265 * h
    parts = []

    def hairline(P):
        x, y, z = np.abs(P[:, 0] - c[0]) / h, (P[:, 1] - c[1]) / h, (P[:, 2] - c[2]) / h
        return np.where(y < -0.05, z > np.interp(x, [0, 0.20, 0.30, 0.36], [0.270, 0.200, 0.040, -0.05]), np.where(y < 0.16, z > 0.05, z > -0.33))
    parts.append((ap.sdf.mesh("hair_cap", scalp, at(-0.5, -0.55, -0.5), at(0.5, 0.65, 0.62), 0.005, M["hair_in"], keep=hairline, tris=1500), "head"))

    def spike(az, z_leave, long, rise=0.5, lift=0.02, turn=0.0, z0=0.560, n=14):
        """From the whorl down over the head; at height z_leave it goes on for `long` as a point, lifting away from the head by `rise` radians
        and to one side by `turn`. az: degrees from the back."""
        zs = [z for z in (0.47, 0.36, 0.22, 0.06, -0.10) if z > z_leave + 0.08] + [z_leave]
        a = math.radians(az)
        d = np.array([math.sin(a), math.cos(a), 0.0])
        P = [np.array([*(c[:2] + whorl * h), c[2] + z0 * h]) + 0.05 * h * d]
        for z in zs:
            q = ap.sdf.cast(vol, [np.array([c[0], c[1] + 0.07 * h, c[2] + max(z, -0.30) * h]) + d * h], -d, reach=h)[0][0]
            q[2] = c[2] + z * h
            P.append(q + d * h * lift)
        t = P[-1] - P[-2]
        t /= np.linalg.norm(t)
        side = np.cross((0, 0, 1.0), d)
        up = np.cross(side, t)
        up *= np.sign(up @ d + 0.3 * up[2])
        for k, m in ((0.45, 0.35), (1.0, 1.0)):
            g, q = rise * (0.35 + 0.65 * k), turn * k
            P.append(P[len(zs)] + h * long * k * (math.cos(g) * (t * math.cos(q) + side * math.sin(q)) + up * math.sin(g)))
        return ip.smooth(P, n)

    def add(name, P, w, th, kind, bone="head", mat="hair", taper=(0.35, 0.75, 1.0, 1.0, 0.90, 0.62, 0.32, 0.0), ring_z=ring, out=None):
        if out is None:
            o = P - np.array([c[0], c[1] + 0.07 * h, 0])
            out = o * (1, 1, 0) / np.maximum(np.linalg.norm(o[:, :2], axis=1, keepdims=True), 1e-9)
            out = out + np.array([0, 0, 1.0]) * step(P[:, 2], c[2] + 0.30 * h, c[2] + 0.58 * h)[:, None] * 1.6 + np.array([0, 0, 0.35])
        parts.append((ap.lock(name, P, out, [r(w) * t for t in taper], [r(th) * t for t in (0.5, 0.8, 1.0, 1.0, 1.0, 0.8, 0.5, 0.0)], M[mat], kind=kind, ring_z=ring_z), bone))

    rng = np.random.default_rng(12)
    wide = (0.40, 0.80, 1.0, 1.05, 1.0, 0.78, 0.42, 0.0)
    for k in range(9):                                       # nape: close to the neck
        az = -96 + 192 * k / 8
        add(f"nape{k}", spike(az, -0.300 + 0.10 * (abs(az) / 96) ** 2, 0.170 + 0.05 * (k % 2), rise=0.15, lift=-0.040, turn=rng.uniform(-0.2, 0.2)), 0.200, 0.050, k)
    for k in range(9):                                       # the lower spikes
        az = -104 + 208 * k / 8 + rng.uniform(-3, 3)
        add(f"low{k}", spike(az, -0.090 + rng.uniform(-0.03, 0.03), 0.300 + 0.06 * (k % 2), rise=0.42 + 0.20 * (k % 2), lift=0.006 + 0.012 * (k % 2), turn=rng.uniform(0.10, 0.35) * (1 if k % 2 else -1)),
            0.230, 0.075, k + 1, taper=wide, mat="hair_red" if k in (1, 6) else "hair")
    for k in range(8):                                       # the middle ones
        az = -100 + 200 * k / 7 + rng.uniform(-4, 4)
        add(f"mid{k}", spike(az, 0.120 + rng.uniform(-0.03, 0.04), 0.340 + 0.07 * (k % 2), rise=(0.50 + 0.18 * (k % 2)) * (0.45 if abs(az) < 45 else 1.0), lift=0.030 + 0.014 * (k % 2), turn=rng.uniform(0.12, 0.40) * (1 if k % 2 else -1)),
            0.250, 0.080, k + 2, taper=wide)
    for k, (az, zl, ln, rs, tn) in enumerate(((-82, 0.330, 0.380, 0.62, -0.30), (-48, 0.360, 0.400, 0.75, 0.25), (-14, 0.350, 0.430, 0.62, -0.25), (22, 0.360, 0.410, 0.78, 0.30), (56, 0.350, 0.400, 0.64, -0.20), (88, 0.320, 0.370, 0.66, 0.30))):       # crown
        add(f"crown{k}", spike(az, zl, ln, rise=rs, lift=0.056 + 0.010 * (k % 2), turn=tn), 0.260, 0.085, k, taper=wide, mat="hair_red" if k == 1 else "hair")
    # swept up and back from the parting: these hide where the fringe is rooted
    for k, (x, y0, rise_, back, lean, w) in enumerate(((-0.255, -0.110, 0.215, 0.26, -0.27, 0.185), (0.262, -0.100, 0.200, 0.27, 0.28, 0.185), (-0.140, -0.150, 0.270, 0.28, -0.20, 0.190), (0.165, -0.145, 0.285, 0.30, 0.17, 0.185), (0.020, -0.165, 0.250, 0.34, -0.06, 0.195),
                                                       (-0.090, 0.000, 0.250, 0.44, -0.16, 0.200), (0.100, 0.010, 0.225, 0.46, 0.17, 0.200), (0.000, 0.160, 0.170, 0.48, 0.02, 0.210), (-0.215, 0.060, 0.165, 0.42, -0.24, 0.195), (0.220, 0.070, 0.155, 0.42, 0.25, 0.195))):
        lie = lambda q, y: 0.592 - 1.15 * q * q - 0.55 * max(0.0, y - 0.05) ** 2 - 1.0 * min(0.0, y + 0.02) ** 2        # noqa: E731  (how high the hair lies there)
        ys = (y0, y0 + 0.28 * back, y0 + 0.58 * back, y0 + back)
        xs = (x, x + 0.10 * lean, x + 0.45 * lean, x + lean)
        P = ip.smooth([at(xs[0], ys[0], lie(xs[0], ys[0]) - 0.050), at(xs[1], ys[1], lie(xs[1], ys[1]) + 0.030), at(xs[2], ys[2], lie(xs[2], ys[2]) + 0.040 + 0.36 * rise_), at(xs[3], ys[3], lie(xs[3], ys[3]) + 0.030 + rise_)], 14)
        add(f"sweep{k}", P, w, 0.090, k + 1, out=np.array([(1.6 * x, -0.30, 1.0)] * len(P)), taper=(0.35, 0.90, 1.05, 1.0, 0.80, 0.52, 0.26, 0.0), ring_z=None, mat="hair_red" if k == 3 else "hair")

    # fringe: parted a little left of the middle, sharp ends; one long lock between the eyes
    def fringe(x, z_end, lift, sweep=0.0, x0=None, high=0.565):
        x0 = 0.55 * x + 0.02 if x0 is None else x0
        y = lambda q: 1.45 * q * q                                                     # noqa: E731
        pts = [at(0.25 * x0, 0.040, high), at(0.75 * x0, -0.150, high + 0.030), at(0.80 * x + 0.02, -0.360 + y(0.8 * x), 0.440), at(0.98 * x, -0.455 + y(x), 0.250), at(x + 0.45 * sweep, -0.462 + y(x), 0.110), at(x + sweep, -0.448 + y(x + sweep), z_end)]
        P = ip.smooth(pts, 16)
        P = ip.push_out(head.face, P, r(0.045 + lift))
        return ip.smooth(P[::2], 16)
    for k, (x, z, lift, sweep, w, mat) in enumerate(((-0.350, -0.120, 0.004, -0.015, 0.150, "hair"), (0.355, -0.130, 0.004, 0.012, 0.150, "hair"), (-0.262, 0.000, 0.014, -0.050, 0.160, "hair"), (0.285, -0.015, 0.014, 0.045, 0.155, "hair"),
                                                     (-0.155, 0.040, 0.026, -0.060, 0.155, "hair"), (0.190, 0.045, 0.024, 0.065, 0.150, "hair_red"), (0.075, 0.020, 0.032, 0.050, 0.140, "hair"), (-0.030, -0.095, 0.040, -0.012, 0.130, "hair"))):
        P = fringe(x, z, lift, sweep)
        n = np.array([(1.1 * (p[0] - c[0]) / h, -1.0, 2.2 * max(0.0, (p[2] - c[2]) / h - 0.25)) for p in P])
        add(f"fringe{k}", P, w, 0.056, k, mat=mat, out=n, taper=(0.4, 0.8, 1.0, 1.0, 0.80, 0.52, 0.26, 0.0))
    for sx, s in ((-1, "R"), (1, "L")):                      # before the ears
        P = ip.smooth([at(0.300 * sx, -0.06, 0.420), at(0.378 * sx, -0.150, 0.170), at(0.392 * sx, -0.190, -0.060), at(0.372 * sx, -0.215, -0.240), at(0.340 * sx, -0.245, -0.365)], 14)
        add(f"side{s}", P, 0.135, 0.050, 1 + (sx > 0), out=np.array([(1.0 * sx, -0.55, 0.1)] * len(P)), taper=(0.4, 0.9, 1.0, 0.95, 0.72, 0.40, 0.0))
        P = ip.smooth([at(0.300 * sx, 0.02, 0.420), at(0.402 * sx, -0.040, 0.160), at(0.425 * sx, -0.060, -0.060), at(0.445 * sx, -0.070, -0.230)], 12)
        add(f"temple{s}", P, 0.150, 0.055, 2 + (sx > 0), out=np.array([(1.0 * sx, -0.25, 0.1)] * len(P)), taper=(0.4, 0.9, 1.0, 0.90, 0.60, 0.30, 0.0), mat="hair")
    ap.sharpen_hair(parts, ("fringe", "side", "temple", "sweep"))
    return parts + tail(head, M)


def tail(head, M):
    """The long tail: tied with a gold ring and a red cord, down to the waist."""
    h, c = head.h, np.array(head.c)
    at = lambda *p: c + np.array(p) * h                                              # noqa: E731
    k0 = at(0, 0.600, -0.060)
    line = [at(0, 0.480, 0.010), k0, at(0.0, 0.790, -0.230), at(0.02, 0.860, -0.620), at(0.05, 0.830, -1.150), at(0.09, 0.800, -1.750), at(0.13, 0.800, -2.350)]
    name = bc.spring("hairTail", ip.smooth(line[1:], 6), "head")
    parts = []
    P0 = ip.smooth(line, 30)
    for k, (dx, dy, end, w) in enumerate(((0.0, 0.035, 1.0, 0.200), (-0.085, 0.0, 0.93, 0.170), (0.085, 0.0, 0.88, 0.170), (-0.045, -0.040, 0.80, 0.150), (0.050, -0.040, 0.97, 0.150), (-0.120, 0.015, 0.68, 0.115), (0.125, 0.010, 0.60, 0.110))):
        m = max(12, int(30 * end))
        t = np.linspace(0, 1, m + 1)
        spread = np.interp(t, [0, 0.10, 0.16, 0.45, 0.85, 1.0], [0.55, 0.30, 0.42, 1.0, 0.9, 1.15])
        P = P0[: m + 1] + np.stack([dx * h * spread, dy * h * spread, 0 * t], axis=1)
        out = np.array([(1.5 * dx / 0.12, 1.0, 0.25)] * (m + 1))
        parts.append((ap.lock(f"tail{k}", P, out, [w * h * q for q in (0.60, 0.50, 0.85, 1.0, 1.0, 0.95, 0.80, 0.50, 0.0)], [0.075 * h * q for q in (0.8, 0.8, 1.0, 1.0, 1.0, 0.9, 0.7, 0.5, 0.0)], M["tail"], kind=k, across=5), name))
    d = Vector(P0[5] - P0[3]).normalized()
    rot = d.to_track_quat("Z", "Y").to_euler()
    parts.append((torus("tie_ring", Vector(k0), 0.072 * h, 0.022 * h, M["gold"], rot=rot, seg=22, mseg=8), "head"))
    for sg in (-1, 1):
        parts.append((torus(f"tie_cord{sg}", Vector(k0) + d * 0.040 * h * sg, 0.070 * h, 0.018 * h, M["crimson"], rot=rot, seg=20, mseg=6), "head"))
    for sx, s, ln in ((-1, "R", 1.45), (1, "L", 1.15)):      # the cord's ends
        T = ip.smooth([k0 + np.array(p) * h for p in ((0.03 * sx, 0.05, 0.0), (0.110 * sx, 0.110, -0.060), (0.190 * sx, 0.150, -0.330), (0.215 * sx, 0.140, -0.33 - 0.5 * ln), (0.235 * sx, 0.130, -0.33 - ln))], 16)
        n2 = bc.spring(f"capeCord{s}", ip.smooth(T, 4), "head")
        o = ap.tape(f"tie_end{s}", T, (0.9, 0.5 * sx, 0.1), [0.045 * h, 0.075 * h, 0.085 * h, 0.095 * h, 0.105 * h], M["crimson"], rim=M["gold"], thick=0.003, across=2, end=0.06 * h)
        parts.append((o, n2))
    return parts


# ---- body ---------------------------------------------------------------------------------------------------------------------------------
def figure(J):
    """A lean young man, broad in the shoulder."""
    torso = blend(0.050, egg((0, 0.006, 1.300), (0.140, 0.100, 0.150)), egg((0, 0.002, 1.130), (0.108, 0.080, 0.125)), egg((0, 0.010, 0.965), (0.122, 0.098, 0.110)),
                  mirrored(egg((0.062, -0.050, 1.325), (0.072, 0.046, 0.058))), mirrored(egg((0.064, 0.050, 1.325), (0.070, 0.050, 0.090))), mirrored(egg((0.058, 0.048, 0.920), (0.064, 0.062, 0.070))),
                  mirrored(tube([(0.028, 0.024, 1.486, 0.030), (0.085, 0.012, 1.452, 0.036), (0.148, 0.003, 1.414, 0.046)])))

    def arm(s, sx):
        sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
        lp = lambda a, b, t, r: (*(a + (b - a) * t), r)                              # noqa: E731
        d = (wr - el) / np.linalg.norm(wr - el)
        return tube([lp(sh, el, 0.0, 0.0510), lp(sh, el, 0.35, 0.0455), lp(sh, el, 0.75, 0.0390), lp(sh, el, 1.0, 0.0370), lp(el, wr, 0.25, 0.0395), lp(el, wr, 0.7, 0.0300), (*(wr + d * 0.004), 0.0245)])

    def leg(s, sx):
        x = lambda v: v * sx                                                          # noqa: E731
        return blend(0.02, tube([(x(0.082), 0.006, 0.930, 0.083), (x(0.090), -0.002, 0.770, 0.0745), (x(0.096), -0.012, 0.600, 0.0570), (x(0.100), -0.015, 0.515, 0.0500), (x(0.101), -0.004, 0.440, 0.0485),
                                 (x(0.103), 0.006, 0.330, 0.0470), (x(0.105), 0.014, 0.190, 0.0340), (x(0.106), 0.017, 0.095, 0.0310)]), egg((x(0.102), 0.024, 0.375), (0.046, 0.042, 0.095)))
    return ap.Figure(J, torso, arm, leg, k=0.040)


# ---- pictures: flames ----------------------------------------------------------------------------------------------------------------------
def lick(d, X, Y, x, z, w, h, lean, n=22):
    """One tongue of flame: its foot at (x, z), w wide, h tall, its tip bending `lean` aside."""
    t = np.linspace(0, 1, n)
    mid = x + lean * (np.sin(t * math.pi * 0.62) ** 1.5) - 0.35 * lean * np.sin(t * math.pi)
    half = 0.5 * w * (1 - t) ** 0.85 * (1 + 0.45 * np.sin(t * math.pi) * (1 - t))
    up = z + h * t
    d.polygon([(X(a), Y(b)) for a, b in zip(mid - half, up)] + [(X(a), Y(b)) for a, b in zip((mid + half)[::-1], up[::-1])], fill=255)


def tails_sheet(n=1536, m=1152):
    """Flames licking up from the hem of the coat: u from its front edge to the vent behind, v from the hem to the belt."""
    p, rng = ap.Picture(n, m), np.random.default_rng(4)
    U, W = p.grid()
    p.lay(0.45 * step(W, 0.80, 1.0), "#1D1B27")
    p.lay(0.35 * np.clip((np.cos(U * 2 * math.pi * 4.5) - 0.35) / 0.5, 0, 1) * step(-W, -0.95, -0.5), "#1D1B27")          # shade in the folds
    for colour, foot, count, w, lo, hi in (("#7E1F2B", 0.150, 9, 0.175, 0.16, 0.40), ("#B92F38", 0.105, 11, 0.135, 0.10, 0.29), ("#E8632F", 0.055, 14, 0.090, 0.05, 0.155), ("#F7B24A", 0.020, 17, 0.050, 0.02, 0.070)):
        X_ = [(i + 0.5 + rng.uniform(-0.18, 0.18)) / count for i in range(count)]
        L = [(rng.uniform(lo, hi) if i % 2 else rng.uniform(0.5 * (lo + hi), hi), rng.uniform(0.035, 0.075) * (1 if rng.random() < 0.72 else -1)) for i in range(count)]

        def flames(d, X, Y):
            d.rectangle([X(0), Y(foot), X(1), Y(-0.01)], fill=255)
            for x, (h_, le) in zip(X_, L):
                lick(d, X, Y, x, foot - 0.02, w * 1.25, h_ + 0.02, le)
        p.draw(flames, colour, k=2)
    p.lay(np.clip((0.007 - np.abs(U - 0.030)) * n / 2, 0, 1) * (W > 0.03), "#DDAE4E")              # gold lines down the front edge and the vent
    p.lay(np.clip((0.005 - np.abs(U - 0.975)) * n / 2, 0, 1) * (W > 0.03), "#DDAE4E")
    p.a[-1, 0] = 0
    return p


def crest_sheet(n=1024):
    """For the back of the coat: a flame between two wings of fire. Covers 0.44 m each way."""
    p = ap.Picture(n, n)

    def feather(d, X, Y, pts, w):
        P = ip.smooth([(x, z, 0.0) for x, z in pts], 40)
        t = np.linspace(0, 1, len(P))
        half = 0.5 * w * np.minimum(1.0, 0.35 + 3.2 * t) * (1 - t ** 2.2) ** 0.8
        T = np.gradient(P[:, :2], axis=0)
        N = np.stack([-T[:, 1], T[:, 0]], axis=1) / np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        A, B = P[:, :2] + N * half[:, None], P[:, :2] - N * half[:, None]
        for sx in (-1, 1):
            d.polygon([(X(0.5 + sx * a[0]), Y(0.46 + a[1])) for a in A] + [(X(0.5 + sx * a[0]), Y(0.46 + a[1])) for a in B[::-1]], fill=255)
    wings = [([(0.020, -0.045), (0.110, 0.030), (0.205, 0.120), (0.262, 0.260)], 0.062), ([(0.020, -0.070), (0.120, -0.020), (0.215, 0.035), (0.285, 0.135)], 0.058), ([(0.018, -0.095), (0.110, -0.075), (0.200, -0.045), (0.268, 0.020)], 0.052),
             ([(0.016, -0.120), (0.090, -0.125), (0.165, -0.115), (0.225, -0.075)], 0.044), ([(0.012, -0.145), (0.060, -0.170), (0.115, -0.180), (0.165, -0.160)], 0.034)]
    for colour, grow in (("#DDAE4E", 0.013), ("#B92F38", 0.0), ("#E8632F", -0.030)):
        p.draw(lambda d, X, Y: [feather(d, X, Y, pts if grow >= 0 else [(q[0] * 0.94 + 0.006, q[1]) for q in pts], max(0.006, w + grow)) for pts, w in wings], colour)
    for colour, g in (("#DDAE4E", 1.0), ("#E8632F", 0.80), ("#F7C65A", 0.48)):
        def core(d, X, Y):
            lick(d, X, Y, 0.5, 0.455 - 0.24 * g, 0.105 * g, 0.50 * g, 0.022 * g)
            r = 0.066 * g
            d.ellipse([X(0.5 - r), Y(0.455 - 0.235 * g + r), X(0.5 + r), Y(0.455 - 0.235 * g - r)], fill=255)
        p.draw(core, colour)
    p.a[-1, 0] = 0
    return p


def sash_sheet(n=256, m=1024):
    """The sash's ends: dark flames and a gold line."""
    p, rng = ap.Picture(n, m), np.random.default_rng(9)
    U, W = p.grid()
    p.lay(0.30 * np.clip((np.cos(U * 2 * math.pi * 3) - 0.4) / 0.4, 0, 1), "#7E1F2B")
    for colour, foot, count, w, lo, hi in (("#7E1F2B", 0.115, 4, 0.36, 0.05, 0.14), ("#E8632F", 0.075, 5, 0.27, 0.02, 0.085)):
        L = [(rng.uniform(lo, hi), rng.uniform(-0.05, 0.09)) for _ in range(count)]
        p.draw(lambda d, X, Y: [d.rectangle([X(0), Y(foot), X(1), Y(-0.01)], fill=255)] + [lick(d, X, Y, (i + 0.5) / count, foot - 0.01, w, a, b) for i, (a, b) in enumerate(L)], colour)
    p.lay(np.clip((0.006 - np.abs(W - 0.045)) * m / 2, 0, 1), "#DDAE4E")
    p.a[-1, 0] = 0
    return p


# ---- clothes ----------------------------------------------------------------------------------------------------------------------------
BOX = lambda x, y0, y1, z0, z1: ((-x, y0, z0), (x, y1, z1))                           # noqa: E731


def coat(J, fig, M):
    """The lancer's coat to the waist: sleeves, plastron with its two rows of buttons, high collar, cords."""
    parts = []
    add = lambda o, bone="skinned": parts.append((o, bone))                          # noqa: E731
    ip.painted([M["coat"]], crest_sheet())
    J_ = {k: np.array(v) for k, v in J.items()}

    def sleeve(s):
        sh, el, wr = (J_[f"{j}.{s}"] for j in ("shoulder", "elbow", "wrist"))
        ua, fa = el - sh, wr - el
        f = fig.arms[s]

        def g(P):
            t, u = (P - sh) @ ua / (ua @ ua), (P - el) @ fa / (fa @ fa)
            fold = 0.0020 * np.sin(((P - el) @ (ua / np.linalg.norm(ua) + fa / np.linalg.norm(fa))) * 170 + 2.0 * np.sin(P[:, 1] * 60)) * np.exp(-((P - el) ** 2).sum(1) / 0.055 ** 2)
            return f(P) - 0.0105 - 0.004 * step(-t, -0.25, 0.10) - 0.0015 * step(u, 0.3, 0.9) - fold
        return g
    L, R = sleeve("L"), sleeve("R")
    body = blend(0.030, ap.grow(fig.torso, 0.0115), L, R)
    crease = lambda P: 0.0016 * np.sin(P[:, 2] * 260 + 26 * np.abs(P[:, 0])) * np.exp(-((P[:, 2] - 1.105) / 0.040) ** 2) * step(np.abs(P[:, 0]), 0.045, 0.085)          # noqa: E731  (drawn in at the belt)
    cloth = lambda P: body(P) - crease(P)                                              # noqa: E731
    cut = {s: ((J_[f"wrist.{s}"] - J_[f"elbow.{s}"]), J_[f"elbow.{s}"]) for s in "LR"}

    def keep(P):
        ok = (P[:, 2] > 1.060) & ~((np.hypot(P[:, 0] / 0.060, (P[:, 1] - 0.012) / 0.060) < 1) & (P[:, 2] > 1.36))
        for s, sx in (("L", 1), ("R", -1)):
            fa, el = cut[s]
            ok &= ~((P[:, 0] * sx > 0.18) & ((P - el) @ fa / (fa @ fa) > 0.93))
        return ok
    o = fig.shell("coat", cloth, ((-0.47, -0.22, 0.88), (0.47, 0.18, 1.51)), M["coat"], keep=keep, step_mm=6.0, tris=6800, hand=False)
    P = ap.sdf.points(o)
    back = (P[:, 1] > 0.015) & (np.abs(P[:, 0]) < 0.20)
    ip.paint_at(o, np.where(back[:, None], np.stack([np.clip(0.5 + P[:, 0] / 0.44, 0.002, 0.998), np.clip((P[:, 2] - 1.085) / 0.44, 0.01, 0.995)], axis=1), np.stack([np.where(P[:, 0] > 0, 0.998, 0.002), np.full(len(P), 0.998)], axis=1)))
    o["texel"] = 1.25
    add(o)

    # the plastron: a crimson front, narrow at the belt and running out in points on the shoulders
    front = ap.grow(cloth, 0.0035)
    zs, ws = [1.070, 1.130, 1.220, 1.320, 1.385, 1.425], [0.046, 0.053, 0.072, 0.094, 0.110, 0.128]
    wide = lambda z: np.interp(z, zs, ws)                                             # noqa: E731
    crown = lambda x: np.interp(np.abs(x), [0, 0.036, 0.070, 0.128], [1.392, 1.408, 1.402, 1.428])         # noqa: E731
    on = lambda P: (P[:, 1] < 0.0) & (P[:, 2] > 1.066) & (np.abs(P[:, 0]) < wide(P[:, 2])) & (P[:, 2] < crown(P[:, 0]))       # noqa: E731
    add(fig.shell("plastron", front, BOX(0.15, -0.20, 0.01, 1.05, 1.45), M["crimson"], keep=on, step_mm=5.0, tris=1500, wall=0.0035, rim=M["gold"], hand=False))
    spot = lambda x, z, f=front: ap.sdf.cast(f, [(x, -0.35, z)], (0, 1, 0))[0][0]     # noqa: E731
    for sx in (-1, 1):
        E = [spot(sx * wide(z), z) for z in np.linspace(1.068, 1.425, 22)] + [spot(sx * x, float(crown(x))) for x in np.linspace(0.120, 0.001, 17)]
        add(fig.skin(ip.band(f"plastron_edge{sx}", front, E, 0.0075, M["gold"], lift=0.0012, thick=0.0028, across=2), False))
        for i, z in enumerate(np.linspace(1.105, 1.375, 6)):
            q = spot(sx * 0.70 * wide(z), z)
            add(fig.skin(ellipsoid(f"button{sx}{i}", Vector(q + (0, -0.0015, 0)), (0.0078, 0.0045, 0.0078), M["gold"], 14, 7), False))
    seam = np.array([spot(0.004, z) for z in np.linspace(1.070, 1.390, 14)])
    add(fig.skin(ip.band("seam", front, seam, 0.0042, M["dark_red"], lift=0.0004, thick=0.0014, across=2), False))
    for i, z in enumerate((1.140, 1.194, 1.248, 1.302)):     # frogging across it
        for sx in (-1, 1):
            w = 0.70 * wide(z + 0.006)
            Q = np.array([spot(sx * x, z + 0.006 * (x / w) ** 2 + 0.004 * math.sin(math.pi * x / w)) for x in np.linspace(0.003, w - 0.006, 8)])
            add(fig.skin(ip.band(f"frog{i}{sx}", front, Q, [0.010, 0.0055, 0.0045, 0.0045], M["gold"], lift=0.0012, thick=0.0020, across=2), False))

    # the collar stands up and away from the jaw
    n, m = ip.fewer(44, 22), ip.fewer(7, 4)
    g = np.linspace(-math.pi, 1.5 * math.pi, 73)             # how high the coat lies round the neck, where the collar is set on
    lay_ = ap.sdf.cast(cloth, np.stack([0.0660 * np.cos(g), 0.012 + 0.0647 * np.sin(g), np.full(73, 1.52)], axis=1), (0, 0, -1), reach=0.2)[0][:, 2]
    lies = lambda a: np.interp(a, g, np.minimum(lay_, 1.452))                         # noqa: E731
    rows = []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            u = i / n
            side = abs(2 * u - 1)                            # 1 at the front edges, 0 behind
            op = math.radians(19 + 17 * k)
            a = -0.5 * math.pi + op + (2 * math.pi - 2 * op) * u
            foot = float(lies(np.array([a]))[0]) - 0.018
            top = 1.553 + 0.020 * math.exp(-((side - 0.62) / 0.22) ** 2) + 0.016 * step(side, 0.80, 1.0) - 0.012 * side
            r = 0.0660 + (0.020 + 0.022 * side ** 2) * k ** 1.35
            row.append((r * math.cos(a), 0.012 + r * 0.98 * math.sin(a), foot + (top - foot) * k))
        rows.append(row)
    o = facing(ip.grid_mesh("collar", rows, M["coat"]), (0.0, 0.012))
    ip.paint_at(o, np.full((len(o.data.vertices), 2), 0.998))
    lined(o, 0.0045, M["crimson"], M["gold"])
    Q = ip.skin_points(o)
    up = 0.25 * step(Q[:, 2], 1.44, 1.53)
    ap.sdf.skin(o, {"chest": 1 - up, "neck": up})
    add(o)
    for sx in (-1, 1):                                       # a flame pinned on either side of it
        a = -0.5 * math.pi + sx * math.radians(52)
        r = 0.0790
        q = np.array([r * math.cos(a), 0.012 + r * math.sin(a), 1.468])
        d = np.array([math.cos(a), math.sin(a), 0.0])
        for i, (dx, w, h_) in enumerate(((0.0, 0.017, 0.044), (-0.010, 0.012, 0.030), (0.010, 0.012, 0.027))):
            t = np.array([-math.sin(a), math.cos(a), 0.0])
            P = ip.smooth([q + t * dx + d * 0.0015, q + t * dx * 1.5 + d * 0.005 + (0, 0, 0.5 * h_), q + t * dx * 1.2 + d * 0.0085 + (0, 0, h_)], 8)
            o = ip.clump(f"pin{sx}{i}", P, np.array([d] * len(P)), [0.6 * w, w, 0.7 * w, 0.0], [0.003, 0.004, 0.003, 0.0], M["gold"], across=4)
            ap.sdf.skin(o, {"chest": np.full(len(o.data.vertices), 0.85), "neck": np.full(len(o.data.vertices), 0.15)})
            add(o)

    # right shoulder: a board with cords looped to the plastron
    board = [(-0.070, 0.004, 1.47), (-0.105, 0.002, 1.462), (-0.140, 0.0, 1.448), (-0.172, 0.0, 1.430), (-0.196, 0.0, 1.405)]
    add(fig.skin(ip.band("board", cloth, ip.smooth(board, 14), [0.040, 0.044, 0.048, 0.052, 0.050], M["crimson"], lift=0.0025, thick=0.0045, across=4, rim=M["gold"]), False))
    for i, u in enumerate((0.40, 0.62, 0.84)):
        q = ap.sdf.snap(cloth, ip.smooth(board, 14)[int(u * 14)][None], 0.0065)[0]
        add(fig.skin(ellipsoid(f"board_stud{i}", Vector(q), (0.0065, 0.0065, 0.0050), M["gold"], 12, 7), False))
    for i, (sag, end, dy) in enumerate(((0.060, (-0.066, 1.330), 0.0), (0.105, (-0.058, 1.276), 0.006))):
        a = np.array([-0.158, -0.052, 1.425])
        b = spot(end[0], end[1])
        P = ip.smooth([a, a * 0.72 + b * 0.28 + (0, -0.012, -0.55 * sag), a * 0.38 + b * 0.62 + (0, -0.010, -1.0 * sag), b + (0, -0.006, 0.0)], 22)
        P = ip.push_out(front, P, 0.0055 + dy * 0.5)
        out = ap.sdf.normals(front, P)
        w = [0.0078 * (1 + 0.16 * (-1) ** j) for j in range(23)]
        add(fig.skin(ip.clump(f"cord{i}", P, out, w, [q * 0.55 for q in w], M["gold"], across=4), False))
    return parts, cloth


def waist(J, fig, cloth, M):
    """Sash wound over the coat, sword belt, flame buckle, the sash's two ends at the left hip."""
    ip.painted([M["sash"]], sash_sheet())
    parts = []
    add = lambda o, bone="hips": parts.append((o, bone))                             # noqa: E731
    core = egg((0, 0.005, 1.075), (0.1275, 0.1010, 0.300))
    wrap = lambda P: np.maximum(core(P) - 0.0030 * np.abs(np.sin((P[:, 2] + 0.10 * P[:, 0] + 0.012 * np.sin(np.arctan2(P[:, 1], P[:, 0]) * 2)) * 150)) - 0.0060 * np.exp(-((P[:, 2] - 1.078) / 0.030) ** 2), np.abs(P[:, 2] - 1.078 - 0.02 * P[:, 0]) - 0.042)      # noqa: E731
    o = ap.sdf.mesh("sash_wrap", wrap, (-0.17, -0.15, 1.02), (0.17, 0.15, 1.14), 0.0055, M["crimson"], keep=lambda P: np.abs(P[:, 2] - 1.078 - 0.02 * P[:, 0]) < 0.0405, tris=2300)
    o["cloth"] = True
    z = ap.sdf.points(o)[:, 2]
    up = 0.35 * step(z, 1.05, 1.12)
    ap.sdf.skin(o, {"hips": 1 - up, "spine": up})
    add(o, "skinned")
    belt = lambda P: core(P) - 0.0090                                                  # noqa: E731
    line = ap.ring_path(belt, 1.060, tilt=lambda a: 0.006 * math.sin(a) - 0.010 * math.cos(a), centre=(0, 0.005), n=52, start=math.pi / 2)
    add(ip.band("belt", belt, line, 0.030, M["leather"], lift=0.0010, thick=0.0045, across=3, closed=True))
    for dz in (-0.0122, 0.0122):
        add(ip.band(f"belt_line{dz}", belt, line + np.array([0, 0, dz]), 0.0036, M["gold"], lift=0.0055, thick=0.0015, across=2, closed=True))
    f = ap.sdf.cast(belt, [(0, -0.3, 1.053)], (0, 1, 0))[0][0] + np.array([0, -0.006, 0])
    # buckle: a gold flame round a burning stone
    for i, (dx, w, h_, le) in enumerate(((0.0, 0.026, 0.056, 0.0), (-0.017, 0.019, 0.036, -0.012), (0.017, 0.019, 0.036, 0.012), (-0.029, 0.013, 0.020, -0.014), (0.029, 0.013, 0.020, 0.014))):
        a = f + np.array([dx, 0.0025 * abs(dx) / 0.02, -0.020 + 0.35 * abs(dx)])
        P = ip.smooth([a, a + np.array([0.45 * le, -0.001, 0.5 * h_]), a + np.array([le, 0.0, h_])], 10)
        add(ip.clump(f"buckle{i}", P, np.array([(0.25 * dx / 0.02, -1.0, 0)] * len(P)), [0.55 * w, w, 0.95 * w, 0.55 * w, 0.0], [0.004, 0.006, 0.005, 0.003, 0.0], M["gold"], across=5))
    add(ellipsoid("buckle_base", Vector(f + (0, 0.001, -0.014)), (0.021, 0.006, 0.013), M["gold"], 18, 9))
    add(ellipsoid("buckle_gem", Vector(f + (0, -0.0065, -0.006)), (0.0090, 0.0055, 0.0120), M["flame"], 16, 10))
    for i, a in enumerate((-138, -42, 22, 158)):             # keepers on the belt
        a = math.radians(a)
        q = ap.sdf.cast(belt, [np.array([math.cos(a) * 0.3, math.sin(a) * 0.3, 1.060 - 0.010 * math.cos(a) + 0.006 * math.sin(a)])], (-math.cos(a), -math.sin(a), 0))[0][0]
        add(rounded_box(f"keeper{i}", Vector(q), (0.0085, 0.0085, 0.019), M["gold"], 0.003, 2, rot=(0, 0, a)))
    # the knot and the two ends
    a = math.radians(-34)
    k = np.array([0.140 * math.cos(a), 0.005 + 0.118 * math.sin(a), 1.082])
    knot = blend(0.012, egg(k, (0.020, 0.017, 0.030), rot=(0.2, 0.3, a)), egg(k + (0.008, -0.010, -0.016), (0.017, 0.014, 0.017)))
    add(ap.sdf.mesh("sash_knot", knot, k - 0.055, k + 0.055, 0.0045, M["crimson"], tris=420))
    for i, (pts, w) in enumerate((([(0.004, -0.004, -0.010), (0.020, -0.026, -0.085), (0.034, -0.034, -0.230), (0.046, -0.032, -0.380), (0.054, -0.028, -0.520)], [0.030, 0.055, 0.074, 0.082, 0.088]),
                                  ([(0.010, 0.004, -0.010), (0.044, 0.000, -0.080), (0.066, 0.008, -0.200), (0.084, 0.018, -0.310), (0.096, 0.024, -0.410)], [0.028, 0.050, 0.066, 0.074, 0.080]))):
        P = ip.smooth([k + np.array(p) for p in pts], 22)
        name = bc.spring(f"clothSash{i}", ip.smooth(P, 4), "hips")
        q = np.linspace(0, 1, len(P))
        side = np.stack([0.75 - 0.25 * i + 0.10 * np.sin(q * 6), 0.62 + 0.30 * i + 0.15 * np.sin(q * 5 + 1), 0 * q], axis=1)
        o = ap.tape(f"sash_end{i}", P, side, w, M["sash"], rim=M["gold"], thick=0.0032, across=6, end=-0.055, uv=((0.02, 0.004), (0.98, 0.996)), crown=0.010, up=np.array([0.7, -0.7, 0.0]))
        o["texel"] = 1.3
        add(o, name)
    return parts


TAIL_ANGLES = (46, 82, 122, 162)                             # degrees from the front


def tails(J, fig, M):
    """The skirts of the coat: open in front, a vent behind, the hem cut in tongues of flame."""
    ip.painted([M["tails"]], tails_sheet())
    z0, parts = 1.052, []
    under = ap.grow(fig.lower, 0.004)
    tongues, per = 4, ip.fewer(9, 4)
    n, m = tongues * per, ip.fewer(13, 6)
    for s, sx in (("L", 1), ("R", -1)):
        rows, pics = [], []
        for j in range(m + 1):
            k = j / m
            o0, o1 = math.radians(24 + 16 * k ** 1.2), math.radians(180 - 3.5 * step(np.array([k]), 0.30, 1.0)[0])
            row = []
            for i in range(n + 1):
                u = i / n
                a = o0 + (o1 - o0) * u
                p = (u * tongues) % 1.0 if i < n else 1.0
                tip = 1 - abs((p - 0.42) / (0.42 if p < 0.42 else 0.58))              # 1 at the tip of a tongue, 0 between two
                z1 = 0.545 - 0.055 * step(np.array([u]), 0.45, 1.0)[0] - 0.045 * math.exp(-(u / 0.12) ** 2) - 0.085 * tip ** 1.15
                r = 0.1330 + (0.150 + 0.030 * u) * k ** 0.92 + 0.0125 * k ** 1.1 * math.cos(2 * math.pi * (u * tongues * 1.0 - 0.42))
                row.append((sx * r * math.sin(a), 0.006 - r * math.cos(a) * (0.80 + 0.10 * k), z0 + (z1 - z0) * k))
                pics.append((0.002 + 0.996 * u, 0.998 - 0.996 * k))
            rows.append(row)
        rows = np.array(rows)
        for j in range(m + 1):
            rows[j] = ip.push_out(under, rows[j], 0.0125)
        o = facing(ip.grid_mesh(f"tails{s}", rows, M["tails"]), (0.0, 0.006))
        ip.paint_at(o, np.array(pics), ip.widths(rows))
        lined(o, 0.0040, M["dark_red"], M["gold"])
        o["texel"] = 1.35
        names = bc.radial_springs(f"clothCoat{s}", 1.020, 0.490, 0.140, 0.285, segs=4, parent="hips", centre=(0, 0.006), yscale=0.86, angles=[math.radians(-90 + sx * a) for a in TAIL_ANGLES])
        parts.append((o, names))
    return parts



def armour(J, fig, M):
    """Left, the side he leads with: a pauldron of three plates, a vambrace pointed over the elbow. Right: a turned-back cuff."""
    parts = []
    J_ = {k: np.array(v) for k, v in J.items()}
    sh, el, wr = J_["shoulder.L"], J_["elbow.L"], J_["wrist.L"]
    d = (el - sh) / np.linalg.norm(el - sh)
    y = np.array([0, 1.0, 0]) - d * d[1]
    y /= np.linalg.norm(y)
    o_ = np.cross(y, d)
    o_ *= np.sign(o_[0])                                     # outward and up
    n = ip.fewer(28, 12)

    def plate(name, s0, s1, r0, r1, dip, m=6, dome=False, spread=112, base=0.0):
        """One plate: from s0 to s1 along the arm, r0 to r1 out from it, its lower edge drawn down to a point in the middle."""
        rows = []
        for j in range(m + 1):
            k = j / m
            row = []
            for i in range(n + 1):
                g = 2 * i / n - 1
                a = math.radians(spread * g)
                point = max(0.0, 1 - abs(g) / 0.9) ** 1.25
                q = s0 + (s1 - s0 + dip * point) * k
                r = r0 + (r1 - r0) * (math.sin(0.5 * math.pi * k) ** 0.8 if dome else k ** 1.3)
                r = r * (1 + 0.085 * math.exp(-(g / 0.055) ** 2) * min(1.0, 0.3 + 1.2 * k)) - base * abs(g) ** 3
                row.append(sh + d * q + o_ * r * math.cos(a) + y * r * 1.02 * math.sin(a))
            rows.append(row)
        ob = facing(ip.grid_mesh(name, rows, M["dark_steel"]), tuple(sh + d * 0.5 * (s0 + s1)))
        lined(ob, 0.0045, M["dark_steel"], M["gold"])
        del ob["cloth"]
        bc.shade(ob, True, 40)
        return ob, rows

    def carried(ob, t):
        """t: how much of it goes with the upper arm (the rest with the shoulder)."""
        c = np.full(len(ob.data.vertices), t)
        ap.sdf.skin(ob, {"upper_arm.L": c, "shoulder.L": 1 - c})
        return ob

    def edging(name, rows, w, t, lift=0.004):
        P = np.array(rows[-1])
        N = P - (sh + d * ((P - sh) @ d)[:, None])
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        P = P + N * lift
        ob = ip.clump(name, np.vstack([P]), N, [0.6 * w, w, w, 1.35 * w, w, w, 0.6 * w], [0.0026, 0.0030, 0.0030, 0.0045, 0.0030, 0.0030, 0.0026], M["gold"], across=4)
        parts.append((carried(ob, t), "skinned"))
    for i, (s0, s1, r0, r1, dip, dome, t) in enumerate(((0.052, 0.112, 0.060, 0.0735, 0.060, False, 0.95), (0.018, 0.074, 0.066, 0.0830, 0.056, False, 0.85), (-0.072, 0.034, 0.010, 0.0900, 0.052, True, 0.65))):
        ob, rows = plate(f"pauldron{i}", s0, s1, r0, r1, dip, m=6 if dome else 4, dome=dome)
        parts.append((carried(ob, t), "skinned"))
        edging(f"pauldron_edge{i}", rows, 0.0095, t)
    top = sh + d * 0.004 + o_ * 0.0905                       # a flame of gold on it, round a stone
    for i, (dx, w, ln, le) in enumerate(((0.0, 0.030, 0.078, 0.0), (-0.020, 0.022, 0.052, -0.012), (0.020, 0.022, 0.052, 0.012))):
        a = top + y * dx + d * 0.014 - o_ * 8.0 * dx * dx
        P = ip.smooth([a, a + (o_ * 0.35 - d) * 0.5 * ln + y * 0.4 * le, a + (o_ * 0.75 - d * 0.82) * ln + y * le], 10)
        ob = ip.clump(f"crest{i}", P, np.array([o_ + d * 0.3] * len(P)), [0.5 * w, w, 0.9 * w, 0.5 * w, 0.0], [0.005, 0.007, 0.006, 0.004, 0.0], M["gold"], across=5)
        parts.append((carried(ob, 0.65), "skinned"))
    parts.append((carried(ellipsoid("pauldron_gem", Vector(top + o_ * 0.004 + d * 0.016), (0.0115, 0.0115, 0.0115), M["flame"], 16, 10), 0.65), "skinned"))

    # vambrace
    fa = wr - el
    fd = fa / np.linalg.norm(fa)
    t = lambda P: (P - el) @ fa / (fa @ fa)                                          # noqa: E731
    v_out = np.array([0.55, 0.83, 0.0]) - fd * (np.array([0.55, 0.83, 0.0]) @ fd)    # the outside of the forearm, toward the elbow's point
    v_out /= np.linalg.norm(v_out)
    ang = lambda P: np.arccos(np.clip(((P - el) - np.outer((P - el) @ fd, fd)) @ v_out / np.maximum(np.linalg.norm((P - el) - np.outer((P - el) @ fd, fd), axis=1), 1e-9), -1, 1))       # noqa: E731
    ridge = lambda P: 0.0050 * np.exp(-(ang(P) / 0.16) ** 2)                         # noqa: E731
    brace = lambda P: fig.arms["L"](P) - 0.0190 - 0.0050 * step(-t(P), -0.55, 0.0) - ridge(P)       # noqa: E731
    start = lambda P: 0.20 - 0.30 * np.exp(-(ang(P) / 0.55) ** 2)                     # noqa: E731
    lo, hi = np.minimum(el, wr) - 0.09, np.maximum(el, wr) + 0.09
    parts.append((fig.shell("vambrace", brace, (lo, hi), M["dark_steel"], keep=lambda P: (t(P) > start(P)) & (t(P) < 0.86), step_mm=4.5, tris=1500, wall=0.0045, rim=M["gold"], hand=False), "skinned"))
    g = np.linspace(0, 2 * math.pi, 41)
    u_ = np.cross(fd, v_out)
    ring = []
    for a in g:
        dr = v_out * math.cos(a) + u_ * math.sin(a)
        c = el + fa * (0.20 - 0.30 * math.exp(-(min(a, 2 * math.pi - a) / 0.55) ** 2) + 0.012)
        ring.append(ap.sdf.cast(brace, [c + dr * 0.12], -dr, reach=0.12)[0][0])
    parts.append((fig.skin(ip.band("vambrace_edge", brace, np.array(ring), 0.0080, M["gold"], lift=0.0012, thick=0.0028, across=2, closed=True), False), "skinned"))
    for i, u in enumerate((0.36, 0.80)):
        ring = ap.round_limb(brace, el, wr, u)
        parts.append((fig.skin(ip.band(f"vambrace_band{i}", brace, ring, 0.0125 if i else 0.0090, M["gold"] if i else M["crimson"], lift=0.0012, thick=0.0026, across=3, closed=True), False), "skinned"))
    q = ap.sdf.cast(brace, [el + fa * 0.58 + v_out * 0.12], -v_out, reach=0.12)[0][0]
    for i, (dx, w, ln) in enumerate(((0.0, 0.020, 0.060), (-0.013, 0.014, 0.036), (0.013, 0.014, 0.036))):       # a flame along the forearm
        a = q + u_ * dx + v_out * 0.001 + fd * 0.020
        P = ap.sdf.snap(brace, ip.smooth([a, a - fd * 0.5 * ln + u_ * dx * 0.5, a - fd * ln + u_ * dx * 0.3], 8), 0.0022)
        parts.append((fig.skin(ip.clump(f"vambrace_flame{i}", P, ap.sdf.normals(brace, P), [0.5 * w, w, 0.7 * w, 0.0], [0.002, 0.0035, 0.003, 0.0], M["gold"], across=4), False), "skinned"))
    parts.append((fig.skin(ellipsoid("vambrace_gem", Vector(q + v_out * 0.003 + fd * 0.018), (0.0080, 0.0080, 0.0080), M["flame"], 14, 8), False), "skinned"))

    # the cuff of the other sleeve, turned back
    el, wr = J_["elbow.R"], J_["wrist.R"]
    fa = wr - el
    tr = lambda P: (P - el) @ fa / (fa @ fa)                                          # noqa: E731
    cuff = lambda P: fig.arms["R"](P) - 0.0170 - 0.0105 * step(-tr(P), -0.92, -0.50)    # noqa: E731
    lo, hi = np.minimum(el, wr) - 0.09, np.maximum(el, wr) + 0.09
    up = np.array([0, 0, 1.0])
    parts.append((fig.shell("cuff", cuff, (lo, hi), M["crimson"], keep=lambda P: (tr(P) < 0.93) & (tr(P) > 0.55 - 0.10 * np.clip((P - (el + np.outer(tr(P), fa))) @ up / 0.045, -1, 1)), step_mm=4.5, tris=1100, wall=0.0045, rim=M["gold"], hand=False), "skinned"))
    ring = ap.round_limb(cuff, el, wr, 0.62)
    c = el + fa * 0.62
    k = (ring - c) @ up / 0.055
    ring = ap.sdf.snap(cuff, ring + np.outer(-0.10 * np.clip(k, -1, 1) - 0.035, fa), 0.0)
    parts.append((fig.skin(ip.band("cuff_edge", cuff, ring, 0.0070, M["gold"], lift=0.0012, thick=0.0026, across=2, closed=True), False), "skinned"))
    ring = ap.round_limb(cuff, el, wr, 0.875)
    parts.append((fig.skin(ip.band("cuff_line", cuff, ring, 0.0050, M["gold"], lift=0.0012, thick=0.0020, across=2, closed=True), False), "skinned"))
    out = np.cross(fa / np.linalg.norm(fa), up)
    out *= np.sign(out[0]) * -1                              # the outer side of his right arm
    for i, u in enumerate((0.60, 0.70, 0.80)):
        q = ap.sdf.cast(cuff, [el + fa * u + out * 0.12], -out, reach=0.12)[0][0]
        parts.append((fig.skin(ellipsoid(f"cuff_button{i}", Vector(q), (0.0062, 0.0062, 0.0062), M["gold"], 12, 7), False), "skinned"))
    return parts


def legs(J, fig, M):
    parts = [(fig.shell("trousers", lambda P: fig.lower(P) - 0.0050 - 0.0010 * np.sin((P[:, 2] + 0.5 * P[:, 1]) * 210) * (np.exp(-((P[:, 2] - 0.565) / 0.045) ** 2) + 0.8 * np.exp(-((P[:, 2] - 0.86) / 0.040) ** 2)), BOX(0.23, -0.16, 0.16, 0.42, 1.06), M["pants"],
                        keep=lambda P: (P[:, 2] < 1.045) & (P[:, 2] > 0.440), step_mm=6.5, tris=2600, hand=False), "skinned")]
    cloth = ap.grow(fig.lower, 0.0050)
    for s, sx in (("L", 1), ("R", -1)):
        p = lambda x, y, z: (sx * (0.1055 + x), y, z)                                 # noqa: E731
        stripe = np.array([ap.sdf.cast(cloth, [(sx * 0.32, -0.004 + 0.006 * i / 15, z)], (-sx, 0, 0), reach=0.32)[0][0] for i, z in enumerate(np.linspace(0.96, 0.50, 16))])
        parts.append((fig.skin(ip.band(f"stripe{s}", cloth, stripe, 0.020, M["crimson"], lift=0.0008, thick=0.0018, across=3), False), "skinned"))
        for e in (-1, 1):
            parts.append((fig.skin(ip.band(f"stripe_edge{s}{e}", cloth, ap.beside(cloth, stripe, 0.0105 * e), 0.0034, M["gold"], lift=0.0018, thick=0.0016, across=2), False), "skinned"))
        shaft = blend(0.012, tube([(sx * 0.1005, -0.008, 0.470, 0.0580), (sx * 0.1020, 0.004, 0.360, 0.0560), (sx * 0.1045, 0.014, 0.200, 0.0415), (*p(0, 0.016, 0.105), 0.0385)]), egg((sx * 0.1015, 0.026, 0.375), (0.051, 0.047, 0.095)))
        foot = blend(0.024, ap.cone(p(0, 0.016, 0.100), p(0, -0.022, 0.082), 0.039, 0.038), egg(p(0, 0.032, 0.062), (0.0385, 0.043, 0.050)), ap.cone(p(0, -0.034, 0.068), p(0.003, -0.112, 0.042), 0.037, 0.034),
                     egg(p(0.002, -0.136, 0.036), (0.036, 0.050, 0.028)))
        whole = blend(0.032, shaft, foot)
        floor = lambda P: np.interp(P[:, 1], [-0.19, -0.100, -0.020, 0.070], [0.013, 0.011, 0.024, 0.032])       # noqa: E731
        creased = lambda P, whole=whole: whole(P) - 0.0017 * np.sin((P[:, 2] - 0.4 * P[:, 1]) * 290) * np.exp(-((P[:, 2] - 0.130) / 0.026) ** 2)       # noqa: E731
        boot = lambda P, f=creased: np.maximum(f(P), (floor(P) - P[:, 2]) * 0.95)    # noqa: E731
        lo, hi = (min(p(-0.08, 0, 0)[0], p(0.08, 0, 0)[0]), -0.205, -0.005), (max(p(-0.08, 0, 0)[0], p(0.08, 0, 0)[0]), 0.100, 0.56)
        crest = lambda x, y, sx=sx: 0.452 + 0.020 * np.exp(-((x - sx * 0.1005) / 0.030) ** 2) * (y < 0)         # noqa: E731
        parts.append((fig.shell(f"boot{s}", boot, (lo, hi), M["boot"], keep=lambda P: P[:, 2] < crest(P[:, 0], P[:, 1]), step_mm=5.5, tris=2300, hand=False), "skinned"))
        sole = lambda P, foot=foot: np.maximum(np.maximum(foot(P) - 0.0050, P[:, 2] - floor(P) - 0.007), np.maximum(floor(P) - 0.012 - P[:, 2], 0.001 - P[:, 2]))       # noqa: E731
        parts.append((ap.sdf.mesh(f"sole{s}", sole, lo, (hi[0], hi[1], 0.07), 0.0045, M["sole"], tris=700, rounds=1), f"foot.{s}"))
        heel = lambda P: np.maximum(np.hypot((P[:, 0] - p(0, 0, 0)[0]) / 0.95, P[:, 1] - 0.036) - np.interp(P[:, 2], [0, 0.030], [0.0355, 0.0390]), np.maximum(P[:, 2] - 0.028, 0.001 - P[:, 2]))     # noqa: E731
        parts.append((ap.sdf.mesh(f"heel{s}", heel, (lo[0], 0.0, -0.005), (hi[0], 0.090, 0.040), 0.0045, M["sole"], tris=280, rounds=1), f"foot.{s}"))
        # the top turned down in crimson, a steel guard over the knee
        cuff = ap.grow(shaft, lambda P: 0.0050 + 0.0100 * step(-P[:, 2], -0.462, -0.400))
        low = lambda x, y, sx=sx: 0.402 - 0.026 * np.exp(-((x - sx * 0.1005) / 0.034) ** 2)         # noqa: E731
        parts.append((fig.shell(f"boot_cuff{s}", cuff, (lo, hi), M["crimson"], keep=lambda P: (P[:, 2] < crest(P[:, 0], P[:, 1]) + 0.003) & (P[:, 2] > low(P[:, 0], P[:, 1])), step_mm=5.0, tris=1200, wall=0.004, rim=M["gold"], hand=False), "skinned"))
        ring = ap.ring_path(cuff, 0.402, tilt=lambda a: -0.026 * math.exp(-(0.058 * math.cos(a) / 0.034) ** 2) + 0.005, centre=(sx * 0.1005, -0.002), n=48, start=math.pi / 2)
        parts.append((fig.skin(ip.band(f"cuff_trim{s}", cuff, ring, 0.0070, M["gold"], lift=0.0012, thick=0.0026, across=2, closed=True), False), "skinned"))
        kx = sx * 0.1000
        knee = lambda P, kx=kx: egg((kx, -0.022, 0.512), (0.058, 0.058, 0.085))(P) - 0.006 * np.exp(-((P[:, 0] - kx) / 0.0065) ** 2)         # noqa: E731
        shield = lambda P, kx=kx: (P[:, 1] < -0.030) & (np.abs(P[:, 0] - kx) < np.interp(P[:, 2], [0.425, 0.470, 0.530, 0.560, 0.600], [0.002, 0.034, 0.042, 0.030, 0.001]))          # noqa: E731
        parts.append((fig.shell(f"knee{s}", knee, ((kx - 0.08, -0.12, 0.40), (kx + 0.08, 0.0, 0.62)), M["dark_steel"], keep=shield, step_mm=4.5, tris=800, wall=0.0045, rim=M["gold"], hand=False), f"shin.{s}"))
        E = [(kx + e * float(np.interp(z, [0.425, 0.470, 0.530, 0.560, 0.600], [0.002, 0.034, 0.042, 0.030, 0.001])), z) for e, zz in ((1, np.linspace(0.427, 0.598, 18)), (-1, np.linspace(0.596, 0.429, 17))) for z in zz]
        E = E + [E[0]]
        Q = np.array([ap.sdf.cast(knee, [(x, -0.3, z)], (0, 1, 0))[0][0] for x, z in E])
        parts.append((ip.band(f"knee_edge{s}", knee, Q, 0.0070, M["gold"], lift=0.0012, thick=0.0028, across=2, closed=True), f"shin.{s}"))
        q = ap.sdf.cast(knee, [(kx, -0.3, 0.512)], (0, 1, 0))[0][0]
        parts.append((ellipsoid(f"knee_gem{s}", Vector(q), (0.0085, 0.0060, 0.0130), M["flame"], 14, 8), f"shin.{s}"))
        for i, (z, w) in enumerate(((0.128, 0.0150), (0.250, 0.0150))):      # straps with buckles
            ring = ap.ring_path(whole, z, tilt=lambda a: -0.012 * math.sin(a), centre=(sx * 0.1045, 0.012), n=40, start=math.pi / 2)
            parts.append((fig.skin(ip.band(f"strap{s}{i}", whole, ring, w, M["leather"] if i else M["crimson"], lift=0.0014, thick=0.0030, across=3, closed=True), False), "skinned"))
            c = ap.sdf.cast(whole, [(sx * 0.32, -0.006, z + 0.002)], (-sx, 0, 0), reach=0.32)[0][0] + np.array([0.0042 * sx, 0, 0])
            parts.append((fig.skin(rounded_box(f"strap_buckle{s}{i}", Vector(c), (0.0035, 0.0115, 0.0110), M["gold"], 0.003, 2), False), "skinned"))
        front = np.array([ap.sdf.cast(shaft, [(sx * (0.1010 + 0.004 * t_), -0.3, 0.372 - 0.20 * t_)], (0, 1, 0))[0][0] for t_ in np.linspace(0, 1, 12)])
        parts.append((fig.skin(ip.band(f"shin_line{s}", whole, front, [0.004, 0.012, 0.010, 0.007, 0.003], M["gold"], lift=0.0012, thick=0.0022, across=2), False), "skinned"))
    # a strap round his right thigh with a case for a whetstone
    a, b = np.array(J["hip.R"]), np.array(J["knee.R"])
    thigh = ap.grow(fig.legs["R"], 0.0055)
    ring = ap.round_limb(thigh, a, b, 0.44)
    parts.append((fig.skin(ip.band("thigh_strap", thigh, ring, 0.020, M["leather"], lift=0.0016, thick=0.0034, across=3, closed=True), False), "skinned"))
    c = ap.sdf.cast(cloth, [(-0.32, -0.035, 0.738)], (1, 0, 0), reach=0.32)[0][0]
    parts.append((fig.skin(rounded_box("thigh_buckle", Vector(c + (-0.004, 0, 0)), (0.004, 0.014, 0.015), M["gold"], 0.003, 2, rot=(0, 0, 0.35)), False), "skinned"))
    return parts


# ---- the spear -------------------------------------------------------------------------------------------------------------------------------
WRIST_R, WRIST_L = Vector((-0.368, -0.148, 1.078)), Vector((0.408, -0.028, 0.920))
GRIP = WRIST_R + (Vector((-0.404, -0.227, 1.054)) - WRIST_R).normalized() * 0.070                          # where his right hand holds it
UP = Vector((0, 0, 1))                                                                                   # toward its point
D_L = (Vector((0.442, -0.044, 0.838)) - WRIST_L).normalized()
GRIP_L = WRIST_L + D_L * 0.070                                                                           # the middle of his closed left hand
UP_L = (Vector((0, -1, 0)) - D_L * Vector((0, -1, 0)).dot(D_L)).normalized()                              # and the way its thumb points


def spear(M):
    """Lacquered shaft, black grips, a waved blade like a flame between two horns, a red tassel."""
    parts = []
    add = lambda o, bone="spear": parts.append((o, bone))                            # noqa: E731
    at = lambda z, x=0.0, y=0.0: Vector((GRIP.x + x, GRIP.y + y, GRIP.z + z))        # noqa: E731
    low, neck = -SPEAR_BUTT + 0.115, 0.660                   # where the shaft ends below and above
    for i, (a, b, r, mat) in enumerate(((low, -0.560, 0.0125, "shaft"), (-0.560, -0.360, 0.0132, "leather"), (-0.360, -0.150, 0.0125, "shaft"), (-0.150, 0.170, 0.0132, "leather"), (0.170, neck, 0.0125, "shaft"))):
        add(cyl_between(f"shaft{i}", at(a), at(b), r, r, M[mat], ip.fewer(14, 7), cap=False))
        if mat == "leather" and bc.DETAIL == 1:              # its winding
            for sg in (1, -1):
                t = np.linspace(0, 1, 40)
                g = sg * t * 2 * math.pi * (b - a) / 0.040
                P = np.stack([GRIP.x + 0.0138 * np.cos(g), GRIP.y + 0.0138 * np.sin(g), GRIP.z + a + (b - a) * t], axis=1)
                add(ip.clump(f"winding{i}{sg}", P, np.stack([np.cos(g), np.sin(g), 0 * g], axis=1), 0.0042, 0.0011, M["dark_red"], across=2))
    for i, z in enumerate((-0.560, -0.360, -0.150, 0.170)):
        add(torus(f"shaft_ring{i}", at(z), 0.0142, 0.0036, M["gold"], seg=20, mseg=6))
    # butt: a gold cap and a steel spike
    add(lathe("butt_cap", [(low - 0.052, 0.0100), (low - 0.040, 0.0165), (low - 0.022, 0.0135), (low - 0.006, 0.0175), (low + 0.010, 0.0140), (low + 0.016, 0.0128)], at(0), M["gold"]))
    add(lathe("butt_spike", [(-SPEAR_BUTT, 0.0008), (-SPEAR_BUTT + 0.030, 0.0075), (low - 0.048, 0.0110)], at(0), M["steel"]))
    # socket
    add(lathe("socket", [(neck - 0.060, 0.0128), (neck - 0.056, 0.0170), (neck - 0.040, 0.0150), (neck + 0.020, 0.0165), (neck + 0.045, 0.0235), (neck + 0.066, 0.0225), (neck + 0.082, 0.0140), (neck + 0.120, 0.0105)], at(0), M["gold"]))
    for sg in (-1, 1):
        add(ellipsoid(f"spear_gem{sg}", at(neck + 0.056, y=0.0205 * sg), (0.0125, 0.0070, 0.0160), M["flame"], 16, 10))
    # horns: two flames of gold on either side of the socket
    for sx in (-1, 1):
        for i, (pts, w) in enumerate((([(0.012, 0.050), (0.052, 0.062), (0.082, 0.112), (0.076, 0.180), (0.096, 0.232)], 0.032), ([(0.010, 0.036), (0.046, 0.024), (0.076, 0.030), (0.098, 0.062)], 0.022), ([(0.010, 0.026), (0.032, -0.004), (0.056, -0.014)], 0.016))):
            P = ip.smooth([at(neck + z, x=sx * x) for x, z in pts], 14)
            add(ip.clump(f"horn{sx}{i}", P, np.array([(0.0, -1.0, 0.0)] * len(P)), [0.7 * w, w, 0.95 * w, 0.6 * w, 0.0], [0.0050, 0.0060, 0.0050, 0.0035, 0.0], M["gold"], across=5))
    # blade
    z0, z1 = neck + 0.090, SPEAR_TIP
    n = ip.fewer(30, 14)
    base = lambda t: np.interp(t, [0, 0.10, 0.24, 0.45, 0.75, 0.92, 1.0], [0.016, 0.034, 0.043, 0.036, 0.026, 0.014, 0.0005])           # noqa: E731
    for name, mat, rows_of in (("blade", "steel", None), ("blade_core", "flame", 1)):
        rows = []
        for i in range(n + 1):
            t = i / n if rows_of is None else 0.10 + 0.74 * i / n
            wave = 0.0105 * math.sin(2 * math.pi * (2.4 * t + 0.10)) * (1 - t) ** 0.5 * min(1.0, 6 * t)
            c = 0.62 * wave
            w = float(base(t))
            z = z0 + (z1 - z0) * t
            if rows_of is None:
                thick = 0.0085 * (1 - 0.75 * t)
                ring = [(c - w, 0), (c - 0.45 * w, -0.62 * thick), (c, -thick), (c + 0.45 * w, -0.62 * thick), (c + w, 0), (c + 0.45 * w, 0.62 * thick), (c, thick), (c - 0.45 * w, 0.62 * thick)]
            else:
                k = 0.36 * w * math.sin(math.pi * min(1.0, 0.06 + 0.94 * i / n)) ** 0.6
                thick = 0.0085 * (1 - 0.75 * t) + 0.0012
                ring = [(c - k, -0.72 * thick), (c, -thick), (c + k, -0.72 * thick), (c + k, 0.72 * thick), (c, thick), (c - k, 0.72 * thick)]
            rows.append([tuple(at(z, x=x, y=y)) for x, y in ring])
        o = facing(ip.grid_mesh(name, rows, M[mat], closed=True), (GRIP.x, GRIP.y))
        if rows_of is None:                                  # the flats are darker than the ground edges
            o.data.materials.append(M["steel_in"])
            for f in o.data.polygons:
                q = np.array([tuple(o.data.vertices[v].co) for v in f.vertices]) - np.array(tuple(GRIP))
                if len(q) == 4 and np.abs(q[:, 1]).min() > 1e-4:
                    f.material_index = 1
        bc.shade(o, True, 24)
        add(o)
    # the tassel
    k0 = at(neck - 0.066)
    add(torus("tassel_ring", k0, 0.0170, 0.0050, M["crimson"], seg=20, mseg=6))
    P0 = ip.smooth([k0 + Vector((0, 0.012, 0)), k0 + Vector((0.004, 0.034, -0.030)), k0 + Vector((0.006, 0.040, -0.110)), k0 + Vector((0.006, 0.040, -0.215))], 12)
    name = bc.spring("scarfTassel", ip.smooth(P0, 3), "spear")
    for i in range(7):
        a = 2 * math.pi * i / 7 + 0.3
        P = P0 + np.stack([np.interp(np.linspace(0, 1, 13), [0, 0.3, 1], [0.016, 0.018, 0.026]) * math.cos(a), np.interp(np.linspace(0, 1, 13), [0, 0.3, 1], [0.010, 0.016, 0.022]) * math.sin(a), 0.010 * np.sin(np.linspace(0, 1, 13) * 3 + i)], axis=1)
        add(ip.clump(f"tassel{i}", P, np.array([(math.cos(a), math.sin(a), 0.1)] * 13), [0.012, 0.020, 0.024, 0.022, 0.012, 0.0], [0.006, 0.010, 0.011, 0.010, 0.006, 0.0], M["crimson"] if i % 3 else M["dark_red"], across=3), name)
    bc.EXTRA_BONES["spear"] = (GRIP, GRIP + UP * 0.10, "hand.R")
    return parts


def hands(J, M):
    """Black gloves, the fingers closed: the right round the spear, the left ready to take it."""
    out = []
    for s, sx, c, a in (("R", -1, GRIP, UP), ("L", 1, GRIP_L, UP_L)):
        o = ip.fist(f"hand.{s}", J[f"wrist.{s}"], c, a, sx, M["leather"], r=0.0135 if s == "R" else 0.0095, size=1.06, step_mm=3.4, tris=1200)
        out.append((o, f"hand.{s}"))
    return out


def costume(J, fig, M):
    parts, cloth = coat(J, fig, M)
    return parts + waist(J, fig, cloth, M) + tails(J, fig, M) + armour(J, fig, M) + legs(J, fig, M) + spear(M) + hands(J, M)


def everything():
    M, J = mats(), rig()
    fig = figure(J)
    clothes = costume(J, fig, M)
    head, p = head_parts(M)
    return J, M, fig, clothes[:1] + p + hair(head, M) + clothes[1:]


# ---- clips ----------------------------------------------------------------------------------------------------------------------------------------
HAND = {"R": (WRIST_R, GRIP, UP), "L": (WRIST_L, GRIP_L, UP_L)}


def take(arm, side, f, point, up, pole, frame=None, roll=0.0):
    ap.take(arm, side, HAND[side], f, point, up, pole, frame=frame, roll=roll)


def slide(arm, f, by):
    ap.slide(arm, "spear", f, by)


def along(arm, f, by):
    return ap.along(arm, "spear", f, GRIP, UP, by)


PLANTED = dict(point=(-0.330, -0.165, 1.046), up=(-0.045, 0.030, 1.0), pole=(-0.60, 0.80, -0.30))             # upright, its butt on the ground


def on_hip(arm, f, k=0.0):
    """His left fist on the hip."""
    arm.pose.bones["hand.L"].rotation_mode = "QUATERNION"
    p = ap.on(arm, "hips", f, (0.208, 0.026, 1.072 + 0.004 * k))
    ap.reach(arm, "L", f, p, WRIST_L, (0.80, 0.62, 0.05))
    key_rot(arm.pose.bones["hand.L"], f, x=-18, z=-12)


def idle_keys(arm):
    """Weight on the right leg beside the planted spear, a fist on his hip."""
    P = arm.pose.bones
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        key_loc(P["hips"], f, (-0.016, -0.010 - 0.006 * k, 0))
        key_rot(P["hips"], f, z=-2.5, y=-7)
        key_rot(P["spine"], f, x=-1.0, z=2.0, y=2)
        key_rot(P["chest"], f, x=-3.5 - 2.0 * k, z=1.5, y=3)
        key_rot(P["head"], f, x=3.5 + 1.6 * k, z=-2.5, y=5 - 1.0 * k)
        key_rot(P["thigh.R"], f, x=1.0, z=1.5)
        key_rot(P["shin.R"], f, x=2)
        key_rot(P["thigh.L"], f, x=-10, z=7)
        key_rot(P["shin.L"], f, x=12)
        key_rot(P["foot.L"], f, x=-3, y=8)
        slide(arm, f, 0)
        take(arm, "R", f, **PLANTED)
        on_hip(arm, f, k)


def walk_keys(arm):
    bc.walk_keys(arm)
    ip.still(arm, "R")
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        slide(arm, f, 0)
        take(arm, "R", f, (-0.300, -0.170 - 0.045 * s, 1.105 + 0.010 * abs(s)), (-0.10, -0.24 - 0.07 * s, 0.96), (-0.6, 0.8, -0.3), frame="chest")


def run_keys(arm):
    """The spear level at his side, point first."""
    bc.run_keys(arm)
    ip.still(arm, "R")
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(2 * ph)
        slide(arm, f, -0.10)
        take(arm, "R", f, (-0.300, -0.030 + 0.050 * s, 1.085 + 0.010 * c), (0.04, -0.93, 0.16 + 0.03 * s), (-0.45, 0.9, 0.2), frame="chest")


def jump_keys(arm):
    bc.jump_keys(arm)
    ip.still(arm, "R")
    for f, p, up in ((1, (-0.330, -0.165, 1.046), (-0.045, 0.030, 1.0)), (9, (-0.330, 0.020, 1.060), (-0.08, -0.62, 0.78)), (13, (-0.350, -0.230, 1.330), (-0.05, -0.50, 0.86)), (19, (-0.360, -0.240, 1.420), (0.10, -0.72, 0.68)),
                     (26, (-0.350, -0.200, 1.300), (0.08, -0.80, 0.55)), (30, (-0.330, -0.100, 1.120), (-0.04, -0.60, 0.80)), (40, (-0.330, -0.165, 1.046), (-0.045, 0.030, 1.0))):
        slide(arm, f, 0)
        take(arm, "R", f, p, up, (-0.6, 0.8, -0.3), frame="chest")


def wave_keys(arm):
    bc.wave_keys(arm, side="L")
    ip.still(arm, "R")
    for f in (1, 8, 14, 20, 26, 32, 40):
        slide(arm, f, 0)
        take(arm, "R", f, **PLANTED)


def hit_keys(arm):
    bc.hit_keys(arm)
    ip.still(arm, "R")
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.7), (20, 0.0)):
        slide(arm, f, 0)
        take(arm, "R", f, Vector(PLANTED["point"]).lerp(Vector((-0.300, -0.260, 1.190)), k), (-0.045 + 0.30 * k, 0.03 - 0.25 * k, 1.0), PLANTED["pole"], frame="chest")


def _strike(arm, seq):
    """frame, turn (+ to his left), lean, stance, forward, down, right hand, shaft, slide, left hand (along the shaft, or a point in the chest's frame, or
    None: on the hip), and how far his legs are drawn up in the air"""
    P = arm.pose.bones
    for f, tn, lean, st, fwd, down, right, up, by, left, *air in seq:
        air = air[0] if air else 0.0
        lunge = st * step(np.array([-fwd]), 0.0, 0.16)[0]
        key_loc(P["hips"], f, (-0.016 * (1 - st), -0.010 * (1 - st) - down, -fwd))
        key_rot(P["hips"], f, y=-7 * (1 - st) + 20 * tn, z=-2.5 * (1 - st))
        key_rot(P["spine"], f, y=2 * (1 - st) + 13 * tn, x=-1.0 * (1 - st) + 9 * lean, z=2.0 * (1 - st))
        key_rot(P["chest"], f, y=3 * (1 - st) + 21 * tn, x=-3.5 * (1 - st) + 8 * lean, z=1.5 * (1 - st))
        key_rot(P["neck"], f, y=-16 * tn, x=-6 * lean)
        key_rot(P["head"], f, y=5 * (1 - st) - 36 * tn, x=3.5 * (1 - st) - 9 * lean, z=-2.5 * (1 - st))
        key_rot(P["thigh.L"], f, x=-10 * (1 - st) + st * (-34 - 32 * lunge) - 32 * air, z=7 * (1 - st), y=-20 * tn * st)
        key_rot(P["shin.L"], f, x=12 * (1 - st) + st * (28 + 36 * lunge) + 58 * air)
        key_rot(P["foot.L"], f, x=-3 * (1 - st) + st * (4 - 6 * lunge) + 24 * air, y=8 * (1 - st))
        key_rot(P["thigh.R"], f, x=1.0 * (1 - st) + st * (-2 + 38 * lunge) + 6 * air, z=1.5 * (1 - st) + 6 * st, y=-20 * tn * st)
        key_rot(P["shin.R"], f, x=2 * (1 - st) + st * (32 - 14 * lunge) + 44 * air)
        key_rot(P["foot.R"], f, x=st * (-22 + 20 * lunge) + 40 * air)
        slide(arm, f, by)
        if right is None:
            take(arm, "R", f, **PLANTED)
        else:
            q = Vector(right) + Vector((0, 0, -down * 0.8))
            take(arm, "R", f, q, up, (-0.75, 0.55, 0.05) if tn < 0 else (-0.65, 0.20, -0.75))
        if left is None:
            on_hip(arm, f)
        elif isinstance(left, float):
            q, way = along(arm, f, left - by)
            take(arm, "L", f, q, way, (0.75, 0.25, -0.70))
        else:
            ap.reach(arm, "L", f, ap.on(arm, "hips", f, left), WRIST_L, (0.70, 0.75, 0.0))
            key_rot(P["hand.L"], f, x=0)


@bc.hit(15)  # the spear at full stretch
def thrust_keys(arm):
    """Levelled in both hands and drawn back, then a lunge with the whole length of arm and shaft."""
    _strike(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, 0.0, None),
                  (5, -0.45, 0.2, 0.5, 0.02, 0.05, (-0.260, -0.140, 1.150), (0.16, -0.72, 0.60), 0.0, 0.34),
                  (9, -1.0, 0.1, 1.0, 0.07, 0.09, (-0.215, 0.215, 1.200), (0.10, -1.0, 0.02), -0.04, 0.44),
                  (12, -1.12, 0.0, 1.0, 0.09, 0.11, (-0.215, 0.275, 1.215), (0.105, -1.0, 0.00), -0.08, 0.50),
                  (15, 1.0, 1.0, 1.0, -0.17, 0.17, (-0.190, -0.650, 1.235), (0.105, -1.0, 0.015), 0.42, (0.420, 0.280, 1.120)),
                  (18, 1.0, 1.0, 1.0, -0.18, 0.175, (-0.190, -0.655, 1.230), (0.105, -1.0, 0.010), 0.44, (0.400, 0.300, 1.090)),
                  (23, 0.35, 0.5, 0.7, -0.08, 0.10, (-0.260, -0.330, 1.190), (0.09, -0.90, 0.40), 0.14, (0.330, 0.060, 1.060)),
                  (30, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, 0.0, None)])


@bc.hit(13)  # the blade crosses his front
def sweep_keys(arm):
    """Backhand: wound up to his left, then the spear goes round level at the length of his arm."""
    _strike(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, 0.0, None),
                  (5, 0.70, 0.3, 0.8, 0.00, 0.08, (0.000, -0.300, 1.120), (0.85, -0.50, 0.02), 0.0, 0.36),
                  (9, 1.15, 0.4, 1.0, 0.03, 0.13, (0.090, -0.270, 1.100), (0.92, 0.36, -0.10), 0.0, 0.32),
                  (11, 0.55, 0.45, 1.0, -0.05, 0.14, (-0.010, -0.440, 1.120), (0.78, -0.62, -0.04), 0.12, 0.44),
                  (13, -0.30, 0.45, 1.0, -0.13, 0.15, (-0.210, -0.560, 1.150), (0.00, -1.0, 0.03), 0.30, 0.58),
                  (15, -0.95, 0.25, 1.0, -0.14, 0.13, (-0.480, -0.360, 1.210), (-0.88, -0.46, 0.10), 0.36, (0.330, -0.120, 1.120)),
                  (18, -1.15, 0.10, 1.0, -0.12, 0.10, (-0.540, -0.080, 1.270), (-0.82, 0.54, 0.20), 0.36, (0.420, 0.120, 1.100)),
                  (24, -0.45, 0.15, 0.6, -0.06, 0.05, (-0.440, -0.220, 1.180), (-0.50, -0.30, 0.80), 0.14, (0.340, 0.040, 1.060)),
                  (32, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, 0.0, None)])


@bc.hit(19)  # the point goes into the ground under him
def dive_keys(arm):
    """Finisher: sinks, springs high with the spear over his shoulder, and comes down behind its point."""
    _strike(arm, [(1, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, 0.0, None),
                  (5, -0.60, 0.5, 0.9, 0.02, 0.18, (-0.240, 0.050, 1.150), (0.12, -0.88, 0.45), 0.0, 0.40),
                  (9, -1.05, 0.2, 1.0, 0.05, 0.17, (-0.220, 0.200, 1.260), (0.10, -0.90, 0.42), 0.0, 0.44),
                  (12, -0.85, -0.2, 1.0, -0.02, -0.18, (-0.230, 0.060, 1.560), (0.08, -0.99, 0.05), 0.0, 0.40, 0.5),
                  (16, -0.65, -0.3, 1.0, -0.12, -0.44, (-0.210, 0.000, 1.660), (0.08, -0.80, -0.58), 0.0, 0.38, 1.0),
                  (18, 0.20, 0.5, 1.0, -0.18, -0.12, (-0.190, -0.340, 1.480), (0.06, -0.70, -0.71), 0.0, 0.36, 0.6),
                  (19, 0.70, 1.15, 1.0, -0.21, 0.27, (-0.170, -0.560, 1.170), (0.06, -0.74, -0.67), 0.0, 0.32),
                  (25, 0.65, 1.05, 1.0, -0.21, 0.26, (-0.172, -0.555, 1.172), (0.06, -0.74, -0.67), 0.0, 0.32),
                  (31, 0.25, 0.4, 0.6, -0.08, 0.10, (-0.260, -0.330, 1.170), (0.07, -0.70, 0.70), 0.0, (0.330, 0.020, 1.060)),
                  (39, 0.0, 0.0, 0.0, 0.0, 0.0, None, None, 0.0, None)])


def recipe_kai():
    R = {"hips": (0.130, 0.106), "spine": (0.116, 0.088), "chest": (0.150, 0.110), "neck": 0.050, "shoulder": 0.056, "elbow": 0.042, "wrist": 0.034, "hip": 0.082, "knee": 0.055, "ankle": 0.040, "toe": 0.034}
    bc.COLLIDER.update(scale=1.15, shin=0.060)
    J, M, fig, parts = everything()
    # the collar and the coat as the tail of his hair feels them, the coat as the sash does
    bc.COLLIDER["extra"] += [("softCollar_onlyhairTail_onlycapeCord", "chest", (0, 0.012, 1.46), (0, 0.012, 1.535), 0.092), ("softBack_onlyhairTail_onlycapeCord", "chest", (0, 0.02, 1.34), (0, 0.02, 1.10), 0.108),
                             ("softHip_onlyclothSash", "thigh.L", tuple(J["hip.L"]), tuple(J["knee.L"]), 0.125)]
    clips = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Thrust": thrust_keys, "Combo2": sweep_keys, "Combo3": dive_keys}
    return J, R, M, parts, H, clips


STUDY = {"khead": lambda: head_parts(mats())[1], "khair": lambda: (lambda M: (lambda hd: hd[1] + hair(hd[0], M))(head_parts(M)))(mats()),
         "kfig": lambda: (lambda J: [(ap.sdf.mesh("fig", figure(J).field, (-0.5, -0.25, 0.0), (0.5, 0.2, 1.52), 0.007, mats()["skin"]), "skinned")])(rig()),
         "kspear": lambda: spear(mats()), "kall": lambda: everything()[3],
         "karms": lambda: (lambda J, M: (lambda fig: coat(J, fig, M)[0] + armour(J, fig, M) + hands(J, M))(figure(J)))(rig(), mats()), "klegs": lambda: (lambda J, M: legs(J, figure(J), M))(rig(), mats())}
