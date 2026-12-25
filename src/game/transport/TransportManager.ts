import { Vector3 } from 'three';
import { ISLAND_REGISTRY } from '../islands/IslandRegistry.ts';
import type { IslandConfig } from '../core/types';
import type { RideRoute } from './RideManager';

export type TransportTerminal = {
  id: string;
  kind: 'harbour' | 'railway';
  name: string;
  position: Vector3;
  /** Where the ferry from here goes; absent where nothing runs yet. */
  to?: 'main_city' | 'contributor_island';
};

export const TRANSPORT_TERMINALS: TransportTerminal[] = [
  { id: 'term_harbour', kind: 'harbour', name: 'Harbour Ferry Pier', position: new Vector3(87, 0.2, 19), to: 'contributor_island' },
  { id: 'term_island', kind: 'harbour', name: 'Island Jetty', position: new Vector3(365, 0.2, 102.9), to: 'main_city' },
  { id: 'term_transit', kind: 'railway', name: 'KAIRO Railway Station', position: new Vector3(14, 0.2, -104) },
];

/** Open water from the harbour berth (beside the first pier) to the island jetty. */
export const FERRY_PATH: [number, number][] = [[94.5, 11], [94.5, 45], [330, 130], [348, 109], [362, 109]];

/** Cabin doorways (one in each side wall) and the seat beside them, relative to the boat. */
export const FERRY_DOOR = { x: 2.5, y: 1.4, z: 4.1, width: 1.2 };
export const FERRY_SEAT = { x: 0, y: 1.4, z: 1.5 };

export function ferryRoute(to: 'main_city' | 'contributor_island'): RideRoute {
  const at = (id: string) => TRANSPORT_TERMINALS.find((t) => t.id === id)!.position;
  const out = to === 'contributor_island';
  return {
    from: at(out ? 'term_harbour' : 'term_island'),
    to: at(out ? 'term_island' : 'term_harbour'),
    path: out ? FERRY_PATH : [...FERRY_PATH].reverse(),
    door: FERRY_DOOR,
    seat: FERRY_SEAT,
    speed: 14,
  };
}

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
