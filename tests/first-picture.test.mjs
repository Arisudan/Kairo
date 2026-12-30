import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { drawByKinds } from '../src/game/world/firstPicture.ts';

const shown = (world) => world.children.filter((mesh) => mesh.layers.mask !== 0).length;

test('the first picture shows the kinds of material that fill the view, and the rest follow as their shaders are ready', async () => {
  const world = new Group();
  // Nine kinds, nearest first, two meshes of each; a mesh drawn only in another view keeps its layer.
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 2; j++) {
      const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ transparent: i > 4, flatShading: i % 2 > 0, alphaTest: i % 3 === 2 ? 0.5 : 0, side: i > 6 ? DoubleSide : 0, fog: i !== 3, vertexColors: i === 4 }));
      mesh.position.set(5 + i * 20, 0, j);
      world.add(mesh);
    }
  }
  world.children[17].layers.set(2);
  world.updateMatrixWorld();
  const asked = [];
  let ready;
  const addKind = drawByKinds(world, new Vector3(), (meshes) => {
    asked.push(meshes.length);
    return new Promise((resolve) => { ready = resolve; });
  });
  assert.equal(shown(world), 12);
  assert.ok(world.children.slice(0, 12).every((mesh) => mesh.layers.mask === 1), 'the nearest kinds come first');
  for (const drawn of [14, 16, 18]) {
    addKind();
    assert.equal(shown(world), drawn - 2, 'not before its shader is ready');
    ready();
    await Promise.resolve();
    assert.equal(shown(world), drawn);
  }
  addKind();
  assert.deepEqual(asked, [6, 1, 1, 1]);
  assert.equal(world.children[17].layers.mask, 4);
});

test('a kind whose shader will not prepare is still drawn', async () => {
  const world = new Group();
  for (let i = 0; i < 7; i++) world.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ alphaTest: i / 10, vertexColors: i > 3, transparent: i % 2 > 0, flatShading: i > 1 && i < 5, side: i > 5 ? DoubleSide : 0 })));
  world.updateMatrixWorld();
  const addKind = drawByKinds(world, new Vector3(), (meshes) => (meshes.length > 1 ? Promise.resolve() : Promise.reject(new Error('no shader'))));
  const before = shown(world);
  addKind();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(shown(world), before + 1);
});
