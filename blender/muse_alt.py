"""Game build of the alternative-line Kurumi (art/muse/alt/kurumi-aNN/Kurumi-ANN-Game.glb): this game's moves into that finished file.

    blender -b --factory-startup --python-exit-code 1 -P blender/muse_alt.py -- art/muse/alt/kurumi-a81/Kurumi-A81-Game.glb assets/models/muse/kurumi-game.glb

That file comes thinned, with one atlas, spring bones and a flintlock in a closed hand (tools/muse/alt/gamebuild.py), but with old clips. Its rig has the
19 body bones of this repo, so the moves of muse_moves.py fit; they are keyed on its own rest pose here and grafted in (glb_clips.py): meshes, textures
and the Blink clip stay byte for byte as they are. Then pack: PACK_DIR=... node tools/pack/pack_game.mjs kurumi-game kurumi-game_lod1

An unofficial, non-commercial fan work: see the NOTICE.md next to the source.
"""
from __future__ import annotations

import os
import shutil
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_character as bc  # noqa: E402
import glb_clips  # noqa: E402
from muse_moves import HELD, KURUMI  # noqa: E402

src, out = (os.path.abspath(p) for p in sys.argv[sys.argv.index("--") + 1:][:2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
arm.animation_data_clear()
for act in list(bpy.data.actions):
    if not act.name.startswith("Blink"):
        bpy.data.actions.remove(act)
# (only the 19 body bones are keyed: without the meshes, and without the springs and colliders, which the game moves, this takes seconds)
for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for b in [b for b in arm.data.edit_bones if b.name.startswith(("spring_", "cap_"))]:
    arm.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode="OBJECT")
for b in arm.pose.bones:
    b.matrix_basis = Matrix()
bpy.context.view_layer.update()

# the pistol in the space of the hand's bone: its drawing (tools/muse/alt/flintlock.json, 801 px to a height) runs along the hand (bone's y), toward the
# palm (x) and down the grip (z). Columns: across, up the grip, along the barrel
HELD["frame"] = Matrix.Translation(Vector((9.7, 21, 12)) / 801) @ Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_4x4()

os.makedirs(os.path.dirname(out), exist_ok=True)
tmp = out + ".new"
shutil.copy(src, tmp)
doc, _ = glb_clips.read(src)
rest = {n.get("name"): n for n in doc["nodes"]}
stale = [a["name"] for a in doc["animations"] if a["name"] not in KURUMI and a["name"] != "Blink"]
assert not stale, f"clips this game has no use for: {stale}"
bc.graft_clips(arm, KURUMI, list(KURUMI), [tmp])

# a move is only right on the same rest pose
doc, _ = glb_clips.read(tmp)
assert {n.get("name"): n for n in doc["nodes"]} == rest
os.replace(tmp, out)
print(f"MUSE_ALT {os.path.basename(src)} -> {out}: {os.path.getsize(out) / 1e6:.2f} MB, clips {[a['name'] for a in doc['animations']]}")
