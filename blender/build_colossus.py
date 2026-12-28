"""熔爐巨像 Forgeheart, the lord of the ember ruins (build_monsters.py --char colossus).

The furnace that once cast the arena's sun is still alight, and it has put the ruins on: courses of dressed stone for a chest, a watch-tower on one
shoulder and a fallen arch across the other, chimneys down its back, and for a face the sun-king's, which used to look down from the gate. It goes
on its knuckles. Two iron doors with the sun cut through them keep the fire in - as long as they are shut.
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
from beast_parts import boxed, gait, turn_matrix, unit
from build_character import make_mat, mirror_joints
from sdf import ball, blend, cone, egg, tube

H = 3.45
A = lambda *p: np.array(p, dtype=float)                                                # noqa: E731

# ---- joints -----------------------------------------------------------------------------------------------------------------------------------------
HIPS, SPINE, CHEST = A(0, 0.48, 1.08), A(0, 0.38, 1.36), A(0, 0.16, 1.74)
NECK, SKULL = A(0, -0.42, 2.26), A(0, -0.66, 2.42)
SH, EL, WR, FIST = A(1.00, -0.02, 2.18), A(1.30, 0.14, 1.38), A(1.20, -0.26, 0.60), A(1.20, -0.36, 0.10)
HIP, KNEE, ANK, TOE = A(0.36, 0.52, 0.98), A(0.52, 0.22, 0.62), A(0.52, 0.48, 0.22), A(0.54, 0.02, 0.07)

# the mouth of the furnace: its own axes - u across, w up, d out of the chest
MOUTH = A(0, -0.605, 1.64)
OUT, UP = unit(A(0, -1, -0.12)), unit(A(0, -0.12, 1))
HALF, TOP, LOW = 0.30, 0.06, -0.25                             # an arch: straight sides from LOW to TOP, a half circle over them
at_mouth = lambda u, w, d=0.0: MOUTH + A(1, 0, 0) * u + UP * w + OUT * d               # noqa: E731


# where the chimneys stand: (seed, foot, way, length, radius, how much is broken off); the watch-tower on the left shoulder
STACKS = ((71, A(0.36, 0.40, 2.16), A(0.14, 0.50, 0.86), 0.92, 0.150, 0.0), (72, A(-0.34, 0.44, 2.14), A(-0.16, 0.52, 0.84), 0.66, 0.140, 0.16), (73, A(0.02, 0.62, 1.90), A(0.0, 0.80, 0.60), 0.56, 0.115, 0.05))
TOWER, TOWER_UP = A(0.90, 0.02, 2.02), unit(A(0.46, 0.06, 0.88))


def arch(P):
    """(how far outside the mouth's outline, w, d) of points."""
    q = P - MOUTH
    u, w, d = np.abs(q[:, 0]), q @ UP, q @ OUT
    round_ = np.hypot(u, w - TOP) - HALF
    square = np.maximum(u - HALF, LOW - w)
    return np.where(w > TOP, round_, square), w, d


def rig():
    J = mirror_joints({
        "hips": tuple(HIPS), "spine": tuple(SPINE), "chest": tuple(CHEST), "neck": tuple(NECK), "head": tuple(SKULL), "head_top": tuple(SKULL + A(0, -0.22, 0.42)),
        "shoulder.L": tuple(SH), "elbow.L": tuple(EL), "wrist.L": tuple(WR), "hand_end.L": tuple(FIST),
        "hip.L": tuple(HIP), "knee.L": tuple(KNEE), "ankle.L": tuple(ANK), "toe.L": tuple(TOE)})
    hinge = at_mouth(HALF, LOW, 0.03)
    tag = lambda name, at, way, parent: ([name], [at, at + unit(way) * 0.12], parent)                                  # places the game looks for: where the fire comes out, what it holds   # noqa: E731
    be.rig([([f"door.{s}"], [hinge * A(q, 1, 1), hinge * A(q, 1, 1) + UP * 0.5], "chest") for s, q in (("L", 1), ("R", -1))]
           + [tag("mouth", at_mouth(0, 0, 0.05), OUT, "chest"), tag("beacon", TOWER + TOWER_UP * 0.30, TOWER_UP, "shoulder.L"), tag("grip", FIST * A(-1, 1, 1) + A(0.0, -0.10, -0.16), (0, 0, -1), "hand.R")]
           + [tag(f"stack{k + 1}", b + unit(w) * L, w, "chest") for k, (_, b, w, L, _, _) in enumerate(STACKS)])
    return J


# ---- colours ------------------------------------------------------------------------------------------------------------------------------------------
def mats():
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **{"noise": 0.10, "noise_scale": 3, **k})                 # noqa: E731
    M = dict(
        stone=m("stone", "#95795A", 0.92, bump="stone", bump_strength=0.7), pale=m("pale", "#B0976F", 0.90, bump="stone", bump_strength=0.6),
        brown=m("brown", "#6C533E", 0.94, bump="stone", bump_strength=0.8), brick=m("brick", "#8A4B35", 0.92, bump="stone", bump_strength=0.7),
        core=m("core", "#2B211E", 0.85, bump="stone", bump_strength=1.0), kiln=m("kiln", "#3A1C14", 0.92, bump="stone", bump_strength=0.6),
        iron=m("iron", "#3B3A3D", 0.50, metal=0.85, bump="metal", bump_strength=0.6), bronze=m("bronze", "#C08F3C", 0.38, metal=0.9, bump="metal", bump_strength=0.25),
        fire=m("fire", "#FFB347", 0.5, noise=0.0, emit_strength=1.6), coal=m("coal", "#1D1514", 0.95, bump="stone", bump_strength=0.8),
        red=m("red", "#8E2622", 0.88, bump="wool", bump_strength=0.6), hemgold=m("hemgold", "#C79A45", 0.6, bump="cloth", bump_strength=0.3), grass=m("grass", "#9A8B45", 0.9, noise=0.2))
    moss = ("#444C24", "#66703A")
    for k, most in (("stone", 1.0), ("pale", 0.9), ("brown", 1.0), ("brick", 0.7)):
        p = mo.weathered(M[k], "#E2D2AE" if k != "brick" else "#C58A66", "#4E3D2D" if k != "brick" else "#4A241B", moss, soot="#3B2A22", most=most)
        mo.embers(p, 5.0, 0.050)
    p = mo.Paint(M["pale"])                                   # soot blown out over the arch
    p.lay(p.mul(p.step(p.add(p.attr("soot"), p.mul(p.math("SUBTRACT", p.noise(6, 5), 0.5), 0.8)), 0.30, 0.85), 0.80), "#2A1F1A")
    p = mo.Paint(M["core"])
    p.lay(p.mul(p.step(p.noise(9, 4), 0.45, 0.7), 0.6), "#4A3A34")
    mo.embers(p, 6.0, 0.055, where=p.add(0.35, p.mul(p.attr("warmth"), 0.45)), hot="#FF5A10", core="#FFB347")
    p = mo.Paint(M["fire"])                                   # white-hot, dark flakes swimming on it
    p.glow(p.step(p.noise(12, 5, 0.7), 0.36, 0.54), p.ramp(p.noise(8, 3), (0.34, "#E8480C"), (0.52, "#FF8A1E"), (0.70, "#FFE0A0")))
    p = mo.Paint(M["coal"])
    p.lay(p.mul(p.step(p.up(), 0.2, 0.9), 0.5), "#5A5350")    # ash on top
    p.glow(p.mul(p.step(p.noise(16, 5, 0.7), 0.44, 0.60), p.step(p.up(), 0.95, -0.2)), p.ramp(p.noise(10, 3), (0.36, "#C22C06"), (0.55, "#FF7A1A"), (0.72, "#FFC860")))
    p = mo.Paint(M["kiln"])                                   # glazed by its own heat: the deeper, the brighter
    p.glow(p.mul(p.step(p.attr("warmth"), 0.10, 1.0), p.add(0.45, p.mul(p.step(p.noise(5, 4), 0.35, 0.65), 0.55))), p.ramp(p.attr("warmth"), (0.0, "#7A1A04"), (0.45, "#F0560E"), (0.80, "#FFA63A"), (1.0, "#FFE2A0")), dark=False)
    p = mo.Paint(M["iron"])                                   # scale and rust, bare on the edges, glowing where the fire licks it
    p.lay(p.mul(p.step(p.noise(7, 5), 0.48, 0.70), 0.75), "#5E3522", 0.85)
    p.lay(p.mul(p.step(p.noise(21, 4), 0.55, 0.72), 0.55), "#7A4526", 0.9)
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(18, 4), 0.6)), 0.55, 0.85), 0.8), "#8C8A8C", 0.32)
    p.lay(p.mul(p.step(p.attr("pit"), 0.05, 0.55), 0.80), "#1A1310")
    p.glow(p.mul(p.step(p.add(p.attr("warmth"), p.mul(p.math("SUBTRACT", p.noise(9, 4), 0.5), 0.5)), 0.45, 1.0), 0.75), "#FF4A0A", dark=False)
    p = mo.Paint(M["bronze"])
    p.lay(p.mul(p.step(p.noise(8, 5), 0.52, 0.70), 0.60), "#4E6B52", 0.8)
    p.lay(p.mul(p.step(p.noise(4, 4), 0.50, 0.75), 0.5), "#6B4A22")
    p = mo.Paint(M["red"])                                    # the ruins' sun in gold; faded, singed below
    p.lay(p.mul(p.step(p.noise(5, 5), 0.45, 0.72), 0.5), "#6A1D1A")
    k = mo.sunburst(p, (0, 0, 0.80), 0.062, 0.135, 12, 0.024, 0.6, ring=(0.045,), front=9.0)
    p.lay(p.mul(k, p.step(p.noise(24, 3), 0.30, 0.48)), "#C9A04E")
    p.lay(p.mul(p.step(p.add(p.height(), p.mul(p.noise(7, 4), 0.14)), 0.52, 0.40), 0.75), "#2A1512")
    return M


# ---- stone laid in courses ------------------------------------------------------------------------------------------------------------------------------------
def slab(c, r, p=2.8, rot=None):
    """An ellipsoid with its corners pushed out (p = 2: an ellipsoid; more: nearer a box), about true to distance."""
    c, r = np.asarray(c, dtype=float), np.asarray(r, dtype=float)
    R = np.eye(3) if rot is None else mo.turned(rot)

    def f(P):
        q = np.abs((P - c) @ R) / r + 1e-9
        k = (q ** p).sum(1) ** (1 / p)
        g = (q / k[:, None]) ** (p - 1) / r
        return (k - 1) / np.linalg.norm(g, axis=1)
    return f


LEAN = unit(A(0, -0.40, 1.0))
FOOT = A(0, 0.52, 0.94)
LIMITS = (0.30, 0.62)                                          # where the courses go from hips to spine to chest


def torso():
    return boxed(blend(0.26, slab((0, -0.02, 1.90), (0.86, 0.60, 0.58), 2.7, (-14, 0, 0)), slab((0, 0.34, 1.30), (0.56, 0.47, 0.42), 2.5), egg((0, 0.30, 2.18), (0.62, 0.40, 0.34))), (-1.0, -0.75, 0.8), (1.0, 0.95, 2.65))


def masonry(name, T, root, axis, cuts, around, M, bone, seed, depth=0.13, gap=0.010, soft=0.016, tris=300, step=0.0135, heat=None, skip=None, cut=None, mixed=(0.50, 0.32, 0.18), front=0.0, rough=0.008):
    """Blocks laid round `axis` in courses, each cut to the field T and bonded over the joints of the one below. cuts: where along the axis one
    course ends and the next begins; around(s): how many go round; bone: its name, or of(s); skip(place) -> leave it out; cut: a field taken out of all."""
    rng, axis = np.random.default_rng(seed), unit(axis)
    u = unit(np.cross(axis, (1.0, 0, 0) if abs(axis[0]) < 0.8 else (0, 1.0, 0)))
    v = np.cross(axis, u)
    out = []
    for i, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
        n = around(0.5 * (s0 + s1))
        a = front + (np.arange(n) + 0.5 * (i % 2) + rng.uniform(-0.13, 0.13, n)) * 2 * math.pi / n
        for a0, a1 in zip(a, np.append(a[1:], a[0] + 2 * math.pi)):
            mid, half, sm, hs = (a0 + a1) / 2, (a1 - a0) / 2, (s0 + s1) / 2, (s1 - s0) / 2
            d = math.cos(mid) * u + math.sin(mid) * v
            side = np.cross(axis, d)
            c = root + axis * sm
            hit = sdf.cast(T, np.array([c + d * 1.6]), -d, 1.6)[0][0]
            if skip is not None and skip(hit):
                continue
            rho = (hit - c) @ d
            wide, proud, shift = rho * math.sin(min(half, 1.4)), rng.uniform(-0.012, 0.022), rng.uniform(0, 50, 3)
            N = sdf.normals(T, hit[None])[0]
            corners = []
            for k in rng.permutation(4)[:rng.integers(2, 5)]:        # corners knocked off
                p, q = ((1, 1), (1, -1), (-1, 1), (-1, -1))[k]
                n_ = unit(axis * p * rng.uniform(0.4, 1.2) + side * q * rng.uniform(0.4, 1.2) + N * rng.uniform(0.3, 1.0))
                corners.append((n_, (hit + axis * p * hs + side * q * wide * 0.95) @ n_ - rng.uniform(0.018, 0.075)))

            def f(P, mid=mid, half=half, sm=sm, hs=hs, proud=proud, corners=corners, shift=shift, d=d):
                q = P - root
                x, y, t = q @ u, q @ v, T(P) - proud
                z = np.abs(q @ axis - sm) - hs + gap
                b = np.arctan2(y, x) - mid
                b = np.abs(np.arctan2(np.sin(b), np.cos(b)))
                w = np.hypot(x, y) * np.sin(np.clip(b - half, -1.5, 1.5)) + gap
                e = mo.smax(mo.smax(z, w, soft), mo.smax(t, -t - depth, soft), soft)
                for n_, far in corners:
                    e = mo.smax(e, P @ n_ - far, soft)
                if cut is not None:
                    e = mo.smax(e, -cut(P), 0.012)
                return e + rough * mo.fbm(P * 7 + shift, 3, seed)
            reach = np.abs(axis) * hs + np.abs(side) * wide * 1.12 + np.abs(d) * (0.10 + 0.6 * hs) + 0.03
            f.centre, f.reach = hit - d * 0.04, reach
            g = np.stack(np.meshgrid(*[np.linspace(-1, 1, 9)] * 3, indexing="ij"), -1).reshape(-1, 3) * reach + f.centre
            if (f(g) < -0.004).sum() < 4:
                continue
            k = rng.choice(3, p=np.array(mixed) / sum(mixed))
            size = np.clip(4 * hs * wide / 0.05, 0.5, 2.0)
            o = mo.piece(name, f, M[("stone", "pale", "brown")[k]], round(tris * size), step, heat=heat if heat is not None else 0.0, keep=lambda P, f=f: T(P) > -0.62 * depth)
            out.append((o, bone(sm) if callable(bone) else bone))
    return out


def seams(T, most=0.9, hot=None):
    """Warmth for blocks: what lies deep in the joints is hot, and more so near `hot` [(place, radius, how much), ...]."""
    def heat(P):
        t = most * (1 - sdf.step(T(P), -0.085, -0.012))
        for c, r, k in hot or ():
            t = np.maximum(t, k * (1 - sdf.step(np.linalg.norm(P - c, axis=1), 0.35 * r, r)))
        return t
    return heat


# ---- the furnace ----------------------------------------------------------------------------------------------------------------------------------------
def furnace(M, T):
    out = []
    hole = lambda P: np.maximum(arch(P)[0] - 0.150, -arch(P)[2] - 0.45)                                              # noqa: E731
    of = lambda s: "hips" if s < LIMITS[0] else "spine" if s < LIMITS[1] else "chest"                               # noqa: E731
    cuts = [0.0, 0.155, 0.30, 0.46, 0.62, 0.80, 0.98, 1.15, 1.31, 1.46, 1.60, 1.76]
    socket = lambda p: abs(p[0]) > 0.72 and math.hypot(p[1] - SH[1], p[2] - SH[2] + 0.06) < 0.25                                                              # noqa: E731
    gone = lambda p: socket(p) or arch(p[None])[0][0] < 0.075 and p[1] < -0.2 or p[2] > 2.12 and p[1] < -0.26 and abs(p[0]) < 0.25      # (under the head)   # noqa: E731
    out += masonry("block", T, FOOT, LEAN, cuts, lambda s: 9 if s < 0.30 else 11 if s < 0.62 else 14 if s < 1.15 else 11 if s < 1.31 else 9 if s < 1.46 else 7 if s < 1.60 else 5, M, of, 11,
                   heat=seams(T, 0.85, [(MOUTH, 0.80, 0.55)]), skip=gone, cut=hole)
    # the arch round the mouth: wedges, a keystone with the sun on it, a sill
    n, a0 = 9, math.pi / 9
    rings = []
    for k in range(n):
        g = a0 * (k + 0.5)
        rings.append((g, 0.5 * a0, k == n // 2))
    for k, (g, h, key) in enumerate(rings):
        c = at_mouth(math.cos(g) * (HALF + 0.085), TOP + math.sin(g) * (HALF + 0.085), -0.03)
        w = (HALF + 0.085) * math.sin(h)
        half = (w * 0.90, 0.135 + 0.02 * key, 0.088 + 0.030 * key)
        rot = (0, 90 - math.degrees(g), 0)
        f = mo.stone(300 + k, c + UP * 0.012 * key + OUT * (0.045 * key + 0.012 * (k % 2)), half, rot, (1.30, 1.0), 7, 0.016, 0.006)
        out.append((soot(mo.piece("voussoir", f, M["pale"], 620 + 300 * key, 0.0105, heat=near_mouth)), "chest"))
    for s in (-1, 1):
        for k, z in enumerate((-0.045, -0.185)):
            f = mo.stone(320 + k + 4 * s, at_mouth(s * (HALF + 0.090), z + TOP - 0.03, -0.03 + 0.01 * k), (0.088, 0.135, 0.070), (0, 0, 0), 1.0, 7, 0.016, 0.006)
            out.append((soot(mo.piece("jamb", f, M["pale" if k else "stone"], 520, 0.0105, heat=near_mouth)), "chest"))
    f = mo.stone(331, at_mouth(0, LOW - 0.062, 0.015), (0.430, 0.170, 0.058), (0, 0, 0), (0.98, 0.94), 9, 0.018, 0.006)
    out.append((soot(mo.piece("sill", f, M["stone"], 1100, 0.0105, heat=near_mouth)), "chest"))
    out.append((sun_boss(M), "chest"))
    # inside: a bowl of glazed brick, and the coals
    rows, m = [], 40
    line = outline(m, 0.012)
    for j in range(11):
        t = j / 10 * math.pi / 2
        s, d = math.cos(t) ** 0.6 if j < 10 else 0.0, -0.44 * math.sin(t)
        rows.append([at_mouth(p[0] * s, TOP * 0.2 + (p[1] - TOP * 0.2) * s, 0.0 + d) for p in line])
    o = ip.grid_mesh("kiln", rows, M["kiln"], closed=True)
    o = faced(o, at_mouth(0, 0, 0.1))
    mo.note(o, "warmth", np.clip(-((sdf.points(o) - MOUTH) @ OUT) / 0.36, 0, 1))
    out.append((o, "chest"))
    rng = np.random.default_rng(4)
    for k in range(22):
        u, d = rng.uniform(-0.23, 0.23), rng.uniform(-0.34, -0.06)
        r = rng.uniform(0.040, 0.070)
        c = at_mouth(u, LOW + 0.030 + 0.16 * max(0, 1 - abs(u) / 0.26) * (-d / 0.3) * rng.uniform(0.3, 1.0), d)
        out.append((mo.piece("coal", mo.stone(340 + k, c, (r, r * 0.9, r * 0.75), tuple(rng.uniform(-40, 40, 3)), 0.9, 6, 0.012, 0.004), M["coal"], 130, 0.012), "chest"))
    f = lambda P: np.maximum(np.linalg.norm((P - at_mouth(0, LOW + 0.02, -0.21)) * (1, 1.3, 2.6), axis=1) - 0.26 + 0.02 * mo.fbm(P * 14, 3, 4), -(P - at_mouth(0, LOW - 0.01, 0)) @ UP)        # noqa: E731
    boxed(f, at_mouth(-0.29, LOW - 0.03, 0.02) - A(0, 0, 0.06), at_mouth(0.29, LOW + 0.16, -0.46))
    f.reach = np.abs(f.reach)
    out.append((mo.piece("bed", f, M["fire"], 700, 0.014), "chest"))
    return out


def near_mouth(P):
    a, _, d = arch(P)
    return 0.62 * (1 - sdf.step(a, 0.0, 0.10)) * sdf.step(-d, -0.06, 0.05)


def soot(o):
    """How black the smoke has made it: over the mouth most."""
    P = sdf.points(o)
    a, w, _ = arch(P)
    return mo.note(o, "soot", np.clip(1 - a / 0.24, 0, 1) * sdf.step(w, -0.05, 0.30))


def outline(n, inset=0.0):
    """The mouth's outline, `n` points from the lower right round over the top to the lower left and back along the sill."""
    r = HALF - inset
    pts = [(r, LOW + inset), (r, TOP)] + [(r * math.cos(g), TOP + r * math.sin(g)) for g in np.linspace(0, math.pi, 25)[1:-1]] + [(-r, TOP), (-r, LOW + inset), (r, LOW + inset)]
    P = np.array(pts)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    t = np.linspace(0, L[-1], n, endpoint=False)
    return np.stack([np.interp(t, L, P[:, 0]), np.interp(t, L, P[:, 1])], axis=1)


def faced(o, eye):
    """Every face turned toward `eye`."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    from mathutils import Vector
    e = Vector(tuple(eye))
    for f in bm.faces:
        f.normal_update()
        if f.normal.dot(e - f.calc_center_median()) < 0:
            f.normal_flip()
    bm.to_mesh(o.data)
    bm.free()
    return o


def sun_boss(M):
    """The sun of the ruins on the keystone, in bronze."""
    c = at_mouth(0, TOP + HALF + 0.115, 0.165)
    f = lambda P: rays(P, c, 0.040, 0.082, 8, 0.020, 0.014)                                                          # noqa: E731
    boxed(f, c - A(0.10, 0.05, 0.10), c + A(0.10, 0.05, 0.10))
    return mo.piece("boss", f, M["bronze"], 900, 0.0055)


def rays(P, c, r, R, n, w, thick):
    """A sun as a plate: a disc and n tapering rays."""
    q = P - c
    x, z, d = q[:, 0], q @ UP, q @ OUT
    rho, g = np.hypot(x, z), np.arctan2(x, z)
    s = 2 * math.pi / n
    off = rho * np.abs(np.sin((g + s / 2) % s - s / 2))
    ray = np.maximum(off - w * np.clip((R - rho) / (R - 0.6 * r), 0, 1) * 0.5, rho - R)
    flat = np.minimum(rho - r, ray)
    return mo.smax(flat, np.abs(d) - thick * (1 + 0.6 * np.clip(1 - rho / r, 0, 1)), 0.005)


def doors(M):
    """Two leaves, and the sun cut right through them."""
    out = []
    c = at_mouth(0, TOP - 0.045, 0.045)
    n = 12

    def sun(P):                                               # what is cut out: rays, and a ring in the middle
        q = P - c
        x, z = q[:, 0], q @ UP
        rho, g = np.hypot(x, z), np.arctan2(x, z)
        s = 2 * math.pi / n
        k = np.round((g - s / 2) / s)
        b = g - (k + 0.5) * s
        far = np.where(k % 2 == 0, 0.222, 0.182)
        ray = np.maximum(rho * np.abs(np.sin(b)) - 0.0175 * np.clip((far + 0.03 - rho) / 0.14, 0.25, 1.0), np.maximum(rho - far, 0.108 - rho))
        ring = np.maximum(np.abs(rho - 0.062) - 0.013, 0.012 - np.abs(x))
        return np.minimum(ray, ring)

    def leaf(P):
        a, w, d = arch(P)
        x = (P - MOUTH)[:, 0]
        flat = np.maximum(a + 0.016, 0.005 - x)
        d0 = d - 0.045
        plate = mo.smax(flat, np.abs(d0) - 0.015, 0.006)
        rim = mo.smax(mo.smax(np.maximum(flat, -(a + 0.052)), -flat - 0.040, 0.003), np.abs(d0 - 0.006) - 0.022, 0.006)              # a frame all round
        edge = mo.smax(np.maximum(flat, x - 0.030), np.abs(d0 - 0.006) - 0.022, 0.006)
        strap = np.min([mo.smax(mo.smax(np.maximum(flat, 0.115 - x), np.abs(w - z) - 0.021, 0.004), np.abs(d0 - 0.010) - 0.020, 0.005) for z in (-0.205, 0.005 + TOP)], axis=0)
        body = mo.smax(plate, -sun(P), 0.004)
        return np.minimum(np.minimum(body, rim), np.minimum(edge, strap)) + 0.0015 * mo.fbm(P * 30, 3, 6)
    lo, hi = at_mouth(-0.01, LOW, -0.03), at_mouth(HALF + 0.01, TOP + HALF, 0.10)
    boxed(leaf, np.minimum(lo, hi) - 0.05, np.maximum(lo, hi) + 0.05)
    o = mo.piece("leaf", leaf, M["iron"], 5200, 0.0062, heat=lambda P: 0.75 * (1 - sdf.step(np.linalg.norm(P - c, axis=1), 0.06, 0.25)) * (((P - MOUTH) @ OUT) < 0.050), wear=0.006, rounds=1)
    o["texel"] = 1.5
    out.append((o, "door.L"))
    for x, w in [(HALF - 0.034, z) for z in (-0.12, -0.03)] + [((HALF - 0.034) * math.cos(g), TOP + (HALF - 0.034) * math.sin(g)) for g in (0.42, 0.80, 1.18)] + [(0.155, -0.205), (0.235, -0.205), (0.235, 0.065), (0.10, LOW + 0.036)]:
        out.append((fp.stud("rivet", at_mouth(x, w, 0.074), 0.0125, M["iron"], OUT), "door.L"))
    for z in (-0.205, 0.065):                                 # the hinges
        out.append((fp.rope("hinge", [at_mouth(HALF + 0.004, z - 0.045, 0.058), at_mouth(HALF + 0.004, z + 0.045, 0.058)], 0.026, M["iron"], sides=10), "chest"))
    ring = [at_mouth(0.052 + 0.030 * math.cos(g), -0.160 + 0.034 * math.sin(g), 0.082) for g in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
    out.append((fp.rope("handle", ring, 0.0075, M["iron"], closed=True, sides=6), "door.L"))
    other = mo.mirrored(out)
    return out + other


# ---- the shoulders ------------------------------------------------------------------------------------------------------------------------------------------
def tower(M):
    """Left: the head of a watch-tower, its battlements up, a beacon in it."""
    w, base = TOWER_UP, TOWER
    u = unit(np.cross(w, (0, 1, 0)))
    v = np.cross(w, u)
    r, L = 0.405, 0.44
    T = lambda P: np.hypot((P - base) @ u, (P - base) @ v) - r - 0.055 * sdf.step((P - base) @ w, 0.27, 0.33)      # (it spreads under the parapet)   # noqa: E731
    warm = lambda P: np.clip(0.85 * (1 - sdf.step(T(P), -0.09, -0.02)), 0, 1)                                          # noqa: E731
    out = masonry("tower", T, base, w, [-0.14, 0.0, 0.13, 0.255, 0.38], lambda s: 9 if s < 0.255 else 11, M, "shoulder.L", 51, depth=0.12, heat=warm, mixed=(0.4, 0.5, 0.1), tris=320, step=0.0125,
                  skip=lambda p: (p - base) @ w < 0.05 and p[0] < 0.72)
    for k in range(7):                                        # merlons, one of them gone
        if k == 2:
            continue
        g = 2 * math.pi * (k + 0.5) / 7
        d = math.cos(g) * u + math.sin(g) * v
        c = base + w * (L + 0.02 - 0.05 * (k == 5)) + d * (r - 0.012)
        f = turned_stone(60 + k, c, (0.062, 0.118, 0.105 - 0.045 * (k == 5)), np.stack([d, np.cross(w, d), w], 1), 0.95, 8)
        out.append((mo.piece("merlon", f, M["pale" if k % 3 else "stone"], 420, 0.0115), "shoulder.L"))
    floor = lambda P: mo.smax(np.hypot((P - base) @ u, (P - base) @ v) - r + 0.085, np.abs((P - base) @ w - 0.27) - 0.05, 0.02) + 0.02 * mo.fbm(P * 12, 3, 8)       # noqa: E731
    floor.centre, floor.reach = base + w * 0.27, np.abs(w) * 0.05 + 0.36
    out.append((mo.piece("beacon", floor, M["fire"], 700, 0.016), "shoulder.L"))
    band = [base + w * 0.205 + (math.cos(g) * u + math.sin(g) * v) * (r + 0.020) for g in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    out.append((hoop("hoop", band, w, 0.036, 0.014, M["iron"]), "shoulder.L"))
    for g in np.linspace(0, 2 * math.pi, 12, endpoint=False):
        d = math.cos(g) * u + math.sin(g) * v
        out.append((fp.stud("rivet", base + w * 0.205 + d * (r + 0.032), 0.013, M["iron"], d), "shoulder.L"))
    return out


def turned_stone(seed, c, half, R, taper=1.0, chips=8, soft=0.016, rough=0.006):
    """mo.stone with its axes given as a matrix."""
    s = mo.stone(seed, (0, 0, 0), half, (0, 0, 0), taper, chips, soft, rough)
    c = np.asarray(c, dtype=float)
    f = lambda P: s((P - c) @ R)                                                                                  # noqa: E731
    f.centre, f.reach = c, np.abs(R) @ s.reach
    return f


def hoop(name, path, axis, w, t, mat):
    """An iron band: a flat hoop round `axis` through the points of path."""
    P = np.array(path)
    c = P.mean(0)
    d = P - c
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    axis = unit(axis)
    rows = [[p - axis * w, p + o * t * 0.7 - axis * w, p + o * t - axis * w * 0.7, p + o * t + axis * w * 0.7, p + o * t * 0.7 + axis * w, p + axis * w] for p, o in zip(P, d)]
    rows.append(rows[0])
    o = ip.grid_mesh(name, rows, mat, closed=True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 35)
    return o


def fallen_arch(M):
    """Right: a piece of an arch lying across the shoulder, still holding together; grass has taken root on it."""
    out = []
    c, axis = A(-0.98, 0.02, 1.98), unit(A(-0.90, 0.0, 0.42))                   # (the axis it bends round)
    fw = unit(np.cross(axis, (0, 0, 1.0)))                                        # toward the front or back
    if fw[1] > 0:
        fw = -fw
    up = np.cross(fw, axis)
    up = up if up[2] > 0 else -up
    r = 0.47
    angles = np.radians([-14, 20, 54, 90, 126, 160, 192])
    for k, g in enumerate(angles):
        d = math.cos(g) * fw + math.sin(g) * up
        t = -math.sin(g) * fw + math.cos(g) * up
        key = k == 3
        f = turned_stone(80 + k, c + d * (r + 0.02 * key) + axis * (0.02 * (k % 2)), (0.128, 0.285 + 0.03 * key - 0.03 * (k in (0, 6)), 0.118 + 0.028 * key), np.stack([t, axis, d], 1), (1.32, 1.02), 9, 0.018, 0.008)
        out.append((mo.piece("rib", f, M["pale" if k % 2 else "stone"], 1150, 0.0125, heat=lambda P: 0.85 * (1 - sdf.step(np.linalg.norm((P - c) - np.outer((P - c) @ axis, axis), axis=1), r - 0.14, r - 0.04))), "shoulder.R"))
    for g in (37, 143):                                       # cramps of iron over the joints
        a = math.radians(g)
        d, t = math.cos(a) * fw + math.sin(a) * up, -math.sin(a) * fw + math.cos(a) * up
        for y in (-0.15, 0.15):
            p = c + d * (r + 0.128) + axis * y
            out.append((fp.rope("cramp", [p - t * 0.115 - d * 0.045, p - t * 0.100 + d * 0.006, p + t * 0.100 + d * 0.006, p + t * 0.115 - d * 0.045], 0.017, M["iron"], sides=6), "shoulder.R"))
    top = c + up * (r + 0.13)
    out += tuft(M, top + fw * 0.17 + axis * 0.10, unit(up + fw * 0.4), 26, 5, "shoulder.R") + tuft(M, top - fw * 0.20 - axis * 0.12, unit(up - fw * 0.4), 18, 6, "shoulder.R")
    return out


def tuft(M, at, n, count, seed, bone, tall=(0.12, 0.26)):
    """Dry grass."""
    rng, out = np.random.default_rng(seed), []
    u = unit(np.cross(n, (1.0, 0, 0)))
    v = np.cross(n, u)
    for k in range(count if bc.DETAIL > 0.6 else count // 2):
        g, r = rng.uniform(0, 2 * math.pi), rng.uniform(0, 0.075)
        b = at + (u * math.cos(g) + v * math.sin(g)) * r - n * 0.02
        g, L = rng.uniform(0, 2 * math.pi), rng.uniform(*tall)
        d = (u * math.cos(g) + v * math.sin(g)) * rng.uniform(0.25, 0.75)
        side = unit(np.cross(d, n)) * (0.008 if bc.DETAIL > 0.6 else 0.012)
        rows = []
        for t in (0.0, 0.5, 1.0):
            p = b + (d * t * t + n * (t - 0.25 * t * t)) * L
            q = side * (1 - 0.85 * t)
            rows.append([p - q, p + unit(d) * 0.003 * (1 - t), p + q, p - unit(d) * 0.003 * (1 - t)])
        o = ip.grid_mesh("grass", rows, M["grass"], closed=True)
        o["cloth"] = True
        out.append((o, bone))
    return out


# ---- the back --------------------------------------------------------------------------------------------------------------------------------------------
def brickwork(axis_at, w, u, v, rise, n, deep=0.007, width=0.008):
    """Joints of bricks round a stack, as a height to take off its face."""
    def cut(P):
        q = P - axis_at
        z, g = q @ w, np.arctan2(q @ v, q @ u)
        row = np.floor(z / rise)
        flat = np.abs((z / rise) % 1 - 0.0)
        flat = np.minimum(flat, 1 - flat) * rise
        s = (g / (2 * math.pi) * n + 0.5 * (row % 2)) % 1
        up = np.minimum(s, 1 - s) * 2 * math.pi / n * np.hypot(q @ u, q @ v)
        k = np.minimum(flat, up) / width
        return deep * np.clip(1 - k * k, 0, 1)
    return cut


def chimneys(M, T):
    out = []
    for seed, base, way, L, r, broken in STACKS:
        w = unit(way)
        u = unit(np.cross(w, (1.0, 0.2, 0)))
        v = np.cross(w, u)
        joints = brickwork(base, w, u, v, 0.072, 9)
        rng = np.random.default_rng(seed)
        lost = unit(w + u * rng.uniform(-0.8, 0.8) + v * 0.7)

        def f(P, base=base, w=w, u=u, v=v, L=L, r=r, joints=joints, lost=lost, broken=broken, seed=seed):
            q = P - base
            z, rho = q @ w, np.hypot(q @ u, q @ v)
            R = r * (1.06 - 0.12 * np.clip(z / L, 0, 1)) + 0.030 * sdf.step(z, L - 0.130, L - 0.115) + 0.014 * sdf.step(z, L - 0.060, L - 0.045)       # corbelled out at the top
            side = rho - R + joints(P)
            d = mo.smax(side, z - L, 0.010)
            d = mo.smax(d, -mo.smax(rho - 0.64 * r, L - 0.22 - z, 0.01), 0.010)
            if broken:
                d = mo.smax(d, q @ lost - (L * (w @ lost) - broken), 0.012)
            return mo.smax(d, -z - 0.12, 0.01) + 0.005 * mo.fbm(P * 11 + seed, 3, seed)
        f.centre, f.reach = base + w * (L - 0.10) / 2, np.abs(w) * (L + 0.14) / 2 + r * 1.35
        hot = lambda P, base=base, w=w, u=u, v=v, L=L, r=r: 0.95 * sdf.step((P - base) @ w, L - 0.34, L - 0.12) * (1 - sdf.step(np.hypot((P - base) @ u, (P - base) @ v), 0.60 * r, 0.90 * r))                      # noqa: E731
        o = mo.piece("stack", f, M["brick"], 4600 if L > 0.8 else 3400, 0.0098, heat=hot)
        out.append((o, "chest"))
        g = lambda P, base=base, w=w, u=u, v=v, L=L, r=r: mo.smax(np.hypot((P - base) @ u, (P - base) @ v) - 0.66 * r, np.abs((P - base) @ w - L + 0.20) - 0.03, 0.01)                 # noqa: E731
        g.centre, g.reach = base + w * (L - 0.20), np.full(3, 0.7 * r + 0.03)
        out.append((mo.piece("glow", g, M["fire"], 160, 0.014), "chest"))
        for z in (0.30 * L, 0.68 * L):
            ring = [base + w * z + (math.cos(a) * u + math.sin(a) * v) * (r * (1.06 - 0.12 * z / L) + 0.004) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
            out.append((hoop("strap", ring, w, 0.020, 0.012, M["iron"]), "chest"))
        for k in range(5):                                    # stones packed round its foot
            a = 2 * math.pi * k / 5 + seed
            c = base + (math.cos(a) * u + math.sin(a) * v) * (r + 0.055)
            c = sdf.snap(T, c[None], 0.0, steps=12, most=0.06)[0]
            out.append((mo.piece("wedge", mo.stone(seed * 7 + k, c, (0.075, 0.075, 0.065), tuple(rng.uniform(-30, 30, 3)), 0.85, 8, 0.016), M["brown" if k % 2 else "stone"], 260, 0.0125), "chest"))
    out += tuft(M, sdf.snap(T, A(0.02, 0.36, 2.45)[None], 0.0, steps=14, most=0.08)[0], unit(A(0, 0.3, 1)), 24, 9, "chest")
    return out


# ---- the lava that holds it together ---------------------------------------------------------------------------------------------------------------------------
def core(M, T):
    lump_ = lambda f, k=0.022: (lambda P: f(P) + k * mo.fbm(P * 8, 3, 9))                                              # noqa: E731
    out = []
    hole = lambda P: np.maximum(arch(P)[0] - 0.05, -arch(P)[2] - 0.52)                                               # noqa: E731
    f = lump_(lambda P: mo.smax(T(P) + 0.075, -hole(P), 0.02))
    o = mo.piece("core", f, M["core"], 5200, 0.024, heat=1.0, box=((-0.95, -0.70, 0.80), (0.95, 0.90, 2.60)), keep=lambda P: arch(P)[0] > 0.03)
    s = (sdf.points(o) - FOOT) @ LEAN
    a, b = sdf.step(s, LIMITS[0] - 0.05, LIMITS[0] + 0.05), sdf.step(s, LIMITS[1] - 0.05, LIMITS[1] + 0.05)
    sdf.skin(o, {"hips": 1 - a, "spine": a * (1 - b), "chest": b})
    out.append((o, "skinned"))
    f = lump_(tube([(0, -0.12, 2.28, 0.23), (0, -0.48, 2.34, 0.21), (0, -0.68, 2.50, 0.16)]))
    n = mo.piece("throat", f, M["core"], 900, 0.020, heat=1.0, box=((-0.34, -0.9, 1.80), (0.34, 0.15, 2.62)))
    mo.bend(n, [("chest", A(0, -0.1, 2.1)), ("neck", NECK), ("head", SKULL), (None, SKULL + A(0, -0.2, 0.1))], 0.08)
    out.append((n, "skinned"))
    arm = [("shoulder.L", A(0.60, 0.02, 2.02)), ("upper_arm.L", SH), ("forearm.L", EL), ("hand.L", WR), (None, WR * 0.4 + FIST * 0.6)]
    f = lump_(tube([(*p, r) for (_, p), r in zip(arm, (0.26, 0.255, 0.170, 0.175, 0.12))]))
    a = mo.piece("core_arm", f, M["core"], 2200, 0.022, heat=0.9, box=((0.25, -0.70, 0.10), (1.70, 0.50, 2.60)))
    mo.bend(a, arm, 0.09)
    leg = [("hips", A(0.18, 0.50, 1.06)), ("thigh.L", HIP), ("shin.L", KNEE), ("foot.L", ANK), (None, ANK * 0.4 + TOE * 0.6)]
    f = lump_(tube([(*p, r) for (_, p), r in zip(leg, (0.22, 0.215, 0.165, 0.150, 0.10))]))
    l = mo.piece("core_leg", f, M["core"], 1500, 0.022, heat=0.8, box=((-0.10, -0.20, 0.0), (0.90, 0.90, 1.36)))
    mo.bend(l, leg, 0.07)
    pair = [(a, "skinned"), (l, "skinned")]
    return out + pair + mo.mirrored(pair)


# ---- the head: a fallen statue's --------------------------------------------------------------------------------------------------------------------------------
FACE = SKULL + A(0, -0.215, 0.155)


def head(M):
    """The sun-king from over the gate: a straight nose, blind eyes, a beard in tiers; a blow has taken one side of the crown of his head."""
    c, out = FACE, []
    X = lambda x, y, z: c + A(x, y, z)                                                                              # noqa: E731
    skull = egg(X(0, 0.055, 0.060), (0.212, 0.245, 0.215))
    mask = slab(X(0, -0.055, -0.045), (0.170, 0.165, 0.205), 2.5)
    cheeks = [egg(X(s * 0.105, -0.150, -0.055), (0.052, 0.050, 0.060)) for s in (-1, 1)]
    brow = [tube([X(s * 0.012, -0.222, 0.050).tolist() + [0.025], X(s * 0.075, -0.222, 0.078).tolist() + [0.026], X(s * 0.150, -0.165, 0.052).tolist() + [0.022]]) for s in (-1, 1)]
    nose = blend(0.022, cone(X(0, -0.215, 0.050), X(0, -0.292, -0.060), 0.019, 0.030), ball(X(-0.026, -0.258, -0.066), 0.020), ball(X(0.026, -0.258, -0.066), 0.020))
    f = blend(0.05, skull, mask, *cheeks)
    f = blend(0.022, f, *brow)
    f = blend(0.020, f, nose)
    holes = blend(0.004, *[egg(X(s * 0.076, -0.232, 0.002), (0.050, 0.050, 0.029), mo.turned((0, -9 * s, 0))) for s in (-1, 1)])
    f = sdf.carve(f, holes, 0.014)
    lids = [cone(X(s * 0.035, -0.206, 0.026), X(s * 0.124, -0.176, 0.016), 0.012, 0.011) for s in (-1, 1)]
    f = blend(0.010, f, *lids)
    lips = blend(0.008, tube([(*X(-0.050, -0.205, -0.126), 0.010), (*X(0, -0.224, -0.119), 0.014), (*X(0.050, -0.205, -0.126), 0.010)]), tube([(*X(-0.040, -0.203, -0.148), 0.010), (*X(0, -0.220, -0.150), 0.016), (*X(0.040, -0.203, -0.148), 0.010)]))
    f = blend(0.014, f, lips)
    face0 = f
    # the beard: four tiers of upright curls, each standing out over the one below
    shape = blend(0.05, slab(X(0, -0.115, -0.235), (0.150, 0.105, 0.120), 2.6), slab(X(0, -0.145, -0.350), (0.115, 0.080, 0.130), 2.6), *[egg(X(s * 0.150, -0.050, -0.100), (0.045, 0.090, 0.140)) for s in (-1, 1)])

    def beard(P):
        q = P - c
        z = q[:, 2]
        tier = (-(z + 0.105) / 0.082)
        u = tier % 1.0
        g = np.arctan2(q[:, 0], -(q[:, 1] - 0.02))
        n = g * 13 + 0.5 * np.floor(tier)
        curl = np.abs(np.sin(math.pi * n))
        d = shape(P) - 0.016 * (0.25 + 0.75 * u) - 0.012 * np.sqrt(np.clip(curl, 0, 1)) * np.clip(3 * (1 - u), 0, 1)
        mouth = np.linalg.norm((q - (0, -0.205, -0.132)) / (0.072, 0.08, 0.036), axis=1) - 1
        return mo.smax(d, -0.04 * mouth, 0.012)
    tash = blend(0.010, *[tube([(*X(s * 0.010, -0.232, -0.098), 0.016), (*X(s * 0.062, -0.218, -0.112), 0.018), (*X(s * 0.105, -0.190, -0.160), 0.014), (*X(s * 0.118, -0.185, -0.195), 0.006)]) for s in (-1, 1)])
    # what the blow took: the right side of his brow and crown
    lost = lambda P: np.maximum(0.128 - (P - c) @ unit(A(-0.82, -0.34, 0.46)), 0.012 - (P - c)[:, 2]) + 0.022 * mo.fbm(P * 9, 3, 21)          # noqa: E731

    def whole(P):
        d = sdf.smin(sdf.smin(face0(P), beard(P), 0.012), tash(P), 0.010)
        d = mo.smax(d, -lost(P), 0.010)
        return d + 0.004 * mo.fbm(P * 12, 3, 3)
    boxed(whole, c - A(0.27, 0.33, 0.52), c + A(0.27, 0.33, 0.31))
    warm = lambda P: np.maximum(0.95 * (1 - sdf.step(lost(P), 0.01, 0.12)), 0.8 * (1 - sdf.step(np.abs(holes(P)), 0.004, 0.030)))                                                       # noqa: E731
    o = mo.piece("face", whole, M["pale"], 9500, 0.0085, heat=warm, wear=0.010)
    o["texel"], o["least"] = 1.6, 0.55
    out.append((o, "head"))
    brain = lambda P: egg(X(0, 0.04, 0.050), (0.186, 0.215, 0.190))(P) + 0.020 * mo.fbm(P * 12, 3, 5)                       # noqa: E731
    boxed(brain, c - A(0.22, 0.20, 0.17), c + A(0.22, 0.29, 0.27))
    out.append((mo.piece("ember", brain, M["core"], 900, 0.014, heat=1.0), "head"))
    for s in (-1, 1):
        e = egg(X(s * 0.076, -0.176, 0.000), (0.042, 0.030, 0.026), mo.turned((0, -9 * s, 0)))
        boxed(e, X(s * 0.076, -0.176, 0) - 0.05, X(s * 0.076, -0.176, 0) + 0.05)
        out.append((mo.piece("eye", e, M["fire"], 240, 0.006), "head"))
    out += crown(M, lost)
    for k, (x, y, z, s) in enumerate(((0.24, 0.10, -0.14, 0.12), (-0.25, 0.12, -0.16, 0.13), (0.16, 0.20, -0.22, 0.11), (-0.15, 0.22, -0.20, 0.10))):       # rubble wedged in at the neck
        out.append((mo.piece("collar", mo.stone(140 + k, X(x, y, z), (s, s * 0.95, s * 0.8), (10 * k, 25, 40 * k), 0.88, 9, 0.018), M["brown" if k % 2 else "stone"], 520, 0.0125, heat=0.25), "neck"))
    return out


def crown(M, lost):
    """A band and seven rays of bronze; two of them gone with the stone they stood on, one bent."""
    c, out = FACE, []
    tilt = mo.turned((-14, 0, 0))
    ring = lambda g, r=(0.222, 0.258), z=0.112: c + tilt @ A(r[0] * math.sin(g), 0.045 - r[1] * math.cos(g), z)                 # noqa: E731
    path = np.array([ring(g) for g in np.linspace(-0.62, 2.55, 34)])
    ax = tilt @ A(0, 0, 1)
    rows = []
    for p in path:
        o = p - (c + tilt @ A(0, 0.045, 0.112))
        o /= np.linalg.norm(o)
        rows.append([p - ax * 0.030 - o * 0.012, p - ax * 0.030 + o * 0.010, p - ax * 0.018 + o * 0.018, p + ax * 0.018 + o * 0.018, p + ax * 0.030 + o * 0.010, p + ax * 0.030 - o * 0.012])
    b = ip.grid_mesh("band", rows, M["bronze"], closed=True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(b.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(b.data)
    bm.free()
    bc.shade(b, True, 35)
    out.append((b, "head"))
    for k, g in enumerate((-0.44, 0.0, 0.44, 0.88, 1.32, 1.80)):
        p = ring(g)
        o = unit(p - (c + tilt @ A(0, 0.045, 0.112)))
        L = 0.33 if k % 2 else 0.26
        way = unit(ax * 1.0 + o * (0.42 + 0.10 * (k > 3)))
        side = unit(np.cross(way, o))
        nrm = np.cross(side, way)
        bend = 0.10 if k == 3 else 0.0
        rows = []
        for t in (0.0, 0.25, 0.5, 0.75, 1.0):
            w = 0.034 * (1 - t) ** 0.8 + 0.002
            q = p + ax * 0.012 + way * L * t + nrm * bend * t * t
            rows.append([q - side * w, q + nrm * 0.012 * (1 - 0.8 * t), q + side * w, q - nrm * 0.012 * (1 - 0.8 * t)])
        r = ip.grid_mesh("ray", rows, M["bronze"], closed=True)
        bm = bmesh.new()
        bm.from_mesh(r.data)
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(r.data)
        bm.free()
        bc.shade(r, True, 30)
        out.append((r, "head"))
        out.append((fp.stud("rivet", p + o * 0.018, 0.015, M["bronze"], o), "head"))
    return out


# ---- the limbs ---------------------------------------------------------------------------------------------------------------------------------------------------
def limbs(M):
    P = []
    near = lambda p, r, k=0.75: (lambda Q: k * (1 - sdf.step(np.linalg.norm(Q - p, axis=1), 0.3 * r, r)))                    # noqa: E731
    # upper arm: a drum of a column
    d = unit(EL - SH)
    a, b = SH + d * 0.24, SH + d * 0.68
    P.append((mo.piece("column", mo.drum(31, a, b, 0.245, 15, 0.022, 6, 0.018, r1=0.232), M["pale"], 3000, 0.0125, heat=lambda Q: 0.8 * np.maximum(1 - sdf.step((Q - SH) @ d, 0.24, 0.34), sdf.step((Q - SH) @ d, 0.58, 0.68))), "upper_arm.L"))
    ring = lambda c, w, r, n=36: [c + (math.cos(g) * unit(np.cross(w, (0.2, 1, 0))) + math.sin(g) * np.cross(w, unit(np.cross(w, (0.2, 1, 0))))) * r for g in np.linspace(0, 2 * math.pi, n, endpoint=False)]                                # noqa: E731
    P.append((hoop("armband", ring(SH + d * 0.46, d, 0.240), d, 0.034, 0.020, M["iron"]), "upper_arm.L"))
    P.append((mo.piece("elbow", mo.stone(32, EL + A(0.05, 0.12, 0.02), (0.150, 0.130, 0.160), (-12, -12, 0), 0.88, 10, 0.020), M["brown"], 900, 0.0125), "forearm.L"))
    # forearm: two courses of blocks between iron, thicker toward the fist
    w = unit(WR - EL)
    L = np.linalg.norm(WR - EL)
    f = boxed(cone(EL + w * 0.02, EL + w * 0.80, 0.245, 0.330), EL - 0.5, WR + 0.5)
    P += masonry("forearm", f, EL, w, [0.16, 0.36, 0.56, 0.74], lambda s: 7, M, "forearm.L", 33, depth=0.15, gap=0.012, heat=seams(f, 0.95), tris=430, step=0.0135, mixed=(0.55, 0.2, 0.25), rough=0.010)
    for s, r in ((0.36, 0.288), (0.56, 0.310)):
        c = EL + w * s
        P.append((hoop("cuff", ring(c, w, r + 0.004), w, 0.030, 0.022, M["iron"]), "forearm.L"))
        for q in ring(c, w, r + 0.022, 10):
            P.append((fp.stud("rivet", q, 0.0135, M["iron"], unit(q - c)), "forearm.L"))
    # the shackle it tore loose
    c = EL + w * 0.80
    P.append((hoop("shackle", ring(c, w, 0.262, 40), w, 0.052, 0.034, M["iron"]), "forearm.L"))
    d = unit(np.cross(np.cross(w, A(0.95, 0.25, 0.0)), w))
    P.append((fp.rope("eye", [c + d * (0.318 + 0.036 * math.cos(g)) + A(0, 0, 0.036 * math.sin(g)) for g in np.linspace(0, 2 * math.pi, 12, endpoint=False)], 0.014, M["iron"], closed=True, sides=6), "forearm.L"))
    P += shackle_chain(M, c + d * 0.350)
    P += fist(M)
    # legs: a boulder, a wedge for a knee, a column's foot
    P.append((mo.piece("thigh", mo.stone(41, A(0.46, 0.36, 0.86), (0.215, 0.235, 0.205), (28, -12, 0), (1.05, 1.02), 10, 0.028, bulge=0.02), M["stone"], 1800, 0.0135, heat=near(KNEE, 0.30)), "thigh.L"))
    P.append((mo.piece("knee", mo.stone(42, KNEE + A(0.01, -0.135, 0.02), (0.125, 0.070, 0.135), (-8, 0, 0), 0.80, 9, 0.018), M["pale"], 800, 0.0115), "shin.L"))
    up = unit(KNEE - ANK)
    prof = ((-0.10, 0.262), (-0.05, 0.270), (-0.03, 0.250), (0.0, 0.232), (0.03, 0.250), (0.06, 0.252), (0.085, 0.222), (0.30, 0.196), (0.36, 0.192))
    zs, rs = np.array([p[0] for p in prof]), np.array([p[1] for p in prof])

    def base(Q):
        q = Q - ANK
        z = q @ up
        rho = np.linalg.norm(q - np.outer(z, up), axis=1)
        e = mo.smax(rho - np.interp(z, zs, rs), np.abs(z - 0.13) - 0.225, 0.016)
        return mo.smax(e, Q @ unit(A(0.8, -0.5, 0.4)) - (ANK + A(0.17, -0.12, 0.10)) @ unit(A(0.8, -0.5, 0.4)) - 0.075, 0.016) + 0.007 * mo.fbm(Q * 9, 3, 7)
    boxed(base, ANK + A(-0.32, -0.40, -0.18), ANK + A(0.32, 0.36, 0.46))
    P.append((mo.piece("base", base, M["pale"], 2000, 0.0125, heat=near(KNEE, 0.26, 0.7)), "shin.L"))
    P.append((mo.piece("foot", mo.stone(44, A(0.53, 0.30, 0.115), (0.225, 0.300, 0.112), (0, 0, 3), (0.86, 0.78), 10, 0.024), M["brown"], 1500, 0.0135, heat=near(ANK, 0.24, 0.6)), "foot.L"))
    for k, x in enumerate((0.385, 0.535, 0.685)):
        P.append((mo.piece("toe", mo.stone(45 + k, A(x, -0.055 + 0.04 * abs(k - 1), 0.080), (0.070, 0.105, 0.078), (0, 0, 8 * (k - 1)), 0.86, 6, 0.022), M["stone"], 480, 0.0115), "foot.L"))
    return P + [(o, b.replace("chainL", "chainR")) for o, b in mo.mirrored(P)]


def fist(M):
    """Knuckles down: a palm like an anvil, four fingers doubled under, plates of iron over the knuckles."""
    out = []
    c = A(1.20, -0.33, 0.0)
    out.append((mo.piece("palm", mo.stone(21, c + A(0, 0.02, 0.440), (0.270, 0.240, 0.135), (10, 0, 0), (0.92, 0.92), 10, 0.024), M["stone"], 1900, 0.0135, heat=lambda Q: 0.8 * sdf.step(Q[:, 2], 0.50, 0.60)), "hand.L"))
    for k in range(4):
        x = -0.207 + 0.138 * k
        s = 1.0 - 0.10 * (k in (0, 3))
        out.append((mo.piece("finger_a", mo.stone(22 + k, c + A(x, -0.135, 0.245), (0.067, 0.100 * s, 0.125), (-10, 0, 0), 0.94, 6, 0.020, 0.006), M["brown" if k % 2 else "stone"], 620, 0.0115, heat=lambda Q: 0.6 * sdf.step(Q[:, 2], 0.27, 0.36)), "hand.L"))
        out.append((mo.piece("finger_b", mo.stone(26 + k, c + A(x, 0.020, 0.098), (0.062, 0.150 * s, 0.092), (4, 0, 0), 0.92, 6, 0.020, 0.006), M["pale" if k % 2 else "brown"], 620, 0.0115), "hand.L"))
        plate = turned_stone(230 + k, c + A(x, -0.255, 0.262), (0.058, 0.018, 0.078), mo.turned((-12, 0, 0)), 0.92, 4, 0.008, 0.002)
        out.append((mo.piece("plate", plate, M["iron"], 260, 0.0085), "hand.L"))
        for z in (0.215, 0.312):
            out.append((fp.stud("rivet", c + A(x, -0.264 - 0.2 * (z - 0.262), z), 0.0125, M["iron"], (0, -1, 0.1)), "hand.L"))
    out.append((mo.piece("thumb", mo.stone(30, c + A(-0.315, -0.055, 0.300), (0.070, 0.095, 0.155), (18, 14, 0), 0.88, 7, 0.022, 0.006), M["stone"], 700, 0.0115), "hand.L"))
    return out


def shackle_chain(M, at, n=5):
    """Links hanging from the shackle, on a spring."""
    out, step = [], 0.098
    pts = [tuple(at + A(0.014 * k, 0, -step * 1.25 * k)) for k in range(4)]
    bc.spring("chainL", pts, "forearm.L")
    r = [(-pts_[0], pts_[1], pts_[2]) for pts_ in pts]
    bc.spring("chainR", r, "forearm.R")
    for k in range(n):
        c = at + A(0.004 * k, 0, -0.030 - step * 0.80 * k)
        a = A(1, 0, 0) if k % 2 else A(0, 1, 0)
        ring = [c + a * 0.034 * math.cos(g) + A(0, 0, 1) * (0.054 * math.sin(g) + 0.012 * np.sign(math.sin(g))) for g in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
        out.append((fp.rope("link", ring, 0.0125, M["iron"], closed=True, sides=6), "spring:chainL"))
    return out


# ---- cloth, belt ---------------------------------------------------------------------------------------------------------------------------------------------------
def girdle(M, T):
    """An iron belt under the furnace, and what is left of the arena's banners hanging from it."""
    out, w = [], LEAN
    c = FOOT + w * 0.225
    u = A(1.0, 0, 0)
    v = np.cross(w, u)
    dirs = [math.cos(g) * u + math.sin(g) * v for g in np.linspace(0, 2 * math.pi, 56, endpoint=False)]
    path = np.array([sdf.cast(T, (c + d * 1.4)[None], -d, 1.4)[0][0] + d * 0.016 for d in dirs])
    for _ in range(3):
        path = 0.25 * np.roll(path, 1, 0) + 0.5 * path + 0.25 * np.roll(path, -1, 0)
    path += (path - path.mean(0)) / np.linalg.norm(path - path.mean(0), axis=1, keepdims=True) * 0.012
    out.append((hoop("belt", path, w, 0.050, 0.022, M["iron"]), "hips"))
    for p in path[::4]:
        d = unit(p - path.mean(0))
        out.append((fp.stud("rivet", p + d * 0.022, 0.018, M["iron"], d), "hips"))
    rng = np.random.default_rng(12)
    front, back = path[np.argmin(path[:, 1])], path[np.argmax(path[:, 1])]
    for side, p, w0, w1, drop in (("F", front, 0.215, 0.250, 0.66), ("B", back, 0.255, 0.320, 0.74)):
        s = -1 if side == "F" else 1
        nx, nz, rows = 17, 26, []
        tear = [0.02 + 0.13 * rng.random() * (1 + (i % 2)) for i in range(nx)]
        y0, z0 = p[1] + s * 0.030, p[2] - 0.02
        for a in range(nz):
            t = a / (nz - 1)
            row = []
            for i in range(nx):
                x = 2 * i / (nx - 1) - 1
                wave = 0.020 * math.sin(3.1 * x + 1.2 * t) * t + 0.016 * math.sin(7 * x) * t
                row.append((x * (w0 + (w1 - w0) * t), y0 + s * (0.050 * t + wave - 0.050 * x * x * (1 - t)), z0 - t * (drop - tear[i] * t ** 3)))
            rows.append(row)
        o = ip.grid_mesh(f"banner{side}", rows, M["red"])
        o.data.materials.append(M["hemgold"])
        for i, f in enumerate(o.data.polygons):
            if i % (nx - 1) in (0, nx - 2):
                f.material_index = 1
        bc.solidify(o, 0.012)
        bc.apply_modifiers(o)
        bc.shade(o, True, 60)
        o["cloth"] = True
        names = []
        for k, x in enumerate((-0.6, 0.6)):
            names.append(f"banner{side}{k}")
            bc.spring(names[-1], [(x * (w0 + (w1 - w0) * t), y0 + s * 0.05 * t, z0 - drop * t) for t in (0.10, 0.40, 0.68, 0.98)], "hips")
        out.append((o, "spring:" + ",".join(names)))
    return out


# ---- how it moves --------------------------------------------------------------------------------------------------------------------------------------------------
ZF, ZH = float(WR[2]), float(ANK[2])                           # how high wrist and ankle stand
STAND = dict(hip=(0, 0, 0), pel=(0, 0, 0), spn=(0, 0, 0), chs=(0, 0, 0), hd=(6, 0, 0), door=0.0,
             FL=(1.20, -0.30, ZF, 0, 0), FR=(-1.20, -0.22, ZF, 0, 0), HL=(0.54, 0.46, ZH, 0, 0), HR=(-0.54, 0.52, ZH, 0, 0),
             shL=(0, 0, 0), shR=(0, 0, 0), elL=(0.55, 1.0, 0.1), elR=(0.55, 1.0, 0.1))


def solve(p, v):
    """FL, FR: the wrist (x, y, z), how the fist is pitched, and how far it goes along with the forearm (0: level, as it stands on the ground;
    1: in line with it). HL, HR: the ankle, how the foot is pitched, its turn outward."""
    from mathutils import Matrix
    p.move("hips", v["hip"])
    p.turn("hips", *v["pel"])
    p.turn("spine", *v["spn"])
    p.turn("chest", *v["chs"])
    h = v["hd"]
    p.turn("neck", 0.3 * h[0], 0, 0.3 * h[2])
    p.face("head", *h)
    for s, q in (("L", 1), ("R", -1)):
        p.turn(f"door.{s}", 0, 0, v["door"] * q)
        a = v["sh" + s]
        p.turn(f"shoulder.{s}", a[0], a[1] * q, a[2] * q)
        x, y, z, lean, out = v["H" + s]
        p.reach(f"thigh.{s}", f"shin.{s}", A(x, y, z), A(0.30 * q, -1, 0.15))
        p.face(f"foot.{s}", lean, 0, out * q)
        x, y, z, pitch, loose = v["F" + s]
        e = v["el" + s]
        p.reach(f"upper_arm.{s}", f"forearm.{s}", A(x, y, z), A(e[0] * q, e[1], e[2]))
        free = Matrix((p.of(f"forearm.{s}") @ turn_matrix(pitch)).tolist()).to_quaternion()
        flat = Matrix(turn_matrix(pitch).tolist()).to_quaternion()
        p.D[f"hand.{s}"] = np.array(flat.slerp(free, float(np.clip(loose, 0, 1))).to_matrix())


def idle_keys(arm):
    """Breathing like a bellows: the doors stir with it."""
    be.film(arm, STAND, [(1, {}), (25, dict(hip=(0.02, 0, -0.03), chs=(2.0, 0, 0), hd=(9, 8, 0), door=5.0)), (49, dict(hip=(0, 0, 0), hd=(6, 0, 0))), (73, dict(hip=(-0.02, 0, -0.035), chs=(2.2, 0, 0), hd=(9, -10, 0), door=6.0)), (97, {})], solve)


def pace(arm, frames, stand, reach, lift, phases, body_at, **k):
    gait(arm, solve, STAND, frames, stand, reach, lift, phases, body_at, x=(0.54, 1.18), z=(ZH, ZF), heel=(26, -22), swing=(20, -34), toes=(0, 0.55), **k)


def walk_keys(arm):
    """Fist, foot, fist, foot; the shoulders roll."""
    c = lambda t, a=0.0: math.cos(2 * math.pi * (t + a))                                                                            # noqa: E731
    pace(arm, 45, 0.62, 0.32, 0.18, dict(HL=0.0, FL=0.72, HR=0.5, FR=0.22),
         lambda t: dict(hip=(0.040 * c(t, 0.2), 0, -0.040 + 0.020 * c(2 * t)), pel=(0, 3 * c(t, 0.2), 4 * c(t)), spn=(0, 0, -3 * c(t)), chs=(2 * c(2 * t, 0.3), -4 * c(t, 0.45), -4 * c(t)), hd=(9 + 2 * c(2 * t), 0, 0), door=4 + 4 * c(2 * t), shL=(0, -5 * max(0.0, c(t, 0.55)), 0), shR=(0, -5 * max(0.0, c(t, 0.05)), 0)),
         hind=0.48, fore=-0.32)


def run_keys(arm):
    """A bounding gallop: both fists, then both feet."""
    c = lambda t, a=0.0: math.cos(2 * math.pi * (t + a))                                                                            # noqa: E731
    pace(arm, 23, 0.40, 0.46, 0.34, dict(HL=0.02, HR=0.94, FL=0.52, FR=0.44),
         lambda t: dict(hip=(0, 0, -0.05 + 0.085 * c(t, 0.30)), pel=(-9 * c(t, 0.02), 0, 0), spn=(-6 * c(t, 0.04), 0, 0), chs=(10 * c(t, 0.06) + 4, 0, 0), hd=(12 + 6 * c(t, 0.1), 0, 0), door=8 + 8 * c(t, 0.3)),
         hind=0.44, fore=-0.36)


CROUCH = dict(hip=(0, 0.06, -0.24), pel=(6, 0, 0), chs=(8, 0, 0), hd=(20, 0, 0), HL=(0.60, 0.40, ZH, 0, 8), HR=(-0.60, 0.46, ZH, 0, 8))
FLY = dict(hip=(0, 0, 0.12), pel=(-10, 0, 0), spn=(-6, 0, 0), chs=(-10, 0, 0), hd=(6, 0, 0), door=20.0, FL=(0.62, -0.50, 3.20, 0, 1), FR=(-0.62, -0.42, 3.20, 0, 1), HL=(0.56, 0.62, 0.50, 30, 0), HR=(-0.56, 0.70, 0.46, 30, 0), shL=(0, -24, 0), shR=(0, -24, 0), elL=(1, 0.7, 0), elR=(1, 0.7, 0))


def jump_keys(arm):
    """Down, away with both fists over its head, and down on them (the game drives this clip by height: take-off 13, top 19, falling 26, touch-down 28)."""
    be.film(arm, STAND, [(1, {}), (9, CROUCH), (13, {**FLY, "FL": (0.90, -0.80, 2.30, 0, 1), "FR": (-0.90, -0.74, 2.30, 0, 1), "HL": (0.56, 0.60, 0.30, 34, 0), "HR": (-0.56, 0.66, 0.30, 34, 0)}), (19, FLY),
                         (25, {**FLY, "pel": (8, 0, 0), "chs": (10, 0, 0), "FL": (0.62, -1.05, 2.40, 0, 1), "FR": (-0.62, -0.98, 2.40, 0, 1)}),
                         (28, dict(hip=(0, -0.02, -0.26), pel=(16, 0, 0), spn=(6, 0, 0), chs=(14, 0, 0), hd=(22, 0, 0), door=14.0, FL=(0.62, -0.98, ZF - 0.08, 0, 0), FR=(-0.62, -0.92, ZF - 0.08, 0, 0), HL=(0.62, 0.40, ZH, 0, 8), HR=(-0.62, 0.46, ZH, 0, 8))),
                         (34, dict(hip=(0, 0.0, -0.22), pel=(14, 0, 0), spn=(5, 0, 0), chs=(12, 0, 0), hd=(20, 0, 0), FL=(0.62, -0.98, ZF - 0.08, 0, 0), FR=(-0.62, -0.92, ZF - 0.08, 0, 0), HL=(0.62, 0.40, ZH, 0, 8), HR=(-0.62, 0.46, ZH, 0, 8))), (48, {})], solve)


def hit_keys(arm):
    be.film(arm, STAND, [(1, {}), (4, dict(hip=(0.03, 0.07, -0.05), pel=(-4, 0, 5), chs=(-7, 0, -8), hd=(-14, 0, 22), door=24.0, shL=(0, -8, 0))), (10, dict(hip=(0.02, 0.05, -0.06), chs=(-3, 0, -5), hd=(0, 0, 12), door=12.0)), (22, {})], solve)


@bc.hit(17)
def wave_keys(arm):
    """Rears up, both fists wide, the doors thrown open, and bellows."""
    up = dict(hip=(0, 0.02, 0.10), pel=(-20, 0, 0), spn=(-9, 0, 0), chs=(-12, 0, 0), hd=(-26, 0, 0), door=104.0, FL=(1.95, -0.30, 1.95, 0, 0.9), FR=(-1.95, -0.24, 1.95, 0, 0.9), shL=(0, -14, -6), shR=(0, -14, -6), elL=(0.5, 0.8, -0.8), elR=(0.5, 0.8, -0.8), HL=(0.62, 0.42, ZH, 0, 10), HR=(-0.62, 0.48, ZH, 0, 10))
    be.film(arm, STAND, [(1, {}), (9, {**CROUCH, "door": 0.0}), (17, up), (24, {**up, "hd": (-29, 0, 9), "door": 96.0}), (32, {**up, "hd": (-27, 0, -9), "door": 106.0}), (40, {**up, "hd": (-20, 0, 0), "door": 90.0}), (54, {})], solve)


@bc.hit(20)
def smash_keys(arm):
    """The right fist, up over its shoulder and down like a pile-driver."""
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0.04, 0.04, -0.06), chs=(4, 0, -6), hd=(12, 0, 0), FR=(-1.25, 0.10, 1.10, 0, 0.8))),
                         (14, dict(hip=(0.08, 0.06, 0.05), pel=(-8, 4, -8), spn=(-5, 0, -4), chs=(-10, 8, -14), hd=(-4, 0, 16), door=16.0, FR=(-0.98, 0.10, 3.42, 0, 1), shR=(0, -26, 0), elR=(1, 0.6, 0), HL=(0.58, 0.40, ZH, 0, 4))),
                         (17, dict(hip=(0.04, 0.0, 0.0), pel=(2, 0, 0), chs=(4, 2, 0), hd=(8, 0, 6), door=16.0, FR=(-0.62, -0.90, 2.90, 0, 1), shR=(0, -16, 0), elR=(1, 0.6, 0), HL=(0.58, 0.40, ZH, 0, 4))),
                         (20, dict(hip=(0.02, -0.12, -0.24), pel=(16, 0, 5), spn=(6, 0, 3), chs=(16, -6, 10), hd=(24, 0, -10), door=10.0, FR=(-0.34, -1.22, ZF - 0.10, 0, 0), HL=(0.60, 0.36, ZH, 0, 8))),
                         (27, dict(hip=(0.02, -0.10, -0.22), pel=(15, 0, 5), spn=(6, 0, 3), chs=(15, -6, 10), hd=(22, 0, -10), FR=(-0.34, -1.22, ZF - 0.10, 0, 0), HL=(0.60, 0.36, ZH, 0, 8))), (43, {})], solve)


@bc.hit(17)
def sweep_keys(arm):
    """The left arm, tower and all, swung flat across in front."""
    be.film(arm, STAND, [(1, {}), (11, dict(hip=(-0.08, 0.10, -0.06), pel=(2, 0, 14), spn=(0, 0, 8), chs=(4, 0, 22), hd=(10, 0, -22), door=10.0, FL=(1.95, 0.60, 1.40, 0, 0.9), shL=(0, -6, 14), elL=(0.4, 0.3, 1.0), HL=(0.62, 0.52, ZH, 0, 14))),
                         (14, dict(hip=(-0.02, 0.02, -0.14), pel=(4, 0, 2), chs=(8, 0, 6), hd=(12, 0, -6), door=10.0, FL=(1.98, -0.60, 0.86, 0, 0.9), shL=(0, 0, 4), elL=(0.4, 0.5, 1.0), HL=(0.62, 0.50, ZH, 0, 14))),
                         (17, dict(hip=(0.04, -0.06, -0.18), pel=(5, 0, -12), spn=(2, 0, -8), chs=(10, 0, -20), hd=(12, 0, 16), door=10.0, FL=(0.62, -1.55, 0.72, 0, 0.9), shL=(0, 4, -10), elL=(1, 0.5, 0.8), HL=(0.62, 0.50, ZH, 0, 14))),
                         (21, dict(hip=(0.06, -0.04, -0.16), pel=(4, 0, -20), spn=(2, 0, -12), chs=(8, 0, -30), hd=(10, 0, 30), door=6.0, FL=(-0.70, -1.30, 0.86, 0, 0.9), shL=(0, 4, -18), elL=(1, 0.2, 0.8), HL=(0.62, 0.50, ZH, 0, 14))),
                         (40, {})], solve)


@bc.hit(22)
def quake_keys(arm):
    """Both fists over its head, clasped, and down in front: the ground answers."""
    down = dict(hip=(0, -0.10, -0.28), pel=(18, 0, 0), spn=(8, 0, 0), chs=(18, 0, 0), hd=(26, 0, 0), door=12.0, FL=(0.36, -1.22, ZF - 0.12, 0, 0), FR=(-0.36, -1.18, ZF - 0.12, 0, 0), HL=(0.62, 0.38, ZH, 0, 10), HR=(-0.62, 0.44, ZH, 0, 10))
    over = dict(hip=(0, 0.06, 0.12), pel=(-18, 0, 0), spn=(-10, 0, 0), chs=(-14, 0, 0), hd=(-16, 0, 0), door=22.0, FL=(0.42, 0.16, 3.46, 0, 1), FR=(-0.42, 0.20, 3.46, 0, 1), shL=(0, -28, 0), shR=(0, -28, 0), elL=(1, 0.4, 0), elR=(1, 0.4, 0), HL=(0.62, 0.42, ZH, 0, 10), HR=(-0.62, 0.48, ZH, 0, 10))
    be.film(arm, STAND, [(1, {}), (7, CROUCH), (15, over), (18, {**over, "hip": (0, 0.07, 0.13)}), (20, dict(hip=(0, -0.02, -0.04), pel=(4, 0, 0), chs=(6, 0, 0), hd=(6, 0, 0), door=16.0, FL=(0.46, -1.10, 2.60, 0, 1), FR=(-0.46, -1.06, 2.60, 0, 1), elL=(1, 0.5, 0), elR=(1, 0.5, 0), HL=(0.62, 0.40, ZH, 0, 10), HR=(-0.62, 0.46, ZH, 0, 10))),
                         (22, down), (30, {**down, "hip": (0, -0.09, -0.26)}), (46, {})], solve)


@bc.hit(20)
def blast_keys(arm):
    """Fists planted wide, the chest thrust out, the doors swing open: it draws breath (to 20), then gives the fire its head (the game holds the middle)."""
    brace = dict(hip=(0, 0.10, -0.10), pel=(-8, 0, 0), spn=(-5, 0, 0), chs=(-8, 0, 0), hd=(-6, 0, 0), door=108.0, FL=(1.42, -0.18, ZF, 0, 0), FR=(-1.42, -0.12, ZF, 0, 0), HL=(0.62, 0.56, ZH, 0, 10), HR=(-0.62, 0.62, ZH, 0, 10))
    push = {**brace, "hip": (0, -0.10, -0.16), "pel": (2, 0, 0), "spn": (0, 0, 0), "chs": (0, 0, 0), "hd": (10, 0, 0), "door": 118.0}
    be.film(arm, STAND, [(1, {}), (7, {**brace, "door": 30.0}), (12, brace), (18, {**brace, "hip": (0, 0.14, -0.08), "chs": (-11, 0, 0)}), (20, push), (28, {**push, "chs": (1.5, 0, 2)}), (36, push), (44, {**push, "chs": (1.5, 0, -2)}), (52, push), (66, {})], solve)


@bc.hit(27)
def hurl_keys(arm):
    """Digs its right hand into the ground, tears a block out and throws it (the block is in its hand from 11 to 27)."""
    dig = dict(hip=(-0.04, -0.06, -0.26), pel=(12, 0, -4), spn=(5, 0, -4), chs=(16, 4, -10), hd=(26, 0, 14), FR=(-0.92, -0.86, ZF - 0.16, 0, 0), HL=(0.58, 0.40, ZH, 0, 4), HR=(-0.62, 0.50, ZH, 0, 10))
    be.film(arm, STAND, [(1, {}), (8, {**dig, "hip": (-0.02, 0, -0.16)}), (11, dig), (14, {**dig, "hip": (-0.03, -0.02, -0.20), "FR": (-1.00, -0.76, ZF + 0.12, 0, 0.3)}),
                         (22, dict(hip=(0.06, 0.12, 0.02), pel=(-8, 0, -12), spn=(-4, 0, -8), chs=(-10, 6, -20), hd=(0, 0, 26), door=18.0, FR=(-1.16, 0.62, 3.05, -20, 1), shR=(0, -24, 0), elR=(1, 0.2, -0.4), HL=(0.58, 0.36, ZH, 0, 4), HR=(-0.62, 0.62, ZH, 0, 14))),
                         (25, dict(hip=(0.03, 0.0, 0.0), pel=(0, 0, 0), chs=(2, 2, -2), hd=(6, 0, 6), door=18.0, FR=(-0.92, -0.52, 3.30, -10, 1), shR=(0, -22, 0), elR=(1, 0.4, 0), HL=(0.58, 0.36, ZH, 0, 4), HR=(-0.62, 0.60, ZH, 0, 14))),
                         (27, dict(hip=(0.0, -0.08, -0.04), pel=(6, 0, 6), spn=(3, 0, 4), chs=(10, -2, 12), hd=(12, 0, -10), door=14.0, FR=(-0.62, -1.26, 2.50, 0, 1), shR=(0, -12, 0), elR=(1, 0.5, 0), HL=(0.58, 0.36, ZH, 0, 4), HR=(-0.62, 0.58, ZH, 10, 14))),
                         (31, dict(hip=(0.0, -0.10, -0.12), pel=(10, 0, 8), spn=(4, 0, 5), chs=(14, -2, 16), hd=(16, 0, -14), FR=(-0.40, -1.26, 1.30, 0, 0.8), elR=(1, 0.6, 0), HL=(0.58, 0.36, ZH, 0, 4), HR=(-0.62, 0.56, ZH, 12, 14))), (48, {})], solve)


@bc.hit(14)
def mortar_keys(arm):
    """Down on its elbows, the chimneys levelled over its head like guns (the game holds the middle)."""
    low = dict(hip=(0, 0.14, 0.06), pel=(20, 0, 0), spn=(8, 0, 0), chs=(16, 0, 0), hd=(8, 0, 0), FL=(1.24, -0.72, ZF - 0.04, 0, 0), FR=(-1.24, -0.66, ZF - 0.04, 0, 0), HL=(0.62, 0.54, ZH, 0, 10), HR=(-0.62, 0.60, ZH, 0, 10), door=6.0)
    kick = {**low, "hip": (0, 0.18, 0.02), "chs": (13, 0, 0), "door": 14.0}
    be.film(arm, STAND, [(1, {}), (11, low), (14, kick), (19, low), (22, kick), (27, low), (30, kick), (35, low), (38, kick), (43, low), (58, {})], solve)


@bc.hit(16)
def sun_keys(arm):
    """Both fists driven into the floor and held there, doors wide: the sun under it takes light (the game holds the middle)."""
    held = dict(hip=(0, 0.06, -0.24), pel=(4, 0, 0), spn=(2, 0, 0), chs=(4, 0, 0), hd=(24, 0, 0), door=100.0, FL=(0.98, -0.66, ZF - 0.14, 0, 0), FR=(-0.98, -0.60, ZF - 0.14, 0, 0), HL=(0.64, 0.46, ZH, 0, 12), HR=(-0.64, 0.52, ZH, 0, 12))
    be.film(arm, STAND, [(1, {}), (10, dict(hip=(0, 0.04, 0.10), pel=(-14, 0, 0), chs=(-12, 0, 0), hd=(-10, 0, 0), door=40.0, FL=(1.10, -0.60, 2.40, 0, 1), FR=(-1.10, -0.54, 2.40, 0, 1), shL=(0, -16, 0), shR=(0, -16, 0), elL=(1, 0.5, 0), elR=(1, 0.5, 0))),
                         (16, held), (28, {**held, "chs": (6, 0, 2), "door": 108.0}), (40, held), (52, {**held, "chs": (6, 0, -2), "door": 108.0}), (64, held), (80, {})], solve)


def daze_keys(arm):
    """Burnt out: on its knees with the doors hanging open."""
    low = dict(hip=(0.02, 0.10, -0.36), pel=(8, 2, 0), spn=(5, 0, 0), chs=(10, 2, 0), hd=(34, 6, 6), door=92.0, FL=(1.34, -0.44, ZF, 0, 0), FR=(-1.28, -0.30, ZF, 0, 0), HL=(0.66, 0.50, ZH, 0, 12), HR=(-0.64, 0.56, ZH, 0, 12))
    be.film(arm, STAND, [(1, dict(door=60.0)), (10, low), (24, {**low, "hip": (-0.02, 0.10, -0.33), "chs": (7, -2, 0), "hd": (30, -6, -6), "door": 98.0}), (38, low), (52, {**low, "hip": (-0.02, 0.10, -0.33), "chs": (7, -2, 0), "hd": (30, -6, -6), "door": 98.0}), (64, {**low, "hip": (0, 0.06, -0.20), "hd": (18, 0, 0), "door": 40.0}), (76, {})], solve)


@bc.hit(20)
def fall_keys(arm):
    """The fire goes out of it: the arms give, the head goes down on the floor of the arena it came from."""
    down = dict(hip=(0.02, -0.06, -0.62), pel=(16, 5, 0), spn=(8, 3, 0), chs=(20, 6, 4), hd=(48, 8, 14), door=70.0, FL=(1.62, -0.78, 0.36, -60, 0.2), FR=(-1.44, -1.02, 0.34, -64, 0.2), elL=(1.0, 0.6, 0.5), elR=(1.0, 0.6, 0.5), HL=(0.78, 0.66, ZH, 0, 24), HR=(-0.76, 0.72, ZH, 0, 24))
    be.film(arm, STAND, [(1, {}), (7, dict(hip=(0, 0.10, 0.02), pel=(-10, 0, 0), chs=(-12, 0, 0), hd=(-30, 0, 10), door=110.0, FL=(1.50, -0.10, 1.10, 0, 0.8), FR=(-1.50, -0.04, 1.10, 0, 0.8))),
                         (15, dict(hip=(0, 0.04, -0.34), pel=(6, 2, 0), chs=(8, 2, 0), hd=(16, 0, 8), door=100.0, FL=(1.36, -0.50, ZF, 0, 0), FR=(-1.34, -0.44, ZF, 0, 0), HL=(0.70, 0.56, ZH, 0, 18), HR=(-0.68, 0.62, ZH, 0, 18))),
                         (20, {**down, "hip": (0.02, -0.04, -0.58)}), (24, {**down, "hip": (0.02, -0.05, -0.56)}), (30, down), (48, {**down, "hd": (50, 8, 16)})], solve)


def recipe_colossus():
    J = rig()
    R = {"hips": (0.52, 0.42), "spine": (0.54, 0.44), "chest": (0.80, 0.58), "neck": 0.24, "shoulder": 0.30, "elbow": 0.26, "wrist": 0.27, "hip": 0.25, "knee": 0.20, "ankle": 0.22, "toe": 0.10}
    M, T = mats(), torso()
    moves = {"Idle": idle_keys, "Walk": walk_keys, "Run": run_keys, "Jump": jump_keys, "Wave": wave_keys, "Hit": hit_keys, "Smash": smash_keys, "Combo2": sweep_keys, "Combo3": quake_keys, "Blast": blast_keys, "Hurl": hurl_keys, "Mortar": mortar_keys, "Sun": sun_keys, "Daze": daze_keys, "Fall": fall_keys}
    only = os.environ.get("ONLY")                              # (while shaping it)
    if only:
        P = {"head": lambda: head(M), "furnace": lambda: furnace(M, T) + doors(M), "arms": lambda: [q for q in limbs(M)] + tower(M) + fallen_arch(M), "back": lambda: chimneys(M, T)}[only]()
        return J, R, M, P, H, {"Idle": idle_keys}
    P = furnace(M, T) + doors(M) + core(M, T) + head(M) + tower(M) + fallen_arch(M) + chimneys(M, T) + limbs(M) + girdle(M, T)
    return J, R, M, P, H, moves
