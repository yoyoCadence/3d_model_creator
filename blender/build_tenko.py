"""九尾天狐 Celestial Fox, the lord of the shrine above the clouds (build_monsters.py --char tenko).

What the shrine was built for. A white fox as tall as its gate: by day its coat is the colour of the clouds, but its legs and its nine tails wade in the
night, stars and all, and burn out in fox-fire. It still wears the straw rope, the bells and the gold it was given when people came.
"""
from __future__ import annotations

import math
import os

import numpy as np
from mathutils import Matrix, Vector

import beast_parts as be
import build_character as bc
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from beast_parts import unit
from build_character import make_mat, mirror_joints
from sdf import ball, blend, carve, cone, egg, tube

H = 3.2
A = lambda *p: np.array(p, dtype=float)                                                # noqa: E731
two = lambda fn: [fn(-1), fn(1)]                                                      # noqa: E731

# ---- joints -----------------------------------------------------------------------------------------------------------------------------------------
NECK = [A(0, -0.56, 1.53), A(0, -0.74, 1.80), A(0, -0.90, 2.06)]
SKULL = NECK[-1]
BIG = 1.20                                                     # the head is drawn small and grown round its joint with the neck
JAW = SKULL + BIG * A(0, -0.075, -0.035)
SH, EL, WR, PAW, TIP = A(0.165, -0.60, 1.19), A(0.180, -0.38, 0.85), A(0.170, -0.49, 0.34), A(0.170, -0.565, 0.070), A(0.170, -0.70, 0.040)
HIP, KNEE, HOCK, BALL, TOE = A(0.150, 0.52, 1.28), A(0.205, 0.24, 0.88), A(0.180, 0.76, 0.48), A(0.185, 0.655, 0.070), A(0.185, 0.51, 0.040)
ROOT = A(0, 0.80, 1.47)                                        # the root of the tails
NT = 9
FAN = np.radians([-86, -65, -44, -22, 0, 22, 44, 65, 86])      # how each lies in the fan, from straight up


def tail_line(k):
    """Nine points down a tail (rest): out of the back, up, and the tip nodding forward. In front and behind by turns, so that they do not touch."""
    f = FAN[k]
    r, back = A(math.sin(f), 0, math.cos(f)), A(0, 1, 0)
    big = 1.0 + 0.10 * math.cos(f)
    d = 0.10 * (k % 2)
    pts = [(0.0, 0.0), (0.08, 0.30), (0.40, 0.66 + d), (0.86, 0.86 + d), (1.34, 0.86 + d), (1.76, 0.66 + d), (2.02, 0.36 + d)]
    droop = A(0, 0, -0.16 * abs(math.sin(f)) ** 2)
    return [ROOT + A(0.055 * math.sin(f), 0, 0.045 * math.cos(f) - 0.02) + big * (r * a + back * b) + droop * min(1.0, a) for a, b in pts]


TAILS = [ip.smooth([tuple(p) for p in tail_line(k)], 48) for k in range(NT)]
CUT = (0, 9, 20, 30, 39, 48)                                   # where the tail bends: two bones that are posed, three that swing


def rig():
    J = mirror_joints({
        "hips": (0, 0.60, 1.44), "spine": (0, 0.22, 1.48), "chest": (0, -0.18, 1.47), "neck": tuple(NECK[0]), "head": tuple(SKULL), "head_top": tuple(SKULL + BIG * A(0, -0.42, -0.02)),
        "shoulder.L": tuple(SH), "elbow.L": tuple(EL), "wrist.L": tuple(WR), "hand_end.L": tuple(PAW),
        "hip.L": tuple(HIP), "knee.L": tuple(KNEE), "ankle.L": tuple(HOCK), "toe.L": tuple(BALL)})
    tails = [([f"tail{k}a", f"tail{k}b"], [TAILS[k][i] for i in CUT[:3]], "hips") for k in range(NT)]
    be.rig([(["neck2"], NECK[1:], "neck"), (["jaw"], [JAW, SKULL + BIG * A(0, -0.34, -0.07)], "head")] + tails
           + be.both([(["paw.L"], [PAW, TIP], "hand.L"), (["toes.L"], [BALL, TOE], "foot.L"), (["ear.L"], [SKULL + BIG * A(0.085, -0.01, 0.12), SKULL + BIG * A(0.135, 0.0, 0.38)], "head")]),
           parents={"head": "neck2"}, tails={"neck": tuple(NECK[1])})
    for k in range(NT):
        bc.spring(f"tail{k}", [tuple(TAILS[k][i]) for i in CUT[2:]], f"tail{k}b")
    return J


# ---- colours ------------------------------------------------------------------------------------------------------------------------------------------
def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.03, "noise_scale": 3.5, **k})                # noqa: E731
    M = dict(
        fur=m("fur", "#F1ECE4", 0.86), straw=m("straw", "#D3B06C", 0.88, bump="cloth", bump_strength=0.5), red=m("red", "#C4301C", 0.62), paint=m("paint", "#C7331D", 0.60, noise=0.0),
        gold=m("gold", "#DDA63E", 0.28, metal=0.92, bump="metal", bump_strength=0.10), paper=m("paper", "#F4F0E8", 0.85), dark=m("dark", "#17131F", 0.34), claw=m("claw", "#241F4C", 0.24),
        fang=m("fang", "#F2E9D6", 0.32, noise=0.02), gum=m("gum", "#8E3A44", 0.42), eye=m("eye", "#FFC94A", 0.14, noise=0.0, emit_strength=1.2), flame=m("flame", "#7FDCFF", 0.4, noise=0.0, emit_strength=1.8))
    p = mo.Paint(M["fur"])
    at = p.node("Attribute")
    at.attribute_name = "flow"                               # metres across the lie of the coat (two ways), and along it

    def laid(across, along):
        n = p.node("Mapping")
        n.inputs["Scale"].default_value = (across, across, along)
        p.put(n.inputs["Vector"], at.outputs["Vector"])
        return n.outputs["Vector"]
    hair = p.noise(1.0, 3, 0.62, at=laid(210, 7.0))
    lock = p.noise(1.0, 2, 0.5, at=laid(30, 4.2))
    p.lay(p.mul(p.step(p.noise(2.2, 4), 0.45, 0.70), 0.30), "#E4D9E6")
    p.lay(p.mul(p.step(p.attr("root"), 0.30, 1.0), 0.62), "#A79CC8")
    p.lay(p.mul(p.step(lock, 0.52, 0.34), 0.50), "#BEB3D6")
    p.lay(p.mul(p.step(hair, 0.50, 0.34), 0.42), "#A9A0C6")
    p.lay(p.mul(p.step(hair, 0.52, 0.70), 0.55), "#FFFDF7")
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.8), 0.45), "#988DBC")
    # where the night begins, strand by strand
    t = p.add(p.attr("night"), p.add(p.mul(p.math("SUBTRACT", lock, 0.5), 0.55), p.mul(p.math("SUBTRACT", hair, 0.5), 0.45)))
    p.lay(p.mul(p.step(t, 0.16, 0.42), 0.85), "#9A92DC")
    p.lay(p.step(t, 0.36, 0.62), "#3B3894")
    p.lay(p.step(t, 0.56, 0.86), "#121138")
    p.lay(p.mul(p.step(hair, 0.52, 0.72), p.mul(p.step(t, 0.5, 0.8), 0.45)), "#5A54BE")
    p.glow(p.mul(p.step(t, 0.42, 0.75), 0.05), "#4038C8", dark=False)
    v = p.node("TexVoronoi", Vector=p.stretch((1, 1, 1)), Scale=19.0)               # stars
    pick = p.node("SeparateColor")
    p.put(pick.inputs[0], v.outputs["Color"])
    size = p.add(0.020, p.mul(p.math("POWER", pick.outputs[0], 3.0), 0.085))
    star = p.mul(p.step(p.math("DIVIDE", v.outputs["Distance"], size), 1.0, 0.45), p.step(pick.outputs[1], 0.30, 0.36))
    p.glow(p.mul(star, p.step(t, 0.55, 0.80)), "#DDF0FF", dark=False)
    # and burns away
    f = p.add(p.attr("warmth"), p.add(p.mul(p.math("SUBTRACT", lock, 0.5), 0.5), p.mul(p.math("SUBTRACT", hair, 0.5), 0.35)))
    p.lay(p.step(f, 0.38, 0.78), "#3C7CF0")
    p.glow(p.mul(p.step(f, 0.30, 0.95), 0.95), p.ramp(f, (0.30, "#1B2496"), (0.55, "#1F6BEE"), (0.80, "#4FC2FF"), (1.10, "#C8F6FF")), dark=False)
    p.relief(p.add(p.mul(lock, 0.75), p.mul(hair, 0.45)), 0.75, 0.012)
    p = mo.Paint(M["gum"])
    p.lay(p.mul(p.step(p.noise(16, 4), 0.45, 0.65), 0.6), "#6A2434")
    p = mo.Paint(M["paint"])
    p.lay(p.mul(p.step(p.noise(30, 4), 0.48, 0.70), 0.35), "#8E1F14")
    p = mo.Paint(M["claw"])
    p.glow(p.mul(p.step(p.attr("warmth"), 0.45, 1.0), 0.8), "#6FD0FF", dark=False)
    p = mo.Paint(M["eye"])
    d = p.attr("warmth")                                      # (0 in the pupil .. 1 at the rim)
    p.ch["color"] = p.ramp(d, (0.0, "#0A0710"), (0.17, "#0A0710"), (0.25, "#C9601A"), (0.50, "#FFC23C"), (0.80, "#FFE9A0"), (0.92, "#8A3A12"), (1.0, "#140A12"))
    p.glow(p.mul(p.step(d, 0.20, 0.34), p.step(d, 1.0, 0.80)), p.ramp(d, (0.2, "#D8701A"), (0.55, "#FFC94A"), (0.9, "#E08A2C")), 0.8, dark=False)
    p = mo.Paint(M["flame"])
    w = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(12, 3), 0.5), 0.4))
    p.glow(1.0, p.ramp(w, (0.0, "#F2FFFF"), (0.25, "#8FE6FF"), (0.6, "#3C8CFF"), (1.0, "#3338D8")), dark=False)
    return M


# ---- the body ------------------------------------------------------------------------------------------------------------------------------------------
def boxed(f, lo, hi):
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    f.centre, f.reach = (lo + hi) / 2, (hi - lo) / 2
    return f


def trunk():
    f = blend(0.15, egg((0, -0.27, 1.42), (0.225, 0.42, 0.300)), egg((0, 0.17, 1.455), (0.175, 0.42, 0.205)), egg((0, 0.56, 1.40), (0.200, 0.30, 0.225)), egg((0, -0.50, 1.38), (0.185, 0.23, 0.270)))
    f = blend(0.13, f, tube([(*NECK[0], 0.195), (*(NECK[0] * 0.5 + NECK[1] * 0.5), 0.165), (*NECK[1], 0.142), (*NECK[2], 0.118)]))
    for q in (-1, 1):
        s = A(q, 1, 1)
        f = blend(0.09, f, egg(A(0.135 * q, -0.50, 1.24), (0.105, 0.175, 0.265), (0.30, 0, 0)))
        f = blend(0.09, f, egg(HIP * s + (0.020 * q, -0.06, -0.14), (0.110, 0.215, 0.290), (-0.42, 0, 0)), tube([(*(HIP * s), 0.13), (*(KNEE * s), 0.088)]))
    return f


def paw(b, wide=1.0):
    """Four toes about the ball of a foot."""
    f = blend(0.022, ball(b + (0, 0.0, 0.0), 0.052), egg(b + (0, -0.055, -0.012), (0.066 * wide, 0.070, 0.045)))
    tips = []
    for x, y in ((-0.054, -0.105), (-0.019, -0.140), (0.019, -0.140), (0.054, -0.105)):
        c = b + (x * wide, y, -0.026)
        f = blend(0.014, f, egg(c, (0.0235, 0.038, 0.030), (0, 0, x * 2.5)))
        tips.append((c + (x * 0.10, -0.030, 0.004), (x * 2.2, -1.0, -0.35)))
    return f, tips


def foreleg():
    f = blend(0.05, tube([(*(SH + (0.005, 0.02, -0.02)), 0.112), (*(SH * 0.45 + EL * 0.55), 0.094), (*EL, 0.074)]), ball(EL + (0, 0.022, 0.012), 0.062))
    f = blend(0.035, f, tube([(*EL, 0.074), (*(EL * 0.70 + WR * 0.30), 0.066), (*(EL * 0.25 + WR * 0.75), 0.047), (*WR, 0.047), (*(WR * 0.45 + PAW * 0.55), 0.043), (*PAW, 0.047)]), ball(WR + (0, 0.010, 0), 0.050))
    g, tips = paw(PAW)
    return blend(0.03, f, g), tips


def hindleg():
    f = blend(0.05, tube([(*(HIP * 0.30 + KNEE * 0.70), 0.108), (*KNEE, 0.086)]), tube([(*KNEE, 0.084), (*(KNEE * 0.72 + HOCK * 0.28 + (0, 0.02, 0)), 0.076), (*(KNEE * 0.30 + HOCK * 0.70), 0.045), (*HOCK, 0.041)]))
    f = blend(0.030, f, ball(HOCK + (0, 0.012, 0.012), 0.046), tube([(*HOCK, 0.042), (*(HOCK * 0.5 + BALL * 0.5), 0.040), (*BALL, 0.046)]))
    g, tips = paw(BALL, 0.95)
    return blend(0.03, f, g), tips


def bones_of():
    B = {"hips": (A(0, 0.78, 1.42), A(0, 0.38, 1.46), 0.20), "spine": (A(0, 0.38, 1.46), A(0, 0.02, 1.47), 0.20), "chest": (A(0, 0.02, 1.47), A(0, -0.50, 1.46), 0.24),
         "neck": (NECK[0], NECK[1], 0.17), "neck2": (NECK[1], NECK[2], 0.13)}
    for s, q in (("L", 1), ("R", -1)):
        m = A(q, 1, 1)
        B[f"thigh.{s}"], B[f"shin.{s}"] = ((HIP + A(0.02, -0.04, -0.10)) * m, KNEE * m, 0.10), (KNEE * m, HOCK * m, 0.055)
        B[f"foot.{s}"], B[f"toes.{s}"] = (HOCK * m, BALL * m, 0.040), ((BALL + A(0, -0.035, -0.01)) * m, (BALL + A(0, -0.14, -0.03)) * m, 0.036)
        B[f"upper_arm.{s}"], B[f"forearm.{s}"] = ((SH + A(0, 0.03, -0.05)) * m, EL * m, 0.090), (EL * m, WR * m, 0.055)
        B[f"hand.{s}"], B[f"paw.{s}"] = (WR * m, PAW * m, 0.042), ((PAW + A(0, -0.035, -0.01)) * m, (PAW + A(0, -0.14, -0.03)) * m, 0.036)
    return B


def lie(P):
    """The way the coat lies: back along the body, down the neck and the chest, down the legs."""
    P = np.atleast_2d(P)
    leg = sdf.step(-P[:, 2], -1.16, -0.92)
    neck = sdf.step(-P[:, 1] + 0.45 * (P[:, 2] - 1.5), 0.42, 0.66)
    side = np.clip(np.abs(P[:, 0]) / 0.2, 0, 1)
    d = np.stack([0.10 * np.sign(P[:, 0]) * side, np.full(len(P), 1.0), -0.30 - 0.25 * side], axis=1)
    front = sdf.step(-P[:, 1], 0.50 + 0.0 * P[:, 2], 0.72 + 0.0 * P[:, 2]) * (P[:, 2] < 1.95)
    down = np.stack([0.18 * np.sign(P[:, 0]) * side, 0.45 - 0.55 * front, np.full(len(P), -1.0)], axis=1)
    d = d * (1 - neck[:, None]) + down * neck[:, None]
    d = d * (1 - leg[:, None]) + np.array([0, 0.16, -1.0]) * leg[:, None]
    return d / np.linalg.norm(d, axis=1, keepdims=True)


def flow(o, P=None):
    """For the shader: a place's coordinates across the lie of the coat and along it."""
    P = sdf.points(o) if P is None else P
    leg = sdf.step(-P[:, 2], -1.22, -0.90)[:, None]
    body = np.stack([P[:, 0] * 1.0 + 0.2 * P[:, 2], P[:, 2] * 0.95 + 0.31 * P[:, 1], P[:, 1] * 0.95 - 0.31 * P[:, 2]], axis=1)
    down = np.stack([P[:, 0], P[:, 1] + 0.16 * P[:, 2], -P[:, 2]], axis=1)
    a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", (body * (1 - leg) + down * leg).astype(np.float32).ravel())
    return o


def scatter(P, gap, rng):
    """Points of P no nearer to one another than gap (one number each), in no order."""
    gap = np.broadcast_to(gap, len(P)) * (1.0 if bc.DETAIL > 0.6 else 1.28)
    keep = []
    for i in rng.permutation(len(P)):
        if not keep or np.min(np.linalg.norm(P[keep] - P[i], axis=1)) > gap[i]:
            keep.append(i)
    return np.array(keep)


def lock(M, root, n, way, L, w, thick, lift=0.35, sag=0.25, field=None, night=0.0, warm=0.0, curl=0.0, across=4, name="lock"):
    """One lock of the coat: out of the skin at `root` (n: its normal), along `way`, falling a little. night, warm: at the root and at the tip."""
    way, n = unit(way), unit(n)
    t = np.linspace(0, 1, 6)
    side = np.cross(way, n)
    P = np.array([root - n * 0.012 + (way * u + n * lift * (u - 0.75 * u * u) + A(0, 0, -sag) * u * u + side * curl * u * u) * L for u in t])
    if field is not None:
        P[1:] = ip.push_out(field, P[1:], thick * 0.35)
    P = ip.smooth(P, 6)
    o = ip.clump(name, P, np.array([n + way * 0.05] * len(P)), [0.45 * w, 0.95 * w, w, 0.72 * w, 0.0], [0.3 * thick, thick, thick, 0.7 * thick, 0.0], M["fur"], across=across)
    Q = sdf.points(o)
    u = np.linalg.norm(Q[:, None] - P[None], axis=2).argmin(1) / (len(P) - 1)
    mo.note(o, "root", np.clip(1 - 1.5 * u, 0, 1))
    mo.note(o, "night", np.interp(u, [0, 1], np.broadcast_to(night, 2)))
    mo.note(o, "warmth", np.interp(u, [0, 1], np.broadcast_to(warm, 2)))
    g = np.empty(len(Q) * 3, np.float32)
    o.data.attributes["grain"].data.foreach_get("vector", g)
    g = g.reshape(-1, 3)
    a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.stack([g[:, 0], g[:, 2], g[:, 1] / 0.045], axis=1).astype(np.float32).ravel())
    # lit as the body it covers, more than lock by lock
    me = o.data
    own = np.empty(len(Q) * 3, np.float32)
    me.vertices.foreach_get("normal", own)
    N = 0.35 * own.reshape(-1, 3) + 0.80 * n
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    a = me.attributes.new("field_normal", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", N.astype(np.float32).ravel())
    return o


def shade_of(P):
    """How far into the night a place is: the legs wade in it."""
    return np.clip(sdf.step(-P[:, 2], -0.95, -0.30) * 1.05, 0, 1)


def body(M):
    out, B, rng = [], bones_of(), np.random.default_rng(12)
    base = trunk()
    f = lambda P: base(P) + 0.007 * mo.fbm(P * 5.0, 3, 4)                                                                    # noqa: E731
    o = mo.piece("trunk", boxed(f, (-0.42, -1.06, 0.80), (0.42, 0.95, 2.22)), M["fur"], 9000, 0.022, wear=0.02)
    mo.note(o, "root", 0.35)
    mo.note(o, "night", shade_of(sdf.points(o)))
    flow(o)
    o["texel"] = 0.8                                         # (most of it is under the coat)
    be.lump(o, B, 0.06)
    out.append((o, "skinned"))
    # the coat: longer about the neck and chest, long behind the thighs, close on the back
    P = sdf.points(o)
    P = P[(P[:, 2] > 0.90) & (P[:, 0] > -0.02)]
    N = sdf.normals(f, P)
    ruff = sdf.step(-P[:, 1] + 0.30 * (P[:, 2] - 1.5), 0.30, 0.55) * sdf.step(P[:, 2], 1.05, 1.30)
    rump = sdf.step(P[:, 1] - 0.35 * (P[:, 2] - 1.2), 0.52, 0.72)
    low = sdf.step(-N[:, 2], 0.35, 0.8) * (1 - ruff)
    gap = 0.086 + 0.014 * ruff - 0.006 * low
    way = lie(P)
    for i in scatter(P, gap, rng):
        p, n, r = P[i], N[i], ruff[i]
        if n[1] < -0.2 and p[2] > 2.04:                      # (under the head)
            continue
        L = (0.25 + 0.17 * r + 0.10 * rump[i]) * rng.uniform(0.85, 1.18)
        w = (0.080 + 0.030 * r) * rng.uniform(0.85, 1.15)
        d = way[i] + rng.normal(0, 0.10, 3)
        d = unit(d - n * (d @ n))
        for q in ((1, -1) if p[0] > 0.035 else (0,)):
            m = A(q, 1, 1)
            o = lock(M, p * m, n * m, d * m, L, w, 0.013 + 0.013 * r, lift=0.13 + 0.26 * r + 0.14 * rump[i], sag=0.08 + 0.12 * r, field=f, night=(shade_of(p[None])[0], shade_of((p + d * L)[None])[0]), curl=rng.uniform(-0.18, 0.18), across=3 if r > 0.5 else 2)
            o["texel"] = 0.9
            be.lump(o, B, 0.06)
            out.append((o, "skinned"))
    # legs
    side = []
    for name, (g, tips), box, claw_bone in (("foreleg", foreleg(), ((0.02, -0.80, 0.0), (0.33, -0.22, 1.30)), "paw.L"), ("hindleg", hindleg(), ((0.05, 0.10, 0.0), (0.34, 0.90, 1.02)), "toes.L")):
        h = lambda P, g=g: np.maximum(g(P) + 0.0035 * mo.fbm(P * 11, 2, 8), 0.004 - P[:, 2])                                      # noqa: E731
        o = mo.piece(name, boxed(h, *box), M["fur"], 3400, 0.0105, wear=0.010)
        mo.note(o, "root", 0.10)
        mo.note(o, "night", shade_of(sdf.points(o)))
        mo.note(o, "warmth", 0.30 * sdf.step(-sdf.points(o)[:, 2], -0.10, -0.02))
        flow(o)
        keep = {k: v for k, v in B.items() if k.endswith(".L") and (k[:4] in ("uppe", "fore", "hand", "paw.")) == (name == "foreleg") or k in ("chest", "hips")[name == "hindleg":][:1]}
        be.lump(o, keep, 0.028)
        side.append((o, "skinned"))
        for c, w in tips:
            w = unit(w)
            t = np.linspace(0, 1, 6)
            c0 = np.asarray(c) - w * 0.010
            Q = np.array([c0 + (w * u + A(0, 0, -0.30) * u * u) * 0.062 for u in t])
            cl = fp.rope("claw", Q, 0.0125 * (1 - t) ** 0.6 + 0.001, M["claw"], sides=6)
            mo.note(cl, "warmth", np.clip((sdf.points(cl) - c0) @ w / 0.055, 0, 1))
            side.append((cl, claw_bone))
        # feathers behind the leg
        rows = [(EL + A(0, 0.045, 0.02), 0.20, 0.080), (EL * 0.72 + WR * 0.28 + A(0, 0.052, 0), 0.19, 0.070), (EL * 0.42 + WR * 0.58 + A(0, 0.040, 0), 0.16, 0.058), (EL * 0.12 + WR * 0.88 + A(0, 0.038, 0), 0.12, 0.046)] if name == "foreleg" else \
               [(KNEE * 0.72 + HOCK * 0.28 + A(0, 0.075, -0.02), 0.20, 0.080), (KNEE * 0.38 + HOCK * 0.62 + A(0, 0.030, 0.02), 0.17, 0.066), (HOCK + A(0, 0.030, 0.03), 0.16, 0.056), (HOCK * 0.55 + BALL * 0.45 + A(0, 0.034, 0), 0.12, 0.046)]
        for c, L, w in rows:
            for x in (-0.030, 0.0, 0.030):
                r, _ = sdf.snap(h, np.array([c + A(x, 0.02, rng.uniform(-0.02, 0.02))]), 0.0, steps=8), 0
                n = sdf.normals(h, r)[0]
                ln = L * rng.uniform(0.85, 1.15) * (1.15 if x == 0 else 0.9)
                o = lock(M, r[0], n, (x * 3, 0.55, -1.0), ln, w, 0.014, lift=0.25, sag=0.05, field=h, night=(shade_of(r)[0], min(1, shade_of(r - (0, 0, ln))[0] + 0.05)), curl=rng.uniform(-0.1, 0.1))
                be.lump(o, keep, 0.028)
                side.append((o, "skinned"))
    return out, side, f


# ---- the tails ----------------------------------------------------------------------------------------------------------------------------------------
def tails(M):
    """Nine: white where they leave the body, then night, then fire. A full soft body, and locks that break its outline."""
    rng, out = np.random.default_rng(14), []
    n = 48
    for k in range(NT):
        Q = np.array(TAILS[k])
        t = np.linspace(0, 1, n + 1)
        r = np.interp(t, [0, 0.10, 0.28, 0.50, 0.70, 0.85, 0.95, 1.0], [0.050, 0.062, 0.115, 0.165, 0.182, 0.158, 0.100, 0.012]) * (1.0 if k % 2 else 1.06)
        D = np.gradient(Q, axis=0)
        L1 = np.linalg.norm(D, axis=1).sum()
        D /= np.linalg.norm(D, axis=1, keepdims=True)
        bones = {f"tail{k}a": (Q[CUT[0]], Q[CUT[1]], 0.0), f"tail{k}b": (Q[CUT[1]], Q[CUT[2]], 0.0)}
        for i, (a, b) in enumerate(zip(CUT[2:], CUT[3:])):
            bones[f"spring_tail{k}_{i}"] = (Q[a], Q[b], 0.0)

        def near(P, Q=Q):
            return np.argmin(np.linalg.norm(P[:, None] - Q[None], axis=2), axis=1)

        def skin(o, e):                                      # by the place along the tail, eased over each joint
            u = e.astype(float)
            W, names = np.zeros((5, len(u))), list(bones)
            x = np.interp(u, [0, *[(a + b) / 2 for a, b in zip(CUT, CUT[1:])], n], [0, 0, 1, 2, 3, 4, 4])
            i = np.clip(np.floor(x).astype(int), 0, 3)
            f = x - i
            f = f * f * (3 - 2 * f)
            W[i, np.arange(len(u))] += 1 - f
            W[i + 1, np.arange(len(u))] += f
            sdf.skin(o, dict(zip(names, W)))

        def dress(o, e, root):
            u = e / n
            mo.note(o, "night", np.interp(u, [0, 0.24, 0.50, 0.74, 1.0], [0, 0.02, 0.45, 0.95, 1.0]))
            mo.note(o, "warmth", np.interp(u, [0, 0.72, 0.88, 1.0], [0, 0.0, 0.45, 0.95]))
            mo.note(o, "root", root)
        sides = 18 if bc.DETAIL > 0.6 else 12
        U, rows, u = [], [], np.cross(D[0], (0.3, 0, 1.0))
        for a in range(n + 1):
            u = unit(u - D[a] * (u @ D[a]))
            U.append((u, np.cross(D[a], u)))
            rows.append([Q[a] + (u * math.cos(g) + U[a][1] * math.sin(g)) * r[a] * (1 + 0.060 * math.sin(5 * g + a * 0.30) + 0.035 * math.sin(9 * g - a * 0.42)) for g in np.linspace(0, 2 * math.pi, sides, endpoint=False)])
        step = 1 if bc.DETAIL > 0.6 else 2
        core = ip.grid_mesh("tail", rows[::step], M["fur"], closed=True)
        Z = sdf.points(core)
        e = near(Z)
        ring = np.tile(np.linspace(0, 2 * math.pi, sides, endpoint=False), len(rows[::step]))
        a_ = core.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
        a_.data.foreach_set("vector", np.stack([0.15 * np.cos(ring), 0.15 * np.sin(ring) + 3.1 * k, e / n * L1], axis=1).astype(np.float32).ravel())
        bc.shade(core, True, 180)
        dress(core, e, 0.30)
        skin(core, e)
        core["texel"] = 0.62
        out.append((core, "skinned"))
        rings = range(6, n, 6 if bc.DETAIL > 0.6 else 8)
        for a in rings:
            m = 7 if a < 0.8 * n else 6
            for b in range(m):
                g = 2 * math.pi * (b + 0.5 * ((a // 6) % 2)) / m + rng.uniform(-0.2, 0.2)
                o_ = U[a][0] * math.cos(g) + U[a][1] * math.sin(g)
                long = rng.uniform(8, 11) * (1.0 if a < 0.8 * n else 0.75)
                line, way = [], []
                for q, h in zip((0, 0.35, 0.7, 1.0), (0.72, 1.00, 1.07, 1.16)):
                    w = a + long * q
                    i = min(n, int(round(w)))
                    c = Q[i] + (D[-1] * (w - n) / n * L1 if w > n else 0)
                    line.append(c + o_ * (max(r[i], 0.05 * (1 - q)) * h))
                P = ip.smooth(line, 7)
                wd = 0.040 + 0.40 * r[a]
                o = ip.clump("tuft", P, np.array([o_] * len(P)), [0.3 * wd, wd, 0.82 * wd, 0.0], [0.005, 0.020, 0.016, 0.0], M["fur"], across=2)
                Z = sdf.points(o)
                e = near(Z)
                u_ = np.linalg.norm(Z[:, None] - P[None], axis=2).argmin(1) / (len(P) - 1)
                dress(o, np.clip(e + 3.0 * u_, 0, n), np.clip(0.9 - 1.4 * u_, 0, 1))
                skin(o, e)
                gr = np.empty(len(Z) * 3, np.float32)
                o.data.attributes["grain"].data.foreach_get("vector", gr)
                gr = gr.reshape(-1, 3)
                a_ = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
                a_.data.foreach_set("vector", np.stack([gr[:, 0], gr[:, 2], gr[:, 1] / 0.045], axis=1).astype(np.float32).ravel())
                N = Z - (Q[e] - D[e] * 0.05)
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
                a_ = o.data.attributes.new("field_normal", "FLOAT_VECTOR", "POINT")
                a_.data.foreach_set("vector", N.astype(np.float32).ravel())
                o["texel"] = 0.62
                out.append((o, "skinned"))
    return out


# ---- the head ----------------------------------------------------------------------------------------------------------------------------------------
def at(x, y, z):
    """Head coordinates: x across, y forward from the joint (the muzzle drawn long and pushed in), z up."""
    return SKULL + A(x, -ahead(y), z)


def ahead(y, back=False):
    y = np.asarray(y, dtype=float)
    return np.where(y > 0.16, 0.16 + (y - 0.16) * (1 / 0.80 if back else 0.80), y)


def lip(y):
    """Where the mouth closes, by how far forward."""
    return np.interp(y, [0.0, 0.17, 0.22, 0.30, 0.40, 0.50], [-0.010, -0.012, -0.034, -0.043, -0.040, -0.034])


EYE, RE = lambda q: at(0.079 * q, 0.196, 0.066), 0.0285                                  # noqa: E731
LOOK = lambda q: unit(A(0.80 * q, -0.60, 0.10))                                                   # noqa: E731


def eye_axes(q):
    """Across the eye from the nose outward (and up: it slants), and up it."""
    n = LOOK(q)
    a = unit(np.cross(A(0, 0, 1), n) * q)
    b = np.cross(n, a) * q
    b = b if b[2] > 0 else -b
    c, s = math.cos(math.radians(24)), math.sin(math.radians(24))
    return n, a * c + b * s, b * c - a * s


def brush(name, field, pts, widths, mat, lift=0.0016, n=14, across=4):
    """A stroke of paint laid on a surface: fine edges at any resolution of the mesh below."""
    P = np.array(ip.smooth([tuple(p) for p in pts], n))
    P = sdf.snap(field, P, 0.0, steps=10, most=0.05)
    N = sdf.normals(field, P)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.cross(T, N)
    w = np.interp(np.linspace(0, 1, n + 1), np.linspace(0, 1, len(widths)), widths)
    K = np.linspace(-1, 1, across + 1)
    Z = np.array([P[i] + S[i] * w[i] / 2 * k for i in range(n + 1) for k in K])
    Z = sdf.snap(field, Z, 0.0, steps=6, most=0.02)
    off = np.tile(lift * (1 - 1.7 * np.abs(K) ** 4), n + 1)
    Z = Z + sdf.normals(field, Z) * off[:, None]
    m = across + 1
    o = ip.grid_mesh(name, [[tuple(p) for p in Z[i:i + m]] for i in range(0, len(Z), m)], mat)
    me = o.data
    me.update()
    if np.mean([p.normal @ Vector(tuple(N[p.vertices[0] // m])) for p in me.polygons]) < 0:
        me.flip_normals()
    bc.shade(o, True, 180)
    o["cloth"] = True
    o["texel"] = 1.6
    return o


def head(M):
    out, rng = [], np.random.default_rng(21)
    s = at
    up = blend(0.055, egg(s(0, 0.075, 0.060), (0.132, 0.150, 0.118)), tube([(*s(0, 0.150, 0.036), 0.092), (*s(0, 0.250, 0.006), 0.066), (*s(0, 0.360, -0.006), 0.0505), (*s(0, 0.450, -0.008), 0.0400)]),
               *two(lambda q: egg(s(0.082 * q, 0.080, 0.000), (0.068, 0.098, 0.074))))
    up = blend(0.020, up, *two(lambda q: tube([(*s(0.030 * q, 0.270, 0.062), 0.013), (*s(0.052 * q, 0.220, 0.092), 0.018), (*s(0.094 * q, 0.140, 0.126), 0.020), (*s(0.112 * q, 0.07, 0.130), 0.018)])),      # the brow
               *two(lambda q: tube([(*s(0.050 * q, 0.260, 0.018), 0.012), (*s(0.088 * q, 0.180, 0.022), 0.020), (*s(0.124 * q, 0.090, 0.050), 0.024)])))                                                                # the cheekbone
    neck = tube([(*(SKULL + (0, 0.10, -0.12)), 0.115), (*s(0, 0.02, 0.02), 0.112)])
    solid = blend(0.05, up, neck)
    cut = lambda P: lip(ahead(SKULL[1] - P[:, 1], True)) - (P[:, 2] - SKULL[2])                                                                 # noqa: E731  (> 0 below the lips)
    f = lambda P: -sdf.smin(-solid(P), -(cut(P) - 1.6 * np.clip(0.15 - (SKULL[1] - P[:, 1]), 0, 1)), 0.007)                                            # noqa: E731
    f = carve(f, blend(0.008, *two(lambda q: ball(EYE(q) + LOOK(q) * 0.006, 0.031))), 0.006)
    skin = f

    def lids(P):
        d = np.full(len(P), 1.0)
        for q in (-1, 1):
            n, a, b = eye_axes(q)
            v = P - EYE(q)
            r, x, y = np.linalg.norm(v, axis=1), v @ a / RE, v @ b / RE
            shell = np.maximum(r - (RE + 0.0085), (RE - 0.004) - r)
            top, bottom = 0.50 * np.sqrt(np.clip(1 - ((x + 0.12) / 1.12) ** 2, 0, 1)) + 0.04 * x, -0.44 * np.sqrt(np.clip(1 - ((x - 0.04) / 1.0) ** 2, 0, 1)) + 0.10 * x
            d = np.minimum(d, np.maximum(shell, np.minimum(top - y, y - bottom) * RE))
        return d
    f = blend(0.005, f, lids)
    f = carve(f, blend(0.01, egg(s(0, 0.31, -0.046), (0.036, 0.125, 0.026)), egg(s(0, 0.18, -0.040), (0.056, 0.08, 0.034))), 0.008)               # the palate
    o = mo.piece("skull", boxed(f, (-0.20, SKULL[1] - 0.53, SKULL[2] - 0.24), (0.20, SKULL[1] + 0.20, SKULL[2] + 0.21)), M["fur"], 7800, 0.0068, wear=0.010)
    P = sdf.points(o)
    y = SKULL[1] - P[:, 1]
    mo.note(o, "root", 0.10 + 0.5 * sdf.step(-y, -0.02, 0.10))
    mo.note(o, "night", 0)
    Z = P - SKULL
    a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.stack([Z[:, 0] * 1.4, Z[:, 2] * 1.4, Z[:, 1]], axis=1).astype(np.float32).ravel())
    o["texel"] = 2.0
    out.append((o, "head"))
    # the lower jaw
    low0 = blend(0.028, *two(lambda q: tube([(*s(0.066 * q, 0.060, -0.036), 0.042), (*s(0.048 * q, 0.170, -0.056), 0.029), (*s(0.027 * q, 0.320, -0.061), 0.0205), (*s(0.010 * q, 0.415, -0.057), 0.0185)])), tube([(*s(0, 0.10, -0.066), 0.036), (*s(0, 0.40, -0.062), 0.019)]))
    low = lambda P: -sdf.smin(-low0(P), cut(P) + 0.004, 0.006)                                                                   # noqa: E731
    low = carve(low, egg(s(0, 0.27, -0.030), (0.027, 0.13, 0.022)), 0.006)
    o = mo.piece("jaw", boxed(low, (-0.14, SKULL[1] - 0.46, SKULL[2] - 0.14), (0.14, SKULL[1] + 0.01, SKULL[2] + 0.0)), M["fur"], 2400, 0.0062, wear=0.008)
    P = sdf.points(o)
    mo.note(o, "root", 0.12)
    mo.note(o, "night", 0)
    Z = P - SKULL
    a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.stack([Z[:, 0] * 1.4, Z[:, 2] * 1.4, Z[:, 1]], axis=1).astype(np.float32).ravel())
    o["texel"] = 1.6
    out.append((o, "jaw"))
    for g, bone, box in ((blend(0.01, egg(s(0, 0.30, -0.030), (0.033, 0.150, 0.013)), egg(s(0, 0.14, -0.030), (0.052, 0.09, 0.026))), "head", ((-0.07, SKULL[1] - 0.47, SKULL[2] - 0.075), (0.07, SKULL[1] + 0.0, SKULL[2] + 0.01))),
                         (egg(s(0, 0.25, -0.052), (0.034, 0.165, 0.016)), "jaw", ((-0.06, SKULL[1] - 0.44, SKULL[2] - 0.08), (0.06, SKULL[1] - 0.07, SKULL[2] - 0.02)))):
        out.append((mo.piece("gums", boxed(g, *box), M["gum"], 420, 0.008), bone))
    tq = np.array(ip.smooth([tuple(s(0, 0.13, -0.044)), tuple(s(0, 0.24, -0.040)), tuple(s(0, 0.295, -0.040)), tuple(s(0, 0.325, -0.043))], 5))
    t = np.linspace(0, 1, len(tq))
    out.append((fp.rope("tongue", tq, 0.0185 * (1 - t) ** 0.4 + 0.004, M["gum"], sides=8), "jaw"))
    # nose
    g = blend(0.008, egg(s(0, 0.478, 0.006), (0.0265, 0.021, 0.0185)), *two(lambda q: ball(s(0.012 * q, 0.488, 0.001), 0.0135)))
    g = carve(g, blend(0.002, *two(lambda q: egg(s(0.0145 * q, 0.503, 0.003), (0.0058, 0.010, 0.0046), (0, 0, 0.5 * q)))), 0.004)
    out.append((mo.piece("nose", boxed(g, s(-0.04, 0.53, -0.03), s(0.04, 0.44, 0.04)), M["dark"], 700, 0.0036), "head"))
    # eyes, their rims, and the paint about them
    for q in (-1, 1):
        n, a, b = eye_axes(q)
        o = bc.ellipsoid("eyeball", tuple(EYE(q)), (RE, RE, RE), M["eye"], 28, 20)
        Z = np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) - EYE(q)
        x, y = Z @ a / RE, Z @ b / RE
        v = np.where(Z @ n > 0, np.maximum(np.clip(np.sqrt((x * 4.6) ** 2 + (y * 1.0) ** 2) * 0.26, 0, 0.62), np.clip((np.hypot(x, y) - 0.52) * 1.7, 0, 1)), 1.0)
        mo.note(o, "warmth", v)
        o["texel"] = 2.6
        out.append((o, "head"))
        e = lambda x, y, c=EYE(q), n=n, a=a, b=b: c + (a * x + b * y + n * 0.9) * RE                                            # noqa: E731
        out.append((brush("liner", f, [e(-1.45, -0.30), e(-0.90, 0.10), e(-0.15, 0.62), e(0.62, 0.60), e(1.20, 0.38), e(1.75, 0.55)], [0.003, 0.009, 0.0125, 0.0125, 0.011, 0.001], M["dark"], 0.0022), "head"))
        out.append((brush("liner", f, [e(-1.42, -0.32), e(-0.80, -0.46), e(-0.05, -0.62), e(0.70, -0.38), e(1.18, 0.20)], [0.003, 0.0065, 0.0075, 0.0070, 0.004], M["dark"], 0.0020), "head"))
        out.append((brush("rouge", f, [e(-0.55, 0.62), e(0.25, 1.08), e(1.10, 0.98), e(1.95, 1.06), e(3.00, 1.75)], [0.003, 0.012, 0.0165, 0.015, 0.001], M["paint"], 0.0020), "head"))
        out.append((brush("rouge", f, [e(-0.20, -0.98), e(0.75, -0.86), e(1.60, -0.10), e(2.60, 0.62)], [0.002, 0.0095, 0.012, 0.001], M["paint"], 0.0020), "head"))
        out.append((brush("stripe", f, [s(0.105 * q, 0.150, -0.012), s(0.122 * q, 0.090, -0.004), s(0.135 * q, 0.030, 0.012)], [0.002, 0.015, 0.001], M["paint"], 0.0020), "head"))
        out.append((brush("stripe", f, [s(0.100 * q, 0.140, -0.040), s(0.118 * q, 0.080, -0.036), s(0.130 * q, 0.025, -0.026)], [0.002, 0.012, 0.001], M["paint"], 0.0020), "head"))
        out.append((brush("lipline", f, [s(0.030 * q, 0.470, -0.024), s(0.044 * q, 0.360, -0.031), s(0.060 * q, 0.260, -0.030), s(0.090 * q, 0.180, -0.004)], [0.004, 0.007, 0.008, 0.001], M["dark"], 0.0016), "head"))
    # the mark on its brow: a flame, gold in vermilion
    B = lambda x, z: s(x, 0.262 - 1.05 * (z - 0.070), z)                                                                                 # noqa: E731
    for pts, w in (([(0, 0.084), (0, 0.118), (0, 0.146), (0, 0.180)], [0.002, 0.021, 0.014, 0.001]), *[([(0.007 * q, 0.090), (0.027 * q, 0.110), (0.032 * q, 0.132), (0.024 * q, 0.156)], [0.002, 0.013, 0.010, 0.001]) for q in (-1, 1)]):
        out.append((brush("mark", f, [B(*p) for p in pts], w, M["paint"], 0.0022), "head"))
    out.append((brush("mark", f, [B(0, 0.094), B(0, 0.116), B(0, 0.140)], [0.001, 0.0090, 0.001], M["gold"], 0.0038), "head"))
    # teeth
    for row in (1, -1):
        for q in (-1, 1):
            for i, y in enumerate(np.linspace(0.205, 0.425 if row > 0 else 0.405, 9)):
                z = float(lip(np.array(y))) + row * 0.004
                p, ok = sdf.cast(solid if row > 0 else low0, [(0.2 * q, SKULL[1] - ahead(y), SKULL[2] + z + row * 0.006)], (-q, 0, 0), reach=0.2)
                if not ok[0]:
                    continue
                big = 2.6 if i == 7 else 1.0
                L, r = 0.0130 * big * rng.uniform(0.9, 1.1), 0.0052 * (0.55 + 0.45 * big)
                c = p[0] + A(-0.0100 * q, 0, row * 0.004)
                t = np.linspace(0, 1, 5)
                Q = np.array([c + (A(0.08 * q, -0.06, -row) * u + A(-0.04 * q, 0.14, 0) * u * u) * L for u in t])
                out.append((fp.rope("tooth", Q, r * (1 - t) ** 0.6 + 0.0004, M["fang"], sides=6), "head" if row > 0 else "jaw"))
    out += ears(M) + cheeks(M, f)
    grow = Matrix.Translation(Vector(SKULL)) @ Matrix.Diagonal((BIG, BIG, BIG, 1)) @ Matrix.Translation(-Vector(SKULL))
    for o, _ in out:
        o.data.transform(o.matrix_world)                      # (the eyeballs have a place of their own)
        o.matrix_world = Matrix.Identity(4)
        o.data.transform(grow)
    return out


def ears(M):
    """Tall, cupped to the front, dark at the tips; fur in them."""
    out, rng = [], np.random.default_rng(4)
    for q in (-1, 1):
        s, b = (lambda x, y, z, q=q: at(x * q, y, z)), "ear.L" if q > 0 else "ear.R"
        inn, out_, rear, tip = s(0.018, 0.050, 0.150), s(0.158, 0.040, 0.070), s(0.098, -0.045, 0.100), s(0.172, 0.000, 0.395)
        edge = lambda a, off, u: a * (1 - u) + tip * u + off * 4 * u * (1 - u)                                                                   # noqa: E731
        parts = []
        for a, off in ((inn, A(-0.028 * q, -0.016, 0.012)), (out_, A(0.040 * q, -0.012, -0.006))):
            U = np.linspace(0, 0.97, 6)                          # (short of the tip, where a triangle would have no area)
            for u, v in zip(U, U[1:]):
                parts += [sdf.sheet(edge(a, off, u), edge(rear, A(0, 0.012, 0), u), edge(a, off, v), 0.0095), sdf.sheet(edge(rear, A(0, 0.012, 0), u), edge(a, off, v), edge(rear, A(0, 0.012, 0), v), 0.0095)]
        f = blend(0.018, *parts)
        o = mo.piece("ear", boxed(f, np.minimum(s(-0.05, 0.10, 0.04), s(0.25, -0.10, 0.43)), np.maximum(s(-0.05, 0.10, 0.04), s(0.25, -0.10, 0.43))), M["fur"], 1900, 0.0052, wear=0.008)
        P = sdf.points(o)
        z = (P[:, 2] - SKULL[2] - 0.10) / 0.295
        mo.note(o, "root", 0.0)
        mo.note(o, "night", np.clip(sdf.step(z, 0.45, 1.0) * 1.0, 0, 1))
        a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
        a.data.foreach_set("vector", np.stack([P[:, 0] * 1.3, P[:, 1] * 1.3, P[:, 2]], axis=1).astype(np.float32).ravel())
        o["texel"] = 1.3
        out.append((o, b))
        for i in range(9):                                    # tufts in the cup
            u = i / 8
            r = s(0.055 + 0.070 * u, 0.012 - 0.030 * math.sin(math.pi * u), 0.135 - 0.030 * u)
            o = lock(M, r, A(0.1 * q * (2 * u - 1), -1, 0.1), (q * (0.10 + 0.35 * (u - 0.5)), -0.12, 1.0), 0.15 * (1 - 0.5 * abs(u - 0.45)) * rng.uniform(0.85, 1.2), 0.030, 0.008, lift=0.10, sag=0.0, across=2)
            out.append((o, b))
        # gold: two rings through the edge, a red cord with a bell
        for k, z in enumerate((0.215, 0.262)):
            c = out_ + (tip - out_) * ((z - 0.070) / 0.325) + A(0.026 * q, -0.006, 0)
            ring = [c + 0.020 * (A(math.cos(g) * q, 0, 0) + A(0, 0.35, 0.94) * math.sin(g)) for g in np.linspace(0, 2 * math.pi, 18, endpoint=False)]
            out.append((fp.rope("ring", ring, 0.0042, M["gold"], closed=True, sides=7), b))
    return out


def cheeks(M, f):
    """The ruff of the face: long at the cheeks, sweeping back; short tufts between the ears and over the nape."""
    out, rng = [], np.random.default_rng(8)
    s = at
    for q in (-1, 1):
        for row, (y0, L, n, w) in enumerate(((0.075, 0.24, 7, 0.062), (0.020, 0.27, 7, 0.070), (-0.035, 0.25, 6, 0.070))):
            for i in range(n):
                g = math.radians(np.interp(i / (n - 1), [0, 1], [38, -72]) + rng.uniform(-4, 4))           # up the side of the head .. under the jaw
                far = s(0.32 * math.cos(g) * q, y0, 0.02 + 0.32 * math.sin(g))
                p, ok = sdf.cast(f, [far], unit(s(0, y0, 0.02) - far), reach=0.34)
                if not ok[0]:
                    continue
                nrm = sdf.normals(f, p)[0]
                way = A(0.42 * math.cos(g) * q, 0.95, -0.42 + 0.25 * math.sin(g))
                o = lock(M, p[0], nrm, way - nrm * (way @ nrm) * 0.5, L * (0.75 + 0.45 * math.cos(g + 0.45)) * rng.uniform(0.9, 1.12), w, 0.015, lift=0.34, sag=0.22, field=f, curl=0.10 * q * rng.uniform(-1, 1))
                out.append((o, "head"))
    for i in range(16):                                       # the nape
        x = rng.uniform(-0.085, 0.085)
        y0 = rng.uniform(-0.07, 0.075)
        p, ok = sdf.cast(f, [s(x, y0 - 0.05, 0.36)], (0, -0.1, -1), reach=0.40)
        if ok[0]:
            nrm = sdf.normals(f, p)[0]
            o = lock(M, p[0], nrm, (x * 2, 1.0, -0.15), 0.17 * rng.uniform(0.8, 1.25), 0.052, 0.013, lift=0.40, sag=0.25, field=f, curl=rng.uniform(-0.15, 0.15))
            out.append((o, "head"))
    return out


# ---- what it was given --------------------------------------------------------------------------------------------------------------------------------
def gifts(M, f):
    """The straw rope of the shrine about its neck, with bells, papers and a red cord; gold bands on its forelegs."""
    out = []
    c, up = NECK[0] * 0.30 + NECK[1] * 0.70, unit(NECK[1] - NECK[0])
    c = c + A(0, -0.01, 0)
    x, y = A(1, 0, 0), unit(np.cross(up, A(1, 0, 0)))
    n, turns, rr = 108, 9, 0.250
    ring = lambda a, r=rr, h=0.0: c + (x * math.cos(a) + y * math.sin(a) * 1.02) * r + up * (h - 0.040 * math.sin(a - 0.0) * (1 if y[1] < 0 else -1))                                         # noqa: E731
    for k in range(3):
        P = []
        for i in range(n):
            a = 2 * math.pi * i / n
            g = a * turns + 2 * math.pi * k / 3
            P.append(ring(a, rr + 0.0215 * math.cos(g), 0.0215 * math.sin(g)))
        o = fp.rope("shimenawa", P, 0.0275, M["straw"], closed=True, sides=7)
        out.append((o, "neck"))
    front = -math.pi / 2 if y[1] > 0 else math.pi / 2         # the side of the chest
    for k, d in enumerate((-0.95, -0.55, 0.55, 0.95, 1.65, -1.65)):          # papers
        a = front + d
        o0 = ring(a, rr + 0.066, -0.028)
        away = unit(A(*(ring(a, 1.0) - c)) * (1, 1, 0))
        sd = unit(np.cross(A(0, 0, 1), away))
        nm = f"scarfPaper{k}"
        bc.spring(nm, [tuple(o0), tuple(o0 + A(0, 0, -0.12) + away * 0.02), tuple(o0 + A(0, 0, -0.26) + away * 0.03)], "neck")
        rows = []
        for i in range(4):
            for e in (0, 1):
                m = o0 + A(0, 0, -0.066 * i - 0.064 * e) + away * (0.014 + 0.010 * i + 0.006 * (i % 2)) + sd * (0.022 * ((i % 2) * 2 - 1) * 0.6)
                rows.append([m - sd * 0.026, m + sd * 0.026])
        o = ip.grid_mesh("shide", rows, M["paper"])
        bc.solidify(o, 0.003)
        bc.apply_modifiers(o)
        bc.shade(o, True, 20)
        o["cloth"] = True
        out.append((o, "spring:" + nm))
    # the great bell, two red tassels beside it
    o0 = ring(front, rr + 0.012, -0.034)
    away = unit((ring(front, 1.0) - c) * (1, 1, 0))
    b0 = o0 + away * 0.052 + A(0, 0, -0.075)
    bell = carve(ball(b0, 0.066), blend(0.002, tube([(*(b0 + A(-0.05, 0, -0.030) + away * 0.05), 0.0065), (*(b0 + A(0.05, 0, -0.030) + away * 0.05), 0.0065)]), ball(b0 + A(0, 0, -0.030) + away * 0.060, 0.013)), 0.003)
    bell = blend(0.004, bell, *[tube([(*(b0 + (x * math.cos(g) + away * math.sin(g)) * 0.0665 + A(0, 0, h)), 0.0042) for g in np.linspace(0, 2 * math.pi, 25)]) for h in (0.004,)])
    out.append((mo.piece("bell", boxed(bell, b0 - 0.09, b0 + 0.09), M["gold"], 1500, 0.0068), "neck"))
    out.append((fp.rope("loop", [b0 + A(0.018 * math.cos(g), 0, 0.074 + 0.018 * math.sin(g)) for g in np.linspace(0, 2 * math.pi, 14, endpoint=False)], 0.006, M["gold"], closed=True, sides=6), "neck"))
    for q in (-1, 1):
        r0 = o0 + A(0.055 * q, 0, -0.005) + away * 0.030
        nm = f"scarfCord{'L' if q > 0 else 'R'}"
        P = [r0, r0 + A(0.030 * q, 0, -0.10) + away * 0.02, r0 + A(0.040 * q, 0, -0.22) + away * 0.02, r0 + A(0.042 * q, 0, -0.29) + away * 0.02, r0 + A(0.044 * q, 0, -0.45) + away * 0.02]
        bc.spring(nm, [tuple(P[0]), tuple(P[2]), tuple(P[4])], "neck")
        out.append((fp.rope("cord", ip.smooth([tuple(p) for p in P[:4]], 8), 0.0085, M["red"], sides=6), "spring:" + nm))
        out.append((bc.ellipsoid("knot", tuple(P[3]), (0.018, 0.018, 0.016), M["gold"], 12, 8), "spring:" + nm))
        out.append((fp.rope("tassel", [P[3] + A(0, 0, z) for z in (-0.004, -0.020, -0.060, -0.130, -0.165)], [0.012, 0.022, 0.026, 0.031, 0.026], M["red"], sides=11), "spring:" + nm))
    side = []
    for a0, b0, bone, u, r in ((EL, WR, "forearm.L", 0.80, 0.0555), (HOCK, BALL, "foot.L", 0.42, 0.0500)):                      # bands, a bead each
        p, d = a0 + (b0 - a0) * u, unit(b0 - a0)
        e1 = unit(np.cross(d, A(1, 0, 0)))
        e2 = np.cross(d, e1)
        for h, th in ((-0.017, 0.0075), (0.0, 0.0050), (0.017, 0.0075)):
            side.append((fp.rope("band", [p + d * h + (e1 * math.cos(g) + e2 * math.sin(g)) * (r + 0.002 * (h == 0)) for g in np.linspace(0, 2 * math.pi, 28, endpoint=False)], th, M["gold"], closed=True, sides=7), bone))
        side.append((bc.ellipsoid("bead", tuple(p + A(r + 0.010, 0, 0)), (0.0115, 0.017, 0.017), M["red"], 14, 10), bone))
    return out, side


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------------
# every number of a pose. Feet (F: front, H: hind): where the ball stands, the lean of the long foot (deg, more = heel up), the bend of the toes.
# The tails: fan (1 = as at rest, 0 = all in one), lift (deg, forward over the back), curl (deg more at the second bone), a wave through them
# (deg, and where in it, in rounds), side (deg).
STAND = dict(hip=(0, 0, -0.03), pel=(0, 0, 0), spn=(0, 0, 0), chs=(0, 0, 0), nk=(0, 0), hd=(6, 0, 0), jaw=0.0, ear=0.0,
             FL=(0.165, -0.56, 0.070, 0, 0), FR=(-0.165, -0.50, 0.070, 0, 0), HL=(0.185, 0.70, 0.070, 0, 0), HR=(-0.185, 0.60, 0.070, 0, 0),
             fan=1.0, lift=0.0, curl=0.0, amp=0.0, ph=0.0, side=0.0)


def solve(p, v):
    p.move("hips", v["hip"])
    p.turn("hips", *v["pel"])
    p.turn("spine", *v["spn"])
    p.turn("chest", *v["chs"])
    p.turn("neck", v["nk"][0], 0, v["nk"][1])
    p.turn("neck2", v["nk"][0], 0, v["nk"][1])
    p.face("head", *v["hd"])
    p.turn("jaw", v["jaw"])
    for s, q in (("L", 1), ("R", -1)):
        m = A(q, 1, 1)
        p.turn(f"ear.{s}", -v["ear"], 0.25 * v["ear"] * q, 0)
        x, y, z, lean, toe = v["H" + s]
        got = p.reach(f"thigh.{s}", f"shin.{s}", A(x, y, z) + be.turn_matrix(-lean) @ ((HOCK - BALL) * m), A(0.10 * q, -1, 0.10))
        p.aim(f"foot.{s}", A(x, y, z) - got, (1, 0, 0), (1, 0, 0))
        p.face(f"toes.{s}", x=toe)
        x, y, z, lean, toe = v["F" + s]
        wrist = A(x, y, z) + be.turn_matrix(-lean) @ ((WR - PAW) * m)
        sh = p.at(f"upper_arm.{s}")
        slide = np.clip(0.34 * (wrist[1] - sh[1] - 0.11), -0.10, 0.08)                   # the shoulder blade swings with the leg
        rise = np.clip(0.5 * (0.80 - (sh[2] - wrist[2])), 0, 0.10)
        p.move(f"upper_arm.{s}", A(0, slide, rise))
        got = p.reach(f"upper_arm.{s}", f"forearm.{s}", wrist, A(0.05 * q, 1, 0.05))
        p.aim(f"hand.{s}", A(x, y, z) - got, (1, 0, 0), (1, 0, 0))
        p.face(f"paw.{s}", x=toe)
    H0 = p.of("hips")
    for k in range(NT):
        f, w = FAN[k], 2 * math.pi * (v["ph"] + 0.11 * k)
        g = f * v["fan"]
        lift = v["lift"] + v["amp"] * math.sin(w)
        D = H0 @ be.turn_matrix(lift) @ be.turn_matrix(0, math.degrees(g - f) + v["side"] + 0.5 * v["amp"] * math.cos(w * 1.0 + 1.0), 0)
        p.D[f"tail{k}a"] = D
        axis = D @ A(math.cos(f), 0, -math.sin(f))                                        # bent within its own plane
        p.D[f"tail{k}b"] = np.array(Matrix.Rotation(math.radians(v["curl"] + 1.3 * v["amp"] * math.sin(w - 0.9)), 3, Vector(axis))) @ D


def idle_keys(arm):
    """Breathing; the tails never still, the ears turn, now and then the head."""
    B = lambda ph, **k: dict(amp=6.0, ph=ph, **k)                                                                                      # noqa: E731
    be.film(arm, STAND, [(1, B(0)), (25, B(0.25, hip=(0.012, 0, -0.045), chs=(1.0, 0, 0), nk=(-2, 4), hd=(5, 10, 0), ear=6)), (49, B(0.5, hip=(0, 0, -0.03), nk=(0, 1), hd=(7, 0, 0))),
                         (73, B(0.75, hip=(-0.012, 0, -0.045), chs=(1.0, 0, 0), nk=(-2, -5), hd=(4, -14, 3), ear=-5)), (97, B(1.0))], solve)


def step(ph, stand):
    """One foot's round: on the ground for `stand` of it (1 ahead .. -1 behind), then through the air: (forward, height)."""
    ph %= 1.0
    if ph < stand:
        return 1 - 2 * ph / stand, 0.0
    u = (ph - stand) / (1 - stand)
    return -1 + 2 * (u * u * (3 - 2 * u)), math.sin(math.pi * u)


def gait(arm, frames, stand, reach, lift, phases, body_at, lead=0.0, n=16):
    keys = []
    for i in range(n + 1):
        t = i / n
        k = {}
        for foot, off in phases.items():
            q, hind = (1 if foot[1] == "L" else -1), foot[0] == "H"
            y, z = step(t + off, stand)
            y0 = 0.62 if hind else -0.56
            behind = max(0.0, -y - 0.35)
            k[foot] = (0.135 * q, y0 - reach * y - lead * (0 if hind else 1), 0.070 + lift * z, (46 if hind else 30) * behind * (z == 0) + (40 if hind else 70) * z, (28 if hind else 34) * z)
        k.update(body_at(t))
        keys.append((1 + round(i * (frames - 1) / n), k))
    be.film(arm, STAND, keys, solve, 2, loop=True)


def walk_keys(arm):
    c = lambda t, a=0.0: math.cos(2 * math.pi * (t + a))                                                                                # noqa: E731
    gait(arm, 37, 0.62, 0.27, 0.15, dict(HL=0.0, FL=0.78, HR=0.5, FR=0.28),
         lambda t: dict(hip=(0.018 * c(t, 0.2), 0, -0.055 + 0.012 * c(2 * t)), pel=(0, 3 * c(t, 0.2), 4 * c(t)), spn=(0, 0, -3 * c(t)), chs=(1.5 * c(2 * t, 0.3), -2 * c(t, 0.2), -4 * c(t)), nk=(3 + 1.5 * c(2 * t, 0.4), 2 * c(t)), hd=(8 + 1.5 * c(2 * t), 0, 0), amp=7.0, ph=t, lift=-6.0))


def run_keys(arm):
    """A gallop: the hind feet together under it, a long reach, the back closing and opening."""
    c = lambda t, a=0.0: math.cos(2 * math.pi * (t + a))                                                                                # noqa: E731
    gait(arm, 17, 0.36, 0.50, 0.26, dict(HL=0.0, HR=0.90, FL=0.48, FR=0.36),
         lambda t: dict(hip=(0, 0, -0.10 + 0.055 * c(t, 0.38)), pel=(-9 * c(t, 0.02), 0, 0), spn=(-9 * c(t, 0.04), 0, 0), chs=(10 * c(t, 0.08), 0, 0), nk=(16 + 5 * c(t, 0.15), 0), hd=(12 + 4 * c(t, 0.1), 0, 0), jaw=8.0, ear=26.0, fan=0.42, lift=-46.0 + 6 * c(t, 0.1), curl=-14.0, amp=5.0, ph=t),
         lead=0.06, n=16)


CROUCH = dict(hip=(0, 0.10, -0.30), pel=(4, 0, 0), chs=(6, 0, 0), nk=(16, 0), hd=(4, 0, 0), ear=30.0, FL=(0.19, -0.66, 0.070, 0, 0), FR=(-0.19, -0.60, 0.070, 0, 0), HL=(0.20, 0.62, 0.070, 14, 0), HR=(-0.20, 0.54, 0.070, 14, 0))
STRETCH = dict(hip=(0, 0, 0.06), pel=(-6, 0, 0), spn=(-6, 0, 0), chs=(-4, 0, 0), nk=(20, 0), hd=(8, 0, 0), jaw=22.0, ear=30.0, FL=(0.13, -1.12, 0.62, 78, 20), FR=(-0.13, -1.00, 0.52, 82, 24), HL=(0.16, 1.24, 0.52, 86, 40), HR=(-0.16, 1.14, 0.44, 90, 40), fan=0.35, lift=-52.0, curl=-18.0)


def jump_keys(arm):
    """Down, away, all four gathered, and down on the forefeet first (the game drives this clip by height: take-off 13, top 19, falling 26, touch-down 28)."""
    be.film(arm, STAND, [(1, {}), (8, CROUCH), (13, {**STRETCH, "pel": (-20, 0, 0)}), (19, {**STRETCH, "pel": (-4, 0, 0), "FL": (0.14, -0.86, 0.70, 95, 40), "FR": (-0.14, -0.78, 0.66, 95, 40), "HL": (0.17, 0.72, 0.52, 60, 30), "HR": (-0.17, 0.66, 0.48, 60, 30), "lift": -20.0, "fan": 0.7}),
                         (26, dict(hip=(0, 0, 0.0), pel=(12, 0, 0), chs=(4, 0, 0), nk=(4, 0), hd=(10, 0, 0), jaw=12.0, ear=16.0, FL=(0.17, -0.80, 0.10, -8, -10), FR=(-0.17, -0.74, 0.10, -8, -10), HL=(0.18, 0.80, 0.50, 60, 20), HR=(-0.18, 0.72, 0.46, 60, 20), lift=16.0, fan=1.1)),
                         (30, {**CROUCH, "lift": 22.0, "curl": 10.0}), (40, {})], solve)


def hit_keys(arm):
    be.film(arm, STAND, [(1, {}), (4, dict(hip=(0.03, 0.10, -0.08), pel=(-3, 0, 4), chs=(-4, 4, -5), nk=(-10, -10), hd=(-22, -28, 16), jaw=26.0, ear=40.0, lift=-18.0, fan=0.8)),
                         (9, dict(hip=(0.02, 0.08, -0.12), nk=(-4, -7), hd=(-8, -18, 8), jaw=14.0, ear=30.0, lift=8.0)), (20, {})], solve)


@bc.hit(14)
def wave_keys(arm):
    """The cry: chest out, muzzle to the sky, the nine tails wide open and shaking."""
    call = dict(hip=(0, 0.05, -0.02), pel=(-9, 0, 0), chs=(-7, 0, 0), nk=(-12, 0), hd=(-46, 0, 0), jaw=34.0, ear=34.0, fan=1.12, lift=14.0, curl=8.0, FL=(0.18, -0.56, 0.070, 0, 0), FR=(-0.18, -0.54, 0.070, 0, 0))
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.02, -0.14), chs=(5, 0, 0), nk=(18, 0), hd=(34, 0, 0), ear=20.0, fan=0.6, lift=-26.0)), (14, {**call, "amp": 3.0, "ph": 0.0}), (20, {**call, "amp": 8.0, "ph": 0.5, "hd": (-48, 4, 0)}),
                         (26, {**call, "amp": 8.0, "ph": 1.0, "hd": (-46, -4, 0)}), (32, {**call, "amp": 8.0, "ph": 1.5, "hd": (-48, 3, 0)}), (38, {**call, "amp": 5.0, "ph": 2.0, "jaw": 24.0}), (50, dict(ph=2.5))], solve)


@bc.hit(13)
def swipe_keys(arm):
    """One forepaw drawn back past the ear and raked across, the shoulders behind it."""
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0.02, 0.14, -0.06), pel=(-10, 0, -4), chs=(-8, 0, -14), nk=(6, 8), hd=(8, 20, 0), jaw=12.0, ear=24.0, FL=(0.42, -0.66, 1.05, 100, 30), FR=(-0.18, -0.52, 0.070, 0, 0), lift=-10.0, side=-8.0)),
                         (10, dict(hip=(0.0, 0.04, -0.06), pel=(-6, 0, -2), chs=(-4, 0, -6), nk=(8, 4), hd=(12, 8, 0), jaw=26.0, ear=30.0, FL=(0.46, -1.10, 0.86, 60, -10), FR=(-0.18, -0.54, 0.070, 0, 0), lift=2.0, side=0.0)),
                         (13, dict(hip=(-0.02, -0.12, -0.16), pel=(3, 0, 5), chs=(8, 0, 14), nk=(14, -8), hd=(16, -14, 0), jaw=30.0, ear=34.0, FL=(-0.02, -1.22, 0.30, 24, -10), FR=(-0.22, -0.56, 0.070, 4, 0), lift=14.0, side=8.0)),
                         (17, dict(hip=(-0.03, -0.10, -0.16), pel=(3, 0, 6), chs=(7, 0, 15), nk=(12, -8), hd=(12, -12, 0), jaw=14.0, ear=24.0, FL=(-0.16, -0.98, 0.10, 12, 0), FR=(-0.22, -0.56, 0.070, 4, 0), lift=8.0, side=6.0)), (28, {})], solve)


@bc.hit(17)
def lash_keys(arm):
    """The nine tails drawn up, then thrown over its head at the ground in front."""
    be.film(arm, STAND, [(1, {}), (6, dict(hip=(0, 0.04, -0.10), nk=(6, 0), hd=(10, 0, 0), ear=20.0, fan=0.75, lift=-30.0, curl=-20.0)), (12, dict(hip=(0, -0.02, -0.02), pel=(8, 0, 0), chs=(2, 0, 0), nk=(4, 0), hd=(8, 0, 0), jaw=10.0, ear=30.0, fan=0.95, lift=26.0, curl=-26.0)),
                         (17, dict(hip=(0, -0.06, -0.20), pel=(16, 0, 0), chs=(-4, 0, 0), nk=(22, 0), hd=(14, 0, 0), jaw=24.0, ear=40.0, fan=0.86, lift=92.0, curl=34.0, FL=(0.24, -0.66, 0.070, 0, 0), FR=(-0.24, -0.62, 0.070, 0, 0))),
                         (24, dict(hip=(0, -0.06, -0.20), pel=(15, 0, 0), chs=(-3, 0, 0), nk=(21, 0), hd=(12, 0, 0), jaw=12.0, ear=36.0, fan=0.88, lift=88.0, curl=30.0, FL=(0.24, -0.66, 0.070, 0, 0), FR=(-0.24, -0.62, 0.070, 0, 0))), (31, dict(lift=30.0, curl=-10.0, fan=0.9)), (40, {})], solve)


@bc.hit(15)
def pounce_keys(arm):
    """Off its hind legs and down with both forefeet (held in the air by the game: 9)."""
    be.film(arm, STAND, [(1, {}), (6, CROUCH), (10, {**STRETCH, "pel": (-26, 0, 0), "FL": (0.16, -1.02, 1.10, 40, -10), "FR": (-0.16, -0.96, 1.05, 40, -10)}),
                         (15, dict(hip=(0, -0.14, -0.26), pel=(12, 0, 0), chs=(8, 0, 0), nk=(20, 0), hd=(18, 0, 0), jaw=30.0, ear=36.0, FL=(0.20, -0.86, 0.070, 0, 0), FR=(-0.20, -0.82, 0.070, 0, 0), HL=(0.22, 0.66, 0.070, 10, 0), HR=(-0.22, 0.60, 0.070, 10, 0), lift=40.0, curl=12.0, fan=1.05)),
                         (20, dict(hip=(0, -0.10, -0.24), pel=(9, 0, 0), chs=(6, 0, 0), nk=(16, 0), hd=(14, 0, 0), jaw=12.0, ear=26.0, FL=(0.20, -0.86, 0.070, 0, 0), FR=(-0.20, -0.82, 0.070, 0, 0), lift=20.0)), (32, {})], solve)


@bc.hit(14)
def cast_keys(arm):
    """Sits down and calls the fires: the tails a wheel behind it (the game holds the middle)."""
    sit = dict(hip=(0, 0.20, -0.62), pel=(-44, 0, 0), spn=(-4, 0, 0), chs=(6, 0, 0), nk=(20, 0), hd=(2, 0, 0), ear=6.0, FL=(0.115, -0.40, 0.070, 0, 0), FR=(-0.115, -0.38, 0.070, 0, 0), HL=(0.26, 0.42, 0.070, -14, 0), HR=(-0.26, 0.38, 0.070, -14, 0), fan=1.18, lift=34.0, curl=16.0)
    be.film(arm, STAND, [(1, {}), (10, {**sit, "hd": (18, 0, 0), "fan": 0.6}), (14, {**sit, "hd": (-10, 0, 0), "jaw": 12.0}), (22, {**sit, "amp": 5.0, "ph": 0.25}), (30, {**sit, "amp": 5.0, "ph": 0.5}), (38, {**sit, "amp": 5.0, "ph": 0.75}), (46, {**sit, "amp": 5.0, "ph": 1.0}), (58, dict(ph=1.25))], solve)


def leap_keys(arm):
    """Through the air at full stretch (held)."""
    be.film(arm, STAND, [(1, {**STRETCH, "ph": 0.0, "amp": 3.0}), (9, {**STRETCH, "hip": (0, 0, 0.08), "ph": 0.5, "amp": 3.0}), (17, {**STRETCH, "ph": 1.0, "amp": 3.0})], solve)


@bc.hit(12)
def fall_keys(arm):
    """It staggers, folds its legs, lays its head on its paws, and the tails close over it."""
    down = dict(hip=(0.05, 0.06, -1.02), pel=(0, 10, 4), spn=(0, 4, 0), chs=(2, 4, 4), nk=(30, 14), hd=(8, 14, 26), ear=30.0, FL=(0.24, -0.98, 0.080, 82, 0), FR=(-0.14, -1.02, 0.080, 82, 0), HL=(0.40, 0.18, 0.090, 74, 0), HR=(-0.24, 0.16, 0.090, 74, 0), fan=0.62, lift=-58.0, curl=-10.0, side=-6.0)
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0, 0.08, -0.06), pel=(-6, 0, 0), chs=(-6, 0, 0), nk=(-14, 6), hd=(-38, 10, 12), jaw=30.0, ear=40.0, lift=20.0, fan=1.1)),
                         (15, dict(hip=(0.03, 0.02, -0.30), pel=(4, 5, 2), chs=(6, 2, 2), nk=(16, 8), hd=(12, 10, 10), jaw=14.0, ear=36.0, FL=(0.28, -0.76, 0.070, 10, 0), lift=-10.0)), (25, {**down, "hip": (0.05, 0.06, -0.92), "nk": (22, 12)}), (31, down), (48, {**down, "ph": 0.3, "amp": 2.0})], solve)


def recipe_tenko():
    J = rig()
    R = {"hips": (0.20, 0.22), "spine": (0.20, 0.22), "chest": (0.24, 0.30), "neck": 0.18, "shoulder": 0.10, "elbow": 0.07, "wrist": 0.05, "hip": 0.12, "knee": 0.08, "ankle": 0.045, "toe": 0.045}
    M = mats()
    moves = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Swipe": swipe_keys, "Combo2": lash_keys, "Combo3": pounce_keys, "Cast": cast_keys, "Leap": leap_keys, "Fall": fall_keys}
    if os.environ.get("ONLY") == "head":                       # (while shaping it)
        return J, R, M, head(M), H, {"Idle": idle_keys}
    P, side, f = body(M)
    P += head(M) + tails(M)
    more, limbs = gifts(M, f)
    side += limbs
    return J, R, M, P + more + side + mo.mirrored(side), H, moves
