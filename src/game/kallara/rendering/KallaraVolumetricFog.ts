import * as THREE from 'three';
import type { KallaraWeather } from '../persistence/KallaraSaveSchema';

/**
 * Volumetric fog shader - creates atmospheric depth and light shafts
 */
const VolumetricFogShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uFogNear: { value: 1 },
    uFogFar: { value: 100 },
    uFogDensity: { value: 0.05 },
    uFogColor: { value: new THREE.Color(0x87ceeb) },
    uCameraPosition: { value: new THREE.Vector3(0, 0, 0) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform float uFogDensity;
    uniform vec3 uFogColor;

    varying vec2 vUv;

    void main() {
      vec4 diffuse = texture2D(tDiffuse, vUv);
      float depth = texture2D(tDepth, vUv).r;

      // Convert depth to linear distance
      float z = depth * 2.0 - 1.0;
      float linearDepth = 2.0 * uFogNear * uFogFar / (uFogFar + uFogNear - z * (uFogFar - uFogNear));
      linearDepth = (linearDepth - uFogNear) / (uFogFar - uFogNear);
      linearDepth = clamp(linearDepth, 0.0, 1.0);

      // Exponential fog
      float fogFactor = exp(-linearDepth * linearDepth * uFogDensity * 20.0);

      // Blend fog with scene
      gl_FragColor = mix(vec4(uFogColor, 1.0), diffuse, fogFactor);
    }
  `,
};

/**
 * God rays shader - light shafts from sun through atmosphere
 */
const GodRaysShader = {
  uniforms: {
    tDiffuse: { value: null },
    uLightPosition: { value: new THREE.Vector2(0.5, 0.5) },
    uDecay: { value: 0.96815 },
    uDensity: { value: 0.25 },
    uWeight: { value: 5.65 },
    uExposure: { value: 0.3 },
    uSamples: { value: 60 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uLightPosition;
    uniform float uDecay;
    uniform float uDensity;
    uniform float uWeight;
    uniform float uExposure;
    uniform int uSamples;

    varying vec2 vUv;

    void main() {
      vec2 texCoord = vUv;
      vec2 lightDir = normalize(uLightPosition - vUv);
      float distance = distance(uLightPosition, vUv);

      vec3 godRays = vec3(0.0);
      float decay = 1.0;

      for (int i = 0; i < 60; i++) {
        if (i >= uSamples) break;

        texCoord -= lightDir * uDensity;
        vec3 sample_col = texture2D(tDiffuse, texCoord).rgb;
        sample_col *= decay * uWeight;
        godRays += sample_col;
        decay *= uDecay;
      }

      vec4 diffuse = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(diffuse.rgb + godRays * uExposure, diffuse.a);
    }
  `,
};

/**
 * KallaraVolumetricFog: Atmospheric effects including fog and god rays
 */
export class KallaraVolumetricFog {
  private fogPass: any;
  private godRaysPass: any;

  // Fog parameters
  fogDensity = 0.05;
  fogNear = 1;
  fogFar = 100;

  // God rays parameters
  godRaysIntensity = 0.3;
  godRaysSamples = 60;

  constructor() {
    // TODO: Re-enable ShaderPass when available in THREE.js bundle
    // Create fog pass
    // this.fogPass = new THREE.ShaderPass(VolumetricFogShader);
    this.fogPass = null;
    // this.fogPass.enabled = true;

    // Create god rays pass
    // this.godRaysPass = new THREE.ShaderPass(GodRaysShader);
    this.godRaysPass = null;
    // this.godRaysPass.enabled = true;
  }

  /**
   * Add passes to EffectComposer
   */
  addToComposer(composer: any): void {
    if (this.fogPass) composer.addPass(this.fogPass);
    if (this.godRaysPass) composer.addPass(this.godRaysPass);
  }

  /**
   * Update fog parameters based on environment
   */
  update(dt: number, weather: string, timeOfDay: number, sunPosition: THREE.Vector3, camera: THREE.Camera): void {
    if (!this.fogPass && !this.godRaysPass) return;

    // Fog density varies with weather
    let baseDensity = 0.05;
    if (weather === 'fog') baseDensity = 0.15;
    else if (weather === 'rain') baseDensity = 0.08;
    else if (weather === 'storm') baseDensity = 0.12;

    // Fog density also varies with time (thicker at dusk)
    const isNight = timeOfDay < 6 || timeOfDay > 19.5;
    const isDusk = timeOfDay >= 17 && timeOfDay < 19.5;

    if (isDusk) baseDensity *= 1.3;
    if (isNight) baseDensity *= 0.6; // Thinner fog at night

    this.fogDensity = baseDensity;

    // Update fog shader uniforms
    if (this.fogPass?.material) {
      const fogUniforms = (this.fogPass.material as THREE.ShaderMaterial).uniforms;
      fogUniforms.uFogDensity.value = this.fogDensity;
      fogUniforms.uFogNear.value = this.fogNear;
      fogUniforms.uFogFar.value = this.fogFar;

      // Fog color changes with time of day
      let fogColor = new THREE.Color(0x87ceeb); // Default blue
      if (isDusk) fogColor.set(0xffaa55); // Orange at dusk
      if (isNight) fogColor.set(0x1a2a4a); // Dark blue at night
      fogUniforms.uFogColor.value = fogColor;
    }

    // Update god rays based on sun position
    if (this.godRaysPass?.material) {
      const cam = camera as THREE.PerspectiveCamera;
      const sunScreenPos = new THREE.Vector3();
      sunScreenPos.copy(sunPosition);
      sunScreenPos.project(cam);
      sunScreenPos.x = (sunScreenPos.x + 1) / 2;
      sunScreenPos.y = (1 - sunScreenPos.y) / 2;

      const godRaysUniforms = (this.godRaysPass.material as THREE.ShaderMaterial).uniforms;
      godRaysUniforms.uLightPosition.value.copy(new THREE.Vector2(sunScreenPos.x, sunScreenPos.y));

      // God rays intensity varies with sun elevation and weather
      const isDay = timeOfDay >= 6 && timeOfDay <= 18;
      let intensity = isDay ? this.godRaysIntensity : 0;

      if (weather === 'storm') intensity *= 0;
      else if (weather === 'rain') intensity *= 0.3;
      else if (weather === 'fog') intensity *= 0.5;

      godRaysUniforms.uExposure.value = intensity;
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    if (this.fogPass?.dispose) this.fogPass.dispose();
    if (this.godRaysPass?.dispose) this.godRaysPass.dispose();
  }
}
