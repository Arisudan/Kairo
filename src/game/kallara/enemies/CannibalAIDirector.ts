/** Spawns, animates and moves Kallara's cannibals; decisions live in cannibalBrain.ts. */
import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  Object3D,
  PointLight,
  Scene,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sampleIslandTerrain } from '../world/KallaraIslandMap.ts';
import type { KallaraPhysics } from '../physics/KallaraPhysics.ts';
import {
  alertAllies,
  CANNIBAL_ARCHETYPES,
  createBrain,
  damageBrain,
  hear,
  setState,
  stepBrain,
  type Brain,
  type CannibalAIState,
  type CannibalArchetype,
  type Point,
} from './cannibalBrain.ts';
import { addGear, createAttackClip, dressRig } from './cannibalModel.ts';

export { CANNIBAL_ARCHETYPES, type CannibalAIState, type CannibalArchetype } from './cannibalBrain.ts';

export interface CannibalAgent {
  id: string;
  archetype: CannibalArchetype;
  group: Group;
  brain: Brain;
  mixer?: AnimationMixer;
  actions?: Map<string, AnimationAction>;
  currentClip?: string;
  /** Seconds left in a one-off reaction that overrides the state clip. */
  reaction: number;
  blockedFor: number;
  detour: number;
  /** 0 standing to 1 lying on the ground. */
  fallen: number;
}

const STATE_CLIPS: Record<CannibalAIState, string> = {
  patrol: 'player_walk',
  investigate: 'player_fastwalk',
  search: 'player_lookaround',
  chase: 'player_run',
  hold: 'player_listen',
  attack: 'player_idle',
  retreat: 'player_sprint',
  // The rig's fall clips fold the legs, so the dead hold a neutral pose while the body tips over.
  dead: 'player_idle',
};

/** Ground speed each locomotion clip looks right at, to keep feet from sliding. */
const CLIP_SPEED: Record<string, number> = { player_walk: 1.4, player_fastwalk: 2.1, player_run: 4.2, player_sprint: 5 };

export class CannibalAIDirector {
  readonly agents: CannibalAgent[] = [];
  lastUpdateMs = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private rigTemplate: { scene: Object3D; animations: AnimationClip[] } | null = null;

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics | null = null,
    loadRig = typeof window !== 'undefined',
  ) {
    if (!loadRig) return;
    new GLTFLoader()
      .loadAsync('/Kairo/models/characters/male.glb')
      .then((gltf) => {
        this.rigTemplate = { scene: gltf.scene, animations: gltf.animations };
        for (const agent of this.agents) this.attachHumanoidRig(agent);
      })
      .catch((err) => console.error('[Kallara] cannibal rig failed to load', err));
  }

  get rigsReady(): boolean {
    return this.agents.length > 0 && this.agents.every((a) => a.mixer);
  }

  private attachHumanoidRig(agent: CannibalAgent): void {
    if (!this.rigTemplate || agent.mixer) return;
    const rig = cloneSkeleton(this.rigTemplate.scene);
    rig.scale.setScalar(CANNIBAL_ARCHETYPES[agent.archetype].scale);
    this.disposables.push(...dressRig(rig, agent.archetype));

    const mixer = new AnimationMixer(rig);
    const actions = new Map<string, AnimationAction>();
    const idle = this.rigTemplate.animations.find((c) => c.name.toLowerCase() === 'player_idle');
    const attack = idle ? createAttackClip(rig, idle) : null;
    for (const clip of [...this.rigTemplate.animations, ...(attack ? [attack] : [])]) {
      const key = clip.name.toLowerCase();
      const action = mixer.clipAction(clip);
      const once = key === 'cannibal_attack' || key === 'player_stumble' || key.startsWith('player_fall');
      action.setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
      action.clampWhenFinished = once;
      actions.set(key, action);
    }
    this.disposables.push(...addGear(rig, agent.archetype));
    agent.group.add(rig);
    if (agent.archetype === 'fire_carrier') {
      const glow = new PointLight(0xff7a1e, 2.4, 9, 1.6);
      glow.position.set(-0.4, 1.7, 0.2);
      agent.group.add(glow);
    }
    agent.mixer = mixer;
    agent.actions = actions;
    this.syncAgentAnimation(agent);
    mixer.update(0.3); // Never show the bind pose, even for the dead.
  }

  private play(agent: CannibalAgent, clip: string, fade = 0.2): void {
    if (!agent.actions || clip === agent.currentClip) return;
    const next = agent.actions.get(clip) ?? agent.actions.get('player_idle');
    if (!next) return;
    const prev = agent.currentClip ? agent.actions.get(agent.currentClip) : undefined;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (prev && prev !== next) prev.fadeOut(fade);
    agent.currentClip = clip;
  }

  private syncAgentAnimation(agent: CannibalAgent): void {
    const { brain } = agent;
    if (agent.reaction > 0 && brain.state !== 'dead') return;
    const still = (brain.state === 'patrol' && brain.pause > 0) || (brain.state === 'search' && brain.stateTime % 3.5 <= 1.6);
    const clip = still ? (brain.state === 'patrol' ? 'player_idle' : STATE_CLIPS.search) : STATE_CLIPS[brain.state];
    this.play(agent, clip);
  }

  spawnPatrolGroup(center: Vector3, archetypes: CannibalArchetype[], playerPos: Vector3): void {
    // Never spawn beside the player: push the group out past them instead.
    if (center.distanceTo(playerPos) < 35) {
      const dx = center.x - playerPos.x || 1;
      const dz = center.z - playerPos.z || 1;
      const len = Math.hypot(dx, dz);
      center = new Vector3(playerPos.x + (dx / len) * 45, center.y, playerPos.z + (dz / len) * 45);
    }
    const patrol: Point[] = [
      { x: center.x - 11, z: center.z - 9 },
      { x: center.x + 11, z: center.z - 8 },
      { x: center.x + 9, z: center.z + 11 },
      { x: center.x - 9, z: center.z + 9 },
    ];
    archetypes.forEach((arch, idx) => {
      const angle = (idx / Math.max(1, archetypes.length)) * Math.PI * 2;
      const at = { x: center.x + Math.cos(angle) * 4, z: center.z + Math.sin(angle) * 4 };
      const id = `${arch}_${this.agents.length}`;
      const route = patrol.map((_, i) => patrol[(i + idx) % patrol.length]);
      const group = new Group();
      group.position.set(at.x, sampleIslandTerrain(at.x, at.z).height, at.z);
      this.scene.add(group);
      const agent: CannibalAgent = {
        id, archetype: arch, group,
        brain: createBrain(id, arch, at, route, center),
        reaction: 0, blockedFor: 0, detour: 0, fallen: 0,
      };
      this.agents.push(agent);
      this.attachHumanoidRig(agent);
    });
  }

  /** A sound at `sourcePos` that carries `radius` metres. */
  notifySound(sourcePos: Vector3, radius = 24): number {
    let heard = 0;
    for (const agent of this.agents) if (hear(agent.brain, sourcePos, radius)) heard++;
    return heard;
  }

  alertNearby(callerId: string, at: Point): number {
    const caller = this.agents.find((a) => a.id === callerId);
    return caller ? alertAllies(caller.brain, this.agents.map((a) => a.brain), at) : 0;
  }

  damageAgent(agentId: string, amount: number, from?: Point): boolean {
    const agent = this.agents.find((a) => a.id === agentId);
    if (!agent || agent.brain.state === 'dead') return false;
    const killed = damageBrain(agent.brain, amount, from ?? agent.brain, this.agents.map((a) => a.brain));
    if (killed) {
      this.play(agent, STATE_CLIPS.dead, 0.1);
    } else {
      agent.currentClip = undefined;
      agent.mixer?.stopAllAction();
      this.play(agent, 'player_stumble', 0.05);
      agent.reaction = 0.55;
    }
    return killed;
  }

  /** The living cannibal the player's swing reaches, if any. */
  agentInFront(pos: Vector3, yaw: number, reach = 2.7): CannibalAgent | null {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    let best: CannibalAgent | null = null;
    let bestDist = reach;
    for (const a of this.agents) {
      if (a.brain.state === 'dead') continue;
      const dx = a.brain.x - pos.x;
      const dz = a.brain.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist && (dx * fx + dz * fz) / (d || 1) > 0.7) {
        best = a;
        bestDist = d;
      }
    }
    return best;
  }

  /** Marks cannibals killed in an earlier session. */
  restoreDead(ids: string[]): void {
    for (const agent of this.agents) {
      if (!ids.includes(agent.id)) continue;
      agent.brain.health = 0;
      setState(agent.brain, 'dead');
      agent.fallen = 1;
    }
  }

  /** Sends everyone back to their rounds, e.g. after the player wakes elsewhere. */
  calm(): void {
    for (const { brain } of this.agents) {
      brain.awareness = 0;
      setState(brain, 'patrol');
    }
  }

  /** Keeps the player from walking through the living. */
  pushOut(player: Vector3, clearance = 0.75): void {
    for (const { brain } of this.agents) {
      if (brain.state === 'dead') continue;
      const dx = player.x - brain.x;
      const dz = player.z - brain.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < clearance) {
        player.x += (dx / d) * (clearance - d);
        player.z += (dz / d) * (clearance - d);
      }
    }
  }

  /** The most alarming state among the living, for the HUD. */
  get threat(): CannibalAIState {
    const order: CannibalAIState[] = ['attack', 'chase', 'hold', 'investigate', 'search', 'retreat', 'patrol'];
    return order.find((s) => this.agents.some((a) => a.brain.state === s)) ?? 'patrol';
  }

  private lineOfSight = (from: Point, to: Point): boolean => {
    const ay = sampleIslandTerrain(from.x, from.z).height + 1.55;
    const by = sampleIslandTerrain(to.x, to.z).height + 1.55;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 2);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const ground = sampleIslandTerrain(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t).height;
      if (ground > ay + (by - ay) * t) return false;
    }
    return !this.physics?.segmentBlocked(new Vector3(from.x, ay, from.z), new Vector3(to.x, by, to.z));
  };

  update(
    dt: number,
    playerPos: Vector3,
    isNight: boolean,
    fires: Point[],
    onAttackPlayer: (dmg: number) => void,
    playerAlive = true,
  ): void {
    const t0 = performance.now();
    const brains = this.agents.map((a) => a.brain);
    const world = {
      player: { x: playerPos.x, z: playerPos.z, alive: playerAlive },
      fires,
      night: isNight,
      lineOfSight: this.lineOfSight,
      others: brains,
    };
    for (const agent of this.agents) {
      const { brain, group } = agent;
      // Far-off cannibals are neither drawn nor thought about.
      const range = Math.hypot(brain.x - playerPos.x, brain.z - playerPos.z);
      group.visible = range < 90;
      if (range > 140) continue;

      const wasSwinging = brain.swing >= 0;
      const intent = stepBrain(brain, world, dt);
      if (intent.damage > 0) onAttackPlayer(intent.damage);
      if (!wasSwinging && brain.swing >= 0) {
        agent.currentClip = undefined;
        agent.mixer?.stopAllAction();
        this.play(agent, 'cannibal_attack', 0.05);
        agent.reaction = 0.9;
      }
      this.move(agent, intent.moveTo, intent.speed, dt, playerPos);
      if (intent.face && !intent.moveTo) this.turn(brain, intent.face.x - brain.x, intent.face.z - brain.z, dt);

      group.position.set(brain.x, sampleIslandTerrain(brain.x, brain.z).height, brain.z);
      if (brain.state === 'dead') agent.fallen = Math.min(1, agent.fallen + dt / 0.7);
      group.rotation.set((-Math.PI / 2) * agent.fallen * agent.fallen, brain.heading, 0, 'YXZ');
      group.position.y += 0.16 * agent.fallen;
      agent.reaction = Math.max(0, agent.reaction - dt);
      this.syncAgentAnimation(agent);
      if (group.visible && agent.mixer && agent.fallen < 1) {
        const rate = agent.currentClip ? CLIP_SPEED[agent.currentClip] : undefined;
        if (rate && intent.speed > 0) agent.actions?.get(agent.currentClip!)?.setEffectiveTimeScale(intent.speed / rate);
        agent.mixer.update(dt);
      }
    }
    this.lastUpdateMs = performance.now() - t0;
  }

  private turn(brain: Brain, dx: number, dz: number, dt: number): void {
    let delta = Math.atan2(dx, dz) - brain.heading;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    brain.heading += delta * Math.min(1, dt * 8);
  }

  private move(agent: CannibalAgent, target: Point | null, speed: number, dt: number, player: Vector3): void {
    const { brain } = agent;
    if (!target || speed <= 0) return;
    let dx = target.x - brain.x;
    let dz = target.z - brain.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    dx /= len;
    dz /= len;
    // Walk around whatever has been stopping progress.
    if (agent.detour > 0) {
      agent.detour -= dt;
      [dx, dz] = [-dz * 0.95 + dx * 0.3, dx * 0.95 + dz * 0.3];
    }
    this.turn(brain, dx, dz, dt);
    const step = Math.min(len, speed * dt);
    const p = new Vector3(brain.x + dx * step, 0, brain.z + dz * step);
    const feet = sampleIslandTerrain(p.x, p.z).height;
    this.physics?.resolveHorizontalPushout(p, 0.4, feet, feet + 1.8);
    // Bodies do not pass through each other or the player.
    const bodies: Point[] = [player, ...this.agents.filter((a) => a !== agent && a.brain.state !== 'dead').map((a) => a.brain)];
    for (const o of bodies) {
      const ox = p.x - o.x;
      const oz = p.z - o.z;
      const d = Math.hypot(ox, oz);
      if (d > 0.001 && d < 0.8) {
        p.x += (ox / d) * (0.8 - d);
        p.z += (oz / d) * (0.8 - d);
      }
    }
    const moved = Math.hypot(p.x - brain.x, p.z - brain.z);
    agent.blockedFor = moved < step * 0.35 ? agent.blockedFor + dt : Math.max(0, agent.blockedFor - dt);
    if (agent.blockedFor > 0.5) {
      agent.detour = 1.1;
      agent.blockedFor = 0;
    }
    brain.x = p.x;
    brain.z = p.z;
  }

  dispose(): void {
    for (const a of this.agents) {
      a.mixer?.stopAllAction();
      this.scene.remove(a.group);
    }
    this.agents.length = 0;
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
