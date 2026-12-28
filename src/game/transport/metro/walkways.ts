/**
 * Where a person can stand above the ground in a metro station: the platform, the stairs and the
 * escalators. Ground walking is left to the physics; once someone is on one of these, this alone
 * says where they may step and how high they are. Pure, so the tests can walk every way up.
 */
import { FLOOR, LANES, LIFT, M1_CARS, M1_LENGTH, PLATFORM, RISE, STATIONS, type StationPlan } from '../../../data/metroPlan.ts';
import { DOOR_HALF, doorsOf } from './MetroTrain.ts';

export type Spot = { x: number; y: number; z: number };
type Surface = { holds: (u: number, v: number) => boolean; height: (u: number) => number; carry: number };

/** The step plate at the foot of the stairs, where a walker is taken on. */
const FOOT = 0.8;
/** How close to the edge of the platform someone may stand. */
const EDGE = PLATFORM.halfWidth - 0.42;
const inside = (n: number, a: number, b: number) => n >= a && n <= b;

const climb = (u: number) => FLOOR + ((PLATFORM.top - FLOOR) * (u - RISE.foot)) / (RISE.top - RISE.foot);
const SURFACES: Surface[] = [
  {
    // The platform, less the well the stairs come up through and the lift.
    holds: (u, v) => Math.abs(u) <= PLATFORM.halfLength - 0.5 && Math.abs(v) <= EDGE
      && !(inside(u, RISE.foot - 0.4, RISE.top) && Math.abs(v) < RISE.halfWidth + 0.35)
      && !(inside(u, LIFT.u0 - 0.3, LIFT.u1 + 0.3) && Math.abs(v) < LIFT.half + 0.3),
    height: () => PLATFORM.top, carry: 0,
  },
  ...LANES.flatMap((lane): Surface[] => [
    { holds: (u, v) => inside(u, RISE.foot, RISE.top) && inside(v, lane.v0, lane.v1), height: climb, carry: lane.carry },
    { holds: (u, v) => u >= RISE.foot - FOOT && u < RISE.foot && inside(v, lane.v0, lane.v1), height: () => FLOOR, carry: 0 },
  ]),
];

/** The station whose ground this is, with the place in its own `u` and `v`. */
export function stationHere(p: { x: number; z: number }, pad = 0): { station: StationPlan; u: number; v: number } | null {
  for (const station of STATIONS) {
    const [u, v] = [p.x - station.x, p.z - station.z];
    if (Math.abs(u) <= PLATFORM.halfLength + pad && Math.abs(v) <= 10 + pad) return { station, u, v };
  }
  return null;
}

const under = (u: number, v: number, y: number) => SURFACES.find((s) => s.holds(u, v) && Math.abs(s.height(u) - y) < 0.6) ?? null;

export function onWalkway(p: Spot): boolean {
  const here = stationHere(p);
  return here !== null && under(here.u, here.v, p.y) !== null;
}

/** One step of `dx`, `dz`. Null when it leads off the foot of the stairs onto the floor. */
export function walkwayStep(p: Spot, dx: number, dz: number, dt: number): Spot | null {
  const here = stationHere(p);
  const from = here && under(here.u, here.v, p.y);
  if (!here || !from) return null;
  const { station, u, v } = here;
  const du = dx + from.carry * dt;
  const tries: [number, number][] = [[u + du, v + dz]];
  // Slide along an edge with whichever part of the step still fits.
  if (du && dz) tries.push([u + du, v], [u, v + dz]);
  for (const [nu, nv] of tries) {
    const next = SURFACES.find((s) => s.holds(nu, nv) && Math.abs(s.height(nu) - p.y) < 0.45);
    if (next) return { x: station.x + nu, y: next.height(nu), z: station.z + nv };
  }
  return p.y < FLOOR + 0.4 && (du || dz) ? null : { ...p };
}

/** Where a train's doors stand along the platform when it is at its mark, as `u`. */
export const DOOR_US: readonly number[] = (() => {
  const each = (M1_LENGTH - (M1_CARS - 1)) / M1_CARS;
  return Array.from({ length: M1_CARS }, (_, i) => {
    const middle = M1_LENGTH / 2 - each / 2 - i * (each + 1);
    return doorsOf(each, i === 0 ? 1 : i === M1_CARS - 1 ? -1 : 0).map((d) => middle + d);
  }).flat().sort((a, b) => a - b);
})();

/** The door a place along the platform is in front of, or null. */
export const doorAt = (u: number, reach = DOOR_HALF - 0.1) => DOOR_US.find((d) => Math.abs(d - u) <= reach) ?? null;
/** Where someone stepping off by a door stands. */
export const besideDoor = (station: StationPlan, u: number): Spot => ({ x: station.x + u, y: PLATFORM.top, z: station.z + station.side * (EDGE - 0.15) });
/** The street outside a station, for a game saved on the train. */
export const entranceOf = (station: StationPlan): Spot => ({ x: station.x - 36, y: FLOOR, z: station.z });
