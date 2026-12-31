/**
 * Metro line M1, in metres: Central District on the mainland to Contributor Island, on two tracks
 * all the way. The one definition of the route: the trains, the track and wires drawn, the
 * signals, the stations, the passengers, the displays and the tests all read this.
 *
 * Heights along the line are the top of the rail. `v` is metres to the right of the middle of the
 * line for someone facing the island; `u` is metres along a station from its middle, the same way.
 */
import { path, turnback, type Path, type Point, type TrainPlan } from '../game/transport/RailSim.ts';

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

export const M1_LENGTH = 60;
export const M1_CARS = 3;
/** Rail height at the stations, and at the top of the bridge. */
export const RAIL_Y = 8;
const CREST_Y = 11;
/** Half the distance between the tracks out on the line, and at the platforms. */
export const HALF_GAP = 2.1;
export const PLATFORM_TRACK = 6.1;
/** The platforms: level with the floor of a train. */
export const PLATFORM = { halfLength: 32, halfWidth: 4.5, top: RAIL_Y + 1.1 };
/** Height of the wire a train's pantograph runs along, above the rail. */
export const WIRE = 5;

export type StationId = 'm1-central' | 'm1-island' | 'ring-central';
export type StationPlan = {
  id: StationId;
  name: string;
  /** The middle of the platform. Both lie along x. */
  x: number;
  z: number;
  /** Which side the trains call at: +1 is `v` positive. */
  side: 1 | -1;
  /** Which end the line leaves from: +1 is `u` positive. */
  mouth: 1 | -1;
  /** Turn of the station's `u` axis from +x, about the vertical. Zero for M1, which runs along x. */
  yaw?: number;
};
/** Listed from the mainland out. */
export const STATIONS: readonly [StationPlan, StationPlan] = [
  { id: 'm1-central', name: 'Central District', x: 110, z: -94, side: 1, mouth: 1 },
  { id: 'm1-island', name: 'Contributor Island', x: 420, z: 128, side: -1, mouth: -1 },
];
/** Made ground for the island terminal, joined to the island's south shore. */
export const ISLAND_TERMINAL_LAND: Box = { minX: 383, maxX: 456, minZ: 110, maxZ: 141 };

const RADIUS = 60;
/** Where the two curves would meet if they were corners. */
const CORNERS = [[247, -94], [286, 128]] as const;

/** Straights and true arcs from `from`, round each corner, to `to`, a point every couple of metres. */
function centreLine(from: readonly [number, number], corners: readonly (readonly [number, number])[], to: readonly [number, number]): Point[] {
  const out: [number, number][] = [];
  const straight = (a: readonly [number, number], b: readonly [number, number]) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let i = 0; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  };
  let at = from;
  corners.forEach((corner, i) => {
    const next = corners[i + 1] ?? to;
    const unit = (a: readonly [number, number], b: readonly [number, number]) => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] as const;
    };
    const into = unit(at, corner);
    const away = unit(corner, next);
    const turn = Math.atan2(into[0] * away[1] - into[1] * away[0], into[0] * away[0] + into[1] * away[1]);
    const reach = RADIUS * Math.tan(Math.abs(turn) / 2);
    const start = [corner[0] - into[0] * reach, corner[1] - into[1] * reach] as const;
    straight(at, start);
    const hand = Math.sign(turn);
    const middle = [start[0] - into[1] * RADIUS * hand, start[1] + into[0] * RADIUS * hand] as const;
    const steps = Math.round((Math.abs(turn) * RADIUS) / 2);
    const first = Math.atan2(start[1] - middle[1], start[0] - middle[0]);
    for (let k = 0; k < steps; k++) {
      const angle = first + (turn * k) / steps;
      out.push([middle[0] + Math.cos(angle) * RADIUS, middle[1] + Math.sin(angle) * RADIUS]);
    }
    at = [corner[0] + away[0] * reach, corner[1] + away[1] * reach];
  });
  straight(at, to);
  out.push([to[0], to[1]]);
  return out;
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** From the buffers behind Central to the buffers beyond the island terminal. */
const TAIL = 35;
const flat = centreLine([STATIONS[0].x - TAIL, STATIONS[0].z], CORNERS, [STATIONS[1].x + TAIL, STATIONS[1].z]);
const level = path(flat);
export const LINE_LENGTH = level.total;
/** Metres along the middle of the line to the middle of each platform. */
export const STATION_S = [TAIL, LINE_LENGTH - TAIL] as const;
/** From the platform's middle: where the tracks have closed up, and the far end of the crossover. */
const CLOSED_UP = 61;
const CROSSED = 85;
/** Where the climb to the bridge starts and is over, measured in from each platform. */
const CLIMB = [95, 175] as const;

export const CENTRE: Path = path(flat.map(([x, z], i) => {
  const from = Math.min(level.lengths[i]! - STATION_S[0], STATION_S[1] - level.lengths[i]!);
  return [x, z, RAIL_Y + (CREST_Y - RAIL_Y) * smooth((from - CLIMB[0]) / (CLIMB[1] - CLIMB[0]))] as const;
}));

/** How far a track is from the middle of the line: wide at the platforms, close in between. */
export const spread = (s: number) => {
  const from = Math.min(s - STATION_S[0], STATION_S[1] - s);
  return PLATFORM_TRACK + (HALF_GAP - PLATFORM_TRACK) * smooth((from - PLATFORM.halfLength) / (CLOSED_UP - PLATFORM.halfLength));
};

/** The middle of the line moved `v(s)` metres to the right. */
export function beside(v: (s: number) => number, from = 0, to = LINE_LENGTH): Point[] {
  const { points, lengths } = CENTRE;
  return points.flatMap(([x, z, y = 0], i) => {
    if (lengths[i]! < from - 0.01 || lengths[i]! > to + 0.01) return [];
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const off = v(lengths[i]!);
    return [[x - ((b[1] - a[1]) / d) * off, z + ((b[0] - a[0]) / d) * off, y] as const];
  });
}

/** Track A runs out to the island and track B back; both are laid from buffer to buffer. */
export const TRACK_A = path(beside((s) => -spread(s)));
export const TRACK_B = path(beside(spread));
const outward = (s: number) => {
  const crossed = smooth((s - STATION_S[0] - CLOSED_UP) / (CROSSED - CLOSED_UP));
  return spread(s) * (1 - 2 * crossed);
};
const homeward = (s: number) => {
  const crossed = smooth((STATION_S[1] - s - CLOSED_UP) / (CROSSED - CLOSED_UP));
  return spread(s) * (2 * crossed - 1);
};
/** What a train runs over: out by the crossover at Central to track A, home by the island's to B. */
export const RUN_OUT = path(beside(outward));
export const RUN_HOME = path([...beside(homeward)].reverse());
/** The crossovers alone, for laying their track. */
export const CROSSOVERS = [
  path(beside(outward, STATION_S[0] + CLOSED_UP - 1, STATION_S[0] + CROSSED + 1)),
  path(beside(homeward, STATION_S[1] - CROSSED - 1, STATION_S[1] - CLOSED_UP + 1)),
];

/** Metres along a line to where it passes nearest a place, between its points as well as at them. */
export function nearestTo(line: Path, x: number, z: number): number {
  let best = 0;
  let far = Infinity;
  for (let i = 1; i < line.points.length; i++) {
    const [ax, az] = line.points[i - 1]!;
    const [bx, bz] = line.points[i]!;
    const run = line.lengths[i]! - line.lengths[i - 1]!;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (run * run)));
    const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
    if (d < far) [far, best] = [d, line.lengths[i - 1]! + run * t];
  }
  return best;
}
const mark = (line: Path, n: 0 | 1) => {
  const { x, z, side } = STATIONS[n];
  return nearestTo(line, x, z + side * PLATFORM_TRACK);
};
/** The whole trip as one ring: out, turn back at the island, home, turn back at Central. */
export const M1_RING = turnback([
  { line: RUN_OUT, from: mark(RUN_OUT, 0), to: mark(RUN_OUT, 1) },
  { line: RUN_HOME, from: mark(RUN_HOME, 1), to: mark(RUN_HOME, 0) },
]);
const OUT = M1_RING.legs![1]!.base;
const ROUND = M1_RING.total;

/** Distances round the ring to the ends of each curve, for its speed limit. */
const curveEnds = (() => {
  const reach = (n: 0 | 1) => nearestTo(CENTRE, CORNERS[n][0], CORNERS[n][1]);
  const half = (RADIUS * Math.atan2(CORNERS[1][1] - CORNERS[0][1], CORNERS[1][0] - CORNERS[0][0])) / 2;
  return [reach(0), reach(1)].map((s) => [s - half - STATION_S[0], s + half - STATION_S[0]] as const);
})();
const CURVE_SPEED = 12;
const THROAT_SPEED = 9;

/**
 * Sections only one train may be in. The platform and crossover at each end are one section, as a
 * train leaving crosses the path of one coming in; the line between is cut in two each way.
 */
const HOLD = CROSSED + 6;
export const SECTIONS = [
  { id: 'Central', from: ROUND - HOLD, to: HOLD },
  { id: 'A1', from: HOLD, to: OUT / 2 },
  { id: 'A2', from: OUT / 2, to: OUT - HOLD },
  { id: 'Island', from: OUT - HOLD, to: OUT + HOLD },
  { id: 'B1', from: OUT + HOLD, to: OUT + (ROUND - OUT) / 2 },
  { id: 'B2', from: OUT + (ROUND - OUT) / 2, to: ROUND - HOLD },
];

const DWELL = 26;
export const M1_STOPS = STATIONS.map(({ id, name }, n) => ({ id, name, s: n ? OUT : 0, dwell: DWELL }));
export const M1_TRAINS: TrainPlan[] = [0, 1].map((start) => ({
  id: `m1-${start}`, name: 'Metro M1', line: M1_RING, length: M1_LENGTH, speed: 22, start, stops: M1_STOPS,
  sections: SECTIONS, electric: true, termini: true,
  limits: [
    { from: 0, to: CROSSED, speed: THROAT_SPEED }, { from: OUT - CROSSED, to: OUT + CROSSED, speed: THROAT_SPEED },
    { from: ROUND - CROSSED, to: ROUND, speed: THROAT_SPEED },
    ...curveEnds.flatMap(([a, b]) => [{ from: a, to: b, speed: CURVE_SPEED }, { from: ROUND - b, to: ROUND - a, speed: CURVE_SPEED }]),
  ],
}));

/** The bridge: from shore to shore, and its two pylons, as metres along the middle of the line. */
export const BRIDGE_SPAN = { from: 100, to: LINE_LENGTH - 72 };
const mid = LINE_LENGTH / 2;
export const PYLONS = [mid - 36, mid + 36];
/** How far along the deck from a pylon each pair of cables is anchored. */
export const CABLES = [8, 14, 20, 26, 32];

/** The way up from the hall, in station `u` and `v`: stairs, then an escalator each way. */
export const RISE = { foot: -9, top: 8, halfWidth: 1.9 };
export const LANES = [
  { id: 'stairs', v0: -1.9, v1: -0.35, carry: 0 },
  { id: 'up', v0: -0.15, v1: 0.8, carry: 0.75 },
  { id: 'down', v0: 0.95, v1: 1.9, carry: -0.75 },
] as const;
export const LIFT = { u0: 15, u1: 17.4, half: 1.25 };

/**
 * The way up from the ground to the ring deck over Central, in the Central station's `u` and `v`: a stair north
 * of the hall from its foot at `footV` to the deck's north edge at `topV`, then the deck, which follows the ring's path
 * through the hub (see `railPlan.ts`). The lift is a tower on the deck's south side, its landing beside it.
 */
export const HUB_WAY = {
  stairU: 1.5, footV: -44, topV: -4, deckTop: 20.1,
  reach: { u0: -30, u1: 45, v1: 27 },
  landing: { u0: 2, u1: 10, v0: 4, v1: 9 },
  lift: { u0: 4, u1: 7.4, v0: 9, v1: 12.4 },
};

/** The hall under the platform. */
export const HALL = { u0: -30, u1: 21, half: 9 };
export const GATES_U = -17;
/** Fare gates: cabinets with walkways between them. */
export const GATE_POSTS = [-7.2, -5.6, -4, -2.4, -0.8, 0.8, 2.4, 4, 5.6, 7.2];
export const FLOOR = 0.16;
/** Where the columns under the platforms stand. */
export const COLUMN_US = [-28, -13, 2, 18, 30];

/** A place in a station, on the map. */
export const placeIn = (s: StationPlan, u: number, v: number) => ({ x: s.x + u, z: s.z + v });

/** Ground-level solids: walls, columns, gates, the stairs' underside and the lift. */
export const METRO_SOLIDS: (Box & { name: string; height: number })[] = STATIONS.flatMap((s) => {
  const at = (name: string, u0: number, u1: number, v0: number, v1: number, height: number) =>
    ({ name, minX: s.x + u0, maxX: s.x + u1, minZ: s.z + v0, maxZ: s.z + v1, height });
  const { u0, u1, half } = HALL;
  return [
    // Glass walls, open at the west end and half way down each side.
    ...[-1, 1].flatMap((side) => {
      const [a, b] = side < 0 ? [-half - 0.15, -half + 0.15] : [half - 0.15, half + 0.15];
      return [at('PROP_MetroWall', u0, -26, a, b, 6), at('PROP_MetroWall', -20, u1, a, b, 6)];
    }),
    at('PROP_MetroWall', u1 - 0.15, u1 + 0.15, -half, half, 6),
    at('PROP_MetroWall', u0 - 0.15, u0 + 0.15, -half, -3.5, 6), at('PROP_MetroWall', u0 - 0.15, u0 + 0.15, 3.5, half, 6),
    // The fare line, closed at its sides, with walkways between the cabinets.
    ...GATE_POSTS.map((v) => at('PROP_Gate', GATES_U - 0.9, GATES_U + 0.9, v - 0.16, v + 0.16, 1.1)),
    ...[-1, 1].map((side) => at('PROP_Rail', GATES_U - 0.1, GATES_U + 0.1, Math.min(side * 7.3, side * half), Math.max(side * 7.3, side * half), 1.1)),
    at('PROP_MetroStairs', RISE.foot, RISE.top + 2, -RISE.halfWidth - 0.1, RISE.halfWidth + 0.1, 4),
    at('PROP_MetroLift', LIFT.u0, LIFT.u1, -LIFT.half, LIFT.half, 6),
    ...COLUMN_US.flatMap((u) => [-6.6, 6.6].map((v) => at('PROP_MetroColumn', u - 0.6, u + 0.6, v - 0.6, v + 0.6, 6))),
  ];
});
