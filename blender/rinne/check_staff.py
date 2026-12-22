"""Is the staff in her hand, and clear of her, in every clip? (R24; springs are not simulated here)

  blender -b --factory-startup -P blender/rinne/check_staff.py -- assets/models/rinne/rinne.glb [Run,Jump]

Prints, per clip, the largest distance from the hand to the shaft (body heights) and every mesh the staff cuts.
Exits 1 if the hand is off the shaft or the staff cuts something.
"""
import os
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args[0]))
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
staff, hand = bpy.data.objects["Crescent staff"], bpy.data.objects["Hand R"]
others = [o for o in bpy.data.objects if o.type == "MESH" and o not in (staff, hand) and not o.name.startswith("Icosphere")]
ad = arm.animation_data
clips = {t.name.split("_")[0]: t.strips[0].action for t in ad.nla_tracks if t.strips}
for t in ad.nla_tracks:
    t.mute = True


def world(o, dg):
    e = o.evaluated_get(dg)
    m = e.to_mesh()
    out = [e.matrix_world @ v.co for v in m.vertices], [tuple(p.vertices) for p in m.polygons]
    e.to_mesh_clear()
    return out


bad = False
for name in (args[1].split(",") if len(args) > 1 else [c for c in clips if c != "Blink"]):
    ad.action = clips[name]
    f0, f1 = (int(v) for v in ad.action.frame_range)
    far, cuts = 0.0, {}
    for f in range(f0, f1 + 1, max(1, (f1 - f0) // 14)):
        bpy.context.scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        mw = staff.evaluated_get(dg).matrix_world
        co = world(hand, dg)[0]
        off = sum(co, Vector()) / len(co) - mw.translation
        up = (mw.to_3x3() @ Vector((0, 1, 0))).normalized()
        far = max(far, (off - up * off.dot(up)).length)
        tree = BVHTree.FromPolygons(*world(staff, dg))
        for o in others:
            n = len(tree.overlap(BVHTree.FromPolygons(*world(o, dg))))
            if n:
                cuts.setdefault(o.name, []).append(f)
    bad |= far > 0.02 or bool(cuts)
    print(f"STAFF {name}: hand to shaft {far:.3f}, cuts {cuts or 'nothing'}")
sys.exit(1 if bad else 0)
