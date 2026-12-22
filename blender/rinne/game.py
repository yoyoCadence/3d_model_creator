"""Game build of 霜月璃音: the game's shared clips, her signature cast, and her crescent staff.

  blender -b --python-exit-code 1 -P blender/rinne/game.py -- art/original/rinne/Rinne.glb assets/models/rinne/rinne.glb [player|lod1]

- the rig is the shared Muse base (this repo's 19-bone naming, front = -Y), so build_character.py's Run /
  Jump / Hit drive it unchanged; her own Idle / Wave / Walk / Blink stay
- `Frost` (hit frame 12): the staff swung up and thrust at the target, the free hand forward - the game
  launches an ice bolt at the hit frame (viewer.js RANGED.Frost)
- a crescent staff in the right hand (riding the hand bone; shaft along the fingers so the crescent leads
  the thrust)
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

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = Path(argv[0]).resolve(), Path(argv[1]).resolve()
mode = argv[2] if len(argv) > 2 else "player"
LOD1 = mode == "lod1"
HOLD_BEND = float(os.environ.get("HOLD_BEND", "70"))   # degrees about the forearm's local X in the carrying clips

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
        bc.key_rot(P["upper_arm.R"], f, x=-(55 * up + 80 * thrust), z=-10 * up + 4 * thrust)
        bc.key_rot(P["forearm.R"], f, x=-(60 * up + 10 * thrust))
        bc.key_rot(P["hand.R"], f, x=-15 * up + 10 * thrust)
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


def hold_staff(action, bend):
    """Carrying clips: bend the right elbow forward so the fist is in front and the staff stands upright
    (an offset multiplied onto every forearm.R rotation key of the clip)."""
    from mathutils import Quaternion
    off = Quaternion((1, 0, 0), math.radians(bend))
    path = 'pose.bones["forearm.R"].rotation_quaternion'
    curves = [action.fcurves.find(path, index=i) for i in range(4)]
    if not all(curves):
        curves = [action.fcurves.find(path, index=i) or action.fcurves.new(path, index=i, action_group="forearm.R")
                  for i in range(4)]
        for i, c in enumerate(curves):
            if not c.keyframe_points:
                c.keyframe_points.insert(1, (1, 0, 0, 0)[i])
    frames = sorted({round(k.co.x, 3) for c in curves for k in c.keyframe_points})
    for f in frames:
        q = Quaternion([c.evaluate(f) for c in curves])
        q2 = q @ off
        for i, c in enumerate(curves):
            c.keyframe_points.insert(f, q2[i], options={"REPLACE"})


for t in arm.animation_data.nla_tracks:
    if t.name.split("_")[0] in ("Idle", "Walk", "Run", "Jump", "Hit"):
        for st in t.strips:
            hold_staff(st.action, HOLD_BEND)
if keep_act and keep_act.name.split("_")[0] in ("Idle", "Walk", "Run", "Jump", "Hit"):
    hold_staff(keep_act, HOLD_BEND)
for ob in bpy.context.scene.objects:
    sk = ob.data.shape_keys if ob.type == "MESH" else None
    ad = sk.animation_data if sk else None
    if ad and ad.action and not ad.nla_tracks:
        t = ad.nla_tracks.new()
        t.name = ad.action.name.split("_")[0]
        t.strips.new(t.name, int(ad.action.frame_range[0]), ad.action)
        ad.action = None


# ---- the crescent staff ---------------------------------------------------------------------------------
STAFF_TILT = ("X", -100.0)   # shaft across the fist: upright when the forearm is bent forward, raised overhead in the cast


def srgb(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def staff():
    """Silver-white shaft with navy wraps, an ice-crystal crescent and a deep blue stone at the head.
    Local frame: +Y along the shaft (the hand bone's axis, toward the fingertips), crescent opening forward."""
    bm = bmesh.new()
    part = bm.verts.layers.int.new("part")                       # 0 shaft, 1 wrap, 2 crystal, 3 stone
    PARTS = {}

    def add(made, rgb, light=True):
        pid = PARTS.setdefault(rgb, len(PARTS))
        for v in made["verts"]:
            v[part] = pid

    def cone(r1, r2, depth, y, rgb, seg=10):
        made = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth)
        bmesh.ops.transform(bm, matrix=Matrix.Translation((0, y, 0)) @ Matrix.Rotation(-math.pi / 2, 4, "X"), verts=made["verts"])
        add(made, rgb)

    shaft, wrap, crystal, stone = (0.86, 0.89, 0.95), (0.10, 0.15, 0.32), (0.56, 0.82, 0.96), (0.18, 0.43, 0.82)
    cone(0.0042, 0.0036, 0.40, 0.08, shaft)                       # shaft from behind the fist to the head
    for y in (-0.10, 0.0, 0.24):
        cone(0.0050, 0.0050, 0.012, y, wrap)                      # navy wraps / grip
    cone(0.0058, 0.0030, 0.020, -0.128, shaft)                    # butt cap
    # crescent: a flat ring segment in the shaft's plane, opening forward (+Y), around the stone
    seg = 24
    ring = []
    for i in range(seg + 1):
        a = math.radians(-150 + 300 * i / seg)
        ro, ri = 0.034, 0.022
        cx, cy = 0.0, 0.31
        po = Vector((math.sin(a) * ro, cy - math.cos(a) * ro * 1.05 + 0.034, 0))
        pi_ = Vector((math.sin(a) * ri * 1.05, cy - math.cos(a) * ri + 0.040, 0))
        ring.append((po, pi_))
    layers = []
    for z in (-0.0032, 0.0032):
        layers.append([(bm.verts.new(po + Vector((0, 0, z))), bm.verts.new(pi_ + Vector((0, 0, z)))) for po, pi_ in ring])
    for L in layers:
        for i in range(seg):
            bm.faces.new((L[i][0], L[i + 1][0], L[i + 1][1], L[i][1]))
    for i in range(seg):
        for k in (0, 1):
            bm.faces.new((layers[0][i][k], layers[0][i + 1][k], layers[1][i + 1][k], layers[1][i][k]))
    cid = PARTS.setdefault(crystal, len(PARTS))
    for L in layers:
        for vo, vi in L:
            vo[part] = cid
            vi[part] = cid
    gem = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.0105)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((0, 0.338, 0)) @ Matrix.Diagonal((1, 1.25, 1, 1)), verts=gem["verts"])
    add(gem, stone)
    me = bpy.data.meshes.new("Crescent staff")
    bm.to_mesh(me)
    bm.free()
    by_id = {pid: rgb for rgb, pid in PARTS.items()}
    lookup = {i: by_id[a.value] for i, a in enumerate(me.attributes["part"].data)}
    col = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    key = Vector((-0.36, -0.9, 0.63)).normalized()
    for poly in me.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            rgb = lookup.get(vi, shaft)
            n = me.vertices[vi].normal
            t = max(0.0, min(1.0, (n.dot(key) + 0.1) / 0.4))
            k = 0.6 + 0.4 * t
            col.data[li].color = (srgb(rgb[0]) * k, srgb(rgb[1]) * k, srgb(rgb[2]) * k, 1.0)
    m = bpy.data.materials.new("Crescent staff")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o_ = nt.nodes.new("ShaderNodeOutputMaterial")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(vc.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], o_.inputs["Surface"])
    me.materials.append(m)
    ob = bpy.data.objects.new("Crescent staff", me)
    bpy.context.scene.collection.objects.link(ob)
    hand = arm.data.bones["hand.R"]
    ob.parent, ob.parent_type, ob.parent_bone = arm, "BONE", "hand.R"
    bpy.context.view_layer.update()
    # held upright at rest: the shaft turned ~100 deg from the fingers (STAFF_TILT), the grip in the fist
    ob.matrix_world = (arm.matrix_world @ hand.matrix_local @ Matrix.Translation((0, 0.030, 0.0)) @
                       Matrix.Rotation(math.radians(STAFF_TILT[1]), 4, STAFF_TILT[0]))
    return ob


rod = staff()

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
