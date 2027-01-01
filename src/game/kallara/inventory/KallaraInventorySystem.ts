import { KALLARA_ITEM_REGISTRY, type KallaraItemDef } from './KallaraItemRegistry.ts';

export class KallaraInventorySystem {
  private items: Record<string, number> = {};
  readonly maxWeight: number;

  constructor(initial?: Record<string, number>, maxWeight = 35.0) {
    this.maxWeight = maxWeight;
    if (initial) {
      for (const [id, qty] of Object.entries(initial)) {
        if (KALLARA_ITEM_REGISTRY[id] && qty > 0) {
          this.items[id] = Math.min(qty, KALLARA_ITEM_REGISTRY[id].maxStack);
        }
      }
    }
  }

  getCount(id: string): number {
    return this.items[id] ?? 0;
  }

  getAll(): Array<{ def: KallaraItemDef; qty: number }> {
    return Object.entries(this.items)
      .filter(([, q]) => q > 0)
      .map(([id, qty]) => ({ def: KALLARA_ITEM_REGISTRY[id], qty }))
      .filter((e) => Boolean(e.def));
  }

  getTotalWeight(): number {
    let w = 0;
    for (const [id, qty] of Object.entries(this.items)) {
      const def = KALLARA_ITEM_REGISTRY[id];
      if (def) w += def.weight * qty;
    }
    return Number(w.toFixed(2));
  }

  addItem(id: string, qty = 1): boolean {
    const def = KALLARA_ITEM_REGISTRY[id];
    if (!def || qty <= 0) return false;
    const cur = this.getCount(id);
    if (cur + qty > def.maxStack) return false;
    if (this.getTotalWeight() + def.weight * qty > this.maxWeight) return false;
    this.items[id] = cur + qty;
    return true;
  }

  removeItem(id: string, qty = 1): boolean {
    const cur = this.getCount(id);
    if (qty <= 0 || cur < qty) return false;
    const next = cur - qty;
    if (next <= 0) delete this.items[id];
    else this.items[id] = next;
    return true;
  }

  toRecord(): Record<string, number> {
    return { ...this.items };
  }
}
