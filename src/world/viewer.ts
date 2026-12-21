import { startGame } from '../game/core/GameEngine';
import type { WorldData } from '../game/core/types';

export type { PinData, WorldData } from '../game/core/types';

export async function startCity(canvas: HTMLCanvasElement, data: WorldData, baseUrl = '/portfolio') {
  return startGame(canvas, data, baseUrl);
}
