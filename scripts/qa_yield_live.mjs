/**
 * Creeping traffic and townspeople in the running game. Stops each car by putting the player
 * nowhere near, steps the game, and counts the times a moving, crawling car comes to hold
 * someone who was outside it. Run against two builds to compare them (needs `?qa`).
 *
 *   npm run build && npx astro preview --port 4330 &
 *   node scripts/qa_yield_live.mjs http://127.0.0.1:4330/Kairo/ [minutes]
 */
import { chromium } from 'playwright';

const DT = 1 / 15;
const [url = 'http://127.0.0.1:4330/Kairo/', minutes = '5'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
await page.goto(`${url}?qa`);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO_STARTUP__ && window.__KAIRO__, null, { timeout: 180000 });
await page.waitForFunction(() => window.__KAIRO__.meshCounts.traffic > 30 && window.__KAIRO__.townspeople.some(Boolean), null, { timeout: 180000 });
await page.evaluate(() => window.__KAIRO__.setManualStepping(true));

const inside = (c, [x, z]) => {
  const dx = x - c.x;
  const dz = z - c.z;
  return Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < c.halfWidth && Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) < c.halfLength;
};
let before = null;
let hits = 0;
let crawling = 0;
const moved = {};
const STEPS = 3; // 0.2 s between looks
for (let t = 0; t < Number(minutes) * 60; t += DT * STEPS) {
  const now = await page.evaluate(async ({ STEPS, DT }) => {
    window.__KAIRO__.stepSimulation(STEPS, DT);
    await new Promise((r) => setTimeout(r, 15));
    return { people: window.__KAIRO__.townspeople, cars: window.__KAIRO__.cars.map((c) => ({ id: c.id, ...c.footprint })) };
  }, { STEPS, DT });
  now.cars.forEach((car, i) => {
    const was = before?.cars[i];
    if (!was) return;
    const speed = Math.hypot(car.x - was.x, car.z - was.z) / (DT * STEPS);
    moved[car.id] = (moved[car.id] ?? 0) + speed * DT * STEPS;
    if (speed < 0.05 || speed >= 1.5) return;
    crawling++;
    now.people.forEach((p, n) => {
      const old = before.people[n];
      if (p && old && inside(car, p) && !inside(was, old)) {
        hits++;
        console.log(`t=${t.toFixed(1)} ${car.id} at ${speed.toFixed(2)} m/s came to hold person ${n}`);
      }
    });
  });
  before = now;
}
console.log(JSON.stringify({ minutes: Number(minutes), crawlingSamples: crawling, hits, metres: Object.fromEntries(Object.entries(moved).map(([id, m]) => [id, Math.round(m)])), errors }));
await browser.close();
