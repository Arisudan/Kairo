import type { KallaraInventorySystem } from '../inventory/KallaraInventorySystem';
import type { EquippedItemId, KallaraEquipmentSystem } from '../survival/KallaraEquipmentSystem';

export interface CraftingRecipe {
  id: string;
  name: string;
  outputId: string;
  outputQty: number;
  ingredients: Record<string, number>;
  description: string;
}

export const KALLARA_CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'craft_spear',
    name: 'Wooden Spear',
    outputId: 'spear',
    outputQty: 1,
    ingredients: { stick: 2, cloth: 1, small_stone: 1 },
    description: 'Long-reach hunting and combat spear.',
  },
  {
    id: 'craft_torch',
    name: 'Cloth Torch',
    outputId: 'torch',
    outputQty: 1,
    ingredients: { stick: 1, cloth: 1 },
    description: 'Handheld light source that wards off darkness.',
  },
  {
    id: 'craft_bandage',
    name: 'Bandage',
    outputId: 'bandage',
    outputQty: 1,
    ingredients: { cloth: 2, medicinal_herbs: 1 },
    description: 'Clean dressing that stops bleeding.',
  },
  {
    id: 'craft_rope',
    name: 'Braided Rope',
    outputId: 'rope',
    outputQty: 1,
    ingredients: { cloth: 3 },
    description: 'Strong cordage for structures and tools.',
  },
];

export class KallaraCraftingSystem {
  getRecipes(): CraftingRecipe[] {
    return KALLARA_CRAFTING_RECIPES;
  }

  canCraft(recipeId: string, inventory: KallaraInventorySystem): boolean {
    const recipe = KALLARA_CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    return Object.entries(recipe.ingredients).every(([id, qty]) => inventory.getCount(id) >= qty);
  }

  craft(
    recipeId: string,
    inventory: KallaraInventorySystem,
    equip = false,
    equipment?: KallaraEquipmentSystem,
  ): boolean {
    const recipe = KALLARA_CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe || !this.canCraft(recipeId, inventory)) return false;

    for (const [id, qty] of Object.entries(recipe.ingredients)) {
      if (!inventory.removeItem(id, qty)) return false;
    }
    if (!inventory.addItem(recipe.outputId, recipe.outputQty)) {
      // Rollback if inventory is full/overweight
      for (const [id, qty] of Object.entries(recipe.ingredients)) {
        inventory.addItem(id, qty);
      }
      return false;
    }
    if (equip && equipment && (recipe.outputId === 'spear' || recipe.outputId === 'torch' || recipe.outputId === 'bandage')) {
      equipment.equip(recipe.outputId as EquippedItemId, inventory);
    }
    return true;
  }
}
