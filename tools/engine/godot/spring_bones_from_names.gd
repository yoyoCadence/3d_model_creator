@tool
extends Node
## Drop this node under an imported 3d_model_creator character (the GLB instance) in Godot 4.4+.
## On ready it adds a SpringBoneSimulator3D to the character's Skeleton3D with every spring_<type>..._0 ->
## spring_<type>..._end chain, and turns col_<bone>_<radius mm> bones into sphere colliders and
## cap_<name>_<radius mm> (+ cap_<name>_end) bones into capsule colliders. Nothing is saved into the scene:
## the setup is rebuilt from the bone names each time, in the editor (preview) and in game.

## chain type (prefix after "spring_") -> simulator settings
@export var presets := {
	"hair": {"stiffness": 1.2, "drag": 0.4, "gravity": 0.3},
	"cloth": {"stiffness": 0.6, "drag": 0.3, "gravity": 0.9},
	"skirt": {"stiffness": 1.6, "drag": 0.5, "gravity": 0.4},
	"robe": {"stiffness": 2.2, "drag": 0.5, "gravity": 0.8},
	"cape": {"stiffness": 1.4, "drag": 0.45, "gravity": 0.5},
}
@export var joint_radius := 0.02

var simulator: SpringBoneSimulator3D


func _ready() -> void:
	build()


func build() -> void:
	var skel := _find(get_parent(), "Skeleton3D") as Skeleton3D
	if skel == null or skel.has_node("SpringBones"):
		return
	var chains: Array[String] = []
	for i in skel.get_bone_count():
		var b := skel.get_bone_name(i)
		if b.begins_with("spring_") and b.ends_with("_0"):
			chains.append(b.trim_suffix("_0"))
	if chains.is_empty():
		return
	simulator = SpringBoneSimulator3D.new()
	simulator.name = "SpringBones"
	skel.add_child(simulator)  # no owner: rebuilt at runtime, never written into the scene file
	simulator.setting_count = chains.size()
	for k in chains.size():
		var p: Dictionary = presets.get(_type_of(chains[k]), presets["cloth"])
		simulator.set_root_bone(k, skel.find_bone(chains[k] + "_0"))  # by index: names do not resolve here
		simulator.set_end_bone(k, skel.find_bone(chains[k] + "_end"))
		simulator.set_stiffness(k, p.stiffness)
		simulator.set_drag(k, p.drag)
		simulator.set_gravity(k, p.gravity)
		simulator.set_radius(k, joint_radius)
		simulator.set_enable_all_child_collisions(k, true)
	for i in skel.get_bone_count():
		var b := skel.get_bone_name(i)
		var r := float(b.get_slice("_", b.get_slice_count("_") - 1)) / 1000.0
		if b.begins_with("col_"):
			var s := SpringBoneCollisionSphere3D.new()
			s.name = b
			s.set_bone(i)
			s.radius = r
			simulator.add_child(s)
		elif b.begins_with("cap_") and not b.ends_with("_end"):
			var end := skel.find_bone(b.substr(0, b.rfind("_")) + "_end")
			var length := skel.get_bone_rest(end).origin.length()  # the end bone sits at the capsule's far end
			var c := SpringBoneCollisionCapsule3D.new()
			c.name = b
			c.set_bone(i)
			c.radius = r
			c.height = length + 2.0 * r
			c.position_offset = Vector3(0, length * 0.5, 0)  # bones point along +Y
			simulator.add_child(c)


func _type_of(chain: String) -> String:
	for t in presets:
		if chain.begins_with("spring_" + t):
			return t
	return "cloth"


func _find(n: Node, cls: String) -> Node:
	if n == null:
		return null
	if n.is_class(cls):
		return n
	for ch in n.get_children():
		var r := _find(ch, cls)
		if r:
			return r
	return null
