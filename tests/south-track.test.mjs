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

test('the south track is drawn: a bed, and supports from the ground up to its rail', () => {
  const line = new MetroLine(looks);
  line.way.layNear(plan.SOUTH_OUT.points[0][0] + 40, plan.SOUTH_OUT.points[0][1], 200);
  const meshes = [];
  line.group.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
  const boxes = meshes.map((m) => new Box3().setFromObject(m));
  const z = plan.SOUTH.z;
  const atSouth = boxes.filter((b) => b.min.z > z - 3 && b.max.z < z + 3 && b.min.x > 5 && b.max.x < 105);
  // A bed and rails along the track.
  assert.ok(atSouth.some((b) => b.max.x - b.min.x > 40), 'no track bed along the south route');
  // A support from the ground up past the rail.
  // The supports are merged into one mesh: it must stand on the ground, reach the bed, and run most of the track.
  const tall = atSouth.filter((b) => b.min.y < 1 && b.max.y > plan.RAIL_Y - 1 && b.max.x - b.min.x > 60);
  assert.ok(tall.length >= 1, 'expected supports from the ground up to the track bed');
});

test('the south supports stand clear of the hall', () => {
  const line = new MetroLine(looks);
  line.way.layNear(55, plan.SOUTH.z, 200);
  const hallSouthWall = -125;
  line.group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const b = new Box3().setFromObject(o);
    if (b.min.y < 1 && b.max.y > plan.RAIL_Y - 1 && b.min.x > 5 && b.max.x < 105) {
      assert.ok(b.min.z > hallSouthWall, `a support reaches into the hall at z ${b.min.z.toFixed(1)}`);
    }
  });
});
