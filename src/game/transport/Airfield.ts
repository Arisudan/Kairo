import type { WeatherKind } from '../core/types.ts';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BAGGAGE, CARGO_DESK, CHECK_IN, GATE, KIOSKS, ISLAND_BOARD, ISLAND_STAND, RAMP_POST, STANDS, STAND_Z } from '../../data/airportPlan.ts';
import { CARGO_RUNS } from '../../data/deliveryRuns.ts';
import { AirportDressing } from './AirportDressing.ts';
import { AirportLife, type Arrival } from './AirportLife.ts';
import { Dispatch } from './Dispatch.ts';
import { AirportScene } from '../airport/AirportScene.ts';
import type { Surfaces } from '../airport/surfaces.ts';
import { listing, type Listing } from './FlightBoard.ts';
import { AirportOps, FLIGHT_LEGS, roundTrip, Runway, TO_ISLAND, TO_MAINLAND, type FlightState } from './AirportOps.ts';

const GROUND = 0.17;
type IslandId = 'main_city' | 'contributor_island';

/** Where the player presses E: the desk and gate in the terminal, and beside the plane on the island. */
export type AirSpot = 'check-in' | 'kiosk' | 'gate' | 'island' | 'baggage' | 'cargo' | 'ramp';
export const AIR_SPOTS: Record<Exclude<AirSpot, 'kiosk'>, { x: number; z: number }> = { 'check-in': CHECK_IN, gate: GATE, island: ISLAND_BOARD, baggage: BAGGAGE, cargo: CARGO_DESK, ramp: RAMP_POST };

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
  (KIOSKS.xs.some((x) => Math.hypot(p.x - x, p.z - KIOSKS.z - 0.8) < 1.3) ? 'kiosk' : null)
  ?? (Object.keys(AIR_SPOTS) as (keyof typeof AIR_SPOTS)[]).find((id) => Math.hypot(p.x - AIR_SPOTS[id].x, p.z - AIR_SPOTS[id].z) < reach) ?? null;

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
  private readonly flyer = new Group();
  private readonly service = new Group();
  private trip: { to: IslandId; ops: AirportOps } | null = null;
  flight: FlightState | null = null;
  /** The gate A aircraft. */
  second: FlightState | null = null;
  /** The passenger's flight while there is one. */
  ride: FlightState | null = null;
  /** True once the player holds a boarding pass. */
  checkedIn = false;
  /** A bag went in at the desk; the kiosks take none. */
  bagDropped = false;
  /** A checked bag is on the carousel. */
  bagWaiting = false;
  private bagAboard = false;
  /** A load of air freight is at the cargo desk. */
  freightWaiting = true;
  /** How many loads have come in, which also says what the latest one is. */
  arrivals = 0;
  private parkedAtGate = [true, true];
  /** Whether the aircraft of gates D to F stand at them, and whether one is on the island's stand. */
  docked: boolean[] = [true, true, true];
  islandTaken = false;
  /** The airliners players may board, in the order of `BOARDABLE`, for their marshallers. */
  boardable: readonly Arrival[] = [];
  readonly dispatch = new Dispatch();
  private readonly dressing = new AirportDressing();
  readonly life = new AirportLife();
  /** The buildings, paving and bridges, which are made as the player comes near. */
  readonly airport: AirportScene;
  private polish: Surfaces | null = null;
  private called = '';
  private readonly calls: string[] = [];

  /** `low` is for phones. */
  constructor(low = false) {
    this.group.name = 'Airfield';
    this.airport = new AirportScene(low, (s) => {
      this.dressing.dress(s);
      this.polish = s;
      this.shine();
    });
    for (const plane of [this.other, this.flyer, this.service]) {
      plane.rotation.order = 'YXZ';
      this.group.add(plane);
    }
    this.moor('main_city');
    this.group.add(this.airport.group);
    this.group.add(this.dressing.group, this.life.group);
  }

  /** The aircraft reflect the same sky as the terminal's glass, once both have been made. */
  private shine() {
    if (!this.polish?.env) return;
    this.service.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial) || o.material.envMap) return;
      o.material.envMap = this.polish!.env;
      o.material.needsUpdate = true;
      this.polish!.reflective.push(o.material);
    });
  }

  /** The airport's materials, once they have been made. */
  get paint() {
    return this.polish;
  }

  /** The scheduled aircraft, as boxes for a pilot to keep clear of. */
  hulls() {
    return [this.other, this.flyer, this.service].filter((p) => p.visible).flatMap(({ position: p, rotation }) => [
      { x: p.x, z: p.z, yaw: rotation.y, halfWidth: 1.9, halfLength: 16, y0: p.y, y1: p.y + 5 },
      { x: p.x, z: p.z, yaw: rotation.y, halfWidth: 15, halfLength: 3, y0: p.y + 1.6, y1: p.y + 3.4 },
    ]);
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
    // With the island's only stand taken it waits at home.
    const at = island === 'main_city' || this.islandTaken ? { x: STANDS[2]!, z: STAND_Z } : ISLAND_STAND;
    this.service.position.set(at.x, GROUND, at.z);
    this.service.rotation.set(0, 0, 0);
  }

  /** Gives a boarding pass, and at the desk takes the bag. Says what happened. */
  checkIn(at: 'desk' | 'kiosk'): string {
    const had = this.checkedIn;
    this.checkedIn = true;
    if (at === 'desk') {
      this.bagDropped = true;
      return 'Checked in and bag dropped. Flight KA 101: go through security to gate C.';
    }
    return had ? 'You already have your boarding pass. Flight KA 101 leaves from gate C.'
      : 'Boarding pass printed, hand luggage only. Flight KA 101: go through security to gate C.';
  }

  depart(to: IslandId) {
    if (this.trip) return false;
    this.trip = { to, ops: new AirportOps(to === 'contributor_island' ? TO_ISLAND : TO_MAINLAND, false, this.runway) };
    this.bagAboard ||= this.bagDropped;
    this.checkedIn = this.bagDropped = false;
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

  /** If the model fails to load, plain stand-ins are used. */
  async load(loader: Pick<GLTFLoader, 'loadAsync'>, base: string) {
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
    for (const plane of [this.other, this.flyer, this.service]) plane.add(model.clone(true));
    this.shine();
  }

  update(dt: number, person: { x: number; z: number }, intruder: { x: number; z: number } | null = null, hour = 12, weather: WeatherKind = 'sunny', eye: { x: number; y: number; z: number } = { ...person, y: 60 }) {
    const gap = GAPS[weather] ?? 0;
    if (gap && gap !== this.runway.gap) this.calls.push(`Poor visibility (${weather}): flights are spaced further apart. Expect delays.`);
    this.runway.gap = gap;
    this.runway.update(dt);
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
    // Each bridge is docked only while its aircraft stands there: gates A and B by their own
    // timetable, gate C while the island service is on the mainland.
    this.airport.update(dt, person, eye, [this.second.atGate !== null, atGate, !this.trip && this.service.position.z === STAND_Z, ...this.docked], hour);
    this.dressing.update(dt, this.flight, this.ride, this.bagWaiting, this.second);
    // Gate A, gate B, then the island service at gate C.
    const atC = !this.trip && this.service.position.z === STAND_Z ? { x: STANDS[2]!, z: STAND_Z, atGate: 'C' } : this.ride;
    this.life.update(dt, eye, Math.hypot(person.x - 40, person.z + 640) < 900, [this.second, this.flight, atC, ...this.boardable]);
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
