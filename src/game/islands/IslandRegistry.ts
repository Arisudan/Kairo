import type { IslandConfig } from '../core/types';

// Both islands are parts of one world, so either spawn needs the whole city loaded.
export const WORLD_MODELS = ['engineering.glb', 'robotics.glb'];

export const ISLAND_REGISTRY: IslandConfig[] = [
  {
    id: 'main_city',
    name: 'KAIRO Central',
    description: 'Civic plaza, Robotics Yard, Sawmill, and town construction plots',
    models: WORLD_MODELS,
    spawn: [-3.6, 0.16, 6.6],
    requiredStamps: 0,
    connections: ['contributor_island'],
  },
  {
    id: 'contributor_island',
    name: 'Contributor Island',
    description: 'Opt-in community homes celebrating KAIRO contributors',
    models: WORLD_MODELS,
    spawn: [378.6, 0.16, 102.9],
    requiredStamps: 0,
    connections: ['main_city'],
  },
];

export function getIslandConfig(id: string): IslandConfig {
  return ISLAND_REGISTRY.find((i) => i.id === id) ?? ISLAND_REGISTRY[0];
}
