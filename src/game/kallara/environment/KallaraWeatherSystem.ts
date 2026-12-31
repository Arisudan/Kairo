import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  FogExp2,
  HemisphereLight,
  Points,
  PointsMaterial,
  Scene,
} from 'three';
import type { KallaraWeather } from '../persistence/KallaraSaveSchema';

export class KallaraWeatherSystem {
  timeOfDay = 5.8; // Dawn
  weather: KallaraWeather = 'fog';
  windStrength = 0.6;
  private rainPoints: Points | null = null;
  private readonly fog: FogExp2;

  private readonly cDawn = new Color(0x4b5c6b);
  private readonly cDay = new Color(0x7ca3b8);
  private readonly cDusk = new Color(0x523b38);
  private readonly cNight = new Color(0x090f17);
  private readonly cStorm = new Color(0x1d242b);
  private readonly curSky = new Color(0x0d151c);

  constructor(
    private readonly scene: Scene,
    private readonly sun: DirectionalLight,
    private readonly hemi: HemisphereLight,
    private readonly ambient: AmbientLight,
  ) {
    this.fog = new FogExp2(0x0d151c, 0.024);
    this.scene.fog = this.fog;
    this.scene.background = this.curSky;
    this.buildRain();
  }

  private buildRain(): void {
    const count = 1800;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 1] = Math.random() * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    const mat = new PointsMaterial({ color: 0xa8c4d9, size: 0.14, transparent: true, opacity: 0.6 });
    this.rainPoints = new Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  cycleWeather(): KallaraWeather {
    const order: KallaraWeather[] = ['clear', 'fog', 'rain', 'storm'];
    const idx = order.indexOf(this.weather);
    this.weather = order[(idx + 1) % order.length];
    return this.weather;
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number, inCave: boolean): void {
    // Advance time (1 full day = ~12 minutes)
    this.timeOfDay = (this.timeOfDay + dt * (24 / 720)) % 24;

    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(angle);
    // Keep the light, and so its shadow map, centred on the player. Whole-metre steps stop shadow edges crawling.
    const sx = Math.round(playerX);
    const sy = Math.round(playerY);
    const sz = Math.round(playerZ);
    this.sun.target.position.set(sx, sy, sz);
    this.sun.position.set(sx + Math.cos(angle) * 40, sy + Math.max(12, sunElev * 45), sz + 18);

    const dayFactor = Math.max(0, Math.min(1, (sunElev + 0.15) / 0.85));
    if (this.timeOfDay >= 5 && this.timeOfDay < 8) {
      this.curSky.lerpColors(this.cNight, this.cDawn, (this.timeOfDay - 5) / 3);
    } else if (this.timeOfDay >= 8 && this.timeOfDay < 17) {
      this.curSky.lerpColors(this.cDawn, this.cDay, Math.min(1, (this.timeOfDay - 8) / 2));
    } else if (this.timeOfDay >= 17 && this.timeOfDay < 20) {
      this.curSky.lerpColors(this.cDay, this.cDusk, (this.timeOfDay - 17) / 3);
    } else {
      this.curSky.copy(this.cNight);
    }

    if (inCave) {
      this.curSky.setHex(0x040608);
      this.fog.density = 0.085;
      this.sun.intensity = 0.05;
      this.hemi.intensity = 0.12;
      this.ambient.intensity = 0.1;
    } else {
      const weatherDark = this.weather === 'storm' ? 0.45 : this.weather === 'rain' ? 0.65 : this.weather === 'fog' ? 0.8 : 1.0;
      if (this.weather === 'rain' || this.weather === 'storm') this.curSky.lerp(this.cStorm, 1 - weatherDark);
      this.sun.intensity = (0.15 + dayFactor * 1.45) * weatherDark;
      this.hemi.intensity = (0.18 + dayFactor * 0.55) * weatherDark;
      this.ambient.intensity = 0.15 + dayFactor * 0.25;
      this.fog.density = this.weather === 'fog' ? 0.036 : this.weather === 'storm' ? 0.032 : this.weather === 'rain' ? 0.022 : 0.012;
    }

    this.fog.color.copy(this.curSky);
    this.windStrength = this.weather === 'storm' ? 1.8 : this.weather === 'rain' ? 1.1 : 0.55;

    if (this.rainPoints) {
      const raining = !inCave && (this.weather === 'rain' || this.weather === 'storm');
      this.rainPoints.visible = raining;
      if (raining) {
        this.rainPoints.position.set(playerX, playerY - 4, playerZ);
        const attr = this.rainPoints.geometry.getAttribute('position') as Float32BufferAttribute;
        const speed = this.weather === 'storm' ? 22 : 15;
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) - speed * dt;
          if (y < 0) y = 18;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    if (this.rainPoints) {
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as PointsMaterial).dispose();
    }
  }
}
