"""Game build of the Muse 時崎狂三 (Kurumi) study: reduce it, add the game's clips, export one GLB.

The source is the Muse v13 working file, rebuilt from the repo with the other agent's package
(art/muse/studies/kurumi-v13/Kurumi-v13-Rebuild.zip: `blender -b -P source/finish.py -- source/inputs master`
gives master/Kurumi-Editable.blend). This script never saves over it.

  blender -b master/Kurumi-Editable.blend -P blender/muse_game.py -- <v13 source dir> <out.glb> [player|lod1]
  blender -b -P blender/muse_game.py -- <Kurumi-vNN-Pocket.glb> <out.glb> [player|lod1]   (a finished Muse GLB)

A finished Muse GLB (v14 onwards ships Pocket / Lite / Mini builds) needs no working file: `player` keeps its
meshes as they are, `lod1` applies a generic reduction (eyes and clip-driven shape keys kept; static
shape-key sliders such as v19's body shape are baked into the mesh first so it can be decimated). glTF import
gives the bones the same rest axes as the working file, so the same clips apply. Shape-key clips (Blink) stay.

- decimation per part follows the Muse v14 Pocket build (art/muse/studies/kurumi-v14 src/lod.py, by the
  Muse agent): face, eyes and every shape-keyed mesh stay whole, the 42 forelock pieces are joined first,
  the two corneal grids are resampled at half density; `lod1` (the game's opponents) goes further
- the rig already uses this repo's 19-bone naming and front = -Y; all the body's clips come from muse_moves.py (stance, gaits, jump, three pistol moves)
- a flintlock (flintlock.py) in her closed right hand; the shot itself is drawn by the game (viewer.js RANGED.Pistol)
- the model stays 1 m tall as built; the game scales it (ROSTER `scale`)
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(__file__))
import build_character as bc  # noqa: E402
import flintlock  # noqa: E402
from muse_moves import HELD, KURUMI  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "rinne"))
import staff  # noqa: E402  (fist(): the shared base's hand, closed)

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = Path(argv[0]).resolve(), Path(argv[1]).resolve()
mode = argv[2] if len(argv) > 2 else "player"
LOD1 = mode == "lod1"
FROM_GLB = src.suffix.lower() == ".glb"
if FROM_GLB:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(src))
    for ob in bpy.context.scene.objects:
        ob.select_set(True)
    selected = {o.name for o in bpy.context.scene.objects}
    hair = None
else:
    sys.path.insert(0, str(src))
    from sculpt_head import join  # noqa: E402  (Muse v13 helper)
    # ---- 1. reduce (Muse v14 lod.py ratios; lod1 a further step down) -----------------------------------
    selected = {o.name for o in bpy.context.selected_objects}  # the working file's export set
    fringe = [ob for ob in bpy.context.selected_objects if ob.name.startswith("Forelock")]
    assert len(fringe) == 42, len(fringe)
    hair = join("Forelock group", sorted(fringe, key=lambda o: o.name))


def sample_irises(ob, step):
    """The two 131 x 77 corneal grids at every `step`-th row and column, boundary samples kept."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    grid = list(bm.verts)[:2 * 131 * 77]
    fs = {f for v in grid for f in v.link_faces}
    assert len(fs) == 2 * 130 * 76
    bmesh.ops.delete(bm, geom=list(fs), context="FACES_ONLY")
    for start in (0, 131 * 77):
        for j in range(0, 76, step):
            for k in range(0, 130, step):
                q = start + 131 * j + k
                f = bm.faces.new([grid[q + i] for i in (0, 131 * step, 131 * step + step, step)])
                f.smooth = True
                f.material_index = 0
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context="EDGES")
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def animated_keys(ob):
    """Shape keys some clip drives (Blink on the eyelids); the rest are static sliders (body shape, brows, smile)."""
    ad = ob.data.shape_keys and ob.data.shape_keys.animation_data
    return bool(ad and (ad.action or len(ad.nla_tracks)))


EYES = ("Eyes", "Kurumi", "Curved crimson eye", "Articulated eyelids", "Hand R")


def fraction(ob):
    if FROM_GLB:  # an already reduced Muse build: only the opponents' copy is cut further
        if not LOD1 or ob.name.startswith(EYES) or animated_keys(ob) or len(ob.data.polygons) < 550:
            return 1.0
        if ob.data.shape_keys:  # static sliders: bake the current mix into the mesh so it can be decimated
            mix = ob.shape_key_add(name="mix", from_mix=True)
            co = [d.co.copy() for d in mix.data]
            ob.shape_key_clear()
            for v, c in zip(ob.data.vertices, co):
                v.co = c
        return 0.3 if len(ob.data.polygons) > 15000 else 0.45
    if ob.name == "Eyes, clock face and facial details":
        sample_irises(ob, 2)  # (the grid is 130 x 76 quads: halving is the coarsest step that fits it)
        return 1.0
    if ob.data.shape_keys or ob.name == "Kurumi":
        return 0.35 if LOD1 and ob.name == "Kurumi" else 1.0
    k = 0.4 if LOD1 else 1.0
    if ob.name.startswith("Sculpted skull"):
        return 0.16 * (0.6 if LOD1 else 1)
    if ob.name.startswith("Hand "):
        return 0.12 * k
    if ob.name.startswith("Forelock"):
        return 0.063 * k
    if ob.name.startswith("Independent long"):
        return 0.056 * k
    if ob.name.startswith("Rounded scalp"):
        return 0.025 * (0.6 if LOD1 else 1)
    if ob.name.startswith("Stocking"):
        return 0.085 * k
    if ob.name.startswith("Three-dimensional"):
        return 0.088 * k
    return (0.052 * k) if len(ob.data.polygons) > 550 else 0.35 * (0.6 if LOD1 else 1)


for ob in list(bpy.context.scene.objects):
    if ob.name not in selected and ob != hair:
        continue
    ob.select_set(True)
    if ob.type != "MESH":
        continue
    ratio = fraction(ob)
    if ratio >= 1:
        continue
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("Game LOD", "DECIMATE")
    m.ratio = ratio
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)

# ---- 2. the game's clips --------------------------------------------------------------------------------
arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
P = arm.pose.bones


# her right hand closed round the grip of a flintlock (it is modelled open), then every move of the body: see muse_moves.py for why none of the model's own
# body clips is kept. Clips of shape keys (Blink) stay.
HELD["frame"] = staff.fist(bpy.data.objects["Hand R"], arm.data.bones["hand.R"])
gun = flintlock.build(arm, HELD["frame"])
CLIPS = KURUMI
arm.animation_data_create()
arm.animation_data.action = None
for t in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(t)
for act in [a for a in bpy.data.actions if a.name.split("_")[0] in CLIPS]:
    bpy.data.actions.remove(act)
bc.animate(arm, CLIPS)
# a shape-key clip left active after a glTF import (not on an NLA track) would be dropped by the NLA export
for ob in bpy.context.scene.objects:
    sk = ob.data.shape_keys if ob.type == "MESH" else None
    ad = sk.animation_data if sk else None
    if ad and ad.action and not ad.nla_tracks:
        t = ad.nla_tracks.new()
        t.name = ad.action.name.split("_")[0]
        t.strips.new(t.name, int(ad.action.frame_range[0]), ad.action)
        ad.action = None

# ---- 3. export (the working file's export set, as Muse's own builds do) ---------------------------------
out.parent.mkdir(parents=True, exist_ok=True)
if LOD1:  # opponents: the 2048 atlas at half size
    for img in bpy.data.images:
        if img.size[0] > 1024:
            img.scale(img.size[0] // 2, img.size[1] // 2)
# v13's textures are opaque (alpha unused): JPEG, like the repo's other characters; a build whose materials
# blend or clip (a later Muse version might) keeps its own image format
opaque = all(m.blend_method == "OPAQUE" for m in bpy.data.materials if m.users)
gun.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_animations=True,
                          export_animation_mode="NLA_TRACKS", export_skins=True,
                          export_image_format="JPEG" if opaque else "AUTO", export_jpeg_quality=90)
bc.set_clip_extras(str(out), bc.clip_extras(CLIPS))
tris = sum(len(p.vertices) - 2 for o in bpy.context.selected_objects if o.type == "MESH" for p in o.data.polygons)
print(f"MUSE_GAME {mode}: {out.name} {os.path.getsize(out) / 1e6:.2f} MB, ~{tris} triangles before export")
