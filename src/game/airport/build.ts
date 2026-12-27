/**
 * Puts geometry together by material: everything added to a `Parts` with the same material comes
 * out as one mesh, so a whole hall costs a handful of draw calls. Vertices are written straight
 * into arrays, which is many times quicker than making and merging three.js geometries.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, type Material } from 'three';

/** A material, and the colour to give its vertices. */
export type Look = { material: Material; color?: number };
export type P3 = readonly [x: number, y: number, z: number];

const tint = new Color();
const WHITE = 0xffffff;

class Buffer {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly color: number[] = [];
}

const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export class Parts {
  private readonly buffers = new Map<Material, Buffer>();
  private origin: P3 = [0, 0, 0];
  private turn = 0;

  /** Everything added from here on is turned by `yaw` and moved to this place. */
  place(x = 0, y = 0, z = 0, yaw = 0) {
    this.origin = [x, y, z];
    this.turn = yaw;
    return this;
  }

  private vertex({ material, color = WHITE }: Look, p: P3, n: P3, uv?: readonly [number, number]) {
    let buffer = this.buffers.get(material);
    if (!buffer) this.buffers.set(material, (buffer = new Buffer()));
    const cos = Math.cos(this.turn);
    const sin = Math.sin(this.turn);
    const x = p[0] * cos + p[2] * sin + this.origin[0];
    const y = p[1] + this.origin[1];
    const z = -p[0] * sin + p[2] * cos + this.origin[2];
    buffer.position.push(x, y, z);
    buffer.normal.push(n[0] * cos + n[2] * sin, n[1], -n[0] * sin + n[2] * cos);
    if (uv) buffer.uv.push(uv[0], uv[1]);
    else {
      // From the place itself, along whichever way the face looks, so every tile is true to size.
      const metres = (material.userData.metres as number | undefined) ?? 4;
      const [ax, ay, az] = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
      buffer.uv.push((ax > az && ax > ay ? z : x) / metres, (ay >= ax && ay >= az ? z : y) / metres);
    }
    tint.setHex(color);
    buffer.color.push(tint.r, tint.g, tint.b);
  }

  /** Corners anticlockwise from the front. `normals` rounds the face off; `uvs` go with the corners. */
  quad(look: Look, a: P3, b: P3, c: P3, d: P3, uvs?: readonly (readonly [number, number])[], normals?: readonly P3[]) {
    const flat = unit(cross(minus(c, a), minus(d, b)));
    const corners = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vertex(look, corners[i]!, normals?.[i] ?? flat, uvs?.[i]);
  }

  box(look: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.quad(look, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    this.quad(look, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    this.quad(look, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    this.quad(look, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    this.quad(look, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    this.quad(look, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }

  /** A level rectangle, seen from above. */
  flat(look: Look, x0: number, x1: number, z0: number, z1: number, y: number, uvs?: readonly (readonly [number, number])[]) {
    this.quad(look, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], uvs);
  }

  /** A painted line on the ground from one point to another. */
  line(look: Look, x0: number, z0: number, x1: number, z1: number, width: number, y: number) {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1;
    const [dx, dz] = [(-(z1 - z0) / l) * (width / 2), ((x1 - x0) / l) * (width / 2)];
    this.quad(look, [x0 - dx, y, z0 - dz], [x0 + dx, y, z0 + dz], [x1 + dx, y, z1 + dz], [x1 - dx, y, z1 - dz]);
  }

  /** A line through several points. */
  path(look: Look, points: readonly (readonly [number, number])[], width: number, y: number) {
    points.slice(1).forEach(([x, z], i) => this.line(look, points[i]![0], points[i]![1], x, z, width, y));
  }

  /** A four-sided bar from `a` to `b`: `wa` by `ha` at one end and `wb` by `hb` at the other. */
  strut(look: Look, a: P3, b: P3, wa: number, ha: number, wb = wa, hb = ha) {
    const along = unit(minus(b, a));
    const side = unit(cross(along, Math.abs(along[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]));
    const up = cross(side, along);
    const ring = (at: P3, w: number, h: number) =>
      ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]): P3 =>
        [0, 1, 2].map((i) => at[i]! + (side[i]! * s * w) / 2 + (up[i]! * t * h) / 2) as unknown as P3);
    const from = ring(a, wa, ha);
    const to = ring(b, wb, hb);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(look, from[j]!, from[i]!, to[i]!, to[j]!);
    }
    this.quad(look, from[0]!, from[1]!, from[2]!, from[3]!);
    this.quad(look, to[3]!, to[2]!, to[1]!, to[0]!);
  }

  /** A turned shape round an upright axis: `profile` is `[radius, height]` from the bottom up. */
  lathe(look: Look, x: number, z: number, profile: readonly (readonly [number, number])[], sides = 16) {
    for (let k = 1; k < profile.length; k++) {
      const [r0, y0] = profile[k - 1]!;
      const [r1, y1] = profile[k]!;
      const slope = Math.atan2(r0 - r1, y1 - y0);
      const n = (a: number): P3 => [Math.cos(a) * Math.cos(slope), Math.sin(slope), Math.sin(a) * Math.cos(slope)];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const b = ((i + 1) / sides) * Math.PI * 2;
        this.quad(
          look,
          [x + r0 * Math.cos(b), y0, z + r0 * Math.sin(b)], [x + r0 * Math.cos(a), y0, z + r0 * Math.sin(a)],
          [x + r1 * Math.cos(a), y1, z + r1 * Math.sin(a)], [x + r1 * Math.cos(b), y1, z + r1 * Math.sin(b)],
          undefined, [n(b), n(a), n(a), n(b)],
        );
      }
    }
  }

  /** An upright post, closed at the top. */
  post(look: Look, x: number, z: number, y0: number, y1: number, radius: number, sides = 10) {
    this.lathe(look, x, z, [[radius, y0], [radius, y1], [0.001, y1]], sides);
  }

  /** A wheel or roller lying across x, centred at `x`. */
  wheel(look: Look, x: number, y: number, z: number, radius: number, width: number, sides = 12) {
    const at = (a: number): P3 => [0, y + Math.cos(a) * radius, z + Math.sin(a) * radius];
    for (let i = 0; i < sides; i++) {
      const p = at((i / sides) * Math.PI * 2);
      const q = at(((i + 1) / sides) * Math.PI * 2);
      const [x0, x1] = [x - width / 2, x + width / 2];
      this.quad(look, [x0, q[1], q[2]], [x1, q[1], q[2]], [x1, p[1], p[2]], [x0, p[1], p[2]]);
      this.quad(look, [x1, y, z], [x1, y, z], [x1, p[1], p[2]], [x1, q[1], q[2]], undefined, Array(4).fill([1, 0, 0]));
      this.quad(look, [x0, y, z], [x0, y, z], [x0, q[1], q[2]], [x0, p[1], p[2]], undefined, Array(4).fill([-1, 0, 0]));
    }
  }

  /** A curved sheet through a grid of points, smooth across it. `flip` turns it over. */
  sheet(look: Look, rows: readonly (readonly P3[])[], flip = false) {
    const last = rows.length - 1;
    const wide = rows[0]!.length - 1;
    const normals = rows.map((row, i) => row.map((_, j): P3 => {
      const n = unit(cross(
        minus(rows[Math.min(last, i + 1)]![j]!, rows[Math.max(0, i - 1)]![j]!),
        minus(row[Math.min(wide, j + 1)]!, row[Math.max(0, j - 1)]!),
      ));
      return flip ? [-n[0], -n[1], -n[2]] : n;
    }));
    for (let i = 0; i < last; i++) for (let j = 0; j < wide; j++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as [number, number][];
      if (flip) c.reverse();
      const [p, q, r, s] = c.map(([a, b]) => rows[a]![b]!) as [P3, P3, P3, P3];
      this.quad(look, p, q, r, s, undefined, c.map(([a, b]) => normals[a]![b]!));
    }
  }

  /** One mesh for each material. Only those marked `casts` are drawn again for the shadows. */
  build(to: Group, name = '') {
    for (const [material, buffer] of this.buffers) {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(buffer.position, 3));
      geometry.setAttribute('normal', new Float32BufferAttribute(buffer.normal, 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(buffer.uv, 2));
      if ((material as { vertexColors?: boolean }).vertexColors) geometry.setAttribute('color', new Float32BufferAttribute(buffer.color, 3));
      const mesh = new Mesh(geometry, material);
      mesh.name = `${name}${material.name}`;
      mesh.castShadow = !!material.userData.casts;
      mesh.receiveShadow = !material.transparent;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = (material.userData.order as number | undefined) ?? 0;
      to.add(mesh);
    }
    this.buffers.clear();
    return to;
  }
}

/** Seeded, so every visit and both sides of a comparison get the same wear. */
export function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
