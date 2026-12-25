import { Vector3 } from 'three';

export type RoadLane = {
  id: string;
  waypoints: Vector3[];
  speed: number;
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
