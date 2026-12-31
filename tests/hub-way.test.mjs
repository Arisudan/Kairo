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
const { HUB_DECK, METRO_SPINE, spanDistance } = await import('../src/data/railPlan.ts');
const { along } = await import('../src/game/transport/RailSim.ts');
const { walkwayStep, onWalkway, hubCab } = await import('../src/game/transport/metro/walkways.ts');

const central = STATIONS.find((s) => s.id === 'm1-central');

test('the deck runs from the Central straight to the turn south', () => {
  assert.deepEqual(HUB_DECK.span[0], [central.x - 26, central.z]);
  assert.deepEqual(HUB_DECK.span.at(-1), [150, central.z + 52]);
  assert.ok(HUB_WAY.deckTop === HUB_DECK.top);
});

test('the ring through the hub turns smoothly: curvature stays under 1 in 16 m', () => {
  const total = METRO_SPINE.total;
  let worst = 0;
  for (let s = 0; s + 0.5 < total; s += 0.5) {
    const p = along(METRO_SPINE, s);
    if (p.x < 14 || p.x > 160 || p.z < -102 || p.z > -60) continue;
    const a = along(METRO_SPINE, s + 0.5), b = along(METRO_SPINE, s + 1);
    const turn = Math.abs(Math.atan2(b.z - a.z, b.x - a.x) - Math.atan2(a.z - p.z, a.x - p.x));
    worst = Math.max(worst, Math.min(turn, Math.PI * 2 - turn) / 0.5);
  }
  assert.ok(worst < 1 / 16, `sharpest curvature ${worst.toFixed(3)} per metre`);
});

test('the deck covers both ring tracks along the hub', () => {
  for (let x = central.x - 20; x <= central.x + 10; x += 5) {
    for (const z of [central.z - 2.05, central.z + 2.05]) assert.ok(spanDistance(x, z) <= HUB_DECK.half, `track at ${x},${z} off the deck`);
  }
});

test('a walker climbs the stair from its foot onto the deck', () => {
  let p = { x: central.x, y: FLOOR, z: central.z + HUB_WAY.footV - 0.4 };
  assert.ok(onWalkway(p), 'the ground foot must take the walker on');
  for (let i = 0; i < 3000 && p.z < central.z + HUB_WAY.topV; i++) {
    const next = walkwayStep(p, 0, 0.1, 0.1);
    if (!next) break;
    p = next;
  }
  assert.ok(p.z >= central.z + HUB_WAY.topV, `stopped at z ${p.z} before the deck`);
  assert.ok(Math.abs(p.y - HUB_WAY.deckTop) < 0.01, `on the deck at ${p.y}, not ${HUB_WAY.deckTop}`);
});

test('the walker cannot step off the deck sideways', () => {
  const p = { x: central.x, y: HUB_WAY.deckTop, z: central.z };
  assert.ok(onWalkway(p), 'the walker must be on the deck before stepping off it');
  const next = walkwayStep(p, 0, 5, 0.5);
  assert.ok(next && next.z === p.z, 'stepping past the deck edge must leave the walker where they are');
});

test('a walker rides the lift car up to the deck and steps off onto the landing', () => {
  const L = HUB_WAY.lift;
  let p = { x: central.x + (L.u0 + L.u1) / 2, y: FLOOR, z: central.z + (L.v0 + L.v1) / 2 };
  assert.ok(hubCab.y === FLOOR && onWalkway(p), 'the parked car takes the walker on from the ground');
  for (let i = 0; i < 4000 && hubCab.y < HUB_WAY.deckTop - 0.01; i++) {
    hubCab.update(0.05);
    const next = walkwayStep(p, 0, 0, 0.05);
    assert.ok(next, 'the walker must stay on the car as it moves');
    p = next;
  }
  assert.ok(Math.abs(p.y - HUB_WAY.deckTop) < 0.01, `the walker rose to ${p.y}, not the deck`);
  const off = walkwayStep(p, 0, -2.5, 0.1);
  assert.ok(off && Math.abs(off.y - HUB_WAY.deckTop) < 0.01 && off.z < p.z, 'stepping off the car must land on the deck');
});
