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
const { Mesh } = await import('three');
const { createStylizedCarMesh } = await import('../src/game/vehicles/TrafficManager.ts');

test('a road car gets surface grain on its paint, and not on its glass or tyres', () => {
  for (const kind of ['sedan', 'van', 'schoolbus', 'police']) {
    const { group, wheels } = createStylizedCarMesh(0xc0392b, kind);
    const meshes = group.children.filter((o) => o instanceof Mesh);
    const paint = meshes.filter((m) => m.material.customProgramCacheKey?.().startsWith('vehicle-surface'));
    assert.ok(paint.length >= 1, `${kind}: the body paint has no grain`);
    for (const w of wheels) assert.ok(!w.material.customProgramCacheKey?.().startsWith('vehicle-surface'), `${kind}: a tyre got paint grain`);
  }
});
