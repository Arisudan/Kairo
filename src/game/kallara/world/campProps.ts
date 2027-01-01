/** Scanned props for the camps (Poly Haven, CC0), loaded once and shared between camps. */
import type { Group, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = '/Kairo/kallara/';

/** Where each prop stands in a camp: model, x, z and heading. */
export const CAMP_PROPS = [
  ['wooden_barrels_01', -3.4, 0.9, 0.4],
  ['wooden_crate_01', -1.5, 2.0, -0.3],
  ['wooden_bucket_01', 1.1, -0.7, 0],
  ['wicker_basket_01', 1.6, 2.3, 1.2],
  ['wooden_lantern_01', -1.1, -1.2, 0],
] as const;

export async function loadCampProps(renderer: WebGLRenderer): Promise<Map<string, Group>> {
  const ktx2 = new KTX2Loader().setTranscoderPath(`${BASE}basis/`).detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const props = new Map<string, Group>();
  await Promise.all(CAMP_PROPS.map(async ([name]) => {
    try {
      const { scene } = await loader.loadAsync(`${BASE}props/${name}.glb`);
      scene.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      props.set(name, scene);
    } catch {
      console.warn(`Kallara: camp prop ${name} could not be loaded`);
    }
  }));
  ktx2.dispose();
  return props;
}
