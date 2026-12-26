/** Where the licensed props stand. Metres; `Scenery.ts` draws them and `Districts.ts` makes them solid. */
import village from './villagePlan.json' with { type: 'json' };

export const VILLAGE_AT = { x: -172, z: -70 };
export const VILLAGE_SOLIDS = village.solids.map(([x0, x1, z0, z1]) =>
  ({ minX: VILLAGE_AT.x + x0, maxX: VILLAGE_AT.x + x1, minZ: VILLAGE_AT.z + z0, maxZ: VILLAGE_AT.z + z1 }));

type Spot = [x: number, z: number];
const line = (from: number, to: number, step: number, z: number): Spot[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => [from + i * step, z + (i % 3) * 1.5]);

export const TREES: Record<'TreeBroad' | 'TreePine' | 'TreePlane', Spot[]> = {
  TreeBroad: [...line(-285, -185, 20, -143), [-108, -6], [-101, 16], [-61, 15], [-54, -3], [222, -146], [240, -160]],
  TreePine: [...line(-278, -188, 18, -167), [202, -150], [214, -166], [232, -143], [-224, -122], [-222, -20]],
  TreePlane: [[-108, 7], [-53, 8], [206, -142], [-118, -122], [-118, -20]],
};

export const PARKED_BIKES: [x: number, z: number, yaw: number][] = [
  [-29, -34.5, 0.3], [-27.4, -34.5, 0.3], [20, -150.4, 1.6], [-117, -37, -0.4],
];

/** `[model, x, z, yaw]`; the models are the nodes of `roadworks.glb`. */
export const ROAD_PROPS: [string, number, number, number][] = [
  // Closing off the end of the west road, at the village.
  ['Barrel', -119, -37, 0], ['Barrel', -119, -49.5, 0], ['Board', -118, -35.5, 1.57],
  // Where the road leaves the port for the bridge.
  ['Barrier', 171, -37.2, 1.57], ['Barrier', 171, -49.1, 1.57], ['Barrel', 168, -49.5, 0],
  // Around the airport apron and fire station.
  ['Fence', 108, -189, 0], ['Fence', 112, -189, 0], ['Barrel', 90, -193, 0], ['Barrel', -62, -193, 0],
  ['Rail', 46, -153, 0], ['Rail', 52, -153, 0],
];
