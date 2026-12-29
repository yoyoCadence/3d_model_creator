"""珠冠蟹王 Pearl-Crowned King Crab, who leads the guards of the drowned palace (build_monsters.py --char crab_elite).

The same bones as 螺甲蟹衛 (build_crab.py), but this one has been at court. Its conch is white and gold and grew thorns; the crown of a drowned queen
sits over the door of it, strings of pearls follow its seam up to the one at the point that lights the hall; on its shield is the palace's own
shell, in gold. And it has learnt to spin.
"""
from __future__ import annotations

import math

import numpy as np

import beast_parts as be
import build_character as bc
import build_crab as cr
import forge_parts as fp
import ink_parts as ip
import monster_parts as mo
import sdf
from beast_parts import turn_matrix, unit
from build_crab import A, Z

LOOK = dict(skin="#3E2C96", deep="#170F48", light="#8468D8", belly="#E6CDBE", joint="#B87A8C", knob="#F2C65A", tip="#C8922E", mark="#58E0E6", mark_glow=0.30,
            shell="#F6EBDD", flame="#E2A878", flame2="#B87848", spire="#F6D3D6", algae=("#E9C98A", "#F6E3B8"), eye=("#8FF6FF", "#1FB4D8"), gold="#E8B347", patina=("#3E7A68", 0.12), sash="#D01C50", wood="#241A4A")


def mats():
    M = cr.mats(**LOOK)
    p = mo.Paint(M["conch"])                                  # the thorns are gold to the root; the winding shimmers
    p.lay(p.mul(p.step(p.add(p.attr("thorn"), p.mul(p.noise(20, 3), 0.25)), 0.50, 0.85), 0.95), "#E9AE3C", 0.26)
    p.lay(p.mul(p.step(p.attr("thorn"), 0.95, 1.10), 0.8), "#FFE6A0")
    k = p.math("SINE", p.add(p.mul(p.attr("turn"), 2.2), p.mul(p.noise(2.4, 3), 9.0)))
    p.lay(p.mul(p.step(k, 0.0, 0.9), 0.22), "#D9B6EC", 0.24)
    p.lay(p.mul(p.step(k, 0.0, -0.9), 0.20), "#A9E3DC", 0.24)
    p = mo.Paint(M["pearl"])
    p.lay(p.mul(p.step(p.noise(4, 3), 0.42, 0.62), 0.35), "#E6C4E4")
    p = mo.Paint(M["gold"])                                   # (kept bright by those who wait on it)
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(22, 3), 0.4)), 0.65, 1.0), 0.6), "#FFE9AE")
    p = mo.Paint(M["coral"])
    p.lay(0.75, "#B3122E")
    return M


def crown(M, S):
    """On the winding above the door: a band, seven points with a pearl on each, the middle one a shell with the great pearl in it."""
    import build_kraken as bk
    out, mid, g = [], -2 * math.pi + math.pi / 2 - 0.06, 0.02
    on_ = lambda a, up=0.0, off=0.010: S.lift(mid + a, g + up, off)                                                       # noqa: E731
    n = ip.fewer(40, 18)
    for up, r in ((-0.10, 0.0125), (0.16, 0.0095)):
        out.append((fp.rope("band", [on_(a, up)[0] for a in np.linspace(-1.25, 1.25, n)], r, M["gold"], sides=7), "conch"))
    rows = []
    for up in np.linspace(-0.10, 0.16, 4):
        rows.append([tuple(on_(a, up, 0.007)[0]) for a in np.linspace(-1.25, 1.25, n)])
    o = ip.grid_mesh("plate", rows, M["gold"])
    if np.mean([p.normal @ bc.Vector(tuple(unit(A(*p.center) - S.O - S.D * ((A(*p.center) - S.O) @ S.D)))) for p in o.data.polygons]) < 0:
        o.data.flip_normals()
    o["cloth"] = True
    out.append((o, "conch"))
    for i in range(-5, 6):                                    # little pearls along it
        if i:
            p, w = on_(0.215 * i, 0.03, 0.012)
            out.append((bc.ellipsoid("bead", tuple(p), (0.0125,) * 3, M["pearl"], 9, 7), "conch"))
    for i in (-3, -2, -1, 1, 2, 3):                           # the points: they stand off the shell and curve back to it
        a = 0.36 * i
        p, w = on_(a, 0.17)
        up = unit(S.D + w * 0.62)
        L = [0, 0.185, 0.150, 0.115][abs(i)]
        q = p + up * L + w * 0.012
        out.append((mo.blade("point", [p, p + up * L * 0.5 + w * 0.014, q], [0.026, 0.017, 0.004], [0.008, 0.007, 0.003], tuple(w), M["gold"], n=7), "conch"))
        out.append((bc.ellipsoid("bead", tuple(q + up * 0.012), (0.020 - 0.002 * abs(i),) * 3, M["pearl"], 11, 8), "conch"))
        b, w = on_(a + (0.18 if i < 0 else -0.18), 0.17)
        out.append((fp.rope("curl", ip.smooth([tuple(b), tuple(b + (S.D + w * 0.5) * 0.045), tuple(b + (S.D + w * 0.7) * 0.070)], 4), [0.008, 0.007, 0.006, 0.004, 0.002], M["gold"], sides=5), "conch"))
    p, w = on_(0.0, 0.10)
    up = unit(S.D + w * 0.40)
    out.append((bk.scallop(M, p + w * 0.004, up, w, 0.215), "conch"))
    out.append((bc.ellipsoid("great", tuple(p + up * 0.075 + w * 0.052), (0.052,) * 3, M["pearl"], 20, 14), "conch"))
    return out


def pearls(M, S):
    """A string that follows the seam up, and the light at the point."""
    out, t, near = [], -2.35, None
    spare = lambda t: -2 * math.pi - 1.7 < t < -2 * math.pi + math.pi / 2 + 1.35                                          # noqa: E731
    while t > -4.4 * 2 * math.pi:
        s = math.exp(S.K * t)
        p, w = S.lift(t, 1.28, 0.0)
        r = 0.0205 * s ** 0.75
        if near is None or np.linalg.norm(p - near) > 2.02 * r:
            near = p
            out.append((bc.ellipsoid("string", tuple(p + w * r * 0.55), (r,) * 3, M["pearl"], 9 if r > 0.012 else 7, 7 if r > 0.012 else 5), "conch"))
        t -= 0.02
    tip = S.O - S.D * 0.075
    out.append((bc.ellipsoid("great", tuple(tip + S.D * 0.130), (0.062,) * 3, M["lamp"], 18, 12), "conch"))
    e1 = unit(np.cross(S.D, Z))
    e2 = np.cross(S.D, e1)
    for i in range(5):                                        # held in a claw of gold
        d = e1 * math.cos(1.2566 * i) + e2 * math.sin(1.2566 * i)
        out.append((fp.rope("claw", ip.smooth([tuple(tip + d * 0.040 - S.D * 0.02), tuple(tip + d * 0.058 + S.D * 0.055), tuple(tip + d * 0.074 + S.D * 0.115), tuple(tip + d * 0.052 + S.D * 0.180)], 7), np.linspace(0.013, 0.004, 8), M["gold"], sides=6), "conch"))
    out.append((fp.rope("ring", [tip + (e1 * math.cos(a) + e2 * math.sin(a)) * 0.048 - S.D * 0.012 for a in np.linspace(0, 2 * math.pi, 15)[:-1]], 0.013, M["gold"], closed=True, sides=6), "conch"))
    return out


def boss(M):
    """The palace's shell in gold on the shield, a ring round it."""
    import build_kraken as bk
    c = cr.RWR + A(-0.126, -0.215, -0.010)
    out_, up = A(-1, 0, 0), Z
    o = bk.scallop(M, c - Z * 0.095 + out_ * 0.002, up, out_, 0.180)
    parts = [(o, "hand.R"), (bc.ellipsoid("great", tuple(c - Z * 0.055 + out_ * 0.040), (0.030,) * 3, M["pearl"], 16, 11), "hand.R")]
    palm, _ = cr.claw_field(cr.RWR, 1.0, True)
    P = np.array([c + A(-0.02, math.sin(a) * 0.142, math.cos(a) * 0.150 + 0.004) for a in np.linspace(0, 2 * math.pi, 41)[:-1]])
    f = fp.rope("ring", sdf.snap(palm, P, 0.009, steps=12, most=0.08), 0.0115, M["gold"], closed=True, sides=7)
    return parts + [(f, "hand.R")]


def ribbons(M, S):
    """Red silk from under the crown, down either side of the door."""
    out = []
    for q, a in ((-1, -1.28), (1, 1.28)):
        p, w = S.lift(-2 * math.pi + math.pi / 2 - 0.06 + a, 0.02, 0.012)
        for j, (o, L) in enumerate(((0.0, 0.40), (0.035, 0.30))):
            nm = f"scarfSilk{'AB'[q > 0]}{j}"
            side = unit(np.cross(w, Z))
            r = p + side * o * q
            P = [r, r + w * 0.045 - Z * L * 0.25, r + w * 0.05 - Z * L * 0.6, r + w * 0.045 - Z * L]
            bc.spring(nm, [tuple(v) for v in P], "conch")
            out.append((mo.blade("silk", P, [0.008, 0.021, 0.024, 0.027, 0.020], [0.003, 0.003, 0.003, 0.002, 0.0015], tuple(w), M["sash"], n=9), "spring:" + nm))
        out.append((bc.ellipsoid("bead", tuple(p + w * 0.012), (0.022,) * 3, M["gold"], 12, 8), "conch"))
    return out


# ---- the spin ------------------------------------------------------------------------------------------------------------------------------------------------
S0 = cr.Conch(growth=1.70, knobs=8, spikes=0.155, wide=0.290, seed=6)
LEAN = (math.degrees(math.atan2(S0.D[1], S0.D[2])), math.degrees(math.atan2(-S0.D[0], math.hypot(S0.D[1], S0.D[2]))))          # what stands its axis up straight
FLOOR = np.array([S0.at(t, g, 1.05) for t in np.linspace(-6.4, 0, 60) for g in np.linspace(-math.pi, math.pi, 24)]) - cr.HIP
AXLE = S0.O - cr.HIP


@bc.hit(26)
def spin_keys(arm):
    """Indoors, up on its lip, and round and round (from 26 to 86 the game drives it over the ground); it runs down, falls back and comes out giddy."""
    def top(turn, up, tilt=1.0):
        B = turn_matrix(LEAN[0] * tilt, LEAN[1] * tilt, turn)
        axle = B @ AXLE
        return dict(hip=(-axle[0] * tilt, -axle[1] * tilt - cr.HIP[1] * tilt, -(cr.HIP[2] + (FLOOR @ B.T)[:, 2].min()) + up), pel=(LEAN[0] * tilt, LEAN[1] * tilt, turn))
    inside = {**cr.INDOORS, "la": (-80, 26, -20), "sh": (0, 0, 0)}
    keys, a = [(1, {}), (7, dict(hip=(0, 0.05, -0.10), pel=(5, 0, 14), ey=(-20, 0, 0), sh=(-6, 0, 0))), (13, {**inside, **top(26, 0.12, 0.5)}), (17, {**inside, **top(34, 0.045)})], 34.0
    f, w = 17, 0.0
    while f < 98:                                             # (a key every frame: a third of a circle between two)
        f += 1
        w = min(38.0, w + 5.0) if f < 88 else max(0.0, w - 4.2)
        a -= w
        keys.append((f, {**inside, **top(a, 0.055 + 0.012 * math.sin(f * 1.1))}))
    end = -360.0 * round(-a / 360.0)
    reel = dict(hip=(0.03, 0.10, -0.13), pel=(-6, 5, end - 6), ch=(-3, 0, -2), hd=(4, 0, 8), sh=(0, 6, 0), ey=(-14, 6, 24), jw=16, rw=(-0.52, -0.34, 0.52), ra=(-22, -22, 0), rc=18, la=(44, -4, -72), **cr.feet(0, 0, 0.08))
    keys += [(f + 6, {**inside, **top(end + 4, 0.0, 0.45)}), (f + 16, reel), (f + 22, {**reel, "hip": (-0.02, 0.10, -0.12), "pel": (-4, -4, end - 4), "ey": (4, 6, -20)})]
    be.film(arm, cr.STAND, keys, cr.solve, 1)


def recipe_crab_elite():
    bc.STYLE["origin"] = True
    J, M, S = cr.rig(S0), mats(), S0
    P = cr.crab(M)
    H_ = cr.house(M, S, 11500)
    Q = sdf.points(H_[0][0])
    near = np.min([c(Q) for c in S.spikes], axis=0)
    mo.note(H_[0][0], "thorn", np.clip(1.15 - near / 0.030, 0, 1.2))
    P += H_ + cr.trident(M, king=True) + cr.rim(M, S, 0.021, 11) + cr.crust(M, S, 23, 6, weed=False) + crown(M, S) + pearls(M, S) + boss(M) + ribbons(M, S)
    return J, cr.R, M, P, cr.H, {**cr.MOVES, "Spin": spin_keys}
