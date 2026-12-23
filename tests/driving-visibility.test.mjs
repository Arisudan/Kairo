import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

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
globalThis.document = { dispatchEvent: () => true }; // load progress and ready events
const { CharacterController } = await import('../src/game/characters/CharacterController.ts');
const { Group } = await import('three');

function make() {
  const c = new CharacterController('');
  let finish;
  const released = new Promise((resolve) => { finish = resolve; });
  // Each explorer gets its own model, as with two real files.
  c.loader.loadAsync = () => released.then(() => ({ scene: new Group(), animations: [] }));
  return { c, finish };
}
const visible = (c) => ({
  standIn: c.placeholders[c.gender].visible,
  rig: c.rigs[c.gender]?.root.visible ?? false,
});
const hidden = { standIn: false, rig: false };

test('driving hides the stand-in, and a model arriving mid-drive stays hidden', async () => {
  const { c, finish } = make();
  c.init('male', [0, 0, 0], 0, [1, 0, 1], 0);
  assert.equal(visible(c).standIn, true);
  c.setDriving(true);
  assert.deepEqual(visible(c), hidden);
  const loaded = c.preloadInactiveGender(); // companion finishing also re-syncs
  finish();
  await loaded;
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(c.isAuthoredAvatarReady, 'model did load');
  assert.deepEqual(visible(c), hidden);
  c.setDriving(false);
  assert.deepEqual(visible(c), { standIn: false, rig: true });
});

test('leaving the car without a model brings the stand-in back', () => {
  const { c } = make();
  c.init('female', [0, 0, 0], 0, [1, 0, 1], 0);
  c.setDriving(true);
  assert.deepEqual(visible(c), hidden);
  c.setDriving(false);
  assert.equal(visible(c).standIn, true);
});
