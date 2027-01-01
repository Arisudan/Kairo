import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader';

/**
 * KallaraTerrainTextures: Loads KTX2 terrain textures from the friend's island repo
 * and applies them to enhance the forest ground appearance.
 */
export class KallaraTerrainTextures {
  private ktx2Loader: KTX2Loader;
  private textures: Map<string, THREE.Texture> = new Map();
  private renderer: THREE.WebGLRenderer | null = null;

  constructor() {
    this.ktx2Loader = new KTX2Loader().setTranscoderPath('/Kairo/basis/');
  }

  setRenderer(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    this.ktx2Loader.detectSupport(renderer);
  }

  /**
   * Load terrain texture set asynchronously.
   */
  async loadGrassTextures(): Promise<{ albedo: THREE.Texture; normal: THREE.Texture }> {
    if (this.textures.has('grass-albedo')) {
      return {
        albedo: this.textures.get('grass-albedo')!,
        normal: this.textures.get('grass-normal')!,
      };
    }

    try {
      const grassAlbedo = await this.ktx2Loader.loadAsync('/Kairo/kallara/terrain/grass_a.ktx2');
      const grassNormal = await this.ktx2Loader.loadAsync('/Kairo/kallara/terrain/grass_n.ktx2');

      grassAlbedo.colorSpace = THREE.SRGBColorSpace;
      grassAlbedo.repeat.set(4, 4);
      grassAlbedo.wrapS = grassAlbedo.wrapT = THREE.RepeatWrapping;

      grassNormal.repeat.set(4, 4);
      grassNormal.wrapS = grassNormal.wrapT = THREE.RepeatWrapping;

      this.textures.set('grass-albedo', grassAlbedo);
      this.textures.set('grass-normal', grassNormal);

      return { albedo: grassAlbedo, normal: grassNormal };
    } catch (error) {
      console.warn('Failed to load grass textures:', error);
      throw error;
    }
  }

  /**
   * Dispose all loaded textures.
   */
  dispose(): void {
    this.textures.forEach(t => t.dispose());
    this.textures.clear();
  }
}
