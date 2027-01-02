/**
 * The rail network, in metres. Three platforms at KAIRO Central for the long trains (one west
 * into the tunnel, two over the sea to Contributor Island) and an elevated metro round the city.
 * The trains, the track drawn and the tests all read this.
 */
import { overlap, type Footprint } from '../game/vehicles/footprint.ts';
import { CARGO_CROSSING, LEVEL_CROSSING } from './roadPlan.ts';
import { along, path, turnback, type Path, type Point, type Stop, type TrainPlan } from '../game/transport/RailSim.ts';
import { M1_TRAINS, STATIONS } from './metroPlan.ts';
import { DEPOT_X, GOODS_Z, QUAY_X } from './portPlan.ts';
import { RAIL_HALL, UPPER } from './airportPlan.ts';

export const LONG_LENGTH = 51;
export const METRO_LENGTH = 26;
export const METRO_HEIGHT = 12;
export const TRACKS_Z = [-84.7, -76.7, -68.7];
/**
 * The West Line's halts, out along a causeway over the western sea. Listed from Central outwards;
 * each has a platform on its south side and `spot` is where a passenger stands on it.
 */
export const HALTS = [
  { id: 'westpark', name: 'West Park Halt', x: -180, z: -112 },
  { id: 'gullrock', name: 'Gull Rock', x: -620, z: -170 },
  { id: 'coralbay', name: 'Coral Bay', x: -1150, z: -200 },
  { id: 'lighthouse', name: 'Lighthouse Point', x: -1750, z: -240 },
  { id: 'westerly', name: 'Port Westerly', x: -2400, z: -240 },
].map((h) => ({
  ...h,
  platform: { minX: h.x - 32, maxX: h.x + 32, minZ: h.z + 2.2, maxZ: h.z + 10 },
  spot: { x: h.x, z: h.z + 5 },
}));
/** The causeway carries the track west of here. */
export const CAUSEWAY_FROM = -227;
/** The level crossing: the road it carries over the three lines. */
export const CROSSING = LEVEL_CROSSING;
/** Every road over a line at ground level: the airport road, and the cargo road. */
export const CROSSINGS = [{ id: 'road', box: LEVEL_CROSSING }, { id: 'cargo', box: CARGO_CROSSING }] as const;
/** How far outside a crossing its barrier arms come down, in metres. */
export const BARRIER_OFFSET = 1.5;
/**
 * True when a vehicle is past a crossing's barrier line and not yet clear. One held at a
 * lowered arm is not: the train would wait for it and the arm would never lift.
 */
export const fouls = (x: number, z: number, halfLength: number, id: string = 'road') => {
  const box = CROSSINGS.find((c) => c.id === id)!.box;
  const clear = BARRIER_OFFSET - 0.1;
  return x > box.minX && x < box.maxX && z + halfLength > box.minZ - clear && z - halfLength < box.maxZ + clear;
};

/**
 * True when a vehicle standing as `now` would drive further into a lowered arm by moving to
 * `pose`. Only from outside: one caught between the arms can always drive out, and so can one
 * already fouling the line, which the train is waiting for.
 */
export const barrierStops = (pose: Footprint, now: Footprint, lowered: (id: string) => number) =>
  CROSSINGS.some(({ id, box }) => lowered(id) >= 0.5 && ([[box.minZ - BARRIER_OFFSET, -1], [box.maxZ + BARRIER_OFFSET, 1]] as const).some(([z, outside]) => {
    if ((now.z - z) * outside <= 0 || fouls(now.x, now.z, now.halfLength, id)) return false;
    const arms = { x: (box.minX + box.maxX) / 2, z, yaw: 0, halfWidth: (box.maxX - box.minX) / 2 + 0.85, halfLength: 0.08 };
    const depth = overlap(pose, arms);
    return depth > 0 && depth > overlap(now, arms) + 1e-6;
  }));

/** The island platform, made ground beside the road bridge. */
export const ISLAND_PLATFORM = { minX: 327.2, maxX: 337.2, minZ: 22, maxZ: 80 };

/** Platforms along Central's tracks; the first is the station's own. */
export const PLATFORMS = [
  { minX: 90, maxX: 146, minZ: -95.7, maxZ: -88.3 },
  { minX: 80, maxX: 142, minZ: -82.7, maxZ: -78.5 },
  { minX: 80, maxX: 142, minZ: -74.7, maxZ: -70.5 },
];
/** Where a passenger presses E for each long-distance platform. */
export const PLATFORM_SPOTS = [{ x: 104, z: -89.7 }, { x: 104, z: -80.7 }, { x: 104, z: -72.7 }];
export const ISLAND_SPOT = { x: 331, z: 50 };

const CENTRAL_X = 110;
// Over the sea from the second track, up on a deck over the metro's island leg (its crest is 11 m), then down.
const SEA: Point[] = [
  [212, TRACKS_Z[1]!, 0], [232, TRACKS_Z[1]!, 14], [258, TRACKS_Z[1]!, 18], [274, TRACKS_Z[1]!, 12], [290, TRACKS_Z[1]!, 7],
  [325, TRACKS_Z[1]!, 7], [325, -55, 7], [325, -30, 7], [325, -8, 4], [325, 16, 0], [325, 80, 0],
];

// From the buffers at Central, westward.
// West along the first track, north past the metro's buffers, then west at z -112 across the airport road.
const west = path([[140, TRACKS_Z[0]!], [-24, TRACKS_Z[0]!], [-24, -112], [-180, -112],
  [-230, -112], [-300, -120], [-440, -156], [-560, -170], [-800, -172],
  [-1050, -200], [-1500, -200], [-1650, -240], [-2440, -240]]);
/** Where the West Line's curves begin and end, and the speed through each, in metres a second. */
const CURVES = [[-230, -560, 16], [-800, -1050, 20], [-1500, -1650, 16]] as const;
const bend = (x: number) => nearest(west, x, x > -230 ? -112 : x > -560 ? -150 : x > -1050 ? -185 : -220);
const express = path([[80, TRACKS_Z[1]!], ...SEA]);
const local = path([[80, TRACKS_Z[2]!], [140, TRACKS_Z[2]!], [170, TRACKS_Z[1]!], ...SEA]);

/** Where the cargo road crosses one of the Island lines, in metres along it. */
const cargoCrossing = (line: Path) =>
  ({ id: 'cargo', from: nearest(line, CARGO_CROSSING.minX, TRACKS_Z[1]!), to: nearest(line, CARGO_CROSSING.maxX, TRACKS_Z[1]!) });

const stop = (line: Path, id: string, name: string, x: number, z: number, dwell: number): Stop =>
  ({ id, name, s: nearest(line, x, z), dwell });

/** Metres along a line to the point on it nearest `x`, `z`. */
export function nearest(line: Path, x: number, z: number): number {
  let best = 0;
  let far = Infinity;
  const at = { x: 0, y: 0, z: 0, yaw: 0 };
  for (let s = 0; s <= line.total; s += 0.5) {
    along(line, s, at);
    const d = Math.hypot(at.x - x, at.z - z);
    if (d < far) {
      far = d;
      best = s;
    }
  }
  return best;
}

const islandStop = (line: Path) => stop(line, 'island', 'Contributor Island', 325, 50, 20);

export const LONG_TRAINS: TrainPlan[] = [
  {
    id: 'west', name: 'West Line', line: west, length: LONG_LENGTH, speed: 32, start: 0,
    stops: [stop(west, 'central-1', 'KAIRO Central, platform 1', CENTRAL_X, TRACKS_Z[0]!, 25),
      ...HALTS.map((h, i) => stop(west, h.id, h.name, h.x, h.z, i === HALTS.length - 1 ? 30 : 12))],
    crossings: [{ id: 'road', from: nearest(west, CROSSING.maxX, -112), to: nearest(west, CROSSING.minX, -112) }],
    limits: CURVES.map(([from, to, speed]) => ({ from: bend(from), to: bend(to), speed })),
    // A signal stands before each curve, both ways, and clears for a train slow enough for it.
    signals: CURVES.flatMap(([from, to, speed]) => [
      { s: bend(from) - 20, dir: 1 as const, speed }, { s: bend(to) + 20, dir: -1 as const, speed },
    ]),
  },
  {
    id: 'express', name: 'Island Express', line: express, length: LONG_LENGTH, speed: 22, start: 0, block: 'sea',
    stops: [stop(express, 'central-2', 'KAIRO Central, platform 2', CENTRAL_X, TRACKS_Z[1]!, 22), islandStop(express)],
    crossings: [cargoCrossing(express)],
  },
  {
    id: 'local', name: 'Island Local', line: local, length: LONG_LENGTH, speed: 15, start: 0, block: 'sea',
    stops: [stop(local, 'central-3', 'KAIRO Central, platform 3', CENTRAL_X, TRACKS_Z[2]!, 40), islandStop(local)],
    crossings: [cargoCrossing(local)],
  },
];

/** The metro's middle line, in the order the outer track runs it. */
/** Points along a circular arc of radius `r` about (cx, cz), from angle a0 to a1 in radians, one every ~3 m. */
function arc(cx: number, cz: number, r: number, a0: number, a1: number): Point[] {
  const n = Math.max(1, Math.ceil((Math.abs(a1 - a0) * r) / 3));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as Point;
  });
}
/** Central's middle: the ring's hub straight runs over the hall. */
const [HX, HZ] = [STATIONS[0].x, STATIONS[0].z];
/** The ring's way out of the hub: an S of two 40 m arcs, 26 m across, then east, then the turn south at x 150. */
const S_PHI = Math.acos(1 - 13 / 40);
const HUB_EXIT: Point[] = [
  ...arc(HX + 14, HZ + 40, 40, -Math.PI / 2, -Math.PI / 2 + S_PHI),
  ...arc(HX + 73, HZ - 14, 40, Math.PI / 2 + S_PHI, Math.PI / 2).slice(1),
  [124, HZ + 26], ...arc(124, HZ + 52, 26, -Math.PI / 2, 0).slice(1), // the turn south stays at x 150
];

const RING: Point[] = [
  // Starts where it did before the hub moved east, so the piers beyond the hub keep their places.
  [HX - 28, HZ], [HX + 14, HZ], ...HUB_EXIT.slice(1), [150, -35], [146, -5], [125, 18], [90, 36], [30, 46], [-55, 48],
  [-90, 38], [-108, 8], [-118, -30], [-145, -55], [-158, -92], [-142, -128], [-108, -143], [-62, -143],
  [-44, -136], [-32, -118], [HX - 48, HZ],
];

/** The metro's stops, and where on the ground a passenger gets on and off. */
export const METRO_STOPS = [
  { id: 'central', name: 'Central', at: [HX, HZ], entrance: { x: HX, z: HZ + 10 } },
  { id: 'port', name: 'Port', at: [140, -45], entrance: { x: 135, z: -32.4 } },
  { id: 'beach', name: 'Beach', at: [30, 46], entrance: { x: 30, z: 40 } },
  { id: 'hospital', name: 'Hospital', at: [-108, 8], entrance: { x: -102, z: 8 } },
  { id: 'park', name: 'West Park', at: [-150, -70], entrance: { x: -144, z: -70 } },
  { id: 'airport', name: 'Airport Road', at: [-75, -143], entrance: { x: -75, z: -155 } },
] as const;

/**
 * Each metro stop's station house: a hall 7 m out from the foot of its stair, on the side away from
 * the platform. The hall is 9 m across and 7 m deep, and its name goes on the front. At the Airport
 * Road stop the shuttle runs north from the entrance, so that hall stands 11 m to the west of it.
 */
export const STATION_HALLS = METRO_STOPS.filter((m) => m.id !== 'central').map((m) => {
  const dx = m.entrance.x - m.at[0], dz = m.entrance.z - m.at[1];
  const len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const across = m.id === 'airport' ? -11 : 0;
  const x = m.entrance.x + ux * 7 + -uz * across, z = m.entrance.z + uz * 7 + ux * across;
  const half = { along: 3.5, across: 4.5 };
  const reach = { x: Math.abs(ux) * half.along + Math.abs(uz) * half.across, z: Math.abs(uz) * half.along + Math.abs(ux) * half.across };
  return {
    id: m.id, name: m.name, x, z, ux, uz, yaw: Math.atan2(ux, uz),
    aabb: { minX: x - reach.x, maxX: x + reach.x, minZ: z - reach.z, maxZ: z + reach.z },
  };
});

/** The ring's corners rounded into curves that still pass through every point given. */
function rounded(points: readonly Point[], steps = 8): Point[] {
  return points.flatMap((p1, i) => {
    const at = (k: number) => points[(i + k + points.length) % points.length]!;
    const [p0, p2, p3] = [at(-1), at(1), at(2)];
    // Centripetal, so that short stretches beside long ones do not bulge.
    const knot = (a: Point, b: Point) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
    const [a, b, c] = [knot(p0, p1), knot(p1, p2), knot(p2, p3)];
    return Array.from({ length: steps }, (_, k): Point => {
      const t = k / steps;
      const along = (n: 0 | 1) => {
        const m1 = (p2[n] - p1[n]) + b * ((p1[n] - p0[n]) / a - (p2[n] - p0[n]) / (a + b));
        const m2 = (p2[n] - p1[n]) + b * ((p3[n] - p2[n]) / c - (p3[n] - p1[n]) / (b + c));
        return (2 * p1[n] - 2 * p2[n] + m1 + m2) * t ** 3 + (-3 * p1[n] + 3 * p2[n] - 2 * m1 - m2) * t ** 2 + m1 * t + p1[n];
      };
      return [along(0), along(1)];
    });
  });
}

/** Half the distance between the ring's two tracks. */
export const RING_GAP = 2.05;

/** The Central hub: the ring's height over the hub is 20.5 m, above M1's glass vault (crown 18.1 m). */
const HUB = { height: 20.5, fall: 40 };
export const HUB_RING_HEIGHT = HUB.height;
/** The second-floor deck the ring runs on: 9 m wide along `span`, carried on beams and pillars. */
export const HUB_DECK = {
  span: [[HX - 26, HZ], ...HUB_EXIT] as Point[], half: 4.5, bottom: 19.4, top: 20.1, beamBottom: 18.6,
  beams: [{ x: HX - 26, z: [HZ - 12.6, HZ + 12.6] }, { x: HX + 14, z: [HZ - 12.6, HZ + 12.6] }] as const,
  endBeam: { z: HZ + 52, x: [144, 156] } as const,
  pillarZ: [HZ - 12, HZ + 12] as const,
};
/** How far a place is from the deck's centre line, along the ring's path through the hub. */
export function spanDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < HUB_DECK.span.length; i++) {
    const [ax, az] = HUB_DECK.span[i - 1]!;
    const [bx, bz] = HUB_DECK.span[i]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
/** The hub's ground footprint: M1's platform and hall, which the viaduct piers must not stand in. */
export const STATION_FOOTPRINTS = [{ minX: HX - 32, maxX: HX + 32, minZ: HZ - 10, maxZ: HZ + 10 }];
/** 1 on the deck, falling to 0 over `fall` metres beyond its edge. */
function hubWeight(x: number, z: number): number {
  const t = Math.min(1, Math.max(0, (spanDistance(x, z) - HUB_DECK.half) / HUB.fall));
  return 1 - t * t * (3 - 2 * t);
}

/** The ring moved sideways by `side` (+1 or -1; 0 for the middle), and dipped at its stops. */
function offset(points: readonly Point[], side: number): Point[] {
  return points.map(([x, z], i) => {
    const [ax, az] = points[(i + points.length - 1) % points.length]!;
    const [bx, bz] = points[(i + 1) % points.length]!;
    const d = Math.hypot(bx - ax, bz - az);
    const k = hubWeight(x, z);
    return [x + ((bz - az) / d) * side * RING_GAP, z - ((bx - ax) / d) * side * RING_GAP, METRO_HEIGHT + (HUB.height - METRO_HEIGHT) * k];
  });
}

const CURVED = rounded(RING);
export const METRO_LINES = [path(offset(CURVED, 1), true), path(offset(CURVED, -1).reverse(), true)];
/** The middle of the viaduct, between the two tracks, where its piers stand. */
export const METRO_SPINE = path(offset(CURVED, 0), true);
const WAYS = ['Outer ring', 'Inner ring'];

export const METRO_TRAINS: TrainPlan[] = METRO_LINES.flatMap((line, way) => {
  const stops = METRO_STOPS.map((m) => stop(line, m.id, m.name, m.at[0], m.at[1], 10)).sort((a, b) => a.s - b.s);
  return [0, Math.floor(stops.length / 2)].map((start, n) => ({
    id: `metro-${way}-${n}`, name: `Metro ${WAYS[way]}`, line, stops, length: METRO_LENGTH, speed: 17, start, electric: true,
  }));
});

/**
 * The airport shuttle: from the metro's Airport Road stop, north along the airport road's side to a
 * platform by the terminal, then back the same way. One train on one track.
 */
/**
 * Turns each corner of a route into a curve `radius` long, so the track bends rather than kinks.
 * Each corner is a quadratic curve from the point before it to the point after it, with the corner as
 * its control point; the height is carried along the same curve.
 */
function curved(points: readonly Point[], radius: number): Point[] {
  const out: Point[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!, [cx, cz] = points[i + 1]!;
    const [ah, bh, ch] = [points[i - 1]![2] ?? 0, points[i]![2] ?? 0, points[i + 1]![2] ?? 0];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz);
    const t = Math.min(radius, l1 / 2, l2 / 2);
    const from: Point = [bx + ((ax - bx) / l1) * t, bz + ((az - bz) / l1) * t, bh + ((ah - bh) * t) / l1];
    const to: Point = [bx + ((cx - bx) / l2) * t, bz + ((cz - bz) / l2) * t, bh + ((ch - bh) * t) / l2];
    const steps = 12;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, v = 1 - u;
      out.push([
        v * v * from[0] + 2 * v * u * bx + u * u * to[0],
        v * v * from[1] + 2 * v * u * bz + u * u * to[1],
        v * v * (from[2] ?? 0) + 2 * v * u * bh + u * u * (to[2] ?? 0),
      ]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** The shuttle's rail height on the second floor: the walking deck plus the rail's own height. */
const RAIL_FLOOR = UPPER.y + 0.35;
/** Out of the city by the west edge, north past the hangars, then east through the terminal's west wall. */
export const SHUTTLE_TOP: Point[] = curved([
  [-75, -143, METRO_HEIGHT],
  [-255, -143, METRO_HEIGHT],
  [-255, RAIL_HALL.z, RAIL_FLOOR],
  [-44, RAIL_HALL.z, RAIL_FLOOR],
], 30);
export const SHUTTLE_OUT = path(SHUTTLE_TOP);
const SHUTTLE_HOME = path([...SHUTTLE_TOP].reverse());
const SHUTTLE_LEN = SHUTTLE_OUT.total;
export const SHUTTLE_LINE = turnback([
  { line: SHUTTLE_OUT, from: 0, to: SHUTTLE_LEN },
  { line: SHUTTLE_HOME, from: 0, to: SHUTTLE_LEN },
]);
/** The outside station, west of the airport fence: the nearest point of the out leg to it. */
export const OUTSIDE_STATION = { x: -255, z: -514 };
function nearestS(line: Path, x: number, z: number): number {
  let best = 0, gap = Infinity;
  for (let s = 0; s <= line.total; s += 0.5) {
    const p = along(line, s);
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < gap) { gap = d; best = s; }
  }
  return best;
}
export const OUTSIDE_S = nearestS(SHUTTLE_OUT, OUTSIDE_STATION.x, OUTSIDE_STATION.z);
/**
 * The stops in the order they lie on the line. The outside station is on both legs, so the train
 * calls at it going out and again coming back; the terminal sits between them.
 */
export const SHUTTLE_STOPS: Stop[] = [
  { id: 'shuttle-outside', name: 'Airport Gate', s: OUTSIDE_S, dwell: 14 },
  { id: 'shuttle-terminal', name: 'Airport Terminal', s: SHUTTLE_LEN - METRO_LENGTH / 2, dwell: 20 },
  { id: 'shuttle-outside-back', name: 'Airport Gate', s: 2 * SHUTTLE_LEN - OUTSIDE_S, dwell: 14 },
  { id: 'shuttle-road', name: 'Airport Road', s: 2 * SHUTTLE_LEN - 14, dwell: 14 },
];
export const SHUTTLE_TRAINS: TrainPlan[] = [{
  id: 'shuttle-airport-0', name: 'Airport Shuttle', line: SHUTTLE_LINE, length: METRO_LENGTH, speed: 15,
  start: 3, stops: SHUTTLE_STOPS, electric: true,  // an index into the stops: the Airport Road stop
}];

/** The two goods trains of the cargo port, each on a track of its own. */
export const GOODS_TRAINS: TrainPlan[] = GOODS_Z.map((z, i) => {
  const line = path([[DEPOT_X - 30, z], [QUAY_X + 40, z]]);
  return {
    id: `goods-${i}`, name: `Goods ${i + 1}`, line, length: LONG_LENGTH, speed: 8, start: i,
    stops: [stop(line, `goods-yard-${i}`, 'the container yard', DEPOT_X, z, 20), stop(line, `goods-quay-${i}`, 'the quay', QUAY_X, z, 34)],
  };
});

export const RAIL_PLANS: TrainPlan[] = [...LONG_TRAINS, ...METRO_TRAINS, ...GOODS_TRAINS, ...M1_TRAINS, ...SHUTTLE_TRAINS];
