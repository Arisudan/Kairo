/**
 * Kallara cannibal behaviour: perception, state transitions and group coordination.
 * Pure logic on the ground plane, so encounters can be tested without rendering.
 */
export type CannibalArchetype = 'scout' | 'hunter' | 'warrior' | 'leader' | 'fire_carrier';
export type CannibalAIState =
  | 'patrol'
  | 'investigate'
  | 'search'
  | 'chase'
  | 'hold'
  | 'attack'
  | 'retreat'
  | 'dead';

export interface ArchetypeSpec {
  speed: number;
  maxHealth: number;
  damage: number;
  sightRange: number;
  hearingRange: number;
  scale: number;
  color: number;
  /** Falls back below this share of health. */
  retreatAt: number;
  /** How far the call for help carries on first contact. */
  shoutRadius: number;
}

export const CANNIBAL_ARCHETYPES: Record<CannibalArchetype, ArchetypeSpec> = {
  scout: { speed: 4.8, maxHealth: 60, damage: 8, sightRange: 26, hearingRange: 24, scale: 0.92, color: 0x8d8a80, retreatAt: 0.5, shoutRadius: 45 },
  hunter: { speed: 4.4, maxHealth: 85, damage: 12, sightRange: 22, hearingRange: 28, scale: 1.0, color: 0x5d4a32, retreatAt: 0.3, shoutRadius: 24 },
  warrior: { speed: 3.9, maxHealth: 130, damage: 18, sightRange: 19, hearingRange: 18, scale: 1.1, color: 0x6e2a1f, retreatAt: 0.15, shoutRadius: 20 },
  leader: { speed: 4.2, maxHealth: 160, damage: 22, sightRange: 24, hearingRange: 24, scale: 1.16, color: 0xb8ac8c, retreatAt: 0.25, shoutRadius: 45 },
  fire_carrier: { speed: 3.8, maxHealth: 95, damage: 14, sightRange: 20, hearingRange: 18, scale: 1.02, color: 0x8a4b1c, retreatAt: 0.25, shoutRadius: 24 },
};

export interface Point {
  x: number;
  z: number;
}

export interface Brain extends Point {
  id: string;
  archetype: CannibalArchetype;
  heading: number;
  state: CannibalAIState;
  health: number;
  stateTime: number;
  /** 0..1 build-up from seeing the player; engages at 1. */
  awareness: number;
  lastSeen: Point;
  target: Point;
  home: Point;
  patrol: Point[];
  patrolIdx: number;
  pause: number;
  attackCooldown: number;
  /** Seconds until the current swing lands; negative when not swinging. */
  swing: number;
  stagger: number;
  lostFor: number;
  searchStep: number;
}

export function createBrain(id: string, archetype: CannibalArchetype, at: Point, patrol: Point[], home: Point): Brain {
  const first = patrol[0] ?? at;
  return {
    id, archetype, x: at.x, z: at.z,
    heading: Math.atan2(first.x - at.x, first.z - at.z),
    state: 'patrol', health: CANNIBAL_ARCHETYPES[archetype].maxHealth,
    stateTime: 0, awareness: 0,
    lastSeen: { ...at }, target: { ...first }, home: { ...home },
    patrol, patrolIdx: 0, pause: 0, attackCooldown: 0, swing: -1, stagger: 0, lostFor: 0, searchStep: 0,
  };
}

export interface BrainWorld {
  player: Point & { alive: boolean };
  /** Lit fires. Everyone but fire carriers keeps out of their light. */
  fires: Point[];
  night: boolean;
  lineOfSight: (from: Point, to: Point) => boolean;
  others: Brain[];
}

export interface Intent {
  moveTo: Point | null;
  speed: number;
  face: Point | null;
  /** Damage dealt to the player this frame. */
  damage: number;
}

export const FIRE_RADIUS = 5.5;
const ATTACK_REACH = 1.7;
const SWING_TIME = 0.45;
const VIEW_HALF_ANGLE = (65 * Math.PI) / 180;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export function setState(b: Brain, state: CannibalAIState): void {
  if (b.state === state || b.state === 'dead') return;
  b.state = state;
  b.stateTime = 0;
  b.lostFor = 0;
  if (state !== 'attack') b.swing = -1;
}

export function canSee(b: Brain, world: BrainWorld): boolean {
  const spec = CANNIBAL_ARCHETYPES[b.archetype];
  const d = dist(b, world.player);
  if (!world.player.alive || d > spec.sightRange * (world.night ? 1.2 : 1)) return false;
  if (d > 4) {
    let off = Math.atan2(world.player.x - b.x, world.player.z - b.z) - b.heading;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(off) > VIEW_HALF_ANGLE) return false;
  }
  return world.lineOfSight(b, world.player);
}

const engaged = (b: Brain) => b.state === 'chase' || b.state === 'attack' || b.state === 'hold';

/** A noise the player made. Returns true when this cannibal goes to look. */
export function hear(b: Brain, source: Point, radius: number): boolean {
  if (b.state === 'dead' || b.state === 'retreat' || engaged(b)) return false;
  if (dist(b, source) > Math.min(radius, CANNIBAL_ARCHETYPES[b.archetype].hearingRange)) return false;
  b.target = { x: source.x, z: source.z };
  b.lastSeen = { x: source.x, z: source.z };
  setState(b, 'investigate');
  b.stateTime = 0;
  return true;
}

/** Calls nearby allies towards the spot where the player was seen. */
export function alertAllies(caller: Brain, others: Brain[], at: Point): number {
  const radius = CANNIBAL_ARCHETYPES[caller.archetype].shoutRadius;
  let answered = 0;
  for (const other of others) {
    if (other === caller || other.state === 'dead' || other.state === 'retreat' || engaged(other)) continue;
    if (dist(other, caller) > radius) continue;
    other.target = { x: at.x, z: at.z };
    other.lastSeen = { x: at.x, z: at.z };
    setState(other, 'investigate');
    answered++;
  }
  return answered;
}

export function damageBrain(b: Brain, amount: number, from: Point, others: Brain[]): boolean {
  if (b.state === 'dead') return false;
  b.health = Math.max(0, b.health - amount);
  b.lastSeen = { x: from.x, z: from.z };
  b.awareness = 1;
  b.stagger = 0.55;
  b.swing = -1;
  if (b.health === 0) {
    setState(b, 'dead');
    // Losing the leader breaks the nerve of those close by.
    if (b.archetype === 'leader') {
      for (const o of others) {
        if (o !== b && o.state !== 'dead' && o.archetype !== 'warrior' && dist(o, b) < 30) setState(o, 'retreat');
      }
    }
    return true;
  }
  const spec = CANNIBAL_ARCHETYPES[b.archetype];
  if (b.health < spec.maxHealth * spec.retreatAt) setState(b, 'retreat');
  else if (!engaged(b)) setState(b, 'chase');
  alertAllies(b, others, from);
  return false;
}

export function stepBrain(b: Brain, world: BrainWorld, dt: number): Intent {
  const intent: Intent = { moveTo: null, speed: 0, face: null, damage: 0 };
  if (b.state === 'dead') return intent;
  const spec = CANNIBAL_ARCHETYPES[b.archetype];
  const night = world.night ? 1.15 : 1;
  const { player } = world;
  const toPlayer = dist(b, player);
  b.stateTime += dt;
  b.attackCooldown = Math.max(0, b.attackCooldown - dt);
  if (b.stagger > 0) {
    b.stagger -= dt;
    return intent;
  }

  const sees = canSee(b, world);
  if (sees) {
    b.lastSeen = { x: player.x, z: player.z };
    b.awareness = Math.min(1, b.awareness + dt * (toPlayer < 8 ? 2.5 : toPlayer < 15 ? 1.1 : 0.6));
  } else if (!engaged(b)) {
    b.awareness = Math.max(0, b.awareness - dt * 0.25);
  }

  const hurt = b.health < spec.maxHealth * spec.retreatAt;
  const fearsFire = b.archetype !== 'fire_carrier';
  const fire = fearsFire ? world.fires.find((f) => dist(b, f) < FIRE_RADIUS - 0.5) : undefined;
  if (fire && b.state !== 'retreat') setState(b, 'retreat');
  const playerByFire = fearsFire && world.fires.some((f) => dist(player, f) < FIRE_RADIUS);

  // Noticing: look first, then commit once awareness is full.
  if (b.state === 'patrol' || b.state === 'search' || b.state === 'investigate') {
    if (sees && b.awareness >= 1 && !(hurt && toPlayer > 2.5)) {
      setState(b, 'chase');
      alertAllies(b, world.others, player);
    } else if (sees && b.awareness >= 0.35) {
      b.target = { x: player.x, z: player.z };
      if (b.state !== 'investigate') setState(b, 'investigate');
    }
  }

  switch (b.state) {
    case 'patrol': {
      if (b.pause > 0) {
        b.pause -= dt;
        break;
      }
      const wp = b.patrol[b.patrolIdx];
      if (dist(b, wp) < 1.2) {
        b.patrolIdx = (b.patrolIdx + 1) % b.patrol.length;
        b.pause = 1.5 + (b.patrolIdx % 2);
      } else {
        intent.moveTo = wp;
        intent.speed = spec.speed * 0.3;
      }
      break;
    }
    case 'investigate': {
      if (sees) b.target = { x: player.x, z: player.z };
      if (dist(b, b.target) < 1.8 || b.stateTime > 14) {
        setState(b, 'search');
        b.searchStep = 0;
      } else if (b.stateTime > 0.8) {
        intent.moveTo = b.target;
        intent.speed = spec.speed * 0.48;
      } else {
        intent.face = b.target; // Turn and listen before setting off.
      }
      break;
    }
    case 'search': {
      const angle = b.searchStep * 2.4;
      const spot = { x: b.lastSeen.x + Math.sin(angle) * 4, z: b.lastSeen.z + Math.cos(angle) * 4 };
      const phase = b.stateTime % 3.5;
      if (phase > 1.6 && dist(b, spot) > 1) {
        intent.moveTo = spot;
        intent.speed = spec.speed * 0.4;
      }
      b.searchStep = Math.floor(b.stateTime / 3.5);
      if (b.stateTime > 11) {
        b.awareness = 0;
        setState(b, 'patrol');
      }
      break;
    }
    case 'chase':
    case 'hold': {
      b.lostFor = sees ? 0 : b.lostFor + dt;
      if (!player.alive) {
        setState(b, 'patrol');
        break;
      }
      // Sight is lost behind cover or distance; up close they still know.
      if ((b.lostFor > 4 && toPlayer > 3) || toPlayer > spec.sightRange * 1.6) {
        b.target = { ...b.lastSeen };
        b.searchStep = 0;
        setState(b, 'search');
        break;
      }
      intent.face = player;
      const goal = sees || toPlayer < 3 ? player : b.lastSeen;
      let holdAt = 0;
      if (playerByFire) {
        holdAt = FIRE_RADIUS + 1.5;
      } else if (b.archetype === 'scout' && toPlayer > 4) {
        holdAt = 10; // Shadows the player while others close in.
      } else if (b.archetype === 'leader' && toPlayer > 5 && world.others.some((o) => o !== b && engaged(o) && dist(o, player) < 14)) {
        holdAt = 8; // Directs from behind while others are engaged.
      }
      if (holdAt > 0 && toPlayer <= holdAt) {
        setState(b, 'hold');
        break;
      }
      setState(b, 'chase');
      if (toPlayer <= ATTACK_REACH && !playerByFire) {
        setState(b, 'attack');
        break;
      }
      let to: Point = goal;
      if (b.archetype === 'hunter' && toPlayer > 6) {
        // Hunters come in from the side.
        const side = b.id.length % 2 === 0 ? 1 : -1;
        to = {
          x: goal.x + ((goal.z - b.z) / toPlayer) * 5 * side,
          z: goal.z - ((goal.x - b.x) / toPlayer) * 5 * side,
        };
      }
      intent.moveTo = to;
      intent.speed = spec.speed * night;
      break;
    }
    case 'attack': {
      intent.face = player;
      if (!player.alive) {
        setState(b, 'patrol');
      } else if (b.swing >= 0) {
        b.swing -= dt;
        if (b.swing < 0 && toPlayer <= ATTACK_REACH + 0.4 && world.lineOfSight(b, player)) intent.damage = spec.damage;
      } else if (toPlayer > ATTACK_REACH + 0.5 || playerByFire) {
        setState(b, 'chase');
      } else if (b.attackCooldown <= 0) {
        b.swing = SWING_TIME;
        b.attackCooldown = 1.6;
      }
      break;
    }
    case 'retreat': {
      const threat = fire ?? (hurt ? b.home : player);
      if (fire || !hurt) {
        const d = dist(b, threat) || 1;
        intent.moveTo = { x: b.x + ((b.x - threat.x) / d) * 8, z: b.z + ((b.z - threat.z) / d) * 8 };
      } else if (dist(b, b.home) > 2) {
        intent.moveTo = b.home; // Regroup at camp.
      }
      intent.speed = spec.speed * 1.1;
      if (b.stateTime > (fire || !hurt ? 2.5 : 10)) {
        b.awareness = 0.5;
        if (hurt) setState(b, 'patrol');
        else {
          b.target = { ...b.lastSeen };
          setState(b, 'investigate');
        }
      }
      break;
    }
  }
  return intent;
}
