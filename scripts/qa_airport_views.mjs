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
  front: { from: [-14, 3.4, -574], to: [52, 11, -600], player: [20, -584] },
  elevated: { from: [-150, 62, -520], to: [30, 8, -632], player: [20, -584] },
  gate: { from: [87, 3.4, -679], to: [40, 7.5, -676], player: [70, -690] },
  bridge: { from: [70, 5.4, -688], to: [54, 5, -679], player: [70, -684] },
  apron: { from: [150, 16, -748], to: [30, 6, -672], player: [70, -690] },
  interior: { from: [-62, 2.4, -634], to: [40, 6, -632], player: [-50, -634] },
  hills: { from: [-60, 4, -836], to: [20, 14, -1200], player: [70, -690] },
  runway: { from: [650, 20, -877.5], to: [300, 0, -877.5], player: [560, -790] },
};
/** The game's own third-person camera and HUD, looking along `heading` (0 is +z, south), with the mouse moved `tilt` pixels. */
const PLAYED = {
  'played-gate': { player: [78, -683], heading: -1.75, tilt: -62 },
  'played-forecourt': { player: [-14, -577], heading: 2.25, tilt: -72 },
  'played-hall': { player: [-46, -630], heading: Math.PI / 2 + 0.12, tilt: -52 },
  'played-arrival': { player: [19, -622], heading: Math.PI, tilt: -72 },
  'played-atrium': { player: [18, -644], heading: 1.1, tilt: -100 },
  'played-checkin': { player: [-36, -602.6], heading: -1.75, tilt: -70 },
  'played-lounge': { player: [14, -649], heading: 1.95, tilt: -70 },
  'played-shops': { player: [84, -629], heading: 1.0, tilt: -74 },
  'played-apron': { player: [98, -742], heading: -0.95, tilt: -58 },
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
// The button may not be listening yet on a busy machine, so press it until the mode has changed.
for (let i = 0; i < 40 && (await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure'; i++) {
  await page.locator('#w-mode-adv').click({ force: true });
  await page.waitForTimeout(500);
}
if ((await page.evaluate(() => window.__KAIRO__.mode)) !== 'adventure') throw new Error('Adventure Mode did not start');
await page.waitForLoadState('networkidle').catch(() => {});
/** The longest frames of the first approach, while the airport is being put together. */
const approach = await page.evaluate(() => {
  const k = window.__KAIRO__;
  k.stepSimulation(4, 0.05);
  k.teleportPlayer(20, -584);
  return Array.from({ length: 24 }, () => {
    const start = performance.now();
    k.stepSimulation(1, 0.05);
    return Math.round(performance.now() - start);
  });
});
const metrics = { kind, approachFrameMs: approach, renderer: await page.evaluate(() => window.__KAIRO__.glRenderer), views: {} };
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
    // Drawn several times: the first may still be compiling shaders. The middle time is kept.
    const times = [];
    let cost;
    for (let i = 0; i < 4; i++) {
      const start = performance.now();
      cost = window.__KAIRO__.viewFrom(v.from, v.to);
      // Reading a pixel back waits for the frame to be finished.
      const gl = document.querySelector('#world canvas, canvas').getContext('webgl2');
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (i) times.push(performance.now() - start);
    }
    return { ...cost, softwareRenderMs: Math.round(times.sort((a, b) => a - b)[1]), data: document.querySelector('#world canvas, canvas').toDataURL('image/jpeg', 0.86) };
  }, view);
  save(name, data);
  metrics.views[name] = cost;
}
for (const [name, view] of Object.entries(PLAYED).filter(([n]) => wanted(n))) {
  await settle(view.player);
  // Tilt is relative, and the view levels itself indoors: go to the steepest angle first, which is
  // 195 pixels past the one the game starts with.
  await page.evaluate(([h, t]) => { window.__KAIRO__.faceCamera(h, 2000); window.__KAIRO__.faceCamera(h, t); window.__KAIRO__.stepSimulation(8, 0.05); }, [view.heading, view.tilt - 195]);
  metrics.views[name] = await page.evaluate(() => ({ drawCalls: window.__KAIRO__.drawCalls, triangles: window.__KAIRO__.triangles, textures: window.__KAIRO__.textures }));
  await page.screenshot({ path: path.join(out, `${kind}-${name}.jpg`), type: 'jpeg', quality: 86 });
}
metrics.errors = errors;
fs.writeFileSync(path.join(out, `metrics-${kind}.json`), `${JSON.stringify(metrics, null, 2)}\n`);
console.log(JSON.stringify(metrics));
await browser.close();
