/**
 * Boards and flies the airport's craft in a browser with real key presses, and checks what happens.
 *   node scripts/qa_fleet.mjs <url> [part,part] [folder for pictures]
 * Parts: hangars, boarding, helicopter, headland, hill, airliner, jet, tour, hop, cars. The simulation is stepped,
 * half a second a frame, so a five-minute flight takes seconds. Needs Chromium; HEADED=1 shows it.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4321/Kairo/', only = '', folder = ''] = process.argv.slice(2);
if (folder) mkdirSync(folder, { recursive: true });
// Full Chromium rather than the headless shell, which runs out of memory on slow frames; see `qa_airport_facilities.mjs`.
const browser = await chromium.launch({ channel: 'chromium', headless: !process.env.HEADED });
const context = await browser.newContext({ viewport: { width: 1440, height: 810 } });
await context.addInitScript(() => {
  localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' }));
  Element.prototype.requestPointerLock = () => Promise.resolve();
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.locator('#entry-play').click({ timeout: 90_000 });
await page.waitForFunction(() => window.__KAIRO__?.playerPlayable, null, { timeout: 120_000 });
await page.locator('#w-mode-adv').click();
await page.waitForTimeout(2500);

await page.evaluate(() => {
  const K = () => window.__KAIRO__;
  const down = new Set();
  const send = (type, code) => document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const press = (code, on) => {
    if (on === down.has(code)) return;
    if (on) down.add(code);
    else down.delete(code);
    send(on ? 'keydown' : 'keyup', code);
  };
  const clear = () => [...down].forEach((c) => press(c, false));
  const tap = (code) => { send('keydown', code); send('keyup', code); };
  /** Runs the game on, up to `s` seconds or until `each` says true; returns how long it took. */
  const run = async (s, each) => {
    const n = Math.round(s / 0.05);
    let [i, done] = [0, null];
    while (i < n && done === null) {
      if (each?.(i) === true) return i * 0.05;
      K().stepSimulation(Math.min(10, n - i), 0.05, () => {
        i++;
        if (done === null && i < n && each?.(i) === true) done = i * 0.05;
      });
      // The browser has to be let in now and then: frames drawn without a pause pile up.
      await new Promise((r) => requestAnimationFrame(r));
    }
    return done ?? s;
  };
  const craft = (id) => K().fleet.crafts.find((c) => c.id === id);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  /** Holds a heading with the A and D keys, tapping them the shorter the nearer it is. */
  const steer = (c, yaw, i, soft = 0.03) => {
    const e = wrap(yaw - c.yaw);
    const on = Math.abs(e) > soft * 0.4 && (i % 8) / 8 < Math.min(1, Math.abs(e) / (soft * 8));
    press('KeyA', on && e > 0);
    press('KeyD', on && e < 0);
  };
  const taxi = async (id, way) => {
    for (const [x, z] of way) {
      const t = await run(150, (i) => {
        const c = craft(id);
        if (Math.hypot(x - c.x, z - c.z) < 5) return true;
        steer(c, Math.atan2(x - c.x, z - c.z), i, 0.05);
        press('KeyW', c.speed < 5.5 && c.spin < 0.2);
        press('KeyS', c.spin > 0.27);
      });
      if (t >= 150) throw new Error(`${id} never reached ${x},${z}: ${JSON.stringify(craft(id))}; flights ${JSON.stringify(K().flight)}; ${document.getElementById('w-toast')?.textContent}`);
    }
    clear();
  };
  let last = 0;
  const climbAt = (c, aim, slack) => {
    const rise = (c.y - last) / 0.05;
    last = c.y;
    press('ArrowUp', rise < aim - slack);
    press('ArrowDown', rise > aim + slack);
  };
  const limit = (v, m) => Math.max(-m, Math.min(m, v));
  /** Off towards the west, round over the sea, and down on the same runway. */
  const takeOff = (id, fast) => run(60, (i) => {
    const c = craft(id);
    press('KeyW', true);
    press('ArrowUp', c.speed > fast * 0.95);
    steer(c, -Math.PI / 2 + (c.state === 'airborne' ? 0 : limit((c.z + 877.5) * -0.02, 0.2)), i, 0.02);
    return c.state === 'airborne' && c.y > 30;
  });
  const legs = async (id, fast, way) => {
    for (const [x, z, h] of way) await run(150, (i) => {
      const c = craft(id);
      if (Math.hypot(x - c.x, z - c.z) < 260 || !K().fleet.aboard) return true;
      steer(c, Math.atan2(x - c.x, z - c.z), i, 0.08);
      climbAt(c, limit((h - c.y) * 0.15, 5), 1);
      press('KeyW', c.speed < fast * 1.25);
      press('KeyS', c.speed > fast * 1.4);
    });
    clear();
  };
  const land = async (id, fast) => {
    await run(120, (i) => {
      const c = craft(id);
      if (c.state !== 'airborne') return true;
      steer(c, -Math.PI / 2 + limit((c.z + 877.5) * -0.005, 0.35), i, 0.03);
      const glide = Math.max(0, (c.x - 520) * 0.09);
      climbAt(c, c.y < 14 ? -1.4 : Math.max(-7, Math.min(3, (glide - c.y) * 0.4)), 0.6);
      press('KeyW', c.speed < fast * 1.25 && c.y > 8);
      press('KeyS', c.speed > fast * 1.4 || c.y < 8);
    });
    clear();
    press('Space', true);
    await run(45, () => craft(id).speed < 0.1);
    clear();
  };
  window.__QA_FLEET__ = { K, press, clear, tap, run, craft, steer, taxi, takeOff, legs, land };
});

const ev = (fn, arg) => page.evaluate(fn, arg);
const run = (s) => ev((s) => window.__QA_FLEET__.run(s), s);
const tap = (code) => ev((c) => window.__QA_FLEET__.tap(c), code);
const fleet = () => ev(() => window.__KAIRO__.fleet);
const craft = (id) => ev((id) => window.__QA_FLEET__.craft(id), id);
const shot = async (name, settle = 1.2) => {
  if (!folder) return;
  await run(settle);
  await page.screenshot({ path: `${folder}/${name}.jpg`, type: 'jpeg', quality: 82 });
};
const stand = async (x, z, face, wait = 2500) => {
  await ev(([x, z, f]) => { window.__KAIRO__.teleportPlayer(x, z); window.__KAIRO__.faceCamera(f, 0); }, [x, z, face]);
  await run(6);
  if (folder) await page.waitForTimeout(wait);
  await ev((f) => window.__KAIRO__.faceCamera(f, 0), face);
};
const menu = async (name) => {
  await tap('KeyE');
  await run(0.2);
  assert.equal((await fleet()).panel, true, `${name}: no menu came up`);
  return page.locator('#w-vehicle .v-choices button').allTextContents();
};
/** Walks up, chooses from the menu, and waits to be seated. */
const board = async (id, x, z, face, key, word) => {
  await stand(x, z, face);
  const labels = await menu(id);
  assert.match(labels[Number(key) - 1], word, `${id} offers ${labels}`);
  await tap(`Digit${key}`);
  await run(0.4);
  assert.equal((await fleet()).walking, true, `${id}: not walked to`);
  assert.ok(await ev(async () => (await window.__QA_FLEET__.run(15, () => { const f = window.__KAIRO__.fleet; return f.aboard && !f.walking; })) < 15), `${id}: never seated`);
};
const leave = async (id, key) => {
  await menu(id);
  await tap(`Digit${key}`);
  await run(9);
  const f = await fleet();
  assert.equal(f.aboard, null, `${id}: still aboard`);
  const at = await ev(() => window.__KAIRO__.playerPos);
  assert.ok(await ev(([x, , z]) => window.__KAIRO__.isWalkable(x, z), at), `${id}: put down at ${at}`);
};
/** Tows a helicopter out, flies it to a place and sets it down there. */
const setDown = async (id, x, z, within = 12) => {
  await ev(async ([id, x, z, within]) => {
    const S = window.__QA_FLEET__;
    S.press('KeyW', true);
    await S.run(40, () => S.craft(id).z < -700);
    S.clear();
    await S.run(1);
    S.press('ArrowUp', true);
    await S.run(60, () => S.craft(id).y > 90);
    S.clear();
    await S.run(180, (i) => {
      const c = S.craft(id);
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < within && c.speed < 2) return true;
      S.steer(c, d > 6 ? Math.atan2(x - c.x, z - c.z) : c.yaw, i, 0.06);
      const want = Math.min(40, d * 0.2);
      S.press('KeyW', Math.sin(c.yaw) * (x - c.x) + Math.cos(c.yaw) * (z - c.z) > 1 && c.speed < want);
      S.press('Space', c.speed > want * 1.2 + 0.5);
    });
    S.clear();
    S.press('Space', true);
    await S.run(3);
    S.clear();
    S.press('ArrowDown', true);
    await S.run(90, () => S.craft(id).state !== 'airborne');
    S.clear();
    await S.run(2);
  }, [id, x, z, within]);
};
const signIn = async () => {
  await stand(-445, -656.8, 0, 500);
  if (!(await fleet()).cleared) await tap('KeyE');
  assert.equal((await fleet()).cleared, true, 'could not sign in at the guard post');
};
const PI = Math.PI;

const parts = {
  /** Every craft stands clear, and the doors of every hangar run back for a visitor. */
  async hangars() {
    if (folder) {
      await stand(150, -735, 0, 9000);
      await stand(-570, -712, 0, 9000);
      await stand(462, -706, 0, 9000);
    }
    if (folder) for (const [name, from, to] of [['layout', [-120, 330, -1120], [-90, 0, -700]], ['layout-west', [-520, 120, -900], [-575, 0, -660]], ['layout-gates', [60, 95, -860], [40, 0, -690]], ['layout-east', [420, 110, -880], [400, 0, -690]]]) {
      await ev(([x, z]) => window.__KAIRO__.teleportPlayer(x, z), [to[0], to[2] - 45]);
      await run(3);
      await page.addStyleTag({ content: '.qa-bare body > *:not(:has(canvas)):not(canvas) { visibility: hidden !important; }' });
      await ev(([from, to]) => { document.documentElement.classList.add('qa-bare'); window.__KAIRO__.viewFrom(from, to, 58); }, [from, to]);
      await page.screenshot({ path: `${folder}/${name}.jpg`, type: 'jpeg', quality: 82 });
      await ev(() => document.documentElement.classList.remove('qa-bare'));
    }
    for (const c of (await fleet()).crafts) assert.ok(c.clear && c.home, `${c.id} does not stand clear`);
    for (const [i, x] of [-662, -616, -570, -524, -478].entries()) {
      await stand(x - 8, -662, 0.5, 1200);
      await shot(`hangar-${i + 1}`);
      assert.equal((await fleet()).doors[i][1], 1, `hangar ${i + 1} stays shut`);
    }
    for (const [i, x] of [432, 462, 492].entries()) {
      await stand(x - 7, -663, 0.5, 1200);
      await shot(`heliport-bay-${i + 1}`);
      assert.equal((await fleet()).doors[5 + i][1], 1, `bay ${i + 1} stays shut`);
    }
  },
  /** On foot to each craft in turn, in, and out again. */
  async boarding() {
    await signIn();
    for (const [id, x, z, face] of [['kairo-auralis', 166, -698, -1.6], ['kairo-caelora', -84, -699, -1.6], ['kairo-lumera', 104, -711, -1.6], ['kairo-solenne', 290, -699, -0.9], ['kairo-pelora', 324, -696, -1.6],
      ['wing-zephrin', -665, -656, 0.8], ['wing-umbrix', -619.5, -657, 0.8], ['wing-draxen', -573.5, -657, 0.8], ['wing-veylan', -527.5, -657, 0.8], ['wing-isken', -481, -656, 0.8],
      ['heli-sival', 427, -656, 0.6], ['heli-tulva', 457, -656, 0.6], ['heli-orrin', 486, -655, 0.6]]) {
      await stand(x, z, face, 1500);
      const labels = await menu(id);
      await shot(`menu-${id}`, 0.1);
      const own = await page.locator('#w-vehicle h2').textContent();
      assert.ok(labels.some((l) => /Enter/.test(l)) && labels.some((l) => /Pilot/.test(l)), `${id}: ${labels}`);
      assert.equal(labels.some((l) => /passenger/.test(l)), !id.startsWith('wing-'), `${id}: ${labels}`);
      await tap('Digit1');
      await run(1.6);
      await shot(`boarding-${id}`, 0.05);
      await run(11);
      assert.equal((await fleet()).aboard, id, `${own}: not aboard`);
      await shot(`aboard-${id}`);
      const inside = await menu(id);
      await leave(id, await (async () => { await tap('Escape'); return inside.findIndex((l) => /Exit/.test(l)) + 1; })());
      await shot(`left-${id}`, 0.1);
    }
  },
  async helicopter() {
    const id = 'heli-sival';
    await board(id, 427, -656, 0.6, 2, /Pilot/);
    await ev(async (id) => { const S = window.__QA_FLEET__; S.press('ArrowUp', true); await S.run(6); S.clear(); }, id);
    assert.equal((await craft(id)).spin, 0, 'the rotor turned under the roof');
    await ev(async (id) => { const S = window.__QA_FLEET__; S.press('KeyW', true); await S.run(40, () => S.craft(id).z < -700); S.clear(); await S.run(1); S.press('ArrowUp', true); await S.run(30, () => S.craft(id).y > 25); S.clear(); await S.run(6); }, id);
    const hover = await craft(id);
    await run(5);
    const later = await craft(id);
    assert.ok(hover.y > 20 && Math.abs(later.y - hover.y) < 0.5 && Math.hypot(later.x - hover.x, later.z - hover.z) < 1, 'it does not hold its hover');
    await shot('helicopter-hover', 0.1);
    await ev(async () => { const S = window.__QA_FLEET__; S.press('KeyW', true); await S.run(8); S.press('KeyD', true); await S.run(4); S.clear(); });
    assert.ok((await craft(id)).speed > 15);
    await shot('helicopter-forward', 0.1);
    await tap('KeyC');
    await shot('helicopter-pilot');
    await tap('KeyC');
    await tap('KeyC');
    await ev(async (id) => {
      const S = window.__QA_FLEET__;
      const [x, z] = [462, -728];
      S.press('Space', true);
      await S.run(8);
      S.clear();
      await S.run(180, (i) => {
        const c = S.craft(id);
        const d = Math.hypot(x - c.x, z - c.z);
        if (d < 3 && c.speed < 1.5) return true;
        S.steer(c, d > 6 ? Math.atan2(x - c.x, z - c.z) : c.yaw, i, 0.06);
        const want = Math.min(25, d * 0.22);
        S.press('KeyW', Math.sin(c.yaw) * (x - c.x) + Math.cos(c.yaw) * (z - c.z) > 1 && c.speed < want);
        S.press('Space', c.speed > want * 1.2 + 0.5);
      });
      S.clear();
      S.press('Space', true);
      await S.run(3);
      S.clear();
      S.press('ArrowDown', true);
      await S.run(60, () => S.craft(id).state !== 'airborne');
      S.clear();
    }, id);
    const down = await craft(id);
    assert.ok(down.state === 'occupied' && Math.hypot(down.x - 462, down.z + 728) < 5, `it came down at ${down.x},${down.z}`);
    await shot('helicopter-landed');
    await leave(id, 2);
  },
  /** Lands on the wooded headland, where nobody can walk, and gets out. */
  async headland() {
    const id = 'heli-orrin';
    await board(id, 486, -655, 0.6, 2, /Pilot/);
    await setDown(id, -50, -1210);
    const down = await craft(id);
    assert.ok(down.state === 'occupied' && down.y > 5, `not down on the headland: ${JSON.stringify(down)}`);
    await menu(id);
    await tap('Digit2');
    await page.waitForTimeout(1500);
    await run(2);
    assert.equal((await fleet()).aboard, null);
    assert.equal((await craft(id)).home, true, 'it was not brought back');
    const at = await ev(() => window.__KAIRO__.playerPos);
    assert.ok(await ev(([x, , z]) => window.__KAIRO__.isWalkable(x, z), at), `put down at ${at}`);
  },
  /** Lands on the park hill in town, where E and the prompt have to work well above the flat ground. */
  async hill() {
    const id = 'heli-sival';
    const prompt = () => ev(() => { const p = document.getElementById('w-prompt'); return p.classList.contains('on') ? p.textContent : ''; });
    await board(id, 427, -656, 0.6, 2, /Pilot/);
    await setDown(id, -94, 5.5, 3);
    const down = await craft(id);
    assert.ok(down.state === 'occupied' && down.y > 1.5, `not down on the hill: ${JSON.stringify(down)}`);
    await leave(id, 2);
    const at = await ev(() => window.__KAIRO__.playerPos);
    assert.ok(at[1] > 1.5, `put down off the hill, at ${at}`);
    await shot('helicopter-on-hill', 0.2);
    assert.match(await prompt(), /Press E/, 'no prompt beside the helicopter');
    // Falling over beside it and getting up again leaves the player on the hill, with the keys still working.
    await tap('KeyR');
    await page.waitForFunction(() => window.__KAIRO__.ragdollState !== 'inactive', null, { timeout: 15_000 });
    assert.ok(await ev(async () => (await window.__QA_FLEET__.run(20, () => window.__KAIRO__.ragdollState === 'inactive')) < 20), 'never got up');
    const up = await ev(() => window.__KAIRO__.playerPos);
    assert.ok(up[1] > 0.1 && Math.hypot(up[0] - at[0], up[2] - at[2]) < 6, `got up at ${up}`);
    await menu(id);
    await tap('Digit2');
    await run(0.4);
    assert.ok(await ev(async () => (await window.__QA_FLEET__.run(15, () => { const f = window.__KAIRO__.fleet; return f.aboard && !f.walking; })) < 15), 'could not board again on the hill');
    await leave(id, 2);
  },
  async airliner() {
    const id = 'kairo-lumera';
    await board(id, 106, -708, -1.6, 2, /Pilot/);
    await tap('KeyC');
    await shot('airliner-pilot');
    await tap('KeyC');
    await shot('airliner-cockpit');
    await tap('KeyC');
    await ev(async (id) => { const S = window.__QA_FLEET__; S.press('KeyS', true); await S.run(60, () => S.craft(id).z < -738); S.press('KeyD', true); await S.run(60, () => S.craft(id).yaw > 1.35); S.clear(); S.press('Space', true); await S.run(3); S.clear(); }, id);
    await shot('airliner-pushback');
    await ev((id) => window.__QA_FLEET__.taxi(id, [[200, -792], [560, -792], [585, -815], [585, -855], [560, -877.5], [530, -877.5]]), id);
    await shot('airliner-lined-up', 0.1);
    await circuit(id, 62, 'airliner');
    await leave(id, 2);
  },
  async jet() {
    const id = 'wing-isken';
    await signIn();
    await board(id, -481, -656, 0.8, 2, /Pilot/);
    await tap('KeyC');
    await shot('jet-pilot');
    await tap('KeyC');
    await tap('KeyC');
    await ev((id) => window.__QA_FLEET__.taxi(id, [[-478, -690], [-490, -722], [-550, -726], [-571, -750], [-545, -790], [-230, -792], [-200, -815], [-200, -858], [-225, -877.5], [-260, -877.5]]), id);
    await circuit(id, 55, 'jet');
    // Back up the link and into its own hangar, nose first.
    await ev((id) => window.__QA_FLEET__.taxi(id, [[-690, -877.5], [-760, -874], [-785, -850], [-785, -815], [-760, -792], [-610, -792], [-571, -770], [-566, -742], [-535, -738], [-500, -734], [-482, -718], [-478, -700], [-478, -676], [-478, -652]]), id).catch((e) => assert.fail(e.message));
    await ev(async () => { const S = window.__QA_FLEET__; S.press('Space', true); await S.run(4); S.clear(); });
    const parked = await craft(id);
    assert.ok(parked.clear && Math.abs(parked.x + 478) < 4 && parked.z > -664, `it parked at ${parked.x},${parked.z}`);
    await shot('jet-back-in-hangar');
    await leave(id, 2);
  },
  /** A jet coming out of the link and turning east, as an airliner that has just landed waits to go in by it. */
  async meet() {
    const id = 'wing-isken';
    await signIn();
    await board(id, -481, -656, 0.8, 2, /Pilot/);
    await tap('KeyC');
    // One airliner about to land and the other rolling: they reach the link together.
    const waited = await ev(() => window.__QA_FLEET__.run(400, () => {
      const [first, second] = ['KA 204', 'KA 317'].map((code) => window.__KAIRO__.flightBoard.find((f) => f.code === code));
      return first.state.phase === 'landing' && second.state.phase === 'takeoff' && second.untilParked <= 138;
    }));
    assert.ok(waited < 400, 'no airliner came in');
    const flight = () => ev(() => window.__KAIRO__.flight);
    await ev((id) => window.__QA_FLEET__.taxi(id, [[-478, -690], [-490, -722], [-550, -726], [-571, -750], [-545, -790], [-230, -792], [-200, -815], [-200, -858]]), id);
    const waiting = await flight();
    assert.ok(waiting.phase === 'taxi-in' && waiting.held && waiting.x > -150 && waiting.z < -895, `it is not waiting at the edge of the runway: ${JSON.stringify(waiting)}`);
    await ev((id) => window.__QA_FLEET__.taxi(id, [[-185, -870]]), id);
    await shot('meet-waiting', 0.1);
    await ev((id) => window.__QA_FLEET__.taxi(id, [[-175, -877.5], [-140, -877.5]]), id);
    await shot('meet-passing', 0.1);
    await ev((id) => window.__QA_FLEET__.taxi(id, [[-60, -877.5], [60, -877.5]]), id);
    assert.ok(await ev(async () => (await window.__QA_FLEET__.run(120, () => window.__KAIRO__.flight.atGate !== null)) < 120), 'the airliner never reached its gate');
  },
  async tour() {
    const id = 'kairo-solenne';
    await board(id, 290, -699, -0.9, 3, /passenger/);
    assert.equal((await fleet()).view, 'window');
    await shot('passenger-window-gate');
    assert.ok(await ev(async (id) => { const S = window.__QA_FLEET__; return (await S.run(400, () => S.craft(id).y > 60)) < 400; }, id), 'it never left the ground');
    await run(25);
    await shot('passenger-window-air');
    await tap('KeyC');
    await shot('passenger-cabin');
    await tap('KeyC');
    await shot('passenger-outside');
    assert.ok(await ev(async () => (await window.__QA_FLEET__.run(600, () => !window.__KAIRO__.fleet.aboard)) < 600), 'the tour never ends');
    assert.equal((await craft(id)).home, true, 'it did not come back to its stand');
    await shot('passenger-off');
  },
  /** A helicopter flown at the metro's bridge and its island station: neither can be passed through. */
  async bridge() {
    const id = 'heli-sival';
    await board(id, 427, -656, 0.6, 2, /Pilot/);
    // Brings it over a place at a height, then to a stop facing `yaw`.
    const over = (x, z, y, yaw) => ev(async ([id, x, z, y, yaw]) => {
      const S = window.__QA_FLEET__;
      const level = (to) => { const c = S.craft(id); S.press('ArrowUp', c.y < to - 1); S.press('ArrowDown', c.y > to + 1); };
      const t = await S.run(200, (i) => {
        const c = S.craft(id);
        const d = Math.hypot(x - c.x, z - c.z);
        level(90);
        if (d < 5 && c.speed < 1.5 && Math.abs(c.y - 90) < 3) return true;
        S.steer(c, d > 6 ? Math.atan2(x - c.x, z - c.z) : c.yaw, i, 0.06);
        const want = Math.min(40, d * 0.2);
        S.press('KeyW', c.y > 60 && Math.sin(c.yaw) * (x - c.x) + Math.cos(c.yaw) * (z - c.z) > 1 && c.speed < want);
        S.press('Space', c.speed > want * 1.2 + 0.5);
      });
      S.clear();
      S.press('Space', true);
      await S.run(30, (i) => { const c = S.craft(id); S.steer(c, yaw, i, 0.04); return Math.abs(Math.sin(yaw - c.yaw)) < 0.03 && Math.cos(yaw - c.yaw) > 0 && c.speed < 0.5; });
      S.press('KeyA', false); S.press('KeyD', false);
      await S.run(60, () => { level(y); return Math.abs(S.craft(id).y - y) < 1.2; });
      S.clear();
      await S.run(2);
      return t;
    }, [id, x, z, y, yaw]);
    /** Forward at no more than `top`, for at most `s` seconds or until it is past `x`; how far west it got. */
    const west = (top, s, x) => ev(async ([id, top, s, x]) => {
      const S = window.__QA_FLEET__;
      let least = Infinity;
      let said = '';
      // The message of an earlier run stays in the element after it has faded.
      const note = document.getElementById('w-toast');
      if (note) note.textContent = '';
      await S.run(s, () => {
        const c = S.craft(id);
        if (!window.__KAIRO__.fleet.aboard) return true;
        least = Math.min(least, c.x);
        S.press('KeyW', c.speed < top);
        S.press('Space', c.speed > top + 1);
        const toast = document.getElementById('w-toast')?.textContent ?? '';
        if (/in the way|as far as it goes/.test(toast)) said = toast;
        return c.x < x;
      });
      S.clear();
      return { least, said };
    }, [id, top, s, x]);
    await ev(async (id) => { const S = window.__QA_FLEET__; S.press('KeyW', true); await S.run(40, () => S.craft(id).z < -700); S.clear(); await S.run(1); S.press('ArrowUp', true); await S.run(40, () => S.craft(id).y > 40); S.clear(); }, id);
    // The bridge stands at about x 267 here, its wires 18 m up and its deck 11.
    await over(300, 15, 13, -PI / 2);
    await shot('bridge-before', 0.1);
    const slow = await west(4, 25, 255);
    await shot('bridge-stopped', 0.1);
    assert.ok(slow.least > 268 && /in the way/.test(slow.said), `flew into the bridge: ${JSON.stringify(slow)}`);
    // Down onto the station roof: it does not sink through.
    await over(420, 128, 30, -PI / 2);
    await ev(async () => { const S = window.__QA_FLEET__; S.press('ArrowDown', true); await S.run(15); S.clear(); });
    const roof = await craft(id);
    await shot('station-roof', 0.1);
    assert.ok(roof.y > 17 && roof.clear, `sank into the station: ${JSON.stringify(roof)}`);
    // Above the pylons the way is free.
    await over(320, 15, 50, -PI / 2);
    const above = await west(20, 25, 225);
    assert.ok(above.least < 225 && !above.said, `stopped above the bridge: ${JSON.stringify(above)}`);
    // And at speed it is the end of the flight.
    await over(330, 15, 13, -PI / 2);
    const fast = await west(25, 25, 225);
    assert.ok(fast.least > 266 && /as far as it goes/.test(fast.said), `came through at speed: ${JSON.stringify(fast)}`);
  },
  async hop() {
    await board('heli-tulva', 457, -656, 0.6, 3, /Contributor Island/);
    assert.ok(await ev(async () => (await window.__QA_FLEET__.run(500, () => !window.__KAIRO__.fleet.aboard)) < 500), 'the hop never ends');
    await run(1);
    assert.equal(await ev(() => window.__KAIRO__.islandId), 'contributor_island');
    await shot('island-pad');
    assert.match((await menu('heli-tulva'))[2], /KAIRO Airport/);
    await tap('Escape');
  },
  async cars() {
    for (const [id, x, z] of [['ramp-car-gate', 60, -674], ['ramp-tug', 203.4, -689], ['ramp-fuel', 312, -674.2], ['ramp-tractor', 196.8, -688]]) {
      await stand(x, z, 0, 300);
      await menu(id);
      if (id === 'ramp-tug') await shot('menu-tug', 0.05);
      await tap('Digit2');
      await run(6);
      const at = () => ev((id) => window.__KAIRO__.cars.find((c) => c.id === id).pos, id);
      const from = await at();
      await ev(async () => { const S = window.__QA_FLEET__; S.press('KeyW', true); await S.run(4); S.clear(); S.press('Space', true); await S.run(1.5); S.clear(); });
      const to = await at();
      assert.ok(Math.hypot(to[0] - from[0], to[1] - from[1]) > 10, `${id} does not drive`);
      if (id === 'ramp-tug') await shot('driving-tug', 0.05);
      await menu(id);
      await tap('Digit1');
      await run(1);
      assert.equal(await ev(() => window.__KAIRO__.isDriving), false, `${id}: still in it`);
    }
  },
};

async function circuit(id, fast, name) {
  await ev(([id, fast]) => window.__QA_FLEET__.takeOff(id, fast), [id, fast]);
  const off = await craft(id);
  assert.ok(off.state === 'airborne' && off.y > 25, `${id} did not get off the ground: ${JSON.stringify(off)}`);
  await ev(async () => { window.__QA_FLEET__.clear(); });
  await shot(`${name}-airborne`, 0.1);
  await ev(([id, fast]) => window.__QA_FLEET__.legs(id, fast, [[-1100, -877, 100], [-1500, -1400, 150]]), [id, fast]);
  await shot(`${name}-turning`, 0.1);
  await ev(([id, fast]) => window.__QA_FLEET__.legs(id, fast, [[0, -1750, 160], [1500, -1700, 150], [2150, -1350, 130], [1950, -900, 110]]), [id, fast]);
  await ev(([id, fast]) => window.__QA_FLEET__.land(id, fast), [id, fast]);
  const down = await craft(id);
  assert.ok((await fleet()).aboard === id && down.speed < 0.2 && down.z > -900 && down.z < -855, `${id} did not land on the runway: ${JSON.stringify(down)}`);
  await shot(`${name}-landed`);
}

let failed = 0;
for (const [name, part] of Object.entries(parts)) {
  if (only && !only.split(',').includes(name)) continue;
  const from = Date.now();
  try {
    await part();
    console.log(`ok   ${name} (${Math.round((Date.now() - from) / 1000)} s)`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`);
    // Out of whatever it was in, so that the next part starts on foot.
    await ev(() => { window.__QA_FLEET__.clear(); window.__KAIRO__.travelToIsland('main_city'); }).catch(() => {});
  }
}
if (errors.length) {
  failed++;
  console.log('errors in the page:', [...new Set(errors)].slice(0, 5));
}
await browser.close();
process.exit(failed ? 1 : 0);
