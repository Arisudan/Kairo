/** The cargo port out to the north-east, in metres: its ground, the way in and the goods railway. */
export const CARGO_LAND = { minX: 220, maxX: 520, minZ: -420, maxZ: -220 };
/** The causeway from the railway district: north, then east into the port. */
export const CARGO_ROAD = [
  { minX: 150, maxX: 162, minZ: -290, maxZ: -135 },
  { minX: 162, maxX: 220, minZ: -290, maxZ: -278 },
];
/** The two goods tracks, running from the container yard east to the quay cranes. */
export const GOODS_Z = [-380, -396];
export const DEPOT_X = 268;
export const QUAY_X = 456;
/** The ship lies off the north quay. */
export const SHIP_Z = -434;

/** Where the player signs on for freight duty: at the yard entrance, by the causeway. */
export const PORT_POST = { x: 229, z: -300 };
/** Where each task of a shipment is done: by the entrance and the yard, and on the quay by the cranes. */
export const PORT_SPOTS = {
  manifest: { x: 233, z: -312 },
  tally: { x: 449, z: -336 },
  clearance: { x: 474, z: -320 },
};
