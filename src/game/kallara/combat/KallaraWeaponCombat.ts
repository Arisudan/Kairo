import * as THREE from 'three';
import type { KallaraCombatSystem } from './KallaraCombatSystem';
import type { KallaraWeaponManager } from './KallaraWeaponManager';
import type { KallaraWeaponPhysics } from './KallaraWeaponPhysics';
import type { KallaraEnemy } from '../enemies/KallaraEnemyManager';

export class KallaraWeaponCombat {
  private lastAttackTime = 0;

  constructor(
    private weaponManager: KallaraWeaponManager,
    private weaponPhysics: KallaraWeaponPhysics,
    private combatSystem: KallaraCombatSystem
  ) {}

  /**
   * Perform melee attack with current weapon
   */
  performMeleeAttack(
    attackerPos: THREE.Vector3,
    attackDir: THREE.Vector3,
    currentTime: number,
    enemies: KallaraEnemy[]
  ): number {
    const weaponStats = this.weaponManager.getCurrentWeaponStats();

    // Check cooldown
    if (currentTime - this.lastAttackTime < weaponStats.attackCooldown) {
      return 0;
    }

    this.lastAttackTime = currentTime;

    // Perform raycast hit detection
    const hits = this.weaponPhysics.performMeleeAttack(
      attackerPos,
      attackDir,
      weaponStats,
      null // exclude attackerObj
    );

    let totalDamage = 0;

    // Apply damage to hit enemies
    for (const hit of hits) {
      const enemy = enemies.find((e) => e.position.equals(hit.position));
      if (enemy && hit.damage > 0) {
        enemy.takeDamage(hit.damage);
        totalDamage += hit.damage;

        // Apply knockback
        const knockback = attackDir
          .clone()
          .normalize()
          .multiplyScalar(weaponStats.knockback);
        this.weaponPhysics.applyKnockback(hit.target!, attackerPos, weaponStats.knockback);
      }
    }

    return totalDamage;
  }

  /**
   * Perform ranged attack with bow
   */
  performRangedAttack(
    attackerPos: THREE.Vector3,
    attackDir: THREE.Vector3,
    currentTime: number,
    enemies: KallaraEnemy[]
  ): number {
    const weapon = this.weaponManager.getCurrentWeapon();
    if (weapon !== 'bow') return 0;

    const weaponStats = this.weaponManager.getCurrentWeaponStats();

    // Check cooldown
    if (currentTime - this.lastAttackTime < weaponStats.attackCooldown) {
      return 0;
    }

    this.lastAttackTime = currentTime;

    const hit = this.weaponPhysics.performRangedAttack(
      attackerPos,
      attackDir,
      weaponStats
    );

    if (hit && hit.damage > 0) {
      const enemy = enemies.find((e) => e.position.equals(hit.position));
      if (enemy) {
        enemy.takeDamage(hit.damage);
        return hit.damage;
      }
    }

    return 0;
  }

  /**
   * Switch to weapon in slot (1-4)
   */
  switchWeapon(slot: number): boolean {
    return this.weaponManager.quickSwitch(slot);
  }

  /**
   * Get current weapon name for UI display
   */
  getCurrentWeaponName(): string {
    const stats = this.weaponManager.getCurrentWeaponStats();
    return stats.name;
  }

  dispose(): void {
    // Clean up if needed
  }
}
