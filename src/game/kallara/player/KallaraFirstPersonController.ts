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

/** Terrain height, relative to the sea surface, below which the player cannot wade further. */
const MAX_WADE = -1.0;

export class KallaraFirstPersonController {
  readonly position = new Vector3(...KALLARA_CONFIG.defaultSpawn);
  yaw = 0;
  pitch = 0;
  stamina = 100;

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

  /** True only while the sprint key is actually moving the player faster. */
  sprinting = false;
  /** Downward speed at the moment of landing this frame, otherwise 0. */
  landedSpeed = 0;

  get feetY(): number {
    return this.position.y - this.eyeHeight;
  }

  respawnAt(x: number, y: number, z: number): void {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.verticalVel = 0;
    this.stamina = 100;
  }

  update(dt: number, keys: Set<string>, physics: KallaraPhysics): void {
    const wasGrounded = this.grounded;
    this.landedSpeed = 0;
    let moveF = 0;
    let moveR = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

    const wantsSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && moveF > 0 && this.stamina > 5;
    this.sprinting = wantsSprint;
    if (wantsSprint) {
      this.stamina = Math.max(0, this.stamina - 18 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 12 * dt);
    }

    const targetSpeed = KALLARA_CONFIG.moveSpeed * (wantsSprint ? KALLARA_CONFIG.sprintMultiplier : 1);
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    // Diagonal input must not be faster than straight input.
    const inputLen = Math.max(1, Math.hypot(moveF, moveR));
    moveF /= inputLen;
    moveR /= inputLen;
    const desiredX = (this.forward.x * moveF + this.right.x * moveR) * targetSpeed;
    const desiredZ = (this.forward.z * moveF + this.right.z * moveR) * targetSpeed;

    const accel = this.grounded ? 14 : 5;
    this.velocity.x += (desiredX - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (desiredZ - this.velocity.z) * Math.min(1, accel * dt);

    const fromX = this.position.x;
    const fromZ = this.position.z;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Clamp to 4 km x 4 km island bounds
    this.position.x = Math.max(-KALLARA_ISLAND_BOUNDS, Math.min(KALLARA_ISLAND_BOUNDS, this.position.x));
    this.position.z = Math.max(-KALLARA_ISLAND_BOUNDS, Math.min(KALLARA_ISLAND_BOUNDS, this.position.z));

    physics.resolveHorizontalPushout(this.position, 0.42, this.feetY + 0.3, this.position.y);

    // There is no swimming, so deep water stops the player instead of letting them walk the sea bed.
    const depth = sampleIslandTerrain(this.position.x, this.position.z).height;
    if (depth < MAX_WADE && depth < sampleIslandTerrain(fromX, fromZ).height) {
      this.position.x = fromX;
      this.position.z = fromZ;
      this.velocity.set(0, 0, 0);
    }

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
      if (!wasGrounded) this.landedSpeed = -prevVelY;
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
      // Sweep the head across and down around the forearm's own axis, so the cut end of the arm never comes into view.
      this.axeGroup.position.set(0.24 - swing * 0.04, -0.28 + swing * 0.05, -0.38 - swing * 0.12);
      this.axeGroup.rotation.set(0.2 - swing * 0.25, -0.3 + swing * 0.1, 0.15 + swing * 1.25);
    } else {
      const bob = (Math.hypot(this.velocity.x, this.velocity.z) > 0.4 && this.grounded)
        ? Math.sin(performance.now() * 0.008) * 0.015
        : 0;
      this.axeGroup.position.set(0.24, -0.28 + bob, -0.38);
      this.axeGroup.rotation.set(0.2, -0.3, 0.15);
    }
  }
}
