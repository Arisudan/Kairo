/**
 * World scale in one place: one Three.js unit is one metre.
 *
 * The models are authored at diorama size and enlarged by the factors below when they
 * load. Coordinates written in code are already in metres. tests/scale-bounds.test.mjs
 * reports the targets still missed (marked todo).
 */

/** Factor the city models and the code-built island are enlarged by, once, at load time. */
export const CITY_MODEL_SCALE = 3;

/** Height of the walkable ground. Enlarging the world keeps it where it is. */
export const GROUND_Y = 0.16;

/** World height of something authored at diorama height `y`. */
export const worldY = (y: number): number => GROUND_Y + (y - GROUND_Y) * CITY_MODEL_SCALE;

/** Load-time factor of each character model, keyed by path under public/models. */
export const CHARACTER_MODEL_SCALE: Readonly<Record<string, number>> = {
  'characters/male.glb': 1.334,
  'characters/hero_male.glb': 1.334,
  'characters/hero_male_far.glb': 1.334,
  'characters/female.glb': 1.471,
  'npcs/npc_base.glb': 1.578,
  'npcs/npc_female_casual.glb': 1.334,
  'npcs/npc_female_res.glb': 1.342,
  'npcs/npc_male_eng.glb': 1.366,
  'npcs/npc_male_survival.glb': 1.366,
  'npcs/npc_male_senior.glb': 1.338,
};

/** How much longer the enlarged characters' strides are, for matching clips to ground speed. */
export const CHARACTER_STRIDE = 1.34;

/** Load-time factor of each vehicle model. */
export const VEHICLE_MODEL_SCALE = { sedan: 3.26, hatchback: 3.26, taxi: 3.55, van: 3.23, schoolbus: 1, police: 1, sports: 1, coupe: 1 } as const;

/** Allowed relative error when a measured model is compared with a single-value target. */
export const SCALE_TOLERANCE = 0.1;

/** An inclusive [smallest, largest] size in metres. */
export type ScaleRange = readonly [number, number];

/** Standing height of each character model, keyed by path under public/models. */
export const CHARACTER_HEIGHT_M: Readonly<Record<string, number>> = {
  'characters/male.glb': 1.78,
  'characters/hero_male.glb': 1.78,
  'characters/hero_male_far.glb': 1.78,
  'characters/female.glb': 1.65,
};

export const RESIDENT_HEIGHT_M: ScaleRange = [1.55, 1.85];

/** Bumper-to-bumper length of each vehicle model. */
export const VEHICLE_LENGTH_M: Readonly<Record<string, number>> = {
  'vehicles/sedan.glb': 4.5,
  'vehicles/taxi.glb': 4.4,
  'vehicles/van.glb': 5.0,
  'vehicles/schoolbus.glb': 7.5,
  'vehicles/police.glb': 4.6,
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
