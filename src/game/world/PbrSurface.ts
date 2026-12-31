import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';

/** The texture sets under public/textures/kairo, from CC0 scans. Each folder holds the maps it names. */
export type SurfaceSet =
  | 'road_asphalt_009'
  | 'road_asphalt_010'
  | 'road_lines_020c'
  | 'paving_070'
  | 'paving_004'
  | 'tiles_084'
  | 'ground_019'
  | 'ground_054'
  | 'ground_055s'
  | 'ground_029'
  | 'rock_006'
  | 'rock_025';

let root = '/textures/kairo';

/** The site's base path (for example `/Kairo`), set once when the game starts. */
export function setSurfaceBase(base: string): void {
  root = `${base.replace(/\/$/, '')}/textures/kairo`;
}
const cache = new Map<string, MeshStandardMaterial>();
let loader: TextureLoader | null = null;

/** Without a browser, as in the tests, there are no textures: the colour alone stands in. */
const canLoad = () => typeof document !== 'undefined';

function map(set: SurfaceSet, name: string, colour: boolean): Texture {
  loader ??= new TextureLoader();
  const texture = loader.load(`${root}/${set}/${name}.jpg`);
  // UVs carry the scale (see `worldUvs`), so the texture itself tiles once per unit.
  texture.wrapS = texture.wrapT = RepeatWrapping;
  if (colour) texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * A material from one scanned set. Its geometry needs `worldUvs` with the same `metres`.
 * The maps arrive after the first frame; until then the colour stands in. The same set,
 * colour and options share one material.
 */
export function pbrSurface(
  set: SurfaceSet,
  options: { colour?: number; roughness?: number; transparent?: boolean } = {},
): MeshStandardMaterial {
  const key = `${set}|${options.colour ?? 0xffffff}|${options.roughness ?? 0.9}|${options.transparent ? 'a' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const material = new MeshStandardMaterial({
    color: new Color(options.colour ?? 0xffffff),
    roughness: options.roughness ?? 0.9,
  });
  if (options.transparent) {
    material.transparent = true;
    material.depthWrite = false;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
  }
  if (canLoad()) {
    material.map = map(set, 'color', true);
    material.normalMap = map(set, 'normal', false);
    material.roughnessMap = map(set, 'rough', false);
    material.aoMap = map(set, 'ao', false);
    if (options.transparent) material.alphaMap = map(set, 'opacity', false);
    material.needsUpdate = true;
  }
  cache.set(key, material);
  return material;
}

/**
 * Sets a geometry's UVs from its X and Z in the space it is built in, so the texture keeps the
 * same scale on every face: one tile per `metres`. Call it before the geometry is moved.
 */
export function worldUvs<G extends BufferGeometry>(geometry: G, metres: number): G {
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = position.getX(i) / metres;
    uv[i * 2 + 1] = position.getZ(i) / metres;
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geometry;
}
