import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (spec, context, next) => {
    try { return next(spec, context); } catch (error) {
      if (spec.startsWith('.')) return next(`${spec}.ts`, context);
      throw error;
    }
  },
});
// The cabin paints its badge and dials on canvases; drawing on them is not what is tested here.
const pen = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };

const { Group, Mesh, Vector3 } = await import('three');
const { DriverView } = await import('../src/game/vehicles/interior/DriverView.ts');
const { CABINS } = await import('../src/game/vehicles/interior/specs.ts');
const { VEHICLES } = await import('../src/game/vehicles/TrafficManager.ts');

const camera = () => ({ cab: null, cabOutside: true, pitch: null, resetCabLook(pitch = 0.05) { this.pitch = pitch; } });
const car = (kind, yaw = 0) => ({ kind, yaw, position: new Vector3(10, 0.2, -4), group: new Group() });

/** Counts the cabin's geometries and materials as they are thrown away. */
function watch(group) {
  const left = new Set();
  group.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const thing of [node.geometry, node.material]) {
      if (left.has(thing)) continue;
      left.add(thing);
      thing.addEventListener('dispose', () => left.delete(thing));
    }
  });
  return left;
}

test('every road vehicle can be looked out of, switched back from and left', () => {
  const scene = new Group();
  const cam = camera();
  const view = new DriverView(scene, cam);
  for (const kind of Object.keys(VEHICLES)) {
    const driven = car(kind, Math.PI / 2);
    view.update(0.016, driven, 0, 0);
    assert.equal(view.active, false, `${kind}: chase view until asked`);

    view.toggle();
    view.update(0.016, driven, 5, 1);
    assert.equal(scene.children.length, 1, kind);
    assert.equal(scene.children[0].name, `cabin-${kind}`);
    assert.equal(driven.group.visible, false, `${kind}: the outside is hidden`);
    assert.equal(cam.cabOutside, false);
    assert.equal(cam.pitch, 0.27);
    // Facing +x, what is ahead of the middle is at greater x, and the driver's side at smaller z.
    const { eye } = CABINS[kind];
    assert.ok(Math.abs(cam.cab.x - (10 + eye.z)) < 1e-9 && Math.abs(cam.cab.z - (-4 - eye.x)) < 1e-9, `${kind}: eye at ${cam.cab.x},${cam.cab.z}`);
    const left = watch(scene.children[0]);

    view.toggle();
    view.update(0.016, driven, 5, 0);
    assert.equal(view.active, false);
    assert.equal(scene.children.length, 0, `${kind}: cabin removed`);
    assert.equal(left.size, 0, `${kind}: ${left.size} things not disposed`);
    assert.equal(driven.group.visible, true);
    assert.equal(cam.cab, null);
    assert.equal(cam.pitch, 0.05, 'the train cab gets its own level look back');
  }
});

test('leaving a car puts it back, and the next one opens in the chosen view', () => {
  const scene = new Group();
  const cam = camera();
  const view = new DriverView(scene, cam);
  const first = car('sedan');
  const second = car('schoolbus');
  view.toggle();
  view.update(0.016, first, 0, 0);
  view.update(0.016, null, 0, 0);
  assert.equal(first.group.visible, true);
  assert.equal(scene.children.length, 0);
  assert.equal(cam.cab, null);
  view.update(0.016, second, 0, 0);
  assert.equal(scene.children[0].name, 'cabin-schoolbus');
  assert.equal(second.group.visible, false);
  // Straight from one car to another, without a frame on foot.
  view.update(0.016, first, 0, 0);
  assert.equal(second.group.visible, true);
  assert.deepEqual(scene.children.map((c) => c.name), ['cabin-sedan']);
});

test('on foot the view takes nothing from the train cab', () => {
  const cam = camera();
  const train = { x: 1, y: 2, z: 3, yaw: 0 };
  cam.cab = train;
  const view = new DriverView(new Group(), cam);
  view.wanted = true;
  view.update(0.016, null, 0, 0);
  assert.equal(cam.cab, train);
  assert.equal(cam.pitch, null);
});
