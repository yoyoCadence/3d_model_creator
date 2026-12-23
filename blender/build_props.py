"""The things in the ruins one can knock over or smash: assets/level/props.glb, one node per thing, its foot at the origin.

  brazier   three-legged bowl of coals (site/js/game/braziers.js lights and topples it): bowl r 0.40 m at 1.06 m
  urn, jar  clay pots with dark-glazed bands     (site/js/game/props.js)
  crate     planks in an iron-bound frame
  barrel    staves and hoops

Usage: blender -b --factory-startup -P blender/build_props.py -- --out assets/level/props.glb
"""
from __future__ import annotations

import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import scenery as sc  # noqa: E402
from build_character import reset_scene  # noqa: E402

MATS = dict(
    clay=dict(tex="stone", color="#B5693F", tile=0.9, rough=0.72, bump=0.35, angle=60), timber=dict(tex="timber", color="#9A7448", tile=0.75, rough=0.85, angle=35),
    iron=dict(color="#5C5550", rough=0.5, metal=0.4, angle=50), brass=dict(color="#C9A045", rough=0.42, metal=0.85),
    coals=dict(color="#FF7A2A", rough=0.9, emit=1.6),
)
GLAZE = np.array((0.20, 0.13, 0.11))
turn = lambda a, axis="Z": np.array(sc.Matrix.Rotation(a, 3, axis))      # noqa: E731


def brazier(st):
    rng = random.Random(2)
    for k in range(3):
        a = 2 * math.pi * k / 3
        e, u = np.array((math.cos(a), math.sin(a), 0)), sc.np.array((0, 0, 1.0))
        P = [e * r + u * z for r, z in ((0.355, 0.012), (0.315, 0.035), (0.20, 0.30), (0.085, 0.60), (0.115, 0.80), (0.235, 0.93))]
        st.add("iron", *sc.tube(P, [0.026, 0.030, 0.024, 0.026, 0.024, 0.018], 7), spread=0)
        st.add("iron", *sc.lathe([(0.001, 0.05), (0.036, 0.038), (0.045, 0.016), (0.04, 0.0)], 8), at=e * 0.355, spread=0)
        st.add("brass", *sc.lathe([(0.001, -0.028), (0.024, -0.014), (0.024, 0.014), (0.001, 0.028)], 8), at=e * 0.30 + u * 1.055, rot=turn(a) @ turn(math.pi / 2, "Y"), scale=1.5, spread=0)
    st.add("brass", *sc.lathe([(0.075, 0.565), (0.115, 0.575), (0.122, 0.60), (0.115, 0.625), (0.075, 0.635)], 16), spread=0)
    out = [(0.0, 0.80), (0.10, 0.805), (0.21, 0.84), (0.31, 0.905), (0.375, 0.99), (0.392, 1.04)]
    st.add("iron", *sc.lathe(out + [(0.392, 1.075), (0.366, 1.075), (0.345, 0.99), (0.28, 0.93), (0.0, 0.90)], 30), spread=0)
    st.add("brass", *sc.lathe([(0.388, 1.032), (0.412, 1.036), (0.418, 1.058), (0.412, 1.080), (0.372, 1.084), (0.364, 1.072)], 30), spread=0)
    for k in range(12):                                      # studs under the rim
        a = 2 * math.pi * (k + 0.5) / 12
        st.add("brass", *sc.lathe([(0.020, 0.0), (0.016, 0.010), (0.001, 0.015)], 8), at=(0.374 * math.cos(a), 0.374 * math.sin(a), 0.992), rot=turn(a) @ turn(math.pi / 2 + 0.55, "Y"), spread=0)
    for _ in range(11):
        a, d, s = rng.uniform(0, 6.28), 0.25 * math.sqrt(rng.random()), rng.uniform(0.05, 0.085)
        V, F = sc.rock(rng, (s, s, s * 0.8), 1, 8, 0.1)
        st.add("coals", V, F, at=(d * math.cos(a), d * math.sin(a), 0.985 + 0.05 * (1 - d / 0.25)), yaw=a, tone=rng.choice((1.0, 0.8, 0.30)), spread=0)


def pot(st, prof, bands, handles, key):
    """A thrown pot: its profile [(r, z)], glazed between the heights of bands, a row of glazed triangles on each band's edge."""
    R, Z = np.array(prof).T
    q = np.r_[0, np.cumsum(np.hypot(np.diff(R), np.diff(Z)))]
    fine = [np.interp(b, Z[:np.argmax(Z) + 1], q[:np.argmax(Z) + 1]) for ab in bands for b in ab]
    t = np.unique(np.r_[np.linspace(0, q[-1], 24), fine, np.array(fine) + 0.002, np.array(fine) - 0.002])
    r, z, seg = np.interp(t, q, R), np.interp(t, q, Z), 26
    V, F = sc.lathe(list(zip(r, z)), seg, lambda A, rr, zz: rr * (1 + 0.012 * np.sin(A * 2 + zz * 5)))
    dark = np.zeros(len(t), dtype=bool)
    for a, b in bands:
        dark |= (z > a - 1e-4) & (z < b + 1e-4) & (t < q[np.argmax(Z)] + 1e-6)
    C = np.where(np.repeat(dark, seg)[:, None], GLAZE, 1.0)
    st.add("clay", V, F, tone=C, spread=0)
    a0, b0 = bands[key]
    n = 14
    for k in range(n):                                       # triangles hanging off the main band
        A = [2 * math.pi * (k + d) / n for d in (0.08, 0.92, 0.5)]
        zz = (a0 - 0.006, a0 - 0.006, a0 - 0.055)
        up = q[np.argmax(Z)]
        rr = [np.interp(np.interp(h, Z[:np.argmax(Z) + 1], q[:np.argmax(Z) + 1]), q, R) + 0.0035 if up else 0 for h in zz]
        T = np.array([(g * math.cos(a), g * math.sin(a), h) for a, g, h in zip(A, rr, zz)])
        st.add("clay", T, [[1, 0, 2]], tone=np.tile(GLAZE, (3, 1))[0], spread=0)
    for s in handles:
        a, z0, z1, out = s
        e = np.array((math.cos(a), math.sin(a), 0))
        r0, r1 = (np.interp(np.interp(h, Z[:np.argmax(Z) + 1], q[:np.argmax(Z) + 1]), q, R) - 0.01 for h in (z0, z1))
        P = [e * r0 + (0, 0, z0), e * (r0 + 0.4 * out) + (0, 0, z0 + 0.03), e * (max(r0, r1) + out * 0.62) + (0, 0, 0.45 * z0 + 0.55 * z1), e * (r1 + 0.75 * out) + (0, 0, z1 + 0.012), e * r1 + (0, 0, z1 - 0.004)]
        st.add("clay", *sc.tube(P, [0.021, 0.018, 0.016, 0.018, 0.021], 7), tone=GLAZE, spread=0)


def urn(st):
    pot(st, [(0.0, 0.0), (0.135, 0.0), (0.15, 0.02), (0.145, 0.045), (0.20, 0.10), (0.265, 0.21), (0.29, 0.33), (0.265, 0.45), (0.19, 0.545), (0.125, 0.595), (0.115, 0.625), (0.135, 0.665), (0.165, 0.685), (0.162, 0.70), (0.13, 0.692), (0.09, 0.63), (0.10, 0.55), (0.0, 0.50)],
        [(0.0, 0.05), (0.375, 0.420), (0.445, 0.455), (0.655, 0.70)], [], 1)


def jar(st):
    pot(st, [(0.0, 0.0), (0.10, 0.0), (0.115, 0.018), (0.095, 0.05), (0.145, 0.12), (0.215, 0.26), (0.245, 0.41), (0.225, 0.52), (0.145, 0.605), (0.092, 0.65), (0.085, 0.74), (0.115, 0.785), (0.125, 0.80), (0.095, 0.795), (0.065, 0.72), (0.0, 0.64)],
        [(0.0, 0.055), (0.440, 0.490), (0.510, 0.518), (0.64, 0.80)], [(0.0, 0.53, 0.72, 0.085), (math.pi, 0.53, 0.72, 0.085)], 1)


def crate(st):
    rng, a = random.Random(8), 0.31
    for f in range(4):
        R = turn(f * math.pi / 2)
        n = 4
        for i in range(n):                                   # upright boards
            w = 0.54 / n
            V, F = sc.block(rng, (w / 2 - 0.002, 0.014, 0.285), 0.006, 1)
            st.add("timber", V, F, at=R @ np.array((-0.27 + (i + 0.5) * w, -a + 0.030, 0.31)), rot=R, tone=rng.uniform(0.72, 1.0))
        for z in (0.055, 0.565):                             # rails, their grain along them
            V, F = sc.block(rng, (0.045, 0.018, a - 0.018), 0.008, 1)
            st.add("timber", V, F, at=R @ np.array((0, -a + 0.010, z)), rot=R @ turn(math.pi / 2, "Y"), tone=rng.uniform(0.80, 1.0))
        V, F = sc.block(rng, (0.036, 0.016, 0.335), 0.007, 1)
        st.add("timber", V, F, at=R @ np.array((0, -a + 0.012, 0.31)), rot=R @ turn(0.79 if f % 2 else -0.79, "Y"), tone=rng.uniform(0.75, 0.95))
        for z in (0.055, 0.565):                             # corner irons
            for s in (-1, 1):
                V, F = sc.block(rng, (0.060, 0.006, 0.052), 0.004, 0)
                st.add("iron", V, F, at=R @ np.array((s * (a - 0.052), -a - 0.010, z)), rot=R, spread=0)
                for dx in (-0.032, 0.030):
                    st.add("iron", *sc.lathe([(0.012, 0.0), (0.009, 0.006), (0.001, 0.009)], 6), at=R @ np.array((s * (a - 0.052) + dx, -a - 0.016, z)), rot=R @ turn(math.pi / 2, "X"), tone=0.8, spread=0)
    for i in range(4):                                       # the lid
        w = 0.60 / 4
        V, F = sc.block(rng, (w / 2 - 0.002, 0.014, 0.300), 0.006, 1)
        st.add("timber", V, F, at=(-0.30 + (i + 0.5) * w, 0, 0.605 + rng.uniform(-0.002, 0.003)), rot=turn(math.pi / 2, "X"), tone=rng.uniform(0.74, 1.0))


def barrel(st):
    rng, n = random.Random(5), 13
    z = np.linspace(0, 0.76, 7)
    R = 0.235 + 0.062 * np.sin(np.pi * z / 0.76)
    for k in range(n):                                       # staves
        a0, a1 = 2 * math.pi * (k + 0.012) / n, 2 * math.pi * (k + 0.988) / n
        A = np.array((a0, 0.5 * (a0 + a1), a1))
        V = np.concatenate([np.c_[(r - 0.004 * (np.abs(np.arange(3) - 1))) * np.cos(A), (r - 0.004 * (np.abs(np.arange(3) - 1))) * np.sin(A), np.full(3, h + (rng.uniform(-0.004, 0.004) if i in (0, 6) else 0))] for i, (r, h) in enumerate(zip(R, z))])
        F = [[3 * i + j, 3 * i + j + 1, 3 * i + j + 4, 3 * i + j + 3] for i in range(6) for j in range(2)]
        st.add("timber", V, F, tone=rng.uniform(0.70, 1.0))
        top = np.array([(g * math.cos(a), g * math.sin(a), 0.76) for g in (R[-1], R[-1] - 0.022) for a in (a0, a1)] + [((R[-1] - 0.022) * math.cos(a), (R[-1] - 0.022) * math.sin(a), 0.72) for a in (a0, a1)])
        st.add("timber", top, [[0, 1, 3, 2], [2, 3, 5, 4]], tone=0.85)
    for i in range(4):                                       # the head
        x0, x1 = (-0.215 + 0.43 * q / 4 for q in (i, i + 1))
        P = np.array([(x0 + 0.002, -math.sqrt(max(0.0466 - x0 ** 2, 0))), (x1 - 0.002, -math.sqrt(max(0.0466 - x1 ** 2, 0))), (x1 - 0.002, math.sqrt(max(0.0466 - x1 ** 2, 0))), (x0 + 0.002, math.sqrt(max(0.0466 - x0 ** 2, 0)))])
        P = P[[k for k in range(4) if np.hypot(*(P[k] - P[k - 1])) > 1e-4]]
        V, F = sc.prism(P, 0.70, 0.722, 0.004)
        st.add("timber", V[:, (0, 2, 1)] * (1, 1, -1), F, rot=turn(math.pi / 2, "X"), tone=rng.uniform(0.75, 1.0))
    for h in (0.075, 0.235, 0.525, 0.685):
        r = float(np.interp(h, z, R)) + 0.006
        d = 0.02 * (float(np.interp(h + 0.02, z, R)) - float(np.interp(h - 0.02, z, R))) / 0.04
        st.add("iron", *sc.lathe([(r - d - 0.006, h - 0.021), (r - d, h - 0.02), (r + d, h + 0.02), (r + d - 0.006, h + 0.021)], 26), spread=0)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.abspath(argv[argv.index("--out") + 1] if "--out" in argv else "assets/level/props.glb")
    reset_scene()
    for make in (brazier, urn, jar, crate, barrel):
        st = sc.Stage(MATS)
        make(st)
        objs = st.build(prefix=f"{make.__name__}_", ao=0.5, dark=0.35, rays=32)
        e = sc.link(bpy.data.objects.new(make.__name__, None))
        for o in objs:
            o.parent = e
        print("PROP", make.__name__, {o.name.split("_")[-1]: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs})
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO")


if __name__ == "__main__":
    main()
