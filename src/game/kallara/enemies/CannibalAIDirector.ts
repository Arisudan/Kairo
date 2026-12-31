import {
  AnimationAction,
  AnimationMixer,
  BoxGeometry,
  CylinderGeometry,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';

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

export interface CannibalAgent {
  id: string;
  archetype: CannibalArchetype;
  group: Group;
  state: CannibalAIState;
  health: number;
  patrolPoints: Vector3[];
  patrolIdx: number;
  targetPos: Vector3;
  stateTimer: number;
  attackCooldown: number;
  mixer?: AnimationMixer;
  actions?: Map<string, AnimationAction>;
  currentClip?: string;
}

export class CannibalAIDirector {
  readonly agents: CannibalAgent[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private rigTemplate: { scene: Object3D; animations: import('three').AnimationClip[] } | null = null;

  constructor(private readonly scene: Scene) {
    const loader = new GLTFLoader();
    loader
      .loadAsync('/Kairo/models/characters/male.glb')
      .then((gltf) => {
        this.rigTemplate = { scene: gltf.scene, animations: gltf.animations };
        for (const agent of this.agents) {
          this.attachHumanoidRig(agent);
        }
      })
      .catch(() => {
        // Keep fallback geometry if GLB fails
      });
  }

  private attachHumanoidRig(agent: CannibalAgent): void {
    if (!this.rigTemplate || agent.mixer) return;
    const spec = CANNIBAL_ARCHETYPES[agent.archetype];
    const rig = cloneSkeleton(this.rigTemplate.scene);
    rig.scale.setScalar(spec.scale);
    rig.traverse((obj) => {
      if ((obj as Mesh).isMesh) {
        const m = obj as Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    // Replace primitive body/head children (keep any torch/weapon props)
    const toRemove = agent.group.children.filter((c) => c.name !== 'archetype_prop');
    for (const c of toRemove) agent.group.remove(c);
    agent.group.add(rig);

    const mixer = new AnimationMixer(rig);
    const actions = new Map<string, AnimationAction>();
    for (const clip of this.rigTemplate.animations) {
      const key = clip.name.toLowerCase();
      const action = mixer.clipAction(clip);
      if (key === 'player_fallforward') {
        action.setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(LoopRepeat, Infinity);
      }
      actions.set(key, action);
    }
    agent.mixer = mixer;
    agent.actions = actions;
    this.syncAgentAnimation(agent);
  }

  private syncAgentAnimation(agent: CannibalAgent): void {
    if (!agent.mixer || !agent.actions) return;
    const clipMap: Record<CannibalAIState, string> = {
      patrol: 'player_walk',
      investigate: 'player_fastwalk',
      search: 'player_lookaround',
      chase: 'player_run',
      attack: 'player_interact',
      retreat: 'player_sprint',
      dead: 'player_fallforward',
    };
    const target = clipMap[agent.state] ?? 'player_idle';
    if (target === agent.currentClip) return;
    const next = agent.actions.get(target) ?? agent.actions.get('player_idle');
    const prev = agent.currentClip ? agent.actions.get(agent.currentClip) : undefined;
    if (!next) return;
    next.reset().fadeIn(0.18).play();
    if (prev && prev !== next) prev.fadeOut(0.18);
    agent.currentClip = target;
  }

  spawnPatrolGroup(center: Vector3, archetypes: CannibalArchetype[], playerPos: Vector3): void {
    if (center.distanceTo(playerPos) < 35) return; // Never spawn beside player
    archetypes.forEach((arch, idx) => {
      const spec = CANNIBAL_ARCHETYPES[arch];
      const group = new Group();
      const bodyGeo = new CylinderGeometry(0.22 * spec.scale, 0.26 * spec.scale, 1.35 * spec.scale, 8);
      const bodyMat = new MeshStandardMaterial({ color: spec.color, roughness: 0.88 });
      const body = new Mesh(bodyGeo, bodyMat);
      body.position.y = 0.85 * spec.scale;
      body.castShadow = true;

      const headGeo = new SphereGeometry(0.19 * spec.scale, 8, 8);
      const head = new Mesh(headGeo, bodyMat);
      head.position.y = 1.7 * spec.scale;
      group.add(body, head);
      this.disposables.push(bodyGeo, bodyMat, headGeo);

      if (arch === 'fire_carrier') {
        const torchGeo = new BoxGeometry(0.08, 0.45, 0.08);
        const torchMat = new MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff4500, emissiveIntensity: 1.6 });
        const torch = new Mesh(torchGeo, torchMat);
        torch.name = 'archetype_prop';
        torch.position.set(0.32, 1.2, 0.25);
        group.add(torch);
        this.disposables.push(torchGeo, torchMat);
      }

      const angle = (idx / Math.max(1, archetypes.length)) * Math.PI * 2;
      const sx = center.x + Math.cos(angle) * 4;
      const sz = center.z + Math.sin(angle) * 4;
      const sy = sampleIslandTerrain(sx, sz).height;
      group.position.set(sx, sy, sz);
      this.scene.add(group);

      const patrolPoints = [
        new Vector3(center.x - 14, 0, center.z - 12),
        new Vector3(center.x + 14, 0, center.z - 10),
        new Vector3(center.x + 12, 0, center.z + 14),
        new Vector3(center.x - 12, 0, center.z + 12),
      ];

      const agent: CannibalAgent = {
        id: `${arch}_${this.agents.length}`,
        archetype: arch,
        group,
        state: 'patrol',
        health: spec.maxHealth,
        patrolPoints,
        patrolIdx: idx % patrolPoints.length,
        targetPos: patrolPoints[idx % patrolPoints.length].clone(),
        stateTimer: 0,
        attackCooldown: 0,
      };
      this.agents.push(agent);
      this.attachHumanoidRig(agent);
    });
  }

  notifySound(sourcePos: Vector3, radius = 24): void {
    for (const agent of this.agents) {
      if (agent.state === 'dead' || agent.state === 'chase' || agent.state === 'attack') continue;
      const spec = CANNIBAL_ARCHETYPES[agent.archetype];
      if (agent.group.position.distanceTo(sourcePos) <= Math.min(radius, spec.hearingRange)) {
        agent.state = 'investigate';
        agent.targetPos.copy(sourcePos);
        agent.stateTimer = 0;
      }
    }
  }

  damageAgent(agentId: string, amount: number): boolean {
    const agent = this.agents.find((a) => a.id === agentId);
    if (!agent || agent.state === 'dead') return false;
    agent.health = Math.max(0, agent.health - amount);
    if (agent.health === 0) {
      agent.state = 'dead';
      agent.group.rotation.x = Math.PI / 2;
      return true;
    }
    if (agent.health < CANNIBAL_ARCHETYPES[agent.archetype].maxHealth * 0.25) {
      agent.state = 'retreat';
      agent.stateTimer = 0;
    }
    return false;
  }

  update(dt: number, playerPos: Vector3, isNight: boolean, campfirePos: Vector3, campfireLit: boolean, onAttackPlayer: (dmg: number) => void): void {
    const nightMult = isNight ? 1.25 : 1.0;
    for (const agent of this.agents) {
      agent.mixer?.update(dt);
      this.syncAgentAnimation(agent);
      if (agent.state === 'dead') continue;
      const spec = CANNIBAL_ARCHETYPES[agent.archetype];
      agent.stateTimer += dt;
      agent.attackCooldown = Math.max(0, agent.attackCooldown - dt);

      const distToPlayer = agent.group.position.distanceTo(playerPos);
      const distToFire = agent.group.position.distanceTo(campfirePos);

      if (campfireLit && distToFire < 4.5 && agent.archetype !== 'fire_carrier' && agent.state !== 'retreat') {
        agent.state = 'retreat';
        agent.stateTimer = 0;
      }

      if (agent.state === 'patrol' || agent.state === 'investigate' || agent.state === 'search') {
        if (distToPlayer <= spec.sightRange * nightMult) {
          agent.state = 'chase';
          agent.targetPos.copy(playerPos);
          agent.stateTimer = 0;
          // Group coordination: alert nearby allies
          this.alertNearby(agent.group.position, playerPos, 28);
        }
      }

      switch (agent.state) {
        case 'patrol': {
          const wp = agent.patrolPoints[agent.patrolIdx];
          this.moveToward(agent, wp, spec.speed * 0.55, dt);
          if (Math.hypot(agent.group.position.x - wp.x, agent.group.position.z - wp.z) < 1.5) {
            agent.patrolIdx = (agent.patrolIdx + 1) % agent.patrolPoints.length;
          }
          break;
        }
        case 'investigate': {
          this.moveToward(agent, agent.targetPos, spec.speed * 0.72, dt);
          if (Math.hypot(agent.group.position.x - agent.targetPos.x, agent.group.position.z - agent.targetPos.z) < 2.0 || agent.stateTimer > 8) {
            agent.state = 'search';
            agent.stateTimer = 0;
          }
          break;
        }
        case 'search': {
          agent.group.rotation.y += dt * 1.4;
          if (agent.stateTimer > 5) {
            agent.state = 'patrol';
            agent.stateTimer = 0;
          }
          break;
        }
        case 'chase': {
          agent.targetPos.copy(playerPos);
          this.moveToward(agent, playerPos, spec.speed * nightMult, dt);
          if (distToPlayer <= 2.1) {
            agent.state = 'attack';
            agent.stateTimer = 0;
          } else if (distToPlayer > spec.sightRange * 1.6) {
            agent.state = 'search';
            agent.stateTimer = 0;
          }
          break;
        }
        case 'attack': {
          if (distToPlayer > 2.6) {
            agent.state = 'chase';
          } else if (agent.attackCooldown <= 0) {
            onAttackPlayer(spec.damage);
            agent.attackCooldown = 1.4;
          }
          break;
        }
        case 'retreat': {
          const away = agent.group.position.clone().sub(playerPos).setY(0).normalize().multiplyScalar(20).add(agent.group.position);
          this.moveToward(agent, away, spec.speed * 1.1, dt);
          if (agent.stateTimer > 5) {
            agent.state = 'patrol';
            agent.stateTimer = 0;
          }
          break;
        }
      }
    }
  }

  private alertNearby(origin: Vector3, playerPos: Vector3, radius: number): void {
    for (const other of this.agents) {
      if (other.state === 'patrol' || other.state === 'investigate') {
        if (other.group.position.distanceTo(origin) <= radius) {
          other.state = 'investigate';
          other.targetPos.copy(playerPos);
          other.stateTimer = 0;
        }
      }
    }
  }

  private moveToward(agent: CannibalAgent, target: Vector3, speed: number, dt: number): void {
    const dx = target.x - agent.group.position.x;
    const dz = target.z - agent.group.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    agent.group.position.x += (dx / len) * speed * dt;
    agent.group.position.z += (dz / len) * speed * dt;
    agent.group.position.y = sampleIslandTerrain(agent.group.position.x, agent.group.position.z).height;
    agent.group.rotation.y = Math.atan2(dx, dz);
  }

  dispose(): void {
    for (const a of this.agents) this.scene.remove(a.group);
    this.agents.length = 0;
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
