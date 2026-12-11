#ifndef TYPES_FX_GLASS_DATA_H
#define TYPES_FX_GLASS_DATA_H

/*
 * Liquid glass: a material softens and colours the backdrop inside a rounded
 * slab. Its convex squircle rim bends and magnifies the material's backdrop.
 * A broad environment-reflection band fades inward, with a brighter edge and
 * soft directional lighting without corner hotspots.
 * Rim width is a fraction of the shorter side, clamped in logical pixels. A
 * selection lens has its own tint and a fixed-width rim of the same shape.
 * Sub-LSB dither prevents banding without visible grain.
 */
enum glass_material {
	GLASS_MATERIAL_CLEAR,
	GLASS_MATERIAL_FROSTED,
	GLASS_MATERIAL_FROSTED_INACTIVE,
	GLASS_MATERIAL_COUNT,
};

struct glass_data {
	float frost; // blur strength 0..1, scaling the scene's blur
	float clarity; // unblurred backdrop in the middle: 0 frosted, 1 clear
	float saturation; // backdrop saturation multiplier, 1 = unchanged
	float dim; // darkening of bright backdrops, 0..1
	float tint[4]; // straight-alpha RGBA mixed over the backdrop
	float rim; // rim width as a fraction of the slab's shorter side
	float rim_min; // minimum rim width, logical px
	float rim_max; // maximum rim width, logical px
	float refraction; // multiplier on the displacement through the rim
	float specular; // brightness of the rim light, 0..1
	float edge; // brightness of the broad reflected rim band, 0..1
	float light_angle; // degrees clockwise from the top
	float lens_bezel; // width of a lens's rim, logical px
	float lens_tint[4]; // straight-alpha RGBA inside a lens
};

struct glass_data glass_data_get_default(enum glass_material material);

/*
 * How far from itself glass `width` by `height` samples its backdrop: as far
 * as its rim refracts and, with a lens `lens_width` by `lens_height` set into
 * it (0 by 0 for none), the lens's rim too. Sizes, and the result, are in
 * pixels `scale` to a logical pixel.
 */
float glass_data_reach(const struct glass_data *glass, float scale, float width, float height,
		float lens_width, float lens_height);

#endif
