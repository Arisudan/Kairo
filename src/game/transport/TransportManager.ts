import { Vector3 } from 'three';
import { ISLAND_REGISTRY } from '../islands/IslandRegistry.ts';
import type { IslandConfig } from '../core/types';
import { berth, type RideRoute } from './RideManager.ts';

export type TransportTerminal = {
  id: string;
  kind: 'harbour' | 'railway';
  name: string;
  position: Vector3;
  /** Where the ferry from here goes; absent where nothing runs yet. */
  to?: 'main_city' | 'contributor_island';
};

export const TRANSPORT_TERMINALS: TransportTerminal[] = [
  { id: 'term_harbour', kind: 'harbour', name: 'Harbour Ferry Pier', position: new Vector3(87, 0.2, 14), to: 'contributor_island' },
  { id: 'term_island', kind: 'harbour', name: 'Island Jetty', position: new Vector3(365, 0.2, 101.8), to: 'main_city' },
  { id: 'term_transit', kind: 'railway', name: 'KAIRO Railway Station', position: new Vector3(104, 0.2, -104) },
];

/** Open water from the harbour berth (beside the first pier), under the metro bridge between its pylons, to the island jetty. */
export const FERRY_PATH: [number, number][] = [[94.5, 11], [94.5, 32], [240, 18], [290, 18], [305, 34], [308, 88], [322, 105], [348, 109], [363.6, 109]];

/**
 * Cabin doorways (one amidships in each side wall) and a seat, relative to the boat. The boat is
 * the same from both ends, so it can leave either berth without turning round.
 */
export const FERRY_DOOR = { x: 2.5, y: 1.4, z: 0, width: 1.2 };
export const FERRY_SEAT = { x: 0, y: 1.4, z: 1.5 };
/** The gangway on each side: hinged at the deck edge, its foot resting on the pier. */
export const FERRY_GANGWAY = { hinge: { x: 3.5, y: 1.4, z: 0 }, foot: { x: 6.7, y: 0.2, z: 0 } };
/** From the pier to the seat: up the gangway, through the door, down the aisle, round the bench. */
const FERRY_BOARDING = [
  FERRY_GANGWAY.foot, FERRY_GANGWAY.hinge, FERRY_DOOR,
  { x: 1.85, y: 1.4, z: 0.3 }, { x: 1.85, y: 1.4, z: 2.1 }, { x: 0, y: 1.4, z: 2.1 },
];

export function ferryRoute(to: 'main_city' | 'contributor_island'): RideRoute {
  const at = (id: string) => TRANSPORT_TERMINALS.find((t) => t.id === id)!.position;
  const out = to === 'contributor_island';
  return {
    from: at(out ? 'term_harbour' : 'term_island'),
    to: at(out ? 'term_island' : 'term_harbour'),
    path: out ? FERRY_PATH : [...FERRY_PATH].reverse(),
    boarding: FERRY_BOARDING,
    seat: FERRY_SEAT,
    speed: 14,
  };
}

/** The ferry tied up at an island, about to leave for the other one. */
export const ferryBerth = (island: 'main_city' | 'contributor_island') =>
  berth(ferryRoute(island === 'main_city' ? 'contributor_island' : 'main_city'), true);

export class TransportManager {
  getNearestTerminal(pos: Vector3, maxDist = 6): TransportTerminal | null {
    let best: TransportTerminal | null = null;
    let bestD = maxDist;
    for (const t of TRANSPORT_TERMINALS) {
      const d = Math.hypot(pos.x - t.position.x, pos.z - t.position.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  getDestinations(unlockedIds: string[]): (IslandConfig & { unlocked: boolean })[] {
    return ISLAND_REGISTRY.map((isl) => ({
      ...isl,
      unlocked: unlockedIds.includes(isl.id) || isl.requiredStamps === 0,
    }));
  }
}
