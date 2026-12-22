"""Ink-wash wuxia style (水墨武俠) - original character 「墨白」 Mo Bai, a wandering swordsman.

Modelled in an ink palette (paper white, wash greys, ink black, one red accent) so it reads even in PBR;
the full look comes from the real-time ink shader (site/js/viewer.js, setShading('ink')): luminance ->
three ink tones, red accents preserved, paper grain, thick brush outlines on a paper background.

Details: topknot + jade hairpin, long high ponytail with white ribbons, framing locks, ink-stroke face
(sharp rising brows, almond eyes), cross-collar robe, wide sleeves drooping under gravity, long robe with a
front slit and folds, black sash with long tails and a red seal, cloth boots, bamboo hat slung on the back,
jian (straight sword) with red tassel, scabbard, long flowing scarf. Idle + Slash clips, Blink morph.

Usage: blender -b --factory-startup -P blender/build_ink.py -- --char mobai --out assets/models/ink/mobai.glb
"""
from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_character as bc  # noqa: E402
import build_chibi  # noqa: E402,F401
import ink_brush  # noqa: E402
import ink_parts as ip  # noqa: E402
from build_anime import anime_head, face_y, hair_cap, ribbon, strand  # noqa: E402
from build_character import (build_body, cyl_between, ellipsoid, idle_keys, key_loc, key_rot, make_mat,  # noqa: E402
                             mirror_joints, rounded_box, set_mat, shade, solidify, subsurf, tag_blink, torus)

bc.STYLE.update(gradient=(0.95, 1.03), ao_in_albedo=0.25, normal_map=False, coat=0.0)


def cone_point(a, z, z_top, z_bot, r_top, r_bot, folds=9, amp=0.016, yscale=0.85, off=0.0):
    """The point of a robe_cone's cloth at angle a and height z, `off` outside it (ribbons lying on a skirt)."""
    k = min(1.0, max(0.0, (z_top - z) / (z_top - z_bot)))
    r = (r_top + (r_bot - r_top) * k) * (1 + amp * 6 * math.sin(a * folds + 0.7) * k ** 1.5) + off
    return Vector((r * math.cos(a), r * math.sin(a) * yscale, z))


def smooth_path(pts, n):
    """n + 1 points evenly along a Catmull-Rom curve through pts (three-point ribbons bend like cardboard)."""
    P = [Vector(p) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for s in range(16):
            t = s / 16
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    L = [0.0]
    for p, q in zip(out, out[1:]):
        L.append(L[-1] + (q - p).length)
    res, j = [], 0
    for i in range(n + 1):
        s = L[-1] * i / n
        while j < len(L) - 2 and L[j + 1] < s:
            j += 1
        res.append(out[j].lerp(out[j + 1], min(1.0, max(0.0, (s - L[j]) / max(1e-9, L[j + 1] - L[j])))))
    return res


def robe_cone(name, z_top, z_bot, r_top, r_bot, mat, rim, slit=None, folds=9, amp=0.016, seg=64, yscale=0.85, slit_deg=None, fold_z=None, hidden=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=seg, radius1=r_bot, radius2=r_top, depth=z_top - z_bot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, (z_top + z_bot) / 2))
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4], cuts=6)
    if slit:  # (half width, y sign) open slit down the front/back
        hw, ys = slit
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) < hw and
                                   f.calc_center_median().y * ys > 0 and f.calc_center_median().z < z_top - 0.12], context="FACES")
    def off(f):  # degrees from the front
        c = f.calc_center_median()
        return abs(math.degrees(math.atan2(c.x, -c.y)))
    if hidden:  # (degrees from the front, height): beyond and above these another layer covers it - no cloth to poke through
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if off(f) > hidden[0] and f.calc_center_median().z > hidden[1]], context="FACES")
    if slit_deg:  # front opening along the cone's own columns: straight edges (the test above leaves steps)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if off(f) < slit_deg and f.calc_center_median().z < z_top - 0.12], context="FACES")
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x)
        k = min(1.0, max(0.0, (z_top - v.co.z) / (z_top - (z_bot if fold_z is None else fold_z))))  # (fold_z: a shorter layer over a longer one)
        r = 1 + amp * 6 * math.sin(a * folds + 0.7) * k ** 1.5  # deepening folds toward the hem
        v.co.x *= r
        v.co.y *= r * yscale
        v.co.z += 0.01 * math.cos(a * folds) * k ** 2
    obj = bc.mesh_from_bmesh(name, bm)
    set_mat(obj, mat, [rim])
    solidify(obj, 0.008, rim_mat_offset=1)
    subsurf(obj, 1)
    bc.apply_modifiers(obj)
    shade(obj, True, 180)
    return obj


def wide_sleeve(name, sh, wr, mat, rim, r1=0.065, r2=0.17, droop=0.16):
    sh, wr = Vector(sh), Vector(wr)
    d = (wr - sh)
    end = wr + d.normalized() * 0.08
    obj = cyl_between(name, sh.lerp(wr, 0.15), end, r1, r2, mat, 32, cap=False)
    axis = (end - sh).normalized()
    L = (end - sh).length
    for v in obj.data.vertices:  # the underside of a wide sleeve hangs down
        t = max(0.0, (v.co - sh).dot(axis) / L)
        foot = sh + axis * (v.co - sh).dot(axis)
        below = (v.co - foot).z < 0
        if below:
            v.co.z -= droop * t ** 2
    bm = bmesh.new(); bm.from_mesh(obj.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1)
    bm.to_mesh(obj.data); bm.free()
    obj.data.materials.append(rim)
    solidify(obj, 0.007, rim_mat_offset=1)
    subsurf(obj, 1)
    bc.apply_modifiers(obj)
    shade(obj, True, 180)
    return obj


def comb_from_parting(hc, hr, sx, n=6, width=0.013, start=56.0, low=24.0):
    """Hair combed from the centre parting round the temple to behind the ear, lying on the head: n strands a side."""
    out = []
    for k in range(n):
        path = []
        for t in range(9):
            u = t / 8
            az = math.radians(3 + 99 * u ** 0.9) * sx                        # from the front towards the side
            el = math.radians(start + 5.5 * k - (start + low - 8 * k) * u ** 1.7)         # and down
            s = 1.10 + 0.012 * math.sin(math.pi * u)
            p = hc + Vector((hr[0] * s * math.sin(az) * math.cos(el), -hr[1] * s * math.cos(az) * math.cos(el), hr[2] * s * math.sin(el)))
            path.append((*p, width * (1 - 0.6 * u ** 3)))
        out.append(path)
    return out


def recipe_mobai():
    H = 1.85
    J = mirror_joints({
        "hips": (0, 0, 0.98), "spine": (0, 0, 1.12), "chest": (0, 0, 1.3),
        "neck": (0, 0, 1.47), "head": (0, 0, 1.51), "head_top": (0, 0, 1.8),
        "shoulder.L": (0.165, 0, 1.42), "elbow.L": (0.35, 0.01, 1.18),
        "wrist.L": (0.47, -0.02, 0.95), "hand_end.L": (0.51, -0.035, 0.87),
        "hip.L": (0.09, 0, 0.93), "knee.L": (0.1, -0.015, 0.52),
        "ankle.L": (0.105, 0.015, 0.09), "toe.L": (0.105, -0.12, 0.03),
    })
    R = {"hips": (0.13, 0.1), "spine": (0.112, 0.085), "chest": (0.14, 0.1), "neck": 0.045,
         "shoulder": 0.05, "elbow": 0.04, "wrist": 0.032, "hip": 0.08, "knee": 0.055,
         "ankle": 0.04, "toe": 0.035}
    M = dict(
        skin=make_mat("skin", "#EEDAC6", 0.6, noise=0.02, height=H),
        white=make_mat("white", "#F2EFE8", 0.75, noise=0.04, noise_scale=8, height=H),
        grey=make_mat("grey", "#D3CFC6", 0.75, noise=0.05, noise_scale=8, height=H),
        wash=make_mat("wash", "#8F8B84", 0.7, noise=0.05, height=H),
        dark=make_mat("dark", "#2A2A2C", 0.6, noise=0.04, height=H),
        ink=make_mat("ink", "#141416", 0.5, noise=0.03, height=H),
        red=make_mat("red", "#B8322A", 0.5, noise=0.03, height=H),
        jade=make_mat("jade", "#7FB59A", 0.25, noise=0.03, height=H),
        straw=make_mat("straw", "#CDB98D", 0.8, noise=0.12, noise_scale=40, height=H),
        steel=make_mat("steel", "#BCC5CF", 0.25, 0.9, noise=0.03, edge=0.3, height=H),
        bronze=make_mat("bronze", "#8A6A3A", 0.4, 0.8, noise=0.05, edge=0.25, height=H),
        lip=make_mat("lip", "#B57A6E", 0.5, noise=0.0, height=H),
    )
    parts = [(build_body(J, R, M["white"]), None)]
    hc, hr = Vector((0, -0.005, 1.6)), (0.093, 0.104, 0.122)
    parts.append((anime_head(hc, hr, M["skin"]), "head"))
    # --- ink-stroke face
    for sx, side in ((-1, "R"), (1, "L")):
        x, dz = 0.04 * sx, -0.006
        c = Vector((x, face_y(hc, hr, x, dz) + 0.001, hc.z + dz))
        parts.append((tag_blink(ellipsoid(f"eye.{side}", c, (0.02, 0.003, 0.0075), M["ink"], 16, 8, rot=(0, -0.12 * sx, 0.3 * sx)),
                                side, hc.z + dz), "head"))
        lid = []
        for i in range(6):
            u = -1 + 2 * i / 5
            px = x + u * 0.026 * sx
            pz = dz + 0.008 * (1 - u * u) + 0.007 * max(u, 0)
            lid.append((px, face_y(hc, hr, px, pz) - 0.002, hc.z + pz, 0.003 if abs(u) < 0.8 else 0.0012))
        parts.append((tag_blink(strand(f"lid.{side}", lid, M["ink"]), side, hc.z + dz), "head"))
        brow = []
        for i in range(5):
            u = -1 + 2 * i / 4
            px = x + u * 0.03 * sx
            pz = dz + 0.032 + 0.014 * (u + 1) / 2  # sharply rising toward the temple
            brow.append((px, face_y(hc, hr, px, pz) - 0.002, hc.z + pz, 0.0045 if u < 0.6 else 0.0015))
        parts.append((strand(f"brow.{side}", brow, M["ink"]), "head"))
        parts.append((ellipsoid(f"ear.{side}", hc + Vector((0.09 * sx, 0.01, -0.012)), (0.011, 0.018, 0.026), M["skin"], 10, 8), "head"))
    parts.append((ellipsoid("nose", Vector((0, face_y(hc, hr, 0, -0.035) - 0.004, hc.z - 0.035)), (0.009, 0.011, 0.024), M["skin"], 10, 8,
                            rot=(0.25, 0, 0)), "head"))
    mouth = []
    for i in range(5):
        u = -1 + 2 * i / 4
        px, pz = u * 0.017, -0.072 - 0.002 * u * u
        mouth.append((px, face_y(hc, hr, px, pz) - 0.0015, hc.z + pz, 0.0018 if abs(u) < 0.9 else 0.0008))
    parts.append((strand("mouth", mouth, M["lip"]), "head"))

    # --- hair: cap, parted strands, framing locks, topknot + jade pin, long high ponytail, ribbons
    parts.append((hair_cap(hc, hr, M["ink"], face_open=0.06), "head"))
    top = hc.z + hr[2]
    for sx in (-1, 1):
        for k, path in enumerate(comb_from_parting(hc, hr, sx, width=0.0145)):
            parts.append((strand(f"part{sx}{k}", path, M["ink"]), "head"))
        wisps = [((0.010, 0.106, 0.004), (0.034, 0.088, 0.008), (0.060, 0.050, 0.008), (0.073, 0.005, 0.006), (0.078, -0.035, 0.0))]
        if sx > 0:                                       # loose strands by the temples, one more on his left
            wisps.append(((0.006, 0.107, 0.004), (0.022, 0.090, 0.007), (0.041, 0.058, 0.006), (0.050, 0.030, 0.0)))
        for k, pts in enumerate(wisps):
            parts.append((strand(f"wisp{sx}{k}", [(px * sx, face_y(hc, hr, px, pz) - 0.012, hc.z + pz, pr) for px, pz, pr in pts], M["ink"]), "head"))
        parts.append((strand(f"lock{sx}", [(0.034 * sx, -0.076, hc.z + 0.107, 0.004), (0.066 * sx, -0.086, hc.z + 0.074, 0.012),
                                           (0.09 * sx, -0.083, hc.z + 0.02, 0.014), (0.1 * sx, -0.085, hc.z - 0.05, 0.013),
                                           (0.095 * sx, -0.08, hc.z - 0.15, 0.01), (0.11 * sx, -0.07, hc.z - 0.26, 0.0)], M["ink"]), "head"))
    knot = hc + Vector((0, 0.03, hr[2] + 0.02))
    parts += [
        (ellipsoid("topknot", knot, (0.045, 0.045, 0.04), M["ink"], 20, 12), "head"),
        (torus("knot_band", knot + Vector((0, 0, -0.02)), 0.038, 0.008, M["white"]), "head"),
        (cyl_between("hairpin", knot + Vector((-0.09, 0.0, 0.01)), knot + Vector((0.09, 0.0, 0.025)), 0.0045, 0.0035, M["jade"], 8), "head"),
        (ellipsoid("hairpin_bead", knot + Vector((-0.095, 0.0, 0.008)), (0.01, 0.01, 0.01), M["jade"], 10, 8), "head"),
    ]
    # (over the hat slung on his back, not through it: see the collider with the hat)
    tail = [(knot.x, knot.y + 0.03, knot.z - 0.02, 0.038), (0.0, knot.y + 0.1, knot.z - 0.05, 0.042), (0.01, 0.215, 1.54, 0.04),
            (0.025, 0.315, 1.34, 0.036), (0.035, 0.37, 1.16, 0.03), (0.03, 0.37, 0.98, 0.02), (0.045, 0.35, 0.84, 0.0)]
    pony = bc.spring("hairTail", tail[1:], "head")
    parts.append((strand("ponytail", tail, M["ink"], res=3), pony))
    for sx in (-1, 1):
        p0 = knot + Vector((0.02 * sx, 0.04, -0.02))
        rp = [p0, (0.07 * sx, 0.15, 1.58), (0.1 * sx, 0.265, 1.36), (0.105 * sx, 0.315, 1.18), (0.1 * sx, 0.3, 1.03)]
        parts.append((ribbon(f"hair_ribbon{sx}", smooth_path(rp, 14), [0.026] * 15, (sx * 0.3, 1, 0), M["white"], thickness=0.003, rim=M["dark"]),
                      bc.spring(f"robeRibbon{'LR'[sx > 0]}", smooth_path(rp, 6), "head")))

    # --- robes
    parts += [
        (ellipsoid("robe_top", (0, -0.002, 1.27), (0.15, 0.104, 0.2), M["grey"], 32, 20), "chest"),
        (cyl_between("collar_inner", (0, 0, 1.4), (0, 0.005, 1.5), 0.06, 0.054, M["white"], 24, cap=False), "neck"),
    ]
    for sx in (-1, 1):  # cross collar (left over right)
        parts.append((ribbon(f"collar{sx}", [(0.06 * sx, -0.06, 1.47), (0.0, -0.11, 1.33), (-0.07 * sx, -0.11, 1.12)],
                             [0.035, 0.035, 0.03], (0, -1, 0.2), M["dark"], thickness=0.004), "chest"))
    parts += [
        (torus("sash", (0, 0, 1.02), 0.13, 0.035, M["ink"], scale=(1, 0.82, 1.4)), "hips"),
        (ellipsoid("sash_knot", (0.06, -0.132, 1.02), (0.028, 0.02, 0.032), M["ink"], 12, 8), "hips"),
        (rounded_box("seal", (-0.07, -0.118, 1.02), (0.016, 0.004, 0.016), M["red"], 0.003, 2), "hips"),
    ]
    # the legs stay inside the robe at a run: denser chains, leg and foot capsules that never let the cloth past them,
    # and the inner robe is a lining just under the outer one (with a narrower cone the legs were always outside it)
    bc.COLLIDER.update(scale=1.5, inside=True, foot=0.1, shin=0.092)     # (2-3 cm to spare: the cloth cuts corners between joints)
    robe = bc.radial_springs("robe", 0.9, 0.12, 0.165, 0.3, n=16, segs=5, parent="hips", yscale=0.85)
    over = (1.04, 0.12, 0.145, 0.32)
    parts.append((robe_cone("robe_lower", *over, M["grey"], M["dark"], slit_deg=9.0), robe))
    for k, (deg, fan, ln) in enumerate(((17, 1.5, 0.56), (23, 4.5, 0.46))):  # sash tails lie on the robe and move with its cloth
        path = [Vector((0.056 + 0.012 * k, -0.146, 1.0))]
        path += [cone_point(math.radians(-90 + deg + fan * u), 0.95 - (ln - 0.05) * u, *over, off=0.012 + 0.006 * u) for u in (i / 12 for i in range(13))]
        a = math.radians(-90 + deg)
        parts.append((ribbon(f"sash_tail{k}", path, [0.024] + [0.036] * 13, (math.cos(a), math.sin(a), 0), M["ink"], thickness=0.004), robe))
    parts.append((robe_cone("robe_inner", 1.0, 0.105, 0.128, 0.3, M["white"], M["wash"]), robe))
    for s, sx in (("L", 1), ("R", -1)):
        sh, el, wr = Vector(J[f"shoulder.{s}"]), Vector(J[f"elbow.{s}"]), Vector(J[f"wrist.{s}"])
        parts += [
            (ellipsoid(f"shoulder_robe.{s}", sh + Vector((0.0, 0, 0.0)), (0.056, 0.06, 0.045), M["grey"], 18, 12), f"upper_arm.{s}"),
            (wide_sleeve(f"sleeve_up.{s}", sh, el, M["grey"], M["dark"], r1=0.06, r2=0.08, droop=0.03), f"upper_arm.{s}"),
            (wide_sleeve(f"sleeve.{s}", el, wr, M["grey"], M["dark"], r1=0.075, r2=0.17, droop=0.17), f"forearm.{s}"),
            (cyl_between(f"cuff_inner.{s}", el.lerp(wr, 0.6), wr, 0.04, 0.036, M["white"], 16), f"forearm.{s}"),
            (ellipsoid(f"hand.{s}", (wr + Vector(J[f"hand_end.{s}"])) / 2, (0.03, 0.026, 0.045), M["skin"], 14, 10), f"hand.{s}"),
            (cyl_between(f"boot.{s}", Vector(J[f"knee.{s}"]) + Vector((0, 0, -0.12)), Vector(J[f"ankle.{s}"]) + Vector((0, 0, -0.02)),
                         0.052, 0.045, M["ink"], 18), f"shin.{s}"),
            (rounded_box(f"boot_foot.{s}", Vector(J[f"ankle.{s}"]) + Vector((0, -0.045, -0.045)), (0.04, 0.1, 0.035), M["ink"],
                         0.028, 3), f"foot.{s}"),
        ]
    # long flowing scarf (飄帶) from the shoulders
    sp = [(-0.13, 0.05, 1.45), (-0.16, 0.135, 1.32), (-0.18, 0.165, 1.1), (-0.2, 0.235, 0.85), (-0.215, 0.3, 0.55), (-0.23, 0.345, 0.24)]
    parts.append((ribbon("scarf", smooth_path(sp, 20), [0.05 + 0.04 * min(1.0, i / 7) for i in range(21)], (-0.45, 1, 0.15), M["white"],
                         thickness=0.003, rim=M["dark"]), bc.spring("robeScarf", smooth_path(sp, 7), "chest")))
    bc.COLLIDER["extra"].append(("softRobe_onlyrobeScarf", "hips", (0, 0, 0.95), (0, 0.02, 0.35), 0.27))
    for s in ("L", "R"):                                 # the robe over that leg, as the scarf feels it
        hip, kn, an = (J[f"{j}.{s}"] for j in ("hip", "knee", "ankle"))
        bc.COLLIDER["extra"] += [(f"softRobeUp{s}_onlyrobeScarf", f"thigh.{s}", hip, kn, 0.18), (f"softRobeLow{s}_onlyrobeScarf", f"shin.{s}", kn, an, 0.2)]
    # bamboo hat slung on the back + cords
    hat_c = Vector((0.0, 0.19, 1.18))
    hat = cyl_between("douli", hat_c + Vector((0, -0.01, 0)), hat_c + Vector((0, 0.1, 0)), 0.26, 0.012, M["straw"], 48)
    for v in hat.data.vertices:  # concentric weave ridges
        rr = math.hypot(v.co.x - hat_c.x, v.co.z - hat_c.z)
        v.co.y += 0.004 * math.sin(rr * 90)
    shade(hat, True, 180)
    dome = hat_c + Vector((0, 0.1 - 0.39, 0))              # the hat as a dome, for the hair and ribbons hanging over it
    bc.COLLIDER["extra"].append(("softHat_onlyhairTail_onlyrobeRibbon", "chest", dome - Vector((0.01, 0, 0)), dome + Vector((0.01, 0, 0)), 0.455))
    parts.append((hat, "chest"))
    parts.append((torus("douli_rim", hat_c + Vector((0, -0.008, 0)), 0.26, 0.008, M["wash"], rot=(math.pi / 2, 0, 0), seg=48), "chest"))
    for sx in (-1, 1):
        parts.append((strand(f"hat_cord{sx}", [(0.22 * sx, 0.18, 1.2, 0.004), (0.16 * sx, -0.02, 1.38, 0.004),
                                               (0.07 * sx, -0.08, 1.45, 0.003)], M["dark"]), "chest"))
    # jian in the right hand, pointing down; red tassel from the pommel
    gx, gy = -0.49, -0.035
    parts += [
        (cyl_between("grip", (gx, gy, 0.86), (gx, gy, 1.0), 0.016, 0.016, M["ink"], 12), "hand.R"),
        (ellipsoid("pommel", (gx, gy, 1.01), (0.02, 0.02, 0.016), M["bronze"], 12, 8), "hand.R"),
        (ellipsoid("guard", (gx, gy, 0.855), (0.055, 0.022, 0.014), M["bronze"], 16, 8), "hand.R"),
        (rounded_box("blade", (gx, gy, 0.47), (0.016, 0.0035, 0.38), M["steel"], 0.0025, 2, taper_bottom=0.55), "hand.R"),
        (rounded_box("blade_ridge", (gx, gy - 0.0035, 0.47), (0.002, 0.0015, 0.37), M["steel"], 0.001, 1, taper_bottom=0.5), "hand.R"),
        (strand("tassel_cord", [(gx, gy, 1.02, 0.003), (gx + 0.01, gy + 0.01, 0.97, 0.003), (gx + 0.02, gy + 0.015, 0.93, 0.003)],
                M["red"]), "hand.R"),
        (strand("tassel", [(gx + 0.02, gy + 0.015, 0.93, 0.016), (gx + 0.024, gy + 0.02, 0.86, 0.02), (gx + 0.028, gy + 0.024, 0.79, 0.0)],
                M["red"]), "hand.R"),
    ]
    # scabbard at the left hip
    parts += [
        (cyl_between("scabbard", (0.17, 0.02, 1.0), (0.33, 0.26, 0.36), 0.02, 0.016, M["ink"], 12), "hips"),
        (torus("scab_ring_a", Vector((0.17, 0.02, 1.0)).lerp(Vector((0.33, 0.26, 0.36)), 0.1), 0.022, 0.005, M["bronze"],
               rot=Vector((0, 0, 1)).rotation_difference(Vector((0.16, 0.24, -0.64))).to_euler()), "hips"),
        (ellipsoid("scab_tip", (0.33, 0.26, 0.36), (0.022, 0.022, 0.022), M["bronze"], 10, 8), "hips"),
    ]
    return J, R, M, parts, H, {"Idle": idle_keys, "Walk": mobai_walk_keys, "Run": mobai_run_keys, "Slash": mobai_slash_keys}


def mobai_walk_keys(arm):
    """The shared walk with the sword arm held away from the robe."""
    bc.walk_keys(arm)
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        key_rot(arm.pose.bones["upper_arm.R"], f, x=4 - 12 * s, z=-6)
        key_rot(arm.pose.bones["forearm.R"], f, x=-8 - 6 * max(0.0, s))


def mobai_run_keys(arm):
    """The shared run, the sword trailing low behind him: swinging with the arm the blade went through the robe."""
    bc.run_keys(arm)
    for f, ph in bc._cycle(16):
        s, c = math.sin(ph), math.cos(ph)
        key_rot(arm.pose.bones["upper_arm.R"], f, x=30 - 5 * s, z=-4 - 2 * c)
        key_rot(arm.pose.bones["forearm.R"], f, x=-10 + 3 * c)
        key_rot(arm.pose.bones["hand.R"], f, x=18 + 3 * s)


@bc.hit(16)  # blade cuts down across the front
def mobai_slash_keys(arm):
    P = arm.pose.bones
    seq = [(1, 0, 0, 0), (12, -120, -30, 20), (18, -30, -10, -25), (24, 20, 10, -30), (40, 0, 0, 0)]
    for f, ua, fa, ch in seq:
        key_rot(P["upper_arm.R"], f, x=ua, z=ua * 0.2)
        key_rot(P["forearm.R"], f, x=fa)
        key_rot(P["chest"], f, z=ch, x=-abs(ch) * 0.2)
        key_rot(P["head"], f, z=-ch * 0.5)
        key_rot(P["upper_arm.L"], f, x=-ua * 0.2, z=-abs(ua) * 0.15)


# ----------------------------------------------------------------------------------------
# 青蓮 Qing Lian - wandering swordswoman with an oil-paper umbrella (Mo Bai's companion)
# ----------------------------------------------------------------------------------------

def _frame(z, hint):
    """Euler with local Z along `z` and local Y leaning towards `hint`."""
    z = Vector(z).normalized()
    x = Vector(hint).cross(z).normalized()
    return Matrix((x, z.cross(x), z)).transposed().to_euler()


def lotus(prefix, c, up, M, scale=1.0):
    """Two rings of cupped petals around a seed pod."""
    up = Vector(up).normalized()
    side = up.cross(Vector((0, 0, 1)) if abs(up.z) < 0.9 else Vector((1, 0, 0))).normalized()
    fwd = up.cross(side)
    out = [(cyl_between(f"{prefix}_pod", c, c + up * 0.014 * scale, 0.011 * scale, 0.013 * scale, M["pod"], 12))]
    for ring, (n, tilt, rad, size, mat) in enumerate(((6, 0.45, 0.012, 0.032, "lotus_in"), (8, 0.95, 0.018, 0.038, "lotus_out"))):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * ring) / n
            radial = side * math.cos(a) + fwd * math.sin(a)
            d = (up * math.cos(tilt) + radial * math.sin(tilt)).normalized()
            pc = c + radial * rad * scale + d * size * 0.8 * scale
            out.append(ellipsoid(f"{prefix}_petal{ring}{k}", pc, (0.014 * scale, 0.005 * scale, size * scale), M[mat], 12, 8,
                                 rot=_frame(d, radial)))
    return out


def umbrella(prefix, base, d, M, R=0.46, length=0.86, gores=16):
    """Oil-paper umbrella: alternating paper gores, ribs + stretchers underneath, red rim and finial."""
    d = Vector(d).normalized()
    apex = base + d * length
    rot = Vector((0, 0, 1)).rotation_difference(d).to_euler()
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=gores * 2, radius1=R, radius2=0.02, depth=0.15)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4], cuts=3)
    for v in bm.verts:  # slight scallop between ribs
        a = math.atan2(v.co.y, v.co.x)
        k = (0.075 - v.co.z) / 0.15
        v.co.z -= 0.012 * abs(math.sin(a * gores / 2)) * k
    can = bc.mesh_from_bmesh(f"{prefix}_canopy", bm)
    set_mat(can, M["paper"], [M["paper_b"]])
    for poly in can.data.polygons:
        c = poly.center
        poly.material_index = int(((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi) * gores)) % 2
    ip.paint_at(can, [(0.5 + 0.5 * v.co.x / R, 0.5 + 0.5 * v.co.y / R) for v in can.data.vertices])                # (seen from above)
    can.rotation_euler = rot
    can.location = apex - d * 0.075
    bc.apply_transform(can)
    solidify(can, 0.004)
    bc.apply_modifiers(can)
    shade(can, True, 180)
    can["texel"] = 1.5                                   # (it carries a painting)
    out = [can]
    side, fwd = rot.to_matrix() @ Vector((1, 0, 0)), rot.to_matrix() @ Vector((0, 1, 0))       # (the ribs run where the paper is not scalloped)
    rim_c = apex - d * 0.15
    runner = base + d * (length * 0.62)
    for k in range(gores):
        a = 2 * math.pi * k / gores
        r_dir = side * math.cos(a) + fwd * math.sin(a)
        tip = rim_c + r_dir * R - d * 0.008
        out.append(cyl_between(f"{prefix}_rib{k}", apex - d * 0.014, tip, 0.0035, 0.003, M["bamboo"], 6))
        mid = apex.lerp(tip, 0.55) - d * 0.004
        out.append(cyl_between(f"{prefix}_stretcher{k}", runner, mid, 0.0025, 0.0025, M["bamboo"], 5))
    out += [
        torus(f"{prefix}_rim", rim_c, R, 0.006, M["red"], rot=rot, seg=gores * 4, mseg=6),
        cyl_between(f"{prefix}_shaft", base - d * 0.1, apex + d * 0.03, 0.009, 0.008, M["bamboo"], 10),
        cyl_between(f"{prefix}_runner", runner - d * 0.02, runner + d * 0.02, 0.016, 0.016, M["dark"], 12),
        cyl_between(f"{prefix}_handle", base - d * 0.1, base + d * 0.06, 0.013, 0.013, M["dark"], 12),
        ellipsoid(f"{prefix}_finial", apex + d * 0.04, (0.016, 0.016, 0.016), M["red"], 12, 8),
    ]
    out.append(strand(f"{prefix}_tassel", [(*(base - d * 0.1), 0.004), (*(base - d * 0.1 + Vector((0.0, 0.005, -0.035))), 0.007),
                                         (*(base - d * 0.1 + Vector((0.002, 0.008, -0.075))), 0.0)], M["red"]))
    return out


# shape of her eyes (fractions of the head's height; x from the nose outward): long, a little lifted, a flick at the corner
QINGLIAN_EYES = dict(x=0.158, z=-0.030, w=0.098, up=0.046, low=0.026, tilt=0.030, gaze=-0.004, iris=0.047, lash=0.019, wing=0.034, shadow="rouge",
                     brow=[(0.062, 0.078), (0.110, 0.108), (0.170, 0.122), (0.235, 0.112), (0.285, 0.080)], brow_w=[0.007, 0.016, 0.015, 0.010, 0.002])


def qinglian_mats(H=1.7):
    m = lambda n, c, r, **k: make_mat(n, c, r, height=H, **k)                      # noqa: E731
    return dict(
        skin=m("skin", "#F0D9C6", 0.6, noise=0.015), white=m("white", "#F4F1EA", 0.75, noise=0.04, noise_scale=8),
        grey=m("grey", "#DAD5CC", 0.75, noise=0.05, noise_scale=8), wash=m("wash", "#9C978F", 0.7, noise=0.05),
        dark=m("dark", "#2E2D2F", 0.6, noise=0.04), ink=m("ink", "#141416", 0.5, noise=0.03), red=m("red", "#B8322A", 0.5, noise=0.03), sheen=m("sheen", "#6C6A67", 0.5, noise=0.05),
        jade=m("jade", "#7FB59A", 0.25, noise=0.03), lip=m("lip", "#B0403E", 0.45, noise=0.0), lip_dark=m("lip_dark", "#6E2424", 0.5, noise=0.0),
        eye_white=m("eye_white", "#F6F2EA", 0.4, noise=0.0), iris=m("iris", "#3A2C28", 0.3, noise=0.0), fold=m("fold", "#8A6E62", 0.7, noise=0.0),
        rouge=m("rouge", "#C8584E", 0.6, noise=0.0),
        paper=m("paper", "#EFE6D2", 0.8, noise=0.1, noise_scale=30), paper_b=m("paper_b", "#C9BFAA", 0.8, noise=0.1, noise_scale=30),
        bamboo=m("bamboo", "#8C7448", 0.6, noise=0.06), lotus_in=m("lotus_in", "#C83A4A", 0.5, noise=0.04),
        lotus_out=m("lotus_out", "#DE5A6C", 0.5, noise=0.05), pod=m("pod", "#C9B458", 0.6, noise=0.05))


def qinglian_head(M):
    """Head, neck and collarbones in one surface; painted eyes, brows and lips."""
    chest = ip.grow(qinglian_body(), -0.007)
    head = ip.Head((0, -0.005, 1.495), 0.220, (0, 0.016, 1.325), 0.034, fem=1.0, chest=chest)
    parts = [(head.skin(M["skin"], 1.245, 5.0, tris=7600), "skinned")]
    parts += ip.eyes(head, M, QINGLIAN_EYES)
    parts += ip.lips(head, M["lip"], M["lip_dark"])
    parts += [ip.ear(head, sx, M["skin"]) for sx in (-1, 1)]
    return head, parts


def qinglian_rig():
    """Her arms rest where she carries them: the right one bent, the umbrella's handle before the shoulder; clips move it a little
    from there. (Modelled hanging and bent by the clips, the sleeve and the wrist folded up.)"""
    J = mirror_joints({
        "hips": (0, 0, 0.92), "spine": (0, 0, 1.05), "chest": (0, 0, 1.2),
        "neck": (0, 0, 1.36), "head": (0, 0, 1.4), "head_top": (0, 0, 1.66),
        "shoulder.L": (0.142, 0, 1.314), "elbow.L": (0.272, 0.012, 1.085),
        "wrist.L": (0.352, -0.030, 0.868), "hand_end.L": (0.374, -0.050, 0.796),
        "hip.L": (0.085, 0, 0.88), "knee.L": (0.09, -0.012, 0.49),
        "ankle.L": (0.095, 0.012, 0.085), "toe.L": (0.095, -0.11, 0.03),
    })
    J.update({"elbow.R": (-0.212, 0.030, 1.063), "wrist.R": (-0.188, -0.166, 1.182), "hand_end.R": (-0.180, -0.228, 1.222)})
    return J


GRIP_R, UMBRELLA_DIR = Vector((-0.176, -0.212, 1.194)), Vector((-0.30, 0.56, 0.86))        # where her right hand holds the umbrella


def qinglian_body():
    """The figure under the jacket: ribs, bust, sloping shoulders."""
    return ip.blend(0.045, ip.egg((0, 0.004, 1.17), (0.118, 0.084, 0.175)), ip.mirrored(ip.egg((0.049, -0.050, 1.212), (0.056, 0.055, 0.060))),
                    ip.mirrored(ip.tube([(0.028, 0.018, 1.350, 0.027), (0.072, 0.012, 1.334, 0.030), (0.124, 0.004, 1.310, 0.036)])))


def qinglian_jacket(J, M):
    """White jacket with wide sleeves, a dark collar crossed left over right, a red one just showing inside it."""
    jacket = ip.Jacket(J, qinglian_body(), dict(r=(0.038, 0.040, 0.038), past=0.030, drop=0.31, back=0.80, start=0.62, thick=0.031))

    def neck(P):                                         # the V in front and the hole round the neck: up to the middle of the collar
        v = (np.abs(P[:, 0]) < np.interp(P[:, 2], [1.268, 1.290, 1.340, 1.352], [0.0, 0.012, 0.045, 0.052])) & (P[:, 1] < -0.03) & (P[:, 2] > 1.268)
        return v | ((np.hypot(P[:, 0] / 0.052, (P[:, 1] + 0.004) / 0.066) < 1) & (P[:, 2] > 1.30))
    jacket.chains()
    top = jacket.build("jacket", M["white"], M["wash"], 1.17, neck, step_mm=8.0, tris=6500)
    half = [(0.046, -0.06, 1.340), (0.053, 0.0, 1.352), (0.036, 0.052, 1.358), (0.0, 0.064, 1.360)]             # from her left collarbone round the back
    ring = half + [(-x, y, z) for x, y, z in half[-2::-1]]
    # from under the crossing up her right side, round the neck, and down her left side over it to the right
    path = smooth_path([(-0.004, -0.11, 1.275), (-0.014, -0.11, 1.292)] + ring[::-1] + [(0.010, -0.11, 1.290), (-0.022, -0.11, 1.236), (-0.058, -0.11, 1.180)], 64)
    lift = np.interp(np.linspace(0, 1, 65), [0, 0.12, 0.5, 1], [0.0005, 0.002, 0.003, 0.0045])
    collar = [ip.band("collar", jacket.field, path, 0.027, M["dark"], lift=lift, thick=0.0035),
              ip.band("collar_red", jacket.field, [p + Vector((0, 0, 0.0215)) if p.z < 1.33 else p + Vector((0, 0, 0.013)) for p in path[5:]], 0.012, M["red"], lift=lift[5:] - 0.0012, thick=0.002, across=2)]
    out = [(top, "skinned")] + [(o, "skinned") for o in collar]
    for o, _ in out:
        ip.sdf.skin(o, jacket.weights(ip.sdf.points(o)))
    return jacket, out


def qinglian_hands(J, M):
    hl = Vector(J["hand_end.L"]) + Vector((-0.004, -0.004, 0.012))
    return [(ip.fist("hand.R", J["wrist.R"], GRIP_R, UMBRELLA_DIR, -1, M["skin"], r=0.013), "hand.R"),
            (ip.fist("hand.L", J["wrist.L"], hl, (0.05, -0.95, 0.40), 1, M["skin"], r=0.006), "hand.L")]


def on_head(field, head, pts, off, n=16):
    """A smooth path over the hair: points in fractions of the head's height from its centre, laid `off` metres above `field`."""
    P = np.array(head.c) + ip.smooth(pts, n) * head.h
    return ip.sdf.snap(field, P, off, steps=10)


def qinglian_hair(head, jacket, skirt, M):
    """Half-up: combed from the centre parting over the ears into a high bun, the rest falling down her back in locks."""
    h, c = head.h, Vector(head.c)
    H = np.array(c)
    scalp = ip.grow(head.face, 0.007)

    def grooved(P):                                      # combed toward the bun
        q = P - (H + np.array([0, 0.18, 0.52]) * h)
        return scalp(P) - 0.0011 * np.sin(np.arctan2(q[:, 0], q[:, 1]) * 34) * ip.step(np.linalg.norm(q, axis=1), 0.05, 0.1)

    def hairline(P):
        x, y, z = np.abs(P[:, 0] - c.x) / h, (P[:, 1] - c.y) / h, (P[:, 2] - c.z) / h
        front = z > np.interp(x, [0, 0.10, 0.20, 0.27, 0.32, 0.36], [0.330, 0.318, 0.255, 0.150, 0.045, -0.02])
        return np.where(y < 0.0, front, np.where(y < 0.20, z > 0.055, z > -0.22))
    cap = ip.sdf.mesh("hair_cap", grooved, c - Vector((0.45, 0.5, 0.4)) * h, c + Vector((0.45, 0.55, 0.6)) * h, 0.0045, M["ink"], keep=hairline, tris=3000)
    parts = [(cap, "head")]
    rng = np.random.default_rng(7)
    front = np.array([(0.008, -0.372, 0.335), (0.120, -0.372, 0.300), (0.235, -0.285, 0.190), (0.318, -0.110, 0.085), (0.338, 0.080, 0.075), (0.270, 0.300, 0.060), (0.115, 0.440, 0.050), (0.0, 0.470, 0.030)])
    crown = np.array([(0.008, 0.130, 0.500), (0.110, 0.140, 0.485), (0.220, 0.160, 0.410), (0.300, 0.200, 0.270), (0.290, 0.290, 0.170), (0.190, 0.400, 0.120), (0.080, 0.470, 0.080), (-0.010, 0.480, 0.040)])
    for sx in (-1, 1):
        for k in range(8):
            u = k / 7
            path = (front * (1 - u) + crown * u) * (sx, 1, 1)
            P = on_head(scalp, head, path, 0.0015 + 0.0012 * (k % 2), 18)
            n = ip.sdf.normals(scalp, P)
            parts.append((ip.clump(f"comb{sx}{k}", P, n, [0.010, 0.024, 0.030, 0.030, 0.026, 0.010], [0.004, 0.0065, 0.0075, 0.007, 0.004], M["ink"], across=4), "head"))
            if k in (1, 3, 6):                           # dry-brush lights
                Q = on_head(scalp, head, (front * (0.93 - u) + crown * (u + 0.07)) * (sx, 1, 1), 0.0075, 14)[2:-3]
                parts.append((ip.clump(f"sheen{sx}{k}", Q, ip.sdf.normals(scalp, Q), [0.0, 0.0030, 0.0036, 0.0022, 0.0], 0.0014, M["sheen"], across=2), "head"))
    # locks before the ears, down over the chest
    cloth = lambda P: np.minimum(jacket.field(P), skirt.field(P))                    # noqa: E731
    for sx, s in ((-1, "R"), (1, "L")):
        top = on_head(scalp, head, np.array([(0.060, -0.385, 0.320), (0.185, -0.335, 0.245), (0.285, -0.235, 0.090), (0.318, -0.185, -0.070), (0.315, -0.175, -0.200)]) * (sx, 1, 1), 0.004, 12)
        for k, (dx, ln, w) in enumerate(((0.0, 0.0, 0.0195), (0.014, 0.075, 0.0100))):
            hang = np.array([(0.070, -0.062, 1.372), (0.074 + dx, -0.082, 1.300), (0.078 + dx, -0.120, 1.200), (0.080 + dx, -0.138, 1.080 + 0.5 * ln), (0.074 + dx, -0.142, 0.960 + ln)]) * (sx, 1, 1)
            P = ip.push_out(cloth, ip.smooth(np.concatenate([top[: -1 - k], hang]), 30), 0.010 + 0.003 * k)
            P = ip.smooth(P[::3], 28)
            n = np.array([(0.55 * sx, -1, 0.0)] * len(P)) * 0.6 + 0.4 * np.clip(ip.sdf.normals(scalp, P), -1, 1)
            if k == 0:
                low = P[P[:, 2] < c.z - 0.10 * h]
                bc.spring(f"lock{s}", ip.smooth(low, 5), "head")
            parts.append((ip.clump(f"lock{s}{k}", P, n, [0.006, 0.55 * w, w, w, 0.85 * w, 0.55 * w, 0.0], [0.003, 0.006, 0.0075, 0.0070, 0.0055, 0.0], M["ink"], across=4), f"spring:lock{s}"))

    # the long back hair: an under layer and an over layer of locks, on five chains
    def fall(az, z_end, lift, x_spread=1.0):
        a = math.radians(az)
        s_, c_ = math.sin(a), math.cos(a)
        pts = [H + np.array([0.30 * s_, 0.10 + 0.36 * c_, 0.13]) * h, H + np.array([0.33 * s_, 0.12 + 0.36 * c_, -0.10]) * h]
        pts = [ip.sdf.snap(scalp, p[None], o, steps=10)[0] for p, o in zip(pts, (-0.007, 0.004 + lift))]     # (from under the combed hair)
        for z, wide in ((1.36, 0.076), (1.26, 0.094), (1.15, 0.102), (1.05, 0.104), (z_end + 0.08, 0.098), (z_end, 0.088)):
            y = max(0.075, skirt.point(math.pi / 2, min(z, 1.19)).y if z < 1.25 else 0.0) + 0.022
            pts.append(np.array([wide * s_ * x_spread, 0.030 + (y - 0.030) * (0.55 + 0.45 * c_) + lift, z]))
        P = ip.smooth(pts, 30)
        P[8:] = ip.push_out(cloth, P[8:], 0.012 + lift)
        return P
    names = []
    for k, az in enumerate((-74, -37, 0, 37, 74)):
        P = fall(az, 0.90, 0.006)
        names.append(f"hair{'ABCDE'[k]}")
        bc.spring(names[-1], ip.smooth(P[P[:, 2] < c.z - 0.30 * h], 5), "head")
    back = "spring:" + ",".join(names)
    for layer, (count, lift, w, z0) in enumerate(((9, 0.0, 0.040, 0.885), (8, 0.0085, 0.032, 0.925))):
        for k in range(count):
            az = -80 + 160 * (k + 0.5 * layer * 0) / (count - 1) + rng.uniform(-4, 4)
            P = fall(az, z0 + 0.05 * (abs(az) / 80) + rng.uniform(-0.03, 0.03), lift + 0.002 * (k % 2))
            wob = np.sin(np.linspace(0, 1, len(P)) * rng.uniform(5, 8) + rng.uniform(0, 6)) * np.linspace(0, 0.007, len(P))
            P[:, 0] += wob
            a = math.radians(az)
            n = np.array([(0.8 * math.sin(a), math.cos(a), 0.05)] * len(P))
            parts.append((ip.clump(f"back{layer}{k}", P, n, [0.4 * w, 0.8 * w, w, w, 0.95 * w, 0.8 * w, 0.5 * w, 0.0], [0.005, 0.009, 0.0105, 0.010, 0.009, 0.006, 0.0], M["ink"], across=4), back))
            if layer and k % 2:
                Q = P[3:-4] + n[3:-4] * 0.0105
                parts.append((ip.clump(f"back_sheen{k}", Q, n[3:-4], [0.0, 0.0034, 0.0040, 0.0026, 0.0], 0.0015, M["sheen"], across=2), back))

    tie = Vector(on_head(scalp, head, np.array([(0, 0.40, 0.045), (0, 0.48, 0.035), (0, 0.5, 0.03)]), 0.010, 2)[1])          # where the two sides are tied
    parts.append((ellipsoid("tie", tie, (0.013, 0.008, 0.010), M["red"], 12, 8), "head"))
    for sx in (-1, 1):
        P = [tie + Vector(v) for v in ((0, 0.002, 0), (0.006 * sx, 0.012, -0.035), (0.013 * sx, 0.018, -0.090), (0.016 * sx, 0.030, -0.150))]
        parts.append((ip.strip(f"tie_end{sx}", ip.smooth(P, 10), (1, 0.2 * sx, 0), [0.006, 0.011, 0.012, 0.013], M["red"], thick=0.0018), "head"))

    # bun, jade pin, lotus with dangling beads
    bun = c + Vector((0, 0.035, 0.135))
    parts += [
        (ellipsoid("bun", bun + Vector((0, 0, 0.012)), (0.045, 0.042, 0.058), M["ink"], 24, 14, rot=(-0.2, 0, 0)), "head"),
        (torus("bun_coil", bun + Vector((0, 0, -0.018)), 0.050, 0.016, M["ink"], rot=(0.25, 0, 0)), "head"),
        (torus("bun_coil2", bun + Vector((0, -0.004, 0.026)), 0.037, 0.012, M["ink"], rot=(0.15, 0.12, 0)), "head"),
        (torus("bun_cord", bun + Vector((0, -0.002, 0.004)), 0.0475, 0.0045, M["red"], rot=(0.2, 0, 0)), "head"),
        (cyl_between("hairpin", bun + Vector((-0.1, 0.01, 0.0)), bun + Vector((0.1, 0.0, 0.03)), 0.0045, 0.0035, M["jade"], 8), "head"),
        (ellipsoid("hairpin_bead", bun + Vector((-0.105, 0.01, -0.002)), (0.01, 0.01, 0.01), M["jade"], 10, 8), "head"),
    ]
    for k in range(5):                                   # the hair wound round it
        a0 = 2 * math.pi * k / 5
        pts = [bun + Vector((0.047 * math.cos(a0 + 2.2 * u) * (1 - 0.35 * u * u), 0.044 * math.sin(a0 + 2.2 * u) * (1 - 0.35 * u * u), -0.028 + 0.088 * u)) for u in np.linspace(0, 1, 9)]
        parts.append((ip.clump(f"bun_wind{k}", pts, [p - bun for p in pts], [0.004, 0.016, 0.020, 0.014, 0.0], 0.0055, M["ink"], across=4), "head"))
    pin = bun + Vector((0.07, -0.02, -0.03))
    parts += [(o, "head") for o in lotus("hair_lotus", pin, (0.6, -0.4, 0.7), M, scale=0.7)]
    for k in range(3):
        p0 = pin + Vector((0.01 + 0.008 * k, 0.0, -0.01))
        p1 = p0 + Vector((0.01, -0.005, -0.06 - 0.025 * k))
        parts.append((strand(f"buyao{k}", [(*p0, 0.0015), (*p1, 0.0015)], M["red"]), "head"))
        parts.append((ellipsoid(f"buyao_bead{k}", p1, (0.005, 0.005, 0.006), M["jade"] if k % 2 else M["red"], 8, 6), "head"))
    for sx in (-1, 1):
        parts.append((ellipsoid(f"earring{sx}", c + Vector((0.322 * sx, 0.055, -0.235)) * h, (0.0055, 0.0055, 0.0095), M["jade"], 10, 8), "head"))
        parts.append((cyl_between(f"earring_hook{sx}", c + Vector((0.322 * sx, 0.055, -0.160)) * h, c + Vector((0.322 * sx, 0.055, -0.21)) * h, 0.0012, 0.0012, M["jade"], 6), "head"))
    fz = 0.225                                           # lotus mark on the forehead
    for k, (ox, oz, tip) in enumerate(((0, 0.0, (0, 0.036)), (-0.010, 0.0, (-0.030, 0.022)), (0.010, 0.0, (0.030, 0.022)))):
        parts.append((ip.stroke(f"huadian{k}", head, [(ox * 0.4, fz + oz), (ox * 0.4 + tip[0] * 0.5, fz + tip[1] * 0.5), (tip[0], fz + tip[1])], [0.004, 0.012, 0.001], M["red"], off=0.0008, n=8), "head"))
    return parts


def qinglian_dress(J, jacket, M):
    """Chest-high pleated skirt in two layers, red sash with a bow, and the long scarf over both arms."""
    # the legs stay inside at a run (cap_in_ capsules, dense chains: see recipe_mobai)
    bc.COLLIDER.update(scale=1.7, inside=True, foot=0.09, shin=0.095)
    chains = bc.radial_springs("robe", 0.95, 0.13, 0.17, 0.325, n=16, segs=5, parent="hips", yscale=0.85)
    under = ip.Skirt(1.20, 0.115, 0.122, 0.322, pleats=26, amp=0.007)
    over = ip.Skirt(1.21, 0.300, 0.134, 0.3035, pleats=26, amp=0.009, fold_z=0.115, opening=lambda k: 2.0 + 20.0 * k ** 1.25)
    parts = []
    o = under.build("skirt_inner", M["grey"], M["wash"], cols=156, rows=16, hidden=(34, 0.42))
    o["texel"] = 0.6
    parts.append((ip.wash(o, ip.step(-ip.sdf.points(o)[:, 2], -0.46, -0.13)), chains))
    o = over.build("skirt_outer", M["white"], M["wash"], cols=156, rows=15, under=jacket.body)
    Q = ip.sdf.points(o)
    ip.wash(o, 0.85 * ip.step(-Q[:, 2], -0.62, -0.26))
    around = (np.arctan2(Q[:, 1], Q[:, 0]) + math.pi / 2) % (2 * math.pi) / (2 * math.pi)     # from the opening, toward her left
    ip.paint_at(o, np.stack([around, (Q[:, 2] - 0.30) / 0.60], axis=1))
    o["texel"] = 1.35
    parts.append((o, chains))

    waist = lambda P: smin2(over.field(P), jacket.body(P) - 0.008)                   # noqa: E731
    ring = [over.point(a, 1.184, 0.006) for a in np.linspace(-math.pi / 2, 1.5 * math.pi, 73)]
    parts.append((ip.band("sash", waist, ring, 0.044, M["red"], lift=0.0055, thick=0.004, across=5, closed=True), "chest"))
    parts.append((ip.band("sash_line", waist, [p + Vector((0, 0, 0.004)) for p in ring], 0.006, M["dark"], lift=0.0098, thick=0.002, across=2, closed=True), "chest"))
    knot = Vector(ip.sdf.cast(waist, [(0, -0.3, 1.184)], (0, 1, 0))[0][0]) + Vector((0, -0.012, 0))
    parts.append((rounded_box("sash_knot", knot + Vector((0, -0.002, 0)), (0.013, 0.009, 0.015), M["red"], 0.007, 3), "chest"))
    for sx in (-1, 1):                                   # the bow's loops: out and back again, standing a little off the sash
        loop = ip.smooth([knot + Vector(v) for v in ((0.004 * sx, -0.004, 0.0), (0.034 * sx, -0.018, 0.010), (0.068 * sx, -0.014, 0.002), (0.078 * sx, 0.0, -0.010),
                                                       (0.062 * sx, 0.006, -0.010), (0.030 * sx, 0.004, -0.002), (0.004 * sx, 0.004, 0.0))], 20)
        side = np.array([(0.22 * sx * math.sin(math.pi * u), 0.0, 1.0) for u in np.linspace(0, 1, 21)])
        parts.append((ip.strip(f"sash_loop{sx}", loop, side, [0.012, 0.026, 0.036, 0.038, 0.034, 0.024, 0.012], M["red"], thick=0.0025), "chest"))
        # the tails lie on the skirt and move with its cloth (on chains of their own they sank into it)
        ln = 0.70 + 0.05 * sx
        P = [knot + Vector((0.006 * sx, 0.0, -0.010))]
        P += [over.point(math.radians(-90 + sx * (4.0 + 5.0 * u)), 1.165 - (ln - 0.02) * u, 0.013 + 0.005 * u) for u in np.linspace(0.02, 1, 18)]
        o = ip.strip(f"sash_tail{sx}", P, (1, 0, 0), [0.010, 0.020, 0.024, 0.026, 0.028], M["red"], thick=0.0025)
        parts.append((o, chains))

    # one scarf, from hand to hand: behind the back at the waist, over the crook of each arm, down to the shins
    left = [(0.375, 0.150, 0.300, 0.6, -0.8, 0), (0.368, 0.110, 0.480, 0.6, -0.8, 0), (0.352, 0.075, 0.740, 0.6, -0.8, 0), (0.335, 0.050, 0.960, 0.6, -0.8, 0.1),
            (0.318, 0.018, 1.045, 0.45, -0.5, -0.6), (0.285, 0.040, 1.090, 0.4, 0.0, -0.9), (0.240, 0.090, 1.080, 0.2, 0.0, -1), (0.130, 0.160, 1.030, 0, 0, -1)]
    mid = [(0.0, 0.185, 1.005, 0, 0, -1)]
    right = [(-0.120, 0.160, 1.030, 0, 0, -1), (-0.205, 0.100, 1.075, -0.2, 0.0, -1), (-0.250, 0.040, 1.105, -0.2, -0.6, -0.6), (-0.268, -0.030, 1.085, -0.2, -1, -0.15),
             (-0.292, -0.020, 0.960, -0.5, -0.85, 0), (-0.312, 0.015, 0.740, -0.6, -0.8, 0), (-0.330, 0.060, 0.480, -0.6, -0.8, 0), (-0.340, 0.100, 0.300, -0.6, -0.8, 0)]
    S = ip.smooth(left + mid + right, 96)
    P, side = S[:, :3], S[:, 3:]
    cloth = lambda Q: np.minimum(jacket.field(Q), over.field(Q))                     # noqa: E731
    P = ip.push_out(cloth, P, 0.011)
    for _ in range(3):
        P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
        P = ip.push_out(cloth, P, 0.010)
    o = ip.strip("scarf", P, side, 0.085, M["grey"], thick=0.0025, rim=M["wash"], across=4)
    Q = ip.sdf.points(o)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    at = arc[np.argmin(((Q[:, None] - P[None]) ** 2).sum(2), axis=1)]                # where along the scarf
    ip.wash(o, np.maximum(ip.step(-at, -0.55, -0.02), ip.step(at, arc[-1] - 0.55, arc[-1] - 0.02)))
    W = {}
    for s, end in (("L", 0), ("R", 1)):
        el = np.array(J[f"elbow.{s}"])
        e0 = arc[np.argmin(((P - el) ** 2).sum(1) + 10 * (P[:, 1] < el[1] - 0.05 if s == "L" else P[:, 1] * 0))]
        crook = [i for i in range(len(P)) if (P[i, 0] > 0) == (s == "L") and P[i, 2] > 0.98]
        crook = crook[0] if s == "L" else crook[-1]
        hang = P[:crook + 1][::-1] if s == "L" else P[crook:]
        bc.spring(f"scarf{s}", ip.smooth(hang, 6), f"forearm.{s}")
        d = (arc[crook] - at) if s == "L" else (at - arc[crook])                    # beyond the crook, toward the end
        back = abs(arc[crook] - arc[len(P) // 2])                                  # from the crook to the middle of the back
        on = ip.step(-d, -0.02, 0.04)                                              # 1 behind the crook
        fore = ip.step(d, -0.10, -0.01) * on
        upper = ip.step(d, -0.95 * back, -0.08) * on - fore
        mine = (Q[:, 0] > 0) == (s == "L")
        W[f"forearm.{s}"], W[f"upper_arm.{s}"] = fore * mine, np.clip(upper, 0, 1) * mine
        ln = arc[crook] if s == "L" else arc[-1] - arc[crook]
        u = np.clip(d / ln, 0, 0.9999) * 6
        for i in range(6):
            hat = np.clip(1 - np.abs(u - (i + 0.5)), 0, 1)
            hat = np.where(u < 0.5, 1.0, hat) if i == 0 else hat
            hat = np.where(u > 5.5, 1.0, hat) if i == 5 else hat
            W[f"spring_scarf{s}_{i}"] = hat * (1 - on) * mine
        del e0, end
    W["chest"] = np.clip(1 - sum(W.values()), 0, 1)
    ip.sdf.skin(o, W)
    parts.append((o, "skinned"))
    # the skirt as the scarf and the sleeves feel it
    for s in ("L", "R"):
        hip, kn, an = (J[f"{j}.{s}"] for j in ("hip", "knee", "ankle"))
        bc.COLLIDER["extra"] += [(f"softSkirtUp{s}_onlyscarf_onlysleeve", f"thigh.{s}", hip, kn, 0.17), (f"softSkirtLow{s}_onlyscarf", f"shin.{s}", kn, an, 0.18)]
    bc.COLLIDER["extra"] += [("softSkirt_onlyscarf_onlysleeve", "hips", (0, 0, 1.05), (0, 0.02, 0.45), 0.22), ("softBack_onlyhair", "hips", (0, 0, 1.12), (0, 0.01, 0.80), 0.165)]
    return over, parts


def smin2(a, b, k=0.02):
    return ip.sdf.smin(a, b, k)


def shoe(J, s, M):
    """A cloth shoe with an upturned toe."""
    an = Vector(J[f"ankle.{s}"])
    p = lambda x, y, z: (an.x + x, an.y + y, z)                                      # noqa: E731
    f = ip.blend(0.03, ip.egg(p(0, 0.012, 0.045), (0.030, 0.038, 0.042)), ip.cone(p(0, 0.0, 0.030), p(0, -0.085, 0.026), 0.030, 0.033), ip.cone(p(0, -0.085, 0.026), p(0, -0.138, 0.040), 0.028, 0.013),
                 ip.cone(p(0, -0.138, 0.040), p(0, -0.152, 0.062), 0.012, 0.006))
    flat = lambda P: np.maximum(f(P), 0.004 - P[:, 2])                               # noqa: E731
    return ip.sdf.mesh(f"shoe.{s}", flat, (an.x - 0.07, an.y - 0.19, -0.01), (an.x + 0.07, an.y + 0.08, 0.13), 0.006, M["dark"], tris=900)


def recipe_qinglian():
    H = 1.7
    J = qinglian_rig()
    R = {"hips": (0.12, 0.095), "spine": (0.095, 0.075), "chest": (0.12, 0.09), "neck": 0.038,
         "shoulder": 0.042, "elbow": 0.034, "wrist": 0.028, "hip": 0.075, "knee": 0.05,
         "ankle": 0.036, "toe": 0.03}
    M = qinglian_mats(H)
    ip.painted([M["white"]], ink_brush.lotus_pond())                               # then the hem is dipped, so the stems stand in the wash
    ip.dip(M["white"], "#6F6C68")
    ip.painted([M["paper"], M["paper_b"]], ink_brush.plum_branch())
    ip.dip(M["grey"], "#4E4C4A")
    under = dict(R, chest=(0.08, 0.06), neck=0.018, shoulder=0.016, elbow=0.014, wrist=0.012, spine=(0.08, 0.06))      # nothing of it shows above the skirt
    parts = [(build_body(J, under, M["white"]), None)]
    head, p = qinglian_head(M)
    parts += p
    jacket, p = qinglian_jacket(J, M)
    parts += p
    skirt, p = qinglian_dress(J, jacket, M)
    parts += p
    parts += qinglian_hair(head, jacket, skirt, M)
    parts += qinglian_hands(J, M)
    parts += [(shoe(J, s, M), f"foot.{s}") for s in ("L", "R")]
    parts += [(o, "hand.R") for o in umbrella("umbrella", GRIP_R + UMBRELLA_DIR.normalized() * 0.03, UMBRELLA_DIR, M)]
    g = Vector(J["hand_end.L"]) + Vector((-0.004, -0.004, 0.012))                    # red lotus in the left hand
    ax = Vector((0.05, -0.95, 0.40)).normalized()
    top = g + ax * 0.15 + Vector((0, 0, 0.02))
    parts.append((strand("lotus_stem", [(*(g - ax * 0.07), 0.0045), (*g, 0.0045), (*(g + ax * 0.09), 0.0045), (*top, 0.004)], M["jade"]), "hand.L"))
    parts += [(o, "hand.L") for o in lotus("lotus", top, (0.1, -0.9, 0.75), M, scale=1.0)]
    clips = {"Idle": qinglian_idle_keys, "Walk": qinglian_walk_keys, "Run": qinglian_run_keys, "Jump": qinglian_jump_keys,
             "Wave": qinglian_wave_keys, "Hit": qinglian_hit_keys, "Dance": qinglian_dance_keys}
    return J, R, M, parts, H, clips


def _carry(arm, keys):
    """The umbrella arm stays where it rests and only gives a little: keys = [(frame, upper arm x, upper arm z, forearm x)]."""
    ip.still(arm, "R")
    P = arm.pose.bones
    for f, ux, uz, fx in keys:
        key_rot(P["upper_arm.R"], f, x=ux, z=uz)
        key_rot(P["forearm.R"], f, x=fx)
        key_rot(P["hand.R"], f, x=-0.6 * (ux + fx))


def qinglian_idle_keys(arm):
    """Weight on one leg, the lotus held before her."""
    P = arm.pose.bones
    ip.still(arm, "L")
    for f, k in ((1, 0.0), (31, 1.0), (61, 0.0)):
        key_loc(P["hips"], f, (0, -0.010 * k, 0))
        key_rot(P["hips"], f, z=1.5)
        key_rot(P["spine"], f, x=-1.5, z=-2.5)
        key_rot(P["chest"], f, x=-2.0 * k, z=-1.0)
        key_rot(P["head"], f, x=2.0 + 1.5 * k, y=-6, z=3.0 + 1.0 * k)
        key_rot(P["upper_arm.L"], f, x=-8 - 1.5 * k, z=7)
        key_rot(P["forearm.L"], f, x=-52 - 2.5 * k, z=10)
        key_rot(P["hand.L"], f, x=16)
        key_rot(P["thigh.L"], f, x=-5, z=2)
        key_rot(P["shin.L"], f, x=8)
        key_rot(P["foot.L"], f, x=-3)
    _carry(arm, [(f, -1.5 * k, 0, -1.5 * k) for f, k in ((1, 0.0), (31, 1.0), (61, 0.0))])


def qinglian_walk_keys(arm):
    bc.walk_keys(arm)
    ip.still(arm, "L")
    for f, ph in bc._cycle(24):
        s = math.sin(ph)
        key_rot(arm.pose.bones["upper_arm.L"], f, x=-2 + 13 * s, z=6)
        key_rot(arm.pose.bones["forearm.L"], f, x=-26 - 9 * max(0.0, -s))
    _carry(arm, [(f, 2 * math.sin(ph), 0, 2 * math.cos(2 * ph)) for f, ph in bc._cycle(24)])


def qinglian_run_keys(arm):
    bc.run_keys(arm)
    ip.still(arm, "L")
    for f, ph in bc._cycle(16):                          # the free arm streams behind her
        s, c = math.sin(ph), math.cos(ph)
        key_rot(arm.pose.bones["upper_arm.L"], f, x=30 + 9 * s, z=-10 - 3 * c)
        key_rot(arm.pose.bones["forearm.L"], f, x=-14 + 5 * c)
    _carry(arm, [(f, -6 + 3 * math.sin(ph), 0, 4 + 3 * math.cos(2 * ph)) for f, ph in bc._cycle(16)])


def qinglian_jump_keys(arm):
    """The umbrella goes up like a parachute."""
    bc.jump_keys(arm)
    ip.still(arm, "L")                                   # the free arm opens out like a wing (overhead, its sleeve fell over her face)
    P = arm.pose.bones
    for f, x, z, el in ((1, 0, 0, 0), (9, 26, 4, -14), (13, 8, -34, -10), (19, 4, -52, -16), (26, 6, -44, -12), (30, 16, -14, -22), (40, 0, 0, 0)):
        key_rot(P["upper_arm.L"], f, x=x, z=z)
        key_rot(P["forearm.L"], f, x=el)
        key_rot(P["hand.L"], f, z=z * 0.3)
    _carry(arm, [(1, 0, 0, 0), (9, 10, 0, 6), (13, -22, 4, -8), (19, -34, 8, -14), (26, -20, 6, -8), (30, 4, 0, 6), (40, 0, 0, 0)])


def qinglian_wave_keys(arm):
    bc.wave_keys(arm, side="L")
    _carry(arm, [(1, 0, 0, 0), (14, 2, 0, 2), (32, 2, 0, 2), (40, 0, 0, 0)])


def qinglian_hit_keys(arm):
    bc.hit_keys(arm)
    _carry(arm, [(1, 0, 0, 0), (4, -12, 6, -8), (9, -8, 4, -5), (20, 0, 0, 0)])


@bc.hit(21)  # open sleeve sweeps the front a quarter into the turn
def qinglian_dance_keys(arm):
    """A slow full turn with the sleeve opened out, umbrella lifted."""
    P = arm.pose.bones
    seq = [(1, 0, 0), (12, 1, 0), (24, 1, 120), (36, 1, 240), (48, 1, 360), (60, 0, 360)]
    for f, k, spin in seq:
        key_rot(P["hips"], f, y=spin)
        key_rot(P["upper_arm.L"], f, z=-58 * k, x=-15 * k)
        key_rot(P["forearm.L"], f, z=-22 * k)
        key_rot(P["upper_arm.R"], f, x=-20 * k, z=5 * k)  # the umbrella up over her head while turning
        key_rot(P["forearm.R"], f, x=-12 * k)
        key_rot(P["hand.R"], f, x=22 * k)
        key_rot(P["chest"], f, z=6 * k, x=-5 * k)
        key_rot(P["head"], f, z=10 * k, x=-6 * k)


STUDY = {"qjacket": lambda: (lambda M, J: qinglian_head(M)[1] + qinglian_jacket(J, M)[1] + qinglian_hands(J, M))(qinglian_mats(), qinglian_rig()),
         "qall": lambda: recipe_qinglian()[3][1:],
         "qhands": lambda: qinglian_hands(qinglian_rig(), qinglian_mats()),
         "qhead": lambda: qinglian_head(qinglian_mats())[1]}         # pieces to look at on their own
bc.RECIPES.update(mobai=recipe_mobai, qinglian=recipe_qinglian)

if __name__ == "__main__":
    bc.main()
