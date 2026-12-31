/**
 * Every train as pure, deterministic logic: where it is, when its doors are open, what it
 * waits for. `data/railPlan.ts` lays the lines out and `Railway.ts` draws them.
 *
 * A train's position `s` is the middle of the train, in metres along its line.
 */

export type Point = readonly [x: number, z: number, y?: number];

export type Path = {
  points: readonly Point[];
  closed: boolean;
  /** Metres from the first point to each point, and once right round for a closed line. */
  lengths: number[];
  total: number;
  /** For a line run there and back on two tracks: the runs that make up the ring. */
  legs?: readonly Leg[];
};

/** One run of a turn-back line: the ring's metre `base` is this line's metre `from`. */
export type Leg = { line: Path; from: number; base: number };

export function path(points: readonly Point[], closed = false): Path {
  const lengths = [0];
  for (let i = 1; i < points.length + (closed ? 1 : 0); i++) {
    const [ax, az] = points[i - 1]!;
    const [bx, bz] = points[i % points.length]!;
    lengths.push(lengths[i - 1]! + Math.hypot(bx - ax, bz - az));
  }
  return { points, closed, lengths, total: lengths[lengths.length - 1]! };
}

/**
 * A ring made of runs between termini, where a train stops at the end of one and sets off along
 * the next the other way round. Each run's track goes on past both its ends, under the train.
 */
export function turnback(runs: readonly { line: Path; from: number; to: number }[]): Path {
  let total = 0;
  const legs = runs.map(({ line, from, to }) => {
    const leg = { line, from, base: total };
    total += to - from;
    return leg;
  });
  return { points: [], closed: true, lengths: [], total, legs };
}

/** Which run of a turn-back line the metre `s` is on; 0 for any other line. */
export function legAt(line: Path, s: number): number {
  if (!line.legs) return 0;
  const at = ((s % line.total) + line.total) % line.total;
  let leg = line.legs.length - 1;
  while (leg > 0 && line.legs[leg]!.base > at) leg--;
  return leg;
}

/**
 * The point and heading `s` metres along a line, written into `out`. `ahead` is metres on from
 * there for part of the same train, which stays on the run its middle is on.
 */
export function along(line: Path, s: number, out = { x: 0, y: 0, z: 0, yaw: 0 }, ahead = 0): { x: number; y: number; z: number; yaw: number } {
  if (line.legs) {
    // The run is chosen by the point itself, so a part of a train that reaches over a turn is found on the next run.
    const at = (((s + ahead) % line.total) + line.total) % line.total;
    const leg = line.legs[legAt(line, at)]!;
    return along(leg.line, leg.from + at - leg.base, out);
  }
  s += ahead;
  const at = line.closed ? ((s % line.total) + line.total) % line.total : Math.min(line.total, Math.max(0, s));
  let i = 1;
  while (i < line.lengths.length - 1 && line.lengths[i]! < at) i++;
  const [ax, az, ay = 0] = line.points[i - 1]!;
  const [bx, bz, by = 0] = line.points[i % line.points.length]!;
  const t = (at - line.lengths[i - 1]!) / (line.lengths[i]! - line.lengths[i - 1]!);
  out.x = ax + (bx - ax) * t;
  out.z = az + (bz - az) * t;
  out.y = ay + (by - ay) * t;
  out.yaw = Math.atan2(bx - ax, bz - az);
  return out;
}

export type Stop = {
  id: string;
  name: string;
  /** Where the middle of the train stands. */
  s: number;
  dwell: number;
};

export type TrainPlan = {
  id: string;
  name: string;
  line: Path;
  stops: readonly Stop[];
  length: number;
  speed: number;
  /** The stop it starts at. */
  start: number;
  /** Trains sharing a block are out one at a time: it is taken on leaving stop 0 and freed on return. */
  block?: string;
  /** Road crossings on the line, as metres along it. */
  crossings?: readonly { id: string; from: number; to: number }[];
  /** Slower stretches, as metres along the line. */
  limits?: readonly { from: number; to: number; speed: number }[];
  /** Signals held at red until the train nearing them is down to `speed`. */
  signals?: readonly LineSignal[];
  /** Stretches that only one train may be in; one may start before the ring's zero and end after it. */
  sections?: readonly Section[];
  /** Draws its power from the wire: no traction without it. */
  electric?: boolean;
  /** Every stop is the end of the track: a train cannot run past its mark. */
  termini?: boolean;
};

export type Section = { id: string; from: number; to: number };

export type LineSignal = { s: number; dir: 1 | -1; speed: number };

export type TrainPhase = 'opening' | 'dwell' | 'closing' | 'running';

export type Train = {
  plan: TrainPlan;
  s: number;
  speed: number;
  phase: TrainPhase;
  /** The stop it stands at, or is running to. */
  stop: number;
  /** +1 up the line, -1 back down it. */
  dir: 1 | -1;
  /** +1 to go on through the list of stops, -1 to come back through it. */
  order: 1 | -1;
  /** 0 shut, 1 open. */
  doors: number;
  timer: number;
  /** Waiting at a platform for the line ahead, or stopped short of something. */
  held: boolean;
  /** Set while someone drives it: it is then moved by this and not by itself. */
  manual?: (dt: number, input: RailInput) => void;
  /** Its pantograph: 0 down, 1 against the wire; and which way it is moving. */
  pantograph: number;
  raise: boolean;
  /** Signals that have cleared for it on this run. */
  cleared?: Set<LineSignal>;
};

export type RailInput = {
  /** Someone on a ground-level track: their line point, or null. */
  person?: { x: number; z: number } | null;
  /** True while a vehicle is on the named crossing. */
  fouled?: (crossing: string) => boolean;
};

export const PICK_UP = 1.2;
export const BRAKE = 1.4;
export const DOOR_TIME = 2;
/** The barriers start down this long before a train can reach the road. */
export const WARNING = 7;
const BARRIER_TIME = 3;
/** Room kept behind the train ahead on a shared line. */
const HEADWAY = 12;
/** Seconds for a pantograph to rise or fold. */
const PANTOGRAPH_TIME = 4;
/** What rolling costs a train with no power, in metres a second squared. */
const ROLLING = 0.12;
/** A train stops this far short of a section it may not enter. */
const SHORT = 4;
/** Long enough for a crane to lift a container clear. */
const LIFT_HOLD = 4;
/** From this far, a signal before a curve sees a slow enough train and clears. */
export const SIGHTING = 150;

export class RailSim {
  readonly trains: Train[];
  /** 0 raised, 1 down; and whether road traffic must stop. */
  readonly crossings = new Map<string, { barrier: number; closed: boolean }>();
  private readonly blocks = new Map<string, Train>();
  /** Whether the overhead wire is live. */
  live = true;

  constructor(plans: readonly TrainPlan[]) {
    this.trains = plans.map((plan) => ({
      plan, s: plan.stops[plan.start]!.s, speed: 0, phase: 'dwell', stop: plan.start,
      dir: 1, order: 1,
      doors: 1, timer: 0, held: false, pantograph: 1, raise: true,
    }));
    for (const plan of plans) for (const c of plan.crossings ?? []) this.crossings.set(c.id, { barrier: 0, closed: false });
  }

  step(dt: number, input: RailInput = {}) {
    const wanted = new Set<string>();
    for (const train of this.trains) {
      train.held = false;
      train.timer += dt;
      train.pantograph = Math.min(1, Math.max(0, train.pantograph + ((train.raise ? 1 : -1) * dt) / PANTOGRAPH_TIME));
      if (train.manual) train.manual(dt, input);
      else if (train.phase === 'opening') {
        train.doors = Math.min(1, train.timer / DOOR_TIME);
        if (train.timer >= DOOR_TIME) this.to(train, 'dwell');
      } else if (train.phase === 'dwell') {
        if (train.timer >= train.plan.stops[train.stop]!.dwell) {
          if (this.clear(train)) this.to(train, 'closing');
          else train.held = true;
        }
      } else if (train.phase === 'closing') {
        train.doors = Math.max(0, 1 - train.timer / DOOR_TIME);
        if (train.timer >= DOOR_TIME) this.depart(train);
      } else this.drive(train, dt, input);
      this.ask(train, wanted);
    }
    for (const [id, crossing] of this.crossings) {
      crossing.closed = wanted.has(id);
      crossing.barrier = Math.min(1, Math.max(0, crossing.barrier + ((crossing.closed ? 1 : -1) * dt) / BARRIER_TIME));
    }
  }

  /** Lets a train's doors shut sooner, as when the last passenger is aboard. */
  /** Keeps a standing train a few seconds yet: a crane is working it. */
  hold(train: Train, seconds = LIFT_HOLD) {
    train.timer = Math.min(train.timer, train.plan.stops[train.stop]!.dwell - seconds);
  }

  hurry(train: Train) {
    if (train.phase === 'dwell') train.timer = Math.max(train.timer, train.plan.stops[train.stop]!.dwell - 3);
  }

  /** Seconds, roughly, until the train next stands at stop `index`; 0 while it does. */
  eta(train: Train, index: number): number {
    if (train.stop === index && train.phase !== 'running') return 0;
    const { stops, line, speed } = train.plan;
    let { stop, order } = train;
    let from = train.s;
    let seconds = train.phase === 'running' ? 0 : Math.max(0, stops[stop]!.dwell - train.timer) + DOOR_TIME;
    for (let hops = 0; hops < stops.length * 2 + 1; hops++) {
      if (train.phase !== 'running' || hops > 0) {
        ({ stop, order } = this.following(train.plan, stop, order));
      }
      const gap = line.closed ? (stops[stop]!.s - from + line.total) % line.total : Math.abs(stops[stop]!.s - from);
      seconds += gap / speed + speed / (2 * PICK_UP) + speed / (2 * BRAKE);
      if (stop === index) break;
      seconds += stops[stop]!.dwell + DOOR_TIME * 2;
      from = stops[stop]!.s;
    }
    return seconds;
  }

  /** The stop a train standing at one will run to next. */
  upNext(train: Train) {
    return this.following(train.plan, train.stop, train.order).stop;
  }

  to(train: Train, phase: TrainPhase) {
    train.phase = phase;
    train.timer = 0;
  }

  /** Is the way out free? Only the block can say no. Asking takes nothing. */
  open(train: Train) {
    const { block } = train.plan;
    if (!block || train.stop !== 0) return true;
    const owner = this.blocks.get(block);
    return !owner || owner === train;
  }

  /** Whether the motors have power: always, for a train that does not need the wire. */
  traction(train: Train) {
    return !train.plan.electric || (this.live && train.pantograph === 1);
  }

  /** The other train in a section, if there is one. */
  occupant(section: Section, line: Path, but?: Train): Train | null {
    const length = (section.to - section.from + line.total) % line.total;
    for (const other of this.trains) {
      if (other === but || other.plan.line !== line) continue;
      const half = other.plan.length / 2;
      const rear = (other.s - half - section.from + line.total * 2) % line.total;
      if (rear < length || rear + other.plan.length > line.total) return other;
    }
    return null;
  }

  /** May it set off? If so, the block is now this train's. */
  clear(train: Train) {
    if (!this.traction(train) || !this.open(train)) return false;
    const { block } = train.plan;
    if (block && train.stop === 0) this.blocks.set(block, train);
    return true;
  }

  /** The stop after this one; a line that is not a ring is run there and back. */
  private following({ line, stops }: TrainPlan, stop: number, order: 1 | -1) {
    if (!line.closed && (stop + order < 0 || stop + order >= stops.length)) order = order === 1 ? -1 : 1;
    return { stop: (stop + order + stops.length) % stops.length, order };
  }

  /** The way along the line to stop `index`; a ring is only run forwards. */
  private heading({ plan, s }: Train, index: number): 1 | -1 {
    return plan.line.closed || plan.stops[index]!.s >= s ? 1 : -1;
  }

  depart(train: Train) {
    const next = this.following(train.plan, train.stop, train.order);
    train.dir = this.heading(train, next.stop);
    train.stop = next.stop;
    train.order = next.order;
    train.cleared?.clear();
    this.to(train, 'running');
  }

  /** Frees the line this train held, once it is home. */
  free(train: Train) {
    const { block } = train.plan;
    if (block && this.blocks.get(block) === train) this.blocks.delete(block);
  }

  /** Metres from `s` onwards to `to`, the way the train is heading. */
  gap(train: Train, from: number, to: number) {
    const { line } = train.plan;
    if (!line.closed) return (to - from) * train.dir;
    const gap = (to - from + line.total) % line.total;
    return gap > line.total - 1 ? gap - line.total : gap;
  }

  /** Metres the train may still go before a signal against it: a crossing not yet shut, or the train ahead. */
  stopSignal(train: Train, fouled?: RailInput['fouled']): number {
    const { plan } = train;
    const half = plan.length / 2;
    let room = Infinity;
    // Stop short of a crossing until its barriers are down and nothing is on it.
    for (const c of plan.crossings ?? []) {
      const edge = train.dir === 1 ? c.from : c.to;
      const short = this.gap(train, train.s, edge) - half - 6;
      const state = this.crossings.get(c.id)!;
      if (short > -1 && short < room && (state.barrier < 1 || fouled?.(c.id))) room = Math.max(0, short);
    }
    // Keep behind the train ahead on the same line.
    for (const other of this.trains) {
      if (other === train || other.plan.line !== plan.line) continue;
      const ahead = this.gap(train, train.s, other.s);
      if (ahead <= 0) continue;
      room = Math.min(room, Math.max(0, ahead - half - other.plan.length / 2 - HEADWAY));
    }
    for (const section of plan.sections ?? []) {
      const short = this.gap(train, train.s, section.from) - half - SHORT;
      if (short > -1 && short < room && this.occupant(section, plan.line, train)) room = Math.max(0, short);
    }
    for (const signal of plan.signals ?? []) {
      if (signal.dir !== train.dir || train.cleared?.has(signal)) continue;
      const short = this.gap(train, train.s, signal.s) - half;
      if (short < -1) continue;
      if (short < SIGHTING && train.speed <= signal.speed + 0.5) (train.cleared ??= new Set()).add(signal);
      else room = Math.min(room, Math.max(0, short));
    }
    return room;
  }

  /** The speed the line allows where the train is, or where it is about to be. */
  lineSpeed({ plan, s, dir }: Train, ahead = 0): number {
    let speed = plan.speed;
    for (const limit of plan.limits ?? []) {
      const from = dir === 1 ? limit.from - ahead : limit.from;
      const to = dir === 1 ? limit.to : limit.to + ahead;
      if (s >= from && s <= to) speed = Math.min(speed, limit.speed);
    }
    return speed;
  }

  private drive(train: Train, dt: number, { person, fouled }: RailInput) {
    const { plan } = train;
    const half = plan.length / 2;
    const toStop = Math.max(0, this.gap(train, train.s, plan.stops[train.stop]!.s));
    let room = Math.min(toStop, this.stopSignal(train, fouled));
    let emergency = false;
    if (person) {
      const at = along(plan.line, train.s);
      // Far enough to matter, then checked against the line itself, bends and all.
      if (Math.hypot(person.x - at.x, person.z - at.z) < half + 50) {
        for (let d = half - 1; d <= half + 45; d += 1) {
          const probe = along(plan.line, train.s + d * train.dir);
          // Only a track at ground level can have someone on it.
          if (probe.y < 1 && Math.hypot(person.x - probe.x, person.z - probe.z) < 1.9) {
            room = Math.min(room, Math.max(0, d - half - 3));
            emergency = true;
            break;
          }
        }
      }
    }
    train.held = room < toStop - 0.5 && train.speed < 0.5;
    // The timetable's driver eases off in good time for a slower stretch.
    let top = Math.min(this.lineSpeed(train, (train.speed * train.speed) / (2 * BRAKE)), Math.sqrt(2 * BRAKE * room));
    // Without power it can only roll on, slower and slower.
    if (!this.traction(train)) top = Math.min(top, Math.max(0, train.speed - ROLLING * dt));
    train.speed = top > train.speed
      ? Math.min(top, train.speed + PICK_UP * dt)
      : Math.max(top, train.speed - BRAKE * (emergency ? 4 : 1.6) * dt);
    train.s += Math.min(train.speed * dt, room) * train.dir;
    if (plan.line.closed) train.s = (train.s + plan.line.total) % plan.line.total;
    if (toStop - train.speed * dt < 0.3 && room === toStop) {
      train.s = plan.stops[train.stop]!.s;
      train.speed = 0;
      this.to(train, 'opening');
      if (train.stop === 0) this.free(train);
    }
  }

  /** Marks the crossings this train needs shut. */
  private ask(train: Train, wanted: Set<string>) {
    const { plan } = train;
    if (!plan.crossings || (train.phase === 'dwell' && train.timer < plan.stops[train.stop]!.dwell - 3)) return;
    if (train.phase === 'opening') return;
    const half = plan.length / 2;
    const next = train.phase === 'running' ? train.stop : this.following(plan, train.stop, train.order).stop;
    const outbound = train.phase === 'running' ? train.dir : this.heading(train, next);
    const target = plan.stops[next]!.s;
    const reach = half + Math.max(plan.speed, 8) * WARNING;
    for (const c of plan.crossings) {
      const near = outbound === 1 ? c.from - train.s : train.s - c.to;
      const past = outbound === 1 ? train.s - half > c.to : train.s + half < c.from;
      const onTheWay = outbound === 1 ? target + half > c.from : target - half < c.to;
      if (!past && onTheWay && near < reach) wanted.add(c.id);
    }
  }
}
