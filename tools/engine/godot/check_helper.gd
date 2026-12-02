extends SceneTree
# Instance each GLB with spring_bones_from_names.gd under it, drag the body sideways, report how many chains
# and colliders the helper built and how far the chain tips swing (read in skeleton_updated).
func _initialize() -> void:
	var rows := []
	for f in DirAccess.get_files_at("res://models"):
		if not f.ends_with(".glb"):
			continue
		var root: Node3D = (load("res://models/" + f) as PackedScene).instantiate()
		var helper: Node = load("res://spring_bones_from_names.gd").new()
		root.add_child(helper)
		get_root().add_child(root)
		rows.append({"f": f, "root": root, "helper": helper})
	await process_frame  # _ready (and with it the helper's build) runs once the main loop starts
	for row in rows.duplicate():
		var f: String = row.f
		var root: Node3D = row.root
		var sim: SpringBoneSimulator3D = row.helper.simulator
		if sim == null:
			printerr("%s: no spring chains" % f)
			rows.erase(row)
			continue
		var skel: Skeleton3D = sim.get_parent()
		var tips := []
		for k in sim.setting_count:
			tips.append(sim.get_end_bone(k))
		row.sim = sim
		row.rest = {}
		row.peak = 0.0
		skel.skeleton_updated.connect(func():
			for t in tips:
				var p: Vector3 = skel.get_bone_global_pose(t).origin
				if not row.rest.has(t):
					row.rest[t] = p
				row.peak = max(row.peak, (p - row.rest[t]).length()))
	for i in 5:
		await process_frame
	for i in 40:
		for r in rows:
			if i < 20: r.root.position.x += 0.03
		await process_frame
	for r in rows:
		printerr("%s: %d chains, %d colliders, max tip swing %.3f m" % [r.f, r.sim.setting_count, r.sim.get_child_count(), r.peak])
	quit()
