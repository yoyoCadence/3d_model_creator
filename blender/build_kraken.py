"""碧環海魔 Ringed Kraken, the lord of the drowned palace (build_monsters.py --char kraken).

What pulled the palace down. An octopus as tall as its gates, the colour of old wine, with the rings of the little blue-ringed kind on it - they take
light when it means harm. It wears the crown of the last king on the neck of its mantle, and swings the anchor of the ship that came to look for him.
Eight arms of ten bones each; a pose says where an arm's curve runs (over the ground, up, at somebody) and the bones are laid along it.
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
from beast_parts import boxed, unit
from build_character import make_mat, mirror_joints
from sdf import ball, blend, carve, egg, tube

H = 3.2
A = lambda *p: np.array(p, dtype=float)                                                # noqa: E731
Z = A(0, 0, 1)

# ---- joints -----------------------------------------------------------------------------------------------------------------------------------------
CORE = A(0, 0, 0.95)                                           # the middle, where the arms meet
SPINE, CHEST, NECK, SKULL, SACK, TIP = A(0, 0, 1.12), A(0, -0.02, 1.28), A(0, 0.16, 1.58), A(0, 0.44, 1.92), A(0, 0.74, 2.34), A(0, 1.00, 2.86)
R0 = 0.30                                                      # how far out the arms begin
SEG = A(0.42, 0.40, 0.36, 0.33, 0.31, 0.29, 0.27, 0.26, 0.24, 0.22)                             # the bones of an arm
NB = len(SEG)
JOINT = np.concatenate([[0], np.cumsum(SEG)])
LONG = JOINT[-1]
TH = [22.5, 67.5, 112.5, 157.5]                                # where the arms sit: degrees from straight ahead, 4 on the left, 4 on the right
SIDE = [(k % 4, 1 if k < 4 else -1) for k in range(8)]
LEFT, RIGHT = 0, 4                                             # the two in front (the right one has the anchor)


def heading(deg):
    a = math.radians(deg)
    return A(math.sin(a), -math.cos(a), 0)


DIR = [heading(TH[i] * q) for i, q in SIDE]
ACROSS = [np.cross(Z, d) for d in DIR]                         # to the arm's left, looking along it
ROOT = [CORE + d * R0 for d in DIR]


def bone(k, i):
    n, q = SIDE[k]
    s = "L" if q > 0 else "R"
    shared = {0: ("upper_arm", "forearm", "hand"), 2: ("thigh", "shin", "foot")}.get(n, ())
    return f"{shared[i]}.{s}" if i < len(shared) else f"arm{n + 1}{'abcdefghij'[i]}.{s}"


ARM = [[bone(k, i) for i in range(NB)] for k in range(8)]
MOUTH = A(0, 0, 0.80)
EYE, RE = lambda q: A(0.335 * q, -0.285, 1.500), 0.128                                    # noqa: E731
LOOK = lambda q: unit(A(0.66 * q, -0.74, 0.06))                                                   # noqa: E731


def rig():
    pt = lambda k, i: tuple(ROOT[k] + DIR[k] * JOINT[i])                                         # noqa: E731
    J = mirror_joints({
        "hips": tuple(CORE), "spine": tuple(SPINE), "chest": tuple(CHEST), "neck": tuple(NECK), "head": tuple(SKULL), "head_top": tuple(SACK),
        "shoulder.L": pt(0, 0), "elbow.L": pt(0, 1), "wrist.L": pt(0, 2), "hand_end.L": pt(0, 3), "hip.L": pt(2, 0), "knee.L": pt(2, 1), "ankle.L": pt(2, 2), "toe.L": pt(2, 3)})
    chains = [(["sack"], [SACK, TIP], "head"), (["beak1"], [MOUTH + A(0, -0.06, 0.03), MOUTH + A(0, -0.02, -0.12)], "hips"), (["beak2"], [MOUTH + A(0, 0.06, 0.03), MOUTH + A(0, 0.02, -0.12)], "hips"),
              (["siphon"], [A(0.30, 0.02, 1.18), A(0.52, -0.06, 1.14)], "chest")]
    chains += [([f"lid.{s}"], [EYE(q), EYE(q) + LOOK(q) * 0.1], "chest") for s, q in (("L", 1), ("R", -1))]
    for k, (n, q) in enumerate(SIDE):
        i0 = 3 if n in (0, 2) else 0
        chains.append((ARM[k][i0:], [ROOT[k] + DIR[k] * JOINT[i] for i in range(i0, NB + 1)], ARM[k][i0 - 1] if i0 else "hips"))
    be.rig(chains, parents={"upper_arm.L": "hips", "upper_arm.R": "hips"})
    return J


# ---- how thick an arm is, and what moves with it ---------------------------------------------------------------------------------------------------------
def thick(s):
    return np.interp(s, [0, 0.4, 1.0, 1.7, 2.3, 2.75, 3.0, LONG], [0.185, 0.166, 0.138, 0.102, 0.068, 0.040, 0.022, 0.010])


BELLY = 0.80                                                   # flatter underneath


def along(s):
    """The share of each of an arm's bones in a place s along it."""
    s = np.atleast_1d(np.asarray(s, dtype=float))
    x = np.interp(s, [0, *((JOINT[:-1] + JOINT[1:]) / 2), LONG], [0, *range(NB), NB - 1])
    i = np.clip(np.floor(x).astype(int), 0, NB - 2)
    f = x - i
    f = f * f * (3 - 2 * f)
    W = np.zeros((NB, len(s)))
    W[i, np.arange(len(s))] += 1 - f
    W[i + 1, np.arange(len(s))] += f
    return W


def held(P):
    """Skin weights for the arms' roots and the web between them: {bone: share}, and how much is left for the body."""
    r = np.hypot(P[:, 0], P[:, 1])
    phi = np.degrees(np.arctan2(P[:, 0], -P[:, 1])) % 360
    order = [0, 1, 2, 3, 7, 6, 5, 4]                           # the arms by angle, 22.5 + 45 k
    x = (phi - 22.5) / 45
    k0 = np.floor(x).astype(int)
    u = x - k0
    half = np.degrees(np.arcsin(np.clip(thick(np.maximum(r - R0, 0)) / np.maximum(r, 1e-6), 0, 0.38))) / 45
    u = sdf.step(u, half * 0.9, 1 - half * 0.9)
    W = {n: np.zeros(len(P)) for a in ARM for n in a}
    for j, share in ((k0 % 8, 1 - u), ((k0 + 1) % 8, u)):
        for m in range(8):
            on = j == m
            if on.any():
                k = order[m]
                for n, w in zip(ARM[k], along(np.maximum(P[on] @ DIR[k] - R0, 0))):
                    W[n][on] += w * share[on]
    return W, sdf.step(r, 0.24, 0.56) * sdf.step(-P[:, 2], -1.22, -1.06)


def grip(o, s, k):
    """Skin something that sits on arm k at s along it (one number, or one for each vertex)."""
    W = along(np.broadcast_to(s, len(o.data.vertices)))
    return sdf.skin(o, {n: w for n, w in zip(ARM[k], W) if w.any()})


# ---- colours ------------------------------------------------------------------------------------------------------------------------------------------
def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.05, "noise_scale": 3.5, **k})                # noqa: E731
    M = dict(
        skin=m("skin", "#8C2238", 0.48), cup=m("cup", "#E9C4B0", 0.40), flesh=m("flesh", "#B8485A", 0.34), maw=m("maw", "#26060F", 0.30), horn=m("horn", "#1E1519", 0.26), eye=m("eye", "#FFC94A", 0.12, noise=0.0, emit_strength=1.0),
        gold=m("gold", "#D9A23A", 0.30, metal=0.92, bump="metal", bump_strength=0.15), pearl=m("pearl", "#F3ECE6", 0.16, noise=0.0), iron=m("iron", "#3E4144", 0.62, metal=0.75, bump="metal", bump_strength=0.7),
        wood=m("wood", "#4A3626", 0.88, bump="stone", bump_strength=0.4), shell=m("shell", "#CFC6B4", 0.80, bump="stone", bump_strength=0.4), weed=m("weed", "#3F6A3A", 0.6))
    p = mo.Paint(M["skin"])
    under = p.math("MAXIMUM", p.attr("under"), p.mul(p.attr("web"), p.step(p.up(), 0.10, -0.35)))
    top = p.inv(under)
    p.lay(p.mul(p.step(p.noise(3.2, 5, 0.6), 0.44, 0.62), 0.85), "#5E1634")
    p.lay(p.mul(p.step(p.noise(6.5, 5, 0.65), 0.56, 0.72), 0.70), "#C24A41")
    p.lay(p.mul(p.attr("back"), p.add(0.45, p.mul(p.step(p.noise(5, 4), 0.35, 0.65), 0.55))), "#34102E")                 # (a dark saddle over the mantle)
    p.lay(p.mul(p.step(p.noise(26, 3, 0.6), 0.60, 0.72), 0.45), "#E58A5C")
    p.lay(p.mul(p.step(p.noise(34, 3, 0.6), 0.60, 0.70), 0.60), "#35102C")
    p.lay(p.mul(p.step(p.attr("edge"), 0.15, 0.7), 0.35), "#D9604C")
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.7), 0.60), "#2C0C24")
    p.lay(p.mul(p.attr("deep"), 0.80), "#3A0E2E")                                       # (the web, and the ends of the arms)
    p.lay(p.mul(p.step(under, 0.25, 0.75), 0.95), "#E2B49E")
    p.lay(p.mul(p.step(under, 0.35, 0.9), p.mul(p.step(p.noise(7, 4), 0.42, 0.66), 0.6)), "#C46E70")
    mo.pores(p, 62.0, "#1E0818", "#FFE2D0", 0.85)
    # the rings: where the surface cuts the spheres round scattered points (two sizes, the small ones toward the ends of the arms)
    warp = p.node("TexNoise", Vector=p.tc, Scale=4.0, Detail=2.0)
    sway = p.node("VectorMath")
    sway.operation = "MULTIPLY_ADD"
    p.put(sway.inputs[0], warp.outputs["Color"])
    sway.inputs[1].default_value = (0.05, 0.05, 0.05)
    p.put(sway.inputs[2], p.tc)
    for scale, small in ((4.3, False), (7.6, True)):
        v = p.node("TexVoronoi", Vector=sway.outputs[0], Scale=scale, Randomness=0.72)
        # (which of the two is told by how far out the middle of a ring is, not the place itself: none is cut in half)
        at = p.node("SeparateXYZ")
        p.put(at.inputs[0], v.outputs["Position"])
        out = at.outputs[2] if bc.STYLE.get("still") else p.math("POWER", p.add(p.mul(at.outputs[0], at.outputs[0]), p.mul(at.outputs[1], at.outputs[1])), 0.5)
        to = 1.50 + (-0.55 if bc.STYLE.get("still") else R0) + (0.07 if small else -0.07)
        on = p.step(out, to - 0.004, to + 0.004)
        on = p.math("MAXIMUM", on, p.attr("web")) if small else p.mul(p.inv(on), p.inv(p.attr("web")))
        pick = p.node("SeparateColor")
        p.put(pick.inputs[0], v.outputs["Color"])
        r, d = p.add(0.20, p.mul(pick.outputs[0], 0.13)), v.outputs["Distance"]
        on = p.mul(p.mul(on, p.step(top, 0.62, 0.90)), p.step(p.attr("bare"), 0.6, 0.3))
        on = p.mul(on, p.step(pick.outputs[1], 0.24, 0.27))                                 # (some of them missing)
        rough = p.mul(p.math("SUBTRACT", p.noise(scale * 5, 3), 0.5), 0.10)                  # (and none of them drawn with compasses)
        off = p.math("ABSOLUTE", p.add(p.math("SUBTRACT", d, r), rough))
        p.lay(p.mul(p.mul(on, p.step(p.math("SUBTRACT", d, r), 0.135, 0.070)), 0.92), "#1A0B2A")
        p.lay(p.mul(p.mul(on, p.step(p.math("SUBTRACT", d, r), -0.075, -0.115)), 0.85), "#7A2A4A")
        p.glow(p.mul(on, p.step(off, 0.056, 0.024)), p.ramp(off, (0.0, "#7FEBFF"), (0.018, "#22B4FF"), (0.052, "#0A3FC8")), 0.62)
        p.glow(p.mul(on, p.mul(p.step(off, 0.12, 0.04), 0.07)), "#1F7BFF", dark=False)
    p.relief(p.add(p.mul(p.noise(30, 5, 0.65), 0.7), p.mul(p.noise(9, 3), 0.8)), 0.55, 0.014)
    p = mo.Paint(M["cup"])
    p.lay(p.mul(p.step(p.attr("warmth"), 0.35, 0.0), 0.9), "#7C2C40")                    # (0 in the hollow .. 1 on the lip)
    p.lay(p.mul(p.step(p.attr("warmth"), 0.75, 1.0), 0.7), "#FBE6D6")
    p = mo.Paint(M["flesh"])
    p.lay(p.mul(p.step(p.noise(14, 4), 0.45, 0.66), 0.6), "#7A2038")
    p.glow(p.mul(p.step(p.attr("warmth"), 0.3, 1.0), 0.9), p.ramp(p.attr("warmth"), (0.3, "#5A0E3A"), (0.7, "#E0407A"), (1.0, "#FFC0D0")), dark=False)
    p = mo.Paint(M["horn"])
    p.lay(p.mul(p.step(p.attr("warmth"), 0.35, 1.0), 0.8), "#5B4A40")
    p = mo.Paint(M["eye"])
    d = p.attr("warmth")                                      # (0 in the pupil .. 1 at the rim)
    p.ch["color"] = p.ramp(p.add(d, p.mul(p.math("SUBTRACT", p.noise(60, 3), 0.5), p.mul(p.step(d, 0.25, 0.4), 0.22))), (0.0, "#07060C"), (0.20, "#07060C"), (0.26, "#8A3410"), (0.48, "#E08E1E"), (0.72, "#FFCF5A"), (0.86, "#8A3A12"), (1.0, "#12080E"))
    p.glow(p.mul(p.step(d, 0.22, 0.36), p.step(d, 1.0, 0.82)), p.ramp(d, (0.2, "#C85A16"), (0.55, "#FFB92E"), (0.9, "#D8701E")), 0.32, dark=False)
    p = mo.Paint(M["gold"])
    p.lay(p.mul(p.step(p.noise(10, 5), 0.50, 0.72), 0.70), "#3E7A68", 0.75)               # gone green in the sea
    p.lay(p.mul(p.step(p.attr("edge"), 0.2, 0.8), 0.6), "#FFD77A")
    p = mo.Paint(M["iron"])
    p.lay(p.mul(p.step(p.noise(6, 6, 0.65), 0.42, 0.60), 0.90), "#7A4426", 0.90)
    p.lay(p.mul(p.step(p.noise(15, 5, 0.65), 0.52, 0.66), 0.80), "#A8642E", 0.92)
    p.lay(p.mul(p.step(p.noise(8, 4), 0.62, 0.74), 0.7), "#4F7D74", 0.9)
    p.relief(p.noise(22, 5, 0.7), 0.6, 0.012)
    p = mo.Paint(M["shell"])
    p.lay(p.mul(p.step(p.noise(12, 4), 0.48, 0.70), 0.6), "#8C7F6E")
    p.lay(p.mul(p.step(p.attr("warmth"), 0.4, 0.0), 0.9), "#2B1D22")
    p = mo.Paint(M["pearl"])
    p.lay(p.mul(p.step(p.up(), 0.5, -0.5), 0.5), "#D8BCCB")
    p = mo.Paint(M["weed"])
    p.lay(p.mul(p.step(p.noise(9, 4), 0.45, 0.65), 0.6), "#7C8A34")
    return M


# ---- the body ------------------------------------------------------------------------------------------------------------------------------------------
AXIS = [A(0, 0.05, 1.42), A(0, 0.20, 1.62), A(0, 0.42, 1.90), A(0, 0.66, 2.22), A(0, 0.86, 2.54), A(0, 0.99, 2.82), A(0, 1.03, 2.98)]
WIDE = [0.31, 0.315, 0.43, 0.505, 0.430, 0.235, 0.080]


def stub(k):
    """The first of an arm, as the body has it (the rest of it is a mesh of its own: past the seam the stub draws in, out of its way)."""
    def f(P):
        q = P - ROOT[k]
        s, x, z = q @ DIR[k], q @ ACROSS[k], q[:, 2]
        d = np.hypot(x, np.where(z < 0, z / BELLY, z)) - (thick(np.maximum(s, 0)) - 0.050 * sdf.step(s, 0.60, 0.70))
        return np.maximum(d, np.maximum(s - 0.75, -0.35 - s))
    return f


def body_field():
    f = blend(0.16, egg((0, 0, 0.99), (0.37, 0.37, 0.20)), egg((0, -0.05, 1.27), (0.355, 0.375, 0.330)))
    sack = tube([tuple(q) for q in ip.smooth([(*p, w) for p, w in zip(AXIS, WIDE)], 26)])
    sack = blend(0.12, sack, egg((0, 0.64, 2.20), (0.585, 0.47, 0.55), (-0.62, 0, 0)))

    def lobes(P):                                             # its folds run from the neck to the tip
        a = np.arctan2(P[:, 0], (P[:, 1] - 0.64) * 0.85 - (P[:, 2] - 2.2) * 0.53)
        t = sdf.step(P[:, 2], 1.75, 2.1) * sdf.step(-P[:, 2], -2.95, -2.6)
        return sack(P) + (0.020 * np.cos(6 * a) + 0.010 * np.cos(11 * a + 2.0 * P[:, 2])) * t
    f = blend(0.15, f, lobes)
    for q in (-1, 1):
        f = blend(0.10, f, ball(EYE(q) - LOOK(q) * 0.055, 0.172))
        f = blend(0.085, f, tube([(0.085 * q, -0.385, 1.500, 0.020), (0.215 * q, -0.440, 1.606, 0.044), (0.370 * q, -0.395, 1.688, 0.058), (0.480 * q, -0.255, 1.700, 0.054), (0.510 * q, -0.080, 1.640, 0.026)]))        # the brow
        f = blend(0.07, f, tube([(0.170 * q, -0.405, 1.375, 0.020), (0.320 * q, -0.425, 1.352, 0.040), (0.465 * q, -0.300, 1.392, 0.030)]))                # the bag under the eye
    f = blend(0.10, f, *[stub(k) for k in range(8)])
    f = blend(0.05, f, tube([(0.24, 0.06, 1.18, 0.10), (0.42, -0.02, 1.145, 0.088), (0.55, -0.075, 1.135, 0.102)]))                                  # the siphon
    f = carve(f, tube([(0.47, -0.04, 1.140, 0.030), (0.66, -0.12, 1.13, 0.058)]), 0.02)   # (walls thick enough for the coarse model's grid)
    f = carve(f, egg(MOUTH - (0, 0, 0.02), (0.225, 0.225, 0.13)), 0.06)
    for q in (-1, 1):                                         # (a flat floor for the eye to stand in, not a shell round it: that would be thinner than the grid)
        f = carve(f, lambda P, q=q, g=ball(EYE(q), RE + 0.016): np.maximum(g(P), 0.045 - (P - EYE(q)) @ LOOK(q)), 0.012)
    return f


def eye_axes(q):
    n = LOOK(q)
    a = unit(np.cross(Z, n) * q)                              # outward from the nose
    b = np.cross(n, a) * q
    return n, a, b if b[2] > 0 else -b


def rides(P):
    """The share of the bones up its middle in each place of the body, by where it is along that line."""
    line = np.array(ip.smooth([tuple(p) for p in (CORE, SPINE, A(0, 0.0, 1.30), *AXIS)], 60))
    up = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    way = np.gradient(line, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True)
    at = lambda q: up[np.argmin(np.linalg.norm(line - q, axis=1))]                                                       # noqa: E731
    k = np.argmin(np.linalg.norm(P[:, None] - line[None], axis=2), axis=1)
    x = up[k] + np.einsum("ij,ij->i", P - line[k], way[k])
    x = np.interp(x, [at(q) for q in (CORE, (SPINE + CHEST) / 2, A(0, 0.03, 1.46), A(0, 0.24, 1.70), A(0, 0.56, 2.08), A(0, 0.90, 2.62))], range(6))
    i = np.clip(np.floor(x).astype(int), 0, 4)
    u = x - i
    u = u * u * (3 - 2 * u)
    return {b: (i == n) * (1 - u) + (i == n - 1) * u for n, b in enumerate(("hips", "spine", "chest", "neck", "head", "sack"))}


def sit(o, p):
    """Something that sits on the hide at p, and goes where the hide goes."""
    n = len(o.data.vertices)
    sdf.skin(o, {b: np.full(n, float(w[0])) for b, w in rides(np.asarray(p)[None]).items() if w[0] > 0.002})
    return o, "skinned"


def body(M):
    base = body_field()
    # (smooth toward the seams of the arms, or the two hides would weave in and out of each other there)
    f = lambda P: base(P) + 0.006 * mo.fbm(P * 6.0, 3, 5) * (1 - sdf.step(np.hypot(P[:, 0], P[:, 1]), 0.62, 0.80) * (P[:, 2] < 1.25)) + 0.010 * np.abs(mo.fbm(P * A(2.2, 2.2, 5.5), 2, 9)) * sdf.step(-np.abs(P[:, 2] - 1.55), -0.35, 0.0)                    # noqa: E731
    o = mo.piece("body", boxed(f, (-1.16, -1.16, 0.70), (1.16, 1.50, 3.10)), M["skin"], 17000, 0.0225, wear=0.030)
    P = sdf.points(o)
    N = sdf.normals(f, P)
    r = np.hypot(P[:, 0], P[:, 1])
    mo.note(o, "under", sdf.step(-P[:, 2], -0.955, -0.860) * sdf.step(-N[:, 2], -0.35, 0.25))
    mo.note(o, "web", 0)
    hold = sdf.step(r, 0.55, 0.72) * (P[:, 2] < 1.25)            # (the seams of the arms: nothing of the body's own shading there)
    for name in ("edge", "pit"):
        v = np.empty(len(P), np.float32)
        o.data.attributes[name].data.foreach_get("value", v)
        mo.note(o, name, v * (1 - hold))
    mo.note(o, "back", np.clip(sdf.step(N @ unit(A(0, 0.62, 0.78)), 0.45, 0.95) * sdf.step(P[:, 2], 1.72, 2.05) + 0.8 * sdf.step(P[:, 2], 2.62, 2.95), 0, 1))
    mo.note(o, "deep", 0.35 * sdf.step(-P[:, 2], -1.18, -0.98) * (1 - sdf.step(r, 0.5, 0.8)))
    eyes = np.min([np.linalg.norm(P - EYE(q), axis=1) for q in (-1, 1)], axis=0)
    mo.note(o, "bare", np.clip(sdf.step(-eyes, -0.25, -0.19) + sdf.step(-np.linalg.norm(P - A(0.52, -0.06, 1.14), axis=1), -0.24, -0.17) + sdf.step(-np.abs(P[:, 2] - 1.02), -0.10, 0.0) * (1 - sdf.step(r, 0.45, 0.6)) + sdf.step(-P[:, 1] - 0.9 * np.abs(P[:, 0]) - 0.5 * np.abs(P[:, 2] - 1.36), 0.10, 0.18) * (P[:, 2] < 1.62) * (1 - sdf.step(r, 0.50, 0.64)), 0, 1))
    k = np.argmax(P @ np.stack(DIR).T, axis=1)
    on = (sdf.step(r, 0.76, 0.88) * (P[:, 2] < 1.25))[:, None]
    mo.faces(o, N * (1 - on) + np.concatenate([round_normals(P, j)[None] for j in range(8)])[k, np.arange(len(P))] * on)
    B = rides(P)
    W, arm = held(P)
    sdf.skin(o, {**{n: x * (1 - arm) for n, x in B.items()}, **{n: x * arm for n, x in W.items()}})
    o["least"], o["texel"] = 0.45, 1.0
    return [(o, "skinned")], f


def round_normals(P, k):
    """The way an arm's hide faces, as if it were one smooth tube: what both sides of a seam are shaded by."""
    q = P - ROOT[k]
    x, z = q @ ACROSS[k], q[:, 2]
    N = ACROSS[k] * x[:, None] + Z * np.where(z < 0, z / BELLY ** 2, z)[:, None]
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def arms(M):
    out = []
    fine = bc.DETAIL > 0.6
    n, sides = (52, 18) if fine else (32, 11)
    S = np.concatenate([np.linspace(0.60, 2.6, n - 10), np.linspace(2.6, LONG, 11)[1:]])
    G = np.linspace(2 * math.pi, 0, sides, endpoint=False)
    for k in range(8):
        d, x = DIR[k], ACROSS[k]
        place = lambda s, g, off=0.0, k=k, d=d, x=x: ROOT[k] + d * s + (x * math.sin(g) + Z * math.cos(g) * (1.0 if math.cos(g) > 0 else BELLY)) * (float(thick(s)) + off)                    # noqa: E731
        rows = [[place(s, g, 0.004 * math.sin(s * 17 + 2 * math.cos(g) + k) * (s < 2.4) - 0.012 * (1 - float(sdf.step(np.array([s]), 0.60, 0.68)[0]))) for g in G] for s in S] + [[place(LONG + 0.010, g, -0.008) for g in G]]
        o = ip.grid_mesh("arm", rows, M["skin"], closed=True)
        s = np.repeat([*S, LONG + 0.01], sides)
        g = np.tile(G, len(S) + 1)
        mo.note(o, "under", sdf.step(-np.cos(g), 0.05, 0.62))
        mo.note(o, "deep", 0.85 * sdf.step(s, 2.2, 3.0))
        for name in ("web", "bare", "pit", "back"):
            mo.note(o, name, 0)
        mo.note(o, "edge", 0.0)
        n = np.empty(len(s) * 3, np.float32)
        o.data.vertices.foreach_get("normal", n)
        on = sdf.step(s, 0.80, 1.05)[:, None]
        mo.faces(o, n.reshape(-1, 3) * on + round_normals(sdf.points(o), k) * (1 - on))
        grip(o, np.minimum(s, LONG), k)
        o["cloth"], o["texel"] = True, 0.95                        # (a grid: made with the sides it is to have)
        out.append((o, "skinned"))
        out += cups(M, k)
    return out


def cups(M, k):
    """Suckers, two rows of them, smaller and smaller."""
    d, x, fine = DIR[k], ACROSS[k], bc.DETAIL > 0.6
    n = 10 if fine else 7
    prof = [(0.78, 0.00), (1.00, 0.42), (0.92, 0.62), (0.66, 0.56), (0.30, 0.22)] if fine else [(0.80, 0.0), (1.00, 0.48), (0.68, 0.56), (0.25, 0.20)]
    V, F, warm, at, s, i = [], [], [], [], 0.30, 0
    while s < 2.92:
        r = 0.44 * float(thick(s))
        for q in ((-1, 1) if fine or s < 2.4 else (1 if i % 2 else -1,)):
            c0 = s + (0.5 * r * q)
            t = float(thick(c0))
            g = 0.62 * q                                      # off the middle line
            down = unit(x * math.sin(g) - Z * math.cos(g) * 1.0)
            c = ROOT[k] + d * c0 + (x * math.sin(g) - Z * math.cos(g) * BELLY) * t * 0.94
            u, v = d, unit(np.cross(down, d))
            b = len(V)
            for rr, h in prof:
                V += [c + (u * math.cos(a) + v * math.sin(a)) * rr * r + down * h * r * 0.95 for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
                warm += [{0.0: 0.5, 0.22: 0.0, 0.20: 0.0}.get(h, 1.0)] * n
                at += [c0] * n
            V.append(c + down * 0.10 * r)
            warm.append(0.0)
            at.append(c0)
            for j in range(len(prof) - 1):
                F += [(b + j * n + a, b + j * n + (a + 1) % n, b + (j + 1) * n + (a + 1) % n, b + (j + 1) * n + a) for a in range(n)]
            e = b + (len(prof) - 1) * n
            F += [(e + a, e + (a + 1) % n, b + len(prof) * n) for a in range(n)]
        s += 2.12 * r * (1.0 if fine else 1.22)
        i += 1
    o = solid("cups", V, F, M["cup"], 60)
    mo.note(o, "warmth", np.array(warm))
    W, arm = held(sdf.points(o))
    mine = along(np.array(at))
    root = 1 - sdf.step(np.array(at), 0.22, 0.45)             # (the first of them sit on the body's part of the arm)
    sdf.skin(o, {**{b: w * (1 - root) for b, w in zip(ARM[k], mine)}, "hips": root * (1 - arm)} | {b: w * (1 - root) + W[b] * arm * root for b, w in zip(ARM[k], mine)})
    o["cloth"], o["texel"] = True, 0.55
    return [(o, "skinned")]


def solid(name, V, F, mat, smooth=40):
    """A mesh from lists of points and faces, its faces turned outward."""
    import bmesh
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in V], [], F)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bc.link(bpy.data.objects.new(name, me))
    bc.set_mat(o, mat)
    bc.shade(o, True, smooth)
    return o


def web(M):
    """The skin between the arms, cut in deep between each two."""
    out, order = [], [0, 1, 2, 3, 7, 6, 5, 4]
    m, n = (12, 10) if bc.DETAIL > 0.6 else (8, 6)
    for j in range(8):
        a, b = order[j], order[(j + 1) % 8]
        rows, along_ = [], []
        for v in np.linspace(0, 1, n + 1):
            row = []
            for u in np.linspace(0, 1, m + 1):
                dip = 1 - 0.50 * math.sin(math.pi * u) ** 0.8
                s = 0.02 + (1.50 * dip - 0.02) * v
                ends = []
                for k, q in ((a, 1), (b, -1)):               # (a's far side is toward b)
                    t = float(thick(s))
                    toward = 1 if ACROSS[k] @ (DIR[b if k == a else a]) > 0 else -1
                    ends.append(ROOT[k] + DIR[k] * s + ACROSS[k] * toward * t * 0.90 + Z * (0.10 * t))
                p = ends[0] * (1 - u) + ends[1] * u
                mid = unit(ends[0] * (1 - u) + ends[1] * u * 1.0 - CORE)
                p = p + mid * 0.10 * math.sin(math.pi * u) * v - Z * 0.050 * math.sin(math.pi * u) * (0.3 + v)
                row.append(p)
                along_.append(v)
            rows.append(row)
        o = ip.grid_mesh("web", rows, M["skin"])
        mo.note(o, "deep", 0.55 + 0.30 * np.array(along_) ** 2)
        bc.solidify(o, 0.014)
        bc.apply_modifiers(o)
        bc.shade(o, True, 60)
        for name, v in (("web", 1.0), ("under", 0.0), ("bare", 0.0), ("edge", 0.0), ("pit", 0.0), ("back", 0.0)):
            mo.note(o, name, v)
        W, arm = held(sdf.points(o))
        sdf.skin(o, {**{q: x * arm for q, x in W.items()}, "hips": 1 - arm})
        o["cloth"], o["texel"] = True, 0.8
        out.append((o, "skinned"))
    return out


def face(M, f):
    """Eyes with a bar for a pupil, lids that shut, the beak in its lips; horns of skin over the brow and down the back."""
    out, rng = [], np.random.default_rng(5)
    for q in (-1, 1):
        n, a, b = eye_axes(q)
        o = bc.ellipsoid("eyeball", tuple(EYE(q)), (RE, RE, RE), M["eye"], *((32, 22) if bc.DETAIL > 0.6 else (24, 16)))
        P = np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) - EYE(q)
        x, y = P @ a / RE, P @ b / RE
        slit = np.sqrt((x * 0.42) ** 2 + (y * (1.75 + 0.5 * np.cos(3.2 * x))) ** 2)               # a bar with thicker ends
        mo.note(o, "warmth", np.where(P @ n > 0, np.maximum(np.clip(slit, 0, 0.62), np.clip((np.hypot(x, y) - 0.55) * 1.9, 0, 1)), 1.0))
        o["texel"], o["least"] = 2.4, 1.0
        out.append((o, "chest"))
        rows = [[EYE(q) + (RE + 0.007) * (a * math.cos(g) * q + (n * math.cos(e) + b * math.sin(e)) * math.sin(g)) for g in np.linspace(0.05, math.pi - 0.05, 13)] for e in np.radians(np.linspace(62, 178, 9))]
        o = ip.grid_mesh("lid", rows, M["skin"])
        bc.solidify(o, 0.005)
        bc.apply_modifiers(o)
        for name in ("under", "web", "edge", "pit", "back"):
            mo.note(o, name, 0)
        mo.note(o, "bare", 1)
        mo.note(o, "deep", 0.5)
        o["cloth"] = True
        out.append((o, "lid.L" if q > 0 else "lid.R"))
        for o in lids(M, q):
            out.append((o, "chest"))
        # horns over the eye, three, the middle one longest
        for c, w, L, r in ((A(0.235 * q, -0.440, 1.655), (0.10 * q, -0.30, 1.0), 0.13, 0.026), (A(0.395 * q, -0.360, 1.735), (0.55 * q, 0.10, 1.0), 0.27, 0.036), (A(0.500 * q, -0.210, 1.725), (0.95 * q, 0.55, 0.75), 0.17, 0.028)):
            out.append((horn(M, c, w, L, r, 0.5), "chest"))
    for i, t in enumerate(np.linspace(0.30, 0.97, 9)):          # down the back of the mantle, one row in the middle, one to either side
        for q in (0, 1, -1):
            c = np.array(ip.smooth([tuple(p) for p in AXIS], 40))[round(40 * min(1, t + (0.035 if q else 0)))]
            way = unit(A(0.95 * q, -0.35 if not q else 0.25, 1.0 if not q else 0.55))
            p, ok = sdf.cast(f, [c + way * 0.9], -way, reach=0.9)
            if ok[0]:
                nrm = sdf.normals(f, p)[0]
                big = math.sin(math.pi * (0.18 + 0.72 * t))
                out.append(sit(horn(M, p[0] - nrm * 0.015, unit(nrm + A(0, 0.35, 0.55)), (0.15 if q else 0.20) * big * rng.uniform(0.85, 1.15), 0.024 * (0.6 + 0.4 * big), 0.45), p[0]))
    lip = lambda P: np.hypot(np.hypot(P[:, 0], P[:, 1]) - 0.172 - 0.016 * np.cos(11 * np.arctan2(P[:, 0], P[:, 1])), P[:, 2] - MOUTH[2] + 0.005) - 0.058                 # noqa: E731
    o = mo.piece("lip", boxed(lip, (-0.27, -0.27, 0.70), (0.27, 0.27, 0.90)), M["flesh"], 1500, 0.014)
    r = np.hypot(*sdf.points(o)[:, :2].T)
    mo.note(o, "warmth", 0.8 * sdf.step(-r, -0.18, -0.115))
    out.append((o, "hips"))
    o = bc.ellipsoid("throat", tuple(MOUTH + A(0, 0, 0.085)), (0.16, 0.16, 0.05), M["maw"], 24, 14)
    out.append((o, "hips"))
    for i in range(14):                                        # hooks all round inside the lip
        a = 2 * math.pi * (i + 0.5) / 14
        if abs(math.cos(a)) > 0.93:
            continue                                          # (where the beak comes out)
        d = A(math.sin(a), math.cos(a), 0)
        u = np.linspace(0, 1, 5)
        o = fp.rope("hook", np.array([MOUTH + d * (0.150 - 0.055 * k - 0.030 * k * k) + A(0, 0, -0.025 - 0.060 * k + 0.018 * k * k) for k in u]), 0.017 * (1 - 0.9 * u ** 1.3), M["shell"], sides=6)
        mo.note(o, "warmth", 1.0)
        o["least"] = 0.8
        out.append((o, "hips"))
    for b_, q in (("beak1", -1), ("beak2", 1)):
        t = np.linspace(0, 1, 9)
        P = np.array([MOUTH + A(0, q * (0.150 - 0.165 * u ** 1.7), 0.055 - (0.330 if q > 0 else 0.285) * u) for u in t])
        out.append((mo.blade("beak", P, [0.150, 0.140, 0.104, 0.056, 0.005], [0.044, 0.050, 0.042, 0.026, 0.004], (0, q, 0.2), M["horn"], n=14), b_))
    return out


def lids(M, q):
    """The lids it keeps its eye between: thick folds that run back into the flesh, the upper one low toward the nose (it scowls)."""
    n, a, b = eye_axes(q)
    out = []
    for up in (1, -1):
        rows = []
        X = np.linspace(-0.995, 0.995, 25 if bc.DETAIL > 0.6 else 17)
        edge = (0.36 * np.sqrt(np.clip(1 - X ** 2, 0, 1)) + 0.20 * X - 0.04) if up > 0 else (-0.50 * np.sqrt(np.clip(1 - X ** 2, 0, 1)) + 0.05 * X)
        for R, t in ((1.010, 0.0), (1.10, -0.055), (1.175, -0.02), (1.215, 0.10), (1.225, 0.28), (1.20, 0.52), (1.14, 0.80), (1.02, 1.05)):
            row = []
            for x, e in zip(X, edge):
                lim = math.sqrt(max(0.0, 1 - x * x))
                y = e + (up * lim * 1.30 - e) * t if t > 0 else e + up * t
                z = math.sqrt(max(0.0, 1 - min(1.0, x * x + y * y)))
                row.append(EYE(q) + RE * R * (a * x * (1 + 0.10 * max(0, t)) + b * y + n * z))
            rows.append(row)
        o = ip.grid_mesh("eyelid", rows if (up > 0) == (q > 0) else rows[::-1], M["skin"])
        k = np.repeat(np.arange(8), len(X)) if (up > 0) == (q > 0) else np.repeat(np.arange(8)[::-1], len(X))
        for name in ("under", "web", "edge", "back"):
            mo.note(o, name, 0)
        mo.note(o, "bare", 1)
        mo.note(o, "pit", 0.0)
        mo.note(o, "deep", np.array([1.0, 0.9, 0.65, 0.35, 0.15, 0.0, 0.0, 0.0])[k])
        o["cloth"], o["texel"] = True, 1.6
        out.append(o)
    return out


def horn(M, c, way, L, r, bend_=0.3):
    way = unit(way)
    t = np.linspace(0, 1, 7)
    P = np.array([np.asarray(c) + way * L * u + A(0, 0.10, -0.55 * way[2] + 0.35) * bend_ * L * u * u for u in t])
    o = fp.rope("horn", P, r * (1 - 0.88 * t ** 1.2), M["skin"], sides=8)
    for name in ("under", "web", "edge", "pit", "back"):
        mo.note(o, name, 0)
    mo.note(o, "bare", 1)
    mo.note(o, "deep", np.clip(np.linalg.norm(sdf.points(o) - c, axis=1) / L, 0, 1) * 0.9)
    o["least"] = 0.5
    return o


# ---- the king's gold, the ship's iron ---------------------------------------------------------------------------------------------------------------------
def scallop(M, c, up, out_, size, broken=False):
    """A fan of a shell, ribbed, standing on c."""
    up = unit(up)
    out_ = unit(out_ - up * (np.asarray(out_) @ up))
    x = np.cross(up, out_)
    m, n = (24, 7) if bc.DETAIL > 0.6 else (14, 4)
    rows = []
    for v in np.linspace(0.10, 1, n + 1):
        row = []
        for u in np.linspace(-1, 1, m + 1):
            g = math.radians(68) * u
            r = size * v * (1 - 0.10 * u * u + 0.045 * math.cos(6 * math.pi * u) * v)
            if broken:
                r *= 1 - 0.55 * max(0.0, u + 0.15) - 0.06 * math.sin(17 * u)
            row.append(np.asarray(c) + x * math.sin(g) * r + up * math.cos(g) * r + out_ * size * (0.10 + 0.16 * math.sin(math.pi * min(1, v * 0.95)) + 0.030 * math.cos(6 * math.pi * u) * v))
        rows.append(row)
    o = ip.grid_mesh("scallop", rows, M["gold"])
    mo.note(o, "edge", np.repeat(np.linspace(0, 1, n + 1) ** 4, m + 1))
    bc.solidify(o, 0.010)
    bc.apply_modifiers(o)
    bc.shade(o, True, 40)
    o["cloth"] = True
    return o


def crown(M, f):
    """The crown of the drowned king, forced down over the neck of the mantle: a band, seven shells (one broken), pearls."""
    out = []
    c, up = A(0, 0.155, 1.640), unit(A(0, 0.50, 0.86))
    x, y = A(1, 0, 0), unit(np.cross(up, A(1, 0, 0)))         # (y: toward the back)
    y = y if y[1] > 0 else -y
    def ring(a, h=0.0, off=0.012):
        w = x * math.sin(a) - y * math.cos(a)                  # 0 = in front
        p, ok = sdf.cast(f, [c + up * h + w * 0.75], -w, reach=0.74)
        return p[0] + w * off, w
    for h, r in ((-0.040, 0.014), (0.0, 0.026), (0.045, 0.014)):
        P = np.array([ring(a, h, 0.010 if abs(h) > 0.01 else 0.004)[0] for a in np.linspace(0, 2 * math.pi, 56, endpoint=False)])
        out.append((fp.rope("band", P, r, M["gold"], closed=True, sides=8), "neck"))
    for i in range(7):
        a = 2 * math.pi * i / 7
        p, w = ring(a, 0.040, 0.012)
        out.append((scallop(M, p, up + w * 0.38, w, 0.235 if i == 0 else 0.185, broken=i == 5), "neck"))
        out.append((bc.ellipsoid("pearl", tuple(p + w * 0.036 - up * 0.030), (0.034,) * 3 if i == 0 else (0.026,) * 3, M["pearl"], 16, 12), "neck"))
        a += math.pi / 7
        p, w = ring(a, 0.048, 0.010)
        t = np.linspace(0, 1, 6)
        out.append((fp.rope("point", [p + (up + w * 0.35) * 0.135 * u for u in t], 0.017 * (1 - t) ** 0.7 + 0.002, M["gold"], sides=7), "neck"))
        out.append((bc.ellipsoid("bead", tuple(p + (up + w * 0.35) * 0.140), (0.015,) * 3, M["pearl"], 10, 8), "neck"))
    for q in (-1, 1):                                         # strings of pearls hanging from it
        p, w = ring(0.95 * q, -0.045, 0.030)
        P = [p, p + w * 0.05 + A(0, 0, -0.13), p + w * 0.05 + A(0, 0, -0.27), p + w * 0.05 + A(0, 0, -0.40)]
        nm = f"scarfPearl{'L' if q > 0 else 'R'}"
        bc.spring(nm, [tuple(v) for v in P], "neck")
        for v, r in zip(ip.smooth([tuple(v) for v in P], 11), [0.013] * 10 + [0.017, 0.026]):
            out.append((bc.ellipsoid("string", tuple(v), (r,) * 3, M["pearl"], 9, 7), "spring:" + nm))
    return out


def round_arm(k, s, off, n=22):
    """A ring of points about arm k."""
    t = float(thick(s)) + off
    return [ROOT[k] + DIR[k] * s + (ACROSS[k] * math.sin(g) + Z * math.cos(g) * (1 if math.cos(g) > 0 else BELLY)) * t for g in np.linspace(0, 2 * math.pi, n, endpoint=False)]


def bands(M):
    out = []
    for k, places in ((0, (0.98, 1.60)), (4, (0.98,)), (2, (1.10,)), (6, (1.10,)), (5, (1.45,))):
        for s in places:
            for ds, r in ((-0.045, 0.010), (-0.022, 0.014), (0.022, 0.014), (0.045, 0.010)):
                o = fp.rope("cuff", round_arm(k, s + ds, 0.004), r, M["gold"], closed=True, sides=6)
                out.append((grip(o, s, k), "skinned"))
            o = scallop(M, ROOT[k] + DIR[k] * (s - 0.05) + Z * (float(thick(s)) + 0.0), DIR[k], Z, 0.105)
            out.append((grip(o, s, k), "skinned"))
            o = bc.ellipsoid("pearl", tuple(ROOT[k] + DIR[k] * (s - 0.045) + Z * (float(thick(s)) + 0.026)), (0.021,) * 3, M["pearl"], 12, 9)
            out.append((grip(o, s, k), "skinned"))
    return out


REACH = 1.02                                                  # the anchor, from the end of the arm to its crown


def anchor(M):
    """The ship's anchor, on what is left of its chain."""
    out, k, rng = [], RIGHT, np.random.default_rng(3)
    d, x = DIR[k], ACROSS[k]
    e = ROOT[k] + DIR[k] * LONG
    p = lambda a, b, c=0.0: e + d * a + x * b + Z * c                                                                    # noqa: E731
    tail = ARM[k][-1]
    # shank, arms, flukes
    arc = [p(REACH - 0.30 * (abs(u) ** 1.8), 0.50 * u) for u in np.linspace(-1, 1, 13)]
    g = blend(0.03, tube([(*p(0.06, 0), 0.036), (*p(0.45, 0), 0.040), (*p(REACH, 0), 0.054)]), tube([(*q, 0.050 - 0.018 * abs(u)) for q, u in zip(arc, np.linspace(-1, 1, 13))]), ball(p(REACH + 0.03, 0), 0.062), ball(p(0.06, 0), 0.052))
    lo, hi = np.min([p(-0.1, -0.62, -0.12), p(-0.1, 0.62, -0.12), p(1.16, -0.62, -0.12), p(1.16, 0.62, -0.12)], axis=0), np.max([p(-0.1, -0.62, 0.12), p(-0.1, 0.62, 0.12), p(1.16, -0.62, 0.12), p(1.16, 0.62, 0.12)], axis=0)
    h = lambda P: g(P) + 0.006 * mo.fbm(P * 14, 3, 2)                                                            # noqa: E731
    out.append((mo.piece("anchor", boxed(h, lo, hi), M["iron"], 1900, 0.018, wear=0.02), tail))
    for q in (-1, 1):
        tip = p(REACH - 0.30, 0.50 * q)
        way = unit(-d * 0.92 + x * 0.42 * q)
        out.append((mo.blade("fluke", [tip - way * 0.17, tip - way * 0.05, tip + way * 0.08, tip + way * 0.20], [0.03, 0.115, 0.100, 0.004], [0.012, 0.028, 0.022, 0.003], unit(x * q + d * 0.4), M["iron"], n=8), tail))
    out.append((fp.rope("stock", [p(0.17, 0, u) for u in (-0.36, -0.2, 0, 0.2, 0.36)], [0.026, 0.036, 0.044, 0.036, 0.026], M["wood"], sides=9), tail))
    for u in (-0.27, -0.09, 0.09, 0.27):
        out.append((fp.rope("hoop", [p(0.17, 0, u) + (d * math.cos(a) + x * math.sin(a)) * 0.041 for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)], 0.008, M["iron"], closed=True, sides=5), tail))
    out.append((fp.rope("shackle", [p(0.01, 0) + d * 0.075 * math.cos(a) + Z * 0.075 * math.sin(a) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)], 0.017, M["iron"], closed=True, sides=7), tail))
    # the chain, wound about the arm from the shackle back, its broken end hanging
    n = 19
    for i in range(n):
        s = LONG - 0.03 - 1.10 * i / n
        a = 2 * math.pi * 0.235 * i + 0.6
        t = float(thick(s)) + 0.022
        o_ = ACROSS[k] * math.sin(a) + Z * math.cos(a) * (1 if math.cos(a) > 0 else BELLY)
        c = ROOT[k] + d * s + o_ * t
        w = unit(np.cross(d, o_) - d * 0.32)                   # along the winding
        v = unit(o_) if i % 2 else np.cross(w, unit(o_))
        size_ = 0.066
        o = fp.rope("link", [c + w * size_ * math.cos(g) * 1.05 + v * size_ * 0.60 * math.sin(g) for g in np.linspace(0, 2 * math.pi, 12, endpoint=False)], 0.0165, M["iron"], closed=True, sides=6)
        out.append((grip(o, s, k), "skinned"))
    # what has grown on it
    for i in range(9):
        q = arc[rng.integers(1, 12)] if i < 5 else p(rng.uniform(0.3, 0.95), 0)
        w = unit(rng.normal(0, 1, 3) * (0.6, 0.6, 1))
        out.append((barnacle(M, q + w * 0.045, w, rng.uniform(0.020, 0.034)), tail))
    for i, (a, b) in enumerate(((0.55, 0.0), (REACH - 0.10, 0.28), (REACH - 0.08, -0.20))):
        nm = f"scarfWeed{i}"
        q = p(a, b, -0.03)
        P = [q, q + A(0.02, 0, -0.13), q + A(-0.02, 0.01, -0.28), q + A(0.01, -0.01, -0.42)]
        bc.spring(nm, [tuple(v) for v in P], tail)
        out.append((mo.blade("weed", P, [0.012, 0.030, 0.024, 0.003], [0.004, 0.004, 0.003, 0.002], (0.4, 1, 0), M["weed"], n=9), "spring:" + nm))
    return out


def barnacle(M, c, way, r):
    way = unit(way)
    u = unit(np.cross(way, A(0.3, 0.2, 1) if abs(way[2]) < 0.8 else A(1, 0.2, 0)))
    v = np.cross(way, u)
    n = 8 if bc.DETAIL > 0.6 else 6
    V, F, W = [], [], []
    for (k, h, w) in ((1.0, -0.2, 0.6), (0.62, 0.95, 1.0), (0.42, 0.92, 0.5), (0.30, 0.45, 0.0)):
        V += [np.asarray(c) + (u * math.cos(a) + v * math.sin(a)) * r * k * (1 + 0.10 * (i % 2)) + way * h * r for i, a in enumerate(np.linspace(0, 2 * math.pi, n, endpoint=False))]
        W += [w] * n
    for j in range(3):
        F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    F.append(tuple(3 * n + i for i in range(n)))
    o = solid("barnacle", V, F, M["shell"], 50)
    mo.note(o, "warmth", np.array(W))
    o["cloth"], o["texel"] = True, 0.8
    return o


def crust(M, f):
    """Barnacles on the old hide."""
    out, rng = [], np.random.default_rng(17)
    for c, way, n, spread, b in ((A(-0.10, 0.62, 2.2), A(-0.9, -0.15, 0.50), 9, 0.16, "head"), (A(0.05, 0.60, 2.15), A(0.80, 0.70, 0.35), 6, 0.13, "head"), (A(0, 0.86, 2.55), A(-0.3, 0.9, 0.4), 5, 0.10, "sack")):
        for i in range(n):
            w = unit(unit(way) + rng.normal(0, spread, 3) * (1 + i * 0.12))
            p, ok = sdf.cast(f, [c + w * 0.9], -w, reach=0.9)
            if ok[0]:
                nrm = sdf.normals(f, p)[0]
                out.append(sit(barnacle(M, p[0], nrm, rng.uniform(0.022, 0.050)), p[0]))
    return out


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------------
# An arm's pose: four places its curve runs through after its root, each (metres out from the middle, degrees round from where the arm sits - more = further
# back -, height), and `c`: how far its end curls up (deg, over the last four bones). The body: hip (shift), pel (turn of the middle), hd (of the head on it),
# nk, mt (the mantle's bends: back, sideways), sw (how full the mantle is), beak (deg open), lid (0 open .. 1 shut), amp, ph (a wave down the arms, m).
def plant(n, R=None, back=0.0, arch=1.26, swirl=26.0, lay=0.62, tip=0.05):
    """Standing on it: up out of the body, down to the ground at R, its end lying along it, swept round."""
    R = [1.42, 1.62, 1.60, 1.44][n] if R is None else R
    return (0.34 + 0.24 * R, 0.35 * back, arch, R - 0.08, back, 0.24, R + lay * 0.78, back + 0.5 * swirl, 0.070, R + lay * 1.45, back + swirl, tip)


MACE = (0.80, 12, 1.24, 1.42, 24, 1.36, 1.66, 34, 2.02, 1.42, 38, 2.66)                          # the anchor held up like a mace
GUARD = (0.78, 10, 1.22, 1.34, 20, 0.58, 1.80, 20, 0.40, 2.02, 14, 0.80)                                      # the left one half raised before it
STAND = dict(hip=(0, 0, 0), pel=(0, 0, 0), hd=(0, 0, 0), nk=(0, 0), mt=(0, 0), sw=1.0, beak=4.0, lid=0.0, amp=0.0, ph=0.0,
             q0=GUARD, q1=plant(1), q2=plant(2), q3=plant(3), q4=MACE, q5=plant(1, swirl=20), q6=plant(2, swirl=-18), q7=plant(3, swirl=-24),
             c0=70.0, c1=60.0, c2=40.0, c3=55.0, c4=0.0, c5=45.0, c6=60.0, c7=40.0)


def lay_arm(p, k, q, curl, wave):
    """The bones of arm k along the curve through its four places."""
    n, side = SIDE[k]
    root = p.at(ARM[k][0])
    pts = [root]
    for i in range(4):
        r, back, z = q[3 * i:3 * i + 3]
        pts.append(heading(side * (TH[n] + back)) * r + Z * z)
    out = unit(p.of("hips") @ DIR[k])
    C = np.array(ip.smooth([tuple(v) for v in [root, root + out * 0.16, *pts[1:]]], 90))
    C = np.concatenate([C, C[-1] + np.outer(np.linspace(0.05, 2.5, 50), unit(C[-1] - C[-4]))])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    amp, ph = wave
    if amp:                                                   # a wave running down it, more toward its end
        T = np.gradient(C, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        w = 2 * math.pi * (ph + 0.13 * k - L / 1.9)
        C = C + np.cross(T, Z) * (amp * np.clip(L / LONG, 0, 1) ** 1.5 * np.sin(w))[:, None]
    ways, at, j = [], root, 0
    for i in range(NB):                                       # step along it, a bone at a time
        d = np.linalg.norm(C - at, axis=1)
        while j < len(C) - 1 and d[j] < SEG[i]:
            j += 1
        a, b = C[j - 1], C[j]
        lo, hi = 0.0, 1.0
        for _ in range(12):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if np.linalg.norm(a + (b - a) * m - at) < SEG[i] else (lo, m)
        w = unit(a + (b - a) * hi - at)
        ways.append(w)
        at = at + w * SEG[i]
    D, way0 = p.of("hips"), DIR[k]
    bend = 0.0
    for i, w in enumerate(ways):
        now = unit(D @ way0)
        D = np.array(Vector(now).rotation_difference(Vector(w)).to_matrix()) @ D
        if i >= NB - 4:
            bend += curl / 4
            D2 = np.array(Matrix.Rotation(math.radians(-bend), 3, Vector(D @ ACROSS[k]))) @ D
        else:
            D2 = D
        p.D[ARM[k][i]] = D2


def solve(p, v):
    p.move("hips", v["hip"])
    p.turn("hips", *v["pel"])
    p.turn("spine", *(0.4 * np.array(v["hd"])))
    p.turn("chest", *(0.6 * np.array(v["hd"])))
    p.turn("neck", 0.5 * v["nk"][0], 0, v["nk"][1])
    p.turn("head", 0.5 * v["nk"][0] + 0.4 * v["mt"][0], 0, 0.5 * v["mt"][1])
    p.turn("sack", 0.6 * v["mt"][0], 0, 0.6 * v["mt"][1])
    p.size["head"] = (v["sw"], 1.0, v["sw"])
    p.turn("beak1", -0.7 * v["beak"])
    p.turn("beak2", 0.7 * v["beak"])
    for s, q in (("L", 1), ("R", -1)):
        n, a, b = eye_axes(q)
        up = p.of("chest")
        p.D[f"lid.{s}"] = up @ np.array(Matrix.Rotation(math.radians(-104 * np.clip(v["lid"], 0, 1)), 3, Vector(np.cross(n, b)))).T.T
    for k in range(8):
        lay_arm(p, k, v[f"q{k}"], v[f"c{k}"], (v["amp"], v["ph"]))


def every(fn, ks=range(8), **more):
    """The same thing asked of several arms: {qk: fn(place on its side, k)}."""
    return {**{f"q{k}": fn(SIDE[k][0], k) for k in ks}, **more}


def shift(q, dr=0.0, db=0.0, dz=0.0, frm=0):
    q = list(q)
    for i in range(frm, 4):
        q[3 * i] += dr
        q[3 * i + 1] += db
        q[3 * i + 2] += dz
    return tuple(q)


def idle_keys(arm):
    """It breathes; its arms are never quite still; the anchor sways."""
    def at(t, **k):
        s, c = math.sin(2 * math.pi * t), math.cos(2 * math.pi * t)
        return dict(hip=(0.012 * s, 0, 0.020 * s), nk=(2.5 * s, 2.0 * c), mt=(4 * s, 3 * c), sw=1 + 0.045 * s, beak=5 + 4 * s, amp=0.055, ph=t, q0=shift(GUARD, 0.05 * s, 5 * c, 0.08 * s, 2), q4=shift(MACE, 0.05 * c, 4 * s, 0.05 * s, 2), c0=70 + 16 * c, **k)
    be.film(arm, STAND, [(1 + round(96 * i / 8), at(i / 8, **({"lid": 1.0} if i == 5 else {}), hd=(0, 0, [0, 5, 7, 4, 0, -4, -7, -4, 0][i]))) for i in range(9)] + [(1 + 54, at(0.5625)), (1 + 66, at(0.6875))][:0], solve, loop=True)


def crawl(arm, frames, stride, lift, lean, bob, n=12, stand=0.62, sway=3.0):
    """On seven arms: each reaches ahead, takes hold, and the body is drawn past it. The anchor is carried."""
    keys, phase = [], {0: 0.0, 1: 0.55, 2: 0.15, 3: 0.70, 5: 0.05, 6: 0.65, 7: 0.20}
    for i in range(n + 1):
        t = i / n
        k = dict(hip=(0.03 * math.sin(2 * math.pi * t), -0.10 * lean / 10, 0.02 + bob * math.cos(4 * math.pi * t)), pel=(lean, 0, sway * math.sin(2 * math.pi * t)), nk=(-lean * 0.8 + 4 * math.sin(4 * math.pi * t), -sway * math.sin(2 * math.pi * t)),
                 mt=(-lean * 0.8 + 6 * math.sin(4 * math.pi * t - 0.8), 0), sw=1 + 0.05 * math.sin(4 * math.pi * t), q4=shift(MACE, 0.04 * math.sin(2 * math.pi * t), 5 * math.sin(2 * math.pi * t), 0.05 * math.cos(4 * math.pi * t), 1), amp=0.05, ph=t)
        for a, off in phase.items():
            fwd, up = be.step(t + off, stand)
            m, q = SIDE[a]
            base = heading(TH[m]) * [1.42, 1.62, 1.60, 1.44][m]
            foot = base + A(0, -stride * fwd - 0.10, 0)
            r, az = math.hypot(foot[0], foot[1]), math.degrees(math.atan2(foot[0], -foot[1])) - TH[m]
            sw = {0: 20, 1: 26, 2: 24, 3: 20}[m] * (1 - 0.5 * up)
            pl = np.array(plant(m, r, az, 1.24 + 0.10 * up, sw, 0.62))
            pl[5] += lift * up
            pl[8] += lift * 1.25 * up
            pl[11] += lift * 1.5 * up
            k[f"q{a}"] = tuple(pl)
            k[f"c{a}"] = 50 + 45 * up
        keys.append((1 + round(i * (frames - 1) / n), k))
    be.film(arm, STAND, keys, solve, 2, loop=True)


def walk_keys(arm):
    crawl(arm, 41, 0.36, 0.30, 3, 0.018)


def run_keys(arm):
    crawl(arm, 21, 0.62, 0.42, 11, 0.035, n=10, stand=0.50, sway=5.0)


GATHER = dict(hip=(0, 0, -0.34), pel=(4, 0, 0), nk=(-10, 0), mt=(-12, 0), sw=1.12, **every(lambda n, k: plant(n, 1.15, 0, 1.02, 40)), c4=30.0)
TRAIL = lambda spread=0.55, low=-0.95, sw=0.86: dict(hip=(0, 0, 0.10), pel=(0, 0, 0), nk=(6, 0), mt=(8, 0), sw=sw, amp=0.10, **every(lambda n, k: (0.42 + 0.10 * spread, 0, 0.62, 0.40 + 0.35 * spread, 8, -0.05, 0.36 + 0.45 * spread, 18, -0.62, 0.30 + 0.5 * spread, 28, low)), **{f"c{k}": 20.0 for k in range(8)})          # noqa: E731
OPEN = dict(hip=(0, 0, 0.12), pel=(0, 0, 0), nk=(-6, 0), mt=(-10, 0), sw=1.10, beak=30.0, amp=0.05, **every(lambda n, k: (0.95, 0, 1.12, 1.62, 0, 0.98, 2.15, 6, 0.62, 2.48, 10, 0.30)), **{f"c{k}": 70.0 for k in range(8)})


def jump_keys(arm):
    """It draws in, lets the water out below, trails its arms, opens them like a sail, and is down (the game drives this clip by height: take-off 13, top 19, falling 26, touch-down 28)."""
    be.film(arm, STAND, [(1, {}), (8, GATHER), (13, {**TRAIL(0.5, -0.9), "ph": 0.0}), (19, {**TRAIL(1.0, -0.5, 1.05), "ph": 0.4}), (26, {**OPEN, "ph": 0.8}), (30, {**GATHER, "hip": (0, 0, -0.26), "ph": 1.0}), (40, dict(ph=1.0))], solve)


def hit_keys(arm):
    be.film(arm, STAND, [(1, {}), (4, dict(hip=(0.04, 0.16, -0.10), pel=(-9, 4, 5), hd=(-10, 0, -14), nk=(-14, -8), mt=(-22, -10), sw=0.86, beak=34.0, lid=0.9, q0=(0.70, 10, 1.40, 1.05, 24, 1.62, 1.20, 40, 1.95, 1.05, 60, 2.10), c0=120.0, q4=shift(MACE, -0.10, 22, 0.05, 1), amp=0.08, ph=0.3)),
                         (9, dict(hip=(0.03, 0.12, -0.12), pel=(-5, 2, 3), hd=(-5, 0, -8), nk=(-6, -4), mt=(6, -4), sw=1.04, beak=18.0, lid=0.4, amp=0.06, ph=0.5)), (20, dict(ph=0.5))], solve)


@bc.hit(14)
def wave_keys(arm):
    """It draws itself up, arms thrown wide, web and beak open to whoever is there, and roars."""
    lift = lambda n, k: {0: (0.86, 22, 1.42, 1.42, 34, 1.86, 1.72, 42, 2.45, 2.02, 52, 2.80), 1: (0.92, 0, 1.36, 1.56, 0, 1.52, 2.05, 4, 1.90, 2.36, 10, 2.16)}.get(n, plant(n, 1.30, 0, 1.40, 20))     # noqa: E731
    up = dict(hip=(0, 0.06, 0.24), pel=(-24, 0, 0), hd=(-4, 0, 0), nk=(14, 0), mt=(10, 0), sw=1.14, beak=40.0, **every(lift), c0=60.0, c1=70.0, c5=70.0, c4=10.0)
    be.film(arm, STAND, [(1, {}), (8, {**GATHER, "hip": (0, 0.02, -0.22), "beak": 4.0, "lid": 0.4}), (14, {**up, "amp": 0.05, "ph": 0.0}), (20, {**up, "amp": 0.13, "ph": 0.5, "sw": 1.06, "hd": (-4, 0, 6)}), (26, {**up, "amp": 0.13, "ph": 1.0, "sw": 1.12, "hd": (-4, 0, -6)}),
                         (32, {**up, "amp": 0.13, "ph": 1.5, "sw": 1.04, "hd": (-4, 0, 5)}), (38, {**up, "amp": 0.08, "ph": 2.0, "beak": 22.0}), (50, dict(ph=2.0))], solve)


@bc.hit(16)
def slam_keys(arm):
    """The anchor back over the mantle, and down in front at the full length of the arm."""
    back = (0.72, 10, 1.62, 0.92, 26, 2.15, 0.70, 60, 2.72, 0.70, 140, 3.00)
    over = (0.66, -10, 1.70, 1.10, -18, 2.42, 1.72, -20, 2.62, 2.35, -21, 2.40)
    down = (0.82, -14, 1.24, 1.62, -19, 0.62, 2.30, -20.5, 0.16, 2.95, -21, 0.10)
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.16, 0.10), pel=(-14, 0, -10), hd=(4, 0, 6), nk=(4, 0), mt=(-6, 0), sw=1.10, q4=back, q0=shift(GUARD, -0.10, 20, 0.10, 1), beak=10.0)), (12, dict(hip=(0, 0.16, 0.14), pel=(-15, 0, -11), hd=(5, 0, 6), sw=1.12, q4=shift(back, 0, 6, 0.04, 2), q0=shift(GUARD, -0.10, 22, 0.14, 1), beak=16.0)),
                         (14, dict(hip=(0, 0.02, 0.10), pel=(-2, 0, 2), hd=(2, 0, 0), q4=over, q0=shift(GUARD, -0.10, 18, 0.05, 1), beak=26.0)), (16, dict(hip=(0, -0.16, -0.16), pel=(12, 0, 10), hd=(-4, 0, -4), nk=(-10, 0), mt=(-16, 0), sw=0.94, q4=down, q0=shift(GUARD, 0.0, 14, -0.1, 1), beak=34.0)),
                         (22, dict(hip=(0, -0.15, -0.15), pel=(11, 0, 9), hd=(-4, 0, -3), nk=(-4, 0), mt=(4, 0), sw=1.0, q4=shift(down, -0.02, 0, 0.0, 1), q0=shift(GUARD, 0.0, 12, -0.1, 1), beak=16.0)), (30, dict(hip=(0, -0.02, 0.0), pel=(2, 0, -2), q4=(0.78, 4, 1.40, 1.40, 14, 1.30, 1.90, 20, 1.40, 2.10, 24, 1.90))), (38, {})], solve)


@bc.hit(14)
def combo2_keys(arm):
    """The left arm, whole length, like a whip."""
    back = (0.66, 6, 1.66, 0.80, 30, 2.24, 0.62, 80, 2.76, 0.80, 150, 2.96)
    down = (0.82, -14, 1.22, 1.70, -19, 0.52, 2.45, -20.5, 0.10, 3.10, -21, 0.05)
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0, 0.14, 0.08), pel=(-12, 0, 11), hd=(4, 0, -7), sw=1.10, q0=back, c0=90.0, q4=shift(MACE, 0, 14, 0, 1), beak=10.0)), (11, dict(hip=(0, 0.14, 0.12), pel=(-13, 0, 12), hd=(4, 0, -7), sw=1.12, q0=shift(back, 0, 8, 0.04, 2), c0=110.0, q4=shift(MACE, 0, 15, 0, 1), beak=16.0)),
                         (12, dict(hip=(0, 0.02, 0.08), pel=(-1, 0, -1), q0=(0.66, -10, 1.70, 1.15, -18, 2.42, 1.85, -20, 2.50, 2.50, -21, 2.10), c0=-20.0, q4=shift(MACE, 0, 12, 0, 1), beak=24.0)), (14, dict(hip=(0, -0.14, -0.14), pel=(11, 0, -10), hd=(-4, 0, 4), nk=(-10, 0), mt=(-14, 0), sw=0.94, q0=down, c0=-10.0, q4=shift(MACE, 0, 10, -0.05, 1), beak=32.0)),
                         (19, dict(hip=(0, -0.13, -0.13), pel=(10, 0, -9), hd=(-4, 0, 3), nk=(-3, 0), q0=down, c0=20.0, q4=shift(MACE, 0, 8, 0, 1), beak=14.0)), (32, {})], solve)


@bc.hit(12)
def spin_keys(arm):
    """Up on its arms, drawn together under it, the anchor straight out and low: the game turns it (held from 12 to 28)."""
    under = lambda n, k: (0.52, 10, 0.86, 0.62, 24, 0.42, 0.62, 52, 0.12, 0.86, 80, 0.055)                                          # noqa: E731
    whirl = dict(hip=(0, 0, 0.10), pel=(5, 0, 0), nk=(-6, 0), mt=(-10, 14), sw=1.06, beak=20.0, **every(under, (1, 2, 3, 5, 6, 7)), q0=(0.70, 20, 1.30, 0.95, 60, 1.40, 0.90, 110, 1.52, 0.70, 170, 1.60), c0=90.0, q4=(0.90, -14, 0.92, 1.70, -20, 0.42, 2.45, -22, 0.34, 3.10, -22.5, 0.32), c4=0.0)
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0, 0.02, -0.18), pel=(0, 0, 14), sw=1.12, q4=(0.80, 40, 1.10, 1.50, 60, 0.70, 2.10, 72, 0.50, 2.70, 80, 0.40), q0=(0.70, -10, 1.20, 1.10, -30, 1.10, 1.20, -60, 1.10, 1.00, -90, 1.10), beak=10.0)), (12, whirl), (20, {**whirl, "mt": (-6, 18), "amp": 0.03, "ph": 0.5}), (28, {**whirl, "ph": 1.0}), (40, dict(ph=1.0))], solve)


@bc.hit(15)
def cast_keys(arm):
    """It rears, and drives its four front arms into the floor (the game holds it there: they come up elsewhere)."""
    high = {0: (0.70, 0, 1.62, 1.05, -4, 2.10, 1.38, -4, 1.90, 1.50, -4, 1.50), 1: (0.82, -6, 1.52, 1.30, -10, 1.86, 1.66, -10, 1.66, 1.78, -10, 1.20)}
    deep = {0: (0.80, 2, 1.12, 1.22, 2, 0.62, 1.42, 2, -0.16, 1.44, 2, -1.10), 1: (0.86, -4, 1.12, 1.36, -4, 0.60, 1.56, -4, -0.16, 1.58, -4, -1.10)}
    f = lambda T: every(lambda n, k: T[n] if n < 2 else plant(n, 1.40, 0, 1.22, 30))                                                                  # noqa: E731
    sunk = dict(hip=(0, -0.10, -0.12), pel=(10, 0, 0), nk=(-10, 0), mt=(-8, 0), beak=14.0, **f(deep), c0=0.0, c1=0.0, c4=0.0, c5=0.0)
    be.film(arm, STAND, [(1, {}), (9, dict(hip=(0, 0.14, 0.14), pel=(-16, 0, 0), nk=(6, 0), sw=1.14, beak=24.0, **f(high), c0=30.0, c1=30.0, c4=0.0, c5=30.0)), (15, {**sunk, "sw": 0.92}), (22, {**sunk, "sw": 1.10, "hip": (0.02, -0.10, -0.10)}), (29, {**sunk, "sw": 0.94, "hip": (-0.02, -0.10, -0.13)}), (36, {**sunk, "sw": 1.08}), (43, {**sunk, "sw": 0.96}), (56, {})], solve)


STAR = lambda R=1.0, z=1.30, back=0.0: every(lambda n, k: {                                                                                                                       # noqa: E731
    0: (0.80, 6 + back, 1.72, 1.30 * R, 14 + back, 2.30, 1.62 * R, 18 + back, 2.72, 1.72 * R, 22 + back, 3.02),
    1: (0.95, -4 + back, 1.38, 1.62 * R, -8 + back, 1.62, 2.12 * R, -8 + back, 1.80, 2.42 * R, -6 + back, 1.92),
    2: (1.00, -26, 0.92, 1.66 * R, -40, 0.62, 2.10 * R, -46, 0.42, 2.40 * R, -50, 0.36),
    3: plant(3, 0.90, -10, 0.86, 26, 0.9)}[n])


@bc.hit(24)
def maw_keys(arm):
    """It leans right back and opens like a flower, beak in the middle, drinking the sea in - and claps shut."""
    wide = dict(hip=(0, 0.42, 0.10), pel=(-68, 0, 0), hd=(-6, 0, 0), nk=(20, 0), mt=(16, 0), beak=46.0, **STAR(), c0=60.0, c1=60.0, c2=50.0, c4=0.0, c5=60.0, c6=50.0)
    shut = dict(hip=(0, -0.30, 0.06), pel=(-22, 0, 0), hd=(-4, 0, 0), nk=(0, 0), mt=(-14, 0), sw=0.86, beak=2.0, **every(lambda n, k: {0: (0.80, -8, 1.40, 1.40, -14, 1.30, 1.75, -30, 0.95, 1.55, -52, 0.62), 1: (0.86, -34, 1.12, 1.45, -48, 0.92, 1.70, -66, 0.62, 1.48, -84, 0.40), 2: (0.86, -54, 0.80, 1.25, -78, 0.42, 1.45, -92, 0.20, 1.50, -100, 0.14), 3: plant(3, 1.05, -8, 1.0, 26)}[n]),
                c0=70.0, c1=70.0, c2=50.0, c4=0.0, c5=70.0, c6=50.0)
    be.film(arm, STAND, [(1, {}), (8, {**wide, "beak": 20.0, "sw": 1.0, "amp": 0.05, "ph": 0.0}), (12, {**wide, "sw": 1.10, "amp": 0.09, "ph": 0.25}), (16, {**wide, "sw": 0.96, "amp": 0.09, "ph": 0.5}), (20, {**wide, "sw": 1.14, "amp": 0.09, "ph": 0.75, "pel": (-72, 0, 0)}), (24, {**shut, "ph": 0.9}), (29, {**shut, "hip": (0, -0.26, 0.0), "beak": 12.0, "sw": 1.0, "ph": 1.0}), (42, dict(ph=1.0))], solve)


def lunge_keys(arm):
    """Straight at somebody, arms first, turning like a screw (held)."""
    f = lambda t: dict(hip=(0, 0.20, 0.22), pel=(-62, 0, 0), hd=(48, 0, 0), nk=(-64, 0), mt=(-16, 0), sw=0.90 + 0.10 * math.cos(2 * math.pi * t), beak=30.0, amp=0.10, ph=t,
                   **every(lambda n, k: (0.72, [-6, -36, -64, -96][n], [1.62, 1.38, 1.05, 0.80][n], 1.30, [-12, -52, -88, -128][n], [1.60, 1.30, 0.86, 0.62][n], 1.90, [-14, -57, -98, -142][n], [1.42, 1.14, 0.80, 0.66][n], 2.45, [-15, -60, -103, -149][n], [1.20, 1.02, 0.84, 0.74][n])), **{f"c{k}": 0.0 for k in range(8)})              # noqa: E731
    be.film(arm, STAND, [(1, f(0.0)), (9, f(0.5)), (17, f(1.0))], solve)


@bc.hit(12)
def pounce_keys(arm):
    """Down on them with every arm spread (in the air until 12)."""
    flat = dict(hip=(0, 0, -0.46), pel=(4, 0, 0), nk=(-14, 0), mt=(-24, 0), sw=1.16, beak=20.0, **every(lambda n, k: (0.92, 0, 0.74, 1.72, 0, 0.16, 2.40, 8, 0.08, 2.85, 16, 0.05)), **{f"c{k}": 40.0 for k in range(8)})
    be.film(arm, STAND, [(1, {**OPEN, "ph": 0.0}), (7, {**OPEN, "hip": (0, 0, 0.16), "ph": 0.4}), (12, {**flat, "ph": 0.6}), (17, {**flat, "hip": (0, 0, -0.40), "mt": (4, 0), "sw": 1.0, "ph": 0.7}), (30, dict(ph=1.0))], solve)


LIMP = lambda k0=0.0: every(lambda n, k: {0: (0.86, 14 + k0, 0.96, 1.55, 24, 0.20, 2.10, 44, 0.07, 2.42, 62, 0.05), 1: (0.86, 4, 0.92, 1.60, 8, 0.14, 2.15, 24, 0.07, 2.50, 40, 0.05), 2: plant(2, 1.45, -8, 0.90, -34, 0.8), 3: plant(3, 1.30, 0, 0.90, 30, 0.8)}[n])          # noqa: E731


def daze_keys(arm):
    """Out of breath: thrown back on its mantle, beak to the sky, arms anyhow (held 12 to 40; up again by 60)."""
    out_ = dict(hip=(0, 0.30, -0.30), pel=(-46, 6, 0), hd=(-8, 0, 10), nk=(-20, 8), mt=(-26, 8), lid=0.62, beak=36.0, amp=0.06, **LIMP(), c0=10.0, c1=20.0, c2=10.0, c3=20.0, c4=0.0, c5=10.0, c6=20.0, c7=10.0)
    be.film(arm, STAND, [(1, {}), (6, {**out_, "hip": (0, 0.16, -0.10), "pel": (-26, 3, 0), "sw": 0.90, "ph": 0.0, "lid": 0.2}), (12, {**out_, "sw": 1.0, "ph": 0.25}), (19, {**out_, "sw": 1.13, "beak": 20.0, "ph": 0.5, "hd": (-8, 0, -4)}), (26, {**out_, "sw": 0.94, "ph": 0.75, "hd": (-8, 0, -10)}), (33, {**out_, "sw": 1.13, "beak": 20.0, "ph": 1.0, "hd": (-8, 0, 2)}), (40, {**out_, "sw": 1.0, "ph": 1.25}),
                         (50, {**GATHER, "ph": 1.4, "hip": (0, 0.02, -0.24)}), (60, dict(ph=1.5))], solve)


@bc.hit(14)
def fall_keys(arm):
    """It rears, everything lets go, and it goes down on its side with the crown on the stones."""
    down = dict(hip=(0.06, 0.02, -0.66), pel=(16, 26, 8), hd=(6, 10, 0), nk=(-72, 26), mt=(-46, 22), sw=0.84, lid=1.0, beak=16.0, **every(lambda n, k: (0.80, [16, 6, -8, 0][n], 0.44, 1.55, [26, 10, -14, 6][n], 0.12, 2.12, [50, 30, -40, 34][n], 0.07, 2.35, [78, 52, -66, 60][n], 0.05)), **{f"c{k}": 0.0 for k in range(8)})
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0, 0.14, 0.18), pel=(-26, 0, 0), nk=(12, 0), mt=(14, 0), sw=1.18, beak=44.0, **STAR(0.9), c0=100.0, c1=100.0, c5=100.0, amp=0.10, ph=0.4)), (14, {**down, "hip": (0.04, 0.02, -0.50), "sw": 1.0, "lid": 0.6, "ph": 0.6, "nk": (-30, 14), "mt": (-16, 8)}), (20, {**down, "sw": 0.94, "ph": 0.8}), (30, {**down, "ph": 0.9}), (48, {**down, "sw": 0.74, "hip": (0.06, 0.02, -0.70), "ph": 1.0})], solve)


def recipe_tentacle():
    """One arm by itself, standing up out of the floor at the origin (the game bends it: site/js/game/tentacles.js)."""
    bc.STYLE["origin"] = True
    bc.STYLE["still"] = True
    J = rig()
    M = mats()
    P = [q for q in arms(M) if q[0].name.startswith(("arm", "cups"))][:2]
    turn = np.stack([ACROSS[0], DIR[0], Z], axis=1)            # its own axes: across, along, up
    out = []
    for o, _ in P:
        Q = (sdf.points(o) - ROOT[0]) @ turn                   # -> stands along z, its suckers to the front (-y)
        o.data.vertices.foreach_set("co", np.stack([Q[:, 0], Q[:, 2], Q[:, 1] - 0.55], axis=1).ravel())
        o.data.update()
        a = o.data.attributes.get("field_normal")
        if a:
            o.data.attributes.remove(a)
        o.vertex_groups.clear()
        out.append((o, "hips"))
    import bmesh
    for o, _ in out:                                          # (mirrored by the change of axes)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
    R = {k: 0.1 for k in ("hips", "spine", "chest", "neck", "shoulder", "elbow", "wrist", "hip", "knee", "ankle", "toe")}
    return J, R, M, out, LONG, {"Idle": lambda arm: None}


def recipe_kraken():
    bc.STYLE["origin"] = True
    J = rig()
    R = {"hips": (0.36, 0.36), "spine": (0.36, 0.36), "chest": (0.38, 0.38), "neck": 0.32, "shoulder": 0.17, "elbow": 0.15, "wrist": 0.12, "hip": 0.17, "knee": 0.15, "ankle": 0.12, "toe": 0.10}
    M = mats()
    moves = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Slam": slam_keys, "Combo2": combo2_keys, "Spin": spin_keys, "Cast": cast_keys, "Maw": maw_keys, "Lunge": lunge_keys, "Pounce": pounce_keys, "Daze": daze_keys, "Fall": fall_keys}
    P, f = body(M)
    P += arms(M) + web(M) + face(M, f)
    if not os.environ.get("ONLY"):
        P += crown(M, f) + bands(M) + anchor(M) + crust(M, f)
    return J, R, M, P, H, moves
