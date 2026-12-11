// Liquid glass: per-material frost and saturation under a thick, polished rim.
//
// The rim occupies a fraction of the slab's shorter side, with logical-pixel
// limits. Its convex squircle surface (h^4 = 1 - (1 - x)^4) refracts at index
// 1.5 through a slab 1.35 times as thick as the rim is wide. Starting at the
// profile's strongest bend gives the exposed side finite optical thickness;
// the bend then relaxes across the bevel, magnifying towards the outer edge.
// Each backdrop is sampled once, without chromatic dispersion. The rim and
// flat middle both retain the material's clarity.
// A broad, backdrop-coloured reflection fades inward across the full rim
// width, under a thin polished edge. Directional lighting rolls softly
// between the straight edges without concentrating into corner hotspots.
// Sub-LSB dither prevents visible grain or banding.
//
// A selection lens is a second rounded glass set into the slab, with its own
// tint and refraction, but only a faint line on its lit side, not a bevel
// reflection. Its clip box cuts off rows that have scrolled partly out of a list.

#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_texcoord;

uniform sampler2D tex; // blurred backdrop, one texel per framebuffer pixel
uniform sampler2D sharp; // the same backdrop, unblurred
uniform vec2 tex_size;
uniform vec2 position; // glass box in framebuffer pixels
uniform vec2 size;
uniform vec4 radius; // top-left, top-right, bottom-left, bottom-right
uniform float rim_fraction;
uniform float rim_min; // framebuffer pixels
uniform float rim_max;
uniform float refraction;
uniform float specular;
uniform float edge; // brightness of the broad environment reflection
uniform vec2 light; // unit vector towards the light
uniform float dim;
uniform float clarity; // how much of the unblurred backdrop the middle shows, 0..1
uniform float saturation;
uniform vec4 tint; // straight alpha
uniform float alpha;
uniform float scale; // framebuffer pixels per logical pixel
uniform vec2 lens_position; // lens box in framebuffer pixels; zero size for none
uniform vec2 lens_size;
uniform float lens_radius;
uniform float lens_bezel;
uniform vec4 lens_tint; // straight alpha
uniform vec4 lens_clip; // x, y, width, height in framebuffer pixels; zero size for none

const float IOR = 1.5;

// Signed distance to a rounded box centred on the origin, negative inside,
// and the direction out of the box.
float box_distance(vec2 p, vec2 half_size, float r, out vec2 outward) {
	vec2 side = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
	vec2 q = abs(p) - half_size + r;
	if (q.x > 0.0 && q.y > 0.0) {
		outward = side * normalize(q);
		return length(q) - r;
	}
	outward = q.x > q.y ? vec2(side.x, 0.0) : vec2(0.0, side.y);
	return max(q.x, q.y) - r;
}

// Slope of the squircle surface at profile position x, from its vertical side
// at 0 to its flat top at 1.
float rim_slope(float x) {
	float u = 1.0 - x;
	return u * u * u * pow(1.0 - u * u * u * u, -0.75);
}

// How far inwards the backdrop seen at rim position x lies, in slab thicknesses.
float rim_shift(float x, float slope) {
	float u = 1.0 - x;
	float height = pow(1.0 - u * u * u * u, 0.25);
	vec3 ray = refract(vec3(0.0, 0.0, -1.0), normalize(vec3(slope, 0.0, 1.0)), 1.0 / IOR);
	return ray.x / ray.z * height;
}

// Bend the material's backdrop without changing its clarity. Redistributing
// the squircle profile by x² spreads its bend across the bevel. Start near
// the maximum shift, at 0.025, so the exposed glass side has finite thickness
// and magnifies outwards instead of pinching the backdrop at the silhouette.
// The thicker optical slab raises maximum displacement: keep rim_reach() in
// glass_data.c in step with the 1.35 multiplier.
void through_rim(float depth, float rim, vec2 outward, inout vec2 shift) {
	float x = clamp(depth / rim, 0.0, 1.0);
	float profile = mix(0.025, 1.0, x * x);
	float slope = rim_slope(profile);
	shift -= outward * rim * refraction * 1.35 * rim_shift(profile, slope) / tex_size;
}

// The backdrop at uv, with the material's clarity everywhere, including rims.
vec3 see_through(vec2 uv) {
	return mix(texture2D(tex, uv).rgb, texture2D(sharp, uv).rgb, clarity);
}

// How brightly an edge facing `outward` catches the light: most where it faces
// the light, and again, weaker, on the opposite side. Saturate at the best-lit
// straight edge's alignment, so a corner cannot catch a brighter hotspot.
float lit(vec2 outward) {
	float facing = dot(outward, light);
	float straight = max(abs(light.x), abs(light.y));
	return smoothstep(0.0, straight, facing)
		+ 0.35 * smoothstep(0.0, straight, -facing);
}

// Directional reflection weights: a full-width bevel band and a separate
// 1–1.5 logical-pixel polished line. Neither has ambient whitening.
vec2 rim_light(float depth, float rim, vec2 outward) {
	if (rim <= 0.0) {
		return vec2(0.0);
	}
	float depth_in = max(depth, 0.0);
	float line = 1.0 - smoothstep(0.5 * scale, 1.5 * scale, depth_in);
	float band = 1.0 - smoothstep(0.0, rim, depth_in);
	return vec2(band, line) * lit(outward);
}

// How much of the pixel lies inside the lens's clip box: all of it without one.
float clip_cover() {
	if (lens_clip.z <= 0.0 || lens_clip.w <= 0.0) {
		return 1.0;
	}
	vec2 inside = min(gl_FragCoord.xy - lens_clip.xy, lens_clip.xy + lens_clip.zw - gl_FragCoord.xy);
	return clamp(min(inside.x, inside.y) + 0.5, 0.0, 1.0);
}

void main() {
	vec2 half_size = size * 0.5;
	vec2 p = gl_FragCoord.xy - position - half_size;
	float corner = p.y < 0.0 ? (p.x < 0.0 ? radius.x : radius.y)
		: (p.x < 0.0 ? radius.z : radius.w);
	float r = min(corner, min(half_size.x, half_size.y));
	vec2 outward;
	float d = box_distance(p, half_size, r, outward);
	float coverage = clamp(0.5 - d, 0.0, 1.0);
	if (coverage <= 0.0) {
		discard;
	}

	// The rim's slope follows a box at least as round as the rim is wide, so a
	// sharp corner does not crease the refraction along its diagonal.
	float rim = min(clamp(rim_fraction * min(size.x, size.y), rim_min, rim_max),
		min(half_size.x, half_size.y));
	box_distance(p, half_size, max(r, rim), outward);
	float depth = -d;
	vec2 uv = gl_FragCoord.xy / tex_size;

	vec2 shift = vec2(0.0);
	if (rim > 0.0 && depth < rim) {
		through_rim(depth, rim, outward, shift);
	}

	float lens_cover = 0.0;
	float lens_depth = 0.0;
	vec2 lens_outward = vec2(0.0);
	float lens_rim = 0.0;
	float cut = clip_cover();
	if (lens_size.x > 0.0 && lens_size.y > 0.0 && cut > 0.0) {
		vec2 lens_half = lens_size * 0.5;
		vec2 q = gl_FragCoord.xy - lens_position - lens_half;
		float lens_r = min(lens_radius, min(lens_half.x, lens_half.y));
		float lens_d = box_distance(q, lens_half, lens_r, lens_outward);
		lens_cover = clamp(0.5 - lens_d, 0.0, 1.0) * cut;
		lens_depth = -lens_d;
		lens_rim = min(lens_bezel, min(lens_half.x, lens_half.y));
		box_distance(q, lens_half, max(lens_r, lens_rim), lens_outward);
		if (cut >= 0.5 && lens_depth > 0.0 && lens_depth < lens_rim) {
			through_rim(lens_depth, lens_rim, lens_outward, shift);
		}
	}

	vec3 color = see_through(uv + shift);

	// Darken bright backdrops so light text on the glass stays legible, then
	// tint: the slab, and over it the lens.
	float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
	color = mix(vec3(luma), color, saturation);
	color *= 1.0 - dim * smoothstep(0.2, 1.0, luma);
	color = mix(color, tint.rgb, tint.a);
	color = mix(color, lens_tint.rgb, lens_tint.a * lens_cover);

	vec2 reflection = rim_light(depth, rim, outward);
	float highlight = edge * reflection.x + specular * reflection.y;
	// Selections catch only a faint line facing the light, never a white frame.
	float lens_line = rim_light(lens_depth, lens_rim, lens_outward).y;
	highlight += 0.15 * specular * lens_line * lens_cover
		* step(0.0, dot(lens_outward, light));
	// Screen with the backdrop's own colour: lift the rim without bleaching it.
	color += color * (vec3(1.0) - color) * clamp(highlight, 0.0, 1.0);

	// Stable interleaved gradient noise: at most half an 8-bit code value.
	float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	color = clamp(color + vec3((noise - 0.5) / 255.0), 0.0, 1.0);

	gl_FragColor = vec4(color, 1.0) * (coverage * alpha);
}
