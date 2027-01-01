import type { KallaraInventorySystem } from '../inventory/KallaraInventorySystem';

export interface FoodPrepRecipe {
  id: string;
  inputId: string;
  outputId: string;
  requiresHeat: boolean;
  requiresAxe: boolean;
  hungerRestore: number;
  thirstRestore: number;
  staminaRestore: number;
}

export const FOOD_PREP_RECIPES: FoodPrepRecipe[] = [
  {
    id: 'cook_berries',
    inputId: 'berries',
    outputId: 'cooked_berries',
    requiresHeat: true,
    requiresAxe: false,
    hungerRestore: 15,
    thirstRestore: 0,
    staminaRestore: 5,
  },
  {
    id: 'cook_fish',
    inputId: 'fish',
    outputId: 'cooked_fish',
    requiresHeat: true,
    requiresAxe: false,
    hungerRestore: 25,
    thirstRestore: 0,
    staminaRestore: 15,
  },
  {
    id: 'split_coconut',
    inputId: 'coconut',
    outputId: 'halved_coconut',
    requiresHeat: false,
    requiresAxe: true,
    hungerRestore: 0,
    thirstRestore: 10,
    staminaRestore: 0,
  },
  {
    id: 'cook_mushroom',
    inputId: 'mushroom',
    outputId: 'cooked_mushroom',
    requiresHeat: true,
    requiresAxe: false,
    hungerRestore: 12,
    thirstRestore: 0,
    staminaRestore: 4,
  },
];

export class FoodPrepSystem {
  isEdibleMushroom(itemId: string): boolean {
    return itemId === 'mushroom';
  }

  prepareFood(
    recipeId: string,
    inventory: KallaraInventorySystem,
    opts: { hasHeat?: boolean; hasAxe?: boolean } = {},
  ): { ok: boolean; reason?: string; recipe?: FoodPrepRecipe } {
    if (recipeId === 'cook_mushroom' && inventory.getCount('mushroom') === 0 && inventory.getCount('poisoned_mushroom') > 0) {
      return { ok: false, reason: 'poisoned_mushroom_rejected' };
    }
    const recipe = FOOD_PREP_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, reason: 'unknown_recipe' };
    if (recipe.requiresHeat && !opts.hasHeat) return { ok: false, reason: 'requires_heat' };
    if (recipe.requiresAxe && !opts.hasAxe) return { ok: false, reason: 'requires_axe' };
    if (inventory.getCount(recipe.inputId) < 1) return { ok: false, reason: 'missing_ingredient' };

    if (!inventory.removeItem(recipe.inputId, 1)) return { ok: false, reason: 'remove_failed' };
    if (!inventory.addItem(recipe.outputId, 1)) {
      inventory.addItem(recipe.inputId, 1);
      return { ok: false, reason: 'inventory_full' };
    }
    return { ok: true, recipe };
  }
}
