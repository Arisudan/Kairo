import * as THREE from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';

export interface WeaponStats {
  name: string;
  damage: number;
  range: number;
  attackCooldown: number;
  knockback: number;
  attackAnimName: string;
}

export class KallaraWeapon {
  private lastAttackTime = 0;
  private isAttacking = false;
  private attackStartPos: THREE.Vector3 = new THREE.Vector3();

  constructor(
    private stats: WeaponStats,
    private physics: KallaraPhysics,
    private hand: THREE.Object3D | null = null
  ) {}

  getStats(): WeaponStats {
    return this.stats;
  }

  canAttack(currentTime: number): boolean {
    return currentTime - this.lastAttackTime >= this.stats.attackCooldown;
  }

  attack(
    attackerPos: THREE.Vector3,
    attackDir: THREE.Vector3,
    currentTime: number
  ): { target: THREE.Object3D | null; damage: number } {
    if (!this.canAttack(currentTime)) {
      return { target: null, damage: 0 };
    }

    this.lastAttackTime = currentTime;
    this.isAttacking = true;
    this.attackStartPos.copy(attackerPos);

    const hitTarget = this.performRaycast(attackerPos, attackDir);
    const damage = hitTarget ? this.stats.damage : 0;

    return { target: hitTarget, damage };
  }

  private performRaycast(
    origin: THREE.Vector3,
    direction: THREE.Vector3
  ): THREE.Object3D | null {
    // TODO: Implement raycast detection using physics engine
    // Should check for enemies/NPCs within range
    // Return first hit target or null
    return null;
  }

  applyKnockback(
    target: THREE.Object3D,
    direction: THREE.Vector3
  ): void {
    // TODO: Apply knockback force to physics body
    const knockbackForce = direction
      .clone()
      .normalize()
      .multiplyScalar(this.stats.knockback);
    // Apply to rigid body if target has physics component
  }

  update(dt: number): void {
    if (this.isAttacking) {
      // Update attack animation frame
      // Check if attack finished
      // Reset isAttacking flag
    }
  }

  dispose(): void {
    // Clean up resources if any
  }
}
