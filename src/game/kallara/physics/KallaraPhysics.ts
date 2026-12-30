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

  addStaticBox(id: string, x: number, y: number, z: number, hx: number, hy: number, hz: number): void {
    if (!this.ready) return;
    const desc = this.rapier.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(x, y, z)
      .setFriction(0.9);
    const col = this.world.createCollider(desc);
    this.colliders.set(id, col);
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
   * Resolves horizontal circle-vs-static-collider pushout for smooth
   * first-person movement without snagging on heightfield seams.
   */
  resolveHorizontalPushout(pos: Vector3, playerRadius = 0.42): void {
    if (!this.ready) return;
    this.colliders.forEach((col) => {
      const t = col.translation();
      const dx = pos.x - t.x;
      const dz = pos.z - t.z;
      const distSq = dx * dx + dz * dz;
      const minR = playerRadius + 0.55;
      if (distSq < minR * minR && distSq > 0.0001 && Math.abs(pos.y - t.y) < 2.8) {
        const dist = Math.sqrt(distSq);
        const push = minR - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    });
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
