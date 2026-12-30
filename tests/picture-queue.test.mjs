import test from 'node:test';
import assert from 'node:assert/strict';
import { PictureQueue } from '../src/game/core/PictureQueue.ts';

/** A graphics card whose pictures are finished when the test says so. */
function card() {
  const fences = [];
  return {
    fences,
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, UNSIGNALED: 3,
    fenceSync: () => { const fence = { done: false }; fences.push(fence); return fence; },
    getSyncParameter: (fence) => (fence.done ? 4 : 3),
    deleteSync: () => {}, flush: () => {},
  };
}

test('a slow computer draws one picture at a time', () => {
  const gl = card();
  const queue = new PictureQueue(gl);
  assert.ok(queue.hasRoom(0));
  queue.add(0);
  assert.ok(!queue.hasRoom(16) && !queue.hasRoom(1500));
  gl.fences[0].done = true;
  assert.ok(queue.hasRoom(1600) && queue.slow);
  queue.add(1600);
  assert.ok(!queue.hasRoom(1616));
});

test('a computer that keeps up is not held back, and soon hardly watched', () => {
  const gl = card();
  const queue = new PictureQueue(gl);
  let now = 0;
  for (; now < 1600; now += 16) {
    assert.ok(queue.hasRoom(now), `at ${now}`);
    queue.add(now);
    for (const fence of gl.fences) fence.done = true;
  }
  assert.ok(!queue.slow && gl.fences.length < 35);
});

test('pictures overlap only once many were quick, and no longer when one is late', () => {
  const gl = card();
  const queue = new PictureQueue(gl);
  let now = 0;
  for (let i = 0; i < 30; i++, now += 16) {
    queue.add(now);
    assert.ok(!queue.hasRoom(now + 1), `picture ${i}`);
    gl.fences.at(-1).done = true;
    assert.ok(queue.hasRoom(now + 16));
  }
  now += 1000;
  queue.add(now);
  assert.ok(queue.hasRoom(now + 16));
  assert.ok(!queue.hasRoom(now + 120), 'late');
  gl.fences.at(-1).done = true;
  assert.ok(queue.hasRoom(now + 300) && queue.slow);
  queue.add(now + 300);
  assert.ok(!queue.hasRoom(now + 316));
});

test('a lost picture or a lost graphics context does not stop the view', () => {
  const gl = card();
  const queue = new PictureQueue(gl);
  queue.add(0);
  assert.ok(queue.hasRoom(30000));
  gl.fenceSync = () => null;
  queue.add(30000);
  assert.ok(queue.hasRoom(30016));
});
