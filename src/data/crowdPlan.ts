/** Who lives where, and every place in town where a person can sit or work. */
import { ANIM, ARCHETYPE, type SmartObjectKind, type SmartObjectNode, type ZoneSpawnProfile } from '../game/crowd/CrowdSim.ts';

export const ZONES: ZoneSpawnProfile[] = [
  { id: 'quarter', x: 30, z: -58, radius: 30, count: 40, mix: [5, 2, 2, 1] },
  { id: 'town', x: 20, z: 6, radius: 25, count: 30, mix: [4, 3, 2, 1] },
  { id: 'hospital', x: -70, z: -20, radius: 30, count: 30, mix: [5, 1, 3, 1] },
  { id: 'beach', x: -20, z: 42, radius: 40, count: 30, mix: [1, 2, 1, 6] },
  { id: 'park', x: -165, z: -70, radius: 40, count: 22, mix: [2, 1, 1, 4] },
  { id: 'station', x: 65, z: -122, radius: 30, count: 30, mix: [7, 1, 1, 1] },
  { id: 'port', x: 122, z: -55, radius: 25, count: 24, mix: [2, 1, 6, 1] },
  { id: 'airport', x: 10, z: -597, radius: 40, count: 24, mix: [3, 1, 2, 4] },
  { id: 'airside', x: -20, z: -668, radius: 60, count: 20, mix: [0, 0, 1, 0] },
  { id: 'island', x: 392, z: 96, radius: 14, count: 16, mix: [3, 2, 2, 3] },
  { id: 'business', x: 12, z: -347, radius: 34, count: 26, mix: [8, 1, 1, 1] },
  { id: 'market', x: 14, z: -178, radius: 32, count: 30, mix: [4, 4, 1, 3] },
  { id: 'cafes', x: 84, z: -209, radius: 34, count: 18, mix: [3, 4, 1, 3] },
  { id: 'uptown', x: -85, z: -345, radius: 36, count: 20, mix: [5, 1, 1, 2] },
  { id: 'civic', x: -85, z: -461, radius: 30, count: 18, mix: [6, 1, 2, 2] },
  { id: 'marina', x: -204, z: -352, radius: 40, count: 26, mix: [2, 2, 1, 6] },
];

const { COMMUTER, SHOPKEEPER, WORKER, TOURIST } = ARCHETYPE;
const KINDS: Record<SmartObjectKind, Pick<SmartObjectNode, 'archetypes' | 'anim' | 'seconds'>> = {
  bench: { archetypes: [], anim: ANIM.SIT, seconds: 25 },
  stall: { archetypes: [SHOPKEEPER, COMMUTER, TOURIST, WORKER], anim: ANIM.VEND, seconds: 30 },
  sweep: { archetypes: [WORKER], anim: ANIM.SWEEP, seconds: 30 },
  weld: { archetypes: [WORKER], anim: ANIM.WELD, seconds: 35 },
  desk: { archetypes: [COMMUTER, WORKER], anim: ANIM.TYPE, seconds: 45 },
  counter: { archetypes: [COMMUTER, SHOPKEEPER], anim: ANIM.IDLE, seconds: 12 },
  crates: { archetypes: [WORKER], anim: ANIM.CARRY, seconds: 30 },
  view: { archetypes: [TOURIST, COMMUTER, SHOPKEEPER], anim: ANIM.IDLE, seconds: 18 },
};

/** Rows of places: kind, first x and z, the step to the next, how many, and the way they face. */
const ROWS: [SmartObjectKind, number, number, number, number, number, number][] = [
  // Station: benches on the platforms, ticket counters and office desks by the building.
  ['bench', -2, -102.6, 7, 0, 6, Math.PI], ['bench', 0, -116, 10, 0, 4, 0], ['bench', 0, -124, 10, 0, 4, 0],
  ['counter', 6, -82.4, 3, 0, 5, Math.PI], ['desk', 38, -92, 4, 0, 4, 0], ['sweep', -10, -93, 12, 0, 3, 1.2],
  // Coastal Quarter and the old town.
  ['stall', 26, -53.8, 4.5, 0, 6, 0], ['bench', 2, -32.4, 9, 0, 5, 0], ['desk', 50, -62, 4, 0, 4, Math.PI],
  ['sweep', -8, -32.4, 14, 0, 4, 0.6], ['stall', -12, 22.8, 6, 0, 4, Math.PI], ['bench', 24, 22.4, 6, 0, 4, Math.PI],
  // Hospital gardens.
  ['bench', -100, -28, 9, 0, 6, 0], ['sweep', -96, -12, 16, 0, 4, 2], ['desk', -66, -58, 4, 0, 3, 0],
  // Beach: stalls along the promenade, places to look out to sea.
  ['stall', -84, 27, 8, 0, 6, 0], ['view', -90, 56, 11, 0, 13, 0], ['bench', -70, 33, 14, 0, 8, 0],
  // West park.
  ['bench', -205, -90, 9, 9, 5, 1.2], ['view', -212, -50, 6, 8, 5, -1.57], ['sweep', -190, -96, 14, 0, 4, 0],
  ['stall', -130, -52, 0, 7, 3, -1.57],
  // Port and harbour: loading, welding and looking at the water.
  ['crates', 130, -20, 5, 0, 7, 0], ['weld', 128, -62, 6, 0, 5, Math.PI], ['view', 82, -13.5, 10, 0, 6, 0],
  ['crates', 104, -66, 7, 0, 4, 0], ['bench', 86, -56, 7, 0, 4, 0],
  // Airport: before the first check-in desk, beyond security, and on the forecourt. The terminal has its own seats.
  ['view', -12, -603.5, 2, 0, 4, Math.PI], ['view', 24, -621.4, 4, 0, 6, Math.PI], ['view', 34, -624, 4, 0, 6, Math.PI],
  ['sweep', -26, -598, 14, 0, 4, 0],
  // Airside, for the ground crew: at the stands, the baggage carts and the hangars.
  ['crates', -52, -682, 45, 0, 3, Math.PI], ['weld', -300, -642, 12, 0, 6, 0], ['sweep', -110, -726, 36, 0, 6, 1.57],
  ['crates', -28, -685, 45, 0, 3, Math.PI], ['desk', 222, -664, 3, 0, 3, 0],
  // Ring Plaza, Market Square and the café lane.
  ['bench', -1, -331.5, 8.5, 0, 4, Math.PI], ['bench', -1, -362.5, 8.5, 0, 4, 0], ['sweep', -4, -328, 14, 0, 3, 1],
  ['bench', 3, -169, 7, 0, 4, Math.PI], ['stall', -11, -184, 7, 0, 3, 0], ['stall', 26, -184, 7, 0, 3, 0],
  // Garden Court, the government gardens and the university lawn.
  ['bench', -106, -349, 9, 0, 3, 0], ['bench', -76, -341, 8, 0, 3, Math.PI], ['sweep', -86, -330, 0, 12, 2, 0],
  ['bench', -107, -461.5, 5, 0, 3, 0], ['bench', -73, -461.5, 5, 0, 3, 0], ['bench', -158, -480, 6, 0, 3, 0],
  // The promenade: seats between the palms, and people at the rail.
  ['bench', -202.8, -485, 0, 14, 3, -1.57], ['bench', -202.8, -401, 0, 14, 4, -1.57], ['bench', -202.8, -247, 0, 14, 3, -1.57],
  ['view', -213.4, -474, 0, 10, 8, -1.57], ['view', -213.4, -312, 0, 10, 4, -1.57], ['view', -213.4, -246, 0, 10, 3, -1.57],
  // Island.
  ['bench', 380, 98, 6, 0, 4, 0], ['stall', 382, 90, 8, 0, 3, 0], ['sweep', 390, 106, 7, 0, 3, 0],
];

export const SMART_OBJECTS: SmartObjectNode[] = ROWS.flatMap(([kind, x, z, dx, dz, count, yaw], row) =>
  Array.from({ length: count }, (_, i) => ({ id: `${kind}-${row}-${i}`, kind, x: x + dx * i, z: z + dz * i, yaw, ...KINDS[kind] })));
