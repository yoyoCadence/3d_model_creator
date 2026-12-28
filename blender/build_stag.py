"""霜冕鹿王 Rimecrown, the lord of the old city under the frost moon (build_monsters.py --char stag).

It carried the city's last king to his coronation and no one has taken the cloth off it since: a stag the size of a cottage, its coat the blue
of a winter night, rime on its back and in its mane, and where its antlers were a crown of living ice that has never stopped growing.
"""
from __future__ import annotations

import math
import os

import numpy as np

import beast_parts as be
import build_character as bc
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from beast_parts import boxed, brush, gait, lock, scatter, unit
from build_character import make_mat, mirror_joints
from sdf import ball, blend, carve, cone, egg, tube

H = 3.9
A = lambda *p: np.array(p, dtype=float)                                                # noqa: E731
two = lambda fn: [fn(-1), fn(1)]                                                      # noqa: E731

# ---- joints -----------------------------------------------------------------------------------------------------------------------------------------
NECK = [A(0, -0.60, 1.70), A(0, -0.83, 2.05), A(0, -0.96, 2.42)]
SKULL = NECK[-1]
JAW = SKULL + A(0, -0.085, -0.045)
SH, EL, WR, PAW, TIP = A(0.190, -0.62, 1.34), A(0.195, -0.43, 1.06), A(0.172, -0.52, 0.60), A(0.172, -0.535, 0.165), A(0.172, -0.66, 0.030)
HIP, KNEE, HOCK, BALL, TOE = A(0.170, 0.58, 1.45), A(0.225, 0.29, 1.10), A(0.182, 0.77, 0.68), A(0.186, 0.70, 0.165), A(0.186, 0.575, 0.030)
ROOT = A(0, 0.93, 1.60)                                        # of the tail


def rig():
    J = mirror_joints({
        "hips": (0, 0.66, 1.55), "spine": (0, 0.24, 1.58), "chest": (0, -0.20, 1.58), "neck": tuple(NECK[0]), "head": tuple(SKULL), "head_top": tuple(SKULL + A(0, -0.50, -0.05)),
        "shoulder.L": tuple(SH), "elbow.L": tuple(EL), "wrist.L": tuple(WR), "hand_end.L": tuple(PAW),
        "hip.L": tuple(HIP), "knee.L": tuple(KNEE), "ankle.L": tuple(HOCK), "toe.L": tuple(BALL)})
    be.rig([(["neck2"], NECK[1:], "neck"), (["jaw"], [JAW, SKULL + A(0, -0.40, -0.12)], "head"), (["tail"], [ROOT, ROOT + A(0, 0.13, -0.22)], "hips")]
           + be.both([(["paw.L"], [PAW, TIP], "hand.L"), (["toes.L"], [BALL, TOE], "foot.L"), (["ear.L"], [SKULL + A(0.090, 0.035, 0.085), SKULL + A(0.31, 0.10, 0.175)], "head")]),
           parents={"head": "neck2"}, tails={"neck": tuple(NECK[1])})
    return J


# ---- colours ------------------------------------------------------------------------------------------------------------------------------------------
def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.03, "noise_scale": 3.5, **k})                # noqa: E731
    M = dict(
        coat=m("coat", "#34466E", 0.80), mane=m("mane", "#C9D6EA", 0.84), ice=m("ice", "#79C6EE", 0.10, noise=0.05), hoof=m("hoof", "#1B2440", 0.22), silver=m("silver", "#C3CEDC", 0.26, metal=0.95, bump="metal", bump_strength=0.12),
        cloth=m("cloth", "#24386E", 0.92, bump="wool", bump_strength=0.6), lining=m("lining", "#1B2544", 0.95, bump="wool", bump_strength=0.5), trim=m("trim", "#B9C6DA", 0.42, metal=0.7, bump="cloth", bump_strength=0.5),
        eye=m("eye", "#9BEBFF", 0.12, noise=0.0, emit_strength=1.6), dark=m("dark", "#0D111C", 0.42), gum=m("gum", "#5A3A52", 0.5), gem=m("gem", "#8FE2FF", 0.06, noise=0.0, emit_strength=0.8), leather=m("leather", "#2E2A38", 0.7, bump="leather", bump_strength=0.5))
    snow = ("#D5E2F1", "#F6FBFF")
    for name in ("coat", "mane"):
        p = mo.Paint(M[name])
        at = p.node("Attribute")
        at.attribute_name = "flow"                           # metres across the lie of the coat (two ways), and along it

        def laid(across, along, p=p, at=at):
            n = p.node("Mapping")
            n.inputs["Scale"].default_value = (across, across, along)
            p.put(n.inputs["Vector"], at.outputs["Vector"])
            return n.outputs["Vector"]
        hair = p.noise(1.0, 3, 0.62, at=laid(230, 9.0))
        tuft = p.noise(1.0, 2, 0.5, at=laid(34, 5.0))
        if name == "coat":
            p.lay(p.mul(p.step(p.noise(1.9, 4), 0.42, 0.70), 0.55), "#273458")
            p.lay(p.mul(p.attr("night"), 0.90), "#141A30")                  # the legs, the muzzle, the line of the back
            p.lay(p.mul(p.attr("pale"), 0.85), "#93A6C8")                   # the throat, the belly, inside the thighs
            p.lay(p.mul(p.step(tuft, 0.54, 0.36), 0.42), "#1C2644")
            p.lay(p.mul(p.step(hair, 0.50, 0.34), 0.45), "#182038")
            p.lay(p.mul(p.step(hair, 0.52, 0.70), 0.42), "#5F78A8")
            p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.8), 0.55), "#121830")
            # rime: on whatever faces up, strand by strand, and in specks down the flanks
            up = p.add(p.math("SUBTRACT", p.up(), p.attr("bare")), p.add(p.mul(p.math("SUBTRACT", tuft, 0.5), 0.9), p.mul(p.math("SUBTRACT", p.noise(5.5, 6, 0.7), 0.5), 1.3)))
            p.lay(p.mul(p.step(up, 0.52, 0.95), 0.90), snow[0], 0.9)
            p.lay(p.mul(p.step(up, 0.85, 1.20), 0.85), snow[1], 0.95)
            v = p.node("TexVoronoi", Vector=p.stretch((1, 1, 1)), Scale=24.0)
            p.lay(p.mul(p.step(v.outputs["Distance"], 0.13, 0.06), p.mul(p.step(p.noise(3.1, 3), 0.42, 0.56), 0.85)), "#C4D5EE")
        else:
            p.lay(p.mul(p.step(p.attr("root"), 0.25, 1.0), 0.80), "#5E729E")
            p.lay(p.mul(p.step(tuft, 0.54, 0.36), 0.42), "#8FA3C8")
            p.lay(p.mul(p.step(hair, 0.50, 0.34), 0.42), "#7D90B8")
            p.lay(p.mul(p.step(hair, 0.52, 0.70), 0.60), "#F8FCFF")
            p.lay(p.mul(p.attr("night"), 0.85), "#2B3A66")
            t = p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", hair, 0.5), 0.4))          # the ends are frozen
            p.lay(p.step(t, 0.55, 0.95), "#BDEBFF", 0.25)
            p.glow(p.mul(p.step(t, 0.62, 1.0), 0.16), "#58C8FF", dark=False)
    p = mo.Paint(M["ice"])                                    # deep at the root, white where it is thin; light caught inside
    t = p.attr("warmth")
    n = p.add(t, p.mul(p.math("SUBTRACT", p.noise(7, 4), 0.5), 0.30))
    p.ch["color"] = p.ramp(n, (0.0, "#123E78"), (0.28, "#2B83C4"), (0.58, "#7FD0F4"), (0.82, "#C9F0FC"), (1.0, "#F8FEFF"))
    p.lay(p.mul(p.step(p.cracks(8, 0.10), 0.030, 0.006), 0.45), "#E8FAFF")
    p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(9, 5, 0.7), 1.2)), 1.30, 1.60), 0.8), snow[1], 0.8)
    p.glow(p.mul(p.add(0.08, p.mul(p.step(t, 0.25, 1.0), 0.26)), p.step(p.noise(6, 4), 0.25, 0.65)), "#3FC0FF", dark=False)
    p = mo.Paint(M["hoof"])
    p.lay(p.step(p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(18, 4), 0.5), 0.5)), 0.35, 0.95), "#7FD2F6", 0.12)
    p.glow(p.mul(p.step(p.attr("warmth"), 0.4, 1.0), 0.22), "#38B8FF", dark=False)
    p = mo.Paint(M["silver"])
    p.lay(p.mul(p.step(p.noise(9, 5), 0.50, 0.70), 0.50), "#37415A", 0.5)
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.7), 0.7), "#232B42", 0.6)
    p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(11, 6, 0.7), 1.6)), 1.60, 1.95), 0.85), snow[0], 0.9)
    for k in ("cloth", "lining"):                             # faded in streaks, rimed toward the hem ("warmth": how near it is)
        p = mo.Paint(M[k])
        p.lay(p.mul(p.step(p.noise(4, 5, at=p.stretch((1, 1, 0.35))), 0.44, 0.70), 0.55), "#18244C" if k == "cloth" else "#121A34")
        p.lay(p.mul(p.step(p.noise(3.0, 6, 0.65), 0.56, 0.72), 0.35), "#4A639E")
        p.lay(p.mul(p.step(p.add(p.attr("warmth"), p.mul(p.noise(15, 6, 0.7), 0.75)), 0.94, 1.32), 0.85), snow[0])
        p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(8, 6, 0.7), 1.5)), 1.52, 1.86), 0.90), snow[1], 0.95)
    p = mo.Paint(M["cloth"])                                  # the city's moon on each side, in silver thread, and a border
    x = p.node("SeparateXYZ", Vector=p.tc)
    u, v = p.math("SUBTRACT", x.outputs["Y"], 0.235), p.math("SUBTRACT", x.outputs["Z"], 1.485)
    far = lambda dy: p.math("SQRT", p.add(p.mul(u, u), p.math("POWER", p.math("SUBTRACT", v, dy), 2.0)))                             # noqa: E731
    d, a = far(0.0), p.math("ARCTAN2", u, v)
    ray = p.math("ABSOLUTE", p.math("SINE", p.mul(a, 6.0)))
    band = lambda x, a, b, e=0.0025: p.mul(p.step(x, a - e, a + e), p.step(x, b + e, b - e))                                         # noqa: E731
    marks = [p.mul(p.step(d, 0.1125, 0.1075), p.step(far(0.040), 0.0845, 0.0895)), band(d, 0.136, 0.143), p.mul(band(d, 0.155, 0.186), p.step(ray, 0.13, 0.07)), p.step(far(0.030), 0.022, 0.018),
             band(x.outputs["Y"], -0.172, -0.163), band(x.outputs["Y"], -0.155, -0.151), band(x.outputs["Y"], 0.622, 0.631), band(x.outputs["Y"], 0.610, 0.614)]
    worn = p.step(p.noise(22, 5, 0.7), 0.30, 0.46)
    for k in marks:
        p.lay(p.mul(k, p.mul(worn, 0.92)), "#C6D3EA", 0.45)
    p = mo.Paint(M["eye"])
    d = p.attr("warmth")
    p.ch["color"] = p.ramp(d, (0.0, "#06101C"), (0.15, "#06101C"), (0.24, "#1C78B8"), (0.55, "#7FE0FF"), (0.85, "#E4FBFF"), (1.0, "#0A1420"))
    p.glow(p.mul(p.step(d, 0.18, 0.34), p.step(d, 1.0, 0.86)), p.ramp(d, (0.2, "#1C86D8"), (0.55, "#58D0FF"), (0.9, "#BDF2FF")), 0.9, dark=False)
    p = mo.Paint(M["gem"])
    p.glow(0.6, "#3FC0FF", dark=False)
    return M


# ---- the body ------------------------------------------------------------------------------------------------------------------------------------------
def trunk():
    f = blend(0.15, egg((0, -0.30, 1.47), (0.265, 0.46, 0.345)), egg((0, 0.17, 1.52), (0.225, 0.46, 0.262)), egg((0, 0.60, 1.55), (0.225, 0.33, 0.262)), egg((0, -0.58, 1.47), (0.205, 0.25, 0.300)))
    f = blend(0.10, f, egg((0, -0.38, 1.76), (0.085, 0.26, 0.085)), egg((0, 0.62, 1.76), (0.10, 0.20, 0.06)))                                                     # withers, croup
    f = blend(0.13, f, tube([(*(NECK[0] + (0, 0.02, -0.06)), 0.235), (*(NECK[0] * 0.5 + NECK[1] * 0.5 + (0, 0.02, 0)), 0.188), (*NECK[1], 0.158), (*(NECK[1] * 0.4 + NECK[2] * 0.6), 0.125), (*NECK[2], 0.108)]))
    for q in (-1, 1):
        s = A(q, 1, 1)
        f = blend(0.09, f, egg(A(0.150 * q, -0.53, 1.40), (0.110, 0.180, 0.300), (0.30, 0, 0)), egg(A(0.110 * q, -0.74, 1.40), (0.090, 0.090, 0.150)))
        f = blend(0.09, f, egg(HIP * s + (0.020 * q, -0.06, -0.12), (0.115, 0.235, 0.310), (-0.42, 0, 0)), tube([(*(HIP * s), 0.135), (*(KNEE * s), 0.092)]))
    return f


def hoof(b):
    """A cloven foot below the fetlock b: (the flesh, the horn)."""
    f = blend(0.020, ball(b, 0.044), tube([(*b, 0.038), (*(b + A(0, -0.050, -0.062)), 0.036), (*(b + A(0, -0.072, -0.092)), 0.040)]), *two(lambda q: ball(b + A(0.026 * q, 0.040, -0.030), 0.017)))
    horn = [blend(0.010, cone(b + A(0.022 * q, -0.066, -0.088), b + A(0.029 * q, -0.092, -0.145), 0.030, 0.037), egg(b + A(0.024 * q, -0.128, -0.140), (0.024, 0.050, 0.022))) for q in (-1, 1)]
    g = lambda P: np.maximum(np.minimum(horn[0](P), horn[1](P)), 0.004 - P[:, 2])                                                           # noqa: E731
    return f, g


def foreleg():
    f = blend(0.05, tube([(*(SH + (0.005, 0.02, -0.02)), 0.118), (*(SH * 0.45 + EL * 0.55), 0.098), (*EL, 0.074)]), ball(EL + (0, 0.026, 0.012), 0.062))
    f = blend(0.032, f, tube([(*EL, 0.076), (*(EL * 0.72 + WR * 0.28), 0.066), (*(EL * 0.25 + WR * 0.75), 0.043), (*WR, 0.041)]), egg(WR + (0, -0.006, 0.004), (0.046, 0.046, 0.062)))
    f = blend(0.020, f, tube([(*WR, 0.038), (*(WR * 0.62 + PAW * 0.38), 0.0300), (*(WR * 0.25 + PAW * 0.75), 0.0300), (*PAW, 0.036)]), tube([(*(WR * 0.80 + PAW * 0.20 + (0, 0.026, 0)), 0.013), (*(WR * 0.15 + PAW * 0.85 + (0, 0.026, 0)), 0.014)]))
    g, horn = hoof(PAW)
    return blend(0.022, f, g), horn


def hindleg():
    f = blend(0.05, tube([(*(HIP * 0.30 + KNEE * 0.70), 0.112), (*KNEE, 0.088)]), tube([(*KNEE, 0.086), (*(KNEE * 0.70 + HOCK * 0.30 + (0, 0.02, 0)), 0.078), (*(KNEE * 0.30 + HOCK * 0.70), 0.045), (*HOCK, 0.040)]))
    f = blend(0.026, f, egg(HOCK + (0, 0.014, 0.010), (0.038, 0.046, 0.060)), ball(HOCK + (0, 0.046, 0.040), 0.024))
    f = blend(0.020, f, tube([(*HOCK, 0.040), (*(HOCK * 0.6 + BALL * 0.4), 0.0320), (*(HOCK * 0.2 + BALL * 0.8), 0.0310), (*BALL, 0.036)]), tube([(*(HOCK * 0.85 + BALL * 0.15 + (0, 0.028, 0)), 0.013), (*(HOCK * 0.15 + BALL * 0.85 + (0, 0.026, 0)), 0.014)]))
    g, horn = hoof(BALL)
    return blend(0.022, f, g), horn


def bones_of():
    B = {"hips": (A(0, 0.86, 1.55), A(0, 0.42, 1.57), 0.23), "spine": (A(0, 0.42, 1.57), A(0, 0.0, 1.58), 0.23), "chest": (A(0, 0.0, 1.58), A(0, -0.54, 1.56), 0.27),
         "neck": (NECK[0], NECK[1], 0.19), "neck2": (NECK[1], NECK[2], 0.13)}
    for s, q in (("L", 1), ("R", -1)):
        m = A(q, 1, 1)
        B[f"thigh.{s}"], B[f"shin.{s}"] = ((HIP + A(0.02, -0.04, -0.10)) * m, KNEE * m, 0.11), (KNEE * m, HOCK * m, 0.058)
        B[f"foot.{s}"], B[f"toes.{s}"] = (HOCK * m, BALL * m, 0.034), ((BALL + A(0, -0.03, -0.045)) * m, (BALL + A(0, -0.10, -0.13)) * m, 0.032)
        B[f"upper_arm.{s}"], B[f"forearm.{s}"] = ((SH + A(0, 0.03, -0.05)) * m, EL * m, 0.095), (EL * m, WR * m, 0.055)
        B[f"hand.{s}"], B[f"paw.{s}"] = (WR * m, PAW * m, 0.034), ((PAW + A(0, -0.03, -0.045)) * m, (PAW + A(0, -0.10, -0.13)) * m, 0.032)
    return B


def note3(o, V):
    a = o.data.attributes.new("flow", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.asarray(V).astype(np.float32).ravel())


def flow(o):
    """For the shader: a place's coordinates across the lie of the coat and along it."""
    P = sdf.points(o)
    leg = sdf.step(-P[:, 2], -1.30, -0.98)[:, None]
    body = np.stack([P[:, 0] * 1.0 + 0.2 * P[:, 2], P[:, 2] * 0.95 + 0.31 * P[:, 1], P[:, 1] * 0.95 - 0.31 * P[:, 2]], axis=1)
    down = np.stack([P[:, 0], P[:, 1] + 0.16 * P[:, 2], -P[:, 2]], axis=1)
    note3(o, body * (1 - leg) + down * leg)


def tones(o, f=None):
    """Where the coat is dark (legs, spine) and where it is pale (throat, belly, the insides of the thighs)."""
    P = sdf.points(o)
    leg = sdf.step(-P[:, 2], -1.18, -0.70)
    ridge = sdf.step(-np.abs(P[:, 0]), -0.09, -0.02) * sdf.step(P[:, 2], 1.70, 1.80) * (P[:, 1] > -0.3)
    mo.note(o, "night", np.clip(np.maximum(leg, 0.8 * ridge), 0, 1))
    N = np.zeros_like(P) if f is None else sdf.normals(f, P)
    under = sdf.step(-P[:, 1], 0.36, 0.52) * sdf.step(P[:, 2], 1.28, 1.42)                                  # (down under the mane)
    mo.note(o, "pale", np.clip(np.maximum(sdf.step(-N[:, 2], 0.35, 0.95) * (P[:, 2] > 1.1), 1.0 * under), 0, 1) * (1 - leg))


def body(M):
    out, B, rng = [], bones_of(), np.random.default_rng(12)
    base = trunk()
    f = lambda P: base(P) + 0.004 * mo.fbm(P * 6.0, 3, 4)                                                                    # noqa: E731
    o = mo.piece("trunk", boxed(f, (-0.44, -1.14, 0.88), (0.44, 1.02, 2.56)), M["coat"], 12000, 0.021, wear=0.03)
    tones(o, f)
    flow(o)
    o["texel"] = 1.0
    be.lump(o, B, 0.06)
    out.append((o, "skinned"))
    # legs
    side = []
    for name, (g, horn), box in (("foreleg", foreleg(), ((0.02, -0.80, 0.02), (0.36, -0.22, 1.44))), ("hindleg", hindleg(), ((0.05, 0.12, 0.02), (0.37, 0.92, 1.20)))):
        h = lambda P, g=g: np.maximum(g(P) + 0.002 * mo.fbm(P * 11, 2, 8), 0.004 - P[:, 2])                                       # noqa: E731
        o = mo.piece(name, boxed(h, *box), M["coat"], 4200, 0.0098, wear=0.012)
        tones(o)
        flow(o)
        keep = {k: v for k, v in B.items() if k.endswith(".L") and (k[:4] in ("uppe", "fore", "hand", "paw.")) == (name == "foreleg") or k in ("chest", "hips")[name == "hindleg":][:1]}
        be.lump(o, keep, 0.026)
        side.append((o, "skinned"))
        b = PAW if name == "foreleg" else BALL
        o = mo.piece("hoof", boxed(horn, b + A(-0.085, -0.20, -0.17), b + A(0.085, 0.01, -0.03)), M["hoof"], 1200, 0.0060, wear=0.008, heat=lambda P, b=b: np.clip((b[2] - 0.075 - P[:, 2]) / 0.09, 0, 1))
        side.append((o, "paw.L" if name == "foreleg" else "toes.L"))
        # feathers over the hooves, and a few splinters of ice behind the knee
        for k in range(ip.fewer(11, 7)):
            a = math.radians(-20 + 220 * k / (ip.fewer(11, 7) - 1))
            r = b + A(0.034 * math.cos(a), 0.034 * math.sin(a), 0.035)
            n = A(math.cos(a), math.sin(a), 0.15)
            o = lock(M["mane"], r, n, n * 0.35 + A(0, -0.10, -1.0), 0.155 * rng.uniform(0.85, 1.15), 0.046, 0.011, lift=0.30, sag=0.02, night=(0.9, 0.0), warm=(0.0, 0.9), curl=rng.uniform(-0.15, 0.15), across=3)
            be.lump(o, keep, 0.028)
            side.append((o, "skinned"))
        c = WR + A(0.010, 0.040, 0.05) if name == "foreleg" else HOCK + A(0.006, 0.060, 0.05)
        for x in mo.growth(rng, M["ice"], c, (0.25, 1.0, 0.55), 4, 0.115, 0.017, 0.6, 0.15):
            side.append((x, "forearm.L" if name == "foreleg" else "shin.L"))
    # a ridge of ice along the withers
    for k, y in enumerate(np.linspace(-0.50, -0.18, 5)):
        p, ok = sdf.cast(f, [(0.0, y, 2.4)], (0, 0, -1), reach=1.0)
        if ok[0]:
            out += [(x, "chest") for x in mo.growth(rng, M["ice"], p[0] - A(0, 0, 0.02), (0.05 * (-1) ** k, 0.75, 0.9), 5, 0.215 - 0.020 * abs(k - 2), 0.027, 0.55, 0.05)]
    out += mane(M, f, B, rng) + tail(M, f, rng)
    return out, side, f


def mane(M, f, B, rng):
    """Long about the neck and chest, falling; over the withers it lies back."""
    out = []
    axis = np.array(ip.smooth([tuple(NECK[0] + A(0, 0.06, -0.16)), tuple(NECK[0]), tuple(NECK[1]), tuple(NECK[2] + A(0, 0.0, -0.05))], 40))
    C, D, U = [], [], []
    for i in range(len(axis)):
        t = unit(axis[min(i + 1, len(axis) - 1)] - axis[max(i - 1, 0)])
        e1 = A(1, 0, 0)
        e2 = np.cross(t, e1)
        for a in np.linspace(-math.pi / 2, math.pi / 2, 25):
            C.append(axis[i]), D.append(e1 * math.cos(a) + e2 * math.sin(a)), U.append((i / (len(axis) - 1), a))
    C, D = np.array(C), np.array(D)
    P, ok = sdf.cast(f, C + D * 0.6, -D, reach=0.6)
    P, U = P[ok], np.array(U)[ok]
    N = sdf.normals(f, P)
    front = np.clip(-N[:, 1], 0, 1)
    low = 1 - U[:, 0]
    gap = 0.070 + 0.030 * low
    for i in scatter(P, gap, rng):
        p, n, u = P[i], N[i], U[i, 0]
        if p[2] < 1.36 and front[i] < 0.35 or p[1] > -0.33 or (p[2] < 1.52 and abs(p[0]) < 0.115):      # (not over the cloth, nor the moon on its chest)
            continue
        L = (0.24 + 0.22 * front[i] + 0.12 * low[i]) * rng.uniform(0.85, 1.2)
        if abs(p[0]) < 0.14 and front[i] > 0.5:
            L = min(L, max(0.13, (p[2] - 1.46) / 0.95))
        w = 0.085 * rng.uniform(0.85, 1.2) * (0.85 + 0.35 * low[i])
        d = A(0.28 * np.sign(p[0]) * (abs(p[0]) > 0.03), 0.50 - 0.42 * front[i], -1.0) + rng.normal(0, 0.10, 3)
        d = unit(d - n * (d @ n) * 0.8)
        for q in ((1, -1) if p[0] > 0.03 else (0,)):
            m = A(q, 1, 1)
            o = lock(M["mane"], p * m, n * m, d * m, L * (0.75 if p[1] > -0.46 else 1.0), w, 0.022, lift=0.34 + 0.18 * front[i], sag=0.22, field=f, night=(0.35 * low[i] + 0.15, 0.0), warm=(0.0, 0.75 * low[i] + 0.25 * front[i]), curl=rng.uniform(-0.22, 0.22), across=4)
            be.lump(o, B, 0.06)
            out.append((o, "skinned"))
    return out


def tail(M, f, rng):
    out = []
    for k in range(ip.fewer(16, 10)):
        a = 2 * math.pi * k / ip.fewer(16, 10)
        r = ROOT + A(0.030 * math.cos(a), 0.0, 0.026 * math.sin(a))
        n = unit(A(math.cos(a), 0.55, math.sin(a)))
        up = math.sin(a) > 0
        out.append((lock(M["mane"], r, n, n * 0.35 + A(0, 0.55, -0.9), (0.31 if up else 0.25) * rng.uniform(0.9, 1.1), 0.070, 0.018, lift=0.30, sag=0.10, night=(1.0, 0.45) if up else (0.0, 0.0), warm=(0, 0.6), curl=rng.uniform(-0.2, 0.2)), "tail"))
    return out


# ---- the head -----------------------------------------------------------------------------------------------------------------------------------------
def at(x, y, z):
    """Head coordinates: x across, y forward from the joint, z up."""
    return SKULL + A(x, -y, z)


EYE = lambda q: at(0.079 * q, 0.190, 0.046)                                             # noqa: E731
LOOK = lambda q: unit(A(0.88 * q, -0.45, 0.10))                                         # noqa: E731
RE = 0.0325


def lip(y):
    """Where the mouth closes, by how far forward."""
    return np.interp(y, [0.0, 0.17, 0.26, 0.36, 0.44, 0.53], [-0.050, -0.058, -0.080, -0.098, -0.104, -0.106])


def eye_axes(q):
    n = LOOK(q)
    a = unit(np.cross(n, A(0, 0, 1)) * -q)
    a = unit(a + A(0, 0, 0.30))
    a = unit(a - n * (a @ n))
    b = np.cross(n, a)
    return n, a, b if b[2] > 0 else -b


def head(M):
    out, rng, s = [], np.random.default_rng(21), at
    up = blend(0.050, egg(s(0, 0.055, 0.050), (0.098, 0.140, 0.105)), tube([(*s(0, 0.130, 0.036), 0.084), (*s(0, 0.250, -0.012), 0.067), (*s(0, 0.370, -0.052), 0.052), (*s(0, 0.470, -0.076), 0.046)]),
               *two(lambda q: egg(s(0.052 * q, 0.070, -0.030), (0.056, 0.105, 0.070))))
    up = blend(0.018, up, *two(lambda q: tube([(*s(0.050 * q, 0.255, 0.052), 0.012), (*s(0.082 * q, 0.200, 0.083), 0.018), (*s(0.094 * q, 0.130, 0.086), 0.016)])),                              # the brow
               *two(lambda q: tube([(*s(0.048 * q, 0.320, -0.036), 0.010), (*s(0.074 * q, 0.220, 0.000), 0.016), (*s(0.088 * q, 0.110, 0.000), 0.018)])),                                       # the cheekbone
               tube([(*s(0, 0.18, 0.086), 0.024), (*s(0, 0.33, 0.020), 0.021), (*s(0, 0.46, -0.036), 0.018)]),                                                                                    # the bridge of the nose
               *two(lambda q: cone(s(0.046 * q, 0.020, 0.120), s(0.058 * q, 0.005, 0.180), 0.042, 0.038)),                                                                                          # where the antlers stand
               *two(lambda q: egg(s(0.026 * q, 0.485, -0.066), (0.022, 0.034, 0.028))))
    neck = tube([(*(NECK[1] * 0.35 + NECK[2] * 0.65), 0.118), (*s(0, 0.03, 0.02), 0.092)])
    solid = blend(0.05, up, neck)
    solid = carve(solid, blend(0.004, *two(lambda q: tube([(*s(0.034 * q, 0.520, -0.062), 0.0085), (*s(0.047 * q, 0.492, -0.052), 0.0070), (*s(0.052 * q, 0.468, -0.052), 0.0030)]))), 0.006)       # nostrils
    cut = lambda P: lip(SKULL[1] - P[:, 1]) - (P[:, 2] - SKULL[2])                                                                 # noqa: E731  (> 0 below the lips)
    f = lambda P: -sdf.smin(-solid(P), -(cut(P) - 1.6 * np.clip(0.15 - (SKULL[1] - P[:, 1]), 0, 1)), 0.006)                            # noqa: E731
    f = carve(f, blend(0.008, *two(lambda q: ball(EYE(q) + LOOK(q) * 0.006, RE + 0.0035))), 0.006)

    def lids(P):
        d = np.full(len(P), 1.0)
        for q in (-1, 1):
            n, a, b = eye_axes(q)
            v = P - EYE(q)
            r, x, y = np.linalg.norm(v, axis=1), v @ a / RE, v @ b / RE
            shell = np.maximum(r - (RE + 0.0085), (RE - 0.004) - r)
            top, bottom = 0.46 * np.sqrt(np.clip(1 - ((x + 0.10) / 1.10) ** 2, 0, 1)) - 0.04, -0.52 * np.sqrt(np.clip(1 - ((x - 0.04) / 1.0) ** 2, 0, 1)) + 0.06 * x
            d = np.minimum(d, np.maximum(shell, np.minimum(top - y, y - bottom) * RE))
        return d
    f = blend(0.005, f, lids)

    def notes(o, texel):
        P = sdf.points(o)
        Z = P - SKULL
        y = -Z[:, 1]
        mo.note(o, "night", np.clip(sdf.step(y, 0.30, 0.50), 0, 1) * 0.95)
        mo.note(o, "pale", np.clip(sdf.step(-Z[:, 2] - 0.30 * y, -0.02, 0.05) * sdf.step(-y, -0.44, -0.30), 0, 1))
        mo.note(o, "bare", 0.45 * sdf.step(y, 0.02, 0.10))    # (the snow does not stay on a warm face)
        note3(o, np.stack([Z[:, 0] * 1.6, Z[:, 2] * 1.6 + 0.3 * Z[:, 1], -Z[:, 1]], axis=1))
        o["texel"] = texel
    o = mo.piece("skull", boxed(f, (-0.17, SKULL[1] - 0.56, SKULL[2] - 0.22), (0.17, SKULL[1] + 0.17, SKULL[2] + 0.23)), M["coat"], 8200, 0.0068, wear=0.010)
    notes(o, 2.0)
    out.append((o, "head"))
    low0 = blend(0.026, *two(lambda q: tube([(*s(0.050 * q, 0.080, -0.060), 0.040), (*s(0.040 * q, 0.180, -0.094), 0.026), (*s(0.024 * q, 0.330, -0.120), 0.0185), (*s(0.010 * q, 0.440, -0.128), 0.0185)])), tube([(*s(0, 0.11, -0.082), 0.036), (*s(0, 0.40, -0.124), 0.021)]))
    low = lambda P: -sdf.smin(-low0(P), cut(P) + 0.003, 0.005)                                                                   # noqa: E731
    o = mo.piece("jaw", boxed(low, (-0.12, SKULL[1] - 0.49, SKULL[2] - 0.18), (0.12, SKULL[1] + 0.0, SKULL[2] - 0.01)), M["coat"], 2400, 0.0060, wear=0.008)
    notes(o, 1.6)
    out.append((o, "jaw"))
    gum = blend(0.01, egg(s(0, 0.30, -0.086), (0.026, 0.150, 0.012), (0.14, 0, 0)))
    out.append((mo.piece("gums", boxed(gum, s(-0.05, 0.47, -0.125), s(0.05, 0.13, -0.05)), M["gum"], 300, 0.008), "head"))
    # the pad of the nose
    g = lambda P: np.maximum(f(P) - 0.0022, 0.476 - (SKULL[1] - P[:, 1]) - 0.35 * np.abs(P[:, 0]))                                          # noqa: E731
    out.append((mo.piece("nose", boxed(g, s(-0.06, 0.55, -0.11), s(0.06, 0.46, -0.02)), M["dark"], 900, 0.0040), "head"))
    # eyes and their rims
    for q in (-1, 1):
        n, a, b = eye_axes(q)
        o = bc.ellipsoid("eyeball", tuple(EYE(q)), (RE, RE, RE), M["eye"], *((28, 20) if bc.DETAIL > 0.6 else (20, 14)))
        Z = np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) - EYE(q)
        x, y = Z @ a / RE, Z @ b / RE
        v = np.where(Z @ n > 0, np.maximum(np.clip(np.sqrt((x * 1.5) ** 2 + (y * 3.4) ** 2) * 0.30, 0, 0.62), np.clip((np.hypot(x, y) - 0.55) * 1.6, 0, 1)), 1.0)       # (a pupil that lies flat)
        mo.note(o, "warmth", v)
        o["texel"] = 2.4
        out.append((o, "head"))
        e = lambda x, y, c=EYE(q), n=n, a=a, b=b: c + (a * x + b * y + n * 0.9) * RE                                            # noqa: E731
        out.append((brush("liner", f, [e(-1.55, -0.35), e(-0.90, 0.10), e(-0.10, 0.50), e(0.62, 0.46), e(1.25, 0.05), e(1.60, -0.20)], [0.003, 0.010, 0.0135, 0.0130, 0.009, 0.001], M["dark"], 0.0022, n=20, ease=5), "head"))
        out.append((brush("liner", f, [e(-1.52, -0.38), e(-0.80, -0.52), e(-0.05, -0.66), e(0.70, -0.46), e(1.20, 0.02)], [0.003, 0.0070, 0.0080, 0.0070, 0.004], M["dark"], 0.0020, n=20, ease=5), "head"))
        out.append((brush("lipline", f, [s(0.020 * q, 0.505, -0.104), s(0.040 * q, 0.400, -0.103), s(0.050 * q, 0.280, -0.086), s(0.060 * q, 0.190, -0.062)], [0.004, 0.007, 0.007, 0.001], M["dark"], 0.0016), "head"))
    # the frost moon on its brow, in silver, with a drop of light under it
    B = lambda x, z: s(x, 0.215 - 0.70 * (z - 0.08), z)                                                                                  # noqa: E731
    arc = [B(0.047 * math.sin(g), 0.090 - 0.047 * math.cos(g)) for g in np.radians(np.linspace(-128, 128, 9))]
    out.append((brush("moon", f, arc, [0.002, 0.012, 0.0200, 0.0235, 0.0200, 0.012, 0.002], M["silver"], 0.0065, n=26), "head"))
    p = sdf.snap(f, np.array([B(0, 0.100)]), 0.0, steps=8)[0]
    out.append((bc.ellipsoid("gem", tuple(p), (0.0105, 0.0105, 0.0150), M["gem"], 14, 10), "head"))
    out += ears(M, rng) + beard(M, f, rng)
    for o, _ in out:
        o["least"] = {"eyeball": 1.0, "liner": 1.0, "moon": 0.8, "gem": 1.0, "lipline": 0.7, "nose": 0.8, "skull": 0.62, "jaw": 0.55, "ear": 0.75}.get(o.name.split(".")[0], 0.12)
    return out + antlers(M, rng)


def ears(M, rng):
    """Long leaves held out to the side, cupped forward."""
    out = []
    for q in (-1, 1):
        s, b = (lambda x, y, z, q=q: at(x * q, y, z)), "ear.L" if q > 0 else "ear.R"
        root, tip = s(0.086, -0.030, 0.082), s(0.325, -0.085, 0.190)
        top, low, rear = A(0.010 * q, 0.000, 0.062), A(0.030 * q, 0.004, -0.050), A(0.0, 0.040, 0.004)
        edge = lambda off, u: root + (tip - root) * u + off * (math.sin(math.pi * min(1.0, u * 0.92 + 0.10)) ** 0.8)                          # noqa: E731
        parts, U = [], np.linspace(0, 0.97, 11)
        for off in (top, low):
            for u, v in zip(U, U[1:]):
                parts += [sdf.sheet(edge(off, u), edge(rear, u), edge(off, v), 0.0075), sdf.sheet(edge(rear, u), edge(off, v), edge(rear, v), 0.0075)]
        f = lambda P, parts=parts: np.min([g(P) for g in parts], axis=0)                                                              # noqa: E731
        c = np.array([root, tip, edge(top, 0.5), edge(low, 0.5), edge(rear, 0.5)])
        o = mo.piece("ear", boxed(f, c.min(0) - 0.03, c.max(0) + 0.03), M["coat"], 1800, 0.0048, wear=0.008)
        P = sdf.points(o)
        u = (P - root) @ (tip - root) / ((tip - root) @ (tip - root))
        mo.note(o, "night", np.clip(sdf.step(u, 0.62, 1.0), 0, 1))
        mo.note(o, "pale", np.clip((SKULL[1] + 0.055 - P[:, 1]) / 0.03, 0, 1) * 0.0)
        note3(o, np.stack([P[:, 1] * 1.3, P[:, 2] * 1.3, P[:, 0] * q], axis=1))
        o["texel"] = 1.3
        out.append((o, b))
        for i in range(7):                                    # tufts in the cup
            k = i / 6
            r = edge(rear, 0.10 + 0.35 * k) + A(0, -0.014, 0.010 * (1 if i % 2 else -1))
            out.append((lock(M["mane"], r, A(0, -1, 0.1), unit(tip - root) + A(0, -0.35, 0.20 * (1 if i % 2 else -1)), 0.130 * rng.uniform(0.85, 1.2), 0.028, 0.008, lift=0.10, sag=0.0, night=(0.5, 0.0), across=3), b))
    return out


def beard(M, f, rng):
    """Tufts behind the jaw and down the throat, and between the antlers."""
    out = []
    for q in (-1, 1):
        for x, y, z, w, L in ((0.088, 0.075, -0.040, (0.55 * q, 0.75, -0.55), 0.19), (0.086, 0.050, -0.010, (0.70 * q, 0.80, -0.20), 0.17), (0.072, 0.085, -0.078, (0.40 * q, 0.55, -0.85), 0.21), (0.080, 0.015, -0.050, (0.50 * q, 0.70, -0.60), 0.22),
                              (0.040, 0.105, -0.110, (0.15 * q, 0.35, -1.0), 0.21), (0.030, 0.010, 0.135, (0.20 * q, 1.0, 0.25), 0.15), (0.055, -0.060, 0.080, (0.45 * q, 0.9, -0.2), 0.20)):
            r = sdf.snap(f, np.array([at(x * q, y, z)]), 0.0, steps=8)
            n = sdf.normals(f, r)[0]
            out.append((lock(M["mane"], r[0], n, w, L * rng.uniform(0.9, 1.1), 0.062, 0.016, lift=0.20, sag=0.10, field=f, night=(0.25, 0.0), warm=(0, 0.35), curl=rng.uniform(-0.15, 0.15)), "head"))
    for x, y, z, w, L in ((0.0, 0.055, 0.150, (0, 0.55, 0.85), 0.13), (0.0, 0.020, 0.150, (0, 1.0, 0.45), 0.17), (0.0, 0.10, 0.130, (0, -0.55, 0.55), 0.09)):
        r = sdf.snap(f, np.array([at(x, y, z)]), 0.0, steps=8)
        out.append((lock(M["mane"], r[0], sdf.normals(f, r)[0], w, L, 0.060, 0.016, lift=0.25, sag=0.05, night=(0.3, 0.0), warm=(0, 0.4)), "head"))
    return out


# ---- the crown ----------------------------------------------------------------------------------------------------------------------------------------
BEAM = [(0.056, 0.004, 0.165), (0.105, -0.055, 0.290), (0.250, -0.170, 0.440), (0.460, -0.230, 0.640), (0.610, -0.190, 0.880), (0.655, -0.070, 1.110), (0.610, 0.060, 1.300)]
# tines: where on the beam (0..1), and the points they bend through (head coordinates), how thick they start
TINES = [(0.045, [(0.100, 0.130, 0.235), (0.130, 0.270, 0.300), (0.115, 0.340, 0.430)], 0.027), (0.17, [(0.215, 0.050, 0.360), (0.290, 0.170, 0.430), (0.300, 0.235, 0.555)], 0.024),
         (0.40, [(0.400, -0.110, 0.610), (0.450, 0.040, 0.720), (0.435, 0.130, 0.880)], 0.026), (0.55, [(0.640, -0.300, 0.780), (0.800, -0.330, 0.900), (0.880, -0.290, 1.060)], 0.022),
         (0.70, [(0.560, -0.050, 1.010), (0.500, 0.050, 1.160), (0.430, 0.100, 1.320)], 0.022), (0.80, [(0.740, -0.110, 1.150), (0.830, -0.080, 1.280), (0.850, -0.010, 1.420)], 0.020)]


def shaft(name, P, r, mat, w0, w1, rng, sides=6):
    """A bar of ice along P: hexagonal, its edges sharp, a little uneven; "warmth" from w0 to w1."""
    P = np.array(P, dtype=float)
    r = np.array(r) * (1 + 0.10 * np.sin(np.arange(len(P)) * 2.1 + rng.uniform(0, 6)))
    o = fp.rope(name, P, r, mat, sides=sides)
    X = sdf.points(o)
    u = np.linalg.norm(X[:, None] - P[None], axis=2).argmin(1) / (len(P) - 1)
    mo.note(o, "warmth", w0 + (w1 - w0) * u)
    bc.shade(o, True, 25)
    o["texel"] = 1.1
    return o


def antlers(M, rng):
    out = []
    for q in (-1, 1):
        s = lambda p, q=q: tuple(at(p[0] * q, p[1], p[2]))                                                             # noqa: E731
        L = np.array(ip.smooth([s(p) for p in BEAM], ip.fewer(18, 12)))
        t = np.linspace(0, 1, len(L))
        r = np.interp(t, [0, 0.05, 0.35, 0.8, 1.0], [0.047, 0.040, 0.034, 0.022, 0.002])
        out.append((shaft("beam", L, r, M["ice"], 0.05, 0.95, rng), "head"))
        for k, (u, pts, r0) in enumerate(TINES):
            a = np.array([np.interp(u, t, L[:, i]) for i in range(3)])
            T = np.array(ip.smooth([tuple(a), *[s(p) for p in pts]], ip.fewer(9, 6)))
            v = np.linspace(0, 1, len(T))
            out.append((shaft("tine", T, r0 * np.interp(v, [0, 0.12, 0.6, 1.0], [1.1, 1.0, 0.66, 0.04]), M["ice"], 0.05 + 0.85 * u, 1.0, rng), "head"))
            # splinters where it leaves the beam, and one or two riding on it
            w = unit(T[1] - T[0])
            out += [(x, "head") for x in mo.growth(rng, M["ice"], a, w + A(0.2 * q, 0, 0.6), 4, 0.105, 0.0125, 0.9, 0.15 + 0.6 * u)]
            c = T[len(T) // 2]
            out.append((mo.crystal(rng, c, unit(T[-1] - T[0]) + rng.normal(0, 0.45, 3), 0.095, 0.0115, M["ice"], 0.45), "head"))
        out += [(x, "head") for x in mo.growth(rng, M["ice"], at(0.054 * q, 0.004, 0.155), (0.35 * q, 0.10, 1.0), ip.fewer(9, 6), 0.125, 0.0165, 1.15, 0.05)]      # a ring of it at the root
        for u in np.linspace(0.25, 0.92, ip.fewer(9, 5)):       # rime growing on the upper side
            a = np.array([np.interp(u, t, L[:, i]) for i in range(3)])
            out.append((mo.crystal(rng, a, A(rng.uniform(-0.4, 0.4), rng.uniform(-0.2, 0.7), 1.0), 0.080 * rng.uniform(0.8, 1.3), 0.0105, M["ice"], 0.5), "head"))
    for o, _ in out:
        o["least"] = 0.6
    return out


# ---- what the king left on it -----------------------------------------------------------------------------------------------------------------------------
def regalia(M, f):
    """The cloth over its back, a collar of silver across the chest with the city's moon hanging from it."""
    out = []
    ys = np.linspace(-0.20, 0.66, 41)
    rows = []
    G = np.linspace(0, 1, 13) * math.radians(104)
    D = np.stack([np.sin(G), 0 * G, np.cos(G)], axis=1)
    for y in ys:                                              # the cloth's lie: round the barrel from the back, then straight down
        p, _ = sdf.cast(f, A(0, y, 1.56) + D * 0.7, -D, reach=0.7)
        rows.append(p + D * (0.020 + 0.010 * math.sin(y * 40 + 2) * (G > 0.9))[:, None])
    rows = np.array(rows)

    def at_(u, t, q=1):
        i = np.clip(u, 0, 1) * (len(ys) - 1)
        k = min(int(i), len(ys) - 2)
        R = rows[k] * (1 - (i - k)) + rows[k + 1] * (i - k)
        step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=1))])
        s = t * 0.93
        p = np.array([np.interp(s, step, R[:, j]) for j in range(3)])
        over = max(0.0, s - step[-1])
        p = p + A(0.05 * over + 0.016 * math.sin(u * 34) * min(1, over * 5) + 0.012, 0.03 * math.sin(u * 5) * over, -over)
        return tuple(p * A(q, 1, 1))
    for q, s in ((1, "L"), (-1, "R")):
        o = mo.ragged("caparison", lambda u, t, q=q: at_(1 - u if q > 0 else u, t, q), 44, 24, M["cloth"], M["lining"], 6, depth=0.34, seed=7 if q > 0 else 9, wall=0.007)      # (the good side out)
        o["least"] = 1.0
        names = []
        for k, u in enumerate(np.linspace(0.06, 0.94, 5)):
            names.append(f"capar{s}{k}")
            bc.spring(names[-1], [at_(u, t, q) for t in (0.42, 0.62, 0.82, 0.99)], "chest" if u < 0.3 else "spine" if u < 0.75 else "hips")
        out.append((o, "spring:" + ",".join(names)))
        # a silver band along its front edge and the ridge
        P = [np.array(at_(0.0, t, q)) + A(0.004 * q, -0.004, 0.006) for t in np.linspace(0.0, 0.42, 14)]
        o = fp.rope("hem", P, 0.0095, M["trim"], sides=6)
        be.lump(o, {k: v for k, v in bones_of().items() if k in ("chest", "spine")}, 0.06)
        out.append((o, "skinned"))
    P = [np.array(at_(u, 0.0)) + A(-0.012, 0, 0.008) for u in np.linspace(0, 1, 26)]
    o = fp.rope("spine cord", P, 0.012, M["trim"], sides=6)
    be.lump(o, {k: v for k, v in bones_of().items() if k in ("chest", "spine", "hips")}, 0.06)
    out.append((o, "skinned"))
    return out


def collar(M, f):
    """Plates of silver on a strap across the chest; the moon in the middle, three drops of light under it."""
    out = []
    a = np.linspace(-1, 1, 11) * math.radians(118)
    D = np.stack([np.sin(a), -np.cos(a), 0 * a], axis=1)
    C = np.stack([0 * a, 0 * a - 0.40, 1.62 - 0.16 * np.cos(a)], axis=1)
    line = np.array(ip.smooth([tuple(p) for p in sdf.cast(f, C + D * 0.9, -D, reach=0.9)[0] + D * 0.055], 48))
    o = fp.rope("strap", line, 0.014, M["leather"], sides=6)
    B = {k: v for k, v in bones_of().items() if k in ("chest", "neck")}
    be.lump(o, {"chest": B["chest"]}, 0.06)
    out.append((o, "skinned"))
    n = len(line)
    for k in range(3, n - 3, 4):
        if abs(k - n // 2) < 3:
            continue
        c, w = line[k], unit(line[k + 1] - line[k - 1])
        d = unit(c - A(0, -0.40, c[2]))
        up = np.cross(w, d) if np.cross(w, d)[2] > 0 else -np.cross(w, d)
        R = np.array([w, up, d])
        fld = lambda P, c=c, R=R: _shield((P - c) @ R.T, 0.036, 0.048, 0.007)                                                    # noqa: E731
        out.append((mo.piece("plate", boxed(fld, c - 0.075, c + 0.075), M["silver"], 260, 0.0068), "chest"))
        out.append((bc.ellipsoid("gem", tuple(c + d * 0.012), (0.010, 0.010, 0.010), M["gem"], 10, 8), "chest"))
    c = line[n // 2] + A(0, -0.012, -0.115)
    moon = lambda P: np.maximum(np.maximum(np.hypot(P[:, 0] - c[0], P[:, 2] - c[2]) - 0.100, 0.082 - np.hypot(P[:, 0] - c[0], P[:, 2] - c[2] - 0.038)), np.abs(P[:, 1] - c[1]) - 0.0085)            # noqa: E731
    out.append((mo.piece("pendant", boxed(moon, c - 0.12, c + 0.12), M["silver"], 1100, 0.0052, wear=0.006), "chest"))
    out.append((bc.ellipsoid("gem", tuple(c + A(0, -0.004, 0.012)), (0.026, 0.018, 0.034), M["gem"], 16, 12), "chest"))
    for q in (-1, 1):
        out.append((fp.rope("link", [line[n // 2 + 3 * q], c + A(0.064 * q, 0, 0.075)], 0.006, M["silver"], sides=6), "chest"))
    for x in (-0.055, 0.0, 0.055):
        z = c[2] - 0.095 - (0.012 if x == 0 else 0)
        out.append((fp.rope("link", [A(c[0] + x, c[1], z + 0.012), A(c[0] + x, c[1], z - 0.035)], 0.003, M["silver"], sides=5), "chest"))
        out.append((bc.ellipsoid("gem", (c[0] + x, c[1], z - 0.055), (0.0095, 0.0095, 0.019), M["gem"], 10, 8), "chest"))
    return out


def _shield(Q, w, h, d):
    """A small pointed shield in its own axes (across, up, out)."""
    x, y = np.abs(Q[:, 0]), Q[:, 1]
    edge = np.maximum(np.maximum(x - w, y - h * 0.62), (x / w + np.clip(-y, 0, None) / h - 1.0) * w * 0.7)
    dome = d * (1.4 - 0.8 * np.clip(x / w, 0, 1))
    return np.maximum(edge, np.maximum(Q[:, 2] - dome, -0.004 - Q[:, 2]))


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------------
Z = 0.165                                                      # how high the fetlock stands
STAND = dict(hip=(0, 0, -0.02), pel=(0, 0, 0), spn=(0, 0, 0), chs=(0, 0, 0), nk=(0, 0), hd=(8, 0, 0), jaw=0.0, ear=0.0, tail=0.0,
             FL=(0.170, -0.59, Z, 0, 0), FR=(-0.170, -0.53, Z, 0, 0), HL=(0.186, 0.76, Z, 0, 0), HR=(-0.186, 0.66, Z, 0, 0))


def solve(p, v):
    p.move("hips", v["hip"])
    p.turn("hips", *v["pel"])
    p.turn("spine", *v["spn"])
    p.turn("chest", *v["chs"])
    p.turn("neck", v["nk"][0], 0, v["nk"][1])
    p.turn("neck2", v["nk"][0], 0, v["nk"][1])
    p.face("head", *v["hd"])
    p.turn("jaw", v["jaw"])
    p.turn("tail", v["tail"])
    for s, q in (("L", 1), ("R", -1)):
        p.turn(f"ear.{s}", -0.4 * v["ear"], 0.3 * v["ear"] * q, 0.6 * v["ear"] * q)
    be.legs(p, v, HOCK, BALL, WR, PAW, hang=0.10, tall=0.72)


def idle_keys(arm):
    """Breathing; an ear, the head turning slowly, once a forehoof lifted and set down."""
    be.film(arm, STAND, [(1, {}), (25, dict(hip=(0.012, 0, -0.032), chs=(0.8, 0, 0), nk=(-1.5, 5), hd=(7, 12, 0), ear=8)), (49, dict(hip=(0, 0, -0.02), nk=(0, 1), hd=(9, 0, 0), tail=8.0)),
                         (62, dict(hip=(-0.014, 0, -0.026), nk=(1, -3), hd=(10, -8, 2), FL=(0.165, -0.61, Z + 0.10, 26, 18), ear=-5)), (73, dict(hip=(-0.012, 0, -0.032), chs=(0.8, 0, 0), nk=(-1, -5), hd=(8, -12, 2), ear=-6, tail=-6.0)), (97, {})], solve)


def walk_keys(arm):
    c = lambda t, a=0.0: math.cos(2 * math.pi * (t + a))                                                                                # noqa: E731
    gait(arm, solve, STAND, 41, 0.62, 0.34, 0.17, dict(HL=0.0, FL=0.78, HR=0.5, FR=0.28),
         lambda t: dict(hip=(0.016 * c(t, 0.2), 0, -0.050 + 0.012 * c(2 * t)), pel=(0, 2 * c(t, 0.2), 3 * c(t)), spn=(0, 0, -2.5 * c(t)), chs=(1.5 * c(2 * t, 0.3), -1.5 * c(t, 0.2), -3 * c(t)), nk=(2 + 2.5 * c(2 * t, 0.4), 1.5 * c(t)), hd=(9 + 2 * c(2 * t), 0, 0), tail=6 * c(2 * t)),
         x=0.150, hind=0.68, fore=-0.58, z=Z, heel=(40, 24), swing=(36, 78), toes=(22, 40))


def run_keys(arm):
    """A gallop, the crown held low and level in front."""
    c = lambda t, a=0.0: math.cos(2 * math.pi * (t + a))                                                                                # noqa: E731
    gait(arm, solve, STAND, 17, 0.34, 0.56, 0.30, dict(HL=0.0, HR=0.90, FL=0.48, FR=0.36),
         lambda t: dict(hip=(0, 0, -0.10 + 0.060 * c(t, 0.38)), pel=(-7 * c(t, 0.02), 0, 0), spn=(-6 * c(t, 0.04), 0, 0), chs=(8 * c(t, 0.08), 0, 0), nk=(20 + 5 * c(t, 0.15), 0), hd=(26 + 5 * c(t, 0.1), 0, 0), jaw=4.0, ear=30.0, tail=-46.0),
         lead=0.04, x=0.150, hind=0.70, fore=-0.60, z=Z, heel=(40, 26), swing=(44, 86), toes=(26, 46))


CROUCH = dict(hip=(0, 0.10, -0.30), pel=(3, 0, 0), chs=(4, 0, 0), nk=(12, 0), hd=(14, 0, 0), ear=26.0, FL=(0.20, -0.70, Z, 0, 0), FR=(-0.20, -0.62, Z, 0, 0), HL=(0.21, 0.68, Z, 12, 0), HR=(-0.21, 0.60, Z, 12, 0))
FLY = dict(hip=(0, 0, 0.10), pel=(-5, 0, 0), spn=(-4, 0, 0), chs=(-4, 0, 0), nk=(10, 0), hd=(16, 0, 0), jaw=8.0, ear=30.0, tail=-50.0, FL=(0.15, -1.02, 0.86, 96, 60), FR=(-0.15, -0.88, 0.74, 104, 66), HL=(0.18, 1.36, 0.66, 78, 40), HR=(-0.18, 1.26, 0.58, 82, 40))


def jump_keys(arm):
    """Down, away, forelegs folded, and down on the forefeet first (the game drives this clip by height: take-off 13, top 19, falling 26, touch-down 28)."""
    be.film(arm, STAND, [(1, {}), (8, CROUCH), (13, {**FLY, "pel": (-18, 0, 0)}), (19, {**FLY, "pel": (-3, 0, 0), "HL": (0.19, 0.86, 0.72, 60, 30), "HR": (-0.19, 0.78, 0.68, 60, 30)}),
                         (26, dict(hip=(0, 0, 0.0), pel=(12, 0, 0), chs=(4, 0, 0), nk=(4, 0), hd=(14, 0, 0), ear=16.0, FL=(0.18, -0.86, Z + 0.04, -8, -10), FR=(-0.18, -0.78, Z + 0.04, -8, -10), HL=(0.19, 0.92, 0.62, 60, 20), HR=(-0.19, 0.84, 0.58, 60, 20), tail=-30.0)),
                         (30, {**CROUCH}), (40, {})], solve)


def hit_keys(arm):
    be.film(arm, STAND, [(1, {}), (4, dict(hip=(0.03, 0.08, -0.08), pel=(-3, 0, 4), chs=(-3, 4, -5), nk=(-9, -9), hd=(-14, -24, 14), jaw=14.0, ear=40.0, tail=-20.0)),
                         (9, dict(hip=(0.02, 0.06, -0.12), nk=(-4, -7), hd=(-2, -16, 8), jaw=8.0, ear=30.0)), (20, {})], solve)


@bc.hit(16)
def wave_keys(arm):
    """The bell of the frost: chest out, the crown thrown back, and a long call into the sky."""
    call = dict(hip=(0, 0.05, -0.02), pel=(-7, 0, 0), chs=(-7, 0, 0), nk=(-10, 0), hd=(-34, 0, 0), jaw=20.0, ear=34.0, FL=(0.18, -0.58, Z, 0, 0), FR=(-0.18, -0.55, Z, 0, 0))
    be.film(arm, STAND, [(1, {}), (9, dict(hip=(0, 0.02, -0.12), chs=(5, 0, 0), nk=(16, 0), hd=(44, 0, 0), ear=20.0)), (16, call), (24, {**call, "hd": (-37, 5, 0), "nk": (-11, 2)}), (32, {**call, "hd": (-34, -5, 0), "nk": (-10, -2)}), (40, {**call, "jaw": 14.0}), (52, {})], solve)


@bc.hit(13)
def gore_keys(arm):
    """The crown swept low to one side and thrown up through whatever stands there."""
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(-0.03, 0.16, -0.20), pel=(2, 0, -4), chs=(8, 0, -12), nk=(24, -14), hd=(58, -34, -18), ear=26.0, FL=(0.24, -0.62, Z, 0, 0), FR=(-0.22, -0.48, Z, 0, 0))),
                         (10, dict(hip=(0.0, -0.02, -0.22), pel=(3, 0, 0), chs=(10, 0, -2), nk=(27, -2), hd=(56, -6, -4), ear=30.0, FL=(0.24, -0.72, Z, 0, 0), FR=(-0.22, -0.52, Z, 0, 0))),
                         (13, dict(hip=(0.03, -0.14, -0.06), pel=(-2, 0, 4), chs=(-2, 0, 10), nk=(6, 12), hd=(8, 26, 14), jaw=12.0, ear=34.0, FL=(0.24, -0.72, Z, 0, 0), FR=(-0.22, -0.52, Z, 6, 0))),
                         (17, dict(hip=(0.03, -0.10, -0.01), pel=(-4, 0, 4), chs=(-6, 0, 10), nk=(-6, 12), hd=(-22, 24, 12), jaw=8.0, ear=24.0, FL=(0.22, -0.68, Z, 0, 0), FR=(-0.22, -0.52, Z, 6, 0))), (29, {})], solve)


@bc.hit(12)
def kick_keys(arm):
    """Both hind feet, straight back."""
    be.film(arm, STAND, [(1, {}), (6, dict(hip=(0, -0.10, -0.16), pel=(6, 0, 0), chs=(4, 0, 0), nk=(14, 0), hd=(26, 14, 0), ear=30.0, HL=(0.18, 0.44, Z, 14, 0), HR=(-0.18, 0.38, Z, 14, 0), FL=(0.21, -0.56, Z, 0, 0), FR=(-0.21, -0.50, Z, 0, 0))),
                         (9, dict(hip=(0, -0.16, 0.10), pel=(24, 0, 0), chs=(4, 0, 0), nk=(20, 0), hd=(36, 0, 0), ear=34.0, HL=(0.18, 0.72, 0.92, 70, 30), HR=(-0.18, 0.66, 0.88, 70, 30), FL=(0.21, -0.54, Z, 0, 0), FR=(-0.21, -0.48, Z, 0, 0))),
                         (12, dict(hip=(0, -0.14, 0.14), pel=(28, 0, 0), chs=(2, 0, 0), nk=(20, 0), hd=(34, 0, 0), ear=34.0, tail=-40.0, HL=(0.19, 1.60, 1.36, 112, -10), HR=(-0.19, 1.56, 1.32, 112, -10), FL=(0.21, -0.54, Z, 0, 0), FR=(-0.21, -0.48, Z, 0, 0))),
                         (17, dict(hip=(0, -0.08, -0.06), pel=(12, 0, 0), nk=(12, 0), hd=(20, 0, 0), ear=20.0, HL=(0.19, 0.92, 0.50, 60, 20), HR=(-0.19, 0.84, 0.46, 60, 20))), (28, {})], solve)


@bc.hit(18)
def stomp_keys(arm):
    """Up on its hind legs, the crown against the sky, and down with both forehooves."""
    be.film(arm, STAND, [(1, {}), (5, dict(hip=(0, 0.08, -0.20), pel=(2, 0, 0), nk=(10, 0), hd=(20, 0, 0), ear=20.0, HL=(0.21, 0.64, Z, 8, 0), HR=(-0.21, 0.56, Z, 8, 0))),
                         (12, dict(hip=(0, 0.16, -0.12), pel=(-50, 0, 0), spn=(-3, 0, 0), chs=(-2, 0, 0), nk=(20, 0), hd=(2, 0, 0), jaw=16.0, ear=34.0, tail=30.0, FL=(0.17, -0.66, 2.02, 120, 60), FR=(-0.17, -0.44, 1.86, 128, 66), HL=(0.23, 0.62, Z, 6, 0), HR=(-0.23, 0.54, Z, 6, 0))),
                         (15, dict(hip=(0, 0.06, -0.10), pel=(-34, 0, 0), chs=(2, 0, 0), nk=(18, 0), hd=(12, 0, 0), jaw=16.0, ear=34.0, FL=(0.18, -0.96, 1.40, 40, 0), FR=(-0.18, -0.86, 1.34, 44, 0), HL=(0.23, 0.62, Z, 8, 0), HR=(-0.23, 0.54, Z, 8, 0))),
                         (18, dict(hip=(0, -0.06, -0.28), pel=(8, 0, 0), chs=(6, 0, 0), nk=(16, 0), hd=(28, 0, 0), ear=30.0, FL=(0.22, -0.80, Z, 0, 0), FR=(-0.22, -0.74, Z, 0, 0), HL=(0.22, 0.66, Z, 14, 0), HR=(-0.22, 0.58, Z, 14, 0))),
                         (23, dict(hip=(0, -0.04, -0.24), pel=(6, 0, 0), chs=(4, 0, 0), nk=(13, 0), hd=(22, 0, 0), ear=20.0, FL=(0.22, -0.80, Z, 0, 0), FR=(-0.22, -0.74, Z, 0, 0))), (35, {})], solve)


@bc.hit(15)
def cast_keys(arm):
    """The crown lowered at the hero and held there, alight (the game holds the middle)."""
    aim = dict(hip=(0, 0.10, -0.16), pel=(1, 0, 0), chs=(5, 0, 0), nk=(16, 0), hd=(44, 0, 0), ear=28.0, FL=(0.24, -0.66, Z, 0, 0), FR=(-0.24, -0.60, Z, 0, 0), HL=(0.23, 0.70, Z, 4, 0), HR=(-0.23, 0.62, Z, 4, 0))
    be.film(arm, STAND, [(1, {}), (8, dict(hip=(0, 0.04, -0.02), chs=(-4, 0, 0), nk=(-6, 0), hd=(-16, 0, 0), jaw=10.0, ear=24.0)), (15, aim), (23, {**aim, "nk": (16.5, 1.5), "hd": (45, 3, 0)}), (31, aim), (39, {**aim, "nk": (16.5, -1.5), "hd": (45, -3, 0)}), (47, aim), (60, {})], solve)


@bc.hit(12)
def paw_keys(arm):
    """Head down, one hoof tearing at the ground: it is about to charge."""
    low = dict(hip=(0, 0.10, -0.14), pel=(2, 0, 0), chs=(6, 0, 0), nk=(22, 0), hd=(42, 0, 0), ear=34.0, FR=(-0.21, -0.56, Z, 0, 0), HL=(0.21, 0.70, Z, 6, 0), HR=(-0.21, 0.58, Z, 6, 0))
    be.film(arm, STAND, [(1, {}), (6, {**low, "FL": (0.19, -0.92, 0.44, 30, 20)}), (12, {**low, "FL": (0.19, -0.40, Z + 0.02, 34, 20)}), (17, {**low, "FL": (0.19, -0.92, 0.42, 30, 20)}), (23, {**low, "FL": (0.19, -0.40, Z + 0.02, 34, 20)}), (28, {**low, "FL": (0.20, -0.66, Z, 0, 0)}), (33, {**low, "FL": (0.20, -0.66, Z, 0, 0)})], solve)


def daze_keys(arm):
    """It has run its crown into something solid."""
    low = dict(hip=(0.02, 0.10, -0.26), pel=(3, 3, 2), chs=(6, 3, 0), nk=(19, 6), hd=(38, 10, 14), jaw=10.0, ear=44.0, FL=(0.30, -0.66, Z, 0, 0), FR=(-0.26, -0.50, Z, 0, 0), HL=(0.26, 0.66, Z, 6, 0), HR=(-0.24, 0.56, Z, 6, 0))
    be.film(arm, STAND, [(1, dict(hip=(0, 0.14, -0.10), pel=(-3, 0, 0), chs=(-4, 0, 0), nk=(-8, 0), hd=(-6, 0, 10), jaw=16.0, ear=40.0)), (9, low), (21, {**low, "nk": (20, -5), "hd": (40, -10, -12), "hip": (-0.03, 0.10, -0.27)}), (33, {**low, "nk": (19, 4), "hd": (38, 8, 9)}),
                         (45, {**low, "nk": (18, -3), "hd": (34, -6, -6), "hip": (-0.02, 0.09, -0.24)}), (57, {**low, "nk": (12, 0), "hd": (24, 0, 0), "hip": (0, 0.05, -0.14)}), (69, {})], solve)


@bc.hit(12)
def fall_keys(arm):
    """Its forelegs go first; the crown strikes the ground, and it lies over on its side."""
    down = dict(hip=(0.10, 0.02, -1.13), pel=(0, 14, 4), spn=(0, 5, 0), chs=(4, 6, 3), nk=(30, 10), hd=(16, 14, 24), ear=30.0, FL=(0.32, -0.96, 0.130, 84, 40), FR=(-0.10, -1.06, 0.130, 84, 40), HL=(0.46, 0.16, 0.140, 78, 20), HR=(-0.18, 0.20, 0.140, 78, 20))
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0, 0.08, -0.06), pel=(-5, 0, 0), chs=(-6, 0, 0), nk=(-12, 6), hd=(-30, 10, 12), jaw=20.0, ear=40.0)),
                         (16, dict(hip=(0.03, -0.02, -0.36), pel=(12, 4, 2), chs=(8, 2, 2), nk=(16, 8), hd=(24, 10, 10), jaw=12.0, ear=36.0, FL=(0.24, -0.52, 0.13, 80, 40), FR=(-0.22, -0.46, 0.13, 80, 40), HL=(0.24, 0.70, Z, 10, 0), HR=(-0.22, 0.60, Z, 10, 0))),
                         (26, {**down, "hip": (0.10, 0.02, -1.02), "nk": (22, 9)}), (32, down), (48, {**down, "nk": (31, 10), "ear": 10.0})], solve)


def recipe_stag():
    J = rig()
    R = {"hips": (0.23, 0.26), "spine": (0.23, 0.26), "chest": (0.27, 0.34), "neck": 0.20, "shoulder": 0.11, "elbow": 0.07, "wrist": 0.045, "hip": 0.13, "knee": 0.085, "ankle": 0.042, "toe": 0.038}
    M = mats()
    moves = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Gore": gore_keys, "Combo2": kick_keys, "Combo3": stomp_keys, "Cast": cast_keys, "Paw": paw_keys, "Daze": daze_keys, "Fall": fall_keys}
    if os.environ.get("ONLY") == "head":                       # (while shaping it)
        return J, R, M, head(M), H, {"Idle": idle_keys}
    if os.environ.get("ONLY") == "cloth":
        return J, R, M, regalia(M, trunk()), H, {"Idle": idle_keys}
    P, side, f = body(M)
    P += head(M) + regalia(M, f) + collar(M, f)
    return J, R, M, P + side + mo.mirrored(side), H, moves
