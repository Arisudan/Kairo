/**
 * What looking for people costs a traffic step, at its worst: every driver crawling and 400 people
 * to look through, none of them in the way.
 *
 *   node --experimental-transform-types scripts/bench_traffic_yield.mjs
 */
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, n) => { try { return n(s, c); } catch (e) { if (s.startsWith('.')) return n(`${s}.ts`, c); throw e; } } });
const { TrafficManager } = await import('../src/game/vehicles/TrafficManager.ts');
const { Vector3 } = await import('three');

const phys = { syncKinematicVehicle() {} };
const people = Float32Array.from({ length: 800 }, (_, i) => 5000 + i);
const scan = (hit) => {
  for (let i = 0; i < people.length; i += 2) if (hit(people[i], people[i + 1])) return true;
  return false;
};
const run = (someoneOnFoot) => {
  const traffic = new TrafficManager();
  traffic.init(phys);
  traffic.someoneOnFoot = someoneOnFoot;
  for (const car of traffic.cars) car.speed = 1; // all crawling
  const far = new Vector3(5000, 0, -5000);
  const steps = 20000;
  const from = performance.now();
  for (let i = 0; i < steps; i++) traffic.update(1 / 60, phys, far);
  return (performance.now() - from) / steps;
};
run(scan); // warm up
for (let i = 0; i < 3; i++) {
  const without = run(() => false);
  const with_ = run(scan);
  console.log(`traffic step: ${without.toFixed(4)} ms without looking, ${with_.toFixed(4)} ms looking through 400 people`);
}
