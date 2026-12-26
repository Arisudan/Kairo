import { Vector3 } from 'three';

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

/**
 * Port, town street, level crossing, airport forecourt and back, keeping left all the way.
 * The turning areas at both ends are in `ROAD_PADS` (`world/Districts.ts`).
 */
export const TOWN_ROUTE: RoadLane = {
  id: 'lane_port_town_airport',
  speed: 8,
  waypoints: rounded([
    [-38.57, -41.73, 6], // west along the street, then north
    [-38.57, -144.57, 6], // over the level crossing to the forecourt
    [47, -144.57, 6], // round the airport turning area
    [51, -147.4, 4],
    [60, -147.4, 5],
    [60, -134.2, 5],
    [51, -134.2, 4],
    [46, -141.73, 4],
    [-35.73, -141.73, 6], // back south
    [-35.73, -44.57, 6], // east along the street to the port
    [114.5, -44.57, 5], // round the port turning area
    [114.5, -29.5, 5],
    [102.5, -29.5, 5],
    [102.5, -41.73, 5],
  ], 0.185),
};

/**
 * The outer lanes of the same road, carried on over the bridge to Contributor Island and back.
 * Traffic keeps left, so this loop runs round outside `TOWN_ROUTE`.
 */
export const BRIDGE_ROUTE: RoadLane = {
  id: 'lane_bridge_outer',
  speed: 10,
  waypoints: rounded([
    [-40.95, -39.35, 6], // west along the street, then north
    [-40.95, -146.95, 6],
    [42, -146.95, 3.7], // turn back short of the bus's turning area
    [42, -139.35, 3.7],
    [-33.35, -139.35, 6],
    [-33.35, -46.95, 6], // east to the port and out over the sea
    [346.1, -46.95, 8],
    [346.1, 86.5, 8],
    [368, 86.5, 3.7], // turn at the island end
    [368, 94.1, 3.7],
    [338.5, 94.1, 8],
    [338.5, -39.35, 8],
  ], 0.185),
};

/**
 * Connected two-way road loops spanning Engineering and Robotics districts.
 */
export const CITY_ROAD_LANES: RoadLane[] = [
  {
    id: 'lane_south_eastbound',
    speed: 6,
    waypoints: [
      new Vector3(-13.8, 0.17, 15.35),
      new Vector3(51.6, 0.17, 15.35),
      new Vector3(51.6, 0.17, 12.55),
      new Vector3(-13.8, 0.17, 12.55),
    ],
  },
  {
    id: 'lane_cross_loop',
    speed: 5,
    waypoints: [
      new Vector3(13.75, 0.17, 12.55),
      new Vector3(13.75, 0.17, -15),
      new Vector3(16.55, 0.17, -15),
      new Vector3(16.55, 0.17, 12.55),
    ],
  },
];
