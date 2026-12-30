import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { KALLARA_CONFIG } from './config';
import { KallaraSaveManager } from '../persistence/KallaraSaveSchema';
import { KallaraPhysics } from '../physics/KallaraPhysics';
import { KallaraForestEcosystem } from '../world/KallaraForestEcosystem';
import { KallaraChunkManager } from '../world/KallaraChunkManager';
import { KALLARA_CAVE_ENTRANCES } from '../world/KallaraIslandMap';
import { KallaraWeatherSystem } from '../environment/KallaraWeatherSystem';
import { KallaraFirstPersonController } from '../player/KallaraFirstPersonController';
import { TreeInteractionSystem } from '../survival/TreeInteractionSystem';
import { CampfireSystem } from '../survival/CampfireSystem';
import { ShelterSystem } from '../building/ShelterSystem';
import { HostileInhabitant } from '../enemies/HostileInhabitant';
import { PerformanceMonitor, type BenchmarkSnapshot, type QualityPreset } from '../benchmark/PerformanceMonitor';

export interface KallaraHudState {
  health: number;
  stamina: number;
  warmth: number;
  logs: number;
  timeOfDay: number;
  weather: string;
  prompt: string;
  enemyState: string;
  benchmark: BenchmarkSnapshot;
}

export interface KallaraLaunchOptions {
  canvas: HTMLCanvasElement;
  saveSlot?: number;
  onExit?: () => void;
  onHudUpdate?: (hud: KallaraHudState) => void;
}

export class KallaraGameMode {
  private readonly canvas: HTMLCanvasElement;
  private readonly onExit?: () => void;
  private readonly onHudUpdate?: (hud: KallaraHudState) => void;
  readonly saveManager: KallaraSaveManager;

  private renderer: WebGLRenderer | null = null;
  private scene: Scene | null = null;
  private camera: PerspectiveCamera | null = null;
  private sun: DirectionalLight | null = null;

  private physics = new KallaraPhysics();
  private forest: KallaraForestEcosystem | null = null;
  private chunks: KallaraChunkManager | null = null;
  private weather: KallaraWeatherSystem | null = null;
  private player: KallaraFirstPersonController | null = null;
  private trees: TreeInteractionSystem | null = null;
  private campfire: CampfireSystem | null = null;
  private shelter: ShelterSystem | null = null;
  private enemy: HostileInhabitant | null = null;
  private perf = new PerformanceMonitor();

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private disposed = false;
  private readonly keys = new Set<string>();

  constructor(options: KallaraLaunchOptions) {
    this.canvas = options.canvas;
    this.onExit = options.onExit;
    this.onHudUpdate = options.onHudUpdate;
    this.saveManager = new KallaraSaveManager(options.saveSlot ?? 1);
  }

  async init(): Promise<void> {
    if (this.disposed) return;

    await this.physics.init();

    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(
      KALLARA_CONFIG.cameraFov,
      window.innerWidth / Math.max(1, window.innerHeight),
      KALLARA_CONFIG.cameraNear,
      KALLARA_CONFIG.cameraFar,
    );
    this.scene.add(this.camera);

    const ambient = new AmbientLight(0x3a4b5c, 0.35);
    const hemi = new HemisphereLight(0x6b8299, 0x1a1f24, 0.55);
    this.sun = new DirectionalLight(0xffe9cc, 1.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 90;
    const d = 28;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.scene.add(ambient, hemi, this.sun);

    this.weather = new KallaraWeatherSystem(this.scene, this.sun, hemi, ambient);
    this.chunks = new KallaraChunkManager(this.scene);
    this.forest = new KallaraForestEcosystem(this.scene, this.physics);
    this.player = new KallaraFirstPersonController(this.camera);
    this.trees = new TreeInteractionSystem(this.scene, this.physics);
    this.campfire = new CampfireSystem(this.scene, 0, 1474);
    this.shelter = new ShelterSystem(this.scene);
    this.enemy = new HostileInhabitant(this.scene);

    const save = this.saveManager.data;
    this.player.position.set(...save.player.position);
    [this.player.yaw, this.player.pitch] = save.player.rotation;
    this.player.health = save.survival.health;
    this.weather.timeOfDay = save.world.timeOfDay;
    this.weather.weather = save.world.weather;

    this.bindEvents();
  }

  start(): void {
    if (this.disposed || this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const frameStart = performance.now();
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;

      this.update(dt);

      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }

      this.perf.recordFrame(performance.now() - frameStart);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setQuality(preset: QualityPreset): void {
    this.perf.preset = preset;
    this.forest?.setQuality(preset);
    if (!this.renderer || !this.sun) return;
    if (preset === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
    } else if (preset === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    }
  }

  private update(dt: number): void {
    if (!this.player || !this.forest || !this.weather || !this.trees || !this.campfire || !this.shelter || !this.enemy || !this.camera) {
      return;
    }

    this.physics.step(dt);
    this.player.update(dt, this.keys, this.physics);
    this.chunks?.update(this.player.position.x, this.player.position.z);
    this.forest.update(this.player.position.x, this.player.position.z);

    const inCave = KALLARA_CAVE_ENTRANCES.some(
      (c) => Math.hypot(this.player!.position.x - c.position[0], this.player!.position.z - c.position[1]) < 4.5,
    );
    this.weather.update(dt, this.player.position.x, this.player.position.z, inCave);
    this.forest.materials.windUniforms.uTime.value = this.elapsed;
    this.forest.materials.windUniforms.uStrength.value = this.weather.windStrength;
    const isWet = this.weather.weather === 'rain' || this.weather.weather === 'storm' ? 1.0 : 0.0;
    this.forest.materials.setWetness(isWet);
    this.trees.update(dt, this.forest.harvestableTrees);
    this.campfire.update(dt, this.elapsed, this.player.position);
    this.shelter.updateGhost(this.player.position, this.player.yaw);

    this.enemy.update(
      dt,
      this.player.position,
      this.campfire.position,
      this.campfire.lit,
      (dmg) => {
        if (this.player) this.player.health = Math.max(0, this.player.health - dmg);
      },
    );

    this.hudTimer += dt;
    if (this.hudTimer >= 0.12 && this.renderer) {
      this.hudTimer = 0;
      const prompt = this.computePrompt();
      const logs = this.saveManager.data.inventory.items.log ?? 0;
      const warmth = Math.round(this.campfire.getWarmthBonus(this.player.position) * 100);
      this.onHudUpdate?.({
        health: Math.round(this.player.health),
        stamina: Math.round(this.player.stamina),
        warmth,
        logs,
        timeOfDay: this.weather.timeOfDay,
        weather: this.weather.weather,
        prompt,
        enemyState: this.enemy.state,
        benchmark: this.perf.getSnapshot(this.renderer, this.physics.lastStepMs, this.enemy.lastUpdateMs),
      });
    }
  }

  private computePrompt(): string {
    if (!this.player || !this.forest || !this.trees || !this.campfire || !this.shelter || !this.camera) return '';
    if (this.shelter.placementMode) return '[LMB] Place Shelter Blueprint · [B] Cancel';

    const nearbyShelter = this.shelter.getNearbyIncompleteShelter(this.player.position);
    if (nearbyShelter) {
      return `[E] Add Log to Shelter (${nearbyShelter.logsInserted}/${nearbyShelter.requiredLogs})`;
    }
    const nearbyLog = this.trees.getNearbyLog(this.player.position);
    if (nearbyLog) return '[E] Collect Log';

    if (this.player.position.distanceTo(this.campfire.position) < 2.8) {
      return this.campfire.lit ? '[E] Extinguish Campfire' : '[E] Light Campfire';
    }
    const targetTree = this.trees.getTargetTree(this.camera, this.forest.harvestableTrees);
    if (targetTree) return `[LMB] Chop Tree (${targetTree.health}/${targetTree.maxHealth})`;

    return '';
  }

  saveProgress(): boolean {
    if (this.player && this.weather) {
      this.saveManager.data.player.position = [
        this.player.position.x,
        this.player.position.y,
        this.player.position.z,
      ];
      this.saveManager.data.player.rotation = [this.player.yaw, this.player.pitch];
      this.saveManager.data.survival.health = this.player.health;
      this.saveManager.data.world.timeOfDay = this.weather.timeOfDay;
      this.saveManager.data.world.weather = this.weather.weather;
    }
    return this.saveManager.save();
  }

  exit(): void {
    this.saveProgress();
    this.dispose();
    this.onExit?.();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }

    this.forest?.dispose();
    this.chunks?.dispose();
    this.weather?.dispose();
    this.trees?.dispose();
    this.campfire?.dispose();
    this.shelter?.dispose();
    this.enemy?.dispose();
    this.physics.dispose();
    this.renderer?.dispose();
    this.scene?.clear();
  }

  private readonly onResize = () => {
    if (!this.renderer || !this.camera) return;
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private readonly onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'KeyB') {
      this.shelter?.togglePlacementMode();
    } else if (e.code === 'KeyT') {
      this.weather?.cycleWeather();
    } else if (e.code === 'Digit1') {
      this.setQuality('high');
    } else if (e.code === 'Digit2') {
      this.setQuality('medium');
    } else if (e.code === 'Digit3') {
      this.setQuality('low');
    } else if (e.code === 'KeyE') {
      this.handleInteract();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleInteract(): void {
    if (!this.player || !this.trees || !this.campfire || !this.shelter) return;

    const nearbyShelter = this.shelter.getNearbyIncompleteShelter(this.player.position);
    if (nearbyShelter) {
      const logs = this.saveManager.data.inventory.items.log ?? 0;
      if (logs > 0 && this.shelter.insertLog(nearbyShelter)) {
        this.saveManager.data.inventory.items.log = logs - 1;
      }
      return;
    }

    const nearbyLog = this.trees.getNearbyLog(this.player.position);
    if (nearbyLog && this.trees.collectLog(nearbyLog)) {
      this.saveManager.data.inventory.items.log = (this.saveManager.data.inventory.items.log ?? 0) + 1;
      return;
    }

    if (this.player.position.distanceTo(this.campfire.position) < 2.8) {
      this.campfire.toggle();
    }
  }

  private readonly onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
      return;
    }

    if (this.shelter?.placementMode) {
      this.shelter.placeBlueprint();
      return;
    }

    if (this.player?.triggerSwing() && this.camera && this.forest && this.trees) {
      const target = this.trees.getTargetTree(this.camera, this.forest.harvestableTrees);
      if (target) {
        this.trees.strikeTree(target);
      }
    }
  };

  private readonly onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== this.canvas || !this.player) return;
    const sensitivity = 0.0022;
    this.player.yaw -= e.movementX * sensitivity;
    this.player.pitch = Math.max(-Math.PI * 0.45, Math.min(Math.PI * 0.45, this.player.pitch - e.movementY * sensitivity));
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
  }
}
