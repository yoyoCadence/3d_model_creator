@tool
extends Node
## Drop under an imported 3d_model_creator character (Godot 4.4+): every StandardMaterial3D on its meshes is
## swapped for toon.gdshader (textures and colours copied over) with toon_outline.gdshader as the next pass.
## Nothing is saved into the scene; the swap is redone in the editor and in game.

@export var outline := true
@export var outline_thickness := 0.0035
@export var outline_color := Color(0.12, 0.08, 0.1)

const TOON := preload("toon.gdshader")
const OUTLINE := preload("toon_outline.gdshader")


func _ready() -> void:
	_apply(get_parent())


func _apply(n: Node) -> void:
	var mi := n as MeshInstance3D
	if mi and mi.mesh:
		for s in mi.mesh.get_surface_count():
			var src: Material = mi.get_active_material(s)
			if src is StandardMaterial3D:
				mi.set_surface_override_material(s, _toon_from(src))
	for c in n.get_children():
		_apply(c)


func _toon_from(src: StandardMaterial3D) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = TOON
	m.set_shader_parameter("albedo_color", src.albedo_color)
	m.set_shader_parameter("albedo_tex", src.albedo_texture)
	if src.emission_enabled:
		m.set_shader_parameter("emission_tex", src.emission_texture)
		m.set_shader_parameter("emission_strength", src.emission_energy_multiplier)
	if outline:
		var o := ShaderMaterial.new()
		o.shader = OUTLINE
		o.set_shader_parameter("thickness", outline_thickness)
		o.set_shader_parameter("outline_color", outline_color)
		m.next_pass = o
	return m
