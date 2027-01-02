import { BackSide, Color, Mesh, PMREMGenerator, Scene, SphereGeometry, ShaderMaterial, type Texture, type WebGLRenderer } from 'three';

/**
 * The sky as light: a small sphere painted with the sky colour above and the ground colour below,
 * turned into an environment map so materials pick up sky light on their upward faces. It follows
 * EnvironmentManager's sky colour, and is rebuilt only when that colour has moved noticeably.
 */
export class SkyLight {
  private readonly pmrem: PMREMGenerator;
  private readonly sky = new Scene();
  private readonly zenith = { value: new Color() };
  private readonly ground = { value: new Color() };
  private readonly last = new Color(-1, -1, -1);
  private env: Texture | null = null;
  private wait = 0;

  constructor(renderer: WebGLRenderer, private readonly scene: Scene) {
    this.pmrem = new PMREMGenerator(renderer);
    const material = new ShaderMaterial({
      side: BackSide,
      uniforms: { zenith: this.zenith, ground: this.ground },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 zenith; uniform vec3 ground; varying vec3 vDir; void main() { gl_FragColor = vec4(mix(ground, zenith, smoothstep(-0.05, 0.6, vDir.y)), 1.0); }',
    });
    this.sky.add(new Mesh(new SphereGeometry(10, 32, 16), material));
  }

  /** Called every frame; rebuilds the map at most once a second, and only on a visible change. */
  update(sky: Color, ground: Color, dt: number) {
    this.wait -= dt;
    if (this.wait > 0 || Math.hypot(this.last.r - sky.r, this.last.g - sky.g, this.last.b - sky.b) < 0.015) return;
    this.wait = 1;
    this.last.copy(sky);
    this.zenith.value.copy(sky);
    this.ground.value.copy(ground);
    const next = this.pmrem.fromScene(this.sky, 0.02).texture;
    this.env?.dispose();
    this.env = next;
    this.scene.environment = next;
  }

  dispose() {
    this.env?.dispose();
    this.pmrem.dispose();
  }
}
