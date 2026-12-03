"""Playable level around the arena: 「餘燼遺跡」 Ember Ruins (game prototype, see site/game/).

Layout (Blender XY, metres; glTF / three.js: x = x, y = z, z = -y):
  * centre      the arena from build_arena.py (tile floor, ring wall with 4 entrances, pillars, braziers)
  * terrain     64 x 64 m height field: flat around the arena, rolling dunes outside, rising to cliffs at the rim
  * north       ruined gate (two tall pillars, broken lintel) at the end of the north path
  * east        raised stone dais with steps - a platform to jump onto
  * west        broken L-shaped walls (cover / small maze)
  * south       dead-tree grove with rocks
  * paths       flagstone paths from the 4 arena entrances, torches along them
  * far         a ring of low-poly mountain silhouettes (no collision) for the horizon
Everything is merged by material (one draw call per material) and vertex-coloured (no textures).

Next to the GLB, level.json describes the gameplay geometry in three.js coordinates:
  heightmap   {"size": m, "res": n, "data": [n*n heights]}  ground height, bilinear-sampled by the game
  colliders   [{"type": "cyl", "x", "z", "r", "y0", "y1"} | {"type": "box", "x", "z", "hx", "hz", "rot", "y0", "y1"}]
  platforms   walkable tops: same shapes, the character can stand on y1 (dais, steps, arena floor)
  spawns      {"player": [x, y, z], "enemies": [[x, y, z], ...]}

Usage: blender -b --factory-startup -P blender/build_level.py -- --out assets/level/level.glb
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
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_arena as ba  # noqa: E402
from build_character import cyl_between, ellipsoid, hex_rgb, mesh_from_bmesh, reset_scene, rounded_box, set_mat, shade  # noqa: E402

SIZE, RES = 64.0, 65  # terrain extent (m) and height samples per side (1 m spacing)
COLLIDERS, PLATFORMS = [], []


# ----------------------------------------------------------------------------------------
# terrain
# ----------------------------------------------------------------------------------------

def height(x: float, y: float) -> float:
    """Ground height (Blender z) at (x, y): flat arena plaza, dunes, cliffs at the rim."""
    r = math.hypot(x, y)
    dunes = (0.35 * math.sin(x * 0.21 + 1.3) * math.cos(y * 0.17 - 0.4) + 0.22 * math.sin(x * 0.07 - y * 0.11)
             + 0.12 * math.sin(x * 0.53 + y * 0.37))
    plaza = min(1.0, max(0.0, (r - 12.5) / 5.0))  # 0 inside the plaza, 1 from r = 17.5
    rim = max(0.0, r - 25.0) ** 1.6 * 0.55  # rises into the cliffs
    path = max(0.0, 1.0 - min(abs(x), abs(y)) / 2.2)  # paths stay flat along the axes
    return (dunes + 0.25) * plaza * (1 - 0.7 * path) + rim


def terrain(M):
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm = np.array([[height(x, y) for x in xs] for y in xs])  # rows = y, cols = x
    bm = bmesh.new()
    verts = [[bm.verts.new((x, y, hm[j, i])) for i, x in enumerate(xs)] for j, y in enumerate(xs)]
    for j in range(RES - 1):
        for i in range(RES - 1):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    obj = mesh_from_bmesh("terrain", bm)
    set_mat(obj, M["ground"])
    shade(obj, True, 180)
    # vertex colours: sand, darker dirt along the paths, dry-grass patches on the dunes, rock tint on the rim
    me = obj.data
    col = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    # colour attributes are linear: write sRGB design colours through hex_rgb (sRGB -> linear)
    sand, dirt, grass, rock = (Vector(hex_rgb(h)) for h in ("#9C8160", "#6E5640", "#7A7A44", "#7C6C5E"))
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            r = math.hypot(v.x, v.y)
            c = sand.copy()
            g = 0.5 + 0.5 * math.sin(v.x * 0.31 + 2.0) * math.sin(v.y * 0.27 - 1.0)
            c = c.lerp(grass, min(1.0, max(0.0, g - 0.35) * 2.0) * min(1.0, max(0.0, (r - 14) / 6)))
            c = c.lerp(dirt, max(0.0, 1.0 - min(abs(v.x), abs(v.y)) / 2.0) * (1.0 if r > 9 else 0.0))
            c = c.lerp(rock, min(1.0, max(0.0, (r - 25) / 4)))
            n = 0.94 + 0.08 * random.random()
            col.data[li].color = (c.x * n, c.y * n, c.z * n, 1)
    return [obj], hm


# ----------------------------------------------------------------------------------------
# collision helpers (record in three.js coordinates: x, y = up, z = -blender y)
# ----------------------------------------------------------------------------------------

def add_cyl(x, y, r, z0, z1, walkable=False):
    rec = {"type": "cyl", "x": round(x, 3), "z": round(-y, 3), "r": round(r, 3), "y0": round(z0, 3), "y1": round(z1, 3)}
    (PLATFORMS if walkable else COLLIDERS).append(rec)


def add_box(x, y, hx, hy, rot, z0, z1, walkable=False):
    # blender rotation about +z by `rot` == three.js rotation about +y by `rot` (z = -y flips both axis and angle)
    rec = {"type": "box", "x": round(x, 3), "z": round(-y, 3), "hx": round(hx, 3), "hz": round(hy, 3),
           "rot": round(rot, 4), "y0": round(z0, 3), "y1": round(z1, 3)}
    (PLATFORMS if walkable else COLLIDERS).append(rec)


def ground_z(x, y):
    return height(x, y)


# ----------------------------------------------------------------------------------------
# set pieces
# ----------------------------------------------------------------------------------------

def arena_colliders():
    """Gameplay shapes for the build_arena pieces (same formulas as build_arena.py)."""
    add_cyl(0, 0, 6.75, -0.3, 0.06, walkable=True)  # tile floor
    for k in range(32):
        a = 2 * math.pi * (k + 0.5) / 32
        if any(abs(math.remainder(a - g, 2 * math.pi)) < 0.22 for g in (0, math.pi / 2, math.pi, -math.pi / 2)):
            continue
        for r, h in ((7.1, 0.35), (7.6, 0.7)):
            add_box(r * math.cos(a), r * math.sin(a), 0.26, 0.68, a, 0, h, walkable=True)  # low wall: can hop on
    for k in range(12):
        a = 2 * math.pi * k / 12 + 0.13
        add_cyl(8.6 * math.cos(a), 8.6 * math.sin(a), 0.5, 0, 4.4)
    for k in range(4):
        a = 2 * math.pi * k / 4 + math.pi / 4
        add_cyl(6.2 * math.cos(a), 6.2 * math.sin(a), 0.42, 0, 1.8)


def paths(M):
    objs = []
    rng = random.Random(11)
    for ang in (0, math.pi / 2, math.pi, -math.pi / 2):
        d = Vector((math.cos(ang), math.sin(ang), 0))
        side = Vector((-d.y, d.x, 0))
        t = 8.4
        while t < 24:
            for s in (-0.75, 0.75):
                if rng.random() < 0.12:
                    continue  # missing slabs
                c = d * (t + rng.uniform(-0.08, 0.08)) + side * (s + rng.uniform(-0.08, 0.08))
                z = ground_z(c.x, c.y)
                slab = rounded_box("slab", (c.x, c.y, z + 0.03), (0.38 * abs(d.x) + 0.62 * abs(d.y), 0.38 * abs(d.y) + 0.62 * abs(d.x), 0.05),
                                   M["stone"], 0.03, 1, rot=(0, 0, rng.uniform(-0.08, 0.08)))
                ba.tint(slab, 0.75, 1.0)
                objs.append(slab)
            t += 1.05
        for t in (11.5, 17.0, 22.5):  # torches on alternating sides
            for s in (-1.9, 1.9):
                c = d * t + side * s
                z = ground_z(c.x, c.y)
                post = cyl_between("torch_post", (c.x, c.y, z), (c.x, c.y, z + 1.6), 0.06, 0.05, M["wood"], 8)
                cup = cyl_between("torch_cup", (c.x, c.y, z + 1.55), (c.x, c.y, z + 1.75), 0.08, 0.13, M["iron"], 10)
                flame = cyl_between("torch_flame", (c.x, c.y, z + 1.72), (c.x, c.y, z + 2.15), 0.1, 0.0, M["fire"], 8)
                core = cyl_between("torch_core", (c.x, c.y, z + 1.72), (c.x, c.y, z + 1.98), 0.06, 0.0, M["fire_core"], 6)
                for o in (post, cup, flame, core):
                    ba.tint(o, 1, 1)
                objs += [post, cup, flame, core]
                add_cyl(c.x, c.y, 0.15, z, z + 2.0)
    return objs


def north_gate(M):
    """Ruined gate at the end of the north path (Blender +y)."""
    objs = []
    y0 = 21.0
    for sx in (-1, 1):
        x = 2.6 * sx
        z = ground_z(x, y0)
        base = rounded_box("gate_base", (x, y0, z + 0.4), (0.9, 0.9, 0.4), M["stone"], 0.05, 2)
        shaft = rounded_box("gate_shaft", (x, y0, z + 3.3), (0.62, 0.62, 2.6), M["stone"], 0.05, 2)
        objs += [base, shaft]
        add_box(x, y0, 0.9, 0.9, 0, z, z + 5.9)
    z = ground_z(0, y0)
    lintel = rounded_box("gate_lintel", (-0.7, y0, z + 6.25), (2.6, 0.7, 0.4), M["stone"], 0.05, 2, rot=(0, 0.12, 0))
    fallen = rounded_box("gate_fallen", (1.6, y0 - 2.2, z + 0.35), (1.5, 0.6, 0.35), M["stone"], 0.05, 2, rot=(0, 0, 0.5))
    objs += [lintel, fallen]
    add_box(1.6, y0 - 2.2, 1.5, 0.6, 0.5, z, z + 0.7, walkable=True)
    # crimson banner hanging from the surviving half of the lintel
    ban = rounded_box("gate_banner", (-1.6, y0 - 0.72, z + 5.0), (0.6, 0.02, 1.0), M["crimson"], 0.01, 1, taper_bottom=0.7)
    objs.append(ban)
    for o in objs:
        ba.tint(o, 0.8, 1.0)
    return objs


def east_dais(M):
    """Raised platform with steps on the east side (Blender +x): something to jump onto."""
    objs = []
    cx, cy = 19.5, 0.0
    z = max(ground_z(cx + dx, cy + dy) for dx in (-3, 3) for dy in (-3, 3))
    top = z + 0.9
    objs.append(rounded_box("dais", (cx, cy, (z - 0.5 + top) / 2), (3.0, 3.0, (top - z + 0.5) / 2), M["stone"], 0.06, 2))
    add_box(cx, cy, 3.0, 3.0, 0, z - 0.5, top, walkable=True)
    # stairs on the west face, measured from the ground at their foot (the dais stands on the highest corner,
    # so a fixed rise would leave the first step taller than a character can step - site/js/game step = 0.36)
    depth = 0.55
    zg = min(ground_z(cx - 3.0 - depth * k, cy + dy) for k in range(1, 6) for dy in (-1.4, 0, 1.4))
    n = max(2, math.ceil((top - zg) / 0.3))
    for k in range(n - 1):
        h = zg + (k + 1) * (top - zg) / n
        sx = cx - 3.0 - depth / 2 - depth * (n - 2 - k)
        base = zg - 0.5
        objs.append(rounded_box(f"step{k}", (sx, cy, (base + h) / 2), (depth / 2, 1.4, (h - base) / 2), M["stone"], 0.04, 2))
        add_box(sx, cy, depth / 2, 1.4, 0, base, h, walkable=True)
    for sx in (-1, 1):
        for sy in (-1, 1):  # corner obelisks
            p = (cx + 2.55 * sx, cy + 2.55 * sy)
            objs.append(rounded_box("obelisk", (p[0], p[1], top + 1.0), (0.28, 0.28, 1.0), M["stone_dark"], 0.03, 2, taper_bottom=1.0))
            add_box(p[0], p[1], 0.3, 0.3, 0, top, top + 2.0)
    objs.append(ba.torus("dais_ring", (cx, cy, top + 0.02), 1.4, 0.06, M["brass"], seg=48))
    for o in objs:
        ba.tint(o, 0.82, 1.0)
    return objs


def west_walls(M):
    """Broken L-shaped walls on the west side (Blender -x): cover between fights."""
    objs = []
    rng = random.Random(5)
    for (cx, cy, rot) in ((-17.5, 4.5, 0.15), (-20.5, -3.0, -0.25), (-15.0, -7.5, 0.6), (-23.0, 6.5, 1.2)):
        for (lx, ly, hx, hy) in ((0, 0, 2.2, 0.3), (1.9, -1.2, 0.3, 1.5)):  # L = long arm + short arm
            ca, sa = math.cos(rot), math.sin(rot)
            x, y = cx + lx * ca - ly * sa, cy + lx * sa + ly * ca
            z = ground_z(x, y)
            h = rng.uniform(1.3, 2.4)
            w = rounded_box("ruin_wall", (x, y, z + h / 2 - 0.2), (hx, hy, h / 2 + 0.2), M["stone"], 0.05, 2, rot=(0, 0, rot))
            objs.append(w)
            add_box(x, y, hx, hy, rot, z - 0.2, z + h)
            for k in range(rng.randint(1, 3)):  # rubble
                p = Vector((x + rng.uniform(-2.5, 2.5), y + rng.uniform(-2.5, 2.5), 0))
                s = rng.uniform(0.25, 0.5)
                rb = ellipsoid("rubble", (p.x, p.y, ground_z(p.x, p.y) + s * 0.4), (s, s * 0.8, s * 0.6), M["stone"], 6, 4,
                               rot=(rng.random(), rng.random(), rng.random()))
                shade(rb, False)
                objs.append(rb)
    for o in objs:
        ba.tint(o, 0.78, 1.0)
    return objs


def south_grove(M):
    """Dead trees and boulders on the south side (Blender -y)."""
    objs = []
    rng = random.Random(9)
    for (x, y) in ((-5, -17), (4, -19), (9, -15), (-11, -21), (1, -23.5), (-8, -14.5), (12, -21)):
        z = ground_z(x, y)
        h = rng.uniform(3.0, 4.5)
        top = Vector((x + rng.uniform(-0.4, 0.4), y + rng.uniform(-0.4, 0.4), z + h))
        objs.append(cyl_between("trunk", (x, y, z - 0.1), top, 0.28, 0.1, M["wood_dark"], 8))
        add_cyl(x, y, 0.32, z, z + h)
        for k in range(rng.randint(3, 5)):  # bare branches
            t = rng.uniform(0.45, 0.85)
            p0 = Vector((x, y, z)).lerp(top, t)
            a = rng.uniform(0, 2 * math.pi)
            p1 = p0 + Vector((math.cos(a), math.sin(a), rng.uniform(0.4, 0.9))) * rng.uniform(0.9, 1.6)
            objs.append(cyl_between("branch", p0, p1, 0.09, 0.02, M["wood_dark"], 6))
    for (x, y, s) in ((-2, -13.5, 0.9), (6.5, -17.5, 1.3), (-13, -17, 1.1), (14, -16, 0.8)):
        z = ground_z(x, y)
        o = ellipsoid("boulder", (x, y, z + s * 0.45), (s * 1.3, s, s * 0.8), M["cliff"], 8, 6, rot=(0.3, 0.1, rng.random()))
        shade(o, False)
        objs.append(o)
        add_cyl(x, y, s * 1.15, z, z + s * 1.2)
    for o in objs:
        ba.tint(o, 0.8, 1.0)
    return objs


def rim_cliffs(M):
    """Boulder ring on the rim: the visual edge of the play area (the game also clamps to r = 25)."""
    objs = []
    rng = random.Random(3)
    for k in range(40):
        a = 2 * math.pi * k / 40 + rng.uniform(-0.04, 0.04)
        r = rng.uniform(26.5, 29.5)
        x, y = r * math.cos(a), r * math.sin(a)
        s = rng.uniform(2.0, 3.6)
        o = ellipsoid("cliff", (x, y, ground_z(x, y) + s * 0.3), (s * 1.4, s, s * 1.5), M["cliff"], 7, 5,
                      rot=(rng.random(), rng.random(), rng.random()))
        shade(o, False)
        ba.tint(o, 0.78, 1.0)
        objs.append(o)
    return objs


def far_mountains(M):
    """Low-poly mountain silhouettes far away (horizon only, no collision)."""
    bm = bmesh.new()
    rng = random.Random(21)
    n = 72
    ring = []
    for k in range(n):
        a = 2 * math.pi * k / n
        r = 95 + rng.uniform(-8, 8)
        h = 14 + 10 * abs(math.sin(a * 3.0 + 0.6)) + rng.uniform(0, 9)
        ring.append((bm.verts.new((r * math.cos(a), r * math.sin(a), -2)), bm.verts.new((r * 0.98 * math.cos(a), r * 0.98 * math.sin(a), h))))
    for k in range(n):
        a0, b0 = ring[k]
        a1, b1 = ring[(k + 1) % n]
        bm.faces.new((a0, a1, b1, b0))
    obj = mesh_from_bmesh("far_mountains", bm)
    set_mat(obj, M["far"])
    shade(obj, False)
    ba.tint(obj, 0.9, 1.0)
    return [obj]


# ----------------------------------------------------------------------------------------

def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/level.glb")
    reset_scene()
    random.seed(7)
    M = dict(
        stone=ba.pbr("stone", "#9E8C74", 0.9), stone_dark=ba.pbr("stone_dark", "#7D6E5C", 0.95),
        brass=ba.pbr("brass", "#C9A045", 0.4, 0.9), iron=ba.pbr("iron", "#4A4744", 0.6, 0.8),
        crimson=ba.pbr("banner_crimson", "#9A2B2B", 0.85), green=ba.pbr("banner_green", "#1F6F5C", 0.85),
        fire=ba.pbr("fire", "#FF6A1A", 0.5, 0, emit=2.2), fire_core=ba.pbr("fire_core", "#FFC25A", 0.5, 0, emit=3.5),
        cliff=ba.pbr("cliff", "#8E7A6A", 0.95), ground=ba.pbr("ground", "#FFFFFF", 0.95),
        wood=ba.pbr("wood", "#6B4A2E", 0.85), wood_dark=ba.pbr("wood_dark", "#4A3626", 0.9),
        far=ba.pbr("far", "#6E6478", 1.0),
    )
    terr, hm = terrain(M)
    objs = terr + ba.floor(M) + ba.wall_and_pillars(M) + ba.braziers(M)
    arena_colliders()
    objs += paths(M) + north_gate(M) + east_dais(M) + west_walls(M) + south_grove(M) + rim_cliffs(M) + far_mountains(M)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
    groups = {}
    for o in objs:
        groups.setdefault(o.data.materials[0].name, []).append(o)
    for name, group in groups.items():  # one draw call per material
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
    # gameplay data in three.js coordinates; heightmap rows run along three.js z (= -blender y)
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm_three = np.array([[height(x, -z) for x in xs] for z in xs])
    data = {"size": SIZE, "res": RES, "heightmap": [round(float(v), 3) for v in hm_three.ravel()],
            "colliders": COLLIDERS, "platforms": PLATFORMS, "bounds_r": 25.0,
            "spawns": {"player": [0.0, 0.07, 3.0],
                       "enemies": [[0.0, 0.07, -24.0], [20.0, 0.0, -2.0], [-20.0, 0.0, 0.0], [0.0, 0.0, 22.0]]}}
    with open(out.replace(".glb", ".json"), "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"LEVEL {len(groups)} draw calls, {tris} tris, {len(COLLIDERS)} colliders, {len(PLATFORMS)} platforms -> {out}")


if __name__ == "__main__":
    main()
