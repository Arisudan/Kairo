import { worldY } from '../world/scale.ts';
import { ALL_LAND, SHORE_SLABS } from '../world/land.ts';
import { MOUNDS, moundSurface } from '../world/terrain.ts';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Box3, Mesh, Vector3, type Object3D } from 'three';

const IGNORED_STATIC_PREFIXES = [
  'ENG_EarthBase', 'ENG_WaterStep', 'ENG_Curb', 'ENG_Plaza', 'ENG_ParkRetain', 'ENG_ParkLawn',
  'ENG_ParkHill', 'ENG_Stepping', 'ENG_Tuft', 'ENG_Pebble', 'ENG_Road_',
  'ROB_EarthBase', 'ROB_WaterStep', 'ROB_Curb', 'ROB_Plaza', 'ROB_Road_', 'ROB_TestLawn',
  'ROB_Tuft', 'ROB_Pebble',
  'MARKER_', 'Hangar_Floor', 'Pier_',
];

/** One static box collider: its centre and half sizes. */
export type ColliderBox = { x: number; y: number; z: number; hx: number; hy: number; hz: number };

/**
 * The boxes to collide with under `roots`. It needs no Rapier, so the city can be measured
 * before its meshes are batched and before the physics engine has arrived.
 */
export function colliderBoxes(roots: Object3D[]): ColliderBox[] {
  const boxes: ColliderBox[] = [];
  const box = new Box3();
  for (const root of roots) {
    root.updateWorldMatrix(true, true); // the scaled parent may not have rendered yet
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      const n = obj.name;
      if (IGNORED_STATIC_PREFIXES.some((p) => n.startsWith(p))) return;

      box.setFromObject(obj);
      if (box.max.y < worldY(0.23) || box.min.y > worldY(2.4)) return;
      const hx = (box.max.x - box.min.x) * 0.5;
      const hy = (box.max.y - box.min.y) * 0.5;
      const hz = (box.max.z - box.min.z) * 0.5;
      if (hx < 0.15 || hy < 0.15 || hz < 0.15 || hx > 15 || hz > 15) return;

      boxes.push({
        x: (box.min.x + box.max.x) * 0.5,
        y: (box.min.y + box.max.y) * 0.5,
        z: (box.min.z + box.max.z) * 0.5,
        hx, hy, hz,
      });
    });
  }
  return boxes;
}

export type RayHit = {
  point: Vector3;
  normal: Vector3;
  distance: number;
};

/**
 * Modular real-time physics world backed by Rapier3D (WASM).
 * Uses a fixed 1/60s timestep with accumulator so physics and rendering stay synchronized.
 */
export class PhysicsWorld {
  private rapier!: typeof RAPIER;
  world!: RAPIER.World;
  private ready = false;
  private accum = 0;
  private readonly fixedDt = 1 / 60;
  private staticColliders: RAPIER.Collider[] = [];
  private terrainHandles = new Set<number>();
  private vehicleBodies: Map<string, { body: RAPIER.RigidBody; halfExtents: [number, number, number] }> = new Map();
  private boxBodies: Map<string, { body: RAPIER.RigidBody }> = new Map();

  async init() {
    if (this.ready) return;
    // Rapier is a large runtime dependency; load it only when the game starts
    // preparing physics, rather than evaluating it with the lightweight scene shell.
    const { default: runtime } = await import('@dimforge/rapier3d-compat');
    await runtime.init();
    this.rapier = runtime;
    this.world = new runtime.World({ x: 0, y: -9.81, z: 0 });
    this.ready = true;
  }

  get isReady(): boolean {
    return this.ready;
  }

  get R(): typeof RAPIER {
    return this.rapier;
  }

  /** Build ground plane + static world AABB colliders from city GLB roots. */
  buildStaticFromRoots(roots: Object3D[], groundY = 0.16) {
    this.buildStatic(colliderBoxes(roots), groundY);
  }

  /** The same from boxes measured earlier. */
  buildStatic(boxes: ColliderBox[], groundY = 0.16) {
    if (!this.ready) return;

    // Clear previous static colliders
    for (const c of this.staticColliders) {
      if (this.world.getCollider(c.handle)) this.world.removeCollider(c, false);
    }
    this.staticColliders = [];
    this.terrainHandles.clear();

    // One ground slab under each piece of land; the sea has none.
    for (const l of [...ALL_LAND, ...SHORE_SLABS]) {
      const groundDesc = this.rapier.ColliderDesc.cuboid((l.maxX - l.minX) / 2 + 1, 0.25, (l.maxZ - l.minZ) / 2 + 1)
        .setTranslation((l.minX + l.maxX) / 2, groundY - 0.25, (l.minZ + l.maxZ) / 2)
        .setFriction(0.9)
        .setRestitution(0.05);
      this.staticColliders.push(this.world.createCollider(groundDesc));
    }

    // Raised ground sits on the slabs, for ragdolls and foot rays.
    for (const m of MOUNDS) {
      const sheet = moundSurface(m, groundY);
      const desc = this.rapier.ColliderDesc.trimesh(
        new Float32Array(sheet.getAttribute('position').array),
        new Uint32Array(sheet.getIndex()!.array),
      ).setFriction(0.9).setRestitution(0.05);
      const collider = this.world.createCollider(desc);
      this.terrainHandles.add(collider.handle);
      this.staticColliders.push(collider);
      sheet.dispose();
    }

    this.staticColliders.push(...this.addColliders(boxes));
  }

  /** True for a mound's collider. Walkers follow `terrainHeight` instead of colliding with it. */
  isTerrain(handle: number): boolean {
    return this.terrainHandles.has(handle);
  }

  private buildingColliders: RAPIER.Collider[] = [];

  /** Replaces the colliders of buildings made in code; the city's own stay as they are. */
  setBuildingRoots(roots: Object3D[]) {
    if (!this.ready) return;
    for (const c of this.buildingColliders) {
      if (this.world.getCollider(c.handle)) this.world.removeCollider(c, false);
    }
    this.buildingColliders = this.addBoxColliders(roots);
  }

  private chunkColliders = new Map<string, RAPIER.Collider[]>();

  /** Adds the colliders of one streamed chunk; adding a chunk again replaces them. */
  addChunk(key: string, roots: Object3D[]) {
    if (!this.ready) return;
    this.removeChunk(key);
    this.chunkColliders.set(key, this.addBoxColliders(roots));
  }

  removeChunk(key: string) {
    for (const c of this.chunkColliders.get(key) ?? []) {
      if (this.world.getCollider(c.handle)) this.world.removeCollider(c, false);
    }
    this.chunkColliders.delete(key);
  }

  private addBoxColliders(roots: Object3D[]): RAPIER.Collider[] {
    return this.addColliders(colliderBoxes(roots));
  }

  private addColliders(boxes: ColliderBox[]): RAPIER.Collider[] {
    return boxes.map(({ x, y, z, hx, hy, hz }) => this.world.createCollider(
      this.rapier.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.75),
    ));
  }

  /** Register or update a moving kinematic vehicle collider so characters/ragdolls collide physically. */
  syncKinematicVehicle(id: string, x: number, y: number, z: number, yaw: number, halfExtents: [number, number, number] = [1.86, 1.05, 0.96]) {
    if (!this.ready) return;
    let entry = this.vehicleBodies.get(id);
    if (!entry) {
      const rbDesc = this.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
      const body = this.world.createRigidBody(rbDesc);
      const colDesc = this.rapier.ColliderDesc.cuboid(halfExtents[0], halfExtents[1], halfExtents[2])
        .setFriction(0.4)
        .setRestitution(0.3);
      this.world.createCollider(colDesc, body);
      entry = { body, halfExtents };
      this.vehicleBodies.set(id, entry);
    }
    const halfYaw = yaw * 0.5;
    entry.body.setNextKinematicTranslation({ x, y, z });
    entry.body.setNextKinematicRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) });
  }

  /** A moving kinematic box, such as a door leaf: made on first use, then moved to `box` each step. */
  syncKinematicBox(id: string, box: { x: number; y: number; z: number; yaw: number; halfExtents: [number, number, number] }) {
    if (!this.ready) return;
    let entry = this.boxBodies.get(id);
    if (!entry) {
      const body = this.world.createRigidBody(this.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(box.x, box.y, box.z));
      this.world.createCollider(this.rapier.ColliderDesc.cuboid(...box.halfExtents).setFriction(0.4), body);
      entry = { body };
      this.boxBodies.set(id, entry);
    }
    const halfYaw = box.yaw * 0.5;
    entry.body.setNextKinematicTranslation({ x: box.x, y: box.y, z: box.z });
    entry.body.setNextKinematicRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) });
  }

  castRay(origin: Vector3, dir: Vector3, maxToi: number, excludeColliderHandle?: number): RayHit | null {
    if (!this.ready) return null;
    const ray = new this.rapier.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxToi,
      true,
      undefined,
      undefined,
      excludeColliderHandle !== undefined ? this.world.getCollider(excludeColliderHandle) ?? undefined : undefined,
    );
    if (!hit) return null;
    const pt = ray.pointAt(hit.timeOfImpact);
    return {
      point: new Vector3(pt.x, pt.y, pt.z),
      normal: new Vector3(hit.normal.x, hit.normal.y, hit.normal.z),
      distance: hit.timeOfImpact,
    };
  }

  step(dt: number) {
    if (!this.ready) return;
    this.accum += Math.min(dt, 0.085);
    let substeps = 0;
    while (this.accum >= this.fixedDt && substeps < 5) {
      this.world.step();
      this.accum -= this.fixedDt;
      substeps++;
    }
  }

  dispose() {
    if (this.ready && this.world) {
      this.world.free();
      this.ready = false;
    }
    this.staticColliders = [];
    this.chunkColliders.clear();
    this.vehicleBodies.clear();
  }
}
