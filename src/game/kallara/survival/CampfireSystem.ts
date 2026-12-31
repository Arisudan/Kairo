import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  Vector3,
  BoxGeometry,
} from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap.ts';

export class CampfireSystem {
  readonly position: Vector3;
  lit = true;
  fuel = 8; // logs; full fire starts with 8 logs
  intensity = 0.8; // 0–1, affects warmth and consumption rate
  private readonly group = new Group();
  private readonly light: PointLight;
  private readonly flames: Mesh[] = [];
  private readonly emberPoints: Points;
  private readonly smokePoints: Points;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private audioCtx: AudioContext | null = null;
  private crackleTimer = 0;
  private cookingMeshes: Mesh[] = []; // Visual representation of cooking items

  /** `bare` skips the stones and logs, for a campfire the player built from its own parts. */
  constructor(private readonly scene: Scene, x = 0, z = 1474, bare = false) {
    const y = sampleIslandTerrain(x, z).height;
    this.position = new Vector3(x, y, z);
    this.group.position.copy(this.position);

    const stoneGeo = new DodecahedronGeometry(0.18, 1);
    const stoneMat = new MeshStandardMaterial({ color: 0x3b3e40, roughness: 0.95 });
    for (let i = 0; i < (bare ? 0 : 9); i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = new Mesh(stoneGeo, stoneMat);
      s.position.set(Math.cos(a) * 0.56, 0.08, Math.sin(a) * 0.56);
      s.rotation.set(i * 0.5, i * 1.1, 0);
      this.group.add(s);
    }

    const logGeo = new CylinderGeometry(0.06, 0.075, 0.78, 7);
    const logMat = new MeshStandardMaterial({ color: 0x2b1b11, roughness: 0.95 });
    for (let i = 0; i < (bare ? 0 : 4); i++) {
      const l = new Mesh(logGeo, logMat);
      l.rotation.z = Math.PI / 2 - 0.18;
      l.rotation.y = (i / 4) * Math.PI;
      l.position.y = 0.09;
      this.group.add(l);
    }

    // Layered additive flame tongues (replaces pink sphere)
    const flameGeo = new CylinderGeometry(0.01, 0.14, 0.55, 6);
    flameGeo.translate(0, 0.27, 0);
    const flameColors = [0xff5500, 0xff8811, 0xffcc33];
    for (let i = 0; i < 3; i++) {
      const fMat = new MeshBasicMaterial({
        color: flameColors[i],
        transparent: true,
        opacity: 0.78 - i * 0.12,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const f = new Mesh(flameGeo, fMat);
      f.position.set((i - 1) * 0.06, 0.08, (i % 2 === 0 ? 0.04 : -0.04));
      f.scale.setScalar(1 - i * 0.18);
      this.flames.push(f);
      this.group.add(f);
      this.disposables.push(fMat);
    }

    // Rising ember particles
    const emberCount = 24;
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 0.35;
      emberPos[i * 3 + 1] = 0.15 + Math.random() * 1.4;
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
    }
    const emberGeo = new BufferGeometry();
    emberGeo.setAttribute('position', new Float32BufferAttribute(emberPos, 3));
    const emberMat = new PointsMaterial({
      color: 0xffaa33,
      size: 0.055,
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.emberPoints = new Points(emberGeo, emberMat);
    this.group.add(this.emberPoints);

    // Soft smoke particles (replaces solid spheres)
    const smokeCount = 18;
    const smokePos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokePos[i * 3] = (Math.random() - 0.5) * 0.25;
      smokePos[i * 3 + 1] = 0.5 + Math.random() * 2.2;
      smokePos[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
    }
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 64;
    const sctx = sc.getContext('2d')!;
    const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(140,145,150,0.45)');
    grad.addColorStop(1, 'rgba(140,145,150,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
    const smokeTex = new CanvasTexture(sc);

    const smokeGeo = new BufferGeometry();
    smokeGeo.setAttribute('position', new Float32BufferAttribute(smokePos, 3));
    const smokeMat = new PointsMaterial({
      map: smokeTex,
      size: 0.65,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.smokePoints = new Points(smokeGeo, smokeMat);
    this.group.add(this.smokePoints);

    this.light = new PointLight(0xff7b29, 5.2, 18, 1.5);
    this.light.position.set(0, 0.7, 0);
    this.group.add(this.light);

    this.scene.add(this.group);
    this.disposables.push(stoneGeo, stoneMat, logGeo, logMat, flameGeo, emberGeo, emberMat, smokeGeo, smokeMat, smokeTex);
  }

  toggle(): boolean {
    this.lit = !this.lit;
    for (const f of this.flames) f.visible = this.lit;
    this.emberPoints.visible = this.lit;
    this.smokePoints.visible = this.lit;
    this.light.visible = this.lit;
    return this.lit;
  }

  getWarmthBonus(playerPos: Vector3): number {
    if (!this.lit || this.fuel <= 0) return 0;
    const d = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
    const proximity = d < 6 ? Math.max(0, 1 - d / 6) : 0;
    return proximity * this.intensity;
  }

  addFuel(logs: number): void {
    this.fuel = Math.min(20, this.fuel + logs);
    this.intensity = Math.min(1, this.intensity + logs * 0.08);
  }

  /**
   * Show visual representation of cooking meat on the fire.
   */
  showCookingMeat(count: number): void {
    // Remove old cooking meshes
    for (const mesh of this.cookingMeshes) {
      this.group.remove(mesh);
      (mesh.geometry as any)?.dispose?.();
      (mesh.material as any)?.dispose?.();
    }
    this.cookingMeshes = [];

    // Add new cooking meat meshes (simple slabs above the fire)
    const meatGeo = new BoxGeometry(0.3, 0.1, 0.25);
    for (let i = 0; i < count; i++) {
      const hue = 0.98 - i * 0.05; // Varies from raw (reddish) to cooked (brown)
      const meatMat = new MeshStandardMaterial({
        color: new Color().setHSL(0, hue * 0.3, hue * 0.4),
        roughness: 0.9,
      });
      const meat = new Mesh(meatGeo, meatMat);
      meat.position.set((i - count / 2) * 0.4, 0.4 + Math.sin(i) * 0.1, 0);
      meat.castShadow = true;
      meat.receiveShadow = true;
      this.group.add(meat);
      this.cookingMeshes.push(meat);
      this.disposables.push(meatMat);
    }
  }

  update(dt: number, time: number, playerPos: Vector3, rainIntensity = 0): void {
    if (!this.lit) return;

    // Fuel consumption: hotter fires burn faster
    const consumptionRate = 0.004 * (1 + this.intensity);
    this.fuel = Math.max(0, this.fuel - consumptionRate * dt);
    if (this.fuel <= 0) {
      this.lit = false;
      for (const f of this.flames) f.visible = false;
      this.emberPoints.visible = false;
      this.smokePoints.visible = false;
      this.light.visible = false;
      return;
    }

    // Intensity decays as fuel runs out or in rain
    const targetIntensity = Math.max(0.1, (this.fuel / 8) * 0.9);
    this.intensity += (targetIntensity - this.intensity) * Math.min(1, 0.12 * dt);
    this.intensity *= Math.pow(1 - rainIntensity * 0.3, dt); // Rain weakens fire

    const flicker = 0.86 + Math.sin(time * 16) * 0.12 + Math.cos(time * 27) * 0.08;
    this.light.intensity = 5.2 * flicker * this.intensity;

    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      const wave = Math.sin(time * (12 + i * 3) + i) * 0.16;
      f.scale.y = (0.85 - i * 0.12) * flicker + wave;
      f.rotation.z = Math.sin(time * 9 + i) * 0.12;
    }

    const eAttr = this.emberPoints.geometry.getAttribute('position') as Float32BufferAttribute;
    for (let i = 0; i < eAttr.count; i++) {
      let y = eAttr.getY(i) + dt * (0.7 + (i % 3) * 0.25);
      if (y > 1.7) y = 0.15;
      eAttr.setY(i, y);
      eAttr.setX(i, eAttr.getX(i) + Math.sin(time * 4 + i) * dt * 0.12);
    }
    eAttr.needsUpdate = true;

    const sAttr = this.smokePoints.geometry.getAttribute('position') as Float32BufferAttribute;
    for (let i = 0; i < sAttr.count; i++) {
      let y = sAttr.getY(i) + dt * 0.55;
      if (y > 2.8) y = 0.5;
      sAttr.setY(i, y);
    }
    sAttr.needsUpdate = true;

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
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
    this.audioCtx?.close().catch(() => {});
  }
}
