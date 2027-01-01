import test from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';
import { KallaraCombatSystem } from '../src/game/kallara/enemies/KallaraCombatSystem.ts';
import { KallaraEnemy } from '../src/game/kallara/enemies/KallaraEnemyManager.ts';

class MockPhysics {
  step() {}
  dispose() {}
}

test('player attack hits enemy in range and cone', () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);
  const physics = new MockPhysics();

  const enemy = new KallaraEnemy(2, 0, 'warrior', physics);
  const playerPos = new THREE.Vector3(0, 0, 0);
  const playerRotation = 0; // Looking at +Z

  // Enemy at (2, 0, 0), should be in range and cone
  const hit = combat.playerAttackEnemy(playerPos, playerRotation, enemy, 20, 3);
  assert(hit, 'hits enemy in front within range');
  assert(enemy.health < 60, 'damage applied');
});

test('player attack misses enemy out of range', () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);
  const physics = new MockPhysics();

  const enemy = new KallaraEnemy(10, 0, 'scout', physics);
  const playerPos = new THREE.Vector3(0, 0, 0);
  const playerRotation = 0;

  const hit = combat.playerAttackEnemy(playerPos, playerRotation, enemy, 15, 2);
  assert(!hit, 'misses out of range enemy');
  assert.equal(enemy.health, 30, 'no damage applied');
});

test('attack cone is roughly 120 degrees', () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);
  const physics = new MockPhysics();

  const playerPos = new THREE.Vector3(0, 0, 0);
  const playerRotation = 0; // Looking at +Z

  // Test in range forward: should hit
  const enemyForward = new KallaraEnemy(0, 0, 'scout', physics);
  enemyForward.position.set(0, 0, 2);
  const hitForward = combat.playerAttackEnemy(playerPos, playerRotation, enemyForward, 15, 3);
  assert(hitForward, 'hits enemy directly forward');

  // Test behind: should miss (180° away)
  const enemyBack = new KallaraEnemy(0, 0, 'scout', physics);
  enemyBack.position.set(0, 0, -2);
  const hitBack = combat.playerAttackEnemy(playerPos, playerRotation, enemyBack, 15, 3);
  assert(!hitBack, 'misses enemy behind');
});

test('scout deals less damage than warrior', () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);
  const physics = new MockPhysics();

  const scout = new KallaraEnemy(0, 0, 'scout', physics);
  const warrior = new KallaraEnemy(0, 0, 'warrior', physics);
  const playerPos = new THREE.Vector3(1, 0, 0);

  const scoutDmg = combat.enemyAttackPlayer(scout, playerPos);
  const warriorDmg = combat.enemyAttackPlayer(warrior, playerPos);

  assert(scoutDmg < warriorDmg, 'scout damage < warrior damage');
  assert.equal(scoutDmg, 5, 'scout deals 5 damage');
  assert.equal(warriorDmg, 15, 'warrior deals 15 damage');
});

test('knockback applied after successful hit', () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);
  const physics = new MockPhysics();

  const enemy = new KallaraEnemy(2, 0, 'scout', physics);
  const initialVel = enemy.velocity.clone();

  const playerPos = new THREE.Vector3(0, 0, 0);
  const playerRotation = 0;

  combat.playerAttackEnemy(playerPos, playerRotation, enemy, 20, 3);

  // Velocity should change from knockback
  assert(enemy.velocity.length() > initialVel.length(), 'knockback applied');
});

test('blood effect created on hit', () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);

  // Scene should start empty
  assert.equal(scene.children.length, 1, 'combat group added to scene');

  const physics = new MockPhysics();
  const enemy = new KallaraEnemy(1, 0, 'warrior', physics);

  const playerPos = new THREE.Vector3(0, 0, 0);
  const playerRotation = 0;

  combat.playerAttackEnemy(playerPos, playerRotation, enemy, 10, 3);

  // After hit, combat group should have blood particles
  const combatGroup = scene.children[0];
  assert(combatGroup.children.length > 0, 'blood particles created');
});

test('particles fade and are cleaned up', async () => {
  const scene = new THREE.Scene();
  const combat = new KallaraCombatSystem(scene);

  // Create a dummy particle
  const physics = new MockPhysics();
  const enemy = new KallaraEnemy(1, 0, 'scout', physics);
  const playerPos = new THREE.Vector3(0, 0, 0);

  combat.playerAttackEnemy(playerPos, 0, enemy, 10, 3);

  const combatGroup = scene.children[0];
  const initialCount = combatGroup.children.length;

  // Simulate several updates
  for (let i = 0; i < 20; i++) {
    combat.update(0.1);
  }

  // Particles should be gone after 2+ seconds
  assert(combatGroup.children.length < initialCount, 'particles cleaned up');
});
