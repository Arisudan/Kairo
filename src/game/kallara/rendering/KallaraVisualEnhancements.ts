import * as THREE from 'three';

/**
 * KallaraVisualEnhancements: Advanced post-processing effects
 * Vignette, film grain, lens distortion, and cinematic color grading
 */
export class KallaraVisualEnhancements {
  private vignetteStrength = 0.4;
  private grainAmount = 0.1;
  private lensDistortion = 0.02;

  /**
   * Vignette shader for cinematic darkening at edges
   */
  static createVignetteShader(): THREE.ShaderMaterialParameters {
    return {
      uniforms: {
        tDiffuse: { value: null },
        uStrength: { value: 0.4 },
        uRadius: { value: 1.0 },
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
        uniform float uStrength;
        uniform float uRadius;
        varying vec2 vUv;

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          vec2 center = vec2(0.5);
          float dist = distance(vUv, center);
          float vignette = 1.0 - smoothstep(0.5, 0.5 + uRadius, dist * 1.5);
          vignette = mix(1.0, vignette, uStrength);
          color.rgb *= vignette;
          gl_FragColor = color;
        }
      `,
    };
  }

  /**
   * Film grain shader for analog look
   */
  static createFilmGrainShader(): THREE.ShaderMaterialParameters {
    return {
      uniforms: {
        tDiffuse: { value: null },
        uAmount: { value: 0.1 },
        uTime: { value: 0 },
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
        uniform float uAmount;
        uniform float uTime;
        varying vec2 vUv;

        float random(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
        }

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          float grain = (random(vUv) - 0.5) * uAmount;
          color.rgb += grain;
          gl_FragColor = color;
        }
      `,
    };
  }

  /**
   * Cinematic color science - Proper tonemapping and color space
   */
  static createCinematicGradeShader(): THREE.ShaderMaterialParameters {
    return {
      uniforms: {
        tDiffuse: { value: null },
        uExposure: { value: 1.2 },
        uGamma: { value: 2.2 },
        uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
        uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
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
        uniform float uExposure;
        uniform float uGamma;
        uniform vec3 uLift;
        uniform vec3 uGain;
        varying vec2 vUv;

        // Reinhard tonemapper
        vec3 toneMapReinhard(vec3 hdr) {
          return hdr / (vec3(1.0) + hdr);
        }

        // Filmic tonemapper (ASC CDL compliant)
        vec3 toneMapFilmic(vec3 hdr) {
          vec3 x = max(vec3(0.0), hdr - 0.004);
          return (x * (6.2 * x + 0.5)) / (x * (6.2 * x + 1.7) + 0.06);
        }

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);

          // Apply exposure
          color.rgb *= uExposure;

          // Tonemapping
          color.rgb = toneMapFilmic(color.rgb);

          // Color correction: Lift, Gamma, Gain
          color.rgb = color.rgb * uGain + uLift;

          // Gamma correction
          color.rgb = pow(color.rgb, vec3(1.0 / uGamma));

          gl_FragColor = color;
        }
      `,
    };
  }

  /**
   * Lens distortion shader for subtle warping
   */
  static createLensDistortionShader(): THREE.ShaderMaterialParameters {
    return {
      uniforms: {
        tDiffuse: { value: null },
        uAmount: { value: 0.02 },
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
        uniform float uAmount;
        varying vec2 vUv;

        void main() {
          vec2 p = vUv - 0.5;
          float r2 = dot(p, p);
          vec2 distorted = p * (1.0 + r2 * uAmount) + 0.5;

          if (distorted.x < 0.0 || distorted.x > 1.0 || distorted.y < 0.0 || distorted.y > 1.0) {
            gl_FragColor = vec4(0.0);
          } else {
            gl_FragColor = texture2D(tDiffuse, distorted);
          }
        }
      `,
    };
  }

  /**
   * Configure visual settings based on environment/time of day
   */
  static getVisualConfig(timeOfDay: number, weather: string): {
    vignetteStrength: number;
    grainAmount: number;
    exposure: number;
    lift: THREE.Vector3;
    gain: THREE.Vector3;
  } {
    let config = {
      vignetteStrength: 0.4,
      grainAmount: 0.1,
      exposure: 1.2,
      lift: new THREE.Vector3(0, 0, 0),
      gain: new THREE.Vector3(1, 1, 1),
    };

    // Time of day adjustments
    if (timeOfDay < 0.25 || timeOfDay > 0.75) {
      // Night - blue shift
      config.exposure = 0.8;
      config.gain = new THREE.Vector3(1.1, 1.1, 1.3);
    } else if (timeOfDay > 0.4 && timeOfDay < 0.6) {
      // Day - warm, bright
      config.exposure = 1.5;
      config.gain = new THREE.Vector3(1.2, 1.1, 1.0);
    }

    // Weather adjustments
    switch (weather) {
      case 'rain':
        config.grainAmount = 0.15;
        config.exposure *= 0.85;
        break;
      case 'fog':
        config.grainAmount = 0.12;
        config.vignetteStrength = 0.6;
        break;
      case 'storm':
        config.grainAmount = 0.2;
        config.exposure = 0.9;
        break;
    }

    return config;
  }
}
