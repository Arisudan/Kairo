import { KAIRO_DISTRICTS, getExhibitByPinId } from '../../data/kairoRegistry';
import type { AABB2D } from '../navigation/NavigationManager';

export type XZ = { x: number; z: number };

export type MapPlace = XZ & {
  id: string;
  title: string;
  district: string;
  status: 'implemented' | 'planned';
  note: string;
  /** False for a district that has no place in the built scene yet: listed, never pinned. */
  located: boolean;
};

/** What the map needs to know about a world marker: the same pin data the world itself shows. */
export type MarkerSource = {
  anchor: { position: XZ };
  pin: { id: string; kicker: string; title: string; text: string };
};

export type IslandSource = {
  id: string;
  name: string;
  description: string;
  spawn: [number, number, number];
  connections: string[];
};

export function buildPlaces(markers: MarkerSource[], islands: IslandSource[]): MapPlace[] {
  const fromIslands: MapPlace[] = islands.map((island) => ({
    id: `island:${island.id}`,
    title: island.name,
    district: 'Island',
    status: 'implemented',
    note: `${island.description}. Connects to ${island.connections
      .map((id) => islands.find((other) => other.id === id)?.name ?? id)
      .join(', ')}.`,
    x: island.spawn[0],
    z: island.spawn[2],
    located: true,
  }));

  const fromMarkers: MapPlace[] = markers.map(({ anchor, pin }) => {
    const exhibit = getExhibitByPinId(pin.id);
    const district = KAIRO_DISTRICTS.find((d) => (exhibit ? d.id === exhibit.districtId : d.name === pin.kicker));
    return {
      id: pin.id,
      title: pin.title,
      district: district?.name ?? pin.kicker,
      status: district?.status ?? 'implemented',
      note: pin.text,
      x: anchor.position.x,
      z: anchor.position.z,
      located: true,
    };
  });

  const planned: MapPlace[] = KAIRO_DISTRICTS.filter((d) => d.status === 'planned').map((d) => ({
    id: `district:${d.id}`,
    title: d.name,
    district: d.name,
    status: 'planned',
    note: d.theme,
    x: 0,
    z: 0,
    located: false,
  }));

  return [...fromIslands, ...fromMarkers, ...planned];
}

export function filterPlaces(places: MapPlace[], query: string): MapPlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return places;
  return places.filter((p) => p.title.toLowerCase().includes(q) || p.district.toLowerCase().includes(q));
}

/** Projects world x/z into map units measured from the top-left of the scene bounds. North (-z) is up. */
export function project(point: XZ, bounds: AABB2D): { x: number; y: number } {
  return { x: point.x - bounds.minX, y: point.z - bounds.minZ };
}

export function islandNameAt(x: number): string {
  if (x > 24) return 'Contributor Island';
  return x > 18.6 ? 'Footbridge' : 'KAIRO Central';
}

export type Route =
  | { state: 'planned' }
  | { state: 'blocked' }
  | { state: 'here' }
  | { state: 'ok'; waypoints: XZ[]; distance: number };

export type Pathfinder<V extends XZ> = {
  snapToWalkable(x: number, z: number): [number, number];
  isPointBlocked(x: number, z: number, pad?: number): boolean;
  findPath(from: V, to: V): V[];
};

const ARRIVE = 0.9;

/** Routes with the game's own walkability rules; anything it cannot walk to is reported as blocked. */
export function planRoute<V extends XZ>(
  nav: Pathfinder<V>,
  from: V,
  place: MapPlace,
  makePoint: (x: number, z: number) => V,
): Route {
  if (place.status === 'planned') return { state: 'planned' };
  const [x, z] = nav.snapToWalkable(place.x, place.z);
  if (nav.isPointBlocked(x, z, 0.25)) return { state: 'blocked' };
  if (Math.hypot(from.x - x, from.z - z) <= ARRIVE) return { state: 'here' };

  const waypoints = nav.findPath(from, makePoint(x, z));
  const end = waypoints[waypoints.length - 1];
  // A path that stops short of the target is not a route to it.
  if (!end || Math.hypot(end.x - x, end.z - z) > ARRIVE) return { state: 'blocked' };

  let distance = 0;
  let prev: XZ = from;
  for (const p of waypoints) {
    distance += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  return { state: 'ok', waypoints, distance };
}

export function describeRoute(route: Route): string {
  switch (route.state) {
    case 'planned':
      return 'Planned: not open yet, so there is no route.';
    case 'blocked':
      return 'No walking route from where you are.';
    case 'here':
      return 'You are here.';
    case 'ok':
      return `Walking route: ${Math.round(route.distance)} m, ${route.waypoints.length} waypoint${route.waypoints.length === 1 ? '' : 's'}.`;
  }
}
