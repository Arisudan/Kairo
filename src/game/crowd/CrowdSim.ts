/**
 * The townspeople as pure, data-oriented logic: typed arrays, a walking grid, daily routines,
 * reserved workplaces and local avoidance. Runs in `crowdWorker.ts`, or directly in tests.
 */
import type { AABB2D } from '../navigation/NavigationManager';
import { CAR_CLEARANCE, inCar, wayOut } from '../npcs/standingCars.ts';
import { OBSTACLE_SPEED } from '../vehicles/speeds.ts';

export const ARCHETYPE = { COMMUTER: 0, SHOPKEEPER: 1, WORKER: 2, TOURIST: 3 } as const;
export const STATE = { HOME: 0, WALK: 1, WAIT: 2, USE: 3, YIELD: 4, FLEE: 5, TALK: 6 } as const;
/** What the body is doing, for the renderer. */
export const ANIM = { IDLE: 0, WALK: 1, RUN: 2, SIT: 3, SWEEP: 4, WELD: 5, VEND: 6, TYPE: 7, CARRY: 8, WAVE: 9 } as const;

/** Grid cell flags. */
export const CELL = { BLOCKED: 0, OPEN: 1, AIRSIDE: 2 } as const;

export type Grid = {
  minX: number; minZ: number; size: number; cols: number; rows: number;
  cells: Uint8Array;
  /** 0 for none; else 1 + the signal junction whose walk lamp governs the cell, or 255 for the level crossing. */
  gates: Uint8Array;
};

export type SmartObjectKind = 'bench' | 'stall' | 'sweep' | 'weld' | 'desk' | 'counter' | 'crates' | 'view';

export type SmartObjectNode = {
  id: string;
  kind: SmartObjectKind;
  x: number;
  z: number;
  /** The way the user faces while using it. */
  yaw: number;
  /** Who may use it; empty for anyone. */
  archetypes: number[];
  anim: number;
  /** Seconds a visit lasts. */
  seconds: number;
};

export type ZoneSpawnProfile = {
  id: string;
  /** Where people of this zone live and come out in the morning. */
  x: number;
  z: number;
  radius: number;
  count: number;
  /** Relative shares of commuter, shopkeeper, worker and tourist. */
  mix: [number, number, number, number];
};

export type NPCEntity = {
  id: number;
  archetype: number;
  variant: number;
  home: number;
  /** The smart object held, or -1. */
  object: number;
};

/** Floats per person in the render buffer: x, z, yaw, animation, variant, shown. */
export const STRIDE = 6;
const STEP_SPEED = 1.35;
const RUN_SPEED = 3.4;
/** Seconds someone waits at a standing vehicle with no way round it. */
const CAR_PATIENCE = 12;
/**
 * Seconds before looking again when there was no way round. A search that fails can flood the whole
 * grid, and a way that opens is found by walking on, without one.
 */
const CAR_RETRY = 6;
/**
 * Cells a search round a vehicle may open. It only has to get past the vehicle, and one that fails
 * would otherwise flood the whole grid.
 */
const DETOUR_SEARCH = 3000;
/** Metres a route is given round a standing vehicle, on top of the clearance. */
const ROUTE_ROOM = 0.25;
/** People further than this from the watcher think at a quarter of the rate. */
const FAR = 90;

export type CrowdInput = {
  /** The watcher: the camera's subject. */
  x: number;
  z: number;
  hour: number;
  /** Cars as x, z, vx, vz, four numbers each. */
  vehicles: Float32Array;
  /** Signal bytes, four per junction, and whether the level crossing is shut. */
  signals: Uint8Array;
  crossingClosed: boolean;
  /** Ground covered by stopped and creeping vehicles: nobody walks into these. */
  standing?: AABB2D[];
};

const WALK_LAMP = 3;

/** The furthest a person goes for a bench or a job, in metres. */
const JOB_REACH = 250;

export class CrowdSim {
  readonly count: number;
  readonly buffer: Float32Array;
  readonly entities: NPCEntity[] = [];
  readonly state: Uint8Array;
  private readonly grid: Grid;
  readonly objects: readonly SmartObjectNode[];
  /** Who holds each smart object, or -1. */
  readonly holder: Int16Array;
  private readonly pos: Float32Array;
  private readonly yaw: Float32Array;
  private readonly timer: Float32Array;
  private readonly anim: Uint8Array;
  private readonly paths: (Int32Array | null)[];
  private readonly step_: Int32Array;
  private readonly homes: Float32Array;
  /** How long each person has been held up by a standing vehicle, and until they next look for a way round. */
  private readonly carBlockedFor: Float32Array;
  private readonly carReplanIn: Float32Array;
  private readonly g: Float32Array;
  private readonly from: Int32Array;
  private readonly seen: Uint32Array;
  private search = 0;
  /** Cells under a standing vehicle, for the search whose mark they carry. */
  private readonly shut: Uint32Array;
  /** Cells a vehicle reaches into on the step whose number they carry: only there is it looked for. */
  private readonly carCells: Uint32Array;
  private readonly region: Int32Array;
  private readonly buckets = new Map<number, number[]>();
  private tick = 0;
  private seed: number;

  constructor(grid: Grid, objects: readonly SmartObjectNode[], zones: readonly ZoneSpawnProfile[], seed = 7) {
    this.grid = grid;
    this.objects = objects;
    this.seed = seed;
    this.count = zones.reduce((sum, z) => sum + z.count, 0);
    const n = this.count;
    this.buffer = new Float32Array(n * STRIDE);
    this.state = new Uint8Array(n);
    this.pos = new Float32Array(n * 2);
    this.yaw = new Float32Array(n);
    this.timer = new Float32Array(n);
    this.anim = new Uint8Array(n);
    this.paths = new Array(n).fill(null);
    this.step_ = new Int32Array(n);
    this.homes = new Float32Array(n * 2);
    this.carBlockedFor = new Float32Array(n);
    this.carReplanIn = new Float32Array(n);
    this.holder = new Int16Array(objects.length).fill(-1);
    const cells = grid.cols * grid.rows;
    this.g = new Float32Array(cells);
    this.from = new Int32Array(cells);
    this.seen = new Uint32Array(cells);
    this.shut = new Uint32Array(cells);
    this.carCells = new Uint32Array(cells);
    this.region = regions(grid);
    // A place drawn inside a wall or on a road is moved to the nearest ground beside it.
    this.objects = objects.map((o) => {
      const cell = this.cellAt(o.x, o.z);
      const who = o.archetypes[0] ?? ARCHETYPE.COMMUTER;
      if (this.allows(cell, who) && !grid.gates[cell]) return o;
      const [x, z] = this.nearOpen(o.x, o.z, who);
      return { ...o, x, z };
    });

    for (const zone of zones) {
      const total = zone.mix.reduce((a, b) => a + b, 0);
      for (let k = 0; k < zone.count; k++) {
        const id = this.entities.length;
        let pick = ((k + 0.5) / zone.count) * total;
        let archetype = 0;
        while (archetype < 3 && pick > zone.mix[archetype]!) pick -= zone.mix[archetype++]!;
        const [x, z] = this.nearOpen(zone.x + (this.random() - 0.5) * 2 * zone.radius, zone.z + (this.random() - 0.5) * 2 * zone.radius, archetype);
        this.entities.push({ id, archetype, variant: Math.floor(this.random() * 8), home: id, object: -1 });
        this.homes.set([x, z], id * 2);
        this.pos.set([x, z], id * 2);
        this.state[id] = STATE.HOME;
        // Stagger the first departures.
        this.timer[id] = this.random() * 12;
      }
    }
  }

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  private cellAt(x: number, z: number) {
    const { minX, minZ, size, cols, rows } = this.grid;
    const c = Math.min(cols - 1, Math.max(0, Math.floor((x - minX) / size)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor((z - minZ) / size)));
    return r * cols + c;
  }

  private centre(cell: number): [number, number] {
    const { minX, minZ, size, cols } = this.grid;
    return [minX + ((cell % cols) + 0.5) * size, minZ + (Math.floor(cell / cols) + 0.5) * size];
  }

  private allows(cell: number, archetype: number) {
    const flag = this.grid.cells[cell];
    return flag === CELL.OPEN || (flag === CELL.AIRSIDE && archetype === ARCHETYPE.WORKER);
  }

  /** The nearest cell centre this person may stand on. */
  private nearOpen(x: number, z: number, archetype: number): [number, number] {
    const { cols, rows } = this.grid;
    const start = this.cellAt(x, z);
    const sc = start % cols;
    const sr = Math.floor(start / cols);
    for (let ring = 0; ring < 24; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = sc + dc;
          const r = sr + dr;
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          const cell = r * cols + c;
          if (this.allows(cell, archetype) && !this.grid.gates[cell]) return this.centre(cell);
        }
      }
    }
    return [x, z];
  }

  /** A* over the grid, returning the cells to pass through, or null. Cells under a vehicle in `cars` are shut. */
  findPath(from: number, to: number, archetype: number, cars: AABB2D[] = [], limit = 30000): Int32Array | null {
    const { cols, rows, gates } = this.grid;
    const mark = ++this.search;
    this.shutUnder(cars, mark);
    const open_ = (cell: number) => this.allows(cell, archetype) && this.shut[cell] !== mark;
    if (this.region[from] !== this.region[to] || !open_(to)) return null;
    const tc = to % cols;
    const tr = Math.floor(to / cols);
    const left = (cell: number) => {
      const dc = Math.abs((cell % cols) - tc);
      const dr = Math.abs(Math.floor(cell / cols) - tr);
      return Math.max(dc, dr) + 0.414 * Math.min(dc, dr);
    };
    const open: number[] = [];
    const score: number[] = [];
    const push = (cell: number, f: number) => {
      let i = open.length;
      open.push(cell);
      score.push(f);
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (score[up]! <= f) break;
        open[i] = open[up]!;
        score[i] = score[up]!;
        i = up;
      }
      open[i] = cell;
      score[i] = f;
    };
    const pop = () => {
      const top = open[0]!;
      const cell = open.pop()!;
      const f = score.pop()!;
      if (open.length) {
        let i = 0;
        for (;;) {
          let child = i * 2 + 1;
          if (child >= open.length) break;
          if (child + 1 < open.length && score[child + 1]! < score[child]!) child++;
          if (score[child]! >= f) break;
          open[i] = open[child]!;
          score[i] = score[child]!;
          i = child;
        }
        open[i] = cell;
        score[i] = f;
      }
      return top;
    };
    this.g[from] = 0;
    this.from[from] = -1;
    this.seen[from] = mark;
    push(from, left(from));
    for (let budget = limit; open.length && budget > 0; budget--) {
      const cell = pop();
      if (cell === to) {
        const path: number[] = [];
        for (let at = to; at !== from && at >= 0; at = this.from[at]!) path.push(at);
        return Int32Array.from(path.reverse());
      }
      const c = cell % cols;
      const r = Math.floor(cell / cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const next = nr * cols + nc;
          if (!open_(next)) continue;
          if (dr && dc && (!open_(r * cols + nc) || !open_(nr * cols + c))) continue;
          // Crossings cost a little more, so that people do not stroll along them.
          const g = this.g[cell]! + (dr && dc ? 1.414 : 1) * (gates[next] ? 1.6 : 1);
          if (this.seen[next] === mark && g >= this.g[next]!) continue;
          this.seen[next] = mark;
          this.g[next] = g;
          this.from[next] = cell;
          push(next, g + left(next));
        }
      }
    }
    return null;
  }

  /** Marks the cells whose centre is too near a vehicle for a route, without testing every cell. */
  private shutUnder(cars: AABB2D[], mark: number) {
    const { minX, minZ, size, cols, rows } = this.grid;
    const pad = CAR_CLEARANCE + ROUTE_ROOM;
    for (const o of cars) {
      const c0 = Math.max(0, Math.floor((o.minX - pad - minX) / size - 0.5) + 1);
      const c1 = Math.min(cols - 1, Math.ceil((o.maxX + pad - minX) / size - 0.5) - 1);
      const r0 = Math.max(0, Math.floor((o.minZ - pad - minZ) / size - 0.5) + 1);
      const r1 = Math.min(rows - 1, Math.ceil((o.maxZ + pad - minZ) / size - 0.5) - 1);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.shut[r * cols + c] = mark;
    }
  }

  /** Marks the cells any part of which is within a vehicle's clearance, for this step. */
  private markCars(cars: AABB2D[]) {
    const { cols } = this.grid;
    for (const o of cars) {
      const first = this.cellAt(o.minX - CAR_CLEARANCE, o.minZ - CAR_CLEARANCE);
      const last = this.cellAt(o.maxX + CAR_CLEARANCE, o.maxZ + CAR_CLEARANCE);
      for (let r = Math.floor(first / cols); r <= Math.floor(last / cols); r++) {
        for (let c = first % cols; c <= last % cols; c++) this.carCells[r * cols + c] = this.tick;
      }
    }
  }

  /** `inCar`, without trying every vehicle for the many people who are near none. */
  private byVehicle(cars: AABB2D[], x: number, z: number) {
    return this.carCells[this.cellAt(x, z)] === this.tick && inCar(cars, x, z);
  }

  private release(id: number) {
    const held = this.entities[id]!.object;
    if (held >= 0) this.holder[held] = -1;
    this.entities[id]!.object = -1;
  }

  /** Takes a free workplace this person may use, preferring one not too far away. */
  private reserve(id: number, kinds: readonly SmartObjectKind[]): number {
    const person = this.entities[id]!;
    const x = this.pos[id * 2]!;
    const z = this.pos[id * 2 + 1]!;
    let best = -1;
    let score = Infinity;
    for (let i = 0; i < this.objects.length; i++) {
      const o = this.objects[i]!;
      if (this.holder[i]! >= 0 || !kinds.includes(o.kind) || (o.archetypes.length && !o.archetypes.includes(person.archetype))) continue;
      const away = Math.hypot(o.x - x, o.z - z);
      // Nobody sets off for a job too far to find the way to, such as across to the airport.
      if (away > JOB_REACH) continue;
      const d = away * (0.4 + this.random());
      if (d < score) {
        score = d;
        best = i;
      }
    }
    if (best >= 0) {
      this.holder[best] = id;
      person.object = best;
    }
    return best;
  }

  /** What the routine says this person should be doing at this hour. */
  plan(archetype: number, hour: number): SmartObjectKind[] | 'home' {
    if (hour < 6 || hour >= 22) return archetype === ARCHETYPE.WORKER && hour >= 22 ? ['sweep', 'weld', 'crates'] : 'home';
    if (archetype === ARCHETYPE.TOURIST) return ['view', 'bench', 'stall', 'view'];
    if (archetype === ARCHETYPE.SHOPKEEPER) return hour < 19 ? ['stall', 'counter'] : ['bench', 'view'];
    if (archetype === ARCHETYPE.WORKER) return hour < 18 ? ['sweep', 'weld', 'crates', 'desk'] : ['bench', 'stall'];
    // Commuters: travel at the two rushes, work between them, unwind after.
    if (hour < 9.5 || (hour >= 17 && hour < 19)) return ['counter', 'bench'];
    return hour < 17 ? ['desk', 'bench'] : ['bench', 'stall', 'view'];
  }

  /** Sends a person to their next task; returns false if nothing suits. */
  private setOut(id: number, hour: number) {
    const person = this.entities[id]!;
    this.release(id);
    const wanted = this.plan(person.archetype, hour);
    let tx: number;
    let tz: number;
    if (wanted === 'home') {
      tx = this.homes[id * 2]!;
      tz = this.homes[id * 2 + 1]!;
      if (Math.hypot(tx - this.pos[id * 2]!, tz - this.pos[id * 2 + 1]!) < 1.5) {
        this.state[id] = STATE.HOME;
        return false;
      }
    } else {
      const found = this.reserve(id, wanted);
      if (found >= 0) {
        tx = this.objects[found]!.x;
        tz = this.objects[found]!.z;
      } else {
        // Everything is taken: a stroll.
        [tx, tz] = this.nearOpen(this.pos[id * 2]! + (this.random() - 0.5) * 50, this.pos[id * 2 + 1]! + (this.random() - 0.5) * 50, person.archetype);
      }
    }
    const [sx, sz] = this.nearOpen(this.pos[id * 2]!, this.pos[id * 2 + 1]!, person.archetype);
    const path = this.findPath(this.cellAt(sx, sz), this.cellAt(...this.nearOpen(tx, tz, person.archetype)), person.archetype);
    if (!path) {
      this.release(id);
      return false;
    }
    this.paths[id] = path;
    this.step_[id] = 0;
    this.carBlockedFor[id] = 0;
    this.state[id] = STATE.WALK;
    return true;
  }

  /** The player says hello: the person stops and turns to them. */
  greet(x: number, z: number, reach = 2.4): number {
    for (let id = 0; id < this.count; id++) {
      if (this.state[id] === STATE.HOME) continue;
      const dx = x - this.pos[id * 2]!;
      const dz = z - this.pos[id * 2 + 1]!;
      if (Math.hypot(dx, dz) > reach) continue;
      this.state[id] = STATE.TALK;
      this.timer[id] = 3;
      this.yaw[id] = Math.atan2(dx, dz);
      return id;
    }
    return -1;
  }

  step(dt: number, input: CrowdInput) {
    this.tick++;
    this.buckets.clear();
    if (input.standing) this.markCars(input.standing);
    for (let id = 0; id < this.count; id++) {
      if (this.state[id] === STATE.HOME) continue;
      const key = Math.floor(this.pos[id * 2]! / 2) * 4096 + Math.floor(this.pos[id * 2 + 1]! / 2);
      const list = this.buckets.get(key);
      if (list) list.push(id);
      else this.buckets.set(key, [id]);
    }
    // Only a few routes are worked out per step, so that no step is long.
    let routes = 6;
    for (let id = 0; id < this.count; id++) {
      const x = this.pos[id * 2]!;
      const z = this.pos[id * 2 + 1]!;
      const far = Math.hypot(x - input.x, z - input.z) > FAR;
      if (far && (id + this.tick) % 4) continue;
      const span = far ? dt * 4 : dt;
      const person = this.entities[id]!;
      this.timer[id] -= span;
      this.carReplanIn[id] = Math.max(0, this.carReplanIn[id]! - span);

      // A vehicle stopped over them: step out from under it before doing anything else.
      if (this.state[id] !== STATE.HOME && this.state[id] !== STATE.TALK && this.stepOut(id, span, input)) continue;

      const threat = this.threat(x, z, input.vehicles);
      if (threat && this.state[id] !== STATE.HOME && this.state[id] !== STATE.FLEE) {
        if (threat.speed > 7) {
          this.release(id);
          this.state[id] = STATE.FLEE;
          this.timer[id] = 1.5;
          this.yaw[id] = Math.atan2(x - threat.x, z - threat.z);
        } else if (this.state[id] === STATE.WALK && threat.speed > 1.5 && !this.grid.gates[this.cellAt(x, z)]) {
          this.state[id] = STATE.YIELD;
          this.timer[id] = 0.6;
        }
      }

      switch (this.state[id]) {
        case STATE.HOME:
          if (this.timer[id]! <= 0 && routes > 0) {
            routes--;
            if (!this.setOut(id, input.hour)) this.timer[id] = 5 + this.random() * 20;
          }
          break;
        case STATE.WALK:
        case STATE.WAIT:
          if (this.walk(id, span, input) && routes > 0 && this.carReplanIn[id]! <= 0) {
            routes--;
            this.goRoundCar(id, input);
          }
          break;
        case STATE.USE: {
          const use = person.object >= 0 ? this.objects[person.object]! : null;
          this.anim[id] = use ? use.anim : ANIM.IDLE;
          if (this.timer[id]! <= 0 && routes > 0) {
            routes--;
            if (!this.setOut(id, input.hour) && this.state[id] !== STATE.HOME) this.timer[id] = 4;
          }
          break;
        }
        case STATE.FLEE: {
          this.anim[id] = ANIM.RUN;
          this.move(id, Math.sin(this.yaw[id]!) * RUN_SPEED * span, Math.cos(this.yaw[id]!) * RUN_SPEED * span, input);
          if (this.timer[id]! <= 0) this.rest(id, 1);
          break;
        }
        case STATE.TALK:
          this.anim[id] = ANIM.WAVE;
          if (this.timer[id]! <= 0) this.rest(id, 0.5);
          break;
        case STATE.YIELD:
          this.anim[id] = ANIM.IDLE;
          if (this.timer[id]! <= 0) this.state[id] = this.paths[id] ? STATE.WALK : STATE.USE;
          break;
      }
    }
    this.write();
  }

  /** Stands about for a moment, then picks up the routine again. */
  private rest(id: number, seconds: number) {
    this.paths[id] = null;
    this.release(id);
    this.state[id] = STATE.USE;
    this.timer[id] = seconds;
    this.anim[id] = ANIM.IDLE;
  }

  private threat(x: number, z: number, vehicles: Float32Array) {
    for (let i = 0; i < vehicles.length; i += 4) {
      const vx = vehicles[i + 2]!;
      const vz = vehicles[i + 3]!;
      const speed = Math.hypot(vx, vz);
      if (speed < OBSTACLE_SPEED) continue; // Slower ones are walked round (`standing`)
      // Where it will be in half a second.
      const dx = x - (vehicles[i]! + vx * 0.5);
      const dz = z - (vehicles[i + 1]! + vz * 0.5);
      if (dx * dx + dz * dz < 9) return { x: vehicles[i]!, z: vehicles[i + 1]!, speed };
    }
    return null;
  }

  private gateShut(cell: number, input: CrowdInput) {
    const gate = this.grid.gates[cell]!;
    if (!gate) return false;
    if (gate === 255) return input.crossingClosed;
    return input.signals[(gate - 1) * 4 + 2] !== WALK_LAMP;
  }

  /** Walks a person clear of a vehicle standing over them; false if none is, or there is nowhere to go. */
  private stepOut(id: number, dt: number, input: CrowdInput) {
    const cars = input.standing;
    const x = this.pos[id * 2]!;
    const z = this.pos[id * 2 + 1]!;
    if (!cars?.length || !this.byVehicle(cars, x, z)) return false;
    const { archetype } = this.entities[id]!;
    const out = wayOut(cars, { x, z }, (px, pz) => this.allows(this.cellAt(px, pz), archetype));
    if (!out) return false;
    // Whatever they were sitting or working at is under the vehicle.
    if (this.state[id] === STATE.USE) this.rest(id, 1);
    const dx = out.x - x;
    const dz = out.z - z;
    const d = Math.hypot(dx, dz);
    const stride = Math.min(d, STEP_SPEED * dt);
    this.pos[id * 2] = x + (dx / d) * stride;
    this.pos[id * 2 + 1] = z + (dz / d) * stride;
    this.yaw[id] = Math.atan2(dx, dz);
    this.anim[id] = ANIM.WALK;
    return true;
  }

  /** Takes a route round the vehicle in the way; with none, waits, and in the end gives the errand up. */
  private goRoundCar(id: number, input: CrowdInput) {
    this.carReplanIn[id] = 1;
    const path = this.paths[id];
    if (!path?.length) return;
    const { archetype } = this.entities[id]!;
    const here = this.cellAt(this.pos[id * 2]!, this.pos[id * 2 + 1]!);
    const rejoin = this.pastCars(path, this.step_[id]!, input.standing ?? []);
    const route = this.findPath(here, path[rejoin]!, archetype, input.standing, DETOUR_SEARCH);
    if (route) {
      const rest = path.subarray(rejoin + 1);
      const joined = new Int32Array(route.length + rest.length);
      joined.set(route);
      joined.set(rest, route.length);
      this.paths[id] = joined;
      this.step_[id] = 0;
    } else this.carReplanIn[id] = CAR_RETRY;
  }

  /**
   * Where a detour meets the old route again: the first cell beyond what the vehicles shut, or the
   * route's end when they shut none of it or cover the end itself.
   */
  private pastCars(path: Int32Array, from: number, cars: AABB2D[]) {
    const mark = ++this.search;
    this.shutUnder(cars, mark);
    let i = from;
    while (i < path.length && this.shut[path[i]!] !== mark) i++;
    while (i < path.length && this.shut[path[i]!] === mark) i++;
    return Math.min(i, path.length - 1);
  }

  /** Returns true when a standing vehicle is in the way. */
  private walk(id: number, dt: number, input: CrowdInput): boolean {
    const path = this.paths[id];
    if (!path || this.step_[id]! >= path.length) {
      this.arrive(id, input);
      return false;
    }
    const x = this.pos[id * 2]!;
    const z = this.pos[id * 2 + 1]!;
    const cell = path[this.step_[id]!]!;
    // Wait at the kerb; anyone already on a crossing finishes it.
    if (this.gateShut(cell, input) && !this.grid.gates[this.cellAt(x, z)]) {
      this.state[id] = STATE.WAIT;
      this.anim[id] = ANIM.IDLE;
      return false;
    }
    this.state[id] = STATE.WALK;
    const [tx, tz] = this.centre(cell);
    let dx = tx - x;
    let dz = tz - z;
    const d = Math.hypot(dx, dz);
    if (d < 0.6) {
      this.step_[id]!++;
      this.carBlockedFor[id] = 0;
      return false;
    }
    dx /= d;
    dz /= d;
    // Keep a little apart from those nearby, and bear left round anyone head on.
    const bx = Math.floor(x / 2);
    const bz = Math.floor(z / 2);
    let px = 0;
    let pz = 0;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const other of this.buckets.get((bx + i) * 4096 + bz + j) ?? []) {
          if (other === id) continue;
          const ox = x - this.pos[other * 2]!;
          const oz = z - this.pos[other * 2 + 1]!;
          const gap = Math.hypot(ox, oz);
          if (gap > 1.1 || gap < 1e-4) continue;
          const push = (1.1 - gap) / gap;
          px += ox * push + dz * 0.15;
          pz += oz * push - dx * 0.15;
        }
      }
    }
    const mx = dx + px * 0.9;
    const mz = dz + pz * 0.9;
    const m = Math.hypot(mx, mz) || 1;
    const speed = STEP_SPEED * (0.85 + (id % 7) * 0.05) * (this.grid.gates[cell] ? 1.35 : 1);
    const byCar = this.move(id, (mx / m) * speed * dt, (mz / m) * speed * dt, input);
    const want = Math.atan2(mx, mz);
    this.yaw[id] = this.yaw[id]! + Math.atan2(Math.sin(want - this.yaw[id]!), Math.cos(want - this.yaw[id]!)) * Math.min(1, dt * 8);
    this.anim[id] = ANIM.WALK;
    if (!byCar) return false;
    if (this.pos[id * 2] === x && this.pos[id * 2 + 1] === z) this.anim[id] = ANIM.IDLE;
    this.carBlockedFor[id]! += dt;
    if (this.carBlockedFor[id]! <= CAR_PATIENCE) return true;
    this.carBlockedFor[id] = 0;
    this.rest(id, 2);
    return false;
  }

  /**
   * Moves a person, never onto ground they may not stand on, nor on to a shut crossing,
   * nor into a standing vehicle. Returns true when a vehicle was in the way.
   */
  private move(id: number, dx: number, dz: number, input: CrowdInput) {
    const i = id * 2;
    const { archetype } = this.entities[id]!;
    const x = this.pos[i]!;
    const z = this.pos[i + 1]!;
    const crossing = this.grid.gates[this.cellAt(x, z)];
    const cars = input.standing ?? [];
    // Someone already against a vehicle may move, so that they can get away from it.
    const outside = cars.length > 0 && !this.byVehicle(cars, x, z);
    const solid = (px: number, pz: number) => outside && this.byVehicle(cars, px, pz);
    const free = (px: number, pz: number) => {
      const cell = this.cellAt(px, pz);
      return this.allows(cell, archetype) && (crossing !== 0 || !this.gateShut(cell, input)) && !solid(px, pz);
    };
    const byCar = solid(x + dx, z + dz);
    if (free(x + dx, z + dz)) {
      this.pos[i] = x + dx;
      this.pos[i + 1] = z + dz;
    } else if (free(x + dx, z)) this.pos[i] = x + dx;
    else if (free(x, z + dz)) this.pos[i + 1] = z + dz;
    return byCar;
  }

  private arrive(id: number, input: CrowdInput) {
    const person = this.entities[id]!;
    this.paths[id] = null;
    const use = person.object >= 0 ? this.objects[person.object]! : null;
    if (use && input.standing && inCar(input.standing, use.x, use.z)) {
      this.rest(id, 2);
      return;
    }
    if (use) {
      // Step into the exact spot and face the work.
      this.pos.set([use.x, use.z], id * 2);
      this.yaw[id] = use.yaw;
      this.state[id] = STATE.USE;
      this.timer[id] = use.seconds * (0.7 + this.random() * 0.6);
      this.anim[id] = use.anim;
      return;
    }
    const home = Math.hypot(this.homes[id * 2]! - this.pos[id * 2]!, this.homes[id * 2 + 1]! - this.pos[id * 2 + 1]!) < 2.5;
    this.state[id] = home ? STATE.HOME : STATE.USE;
    this.timer[id] = home ? 8 + this.random() * 30 : 2 + this.random() * 6;
    this.anim[id] = ANIM.IDLE;
  }

  private write() {
    for (let id = 0; id < this.count; id++) {
      const at = id * STRIDE;
      this.buffer[at] = this.pos[id * 2]!;
      this.buffer[at + 1] = this.pos[id * 2 + 1]!;
      this.buffer[at + 2] = this.yaw[id]!;
      this.buffer[at + 3] = this.anim[id]!;
      this.buffer[at + 4] = this.entities[id]!.variant + this.entities[id]!.archetype * 8;
      this.buffer[at + 5] = this.state[id] === STATE.HOME ? 0 : 1;
    }
  }
}

/** Labels each connected patch of walkable cells, so hopeless searches are never started. */
function regions({ cols, rows, cells }: Grid): Int32Array {
  const region = new Int32Array(cols * rows).fill(-1);
  let next = 0;
  const stack: number[] = [];
  for (let start = 0; start < cells.length; start++) {
    if (region[start]! >= 0 || cells[start] === CELL.BLOCKED) continue;
    region[start] = next;
    stack.push(start);
    while (stack.length) {
      const cell = stack.pop()!;
      const c = cell % cols;
      for (const n of [c > 0 ? cell - 1 : -1, c < cols - 1 ? cell + 1 : -1, cell - cols, cell + cols]) {
        if (n >= 0 && n < cells.length && region[n]! < 0 && cells[n] !== CELL.BLOCKED) {
          region[n] = next;
          stack.push(n);
        }
      }
    }
    next++;
  }
  return region;
}
