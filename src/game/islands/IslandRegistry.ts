import type { IslandConfig } from '../core/types';

export const ISLAND_REGISTRY: IslandConfig[] = [
  {
    id: 'main_city',
    name: 'KAIRO Central',
    description: 'Civic plaza, Aviation District, Sawmill, and town construction plots',
    models: ['engineering.glb', 'robotics.glb'],
    spawn: [-1.2, 0.16, 2.2],
    requiredStamps: 0,
    connections: ['contributor_island'],
  },
  {
    id: 'contributor_island',
    name: 'Contributor Island',
    description: 'Opt-in community homes celebrating KAIRO contributors',
    models: [],
    spawn: [26.2, 0.16, 4.3],
    requiredStamps: 0,
    connections: ['main_city'],
  },
];

export function getIslandConfig(id: string): IslandConfig {
  return ISLAND_REGISTRY.find((i) => i.id === id) ?? ISLAND_REGISTRY[0];
}
