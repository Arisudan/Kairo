/**
 * World scale in one place: one Three.js unit is one metre.
 *
 * These are targets, not current facts. The models are still authored at diorama
 * size, and tests/scale-bounds.test.mjs reports each miss (marked todo until
 * Phase 1 of the world upgrade). Nothing in the game reads this file yet.
 */

/** Factor the two city models are to be enlarged by, once, at load time (Phase 1). */
export const CITY_MODEL_SCALE = 3;

/** Allowed relative error when a measured model is compared with a single-value target. */
export const SCALE_TOLERANCE = 0.1;

/** An inclusive [smallest, largest] size in metres. */
export type ScaleRange = readonly [number, number];

/** Standing height of each character model, keyed by path under public/models. */
export const CHARACTER_HEIGHT_M: Readonly<Record<string, number>> = {
  'characters/male.glb': 1.78,
  'characters/female.glb': 1.65,
};

export const RESIDENT_HEIGHT_M: ScaleRange = [1.55, 1.85];

/** Bumper-to-bumper length of each vehicle model. */
export const VEHICLE_LENGTH_M: Readonly<Record<string, number>> = {
  'vehicles/sedan.glb': 4.5,
  'vehicles/taxi.glb': 4.4,
  'vehicles/van.glb': 5.0,
};

export const BUILDING_M = {
  doorHeight: 2.1,
  storeyHeight: [3.0, 3.3] as ScaleRange,
  tallStoreyHeight: 3.6,
  twoStoreyHouseHeight: [7, 8] as ScaleRange,
} as const;

export const STREET_M = {
  kerbHeight: 0.15,
  stairRiserHeight: 0.17,
  railingHeight: 1.05,
  /** Streetlights may be 4 to 6 m; new and resized ones aim for 6. */
  streetlightHeight: 6,
  matureTreeHeight: [6, 12] as ScaleRange,
  laneWidth: [3.0, 3.5] as ScaleRange,
  pavementWidth: [2, 3] as ScaleRange,
} as const;
