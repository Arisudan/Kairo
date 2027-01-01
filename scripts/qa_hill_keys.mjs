// Presses E, F and R on top of the park hill in a real browser, about a minute.
// Nothing stands on the hill by itself, so a resident and a car are brought to the player.
// Run `npm run build && npm run preview`, then: node scripts/qa_hill_keys.mjs [url]
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { terrainHeight } from '../src/game/world/terrain.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:4321/Kairo/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'), null, { timeout: 180000 });
for (let i = 0; i < 40 && (await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure'; i++) {
  await page.locator('#w-mode-adv').click({ force: true });
  await page.waitForTimeout(500);
}

const step = (n) => page.evaluate((count) => { window.__KAIRO__.stepSimulation(count, 0.05); }, n);
const read = (key) => page.evaluate((k) => window.__KAIRO__[k], key);
const prompt = () => page.evaluate(() => { const p = document.getElementById('w-prompt'); return p.classList.contains('on') ? p.textContent : ''; });
const bring = async (what) => { await page.evaluate((w) => window.__KAIRO__.bringToPlayer(w), what); await step(1); };
const press = async (key) => { await page.keyboard.press(key); await step(2); };
const results = [];
const check = async (name, ok) => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (height ${(await read('playerPos'))[1].toFixed(2)}; prompt "${await prompt()}")`);
};
/** Standing on the slope itself, where it is higher than the old 1.5 m limit. */
const onHill = async () => {
  const [x, y, z] = await read('playerPos');
  return y > 1.6 && Math.abs(y - 0.16 - terrainHeight(x, z)) < 0.15;
};

await page.evaluate(() => window.__KAIRO__.teleportPlayer(-82, 9.5));
await step(30);
await check('stands on the hill', await onHill());

await bring('car');
await check('offers the car', /Drive/.test(await prompt()) && (await onHill()));
await press('KeyF');
await check('F gets into it', await read('isDriving'));
await press('KeyF');
await step(10);
await check('F gets out again, on the slope', !(await read('isDriving')) && (await onHill()));

await page.evaluate(() => window.__KAIRO__.teleportPlayer(-84, 9.5));
await step(10);
await bring('npc');
const offer = await prompt();
await check('offers a talk', /Talk to/.test(offer));
await press('KeyE');
const talk = await page.locator('#w-card').evaluate((c) => c.classList.contains('on') && c.textContent.trim().slice(0, 60));
await check(`E opens the conversation (${talk})`, Boolean(talk));
await page.keyboard.press('Escape');
await step(2);

await bring('car');
await check('a car is in reach', /Drive/.test(await prompt()));
await press('KeyR');
await page.waitForFunction(() => window.__KAIRO__.ragdollState !== 'inactive', null, { timeout: 15000 }).catch(() => {});
await check('R goes limp', (await read('ragdollState')) !== 'inactive');
await press('KeyF');
await check('F does not board while limp', !(await read('isDriving')));
for (let i = 0; i < 20 && (await read('ragdollState')) !== 'inactive'; i++) await step(20);
await check('and gets up on the hill', (await read('ragdollState')) === 'inactive' && (await onHill()));

console.log(errors.length ? `console errors: ${errors.join(' | ')}` : 'no console errors');
await browser.close();
console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
assert.ok(results.every(Boolean) && !errors.length);
