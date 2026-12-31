/**
 * Plays The Curse of Kallara in a real browser and records evidence.
 *
 *   npm run build && node scripts/qa_kallara.mjs            software renderer, works anywhere
 *   npm run build && node scripts/qa_kallara.mjs --gpu      desktop GPU (needs a display); the only valid FPS numbers
 *
 * Gameplay checks use real key and mouse events. The clock is stepped by hand, so results do not depend on
 * how fast the machine renders. Performance is measured separately with the game's own loop.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const args = process.argv.slice(2);
const GPU = args.includes('--gpu');
const ONLY = args.find((a) => a.startsWith('--only='))?.slice(7);
const OUT = path.resolve('evidence/kallara');
const PORT = 4327;
fs.mkdirSync(OUT, { recursive: true });

let chromium;
for (const name of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/htic/.local/lib/node_modules/playwright/index.mjs']) {
  if (chromium || !name) continue;
  try {
    ({ chromium } = await import(name));
  } catch {
    // Try the next location.
  }
}
if (!chromium) throw new Error('Playwright not found. Set PLAYWRIGHT_PATH to its index.mjs.');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http
  .createServer((req, res) => {
    let file = path.join('dist', decodeURIComponent(req.url.split('?')[0]).replace(/^\/Kairo/, ''));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, '127.0.0.1');

const browser = await chromium.launch({
  headless: !GPU,
  executablePath: process.env.CHROME_PATH || undefined,
  args: GPU
    ? ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info']
    : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'],
});

const report = { gpuMode: GPU, renderer: '', checks: [], performance: [], consoleErrors: [], failedRequests: [], loading: {} };
const check = (area, name, ok, detail = '') => {
  report.checks.push({ area, name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${area}: ${name}${detail === '' ? '' : `  [${typeof detail === 'string' ? detail : JSON.stringify(detail)}]`}`);
};

async function openGame(width, height, storageState) {
  const context = await browser.newContext({ viewport: { width, height }, storageState });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && report.consoleErrors.push(m.text()));
  page.on('pageerror', (e) => report.consoleErrors.push(String(e)));
  page.on('response', (r) => r.status() >= 400 && report.failedRequests.push(`${r.status()} ${r.url()}`));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/Kairo/kallara/?qa`);
  await page.waitForFunction(() => window.__kallara, null, { timeout: 180000 });
  const interactive = Date.now() - t0;
  await page.waitForFunction(() => window.__kallara.cannibalDirector.agents.every((a) => a.mixer) && window.__kallara.animator.mixer, null, { timeout: 180000 });
  return { context, page, interactive, assets: Date.now() - t0 };
}

/** Stops the game loop and installs a manual clock. */
const takeClock = (page) =>
  page.evaluate(() => {
    const m = window.__kallara;
    cancelAnimationFrame(m.rafId);
    window.step = (seconds, dt = 1 / 60) => {
      for (let t = 0; t < seconds - 1e-6; t += dt) m.update(dt);
    };
    window.draw = () => {
      m.hudTimer = 1;
      m.update(1e-6);
      m.renderer.render(m.scene, m.camera);
    };
    window.go = (x, z, yaw = 0, pitch = 0) => {
      m.player.position.set(x, -50, z);
      m.player.verticalVel = 0;
      m.player.velocity.set(0, 0, 0);
      m.player.yaw = yaw;
      m.player.pitch = pitch;
    };
    window.heal = () => m.survival.respawn();
  });
const step = (page, s) => page.evaluate((v) => step(v), s);
const shot = async (page, name) => {
  await page.evaluate(() => draw());
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 82, timeout: 180000 });
};
const press = async (page, key) => {
  await page.keyboard.press(key);
};
const hold = async (page, keys, seconds) => {
  for (const k of keys) await page.keyboard.down(k);
  await step(page, seconds);
  for (const k of keys) await page.keyboard.up(k);
};
const state = (page) =>
  page.evaluate(() => {
    const m = window.__kallara;
    return {
      pos: m.player.position.toArray(),
      ...m.survival.state,
      stamina: m.player.stamina,
      items: m.inventory.toRecord(),
      loco: m.player.locomotion.state,
      structures: m.construction.serialize(),
    };
  });
/** Moves enemies away so that a check is about one thing only. */
const parkEnemies = (page) =>
  page.evaluate(() => {
    for (const a of window.__kallara.cannibalDirector.agents) {
      a.group.position.set(75, 0, 1380);
      a.patrolPoints = [a.group.position.clone()];
      a.patrolIdx = 0;
      a.state = 'patrol';
      a.seesPlayer = false;
    }
  });

async function gameplay() {
  const { context, page, interactive, assets } = await openGame(1280, 720);
  report.loading = { interactiveMs: interactive, allModelsMs: assets };
  report.loading.transferredMB = await page.evaluate(
    () => +(performance.getEntriesByType('resource').reduce((a, r) => a + (r.encodedBodySize || 0), 0) / 1048576).toFixed(2),
  );
  report.renderer = await page.evaluate(() => {
    const g = window.__kallara.renderer.getContext();
    return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  await takeClock(page);
  await parkEnemies(page);
  await step(page, 0.5);
  await shot(page, '01_spawn');

  // --- 1. First person ---------------------------------------------------------------------------
  await page.mouse.click(640, 300);
  await page.waitForTimeout(300);
  const locked = await page.evaluate(() => document.pointerLockElement?.id === 'kallara-canvas');
  check('first-person', 'click captures the mouse', locked);
  const click = async (button = 'left') => {
    if (locked) await page.mouse.click(640, 300, { button });
    else await page.evaluate(() => window.__kallara.primaryAction());
  };

  const clear = [8, 1482, Math.PI / 2]; // open sand, facing west
  const speed = async (keys) => {
    await page.evaluate((c) => go(...c), clear);
    await step(page, 0.3);
    for (const k of keys) await page.keyboard.down(k);
    await step(page, 0.7);
    const a = await state(page);
    await step(page, 0.5);
    const b = await state(page);
    for (const k of keys) await page.keyboard.up(k);
    return { v: +(Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) / 0.5).toFixed(2), loco: b.loco };
  };
  const walk = await speed(['w']);
  const diag = await speed(['w', 'd']);
  const run = await speed(['Shift', 'w']);
  check('first-person', 'walks', walk.v > 4 && walk.v < 5, walk);
  check('first-person', 'diagonal is not faster', Math.abs(diag.v - walk.v) < 0.3, diag);
  check('first-person', 'sprints and uses stamina', run.v > 6.3 && (await state(page)).stamina < 95, run);
  await page.evaluate((c) => go(...c), clear);
  await step(page, 0.5);
  const ground = (await state(page)).pos[1];
  await page.keyboard.down('Space');
  await step(page, 0.05);
  await page.keyboard.up('Space');
  let top = 0;
  let sawAir = false;
  let sawLand = false;
  for (let i = 0; i < 60; i++) {
    await step(page, 1 / 60);
    const s = await state(page);
    top = Math.max(top, s.pos[1] - ground);
    sawAir ||= s.loco === 'airborne';
    sawLand ||= s.loco === 'landing';
  }
  check('first-person', 'jumps and lands', top > 0.7 && top < 1.3 && sawAir && sawLand, { height: +top.toFixed(2), sawAir, sawLand });

  const body = await page.evaluate(() => {
    const m = window.__kallara;
    const eye = m.camera.getWorldPosition(m.camera.position.clone()).distanceTo(m.player.position);
    let drawn = 0;
    let casters = 0;
    m.animator.group.traverse((o) => {
      if (!o.isMesh) return;
      casters += o.castShadow ? 1 : 0;
      for (const mat of [o.material].flat()) drawn += mat.colorWrite ? 1 : 0;
    });
    return { eye: +eye.toFixed(3), drawn, casters };
  });
  check('first-person', 'camera stays at the eyes', body.eye < 0.3, body.eye);
  check('first-person', 'own body is never drawn, only its shadow', body.drawn === 0 && body.casters > 0, body);
  const modes = await page.evaluate(() => {
    const m = window.__kallara;
    for (const code of ['KeyV', 'KeyC', 'KeyF', 'KeyP']) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    m.keys.clear();
    step(0.1);
    return m.camera.position.distanceTo(m.player.position);
  });
  check('first-person', 'no key switches to third person', modes < 0.3);

  // Moving shadow: look down with the sun behind the player.
  const sunlit = await page.evaluate(() => {
    const m = window.__kallara;
    let best = { clear: -99 };
    for (const t of [8.5, 9.5, 10.5, 13.5, 14.5, 15.5]) {
      m.weather.timeOfDay = t;
      go(0, 1480);
      step(0.02);
      const d = m.sun.position.clone().sub(m.sun.target.position).normalize();
      for (let x = -35; x <= 70; x += 3) {
        for (let z = 1405; z <= 1530; z += 3) {
          const s = m.chunks && m.construction.checkPlacement('campfire', x, z);
          if (s) continue;
          let clear = 99;
          for (const q of m.forest.treesNear(x, z, 110)) {
            const c = { x: q.x - x, y: q.y + 36 * q.scale - 2, z: q.z - z };
            const k = Math.max(0, c.x * d.x + c.y * d.y + c.z * d.z);
            clear = Math.min(clear, Math.hypot(c.x - d.x * k, c.y - d.y * k, c.z - d.z * k) - 27 * q.scale);
          }
          if (clear > best.clear) best = { clear, x, z, t, yaw: Math.atan2(d.x, d.z) };
        }
      }
    }
    m.weather.timeOfDay = best.t;
    // Face away from the sun, so the shadow falls ahead.
    go(best.x, best.z, best.yaw, -0.62);
    step(0.4);
    return best;
  });
  check('first-person', 'found a sunlit spot for the shadow test', sunlit.clear > 0, sunlit);
  await page.keyboard.down('w');
  for (let i = 1; i <= 3; i++) {
    await step(page, 0.22);
    await shot(page, `02_moving_shadow_${i}`);
  }
  await page.keyboard.up('w');

  await page.evaluate(() => {
    const m = window.__kallara;
    m.weather.timeOfDay = 10;
    go(9, 1476, 0, -0.35);
    step(0.4);
  });
  await shot(page, '03_grass');
  await click();
  await step(page, 0.14);
  await shot(page, '04_axe_swing');
  await step(page, 0.4);

  const tree = await page.evaluate(() => {
    const m = window.__kallara;
    const t = m.forest.treesNear(0, 1480, 60).sort((a, b) => Math.hypot(a.x, a.z - 1480) - Math.hypot(b.x, b.z - 1480))[0];
    go(t.x, t.z + t.radius + 2, 0, 0.05);
    step(0.3);
    const m0 = m.forest.felled.size;
    m.keys.add('KeyW');
    step(1.5);
    m.keys.clear();
    return { id: t.id, radius: +t.radius.toFixed(2), gap: +(Math.hypot(m.player.position.x - t.x, m.player.position.z - t.z) - t.radius).toFixed(2), m0 };
  });
  check('world', 'trunks stop the player', tree.gap > 0.35, tree);
  for (let i = 0; i < 4; i++) {
    await click();
    await step(page, 0.4);
  }
  await step(page, 1.1);
  await shot(page, '05_tree_falling');
  await step(page, 5);
  const fell = await page.evaluate((id) => {
    const m = window.__kallara;
    return { felled: m.forest.felled.has(id), standing: m.forest.treesNear(0, 1480, 90).some((t) => t.id === id), logs: m.trees.logs.length };
  }, tree.id);
  check('world', 'four blows fell the tree, remove it and leave 3 logs', fell.felled && !fell.standing && fell.logs === 3, fell);
  await shot(page, '06_stump_and_logs');

  const sea = await page.evaluate(() => {
    const m = window.__kallara;
    go(0, 1500, Math.PI);
    m.keys.add('KeyW');
    step(60);
    m.keys.clear();
    return { feet: +m.player.feetY.toFixed(2), z: +m.player.position.z.toFixed(1) };
  });
  check('world', 'deep water stops the player', sea.feet >= -1.05, sea);

  // --- 2. Survival -------------------------------------------------------------------------------
  const pick = async (item) => {
    const found = await page.evaluate((id) => {
      const m = window.__kallara;
      const p = m.worldPickups.find((q) => q.itemId === id);
      if (!p) return false;
      go(p.mesh.position.x, p.mesh.position.z + 0.6);
      step(0.1);
      return m.getNearbyPickup(m.player.position)?.itemId === id;
    }, item);
    if (found) await press(page, 'e');
    return found;
  };
  for (const item of ['cooked_meat', 'clean_water', 'dirty_water', 'bandage', 'berries', 'medicinal_herbs']) await pick(item);
  const pack = (await state(page)).items;
  check('survival', 'food, water and medicine can be picked up', ['cooked_meat', 'clean_water', 'dirty_water', 'bandage', 'berries', 'medicinal_herbs'].every((i) => pack[i] === 1), pack);

  const decay = await page.evaluate(() => {
    const m = window.__kallara;
    heal();
    Object.assign(m.survival.state, { health: 100, hunger: 100, thirst: 100, energy: 100, sanity: 100, temperature: 37 });
    m.weather.timeOfDay = 23;
    m.weather.weather = 'storm';
    go(8, 1482);
    for (let t = 0; t < 120; t += 0.05) m.update(0.05);
    const s = { ...m.survival.state };
    m.weather.weather = 'clear';
    m.weather.timeOfDay = 10;
    return s;
  });
  check('survival', 'hunger, thirst, energy, sanity and temperature fall on a stormy night', decay.hunger < 100 && decay.thirst < 100 && decay.energy < 100 && decay.sanity < 100 && decay.temperature < 36, {
    hunger: +decay.hunger.toFixed(2), thirst: +decay.thirst.toFixed(2), energy: +decay.energy.toFixed(2), sanity: +decay.sanity.toFixed(1), temperature: +decay.temperature.toFixed(2),
  });

  await page.evaluate(() => Object.assign(window.__kallara.survival.state, { health: 60, hunger: 30, thirst: 20, bleeding: 0.5, infected: false }));
  await press(page, 'i');
  await shot(page, '07_inventory');
  const use = async (item) => {
    const before = await state(page);
    await page.click(`#inv-grid button:has(strong:text-is("${item}"))`);
    await page.click('#inv-consume');
    return [before, await state(page)];
  };
  let [a, b] = await use('Cooked Meat');
  check('survival', 'cooked food restores hunger and is used up', b.hunger === a.hunger + 35 && !b.items.cooked_meat);
  [a, b] = await use('Clean Water');
  check('survival', 'clean water restores thirst', b.thirst === a.thirst + 40 && !b.infected);
  [a, b] = await use('Dirty Water');
  check('survival', 'polluted water harms and infects', b.thirst > a.thirst && b.health < a.health && b.infected);
  [a, b] = await use('Medicinal Herbs');
  check('survival', 'medicine cures infection', a.infected && !b.infected);
  [a, b] = await use('Bandage');
  check('survival', 'bandage stops bleeding', a.bleeding > 0 && b.bleeding === 0);
  await press(page, 'i');

  // --- 3. Construction ---------------------------------------------------------------------------
  const give = (items) =>
    page.evaluate((list) => {
      const m = window.__kallara;
      for (const id of Object.keys(m.inventory.toRecord())) m.inventory.removeItem(id, m.inventory.getCount(id));
      for (const [id, n] of Object.entries(list)) for (let i = 0; i < n; i++) m.inventory.addItem(id, 1);
    }, items);
  const gatherable = await page.evaluate(() => {
    const n = {};
    for (const p of window.__kallara.worldPickups) n[p.itemId] = (n[p.itemId] ?? 0) + 1;
    return n;
  });
  check('construction', 'the beach holds enough sticks and stones to build', gatherable.stick >= 16 && gatherable.small_stone >= 4, gatherable);

  await page.evaluate(() => { go(6, 1484, Math.PI / 2, -0.12); step(0.3); });
  await press(page, 'b');
  await page.click('[data-recipe="small_cabin"]');
  check('construction', 'recipes that do not exist yet cannot be placed', await page.isDisabled('#kallara-book-place'));
  await shot(page, '08_building_book');
  const choose = async (id) => {
    if (await page.evaluate(() => !window.__kallara.buildingBook.isOpen)) await press(page, 'b');
    await page.click(`[data-recipe="${id}"]`);
    await page.click('#kallara-book-place');
    await page.waitForTimeout(150);
    await step(page, 0.05);
  };
  await choose('campfire');
  await press(page, 'b');
  check('construction', 'B cancels placement', (await page.evaluate(() => window.__kallara.construction.placing)) === null);

  const spots = {
    temporary_shelter: [7, 1484, Math.PI / 2],
    campfire: [7, 1479.5, Math.PI / 2],
    defensive_wall: [9.5, 1484, -Math.PI / 2],
    log_holder: [9.5, 1479.5, -Math.PI / 2],
  };
  const placeWithClick = async () => {
    // The first click after a menu may only capture the mouse, as it does for a player.
    for (let i = 0; i < 3 && (await page.evaluate(() => window.__kallara.construction.placing)); i++) {
      await click();
      await page.waitForTimeout(150);
    }
  };
  for (const [id, spot] of Object.entries(spots)) {
    await page.evaluate((s) => { go(...s, -0.12); step(0.2); }, spot);
    await choose(id);
    if (id === 'temporary_shelter') {
      await press(page, 'r');
      await press(page, 'r');
      await step(page, 0.05);
      const yaw = await page.evaluate(() => window.__kallara.construction.ghostYaw);
      check('construction', 'R rotates the blueprint', Math.abs(yaw - Math.PI / 2 - Math.PI / 6) < 1e-6);
      await shot(page, '09_blueprint_preview');
    }
    const reason = await page.evaluate(() => window.__kallara.construction.invalidReason);
    const n = (await state(page)).structures.length;
    await placeWithClick();
    const placed = (await state(page)).structures;
    check('construction', `${id}: left click places it`, placed.length === n + 1 && placed.at(-1).type === id, reason);
    if (id === 'temporary_shelter') {
      await choose('defensive_wall');
      await step(page, 0.05);
      await shot(page, '10_invalid_overlap');
      await click();
      await click();
      check('construction', 'an overlapping blueprint is refused', (await state(page)).structures.length === n + 1);
      await press(page, 'b');
    }
  }
  const NEED = { temporary_shelter: { log: 4 }, campfire: { stick: 4, small_stone: 4 }, defensive_wall: { log: 5 }, log_holder: { stick: 6 } };
  const stand = (id) => page.evaluate(([t, s]) => {
    const m = window.__kallara;
    const b = m.construction.structures.find((q) => q.recipe.id === t);
    go(b.position.x + Math.sin(s[2]) * 2.6, b.position.z + Math.cos(s[2]) * 2.6, s[2], -0.25);
    step(0.15);
  }, [id, spots[id]]);
  for (const [id, need] of Object.entries(NEED)) {
    await stand(id);
    const total = Object.values(need).reduce((x, y) => x + y, 0);
    await give(Object.fromEntries(Object.entries(need).map(([k, v]) => [k, v + 1])));
    const half = Math.floor(total / 2);
    for (let i = 0; i < half; i++) await press(page, 'e');
    if (id === 'temporary_shelter' || id === 'campfire') await shot(page, `11_partial_${id}`);
    if (id === 'defensive_wall') continue; // left half built for the reload check
    for (let i = half; i < total; i++) await press(page, 'e');
    const s = await state(page);
    const built = await page.evaluate((t) => window.__kallara.construction.structures.find((q) => q.recipe.id === t).completed, id);
    const spare = Object.keys(need).every((k) => s.items[k] === 1);
    check('construction', `${id}: builds step by step and uses each material exactly once`, built && spare, s.items);
    await step(page, 0.4);
    await shot(page, `12_complete_${id}`);
  }
  await stand('temporary_shelter');
  const sheltered = await page.evaluate(() => {
    const m = window.__kallara;
    const b = m.construction.structures.find((q) => q.recipe.id === 'temporary_shelter');
    return [m.construction.isSheltered(b.position), m.construction.isSheltered(b.position.clone().setX(b.position.x + 6))];
  });
  check('construction', 'the shelter protects only the player under it', sheltered[0] && !sheltered[1]);
  await stand('campfire');
  const warm = await page.evaluate(() => {
    const m = window.__kallara;
    const id = m.construction.structures.find((q) => q.recipe.id === 'campfire').id;
    return { lit: m.fires.get(id)?.lit, warmth: m.fires.get(id)?.getWarmthBonus(m.player.position) };
  });
  check('construction', 'the built campfire burns and warms', warm.lit && warm.warmth > 0.3, warm);
  await stand('log_holder');
  await give({ log: 3 });
  for (let i = 0; i < 3; i++) await press(page, 'e');
  await press(page, 'q');
  const held = await state(page);
  check('construction', 'the log holder stores and returns logs', held.structures.find((s) => s.type === 'log_holder').storedLogs === 2 && held.items.log === 1);
  await shot(page, '13_log_holder_in_use');
  const repeat = await page.evaluate(() => {
    const m = window.__kallara;
    const before = m.inventory.getCount('log');
    for (let i = 0; i < 20; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: true }));
    return before === m.inventory.getCount('log');
  });
  check('construction', 'holding E does not repeat the action', repeat);

  // --- Save and reload ---------------------------------------------------------------------------
  await page.evaluate(() => {
    const m = window.__kallara;
    const s = m.construction.structures.find((q) => q.recipe.id === 'defensive_wall');
    go(s.position.x - 3.2, s.position.z + 1.5, -Math.PI / 2 - 0.35, -0.12);
    step(0.3);
    Object.assign(m.survival.state, { health: 73, hunger: 61 });
  });
  await shot(page, '14_before_save');
  const snapshot = () =>
    page.evaluate(() => {
      const m = window.__kallara;
      return {
        structures: m.construction.serialize(), items: m.inventory.toRecord(), felled: [...m.forest.felled],
        logs: m.trees.logs.map((l) => l.id).sort(), pickups: m.worldPickups.filter((p) => !p.dropped).map((p) => p.id).sort(),
        pos: m.player.position.toArray().map((v) => +v.toFixed(2)), hp: Math.round(m.survival.state.health), hunger: Math.round(m.survival.state.hunger),
      };
    });
  const before = await snapshot();
  await page.evaluate(() => document.exitPointerLock());
  await page.click('#kallara-save');
  const stored = await context.storageState();
  await context.close();

  const again = await openGame(1280, 720, stored);
  await takeClock(again.page);
  await parkEnemies(again.page);
  const p2 = again.page;
  const after = await p2.evaluate(() => {
    const m = window.__kallara;
    return {
      structures: m.construction.serialize(), items: m.inventory.toRecord(), felled: [...m.forest.felled],
      logs: m.trees.logs.map((l) => l.id).sort(), pickups: m.worldPickups.filter((p) => !p.dropped).map((p) => p.id).sort(),
      pos: m.player.position.toArray().map((v) => +v.toFixed(2)), hp: Math.round(m.survival.state.health), hunger: Math.round(m.survival.state.hunger),
    };
  });
  const same = (k) => JSON.stringify(before[k]) === JSON.stringify(after[k]);
  check('save', 'structures, including the half-built wall, return exactly', same('structures'), after.structures.map((s) => `${s.type} ${JSON.stringify(s.contributed)}`).join(', '));
  check('save', 'pack returns exactly', same('items'), after.items);
  check('save', 'felled trees stay felled and loose logs stay', same('felled') && same('logs'), { felled: after.felled.length, logs: after.logs.length });
  check('save', 'collected pickups do not come back', same('pickups'));
  check('save', 'position and condition return', Math.hypot(before.pos[0] - after.pos[0], before.pos[2] - after.pos[2]) < 0.1 && same('hp') && same('hunger'));
  await step(p2, 0.3);
  await shot(p2, '15_after_reload');
  await enemies(p2);
  await tour(p2);
  await again.context.close();
}

async function enemies(page) {
  // --- 4. Inhabitants ----------------------------------------------------------------------------
  const first = await page.evaluate(() => {
    const m = window.__kallara;
    const d = m.cannibalDirector;
    m.weather.timeOfDay = 10;
    heal();
    d.agents.forEach((a, i) => {
      a.group.position.set(48 + i * 4, 0, 1430);
      a.patrolPoints = [[36, 1418], [64, 1420], [62, 1444], [38, 1442]].map(([x, z]) => a.group.position.clone().set(x, 0, z));
      a.state = 'patrol';
    });
    go(6, 1482);
    const from = d.agents.map((a) => a.group.position.clone());
    const t0 = d.agents.map((a) => a.mixer.time);
    step(8);
    return d.agents.map((a, i) => ({ type: a.archetype, state: a.state, moved: +a.group.position.distanceTo(from[i]).toFixed(1), clip: a.currentClip, animated: a.mixer.time > t0[i] + 7, skinned: !!a.group.getObjectByProperty('isSkinnedMesh', true) }));
  });
  check('ai', 'five rigged humanoids patrol with walking animation', first.length === 5 && first.every((a) => a.state === 'patrol' && a.moved > 2 && a.animated && a.skinned && a.clip === 'player_walk'), first);
  // The checks below are about the first group; the leader's group goes back to its own camp.
  await page.evaluate(() => {
    for (const a of window.__kallara.cannibalDirector.agents.slice(3)) {
      a.group.position.set(60, 0, 1330);
      a.patrolPoints = [a.group.position.clone()];
      a.patrolIdx = 0;
    }
  });
  const look = (dist) => page.evaluate((r) => {
    const m = window.__kallara;
    const a = m.cannibalDirector.agents[0].group;
    const f = a.rotation.y + 0.5;
    go(a.position.x + Math.sin(f) * r, a.position.z + Math.cos(f) * r, f, -0.08);
    m.player.update(0.001, new Set(), m.physics);
  }, dist);
  await look(4.2);
  await page.evaluate(() => { const m = window.__kallara; m.renderer.render(m.scene, m.camera); });
  await page.screenshot({ path: path.join(OUT, '16_patrol_closeup.jpg'), type: 'jpeg', quality: 85, timeout: 180000 });

  const seq = await page.evaluate(() => {
    const m = window.__kallara;
    const d = m.cannibalDirector;
    const [scout, hunter, warrior] = d.agents;
    const out = {};
    const put = (a, x, z) => { a.group.position.set(x, 0, z); a.state = 'patrol'; a.stateTimer = 0; a.seesPlayer = false; a.patrolPoints = [a.group.position.clone()]; a.patrolIdx = 0; };
    // Out of sight behind a wall-sized tree line: only a chop can be heard.
    put(scout, 56, 1432); put(hunter, 60, 1436); put(warrior, 74, 1432);
    go(36, 1436);
    m.player.update(0.01, new Set(), m.physics);
    const block = d.physics.segmentBlocked.bind(d.physics);
    d.physics.segmentBlocked = () => true;
    d.notifySound(m.player.position, 24);
    out.heard = d.agents.map((a) => a.state);
    step(4);
    out.stillHeard = d.agents.map((a) => a.state);
    d.physics.segmentBlocked = block;
    // Open ground: one sees the player, the rest are called.
    put(scout, 56, 1432); put(hunter, 74, 1428); put(warrior, 76, 1436);
    d.physics.segmentBlocked = (ax) => ax > 70;
    step(0.3);
    out.alert = d.agents.map((a) => a.state);
    d.physics.segmentBlocked = block;
    return out;
  });
  check('ai', 'chopping is heard only within each hearing range', seq.heard[0] === 'investigate' && seq.heard[1] === 'investigate' && seq.heard[2] === 'patrol', seq.heard);
  check('ai', 'one sighting starts a chase and calls the group', seq.alert[0] === 'chase' && seq.alert[1] === 'investigate' && seq.alert[2] === 'investigate', seq.alert);

  // A full encounter, filmed frame by frame from the player's eyes.
  const film = path.join(OUT, 'frames');
  fs.rmSync(film, { recursive: true, force: true });
  fs.mkdirSync(film);
  await page.evaluate(() => {
    const m = window.__kallara;
    const d = m.cannibalDirector;
    heal();
    m.survival.state.health = 100;
    [[52, 1424], [57, 1430], [56, 1420]].forEach(([x, z], i) => { const a = d.agents[i]; a.group.position.set(x, 0, z); a.state = 'patrol'; a.seesPlayer = false; });
    go(36, 1434, -1.9, -0.03);
    step(0.1);
    window.face = (rate) => {
      const p = m.player.position;
      const t = d.agents.filter((a) => a.state !== 'dead').sort((a, b) => a.group.position.distanceTo(p) - b.group.position.distanceTo(p))[0];
      if (!t) return;
      const want = Math.atan2(-(t.group.position.x - p.x), -(t.group.position.z - p.z));
      m.player.yaw += Math.atan2(Math.sin(want - m.player.yaw), Math.cos(want - m.player.yaw)) * rate;
    };
  });
  const log = [];
  let bestShot = 0;
  for (let f = 0; f < 150; f++) {
    const s = await page.evaluate((i) => {
      const m = window.__kallara;
      face(0.22);
      // Fight back with the same call a mouse click makes.
      if (i > 50 && i % 7 === 0) m.primaryAction();
      step(1 / 15);
      draw();
      return { hp: Math.round(m.survival.state.health), bleeding: m.survival.state.bleeding, dead: m.survival.state.dead, a: m.cannibalDirector.agents.map((a) => a.state) };
    }, f);
    log.push(s);
    await page.screenshot({ path: path.join(film, `${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 80, timeout: 180000 });
    if (!bestShot && s.a.includes('attack')) {
      bestShot = f;
      fs.copyFileSync(path.join(film, `${String(f).padStart(4, '0')}.jpg`), path.join(OUT, '17_attack.jpg'));
    }
    if (s.dead) break;
  }
  const seen = [...new Set(log.flatMap((s) => s.a))];
  check('ai', 'live encounter: chase, attack and damage with bleeding', seen.includes('chase') && seen.includes('attack') && log.some((s) => s.bleeding > 0), { states: seen, hp: log.at(-1).hp });
  check('ai', 'the axe drives them off or kills them', seen.includes('retreat') || seen.includes('dead'), seen);

  const lost = await page.evaluate(() => {
    const m = window.__kallara;
    const d = m.cannibalDirector;
    const a = d.agents.find((q) => q.state !== 'dead') ?? d.agents[0];
    heal();
    a.health = 85; a.state = 'chase'; a.seesPlayer = true; a.targetPos.copy(m.player.position);
    go(-10, 1482);
    const seq = [];
    for (let t = 0; t < 30; t += 0.25) { step(0.25); if (seq.at(-1) !== a.state) seq.push(a.state); }
    return seq;
  });
  check('ai', 'a lost player is searched for, then patrol resumes', lost.includes('search') && lost.at(-1) === 'patrol', lost);

  const terrain = await page.evaluate(() => {
    const m = window.__kallara;
    const d = m.cannibalDirector;
    let worst = 0;
    let inside = 0;
    let samples = 0;
    go(6, 1482);
    const ray = m.chunks;
    for (let i = 0; i < 120; i++) {
      step(0.5);
      for (const a of d.agents) {
        if (a.state === 'dead') continue;
        samples++;
        const p = a.group.position;
        if (d.physics.overlapsCircle(p.x, p.z, 0.2)) inside++;
        const g = 128 / 28;
        const mesh = ray.chunks.get(`${Math.floor(p.x / 128)},${Math.floor(p.z / 128)}`);
        if (!mesh) continue;
        const pos = mesh.geometry.attributes.position;
        const ix = Math.floor((((p.x % 128) + 128) % 128) / g);
        const iz = Math.floor((((p.z % 128) + 128) % 128) / g);
        const hs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, z]) => pos.getY((iz + z) * 29 + ix + x));
        worst = Math.max(worst, p.y - Math.max(...hs), Math.min(...hs) - p.y);
      }
    }
    return { samples, inside, worstHeightError: +worst.toFixed(3) };
  });
  check('ai', 'over 60 s of patrol they stay on the ground and out of solid objects', terrain.inside === 0 && terrain.worstHeightError < 0.15, terrain);

  await page.evaluate(() => { const m = window.__kallara; m.survival.applyDamage(999, false); step(0.2); });
  await shot(page, '18_death');
  const dead = await page.isVisible('#kallara-dead');
  await press(page, 'Enter');
  await step(page, 0.3);
  await page.evaluate(() => draw());
  check('survival', 'death shows a screen and Enter respawns on the beach', dead && !(await page.isVisible('#kallara-dead')) && (await state(page)).health > 0);
}

async function tour(page) {
  // --- 5. World ----------------------------------------------------------------------------------
  await parkEnemies(page);
  const views = [
    ['20_shipwreck', 2, 1486, 1.95, 0, 11, 'clear'],
    ['21_aircraft_wreck', 13, 138, 0.64, -0.05, 11, 'clear'],
    ['22_inland_forest', 0, 300, 0, 0, 11, 'clear'],
    ['23_camp', 30, 1404, 0.8, -0.05, 11, 'clear'],
    ['24_shoreline', 4, 1512, Math.PI, -0.08, 11, 'clear'],
    ['25_dusk', 8, 1482, 1.2, 0, 18.6, 'clear'],
    ['26_night_fire', 3, 1478, 0.6, -0.1, 23.5, 'clear'],
    ['27_fog', 8, 1482, 0.3, 0, 11, 'fog'],
    ['28_storm', 8, 1482, 0.3, 0, 14, 'storm'],
  ];
  const cost = [];
  for (const [name, x, z, yaw, pitch, time, weather] of views) {
    const c = await page.evaluate(([px, pz, y, p, t, w]) => {
      const m = window.__kallara;
      heal();
      go(px, pz, y, p);
      step(0.4);
      m.weather.timeOfDay = t;
      m.weather.weather = w;
      step(0.1);
      draw();
      return { calls: m.renderer.info.render.calls, tris: m.renderer.info.render.triangles };
    }, [x, z, yaw, pitch, time, weather]);
    cost.push({ view: name, ...c });
    await shot(page, name);
  }
  report.viewCost = cost;
  const dispose = await page.evaluate(() => {
    const m = window.__kallara;
    const i = m.renderer.info.memory;
    const before = { ...i };
    m.dispose();
    return { before, after: { ...i } };
  });
  report.dispose = dispose;
  check('performance', 'leaving the mode frees GPU memory', dispose.after.geometries < dispose.before.geometries * 0.15, dispose);
}

async function performanceRuns() {
  // --- 6. Performance, with the game's own loop ---------------------------------------------------
  for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const { context, page } = await openGame(w, h);
    const seconds = GPU ? 12 : 8;
    const sample = async (scene, setup) => {
      await page.evaluate(setup);
      await page.waitForTimeout(GPU ? 1500 : 3000);
      const r = await page.evaluate(async (s) => {
        const m = window.__kallara;
        m.perf.reset();
        m.perf.warmupFrames = 1;
        const frames = [];
        let last = performance.now();
        const end = last + s * 1000;
        const phys = [];
        const ai = [];
        await new Promise((done) => {
          const f = (t) => {
            frames.push(t - last);
            last = t;
            phys.push(m.physics.lastStepMs);
            ai.push(m.cannibalDirector.lastUpdateMs);
            t < end ? requestAnimationFrame(f) : done();
          };
          requestAnimationFrame(f);
        });
        const snap = m.perf.getSnapshot(m.renderer, m.physics.lastStepMs, m.cannibalDirector.lastUpdateMs);
        const avg = (v) => +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(3);
        return { ...snap, frames: frames.length, physicsMs: avg(phys), aiMs: avg(ai), jsHeapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(0), colliders: m.physics.colliderCount };
      }, seconds);
      report.performance.push({ resolution: `${w}x${h}`, scene, ...r });
      console.log(`${w}x${h} ${scene}: ${r.fps} fps, p50/p95/p99 ${r.frameMs.p50}/${r.frameMs.p95}/${r.frameMs.p99} ms, cpu ${r.cpuFrameMs}, calls ${r.drawCalls}, tris ${r.triangles}`);
    };
    const place = (x, z, yaw) => `{const m=window.__kallara;m.player.position.set(${x},20,${z});m.player.yaw=${yaw};m.player.pitch=0;m.survival.respawn();}`;
    await sample('spawn', place(0, 1480, 0));
    await sample('inland forest', place(0, 300, 0));
    await sample('enemy encounter', `${place(36, 1434, -1.9)}{const m=window.__kallara;m.cannibalDirector.agents.forEach((a,i)=>{a.group.position.set(50+i*3,0,1424+i*4);a.state='patrol'});m.survival.applyDamage=()=>{};}`);
    await sample('construction (12 structures)', `${place(6, 1484, 1.57)}{const m=window.__kallara;const t=[['temporary_shelter',{log:4}],['campfire',{stick:4,small_stone:4}],['defensive_wall',{log:5}],['log_holder',{stick:6}]];const s=[];for(let i=0;i<12;i++){const [type,contributed]=t[i%4];s.push({id:'p'+i,type,position:[-1-(i%4)*3.2,1.75,1479+Math.floor(i/4)*4],yaw:0,contributed,storedLogs:6});}m.construction.restore(s);}`);
    const stream = await page.evaluate(() => {
      const m = window.__kallara;
      const t = [];
      for (let i = 0; i < 10; i++) {
        m.player.position.set(0, 60, 1300 - i * 128);
        const t0 = performance.now();
        m.chunks.update(0, 1300 - i * 128, 0);
        m.forest.update(0, 1300 - i * 128);
        t.push(performance.now() - t0);
      }
      return { worstMs: +Math.max(...t).toFixed(1), meanMs: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1) };
    });
    report.performance.push({ resolution: `${w}x${h}`, scene: 'crossing a 128 m chunk border (JavaScript)', ...stream });
    console.log(`${w}x${h} chunk border: mean ${stream.meanMs} ms, worst ${stream.worstMs} ms`);
    await context.close();
  }
}

try {
  if (ONLY !== 'perf') await gameplay();
  if (ONLY !== 'play') await performanceRuns();
} finally {
  const failed = report.checks.filter((c) => !c.ok).length;
  report.summary = { passed: report.checks.length - failed, failed, consoleErrors: report.consoleErrors.length, failedRequests: report.failedRequests.length };
  fs.writeFileSync(path.join(OUT, `results${GPU ? '-gpu' : ''}${ONLY ? `-${ONLY}` : ''}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.summary), report.consoleErrors.slice(0, 5), report.failedRequests.slice(0, 5));
  await browser.close();
  server.close();
  if (failed || report.consoleErrors.length) process.exitCode = 1;
}
