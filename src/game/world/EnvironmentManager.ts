import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import type { GameClock } from '../core/GameClock';
import type { WeatherKind } from '../core/types';

type Bird = {
  group: Group;
  leftWing: Mesh;
  rightWing: Mesh;
  center: Vector3;
  radius: number;
  speed: number;
  phase: number;
  alt: number;
};

/** The block of air it rains in, in metres. */
const RAIN = { wide: 44, high: 24 };

export class EnvironmentManager {
  weather: WeatherKind = 'sunny';
  private cloudsGroup = new Group();
  private clouds: { mesh: Group; speed: number; minX: number; maxX: number }[] = [];
  private birdsGroup = new Group();
  private birds: Bird[] = [];
  private rain: LineSegments | null = null;
  private readonly rainCount = 1300;
  private trees: Group[] = [];
  private streetLights: Mesh[] = [];
  private fog: FogExp2;
  /** How high the camera is, in metres. */
  eyeHeight = 0;

  private readonly skyMorning = new Color('#b8d9dc');
  private readonly skyNoon = new Color('#8ec6cc');
  private readonly skySunset = new Color('#e59872');
  private readonly skyNight = new Color('#162436');
  private readonly curSky = new Color('#8ec6cc');
  /** The clear blue over the open airfield north of the town, where the haze is thinner too. */
  private readonly skyAirfield = new Color('#5b9ee0');

  private readonly sunTown = new Color();
  private readonly groundTown = new Color();
  /** Whiter light over the paving than over the town's brick and grass. */
  private readonly sunAirfield = new Color(0xfff3e0);
  private readonly groundAirfield = new Color(0xaeb2b4);

  constructor(
    private readonly scene: Scene,
    private readonly sun: DirectionalLight,
    private readonly hemi: HemisphereLight,
    private readonly ambient: AmbientLight,
  ) {
    this.sunTown.copy(sun.color);
    this.groundTown.copy(hemi.groundColor);
    this.fog = new FogExp2('#8ec6cc', 0.0025);
    scene.fog = this.fog;
    this.buildClouds();
    this.buildBirds();
    this.buildRain();
    scene.add(this.cloudsGroup);
    scene.add(this.birdsGroup);
  }

  registerWorldObjects(roots: Group[]) {
    for (const root of roots) {
      root.traverse((o) => {
        if (o instanceof Group && o.name.includes('Tree')) {
          this.trees.push(o);
        } else if (o instanceof Mesh && (o.name.includes('StreetLight') || o.name.includes('Lamp'))) {
          this.streetLights.push(o);
        }
      });
    }
  }

  private buildClouds() {
    const mat = new MeshStandardMaterial({ color: '#fffcf5', roughness: 0.95, transparent: true, opacity: 0.86 });
    const geo = new SphereGeometry(1, 8, 6);
    for (let i = 0; i < 9; i++) {
      const g = new Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new Mesh(geo, mat);
        m.position.set((p - 1) * 1.1, Math.sin(p) * 0.25, (p % 2) * 0.45);
        m.scale.set(1.3 + (p % 2) * 0.4, 0.72, 0.95);
        g.add(m);
      }
      g.position.set(-48 + i * 12.6, 34 + (i % 3) * 4, -30 + (i % 4) * 15.6);
      g.scale.setScalar(2.4);
      this.cloudsGroup.add(g);
      this.clouds.push({ mesh: g, speed: 0.35 + (i % 3) * 0.14, minX: -60, maxX: 110 });
    }
  }

  private buildBirds() {
    const wingGeo = new SphereGeometry(0.14, 5, 4);
    wingGeo.scale(1.6, 0.22, 0.55);
    const mat = new MeshStandardMaterial({ color: '#fbf7f0', roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const g = new Group();
      const lw = new Mesh(wingGeo, mat);
      lw.position.x = 0.12;
      const rw = new Mesh(wingGeo, mat);
      rw.position.x = -0.12;
      g.add(lw, rw);
      this.birdsGroup.add(g);
      this.birds.push({
        group: g,
        leftWing: lw,
        rightWing: rw,
        center: new Vector3(i < 3 ? 6 : 39, 0, i < 3 ? 3 : 6),
        radius: 12 + (i % 3) * 5,
        speed: 0.42 + (i % 2) * 0.16,
        phase: i * 1.1,
        alt: 15 + (i % 3) * 3,
      });
    }
  }

  /** Falling streaks in a block of air that goes with whoever is watching, on any level. */
  private buildRain() {
    const geo = new BufferGeometry();
    const pos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      this.drop(pos, i, (Math.random() - 0.5) * RAIN.wide, (Math.random() - 0.3) * RAIN.high, (Math.random() - 0.5) * RAIN.wide);
    }
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.rain = new LineSegments(geo, new LineBasicMaterial({ color: '#cfe0ee', transparent: true, opacity: 0.34 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  private drop(to: Float32Array, i: number, x: number, y: number, z: number) {
    const streak = 0.45 + (i % 5) * 0.12;
    to.set([x, y, z, x + streak * 0.08, y + streak, z], i * 6);
  }

  setWeather(weather: WeatherKind) {
    this.weather = weather;
    if (this.rain) this.rain.visible = weather === 'rain';
  }

  update(dt: number, t: number, clock: GameClock, focusPt: Vector3) {
    const h = clock.timeOfDay;
    // Day/night sky & sun interpolation
    if (h >= 6 && h < 11) {
      this.curSky.lerpColors(this.skyMorning, this.skyNoon, (h - 6) / 5);
    } else if (h >= 11 && h < 17) {
      this.curSky.copy(this.skyNoon);
    } else if (h >= 17 && h < 20) {
      this.curSky.lerpColors(this.skySunset, this.skyNight, (h - 17) / 3);
    } else {
      this.curSky.copy(this.skyNight);
    }

    // 0 in town, 1 on the airfield, easing over the causeway between them.
    const open = Math.max(0, Math.min(1, (-focusPt.z - 420) / 130));
    if (h >= 6 && h < 18) this.curSky.lerp(this.skyAirfield, open * 0.8 * Math.min(1, 18 - h));

    if (this.weather === 'cloudy' || this.weather === 'rain') {
      this.curSky.lerp(new Color('#7b8d94'), this.weather === 'rain' ? 0.55 : 0.32);
    } else if (this.weather === 'fog') {
      this.curSky.lerp(new Color('#cfd8dc'), 0.62);
    }

    this.scene.background = this.curSky;
    this.fog.color.copy(this.curSky);
    this.fog.density = this.weather === 'fog' ? 0.014 : this.weather === 'rain' ? 0.007 : 0.0025 - 0.0012 * open;
    // From the air the haze lies below, and the whole coast is seen.
    this.fog.density = Math.max(Math.min(this.fog.density, 0.0007), this.fog.density / (1 + Math.max(0, this.eyeHeight - 15) / 45));

    const dayLight = clock.isNight ? 0.32 : this.weather === 'rain' ? 0.65 : 1.0;
    this.sun.color.lerpColors(this.sunTown, this.sunAirfield, open);
    this.hemi.groundColor.lerpColors(this.groundTown, this.groundAirfield, open);
    this.sun.intensity = (2.0 + 0.7 * open) * dayLight;
    this.hemi.intensity = 0.95 * (clock.isNight ? 0.45 : 1.0);
    this.ambient.intensity = clock.isNight ? 0.45 : 0.35;

    // Clouds drift
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > c.maxX) c.mesh.position.x = c.minX;
    }

    // Birds circle & flap
    for (const b of this.birds) {
      const ang = t * b.speed + b.phase;
      b.group.position.set(
        b.center.x + Math.cos(ang) * b.radius,
        b.alt + Math.sin(ang * 2) * 0.25,
        b.center.z + Math.sin(ang) * b.radius,
      );
      b.group.rotation.y = -ang;
      const flap = Math.sin(t * 9.5 + b.phase) * 0.55;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // Rain falls through a block round the viewer, each streak starting again at its top.
    if (this.rain?.visible) {
      const attr = this.rain.geometry.getAttribute('position') as Float32BufferAttribute;
      const arr = attr.array as Float32Array;
      const at = this.rain.position;
      const floor = Math.max(0, focusPt.y - 5) - focusPt.y;
      at.copy(focusPt);
      for (let i = 0; i < this.rainCount; i++) {
        const y = arr[i * 6 + 1]! - (17 + (i % 7)) * dt;
        if (y > floor) this.drop(arr, i, arr[i * 6]!, y, arr[i * 6 + 2]!);
        else this.drop(arr, i, (Math.random() - 0.5) * RAIN.wide, RAIN.high * (0.6 + Math.random() * 0.1), (Math.random() - 0.5) * RAIN.wide);
      }
      attr.needsUpdate = true;
    }

    // Gentle tree breeze
    for (let i = 0; i < this.trees.length; i++) {
      this.trees[i].rotation.z = Math.sin(t * 1.4 + i) * 0.018;
    }
  }
}
