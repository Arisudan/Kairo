import type { IslandConfig } from '../core/types';

export const ISLAND_REGISTRY: IslandConfig[] = [
  {
    id: 'main_city',
    name: 'Main City',
    description: 'Engineering HQ & Robotics & UAV District',
    models: ['engineering.glb', 'robotics.glb'],
    spawn: [-1.2, 0.16, 2.2],
    requiredStamps: 0,
    connections: ['research', 'open_source', 'aviation', 'personal'],
  },
  {
    id: 'research',
    name: 'Research Island',
    description: 'Computer Vision, Visual SLAM & Autonomous Systems Lab',
    models: [],
    spawn: [0, 0.16, 0],
    requiredStamps: 3,
    connections: ['main_city'],
  },
  {
    id: 'open_source',
    name: 'Open Source Island',
    description: 'Software Development Campus & Upstream Contributions',
    models: [],
    spawn: [0, 0.16, 0],
    requiredStamps: 5,
    connections: ['main_city'],
  },
  {
    id: 'aviation',
    name: 'Aviation Island',
    description: 'Airport, Runways, Hangars & Flight Testing',
    models: [],
    spawn: [0, 0.16, 0],
    requiredStamps: 7,
    connections: ['main_city'],
  },
  {
    id: 'personal',
    name: 'Personal Island',
    description: 'Home, Gardens, Creative Studio & Contact',
    models: [],
    spawn: [0, 0.16, 0],
    requiredStamps: 10,
    connections: ['main_city'],
  },
];

export function getIslandConfig(id: string): IslandConfig {
  return ISLAND_REGISTRY.find((i) => i.id === id) ?? ISLAND_REGISTRY[0];
}
