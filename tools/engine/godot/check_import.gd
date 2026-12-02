extends SceneTree
# Prints, per imported GLB: core / spring / collider bone counts, surfaces, blend shapes, whether the
# _FACEMASK custom attribute survived, and every clip with its length (plus extras, if the importer kept them).

func _count(n: Node, cls: String) -> int:
	var c := 1 if n.is_class(cls) else 0
	for ch in n.get_children():
		c += _count(ch, cls)
	return c

func _find(n: Node, cls: String) -> Node:
	if n.is_class(cls):
		return n
	for ch in n.get_children():
		var r := _find(ch, cls)
		if r:
			return r
	return null

func _init() -> void:
	for f in DirAccess.get_files_at("res://models"):
		if not f.ends_with(".glb"):
			continue
		var scene: PackedScene = load("res://models/" + f)
		var root := scene.instantiate()
		var skel: Skeleton3D = _find(root, "Skeleton3D")
		var player: AnimationPlayer = _find(root, "AnimationPlayer")
		var mesh: MeshInstance3D = _find(root, "MeshInstance3D")
		var springs := 0
		var cols := 0
		var core := 0
		for i in skel.get_bone_count():
			var bn := skel.get_bone_name(i)
			if bn.begins_with("spring_"): springs += 1
			elif bn.begins_with("col_") or bn.begins_with("cap_"): cols += 1
			else: core += 1
		var clips := []
		for a in player.get_animation_list():
			var anim := player.get_animation(a)
			var meta := ""
			if anim.has_meta("extras"): meta = " extras=" + str(anim.get_meta("extras"))
			clips.append("%s %.2fs%s" % [a, anim.length, meta])
		var blend: int = mesh.mesh.get_blend_shape_count()
		printerr("%s: bones core=%d spring=%d colliders=%d | surfaces=%d blendshapes=%d attrs_custom0=%s" % [f, core, springs, cols, mesh.mesh.get_surface_count(), blend, str(mesh.mesh.surface_get_format(0) & Mesh.ARRAY_FORMAT_CUSTOM0 != 0)])
		printerr("   clips: ", ", ".join(clips))
		root.free()
	quit()
