import * as THREE from 'three';
// TODO: Re-enable KTX2Loader when available
// import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader';

/**
 * KallaraTerrainMaterial: Realistic PBR terrain with multi-layer texturing,
 * normal mapping, and weather effects (wet ground in rain).
 */
export class KallaraTerrainMaterial {
  private ktx2Loader: any;
  private textures: Map<string, THREE.Texture> = new Map();
  private material: THREE.ShaderMaterial | null = null;
  private wetness = 0; // 0-1, increases in rain
  private grassAlbedo: THREE.Texture | null = null;
  private grassNormal: THREE.Texture | null = null;
  private mossAlbedo: THREE.Texture | null = null;
  private mossNormal: THREE.Texture | null = null;

  constructor() {
    // TODO: Re-enable KTX2Loader when available
    // this.ktx2Loader = new KTX2Loader().setTranscoderPath('/Kairo/basis/');
    this.ktx2Loader = null;
  }

  /**
   * Load all terrain textures and create the material.
   */
  async loadAndCreate(): Promise<THREE.ShaderMaterial> {
    // TODO: Load KTX2 textures when KTX2Loader is available
    // For now, skip KTX2 loading and use null placeholders
    // this.grassAlbedo = await this.ktx2Loader.loadAsync('/Kairo/kallara/terrain/grass_a.ktx2');
    // this.grassNormal = await this.ktx2Loader.loadAsync('/Kairo/kallara/terrain/grass_n.ktx2');
    // this.mossAlbedo = await this.ktx2Loader.loadAsync('/Kairo/kallara/terrain/moss_a.ktx2');
    // this.mossNormal = await this.ktx2Loader.loadAsync('/Kairo/kallara/terrain/moss_n.ktx2');
    this.grassAlbedo = null;
    this.grassNormal = null;
    this.mossAlbedo = null;
    this.mossNormal = null;

    // Setup texture properties
    for (const tex of [this.grassAlbedo, this.mossAlbedo]) {
      if (tex !== null && tex !== undefined) {
        (tex as THREE.Texture).colorSpace = THREE.SRGBColorSpace;
        (tex as THREE.Texture).repeat.set(8, 8);
        (tex as THREE.Texture).wrapS = (tex as THREE.Texture).wrapT = THREE.RepeatWrapping;
      }
    }
    for (const tex of [this.grassNormal, this.mossNormal]) {
      if (tex !== null && tex !== undefined) {
        (tex as THREE.Texture).repeat.set(8, 8);
        (tex as THREE.Texture).wrapS = (tex as THREE.Texture).wrapT = THREE.RepeatWrapping;
      }
    }

    // Create shader material with multi-layer blending
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        grassAlbedo: { value: this.grassAlbedo },
        grassNormal: { value: this.grassNormal },
        mossAlbedo: { value: this.mossAlbedo },
        mossNormal: { value: this.mossNormal },
        wetness: { value: 0 },
        uTime: { value: 0 },
        lightPos: { value: new THREE.Vector3(50, 50, 50) },
        lightColor: { value: new THREE.Color(0xffe9cc) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPos;
        varying vec2 vUv;

        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D grassAlbedo;
        uniform sampler2D grassNormal;
        uniform sampler2D mossAlbedo;
        uniform sampler2D mossNormal;
        uniform float wetness;
        uniform float uTime;
        uniform vec3 lightPos;
        uniform vec3 lightColor;

        varying vec3 vNormal;
        varying vec3 vPos;
        varying vec2 vUv;

        // Blend two textures based on height and time
        void main() {
          // Sample both textures
          vec4 grassCol = texture2D(grassAlbedo, vUv);
          vec4 mossCol = texture2D(mossAlbedo, vUv);
          vec3 grassNorm = texture2D(grassNormal, vUv).rgb * 2.0 - 1.0;
          vec3 mossNorm = texture2D(mossNormal, vUv).rgb * 2.0 - 1.0;

          // Blend based on position (y-coordinate) for moss in low areas
          float blend = smoothstep(0.3, 0.7, sin(vPos.x * 0.05) + sin(vPos.z * 0.05));
          vec4 albedo = mix(mossCol, grassCol, blend);
          vec3 normal = normalize(mix(mossNorm, grassNorm, blend));

          // Apply wetness effect (specular shine in rain)
          float specular = mix(0.1, 0.5, wetness) * max(0.0, dot(normal, normalize(lightPos - vPos)));

          // Simple phong lighting
          vec3 N = normalize(vNormal + normal * 0.3);
          vec3 L = normalize(lightPos - vPos);
          float diffuse = max(0.3, dot(N, L));

          vec3 finalColor = albedo.rgb * diffuse * lightColor;
          finalColor += vec3(specular) * wetness;

          // Subtle ambient occlusion from moss
          finalColor *= mix(1.0, 0.85, blend);

          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
      side: THREE.DoubleSide,
      fog: true,
    });

    return this.material;
  }

  /**
   * Update wetness based on weather (0 = dry, 1 = soaking wet).
   */
  setWetness(w: number): void {
    this.wetness = Math.max(0, Math.min(1, w));
    if (this.material) {
      this.material.uniforms.wetness.value = this.wetness;
    }
  }

  /**
   * Update time uniform for animated effects.
   */
  updateTime(time: number): void {
    if (this.material) {
      this.material.uniforms.uTime.value = time;
    }
  }

  /**
   * Get the material.
   */
  getMaterial(): THREE.ShaderMaterial | null {
    return this.material;
  }

  /**
   * Dispose resources.
   */
  dispose(): void {
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();
    this.material?.dispose();
  }
}
