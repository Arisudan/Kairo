// Walks the player into everything solid at the airport, in a real browser, and along what must stay open.
// Run `npm run build && npm run preview`, then: node scripts/qa_airport_walk.mjs [url] [part/parts]
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:4321/Kairo/';
/** Each walk heads straight for `to`; `stops` says whether something there must block it. */
const WALKS = [
  { name: 'service road', from: [34, -668], to: [48, -668], stops: false },
  { name: 'in at the departures doors', from: [8, -594], to: [8, -604], stops: false },
  { name: 'through security', from: [19, -609], to: [19, -618], stops: false },
  { name: 'across the hall to gate C', from: [30, -640], to: [53, -656], stops: false },
  { name: 'out along the kerb', from: [66, -590], to: [86, -590], stops: false },
  { name: 'glass, from the apron', from: [45, -664.5], to: [45, -652], stops: true },
  { name: 'glass, from the lounge', from: [45, -652], to: [45, -665], stops: true },
  { name: 'glass, from the road', from: [60, -599.2], to: [60, -606], stops: true },
  { name: 'airside column', from: [72.5, -667], to: [72.5, -661.4], stops: true },
  { name: 'landside column', from: [67.5, -593], to: [67.5, -599], stops: true },
  { name: 'hall column', from: [56, -629], to: [56, -638], stops: true },
  { name: 'shop', from: [90, -624], to: [90, -616], stops: true },
  { name: 'along the hall', from: [60, -642.6], to: [100, -642.6], stops: false },
  { name: 'from the doors to check-in A', from: [-12, -602.4], to: [-40, -602.4], stops: false },
  { name: 'round the garden to the shops', from: [50, -639], to: [50, -627.5], stops: false },
  { name: 'check-in counter', from: [-104.4, -605.6], to: [-104.4, -612], stops: true },
  { name: 'queue belt', from: [-101, -602.4], to: [-101, -606], stops: true },
  { name: 'escalator', from: [72, -628.5], to: [72, -622], stops: true },
  { name: 'lift', from: [60.7, -629], to: [60.7, -622], stops: true },
  { name: 'garden', from: [40, -636], to: [40, -627], stops: true },
  { name: 'palm', from: [72, -627.5], to: [72, -633], stops: true },
  { name: 'gate desk', from: [57.9, -651.5], to: [57.9, -657.5], stops: true },
  { name: 'window seats', from: [40, -651.5], to: [40, -658], stops: true },
  { name: 'rotunda, gate C', from: [63, -672.5], to: [53, -672.5], stops: true },
  { name: 'bridge wheels, gate A', from: [-30, -681], to: [-41, -681], stops: true },
  { name: 'bridge steps, gate B', from: [15.5, -682], to: [7.5, -682], stops: true },
  { name: 'parked aircraft, gate E', from: [103, -700], to: [90, -700], stops: true },
  { name: 'control tower', from: [276, -618], to: [264, -618], stops: true },
  { name: 'hangar wall', from: [-376, -620], to: [-364, -620], stops: true },
];

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext();
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
await page.goto(url);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'), null, { timeout: 180000 });
for (let i = 0; i < 40 && (await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure'; i++) {
  // The first frame of Adventure Mode is slow without a GPU, more so with both halves running.
  await page.locator('#w-mode-adv').click({ force: true, timeout: 180000 });
  await page.waitForTimeout(500);
}
const step = (steps) => page.evaluate((n) => { window.__KAIRO__.stepSimulation(n, 0.05); }, steps);
let failed = 0;
// `1/2` and `2/2` can run side by side.
const [part, parts] = (process.argv[3] ?? '1/1').split('/').map(Number);
const mine = WALKS.filter((_, i) => i % parts === part - 1);
for (const walk of mine) {
  await page.evaluate(([x, z]) => window.__KAIRO__.teleportPlayer(x, z), walk.from);
  await step(20);
  await page.evaluate(([x, z]) => window.__KAIRO__.walkStraightTo(x, z), walk.to);
  // Until the player has stopped, there or against something.
  let [x, z] = walk.from;
  for (let i = 0; i < 12; i++) {
    await step(30);
    const [nx, , nz] = await page.evaluate(() => window.__KAIRO__.playerPos);
    const moved = Math.hypot(nx - x, nz - z);
    [x, z] = [nx, nz];
    if (i > 1 && moved < 0.02) break;
  }
  const short = Math.hypot(x - walk.to[0], z - walk.to[1]);
  const ok = walk.stops ? short > 0.8 : short < 0.8;
  failed += Number(!ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${walk.name}: stopped at ${x.toFixed(2)}, ${z.toFixed(2)}, ${short.toFixed(2)} m short of the target`);
}
await browser.close();
console.log(`${mine.length - failed} of ${mine.length} walks behaved`);
assert.equal(failed, 0, `${failed} walks behaved wrongly`);
