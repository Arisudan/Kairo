import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { SHORES } from '../src/game/world/land.ts';
import { buildDistricts } from '../src/game/world/Districts.ts';
import { drawnShore } from '../src/game/world/look/Coast.ts';
import { SURFACE, surfaceOf } from '../src/game/world/look/Ground.ts';

test('the drawn coast covers all the shore that can be walked on, and stays near it', () => {
  for (const shore of SHORES) {
    const line = drawnShore(shore);
    const reach = (points, along) => {
      const i = Math.max(1, points.findIndex(([a]) => a >= along));
      const [[a, from], [b, to]] = [points[i - 1], points[i]];
      return from + ((to - from) * (along - a)) / (b - a);
    };
    const [first, last] = [shore.points[0][0], shore.points.at(-1)[0]];
    for (let along = first; along <= last; along += 0.5) {
      const extra = reach(line, along) - reach(shore.points, along);
      assert.ok(extra > -1e-6 && extra < 5, `${shore.side} ${along}: ${extra.toFixed(2)} m`);
    }
    assert.equal(line[0][1], shore.points[0][1]);
    assert.equal(line.at(-1)[1], shore.points.at(-1)[1]);
  }
});

test('ground colours are told apart', () => {
  for (const [color, kind] of [[0x739c58, 'grass'], [0x6f9a55, 'grass'], [0xead9a8, 'sand'], [0x565a60, 'asphalt'], [0x3a3d42, 'asphalt'],
    [0xf0ede4, 'line'], [0xe6e0d2, 'kerb'], [0xc4beb2, 'plain'], [0x26282b, 'plain'], [0xb88b5a, 'plain'], [0x4f8f96, 'plain']]) {
    assert.equal(surfaceOf(color), SURFACE[kind], color.toString(16));
  }
});

test('all flat ground says what it is made of, and shares one material', () => {
  const { group } = buildDistricts(new Group());
  const flats = ['Coastline', 'Roads', 'BeachDistrict'].map((name) => group.getObjectByName(name));
  for (const { geometry } of flats) assert.equal(geometry.getAttribute('surface').count, geometry.getAttribute('position').count);
  assert.equal(new Set(flats.map(({ material }) => material)).size, 1);
});
