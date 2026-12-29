/**
 * Getting into and out of a car beside the townspeople, with the real keys in the running game:
 * a parked car, the player's own car creeping, reversing and stopped, and getting out again.
 *
 *   npm run build && npx astro preview --port 4330 &
 *   node scripts/qa_car_entry.mjs http://127.0.0.1:4330/Kairo/ [shot.png]
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4330/Kairo/', shot] = process.argv.slice(2);
/** A busy walking spot (`qa_crowd_live.mjs --probe`). */
const SPOT = [48, -112];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
await page.goto(`${url}?qa`);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO__?.meshCounts.traffic > 30 && window.__KAIRO__.townspeople.some(Boolean), null, { timeout: 180000 });
await page.evaluate(() => window.__KAIRO__.setManualStepping(true));
if (await page.evaluate(() => window.__KAIRO__.mode !== 'adventure')) await page.locator('#w-mode-adv').click();

const state = () => page.evaluate((id) => {
  const k = window.__KAIRO__;
  const car = k.cars.find((c) => c.id === id);
  return { driving: k.isDriving, car: car?.footprint, player: k.playerPos, people: k.townspeople };
}, carId);
const inside = (c, [x, z]) => {
  const dx = x - c.x;
  const dz = z - c.z;
  return Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < c.halfWidth && Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) < c.halfLength;
};

let walkIns = 0;
/** Samples with someone within 2.5 m of the car's middle, so that no walk-ins is not for want of walkers. */
let nearby = 0;
let was = [];
/** Steps the game, counting people who walk into the car (not those it is set down or driven over). */
async function step(seconds) {
  for (let t = 0; t < seconds; t += 0.4) {
    await page.evaluate(async () => {
      window.__KAIRO__.stepSimulation(6, 1 / 15);
      await new Promise((r) => setTimeout(r, 40)); // the crowd's worker answers
    });
    const { car, people } = await state();
    const now = people.map((p) => p && inside(car, p));
    now.forEach((is, i) => { if (is && was[i] === false) walkIns++; });
    was = now;
    nearby += people.filter((p) => p && Math.hypot(p[0] - car.x, p[1] - car.z) < 2.5).length;
  }
}

const carId = await page.evaluate(() => window.__KAIRO__.cars[0].id);
await step(8);
assert.ok(await page.evaluate(({ id, spot }) => window.__KAIRO__.parkCar(id, spot[0], spot[1], 0), { id: carId, spot: SPOT }));
was = [];
await step(10);
const report = { parked: walkIns };

await page.evaluate(([x, z]) => window.__KAIRO__.teleportPlayer(x + 2.2, z), SPOT);
await step(1);
await page.keyboard.press('KeyF');
await step(2);
assert.ok((await state()).driving, 'F beside the parked car should get in');
report.occupiedStill = walkIns - report.parked;

async function drive(key, seconds) {
  const from = (await state()).car;
  await page.keyboard.down(key);
  await page.evaluate(() => window.__KAIRO__.stepSimulation(1, 1 / 15));
  await page.keyboard.up(key);
  const before = walkIns;
  await step(seconds);
  const to = (await state()).car;
  return { metres: Number(Math.hypot(to.x - from.x, to.z - from.z).toFixed(2)), walkIns: walkIns - before };
}
// One frame of throttle leaves the car under 1 m/s, rolling to a stop.
report.creeping = await drive('KeyW', 2);
report.reversing = await drive('KeyS', 2);
assert.ok(report.creeping.metres > 0.05, 'the car should have crept forward');
assert.ok(report.reversing.metres > 0.05, 'the car should have rolled back');
if (shot) await page.screenshot({ path: shot });

await page.keyboard.press('KeyF');
await step(1);
const out = await state();
assert.ok(!out.driving, 'F should get out');
report.exitDistance = Number(Math.hypot(out.player[0] - out.car.x, out.player[2] - out.car.z).toFixed(2));
assert.ok(!inside(out.car, [out.player[0], out.player[2]]), 'the player should be beside the car');
const before = walkIns;
await step(8);
report.afterExit = walkIns - before;

// The player is not held by the car they left.
const start = (await state()).player;
await page.keyboard.down('KeyS');
await page.evaluate(() => window.__KAIRO__.stepSimulation(30, 1 / 15));
await page.keyboard.up('KeyS');
const end = (await state()).player;
report.walkedAway = Number(Math.hypot(end[0] - start[0], end[2] - start[2]).toFixed(2));
assert.ok(report.walkedAway > 1, 'the player should walk away');

await page.evaluate(([x, z]) => window.__KAIRO__.teleportPlayer(x + 2.2, z), [(await state()).car.x, (await state()).car.z]);
await step(1);
await page.keyboard.press('KeyF');
await step(1);
report.reentered = (await state()).driving;
assert.ok(report.reentered, 'F should get in again');
report.walkIns = walkIns;
report.nearby = nearby;
report.errors = errors;
console.log(JSON.stringify(report));
assert.equal(errors.length, 0);
assert.equal(walkIns, 0, 'nobody should walk into the car');
assert.ok(nearby > 0, 'nobody came near the car: the check saw nothing');
await browser.close();
