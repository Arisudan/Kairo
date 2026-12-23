import type { EventBus } from './EventBus';
import type { SaveManager } from '../save/SaveManager';

export class GameState {
  constructor(
    private readonly save: SaveManager,
    private readonly bus: EventBus,
  ) {}

  get currency(): number {
    return this.save.data.currency;
  }

  get reputation(): number {
    return this.save.data.reputation;
  }

  get readyQueue(): Record<string, number> | undefined {
    return this.save.data.readyQueue;
  }

  setReadyQueue(readyQueue: Record<string, number>) {
    this.save.update({ readyQueue });
  }

  /** Takes a finished batch in one write: queue, resource and coins all change, or none do. */
  collectProduction(readyQueue: Record<string, number>, resource: string, qty: number, coins: number): boolean {
    const inventory = { ...this.save.data.inventory, [resource]: (this.save.data.inventory[resource] ?? 0) + qty };
    const currency = Math.max(0, this.save.data.currency + coins);
    if (!this.save.commit({ readyQueue, inventory, currency })) return false;
    this.bus.emit('inventory:changed', { inventory });
    this.bus.emit('economy:changed', { currency, reputation: this.save.data.reputation });
    return true;
  }

  get inventory(): Record<string, number> {
    return this.save.data.inventory;
  }

  addCurrency(delta: number) {
    const next = Math.max(0, this.save.data.currency + delta);
    this.save.update({ currency: next });
    this.bus.emit('economy:changed', { currency: next, reputation: this.save.data.reputation });
  }

  addReputation(delta: number) {
    const next = Math.max(0, this.save.data.reputation + delta);
    this.save.update({ reputation: next });
    this.bus.emit('economy:changed', { currency: this.save.data.currency, reputation: next });
  }

  addResource(id: string, amount: number): boolean {
    const inv = { ...this.save.data.inventory };
    const cur = inv[id] ?? 0;
    if (cur + amount < 0) return false;
    inv[id] = cur + amount;
    this.save.update({ inventory: inv });
    this.bus.emit('inventory:changed', { inventory: inv });
    return true;
  }

  getBuildingLevel(id: string): number {
    return this.save.data.buildingLevels[id] ?? 1;
  }

  setBuildingLevel(id: string, level: number) {
    const buildingLevels = { ...this.save.data.buildingLevels, [id]: level };
    this.save.update({ buildingLevels });
    this.bus.emit('building:upgraded', { buildingId: id, level });
  }
}
