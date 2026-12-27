import assert from 'node:assert/strict';
import { test } from 'node:test';

const { CameraManager, PITCH_MAX, PITCH_MIN } = await import('../src/game/camera/CameraManager.ts');
const { BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } = await import('three');
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }) });

const player = new Vector3(0, 0.16, 0);
function adventure() {
  const camera = new CameraManager();
  camera.setMode('adventure');
  return camera;
}
const run = (camera, seconds, colliders = [], at = player, driving = false) => {
  for (let t = 0; t < seconds; t += 1 / 60) camera.update(1 / 60, at, colliders, driving);
};
const facing = (camera) => camera.persp.getWorldDirection(new Vector3());

test('the view tips from well above to looking up, without going under the ground', () => {
  const camera = adventure();
  camera.orbitThirdPerson(0, 10000);
  run(camera, 1);
  assert.ok(Math.abs(facing(camera).y + Math.sin(PITCH_MAX)) < 0.01);
  camera.orbitThirdPerson(0, -100000);
  run(camera, 1);
  assert.ok(Math.abs(facing(camera).y + Math.sin(PITCH_MIN)) < 0.01, 'looks up');
  assert.ok(camera.persp.position.y >= 0.3);
});

test('a wall pulls the camera in at once, and it eases back out afterwards', () => {
  const camera = adventure();
  run(camera, 2);
  const open = camera.persp.position.distanceTo(player);
  const wall = new Mesh(new BoxGeometry(40, 40, 1), new MeshBasicMaterial());
  wall.name = 'BLD_Wall';
  const back = camera.persp.position.clone().sub(player).setY(0).normalize();
  wall.position.copy(back.multiplyScalar(3));
  wall.lookAt(0, 0, 0);
  wall.updateMatrixWorld();
  run(camera, 0.1, [wall]);
  const near = camera.persp.position.distanceTo(player);
  assert.ok(near < open - 3, `${near} of ${open}`);
  run(camera, 0.1);
  assert.ok(camera.persp.position.distanceTo(player) < open - 1, 'it snapped back');
  run(camera, 2);
  assert.ok(Math.abs(camera.persp.position.distanceTo(player) - open) < 0.1);
});

test('aiming narrows the view and draws in; looking behind turns round and back', () => {
  const camera = adventure();
  run(camera, 2);
  const before = facing(camera);
  const far = camera.persp.position.distanceTo(player);
  camera.aiming = true;
  run(camera, 2);
  assert.ok(camera.persp.fov < 36 && camera.persp.position.distanceTo(player) < far * 0.6);
  camera.aiming = false;
  camera.lookBehind = true;
  run(camera, 0.02);
  assert.ok(facing(camera).x * before.x < 0 && facing(camera).z * before.z < 0);
  camera.lookBehind = false;
  run(camera, 0.02);
  assert.ok(facing(camera).dot(before) > 0.9);
});

test('at the wheel the view swings back behind once the mouse is still', () => {
  const camera = adventure();
  camera.drivingSpeed = 12;
  const car = player.clone();
  const drive = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      car.x += 12 / 60; // driving east
      camera.update(1 / 60, car, [], true);
    }
  };
  camera.orbitThirdPerson(300, 0);
  drive(1);
  const looking = facing(camera).x;
  drive(5);
  assert.ok(facing(camera).x > 0.9 && facing(camera).x > looking, `${looking} then ${facing(camera).x}`);
  assert.ok(camera.persp.fov > 50, 'wider at speed');
});

test('a passing car shortens the boom instead of filling the screen', () => {
  const camera = adventure();
  run(camera, 2);
  const at = camera.persp.position.clone();
  const open = at.distanceTo(player);
  camera.vehicles = [{ x: at.x * 0.45, z: at.z * 0.45, yaw: 1, halfWidth: 1.5, halfLength: 1.5, height: 6 }];
  run(camera, 0.2);
  assert.ok(camera.persp.position.distanceTo(player) < open - 2);
});
