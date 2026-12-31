import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});

const { FLOOR, HUB_WAY, STATIONS } = await import('../src/data/metroPlan.ts');
const { HUB_DECK } = await import('../src/data/railPlan.ts');
const { walkwayStep, onWalkway } = await import('../src/game/transport/metro/walkways.ts');

const central = STATIONS.find((s) => s.id === 'm1-central');

test('the hub deck in the plan matches the deck the walker stands on', () => {
  assert.equal(central.x + HUB_WAY.deck.u0, HUB_DECK.minX);
  assert.equal(central.x + HUB_WAY.deck.u1, HUB_DECK.maxX);
  assert.equal(central.z + HUB_WAY.deck.v0, HUB_DECK.minZ);
  assert.equal(central.z + HUB_WAY.deck.v1, HUB_DECK.maxZ);
  assert.equal(HUB_WAY.deckTop, HUB_DECK.top);
});

test('a walker climbs the stair from its foot onto the deck', () => {
  let p = { x: central.x, y: FLOOR, z: central.z + HUB_WAY.footV - 0.4 };
  assert.ok(onWalkway(p), 'the ground foot must take the walker on');
  for (let i = 0; i < 3000; i++) {
    const next = walkwayStep(p, 0, 0.1, 0.1);
    if (!next) break;
    p = next;
    if (p.z >= central.z + HUB_WAY.topV) break;
  }
  assert.ok(p.z >= central.z + HUB_WAY.topV, `stopped at z ${p.z} before the deck`);
  assert.ok(Math.abs(p.y - HUB_WAY.deckTop) < 0.01, `on the deck at ${p.y}, not ${HUB_WAY.deckTop}`);
});

test('the walker cannot step off the deck sideways', () => {
  const p = { x: central.x + HUB_WAY.deck.u1 - 0.2, y: HUB_WAY.deckTop, z: central.z };
  assert.ok(onWalkway(p), 'the walker must be on the deck before stepping off it');
  const next = walkwayStep(p, 1, 0, 0.5);
  assert.ok(next && next.x === p.x, 'stepping past the deck edge must leave the walker where they are');
});
