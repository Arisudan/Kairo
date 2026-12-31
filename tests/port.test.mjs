import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});

const { RailSim } = await import('../src/game/transport/RailSim.ts');
const { PortOps } = await import('../src/game/transport/PortOps.ts');
const plan = await import('../src/data/railPlan.ts');

test('the cranes unload each goods train at the quay, and it is loaded again at the yard', () => {
  const sim = new RailSim(plan.GOODS_TRAINS);
  const xs = [430, 443, 456];
  const port = new PortOps(xs);
  const wagons = sim.trains.flatMap((train) => xs.map((x) => ({ train, x, cargo: { visible: true } })));
  wagons.forEach((w) => port.watch(w));
  const unloaded = new Set();
  const reloaded = new Set();
  for (let t = 0; t < 600; t += 0.05) {
    sim.step(0.05, { person: null, fouled: () => false });
    port.update(0.05, sim);
    for (const w of wagons) {
      if (!w.cargo.visible) {
        unloaded.add(w);
        assert.ok(w.train.stop === 1 || w.train.phase !== 'dwell', 'unloaded away from the quay');
      } else if (unloaded.has(w)) reloaded.add(w);
      // Nothing leaves while its container is still going up.
      if (w.train.phase === 'running') assert.ok(!port.busy(w.train), 'left under a lifting crane');
    }
  }
  assert.equal(unloaded.size, wagons.length);
  assert.equal(reloaded.size, wagons.length);
});

test('the viaduct piers stand clear of buildings, roads and track', async () => {
  const { piers } = await import('../src/game/transport/Railway.ts');
  const { buildDistricts, DISTRICT_ROADS } = await import('../src/game/world/Districts.ts');
  const { Group } = await import('three');
  // As Railway builds them: no piers stand inside a station's footprint, where the hall and platform are.
  const footprints = plan.STATION_FOOTPRINTS;
  const found = piers(plan.METRO_SPINE).filter((p) => !footprints.some((b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ));
  assert.ok(found.length > 35, `${found.length} piers`);
  const solids = buildDistricts(new Group()).solids;
  for (const p of found) {
    const over = (a) => p.x + 0.55 > a.minX && p.x - 0.55 < a.maxX && p.z + 0.55 > a.minZ && p.z - 0.55 < a.maxZ;
    for (const s of solids) assert.ok(!over(s), `pier in ${s.name} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    for (const r of DISTRICT_ROADS) assert.ok(!over(r), `pier in a road at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
  }
});
