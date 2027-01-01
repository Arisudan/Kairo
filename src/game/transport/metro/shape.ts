/**
 * Builds coloured geometry straight into arrays, so that a train or a stretch of viaduct is one
 * mesh with its colours on its corners and not hundreds of small ones.
 */
import { BufferGeometry, Color, Float32BufferAttribute, type Matrix4, Vector3 } from 'three';

export type P3 = readonly [x: number, y: number, z: number];

/** Each colour as the renderer wants it: a line of track asks for the same few many thousand times. */
const tints = new Map<number, Color>();
function tintOf(hex: number): Color {
  let made = tints.get(hex);
  if (!made) tints.set(hex, (made = new Color(hex)));
  return made;
}

export class Shape {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tint: number[] = [];

  get empty() {
    return this.position.length === 0;
  }

  private corner(p: P3, x: number, y: number, z: number, tint: Color) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(x, y, z);
    this.tint.push(tint.r, tint.g, tint.b);
  }

  tri(hex: number, a: P3, b: P3, c: P3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const d = Math.sqrt(x * x + y * y + z * z);
    if (d < 1e-9) return;
    const tint = tintOf(hex);
    this.corner(a, x / d, y / d, z / d, tint);
    this.corner(b, x / d, y / d, z / d, tint);
    this.corner(c, x / d, y / d, z / d, tint);
  }

  /** Four corners, anticlockwise from outside; `normals` rounds the surface off. */
  quad(hex: number, a: P3, b: P3, c: P3, d: P3, normals?: readonly [P3, P3, P3, P3]) {
    if (!normals) {
      this.tri(hex, a, b, c);
      this.tri(hex, a, c, d);
      return;
    }
    const tint = tintOf(hex);
    for (const [p, n] of [[a, normals[0]], [b, normals[1]], [c, normals[2]], [a, normals[0]], [c, normals[2]], [d, normals[3]]] as const) this.corner(p, n[0], n[1], n[2], tint);
  }

  /** A box from the spans it covers. */
  span(hex: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const v = (x: number, y: number, z: number): P3 => [x, y, z];
    this.quad(hex, v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1));
    this.quad(hex, v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0));
    this.quad(hex, v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1));
    this.quad(hex, v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0));
    this.quad(hex, v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0));
    this.quad(hex, v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1));
  }

  /** A straight bar between two points, `wide` across and `deep` the other way. */
  bar(hex: number, from: P3, to: P3, wide: number, deep = wide, sides = 4) {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const way = b.clone().sub(a);
    if (way.lengthSq() < 1e-8) return;
    way.normalize();
    const over = Math.abs(way.y) > 0.98 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const right = over.clone().cross(way).normalize();
    const up = way.clone().cross(right);
    const ring = (at: Vector3): P3[] => Array.from({ length: sides }, (_, i) => {
      const turn = ((i + 0.5) / sides) * Math.PI * 2;
      const grow = 1 / Math.cos(Math.PI / sides) / 2;
      const p = at.clone().addScaledVector(right, Math.cos(turn) * wide * grow).addScaledVector(up, Math.sin(turn) * deep * grow);
      return [p.x, p.y, p.z];
    });
    const near = ring(a);
    const far = ring(b);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.quad(hex, near[i]!, near[j]!, far[j]!, far[i]!);
    }
    for (let i = 1; i < sides - 1; i++) {
      this.tri(hex, near[0]!, near[i + 1]!, near[i]!);
      this.tri(hex, far[0]!, far[i]!, far[i + 1]!);
    }
  }

  /** A disc-ended drum lying along x, as a wheel does. */
  wheel(hex: number, x0: number, x1: number, y: number, z: number, r: number, sides = 14) {
    this.bar(hex, [x0, y, z], [x1, y, z], r * 2 * Math.cos(Math.PI / sides), r * 2 * Math.cos(Math.PI / sides), sides);
  }

  /** Adds this shape, placed by `at`, to another. */
  into(to: Shape, at: Matrix4) {
    const p = new Vector3();
    for (let i = 0; i < this.position.length; i += 3) {
      p.fromArray(this.position, i).applyMatrix4(at);
      to.position.push(p.x, p.y, p.z);
      p.fromArray(this.normal, i).transformDirection(at);
      to.normal.push(p.x, p.y, p.z);
      to.tint.push(this.tint[i]!, this.tint[i + 1]!, this.tint[i + 2]!);
    }
  }

  build(): BufferGeometry {
    const made = new BufferGeometry();
    made.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    made.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    made.setAttribute('color', new Float32BufferAttribute(this.tint, 3));
    return made;
  }
}
