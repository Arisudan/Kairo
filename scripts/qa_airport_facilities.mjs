// Plays through the airport's upper floors, rides and shops in a real browser.
// Run `npm run build && npm run preview`, then: node scripts/qa_airport_facilities.mjs [url] [screenshot dir]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:4321/Kairo/';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

// Full Chromium, not Playwright's default headless shell: while a slow frame blocks the page, the shell floods it with
// made-up mouse moves, and the page's memory grew past 2 GB, sometimes until it crashed.
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const boot = async () => {
  await page.locator('#entry-play').click();
  await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'), null, { timeout: 180000 });
  for (let i = 0; i < 40 && (await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure'; i++) {
    await page.locator('#w-mode-adv').click({ force: true });
    await page.waitForTimeout(500);
  }
};
await page.goto(url);
await boot();

const step = (n) => page.evaluate((count) => { window.__KAIRO__.stepSimulation(count, 0.05); }, n);
const at = () => page.evaluate(() => window.__KAIRO__.playerPos);
const go = async (x, z) => { await page.evaluate(([a, b]) => window.__KAIRO__.teleportPlayer(a, b), [x, z]); await step(30); };
const walk = async (x, z, seconds) => { await page.evaluate(([a, b]) => window.__KAIRO__.walkStraightTo(a, b), [x, z]); await step(Math.round(seconds / 0.05)); };
const prompt = () => page.evaluate(() => { const p = document.getElementById('w-prompt'); return p.classList.contains('on') ? p.textContent : ''; });
const press = async () => { await page.keyboard.press('KeyE'); await step(2); };
const shot = async (name) => { if (shots) { await step(2); await page.screenshot({ path: `${shots}/${name}.png` }); } };
/** Turns the game's own camera to look along `heading` (0 is south), `tilt` pixels off its steepest angle. */
const look = async (heading, tilt) => {
  await page.evaluate(([h, t]) => { window.__KAIRO__.faceCamera(h, 2000); window.__KAIRO__.faceCamera(h, t); }, [heading, tilt - 195]);
  await step(8);
};
const results = [];
const check = async (name, ok) => {
  const [x, y, z] = await at();
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}; prompt "${await prompt()}")`);
};

// Up the escalator to the mezzanine, on foot.
await go(63, -624.2);
await walk(90, -624.2, 7);
await check('escalator carries the walker upstairs', (await at())[1] > 5);
await walk(77, -619.5, 4);
await check('walks on the mezzanine', (await at())[1] > 5 && (await at())[2] > -621);
await shot('mezzanine');
await look(-Math.PI / 2, -40);
await shot('mezzanine-along');
// Along it to the footbridge and out to the departures deck.
await walk(30, -619, 20);
await walk(30, -594, 10);
await check('crosses the footbridge to the departures deck', (await at())[1] > 5 && (await at())[2] > -598);
await walk(5, -594.5, 10);
await check('walks along the deck', (await at())[1] > 5 && (await at())[0] < 8);
await shot('departures-deck');
await look(Math.PI / 2, -40);
await shot('departures-deck-along');

// The lift, up and down.
await go(60.7, -628);
await check('offers the lift', /lift/i.test(await prompt()));
await press();
await step(160);
await check('lift sets down upstairs', (await at())[1] > 5);
await press();
await step(160);
await check('lift brings the rider down', (await at())[1] < 1);

// A shop.
const coins = () => page.evaluate(() => JSON.parse(localStorage.getItem('kairo_save_v1') ?? '{}'));
await go(-110, -620.6);
await check('offers the bookshop', /Shop at BOOKS/.test(await prompt()));
await press();
await page.locator('#w-shop').waitFor({ state: 'visible' });
await shot('shop');
await page.keyboard.press('Digit1');
await step(2);
const after = await coins();
await check(`buys a book (${after.currency} coins left)`, after.shopping?.paperback === 1);
await page.keyboard.press('Escape');

// Self check-in, and the gate that asks for it.
await go(54, -656.6);
await check('gate C asks for a boarding pass', /check in/i.test(await prompt()));
await go(38.6, -604);
await look(Math.PI, 40);
await shot('kiosks');
await walk(38.6, -609, 3);
await check('a kiosk stops the walker and offers a pass', (await at())[2] > -608.8 && /self check-in/i.test(await prompt()));
await press();
await check('it checks the player in', /checked in/i.test(await prompt()));
await go(-9, -605);
await check('the desk still takes a bag', /drop a bag/i.test(await prompt()));
await go(54, -656.6);
await check('gate C lets them board', /board the flight/i.test(await prompt()));

// Cab, shuttle and people mover.
await go(50, -583);
await check('offers a cab', /cab/i.test(await prompt()));
const before = (await coins()).currency;
// Three presses before the picture has faded.
await page.evaluate(() => { for (let i = 0; i < 3; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true })); });
await page.waitForTimeout(800);
await step(10);
await check('cab arrives in town', (await at())[2] > -20);
const paid = before - (await coins()).currency;
await check(`three presses pay for one cab (${paid} coins)`, paid === 25);
await go(58, -583);
await press();
await page.waitForTimeout(800);
await step(10);
await check('shuttle reaches the car park', (await at())[0] > 130);
await go(70, -562.7);
await check('offers the people mover', /people mover/i.test(await prompt()));
await press();
await step(140);
await shot('people-mover');
await step(200);
await check('people mover reaches the other station', (await at())[0] > 190 && (await at())[1] < 1);

// Views for a person to judge.
await go(40, -640);
await shot('hall');
await go(376, -664);
await look(0, -80);
await shot('flying-club');
await go(584, -690);
await look(0, -80);
await shot('cargo');
await go(536, -676);
await look(0.95, -80);
await shot('cargo-dock');
await go(-40, -700);
await step(200);
await shot('gates');

// Saved upstairs, loaded upstairs.
await go(63, -624.2);
await walk(90, -624.2, 7);
await walk(79, -619, 4);
await step(200);
await page.reload();
await boot();
await step(40);
await check('a reload upstairs stays upstairs', (await at())[1] > 5);

console.log(errors.length ? `console errors: ${errors.join(' | ')}` : 'no console errors');
await browser.close();
console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
assert.ok(results.every(Boolean) && !errors.length);
