import { CHARACTER_MODEL_SCALE, CHARACTER_STRIDE } from '../world/scale.ts';
import { adoptMeshes } from './adoptMeshes';
import { BoxGeometry, CapsuleGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterGender } from '../core/types';
import type { AABB2D, NavigationManager } from '../navigation/NavigationManager';
import { CharacterPhysics } from '../physics/CharacterPhysics';
import { isOnLand } from '../world/land.ts';
import { deckStep, onDecks } from '../airport/decks.ts';
import { terrainHeight } from '../world/terrain.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { RagdollController } from '../physics/RagdollController';
import { AnimationManager } from './AnimationManager';
import { alignment, approachSpeed, gait, headingTo, turnToward } from './locomotion';
import { FacialAnimationManager, type FacialEmotion } from './FacialAnimationManager';
import { CrouchPose } from './CrouchPose';
import { FootIKController } from './FootIKController';
import { SecondaryMotionManager } from './SecondaryMotionManager';

type RigBundle = {
  root: Group;
  anim: AnimationManager;
  facial: FacialAnimationManager;
  footIK: FootIKController;
  crouch: CrouchPose;
  secondary: SecondaryMotionManager;
};

export type InputState = {
  forward: number;
  right: number;
  run: boolean;
  jump: boolean;
  /** Held down: walk low, or slide out of a run. */
  crouch?: boolean;
};

function castAndReceiveShadows(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

/** The biggest drop walked down without falling, matching the capsule's snap to ground. */
const STEP_DOWN = 0.3;

export class CharacterController {
  readonly group = new Group();
  private rigs: Partial<Record<CharacterGender, RigBundle>> = {};
  private placeholders!: Record<CharacterGender, Group>;
  private currentGender: CharacterGender = 'male';
  private loader = new GLTFLoader();
  private failedRigs = new Set<CharacterGender>();
  private rigLoads = new Map<CharacterGender, Promise<void>>();
  private baseUrl: string;

  private phys: PhysicsWorld | null = null;
  private charPhys: CharacterPhysics | null = null;
  private ragdoll: RagdollController | null = null;
  private ragdollLoading: Promise<void> | null = null;

  readonly position = new Vector3(-3.6, 0.16, 6.6);
  yaw = 0;
  private vy = 0;
  private grounded = true;
  private groundY = 0.16;
  private speedNow = 0;
  /** How far down the explorer is, 0 to 1, and how much of a slide is left in seconds. */
  private crouchAmount = 0;
  private slideTimer = 0;
  private wasCrouched = false;
  get speed() { return this.speedNow; }
  private prevSpeed = 0;
  private yawDelta = 0;
  private interactTimer = 0;
  private collectTimer = 0;
  private landTimer = 0;
  private startTimer = 0;
  private stopTimer = 0;
  private standTimer = 0;
  private getUpTimer = 0;
  private idleTimer = 0;
  private sitting = false;
  private partnerPos = new Vector3(1.2, 0.16, 5.4);
  private partnerYaw = Math.PI * 0.75;
  private partnerPath: Vector3[] = [];
  private partnerWaitTimer = 2.0;
  private partnerWaypointIdx = 0;
  private readonly partnerWaypoints: [number, number][] = [
    [1.2, 5.4],
    [-6, 6.6],
    [5.4, 1.8],
    [-1.8, 1.2],
  ];
  private path: Vector3[] = [];
  /** Closest the walker has been to its next waypoint, and how long since that improved. */
  private bestDist = Infinity;
  private stalledFor = 0;
  /** How long this walk has been held up by a vehicle, and how often it has been re-routed. */
  private heldByVehicle = 0;
  private detours = 0;
  /** Where the vehicles stand right now; they are not part of the walking grid. */
  vehicleBoxes: () => AABB2D[] = () => [];
  /** Stairs, escalators and platforms above the ground: takes a step on them, or null when not on one. */
  walkway: ((at: Vector3, dx: number, dz: number, dt: number) => { x: number; y: number; z: number } | null) | null = null;
  /** True once a walk was given up for lack of progress, until the next walk or cancel. */
  pathBlocked = false;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.placeholders = {
      male: this.createLoadingExplorer('male'),
      female: this.createLoadingExplorer('female'),
    };
    for (const standIn of Object.values(this.placeholders)) standIn.scale.setScalar(1.1);
    this.group.add(this.placeholders.male, this.placeholders.female);
    this.syncRigTransforms();
  }

  /**
   * Lightweight, fully controllable stand-in used while the selected 3D avatar
   * downloads. It is replaced in-place by the authored GLB when that finishes.
   */
  private createLoadingExplorer(gender: CharacterGender): Group {
    const root = new Group();
    root.name = `LoadingExplorer_${gender}`;
    const jacket = new MeshStandardMaterial({
      color: gender === 'male' ? 0x2e7180 : 0x9a5878,
      roughness: 0.92,
    });
    const trousers = new MeshStandardMaterial({
      color: gender === 'male' ? 0x263849 : 0x3b426d,
      roughness: 0.96,
    });
    const skin = new MeshStandardMaterial({ color: 0xc99570, roughness: 0.96 });
    const pack = new MeshStandardMaterial({ color: 0xc58c4a, roughness: 0.92 });
    const add = (geometry: BoxGeometry | CapsuleGeometry | SphereGeometry, material: MeshStandardMaterial, x: number, y: number, z: number, rz = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.rotation.z = rz;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };

    add(new CapsuleGeometry(0.205, 0.54, 3, 8), jacket, 0, 0.98, 0);
    add(new SphereGeometry(0.135, 10, 8), skin, 0, 1.49, 0.005);
    add(new BoxGeometry(0.26, 0.30, 0.13), pack, 0, 0.98, -0.205);
    add(new CapsuleGeometry(0.075, 0.40, 3, 7), trousers, -0.105, 0.36, 0, -0.035);
    add(new CapsuleGeometry(0.075, 0.40, 3, 7), trousers, 0.105, 0.36, 0, 0.035);
    add(new CapsuleGeometry(0.065, 0.40, 3, 7), jacket, -0.275, 0.99, 0, -0.16);
    add(new CapsuleGeometry(0.065, 0.40, 3, 7), jacket, 0.275, 0.99, 0, 0.16);
    return root;
  }

  attachPhysics(phys: PhysicsWorld) {
    this.phys = phys;
    if (phys.isReady) {
      // Capsule collision is essential for play; articulated ragdoll is an optional,
      // separately loaded feature and is created only when the player requests it.
      this.charPhys = new CharacterPhysics(phys, this.position, 0.27, 0.62);
      // Physics can arrive after the player has already got into a car or onto the ferry.
      if (this.driving || this.carried) this.charPhys.setEnabled(false);
    }
  }

  async init(
    initialGender: CharacterGender,
    initialPos: [number, number, number],
    initialYaw: number,
    partnerPos: [number, number, number] = [1.2, 0.16, 5.4],
    partnerYaw = Math.PI * 0.75,
  ) {
    this.position.set(initialPos[0], initialPos[1], initialPos[2]);
    this.yaw = initialYaw;
    this.partnerPos.set(partnerPos[0], partnerPos[1], partnerPos[2]);
    this.partnerYaw = partnerYaw;

    // Both explorers are immediately visible and controllable as lightweight stand-ins.
    // The selected authored GLB streams in parallel with the city and physics; it never
    // blocks the first interactive frame.
    this.currentGender = initialGender;
    this.syncRigTransforms();
    if (this.charPhys) this.charPhys.teleport(this.position);
    // A failed load leaves the stand-in in play; loadRig records it in failedRigs.
    void this.loadRig(initialGender).then(() => {
      this.syncRigTransforms();
      document.dispatchEvent(new CustomEvent('kairo:avatar-ready', { detail: { gender: initialGender } }));
    }).catch((error) => {
      console.error('Selected explorer model failed to load; keeping the playable stand-in:', error);
      document.dispatchEvent(new CustomEvent('kairo:avatar-error', { detail: { gender: initialGender } }));
    });
  }

  private syncRigTransforms() {
    const partnerGender: CharacterGender = this.currentGender === 'male' ? 'female' : 'male';
    for (const gender of ['male', 'female'] as const) {
      const isPlayer = gender === this.currentGender;
      const rig = this.rigs[gender];
      const standIn = this.placeholders[gender];
      const position = isPlayer ? this.position : this.partnerPos;
      const yaw = isPlayer ? this.yaw : this.partnerYaw;
      if (rig) {
        rig.root.visible = true;
        rig.root.position.copy(position);
        rig.root.rotation.set(0, yaw, 0);
        standIn.visible = false;
      } else {
        standIn.visible = true;
        standIn.position.copy(position);
        standIn.rotation.set(0, yaw, 0);
      }
      // Every path that shows the explorer comes through here, including a late model load.
      if (isPlayer && (this.driving || this.bodyHidden)) {
        standIn.visible = false;
        if (rig) rig.root.visible = false;
      }
    }
    // Keep the not-yet-loaded companion stand-in visible at its saved position.
    const partnerRig = this.rigs[partnerGender];
    if (!partnerRig) {
      this.placeholders[partnerGender].position.copy(this.partnerPos);
      this.placeholders[partnerGender].rotation.set(0, this.partnerYaw, 0);
    }
  }

  getPartnerTransform(): { position: [number, number, number]; yaw: number } {
    return {
      position: [Number(this.partnerPos.x.toFixed(2)), Number(this.partnerPos.y.toFixed(2)), Number(this.partnerPos.z.toFixed(2))],
      yaw: Number(this.partnerYaw.toFixed(2)),
    };
  }

  private async loadRig(gender: CharacterGender): Promise<void> {
    if (this.rigs[gender]) return;
    const pending = this.rigLoads.get(gender);
    if (pending) return pending;

    const loading = (async () => {
      // The male Explorer starts as the light model; upgradeMaleExplorer() adds the detail later.
      const model = gender === 'male' ? 'hero_male_far' : gender;
      const gltf = await this.loader.loadAsync(`${this.baseUrl}/models/characters/${model}.glb`, (progress) => {
        if (!progress.lengthComputable || progress.total <= 0) return;
        document.dispatchEvent(new CustomEvent('kairo:progress', {
          detail: {
            file: gender + ' explorer',
            loaded: progress.loaded,
            total: progress.total,
            percent: progress.loaded / progress.total,
          },
        }));
      });
      const root = gltf.scene;
      root.scale.setScalar(CHARACTER_MODEL_SCALE[`characters/${model}.glb`]);
      root.userData.dottedBones = gender === 'male';
      castAndReceiveShadows(root);

      const anim = new AnimationManager(root, gltf.animations);
      const facial = new FacialAnimationManager();
      facial.bind(root);
      const footIK = new FootIKController();
      footIK.bind(root);
      const crouch = new CrouchPose();
      crouch.bind(root);
      const secondary = new SecondaryMotionManager();
      secondary.bind(root);

      // Keep a streamed inactive avatar hidden until the player switches to it.
      root.visible = false;
      this.group.add(root);
      this.rigs[gender] = { root, anim, facial, footIK, secondary, crouch };
      this.syncRigTransforms();
    })();

    this.rigLoads.set(gender, loading);
    this.failedRigs.delete(gender);
    try {
      await loading;
    } catch (error) {
      this.failedRigs.add(gender);
      throw error;
    } finally {
      if (this.rigLoads.get(gender) === loading) this.rigLoads.delete(gender);
    }
  }

  private upgrading: Promise<void> | null = null;
  private detailed = false;

  /** The male Explorer is wearing the detailed model. */
  get isDetailedExplorerReady(): boolean {
    return this.detailed;
  }

  /**
   * Swaps the light male Explorer for the detailed one, once the light one has arrived. Does nothing
   * if it has not been asked for. `prepare` makes the new shaders before the meshes are shown.
   */
  upgradeMaleExplorer(prepare?: (meshes: Object3D[]) => Promise<unknown>): Promise<void> {
    return this.upgrading ??= (async () => {
      await this.rigLoads.get('male');
      const rig = this.rigs.male;
      if (!rig) {
        this.upgrading = null;
        return;
      }
      const gltf = await this.loader.loadAsync(`${this.baseUrl}/models/characters/hero_male.glb`);
      castAndReceiveShadows(gltf.scene);
      const meshes: Object3D[] = [];
      gltf.scene.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
      await prepare?.(meshes);
      adoptMeshes(rig.root, gltf.scene);
      rig.facial.bind(rig.root);
      this.detailed = true;
    })();
  }

  /** Streams the inactive avatar during idle time without making it visible prematurely. */
  async preloadInactiveGender(): Promise<void> {
    const inactive: CharacterGender = this.currentGender === 'male' ? 'female' : 'male';
    await this.loadRig(inactive);
    this.syncRigTransforms();
  }

  getActiveClipNames(): string[] {
    return this.rigs[this.currentGender]?.anim.getClipNames() ?? [];
  }

  getCurrentClipName(): string | undefined {
    return this.rigs[this.currentGender]?.anim.getCurrentClip();
  }

  getActiveMorphNames(): string[] {
    return this.rigs[this.currentGender]?.facial.getMorphNames() ?? [];
  }

  /** The authored GLB for the current explorer is in the scene. */
  get isAuthoredAvatarReady(): boolean {
    return Boolean(this.rigs[this.currentGender]);
  }

  /** The controllable low-poly stand-in is what the player currently sees. */
  get isStandInActive(): boolean {
    return !this.rigs[this.currentGender] && this.placeholders[this.currentGender].visible;
  }

  get authoredAvatarFailed(): boolean {
    return this.failedRigs.has(this.currentGender);
  }

  get ragdollState() {
    return this.ragdoll?.state ?? 'inactive';
  }

  get gender(): CharacterGender {
    return this.currentGender;
  }

  /** Moves the player and physics capsule together, cancelling all locomotion momentum. */
  teleport(pos: Vector3) {
    this.position.copy(pos);
    this.vy = 0;
    this.grounded = true;
    this.speedNow = 0;
    this.prevSpeed = 0;
    this.yawDelta = 0;
    this.clearPath();
    this.charPhys?.teleport(pos);
    this.syncRigTransforms();
  }

  private driving = false;
  private bodyHidden = false;
  private carried = false;

  /** While driving, the avatar is hidden and its capsule stops blocking the road. */
  /** First-person view hides the explorer's own body. */
  setBodyHidden(hidden: boolean) {
    if (hidden === this.bodyHidden) return;
    this.bodyHidden = hidden;
    this.syncRigTransforms();
  }

  /** Carried by a vehicle: the avatar stays visible, seated or standing, with its capsule off. */
  ride(dt: number, pos: { x: number; y: number; z: number }, yaw: number, seated = false, walking?: number) {
    this.undoProceduralOffsets();
    this.carried = true;
    this.charPhys?.setEnabled(false);
    this.clearPath();
    this.sitting = false;
    // Someone walking about in a vehicle gives their own pace; the vehicle's is not theirs.
    const speed = walking ?? Math.min(4, Math.hypot(pos.x - this.position.x, pos.z - this.position.z) / Math.max(dt, 1e-3));
    this.position.set(pos.x, pos.y, pos.z);
    this.yaw = yaw;
    this.speedNow = 0;
    this.vy = 0;
    this.grounded = true;
    const step = gait(speed / CHARACTER_STRIDE);
    if (seated) this.playClip('Player_Sit', 0.2, 1.0);
    else this.playClip(step.clip, 0.2, step.timeScale);
    this.rigs[this.currentGender]?.anim.update(dt);
    this.syncRigTransforms();
  }

  /** Steps off a ride onto solid ground. */
  alight(pos: Vector3) {
    this.carried = false;
    this.charPhys?.setEnabled(true);
    this.teleport(pos);
  }

  setDriving(driving: boolean) {
    this.driving = driving;
    this.charPhys?.setEnabled(!driving);
    this.syncRigTransforms();
  }

  private undoProceduralOffsets() {
    for (const rig of Object.values(this.rigs)) {
      rig.facial.offsets.revert();
      rig.secondary.offsets.revert();
      rig.footIK.offsets.revert();
      rig.crouch.offsets.revert();
    }
  }

  async setGender(gender: CharacterGender): Promise<void> {
    if (this.ragdollState !== 'inactive' || this.driving || this.currentGender === gender) return;
    // The inactive avatar is requested only when the player actually switches.
    await this.loadRig(gender);
    if (this.ragdollState !== 'inactive' || this.driving) return;

    const prevPos = this.position.clone();
    const prevYaw = this.yaw;
    this.position.copy(this.partnerPos);
    this.yaw = this.partnerYaw;
    this.partnerPos.copy(prevPos);
    this.partnerYaw = prevYaw;
    this.clearPath();
    this.charPhys?.teleport(this.position);
    this.currentGender = gender;
    this.syncRigTransforms();
    const activeRig = this.rigs[gender];
    if (activeRig && this.ragdoll) this.ragdoll.bindSkeleton(activeRig.root);
  }

  setEmotion(emotion: FacialEmotion, talking = false) {
    const r = this.rigs[this.currentGender];
    if (!r) return;
    r.facial.setEmotion(emotion);
    r.facial.setTalking(talking);
  }

  private async ensureRagdoll(): Promise<RagdollController | null> {
    if (this.ragdoll || !this.phys?.isReady) return this.ragdoll;
    if (!this.ragdollLoading) {
      this.ragdollLoading = (async () => {
        const { RagdollController: Ragdoll } = await import('../physics/RagdollController');
        if (!this.phys?.isReady || this.ragdoll) return;
        const instance = new Ragdoll(this.phys);
        const rig = this.rigs[this.currentGender];
        if (rig) instance.bindSkeleton(rig.root);
        this.ragdoll = instance;
      })().finally(() => { this.ragdollLoading = null; });
    }
    await this.ragdollLoading;
    return this.ragdoll;
  }

  async triggerRagdoll(impulse = new Vector3(0, 1.4, -2.6)): Promise<void> {
    if (!this.phys?.isReady || this.ragdollState !== 'inactive') return;
    // If the user asks for ragdoll before the detailed avatar has arrived, finish
    // streaming that avatar first, then load the optional articulated-physics module.
    await this.loadRig(this.currentGender);
    const rig = this.rigs[this.currentGender];
    if (!rig || this.ragdollState !== 'inactive') return;
    const ragdoll = await this.ensureRagdoll();
    if (!ragdoll || this.ragdollState !== 'inactive' || this.driving) return;
    this.clearPath();
    this.sitting = false;
    this.charPhys?.setEnabled(false);
    ragdoll.bindSkeleton(rig.root);
    rig.facial.setEmotion('surprised');
    ragdoll.activate(this.position, this.yaw, impulse);
  }

  /** Whether a walk is under way. */
  get walking(): boolean {
    return this.path.length > 0;
  }

  setPath(waypoints: Vector3[]) {
    this.sitting = false;
    this.path = waypoints;
    this.pathBlocked = false;
    this.heldByVehicle = 0;
    this.detours = 0;
    this.resetStall();
  }

  /**
   * A stalled walk next to a vehicle is kept: it is routed round the vehicle, or, with no
   * way round, waits for it to move. False once there is nothing left to try.
   */
  private tryPastVehicle(nav: NavigationManager): boolean {
    const { x, z } = this.position;
    const boxes = this.vehicleBoxes();
    const held = boxes.some((o) =>
      Math.hypot(Math.max(o.minX - x, 0, x - o.maxX), Math.max(o.minZ - z, 0, z - o.maxZ)) < 1);
    if (!held || this.heldByVehicle > 12) return false;
    this.heldByVehicle += this.stalledFor;
    this.resetStall();
    const goal = this.path[this.path.length - 1];
    const route = this.detours < 3 ? nav.findPath(this.position, goal, boxes) : [];
    const end = route[route.length - 1];
    // A route that stops short means the goal is under the vehicle: wait instead.
    if (end && Math.hypot(end.x - goal.x, end.z - goal.z) < 0.7) {
      this.path = route;
      this.detours++;
    }
    return true;
  }

  private resetStall() {
    this.bestDist = Infinity;
    this.stalledFor = 0;
  }

  clearPath() {
    this.path = [];
    this.pathBlocked = false;
  }

  triggerInteract() {
    this.interactTimer = 0.55;
  }

  triggerCollect() {
    this.collectTimer = 0.65;
  }

  toggleSit() {
    const wasSitting = this.sitting;
    this.sitting = !this.sitting;
    if (this.sitting) {
      this.clearPath();
    } else if (wasSitting) {
      this.standTimer = 0.42;
    }
  }

  private playClip(name: string, fade = 0.18, timeScale = 1.0) {
    const rig = this.rigs[this.currentGender];
    rig?.anim.play(name, fade, timeScale);
  }

  update(
    dt: number,
    nav: NavigationManager,
    input: InputState,
    cameraYaw: number,
    gazeTarget?: Vector3 | null,
  ) {
    this.undoProceduralOffsets();
    const rig = this.rigs[this.currentGender];

    // 1. Real-time Rapier Ragdoll active / recovering branch
    if (this.ragdoll && this.ragdoll.state !== 'inactive' && rig) {
      const { finishedRecovery } = this.ragdoll.update(dt, rig.root);
      this.position.copy(rig.root.position);
      if (this.ragdoll.state === 'recovering') {
        this.playClip('Player_GetUp', 0.15, 1.0);
        rig.anim.update(dt);
      }
      if (finishedRecovery) {
        this.getUpTimer = 0.35;
        this.charPhys?.setEnabled(true);
        this.charPhys?.teleport(this.position);
        rig.facial.setEmotion('neutral');
      }
      rig.facial.update(dt, this.position, this.yaw, gazeTarget);
      this.updateInactivePartner(dt, nav);
      return;
    }

    // 2. Locomotion input & pathfinding
    let moveX = 0;
    let moveZ = 0;
    let targetSpeed = 0;

    if (Math.abs(input.forward) > 0.05 || Math.abs(input.right) > 0.05) {
      this.sitting = false;
      this.clearPath();
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const fx = -sin;
      const fz = -cos;
      const rx = cos;
      const rz = -sin;
      moveX = fx * input.forward + rx * input.right;
      moveZ = fz * input.forward + rz * input.right;
      const len = Math.hypot(moveX, moveZ) || 1;
      moveX /= len;
      moveZ /= len;
      // A stick pushed part of the way walks slower, down to the slowest pace that still looks like walking.
      targetSpeed = (input.run ? 6.2 : 3.1) * Math.max(0.3, Math.min(1, len));
    } else if (this.path.length > 0) {
      const next = this.path[0];
      const dx = next.x - this.position.x;
      const dz = next.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      // The grid does not know about vehicles or people, so a path can run into one that
      // will not move (traffic waits for the player in front of it). Stop rather than push forever.
      if (dist < this.bestDist - 0.1) {
        this.bestDist = dist;
        this.stalledFor = 0;
      } else {
        this.stalledFor += dt;
      }
      if (dist < 0.22) {
        this.path.shift();
        this.resetStall();
      } else if (this.stalledFor > 1.5 && !this.tryPastVehicle(nav)) {
        this.clearPath();
        this.pathBlocked = true;
      } else {
        moveX = dx / dist;
        moveZ = dz / dist;
        targetSpeed = 3.2;
      }
    }

    const crouched = Boolean(input.crouch) && this.grounded && !this.sitting && !input.jump;
    if (crouched && !this.wasCrouched && this.speedNow > 4.2) this.slideTimer = 0.8;
    this.wasCrouched = crouched;
    this.slideTimer = crouched ? Math.max(0, this.slideTimer - dt) : 0;
    this.crouchAmount += ((crouched ? 1 : 0) - this.crouchAmount) * (1 - Math.exp(-12 * dt));
    // A slide carries the run on and dies away; after it, or from a walk, the pace is slow.
    if (crouched && targetSpeed > 0) targetSpeed = this.slideTimer > 0 ? 1.6 + 4.6 * (this.slideTimer / 0.8) : Math.min(targetSpeed, 1.6);
    this.prevSpeed = this.speedNow;
    this.speedNow = approachSpeed(this.speedNow, targetSpeed, dt, 16, 20);

    // Turn first, then travel: the body never slides one way while facing another.
    const moving = targetSpeed > 0.05;
    const desiredYaw = moving ? headingTo(moveX, moveZ) : this.yaw;
    const turned = turnToward(this.yaw, desiredYaw, dt, 12);
    this.yawDelta = turned - this.yaw;
    this.yaw = turned;
    const groundSpeed = this.speedNow * (moving ? alignment(this.yaw, desiredYaw) : 1);
    // Travel along the body, not the key: a partial turn is an arc, never a sideways skate.
    moveX = Math.sin(this.yaw);
    moveZ = Math.cos(this.yaw);
    if (this.prevSpeed <= 0.25 && this.speedNow > 0.25) {
      this.startTimer = 0.26;
    } else if (this.prevSpeed > 0.8 && targetSpeed < 0.1 && this.speedNow <= 0.8) {
      this.stopTimer = 0.28;
    }

    // On stairs and platforms there is no jumping, and the physics has no part in the step.
    const raisedTo = this.grounded ? this.walkway?.(this.position, moveX * groundSpeed * dt, moveZ * groundSpeed * dt, dt) ?? null : null;
    // Upstairs and on the escalators there is no jumping.
    const deck = onDecks(this.position);
    if (input.jump && this.grounded && !raisedTo && !deck) {
      this.sitting = false;
      this.vy = 5.4;
      this.grounded = false;
    }

    if (!this.grounded) {
      this.vy -= 16.5 * dt;
    }

    // 3. Rapier capsule collision resolution (with fallback to NavigationManager)
    if (raisedTo) {
      this.position.set(raisedTo.x, raisedTo.y, raisedTo.z);
      this.vy = 0;
      this.charPhys?.teleport(this.position);
    } else if (deck) {
      const next = deckStep(this.position, moveX * groundSpeed * dt, moveZ * groundSpeed * dt, dt);
      if (next) this.position.set(next.x, next.y, next.z);
      else {
        this.position.x += moveX * groundSpeed * dt;
        this.position.z += moveZ * groundSpeed * dt;
        this.position.y = this.floorAt(this.position.x, this.position.z);
      }
      this.vy = 0;
      this.grounded = true;
      this.charPhys?.teleport(this.position);
    } else if (this.charPhys && this.phys?.isReady) {
      const delta = new Vector3(
        moveX * groundSpeed * dt,
        // No downward push while grounded: on the large ground slab Rapier turns it into a
        // sideways drift. Snap-to-ground keeps the capsule down.
        this.grounded ? 0 : this.vy * dt,
        moveZ * groundSpeed * dt,
      );
      const fromX = this.position.x;
      const fromY = this.position.y;
      const fromZ = this.position.z;
      const res = this.charPhys.move(delta);
      this.position.copy(res.position);
      this.stayAshore(fromX, fromZ);
      if (!this.grounded && res.grounded && this.vy <= 0) {
        this.vy = 0;
        this.grounded = true;
        this.landTimer = 0.18;
      } else if (res.grounded && this.vy <= 0) {
        this.grounded = true;
      } else if (this.grounded && !res.grounded && this.overDrop()) {
        // Walked off a ledge: fall from rest rather than carry on across the air.
        this.grounded = false;
        this.vy = 0;
      }
      // A head knocked on something ends the climb.
      if (this.vy > 0 && res.position.y - fromY < delta.y * 0.5) this.vy = 0;
      // The capsule ignores mound colliders: raised ground is followed here, and the capsule moved with it.
      const floor = this.floorAt(this.position.x, this.position.z);
      // Only on or just off raised ground: on the flat, Rapier's step up onto kerbs must stand.
      const raised = floor > this.groundY || terrainHeight(fromX, fromZ) > 0;
      if (this.position.y < floor || (raised && this.grounded && this.vy <= 0 && this.position.y !== floor)) {
        this.position.y = floor;
        this.vy = 0;
        this.grounded = true;
        this.charPhys.teleport(this.position);
      }
    } else {
      if (groundSpeed > 0.05) {
        const nextX = this.position.x + moveX * groundSpeed * dt;
        const nextZ = this.position.z + moveZ * groundSpeed * dt;
        const [rx, rz] = nav.resolveMovement(this.position.x, this.position.z, nextX, nextZ, 0.28, true);
        this.position.x = rx;
        this.position.z = rz;
      }
      const floor = this.floorAt(this.position.x, this.position.z);
      if (this.grounded) {
        this.position.y = floor;
      } else {
        this.position.y += this.vy * dt;
        if (this.position.y <= floor) {
          this.position.y = floor;
          this.vy = 0;
          this.grounded = true;
          this.landTimer = 0.18;
        }
      }
    }

    if (this.interactTimer > 0) this.interactTimer = Math.max(0, this.interactTimer - dt);
    if (this.collectTimer > 0) this.collectTimer = Math.max(0, this.collectTimer - dt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);
    if (this.startTimer > 0) this.startTimer = Math.max(0, this.startTimer - dt);
    if (this.stopTimer > 0) this.stopTimer = Math.max(0, this.stopTimer - dt);
    if (this.standTimer > 0) this.standTimer = Math.max(0, this.standTimer - dt);
    if (this.getUpTimer > 0) this.getUpTimer = Math.max(0, this.getUpTimer - dt);

    if (this.speedNow < 0.25 && this.grounded && !this.sitting) {
      this.idleTimer += dt;
    } else {
      this.idleTimer = 0;
    }

    // 4. Select blended animation clip synchronized with velocity and state
    let targetClip = 'Player_Idle';
    let timeScale = 1.0;
    if (!this.grounded) {
      targetClip = this.vy > 0.6 ? 'Player_Jump' : 'Player_Fall';
    } else if (this.getUpTimer > 0) {
      targetClip = 'Player_GetUp';
    } else if (this.landTimer > 0) {
      targetClip = 'Player_Land';
    } else if (this.collectTimer > 0) {
      targetClip = 'Player_Collect';
    } else if (this.interactTimer > 0) {
      targetClip = 'Player_Interact';
    } else if (this.standTimer > 0) {
      targetClip = 'Player_Stand';
    } else if (this.sitting) {
      targetClip = 'Player_Sit';
    } else if (this.speedNow > 4.2) {
      ({ clip: targetClip, timeScale } = gait(groundSpeed / CHARACTER_STRIDE));
    } else if (this.startTimer > 0 && this.speedNow > 0.3) {
      targetClip = 'Player_Start';
    } else if (this.speedNow > 0.3) {
      // Still swinging round (a sharp reversal): step on the spot with the turn clip.
      if (moving && groundSpeed < 0.8 && Math.abs(this.yawDelta) > 2 * dt) {
        targetClip = this.yawDelta > 0 ? 'Player_TurnLeft' : 'Player_TurnRight';
      } else {
        ({ clip: targetClip, timeScale } = gait(groundSpeed / CHARACTER_STRIDE));
      }
    } else if (this.stopTimer > 0) {
      targetClip = 'Player_Stop';
    } else if (this.idleTimer > 4.5 && (Math.floor(this.idleTimer) % 8) < 2) {
      targetClip = 'Player_LookAround';
    } else if (this.idleTimer > 1.8) {
      targetClip = 'Player_Breathe';
    }

    this.playClip(targetClip, this.landTimer > 0 ? 0.12 : 0.18, timeScale);
    if (rig) {
      rig.root.position.copy(this.position);
      rig.root.rotation.set(0, this.yaw, 0);
      rig.anim.update(dt);
      rig.footIK.update(dt, this.phys, rig.root, this.grounded, this.speedNow, this.charPhys?.colliderHandle);
      rig.crouch.offsets.revert();
      rig.crouch.apply(rig.root, this.crouchAmount);
      rig.secondary.update(dt, this.speedNow, this.vy, this.yawDelta);
      rig.facial.update(dt, this.position, this.yaw, gazeTarget);
    }
    this.updateInactivePartner(dt, nav);
    this.syncRigTransforms();
  }

  private floorAt(x: number, z: number): number {
    return this.groundY + terrainHeight(x, z);
  }

  /** Nothing within a step below: well above the ground, with no collider close under the feet. */
  private overDrop(): boolean {
    const { x, y, z } = this.position;
    if (y - this.floorAt(x, z) <= STEP_DOWN) return false;
    const under = this.charPhys?.sampleGroundY(x, y, z) ?? null;
    return under === null || y - under > STEP_DOWN;
  }

  /** The physics colliders overhang the water, so the coast is enforced here. */
  private stayAshore(fromX: number, fromZ: number) {
    const pad = 0.2;
    const { x, z } = this.position;
    // Someone already off the land is left free to get back.
    if (isOnLand(x, z, pad) || !isOnLand(fromX, fromZ, pad)) return;
    // Slide along the shore on whichever axis stays dry.
    if (isOnLand(x, fromZ, pad)) this.position.z = fromZ;
    else if (isOnLand(fromX, z, pad)) this.position.x = fromX;
    else this.position.set(fromX, this.position.y, fromZ);
    this.charPhys?.teleport(this.position);
  }

  updateInactivePartner(dt: number, nav: NavigationManager) {
    this.rigs[this.currentGender === 'male' ? 'female' : 'male']?.facial.offsets.revert();
    this.rigs[this.currentGender === 'male' ? 'female' : 'male']?.secondary.offsets.revert();
    const partnerGender: CharacterGender = this.currentGender === 'male' ? 'female' : 'male';
    const partner = this.rigs[partnerGender];

    let moving = false;
    if (this.partnerPath.length > 0) {
      const next = this.partnerPath[0];
      const dx = next.x - this.partnerPos.x;
      const dz = next.z - this.partnerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.22) {
        this.partnerPath.shift();
        if (this.partnerPath.length === 0) this.partnerWaitTimer = 3.5;
      } else {
        moving = true;
        const speed = 1.35;
        const heading = headingTo(dx, dz);
        this.partnerYaw = turnToward(this.partnerYaw, heading, dt, 9);
        const step = speed * alignment(this.partnerYaw, heading) * dt;
        const [rx, rz] = nav.resolveMovement(
          this.partnerPos.x,
          this.partnerPos.z,
          this.partnerPos.x + Math.sin(this.partnerYaw) * step,
          this.partnerPos.z + Math.cos(this.partnerYaw) * step,
          0.25,
          true,
        );
        this.partnerPos.x = rx;
        this.partnerPos.z = rz;
        this.partnerPos.y = this.floorAt(rx, rz);
      }
    } else {
      this.partnerWaitTimer -= dt;
      if (this.partnerWaitTimer <= 0) {
        this.partnerWaypointIdx = (this.partnerWaypointIdx + 1) % this.partnerWaypoints.length;
        const [tx, tz] = this.partnerWaypoints[this.partnerWaypointIdx];
        this.partnerPath = nav.findPath(this.partnerPos, new Vector3(tx, 0.16, tz));
        if (this.partnerPath.length === 0) this.partnerWaitTimer = 2.5;
      }
    }

    const partnerRoot = partner?.root ?? this.placeholders[partnerGender];
    partnerRoot.position.copy(this.partnerPos);
    partnerRoot.rotation.set(0, this.partnerYaw, 0);
    if (partner) {
      partner.anim.play(moving ? 'Player_Walk' : 'Player_Breathe', 0.2, moving ? gait(1.35 / CHARACTER_STRIDE).timeScale : 1.0);
      partner.anim.update(dt);
      partner.facial.update(dt, this.partnerPos, this.partnerYaw, this.position);
      partner.secondary.update(dt, moving ? 1.35 : 0, 0, 0);
    }
  }

  dispose() {
    this.ragdoll?.dispose();
    this.charPhys?.dispose();
    for (const standIn of Object.values(this.placeholders)) {
      standIn.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        obj.geometry.dispose();
        const material = obj.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      });
    }
    (['male', 'female'] as CharacterGender[]).forEach((g) => {
      const r = this.rigs[g];
      if (!r) return;
      r.anim.dispose();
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
