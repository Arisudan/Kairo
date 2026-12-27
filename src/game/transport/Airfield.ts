import type { WeatherKind } from '../core/types.ts';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAGGAGE, BAY, CARGO_DESK, CHECK_IN, GATE, ISLAND_BOARD, ISLAND_STAND, PARKED_STANDS, RAMP_POST, STANDS, STAND_Z, TERMINAL } from '../../data/airportPlan.ts';
import { CARGO_RUNS } from '../../data/deliveryRuns.ts';
import { AirportDressing } from './AirportDressing.ts';
import { Dispatch } from './Dispatch.ts';
import { TerminalBay } from './TerminalBay.ts';
import { listing, type Listing } from './FlightBoard.ts';
import { AirportOps, FLIGHT_LEGS, roundTrip, Runway, TO_ISLAND, TO_MAINLAND, type FlightState } from './AirportOps.ts';

const GROUND = 0.17;
type IslandId = 'main_city' | 'contributor_island';

/** Where the player presses E: the desk and gate in the terminal, and beside the plane on the island. */
export type AirSpot = 'check-in' | 'gate' | 'island' | 'baggage' | 'cargo' | 'ramp';
export const AIR_SPOTS: Record<AirSpot, { x: number; z: number }> = { 'check-in': CHECK_IN, gate: GATE, island: ISLAND_BOARD, baggage: BAGGAGE, cargo: CARGO_DESK, ramp: RAMP_POST };

/** Seconds left clear between runway movements in poor weather. */
const GAPS: Partial<Record<WeatherKind, number>> = { fog: 20, rain: 10 };

/** What the loudspeakers say as each part of a flight begins. */
const CALLS: Partial<Record<FlightState['phase'], (to: string) => string>> = {
  pushback: (to) => `Cabin crew, doors closed. Pushing back for ${to}.`,
  'taxi-out': () => 'Taxiing to runway. Please keep your seat belt fastened.',
  takeoff: (to) => `Cleared for take-off. Next stop, ${to}.`,
  landing: (to) => `Ladies and gentlemen, we are now landing at ${to}.`,
};

export const airSpotAt = (p: { x: number; z: number }, reach = 3): AirSpot | null =>
  (Object.keys(AIR_SPOTS) as AirSpot[]).find((id) => Math.hypot(p.x - AIR_SPOTS[id].x, p.z - AIR_SPOTS[id].z) < reach) ?? null;

/**
 * KAIRO Airport's aircraft: two flying their own rounds from gates A and B, and the island
 * service at gate C, which waits wherever the player is and carries them across.
 */
export class Airfield {
  readonly group = new Group();
  readonly runway = new Runway();
  private readonly ops = new AirportOps(FLIGHT_LEGS, true, this.runway);
  private readonly shuttle = new AirportOps(roundTrip(STANDS[0]), true, this.runway);
  private readonly other = new Group();
  private readonly parked: Group[] = [];
  private readonly flyer = new Group();
  private readonly service = new Group();
  private readonly roof = new Group();
  private bay: TerminalBay | null = null;
  private trip: { to: IslandId; ops: AirportOps } | null = null;
  flight: FlightState | null = null;
  /** The gate A aircraft. */
  second: FlightState | null = null;
  /** The passenger's flight while there is one. */
  ride: FlightState | null = null;
  /** True once the player holds a boarding pass. */
  checkedIn = false;
  /** A checked bag is on the carousel. */
  bagWaiting = false;
  private bagAboard = false;
  /** A load of air freight is at the cargo desk. */
  freightWaiting = true;
  /** How many loads have come in, which also says what the latest one is. */
  arrivals = 0;
  private parkedAtGate = [true, true];
  readonly dispatch = new Dispatch();
  private readonly dressing = new AirportDressing();
  private called = '';
  private readonly calls: string[] = [];

  constructor() {
    this.group.name = 'Airfield';
    for (const plane of [this.other, this.flyer, this.service]) {
      plane.rotation.order = 'YXZ';
      this.group.add(plane);
    }
    this.moor('main_city');
    for (const x of PARKED_STANDS) {
      const laidOver = new Group();
      laidOver.position.set(x, GROUND, STAND_Z);
      this.parked.push(laidOver);
      this.group.add(laidOver);
    }
    // The terminal's roof lifts away when the player is under it.
    const { minX, maxX, minZ, maxZ } = TERMINAL;
    const slab = (color: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      const mesh = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new MeshStandardMaterial({ color, roughness: 0.85 }));
      mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      this.roof.add(mesh);
    };
    // The bay at gate C has its own glass wall and roof, so both are left open there. Each is
    // still drawn as one mesh.
    const cut = (color: number, parts: [x0: number, x1: number, z0: number, z1: number][], y0: number, y1: number) => {
      const boxes = parts.map(([x0, x1, z0, z1]) => new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
      const mesh = new Mesh(mergeGeometries(boxes), new MeshStandardMaterial({ color, roughness: 0.85 }));
      boxes.forEach((box) => box.dispose());
      mesh.castShadow = mesh.receiveShadow = true;
      this.roof.add(mesh);
    };
    cut(0x2c6e7a, [
      [minX - 0.4, BAY.minX, minZ - 0.4, maxZ + 0.4],
      [BAY.maxX, maxX + 0.4, minZ - 0.4, maxZ + 0.4],
      [BAY.minX, BAY.maxX, minZ + BAY.depth, maxZ + 0.4],
    ], 4.3, 4.7);
    cut(0xe9e4da, [[minX, BAY.minX, minZ, minZ + 0.5], [BAY.maxX, maxX, minZ, minZ + 0.5]], 2.2, 4.3);
    slab(0xe9e4da, minX, maxX, 2.2, 4.3, maxZ - 0.5, maxZ);
    slab(0xe9e4da, minX, minX + 0.5, 2.2, 4.3, minZ + 0.5, maxZ - 0.5);
    slab(0xe9e4da, maxX - 0.5, maxX, 2.2, 4.3, minZ + 0.5, maxZ - 0.5);
    for (let x = minX + 2; x < maxX - 3; x += 4) slab(0x35586b, x, x + 2, 2.6, 3.6, maxZ - 0.5, maxZ + 0.06);
    this.group.add(this.roof);
    this.roof.add(this.dressing.roofSigns);
    this.group.add(this.dressing.group);
  }

  get flying() {
    return this.trip !== null;
  }

  /** The load the cargo desk has, or had last. */
  get freight() {
    return CARGO_RUNS[this.arrivals % CARGO_RUNS.length]!;
  }

  /** Takes up the cargo desk where the save left it. */
  restoreFreight(saved?: { arrivals: number; waiting: boolean }) {
    if (!saved) return;
    this.arrivals = saved.arrivals;
    this.freightWaiting = saved.waiting;
  }

  get destination(): IslandId | null {
    return this.trip?.to ?? null;
  }

  /** Stands the island service at one end, ready to leave. */
  moor(island: IslandId) {
    // A bag checked for the flight out comes back with the flight home.
    if (this.trip?.to === 'main_city' && island === 'main_city' && this.bagAboard) {
      this.bagWaiting = true;
      this.bagAboard = false;
      this.calls.push('Your bag is on the carousel in the arrivals hall.');
    }
    this.trip?.ops.skip();
    this.trip = null;
    this.ride = null;
    const at = island === 'main_city' ? { x: STANDS[2], z: STAND_Z } : ISLAND_STAND;
    this.service.position.set(at.x, GROUND, at.z);
    this.service.rotation.set(0, 0, 0);
  }

  depart(to: IslandId) {
    if (this.trip) return false;
    this.trip = { to, ops: new AirportOps(to === 'contributor_island' ? TO_ISLAND : TO_MAINLAND, false, this.runway) };
    this.bagAboard ||= this.checkedIn;
    this.checkedIn = false;
    return true;
  }

  showMarks(spots: { x: number; z: number }[]) {
    this.dressing.showMarks(spots);
  }

  /** The aircraft standing at gates A and B, for whoever works on them. */
  get stands() {
    return [
      { code: 'KA 317', gate: 'A', x: STANDS[0]!, state: this.second },
      { code: 'KA 204', gate: 'B', x: STANDS[1]!, state: this.flight },
    ];
  }

  /** The three flights, for the board. */
  listings(): Listing[] {
    const waiting: FlightState = {
      phase: 'gate', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, gearDown: true, visible: true, held: false, done: false, atGate: null, queued: false,
    };
    const island = this.trip?.to === 'main_city' ? 'KAIRO Central' : 'Contributor Island';
    return [
      { code: 'KA 101', to: island, gate: 'C', state: this.ride ?? waiting, untilPushback: this.ride ? null : 0, untilParked: this.trip?.ops.untilParked ?? 0 },
      { code: 'KA 204', to: 'Coast tour', gate: 'B', state: this.flight ?? waiting, untilPushback: this.ops.untilPushback, untilParked: this.ops.untilParked },
      { code: 'KA 317', to: 'Sea loop', gate: 'A', state: this.second ?? waiting, untilPushback: this.shuttle.untilPushback, untilParked: this.shuttle.untilParked },
    ];
  }

  /** The next announcement not yet heard, or null. */
  announcement(): string | null {
    return this.calls.shift() ?? null;
  }

  skip() {
    this.trip?.ops.skip();
  }

  /** If the model fails to load, plain stand-ins are used. `low` is for phones. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string, low = false) {
    let model: Object3D;
    try {
      model = (await loader.loadAsync(`${base}/models/vehicles/airliner.glb`)).scene;
    } catch (error) {
      console.warn('KAIRO: using a placeholder aircraft', error);
      model = new Mesh(new BoxGeometry(3.5, 3.5, 32).translate(0, 3.3, 0), new MeshStandardMaterial({ color: 0xf5f5f0 }));
    }
    model.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
    });
    for (const plane of [this.other, this.flyer, this.service, ...this.parked]) plane.add(model.clone(true));
    // Built here, after the first frame, so it adds nothing to the synchronous start-up.
    this.bay = new TerminalBay(low);
    this.group.add(this.bay.group);
    this.roof.add(this.bay.upper);
  }

  update(dt: number, person: { x: number; z: number }, intruder: { x: number; z: number } | null = null, hour = 12, weather: WeatherKind = 'sunny') {
    const gap = GAPS[weather] ?? 0;
    if (gap && gap !== this.runway.gap) this.calls.push(`Poor visibility (${weather}): flights are spaced further apart. Expect delays.`);
    this.runway.gap = gap;
    this.runway.update(dt);
    this.roof.visible = !(person.x > TERMINAL.minX - 1 && person.x < TERMINAL.maxX + 1 &&
      person.z > TERMINAL.minZ - 1 && person.z < TERMINAL.maxZ + 1);
    this.ride = this.trip?.ops.update(dt) ?? null;
    if (this.ride) pose(this.service, this.ride);
    // The scheduled aircraft gives way to the island service, or to the player on foot.
    this.flight = this.ops.update(dt, this.ride ?? person);
    pose(this.flyer, this.flight);
    this.second = this.shuttle.update(dt, this.ride ?? person);
    pose(this.other, this.second);
    const atGate = this.flight.atGate !== null;
    // Either scheduled flight coming in brings freight.
    [this.flight, this.second].forEach((state, i) => {
      const parked = state.atGate !== null;
      if (parked && !this.parkedAtGate[i]) {
        this.arrivals++;
        this.freightWaiting = true;
      }
      this.parkedAtGate[i] = parked;
    });
    this.dispatch.update(dt, this.flight, intruder);
    // Nothing else moves while the crews are round an aircraft.
    if (this.dispatch.emergency && atGate) this.runway.claim(this.dispatch, true);
    else this.runway.release(this.dispatch);
    const radio = this.dispatch.announcement();
    if (radio) this.calls.push(radio);
    const holding = this.ride?.queued && this.ride.phase === 'pushback';
    const call = this.ride && this.trip
      ? holding ? () => 'Holding at the gate for other traffic.' : CALLS[this.ride.phase]
      : undefined;
    const key = this.ride ? `${this.ride.phase}${holding ? ' holding' : ''}` : '';
    if (key !== this.called) {
      this.called = key;
      if (call) this.calls.push(call(this.trip!.to === 'main_city' ? 'KAIRO Airport' : 'Contributor Island'));
    }
    // Docked only while the island service stands at the mainland gate.
    this.bay?.update(dt, !this.trip && this.service.position.z === STAND_Z, hour);
    this.dressing.update(dt, this.flight, this.ride, this.bagWaiting, this.second);
    this.dressing.showBoard(this.listings().map((flight) => listing(flight, hour)));
    this.dressing.showCrews(this.dispatch.poses, this.dispatch.emergency);
    this.dressing.showFreight(this.freightWaiting);
  }
}

function pose(plane: Group, flight: FlightState) {
  plane.visible = flight.visible;
  plane.position.set(flight.x, GROUND + flight.y, flight.z);
  // The model's nose is +Z, so raising it is a negative turn about X.
  plane.rotation.set(-flight.pitch, flight.yaw, 0);
  const gear = plane.getObjectByName('Gear');
  if (gear) gear.visible = flight.gearDown;
}
