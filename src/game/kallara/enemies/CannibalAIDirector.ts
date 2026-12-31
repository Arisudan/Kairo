import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  CylinderGeometry,
  Group,
  LoopOnce,
  LoopRepeat,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { realHeightScale } from '../player/rigScale.ts';
import { addGear, createAttackClip, LOOKS } from './cannibalModel.ts';
import type { KallaraPhysics } from '../physics/KallaraPhysics.ts';
import { sampleIslandTerrain } from '../world/KallaraIslandMap.ts';

export type CannibalArchetype = 'scout' | 'hunter' | 'warrior' | 'leader' | 'fire_carrier';
export type CannibalAIState = 'patrol' | 'investigate' | 'search' | 'chase' | 'attack' | 'retreat' | 'dead';

export interface ArchetypeSpec {
  speed: number;
  maxHealth: number;
  damage: number;
  sightRange: number;
  hearingRange: number;
  scale: number;
  color: number;
}

export const CANNIBAL_ARCHETYPES: Record<CannibalArchetype, ArchetypeSpec> = {
  scout: { speed: 4.8, maxHealth: 60, damage: 10, sightRange: 26, hearingRange: 22, scale: 0.92, color: 0x3b312c },
  hunter: { speed: 4.4, maxHealth: 85, damage: 15, sightRange: 22, hearingRange: 26, scale: 1.0, color: 0x2f2622 },
  warrior: { speed: 3.9, maxHealth: 130, damage: 22, sightRange: 19, hearingRange: 18, scale: 1.12, color: 0x45241e },
  leader: { speed: 4.2, maxHealth: 160, damage: 26, sightRange: 24, hearingRange: 24, scale: 1.18, color: 0x541f18 },
  fire_carrier: { speed: 3.8, maxHealth: 95, damage: 18, sightRange: 20, hearingRange: 18, scale: 1.02, color: 0x4a2e1b },
};

const CLIPS: Record<CannibalAIState, string> = {
  patrol: 'player_walk',
  investigate: 'player_fastwalk',
  search: 'player_lookaround',
  chase: 'player_run',
  attack: 'cannibal_attack',
  retreat: 'player_sprint',
  dead: 'player_fallforward',
};

const ASH_SKIN = 0x9db0a6;
const BODY_RADIUS = 0.35;
const ATTACK_RANGE = 1.9;
const ATTACK_WINDUP = 0.4;
const ATTACK_INTERVAL = 1.4;
const FIRE_FEAR_RADIUS = 4.5;
/** Inhabitants wade but do not swim. */
const MIN_GROUND = -0.4;
/** Beyond this from the player an inhabitant is neither drawn nor simulated. */
const ACTIVE_RANGE = 140;

export interface CannibalAgent {
  id: string;
  archetype: CannibalArchetype;
  group: Group;
  state: CannibalAIState;
  health: number;
  home: Vector3;
  patrolPoints: Vector3[];
  patrolIdx: number;
  targetPos: Vector3;
  fleeFrom: Vector3;
  stateTimer: number;
  attackCooldown: number;
  windup: number;
  seesPlayer: boolean;
  sightTimer: number;
  detour: number;
  detourSide: 1 | -1;
  mixer?: AnimationMixer;
  actions?: Map<string, AnimationAction>;
  currentClip?: string;
}

const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

export class CannibalAIDirector {
  readonly agents: CannibalAgent[] = [];
  lastUpdateMs = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private rigTemplate: { scene: Object3D; animations: AnimationClip[]; scale: number } | null = null;
  private disposed = false;

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
    rigUrl: string | null = '/Kairo/models/characters/male.glb',
  ) {
    if (!rigUrl) return;
    new GLTFLoader()
      .loadAsync(rigUrl)
      .then((gltf) => {
        if (this.disposed) return;
        const animations = [...gltf.animations];
        const idle = animations.find((c) => c.name.toLowerCase() === 'player_idle');
        const attack = idle && createAttackClip(gltf.scene, idle);
        if (attack) animations.push(attack);
        this.rigTemplate = { scene: gltf.scene, animations, scale: realHeightScale(gltf.scene) };
        for (const agent of this.agents) this.attachHumanoidRig(agent);
      })
      .catch((err) => console.error('Kallara: the inhabitant model failed to load', err));
  }

  private attachHumanoidRig(agent: CannibalAgent): void {
    if (!this.rigTemplate || agent.mixer) return;
    const spec = CANNIBAL_ARCHETYPES[agent.archetype];
    const rig = cloneSkeleton(this.rigTemplate.scene);
    rig.scale.setScalar(spec.scale * this.rigTemplate.scale);
    const tinted = new Map<Material, Material>();
    rig.traverse((obj) => {
      const m = obj as Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const tint = (src: Material): Material => {
        if (/backpack/i.test(src.name)) m.visible = false;
        let mat = tinted.get(src);
        if (!mat) {
          tinted.set(src, (mat = this.weather(src, agent.archetype)));
          this.disposables.push(mat);
        }
        return mat;
      };
      m.material = Array.isArray(m.material) ? m.material.map(tint) : tint(m.material);
    });
    // Gear is fitted while the rig is still unrotated, so it sits upright on every archetype.
    this.disposables.push(...addGear(rig, agent.archetype));
    agent.group.clear();
    agent.group.add(rig);

    const mixer = new AnimationMixer(rig);
    const actions = new Map<string, AnimationAction>();
    for (const clip of this.rigTemplate.animations) {
      const key = clip.name.toLowerCase();
      const action = mixer.clipAction(clip);
      const once = key === CLIPS.dead || key === CLIPS.attack;
      action.setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
      action.clampWhenFinished = once;
      actions.set(key, action);
    }
    agent.mixer = mixer;
    agent.actions = actions;
    this.syncAgentAnimation(agent);
  }

  /**
   * Replaces the city outfit colours with hide tones, and the skin with one ash-grey, cursed pallor for
   * everyone, so that the inhabitants read as supernatural and not as any real people.
   */
  private weather(src: Material, archetype: CannibalArchetype): Material {
    const look = LOOKS[archetype];
    const mat = src.clone() as MeshStandardMaterial;
    if (!mat.color) return mat;
    if (/skin/i.test(src.name)) {
      mat.map = null;
      mat.color.setHex(ASH_SKIN);
      mat.roughness = 1;
    }
    else if (/jacket|pants|belt|shoe/i.test(src.name)) {
      mat.map = null;
      mat.color.setHex(/jacket/i.test(src.name) ? look.hide : look.leg);
      mat.roughness = 0.95;
    }
    return mat;
  }

  private syncAgentAnimation(agent: CannibalAgent): void {
    if (!agent.actions) return;
    const target = CLIPS[agent.state];
    if (target === agent.currentClip) return;
    const next = agent.actions.get(target) ?? agent.actions.get('player_idle');
    const prev = agent.currentClip ? agent.actions.get(agent.currentClip) : undefined;
    if (!next) return;
    next.reset().fadeIn(0.18).play();
    if (prev && prev !== next) prev.fadeOut(0.18);
    agent.currentClip = target;
  }

  spawnPatrolGroup(center: Vector3, archetypes: CannibalArchetype[], playerPos: Vector3): void {
    if (flat(center, playerPos) < 35) return; // Never spawn beside player
    archetypes.forEach((arch, idx) => {
      const spec = CANNIBAL_ARCHETYPES[arch];
      const group = new Group();
      const bodyGeo = new CylinderGeometry(0.22 * spec.scale, 0.26 * spec.scale, 1.35 * spec.scale, 8);
      const bodyMat = new MeshStandardMaterial({ color: spec.color, roughness: 0.88 });
      const body = new Mesh(bodyGeo, bodyMat);
      body.position.y = 0.85 * spec.scale;
      const headGeo = new SphereGeometry(0.19 * spec.scale, 8, 8);
      const head = new Mesh(headGeo, bodyMat);
      head.position.y = 1.7 * spec.scale;
      group.add(body, head);
      this.disposables.push(bodyGeo, bodyMat, headGeo);

      const angle = (idx / Math.max(1, archetypes.length)) * Math.PI * 2;
      group.position.set(center.x + Math.cos(angle) * 4, 0, center.z + Math.sin(angle) * 4);
      group.position.y = sampleIslandTerrain(group.position.x, group.position.z).height;
      this.scene.add(group);

      const patrolPoints = [
        [-14, -12],
        [14, -10],
        [12, 14],
        [-12, 12],
      ]
        .map(([dx, dz]) => new Vector3(center.x + dx, 0, center.z + dz))
        .filter((p) => sampleIslandTerrain(p.x, p.z).height > MIN_GROUND);
      if (patrolPoints.length === 0) patrolPoints.push(center.clone());

      const agent: CannibalAgent = {
        id: `${arch}_${this.agents.length}`,
        archetype: arch,
        group,
        state: 'patrol',
        health: spec.maxHealth,
        home: center.clone(),
        patrolPoints,
        patrolIdx: idx % patrolPoints.length,
        targetPos: center.clone(),
        fleeFrom: new Vector3(),
        stateTimer: 0,
        attackCooldown: 0,
        windup: 0,
        seesPlayer: false,
        sightTimer: idx * 0.07,
        detour: 0,
        detourSide: idx % 2 === 0 ? 1 : -1,
      };
      this.agents.push(agent);
      this.attachHumanoidRig(agent);
    });
  }

  private setState(agent: CannibalAgent, state: CannibalAIState): void {
    agent.state = state;
    agent.stateTimer = 0;
    agent.windup = 0;
  }

  /** Lets inhabitants hear chopping, sprinting and hammering. Each is limited by its own hearing range. */
  notifySound(sourcePos: Vector3, radius = 24): void {
    for (const agent of this.agents) {
      if (agent.state !== 'patrol' && agent.state !== 'investigate' && agent.state !== 'search') continue;
      if (flat(agent.group.position, sourcePos) > Math.min(radius, CANNIBAL_ARCHETYPES[agent.archetype].hearingRange)) continue;
      agent.targetPos.copy(sourcePos);
      this.setState(agent, 'investigate');
    }
  }

  /** Nearest living inhabitant within `reach` and roughly in front of the player. */
  getMeleeTarget(pos: Vector3, yaw: number, reach = 2.4): CannibalAgent | null {
    let best: CannibalAgent | null = null;
    let bestDist = reach;
    for (const a of this.agents) {
      if (a.state === 'dead') continue;
      const dx = a.group.position.x - pos.x;
      const dz = a.group.position.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist && (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / Math.max(d, 1e-3) > 0.7) {
        best = a;
        bestDist = d;
      }
    }
    return best;
  }

  damageAgent(agentId: string, amount: number, from?: Vector3): boolean {
    const agent = this.agents.find((a) => a.id === agentId);
    if (!agent || agent.state === 'dead') return false;
    agent.health = Math.max(0, agent.health - amount);
    if (from) agent.fleeFrom.copy(from);
    if (agent.health === 0) {
      this.setState(agent, 'dead');
      if (!agent.mixer) agent.group.rotation.x = Math.PI / 2;
      return true;
    }
    if (agent.health <= CANNIBAL_ARCHETYPES[agent.archetype].maxHealth * 0.35) this.setState(agent, 'retreat');
    else if (agent.state !== 'chase' && agent.state !== 'attack') {
      if (from) agent.targetPos.copy(from);
      this.setState(agent, 'chase');
    }
    return false;
  }

  /** State of the closest living inhabitant, for the HUD. */
  nearestState(pos: Vector3, range = 60): CannibalAIState | 'none' {
    let state: CannibalAIState | 'none' = 'none';
    let best = range;
    for (const a of this.agents) {
      const d = flat(a.group.position, pos);
      if (a.state !== 'dead' && d < best) {
        best = d;
        state = a.state;
      }
    }
    return state;
  }

  get isHunting(): boolean {
    return this.agents.some((a) => a.state === 'chase' || a.state === 'attack');
  }

  /**
   * @param playerPos  the player's eye position
   * @param playerAlive  a dead player is no longer hunted
   */
  update(
    dt: number,
    playerPos: Vector3,
    isNight: boolean,
    litFires: Vector3[],
    onAttackPlayer: (dmg: number) => void,
    playerAlive = true,
  ): void {
    const t0 = performance.now();
    const nightMult = isNight ? 1.25 : 1.0;
    for (const agent of this.agents) {
      const pos = agent.group.position;
      agent.group.visible = flat(pos, playerPos) < ACTIVE_RANGE;
      if (!agent.group.visible) continue;
      agent.stateTimer += dt;
      if (agent.state !== 'dead') this.think(agent, pos, dt, playerPos, nightMult, litFires, onAttackPlayer, playerAlive);
      this.syncAgentAnimation(agent);
      agent.mixer?.update(dt);
    }
    this.lastUpdateMs = performance.now() - t0;
  }

  private think(
    agent: CannibalAgent,
    pos: Vector3,
    dt: number,
    playerPos: Vector3,
    nightMult: number,
    litFires: Vector3[],
    onAttackPlayer: (dmg: number) => void,
    playerAlive: boolean,
  ): void {
    const spec = CANNIBAL_ARCHETYPES[agent.archetype];
    agent.attackCooldown = Math.max(0, agent.attackCooldown - dt);
    const dist = flat(pos, playerPos);

    // Sight needs a clear line: trunks, walls and huts hide the player.
    agent.sightTimer -= dt;
    if (agent.sightTimer <= 0) {
      agent.sightTimer = 0.2;
      agent.seesPlayer =
        playerAlive &&
        dist <= spec.sightRange * nightMult &&
        !this.physics.segmentBlocked(pos.x, pos.z, playerPos.x, playerPos.z, pos.y + 1.6);
    }

    // Between checks, a player who left range (for example by respawning) is lost at once.
    if (!playerAlive || dist > spec.sightRange * nightMult) agent.seesPlayer = false;

    if (agent.state !== 'retreat' && agent.archetype !== 'fire_carrier') {
      const fire = litFires.find((f) => flat(pos, f) < FIRE_FEAR_RADIUS);
      if (fire) {
        agent.fleeFrom.copy(fire);
        this.setState(agent, 'retreat');
      }
    }

    if (agent.seesPlayer && (agent.state === 'patrol' || agent.state === 'investigate' || agent.state === 'search')) {
      agent.targetPos.copy(playerPos);
      this.setState(agent, 'chase');
      this.alertNearby(agent, playerPos, 28);
    }

    switch (agent.state) {
      case 'patrol': {
        const wp = agent.patrolPoints[agent.patrolIdx];
        this.moveToward(agent, wp, spec.speed * 0.35, dt);
        if (flat(pos, wp) < 1.5 || agent.stateTimer > 40) {
          agent.patrolIdx = (agent.patrolIdx + 1) % agent.patrolPoints.length;
          agent.stateTimer = 0;
        }
        break;
      }
      case 'investigate':
        this.moveToward(agent, agent.targetPos, spec.speed * 0.6, dt);
        if (flat(pos, agent.targetPos) < 2 || agent.stateTimer > 14) this.setState(agent, 'search');
        break;
      case 'search':
        agent.group.rotation.y += Math.sin(agent.stateTimer * 1.6) * dt * 1.2;
        if (agent.stateTimer > 6) this.setState(agent, 'patrol');
        break;
      case 'chase':
        if (!playerAlive) {
          this.setState(agent, 'search');
          break;
        }
        // Out of sight, run to where the player was last seen, then look around.
        if (agent.seesPlayer) {
          agent.targetPos.copy(playerPos);
          agent.stateTimer = 0;
        }
        if (dist > ATTACK_RANGE * 0.85) this.moveToward(agent, agent.targetPos, spec.speed * nightMult, dt);
        if (agent.seesPlayer && dist <= ATTACK_RANGE) this.setState(agent, 'attack');
        else if (!agent.seesPlayer && (flat(pos, agent.targetPos) < 1.5 || agent.stateTimer > 8)) this.setState(agent, 'search');
        break;
      case 'attack':
        agent.group.rotation.y = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        if (!playerAlive) this.setState(agent, 'search');
        else if (agent.windup > 0) {
          agent.windup -= dt;
          // The blow only lands if the player is still in reach.
          if (agent.windup <= 0) {
            agent.windup = 0;
            agent.attackCooldown = ATTACK_INTERVAL;
            if (dist <= ATTACK_RANGE + 0.3 && agent.seesPlayer) onAttackPlayer(spec.damage);
          }
        } else if (dist > ATTACK_RANGE + 0.4 || !agent.seesPlayer) this.setState(agent, 'chase');
        else if (agent.attackCooldown <= 0) {
          agent.windup = ATTACK_WINDUP;
          agent.actions?.get(CLIPS.attack)?.reset().play();
        }
        break;
      case 'retreat': {
        const away = pos.clone().sub(agent.fleeFrom).setY(0);
        if (away.lengthSq() < 0.01) away.set(1, 0, 0);
        this.moveToward(agent, away.normalize().multiplyScalar(12).add(pos), spec.speed * 1.1, dt);
        if (agent.stateTimer > 6) {
          agent.health = Math.max(agent.health, spec.maxHealth * 0.5);
          this.setState(agent, 'patrol');
        }
        break;
      }
    }
  }

  private alertNearby(origin: CannibalAgent, playerPos: Vector3, radius: number): void {
    for (const other of this.agents) {
      if (other === origin || (other.state !== 'patrol' && other.state !== 'search')) continue;
      if (flat(other.group.position, origin.group.position) > radius) continue;
      other.targetPos.copy(playerPos);
      this.setState(other, 'investigate');
    }
  }

  private moveToward(agent: CannibalAgent, target: Vector3, speed: number, dt: number): void {
    const pos = agent.group.position;
    const len = Math.hypot(target.x - pos.x, target.z - pos.z);
    if (len < 0.05) return;
    let dx = (target.x - pos.x) / len;
    let dz = (target.z - pos.z) / len;
    if (agent.detour > 0) {
      // Slide along whatever is in the way.
      agent.detour -= dt;
      const c = 0.25;
      const s = agent.detourSide * 0.97;
      [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    }
    const step = Math.min(len, speed * dt);
    const ox = pos.x;
    const oz = pos.z;
    pos.x += dx * step;
    pos.z += dz * step;
    this.physics.resolveHorizontalPushout(pos, BODY_RADIUS, pos.y + 0.3, pos.y + 1.7);
    for (const other of this.agents) {
      if (other === agent || other.state === 'dead') continue;
      const gap = flat(pos, other.group.position);
      if (gap < BODY_RADIUS * 2 && gap > 1e-3) {
        const push = (BODY_RADIUS * 2 - gap) / gap / 2;
        pos.x += (pos.x - other.group.position.x) * push;
        pos.z += (pos.z - other.group.position.z) * push;
      }
    }
    if (sampleIslandTerrain(pos.x, pos.z).height < MIN_GROUND) pos.set(ox, pos.y, oz);

    const progress = (pos.x - ox) * dx + (pos.z - oz) * dz;
    if (progress < step * 0.4) {
      if (agent.detour > 0) agent.detourSide = agent.detourSide === 1 ? -1 : 1;
      agent.detour = 0.7;
    }
    pos.y = sampleIslandTerrain(pos.x, pos.z).height;
    agent.group.rotation.y = Math.atan2(dx, dz);
  }

  dispose(): void {
    this.disposed = true;
    for (const a of this.agents) {
      a.mixer?.stopAllAction();
      this.scene.remove(a.group);
    }
    this.agents.length = 0;
    this.rigTemplate?.scene.traverse((obj) => {
      const m = obj as Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
    });
    this.rigTemplate = null;
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
