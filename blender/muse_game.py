"""Game build of the Muse 時崎狂三 (Kurumi) study: reduce it, add the game's clips, export one GLB.

The source is the Muse v13 working file, rebuilt from the repo with the other agent's package
(art/muse/studies/kurumi-v13/Kurumi-v13-Rebuild.zip: `blender -b -P source/finish.py -- source/inputs master`
gives master/Kurumi-Editable.blend). This script never saves over it.

  blender -b master/Kurumi-Editable.blend -P blender/muse_game.py -- <v13 source dir> <out.glb> [player|lod1]
  blender -b -P blender/muse_game.py -- <Kurumi-vNN-Pocket.glb> <out.glb> [player|lod1]   (a finished Muse GLB)

A finished Muse GLB (v14 onwards ships Pocket / Lite / Mini builds) needs no working file: `player` keeps its
meshes as they are, `lod1` applies a generic reduction (eyes and clip-driven shape keys kept; static
shape-key sliders such as v19's body shape are baked into the mesh first so it can be decimated). glTF import
gives the bones the same rest axes as the working file, so the same clips apply. Clips the GLB already has
(v16+ ship their own Walk) are kept, not replaced; shape-key clips (Blink, expressions) stay too.

- decimation per part follows the Muse v14 Pocket build (art/muse/studies/kurumi-v14 src/lod.py, by the
  Muse agent): face, eyes and every shape-keyed mesh stay whole, the 42 forelock pieces are joined first,
  the two corneal grids are resampled at half density; `lod1` (the game's opponents) goes further
- the rig already uses this repo's 19-bone naming and front = -Y, so the shared clips from
  build_character.py (Walk, Run, Jump, Hit) drive it unchanged; her own Idle, Wave and Blink stay
- her signature move `Pistol`: an old-style pistol raised and fired one-handed (hit frame 12), the shot
  itself drawn by the game (viewer.js RANGED.Pistol)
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


EYES = ("Eyes", "Kurumi", "Curved crimson eye", "Articulated eyelids")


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


@bc.hit(12)  # the shot leaves the muzzle at full aim (frame 12): the game launches the bullet here
def pistol_keys(a):
    """Right arm swings up to point straight ahead, a sharp recoil kick at the shot, then lowers; the left
    hand stays back at the hip, the body turns side-on into the aim like a duellist."""
    for f, aim, kick, turn in ((1, 0, 0, 0), (6, 0.85, 0, 0.8), (10, 1, 0, 1), (12, 1, 1, 1), (15, 1, 0.35, 1),
                               (19, 0.9, 0, 0.8), (26, 0, 0, 0)):
        bc.key_rot(P["upper_arm.R"], f, x=-(78 * aim + 14 * kick), z=-6 * aim)
        bc.key_rot(P["forearm.R"], f, x=-6 * aim + 10 * kick)
        bc.key_rot(P["hand.R"], f, x=-8 * kick)
        bc.key_rot(P["upper_arm.L"], f, x=14 * aim, z=8 * aim)
        bc.key_rot(P["forearm.L"], f, x=-35 * aim)
        bc.key_rot(P["chest"], f, x=-4 * kick, y=-14 * turn)
        bc.key_rot(P["spine"], f, y=-6 * turn)
        bc.key_rot(P["head"], f, y=12 * turn)


CLIPS = {"Walk": bc.walk_keys, "Run": bc.run_keys, "Jump": bc.jump_keys, "Hit": bc.hit_keys, "Pistol": pistol_keys}
arm.animation_data_create()
keep = arm.animation_data.action
have = {t.name for t in arm.animation_data.nla_tracks} | ({keep.name.split("_")[0]} if keep else set())
for name, fn in CLIPS.items():
    if name in have:  # the model's own clip of that name wins (v16+ Walk)
        print(f"MUSE_GAME keeps its own {name}")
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
arm.animation_data.action = keep
bc.reset_pose(arm)
# a shape-key clip left active after a glTF import (not on an NLA track) would be dropped by the NLA export
for ob in bpy.context.scene.objects:
    sk = ob.data.shape_keys if ob.type == "MESH" else None
    ad = sk.animation_data if sk else None
    if ad and ad.action and not ad.nla_tracks:
        t = ad.nla_tracks.new()
        t.name = ad.action.name.split("_")[0]
        t.strips.new(t.name, int(ad.action.frame_range[0]), ad.action)
        ad.action = None

# ---- 2b. her flintlock: a small pistol in the right hand (rides the hand bone; barrel along the fingers) ---
from mathutils import Matrix  # noqa: E402


def flintlock():
    def mat(name, color, metal, rough):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*color, 1)
        b.inputs["Metallic"].default_value = metal
        b.inputs["Roughness"].default_value = rough
        return m

    steel, gold, wood = mat("Flintlock steel", (0.05, 0.05, 0.06), 0.9, 0.35), mat("Flintlock gold", (0.75, 0.52, 0.18), 1.0, 0.3), \
        mat("Flintlock wood", (0.16, 0.05, 0.03), 0.0, 0.6)
    me = bpy.data.meshes.new("Flintlock")
    for m_ in (steel, gold, wood):
        me.materials.append(m_)
    bm = bmesh.new()

    def part(geom_fn, mi, M):
        made = geom_fn()
        verts = made["verts"]
        bmesh.ops.transform(bm, matrix=M, verts=verts)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = mi
            f.smooth = True

    # local frame: +Y = barrel (the hand bone's axis, toward the fingertips), +Z = top of the gun
    cyl = lambda r1, r2, d: lambda: bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=r1, radius2=r2, depth=d)
    box = lambda: bmesh.ops.create_cube(bm, size=1)
    rot_y = Matrix.Rotation(-1.5708, 4, "X")  # cone axis Z -> Y
    part(cyl(0.0062, 0.0055, 0.082), 0, Matrix.Translation((0, 0.05, 0.012)) @ rot_y)      # barrel
    part(cyl(0.0075, 0.0075, 0.008), 1, Matrix.Translation((0, 0.088, 0.012)) @ rot_y)     # muzzle ring
    part(cyl(0.0075, 0.0075, 0.006), 1, Matrix.Translation((0, 0.016, 0.012)) @ rot_y)     # breech ring
    part(box, 2, Matrix.Translation((0, -0.004, -0.008)) @ Matrix.Rotation(0.45, 4, "X") @ Matrix.Diagonal((0.011, 0.016, 0.038, 1)))  # grip
    part(box, 1, Matrix.Translation((0, 0.01, 0.024)) @ Matrix.Diagonal((0.004, 0.014, 0.008, 1)))  # hammer / lock plate
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Flintlock", me)
    bpy.context.scene.collection.objects.link(ob)
    hand = arm.data.bones["hand.R"]
    ob.parent, ob.parent_type, ob.parent_bone = arm, "BONE", "hand.R"
    bpy.context.view_layer.update()
    # in the palm a little past the wrist, the gun's top turned to the back of the hand
    ob.matrix_world = arm.matrix_world @ hand.matrix_local @ Matrix.Translation((0, 0.035, 0.0)) @ Matrix.Rotation(3.1416, 4, "Y")
    return ob


gun = flintlock()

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
