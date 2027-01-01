import test from 'node:test';
import assert from 'node:assert/strict';
import { RouteGuide } from '../src/game/navigation/RouteGuide.ts';

const route = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];

test('the ribbon covers every segment of the route before the explorer walks', () => {
  const guide = new RouteGuide();
  guide.set(route);
  assert.equal(guide.group.visible, true);
  assert.equal(guide.ribbon.geometry.index.count, 12);
});

test('the explorer passes points as they walk and the ribbon shortens behind them', () => {
  const guide = new RouteGuide();
  guide.set(route);
  const next = guide.update({ x: 1, z: 0 });
  assert.deepEqual(next, { x: 10, z: 0 });
  assert.equal(guide.ribbon.geometry.drawRange.start, 0);
  assert.equal(guide.ribbon.geometry.drawRange.count, 12);
  assert.deepEqual(guide.update({ x: 9.5, z: 0.3 }), { x: 10, z: 10 });
  assert.equal(guide.ribbon.geometry.drawRange.start, 6);
  assert.equal(guide.ribbon.geometry.drawRange.count, 6);
});

test('the arrow points at the next turn and the guide hides on arrival', () => {
  const guide = new RouteGuide();
  guide.set(route);
  guide.update({ x: 0, z: 0 });
  assert.ok(Math.abs(guide.arrow.position.x - 3) < 1e-9 && Math.abs(guide.arrow.position.z) < 1e-9);
  guide.update({ x: 10, z: 0 });
  assert.equal(guide.update({ x: 10, z: 9 }), null);
  assert.equal(guide.group.visible, false);
});

test('clearing the guide hides it and an empty route is never shown', () => {
  const guide = new RouteGuide();
  guide.set(route);
  guide.clear();
  assert.equal(guide.group.visible, false);
  assert.equal(guide.update({ x: 0, z: 0 }), null);
});

test('a straight walk from the explorer shows a ribbon and a turn arrow', () => {
  const guide = new RouteGuide();
  guide.set([{ x: 0, z: 0 }, { x: 6, z: 0 }]);
  assert.equal(guide.group.visible, true);
  assert.equal(guide.update({ x: 0, z: 0 }).x, 6);
  assert.ok(Math.abs(guide.arrow.position.x - 3) < 1e-9);
});
