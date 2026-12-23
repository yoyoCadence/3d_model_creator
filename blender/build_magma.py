"""The third playable level: 「熔淵祭壇」 Molten Altar - an island of basalt in a ring of lava, inside a volcano.

Unlike the frost theme (build_level.py --theme frost: the ruins in other colours) this one has its own ground.
Layout (Blender XY, metres, north = +y; three.js: x = x, y = z, z = -y):
  * island      r < 9.5: a paved floor round a medallion, a ring of signs and glowing joints in it; worn slabs outside; eight
                obsidian pylons with glowing runes and fires on their caps, chains out over the lava
  * moat        lava ring r 9.6 .. 12.6 with four bridges; the western one has lost most of its middle (jump, or mind
                your step along the side that still holds)
  * rivers      two lava rivers from falls in the northern rim down to the moat; they cut off the north terrace
                (its bridge is the way in; a stepping stone in each river is the short cut)
  * north       stairs to a dais with a colossal greatsword, chained down
  * west        a broken colonnade and a standing arch;  south  charred trees and obsidian shards
  * east        the helmet of a fallen colossus, half sunk, and its fingers
  * rim         a causeway of basalt columns stepping up into cliffs; beyond them mountains and the volcano, erupting
Everything solid goes through scenery.Stage (one draw call per material). `lava` / `lava_fall` carry flow data for the game's
shader (site/js/game/lava.js): UV0 = metres on the surface, UV1 = flow in m/s, colour red = depth near the bank. The game also
lights the level from the lava (site/js/game/glow.js), so nothing here is painted orange.

magma.json has the same fields as level.json, plus theme.lava = {"y": surface height, "falls": [[x, z], ...]}: the
heightmap goes below that height wherever there is lava, which is all the game needs to know where it is.

Usage: blender -b --factory-startup -P blender/build_magma.py -- --out assets/level/magma.glb [--fast: no ambient shadows]
"""
from __future__ import annotations

import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_level as bl  # noqa: E402
import scenery as sc  # noqa: E402
from build_character import mesh_from_bmesh, reset_scene, shade  # noqa: E402

SIZE, RES = 64.0, 129          # 0.5 m samples: the banks of the lava are steep
LAVA = -0.55                   # surface height
R_IN, R_OUT = 9.55, 12.65      # the moat
RIVERS = (math.radians(60), math.radians(120))
RIVER_W = 1.75                 # half width
FALL_R = 25.6                  # where the falls come down
DAIS = (0.0, 19.4, 3.6, 2.7)   # centre, half extents
BRIDGE = 1.55                  # half width
UP = np.array((0.0, 0.0, 1.0))

# heights and places the collision boxes were cut to (the game is balanced on them: do not re-roll)
PYLONS = (3.514, 3.306, 1.812, 3.373, 3.231, 3.238, 3.520, 1.717)
COLUMNS = ((-15.4, -3.6, 3.9), (-15.4, 3.6, 1.3), (-18.2, -3.1, 2.3), (-18.2, 4.1, 3.9), (-21.0, -3.6, 0.8), (-21.0, 3.6, 3.1))
DRUMS = ((-15.081, 5.105), (-18.276, -4.648), (-22.123, -4.248), (-21.684, 4.925))
WALLS = ((-16.6, 8.4, 0.5, 1.9, 1.65), (-19.5, -8.6, -0.35, 2.1, 1.257), (-12.9, -9.8, 0.8, 1.5, 1.435))
TREES = ((-5.5, -16.5, 3.448), (4.4, -18.8, 4.054), (9.2, -15.2, 3.364), (-10.8, -18.6, 2.934), (2.2, -22.8, 3.652), (-3.6, -21.6, 2.874))
SHARDS = ((-8.4, -14.2, 5), (12.6, -18.6, 6), (6.8, -21.6, 5), (-14.4, -14.6, 6), (13.6, 15.8, 5), (-13.8, 15.6, 5), (22.6, 9.6, 5))

PAINT = dict(ground=("#565058", "#4A3A3A", "#6A6064", "#2E2A30"),       # ash, scoria, trodden, near the lava
             stone="#857A80", stone_dark="#5A5058", basalt="#77707C", obsidian="#2C2338")


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# ----------------------------------------------------------------------------------------
# ground
# ----------------------------------------------------------------------------------------

def river(x, y):
    """(distance to the nearest river's centre line, distance along it from the middle) - the rivers meander a little."""
    best = (99.0, 0.0)
    for a in RIVERS:
        d = Vector((math.cos(a), math.sin(a)))
        along = x * d.x + y * d.y
        if along < 8:
            continue
        side = -x * d.y + y * d.x - 0.55 * math.sin(along * 0.55 + a * 3) * smooth(12, 15, along)
        if abs(side) < best[0]:
            best = (abs(side), along)
    return best


def bank(x, y):
    """Signed distance to the lava's edge (metres, > 0 on land)."""
    r, a = math.hypot(x, y), math.atan2(y, x)
    r_in = R_IN + 0.12 * math.sin(7 * a + 0.8) + 0.08 * math.sin(13 * a)
    r_out = R_OUT + 0.30 * math.sin(5 * a + 1.9) + 0.16 * math.sin(11 * a + 0.4)
    moat = max(r_in - r, r - r_out)
    d, along = river(x, y)
    return min(moat, d - RIVER_W - 0.2 * math.sin(along * 1.3)) if r > R_IN + 1 else moat


def height(x, y):
    r = math.hypot(x, y)
    land = 0.0
    if r > R_OUT - 0.5:
        dunes = 0.16 * math.sin(x * 0.33 + 1.1) * math.cos(y * 0.29 - 0.6) + 0.10 * math.sin(x * 0.71 - y * 0.47)
        path = max(0.0, 1.0 - min(abs(x), abs(y)) / 2.4)
        land = 0.02 + (dunes + 0.2) * smooth(R_OUT, R_OUT + 3.5, r) * (1 - 0.75 * path)
        land += min(0.9, max(0.0, r - 24.6) * 0.5)
    b = bank(x, y)
    return land + (LAVA - 0.75 - land) * smooth(0.14, -0.36, b)   # down the bank to the lava's bed


def flow(x, y):
    """Lava surface velocity (m/s): down the rivers, then round the moat to the south."""
    r = math.hypot(x, y)
    d, _ = river(x, y)
    moat = Vector((y / r, -x / r)) * 0.55 * max(-1.0, min(1.0, x / 4.0))
    if d > 5:
        return moat
    return moat.lerp(Vector((-x / r, -y / r)) * 0.9, smooth(R_OUT - 1.5, R_OUT + 2.5, r))


def layer(me):
    return me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")


def plain(name):
    """The game puts its lava shader on these by name."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1.0, 0.10, 0.007, 1)
    return m


def terrain(st):
    """The height field just as the game samples it; what the lava covers is left out."""
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm = np.array([[height(x, y) for x in xs] for y in xs])
    X, Y = np.meshgrid(xs, xs)
    V = np.stack([X, Y, hm], axis=2).reshape(-1, 3)
    r = np.hypot(V[:, 0], V[:, 1])
    F = [q for j in range(RES - 1) for i in range(RES - 1) for q in [[j * RES + i, j * RES + i + 1, (j + 1) * RES + i + 1, (j + 1) * RES + i]]
         if 6.0 < r[q[0]] < 34.5 and V[q, 2].max() > LAVA - 0.25]
    ash, scoria, trodden, dark = (sc.rgb(c) for c in PAINT["ground"])
    P = V * (1, 1, 0)
    blotch, fine = sc.fbm(P * 0.16, 4, 3), sc.fbm(P * 0.9, 3, 11)
    b = np.array([bank(x, y) for x, y in V[:, :2]])
    mix = lambda C, to, k: C * (1 - k[:, None]) + to * k[:, None]                    # noqa: E731
    C = np.repeat(ash[None], len(V), 0) * (1 + 0.16 * blotch + 0.08 * fine)[:, None]
    C = mix(C, scoria, sc.step(sc.fbm(P * 0.13, 3, 21), 0.05, 0.40) * 0.9)
    way = np.minimum(np.abs(V[:, 0]), np.abs(V[:, 1]))
    C = mix(C, trodden, (1 - sc.step(way + 0.45 * fine, 0.9, 2.3)) * (r > R_OUT) * (1 - sc.step(r, 22, 25)) * 0.8)
    C = mix(C, dark, (1 - sc.step(b + 0.5 * fine, 0.1, 1.6)) * 0.85)                 # burnt along the lava
    used = np.unique(np.concatenate([np.array(q) for q in F]))
    at = -np.ones(len(V), dtype=int)
    at[used] = np.arange(len(used))
    st.add("ground", V[used], [[int(at[i]) for i in q] for q in F], tone=C[used] / sc.lin(sc.LEVELS["cinder"]), spread=0.0)


def lava():
    """The surface: every half-metre cell near lava, with its flow and depth; and the two falls."""
    n = int(56 / 0.5)
    bm = bmesh.new()
    uv0, uv1 = bm.loops.layers.uv.new("UVMap"), bm.loops.layers.uv.new("Flow")
    vs = {}

    def vert(i, j):
        if (i, j) not in vs:
            vs[i, j] = bm.verts.new((-28 + i * 0.5, -28 + j * 0.5, LAVA))
        return vs[i, j]
    for i in range(n):
        for j in range(n):
            x, y = -28 + (i + 0.5) * 0.5, -28 + (j + 0.5) * 0.5
            if bank(x, y) < 0.55 and 9 < math.hypot(x, y) < 27:
                bm.faces.new((vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)))
    for f in bm.faces:
        for lp in f.loops:
            x, y, _ = lp.vert.co
            lp[uv0].uv, lp[uv1].uv = (x, y), flow(x, y)
    pool = mesh_from_bmesh("lava", bm)
    pool.data.materials.append(plain("lava"))
    col = layer(pool.data)
    for li, loop in enumerate(pool.data.loops):
        x, y, _ = pool.data.vertices[loop.vertex_index].co
        d = min(1.0, max(0.0, -bank(x, y) / 1.4))
        col.data[li].color = (d, d, d, 1)

    falls = []
    for a in RIVERS:
        d, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        off = 0.55 * math.sin(FALL_R * 0.55 + a * 3)
        prof = [(33.0, 8.6), (30.0, 8.1), (28.0, 7.8), (27.45, 7.55), (27.0, 7.0), (26.6, 6.1), (26.35, 5.1), (26.18, 4.1), (26.05, 3.1), (25.95, 2.1), (25.85, 1.1), (25.75, 0.3), (25.55, LAVA - 0.1)]
        bm = bmesh.new()
        uv0, uv1 = bm.loops.layers.uv.new("UVMap"), bm.loops.layers.uv.new("Flow")
        rows, s, prev = [], 0.0, None
        for r, z in prof:
            if prev:
                s += math.hypot(r - prev[0], z - prev[1])
            prev = (r, z)
            w = 1.25 + 0.45 * smooth(6, 0, z)
            rag = [0.30 * float(sc.fbm(np.array([[z * 0.55, e, a * 5]]), 3, 61)[0]) for e in (0.0, 7.0)]
            row = []
            for k in range(7):
                u = -1 + 2 * k / 6
                p = d * (r - 0.35 * (1 - u * u)) + side * (off + w * u + rag[u > 0] * abs(u) ** 2) + Vector((0, 0, z))
                row.append((bm.verts.new(p), w * u, s, abs(u)))
            rows.append(row)
        info = {v: (cu, cs, e) for row in rows for v, cu, cs, e in row}
        for p, q in zip(rows, rows[1:]):
            for k in range(6):
                bm.faces.new((q[k][0], q[k + 1][0], p[k + 1][0], p[k][0]))
        edge = {}
        for f in bm.faces:
            for lp in f.loops:
                cu, cs, e = info[lp.vert]
                lp[uv0].uv, lp[uv1].uv = (cu, cs), (0, 1)
                edge[lp.vert.co.copy().freeze()] = 1 - e ** 3
        obj = mesh_from_bmesh("lava_fall", bm)
        obj.data.materials.append(plain("lava_fall"))
        shade(obj, True, 180)
        col = layer(obj.data)
        for li, loop in enumerate(obj.data.loops):
            e = edge[obj.data.vertices[loop.vertex_index].co.copy().freeze()]
            col.data[li].color = (e, e, e, 1)
        falls.append(obj)
    return [pool] + falls


# ----------------------------------------------------------------------------------------
# basalt
# ----------------------------------------------------------------------------------------

def basalt(rng, r, z0, z1, joints=0, sides=None, a0=None, jitter=0.07, lean=0.0):
    """One column about the origin: V, F, tone (ash lies on its top). joints: the breaks across it."""
    n = sides or rng.choice((5, 6, 6, 6, 7))
    a0 = rng.uniform(0, 1.0) if a0 is None else a0
    ring = np.array([(math.cos(a0 + 2 * math.pi * k / n), math.sin(a0 + 2 * math.pi * k / n)) for k in range(n)]) * r
    ring *= np.array([[rng.uniform(1 - jitter, 1 + jitter)] for _ in range(n)])
    tilt = np.array((rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.13
    worn = min(0.10 * r + 0.012, 0.07)
    rows, tone = [(z0, 1.0, (0, 0), 0.0)], [0.50]
    off = np.zeros(2)
    for z in sorted(rng.uniform(z0 + 0.25, z1 - 0.3) for _ in range(joints)) if z1 - z0 > 0.8 else ():
        if z - rows[-1][0] < 0.25:
            continue
        rows += [(z - 0.022, 1.0, off, 0.0), (z, 0.955, off, 0.0)]
        off = np.array((rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.018 * r
        rows += [(z + 0.022, rng.uniform(0.97, 1.0), off, 0.0)]
        tone += [0.52, 0.34, rng.uniform(0.50, 0.60)]
    rows += [(z1 - worn, 0.99, off, 1.0), (z1, 0.99 - worn / r, off, 1.0)]
    tone += [0.66, 0.92]
    V = np.array([(*(ring[k] * s + o + (lean * (z - z0), 0)), z + t * (ring[k] @ tilt)) for z, s, o, t in rows for k in range(n)])
    m = len(rows)
    F = [[j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k] for j in range(m - 1) for k in range(n)] + [[(m - 1) * n + k for k in range(n)]]
    return V, F, np.repeat(tone, n)


def column(st, rng, x, y, r, z0, z1, mat="basalt", tone=1.0, **kw):
    V, F, t = basalt(rng, r, z0, z1, **kw)
    st.add(mat, V, F, at=(x, y, 0), tone=t * tone * rng.uniform(0.84, 1.06), spread=0.04)


def on_bridge(x, y):
    return min(abs(x), abs(y)) < BRIDGE + 0.3


def banks(st):
    """Columns standing along the island's edge, the outer bank and the rivers."""
    rng = random.Random(12)
    for k in range(132):                                     # the island: an even kerb, tops a hand above the slabs
        a = 2 * math.pi * k / 132
        r = R_IN + 0.12 * math.sin(7 * a + 0.8) + 0.08 * math.sin(13 * a) - 0.12 + rng.uniform(-0.05, 0.05)
        x, y = r * math.cos(a), r * math.sin(a)
        if on_bridge(x, y):
            continue
        column(st, rng, x, y, rng.uniform(0.26, 0.31), LAVA - 0.2, rng.uniform(-0.04, 0.16), a0=a)
        if rng.random() < 0.6:                               # a lower one in front, half drowned
            q = r + rng.uniform(0.42, 0.62)
            column(st, rng, q * math.cos(a), q * math.sin(a), rng.uniform(0.2, 0.3), LAVA - 0.2, rng.uniform(-0.48, -0.2))
    for k in range(196):                                     # the outer bank: rougher
        a = 2 * math.pi * k / 196
        for r in np.arange(R_OUT - 1.0, R_OUT + 1.2, 0.1):
            if bank(r * math.cos(a), r * math.sin(a)) > 0:
                break
        x, y = (r - 0.02) * math.cos(a), (r - 0.02) * math.sin(a)
        if on_bridge(x, y) or river(x, y)[0] < RIVER_W + 0.6:
            continue
        column(st, rng, x, y, rng.uniform(0.27, 0.37), LAVA - 0.2, height(x * 1.03, y * 1.03) + rng.uniform(-0.05, 0.22))
        if rng.random() < 0.6:
            q = r - rng.uniform(0.22, 0.5)
            column(st, rng, q * math.cos(a), q * math.sin(a), rng.uniform(0.2, 0.32), LAVA - 0.2, rng.uniform(-0.48, -0.15))
    for a in RIVERS:                                         # both sides of each river
        d, side = np.array((math.cos(a), math.sin(a))), np.array((-math.sin(a), math.cos(a)))
        for s in (-1, 1):
            t = R_OUT + 0.9
            while t < 25.2:
                mid = 0.55 * math.sin(t * 0.55 + a * 3) * smooth(12, 15, t)
                p = d * t + side * (mid + s * (RIVER_W + 0.2 * math.sin(t * 1.3)))
                z = height(*(p + side * s * 0.5))
                column(st, rng, *p, rng.uniform(0.25, 0.37), LAVA - 0.2, z + rng.uniform(-0.05, 0.25))
                t += rng.uniform(0.42, 0.56)


def rim(st):
    """The crater wall: a causeway of columns stood close as honeycomb, stepping up into cliffs, open where the falls pour through."""
    rng = random.Random(8)
    cells = {}
    for zone, (s, r0, r1) in enumerate(((0.98, 25.75, 29.2), (1.62, 29.2, 35.2))):
        n = int(r1 / s) + 2
        for j in range(-n - 6, n + 7):
            for i in range(-n - 1, n + 2):
                x, y = (i + 0.5 * (j % 2)) * s, j * s * 0.866
                r, a = math.hypot(x, y), math.atan2(y, x)
                if not r0 <= r < r1:
                    continue
                e = np.array([[math.cos(a) * 3.0, math.sin(a) * 3.0, 7.7]])
                big, small = float(sc.fbm(e, 2, 5)[0]), float(sc.noise3(np.array([[x * 0.55, y * 0.55, 1.0]]), 6)[0])
                climb = (r - 25.4) / 9.0
                h = 0.35 + 3.6 * climb + (7.2 + 8.5 * big) * sc.step(climb + 0.30 * (small - 0.5), 0.36, 0.80) + 2.0 * (small - 0.45)
                h *= 1 - 0.55 * smooth(0.72, 0.97, math.sin(a))                      # lower to the north: the volcano stands over it
                d, _ = river(x, y)
                if d < 1.9 and r < 27.0:
                    continue
                if d < 4.2 and r > 26.2:                     # the bed the lava runs over, and the cheeks of the gap
                    h = min(h, 5.4 + 0.45 * (r - 27)) if d < 1.75 else max(h, (8.9 - 1.1 * (d - 1.75)) * smooth(25.6, 27.4, r))
                step_ = 0.42
                h = max(0.25, round(h / step_) * step_ + rng.uniform(-0.12, 0.12))
                if rng.random() < 0.10:
                    h = max(0.3, h - rng.uniform(0.4, 1.2))
                cells[zone, i, j] = (x + rng.uniform(-0.05, 0.05) * s, y + rng.uniform(-0.05, 0.05) * s, s, h, r)
    for (zone, i, j), (x, y, s, h, r) in cells.items():
        k = j % 2
        near = [cells.get((zone, i + a, j + b)) for a, b in ((1, 0), (-1, 0), (k, 1), (k - 1, 1), (k, -1), (k - 1, -1))]
        inner = min([c[3] for c in near if c] + ([-0.8] if zone == 0 and r < 26.9 else [2.0] if r < 31.2 else []))
        z0 = min(inner, h) - 0.35
        patch = 0.62 + 0.62 * float(sc.noise3(np.array([[x * 0.17, y * 0.17, 4.0]]), 15)[0])
        column(st, rng, x, y, s / math.sqrt(3) * 1.045, z0, h, "rim", patch, joints=min(4 if zone == 0 else 2, int((h - z0) / 1.1)), sides=6, a0=math.pi / 6, jitter=0.03)
    for k in range(46):                                      # broken pieces at its foot
        a, r, s = rng.uniform(0, 6.28), rng.uniform(24.9, 25.9), rng.choice((0.14, 0.2, 0.28, 0.4))
        x, y = r * math.cos(a), r * math.sin(a)
        if river(x, y)[0] < RIVER_W + 0.8 or min(abs(x), abs(y)) < 1.6:
            continue
        V, F, t = basalt(rng, s, -s * rng.uniform(1.0, 1.8), s * 1.2)
        R = np.array(Matrix.Rotation(rng.uniform(0, 6.28), 3, "Z") @ Matrix.Rotation(rng.uniform(1.2, 1.75), 3, "Y"))
        st.add("basalt", V, F, at=(x, y, height(x, y) + s * 0.6), rot=R, tone=t)


def boulders(st):
    """Clinker strewn over the ash."""
    rng = random.Random(77)
    for _ in range(300):
        a, r = rng.uniform(0, 6.28), 13.4 + 11.5 * math.sqrt(rng.random())
        x, y, s = r * math.cos(a), r * math.sin(a), rng.choice((0.03, 0.04, 0.05, 0.07, 0.11, 0.16))
        if min(abs(x), abs(y)) < 1.7 or bank(x, y) < 0.4 or abs(x) < 4.2 and 14.4 < y < 22.4:
            continue
        st.add("basalt", *sc.rock(rng, (s * rng.uniform(1.0, 1.7), s, s * 0.75), 1, 7, 0.0), at=(x, y, height(x, y) + s * 0.10), yaw=a * 7, tone=rng.uniform(0.35, 0.65), spread=0)


# ----------------------------------------------------------------------------------------
# signs, chains, fires
# ----------------------------------------------------------------------------------------

def sign(st, g, at, R, w, h, out=0.012, wide=0.030):
    """A glyph on a surface whose frame is R (its columns: along, into the stone, up)."""
    for stroke in sc.GLYPHS[g % len(sc.GLYPHS)]:
        st.add("rune", *sc.ribbon(np.array(stroke) * (w, h), wide, out), at=at, rot=R, spread=0, shade=False)


def chain(st, a, b, sag, size=0.17):
    """Interlocking links from a to b on a sagging curve."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    n = max(4, int(np.linalg.norm(b - a) * 1.06 / (size * 1.42)))
    q = np.linspace(0, 1, n + 1)
    P = a + (b - a) * q[:, None] - UP * (sag * 4 * q * (1 - q))[:, None]
    S, T = 10, 4
    t, u = np.meshgrid(2 * np.pi * np.arange(S) / S, 2 * np.pi * np.arange(T) / T, indexing="ij")
    c, s = np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.75, np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.75   # a rounded oblong, not an egg
    rad = size * 0.185
    L = np.stack([c * size + np.cos(t) * np.cos(u) * rad, s * size * 0.60 + np.sin(t) * np.cos(u) * rad, np.sin(u) * rad], axis=2).reshape(-1, 3)
    F = [[i * T + k, ((i + 1) % S) * T + k, ((i + 1) % S) * T + (k + 1) % T, i * T + (k + 1) % T] for i in range(S) for k in range(T)]
    for i in range(n):
        d = P[i + 1] - P[i]
        d /= np.linalg.norm(d)
        side = np.cross(d, UP if abs(d[2]) < 0.95 else (1.0, 0, 0))
        side /= np.linalg.norm(side)
        up = np.cross(side, d)
        R = np.stack([d, side, np.cross(d, side)], 1) if i % 2 else np.stack([d, up, np.cross(d, up)], 1)
        st.add("iron", L, F, at=(P[i] + P[i + 1]) / 2, rot=R, tone=0.85, spread=0.06, shade=False)


def fire(st, x, y, z, r, h):
    """An iron bowl of coals, rim at z + 0.55 r; the game lights it."""
    st.add("iron", *sc.lathe([(0.16 * r, -0.12 * r), (0.30 * r, 0.0), (0.78 * r, 0.22 * r), (1.0 * r, 0.55 * r), (0.90 * r, 0.55 * r), (0.62 * r, 0.30 * r), (0.01, 0.24 * r)], 16), at=(x, y, z), spread=0)
    st.add("brass", *sc.lathe([(1.0 * r, 0.47 * r), (1.07 * r, 0.50 * r), (1.07 * r, 0.57 * r), (0.95 * r, 0.58 * r)], 16), at=(x, y, z), spread=0)
    V, F = sc.rock(random.Random(int(x * 10)), (0.78 * r, 0.78 * r, 0.30 * r), 1, 9, 0.25)
    st.add("coals", V, F, at=(x, y, z + 0.34 * r), spread=0)
    bl.add_flame(x, y, z + 0.36 * r, h)


def lamp(st, rng, x, y, z, h=1.5):
    """A stone post with a bowl of fire."""
    bl.add_cyl(x, y, 0.24, z - 0.2, z + h + 0.3)
    st.add("stone_dark", *sc.block(rng, (0.26, 0.26, 0.10), 0.03, 1), at=(x, y, z + 0.05), soil=0.15)
    st.add("stone_dark", *sc.block(rng, (0.20, 0.20, (h - 0.24) / 2), 0.03, 1, taper=0.74), at=(x, y, z + 0.155 + (h - 0.24) / 2))
    st.add("stone_dark", *sc.block(rng, (0.19, 0.19, 0.045), 0.02, 0), at=(x, y, z + h - 0.035))
    for f in range(4):
        R = np.array(Matrix.Rotation(f * math.pi / 2, 3, "Z") @ Matrix.Rotation(-0.035, 3, "X"))
        sign(st, int(x * 7 + y * 3) + f * 3, np.array((x, y, z + 0.66 * h)) + R @ np.array((0, -0.166, 0)), R, 0.15, 0.20)
    fire(st, x, y, z + h + 0.05, 0.25, 0.75)


# ----------------------------------------------------------------------------------------
# the island
# ----------------------------------------------------------------------------------------

def island(st):
    rng = random.Random(31)
    bl.add_cyl(0, 0, 6.75, -0.3, 0.06, walkable=True)
    V, F = sc.lathe([(6.76, -0.3), (6.76, 0.012)], 72)
    st.add("stone_dark", *sc.cap(V, F, 72), tone=0.5, spread=0)
    rings = (1.42, 2.40, 3.36, 4.36, 5.55, 6.72)
    for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
        n, off = max(8, int(2 * math.pi * r1 / 1.12)), rng.random()
        for k in range(n):
            a0, a1 = 2 * math.pi * (k + off) / n, 2 * math.pi * (k + 1 + off) / n
            bl.slab(st, rng, r0, r1, a0, a1, 0.0, 0.060 + (0 if i == 2 else rng.uniform(-0.008, 0.006)), 0.0 if i == 2 else 0.20, dim=0.50 if i == 2 else 1.0)
    bl.medallion(st)
    for r in (2.40, 3.36, 4.36, 6.735):                      # fire in the joints
        st.add("crack_fire", *sc.lathe([(r + 0.016, 0.036), (r + 0.008, 0.050), (r - 0.008, 0.050), (r - 0.016, 0.036)], 96), spread=0, shade=False)
    for k in range(18):                                      # a ring of signs let into the floor
        a = 2 * math.pi * (k + 0.5) / 18
        out = np.array((math.cos(a), math.sin(a), 0))
        R = np.stack([np.cross(out, UP), -UP, out], 1)
        sign(st, k * 5 + 2, out * 3.86 + UP * 0.058, R, 0.44, 0.56, 0.012, 0.045)
    for i, (r0, r1, gone) in enumerate(((6.80, 8.02, 0.03), (8.02, 9.28, 0.10))):              # worn slabs out to the brink
        n = int(2 * math.pi * r1 / 1.35)
        for k in range(n):
            if rng.random() < gone:
                continue
            bl.slab(st, rng, r0, r1, 2 * math.pi * (k + 0.5 * i) / n, 2 * math.pi * (k + 1 + 0.5 * i) / n, -0.10, 0.032 - 0.006 * i + rng.uniform(-0.012, 0.010), 0.34)
    for k, h in enumerate(PYLONS):
        a = math.radians(22.5 + 45 * k)
        p = np.array((8.35 * math.cos(a), 8.35 * math.sin(a), 0.0))
        broken = k in (2, 7)
        bl.add_cyl(p[0], p[1], 0.56, 0, h + 0.4)
        st.add("stone_dark", *sc.block(rng, (0.66, 0.66, 0.11), 0.03, 1), at=p + UP * 0.10, yaw=a)
        st.add("stone_dark", *sc.block(rng, (0.58, 0.58, 0.09), 0.03, 0), at=p + UP * 0.28, yaw=a)
        full = 3.4
        w1 = 0.49 - 0.13 * h / full
        V, F = sc.block(rng, (0.49, 0.49, h / 2), 0.035, 3 if broken else 1, taper=w1 / 0.49)
        if broken:                                           # snapped off on the slant
            V[:, 2] += (V[:, 2] > h / 2 - 0.15) * (0.55 * V[:, 0] - 0.25 * V[:, 1] + 0.10 * np.sin(V[:, 1] * 23))
        st.add("obsidian", V, F, at=p + UP * (0.36 + h / 2), yaw=a, spread=0.02)
        slope = math.atan(0.13 / full)
        n = 2 if broken else 4
        for f in range(4):                                   # an inscription on all four faces, in a frame
            R = np.array(Matrix.Rotation(a + f * math.pi / 2, 3, "Z") @ Matrix.Rotation(-slope, 3, "X"))
            face = lambda z: p + R @ np.array((0, -(0.49 * math.cos(slope) + 0.001), z)) + UP * 0.36                     # noqa: B023, E731
            for j in range(n):
                sign(st, k * 3 + f * 5 + j * 2, face(0.50 + j * 0.62), R, 0.40, 0.44)
            top = 0.20 + n * 0.62
            frame = [[(-0.235, 0.20), (-0.235, top)], [(0.235, 0.20), (0.235, top)], [(-0.235, 0.20), (0.0, 0.13), (0.235, 0.20)]]
            for stroke in frame + ([] if broken else [[(-0.235, top), (0.0, top + 0.08), (0.235, top)]]):
                q = np.array(stroke)
                q = np.concatenate([q[i] + (q[i + 1] - q[i]) * np.linspace(0, 1, 4)[:, None] for i in range(len(q) - 1)])
                st.add("rune", *sc.ribbon(q, 0.018), at=face(0.0), rot=R, spread=0, shade=False)
        if broken:
            for _ in range(5):
                b, s = rng.uniform(0, 6.28), rng.uniform(0.07, 0.17)
                st.add("obsidian", *sc.rock(rng, (s * 1.4, s, s * 0.8), 1, 6, 0.0), at=p + (0.85 * math.cos(b), 0.85 * math.sin(b), 0.03 + s * 0.3), yaw=b)
            continue
        z = h + 0.36
        st.add("brass", *sc.block(rng, (w1 + 0.07, w1 + 0.07, 0.05), 0.02, 0), at=p + UP * (z + 0.03), yaw=a, spread=0)
        st.add("brass", *sc.block(rng, (w1 - 0.05, w1 - 0.05, 0.05), 0.02, 0), at=p + UP * (z + 0.12), yaw=a, spread=0)
        fire(st, p[0], p[1], z + 0.20, 0.30, 0.95)
        if k % 2 == 0:                                       # chained to the far bank
            q = np.array((14.4 * math.cos(a), 14.4 * math.sin(a), 0.0))
            if river(q[0], q[1])[0] > RIVER_W + 0.9:
                zq = height(q[0], q[1])
                bl.add_cyl(q[0], q[1], 0.36, zq - 0.2, zq + 0.9)
                anchor(st, rng, q[0], q[1], zq, 0.30, 0.95, a)
                inn = -p / np.linalg.norm(p)
                chain(st, p + UP * (h + 0.22) - inn * 0.42, q + UP * (zq + 0.78), 0.9)


def anchor(st, rng, x, y, z, w, h, yaw):
    """A squat post with an iron ring to take a chain."""
    st.add("stone_dark", *sc.block(rng, (w * 1.15, w * 1.15, 0.5 * h + 0.1), 0.04, 2, taper=0.80), at=(x, y, z + 0.5 * h - 0.1), yaw=yaw, soil=0.3)
    st.add("iron", *sc.block(rng, (w * 0.98, w * 0.98, 0.05), 0.015, 0), at=(x, y, z + 0.70 * h), yaw=yaw, spread=0)


# ----------------------------------------------------------------------------------------
# bridges and paths
# ----------------------------------------------------------------------------------------

def deck(st, rng, d, s, a, b, top, half=BRIDGE, ragged=()):
    """Courses of flagstones across, from a to b along d; ragged: the ends that have broken away."""
    t = a
    ang = math.atan2(d[1], d[0])
    while t < b - 0.05:
        w = min(rng.uniform(0.50, 0.70), b - t)
        if b - t - w < 0.25:
            w = b - t
        cuts = [-half + 0.21, *sorted(rng.uniform(-0.62, 0.62) * half for _ in range(2 if half > 1 else 1)), half - 0.21]
        cuts = [c for i, c in enumerate(cuts) if i == 0 or c - cuts[i - 1] > 0.22]
        for v0, v1 in zip(cuts, cuts[1:]):
            u0, u1 = t + 0.007, t + w - 0.007
            if any(abs(t + w - e) < 0.05 for e in ragged):
                u1 += rng.uniform(-0.22, 0.12)
            if any(abs(t - e) < 0.05 for e in ragged):
                u0 -= rng.uniform(-0.22, 0.12)
            P = np.array([(u0, v0 + 0.007), (u1, v0 + 0.007), (u1, v1 - 0.007), (u0, v1 - 0.007)])
            for Q in sc.split(P, P.mean(0), (rng.uniform(-1, 1), 0.7), 0.005) if rng.random() < 0.18 else [P]:
                st.add("stone", *sc.prism(Q, -0.26, 0.0, 0.02, [rng.uniform(-0.008, 0.004) for _ in Q]), at=(0, 0, top), yaw=ang, tone=rng.uniform(0.74, 1.0))
        t += w


def bridges(st):
    rng = random.Random(6)
    for k, ang in enumerate((0, math.pi / 2, math.pi, -math.pi / 2)):
        d = np.array((math.cos(ang), math.sin(ang), 0.0))
        s = np.array((-d[1], d[0], 0.0))
        r0, r1, top = 8.75, 13.35, 0.13
        spans = ((r0, 10.15), (11.95, r1)) if k == 2 else ((r0, r1),)      # the western bridge has lost most of its middle
        for a, b in spans:
            c = d * (a + b) / 2
            bl.add_box(c[0], c[1], (b - a) / 2, BRIDGE, ang, -0.35, top, walkable=True)
            deck(st, rng, d, s, a, b, top, ragged=(10.15, 11.95) if k == 2 else ())
            for sd in (-1, 1):                               # kerbs in lengths, and the girder under each side
                n = max(1, round((b - a) / 0.92))
                for i in range(n):
                    m = a + (i + 0.5) * (b - a) / n
                    st.add("stone_dark", *sc.block(rng, ((b - a) / n / 2 - 0.004, 0.115, 0.125), 0.025, 1), at=d * m + s * sd * (BRIDGE - 0.1) + UP * (top + 0.035), yaw=ang + rng.uniform(-0.01, 0.01), tone=rng.uniform(0.85, 1.05))
                st.add("stone_dark", *sc.block(rng, ((b - a) / 2, 0.17, 0.15), 0.03, 2), at=c + s * sd * (BRIDGE - 0.16) + UP * (top - 0.36), yaw=ang, tone=0.9)
        if k == 2:                                           # one side of it still holds: a narrow way over
            c = d * 11.05 + s * 1.05
            bl.add_box(c[0], c[1], 0.95, 0.5, ang, -0.35, top, walkable=True)
            for u0, u1 in ((10.12, 10.98), (10.99, 11.98)):
                st.add("stone", *sc.block(rng, ((u1 - u0) / 2, 0.49, 0.13), 0.025, 2), at=d * (u0 + u1) / 2 + s * 1.05 + UP * (top - 0.13), yaw=ang + rng.uniform(-0.012, 0.012), tone=rng.uniform(0.8, 0.95))
            st.add("stone_dark", *sc.block(rng, (0.98, 0.18, 0.13), 0.03, 1), at=c + UP * (top - 0.38), yaw=ang)
            R = np.array(Matrix.Rotation(ang + 0.35, 3, "Z") @ Matrix.Rotation(0.2, 3, "Y") @ Matrix.Rotation(0.16, 3, "X"))      # the fallen middle, tilted in the lava
            st.add("stone_dark", *sc.block(rng, (0.62, 0.80, 0.13), 0.04, 3), at=(-11.0, 0.45, LAVA + 0.02), rot=R)
            st.add("stone_dark", *sc.block(rng, (0.34, 0.28, 0.12), 0.04, 2), at=(-10.6, -0.95, LAVA + 0.03), rot=R.T)
        for m in ((10.2, 11.9) if k != 2 else (9.9, 12.2)):  # piers standing in the lava
            for sd in (-0.8, 0.8):
                p = d * m + s * sd
                column(st, rng, p[0], p[1], 0.38, LAVA - 0.3, -0.14, sides=6)
        for sd in (-1, 1):                                   # lamps at the outer end
            p = d * (R_OUT + 1.0) + s * sd * (BRIDGE + 0.42)
            lamp(st, rng, p[0], p[1], height(p[0], p[1]))
    for a in RIVERS:                                         # stepping stones in the rivers: the short cut on and off the north terrace
        t = 17.6
        mid = 0.55 * math.sin(t * 0.55 + a * 3)
        x, y = t * math.cos(a) - mid * math.sin(a), t * math.sin(a) + mid * math.cos(a)
        bl.add_cyl(x, y, 0.85, LAVA - 0.4, 0.02, walkable=True)
        for i in range(-1, 2):
            for j in range(-1, 2):
                if (i, j) in ((1, -1), (1, 1)):
                    continue
                column(st, rng, x + (i + 0.5 * (j % 2)) * 0.62, y + j * 0.537, 0.375, LAVA - 0.3, 0.02 + rng.uniform(-0.02, 0.0), sides=6, a0=math.pi / 6, jitter=0.03)


def paths(st):
    """Crazy paving from each bridge outward, sinking into the ash."""
    rng = random.Random(11)
    for k, ang in enumerate((0, math.pi / 2, math.pi, -math.pi / 2)):
        end = 14.75 if k == 1 else 24.4
        d = np.array((math.cos(ang), math.sin(ang)))
        side = np.array((-d[1], d[0]))
        P = np.array([(t + rng.uniform(-0.24, 0.24), s + rng.uniform(-0.20, 0.20)) for i, t in enumerate(np.arange(13.0, end + 1, 0.70)) for s in np.arange(-1.95, 2.0, 0.78) + 0.39 * (i % 2)])
        for Q in sc.paving(P, (13.38, -2.1, end, 2.1), 0.045):
            c = Q.mean(0)
            edge = abs(c[1]) - 1.25 - 0.22 * math.sin(c[0] * 1.3 + k) + 0.05 * max(0, c[0] - 17)
            if rng.random() < (0.92 if edge > 0.30 else 0.50 if edge > 0 else 0.07):
                continue
            for q in sc.split(Q, c, (rng.uniform(-1, 1), 0.6), 0.007) if rng.random() < 0.2 else [Q]:
                W = np.array([d * u + side * v for u, v in q])
                z = np.array([height(*p) + 0.034 + rng.uniform(-0.010, 0.008) for p in W])
                st.add("stone", *sc.prism(W, z.min() - 0.10, z.min(), 0.016, z - z.min()), tone=rng.uniform(0.62, 0.86), soil=0.05)


# ----------------------------------------------------------------------------------------
# north: the altar
# ----------------------------------------------------------------------------------------

def dais(st):
    """Stairs up to the altar and the greatsword chained into it."""
    rng = random.Random(14)
    cx, cy, hx, hy = DAIS
    zg = min(height(cx + dx, cy + dy) for dx in (-hx, 0, hx) for dy in (-hy, 0, hy))
    top = 1.15
    bl.add_box(cx, cy, hx, hy, 0, zg - 0.5, top, walkable=True)
    for yaw, dx, dy, w in ((0, 0, -hy + 0.28, hx), (math.pi / 2, hx - 0.28, 0, hy), (math.pi, 0, hy - 0.28, hx), (-math.pi / 2, -hx + 0.28, 0, hy)):
        bl.masonry(st, rng, cx + dx, cy + dy, yaw, w - 0.02, 0.26, zg - 0.4, top - 0.16, 0.40, 0.95, 0, 0.72, 0.3)
    nx, ny = 6, 5
    for i in range(nx):
        for j in range(ny):
            u0, u1 = (-hx - 0.06 + (2 * hx + 0.12) * q / nx for q in (i, i + 1))
            v0, v1 = (-hy - 0.06 + (2 * hy + 0.12) * q / ny for q in (j, j + 1))
            P = np.array([(u0 + 0.008, v0 + 0.008), (u1 - 0.008, v0 + 0.008), (u1 - 0.008, v1 - 0.008), (u0 + 0.008, v1 - 0.008)])
            for Q in sc.split(P, P.mean(0) + 0.12, (rng.uniform(-1, 1), 0.6), 0.005) if rng.random() < 0.25 else [P]:
                st.add("stone", *sc.prism(Q, -0.17, 0.0, 0.022), at=(cx, cy, top + rng.uniform(-0.006, 0.003)), tone=rng.uniform(0.80, 1.0))
    depth, y0 = 0.5, cy - hy
    foot = min(height(cx + dx, y0 - depth * k) for k in range(1, 6) for dx in (-1.6, 0, 1.6))
    n = max(2, math.ceil((top - foot) / 0.28))
    for k in range(n - 1):
        h = foot + (k + 1) * (top - foot) / n
        y = y0 - depth / 2 - depth * (n - 2 - k)
        bl.add_box(cx, y, 1.9, depth / 2, 0, foot - 0.5, h, walkable=True)
        cuts = [-1.9, rng.uniform(-0.9, -0.4), rng.uniform(0.4, 0.9), 1.9]
        for u0, u1 in zip(cuts, cuts[1:]):
            P = np.array([(u0 + 0.004, -depth / 2), (u1 - 0.004, -depth / 2), (u1 - 0.004, depth / 2 + 0.04), (u0 + 0.004, depth / 2 + 0.04)])
            st.add("stone", *sc.prism(P, foot - 0.4 - h, 0.0, 0.026, [rng.uniform(-0.012, 0.0) for _ in P]), at=(cx, y, h), tone=rng.uniform(0.80, 1.0), soil=0.2)
    for sx in (-1, 1):
        st.add("stone_dark", *sc.block(rng, (0.20, 0.95, 0.50), 0.03, 1), at=(cx + sx * 2.12, y0 - 0.90, foot + 0.22), tone=0.95, soil=0.3)
        lamp(st, rng, cx + sx * (hx - 0.4), cy - hy + 0.4, top, 1.1)
    sword(st, rng, cx, cy + 0.9, top)
    for sx in (-1, 1):                                       # chained to four posts
        for y, sag in ((cy - 1.0, 0.7), (cy + 2.3, 0.5)):
            q = np.array((cx + sx * (hx + 1.7), y, 0.0))
            z = height(q[0], q[1])
            bl.add_cyl(q[0], q[1], 0.42, z - 0.2, z + 1.05)
            anchor(st, rng, q[0], q[1], z, 0.36, 1.08, 0.0)
            chain(st, PLACE((sx * 1.45, 0, 6.02), cx, cy + 0.9, top), q + UP * (z + 0.92), sag, 0.21)


TILT = np.array(Matrix.Rotation(math.radians(-7), 3, "X") @ Matrix.Rotation(math.radians(4), 3, "Y"))


def PLACE(p, x, y, z):
    return np.array((x, y, z)) + TILT @ (np.asarray(p, dtype=float) * 0.82)


def sword(st, rng, x, y, top):
    """Point down through a cracked seal, leaning back a little."""
    put = lambda mat, V, F, **kw: st.add(mat, np.asarray(V), F, at=(x, y, top), rot=TILT, scale=0.82, spread=0, **kw)     # noqa: E731
    bl.add_box(x, y + 0.05, 0.7, 0.35, 0, top - 0.4, top + 6)
    Z = np.concatenate([np.linspace(-0.6, 5.7, 34), [5.95, 6.05]])
    half = [(-1.0, 0.0), (-0.70, 0.50), (-0.34, 0.92), (-0.24, 1.0), (-0.17, 0.62), (0.17, 0.62), (0.24, 1.0), (0.34, 0.92), (0.70, 0.50)]    # edge, bevel, ridge, fuller
    ring = np.array(half + [(-a, -b) for a, b in half])
    V = []
    for z in Z:
        w, t = np.interp(z, [-0.6, 0.0, 5.6, 6.05], [0.41, 0.44, 0.62, 0.66]), np.interp(z, [-0.6, 6.05], [0.125, 0.165])
        nick = [0.045 * max(0.0, float(sc.noise3(np.array([[z * 2.6, e, 3.0]]), 4)[0]) - 0.62) / 0.38 for e in (0.0, 9.0)]
        E = ring * (w, t)
        E[0, 0] += nick[0]
        E[9, 0] -= nick[1]
        V.append(np.c_[E[:, 0], -E[:, 1], np.full(18, z)])
    F = [[j * 18 + k, j * 18 + (k + 1) % 18, (j + 1) * 18 + (k + 1) % 18, (j + 1) * 18 + k] for j in range(len(Z) - 1) for k in range(18)]
    put("blade", np.concatenate(V), F)
    for side in (0, 1):                                      # an inscription down the fuller, both faces
        R = TILT @ np.array(Matrix.Rotation(side * math.pi, 3, "Z"))
        for j in range(8):
            sign(st, j * 3 + 1, PLACE((0, (-1 if side == 0 else 1) * np.interp(0.8 + j * 0.62, [-0.6, 6.05], [0.080, 0.105]), 0.8 + j * 0.62), x, y, top), R, 0.19, 0.36, 0.008, 0.026)
    # the guard: a block with drooping arms, clawed at their ends; brass where it was gilded
    V, F = sc.block(rng, (0.40, 0.25, 0.20), 0.06, 0)
    put("blade", V + (0, 0, 6.18), F, tone=0.6)
    for s in (-1, 1):
        P = np.array([(0.30, 0, 6.20), (0.75, 0, 6.24), (1.15, 0, 6.17), (1.48, 0, 5.98), (1.66, 0, 5.68), (1.70, 0, 5.40)]) * (s, 1, 1)
        V, F = sc.tube(P, [0.17, 0.15, 0.14, 0.135, 0.11, 0.03], 8)
        put("blade", V, F, tone=0.6)
        for i, r in ((1, 0.185), (3, 0.170)):
            d = P[i + 1] - P[i - 1]
            V, F = sc.tube([P[i] - d * 0.06, P[i] - d * 0.05, P[i] + d * 0.05, P[i] + d * 0.06], [r * 0.8, r, r, r * 0.8], 10, tip=False)
            put("brass", V, F)
    V, F = sc.lathe([(0.17, 6.36), (0.20, 6.40), (0.20, 6.50), (0.15, 6.54)], 14)
    put("brass", V, F)
    prof = [(0.150, 6.54)]
    for i in range(12):                                      # leather wound round the grip
        z = 6.56 + i * 0.112
        prof += [(0.138, z), (0.158, z + 0.030), (0.158, z + 0.080), (0.138, z + 0.110)]
    V, F = sc.lathe(prof, 12)
    put("wood", V, F, tone=0.6)
    V, F = sc.lathe([(0.14, 7.88), (0.19, 7.92), (0.19, 8.00), (0.15, 8.04), (0.24, 8.14), (0.31, 8.32), (0.24, 8.50), (0.10, 8.58), (0.08, 8.66), (0.002, 8.68)], 8)
    put("brass", V, F)
    for s in (-1, 1):
        V, F = sc.lathe([(0.17, 0.0), (0.17, 0.03), (0.10, 0.07), (0.002, 0.085)], 8)
        put("rune", np.c_[V[:, 0], -s * (V[:, 2] + 0.245), s * V[:, 1]] + (0, 0, 6.18), F)
    ring = lambda r0, r1: st.add("brass", *sc.lathe([(r1, -0.02), (r1, 0.006), (r1 - 0.006, 0.010), (r0 + 0.006, 0.010), (r0, 0.006), (r0, -0.02)], 56), at=(x, y, top), spread=0, shade=False)   # noqa: E731
    ring(1.20, 1.31)
    ring(0.86, 0.90)
    for k in range(9):                                       # it went in hard: fire in the cracks it made
        a = 2 * math.pi * (k + rng.uniform(-0.3, 0.3)) / 9
        P = [np.array((0.28 * math.cos(a), 0.12 * math.sin(a)))]
        for _ in range(rng.randint(3, 6)):
            a += rng.uniform(-0.6, 0.6)
            P.append(P[-1] + np.array((math.cos(a), math.sin(a))) * rng.uniform(0.18, 0.30))
        streak(st, [(x + p[0], y + p[1], top + 0.007) for p in P], 0.030, rng)


def streak(st, P, w, rng):
    """A glowing crack lying on the ground along P (x, y, z), wide where it starts."""
    P = np.asarray(P, dtype=float)
    q = np.linspace(0, 1, len(P))
    D = np.gradient(P, axis=0)[:, :2]
    N = np.c_[-D[:, 1], D[:, 0]] / np.linalg.norm(D, axis=1, keepdims=True)
    W = w * (1 - q ** 1.5) * np.array([rng.uniform(0.7, 1.2) for _ in P])
    n, K = len(P), ((-1.9, 0.0), (-0.8, 0.22), (0.0, 1.0), (0.8, 0.22), (1.9, 0.0))
    V = np.concatenate([np.c_[P[:, :2] + N * (W * k)[:, None], P[:, 2] - 0.004 * abs(k)] for k, _ in K])
    heat = np.concatenate([np.outer(h * (1 - 0.45 * q), (1.0, 0.25 + 0.75 * h, 0.15 + 0.85 * h)) for _, h in K])
    st.add("crack_fire", V, [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(len(K) - 1) for i in range(n - 1)], tone=heat, spread=0, shade=False)


# ----------------------------------------------------------------------------------------
# west, east, south
# ----------------------------------------------------------------------------------------

def west(st):
    """A colonnade walked by nobody: two rows of columns (most snapped) and an arch still standing."""
    rng = random.Random(5)
    for i, (x, y, h) in enumerate(COLUMNS):
        z = height(x, y)
        bl.add_cyl(x, y, 0.56, z, z + 0.4 + h)
        whole, tone, p = h > 3.5, rng.uniform(0.82, 0.96), np.array((x, y, z))
        st.add("stone", *sc.block(rng, (0.60, 0.60, 0.17), 0.03, 1), at=p + UP * 0.12, tone=tone, soil=0.3)
        st.add("stone", *sc.lathe([(0.46, 0.28), (0.535, 0.30), (0.555, 0.345), (0.535, 0.39), (0.485, 0.405), (0.475, 0.425), (0.505, 0.445), (0.450, 0.49)], 28), at=p, tone=tone)
        st.add("stone", *sc.shaft(rng, h - 0.08, 0.435, 0.375, 16, max(1, round(h)), not whole), at=p + UP * 0.48, tone=tone)
        if whole:
            t = h + 0.40
            st.add("stone", *sc.lathe([(0.380, t), (0.405, t + 0.012), (0.405, t + 0.035), (0.385, t + 0.045), (0.395, t + 0.075), (0.490, t + 0.150), (0.525, t + 0.175)], 28), at=p, tone=tone)
            st.add("stone", *sc.block(rng, (0.62, 0.62, 0.085), 0.022, 1), at=p + UP * (t + 0.255), tone=tone)
        bl.rubble(st, rng, x, y, 1.3, 7, (0.05, 0.18))
    for x, y in DRUMS:                                       # their drums lie beside them
        g = height(x, y) + 0.36
        bl.add_cyl(x, y, 0.55, g - 0.4, g + 0.4)
        V, F = sc.shaft(rng, 1.0, 0.40, 0.385, 16, 1, True)
        V, F = sc.cap(V - (0, 0, 0.5), F, 48, last=False)
        R = np.array(Matrix.Rotation(0.54 + rng.uniform(-0.3, 0.3), 3, "Z") @ Matrix.Rotation(math.pi / 2 - 0.03, 3, "Y"))
        st.add("stone", V, F, at=(x, y, g - 0.02), rot=R, tone=rng.uniform(0.80, 0.95), soil=0.3)
    x, half = -22.6, 1.75                                    # the arch across the path's end
    for sy in (-1, 1):
        z = height(x, sy * half)
        bl.add_box(x, sy * half, 0.5, 0.42, 0, z - 0.2, z + 5.4)
        st.add("stone", *sc.block(rng, (0.60, 0.52, 0.20), 0.035, 1), at=(x, sy * half, z + 0.12), tone=0.9, soil=0.3)
        bl.masonry(st, rng, x, sy * half, 0, 0.48, 0.40, z + 0.32, z + 2.74, 0.48, 0.96, 0, 0.92, 0, joint=0.001)
        st.add("stone", *sc.block(rng, (0.58, 0.50, 0.09), 0.025, 1), at=(x, sy * half, z + 2.83), tone=0.95)
    z = height(x, 0) + 2.95
    n, r0, r1 = 13, half - 0.40, half + 0.36
    for k in range(n):
        P = sc.sector(r0, r1 + (0.16 if k == n // 2 else 0), math.pi * k / n + 0.0008, math.pi * (k + 1) / n - 0.0008, 2)
        t = rng.uniform(0.82, 1.0)
        for m in (1, -1):                                    # (both faces dressed)
            V, F = sc.prism(P if m == 1 else P[::-1] * (1, -1), -0.46, 0.46, 0.03)
            V[:, 2] = np.maximum(V[:, 2], 0.0)
            W = np.c_[V[:, 2], V[:, 0], V[:, 1]] if m == 1 else np.c_[-V[:, 2], V[:, 0], -V[:, 1]]
            st.add("stone", W, F, at=(x, 0, z), tone=t, spread=0.02)
    for cx, cy, rot, hx, h in WALLS:                         # low broken walls to fight round
        z = height(cx, cy)
        bl.add_box(cx, cy, hx, 0.32, rot, z - 0.2, z + h)
        bl.masonry(st, rng, cx, cy, rot, hx, 0.31, z - 0.3, z + h + 0.10, 0.40, 0.82, 1.3, 0.86)
        bl.rubble(st, rng, cx, cy, 1.9, 10, (0.05, 0.22))


def east(st):
    """The colossus' helmet, sunk to the chin, its slits still glowing; and its gauntlet, clawing out of the ground."""
    import sdf
    c = np.array((19.2, 3.9, height(19.2, 3.9) + 1.05))
    bl.add_cyl(c[0], c[1], 2.1, -0.5, 3.0)
    R = np.array(Matrix.Rotation(math.radians(286), 3, "Z") @ Matrix.Rotation(math.radians(-6), 3, "X") @ Matrix.Rotation(math.radians(15), 3, "Y"))
    worn = lambda f, k=1.0: lambda P: f(P) + k * (0.008 * sc.fbm(P * 2.2, 3, 2) + 0.05 * sc.step(sc.fbm(P * 1.1, 2, 12), 0.30, 0.38))      # noqa: E731
    put = lambda mat, f, lo, hi, h, tris, k=1.0, tone=1.0: st.add(mat, *shape(sdf, worn(f, k), lo, hi, h, tris), at=c, rot=R, spread=0, soil=0.35, tone=tone)     # noqa: E731
    egg = sdf.egg((0, 0, 0.15), (1.92, 2.10, 2.32))
    cheeks = sdf.mirrored(sdf.blend(0.10, sdf.egg((0.98, -1.18, -1.0), (0.90, 1.06, 1.55)), sdf.egg((1.35, -0.2, -1.2), (0.66, 1.25, 1.35))))
    slits = sdf.mirrored(sdf.cone((0.34, -2.12, 0.00), (1.40, -1.56, 0.20), 0.17, 0.10))
    mouth = sdf.cone((0, -2.55, -0.35), (0, -2.40, -2.4), 0.13, 0.30)
    skull = sdf.carve(sdf.blend(0.06, egg, cheeks), sdf.blend(0.02, slits, mouth), 0.05)
    seam = lambda P: skull(P) + 0.045 * np.exp(-((np.abs(P[:, 0]) - 0.92 - 0.10 * P[:, 2]) / 0.035) ** 2) * (P[:, 2] > 0.75) + 0.05 * np.exp(-((P[:, 2] + 0.02 + 0.10 * P[:, 1]) / 0.035) ** 2) * (P[:, 1] > -0.9)      # noqa: E731
    put("steel", seam, (-2.4, -2.7, -2.0), (2.4, 2.4, 2.8), 0.070, 13000)

    def crest(P):                                            # a comb of metal feathers, a piece struck out of it
        y, z = P[:, 1] / 2.15, (P[:, 2] - 0.2) / 2.35
        r, a = np.hypot(y, z), np.arctan2(z, -y)
        out = 1.30 + 0.14 * np.exp(-((a - 1.1) / 0.5) ** 2) - 0.10 * np.abs(np.sin(a * 9))
        out = out - 0.42 * ((a > 1.94) & (a < 2.18))
        thick = 0.15 - 0.030 * (np.abs(np.sin(a * 9)) < 0.18) * (r > 1.10)
        return np.maximum.reduce([np.abs(P[:, 0]) - thick, (r - out) * 2.2, (0.85 - r) * 2.2, (0.42 - a) * 2.0, (a - 2.75) * 2.0])
    put("bronze", crest, (-0.4, -3.2, -0.6), (0.4, 3.0, 3.9), 0.055, 3600, 0.4)
    band = lambda P: np.maximum(np.abs(egg(P) - 0.03) - 0.085, np.abs(P[:, 2] - 0.72 - 0.06 * P[:, 1]) - 0.17)                # noqa: E731
    ring = lambda P: np.maximum(np.abs(egg(P) - 0.03) - 0.085, np.maximum(np.abs(P[:, 0]) - 0.34, 0.72 - P[:, 2]))                      # noqa: E731
    brow = sdf.mirrored(sdf.tube([(0.0, -2.26, 0.50, 0.16), (0.72, -2.12, 0.46, 0.14), (1.40, -1.66, 0.62, 0.12), (1.92, -0.95, 1.00, 0.04)]))
    nose = sdf.tube([(0, -2.28, 0.56, 0.17), (0, -2.52, -0.10, 0.15), (0, -2.55, -0.42, 0.06)])
    trim = sdf.blend(0.04, band, ring, brow, nose)
    lip = sdf.mirrored(sdf.tube([(0.24, -2.10, -0.42, 0.075), (0.30, -2.14, -1.0, 0.075), (0.42, -2.02, -1.75, 0.075)]))
    socket = sdf.mirrored(sdf.blend(0.02, *[sdf.cone((x, 0.1, 0.92 + 0.13 * (x - 1.7)), (x + 0.10, 0.1, 0.94 + 0.13 * (x - 1.7)), r, r) for x, r in ((1.72, 0.60), (1.95, 0.55))]))
    put("bronze", sdf.blend(0.02, trim, lip, socket), (-2.9, -2.8, -2.0), (2.9, 2.5, 2.9), 0.060, 9000, 0.3)
    rivet = sc.lathe([(0.080, 0.0), (0.072, 0.045), (0.045, 0.075), (0.002, 0.085)], 7)
    for k in range(26):                                      # along the band
        a = 2 * math.pi * (k + 0.5) / 26
        n = np.array((math.sin(a), -math.cos(a), 0.12))
        n /= np.linalg.norm(n)
        q = np.array((1.90 * math.sin(a), -2.08 * math.cos(a), 0.0))
        q[2] = 0.72 + 0.06 * q[1]
        B = np.array(Vector(n).to_track_quat("Z", "Y").to_matrix())
        st.add("brass", *rivet, at=c + R @ (q + n * 0.105), rot=R @ B, spread=0, shade=False)
    for s in (-1, 1):                                        # breaths: rings of bronze with fire behind them
        for i in range(3):
            for j in range(3):
                line = np.c_[np.full(160, s * (0.72 + 0.24 * i)), np.linspace(-2.6, -1.0, 160), np.full(160, -0.62 - 0.30 * j - 0.06 * i)]
                q = line[np.argmax(skull(line) < 0)]
                B = np.array(Vector(sdf.normals(skull, q[None])[0]).to_track_quat("Z", "Y").to_matrix())
                st.add("bronze", *sc.lathe([(0.088, -0.03), (0.082, 0.020), (0.056, 0.020), (0.050, -0.01)], 10), at=c + R @ q, rot=R @ B, spread=0, shade=False)
                st.add("rune", [(0.058 * math.cos(k * math.pi / 4), 0.058 * math.sin(k * math.pi / 4), 0.014) for k in range(8)], [list(range(8))], at=c + R @ q, rot=R @ B, spread=0, shade=False)
    whole = np.array(((1.75, 0.1, 0.92, 0.50), (2.25, 0.1, 1.08, 0.45), (2.80, 0.0, 1.55, 0.37), (3.16, -0.15, 2.30, 0.28), (3.18, -0.45, 3.05, 0.18), (2.98, -0.75, 3.62, 0.05)))
    for s, last in ((1, 6), (-1, 3)):                        # horns: one whole, one snapped off
        t, m = np.linspace(0, last - 1, 11 * last), len(whole)
        Q = np.stack([np.interp(t, range(m), whole[:, k]) for k in range(4)], 1)
        for _ in range(6):
            Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
        ridge = 1 + 0.07 * np.abs(np.sin(t * 5.0)) * (t < 4)
        V, F = sc.tube(Q[:, :3] * (s, 1, 1), Q[:, 3] * ridge, 14, tip=last == 6)
        if last < 6:                                         # the break: a ragged, hollow end
            w = V[-14:] + np.array([[0.10 * math.sin(k * 2.4) * s, 0, 0.12 * math.cos(k * 1.7)] for k in range(14)])
            mid = w.mean(0)
            V = np.concatenate([V[:-14], w, mid + (w - mid) * 0.62, mid + (w - mid) * 0.45 - Q[-1, :3] * (s, 1, 1) * 0.10])
            n = len(V) - 42
            F = F + [[n + j * 14 + k, n + j * 14 + (k + 1) % 14, n + (j + 1) * 14 + (k + 1) % 14, n + (j + 1) * 14 + k] for j in range(2) for k in range(14)] + [[n + 28 + k for k in range(14)]]
        st.add("horn", V, F, at=c, rot=R, spread=0, tone=np.repeat(np.clip(1.15 - 0.10 * t, 0.5, 1.1), 14)[:len(V)] if last == 6 and len(V) == 14 * len(t) else 0.95)
    for s in (-1, 1):                                        # what looks out of it
        st.add("rune", *sc.tube([(s * 0.30, -1.86, 0.0), (s * 1.34, -1.36, 0.19)], [0.17, 0.12], 6), at=c, rot=R, spread=0, shade=False)
    st.add("rune", *sc.tube([(0, -1.90, -0.35), (0, -1.86, -1.7)], [0.14, 0.24], 6), at=c, rot=R, spread=0, shade=False)

    plate = []
    for dx, h in ((-1.05, 1.5), (-0.36, 1.95), (0.36, 1.85), (1.05, 1.35)):                    # four armoured fingers
        x, y = 17.0 + dx * 0.8, -5.4 + dx * 0.55
        g = height(x, y)
        bl.add_cyl(x, y, 0.32, g - 0.2, g + h * 0.9)
        J = np.array(((-0.02, -0.10, g - 0.35), (0.05, 0.02, g + h * 0.34), (0.10, 0.20, g + h * 0.68), (-0.10, 0.52, g + h * 0.93), (-0.46, 0.74, g + h * 0.90))) + (x - 17, y + 5.4, 0)
        for j, (r0, r1) in enumerate(((0.31, 0.24), (0.275, 0.205), (0.24, 0.165), (0.18, 0.03))):
            d = (J[j + 1] - J[j]) / np.linalg.norm(J[j + 1] - J[j])
            plate.append(sdf.cone(J[j] + d * (0.10 if j else 0), J[j + 1] - d * (0.07 if j < 3 else 0), r0, r1))
            if 0 < j < 4:                                    # a band round each joint, spiked on the back of the hand
                B = np.array(Vector(d).to_track_quat("Z", "Y").to_matrix())
                w = r0 * 0.99
                st.add("bronze", *sc.lathe([(w, -0.085), (w * 1.10, -0.075), (w * 1.13, -0.03), (w * 1.24, 0.0), (w * 1.13, 0.03), (w * 1.10, 0.075), (w, 0.085)], 16), at=J[j] + (17, -5.4, 0), rot=B, spread=0.03)
                back = np.array((0.55, -0.80, 0.25))
                back = back - d * (back @ d)
                B = np.array(Vector(back).to_track_quat("Z", "Y").to_matrix())
                st.add("bronze", *sc.lathe([(0.105, w * 0.98), (0.085, w + 0.12), (0.045, w + 0.24), (0.002, w + 0.38)], 7), at=J[j] + (17, -5.4, 0), rot=B, spread=0.03)
    lo, hi = (-1.8, -1.6, -0.5), (1.7, 1.9, 2.5)
    st.add("steel", *shape(sdf, worn(lambda P: np.min([f(P) for f in plate], axis=0), 0.6), lo, hi, 0.05, 5000), at=(17, -5.4, 0), spread=0, soil=0.35)
    rng = random.Random(15)
    for x, y, s in ((14.6, 7.4, 0.8), (22.4, -2.8, 1.0), (15.4, -10.6, 0.9)):
        z = height(x, y)
        bl.add_cyl(x, y, 0.95 * s, z - 0.4, z + 1.25 * s)
        for i, j, h in ((0, 0, 1.7), (1, 0, 1.2), (-1, 0, 0.9), (0, 1, 1.35), (-1, 1, 0.6), (0, -1, 0.75), (-1, -1, 1.15)):
            column(st, rng, x + (i + 0.5 * (j % 2)) * 0.60 * s, y + j * 0.52 * s, 0.362 * s, z - 0.4, z + h * s, joints=1, sides=6, a0=math.pi / 6, jitter=0.03)


def shape(sdf, f, lo, hi, h, tris):
    """An implicit body as V, F."""
    o = sdf.mesh("tmp", f, lo, hi, h, bpy.data.materials.get("tmp") or bpy.data.materials.new("tmp"), tris=tris, rounds=2)
    V, F = np.array([v.co for v in o.data.vertices]), [list(p.vertices) for p in o.data.polygons]
    bpy.data.objects.remove(o)
    return V, F


def south(st):
    """Charred trees, embers still in their bark, and shards of obsidian."""
    rng = random.Random(9)
    for x, y, h in TREES:
        z = height(x, y)
        bl.add_cyl(x, y, 0.33, z, z + h)
        V, F = sc.dead_tree(rng, h, (rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4)))
        st.add("wood", V, F, at=(x, y, z), tone=rng.uniform(0.85, 1.0))
        r = np.hypot(V[:, 0], V[:, 1])
        for i in rng.sample(list(np.flatnonzero((r > 0.55) & (V[:, 2] > 0.45 * h))), 9):                               # embers
            s = rng.uniform(0.018, 0.034)
            st.add("rune", *sc.lathe([(0.001, -s * 1.5), (s, 0.0), (0.001, s * 1.5)], 4), at=V[i] + (x, y, z), spread=0, shade=False)
        st.add("wood", *sc.rock(rng, (0.55, 0.55, 0.10), 2, 9, 0.2), at=(x, y, z), tone=0.7)
    for x, y, n in SHARDS:
        z = height(x, y)
        bl.add_cyl(x, y, 0.55, z - 0.2, z + 1.0)
        for k in range(n + 3):
            a, tilt = 2 * math.pi * k / (n + 3) + rng.uniform(-0.3, 0.3), rng.uniform(0.12, 0.65)
            h, r = rng.uniform(0.6, 2.1) * (1.15 - tilt * 0.6), rng.uniform(0.12, 0.25)
            m = rng.choice((4, 5, 5, 6))
            V, F = sc.lathe([(r, 0.0), (r * rng.uniform(0.9, 1.05), h * 0.30), (r * rng.uniform(0.55, 0.75), h * 0.74), (0.004, h)], m)
            V[:, :2] *= (1.0, rng.uniform(0.6, 0.9))
            V[-m:, :2] += (r * rng.uniform(-0.5, 0.5), 0)
            R = np.array(Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(tilt, 3, "Y"))
            st.add("obsidian", V, F, at=(x + 0.30 * math.cos(a), y + 0.30 * math.sin(a), z - 0.15), rot=R, tone=rng.uniform(0.8, 1.0))
        for _ in range(6):
            a, d, s = rng.uniform(0, 6.28), rng.uniform(0.6, 1.4), rng.uniform(0.04, 0.10)
            q = (x + d * math.cos(a), y + d * math.sin(a))
            st.add("obsidian", *sc.rock(rng, (s * 1.8, s, s * 0.6), 1, 6, 0.0), at=(*q, height(*q) + s * 0.2), yaw=a)


def cracks(st):
    """Glowing fissures in the ground: branching, tapering ribbons just above it (no collision)."""
    rng = random.Random(23)

    def grow(p, a, w, n):
        pts = [p]
        for _ in range(n):
            a += rng.uniform(-0.75, 0.75)
            q = pts[-1] + np.array((math.cos(a), math.sin(a))) * rng.uniform(0.28, 0.5)
            r = math.hypot(*q)
            if bank(*q) < 0.25 or not 13.2 < r < 24.8 or min(abs(q[0]), abs(q[1])) < 1.3:
                break
            if abs(q[0] - DAIS[0]) < DAIS[2] + 0.4 and abs(q[1] - DAIS[1]) < DAIS[3] + 2.6:
                break
            pts.append(q)
            if rng.random() < 0.22 and n > 4:
                grow(q, a + rng.choice((-1, 1)) * rng.uniform(0.7, 1.2), w * 0.6, n // 2)
        if len(pts) >= 4:
            streak(st, [(*q, height(*q) + 0.022) for q in pts], w, rng)
    for k in range(70):
        a, r = rng.uniform(0, 2 * math.pi), rng.choice((rng.uniform(13.4, 16), rng.uniform(16, 24), rng.uniform(16, 24)))
        p = np.array((r * math.cos(a), r * math.sin(a)))
        if bank(*p) < 0.3:
            continue
        grow(p, a + math.pi + rng.uniform(-0.8, 0.8) if r < 16 else rng.uniform(0, 6.28), rng.uniform(0.030, 0.060), rng.randint(7, 14))


# ----------------------------------------------------------------------------------------
# far away
# ----------------------------------------------------------------------------------------

FAR = [sc.rgb(c) for c in ("#1E161E", "#5A3A3C", "#7A3426", "#F0641C")]              # shade, light, haze, fire


def horizon(st):
    """Two ranges, the volcano to the north with its glowing streams, and the plume. Light and haze are in their colours."""
    shade_, lit, haze, glow = FAR
    sun = np.array((0.55, -0.42, 0.62)) / np.linalg.norm((0.55, 0.42, 0.62))
    level = sc.lin(sc.LEVELS["rock"])

    def paint(P, q, extra=0.0):
        """Colours of a grid of points (rows, columns, 3) looking at the middle of the map; q: haze per row."""
        du, dv = np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)
        N = np.cross(dv, du)
        N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
        k = np.clip(0.22 + 0.8 * np.abs(N @ sun) * (N @ sun > 0) + extra, 0, 1)[..., None]
        C = shade_ * (1 - k) + lit * k
        return C * (1 - q[:, None, None]) + haze * q[:, None, None]
    quads = lambda n, m: [[j * n + (a + 1) % n, j * n + a, (j + 1) * n + a, (j + 1) * n + (a + 1) % n] for j in range(m - 1) for a in range(n)]    # noqa: E731
    for i, (r, h, seed) in enumerate(((84, 17, 1), (112, 30, 2))):
        n, m = 260, 8
        A = np.linspace(0, 2 * np.pi, n, endpoint=False)
        e = np.c_[np.cos(A) * (3 + i), np.sin(A) * (3 + i), np.full(n, 5.0 * i)]
        ridge = 1 - np.abs(sc.fbm(e * 1.5, 5, seed * 7, 0.55)) * 2.1
        crest = h * (0.35 + 0.85 * np.clip(ridge, 0, 1)) * (0.75 + 0.5 * sc.noise3(e * 0.8, seed)) * (1 - 0.6 * np.exp(-((A - 1.5) / 0.35) ** 2) * (i == 0))
        P = []
        for j in range(m):
            t = j / (m - 1)
            gully = np.abs(sc.fbm(np.c_[e[:, :2] * 5.5, np.full(n, t * 0.6)], 3, seed + 20, 0.6))
            rr = r + 16 * t - 7.0 * (1 - t ** 2) * (1 - 2.4 * gully)
            P.append(np.c_[rr * np.cos(A), rr * np.sin(A), -10 + (crest + 10) * t ** 1.1])
        P = np.array(P)
        C = paint(P, 0.10 + 0.20 * i + 0.26 * (1 - np.linspace(0, 1, m)) ** 1.5)
        st.add("far", P.reshape(-1, 3), quads(n, m), tone=C.reshape(-1, 3) / level, spread=0)

    A, radii = np.linspace(0, 2 * np.pi, 120, endpoint=False), np.array((34.0, 42, 52, 64, 78, 92))      # the plain before them
    P = np.array([np.c_[r * np.cos(A), r * np.sin(A), -1.5 - 0.07 * (r - 34) + 2.2 * sc.fbm(np.c_[r * np.cos(A) * 0.07, r * np.sin(A) * 0.07, 0 * A], 3, 51)] for r in radii])
    st.add("far", P.reshape(-1, 3), quads(120, 6), tone=paint(P, np.linspace(0.05, 0.5, 6)).reshape(-1, 3) / level, spread=0)

    c, n, m = np.array((7.0, 90.0)), 200, 26                  # the cone, furrowed all the way down
    A = np.linspace(0, 2 * np.pi, n, endpoint=False)
    e = np.c_[np.cos(A), np.sin(A), 0 * A]
    prof_r, prof_z = [52, 36, 25, 16.5, 10.4, 7.6, 6.4, 5.0], [-6, 8, 19, 31, 41, 46.5, 46.0, 42.0]
    T_ = np.concatenate([np.linspace(0, 5, m - 3), [5.5, 6, 7]])
    streams = ((-1.72, 5.0, 1.15), (-1.28, 13, 0.85), (-2.15, 16, 0.7), (-0.92, 21, 0.6), (-1.50, 25, 0.5), (-1.95, 30, 0.45), (-2.5, 27, 0.5), (-1.08, 33, 0.4))
    wander = lambda az0, z: az0 + 0.10 * math.sin(z * 0.21 + az0 * 9) + 0.04 * math.sin(z * 0.6 + az0 * 5)              # noqa: E731

    def cone(t, a, e_):
        r, z = np.interp(t, range(8), prof_r), np.interp(t, range(8), prof_z)
        g = np.abs(sc.fbm(np.c_[e_[:, :2] * 7.0, np.full(len(e_), t * 0.35)], 3, 31, 0.6)) * 2.0
        k = min(1.0, t / 1.2) * (1 - 0.55 * smooth(4.0, 5.5, t))
        rr = r * (1 + 0.13 * k * (g - 0.45))
        lip = 1.5 * sc.fbm(e_ * 2.2, 2, 33) * smooth(3.8, 5.0, t)
        return np.c_[c[0] + rr * np.cos(a), c[1] + rr * np.sin(a), z + lip + 0 * a]
    P = np.array([cone(t, A, e) for t in T_])
    z = P[..., 2]
    hot = sc.step(z, 33, 47) * 0.75                          # the crater lights its own lip
    for az0, z1, w0 in streams:                              # and the streams the furrows they run in
        off = np.array([[abs(math.remainder(a - wander(az0, zz), 2 * math.pi)) for a, zz in zip(A, row)] for row in z])
        rr = np.interp(z, prof_z[:6], prof_r[:6])
        hot = np.maximum(hot, 0.55 * np.exp(-(off * rr / (2.2 * w0 + 0.5)) ** 2) * sc.step(z, z1 - 4, z1 + 3))
    C = paint(P, 0.08 + 0.55 * (1 - np.clip(T_ / 5, 0, 1)) ** 1.6, 0.06) * (0.92 + 0.2 * sc.noise3(P.reshape(-1, 3) * 0.3, 3).reshape(m, n))[..., None]
    C = C * (1 - hot[..., None]) + glow * hot[..., None] * 0.75
    st.add("far", P.reshape(-1, 3), quads(n, m), tone=C.reshape(-1, 3) / level, spread=0)
    for az0, z1, w0 in streams:
        Z = np.arange(46.0, z1, -0.8)
        rows, heat = [], []
        for zz in Z:
            a = np.array([wander(az0, zz)])
            t = float(np.interp(-zz, [-46.5, -41, -31, -19, -8, 6], [5, 4, 3, 2, 1, 0]))
            u = (46 - zz) / (46 - z1)
            j, i, fj, fi = *(int(v) for v in (t / 5 * (m - 4), (a[0] % (2 * np.pi)) / (2 * np.pi) * n)), t / 5 * (m - 4) % 1, (a[0] % (2 * np.pi)) / (2 * np.pi) * n % 1
            q = sum(P[j + dj, (i + di) % n] * (fj if dj else 1 - fj) * (fi if di else 1 - fi) for dj in (0, 1) for di in (0, 1))
            side = np.array((-math.sin(a[0]), math.cos(a[0]), 0.0))
            w = w0 * (0.45 + 0.8 * u) * (1 - u ** 5) * (0.8 + 0.5 * float(sc.noise3(np.array([[zz * 0.4, az0 * 7, 0.0]]), 9)[0])) + 0.04
            out = np.array((math.cos(a[0]), math.sin(a[0]), 0.0)) * 0.9 + UP * 0.5
            rows += [q + out * (1.25 - 0.25 * abs(o)) + side * w * o * (1.7 if abs(o) > 0.9 else 1) for o in (-1, -0.42, 0, 0.42, 1)]
            heat += [np.array(h) * (1 - 0.55 * u) for h in ((0.10, 0.02, 0.0), (0.8, 0.42, 0.2), (1.0, 1.0, 1.0), (0.8, 0.42, 0.2), (0.10, 0.02, 0.0))]
        st.add("far_fire", rows, [[5 * j + i, 5 * j + i + 5, 5 * j + i + 6, 5 * j + i + 1] for j in range(len(Z) - 1) for i in range(4)], tone=np.array(heat), spread=0, shade=False)
    disc = [(c[0] + 5.6 * math.cos(a), c[1] + 5.6 * math.sin(a), 44.4) for a in np.linspace(0, 2 * np.pi, 20, endpoint=False)]
    st.add("far_fire", disc, [list(range(20))], spread=0)
    plume(st, c)


def plume(st, c):
    """Smoke boiling out of the crater and drifting east, lit from below."""
    import sdf
    rng = random.Random(21)
    balls = []
    for k in range(34):
        u = k / 33
        p = (c[0] + 34 * u ** 1.6 + rng.uniform(-2.5, 2.5) * (1 + 2.2 * u), c[1] - 4 * u + rng.uniform(-2, 2), 47 + 34 * u ** 0.75 + rng.uniform(-2.0, 2.0) * (1 + u))
        balls.append(sdf.ball(p, 3.4 + 8.0 * u ** 0.8 + rng.uniform(-0.8, 0.8)))
    f = sdf.blend(1.2, *balls)
    boil = lambda P: f(P) - 5.5 * np.abs(sc.noise3(P * 0.105, 41) - 0.5) - 3.2 * np.abs(sc.noise3(P * 0.24, 42) - 0.5) + 0.6                                      # noqa: E731
    V, F = shape(sdf, boil, (-14, 58, 36), (72, 114, 108), 1.35, 13000)
    N = np.zeros_like(V)
    for q in F:
        w = np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]])
        N[q] += w
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    shade_, lit = sc.rgb("#1C151C"), sc.rgb("#5B474C")
    sun = np.array((0.55, -0.42, 0.62)) / np.linalg.norm((0.55, 0.42, 0.62))
    k = np.clip(0.35 + 0.65 * (N @ sun), 0, 1)[:, None]
    away = np.linalg.norm(V - (c[0], c[1], 46), axis=1)
    fire_ = (np.clip(0.30 - 0.85 * N[:, 2] - 0.3 * N[:, 1], 0, 1) * np.exp(-(away / 21) ** 2))[:, None]
    C = (shade_ * (1 - k) + lit * k) * (1 - fire_) + FAR[3] * fire_
    st.add("far_smoke", V, F, tone=C, spread=0)


# ----------------------------------------------------------------------------------------

GAME = {
    "name": "熔淵祭壇",
    "sky": {"zenith": "#160f1f", "horizon": "#9c3d24", "ground": "#35140f", "sun": "#ffb27a", "ash": 0.85, "glow": "#ff6a2a"},
    "sunDir": [0.55, 0.62, 0.42], "sun": {"color": "#ffd2b0", "intensity": 2.6},
    "hemi": {"sky": "#8a86b8", "ground": "#b2451c", "intensity": 0.85}, "ambient": {"color": "#d8b4b0", "intensity": 0.35},
    "fog": {"color": "#6e2c22", "near": 24, "far": 150}, "env": 0.3, "exposure": 1.0, "air": "embers", "fire": {"spill": 0.55},
}


def materials():
    return dict(
        stone=dict(tex="stone", color=PAINT["stone"], tile=1.7, bump=0.9, cull=True), stone_dark=dict(tex="stone", color=PAINT["stone_dark"], tile=1.4, bump=0.8),
        basalt=dict(tex="rock", color=PAINT["basalt"], tile=1.3, bump=0.9, angle=35), rim=dict(tex="rock", color=PAINT["basalt"], tile=2.0, bump=0.9, angle=35),
        steel=dict(tex="stone", color="#625F6C", tile=3.0, bump=0.16, rough=0.46, metal=0.5, angle=40), bronze=dict(tex="stone", color="#A06C36", tile=2.0, bump=0.16, rough=0.42, metal=0.65, angle=40), horn=dict(tex="bark", color="#5A4C4C", tile=1.6, bump=0.6, rough=0.6, angle=70), obsidian=dict(color=PAINT["obsidian"], rough=0.16, metal=0.1, angle=22),
        ground=dict(tex="cinder", color="#FFFFFF", tile=2.6, rough=0.96, bump=0.9, angle=180), wood=dict(tex="bark", color="#3A3032", tile=0.8, rough=0.95, angle=70),
        brass=dict(color="#C98F3A", rough=0.42, metal=0.85), iron=dict(color="#4A4446", rough=0.5, metal=0.5, angle=50), blade=dict(color="#A09AA6", rough=0.32, metal=0.75, angle=30),
        rune=dict(color="#FF4E0C", rough=0.6, emit=1.5), crack_fire=dict(color="#FF5A0E", rough=0.6, emit=1.1), coals=dict(color="#FF7A2A", rough=0.9, emit=1.6),
        far=dict(tex="rock", color="#FFFFFF", tile=30.0, rough=1.0, bump=1.0, angle=180), far_smoke=dict(color="#FFFFFF", rough=1.0, angle=180), far_fire=dict(color="#FF7418", rough=0.8, emit=1.25),
    )


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/magma.glb")
    reset_scene()
    bl.ground_z = bl.height = height                         # (its pieces stand on this ground)
    st = sc.Stage(materials(), height, PAINT["ground"][0])
    for k in range(4):                                       # the braziers, which the game builds itself
        a = 2 * math.pi * k / 4 + math.pi / 4
        bl.add_cyl(6.2 * math.cos(a), 6.2 * math.sin(a), 0.42, 0, 1.8)
    for part in (terrain, island, bridges, paths, dais, west, east, south, banks, rim, boulders, cracks, horizon):
        part(st)
    objs = st.build(ao=2.2 if "--fast" not in argv else 0, dark=0.32, skip=("far", "far_smoke", "far_fire")) + lava()
    tris = {o.name.replace("level_", ""): sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs}
    for o in objs:
        ca = o.data.color_attributes                         # the exporter takes the render colour (bmesh layers do not set it)
        ca.active_color_index = ca.render_color_index = ca.find("Col")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO")
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm_three = np.array([[height(x, -z) for x in xs] for z in xs])           # rows run along three.js z
    falls = []
    for a in RIVERS:
        off = 0.55 * math.sin(FALL_R * 0.55 + a * 3)
        x, y = 25.2 * math.cos(a) - off * math.sin(a), 25.2 * math.sin(a) + off * math.cos(a)
        falls.append([round(x, 2), round(-y, 2)])
    data = {"size": SIZE, "res": RES, "heightmap": [round(float(v), 2) for v in hm_three.ravel()],
            "colliders": bl.COLLIDERS, "platforms": bl.PLATFORMS, "bounds_r": 25.0,
            # (the game lands a wave at 0.72 x these: on the terraces just past the bridges)
            "spawns": {"player": [0.0, 0.07, 3.0], "enemies": [[0.0, 0.0, -20.6], [21.5, 0.0, -1.5], [-21.5, 0.0, 1.5], [0.0, 0.0, 21.5]]},
            "flames": bl.FLAMES, "theme": {**GAME, "lava": {"y": LAVA, "falls": falls}}}
    with open(out.replace(".glb", ".json"), "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print(f"LEVEL {len(objs)} draw calls, {sum(tris.values())} tris {tris}, {len(bl.COLLIDERS)} colliders, {len(bl.PLATFORMS)} platforms -> {out}")


if __name__ == "__main__":
    main()
