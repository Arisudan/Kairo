/**
 * Where there is ground, in metres. Walking, driving, physics and the map all read this;
 * everything outside these rectangles is sea.
 */
export type Land = { minX: number; maxX: number; minZ: number; maxZ: number };

/** How far Contributor Island was moved out to sea from where it first stood. */
export const ISLAND_OFFSET = { x: 300, z: 90 };

/** KAIRO Central: the original city and the Coastal Quarter. */
export const CITY_LAND: Land = { minX: -18, maxX: 55.8, minZ: -17, maxZ: 22.2 };
export const QUARTER_LAND: Land = { minX: -18, maxX: 78, minZ: -70, maxZ: -17 };

export const HOSPITAL_LAND: Land = { minX: -115, maxX: -18, minZ: -70, maxZ: 22.2 };
export const BEACH_LAND: Land = { minX: -115, maxX: 55.8, minZ: 22.2, maxZ: 62 };
export const RAILWAY_LAND: Land = { minX: -115, maxX: 170, minZ: -135, maxZ: -70 };
export const AIRPORT_LAND: Land = { minX: -115, maxX: 170, minZ: -240, maxZ: -135 };
export const PORT_LAND: Land = { minX: 78, maxX: 170, minZ: -70, maxZ: -12 };

/** Timber and stone piers reaching south from the port; the first is the ferry's. */
export const HARBOUR_PIERS: Land[] = [
  { minX: 84, maxX: 90, minZ: -12, maxZ: 22 },
  { minX: 102, maxX: 106, minZ: -12, maxZ: 16 },
  { minX: 116, maxX: 120, minZ: -12, maxZ: 16 },
];

export const ISLAND_LAND: Land = {
  minX: 73.2 + ISLAND_OFFSET.x,
  maxX: 111.6 + ISLAND_OFFSET.x,
  minZ: -8.4 + ISLAND_OFFSET.z,
  maxZ: 21 + ISLAND_OFFSET.z,
};
export const ISLAND_JETTY: Land = {
  minX: 62 + ISLAND_OFFSET.x,
  maxX: ISLAND_LAND.minX,
  minZ: 10.6 + ISLAND_OFFSET.z,
  maxZ: 15.2 + ISLAND_OFFSET.z,
};

export const MAINLAND: Land[] = [
  CITY_LAND, QUARTER_LAND, HOSPITAL_LAND, BEACH_LAND, RAILWAY_LAND, AIRPORT_LAND, PORT_LAND, ...HARBOUR_PIERS,
];
export const ISLAND: Land[] = [ISLAND_LAND, ISLAND_JETTY];
export const ALL_LAND: Land[] = [...MAINLAND, ...ISLAND];

/** The rectangle holding every piece of land. */
export const WORLD_BOUNDS: Land = {
  minX: Math.min(...ALL_LAND.map((l) => l.minX)),
  maxX: Math.max(...ALL_LAND.map((l) => l.maxX)),
  minZ: Math.min(...ALL_LAND.map((l) => l.minZ)),
  maxZ: Math.max(...ALL_LAND.map((l) => l.maxZ)),
};

const covered = (x: number, z: number): boolean => {
  for (const l of ALL_LAND) {
    if (x >= l.minX && x <= l.maxX && z >= l.minZ && z <= l.maxZ) return true;
  }
  return false;
};

/** True when a circle of radius `pad` (checked at its four extremes) is on dry land. */
export const isOnLand = (x: number, z: number, pad = 0): boolean =>
  covered(x - pad, z) && covered(x + pad, z) && covered(x, z - pad) && covered(x, z + pad);
