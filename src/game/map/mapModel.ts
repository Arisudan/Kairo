// Pure map logic: what is on the map, where it is drawn and whether it can be walked to.
import { KAIRO_DISTRICTS, PIN_DISTRICTS } from '../../data/kairoRegistry';
import { getIslandConfig } from '../islands/IslandRegistry';
import { rideSeconds } from '../transport/RideManager';
import { ferryRoute } from '../transport/TransportManager';
import type { AABB2D } from '../navigation/NavigationManager';
import { ISLAND_JETTY, PORT_LAND, RAILWAY_LAND } from '../world/land.ts';

export type Point = { x: number; z: number };

export type IslandId = 'main_city' | 'contributor_island';

export type MapPlace = Point & {
  id: string;
  name: string;
  district: string;
  islandId: IslandId;
  status: 'implemented' | 'planned';
};

/** What the map needs from NavigationManager. */
export type Walkable = {
  isPointBlocked(x: number, z: number, pad?: number): boolean;
  snapToWalkable(x: number, z: number, pad?: number): [number, number];
  sharesCell(ax: number, az: number, bx: number, bz: number): boolean;
  findPath(from: never, to: never): Point[];
};

export type Leg = { kind: 'walk' | 'ferry'; points: Point[]; distance: number };

export type Route =
  | { status: 'ok'; points: Point[]; distance: number }
  /** Across the sea: walk to the pier, take the ferry, walk on. The ferry waits at the pier. */
  | { status: 'ferry'; to: IslandId; legs: [Leg, Leg, Leg]; rideSeconds: number }
  | { status: 'here' }
  | { status: 'planned' }
  | { status: 'unreachable' };

/** A route has to end this close to the place for the place to count as reached. */
const ARRIVAL_RADIUS = 10;
const HERE_RADIUS = 2.5;
/** The ferry can be boarded from this close to its pier. */
const BOARDING_RADIUS = 4;
/** A walker stops within this distance of a route's last waypoint. */
const ROUTE_DONE = 0.6;

export function islandAt(x: number, z = 0): IslandId {
  // The airport reaches east of the island's line, but lies wholly north of the railway.
  if (z < RAILWAY_LAND.minZ) return 'main_city';
  // Halfway between the easternmost mainland town and the island's jetty.
  return x > (PORT_LAND.maxX + ISLAND_JETTY.minX) / 2 ? 'contributor_island' : 'main_city';
}

export function buildPlaces(
  anchors: { id: string; name: string; x: number; z: number }[],
): MapPlace[] {
  return anchors.map(({ id, name, x, z }) => {
    const islandId = islandAt(x, z);
    const district = KAIRO_DISTRICTS.find((d) => d.id === PIN_DISTRICTS[id]);
    return {
      id,
      name,
      x,
      z,
      islandId,
      // Plots have no district entry of their own: they are built, so they belong to their island.
      district: district?.name ?? getIslandConfig(islandId).name,
      status: district?.status ?? 'implemented',
    };
  });
}

/** An island as somewhere to be guided to: the jetty its ferry lands at. */
export function islandPlace(islandId: IslandId): MapPlace {
  const { x, z } = ferryRoute(islandId).to;
  const { name } = getIslandConfig(islandId);
  return { id: `island:${islandId}`, name, district: name, islandId, status: 'implemented', x, z };
}

export function filterPlaces(places: MapPlace[], query: string): MapPlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return places;
  return places.filter((p) => `${p.name} ${p.district}`.toLowerCase().includes(q));
}

export function nearestPlace(places: MapPlace[], at: Point): MapPlace | null {
  let best: MapPlace | null = null;
  for (const p of places) {
    if (!best || Math.hypot(p.x - at.x, p.z - at.z) < Math.hypot(best.x - at.x, best.z - at.z)) best = p;
  }
  return best;
}

export function pathLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return total;
}

type Nav = Pick<Walkable, 'snapToWalkable' | 'sharesCell'>;
type FindPath = (from: Point, to: Point) => Point[];

/** The walk from one spot to within `radius` of another, or null when there is no way. */
function walkLeg(nav: Nav, findPath: FindPath, from: Point, to: Point, radius: number): Leg | null {
  const [gx, gz] = nav.snapToWalkable(to.x, to.z);
  const points = findPath(from, { x: gx, z: gz });
  // findPath returns nothing both when there is no way and when there is nowhere left to go.
  const end = points[points.length - 1] ?? (nav.sharesCell(from.x, from.z, gx, gz) ? from : undefined);
  if (!end || Math.hypot(end.x - to.x, end.z - to.z) > radius) return null;
  return { kind: 'walk', points, distance: pathLength([from, ...points]) };
}

/**
 * A route by the game's own walkability rules. `findPath` is injected so callers pass their
 * own vector type; the returned points are the waypoints only, as `setPath` expects.
 */
export function planRoute(nav: Nav, findPath: FindPath, from: Point, place: MapPlace): Route {
  if (place.status === 'planned') return { status: 'planned' };
  if (Math.hypot(place.x - from.x, place.z - from.z) <= HERE_RADIUS) return { status: 'here' };
  if (islandAt(from.x) !== place.islandId) {
    const ferry = ferryRoute(place.islandId);
    const toPier = walkLeg(nav, findPath, from, ferry.from, BOARDING_RADIUS);
    const onward = walkLeg(nav, findPath, ferry.to, place, ARRIVAL_RADIUS);
    if (!toPier || !onward) return { status: 'unreachable' };
    const sea = ferry.path.map(([x, z]) => ({ x, z }));
    return {
      status: 'ferry',
      to: place.islandId,
      legs: [toPier, { kind: 'ferry', points: sea, distance: pathLength(sea) }, onward],
      rideSeconds: rideSeconds(ferry),
    };
  }
  const walk = walkLeg(nav, findPath, from, place, ARRIVAL_RADIUS);
  if (!walk) return { status: 'unreachable' };
  if (walk.distance <= ROUTE_DONE) return { status: 'here' };
  return { status: 'ok', points: walk.points, distance: walk.distance };
}

/** The visible part of the world, in world units. North (negative z) is up. */
export type View = { x: number; z: number; width: number; height: number };
export type Size = { width: number; height: number };

export function fitView(bounds: AABB2D, size: Size, margin = 1): View {
  const w = bounds.maxX - bounds.minX + margin * 2;
  const h = bounds.maxZ - bounds.minZ + margin * 2;
  const scale = Math.max(w / Math.max(1, size.width), h / Math.max(1, size.height));
  const width = Math.max(1, size.width) * scale;
  const height = Math.max(1, size.height) * scale;
  return {
    x: (bounds.minX + bounds.maxX) / 2 - width / 2,
    z: (bounds.minZ + bounds.maxZ) / 2 - height / 2,
    width,
    height,
  };
}

/** Screen pixel (relative to the map's top left) to world position. */
export function toWorld(view: View, size: Size, px: number, py: number): Point {
  return { x: view.x + (px / size.width) * view.width, z: view.z + (py / size.height) * view.height };
}

export function toScreen(view: View, size: Size, at: Point): { x: number; y: number } {
  return { x: ((at.x - view.x) / view.width) * size.width, y: ((at.z - view.z) / view.height) * size.height };
}

/** Zoom by `factor` keeping the world point `about` where it is, within limits around the fitted view. */
export function zoomView(view: View, fitted: View, factor: number, about: Point): View {
  const width = Math.min(fitted.width, Math.max(fitted.width / 8, view.width / factor));
  const k = width / view.width;
  return {
    x: about.x - (about.x - view.x) * k,
    z: about.z - (about.z - view.z) * k,
    width,
    height: view.height * k,
  };
}

export function centreView(view: View, at: Point): View {
  return { ...view, x: at.x - view.width / 2, z: at.z - view.height / 2 };
}

/** Keeps the centre of the view over the world, so the map cannot be dragged out of sight. */
export function clampView(view: View, bounds: AABB2D): View {
  const cx = Math.min(bounds.maxX, Math.max(bounds.minX, view.x + view.width / 2));
  const cz = Math.min(bounds.maxZ, Math.max(bounds.minZ, view.z + view.height / 2));
  return centreView(view, { x: cx, z: cz });
}
