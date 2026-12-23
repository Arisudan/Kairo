import type { Vector3 } from 'three';

type Traveller = { teleport(pos: Vector3): void };
type Vehicle = { exit(): unknown };

/** Leaves any vehicle first: a driven car would overwrite the teleported position next frame. */
export function moveToSpawn(character: Traveller, vehicle: Vehicle, spawn: Vector3) {
  vehicle.exit();
  character.teleport(spawn);
}
