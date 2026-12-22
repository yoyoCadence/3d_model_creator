"""Tied ribbon bows for 璃音 (R23): flat closed bands with a hemmed edge, two teardrop loops whose inside
shows, a wrapped knot and two swallow-tailed ends. Used for the braid's ribbon and the corset's lacing.

bow() writes into a bmesh with a face layer "part" (1 = hem) and a vertex layer "shade" (1 = open cloth,
less = inside a loop or in the gathers at the knot).
"""
from __future__ import annotations

import math

import bmesh
from mathutils import Vector

COLS = (-1.0, -0.80, -0.45, 0.0, 0.45, 0.80, 1.0)


def layers(bm):
    return (bm.faces.layers.int.get("part") or bm.faces.layers.int.new("part"),
            bm.verts.layers.float.get("shade") or bm.verts.layers.float.new("shade"))


def band(bm, stations, thick, inner=1.0):
    """A closed flat band. stations: dicts c (centre), w (width direction), h (half width), and optionally
    crease (depth of the gathers), shade, cut (how far the edges run past the middle, along the band).
    inner: shade of the under side."""
    part, dark = layers(bm)
    n = len(stations)
    rings = []
    for i, s in enumerate(stations):
        tan = (stations[min(n - 1, i + 1)]["c"] - stations[max(0, i - 1)]["c"]).normalized()
        w = (s["w"] - tan * s["w"].dot(tan)).normalized()
        up = tan.cross(w)
        ring = []
        for face, cols in ((1, COLS), (-1, COLS[::-1])):
            for v in cols:
                wave = math.cos(2.5 * math.pi * v)
                p = s["c"] + w * (v * s["h"]) + up * (face * thick / 2 + s.get("crease", 0.0) * wave) + tan * (s.get("cut", 0.0) * abs(v))
                bv = bm.verts.new(p)
                gather = min(1.0, s.get("crease", 0.0) / 0.0008)
                bv[dark] = s.get("shade", 1.0) * (1 - 0.30 * gather * (0.5 - 0.5 * wave * face)) * (1.0 if face > 0 else inner)
                ring.append(bv)
        rings.append(ring)
    m, top = len(rings[0]), len(COLS)
    for a, b in zip(rings, rings[1:]):
        for k in range(m):
            f = bm.faces.new((a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]))
            f[part] = 1 if k % top in (0, top - 2, top - 1) else 0
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])


def bow(bm, at, lat, up, out, size=1.0, tails=1.0):
    """at: the knot; lat / up / out: the bow's own axes; size 1 = loops 0.026 long."""
    part, dark = layers(bm)
    z = size
    for side in (-1, 1):
        loop = []
        for i in range(25):
            a = 2 * math.pi * i / 24
            r = (1 - math.cos(a)) / 2                                         # 0 at the knot, 1 at the far end
            deep = math.sin(a) * math.sin(a / 2)
            c = at + (lat * side * 0.026 * r + out * (0.0060 * deep + 0.0010) + up * (0.0050 * r - 0.0022 * deep)) * z
            loop.append(dict(c=c, w=up - lat * side * 0.30 * r, h=(0.0034 + 0.0072 * r ** 0.8) * z, crease=0.0009 * z * (1 - r) ** 1.3,
                             shade=(0.66 + 0.34 * min(1.0, r / 0.4)) * (1.0 if deep >= -0.05 else 0.80)))
        # the top of the band must be the outside of the loop
        tan = loop[7]["c"] - loop[5]["c"]
        if tan.cross(loop[6]["w"]).dot(out) < 0:
            for s in loop:
                s["w"] = -s["w"]
        band(bm, loop, 0.0009 * z, inner=0.48)
        tail = []
        for i in range(12):
            s = i / 11
            c = at + (lat * side * (0.0025 + 0.0125 * s + 0.0018 * math.sin(4.2 * s)) - up * (0.002 + 0.040 * tails * s)
                      + out * (0.0022 * math.sin(5.6 * s + 0.4) - 0.0015)) * z
            tail.append(dict(c=c, w=lat + up * side * 0.22, h=(0.0030 + 0.0050 * min(1.0, s / 0.55) ** 0.8) * z,
                             crease=0.0007 * z * (1 - s) ** 2, shade=0.68 + 0.32 * min(1.0, s / 0.35), cut=0.0075 * z * max(0.0, (s - 0.72) / 0.28)))
        tan = tail[6]["c"] - tail[4]["c"]
        if tan.cross(tail[5]["w"]).dot(out) < 0:
            for s in tail:
                s["w"] = -s["w"]
        band(bm, tail, 0.0008 * z, inner=0.62)
    knot = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=1.0)["verts"]
    for v in knot:
        x, y, q = v.co
        v[dark] = 0.86 + 0.14 * math.cos(5 * x * math.pi / 2)
        box = 1.0 / max(1e-6, (abs(x) ** 3 + abs(y) ** 3 + abs(q) ** 3) ** (1 / 3))   # a rounded box, not a ball
        v.co = at + (lat * x * 0.0046 + out * (0.0030 + y * 0.0042) + up * q * 0.0058) * (box * z)


def wrap_band(bm, at, axis, side, radius, half):
    """The ribbon wound round the end of the braid."""
    axis = axis.normalized()
    side = (side - axis * side.dot(axis)).normalized()
    other = axis.cross(side)
    band(bm, [dict(c=at + (side * math.cos(a) + other * math.sin(a)) * radius, w=axis, h=half, shade=0.80)
              for a in (2 * math.pi * i / 24 for i in range(25))], 0.0010)


def to_mesh(bm, name):
    import bpy
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def paint(ob, cloth, hem, light_dir):
    """Per-corner colour: cloth and hem in linear RGB, one soft light, the shade layer."""
    me = ob.data
    col = me.color_attributes.get("Col") or me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    part, dark = me.attributes["part"], me.attributes["shade"]
    for poly in me.polygons:
        base = hem if part.data[poly.index].value else cloth
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            t = max(0.0, min(1.0, (me.vertices[vi].normal.dot(light_dir) + 0.35) / 1.1))
            k = (0.50 + 0.62 * t * t * (3 - 2 * t)) * dark.data[vi].value
            col.data[li].color = tuple(min(1.0, b * k) for b in base) + (1.0,)
    for name in ("part", "shade"):
        me.attributes.remove(me.attributes[name])
