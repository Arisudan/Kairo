import assert from 'node:assert/strict';
import { test } from 'node:test';

const { CameraManager } = await import('../src/game/camera/CameraManager.ts');
const { Vector3 } = await import('three');
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }) });

function adventure() {
  const camera = new CameraManager();
  camera.setMode('adventure');
  return camera;
}
const player = new Vector3(3, 0.16, 4);

test('first person puts the camera at eye height, facing the way the explorer walks', () => {
  const camera = adventure();
  camera.toggleFirstPerson();
  camera.update(0.05, player, []);
  assert.deepEqual(camera.persp.position.toArray(), [3, 0.16 + 1.62, 4]);
  const facing = camera.persp.getWorldDirection(new Vector3());
  assert.ok(Math.abs(facing.y) < 1e-6, 'starts level');
  // Walking forward goes away from where the third-person camera would sit.
  assert.ok(facing.x < 0 && facing.z < 0);
  camera.orbitThirdPerson(0, -100);
  camera.update(0.05, player, []);
  assert.ok(camera.persp.getWorldDirection(facing).y > 0.3, 'dragging up looks up');
});

test('driving and town view never use the explorer eyes', () => {
  const camera = adventure();
  camera.toggleFirstPerson();
  for (let i = 0; i < 100; i++) camera.update(0.05, player, [], true);
  assert.ok(camera.persp.position.distanceTo(player) > 6);
  assert.equal(camera.isAtEyes(true), false);
  // Town View is gone: asking for it stays in Adventure.
  camera.setMode('town');
  assert.equal(camera.currentMode, 'adventure');
});

test('the camera button goes through every distance and first person', () => {
  const camera = adventure();
  const seen = [];
  for (let i = 0; i < 5; i++) {
    camera.cycleThirdPersonPreset();
    seen.push(camera.firstPerson);
  }
  assert.deepEqual(seen, [false, true, false, false, false]);
});
