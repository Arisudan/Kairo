import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { alertAllies, createBrain, damageBrain, hear, setState, stepBrain } from '../src/game/kallara/enemies/cannibalBrain.ts';
import { CannibalAIDirector } from '../src/game/kallara/enemies/CannibalAIDirector.ts';

const ring = [{ x: 0, z: 10 }, { x: 10, z: 10 }, { x: 10, z: 0 }];
const make = (archetype, x = 0, z = 0, id = archetype) => createBrain(id, archetype, { x, z }, ring, { x, z });
const world = (x, z, extra = {}) => ({ player: { x, z, alive: true }, fires: [], night: false, lineOfSight: () => true, others: [], ...extra });
const run = (b, w, seconds, onStep) => {
  let damage = 0;
  for (let t = 0; t < seconds; t += 0.05) {
    const intent = stepBrain(b, w, 0.05);
    damage += intent.damage;
    onStep?.(intent);
  }
  return damage;
};

test('a cannibal patrols its route', () => {
  const b = make('hunter');
  const intent = stepBrain(b, world(500, 500), 0.05);
  assert.equal(b.state, 'patrol');
  assert.deepEqual(intent.moveTo, ring[0]);
});

test('sight needs range, a facing cone and a clear line', () => {
  const ahead = make('warrior');
  run(ahead, world(0, 12), 3);
  assert.equal(ahead.state, 'chase');

  for (const w of [world(0, -12), world(0, 40), world(0, 12, { lineOfSight: () => false })]) {
    const b = make('warrior');
    run(b, w, 3);
    assert.equal(b.state, 'patrol');
  }
});

test('a glimpse is investigated before the cannibal commits', () => {
  const b = make('warrior');
  const seen = [];
  run(b, world(0, 17), 3, () => seen.includes(b.state) || seen.push(b.state));
  assert.deepEqual(seen, ['patrol', 'investigate', 'chase']);
});

test('noise is investigated, searched and then forgotten', () => {
  const b = make('hunter');
  assert.equal(hear(b, { x: -12, z: -5 }, 14), true);
  assert.equal(b.state, 'investigate');
  const w = world(500, 500);
  const seen = ['investigate'];
  run(b, w, 30, (intent) => {
    if (intent.moveTo) {
      const d = Math.hypot(intent.moveTo.x - b.x, intent.moveTo.z - b.z) || 1;
      b.x += ((intent.moveTo.x - b.x) / d) * intent.speed * 0.05;
      b.z += ((intent.moveTo.z - b.z) / d) * intent.speed * 0.05;
    }
    if (seen.at(-1) !== b.state) seen.push(b.state);
  });
  assert.deepEqual(seen.slice(0, 3), ['investigate', 'search', 'patrol']);
  assert.equal(hear(make('hunter'), { x: 200, z: 0 }, 500), false, 'beyond hearing range');
});

test('warriors close in and strike after a wind-up', () => {
  const b = make('warrior');
  const w = world(0, 1.4);
  assert.equal(run(b, w, 0.7), 0, 'no damage on the first frames');
  assert.equal(b.state, 'attack');
  assert.equal(run(b, w, 1), 18);
});

test('a wall between them stops the blow', () => {
  const b = make('warrior');
  run(b, world(0, 1.4), 0.6);
  assert.equal(run(b, world(0, 1.4, { lineOfSight: () => false }), 1.5), 0);
});

test('archetypes react differently to the same player', () => {
  const state = (archetype, extra) => {
    const b = make(archetype);
    run(b, world(0, 8, extra), 2);
    return b.state;
  };
  assert.equal(state('warrior'), 'chase');
  assert.equal(state('scout'), 'hold', 'scouts shadow at a distance');
  const ally = make('warrior', 1, 6, 'ally');
  setState(ally, 'chase');
  assert.equal(state('leader', { others: [ally] }), 'hold', 'leaders direct while others fight');
  assert.equal(state('leader'), 'chase', 'alone, the leader fights');
});

test('contact alerts allies in earshot only', () => {
  const near = make('warrior', 10, 0, 'near');
  const far = make('warrior', 100, 0, 'far');
  const scout = make('scout');
  assert.equal(alertAllies(scout, [scout, near, far], { x: 0, z: 8 }), 1);
  assert.equal(near.state, 'investigate');
  assert.equal(far.state, 'patrol');
});

test('campfires drive cannibals back, except the fire carrier', () => {
  const fires = [{ x: 0, z: 0 }];
  const hunter = make('hunter');
  stepBrain(hunter, world(500, 500, { fires }), 0.05);
  assert.equal(hunter.state, 'retreat');

  const chaser = make('warrior', 0, -12);
  const ringWorld = world(0, -1, { fires });
  chaser.heading = 0;
  run(chaser, ringWorld, 2);
  chaser.z = -7;
  run(chaser, ringWorld, 0.5);
  assert.equal(chaser.state, 'hold', 'waits outside the light');

  const carrier = make('fire_carrier');
  run(carrier, world(0, 1.4, { fires }), 2);
  assert.equal(carrier.state, 'attack');
});

test('wounds cause a retreat, and a fallen leader breaks nerve', () => {
  const scout = make('scout');
  damageBrain(scout, 34, { x: 0, z: 2 }, [scout]);
  assert.equal(scout.state, 'retreat');

  const leader = make('leader');
  const hunter = make('hunter', 5, 0);
  const warrior = make('warrior', 5, 5);
  assert.equal(damageBrain(leader, 999, { x: 0, z: 2 }, [leader, hunter, warrior]), true);
  assert.equal(leader.state, 'dead');
  assert.equal(hunter.state, 'retreat');
  assert.notEqual(warrior.state, 'retreat');
});

test('director: a whole encounter from patrol to attack', () => {
  const director = new CannibalAIDirector(new Scene(), null, false);
  const player = new Vector3(0, 3.5, 1480);
  director.spawnPatrolGroup(new Vector3(-38, 0, 1425), ['scout', 'hunter', 'warrior'], player);
  const tick = (onHit = () => {}) => director.update(0.05, player, false, [], onHit);
  tick();
  assert.equal(director.threat, 'patrol');

  const warrior = director.agents[2];
  player.set(warrior.brain.x + 9, 3.5, warrior.brain.z + 9);
  assert.ok(director.notifySound(player, 18) > 0, 'the noise is heard');
  assert.equal(director.threat, 'investigate');
  let hurt = 0;
  const seen = new Set();
  for (let i = 0; i < 600; i++) {
    tick((d) => (hurt += d));
    seen.add(director.threat);
  }
  assert.ok(seen.has('chase') && seen.has('attack'), [...seen].join());
  assert.ok(hurt > 0);
  for (const a of director.agents) assert.ok(Math.hypot(a.brain.x - player.x, a.brain.z - player.z) >= 0.75, 'nobody stands inside the player');
  director.dispose();
  assert.equal(director.agents.length, 0);
});

test('director: groups never spawn beside the player, and kills stay dead after a reload', () => {
  const director = new CannibalAIDirector(new Scene(), null, false);
  const player = new Vector3(-38, 3.5, 1425);
  director.spawnPatrolGroup(new Vector3(-38, 0, 1425), ['leader'], player);
  const [leader] = director.agents;
  assert.ok(Math.hypot(leader.brain.x - player.x, leader.brain.z - player.z) > 30);
  director.restoreDead([leader.id]);
  assert.equal(leader.brain.state, 'dead');
  assert.equal(director.agentInFront(player, 0, 500), null);
});

test('director: the living block the player, the fallen lie down and do not', () => {
  const director = new CannibalAIDirector(new Scene(), null, false);
  const away = new Vector3(0, 3.5, 1480);
  director.spawnPatrolGroup(new Vector3(-38, 0, 1425), ['warrior'], away);
  const [a] = director.agents;
  const at = () => new Vector3(a.brain.x + 0.2, 3.5, a.brain.z);
  const pos = at();
  director.pushOut(pos);
  assert.ok(Math.hypot(pos.x - a.brain.x, pos.z - a.brain.z) >= 0.74);

  assert.equal(director.damageAgent(a.id, 999, away), true);
  const through = at();
  director.pushOut(through);
  assert.deepEqual(through.toArray(), at().toArray());
  for (let i = 0; i < 30; i++) director.update(0.05, away, false, [], () => {});
  assert.ok(Math.abs(a.group.rotation.x + Math.PI / 2) < 1e-6, 'lying flat');
});
