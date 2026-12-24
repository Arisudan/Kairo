/**
 * World scale in one place: one Three.js unit is one metre.
 *
 * These are targets, not current facts. The models are still authored at diorama
 * size, and tests/scale-bounds.test.mjs lists each one that misses (marked todo
 * until Phase 1 of the world upgrade). Nothing in the game reads this file yet.
 */

/** Factor the two city models are to be enlarged by, once, at load time (Phase 1). */
export const CITY_MODEL_SCALE = 3;

/** Allowed relative error when a measured model is compared with its target. */
export const SCALE_TOLERANCE = 0.1;

/** Standing height in metres of each character model, keyed by path under public/models. */
export const CHARACTER_HEIGHT_M: Readonly<Record<string, number>> = {
  'characters/male.glb': 1.78,
  'characters/female.glb': 1.66,
  'npcs/npc_base.glb': 1.72,
};

/** Bumper-to-bumper length in metres of each vehicle model. */
export const VEHICLE_LENGTH_M: Readonly<Record<string, number>> = {
  'vehicles/sedan.glb': 4.5,
  'vehicles/taxi.glb': 4.4,
  'vehicles/van.glb': 5.0,
};
