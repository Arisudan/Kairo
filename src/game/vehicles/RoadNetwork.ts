import { Vector3 } from 'three';
import { AIRPORT_X, ARTERIAL, CITY_GRID, FORECOURT_LANE, FORECOURT_Z, MAIN_Z, NORTH_TURN_Z, STREET, TAPER, TOWN_LANES } from '../../data/roadPlan.ts';

export type RoadLane = {
  id: string;
  waypoints: Vector3[];
  speed: number;
};

/** Cuts each corner of a closed loop with an arc, so that long vehicles sweep round it. */
function rounded(corners: [x: number, z: number, radius: number][], y: number): Vector3[] {
  return corners.flatMap(([x, z, radius], i) => {
    const corner = new Vector3(x, y, z);
    const [px, pz] = corners[(i + corners.length - 1) % corners.length];
    const [nx, nz] = corners[(i + 1) % corners.length];
    const back = new Vector3(px - x, 0, pz - z).normalize();
    const on = new Vector3(nx - x, 0, nz - z).normalize();
    const half = back.angleTo(on) / 2;
    const middle = corner.clone().addScaledVector(back.clone().add(on).normalize(), radius / Math.sin(half));
    const from = corner.clone().addScaledVector(back, radius / Math.tan(half)).sub(middle);
    const to = corner.clone().addScaledVector(on, radius / Math.tan(half)).sub(middle);
    const sweep = from.angleTo(to);
    const turn = Math.sign(from.z * to.x - from.x * to.z);
    const steps = Math.max(2, Math.ceil((sweep * radius) / 1.2));
    return Array.from({ length: steps + 1 }, (_, k) =>
      from.clone().applyAxisAngle(new Vector3(0, 1, 0), (turn * sweep * k) / steps).add(middle));
  });
}

const { inner, outer } = ARTERIAL;
/** Heading west and east on the main road, and north and south on the airport road, keeping left. */
const WEST = { inner: MAIN_Z + inner, outer: MAIN_Z + outer };
const EAST = { inner: MAIN_Z - inner, outer: MAIN_Z - outer };
const NORTH = { inner: AIRPORT_X - inner, outer: AIRPORT_X - outer };
const SOUTH = { inner: AIRPORT_X + inner, outer: AIRPORT_X + outer };

/**
 * Port, town street, level crossing, airport forecourt and back, in the lanes beside the median.
 * The turning areas at both ends are in `PADS` (`data/roadPlan.ts`).
 */
export const TOWN_ROUTE: RoadLane = {
  id: 'lane_port_town_airport',
  speed: 8,
  waypoints: rounded([
    [NORTH.inner, WEST.inner, 8], // west along the street, then north
    [NORTH.inner, FORECOURT_Z - FORECOURT_LANE, 6], // over the level crossing to the forecourt
    [46.5, FORECOURT_Z - FORECOURT_LANE, 6], // round the airport turning area
    [51, -595.4, 4],
    [60, -595.4, 5],
    [60, -582.2, 5],
    [51, -582.2, 4],
    [45.5, FORECOURT_Z + FORECOURT_LANE, 4],
    [SOUTH.inner, FORECOURT_Z + FORECOURT_LANE, 6], // back south
    [SOUTH.inner, EAST.inner, 8], // east along the street to the port
    [114.5, EAST.inner, 5.5], // round the port turning area
    [114.5, -28, 5.5],
    [102.5, -28, 5.5],
    [102.5, WEST.inner, 5.5],
  ], 0.185),
};

/**
 * The kerb lanes of the same roads, carried on over the bridge to Contributor Island and back.
 * Traffic keeps left, so this loop runs round outside `TOWN_ROUTE`.
 */
export const BRIDGE_ROUTE: RoadLane = {
  id: 'lane_bridge_outer',
  speed: 10,
  waypoints: rounded([
    [NORTH.outer, WEST.outer, 8], // west along the street, then north
    [NORTH.outer, NORTH_TURN_Z, outer - 0.01], // turn back round the end of the median
    [SOUTH.outer, NORTH_TURN_Z, outer - 0.01],
    [SOUTH.outer, EAST.outer, 6], // east to the port, in to the bridge's one lane, and out over the sea
    [TAPER.from, EAST.outer, 60],
    [TAPER.to, -46.95, 60],
    [346.1, -46.95, 8],
    [346.1, 86.5, 8],
    [368, 86.5, 3.7], // turn at the island end
    [368, 94.1, 3.7],
    [338.5, 94.1, 8],
    [338.5, -39.35, 8],
    [TAPER.to, -39.35, 60],
    [TAPER.from, WEST.outer, 60],
  ], 0.185),
};

const { south: Z0, north: Z1, east: X1, west: X0 } = CITY_GRID;
const by = STREET.lane;
/**
 * Two rings round downtown, one each way in its own lane: along both boulevards, across the
 * airport road twice at the signals, and down the two streets that join them.
 */
export const CITY_RINGS: RoadLane[] = [
  { id: 'lane_ring_left', speed: 7, waypoints: rounded([[X0 + by, Z0 - by, 7], [X1 - by, Z0 - by, 7], [X1 - by, Z1 + by, 7], [X0 + by, Z1 + by, 7]], 0.185) },
  { id: 'lane_ring_right', speed: 7, waypoints: rounded([[X1 + by, Z0 + by, 7], [X0 - by, Z0 + by, 7], [X0 - by, Z1 - by, 7], [X1 + by, Z1 - by, 7]], 0.185) },
];

/**
 * Connected two-way road loops spanning Engineering and Robotics districts.
 */
export const CITY_ROAD_LANES: RoadLane[] = [
  {
    id: 'lane_south_eastbound',
    speed: 6,
    waypoints: rounded([[-13.8, TOWN_LANES.east, 1.5], [51.6, TOWN_LANES.east, 1.5], [51.6, TOWN_LANES.west, 1.5], [-13.8, TOWN_LANES.west, 1.5]], 0.185),
  },
  {
    id: 'lane_cross_loop',
    speed: 5,
    waypoints: rounded([[TOWN_LANES.north, 10.6, 1.45], [TOWN_LANES.north, -15, 1.45], [TOWN_LANES.south, -15, 1.45], [TOWN_LANES.south, 10.6, 1.45]], 0.185),
  },
];
