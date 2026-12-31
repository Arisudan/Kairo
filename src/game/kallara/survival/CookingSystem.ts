/**
 * Handles cooking raw food into cooked food, drying racks for preservation, and spoilage tracking.
 */

export interface FoodItem {
  id: string;
  kind: 'raw_meat' | 'fish' | 'mushroom' | 'berries' | 'cooked_meat' | 'spoiled';
  createdTime: number; // When the item was acquired or cooked
  age: number; // Current age in seconds (updated per frame)
}

export interface CookingRecipe {
  input: string;
  output: string;
  time: number; // seconds to cook
}

export const COOKING_RECIPES: CookingRecipe[] = [
  { input: 'raw_meat', output: 'cooked_meat', time: 30 },
  { input: 'fish', output: 'cooked_meat', time: 25 },
  { input: 'mushroom', output: 'mushroom', time: 15 }, // Just heats it up
];

export interface CookingJob {
  itemId: string;
  recipe: CookingRecipe;
  progress: number; // 0–1
  createdTime: number;
}

export class CookingSystem {
  private cookingJobs: CookingJob[] = [];
  private itemAges = new Map<string, number>(); // Track age of items by ID

  /**
   * Start cooking an item at a campfire. Returns true if successful.
   */
  startCooking(itemId: string, campfireIntensity: number): boolean {
    // Find the recipe matching this item
    const recipe = COOKING_RECIPES.find((r) => r.input === itemId);
    if (!recipe || campfireIntensity < 0.3) return false; // Fire too weak to cook

    const job: CookingJob = {
      itemId,
      recipe,
      progress: 0,
      createdTime: Date.now() / 1000,
    };
    this.cookingJobs.push(job);
    return true;
  }

  /**
   * Update cooking jobs. Returns completed items (old itemId -> new item kind)
   */
  update(dt: number, campfireIntensity: number): Array<{ from: string; to: string }> {
    const completed: Array<{ from: string; to: string }> = [];

    for (let i = this.cookingJobs.length - 1; i >= 0; i--) {
      const job = this.cookingJobs[i];
      // Cooking speed scales with fire intensity
      const cookRate = campfireIntensity > 0 ? campfireIntensity : 0;
      job.progress += (dt / job.recipe.time) * Math.max(0.5, cookRate);

      if (job.progress >= 1.0) {
        completed.push({ from: job.itemId, to: job.recipe.output });
        this.cookingJobs.splice(i, 1);
      }
    }

    return completed;
  }

  /**
   * Check if an item is spoiled based on its age and the item type.
   */
  isSpoiled(itemKind: string, ageSeconds: number): boolean {
    const spoilageMap: Record<string, number> = {
      raw_meat: 240,
      fish: 180,
      mushroom: 480,
      berries: 300,
      cooked_meat: 600,
      medicinal_herbs: 900,
    };
    const spoilageTime = spoilageMap[itemKind];
    return spoilageTime ? ageSeconds > spoilageTime : false;
  }

  /**
   * Get cooking progress (0–1) for an item being cooked.
   */
  getCookingProgress(itemId: string): number | null {
    const job = this.cookingJobs.find((j) => j.itemId === itemId);
    return job ? job.progress : null;
  }

  /**
   * Check how many items are actively cooking.
   */
  getActiveCookingCount(): number {
    return this.cookingJobs.length;
  }
}

/**
 * Drying racks preserve meat by slowing spoilage (extends spoilage time by 2x).
 */
export class DryingRack {
  position: any; // Three.js Vector3, placeholder
  capacity = 4; // Max items
  items: FoodItem[] = [];

  addItem(item: FoodItem): boolean {
    if (this.items.length < this.capacity) {
      this.items.push(item);
      return true;
    }
    return false;
  }

  removeItem(index: number): FoodItem | null {
    if (index >= 0 && index < this.items.length) {
      return this.items.splice(index, 1)[0];
    }
    return null;
  }

  /**
   * Drying racks slow spoilage by 50% (2x time).
   */
  getSpoilageModifier(): number {
    return 0.5; // 2x the spoilage time
  }
}
