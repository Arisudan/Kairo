import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KALLARA_CONFIG } from './config';
import { KallaraSaveManager } from '../persistence/KallaraSaveSchema';
import { KallaraPhysics } from '../physics/KallaraPhysics';
import { KallaraForestEcosystem } from '../world/KallaraForestEcosystem';
import { KallaraChunkManager } from '../world/KallaraChunkManager';
import { KALLARA_CAVE_ENTRANCES, sampleIslandTerrain } from '../world/KallaraIslandMap';
import { KallaraSurvivalSystem } from '../survival/KallaraSurvivalSystem';
import { KallaraInventorySystem } from '../inventory/KallaraInventorySystem';
import { KALLARA_ITEM_REGISTRY } from '../inventory/KallaraItemRegistry';
import { KallaraWeatherSystem } from '../environment/KallaraWeatherSystem';
import { KallaraFirstPersonController } from '../player/KallaraFirstPersonController';
import { KallaraCharacterAnimator } from '../player/KallaraCharacterAnimator';
import { TreeInteractionSystem } from '../survival/TreeInteractionSystem';
import { CampfireSystem } from '../survival/CampfireSystem';
import { ShelterSystem } from '../building/ShelterSystem';
import { HostileInhabitant } from '../enemies/HostileInhabitant';
import { CannibalAIDirector } from '../enemies/CannibalAIDirector';
import { CannibalCampSystem } from '../world/CannibalCampSystem';
import { BuildingBookSystem } from '../building/BuildingBookSystem';
import { PerformanceMonitor, type BenchmarkSnapshot, type QualityPreset } from '../benchmark/PerformanceMonitor';

export interface KallaraHudState {
  health: number;
  stamina: number;
  hunger: number;
  thirst: number;
  energy: number;
  temperature: number;
  sanity: number;
  warmth: number;
  logs: number;
  timeOfDay: number;
  weather: string;
  prompt: string;
  enemyState: string;
  warnings: string[];
  dead: boolean;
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
  private animator = new KallaraCharacterAnimator();
  private trees: TreeInteractionSystem | null = null;
  private campfire: CampfireSystem | null = null;
  private shelter: ShelterSystem | null = null;
  private buildingBook: BuildingBookSystem | null = null;
  private enemy: HostileInhabitant | null = null;
  private cannibalDirector: CannibalAIDirector | null = null;
  private camps: CannibalCampSystem | null = null;
  private survival = new KallaraSurvivalSystem();
  readonly inventory = new KallaraInventorySystem();
  private perf = new PerformanceMonitor();
  private worldPickups: Array<{ id: string; itemId: string; mesh: Mesh; collected: boolean }> = [];
  private readonly pickupGeo = new BoxGeometry(0.28, 0.22, 0.28);
  private readonly pickupMat = new MeshStandardMaterial({ color: 0x8b6f47, roughness: 0.85 });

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
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;

    this.scene = new Scene();
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();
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
    this.forest.loadGLBAssets('/Kairo').catch(() => {});
    this.player = new KallaraFirstPersonController(this.camera);
    this.scene.add(this.animator.group);
    this.animator
      .load('/Kairo/models/characters/male.glb')
      .then(() => this.animator.setShadowOnly(true))
      .catch(() => {});
    this.trees = new TreeInteractionSystem(this.scene, this.physics);
    this.campfire = new CampfireSystem(this.scene, 0, 1474);
    this.shelter = new ShelterSystem(this.scene);
    this.buildingBook = new BuildingBookSystem(() => {
      if (this.shelter && !this.shelter.placementMode) {
        this.shelter.togglePlacementMode();
      }
    });
    this.enemy = new HostileInhabitant(this.scene);
    this.cannibalDirector = new CannibalAIDirector(this.scene);
    this.cannibalDirector.spawnPatrolGroup(
      this.player.position.clone().set(-42, 0, 1432),
      ['scout', 'hunter', 'warrior'],
      this.player.position,
    );
    this.camps = new CannibalCampSystem(this.scene);

    const save = this.saveManager.data;
    this.player.position.set(...save.player.position);
    [this.player.yaw, this.player.pitch] = save.player.rotation;
    this.survival = new KallaraSurvivalSystem(save.survival);
    for (const [id, qty] of Object.entries(save.inventory.items)) {
      this.inventory.addItem(id, qty);
    }
    this.weather.timeOfDay = save.world.timeOfDay;
    this.weather.weather = save.world.weather;

    // Spawn initial coastal pickups near (0, 1480)
    this.spawnWorldPickup('stick', -2.5, 1476);
    this.spawnWorldPickup('small_stone', 2.2, 1477);
    this.spawnWorldPickup('cooked_meat', -1.2, 1473.5);
    this.spawnWorldPickup('clean_water', 1.4, 1473.8);
    this.spawnWorldPickup('bandage', 0.4, 1475.5);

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
    this.perf.reset();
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
    this.animator.group.visible = true;
    this.animator.group.position.set(this.player.position.x, this.player.position.y - 1.7, this.player.position.z);
    this.animator.group.rotation.y = this.player.yaw + Math.PI;
    this.animator.update(dt, this.player.locomotion.state, 0);
    this.chunks?.update(this.player.position.x, this.player.position.z, this.elapsed);
    this.forest.update(this.player.position.x, this.player.position.z);

    const inCave = KALLARA_CAVE_ENTRANCES.some(
      (c) => Math.hypot(this.player!.position.x - c.position[0], this.player!.position.z - c.position[1]) < 4.5,
    );
    this.weather.update(dt, this.player.position.x, this.player.position.z, inCave);
    this.forest.materials.windUniforms.uTime.value = this.elapsed;
    this.forest.materials.windUniforms.uStrength.value = this.weather.windStrength;
    this.forest.materials.windUniforms.uPush.value.set(
      this.player.position.x,
      this.player.position.y - 1.7,
      this.player.position.z,
      1.4,
    );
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
        this.survival.applyDamage(dmg, true);
      },
    );

    const terrain = sampleIslandTerrain(this.player.position.x, this.player.position.z);
    const warmthBonus = this.campfire.getWarmthBonus(this.player.position);
    const nearShelter = this.shelter.shelters.some((s) => s.completed && s.position.distanceTo(this.player!.position) < 4.5);
    this.survival.update({
      dt,
      timeOfDay: this.weather.timeOfDay,
      weather: this.weather.weather,
      biome: terrain.biome,
      inCave,
      campfireWarmth: warmthBonus,
      nearShelter,
      nearEnemy: this.enemy.state === 'chase' || this.enemy.state === 'attack',
      sprinting: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    });

    this.hudTimer += dt;
    if (this.hudTimer >= 0.12 && this.renderer) {
      this.hudTimer = 0;
      const prompt = this.computePrompt();
      const logs = this.inventory.getCount('log');
      const warmth = Math.round(warmthBonus * 100);
      const s = this.survival.state;
      const warnings: string[] = [];
      if (s.bleeding > 0) warnings.push('BLEEDING');
      if (s.infected) warnings.push('INFECTED');
      if (s.temperature < 35.2) warnings.push('HYPOTHERMIA');
      if (s.hunger < 20) warnings.push('STARVING');
      if (s.thirst < 20) warnings.push('DEHYDRATED');
      if (s.sanity < 30) warnings.push('LOW SANITY');

      this.onHudUpdate?.({
        health: Math.round(s.health),
        stamina: Math.round(this.player.stamina),
        hunger: Math.round(s.hunger),
        thirst: Math.round(s.thirst),
        energy: Math.round(s.energy),
        temperature: Number(s.temperature.toFixed(1)),
        sanity: Math.round(s.sanity),
        warmth,
        logs,
        timeOfDay: this.weather.timeOfDay,
        weather: this.weather.weather,
        prompt,
        enemyState: this.enemy.state,
        warnings,
        dead: s.dead,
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

    const nearbyPickup = this.getNearbyPickup(this.player.position);
    if (nearbyPickup) {
      const name = KALLARA_ITEM_REGISTRY[nearbyPickup.itemId]?.name ?? nearbyPickup.itemId;
      return `[E] Pick up ${name}`;
    }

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
      this.saveManager.data.survival = {
        ...this.survival.state,
        stamina: this.player.stamina,
      };
      this.saveManager.data.inventory.items = this.inventory.toRecord();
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
    this.buildingBook?.dispose();
    this.enemy?.dispose();
    this.cannibalDirector?.dispose();
    this.camps?.dispose();
    this.animator.dispose();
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
    } else if (e.code === 'KeyN') {
      if (this.weather) {
        const times = [9.5, 17.75, 23.5, 6.0];
        const cur = this.weather.timeOfDay;
        const next = times.find((t) => t > cur + 0.5) ?? times[0];
        this.weather.timeOfDay = next;
      }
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

  spawnWorldPickup(itemId: string, x: number, z: number): void {
    if (!this.scene) return;
    const y = sampleIslandTerrain(x, z).height + 0.14;
    let mesh: Mesh;
    if (itemId === 'stick') {
      const g = new CylinderGeometry(0.03, 0.04, 0.75, 6);
      g.rotateZ(Math.PI / 2);
      mesh = new Mesh(g, new MeshStandardMaterial({ color: 0x4a3321, roughness: 0.92 }));
    } else if (itemId === 'small_stone') {
      mesh = new Mesh(new DodecahedronGeometry(0.14, 0), new MeshStandardMaterial({ color: 0x5c6062, roughness: 0.9 }));
    } else if (itemId === 'clean_water') {
      mesh = new Mesh(new CylinderGeometry(0.08, 0.08, 0.28, 10), new MeshStandardMaterial({ color: 0x2c6e8a, roughness: 0.3, metalness: 0.2 }));
    } else if (itemId === 'bandage') {
      mesh = new Mesh(new BoxGeometry(0.22, 0.08, 0.16), new MeshStandardMaterial({ color: 0xd8dad6, roughness: 0.85 }));
    } else {
      mesh = new Mesh(this.pickupGeo, this.pickupMat);
    }
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.worldPickups.push({
      id: `pickup_${Date.now()}_${Math.random()}`,
      itemId,
      mesh,
      collected: false,
    });
  }

  private getNearbyPickup(pos: Vector3) {
    for (const p of this.worldPickups) {
      if (!p.collected && p.mesh.position.distanceTo(pos) < 2.6) return p;
    }
    return null;
  }

  dropInventoryItem(id: string): boolean {
    if (!this.player || !this.inventory.removeItem(id, 1)) return false;
    const dx = -Math.sin(this.player.yaw) * 1.4;
    const dz = -Math.cos(this.player.yaw) * 1.4;
    this.spawnWorldPickup(id, this.player.position.x + dx, this.player.position.z + dz);
    return true;
  }

  consumeInventoryItem(id: string): boolean {
    const def = KALLARA_ITEM_REGISTRY[id];
    if (!def || !this.inventory.removeItem(id, 1)) return false;
    if (def.foodKind) this.survival.consumeFood(def.foodKind);
    else if (def.waterKind) this.survival.drinkWater(def.waterKind);
    else if (def.medicineKind) this.survival.useMedicine(def.medicineKind);
    return true;
  }

  private handleInteract(): void {
    if (!this.player || !this.trees || !this.campfire || !this.shelter) return;

    const nearbyShelter = this.shelter.getNearbyIncompleteShelter(this.player.position);
    if (nearbyShelter) {
      if (this.inventory.getCount('log') > 0 && this.shelter.insertLog(nearbyShelter)) {
        this.inventory.removeItem('log', 1);
      }
      return;
    }

    const nearbyLog = this.trees.getNearbyLog(this.player.position);
    if (nearbyLog && this.trees.collectLog(nearbyLog)) {
      this.inventory.addItem('log', 1);
      return;
    }

    const nearbyPickup = this.getNearbyPickup(this.player.position);
    if (nearbyPickup && this.inventory.addItem(nearbyPickup.itemId, 1)) {
      nearbyPickup.collected = true;
      nearbyPickup.mesh.visible = false;
      this.scene?.remove(nearbyPickup.mesh);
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
