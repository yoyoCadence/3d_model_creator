"""What lies in wait in the scenes: things of the place that bite (site/js/game/traps.js).

    clam    大硨磲   the drowned palace: a giant clam lying open on its hinge; bones valve.L, valve.R (they turn about x, the bind pose is
                     open), pearl
    geyser  熔岩泉   the magma altar: a cone of lava crusts round a throat (still, no bones)
    bell    梵鐘     the shrine above the clouds: a bronze bell in a small roofed frame of red lacquer; the bone `bell` hangs from the beam
                     and swings about x (one walks up to it along y)

Usage: blender -b --factory-startup -P blender/build_traps.py -- --char clam --out assets/level/clam.glb --tex 1024 --color 2048
"""
from __future__ import annotations

import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import beast_parts as be  # noqa: E402
import build_character as bc  # noqa: E402
import build_monsters  # noqa: E402,F401  (its STYLE)
import forge_parts as fo  # noqa: E402
import ink_parts as ip  # noqa: E402
import monster_parts as mo  # noqa: E402
import sdf  # noqa: E402
from build_character import make_mat, mirror_joints  # noqa: E402

A = lambda *v: np.array(v, dtype=float)                       # noqa: E731
R0 = {k: 0.05 for k in ("hips", "spine", "chest", "neck", "shoulder", "elbow", "wrist", "hip", "knee", "ankle", "toe")}


def stump():
    """The shared skeleton, folded up small in the middle: only `hips` carries anything."""
    z = lambda k: (0, 0, 0.02 + 0.02 * k)                      # noqa: E731
    return mirror_joints({"hips": z(0), "spine": z(1), "chest": z(2), "neck": z(3), "head": z(4), "head_top": z(5),
                          "shoulder.L": (0.02, 0, 0.06), "elbow.L": (0.04, 0, 0.06), "wrist.L": (0.06, 0, 0.06), "hand_end.L": (0.08, 0, 0.06),
                          "hip.L": (0.02, 0, 0.02), "knee.L": (0.02, 0, 0.015), "ankle.L": (0.02, 0, 0.01), "toe.L": (0.02, -0.02, 0.005)})


# ---- the giant clam -----------------------------------------------------------------------------------------------------------------------------
OPEN = math.radians(56)                                       # how far each valve leans out in the bind pose
SPAN = 1.18                                                   # half the fan's angle
RIBS = 5
HINGE = A(0, 0, 0.045)


def lip(u):
    """The rim of a closed valve at u (-1 .. 1 along it), seen from the side: x, z; and the wave of its folds."""
    a = u * SPAN
    w = np.cos(math.pi * RIBS * u)
    fall = np.clip(1.0 - np.abs(u) ** 4, 0, 1)
    x = 1.04 * np.sin(a) / math.sin(SPAN)
    z = 0.03 + 0.86 * np.maximum(np.cos(u * math.pi / 2), 0) ** 0.72 + 0.045 * w * fall
    return x, z, w * fall


def shell_at(u, v, s, deep=0.0):
    """A valve, closed: v from the beak at the hinge (0) to the rim (1); s = +1 / -1 its side; deep: that far in from the outside."""
    x, z, w = lip(u)
    g = v ** 0.86
    round_ = np.sin(np.pi * np.clip(0.06 + 0.90 * v, 0, 1)) ** 0.75
    belly = 0.32 * round_ * np.cos(u * 1.30) ** 0.55
    fold = 0.085 * v ** 1.4 * w * s                           # (the folds of the two interlock: the wave goes the same way on both)
    y = belly + fold + 0.012
    scale = 0.0                                               # leaf-like scales on the crests, in rows, each standing off its lower edge
    crest = sdf.step(w * s, 0.15, 0.95)
    k = (v - 0.30) * 7.2
    scale = np.where(v > 0.30, 0.058 * crest * (k - np.floor(k)) ** 2.4 * sdf.step(v, 0.30, 0.55), 0)
    y = y + (scale if deep == 0 else 0) - deep
    y = y * sdf.step(np.abs(u), 1.03, 0.80) if deep >= 0 else y                 # (they meet in a point at both ends)
    return np.stack([x * g * (1 + 0.02 * w), s * np.maximum(y, 0.004), z * g + 0.0], axis=-1)


def opened(P, s, a=OPEN):
    """Turned about the hinge."""
    c, q = math.cos(a), math.sin(a) * s
    P = np.asarray(P, dtype=float)
    return np.stack([P[..., 0], P[..., 1] * c + P[..., 2] * q, -P[..., 1] * q + P[..., 2] * c], axis=-1) + HINGE


def clam_mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=0.9, **{"noise": 0.05, "noise_scale": 3, **k})              # noqa: E731
    M = dict(chalk=m("chalk", "#D9CDB8", 0.82, bump="stone", bump_strength=0.45), mantle=m("mantle", "#1D3F8C", 0.34),
             flesh=m("flesh", "#28306E", 0.36), pearl=m("pearl", "#F6EFEA", 0.12, noise=0.0), coral=m("coral", "#D8545E", 0.72, bump="stone", bump_strength=0.5), weed=m("weed", "#3F6A3A", 0.6))
    p = mo.Paint(M["chalk"])                                  # chalk, stained by what grows on it; pink where the scales are new
    v, w = p.attr("grown"), p.attr("crest")
    p.lay(p.mul(p.step(p.noise(3.2, 5), 0.42, 0.66), 0.55), "#A9987C")
    p.lay(p.mul(p.step(p.math("SINE", p.add(p.mul(v, 95.0), p.mul(p.noise(5, 3), 5.0))), 0.35, 0.95), 0.35), "#8E7A62")                # growth lines
    p.lay(p.mul(p.step(w, 0.45, 1.0), 0.50), "#F2D6C2")
    p.lay(p.mul(p.step(p.add(v, p.mul(p.noise(9, 4), 0.25)), 0.98, 1.12), 0.55), "#E9A58E")
    p.lay(p.mul(p.step(p.add(p.inv(w), p.mul(p.noise(7, 5), 0.9)), 1.05, 1.45), 0.65), "#55604A")                                        # algae in the furrows
    p.lay(p.mul(p.step(p.noise(13, 4), 0.62, 0.74), 0.55), "#A65A78")                                                                    # crusts of pink algae
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.8), 0.6), "#4A4036")
    p.relief(p.add(p.math("SINE", p.add(p.mul(v, 95.0), p.mul(p.noise(5, 3), 5.0))), p.noise(26, 4)), 0.45, 0.006)
    # the mantle: deep violet where it leaves the shell, electric blue and green to a rim of gold; eyespots in rows, and veins of light
    p = mo.Paint(M["mantle"])
    q = p.add(p.attr("out"), p.mul(p.math("SUBTRACT", p.noise(6, 4), 0.5), 0.30))
    p.ch["color"] = p.ramp(q, (0.0, "#1B1440"), (0.28, "#1C2F8E"), (0.52, "#1277B4"), (0.72, "#19B3A2"), (0.88, "#B8B04A"), (1.0, "#4A2E18"))
    p.nt.links.new(p.ch["color"], p.nt.nodes["Principled BSDF"].inputs["Base Color"])
    net = p.cracks(13.0, 0.16)
    p.lay(p.mul(p.step(net, 0.075, 0.02), 0.62), "#0D1038")
    p.lay(p.mul(p.step(p.noise(30, 3), 0.56, 0.70), 0.55), "#6FE3D2")
    v = p.node("TexVoronoi", Vector=p.tc, Scale=15.0, Randomness=0.85)
    band = p.mul(p.step(q, 0.42, 0.55), p.step(q, 0.92, 0.80))
    d = v.outputs["Distance"]
    p.lay(p.mul(p.step(d, 0.30, 0.22), band), "#0B1238")
    p.glow(p.mul(p.mul(p.step(d, 0.20, 0.10), band), 0.85), "#4FF2E4")
    p.glow(p.mul(p.mul(p.step(net, 0.030, 0.008), p.step(q, 0.15, 0.45)), p.mul(p.step(q, 0.95, 0.70), 0.42)), "#2B8CFF", dark=False)
    p.glow(p.mul(p.step(p.math("ABSOLUTE", p.math("SUBTRACT", p.attr("out"), 0.90)), 0.045, 0.01), 0.45), "#FFD66B", dark=False)
    p.relief(p.add(p.noise(24, 4), p.mul(p.step(net, 0.0, 0.10), 0.6)), 0.5, 0.008)
    p = mo.Paint(M["flesh"])
    p.lay(p.mul(p.step(p.noise(5, 5), 0.40, 0.65), 0.75), "#5B2A78")
    p.lay(p.mul(p.step(p.noise(18, 4), 0.55, 0.70), 0.55), "#2E7FC0")
    p.lay(p.mul(p.step(p.attr("pit"), 0.05, 0.6), 0.85), "#100A28")
    p.glow(p.mul(p.step(p.cracks(9.0, 0.2), 0.030, 0.006), 0.30), "#4AA8FF", dark=False)
    p.relief(p.noise(20, 5), 0.5, 0.010)
    p = mo.Paint(M["pearl"])
    p.lay(0.8, p.ramp(p.add(p.noise(7, 2), p.mul(p.up(), 0.12)), (0.35, "#F6DDE0"), (0.50, "#FBF6EE"), (0.65, "#D9E9F2")))
    p.glow(0.20, "#FFF2E2", dark=False)
    return M


def faced(o, way):
    """A sheet with its faces turned to point along way(P)."""
    P = sdf.points(o)
    me = o.data
    c = np.array([P[list(f.vertices)].mean(0) for f in me.polygons])
    n = np.array([f.normal[:] for f in me.polygons])
    if ((n * way(c)).sum(1) * np.array([f.area for f in me.polygons])).sum() < 0:
        me.flip_normals()
    return o


def valve(M, s):
    n, k = ip.fewer(86, 40), ip.fewer(40, 22)
    u, v = np.linspace(-1, 1, n + 1), np.linspace(0, 1, k + 1) ** 0.9
    U, V = np.meshgrid(u, v)
    out = shell_at(U, V, s)
    out[..., 1] += s * 0.016 * V ** 4
    mid = opened(A(0, 0.10 * s, 0.35), s)
    o = ip.grid_mesh(f"valve{s}", opened(out, s).tolist(), M["chalk"])
    mo.note(o, "grown", V.ravel())
    mo.note(o, "crest", np.clip(0.5 + 0.5 * lip(U)[2] * s, 0, 1).ravel())
    mo.note(o, "pit", np.clip(1.2 - V * 3, 0, 1).ravel())
    return faced(o, lambda P: P - mid), f"valve.{'L' if s > 0 else 'R'}"


def mantle(M, s):
    """The ruffled lip of flesh: out of the shell, over its rim and down outside."""
    n, k = ip.fewer(190, 84), ip.fewer(18, 9)
    u, q = np.linspace(-1.0, 1.0, n + 1), np.linspace(0, 1, k + 1)
    U, Q = np.meshgrid(u, q)
    side = sdf.step(np.abs(U), 1.0, 0.62)
    ruff = (np.sin(U * 41 + 1.7 * np.sin(U * 9) + s) + 0.6 * np.sin(U * 67 + 2.0 + s)) * Q ** 1.6
    a = np.clip(Q / 0.66, 0, 1)                               # up the inside, a finger thick off the lining ...
    P = shell_at(U, 0.10 + 0.90 * a, s, 1e-6)
    off = 0.016 + 0.05 * (1 - a) ** 0.6 * np.cos(U * 1.4) + (0.052 + 0.030 * np.sin(np.pi * a)) * (0.25 + 0.75 * side)
    P[..., 1] = s * (np.abs(P[..., 1]) - off)
    over = np.clip((Q - 0.66) / 0.34, 0, 1)                   # ... over the rim, and down outside
    P[..., 2] += (0.040 * sdf.step(a, 0.55, 1.0) + 0.045 * np.sin(over * math.pi * 0.9) - 0.092 * over ** 1.7 + 0.016 * ruff) * side
    P[..., 1] += s * (0.175 * over ** 0.8 + (0.022 - 0.010 * over) * ruff) * side
    P[..., 0] += 0.018 * np.cos(U * 47 + s) * Q ** 1.5 * side + 0.05 * over * U
    o = ip.grid_mesh(f"mantle{s}", opened(P, s).tolist(), M["mantle"])
    mo.note(o, "out", Q.ravel())
    faced(o, lambda P: P * 0 + A(0, -0.4 * s, 1.0))
    m = bc.solidify(o, 0.010)
    m.offset = -1
    bc.apply_modifiers(o)
    return o, f"valve.{'L' if s > 0 else 'R'}"


def body_of_clam(M):
    """What lies between the valves: a cushion with two breathing holes, and the pearl's cup."""
    h = sdf.egg((0, 0, 0.150), (0.86, 0.46, 0.185))
    ridge = lambda P: h(P) - 0.020 * np.sin(P[:, 0] * 19 + 2 * np.sin(P[:, 1] * 9)) * np.clip(np.abs(P[:, 1]) * 4, 0, 1)                    # noqa: E731
    f = sdf.blend(0.06, ridge, *[sdf.tube([(x + r * math.cos(a), r * 0.62 * math.sin(a), 0.335, 0.030) for a in np.linspace(0, 2 * math.pi, 13)]) for x, r in ((-0.36, 0.085), (0.38, 0.115))],
                  sdf.tube([(0.150 * math.cos(a), 0.135 * math.sin(a), 0.338, 0.036) for a in np.linspace(0, 2 * math.pi, 15)]))
    f = sdf.carve(f, sdf.egg((-0.36, 0, 0.36), (0.060, 0.034, 0.10)), 0.02)
    f = sdf.carve(f, sdf.egg((0.38, 0, 0.36), (0.088, 0.048, 0.10)), 0.02)
    f = sdf.carve(f, sdf.ball((0, 0, 0.40), 0.115), 0.02)
    o = mo.piece("cushion", f, M["flesh"], tris=5200, step=0.014, box=(A(-0.94, -0.54, -0.07), A(0.94, 0.54, 0.46)), rounds=3)
    P = sdf.points(o)
    a = np.clip(np.abs(P[:, 1]) / 0.46, 0, 1) ** 1.5 * 0.85
    sdf.skin(o, {"hips": 1 - a, "valve.L": np.where(P[:, 1] > 0, a, 0), "valve.R": np.where(P[:, 1] < 0, a, 0)})
    out = [(o, "skinned")]
    f = sdf.ball((0, 0, 0.415), 0.105)
    hinge = sdf.tube([(-1.09, 0, 0.022, 0.022), (-0.85, 0, 0.030, 0.050), (0.85, 0, 0.030, 0.050), (1.09, 0, 0.022, 0.022)])     # the band that holds the two together
    out.append((mo.piece("hinge", hinge, M["flesh"], tris=260, step=0.014, box=(A(-1.14, -0.08, -0.05), A(1.14, 0.08, 0.11))), "hips"))
    out.append((mo.piece("pearl", f, M["pearl"], tris=900, step=0.012, box=(A(-0.13, -0.13, 0.28), A(0.13, 0.13, 0.55))), "pearl"))
    return out


def crust_of_clam(M):
    """Guests: barnacles, a sprig of coral, a tuft of weed."""
    rng, out = np.random.default_rng(5), []
    for s in (1, -1):
        for _ in range(9 if s > 0 else 6):
            u, v = rng.uniform(-0.8, 0.8), rng.uniform(0.35, 0.78)
            c = opened(shell_at(A(u), A(v), s)[0], s)
            e = opened(shell_at(A(u + 0.01), A(v), s)[0], s) - c
            g = opened(shell_at(A(u), A(v + 0.01), s)[0], s) - c
            n = np.cross(e, g) * -s
            n = n / np.linalg.norm(n)
            n = n if n[2] * 0 + (n @ (c - opened(A(0, 0, 0.45), s))) > 0 else -n
            r = rng.uniform(0.022, 0.042)
            f = sdf.carve(sdf.cone(c - n * 0.01, c + n * r * 1.1, r, r * 0.55), sdf.cone(c + n * r * 0.5, c + n * r * 1.6, r * 0.18, r * 0.36), 0.006)
            f = (lambda f, c, n: lambda P: np.maximum(f(P), -(P - c) @ n - 0.012))(f, c, n)                 # (nothing of it comes out inside)
            f.centre, f.reach = c + n * r * 0.5, r * 1.7
            out.append((mo.piece("barnacle", f, M["chalk"], tris=130, step=0.0075), f"valve.{'L' if s > 0 else 'R'}"))
            mo.note(out[-1][0], "grown", 0.4)
            mo.note(out[-1][0], "crest", 0.6)
    for x, s, big in ((-1.13, 1, 1.0), (1.12, -1, 0.75)):      # corals beside the hinge
        at = A(x, 0.10 * s, 0.0)
        limbs = []
        for k in range(6):
            a, t = rng.uniform(-1.0, 1.0), rng.uniform(0.16, 0.34) * big
            e = at + A(math.sin(a) * t * 0.7, s * rng.uniform(0.05, 0.16), t)
            limbs.append(sdf.tube([(*at, 0.036 * big), (*((at + e) / 2 + A(0, s * 0.02, 0)), 0.026 * big), (*e, 0.019 * big)]))
            e2 = (at + e) / 2 + A(math.sin(a + 0.9) * t * 0.35, s * 0.04, t * 0.42)
            limbs.append(sdf.tube([(*((at + e) / 2), 0.022 * big), (*e2, 0.016 * big)]))
        f = sdf.blend(0.03, *limbs)
        out.append((mo.piece("coral", f, M["coral"], tris=1100, step=0.012, box=(at - A(0.36, 0.30, 0.06), at + A(0.36, 0.30, 0.42))), "hips"))
    return out


def recipe_clam():
    bc.STYLE["origin"] = True
    bc.STYLE["own_clips"] = True
    J = stump()
    be.rig([([f"valve.{n}"], [HINGE + A(0, 0.02 * q, 0), HINGE + A(0, 0.02 * q + 0.4 * math.sin(OPEN) * q, 0.4 * math.cos(OPEN))], "hips") for n, q in (("L", 1), ("R", -1))]
           + [(["pearl"], [A(0, 0, 0.415), A(0, 0, 0.55)], "hips")])
    M = clam_mats()
    P = body_of_clam(M)
    for s in (1, -1):
        P += [valve(M, s), mantle(M, s)]
    return J, R0, M, P + crust_of_clam(M), 0.9, {"Idle": lambda arm: [bc.key_rot(arm.pose.bones["hips"], f, 0) for f in (1, 24)]}


# ---- the throat of the fire --------------------------------------------------------------------------------------------------------------------------
THROAT = 0.40                                                 # its radius at the rim


def geyser_mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=0.7, **{"noise": 0.08, "noise_scale": 4, **k})              # noqa: E731
    M = dict(crust=m("crust", "#3B3133", 0.86, bump="stone", bump_strength=0.8), glass=m("glass", "#241E28", 0.16, noise=0.03), throat=m("throat", "#FF9A3A", 0.5, noise=0.0, emit_strength=1.7),
             sulphur=m("sulphur", "#B79A3E", 0.85, bump="stone", bump_strength=0.9))
    p = mo.weathered(M["crust"], "#8A7B72", "#1B1517", None, soot="#120D0E", most=0.9)
    hot = p.attr("warmth")
    ropes = p.math("SINE", p.add(p.mul(p.attr("ring"), 82.0), p.add(p.mul(p.noise(2.6, 4), 26.0), p.mul(p.noise(11.0, 3), 5.0))))                      # the skin of slow lava: ropes, bent downhill
    p.lay(p.mul(p.mul(p.step(ropes, 0.1, 0.9), p.step(p.noise(3.7, 3), 0.40, 0.60)), 0.30), "#75655F")
    p.lay(p.mul(p.step(p.add(hot, p.mul(p.noise(6, 5), 0.7)), 0.95, 1.30), 0.75), "#6E2A16")                      # rust round the rim
    p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(7, 5), 1.0)), 1.48, 1.68), 0.42), "#A98F4C")                   # and sulphur
    mo.embers(p, 5.2, 0.055, where=p.add(-0.05, p.mul(hot, 1.05)), hot="#FF5A10", core="#FFC25A")
    p.glow(p.mul(p.step(hot, 0.70, 1.0), 0.65), "#FF5A14", dark=False)
    p.relief(p.add(p.mul(ropes, 0.55), p.noise(18, 5)), 0.6, 0.014)
    p = mo.Paint(M["throat"])
    p.glow(1.0, p.ramp(p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(9, 4), 0.5), 0.5)), (0.0, "#8A1C04"), (0.40, "#F0560E"), (0.75, "#FFA63A"), (1.0, "#FFE9B0")), dark=False)
    p.lay(p.mul(p.step(p.noise(8, 5, 0.7), 0.52, 0.62), 0.9), "#1B1113")
    p = mo.Paint(M["glass"])
    p.lay(p.mul(p.step(p.attr("warmth"), 0.0, 0.5), 0.5), "#40333A")
    p.glow(p.mul(p.step(p.inv(p.attr("warmth")), 0.62, 1.0), 0.8), "#FF5A14", dark=False)
    return M


def cone_of_crusts(M):
    """Layer on layer of what spilled over the rim and set: tongues that run down and out, the throat open in the middle."""
    rng = np.random.default_rng(12)
    tongues = []
    for ring, (n, r1, z0, fat) in enumerate(((9, 1.30, 0.17, 0.15), (8, 1.02, 0.30, 0.13), (7, 0.76, 0.43, 0.105))):
        for k in range(n):
            a = 2 * math.pi * (k + rng.uniform(-0.28, 0.28) + 0.5 * ring) / n
            R, b = r1 * rng.uniform(0.80, 1.10), rng.uniform(-0.35, 0.35)
            line = []
            for t in np.linspace(0, 1, 5):
                rr = THROAT + 0.08 + (R - THROAT - 0.08) * t
                line.append((rr * math.cos(a + b * t * t), rr * math.sin(a + b * t * t), z0 * (1 - t ** 1.5) + 0.018 - 0.05 * t, fat * (0.85 + 0.40 * math.sin(math.pi * min(1, t * 1.1)))))
            tongues.append(sdf.tube(line))
    seg = [(THROAT + 0.075) * A(math.cos(a), math.sin(a), 0) + A(0, 0, 0.47 + 0.035 * math.sin(3 * a + 1) + 0.025 * math.sin(7 * a)) for a in np.linspace(0, 2 * math.pi, 25)]
    rim = sdf.tube([(*p, 0.085 + 0.018 * math.sin(5 * i)) for i, p in enumerate(seg)])
    base = lambda P: np.maximum(P[:, 2] - 0.44 * np.clip(1.28 - np.hypot(P[:, 0], P[:, 1]), 0, 0.9), np.hypot(P[:, 0], P[:, 1]) - 1.30) * 0.70    # noqa: E731
    f = sdf.blend(0.045, *tongues)
    f = sdf.blend(0.06, f, base, rim)
    wob = lambda P: f(P) - 0.014 * np.sin(P[:, 0] * 13 + 3 * np.sin(P[:, 1] * 7)) * np.sin(P[:, 1] * 15 + P[:, 2] * 9)                 # noqa: E731
    g = sdf.carve(wob, sdf.cone((0, 0, -0.12), (0, 0, 0.70), THROAT * 0.66, THROAT * 1.10), 0.05)
    heat = lambda P: np.clip(1.25 - np.maximum(np.hypot(P[:, 0], P[:, 1]) - THROAT, 0) / 0.42, 0, 1) * np.clip(1.0 - np.maximum(P[:, 2] - 0.42, 0) * 3, 0.4, 1)   # noqa: E731
    o = mo.piece("cone", g, M["crust"], tris=9000, step=0.022, heat=heat, box=(A(-1.6, -1.6, -0.06), A(1.6, 1.6, 0.70)), rounds=3, wear=0.03, keep=lambda C: C[:, 2] > -0.045)
    P = sdf.points(o)
    mo.note(o, "ring", np.hypot(P[:, 0], P[:, 1]) - 0.6 * P[:, 2])
    out = [(o, "hips")]
    disc = [[(r * math.cos(a), r * math.sin(a), 0.10 + 0.05 * (1 - (r / 0.40) ** 2) + 0.012 * math.sin(5 * a + r * 30)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)] for r in (0.001, 0.09, 0.19, 0.30, 0.42)]
    o = faced(ip.grid_mesh("pool", disc, M["throat"], closed=True), lambda P: P * 0 + A(0, 0, 1))
    mo.note(o, "warmth", np.repeat([1.0, 0.95, 0.75, 0.45, 0.15], 28))
    out.append((o, "hips"))
    for k in range(9):                                        # splinters of black glass pushed up through it
        a, r = rng.uniform(0, 6.28), rng.uniform(0.62, 1.12)
        way = A(math.cos(a) * 0.65, math.sin(a) * 0.65, 1.0)
        c = A(r * math.cos(a), r * math.sin(a), 0.44 * max(0, 1.20 - r) - 0.02)
        out.append((mo.crystal(rng, c, way / np.linalg.norm(way), rng.uniform(0.20, 0.42), rng.uniform(0.035, 0.065), M["glass"]), "hips"))
    return out


def recipe_geyser():
    bc.STYLE["origin"] = True
    bc.STYLE["still"] = True
    M = geyser_mats()
    return stump(), R0, M, cone_of_crusts(M), 0.7, {"Idle": lambda arm: None}


# ---- the temple bell -----------------------------------------------------------------------------------------------------------------------------------
HANG = 1.735                                                  # where its loop goes round the beam
MOUTH = 0.70                                                  # height of its rim


def bell_mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=1.4, **{"noise": 0.05, "noise_scale": 4, **k})              # noqa: E731
    M = dict(stone=m("stone", "#B9B4A8", 0.86, bump="stone", bump_strength=0.55), red=m("red", "#A8200F", 0.36), brass=m("brass", "#E0A63C", 0.30, metal=0.9), bronze=m("bronze", "#7A5C36", 0.42, metal=0.80),
             tile=m("tile", "#47616C", 0.42, bump="stone", bump_strength=0.18), white=m("white", "#EFE8DA", 0.85), rope=m("rope", "#D9BE84", 0.92, bump="strand", bump_strength=0.6), dark=m("dark", "#2B1D16", 0.75, metal=0.3))
    mo.weathered(M["stone"], "#E4DFD2", "#6E6B66", moss=("#5C7040", "#7A8C50"), most=0.55)
    p = mo.Paint(M["bronze"])                                 # brown where hands and weather polish it, blue-green where the rain stands and runs
    run = p.noise(1.0, 4, 0.6, at=p.stretch((15, 15, 1.7)))
    p.lay(p.mul(p.step(p.noise(6.5, 5), 0.42, 0.68), 0.55), "#4C3722", 0.5)
    p.lay(p.mul(p.step(p.add(run, p.mul(p.noise(9, 5), 0.55)), 0.84, 1.00), 0.72), "#5F9C86", 0.72)
    p.lay(p.mul(p.step(p.add(p.attr("pit"), p.mul(p.noise(11, 4), 0.95)), 1.02, 1.36), 0.85), "#4F8C7C", 0.78)
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(20, 3), 0.35)), 0.72, 1.05), 0.85), "#D8A95A", 0.28)
    p.relief(p.noise(28, 4), 0.35, 0.004)
    p = mo.Paint(M["red"])                                    # lacquer: darker below, rubbed through along the edges, a little rain-worn
    p.lay(p.mul(p.step(p.noise(4.0, 4), 0.45, 0.70), 0.35), "#7E130C")
    p.lay(p.mul(p.step(p.add(p.height(), p.mul(p.noise(9, 5), 0.22)), 0.34, 0.12), 0.55), "#5A120C", 0.6)
    p.lay(p.mul(p.step(p.noise(1.0, 3, 0.6, at=p.stretch((42, 42, 5))), 0.64, 0.74), 0.40), "#D9482A", 0.45)
    p = mo.Paint(M["tile"])
    p.lay(p.mul(p.step(p.noise(5.0, 5), 0.45, 0.68), 0.55), "#30434C")
    p.lay(p.mul(p.step(p.noise(12, 4), 0.58, 0.72), 0.50), "#728C94")
    p.lay(p.mul(p.step(p.add(p.up(), p.mul(p.noise(7, 6, 0.7), 1.6)), 1.78, 2.02), 0.4), "#5E7046", 0.95)
    p = mo.Paint(M["rope"])
    p.lay(p.mul(p.step(p.noise(30, 3), 0.45, 0.65), 0.4), "#A98A52")
    return M


def post(name, a, b, half, mat, bevel=0.012):
    """A squared beam from a to b; half: half its width and depth (or one pair for each end)."""
    a, b = A(*a), A(*b)
    d = (b - a) / np.linalg.norm(b - a)
    s = np.cross(d, (0, 1, 0) if abs(d[1]) < 0.9 else (1, 0, 0))
    s /= np.linalg.norm(s)
    u = np.cross(s, d)
    h0, h1 = half if np.ndim(half[0]) else (half, half)
    q = lambda w, h, e: [(w - e, h), (w, h - e), (w, -h + e), (w - e, -h), (-w + e, -h), (-w, -h + e), (-w, h - e), (-w + e, h)]             # noqa: E731
    L = np.linalg.norm(b - a)
    rows = [[a + d * t + s * x + u * y for x, y in q(w - i, h - i, bevel * 0.7)]
            for t, (w, h), i in ((0, h0, bevel), (bevel, h0, 0), (L - bevel, h1, 0), (L, h1, bevel))]
    o = ip.grid_mesh(name, rows, mat, closed=True)
    caps(o)
    bc.shade(o, True, 30)
    return o


def caps(o):
    """Close whatever is open, and turn every face outwards."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def turned(name, prof, at, mat, n=24, wave=None, smooth=40):
    """A turned piece round the upright through at: [(r, z)]."""
    n = ip.fewer(n, 10)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rows = []
    for r, z in prof:
        q = np.full(n, float(r)) if wave is None else wave(a, r, z)
        rows.append(np.stack([at[0] + q * np.cos(a), at[1] + q * np.sin(a), np.full(n, at[2] + z)], 1).tolist())
    o = ip.grid_mesh(name, rows, mat, closed=True)
    caps(o)
    bc.shade(o, True, smooth)
    return o


def side_of_bell(h):
    """Its radius at h above the rim (the wall outside, up to the shoulder)."""
    return np.interp(h, [0, 0.04, 0.10, 0.30, 0.55, 0.72, 0.80, 0.86], [0.352, 0.350, 0.332, 0.312, 0.300, 0.288, 0.268, 0.222])


def the_bell(M):
    out, bronze = [], M["bronze"]
    hs = np.unique(np.concatenate([np.linspace(0, 0.86, 26), *[(c - 0.026, c - 0.018, c + 0.018, c + 0.026) for c in (0.155, 0.335, 0.60)]]))
    band = lambda h: sum(0.011 * np.clip((0.026 - abs(h - c)) / 0.008, 0, 1) for c in (0.155, 0.335, 0.60))                                      # noqa: E731
    n = ip.fewer(96, 48)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    # four upright belts between which the studs stand; the lower two of the cross are where it is struck
    off = np.abs(np.mod(a + np.pi / 4, np.pi / 2) - np.pi / 4)
    rows, edge, pit = [], [], []
    for h in hs:
        up = 0.009 * np.clip((0.115 - off) / 0.022, 0, 1) * (0.155 < h < 0.70)
        r = side_of_bell(h) + np.maximum(band(h), up) + (0.016 * math.exp(-((h - 0.025) / 0.02) ** 2))
        rows.append(np.stack([r * np.cos(a), r * np.sin(a), np.full(n, MOUTH + h)], 1))
        lift = np.maximum(band(h), up) / 0.011
        edge.append(np.where((lift > 0.05), 0.55, 0.05) * np.ones(n))
        pit.append(np.clip(0.75 - lift, 0, 1) * np.ones(n) * (0.4 if h < 0.13 else 0.75))
    for r, h in ((0.15, 0.905), (0.07, 0.925), (0.002, 0.93)):
        rows.append(np.stack([r * np.cos(a), r * np.sin(a), np.full(n, MOUTH + h)], 1)); edge.append(np.full(n, 0.2)); pit.append(np.full(n, 0.6))
    for r, h in ((0.322, -0.006), (0.300, 0.02), (0.272, 0.35), (0.245, 0.74), (0.10, 0.84), (0.002, 0.85)):      # and up again inside
        rows.insert(0, np.stack([r * np.cos(a), r * np.sin(a), np.full(n, MOUTH + h)], 1)); edge.insert(0, np.full(n, 0.0)); pit.insert(0, np.full(n, 0.9))
    o = ip.grid_mesh("bell_body", [x.tolist() for x in rows], bronze, closed=True)
    caps(o)
    bc.shade(o, True, 38)
    mo.note(o, "edge", np.concatenate(edge)); mo.note(o, "pit", np.concatenate(pit))
    out.append(o)
    for k in range(4):                                        # the studs, four rows of four in each quarter
        for i in range(4):
            for j in range(3):
                w = math.pi / 4 + k * math.pi / 2 + (i - 1.5) * 0.262
                h = 0.645 + 0.052 * j - 0.0
                if h > 0.76:
                    continue
                r = side_of_bell(h)
                q = fo.stud("nipple", (r * math.cos(w), r * math.sin(w), MOUTH + h), 0.0155, bronze, (math.cos(w), math.sin(w), 0.12), 1.7)
                mo.note(q, "edge", 0.75); mo.note(q, "pit", 0.0)
                out.append(q)
    for s in (-1, 1):                                         # the lotus it is struck on, before and behind
        y, z = s * (side_of_bell(0.245) + 0.012), MOUTH + 0.245
        rows, e, m = [], [], ip.fewer(48, 24)
        for q, up in ((0.074, -0.02), (0.070, 0.010), (0.056, 0.015), (0.036, 0.010), (0.030, 0.021), (0.018, 0.025), (0.002, 0.026)):
            w = np.linspace(0, 2 * np.pi, m, endpoint=False)
            f = q * (1 + (0.10 * np.abs(np.cos(w * 4)) - 0.05 if q > 0.05 else 0))
            rows.append(np.stack([f * np.cos(w), np.full(m, y + s * up), z + f * np.sin(w)], 1).tolist())
            e.append(np.full(m, 0.9 if up > 0.012 else 0.2))
        q = faced(ip.grid_mesh("lotus", rows, bronze, closed=True), lambda P: P * 0 + A(0, s, 0))
        bc.shade(q, True, 35)
        mo.note(q, "edge", np.concatenate(e)); mo.note(q, "pit", 0.2)
        out.append(q)
    # the dragon's loop: two necks that rise from the crown and meet over the beam's hook, a pearl between them
    for s in (-1, 1):
        P = ip.smooth([(s * 0.115, 0, 0.90), (s * 0.150, 0, 0.955), (s * 0.120, 0, 1.030), (s * 0.055, 0, 1.075), (0, 0, 1.085)], 13)
        q = fo.rope("loop", np.asarray(P) + A(0, 0, MOUTH), np.linspace(0.034, 0.024, len(P)), bronze, sides=10)
        mo.note(q, "edge", 0.5); mo.note(q, "pit", 0.25)
        out.append(q)
        for u, w, t in ((0.150, 0.955, 0.020), (0.128, 1.022, 0.018), (0.085, 1.062, 0.016)):        # scales along its back
            out.append(mo.note(fo.stud("scale", (s * (u + 0.022), 0, MOUTH + w + 0.012), t, bronze, (s * 0.8, 0, 0.7), 1.6), "edge", 0.9))
    q = turned("pearl", [(0.002, -0.045), (0.032, -0.032), (0.045, 0), (0.032, 0.032), (0.002, 0.045)], (0, 0, MOUTH + 0.975), M["brass"], 14, smooth=180)
    return [(o, "bell") for o in out] + [(q, "bell")]


def frame_of_bell(M):
    out = []
    add = lambda o: out.append((o, "hips"))                   # noqa: E731
    red, brass, stone = M["red"], M["brass"], M["stone"]
    for k, (x, w) in enumerate(((-0.74, 0.37), (0.0, 0.365), (0.74, 0.37))):               # a step of three slabs, old and worn
        add(mo.piece("slab", mo.stone(40 + k, (x, 0, 0.035), (w, 0.56 - 0.02 * (k == 1), 0.085), chips=5, soft=0.022, rough=0.004, deep=(0.02, 0.08), flats=2), stone, tris=620, step=0.020))
    for s in (-1, 1):
        x0, x1 = s * 0.80, s * 0.70
        add(mo.piece("foot", mo.stone(50 + s, (x0, 0, 0.155), (0.155, 0.155, 0.075), taper=0.86, chips=2, soft=0.03, rough=0.003, flats=1), stone, tris=420, step=0.014))
        top, bot = A(x1, 0, 2.02), A(x0, 0, 0.21)
        at = lambda z: bot + (top - bot) * ((z - 0.21) / 1.81)                                # noqa: E731
        add(fo.rope("post", [at(0.20), at(0.8), at(1.4), at(2.02)], [0.082, 0.079, 0.075, 0.072], red, sides=20))
        for z0, z1, r in ((0.215, 0.33, 0.090), (1.905, 1.965, 0.083)):                       # shoes and collars of brass
            add(fo.rope("shoe", [at(z0), at(z0 + 0.012), at(z1 - 0.012), at(z1)], [r - 0.004, r, r, r - 0.004], brass, sides=20))
        for o in (-1, 1):                                    # struts, before and behind
            add(post("strut", at(0.86) + A(0, o * 0.02, 0), (x0 + s * 0.02, o * 0.40, 0.10), (0.034, 0.045), red))
            add(post("strutfoot", (x0 + s * 0.02, o * 0.385, 0.165), (x0 + s * 0.02, o * 0.41, 0.075), (0.040, 0.052), brass))
    z, half, w, h = 1.80, 1.02, 0.050, 0.075                 # the beam it hangs from, through both posts
    add(post("tie", (-half, 0, z), (half, 0, z), (h, w), red))
    for s in (-1, 1):
        add(post("tiecap", (s * (half - 0.09), 0, z), (s * (half + 0.012), 0, z), (h + 0.006, w + 0.006), brass, 0.008))
    add(post("plate", (-0.98, 0, 2.06), (0.98, 0, 2.06), (0.045, 0.085), red))
    for x in (-0.70, 0.70):                                  # arms that carry the eaves
        add(post("arm", (x, -0.36, 2.115), (x, 0.36, 2.115), (0.045, 0.040), red))
        for o in (-1, 1):
            add(post("armcap", (x, o * 0.33, 2.115), (x, o * 0.372, 2.115), (0.050, 0.045), brass, 0.006))
    for y in (-0.33, 0.33):
        add(post("purlin", (-0.98, y, 2.185), (0.98, y, 2.185), (0.034, 0.034), red))
    for x in np.linspace(-0.90, 0.90, 10):                   # rafters under it, their ends white
        for o in (-1, 1):
            add(post("rafter", (x, o * 0.02, 2.405), (x, o * 0.545, 2.150), (0.018, 0.022), red, 0.004))
            add(post("raftercap", (x, o * 0.543, 2.1512), (x, o * 0.552, 2.1468), (0.019, 0.023), M["white"], 0.003))
    # the roof: hollow slopes, rolls of tile down them, a ridge with an ogre's tile at both ends
    t = np.linspace(0, 1, 9)
    half = 1.08
    yz = lambda t, o: (o * (0.02 + 0.60 * t), 2.505 - 0.330 * t ** 0.80 + 0.035 * t ** 3)                                                           # noqa: E731
    sag = lambda x, t: 0.065 * (np.abs(x) / half) ** 3 * t                                                                                       # noqa: E731
    for o in (-1, 1):
        X = np.linspace(-half, half, 15)
        rows = [[(x, yz(q, o)[0], yz(q, o)[1] + sag(x, q)) for x in X] for q in t]
        for name, mat, dz, way in (("slope", M["tile"], 0.0, 1), ("ceiling", M["white"], -0.045, -1)):
            add(faced(ip.grid_mesh(name, [[(x, y, z + dz) for x, y, z in r] for r in rows], mat), lambda P, way=way: P * 0 + A(0, 0, way)))
        add(faced(ip.grid_mesh("fascia", [[(x, yz(1, o)[0] + o * 0.004, yz(1, o)[1] + sag(x, 1) + dz) for x in X] for dz in (0.006, -0.055)], red), lambda P, o=o: P * 0 + A(0, o, 0)))
        for s in (-1, 1):                                    # bargeboards
            P = np.array([(s * (half + 0.012), yz(q, o)[0], yz(q, o)[1] + sag(half, q)) for q in t])
            add(faced(ip.grid_mesh("barge", [(P + A(0, 0, dz)).tolist() for dz in (0.028, -0.085)], red), lambda P, s=s: P * 0 + A(s, 0, 0)))
            add(faced(ip.grid_mesh("bargein", [(P + A(-s * 0.03, 0, dz)).tolist() for dz in (0.028, -0.085)], red), lambda P, s=s: P * 0 + A(-s, 0, 0)))
            add(faced(ip.grid_mesh("bargelow", [(P + A(-s * dx, 0, -0.085)).tolist() for dx in (0.0, 0.03)], red), lambda P: P * 0 + A(0, 0, -1)))
        for k in range(12):
            x = -half + 0.07 + (2 * half - 0.14) * k / 11
            P = np.array([(x, yz(q, o)[0], yz(q, o)[1] + sag(x, q) + 0.004) for q in t[::2]])
            add(fo.rope("roll", P, 0.034, M["tile"], sides=9))
            e = (P[-1] - P[-2]) / np.linalg.norm(P[-1] - P[-2])
            add(fo.rope("disc", [P[-1] - e * 0.012, P[-1] + e * 0.012, P[-1] + e * 0.018], [0.040, 0.040, 0.032], brass if k % 2 == 0 else M["tile"], sides=12))
    add(post("ridge", (-half + 0.01, 0, 2.548), (half - 0.01, 0, 2.548), (0.050, 0.052), M["tile"], 0.012))
    add(fo.rope("ridgeroll", [(x, 0, 2.612 + 0.05 * (abs(x) / half) ** 3) for x in np.linspace(-half - 0.03, half + 0.03, 9)], 0.044, M["tile"], sides=12))
    for s in (-1, 1):
        add(fo.rope("ridgecap", [(s * (half + 0.01), 0, 2.655), (s * (half + 0.045), 0, 2.662), (s * (half + 0.055), 0, 2.664)], [0.056, 0.056, 0.044], brass, sides=16))
        P = ip.smooth([(s * (half - 0.02), 0, 2.54), (s * (half + 0.05), 0, 2.56), (s * (half + 0.10), 0, 2.64), (s * (half + 0.10), 0, 2.74)], 9)
        add(fo.rope("horn", P, np.linspace(0.040, 0.010, len(P)), brass, sides=8))
    # the rope of the holy place round the tie beam's middle, folded paper hanging from it
    q = np.linspace(0, 1, 60)
    for k in range(3):
        a = 2 * np.pi * (q * 9 + k / 3)
        fat = 0.012 + 0.016 * np.sin(np.pi * q)
        y0 = -0.095
        P = np.stack([-0.66 + 1.32 * q, y0 + fat * np.cos(a), 1.795 - 0.14 * np.sin(np.pi * q) + fat * np.sin(a)], 1)
        add(fo.rope("twist", P, fat * 1.05, M["rope"], sides=8))
    for x in (-0.36, 0.0, 0.36):
        z = 1.795 - 0.14 * math.sin(math.pi * (x + 0.66) / 1.32) - 0.02
        for k in range(4 if x else 0):                       # (the middle one would hang before the bell)
            c = x + 0.022 * (-1) ** k
            rows = [[(c - 0.028, -0.112 - 0.004 * k, z - 0.050 * k), (c + 0.028, -0.112 - 0.004 * k, z - 0.050 * k)], [(c - 0.028, -0.118 - 0.004 * k, z - 0.050 * (k + 1.12)), (c + 0.028, -0.112 - 0.004 * k, z - 0.050 * (k + 1.12))]]
            sheet = ip.grid_mesh("paper", rows, M["white"])
            bc.solidify(sheet, 0.003)
            bc.apply_modifiers(sheet)
            add(sheet)
    # the hook the bell hangs on
    add(fo.rope("hook", [(0, 0, 1.72), (0, 0, 1.80)], 0.020, M["dark"], sides=8))
    return out


def recipe_bell():
    bc.STYLE["origin"] = True
    bc.STYLE["own_clips"] = True
    J = stump()
    be.rig([(["bell"], [A(0, 0, HANG), A(0, 0, MOUTH + 0.2)], "hips")])
    M = bell_mats()
    P = the_bell(M) + frame_of_bell(M)
    mo.finish([M["bronze"], M["brass"], M["stone"], M["tile"]])
    return J, R0, M, P, 1.9, {"Idle": lambda arm: [bc.key_rot(arm.pose.bones["hips"], f, 0) for f in (1, 24)]}


bc.RECIPES.update(clam=recipe_clam, geyser=recipe_geyser, bell=recipe_bell)

if __name__ == "__main__":
    bc.main()
