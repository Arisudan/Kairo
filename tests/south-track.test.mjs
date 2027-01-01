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
const { Box3, MeshBasicMaterial, Mesh } = await import('three');
const { MetroLine } = await import('../src/game/transport/metro/MetroLine.ts');
const plan = await import('../src/data/metroPlan.ts');

// Every material the line asks for, as a plain material: the test checks geometry, not looks.
const looks = new Proxy({}, { get: () => new MeshBasicMaterial() });

test('the south track is drawn at first-floor height on its own supports', () => {
  const line = new MetroLine(looks);
  line.way.layNear(plan.SOUTH_OUT.points[0][0] + 40, plan.SOUTH_OUT.points[0][1], 200);
  const meshes = [];
  line.group.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
  const z = plan.SOUTH.z;
  const along = meshes.map((m) => new Box3().setFromObject(m)).filter((b) => b.min.z > z - 3 && b.max.z < z + 3 && b.min.x > 5 && b.max.x < 105);
  const bed = along.find((b) => b.max.x - b.min.x > 40);
  assert.ok(bed, 'no track bed along the south route');
  assert.ok(Math.abs(bed.min.y - plan.RAIL_Y) < 1.5, `the bed must sit at rail height ${plan.RAIL_Y}, found its underside at ${bed.min.y.toFixed(2)}`);
});

test('the south platform is drawn at the first-floor platform height', () => {
  const line = new MetroLine(looks);
  line.way.layNear(plan.STATIONS[0].x, plan.SOUTH.z, 200);
  let top = -Infinity;
  line.group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const b = new Box3().setFromObject(o);
    if (b.min.z > plan.STATIONS[0].z + 17 && b.max.z < plan.STATIONS[0].z + 36) top = Math.max(top, b.max.y);
  });
  assert.ok(Math.abs(top - plan.SOUTH_PLATFORM.top) < 0.05, `the platform top ${top.toFixed(2)} is not ${plan.SOUTH_PLATFORM.top}`);
});
