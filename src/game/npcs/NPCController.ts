import { AnimationClip, Group, Mesh, Vector3 } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationManager } from '../characters/AnimationManager';
import { CharacterAppearance } from '../characters/CharacterAppearance';
import { FacialAnimationManager } from '../characters/FacialAnimationManager';
import { SecondaryMotionManager } from '../characters/SecondaryMotionManager';
import type { NavigationManager } from '../navigation/NavigationManager';
import { PhysicsLOD } from '../physics/PhysicsLOD';
import { NPCBehaviourManager, type VehicleSample } from './NPCBehaviourManager';
import type { NPCDef } from './NPCRegistry';
import { NPCStateMachine, type NPCState } from './NPCStateMachine';

export class NPCController {
  readonly def: NPCDef;
  readonly group = new Group();
  readonly position = new Vector3();
  readonly fsm = new NPCStateMachine();

  private anim: AnimationManager;
  private facial = new FacialAnimationManager();
  private waitingForTraffic = false;
  private secondary = new SecondaryMotionManager();
  private behaviour = new NPCBehaviourManager();

  private yaw = 0;
  private prevYaw = 0;
  private speedNow = 0;
  private scheduleIdx = -1;
  private stepTimer = 0;
  private stumbleTimer = 0;
  private stuckTimer = 0;
  stuckCount = 0;
  repathCount = 0;
  destinationsReached = 0;
  private spawnedSnapped = false;
  private path: Vector3[] = [];
  private lodAccum = 0;
  private lookTarget: Vector3 | null = null;
  private greetCooldown = 0;

  constructor(def: NPCDef, baseScene: Group, clips: AnimationClip[]) {
    this.def = def;
    const cloned = cloneSkinned(baseScene) as Group;

    CharacterAppearance.apply(
      cloned,
      {
        skinColor: def.skinColor,
        jacketColor: def.jacketColor,
        pantsColor: def.pantsColor,
        hairColor: def.hairColor,
      },
      def.id,
    );

    this.group.add(cloned);
    this.position.set(def.spawn[0], 0.16, def.spawn[1]);
    this.group.position.copy(this.position);

    this.anim = new AnimationManager(cloned, clips);
    this.facial.bind(cloned);
    this.facial.setEmotion(def.defaultEmotion);
    this.secondary.bind(cloned);
  }

  beginTalk(playerPos: Vector3) {
    this.fsm.beginTalk(true);
    this.lookTarget = playerPos.clone();
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    this.yaw = Math.atan2(dx, dz) + Math.PI;
    this.group.rotation.y = this.yaw;
    this.facial.setEmotion('talking');
    this.facial.setTalking(true);
    this.anim.play('Player_Talk', 0.15);
  }

  beginSocialChat(peerPos: Vector3, isSpeaker: boolean) {
    this.fsm.beginTalk(isSpeaker);
    this.lookTarget = peerPos.clone();
    const dx = peerPos.x - this.position.x;
    const dz = peerPos.z - this.position.z;
    this.yaw = Math.atan2(dx, dz) + Math.PI;
    this.facial.setEmotion(isSpeaker ? 'talking' : 'happy');
    this.facial.setTalking(isSpeaker);
  }

  endTalk() {
    this.fsm.endTalk();
    this.lookTarget = null;
    this.facial.setTalking(false);
    this.facial.setEmotion(this.def.defaultEmotion);
  }

  triggerStumble(impulse: Vector3) {
    if (this.fsm.state === 'stumbling' || this.fsm.state === 'recovering') return;
    this.fsm.transition('stumbling');
    this.stumbleTimer = 0.75;
    this.facial.setEmotion('surprised');
    this.facial.setTalking(false);
    const pushX = this.position.x + Math.max(-0.45, Math.min(0.45, impulse.x * 0.18));
    const pushZ = this.position.z + Math.max(-0.45, Math.min(0.45, impulse.z * 0.18));
    this.position.set(pushX, 0.16, pushZ);
  }

  getCurrentTarget(): [number, number] | null {
    const step = this.def.schedule[this.scheduleIdx];
    return step ? step.target : null;
  }

  getPathLength(): number {
    return this.path.length;
  }

  private advanceSchedule(nav: NavigationManager) {
    if (this.def.schedule.length === 0) return;
    this.scheduleIdx = (this.scheduleIdx + 1) % this.def.schedule.length;
    const step = this.def.schedule[this.scheduleIdx];
    this.stepTimer = step.duration;

    if (step.action === 'walk') {
      const dest = new Vector3(step.target[0], 0.16, step.target[1]);
      this.path = nav.findPath(this.position, dest);
      this.repathCount++;
      this.fsm.transition(this.path.length > 0 ? 'walking' : 'idle');
    } else {
      this.path = [];
      const map: Record<string, NPCState> = {
        work: 'working',
        sit: 'sitting',
        wait: 'waiting',
        look: 'looking',
      };
      this.fsm.transition(map[step.action] ?? 'idle');
      if (step.faceYaw !== undefined) {
        this.yaw = step.faceYaw;
      }
    }
  }

  update(
    dt: number,
    nav: NavigationManager,
    others: NPCController[],
    distToPlayer: number,
    playerPos: Vector3,
    vehicles: VehicleSample[],
  ) {
    if (!this.spawnedSnapped) {
      this.spawnedSnapped = true;
      const [sx, sz] = nav.snapToWalkable(this.position.x, this.position.z, 0.25);
      this.position.x = sx;
      this.position.z = sz;
    }

    const tier = PhysicsLOD.getTier(distToPlayer, false);
    const interval = PhysicsLOD.getAnimInterval(tier);
    if (interval > 0) {
      this.lodAccum += dt;
      if (this.lodAccum < interval) return;
      dt = this.lodAccum;
      this.lodAccum = 0;
    }

    if (this.greetCooldown > 0) this.greetCooldown = Math.max(0, this.greetCooldown - dt);
    this.prevYaw = this.yaw;
    this.speedNow = 0;

    // Physical vehicle impact / crosswalk awareness
    if (tier === 'near' || tier === 'medium') {
      const { waitForTraffic, hitImpulse } = this.behaviour.evaluateTraffic(this.position, vehicles);
      if (hitImpulse) {
        this.triggerStumble(hitImpulse);
      } else if (waitForTraffic && this.fsm.state === 'walking') {
        this.fsm.transition('waiting');
        this.stepTimer = 1.2;
        this.waitingForTraffic = true;
      }
    }

    if (this.fsm.state === 'stumbling') {
      this.stumbleTimer -= dt;
      if (this.stumbleTimer <= 0) {
        this.fsm.transition('recovering');
        this.stumbleTimer = 0.65;
      }
    } else if (this.fsm.state === 'recovering') {
      this.stumbleTimer -= dt;
      if (this.stumbleTimer <= 0) {
        this.facial.setEmotion(this.def.defaultEmotion);
        this.advanceSchedule(nav);
      }
    } else if (this.fsm.state !== 'talking' && this.fsm.state !== 'listening') {
      if (this.scheduleIdx < 0 && this.def.schedule.length > 0) {
        this.advanceSchedule(nav);
      }
      const step = this.def.schedule[this.scheduleIdx];
      if (!step) {
        this.fsm.transition('idle');
      } else if (this.fsm.state === 'walking') {
        if (this.path.length === 0) {
          this.advanceSchedule(nav);
        } else {
          const target = this.path[0];
          const dx = target.x - this.position.x;
          const dz = target.z - this.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.22) {
            this.path.shift();
            if (this.path.length === 0) {
              this.destinationsReached++;
              this.advanceSchedule(nav);
            }
          } else {
            let vx = dx / dist;
            let vz = dz / dist;

            // Smooth right-hand-rule separation from nearby NPCs (never deadlocks)
            for (const other of others) {
              if (other === this) continue;
              const ox = this.position.x - other.position.x;
              const oz = this.position.z - other.position.z;
              const od = Math.hypot(ox, oz);
              if (od > 0.01 && od < 1.35) {
                const push = (1.35 - od) / 1.35;
                const radialWeight = od < 0.75 ? 1.8 : 0.95;
                // Radial separation + right-hand tangential pass
                vx += (ox / od) * push * radialWeight + (-oz / od) * push * 0.95;
                vz += (oz / od) * push * radialWeight + (ox / od) * push * 0.95;
              }
            }

            // Avoid colliding directly with player
            const px = this.position.x - playerPos.x;
            const pz = this.position.z - playerPos.z;
            const pd = Math.hypot(px, pz);
            if (pd > 0.01 && pd < 0.80) {
              vx += (px / pd) * 0.95 + (-pz / pd) * 0.4;
              vz += (pz / pd) * 0.95 + (px / pd) * 0.4;
            }

            const vlen = Math.hypot(vx, vz) || 1;
            const ux = vx / vlen;
            const uz = vz / vlen;
            const speed = this.def.walkSpeed;
            const nx = this.position.x + ux * speed * dt;
            const nz = this.position.z + uz * speed * dt;
            let [rx, rz] = nav.resolveMovement(this.position.x, this.position.z, nx, nz, 0.24);

            // Tangential slide if blocked by an obstacle corner
            let moved = Math.hypot(rx - this.position.x, rz - this.position.z);
            if (moved < speed * dt * 0.12) {
              const tx = this.position.x + (-uz) * speed * dt;
              const tz = this.position.z + ux * speed * dt;
              const [rx2, rz2] = nav.resolveMovement(this.position.x, this.position.z, tx, tz, 0.24);
              const m2 = Math.hypot(rx2 - this.position.x, rz2 - this.position.z);
              if (m2 > moved) {
                rx = rx2;
                rz = rz2;
                moved = m2;
              }
            }

            this.position.x = rx;
            this.position.z = rz;
            this.speedNow = moved > 0.001 ? speed : 0;

            if (moved < speed * dt * 0.15) {
              this.stuckTimer += dt;
              if (this.stuckTimer > 1.2) {
                this.stuckTimer = 0;
                this.stuckCount++;
                this.advanceSchedule(nav);
              }
            } else {
              this.stuckTimer = 0;
            }

            const desiredYaw = Math.atan2(ux, uz) + Math.PI;
            const diff = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
            this.yaw += diff * (1 - Math.exp(-10 * dt));
          }
        }
      } else {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          // A walk interrupted by traffic resumes; only a finished step moves the schedule on.
          if (this.waitingForTraffic && this.fsm.state === 'waiting') this.fsm.transition('walking');
          else this.advanceSchedule(nav);
          this.waitingForTraffic = false;
        }
      }
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    const clip = this.fsm.clipForState();
    const timeScale = clip === 'Player_Walk' ? Math.max(0.8, this.def.walkSpeed / 1.45) : 1.0;
    this.anim.play(clip, 0.2, timeScale);
    this.facial.offsets.revert();
    this.anim.update(dt);

    // Facial animation + procedural gaze (near LOD only)
    if (PhysicsLOD.shouldUpdateFacial(tier)) {
      const gaze = this.lookTarget ?? (distToPlayer < 2.6 ? playerPos : null);
      if (distToPlayer < 2.2 && this.fsm.state === 'idle' && this.greetCooldown <= 0) {
        this.facial.setEmotion('happy');
        this.greetCooldown = 8;
      }
      this.facial.update(dt, this.position, this.yaw, gaze);
    }

    // Secondary hair/chest motion (near & medium LOD)
    if (PhysicsLOD.shouldUpdateSecondaryMotion(tier)) {
      const yawDelta = Math.atan2(Math.sin(this.yaw - this.prevYaw), Math.cos(this.yaw - this.prevYaw));
      this.secondary.update(dt, this.speedNow, 0, yawDelta);
    }
  }

  dispose() {
    this.anim.dispose();
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else if (m) m.dispose();
      }
    });
  }
}
