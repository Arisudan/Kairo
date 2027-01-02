/**
 * Everywhere in the terminal a person can be above the ground: the two upper floors, the
 * escalators to them, the footbridge and the departures deck over the kerb. Ground walking is
 * left to the physics; once someone is up here, this alone says where they may step and how high
 * they stand.
 */
import {
  ESCALATORS, escalatorLanes, FOOTBRIDGE, galleryEdge, KERB_DECK, LANE_HALF, MEZZANINE_BACK, mezzanineEdge, RAIL_HALL, RAIL_STAIR, TERMINAL, UPPER,
} from '../../data/airportPlan.ts';
import { UPSTAIRS, UPSTAIRS_FRONT } from '../../data/airportShops.ts';

export const FLOOR = 0.16;
/** Height of the walking surface upstairs. */
export const DECK = UPPER.y;
/** How far before an escalator its comb plate reaches, where a walker is taken on. */
const FOOT = 0.75;

type Surface = {
  holds: (x: number, z: number) => boolean;
  height: (x: number, z: number) => number;
  carry: number;
};

const flat = (minX: number, maxX: number, lo: (x: number) => number, hi: (x: number) => number): Surface => ({
  holds: (x, z) => x >= minX && x <= maxX && z >= lo(x) && z <= hi(x),
  height: () => DECK,
  carry: 0,
});

const lanes = escalatorLanes();
const near = (z: number, lane: number) => Math.abs(z - lane) <= LANE_HALF;
const [east, west] = ESCALATORS as [(typeof ESCALATORS)[number], (typeof ESCALATORS)[number]];

const SURFACES: Surface[] = [
  // The gallery along the airfield glass, clear of its seats and planters.
  flat(UPPER.minX + 1, UPPER.maxX - 1, () => TERMINAL.minZ + 4.4, (x) => galleryEdge(x) - 1.1),
  // The mezzanine over the shops, up to the counters of the two rooms on it.
  flat(UPPER.minX + 1, UPPER.maxX - 1, (x) => mezzanineEdge(x) + 1.1,
    (x) => (UPSTAIRS.some((r) => x > r.minX - 0.4 && x < r.maxX + 0.4) ? UPSTAIRS_FRONT - 0.4 : MEZZANINE_BACK - 0.35)),
  // Off the top of each pair of escalators.
  flat(east.x1, east.x1 + 1.5, () => east.z0, (x) => mezzanineEdge(x) + 1.3),
  flat(west.x1, west.x1 + 1.5, (x) => galleryEdge(x) - 1.3, () => west.z1),
  // Over the check-in hall to the departures deck.
  flat(FOOTBRIDGE.minX + 0.35, FOOTBRIDGE.maxX - 0.35, () => MEZZANINE_BACK - 0.6, () => KERB_DECK.minZ + 0.6),
  // Its footway; the lanes beyond belong to the traffic.
  flat(KERB_DECK.minX + 0.4, KERB_DECK.maxX - 0.4, () => KERB_DECK.minZ + 0.2, () => KERB_DECK.footway),
  // The rail hall's platform: its south side only, as the track runs down the middle.
  flat(RAIL_HALL.minX + 1, RAIL_HALL.maxX - 1, () => RAIL_HALL.z + 0.9, () => RAIL_HALL.z + RAIL_HALL.halfWidth),
  // The stair up to it from the concourse, rising north along z, and the foot where a walker is taken on.
  {
    holds: (x, z) => x >= RAIL_STAIR.minX && x <= RAIL_STAIR.maxX && z >= RAIL_STAIR.top && z <= RAIL_STAIR.bottom,
    height: (_x, z) => FLOOR + ((DECK - FLOOR) * (RAIL_STAIR.bottom - z)) / (RAIL_STAIR.bottom - RAIL_STAIR.top),
    carry: 0,
  },
  { holds: (x, z) => x >= RAIL_STAIR.minX && x <= RAIL_STAIR.maxX && z > RAIL_STAIR.bottom && z <= RAIL_STAIR.bottom + FOOT, height: () => FLOOR, carry: 0 },
  ...lanes.flatMap((l): Surface[] => [
    {
      holds: (x, z) => x >= l.x0 && x <= l.x1 && near(z, l.z),
      height: (x) => FLOOR + ((DECK - FLOOR) * (x - l.x0)) / (l.x1 - l.x0),
      carry: l.speed,
    },
    { holds: (x, z) => x >= l.x0 - FOOT && x < l.x0 && near(z, l.z), height: () => FLOOR, carry: 0 },
  ]),
];

export type Spot = { x: number; y: number; z: number };

/** The surface under someone at this place and height, if it is one of these. */
function under(p: Spot): Surface | null {
  return SURFACES.find((s) => s.holds(p.x, p.z) && Math.abs(s.height(p.x, p.z) - p.y) < 0.6) ?? null;
}

/** Whether walking from here is this module's business. */
export const onDecks = (p: Spot) => under(p) !== null;

/**
 * One step of someone on the decks, moving `dx`, `dz` of their own accord. Escalators carry them
 * as well. Null when they have walked off the foot of one onto the floor.
 */
export function deckStep(p: Spot, dx: number, dz: number, dt: number): Spot | null {
  const here = under(p);
  if (!here) return null;
  const mx = dx + here.carry * dt;
  // All of the step, or else whichever part of it slides along the edge. Standing still is not a part.
  const tries: [number, number][] = [[p.x + mx, p.z + dz]];
  if (mx && dz) tries.push([p.x + mx, p.z], [p.x, p.z + dz]);
  for (const [x, z] of tries) {
    // A step may not change level: no hopping between an escalator and the floor beside it.
    const next = SURFACES.find((s) => s.holds(x, z) && Math.abs(s.height(x, z) - p.y) < 0.4);
    if (next) return { x, y: next.height(x, z), z };
  }
  // Only at floor level is there somewhere else to go.
  return p.y < FLOOR + 0.35 && (mx || dz) ? null : { x: p.x, y: p.y, z: p.z };
}
