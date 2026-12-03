// Inverted-hull outline (next_pass of the toon material): back faces pushed out along the normal in view
// space, scaled by depth so the line keeps a constant width on screen (like three.js OutlineEffect).
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;

uniform vec4 outline_color : source_color = vec4(0.12, 0.08, 0.1, 1.0);
uniform float thickness = 0.0035;

void vertex() {
	vec4 view_pos = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	vec3 view_n = normalize((MODELVIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	view_pos.xyz += view_n * thickness * -view_pos.z;
	POSITION = PROJECTION_MATRIX * view_pos;
}

void fragment() {
	ALBEDO = outline_color.rgb;
}
