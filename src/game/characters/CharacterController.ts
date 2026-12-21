import { Group, Mesh, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterGender } from '../core/types';
import type { NavigationManager } from '../navigation/NavigationManager';

type RigRefs = {
  root: Group;
  pelvis?: Object3D;
  torso?: Object3D;
  head?: Object3D;
  armL?: Object3D;
  armR?: Object3D;
  legL?: Object3D;
  legR?: Object3D;
};

export type InputState = {
  forward: number; // -1..1
  right: number;   // -1..1
  run: boolean;
  jump: boolean;
};

export class CharacterController {
  readonly group = new Group();
  private rigs: Partial<Record<CharacterGender, RigRefs>> = {};
  private currentGender: CharacterGender = 'male';
  private loader = new GLTFLoader();
  private baseUrl: string;

  readonly position = new Vector3(-1.2, 0.16, 2.2);
  yaw = 0;
  private vy = 0;
  private grounded = true;
  private groundY = 0.16;
  private speedNow = 0;
  private walkPhase = 0;
  private interactTimer = 0;
  private path: Vector3[] = [];

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.group.position.copy(this.position);
  }

  async init(initialGender: CharacterGender, initialPos: [number, number, number], initialYaw: number) {
    this.position.set(initialPos[0], initialPos[1], initialPos[2]);
    this.yaw = initialYaw;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    await Promise.all([this.loadRig('male'), this.loadRig('female')]);
    this.setGender(initialGender);
  }

  private async loadRig(gender: CharacterGender) {
    if (this.rigs[gender]) return;
    const gltf = await this.loader.loadAsync(`${this.baseUrl}/models/characters/${gender}.glb`);
    const root = gltf.scene;
    root.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const rig: RigRefs = {
      root,
      pelvis: root.getObjectByName('Char_Pelvis'),
      torso: root.getObjectByName('Char_Torso'),
      head: root.getObjectByName('Char_Head'),
      armL: root.getObjectByName('Char_ArmL'),
      armR: root.getObjectByName('Char_ArmR'),
      legL: root.getObjectByName('Char_LegL'),
      legR: root.getObjectByName('Char_LegR'),
    };
    root.visible = false;
    this.group.add(root);
    this.rigs[gender] = rig;
  }

  get gender(): CharacterGender {
    return this.currentGender;
  }

  setGender(gender: CharacterGender) {
    this.currentGender = gender;
    (['male', 'female'] as CharacterGender[]).forEach((g) => {
      const r = this.rigs[g];
      if (r) r.root.visible = g === gender;
    });
  }

  setPath(waypoints: Vector3[]) {
    this.path = waypoints;
  }

  clearPath() {
    this.path = [];
  }

  triggerInteract() {
    this.interactTimer = 0.45;
  }

  update(dt: number, nav: NavigationManager, input: InputState, cameraYaw: number) {
    let moveX = 0;
    let moveZ = 0;
    let targetSpeed = 0;

    // Direct input (Adventure Mode or WASD override)
    if (Math.abs(input.forward) > 0.05 || Math.abs(input.right) > 0.05) {
      this.clearPath();
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      // Camera looks along (-sin, -cos) in XZ
      const fx = -sin;
      const fz = -cos;
      const rx = cos;
      const rz = -sin;
      moveX = fx * input.forward + rx * input.right;
      moveZ = fz * input.forward + rz * input.right;
      const len = Math.hypot(moveX, moveZ) || 1;
      moveX /= len;
      moveZ /= len;
      targetSpeed = input.run ? 5.6 : 3.1;
    } else if (this.path.length > 0) {
      // Town View point-and-click path following
      const next = this.path[0];
      const dx = next.x - this.position.x;
      const dz = next.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.22) {
        this.path.shift();
      } else {
        moveX = dx / dist;
        moveZ = dz / dist;
        targetSpeed = 3.2;
      }
    }

    // Smooth velocity & rotation
    const accel = 1 - Math.exp(-12 * dt);
    this.speedNow += (targetSpeed - this.speedNow) * accel;

    if (targetSpeed > 0.1) {
      const nextX = this.position.x + moveX * this.speedNow * dt;
      const nextZ = this.position.z + moveZ * this.speedNow * dt;
      const [rx, rz] = nav.resolveMovement(this.position.x, this.position.z, nextX, nextZ, 0.28);
      this.position.x = rx;
      this.position.z = rz;

      // Face movement direction (model faces -Z in local space when yaw = 0? Let's align +Z/-Z cleanly)
      const desiredYaw = Math.atan2(moveX, moveZ) + Math.PI;
      const diff = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
      this.yaw += diff * (1 - Math.exp(-14 * dt));
    }

    // Jump & gravity
    if (input.jump && this.grounded) {
      this.vy = 5.4;
      this.grounded = false;
    }
    if (!this.grounded) {
      this.vy -= 16.5 * dt;
      this.position.y += this.vy * dt;
      if (this.position.y <= this.groundY) {
        this.position.y = this.groundY;
        this.vy = 0;
        this.grounded = true;
      }
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    // Articulated skeletal-part animation
    if (this.interactTimer > 0) this.interactTimer = Math.max(0, this.interactTimer - dt);
    this.animateRig(dt);
  }

  private animateRig(dt: number) {
    const rig = this.rigs[this.currentGender];
    if (!rig) return;

    const moving = this.speedNow > 0.25;
    const running = this.speedNow > 4.0;
    const freq = running ? 13.0 : 8.5;
    if (moving && this.grounded) {
      this.walkPhase += dt * freq;
    }

    const amp = !this.grounded ? 0.35 : moving ? (running ? 0.85 : 0.55) : 0.0;
    const swing = Math.sin(this.walkPhase) * amp;
    const bob = moving && this.grounded ? Math.abs(Math.cos(this.walkPhase)) * (running ? 0.05 : 0.025) : 0;
    const idleBreath = !moving && this.grounded ? Math.sin(performance.now() * 0.0025) * 0.01 : 0;

    const blend = 1 - Math.exp(-14 * dt);

    if (rig.legL) rig.legL.rotation.x += (swing - rig.legL.rotation.x) * blend;
    if (rig.legR) rig.legR.rotation.x += (-swing - rig.legR.rotation.x) * blend;

    const interactArm = this.interactTimer > 0 ? -1.1 * Math.sin((this.interactTimer / 0.45) * Math.PI) : 0;
    if (rig.armL) rig.armL.rotation.x += (-swing * 0.85 - rig.armL.rotation.x) * blend;
    if (rig.armR) rig.armR.rotation.x += ((interactArm !== 0 ? interactArm : swing * 0.85) - rig.armR.rotation.x) * blend;

    if (rig.pelvis) {
      const targetY = 0.42 + bob + idleBreath;
      rig.pelvis.position.y += (targetY - rig.pelvis.position.y) * blend;
    }
    if (rig.torso) {
      const lean = !this.grounded ? 0.12 : running ? 0.16 : moving ? 0.06 : 0;
      rig.torso.rotation.x += (lean - rig.torso.rotation.x) * blend;
    }
    if (rig.head) {
      const look = !moving ? Math.sin(performance.now() * 0.0012) * 0.12 : 0;
      rig.head.rotation.z += (look - rig.head.rotation.z) * blend;
    }
  }

  dispose() {
    (['male', 'female'] as CharacterGender[]).forEach((g) => {
      const r = this.rigs[g];
      if (!r) return;
      r.root.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else if (m) m.dispose();
        }
      });
    });
  }
}
