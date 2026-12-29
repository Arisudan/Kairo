/**
 * The townspeople on screen: asks the simulation (a worker, or here if there is none) for
 * their places and draws them all with a few instanced meshes, plus what they sit and work at.
 */
import {
  BoxGeometry, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  Quaternion, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SMART_OBJECTS, ZONES } from '../../data/crowdPlan.ts';
import { CrowdRigs, type RigBundle } from './CrowdRigs.ts';
import type { NPCArchetypeId } from '../characters/CharacterAssetRegistry.ts';
import { ANIM, CrowdSim, STRIDE, type CrowdInput, type Grid } from './CrowdSim.ts';
import { STEP, type ToCrowd } from './crowdWorker.ts';

const COUNT = ZONES.reduce((sum, z) => sum + z.count, 0);
/** Within this of the camera's subject people have limbs; beyond it, one plain shape; beyond the last, nothing. */
const NEAR = 55;
const FAR = 220;
const GROUND = 0.17;

const SHIRTS = [0x3b729c, 0xd96b43, 0x5f8f4e, 0x8a5a9c, 0xc4452f, 0x2c6e7a, 0xe6b832, 0x55606a];
const TROUSERS = [0x2b2f33, 0x3f4a5a, 0x5a4330, 0x23324a];
const SKINS = [0xc98d6b, 0x8d5a3b, 0xe0ac8a, 0x6f4a32];
/** Overalls by trade: commuter and tourist wear their own, shopkeepers aprons, crews hi-vis. */
const UNIFORM = [null, 0xf0e9d6, 0xf28c28, null];

const limb = (w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(0, -h / 2, 0);

/** Part, its geometry and where it hangs from, as metres above the feet and to the side. */
const PARTS = [
  { geometry: new BoxGeometry(0.46, 0.62, 0.28).translate(0, 0.31, 0), y: 0.82, x: 0, paint: 'shirt' },
  { geometry: new SphereGeometry(0.17, 8, 6).translate(0, 0.17, 0), y: 1.47, x: 0, paint: 'skin' },
  { geometry: limb(0.17, 0.82, 0.19), y: 0.83, x: -0.12, paint: 'trousers' },
  { geometry: limb(0.17, 0.82, 0.19), y: 0.83, x: 0.12, paint: 'trousers' },
  { geometry: limb(0.12, 0.62, 0.13), y: 1.4, x: -0.31, paint: 'shirt' },
  { geometry: limb(0.12, 0.62, 0.13), y: 1.4, x: 0.31, paint: 'shirt' },
] as const;

/** Swing of each limb, forwards positive, and how far the body drops. */
function pose(anim: number, t: number, out: { legs: [number, number]; arms: [number, number]; drop: number; lean: number }) {
  const swing = Math.sin(t * (anim === ANIM.RUN ? 12 : 7.5));
  out.drop = 0;
  out.lean = 0;
  out.legs[0] = out.legs[1] = out.arms[0] = out.arms[1] = 0;
  if (anim === ANIM.WALK || anim === ANIM.RUN) {
    const reach = anim === ANIM.RUN ? 0.9 : 0.55;
    out.legs[0] = swing * reach;
    out.legs[1] = -swing * reach;
    out.arms[0] = -swing * reach * 0.8;
    out.arms[1] = swing * reach * 0.8;
    out.lean = anim === ANIM.RUN ? 0.2 : 0;
  } else if (anim === ANIM.SIT) {
    out.legs[0] = out.legs[1] = 1.45;
    out.arms[0] = out.arms[1] = 0.35;
    out.drop = 0.32;
  } else if (anim === ANIM.SWEEP) {
    out.arms[0] = 0.8 + Math.sin(t * 3) * 0.35;
    out.arms[1] = 0.8 + Math.sin(t * 3) * 0.35;
    out.lean = 0.25;
  } else if (anim === ANIM.WELD) {
    out.arms[0] = out.arms[1] = 1.2 + Math.sin(t * 17) * 0.05;
    out.legs[0] = out.legs[1] = 0.9;
    out.drop = 0.3;
    out.lean = 0.35;
  } else if (anim === ANIM.VEND) {
    out.arms[0] = 0.9 + Math.sin(t * 2.2) * 0.4;
    out.arms[1] = 0.6;
  } else if (anim === ANIM.TYPE) {
    out.legs[0] = out.legs[1] = 1.45;
    out.drop = 0.32;
    out.arms[0] = 1.1 + Math.sin(t * 11) * 0.08;
    out.arms[1] = 1.1 - Math.sin(t * 11) * 0.08;
  } else if (anim === ANIM.CARRY) {
    out.arms[0] = out.arms[1] = 1.0;
    out.lean = Math.max(0, Math.sin(t * 1.3)) * 0.5;
  } else if (anim === ANIM.WAVE) out.arms[1] = 2.6 + Math.sin(t * 9) * 0.3;
}

/** What stands at each kind of place, in its user's own frame: facing +Z. */
function furniture() {
  const lists = new Map<number, BufferGeometry[]>();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const put = (at: Matrix4, colour: number, w: number, h: number, d: number, x: number, y: number, z: number) => {
    let list = lists.get(colour);
    if (!list) lists.set(colour, (list = []));
    list.push(new BoxGeometry(w, h, d).translate(x, y, z).applyMatrix4(at));
  };
  return {
    add(kind: string, x: number, z: number, yaw: number) {
      const at = new Matrix4().compose(new Vector3(x, GROUND, z), q.setFromAxisAngle(up, yaw), new Vector3(1, 1, 1));
      if (kind === 'bench') {
        put(at, 0x8a5a3c, 1.5, 0.08, 0.5, 0, 0.45, -0.1);
        put(at, 0x8a5a3c, 1.5, 0.45, 0.07, 0, 0.8, -0.36);
        for (const s of [-0.65, 0.65]) put(at, 0x33373d, 0.08, 0.45, 0.45, s, 0.22, -0.1);
      } else if (kind === 'stall') {
        put(at, 0x8a5a3c, 1.9, 0.95, 0.6, 0, 0.47, 0.65);
        for (const s of [-0.9, 0.9]) put(at, 0x33373d, 0.07, 2.3, 0.07, s, 1.15, 0.65);
        put(at, 0xc4452f, 2.1, 0.1, 1.2, 0, 2.3, 0.5);
        for (let i = 0; i < 4; i++) put(at, [0xe6b832, 0x5f8f4e, 0xd96b43, 0xf0e9d6][i]!, 0.3, 0.22, 0.3, -0.6 + i * 0.4, 1.06, 0.65);
      } else if (kind === 'desk') {
        put(at, 0xd8cfc0, 1.2, 0.07, 0.6, 0, 0.75, 0.55);
        for (const s of [-0.52, 0.52]) put(at, 0x55606a, 0.07, 0.75, 0.55, s, 0.37, 0.55);
        put(at, 0x23262a, 0.55, 0.36, 0.05, 0, 1.0, 0.68);
        put(at, 0x55606a, 0.5, 0.45, 0.5, 0, 0.23, -0.05);
      } else if (kind === 'counter') {
        put(at, 0x2c6e7a, 1.1, 1.05, 0.5, 0, 0.52, 0.6);
        put(at, 0xf0e9d6, 1.2, 0.06, 0.6, 0, 1.08, 0.6);
      } else if (kind === 'crates') {
        put(at, 0xb07a45, 0.8, 0.8, 0.8, 0.15, 0.4, 0.85);
        put(at, 0x9b6a3b, 0.6, 0.6, 0.6, -0.55, 0.3, 0.8);
        put(at, 0xc48a52, 0.55, 0.55, 0.55, 0.1, 1.08, 0.85);
      } else if (kind === 'weld') {
        put(at, 0x55595e, 1.2, 0.5, 0.6, 0, 0.25, 0.7);
        put(at, 0x6fd6ff, 0.09, 0.09, 0.09, 0.1, 0.56, 0.55);
        put(at, 0xc4452f, 0.3, 0.75, 0.3, 0.85, 0.37, 0.4);
      } else if (kind === 'sweep') {
        put(at, 0x2f6b3a, 0.55, 0.9, 0.55, 0.85, 0.45, -0.1);
        put(at, 0x8a5a3c, 0.04, 1.3, 0.04, 0.15, 0.65, 0.55);
        put(at, 0xe6b832, 0.4, 0.12, 0.14, 0.15, 0.06, 0.6);
      }
    },
    into(group: Group) {
      for (const [colour, list] of lists) {
        const mesh = new Mesh(mergeGeometries(list)!, new MeshStandardMaterial({ color: colour, roughness: 0.8 }));
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    },
  };
}

export class Crowd {
  readonly group = new Group();
  private readonly meshes: InstancedMesh[];
  private readonly plain: InstancedMesh;
  private readonly now = new Float32Array(COUNT * STRIDE);
  private readonly before = new Float32Array(COUNT * STRIDE);
  private readonly shown = new Float32Array(COUNT * 3);
  private rigs: CrowdRigs | null = null;
  private worker: Worker | null = null;
  private local: CrowdSim | null = null;
  private grid: Grid | null = null;
  private buffer: ArrayBuffer | null = null;
  private owed = 0;
  private since = 0;
  private span = STEP;
  private time = 0;
  private readonly matrix = new Matrix4();
  private readonly body = new Matrix4();
  private readonly joint = new Matrix4();
  private readonly posed = { legs: [0, 0] as [number, number], arms: [0, 0] as [number, number], drop: 0, lean: 0 };

  constructor() {
    this.group.name = 'Crowd';
    const make = (geometry: BufferGeometry) => {
      const mesh = new InstancedMesh(geometry, new MeshStandardMaterial({ roughness: 0.85 }), COUNT);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.meshes = PARTS.map((p) => make(p.geometry));
    this.plain = make(mergeGeometries([
      new BoxGeometry(0.46, 1.45, 0.3).translate(0, 0.72, 0), new BoxGeometry(0.3, 0.3, 0.3).translate(0, 1.6, 0),
    ])!);
  }

  get count() {
    return COUNT;
  }

  /** How many are drawn with a rigged model now. */
  rigged = 0;

  /** Where everyone is, in a fixed order, null while indoors: for browser checks. */
  positions(): ([number, number] | null)[] {
    return Array.from({ length: COUNT }, (_, i) => (this.now[i * STRIDE + 5] ? [this.now[i * STRIDE]!, this.now[i * STRIDE + 1]!] : null));
  }

  /** Lets the closest people use the residents' models once those have loaded. */
  useRigs(bundles: ReadonlyMap<NPCArchetypeId, RigBundle>) {
    this.rigs = new CrowdRigs(bundles);
    this.group.add(this.rigs.group);
  }

  /** Call once the walking grid can be built. */
  start(grid: Grid) {
    this.grid = grid;
    const things = furniture();
    // The same placing the simulation uses, so people sit on the benches drawn.
    for (const o of new CrowdSim(grid, SMART_OBJECTS, []).objects) things.add(o.kind, o.x, o.z, o.yaw);
    things.into(this.group);
    try {
      this.worker = new Worker(new URL('./crowdWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
        this.buffer = data;
        this.receive(new Float32Array(data));
      };
      this.worker.onerror = () => this.runHere();
      this.worker.postMessage({ kind: 'start', grid } satisfies ToCrowd);
      this.buffer = new ArrayBuffer(COUNT * STRIDE * 4);
    } catch {
      this.runHere();
    }
  }

  private runHere() {
    this.worker?.terminate();
    this.worker = null;
    this.local = new CrowdSim(this.grid!, SMART_OBJECTS, ZONES);
  }

  private receive(data: Float32Array) {
    this.before.set(this.now);
    this.now.set(data);
    this.span = Math.max(STEP, this.since);
    this.since = 0;
  }

  /** Someone within arm's reach of this point, or null. */
  nearest(x: number, z: number, reach = 2.2): { x: number; z: number; variant: number } | null {
    for (let id = 0; id < COUNT; id++) {
      const at = id * STRIDE;
      if (this.now[at + 5] && Math.hypot(this.now[at]! - x, this.now[at + 1]! - z) < reach) {
        return { x: this.now[at]!, z: this.now[at + 1]!, variant: this.now[at + 4]! };
      }
    }
    return null;
  }

  /** True when `test` holds for anyone out of doors, as last heard from the simulation. */
  some(test: (x: number, z: number) => boolean): boolean {
    for (let at = 0; at < this.now.length; at += STRIDE) {
      if (this.now[at + 5] && test(this.now[at]!, this.now[at + 1]!)) return true;
    }
    return false;
  }

  greet(x: number, z: number) {
    this.local?.greet(x, z);
    this.worker?.postMessage({ kind: 'greet', x, z } satisfies ToCrowd);
  }

  /** `detail` is false when the camera is too high for faces to matter. */
  update(dt: number, input: CrowdInput, detail = false) {
    if (!this.grid) return;
    this.owed = Math.min(0.5, this.owed + dt);
    this.since += dt;
    this.time += dt;
    if (this.local) {
      if (this.owed >= STEP) {
        for (; this.owed >= STEP; this.owed -= STEP) this.local.step(STEP, input);
        this.receive(this.local.buffer);
      }
    } else if (this.worker && this.buffer && this.owed >= STEP) {
      const message: ToCrowd = { kind: 'tick', dt: this.owed, input, buffer: this.buffer };
      this.worker.postMessage(message, [this.buffer]);
      this.buffer = null;
      this.owed = 0;
    }
    this.draw(dt, input.x, input.z, detail);
  }

  private draw(dt: number, x: number, z: number, detail: boolean) {
    const distances = new Map<number, number>();
    for (let id = 0; detail && id < COUNT; id++) {
      const at = id * STRIDE;
      if (this.now[at + 5]) distances.set(id, Math.hypot(this.now[at]! - x, this.now[at + 1]! - z));
    }
    const chosen = this.rigs?.choose(distances);
    this.rigged = chosen?.size ?? 0;
    const blend = Math.min(1, this.since / this.span);
    const colour = new Color();
    let near = 0;
    let far = 0;
    for (let id = 0; id < COUNT; id++) {
      const at = id * STRIDE;
      if (!this.now[at + 5]) continue;
      // Someone just out of their door appears there, rather than sliding from where they were.
      const jump = !this.before[at + 5] || Math.hypot(this.now[at]! - this.before[at]!, this.now[at + 1]! - this.before[at + 1]!) > 4;
      const k = jump ? 1 : blend;
      const px = this.before[at]! + (this.now[at]! - this.before[at]!) * k;
      const pz = this.before[at + 1]! + (this.now[at + 1]! - this.before[at + 1]!) * k;
      const d = Math.hypot(px - x, pz - z);
      if (d > FAR) continue;
      const yaw = this.now[at + 2]!;
      const variant = this.now[at + 4]! % 8;
      const archetype = Math.floor(this.now[at + 4]! / 8);
      const shirt = UNIFORM[archetype] ?? SHIRTS[variant]!;
      if (chosen?.has(id)) {
        const moved = Math.hypot(this.now[at]! - this.before[at]!, this.now[at + 1]! - this.before[at + 1]!);
        this.rigs!.place(id, {
          x: px, y: GROUND, z: pz, yaw, anim: this.now[at + 3]!, speed: jump ? 0 : moved / this.span, variant,
          shirt, trousers: TROUSERS[variant % TROUSERS.length]!, skin: SKINS[(variant + id) % SKINS.length]!,
        }, dt);
        continue;
      }
      if (d > NEAR) {
        this.matrix.makeRotationY(yaw).setPosition(px, GROUND, pz);
        this.plain.setMatrixAt(far, this.matrix);
        this.plain.setColorAt(far++, colour.setHex(shirt));
        continue;
      }
      pose(this.now[at + 3]!, this.time + id * 0.37, this.posed);
      this.body.makeRotationY(yaw).setPosition(px, GROUND - this.posed.drop, pz);
      PARTS.forEach((part, i) => {
        const swing = i === 2 || i === 3 ? this.posed.legs[i - 2]! : i > 3 ? this.posed.arms[i - 4]! : this.posed.lean;
        this.joint.makeRotationX(i === 0 || i === 1 ? swing : -swing).setPosition(part.x, part.y, i === 1 ? this.posed.lean * 0.6 : 0);
        this.matrix.multiplyMatrices(this.body, this.joint);
        this.meshes[i]!.setMatrixAt(near, this.matrix);
        this.meshes[i]!.setColorAt(near, colour.setHex(part.paint === 'shirt' ? shirt
          : part.paint === 'skin' ? SKINS[(variant + id) % SKINS.length]! : TROUSERS[variant % TROUSERS.length]!));
      });
      near++;
    }
    for (const [mesh, used] of [...this.meshes.map((m) => [m, near] as const), [this.plain, far] as const]) {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
