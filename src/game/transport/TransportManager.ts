import { Vector3 } from 'three';
import { ISLAND_REGISTRY } from '../islands/IslandRegistry';
import type { IslandConfig } from '../core/types';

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
