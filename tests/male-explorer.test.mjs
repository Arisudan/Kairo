import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
const { adoptMeshes } = await import('../src/game/characters/adoptMeshes.ts');
const { FacialAnimationManager } = await import('../src/game/characters/FacialAnimationManager.ts');
const { FootIKController } = await import('../src/game/characters/FootIKController.ts');
const { SecondaryMotionManager } = await import('../src/game/characters/SecondaryMotionManager.ts');
const { RagdollController } = await import('../src/game/physics/RagdollController.ts');

/** The model as the game's loader builds it, without its pictures, which need a browser. */
async function load(name) {
  const bytes = readFileSync(new URL(`../public/models/characters/${name}.glb`, import.meta.url));
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) for (const key of Object.keys(m)) if (key.endsWith('Texture')) delete m[key];
  for (const m of json.materials ?? []) for (const key of Object.keys(m.pbrMetallicRoughness ?? {})) if (key.endsWith('Texture')) delete m.pbrMetallicRoughness[key];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.from(bytes.subarray(0, 20));
  head.writeUInt32LE(12 + 8 + text.length + bytes.length - 20 - length, 8);
  head.writeUInt32LE(text.length, 12);
  const glb = Buffer.concat([head, text, bytes.subarray(20 + length)]);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '');
}

/** The names of the bones each runtime manager finds. */
function found(root) {
  const facial = new FacialAnimationManager();
  facial.bind(root);
  const footIK = new FootIKController();
  footIK.bind(root);
  const secondary = new SecondaryMotionManager();
  secondary.bind(root);
  const ragdoll = new RagdollController({});
  ragdoll.bindSkeleton(root);
  return {
    head: Boolean(facial.headBone && facial.neckBone),
    feet: Boolean(footIK.leftFoot && footIK.rightFoot),
    hair: Boolean(secondary.hairBone && secondary.chestBone),
    limbs: ['DEF-spine.003', 'DEF-upper_arm.L', 'DEF-shin.R'].some((n) => ragdoll.bones.has(n)),
  };
}

test('the male Explorer\'s bones are found under the names the loader changes', async () => {
  const { scene } = await load('hero_male_far');
  // Without the mark, the dotted names match nothing: this is how the older models behave.
  assert.deepEqual(found(scene), { head: false, feet: false, hair: false, limbs: false });
  scene.userData.dottedBones = true;
  // The ragdoll keeps to the pelvis: driving the limbs is untuned.
  assert.deepEqual(found(scene), { head: true, feet: true, hair: true, limbs: false });
});

test('the detailed model takes over the light one\'s bones and leaves one set of meshes', async () => {
  const far = await load('hero_male_far');
  const near = await load('hero_male');
  const names = (gltf) => gltf.animations.map((c) => `${c.name} ${c.duration.toFixed(3)}`);
  assert.deepEqual(names(far), names(near));
  const bones = new Set();
  far.scene.traverse((o) => { if (o.isBone) bones.add(o); });
  adoptMeshes(far.scene, near.scene);
  const meshes = [];
  far.scene.traverse((o) => { if (o instanceof SkinnedMesh) meshes.push(o); });
  assert.deepEqual(meshes.map((m) => m.name).filter((n) => /Far/.test(n)), []);
  assert.equal(meshes.filter((m) => m.name === 'Hero_Curls').length, 1);
  const hair = meshes.find((m) => m.name === 'Hero_Curls').geometry.attributes;
  assert.ok(hair.color && hair.normal, 'the hair lost its vertex colours or normals');
  for (const mesh of meshes) assert.ok(mesh.skeleton.bones.every((b) => bones.has(b)), mesh.name);
});
