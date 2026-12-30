"""熔鱗飛龍 Cinderscale Wyvern, the lord of the magma altar (build_monsters.py --char dragon).

It sleeps in the lava and wears what has cooled on it: scales of basalt over a body that still glows between them, blades of volcanic glass down the back,
wings like the last sheet of a fire. It walks on its hind legs and the knuckles of its wings, and stands on those legs alone to beat them.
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

H = 3.0
A = lambda *p: np.array(p, dtype=float)                                                # noqa: E731
two = lambda fn: [fn(-1), fn(1)]                                                      # noqa: E731
SIDE = A(-1, 1, 1)


# ---- joints -----------------------------------------------------------------------------------------------------------------------------------------
NECK = [A(0, -0.72, 1.66), A(0, -0.99, 1.83), A(0, -1.23, 2.03), A(0, -1.44, 2.24), A(0, -1.66, 2.40)]
TAIL = [A(0, 0.86, 1.40), A(0, 1.28, 1.31), A(0, 1.71, 1.21), A(0, 2.14, 1.12), A(0, 2.56, 1.05), A(0, 2.97, 1.00), A(0, 3.36, 0.98), A(0, 3.72, 0.98)]
SH, EL, WR = A(0.36, -0.50, 1.72), A(1.02, -0.08, 1.94), A(1.74, -0.60, 1.90)
FINGERS = [[WR, A(2.90, -0.64, 2.00), A(4.02, -0.12, 1.99)], [WR, A(2.70, 0.16, 1.98), A(3.36, 1.24, 1.91)],
           [WR, A(2.17, 0.46, 1.94), A(2.36, 1.62, 1.84)], [WR, A(1.60, 0.36, 1.90), A(1.32, 1.32, 1.76)]]
HIP, KNEE, ANKLE, BALL, TOE = A(0.27, 0.50, 1.30), A(0.42, 0.06, 0.92), A(0.42, 0.50, 0.47), A(0.42, 0.24, 0.085), A(0.42, -0.02, 0.04)
SKULL = NECK[-1]
BIG = 1.30                                                     # the head is drawn small and grown round its joint with the neck
JAW = SKULL + BIG * A(0, -0.06, -0.065)
FN = [f"finger{k}{p}" for k in range(4) for p in "ab"]
TN = [f"tail{k}" for k in range(7)]


def rig():
    J = mirror_joints({
        "hips": (0, 0.56, 1.42), "spine": (0, 0.16, 1.50), "chest": (0, -0.26, 1.54), "neck": tuple(NECK[0]), "head": tuple(SKULL), "head_top": tuple(SKULL + BIG * A(0, -0.64, -0.10)),
        "shoulder.L": tuple(SH), "elbow.L": tuple(EL), "wrist.L": tuple(WR), "hand_end.L": (1.86, -0.78, 1.88),
        "hip.L": tuple(HIP), "knee.L": tuple(KNEE), "ankle.L": tuple(ANKLE), "toe.L": tuple(BALL)})
    be.rig([(["neck2", "neck3", "neck4"], NECK[1:], "neck"), (["jaw"], [JAW, SKULL + BIG * A(0, -0.58, -0.16)], "head"), (TN, TAIL, "hips")]
           + be.both([(["toes.L"], [BALL, TOE], "foot.L")] + [([f"finger{k}a.L", f"finger{k}b.L"], FINGERS[k], "hand.L") for k in range(4)]),
           parents={"head": "neck4"}, tails={"neck": tuple(NECK[1])})
    return J


# ---- colours ------------------------------------------------------------------------------------------------------------------------------------------
def scaled(p, big, small, most=0.8):
    """Scales: a net of rounded cells, coarse where the note "big" is 1 and fine where it is 0, each cell of its own tone, pale at its middle and dark in the
    seams. Returns the height, for the relief."""
    out = []
    for size in (big, small):
        n = p.node("TexVoronoi", Vector=p.stretch((1.0, 0.72, 1.0)), Scale=size)
        e = p.node("TexVoronoi", Vector=p.stretch((1.0, 0.72, 1.0)), Scale=size)
        e.feature = "DISTANCE_TO_EDGE"
        sep = p.node("SeparateColor")
        p.put(sep.inputs[0], n.outputs["Color"])
        out.append((e.outputs["Distance"], sep.outputs[0]))
    k = p.step(p.add(p.attr("big"), p.mul(p.math("SUBTRACT", p.noise(5, 3), 0.5), 0.5)), 0.42, 0.58)
    mix = lambda a, b: p.add(p.mul(a, k), p.mul(b, p.inv(k)))                          # noqa: E731
    edge, tone = mix(out[0][0], out[1][0]), mix(out[0][1], out[1][1])
    return edge, tone, k


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.10, "noise_scale": 3.5, **k})                # noqa: E731
    M = dict(
        hide=m("hide", "#42383C", 0.62), belly=m("belly", "#74492F", 0.60), sail=m("sail", "#7E2417", 0.66), bone=m("bone", "#C9B79A", 0.42, noise=0.05),
        glass=m("glass", "#241E28", 0.16, noise=0.03), plate=m("plate", "#50454A", 0.55), fire=m("fire", "#FFB347", 0.5, noise=0.0, emit_strength=1.7),
        gum=m("gum", "#4A1712", 0.45), eye=m("eye", "#FFB52E", 0.18, noise=0.0, emit_strength=1.7))
    # the hide: basalt scales; ash on what faces up; soot below; embers in the seams where it is hot
    p = mo.Paint(M["hide"])
    p.lay(p.mul(p.step(p.noise(2.2, 5), 0.42, 0.66), 0.55), "#2E282D")
    p.lay(p.mul(p.step(p.noise(1.7, 4), 0.52, 0.72), 0.45), "#6A4A40")
    e, tone, k = scaled(p, 11.0, 27.0)
    p.lay(p.mul(p.step(tone, 0.45, 1.0), 0.42), "#7B6C69")
    p.lay(p.mul(p.step(tone, 0.45, 0.0), 0.42), "#2A2429")
    p.lay(p.mul(p.step(e, 0.10, 0.45), 0.30), "#85766F")
    p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(3.0, 6, 0.7), 1.5)), 1.35, 1.75), 0.55), "#8D8380", 0.82)
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.75), 0.6), "#1E191D")
    p.lay(p.mul(p.step(e, 0.085, 0.02), 0.85), "#191418", 0.8)
    heat = p.attr("warmth")
    w = p.add(0.015, p.mul(heat, 0.13))
    line = p.step(p.math("DIVIDE", e, w), 1.0, 0.30)
    flick = p.step(p.add(heat, p.mul(p.math("SUBTRACT", p.noise(4.5, 4), 0.5), 0.9)), 0.22, 0.60)
    p.glow(p.mul(p.mul(p.step(p.math("DIVIDE", e, w), 3.0, 0.5), flick), 0.22), "#FF5A14", dark=False)
    p.glow(p.mul(line, flick), p.ramp(p.math("DIVIDE", e, w), (0.0, "#FFD27A"), (0.45, "#FF8A24"), (1.0, "#9A2C08")))
    p.relief(p.math("POWER", p.math("MINIMUM", p.mul(e, 3.2), 1.0), 0.45), 0.85, 0.016)
    mo.pores(p, 75.0, "#141013", "#E8DCD2", 0.8)
    # the belly: broad plates across, the seams alight
    p = mo.Paint(M["belly"])
    s = p.mul(p.attr("along"), 7.2)
    saw = p.math("FRACT", s)                                  # 0 at the front edge of a plate, 1 at its lap
    p.lay(p.mul(p.step(p.noise(3.0, 5), 0.44, 0.66), 0.5), "#5E3B30")
    p.lay(p.mul(p.step(saw, 0.35, 0.95), 0.45), "#A67850")
    p.lay(p.mul(p.step(p.noise(24, 4, at=p.stretch((0.25, 1, 1))), 0.50, 0.70), 0.35), "#A0765A")
    gap = p.math("MINIMUM", saw, p.math("SUBTRACT", 1.0, saw))
    p.lay(p.mul(p.step(gap, 0.10, 0.02), 0.85), "#241614")
    heat = p.attr("warmth")
    p.glow(p.mul(p.step(gap, 0.075, 0.015), p.step(heat, 0.12, 0.5)), p.ramp(gap, (0.0, "#FFD27A"), (0.03, "#FF7A1E"), (0.075, "#7A2208")))
    p.glow(p.mul(p.mul(p.step(gap, 0.30, 0.03), heat), 0.35), "#FF5A14", dark=False)
    p.relief(p.math("POWER", p.math("MINIMUM", p.mul(p.math("SUBTRACT", 1.0, saw), 1.6), 1.0), 0.6), 0.9, 0.030)
    mo.pores(p, 70.0, "#2A1812", most=0.7)
    # the wings: thin, darker at the arm, alight from behind toward the hem; veins
    p = mo.Paint(M["sail"])
    at = p.node("Attribute")
    at.attribute_name = "sail"
    sep = p.node("SeparateXYZ")
    p.put(sep.inputs[0], at.outputs["Vector"])
    out, mid = sep.outputs["X"], sep.outputs["Y"]             # 0 at the wrist .. 1 at the hem; 0 .. 1 from one finger to the next
    p.lay(p.mul(p.step(out, 0.55, 0.0), 0.85), "#3A1614")
    p.lay(p.mul(p.step(p.add(out, p.mul(p.math("SUBTRACT", p.noise(2.6, 5), 0.5), 0.7)), 0.60, 1.05), 0.80), "#C24A1C")
    p.lay(p.mul(p.step(p.add(out, p.mul(p.math("SUBTRACT", p.noise(5.0, 5), 0.5), 0.35)), 0.90, 1.02), 0.75), "#2A1512")
    p.lay(p.mul(p.step(p.noise(1.6, 5), 0.50, 0.70), 0.35), "#54180F")
    near = p.math("MINIMUM", mid, p.math("SUBTRACT", 1.0, mid))
    p.lay(p.mul(p.step(near, 0.14, 0.0), 0.60), "#36130F")
    v = p.cracks(3.4, 0.09)
    f = p.cracks(9.5, 0.05)
    p.lay(p.mul(p.step(v, 0.050, 0.012), 0.70), "#42140E")
    p.lay(p.mul(p.step(f, 0.050, 0.012), 0.38), "#5A1C12")
    lit = p.mul(p.step(out, 0.15, 0.85), p.step(near, 0.02, 0.30))
    p.glow(p.mul(lit, 0.20), "#FF4A12", dark=False)
    p.glow(p.mul(p.mul(p.step(v, 0.030, 0.006), p.step(p.add(out, p.mul(p.noise(3, 3), 0.5)), 0.40, 0.95)), 0.55), "#FF7A24", dark=False)
    p.relief(p.add(p.mul(p.step(v, 0.0, 0.07), 0.7), p.mul(p.step(f, 0.0, 0.06), 0.3)), 0.6, 0.010)
    # horn: pale, burnt black at the tip, ringed
    p = mo.Paint(M["bone"])
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(9, 4), 0.5), 0.22))
    p.ch["color"] = p.ramp(t, (0.0, "#5A463C"), (0.16, "#A8906F"), (0.52, "#CDB993"), (0.80, "#5C473B"), (1.0, "#1C1618"))
    p.lay(p.mul(p.step(p.noise(46, 3, at=p.stretch((1, 1, 0.35))), 0.52, 0.68), 0.28), "#6E5842")
    p = mo.Paint(M["glass"])
    t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(7, 4), 0.5), 0.25))
    p.ch["color"] = p.ramp(t, (0.0, "#1C1822"), (0.45, "#33262E"), (0.74, "#7E3414"), (1.0, "#FFA63E"))
    p.glow(p.mul(p.step(t, 0.58, 1.05), 0.70), "#FF6A14", dark=False)
    p = mo.Paint(M["plate"])
    p.lay(p.mul(p.step(p.noise(5, 5), 0.44, 0.66), 0.55), "#2F292E")
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(16, 4), 0.6)), 0.50, 0.85), 0.85), "#9C8C82")
    p.lay(p.mul(p.step(p.attr("pit"), 0.05, 0.55), 0.8), "#1E191D")
    mo.embers(p, 5.0, 0.07)
    p = mo.Paint(M["fire"])
    p.glow(p.step(p.noise(14, 5, 0.7), 0.34, 0.52), p.ramp(p.noise(9, 3), (0.34, "#F0500C"), (0.52, "#FF9A2A"), (0.70, "#FFE09A")))
    p = mo.Paint(M["gum"])
    p.lay(p.mul(p.step(p.noise(16, 4), 0.45, 0.65), 0.6), "#7A2A1C")
    p.glow(p.mul(p.attr("warmth"), 0.75), "#FF6A1C", dark=False)
    # the eye: a slit in a ring of fire
    p = mo.Paint(M["eye"])
    d = p.attr("warmth")                                      # (0 in the pupil .. 1 at the rim)
    p.ch["color"] = p.ramp(d, (0.0, "#0A0504"), (0.16, "#0A0504"), (0.24, "#E8571A"), (0.55, "#FFC24A"), (0.85, "#C8420E"), (1.0, "#1A0A06"))
    p.glow(p.mul(p.step(d, 0.18, 0.30), p.step(d, 1.0, 0.75)), p.ramp(d, (0.2, "#FF6A14"), (0.55, "#FFD06A"), (0.9, "#E04A0C")), 1.0, dark=False)
    return M


# ---- the body ------------------------------------------------------------------------------------------------------------------------------------------
SPINE = [A(0, -1.62, 2.36), *NECK[::-1][1:], A(0, -0.45, 1.58), A(0, -0.10, 1.53), A(0, 0.30, 1.48), A(0, 0.60, 1.43), *TAIL]
SMOOTH = np.array(ip.smooth(SPINE, 5))
ALONG = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(SMOOTH, axis=0), axis=1))])


def along(P):
    """How far down the back a point lies (m from the head)."""
    d = np.linalg.norm(P[:, None] - SMOOTH[None], axis=2)
    i = np.clip(d.argmin(1), 1, len(SMOOTH) - 2)
    a, b = SMOOTH[i - 1], SMOOTH[i + 1]
    t = np.clip(((P - a) * (b - a)).sum(1) / ((b - a) ** 2).sum(1), 0, 1)
    return ALONG[i - 1] + t * (ALONG[i + 1] - ALONG[i - 1])


def boxed(f, lo, hi):
    lo, hi = np.array(lo, dtype=float), np.array(hi, dtype=float)
    f.centre, f.reach = (lo + hi) / 2, (hi - lo) / 2
    return f


def flesh(P):
    return 0.010 * mo.fbm(P * 4.2, 3, 4) + 0.0035 * np.abs(mo.fbm(P * 15, 2, 9))


def limb(q, joints, radii):
    return tube([(*(p * (q, 1, 1)), r) for p, r in zip(joints, radii)])


def trunk(thighs=True):
    """Neck, body, tail and thighs in one."""
    f = blend(0.16, egg((0, -0.36, 1.50), (0.37, 0.50, 0.42)), egg((0, 0.10, 1.47), (0.31, 0.50, 0.33)), egg((0, 0.55, 1.41), (0.30, 0.42, 0.29)),
              egg((0, -0.50, 1.34), (0.22, 0.34, 0.27)))
    R = [0.285, 0.240, 0.212, 0.194, 0.182]
    f = blend(0.14, f, tube([(*(p + (0, 0, 0)), r) for p, r in zip(NECK, R)]))
    f = blend(0.12, f, tube([(*p, r) for p, r in zip([A(0, 0.60, 1.42), *TAIL], [0.235, 0.205, 0.172, 0.142, 0.114, 0.088, 0.064, 0.044, 0.030])]))
    for q in (-1, 1):
        s = A(q, 1, 1)
        f = f if not thighs else blend(0.13, f, egg(HIP * s + (0.045 * q, -0.06, -0.06), (0.185, 0.31, 0.33), (-0.5, 0, 0)), limb(q, [HIP + (0.03, 0, 0), HIP * 0.5 + KNEE * 0.5 + (0.01, -0.03, 0), KNEE], [0.20, 0.180, 0.115]))
        f = blend(0.12, f, egg(SH * s + (0.02 * q, 0.05, -0.05), (0.17, 0.25, 0.20), (0.3, 0, 0.5 * q)))                                                     # the muscle that beats the wing
        f = blend(0.10, f, egg(A(0.15 * q, -0.60, 1.30), (0.15, 0.24, 0.17)))
    return f


def leg():
    """Below the knee: shin, the long foot, four toes."""
    f = blend(0.05, tube([(*(HIP * 0.35 + KNEE * 0.65), 0.145), (*KNEE, 0.118)]), ball(KNEE + (0, -0.02, 0.01), 0.120), tube([(*KNEE, 0.110), (*(KNEE * 0.66 + ANKLE * 0.34 + (0, 0.045, 0)), 0.125), (*ANKLE, 0.070)]))
    f = blend(0.035, f, ball(ANKLE + (0, 0.012, 0.01), 0.080), tube([(*ANKLE, 0.070), (*(ANKLE * 0.5 + BALL * 0.5), 0.066), (*(BALL + (0, 0.02, 0.02)), 0.075)]), egg(BALL + (0, -0.01, 0.0), (0.105, 0.105, 0.062)))
    tips = []
    for x, y, r in ((-0.10, -0.235, 0.046), (0.005, -0.275, 0.050), (0.11, -0.225, 0.046)):
        a, b, c = BALL + (x * 0.55, -0.045, 0.0), BALL + (x * 0.9, y * 0.62, 0.012), BALL + (x, y, -0.022)
        f = blend(0.028, f, tube([(*a, r * 1.1), (*b, r), (*c, r * 0.80)]), ball(b + (0, 0, 0.008), r * 1.12))
        tips.append((c, (x * 0.6, -1.0, -0.10), r))
    a, b = BALL + (-0.02, 0.055, 0.0), BALL + (-0.035, 0.175, -0.015)                         # the spur behind
    f = blend(0.025, f, tube([(*a, 0.050), (*b, 0.036)]))
    tips.append((b, (-0.1, 1.0, -0.22), 0.036))
    return f, tips


def arm():
    """The wing's arm: shoulder to wrist, and the knuckles it walks on."""
    d1, d2 = EL - SH, WR - EL
    f = blend(0.06, tube([(*(SH - 0.05 * d1), 0.165), (*(SH + 0.35 * d1 + (0, 0, 0.0)), 0.152), (*(SH + 0.7 * d1), 0.115), (*EL, 0.090)]), ball(EL + (0.0, 0.03, 0.0), 0.100))
    f = blend(0.045, f, tube([(*EL, 0.090), (*(EL + 0.28 * d2 + (0, -0.015, 0)), 0.115), (*(EL + 0.65 * d2), 0.084), (*WR, 0.070)]), ball(WR, 0.086))
    tips = []
    c0 = WR + A(0.055, -0.090, -0.005)
    f = blend(0.035, f, egg(c0, (0.075, 0.095, 0.058), (0, 0, 0.55)))
    for way, L, r in ((A(-0.20, -1.0, -0.12), 0.20, 0.042), (A(0.42, -0.92, -0.05), 0.22, 0.045), (A(0.98, -0.42, 0.02), 0.17, 0.038)):
        w = unit(way)
        a, b, c = c0 + w * 0.05, c0 + w * (0.05 + 0.55 * L) + (0, 0, 0.012), c0 + w * (0.05 + L) + (0, 0, -0.012)
        f = blend(0.024, f, tube([(*a, r * 1.08), (*b, r), (*c, r * 0.8)]), ball(b, r * 1.1))
        tips.append((c, w + A(0, 0, -0.12), r))
    return f, tips


def bones_of(side="L"):
    """What a vertex of the body may follow: {bone: (from, to, radius of the flesh)}."""
    B = {"hips": (A(0, 0.72, 1.40), A(0, 0.34, 1.47), 0.28), "spine": (A(0, 0.34, 1.47), A(0, -0.05, 1.52), 0.30), "chest": (A(0, -0.05, 1.52), NECK[0], 0.34)}
    B.update({n: (a, b, r) for n, a, b, r in zip(("neck", "neck2", "neck3", "neck4"), NECK, NECK[1:], (0.23, 0.19, 0.17, 0.15))})
    B.update({n: (a, b, r) for n, a, b, r in zip(TN, TAIL, TAIL[1:], (0.19, 0.155, 0.125, 0.10, 0.075, 0.05, 0.035))})
    for s, q in (("L", 1), ("R", -1)):
        m = A(q, 1, 1)
        B[f"thigh.{s}"] = ((HIP + A(0.06, -0.05, -0.10)) * m, KNEE * m, 0.13)
        B[f"shin.{s}"], B[f"foot.{s}"], B[f"toes.{s}"] = (KNEE * m, ANKLE * m, 0.085), (ANKLE * m, BALL * m, 0.06), ((BALL + A(0, -0.03, 0)) * m, (BALL + A(0, -0.3, -0.03)) * m, 0.055)
        B[f"upper_arm.{s}"], B[f"forearm.{s}"], B[f"hand.{s}"] = (SH * m, EL * m, 0.115), (EL * m, WR * m, 0.08), (WR * m, (WR + A(0.10, -0.2, 0)) * m, 0.07)
    return B


def claw(M, root, way, L, r, curl, bone, mat="bone", heat=0.12, sides=7):
    w, c = unit(way), A(*curl)
    t = np.linspace(0, 1, 7)
    P = np.array([np.asarray(root) + (w * u + c * u * u) * L for u in t])
    o = fp.rope("claw", P, r * (1 - t) ** 0.72 + 0.001, M[mat], sides=sides)
    mo.note(o, "warmth", np.clip(((sdf.points(o) - np.asarray(root)) @ w) / L * 0.95 + heat, 0, 1))
    return (o, bone)


def spine_hot(P):
    """How hot the hide is: the throat, the chest, between the thighs; the rest only smoulders."""
    s = along(P)
    under = sdf.step(-(P[:, 2] - np.interp(s, ALONG, SMOOTH[:, 2])), 0.06, 0.34)
    front = np.interp(s, [0, 0.5, 1.2, 2.2, 3.2, 4.4, 6.0], [0.75, 0.75, 0.95, 0.75, 0.45, 0.22, 0.10])
    hip = sdf.step(s, 2.0, 2.4) * (1 - sdf.step(s, 3.1, 3.5)) * sdf.step(np.abs(P[:, 0]), 0.14, 0.27)
    thigh = sdf.step(np.abs(P[:, 0]), 0.13, 0.24) * sdf.step(P[:, 1], -0.30, -0.10) * (1 - sdf.step(P[:, 2], 1.00, 1.34))      # (gone before the knee, where the leg's own hide begins)
    return np.clip(front * (0.10 + 0.62 * under) * (1 - 0.8 * hip) * (1 - 0.9 * thigh), 0, 1)


def body(M):
    out, B = [], bones_of()
    base = trunk()
    f = lambda P: base(P) + flesh(P) - 0.016 * np.clip(1 - (np.abs(P[:, 0]) / 0.05) ** 2, 0, 1) * sdf.step(P[:, 2] - 1.45 - 0.35 * np.abs(P[:, 1]) * (P[:, 1] < 0), 0.0, 0.2)                # noqa: E731 (a ridge down the back)
    o = mo.piece("trunk", boxed(f, (-0.68, -1.80, 0.80), (0.68, 3.80, 2.64)), M["hide"], 15000, 0.030, heat=spine_hot, wear=0.022)
    P, N = sdf.points(o), None
    s = along(P)
    mid = np.stack([np.interp(s, ALONG, SMOOTH[:, k]) for k in range(3)], axis=1)
    mo.note(o, "big", sdf.step(P[:, 1], -1.6, -0.5) * (1 - 0.6 * sdf.step(P[:, 1], 1.0, 3.2)))
    be.lump(o, B, 0.075)
    out.append((o, "skinned"))
    # plates across throat, chest and belly: a strip laid on the skin from under the jaw to the root of the tail
    core = trunk(False)                                      # (laid on the trunk alone: over the thighs it would climb their insides)

    def lay(S, us):
        """The strip at places S along the back, us across it: points on the back, the ways down from them, across, and how far the skin is."""
        C, D, U = [], [], []
        for a in S:
            c = np.array([np.interp(a, ALONG, SMOOTH[:, k]) for k in range(3)])
            w = unit(np.array([np.interp(a + 0.05, ALONG, SMOOTH[:, k]) - np.interp(a - 0.05, ALONG, SMOOTH[:, k]) for k in range(3)]))
            down = unit(np.cross(w, A(1, 0, 0)))
            down = down if down[2] < 0 or down[1] < 0 else -down
            wide = np.interp(a, [0, 0.5, 1.1, 1.6, 2.15, 2.6, 3.2, ALONG[-1] * 0.8], [40, 46, 50, 52, 44, 27, 38, 18])
            for u in us:
                g = math.radians(wide) * u
                C.append(c)
                D.append(down * math.cos(g) + A(1, 0, 0) * math.sin(g))
                U.append(u)
        C, D, T = np.array(C), np.array(D), np.zeros(len(C))
        for _ in range(70):
            T += 0.8 * np.maximum(-core(C + T[:, None] * D), -0.03)
        return C, D, np.array(U), T
    S = np.linspace(0.12, ALONG[-1] * 0.80, 160)              # rows evenly down the belly, not down the back: under the chest the back turns, and they would gape
    C, D, U, T = lay(S, (-0.6, 0.0, 0.6))
    gap = np.linalg.norm(np.diff((C + T[:, None] * D).reshape(-1, 3, 3), axis=0), axis=2).max(1)
    far = np.concatenate([[0], np.cumsum(gap)])
    S = np.interp(np.linspace(0, far[-1], ip.fewer(130, 62)), far, S)
    across = np.linspace(-1, 1, ip.fewer(15, 9))
    C, D, U, T = lay(S, across)
    n = len(across)
    keel = (C + T[:, None] * D).reshape(-1, n, 3)[:, n // 2]
    note_s = np.repeat(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(keel, axis=0), axis=1))]), n)
    saw = np.modf(note_s * 7.2)[0]
    Q = C + (T + 0.014 + 0.016 * (1 - saw) * (1 - U ** 4) - 0.030 * U ** 6)[:, None] * D
    g = ip.grid_mesh("belly", [[tuple(p) for p in Q[i:i + n]] for i in range(0, len(Q), n)], M["belly"])
    me = g.data
    me.update()
    if np.mean([(p.normal @ Vector(tuple(D[p.vertices[0]]))) for p in me.polygons]) < 0:
        me.flip_normals()
    X = sdf.points(o)                                        # what lies under the strip draws back from it
    for i in np.nonzero((X[:, 2] < np.interp(s, ALONG, SMOOTH[:, 2])) & (np.abs(X[:, 0]) < 0.30))[0]:
        near = np.linalg.norm(Q - X[i], axis=1)
        k = int(near.argmin())
        if near[k] < 0.07 and abs(U[k]) < 0.86:
            X[i] -= 0.022 * (1 - abs(U[k]) ** 4) * D[k]
    o.data.vertices.foreach_set("co", X.astype(np.float32).ravel())
    o.data.update()
    mo.note(g, "along", note_s)
    mo.note(g, "warmth", spine_hot(Q) * (1 - 0.5 * np.abs(U)))
    be.lump(g, B, 0.075)
    g["cloth"] = True
    out.append((g, "skinned"))
    # legs and arms
    side = []
    for name, (fn, tips), box, tris, step, bone in (("leg", leg(), ((0.16, -0.12, 0.0), (0.66, 0.70, 1.10)), 5200, 0.0135, "toes.L"), ("arm", arm(), ((0.20, -1.02, 1.52), (2.06, 0.18, 2.14)), 5200, 0.0150, "hand.L")):
        g0 = fn
        f1 = (lambda P, g0=g0: np.maximum(g0(P) + 0.7 * flesh(P), 0.004 - P[:, 2]))
        L = mo.piece(name, boxed(f1, *box), M["hide"], tris, step, heat=(lambda P: 0.30 * np.exp(-((np.linalg.norm(P - KNEE, axis=1) / 0.12) ** 2)) + 0.26 * np.exp(-((np.linalg.norm(P - EL, axis=1) / 0.16) ** 2)) + 0.10), wear=0.014)
        mo.note(L, "big", 0.75 if name == "leg" else 0.7)
        keep = {k: v for k, v in B.items() if k.endswith(".L") or k in ("chest", "hips")}
        be.lump(L, keep, 0.045)
        side.append((L, "skinned"))
        for c, w, r in tips:
            w = unit(w)
            side.append(claw(M, np.asarray(c) - w * 0.012, w, 0.155 * r / 0.046, r * 0.88, (0, 0, -0.26), bone if w[1] < 0.5 else "foot.L"))
    return out, side, f


# ---- the wings ------------------------------------------------------------------------------------------------------------------------------------------
def path(P, n):
    """A finger's (or any) polyline, its corner eased, n + 1 points evenly along it."""
    Q = np.array(ip.smooth([tuple(p) for p in P], 8))
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    t = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(t, s, Q[:, k]) for k in range(3)], axis=1)


def wing(M):
    out, rng = [], np.random.default_rng(8)
    ns, nt = ip.fewer(22, 9), ip.fewer(14, 6)
    F = [path(p, ns) for p in FINGERS]
    u = np.linspace(0, 1, ns + 1)
    joint = [np.linalg.norm(p[1] - p[0]) / (np.linalg.norm(p[1] - p[0]) + np.linalg.norm(p[2] - p[1])) for p in FINGERS]

    def fweights(k, s):
        b = sdf.step(s, joint[k] - 0.10, joint[k] + 0.10)
        return {f"finger{k}a.L": 1 - b, f"finger{k}b.L": b}
    # the edge along the body: from the armpit to the root of the tail; and the crease from the elbow back to it
    K = A(0.235, 0.98, 1.44)
    crease = path([EL, EL * 0.45 + K * 0.55 + (0.06, 0.06, 0.03), K], ns)
    flank = path([SH + (-0.02, 0.10, -0.02), A(0.330, 0.02, 1.62), A(0.300, 0.52, 1.53), K], ns)

    def wcrease(s):
        return {"upper_arm.L": 0.5 * (1 - sdf.step(s, 0, 0.75)), "forearm.L": 0.5 * (1 - sdf.step(s, 0, 0.4)), "hips": sdf.step(s, 0.1, 1.0), "spine": 0.35 * sdf.step(s, 0.0, 0.5) * (1 - sdf.step(s, 0.5, 1.0))}

    def wflank(s):
        return {"chest": 1 - sdf.step(s, 0.05, 0.5), "spine": sdf.step(s, 0.05, 0.5) * (1 - sdf.step(s, 0.5, 0.95)), "hips": sdf.step(s, 0.5, 0.95)}
    front = path([WR, WR * 0.5 + EL * 0.5, EL], nt)                                                     # (the forearm, from which the last sail hangs)
    sails = [(F[0], F[1], lambda s: fweights(0, s), lambda s: fweights(1, s), 0.30, 0.085, None), (F[1], F[2], lambda s: fweights(1, s), lambda s: fweights(2, s), 0.27, 0.085, None),
             (F[2], F[3], lambda s: fweights(2, s), lambda s: fweights(3, s), 0.24, 0.075, None), (F[3], crease, lambda s: fweights(3, s), wcrease, 0.20, 0.070, front), (crease, flank, wcrease, wflank, 0.0, 0.050, path([EL, SH], nt))]
    for k, (a, b, wa, wb, scallop, sag, start) in enumerate(sails):
        t = np.linspace(0, 1, nt + 1)
        cut = np.zeros(nt + 1)
        if k < 4:                                               # a couple of tears in the hem
            for _ in range(2 if k < 3 else 1):
                at, dep, wid = rng.uniform(0.2, 0.8), rng.uniform(0.06, 0.15), rng.uniform(0.05, 0.09)
                cut += dep * np.clip(1 - np.abs(t - at) / wid, 0, 1)
        G, S, W = [], [], {}
        for i, ui in enumerate(u):
            for m, tm in enumerate(t):
                s = ui * (1 - scallop * math.sin(math.pi * tm) ** 0.8 - cut[m])
                pa, pb = [A(*[np.interp(s, u, c[:, q]) for q in range(3)]) for c in (a, b)]
                p = pa * (1 - tm) + pb * tm
                if start is not None:                         # (a sail that starts from a line, not from the wrist)
                    p = p + (start[m] - (a[0] * (1 - tm) + b[0] * tm)) * (1 - s) ** 2
                p = p + A(0, 0, -sag * math.sin(math.pi * tm) * math.sin(math.pi * min(1, s * 0.8 + 0.1)))
                G.append(p)
                S.append((s if k < 4 else 0.25 + 0.5 * s, tm, 0))
                for w, share in ((wa(np.float64(s)), 1 - tm), (wb(np.float64(s)), tm)):
                    for bone, x in w.items():
                        W.setdefault(bone, np.zeros((ns + 1) * (nt + 1)))[i * (nt + 1) + m] += x * share
                if k == 3 and s < 0.35:                       # by the forearm it follows the forearm
                    j, fade = i * (nt + 1) + m, sdf.step(s, 0.35, 0.0)
                    for bone in W:
                        W[bone][j] *= 1 - fade
                    W.setdefault("forearm.L", np.zeros((ns + 1) * (nt + 1)))[j] += fade
                if k == 4 and s < 0.35:
                    j, fade = i * (nt + 1) + m, sdf.step(s, 0.35, 0.0) * (1 - tm * 0.6)
                    for bone in W:
                        W[bone][j] *= 1 - fade
                    W.setdefault("upper_arm.L", np.zeros((ns + 1) * (nt + 1)))[j] += fade
        out.append(sheet(M, f"sail{k}", np.array(G), np.array(S), W, nt + 1))
    # the small sail before the elbow
    m = ip.fewer(8, 4)
    a, b = path([SH * 0.75 + EL * 0.25 + (0.02, -0.10, 0), SH * 0.32 + WR * 0.33 + EL * 0.35, WR * 0.75 + EL * 0.25 + (-0.03, -0.03, 0)], nt), path([SH * 0.75 + EL * 0.25, EL, WR * 0.75 + EL * 0.25], nt)
    G, S, W = [], [], {q: [] for q in ("chest", "upper_arm.L", "forearm.L")}
    for i in range(m + 1):
        for j in range(nt + 1):
            s, tm = i / m, j / nt
            p = b[j] * (1 - s) + a[j] * s + A(0, 0, 0.03 * math.sin(math.pi * s) * math.sin(math.pi * tm))
            G.append(p)
            S.append((0.15 + 0.6 * s * math.sin(math.pi * tm), 0.5, 0))
            q = sdf.step(tm, 0.30, 0.70)
            c = 0.6 * (1 - sdf.step(tm, 0.0, 0.25))
            for bone, x in (("chest", c), ("upper_arm.L", (1 - c) * (1 - q)), ("forearm.L", (1 - c) * q)):
                W[bone].append(x)
    out.append(sheet(M, "sail5", np.array(G), np.array(S), {k: np.array(v) for k, v in W.items()}, nt + 1))
    # the fingers, thick at the knuckles, a talon at the tip of the first two
    for k in range(4):
        P = path(FINGERS[k], ip.fewer(18, 8))
        t = np.linspace(0, 1, len(P))
        r = (0.050 - 0.004 * k) * (1 - t) ** 0.7 + 0.008 + 0.014 * np.exp(-((t - joint[k]) / 0.035) ** 2)
        o = fp.rope(f"finger{k}", P, r, M["hide"], sides=8)
        Z = sdf.points(o)
        s = np.linalg.norm(Z[:, None] - P[None], axis=2).argmin(1) / (len(P) - 1)
        for n, v in (("big", 0.1), ("warmth", 0.10), ("pit", 0.0), ("edge", 0.0)):
            mo.note(o, n, v)
        sdf.skin(o, fweights(k, s))
        out.append((o, "skinned"))
        if k < 2:
            d = unit(P[-1] - P[-2])
            out.append(claw(M, P[-1] - d * 0.01, d, 0.13 - 0.03 * k, 0.018, (-0.05, 0.10, -0.12), f"finger{k}b.L"))
    return out


def sheet(M, name, G, S, W, n, wall=0.011):
    o = ip.grid_mesh(name, [[tuple(p) for p in G[i:i + n]] for i in range(0, len(G), n)], M["sail"])
    N = len(G)
    a = o.data.attributes.new("sail", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", S.astype(np.float32).ravel())
    sdf.skin(o, W)
    m = bc.solidify(o, wall)
    m.offset = 0
    bc.apply_modifiers(o)
    bc.shade(o, True, 60)
    assert len(o.data.vertices) >= 2 * N
    o["cloth"] = True
    o["texel"] = 0.62
    return (o, "skinned")


# ---- the head -----------------------------------------------------------------------------------------------------------------------------------------
def at(x, y, z):
    """A place on the head: y forward of the nape, z above the line of the jaw's hinge."""
    return A(x, SKULL[1] - y, SKULL[2] - 0.055 + z)


def lip(y):
    """Height of the parting of the lips, y forward of the nape: it rises at the corner and hooks down at the beak."""
    return 0.012 + 0.030 * np.cos(np.clip((y - 0.16) / 0.42, 0, 1) * 2 * math.pi) * (y > 0.10) - 0.10 * np.clip(y - 0.56, 0, 1) ** 1.3 * 2.2


def head(M):
    out, rng = [], np.random.default_rng(21)
    s = at
    up = blend(0.055, egg(s(0, 0.08, 0.095), (0.150, 0.180, 0.125)), tube([(*s(0, 0.12, 0.080), 0.112), (*s(0, 0.30, 0.066), 0.086), (*s(0, 0.46, 0.050), 0.068), (*s(0, 0.600, 0.040), 0.062), (*s(0, 0.655, 0.022), 0.046)]),
               *two(lambda q: egg(s(0.112 * q, 0.06, 0.020), (0.062, 0.115, 0.080))))
    up = blend(0.022, up,
               *two(lambda q: tube([(*s(0.050 * q, 0.60, 0.092), 0.022), (*s(0.060 * q, 0.44, 0.104), 0.021), (*s(0.102 * q, 0.290, 0.142), 0.028), (*s(0.142 * q, 0.190, 0.176), 0.034), (*s(0.152 * q, 0.06, 0.205), 0.034), (*s(0.124 * q, -0.05, 0.196), 0.030)])),   # the brow: low over the front of the eye, rising behind it
               *two(lambda q: tube([(*s(0.082 * q, 0.40, 0.056), 0.018), (*s(0.120 * q, 0.285, 0.060), 0.022), (*s(0.158 * q, 0.180, 0.060), 0.026), (*s(0.166 * q, 0.04, 0.082), 0.030)])),                                                                                            # and the bone under it
               *two(lambda q: egg(s(0.046 * q, 0.630, 0.074), (0.034, 0.048, 0.030))), egg(s(0, 0.672, 0.030), (0.034, 0.030, 0.034)))
    neck = tube([(*(SKULL + (0, 0.16, -0.10)), 0.158), (*s(0, 0.02, 0.04), 0.135)])
    up = blend(0.05, up, neck)
    solid = up
    # open below the line of the lips
    cutline = lambda P: (lip(SKULL[1] - P[:, 1]) - (P[:, 2] - SKULL[2] + 0.055))                                                    # noqa: E731  (> 0 below it)
    f = lambda P: -sdf.smin(-solid(P), -(cutline(P) * 0.9 - 2.0 * np.clip(0.13 - (SKULL[1] - P[:, 1]), 0, 1)), 0.010)                                     # noqa: E731
    f = carve(f, blend(0.02, *two(lambda q: egg(s(0.128 * q, 0.205, 0.112), (0.052, 0.062, 0.030), (0.30, 0, -0.35 * q)))), 0.010)     # the eyes
    def lids(P):                                              # the upper lid drawn down toward the nose, the lower one a little up
        d = np.full(len(P), 1.0)
        for q in (-1, 1):
            v = P - s(0.119 * q, 0.208, 0.112)
            shell = np.maximum(np.linalg.norm(v, axis=1) - 0.0415, 0.0335 - np.linalg.norm(v, axis=1))
            up_, low_ = 0.0075 - v[:, 2] + 0.42 * v[:, 1], v[:, 2] + 0.0195 + 0.15 * v[:, 1]                   # (y grows toward the nape)
            d = np.minimum(d, np.maximum(shell, np.minimum(up_, low_)))
        return d
    f = blend(0.006, f, lids)
    f = carve(f, blend(0.01, *two(lambda q: egg(s(0.066 * q, 0.662, 0.080), (0.014, 0.024, 0.011), (0.4, 0, 0.7 * q)))), 0.008)        # the nostrils
    f = carve(f, blend(0.02, egg(s(0, 0.40, -0.015), (0.060, 0.26, 0.045)), egg(s(0, 0.18, -0.02), (0.085, 0.12, 0.055))), 0.012)     # the palate
    g = f
    f = lambda P: g(P) + 0.45 * flesh(P)                                                                                                         # noqa: E731
    hot = lambda P: np.clip(0.95 * np.exp(-((np.linalg.norm((P - s(0, 0.25, -0.02)) / (0.12, 0.40, 0.055), axis=1)) ** 2)) + np.max([0.8 * np.exp(-((np.linalg.norm(P - s(0.13 * q, 0.205, 0.112), axis=1) / 0.055) ** 2)) for q in (-1, 1)], axis=0)
                            + np.max([0.7 * np.exp(-((np.linalg.norm(P - s(0.066 * q, 0.66, 0.078), axis=1) / 0.035) ** 2)) for q in (-1, 1)], axis=0) + 0.12, 0, 1)                                                                       # noqa: E731
    o = mo.piece("skull", boxed(f, (-0.27, SKULL[1] - 0.74, SKULL[2] - 0.32), (0.27, SKULL[1] + 0.26, SKULL[2] + 0.23)), M["hide"], 9000, 0.0095, heat=hot, wear=0.012)
    mo.note(o, "big", 0.0)
    o["texel"] = 1.9
    out.append((o, "head"))
    # the lower jaw
    low = blend(0.035, *two(lambda q: tube([(*s(0.112 * q, 0.02, -0.030), 0.060), (*s(0.102 * q, 0.16, -0.056), 0.052), (*s(0.076 * q, 0.36, -0.056), 0.034), (*s(0.050 * q, 0.52, -0.054), 0.029), (*s(0.020 * q, 0.595, -0.052), 0.031)])), tube([(*s(0, 0.10, -0.074), 0.052), (*s(0, 0.40, -0.068), 0.028), (*s(0, 0.575, -0.078), 0.032)]))
    low0 = low
    low = lambda P: -sdf.smin(-low0(P), cutline(P) - 0.007, 0.008)                                                                              # noqa: E731
    low = carve(low, egg(s(0, 0.34, 0.012), (0.062, 0.26, 0.052)), 0.010)
    l1 = low
    low = lambda P: l1(P) + 0.4 * flesh(P)                                                                                                      # noqa: E731
    o = mo.piece("jaw", boxed(low, (-0.20, SKULL[1] - 0.68, SKULL[2] - 0.26), (0.20, SKULL[1] + 0.06, SKULL[2] + 0.02)), M["hide"], 4200, 0.0090, heat=lambda P: np.clip(0.9 * np.exp(-((np.linalg.norm((P - s(0, 0.26, -0.02)) / (0.09, 0.34, 0.05), axis=1)) ** 2)) + 0.14, 0, 1), wear=0.011)
    mo.note(o, "big", 0.0)
    o["texel"] = 1.7
    out.append((o, "jaw"))
    # gums, throat, tongue
    o = mo.piece("throat", boxed(egg(s(0, 0.10, -0.012), (0.075, 0.10, 0.045)), (-0.11, SKULL[1] - 0.26, SKULL[2] - 0.16), (0.11, SKULL[1] + 0.04, SKULL[2] + 0.02)), M["fire"], 500, 0.011)
    out.append((o, "head"))
    tq = np.array(ip.smooth([tuple(s(0, 0.12, -0.040)), tuple(s(0, 0.28, -0.028)), tuple(s(0, 0.42, -0.020)), tuple(s(0, 0.53, -0.030))], 5))
    t = np.linspace(0, 1, len(tq))
    o = fp.rope("tongue", tq, 0.030 * (1 - t) ** 0.5 + 0.006, M["gum"], sides=8)
    mo.note(o, "warmth", 0.55 * (1 - t[np.linalg.norm(sdf.points(o)[:, None] - tq[None], axis=2).argmin(1)]))
    out.append((o, "jaw"))
    # eyes
    for q in (-1, 1):
        c, n = s(0.119 * q, 0.208, 0.112), unit(A(0.90 * q, -0.42, 0.06))
        o = bc.ellipsoid("eyeball", tuple(c), (0.034, 0.034, 0.034), M["eye"], 28, 20)
        Z = np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) - c
        d = unit(A(-0.42 * q, -0.90, 0.0))
        a, b = Z @ d / 0.034, Z @ np.cross(n, d) / 0.034
        rim = np.sqrt(a * a + b * b)
        v = np.where(Z @ n > 0, np.maximum(np.clip(np.sqrt((a * 4.2) ** 2 + (b * 1.05) ** 2) * 0.24, 0, 0.60), np.clip((rim - 0.45) * 1.5, 0, 1)), 1.0)
        mo.note(o, "warmth", v)
        o["texel"] = 2.5
        out.append((o, "head"))
    # teeth
    for row in (1, -1):
        bone = "head" if row > 0 else "jaw"
        for q in (-1, 1):
            Y = np.linspace(0.20, 0.640 if row > 0 else 0.585, 11 if row > 0 else 10)
            for i, y in enumerate(Y):
                y += rng.uniform(-0.007, 0.007)
                z = s(0, y, float(lip(np.array(y))))[2]
                p, ok = sdf.cast(solid if row > 0 else low0, [(0.35 * q, SKULL[1] - y, z + row * 0.012)], (-q, 0, 0), reach=0.36)
                if not ok[0]:
                    continue
                big = 1.75 if (row > 0 and i in (9, 5)) or (row < 0 and i in (9, 7)) else 1.0
                L = 0.050 * big * rng.uniform(0.85, 1.15)
                out.append(claw(M, p[0] + A(-0.013 * q, 0, row * 0.010), (0.12 * q, -0.10, -row), L, 0.0118 * (0.7 + 0.3 * big), (-0.06 * q, 0.16, 0), bone, heat=0.22, sides=6))
    # horns: two long ones swept back, a smaller pair under them, spikes along cheek and jaw, and the row over the brow
    def horn(P, r, name="horn", sides=10, bone="head"):
        P = np.array(ip.smooth([tuple(p) for p in P], 6))
        t = np.linspace(0, 1, len(P))
        o = fp.rope(name, P, r * (1 - t) ** 0.62 + 0.0015 + 0.05 * r * np.abs(np.sin(t * 34)) * (1 - t), M["bone"], sides=sides)
        mo.note(o, "warmth", np.linalg.norm(sdf.points(o)[:, None] - P[None], axis=2).argmin(1) / (len(P) - 1))
        o["texel"] = 1.3
        return (o, bone)
    for q in (-1, 1):
        out.append(horn([s(0.098 * q, -0.01, 0.165), s(0.150 * q, -0.13, 0.235), s(0.205 * q, -0.30, 0.290), s(0.225 * q, -0.47, 0.300), s(0.205 * q, -0.62, 0.270)], 0.052))
        out.append(horn([s(0.130 * q, -0.02, 0.090), s(0.185 * q, -0.12, 0.115), s(0.235 * q, -0.25, 0.115), s(0.250 * q, -0.36, 0.090)], 0.034, sides=8))
        out.append(horn([s(0.150 * q, 0.04, 0.020), s(0.200 * q, -0.05, 0.005), s(0.235 * q, -0.15, -0.020)], 0.026, sides=7))
        out.append(horn([s(0.120 * q, 0.05, -0.065), s(0.160 * q, -0.03, -0.095), s(0.180 * q, -0.11, -0.115)], 0.024, sides=7, bone="jaw"))
        for y, r, L in ((0.10, 0.021, 0.085), (0.175, 0.018, 0.062), (0.245, 0.015, 0.045)):
            c = s(0.128 * q - 0.10 * q * (y - 0.10), y, 0.205 - 0.17 * (y - 0.10))
            out.append(claw(M, c, (0.25 * q, 0.75, 0.75), L, r, (0, 0.25, 0.10), "head", heat=0.10))
    def plated(y, x, z, L, way=(0, 1, 0), heat=0.0):                       # a keeled plate on the skull, seen from outside at (x, y, z)
        o0 = s(0, y, 0.06)
        p, ok = sdf.cast(solid, [s(x, y, z)], unit(o0 - s(x, y, z)), reach=0.5)
        n = sdf.normals(solid, p)[0]
        return scute(M, p[0], unit(A(*way)), n, L, "head", heat=heat)
    for q in (-1, 1):
        out += [plated(y, x * q, z, L, (0.10 * q, 1, 0.12)) for y, x, z, L in ((0.300, 0.24, 0.36, 0.075), (0.225, 0.26, 0.38, 0.088), (0.140, 0.28, 0.40, 0.096), (0.050, 0.27, 0.40, 0.092))]
        out += [plated(y, x * q, z, L, (0, 1, 0)) for y, x, z, L in ((0.545, 0.22, 0.24, 0.058), (0.480, 0.24, 0.26, 0.062), (0.410, 0.26, 0.26, 0.066), (0.02, 0.34, 0.10, 0.100), (0.10, 0.34, 0.02, 0.080))]
    out += [plated(y, 0, 0.40, L) for y, L in ((0.300, 0.075), (0.225, 0.090), (0.135, 0.105), (0.040, 0.115))]
    for k, (y, L) in enumerate(((0.36, 0.040), (0.45, 0.046), (0.54, 0.040))):                                            # along the nose
        out.append(claw(M, s(0, y, 0.150 - 0.10 * (y - 0.36)), (0, 0.7, 0.8), L, 0.017, (0, 0.2, 0), "head", heat=0.10))
    out.append(claw(M, s(0, 0.585, -0.088), (0, 0.35, -1.0), 0.075, 0.021, (0, 0.40, 0), "jaw", heat=0.10))
    out.append(claw(M, s(0, 0.46, -0.106), (0, 0.45, -1.0), 0.052, 0.017, (0, 0.40, 0), "jaw", heat=0.10))
    return out


# ---- armour --------------------------------------------------------------------------------------------------------------------------------------------
def blade(M, c, w, up, L, thick, lean, seed, bone, heat=0.0):
    """A blade of volcanic glass standing on the back: a flat splinter, leaning toward the tail."""
    rng = np.random.default_rng(seed)
    f0 = unit(up + w * lean)
    side = unit(np.cross(w, up))
    base = 0.42 * L
    pts = [(-0.55 * base, -0.12 * L), (-0.40 * base, 0.30 * L), (0.10 * base, 0.80 * L), (0.42 * base, L), (0.46 * base, 0.62 * L), (0.70 * base, 0.24 * L), (0.80 * base, -0.12 * L)]
    mid = [(-0.30 * base, 0.0), (0.02 * base, 0.42 * L), (0.36 * base, 0.86 * L), (0.36 * base, 0.30 * L), (0.40 * base, -0.05 * L)]
    import bmesh
    bm = bmesh.new()
    at3 = lambda x, z, t: tuple(np.asarray(c) + w * (x + rng.uniform(-0.02, 0.02) * L) + f0 * z + side * t)                           # noqa: E731
    rim = [bm.verts.new(at3(x, z, 0)) for x, z in pts]
    for q in (-1, 1):
        a, b, d = [bm.verts.new(at3(x, z, q * thick * k)) for (x, z), k in zip(((0.12 * base, -0.08 * L), (0.14 * base, 0.34 * L), (0.34 * base, 0.74 * L)), (1.0, 0.85, 0.42))]
        for v in ((rim[0], rim[1], a), (rim[1], b, a), (rim[1], rim[2], b), (rim[2], d, b), (rim[2], rim[3], d), (rim[3], rim[4], d), (rim[4], b, d), (rim[4], rim[5], b), (rim[5], a, b), (rim[5], rim[6], a)):
            bm.faces.new(v if q > 0 else v[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bc.DETAIL > 0.6:
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=0.004, segments=1, affect="EDGES", clamp_overlap=True)
    o = bc.mesh_from_bmesh("blade", bm)
    bc.set_mat(o, M["glass"])
    bc.shade(o, True, 25)
    mo.note(o, "warmth", np.clip(heat + ((sdf.points(o) - np.asarray(c)) @ f0) / L * 0.95, 0, 1))
    return (o, bone)


def bone_at(a):
    """The bone of neck, body or tail at `a` metres down the back."""
    c = np.array([np.interp(a, ALONG, SMOOTH[:, k]) for k in range(3)])
    B = {k: v for k, v in bones_of().items() if "." not in k}
    best = min(B, key=lambda k: np.linalg.norm(c - (B[k][0] + np.clip((c - B[k][0]) @ (B[k][1] - B[k][0]) / ((B[k][1] - B[k][0]) @ (B[k][1] - B[k][0])), 0, 1) * (B[k][1] - B[k][0]))))
    return best


def on_back(f, a, g):
    """On the skin at `a` metres down the back, g degrees round from the ridge: place, the way to the tail, and out of the skin."""
    c = np.array([np.interp(a, ALONG, SMOOTH[:, k]) for k in range(3)])
    w = unit(np.array([np.interp(a + 0.06, ALONG, SMOOTH[:, k]) - np.interp(a - 0.06, ALONG, SMOOTH[:, k]) for k in range(3)]))
    u = np.cross(A(1, 0, 0), w)
    u = unit(u if u[2] > 0 else -u)
    d = u * math.cos(math.radians(g)) + A(1, 0, 0) * math.sin(math.radians(g))
    p = np.array([c])
    for _ in range(80):
        p = p + 0.8 * max(float(-f(p)[0]), -0.03) * d
    return p[0], w, sdf.normals(f, p)[0]


def scute(M, p, w, n, L, bone, mat="plate", heat=0.12):
    """A keeled scale: a lozenge lying along w, its tail end lifted off the skin."""
    import bmesh
    s = unit(np.cross(w, n))
    w = unit(np.cross(n, s))
    W = 0.36 * L
    rim = [(-0.50, 0, -0.10), (-0.26, 0.80, -0.06), (0.12, 1.0, -0.02), (0.55, 0.0, 0.16), (0.12, -1.0, -0.02), (-0.26, -0.80, -0.06)]
    top = [(-0.30, 0, 0.12), (0.05, 0, 0.24), (0.36, 0, 0.24)]
    bm = bmesh.new()
    P3 = lambda x, y, z: tuple(p + w * x * L + s * y * W + n * z * L * 0.9)                                                                # noqa: E731
    R, T = [bm.verts.new(P3(*q)) for q in rim], [bm.verts.new(P3(*q)) for q in top]
    U = bm.verts.new(P3(0.05, 0, -0.10))
    for v in ((R[0], R[1], T[0]), (R[1], R[2], T[1], T[0]), (R[2], R[3], T[2], T[1]), (R[3], R[4], T[1], T[2]), (R[4], R[5], T[0], T[1]), (R[5], R[0], T[0])):
        bm.faces.new(v)
    for a, b in zip(R, R[1:] + R[:1]):
        bm.faces.new((b, a, U))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bc.DETAIL > 0.6:
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=0.0032, segments=1, affect="EDGES", clamp_overlap=True)
    o = bc.mesh_from_bmesh("scute", bm)
    bc.set_mat(o, M[mat])
    bc.shade(o, True, 32)
    Z = (sdf.points(o) - p) @ n / L
    mo.note(o, "edge", np.clip((Z - 0.08) / 0.14, 0, 1))
    mo.note(o, "pit", np.clip((0.02 - Z) / 0.10, 0, 1))
    mo.note(o, "warmth", heat * np.clip(1 - Z / 0.12, 0, 1))
    return (o, bone)


def armour(M, f):
    out, end = [], ALONG[-1]
    # blades down the ridge: short on the neck, tallest between the shoulders, dying out along the tail; the last ones make the tail a flail
    A0 = np.concatenate([np.linspace(0.18, 1.05, 7), np.linspace(1.24, 3.0, 9), np.linspace(3.22, end - 0.55, 12)])
    for k, a in enumerate(A0):
        L = np.interp(a, [0, 0.6, 1.5, 2.1, 3.0, 4.2, end], [0.13, 0.19, 0.34, 0.36, 0.26, 0.19, 0.12]) * (1.0 if k % 2 else 0.86)
        p, w, n = on_back(f, a, 0)
        out.append(blade(M, p - n * 0.02, w, n, L, 0.030 * L / 0.3 + 0.008, 0.45, 100 + k, bone_at(a)))
        if 1.1 < a < 3.1:                                       # a lower row to either side
            for q in (-1, 1):
                p, w, n = on_back(f, a + 0.10, 26 * q)
                out.append(blade(M, p - n * 0.02, w, n, L * 0.50, 0.018, 0.65, 200 + 2 * k + (q > 0), bone_at(a + 0.10)))
    tip = SMOOTH[-1]
    for k, (d, L) in enumerate((((0, 0.75, 0.75), 0.40), ((0.72, 0.62, 0.20), 0.36), ((-0.72, 0.62, 0.20), 0.36), ((0.42, 0.85, -0.42), 0.27), ((-0.42, 0.85, -0.42), 0.27), ((0, 1, 0.05), 0.34))):
        c = tip + A(0, -0.10, 0) + A(*d) * 0.02
        out.append(claw(M, c, d, L, 0.040, (0, 0.18, 0.05), "tail6", mat="glass", heat=0.0, sides=6))
    for k, (y, L) in enumerate(((3.28, 0.21), (3.44, 0.25))):
        for q in (-1, 1):
            out.append(claw(M, A(0.02 * q, y, 0.985), (0.85 * q, 0.55, 0.12), L, 0.030, (0, 0.25, 0.05), "tail5", mat="glass", sides=6))
    # keeled scales in rows on neck, flanks and tail
    rng = np.random.default_rng(5)
    for g, a0, a1, L in ((30, 0.22, 1.10, 0.115), (56, 0.26, 1.16, 0.105), (50, 1.30, 3.05, 0.165), (72, 1.66, 2.95, 0.150), (34, 3.10, end - 0.9, 0.140), (62, 3.05, end - 1.2, 0.125)):
        n = max(3, round((a1 - a0) / (L * 0.86)))
        for i in range(n):
            a = a0 + (a1 - a0) * (i + 0.5 * (g in (56, 72, 62))) / n
            size = L * np.interp(a, [0, 0.4, 3.0, end], [0.80, 1.0, 1.0, 0.45]) * rng.uniform(0.93, 1.08)
            for q in (-1, 1):
                p, w, nn = on_back(f, a, g * q)
                if abs(p[0]) > 0.17 and 1.18 < a < 1.75 and g > 45:                       # (there the wing's muscle begins)
                    continue
                out.append(scute(M, p, w, nn, size, bone_at(a)))
    # and on thigh, shin, upper arm and forearm: plates following the limb
    side = []
    base = trunk()
    for a, b, bone, field, rows, L, front in ((HIP + A(0.05, -0.05, 0.02), KNEE, "thigh.L", base, 4, 0.20, A(0.80, -0.55, 0.25)), (KNEE, ANKLE, "shin.L", leg()[0], 4, 0.130, A(0.25, -0.90, -0.2)),
                                              (ANKLE, BALL, "foot.L", leg()[0], 4, 0.100, A(0.1, -0.70, 0.6)), (SH, EL, "upper_arm.L", arm()[0], 5, 0.150, A(-0.25, 0.12, 0.95)), (EL, WR, "forearm.L", arm()[0], 6, 0.140, A(-0.35, -0.55, 0.75))):
        w = unit(b - a)
        d0 = unit(front - w * (front @ w))
        s0 = np.cross(w, d0)
        for i in range(rows):
            for g in ((-34, 34) if i % 2 else (0,)):
                c = a + (b - a) * (0.14 + 0.80 * i / rows)
                d = d0 * math.cos(math.radians(g)) + s0 * math.sin(math.radians(g))
                p, ok = sdf.cast(field, [c + d * 0.5], -d, reach=0.52)
                if ok[0]:
                    side.append(scute(M, p[0], w, sdf.normals(field, p)[0], L * (1 - 0.35 * i / rows), bone))
    for k, (u, L) in enumerate(((0.0, 0.20), (0.16, 0.16), (0.30, 0.12))):                                    # spikes at the elbow
        side.append(claw(M, EL + unit(EL - SH) * 0.02 + A(-0.06 - u * 0.6, 0.06 + 0.02 * k, 0.03), (0.25 - u, 0.80, 0.55), L, 0.034 - 0.006 * k, (0, 0.2, -0.1), "upper_arm.L", mat="bone"))
    return out, side


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------------
_finger0 = [unit(p[1] - p[0]) for p in FINGERS]

# every number of a pose. The feet: where the ball stands, the lean of the long foot (deg: 0 as at rest, more = heel up), the bend of the toes.
# The wings (left; "R" mirrored unless given): where the wrist goes, toward what the elbow points, which way the first and the last finger lie,
# where the knuckles point, and how far the fingers' outer joints curl under.
FOLD = dict(w=(0.92, -0.92, 0.17), e=(0.55, 0.85, 0.75), lead=(0.16, 0.86, 0.34), trail=(-0.02, 0.62, 0.78), hand=(0.12, -0.95, -0.42), cup=0.0)
STAND = dict(hip=(0, 0, -0.10), pel=(0, 0, 0), spn=(3, 0, 0), chs=(4, 0, 0), nkL=(-8, 0), nkH=(6, 0), hd=(4, 0, 0), jaw=-7.0, tl=(-4, 0, 3, 0),
             fL=(0.44, 0.30, 0.085, 0, 0), fR=(-0.44, 0.18, 0.085, 0, 0),
             **{"L" + k: v for k, v in FOLD.items()}, **{"R" + k: ((-v[0], *v[1:]) if isinstance(v, tuple) else v) for k, v in FOLD.items()})


def wings(**k):
    """The same for both wings."""
    out = {}
    for n, v in k.items():
        out["L" + n] = v
        out["R" + n] = (-v[0], *v[1:]) if isinstance(v, tuple) else v
    return out


def solve(p, v):
    p.move("hips", v["hip"])
    p.turn("hips", *v["pel"])
    p.turn("spine", *v["spn"])
    p.turn("chest", *v["chs"])
    for n, k in (("neck", "nkL"), ("neck2", "nkL"), ("neck3", "nkH"), ("neck4", "nkH")):
        p.turn(n, v[k][0], 0, v[k][1])
    p.face("head", *v["hd"])
    p.turn("jaw", v["jaw"])
    a, b, c, d = v["tl"]
    for i, n in enumerate(TN):
        k = i / (len(TN) - 1)
        p.turn(n, a * (1 - k) + c * k, 0, b * (1 - k) + d * k)
    for s, q in (("L", 1), ("R", -1)):
        m = A(q, 1, 1)
        x, y, z, lean, toe = v["f" + s]
        ankle0, ball0 = ANKLE * m, BALL * m
        up = be.turn_matrix(-lean) @ (ankle0 - ball0)
        ankle = A(x, y, z) + up
        got = p.reach(f"thigh.{s}", f"shin.{s}", ankle, A(0.18 * q, -1, 0.15))
        p.aim(f"foot.{s}", A(x, y, z) - got, (1, 0, 0), (1, 0, 0))
        p.face(f"toes.{s}", x=toe)
        w = lambda n: np.asarray(v[s + n], dtype=float)                                        # noqa: E731
        p.reach(f"upper_arm.{s}", f"forearm.{s}", w("w"), w("e"))
        lead, trail = unit(w("lead")), unit(w("trail"))
        n1 = unit(np.cross(lead, trail)) * q
        hand0 = unit(A(0.12, -0.18, -0.02) * m)
        p.aim(f"hand.{s}", w("hand"), np.cross(np.cross(w("hand"), A(0, 0, 1) if abs(unit(w("hand"))[2]) < 0.95 else A(0, -1, 0)), w("hand")), (0, 0, 1), hand0)
        whole = math.acos(np.clip(lead @ trail, -1, 1))
        for k in range(4):
            t = k / 3
            d1 = (math.sin((1 - t) * whole) * lead + math.sin(t * whole) * trail) / max(math.sin(whole), 1e-3) if whole > 0.02 else lead
            p.aim(f"finger{k}a.{s}", d1, n1, (0, 0, 1), _finger0[k] * m)
            D = p.of(f"finger{k}a.{s}")
            ax = D @ np.cross(A(0, 0, 1), _finger0[k] * m)                                      # bend the outer joint toward the underside
            p.D[f"finger{k}b.{s}"] = np.array(Matrix.Rotation(math.radians(v[s + "cup"]) * 1.0, 3, Vector(ax))) @ D


def idle_keys(arm):
    """Breathing; the head sways, the tail drags to and fro."""
    be.film(arm, STAND, [(1, {}), (25, dict(hip=(0.02, 0, -0.125), chs=(6, 0, 1), nkL=(-9, 5), nkH=(7, 4), hd=(6, 14, 0), jaw=0, tl=(-4, -5, 3, -9))),
                         (49, dict(hip=(0, 0, -0.10), nkL=(-8, 0), hd=(3, 2, 0), jaw=-8, tl=(-3, 1, 4, 3))), (73, dict(hip=(-0.02, 0, -0.125), chs=(6, 0, -1), nkL=(-9, -5), nkH=(7, -4), hd=(6, -14, 0), jaw=0, tl=(-4, 6, 3, 9))), (97, {})], solve, 3, loop=True)


def gait(arm, frames, reach, lift, bob, lean, drop):
    """A walk on all fours: hind foot and the opposite knuckles together. reach: metres a foot travels on the ground."""
    keys, n = [], 16

    def step(ph):
        """Along the ground for half the round (back), through the air for the other half: (forward .. back, height)."""
        ph %= 1.0
        if ph < 0.5:
            return -0.5 + ph * 2, 0.0
        s = (ph - 0.5) * 2
        return 0.5 - (s * s * (3 - 2 * s)), math.sin(math.pi * s)
    for i in range(n + 1):
        ph = i / n
        k, two_pi = {}, 2 * math.pi
        for s, q, off in (("L", 1, 0.0), ("R", -1, 0.5)):
            y, z = step(ph + off)
            k["f" + s] = (0.40 * q, 0.26 + reach * y, 0.085 + lift * z, 34 * max(0, y - 0.12) * (z == 0) + 26 * z, -10 * z)
            y, z = step(ph + off + 0.5 + 0.06)
            k[s + "w"] = (0.88 * q, -0.98 + reach * 0.86 * y, 0.17 + lift * 0.9 * z)
            k[s + "hand"] = (0.12 * q, -0.95, -0.42 - 0.5 * z)
            k[s + "lead"], k[s + "trail"] = (0.16 * q, 0.86, 0.34 + 0.10 * z), (-0.02 * q, 0.62, 0.78)
        c, c2 = math.cos(two_pi * ph), math.cos(2 * two_pi * ph)
        k.update(hip=(0.045 * math.sin(two_pi * ph), 0, drop - bob * c2), pel=(lean, 4 * math.sin(two_pi * ph), 6 * c), spn=(3, 0, -4 * c), chs=(4 + 1.5 * c2, -3 * math.sin(two_pi * ph), -7 * c), nkL=(-6 + 1.5 * c2, 3 * c), nkH=(5, 3 * c),
                 hd=(6 + 2 * c2, 0, 0), jaw=-3.0 + 3 * c2, tl=(-3, 6 * math.sin(two_pi * ph + 0.6), 3, 8 * math.sin(two_pi * ph - 0.9)))
        keys.append((1 + round(i * (frames - 1) / n), k))
    be.film(arm, STAND, keys, solve, 2, loop=True)


def walk_keys(arm):
    gait(arm, 41, 0.62, 0.20, 0.018, 0, -0.12)


def run_keys(arm):
    gait(arm, 25, 0.98, 0.30, 0.035, 3, -0.17)


SPREAD = dict(w=(1.72, -0.62, 2.35), e=(0.35, 0.70, 0.45), lead=(1.0, 0.02, 0.20), trail=(-0.05, 1.0, 0.0), hand=(0.55, -0.80, 0.0), cup=6.0)
REAR = dict(hip=(0, 0.10, 0.08), pel=(-34, 0, 0), spn=(-10, 0, 0), chs=(-8, 0, 0), nkL=(8, 0), nkH=(16, 0), hd=(-4, 0, 0), jaw=22.0, tl=(16, 0, 7, 0), fL=(0.50, 0.20, 0.085, 0, 0), fR=(-0.50, 0.34, 0.085, 0, 0))
HIGH = wings(w=(1.55, -0.10, 3.40), e=(0.75, 0.45, 0.1), lead=(0.72, 0.18, 0.68), trail=(0.05, 0.98, 0.20), hand=(0.35, -0.30, 0.9), cup=4.0)
LOW = wings(w=(1.60, -0.85, 1.35), e=(0.30, 0.70, 0.75), lead=(0.86, -0.05, -0.50), trail=(0.0, 0.98, -0.18), hand=(0.55, -0.70, -0.5), cup=-22.0)


def jump_keys(arm):
    """Crouch, one beat into the air, down on all fours (the game drives this clip by height: take-off 13, top 19, falling 26, touch-down 28)."""
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.06, -0.34), pel=(6, 0, 0), nkL=(-14, 0), nkH=(16, 0), **wings(w=(1.10, -0.60, 0.70), lead=(0.70, 0.60, 0.40), trail=(0.0, 0.9, 0.45)))),
                         (13, dict(hip=(0, 0, 0.05), pel=(-16, 0, 0), jaw=16, fL=(0.40, 0.42, 0.06, 40, 10), fR=(-0.40, 0.40, 0.06, 40, 10), tl=(6, 0, 4, 0), **HIGH)),
                         (19, dict(hip=(0, 0, 0.10), pel=(-10, 0, 0), jaw=22, fL=(0.40, 0.75, 0.30, 50, 20), fR=(-0.40, 0.75, 0.30, 50, 20), tl=(2, 0, -4, 0), **LOW)),
                         (26, dict(hip=(0, 0, 0.05), pel=(-14, 0, 0), jaw=18, fL=(0.44, 0.10, 0.12, -10, -10), fR=(-0.44, 0.10, 0.12, -10, -10), tl=(4, 0, 8, 0), **HIGH)),
                         (30, dict(hip=(0, 0, -0.36), chs=(8, 0, 0), nkL=(-16, 0), nkH=(18, 0), hd=(12, 0, 0), jaw=12, tl=(-6, 0, -4, 0))), (40, {})], solve)


def hit_keys(arm):
    be.film(arm, STAND, [(1, {}), (4, dict(hip=(0.04, 0.12, -0.08), pel=(-4, 0, 3), chs=(-4, 4, -5), nkL=(8, -12), nkH=(14, -16), hd=(-24, -30, 14), jaw=30, tl=(4, 6, 6, 10))),
                         (9, dict(hip=(0.03, 0.10, -0.12), nkL=(0, -8), nkH=(10, -10), hd=(-10, -18, 8), jaw=18, tl=(0, 4, 5, 6))), (20, {})], solve)


@bc.hit(14)
def wave_keys(arm):
    """The roar: up on the hind legs, wings wide, and the whole neck behind it."""
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.02, -0.26), chs=(12, 0, 0), nkL=(16, 0), nkH=(22, 0), hd=(34, 0, 0), jaw=0, tl=(-8, 0, -6, 0))),
                         (15, {**REAR, **HIGH, "nkL": (-4, 0), "nkH": (2, 0), "hd": (-34, 0, 0), "jaw": 38}),
                         (20, {**REAR, **wings(**{**SPREAD, "w": (1.72, -0.35, 2.95)}), "nkL": (0, 3), "nkH": (4, 5), "hd": (-26, 7, 5), "jaw": 42}), (25, {**REAR, **wings(**{**SPREAD, "w": (1.74, -0.40, 2.90)}), "nkL": (0, -3), "nkH": (4, -5), "hd": (-26, -7, -5), "jaw": 40}),
                         (30, {**REAR, **wings(**{**SPREAD, "w": (1.72, -0.35, 2.95)}), "nkL": (0, 3), "nkH": (4, 4), "hd": (-24, 5, 4), "jaw": 42}), (35, {**REAR, **wings(**{**SPREAD, "w": (1.70, -0.45, 2.85)}), "hd": (-16, 0, 0), "jaw": 30}),
                         (44, dict(hip=(0, 0, -0.26), chs=(8, 0, 0), nkL=(-12, 0), nkH=(12, 0), jaw=8)), (54, {})], solve)


@bc.hit(13)
def bite_keys(arm):
    """Snap: the neck drawn back like a bow, and let go."""
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.16, -0.12), chs=(-3, 0, 0), nkL=(-30, 0), nkH=(30, 0), hd=(8, 0, 0), jaw=26, tl=(-2, 0, 6, 0))),
                         (12, dict(hip=(0, -0.22, -0.20), pel=(5, 0, 0), chs=(10, 0, 0), nkL=(20, 0), nkH=(9, 0), hd=(14, 0, 0), jaw=40, tl=(2, 0, -4, 0))),
                         (14, dict(hip=(0, -0.26, -0.22), pel=(6, 0, 0), chs=(12, 0, 0), nkL=(24, 0), nkH=(10, 0), hd=(20, 0, 0), jaw=-10, tl=(3, 0, -5, 0))),
                         (19, dict(hip=(0, -0.20, -0.20), pel=(5, 0, 0), chs=(10, 0, 0), nkL=(20, 4), nkH=(8, 8), hd=(12, 16, 12), jaw=-8)), (30, {})], solve)


@bc.hit(17)
def slam_keys(arm):
    """Both wings up, and the whole weight down on the knuckles."""
    be.film(arm, STAND, [(1, {}), (6, dict(hip=(0, 0.05, -0.28), chs=(8, 0, 0), nkL=(-14, 0), nkH=(18, 0), jaw=2)), (12, {**REAR, **HIGH, "hd": (4, 0, 0), "jaw": 26}), (14, {**REAR, **HIGH, "hd": (6, 0, 0), "jaw": 30}),
                         (17, dict(hip=(0, -0.10, -0.30), pel=(8, 0, 0), chs=(12, 0, 0), nkL=(6, 0), nkH=(14, 0), hd=(22, 0, 0), jaw=34, tl=(12, 0, 6, 0), **wings(w=(1.34, -1.10, 0.15), e=(0.60, 0.60, 0.80), lead=(0.92, 0.36, 0.16), trail=(0.10, 0.92, 0.38), hand=(0.35, -0.92, -0.15), cup=-6.0))),
                         (22, dict(hip=(0, -0.08, -0.30), pel=(6, 0, 0), chs=(10, 0, 0), nkL=(4, 0), nkH=(12, 0), hd=(18, 0, 0), jaw=18, tl=(4, 0, 4, 0), **wings(w=(1.30, -1.08, 0.15), e=(0.60, 0.60, 0.80), lead=(0.86, 0.48, 0.20), trail=(0.08, 0.90, 0.42), hand=(0.35, -0.92, -0.15), cup=-3.0))), (36, {})], solve)


@bc.hit(16)
def tail_keys(arm):
    """The flail: the body coils to one side, and the tail comes round from the other (the game turns the whole beast with it)."""
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0.05, 0, -0.20), pel=(0, 4, 10), spn=(3, 0, 8), chs=(4, 0, 8), nkL=(-6, 14), nkH=(6, 14), hd=(6, 60, 0), tl=(-3, -16, 3, -14))),
                         (13, dict(hip=(0, 0, -0.24), pel=(0, -3, -4), nkL=(-6, 8), nkH=(6, 8), hd=(6, 30, 0), jaw=16, tl=(-4, -9, 1, -20))),
                         (17, dict(hip=(-0.05, 0, -0.24), pel=(0, -5, -12), spn=(3, 0, -8), chs=(4, 0, -6), nkL=(-6, -8), nkH=(6, -8), hd=(6, -34, 0), jaw=24, tl=(-5, 17, 0, 12))),
                         (22, dict(hip=(-0.04, 0, -0.22), pel=(0, -4, -9), spn=(3, 0, -6), nkL=(-6, -6), nkH=(6, -6), hd=(6, -20, 0), jaw=12, tl=(-4, 15, 2, 21))), (36, {})], solve)


@bc.hit(16)
def breath_keys(arm):
    """Fills its chest, then holds the head low and burns (the game holds this pose and turns the head)."""
    low = dict(hip=(0, -0.10, -0.24), pel=(4, 0, 0), chs=(8, 0, 0), nkL=(6, 0), nkH=(22, 0), hd=(12, 0, 0), jaw=42, tl=(4, 0, -2, 0))
    be.film(arm, STAND, [(1, {}), (6, dict(hip=(0, 0.10, -0.06), pel=(-6, 0, 0), chs=(-6, 0, 0), nkL=(-22, 0), nkH=(12, 0), hd=(-22, 0, 0), jaw=10, tl=(2, 0, 4, 0))),
                         (11, dict(hip=(0, 0.16, -0.04), pel=(-8, 0, 0), chs=(-9, 0, 0), nkL=(-28, 0), nkH=(16, 0), hd=(-26, 0, 0), jaw=18, tl=(4, 0, 6, 0))), (16, low), (20, {**low, "nkL": (7, 1)}), (24, {**low, "nkL": (5, -1), "jaw": 40}), (28, low), (40, {})], solve)


def fly_keys(arm):
    """Hovering, one beat of the wings (a loop): the body rises as they come down."""
    air = dict(pel=(-30, 0, 0), spn=(-6, 0, 0), chs=(-4, 0, 0), nkL=(12, 0), nkH=(20, 0), hd=(10, 0, 0), jaw=8.0, tl=(6, 0, -5, 0), fL=(0.36, 0.62, 0.32, 60, 26), fR=(-0.36, 0.70, 0.28, 60, 26))
    be.film(arm, {**STAND, **air}, [(1, dict(hip=(0, 0, -0.05), **HIGH)), (7, dict(hip=(0, 0, 0.04), tl=(3, 0, -2, 0), **wings(**{**SPREAD, "w": (1.80, -0.70, 2.55), "lead": (1.0, -0.12, 0.05), "cup": -8.0}))), (12, dict(hip=(0, 0, 0.10), tl=(1, 0, 3, 0), **LOW)),
                                    (18, dict(hip=(0, 0, 0.02), tl=(5, 0, 1, 0), **wings(w=(1.30, -0.45, 2.20), e=(0.55, 0.75, 0.30), lead=(0.80, 0.50, -0.10), trail=(0.0, 1.0, -0.05), hand=(0.45, -0.60, 0.2), cup=26.0))), (25, dict(hip=(0, 0, -0.05), **HIGH))], solve, 2, loop=True)


def dive_keys(arm):
    """Wings back, all of it one line, mouth open (held; the game drives it)."""
    sweep = wings(w=(1.35, 0.10, 2.02), e=(0.50, -0.2, 0.6), lead=(0.62, 0.78, 0.08), trail=(0.02, 1.0, -0.02), hand=(0.6, 0.4, 0.0), cup=4.0)
    dart = dict(hip=(0, 0, 0.0), pel=(4, 0, 0), nkL=(30, 0), nkH=(16, 0), hd=(6, 0, 0), jaw=30, tl=(-2, 0, -2, 0), fL=(0.32, 1.25, 0.92, 95, 20), fR=(-0.32, 1.25, 0.92, 95, 20))
    be.film(arm, STAND, [(1, dict(**{**dart, "pel": (-24, 0, 0), "nkL": (10, 0), "nkH": (16, 0), "hd": (14, 0, 0)}, **HIGH)), (8, dict(**dart, **sweep)), (16, dict(**{**dart, "tl": (-3, 0, 1, 0)}, **sweep)), (24, dict(**dart, **sweep))], solve)


@bc.hit(12)
def fall_keys(arm):
    """It rears, burns out, and goes down on its side."""
    down = dict(hip=(0.10, 0.05, -0.98), pel=(0, 24, 6), spn=(2, 8, 4), chs=(2, 10, 6), nkL=(16, 12), nkH=(4, 16), hd=(22, 26, 34), jaw=20, tl=(-6, 8, 1, 10), fL=(0.92, 0.30, 0.10, 50, 0), fR=(-0.22, -0.12, 0.12, 40, 0),
                Lw=(1.62, -0.40, 0.22), Le=(0.5, 0.3, 0.9), Llead=(0.96, 0.30, -0.06), Ltrail=(0.10, 0.98, 0.06), Lhand=(0.6, -0.8, -0.1), Lcup=-4.0,
                Rw=(-1.20, -0.95, 0.14), Re=(-0.6, 0.6, 0.8), Rlead=(-0.70, 0.70, 0.08), Rtrail=(0.02, 0.98, 0.14), Rhand=(-0.4, -0.9, -0.1), Rcup=-2.0)
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.12, -0.06), pel=(-14, 0, 0), chs=(-8, 0, 0), nkL=(-14, 6), nkH=(4, 8), hd=(-46, 12, 14), jaw=42, **wings(w=(1.50, -0.60, 1.90), e=(0.5, 0.7, 0.4), lead=(0.95, 0.25, 0.25), trail=(0, 1, 0.1), hand=(0.5, -0.8, 0.0), cup=10.0))),
                         (16, dict(hip=(0.02, 0.06, -0.30), pel=(0, 8, 2), nkL=(6, 8), nkH=(8, 10), hd=(-4, 18, 18), jaw=34)), (26, {**down, "hip": (0.08, 0.05, -0.90)}), (30, {**down, "hip": (0.09, 0.05, -0.94)}), (36, down), (48, down)], solve)


def recipe_dragon():
    J = rig()
    R = {"hips": (0.3, 0.28), "spine": (0.3, 0.30), "chest": (0.34, 0.36), "neck": 0.22, "shoulder": 0.14, "elbow": 0.09, "wrist": 0.07, "hip": 0.16, "knee": 0.10, "ankle": 0.07, "toe": 0.06}
    M = mats()
    if os.environ.get("ONLY") == "head":                       # (while shaping it)
        return J, R, M, head(M), H, {"Idle": idle_keys}
    P, side, f = body(M)
    skull = head(M)
    grow = Matrix.Translation(Vector(SKULL)) @ Matrix.Diagonal((BIG, BIG, BIG, 1)) @ Matrix.Translation(-Vector(SKULL))
    for o, _ in skull:
        o.data.transform(grow)
    P += skull
    more, limbs = armour(M, f)
    side += wing(M) + limbs
    P += more + side + mo.mirrored(side)
    return J, R, M, P, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Bite": bite_keys, "Combo2": tail_keys, "Combo3": slam_keys,
                           "Breath": breath_keys, "Fly": fly_keys, "Dive": dive_keys, "Fall": fall_keys}
