/** The materials the whole metro shares, and how they answer to night and to rain. */
import {
  DataTexture, DoubleSide, EquirectangularReflectionMapping, LinearFilter, MeshBasicMaterial, MeshStandardMaterial, RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { vehicleSurface } from '../../graphics/vehicleSurface.ts';

/** A small painted sky and skyline for steel, glass and wet concrete to reflect. */
function skyline(): DataTexture {
  const [wide, high] = [128, 64];
  const data = new Uint8Array(wide * high * 4);
  // Fixed, so that every load looks the same.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const roofs = Array.from({ length: 32 }, () => 34 + random() * 9);
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      // Rows run from straight down to straight up.
      const t = y / (high - 1);
      let c = t < 0.5 ? [58 + t * 60, 62 + t * 62, 70 + t * 66] : [196 - (t - 0.5) * 150, 206 - (t - 0.5) * 110, 222 - (t - 0.5) * 50];
      if (y > 31 && y < roofs[x >> 2]!) c = random() > 0.72 ? [255, 206, 132] : [70, 80, 98];
      data.set([...c, 255], (y * wide + x) * 4);
    }
  }
  const made = new DataTexture(data, wide, high, RGBAFormat);
  made.mapping = EquirectangularReflectionMapping;
  made.colorSpace = SRGBColorSpace;
  made.minFilter = made.magFilter = LinearFilter;
  made.needsUpdate = true;
  return made;
}

export class Looks {
  private readonly sky = skyline();
  /** Painted and brushed metal: the trains. */
  readonly steel = new MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.32, side: DoubleSide, envMap: this.sky, envMapIntensity: 0.9 });
  /** Inside a train: seen from both sides, and never reflective. */
  readonly inside = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: DoubleSide, emissive: 0xffe2b0, emissiveIntensity: 0.25 });
  readonly concrete = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, envMap: this.sky, envMapIntensity: 0.25 });
  readonly metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.4, envMap: this.sky, envMapIntensity: 0.7 });
  readonly glass = new MeshStandardMaterial({
    color: 0x9fc0cf, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.24, side: DoubleSide, depthWrite: false,
    envMap: this.sky, envMapIntensity: 1.1,
  });
  readonly tinted = new MeshStandardMaterial({
    color: 0x1b2530, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.5, side: DoubleSide, depthWrite: false,
    envMap: this.sky, envMapIntensity: 1.2,
  });
  /** Lamps and lit strips; brighter colours by night. */
  readonly lamp = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  readonly white = new MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false });
  readonly red = new MeshBasicMaterial({ color: 0xff2418, toneMapped: false });
  readonly off = new MeshStandardMaterial({ color: 0x39404a, roughness: 0.3 });
  private wetness = 0;

  constructor() {
    // Painted and brushed metal gets a fine grain, so it does not read as one flat colour.
    for (const m of [this.steel, this.metal]) vehicleSurface(m);
    // The light inside shows each surface in its own colour, not as one glow over everything.
    this.inside.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
    };
  }

  /** The windscreen is dark from outside and clear to whoever drives. */
  set driving(on: boolean) {
    this.tinted.opacity = on ? 0.1 : 0.5;
  }

  /** `dark` and `wet` are 0 to 1; surfaces dry out slowly after rain. */
  update(dt: number, dark: number, wet: number) {
    this.wetness += (wet - this.wetness) * Math.min(1, dt * (wet > this.wetness ? 0.8 : 0.06));
    const w = this.wetness;
    const day = 1 - dark * 0.5;
    this.concrete.roughness = 0.88 - 0.62 * w;
    this.concrete.color.setScalar(1 - 0.38 * w);
    this.concrete.envMapIntensity = (0.25 + 0.85 * w) * day;
    this.steel.roughness = 0.32 - 0.14 * w;
    this.steel.envMapIntensity = 0.9 * day;
    this.metal.envMapIntensity = (0.7 + 0.4 * w) * day;
    this.glass.envMapIntensity = this.tinted.envMapIntensity = 1.1 * day;
    this.inside.emissiveIntensity = 0.25 + 0.5 * dark;
    this.lamp.color.setScalar(0.72 + 0.28 * dark);
  }
}
