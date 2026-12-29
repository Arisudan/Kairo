/**
 * Plays with real multi-touch input on an emulated landscape phone: two fingers at once, sliding off
 * controls, and letting go, on foot and at the wheel.
 *   node scripts/qa_touch.mjs <url> [WIDTHxHEIGHT] [folder for pictures]
 * GPU=1 draws on the machine's own graphics through Vulkan instead of in software.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4321/Kairo/', size = '844x390', folder = ''] = process.argv.slice(2);
if (folder) mkdirSync(folder, { recursive: true });
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch(process.env.GPU
  ? { channel: 'chromium', args: ['--use-angle=vulkan', '--enable-features=Vulkan'] }
  : { args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
/** Through the welcome screen and on foot, with nothing left over the game. */
const enter = async () => {
  await page.locator('#entry-play').tap({ timeout: 90_000 });
  await page.waitForFunction(() => window.__KAIRO__?.playerPlayable, null, { timeout: 120_000 });
  await page.evaluate(() => document.querySelector('#w-mode-adv').click());
  await page.waitForFunction(() => window.__KAIRO__.authoredAvatarReady, null, { timeout: 120_000 });
  await page.waitForFunction(() => { const boot = document.getElementById('world-boot'); return !boot || !boot.offsetParent || getComputedStyle(boot).visibility === 'hidden' || getComputedStyle(boot).opacity === '0'; }, null, { timeout: 60_000 });
};
await page.goto(url);
await enter();

const cdp = await context.newCDPSession(page);
const fingers = new Map();
const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, p]) => ({ id, x: p.x, y: p.y })) });
const down = async (id, p) => { fingers.set(id, p); await send('touchStart', [...fingers]); };
const move = async (id, p) => { fingers.set(id, p); await send('touchMove', [...fingers]); };
const up = async (id) => { const p = fingers.get(id); fingers.delete(id); await send('touchEnd', [[id, p]]); };
const K = (read) => page.evaluate(read);
const middle = async (selector) => {
  const b = await page.locator(selector).boundingBox();
  assert.ok(b, `${selector} is not on screen`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 };
};
const act = (name) => `#w-touch button[data-action="${name}"]`;
const wait = (ms) => page.waitForTimeout(ms);
const at = () => K(() => ({ pos: window.__KAIRO__.playerPos, view: window.__KAIRO__.viewYaw }));
const far = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
const shot = async (name) => { if (folder) await page.screenshot({ path: `${folder}/${name}-${size}.jpg`, type: 'jpeg', quality: 86 }); };
const held = () => K(() => [...document.querySelectorAll('#w-touch .held')].map((e) => e.dataset.action ?? 'stick'));
const ok = (text) => console.log(`ok   ${text}`);

/** Every control on screen can be reached: nothing lies over its middle, and none leaves the screen. */
const reachable = async (where) => {
  const bad = await K(() => [...document.querySelectorAll('#w-touch .joy, #w-touch button, #w-top button, #w-touch-menu, #w-map-open, #w-plain')].flatMap((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width) return [];
    const name = el.dataset.action ?? (el.id || 'stick');
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) return [`${name} off screen`];
    if (Math.min(r.width, r.height) < 44 && el.id !== 'w-plain') return [`${name} is ${Math.round(r.width)} px`];
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return el === top || el.contains(top) ? [] : [`${name} under ${top?.id || top?.className}`];
  }));
  assert.deepEqual(bad, [], where);
  ok(`${where}: every control on screen, at least 44 px and uncovered`);
};

let failed = 0;
try {
  await reachable('on foot');
  await shot('foot');
  // Out on the open beach, with nothing to walk into.
  await K(() => window.__KAIRO__.teleportPlayer(-60, 42));
  await wait(800);
  const stick = await middle('#w-touch .joy');
  const start = await at();
  await down(1, stick);
  await move(1, { x: stick.x, y: stick.y - stick.r * 0.6 });
  await down(2, { x: width * 0.6, y: height * 0.45 });
  for (let i = 1; i <= 8; i++) { await move(2, { x: width * 0.6 + i * 12, y: height * 0.45 }); await wait(60); }
  await wait(500);
  const both = await at();
  assert.ok(far(start, both) > 0.5, `walked ${far(start, both).toFixed(2)} m`);
  assert.ok(Math.abs(both.view - start.view) > 0.1, 'the view did not turn');
  ok(`walk and look together: ${far(start, both).toFixed(1)} m, turned ${Math.abs(both.view - start.view).toFixed(2)} rad`);
  await up(2);
  const looked = await at();
  await wait(500);
  assert.ok(far(looked, await at()) > 0.2, 'lifting the looking finger stopped the walk');
  // Off the stick entirely, still held.
  await move(1, { x: stick.x + stick.r * 3, y: stick.y });
  await wait(300);
  assert.deepEqual(await held(), ['stick']);
  await up(1);
  await wait(500);
  const stopped = await at();
  await wait(500);
  assert.ok(far(stopped, await at()) < 0.05, 'the stick stuck');
  assert.deepEqual(await held(), []);
  ok('dragging off the stick and letting go stops the walk');

  const jump = await middle(act('jump'));
  await down(3, jump);
  await move(3, { x: jump.x - 90, y: jump.y - 60 });
  assert.deepEqual(await held(), ['jump']);
  await up(3);
  assert.deepEqual(await held(), []);
  ok('a finger that slides off a button still lets it go');

  // To the wheel, by way of the interact button.
  for (let i = 0; i < 15 && !(await K(() => window.__KAIRO__.isDriving)); i++) {
    await K(() => {
      const api = window.__KAIRO__;
      const [x, , z] = api.playerPos;
      const car = [...api.cars].sort((a, b) => Math.hypot(a.pos[0] - x, a.pos[1] - z) - Math.hypot(b.pos[0] - x, b.pos[1] - z))[0];
      api.teleportPlayer(car.pos[0] + 1.8, car.pos[1]);
    });
    await wait(60);
    await down(4, await middle(act('interact')));
    await up(4);
    await wait(250);
    if (await K(() => document.getElementById('w-card')?.classList.contains('on'))) await page.keyboard.press('Escape');
  }
  assert.ok(await K(() => window.__KAIRO__.isDriving), 'never got into a car');
  await wait(800);
  await reachable('at the wheel');
  const shown = await K(() => ['run', 'jump', 'crouch'].filter((a) => document.querySelector(`#w-touch button[data-action="${a}"]`).offsetParent));
  assert.deepEqual(shown, [], 'walking buttons left on screen');
  const gas = await middle(act('gas'));
  const left = await middle(act('left'));
  const course = (a, b) => Math.atan2(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]);
  const set = await at();
  await down(5, gas);
  await wait(500);
  const straight = await at();
  await down(6, left);
  await wait(500);
  await shot('drive');
  const turning = await at();
  await wait(250);
  const swung = await at();
  const turn = Math.abs(Math.atan2(Math.sin(course(turning, swung) - course(set, straight)), Math.cos(course(turning, swung) - course(set, straight))));
  assert.ok(far(set, swung) > 0.8 && turn > 0.1, `moved ${far(set, swung).toFixed(2)} m, turned ${turn.toFixed(2)}`);
  await up(6);
  assert.deepEqual(await held(), ['gas']);
  await up(5);
  assert.deepEqual(await held(), []);
  ok(`steer and accelerate together: ${far(set, swung).toFixed(1)} m, turned ${turn.toFixed(2)} rad; both let go`);

  // Out of the car with the pedal still down: nothing may carry over to walking.
  await down(5, gas);
  await wait(200);
  await down(7, await middle(act('interact')));
  await up(7);
  await wait(400);
  assert.equal(await K(() => window.__KAIRO__.isDriving), false, 'did not get out');
  const out = await at();
  await wait(500);
  assert.ok(far(out, await at()) < 0.1, 'the pedal walked the explorer off');
  await up(5);
  ok('getting out with the pedal held leaves nothing stuck');

  // The same half push on the open beach, at each end of the stick's setting and after coming back.
  const stroll = async () => {
    await K(() => window.__KAIRO__.teleportPlayer(-60, 42));
    await wait(700);
    const ring = await middle('#w-touch .joy');
    await down(6, ring);
    await move(6, { x: ring.x - ring.r * 0.36, y: ring.y });
    await wait(500);
    const from = await at();
    const began = Date.now();
    await wait(1200);
    const speed = (far(from, await at()) * 1000) / (Date.now() - began);
    await up(6);
    await wait(300);
    return speed;
  };
  const sensitivity = (value) => page.evaluate((v) => {
    const input = document.querySelector('#w-touch-stick');
    if (v) { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); }
    return Number(input.value);
  }, value);
  await sensitivity('1.5');
  const keen = await stroll();
  await sensitivity('0.6');
  const calm = await stroll();
  assert.ok(calm > 0.05 && keen > calm * 1.5, `the setting made no difference: ${calm.toFixed(2)} and ${keen.toFixed(2)} m/s`);
  await page.reload();
  await enter();
  assert.equal(await sensitivity(), 0.6, 'the setting was forgotten');
  const again = await stroll();
  assert.ok(Math.abs(again - calm) < calm * 0.35, `after coming back ${again.toFixed(2)} m/s, not ${calm.toFixed(2)}`);
  ok(`the same push walks at ${calm.toFixed(2)} m/s with the stick at 0.6 and ${keen.toFixed(2)} at 1.5; 0.6 is kept after a reload (${again.toFixed(2)})`);
  await sensitivity('1');

  const page_ = await K(() => ({ scale: visualViewport.scale, scroll: scrollX + scrollY }));
  assert.deepEqual(page_, { scale: 1, scroll: 0 });
  ok('no page scroll or zoom');
  // Tablets may be held either way; phones may not.
  if (Math.min(width, height) <= 600) {
    await page.setViewportSize({ width: height, height: width });
    await wait(500);
    assert.ok(await page.locator('#w-rotate').isVisible(), 'no rotate screen');
    await shot('upright');
    ok('upright shows the rotate screen');
  }
  assert.deepEqual(errors, []);
} catch (error) {
  failed = 1;
  await shot('failure');
  console.log(`FAIL ${error.message}`);
}
await browser.close();
process.exit(failed);
