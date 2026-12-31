/**
 * Surface grain for vehicle paint: a tileable noise, read in object space so it moves with the car,
 * breaks up flat colour and varies roughness. Colour and roughness only: no normal map (vehicle
 * geometry has no UVs), no shadows, no post effects. Applied per material, once.
 */
import { DataTexture, MeshStandardMaterial, RGBAFormat, RepeatWrapping, LinearFilter } from 'three';

let grain: DataTexture | null = null;

/** Two octaves of smooth value noise that repeat seamlessly, so no seam shows across a tile. */
function grainTexture(size = 256): DataTexture {
  if (grain) return grain;
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const octave = (cells: number) => {
    const lattice = Float32Array.from({ length: cells * cells }, random);
    const at = (i: number, j: number) => lattice[((i % cells) + cells) % cells + (((j % cells) + cells) % cells) * cells]!;
    return (x: number, y: number) => {
      const fx = x * cells, fy = y * cells, i = Math.floor(fx), j = Math.floor(fy);
      const u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const coarse = octave(8), fine = octave(16);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = coarse(x / size, y / size) * 0.6 + fine(x / size, y / size) * 0.4;
      data.set([Math.round(value * 255), 0, 0, 255], (y * size + x) * 4);
    }
  }
  grain = new DataTexture(data, size, size, RGBAFormat);
  grain.wrapS = grain.wrapT = RepeatWrapping;
  grain.minFilter = grain.magFilter = LinearFilter;
  grain.needsUpdate = true;
  return grain;
}

const patched = new WeakSet<MeshStandardMaterial>();

/**
 * Adds grain to a standard material in place. `tile` is the size of one pattern in metres,
 * `contrast` how much colour moves (0 to 1), `gloss` how much roughness moves.
 */
export function vehicleSurface(material: MeshStandardMaterial, { tile = 1.5, contrast = 0.12, gloss = 0.12 } = {}): MeshStandardMaterial {
  if (patched.has(material)) return material;
  patched.add(material);
  const uniforms = {
    lkTex: { value: grainTexture() },
    lkTile: { value: tile },
    lkContrast: { value: contrast },
    lkGloss: { value: gloss },
  };
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLkP; varying vec3 vLkN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLkP = position; vLkN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D lkTex; uniform float lkTile, lkContrast, lkGloss; varying vec3 vLkP; varying vec3 vLkN; float lkV;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 lkW = pow(abs(normalize(vLkN)), vec3(4.)); lkW /= lkW.x + lkW.y + lkW.z;
        vec3 lkQ = vLkP/lkTile;
        lkV = texture2D(lkTex, lkQ.zy).r*lkW.x + texture2D(lkTex, lkQ.xz).r*lkW.y + texture2D(lkTex, lkQ.xy).r*lkW.z;
        diffuseColor.rgb *= max(0.2, 1. + lkContrast*(lkV - 0.5)*2.);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + lkGloss*(0.5 - lkV), 0.05, 1.);`);
  };
  material.customProgramCacheKey = () => `vehicle-surface:${tile}:${contrast}:${gloss}`;
  material.needsUpdate = true;
  return material;
}
