"""Playable level around the arena: 「餘燼遺跡」 Ember Ruins (game prototype, see site/game/).

Layout (Blender XY, metres; glTF / three.js: x = x, y = z, z = -y):
  * centre      the arena: a floor of cut slabs round a medallion, a two-step ring of seats with 4 entrances, twelve columns
                (every third broken), banners. (Its four braziers are the game's own: site/js/game/braziers.js)
  * terrain     64 x 64 m height field: flat around the arena, rolling dunes outside, rising to cliffs at the rim
  * north       ruined gate: two piers and what is left of the arch between them, at the end of the north path
  * east        raised stone dais with steps - a platform to jump onto
  * west        broken L-shaped walls (cover / small maze)
  * south       dead-tree grove with rocks
  * paths       flagstone paths from the 4 arena entrances, torches along them
  * rim         crags of layered rock, boulders at their feet; beyond them mountains in the haze and the Keeper, a
                colossus with a bowl of fire in its hands
Shapes, textures and shading come from scenery.py: one mesh (one draw call) per material, seamless grey detail textures under
vertex colours that carry the palette, the dirt and the ambient occlusion.

Next to the GLB, level.json describes the gameplay geometry in three.js coordinates:
  heightmap   {"size": m, "res": n, "data": [n*n heights]}  ground height, bilinear-sampled by the game
  colliders   [{"type": "cyl", "x", "z", "r", "y0", "y1"} | {"type": "box", "x", "z", "hx", "hz", "rot", "y0", "y1"}]
  platforms   walkable tops: same shapes, the character can stand on y1 (dais, steps, arena floor)
  spawns      {"player": [x, y, z], "enemies": [[x, y, z], ...]}
  flames      [[x, y, z, height], ...]: where the game lights a fire (site/js/game/flames.js)
  grass       tufts for the game to plant (site/js/game/grass.js): {"n", "color", "tip", ...}

Usage: blender -b --factory-startup -P blender/build_level.py -- --out assets/level/level.glb [--theme ember|frost]

--theme frost: 「霜月古城」 Frostmoon Keep, the same layout and gameplay geometry on a snowy moonlit night: snow
terrain with packed-snow paths, frost-blue stone, silver trim, blue banners, icy cliffs, snow-laden pines where
the dead trees stand (same trunks, same colliders) and glowing ice crystals among the rim rocks. level.json then carries a
"theme" for the game's sky, lights and fog (the default level has none: the game keeps its own late-afternoon look).
"""
from __future__ import annotations

import json
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import scenery as sc  # noqa: E402
from build_character import reset_scene  # noqa: E402

SIZE, RES = 64.0, 65  # terrain extent (m) and height samples per side (1 m spacing)
COLLIDERS, PLATFORMS, FLAMES = [], [], []
UP = np.array([0.0, 0.0, 1.0])

# per-theme palette: material colours, terrain vertex colours (base, path, patches, rock), extras, game look
THEMES = {
    "ember": dict(stone="#9E8C74", stone_dark="#7D6E5C", brass="#C9A045", iron="#5C5550", crimson="#9A2B2B",
                  green="#1F6F5C", cliff="#A08470", rock="#97826F", wood="#6E5440", far=("#4C4250", "#96705C", "#B08C7E"), sun=(-0.55, -0.50, 0.50), ground="sand", rune="#FF7A1E", banners=("banner_ember", "banner_grove"),
                  terrain=("#A3845F", "#6E5640", "#857648", "#84705E"), pines=False, crystals=False, game=None,
                  grass={"n": 1.0, "h": 0.42, "base": "#6b5c34", "tip": "#c2ab62"}),
    "frost": dict(stone="#A3ACB9", stone_dark="#6F7889", brass="#C3CCD8", iron="#4C5464", crimson="#2C4A8C",
                  green="#5B7BA3", cliff="#7F90AA", rock="#8494AC", wood="#5A483C", far=("#1D2947", "#7C8FB8", "#3A4C72"), sun=(-0.45, -0.45, 0.62), ground="snow", rune="#4FB8FF", banners=("banner_moon", "banner_frost"),
                  terrain=("#DCE4EE", "#9EAABB", "#C6D3E2", "#7F8B9E"), pines=True, crystals=True, snow=0.075, grass={"n": 0.45, "h": 0.34, "base": "#7d8aa0", "tip": "#d3dcea"},
                  game={"name": "霜月古城",
                        "sky": {"zenith": "#081029", "horizon": "#3c5078", "ground": "#1b2437", "sun": "#dfe9ff", "stars": 1.0, "clouds": 0.35, "cloud": "#6f86b4"},
                        "sunDir": [-0.45, 0.62, 0.45], "sun": {"color": "#b8ccff", "intensity": 1.4},
                        "hemi": {"sky": "#7f98d0", "ground": "#222b3e", "intensity": 0.55},
                        "ambient": {"color": "#9fb4e0", "intensity": 0.3},
                        # night haze sits close so the moonlit snowfield past the cliffs fades into the sky
                        "fire": {"spill": 0.6}, "fog": {"color": "#33466e", "near": 14, "far": 95}, "env": 0.25, "exposure": 0.9, "snow": True,
                        # frozen puddles [x, z, r] in three.js coordinates: three on the arena floor (clear of the
                        # spawn and the braziers), four on the approaches; slippery in the game (Level.onIce)
                        "ice": [[-3.6, -1.8, 1.6], [3.4, 1.9, 1.4], [0.8, -4.4, 1.2],
                                [-12.5, 4.5, 2.2], [11.5, -10.5, 2.0], [9.5, 13.0, 1.9], [-3.0, 16.0, 1.8]]}),
}
T = THEMES["ember"]


def height(x: float, y: float) -> float:
    """Ground height (Blender z) at (x, y): flat arena plaza, dunes, cliffs at the rim."""
    r = math.hypot(x, y)
    dunes = (0.35 * math.sin(x * 0.21 + 1.3) * math.cos(y * 0.17 - 0.4) + 0.22 * math.sin(x * 0.07 - y * 0.11)
             + 0.12 * math.sin(x * 0.53 + y * 0.37))
    plaza = min(1.0, max(0.0, (r - 12.5) / 5.0))  # 0 inside the plaza, 1 from r = 17.5
    rim = 2.6 * float(sc.step(r, 25.0, 30.5))  # the scree at the foot of the cliffs
    path = max(0.0, 1.0 - min(abs(x), abs(y)) / 2.2)  # paths stay flat along the axes
    return (dunes + 0.25) * plaza * (1 - 0.7 * path) + rim


def ground_z(x, y):
    return height(x, y)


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


def add_flame(x, y, z, h):
    FLAMES.append([round(x, 3), round(z, 3), round(-y, 3), h])


# ----------------------------------------------------------------------------------------
# ground
# ----------------------------------------------------------------------------------------

def terrain(st):
    """The height field at half its spacing, lying exactly where the game samples it; its colours say what grows where."""
    n = 2 * (RES - 1) + 1
    c = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm = np.array([[height(x, y) for x in c] for y in c])
    q = np.linspace(0, RES - 1, n)
    i0 = np.minimum(q.astype(int), RES - 2)
    t = q - i0
    row = hm[i0] * (1 - t)[:, None] + hm[i0 + 1] * t[:, None]
    Z = row[:, i0] * (1 - t)[None] + row[:, i0 + 1] * t[None]
    X, Y = np.meshgrid(np.linspace(-SIZE / 2, SIZE / 2, n), np.linspace(-SIZE / 2, SIZE / 2, n))
    V = np.stack([X, Y, Z], axis=2).reshape(-1, 3)
    F = [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(n - 1) for i in range(n - 1)]
    r = np.hypot(V[:, 0], V[:, 1])
    sand, dirt, grass, stone = (sc.rgb(h) for h in T["terrain"])
    P = V * (1, 1, 0)
    blotch, fine = sc.fbm(P * 0.16, 4, 3), sc.fbm(P * 0.9, 3, 11)
    C = np.repeat(sand[None], len(V), 0) * (1 + 0.10 * blotch + 0.07 * fine)[:, None]
    mix = lambda C, to, k: C * (1 - k[:, None]) + to * k[:, None]                    # noqa: E731
    C = mix(C, grass, meadow(V[:, 0], V[:, 1]) * 0.7)
    way = np.minimum(np.abs(V[:, 0]), np.abs(V[:, 1]))
    C = mix(C, dirt, (1 - sc.step(way + 0.45 * fine, 0.9, 2.3)) * (r > 9) * (1 - sc.step(r, 24, 27)) * 0.85)
    C = mix(C, dirt, (1 - sc.step(np.abs(r - 8.4) + 0.5 * fine, 0.4, 2.2)) * 0.6)      # trodden round the ring
    C = mix(C, stone, sc.step(r + 1.2 * blotch, 24.5, 28.5) * 0.9)
    level = sc.lin(sc.LEVELS[st.mats["ground"]["tex"]])
    st.add("ground", V, F, tone=C / level, spread=0.0)


def meadow(x, y):
    """How much grows at a place, 0..1 (the game plants its tufts by the same rule, see grass in main())."""
    x, y = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    g = 0.5 + 0.5 * np.sin(x * 0.31 + 2.0) * np.sin(y * 0.27 - 1.0)
    r = np.hypot(x, y)
    return sc.step(g, 0.35, 0.80) * sc.step(r, 11.5, 17) * (1 - sc.step(r, 25, 29)) * sc.step(np.minimum(np.abs(x), np.abs(y)), 1.6, 2.8)


# ----------------------------------------------------------------------------------------
# the arena
# ----------------------------------------------------------------------------------------

def arena(st):
    rng = random.Random(7)
    # the floor: rings of slabs, some cracked, none quite level, round a medallion
    add_cyl(0, 0, 6.75, -0.3, 0.06, walkable=True)
    V, F = sc.lathe([(6.76, -0.3), (6.76, 0.016)], 72)
    st.add("stone_dark", *sc.cap(V, F, 72), tone=0.62, spread=0, snow=0)
    rings = [1.42, 2.40, 3.45, 4.50, 5.55, 6.72]
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        n = max(8, int(2 * math.pi * r1 / 1.12))
        off = rng.random()
        for k in range(n):
            a0, a1 = 2 * math.pi * (k + off) / n, 2 * math.pi * (k + 1 + off) / n
            slab(st, rng, r0, r1, a0, a1, 0.0, 0.060 + rng.uniform(-0.008, 0.006), 0.17)
    medallion(st)
    # a broken apron of paving outside the seats
    for i, (r0, r1, gone) in enumerate(((8.05, 9.15, 0.10), (9.15, 10.20, 0.32), (10.20, 11.20, 0.62))):
        n = int(2 * math.pi * r1 / 1.15)
        for k in range(n):
            if rng.random() < gone:
                continue
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            slab(st, rng, r0, r1, a0, a1, -0.10, 0.022 - 0.006 * i + rng.uniform(-0.012, 0.010), 0.30, soil=0.05)
    # the seats: two steps of curved stones
    for k in range(32):
        a = 2 * math.pi * (k + 0.5) / 32
        if any(abs(math.remainder(a - g, 2 * math.pi)) < 0.22 for g in (0, math.pi / 2, math.pi, -math.pi / 2)):
            continue
        for r, h in ((7.1, 0.35), (7.6, 0.7)):
            add_box(r * math.cos(a), r * math.sin(a), 0.26, 0.68, a, 0, h, walkable=True)
            half = math.pi / 32
            cut = a + (rng.uniform(-0.35, 0.35) * half if rng.random() < 0.45 else half)
            ends = [a - half] + ([cut] if cut < a + half - 1e-6 else []) + [a + half]
            for e0, e1 in zip(ends, ends[1:]):
                P = sc.sector(r - 0.262, r + 0.262, e0 + 0.0022, e1 - 0.0022, 3)
                worn = [rng.uniform(-0.012, 0.004) for _ in P]
                st.add("stone", *sc.prism(P, -0.06, h, 0.028, worn), tone=rng.uniform(0.82, 1.0), soil=0.22)
    columns(st, rng)


def slab(st, rng, r0, r1, a0, a1, z0, z1, crack, soil=0.0, dim=1.0):
    g = 0.014
    P = sc.sector(r0 + g, r1 - g, a0 + g / r1, a1 - g / r1, 2)
    pieces = [P]
    if rng.random() < crack:
        a = rng.uniform(0, math.pi)
        pieces = sc.split(P, P.mean(0) + (rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12)), (math.cos(a), math.sin(a)), 0.005)
        if rng.random() < 0.4:
            pieces = sc.split(pieces[0], pieces[0].mean(0), (math.sin(a) + 0.4, -math.cos(a)), 0.005) + pieces[1:]
    tone = rng.uniform(0.80, 1.0) * dim
    for Q in pieces:
        t = (rng.uniform(-0.004, 0.004), rng.uniform(-0.004, 0.004))
        c = Q.mean(0)
        st.add("stone", *sc.prism(Q, z0, z1, 0.013, ((Q - c) @ np.array(t))), tone=tone * rng.uniform(0.95, 1.03), soil=soil, snow=0.30 if soil else 0)


def medallion(st):
    """An ember in its ring of rays, brass let into dark and light stone."""
    z = 0.060
    V, F = sc.lathe([(1.40, 0.0), (1.40, z - 0.012), (1.386, z)], 56)
    st.add("stone_dark", *sc.cap(V, F, 56), tone=0.95, spread=0, snow=0)
    ring = lambda r0, r1, h, mat: st.add(mat, *sc.lathe([(r1, 0.0), (r1, h - 0.003), (r1 - 0.004, h), (r0 + 0.004, h), (r0, h - 0.003), (r0, 0.0)], 64), spread=0, shade=False)   # noqa: E731
    ring(1.235, 1.295, z + 0.004, "brass")
    ring(0.520, 0.555, z + 0.004, "brass")
    for k in range(16):                                      # rays, long and short, bent like flames
        a, long = 2 * math.pi * k / 16, k % 2 == 0
        r1, w = (1.20, 0.105) if long else (0.98, 0.070)
        q = np.linspace(0, 1, 7)
        r, bend = 0.60 + (r1 - 0.60) * q, a + 0.11 * np.sin(q * math.pi * 1.4) * (1 if long else -1)
        half = w * np.sin(np.pi * np.clip(0.18 + 0.82 * q, 0, 1)) ** 0.8
        L = np.c_[r * np.cos(bend) - half * np.sin(bend), r * np.sin(bend) + half * np.cos(bend)]
        R = np.c_[r * np.cos(bend) + half * np.sin(bend), r * np.sin(bend) - half * np.cos(bend)]
        st.add("brass" if long else "stone", *sc.prism(np.concatenate([R, L[:-1][::-1]]), z - 0.004, z + 0.004, 0.003), spread=0.02, shade=False, snow=0)
    # the ember itself: a flame of three tongues
    t = np.linspace(0, 1, 13)
    for sx, sy, s in ((0, -0.02, 1.0), (-0.20, -0.10, 0.62), (0.20, -0.10, 0.62)):
        y = -0.26 + 0.66 * t
        w = 0.17 * np.sin(np.pi * t ** 0.62) * (1 - 0.35 * t)
        x = 0.05 * np.sin(t * 5.5) * t
        out = np.concatenate([np.c_[x + w, y], np.c_[x - w, y][1:-1][::-1]]) * s + (sx, sy)
        st.add("brass", *sc.prism(out, z - 0.004, z + 0.005, 0.003), spread=0.02, shade=False)


def columns(st, rng):
    old = random.Random(7)
    for k in range(12):
        a = 2 * math.pi * k / 12 + 0.13
        p = np.array([8.6 * math.cos(a), 8.6 * math.sin(a), 0.0])
        add_cyl(p[0], p[1], 0.5, 0, 4.4)
        broken = k % 3 == 1
        h = old.uniform(1.7, 2.7) if broken else 4.2
        tone = rng.uniform(0.88, 1.0)
        st.add("stone", *sc.block(rng, (0.56, 0.56, 0.15), 0.03, 1), at=p + (0, 0, 0.14), yaw=a, tone=tone, soil=0.25)
        st.add("stone", *sc.lathe([(0.44, 0.28), (0.515, 0.30), (0.535, 0.345), (0.515, 0.39), (0.465, 0.405), (0.455, 0.425), (0.485, 0.445), (0.480, 0.475), (0.430, 0.49)], 28), at=p, tone=tone)
        st.add("stone", *sc.shaft(rng, h - 0.48, 0.415, 0.355, 16, 2 if broken else 4, broken), at=p + (0, 0, 0.48), tone=tone)
        if not broken:
            st.add("stone", *sc.lathe([(0.360, h), (0.385, h + 0.012), (0.385, h + 0.035), (0.365, h + 0.045), (0.375, h + 0.075), (0.470, h + 0.150), (0.505, h + 0.175)], 28), at=p, tone=tone)
            st.add("stone", *sc.block(rng, (0.60, 0.60, 0.085), 0.022, 1), at=p + (0, 0, h + 0.255), yaw=a, tone=tone)
        else:                                                # what came down: a drum or two, chips
            for _ in range(2):
                b, d = rng.uniform(0, 6.28), rng.uniform(0.9, 1.5)
                q = p + (d * math.cos(b), d * math.sin(b), 0)
                if math.hypot(q[0], q[1]) < 8.3:
                    q = p * 1.16
                V, F = sc.shaft(rng, rng.uniform(0.35, 0.8), 0.37, 0.36, 16, 1, True)
                V, F = sc.cap(V, F, 48, last=False)
                R = np.array(sc.Matrix.Rotation(rng.uniform(0, 6.28), 3, "Z") @ sc.Matrix.Rotation(math.pi / 2 - rng.uniform(0.03, 0.12), 3, "Y"))
                st.add("stone", V, F, at=q + (0, 0, height(q[0], q[1]) + 0.31), rot=R, tone=tone, soil=0.25)
            rubble(st, rng, p[0] * 1.08, p[1] * 1.08, 1.2, 7)
        if k in (0, 3, 6, 9) and not broken:                 # a pair of banners each side
            d = -p / np.linalg.norm(p)
            banner(st, p + d * 0.47 + (0, 0, h + 0.02), a + math.pi / 2, "banner_crimson" if k in (0, 6) else "banner_green", 0.84, 2.0, k)


def banner(st, at, yaw, mat, w, h, seed):
    """A cloth on its rod: at the middle of the rod, hanging in the plane turned by yaw, showing its face to -y before that."""
    V, F, UV = sc.cloth(w, h, 12, 16, 2.0, 0.035, seed)
    st.add(mat, V, F, at=at, yaw=yaw, uv=UV, spread=0.0)
    d = np.array([math.cos(yaw), math.sin(yaw), 0])
    st.add("iron", *sc.tube([at - d * (0.60 * w), at + d * (0.60 * w)], 0.022, 8), spread=0)
    for s in (-1, 1):
        st.add("brass", *sc.lathe([(0.001, -0.05), (0.030, -0.03), (0.042, 0.0), (0.030, 0.03), (0.001, 0.07)], 10), at=at + d * s * 0.60 * w, rot=np.array(sc.Matrix.Rotation(s * math.pi / 2, 3, "Y")) if abs(d[0]) > 0.7 else np.array(sc.Matrix.Rotation(-s * math.pi / 2 * np.sign(d[1]), 3, "X")), spread=0)


def rubble(st, rng, x, y, spread, n, size=(0.05, 0.17), mat="stone"):
    for _ in range(n):
        a, d, s = rng.uniform(0, 6.28), spread * math.sqrt(rng.random()), rng.uniform(*size)
        q = (x + d * math.cos(a), y + d * math.sin(a))
        if math.hypot(*q) < 7.95 or min(abs(q[0]), abs(q[1])) < 0.9 and math.hypot(*q) < 25:
            continue
        V, F = sc.rock(rng, (s * rng.uniform(0.9, 1.5), s, s * rng.uniform(0.5, 0.9)), 1, 9, 0.03)
        st.add(mat, V, F, at=(*q, ground_z(*q) + s * 0.18), yaw=rng.uniform(0, 6.28), tone=rng.uniform(0.8, 1.0), soil=0.06)


# ----------------------------------------------------------------------------------------
# set pieces
# ----------------------------------------------------------------------------------------

def paths(st):
    """Crazy paving along the axes, worn away at its edges; torches either side."""
    rng = random.Random(11)
    for k, ang in enumerate((0, math.pi / 2, math.pi, -math.pi / 2)):
        d = np.array([math.cos(ang), math.sin(ang)])
        side = np.array([-d[1], d[0]])
        P = np.array([(t + rng.uniform(-0.24, 0.24), s + rng.uniform(-0.20, 0.20)) for i, t in enumerate(np.arange(7.9, 25.2, 0.70)) for s in np.arange(-1.95, 2.0, 0.78) + 0.39 * (i % 2)])
        for Q in sc.paving(P, (8.33, -2.1, 24.6, 2.1), 0.045):
            c = Q.mean(0)
            edge = abs(c[1]) - 1.25 - 0.22 * math.sin(c[0] * 1.3 + k)
            if rng.random() < (0.90 if edge > 0.30 else 0.45 if edge > 0 else 0.05):
                continue
            pieces = sc.split(Q, c, (rng.uniform(-1, 1), 0.6), 0.007) if rng.random() < 0.14 else [Q]
            tone = rng.uniform(0.76, 1.0)
            for q in pieces:
                W = np.array([d * u + side * v for u, v in q])
                z = [ground_z(*p) + 0.036 + rng.uniform(-0.008, 0.008) for p in W]
                m = min(z)
                st.add("stone", *sc.prism(W, m - 0.10, m, 0.016, np.array(z) - m), tone=tone, soil=0.05, snow=0.12)
        for t in (11.5, 17.0, 22.5):
            for s in (-1.9, 1.9):
                c = d * t + side * s
                torch(st, rng, c[0], c[1])


def torch(st, rng, x, y):
    """A forged stand: three feet, a wound stem, a basket of coals."""
    z = ground_z(x, y)
    add_cyl(x, y, 0.15, z, z + 2.0)
    st.add("iron", *sc.tube([(x, y, z - 0.05), (x, y, z + 1.52)], [0.034, 0.026], 8), spread=0)
    for h, r in ((0.42, 0.055), (0.95, 0.048), (1.44, 0.060)):
        st.add("brass", *sc.lathe([(0.02, h - 0.03), (r, h - 0.012), (r, h + 0.012), (0.02, h + 0.03)], 10), at=(x, y, z), spread=0)
    for k in range(3):
        a = 2 * math.pi * k / 3 + x
        e = np.array([math.cos(a), math.sin(a), 0])
        st.add("iron", *sc.tube([np.array((x, y, z)) + q for q in (e * 0.02 + UP * 0.40, e * 0.12 + UP * 0.30, e * 0.20 + UP * 0.10, e * 0.29 - UP * 0.03)], [0.020, 0.020, 0.017, 0.012], 5), spread=0)
    for k in range(6):                                       # the basket's ribs
        a = 2 * math.pi * k / 6 + y
        e = np.array([math.cos(a), math.sin(a), 0])
        st.add("iron", *sc.tube([np.array((x, y, z)) + q for q in (e * 0.03 + UP * 1.52, e * 0.13 + UP * 1.58, e * 0.165 + UP * 1.70, e * 0.150 + UP * 1.84, e * 0.185 + UP * 1.93)], [0.013, 0.013, 0.012, 0.011, 0.004], 4), spread=0)
    st.add("iron", *sc.lathe([(0.168, 1.695), (0.182, 1.695), (0.182, 1.720), (0.168, 1.720)], 16), at=(x, y, z), spread=0)
    V, F = sc.rock(rng, (0.135, 0.135, 0.085), 1, 9, 0.25)
    st.add("coals", V, F, at=(x, y, z + 1.68), spread=0)
    add_flame(x, y, z + 1.68, 0.62)


def masonry(st, rng, x, y, yaw, hx, hy, z0, z1, course=0.42, length=0.85, ragged=0.0, tone=0.92, soil=0.35, chips=1, joint=0.002):
    """A wall of coursed blocks filling a box; ragged: how much of its upper courses has gone."""
    n = max(1, round((z1 - z0) / course))
    hz = (z1 - z0) / n
    c, s = math.cos(yaw), math.sin(yaw)
    edge = rng.uniform(0, 9)
    for i in range(n):
        m = max(1, round(2 * hx / length))
        cuts = np.linspace(-hx, hx, m + 1)
        if m > 1:
            cuts[1:-1] += [(0.24 if i % 2 else -0.24) * 2 * hx / m + rng.uniform(-0.10, 0.10) * hx / m for _ in range(m - 1)]
        for u0, u1 in zip(cuts, cuts[1:]):
            u = (u0 + u1) / 2
            left = ragged * (0.55 + 0.45 * math.sin(u * 1.7 + edge))      # courses missing here
            if i >= n - left and i > 0:
                continue
            V, F = sc.block(rng, ((u1 - u0) / 2 - joint, hy * rng.uniform(0.975, 1.0), hz / 2 - joint * 0.7), 0.026, chips if rng.random() < 0.7 else 0)
            st.add("stone", V, F, at=(x + u * c, y + u * s, z0 + (i + 0.5) * hz), yaw=yaw + rng.uniform(-0.006, 0.006), tone=tone * rng.uniform(0.90, 1.08), soil=soil, snow=float(i >= n - 1 - ragged))


def north_gate(st):
    """Ruined gate at the end of the north path (Blender +y): two piers, half an arch."""
    rng = random.Random(23)
    y0 = 21.0
    z = {sx: ground_z(2.6 * sx, y0) for sx in (-1, 1)}
    for sx in (-1, 1):
        x, g = 2.6 * sx, z[sx]
        add_box(x, y0, 0.9, 0.9, 0, g, g + 5.9)
        st.add("stone", *sc.block(rng, (0.90, 0.90, 0.30), 0.04, 1), at=(x, y0, g + 0.22), tone=0.90, soil=0.4)
        st.add("stone", *sc.block(rng, (0.80, 0.80, 0.14), 0.05, 0), at=(x, y0, g + 0.64), tone=0.94)
        masonry(st, rng, x, y0, 0, 0.62, 0.62, g + 0.78, g + 5.35, 0.57, 0.80, 0, 0.93, 0)
        for h in (2.3, 4.05):                                # bands of brass round the pier
            st.add("brass", *sc.block(rng, (0.636, 0.636, 0.035), 0.008, 0), at=(x, y0, g + h), spread=0.02)
        st.add("stone", *sc.block(rng, (0.72, 0.72, 0.10), 0.03, 0), at=(x, y0, g + 5.45), tone=0.96)
        st.add("stone", *sc.block(rng, (0.84, 0.84, 0.17), 0.03, 1), at=(x, y0, g + 5.73), tone=0.96)
    # the arch: wedge stones from the left past the crown, two left standing on the right
    spring, r0, r1, n = max(z.values()) + 5.90, 1.90, 2.72, 15
    for k in range(n):
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
        if 2 <= k <= 5:
            continue
        P = sc.sector(r0, r1 + (0.16 if k == 7 else 0), a0 + 0.0008, a1 - 0.0008, 2)
        V, F = sc.prism(P, -0.50, 0.50, 0.03)
        V2, F2 = sc.prism(P[::-1] * (1, -1), -0.50, 0.50, 0.03)     # (both faces dressed)
        for v, f, m in ((V, F, 1), (V2, F2, -1)):
            half = v.copy()
            half[:, 2] = np.maximum(half[:, 2], 0.0) if m == 1 else np.maximum(half[:, 2], 0.0)
            W = np.c_[half[:, 0], -half[:, 2], half[:, 1]] if m == 1 else np.c_[half[:, 0], half[:, 2], -half[:, 1]]
            st.add("stone", W, f, at=(0, y0, spring), tone=0.93 if k != 7 else 1.0, spread=0.03)
    x, y, g = 1.6, y0 - 2.2, ground_z(0, y0)                 # what fell lies across the way
    add_box(x, y, 1.5, 0.6, 0.5, g, g + 0.7, walkable=True)
    c, s = math.cos(0.5), math.sin(0.5)
    for u, hx in ((-0.78, 0.71), (0.72, 0.77)):
        st.add("stone", *sc.block(rng, (hx, 0.60, 0.40), 0.05, 2), at=(x + u * c, y + u * s, g + 0.30), yaw=0.5 + rng.uniform(-0.02, 0.02), tone=0.95, soil=0.3)
    rubble(st, rng, x + 0.6, y - 0.9, 1.6, 14, (0.06, 0.24))
    rubble(st, rng, 3.4, y0 + 0.9, 1.7, 12, (0.06, 0.26))
    banner(st, np.array([-2.6, y0 - 0.70, z[-1] + 4.95]), 0.0, "banner_crimson", 0.95, 2.5, 3)


def east_dais(st):
    """Raised platform with steps on the east side (Blender +x): something to jump onto."""
    rng = random.Random(31)
    cx, cy = 19.5, 0.0
    z = max(ground_z(cx + dx, cy + dy) for dx in (-3, 3) for dy in (-3, 3))
    top = z + 0.9
    add_box(cx, cy, 3.0, 3.0, 0, z - 0.5, top, walkable=True)
    for yaw, (dx, dy) in ((0, (0, -1)), (math.pi / 2, (1, 0)), (math.pi, (0, 1)), (-math.pi / 2, (-1, 0))):      # its four sides
        masonry(st, rng, cx + dx * 2.70, cy + dy * 2.70, yaw, 2.97, 0.26, z - 0.65, top - 0.16, 0.44, 0.95, 0, 0.92, 0.3)
    n = 5
    for i in range(n):                                       # paved top, its rim stones standing out over the sides
        for j in range(n):
            u0, u1, v0, v1 = (-3.04 + 6.08 * q / n for q in (i, i + 1, j, j + 1))
            P = np.array([(u0 + 0.008, v0 + 0.008), (u1 - 0.008, v0 + 0.008), (u1 - 0.008, v1 - 0.008), (u0 + 0.008, v1 - 0.008)])
            pieces = sc.split(P, P.mean(0) + 0.15, (rng.uniform(-1, 1), 0.6), 0.005) if rng.random() < 0.2 else [P]
            t = rng.uniform(0.86, 1.0)
            for Q in pieces:
                st.add("stone", *sc.prism(Q, -0.17, 0.0, 0.022), at=(cx, cy, top + rng.uniform(-0.006, 0.003)), tone=t, snow=0.0)
    # stairs on the west face, measured from the ground at their foot (the dais stands on the highest corner,
    # so a fixed rise would leave the first step taller than a character can step - site/js/game step = 0.36)
    depth = 0.55
    zg = min(ground_z(cx - 3.0 - depth * k, cy + dy) for k in range(1, 6) for dy in (-1.4, 0, 1.4))
    n = max(2, math.ceil((top - zg) / 0.3))
    for k in range(n - 1):
        h = zg + (k + 1) * (top - zg) / n
        sx = cx - 3.0 - depth / 2 - depth * (n - 2 - k)
        base = zg - 0.5
        add_box(sx, cy, depth / 2, 1.4, 0, base, h, walkable=True)
        cut = rng.uniform(-0.5, 0.5)
        for v0, v1 in ((-1.4, cut), (cut, 1.4)):
            P = np.array([(-depth / 2, v0 + 0.005), (depth / 2 + 0.04, v0 + 0.005), (depth / 2 + 0.04, v1 - 0.005), (-depth / 2, v1 - 0.005)])
            st.add("stone", *sc.prism(P, base - h, 0.0, 0.028, [rng.uniform(-0.012, 0.0) for _ in P]), at=(sx, cy, h), tone=rng.uniform(0.86, 1.0), soil=0.25)
    for s in (-1, 1):                                        # cheeks of the stair
        st.add("stone", *sc.block(rng, (0.85, 0.17, 0.42), 0.03, 1), at=(cx - 3.72, cy + s * 1.60, z + 0.10), tone=0.9, soil=0.3)
    for sx in (-1, 1):
        for sy in (-1, 1):  # corner obelisks
            p = (cx + 2.55 * sx, cy + 2.55 * sy)
            add_box(p[0], p[1], 0.3, 0.3, 0, top, top + 2.0)
            st.add("stone_dark", *sc.block(rng, (0.32, 0.32, 0.12), 0.02, 0), at=(*p, top + 0.12))
            st.add("stone_dark", *sc.block(rng, (0.245, 0.245, 0.80), 0.02, 0, taper=0.72), at=(*p, top + 1.04))
            for f in range(4):                               # three signs down each face
                yaw = f * math.pi / 2
                for g in range(3):
                    h = 0.52 + 0.48 * g
                    out = 0.245 * (1 - 0.28 * (h - 0.24) / 1.6) + 0.001
                    R = np.array(sc.Matrix.Rotation(yaw, 3, "Z") @ sc.Matrix.Rotation(-0.043, 3, "X"))
                    for stroke in sc.GLYPHS[(f * 3 + g * 5 + (sx + 1) + (sy + 1) * 2) % len(sc.GLYPHS)]:
                        st.add("rune", *sc.ribbon(np.array(stroke) * (0.25, 0.31), 0.028), at=np.array((*p, top + h)) + R @ np.array((0, -out, 0)), rot=R, spread=0, shade=False)
            V, F = sc.lathe([(0.252, 0.0), (0.262, 0.03), (0.003, 0.30)], 4)
            st.add("brass", V, F, at=(*p, top + 1.84), yaw=math.pi / 4, spread=0)
    ring = lambda r0, r1: st.add("brass", *sc.lathe([(r1, -0.02), (r1, 0.006), (r1 - 0.006, 0.010), (r0 + 0.006, 0.010), (r0, 0.006), (r0, -0.02)], 56), at=(cx, cy, top), spread=0, shade=False)   # noqa: E731
    ring(1.36, 1.46)
    ring(0.60, 0.65)
    for k in range(8):
        a = 2 * math.pi * k / 8
        st.add("brass", *sc.block(rng, (0.33, 0.016, 0.012), 0.004, 0), at=(cx + 1.0 * math.cos(a), cy + 1.0 * math.sin(a), top), yaw=a, spread=0, shade=False)


def west_walls(st):
    """Broken L-shaped walls on the west side (Blender -x): cover between fights."""
    rng, art = random.Random(5), random.Random(55)
    for (cx, cy, rot) in ((-17.5, 4.5, 0.15), (-20.5, -3.0, -0.25), (-15.0, -7.5, 0.6), (-23.0, 6.5, 1.2)):
        for (lx, ly, hx, hy) in ((0, 0, 2.2, 0.3), (1.9, -1.2, 0.3, 1.5)):  # L = long arm + short arm
            ca, sa = math.cos(rot), math.sin(rot)
            x, y = cx + lx * ca - ly * sa, cy + lx * sa + ly * ca
            z = ground_z(x, y)
            h = rng.uniform(1.3, 2.4)
            add_box(x, y, hx, hy, rot, z - 0.2, z + h)
            if hx > hy:
                masonry(st, art, x, y, rot, hx, hy, z - 0.3, z + h, 0.40, 0.82, 1.6, 0.94)
            else:
                masonry(st, art, x, y, rot + math.pi / 2, hy, hx, z - 0.3, z + h, 0.40, 0.82, 1.6, 0.94)
            for k in range(rng.randint(1, 3)):               # (the draws decide the later walls' heights)
                p = (x + rng.uniform(-2.5, 2.5), y + rng.uniform(-2.5, 2.5))
                rng.uniform(0.25, 0.5), rng.random(), rng.random(), rng.random()
                rubble(st, art, *p, 0.9, 5, (0.08, 0.26))
            rubble(st, art, x, y, 1.7, 9, (0.05, 0.16))


def south_grove(st):
    """Dead trees (frost: snow-laden pines on the same trunks) and boulders on the south side (Blender -y)."""
    rng, art = random.Random(9), random.Random(99)
    for (x, y) in ((-5, -17), (4, -19), (9, -15), (-11, -21), (1, -23.5), (-8, -14.5), (12, -21)):
        z = ground_z(x, y)
        h = rng.uniform(3.0, 4.5)
        top = (rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4))
        add_cyl(x, y, 0.32, z, z + h)
        for k in range(rng.randint(3, 5)):                   # (the draws decide the later trees' heights)
            [rng.random() for _ in range(4)]
        if T["pines"]:
            q = np.linspace(0, 1, 6)
            st.add("wood", *sc.tube(np.c_[top[0] * q, top[1] * q, (h + 1.05) * q - 0.15], 0.24 * (1 - 0.85 * q) + 0.10 * np.exp(-q * 12), 8, 3, 0.15), at=(x, y, z), tone=0.9)
            V, F, S = sc.pine(art, h + 1.6)
            V[:, :2] += np.array(top) * (V[:, 2:] / (h + 1.4))
            needle, snow = sc.rgb("#294A40"), sc.rgb("#EEF3FA")
            st.add("pine", V, F, at=(x, y, z), yaw=art.uniform(0, 6), tone=needle * (1 - S[:, None]) + snow * S[:, None], spread=0.03)
        else:
            st.add("wood", *sc.dead_tree(art, h, top), at=(x, y, z), tone=art.uniform(0.85, 1.0))
    for (x, y, s) in ((-2, -13.5, 0.9), (6.5, -17.5, 1.3), (-13, -17, 1.1), (14, -16, 0.8)):
        z = ground_z(x, y)
        rng.random()
        add_cyl(x, y, s * 1.15, z, z + s * 1.2)
        st.add("rock", *sc.rock(art, (s * 1.32, s * 1.12, s * 0.98), 3), at=(x, y, z + s * 0.35), yaw=art.uniform(0, 6), tone=0.95, soil=0.3)
        for _ in range(3):
            a = art.uniform(0, 6.28)
            q = (x + s * 1.35 * math.cos(a), y + s * 1.35 * math.sin(a))
            b = s * art.uniform(0.18, 0.36)
            st.add("rock", *sc.rock(art, (b * 1.3, b, b * 0.8), 2), at=(*q, ground_z(*q) + b * 0.3), yaw=a, tone=art.uniform(0.85, 1.0), soil=0.12)


GATE = math.pi / 2                                           # the canyon opens behind the gate: the Keeper stands out there


def rim(st):
    """The canyon round the play area (the game clamps to r = 25): cliffs, stacks standing off them, scree."""
    rng = random.Random(3)
    dip = lambda a, at, wide: math.exp(-(math.remainder(a - at, 2 * math.pi) / wide) ** 4)        # noqa: E731

    def tall(a):
        w = float(sc.fbm(np.array([[2.2 * math.cos(a), 2.2 * math.sin(a), 0.0]]), 3, 5)[0])
        return (10.5 + 7.0 * w) * (1 - 0.93 * dip(a, GATE, 0.27)) * (1 - 0.55 * dip(a, -2.5, 0.20)) * (1 - 0.6 * dip(a, -0.62, 0.17))

    def foot(a):
        w = float(sc.fbm(np.array([[1.7 * math.cos(a), 1.7 * math.sin(a), 4.0]]), 2, 6)[0])
        return 32.0 + 1.6 * w
    V, F = sc.canyon(rng, foot, tall)
    V[:, 2] += 2.0
    st.add("cliff", V, F, spread=0, tone=0.94 + 0.10 * sc.fbm(V * 0.22, 2, 4))
    for a, r, s, h in ((1.12, 30.6, 1.5, 7.5), (2.06, 30.2, 1.7, 9.0), (2.75, 29.6, 1.3, 5.0), (-2.75, 29.9, 1.5, 7.0), (-1.9, 30.0, 1.2, 4.6), (-1.05, 29.8, 1.6, 6.4), (-0.30, 30.0, 1.3, 5.2), (0.42, 29.8, 1.5, 6.6)):
        x, y = r * math.cos(a), r * math.sin(a)               # stacks
        V, F = sc.crag(rng, s, h, 18, rng.randint(5, 7), rng.uniform(-0.04, 0.04))
        st.add("cliff", V * (1.2, 0.95, 1.0), F, at=(x, y, ground_z(x, y) - 0.5), yaw=a + rng.uniform(-0.5, 0.5), tone=rng.uniform(0.88, 1.0))
    for k in range(58):                                      # what has fallen from them
        a = 2 * math.pi * (k + rng.uniform(-0.4, 0.4)) / 58
        r, s = rng.uniform(26.4, 29.4), rng.choice((0.35, 0.5, 0.7, 0.9, 1.2, 1.7))
        if abs(math.remainder(a, math.pi / 2)) < 0.08:
            r, s = r + 1.0, s * 0.5
        x, y = r * math.cos(a), r * math.sin(a)
        st.add("rock", *sc.rock(rng, (s * rng.uniform(1.0, 1.5), s, s * rng.uniform(0.75, 1.2)), 3 if s > 1.1 else 2 if s > 0.45 else 1, 15, 0.06), at=(x, y, ground_z(x, y) + s * 0.22), yaw=rng.uniform(0, 6), tone=rng.uniform(0.82, 1.0), soil=0.4)
    apron(st)


def apron(st):
    """The country outside, seen through the gaps: falling away from the canyon's foot."""
    n = 72
    A, V = np.linspace(0, 2 * np.pi, n, endpoint=False), []
    for r, z in ((30.0, 2.45), (36.0, 2.2), (44.0, -1.5), (58.0, -6.0), (74.0, -8.0)):
        e = np.c_[r * np.cos(A), r * np.sin(A), np.full(n, float(z))]
        e[:, 2] += 1.4 * sc.fbm(e * 0.12, 2, 9) * (r > 31)
        V.append(e)
    F = [[j * n + (a + 1) % n, j * n + a, (j + 1) * n + a, (j + 1) * n + (a + 1) % n] for j in range(4) for a in range(n)]
    F = [q[::-1] for q in F]
    st.add("ground", np.concatenate(V), F, tone=sc.rgb(T["terrain"][0]) / sc.lin(sc.LEVELS[st.mats["ground"]["tex"]]) * 0.9, spread=0)


def keeper(st):
    """The Keeper: a hooded colossus out beyond the gate, a bowl of fire in its hands."""
    import sdf

    def robe(P):
        x, y, z = P[:, 0] / 1.12, P[:, 1] / 0.86, P[:, 2]
        a = np.arctan2(x, -y)
        R = np.interp(z, [-1, 0, 3, 7, 11, 13.2, 15.2], [4.9, 4.6, 3.75, 2.95, 2.55, 2.75, 2.2])
        fall = 1 - sc.step(z, 7.5, 13.0)
        fold = 0.30 * np.abs(np.sin(a * 5.5 + 0.5 * np.sin(a * 3 + z * 0.22))) ** 0.8 * fall
        band = 0.13 * ((np.abs(np.abs(P[:, 0]) - 0.95 - 0.03 * z) < 0.42) & (y < 0))          # the stole
        return np.maximum((np.hypot(x, y) - R - fold - band) * 0.72, z - 15.4)
    body = sdf.blend(1.2, robe, sdf.cone((-2.55, 0.15, 13.7), (2.55, 0.15, 13.7), 1.40, 1.40), sdf.egg((0, 0.1, 15.5), (2.35, 1.9, 1.15)))
    hood = sdf.blend(0.7, sdf.egg((0, 0.15, 18.0), (1.85, 2.0, 2.45)), sdf.cone((0, 0.5, 19.4), (0, 1.5, 20.2), 0.9, 0.25), sdf.egg((0, 0.4, 16.0), (2.1, 1.7, 1.3)))
    hood = sdf.carve(hood, sdf.egg((0, -1.65, 17.75), (1.15, 1.75, 1.75)), 0.25)
    face = sdf.blend(0.15, sdf.egg((0, -0.45, 17.65), (0.92, 0.85, 1.30)), sdf.cone((0, -1.20, 17.95), (0, -1.42, 17.45), 0.10, 0.17), sdf.cone((-0.55, -1.02, 18.05), (0.55, -1.02, 18.05), 0.17, 0.17),
                     sdf.cone((-0.22, -1.20, 17.02), (0.22, -1.20, 17.02), 0.08, 0.08))
    arm = sdf.blend(0.7, sdf.cone((2.75, 0.0, 13.5), (3.35, -1.3, 10.7), 1.15, 1.20), sdf.cone((3.35, -1.3, 10.7), (1.75, -3.3, 11.2), 1.20, 1.0), sdf.egg((2.75, -2.0, 9.6), (0.85, 1.15, 1.9), (0.25, 0.0, 0.5)))
    arm = sdf.carve(arm, sdf.cone((1.95, -3.05, 11.1), (0.6, -4.7, 11.4), 0.62, 0.75), 0.2)
    hand = sdf.blend(0.18, sdf.cone((2.2, -2.75, 11.0), (1.25, -3.75, 11.25), 0.42, 0.40), sdf.egg((0.95, -4.05, 11.45), (0.70, 0.62, 0.26), (0.1, -0.35, 0)),
                     *[sdf.tube([(0.75 + 0.27 * i, -4.35, 11.50, 0.17), (0.78 + 0.33 * i, -4.85, 11.85, 0.15), (0.86 + 0.36 * i, -5.05, 12.35, 0.12)]) for i in range(4)])
    f = sdf.blend(0.25, body, hood, face, sdf.mirrored(arm), sdf.mirrored(hand))
    worn = lambda P: f(P) + 0.10 * sc.fbm(P * 0.9, 3, 2) + 0.16 * sc.step(sc.fbm(P * 0.55, 2, 12), 0.18, 0.40)      # noqa: E731
    o = sdf.mesh("keeper", worn, (-6.2, -6.0, -0.2), (6.2, 5.4, 21.2), 0.22, sc.bpy.data.materials.new("tmp"), tris=15000, rounds=2)
    V = np.array([v.co for v in o.data.vertices])
    F = [list(p.vertices) for p in o.data.polygons]
    sc.bpy.data.objects.remove(o)
    at, k = np.array((0.0, 53.0, 1.0)), 1.12
    snow = np.ones(len(V))
    st.add("keeper", V, F, at=at, scale=k, tone=snow, spread=0)
    V, F = sc.lathe([(0.3, 11.35), (1.0, 11.45), (1.75, 11.85), (2.2, 12.45), (2.38, 12.95), (2.30, 13.05), (2.05, 12.95), (1.5, 12.55), (0.02, 12.45)], 28)
    st.add("brass", V + (0, -4.25, 0), F, at=at, scale=k, tone=0.8, spread=0)
    V, F = sc.rock(random.Random(4), (1.75, 1.75, 0.55), 2, 9, 0.25)
    st.add("coals", V + (0, -4.25, 12.75), F, at=at, scale=k, spread=0)
    add_flame(at[0], at[1] - 4.25 * k, at[2] + 12.7 * k, 5.2)
    rng = random.Random(41)
    for i, (r, z0, z1) in enumerate(((7.0, -9.0, -0.6), (6.1, -0.6, 0.4), (5.4, 0.4, 1.0))):       # its plinth
        P = sc.sector(0, r, 0.0, 2 * math.pi, 12)[:-2]
        st.add("keeper", *sc.prism(P, z0, z1, 0.10), at=(at[0], at[1], 0), tone=rng.uniform(0.85, 1.0))


def ice_crystals(st):
    """Frost only: clusters of glowing hexagonal ice crystals among the rim rocks and by the west walls
    (decoration, no collision)."""
    rng = random.Random(17)
    spots = [(r * math.cos(a), r * math.sin(a)) for a, r in ((2 * math.pi * k / 11 + 0.3, 24.5 + (k % 3)) for k in range(11))]
    spots += [(-15.5, 3.5), (-17, -4), (14.5, -9), (-6, 15.5)]
    for (x, y) in spots:
        z = ground_z(x, y)
        for k in range(rng.randint(4, 7)):
            a, tilt = rng.uniform(0, 2 * math.pi), rng.uniform(0.05, 0.6)
            h, r = rng.uniform(0.5, 1.9), rng.uniform(0.09, 0.20)
            V, F = sc.lathe([(r * 0.8, -0.15), (r, h * 0.55), (r * 0.92, h * 0.78), (0.004, h)], 6)
            R = np.array(sc.Matrix.Rotation(a, 3, "Z") @ sc.Matrix.Rotation(tilt, 3, "Y"))
            st.add("ice", V, F, at=(x + 0.35 * math.cos(a) * tilt * 2, y + 0.35 * math.sin(a) * tilt * 2, z - 0.05), rot=R, tone=0.8 + 0.2 * np.clip(V[:, 2] / h, 0, 1))


def horizon(st):
    """Three ranges of mountains, each paler than the one before it. Light and haze are in their colours: the game keeps
    its fog off them."""
    shade, lit, haze = (sc.rgb(c) for c in T["far"])
    sun = np.array(T["sun"], dtype=float) / np.linalg.norm(T["sun"])
    for i, (r, h, seed) in enumerate(((80, 15, 1), (100, 28, 2), (124, 40, 3))):
        n, m = 300, 9
        A = np.linspace(0, 2 * np.pi, n, endpoint=False)
        e = np.c_[np.cos(A) * (3 + i), np.sin(A) * (3 + i), np.full(n, 5.0 * i)]
        ridge = 1 - np.abs(sc.fbm(e * 1.5, 5, seed * 7, 0.55)) * 2.1
        crest = h * (0.35 + 0.85 * np.clip(ridge, 0, 1)) * (0.75 + 0.5 * sc.noise3(e * 0.8, seed))
        P = []
        for j in range(m):
            t = j / (m - 1)
            gully = np.abs(sc.fbm(np.c_[e[:, :2] * 5.5, np.full(n, t * 0.6)], 3, seed + 20, 0.6))
            rr = r + 16 * t - 7.0 * (1 - t ** 2) * (1 - 2.4 * gully)
            z = -10 + (crest + 10) * t ** 1.1 + (1.2 + 0.05 * h) * sc.fbm(np.c_[e[:, :2] * 9, np.full(n, t * 5)], 2, seed + 40) * (0 < j < m - 1)
            P.append(np.c_[rr * np.cos(A), rr * np.sin(A), z])
        P = np.array(P)
        du, dv = np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)
        N = np.cross(dv, du)
        N /= np.linalg.norm(N, axis=2, keepdims=True)
        N *= -np.sign((N[..., :2] * P[..., :2]).sum(2, keepdims=True))                 # (toward the middle of the map)
        k = np.clip(0.30 + 0.75 * (N @ sun), 0, 1)[..., None]
        C = shade * (1 - k) + lit * k
        q = np.clip(0.24 + 0.22 * i + 0.45 * (1 - np.linspace(0, 1, m)) ** 1.5, 0, 0.92)[:, None, None]
        C = C * (1 - q) + haze * q
        F = [[j * n + (a + 1) % n, j * n + a, (j + 1) * n + a, (j + 1) * n + (a + 1) % n] for j in range(m - 1) for a in range(n)]
        st.add("far", P.reshape(-1, 3), F, tone=C.reshape(-1, 3) / sc.lin(sc.LEVELS["rock"]), spread=0)


def pebbles(st):
    """Small stones strewn over the open ground."""
    rng = random.Random(77)
    for _ in range(330):
        a, r = rng.uniform(0, 6.28), 10.8 + 16 * math.sqrt(rng.random())
        x, y, s = r * math.cos(a), r * math.sin(a), rng.choice((0.03, 0.04, 0.05, 0.07, 0.11))
        if min(abs(x), abs(y)) < 1.7:
            continue
        st.add("rock", *sc.rock(rng, (s * rng.uniform(1.0, 1.7), s, s * 0.7), 1, 7, 0.0), at=(x, y, ground_z(x, y) + s * 0.10), yaw=a * 7, tone=rng.uniform(0.80, 1.05), spread=0)


# ----------------------------------------------------------------------------------------

def materials():
    return dict(
        stone=dict(snow=True, tex="stone", color=T["stone"], tile=1.7, bump=0.9, cull=True), keeper=dict(snow=True, tex="stone", color=T["stone"], tile=7.0, bump=1.0, angle=180), rune=dict(color=T["rune"], rough=0.8, emit=1.1), stone_dark=dict(snow=True, tex="stone", color=T["stone_dark"], tile=1.4, bump=0.8),
        brass=dict(color=T["brass"], rough=0.42, metal=0.85), iron=dict(color=T["iron"], rough=0.5, metal=0.4, angle=50),
        banner_crimson=dict(image=f"{sc.TEXTURES}/{T['banners'][0]}.png", rough=0.9, two_sided=True, angle=180), banner_green=dict(image=f"{sc.TEXTURES}/{T['banners'][1]}.png", rough=0.9, two_sided=True, angle=180),
        cliff=dict(snow=True, tex="strata", color=T["cliff"], tile=3.6, bump=1.0, angle=42), rock=dict(snow=True, tex="rock", color=T["rock"], tile=2.0, bump=1.0, angle=35),
        ground=dict(tex=T["ground"], color="#FFFFFF", tile=2.4, rough=0.96, bump=0.8, angle=180),
        snow=dict(tex="snow", color=T["terrain"][0], tile=2.4, rough=0.96, bump=0.8, angle=80), wood=dict(tex="bark", color=T["wood"], tile=0.8, rough=0.95, angle=70), pine=dict(color="#FFFFFF", rough=0.9, two_sided=True, angle=60),
        coals=dict(color="#FF7A2A", rough=0.9, emit=1.6), ice=dict(color="#9FDFFF", rough=0.12, emit=0.55, angle=20), far=dict(tex="rock", color="#FFFFFF", tile=30.0, rough=1.0, bump=1.0, angle=180),
    )


def main():
    global T
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/level.glb")
    T = THEMES[argv[argv.index("--theme") + 1] if "--theme" in argv else "ember"]
    reset_scene()
    st = sc.Stage(materials(), ground_z, T["terrain"][1], T.get("snow"))
    arena(st)
    for k in range(4):                                       # the braziers, which the game builds itself
        a = 2 * math.pi * k / 4 + math.pi / 4
        add_cyl(6.2 * math.cos(a), 6.2 * math.sin(a), 0.42, 0, 1.8)
    for part in (terrain, paths, north_gate, east_dais, west_walls, south_grove, rim, keeper, pebbles, horizon) + ((ice_crystals,) if T["crystals"] else ()):
        part(st)
    objs = st.build(ao=2.6 if "--fast" not in argv else 0, dark=0.34, skip=("far",))
    tris = {o.name[6:]: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs}
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO")
    # gameplay data in three.js coordinates; heightmap rows run along three.js z (= -blender y)
    xs = np.linspace(-SIZE / 2, SIZE / 2, RES)
    hm_three = np.array([[height(x, -z) for x in xs] for z in xs])
    data = {"size": SIZE, "res": RES, "heightmap": [round(float(v), 3) for v in hm_three.ravel()],
            "colliders": COLLIDERS, "platforms": PLATFORMS, "bounds_r": 25.0,
            "spawns": {"player": [0.0, 0.07, 3.0],
                       "enemies": [[0.0, 0.07, -24.0], [20.0, 0.0, -2.0], [-20.0, 0.0, 0.0], [0.0, 0.0, 22.0]]},
            "flames": FLAMES, "grass": T["grass"]}
    if T["game"]:
        data["theme"] = T["game"]
    with open(out.replace(".glb", ".json"), "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"LEVEL {len(objs)} draw calls, {sum(tris.values())} tris {tris}, {len(COLLIDERS)} colliders, {len(PLATFORMS)} platforms -> {out}")


if __name__ == "__main__":
    main()
