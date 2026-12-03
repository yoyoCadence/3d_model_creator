// Anime toon shading matching the comparison page (site/js/viewer.js setShading('toon')):
// three hard bands from the half-Lambert term (0.353 / 0.686 / 1.0, like the page's 3-texel ramp),
// a cool fresnel rim on top, emissive kept. Applied by apply_toon.gd, which copies the GLB's textures in.
shader_type spatial;
render_mode diffuse_lambert, specular_disabled, cull_disabled;  // GLB materials are double-sided (open sleeves, umbrella)

uniform vec4 albedo_color : source_color = vec4(1.0);
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, hint_default_white;
uniform sampler2D emission_tex : source_color, filter_linear_mipmap, hint_default_black;
uniform float emission_strength = 1.0;
uniform vec3 band_levels = vec3(0.353, 0.686, 1.0);
uniform vec3 rim_color : source_color = vec3(0.55, 0.6, 0.7);
uniform float rim_strength = 0.45;

void fragment() {
	ALBEDO = albedo_color.rgb * texture(albedo_tex, UV).rgb;
	float rim = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 4.0);
	EMISSION = texture(emission_tex, UV).rgb * emission_strength + rim_color * smoothstep(0.35, 0.6, rim) * rim_strength;
}

void light() {
	float hl = dot(NORMAL, LIGHT) * 0.5 + 0.5;
	float band = hl < 0.3333 ? band_levels.x : (hl < 0.6667 ? band_levels.y : band_levels.z);
	// shadows still darken (ATTENUATION), but snapped to the lowest band so they stay flat like cel shading
	float shadow = ATTENUATION < 0.5 ? band_levels.x / band : 1.0;
	DIFFUSE_LIGHT += band * shadow * LIGHT_COLOR / PI;
}
