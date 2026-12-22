"""Game build of 霜月璃音: the game's shared clips, her signature cast, and her crescent staff.

  blender -b --python-exit-code 1 -P blender/rinne/game.py -- art/original/rinne/Rinne.glb assets/models/rinne/rinne.glb [player|lod1]

- the rig is the shared Muse base (this repo's 19-bone naming, front = -Y), so build_character.py's Run /
  Jump / Hit drive it unchanged; her own Idle / Wave / Walk / Blink stay
- `Frost` (hit frame 12): the staff swung up and thrust at the target, the free hand forward - the game
  launches an ice bolt at the hit frame (viewer.js RANGED.Frost)
- a crescent staff in the closed right hand, the right arm solved to carry it in every clip (staff.py)
- `lod1` (opponents): hair sheets and skirts to 32 %, other outfit pieces to 45 %; the face, eyelids and
  hands keep their shape keys and detail
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build_character as bc  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parent))
import staff  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = Path(argv[0]).resolve(), Path(argv[1]).resolve()
mode = argv[2] if len(argv) > 2 else "player"
LOD1 = mode == "lod1"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src))
arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
P = arm.pose.bones

# ---- opponents: lighter hair and outfit ---------------------------------------------------------------
if LOD1:
    keep = ("Head", "Eyes", "Eyelids", "Ears", "Hand", "Leg", "Buttons", "Cape clasp", "Corset", "Crescent", "Braid ribbon",
            "Neck", "Collar")       # (a thinned neck lets the layers under it through)
    for ob in list(bpy.context.scene.objects):
        if ob.type != "MESH" or ob.name.startswith(keep) or ob.data.shape_keys or len(ob.data.polygons) < 800:
            continue
        bpy.context.view_layer.objects.active = ob
        # the file splits vertices wherever a colour or UV jumps (every pleat, every trim): join them again so
        # the pieces are not thinned apart, and leave the trims alone (thinned, their lines turn wavy)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(ob.data)
        bm.free()
        low = min(v.co.z for v in ob.data.vertices)
        if ob.name == "Capelet":
            uv = ob.data.uv_layers[0].data
            trim = {ob.data.loops[li].vertex_index for p in ob.data.polygons for li in p.loop_indices if uv[li].uv[1] < 0.98}
        elif ob.name in ("Skirt", "Petticoat"):
            trim = {v.index for v in ob.data.vertices if v.co.z < low + (0.0095 if ob.name == "Skirt" else 0.010)}
        elif ob.name.startswith("Sleeve"):
            wrist = arm.data.bones[f"hand.{ob.name[-1]}"].head_local
            trim = {v.index for v in ob.data.vertices if (v.co - wrist).length < 0.030}
        else:
            trim = set()
        m = ob.modifiers.new("Game LOD", "DECIMATE")
        if trim:
            free = ob.vertex_groups.new(name="lod_free")
            free.add([v.index for v in ob.data.vertices if v.index not in trim], 1.0, "REPLACE")
            m.vertex_group = free.name
        dense = ob.name.startswith(("Bangs", "Back hair", "Hair mass", "Side locks", "Braid", "Skirt", "Petticoat", "Capelet"))
        ratio = 0.32 if dense else 0.45
        # the ratio counts the whole piece: only the free faces are to be thinned by it, or the protected trim
        # is paid for by the rest (the capelet's shoulders fell apart)
        tris = [(len(p.vertices) - 2, all(v in trim for v in p.vertices)) for p in ob.data.polygons]
        fixed = sum(n for n, held in tris if held) / sum(n for n, _ in tris)
        m.ratio = fixed + (1 - fixed) * ratio
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
        bpy.ops.object.modifier_apply(modifier=m.name)
        if "lod_free" in ob.vertex_groups:
            ob.vertex_groups.remove(ob.vertex_groups["lod_free"])
    for im in bpy.data.images:                                # strand textures at half size (seen from afar)
        if im.name.startswith("hair_") and im.size[0] > 1024:
            im.scale(im.size[0] // 2, im.size[1] // 2)
            im.pack()


# ---- the game's clips -----------------------------------------------------------------------------------
@bc.hit(12)
def frost_keys(a):
    """Staff raised beside the head, swung forward and thrust at the target at frame 12 (the bolt leaves the
    crescent), the left hand reaching forward palm-out, a step of weight into the cast."""
    for f, up, thrust, lean in ((1, 0, 0, 0), (6, 1, 0, 0.3), (9, 0.8, 0.5, 0.7), (12, 0.2, 1, 1), (15, 0.15, 0.9, 0.9),
                                (20, 0.1, 0.5, 0.5), (28, 0, 0, 0)):
        bc.key_rot(P["upper_arm.L"], f, x=-(30 * thrust + 10 * up), z=10 * thrust)
        bc.key_rot(P["forearm.L"], f, x=-(25 * thrust))
        bc.key_rot(P["chest"], f, x=-6 * lean, y=-16 * lean)
        bc.key_rot(P["spine"], f, x=-3 * lean, y=-6 * lean)
        bc.key_rot(P["head"], f, y=12 * lean)


CLIPS = {"Walk": bc.walk_keys, "Run": bc.run_keys, "Jump": bc.jump_keys, "Hit": bc.hit_keys, "Frost": frost_keys}
arm.animation_data_create()
keep_act = arm.animation_data.action
have = {t.name for t in arm.animation_data.nla_tracks} | ({keep_act.name.split("_")[0]} if keep_act else set())
for name, fn in CLIPS.items():
    if name in have:
        print(f"RINNE_GAME keeps her own {name}")
        continue
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    bc.reset_pose(arm)
    fn(arm)
    act.use_fake_user = True
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, int(act.frame_range[0]), act)
    track.mute = True
arm.animation_data.action = keep_act
bc.reset_pose(arm)


# ---- the crescent staff, the hand closed round it, and the arm that carries it (R24) --------------------
frame = staff.fist(bpy.data.objects["Hand R"], arm.data.bones["hand.R"])
rod = staff.build(arm, "hand.R", frame)
tracks = list(arm.animation_data.nla_tracks)
muted = [t.mute for t in tracks]
for t in tracks:
    t.mute = True
clips = {t.name.split("_")[0]: t.strips[0].action for t in tracks if t.strips}
if keep_act:
    clips.setdefault(keep_act.name.split("_")[0], keep_act)
for name, act in clips.items():
    if name != "Blink":
        staff.carry(arm, name, act, frame)
for t, m in zip(tracks, muted):
    t.mute = m
arm.animation_data.action = keep_act
bc.reset_pose(arm)
for ob in bpy.context.scene.objects:
    sk = ob.data.shape_keys if ob.type == "MESH" else None
    ad = sk.animation_data if sk else None
    if ad and ad.action and not ad.nla_tracks:
        t = ad.nla_tracks.new()
        t.name = ad.action.name.split("_")[0]
        t.strips.new(t.name, int(ad.action.frame_range[0]), ad.action)
        ad.action = None


# ---- export ---------------------------------------------------------------------------------------------
out.parent.mkdir(parents=True, exist_ok=True)
for o in bpy.context.scene.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_animations=True,
                          export_animation_mode="NLA_TRACKS", export_skins=True, export_morph=True,
                          export_image_format="AUTO")
bc.set_clip_extras(str(out), bc.clip_extras(CLIPS))
tris = sum(len(p.vertices) - 2 for o in bpy.context.selected_objects if o.type == "MESH" for p in o.data.polygons)
print(f"RINNE_GAME {mode}: {out.name} {os.path.getsize(out) / 1e6:.2f} MB, ~{tris} triangles before export")
