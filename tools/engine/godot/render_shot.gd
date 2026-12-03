extends SceneTree
# Render one character (optionally with apply_toon.gd) and save a PNG. Needs a display: run under Xvfb with the
# OpenGL compatibility renderer, e.g.
#   xvfb-run -a godot --audio-driver Dummy --rendering-driver opengl3 --resolution 480x600 --path . \
#     --script res://render_shot.gd -- sora.glb out.png toon
# Render one character with a camera + light and save the viewport image.
func _initialize() -> void:
	var w := get_root()
	var ch: Node3D = (load("res://models/" + OS.get_cmdline_user_args()[0]) as PackedScene).instantiate()
	w.add_child(ch)
	var mode: String = OS.get_cmdline_user_args()[2] if OS.get_cmdline_user_args().size() > 2 else "pbr"
	if mode == "toon" or mode == "ink":
		var t: Node = load("res://apply_toon.gd").new()
		t.style = mode
		ch.add_child(t)
	var cam := Camera3D.new()
	cam.fov = 30
	w.add_child(cam)
	cam.look_at_from_position(Vector3(1.6, 1.3, 3.6), Vector3(0, 0.85, 0))
	var sun := DirectionalLight3D.new()
	w.add_child(sun)
	sun.look_at_from_position(Vector3(2.2, 3.2, 2.6), Vector3.ZERO)
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.945, 0.92, 0.866) if mode == "ink" else Color(0.16, 0.17, 0.2)  # paper for ink
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.5, 0.52, 0.58)
	w.add_child(env)
	for i in 8:
		await process_frame
	var img := w.get_texture().get_image()
	img.save_png(OS.get_cmdline_user_args()[1])
	printerr("saved ", img.get_size())
	quit()
