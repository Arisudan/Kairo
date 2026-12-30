/**
 * The terminal's landside doors in the scene: the `DoorSystem` that moves them, their leaves as meshes, and
 * the leaves' boxes for collision. Specs come from `data/airportPlan.ts`.
 */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { ENTRANCE_DOORS } from '../../data/airportPlan.ts';
import { type Actor, type DoorSpec, DoorSystem, door } from '../doors/DoorSystem.ts';

export type LeafCollider = { key: string; x: number; y: number; z: number; yaw: number; halfExtents: [number, number, number] };

export class AirportDoors {
  readonly system: DoorSystem;
  readonly group = new Group();
  private readonly leaves = new Map<string, Mesh[]>();

  private readonly specs: readonly DoorSpec[];

  constructor(specs: readonly DoorSpec[] = ENTRANCE_DOORS.map((d) => door(d.kind, d))) {
    this.specs = specs;
    this.system = new DoorSystem(specs);
    const material = new MeshStandardMaterial({ color: 0xc9dde6, transparent: true, opacity: 0.4, roughness: 0.15, metalness: 0.1 });
    for (const id of this.system.ids) {
      const meshes = this.system.leaves(id).map(() => {
        const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
        this.group.add(mesh);
        return mesh;
      });
      this.leaves.set(id, meshes);
    }
    this.draw();
  }

  /** Moves the doors on by `dt` seconds. `actors`: everyone near a door, who opens it and is never shut on. */
  update(dt: number, actors: readonly Actor[]) {
    this.system.update(dt, actors);
    this.draw();
  }

  /** Whether someone standing at `x`, `z` is close enough to matter to a door. */
  near(x: number, z: number) {
    return this.specs.some((d) => Math.abs(x - d.x) < d.width / 2 + 1 && Math.abs(z - d.z) < d.sensorDepth + 1);
  }

  /** Every leaf as a box for collision, keyed so that its physics body is found again next frame. */
  colliders(): LeafCollider[] {
    return this.system.ids.flatMap((id) => this.system.leaves(id).map((b, i) => ({
      key: `door:${id}:${i}`,
      x: b.x,
      y: (b.y0 + b.y1) / 2,
      z: b.z,
      yaw: b.yaw,
      halfExtents: [b.halfWidth, (b.y1 - b.y0) / 2, b.halfLength] as [number, number, number],
    })));
  }

  private draw() {
    for (const [id, meshes] of this.leaves) {
      this.system.leaves(id).forEach((b, i) => {
        const mesh = meshes[i]!;
        mesh.scale.set(2 * b.halfWidth, b.y1 - b.y0, 2 * b.halfLength);
        mesh.position.set(b.x, (b.y0 + b.y1) / 2, b.z);
        mesh.rotation.set(0, b.yaw, 0);
      });
    }
  }
}
