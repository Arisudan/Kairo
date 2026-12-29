/**
 * What a step of the townspeople costs, with and without 20 standing cars. The walking grid is taken
 * from the running game; the simulation then runs in Node with the same seed and the same steps every
 * time, so two checkouts compare like for like on one machine.
 *
 *   npm run build && npx astro preview --port 4330 &
 *   node scripts/bench_crowd_cars.mjs http://127.0.0.1:4330/Kairo/ [checkout to measure] [repeats]
 */
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

registerHooks({ resolve: (s, c, n) => { try { return n(s, c); } catch (e) { if (s.startsWith('.')) return n(`${s}.ts`, c); throw e; } } });
const [url = 'http://127.0.0.1:4330/Kairo/', checkout = '.', reps = '9'] = process.argv.slice(2);
const root = pathToFileURL(resolve(checkout)).href;
const { CrowdSim, STRIDE } = await import(`${root}/src/game/crowd/CrowdSim.ts`);
const { SMART_OBJECTS, ZONES } = await import(`${root}/src/data/crowdPlan.ts`);

async function walkingGrid() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' }));
    const Real = window.Worker;
    window.Worker = class extends Real {
      postMessage(message, transfer) {
        if (message?.kind === 'start' && message.grid) window.__grid = { ...message.grid, cells: [...message.grid.cells], gates: [...message.grid.gates] };
        super.postMessage(message, transfer ?? []);
      }
    };
  });
  await page.goto(url);
  await page.locator('#entry-play').click();
  await page.waitForFunction(() => window.__grid, null, { timeout: 180000 });
  const grid = await page.evaluate(() => window.__grid);
  await browser.close();
  return grid;
}

const g = await walkingGrid();
const grid = { ...g, cells: Uint8Array.from(g.cells), gates: Uint8Array.from(g.gates) };
const inp = (standing) => ({ x: 20, z: 6, hour: 12, vehicles: new Float32Array(0), signals: new Uint8Array(16).fill(3), crossingClosed: false, standing });
// spots: busiest places without cars
const quiet = new CrowdSim(grid, SMART_OBJECTS, ZONES);
const visits = new Map(); const was = [];
for (let t = 0; t < 2250; t++) { quiet.step(1 / 15, inp([])); const b = quiet.buffer;
  for (let i = 0; i < quiet.count; i++) { const x = b[i*STRIDE], z = b[i*STRIDE+1]; const l = was[i]; was[i] = [x, z];
    if (!b[i*STRIDE+5] || t < 600 || !l || Math.hypot(x-l[0], z-l[1]) < 0.02) continue; const k = `${Math.floor(x)},${Math.floor(z)}`; visits.set(k, (visits.get(k)??0)+1); } }
const spots = [];
for (const [k] of [...visits].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))) { const [x,z] = k.split(',').map(n=>+n+0.5); if (spots.every(s=>Math.hypot(s.x-x,s.z-z)>10)) spots.push({x,z}); if (spots.length===20) break; }
const cars = spots.map(({x,z},i)=>{ const [hx,hz] = i%2?[2.2,1.05]:[1.05,2.2]; return {minX:x-hx,maxX:x+hx,minZ:z-hz,maxZ:z+hz}; });
const run = (standing) => {
  const sim = new CrowdSim(grid, SMART_OBJECTS, ZONES); const times = []; let total = 0, walked = 0, inside = 0; const last = [];
  for (let t = 0; t < 2250; t++) { const a = performance.now(); sim.step(1/15, inp(standing)); const d = performance.now() - a; times.push(d); total += d;
    const b = sim.buffer; for (let i = 0; i < sim.count; i++) { const x=b[i*STRIDE], z=b[i*STRIDE+1]; const shown=b[i*STRIDE+5]; if (shown && last[i]) { const s = Math.hypot(x-last[i][0], z-last[i][1]); if (s<1) walked+=s; if (standing.some(o=>x>o.minX&&x<o.maxX&&z>o.minZ&&z<o.maxZ)) inside++; } last[i] = shown?[x,z]:null; } }
  times.sort((a,b)=>a-b);
  return { total, p50: times[1125], p95: times[Math.floor(2250*0.95)], p99: times[Math.floor(2250*0.99)], walked, inside };
};
for (const [name, standing] of [['nocars', []], ['cars', cars]]) {
  const r = []; for (let i = 0; i < +reps; i++) r.push(run(standing));
  const med = (k) => [...r].map(x=>x[k]).sort((a,b)=>a-b)[r.length>>1];
  console.log(name, JSON.stringify({ totalMs: Math.round(med('total')), p50: +med('p50').toFixed(3), p95: +med('p95').toFixed(3), p99: +med('p99').toFixed(3), walked: Math.round(r[0].walked), inside: r[0].inside, count: quiet.count }));
}
