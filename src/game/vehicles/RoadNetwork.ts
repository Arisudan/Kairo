import { Vector3 } from 'three';

export type RoadLane = {
  id: string;
  waypoints: Vector3[];
  speed: number;
};

/**
 * Connected two-way road loops spanning Engineering and Robotics & UAV districts.
 */
export const CITY_ROAD_LANES: RoadLane[] = [
  {
    id: 'lane_south_eastbound',
    speed: 2.8,
    waypoints: [
      new Vector3(-4.6, 0.17, 3.65),
      new Vector3(17.2, 0.17, 3.65),
      new Vector3(17.2, 0.17, 2.75),
      new Vector3(-4.6, 0.17, 2.75),
    ],
  },
  {
    id: 'lane_cross_loop',
    speed: 2.4,
    waypoints: [
      new Vector3(5.35, 0.17, 3.2),
      new Vector3(5.35, 0.17, -3.4),
      new Vector3(6.25, 0.17, -3.4),
      new Vector3(6.25, 0.17, 3.2),
    ],
  },
];
