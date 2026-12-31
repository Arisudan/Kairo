import {
  Vector3,
  Group,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  CapsuleGeometry,
  ConeGeometry,
  Scene,
  Bone,
  Skeleton,
  SkeletonHelper,
  Clock,
} from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';

export type AnimalSpecies = 'deer' | 'boar';

export interface AnimalSpec {
  speed: number;
  fleeDistance: number;
  health: number;
  loot: { item: string; chance: number; count: number }[];
}

const ANIMAL_SPECS: Record<AnimalSpecies, AnimalSpec> = {
  deer: {
    speed: 6.5,
    fleeDistance: 20,
    health: 25,
    loot: [
      { item: 'raw_meat', chance: 0.95, count: 2 },
      { item: 'skin', chance: 0.6, count: 1 },
      { item: 'bone', chance: 0.75, count: 1 },
    ],
  },
  boar: {
    speed: 4.8,
    fleeDistance: 18,
    health: 45,
    loot: [
      { item: 'raw_meat', chance: 0.98, count: 3 },
      { item: 'skin', chance: 0.5, count: 1 },
      { item: 'bone', chance: 0.8, count: 2 },
      { item: 'tooth', chance: 0.4, count: 1 },
    ],
  },
};

export interface Animal {
  id: string;
  species: AnimalSpecies;
  position: Vector3;
  velocity: Vector3;
  heading: number;
  health: number;
  group: Group;
  state: 'graze' | 'flee' | 'dead';
  fleeFrom: Vector3 | null;
  patrolTimer: number;
}

export class WildlifeSystem {
  private animals: Animal[] = [];
  private disposables: Array<{ dispose: () => void }> = [];
  private elapsed = 0;

  constructor(private scene: Scene) {}

  spawnAnimal(species: AnimalSpecies, x: number, z: number): Animal {
    const y = sampleIslandTerrain(x, z).height;
    const spec = ANIMAL_SPECS[species];
    const rig = new Group();
    rig.position.set(x, y, z);

    const color = species === 'deer' ? 0x9d8b6a : 0x5a3f28; // Richer, more natural colors
    const bodyMat = new MeshStandardMaterial({ color, roughness: 0.75, metalness: 0 });
    const legMat = new MeshStandardMaterial({ color: color * 0.8, roughness: 0.8 });
    this.disposables.push(bodyMat, legMat);

    // Skeletal structure for animation
    const root = new Bone();
    rig.add(root);

    // Spine/body
    const bodyGeo = new CapsuleGeometry(0.35, 1.0, 4, 16);
    const body = new Mesh(bodyGeo, bodyMat);
    body.position.y = 0.6;
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    // Head node (for animations)
    const headBone = new Bone();
    headBone.position.set(0, 1.15, -0.6);
    root.add(headBone);

    // Head mesh
    const headGeo = new SphereGeometry(0.22, 12, 12);
    const head = new Mesh(headGeo, bodyMat);
    head.castShadow = true;
    head.receiveShadow = true;
    headBone.add(head);

    // Eyes
    const eyeGeo = new SphereGeometry(0.05, 6, 6);
    const eyeMat = new MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.3 });
    const eye1 = new Mesh(eyeGeo, eyeMat);
    eye1.position.set(0.08, 0.05, -0.2);
    eye1.castShadow = true;
    head.add(eye1);
    const eye2 = eye1.clone();
    eye2.position.x = -0.08;
    head.add(eye2);
    this.disposables.push(eyeGeo, eyeMat);

    // Ears (species-specific)
    if (species === 'deer') {
      const earGeo = new ConeGeometry(0.08, 0.35, 8);
      const ear = new Mesh(earGeo, bodyMat);
      ear.position.set(0.18, 0.15, -0.05);
      ear.rotation.z = 0.3;
      ear.castShadow = true;
      head.add(ear);
      const ear2 = ear.clone();
      ear2.position.x = -0.18;
      ear2.rotation.z = -0.3;
      head.add(ear2);
      this.disposables.push(earGeo);
    }

    // Four legs with procedural positioning
    const legGeo = new CapsuleGeometry(0.12, 0.8, 4, 10);
    const legPositions = [
      { x: -0.2, z: 0.2 },
      { x: 0.2, z: 0.2 },
      { x: -0.2, z: -0.3 },
      { x: 0.2, z: -0.3 },
    ];
    const legs: Mesh[] = [];
    for (const pos of legPositions) {
      const leg = new Mesh(legGeo, legMat);
      leg.position.set(pos.x, 0.35, pos.z);
      leg.castShadow = true;
      leg.receiveShadow = true;
      root.add(leg);
      legs.push(leg);
    }

    // Tail (animated node)
    const tailBone = new Bone();
    tailBone.position.set(0, 0.6, 0.5);
    root.add(tailBone);
    const tailGeo = new CapsuleGeometry(0.08, 0.4, 3, 8);
    const tail = new Mesh(tailGeo, bodyMat);
    tail.position.z = 0.25;
    tail.castShadow = true;
    tailBone.add(tail);

    this.scene.add(rig);
    this.disposables.push(bodyGeo, legGeo, tailGeo);

    const animal: Animal = {
      id: `animal_${this.animals.length}`,
      species,
      position: new Vector3(x, y, z),
      velocity: new Vector3(),
      heading: Math.random() * Math.PI * 2,
      health: spec.health,
      group: rig,
      state: 'graze',
      fleeFrom: null,
      patrolTimer: 0,
    };

    // Store animation state for leg movement
    (animal as any).legPhase = Math.random() * Math.PI * 2;
    (animal as any).legs = legs;
    (animal as any).headBone = headBone;
    (animal as any).tailBone = tailBone;
    (animal as any).tailPhase = Math.random() * Math.PI * 2;

    this.animals.push(animal);
    return animal;
  }

  update(dt: number, playerPos: Vector3): void {
    this.elapsed += dt;
    for (let i = 0; i < this.animals.length; i++) {
      const animal = this.animals[i];
      if (animal.health <= 0) continue;

      const spec = ANIMAL_SPECS[animal.species];
      const toPlayer = playerPos.clone().sub(animal.position);
      const distToPlayer = toPlayer.length();

      // Flee if player is close
      if (distToPlayer < spec.fleeDistance) {
        animal.state = 'flee';
        animal.fleeFrom = playerPos.clone();
        const fleeDir = animal.position.clone().sub(playerPos).normalize();
        animal.heading = Math.atan2(fleeDir.x, fleeDir.z);
        animal.velocity.lerp(fleeDir.multiplyScalar(spec.speed), 0.1);
      } else if (animal.state === 'flee') {
        animal.state = 'graze';
        animal.fleeFrom = null;
      }

      // Grazing: wander slowly
      if (animal.state === 'graze') {
        animal.patrolTimer -= dt;
        if (animal.patrolTimer <= 0) {
          animal.heading += (Math.random() - 0.5) * 0.6;
          animal.patrolTimer = 2 + Math.random() * 3;
        }
        const moveDir = new Vector3(Math.sin(animal.heading), 0, Math.cos(animal.heading));
        animal.velocity.lerp(moveDir.multiplyScalar(spec.speed * 0.3), 0.08);
      }

      // Apply velocity
      const offset = animal.velocity.clone().multiplyScalar(dt);
      animal.position.add(offset);

      // Keep on ground, align to terrain slope
      const terrain = sampleIslandTerrain(animal.position.x, animal.position.z);
      animal.position.y = terrain.height;
      const nextTerrain = sampleIslandTerrain(
        animal.position.x + animal.velocity.x * 0.1,
        animal.position.z + animal.velocity.z * 0.1,
      );
      const slopeAngle = Math.atan2(nextTerrain.height - terrain.height, 0.5);
      (animal as any).terrainSlope = slopeAngle;

      // Procedural leg animation based on movement speed
      const legPhaseAny = animal as any;
      const moveSpeed = animal.velocity.length();
      const gaitFreq = 4 + moveSpeed * 2; // Faster gait when running
      legPhaseAny.legPhase += (moveSpeed / spec.speed) * gaitFreq * dt;

      const legs = legPhaseAny.legs as Mesh[];
      if (legs) {
        for (let j = 0; j < legs.length; j++) {
          const phase = legPhaseAny.legPhase + (j < 2 ? 0 : Math.PI); // Opposite pairs swing together
          const lift = moveSpeed > spec.speed * 0.1 ? Math.sin(phase) * 0.15 : 0;
          const baseY = 0.35 + slopeAngle * (j < 2 ? 0.1 : -0.1); // Adapt to terrain
          legs[j].position.y = baseY + lift;
        }
      }

      // Tail animation (wags when moving, droops when still)
      const tailBone = legPhaseAny.tailBone as any;
      if (tailBone) {
        legPhaseAny.tailPhase += dt * 3;
        const tailWag = moveSpeed > spec.speed * 0.1 ? Math.sin(legPhaseAny.tailPhase) * 0.3 : 0;
        tailBone.rotation.z = tailWag;
      }

      // Head turns toward threat or grazing direction
      const headBone = legPhaseAny.headBone as any;
      if (headBone) {
        if (animal.fleeFrom) {
          const toThreat = animal.fleeFrom.clone().sub(animal.position).normalize();
          headBone.rotation.y = Math.atan2(toThreat.x, toThreat.z) - animal.heading;
        } else {
          headBone.rotation.y = Math.sin(this.elapsed * 0.5) * 0.3; // Idle head turn
        }
      }

      // Keep in world bounds
      if (Math.abs(animal.position.x) > 1600 || Math.abs(animal.position.z) > 1600) {
        this.animals.splice(i, 1);
        this.scene.remove(animal.group);
        animal.group.traverse((o) => {
          const mesh = o as any;
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) mesh.material.dispose();
        });
        i--;
        continue;
      }

      animal.group.position.copy(animal.position);
      animal.group.rotation.y = animal.heading;
      animal.group.rotation.z = (legPhaseAny.terrainSlope ?? 0) * 0.5; // Body tilts to terrain
    }
  }

  /**
   * Hit an animal with the axe. Returns loot drops if killed.
   */
  hitAnimal(id: string, damage: number): { item: string; count: number }[] {
    const animal = this.animals.find((a) => a.id === id);
    if (!animal) return [];

    animal.health -= damage;
    animal.state = 'flee';

    if (animal.health <= 0) {
      const spec = ANIMAL_SPECS[animal.species];
      const loot: { item: string; count: number }[] = [];
      for (const drop of spec.loot) {
        if (Math.random() < drop.chance) {
          loot.push({ item: drop.item, count: drop.count });
        }
      }
      return loot;
    }
    return [];
  }

  getNearbyAnimals(pos: Vector3, range: number): Animal[] {
    return this.animals.filter((a) => a.health > 0 && a.position.distanceTo(pos) < range);
  }

  dispose(): void {
    for (const animal of this.animals) {
      this.scene.remove(animal.group);
    }
    for (const d of this.disposables) d.dispose();
  }
}
