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
const { ShaderLib, MeshStandardMaterial } = await import('three');
const { vehicleSurface } = await import('../src/game/graphics/vehicleSurface.ts');

test('the vehicle grain hooks every chunk it needs in three\'s standard shader', () => {
  const material = new MeshStandardMaterial({ vertexColors: true });
  vehicleSurface(material);
  const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, null);
  assert.ok(shader.fragmentShader.includes('lkV = texture2D(lkTex'), 'colour grain is missing from the fragment shader');
  assert.ok(shader.fragmentShader.includes('roughnessFactor = clamp(roughnessFactor + lkGloss'), 'roughness grain is missing');
  assert.ok(shader.vertexShader.includes('vLkP = position'), 'object-space position is missing from the vertex shader');
  assert.ok('lkTex' in shader.uniforms && 'lkTile' in shader.uniforms, 'uniforms are not attached');
});

test('a material is patched once, however many times it is passed in', () => {
  const material = new MeshStandardMaterial();
  vehicleSurface(material);
  const first = material.onBeforeCompile;
  vehicleSurface(material);
  assert.equal(material.onBeforeCompile, first, 'a second call wrapped the shader again');
});
