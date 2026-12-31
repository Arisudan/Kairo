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
const { Group } = await import('three');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { CARGO_LAND, GOODS_Z, PORT_POST, PORT_SPOTS } = await import('../src/data/portPlan.ts');
const { GANTRY, LIGHTHOUSE, TERMINAL } = await import('../src/game/world/CargoPortConcept.ts');

const solids = buildDistricts(new Group()).solids;
const named = (name) => solids.filter((s) => s.name === name);
const inside = (s) => s.minX >= CARGO_LAND.minX && s.maxX <= CARGO_LAND.maxX && s.minZ >= CARGO_LAND.minZ && s.maxZ <= CARGO_LAND.maxZ;

test('the concept props are built, inside the cargo land', () => {
  assert.equal(named('PROP_CargoGantry').length, GANTRY.x.length * GANTRY.z.length, 'every gantry leg is a solid');
  assert.equal(named('BLD_CargoLighthouse').length, 1);
  assert.equal(named('BLD_FerryTerminal').length, 1);
  for (const s of [...named('PROP_CargoGantry'), ...named('BLD_CargoLighthouse'), ...named('BLD_FerryTerminal')]) {
    assert.ok(inside(s), `${s.name} at ${s.minX},${s.minZ} is outside the cargo land`);
  }
});

test('the gantry legs stand beside the goods tracks, never on them', () => {
  for (const s of named('PROP_CargoGantry')) {
    for (const z of GOODS_Z) assert.ok(z < s.minZ - 1 || z > s.maxZ + 1, `gantry leg at z ${s.minZ} is on the track at ${z}`);
  }
});

test('the lighthouse and the terminal stay clear of every freight spot', () => {
  const spots = [PORT_POST, ...Object.values(PORT_SPOTS)];
  const clear = (s) => spots.every((p) => p.x < s.minX - 3 || p.x > s.maxX + 3 || p.z < s.minZ - 3 || p.z > s.maxZ + 3);
  assert.ok(clear({ minX: LIGHTHOUSE.x - 1.6, maxX: LIGHTHOUSE.x + 1.6, minZ: LIGHTHOUSE.z - 1.6, maxZ: LIGHTHOUSE.z + 1.6 }), 'lighthouse');
  assert.ok(clear(TERMINAL), 'ferry terminal');
});
