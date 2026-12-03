// Ink-wash shading matching the comparison page (site/js/viewer.js setShading('ink')): the albedo's luminance
// becomes ink tones on paper, only true reds survive as the one vermilion accent, three hard light bands
// (0.235 / 0.588 / 1.0) and a dry-brush paper grain. Pair with toon_outline.gdshader (thicker, near-black).
shader_type spatial;
render_mode diffuse_lambert, specular_disabled, cull_disabled;  // GLB materials are double-sided (open sleeves, umbrella)

uniform vec4 albedo_color : source_color = vec4(1.0);
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, hint_default_white;
uniform vec3 band_levels = vec3(0.235, 0.588, 1.0);
uniform vec3 ink : source_color = vec3(0.07, 0.07, 0.08);
uniform vec3 paper : source_color = vec3(0.97, 0.95, 0.9);
uniform vec3 vermilion : source_color = vec3(0.72, 0.14, 0.11);
// ink paintings have wash-grey shadows, never black: a share of the tone is emitted so the darkest band stays
// readable whatever ambient light the scene has (the page's ink preset gets this from a strong sky light)
uniform float wash_floor = 0.35;

void fragment() {
	vec3 c = albedo_color.rgb * texture(albedo_tex, UV).rgb;
	float lum = dot(c, vec3(0.299, 0.587, 0.114));
	float redness = smoothstep(0.25, 0.4, c.r - max(c.g, c.b));  // only true reds, not skin or straw
	vec3 tone = mix(ink, paper, smoothstep(0.015, 0.6, lum));
	ALBEDO = mix(tone, vermilion, redness);
	float g = fract(sin(dot(floor(FRAGCOORD.xy * 0.75), vec2(12.9898, 78.233))) * 43758.5453);
	ALBEDO *= 0.9 + 0.1 * g;  // paper grain / dry brush
	EMISSION = ALBEDO * wash_floor;
}

void light() {
	float hl = dot(NORMAL, LIGHT) * 0.5 + 0.5;
	float band = hl < 0.3333 ? band_levels.x : (hl < 0.6667 ? band_levels.y : band_levels.z);
	float shadow = ATTENUATION < 0.5 ? band_levels.x / band : 1.0;
	DIFFUSE_LIGHT += band * shadow * LIGHT_COLOR / PI;
}
