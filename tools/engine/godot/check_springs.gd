extends SceneTree
# Attaches Godot's SpringBoneSimulator3D to the first spring_* chain of each character, drags the body
# sideways and reports how far the chain tip swings (read in skeleton_updated: modifier results are
# only visible there).
var rows := []

func _find(n: Node, cls: String) -> Node:
	if n.is_class(cls):
		return n
	for ch in n.get_children():
		var r := _find(ch, cls)
		if r:
			return r
	return null

func _initialize() -> void:
	for f in ["anvil.glb", "cocoa.glb", "sora.glb", "witch.glb"]:
		var root: Node3D = (load("res://models/" + f) as PackedScene).instantiate()
		get_root().add_child(root)
		var skel: Skeleton3D = _find(root, "Skeleton3D")
		var first := ""
		for i in skel.get_bone_count():
			if skel.get_bone_name(i).begins_with("spring_") and skel.get_bone_name(i).ends_with("_0"):
				first = skel.get_bone_name(i)
				break
		var chain := first.trim_suffix("_0")
		var sim := SpringBoneSimulator3D.new()
		skel.add_child(sim)
		sim.setting_count = 1
		sim.set_root_bone(0, skel.find_bone(first))
		sim.set_end_bone(0, skel.find_bone(chain + "_end"))
		var row := {"f": f, "skel": skel, "tip": skel.find_bone(chain + "_end"), "rest": null, "peak": 0.0, "root": root}
		skel.skeleton_updated.connect(func():
			var p: Vector3 = skel.get_bone_global_pose(row.tip).origin
			if row.rest == null:
				row.rest = p
			row.peak = max(row.peak, (p - row.rest).length()))
		rows.append(row)
	for i in 5:
		await process_frame
	for i in 40:  # drag every character sideways for 0.66 s, then stop
		for r in rows:
			if i < 20: r.root.position.x += 0.03
		await process_frame
	for r in rows:
		printerr("%s: spring chain tip swung %.3f m away from rest while the body was moved" % [r.f, r.peak])
	quit()
