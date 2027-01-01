/**
 * Helicopter handling. The rotor has to come up to speed before it lifts; after that it goes the
 * way it leans, holds its height by itself and settles into a hover when the stick is let go. On
 * the ground a tug moves it, which is how it leaves its bay. Pure logic, stepped at a fixed rate.
 */
import type { RotorHandling } from '../../../data/airportFleet.ts';
import { clamp, ease, G, SLICE, step, type Attitude, type Controls, type CraftController, type Happening, type Surroundings } from './pilot.ts';

/** Metres a second it is towed at. */
export const TOW = 2.6;
/** The rotor carries it from here up. */
const FLYING = 0.96;

export class HelicopterController implements CraftController {
  readonly pose: Attitude = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yawing = 0;
  private towing = 0;
  /** The rotor is being run up, or is running. */
  running = false;
  spin = 0;
  onGround = true;
  readonly gear = true;
  private left = 0;
  private ready = false;

  readonly handling: RotorHandling;

  constructor(handling: RotorHandling) {
    this.handling = handling;
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  get rise() {
    return this.vy;
  }
  get throttle() {
    return this.running ? 1 : 0;
  }

  place(pose: Partial<Attitude>) {
    Object.assign(this.pose, { pitch: 0, roll: 0 }, pose);
    this.vx = this.vy = this.vz = this.yawing = this.towing = 0;
    this.running = this.ready = false;
    this.spin = 0;
    this.onGround = true;
  }

  secure() {
    if (this.onGround) {
      this.running = false;
      this.vx = this.vz = this.towing = 0;
    }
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
    const p = this.pose;
    if (c.climb > 0) this.running = true;
    this.spin = step(this.spin, this.running ? 1 : 0, dt / (this.running ? h.spool : h.spool * 1.6));
    if (this.spin >= FLYING && !this.ready) {
      this.ready = true;
      heard.push('rotor-ready');
    }
    if (this.spin < 0.5) this.ready = false;
    const before = { ...p };
    const below = world.ground(p.x, p.z);
    if (this.onGround) {
      this.towing = ease(this.towing, c.brake ? 0 : c.power * TOW, 2.5, dt);
      if (Math.abs(this.towing) < 0.02) this.towing = 0;
      p.yaw -= c.turn * 0.5 * Math.min(1, Math.abs(this.towing)) * Math.sign(this.towing) * dt;
      this.vx = Math.sin(p.yaw) * this.towing;
      this.vz = Math.cos(p.yaw) * this.towing;
      p.pitch = ease(p.pitch, 0, 6, dt);
      p.roll = ease(p.roll, 0, 6, dt);
      this.vy = 0;
      if (c.climb > 0 && this.spin >= FLYING) {
        this.onGround = false;
        this.vx = this.vz = this.towing = 0;
        this.vy = 0.4;
        heard.push('airborne');
      }
    } else {
      const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const ahead = this.vx * sin + this.vz * cos;
      const across = this.vx * cos - this.vz * sin; // to its left
      const height = p.y - below.y;
      // Close to the ground it is flown gently. Let go, it leans against its own drift.
      const reach = h.tilt * clamp(0.45 + height / 25, 0, 1);
      const hold = (v: number) => clamp(-v * 0.05, -h.tilt * 0.7, h.tilt * 0.7);
      const fore = c.brake ? hold(ahead) * 1.4 : Math.abs(c.power) > 0.05 ? c.power * reach : hold(ahead);
      const side = c.brake ? hold(across) * 1.4 : Math.abs(c.slide) > 0.05 ? -c.slide * reach * 0.8 : hold(across);
      p.pitch = ease(p.pitch, -fore, h.lean, dt);
      p.roll = ease(p.roll, -side, h.lean, dt);
      const drag = (G * Math.tan(h.tilt)) / h.top;
      const push = G * Math.tan(-p.pitch) - ahead * drag;
      const shove = G * Math.tan(-p.roll) - across * drag * 1.6;
      this.vx += (sin * push + cos * shove) * dt;
      this.vz += (cos * push - sin * shove) * dt;
      this.yawing = ease(this.yawing, -c.turn * h.turn * clamp(1.15 - this.speed / (h.top * 1.6), 0.4, 1), 3.2, dt);
      p.yaw += this.yawing * dt;
      // Turning at speed carries it round, not just its nose.
      const carried = this.yawing * dt * clamp(this.speed / 20, 0, 1);
      const [cs, sn] = [Math.cos(carried), Math.sin(carried)];
      [this.vx, this.vz] = [this.vx * cs + this.vz * sn, this.vz * cs - this.vx * sn];
      // The collective asks for a rate of climb; the air cushions the last few metres.
      const down = c.climb < 0 ? Math.min(h.climb * 0.8, 0.9 + height * 0.35) : 0;
      this.vy = ease(this.vy, c.climb > 0 ? c.climb * h.climb : c.climb * down, 1.5, dt);
    }
    p.x += this.vx * dt;
    p.y += this.vy * dt;
    p.z += this.vz * dt;
    if (world.hits(p) && !world.hits(before)) {
      const hard = !this.onGround && Math.hypot(this.vx, this.vy, this.vz) > 7;
      const y = p.y;
      Object.assign(p, before);
      if (hard) {
        heard.push('accident');
        return;
      }
      if (this.speed > 0.5) heard.push('bumped');
      // In the air it drifts clear: left touching, it could neither climb nor lean away again.
      const off = this.onGround || this.speed < 0.01 ? 0.2 : Math.max(0.2, 1.2 / this.speed);
      this.vx *= -off;
      this.vz *= -off;
      // Alongside, only the way sideways is barred, not the way up or down.
      if (!this.onGround && !world.hits({ ...before, y })) p.y = y;
      else this.vy = Math.min(0, this.vy);
      this.towing = 0;
    }
    const under = world.ground(p.x, p.z);
    if (this.onGround) {
      if (under.water || Math.abs(under.y - below.y) > 0.12) {
        Object.assign(p, before);
        this.towing = 0;
      } else p.y = under.y;
      return;
    }
    if (p.y > under.y) return;
    if (under.water) {
      heard.push('ditched');
      return;
    }
    if (-this.vy > h.sink || this.speed > 14) {
      heard.push('accident');
      return;
    }
    heard.push(-this.vy > h.sink * 0.6 ? 'hard-landing' : 'landed');
    p.y = under.y;
    this.onGround = true;
    this.vx = this.vy = this.vz = this.yawing = this.towing = 0;
  }
}
