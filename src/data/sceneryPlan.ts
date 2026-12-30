/** Where the licensed props stand. Metres; `Scenery.ts` draws them and `Districts.ts` makes them solid. */
type Spot = [x: number, z: number];
const line = (from: number, to: number, step: number, z: number): Spot[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => [from + i * step, z + (i % 3) * 1.5]);

/** Groves across the west park, clear of the road that runs through it. */
const westPark = (rows: number[], offset: number): Spot[] => rows.flatMap((z) => line(-216 + offset, -126, 27, z));

export const TREES: Record<'TreeBroad' | 'TreePine' | 'TreePlane', Spot[]> = {
  TreeBroad: [...westPark([-124, -64], 0), ...line(-285, -185, 20, -591), [-108, -6], [-101, 16], [-61, 15], [-54, -3], [382, -594], [400, -608]],
  TreePine: [...westPark([-90, -24], 9), ...line(-278, -188, 18, -615), [362, -598], [374, -614], [392, -591], [-224, -122], [-222, -20]],
  TreePlane: [...westPark([-58], 18), [-108, 7], [-53, 8], [366, -590], [-118, -122], [-118, -20]],
};

export const PARKED_BIKES: [x: number, z: number, yaw: number][] = [
  [-24.4, -30.8, 0.3], [-22.8, -30.8, 0.3], [23.4, -598.4, 1.6], [-117, -32.8, -0.4],
];

/** `[model, x, z, yaw]`; the models are the nodes of `roadworks.glb`. */
export const ROAD_PROPS: [string, number, number, number][] = [
  // Closing off the end of the west road, at the west park.
  ['Barrel', -119, -35, 0], ['Barrel', -119, -51.3, 0], ['Board', -118, -33.2, 1.57],
  // Where the road leaves the port for the bridge.
  ['Barrier', 171, -37.2, 1.57], ['Barrier', 171, -49.1, 1.57], ['Barrel', 168, -49.5, 0],
  // Around the airport apron and fire station.
  ['Fence', 218, -671, 0], ['Fence', 222, -671, 0], ['Barrel', 214, -675, 0], ['Barrel', -62, -675, 0],
  ['Rail', 46, -601, 0], ['Rail', 52, -601, 0],
];
