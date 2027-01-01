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
const { Box3, Mesh, MeshBasicMaterial } = await import('three');
const { stubPlatforms, STUB } = await import('../src/game/transport/metro/StubPlatforms.ts');
const plan = await import('../src/data/metroPlan.ts');
const rail = await import('../src/data/railPlan.ts');

const looks = new Proxy({}, { get: () => new MeshBasicMaterial() });

test('stage 1: platforms 3 and 4 stand at the first-floor height, one on each stub track', () => {
  const group = stubPlatforms(looks);
  const boxes = [];
  group.traverse((o) => { if (o instanceof Mesh) boxes.push(new Box3().setFromObject(o)); });
  const x = plan.STATIONS[0].x;
  for (const z of [STUB.platform3Z, STUB.platform4Z]) {
    const slab = boxes.find((b) => b.min.z < z && b.max.z > z && b.min.x < x - 20 && b.max.x > x + 20 && b.max.y > plan.PLATFORM.top - 0.05);
    assert.ok(slab, `no platform at z ${z} with its top at ${plan.PLATFORM.top}`);
    assert.ok(Math.abs(slab.max.y - plan.PLATFORM.top) < 0.05, `platform top ${slab.max.y.toFixed(2)}`);
  }
});

test('stage 1: the stubs add no train stops, plans or passenger stations', () => {
  assert.equal(plan.M1_STOPS.length, 2, 'M1 must still have two stops');
  assert.equal(plan.STATIONS.length, 2, 'no station added in stage 1');
  assert.ok(!rail.RAIL_PLANS.some((t) => t.id.includes('stub')), 'no stub train in the rail plans');
});
