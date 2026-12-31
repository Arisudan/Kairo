export type BuildingCategory = 'shelters' | 'defence' | 'storage' | 'survival';

export interface BuildingRecipe {
  id: string;
  name: string;
  category: BuildingCategory;
  description: string;
  requirements: Record<string, number>;
  /** False until the structure has its own model, collision and behaviour. */
  available: boolean;
}

export const BUILDING_RECIPES: BuildingRecipe[] = [
  {
    id: 'temporary_shelter',
    name: 'Temporary Shelter',
    category: 'shelters',
    description: 'Lean-to frame of timber logs. Protects from rain and wind.',
    requirements: { log: 4 },
    available: true,
  },
  {
    id: 'small_cabin',
    name: 'Small Cabin',
    category: 'shelters',
    description: 'Enclosed log cabin offering full weather insulation and rest.',
    requirements: { log: 8 },
    available: false,
  },
  {
    id: 'defensive_wall',
    name: 'Defensive Wall',
    category: 'defence',
    description: 'Palisade wall of sharpened logs to block hostile inhabitants.',
    requirements: { log: 5 },
    available: true,
  },
  {
    id: 'defensive_spikes',
    name: 'Defensive Spikes',
    category: 'defence',
    description: 'Angled wooden stakes that deter and injure charging enemies.',
    requirements: { stick: 6 },
    available: false,
  },
  {
    id: 'log_holder',
    name: 'Log Holder',
    category: 'storage',
    description: 'Timber rack for storing felled logs near your camp.',
    requirements: { stick: 6 },
    available: true,
  },
  {
    id: 'campfire',
    name: 'Campfire',
    category: 'survival',
    description: 'Stone-ringed fire pit for warmth and light.',
    requirements: { stick: 4, small_stone: 4 },
    available: true,
  },
  {
    id: 'drying_rack',
    name: 'Drying Rack',
    category: 'survival',
    description: 'Wooden frame for curing raw meat so it lasts longer.',
    requirements: { stick: 5 },
    available: false,
  },
  {
    id: 'water_collector',
    name: 'Water Collector',
    category: 'survival',
    description: 'Elevated basin that gathers clean rainwater.',
    requirements: { stick: 4, log: 2 },
    available: false,
  },
];

export function getRecipe(id: string): BuildingRecipe | undefined {
  return BUILDING_RECIPES.find((r) => r.id === id);
}
