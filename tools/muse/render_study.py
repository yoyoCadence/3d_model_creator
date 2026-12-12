"""Render a freshly imported GLB in a neutral studio."""
import os
import sys
from pathlib import Path
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
asset = Path(args[0]).resolve()
out = Path(args[1]).resolve()
out.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(asset))
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = int(os.getenv("MUSE_SAMPLES", "34"))
scene.cycles.use_denoising = False
scene.render.resolution_x = 540
scene.render.resolution_y = 760
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium Low Contrast"
scene.world = bpy.data.worlds.new("Neutral studio")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (.095, .105, .12, 1)
bg.inputs["Strength"].default_value = .41


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def lamp(name, position, power, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.size, data.color = power, size, color
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = position
    aim(obj, (0, 0, .65))


lamp("Key", (-1.3, -2.2, 2.6), 127, 2.6, (1, .92, .89))
lamp("Fill", (1.55, -2, 1.48), 103, 2.5, (.90, .95, 1))
lamp("Rim", (1.6, 2.0, 2.4), 125, 2.5, (.98, .90, 1))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.003))
floor = bpy.data.materials.new("Slate studio")
floor.diffuse_color = (.095, .102, .112, 1.0)
bpy.context.object.data.materials.append(floor)

rig = next((obj for obj in scene.objects if obj.type == "ARMATURE"), None)
camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = "ORTHO"

views = {
    "front": ((0, -3.4, .61), (0, 0, .50), 1.11, 1),
    "portrait": ((0, -3.4, .877), (0, 0, .877), .305, 1),
    "face_left": ((-2.4, -2.4, .877), (0, 0, .877), .305, 1),
    "face_right": ((2.40, -2.40, .877), (0, 0, .877), .305, 1),
    "opposite_side": ((-3.40, 0, .877), (0, 0, .877), .305, 1),
    "head_side": ((3.40, 0, .877), (0, 0, .877), .305, 1),
    "reference_side": ((3.37, -.47, .877), (0, 0, .877), .305, 1),
    "head_back": ((0, 3.4, .877), (0, 0, .877), .305, 1),
    "clay": ((2.40, -2.40, .877), (0, 0, .877), .305, 1),
    "angle": ((1.09, -3.3, .89), (0, 0, .50), 1.11, 1),
    "side": ((3.4, 0, .52), (0, 0, .50), 1.11, 1),
    "back": ((0, 3.4, .52), (0, 0, .50), 1.11, 1),
}
clay = bpy.data.materials.new("Neutral sculpt")
clay.use_nodes = True
clay_shader = clay.node_tree.nodes.get("Principled BSDF")
clay_shader.inputs["Base Color"].default_value = (.44,.43,.41,1)
clay_shader.inputs["Roughness"].default_value = .72
for name in args[2:] or ("portrait", "face_left", "face_right", "head_side", "opposite_side", "reference_side", "head_back", "front", "side", "back"):
    scene.view_layers[0].material_override = clay if name == "clay" else None
    scene.render.film_transparent = name in ("portrait", "reference_side", "head_side", "opposite_side", "head_back", "face_right", "face_left")
    position, target, scale, frame = views[name]
    targets = [*scene.objects, *bpy.data.shape_keys]
    for obj in targets:
        data = obj.animation_data
        if data and len(data.nla_tracks):
            data.action = None
            for track in data.nla_tracks:
                track.mute = True
    camera.location = position
    aim(camera, target)
    camera.data.ortho_scale = scale
    scene.frame_set(frame)
    if rig:
        for bone in rig.pose.bones:
            bone.matrix_basis.identity()
    for keys in bpy.data.shape_keys:
        for key in keys.key_blocks[1:]:
            key.value = 0.
    bpy.context.view_layer.update()
    scene.render.filepath = str(out / (name + ".png"))
    bpy.ops.render.render(write_still=True)
