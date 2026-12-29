/**
 * The townspeople and visible parked cars in the running game. Parks the town's own cars over busy
 * walking ground, steps the game, and counts people who walk into one. Run against two builds to
 * compare them (the build needs the `townspeople`, `parkCar` and `lookAt` debug hooks, opened with `?qa`).
 *
 *   npm run build && npx astro preview --port 4330 &
 *   node scripts/qa_crowd_live.mjs http://127.0.0.1:4330/Kairo/ [shot.png [car id to picture]]
 *   node scripts/qa_crowd_live.mjs http://127.0.0.1:4330/Kairo/ --probe   # prints busy spots
 */
import { chromium } from 'playwright';

/** Busy walking spots from `--probe`, so that every build is given the same ones. */
const SPOTS = [[54, 16], [25, -51], [48, 6], [50, -69], [34, -36], [45, -56], [39, -67], [48, -112], [106, -25]];
const DT = 1 / 15;

const [url = 'http://127.0.0.1:4330/Kairo/', arg, shotCar] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
await page.goto(`${url}?qa`);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO_STARTUP__ && window.__KAIRO__, null, { timeout: 180000 });
await page.waitForFunction(() => window.__KAIRO__.meshCounts.traffic > 30 && window.__KAIRO__.townspeople.some(Boolean), null, { timeout: 180000 });
await page.evaluate(() => window.__KAIRO__.setManualStepping(true));

/** Steps the game, giving the crowd's worker time to answer. */
const step = (seconds) => page.evaluate(async ({ seconds, DT }) => {
  const samples = [];
  for (let t = 0; t < seconds; t += DT * 6) {
    window.__KAIRO__.stepSimulation(6, DT);
    await new Promise((r) => setTimeout(r, 40));
    samples.push({ people: window.__KAIRO__.townspeople, cars: window.__KAIRO__.cars.map((c) => c.footprint) });
  }
  return samples;
}, { seconds, DT });

if (arg === '--probe') {
  const visits = new Map();
  let was = [];
  for (const { people } of await step(60)) {
    people.forEach((p, i) => {
      if (p && was[i] && Math.hypot(p[0] - was[i][0], p[1] - was[i][1]) > 0.1) {
        const key = `${Math.round(p[0])},${Math.round(p[1])}`;
        visits.set(key, (visits.get(key) ?? 0) + 1);
      }
    });
    was = people;
  }
  const spots = [];
  for (const [key, n] of [...visits].sort((a, b) => b[1] - a[1])) {
    const [x, z] = key.split(',').map(Number);
    if (spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > 10)) spots.push([x, z, n]);
    if (spots.length === 12) break;
  }
  console.log(JSON.stringify({ cars: (await page.evaluate(() => window.__KAIRO__.cars.map((c) => c.id))), spots }));
} else {
  await step(20);
  const parked = await page.evaluate((spots) => {
    const ids = window.__KAIRO__.cars.map((c) => c.id);
    return spots.slice(0, ids.length).filter(([x, z], i) => window.__KAIRO__.parkCar(ids[i], x, z, i % 2 ? Math.PI / 2 : 0)).map((_, i) => ids[i]);
  }, SPOTS);
  const inside = (c, [x, z]) => {
    const dx = x - c.x;
    const dz = z - c.z;
    return Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < c.halfWidth && Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) < c.halfLength;
  };
  let was = [];
  let entries = 0;
  let samplesInside = 0;
  let walked = 0;
  const entered = new Set();
  const samples = await step(90);
  samples.forEach(({ people, cars }, n) => {
    const mine = cars.slice(0, parked.length);
    const now = people.map((p) => p && { p, inside: mine.some((c) => inside(c, p)) });
    now.forEach((person, i) => {
      if (!person) return;
      if (was[i]) walked += Math.min(1, Math.hypot(person.p[0] - was[i].p[0], person.p[1] - was[i].p[1]));
      // The first five seconds let those a car was set down on step out.
      if (n * DT * 6 < 5 || !person.inside) return;
      samplesInside++;
      if (was[i] && !was[i].inside) {
        entries++;
        entered.add(i);
      }
    });
    was = now;
  });
  let pictured = null;
  if (arg) {
    // The car with the most people against it, waiting a while for a moment that has some.
    let best = { score: -1, car: null };
    for (let tries = 0; tries < 60 && best.score < 2; tries++) {
      const [{ people, cars }] = await step(0.4);
      for (const car of cars.slice(0, parked.length).filter((_, i) => !shotCar || parked[i] === shotCar)) {
        const score = people.reduce((n, p) => n + (p && Math.hypot(p[0] - car.x, p[1] - car.z) < 3.2 ? (inside(car, p) ? 3 : 1) : 0), 0);
        if (score > best.score) {
          best = { score, car };
          pictured = parked[cars.indexOf(car)];
        }
      }
      if (best.score >= 2) {
        await page.evaluate(({ x, z }) => window.__KAIRO__.lookAt(x, z, 2.2), best.car);
        await page.evaluate(() => window.__KAIRO__.stepSimulation(1, 0.001));
      }
    }
    if (best.score < 2) await page.evaluate(({ x, z }) => window.__KAIRO__.lookAt(x, z, 2.2), best.car);
    await page.evaluate(() => window.__KAIRO__.stepSimulation(1, 0.001));
    await page.screenshot({ path: arg });
  }
  console.log(JSON.stringify({ parked: parked.length, seconds: 90, entries, peopleWhoEntered: entered.size, samplesInside, metresWalked: Math.round(walked), pictured, errors }));
}
await browser.close();
