import { Box3, type Object3D } from 'three';

/** Real standing height, in metres, given to the shared character model. */
export const ADULT_HEIGHT = 1.8;

/** KAIRO's character models are authored shorter than life; Kallara is first person at a 1.7 m eye height. */
export function realHeightScale(model: Object3D): number {
  const box = new Box3().setFromObject(model, true);
  const height = box.max.y - box.min.y;
  return height > 0.1 ? ADULT_HEIGHT / height : 1;
}
