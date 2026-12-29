// Plays metro line M1 in a real browser: in from the street, up, aboard, over the bridge, and at the controls.
// Run `npm run build && npm run preview`, then: node scripts/qa_metro.mjs [url] [ride|drive|phone|flight|views|all] [screenshot dir]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:4321/Kairo/';
const part = process.argv[3] ?? 'all';
const shots = process.argv[4];
if (shots) mkdirSync(shots, { recursive: true });

// Full Chromium: Playwright's headless shell grows without limit while slow frames block the page.
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
// `phone` is a part of its own: the touch layout is chosen as the page loads.
const context = await browser.newContext(part === 'phone' ? devices['iPhone 13 landscape'] : { viewport: { width: 1280, height: 720 } });
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const boot = async () => {
  await page.locator('#entry-play').click();
  await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'), null, { timeout: 90000 });
  for (let i = 0; i < 40 && (await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure'; i++) {
    // On a touch screen the modes are in the menu.
    if (await page.locator('#w-touch-menu').isVisible() && await page.locator('#w-touch-drawer').isHidden()) await page.locator('#w-touch-menu').click();
    await page.locator('#w-mode-adv').click({ force: true });
    await page.waitForTimeout(300);
  }
};
await page.goto(url);
await boot();

const step = (n, dt = 0.05) => page.evaluate(([count, each]) => { window.__KAIRO__.stepSimulation(count, each); }, [n, dt]);
const at = () => page.evaluate(() => window.__KAIRO__.playerPos);
const metro = () => page.evaluate(() => window.__KAIRO__.metro);
const walk = async (x, z, seconds) => { await page.evaluate(([a, b]) => window.__KAIRO__.walkStraightTo(a, b), [x, z]); await step(Math.round(seconds / 0.05)); };
const put = async (x, y, z) => { await page.evaluate((p) => window.__KAIRO__.teleportTo(...p), [x, y, z]); await step(2); };
const prompt = () => page.evaluate(() => { const p = document.getElementById('w-prompt'); return p.classList.contains('on') ? p.textContent : ''; });
const press = async (code) => { await page.evaluate((c) => { for (const kind of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(kind, { code: c, bubbles: true })); }, code); await step(1); };
const shot = async (name) => { if (shots) { await step(1); await page.screenshot({ path: `${shots}/${name}.png` }); } };
const results = [];
const check = async (name, ok) => {
  const [x, y, z] = await at();
  results.push(Boolean(ok));
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}; "${await prompt()}")`);
};
/** Steps until `test` holds for the metro's state, for at most `seconds` of game time. */
const until = async (test, seconds) => {
  for (let t = 0; t < seconds; t += 1) {
    const m = await metro();
    if (test(m)) return m;
    await step(20);
  }
  return null;
};
const CENTRAL = { x: 110, z: -94 }, ISLAND = { x: 420, z: 128 };
const open = (station) => (m) => m.trains.find((t) => t.stop === station && t.phase === 'dwell' && t.doors === 1);

if (part === 'ride' || part === 'all') {
  // In from the street, through the gates and up the escalator.
  await put(CENTRAL.x - 38, 0.16, CENTRAL.z);
  await walk(CENTRAL.x - 19, CENTRAL.z, 7);
  await walk(CENTRAL.x - 15, CENTRAL.z, 2);
  await check('walks in from the street and through the gates', (await at())[0] > CENTRAL.x - 16);
  await shot('hall');
  await walk(CENTRAL.x - 10.5, CENTRAL.z + 0.32, 2.5);
  await walk(CENTRAL.x + 9.3, CENTRAL.z + 0.32, 7);
  await check('the escalator leads up to the platform', (await at())[1] > 9);
  await press('KeyF');
  await check('nothing below is reached from the platform', (await at())[1] > 9);
  await shot('platform');
  await until(open('m1-central'), 200);
  const door = CENTRAL.x - 7.77;
  await put(door, 9.1, CENTRAL.z + 3.4);
  const near = await prompt();
  await check('offers to board', /Board the metro to Contributor Island/.test(near));
  await shot('boarding');
  await press('KeyE');
  await check('is aboard', (await metro()).aboard);
  await step(10);
  await shot('aboard');
  // Walk about while it runs, then sit.
  await until((m) => m.trains.some((t) => t.speed > 8 && t.stop === 'm1-island'), 60);
  const before = (await metro()).at.u;
  await page.keyboard.down('KeyD');
  await step(12);
  await page.keyboard.up('KeyD');
  const after = (await metro()).at.u;
  await check(`walks along the moving train (${before.toFixed(1)} to ${after.toFixed(1)})`, Math.abs(after - before) > 0.4);
  for (let i = 0; i < 40 && !/Sit/.test(await prompt()); i++) {
    // To the middle of the bench in the middle car.
    await page.evaluate(() => { const { u } = window.__KAIRO__.metro.at; const { v } = window.__KAIRO__.metro.at; window.__KAIRO__.metroWalk(Math.abs(v) > 0.4 ? 0 : Math.sign(-5.2 - u) || 1, -Math.sign(v) * (Math.abs(v) > 0.2 ? 1 : 0)); });
    await step(3);
  }
  await page.evaluate(() => window.__KAIRO__.metroWalk(0, 0));
  await press('KeyE');
  await check('sits down', (await metro()).seat !== null);
  await until((m) => { const t = m.trains.find((o) => o.stop === 'm1-island' && o.phase === 'running'); return t && t.s > 200; }, 60);
  await shot('riding');
  await until(open('m1-island'), 90);
  await check('comes to the island terminal', (await at())[0] > 380);
  await press('KeyE');
  for (let i = 0; i < 40 && (await metro()).aboard; i++) {
    // Whichever way the view faces, walk for the nearest door and out of it.
    const key = await page.evaluate(() => { const m = window.__KAIRO__.metro; return m.at; });
    const doors = [-25.8, -21.39, -16.98, -12.57, -7.77, -2.59, 2.59, 7.77, 12.57, 16.98, 21.39, 25.8];
    const aim = doors.reduce((a, b) => (Math.abs(b - key.u) < Math.abs(a - key.u) ? b : a));
    await page.evaluate((side) => window.__KAIRO__.metroWalk(side.u, side.v), Math.abs(aim - key.u) > 0.35 ? { u: Math.sign(aim - key.u), v: 0 } : { u: 0, v: -1 });
    await step(6);
  }
  await page.evaluate(() => window.__KAIRO__.metroWalk(0, 0));
  await check('walks off onto the island platform', !(await metro()).aboard && (await at())[1] > 9);
  // Down in the lift and out into the island.
  await put(ISLAND.x + 18.3, 9.1, ISLAND.z);
  await check('offers the lift', /Lift down/i.test(await prompt()) || /Call the lift/i.test(await prompt()));
  await press('KeyE');
  await step(170);
  if ((await at())[1] > 5) { await press('KeyE'); await step(170); }
  await check('the lift reaches the hall', (await at())[1] < 1);
  await put(ISLAND.x - 23, 0.16, ISLAND.z - 5);
  await walk(ISLAND.x - 23, ISLAND.z - 28, 9);
  await check('walks out to the island on foot', (await at())[2] < 108);
  const people = (await metro()).people;
  await check(`passengers are using the line (${people.filter((p) => p.phase !== 'away').length} about)`, people.filter((p) => p.phase !== 'away').length > 8);
}

if (part === 'drive' || part === 'all') {
  await until(open('m1-central'), 200);
  await put(CENTRAL.x + 25.8, 9.1, CENTRAL.z + 3.4);
  for (let i = 0; i < 12 && !(await metro()).aboard; i++) { await press('KeyE'); await step(4); }
  for (let i = 0; i < 40 && !/driver/i.test(await prompt()); i++) { await page.evaluate(() => window.__KAIRO__.metroWalk(1, window.__KAIRO__.metro.at.v < -0.2 ? 1 : 0)); await step(4); }
  await page.evaluate(() => window.__KAIRO__.metroWalk(0, 0));
  await check("offers the driver's seat", /driver/i.test(await prompt()));
  await press('KeyE');
  await check('is driving', (await metro()).driving);
  await step(20);
  await shot('cab');
  await press('KeyR');
  await step(100);
  await check('the pantograph folds', (await metro()).trains.some((t) => t.pantograph === 0));
  await press('KeyF');
  await step(50);
  await press('KeyW');
  await check('no traction without it', (await page.evaluate(() => window.__KAIRO__.cab.notch)) <= 0);
  await press('KeyR');
  await step(100);
  let top = 0, tried = false;
  let bridge = false;
  for (let i = 0; i < 900; i++) {
    const cab = await page.evaluate(() => window.__KAIRO__.cab);
    if (!cab) break;
    top = Math.max(top, cab.speed);
    if (!tried && cab.speed > 5) {
      tried = true;
      await press('KeyE');
      await check('cannot leave the cab on the move', (await metro()).driving);
    }
    if (!bridge && cab.distance < 260) {
      bridge = true;
      await shot('driving');
      await press('KeyC');
      await step(6);
      await shot('driving-outside');
      await press('KeyC');
    }
    if (cab.distance < 2.5 && cab.speed === 0) break;
    const want = Math.min(cab.limit - 0.5, Math.sqrt(2 * 0.7 * Math.max(0, cab.distance - 0.5)));
    const notch = cab.speed < want - 0.5 ? 4 : cab.speed > want ? -3 : 0;
    const codes = Array.from({ length: Math.abs(notch - cab.notch) }, () => (notch > cab.notch ? 'KeyW' : 'KeyS'));
    await page.evaluate((list) => { for (const code of [...list, 'KeyQ']) dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); window.__KAIRO__.stepSimulation(6, 0.05); }, codes);
  }
  await press('KeyF');
  await step(60);
  await check(`drove to the island, reaching ${(top * 3.6).toFixed(0)} km/h`, (await metro()).trains.some((t) => t.stop === 'm1-island' && t.doors === 1) && (await at())[0] > 380);
  await press('KeyE');
  await check('leaves the seat there', !(await metro()).driving && (await metro()).aboard);
  // And back the other way: take the seat at the island and drive the return.
  // The train turns back here, so the cab for the return is at its west end: step off, walk down
  // the platform and board there.
  for (let i = 0; i < 40 && (await metro()).aboard; i++) { await page.evaluate(() => window.__KAIRO__.metroWalk(0, -1)); await step(4); }
  await page.evaluate(() => window.__KAIRO__.metroWalk(0, 0));
  await check('steps off at the island', !(await metro()).aboard);
  await until(open('m1-island'), 200);
  await put(ISLAND.x - 25.8, 9.1, ISLAND.z - 3.4);
  for (let i = 0; i < 12 && !(await metro()).aboard; i++) { await press('KeyE'); await step(4); }
  for (let i = 0; i < 40 && !/driver/i.test(await prompt()); i++) { await page.evaluate(() => window.__KAIRO__.metroWalk(-1, window.__KAIRO__.metro.at.v < -0.2 ? 1 : 0)); await step(4); }
  await page.evaluate(() => window.__KAIRO__.metroWalk(0, 0));
  await check('offers the cab for the return', /driver/i.test(await prompt()) && (await at())[0] < 420);
  await press('KeyE');
  await check('takes the seat again for the return', (await metro()).driving);
  await step(20);
  const start = await page.evaluate(() => window.__KAIRO__.cab);
  console.log('return cab', JSON.stringify(start), JSON.stringify((await metro()).trains));
  await shot('return-cab');
  await press('KeyF');
  await step(60);
  let back = 0;
  for (let i = 0; i < 1400; i++) {
    const cab = await page.evaluate(() => window.__KAIRO__.cab);
    if (!cab) break;
    back = Math.max(back, cab.speed);
    if (cab.distance < 2.5 && cab.speed === 0 && (await at())[0] < 200) break;
    const want = Math.min(cab.limit - 0.5, Math.sqrt(2 * 0.7 * Math.max(0, cab.distance - 0.5)));
    const notch = cab.speed < want - 0.5 ? 4 : cab.speed > want ? -3 : 0;
    const codes = Array.from({ length: Math.abs(notch - cab.notch) }, () => (notch > cab.notch ? 'KeyW' : 'KeyS'));
    await page.evaluate((list) => { for (const code of [...list, 'KeyQ']) dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); window.__KAIRO__.stepSimulation(6, 0.05); }, codes);
  }
  await press('KeyF');
  await step(60);
  console.log('return end', JSON.stringify(await page.evaluate(() => window.__KAIRO__.cab)), JSON.stringify((await metro()).trains));
  await check(`drove back to Central, reaching ${(back * 3.6).toFixed(0)} km/h`, (await metro()).trains.some((t) => t.stop === 'm1-central' && t.doors === 1) && (await at())[0] < 200);
  await shot('return-arrived');
  await press('KeyE');
  await check('leaves the seat at Central', !(await metro()).driving && (await metro()).aboard);
  await step(40);
  // Saved on the train: the game opens again outside the station.
  await page.reload();
  await boot();
  await step(20);
  await check('a game closed on the train opens at the station', (await at())[0] < 200 && (await at())[1] < 1 && !(await metro()).aboard);
}

if (part === 'phone') {
  const interact = async () => { await page.locator('#w-touch button[data-action="interact"]').dispatchEvent('pointerdown'); await step(2); };
  // A real touch at the middle of the button, so anything lying over it would take it instead.
  const desk = async (code) => { const b = await box(`#w-desk button[data-desk="${code}"]`); await page.touchscreen.tap((b.x + b.right) / 2, (b.y + b.bottom) / 2); await step(2); };
  const box = (sel) => page.evaluate((q) => { const e = document.querySelector(q); const r = e?.getBoundingClientRect(); return r && r.width ? { x: r.x, y: r.y, right: r.right, bottom: r.bottom } : null; }, sel);
  const onScreen = (b) => b && b.x >= 0 && b.y >= 0 && b.right <= page.viewportSize().width && b.bottom <= page.viewportSize().height;
  // A car on the ground right under the platform, 9 m below, is out of reach.
  await put(CENTRAL.x - 25, 9.1, CENTRAL.z);
  const got = await page.evaluate(([x, z]) => {
    window.__KAIRO__.standCar(x, z);
    document.querySelector('#w-touch button[data-action="interact"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    return window.__KAIRO__.isDriving;
  }, [CENTRAL.x - 25, CENTRAL.z]);
  await check('Interact on the platform leaves the car below alone', !got && (await at())[1] > 9);
  await until(open('m1-central'), 200);
  await put(CENTRAL.x + 25.8, 9.1, CENTRAL.z + 3.4);
  const apart = (a, b) => a && b && (a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y);
  const strip = await box('#w-metro');
  await check('the metro strip stands clear of the minimap and the menu', apart(strip, await box('#w-minimap')) && apart(strip, await box('#w-touch-menu')) && apart(strip, await box('#w-plain')));
  await step(30);
  await shot('phone-platform');
  if (!(await metro()).aboard) await interact();
  await check('Interact boards the train', (await metro()).aboard);
  await check("offers the driver's seat", /driver/i.test(await prompt()));
  await interact();
  await check('takes the seat', (await metro()).driving);
  await step(4);
  await check('the desk fits, and the walking controls make way', onScreen(await box('#w-cab')) && onScreen(await box('#w-desk')) && apart(await box('#w-cab'), await box('#w-desk')) && !(await box('#w-touch .joy')));
  await check('the message fits and names no key', onScreen(await box('#w-toast')) && !/\b[A-Z] (shuts|gives)/.test(await page.locator('#w-toast').textContent()));
  await shot('phone-cab');
  await desk('KeyG');
  await check('Leave gives up the seat', !(await metro()).driving && (await metro()).aboard);
  await interact();
  await check('and it can be taken again', (await metro()).driving);
  await desk('KeyR');
  await step(100);
  await check('the pantograph folds', (await metro()).trains.some((t) => t.pantograph === 0));
  await desk('KeyR');
  await step(100);
  await desk('KeyT');
  await step(50);
  let far = false;
  for (let i = 0; i < 900; i++) {
    const cab = await page.evaluate(() => window.__KAIRO__.cab);
    if (!cab || (cab.distance < 2.5 && cab.speed === 0)) break;
    if (!far && cab.distance < 230) { far = true; await shot('phone-driving'); }
    const want = Math.min(cab.limit - 0.5, Math.sqrt(2 * 0.7 * Math.max(0, cab.distance - 0.5)));
    const notch = cab.speed < want - 0.5 ? 4 : cab.speed > want ? -3 : 0;
    const codes = Array.from({ length: Math.abs(notch - cab.notch) }, () => (notch > cab.notch ? 'KeyW' : 'KeyS'));
    await page.evaluate((list) => { for (const code of [...list, 'KeyQ']) document.querySelector(`#w-desk button[data-desk="${code}"]`).click(); window.__KAIRO__.stepSimulation(6, 0.05); }, codes);
  }
  await desk('KeyT');
  await step(60);
  await check('drove to the island by the buttons', (await at())[0] > 380 && (await metro()).trains.some((t) => t.stop === 'm1-island' && t.doors === 1));
  await desk('KeyG');
  await check('leaves the seat there, with the walking controls back', !(await metro()).driving && (await metro()).aboard && Boolean(await box('#w-touch .joy')));
}

if (part === 'flight') {
  // The passenger flight to the island and home, by the game's own camera.
  const { CHECK_IN, GATE, ISLAND_BOARD } = await import('../src/data/airportPlan.ts');
  const flight = () => page.evaluate(() => { const f = window.__KAIRO__.passengerFlight; return f && { x: f.x, y: f.y, z: f.z, phase: f.phase }; });
  const line = (await import('../src/data/metroPlan.ts')).CENTRE.points;
  const off = (f) => Math.min(...line.map(([x, z]) => Math.hypot(x - f.x, z - f.z)));
  await put(CHECK_IN.x, 0.16, CHECK_IN.z);
  await press('KeyE');
  for (const [name, from] of [['out', GATE], ['home', ISLAND_BOARD]]) {
    await put(from.x, 0.16, from.z);
    await step(4);
    await press('KeyE');
    let low = Infinity, near = Infinity, seen = false;
    for (let i = 0, f; i < 4000 && (f = await flight()); i++) {
      const d = off(f);
      near = Math.min(near, d);
      if (d < 40) low = Math.min(low, f.y);
      if (!seen && (name === 'out' ? d < 60 : f.phase === 'takeoff' && f.y > 6)) { seen = true; await shot(`flight-${name}`); }
      if (name === 'out' && f.phase === 'landing' && f.x < 560 && seen !== 'landing') { seen = 'landing'; await shot('flight-landing'); }
      await step(d < 75 && f.y > 1 ? 4 : 20);
    }
    await check(`the flight ${name} stays clear of the bridge (${low === Infinity ? `never within ${near.toFixed(0)} m` : `${low.toFixed(0)} m up over it`})`, low > 47 && near < Infinity);
  }
}

if (part === 'views' && shots) {
  const look = async (name, hour, weather, from, to, fov) => {
    await page.evaluate(([h, w, a, b, f]) => { window.__KAIRO__.setClock(h); window.__KAIRO__.setWeather(w); window.__KAIRO__.lookFrom(a, b, f); }, [hour, weather, from, to, fov]);
    await step(30, 0.2);
    counts[name] = await page.evaluate(() => [window.__KAIRO__.drawCalls, window.__KAIRO__.triangles]);
    await page.screenshot({ path: `${shots}/${name}.png` });
  };
  await put(150, 0.16, -80);
  const counts = {};
  await until((m) => m.trains.some((t) => t.stop === 'm1-island' && t.phase === 'running' && t.s > 70), 120);
  await look('dusk-rain', 19, 'rain', [205, 12, -84], [150, 11.2, -96], 48);
  await look('day-station', 13, 'sunny', [58, 15, -58], [112, 8, -94], 55);
  await look('bridge', 17.6, 'cloudy', [205, 26, 95], [268, 10, 10], 58);
  await look('island-terminal', 10, 'sunny', [375, 22, 172], [420, 9, 126], 55);
  await put(110, 9.1, -91);
  await look('platform-night', 20.5, 'rain', [88, 11, -90.8], [116, 9.6, -89.5], 60);
  await put(60, 0.16, -60);
  await look('ring', 13, 'sunny', [40, 20, -50], [60, 13, -78], 55);
  console.log(JSON.stringify(counts));
}

const info = await page.evaluate(() => ({ calls: window.__KAIRO__.drawCalls, triangles: window.__KAIRO__.triangles }));
console.log(JSON.stringify(info), errors.length ? `console errors: ${errors.slice(0, 4).join(' | ')}` : 'no console errors');
await browser.close();
console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
assert.ok(results.every(Boolean) && !errors.length);
