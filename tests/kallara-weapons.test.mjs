import test from 'node:test';
import assert from 'node:assert/strict';

// Mock objects for testing
class MockWeaponRegistry {
  static getWeaponStats(type) {
    const stats = {
      axe: { damage: 15, range: 2.5, attackCooldown: 1.2 },
      spear: { damage: 12, range: 3.5, attackCooldown: 1.0 },
      knife: { damage: 8, range: 1.5, attackCooldown: 0.8 },
      bow: { damage: 18, range: 25.0, attackCooldown: 2.0 },
    };
    return stats[type] || null;
  }

  static isValidWeapon(type) {
    return ['axe', 'spear', 'knife', 'bow'].includes(type);
  }

  static calculateDamage(baseDamage, playerLevel = 1) {
    return baseDamage * (1.0 + playerLevel * 0.1);
  }

  static getEffectiveRange(baseRange, difficulty = 'normal') {
    const multipliers = {
      easy: 1.2,
      normal: 1.0,
      hard: 0.8,
      survival: 0.6,
    };
    return baseRange * (multipliers[difficulty] || 1.0);
  }
}

test('weapon registry provides correct stats', () => {
  const axeStats = MockWeaponRegistry.getWeaponStats('axe');
  assert.equal(axeStats.damage, 15);
  assert.equal(axeStats.range, 2.5);
  assert.equal(axeStats.attackCooldown, 1.2);
});

test('all weapon types are valid', () => {
  assert.ok(MockWeaponRegistry.isValidWeapon('axe'));
  assert.ok(MockWeaponRegistry.isValidWeapon('spear'));
  assert.ok(MockWeaponRegistry.isValidWeapon('knife'));
  assert.ok(MockWeaponRegistry.isValidWeapon('bow'));
  assert.ok(!MockWeaponRegistry.isValidWeapon('invalid'));
});

test('damage scales with player level', () => {
  const baseDamage = 15;
  const level1Damage = MockWeaponRegistry.calculateDamage(baseDamage, 1);
  const level5Damage = MockWeaponRegistry.calculateDamage(baseDamage, 5);

  assert.equal(level1Damage, 16.5); // 15 * 1.1
  assert.equal(level5Damage, 22.5); // 15 * 1.5
});

test('range scales with difficulty', () => {
  const baseRange = 2.5;

  assert.equal(
    MockWeaponRegistry.getEffectiveRange(baseRange, 'easy'),
    3.0
  ); // 2.5 * 1.2

  assert.equal(
    MockWeaponRegistry.getEffectiveRange(baseRange, 'hard'),
    2.0
  ); // 2.5 * 0.8

  assert.equal(
    MockWeaponRegistry.getEffectiveRange(baseRange, 'survival'),
    1.5
  ); // 2.5 * 0.6
});

test('weapon stats are consistent across types', () => {
  const weapons = ['axe', 'spear', 'knife', 'bow'];

  for (const weapon of weapons) {
    const stats = MockWeaponRegistry.getWeaponStats(weapon);
    assert.ok(stats.damage > 0, `${weapon} should have positive damage`);
    assert.ok(stats.range > 0, `${weapon} should have positive range`);
    assert.ok(stats.attackCooldown > 0, `${weapon} should have positive cooldown`);
  }
});

test('axe vs bow trade-offs work as intended', () => {
  const axe = MockWeaponRegistry.getWeaponStats('axe');
  const bow = MockWeaponRegistry.getWeaponStats('bow');

  // Axe has shorter range, lower damage
  assert.ok(axe.range < bow.range);
  assert.ok(axe.damage < bow.damage);

  // Bow has longer cooldown
  assert.ok(bow.attackCooldown > axe.attackCooldown);
});
