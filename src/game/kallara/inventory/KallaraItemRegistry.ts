import type { FoodKind, MedicineKind, WaterKind } from '../survival/KallaraSurvivalSystem';

export type ItemCategory = 'natural' | 'survival' | 'expedition' | 'special';

export interface KallaraItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  maxStack: number;
  weight: number; // kg per unit
  description: string;
  foodKind?: FoodKind;
  waterKind?: WaterKind;
  medicineKind?: MedicineKind;
}

export const KALLARA_ITEM_REGISTRY: Record<string, KallaraItemDef> = {
  // Natural resources
  stick: { id: 'stick', name: 'Stick', category: 'natural', maxStack: 20, weight: 0.25, description: 'Dry branch useful for fires and basic tools.' },
  small_stone: { id: 'small_stone', name: 'Small Stone', category: 'natural', maxStack: 20, weight: 0.3, description: 'Smooth river stone.' },
  large_rock: { id: 'large_rock', name: 'Large Rock', category: 'natural', maxStack: 5, weight: 1.8, description: 'Heavy stone for foundations and campfires.' },
  log: { id: 'log', name: 'Timber Log', category: 'natural', maxStack: 6, weight: 3.5, description: 'Felled timber log for shelter construction.' },
  leaves: { id: 'leaves', name: 'Leaves', category: 'natural', maxStack: 30, weight: 0.05, description: 'Dry forest leaves for tinder and bedding.' },
  feather: { id: 'feather', name: 'Feather', category: 'natural', maxStack: 30, weight: 0.02, description: 'Lightweight bird feather.' },
  bone: { id: 'bone', name: 'Animal Bone', category: 'natural', maxStack: 15, weight: 0.4, description: 'Bleached bone from island fauna.' },
  skin: { id: 'skin', name: 'Animal Skin', category: 'natural', maxStack: 8, weight: 1.1, description: 'Thick hide offering warmth.' },
  tooth: { id: 'tooth', name: 'Animal Tooth', category: 'natural', maxStack: 20, weight: 0.05, description: 'Sharp predator tooth.' },
  mushroom: { id: 'mushroom', name: 'Forest Mushroom', category: 'natural', maxStack: 12, weight: 0.1, description: 'Earthy wild mushroom.', foodKind: 'raw' },
  poisoned_mushroom: { id: 'poisoned_mushroom', name: 'Spotted Mushroom', category: 'natural', maxStack: 12, weight: 0.1, description: 'Brightly spotted toxic mushroom. Do not cook or eat.', foodKind: 'spoiled' },
  cooked_mushroom: { id: 'cooked_mushroom', name: 'Cooked Mushroom', category: 'survival', maxStack: 12, weight: 0.1, description: 'Roasted forest mushroom.', foodKind: 'cooked' },
  berries: { id: 'berries', name: 'Wild Berries', category: 'natural', maxStack: 15, weight: 0.1, description: 'Tart island berries.', foodKind: 'berries' },
  cooked_berries: { id: 'cooked_berries', name: 'Roasted Berries', category: 'survival', maxStack: 15, weight: 0.1, description: 'Warm berry mash. Restores 15 hunger and 5 stamina.', foodKind: 'cooked' },
  coconut: { id: 'coconut', name: 'Coconut', category: 'natural', maxStack: 6, weight: 0.9, description: 'Hard-shelled coastal coconut. Split with an axe.' },
  halved_coconut: { id: 'halved_coconut', name: 'Halved Coconut', category: 'survival', maxStack: 6, weight: 0.45, description: 'Fresh coconut halves. Restores 10 thirst.', waterKind: 'clean' },
  medicinal_herbs: { id: 'medicinal_herbs', name: 'Medicinal Herbs', category: 'natural', maxStack: 10, weight: 0.1, description: 'Aromatic leaves that treat infection.', medicineKind: 'herbs' },

  // Survival resources
  cloth: { id: 'cloth', name: 'Cloth', category: 'survival', maxStack: 15, weight: 0.15, description: 'Torn expedition fabric.' },
  rope: { id: 'rope', name: 'Rope', category: 'survival', maxStack: 8, weight: 0.6, description: 'Braided hemp rope.' },
  raw_meat: { id: 'raw_meat', name: 'Raw Meat', category: 'survival', maxStack: 6, weight: 0.8, description: 'Uncooked meat. Risk of infection.', foodKind: 'raw' },
  cooked_meat: { id: 'cooked_meat', name: 'Cooked Meat', category: 'survival', maxStack: 6, weight: 0.7, description: 'Charred meat. Restores hunger and morale.', foodKind: 'cooked' },
  fish: { id: 'fish', name: 'Fresh Fish', category: 'survival', maxStack: 6, weight: 0.6, description: 'Caught from island waters.', foodKind: 'raw' },
  cooked_fish: { id: 'cooked_fish', name: 'Cooked Fish', category: 'survival', maxStack: 6, weight: 0.55, description: 'Grilled fish. Restores 25 hunger and 15 stamina.', foodKind: 'cooked' },
  clean_water: { id: 'clean_water', name: 'Clean Water', category: 'survival', maxStack: 5, weight: 0.5, description: 'Purified drinking water.', waterKind: 'clean' },
  dirty_water: { id: 'dirty_water', name: 'Dirty Water', category: 'survival', maxStack: 5, weight: 0.5, description: 'Murky water. Unsafe without boiling.', waterKind: 'polluted' },
  water_flask: { id: 'water_flask', name: 'Water Flask', category: 'survival', maxStack: 3, weight: 0.6, description: 'Expedition flask of clean water.', waterKind: 'clean' },
  rainwater: { id: 'rainwater', name: 'Rainwater', category: 'survival', maxStack: 5, weight: 0.5, description: 'Collected rainwater. Safe to drink.', waterKind: 'clean' },
  juice: { id: 'juice', name: 'Berry Juice', category: 'survival', maxStack: 4, weight: 0.4, description: 'Pressed wild berry juice.', waterKind: 'clean' },
  coconut_milk: { id: 'coconut_milk', name: 'Coconut Milk', category: 'survival', maxStack: 4, weight: 0.4, description: 'Sweet hydrating coconut milk.', waterKind: 'clean' },
  alcohol: { id: 'alcohol', name: 'Alcohol Bottle', category: 'survival', maxStack: 4, weight: 0.45, description: 'Strong antiseptic spirit.' },
  medicine: { id: 'medicine', name: 'Medicine', category: 'survival', maxStack: 6, weight: 0.15, description: 'Expedition antibiotics.', medicineKind: 'herbs' },
  bandage: { id: 'bandage', name: 'Bandage', category: 'survival', maxStack: 10, weight: 0.1, description: 'Stops bleeding and dresses wounds.', medicineKind: 'bandage' },

  // Expedition remnants
  circuit_board: { id: 'circuit_board', name: 'Circuit Board', category: 'expedition', maxStack: 10, weight: 0.2, description: 'Salvaged electronics PCB.' },
  watch: { id: 'watch', name: 'Broken Watch', category: 'expedition', maxStack: 5, weight: 0.1, description: 'Stopped at 03:14.' },
  coins: { id: 'coins', name: 'Old Coins', category: 'expedition', maxStack: 50, weight: 0.02, description: 'Tarnished currency.' },
  battery: { id: 'battery', name: 'Battery', category: 'expedition', maxStack: 10, weight: 0.2, description: 'Heavy-duty expedition cell.' },
  electronics: { id: 'electronics', name: 'Electronic Parts', category: 'expedition', maxStack: 10, weight: 0.25, description: 'Wiring and relays.' },
  flare: { id: 'flare', name: 'Signal Flare', category: 'expedition', maxStack: 6, weight: 0.3, description: 'Burns bright crimson.' },
  fuel: { id: 'fuel', name: 'Fuel Container', category: 'expedition', maxStack: 3, weight: 2.2, description: 'Flammable expedition fuel.' },

  // Special objects
  keycard: { id: 'keycard', name: 'Research Keycard', category: 'special', maxStack: 1, weight: 0.05, description: 'Grants access to sealed underground facilities.' },
  cave_artefact: { id: 'cave_artefact', name: 'Cave Artefact', category: 'special', maxStack: 1, weight: 1.2, description: 'Carved obsidian relic humming faintly.' },
  story_doc: { id: 'story_doc', name: 'Expedition Log', category: 'special', maxStack: 10, weight: 0.05, description: 'Water-stained field notes.' },
  unknown_relic: { id: 'unknown_relic', name: 'Unknown Relic', category: 'special', maxStack: 1, weight: 1.5, description: 'Originates from deep beneath Kallara.' },
};
