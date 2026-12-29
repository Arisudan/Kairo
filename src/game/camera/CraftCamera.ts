/**
 * The views of an aircraft: from behind it, from the pilot's eyes, from the back of the flight
 * deck, from a window seat, down the cabin, and round it on the ground. Going from one to another
 * the camera travels rather than jumps.
 */
import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';

type Place = { x: number; y: number; z: number };
export type CraftViewName = 'chase' | 'eyes' | 'cockpit' | 'window' | 'cabin' | 'inspect';
export type CraftSubject = {
  /** A place on the craft in the world. */
  at(p: Place): Place;
  yaw: number;
  /** Metres the outside view stands off, and the height of its middle. */
  view: number;
  middle: number;
  pilot: Place;
  passenger?: Place;
  role: 'pilot' | 'seat' | 'inspect';
  onGround: boolean;
  /** The ground under the camera. */
  ground(x: number, z: number): number;
};
const VIEWS: Record<CraftSubject['role'], CraftViewName[]> = { pilot: ['chase', 'eyes', 'cockpit'], seat: ['window', 'cabin', 'chase'], inspect: ['inspect'] };
/** What a view is called on screen. */
export const VIEW_NAMES: Record<CraftViewName, string> = { chase: 'outside', eyes: 'pilot', cockpit: 'cockpit', window: 'window seat', cabin: 'cabin', inspect: 'inspection' };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TRAVEL = 0.9;

export class CraftCamera {
  private subject: CraftSubject | null = null;
  private view = 0;
  /** Inside: where the head is turned, from straight ahead. Outside: round from behind. */
  private yaw = 0;
  private pitch = 0;
  private yawNow = 0;
  private pitchNow = 0;
  private idle = 0;
  private distance = 1;
  private boom = 0;
  private trail = 0;
  private blend = 1;
  private readonly from = new Vector3();
  private readonly fromTurn = new Quaternion();
  private readonly look = new Vector3();
  /** True for the one frame after the last craft was let go. */
  justLeft = false;
  heading = 0;

  get active() {
    return this.subject !== null;
  }
  get name(): CraftViewName | null {
    return this.subject ? VIEWS[this.subject.role][this.view % VIEWS[this.subject.role].length]! : null;
  }
  /** The camera is within the craft, so its inside is what has to be drawn. */
  get inside() {
    return this.name !== null && this.name !== 'chase' && this.name !== 'inspect';
  }

  set(subject: CraftSubject | null) {
    this.justLeft = this.subject !== null && subject === null;
    if (subject && this.subject?.role !== subject.role) {
      this.view = 0;
      this.settle(subject);
      if (!this.subject) this.trail = subject.yaw;
    }
    this.subject = subject;
    if (subject) this.heading = subject.yaw;
  }

  /** The next view for whoever is aboard. */
  cycle() {
    if (!this.subject || this.subject.role === 'inspect') return;
    this.view = (this.view + 1) % VIEWS[this.subject.role].length;
    this.settle(this.subject);
  }

  private settle(subject: CraftSubject) {
    const name = VIEWS[subject.role][this.view]!;
    this.blend = 0;
    this.boom = 0;
    this.distance = 1;
    this.idle = 9;
    // A window seat looks out of its window, a little ahead.
    this.yaw = this.yawNow = name === 'window' ? 1.25 : name === 'inspect' ? 0.8 : name === 'cabin' ? 0 : 0;
    this.pitch = this.pitchNow = name === 'chase' ? 0.2 : name === 'inspect' ? 0.12 : name === 'eyes' ? (subject.pilot.x ? 0.3 : 0.2) : name === 'cockpit' ? 0.24 : 0.04;
  }

  orbit(dx: number, dy: number) {
    this.idle = 0;
    if (this.inside) {
      this.yaw = clamp(this.yaw - dx * 0.004, -2.4, 2.4);
      this.pitch = clamp(this.pitch + dy * 0.003, -1.1, 1.1);
    } else {
      this.yaw -= dx * 0.0055;
      this.pitch = clamp(this.pitch + dy * 0.004, -0.5, 1.35);
    }
  }

  zoom(factor: number) {
    if (!this.inside) this.distance = clamp(this.distance / factor, 0.55, 2);
  }

  /** Moves the camera and says what it looks at, or null when there is no craft to look at. */
  update(dt: number, camera: PerspectiveCamera, clearance: (pivot: Vector3, dir: Vector3, right: Vector3, length: number) => number): Vector3 | null {
    const s = this.subject;
    if (!s) {
      camera.up.set(0, 1, 0);
      return null;
    }
    if (this.blend === 0) {
      this.from.copy(camera.position);
      this.fromTurn.copy(camera.quaternion);
    }
    this.idle += dt;
    const name = this.name!;
    // Left alone, the view from behind swings back behind.
    if (name === 'chase' && this.idle > 2.5) {
      this.yaw += (Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2 - this.yaw) * (1 - Math.exp(-1.6 * dt));
      this.pitch += (0.2 - this.pitch) * (1 - Math.exp(-1.2 * dt));
    }
    const ease = 1 - Math.exp(-18 * dt);
    this.yawNow += (this.yaw - this.yawNow) * ease;
    this.pitchNow += (this.pitch - this.pitchNow) * ease;
    let fov: number;
    if (this.inside) {
      const seat = name === 'eyes' ? s.pilot
        : name === 'cockpit' ? { x: s.pilot.x * 0.2, y: s.pilot.y + 0.16, z: s.pilot.z - (s.passenger ? 0.95 : 0.35) }
        : name === 'window' ? s.passenger! : { x: 0, y: s.passenger!.y + 0.42, z: s.passenger!.z - (s.pilot.z - s.passenger!.z > 6 ? 4 : 1.1) };
      const eye = s.at(seat);
      const [cp, sp] = [Math.cos(this.pitchNow), Math.sin(this.pitchNow)];
      const ahead = s.at({ x: seat.x + Math.sin(this.yawNow) * cp, y: seat.y - sp, z: seat.z + Math.cos(this.yawNow) * cp });
      const over = s.at({ x: seat.x, y: seat.y + 1, z: seat.z });
      camera.position.set(eye.x, eye.y, eye.z);
      camera.up.set(over.x - eye.x, over.y - eye.y, over.z - eye.z);
      this.look.set(ahead.x, ahead.y, ahead.z);
      fov = name === 'cabin' || name === 'cockpit' ? 74 : 66;
    } else {
      camera.up.set(0, 1, 0);
      const turn = Math.atan2(Math.sin(s.yaw - this.trail), Math.cos(s.yaw - this.trail));
      this.trail += turn * (1 - Math.exp(-(name === 'inspect' ? 30 : 3.2) * dt));
      const middle = s.at({ x: 0, y: s.middle, z: 0 });
      const pivot = new Vector3(middle.x, middle.y + (name === 'chase' ? s.view * 0.07 : 0), middle.z);
      const round = this.trail + Math.PI + this.yawNow;
      const level = Math.cos(this.pitchNow);
      const dir = new Vector3(Math.sin(round) * level, Math.sin(this.pitchNow), Math.cos(round) * level);
      const goal = s.view * this.distance * (name === 'inspect' ? 0.78 : 1);
      let clear = goal;
      const floor = s.ground(pivot.x + dir.x * goal, pivot.z + dir.z * goal) + 0.7;
      if (dir.y < 0) clear = Math.min(clear, Math.max(2, (pivot.y - floor) / -dir.y));
      // Only on the ground and low down is there anything to keep out of.
      if (pivot.y < 60) clear = Math.min(clear, clearance(pivot, dir, new Vector3(Math.cos(round), 0, -Math.sin(round)), clear));
      if (this.boom === 0) this.boom = clear;
      this.boom += (clear - this.boom) * (1 - Math.exp(-(clear < this.boom ? 14 : 3) * dt));
      camera.position.copy(pivot).addScaledVector(dir, this.boom);
      camera.position.y = Math.max(camera.position.y, s.ground(camera.position.x, camera.position.z) + 0.6);
      this.look.copy(pivot);
      fov = 52;
    }
    const turnTo = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(camera.position, this.look, camera.up));
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / TRAVEL + 1e-6);
      const t = this.blend * this.blend * (3 - 2 * this.blend);
      camera.position.lerpVectors(this.from, camera.position, t);
      turnTo.slerpQuaternions(this.fromTurn, turnTo, t);
    }
    camera.quaternion.copy(turnTo);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-7 * dt));
      camera.updateProjectionMatrix();
    }
    return this.look;
  }
}
