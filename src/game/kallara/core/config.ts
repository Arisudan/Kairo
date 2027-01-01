export const KALLARA_CONFIG = {
  id: 'kallara_island',
  title: 'THE CURSE OF KALLARA',
  tagline: 'A place forgotten. A secret buried. A curse that never died.',
  version: '0.1.0-foundation',
  defaultSpawn: [0, 3.5, 1480] as [number, number, number],
  defaultRotation: [0, 0] as [number, number], // [yaw, pitch]
  fogColor: 0x0d151c,
  fogDensity: 0.028,
  skyColor: 0x0d151c,
  cameraFov: 70,
  cameraNear: 0.1,
  cameraFar: 350,
  moveSpeed: 4.5,
  sprintMultiplier: 1.55,
} as const;
