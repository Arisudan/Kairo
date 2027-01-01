/**
 * Fixed-wing handling, airliner to fighter by numbers alone. On its wheels it rolls, steers by the
 * nose wheel and leans on its brakes; in the air it is a point mass carried by its wings, flown by
 * a computer that holds the climb and bank asked for as far as speed and strength allow. Too slow,
 * the wings let go and it sinks. Pure logic, stepped at a fixed rate.
 */
import type { WingHandling } from '../../../data/airportFleet.ts';
import { clamp, ease, G, SLICE, step, type Attitude, type Controls, type CraftController, type Happening, type Surroundings } from './pilot.ts';

/** Radians of angle of attack at which the wing gives up. */
const STALLED = 0.25;
/** Below this much of the lever the engines only taxi it. */
export const TAXI_POWER = 0.3;
/** Metres a second a tug pushes it back. */
export const PUSHBACK = 2.2;
/** The undercarriage folds this far up, and comes down again below this. */
const GEAR_UP = 25;
const GEAR_DOWN = 90;

export class AircraftController implements CraftController {
  readonly pose: Attitude = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  /** Along its path. */
  private v = 0;
  /** The climb angle of that path. */
  private path = 0;
  /** The heading of that path, and how far the nose is swung off it. */
  private track = 0;
  private slip = 0;
  private held = 0;
  private nose = 0;
  private steer = 0;
  throttle = 0;
  spin = 0;
  onGround = true;
  gear = true;
  private left = 0;
  private warned = 0;

  readonly handling: WingHandling;

  constructor(handling: WingHandling) {
    this.handling = handling;
  }

  get speed() {
    return Math.abs(this.v) * Math.cos(this.path);
  }
  /** Backwards while a tug pushes. */
  get velocity() {
    return this.v;
  }
  get rise() {
    return this.v * Math.sin(this.path);
  }
  /** Lift-off speed with the nose raised. */
  get rotate() {
    return this.handling.stall * 1.2;
  }

  place(pose: Partial<Attitude>) {
    Object.assign(this.pose, { pitch: 0, roll: 0 }, pose);
    this.track = this.pose.yaw;
    this.v = this.path = this.slip = this.held = this.nose = this.steer = 0;
    this.throttle = this.spin = 0;
    this.onGround = this.gear = true;
  }

  /** For tests, and for taking over in the air. */
  launch(pose: Partial<Attitude>, speed: number) {
    this.place(pose);
    this.v = speed;
    this.onGround = false;
    this.throttle = this.spin = 0.6;
  }

  secure() {
    this.throttle = 0;
    if (this.onGround) this.v = 0;
  }

  update(dt: number, controls: Controls, world: Surroundings): Happening[] {
    const heard: Happening[] = [];
    this.left = Math.min(this.left + dt, 0.25);
    while (this.left >= SLICE) {
      this.left -= SLICE;
      this.advance(SLICE, controls, world, heard);
    }
    return heard;
  }

  private advance(dt: number, c: Controls, world: Surroundings, heard: Happening[]) {
    const h = this.handling;
    // On the ground the lever moves slowly through its first part, which is for taxiing.
    const lever = this.onGround && (this.throttle < TAXI_POWER || c.power < 0) && this.v < h.taxi * 1.5 ? 0.16 : 0.5;
    this.throttle = clamp(this.throttle + c.power * lever * dt, 0, 1);
    if (c.brake && this.onGround) this.throttle = step(this.throttle, 0, 1.2 * dt);
    this.spin = ease(this.spin, this.throttle, 1 / h.spool, dt);
    const before = { ...this.pose };
    if (this.onGround) this.roll(dt, c, world, heard);
    else this.fly(dt, c, world, heard);
    if (heard.includes('accident') || heard.includes('ditched')) return;
    if (world.hits(this.pose) && !world.hits(before)) {
      // At taxiing speed it only stops; faster than that it is an accident.
      if (!this.onGround || Math.abs(this.v) > h.taxi + 6) heard.push('accident');
      else if (Math.abs(this.v) > 0.3) heard.push('bumped');
      Object.assign(this.pose, before);
      this.v = 0;
      this.throttle = 0;
    }
  }

  /** On its wheels. */
  private roll(dt: number, c: Controls, world: Surroundings, heard: Happening[]) {
    const h = this.handling;
    const p = this.pose;
    const here = world.ground(p.x, p.z);
    const share = this.v / h.top;
    let push = h.power * this.spin * (1 - share * Math.abs(share));
    // Idling engines do not move it: it takes a little power to break away.
    if (this.v < 0.5 && this.spin < 0.06) push = 0;
    // Taxiing power settles at taxiing speed.
    // Taxiing it slows for its corners by itself.
    const corner = h.taxi * (1 - 0.6 * Math.abs(c.turn));
    const taxiing = this.throttle < TAXI_POWER;
    if (taxiing) push *= clamp((corner - this.v) / 3, 0, 1);
    const drag = 0.12 + (here.rough ? 1.1 : 0) + 0.0001 * this.v * this.v;
    // Nearly stopped with the power off, holding back calls the tug.
    if (c.power < 0 && this.throttle < 0.01 && this.v < 0.6 && !c.brake) this.v = step(this.v, -PUSHBACK, 0.7 * dt);
    else {
      const slow = drag + (c.brake ? h.brakes : c.power < 0 && this.throttle < 0.02 ? h.brakes * 0.55 : 0);
      this.v += push * dt;
      this.v = step(this.v, 0, (slow + (taxiing && this.v > corner && this.v < h.taxi * 1.3 ? 1.6 : 0)) * dt);
    }
    // Turned tightly at a walk and gently at speed, so that it never slides.
    const most = Math.min(1.05, Math.atan((3.6 * h.wheelbase) / Math.max(1, this.v * this.v)));
    this.steer = ease(this.steer, -c.turn * most, 3, dt);
    p.yaw += ((this.v * Math.tan(this.steer)) / h.wheelbase) * dt;
    this.track = p.yaw;
    this.slip = 0;
    p.roll = ease(p.roll, 0, 5, dt);
    // The nose comes up only once there is air over the tail.
    const lift = clamp((this.v / this.rotate - 0.82) / 0.15, 0, 1);
    this.nose = step(this.nose, c.climb > 0 ? 0.2 * lift * c.climb : 0, h.pitchRate * dt);
    p.pitch = this.nose;
    p.x += Math.sin(p.yaw) * this.v * dt;
    p.z += Math.cos(p.yaw) * this.v * dt;
    const next = world.ground(p.x, p.z);
    if (next.water) {
      heard.push('ditched');
      return;
    }
    // A bank too steep to roll up.
    if (Math.abs(next.y - here.y) > Math.max(0.02, Math.abs(this.v) * dt * 0.35)) {
      p.x -= Math.sin(p.yaw) * this.v * dt;
      p.z -= Math.cos(p.yaw) * this.v * dt;
      if (this.v > h.taxi + 6) heard.push('accident');
      this.v = 0;
    } else p.y = next.y;
    if ((this.v / h.stall) ** 2 * (this.nose / STALLED) > 1.02) {
      this.onGround = false;
      this.path = 0.01;
      this.held = 0.09;
      heard.push('airborne');
    }
  }

  /** On its wings. */
  private fly(dt: number, c: Controls, world: Surroundings, heard: Happening[]) {
    const h = this.handling;
    const p = this.pose;
    const below = world.ground(p.x, p.z);
    const height = p.y - below.y;
    // The wings can carry this many times its weight at this speed.
    const carry = (this.v / h.stall) ** 2;
    this.held = clamp(this.held + c.climb * h.pitchRate * dt, -h.climb * 0.8, h.climb);
    let wanted = this.held;
    // It will not climb itself into a stall, nor fly itself into the ground.
    if (this.v < h.stall * 1.12) wanted = Math.min(wanted, -0.05);
    if (height < 60 && c.climb >= 0) wanted = Math.max(wanted, -Math.asin(clamp((1.1 + height * 0.3) / Math.max(20, this.v), 0, 0.5)));
    else if (height < 60) wanted = Math.max(wanted, -Math.asin(clamp((2.6 + height * 0.45) / Math.max(20, this.v), 0, 0.6)));
    const authority = clamp(this.v / (h.stall * 1.3), 0.25, 1);
    if (c.free && h.bank > 1) p.roll += c.turn * h.rollRate * authority * dt;
    else {
      p.roll = Math.atan2(Math.sin(p.roll), Math.cos(p.roll));
      // Close to the ground the wings are kept off it.
      const bank = h.bank * clamp(0.25 + height / 40, 0, 1);
      p.roll += clamp((c.turn * bank - p.roll) * 3, -h.rollRate * authority, h.rollRate * authority) * dt;
    }
    const upright = Math.cos(p.roll);
    let load: number;
    if (upright > 0.22) load = (Math.cos(this.path) + (this.v * clamp((wanted - this.path) * 2.2, -h.pitchRate, h.pitchRate)) / G) / upright;
    else load = 1 + Math.max(0, c.climb) * (h.pull - 1);
    load = clamp(load, -0.6, h.pull);
    const stalled = load > carry;
    load = Math.min(load, carry);
    const v = Math.max(8, this.v);
    this.path = clamp(this.path + (G / v) * (load * upright - Math.cos(this.path)) * dt, -1.2, 1.2);
    // Leaning turns it; the rudder swings the nose and brings the path round after it.
    this.slip = ease(this.slip, -c.slide * 0.14, 2, dt);
    // The world is small, so an airliner comes round quicker than its bank alone would bring it.
    this.track += (-(h.agile * G * load * Math.sin(p.roll)) / (v * Math.max(0.3, Math.cos(this.path))) + this.slip * 0.5) * dt;
    const share = this.v / h.top;
    const drag = h.power * share * share + (0.35 * load * load) / Math.max(0.3, carry) + (this.gear ? 0.25 : 0) + (c.brake ? h.brakes * 0.45 : 0);
    this.v = Math.max(5, this.v + (h.power * this.spin - drag - G * Math.sin(this.path) * 0.8) * dt);
    const attack = carry > 0.05 ? clamp((STALLED * load) / carry, -0.08, STALLED) : STALLED;
    p.pitch = ease(p.pitch, this.path + attack * upright, 5, dt);
    p.yaw = this.track + this.slip;
    const flat = this.v * Math.cos(this.path) * dt;
    p.x += Math.sin(this.track) * flat;
    p.z += Math.cos(this.track) * flat;
    p.y += this.v * Math.sin(this.path) * dt;
    this.warned -= dt;
    if (stalled && this.v < h.stall * 1.05 && this.warned <= 0) {
      heard.push('stall');
      this.warned = 4;
    }
    this.gear = this.gear ? height < GEAR_UP || this.rise <= 0.5 : height < GEAR_DOWN && this.rise < 0.5;
    const under = world.ground(p.x, p.z);
    if (p.y > under.y) return;
    if (under.water) {
      heard.push('ditched');
      return;
    }
    const sink = -this.rise;
    if (sink > h.sink || Math.abs(p.roll) > 0.42 || under.y - below.y > 0.6) {
      heard.push('accident');
      return;
    }
    heard.push(sink > h.sink * 0.55 ? 'hard-landing' : 'landed');
    p.y = under.y;
    this.onGround = this.gear = true;
    this.v *= Math.cos(this.path);
    this.path = this.held = 0;
    this.nose = clamp(p.pitch, 0, 0.2);
    this.track = p.yaw;
    this.throttle = Math.min(this.throttle, 0.1);
  }
}
