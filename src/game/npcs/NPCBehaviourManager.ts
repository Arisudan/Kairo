import { Vector3 } from 'three';
import { MOVING_SPEED } from '../vehicles/speeds';

export type VehicleSample = {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
};

/**
 * Evaluates NPC environmental & physical awareness:
 * - Crosswalk / road-edge waiting when vehicles approach
 * - Emergency vehicle avoidance & physical collision detection (stumble / ragdoll)
 */
export class NPCBehaviourManager {
  evaluateTraffic(
    npcPos: Vector3,
    vehicles: VehicleSample[],
  ): { waitForTraffic: boolean; hitImpulse: Vector3 | null } {
    let waitForTraffic = false;
    let hitImpulse: Vector3 | null = null;

    const nearRoadZ = Math.abs(npcPos.z - 13.95) < 2.85;
    for (const v of vehicles) {
      const vSpeed = Math.hypot(v.vx, v.vz);
      if (vSpeed < MOVING_SPEED) continue; // Standing ones are walked round (standingCars.ts)

      const dx = npcPos.x - v.x;
      const dz = npcPos.z - v.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.8) {
        const len = dist || 1;
        hitImpulse = new Vector3((dx / len) * 2.4 + v.vx * 0.4, 1.3, (dz / len) * 2.4 + v.vz * 0.4);
        break;
      }

      if (nearRoadZ && dist < 7) {
        // Check if moving vehicle is heading toward the NPC
        const dot = dx * v.vx + dz * v.vz;
        if (dot > 0.05) {
          waitForTraffic = true;
        }
      }
    }

    return { waitForTraffic, hitImpulse };
  }
}
