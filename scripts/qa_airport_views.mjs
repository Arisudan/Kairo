// Photographs the airport from fixed places and records what each view costs to draw.
// Run `npm run build && npm run preview`, then:
//   node scripts/qa_airport_views.mjs <out folder> [desktop|mobile] [url] [view,view]
// The camera places are the same for every build, so two folders can be compared shot by shot.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, devices } from 'playwright';

const [out = 'evidence/airport', kind = 'desktop', url = 'http://127.0.0.1:4321/Kairo/', only] = process.argv.slice(2);
const mobile = kind === 'mobile';
/** Diagnostic views: a free camera with the HUD hidden. `player` is where the explorer stands meanwhile. */
const FREE = {
  overview: { from: [300, 120, -850], to: [20, 0, -650], player: [70, -684] },
  front: { from: [-52, 5, -556], to: [50, 9, -600], player: [20, -584] },
  elevated: { from: [-150, 62, -520], to: [30, 8, -632], player: [20, -584] },
  gate: { from: [104, 3.6, -678], to: [44, 7, -676], player: [96, -676] },
  bridge: { from: [70, 5.4, -688], to: [54, 5, -679], player: [70, -684] },
  apron: { from: [150, 16, -748], to: [30, 6, -672], player: [70, -690] },
  interior: { from: [-62, 2.4, -634], to: [40, 6, -632], player: [-50, -634] },
  runway: { from: [650, 20, -877.5], to: [300, 0, -877.5], player: [560, -790] },
};
/** The game's own third-person camera and HUD, looking along `heading` (0 is +z, south). */
const PLAYED = {
  'played-gate': { player: [74, -682], heading: -2.0 + Math.PI / 6 },
  'played-forecourt': { player: [18, -574], heading: Math.PI },
  'played-hall': { player: [-30, -634], heading: Math.PI / 2 },
};
const wanted = (name) => !only || only.split(',').includes(name);

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext(mobile ? { ...devices['Pixel 7'] } : { viewport: { width: 1600, height: 900 } });
await context.addInitScript(() => localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' })));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__KAIRO__ && document.getElementById('world')?.classList.contains('ready'), null, { timeout: 180000 });
await page.locator('#w-mode-adv').click({ force: true });
await page.waitForLoadState('networkidle').catch(() => {});
const metrics = { kind, renderer: await page.evaluate(() => window.__KAIRO__.glRenderer), views: {} };
/** The frame is read back in the same task that drew it, as the canvas is not kept afterwards. */
const save = (name, data) => fs.writeFileSync(path.join(out, `${kind}-${name}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
const settle = ([x, z]) => page.evaluate(async ([px, pz]) => {
  const k = window.__KAIRO__;
  k.teleportPlayer(px, pz);
  // The airport is put together over several frames as the explorer comes near.
  for (let i = 0; i < 4; i++) {
    k.stepSimulation(12, 0.05);
    await new Promise((r) => setTimeout(r, 30));
  }
}, [x, z]);
for (const [name, view] of Object.entries(FREE).filter(([n]) => wanted(n))) {
  await settle(view.player);
  const { data, ...cost } = await page.evaluate((v) => {
    const cost = window.__KAIRO__.viewFrom(v.from, v.to);
    return { ...cost, data: document.querySelector('#world canvas, canvas').toDataURL('image/jpeg', 0.86) };
  }, view);
  save(name, data);
  metrics.views[name] = cost;
}
for (const [name, view] of Object.entries(PLAYED).filter(([n]) => wanted(n))) {
  await settle(view.player);
  await page.evaluate((h) => { window.__KAIRO__.faceCamera(h); window.__KAIRO__.stepSimulation(6, 0.05); }, view.heading);
  metrics.views[name] = await page.evaluate(() => ({ drawCalls: window.__KAIRO__.drawCalls, triangles: window.__KAIRO__.triangles, textures: window.__KAIRO__.textures }));
  await page.screenshot({ path: path.join(out, `${kind}-${name}.jpg`), type: 'jpeg', quality: 86 });
}
metrics.errors = errors;
fs.writeFileSync(path.join(out, `metrics-${kind}.json`), `${JSON.stringify(metrics, null, 2)}\n`);
console.log(JSON.stringify(metrics, null, 1));
await browser.close();
