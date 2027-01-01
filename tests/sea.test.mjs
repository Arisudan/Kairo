import test from 'node:test';
import assert from 'node:assert/strict';
import { SHORE_REACH, shoreMap, WAVES } from '../src/game/world/look/Sea.ts';

test('eight waves, four long and four short, all of their own length and direction', () => {
  assert.equal(WAVES.length, 8);
  assert.ok(WAVES.slice(0, 4).every(([length]) => length > 12) && WAVES.slice(4).every(([length]) => length < 12));
  assert.equal(new Set(WAVES.map(([, turn]) => turn)).size, 8);
  for (const [a] of WAVES) for (const [b] of WAVES) if (a > b) assert.ok(Math.abs(a / b - Math.round(a / b)) > 0.01, `${a} is no multiple of ${b}`);
  // The highest crest stays under the ground's surface, 0.475 m above still water.
  assert.ok(WAVES.slice(0, 4).reduce((sum, [, , height]) => sum + height, 0.055) < 0.4);
});

test('the shore map tells land, beach, quay and open sea apart', () => {
  const { data, size, area } = shoreMap();
  const at = (x, z) => {
    const i = Math.floor(((z - area.z) / area.d) * size) * size + Math.floor(((x - area.x) / area.w) * size);
    return { off: (data[i * 4] / 255) * SHORE_REACH, beach: data[i * 4 + 1] === 255 };
  };
  assert.equal(at(0, 0).off, 0, 'the town');
  assert.equal(at(-20, 66).off, 0, 'the shore beyond the beach');
  const surf = at(-20, 85);
  assert.ok(surf.beach && surf.off > 5 && surf.off < 15, 'off the beach');
  assert.ok(!at(62, 0).beach && at(62, 0).off > 2, 'off the town quay');
  assert.equal(Math.round(at(250, 60).off), SHORE_REACH, 'open sea');
});
