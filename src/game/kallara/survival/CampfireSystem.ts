import {
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';

export class CampfireSystem {
  readonly position: Vector3;
  lit = true;
  private readonly group = new Group();
  private readonly light: PointLight;
  private readonly flameMesh: Mesh;
  private readonly smokeMeshes: Mesh[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private audioCtx: AudioContext | null = null;
  private crackleTimer = 0;

  constructor(private readonly scene: Scene, x = 0, z = 1474) {
    const y = sampleIslandTerrain(x, z).height;
    this.position = new Vector3(x, y, z);
    this.group.position.copy(this.position);

    const stoneGeo = new DodecahedronGeometry(0.18, 0);
    const stoneMat = new MeshStandardMaterial({ color: 0x4a4d4e, roughness: 0.95 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = new Mesh(stoneGeo, stoneMat);
      s.position.set(Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55);
      this.group.add(s);
    }

    const logGeo = new CylinderGeometry(0.06, 0.07, 0.7, 6);
    const logMat = new MeshStandardMaterial({ color: 0x3b2618, roughness: 0.95 });
    for (let i = 0; i < 3; i++) {
      const l = new Mesh(logGeo, logMat);
      l.rotation.z = Math.PI / 2;
      l.rotation.y = (i / 3) * Math.PI;
      l.position.y = 0.08;
      this.group.add(l);
    }

    const flameGeo = new SphereGeometry(0.22, 8, 8);
    const flameMat = new MeshStandardMaterial({
      color: 0xff6a1a,
      emissive: 0xff4500,
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });
    this.flameMesh = new Mesh(flameGeo, flameMat);
    this.flameMesh.position.y = 0.25;
    this.group.add(this.flameMesh);

    const smokeGeo = new SphereGeometry(0.14, 6, 6);
    const smokeMat = new MeshStandardMaterial({ color: 0x555a60, transparent: true, opacity: 0.35, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const sm = new Mesh(smokeGeo, smokeMat);
      sm.position.set(0, 0.5 + i * 0.45, 0);
      this.smokeMeshes.push(sm);
      this.group.add(sm);
    }

    this.light = new PointLight(0xff7b29, 4.5, 16, 1.6);
    this.light.position.set(0, 0.65, 0);
    this.group.add(this.light);

    this.scene.add(this.group);
    this.disposables.push(stoneGeo, stoneMat, logGeo, logMat, flameGeo, flameMat, smokeGeo, smokeMat);
  }

  toggle(): boolean {
    this.lit = !this.lit;
    this.flameMesh.visible = this.lit;
    this.light.visible = this.lit;
    for (const sm of this.smokeMeshes) sm.visible = this.lit;
    return this.lit;
  }

  getWarmthBonus(playerPos: Vector3): number {
    if (!this.lit) return 0;
    const d = playerPos.distanceTo(this.position);
    return d < 6 ? Math.max(0, 1 - d / 6) : 0;
  }

  update(dt: number, time: number, playerPos: Vector3): void {
    if (!this.lit) return;

    const flicker = 0.85 + Math.sin(time * 17) * 0.12 + Math.cos(time * 29) * 0.08;
    this.light.intensity = 4.5 * flicker;
    this.flameMesh.scale.set(1, 1.15 * flicker, 1);

    for (let i = 0; i < this.smokeMeshes.length; i++) {
      const sm = this.smokeMeshes[i];
      sm.position.y += dt * 0.65;
      if (sm.position.y > 2.4) sm.position.y = 0.45;
      sm.scale.setScalar(0.8 + (sm.position.y - 0.45) * 0.5);
    }

    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = 0.25 + Math.random() * 0.45;
      this.playCrackle(playerPos.distanceTo(this.position));
    }
  }

  private playCrackle(dist: number): void {
    if (dist > 14 || typeof AudioContext === 'undefined') return;
    if (!this.audioCtx) this.audioCtx = new AudioContext();
    if (this.audioCtx.state !== 'running') return;

    const vol = Math.max(0, (1 - dist / 14) * 0.025);
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + Math.random() * 260, this.audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, this.audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0005, this.audioCtx.currentTime + 0.045);
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start();
    osc.stop(this.audioCtx.currentTime + 0.05);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.audioCtx?.close().catch(() => {});
  }
}
