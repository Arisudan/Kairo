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
const { RAIL_HALL, RAIL_STAIR, UPPER } = await import('../src/data/airportPlan.ts');
const { onDecks, deckStep, FLOOR, DECK } = await import('../src/game/airport/decks.ts');

test('a walker from the concourse climbs the stair onto the rail hall platform', () => {
  let p = { x: (RAIL_STAIR.minX + RAIL_STAIR.maxX) / 2, y: FLOOR, z: RAIL_STAIR.bottom + 0.3 };
  assert.ok(onDecks(p), 'the foot of the stair is not walkable');
  let last = p.y;
  for (let i = 0; i < 400 && p.z > RAIL_HALL.z + RAIL_HALL.halfWidth - 1.5; i++) {
    const next = deckStep(p, 0, -0.1, 0.05);
    assert.ok(next, `the walker was stopped at z ${p.z.toFixed(2)}`);
    assert.ok(next.y >= last - 1e-9, 'the walker went down the stair');
    last = next.y;
    p = next;
  }
  assert.ok(Math.abs(p.y - DECK) < 0.05, `the walker is at height ${p.y}, not ${DECK}`);
  assert.ok(onDecks(p), 'the platform is not walkable');
});

test('the track down the middle of the rail hall is not walkable', () => {
  const onTrack = { x: -60, y: DECK, z: RAIL_HALL.z };
  assert.equal(onDecks(onTrack), false, 'someone could stand on the track');
  assert.ok(UPPER.y === DECK);
});
