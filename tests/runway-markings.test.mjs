import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try {
      return next(spec, context);
    } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
const { runwayPaint, runwayNumbers, holdLines, HOLD_SHORT } = await import('../src/game/world/runwayMarkings.ts');
const { CONNECTORS, RUNWAY } = await import('../src/data/airportPlan.ts');
const mid = (RUNWAY.minZ + RUNWAY.maxZ) / 2;
const centre = (RUNWAY.minX + RUNWAY.maxX) / 2;

test('the paint stays on the runway and is the same from both ends and both sides', () => {
  const paint = runwayPaint(RUNWAY);
  const key = (x0, x1, z0, z1) => [x0, x1, z0, z1].map((v) => v.toFixed(3)).join();
  const all = new Set(paint.map((p) => key(p.minX, p.maxX, p.minZ, p.maxZ)));
  for (const p of paint) {
    assert.ok(p.minX >= RUNWAY.minX && p.maxX <= RUNWAY.maxX && p.minZ >= RUNWAY.minZ && p.maxZ <= RUNWAY.maxZ);
    assert.ok(all.has(key(2 * centre - p.maxX, 2 * centre - p.minX, p.minZ, p.maxZ)), 'no match at the other end');
    assert.ok(all.has(key(p.minX, p.maxX, 2 * mid - p.maxZ, 2 * mid - p.minZ)), 'no match across the centre line');
  }
});

test('no two pieces of white paint overlap, the numbers included', () => {
  const boxes = runwayPaint(RUNWAY);
  for (const text of ['09', '27']) {
    const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const n of runwayNumbers(RUNWAY, 0.2).filter((n) => n.text === text)) {
      n.geometry.computeBoundingBox();
      const { min, max } = n.geometry.boundingBox;
      Object.assign(b, { minX: Math.min(b.minX, min.x), maxX: Math.max(b.maxX, max.x), minZ: Math.min(b.minZ, min.z), maxZ: Math.max(b.maxZ, max.z) });
    }
    boxes.push(b);
  }
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    assert.ok(a.minX >= b.maxX || a.maxX <= b.minX || a.minZ >= b.maxZ || a.maxZ <= b.minZ, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
  }));
});

test('09 is at the west end, 27 at the east, and both face the sky', () => {
  for (const { text, geometry } of runwayNumbers(RUNWAY, 0.2)) {
    geometry.computeBoundingBox();
    assert.equal(geometry.boundingBox.max.x < centre, text === '09');
    const p = geometry.attributes.position, [a, b, c] = geometry.index.array;
    const up = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
    assert.ok(up > 0, `${text} is face down`);
  }
});

test('each link has hold lines across it, well short of the runway', () => {
  for (const link of CONNECTORS) {
    const lines = holdLines(link, RUNWAY.maxZ);
    assert.ok(lines.length > 4);
    for (const l of lines) {
      assert.ok(l.minX >= link.minX && l.maxX <= link.maxX && l.minZ >= RUNWAY.maxZ + HOLD_SHORT && l.maxZ <= link.maxZ);
    }
  }
});
