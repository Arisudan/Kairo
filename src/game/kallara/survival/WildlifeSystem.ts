import { Vector3, Group, Mesh, BoxGeometry, MeshStandardMaterial, SphereGeometry, Scene } from 'three';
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

  constructor(private scene: Scene) {}

  spawnAnimal(species: AnimalSpecies, x: number, z: number): Animal {
    const y = sampleIslandTerrain(x, z).height;
    const spec = ANIMAL_SPECS[species];
    const group = new Group();
    group.position.set(x, y, z);

    // Simple body representation
    const bodyGeo = new BoxGeometry(0.6, 0.8, 1.2);
    const bodyMat = new MeshStandardMaterial({
      color: species === 'deer' ? 0x8b6f47 : 0x4a3728,
      roughness: 0.85,
    });
    const body = new Mesh(bodyGeo, bodyMat);
    body.position.y = 0.5;
    body.castShadow = true;
    group.add(body);

    // Head
    const headGeo = new SphereGeometry(0.25, 8, 8);
    const head = new Mesh(headGeo, bodyMat);
    head.position.set(0, 1.1, -0.5);
    head.castShadow = true;
    group.add(head);

    // Ears for deer
    if (species === 'deer') {
      const earGeo = new BoxGeometry(0.1, 0.4, 0.08);
      const ear = new Mesh(earGeo, bodyMat);
      ear.position.set(0.15, 1.35, -0.4);
      group.add(ear);
      ear.clone().position.x = -0.15;
      group.add(ear.clone());
    }

    this.scene.add(group);
    this.disposables.push(bodyGeo, bodyMat, headGeo);

    const animal: Animal = {
      id: `animal_${this.animals.length}`,
      species,
      position: new Vector3(x, y, z),
      velocity: new Vector3(),
      heading: Math.random() * Math.PI * 2,
      health: spec.health,
      group,
      state: 'graze',
      fleeFrom: null,
      patrolTimer: 0,
    };

    this.animals.push(animal);
    return animal;
  }

  update(dt: number, playerPos: Vector3): void {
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

      // Keep on ground
      const terrain = sampleIslandTerrain(animal.position.x, animal.position.z);
      animal.position.y = terrain.height;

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
      if (animal.state === 'flee' || animal.state === 'graze') {
        animal.group.rotation.y = animal.heading;
      }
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
