import { Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameState } from '../core/GameState';

export type BuildingDef = {
  id: string;
  name: string;
  produces: string;
  intervalSec: number;
  position: Vector3;
  maxQueue: number;
};

export const TOWN_BUILDINGS: BuildingDef[] = [
  {
    id: 'bld_eng_hq',
    name: 'Engineering HQ',
    produces: 'electronics',
    intervalSec: 12,
    position: new Vector3(0.6, 0.2, -4.8),
    maxQueue: 4,
  },
  {
    id: 'bld_depot',
    name: 'Transport Depot',
    produces: 'components',
    intervalSec: 14,
    position: new Vector3(40.5, 0.2, -5.4),
    maxQueue: 4,
  },
  {
    id: 'bld_workshop',
    name: 'Fabrication Workshop',
    produces: 'metal',
    intervalSec: 10,
    position: new Vector3(-7.2, 0.2, -4.2),
    maxQueue: 5,
  },
  {
    id: 'bld_harbour',
    name: 'Coastal Harbour Pier',
    produces: 'wood',
    intervalSec: 11,
    position: new Vector3(34.8, 0.2, 13.8),
    maxQueue: 4,
  },
];

export class EconomyManager {
  private timers: Record<string, number> = {};
  private readyQueue: Record<string, number>;

  constructor(
    private readonly state: GameState,
    private readonly bus: EventBus,
  ) {
    // Saved, so that reloading neither refills nor drops what is waiting to be collected.
    this.readyQueue = { ...(state.readyQueue ?? { bld_eng_hq: 1, bld_depot: 1, bld_workshop: 1, bld_harbour: 1 }) };
  }

  anyReady(): boolean {
    return Object.values(this.readyQueue).some((count) => count > 0);
  }

  getReadyCount(buildingId: string): number {
    return this.readyQueue[buildingId] ?? 0;
  }

  getNearestBuilding(pos: Vector3, maxDist = 8): BuildingDef | null {
    let best: BuildingDef | null = null;
    let bestD = maxDist;
    for (const b of TOWN_BUILDINGS) {
      const d = Math.hypot(pos.x - b.position.x, pos.z - b.position.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  collect(buildingId: string): number {
    const b = TOWN_BUILDINGS.find((x) => x.id === buildingId);
    if (!b) return 0;
    const qty = this.readyQueue[buildingId] ?? 0;
    if (qty <= 0) return 0;
    const next = { ...this.readyQueue, [buildingId]: 0 };
    if (!this.state.collectProduction(next, b.produces, qty, qty * 15)) {
      this.bus.emit('toast', { message: 'Could not save, nothing was collected' });
      return 0;
    }
    this.readyQueue = next;
    this.bus.emit('production:changed', { buildingId, ready: 0 });
    this.bus.emit('toast', { message: `Collected +${qty} ${b.produces} (+${qty * 15} coins)` });
    return qty;
  }

  deliver(resource: string, amount = 1): boolean {
    if (!Number.isInteger(amount) || amount <= 0) return false;
    if (!this.state.addResource(resource, -amount)) return false;
    const reward = amount * 45;
    this.state.addCurrency(reward);
    this.state.addReputation(amount * 5);
    this.bus.emit('delivery:completed', { resource, amount, reward });
    this.bus.emit('toast', { message: `Delivered ${amount} ${resource}: +${reward} coins, +${amount * 5} rep` });
    return true;
  }

  upgradeBuilding(buildingId: string): boolean {
    if (!TOWN_BUILDINGS.some((b) => b.id === buildingId)) return false;
    const cur = this.state.getBuildingLevel(buildingId);
    const cost = cur * 120;
    if (this.state.currency < cost) {
      this.bus.emit('toast', { message: `Need ${cost} coins to upgrade` });
      return false;
    }
    this.state.addCurrency(-cost);
    this.state.setBuildingLevel(buildingId, cur + 1);
    this.state.addReputation(10);
    this.bus.emit('toast', { message: `Upgraded to Lv.${cur + 1}!` });
    return true;
  }

  update(dt: number) {
    for (const b of TOWN_BUILDINGS) {
      const lv = this.state.getBuildingLevel(b.id);
      const maxQ = b.maxQueue + (lv - 1) * 2;
      const q = this.readyQueue[b.id] ?? 0;
      if (q >= maxQ) continue;
      this.timers[b.id] = (this.timers[b.id] ?? 0) + dt * (1 + (lv - 1) * 0.35);
      if (this.timers[b.id] >= b.intervalSec) {
        this.timers[b.id] = 0;
        this.readyQueue[b.id] = q + 1;
        this.state.setReadyQueue({ ...this.readyQueue });
        this.bus.emit('production:changed', { buildingId: b.id, ready: q + 1 });
      }
    }
  }
}
