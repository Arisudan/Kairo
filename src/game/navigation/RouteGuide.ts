import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';

export interface Spot {
  x: number;
  z: number;
}

/** Width of the ribbon on the ground, in metres. */
const WIDTH = 0.7;
/** Lifted just above the ground so it is not hidden by it. */
const LIFT = 0.2;
/** How far ahead of the explorer the turn arrow sits. */
const AHEAD = 3;
/** A point the explorer comes within this distance of is passed. */
const REACHED = 2;

/**
 * A ribbon on the ground along a walking route, shortened as the explorer walks, with an arrow a
 * few metres ahead that points at the next turn.
 */
export class RouteGuide {
  readonly group = new Group();
  private readonly ribbon: Mesh;
  private readonly arrow: Mesh;
  private points: Spot[] = [];
  private start = 0;

  constructor() {
    this.ribbon = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: 0xffd23d, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide }));
    const tip = new BufferGeometry();
    tip.setAttribute('position', new Float32BufferAttribute([0, 0, 1.2, 0.9, 0, -0.8, -0.9, 0, -0.8], 3));
    this.arrow = new Mesh(tip, new MeshBasicMaterial({ color: 0xffd23d, transparent: true, opacity: 0.9, depthWrite: false, side: DoubleSide }));
    this.group.add(this.ribbon, this.arrow);
    this.group.visible = false;
  }

  /** Starts guiding along `points`, in walking order. */
  set(points: Spot[]) {
    this.points = points;
    this.start = 0;
    const segments = Math.max(0, points.length - 1);
    const position: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < segments; i++) {
      const a = points[i];
      const b = points[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const px = (-(b.z - a.z) / len) * (WIDTH / 2);
      const pz = ((b.x - a.x) / len) * (WIDTH / 2);
      const base = position.length / 3;
      position.push(a.x + px, LIFT, a.z + pz, a.x - px, LIFT, a.z - pz, b.x + px, LIFT, b.z + pz, b.x - px, LIFT, b.z - pz);
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    this.ribbon.geometry.dispose();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    this.ribbon.geometry = geometry;
    this.group.visible = segments > 0;
  }

  clear() {
    this.set([]);
  }

  /** Moves the guide on as the explorer walks. Returns the next spot to walk to, or null once arrived. */
  update(player: Spot): Spot | null {
    const last = this.points.length - 1;
    if (last < 1) {
      this.group.visible = false;
      return null;
    }
    while (this.start < last) {
      const ahead = this.points[this.start + 1];
      if (Math.hypot(player.x - ahead.x, player.z - ahead.z) >= REACHED) break;
      this.start++;
    }
    if (this.start >= last) {
      this.group.visible = false;
      return null;
    }
    this.ribbon.geometry.setDrawRange(this.start * 6, (last - this.start) * 6);
    const next = this.points[this.start + 1];
    const dx = next.x - player.x;
    const dz = next.z - player.z;
    const len = Math.hypot(dx, dz) || 1;
    this.arrow.position.set(player.x + (dx / len) * AHEAD, LIFT + 0.03, player.z + (dz / len) * AHEAD);
    this.arrow.rotation.y = Math.atan2(dx, dz);
    this.group.visible = true;
    return next;
  }
}
