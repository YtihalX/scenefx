#include <assert.h>
#include <math.h>

#include "scenefx/types/fx/glass_data.h"

struct glass_data glass_data_get_default(enum glass_material material) {
	assert(material >= 0 && material < GLASS_MATERIAL_COUNT);
	struct glass_data glass = {
		.frost = 1,
		.clarity = 0,
		.saturation = 1.6,
		.dim = 0.25,
		.tint = {0.96, 0.97, 0.98, 0.22},
		.rim = 0.12,
		.rim_min = 8,
		.rim_max = 24,
		.refraction = 1.6,
		.specular = 0.7,
		.edge = 0.25,
		.light_angle = 315,
		.lens_bezel = 12,
		.lens_tint = {1, 1, 1, 0.2},
	};
	if (material == GLASS_MATERIAL_CLEAR) {
		glass.frost = 0.35;
		glass.clarity = 0.6;
		glass.saturation = 1.4;
		glass.dim = 0.1;
		glass.tint[0] = glass.tint[1] = glass.tint[2] = 1;
		glass.tint[3] = 0.04;
		glass.specular = 0.8;
		glass.edge = 0.35;
	} else if (material == GLASS_MATERIAL_FROSTED_INACTIVE) {
		glass.tint[0] = 0.16;
		glass.tint[1] = 0.17;
		glass.tint[2] = 0.2;
		glass.tint[3] = 0.35;
		glass.specular = 0;
		glass.edge = 0;
	}
	return glass;
}

// The squircle profile shifts less than 0.47 rim widths at index 1.5. The
// shader's 1.35-thick optical slab raises that bound to 0.6345; round up.
static float rim_reach(const struct glass_data *glass, float rim, float width, float height) {
	rim = fminf(rim, fminf(width, height) / 2);
	return fmaxf(rim, 0) * glass->refraction * 0.64f;
}

float glass_data_reach(const struct glass_data *glass, float scale, float width, float height,
		float lens_width, float lens_height) {
	float rim = fminf(fmaxf(glass->rim * fminf(width, height),
		glass->rim_min * scale), glass->rim_max * scale);
	float reach = rim_reach(glass, rim, width, height);
	if (lens_width > 0 && lens_height > 0) {
		// A lens's rim can lie over the slab's, and then their shifts add
		reach += rim_reach(glass, glass->lens_bezel * scale, lens_width, lens_height);
	}
	return reach;
}
