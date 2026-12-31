"""稻草教頭 Master Straw, the sparring partner of the training ground (build_monsters.py --char dummy).

A bundle of straw on a post, tied up in rope, with a target on its chest, a sack for a face, a farmer's hat and a wooden sword. It stands on a
round bottom and always comes back up: the middle of that ball is the hip joint, so to lean it is to roll it, and it never slides.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import anime_parts as ap
import build_character as bc
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from build_character import key_loc, key_rot, make_mat, mirror_joints

H = 1.92
V = Vector
R0 = 0.33                                                     # the ball it stands on; its middle is the hips
CHEST = np.array([0.0, -0.205, 1.075])                         # the middle of the target
HEAD = np.array([0.0, -0.015, 1.535])
TILT = 13                                                     # the hat, pushed back: the face is to be seen
K, NECK = 1.17, 1.385                                         # the head is modelled life-size, then enlarged from the neck up


def big(x, z):
    """Where a place on the life-size head ends up."""
    return x * K, NECK + (z - NECK) * K


def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.10, "noise_scale": 5, **k})                 # noqa: E731
    M = dict(
        straw=m("straw", "#C79C4A", 0.92, noise=0.16), blade=m("blade", "#D2AC5C", 0.90, noise=0.22, noise_scale=9),
        wood=m("wood", "#8A5E38", 0.72, bump="wood", bump_strength=0.5), dark=m("darkwood", "#5E3E26", 0.70, bump="wood", bump_strength=0.5),
        pale=m("palewood", "#C69A63", 0.55, bump="wood", bump_strength=0.35), iron=m("iron", "#4C4A4C", 0.48, metal=0.85, bump="metal", bump_strength=0.3),
        rope=m("rope", "#A58354", 0.90, bump="cloth", bump_strength=0.5), sack=m("sack", "#BBA074", 0.95, bump="cloth", bump_strength=0.9),
        board=m("board", "#E9DEC6", 0.70, bump="wood", bump_strength=0.35), hat=m("hat", "#C9A65C", 0.86), thread=m("thread", "#2C221C", 0.8),
        pebble=m("pebble", "#77736C", 0.80, bump="stone", bump_strength=0.4), red=m("red", "#A32A24", 0.86, bump="wool", bump_strength=0.6), lining=m("lining", "#7C1F1B", 0.9), button=m("button", "#3A2A20", 0.45))
    for k in ("straw", "hat"):                                # the stalks: light and dark, the way each bundle lies ("stalk", see lay_straw)
        p = mo.Paint(M[k])
        at = p.node("Attribute")
        at.attribute_name = "stalk"
        n = p.noise(1.0, 3, 0.6, at=at.outputs["Vector"])
        p.lay(p.mul(p.step(n, 0.50, 0.40), 0.75), "#8A6426")
        p.lay(p.mul(p.step(n, 0.56, 0.68), 0.70), "#EBCB7E")
        p.lay(p.mul(p.step(p.noise(5, 4), 0.55, 0.75), 0.35), "#7F7A3A")
        p.relief(n, 0.7, 0.010)
    p = mo.Paint(M["hat"])                                    # ring upon ring of plaiting round the point of the hat
    a = math.radians(TILT)
    sep = p.node("SeparateXYZ")
    p.put(sep.inputs[0], p.tc)
    up = p.add(p.mul(p.math("SUBTRACT", sep.outputs["Z"], HEAD[2]), math.cos(a)), p.mul(p.math("SUBTRACT", sep.outputs["Y"], HEAD[1]), math.sin(a)))
    row = p.math("PINGPONG", p.mul(up, 62.0 / K), 1.0)
    p.lay(p.mul(p.step(row, 0.28, 0.02), 0.62), "#6F4E20")
    p = mo.Paint(M["wood"])
    p.lay(p.mul(p.step(p.noise(1.0, 3, 0.6, at=p.stretch((60, 60, 4))), 0.52, 0.66), 0.55), "#5A3A20")
    x = p.math("ARCTAN2", *(lambda s: (s.outputs["X"], s.outputs["Y"]))(sep_of(p)))                # the staves of the bowl
    k = p.math("PINGPONG", p.mul(x, 14 / (2 * math.pi)), 0.5)
    p.lay(p.mul(p.mul(p.step(k, 0.035, 0.012), p.step(p.height(), 0.19, 0.17)), 0.9), "#2A1A10")
    p.lay(p.mul(p.step(p.add(p.height(), p.mul(p.noise(8, 4), 0.08)), 0.09, 0.03), 0.7), "#3B2E22")
    for k in ("dark", "pale", "board"):
        p = mo.Paint(M[k])
        p.lay(p.mul(p.step(p.noise(1.0, 3, 0.6, at=p.stretch((75, 75, 5))), 0.52, 0.68), 0.4), {"dark": "#3E2715", "pale": "#9A6C3C", "board": "#B99F75"}[k])
    p = mo.Paint(M["board"])                                  # the target: red, bare wood, red, and gold in the middle; chipped by many blows
    s = sep_of(p)
    x, z = p.math("SUBTRACT", s.outputs["X"], CHEST[0]), p.math("SUBTRACT", s.outputs["Z"], CHEST[2])
    r = p.math("SQRT", p.add(p.mul(x, x), p.mul(z, z)))
    front = p.math("LESS_THAN", s.outputs["Y"], CHEST[1] + 0.004)
    whole = p.mul(front, p.step(p.noise(21, 6, 0.68), 0.66, 0.61))
    for r0, r1, c in ((0.110, 0.150, "#B0281F"), (0.046, 0.080, "#B0281F"), (-1.0, 0.021, "#E0A52C")):
        p.lay(p.mul(whole, p.mul(p.step(r, r0 - 0.0012, r0 + 0.0012), p.step(r, r1 + 0.0012, r1 - 0.0012))), c)
    p.lay(p.mul(p.mul(front, p.step(p.math("ABSOLUTE", p.math("PINGPONG", p.add(x, 0.026), 0.0525)), 0.0022, 0.0008)), 0.8), "#4A3520")         # (three planks)
    p = mo.Paint(M["sack"])                                   # a face somebody drew with a burnt stick, and a patch
    p.lay(p.mul(p.step(p.noise(4, 4), 0.48, 0.74), 0.30), "#8C7448")
    p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.7), 0.6), "#6A5433")
    e = lambda x, z: big(x, HEAD[2] + z)                                                                           # noqa: E731
    brows = [(*e(-0.085, 0.052), *e(-0.030, 0.034), 0.0070 * K, 0.0105 * K), (*e(0.085, 0.052), *e(0.030, 0.034), 0.0070 * K, 0.0105 * K)]
    dip = lambda k: (-0.062 + 0.0155 * k, -0.055 - 0.022 * math.sin(math.pi * k / 8))                              # noqa: E731
    grin = [(*e(*dip(k)), *e(*dip(k + 1)), 0.0036, 0.0036) for k in range(8)]
    ink = p.mul(p.capsules(brows + grin, front=-0.05), p.step(p.noise(60, 4, 0.7), 0.30, 0.44))
    p.lay(p.mul(ink, 0.92), "#241A14")
    p.lay(p.mul(p.capsules([(*e(-0.088, -0.022), *e(-0.080, -0.024), 0.017, 0.017), (*e(0.088, -0.022), *e(0.080, -0.024), 0.017, 0.017)], front=-0.05, soft=0.012), 0.60), "#B5503A")
    p = mo.Paint(M["red"])
    p.lay(p.mul(p.step(p.noise(7, 4), 0.48, 0.74), 0.45), "#6E1B18")
    return M


def sep_of(p):
    s = p.node("SeparateXYZ")
    p.put(s.inputs[0], p.tc)
    return s


def rig():
    return mirror_joints({
        "hips": (0, 0, R0), "spine": (0, 0, 0.74), "chest": (0, 0, 1.02),
        "neck": (0, 0, 1.36), "head": (0, 0, 1.42), "head_top": (0, 0, 1.74),
        "shoulder.L": (0.19, 0, 1.275), "elbow.L": (0.395, -0.01, 1.095),
        "wrist.L": (0.475, -0.135, 0.930), "hand_end.L": (0.500, -0.185, 0.860),
        "hip.L": (0.05, 0, 0.30), "knee.L": (0.05, -0.01, 0.18), "ankle.L": (0.05, 0.0, 0.06), "toe.L": (0.05, -0.08, 0.02),
    })


# ---- straw -----------------------------------------------------------------------------------------------------------------------------------
def lay_straw(o, a=None, b=None, hat=None):
    """Which way the stalks of a part run: from a to b, or down the slopes of a hat (hat = the angle of each vertex, its way from the middle)."""
    P = sdf.points(o)
    if hat is None:
        d = fp.unit(np.array(b, dtype=float) - np.array(a, dtype=float))
        u = fp.unit(np.cross(d, (0.31, 0.93, 0.17)))
        Q = np.stack([(P @ u) * 120, (P @ np.cross(d, u)) * 120, (P @ d) * 5], axis=1)
    else:
        g, r = hat
        Q = np.stack([np.cos(g) * 26, np.sin(g) * 26, r * 9], axis=1)
    at = o.data.attributes.new("stalk", "FLOAT_VECTOR", "POINT")
    at.data.foreach_set("vector", Q.astype(np.float32).ravel())
    return o


def stalks(name, seeds, mat, seed=3, thick=0.0048):
    """Loose straw as one mesh: seeds = [(root, way, length, droop)]; each stalk a flat blade that bends under its own weight."""
    rng, V_, F = np.random.default_rng(seed), [], []
    for root, way, L, droop in seeds:
        root, way = np.array(root, dtype=float), fp.unit(way)
        side = fp.unit(np.cross(way, fp.unit(rng.normal(size=3)))) * thick * rng.uniform(0.7, 1.2)
        n = np.cross(way, side) * 0.45
        b = len(V_)
        kink = rng.normal(size=3) * L * 0.05
        for t in (0.0, 0.55, 1.0):
            q = root + way * L * t + np.array([0, 0, -1.0]) * droop * L * t * t + kink * math.sin(math.pi * t)
            k = 1 - 0.55 * t
            V_ += [q - side * k, q + n * k, q + side * k, q - n * k]
        for j in range(2):
            for i in range(4):
                a = b + 4 * j
                F.append((a + i, a + (i + 1) % 4, a + 4 + (i + 1) % 4, a + 4 + i))
        F.append((b + 8, b + 9, b + 10, b + 11))
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V_], [], F)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    bc.shade(o, True, 50)
    o["cloth"] = True
    return o


def spray(c, axis, n, r, spread, L, droop, rng):
    """n stalks out of a bundle's end at c, r its radius, leaning outward by `spread`."""
    axis = fp.unit(axis)
    u = fp.unit(np.cross(axis, (0.31, 0.17, 0.93) if abs(axis[2]) < 0.8 else (0.93, 0.31, 0.17)))
    v = np.cross(axis, u)
    out = []
    for k in range(ip.fewer(n, 10)):
        a, q = 2 * math.pi * (k + rng.uniform(0, 0.8)) / ip.fewer(n, 10), math.sqrt(rng.uniform(0.25, 1.0))
        d = u * math.cos(a) + v * math.sin(a)
        out.append((np.array(c) + d * r * q, axis + d * spread * q * rng.uniform(0.6, 1.3), L * rng.uniform(0.65, 1.15), droop * rng.uniform(0.4, 1.2)))
    return out


def bundle(name, pts, mat, tris, seed, flat=1.0):
    """A sheaf round a bent line [(x, y, z, r), ...]: lumpy, a little flattened."""
    f = sdf.tube([(x, y / flat, z, r) for x, y, z, r in pts])
    g = lambda Q: (f(Q * (1, 1 / flat, 1)) + 0.010 * mo.fbm(Q * (16, 16, 5), 3, seed)) * min(1.0, flat)                    # noqa: E731
    P = np.array([p[:3] for p in pts])
    r = max(p[3] for p in pts) + 0.03
    return lay_straw(mo.piece(name, g, mat, tris, 0.0095, box=(P.min(0) - r, P.max(0) + r)), P[0], P[-1])


# ---- the parts --------------------------------------------------------------------------------------------------------------------------------
def foot(M):
    P, n = [], 56 if bc.DETAIL > 0.6 else 28
    a = np.linspace(math.radians(-90), math.radians(3), 14)
    prof = [(R0 + R0 * math.sin(t), max(0.004, R0 * math.cos(t))) for t in a]
    P.append((ap.lathe("bowl", prof + [(R0 + 0.040, R0 - 0.006), (R0 + 0.048, R0 - 0.020), (R0 + 0.040, R0 - 0.036), (R0 + 0.016, R0 - 0.046), (R0 + 0.012, 0.05)], V((0, 0, 0)), M["wood"], n), "hips"))
    for z, w in ((0.155, 0.036), (0.285, 0.034)):             # two hoops of iron, bent to the bowl
        r = lambda q: math.sqrt(max(1e-6, R0 ** 2 - (q - R0) ** 2))                                                 # noqa: E731
        zs = [(z - w / 2, -0.004), (z - w / 2, 0.005), (z - w / 4, 0.008), (z + w / 4, 0.008), (z + w / 2, 0.005), (z + w / 2, -0.004)]
        P.append((ap.lathe("hoop", [(q, r(q) + t) for q, t in zs], V((0, 0, 0)), M["iron"], n), "hips"))
        for k in range(6):
            g = 2 * math.pi * (k + 0.25) / 6
            P.append((fp.stud("rivet", V((math.cos(g) * (r(z) + 0.007), math.sin(g) * (r(z) + 0.007), z)), 0.0085, M["iron"], (math.cos(g), math.sin(g), (z - R0) / R0)), "hips"))
    P.append((ap.lathe("post", [(0.32, 0.052), (0.50, 0.050), (0.80, 0.047), (1.30, 0.040)], V((0, 0, 0)), M["dark"], 14), "hips"))
    for k in range(4):                                        # struts from the rim to the post
        g = math.pi / 4 + k * math.pi / 2
        d = np.array([math.cos(g), math.sin(g), 0])
        P.append((fp.rope("strut", [d * 0.245 + (0, 0, 0.335), d * 0.045 + (0, 0, 0.560)], [0.021, 0.018], M["dark"], sides=6), "hips"))
    P.append((coil("lash", (0, 0, 0.555), 0.066, 4, 0.013, M["rope"]), "hips"))
    rng = np.random.default_rng(17)                           # river stones for ballast: that is why it gets up again
    for k in range(11):
        g, q = 2 * math.pi * k / 7 + 0.3, (0.155 if k < 7 else 0.225)
        if k >= 7:
            g = 2 * math.pi * (k - 7) / 4
        half = np.array([rng.uniform(0.050, 0.070), rng.uniform(0.042, 0.055), rng.uniform(0.026, 0.036)]) * (1.0 if k < 7 else 0.85)
        c = (q * math.cos(g), q * math.sin(g), 0.352 if k < 7 else 0.358)
        P.append((mo.piece("ballast", sdf.egg(c, tuple(half)), M["pebble"], 130, 0.012, box=(np.array(c) - half - 0.03, np.array(c) + half + 0.03)), "hips"))
    return P


def coil(name, c, r, turns, thick, mat, flat=1.0, tilt=0.0):
    """Cord wound `turns` times round the upright through c."""
    n = turns * (18 if bc.DETAIL > 0.6 else 9)
    pts = []
    for i in range(n + 1):
        t = i / n
        a = 2 * math.pi * turns * t + 1.2
        x, y = r * math.cos(a), r * flat * math.sin(a)
        pts.append((c[0] + x, c[1] + y, c[2] + (t - 0.5) * thick * 1.75 * turns + tilt * y))
    return fp.rope(name, pts, thick, mat, sides=7)


def trunk(M):
    P, rng = [], np.random.default_rng(8)
    low = bundle("belly", [(0, 0, 0.665, 0.150), (0, 0, 0.800, 0.158), (0, 0, 0.90, 0.140)], M["straw"], 1500, 11, 0.86)
    top = bundle("breast", [(0, 0, 0.955, 0.150), (0, 0, 1.090, 0.188), (0, 0, 1.225, 0.186), (0, 0, 1.325, 0.095)], M["straw"], 2200, 12, 0.84)
    P += [(low, "spine"), (top, "chest")]
    P.append((coil("belt", (0, 0, 0.915), 0.150, 3, 0.0165, M["rope"], 0.88), "spine"))
    P.append((stalks("skirt", spray((0, 0, 0.665), (0, 0, -1), 150, 0.150, 0.62, 0.185, 0.0, rng), M["blade"], 4), "spine"))
    P.append((stalks("collar", spray((0, 0, 1.330), (0, 0, 1), 46, 0.095, 1.5, 0.105, 0.5, rng), M["blade"], 5), "chest"))
    P.append((stalks("loose", spray((0, 0, 0.955), (0, 0, -1), 40, 0.150, 1.2, 0.075, 0.1, rng), M["blade"], 6), "chest"))
    # the cord that carries the board: over both shoulders, crossed behind
    for s in (-1, 1):
        line = ip.smooth([(0.060 * s, -0.196, 1.205), (0.110 * s, -0.150, 1.300), (0.125 * s, -0.020, 1.352), (0.085 * s, 0.120, 1.275), (-0.030 * s, 0.176, 1.090), (-0.120 * s, 0.112, 0.965)], 6)
        P.append((fp.rope("strap", line, 0.0115, M["rope"], sides=7), "chest"))
        P.append((fp.stud("knot", V((0.060 * s, -0.222, 1.205)), 0.016, M["rope"], (0, -1, 0)), "chest"))
    return P + board(M)


def board(M):
    n, P = 64 if bc.DETAIL > 0.6 else 32, []
    o = ap.lathe("board", [(-0.016, 0.004), (-0.016, 0.150), (-0.012, 0.158), (0.010, 0.158), (0.016, 0.151), (0.016, 0.075), (0.016, 0.004)], V((0, 0, 0)), M["board"], n)
    turn(o, (0, -1, 0), CHEST)
    P.append((o, "chest"))
    o = ap.lathe("board_rim", [(-0.019, 0.150), (-0.019, 0.166), (-0.012, 0.171), (0.012, 0.171), (0.021, 0.166), (0.021, 0.153), (0.016, 0.150)], V((0, 0, 0)), M["dark"], n)
    turn(o, (0, -1, 0), CHEST)
    P.append((o, "chest"))
    return P


def turn(o, axis, c):
    q = V((0, 0, 1)).rotation_difference(V(axis).normalized()).to_matrix().to_4x4()
    q.translation = V(tuple(c))
    o.data.transform(q)
    o.data.update()


def arms(J, M):
    P, rng = [], np.random.default_rng(21)
    for s, side in ((1, "L"), (-1, "R")):
        j = {k: np.array(J[f"{k}.{side}"], dtype=float) for k in ("shoulder", "elbow", "wrist", "hand_end")}
        a, b, c = j["shoulder"], j["elbow"], j["wrist"]
        P.append((bundle("sleeve", [(*(a * 0.98 + b * 0.02), 0.066), (*(a * 0.5 + b * 0.5), 0.064), (*(a * 0.10 + b * 0.90), 0.053)], M["straw"], 700, 30 + s), f"upper_arm.{side}"))
        P.append((bundle("cuff", [(*(b * 0.92 + c * 0.08), 0.053), (*(b * 0.5 + c * 0.5), 0.056), (*(b * 0.12 + c * 0.88), 0.044)], M["straw"], 600, 34 + s), f"forearm.{side}"))
        for p, q, t, r, bone in ((a, b, 0.90, 0.050, f"upper_arm.{side}"), (b, c, 0.90, 0.043, f"forearm.{side}"), (a, b, 0.12, 0.066, f"upper_arm.{side}")):
            o = coil("tie", (0, 0, 0), r, 3, 0.0105, M["rope"])
            turn(o, q - p, p + (q - p) * t)
            P.append((o, bone))
        P.append((stalks("tuft", spray(b * 0.04 + a * 0.96 + (b - a) * 0.90, b - a, 22, 0.045, 1.4, 0.060, 0.2, rng), M["blade"], 40 + s), f"upper_arm.{side}"))
        P.append((stalks("fringe", spray(c, c - b, 34, 0.042, 1.3, 0.075, 0.2, rng), M["blade"], 44 + s), f"forearm.{side}"))
        d = fp.unit(j["hand_end"] - c)                        # a mitten of wood
        f = sdf.blend(0.02, sdf.egg(tuple(c + d * 0.052), (0.036, 0.040, 0.046)), sdf.cone(tuple(c), tuple(c + d * 0.05), 0.024, 0.030))
        lo, hi = c + d * 0.05 - 0.075, c + d * 0.05 + 0.075
        P.append((mo.piece("mitt", f, M["pale"], 420, 0.007, box=(lo, hi)), f"hand.{side}"))
    return P + sword(J, M) + buckler(J, M)


def sword(J, M):
    """A wooden practice sword, the grip through the right mitten; it points up and forward."""
    w, h = (np.array(J[f"{k}.R"], dtype=float) for k in ("wrist", "hand_end"))
    c = w + fp.unit(h - w) * 0.052
    way = fp.unit((0.10, -0.62, 0.78))
    face = fp.unit(np.cross(way, (1, 0, 0)))                  # (the flat of it looks sideways)
    side = fp.unit(np.cross(way, face))
    rows, n = [], 18
    L0, L1 = -0.13, 0.83
    for i in range(n + 1):
        t = i / n
        s = L0 + (L1 - L0) * t
        q = c + way * s + face * -0.055 * max(0.0, s) ** 2
        tip = 1 - max(0.0, (t - 0.94) / 0.06) * 0.75
        a, b = (0.0150, 0.0190) if s < 0.115 else (0.0115 * tip, 0.0200 * tip)
        rows.append([q + side * a * math.cos(g) + face * b * math.sin(g) for g in np.linspace(0, 2 * math.pi, 10, endpoint=False)])
    o = ip.grid_mesh("bokken", rows, M["pale"], closed=True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 40)
    g = ap.lathe("guard", [(-0.007, 0.006), (-0.007, 0.040), (0.0, 0.044), (0.007, 0.040), (0.007, 0.006)], V((0, 0, 0)), M["dark"], 22)
    turn(g, way, c + way * 0.112)
    k = coil("grip", (0, 0, 0), 0.0195, 6, 0.0065, M["red"])
    turn(k, way, c + way * -0.075)
    return [(o, "hand.R"), (g, "hand.R"), (k, "hand.R")]


def buckler(J, M):
    b, c = np.array(J["elbow.L"], dtype=float), np.array(J["wrist.L"], dtype=float)
    out = fp.unit((0.62, -0.70, 0.16))
    at = b * 0.40 + c * 0.60 + out * 0.075
    n, P = 48 if bc.DETAIL > 0.6 else 24, []
    for name, prof, mat in (("shield", [(-0.012, 0.004), (-0.012, 0.142), (0.006, 0.146), (0.016, 0.120), (0.024, 0.060), (0.026, 0.004)], "wood"),
                            ("shield_rim", [(-0.016, 0.136), (-0.016, 0.154), (0.0, 0.159), (0.012, 0.152), (0.012, 0.136)], "iron"),
                            ("boss", [(0.020, 0.052), (0.030, 0.050), (0.046, 0.034), (0.054, 0.014), (0.055, 0.002)], "iron")):
        o = ap.lathe(name, prof, V((0, 0, 0)), M[mat], n)
        turn(o, out, at)
        P.append((o, "forearm.L"))
    q = V((0, 0, 1)).rotation_difference(V(out)).to_matrix()
    for k in range(8):
        g = 2 * math.pi * k / 8
        P.append((fp.stud("nail", V(tuple(at)) + q @ V((0.146 * math.cos(g), 0.146 * math.sin(g), 0.010)), 0.0075, M["iron"], tuple(out)), "forearm.L"))
    return P


def head(M):
    P, rng, c = [], np.random.default_rng(31), HEAD
    egg = sdf.blend(0.03, sdf.egg(tuple(c), (0.132, 0.126, 0.142)), sdf.cone((0, 0, 1.36), (0, 0, 1.46), 0.056, 0.086))
    folds = lambda Q: 0.007 * np.cos(11 * np.arctan2(Q[:, 0], Q[:, 1]) + 3 * mo.fbm(Q * 9, 2, 5)) * (1 - sdf.step(Q[:, 2], 1.385, 1.49))              # noqa: E731
    f = lambda Q: egg(Q) + folds(Q) + 0.0025 * mo.fbm(Q * 13, 3, 4)                                                   # noqa: E731
    P.append((mo.piece("sack", f, M["sack"], 2600, 0.0072, box=((-0.17, -0.17, 1.352), (0.17, 0.17, 1.70))), "head"))
    P.append((coil("noose", (0, 0, 1.402), 0.071, 2, 0.0125, M["rope"]), "head"))
    hem = mo.ragged("hem", lambda u, t: ((0.066 + 0.020 * t) * math.cos(2 * math.pi * u), (0.066 + 0.020 * t) * math.sin(2 * math.pi * u), 1.392 - 0.040 * t + 0.008 * math.sin(14 * math.pi * u)), 56, 4, M["sack"], M["sack"], 13, 0.004, 0.45, 9, True)
    P.append((hem, "head"))
    # two buttons that do not match, sewn on crosswise
    for x, z, r in ((-0.050, 0.004, 0.0205), (0.050, 0.004, 0.0165)):
        y = -float(np.sqrt(max(0.0, 1 - (x / 0.132) ** 2 - (z / 0.142) ** 2))) * 0.126 + c[1]
        n = fp.unit((x / 0.132 ** 2, (y - c[1]) / 0.126 ** 2, z / 0.142 ** 2))
        o = ap.lathe("button", [(-0.004, 0.002), (-0.004, r), (0.003, r), (0.0055, r * 0.86), (0.0035, r * 0.70), (0.0035, 0.002)], V((0, 0, 0)), M["button"], 22)
        turn(o, n, (x, y - 0.0045, c[2] + z))
        P.append((o, "head"))
        q = V((0, 0, 1)).rotation_difference(V(tuple(n))).to_matrix()
        for a in (1, -1):
            e = V((0.0062, 0.0062 * a, 0.0045))
            m = V((x, y - 0.0045, c[2] + z))
            P.append((fp.rope("stitch", [m + q @ V((e.x, e.y, 0.002)), m + q @ V((e.x * 0.5, e.y * 0.5, 0.0062)), m + q @ V((-e.x * 0.5, -e.y * 0.5, 0.0062)), m + q @ V((-e.x, -e.y, 0.002))], 0.0017, M["thread"], sides=5), "head"))
    for k in range(5):                                        # the grin is sewn shut
        t = (k + 0.5) / 5
        x, z = -0.062 + 0.124 * t, -0.055 - 0.022 * math.sin(math.pi * t)
        y = -float(np.sqrt(1 - (x / 0.132) ** 2 - (z / 0.142) ** 2)) * 0.126 + c[1] - 0.003
        P.append((fp.rope("sewn", [(x - 0.002, y + 0.003, c[2] + z + 0.0105), (x, y - 0.002, c[2] + z), (x + 0.002, y + 0.003, c[2] + z - 0.0105)], 0.0020, M["thread"], sides=5), "head"))
    # the hat, its ties, and what sticks out from under it
    n = 60 if bc.DETAIL > 0.6 else 30
    prof = [(0.075, 0.300), (0.068, 0.306), (0.063, 0.300), (0.090, 0.225), (0.128, 0.140), (0.168, 0.066), (0.196, 0.004)]
    roof = ap.lathe("hat", [(z + 0.012, r) if i > 2 else (z, r) for i, (z, r) in enumerate(prof)][2:3] + [(0.070, 0.309), (0.082, 0.304), (0.112, 0.226), (0.150, 0.142), (0.190, 0.066), (0.212, 0.020), (0.216, 0.003)], V((0, 0, 0)), M["hat"], n)
    under = ap.lathe("hat_in", [(0.063, 0.300), (0.092, 0.222), (0.130, 0.138), (0.170, 0.064), (0.192, 0.004)], V((0, 0, 0)), M["hat"], n)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(under.data)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(under.data)
    bm.free()
    rim = ap.lathe("hat_rim", [(0.060, 0.298), (0.062, 0.312), (0.072, 0.317), (0.082, 0.312), (0.084, 0.300)], V((0, 0, 0)), M["rope"], n)
    knob = fp.stud("knob", V((0, 0, 0.212)), 0.017, M["red"], (0, 0, 1))
    a = math.radians(TILT)
    for o in (roof, under):
        Q = sdf.points(o)
        lay_straw(o, hat=(np.arctan2(Q[:, 1], Q[:, 0]), np.hypot(Q[:, 0], Q[:, 1])))
    for o in (roof, under, rim, knob):
        turn(o, (0, math.sin(a), math.cos(a)), c + (0, 0.004, -0.012))
        P.append((o, "head"))
    for s in (-1, 1):
        tie = ip.smooth([(0.165 * s, 0.045, 1.600), (0.139 * s, 0.000, 1.545), (0.118 * s, -0.035, 1.470), (0.060 * s, -0.075, 1.412), (0.0, -0.092, 1.392)], 6)
        P.append((fp.rope("chinstrap", tie, 0.0055, M["red"], sides=6), "head"))
    for k in range(9):
        g = math.radians(-150 + 300 * k / 8) + math.pi / 2
        d = np.array([math.cos(g), math.sin(g), 0])
        P.append((stalks("hair", spray(c + d * 0.120 + (0, 0.012, 0.055), d + (0, 0, -0.9), 5, 0.012, 0.5, 0.085, 0.3, rng), M["blade"], 60 + k), "head"))
    for o, _ in P:
        Q = sdf.points(o)
        Q = (Q - (0, 0, NECK)) * K + (0, 0, NECK)
        o.data.vertices.foreach_set("co", Q.astype(np.float32).ravel())
        o.data.update()
    return P


def scarf(M):
    """A red neckerchief; its two tails fly."""
    bc.COLLIDER.update(extra=[(f"softBreast{k}_onlyscarf", "chest", (x, -0.01, 1.29), (x, -0.01, 1.00), 0.150) for k, x in enumerate((-0.05, 0.05))] + [("softBelly_onlyscarf", "spine", (0, 0, 0.94), (0, 0, 0.68), 0.155)])
    n, m = (48, 14) if bc.DETAIL > 0.6 else (24, 8)
    rows = []
    for i in range(n):                                        # wound round, in soft folds, lower in front
        g = 2 * math.pi * i / n
        row = []
        for j in range(m):
            q = 2 * math.pi * j / m
            fold = 1 + 0.16 * math.sin(3 * q + 2 * g) + 0.10 * math.sin(5 * q - 3 * g + 1)
            rr = 0.108 + 0.036 * fold * math.cos(q)
            row.append((rr * math.cos(g), rr * math.sin(g) * 0.96 - 0.004, 1.352 + 0.034 * fold * math.sin(q) + 0.13 * rr * math.sin(g)))
        rows.append(row)
    rows.append(rows[0])
    o = ip.grid_mesh("scarf", rows, M["red"], closed=True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 60)
    P = [(o, "chest"), (fp.stud("knot", V((0.0, 0.134, 1.372)), 0.036, M["red"], (0, 1, 0.1), 0.9), "chest")]
    for k, (x, L, w) in enumerate(((-0.045, 0.40, 0.058), (0.040, 0.32, 0.052))):
        rows, nx, nz = [], ip.fewer(6, 4), ip.fewer(16, 8)
        for a in range(nz + 1):
            t = a / nz
            row = []
            for i in range(nx + 1):
                u = 2 * i / nx - 1
                cut = 0.05 * abs(u) * (t > 0.99)
                row.append((x * (1 + 0.8 * t) + u * w * (0.6 + 0.5 * t), 0.140 + 0.062 * math.sin(2.2 * t) + 0.012 * math.sin(5 * t + 2 * u), 1.352 - L * (t - cut * 0.6) + 0.02 * u * t))
            rows.append(row)
        o = ip.grid_mesh(f"tail{k}", rows, M["red"])
        o.data.materials.append(M["lining"])
        s = bc.solidify(o, 0.005)
        s.offset, s.material_offset = -1, 1
        bc.apply_modifiers(o)
        bc.shade(o, True, 60)
        o["cloth"] = True
        pts = [(x * (1 + 0.8 * t), 0.140 + 0.062 * math.sin(2.2 * t), 1.352 - L * t) for t in (0.05, 0.36, 0.68, 0.99)]
        bc.spring(f"scarf{k}", pts, "chest")
        P.append((o, f"spring:scarf{k}"))
    return P


# ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
REST = (((0, 0, 0), (0, 0, 0), (0, 0, 0)), ((0, 0, 0), (0, 0, 0), (0, 0, 0)))


def pose(arm, f, lean=0.0, side=0.0, turn_=0.0, up=0.0, fwd=0.0, spine=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), L=None, R=None):
    """One key. lean, side: how far the ball has rolled forward / to its left (degrees) - it carries the body along by as much ground."""
    P = arm.pose.bones
    key_loc(P["hips"], f, (R0 * math.radians(side), up, R0 * math.radians(lean) + fwd))
    key_rot(P["hips"], f, lean, turn_, -side)
    key_rot(P["spine"], f, *spine)
    key_rot(P["chest"], f, *chest)
    key_rot(P["head"], f, *head)
    for s, a, r in (("L", L, REST[0]), ("R", R, REST[1])):
        u, e, h = a or r
        key_rot(P[f"upper_arm.{s}"], f, *u)
        key_rot(P[f"forearm.{s}"], f, *e)
        key_rot(P[f"hand.{s}"], f, *h)


def idle_keys(arm):
    for f, s, c in ((1, 0, 1), (19, 1, 0), (37, 0, -1), (55, -1, 0), (73, 0, 1)):
        pose(arm, f, 1.2 * c, 2.2 * s, 0, 0, 0, (0.8 * c, 0, -1.0 * s), (0.8 * c, 0, -1.0 * s), (-2 * c, 3 * s, 1.5 * s), ((3 * c, 0, 2 * s), (2 * c, 0, 0), (0, 0, 0)), ((-3 * c, 0, 2 * s), (-2 * c, 0, 0), (0, 0, 0)))


def walk_keys(arm):
    """It waddles: over to one side, round with the other."""
    for f, ph in bc._cycle(28):
        s, c = math.sin(ph), math.cos(ph)
        pose(arm, f, 5 + 1.5 * math.cos(2 * ph), 11 * s, 13 * c, 0.012 * abs(s), 0, (2, 0, -4 * s), (2, -6 * c, -4 * s), (-7, -5 * c, 5 * s), ((8 * c, 0, 6 + 5 * s), (-6, 0, 0), (0, 0, 0)), ((-8 * c, 0, -6 + 5 * s), (-6, 0, 0), (0, 0, 0)))


def run_keys(arm):
    """It hops."""
    for f, ph in bc._cycle(16):
        a = 0.5 - 0.5 * math.cos(2 * ph)
        v = math.sin(2 * ph)
        s = math.sin(ph)
        pose(arm, f, 13 - 7 * v, 5 * s, 6 * s, 0.10 * a, 0, (4 - 5 * v, 0, 0), (3 - 5 * v, 0, 0), (-14 + 7 * v, 0, 0), ((-10 - 20 * a, 0, 16 + 22 * a), (-20, 0, 0), (0, 0, 0)), ((-10 - 14 * a, 0, -16 - 18 * a), (-18, 0, 0), (0, 0, 0)))


def jump_keys(arm):
    for f, l, up, a in ((1, 0, 0, 0), (5, 9, 0, -0.4), (9, -6, 0.10, 1), (16, 0, 0.16, 0.8), (22, 5, 0, 0.3), (30, 0, 0, 0)):
        pose(arm, f, l, 0, 0, up, 0, (l * 0.5, 0, 0), (l * 0.4, 0, 0), (-l, 0, 0), ((-14 * a, 0, 42 * a), (-16 * a, 0, 0), (0, 0, 0)), ((-14 * a, 0, -42 * a), (-16 * a, 0, 0), (0, 0, 0)))


def hit_keys(arm):
    """Knocked back and up again: less each time."""
    for f, k in ((1, 0), (4, 1.0), (7, 0.72), (12, -0.52), (17, 0.02), (21, 0.27), (27, -0.12), (33, 0)):
        pose(arm, f, -25 * k, 5 * k, -7 * k, 0, 0, (-7 * k, 0, 0), (-8 * k, -5 * k, 0), (-15 * k, 0, 8 * k), ((-34 * k, 0, 26 * abs(k)), (-20 * k, 0, 0), (0, 0, 0)), ((-30 * k, 0, -30 * abs(k)), (-18 * k, 0, 0), (0, 0, 0)))


def wave_keys(arm):
    """Two bows, sword at its side."""
    for f, k in ((1, 0), (10, 1), (16, 1), (28, 0), (36, 0)):
        pose(arm, f, 12 * k, 0, 0, 0, -0.02 * k, (14 * k, 0, 0), (12 * k, 0, 0), (14 * k, 0, 0), ((14 * k, 0, 4 * k), (0, 0, 0), (0, 0, 0)), ((16 * k, 0, -4 * k), (0, 0, 0), (0, 0, 0)))


@bc.hit(20)
def chop_keys(arm):
    """Straight down from over the hat."""
    Lb, Lf = ((-34, 0, 22), (-30, 0, 0), (0, 0, 0)), ((12, 0, 24), (-24, 0, 0), (0, 0, 0))
    pose(arm, 1)
    pose(arm, 9, -9, 0, 5, 0, 0, (-4, 0, 0), (-6, -6, 0), (4, 0, 0), Lb, ((-112, 0, 8), (-44, 0, 0), (-14, 0, 0)))
    pose(arm, 16, -14, 0, 8, 0, 0, (-6, 0, 0), (-9, -9, 0), (8, 0, 0), Lb, ((-140, 0, 12), (-60, 0, 0), (-24, 0, 0)))
    pose(arm, 18, 2, 0, 0, 0.03, 0.02, (4, 0, 0), (4, 2, 0), (-4, 0, 0), Lf, ((-104, 0, 14), (-26, 0, 0), (6, 0, 0)))
    pose(arm, 20, 19, 0, -5, 0, 0.03, (10, 0, 0), (12, 8, 0), (-16, 0, 0), Lf, ((-44, 0, 16), (-6, 0, 0), (26, 0, 0)))
    pose(arm, 25, 21, 0, -6, 0, 0.03, (11, 0, 0), (13, 9, 0), (-18, 0, 0), Lf, ((-38, 0, 16), (-6, 0, 0), (28, 0, 0)))
    pose(arm, 34, -5, 0, 0, 0, 0, (-2, 0, 0), (-2, 0, 0), (3, 0, 0))
    pose(arm, 42)


@bc.hit(18)
def sweep_keys(arm):
    """Wound up like a top, and round."""
    pose(arm, 1)
    pose(arm, 11, -4, -6, -52, 0, 0, (0, -8, 0), (0, -16, 0), (0, 56, 0), ((-30, 0, 34), (-30, 0, 0), (0, 0, 0)), ((-30, 0, -58), (-16, 0, 0), (0, 0, 0)))
    pose(arm, 15, -5, -8, -60, 0, 0, (0, -10, 0), (0, -18, 0), (0, 62, 0), ((-34, 0, 36), (-30, 0, 0), (0, 0, 0)), ((-32, 0, -62), (-16, 0, 0), (0, 0, 0)))
    pose(arm, 18, 8, 4, 20, 0, 0.02, (4, 6, 0), (4, 14, 0), (-6, -20, 0), ((16, 0, 40), (-20, 0, 0), (0, 0, 0)), ((-58, 0, -46), (-4, 0, 0), (0, 0, 0)))
    pose(arm, 22, 9, 7, 62, 0, 0.02, (4, 10, 0), (4, 18, 0), (-6, -58, 0), ((26, 0, 44), (-20, 0, 0), (0, 0, 0)), ((-66, 0, -30), (-6, 0, 0), (0, 0, 0)))
    pose(arm, 33, -3, -3, 6, 0, 0, (0, 0, 0), (0, 0, 0), (0, -4, 0))
    pose(arm, 41)


def parts():
    M, J = mats(), rig()
    return M, J, foot(M) + trunk(M) + arms(J, M) + head(M) + scarf(M)


def recipe_dummy():
    R = {"hips": (0.2, 0.2), "spine": (0.15, 0.14), "chest": (0.19, 0.16), "neck": 0.07, "shoulder": 0.06, "elbow": 0.05, "wrist": 0.04, "hip": 0.05, "knee": 0.05, "ankle": 0.05, "toe": 0.03}
    M, J, P = parts()
    return J, R, M, P, H, {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Chop": chop_keys, "Combo2": sweep_keys, "Combo3": chop_keys}
