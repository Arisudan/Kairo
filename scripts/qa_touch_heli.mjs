/**
 * Pilots a helicopter with the touch buttons on an emulated landscape phone, and checks that
 * Climb and Descend work there and are shown nowhere else.
 *   node scripts/qa_touch_heli.mjs [url] [folder for pictures]
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const [url = 'http://127.0.0.1:4321/Kairo/', folder = ''] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium' });
const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}?qa`);
await page.locator('#entry-play').tap({ timeout: 90_000 });
await page.waitForFunction(() => window.__KAIRO__?.playerPlayable, null, { timeout: 120_000 });
await page.evaluate(() => document.querySelector('#w-mode-adv').click());
await page.waitForFunction(() => window.__KAIRO__.authoredAvatarReady, null, { timeout: 120_000 });
await page.waitForTimeout(2500);
const cdp = await context.newCDPSession(page);
const ev = (f, a) => page.evaluate(f, a);
const run = (s) => ev(async (s) => { for (let i = 0; i < s * 20; i += 5) { window.__KAIRO__.stepSimulation(5, 0.05); await new Promise((r) => requestAnimationFrame(r)); } }, s);
const tap = (code) => ev((c) => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true })); }, code);
const stand = async (x, z, f) => { await ev(([x, z, f]) => { window.__KAIRO__.teleportPlayer(x, z); window.__KAIRO__.faceCamera(f, 0); }, [x, z, f]); await run(6); await ev((f) => window.__KAIRO__.faceCamera(f, 0), f); };
const shown = () => ev(() => [...document.querySelectorAll('#w-touch button')].filter((b) => b.offsetParent && ['jump', 'climb', 'descend', 'gas'].includes(b.dataset.action)).map((b) => b.dataset.action).sort());
const craft = () => ev(() => window.__KAIRO__.fleet.crafts.find((c) => c.id === 'heli-sival'));
const hold = async (action, s) => {
  const b = await page.locator(`#w-touch button[data-action="${action}"]`).boundingBox();
  const p = { id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  await run(s);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
console.log('on foot', await shown());
assert.deepEqual(await shown(), ['jump']);
await stand(-445, -656.8, 0);
if (!(await ev(() => window.__KAIRO__.fleet.cleared))) await tap('KeyE');
await stand(427, -656, 0.6);
await tap('KeyE'); await run(0.2);
const labels = await page.locator('#w-vehicle .v-choices button').allTextContents();
console.log('menu', labels);
await tap(`Digit${labels.findIndex((l) => /Pilot/.test(l)) + 1}`);
await run(14);
assert.equal(await ev(() => window.__KAIRO__.fleet.aboard), 'heli-sival');
console.log('piloting', await shown(), await page.locator('#w-touch').getAttribute('class'));
assert.ok((await shown()).includes('climb') && (await shown()).includes('descend') && !(await shown()).includes('jump'));
// Tow it out of the hangar with the stick, as a player would (W key stands in for the long tow).
await ev(async () => {
  const send = (t) => document.body.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', bubbles: true }));
  const c = () => window.__KAIRO__.fleet.crafts.find((c) => c.id === 'heli-sival');
  send('keydown');
  for (let i = 0; i < 160 && c().z > -700; i++) { window.__KAIRO__.stepSimulation(5, 0.05); await new Promise((r) => requestAnimationFrame(r)); }
  send('keyup');
});
await run(2);
const ground = (await craft()).y;
await hold('climb', 12);
const up = (await craft()).y;
if (folder) await page.screenshot({ path: `${folder}/heli-climb.png` });
console.log('climb: from', ground.toFixed(1), 'to', up.toFixed(1));
assert.ok(up > ground + 5, 'the climb button did not lift it');
await run(3);
const level = (await craft()).y;
await hold('descend', 5);
const down = (await craft()).y;
console.log('descend: from', level.toFixed(1), 'to', down.toFixed(1));
assert.ok(down < level - 2, 'the descend button did not bring it down');
await hold('descend', 25);
await run(3);
console.log('landed', (await craft()).state, (await craft()).y.toFixed(1));
await tap('KeyE'); await run(0.2);
const exits = await page.locator('#w-vehicle .v-choices button').allTextContents();
await tap(`Digit${exits.findIndex((l) => /Exit/.test(l)) + 1}`);
await run(9);
console.log('after leaving', await ev(() => window.__KAIRO__.fleet.aboard), await shown());
assert.deepEqual(await shown(), ['jump']);
assert.deepEqual(errors, []);
console.log('PASS');
await browser.close();
