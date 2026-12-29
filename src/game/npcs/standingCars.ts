/** Keeping people out of vehicles that stand still. No three.js imports, so Node can test it. */
import type { AABB2D } from '../navigation/NavigationManager';
import type { Point } from '../characters/locomotion';

/** Room a resident keeps from a vehicle. Less than the room a route round one is given. */
export const CAR_CLEARANCE = 0.3;

const covers = (o: AABB2D, x: number, z: number) =>
  x > o.minX - CAR_CLEARANCE && x < o.maxX + CAR_CLEARANCE && z > o.minZ - CAR_CLEARANCE && z < o.maxZ + CAR_CLEARANCE;

// A plain loop: the crowd asks this for everyone beside a vehicle, on every step.
export function inCar(boxes: AABB2D[], x: number, z: number): boolean {
  for (let i = 0; i < boxes.length; i++) if (covers(boxes[i]!, x, z)) return true;
  return false;
}

/**
 * For someone a vehicle has stopped over: the nearest open spot beside it, or null when
 * they are clear already or there is nowhere to go.
 */
export function wayOut(boxes: AABB2D[], at: Point, open: (x: number, z: number) => boolean): Point | null {
  const pad = CAR_CLEARANCE + 0.02;
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (const o of boxes) {
    if (!inCar(boxes, at.x, at.z)) return null;
    for (const spot of [
      { x: o.minX - pad, z: at.z }, { x: o.maxX + pad, z: at.z },
      { x: at.x, z: o.minZ - pad }, { x: at.x, z: o.maxZ + pad },
    ]) {
      const distance = Math.hypot(spot.x - at.x, spot.z - at.z);
      if (distance < bestDistance && !inCar(boxes, spot.x, spot.z) && open(spot.x, spot.z)) {
        best = spot;
        bestDistance = distance;
      }
    }
  }
  return best;
}
