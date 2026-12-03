// Inverted-hull outline (next_pass of the toon / ink material): back faces pushed out along the normal so the
// line keeps a constant width on screen. `thickness` is in NDC units like three.js OutlineEffect
// (offset = thickness * w in clip space), hence the depth / projection-scale factor.
// The push is applied to VERTEX in model space and Godot does the projection: writing POSITION directly
// skips the engine's own depth-convention handling (reversed-Z since 4.3) and the hull then wins depth
// tests it should lose - black patches over thin cloth such as sleeves and umbrellas.
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;

uniform vec4 outline_color : source_color = vec4(0.12, 0.08, 0.1, 1.0);
uniform float thickness = 0.0035;

void vertex() {
	float view_depth = -(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z;
	float push = thickness * abs(view_depth / PROJECTION_MATRIX[1][1]);  // metres; abs: P[1][1] is negative when Godot renders y-flipped
	float model_scale = length(MODELVIEW_MATRIX[0].xyz);            // view space is rigid: only the model scales
	VERTEX += normalize(NORMAL) * push / max(model_scale, 1e-6);
}

void fragment() {
	ALBEDO = outline_color.rgb;
}
