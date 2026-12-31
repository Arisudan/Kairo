import {
  Camera,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type Object3D,
} from 'three';
import type { GameMode } from '../core/types';
import { CraftCamera } from './CraftCamera.ts';
import { WORLD_BOUNDS } from '../world/land.ts';
import { terrainHeight } from '../world/terrain.ts';
import { onVehicle } from '../transport/RideManager.ts';
import { FERRY_SEAT } from '../transport/TransportManager.ts';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const EYE_HEIGHT = 1.62;
const THIRD_PERSON_FOV = 48;
const FIRST_PERSON_FOV = 68;
const SEATED_EYE_HEIGHT = 1.2;
/** The cabin view's corner, relative to the vehicle: high up at the back. */
const CABIN_VIEW = { x: -1.9, y: 3.0, z: -4.4 };

/** How far the view tips: looking up from the ground, and down from above. */
export const PITCH_MIN = (-75 * Math.PI) / 180;
export const PITCH_MAX = (80 * Math.PI) / 180;
/** Nearly level, so that a great hall is seen rather than its floor. */
const HALL_PITCH = 0.06;
/** How quickly the view takes up where the mouse has put it. */
const TURN_RATE = 30;
/** The boom shortens at once for a wall, and lengthens gently once it has passed. */
const PULL_IN = 35;
const EASE_OUT = 5;
/** Over the right shoulder on foot, and further over while aiming. */
const SHOULDER = 0.35;
const AIM_SHOULDER = 0.65;
const AIM_FOV = 34;
/** Half the thickness of the boom, so that it does not slip past an edge a single ray would miss. */
const BOOM_RADIUS = 0.3;
/** At the wheel: seconds without the mouse before the view swings back behind. */
const RECENTRE_AFTER = 1.5;
const BLOCKS = /^(BLD_|ENG_|ROB_|HQ_|CS_|BW_|Hangar_)/;

/** A car or van the camera must not sit inside: its footprint and how tall it is. */
export type Box = { x: number; z: number; yaw: number; halfWidth: number; halfLength: number; height: number };

/** How far along a ray the box begins, or null when the ray misses it. */
function entry(from: Vector3, dir: Vector3, box: Box): number | null {
  const sin = Math.sin(box.yaw);
  const cos = Math.cos(box.yaw);
  const dx = from.x - box.x;
  const dz = from.z - box.z;
  // Across, up and along the vehicle.
  const axes = [
    [dx * cos - dz * sin, dir.x * cos - dir.z * sin, -box.halfWidth, box.halfWidth],
    [from.y, dir.y, 0, box.height],
    [dx * sin + dz * cos, dir.x * sin + dir.z * cos, -box.halfLength, box.halfLength],
  ] as const;
  let near = 0;
  let far = Infinity;
  for (const [at, step, low, high] of axes) {
    if (Math.abs(step) < 1e-9) {
      if (at < low || at > high) return null;
      continue;
    }
    const a = (low - at) / step;
    const b = (high - at) / step;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

export type RideView = 'outside' | 'seat' | 'cabin';
export const RIDE_VIEWS: RideView[] = ['outside', 'seat', 'cabin'];
/** `reach` marks an aircraft: only the outside view, from that many times further off. */
type Vehicle = { x: number; z: number; yaw: number; y?: number; reach?: number };

export class CameraManager {
  readonly ortho: OrthographicCamera;
  readonly persp: PerspectiveCamera;
  // Adventure is the only view; the mode is never town.
  private mode: GameMode = 'adventure';

  // Town View (Orthographic) state
  private isoOffset = new Vector3(72, 60, 72);
  readonly overviewTarget = new Vector3(32, 1.0, -18);
  readonly isoTarget = new Vector3(19.5, 1.0, 0);
  readonly isoGoalTarget = new Vector3(19.5, 1.0, 0);
  isoZoom = 0.18;
  isoGoalZoom = 0.18;
  private savedView: { target: Vector3; zoom: number } | null = null;

  // Adventure Mode (Third-Person Perspective) state
  private tpYaw = Math.PI * 0.25;
  private tpPitch = 0.42;
  /** Seconds left of levelling the view, on coming in under a high roof. */
  private levelling = 0;
  private tpPresets = [5.5, 8.0, 12.0];
  private tpPresetIdx = 1;
  private fp = false;
  private fpPitch = 0; // positive looks down, as in third person
  private tpGoalDist = 8.0;
  private tpDist = 8.0;
  private tpLookAt = new Vector3();
  private raycaster = new Raycaster();
  /** The angles on screen, which follow `tpYaw`, `tpPitch` and `fpPitch`. */
  private yawNow = this.tpYaw;
  private pitchNow = this.tpPitch;
  private eyesPitch = 0;
  private idle = 0;
  private last: Vector3 | null = null;
  private speed = 0;
  /** Held to aim: a tighter view over the shoulder. */
  aiming = false;
  /** Held to look back the way you came. */
  lookBehind = false;
  /** The car's speed forwards while the player drives it, else 0. */
  drivingSpeed = 0;
  /** The driver's eye in a train's cab, or null. */
  cab: { x: number; y: number; z: number; yaw: number } | null = null;
  /** The views from and round an aircraft, while there is one to look at. */
  readonly craft = new CraftCamera();
  /** Watching the train from outside instead. */
  cabOutside = false;
  private cabLook = { yaw: 0, pitch: 0.05 };
  /** Walking about in a train: the longest the boom behind the explorer may be, or null outdoors. */
  indoors: number | null = null;
  /** Seated, so the eyes are lower. */
  seated = false;
  /** Vehicles near the player, which block the view as walls do. */
  vehicles: Box[] = [];

  // Views while a vehicle carries the player
  private vehicle: Vehicle | null = null;
  private rideViewIdx = 0;
  private ridePitch = 0; // positive looks down
  private rideDist = 22;

  private coarse = false;

  constructor() {
    this.ortho = new OrthographicCamera(-10, 10, 10, -10, 0.1, 600);
    this.persp = new PerspectiveCamera(THIRD_PERSON_FOV, innerWidth / Math.max(1, innerHeight), 0.15, 900);
    this.updateCoarse();
    this.isoZoom = this.getOverviewZoom();
    this.isoGoalZoom = this.isoZoom;
  }

  get activeCamera(): Camera {
    return this.mode === 'town' ? this.ortho : this.persp;
  }

  get currentMode(): GameMode {
    return this.mode;
  }

  get adventureYaw(): number {
    return this.mode === 'town' ? Math.PI * 0.25 : this.tpYaw;
  }

  /** Turns the follow camera so that it looks along a heading (0 is +z). */
  faceHeading(heading: number) {
    this.tpYaw = this.yawNow = heading + Math.PI;
  }

  /** Puts the eye at one place looking at another, for this frame. */
  hold(from: [number, number, number], to: [number, number, number], fov: number) {
    this.persp.position.set(...from);
    this.persp.lookAt(...to);
    this.persp.fov = fov;
    this.persp.updateProjectionMatrix();
  }

  /** Turns the view with a carriage going round a curve. */
  turn(by: number) {
    this.tpYaw += by;
    this.yawNow += by;
  }

  /** The heading the camera looks along. */
  get lookHeading(): number {
    return this.tpYaw + Math.PI;
  }

  getOverviewZoom(): number {
    return this.coarse ? 0.12 : 0.18;
  }

  updateCoarse() {
    this.coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  }

  resize() {
    this.updateCoarse();
    const aspect = innerWidth / Math.max(1, innerHeight);
    this.persp.aspect = aspect;
    this.persp.updateProjectionMatrix();
    this.updateOrthoProjection();
  }

  private updateOrthoProjection() {
    const aspect = innerWidth / Math.max(1, innerHeight);
    const halfH = (this.coarse ? 9.2 : 7.6) / this.isoZoom;
    const halfW = halfH * aspect;
    this.ortho.left = -halfW;
    this.ortho.right = halfW;
    this.ortho.top = halfH;
    this.ortho.bottom = -halfH;
    this.ortho.position.copy(this.isoTarget).add(this.isoOffset);
    this.ortho.lookAt(this.isoTarget);
    this.ortho.updateProjectionMatrix();
  }

  setMode(_mode: GameMode, playerPos?: Vector3) {
    // Adventure is the only view: any request for another mode stays in Adventure.
    this.mode = 'adventure';
    if (playerPos) this.tpLookAt.set(playerPos.x, playerPos.y + 1.4, playerPos.z);
  }

  get firstPerson(): boolean {
    return this.fp;
  }

  /** The view in use while riding, or null on foot. */
  get rideView(): RideView | null {
    if (!this.vehicle) return null;
    return this.vehicle.reach ? 'outside' : RIDE_VIEWS[this.rideViewIdx];
  }

  /** Called every frame with the vehicle carrying the player, or null when nothing does. */
  setRide(vehicle: Vehicle | null) {
    if (vehicle && !this.vehicle) {
      this.rideViewIdx = 0;
      this.ridePitch = 0;
    }
    if (!vehicle && this.vehicle) this.tpDist = 0; // ease back out behind the explorer
    this.vehicle = vehicle;
  }

  /** True when the view is from the explorer's eyes, so their body must not be drawn. */
  isAtEyes(thirdPersonOnly = false): boolean {
    if (this.mode !== 'adventure') return false;
    if (this.vehicle) return this.rideView === 'seat';
    return this.fp && !thirdPersonOnly;
  }

  toggleFirstPerson() {
    if (this.vehicle) return; // the ride has its own views
    this.fp = !this.fp;
    this.fpPitch = 0;
  }

  /** Near, middle, far, first person, and round again. */
  cycleThirdPersonPreset() {
    if (this.vehicle?.reach) return;
    if (this.vehicle) {
      // Outside, seat, cabin, and round again.
      this.rideViewIdx = (this.rideViewIdx + 1) % RIDE_VIEWS.length;
      // From the seat, look ahead; from the corner of the cabin, look at the seat.
      if (this.rideView === 'seat') this.faceHeading(this.vehicle.yaw);
      if (this.rideView === 'cabin') {
        this.faceHeading(this.vehicle.yaw + Math.atan2(-CABIN_VIEW.x, FERRY_SEAT.z - CABIN_VIEW.z));
      }
      this.ridePitch = 0;
    } else if (this.fp) {
      this.fp = false;
      this.tpPresetIdx = 0;
    } else if (this.tpPresetIdx === this.tpPresets.length - 1) {
      this.toggleFirstPerson();
      return;
    } else {
      this.tpPresetIdx += 1;
    }
    this.tpGoalDist = this.tpPresets[this.tpPresetIdx];
  }

  panTown(dx: number, dy: number) {
    const scale = (this.coarse ? 18 : 15) / (innerHeight * this.isoZoom);
    const panX = (-dx - dy) * scale * 0.707;
    const panZ = (dx - dy) * scale * 0.707;
    this.isoGoalTarget.x = clamp(this.isoGoalTarget.x + panX, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    this.isoGoalTarget.z = clamp(this.isoGoalTarget.z + panZ, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
  }

  /** Where the rider of a cab or a driver's seat is looking. */
  get seatLook() {
    return { ...this.cabLook, outside: this.cabOutside };
  }

  /** Looking straight ahead again, on taking a new seat or leaving one. */
  resetCabLook(pitch = 0.05) {
    this.cabLook.yaw = 0;
    this.cabLook.pitch = pitch;
  }

  orbitThirdPerson(dx: number, dy: number) {
    this.idle = 0;
    if (this.craft.active) {
      this.craft.orbit(dx, dy);
      return;
    }
    if (this.cab && !this.cabOutside) {
      this.cabLook.yaw = clamp(this.cabLook.yaw - dx * 0.004, -2, 2);
      this.cabLook.pitch = clamp(this.cabLook.pitch + dy * 0.003, -0.5, 0.7);
      return;
    }
    this.tpYaw -= dx * 0.0065;
    if (this.vehicle && this.rideView !== 'outside') {
      this.ridePitch = clamp(this.ridePitch + dy * 0.004, -1.2, 1.2);
      return;
    }
    if (this.fp && !this.vehicle) {
      this.fpPitch = clamp(this.fpPitch + dy * 0.004, -1.2, 1.2);
      return;
    }
    this.tpPitch = clamp(this.tpPitch + dy * 0.005, PITCH_MIN, PITCH_MAX);
    this.levelling = 0;
  }

  /** Raises the view to level over a second or two, unless the mouse is moved. */
  level() {
    if (this.tpPitch > HALL_PITCH) this.levelling = 2;
  }

  zoomBy(factor: number) {
    if (this.mode === 'town') {
      this.isoGoalZoom = clamp(this.isoGoalZoom * factor, 0.12, 2.6);
    } else if (this.craft.active) {
      this.craft.zoom(factor);
    } else if (this.vehicle) {
      if (this.rideView === 'outside') this.rideDist = clamp(this.rideDist / factor, 14, 45);
    } else if (this.fp) {
      if (factor < 1) this.cycleThirdPersonPreset(); // zooming out leaves the explorer's eyes
    } else {
      this.tpGoalDist = clamp(this.tpGoalDist / factor, 3.5, 20);
    }
  }

  focusOverview() {
    this.savedView = null;
    this.isoGoalTarget.copy(this.overviewTarget);
    this.isoGoalZoom = this.getOverviewZoom();
  }

  focusPoint(x: number, z: number, zoom: number, saveCurrent = false) {
    if (!saveCurrent) this.savedView = null;
    else if (!this.savedView) {
      this.savedView = { target: this.isoGoalTarget.clone(), zoom: this.isoGoalZoom };
    }
    this.isoGoalTarget.set(x, 1.0, z);
    this.isoGoalZoom = this.coarse ? Math.min(zoom, 0.92) : zoom;
  }

  restoreSavedView() {
    if (!this.savedView) return;
    this.isoGoalTarget.copy(this.savedView.target);
    this.isoGoalZoom = this.savedView.zoom;
    this.savedView = null;
  }

  /** `thirdPersonOnly` is set while driving or tumbling, when there are no eyes to look from. */
  update(dt: number, playerPos: Vector3, colliders: Object3D[], thirdPersonOnly = false): Vector3 {
    const damp = 1 - Math.exp(-9 * dt);

    if (this.mode === 'town') {
      this.isoTarget.lerp(this.isoGoalTarget, damp);
      this.isoZoom += (this.isoGoalZoom - this.isoZoom) * damp;
      this.updateOrthoProjection();
      return this.isoTarget;
    }

    // A pilot sees further than someone in the street.
    const far = this.craft.active && this.persp.position.y > 30 ? 4500 : 900;
    if (this.persp.far !== far) {
      this.persp.far = far;
      this.persp.updateProjectionMatrix();
    }
    const watched = this.craft.update(dt, this.persp, (pivot, dir, right, length) => this.clearance(pivot, dir, right, length, colliders));
    if (watched) {
      this.tpLookAt.copy(watched);
      this.last = null;
      if (this.craft.justLeft) this.faceHeading(this.craft.heading);
      return this.tpLookAt;
    }
    if (this.craft.justLeft) this.tpDist = 0;
    if (this.cab && !this.cabOutside) {
      const heading = this.cab.yaw + this.cabLook.yaw;
      const level = Math.cos(this.cabLook.pitch);
      this.tpLookAt.set(this.cab.x, this.cab.y, this.cab.z);
      this.persp.position.copy(this.tpLookAt);
      this.persp.lookAt(this.cab.x + Math.sin(heading) * level, this.cab.y - Math.sin(this.cabLook.pitch), this.cab.z + Math.cos(heading) * level);
      if (this.persp.fov !== FIRST_PERSON_FOV) {
        this.persp.fov = FIRST_PERSON_FOV;
        this.persp.updateProjectionMatrix();
      }
      return this.tpLookAt;
    }
    const atEyes = this.isAtEyes(thirdPersonOnly);
    const view = this.rideView;
    this.follow(dt, playerPos);
    const fast = clamp(Math.abs(this.drivingSpeed) / 20, 0, 1);
    const fov = atEyes || view === 'cabin' ? FIRST_PERSON_FOV
      : this.aiming && !thirdPersonOnly ? AIM_FOV : THIRD_PERSON_FOV + 8 * fast;
    if (Math.abs(this.persp.fov - fov) > 0.01) {
      // A change of view is instant; aiming and speeding up are eased.
      const jump = Math.abs(this.persp.fov - fov) > 16;
      this.persp.fov = jump ? fov : this.persp.fov + (fov - this.persp.fov) * (1 - Math.exp(-12 * dt));
      this.persp.updateProjectionMatrix();
    }
    const yaw = this.yawNow + (this.lookBehind ? Math.PI : 0);
    if (this.vehicle) return this.updateRide(this.vehicle, view!, playerPos);
    if (atEyes) {
      this.tpLookAt.set(playerPos.x, playerPos.y + (this.seated ? SEATED_EYE_HEIGHT : EYE_HEIGHT), playerPos.z);
      this.persp.position.copy(this.tpLookAt);
      const level = Math.cos(this.eyesPitch);
      this.persp.lookAt(
        playerPos.x - Math.sin(yaw) * level,
        this.tpLookAt.y - Math.sin(this.eyesPitch),
        playerPos.z - Math.cos(yaw) * level,
      );
      this.tpDist = 0; // pull back out smoothly on the way to third person
      return this.tpLookAt;
    }

    // Third person: a pivot by the explorer's shoulder, and a boom out behind it.
    const desiredLook = new Vector3(playerPos.x, playerPos.y + 1.45, playerPos.z);
    this.tpLookAt.lerp(desiredLook, 1 - Math.exp(-12 * dt));
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const pivot = this.tpLookAt.clone();
    if (!thirdPersonOnly) pivot.addScaledVector(right, this.aiming ? AIM_SHOULDER : SHOULDER);
    const level = Math.cos(this.pitchNow);
    const dir = new Vector3(Math.sin(yaw) * level, Math.sin(this.pitchNow), Math.cos(yaw) * level);

    const goal = this.tpGoalDist * (this.aiming && !thirdPersonOnly ? 0.45 : 1) + 2.5 * fast;
    let maxDist = this.indoors === null ? goal : Math.min(goal, this.indoors);
    // Looking up lowers the camera: shorten the boom rather than put it through the ground.
    const floor = 0.35 + terrainHeight(pivot.x, pivot.z);
    if (dir.y < 0) maxDist = Math.min(maxDist, Math.max(0.6, (pivot.y - floor) / -dir.y));
    maxDist = Math.min(maxDist, this.clearance(pivot, dir, right, maxDist, colliders));

    const rate = maxDist < this.tpDist ? PULL_IN : EASE_OUT;
    this.tpDist += (maxDist - this.tpDist) * (1 - Math.exp(-rate * dt));
    const camPos = pivot.clone().addScaledVector(dir, this.tpDist);
    // Stay above the ground, which is not among the raycast colliders.
    camPos.y = Math.max(0.3 + terrainHeight(camPos.x, camPos.z), camPos.y);
    this.persp.position.copy(camPos);
    // Along the boom, so that the angle is the mouse's even where the boom is cut short.
    this.persp.lookAt(camPos.x - dir.x, camPos.y - dir.y, camPos.z - dir.z);
    return this.tpLookAt;
  }

  /** Takes up the mouse's angles, and at the wheel swings back behind once the mouse is still. */
  private follow(dt: number, playerPos: Vector3) {
    const moved = this.last ? Math.hypot(playerPos.x - this.last.x, playerPos.z - this.last.z) : 0;
    // A teleport is not speed.
    if (this.last && moved < 8 && dt > 0 && this.drivingSpeed > 2) {
      this.idle += dt;
      if (this.idle > RECENTRE_AFTER && moved > 0.01) {
        const behind = Math.atan2(playerPos.x - this.last.x, playerPos.z - this.last.z) + Math.PI;
        const turn = Math.atan2(Math.sin(behind - this.tpYaw), Math.cos(behind - this.tpYaw));
        const ease = 1 - Math.exp(-clamp(this.drivingSpeed / 6, 0.5, 3) * dt);
        this.tpYaw += turn * ease;
        this.tpPitch += (0.3 - this.tpPitch) * ease;
      }
    } else this.idle = 0;
    this.last = (this.last ?? new Vector3()).copy(playerPos);
    const ease = 1 - Math.exp(-TURN_RATE * dt);
    this.yawNow += (this.tpYaw - this.yawNow) * ease;
    if (this.levelling > 0) {
      this.levelling -= dt;
      this.tpPitch += (HALL_PITCH - this.tpPitch) * Math.min(1, dt * 2.5);
    }
    this.pitchNow += (this.tpPitch - this.pitchNow) * ease;
    this.eyesPitch += (this.fpPitch - this.eyesPitch) * ease;
  }

  /** How far along the boom is clear, testing its centre and both sides. */
  private clearance(pivot: Vector3, dir: Vector3, right: Vector3, length: number, colliders: Object3D[]): number {
    let clear = length;
    for (const box of this.vehicles) {
      // One the explorer is already within, such as beside its door, is left alone.
      const at = entry(pivot, dir, box);
      if (at !== null && at > 0.3) clear = Math.min(clear, Math.max(0.8, at - BOOM_RADIUS));
    }
    if (!colliders.length) return clear;
    for (const side of [0, -BOOM_RADIUS, BOOM_RADIUS]) {
      this.raycaster.set(pivot.clone().addScaledVector(right, side), dir);
      this.raycaster.far = length;
      const hit = this.raycaster.intersectObjects(colliders, true)
        .find((h) => h.distance > 0.6 && BLOCKS.test(h.object.name));
      if (hit) clear = Math.min(clear, Math.max(0.8, hit.distance - BOOM_RADIUS));
    }
    return clear;
  }

  private updateRide(vehicle: Vehicle, view: RideView, playerPos: Vector3): Vector3 {
    if (view === 'outside') {
      // Orbit the whole boat, rigidly, so that it never outruns the camera.
      const dist = this.rideDist * (vehicle.reach ?? 1);
      this.tpLookAt.set(vehicle.x, 2.5 + (vehicle.y ?? 0), vehicle.z);
      const horiz = Math.cos(Math.max(0.05, this.pitchNow)) * dist;
      this.persp.position.set(
        vehicle.x + Math.sin((this.yawNow + (this.lookBehind ? Math.PI : 0))) * horiz,
        this.tpLookAt.y + Math.sin(Math.max(0.05, this.pitchNow)) * dist,
        vehicle.z + Math.cos((this.yawNow + (this.lookBehind ? Math.PI : 0))) * horiz,
      );
      this.persp.lookAt(this.tpLookAt);
      return this.tpLookAt;
    }
    if (view === 'seat') {
      this.tpLookAt.set(playerPos.x, playerPos.y + SEATED_EYE_HEIGHT, playerPos.z);
      this.persp.position.copy(this.tpLookAt);
    } else {
      const at = onVehicle(vehicle, CABIN_VIEW);
      this.tpLookAt.set(at.x, at.y, at.z);
      this.persp.position.copy(this.tpLookAt);
    }
    // The cabin camera starts tipped towards the benches.
    const pitch = this.ridePitch + (view === 'cabin' ? 0.22 : 0);
    const level = Math.cos(pitch);
    this.persp.lookAt(
      this.tpLookAt.x - Math.sin((this.yawNow + (this.lookBehind ? Math.PI : 0))) * level,
      this.tpLookAt.y - Math.sin(pitch),
      this.tpLookAt.z - Math.cos((this.yawNow + (this.lookBehind ? Math.PI : 0))) * level,
    );
    return this.tpLookAt;
  }
}
