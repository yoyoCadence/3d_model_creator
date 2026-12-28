"""緋面狐姬 Crimson Mask (build_monsters.py --char fox_elite).

What 狐面靈 (build_fox.py) turns into when it has kept a grudge for long enough: the mask has grown horns and a mouth full of gold, the fur has
gone red, there are five tails, and the masks of the ones it was before go round it, still burning.
"""
from __future__ import annotations

import math

import numpy as np
from mathutils import Vector

import build_character as bc
import build_fox as bf
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from build_fox import C, H, J, WISPS

V = Vector
FIRE = dict(hem=("#E2502A", "#FFC98A"), glow=("#7E1206", "#F0441A", "#FFB45A"))


def mats():
    M = bf.mats(robe="#EEE6DA", lining="#8C1A22", cloud="#CDBCA6", hem=FIRE["hem"], hem_glow=FIRE["glow"], white="#F1EBE1", red="#B3182A", mask="#F3E9D8", stroke="#1C1418", rim="#B3182A",
                fur="#B8431E", fur_dim="#7A2414", tip=("#FFD9A0", "#FF7A24"), skin="#3A2A30", skin_dim="#241A20", finger=("#FF9A58", "#FF5A1E"), flame=("#FFF2C8", "#FFB650", "#EE4A12", "#96160A"))
    m = bc.make_mat("hakama", "#B4202C", 0.88, height=H, noise=0.06, noise_scale=6, bump="wool", bump_strength=0.5)
    M["hakama"] = m
    bf.burning(m, "#7C1220", FIRE["hem"], FIRE["glow"])
    p = mo.Paint(M["robe"])                                  # suns in gold along the cloth of the sleeves and the skirt
    p.lay(p.mul(p.step(p.cracks(5.5, 0.06), 0.020, 0.010), p.step(p.attr("warmth"), 0.45, 0.25)), "#C99A3A", 0.5)
    return M


def crown(M):
    """Horns through the brow of the mask, gold rings at their feet; a comb of gold and red cords behind the ears."""
    s = lambda x, y, z: np.array(C + np.array((x, y, z)))                             # noqa: E731
    out = []
    import build_golem as bg
    for q in (-1, 1):
        P = np.array(ip.smooth([s(0.050 * q, -0.052, 0.090), s(0.078 * q, -0.084, 0.150), s(0.122 * q, -0.092, 0.225), s(0.128 * q, -0.064, 0.305), s(0.096 * q, -0.040, 0.372)], 22))
        t = np.linspace(0, 1, len(P))
        r = 0.0215 * (1 - t) ** 0.62 + 0.0008 + 0.0016 * np.abs(np.sin(t * 30)) * (1 - t)
        out.append((fp.rope("horn", P, r, M["gold"], sides=10), "head"))
        w = V(P[1] - P[0]).normalized()
        out.append((bg.mo_ring("horn_ring", V(P[1]), w, [(-0.008, 0.019), (-0.007, 0.026), (0, 0.029), (0.007, 0.026), (0.008, 0.019)], M["red"], 24), "head"))
    for k, a in enumerate(np.radians((-62, -38, -13, 13, 38, 62))):       # rays standing out behind the head
        b = s(0.055 * math.sin(a), 0.060, 0.105 + 0.030 * math.cos(a))
        d = np.array([math.sin(a), 0.16, math.cos(a)])
        L = 0.205 - 0.022 * abs(k - 2.5)
        out.append((mo.blade("comb", [b, b + d * L * 0.5, b + d * L], (0.008, 0.012, 0.010, 0.0006), (0.004, 0.004, 0.003, 0.0006), (0, -1, 0.1), M["gold"], 8), "head"))
        out.append((bc.ellipsoid("comb_bead", tuple(b + d * L * 0.62 + (0, -0.006, 0)), (0.0085, 0.0085, 0.0085), M["red"], 10, 8), "head"))
    return out


def trims(M, chains):
    """Gold: a breast ornament on a red cord, bells on the rope about its waist."""
    out = []
    import build_golem as bg
    c = V((0, -0.128, 1.285))
    out.append((bg.mo_ring("mirror", c, (0, -1, 0.18), [(-0.006, 0.0), (0.004, 0.0), (0.004, 0.030), (0.010, 0.034), (0.010, 0.044), (-0.006, 0.048)], M["gold"], 40), "chest"))
    out[-1][0]["least"] = 0.6                                # (round, also from afar)
    for k in range(8):
        a = 2 * math.pi * k / 8
        d = np.array([math.cos(a), -0.03, math.sin(a)])
        b = np.array(c) + d * 0.044
        out.append((mo.blade("mirror_ray", [b, b + d * 0.014, b + d * 0.030], (0.006, 0.0065, 0.0005), (0.003, 0.003, 0.0005), (0, -1, 0.18), M["gold"], 5), "chest"))
    for a in (-0.13, 0.13, 0.25, 0.75, 0.42, 0.58):
        p = np.array(bf.skirt_at(a % 1, 0.055, 0.040))
        out.append((bc.ellipsoid("bell", tuple(p), (0.017, 0.017, 0.018), M["gold"], 14, 10), "hips"))
    return out


def ghosts(M):
    """Three old masks on the bones of the wisps, a flame behind the eyes of each."""
    s = lambda x, y, z: tuple(np.array((x, y, z)))                                   # noqa: E731
    from sdf import blend, carve, cone, egg, tube
    two = bf.two
    out = []
    for k, c in enumerate(WISPS):
        z = 0.62
        f = blend(0.030, egg(s(0, 0.0, 0.020), (0.104, 0.080, 0.104)), egg(s(0, -0.018, -0.032), (0.080, 0.070, 0.066)), cone(s(0, -0.050, -0.020), s(0, -0.135, -0.038), 0.044, 0.0165))
        for q in (-1, 1):
            f = blend(0.012, f, sdf.sheet(s(0.026 * q, -0.010, 0.092), s(0.092 * q, -0.004, 0.066), s(0.090 * q, 0.012, 0.205), 0.0110))
        f = carve(f, egg(s(0, 0.030, 0.0), (0.088, 0.095, 0.108)), 0.004)
        for y in (0.0, 0.020, 0.040):
            f = carve(f, blend(0.002, *two(lambda q, y=y: tube([(*s(0.030 * q, -0.092 + y, 0.010), 0.009), (*s(0.054 * q, -0.074 + y, 0.024), 0.0135), (*s(0.080 * q, -0.052 + y, 0.042), 0.005)]))), 0.002)
        a = math.atan2(c[0], -c[1])                          # each looks away from the middle
        R = np.array(((math.cos(a), -math.sin(a), 0), (math.sin(a), math.cos(a), 0), (0, 0, 1)))
        g = lambda P, f=f, R=R, c=c: z * f(((P - c) @ R) / z)                          # noqa: E731
        o = sdf.mesh("ghost", g, tuple(c - 0.150), tuple(c + 0.150), 0.0052, M["mask"], tris=1500, rounds=2)
        mo.note(o, "warmth", 0)
        o["least"] = 0.55
        out.append((o, f"wisp{k}"))
        for q in (-1, 1):
            for (xa, za), (xb, zb), w in (((0.014, 0.046), (0.076, 0.078), 0.0058), ((0.086, -0.030), (0.040, -0.044), 0.0046)):
                line = [sdf.cast(g, [c + R @ (np.array((x_ * q, -0.20, z_)) * z)], tuple(R @ np.array((0, 1.0, 0))), reach=0.2)[0][0] for x_, z_ in zip(np.linspace(xa, xb, 5), np.linspace(za, zb, 5))]
                out.append((fp.rope("ghost_line", line, [w, w, 0.8 * w, 0.55 * w, 0.0008], M["red"], sides=6), f"wisp{k}"))
    flames = bf.wisps(M)
    for (o, b), c in zip(flames, WISPS):                     # the flame stands behind and over the mask
        d = np.array([-c[0], -c[1], 0]) / np.hypot(c[0], c[1])
        o.data.transform(__import__("mathutils").Matrix.Translation(V(d * 0.014 + (0, 0, -0.012))) @ __import__("mathutils").Matrix.Translation(V(c)) @ __import__("mathutils").Matrix.Scale(1.25, 4) @ __import__("mathutils").Matrix.Translation(-V(c)))
    return out + flames


TAILS = [[(0.035 * x, 0.115, 1.000), (0.12 * x, 0.290, 0.880 + 0.03 * abs(x)), (0.29 * x, 0.500 - 0.03 * abs(x), 0.900 + 0.09 * (2 - abs(x))), (0.42 * x, 0.640 - 0.05 * abs(x), 1.030 + 0.17 * (2 - abs(x))), (0.47 * x, 0.640 - 0.06 * abs(x), 1.230 + 0.20 * (2 - abs(x)))]
         for x in (-1.9, -1.0, 0.0, 1.0, 1.9)]


@bc.hit(22)
def seal_keys(arm):
    """Both hands together before the mask, two fingers up; then the arms thrown wide and the papers fly."""
    body, circle, REST = bf.body, bf.circle, bf.REST
    body(arm, 1, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    body(arm, 8, (0, 0.05, 0.02), -2, 0, 0, (-2, 0, 0), (-2, 0, 0), (4, 0, 0), (0.030, -0.300, 1.330), None, (-50, 0, -14), None, legs=-4)
    body(arm, 16, (0, 0.09, 0.02), -4, 0, 0, (-3, 0, 0), (-3, 0, 0), (8, 0, 0), (0.022, -0.300, 1.375), None, (-58, 0, -16), None, legs=-6)
    body(arm, 22, (0, 0.02, -0.08), 12, 0, 0, (7, 0, 0), (6, 0, 0), (-22, 0, 0), (0.440, -0.330, 1.440), None, (-40, 0, 20), None, legs=16)
    body(arm, 32, (0, 0.05, -0.06), 8, 0, 0, (5, 0, 0), (4, 0, 0), (-16, 0, 6), (0.470, -0.300, 1.470), None, (-36, 0, 22), None, legs=12)
    body(arm, 46, (0, 0, 0), 2, 0, 0, (3, 0, 0), (4, 0, 0), (-7, 0, 0), REST, None, (14, 0, 0))
    circle(arm, (1, 46), 1.0, wide=1.5, lift=0.25)


def parts():
    M = mats()
    bc.COLLIDER.update(scale=1.45)
    jk, P = bf.jacket(M)
    _, h = bf.head(M, oni=True)
    robe = bf.robe(M)
    for o, _ in robe:
        if o.name.startswith("robe_in"):
            o.data.materials[0] = M["hakama"]
    return M, P + robe + h + bf.hands(M) + bf.tails(M, TAILS) + ghosts(M) + crown(M) + trims(M, None)


def recipe_fox_elite():
    R = {"hips": (0.13, 0.11), "spine": (0.12, 0.09), "chest": (0.14, 0.10), "neck": 0.05, "shoulder": 0.05, "elbow": 0.05, "wrist": 0.035, "hip": 0.06, "knee": 0.05, "ankle": 0.04, "toe": 0.03}
    M, P = parts()
    return J, R, M, P, H, {"Idle": bf.idle_keys, "Walk": bf.walk_keys, "Run": bf.run_keys, "Jump": bf.jump_keys, "Wave": bf.wave_keys, "Hit": bf.hit_keys, "Foxfire": bf.cast_keys, "Combo2": bf.sleeve_keys, "Combo3": bf.bloom_keys, "Seal": seal_keys}
