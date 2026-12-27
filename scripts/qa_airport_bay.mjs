// Walks the player into everything solid at the gate C bay, in a real browser.
// Run `npm run build && npm run preview`, then: node scripts/qa_airport_bay.mjs [url]
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:4321/Kairo/';
/** Each walk heads straight for `to`; `stops` says whether something there must block it. */
const WALKS = [
  { name: 'open service road', from: [38, -668], to: [48, -668], stops: false },
  { name: 'glazed wall, from the apron', from: [45, -665], to: [45, -652], stops: true },
  { name: 'glazed wall, from the lounge', from: [45, -652], to: [45, -665], stops: true },
  { name: 'bay column', from: [60.5, -662.6], to: [67, -662.6], stops: true },
  { name: 'gate portal post', from: [58.2, -663], to: [58.2, -656], stops: true },
  { name: 'jet bridge rotunda', from: [63, -672.5], to: [53, -672.5], stops: true },
  { name: 'jet bridge drive column', from: [60, -681], to: [49, -681], stops: true },
];

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext();
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
await page.goto(url);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'), null, { timeout: 180000 });
await page.locator('#w-mode-adv').click({ force: true });
await page.waitForTimeout(3000);
const step = (steps) => page.evaluate((n) => { window.__KAIRO__.stepSimulation(n, 0.05); }, steps);
let failed = 0;
for (const walk of WALKS) {
  await page.evaluate(([x, z]) => window.__KAIRO__.teleportPlayer(x, z), walk.from);
  await step(20);
  await page.evaluate(([x, z]) => window.__KAIRO__.walkStraightTo(x, z), walk.to);
  await step(200);
  const [x, , z] = await page.evaluate(() => window.__KAIRO__.playerPos);
  const short = Math.hypot(x - walk.to[0], z - walk.to[1]);
  const ok = walk.stops ? short > 0.8 : short < 0.8;
  failed += Number(!ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${walk.name}: stopped at ${x.toFixed(2)}, ${z.toFixed(2)}, ${short.toFixed(2)} m short of the target`);
}
await browser.close();
assert.equal(failed, 0, `${failed} walks behaved wrongly`);
