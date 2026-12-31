import RAPIER from '@dimforge/rapier3d-compat';
import type { Vector3 } from 'three';

/** Footprint of a static collider, kept beside Rapier for cheap character push-out and sight tests. */
interface Footprint {
  x: number;
  z: number;
  minY: number;
  maxY: number;
  /** Circle when set, otherwise an oriented box. */
  radius: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  bound: number;
}

const CELL = 8;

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
  private readonly colliders = new Map<string, RAPIER.Collider>();
  private readonly footprints = new Map<string, Footprint>();
  private readonly grid = new Map<string, Set<string>>();
  lastStepMs = 0;

  async init(): Promise<void> {
    if (this.ready) return;
    await RAPIER.init();
    this.rapier = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.ready = true;
  }

  get isReady(): boolean {
    return this.ready;
  }

  get colliderCount(): number {
    return this.colliders.size;
  }

  has(id: string): boolean {
    return this.colliders.has(id);
  }

  addStaticCylinder(id: string, x: number, y: number, z: number, halfHeight: number, radius: number): void {
    this.add(id, this.ready ? this.rapier.ColliderDesc.cylinder(halfHeight, radius) : null, y, {
      x, z, minY: y - halfHeight, maxY: y + halfHeight, radius, hx: 0, hz: 0, cos: 1, sin: 0, bound: radius,
    });
  }

  addStaticSphere(id: string, x: number, y: number, z: number, radius: number): void {
    this.add(id, this.ready ? this.rapier.ColliderDesc.ball(radius) : null, y, {
      x, z, minY: y - radius, maxY: y + radius, radius, hx: 0, hz: 0, cos: 1, sin: 0, bound: radius,
    });
  }

  addStaticBox(id: string, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0): void {
    const desc = this.ready
      ? this.rapier.ColliderDesc.cuboid(hx, hy, hz).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      : null;
    this.add(id, desc, y, {
      x, z, minY: y - hy, maxY: y + hy, radius: 0, hx, hz, cos: Math.cos(yaw), sin: Math.sin(yaw), bound: Math.hypot(hx, hz),
    });
  }

  private add(id: string, desc: RAPIER.ColliderDesc | null, y: number, f: Footprint): void {
    if (!desc) return;
    this.removeCollider(id);
    this.colliders.set(id, this.world.createCollider(desc.setTranslation(f.x, y, f.z).setFriction(0.9)));
    this.footprints.set(id, f);
    this.eachCell(f.x, f.z, f.bound, (key) => {
      let cell = this.grid.get(key);
      if (!cell) this.grid.set(key, (cell = new Set()));
      cell.add(id);
    });
  }

  removeCollider(id: string): void {
    const col = this.colliders.get(id);
    if (!this.ready || !col) return;
    this.world.removeCollider(col, false);
    this.colliders.delete(id);
    const f = this.footprints.get(id)!;
    this.footprints.delete(id);
    this.eachCell(f.x, f.z, f.bound, (key) => {
      const cell = this.grid.get(key);
      cell?.delete(id);
      if (cell && cell.size === 0) this.grid.delete(key);
    });
  }

  private eachCell(x: number, z: number, r: number, fn: (key: string) => void): void {
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) fn(`${cx},${cz}`);
    }
  }

  private near(x: number, z: number, r: number): Set<string> {
    const out = new Set<string>();
    this.eachCell(x, z, r, (key) => this.grid.get(key)?.forEach((id) => out.add(id)));
    return out;
  }

  /** Signed gap between a point and a footprint edge, with the outward direction. */
  private static gap(f: Footprint, x: number, z: number): { dist: number; nx: number; nz: number } {
    const dx = x - f.x;
    const dz = z - f.z;
    if (f.radius > 0) {
      const d = Math.hypot(dx, dz);
      return d > 1e-4 ? { dist: d - f.radius, nx: dx / d, nz: dz / d } : { dist: -f.radius, nx: 1, nz: 0 };
    }
    // World -> box space for a rotation of `yaw` about +Y.
    const lx = dx * f.cos - dz * f.sin;
    const lz = dx * f.sin + dz * f.cos;
    const ox = Math.abs(lx) - f.hx;
    const oz = Math.abs(lz) - f.hz;
    let nx = 0;
    let nz = 0;
    let dist: number;
    if (ox > 0 || oz > 0) {
      const ex = Math.max(ox, 0) * Math.sign(lx);
      const ez = Math.max(oz, 0) * Math.sign(lz);
      dist = Math.hypot(ex, ez);
      nx = ex / dist;
      nz = ez / dist;
    } else if (ox > oz) {
      dist = ox;
      nx = lx < 0 ? -1 : 1;
    } else {
      dist = oz;
      nz = lz < 0 ? -1 : 1;
    }
    return { dist, nx: nx * f.cos + nz * f.sin, nz: -nx * f.sin + nz * f.cos };
  }

  /** Moves an upright character out of any static collider it overlaps. Returns true if it was touching one. */
  resolveHorizontalPushout(pos: Vector3, radius: number, feetY: number, headY: number): boolean {
    let touched = false;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (const id of this.near(pos.x, pos.z, radius)) {
        const f = this.footprints.get(id)!;
        if (feetY >= f.maxY || headY <= f.minY) continue;
        const g = KallaraPhysics.gap(f, pos.x, pos.z);
        if (g.dist >= radius) continue;
        pos.x += g.nx * (radius - g.dist);
        pos.z += g.nz * (radius - g.dist);
        moved = touched = true;
      }
      if (!moved) break;
    }
    return touched;
  }

  overlapsCircle(x: number, z: number, radius: number): boolean {
    for (const id of this.near(x, z, radius)) {
      if (KallaraPhysics.gap(this.footprints.get(id)!, x, z).dist < radius) return true;
    }
    return false;
  }

  /** True when a static collider crosses the straight line at height `y`. */
  segmentBlocked(ax: number, az: number, bx: number, bz: number, y: number): boolean {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(len / 0.25);
    for (let i = 1; i < steps; i++) {
      const x = ax + ((bx - ax) * i) / steps;
      const z = az + ((bz - az) * i) / steps;
      const cell = this.grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
      if (!cell) continue;
      for (const id of cell) {
        const f = this.footprints.get(id)!;
        if (y > f.minY && y < f.maxY && KallaraPhysics.gap(f, x, z).dist < 0) return true;
      }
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
    this.footprints.clear();
    this.grid.clear();
    if (this.ready && this.world) this.world.free();
    this.ready = false;
  }
}
