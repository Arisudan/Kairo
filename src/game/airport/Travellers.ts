/**
 * The people in the terminal: seated in the lounges, queueing at check-in, behind the counters,
 * looking at shops, and walking to their gates with luggage. All of them are instances of a few
 * light models whose poses are shape keys (`blender/scripts/build_travellers.py`), so the whole
 * hall costs ten draws. They only stand and stroll: the residents who talk are in `npcs/`.
 */
import {
  BoxGeometry, type BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Object3D,
  Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BENCHES, CHECK_IN_ROW, CHECK_IN_ROWS, DESK, GATE_DESKS, MEZZANINE_POSTS, queues, SCREENS, SHOPS, UPPER, WINDOW_SEATS } from '../../data/airportPlan.ts';
import { random } from './build.ts';

const GROUND = 0.19;
/** Metres from the eye within which the fuller model is drawn, and beyond which nobody is. */
const NEAR = 20;
const FAR = 135;
const LENS = 1.8;
const MODELS = ['WomanA', 'WomanB', 'ManA', 'ManB'] as const;
/** The residents' models are smaller than life, as `CHARACTER_MODEL_SCALE` says. */
const SCALE = [1.334, 1.342, 1.366, 1.338];
const CLOTHES = [0x35506b, 0x7d3b34, 0xb9b2a4, 0x55624a, 0x2f3338, 0x9a7b52, 0x6d7f8c, 0xd8d4ca, 0x6a4b63, 0x3f6d70, 0xa65a3a, 0x8b8f92];
const STAFF = 0x1f3f77;
const CASES = [0x22272c, 0x7c2f2a, 0x2c5a73, 0x8f9498, 0x3e4b3c, 0xb08d57];
/** Shape keys of the models, in order. */
const POSES = { walk: 0, sit: 4 };
/** Metres in one full stride, both feet. */
const STRIDE = 1.5;

export type Traveller = {
  x: number; z: number; y: number; yaw: number;
  pose: 'stand' | 'sit' | 'walk'; model: number; clothes: number; size: number; bag: boolean;
  /** Walkers only: the loop they follow, how far round it they have come, and how fast they go. */
  route?: number; along: number; pace: number;
};

/** Loops through the hall, clear of everything solid. The last two are on the upper floors. */
export const ROUTES: { y: number; points: [number, number][] }[] = [
  { y: GROUND, points: [[-110, -642.6], [186, -642.6], [186, -636.8], [-110, -636.8]] },
  { y: GROUND, points: [[-108, -628.9], [30, -628.9], [30, -636.8], [-108, -636.8]] },
  { y: GROUND, points: [[82, -628.9], [186, -628.9], [186, -636.8], [82, -636.8]] },
  { y: GROUND, points: [[-104, -602.6], [-34, -602.6], [-34, -601.4], [-104, -601.4]] },
  { y: UPPER.y, points: [[-110, -653.6], [188, -653.6], [188, -654.8], [-110, -654.8]] },
  { y: UPPER.y, points: [[-112, -618.6], [50, -618.6], [50, -619.8], [-112, -619.8]] },
];

const lengths = ROUTES.map(({ points }) => points.map(([x, z], i) => {
  const [nx, nz] = points[(i + 1) % points.length]!;
  return Math.hypot(nx - x, nz - z);
}));

/** Where someone is after `along` metres of a route, and which way they face. */
export function onRoute(route: number, along: number) {
  const { points } = ROUTES[route]!;
  const total = lengths[route]!.reduce((a, b) => a + b, 0);
  let left = ((along % total) + total) % total;
  for (let i = 0; i < points.length; i++) {
    const length = lengths[route]![i]!;
    if (left <= length) {
      const [[x0, z0], [x1, z1]] = [points[i]!, points[(i + 1) % points.length]!];
      const k = left / length;
      return { x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, yaw: Math.atan2(x1 - x0, z1 - z0) };
    }
    left -= length;
  }
  return { x: points[0]![0], z: points[0]![1], yaw: 0 };
}

/** Everyone in the terminal; on phones a third of them. */
export function cast(low: boolean): Traveller[] {
  const next = random(2027);
  const all: Traveller[] = [];
  const add = (x: number, z: number, yaw: number, pose: Traveller['pose'], more: Partial<Traveller> = {}) => all.push({
    x, z, yaw, pose, y: GROUND, model: (next() * MODELS.length) | 0, clothes: CLOTHES[(next() * CLOTHES.length) | 0]!, size: 0.95 + next() * 0.09,
    bag: false, along: 0, pace: 0, ...more,
  });
  const chair = (i: number) => -1.81 + i * 1.18;
  // Seated: people leave gaps, and the lounges fill unevenly.
  const row = (x: number, z: number, yaw: number, share: number) => {
    for (let i = 0; i < 4; i++) if (next() < share) add(x + chair(i) * Math.cos(yaw), z, yaw, 'sit');
  };
  BENCHES.forEach((b) => {
    row(b.x, b.z, 0, 0.35);
    if (b.z < -625) row(b.x, b.z - 1.2, Math.PI, 0.3);
  });
  for (const x of WINDOW_SEATS.xs) row(x, WINDOW_SEATS.z, Math.PI, next() < 0.3 ? 0.7 : 0.25);
  // Check-in: staff at some of the counters, and a queue before those.
  const lines = queues();
  let line = 0;
  for (const { minX, count } of CHECK_IN_ROWS) for (let pair = 0; pair < Math.floor(count / 2); pair++) {
    const box = lines[line++]!;
    const open = next() < 0.7;
    if (!open) continue;
    for (const i of [0, 1]) add(minX + (pair * 2 + i) * CHECK_IN_ROW.every + 1.5, CHECK_IN_ROW.counter.minZ - 0.45, 0, 'stand', { clothes: STAFF });
    add(minX + pair * 2 * CHECK_IN_ROW.every + 1.4, CHECK_IN_ROW.counter.maxZ + 0.6, Math.PI, 'stand', { bag: true });
    const waiting = 1 + ((next() * 4) | 0);
    for (let k = 0; k < waiting; k++) add(box.minX + 1.1 + k * 1.35 + next() * 0.3, box.maxZ - 0.95 - (k % 2) * 0.55, Math.PI + (next() - 0.5) * 0.9, 'stand', { bag: next() < 0.75 });
  }
  add(DESK.minX + 6.6, DESK.minZ - 0.5, 0, 'stand', { clothes: STAFF });
  // Gate staff, then small knots of people under the flight screens and before the shops.
  GATE_DESKS.forEach(({ x, z }, i) => {
    if (i % 2 === 0) add(x, z - 0.75, 0, 'stand', { clothes: STAFF });
  });
  for (const x of SCREENS.xs) if (next() < 0.7) {
    const turn = next() < 0.5 ? 1 : -1;
    for (const dz of next() < 0.5 ? [0.3] : [-0.5, 0.6]) add(x + turn * (3 + next()), SCREENS.z - 0.6 + dz, -turn * (Math.PI / 2) + (next() - 0.5) * 0.4, 'stand', { bag: next() < 0.6 });
  }
  for (const { minX, maxX, minZ } of SHOPS) for (let x = minX + 3; x < maxX - 2; x += 5.5 + next() * 5) {
    if (MEZZANINE_POSTS.xs.some((post) => Math.abs(post - x) < 0.8)) continue;
    add(x, minZ - 0.8 - next() * 0.5, (next() - 0.5) * 0.9, 'stand', { bag: next() < 0.3 });
  }
  ROUTES.forEach(({ y }, route) => {
    const total = lengths[route]!.reduce((a, b) => a + b, 0);
    const count = Math.max(3, Math.round(total / (y > 1 ? 34 : 24)));
    for (let i = 0; i < count; i++) {
      add(0, 0, 0, 'walk', { y, route, along: ((i + next() * 0.7) / count) * total, pace: 1.05 + next() * 0.4, bag: next() < 0.6 });
    }
  });
  for (const t of all) if (t.route !== undefined) Object.assign(t, onRoute(t.route, t.along));
  return low ? all.filter((_, i) => i % 3 === 0) : all;
}

/** A cabin case, its handle drawn up, stood on the floor at the origin. */
function luggage() {
  return mergeGeometries([
    new BoxGeometry(0.42, 0.6, 0.26).translate(0, 0.37, 0), new BoxGeometry(0.03, 0.42, 0.03).translate(-0.13, 0.86, -0.08),
    new BoxGeometry(0.03, 0.42, 0.03).translate(0.13, 0.86, -0.08), new BoxGeometry(0.3, 0.04, 0.04).translate(0, 1.07, -0.08),
    new BoxGeometry(0.36, 0.08, 0.2).translate(0, 0.04, 0),
  ])!;
}

/** Vertices take the person's own colour as far as their alpha says: clothes do, skin and hair do not. */
function clothing() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  material.name = 'Traveller';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `vColor = vec4( color.rgb, 1.0 );
#ifdef USE_INSTANCING_COLOR
  vColor.rgb = mix( color.rgb, instanceColor.rgb, color.a );
#endif`);
  };
  return material;
}

export class Travellers {
  readonly group = new Group();
  readonly people: Traveller[];
  /** For each model, the fuller mesh and the plainer. */
  private readonly meshes: [InstancedMesh, InstancedMesh][];
  private readonly cases: InstancedMesh;
  private readonly posed: { morphTargetInfluences: number[] } = { morphTargetInfluences: [] };

  /** `models` is `travellers.glb`. */
  constructor(models: Object3D, low = false) {
    this.group.name = 'Travellers';
    this.people = cast(low);
    const material = clothing();
    const make = (geometry: BufferGeometry, count: number, look = material) => {
      const mesh = new InstancedMesh(geometry, look, Math.max(1, count));
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.meshes = MODELS.map((name, model) => {
      const count = this.people.filter((p) => p.model === model).length;
      const at = (level: 'Near' | 'Far') => {
        const source = models.getObjectByName(`${name}_${level}`);
        if (!(source instanceof Mesh)) throw new Error(`travellers.glb has no ${name}_${level}`);
        const mesh = make(source.geometry, count);
        // The table of poses is made as long as `count` is when it is first written to.
        mesh.setMorphAt(0, source as Mesh);
        mesh.name = `Travellers_${name}_${level}`;
        return mesh;
      };
      return [at('Near'), at('Far')];
    });
    this.posed.morphTargetInfluences = new Array(POSES.sit + 1).fill(0);
    this.cases = make(luggage(), this.people.filter((p) => p.bag).length, new MeshStandardMaterial({ roughness: 0.5 }));
    this.cases.name = 'Travellers_Luggage';
    for (const [near, far] of this.meshes) near.count = far.count = 0;
    this.cases.count = 0;
  }

  /** `player` is stepped round by waiting for them to pass. */
  update(dt: number, eye: { x: number; y: number; z: number }, player: { x: number; y?: number; z: number }) {
    const colour = new Color();
    const [at, place, size, turn, up] = [new Matrix4(), new Vector3(), new Vector3(), new Quaternion(), new Vector3(0, 1, 0)];
    const used = this.meshes.map(() => [0, 0] as [number, number]);
    let bags = 0;
    for (const [id, p] of this.people.entries()) {
      let moving = false;
      if (p.route !== undefined) {
        const [dx, dz] = [player.x - p.x, player.z - p.z];
        const ahead = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
        moving = Math.abs((player.y ?? GROUND) - p.y) > 2 || !(ahead > 0 && Math.hypot(dx, dz) < 1.6);
        if (moving) {
          p.along += p.pace * dt;
          const to = onRoute(p.route, p.along);
          // Round a corner in a step or two rather than at once.
          const swing = Math.atan2(Math.sin(to.yaw - p.yaw), Math.cos(to.yaw - p.yaw));
          Object.assign(p, to, { yaw: p.yaw + swing * Math.min(1, dt * 5) });
        }
      }
      const distance = Math.hypot(p.x - eye.x, p.z - eye.z);
      // Nobody fills the screen when the camera passes close by them.
      if (distance > FAR || (distance < LENS && Math.abs(eye.y - p.y - 1) < 2)) continue;
      const level = distance < NEAR ? 0 : 1;
      const mesh = this.meshes[p.model]![level];
      const slot = used[p.model]![level]++;
      const scale = SCALE[p.model]! * p.size;
      at.compose(place.set(p.x, p.y, p.z), turn.setFromAxisAngle(up, p.yaw), size.setScalar(scale));
      mesh.setMatrixAt(slot, at);
      mesh.setColorAt(slot, colour.setHex(p.clothes));
      const poses = this.posed.morphTargetInfluences.fill(0);
      if (p.pose === 'sit') poses[POSES.sit] = 1;
      else if (moving) {
        const step = (((p.along / STRIDE) % 1) + 1) % 1 * 4;
        poses[POSES.walk + (Math.floor(step) % 4)] = 1 - (step % 1);
        poses[POSES.walk + ((Math.floor(step) + 1) % 4)] = step % 1;
      }
      mesh.setMorphAt(slot, this.posed as unknown as Mesh);
      if (!p.bag) continue;
      // Pulled behind someone walking; beside someone standing.
      const [side, back] = p.pose === 'walk' ? [0.22, -0.62] : [0.48, -0.05];
      place.set(p.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * back, p.y, p.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * back);
      this.cases.setMatrixAt(bags, at.compose(place, turn, size.setScalar(1)));
      this.cases.setColorAt(bags++, colour.setHex(CASES[id % CASES.length]!));
    }
    this.meshes.forEach((pair, model) => pair.forEach((mesh, level) => this.show(mesh, used[model]![level]!)));
    this.show(this.cases, bags);
  }

  private show(mesh: InstancedMesh, count: number) {
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;
  }
}
