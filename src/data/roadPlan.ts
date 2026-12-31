/**
 * The road network in one place, in metres. Lanes, junctions, signals, the level crossing, the
 * drawing (`game/world/Roads.ts`) and the crowd's walking grid are all worked out from here, so a
 * road is never wider to look at than it is to drive on.
 *
 * Classes: the main and airport roads are divided arterials with two lanes each way; the forecourt,
 * the bridge and the cargo road have one wide lane each way; the old town has two-way streets.
 * Traffic keeps left.
 */
export type RoadRect = { minX: number; maxX: number; minZ: number; maxZ: number };

export const LANE = 3.5;
/** Across an arterial, from its middle: the planted median, the middle of each lane, the kerb. */
export const ARTERIAL = { median: 1.3, inner: 3.35, outer: 6.85, half: 9 } as const;
export const PAVEMENT = 2.4;

/** The middle of the main road (running east and west) and of the airport road (north and south). */
export const MAIN_Z = -43.15;
export const AIRPORT_X = -37.15;

export const MAIN_ROAD: RoadRect = { minX: -119, maxX: 170, minZ: MAIN_Z - ARTERIAL.half, maxZ: MAIN_Z + ARTERIAL.half };
/** Between the pillars of the departures deck, which fix its width. */
export const FORECOURT: RoadRect = { minX: -30.2, maxX: 44, minZ: -596.25, maxZ: -586.05 };
export const AIRPORT_ROAD: RoadRect = { minX: AIRPORT_X - ARTERIAL.half, maxX: AIRPORT_X + ARTERIAL.half, minZ: -583.5, maxZ: MAIN_ROAD.minZ };
/** The old town's cross street, carried up to the main road. */
export const SIDE_STREET: RoadRect = { minX: 12.3, maxX: 18.9, minZ: MAIN_ROAD.maxZ, maxZ: -17.3 };
export const CROSS_STREET: RoadRect = { ...SIDE_STREET, minZ: SIDE_STREET.maxZ, maxZ: 11.1 };
/** Along the beach: a parking bay on the town side, then a lane each way. */
export const FRONT_STREET: RoadRect = { minX: -18, maxX: 55.4, minZ: 11.1, maxZ: 19.9 };
export const PARKING_BAY = 2.5;
/** The middle of each lane. Eastbound keeps left, on the town side; so does northbound, on the west. */
export const TOWN_LANES = { east: 15.2, west: 18.25, north: 14.1, south: 17.2 } as const;
/** Where the old town model's parked cars belong: `[found at, stands at, turned]`, in metres and radians. */
export const TOWN_CARS: readonly { from: readonly [number, number]; to: readonly [number, number]; turn: number }[] = [
  { from: [-7.5, 12.8], to: [-8, 12.4], turn: 0 },
  { from: [5.4, 15.2], to: [1, 12.4], turn: 0 },
  { from: [14, -5.4], to: [31, 12.4], turn: Math.PI / 2 },
  { from: [34.7, 12.8], to: [39.2, 12.4], turn: 0 },
];
/** The North Quarter's share of the main road. */
export const QUARTER_ROAD: RoadRect = { ...MAIN_ROAD, minX: -16, maxX: 72 };

/** The middle of the forecourt's two lanes, from its own middle. */
export const FORECOURT_Z = (FORECOURT.minZ + FORECOURT.maxZ) / 2;
export const FORECOURT_LANE = 2.6;

const acrossMain = { minZ: MAIN_ROAD.minZ, maxZ: MAIN_ROAD.maxZ };
export const HOSPITAL_CORNER: RoadRect = { minX: AIRPORT_ROAD.minX, maxX: AIRPORT_ROAD.maxX, ...acrossMain };
export const SIDE_CORNER: RoadRect = { minX: SIDE_STREET.minX, maxX: SIDE_STREET.maxX, ...acrossMain };
export const PORT_CORNER: RoadRect = { minX: 100, maxX: 117, ...acrossMain };
/** The airport road over the railway. */
export const LEVEL_CROSSING: RoadRect = { minX: AIRPORT_ROAD.minX, maxX: AIRPORT_ROAD.maxX, minZ: -131, maxZ: -109 };
/** The cargo road, straight from the main road across the Island trains' line to the causeway. */
export const CARGO_LINK: RoadRect = { minX: 151, maxX: 161, minZ: -135, maxZ: -48.25 };
/** Where it crosses that line. */
export const CARGO_CROSSING: RoadRect = { minX: CARGO_LINK.minX, maxX: CARGO_LINK.maxX, minZ: -82.7, maxZ: -70.7 };

/** Across a downtown street, from its middle: the middle of each lane, the parking bay, the kerb; then the pavement. */
export const STREET = { lane: 1.95, bay: 3.75, half: 6.2, pavement: 4.6 } as const;
/** Downtown's grid, either side of the airport road: two boulevards across it and a street down each half. */
export const CITY_GRID = { south: -265, north: -430, east: 55, west: -125 } as const;
export type Street = RoadRect & { along: 'x' | 'z' };
const across = (z: number, minX: number, maxX: number): Street => ({ along: 'x', minX, maxX, minZ: z - STREET.half, maxZ: z + STREET.half });
const down = (x: number, minZ: number, maxZ: number): Street => ({ along: 'z', minX: x - STREET.half, maxX: x + STREET.half, minZ, maxZ });
export const CITY_STREETS: Street[] = [
  across(CITY_GRID.south, -203, AIRPORT_ROAD.minX), across(CITY_GRID.south, AIRPORT_ROAD.maxX, 150),
  across(CITY_GRID.north, -203, AIRPORT_ROAD.minX), across(CITY_GRID.north, AIRPORT_ROAD.maxX, 140),
  down(CITY_GRID.east, -540, -160), down(CITY_GRID.west, -535, -200),
];
const meet = (x: number, z: number): RoadRect => ({ minX: x - STREET.half, maxX: x + STREET.half, minZ: z - STREET.half, maxZ: z + STREET.half });
/** Where the boulevards cross the airport road, then where the streets meet the boulevards. */
export const HARBOUR_CROSS: RoadRect = { ...meet(AIRPORT_X, CITY_GRID.south), minX: AIRPORT_ROAD.minX, maxX: AIRPORT_ROAD.maxX };
export const CIVIC_CROSS: RoadRect = { ...meet(AIRPORT_X, CITY_GRID.north), minX: AIRPORT_ROAD.minX, maxX: AIRPORT_ROAD.maxX };
export const CITY_CORNERS: Record<'market_harbour' | 'market_civic' | 'college_harbour' | 'college_civic', RoadRect> = {
  market_harbour: meet(CITY_GRID.east, CITY_GRID.south), market_civic: meet(CITY_GRID.east, CITY_GRID.north),
  college_harbour: meet(CITY_GRID.west, CITY_GRID.south), college_civic: meet(CITY_GRID.west, CITY_GRID.north),
};

/** Turning areas and junction mouths: plain asphalt. */
export const PADS: RoadRect[] = [
  { minX: 97.5, maxX: 118, minZ: MAIN_ROAD.maxZ, maxZ: -25.2 }, // port
  { minX: 147, maxX: 151, minZ: -54, maxZ: -48.25 }, // widens the mouth of the cargo road for the turn in
  { minX: 44, maxX: 63.5, minZ: -599, maxZ: -578.5 }, // airport
  { minX: AIRPORT_ROAD.minX, maxX: AIRPORT_ROAD.maxX, minZ: MAIN_ROAD.maxZ, maxZ: -30 }, // the hospital car park's way in
  { minX: AIRPORT_ROAD.minX, maxX: FORECOURT.minX, minZ: FORECOURT.minZ, maxZ: AIRPORT_ROAD.minZ }, // from the airport road into the forecourt
];
/** Kerbs rounded off where one road turns into another: the corner, and which way the asphalt fills. */
export const FILLETS: { x: number; z: number; dx: 1 | -1; dz: 1 | -1; radius: number }[] = [
  { x: HOSPITAL_CORNER.maxX, z: HOSPITAL_CORNER.minZ, dx: 1, dz: -1, radius: 4.2 },
  { x: HOSPITAL_CORNER.minX, z: HOSPITAL_CORNER.minZ, dx: -1, dz: -1, radius: 4.2 },
];
export const FILLET_PADS: RoadRect[] = FILLETS.map(({ x, z, dx, dz, radius: r }) => ({
  minX: Math.min(x, x + dx * r), maxX: Math.max(x, x + dx * r), minZ: Math.min(z, z + dz * r), maxZ: Math.max(z, z + dz * r),
}));

/** The crossing in front of a stop line and the room round it, which the median leaves open. */
const CROSSING_ROOM = 3;
/** More where the bus swings its tail out: at the port's turning area and the hospital corner. */
const TURNING_ROOM = 7;
/** Where the main road narrows to the bridge's two lanes. */
export const TAPER = { from: 128, to: 160 };
/** The far end of the airport road, where the bridge traffic turns back. */
export const NORTH_TURN_Z = -576;
/** Openings in the median for turning round, and for the hospital's front door. */
export const TURN_GAPS = { main: [-72], airport: [-196, -347, -505], half: 8 } as const;

type Span = readonly [from: number, to: number];
/** A line from `from` to `to` with the gaps taken out of it; scraps are dropped. */
function between([from, to]: Span, gaps: readonly Span[]): Span[] {
  const found: Span[] = [];
  let at = from;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a - at > 4) found.push([at, a]);
    at = Math.max(at, b);
  }
  if (to - at > 4) found.push([at, to]);
  return found;
}
const gapsAt = (centres: readonly number[]): Span[] => centres.map((c) => [c - TURN_GAPS.half, c + TURN_GAPS.half]);

/** The planted medians: solid to vehicles and walkers alike. */
export const MEDIANS: (RoadRect & { along: 'x' | 'z' })[] = [
  ...between([MAIN_ROAD.minX + 10, TAPER.from], [
    [HOSPITAL_CORNER.minX - CROSSING_ROOM, HOSPITAL_CORNER.maxX + TURNING_ROOM],
    [SIDE_CORNER.minX - CROSSING_ROOM, SIDE_CORNER.maxX + CROSSING_ROOM],
    [PORT_CORNER.minX - TURNING_ROOM, PORT_CORNER.maxX + TURNING_ROOM],
    ...gapsAt(TURN_GAPS.main),
  ]).map(([minX, maxX]) => ({ minX, maxX, minZ: MAIN_Z - ARTERIAL.median, maxZ: MAIN_Z + ARTERIAL.median, along: 'x' as const })),
  ...between([NORTH_TURN_Z + 18, AIRPORT_ROAD.maxZ - TURNING_ROOM], [
    [LEVEL_CROSSING.minZ - 6, LEVEL_CROSSING.maxZ + 6],
    ...[HARBOUR_CROSS, CIVIC_CROSS].map((j): Span => [j.minZ - CROSSING_ROOM, j.maxZ + CROSSING_ROOM]),
    ...gapsAt(TURN_GAPS.airport),
  ]).map(([minZ, maxZ]) => ({ minX: AIRPORT_X - ARTERIAL.median, maxX: AIRPORT_X + ARTERIAL.median, minZ, maxZ, along: 'z' as const })),
];

/** A street lamp: `arms` point across the road, in radians about the vertical; 0 is towards +x. */
export type Lamp = { x: number; z: number; height: number; reach: number; arms: number[] };
const LAMP_SPACING = 28;
/** The North Quarter's kerbside lamps, 6 m high, for the pavements. */
export const QUARTER_LAMPS: readonly (readonly [x: number, z: number])[] = ([[MAIN_ROAD.maxZ + 0.45, 0], [MAIN_ROAD.minZ - 0.4, 9]] as const).flatMap(([z, offset]) =>
  Array.from({ length: 5 }, (_, i): [number, number] => [-14 + offset + i * 18, z]).filter(([x]) => x <= 70 && (x < 9 || x > 22)));
/** Downtown's lamps: from alternate kerbs along each street, clear of the junctions, and down the promenade. */
const CITY_LAMPS: Lamp[] = [
  ...CITY_STREETS.flatMap((s): Lamp[] => {
    const x = s.along === 'x';
    const [from, to, mid] = x ? [s.minX, s.maxX, (s.minZ + s.maxZ) / 2] : [s.minZ, s.maxZ, (s.minX + s.maxX) / 2];
    const spots = Array.from({ length: Math.floor((to - from - 12) / 22) + 1 }, (_, i) => [from + 6 + i * 22, i % 2 ? 1 : -1] as const);
    return spots.flatMap(([v, side]): Lamp[] => {
      const u = mid + side * (STREET.half + 0.55);
      const at = x ? { x: v, z: u } : { x: u, z: v };
      const corner = Object.values(CITY_CORNERS).some((c) => at.x > c.minX - 6 && at.x < c.maxX + 6 && at.z > c.minZ - 6 && at.z < c.maxZ + 6);
      return corner ? [] : [{ ...at, height: 7, reach: 2.2, arms: [x ? (side * Math.PI) / 2 : side > 0 ? Math.PI : 0] }];
    });
  }),
  ...Array.from({ length: 13 }, (_, i): Lamp => ({ x: -209.6, z: -540 + i * 28, height: 5, reach: 1.2, arms: [Math.PI] })).filter((l) => Math.abs(l.z + 265) > 8 && Math.abs(l.z + 430) > 8),
];
import { POLICE_LAMPS } from './policePlan.ts';
/** Twin lamps down the medians, and single ones over the bridge and the cargo road. */
export const ROAD_LAMPS: Lamp[] = [
  ...POLICE_LAMPS,
  ...MEDIANS.flatMap((m): Lamp[] => {
    const [from, to] = m.along === 'x' ? [m.minX, m.maxX] : [m.minZ, m.maxZ];
    const count = Math.max(1, Math.round((to - from) / LAMP_SPACING));
    return Array.from({ length: count }, (_, i) => {
      const at = from + ((i + 0.5) * (to - from)) / count;
      return m.along === 'x'
        ? { x: at, z: MAIN_Z, height: 8.5, reach: 2.6, arms: [Math.PI / 2, -Math.PI / 2] }
        : { x: AIRPORT_X, z: at, height: 8.5, reach: 2.6, arms: [0, Math.PI] };
    });
  }),
  // At the corners of the big junctions, which have no median to stand on.
  { x: HOSPITAL_CORNER.minX - 1.4, z: HOSPITAL_CORNER.maxZ + 1.2, height: 8.5, reach: 2.6, arms: [Math.PI / 4] },
  { x: PORT_CORNER.minX + 8, z: MAIN_ROAD.minZ - 1.2, height: 8.5, reach: 2.6, arms: [-Math.PI / 2] },
  // The bridge, from alternate sides.
  ...[186, 222, 258, 294].map((x, i): Lamp => ({ x, z: i % 2 ? -38.35 : -47.95, height: 7, reach: 2, arms: [i % 2 ? Math.PI / 2 : -Math.PI / 2] })),
  ...[-14, 18, 50].map((z, i): Lamp => ({ x: i % 2 ? 347.1 : 337.5, z, height: 7, reach: 2, arms: [i % 2 ? Math.PI : 0] })),
  // The cargo road: beside its way down to the main road, then along the causeway.
  ...[-68, -96].map((z): Lamp => ({ x: 162, z, height: 7, reach: 2, arms: [Math.PI] })),
  ...[-265, -230, -195, -160].map((z): Lamp => ({ x: 160.3, z, height: 7, reach: 2, arms: [Math.PI] })),
  ...CITY_LAMPS,
];
