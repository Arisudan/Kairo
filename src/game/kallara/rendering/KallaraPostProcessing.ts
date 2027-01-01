import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SAOPass } from 'three/examples/jsm/postprocessing/SAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { KallaraWeather } from '../persistence/KallaraSaveSchema';

/**
 * Color grading shader - applies LUT-based tone mapping and color correction.
 */
const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.0 },
    uContrast: { value: 1.0 },
    uBrightness: { value: 0.0 },
    uWarmth: { value: 0.0 }, // -1 (cool) to +1 (warm)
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
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uBrightness;
    uniform float uWarmth;

    varying vec2 vUv;

    vec3 rgbToHsv(vec3 c) {
      vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
      vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
      float d = q.x - min(q.w, q.y);
      float e = 1.0e-10;
      return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
    }

    vec3 hsvToRgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }

    void main() {
      vec4 texColor = texture2D(tDiffuse, vUv);
      vec3 color = texColor.rgb;

      // Brightness adjustment
      color += uBrightness;

      // Contrast adjustment
      color = mix(vec3(0.5), color, uContrast);

      // Color saturation
      vec3 hsv = rgbToHsv(color);
      hsv.y *= uSaturation;
      color = hsvToRgb(hsv);

      // Warmth (shift towards red/yellow or blue)
      vec3 cool = vec3(0.5, 0.7, 1.0);
      vec3 warm = vec3(1.0, 0.8, 0.5);
      color = mix(cool, color, 0.5 + uWarmth * 0.5);
      color = mix(color, warm, max(0.0, uWarmth) * 0.3);

      gl_FragColor = vec4(color, texColor.a);
    }
  `,
};

/**
 * KallaraPostProcessing: Manages bloom, SSAO, and color grading effects.
 * Provides cinematic visuals with selective post-processing based on environment.
 */
export class KallaraPostProcessing {
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private saoPass: SAOPass;
  private colorGradePass: ShaderPass;

  // Bloom settings
  bloomStrength = 1.5;
  bloomThreshold = 0.8;
  bloomRadius = 0.4;

  // SSAO settings
  ssaoRadius = 20;
  ssaoIntensity = 0.5;

  // Color grade settings (adjusted per weather/time)
  private saturation = 1.0;
  private contrast = 1.05;
  private brightness = 0.0;
  private warmth = 0.0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private width: number,
    private height: number,
  ) {
    // Create composer
    this.composer = new EffectComposer(renderer);

    // Render pass
    this.renderPass = new RenderPass(null as any, null as any);
    this.composer.addPass(this.renderPass);

    // Bloom pass (bright surfaces glow)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.bloomStrength,
      this.bloomRadius,
      this.bloomThreshold,
    );
    this.bloomPass.enabled = true;
    this.composer.addPass(this.bloomPass);

    // SSAO pass (ambient occlusion in crevices)
    this.saoPass = new SAOPass(null as any, null as any, {
      saoRenderMode: SAOPass.OUTPUT.Beauty,
      maxDistance: this.ssaoRadius,
      saoBias: 0.5,
      saoIntensity: this.ssaoIntensity,
      saoScale: 200,
      saoKernelRadius: 16,
      saoMinResolution: 0,
      saoBlur: true,
      saoBlurRadius: 8,
      saoBlurStdDev: 4,
      saoUseNormals: false,
    });
    this.saoPass.enabled = true;
    this.composer.addPass(this.saoPass);

    // Color grade pass
    this.colorGradePass = new ShaderPass(ColorGradeShader);
    this.colorGradePass.enabled = true;
    this.composer.addPass(this.colorGradePass);
  }

  /**
   * Initialize passes with scene and camera references.
   */
  init(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera as THREE.PerspectiveCamera;
    this.saoPass.scene = scene;
    this.saoPass.camera = camera as THREE.PerspectiveCamera;
  }

  /**
   * Update post-processing parameters based on environment.
   */
  update(dt: number, weather: KallaraWeather, timeOfDay: number): void {
    // Bloom intensity varies with time of day
    const isNight = timeOfDay < 6 || timeOfDay > 19.5;
    const isDawn = timeOfDay >= 5 && timeOfDay < 7;
    const isDusk = timeOfDay >= 17 && timeOfDay < 19;

    if (isNight) {
      this.bloomPass.strength = 0.8; // Less bloom at night
      this.warmth = -0.3; // Cool blue night
    } else if (isDawn) {
      this.bloomPass.strength = 2.5; // Strong bloom at sunrise
      this.warmth = 0.8; // Warm orange dawn
    } else if (isDusk) {
      this.bloomPass.strength = 2.3; // Strong bloom at sunset
      this.warmth = 0.7; // Warm orange dusk
    } else {
      this.bloomPass.strength = 1.5; // Normal bloom during day
      this.warmth = 0.1; // Slightly warm day
    }

    // Weather adjustments
    if (weather === 'storm') {
      this.saturation = 0.7; // Desaturated in storm
      this.contrast = 0.9;
      this.brightness = -0.1;
      this.saoPass.params.saoIntensity = 0.8; // More shadowing
    } else if (weather === 'rain') {
      this.saturation = 0.85;
      this.contrast = 0.95;
      this.brightness = -0.05;
      this.saoPass.params.saoIntensity = 0.6;
    } else if (weather === 'fog') {
      this.saturation = 0.8;
      this.contrast = 0.85;
      this.brightness = 0.1;
      this.saoPass.params.saoIntensity = 0.4; // Less contrast in fog
    } else {
      // Clear weather
      this.saturation = 1.0;
      this.contrast = 1.05;
      this.brightness = 0.0;
      this.saoPass.params.saoIntensity = this.ssaoIntensity;
    }

    // Apply color grade uniforms
    const colorGradeUniforms = (this.colorGradePass.material as THREE.ShaderMaterial)
      .uniforms;
    colorGradeUniforms.uSaturation.value = this.saturation;
    colorGradeUniforms.uContrast.value = this.contrast;
    colorGradeUniforms.uBrightness.value = this.brightness;
    colorGradeUniforms.uWarmth.value = this.warmth;
  }

  /**
   * Render with post-processing effects applied.
   */
  render(): void {
    this.composer.render();
  }

  /**
   * Handle window resize.
   */
  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.composer.setSize(width, height);
  }

  /**
   * Dispose resources.
   */
  dispose(): void {
    this.composer.dispose();
    this.bloomPass.dispose();
    this.saoPass.dispose();
    this.colorGradePass.dispose();
  }
}
