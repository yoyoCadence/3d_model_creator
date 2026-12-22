"""The third playable level: 「熔淵祭壇」 Molten Altar - an island of basalt in a ring of lava, inside a volcano.

Unlike the frost theme (build_level.py --theme frost: the ruins in other colours) this one has its own ground.
Layout (Blender XY, metres, north = +y; three.js: x = x, y = z, z = -y):
  * island      r < 9.5: the tile floor and the four braziers of build_arena.py (the game rebuilds those), a ring
                of worn slabs, eight obsidian pylons with glowing runes, chains out over the lava
  * moat        lava ring r 9.6 .. 12.6 with four bridges; the western one has lost most of its middle (jump, or mind
                your step along the side that still holds)
  * rivers      two lava rivers from falls in the northern rim down to the moat; they cut off the north terrace
                (its bridge is the way in; a stepping stone in each river is the short cut)
  * north       stairs to a dais with a colossal greatsword, chained down
  * west        a broken colonnade and a standing arch;  south  charred trees and obsidian shards
  * east        the helmet of a fallen colossus, half sunk
  * rim         basalt columns; beyond them mountain silhouettes and the volcano, erupting
Everything solid is vertex-coloured on a few white materials (one draw call each). `lava` / `lava_fall` carry
flow data for the game's shader (site/js/game/lava.js): UV0 = metres on the surface, UV1 = flow in m/s,
colour red = depth near the bank.

magma.json has the same fields as level.json, plus theme.lava = {"y": surface height, "falls": [[x, z], ...]}: the
heightmap goes below that height wherever there is lava, which is all the game needs to know where it is.

Usage: blender -b --factory-startup -P blender/build_magma.py -- --out assets/level/magma.glb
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
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(__file__))
import build_arena as ba  # noqa: E402
import build_level as bl  # noqa: E402
from build_character import cyl_between, ellipsoid, hex_rgb, mesh_from_bmesh, reset_scene, rounded_box, set_mat, shade  # noqa: E402

SIZE, RES = 64.0, 129          # 0.5 m samples: the banks of the lava are steep
LAVA = -0.55                   # surface height
R_IN, R_OUT = 9.55, 12.65      # the moat
RIVERS = (math.radians(60), math.radians(120))
RIVER_W = 1.75                 # half width
FALL_R = 25.6                  # where the falls come down
DAIS = (0.0, 19.4, 3.6, 2.7)   # centre, half extents
BRIDGE = 1.55                  # half width

C = {k: Vector(hex_rgb(v)) for k, v in dict(
    ash="#48414A", path="#6B5F63", scoria="#62362E", rock="#3A343E", glow="#F0641C", hot="#FFB347",
    stone="#83777C", stone_dark="#554C54", column="#443D49", column_top="#655C68", char="#2B2528", obsidian="#2A2333").items()}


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


def enc(c):
    """Linear -> stored: bmesh colour layers keep sRGB bytes (the mesh attribute API converts by itself)."""
    return tuple(12.92 * v if v <= 0.0031308 else 1.055 * min(1.0, v) ** (1 / 2.4) - 0.055 for v in c)


def layer(me):
    return me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")


def terrain(M):
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm = np.array([[height(x, y) for x in xs] for y in xs])
    bm = bmesh.new()
    verts = [[bm.verts.new((x, y, hm[j, i])) for i, x in enumerate(xs)] for j, y in enumerate(xs)]
    for j in range(RES - 1):
        for i in range(RES - 1):
            if math.hypot(xs[i], xs[j]) < 6.2 or math.hypot(xs[i], xs[j]) > 33:   # under the tile floor / behind the rim
                continue
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    obj = mesh_from_bmesh("terrain", bm)
    set_mat(obj, M["ground"])
    shade(obj, True, 180)
    rng = random.Random(4)
    cols = []
    for v in obj.data.vertices:                              # per vertex, not per corner: keeps the mesh welded (small)
        x, y, z = v.co
        r, b = math.hypot(x, y), bank(x, y)
        n = 0.5 + 0.5 * noise.noise(Vector((x * 0.16, y * 0.16, 3.1)))
        c = C["ash"].lerp(C["scoria"], smooth(0.5, 0.8, n))
        c = c.lerp(C["path"], max(0.0, 1.0 - min(abs(x), abs(y)) / 2.0) * (1.0 if R_OUT < r < 23 else 0.0))
        c = c.lerp(C["rock"], smooth(23.5, 26, r))
        c = c * (0.92 + 0.13 * rng.random())
        c = c.lerp(C["glow"], 0.55 * smooth(1.5, 0.0, b)) if b > 0 else c.lerp(C["glow"], 0.8)
        cols.append((*c, 1))
    col = layer(obj.data)
    for li, loop in enumerate(obj.data.loops):
        col.data[li].color = cols[loop.vertex_index]
    dec = obj.modifiers.new("dec", "DECIMATE")               # flat ground needs few triangles; the banks keep theirs
    dec.ratio = 0.5
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="dec")
    return [obj], hm


def lava(M):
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
    set_mat(pool, M["lava"])
    col = layer(pool.data)
    for li, loop in enumerate(pool.data.loops):
        x, y, _ = pool.data.vertices[loop.vertex_index].co
        d = min(1.0, max(0.0, -bank(x, y) / 1.4))
        col.data[li].color = (d, d, d, 1)

    falls = []
    for a in RIVERS:
        d, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        off = 0.55 * math.sin(FALL_R * 0.55 + a * 3)
        prof = [(33.0, 8.6), (30.0, 8.1), (28.0, 7.8), (27.2, 7.3), (26.6, 6.2), (26.2, 4.4), (25.95, 2.2), (25.8, 0.4), (25.6, LAVA - 0.1)]
        bm = bmesh.new()
        uv0, uv1 = bm.loops.layers.uv.new("UVMap"), bm.loops.layers.uv.new("Flow")
        rows, s, prev = [], 0.0, None
        for r, z in prof:
            if prev:
                s += math.hypot(r - prev[0], z - prev[1])
            prev = (r, z)
            w = 1.25 + 0.45 * smooth(6, 0, z)
            row = []
            for k in range(7):
                u = -1 + 2 * k / 6
                p = d * (r - 0.35 * (1 - u * u)) + side * (off + w * u) + Vector((0, 0, z))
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
        set_mat(obj, M["lava_fall"])
        shade(obj, True, 180)
        col = layer(obj.data)
        for li, loop in enumerate(obj.data.loops):
            e = edge[obj.data.vertices[loop.vertex_index].co.copy().freeze()]
            col.data[li].color = (e, e, e, 1)
        falls.append(obj)
    return [pool] + falls


# ----------------------------------------------------------------------------------------
# basalt columns: many hexagonal prisms in one mesh, coloured per vertex (glowing feet where they stand in lava)
# ----------------------------------------------------------------------------------------

def columns(name, items, M, seed=1):
    """items: (x, y, radius, z0, z1, glow 0..1, tilt)"""
    rng = random.Random(seed)
    bm = bmesh.new()
    lay = bm.loops.layers.color.new("Col")
    for x, y, r, z0, z1, glow, tilt in items:
        a0, shade_ = rng.uniform(0, 1.0), rng.uniform(0.78, 1.12)
        lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * tilt
        sides = rng.choice((5, 6, 6, 7))
        ring = [(math.cos(a0 + 2 * math.pi * k / sides) * r * rng.uniform(0.9, 1.08), math.sin(a0 + 2 * math.pi * k / sides) * r * rng.uniform(0.9, 1.08))
                for k in range(sides)]
        slope = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.16
        zm = min(z1 - 0.05, max(z0 + 0.05, z0 + 0.9 + rng.uniform(0, 0.5)))    # where the glow has faded
        lo = [bm.verts.new((x + px, y + py, z0)) for px, py in ring]
        mi = [bm.verts.new((x + px, y + py, zm)) for px, py in ring] if glow > 0.03 else None
        hi = [bm.verts.new((x + px * 0.97 + lean.x, y + py * 0.97 + lean.y, z1 + px * slope.x + py * slope.y)) for px, py in ring]
        base, top = C["column"] * shade_, C["column_top"] * shade_
        foot = base.lerp(C["glow"], 0.85 * glow)
        edge = base.lerp(top, 0.5)
        for k in range(sides):
            q = (k + 1) % sides
            for quad, cols in ((((lo[k], lo[q], mi[q], mi[k]), (foot, foot, base, base)), ((mi[k], mi[q], hi[q], hi[k]), (base, base, edge, edge)))
                               if mi else (((lo[k], lo[q], hi[q], hi[k]), (base, base, edge, edge)),)):
                f = bm.faces.new(quad)
                for lp, c in zip(f.loops, cols):
                    lp[lay] = (*enc(c), 1)
        f = bm.faces.new(hi)
        for lp in f.loops:
            lp[lay] = (*enc(top), 1)
    obj = mesh_from_bmesh(name, bm)
    set_mat(obj, M["rock"])
    shade(obj, False)
    return obj


def banks(M):
    """Columns standing along the island's edge, the outer bank and the rivers."""
    rng = random.Random(12)
    items = []

    def bridge(x, y):
        return min(abs(x), abs(y)) < BRIDGE + 0.3
    for k in range(130):                                    # the island: an even kerb, tops a hand above the slabs
        a = 2 * math.pi * k / 130
        r = R_IN + 0.12 * math.sin(7 * a + 0.8) + 0.08 * math.sin(13 * a) - 0.12 + rng.uniform(-0.08, 0.08)
        x, y = r * math.cos(a), r * math.sin(a)
        if bridge(x, y):
            continue
        items.append((x, y, rng.uniform(0.25, 0.31), LAVA - 0.3, rng.uniform(-0.05, 0.16), 1.0, 0.0))
        if rng.random() < 0.55:                             # a lower one in front, half drowned
            q = r + rng.uniform(0.4, 0.62)
            items.append((q * math.cos(a), q * math.sin(a), rng.uniform(0.2, 0.3), LAVA - 0.3, rng.uniform(-0.48, -0.2), 1.0, 0.0))
    for k in range(190):                                    # the outer bank: rougher
        a = 2 * math.pi * k / 190
        for r in np.arange(R_OUT - 1.0, R_OUT + 1.2, 0.1):
            if bank(r * math.cos(a), r * math.sin(a)) > 0:
                break
        x, y = (r - 0.02) * math.cos(a), (r - 0.02) * math.sin(a)
        if bridge(x, y) or river(x, y)[0] < RIVER_W + 0.6:
            continue
        items.append((x, y, rng.uniform(0.26, 0.38), LAVA - 0.3, height(x * 1.03, y * 1.03) + rng.uniform(-0.05, 0.22), 1.0, 0.02))
        if rng.random() < 0.6:
            q = r - rng.uniform(0.22, 0.5)
            items.append((q * math.cos(a), q * math.sin(a), rng.uniform(0.2, 0.32), LAVA - 0.3, rng.uniform(-0.48, -0.15), 1.0, 0.0))
    for a in RIVERS:                                        # both sides of each river
        d, side = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
        for s in (-1, 1):
            t = R_OUT + 0.9
            while t < 25.2:
                mid = 0.55 * math.sin(t * 0.55 + a * 3) * smooth(12, 15, t)
                w = RIVER_W + 0.2 * math.sin(t * 1.3) + 0.0
                p = d * t + side * (mid + s * w)
                z = height(p.x + side.x * s * 0.5, p.y + side.y * s * 0.5)
                items.append((p.x, p.y, rng.uniform(0.24, 0.38), LAVA - 0.3, z + rng.uniform(-0.05, 0.25), 1.0, 0.02))
                t += rng.uniform(0.42, 0.56)
    return [columns("banks", items, M, 2)]


def rim(M):
    """The crater wall: clusters of tall columns, open where the falls pour through."""
    rng = random.Random(8)
    items = []
    for ring, (r0, h0, h1, step) in enumerate(((25.9, 1.0, 3.4, 1.15), (27.5, 2.4, 5.6, 1.45), (29.6, 4.0, 8.2, 1.8), (32.2, 5.0, 9.6, 2.3))):
        n = int(2 * math.pi * r0 / step)
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * (ring % 2)) / n + rng.uniform(-0.015, 0.015)
            r = r0 + rng.uniform(-0.45, 0.45)
            x, y = r * math.cos(a), r * math.sin(a)
            lump = 0.5 + 0.5 * noise.noise(Vector((math.cos(a) * 3.1, math.sin(a) * 3.1, 7.7)))   # clusters rise and fall together
            h = h0 + (h1 - h0) * min(1, max(0, lump * 1.25 - 0.1)) + rng.uniform(-0.6, 0.6)
            h *= 1 - 0.52 * smooth(0.72, 0.97, math.sin(a))  # lower to the north: the volcano stands over it
            d, _ = river(x, y)
            if d < 2.0 and ring < 2:
                continue
            if d < 2.4:
                h = min(h, 6.3)                              # the bed the lava runs over
            near = smooth(4.5, 1.6, d) * (1.0 if ring < 3 else 0.6)
            items.append((x, y, step * rng.uniform(0.52, 0.66), -0.8, 0.4 + h, near, 0.05 + 0.03 * h * rng.random()))
    for a in RIVERS:                                        # the rock right behind each fall
        d, side = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
        for s in (-1.5, -0.5, 0.5, 1.5):
            for r0, h in ((27.1, 5.6), (28.3, 6.9)):
                p = d * (r0 + rng.uniform(-0.1, 0.1)) + side * (s * 1.05 + 0.55 * math.sin(FALL_R * 0.55 + a * 3))
                items.append((p.x, p.y, 0.72, -0.8, h + rng.uniform(-0.2, 0.2), 1.0, 0.0))
    wall = columns("rim", items, M, 3)
    set_mat(wall, M["rim"])
    return [wall]


# ----------------------------------------------------------------------------------------
# set pieces
# ----------------------------------------------------------------------------------------

def paint(objs, c=None, lo=0.86, hi=1.06):
    """Give plain meshes a full vertex colour (they share the white `ground` material): c x random tint per island."""
    for o in objs:
        ba.tint(o, lo, hi)
        if c is not None:
            for d in o.data.color_attributes["Col"].data:
                d.color = (*(min(1.0, d.color[i] * c[i]) for i in range(3)), 1)
    return objs


def box(name, center, size, c, M, bevel=0.04, rot=(0, 0, 0), taper=1.0, segs=1):
    o = rounded_box(name, center, size, M["rock"], bevel, segs, rot=rot, taper_bottom=taper)
    return paint([o], C[c] if isinstance(c, str) else c)[0]


def frustum(name, base, half0, half1, h, c, M, yaw, bevel=0.05):
    """A square pillar narrowing evenly from half0 to half1."""
    bm = bmesh.new()
    lo, hi = ([bm.verts.new((sx * w, sy * w, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for w, z in ((half0, 0), (half1, h)))
    bm.faces.new(hi)
    for k in range(4):
        bm.faces.new((lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]))
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=bevel, segments=1, affect="EDGES")
    bm.transform(Matrix.Translation(base) @ Matrix.Rotation(yaw, 4, "Z"))
    o = mesh_from_bmesh(name, bm)
    set_mat(o, M["rock"])
    shade(o, False)
    return paint([o], C[c])[0]


def island(M):
    """The slabs round the tile floor, and the pylons with their runes and chains."""
    objs = []
    rng = random.Random(31)
    bm = bmesh.new()
    lay = bm.loops.layers.color.new("Col")
    for r0, r1, n in ((6.8, 8.05, 34), (8.05, 9.3, 40)):
        for k in range(n):
            if rng.random() < 0.05:
                continue                                    # a missing slab: bare rock
            a0, a1 = 2 * math.pi * k / n + 0.006, 2 * math.pi * (k + 1) / n - 0.006
            z = 0.03 + rng.uniform(-0.012, 0.015)
            tilt = rng.uniform(-0.02, 0.02)
            pts = [(r0 + 0.03, a0), (r1 - 0.03, a0), (r1 - 0.03, (a0 + a1) / 2), (r1 - 0.03, a1), (r0 + 0.03, a1), (r0 + 0.03, (a0 + a1) / 2)]
            top = [bm.verts.new((r * math.cos(a), r * math.sin(a), z + tilt * (i in (1, 2)))) for i, (r, a) in enumerate(pts)]
            bot = [bm.verts.new((r * math.cos(a), r * math.sin(a), -0.1)) for r, a in pts]
            c = C["stone"] * rng.uniform(0.74, 1.0)
            faces = [bm.faces.new(top)] + [bm.faces.new((bot[i], bot[(i + 1) % 6], top[(i + 1) % 6], top[i])) for i in range(6)]
            for f in faces:
                for lp in f.loops:
                    lp[lay] = (*enc(c), 1)
    slabs = mesh_from_bmesh("slabs", bm)
    set_mat(slabs, M["rock"])
    shade(slabs, False)
    objs.append(slabs)

    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        p = Vector((8.35 * math.cos(a), 8.35 * math.sin(a), 0))
        broken = k in (2, 7)
        h = (1.7, 3.4)[not broken] + rng.uniform(-0.2, 0.2)
        rot = (0, 0, a)
        objs.append(box("pylon_foot", p + Vector((0, 0, 0.18)), (0.62, 0.62, 0.2), "stone_dark", M, 0.05, rot, segs=2))
        objs.append(frustum("pylon", p + Vector((0, 0, 0.36)), 0.49, 0.36, h, "obsidian", M, a))
        bl.add_cyl(p.x, p.y, 0.56, 0, h + 0.4)
        inn = Vector((-math.cos(a), -math.sin(a), 0))
        for i, face in enumerate((inn, -inn, inn.cross(Vector((0, 0, 1))), -inn.cross(Vector((0, 0, 1))))):          # an inscription on all four faces
            t = Vector((-face.y, face.x, 0))
            at = lambda x, z, d, f=face, t=t: p + f * (0.49 - 0.13 * (z - 0.36) / h + d) + t * x + Vector((0, 0, z))        # noqa: E731
            n = 2 if broken else 4
            top = 0.52 + n * 0.62
            for j in range(n):
                objs.append(glyph(GLYPHS[(k * 3 + i * 5 + j * 2) % len(GLYPHS)], lambda x, z, d, at=at, j=j: at(x * 0.40, 0.84 + j * 0.62 + z * 0.44, d), M))
            objs.append(glyph([[(-0.215, 0.56), (-0.215, top)], [(0.215, 0.56), (0.215, top)], [(-0.215, 0.56), (0.0, 0.50), (0.215, 0.56)]] + ([] if broken else [[(-0.215, top), (0.0, top + 0.07), (0.215, top)]]), at, M, width=0.016))
        if not broken:                                       # a gilded cap with a coal glowing on it
            objs.append(paint([rounded_box("pylon_cap", p + Vector((0, 0, h + 0.42)), (0.44, 0.44, 0.07), M["brass"], 0.02, 2, rot=rot)], None, 1, 1)[0])
            if k % 2 == 0:
                q = Vector((14.4 * math.cos(a), 14.4 * math.sin(a), 0))
                if river(q.x, q.y)[0] > RIVER_W + 0.9:
                    z = height(q.x, q.y)
                    objs.append(box("anchor", (q.x, q.y, z + 0.4), (0.3, 0.3, 0.5), "stone_dark", M, 0.05, rot, taper=1.3))
                    bl.add_cyl(q.x, q.y, 0.36, z - 0.2, z + 0.9)
                    objs += chain(p + Vector((0, 0, h + 0.3)) - inn * 0.4, q + Vector((0, 0, z + 0.8)), 0.9, M)
    return objs


def chain(a, b, sag, M, size=0.17):
    """Interlocking links from a to b on a sagging curve, one mesh."""
    a, b = Vector(a), Vector(b)
    length = (b - a).length * 1.06
    n = max(4, int(length / (size * 1.42)))
    pts = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
    bm = bmesh.new()
    S, T = 8, 3
    for i in range(n):
        c, d = (pts[i] + pts[i + 1]) / 2, (pts[i + 1] - pts[i]).normalized()
        up = Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0))
        s = d.cross(up).normalized()
        u = s.cross(d)
        if i % 2:
            s, u = u, s
        ring = []
        for k in range(S):
            t = 2 * math.pi * k / S
            rad = d * math.cos(t) * size + s * math.sin(t) * size * 0.62
            out = (d * math.cos(t) * 0.62 + s * math.sin(t)).normalized()
            ring.append([bm.verts.new(c + rad + (out * math.cos(q) + u * math.sin(q)) * size * 0.2) for q in (2 * math.pi * m / T for m in range(T))])
        for k in range(S):
            for m in range(T):
                bm.faces.new((ring[k][m], ring[(k + 1) % S][m], ring[(k + 1) % S][(m + 1) % T], ring[k][(m + 1) % T]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_from_bmesh("chain", bm)
    set_mat(o, M["iron"])
    shade(o, True, 50)
    ba.tint(o, 0.85, 1.1)
    return [o]


def plate(center, half, M, rot):
    """A glowing bar."""
    o = rounded_box("rune", center, half, M["rune"], 0, 1, rot=rot)
    for mod in list(o.modifiers):
        o.modifiers.remove(mod)
    ba.tint(o, 0.06, 0.06)
    return o


def _arc(cx, cz, rx, rz, a0, a1, n=8):
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + rz * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


# the script of the altar: strokes in a box of -0.5 .. 0.5 each way (a stroke of one point is a dot)
GLYPHS = [
    [[(0.0, -0.5), (0.0, 0.5)], [(0.0, 0.20), (0.16, 0.30), (0.34, 0.50)], [(0.0, -0.10), (-0.16, 0.0), (-0.34, 0.20)], [(0.22, -0.28)]],                      # a branch in flower
    [_arc(0, 0.02, 0.40, 0.42, -240, 60, 12), [(0.0, 0.02)], [(-0.20, -0.5), (0.20, -0.5)]],                                                                   # a sun over the ground
    [[(-0.36, 0.42), (0.0, 0.06), (0.36, 0.42)], [(-0.36, 0.08), (0.0, -0.28), (0.36, 0.08)], [(0.0, 0.40)], [(0.0, -0.50)]],                                    # wings
    [[(0.0, 0.52), (0.20, 0.16), (0.30, -0.14), (0.16, -0.42), (-0.14, -0.44), (-0.32, -0.20), (-0.22, 0.10), (-0.04, 0.22)], [(0.0, -0.20), (0.02, 0.0)]],      # a flame
    [_arc(0, -0.16, 0.42, 0.52, 25, 155, 8), _arc(0, 0.16, 0.42, 0.52, -155, -25, 8), [(0.0, 0.0)], [(0.0, 0.40), (0.0, 0.54)], [(0.0, -0.40), (0.0, -0.54)]],    # an eye
    [[(0.24, 0.50), (-0.06, 0.40), (-0.22, 0.20), (0.0, 0.0), (0.22, -0.20), (0.06, -0.40), (-0.24, -0.50)], [(0.24, 0.12)], [(-0.24, -0.12)]],                   # a snake between two stones
    [[(-0.38, -0.46), (0.0, 0.46), (0.38, -0.46)], [(-0.12, -0.46), (0.0, -0.14), (0.12, -0.46)], [(-0.36, 0.36), (-0.24, 0.22)], [(0.36, 0.36), (0.24, 0.22)]],     # the mountain
    [_arc(-0.10, 0.0, 0.34, 0.46, 70, 290, 10), [(0.02, 0.50), (0.02, -0.50)], [(0.02, 0.10), (0.36, 0.24)], [(0.02, -0.14), (0.36, -0.14)]],                       # a drawn bow
]


def glyph(strokes, at, M, width=0.045):
    """A glowing sign cut of tapering strokes; at(x, z, d) -> the place on the stone, d out from it."""
    bm = bmesh.new()

    def slab(ring):                                          # an outline (x, z), raised a little off the stone
        up, low = [bm.verts.new(at(x, z, 0.014)) for x, z in ring], [bm.verts.new(at(x, z, -0.004)) for x, z in ring]
        return up, low
    a, b, c = at(0, 0, 0), at(1, 0, 0), at(0, 1, 0)
    sx, sz = (b - a).length, (c - a).length                  # the box's sides in metres
    for P in strokes:
        if len(P) == 1:                                      # a dot: a small lozenge
            (x, z), w = P[0], 0.95 * width
            up, low = slab([(x + w / sx, z), (x, z + w / sz), (x - w / sx, z), (x, z - w / sz)])
            bm.faces.new(up)
            for i in range(4):
                bm.faces.new((up[i], low[i], low[(i + 1) % 4], up[(i + 1) % 4]))
            continue
        Q = [Vector((x * sx, z * sz)) for x, z in P]
        rows, long = [], sum((q - p).length for p, q in zip(Q, Q[1:]))
        run = 0.0
        for i, q in enumerate(Q):
            run += (q - Q[i - 1]).length if i else 0.0
            d = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized()
            w = 0.5 * width * (0.45 + 0.75 * math.sin(math.pi * min(0.92, max(0.10, run / long))) ** 0.7)          # thin where the chisel came in and went out
            n = Vector((-d.y, d.x)) * w
            rows.append([((q + n).x / sx, (q + n).y / sz), ((q - n).x / sx, (q - n).y / sz)])
        L, R = [r[0] for r in rows], [r[1] for r in rows]
        up, low = slab(L + R[::-1])
        m = len(rows)
        for i in range(m - 1):
            bm.faces.new((up[i], up[i + 1], up[2 * m - 2 - i], up[2 * m - 1 - i]))
        for i in range(2 * m):
            bm.faces.new((up[i], low[i], low[(i + 1) % (2 * m)], up[(i + 1) % (2 * m)]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_from_bmesh("rune", bm)
    set_mat(o, M["rune"])
    shade(o, False)
    ba.tint(o, 0.06, 0.06)
    return o


def torch(x, y, z, M, h=1.5):
    """A stone post with a bowl of fire."""
    objs = [box("post", (x, y, z + h / 2 - 0.15), (0.17, 0.17, h / 2 + 0.15), "stone_dark", M, 0.03, taper=1.4),
            cyl_between("post_cup", (x, y, z + h), (x, y, z + h + 0.2), 0.12, 0.24, M["iron"], 10),
            cyl_between("post_flame", (x, y, z + h + 0.15), (x, y, z + h + 0.75), 0.17, 0.0, M["fire"], 8),
            cyl_between("post_core", (x, y, z + h + 0.15), (x, y, z + h + 0.5), 0.1, 0.0, M["fire_core"], 6)]
    for o in objs[1:]:
        ba.tint(o, 1, 1)
    bl.add_cyl(x, y, 0.24, z - 0.2, z + h + 0.3)
    return objs


def bridges(M):
    objs = []
    rng = random.Random(6)
    for k, ang in enumerate((0, math.pi / 2, math.pi, -math.pi / 2)):
        d = Vector((math.cos(ang), math.sin(ang), 0))
        s = Vector((-d.y, d.x, 0))
        r0, r1, top = 8.75, 13.35, 0.13
        spans = ((r0, 10.15), (11.95, r1)) if k == 2 else ((r0, r1),)   # the western bridge has lost most of its middle
        for a, b in spans:
            m = (a + b) / 2
            c = d * m
            bl.add_box(c.x, c.y, (b - a) / 2, BRIDGE, ang, -0.35, top, walkable=True)
            t = a
            while t < b - 0.05:                              # deck: planks of stone across
                w = min(rng.uniform(0.5, 0.72), b - t)
                p = d * (t + w / 2) + s * rng.uniform(-0.05, 0.05)
                broken_end = k == 2 and (abs(t + w - 10.15) < 0.05 or abs(t - 11.95) < 0.05)
                objs.append(box("deck", (p.x, p.y, top - 0.14), (w / 2 - 0.015, BRIDGE - (0.35 if broken_end else 0), 0.14), "stone", M, 0.03,
                                (0, 0, ang + rng.uniform(-0.01, 0.01))))
                t += w
            for sd in (-1, 1):                               # kerbs and the girder under each side
                p = c + s * sd * (BRIDGE - 0.1)
                objs.append(box("kerb", (p.x, p.y, top + 0.06), ((b - a) / 2, 0.11, 0.1), "stone_dark", M, 0.03, (0, 0, ang)))
                objs.append(box("girder", (p.x, p.y, -0.3), ((b - a) / 2, 0.16, 0.2), "stone_dark", M, 0.03, (0, 0, ang)))
        if k == 2:                                           # one side of it still holds: a narrow way over
            c = d * 11.05 + s * 1.05
            bl.add_box(c.x, c.y, 0.95, 0.5, ang, -0.35, top, walkable=True)
            objs.append(box("beam", (c.x, c.y, top - 0.13), (0.98, 0.5, 0.13), "stone", M, 0.03, (0, 0, ang)))
            objs.append(box("beam_girder", (c.x, c.y + 0.0, -0.22), (0.98, 0.2, 0.14), "stone_dark", M, 0.03, (0, 0, ang)))
        for m in ((10.2, 11.9) if k != 2 else (9.9, 12.2)):  # piers standing in the lava, their feet glowing
            for sd in (-0.8, 0.8):
                p = d * m + s * sd
                objs.append(columns("pier", [(p.x, p.y, 0.36, LAVA - 0.4, -0.2, 1.0, 0.0)], M, k))
        if k == 2:                                           # the fallen middle, tilted in the lava
            objs.append(box("fallen_deck", (-11.0, 0.45, LAVA + 0.02), (0.6, 0.8, 0.13), "stone_dark", M, 0.04, (0.16, 0.2, 0.35)))
        for m in (R_OUT + 1.0,):                             # lamps at the outer end
            for sd in (-1, 1):
                p = d * m + s * sd * (BRIDGE + 0.42)
                objs += torch(p.x, p.y, height(p.x, p.y), M)
    # stepping stones in the two rivers: the short cut on and off the north terrace
    for a in RIVERS:
        t = 17.6
        mid = 0.55 * math.sin(t * 0.55 + a * 3)
        x, y = t * math.cos(a) - mid * math.sin(a), t * math.sin(a) + mid * math.cos(a)
        objs.append(columns("stone", [(x + dx, y + dy, 0.42, LAVA - 0.4, 0.02, 1.0, 0.0) for dx, dy in
                                      ((0, 0), (0.62, 0.1), (-0.25, 0.6), (-0.4, -0.5), (0.35, -0.55))], M, 9))
        bl.add_cyl(x, y, 0.85, LAVA - 0.4, 0.02, walkable=True)
    return objs


def paths(M):
    """Worn slabs from each bridge outward."""
    objs = []
    rng = random.Random(11)
    for ang in (0, math.pi / 2, math.pi, -math.pi / 2):
        d, s = Vector((math.cos(ang), math.sin(ang), 0)), Vector((-math.sin(ang), math.cos(ang), 0))
        t = 13.9
        while t < (16.0 if ang == math.pi / 2 else 21.0):
            for sd in (-0.72, 0.72):
                if rng.random() < 0.16:
                    continue
                c = d * (t + rng.uniform(-0.08, 0.08)) + s * (sd + rng.uniform(-0.08, 0.08))
                objs.append(box("slab", (c.x, c.y, height(c.x, c.y) + 0.0), (0.46, 0.62, 0.06), "stone", M, 0.03, (0, 0, ang + rng.uniform(-0.08, 0.08))))
            t += 1.05
    return objs


def dais(M):
    """North: stairs up to the altar and the greatsword chained into it."""
    objs = []
    cx, cy, hx, hy = DAIS
    zg = min(height(cx + dx, cy + dy) for dx in (-hx, 0, hx) for dy in (-hy, 0, hy))
    top = 1.15
    objs.append(box("dais", (cx, cy, (zg - 0.5 + top - 0.12) / 2), (hx, hy, (top - 0.12 - zg + 0.5) / 2), "stone_dark", M, 0.06, segs=2))
    objs.append(box("dais_top", (cx, cy, top - 0.08), (hx + 0.12, hy + 0.12, 0.08), "stone", M, 0.03, segs=2))
    bl.add_box(cx, cy, hx, hy, 0, zg - 0.5, top, walkable=True)
    depth, y0 = 0.5, cy - hy
    foot = min(height(cx + dx, y0 - depth * k) for k in range(1, 6) for dx in (-1.6, 0, 1.6))
    n = max(2, math.ceil((top - foot) / 0.28))
    for k in range(n - 1):
        h = foot + (k + 1) * (top - foot) / n
        y = y0 - depth / 2 - depth * (n - 2 - k)
        objs.append(box(f"step{k}", (cx, y, (foot - 0.5 + h) / 2), (1.9, depth / 2 + 0.01, (h - foot + 0.5) / 2), "stone", M, 0.03))
        bl.add_box(cx, y, 1.9, depth / 2, 0, foot - 0.5, h, walkable=True)
    for sx in (-1, 1):
        objs += torch(cx + sx * (hx - 0.4), cy - hy + 0.4, top, M, 1.1)
    # the sword: point down through a cracked seal, leaning back a little
    base, tilt = Vector((cx, cy + 0.9, top)), Matrix.Rotation(math.radians(-7), 3, "X") @ Matrix.Rotation(math.radians(4), 3, "Y")
    place = lambda p: base + tilt @ (Vector(p) * 0.82)                        # whole in the opening view
    bm = bmesh.new()
    prof = [(-0.5, 0.42, 0.13), (0.0, 0.44, 0.13), (5.6, 0.62, 0.16), (6.0, 0.66, 0.16)]     # z, half width, half thickness
    rings = [[bm.verts.new(place(p)) for p in ((-w, 0, z), (-w * 0.32, -t, z), (w * 0.32, -t, z), (w, 0, z), (w * 0.32, t, z), (-w * 0.32, t, z))]
             for z, w, t in prof]
    for p, q in zip(rings, rings[1:]):
        for k in range(6):
            bm.faces.new((p[k], p[(k + 1) % 6], q[(k + 1) % 6], q[k]))
    bm.faces.new(rings[-1])
    blade = mesh_from_bmesh("blade", bm)
    set_mat(blade, M["blade"])
    shade(blade, False)
    ba.tint(blade, 1, 1, False)
    objs.append(blade)
    for side in (-1, 1):                                     # an inscription down the fuller, both faces
        for j in range(8):
            objs.append(glyph(GLYPHS[(j * 3 + 1) % len(GLYPHS)], lambda x, z, d, j=j: place((x * 0.23, side * (0.158 + d), 0.5 + j * 0.62 + z * 0.42)), M, width=0.040))
    e = (math.radians(-7), math.radians(4), 0)
    guard = [box("guard", place((0, 0, 6.15)), (1.25, 0.2, 0.14), "stone_dark", M, 0.05, e, segs=2)]
    for sx in (-1, 1):
        guard.append(box("quillon", place((sx * 1.62, 0, 6.0)), (0.17, 0.17, 0.3), "stone_dark", M, 0.05, (e[0], e[1] + sx * 0.5, 0), segs=2))
    grip = cyl_between("grip", place((0, 0, 6.3)), place((0, 0, 8.0)), 0.14, 0.125, M["iron"], 10)
    ba.tint(grip, 1, 1)
    bands = [cyl_between("band", place((0, 0, z)), place((0, 0, z + 0.09)), 0.165, 0.165, M["brass"], 10) for z in (6.36, 6.9, 7.4, 7.88)]
    pommel = ellipsoid("pommel", place((0, 0, 8.2)), (0.25, 0.25, 0.27), M["brass"], 10, 7)
    gem = ellipsoid("gem", place((0, -0.24, 6.15)), (0.16, 0.08, 0.16), M["rune"], 10, 8)
    for o in bands + [pommel]:
        ba.tint(o, 1, 1)
    ba.tint(gem, 0.06, 0.06)
    objs += guard + [grip, pommel, gem] + bands
    bl.add_box(base.x, base.y + 0.05, 0.7, 0.35, 0, top - 0.4, top + 6)
    seal = ba.torus("seal", (base.x, base.y, top + 0.01), 1.25, 0.05, M["brass"], seg=48, mseg=6)
    ba.tint(seal, 1, 1)
    objs.append(seal)
    for sx in (-1, 1):                                       # chained to four posts
        for y, sag in ((cy - 1.0, 0.7), (cy + 2.3, 0.5)):
            q = Vector((cx + sx * (hx + 1.7), y, 0))
            z = height(q.x, q.y)
            objs.append(box("sword_post", (q.x, q.y, z + 0.45), (0.34, 0.34, 0.6), "stone_dark", M, 0.05, taper=1.3))
            bl.add_cyl(q.x, q.y, 0.42, z - 0.2, z + 1.05)
            objs += chain(place((sx * 1.4, 0, 6.05)), q + Vector((0, 0, z + 0.95)), sag, M, 0.21)
    return objs


def west(M):
    """A colonnade walked by nobody: two rows of columns (most snapped) and an arch still standing."""
    objs = []
    rng = random.Random(5)
    for i, x in enumerate((-15.4, -18.2, -21.0)):
        for sy in (-1, 1):
            y = sy * 3.6 + (0.5 if i == 1 else 0)
            z = height(x, y)
            h = (3.9, 1.3, 2.3, 3.9, 0.8, 3.1)[i * 2 + (sy > 0)]
            objs.append(box("col_base", (x, y, z + 0.18), (0.62, 0.62, 0.28), "stone_dark", M, 0.05, segs=2))
            shaft = cyl_between("col_shaft", (x, y, z + 0.4), (x + rng.uniform(-0.06, 0.06), y, z + 0.4 + h), 0.44, 0.38, M["rock"], 12)
            shade(shaft, False)
            objs += paint([shaft], C["stone"])
            bl.add_cyl(x, y, 0.56, z, z + 0.4 + h)
            if h > 3.5:
                objs.append(box("col_cap", (x, y, z + 0.55 + h), (0.62, 0.62, 0.16), "stone", M, 0.04, segs=2))
            else:                                            # its drum lies beside it
                a = rng.uniform(0, 6.28)
                p = Vector((x + 1.15 * math.cos(a), y + sy * abs(1.15 * math.sin(a)) + 0.4 * sy, 0))
                g = height(p.x, p.y) + 0.36
                drum = cyl_between("drum", (p.x - 0.5, p.y, g), (p.x + 0.5, p.y + 0.3, g + 0.03), 0.4, 0.38, M["rock"], 12)
                shade(drum, False)
                objs += paint([drum], C["stone"])
                bl.add_cyl(p.x, p.y, 0.55, g - 0.4, g + 0.4)
    # the arch across the path's end: two piers and a ring of wedge stones
    x, half = -22.6, 1.75
    for sy in (-1, 1):
        z = height(x, sy * half)
        objs.append(box("arch_pier", (x, sy * half, z + 1.35), (0.5, 0.42, 1.55), "stone", M, 0.05, segs=2))
        bl.add_box(x, sy * half, 0.5, 0.42, 0, z - 0.2, z + 5.4)
    z = height(x, 0) + 2.95
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        c = (x, half * math.cos(a), z + 1.55 * math.sin(a))
        objs.append(box("voussoir", c, (0.46, 0.32, 0.42), "stone" if k % 2 else "stone_dark", M, 0.04, (a - math.pi / 2, 0, 0), taper=0.85))
    # low broken walls to fight round
    for (cx, cy, rot, hx) in ((-16.6, 8.4, 0.5, 1.9), (-19.5, -8.6, -0.35, 2.1), (-12.9, -9.8, 0.8, 1.5)):
        z, h = height(cx, cy), rng.uniform(1.2, 1.7)
        objs.append(box("wall", (cx, cy, z + h / 2 - 0.2), (hx, 0.32, h / 2 + 0.2), "stone", M, 0.05, (0, 0, rot), segs=2))
        objs.append(box("wall_top", (cx - 0.5 * math.cos(rot), cy - 0.5 * math.sin(rot), z + h + 0.14), (hx * 0.6, 0.3, 0.2), "stone_dark", M, 0.05, (0, 0, rot + 0.03)))
        bl.add_box(cx, cy, hx, 0.32, rot, z - 0.2, z + h)
    return objs


def east(M):
    """The colossus' helmet: a dome sunk to the brow, a T-slit still glowing, a broken crest; and its gauntlet."""
    objs = []
    c = Vector((19.2, 3.9, height(19.2, 3.9) + 0.55))
    face = math.radians(196)                                  # looks back at the island
    rot = Matrix.Rotation(face, 3, "Z") @ Matrix.Rotation(math.radians(-9), 3, "Y") @ Matrix.Rotation(math.radians(13), 3, "X")
    eul = rot.to_euler()
    at = lambda p: c + rot @ Vector(p)
    bm = bmesh.new()
    n_a, n_e = 20, 9
    rows = []
    for j in range(n_e + 1):
        el = math.radians(-38 + 128 * j / n_e)
        row = []
        for i in range(n_a):
            az = 2 * math.pi * i / n_a
            r = 2.15 * (1 + 0.10 * max(0, math.cos(az)) ** 3)
            row.append(bm.verts.new(at((r * math.cos(el) * math.cos(az), r * 0.9 * math.cos(el) * math.sin(az), 2.35 * math.sin(el)))))
        rows.append(row)
    for p, q in zip(rows, rows[1:]):
        for i in range(n_a):
            try:
                bm.faces.new((p[i], p[(i + 1) % n_a], q[(i + 1) % n_a], q[i]))
            except ValueError:
                pass
    dome = mesh_from_bmesh("helmet", bm)
    set_mat(dome, M["rock"])
    shade(dome, True, 25)
    ba.tint(dome, 1, 1, False)
    for d in dome.data.color_attributes["Col"].data:
        d.color = (*C["stone_dark"], 1)
    objs.append(dome)
    objs.append(box("brow", at((2.12, 0, 0.42)), (0.3, 1.5, 0.2), "stone", M, 0.06, eul, segs=2))
    for sy in (-1, 1):
        objs.append(box("cheek", at((1.92, sy * 0.98, -0.62)), (0.36, 0.52, 0.72), "stone", M, 0.06, eul, segs=2))
        objs.append(plate(at((2.26, sy * 0.55, 0.13)), (0.03, 0.42, 0.075), M, eul))
        horn = [Vector((0.2, sy * 1.85, 0.9)), Vector((0.1, sy * 2.6, 1.5)), Vector((0.2, sy * 3.0, 2.5)), Vector((0.5, sy * 3.0, 3.5))]
        rad = [0.42, 0.34, 0.22, 0.02] if sy > 0 else [0.42, 0.34, 0.3]          # one horn snapped short
        for a, b, r0, r1 in zip(horn, horn[1:], rad, rad[1:]):
            o = cyl_between("horn", at(a), at(b), r0, r1, M["rock"], 9)
            shade(o, True, 40)
            objs += paint([o], C["path"], 1, 1)
    objs.append(plate(at((2.28, 0, -0.35)), (0.03, 0.09, 0.5), M, eul))
    for j in range(5):                                        # the crest over the top
        a = math.radians(30 + 28 * j)
        objs.append(box("crest", at((2.05 * math.cos(a), 0, 2.42 * math.sin(a))), (0.36, 0.13, 0.42), "column_top", M, 0.04,
                        (rot @ Matrix.Rotation(math.pi / 2 - a, 3, "Y")).to_euler()))
    bl.add_cyl(c.x, c.y, 2.1, -0.5, 3.0)
    # four fingers of a stone hand clawing out of the ground nearby
    for k, (dx, h) in enumerate(((-1.05, 1.5), (-0.36, 1.95), (0.36, 1.85), (1.05, 1.35))):
        p = Vector((17.0 + dx * 0.8, -5.4 + dx * 0.55, 0))
        g = height(p.x, p.y)
        a, b, t = Vector((p.x, p.y, g - 0.2)), Vector((p.x + 0.12, p.y + 0.18, g + h * 0.62)), Vector((p.x - 0.32, p.y + 0.62, g + h))
        for u, v, r0, r1 in ((a, b, 0.32, 0.27), (b, t, 0.28, 0.17)):
            o = cyl_between("finger", u, v, r0, r1, M["rock"], 8)
            shade(o, False)
            objs += paint([o], C["stone_dark"])
        bl.add_cyl(p.x, p.y, 0.32, g - 0.2, g + h * 0.9)
    for (x, y, s) in ((14.6, 7.4, 0.8), (22.4, -2.8, 1.0), (15.4, -10.6, 0.9)):
        z = height(x, y)
        items = [(x + 0.55 * s * math.cos(q), y + 0.55 * s * math.sin(q), 0.42 * s, z - 0.4, z + h * s, 0.0, 0.04) for q, h in
                 ((0.2, 1.3), (1.5, 0.9), (2.7, 1.7), (3.9, 0.7), (5.2, 1.1))]
        objs.append(columns("stack", items, M, int(s * 10)))
        bl.add_cyl(x, y, 0.95 * s, z - 0.4, z + 1.25 * s)
    return objs


def south(M):
    """Charred trees, embers still in their bark, and shards of obsidian."""
    objs = []
    rng = random.Random(9)
    for (x, y) in ((-5.5, -16.5), (4.4, -18.8), (9.2, -15.2), (-10.8, -18.6), (2.2, -22.8), (-3.6, -21.6)):
        z = height(x, y)
        h = rng.uniform(2.8, 4.2)
        pts = [Vector((x, y, z - 0.1))]
        for k in range(3):
            pts.append(pts[-1] + Vector((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), h / 3)))
        rad = [0.3, 0.22, 0.15, 0.05]
        for a, b, r0, r1 in zip(pts, pts[1:], rad, rad[1:]):
            objs += paint([cyl_between("trunk", a, b, r0, r1, M["rock"], 7)], C["char"])
        for k in range(5):
            t = rng.randint(1, 2)
            p0 = pts[t].lerp(pts[t + 1], rng.random())
            a = rng.uniform(0, 2 * math.pi)
            p1 = p0 + Vector((math.cos(a), math.sin(a), rng.uniform(0.3, 0.8))) * rng.uniform(0.7, 1.3)
            p2 = p1 + Vector((math.cos(a + 0.5), math.sin(a + 0.5), rng.uniform(0.5, 1.0))) * 0.5
            objs += paint([cyl_between("branch", p0, p1, 0.08, 0.045, M["rock"], 5), cyl_between("twig", p1, p2, 0.045, 0.01, M["rock"], 4)], C["char"])
            if k < 3:                                        # ember at the tip
                e = ellipsoid("ember_tip", p2, (0.05, 0.05, 0.07), M["rune"], 6, 4)
                ba.tint(e, 0.06, 0.06)
                objs.append(e)
        bl.add_cyl(x, y, 0.33, z, z + h)
    for (x, y, n) in ((-8.4, -14.2, 5), (12.6, -18.6, 6), (0.6, -16.6, 0), (6.8, -21.6, 5), (-14.4, -14.6, 6), (13.6, 15.8, 5), (-13.8, 15.6, 5), (22.6, 9.6, 5)):
        z = height(x, y)
        if not n:
            continue
        for k in range(n):
            a, tilt = 2 * math.pi * k / n + rng.uniform(-0.3, 0.3), rng.uniform(0.12, 0.6)
            h = rng.uniform(0.7, 2.1)
            b = Vector((x + 0.35 * math.cos(a), y + 0.35 * math.sin(a), z - 0.15))
            t = b + Vector((math.cos(a) * math.sin(tilt), math.sin(a) * math.sin(tilt), math.cos(tilt))) * h
            o = cyl_between("shard", b, t, rng.uniform(0.16, 0.3), 0.0, M["obsidian"], 5)
            shade(o, False)
            ba.tint(o, 0.9, 1.1)
            objs.append(o)
        bl.add_cyl(x, y, 0.55, z - 0.2, z + 1.0)
    return objs


def cracks(M):
    """Glowing fissures in the ground: branching, tapering ribbons just above it (no collision)."""
    rng = random.Random(23)
    bm = bmesh.new()

    def grow(p, a, w, n):
        pts = [p.copy()]
        for _ in range(n):
            a += rng.uniform(-0.75, 0.75)
            q = pts[-1] + Vector((math.cos(a), math.sin(a))) * rng.uniform(0.28, 0.5)
            r = q.length
            if bank(q.x, q.y) < 0.25 or not (r < 9.0 or 13.2 < r < 24.8) or min(abs(q.x), abs(q.y)) < 1.3 and r > 9 or r < 7.0:
                break
            if abs(q.x - DAIS[0]) < DAIS[2] + 0.4 and abs(q.y - DAIS[1]) < DAIS[3] + 2.6:
                break
            pts.append(q)
            if rng.random() < 0.22 and n > 4:
                grow(q, a + rng.choice((-1, 1)) * rng.uniform(0.7, 1.2), w * 0.6, n // 2)
        if len(pts) < 4:
            return
        rows = []
        for i, q in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            s = Vector((-d.y, d.x)) * w * (1 - (i / (len(pts) - 1)) ** 1.5) * rng.uniform(0.7, 1.2)
            z = max(height(q.x, q.y), 0.05 if q.length < 9.3 else -9) + 0.022
            rows.append([bm.verts.new((q.x + k * s.x, q.y + k * s.y, z)) for k in (1, -1)])
        for (a0, b0), (a1, b1) in zip(rows, rows[1:]):
            bm.faces.new((a0, b0, b1, a1))
    for k in range(64):
        a, r = rng.uniform(0, 2 * math.pi), rng.choice((rng.uniform(13.4, 16), rng.uniform(16, 24), rng.uniform(16, 24)))
        p = Vector((r * math.cos(a), r * math.sin(a)))
        if bank(p.x, p.y) < 0.3:
            continue
        grow(p, a + math.pi + rng.uniform(-0.8, 0.8) if r < 16 else rng.uniform(0, 6.28), rng.uniform(0.035, 0.075), rng.randint(7, 14))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    o = mesh_from_bmesh("cracks", bm)
    set_mat(o, M["crack"])
    ba.tint(o, 0.06, 0.06, False)
    return [o]


def horizon(M):
    """Far away, no collision: a jagged ridge and, to the north, the volcano with its glowing streams and smoke."""
    objs = []
    rng = random.Random(21)
    bm = bmesh.new()
    n, ring = 90, []
    for k in range(n):
        a = 2 * math.pi * k / n
        r = 98 + rng.uniform(-8, 8)
        h = 13 + 9 * abs(math.sin(a * 2.5 + 0.4)) + rng.uniform(0, 8)
        ring.append((bm.verts.new((r * math.cos(a), r * math.sin(a), -4)), bm.verts.new((r * 0.97 * math.cos(a), r * 0.97 * math.sin(a), h))))
    for k in range(n):
        (a0, b0), (a1, b1) = ring[k], ring[(k + 1) % n]
        bm.faces.new((a0, a1, b1, b0))
    ridge = mesh_from_bmesh("ridge", bm)
    set_mat(ridge, M["far"])
    shade(ridge, False)
    ba.tint(ridge, 0.88, 1.0)
    objs.append(ridge)

    c, S = Vector((7.0, 88.0)), 30                            # the cone
    prof = [(46, -4), (35, 7), (25, 18), (16, 30), (10, 40), (7.2, 45.5), (5.6, 44.6), (4.6, 42)]
    bm = bmesh.new()
    lay = bm.loops.layers.color.new("Col")
    crag = [rng.uniform(-1, 1) for _ in range(S)]
    rows = []
    for j, (r, z) in enumerate(prof):
        rows.append([bm.verts.new((c.x + (r * (1 + 0.07 * crag[k])) * math.cos(2 * math.pi * k / S), c.y + (r * (1 + 0.07 * crag[k])) * math.sin(2 * math.pi * k / S),
                                   z + (1.6 * crag[(k * 7) % S] if 0 < j < 6 else 0))) for k in range(S)])
    dark, lit = C["rock"] * 0.62, C["glow"]
    for j, (p, q) in enumerate(zip(rows, rows[1:])):
        for k in range(S):
            f = bm.faces.new((p[k], p[(k + 1) % S], q[(k + 1) % S], q[k]))
            t = rng.uniform(0.85, 1.1)
            for lp in f.loops:
                g = smooth(33, 46, lp.vert.co.z) * 0.8
                lp[lay] = (*enc((dark * t).lerp(lit, g)), 1)
    cone = mesh_from_bmesh("volcano", bm)
    set_mat(cone, M["far_rock"])
    shade(cone, False)
    objs.append(cone)

    bm = bmesh.new()                                          # lava down its face (the side we see), and in the crater

    def on(az, z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:6]):
            if z0 <= z <= z1:
                r = r0 + (r1 - r0) * (z - z0) / (z1 - z0)
                return Vector((c.x + r * 1.03 * math.cos(az), c.y + r * 1.03 * math.sin(az), z + 0.9))
        return Vector((c.x, c.y, z))
    for az0, z_end, w0 in ((-1.72, 6, 1.5), (-1.30, 14, 1.1), (-2.12, 17, 0.9), (-0.95, 24, 0.8)):
        az, z, rows = az0, 45.0, []
        while z > z_end:
            u = (45 - z) / (45 - z_end)
            p, w = on(az, z), w0 * (0.55 + 0.9 * u) * (1 - u ** 5) + 0.05
            s = Vector((-math.sin(az), math.cos(az), 0)) * w
            rows.append((bm.verts.new(p + s), bm.verts.new(p - s)))
            z -= 2.0
            az += rng.uniform(-0.05, 0.05)
        for (a0, b0), (a1, b1) in zip(rows, rows[1:]):
            bm.faces.new((a0, a1, b1, b0))
    disc = [bm.verts.new((c.x + 5.4 * math.cos(2 * math.pi * k / 16), c.y + 5.4 * math.sin(2 * math.pi * k / 16), 44.2)) for k in range(16)]
    bm.faces.new(disc)
    streams = mesh_from_bmesh("streams", bm)
    set_mat(streams, M["far_fire"])
    ba.tint(streams, 0.06, 0.06, False)
    objs.append(streams)

    puffs = []                                                # the plume: puffs swelling and drifting east, lit from below
    for k in range(26):
        u = k / 25
        p = Vector((c.x + 26 * u ** 1.6 + rng.uniform(-2, 2) * (1 + 2 * u), c.y - 4 * u + rng.uniform(-2, 2), 46 + 34 * u ** 0.8 + rng.uniform(-1.5, 1.5)))
        s = 3.6 + 9.5 * u ** 0.8 + rng.uniform(-0.6, 0.6)
        o = ellipsoid("puff", p, (s * 1.15, s, s * 0.82), M["far_rock"], 10, 7, rot=(rng.random(), rng.random(), rng.random() * 3))
        shade(o, False)
        ba.tint(o, 1, 1, False)
        smoke = Vector(hex_rgb("#4A3A40")).lerp(Vector(hex_rgb("#2C2430")), u)
        zs = [v.co.z for v in o.data.vertices]
        lo, hi = min(zs), max(zs)
        col = o.data.color_attributes["Col"]
        for poly in o.data.polygons:
            t = rng.uniform(0.9, 1.08)
            under = 1 - (sum(o.data.vertices[v].co.z for v in poly.vertices) / len(poly.vertices) - lo) / (hi - lo)
            g = smooth(0.45, 1.0, under) * max(0.0, 1 - u * 1.25)
            for li in poly.loop_indices:
                col.data[li].color = (*(smoke * t).lerp(C["glow"], g), 1)
        puffs.append(o)
    return objs + puffs


# ----------------------------------------------------------------------------------------

GAME = {
    "name": "熔淵祭壇",
    "sky": {"zenith": "#1c1426", "horizon": "#a8452a", "ground": "#35140f", "sun": "#ffb27a", "ash": 0.85, "glow": "#ff6a2a"},
    "sunDir": [0.55, 0.62, 0.42], "sun": {"color": "#ffd2b0", "intensity": 2.3},
    # the lava lights everything from below
    "hemi": {"sky": "#8a86b8", "ground": "#ff5a1e", "intensity": 0.95}, "ambient": {"color": "#d8b4b0", "intensity": 0.4},
    "fog": {"color": "#6e2c22", "near": 24, "far": 150}, "env": 0.3, "exposure": 1.0, "air": "embers",
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/magma.glb")
    reset_scene()
    random.seed(7)
    M = dict(
        ground=ba.pbr("ground", "#FFFFFF", 0.95), rock=ba.pbr("rock", "#FFFFFF", 0.92), rim=ba.pbr("rim", "#FFFFFF", 0.95),   # vertex-coloured
        stone=ba.pbr("stone", "#83777C", 0.9), stone_dark=ba.pbr("stone_dark", "#554C54", 0.95),   # the tile floor
        brass=ba.pbr("brass", "#C98F3A", 0.4, 0.9), iron=ba.pbr("iron", "#4A4446", 0.55, 0.8),
        blade=ba.pbr("blade", "#8C8794", 0.35, 0.85), obsidian=ba.pbr("obsidian", "#2A2036", 0.12, 0.1),
        rune=ba.pbr("rune", "#FF4E0C", 0.5, 0, emit=1.5), crack=ba.pbr("crack_fire", "#FF3806", 0.6, 0, emit=1.2),
        fire=ba.pbr("fire", "#FF6A1A", 0.5, 0, emit=2.2), fire_core=ba.pbr("fire_core", "#FFC25A", 0.5, 0, emit=3.5),
        lava=ba.pbr("lava", "#FF5A14", 0.6, 0, emit=1.6), lava_fall=ba.pbr("lava_fall", "#FF7A24", 0.6, 0, emit=2.0),
        far=ba.pbr("far", "#3A2A34", 1.0), far_rock=ba.pbr("far_rock", "#FFFFFF", 1.0), far_fire=ba.pbr("far_fire", "#FF4A0C", 0.8, 0, emit=1.7),
    )
    terr, _ = terrain(M)
    objs = terr + ba.floor(M) + ba.braziers(M)
    bl.add_cyl(0, 0, 6.75, -0.3, 0.06, walkable=True)                        # the tile floor
    for k in range(4):                                                       # the braziers (site/js/game/braziers.js finds these)
        a = 2 * math.pi * k / 4 + math.pi / 4
        bl.add_cyl(6.2 * math.cos(a), 6.2 * math.sin(a), 0.42, 0, 1.8)
    objs += island(M) + bridges(M) + paths(M) + dais(M) + west(M) + east(M) + south(M) + banks(M) + rim(M) + cracks(M) + lava(M) + horizon(M)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
    # one draw call per material (the game goes by their names: ground, rim, far* cast no shadows)
    groups, count = {}, {}
    for o in objs:
        if not o.data.materials[0].name.startswith("lava"):
            while o.data.uv_layers:
                o.data.uv_layers.remove(o.data.uv_layers[0])
        ca = o.data.color_attributes                         # the exporter takes the render colour (bmesh layers do not set it)
        ca.active_color_index = ca.render_color_index = ca.find("Col")
        m = o.data.materials[0].name
        for k in (m, o.name.split(".")[0].rstrip("0123456789")):
            count[k] = count.get(k, 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)
        groups.setdefault(m, []).append(o)
    for name, group in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in group:
            o.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        if len(group) > 1:
            bpy.ops.object.join()
        bpy.context.object.name = f"level_{name}"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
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
            "theme": {**GAME, "lava": {"y": LAVA, "falls": falls}}}
    with open(out.replace(".glb", ".json"), "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print("TRIS", ", ".join(f"{k} {n}" for k, n in sorted(count.items(), key=lambda e: -e[1])[:26]))
    print(f"LEVEL {len(groups)} draw calls, {tris} tris, {len(bl.COLLIDERS)} colliders, {len(bl.PLATFORMS)} platforms -> {out}")


if __name__ == "__main__":
    main()
