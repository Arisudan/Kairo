import type { KallaraInventorySystem } from '../inventory/KallaraInventorySystem';

export type EquippedItemId = 'axe' | 'spear' | 'torch' | 'bandage';

export interface EquippedEffects {
  meleeDamageMultiplier: number;
  lightRadius: number;
  lightIntensity: number;
  healsBleeding: boolean;
}

export interface EquippedState {
  itemId: EquippedItemId;
  effects: EquippedEffects;
}

const ITEM_EFFECTS: Record<EquippedItemId, EquippedEffects> = {
  axe: { meleeDamageMultiplier: 1.0, lightRadius: 0, lightIntensity: 0, healsBleeding: false },
  spear: { meleeDamageMultiplier: 1.65, lightRadius: 0, lightIntensity: 0, healsBleeding: false },
  torch: { meleeDamageMultiplier: 0.75, lightRadius: 14, lightIntensity: 2.2, healsBleeding: false },
  bandage: { meleeDamageMultiplier: 0.2, lightRadius: 0, lightIntensity: 0, healsBleeding: true },
};

export class KallaraEquipmentSystem {
  private state: EquippedState = {
    itemId: 'axe',
    effects: { ...ITEM_EFFECTS.axe },
  };

  getState(): EquippedState {
    return {
      itemId: this.state.itemId,
      effects: { ...this.state.effects },
    };
  }

  equip(itemId: EquippedItemId, inventory?: KallaraInventorySystem): boolean {
    if (itemId !== 'axe' && inventory && inventory.getCount(itemId) <= 0) {
      return false;
    }
    this.state = {
      itemId,
      effects: { ...ITEM_EFFECTS[itemId] },
    };
    return true;
  }

  unequip(): void {
    this.state = {
      itemId: 'axe',
      effects: { ...ITEM_EFFECTS.axe },
    };
  }
}
