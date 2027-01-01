/**
 * The signal posts and crossings. Every lamp is one instance of a single mesh, recoloured
 * only when its byte changes; there are no real lights.
 */
import {
  BoxGeometry, CylinderGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARTERIAL, HOSPITAL_CORNER } from '../../data/roadPlan.ts';
import { JUNCTIONS } from './junctions.ts';
import { crosswalk, groupOf, MODE, MODES, SIGNAL, STRIDE, WALK, type Heading, type Rect } from './signals.ts';

export type Post = { junction: number; heading: Heading; x: number; z: number; down: boolean };

/** Every crossing, with the junction it belongs to. */
export const CROSSINGS: (Rect & { junction: number })[] = JUNCTIONS.flatMap((j, junction) =>
  j.approaches.map((heading) => ({ ...crosswalk(j, heading), junction })));

/** A post on the near kerb, to the driver's left, at each stop line. */
/** Posts whose usual corner is paved: a turning area or a side stub. */
const OFF_THE_PAVING: Record<string, [number, number]> = {
  'hospital_corner south': [HOSPITAL_CORNER.maxX + 0.6, HOSPITAL_CORNER.minZ - 5],
  'hospital_corner east': [HOSPITAL_CORNER.minX - 5, HOSPITAL_CORNER.minZ - 0.45],
  'port north': [96.9, -31.4],
};

export const POSTS: Post[] = JUNCTIONS.flatMap(({ box }, junction) => JUNCTIONS[junction].approaches.map((heading) => {
  const back = 3.2;
  const kerb = 0.45;
  const [x, z] = heading === 'west' ? [box.maxX + back, box.maxZ + kerb]
    : heading === 'east' ? [box.minX - back, box.minZ - kerb]
      : heading === 'south' ? [box.maxX + kerb, box.minZ - back]
        : [box.minX - kerb, box.maxZ + back];
  const [px, pz] = OFF_THE_PAVING[`${JUNCTIONS[junction].id} ${heading}`] ?? [x, z];
  return { junction, heading, x: px, z: pz, down: false };
}));

/** Towards the drivers who must read it. */
const FACING: Record<Heading, number> = { west: Math.PI / 2, east: -Math.PI / 2, south: Math.PI, north: 0 };
const LAMPS = [SIGNAL.RED, SIGNAL.YELLOW, SIGNAL.GREEN] as const;
const LIT = [new Color(0xff3b30), new Color(0xffc53d), new Color(0x34e05c)];
const DARK = [new Color(0x40110e), new Color(0x403110), new Color(0x0e3a18)];
const WALK_ON = new Color(0x8dffa8);
/** Lamps on each post, and their heights: red above yellow above green. */
const PER_POST = 5;
const LAMP_HEIGHTS = [4.78, 4.4, 4.02];
/** How far out over the road the two heads on a mast hang: over the middle of each lane. */
const OVERHEAD = [ARTERIAL.half + 0.45 - ARTERIAL.outer, ARTERIAL.half + 0.45 - ARTERIAL.inner];
/** True for an approach along a divided road. */
const isDivided = (box: Rect, heading: Heading) =>
  Math.abs((heading === 'east' || heading === 'west' ? box.maxZ - box.minZ : box.maxX - box.minX) - 2 * ARTERIAL.half) < 0.01
  // The way in from the hospital's car park is not divided.
  && !(heading === 'north' && box === HOSPITAL_CORNER);

export class SignalLights {
  readonly group = new Group();
  /** This world's posts, with the ones that have been knocked over. */
  readonly posts = POSTS.map((p) => ({ ...p }));
  private readonly poles: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly masts: InstancedMesh;
  /** Which posts reach over a divided road, by index: their mast and their two extra heads. */
  private readonly over = new Map<number, number>();
  private readonly lamps: InstancedMesh;
  private readonly shown = new Uint8Array(JUNCTIONS.length * STRIDE).fill(255);

  constructor() {
    this.group.name = 'TrafficSignals';
    const dark = new MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.7 });
    const n = this.posts.length;
    this.posts.forEach((p, i) => {
      if (isDivided(JUNCTIONS[p.junction]!.box, p.heading)) this.over.set(i, this.over.size);
    });
    const masts = this.over.size;
    this.poles = new InstancedMesh(new CylinderGeometry(0.09, 0.12, 4, 8).translate(0, 2, 0), dark, n);
    // A taller pole with an arm out over both lanes.
    this.masts = new InstancedMesh(mergeGeometries([
      new CylinderGeometry(0.1, 0.12, 2.6, 8).translate(0, 5.1, 0), new BoxGeometry(6.7, 0.13, 0.13).translate(3.3, 6.25, 0),
    ]), dark, masts);
    this.heads = new InstancedMesh(new BoxGeometry(0.42, 1.2, 0.3).translate(0, 4.4, 0), dark, n + masts * 2);
    // On each post three vehicle lamps, and a stop and a walk lamp facing across the road; three more on each head overhead.
    this.lamps = new InstancedMesh(new SphereGeometry(0.13, 8, 6), new MeshBasicMaterial({ toneMapped: false }), n * PER_POST + masts * 6);
    this.posts.forEach((_, i) => this.place(i));
    this.poles.castShadow = true;
    this.masts.castShadow = true;
    for (const mesh of [this.poles, this.masts, this.heads, this.lamps]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    // Zebra stripes and stop lines.
    const paint = new MeshStandardMaterial({ color: 0xf0e9d6, roughness: 0.7 });
    const stripes: Matrix4[] = [];
    const strip = (minX: number, maxX: number, minZ: number, maxZ: number) => stripes.push(new Matrix4().compose(
      new Vector3((minX + maxX) / 2, 0.198, (minZ + maxZ) / 2), new Quaternion(), new Vector3(maxX - minX, 1, maxZ - minZ)));
    for (const { junction, heading } of this.posts) {
      const c = crosswalk(JUNCTIONS[junction], heading);
      const along = heading === 'east' || heading === 'west';
      for (let at = 0.3; at + 0.45 <= (along ? c.maxZ - c.minZ : c.maxX - c.minX); at += 0.9) {
        if (along) strip(c.minX, c.maxX, c.minZ + at, c.minZ + at + 0.45);
        else strip(c.minX + at, c.minX + at + 0.45, c.minZ, c.maxZ);
      }
      // The stop line covers only the side of the road that drivers arrive on, up to the median.
      const divide = isDivided(JUNCTIONS[junction]!.box, heading) ? ARTERIAL.median : 0;
      const midX = (c.minX + c.maxX) / 2;
      const midZ = (c.minZ + c.maxZ) / 2;
      if (heading === 'west') strip(c.maxX + 0.6, c.maxX + 0.9, midZ + divide, c.maxZ);
      if (heading === 'east') strip(c.minX - 0.9, c.minX - 0.6, c.minZ, midZ - divide);
      if (heading === 'south') strip(midX + divide, c.maxX, c.minZ - 0.9, c.minZ - 0.6);
      if (heading === 'north') strip(c.minX, midX - divide, c.maxZ + 0.6, c.maxZ + 0.9);
    }
    const marks = new InstancedMesh(new BoxGeometry(1, 0.008, 1), paint, stripes.length);
    stripes.forEach((m, i) => marks.setMatrixAt(i, m));
    marks.receiveShadow = true;
    marks.frustumCulled = false;
    this.group.add(marks);
  }

  private place(i: number) {
    const post = this.posts[i];
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), FACING[post.heading]);
    // A post that has been hit leans right over.
    if (post.down) turn.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.35));
    const stand = new Matrix4().compose(new Vector3(post.x, 0.16, post.z), turn, new Vector3(1, 1, 1));
    this.poles.setMatrixAt(i, stand);
    this.heads.setMatrixAt(i, stand);
    [...LAMP_HEIGHTS.map((y) => [0, y, 0.17]), [0.16, 2.85, 0], [0.16, 2.5, 0]].forEach(([x, y, z], lamp) => {
      this.lamps.setMatrixAt(i * PER_POST + lamp, new Matrix4().makeTranslation(x!, y!, z!).premultiply(stand));
    });
    const mast = this.over.get(i);
    if (mast !== undefined) {
      this.masts.setMatrixAt(mast, stand);
      OVERHEAD.forEach((across, k) => {
        const head = new Matrix4().makeTranslation(across, 1.2, 0).premultiply(stand);
        this.heads.setMatrixAt(this.posts.length + mast * 2 + k, head);
        LAMP_HEIGHTS.forEach((y, lamp) => this.lamps.setMatrixAt(this.overhead(mast, k, lamp), new Matrix4().makeTranslation(0, y, 0.17).premultiply(head)));
      });
      this.masts.instanceMatrix.needsUpdate = true;
    }
    this.poles.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true;
  }

  private overhead(mast: number, head: number, lamp: number) {
    return this.posts.length * PER_POST + (mast * 2 + head) * 3 + lamp;
  }

  update(state: Uint8Array) {
    let changed = false;
    for (let j = 0; j < JUNCTIONS.length; j++) {
      const base = j * STRIDE;
      if (this.shown[base] === state[base] && this.shown[base + 1] === state[base + 1] && this.shown[base + 2] === state[base + 2]) continue;
      for (let i = 0; i < this.posts.length; i++) {
        const post = this.posts[i];
        if (post.junction !== j) continue;
        const signal = state[base + groupOf(post.heading)];
        const mast = this.over.get(i);
        for (let k = 0; k < 3; k++) {
          const color = signal === LAMPS[k] ? LIT[k]! : DARK[k]!;
          this.lamps.setColorAt(i * PER_POST + k, color);
          if (mast !== undefined) for (const head of [0, 1]) this.lamps.setColorAt(this.overhead(mast, head, k), color);
        }
        const walk = state[base + WALK];
        this.lamps.setColorAt(i * PER_POST + 3, walk === SIGNAL.RED ? LIT[0]! : DARK[0]!);
        this.lamps.setColorAt(i * PER_POST + 4, walk === SIGNAL.WALK ? WALK_ON : DARK[2]!);
      }
      this.shown.set(state.subarray(base, base + STRIDE), base);
      changed = true;
    }
    if (changed && this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }

  /** Knocks over a post the vehicle has hit, and returns its junction. */
  hit(x: number, z: number): number | null {
    for (let i = 0; i < this.posts.length; i++) {
      const post = this.posts[i];
      if (post.down || Math.hypot(x - post.x, z - post.z) > 1.4) continue;
      post.down = true;
      this.place(i);
      return post.junction;
    }
    return null;
  }

  /** True when one of a junction's posts has been knocked over. */
  broken(junction: number) {
    return this.posts.some((p) => p.junction === junction && p.down);
  }

  /** True when a post's junction is running a fault. */
  static faulted(state: Uint8Array, junction: number) {
    return state[junction * STRIDE + MODE] === MODES.FAULT;
  }
}
