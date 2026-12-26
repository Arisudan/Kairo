// Two minutes of simulated road traffic in the built game. Run `npm run build` first.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4324;
const URL = `http://127.0.0.1:${PORT}/Kairo/`;
const OUT = path.resolve('evidence/traffic');
const SECONDS = 120;
fs.mkdirSync(OUT, { recursive: true });

const preview = spawn('npx', ['astro', 'preview', '--port', String(PORT), '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    if (await fetch(URL).then((r) => r.ok, () => false)) break;
    assert(attempt < 60, 'Preview server did not start within 30 s');
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
  const errors = [];
  const models = new Set();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('keeping the placeholder')) errors.push(m.text()); });
  page.on('response', (r) => { const m = r.url().match(/models\/vehicles\/(sedan|taxi|van)\.glb/); if (m && r.ok()) models.add(m[1]); });
  await page.goto(URL);
  await page.locator('#entry-play').click();
  await page.waitForFunction(() => window.__KAIRO_STARTUP__ && window.__KAIRO__, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__KAIRO__.meshCounts.traffic > 30, null, { timeout: 60000 });
  await page.evaluate(() => window.__KAIRO__.setManualStepping(true));
  assert.deepEqual([...models].sort(), ['sedan', 'taxi', 'van']);

  const read = () => page.evaluate(() => window.__KAIRO__.cars);
  const travelled = new Map();
  let previous = await read();
  let closest = { distance: Infinity };
  for (let second = 1; second <= SECONDS; second++) {
    await page.evaluate(() => window.__KAIRO__.stepSimulation(20, 0.05));
    const cars = await read();
    cars.forEach((car, i) => {
      const step = Math.hypot(car.pos[0] - previous[i].pos[0], car.pos[1] - previous[i].pos[1]);
      travelled.set(car.id, (travelled.get(car.id) ?? 0) + step);
      for (const other of cars.slice(i + 1)) {
        const distance = Math.hypot(car.pos[0] - other.pos[0], car.pos[1] - other.pos[1]);
        if (distance < closest.distance) closest = { distance: Number(distance.toFixed(2)), second, cars: [car.id, other.id] };
      }
    });
    previous = cars;
    if (second === 60) await page.screenshot({ path: path.join(OUT, 'traffic-60s.png') });
  }

  const result = {
    simulatedSeconds: SECONDS,
    models: [...models].sort(),
    metresTravelled: Object.fromEntries([...travelled].map(([id, m]) => [id, Math.round(m)])),
    closestCentres: closest,
    errors,
  };
  fs.writeFileSync(path.join(OUT, 'traffic-report.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
  for (const [id, metres] of travelled) assert(metres > 50, `${id} travelled only ${metres.toFixed(1)} m`);
  // Opposing lanes are 2.8 m apart and cars cut corners, so passing centres come to about 2 m.
  assert(closest.distance > 2, `vehicles overlapped: ${JSON.stringify(closest)}`);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  try { process.kill(-preview.pid); } catch { spawnSync('npx', ['astro', 'preview', 'stop']); } // astro may background itself
}
