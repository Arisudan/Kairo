/**
 * The road network in the running game: a player drives it with the real keys, then the town's own
 * traffic runs for some minutes while its progress is watched.
 *   node scripts/qa_roads.mjs '<url>?qa' [folder for pictures] [drive | traffic | downtown]
 * `downtown` watches the traffic from beside a junction there: cars far from the player skip the signals.
 * GPU=1 draws on the machine's own graphics through Vulkan instead of in software.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4321/Kairo/', folder = '', only = ''] = process.argv.slice(2);
const MINUTES = 5;
if (folder) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch(process.env.GPU
  ? { channel: 'chromium', args: ['--use-angle=vulkan', '--enable-features=Vulkan'] }
  : { args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: only === 'traffic' ? { width: 640, height: 360 } : { width: 960, height: 540 } });
await page.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.locator('#entry-play').click({ timeout: 90_000 });
await page.waitForFunction(() => window.__KAIRO__?.playerPlayable, null, { timeout: 120_000 });
await page.locator('#w-mode-adv').click();
await page.waitForFunction(() => window.__KAIRO__.authoredAvatarReady, null, { timeout: 120_000 });
await page.evaluate(() => window.__KAIRO__.setManualStepping(true));

/** Takes the nearest car, wherever it is. */
const board = () => page.evaluate(async () => {
  const K = window.__KAIRO__;
  const tap = (code) => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); };
  for (let i = 0; i < 20 && !K.isDriving; i++) {
    const car = K.cars.find((c) => c.id === 'car_bridge_sedan');
    K.teleportPlayer(car.pos[0] + 1.9, car.pos[1]);
    K.stepSimulation(1, 0.05);
    tap('KeyF');
    K.stepSimulation(2, 0.05);
  }
  return K.isDriving;
});
/** Drives by key along `route`; returns where it got to and how often it was brought to a stand. */
const drive = (route) => page.evaluate(async (route) => {
  const K = window.__KAIRO__;
  const held = new Set();
  const press = (code, on) => {
    if (on === held.has(code)) return;
    held[on ? 'add' : 'delete'](code);
    document.body.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }));
  };
  let [x, , z] = K.playerPos;
  let yaw = null;
  let stands = 0;
  let still = 0;
  let steps = 0;
  for (const [tx, tz] of route) {
    while (Math.hypot(tx - x, tz - z) > 4) {
      if (++steps > 1100) {
        for (const c of [...held]) press(c, false);
        const near = K.cars.filter((c) => Math.hypot(c.pos[0] - x, c.pos[1] - z) < 14).map((c) => `${c.id} ${c.pos.map((v) => v.toFixed(1))}`);
        return { done: false, at: [x, z], stands, near };
      }
      const want = Math.atan2(tx - x, tz - z);
      const off = yaw === null ? 0 : Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
      // Hangs back behind whatever is ahead in the same lane, as a driver would.
      const queue = yaw !== null && K.cars.some((c) => {
        const [dx, dz] = [c.pos[0] - x, c.pos[1] - z];
        const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        return ahead > 1 && ahead < 13 && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 2.4;
      });
      press('KeyW', !queue && (Math.abs(off) < 0.3 || steps % 2 === 0 || still > 3));
      press('KeyA', off > 0.1);
      press('KeyD', off < -0.1);
      K.stepSimulation(3, 0.04);
      const [nx, , nz] = K.playerPos;
      const moved = Math.hypot(nx - x, nz - z);
      if (moved > 0.06) { yaw = Math.atan2(nx - x, nz - z); still = 0; } else if (!queue && ++still === 9) stands++;
      [x, z] = [nx, nz];
      // The signals live in a worker, which only answers when the page lets go.
      if (steps % 3 === 0) await new Promise((r) => setTimeout(r, 4));
    }
  }
  for (const code of [...held]) press(code, false);
  return { done: true, at: [x, z], stands, seconds: steps * 0.12 };
}, route);
// Software drawing can take minutes over one picture; a missed picture is not a road fault.
const shot = async (name) => {
  if (folder) await page.screenshot({ path: `${folder}/${name}.jpg`, type: 'jpeg', quality: 86, timeout: 180_000 }).catch((e) => console.log(`note no picture ${name}: ${e.message.split('\n')[0]}`));
};

let failed = 0;
try {
  if (only !== 'traffic' && only !== 'downtown') {
    assert.ok(await board(), 'could not get into a car');
    // Onto the main road wherever the car was, westward past two junctions, north over the railway and round downtown.
    const put = await page.evaluate(() => {
      const K = window.__KAIRO__;
      const tap = (code) => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); };
      tap('KeyF');
      K.stepSimulation(2, 0.05);
      const ok = K.parkCar?.('car_bridge_sedan', 88, -36.3, -Math.PI / 2);
      K.teleportPlayer(88, -33.4);
      K.stepSimulation(1, 0.05);
      tap('KeyF');
      K.stepSimulation(2, 0.05);
      return ok && K.isDriving;
    });
    assert.ok(put, 'open the page with ?qa');
    const legs = {
      'main road, westbound': [[60, -36.3], [40, -36.3]],
      'through the quarter': [[24, -36.3], [0, -39.8], [-20, -39.8]],
      'right turn to the airport road': [[-34, -40], [-40.5, -48], [-40.5, -80]],
      'over the railway, and right on to the harbour boulevard': [[-40.5, -150], [-40.5, -263], [-35, -267], [-18, -267], [44, -267]],
      'left, up through the towers': [[52, -273], [53, -290], [53, -418]],
      'left again, and across the airport road': [[46, -428], [-20, -428], [-60, -428], [-114, -428]],
      'down past the marina homes and back to the harbour boulevard': [[-122.8, -421], [-123, -400], [-123, -278], [-116, -267], [-52, -267]],
      'right, on to the airport road southbound': [[-36, -266.5], [-30.3, -258], [-30.3, -200], [-30.3, -150]],
      'back, and left on to the main road': [[-30.3, -100], [-30.3, -58], [-24, -50], [10, -50]],
      'right, across, into the side street': [[4, -46.5], [14.5, -37], [14.1, -24]].slice(1),
    };
    let last = [88, -36.3];
    for (const [name, corners] of Object.entries(legs)) {
      // Long straights get an aim point every 15 m, so that small errors do not add up to a lane.
      const route = corners.flatMap(([x, z]) => {
        const [fx, fz] = last;
        const n = Math.max(1, Math.ceil(Math.hypot(x - fx, z - fz) / 15));
        last = [x, z];
        return Array.from({ length: n }, (_, i) => [fx + ((x - fx) * (i + 1)) / n, fz + ((z - fz) * (i + 1)) / n]);
      });
      const run = await drive(route);
      console.log(`${run.done ? 'ok  ' : 'FAIL'} ${name}: ${run.done ? `${run.seconds.toFixed(0)} s` : `stopped at ${run.at.map((v) => v.toFixed(1))}`}, brought to a stand ${run.stands} times`);
      await shot(`player-${Object.keys(legs).indexOf(name)}`);
      // Every later leg starts where this one should have ended.
      if (!run.done) { failed = 1; console.log(`     beside ${run.near.join('; ')}`); break; }
    }
    // The two ends the legs above do not reach, each from a fresh start: the sea bridge to the
    // island, and the cargo road from the main road, over the railway, to the port.
    const far = {
      'over the sea bridge to the island': { from: [130, -50, Math.PI / 2], route: [[158, -46], [250, -46], [338, -46], [345, -39], [345, 20], [345, 82], [350, 88], [365, 88]] },
      'cargo road, from the main road over the railway': { from: [125, -46.5, Math.PI / 2], route: [[144, -46.5], [153.5, -58], [153.5, -104]] },
      'cargo road, on across the line': { from: [153.5, -104, Math.PI], route: [[153.5, -140]] },
      'cargo road, causeway to the port': { from: [156, -150, Math.PI], route: [[156, -210], [156, -284], [220, -284], [295, -284]] },
    };
    for (const [name, { from, route }] of Object.entries(far)) {
      const ready = await page.evaluate(([x, z, yaw]) => {
        const K = window.__KAIRO__;
        const tap = (code) => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); };
        if (K.isDriving) tap('KeyF');
        K.stepSimulation(2, 0.05);
        const ok = K.parkCar('car_bridge_sedan', x, z, yaw);
        K.teleportPlayer(x + 1.9, z);
        K.stepSimulation(1, 0.05);
        tap('KeyF');
        K.stepSimulation(2, 0.05);
        return ok && K.isDriving;
      }, from);
      const run = ready ? await drive(route) : { done: false, at: from, stands: 0 };
      console.log(`${run.done ? 'ok  ' : 'FAIL'} ${name}: ${run.done ? `${run.seconds.toFixed(0)} s` : `stopped at ${run.at.map((v) => v.toFixed(1))}`}, brought to a stand ${run.stands} times`);
      if (!run.done) failed = 1;
      await shot(`player-${Object.keys(far).indexOf(name) + Object.keys(legs).length}`);
    }
  }
  if (only !== 'drive') {
    // The town's own traffic, with the player out of the way.
    const flow = await page.evaluate(async ([minutes, spot]) => {
      const K = window.__KAIRO__;
      K.teleportPlayer(...spot);
      const at = new Map(K.cars.map((c) => [c.id, { pos: c.pos, metres: 0, still: 0, longest: 0 }]));
      for (let i = 0; i < minutes * 60; i++) {
        // The signals live in a worker, which only answers when the page lets go.
        for (let k = 0; k < 4; k++) {
          K.stepSimulation(5, 0.05);
          await new Promise((r) => setTimeout(r, 4));
        }
        for (const c of K.cars) {
          const seen = at.get(c.id);
          const moved = Math.hypot(c.pos[0] - seen.pos[0], c.pos[1] - seen.pos[1]);
          seen.metres += moved;
          seen.still = moved < 0.05 ? seen.still + 1 : 0;
          seen.longest = Math.max(seen.longest, seen.still);
          seen.pos = c.pos;
        }
      }
      return [...at].map(([id, s]) => ({ id, metres: Math.round(s.metres), longest: s.longest }));
    }, [MINUTES, only === 'downtown' ? [-20, -290] : [-60, 42]]);
    const running = flow.filter((c) => c.metres > 0);
    for (const c of running) {
      const ok = c.metres > MINUTES * 60 && c.longest < 90;
      if (!ok) failed = 1;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.id}: ${c.metres} m in ${MINUTES} min, longest stand ${c.longest} s`);
    }
    assert.ok(running.length >= 8, `only ${running.length} vehicles moved`);
  }
  assert.deepEqual(errors, []);
} catch (error) {
  failed = 1;
  console.log(`FAIL ${error.message}`);
  await shot('failure');
}
await browser.close();
process.exit(failed);
