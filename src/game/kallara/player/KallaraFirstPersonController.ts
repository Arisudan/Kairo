import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { KALLARA_CONFIG } from '../core/config';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import { KALLARA_ISLAND_BOUNDS, sampleIslandTerrain } from '../world/KallaraIslandMap';

export class KallaraFirstPersonController {
  readonly position = new Vector3(...KALLARA_CONFIG.defaultSpawn);
  yaw = 0;
  pitch = 0;
  stamina = 100;
  health = 100;

  private velocity = new Vector3();
  private verticalVel = 0;
  private grounded = true;
  private landingDip = 0;
  private readonly eyeHeight = 1.7;

  private readonly axeGroup = new Group();
  private swingTimer = 0;
  private readonly forward = new Vector3();
  private readonly right = new Vector3();

  constructor(private readonly camera: PerspectiveCamera) {
    this.camera.rotation.order = 'YXZ';
    this.buildAxeViewmodel();
    this.camera.add(this.axeGroup);
  }

  private buildAxeViewmodel(): void {
    const handleGeo = new CylinderGeometry(0.022, 0.026, 0.52, 8);
    const handleMat = new MeshStandardMaterial({ color: 0x4f3524, roughness: 0.85 });
    const handle = new Mesh(handleGeo, handleMat);

    const headGeo = new BoxGeometry(0.16, 0.09, 0.035);
    const headMat = new MeshStandardMaterial({ color: 0x7b848c, roughness: 0.35, metalness: 0.75 });
    const head = new Mesh(headGeo, headMat);
    head.position.set(0.06, 0.2, 0);

    this.axeGroup.add(handle, head);
    this.axeGroup.position.set(0.32, -0.28, -0.45);
    this.axeGroup.rotation.set(0.2, -0.3, 0.15);
  }

  triggerSwing(): boolean {
    if (this.swingTimer > 0) return false;
    this.swingTimer = 0.32;
    return true;
  }

  update(dt: number, keys: Set<string>, physics: KallaraPhysics): void {
    let moveF = 0;
    let moveR = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

    const wantsSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && moveF > 0 && this.stamina > 5;
    if (wantsSprint) {
      this.stamina = Math.max(0, this.stamina - 18 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 12 * dt);
    }

    const targetSpeed = KALLARA_CONFIG.moveSpeed * (wantsSprint ? KALLARA_CONFIG.sprintMultiplier : 1);
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    const desiredX = (this.forward.x * moveF + this.right.x * moveR) * targetSpeed;
    const desiredZ = (this.forward.z * moveF + this.right.z * moveR) * targetSpeed;

    const accel = this.grounded ? 14 : 5;
    this.velocity.x += (desiredX - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (desiredZ - this.velocity.z) * Math.min(1, accel * dt);

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Clamp to 4 km x 4 km island bounds
    this.position.x = Math.max(-KALLARA_ISLAND_BOUNDS, Math.min(KALLARA_ISLAND_BOUNDS, this.position.x));
    this.position.z = Math.max(-KALLARA_ISLAND_BOUNDS, Math.min(KALLARA_ISLAND_BOUNDS, this.position.z));

    physics.resolveHorizontalPushout(this.position, 0.42);

    if (keys.has('Space') && this.grounded) {
      this.verticalVel = 5.4;
      this.grounded = false;
    }

    this.verticalVel -= 15.5 * dt;
    this.position.y += this.verticalVel * dt;

    const groundY = sampleIslandTerrain(this.position.x, this.position.z).height + this.eyeHeight;
    if (this.position.y <= groundY) {
      if (!this.grounded && this.verticalVel < -2.0) {
        this.landingDip = Math.min(0.22, Math.abs(this.verticalVel) * 0.025);
      }
      this.position.y = groundY;
      this.verticalVel = 0;
      this.grounded = true;
    }

    this.landingDip = Math.max(0, this.landingDip - dt * 1.1);
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const now = performance.now() * 0.001;
    const strideBob = this.grounded && horizSpeed > 0.35
      ? Math.sin(now * (horizSpeed > 5 ? 11.5 : 7.5)) * 0.032 * Math.min(1, horizSpeed / 4.5)
      : Math.sin(now * 1.8) * 0.006;

    this.camera.position.set(this.position.x, this.position.y - this.landingDip + strideBob, this.position.z);
    const targetRoll = -moveR * 0.018;
    this.camera.rotation.set(this.pitch, this.yaw, targetRoll);

    // Axe swing animation
    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
      const t = 1 - this.swingTimer / 0.32;
      const swing = Math.sin(t * Math.PI);
      this.axeGroup.rotation.set(0.2 - swing * 1.1, -0.3 + swing * 0.35, 0.15 + swing * 0.4);
    } else {
      const bob = (Math.hypot(this.velocity.x, this.velocity.z) > 0.4 && this.grounded)
        ? Math.sin(performance.now() * 0.008) * 0.015
        : 0;
      this.axeGroup.position.y = -0.28 + bob;
      this.axeGroup.rotation.set(0.2, -0.3, 0.15);
    }
  }
}
