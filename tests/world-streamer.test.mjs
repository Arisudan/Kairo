import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts') && !/\.[a-z]+$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { WorldStreamer, chunkDistance, chunkKey, CHUNK_SIZE, LOAD_DISTANCE, UNLOAD_DISTANCE } =
  await import('../src/game/world/WorldStreamer.ts');
const { buildDistricts } = await import('../src/game/world/Districts.ts');
const { PhysicsWorld } = await import('../src/game/physics/PhysicsWorld.ts');
const { Group, Vector3 } = await import('three');

const setup = () => {
  const chunk = {
    key: '0,0', bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
    detail: { visible: true }, silhouette: { visible: false }, solids: [],
  };
  const log = [];
  const streamer = new WorldStreamer([chunk], { load: () => log.push('load'), unload: () => log.push('unload') });
  return { chunk, log, streamer };
};

test('a chunk loads within 260 m and unloads beyond 340 m', () => {
  const { chunk, log, streamer } = setup();
  const at = (d) => streamer.update(10 + d, 5);
  at(LOAD_DISTANCE + 1);
  assert.deepEqual(log, []);
  assert.equal(chunk.detail.visible, false);
  assert.equal(chunk.silhouette.visible, true);
  at(LOAD_DISTANCE);
  at(UNLOAD_DISTANCE);
  assert.deepEqual(log, ['load']);
  assert.equal(chunk.detail.visible, true);
  assert.equal(chunk.silhouette.visible, false);
  at(UNLOAD_DISTANCE + 1);
  at(LOAD_DISTANCE + 1);
  assert.deepEqual(log, ['load', 'unload']);
});

test('the town view keeps far detail on screen but not its colliders', () => {
  const { chunk, log, streamer } = setup();
  streamer.update(5000, 5, true);
  assert.equal(chunk.detail.visible, true);
  assert.equal(chunk.silhouette.visible, false);
  assert.deepEqual(log, []);
});

test('district chunks hold every collision box, and ground is never streamed', () => {
  const built = buildDistricts(new Group());
  const hulls = built.collisionRoots[0].children;
  assert.equal(built.chunks.reduce((n, c) => n + c.solids.length, 0), hulls.length);
  for (const chunk of built.chunks) {
    for (const h of chunk.solids) {
      assert.equal(chunkKey(h.position.x, h.position.z), chunk.key);
      assert.equal(chunkDistance(chunk, h.position.x, h.position.z), 0);
    }
    if (!chunk.detail) continue;
    const { min, max } = chunk.detail.geometry.boundingBox;
    assert.ok(max.y > 0.35, `${chunk.key} streams only ground`);
    assert.ok(chunk.bounds.minX <= min.x && chunk.bounds.maxX >= max.x);
  }
  assert.ok(CHUNK_SIZE === 128 && built.chunks.length > 4);
});

test('a chunk\'s colliders come and go with it', async () => {
  const physics = new PhysicsWorld();
  await physics.init();
  const built = buildDistricts(new Group());
  const chunk = built.chunks.find((c) => c.solids.some((h) => h.name === 'BLD_Hospital'));
  const hull = chunk.solids.find((h) => h.name === 'BLD_Hospital');
  const hits = () => {
    physics.step(1 / 60);
    return !!physics.castRay(new Vector3(hull.position.x, 40, hull.position.z), new Vector3(0, -1, 0), 60);
  };
  physics.addChunk(chunk.key, chunk.solids);
  physics.addChunk(chunk.key, chunk.solids);
  const count = physics.world.colliders.len();
  assert.ok(count > 0 && count <= chunk.solids.length, 'adding twice must not double them');
  assert.equal(hits(), true);
  physics.removeChunk(chunk.key);
  assert.equal(physics.world.colliders.len(), 0);
  assert.equal(hits(), false);
  physics.dispose();
});

test('a game that starts at once ends up with the same world, a chunk a frame', () => {
  const corners = (built) => built.chunks.reduce((n, c) => n + (c.detail?.geometry.getAttribute('position').count ?? 0), 0);
  const whole = buildDistricts(new Group());
  assert.equal(whole.fillNext(0, 0), false, 'without a start everything is built');
  const built = buildDistricts(new Group(), { x: 0, z: 0 });
  assert.equal(built.collisionRoots[0].children.length, whole.collisionRoots[0].children.length, 'every collision box is there from the start');
  const near = (c) => chunkDistance(c, 0, 0) <= 40;
  assert.ok(built.chunks.filter(near).some((c) => c.detail), 'the player starts among finished things');
  assert.ok(corners(built) < corners(whole) / 2, 'most of the detail waits');
  let frames = 0;
  while (built.fillNext(0, 0)) assert.ok(++frames < 200);
  assert.equal(corners(built), corners(whole));
  assert.deepEqual(built.chunks.map((c) => c.key), whole.chunks.map((c) => c.key));
});
