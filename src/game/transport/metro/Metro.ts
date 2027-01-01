/**
 * The metro as the game sees it: line M1 with its trains, passengers, stations and sounds, the
 * prompts for what the player can do there, and the shared looks the city ring uses as well.
 */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { M1_CARS, M1_LENGTH, M1_TRAINS, PLATFORM, SOUTH_TRAIN, STATIONS, WIRE, type StationPlan } from '../../../data/metroPlan.ts';
import type { RailSim, Train, TrainPhase } from '../RailSim.ts';
import { BRAKE, PICK_UP } from '../RailSim.ts';
import { CARS, CAB_DOOR, CAR_LENGTH, carPose, dockedAt, seatPose } from './consist.ts';
import { Looks } from './looks.ts';
import { detail, MetroCars, poseGraph, slide, CAB, CAR_FLOOR, CAR_TOP, type MetroCar } from './MetroTrain.ts';
import { MetroLine } from './MetroLine.ts';
import { MetroRide } from './MetroRide.ts';
import type { MetroSound } from './MetroSound.ts';
import { Passengers } from './Passengers.ts';
import { People } from './People.ts';
import { besideDoor, doorAt, entranceOf, stationHere, type Spot } from './walkways.ts';

/** `hold`: E held for a while does this, as at a locked cab door. */
export type MetroAction = { label: string; run?: () => void; hold?: () => void };
/** The cab door sits mid-cab on the platform side; a person outside it stands this close. */
const CAB_SIDE = (CAB_DOOR + M1_LENGTH / 2) / 2;
const CAB_REACH = 2.2;
/** The cab door's swing when open, in radians about its hinge. */
const CAB_SWING = -1.5;
const CAB_DOOR_WIDTH = 1;

/** The leading car's cab door: a panel on the platform side, hinged at its near end. */
function cabDoor(car: MetroCar, middle: number): Group {
  const hinge = new Group();
  hinge.position.set(-1.1, CAR_FLOOR, CAB_SIDE - middle - CAB_DOOR_WIDTH / 2);
  const panel = new Mesh(new BoxGeometry(0.1, 2.1, CAB_DOOR_WIDTH), new MeshStandardMaterial({ color: 0x3a4250, roughness: 0.5 }));
  panel.position.set(0, 1.05, CAB_DOOR_WIDTH / 2);
  hinge.add(panel);
  car.group.add(hinge);
  return hinge;
}
export type MetroStatus = { title: string; lines: string[] };
const kmh = (speed: number) => Math.round(speed * 3.6);

/** Lights the end lamps for the way a train is heading and lifts its pantograph to the wire. */
export function dressCar(car: MetroCar, train: Train, lights: boolean, time: number) {
  for (const { mesh, end, tail } of car.lamps) mesh.visible = lights && tail === (end < 0);
  if (car.pantograph) {
    // It rides the wire: a little livelier the faster it goes.
    const bounce = Math.sin(time * 21) * 0.006 * Math.min(1, train.speed / 10);
    const base = CAR_TOP + 0.02;
    poseGraph(car.pantograph, 0.3 + (WIRE - base - 0.3 + bounce) * train.pantograph);
  }
}

export class Metro {
  readonly group = new Group();
  readonly looks = new Looks();
  readonly cars = new MetroCars(this.looks);
  readonly line = new MetroLine(this.looks);
  readonly trains: Train[];
  readonly ride: MetroRide;
  readonly passengers: Passengers;
  /** Set by the game once there is sound. */
  sound: MetroSound | null = null;
  /** Takes the controls of a train; the railway supplies it. */
  drive: (train: Train) => void = () => {};
  /** Told when a train's cab door is forced. */
  breakInto: (train: Train) => void = () => {};
  /** The trains whose cab door is forced open; the rest are locked. */
  private readonly opened = new Set<Train>();
  private readonly doors = new Map<Train, { hinge: Group; swing: number }>();
  /** Headlights of the train being driven. */
  lights = true;
  private readonly people: People;
  private readonly sets: { train: Train; cars: MetroCar[] }[];
  /** The south shuttle: drawn and run, but it takes no passengers yet. */
  readonly shuttle: { train: Train; cars: MetroCar[] }[];
  private readonly phases = new Map<Train, TrainPhase>();
  private readonly calls: string[] = [];
  private readonly last = new Map<Train, number>();
  private time = 0;

  constructor(private readonly sim: RailSim) {
    this.group.name = 'Metro';
    this.trains = sim.trains.filter((t) => M1_TRAINS.some((plan) => plan.id === t.plan.id));
    this.ride = new MetroRide(sim, this.trains);
    this.passengers = new Passengers(this.trains);
    this.people = new People(this.passengers);
    this.sets = this.trains.map((train) => ({
      train,
      cars: CARS.map(({ cabAt }, i) => this.cars.build({ length: CAR_LENGTH, cabAt, pantograph: i === Math.floor(M1_CARS / 2) })),
    }));
    this.shuttle = sim.trains.filter((t) => t.plan.id === SOUTH_TRAIN.id).map((train) => ({
      train,
      cars: CARS.map(({ cabAt }, i) => this.cars.build({ length: CAR_LENGTH, cabAt, pantograph: i === Math.floor(M1_CARS / 2) })),
    }));
    for (const { cars } of [...this.sets, ...this.shuttle]) for (const car of cars) this.group.add(car.group);
    for (const { train, cars } of this.sets) this.doors.set(train, { hinge: cabDoor(cars[0]!, CARS[0]!.middle), swing: 0 });
    this.group.add(this.line.group, this.people.group);
    for (const t of this.trains) this.phases.set(t, t.phase);
  }

  get aboard() {
    return this.ride.aboard || this.ride.lifting;
  }

  /** Where a driver who has been put off the train is set down: the platform of the station last boarded. */
  get respawn(): Spot {
    return besideDoor(this.ride.from, 0);
  }

  /** Whether a train's cab door has been forced open. */
  cabOpen(train: Train) {
    return this.opened.has(train);
  }

  /** The cab door is locked again: the train is handed back. */
  lockCab(train: Train) {
    this.opened.delete(train);
  }

  private breakIn(train: Train): MetroAction {
    return { label: 'Hold E to break in', hold: () => {
      this.opened.add(train);
      this.breakInto(train);
    } };
  }

  /** The locked cab door of a train docked beside this spot on a platform, or null. */
  private outsideCab(p: Spot): MetroAction | null {
    for (const station of STATIONS) {
      const train = this.ride.waiting(station);
      if (!train) continue;
      const spot = besideDoor(station, CAB_SIDE * station.mouth);
      if (Math.hypot(p.x - spot.x, p.z - spot.z) > CAB_REACH || p.y < PLATFORM.top - 0.5) continue;
      if (!this.opened.has(train)) return this.breakIn(train);
      return { label: 'Step into the cab', run: () => {
        this.ride.board(train, station, CAB_SIDE * station.mouth);
        this.drive(train);
      } };
    }
    return null;
  }

  announcement(): string | null {
    return this.calls.shift() ?? null;
  }

  private other(station: StationPlan) {
    return STATIONS.find((s) => s !== station)!;
  }

  /** The station a running train is making for, or the one it will leave for. */
  bound(train: Train): StationPlan {
    const at = train.plan.stops[train.stop]!.id;
    const station = STATIONS.find((s) => s.id === at)!;
    return train.phase === 'running' ? station : this.other(station);
  }

  /** Seconds until a train stands at a station, soonest first. */
  due(station: StationPlan) {
    return this.trains.map((train) => ({ train, seconds: this.sim.eta(train, train.plan.stops.findIndex((s) => s.id === station.id)) }))
      .sort((a, b) => a.seconds - b.seconds);
  }

  private departures(station: StationPlan): string[] {
    const to = this.other(station).name;
    if (!this.sim.live) return ['M1  SERVICE SUSPENDED', 'No traction power'];
    return ['M1', ...this.due(station).map(({ train, seconds }) => {
      const when = seconds > 0 ? (seconds < 50 ? `${Math.max(5, Math.ceil(seconds / 5) * 5)} sec` : `${Math.ceil(seconds / 60)} min`)
        : dockedAt(train) ? 'Boarding' : train.phase === 'closing' ? 'Departing' : 'Arriving';
      return `${to}   ${when}`;
    })];
  }

  /** What pressing E does here, or a note with nothing to press. Null when the metro has no part in it. */
  action(p: Spot): MetroAction | null {
    const { ride } = this;
    if (ride.lifting) return { label: '' };
    const cab = ride.train ? null : this.outsideCab(p);
    if (cab) return cab;
    if (ride.train) {
      const { train } = ride;
      if (ride.seat !== null) return { label: 'Stand up', run: () => ride.stand() };
      if (ride.atCab) {
        if (!this.opened.has(train)) return dockedAt(train) ? this.breakIn(train) : { label: '' };
        return dockedAt(train) ? { label: "Take the driver's seat", run: () => this.drive(train) }
          : { label: '' };
      }
      const seat = ride.freeSeat(this.passengers.taken(train));
      if (seat !== null) return { label: 'Sit down', run: () => ride.sit(seat) };
      return { label: '' };
    }
    const lift = ride.liftAt(p);
    if (lift) {
      const state = ride.lifts[lift.index]!;
      const moving = state.at !== state.to;
      return moving ? { label: '' } : {
        label: state.at === lift.floor ? `Lift ${lift.floor ? 'down to the street' : 'up to the platform'}` : 'Call the lift',
        run: () => void ride.press(lift.index, lift.floor),
      };
    }
    if (!ride.upstairs(p)) return null;
    if (ride.switchAt(p)) {
      return {
        label: this.sim.live ? 'Isolate traction power' : 'Restore traction power',
        run: () => {
          this.sim.live = !this.sim.live;
          this.calls.push(this.sim.live ? 'Traction power restored. Metro services are resuming.' : 'Traction power is off. Trains cannot leave.');
        },
      };
    }
    const here = stationHere(p)!;
    const door = doorAt(here.u, 1.4);
    const train = ride.waiting(here.station);
    if (train && door !== null && here.v * here.station.side > 1.8) {
      return { label: `Board the metro to ${this.other(here.station).name}`, run: () => ride.board(train, here.station, door) };
    }
    return { label: '' };
  }

  /** What the panel says, on a platform or aboard; null elsewhere. */
  status(p: Spot, mode: 'driver' | 'passenger'): MetroStatus | null {
    const power = this.sim.live ? 'Power on' : 'Power off';
    const { train } = this.ride;
    if (train) {
      const to = this.bound(train);
      const near = train.phase === 'running' && this.sim.gap(train, train.s, train.plan.stops[train.stop]!.s) < 160;
      const doing = train.phase === 'running' ? (train.held ? 'Held at a signal' : near ? 'Approaching' : 'Next station')
        : train.phase === 'closing' ? 'Doors closing for' : 'Boarding for';
      return {
        title: `${doing} ${to.name}`,
        lines: [`M1 · ${kmh(train.speed)} km/h · doors ${train.doors > 0 ? 'open' : 'closed'} · ${power} · ${mode}`],
      };
    }
    const here = stationHere(p, 4);
    if (!here) return null;
    const to = this.other(here.station);
    const [next] = this.due(here.station);
    const when = next!.seconds > 0 ? `in ${Math.ceil(next!.seconds / 5) * 5} s` : dockedAt(next!.train) ? 'boarding now' : 'at the platform';
    return { title: `${here.station.name} · Metro M1`, lines: [`Platform 1 to ${to.name}: ${this.sim.live ? when : 'suspended, no power'}`] };
  }

  /** The driver's eye, at the desk. */
  eye(train: Train) {
    const front = CARS[0]!;
    const at = carPose(train.plan.line, train.s, front.middle, CAR_LENGTH);
    const on = CAR_LENGTH / 2 - CAB + 1.3;
    return { x: at.x + Math.sin(at.yaw) * on, y: at.y + 2.42, z: at.z + Math.cos(at.yaw) * on, yaw: at.yaw };
  }

  /** Where someone who closes the game here should find themselves. */
  get safeSpot(): Spot | null {
    return this.aboard ? entranceOf(this.ride.from) : null;
  }

  update(dt: number, eye: Spot, dark: number, wet: number, drivenPower: number | null) {
    this.time += dt;
    this.looks.update(dt, dark, wet);
    this.looks.driving = drivenPower !== null;
    this.passengers.step(dt, this.ride.aboard ? null : eye);
    this.people.update(dt, eye);
    this.line.way.update(eye.x, eye.z);
    this.line.update(this.sim);
    this.line.stations.forEach((station, i) => {
      const train = this.trains.find((t) => t.phase !== 'running' && t.plan.stops[t.stop]!.id === station.plan.id);
      station.update(dt, eye, train?.doors ?? 0, this.ride.liftHeight(i), this.departures(station.plan));
    });
    for (const [train, door] of this.doors) {
      door.swing += ((this.opened.has(train) ? CAB_SWING : 0) - door.swing) * Math.min(1, dt * 4);
      door.hinge.rotation.y = door.swing;
    }
    let nearest = { far: Infinity, train: this.trains[0]! };
    for (const { train, cars } of this.sets) {
      const to = `M1  ${this.bound(train).name}`;
      let close = Infinity;
      cars.forEach((car, i) => {
        const at = carPose(train.plan.line, train.s, CARS[i]!.middle, CAR_LENGTH);
        car.group.position.set(at.x, at.y, at.z);
        car.group.rotation.set(-(at.pitch ?? 0), at.yaw, 0, 'YXZ'); // the body follows the slope of the rails, nose down when they fall
        const far = Math.hypot(at.x - eye.x, at.z - eye.z);
        close = Math.min(close, far);
        detail(car, far);
        // The platform is on the left of a train at both stations.
        slide(car, train.doors, 0);
        car.display?.write(to);
        dressCar(car, train, this.ride.driving && this.ride.train === train ? this.lights : true, this.time);
      });
      if (close < nearest.far) nearest = { far: close, train };
      this.hear(train, close, eye);
    }
    for (const { train, cars } of this.shuttle) {
      cars.forEach((car, i) => {
        const at = carPose(train.plan.line, train.s, CARS[i]!.middle, CAR_LENGTH);
        car.group.position.set(at.x, at.y, at.z);
        car.group.rotation.set(-(at.pitch ?? 0), at.yaw, 0, 'YXZ');
        detail(car, Math.hypot(at.x - eye.x, at.z - eye.z));
        car.display?.write('M1  South');
        dressCar(car, train, true, this.time);
      });
    }
    const { train, far } = nearest;
    const before = this.last.get(train) ?? train.speed;
    const pull = dt > 0 ? (train.speed - before) / dt : 0;
    for (const t of this.trains) this.last.set(t, t.speed);
    this.sound?.update(train.speed, drivenPower ?? Math.max(-1, Math.min(1, pull > 0 ? pull / PICK_UP : pull / BRAKE)), far, this.ride.aboard);
  }

  /** Doors, chimes and calls as a train's state changes, for those near enough to hear. */
  private hear(train: Train, far: number, eye: Spot) {
    const before = this.phases.get(train);
    if (before === train.phase) return;
    this.phases.set(train, train.phase);
    const mine = this.ride.train === train;
    const platform = far < 45 && eye.y > PLATFORM.top - 1;
    if (!mine && !platform) return;
    if (train.phase === 'opening' || (train.phase === 'dwell' && before === 'running')) this.sound?.doors(true);
    if (train.phase === 'closing') {
      this.sound?.doors(false);
      this.calls.push('Doors closing. Please stand clear.');
    }
    if (train.phase === 'running' && mine && !this.ride.driving) {
      this.sound?.announce();
      this.calls.push(`This is the M1 to ${this.bound(train).name}. Next station: ${this.bound(train).name}.`);
    }
    if (train.phase === 'opening' && mine) this.calls.push(`${this.other(this.bound(train)).name}. Doors open on the left. Mind the gap.`);
  }

  /** The place of the driver's seat, for the body in it. */
  seatOf(train: Train) {
    return seatPose(train, { u: CARS[0]!.middle + CAR_LENGTH / 2 - 1.85, v: 0 });
  }
}
