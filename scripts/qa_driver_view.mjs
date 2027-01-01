// Drives every kind of road vehicle and looks out of it, by keyboard on a desktop and by touch on a phone held sideways,
// then takes a train's controls to see that the cab starts with its own level look.
// Run `npm run build && npm run preview`, then: node scripts/qa_driver_view.mjs [url] [out folder]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, devices } from 'playwright';

const [url = 'http://127.0.0.1:4321/Kairo/', out = 'evidence/driver-view'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const failures = [];

for (const [name, options, touch] of [
  ['desktop', { viewport: { width: 1280, height: 720 } }, false],
  ['phone', devices['Pixel 7 landscape'], true],
]) {
  const context = await browser.newContext(options);
  await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
  const page = await context.newPage();
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.locator('#entry-play').click();
  await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'));
  for (let i = 0; i < 40 && (await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure'; i++) {
    await page.locator('#w-mode-adv').click({ force: true });
    await page.waitForTimeout(500);
  }
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  const key = (code) => page.evaluate((c) => { for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code: c, bubbles: true })); }, code);
  // A raw touch at the button's middle: locator.tap() misjudges what is under the point on this emulated phone.
  const tap = async (action) => {
    const box = await page.locator(`#w-touch button[data-action="${action}"]`).boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  const press = async (action, code) => { if (touch) await tap(action); else await key(code); await frames(); };
  const view = page.locator('#w-touch button[data-action="view"]');
  const driving = () => page.evaluate(() => window.__KAIRO__.isDriving);
  const inside = () => page.evaluate(() => window.__KAIRO__.driverView);
  const shot = (label) => page.screenshot({ path: path.join(out, `${name}-${label}.jpg`), type: 'jpeg', quality: 80 });

  const kinds = new Map();
  for (const car of await page.evaluate(() => window.__KAIRO__.cars)) {
    const kind = car.id.replace(/^car_(bridge_)?/, '').replace(/_\d+$/, '');
    if (!kinds.has(kind)) kinds.set(kind, car.id);
  }
  if (touch) assert.equal(await view.isVisible(), false, 'View is offered on foot');
  for (const [kind, id] of kinds) {
    try {
      // Beside the car and into it in one go, before it has moved on.
      await page.evaluate((id) => {
        const car = window.__KAIRO__.cars.find((c) => c.id === id);
        window.__KAIRO__.teleportPlayer(car.pos[0], car.pos[1]);
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
        dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
      }, id);
      await frames();
      assert.ok(await driving(), 'did not get in');
      if (touch) assert.ok(await view.isVisible(), 'no View button while driving');
      // The view chosen in the car before carries over, so each car after the first starts inside.
      if (kind !== [...kinds.keys()][0]) await press('view', 'KeyV');
      assert.equal(await inside(), false, 'did not switch back to the chase view');
      await shot(`${kind}-chase`);
      await press('view', 'KeyV');
      assert.equal(await inside(), true, 'did not look out from the seat');
      await shot(`${kind}-inside`);
      await press('interact', 'KeyF');
      assert.equal(await driving(), false, 'did not get out');
      if (touch) assert.equal(await view.isVisible(), false, 'View stayed after getting out');
      assert.equal(await inside(), false, 'the cabin stayed after getting out');
      await shot(`${kind}-left`);
      console.log(`ok   ${name} ${kind}`);
    } catch (error) {
      failures.push(`${name} ${kind}: ${error.message}`);
      console.log(`FAIL ${name} ${kind}: ${error.message}`);
      if (await driving()) await key('KeyF');
    }
  }
  // The train's cab shares the look with the driver's seat: turn the head in a car, get out, then take a train.
  if (!touch) {
    try {
      const look = () => page.evaluate(() => window.__KAIRO__.seatLook);
      await page.evaluate((id) => {
        const car = window.__KAIRO__.cars.find((c) => c.id === id);
        window.__KAIRO__.teleportPlayer(car.pos[0], car.pos[1]);
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
        dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
      }, kinds.get('sedan'));
      await frames();
      if (!(await inside())) await press('view', 'KeyV');
      await page.mouse.move(640, 300);
      await page.mouse.down();
      await page.mouse.move(880, 380, { steps: 8 });
      await page.mouse.up();
      await frames();
      const turned = await look();
      assert.ok(Math.abs(turned.yaw) > 0.3, `dragging did not turn the head: ${turned.yaw}`);
      await key('KeyF');
      await frames();
      assert.equal(await driving(), false, 'did not get out');
      // A train standing with its doors open at one of its drivable stations.
      const stations = { west: ['central-1', 14, -107], express: ['central-2', 14, -116], local: ['central-3', 14, -124] };
      const found = await page.waitForFunction((stations) => {
        const t = window.__KAIRO__.rail.trains.find((t) => t.phase === 'dwell' && stations[t.id]?.[0] === t.stop);
        if (!t) return null;
        window.__KAIRO__.teleportPlayer(stations[t.id][1], stations[t.id][2]);
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' }));
        dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' }));
        return window.__KAIRO__.cab ? t.id : null;
      }, stations, { polling: 500, timeout: 420000 });
      await frames();
      const cab = await look();
      assert.ok(Math.abs(cab.yaw) < 1e-9 && Math.abs(cab.pitch - 0.05) < 1e-9 && !cab.outside, `train cab look ${JSON.stringify(cab)}`);
      await shot('train-cab-after-car');
      console.log(`ok   ${name} train cab after driver's view (${await found.jsonValue()})`);
    } catch (error) {
      failures.push(`${name} train cab: ${error.message}`);
      console.log(`FAIL ${name} train cab: ${error.message}`);
    }
  }
  if (errors.length) failures.push(`${name} console: ${errors.join(' | ')}`);
  console.log(name, 'errors:', errors.length ? errors : 'none');
  await context.close();
}
await browser.close();
assert.deepEqual(failures, []);
