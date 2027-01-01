/**
 * Where a person can stand above the ground in a metro station: the platform, the stairs and the
 * escalators. Ground walking is left to the physics; once someone is on one of these, this alone
 * says where they may step and how high they are. Pure, so the tests can walk every way up.
 */
import { ESCALATORS, FLOOR, HUB_WAY, LANES, LIFT, M1_CARS, M1_LENGTH, PLATFORM, RISE, SOUTH_PLATFORM, SOUTH_STAIR, STATIONS, type StationPlan } from '../../../data/metroPlan.ts';
import { HUB_DECK, spanDistance } from '../../../data/railPlan.ts';
import { DOOR_HALF, doorsOf } from './MetroTrain.ts';
import { HubLift } from './hubLift.ts';

export type Spot = { x: number; y: number; z: number };
type Surface = { holds: (u: number, v: number) => boolean; height: (u: number, v: number) => number; carry: number };

/** The step plate at the foot of the stairs, where a walker is taken on. */
const FOOT = 0.8;
/** How close to the edge of the platform someone may stand. */
const EDGE = PLATFORM.halfWidth - 0.42;
const inside = (n: number, a: number, b: number) => n >= a && n <= b;

/** Central's lift car: the walker stands on its floor, which moves. */
export const hubCab = new HubLift();
const CENTRAL = STATIONS.find((s) => s.id === 'm1-central')!;

const climb = (u: number) => FLOOR + ((PLATFORM.top - FLOOR) * (u - RISE.foot)) / (RISE.top - RISE.foot);
/** A cut through the platform, where an escalator comes up or down. */
type Well = { u0: number; u1: number; v0: number; v1: number };
/** The platform, less the wells the stairs and lift come up through, and any escalator's well. */
const platform = (wells: readonly Well[]): Surface => ({
  holds: (u, v) => Math.abs(u) <= PLATFORM.halfLength - 0.5 && Math.abs(v) <= EDGE
    && !(inside(u, RISE.foot - 0.4, RISE.top) && Math.abs(v) < RISE.halfWidth + 0.35)
    && !(inside(u, LIFT.u0 - 0.3, LIFT.u1 + 0.3) && Math.abs(v) < LIFT.half + 0.3)
    && !wells.some((w) => inside(u, w.u0, w.u1) && inside(v, w.v0, w.v1)),
  height: () => PLATFORM.top, carry: 0,
});
const LANE_SURFACES: Surface[] = LANES.flatMap((lane): Surface[] => [
  { holds: (u, v) => inside(u, RISE.foot, RISE.top) && inside(v, lane.v0, lane.v1), height: climb, carry: lane.carry },
  { holds: (u, v) => u >= RISE.foot - FOOT && u < RISE.foot && inside(v, lane.v0, lane.v1), height: () => FLOOR, carry: 0 },
]);
const SURFACES: Surface[] = [platform([]), ...LANE_SURFACES];
/** Central's escalators: each a ramp between its foot and its top, and the plate on the hall floor at its foot. */
const ESCALATOR_WELLS: Well[] = ESCALATORS.map((e) => ({ u0: Math.min(e.foot, e.top), u1: Math.max(e.foot, e.top), v0: e.v0, v1: e.v1 }));
const ESCALATOR_SURFACES: Surface[] = ESCALATORS.flatMap((e): Surface[] => {
  const side = Math.sign(e.top - e.foot);
  return [
    {
      holds: (u, v) => inside(u, Math.min(e.foot, e.top), Math.max(e.foot, e.top)) && inside(v, e.v0, e.v1),
      height: (u) => FLOOR + ((PLATFORM.top - FLOOR) * (u - e.foot)) / (e.top - e.foot), carry: e.carry,
    },
    {
      holds: (u, v) => inside(u, Math.min(e.foot, e.foot - side * FOOT), Math.max(e.foot, e.foot - side * FOOT)) && inside(v, e.v0, e.v1),
      height: () => FLOOR, carry: 0,
    },
  ];
});
const CENTRAL_SURFACES: Surface[] = [platform(ESCALATOR_WELLS), ...LANE_SURFACES, ...ESCALATOR_SURFACES];

/** Central's way up to the ring deck: the switchback in the northern bay, then the deck and the lift car. */
const H = HUB_WAY;
const MID = FLOOR + (H.deckTop - FLOOR) / 2;
/** Height along a flight, linear in `v` from `f.from` (at `h0`) to `f.to` (at `h1`). */
const ramp = (f: { from: number; to: number }, h0: number, h1: number) => (v: number) => h0 + ((h1 - h0) * (v - f.from)) / (f.to - f.from);
const HUB: Surface[] = [
  // The foot plate is on the hall side of the flight, which starts flat at the hall floor.
  { holds: (u, v) => inside(u, H.up.u0, H.up.u1) && inside(v, H.footV, H.footV + FOOT), height: () => FLOOR, carry: 0 },
  { holds: (u, v) => inside(u, H.up.u0, H.up.u1) && inside(v, H.up.to, H.up.from), height: (_, v) => ramp(H.up, FLOOR, MID)(v), carry: 0 },
  { holds: (u, v) => inside(u, H.landing.u0, H.landing.u1) && inside(v, H.landing.v0, H.landing.v1), height: () => MID, carry: 0 },
  { holds: (u, v) => inside(u, H.down.u0, H.down.u1) && inside(v, H.down.from, H.down.to), height: (_, v) => ramp(H.down, MID, H.deckTop)(v), carry: 0 },
  { holds: (u, v) => spanDistance(CENTRAL.x + u, CENTRAL.z + v) <= HUB_DECK.half, height: () => H.deckTop, carry: 0 },
  { holds: (u, v) => inside(u, H.lift.u0, H.lift.u1) && inside(v, H.lift.v0, H.lift.v1), height: () => hubCab.y, carry: 0 },
];
/** The south platform beside the shuttle's track, and its stair down to the ground on the far side. */
const SOUTH_STAIR_HEIGHT = (v: number) => SOUTH_PLATFORM.top + ((FLOOR - SOUTH_PLATFORM.top) * (v - SOUTH_STAIR.top)) / (SOUTH_STAIR.foot - SOUTH_STAIR.top);
const SOUTH: Surface[] = [
  { holds: (u, v) => Math.abs(u) <= PLATFORM.halfLength - 0.5 && inside(v, SOUTH_PLATFORM.v0, SOUTH_PLATFORM.v1), height: () => SOUTH_PLATFORM.top, carry: 0 },
  { holds: (u, v) => inside(u, SOUTH_STAIR.u0, SOUTH_STAIR.u1) && inside(v, SOUTH_STAIR.top, SOUTH_STAIR.foot), height: (_, v) => SOUTH_STAIR_HEIGHT(v), carry: 0 },
  { holds: (u, v) => inside(u, SOUTH_STAIR.u0, SOUTH_STAIR.u1) && inside(v, SOUTH_STAIR.foot, SOUTH_STAIR.foot + FOOT), height: () => FLOOR, carry: 0 },
];
const surfacesOf = (station: StationPlan): Surface[] => (station.id === 'm1-central' ? [...CENTRAL_SURFACES, ...HUB, ...SOUTH] : SURFACES);

/** The station whose ground this is, with the place in its own `u` and `v`. */
export function stationHere(p: { x: number; z: number }, pad = 0): { station: StationPlan; u: number; v: number } | null {
  for (const station of STATIONS) {
    const [u, v] = [p.x - station.x, p.z - station.z];
    // Central's reach takes in the ring deck and its stair; the other stations stop at the platform's ends.
    const reach = station.id === 'm1-central'
      ? { u0: HUB_WAY.reach.u0, u1: HUB_WAY.reach.u1, v0: HUB_WAY.bay.v0, v1: HUB_WAY.reach.v1 }
      : { u0: -PLATFORM.halfLength, u1: PLATFORM.halfLength, v0: -10, v1: 10 };
    if (u >= reach.u0 - pad && u <= reach.u1 + pad && v >= reach.v0 - pad && v <= reach.v1 + pad) return { station, u, v };
  }
  return null;
}

const under = (station: StationPlan, u: number, v: number, y: number) =>
  surfacesOf(station).find((s) => s.holds(u, v) && Math.abs(s.height(u, v) - y) < 0.6) ?? null;

export function onWalkway(p: Spot): boolean {
  const here = stationHere(p);
  return here !== null && under(here.station, here.u, here.v, p.y) !== null;
}

/** One step of `dx`, `dz`. Null when it leads off the foot of the stairs onto the floor. */
export function walkwayStep(p: Spot, dx: number, dz: number, dt: number): Spot | null {
  const here = stationHere(p);
  const from = here && under(here.station, here.u, here.v, p.y);
  if (!here || !from) return null;
  const { station, u, v } = here;
  const du = dx + from.carry * dt;
  const tries: [number, number][] = [[u + du, v + dz]];
  // Slide along an edge with whichever part of the step still fits.
  if (du && dz) tries.push([u + du, v], [u, v + dz]);
  for (const [nu, nv] of tries) {
    const next = surfacesOf(station).find((s) => s.holds(nu, nv) && Math.abs(s.height(nu, nv) - p.y) < 0.45);
    if (next) return { x: station.x + nu, y: next.height(nu, nv), z: station.z + nv };
  }
  // Standing still, the walker stays put, but goes up or down with a moving floor under them.
  return p.y < FLOOR + 0.4 && (du || dz) ? null : { x: p.x, y: from.height(u, v), z: p.z };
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
