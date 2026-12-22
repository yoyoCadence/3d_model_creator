"""Anime / cel-shaded game characters (original designs), built procedurally in Blender.

Same rig/bake/export pipeline as build_character.py, plus anime-specific building blocks:
  * strand(): tapered hair clumps from NURBS curves with per-point radius (the classic anime hair shape)
  * ribbon(): flat cloth strips (scarf, hair ribbon tails, sash)
The two heroes themselves live in build_sora.py and build_kai.py (parts shared by both: anime_parts.py).
The style profile turns off baked normal maps and keeps almost no AO in the albedo: cel shading
(toon ramp + outlines) is applied by the real-time shader (site/js/viewer.js toon mode / an engine
toon shader), so the textures stay flat colour.

Usage: blender -b --factory-startup -P blender/build_anime.py -- --char sora --out assets/models/anime-blender/sora.glb
"""
from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import build_character as bc  # noqa: E402
from build_character import link, set_mat, shade, solidify, subsurf  # noqa: E402

bc.STYLE.update(gradient=(0.93, 1.04), ao_in_albedo=0.12, normal_map=False, lossless=True)


# ----------------------------------------------------------------------------------------
# anime building blocks
# ----------------------------------------------------------------------------------------

def strand(name, pts, mat, res=2):
    """Tapered clump along [(x, y, z, radius), ...] -> mesh (NURBS curve, per-point radius)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 1.0
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    cu.resolution_u = 6
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for p, (x, y, z, r) in zip(sp.points, pts):
        p.co = (x, y, z, 1.0)
        p.radius = max(r, 0.0015)
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(pts))
    tmp = link(bpy.data.objects.new(name + "_cu", cu))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    obj = link(bpy.data.objects.new(name, me))
    set_mat(obj, mat)
    shade(obj, True, 180)
    return obj


def ribbon(name, pts, widths, ref, mat, thickness=0.006, rim=None):
    """Flat strip through points; `ref` is the direction the strip's face points to."""
    pts = [Vector(p) for p in pts]
    bm = bmesh.new()
    rows = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = t.cross(Vector(ref)).normalized()
        w = widths[i] / 2
        rows.append((bm.verts.new(p - side * w), bm.verts.new(p + side * w)))
    for (a0, b0), (a1, b1) in zip(rows, rows[1:]):
        bm.faces.new((a0, b0, b1, a1))
    obj = bc.mesh_from_bmesh(name, bm)
    set_mat(obj, mat, [rim] if rim else [])
    solidify(obj, thickness, rim_mat_offset=1 if rim else None)
    subsurf(obj, 1)
    bc.apply_modifiers(obj)
    shade(obj, True, 180)
    return obj


def face_y(hc, r, dx, dz):
    """Front surface y of the head ellipsoid at offset (dx, dz) from its centre."""
    q = 1 - (dx / r[0]) ** 2 - (dz / r[2]) ** 2
    return hc.y - r[1] * math.sqrt(max(q, 0.05))


from build_kai import recipe_kai  # noqa: E402
from build_sora import recipe_sora  # noqa: E402

bc.RECIPES.update(sora=recipe_sora, kai=recipe_kai)

if __name__ == "__main__":
    bc.main()
