/**
 * Everything that can be boarded at the airport, and the one person who can be aboard. Keeps each
 * craft's place and state, says what can be done here and now, walks the player to the door and
 * in, hands the controls to the right controller, and takes passengers on their flight. Pure
 * logic: `FleetScene.ts` draws it, `VehiclePanel.ts` shows its choices.
 */
import { AIR_WING, FLEET, footOf, HANGAR, HELIPORT, ISLAND_PAD, onCraft, type CraftSpec } from '../../data/airportFleet.ts';
import { gateDoor, ISLAND_STAND, RUNWAY, STANDS, TAXIWAY } from '../../data/airportPlan.ts';
import { AirportOps, type Runway } from '../transport/AirportOps.ts';
import { AircraftController } from './flight/AircraftController.ts';
import { groundAt, hullIn, LIMITS, type Airspace } from './flight/airspace.ts';
import { HelicopterController } from './flight/HelicopterController.ts';
import { clamp, ease, HANDS_OFF, type Attitude, type Controls, type CraftController, type Happening } from './flight/pilot.ts';
import { APRON_SPOT, HeliRoute, islandLegs, mainlandLegs, toHeliport, toIslandPad, tourLegs } from './flight/routes.ts';
import { overlap, type Footprint } from './footprint.ts';

const GROUND = 0.17;
type Place = { x: number; y: number; z: number };
export type CraftState = 'parked' | 'occupied' | 'moving' | 'airborne';
export type Action = 'enter' | 'pilot' | 'passenger' | 'exit' | 'inspect' | 'stand' | 'skip';
export type Choice = { action: Action; label: string; /** Why it cannot be done now. */ blocked?: string };

type Travel = { to: 'island' | 'mainland' | 'tour'; ops: AirportOps | HeliRoute };

export class Craft {
  readonly spec: CraftSpec;
  readonly control: CraftController;
  travel: Travel | null = null;
  /** 0 to 1: how far the steps or ladder are up against it. */
  steps = 1;
  /** Shown and drawn: smoothed where a route turns a corner. */
  readonly pose: Attitude;
  spin = 0;
  /** What the pilot is doing with the controls, for the flight deck to show. */
  hands: Controls = HANDS_OFF;
  gear = true;
  speed = 0;
  airborne = false;
  /** Seconds it has stood about somewhere it cannot stay. */
  left = 0;

  constructor(spec: CraftSpec) {
    this.spec = spec;
    this.control = spec.handling.kind === 'wing' ? new AircraftController(spec.handling) : new HelicopterController(spec.handling);
    this.pose = { x: 0, y: GROUND, z: 0, yaw: 0, pitch: 0, roll: 0 };
    this.send(spec.home);
  }

  /** Stands it somewhere, shut down. */
  send(at: { x: number; z: number; yaw: number }) {
    this.travel = null;
    this.control.place({ ...at, y: groundAt(at.x, at.z).y });
    this.follow();
    this.spin = 0;
  }

  follow() {
    Object.assign(this.pose, this.control.pose);
    this.spin = this.control.spin;
    this.gear = this.control.gear;
    this.speed = this.control.speed;
    this.airborne = !this.control.onGround;
  }

  /** At its own stand, or as good as. */
  get home() {
    const { home } = this.spec;
    return Math.hypot(this.pose.x - home.x, this.pose.z - home.z) < 4 && Math.cos(this.pose.yaw - home.yaw) > 0.95 && !this.airborne;
  }

  get moving() {
    return this.airborne || this.speed > 0.3;
  }

  /** A place on it, turned with it, in the world. */
  at(p: Place): Place {
    const { x, y, z, yaw, pitch, roll } = this.pose;
    const [cr, sr, cp, sp, cy, sy] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)];
    const [x1, y1] = [p.x * cr - p.y * sr, p.x * sr + p.y * cr];
    const [y2, z2] = [y1 * cp + p.z * sp, -y1 * sp + p.z * cp];
    return { x: x + x1 * cy + z2 * sy, y: y + y2, z: z - x1 * sy + z2 * cy };
  }

  /** Metres from someone on the ground to its body. */
  from(p: { x: number; z: number }) {
    const [dx, dz] = [p.x - this.pose.x, p.z - this.pose.z];
    const [sin, cos] = [Math.sin(this.pose.yaw), Math.cos(this.pose.yaw)];
    const [lx, lz] = [dx * cos - dz * sin, dx * sin + dz * cos];
    const body = this.spec.hulls[0]!;
    return Math.hypot(Math.max(0, Math.abs(lx - body.x) - body.hw), Math.max(0, Math.abs(lz - body.z) - body.hl));
  }
}

export type Role = 'seated' | 'pilot' | 'passenger';
type Walk = { path: Place[]; then: () => void; pace: number };

/** What the rest of the game does for the fleet. */
export type FleetHost = {
  say(message: string): void;
  /** Goes to black, does it, and comes back. */
  fade(then: () => void): void;
  /** A way on foot round what is in between, ending at `to`. */
  route(from: Place, to: { x: number; z: number }): Place[];
  /** True when someone set down here could walk away: not on the wooded headland, for one. */
  footing(at: { x: number; z: number }): boolean;
  /** Puts the player on their feet. */
  alight(at: Place, yaw: number): void;
};

export type Door = { id: string; x: number; z: number; half: number; high: number; open: number };

const REACH = 7;

export class Fleet {
  readonly crafts: Craft[] = FLEET.map((s) => new Craft(s));
  /** Hangar doors, which run aside for anyone who comes up to them. */
  readonly doors: Door[] = [
    ...AIR_WING.hangars.map((x, i) => ({ id: `hangar-${i + 1}`, x, z: HANGAR.minZ, half: HANGAR.door / 2, high: HANGAR.eave - 0.4, open: 0 })),
    ...HELIPORT.bays.map((x, i) => ({ id: `bay-${i + 1}`, x, z: HELIPORT.building.minZ, half: HELIPORT.building.door / 2, high: HELIPORT.building.eave - 0.3, open: 0 })),
  ];
  /** Whom the player is with, from the first step towards it to the last one off it. */
  craft: Craft | null = null;
  role: Role = 'seated';
  walk: Walk | null = null;
  /** Looking it over from outside, on foot. */
  inspecting: Craft | null = null;
  /** Signed in at the guard post: the fast jets may be boarded. */
  cleared = false;
  private person: Place = { x: 0, y: 0, z: 0 };
  private yaw = 0;
  private warned = 0;
  private bumped = 0;
  private lost = false;
  private readonly runway: Runway;
  private readonly space: Airspace;
  private readonly host: FleetHost;

  constructor(runway: Runway, space: Airspace, host: FleetHost) {
    this.runway = runway;
    this.space = space;
    this.host = host;
    space.others = (self) => this.solids(self);
  }

  /** Craft and closed doors, as boxes to run into. */
  solids(self: CraftSpec | null = null): (Footprint & { y0: number; y1: number })[] {
    const found = this.crafts.filter((c) => c.spec !== self).flatMap((c) => c.spec.hulls.map((h) => hullIn(c.pose, h)));
    for (const d of this.doors) if (d.open < 0.9) found.push({ x: d.x, z: d.z, yaw: 0, halfWidth: d.half, halfLength: 0.3, y0: 0, y1: d.high });
    return found;
  }

  /** True when a car standing as `pose` would be further into a craft than it is at `now`. */
  hitsCar(pose: Footprint, now: Footprint) {
    return this.solids().some((h) => {
      if (h.y0 > 1.8) return false;
      const depth = overlap(pose, h);
      return depth > 0 && depth > overlap(now, h) + 1e-6;
    });
  }

  get aboard() {
    return this.craft !== null;
  }
  /** In a seat, rather than on the way to one. */
  get seated() {
    return this.craft !== null && !this.walk;
  }
  get piloting() {
    return this.seated && this.role === 'pilot';
  }

  state(c: Craft): CraftState {
    if (c.airborne) return 'airborne';
    if (c.moving || c.travel) return 'moving';
    return this.craft === c ? 'occupied' : 'parked';
  }

  /** A helicopter under the hangar's roof, or too near it, which has to be towed out before its rotor turns. */
  get roofed() {
    const c = this.craft;
    if (!c || c.spec.category !== 'helicopter' || c.airborne) return false;
    const { building: b } = HELIPORT;
    return c.pose.x > b.minX - 9 && c.pose.x < b.maxX + 9 && c.pose.z > b.minZ - 11;
  }

  /** The seat the player is in, or has just walked to, and which way they face. */
  get seat(): { place: Place; yaw: number; standing: boolean } | null {
    if (!this.craft) return null;
    if (this.walk) return { place: this.person, yaw: this.yaw, standing: true };
    const { spec, pose } = this.craft;
    const eye = this.role === 'pilot' || !spec.passenger ? spec.pilot : spec.passenger;
    return { place: this.craft.at({ ...eye, y: eye.y - 1.2 }), yaw: pose.yaw, standing: false };
  }

  footIn(c: Craft): Place {
    const foot = footOf(c.spec);
    return { ...onCraft(c.pose, foot), y: c.pose.y };
  }

  /** A gate inside the terminal where a craft at its stand can be walked on to. */
  private gateOf(c: Craft) {
    const n = STANDS.indexOf(c.spec.home.x);
    return n > 2 && c.home ? { x: gateDoor(c.spec.home.x), z: -657.4 } : null;
  }

  /** What someone standing here could board, nearest first. */
  near(p: { x: number; z: number }): { craft: Craft; inside: boolean } | null {
    let best: { craft: Craft; inside: boolean; d: number } | null = null;
    for (const craft of this.crafts) {
      if (craft.travel || craft.moving) continue;
      const gate = this.gateOf(craft);
      const inside = !!gate && p.z > -660 && Math.hypot(p.x - gate.x, p.z - gate.z) < 3.2;
      const foot = this.footIn(craft);
      const d = inside ? 0 : p.z > -660 && gate ? Infinity : Math.min(Math.hypot(p.x - foot.x, p.z - foot.z) - REACH, craft.from(p) - 4);
      if (d <= 0 && (!best || d < best.d)) best = { craft, inside, d };
    }
    return best;
  }

  /** What can be done with a craft from here. */
  choices(c: Craft): Choice[] {
    const { spec } = c;
    const guarded = spec.category === 'fighter' && !this.cleared ? 'Sign in at the guard post by the gate first' : undefined;
    if (this.craft === c && this.walk) return [];
    if (this.craft === c) {
      if (c.travel) return [{ action: 'skip', label: 'Skip to the arrival' }];
      const stopped = c.airborne ? 'Land first' : c.moving ? 'Stop first' : c.spin > 0.35 && spec.category === 'helicopter' && this.role !== 'pilot' ? 'Wait for the rotor' : undefined;
      return [
        ...(this.role === 'pilot' ? [{ action: 'stand' as const, label: 'Leave the controls', blocked: stopped }] : [{ action: 'pilot' as const, label: spec.category === 'helicopter' ? 'Pilot' : 'Pilot / Operate' }]),
        ...(spec.passenger && this.role !== 'pilot' ? [this.travelChoice(c)] : []),
        { action: 'exit', label: spec.category === 'helicopter' ? 'Exit helicopter' : 'Exit aircraft', blocked: stopped },
      ];
    }
    return [
      { action: 'enter', label: spec.category === 'helicopter' ? 'Enter helicopter' : 'Enter aircraft', blocked: guarded },
      { action: 'pilot', label: spec.category === 'helicopter' ? 'Pilot' : 'Pilot / Operate', blocked: guarded },
      ...(spec.passenger ? [this.travelChoice(c)] : []),
      { action: 'inspect', label: 'Walk round and inspect' },
    ];
  }

  private travelChoice(c: Craft): Choice {
    const trip = this.trip(c);
    const label = trip === 'island' ? 'Travel as passenger: Contributor Island' : trip === 'mainland' ? 'Travel as passenger: KAIRO Airport' : 'Travel as passenger: city and bay tour';
    if (!trip) return { action: 'passenger', label: 'Travel as passenger', blocked: 'Only from its own stand' };
    const heli = c.spec.category === 'helicopter';
    if (trip === 'island') {
      const place = heli ? ISLAND_PAD : ISLAND_STAND;
      if (this.crafts.some((o) => o !== c && Math.hypot(o.pose.x - place.x, o.pose.z - place.z) < 22)) return { action: 'passenger', label, blocked: 'The island stand is taken' };
    }
    return { action: 'passenger', label };
  }

  private trip(c: Craft): Travel['to'] | null {
    const { x, z } = c.pose;
    if (c.airborne) return null;
    if (c.spec.category === 'helicopter') {
      if (Math.hypot(x - ISLAND_PAD.x, z - ISLAND_PAD.z) < 5) return 'mainland';
      return c.home || (Math.abs(x - c.spec.home.x) < 4 && Math.abs(z - APRON_SPOT) < 4) ? 'island' : null;
    }
    if (c.spec.route === 'island' && Math.hypot(x - ISLAND_STAND.x, z - ISLAND_STAND.z) < 4) return 'mainland';
    return c.home ? c.spec.route ?? null : null;
  }

  /** The island's aircraft stand has one of these on it. */
  get islandTaken() {
    return this.crafts.some((c) => Math.hypot(c.pose.x - ISLAND_STAND.x, c.pose.z - ISLAND_STAND.z) < 30);
  }

  /** Someone at `from` chooses to do something with a craft. */
  choose(c: Craft, action: Action, from: Place, inside = false) {
    const choice = this.choices(c).find((o) => o.action === action);
    if (!choice) return false;
    if (choice.blocked) {
      this.host.say(`${choice.blocked}.`);
      return false;
    }
    this.inspecting = null;
    if (action === 'inspect') {
      this.inspecting = c;
      return true;
    }
    if (action === 'skip') {
      this.host.fade(() => c.travel?.ops.skip());
      return true;
    }
    if (action === 'exit') {
      this.leave();
      return true;
    }
    if (action === 'stand') {
      this.role = 'seated';
      c.control.secure();
      return true;
    }
    const sit = () => {
      this.role = action === 'pilot' ? 'pilot' : action === 'passenger' ? 'passenger' : 'seated';
      if (action === 'pilot') this.host.say(`You have control of the ${c.spec.name}.`);
      if (action === 'passenger') this.depart(c);
    };
    if (this.craft === c) {
      sit();
      return true;
    }
    this.craft = c;
    this.role = 'seated';
    this.person = { ...from };
    if (inside) {
      // Down the bridge, which has no floor to walk on from here: the picture goes dark for a moment.
      const walk: Walk = { path: [], pace: 0, then: () => {} };
      this.walk = walk;
      this.host.fade(() => {
        // Gone somewhere else while it was dark.
        if (this.walk !== walk) return;
        this.walk = null;
        sit();
      });
      return true;
    }
    const foot = this.footIn(c);
    const sill = c.at(c.spec.door);
    const within = c.at({ x: c.spec.door.x - 0.7, y: c.spec.door.y, z: c.spec.door.z });
    this.walk = { path: [...this.host.route(from, foot), foot, sill, within], then: sit, pace: 2.6 };
    return true;
  }

  /** Down the steps, or through the bridge when it has come back to its gate. */
  private leave() {
    const c = this.craft!;
    c.control.secure();
    this.role = 'seated';
    const foot = this.footIn(c);
    const beyond = onCraft(c.pose, { x: footOf(c.spec).x + 0.9, z: c.spec.door.z });
    if (!this.host.footing(beyond)) {
      this.host.say('There is no way on foot from here. The crew are taking you back.');
      this.bringBack(c);
      return;
    }
    this.person = c.at(c.spec.door);
    this.walk = {
      path: [this.person, foot, { ...beyond, y: c.pose.y }], pace: 2.2,
      then: () => {
        this.craft = null;
        this.host.alight({ ...beyond, y: c.pose.y }, this.yaw);
      },
    };
  }

  /** In the dark, puts craft and player back at its stand. */
  private bringBack(c: Craft) {
    this.lost = true;
    this.host.fade(() => {
      this.lost = false;
      if (this.craft !== c) return;
      this.quit();
      this.host.alight(this.footIn(c), 0);
      this.host.say(`The ${c.spec.name} has been brought back to ${c.spec.stand}.`);
    });
  }

  private depart(c: Craft) {
    const to = this.trip(c);
    if (!to) return;
    const { x, z, yaw } = c.pose;
    const { home, handling } = c.spec;
    if (handling.kind === 'rotor') {
      const { way, towed } = to === 'island' ? toIslandPad(home.x, z) : toHeliport(home.x);
      c.travel = { to, ops: new HeliRoute(way, yaw, handling, towed) };
    } else {
      const legs = to === 'tour' ? tourLegs(x, z) : to === 'island' ? islandLegs(x, z) : mainlandLegs(home.x, home.z);
      c.travel = { to, ops: new AirportOps(legs, false, this.runway) };
    }
    this.host.say(to === 'tour' ? 'Welcome aboard. A round of the city and the bay, then back to the gate.' : `Welcome aboard. Next stop, ${to === 'island' ? 'Contributor Island' : 'KAIRO Airport'}.`);
  }

  /** Signs in at the guard post, or out again. */
  signIn() {
    this.cleared = !this.cleared;
    this.host.say(this.cleared ? 'Signed in. You may board and fly the aircraft in hangars 1 to 5.' : 'Signed out. Thank you.');
  }

  update(dt: number, controls: Controls, person: Place) {
    for (const door of this.doors) {
      const wanted = [...(this.aboard ? [] : [{ p: person, reach: 24 }]), ...this.crafts.filter((c) => c.travel || c === this.craft).map((c) => ({ p: c.pose, reach: 46 }))]
        .some(({ p, reach }) => Math.abs(p.x - door.x) < door.half + 4 && Math.abs(p.z - door.z) < reach);
      // Never closed on anything in the way.
      const free = !this.crafts.some((c) => Math.abs(c.pose.x - door.x) < door.half && Math.abs(c.pose.z - door.z) < c.spec.length / 2 + 1);
      door.open = clamp(door.open + (wanted || !free ? dt : -dt) / 5, 0, 1);
    }
    if (this.inspecting && (this.inspecting.moving || this.inspecting.from(person) > 30)) this.inspecting = null;
    if (this.walk) this.stride(dt);
    for (const c of this.crafts) {
      c.hands = HANDS_OFF;
      if (c.travel) this.carry(dt, c);
      else if (c === this.craft && this.role === 'pilot' && !this.walk) this.fly(dt, c, controls);
      else if (c.control.spin > 0 || c.control.speed > 0) {
        // Left running down.
        if (c !== this.craft || this.role !== 'pilot') c.control.secure();
        c.control.update(dt, HANDS_OFF, { ground: groundAt, hits: () => false });
        c.follow();
      }
      this.tow(dt, c, person);
      const wanted = !c.moving && !c.travel && !(c === this.craft && this.role === 'pilot') && (c.spec.category !== 'helicopter' || c.spin < 0.5);
      c.steps = clamp(c.steps + (wanted ? dt : -dt) / 1.6, 0, 1);
    }
  }

  /** Ground crew bring back what a pilot has walked away from, so that nothing blocks the runway for good. */
  private tow(dt: number, c: Craft, person: Place) {
    const { x, z } = c.pose;
    const allowed = c === this.craft || c.travel || c.moving || c.home || this.trip(c) !== null;
    c.left = allowed ? 0 : c.left + dt;
    if (allowed || c.left < 45 || Math.hypot(person.x - x, person.z - z) < 90) return;
    c.left = 0;
    this.runway.release(c);
    c.send(c.spec.home);
    this.host.say(`Ground crew have towed the ${c.spec.name} back to ${c.spec.stand}.`);
  }

  private stride(dt: number) {
    const walk = this.walk!;
    if (!walk.pace) return;
    let left = walk.pace * dt;
    while (walk.path.length && left > 0) {
      const to = walk.path[0]!;
      const [dx, dy, dz] = [to.x - this.person.x, to.y - this.person.y, to.z - this.person.z];
      const d = Math.hypot(dx, dy, dz);
      if (Math.hypot(dx, dz) > 0.05) {
        const facing = Math.atan2(dx, dz);
        this.yaw += Math.atan2(Math.sin(facing - this.yaw), Math.cos(facing - this.yaw)) * (1 - Math.exp(-10 * dt));
      }
      if (d <= left) {
        this.person = { ...to };
        walk.path.shift();
        left -= d;
      } else {
        const t = left / d;
        this.person = { x: this.person.x + dx * t, y: this.person.y + dy * t, z: this.person.z + dz * t };
        left = 0;
      }
    }
    if (!walk.path.length) {
      this.walk = null;
      walk.then();
    }
  }

  /** Takes the player off at once, for a journey made another way. */
  quit() {
    const c = this.craft;
    this.inspecting = null;
    if (!c) return;
    this.runway.release(c);
    c.send(c.spec.home);
    c.steps = 1;
    this.craft = null;
    this.walk = null;
    this.role = 'seated';
  }

  /** Someone on their way to a craft changes their mind. */
  turnBack() {
    if (!this.craft || !this.walk?.pace || this.person.y > this.craft.pose.y + 0.3) return false;
    const at = this.person;
    this.walk = null;
    this.craft = null;
    this.host.alight(at, this.yaw);
    return true;
  }

  private fly(dt: number, c: Craft, controls: Controls) {
    // It stays where it came to grief until the picture has gone dark.
    if (this.lost) return;
    const { pose } = c.control;
    let hands = controls;
    // Turned back at the edge of the world, and held under its ceiling.
    const out = pose.x < LIMITS.minX || pose.x > LIMITS.maxX || pose.z < LIMITS.minZ || pose.z > LIMITS.maxZ;
    this.warned -= dt;
    if (out && !c.control.onGround) {
      const to = Math.atan2(-pose.x, -400 - pose.z);
      const off = Math.atan2(Math.sin(to - pose.yaw), Math.cos(to - pose.yaw));
      hands = { ...controls, turn: clamp(-off * 2, -1, 1), slide: 0, free: false };
      if (this.warned <= 0) {
        this.warned = 12;
        this.host.say('Tower: you are leaving KAIRO airspace. Turning you back.');
      }
    }
    if (this.roofed) hands = { ...hands, climb: 0 };
    if (pose.y > LIMITS.top) hands = { ...hands, climb: Math.min(hands.climb, -0.4) };
    const { spec } = c;
    c.hands = hands;
    const happened = c.control.update(dt, hands, { ground: groundAt, hits: (at) => this.space.hits(spec, at) });
    c.follow();
    this.bumped -= dt;
    for (const h of happened) this.tell(c, h);
    this.clearance(c);
  }

  /** Scheduled aircraft wait while the player has the runway side, or is coming in to land. */
  private clearance(c: Craft) {
    const { x, y, z } = c.pose;
    // Only from the links on: whoever is ahead on the taxiway has to be able to go first.
    const field = z < TAXIWAY.minZ && z > RUNWAY.minZ - 40 && x > RUNWAY.minX - 60 && x < RUNWAY.maxX + 60 && y < 20;
    const near = y < 110 && c.airborne && x > -1500 && x < 1300 && z < -700;
    if (field || near) this.runway.claim(c, c.airborne);
    else this.runway.release(c);
  }

  private tell(c: Craft, h: Happening) {
    const say = this.host.say;
    if (h === 'stall') say('Stall: put the nose down and add power.');
    else if (h === 'landed') say(c.spec.category === 'helicopter' ? 'Landed.' : 'Good landing. Space brakes.');
    else if (h === 'hard-landing') say('A heavy landing. The engineers will want a look.');
    else if (h === 'rotor-ready') say('Rotor at speed. Hold the up arrow to lift off.');
    else if (h === 'bumped') {
      if (this.bumped <= 0) say('Something is in the way.');
      this.bumped = 3;
    } else if ((h === 'accident' || h === 'ditched') && !this.lost) {
      say(h === 'ditched' ? 'Down in the water. The rescue boat has you.' : 'That is as far as it goes. Nobody is hurt.');
      this.bringBack(c);
    }
  }

  private carry(dt: number, c: Craft) {
    const { ops } = c.travel!;
    const { pose } = c;
    // It waits for a door that is still running back.
    if (this.doors.some((d) => d.open < 0.95 && Math.abs(pose.x - d.x) < d.half && Math.abs(pose.z - d.z) < c.spec.length / 2 + 5 && !c.airborne)) return;
    let done: boolean;
    if (ops instanceof HeliRoute) {
      ops.update(dt);
      Object.assign(pose, ops.pose, { y: ops.pose.y + GROUND });
      c.spin = ops.spin;
      c.speed = ops.speed;
      c.airborne = ops.airborne;
      done = ops.done;
    } else {
      const s = ops.update(dt);
      const last = { x: pose.x, z: pose.z, yaw: pose.yaw };
      const jumped = Math.hypot(s.x - pose.x, s.z - pose.z) > 30;
      pose.x = s.x;
      pose.z = s.z;
      pose.y = GROUND + s.y;
      pose.yaw = s.yaw;
      const turned = Math.atan2(Math.sin(pose.yaw - last.yaw), Math.cos(pose.yaw - last.yaw)) / Math.max(dt, 1e-3);
      c.speed = jumped || dt <= 0 ? 0 : Math.hypot(pose.x - last.x, pose.z - last.z) / dt;
      c.airborne = s.y > 0.3;
      pose.roll = ease(pose.roll, c.airborne ? clamp((-turned * c.speed) / 11, -0.45, 0.45) : 0, 1.6, dt);
      pose.pitch = ease(pose.pitch, s.pitch, 1.8, dt);
      c.spin = ease(c.spin, s.phase === 'takeoff' ? 1 : s.done ? 0 : 0.35, 0.8, dt);
      c.gear = s.gearDown;
      done = s.done;
    }
    if (!done) return;
    const { to } = c.travel!;
    c.travel = null;
    c.control.place({ x: pose.x, y: groundAt(pose.x, pose.z).y, z: pose.z, yaw: pose.yaw });
    c.follow();
    c.steps = 1;
    if (this.craft !== c) return;
    this.role = 'seated';
    this.host.say(to === 'island' ? 'Welcome to Contributor Island.' : 'Welcome to KAIRO Airport.');
    this.leave();
  }

  /** Where a game saved now should put the player: beside the craft at rest, or at its stand. */
  get safeSpot(): Place | null {
    if (!this.craft) return null;
    if (!this.craft.moving && !this.craft.travel) {
      const foot = this.footIn(this.craft);
      if (this.host.footing(foot)) return foot;
    }
    const { home } = this.craft.spec;
    const foot = onCraft(home, footOf(this.craft.spec));
    return { ...foot, y: GROUND };
  }
}

