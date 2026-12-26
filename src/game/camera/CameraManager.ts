import {
  Camera,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type Object3D,
} from 'three';
import type { GameMode } from '../core/types';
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

export type RideView = 'outside' | 'seat' | 'cabin';
export const RIDE_VIEWS: RideView[] = ['outside', 'seat', 'cabin'];
/** `reach` marks an aircraft: only the outside view, from that many times further off. */
type Vehicle = { x: number; z: number; yaw: number; y?: number; reach?: number };

export class CameraManager {
  readonly ortho: OrthographicCamera;
  readonly persp: PerspectiveCamera;
  private mode: GameMode = 'town';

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
  private tpPresets = [5.5, 8.0, 12.0];
  private tpPresetIdx = 1;
  private fp = false;
  private fpPitch = 0; // positive looks down, as in third person
  private tpGoalDist = 8.0;
  private tpDist = 8.0;
  private tpLookAt = new Vector3();
  private raycaster = new Raycaster();

  // Views while a vehicle carries the player
  private vehicle: Vehicle | null = null;
  private rideViewIdx = 0;
  private ridePitch = 0; // positive looks down
  private rideDist = 22;

  private coarse = false;

  constructor() {
    this.ortho = new OrthographicCamera(-10, 10, 10, -10, 0.1, 600);
    this.persp = new PerspectiveCamera(THIRD_PERSON_FOV, innerWidth / Math.max(1, innerHeight), 0.15, 500);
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
    this.tpYaw = heading + Math.PI;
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

  setMode(mode: GameMode, playerPos?: Vector3) {
    this.mode = mode;
    if (mode === 'adventure' && playerPos) {
      this.tpLookAt.set(playerPos.x, playerPos.y + 1.4, playerPos.z);
    } else if (mode === 'town' && playerPos) {
      this.isoGoalTarget.set(playerPos.x, 1.0, playerPos.z);
    }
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

  orbitThirdPerson(dx: number, dy: number) {
    this.tpYaw -= dx * 0.0065;
    if (this.vehicle && this.rideView !== 'outside') {
      this.ridePitch = clamp(this.ridePitch + dy * 0.004, -1.2, 1.2);
      return;
    }
    if (this.fp && !this.vehicle) {
      this.fpPitch = clamp(this.fpPitch + dy * 0.004, -1.2, 1.2);
      return;
    }
    this.tpPitch = clamp(this.tpPitch + dy * 0.005, 0.14, 1.15);
  }

  zoomBy(factor: number) {
    if (this.mode === 'town') {
      this.isoGoalZoom = clamp(this.isoGoalZoom * factor, 0.12, 2.6);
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

    const atEyes = this.isAtEyes(thirdPersonOnly);
    const view = this.rideView;
    const fov = atEyes || view === 'cabin' ? FIRST_PERSON_FOV : THIRD_PERSON_FOV;
    if (this.persp.fov !== fov) {
      this.persp.fov = fov;
      this.persp.updateProjectionMatrix();
    }
    if (this.vehicle) return this.updateRide(this.vehicle, view!, playerPos);
    if (atEyes) {
      this.tpLookAt.set(playerPos.x, playerPos.y + EYE_HEIGHT, playerPos.z);
      this.persp.position.copy(this.tpLookAt);
      const level = Math.cos(this.fpPitch);
      this.persp.lookAt(
        playerPos.x - Math.sin(this.tpYaw) * level,
        this.tpLookAt.y - Math.sin(this.fpPitch),
        playerPos.z - Math.cos(this.tpYaw) * level,
      );
      this.tpDist = 0; // pull back out smoothly on the way to third person
      return this.tpLookAt;
    }

    // Adventure Mode third-person follow camera with raycast obstacle avoidance
    const desiredLook = new Vector3(playerPos.x, playerPos.y + 1.45, playerPos.z);
    this.tpLookAt.lerp(desiredLook, 1 - Math.exp(-12 * dt));

    const horiz = Math.cos(this.tpPitch) * this.tpGoalDist;
    const vert = Math.sin(this.tpPitch) * this.tpGoalDist;
    const offset = new Vector3(
      Math.sin(this.tpYaw) * horiz,
      vert,
      Math.cos(this.tpYaw) * horiz,
    );

    const dir = offset.clone().normalize();
    let maxDist = this.tpGoalDist;

    if (colliders.length > 0) {
      this.raycaster.set(this.tpLookAt, dir);
      this.raycaster.far = this.tpGoalDist;
      const hits = this.raycaster.intersectObjects(colliders, true);
      for (const h of hits) {
        if (h.object.name.startsWith('BLD_') || h.object.name.startsWith('ENG_') || h.object.name.startsWith('ROB_') || h.object.name.startsWith('HQ_') || h.object.name.startsWith('CS_') || h.object.name.startsWith('BW_') || h.object.name.startsWith('Hangar_')) {
          if (h.distance > 0.6 && h.distance < maxDist) {
            maxDist = Math.max(1.4, h.distance - 0.35);
            break;
          }
        }
      }
    }

    this.tpDist += (maxDist - this.tpDist) * (1 - Math.exp(-14 * dt));
    const camPos = this.tpLookAt.clone().addScaledVector(dir, this.tpDist);
    // Stay above the ground, which is not among the raycast colliders.
    camPos.y = Math.max(0.65 + terrainHeight(camPos.x, camPos.z), camPos.y);
    this.persp.position.copy(camPos);
    this.persp.lookAt(this.tpLookAt);
    return this.tpLookAt;
  }

  private updateRide(vehicle: Vehicle, view: RideView, playerPos: Vector3): Vector3 {
    if (view === 'outside') {
      // Orbit the whole boat, rigidly, so that it never outruns the camera.
      const dist = this.rideDist * (vehicle.reach ?? 1);
      this.tpLookAt.set(vehicle.x, 2.5 + (vehicle.y ?? 0), vehicle.z);
      const horiz = Math.cos(this.tpPitch) * dist;
      this.persp.position.set(
        vehicle.x + Math.sin(this.tpYaw) * horiz,
        this.tpLookAt.y + Math.sin(this.tpPitch) * dist,
        vehicle.z + Math.cos(this.tpYaw) * horiz,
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
      this.tpLookAt.x - Math.sin(this.tpYaw) * level,
      this.tpLookAt.y - Math.sin(pitch),
      this.tpLookAt.z - Math.cos(this.tpYaw) * level,
    );
    return this.tpLookAt;
  }
}
