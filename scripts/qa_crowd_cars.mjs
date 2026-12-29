/**
 * Do the townspeople walk into standing cars? Runs the built game's own crowd worker on its own
 * walking grid, with the same seed and the same fixed steps every time, so two builds compare
 * like for like.
 *
 *   npm run build && npx astro preview --port 4330 &
 *   node scripts/qa_crowd_cars.mjs http://127.0.0.1:4330/Kairo/ [shot.png]
 *
 * The cars are injected into the worker's input: they are not drawn in the game, and the picture
 * is a plan view of where people walked.
 */
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4330/Kairo/', shot] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
await page.addInitScript(() => {
  localStorage.setItem('kairo_profile_v1', JSON.stringify({ version: 1, name: 'QA Scout', gender: 'male' }));
  const Real = window.Worker;
  window.Worker = class extends Real {
    constructor(script, options) {
      super(script, options);
      this.script = String(script);
    }
    postMessage(message, transfer) {
      if (message?.kind === 'start' && message.grid) window.__crowd = { grid: structuredClone(message.grid), script: this.script };
      super.postMessage(message, transfer ?? []);
    }
  };
});
await page.goto(url);
await page.locator('#entry-play').click();
await page.waitForFunction(() => window.__crowd, null, { timeout: 180000 });
// The game itself is not under test from here on, and should not share the processor.
await page.evaluate(() => window.__KAIRO__.setManualStepping(true));

const result = await page.evaluate(async () => {
  const STRIDE = 6;
  const DT = 1 / 15;
  const { grid, script } = window.__crowd;
  /** Runs 150 s from the start of the day's simulation; `carsAt(t)` is what stands there then. */
  async function simulate(carsAt, see) {
    const worker = new Worker(script, { type: 'module' });
    worker.postMessage({ kind: 'start', grid });
    let buffer = new ArrayBuffer(4096 * STRIDE * 4);
    const started = performance.now();
    for (let tick = 0; tick < 150 * 15; tick++) {
      const t = tick * DT;
      const input = {
        x: 20, z: 6, hour: 12, vehicles: new Float32Array(0), signals: new Uint8Array(16).fill(3),
        crossingClosed: false, standing: carsAt(t),
      };
      // A hair over one step, so that rounding never leaves a tick with no step in it.
      const reply = new Promise((done) => { worker.onmessage = ({ data }) => done(data); });
      worker.postMessage({ kind: 'tick', dt: DT + 1e-9, input, buffer }, [buffer]);
      buffer = await reply;
      see(t, new Float32Array(buffer));
    }
    worker.terminate();
    return performance.now() - started;
  }

  // Where people walk when there are no cars: the cars go on the busiest places.
  const visits = new Map();
  const was = [];
  const quietMs = await simulate(() => [], (t, b) => {
    for (let i = 0; i * STRIDE < b.length; i++) {
      const [x, z, , , , shown] = b.subarray(i * STRIDE, (i + 1) * STRIDE);
      const last = was[i];
      was[i] = [x, z];
      if (!shown || t < 40 || !last || Math.hypot(x - last[0], z - last[1]) < 0.02) continue;
      const key = `${Math.floor(x)},${Math.floor(z)}`;
      visits.set(key, (visits.get(key) ?? 0) + 1);
    }
  });
  const spots = [];
  for (const [key] of [...visits].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const [x, z] = key.split(',').map((n) => Number(n) + 0.5);
    if (spots.every((s) => Math.hypot(s.x - x, s.z - z) > 10)) spots.push({ x, z });
    if (spots.length === 20) break;
  }
  const cars = spots.map(({ x, z }, i) => {
    const [hx, hz] = i % 2 ? [2.2, 1.05] : [1.05, 2.2];
    return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
  });

  // The cars stop at 40 s, over whoever is there, and drive off at 120 s.
  const inside = (o, x, z) => x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ;
  const last = [];
  const entered = new Set();
  const trail = [];
  const out = { cars: cars.length, entries: 0, people: 0, coveredAtStop: 0, stillCovered5sLater: 0, ticksInside: 0, walkedWhileStanding: 0, walkedAfter: 0 };
  const busyMs = await simulate((t) => (t >= 40 && t < 120 ? cars : []), (t, b) => {
    for (let i = 0; i * STRIDE < b.length; i++) {
      const [x, z, , , , shown] = b.subarray(i * STRIDE, (i + 1) * STRIDE);
      const p = last[i];
      const now = shown && cars.some((o) => inside(o, x, z));
      last[i] = shown ? { x, z, inside: now } : undefined;
      if (!shown || !p) continue;
      const step = Math.hypot(x - p.x, z - p.z);
      if (step < 1) out[t >= 120 ? 'walkedAfter' : t >= 40 ? 'walkedWhileStanding' : 'skip'] += step;
      if (t < 40 || t >= 120) continue;
      if (now) out.ticksInside++;
      if (t < 40 + DT / 2 && now) out.coveredAtStop++;
      else if (t > 40 + DT / 2 && now && !p.inside) {
        out.entries++;
        entered.add(i);
      }
      if (now && Math.abs(t - 45) < DT / 2) out.stillCovered5sLater++;
      if (cars.some((o) => Math.hypot(x - (o.minX + o.maxX) / 2, z - (o.minZ + o.maxZ) / 2) < 9)) trail.push([x, z, i]);
    }
  });
  delete out.skip;
  out.people = entered.size;
  out.walkedWhileStanding = Math.round(out.walkedWhileStanding);
  out.walkedAfter = Math.round(out.walkedAfter);
  out.workerMs = { withoutCars: Math.round(quietMs), withCars: Math.round(busyMs) };

  // Plan view round the busiest car.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 900;
  canvas.style.cssText = 'position:fixed;inset:0;z-index:99999';
  document.body.append(canvas);
  const g = canvas.getContext('2d');
  const car = cars[0];
  const scale = 50;
  const px = (x) => 450 + (x - (car.minX + car.maxX) / 2) * scale;
  const pz = (z) => 450 + (z - (car.minZ + car.maxZ) / 2) * scale;
  g.fillStyle = '#20262b';
  g.fillRect(0, 0, 900, 900);
  for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) {
    g.fillStyle = grid.cells[r * grid.cols + c] ? '#d9d4c7' : '#5a6066';
    g.fillRect(px(grid.minX + c * grid.size), pz(grid.minZ + r * grid.size), grid.size * scale + 1, grid.size * scale + 1);
  }
  g.fillStyle = 'rgba(225,90,40,0.75)';
  for (const o of cars) g.fillRect(px(o.minX), pz(o.minZ), (o.maxX - o.minX) * scale, (o.maxZ - o.minZ) * scale);
  g.fillStyle = '#14345c';
  for (const [x, z] of trail) g.fillRect(px(x) - 2, pz(z) - 2, 4, 4);
  g.fillStyle = '#fff';
  g.font = '22px sans-serif';
  g.fillText('Where townspeople were, 40-120 s, round a standing car (orange)', 20, 34);
  return out;
});

console.log(JSON.stringify(result));
if (shot) await page.screenshot({ path: shot });
await browser.close();
