import test from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';
import { KallaraEnemy, KallaraEnemyManager } from '../src/game/kallara/enemies/KallaraEnemyManager.ts';

// Mock physics for testing
class MockPhysics {
  step() {}
  dispose() {}
}

test('scout archetype has higher speed', () => {
  const physics = new MockPhysics();
  const scene = new THREE.Scene();
  const scout = new KallaraEnemy(0, 0, 'scout', physics);
  const warrior = new KallaraEnemy(10, 0, 'warrior', physics);

  // Scouts are faster (3.5 m/s vs 2.5 m/s)
  scout.update(1, new THREE.Vector3(10, 0, 0));
  warrior.update(1, new THREE.Vector3(10, 0, 0));

  assert(scout.velocity.length() > warrior.velocity.length(), 'scouts move faster toward threats');
});

test('warrior archetype has more health', () => {
  const physics = new MockPhysics();
  const scout = new KallaraEnemy(0, 0, 'scout', physics);
  const warrior = new KallaraEnemy(10, 0, 'warrior', physics);

  // Take damage
  scout.takeDamage(20);
  warrior.takeDamage(20);

  assert(warrior.health > scout.health, 'warriors have more health');
  assert(!warrior.isDead(), 'warrior survives 20 damage');
  assert(scout.health === 10, 'scout reduced to 10 health after 20 damage');
});

test('leader has longest detection range', () => {
  const physics = new MockPhysics();
  const scout = new KallaraEnemy(0, 0, 'scout', physics);
  const warrior = new KallaraEnemy(10, 0, 'warrior', physics);
  const leader = new KallaraEnemy(20, 0, 'leader', physics);

  // Player at distance 26: scout(25)<26, warrior(18)<26, leader(30)>26
  const playerPos = new THREE.Vector3(46, 0, 0);
  scout.update(1, playerPos);
  warrior.update(1, playerPos);
  leader.update(1, playerPos);

  assert(leader.alertness > 0, 'leader detects threat at distance 26');
  assert.equal(scout.alertness, 0, 'scout out of range at 26');
  assert.equal(warrior.alertness, 0, 'warrior out of range at 26');
});

test('enemy takes damage and dies', () => {
  const physics = new MockPhysics();
  const enemy = new KallaraEnemy(0, 0, 'scout', physics);

  assert(!enemy.isDead(), 'enemy starts alive');
  enemy.takeDamage(15);
  assert(enemy.health === 15, 'health reduced after damage');
  enemy.takeDamage(20);
  assert(enemy.isDead(), 'enemy dies when health depleted');
});

test('melee range depends on archetype size', () => {
  const physics = new MockPhysics();
  const scout = new KallaraEnemy(0, 0, 'scout', physics);
  const leader = new KallaraEnemy(10, 0, 'leader', physics);

  // Scout at (0,0), target at (1,0) = distance 1
  const nearPos = new THREE.Vector3(1, 0, 0);
  assert(scout.canMelee(nearPos), 'scout can melee at range 1');

  // Scout should not melee at distance 2
  const farPos = new THREE.Vector3(2, 0, 0);
  assert(!scout.canMelee(farPos), 'scout cannot melee at range 2');

  // Leader (1.3x size) at (10,0), target at (11, 0) = distance 1
  const leaderNear = new THREE.Vector3(11, 0, 0);
  assert(leader.canMelee(leaderNear), 'leader can melee at range 1');
});

test('enemy manager spawns patrols', async () => {
  const physics = new MockPhysics();
  const scene = new THREE.Scene();
  const manager = new KallaraEnemyManager(scene, physics);

  const playerPos = new THREE.Vector3(0, 0, 0);
  await manager.spawnInitialPatrols(playerPos);

  const all = manager.getAll();
  assert.equal(all.length, 6, 'spawns 3 scouts + 2 warriors + 1 leader = 6 enemies');

  const scouts = all.filter((e) => e.archetype === 'scout');
  const warriors = all.filter((e) => e.archetype === 'warrior');
  const leaders = all.filter((e) => e.archetype === 'leader');

  assert.equal(scouts.length, 3, 'spawns 3 scouts');
  assert.equal(warriors.length, 2, 'spawns 2 warriors');
  assert.equal(leaders.length, 1, 'spawns 1 leader');
});

test('enemy manager removes dead enemies', async () => {
  const physics = new MockPhysics();
  const scene = new THREE.Scene();
  const manager = new KallaraEnemyManager(scene, physics);

  await manager.spawnInitialPatrols(new THREE.Vector3(0, 0, 0));
  let all = manager.getAll();
  assert.equal(all.length, 6, 'starts with 6 enemies');

  all[0].takeDamage(100);
  manager.update(1, new THREE.Vector3(0, 0, 0));

  all = manager.getAll();
  assert.equal(all.length, 5, 'removes dead enemies on update');
});

test('alertness increases toward threat and decreases when safe', () => {
  const physics = new MockPhysics();
  const enemy = new KallaraEnemy(0, 0, 'scout', physics);

  assert.equal(enemy.alertness, 0, 'starts unalert');

  // Near threat
  enemy.update(1, new THREE.Vector3(10, 0, 0));
  assert(enemy.alertness > 0, 'alertness increases toward threat');
  const alert1 = enemy.alertness;

  enemy.update(1, new THREE.Vector3(10, 0, 0));
  assert(enemy.alertness > alert1, 'alertness continues to increase');

  // Threat far away
  const maxAlert = enemy.alertness;
  enemy.update(1, new THREE.Vector3(100, 0, 0));
  assert(enemy.alertness < maxAlert, 'alertness decreases when threat far');
});
