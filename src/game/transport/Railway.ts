/**
 * Draws the railway: the train, the level crossing, the signals, the tunnel mouths, the
 * station's boards and its passengers. `RailOps.ts` decides what they all do.
 */
import {
  BoxGeometry, CapsuleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry,
} from 'three';
import { board } from './AirportDressing.ts';
import { VEHICLES, type TrafficCar } from '../vehicles/TrafficManager';
import { EAST_PORTAL, fouls, HOME_SIGNAL, PLATFORM_STOP, RailOps, TRACK_Z, WEST_PORTAL, type RailState } from './RailOps.ts';

/** Where a passenger presses E, on the platform beside the second carriage. */
export const PLATFORM_SPOT = { x: 14, z: -107 };
const DOOR = { x: 14, z: -96.4 };
const GROUND = 0.17;
const CARRIAGE = 12;
const PITCH = 13;

export type AABB = { minX: number; maxX: number; minZ: number; maxZ: number };

const materials = new Map<number, MeshStandardMaterial>();
const paint = (color: number) => {
  let material = materials.get(color);
  if (!material) materials.set(color, (material = new MeshStandardMaterial({ color, roughness: 0.65 })));
  return material;
};
function block(to: Group, color: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const mesh = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), paint(color));
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}
/** A lamp that is lit or dark by swapping its colour. */
function lamp(to: Group, x: number, y: number, z: number) {
  const material = new MeshBasicMaterial({ color: 0x1b1d20, toneMapped: false });
  const mesh = new Mesh(new SphereGeometry(0.22, 10, 8), material);
  mesh.position.set(x, y, z);
  to.add(mesh);
  return material;
}

export class Railway {
  readonly group = new Group();
  state: RailState;
  /** True while the player is aboard. */
  riding = false;
  private readonly ops = new RailOps();
  private readonly cars: Group[] = [];
  private readonly doors: Mesh[][] = [];
  private readonly arms: { pivot: Group; up: number }[] = [];
  private readonly crossingLamps: MeshBasicMaterial[] = [];
  private readonly home: MeshBasicMaterial[];
  private readonly starter: MeshBasicMaterial[];
  private readonly board = board(7, 2.2, ['DEPARTURES', '', '']);
  private readonly people: Group[] = [];
  private readonly calls: string[] = [];
  private shown = '';
  private phase = '';
  private left = false;
  private time = 0;
  private phaseTime = 0;

  constructor() {
    this.group.name = 'Railway';
    for (let i = 0; i < 4; i++) this.addCarriage(i);

    // Crossing: two arms each side, each reaching half way over the road.
    for (const [x, reach] of [[-43.1, 1], [-31.2, -1]] as const) {
      for (const z of [-116.5, -107.5]) {
        block(this.group, 0x33373d, x - 0.14, x + 0.14, GROUND, 1.4, z - 0.14, z + 0.14);
        const pivot = new Group();
        pivot.position.set(x, 1.25, z);
        for (let part = 0; part < 5; part++) {
          block(pivot, part % 2 ? 0xf0e9d6 : 0xc4452f, reach * part * 1.15, reach * (part + 1) * 1.15, -0.08, 0.08, -0.06, 0.06)
            .castShadow = false;
        }
        this.group.add(pivot);
        this.arms.push({ pivot, up: reach * Math.PI / 2 });
        this.crossingLamps.push(lamp(this.group, x, 1.75, z - 0.2), lamp(this.group, x, 1.75, z + 0.2));
      }
    }
    this.home = this.signal(HOME_SIGNAL);
    this.starter = this.signal(PLATFORM_STOP + 12);

    // Tunnel mouths, where the line leaves the world.
    for (const x of [WEST_PORTAL, EAST_PORTAL]) {
      for (const z of [-115.4, -108.6]) block(this.group, 0x8d8478, x - 1.2, x + 1.2, GROUND, 5.4, z - 0.7, z + 0.7);
      block(this.group, 0x8d8478, x - 1.2, x + 1.2, 5.4, 6.6, -116.1, -107.9);
      const out = x === WEST_PORTAL ? -1 : 1;
      block(this.group, 0x14161a, x + out * 0.9, x + out * 1.1, GROUND, 5.4, -114.7, -109.3);
    }

    // Name boards, facing the town and the platform, and the departures board.
    for (const [z, turn] of [[-83.85, 0], [-96.15, Math.PI]] as const) {
      const name = board(16, 1.3, ['KAIRO CENTRAL STATION'], '#8a3b2a').mesh;
      name.position.set(14, 5.3, z);
      name.rotation.y = turn;
      this.group.add(name);
    }
    this.board.mesh.position.set(27, 2.6, -103.4);
    this.group.add(this.board.mesh);
    for (const x of [24, 30]) block(this.group, 0x33373d, x - 0.08, x + 0.08, GROUND, 1.6, -103.55, -103.4);

    for (let i = 0; i < 6; i++) {
      const person = new Group();
      const body = new Mesh(new CapsuleGeometry(0.28, 0.75, 4, 8), paint([0x3b729c, 0xd96b43, 0x5f8f4e, 0x8a5a9c, 0xc4452f, 0x55606a][i]!));
      body.position.y = 0.85;
      const head = new Mesh(new SphereGeometry(0.22, 10, 8), paint(0xc98d6b));
      head.position.y = 1.65;
      person.add(body, head);
      person.visible = false;
      this.people.push(person);
      this.group.add(person);
    }
    this.state = this.ops.update(0);
    this.draw();
  }

  private addCarriage(i: number) {
    // Carriage 0 is the engine at the front.
    const car = new Group();
    const half = CARRIAGE / 2;
    block(car, 0x2b2f33, -half, half, 0.35, 0.8, -1.3, 1.3);
    block(car, i === 0 ? 0xc4452f : 0x2c6e7a, -half, half, 0.8, 3.4, -1.4, 1.4);
    block(car, 0xf0e9d6, -half + 0.2, half - 0.2, 3.4, 3.65, -1.2, 1.2);
    for (let w = -5; w < 5; w += 2.4) block(car, 0x35586b, w, w + 1.4, 1.9, 2.8, -1.46, 1.46);
    // Sliding doors on the platform side, which is +Z.
    const leaves = [-0.45, 0.45].map((x) => block(car, 0xe6b832, x - 0.45, x + 0.45, 0.85, 2.9, 1.41, 1.5));
    this.doors.push(leaves);
    car.position.set(0, 0, TRACK_Z);
    this.cars.push(car);
    this.group.add(car);
  }

  private signal(x: number) {
    block(this.group, 0x33373d, x - 0.1, x + 0.1, GROUND, 4.2, -109, -108.8);
    block(this.group, 0x1b1d20, x - 0.3, x + 0.3, 4.2, 5.4, -109.2, -108.6);
    return [lamp(this.group, x - 0.32, 5.05, -108.9), lamp(this.group, x - 0.32, 4.55, -108.9)];
  }

  /** The train's outline on the ground, for people and cars to stay out of. */
  boxes(): AABB[] {
    return this.cars.filter((c) => c.visible).map((c) => ({
      minX: c.position.x - CARRIAGE / 2, maxX: c.position.x + CARRIAGE / 2, minZ: TRACK_Z - 1.45, maxZ: TRACK_Z + 1.45,
    }));
  }

  /** Where a passenger sits: in the second carriage. */
  get seat() {
    return { x: this.cars[1]!.position.x, y: 2.2, z: TRACK_Z, yaw: Math.PI / 2 };
  }

  get canBoard() {
    return !this.riding && this.state.phase === 'dwell';
  }

  enter() {
    if (!this.canBoard) return false;
    this.riding = true;
    this.left = false;
    this.ops.hurry();
    this.calls.push('Welcome aboard the KAIRO loop.');
    return true;
  }

  skip() {
    if (this.riding) {
      this.ops.skip();
      this.left = true;
    }
  }

  /** The next announcement not yet heard, or null. */
  announcement(): string | null {
    return this.calls.shift() ?? null;
  }

  /**
   * `person` is the player on the ground; `vehicles` are the cars. Returns true on the
   * step in which a ride ends, back at the platform.
   */
  update(dt: number, person: { x: number; z: number } | null, vehicles: readonly TrafficCar[]) {
    this.time += dt;
    this.state = this.ops.update(dt, {
      express: this.riding,
      personX: !this.riding && person && Math.abs(person.z - TRACK_Z) < 1.8 ? person.x : null,
      crossingBusy: vehicles.some((v) => fouls(v.position.x, v.position.z, VEHICLES[v.kind].halfExtents[2])),
    });
    const { phase } = this.state;
    if (phase !== this.phase) {
      const near = this.riding || (person !== null && Math.hypot(person.x - PLATFORM_SPOT.x, person.z - PLATFORM_SPOT.z) < 70);
      if (near && phase === 'approaching') this.calls.push('The train is arriving. Please stand behind the yellow line.');
      if (near && phase === 'closing') this.calls.push('Doors closing.');
      this.phase = phase;
      this.phaseTime = 0;
    }
    this.phaseTime += dt;
    if (this.riding && phase === 'departing') this.left = true;
    this.draw();
    if (this.riding && this.left && phase === 'dwell') {
      this.riding = false;
      return true;
    }
    return false;
  }

  private draw() {
    const { phase, front, doors, barrier, crossingClosed, homeGreen, starterGreen, eta } = this.state;
    this.cars.forEach((car, i) => {
      car.position.x = front - CARRIAGE / 2 - i * PITCH;
      car.visible = phase !== 'away' && car.position.x > WEST_PORTAL + 2 && car.position.x < EAST_PORTAL - 2;
      this.doors[i]!.forEach((leaf, side) => { leaf.position.x = (side ? 1 : -1) * (0.45 + doors * 0.85); });
    });
    for (const arm of this.arms) arm.pivot.rotation.z = arm.up * (1 - barrier);
    const flash = Math.floor(this.time * 2) % 2;
    this.crossingLamps.forEach((m, i) => m.color.setHex(crossingClosed && i % 2 === flash ? 0xff2d20 : 0x3a1512));
    for (const [lamps, green] of [[this.home, homeGreen], [this.starter, starterGreen]] as const) {
      lamps[0]!.color.setHex(green ? 0x331512 : 0xff2d20);
      lamps[1]!.color.setHex(green ? 0x2ee05a : 0x10301a);
    }

    const status = phase === 'dwell' || phase === 'opening' ? 'BOARDING' : phase === 'closing' ? 'DOORS CLOSING'
      : phase === 'approaching' ? 'ARRIVING' : `IN ${Math.ceil(eta / 10) * 10} SEC`;
    if (status !== this.shown) {
      this.shown = status;
      this.board.write(['DEPARTURES', 'KAIRO LOOP · PLATFORM 1', status]);
    }

    // Passengers step off and walk to the station doors, then others come out to board.
    const standing = phase === 'dwell';
    this.people.forEach((person, i) => {
      const off = i < 3;
      const t = (this.phaseTime - (off ? i * 0.8 : 8 + (i - 3) * 1.2)) / 9;
      person.visible = standing && t > 0 && t < 1;
      if (!person.visible) return;
      const doorX = PLATFORM_STOP - CARRIAGE / 2 - (1 + (i % 2)) * PITCH + (i % 3) * 0.3;
      const k = off ? t : 1 - t;
      person.position.set(doorX + (DOOR.x - doorX) * k, GROUND, TRACK_Z + 1.8 + (DOOR.z - TRACK_Z - 1.8) * k);
    });
  }
}

