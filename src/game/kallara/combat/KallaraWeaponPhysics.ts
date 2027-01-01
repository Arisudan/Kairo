import * as THREE from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import type { WeaponStats } from './KallaraWeapon';

export interface HitResult {
  hit: boolean;
  target: THREE.Object3D | null;
  position: THREE.Vector3;
  distance: number;
  damage: number;
}

export class KallaraWeaponPhysics {
  private raycaster = new THREE.Raycaster();
  private MAX_HITS_PER_ATTACK = 3;

  constructor(
    private scene: THREE.Scene,
    private physics: KallaraPhysics
  ) {}

  /**
   * Perform melee attack raycast from weapon position
   */
  performMeleeAttack(
    attackerPos: THREE.Vector3,
    direction: THREE.Vector3,
    weaponStats: WeaponStats,
    excludeObj: THREE.Object3D | null = null
  ): HitResult[] {
    const results: HitResult[] = [];

    // Perform raycast
    this.raycaster.set(attackerPos, direction.clone().normalize());

    // Get all potential targets in scene
    const potentialTargets = this.scene.children.filter(
      (obj) => obj !== excludeObj && this.isValidTarget(obj)
    );

    const intersects = this.raycaster.intersectObjects(potentialTargets, true);

    for (let i = 0; i < Math.min(intersects.length, this.MAX_HITS_PER_ATTACK); i++) {
      const intersection = intersects[i];
      const distance = intersection.distance;

      // Check if within range
      if (distance <= weaponStats.range) {
        const damage = this.calculateDamage(
          weaponStats.damage,
          distance,
          weaponStats.range
        );

        results.push({
          hit: true,
          target: intersection.object,
          position: intersection.point,
          distance,
          damage,
        });
      }
    }

    return results;
  }

  /**
   * Perform ranged attack (bow/projectile)
   */
  performRangedAttack(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    weaponStats: WeaponStats
  ): HitResult | null {
    this.raycaster.set(origin, direction.clone().normalize());

    const potentialTargets = this.scene.children.filter(
      (obj) => this.isValidTarget(obj)
    );

    const intersects = this.raycaster.intersectObjects(potentialTargets, true);

    if (intersects.length > 0) {
      const intersection = intersects[0];
      const distance = intersection.distance;

      if (distance <= weaponStats.range) {
        return {
          hit: true,
          target: intersection.object,
          position: intersection.point,
          distance,
          damage: weaponStats.damage,
        };
      }
    }

    return null;
  }

  /**
   * Calculate damage based on distance falloff
   */
  private calculateDamage(
    baseDamage: number,
    distance: number,
    maxRange: number
  ): number {
    // Linear falloff: full damage at range 0, zero at max range
    const multiplier = Math.max(0, 1 - distance / maxRange);
    return baseDamage * multiplier;
  }

  /**
   * Apply knockback force to target
   */
  applyKnockback(
    target: THREE.Object3D,
    sourcePos: THREE.Vector3,
    knockbackForce: number
  ): void {
    const direction = target.position
      .clone()
      .sub(sourcePos)
      .normalize();

    // TODO: Apply force to physics body
    // This would require integration with physics system
    // For now, just store the vector for animation feedback
  }

  /**
   * Check if object is valid attack target
   */
  private isValidTarget(obj: THREE.Object3D): boolean {
    // Check if object has damage/health component
    // Should be an enemy, NPC, or destructible object
    // TODO: Implement proper target filtering
    return obj.userData?.isDamageable === true;
  }

  dispose(): void {
    // Clean up resources if any
  }
}
