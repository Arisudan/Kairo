/**
 * Kallara construction rules: material accounting and placement validation.
 * Pure logic with no rendering, so it can be tested directly in Node.
 */
import { BUILDING_RECIPES, type BuildingRecipe } from './BuildingBookSystem.ts';
import type { KallaraInventorySystem } from '../inventory/KallaraInventorySystem.ts';

export type StructureType = 'temporary_shelter' | 'campfire' | 'defensive_wall' | 'log_holder';

/** Half extents of the ground footprint in metres. */
export const STRUCTURE_FOOTPRINTS: Record<StructureType, { hx: number; hz: number }> = {
  temporary_shelter: { hx: 1.35, hz: 1.15 },
  campfire: { hx: 0.75, hz: 0.75 },
  defensive_wall: { hx: 2.05, hz: 0.3 },
  log_holder: { hx: 0.95, hz: 0.55 },
};

export const LOG_HOLDER_CAPACITY = 6;

export function isBuildable(id: string): id is StructureType {
  return Object.prototype.hasOwnProperty.call(STRUCTURE_FOOTPRINTS, id);
}

export function recipeFor(type: StructureType): BuildingRecipe {
  return BUILDING_RECIPES.find((r) => r.id === type)!;
}

export interface SiteState {
  id: string;
  type: StructureType;
  position: [number, number, number];
  yaw: number;
  contributed: Record<string, number>;
  /** Logs resting on a finished log holder. */
  stored: number;
  /** Whether a finished campfire is burning. */
  lit: boolean;
}

export function createSite(id: string, type: StructureType, position: [number, number, number], yaw: number): SiteState {
  return { id, type, position, yaw, contributed: {}, stored: 0, lit: type === 'campfire' };
}

export interface MaterialLine {
  item: string;
  required: number;
  contributed: number;
  remaining: number;
}

export function materialLines(site: SiteState): MaterialLine[] {
  return Object.entries(recipeFor(site.type).requirements).map(([item, required]) => {
    const contributed = Math.min(required, site.contributed[item] ?? 0);
    return { item, required, contributed, remaining: required - contributed };
  });
}

export function progress(site: SiteState): number {
  const lines = materialLines(site);
  const total = lines.reduce((n, l) => n + l.required, 0);
  return lines.reduce((n, l) => n + l.contributed, 0) / total;
}

export function isComplete(site: SiteState): boolean {
  return materialLines(site).every((l) => l.remaining === 0);
}

/** The material the next contribution would use, or null when the player holds none that is needed. */
export function nextMaterial(site: SiteState, inventory: KallaraInventorySystem): string | null {
  return materialLines(site).find((l) => l.remaining > 0 && inventory.getCount(l.item) > 0)?.item ?? null;
}

/** Moves exactly one unit from the pack into the site. Returns the item used. */
export function contribute(site: SiteState, inventory: KallaraInventorySystem): string | null {
  const item = nextMaterial(site, inventory);
  if (!item || !inventory.removeItem(item, 1)) return null;
  site.contributed[item] = (site.contributed[item] ?? 0) + 1;
  return item;
}

export interface Footprint {
  x: number;
  z: number;
  yaw: number;
  hx: number;
  hz: number;
}

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
}

export function footprintOf(type: StructureType, x: number, z: number, yaw: number): Footprint {
  return { x, z, yaw, ...STRUCTURE_FOOTPRINTS[type] };
}

/** Local footprint axes on the ground plane, matching Three.js rotation about +Y. */
function axes(yaw: number): Array<[number, number]> {
  return [
    [Math.cos(yaw), -Math.sin(yaw)],
    [Math.sin(yaw), Math.cos(yaw)],
  ];
}

export function footprintsOverlap(a: Footprint, b: Footprint, margin = 0.15): boolean {
  const aa = axes(a.yaw);
  const ba = axes(b.yaw);
  const radius = (f: Footprint, fa: Array<[number, number]>, ax: [number, number]) =>
    f.hx * Math.abs(fa[0][0] * ax[0] + fa[0][1] * ax[1]) + f.hz * Math.abs(fa[1][0] * ax[0] + fa[1][1] * ax[1]);
  for (const ax of [...aa, ...ba]) {
    const gap = Math.abs((b.x - a.x) * ax[0] + (b.z - a.z) * ax[1]);
    if (gap > radius(a, aa, ax) + radius(b, ba, ax) + margin) return false;
  }
  return true;
}

/** Ground distance from a point to the nearest edge of the footprint; 0 inside it. */
export function distanceToFootprint(f: Footprint, x: number, z: number): number {
  const [ax, az] = axes(f.yaw);
  const dx = x - f.x;
  const dz = z - f.z;
  const lx = dx * ax[0] + dz * ax[1];
  const lz = dx * az[0] + dz * az[1];
  return Math.hypot(Math.max(0, Math.abs(lx) - f.hx), Math.max(0, Math.abs(lz) - f.hz));
}

export function footprintHitsCircle(f: Footprint, c: CircleObstacle): boolean {
  return distanceToFootprint(f, c.x, c.z) < c.radius;
}

export interface TerrainFit {
  y: number;
  /** Rotation about local X and Z so the base follows the slope (apply in YXZ order). */
  pitch: number;
  roll: number;
  /** Largest gap between the fitted plane and the ground under the footprint. */
  bump: number;
  lowest: number;
}

export type HeightFn = (x: number, z: number) => number;

export function fitTerrain(f: Footprint, height: HeightFn): TerrainFit {
  const [ax, az] = axes(f.yaw);
  const at = (lx: number, lz: number) => height(f.x + ax[0] * lx + az[0] * lz, f.z + ax[1] * lx + az[1] * lz);
  const c = [at(-f.hx, -f.hz), at(f.hx, -f.hz), at(-f.hx, f.hz), at(f.hx, f.hz)];
  const centre = at(0, 0);
  const slopeX = (c[1] + c[3] - c[0] - c[2]) / (4 * f.hx);
  const slopeZ = (c[2] + c[3] - c[0] - c[1]) / (4 * f.hz);
  const y = (c[0] + c[1] + c[2] + c[3] + centre) / 5;
  const samples: Array<[number, number, number]> = [
    [-f.hx, -f.hz, c[0]], [f.hx, -f.hz, c[1]], [-f.hx, f.hz, c[2]], [f.hx, f.hz, c[3]], [0, 0, centre],
  ];
  const bump = Math.max(...samples.map(([lx, lz, h]) => Math.abs(h - (y + slopeX * lx + slopeZ * lz))));
  return { y, pitch: -Math.atan(slopeZ), roll: Math.atan(slopeX), bump, lowest: Math.min(...c, centre) };
}

export interface PlacementWorld {
  height: HeightFn;
  structures: Footprint[];
  obstacles: CircleObstacle[];
  player: { x: number; z: number };
}

export function validatePlacement(f: Footprint, world: PlacementWorld): { valid: boolean; reason: string; fit: TerrainFit } {
  const fit = fitTerrain(f, world.height);
  const no = (reason: string) => ({ valid: false, reason, fit });
  if (fit.lowest < 0.15) return no('Too close to water');
  if (Math.abs(fit.pitch) > 0.3 || Math.abs(fit.roll) > 0.3) return no('Ground is too steep');
  if (fit.bump > 0.25) return no('Ground is too uneven');
  if (world.structures.some((s) => footprintsOverlap(f, s))) return no('Overlaps another structure');
  if (world.obstacles.some((o) => footprintHitsCircle(f, o))) return no('Something is in the way');
  if (footprintHitsCircle(f, { x: world.player.x, z: world.player.z, radius: 0.45 })) return no('You are standing there');
  return { valid: true, reason: '', fit };
}
