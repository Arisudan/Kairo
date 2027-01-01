import * as THREE from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import type { KallaraPBRMaterials } from '../world/KallaraPBRMaterials';

export type EnemyArchetype = 'scout' | 'warrior' | 'leader';

interface EnemyArchetypeConfig {
  speed: number;
  detectionRange: number;
  health: number;
  attackDamage: number;
  color: number;
  size: number;
}

const ARCHETYPE_CONFIG: Record<EnemyArchetype, EnemyArchetypeConfig> = {
  scout: { speed: 3.5, detectionRange: 25, health: 30, attackDamage: 8, color: 0x4a3f2f, size: 0.9 },
  warrior: { speed: 2.5, detectionRange: 18, health: 60, attackDamage: 15, color: 0x3a2f1f, size: 1.2 },
  leader: { speed: 2.0, detectionRange: 30, health: 80, attackDamage: 20, color: 0x2a1f0f, size: 1.3 },
};

/**
 * KallaraEnemy: A hostile creature with archetype-specific behavior.
 * Original design for Curse of Kallara survival-horror.
 */
export class KallaraEnemy {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3 = new THREE.Vector3();
  health: number;
  alertness = 0; // 0-100
  private animationPhase = 0;
  private targetPos: THREE.Vector3 | null = null;
  private lastNoiseTime = 0;

  constructor(
    x: number,
    z: number,
    readonly archetype: EnemyArchetype,
    private physics: KallaraPhysics,
    private pbrMaterials?: KallaraPBRMaterials,
  ) {
    const config = ARCHETYPE_CONFIG[archetype];
    this.position = new THREE.Vector3(x, 0, z);
    this.health = config.health;

    // Visual representation: capsule with archetype-specific size
    const geometry = new THREE.CapsuleGeometry(0.3 * config.size, 1.2 * config.size, 4, 8);

    // Use PBR material if available, otherwise fallback to phong
    let material: THREE.Material;
    if (pbrMaterials && archetype === 'warrior') {
      material = pbrMaterials.createArmorMaterial();
    } else if (pbrMaterials) {
      material = pbrMaterials.createEnemySkinMaterial();
    } else {
      material = new THREE.MeshPhongMaterial({ color: config.color });
    }

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(this.position);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.name = `enemy-${archetype}`;
  }

  /**
   * Update enemy behavior each frame.
   */
  update(dt: number, playerPos: THREE.Vector3): void {
    const config = ARCHETYPE_CONFIG[this.archetype];
    this.animationPhase += dt;
    this.lastNoiseTime += dt;

    const distToPlayer = this.position.distanceTo(playerPos);

    // Threat detection with archetype differences
    if (distToPlayer < config.detectionRange) {
      this.alertness = Math.min(100, this.alertness + dt * 15);
      this.targetPos = playerPos.clone();

      // Leaders rally nearby enemies
      if (this.archetype === 'leader') {
        this.velocity.copy(playerPos).sub(this.position).normalize().multiplyScalar(config.speed * 0.7);
      } else {
        // Scouts and warriors chase directly
        this.velocity.copy(playerPos).sub(this.position).normalize().multiplyScalar(config.speed);
      }
    } else {
      this.alertness = Math.max(0, this.alertness - dt * 8);
      // Patrol pattern
      if (!this.targetPos || this.position.distanceTo(this.targetPos) < 0.5) {
        const angle = Math.random() * Math.PI * 2;
        this.targetPos = new THREE.Vector3(
          this.position.x + Math.cos(angle) * 15,
          this.position.y,
          this.position.z + Math.sin(angle) * 15,
        );
      }
      this.velocity.copy(this.targetPos).sub(this.position).normalize().multiplyScalar(config.speed * 0.3);
    }

    // Physics-based movement
    this.position.add(this.velocity.clone().multiplyScalar(dt));
    this.mesh.position.copy(this.position);

    // Breathing/bobbing animation based on alertness
    const bob = Math.sin(this.animationPhase * 2.5) * 0.06 * (this.alertness / 100);
    this.mesh.position.y += bob;
  }

  /**
   * Check if in melee attack range.
   */
  canMelee(pos: THREE.Vector3): boolean {
    const config = ARCHETYPE_CONFIG[this.archetype];
    return pos.distanceTo(this.position) < 1.5 * config.size;
  }

  /**
   * Apply damage to this enemy.
   */
  takeDamage(amount: number): void {
    this.health -= amount;
    this.alertness = 100; // Aggro on hit
  }

  /**
   * Check if dead.
   */
  isDead(): boolean {
    return this.health <= 0;
  }

  /**
   * Dispose resources.
   */
  dispose(): void {
    (this.mesh.geometry as THREE.BufferGeometry).dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/**
 * KallaraEnemyManager: Spawns, manages, and updates all hostile creatures.
 */
export class KallaraEnemyManager {
  private enemies: KallaraEnemy[] = [];
  private group: THREE.Group;
  private pbrMaterials: KallaraPBRMaterials | null = null;

  constructor(
    private scene: THREE.Scene,
    private physics: KallaraPhysics,
    pbrMaterials?: KallaraPBRMaterials,
  ) {
    this.group = new THREE.Group();
    this.group.name = 'enemies';
    this.scene.add(this.group);
    this.pbrMaterials = pbrMaterials ?? null;
  }

  /**
   * Spawn initial enemy patrols around the world.
   */
  async spawnInitialPatrols(playerPos: THREE.Vector3): Promise<void> {
    // Spawn scouts around perimeter
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const dist = 40;
      const x = playerPos.x + Math.cos(angle) * dist;
      const z = playerPos.z + Math.sin(angle) * dist;
      this.spawnEnemy(x, z, 'scout');
    }

    // Spawn warriors in mid-range
    for (let i = 0; i < 2; i++) {
      const angle = (i / 2) * Math.PI * 2 + Math.PI / 4;
      const dist = 60;
      const x = playerPos.x + Math.cos(angle) * dist;
      const z = playerPos.z + Math.sin(angle) * dist;
      this.spawnEnemy(x, z, 'warrior');
    }

    // Spawn a leader at distance
    const leaderAngle = Math.random() * Math.PI * 2;
    const leaderDist = 80;
    this.spawnEnemy(
      playerPos.x + Math.cos(leaderAngle) * leaderDist,
      playerPos.z + Math.sin(leaderAngle) * leaderDist,
      'leader',
    );
  }

  /**
   * Spawn a single enemy.
   */
  spawnEnemy(x: number, z: number, archetype: EnemyArchetype): KallaraEnemy {
    const enemy = new KallaraEnemy(x, z, archetype, this.physics, this.pbrMaterials ?? undefined);
    this.enemies.push(enemy);
    this.group.add(enemy.mesh);
    return enemy;
  }

  /**
   * Update all enemies each frame.
   */
  update(dt: number, playerPos: THREE.Vector3): void {
    // Remove dead enemies
    this.enemies = this.enemies.filter((e) => {
      if (e.isDead()) {
        this.group.remove(e.mesh);
        e.dispose();
        return false;
      }
      return true;
    });

    // Update living enemies
    for (const enemy of this.enemies) {
      enemy.update(dt, playerPos);
    }
  }

  /**
   * Get all enemies for player detection/interaction.
   */
  getAll(): KallaraEnemy[] {
    return this.enemies;
  }

  /**
   * Dispose all enemies and the manager.
   */
  dispose(): void {
    for (const enemy of this.enemies) {
      enemy.dispose();
    }
    this.enemies = [];
    this.group.clear();
  }
}
