export type KallaraRegionId =
  | 'southern_coast'
  | 'central_forest'
  | 'western_wetlands'
  | 'eastern_lake'
  | 'northern_highlands'
  | 'northeastern_hostile'
  | 'northwestern_basin'
  | 'underground_network'
  | 'open_ocean';

export type KallaraBiome = 'ocean' | 'beach' | 'wetland' | 'forest' | 'lake' | 'rock' | 'snow';

export interface IslandRegionDef {
  id: KallaraRegionId;
  name: string;
  center: [number, number];
  radius: number;
  description: string;
}

export interface CaveEntranceDef {
  id: string;
  name: string;
  position: [number, number];
  connectsTo: string[];
}

export const KALLARA_ISLAND_BOUNDS = 2000; // 4 km x 4 km (-2000..+2000)

export const KALLARA_REGIONS: IslandRegionDef[] = [
  { id: 'southern_coast', name: 'Southern Wreckage Coast', center: [0, 1420], radius: 420, description: 'Expedition shipwreck, rocky coves, and coastal forest.' },
  { id: 'central_forest', name: 'Central Old-Growth Forest', center: [0, 100], radius: 750, description: 'Dense canopy, tall old-growth trees, and natural streams.' },
  { id: 'western_wetlands', name: 'Western Wetlands', center: [-900, 180], radius: 460, description: 'Fog-prone marshland, shallow water, and fallen logs.' },
  { id: 'eastern_lake', name: 'Eastern Crystal Lake', center: [920, -100], radius: 420, description: 'Freshwater lake basin surrounded by rocky banks and forest.' },
  { id: 'northern_highlands', name: 'Northern Highlands', center: [0, -1250], radius: 620, description: 'Snow-covered mountain ridges, cold valleys, and headwaters.' },
  { id: 'northeastern_hostile', name: 'Northeastern Hostile Territory', center: [1050, -950], radius: 440, description: 'Dense threatening forest with tribal clearings.' },
  { id: 'northwestern_basin', name: 'Northwestern Hidden Basin', center: [-1050, -950], radius: 400, description: 'Isolated geographical basin with waterfall drainage.' },
];

export const KALLARA_CAVE_ENTRANCES: CaveEntranceDef[] = [
  { id: 'cave_south_cliff', name: 'Coastal Sea Cave', position: [240, 1180], connectsTo: ['cave_central_root'] },
  { id: 'cave_central_root', name: 'Old-Growth Sinkhole', position: [-120, 160], connectsTo: ['cave_south_cliff', 'cave_lake_grotto', 'cave_deep_lab'] },
  { id: 'cave_lake_grotto', name: 'Crystal Lake Grotto', position: [1120, -240], connectsTo: ['cave_central_root', 'cave_hostile_shaft'] },
  { id: 'cave_hostile_shaft', name: 'Northeastern Shaft', position: [1080, -980], connectsTo: ['cave_lake_grotto', 'cave_deep_lab'] },
  { id: 'cave_deep_lab', name: 'Subterranean Research Chamber', position: [-40, -520], connectsTo: ['cave_central_root', 'cave_hostile_shaft'] },
];

export interface TerrainSample {
  height: number;
  biome: KallaraBiome;
  regionId: KallaraRegionId;
  waterLevel: number | null;
}

function fbm2D(x: number, z: number): number {
  const n1 = Math.sin(x * 0.0028 + z * 0.0019) * Math.cos(z * 0.0025 - x * 0.0014);
  const n2 = Math.sin(x * 0.0075 - z * 0.0061) * 0.45;
  const n3 = Math.cos(x * 0.019 + z * 0.017) * 0.18;
  return n1 + n2 + n3;
}

/**
 * Deterministic hybrid terrain sampler for the 4 km x 4 km Kallara Island.
 * Combines irregular coastline shaping, authored region basins/ridges,
 * river drainage channels, and natural elevation variation.
 */
export function sampleIslandTerrain(x: number, z: number): TerrainSample {
  const angle = Math.atan2(z, x);
  const r = Math.hypot(x, z);

  // Irregular natural coastline (~1650m average radius with coves & peninsulas)
  const coastRadius =
    1620 +
    Math.sin(angle * 3 + 0.4) * 160 +
    Math.cos(angle * 5 - 1.1) * 95 +
    Math.sin(angle * 9 + 2.0) * 45;

  const coastDist = coastRadius - r;
  if (coastDist < -60) {
    return { height: -8, biome: 'ocean', regionId: 'open_ocean', waterLevel: 0 };
  }

  // Base island elevation rising inland
  let h = Math.max(-6, Math.min(18, coastDist * 0.025)) + fbm2D(x, z) * 4.5;

  // Region E: Northern Highlands (mountain ridges up to ~95m)
  const dNorth = Math.hypot(x * 0.75, z + 1250);
  if (dNorth < 720) {
    const t = 1 - dNorth / 720;
    h += t * t * 78 + Math.abs(Math.sin(x * 0.009 + z * 0.006)) * t * 14;
  }

  // Region D: Eastern Crystal Lake (freshwater basin at y = 6m)
  const dLake = Math.hypot(x - 920, z + 100);
  let waterLevel: number | null = h < 0 ? 0 : null;
  if (dLake < 280) {
    const t = 1 - dLake / 280;
    h -= t * t * 16;
    if (h < 6.0) waterLevel = 6.0;
  }

  // Region C: Western Wetlands (low marshy basin near y = 1.2m)
  const dWet = Math.hypot(x + 900, z - 180);
  if (dWet < 340) {
    const t = 1 - dWet / 340;
    h -= t * 8;
    if (h < 1.2) waterLevel = 1.2;
  }

  // Region G: Northwestern Hidden Basin (isolated ring + interior depression)
  const dBasin = Math.hypot(x + 1050, z + 950);
  if (dBasin < 360) {
    const ring = Math.exp(-Math.pow((dBasin - 260) / 70, 2)) * 28;
    const bowl = dBasin < 180 ? -(1 - dBasin / 180) * 10 : 0;
    h += ring + bowl;
  }

  // Natural river drainage from Northern Highlands toward Southern Coast
  const riverCenterX = Math.sin(z * 0.003) * 160 + 80;
  const distRiver = Math.abs(x - riverCenterX);
  if (z > -900 && z < 1520 && distRiver < 28) {
    const carve = (1 - distRiver / 28) * 4.5;
    h -= carve;
    if (h < 1.5 && waterLevel === null) waterLevel = 1.5;
  }

  // Flatten starting beach clearing around (0, 1480)
  const dStart = Math.hypot(x, z - 1480);
  if (dStart < 55) {
    const blend = 1 - dStart / 55;
    h = h * (1 - blend) + 1.8 * blend;
  }

  // Determine biome & region
  let biome: KallaraBiome = 'forest';
  if (h < 0) biome = 'ocean';
  else if (waterLevel !== null && h < waterLevel) biome = dWet < 340 ? 'wetland' : 'lake';
  else if (h < 2.6 && coastDist < 180) biome = 'beach';
  else if (h > 56) biome = 'snow';
  else if (h > 34) biome = 'rock';

  let regionId: KallaraRegionId = 'central_forest';
  let bestDist = Infinity;
  for (const reg of KALLARA_REGIONS) {
    const d = Math.hypot(x - reg.center[0], z - reg.center[1]);
    if (d < reg.radius && d < bestDist) {
      bestDist = d;
      regionId = reg.id;
    }
  }

  return { height: h, biome, regionId, waterLevel };
}
