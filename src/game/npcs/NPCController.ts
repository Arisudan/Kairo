import { CHARACTER_MODEL_SCALE, CHARACTER_STRIDE } from '../world/scale.ts';
import { AnimationClip, Group, Mesh, Vector3 } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationManager } from '../characters/AnimationManager';
import { alignment, angleDiff, approachSpeed, gait, headingTo, steerAround, turnToward, type Point } from '../characters/locomotion';
import { CharacterAppearance } from '../characters/CharacterAppearance';
import { FacialAnimationManager } from '../characters/FacialAnimationManager';
import { SecondaryMotionManager } from '../characters/SecondaryMotionManager';
import type { AABB2D, NavigationManager } from '../navigation/NavigationManager';
import { PhysicsLOD } from '../physics/PhysicsLOD';
import { NPCBehaviourManager, type VehicleSample } from './NPCBehaviourManager';
import type { NPCDef } from './NPCRegistry';
import { NPCStateMachine, type NPCState } from './NPCStateMachine';
import { inCar, wayOut } from './standingCars';

export class NPCController {
  readonly def: NPCDef;
  readonly group = new Group();
  readonly position = new Vector3();
  readonly fsm = new NPCStateMachine();

  private anim: AnimationManager;
  private facial = new FacialAnimationManager();
  private waitingForTraffic = false;
  /** Set by the manager: true when the next step would be into a crossing against the signal. */
  holds: ((from: Point, to: Point) => boolean) | null = null;
  private secondary = new SecondaryMotionManager();
  private behaviour = new NPCBehaviourManager();

  private yaw = 0;
  private targetYaw: number | null = null;
  private pace = 0;
  private repathTries = 0;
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
  /** How long a standing vehicle has been in the way of this leg of the walk. */
  private carBlockedFor = 0;
  private carReplanIn = 0;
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

    cloned.scale.setScalar(CHARACTER_MODEL_SCALE[`npcs/${def.archetype}.glb`] ?? 1);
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
    this.targetYaw = headingTo(playerPos.x - this.position.x, playerPos.z - this.position.z);
    this.facial.setEmotion('talking');
    this.facial.setTalking(true);
    this.anim.play('Player_Talk', 0.15);
  }

  beginSocialChat(peerPos: Vector3, isSpeaker: boolean) {
    this.fsm.beginTalk(isSpeaker);
    this.lookTarget = peerPos.clone();
    this.targetYaw = headingTo(peerPos.x - this.position.x, peerPos.z - this.position.z);
    this.facial.setEmotion(isSpeaker ? 'talking' : 'happy');
    this.facial.setTalking(isSpeaker);
  }

  endTalk() {
    this.fsm.endTalk();
    this.lookTarget = null;
    // Forget who we were talking to; a resident back at work turns to the work again.
    this.targetYaw = this.fsm.state === 'walking' ? null : this.def.schedule[this.scheduleIdx]?.faceYaw ?? null;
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
    this.repathTries = 0;
    this.carBlockedFor = 0;
    this.targetYaw = null;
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
        this.targetYaw = step.faceYaw;
      }
    }
  }

  private shaded = true;
  /** Whether they throw a shadow. */
  shade(on: boolean) {
    if (on === this.shaded) return;
    this.shaded = on;
    this.group.traverse((o) => { if (o instanceof Mesh) o.castShadow = on; });
  }

  update(
    dt: number,
    nav: NavigationManager,
    others: Point[],
    distToPlayer: number,
    playerPos: Vector3,
    vehicles: VehicleSample[],
    standing: AABB2D[] = [],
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

    this.carReplanIn = Math.max(0, this.carReplanIn - dt);
    const busy = this.fsm.state === 'stumbling' || this.fsm.state === 'recovering'
      || this.fsm.state === 'talking' || this.fsm.state === 'listening';
    // A vehicle stopped over them: step out from under it before doing anything else.
    const out = busy ? null : wayOut(standing, this.position, (x, z) => !nav.isPointBlocked(x, z, 0.24));

    if (out) {
      this.stepOut(dt, out);
    } else if (this.fsm.state === 'stumbling') {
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
            this.carBlockedFor = 0;
            if (this.path.length === 0) {
              this.destinationsReached++;
              this.advanceSchedule(nav);
            }
          } else {
            let vx = dx / dist;
            let vz = dz / dist;

            const nearby = Math.hypot(this.position.x - playerPos.x, this.position.z - playerPos.z) < 0.8
              ? [...others, playerPos]
              : others;
            const [ux, uz] = steerAround(this.position, dx / dist, dz / dist, nearby);
            const desiredYaw = headingTo(ux, uz);
            this.yaw = turnToward(this.yaw, desiredYaw, dt, 8, 10);
            const facing = alignment(this.yaw, desiredYaw);
            this.pace = approachSpeed(this.pace, this.def.walkSpeed, dt, 4, 6);
            // Never step past the waypoint: distant residents update with a large dt.
            const ahead = { x: this.position.x + ux * 0.7, z: this.position.z + uz * 0.7 };
            const held = this.holds?.(this.position, ahead) ?? false;
            if (held) this.pace = 0;
            const speed = held ? 0 : Math.min(this.pace * facing, dist / dt);
            // Travel along the body, not the steering vector, so a turn never skates.
            const hx = Math.sin(this.yaw);
            const hz = Math.cos(this.yaw);
            const nx = this.position.x + hx * speed * dt;
            const nz = this.position.z + hz * speed * dt;
            let [rx, rz] = nav.resolveMovement(this.position.x, this.position.z, nx, nz, 0.24, true);

            // Tangential slide if blocked by an obstacle corner
            let moved = Math.hypot(rx - this.position.x, rz - this.position.z);
            if (moved < speed * dt * 0.12) {
              const tx = this.position.x + (-uz) * speed * dt;
              const tz = this.position.z + ux * speed * dt;
              const [rx2, rz2] = nav.resolveMovement(this.position.x, this.position.z, tx, tz, 0.24, true);
              const m2 = Math.hypot(rx2 - this.position.x, rz2 - this.position.z);
              if (m2 > moved) {
                rx = rx2;
                rz = rz2;
                moved = m2;
              }
            }

            // A standing vehicle is solid: slide along it, or stay put.
            const byCar = !inCar(standing, this.position.x, this.position.z) && inCar(standing, rx, rz);
            if (byCar) {
              if (!inCar(standing, rx, this.position.z)) rz = this.position.z;
              else if (!inCar(standing, this.position.x, rz)) rx = this.position.x;
              else [rx, rz] = [this.position.x, this.position.z];
              moved = Math.hypot(rx - this.position.x, rz - this.position.z);
            }

            this.position.x = rx;
            this.position.z = rz;
            this.speedNow = moved > 0.001 ? speed : 0;

            // Turning on the spot is not being stuck.
            if (byCar) {
              this.stuckTimer = 0;
              this.goRoundCar(dt, nav, step.target, standing);
            } else if (!held && facing > 0.5 && moved < speed * dt * 0.15) {
              this.stuckTimer += dt;
              if (this.stuckTimer > 1.2) {
                this.stuckTimer = 0;
                this.stuckCount++;
                // Try a fresh route to the same place a few times before giving up on it.
                if (this.repathTries++ < 3) {
                  this.path = nav.findPath(this.position, new Vector3(step.target[0], 0.16, step.target[1]));
                  this.repathCount++;
                } else {
                  this.advanceSchedule(nav);
                }
              }
            } else {
              this.stuckTimer = 0;
            }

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

    if (this.fsm.state !== 'walking' && !out) {
      this.pace = 0;
      if (this.targetYaw !== null && Math.abs(angleDiff(this.yaw, this.targetYaw)) > 1e-3) {
        this.yaw = turnToward(this.yaw, this.targetYaw, dt, 7, 10);
      }
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    const clip = out ? 'Player_Walk' : this.fsm.clipForState();
    // Feet follow the real speed, so a resident turning or queueing does not treadmill.
    const timeScale = clip === 'Player_Walk' ? gait(this.speedNow / CHARACTER_STRIDE).timeScale : 1.0;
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

  private stepOut(dt: number, to: Point) {
    const dx = to.x - this.position.x;
    const dz = to.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    const speed = Math.min(this.def.walkSpeed, dist / dt);
    this.yaw = turnToward(this.yaw, headingTo(dx, dz), dt, 8, 10);
    this.position.x += (dx / dist) * speed * dt;
    this.position.z += (dz / dist) * speed * dt;
    this.speedNow = speed;
    // The route they were on may start from under the vehicle.
    this.carReplanIn = 0;
  }

  /** Takes a route round the vehicle; with none, waits, and in the end gives the errand up. */
  private goRoundCar(dt: number, nav: NavigationManager, goal: [number, number], standing: AABB2D[]) {
    this.carBlockedFor += dt;
    if (this.carBlockedFor > 12) {
      this.advanceSchedule(nav);
      return;
    }
    if (this.carReplanIn > 0) return;
    this.carReplanIn = 1;
    const route = nav.findPath(this.position, new Vector3(goal[0], 0.16, goal[1]), standing);
    const end = route[route.length - 1];
    // A route that stops short means the goal is under the vehicle: wait for it to leave.
    if (end && Math.hypot(end.x - goal[0], end.z - goal[1]) < 0.7) {
      this.path = route;
      this.repathCount++;
    } else {
      this.fsm.transition('waiting');
      this.stepTimer = 1.2;
      this.carBlockedFor += this.stepTimer;
      this.waitingForTraffic = true;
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
