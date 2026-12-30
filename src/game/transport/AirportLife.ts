/**
 * The airport's moving and lit things: escalator steps, the lift and people mover cars, the
 * traffic on the departures deck, marshallers at the gates, a forklift at the freight shed,
 * taxiway lights and the approach-slope lights beside the runway.
 */
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import {
  CONNECTORS, escalatorLanes, FREIGHT_TERMINAL, KERB_DECK, KERB_RAMP, LIFT, MOVER, RUNWAY, STANDS, STAND_Z, TAXIWAY, UPPER,
} from '../../data/airportPlan.ts';
import { FLEET } from '../../data/airportFleet.ts';
import { Carriage } from '../airport/carriage.ts';
import { FLOOR } from '../airport/decks.ts';

const STEPS = 26;

/**
 * Degrees of slope at which each of the four lamps turns from red to white, the lamp nearest the
 * runway last: two of each is on a three-degree approach.
 */
export const PAPI_ANGLES = [2.5, 2.83, 3.17, 3.5];
export const PAPIS = [{ x: RUNWAY.minX + 240, from: -1 }, { x: RUNWAY.maxX - 240, from: 1 }].map((p) => ({ ...p, z: RUNWAY.maxZ + 9 }));
/** How many of an installation's lamps show white to an eye at this place. */
export function papiWhites(papi: (typeof PAPIS)[number], eye: { x: number; y: number; z: number }) {
  const along = Math.max(1, (eye.x - papi.x) * papi.from);
  const slope = (Math.atan2(eye.y, along) * 180) / Math.PI;
  return PAPI_ANGLES.filter((a) => slope > a).length;
}

/** The airliners of gates D to F and stands G and H. */
export const BOARDABLE = FLEET.filter((s) => s.category === 'commercial');
/** Every stand with a marshaller: where its aircraft stops, and where the marshaller stands ahead of the nose:
 * for those players fly, to one side, or the nose would hide them from the pilot. */
export const MARSHALLED = [
  ...STANDS.slice(0, 3).map((x) => ({ x, z: STAND_Z, side: 0, post: STAND_Z + 18 })),
  ...BOARDABLE.map(({ home, length }) => ({ x: home.x, z: home.z, side: -3, post: home.z + length / 2 + 3 })),
];

export type Arrival = { x: number; z: number; atGate: unknown } | null;
/** What the marshaller of a stand is doing: nothing, waving an aircraft in, or crossing wands. */
export function marshal(stand: number, plane: Arrival, parkedFor: number, z = STAND_Z): 'away' | 'wave' | 'stop' {
  if (!plane) return 'away';
  if (plane.atGate !== null) return parkedFor < 6 ? 'stop' : 'away';
  return Math.hypot(plane.x - stand, plane.z - z) < 95 ? 'wave' : 'away';
}

const lit = (color: number) => new MeshBasicMaterial({ color, toneMapped: false });
const paint = (color: number) => new MeshStandardMaterial({ color, roughness: 0.6 });
const box = (to: Group, material: MeshStandardMaterial | MeshBasicMaterial, w: number, h: number, d: number, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  to.add(mesh);
  return mesh;
};

export class AirportLife {
  readonly group = new Group();
  readonly lift = new Carriage([
    { x: (LIFT.minX + LIFT.maxX) / 2, y: FLOOR, z: (LIFT.minZ + LIFT.maxZ) / 2 },
    { x: (LIFT.minX + LIFT.maxX) / 2, y: UPPER.y, z: (LIFT.minZ + LIFT.maxZ) / 2 },
  ], 6);
  readonly mover = new Carriage([
    { x: MOVER.stations[0].x, y: MOVER.y, z: MOVER.z },
    { x: MOVER.stations[1].x, y: MOVER.y, z: MOVER.z },
  ], 14);
  private readonly steps: InstancedMesh;
  private readonly liftCar = new Group();
  private readonly moverCar = new Group();
  private readonly traffic: Group[] = [];
  private readonly forklift = new Group();
  private readonly marshallers: { root: Group; arms: Group[]; parked: number }[] = [];
  private readonly lamps: Mesh[][] = [];
  private readonly white = lit(0xf4f6ff);
  private readonly red = lit(0xff2a20);
  private time = 0;

  constructor() {
    this.group.name = 'AirportLife';
    const lanes = escalatorLanes();
    this.steps = new InstancedMesh(new BoxGeometry(0.46, 0.2, 1), paint(0x4b5058), lanes.length * STEPS);
    this.steps.frustumCulled = false;
    this.group.add(this.steps, this.liftCar, this.moverCar, this.forklift);
    this.placeSteps();

    const brass = paint(0xc9a54a), steel = paint(0x8e9aa3), white = paint(0xeef0f0), dark = paint(0x23272d), teal = paint(0x2c6e7a);
    box(this.liftCar, brass, 2.6, 0.12, 2.6, 0, -0.06);
    box(this.liftCar, white, 2.6, 0.14, 2.6, 0, 2.6);
    for (const x of [-1.27, 1.27]) for (const z of [-1.27, 1.27]) box(this.liftCar, steel, 0.07, 2.6, 0.07, x, 1.3, z);

    box(this.moverCar, teal, 5.6, 0.7, 2, 0, -0.35);
    box(this.moverCar, white, 5.6, 0.16, 2, 0, 2.5);
    for (const x of [-2.75, -0.9, 0.9, 2.75]) for (const z of [-0.95, 0.95]) box(this.moverCar, steel, 0.1, 2.5, 0.1, x, 1.2, z);
    for (const z of [-0.98, 0.98]) box(this.moverCar, teal, 5.6, 0.9, 0.05, 0, 0.4, z);

    // Two cabs and a shuttle on the deck's lane.
    for (const [body, length] of [[paint(0xe6b832), 4.2], [paint(0xe6b832), 4.2], [teal, 7]] as const) {
      const car = new Group();
      box(car, body, length, 0.9, 1.9, 0, 0.8);
      box(car, dark, length * 0.55, 0.6, 1.8, 0, 1.55);
      for (const x of [-length * 0.32, length * 0.32]) box(car, dark, 0.7, 0.66, 2, x, 0.33);
      this.traffic.push(car);
      this.group.add(car);
    }

    box(this.forklift, paint(0xe6b832), 2.2, 1.2, 1.3, 0, 0.9);
    box(this.forklift, dark, 0.15, 2.4, 1.2, 1.3, 1.4);
    box(this.forklift, steel, 1.1, 0.08, 1, 1.9, 0.35);
    for (const x of [-0.8, 0.8]) box(this.forklift, dark, 0.6, 0.6, 1.5, x, 0.3);

    const vest = paint(0xff8c1a), legs = paint(0x2b3340), skin = paint(0xc98d6b), wand = lit(0xff6a00);
    for (const { x, side: aside, post } of MARSHALLED) {
      const root = new Group();
      for (const x of [-0.12, 0.12]) box(root, legs, 0.18, 0.85, 0.2, x, 0.42);
      box(root, vest, 0.48, 0.65, 0.28, 0, 1.18);
      box(root, skin, 0.24, 0.26, 0.24, 0, 1.66);
      const arms = [-1, 1].map((side) => {
        const arm = new Group();
        arm.position.set(side * 0.3, 1.42, 0);
        box(arm, vest, 0.12, 0.55, 0.12, 0, -0.27);
        box(arm, wand, 0.07, 0.45, 0.07, 0, -0.75);
        root.add(arm);
        return arm;
      });
      // Ahead of the nose wheel, facing the aircraft coming in from the north.
      root.position.set(x + aside, 0.17, post);
      root.rotation.y = Math.PI;
      root.visible = false;
      this.marshallers.push({ root, arms, parked: 99 });
      this.group.add(root);
    }

    this.addLights();
  }

  private addLights() {
    const blue: [number, number][] = [];
    for (let x = TAXIWAY.minX; x <= TAXIWAY.maxX; x += 24) {
      if (CONNECTORS.every((c) => x < c.minX - 1 || x > c.maxX + 1)) blue.push([x, TAXIWAY.minZ - 0.7]);
      blue.push([x, TAXIWAY.maxZ + 0.7]);
    }
    for (const c of CONNECTORS) for (let z = c.minZ + 6; z < c.maxZ; z += 9) blue.push([c.minX - 0.6, z], [c.maxX + 0.6, z]);
    const mesh = new InstancedMesh(new BoxGeometry(0.3, 0.35, 0.3), lit(0x2a6bff), blue.length);
    mesh.name = 'TaxiwayEdgeLights';
    const at = new Matrix4();
    blue.forEach(([x, z], i) => mesh.setMatrixAt(i, at.makeTranslation(x, 0.34, z)));
    this.group.add(mesh);
    for (const { x, z } of PAPIS) {
      this.lamps.push(PAPI_ANGLES.map((_, i) => {
        // The first lamp is the outermost.
        const lamp = box(this.group, this.red, 0.9, 0.45, 0.9, x, 0.6, z + (3 - i) * 3);
        box(this.group, paint(0x33373d), 0.2, 0.3, 0.2, x, 0.3, z + (3 - i) * 3);
        return lamp;
      }));
    }
  }

  private placeSteps() {
    const at = new Matrix4();
    escalatorLanes().forEach((l, lane) => {
      for (let i = 0; i < STEPS; i++) {
        const t = ((((i / STEPS + (this.time * l.speed) / (l.x1 - l.x0)) % 1) + 1) % 1);
        this.steps.setMatrixAt(lane * STEPS + i, at.makeTranslation(l.x0 + (l.x1 - l.x0) * t, FLOOR + (UPPER.y - FLOOR) * t - 0.06, l.z));
      }
    });
    this.steps.instanceMatrix.needsUpdate = true;
  }

  /** `arrivals` are the aircraft of gates A, B and C, then those of `BOARDABLE`. Everything rests while nobody is near. */
  update(dt: number, eye: { x: number; y: number; z: number }, near: boolean, arrivals: readonly Arrival[]) {
    this.time += dt;
    this.group.visible = near;
    const car = this.lift.position;
    this.liftCar.position.set(car.x, car.y, car.z);
    const train = this.mover.position;
    this.moverCar.position.set(train.x, train.y, train.z);
    this.marshallers.forEach((m, i) => {
      const plane = arrivals[i] ?? null;
      m.parked = plane && plane.atGate !== null ? m.parked + dt : 0;
      const doing = marshal(MARSHALLED[i]!.x, plane, m.parked, MARSHALLED[i]!.z);
      m.root.visible = doing !== 'away';
      m.arms.forEach((arm, k) => {
        const side = k ? 1 : -1;
        arm.rotation.z = doing === 'stop' ? -side * (Math.PI - 0.55) : side * (1.9 + Math.sin(this.time * 4.5) * 0.7);
      });
    });
    PAPIS.forEach((papi, n) => {
      const whites = papiWhites(papi, eye);
      this.lamps[n]!.forEach((lamp, i) => (lamp.material = i < whites ? this.white : this.red));
    });
    if (!near) return;
    this.placeSteps();
    // Up the ramp, west along the deck, and round again.
    const lane = (KERB_DECK.footway + KERB_DECK.maxZ) / 2;
    const up = (KERB_RAMP.minZ + KERB_RAMP.maxZ) / 2;
    const length = KERB_RAMP.maxX - KERB_DECK.minX;
    this.traffic.forEach((vehicle, i) => {
      const x = KERB_RAMP.maxX - ((this.time * 6 + (i * length) / this.traffic.length) % length);
      const onRamp = Math.max(0, (x - KERB_RAMP.minX) / (KERB_RAMP.maxX - KERB_RAMP.minX));
      const merge = Math.min(1, Math.max(0, (x - KERB_DECK.maxX + 8) / 8));
      vehicle.position.set(x, UPPER.y - onRamp * (UPPER.y - FLOOR), lane + (up - lane) * merge);
      vehicle.rotation.z = -Math.atan2(UPPER.y - FLOOR, KERB_RAMP.maxX - KERB_RAMP.minX) * (onRamp > 0 ? 1 : 0);
    });
    const { x0, x1, z } = FREIGHT_TERMINAL.forklift;
    const swing = (this.time * 0.08) % 2;
    this.forklift.position.set(x0 + (x1 - x0) * (swing < 1 ? swing : 2 - swing), 0.17, z);
    this.forklift.rotation.y = swing < 1 ? 0 : Math.PI;
  }
}
