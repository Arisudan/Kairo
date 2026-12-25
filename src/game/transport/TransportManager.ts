import { Vector3 } from 'three';
import { ISLAND_REGISTRY } from '../islands/IslandRegistry';
import type { IslandConfig } from '../core/types';

export type TransportTerminal = {
  id: string;
  kind: 'harbour' | 'railway';
  name: string;
  position: Vector3;
};

export const TRANSPORT_TERMINALS: TransportTerminal[] = [
  { id: 'term_harbour', kind: 'harbour', name: 'Coastal Harbour Pier', position: new Vector3(34.8, 0.2, 13.8) },
  { id: 'term_transit', kind: 'railway', name: 'Township Transit Stop', position: new Vector3(36.6, 0.2, 7.5) },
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
