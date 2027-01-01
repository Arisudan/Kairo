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
  { id: 'm1-central', name: 'Central District', x: 55, z: -134, side: 1, mouth: -1 },
  { id: 'm1-island', name: 'Contributor Island', x: 420, z: 128, side: -1, mouth: 1 },
];
/** Made ground for the island terminal, joined to the island's south shore. */
export const ISLAND_TERMINAL_LAND: Box = { minX: 383, maxX: 456, minZ: 110, maxZ: 141 };

const RADIUS = 60;
/** Where the two curves would meet if they were corners. */
const CORNERS = [[247, STATIONS[0].z], [286, 128]] as const;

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
/** Level from Central's platform to the first corner, then down the island leg. */
const flat = centreLine([STATIONS[0].x - TAIL, STATIONS[0].z], [[60, STATIONS[0].z], ...CORNERS], [STATIONS[1].x + TAIL, STATIONS[1].z]);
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

/**
 * Track A runs out to the island on the left of the line and track B runs home on the right; neither crosses
 * the other. Each station is an island platform with a track either side: a train arrives on one face and
 * leaves from the other, so an arrival and a departure can use the platform together.
 */
export const TRACK_A = path(beside((s) => -spread(s)));
export const TRACK_B = path(beside(spread));
export const RUN_OUT = TRACK_A;
export const RUN_HOME = path([...beside(spread)].reverse());

/** The U-turn at one buffer end, joining track A's end to track B's: 0 for Central, 1 for the island. */
function turnAt(end: 0 | 1): Path {
  const pts = CENTRE.points;
  const [c, n] = end ? [pts[pts.length - 1]!, pts[pts.length - 2]!] : [pts[0]!, pts[1]!];
  const d = Math.hypot(c[0] - n[0], c[1] - n[1]);
  // The unit direction along the line, and across it (to the right, as `beside` offsets).
  const [dx, dz] = end ? [(c[0] - n[0]) / d, (c[1] - n[1]) / d] : [(n[0] - c[0]) / d, (n[1] - c[1]) / d];
  const across = [-dz, dx] as const;
  const out = end ? [dx, dz] as const : [-dx, -dz] as const;
  const S = PLATFORM_TRACK;
  const R = S;
  // Semicircle from track A (left, -S) round the buffers to track B (right, +S).
  const mid = [c[0], c[1]] as const;
  const steps = 12;
  const points: Point[] = Array.from({ length: steps + 1 }, (_, i) => {
    const phi = (Math.PI * i) / steps;
    const x = mid[0] + R * (-Math.cos(phi) * across[0] + Math.sin(phi) * out[0]);
    const z = mid[1] + R * (-Math.cos(phi) * across[1] + Math.sin(phi) * out[1]);
    return [x, z, RAIL_Y] as const;
  });
  // Run from track A into track B at the island; from track B into track A at Central.
  return path(end ? points : [...points].reverse());
}
export const TURN_CENTRAL = turnAt(0);
export const TURN_ISLAND = turnAt(1);
/** The U-turns alone, for laying their track. */
export const CROSSOVERS = [TURN_CENTRAL, TURN_ISLAND];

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
/** Where a station's platform on this track is: Central's arrivals on track B, the island's on track A. */
const onFace = (line: Path, n: 0 | 1) => {
  const { x, z, side } = STATIONS[n];
  return nearestTo(line, x, z + side * PLATFORM_TRACK);
};

/** The whole trip as one ring: out on A, the island's U-turn, home on B, Central's U-turn. */
const T_A = RUN_OUT.total;
const T_UI = TURN_ISLAND.total;
const T_B = RUN_HOME.total;
const T_UC = TURN_CENTRAL.total;
export const M1_RING = turnback([
  { line: RUN_OUT, from: 0, to: T_A },
  { line: TURN_ISLAND, from: 0, to: T_UI },
  { line: RUN_HOME, from: 0, to: T_B },
  { line: TURN_CENTRAL, from: 0, to: T_UC },
]);
const ROUND = M1_RING.total;
/** Where track B's leg starts on the ring: home from the island. */
export const HOME_FROM = T_A + T_UI;
/** Ring metres of each stop: the island on track A, Central on track B. */
const ISLAND_S = onFace(RUN_OUT, 1);
const CENTRAL_S = HOME_FROM + onFace(RUN_HOME, 0);

/** Sections only one train may be in. Each turn and each platform approach is one section per track. */
const TURN = 6;
const HOLD = CROSSED + 6;
const SPLIT = 2;
const between = (id: string, from: number, to: number) => {
  const n = SPLIT;
  return Array.from({ length: n }, (_, i) => ({ id: `${id}${i + 1}`, from: from + ((to - from) * i) / n, to: from + ((to - from) * (i + 1)) / n }));
};
export const SECTIONS = [
  { id: 'Island-A', from: T_A - HOLD, to: T_A - TURN },
  { id: 'Island-turn', from: T_A - TURN, to: HOME_FROM + TURN },
  { id: 'Island-B', from: HOME_FROM + TURN, to: HOME_FROM + HOLD },
  ...between('A', HOLD, T_A - HOLD),
  ...between('B', HOME_FROM + HOLD, ROUND - T_UC - HOLD),
  { id: 'Central-B', from: ROUND - T_UC - HOLD, to: ROUND - T_UC - TURN },
  { id: 'Central-turn', from: ROUND - T_UC - TURN, to: TURN },
  { id: 'Central-A', from: TURN, to: HOLD },
];

const DWELL = 26;
export const M1_STOPS = STATIONS.map(({ id, name }, n) => ({ id, name, s: n ? ISLAND_S : CENTRAL_S, dwell: DWELL }));

/** Ring metres for a point on each track, from the line's own metres. */
const onA = (s: number) => s;
const onB = (s: number) => HOME_FROM + (LINE_LENGTH - s);

/** The speed limits: through each U-turn, and round each curve on the line, on both tracks. */
const CURVE_SPEED = 12;
const THROAT_SPEED = 9;
const curveSpans = (() => {
  const reach = (n: 0 | 1) => nearestTo(CENTRE, CORNERS[n][0], CORNERS[n][1]);
  const half = (RADIUS * Math.atan2(CORNERS[1][1] - CORNERS[0][1], CORNERS[1][0] - CORNERS[0][0])) / 2;
  return [reach(0), reach(1)].map((s) => [s - half, s + half] as const);
})();
export const M1_TRAINS: TrainPlan[] = [0, 1].map((start) => ({
  id: `m1-${start}`, name: 'Metro M1', line: M1_RING, length: M1_LENGTH, speed: 22, start, stops: M1_STOPS,
  sections: SECTIONS, electric: true, termini: true,
  limits: [
    { from: T_A - CROSSED, to: HOME_FROM + CROSSED, speed: THROAT_SPEED },
    { from: ROUND - CROSSED, to: ROUND, speed: THROAT_SPEED }, { from: 0, to: CROSSED, speed: THROAT_SPEED },
    ...curveSpans.flatMap(([a, b]) => [{ from: onA(a), to: onA(b), speed: CURVE_SPEED }, { from: onB(b), to: onB(a), speed: CURVE_SPEED }]),
  ],
}));

/**
 * The south shuttle: a third train on its own track, south of the hall beside the two M1 tracks.
 * It runs between two buffers along one track, out and back on the same rails. Kept out of
 * M1_TRAINS until its track, platform and cars are drawn.
 */
export const SOUTH = { z: STATIONS[0].z + 16, x0: 10, x1: 100, platformX: STATIONS[0].x };
/** Ground level: the shuttle's rail sits just above the ground, so its bed rests on it. */
export const SOUTH_RAIL = RAIL_Y;
export const SOUTH_OUT = path([[SOUTH.x0, SOUTH.z, SOUTH_RAIL], [SOUTH.x1, SOUTH.z, SOUTH_RAIL]]);
const SOUTH_BACK = path([[SOUTH.x1, SOUTH.z, SOUTH_RAIL], [SOUTH.x0, SOUTH.z, SOUTH_RAIL]]);
const SOUTH_LEG = SOUTH_OUT.total;
export const SOUTH_LOOP = turnback([
  { line: SOUTH_OUT, from: 0, to: SOUTH_LEG },
  { line: SOUTH_BACK, from: 0, to: SOUTH_LEG },
]);
export const SOUTH_STOPS = [
  { id: 'south-out', name: 'Central District, south platform', s: SOUTH.platformX - SOUTH.x0, dwell: DWELL },
  { id: 'south-back', name: 'Central District, south platform', s: SOUTH_LEG + (SOUTH.x1 - SOUTH.platformX), dwell: DWELL },
];
/**
 * The south platform, beside the shuttle's track on its south side, in the station's `u` and `v`.
 * Its stair comes down from `top` to the ground at `foot`, and the ground plate is at the foot.
 */
export const SOUTH_PLATFORM = { v0: 17.6, v1: 21.6, top: PLATFORM.top };
export const SOUTH_STAIR = { u0: 26, u1: 30, top: 21.6, foot: 34 };
/** One section for each leg of the shuttle: a signal guards each, at its start. */
export const SOUTH_SECTIONS = [
  { id: 'South-out', from: 0, to: SOUTH_LEG },
  { id: 'South-back', from: SOUTH_LEG, to: SOUTH_LOOP.total },
];
export const SOUTH_TRAIN: TrainPlan = {
  id: 'm1-south', name: 'Metro M1 south shuttle', line: SOUTH_LOOP, length: M1_LENGTH, speed: 16, start: 0,
  stops: SOUTH_STOPS, sections: SOUTH_SECTIONS, electric: true, termini: true,
};

/** The bridge: from shore to shore, and its two pylons, as metres along the middle of the line. */
/** Measured back from the island's end, so that moving Central along the line leaves the bridge where it was. */
export const BRIDGE_SPAN = { from: LINE_LENGTH - 432.5, to: LINE_LENGTH - 72 };
const mid = LINE_LENGTH - 266.25;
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
 * Central's escalator pair, past the fare line on each end of the platform: one climbs from the hall to the
 * platform, the other drops from the platform to the hall. Each has a lane of its own, clear of the gate posts,
 * the lift and the columns. `foot` is on the hall floor and `top` on the platform, both in Central's `u`.
 */
export const ESCALATORS = [
  { id: 'climb-west', foot: -33, top: -16, v0: -0.55, v1: 0.55, carry: 0.75 },
  { id: 'drop-east', foot: 31.5, top: 14.5, v0: 2.2, v1: 3.6, carry: 0.75 },
] as const;

/**
 * The way up from the hall floor to the ring deck over Central, in Central's `u` and `v`, inside the northern bay.
 * A switchback: `up` climbs north from the foot at the hall's north wall (`footV`) to a landing at mid-height, and
 * `down` climbs back south until it meets the deck's north edge (`topV`), where the walk is on the deck at `deckTop`.
 * The hall's north wall has a gap for the bay's doorway. The lift car rises inside the hall beside the deck's edge.
 */
export const HUB_WAY = {
  footV: -9, topV: -4.5, deckTop: 20.1,
  bay: { u0: -13, u1: -6.5, v0: -30, v1: -9 },
  doorway: { u0: -13, u1: -6.5 },
  up: { u0: -12.5, u1: -9.5, from: -9, to: -25 },
  landing: { u0: -12.5, u1: -6.5, v0: -28, v1: -25 },
  down: { u0: -9.5, u1: -6.5, from: -25, to: -4.5 },
  lift: { u0: -4.5, u1: -0.5, v0: -8.5, v1: -4.5 },
  reach: { u0: -36, u1: 45, v1: 36 },
};

/** The hall under the platform. */
export const HALL = { u0: -44, u1: 88, half: 9 };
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
      const [g0, g1] = side < 0 ? [HUB_WAY.doorway.u0, HUB_WAY.doorway.u1] : [-26, -20]; // the north wall opens onto the bay's doorway
      return [at('PROP_MetroWall', u0, g0, a, b, 6), at('PROP_MetroWall', g1, u1, a, b, 6)];
    }),
    at('PROP_MetroWall', u1 - 0.15, u1 + 0.15, -half, half, 6),
    at('PROP_MetroWall', u0 - 0.15, u0 + 0.15, -half, -3.5, 6), at('PROP_MetroWall', u0 - 0.15, u0 + 0.15, 3.5, half, 6),
    // The fare line, closed at its sides, with walkways between the cabinets.
    ...GATE_POSTS.map((v) => at('PROP_Gate', GATES_U - 0.9, GATES_U + 0.9, v - 0.16, v + 0.16, 1.1)),
    ...[-1, 1].map((side) => at('PROP_Rail', GATES_U - 0.1, GATES_U + 0.1, Math.min(side * 7.3, side * half), Math.max(side * 7.3, side * half), 1.1)),
    at('PROP_MetroStairs', RISE.foot, RISE.top + 2, -RISE.halfWidth - 0.1, RISE.halfWidth + 0.1, 4),
    at('PROP_MetroLift', LIFT.u0, LIFT.u1, -LIFT.half, LIFT.half, 6),
    // The northern extension: its glass walls, and the lift shaft beside the top landing.
    at('PROP_MetroWall', HUB_WAY.bay.u0 - 0.15, HUB_WAY.bay.u0 + 0.15, HUB_WAY.bay.v0, HUB_WAY.bay.v1, 22.5),
    at('PROP_MetroWall', HUB_WAY.bay.u1 - 0.15, HUB_WAY.bay.u1 + 0.15, HUB_WAY.bay.v0, HUB_WAY.bay.v1, 22.5),
    at('PROP_MetroWall', HUB_WAY.bay.u0, HUB_WAY.bay.u1, HUB_WAY.bay.v0 - 0.15, HUB_WAY.bay.v0 + 0.15, 22.5),
    ...COLUMN_US.flatMap((u) => [-6.6, 6.6].map((v) => at('PROP_MetroColumn', u - 0.6, u + 0.6, v - 0.6, v + 0.6, 6))),
  ];
});
