import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { CANNIBAL_ARCHETYPES, CannibalAIDirector } from '../src/game/kallara/enemies/CannibalAIDirector.ts';
import { KallaraPhysics } from '../src/game/kallara/physics/KallaraPhysics.ts';
import { CAMP_SPECS } from '../src/game/kallara/world/CannibalCampSystem.ts';
import { sampleIslandTerrain } from '../src/game/kallara/world/KallaraIslandMap.ts';

const FAR = new Vector3(0, 3.5, 1480);
const HOME = new Vector3(50, 0, 1430);

async function setup(types = ['scout', 'hunter', 'warrior']) {
  const physics = new KallaraPhysics();
  await physics.init();
  const ai = new CannibalAIDirector(new Scene(), physics, null);
  ai.spawnPatrolGroup(HOME, types, FAR);
  const hits = [];
  const run = (seconds, player = FAR, { fires = [], alive = true, each } = {}) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      ai.update(1 / 60, player, false, fires, (d) => hits.push(d), alive);
      each?.();
    }
  };
  return { ai, physics, hits, run };
}
const dist = (a, b) => Math.hypot(a.group.position.x - b.x, a.group.position.z - b.z);

test('camps and patrol routes stand on dry land', () => {
  for (const c of CAMP_SPECS) assert.ok(sampleIslandTerrain(c.x, c.z).height > 0.4, c.id);
  assert.ok(sampleIslandTerrain(HOME.x, HOME.z).height > 0.4);
});

test('patrols walk between waypoints while the player is far away', async () => {
  const { ai, run } = await setup();
  const from = ai.agents.map((a) => a.group.position.clone());
  run(12);
  ai.agents.forEach((a, i) => {
    assert.equal(a.state, 'patrol');
    assert.ok(dist(a, from[i]) > 3);
  });
});

test('never spawns within 35 m of the player', async () => {
  const { ai } = await setup();
  ai.spawnPatrolGroup(new Vector3(10, 0, 1480), ['leader'], FAR);
  assert.equal(ai.agents.length, 3);
});

test('a sound in range is investigated, searched and then given up', async () => {
  const { ai, run } = await setup(['hunter']);
  const [a] = ai.agents;
  const noise = a.group.position.clone().add(new Vector3(-14, 0, 6));
  ai.notifySound(noise, 5);
  assert.equal(a.state, 'patrol', 'too quiet');
  ai.notifySound(noise, 24);
  assert.equal(a.state, 'investigate');
  const seen = new Set();
  run(20, FAR, { each: () => seen.add(a.state) });
  assert.ok(seen.has('search'));
  assert.equal(a.state, 'patrol');
});

test('one sighting alerts the group, and the chase ends in timed blows', async () => {
  const { ai, hits, run } = await setup(['scout', 'warrior']);
  const [scout, warrior] = ai.agents;
  warrior.group.position.set(75, 0, 1430);
  const player = scout.group.position.clone().add(new Vector3(-20, 1.7, 0));
  run(0.3, player);
  assert.equal(scout.state, 'chase');
  assert.equal(warrior.state, 'investigate');
  run(6, player);
  assert.ok(hits.length >= 1 && hits.length <= 8, `${hits.length} blows`);
});

test('a blow misses a player who steps back during the wind-up', async () => {
  const { ai, hits, run } = await setup(['hunter']);
  const [a] = ai.agents;
  const player = a.group.position.clone().add(new Vector3(1.5, 1.7, 0));
  run(5, player, { each: () => a.windup > 0 && player.copy(a.group.position).add(new Vector3(4, 1.7, 0)) });
  assert.equal(hits.length, 0);
});

test('trunks block sight; losing the player leads to a search', async () => {
  const { ai, physics, run } = await setup(['hunter']);
  const [a] = ai.agents;
  a.group.position.set(50, 0, 1430);
  a.patrolPoints = [new Vector3(50, 0, 1430)];
  physics.addStaticBox('wall', 45, 2, 1430, 0.5, 3, 6);
  run(2, new Vector3(38, 3, 1430));
  assert.equal(a.state, 'patrol');
  physics.removeCollider('wall');
  run(0.5, new Vector3(38, 3, 1430));
  assert.equal(a.state, 'chase');
  run(5, FAR);
  assert.equal(a.state, 'search');
});

test('gets around an obstacle without passing through it', async () => {
  const { ai, physics, run } = await setup(['hunter']);
  const [a] = ai.agents;
  a.group.position.set(60, 0, 1430);
  physics.addStaticBox('hut', 52, 2, 1430, 1.5, 3, 2.5);
  a.targetPos.set(44, 0, 1430);
  a.state = 'investigate';
  let inside = false;
  run(13, FAR, { each: () => (inside ||= Math.abs(a.group.position.x - 52) < 1.5 && Math.abs(a.group.position.z - 1430) < 2.5) });
  assert.equal(inside, false);
  assert.ok(a.group.position.x < 50, `reached x=${a.group.position.x.toFixed(1)}`);
});

test('fire and wounds cause a retreat; death is final', async () => {
  const { ai, run } = await setup(['hunter']);
  const [a] = ai.agents;
  const fire = a.group.position.clone().add(new Vector3(2, 0, 0));
  run(0.1, FAR, { fires: [fire] });
  assert.equal(a.state, 'retreat');
  run(3, FAR, { fires: [fire] });
  assert.ok(dist(a, fire) > 8);

  a.state = 'patrol';
  a.health = CANNIBAL_ARCHETYPES.hunter.maxHealth;
  ai.damageAgent(a.id, 25, FAR);
  assert.equal(a.state, 'chase');
  ai.damageAgent(a.id, 35, FAR);
  assert.equal(a.state, 'retreat');
  ai.damageAgent(a.id, 100, FAR);
  assert.equal(a.state, 'dead');
  const at = a.group.position.clone();
  run(3, a.group.position.clone());
  assert.equal(a.state, 'dead');
  assert.equal(dist(a, at), 0);
});

test('a dead player is left alone', async () => {
  const { ai, hits, run } = await setup();
  run(10, ai.agents[0].group.position.clone(), { alive: false });
  assert.equal(hits.length, 0);
  assert.equal(ai.isHunting, false);
});

test('the leader and fire carrier start at the inland settlement, and rest while the player is far off', async () => {
  const { ai, run } = await setup([]);
  const camp = CAMP_SPECS.find((c) => c.id === 'camp_inland_village');
  ai.spawnPatrolGroup(new Vector3(camp.x, 0, camp.z), ['leader', 'fire_carrier'], FAR);
  assert.equal(ai.agents.length, 2);
  for (const a of ai.agents) assert.ok(sampleIslandTerrain(a.group.position.x, a.group.position.z).height > 0, a.id);
  const from = ai.agents.map((a) => a.group.position.clone());
  run(5, new Vector3(camp.x, 3, camp.z + 200));
  ai.agents.forEach((a, i) => {
    assert.equal(a.group.visible, false);
    assert.equal(dist(a, from[i]), 0);
  });
  run(5, new Vector3(camp.x, 3, camp.z + 60));
  ai.agents.forEach((a, i) => assert.ok(a.group.visible && dist(a, from[i]) > 1, a.id));
});
