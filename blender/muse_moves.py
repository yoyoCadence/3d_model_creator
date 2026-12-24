"""Moves for the two figures on the Muse base (1 m tall, the 19 usual bones): 時崎狂三 with a flintlock, 霜月璃音 with a staff.

Everything is keyed as whole poses: where the hips are, which way the chest turns, where the feet stand (solved, so they do not slide) and where the hands
are. Her front is -Y, her left +X. Hands are given as the resting chest sees them, or in the world.

The figures bring their own Idle, Walk and Wave (from the Muse GLB, keyed in quaternions). key_rot() sets the body's bones to Euler angles, and one bone can
only have one mode: those clips then stood still from the hips down. All the body's clips are therefore written here, in one mode.
"""
from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Vector

import anime_parts as ap
import build_character as bc
import mecha_parts as mp
from build_character import key_loc, key_rot

STRIDE = {"Walk": 1.75, "Run": 2.48}                         # ground covered in a cycle, in leg lengths: LOCO in site/js/viewer.js


def joints(arm):
    B = arm.data.bones
    return {f"{j}.{s}": B[f"{b}.{s}"].head_local.copy() for j, b in (("hip", "thigh"), ("knee", "shin"), ("ankle", "foot"), ("wrist", "hand")) for s in "LR"}


def chest_frame(arm, f):
    bpy.context.scene.frame_set(f)
    return arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted()


def palm(arm, side, f, wrist, way, face, pole=(0.8, 0.5, -0.4), frame="chest"):
    """An open hand: the wrist there, the fingers that way, the palm toward `face`."""
    sx = 1 if side == "L" else -1
    wrist, way, face, pole = Vector(wrist), Vector(way), Vector(face), Vector((pole[0] * sx, pole[1], pole[2]))
    if frame:
        T = chest_frame(arm, f)
        way, face, pole, wrist = T @ way, T @ face, T @ pole, ap.on(arm, frame, f, wrist)
    b = arm.data.bones[f"hand.{side}"]
    M = b.matrix_local.to_3x3()
    inward = M.col[2] if M.col[2].x * sx < 0 else -M.col[2]
    ap.reach(arm, side, f, wrist, b.head_local, pole)
    ap.turn(arm, f"hand.{side}", f, ap.frame_of(way, face) @ ap.frame_of(M.col[1], inward).inverted())


HELD = {}                                                    # "frame": the pistol in the space of the hand's bone (staff.fist)


def gun(arm, f, point, way, top, pole=(-0.8, 0.3, -0.7), frame="chest"):
    """The flintlock in her right hand: the grip at `point`, the barrel along `way`, its sights toward `top`."""
    b = arm.data.bones["hand.R"]
    M = b.matrix_local @ HELD["frame"]
    mp.level(arm, "R", (b.head_local.copy(), M.translation, M.to_3x3().col[1], M.to_3x3().col[2]), f, point, way, top, pole, frame)


def pose(arm, f, turn=0.0, lean=0.0, drop=0.0, fwd=0.0, side=0.0, tilt=0.0, L=(0, 0, 0), R=(0, 0, 0), apart=0.0, look=0.0, nod=0.0, hips=0.35):
    """turn: the chest's, degrees to her left (`hips` of it in the hips); tilt: the hips' (+: her left one drops), taken back by the spine; the head keeps looking
    ahead but for `look` (to her left) and `nod`. L, R: each foot (back, up, degrees the heel is raised)."""
    P = arm.pose.bones
    key_rot(P["hips"], f, y=hips * turn, z=-tilt)
    mp.stand(arm, joints(arm), f, drop=drop, fwd=-fwd, feet={"L": L, "R": R}, apart=apart)
    key_loc(P["hips"], f, (side, -drop, -fwd))
    rest = 1 - hips
    key_rot(P["spine"], f, x=0.45 * lean, y=0.45 * rest * turn, z=0.7 * tilt)
    key_rot(P["chest"], f, x=0.55 * lean, y=0.55 * rest * turn, z=0.5 * tilt)
    key_rot(P["neck"], f, x=-0.2 * lean, y=-0.3 * turn + 0.3 * look)
    key_rot(P["head"], f, x=-0.5 * lean + nod, y=-0.6 * turn + 0.7 * look, z=-0.35 * tilt)


def foot(u, stride, duty, lift, strike, push):
    """One foot through a cycle (u: 0..1, 0 = it lands): (back, up, heel) with the ball or the heel, whichever is down, moving with the ground."""
    a = 0.5 * duty * stride
    if u < duty:
        k = u / duty
        y, z = a * (2 * k - 1), 0.0
        p = -strike * max(0.0, 1 - k / 0.18) + push * max(0.0, (k - 0.55) / 0.45) ** 1.5
    else:
        k = (u - duty) / (1 - duty)
        e = k * k * (3 - 2 * k)
        y, z = a * (1 - 2 * e), lift * math.sin(math.pi * min(1.0, k * 1.08)) ** 1.3 if k < 0.92 else 0.0
        p = push * (1 - k) ** 1.2 * (1 + 1.6 * k) - strike * max(0.0, (k - 0.6) / 0.4)
    r = math.radians(max(p, 0.0))
    return y - (0.066 * math.sin(r) - 0.070 * (1 - math.cos(r))), z + 0.070 * math.sin(r) - 0.066 * (1 - math.cos(r)), p


def gait(arm, kind, hands, n, duty, lift, strike, push, drop, bob, lean, sway, tilt, turn, line):
    """hands(f, s, c): keys the arms; s runs 1 .. -1 with the left foot from front to back."""
    J = joints(arm)
    leg = (J["hip.L"] - J["ankle.L"]).length
    stride = STRIDE[kind] * leg
    for i in range(n + 1):
        u, f = i / n, i + 1
        fl, fr = foot(u % 1.0, stride, duty, lift, strike, push), foot((u + 0.5) % 1.0, stride, duty, lift, strike, push)
        s, c = math.cos(2 * math.pi * u), math.sin(2 * math.pi * u)             # (s: 1 as the left foot lands in front)
        up = bob * math.cos(4 * math.pi * (u - duty / 2))                      # highest over the standing foot
        k = math.sin(2 * math.pi * (u + 0.25 - duty / 2))                        # 1 when the weight is on the left foot
        pose(arm, f, turn=turn * s, lean=lean, drop=drop - up, side=sway * k, tilt=-tilt * k, L=fl, R=fr, apart=-line, hips=-0.45)
        hands(f, s, c)


# ---- 時崎狂三 ---------------------------------------------------------------------------------------------------------------------------------------------
UP = ((-0.158, -0.100, 0.792), (0.10, -0.12, 1.0), (0.25, 1.0, 0.0))             # the gun at rest: muzzle up beside her shoulder
SKIRT = ((0.196, -0.030, 0.592), (0.42, -0.25, -0.87), (-0.35, -0.10, -0.93))       # her left hand held out over the skirt
BACK = ((0.196, 0.075, 0.630), (0.62, 0.42, -0.66), (-0.45, 0.10, -0.88))         # ... and out behind her
STAND = dict(turn=-10, tilt=3.5, side=0.012, drop=0.004, L=(0.010, 0, 0), R=(-0.050, 0, 0), look=4)


def k_idle(arm):
    """Weight on one hip, the pistol up beside her cheek; she breathes, and her head tips a little."""
    for f, b, h in ((1, 0.0, 0.0), (19, 0.8, 0.4), (37, 1.0, 1.0), (55, 0.3, 0.7), (73, 0.0, 0.0)):
        pose(arm, f, **{**STAND, "drop": 0.004 + 0.0025 * b, "tilt": 3.5 + 0.5 * b}, lean=-1.4 * b, nod=1.0 * b - 1.0 * h)
        key_rot(arm.pose.bones["head"], f, x=0.8 * b - 1.2 * h, y=8.0 + 2.5 * h, z=-1.2 - 3.0 * h)
        p = Vector(UP[0]) + Vector((0, 0, 0.004 * b))
        gun(arm, f, p, UP[1], UP[2])
        palm(arm, "L", f, Vector(SKIRT[0]) + Vector((0.003 * b, 0, 0.004 * b)), SKIRT[1], SKIRT[2])


def k_walk(arm):
    """On a line, hips swinging; the gun goes along low, muzzle down."""
    def hands(f, s, c):
        gun(arm, f, (-0.205, -0.030 + 0.045 * s, 0.560 + 0.010 * abs(s)), (-0.10, -0.42 - 0.25 * s, -0.88), (0.15, -0.9, 0.45), pole=(-0.6, 0.9, -0.2))
        palm(arm, "L", f, (0.200, 0.010 - 0.075 * s, 0.582 + 0.012 * abs(s)), (0.45, -0.20 - 0.45 * s, -0.84), (-0.40, -0.10, -0.90), pole=(0.6, 0.9, -0.2))
    gait(arm, "Walk", hands, 24, duty=0.60, lift=0.040, strike=14, push=38, drop=0.018, bob=0.007, lean=1.0, sway=0.011, tilt=3.2, turn=-7.0, line=2.2)


def k_run(arm):
    """Leaning in, the gun kept ready at the shoulder, the other arm trailing."""
    def hands(f, s, c):
        gun(arm, f, (-0.150 - 0.008 * s, -0.115 + 0.020 * s, 0.735 + 0.008 * c), (0.08, -0.62, 0.78), (0.10, 0.78, 0.62))
        palm(arm, "L", f, (0.205, 0.075 - 0.060 * s, 0.655 - 0.016 * s), (0.55, 0.55 - 0.35 * s, -0.62), (-0.35, 0.10, -0.92), pole=(0.6, 0.7, 0.1))
    gait(arm, "Run", hands, 16, duty=0.36, lift=0.088, strike=4, push=54, drop=0.018, bob=0.014, lean=13, sway=0.005, tilt=2.0, turn=-10.0, line=1.8)


AIR = [(1, 0.0), (9, -0.17), (13, 0.10), (19, 0.55), (26, 0.05), (30, -0.17), (40, 0.0)]            # the hips of the shared jump, in leg lengths


def hop(arm, rows, hands, rest):
    """The shared jump's timing and heights with other limbs. rows: (lean, left foot, right foot) by key; the feet as they hang from the hips."""
    J = joints(arm)
    leg = bc._leg_len(arm)
    for (f, up), (lean, fl, fr) in zip(AIR, rows):
        if up <= 0 and f != 13:
            pose(arm, f, **{**rest, "drop": rest["drop"] - up * leg}, lean=lean)
        else:                                                # the feet are measured from the hips
            z = up * leg
            pose(arm, f, turn=rest["turn"] * 0.5, drop=-z, lean=lean, L=(fl[0], fl[1] + z, fl[2]), R=(fr[0], fr[1] + z, fr[2]))
        hands(f)
    del J


def k_jump(arm):
    """One knee up, the other leg long; the skirt hand goes up with her."""
    H = {1: (UP, SKIRT), 9: (((-0.170, -0.060, 0.700), (0.0, -0.5, 0.86), (0.1, 0.86, 0.5)), BACK), 13: (((-0.175, -0.120, 0.840), (0.05, -0.2, 1.0), (0.1, 1.0, 0.2)), ((0.250, 0.030, 0.760), (0.90, 0.10, 0.30), (0.10, -0.2, -0.95))),
         19: (((-0.195, -0.110, 0.880), (-0.10, -0.25, 0.97), (0.1, 0.97, 0.25)), ((0.278, 0.040, 0.835), (0.86, 0.10, 0.50), (0.35, -0.25, -0.90))), 26: (((-0.190, -0.110, 0.850), (0.0, -0.35, 0.94), (0.1, 0.94, 0.35)), ((0.285, 0.020, 0.800), (0.93, 0.0, 0.30), (0.20, -0.2, -0.95))),
         30: (((-0.180, -0.110, 0.740), (0.0, -0.55, 0.83), (0.1, 0.83, 0.55)), ((0.250, 0.030, 0.680), (0.85, 0.10, -0.30), (-0.20, 0.0, -0.95))), 40: (UP, SKIRT)}

    def hands(f):
        (p, w, t), (q, v, n) = H[f]
        gun(arm, f, p, w, t)
        palm(arm, "L", f, q, v, n, pole=(0.7, 0.6, -0.3))
    o = (0, 0, 0)
    hop(arm, [(0, o, o), (16, o, o), (-4, (0.02, 0.005, 40), (0.06, 0.02, 55)), (6, (-0.02, 0.140, 38), (0.17, 0.070, 66)), (4, (-0.03, 0.060, 32), (0.08, 0.030, 46)), (13, o, o), (0, o, o)], hands, STAND)


def wave(arm, rest, right):
    """Her left hand up beside her head, a small wave; the weight goes over to the other hip. right(f): the armed hand."""
    for f, k, w in ((1, 0, 0), (7, 1, 0), (12, 1, 1), (18, 1, -1), (24, 1, 1), (30, 1, -1), (35, 1, 0), (44, 0, 0)):
        a = {**rest}
        a.update(tilt=rest["tilt"] * (1 - 2 * k), side=rest["side"] * (1 - 2 * k), L=(rest["L"][0] - 0.040 * k, 0, 8 * k), R=(rest["R"][0] * (1 - k), 0, 0))
        pose(arm, f, **a, lean=-2 * k, nod=2 * k)
        right(f)
        q, v, n = SKIRT
        q1, v1, n1 = Vector((0.168 + 0.012 * w, -0.110, 0.868)), Vector((0.10 + 0.34 * w, -0.12, 1.0)), Vector((0.0, -1.0, -0.1))
        palm(arm, "L", f, Vector(q).lerp(q1, k), Vector(v).lerp(v1, k), Vector(n).lerp(n1, k), pole=(0.8, 0.1, -0.7))


def k_wave(arm):
    wave(arm, STAND, lambda f: gun(arm, f, *UP))


def flinch(arm, rest, right, left):
    """Struck: back over her heels, arms thrown up, and caught again."""
    for f, k in ((1, 0.0), (4, 1.0), (9, 0.75), (14, 0.35), (22, 0.0)):
        pose(arm, f, turn=rest["turn"] * (1 - k) + 14 * k, tilt=rest["tilt"] * (1 - k), side=rest["side"] * (1 - k), drop=rest["drop"] + 0.026 * k, fwd=-0.036 * k, lean=-24 * k, nod=-7 * k,
             L=(rest["L"][0] * (1 - k) - 0.045 * k, 0, -8 * k), R=(rest["R"][0] * (1 - k) + 0.085 * k, 0.010 * k, 14 * k))
        right(f, k)
        q, v, n = left
        palm(arm, "L", f, Vector(q).lerp(Vector((0.215, -0.135, 0.735)), k), Vector(v).lerp(Vector((0.35, -0.55, 0.75)), k), Vector(n).lerp(Vector((0.2, -0.8, -0.6)), k))


def k_hit(arm):
    flinch(arm, STAND, lambda f, k: gun(arm, f, *(Vector(a).lerp(Vector(b), k) for a, b in zip(UP, ((-0.215, -0.130, 0.770), (-0.45, -0.45, 0.80), (0.5, 0.6, 0.6))))), SKIRT)


AHEAD = (0.0, -1.0, 0.0)


@bc.hit(12)  # the shot leaves the muzzle: the game launches the bullet here
def k_pistol(arm):
    """Down from her shoulder to straight ahead in one swing, side on like a duellist; the kick throws the muzzle up, and it goes back where it was."""
    side = dict(L=(0.060, 0, 4), R=(-0.090, 0, 0))
    for f, body, g, l in ((1, STAND, UP, SKIRT),
                          (5, dict(turn=-16, lean=-2, tilt=2, drop=0.010, L=(0.03, 0, 0), R=(-0.055, 0, 0)), ((-0.165, -0.085, 0.845), (0.05, 0.12, 1.0), (0.2, 1.0, -0.1)), SKIRT),
                          (9, dict(turn=30, lean=3, drop=0.016, fwd=0.012, **side), ((-0.050, -0.268, 0.800), (0.02, -1.0, 0.10), (0, 0.1, 1), None), BACK),
                          (12, dict(turn=34, lean=3, drop=0.018, fwd=0.014, **side), ((-0.046, -0.276, 0.796), AHEAD, (0, 0, 1), None), BACK),
                          (14, dict(turn=30, lean=-3, drop=0.016, fwd=0.002, **side), ((-0.055, -0.240, 0.850), (0.0, -0.74, 0.67), (0, 0.67, 0.74), None), BACK),
                          (18, dict(turn=31, lean=1, drop=0.017, fwd=0.010, **side), ((-0.050, -0.264, 0.812), (0.0, -0.98, 0.18), (0, 0.18, 0.98), None), BACK),
                          (27, STAND, UP, SKIRT)):
        pose(arm, f, **body)
        gun(arm, f, *g[:3], frame=None if len(g) > 3 else "chest")
        palm(arm, "L", f, *l)


@bc.hit(13)  # the shot
def k_cross(arm):
    """Across from the other shoulder, the pistol laid over on its side; she steps through with it."""
    step = dict(L=(0.085, 0, 12), R=(-0.120, 0, 0))
    wide = ((0.255, 0.060, 0.735), (0.85, 0.35, 0.10), (0.15, 0.0, -1.0))
    for f, body, g, l in ((1, STAND, UP, SKIRT),
                          (5, dict(turn=20, lean=4, tilt=2, drop=0.018, L=(0.03, 0, 0), R=(-0.03, 0.012, 14)), ((-0.020, -0.150, 0.815), (0.62, -0.10, 0.78), (0.6, 0.7, -0.4)), SKIRT),
                          (8, dict(turn=26, lean=5, drop=0.024, fwd=0.010, L=(0.05, 0, 4), R=(-0.080, 0.018, 6)), ((0.010, -0.160, 0.820), (0.80, -0.25, 0.55), (0.3, 0.9, 0.0)), SKIRT),
                          (11, dict(turn=-18, lean=4, drop=0.030, fwd=0.030, **step), ((-0.140, -0.235, 0.775), (0.10, -1.0, 0.05), (-0.8, 0, 0.6), None), wide),
                          (13, dict(turn=-32, lean=3, drop=0.032, fwd=0.034, **step), ((-0.170, -0.236, 0.770), AHEAD, (-0.95, 0, 0.3), None), wide),
                          (15, dict(turn=-37, lean=-1, drop=0.030, fwd=0.022, **step), ((-0.200, -0.200, 0.795), (-0.42, -0.86, 0.28), (-0.85, 0.35, 0.4), None), wide),
                          (20, dict(turn=-33, lean=2, drop=0.026, fwd=0.026, **step), ((-0.180, -0.215, 0.772), (-0.10, -0.98, 0.10), (-0.9, 0.1, 0.4), None), wide),
                          (30, STAND, UP, SKIRT)):
        pose(arm, f, **body)
        gun(arm, f, *g[:3], frame=None if len(g) > 3 else "chest")
        palm(arm, "L", f, *l)


@bc.hit(20)  # the shot
def k_waltz(arm):
    """Finisher: once round on the ball of her foot with the skirt flying, down into a long lunge, and a shot that throws her arm over her head."""
    lunge = dict(L=(0.130, 0, 30), R=(-0.170, 0, 0))
    out = ((0.275, 0.020, 0.790), (0.95, 0.10, 0.25), (0.15, -0.1, -0.98))
    for f, body, g, l in ((1, STAND, UP, SKIRT),
                          (5, dict(turn=-24, lean=8, drop=0.040, L=(0.02, 0, 0), R=(-0.03, 0, 0)), ((-0.120, -0.130, 0.800), (0.12, -0.05, 1.0), (0.1, 1.0, 0.1)), ((0.090, -0.170, 0.765), (-0.55, -0.45, 0.70), (-0.5, 0.2, -0.8))),
                          (9, dict(turn=-32, lean=9, drop=0.050, L=(0.02, 0, 0), R=(-0.03, 0, 6)), ((-0.115, -0.130, 0.815), (0.12, -0.02, 1.0), (0.1, 1.0, 0.1)), ((0.085, -0.170, 0.780), (-0.55, -0.45, 0.70), (-0.5, 0.2, -0.8))),
                          (12, dict(turn=0, lean=-2, drop=-0.055, L=(0.0, 0.050, 45), R=(-0.05, 0.095, 40)), ((-0.255, -0.040, 0.790), (-0.90, -0.10, 0.42), (0.4, 0.1, 0.9)), out),
                          (15, dict(turn=10, lean=-2, drop=-0.060, L=(0.02, 0.055, 48), R=(-0.08, 0.090, 30)), ((-0.262, -0.050, 0.785), (-0.92, -0.20, 0.34), (0.3, 0.1, 0.95)), out),
                          (18, dict(turn=26, lean=8, drop=0.075, fwd=0.030, **lunge), ((-0.070, -0.255, 0.700), (-0.05, -1.0, 0.02), (0, 0, 1), None), BACK),
                          (20, dict(turn=32, lean=9, drop=0.088, fwd=0.036, **lunge), ((-0.046, -0.300, 0.700), AHEAD, (0, 0, 1), None), BACK),
                          (22, dict(turn=20, lean=-4, drop=0.080, fwd=0.010, **lunge), ((-0.110, -0.130, 0.915), (-0.08, -0.25, 0.96), (0, 0.96, 0.25), None), BACK),
                          (28, dict(turn=16, lean=0, drop=0.074, fwd=0.016, **lunge), ((-0.120, -0.120, 0.860), (0.0, -0.18, 0.98), (0, 0.98, 0.18), None), BACK),
                          (34, dict(turn=0, lean=1, tilt=2, drop=0.030, fwd=0.006, L=(0.05, 0, 6), R=(-0.08, 0, 0)), ((-0.150, -0.105, 0.810), (0.08, -0.14, 1.0), (0.2, 1.0, 0.0)), SKIRT),
                          (42, STAND, UP, SKIRT)):
        pose(arm, f, **body)
        gun(arm, f, *g[:3], frame=None if len(g) > 3 else "chest")
        palm(arm, "L", f, *l)
    bc.spin(arm, 9, 17, 1.0)


KURUMI = {"Idle": k_idle, "Walk": k_walk, "Run": k_run, "Jump": k_jump, "Wave": k_wave, "Hit": k_hit, "Pistol": k_pistol, "Combo2": k_cross, "Combo3": k_waltz}


# ---- 霜月璃音 (her right arm is solved onto the staff afterwards: rinne/staff.py) ------------------------------------------------------------------------------
EASY = ((0.172, -0.072, 0.592), (0.10, -0.42, -0.90), (-0.90, 0.10, -0.40))         # her left hand, loose before her
R_STAND = dict(turn=5, tilt=-3.0, side=-0.010, drop=0.004, L=(-0.042, 0, 0), R=(0.012, 0, 0), look=0)


def r_idle(arm):
    """Weight on her right leg beside the staff, the other knee loose; slow breaths, and now and then a look aside."""
    for f, b, h in ((1, 0.0, 0.0), (19, 0.8, 0.3), (37, 1.0, 1.0), (55, 0.3, 0.8), (73, 0.0, 0.0)):
        pose(arm, f, **{**R_STAND, "drop": 0.004 + 0.0022 * b, "tilt": -3.0 - 0.4 * b}, lean=-1.3 * b)
        key_rot(arm.pose.bones["head"], f, x=1.0 + 0.8 * b - 0.6 * h, y=-3.0 + 5.0 * h, z=1.0 + 1.8 * h)
        palm(arm, "L", f, Vector(EASY[0]) + Vector((0.002 * b, 0, 0.004 * b)), EASY[1], EASY[2])


def r_walk(arm):
    def hands(f, s, c):
        palm(arm, "L", f, (0.180, -0.020 - 0.065 * s, 0.578 + 0.012 * abs(s)), (0.16, -0.25 - 0.40 * s, -0.90), (-0.90, 0.10, -0.35), pole=(0.6, 0.9, -0.2))
    gait(arm, "Walk", hands, 24, duty=0.60, lift=0.036, strike=13, push=36, drop=0.018, bob=0.006, lean=1.5, sway=0.009, tilt=2.4, turn=-5.5, line=1.8)


def r_run(arm):
    def hands(f, s, c):
        palm(arm, "L", f, (0.190, 0.030 - 0.085 * s, 0.650 + 0.030 * s), (0.25, -0.20 - 0.60 * s, -0.55 + 0.55 * s), (-0.85, 0.15, -0.40), pole=(0.5, 0.9, 0.0))
    gait(arm, "Run", hands, 16, duty=0.36, lift=0.125, strike=4, push=50, drop=0.034, bob=0.015, lean=14, sway=0.005, tilt=1.8, turn=-9.0, line=1.6)


def r_jump(arm):
    H = {1: EASY, 9: ((0.185, 0.050, 0.610), (0.25, 0.45, -0.86), (-0.80, 0.0, -0.5)), 13: ((0.240, -0.030, 0.750), (0.80, -0.30, 0.20), (0.1, -0.3, -0.95)), 19: ((0.262, -0.030, 0.845), (0.80, -0.15, 0.55), (0.35, -0.35, -0.86)),
         26: ((0.270, -0.030, 0.800), (0.90, -0.10, 0.25), (0.2, -0.3, -0.93)), 30: ((0.235, -0.040, 0.680), (0.70, -0.40, -0.40), (-0.3, -0.2, -0.93)), 40: EASY}
    o = (0, 0, 0)
    hop(arm, [(0, o, o), (15, o, o), (-4, (0.03, 0.005, 44), (0.05, 0.02, 52)), (5, (-0.08, 0.170, 26), (0.13, 0.060, 60)), (4, (-0.05, 0.060, 30), (0.07, 0.030, 44)), (12, o, o), (0, o, o)],
        lambda f: palm(arm, "L", f, *H[f], pole=(0.7, 0.6, -0.3)), R_STAND)


def r_wave(arm):
    for f, k, w in ((1, 0, 0), (7, 1, 0), (12, 1, 1), (18, 1, -1), (24, 1, 1), (30, 1, -1), (35, 1, 0), (44, 0, 0)):
        pose(arm, f, **{**R_STAND, "turn": 5 - 7 * k}, lean=-1.5 * k)
        key_rot(arm.pose.bones["head"], f, x=1.0 + 2.0 * k, y=-3.0 + 5.0 * k, z=1.0 - 5.0 * k)
        q1, v1, n1 = Vector((0.166 + 0.010 * w, -0.112, 0.856)), Vector((0.08 + 0.30 * w, -0.12, 1.0)), Vector((0.0, -1.0, -0.1))
        palm(arm, "L", f, *(Vector(a).lerp(b, k) for a, b in zip(EASY, (q1, v1, n1))), pole=(0.8, 0.1, -0.7))


def r_hit(arm):
    flinch(arm, R_STAND, lambda f, k: None, EASY)


PUSH = ((0.070, -0.232, 0.800), (0.15, -0.35, 0.93), (0.0, -1.0, -0.25))          # the palm held out at the target


@bc.hit(12)  # the bolt leaves the crescent
def r_frost(arm):
    """The staff raised beside her head and swung out at the target, the free palm after it, a step of weight into the cast."""
    step = dict(L=(-0.110, 0, 0), R=(0.085, 0, 16))
    for f, body, l in ((1, R_STAND, EASY),
                       (6, dict(turn=-12, lean=-3, drop=0.012, L=(-0.05, 0, 0), R=(0.03, 0, 0)), ((0.140, -0.165, 0.720), (-0.10, -0.75, 0.55), (-0.3, -0.3, -0.9))),
                       (9, dict(turn=-2, lean=2, drop=0.018, fwd=0.012, **step), ((0.105, -0.205, 0.770), (0.05, -0.65, 0.75), (-0.1, -0.7, -0.7))),
                       (12, dict(turn=14, lean=6, drop=0.026, fwd=0.030, **step), PUSH),
                       (15, dict(turn=14, lean=5, drop=0.026, fwd=0.028, **step), PUSH),
                       (20, dict(turn=8, lean=2, drop=0.016, fwd=0.014, L=(-0.08, 0, 0), R=(0.05, 0, 8)), ((0.130, -0.180, 0.720), (0.15, -0.70, 0.40), (-0.3, -0.6, -0.7))),
                       (28, R_STAND, EASY)):
        pose(arm, f, **body)
        palm(arm, "L", f, *l)


@bc.hit(13)  # the crescent goes by in front
def r_crescent(arm):
    """The staff swept round from her left, frost flying off the moon."""
    step = dict(L=(0.080, 0, 14), R=(-0.110, 0, 0))
    wide = ((0.250, 0.040, 0.745), (0.86, 0.25, 0.25), (0.2, -0.3, -0.93))
    for f, body, l in ((1, R_STAND, EASY),
                       (5, dict(turn=20, lean=2, drop=0.016, L=(0.02, 0, 0), R=(-0.02, 0.012, 14)), ((0.215, 0.030, 0.660), (0.60, 0.20, -0.75), (-0.5, 0.0, -0.8))),
                       (8, dict(turn=34, lean=2, drop=0.024, L=(0.04, 0, 0), R=(-0.04, 0.016, 10)), ((0.230, 0.050, 0.690), (0.75, 0.30, -0.50), (-0.3, 0.0, -0.9))),
                       (11, dict(turn=6, lean=5, drop=0.030, fwd=0.024, **step), wide),
                       (13, dict(turn=-18, lean=6, drop=0.032, fwd=0.032, **step), wide),
                       (16, dict(turn=-36, lean=3, drop=0.028, fwd=0.028, **step), wide),
                       (21, dict(turn=-30, lean=2, drop=0.022, fwd=0.022, **step), ((0.235, 0.010, 0.715), (0.80, 0.05, 0.05), (0.0, -0.3, -0.95))),
                       (31, R_STAND, EASY)):
        pose(arm, f, **body)
        palm(arm, "L", f, *l)


@bc.hit(20)  # the crescent comes down
def r_moonfall(arm):
    """Finisher: the moon held high, a leap, and she brings it down on the ground before her."""
    land = dict(L=(-0.170, 0, 0), R=(0.140, 0, 34))
    for f, body, l in ((1, R_STAND, EASY),
                       (5, dict(turn=-8, lean=8, drop=0.036, L=(-0.02, 0, 0), R=(0.02, 0, 0)), ((0.150, -0.150, 0.700), (0.0, -0.75, 0.40), (-0.5, -0.1, -0.85))),
                       (9, dict(turn=-18, lean=-5, drop=0.026, L=(-0.04, 0, 0), R=(0.03, 0, 0)), ((0.200, -0.150, 0.800), (0.35, -0.55, 0.75), (0.1, -0.8, -0.6))),
                       (13, dict(turn=-20, lean=-10, drop=-0.100, L=(-0.05, 0.150, 30), R=(0.09, 0.120, 56)), ((0.235, -0.120, 0.845), (0.55, -0.40, 0.74), (0.2, -0.75, -0.6))),
                       (16, dict(turn=-16, lean=-10, drop=-0.140, L=(-0.08, 0.200, 24), R=(0.12, 0.170, 60)), ((0.240, -0.110, 0.850), (0.60, -0.35, 0.74), (0.2, -0.75, -0.6))),
                       (18, dict(turn=2, lean=8, drop=-0.060, fwd=0.020, L=(-0.14, 0.080, 6), R=(0.13, 0.095, 50)), ((0.240, 0.000, 0.760), (0.80, 0.20, 0.20), (0.0, -0.2, -0.97))),
                       (20, dict(turn=16, lean=20, drop=0.078, fwd=0.044, **land), ((0.215, 0.090, 0.700), (0.60, 0.65, -0.30), (-0.3, 0.3, -0.9))),
                       (22, dict(turn=18, lean=23, drop=0.092, fwd=0.048, **land), ((0.210, 0.100, 0.700), (0.55, 0.70, -0.25), (-0.3, 0.3, -0.9))),
                       (28, dict(turn=17, lean=21, drop=0.088, fwd=0.046, **land), ((0.210, 0.095, 0.695), (0.55, 0.68, -0.30), (-0.3, 0.3, -0.9))),
                       (34, dict(turn=6, lean=7, drop=0.034, fwd=0.016, L=(-0.10, 0, 0), R=(0.06, 0, 12)), ((0.190, -0.010, 0.620), (0.30, -0.10, -0.90), (-0.8, 0.1, -0.5))),
                       (43, R_STAND, EASY)):
        pose(arm, f, **body)
        palm(arm, "L", f, *l)


RINNE = {"Idle": r_idle, "Walk": r_walk, "Run": r_run, "Jump": r_jump, "Wave": r_wave, "Hit": r_hit, "Frost": r_frost, "Combo2": r_crescent, "Combo3": r_moonfall}
