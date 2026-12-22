import type { IslandConfig } from '../core/types';

// Both islands are parts of one world, so either spawn needs the whole city loaded.
const WORLD_MODELS = ['engineering.glb', 'robotics.glb'];

export const ISLAND_REGISTRY: IslandConfig[] = [
  {
    id: 'main_city',
    name: 'KAIRO Central',
    description: 'Civic plaza, Aviation District, Sawmill, and town construction plots',
    models: WORLD_MODELS,
    spawn: [-1.2, 0.16, 2.2],
    requiredStamps: 0,
    connections: ['contributor_island'],
  },
  {
    id: 'contributor_island',
    name: 'Contributor Island',
    description: 'Opt-in community homes celebrating KAIRO contributors',
    models: WORLD_MODELS,
    spawn: [26.2, 0.16, 4.3],
    requiredStamps: 0,
    connections: ['main_city'],
  },
];

export function getIslandConfig(id: string): IslandConfig {
  return ISLAND_REGISTRY.find((i) => i.id === id) ?? ISLAND_REGISTRY[0];
}
