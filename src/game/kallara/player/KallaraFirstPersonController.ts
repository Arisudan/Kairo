import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KALLARA_CONFIG } from '../core/config';
import type { KallaraPhysics } from '../physics/KallaraPhysics';
import { KALLARA_ISLAND_BOUNDS, sampleIslandTerrain } from '../world/KallaraIslandMap';
import { KallaraLocomotion } from './KallaraLocomotion';

export class KallaraFirstPersonController {
  readonly position = new Vector3(...KALLARA_CONFIG.defaultSpawn);
  yaw = 0;
  pitch = 0;
  stamina = 100;
  health = 100;
  flightMode = false;

  private velocity = new Vector3();
  private verticalVel = 0;
  private grounded = true;
  readonly locomotion = new KallaraLocomotion();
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
    this.axeGroup.position.set(0.24, -0.18, -0.38);
    this.axeGroup.rotation.set(0.12, -0.22, 0.12);

    const loader = new GLTFLoader();
    Promise.all([
      loader.loadAsync('/Kairo/models/kallara/kallara_survival_axe.glb'),
      loader.loadAsync('/Kairo/models/kallara/kallara_fp_hands.glb'),
    ])
      .then(([axeGltf, handsGltf]) => {
        this.axeGroup.clear();
        this.axeGroup.add(axeGltf.scene, handsGltf.scene);
      })
      .catch(() => {
        // Keep primitive fallback if GLBs fail to load
      });
  }

  triggerSwing(): boolean {
    if (this.swingTimer > 0) return false;
    this.swingTimer = 0.32;
    return true;
  }

  update(dt: number, keys: Set<string>, physics: KallaraPhysics): void {
    // Toggle flight mode with 'F' key
    if (keys.has('KeyF')) {
      this.flightMode = !this.flightMode;
      keys.delete('KeyF');
    }

    let moveF = 0;
    let moveR = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

    // Flight mode: free movement in all directions
    if (this.flightMode) {
      const flightSpeed = 25;
      this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
      const up = new Vector3(0, 1, 0);

      let moveUp = 0;
      if (keys.has('Space')) moveUp += 1;
      if (keys.has('ControlLeft') || keys.has('ControlRight')) moveUp -= 1;

      this.velocity.x = (this.forward.x * moveF + this.right.x * moveR) * flightSpeed;
      this.velocity.z = (this.forward.z * moveF + this.right.z * moveR) * flightSpeed;
      this.verticalVel = moveUp * flightSpeed;

      this.position.x += this.velocity.x * dt;
      this.position.z += this.velocity.z * dt;
      this.position.y += this.verticalVel * dt;

      this.camera.position.copy(this.position);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      this.axeGroup.visible = false;
      return;
    }

    // Normal movement mode with gravity
    this.axeGroup.visible = true;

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

    physics.resolveHorizontalPushout(this.position, 0.42, this.position.y - this.eyeHeight, this.position.y + 0.1);

    if (keys.has('Space') && this.grounded) {
      this.verticalVel = 5.4;
      this.grounded = false;
    }

    this.verticalVel -= 15.5 * dt;
    this.position.y += this.verticalVel * dt;

    const groundY = sampleIslandTerrain(this.position.x, this.position.z).height + this.eyeHeight;
    const prevVelY = this.verticalVel;
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.verticalVel = 0;
      this.grounded = true;
    }

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const loco = this.locomotion.update(dt, horizSpeed, prevVelY, this.grounded, moveF, moveR);

    this.camera.position.set(
      this.position.x + loco.lateralSway,
      this.position.y - loco.landingDip + loco.verticalBob,
      this.position.z,
    );
    this.camera.rotation.set(this.pitch + loco.pitchLean, this.yaw, loco.rollLean);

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
