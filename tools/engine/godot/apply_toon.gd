@tool
extends Node
## Drop under an imported 3d_model_creator character (Godot 4.4+): every StandardMaterial3D on its meshes is
## swapped for toon.gdshader (or ink.gdshader with style = "ink"; textures and colours copied over) with
## toon_outline.gdshader as the next pass.
## Nothing is saved into the scene; the swap is redone in the editor and in game.

@export_enum("toon", "ink") var style := "toon"
@export var outline := true
## <= 0: the style's default (toon 0.0035, ink 0.0065 - the ink brush line is thicker)
@export var outline_thickness := 0.0
@export var outline_color := Color(0, 0, 0, 0)  ## alpha 0: the style's default colour

const TOON := preload("toon.gdshader")
const INK := preload("ink.gdshader")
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
	m.shader = INK if style == "ink" else TOON
	m.set_shader_parameter("albedo_color", src.albedo_color)
	m.set_shader_parameter("albedo_tex", src.albedo_texture)
	if src.emission_enabled and style != "ink":
		m.set_shader_parameter("emission_tex", src.emission_texture)
		m.set_shader_parameter("emission_strength", src.emission_energy_multiplier)
	if outline:
		var o := ShaderMaterial.new()
		o.shader = OUTLINE
		var ink := style == "ink"
		o.set_shader_parameter("thickness", outline_thickness if outline_thickness > 0.0 else (0.0065 if ink else 0.0035))
		o.set_shader_parameter("outline_color", outline_color if outline_color.a > 0.0 else (Color(0.05, 0.05, 0.06) if ink else Color(0.12, 0.08, 0.1)))
		m.next_pass = o
	return m
