/**
 * Draws the fleet: fetches each model when someone comes within sight of it, shows as much of it
 * as its distance deserves, turns what turns, and puts steps, cabins and shadows where they go.
 * All the models share three materials.
 */
import { Group, Mesh, MeshStandardMaterial, type Object3D, Box3, BufferGeometry, Triangle, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RAMP_FLEET } from '../../data/airportFleet.ts';
import { AirBase } from '../airport/airbase.ts';
import { Parts } from '../airport/build.ts';
import { Instruments, interior, steps, type Interior } from '../airport/interiors.ts';
import type { Surfaces } from '../airport/surfaces.ts';
import { vehicle } from '../airport/vehicles.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import type { Craft, Fleet } from './Fleet.ts';
import { groundAt, hullIn } from './flight/airspace.ts';
import type { TrafficManager } from './TrafficManager.ts';

const FETCH_WITHIN = 620;
const GONE = 1500;

type Drawn = {
  craft: Craft;
  group: Group;
  near: Object3D[];
  detail: Object3D | null;
  gear: Object3D | null;
  far: Object3D | null;
  turning: { node: Object3D; axis: 'x' | 'y' | 'z'; rate: number }[];
  steps: Group | null;
  blot: Group | null;
  inside: Interior | null;
  state: 'waiting' | 'coming' | 'here';
  body: string;
};

type Cut = { mesh: Mesh; whole: BufferGeometry; cut: BufferGeometry };

export class FleetScene {
  private readonly cuts = new WeakMap<object, Cut[]>();
  readonly group = new Group();
  readonly base: AirBase;
  private readonly drawn: Drawn[];
  private readonly shared = new Map<string, MeshStandardMaterial>();
  private readonly instruments = new Instruments();
  private look: Surfaces | null = null;
  private coming = 0;
  private rampDone = false;
  private readonly fleet: Fleet;
  private readonly fetchModel: (model: string) => Promise<Object3D>;
  private readonly low: boolean;

  constructor(fleet: Fleet, loader: Pick<GLTFLoader, 'loadAsync'>, base: string, low = false) {
    this.fleet = fleet;
    this.low = low;
    this.fetchModel = async (model) => (await loader.loadAsync(`${base}/models/vehicles/fleet/${model}.glb`)).scene;
    this.base = new AirBase(fleet.doors);
    this.group.name = 'Fleet';
    this.group.add(this.base.group);
    this.drawn = fleet.crafts.map((craft) => {
      const group = new Group();
      group.name = craft.spec.id;
      group.rotation.order = 'YXZ';
      this.group.add(group);
      return { craft, group, near: [], detail: null, gear: null, far: null, turning: [], steps: null, blot: null, inside: null, state: 'waiting', body: '' };
    });
  }

  /** The airport's own materials, when it has made them; they are shared, never made twice. */
  dress(s: Surfaces) {
    this.look = s;
    for (const material of this.shared.values()) this.shine(material);
  }

  private shine(material: MeshStandardMaterial) {
    if (!this.look?.env || material.envMap) return;
    material.envMap = this.look.env;
    material.needsUpdate = true;
    this.look.reflective.push(material);
  }

  private async bring(d: Drawn) {
    d.state = 'coming';
    this.coming++;
    try {
      const model = await this.fetchModel(d.craft.spec.model);
      model.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const own = o.material as MeshStandardMaterial;
        let use = this.shared.get(own.name);
        if (!use) {
          this.shared.set(own.name, (use = own));
          this.shine(own);
        } else if (use !== own) own.dispose();
        o.material = use;
        o.receiveShadow = true;
        o.castShadow = !/Glass/.test(own.name);
      });
      const find = (name: string) => model.getObjectByName(name) ?? null;
      d.detail = find('Detail');
      d.gear = find('Gear');
      d.far = find('Far');
      d.detail?.traverse((o) => { o.castShadow = false; });
      for (const [name, axis, rate] of [['PropL', 'z', 60], ['PropR', 'z', 60], ['Rotor', 'y', 27], ['TailRotor', 'x', 70]] as const) {
        const node = find(name);
        if (node) d.turning.push({ node, axis, rate });
      }
      d.near = model.children.filter((o) => o !== d.far && o !== d.detail && o !== d.gear);
      d.group.add(model);
    } catch (error) {
      console.warn(`KAIRO: the ${d.craft.spec.name} did not load`, error);
    }
    d.state = 'here';
    this.coming--;
  }

  /**
   * A fighter's nose runs up through where its pilot sits. While it is being sat in, a copy of the
   * model is drawn with the triangles round the seat and the panel left out.
   */
  private open(d: object & { craft: Craft; group: Group; near: Object3D[] }, on: boolean) {
    let cuts = this.cuts.get(d);
    // Not before the model is here: a list made then would be empty, and kept for good.
    if (on && !cuts && d.near.length) {
      const { x, y, z } = d.craft.spec.pilot;
      const seat = new Box3(new Vector3(x - 0.5, y - 1.2, z - 0.5), new Vector3(x + 0.5, y - 0.13, z + 1));
      const found: Cut[] = [];
      d.group.updateWorldMatrix(true, true);
      const home = d.group.matrixWorld.clone().invert();
      const triangle = new Triangle();
      for (const root of d.near) root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const whole = node.geometry as BufferGeometry;
        const cut = whole.index ? whole.toNonIndexed() : whole.clone();
        const at = cut.getAttribute('position');
        const place = home.clone().multiply(node.matrixWorld);
        const keep: number[] = [];
        for (let i = 0; i < at.count; i += 3) {
          triangle.a.fromBufferAttribute(at, i).applyMatrix4(place);
          triangle.b.fromBufferAttribute(at, i + 1).applyMatrix4(place);
          triangle.c.fromBufferAttribute(at, i + 2).applyMatrix4(place);
          if (!seat.intersectsTriangle(triangle)) keep.push(i, i + 1, i + 2);
        }
        if (keep.length === at.count) return cut.dispose();
        cut.setIndex(keep);
        found.push({ mesh: node, whole, cut });
      });
      this.cuts.set(d, (cuts = found));
    }
    for (const { mesh, whole, cut } of cuts ?? []) mesh.geometry = on ? cut : whole;
  }

  /** The shadow under a craft on the ground, where the sun's does not reach. */
  private blot(s: Surfaces, craft: Craft) {
    const parts = new Parts();
    const { spec } = craft;
    for (const h of spec.hulls) {
      if (h.y0 > 4.5 || (spec.category === 'helicopter' && h.hw > 3)) continue;
      const [w, l] = [h.hw * 1.25 + 0.5, h.hl * 1.06 + 0.5];
      parts.flat(s.look.shadow, h.x - w, h.x + w, h.z - l, h.z + l, 0.004, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    return parts.build(new Group(), 'CraftShadow_') as Group;
  }

  /** The airport's vehicles are drawn in code, once their paint exists. */
  private paintRamp(s: Surfaces, traffic: TrafficManager) {
    const kinds = { rampcar: 'security', pushtug: 'tug', fueltruck: 'fuel', bagtractor: 'tractor' } as const;
    for (const { id, kind } of RAMP_FLEET) {
      const car = traffic.cars.find((c) => c.id === id);
      if (!car) continue;
      car.group.clear();
      car.wheels = [];
      car.group.add(vehicle(s, kinds[kind]));
    }
  }

  update(dt: number, eye: { x: number; y: number; z: number }, inside: string | null, traffic: TrafficManager) {
    const s = this.look;
    this.base.update(s ? () => s : null, eye);
    if (s && !this.rampDone) {
      this.rampDone = true;
      this.paintRamp(s, traffic);
    }
    for (const d of this.drawn) {
      const { craft, group } = d;
      const { pose, spec } = craft;
      const away = Math.hypot(pose.x - eye.x, pose.y - eye.y, pose.z - eye.z);
      if (d.state === 'waiting' && away < FETCH_WITHIN && this.coming < 1) void this.bring(d);
      group.visible = away < GONE;
      group.position.set(pose.x, pose.y, pose.z);
      group.rotation.set(-pose.pitch, pose.yaw, pose.roll);
      const mine = this.fleet.craft === craft;
      const within = mine && inside !== null;
      const scale = Math.max(1, spec.length / 22) * (this.low ? 0.6 : 1);
      const full = within || away < 130 * scale;
      for (const node of d.near) node.visible = full;
      if (d.far) d.far.visible = !full;
      if (d.detail) d.detail.visible = full && away < 95 * scale;
      if (d.gear) d.gear.visible = full && craft.gear;
      for (const { node, axis, rate } of d.turning) node.rotation[axis] += rate * craft.spin * dt * (axis === 'z' ? 0.6 : 1);
      if (!s) continue;
      if (!d.steps && away < 140) {
        d.steps = steps(s, spec);
        d.blot = this.blot(s, craft);
        group.add(d.steps, d.blot);
      }
      if (d.steps) {
        d.steps.visible = craft.steps > 0.02 && away < 170;
        // Backed away from the door, and out of the way.
        const back = 1 - craft.steps;
        d.steps.position.set(back * back * (spec.by === 'stairs' ? 9 : 2.5), 0, 0);
      }
      if (d.blot) d.blot.visible = away < 220 && pose.y - groundAt(pose.x, pose.z).y < 0.05;
      if (within && !d.inside) {
        d.inside = interior(s, spec, this.instruments);
        group.add(d.inside.group);
      }
      this.open(d, within && spec.category === 'fighter' && (inside === 'eyes' || inside === 'cockpit'));
      if (d.inside) {
        d.inside.group.visible = within;
        d.inside.deck.visible = within && (inside === 'eyes' || inside === 'cockpit');
        d.inside.cabin.visible = within && (inside === 'window' || inside === 'cabin');
      }
      if (within) {
        const heading = ((180 - (pose.yaw * 180) / Math.PI) % 360 + 360) % 360;
        const reading = {
          speed: craft.speed, height: Math.max(0, pose.y - 0.17), heading, pitch: pose.pitch, roll: pose.roll,
          power: craft.control.throttle || craft.spin, rise: craft.travel ? 0 : craft.control.rise, gear: craft.gear, hands: craft.hands,
        };
        this.instruments.update(dt, reading);
        d.inside?.move(reading);
      }
    }
  }

  /** Keeps the solid parts of craft and doors where they are, for people on foot. */
  solid(phys: PhysicsWorld) {
    if (!phys.isReady) return;
    for (const d of this.drawn) {
      const { pose, spec } = d.craft;
      const at = `${pose.x.toFixed(2)},${pose.y.toFixed(1)},${pose.z.toFixed(2)},${pose.yaw.toFixed(3)}`;
      if (at === d.body) continue;
      d.body = at;
      spec.hulls.forEach((h, i) => {
        if (h.y0 > 2.1) return;
        const box = hullIn(pose, h);
        const high = (h.y1 - h.y0) / 2;
        phys.syncKinematicVehicle(`craft:${spec.id}:${i}`, box.x, pose.y + h.y0 + high, box.z, pose.yaw, [h.hw, high, h.hl]);
      });
    }
    for (const door of this.fleet.doors) phys.syncKinematicVehicle(`door:${door.id}`, door.x, door.open < 0.6 ? door.high / 2 : -30, door.z - 0.4, 0, [door.half, door.high / 2, 0.45]);
  }
}
