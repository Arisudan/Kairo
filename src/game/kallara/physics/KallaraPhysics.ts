import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';

/**
 * Kallara-isolated Rapier3D physics wrapper.
 * Selected over Jolt WASM because @dimforge/rapier3d-compat is already bundled
 * in KAIRO's dependencies, avoiding duplicate WASM payloads.
 */
export class KallaraPhysics {
  private rapier!: typeof RAPIER;
  world!: RAPIER.World;
  private ready = false;
  private accum = 0;
  private readonly fixedDt = 1 / 60;
  private colliders: Map<string, RAPIER.Collider> = new Map();
  lastStepMs = 0;

  async init(): Promise<void> {
    if (this.ready) return;
    await RAPIER.init({});
    this.rapier = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.ready = true;
  }

  get isReady(): boolean {
    return this.ready;
  }

  addStaticCylinder(id: string, x: number, y: number, z: number, halfHeight: number, radius: number): void {
    if (!this.ready) return;
    const desc = this.rapier.ColliderDesc.cylinder(halfHeight, radius)
      .setTranslation(x, y, z)
      .setFriction(0.8);
    const col = this.world.createCollider(desc);
    this.colliders.set(id, col);
  }

  addStaticSphere(id: string, x: number, y: number, z: number, radius: number): void {
    if (!this.ready) return;
    const desc = this.rapier.ColliderDesc.ball(radius)
      .setTranslation(x, y, z)
      .setFriction(0.9);
    const col = this.world.createCollider(desc);
    this.colliders.set(id, col);
  }

  addStaticBox(
    id: string, x: number, y: number, z: number, hx: number, hy: number, hz: number,
    rotation?: { x: number; y: number; z: number; w: number },
  ): void {
    if (!this.ready) return;
    const desc = this.rapier.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(x, y, z)
      .setFriction(0.9);
    if (rotation) desc.setRotation({ x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w });
    this.colliders.set(id, this.world.createCollider(desc));
  }

  hasCollider(id: string): boolean {
    return this.colliders.has(id);
  }

  get colliderCount(): number {
    return this.colliders.size;
  }

  removeCollider(id: string): void {
    if (!this.ready) return;
    const col = this.colliders.get(id);
    if (col && this.world.getCollider(col.handle)) {
      this.world.removeCollider(col, false);
    }
    this.colliders.delete(id);
  }

  /**
   * Pushes a standing body (a vertical circle of `radius`) out of static colliders.
   * `pos.y` is any height on the body; `footY` to `headY` is its vertical extent.
   * Terrain height is handled analytically by the callers.
   */
  resolveHorizontalPushout(pos: Vector3, radius = 0.42, footY = pos.y - 1.7, headY = footY + 1.8): void {
    if (!this.ready) return;
    this.colliders.forEach((col) => {
      const t = col.translation();
      if (Math.hypot(pos.x - t.x, pos.z - t.z) > 6) return;
      // Probe at the collider's own height, limited to the body's vertical range.
      const y = Math.max(footY + 0.05, Math.min(headY, t.y));
      const hit = col.projectPoint({ x: pos.x, y, z: pos.z }, false);
      if (!hit) return;
      let dx = pos.x - hit.point.x;
      let dz = pos.z - hit.point.z;
      let dist = Math.hypot(dx, dz);
      if (hit.isInside) {
        // Nearest surface may be the top or bottom; in that case leave from the side instead.
        if (dist < 1e-4) {
          dx = pos.x - t.x;
          dz = pos.z - t.z;
          dist = Math.hypot(dx, dz) || 1;
          pos.x += (dx / dist) * radius;
          pos.z += (dz / dist) * radius;
          return;
        }
        pos.x = hit.point.x - (dx / dist) * radius;
        pos.z = hit.point.z - (dz / dist) * radius;
        return;
      }
      // Outside: only push when the surface is beside the body, not above or below it.
      if (dist < radius && dist > 1e-4 && hit.point.y > footY + 0.04 && hit.point.y < headY + 0.04) {
        pos.x += (dx / dist) * (radius - dist);
        pos.z += (dz / dist) * (radius - dist);
      }
    });
  }

  /** True when a static collider lies between the two points. */
  segmentBlocked(a: Vector3, b: Vector3): boolean {
    if (!this.ready) return false;
    const dir = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const ray = new this.rapier.Ray({ x: a.x, y: a.y, z: a.z }, dir);
    for (const col of this.colliders.values()) {
      if (col.intersectsRay(ray, 1)) return true;
    }
    return false;
  }

  step(dt: number): void {
    if (!this.ready) return;
    const t0 = performance.now();
    this.accum = Math.min(this.accum + dt, 0.1);
    while (this.accum >= this.fixedDt) {
      this.world.step();
      this.accum -= this.fixedDt;
    }
    this.lastStepMs = performance.now() - t0;
  }

  dispose(): void {
    this.colliders.clear();
    if (this.ready && this.world) {
      this.world.free();
    }
    this.ready = false;
  }
}
