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
import { ConstructionSystem, LOG_HOLDER_CAPACITY, type Structure } from '../building/ConstructionSystem';
import { CannibalAIDirector } from '../enemies/CannibalAIDirector';
import { CannibalCampSystem } from '../world/CannibalCampSystem';
import { BuildingBookSystem } from '../building/BuildingBookSystem';
import { PerformanceMonitor, type BenchmarkSnapshot, type QualityPreset } from '../benchmark/PerformanceMonitor';
import { WildlifeSystem } from '../survival/WildlifeSystem';
import { FishingSystem } from '../survival/FishingSystem';
import { CookingSystem } from '../survival/CookingSystem';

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
  /** State of the nearest inhabitant, or `none`. */
  enemyState: string;
  /** Compass heading in degrees, 0 = north (-Z). */
  heading: number;
  construction: Array<{ name: string; have: number; need: number; inPack: number }> | null;
  notice: string;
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

const NO_KEYS: Set<string> = new Set();
const AXE_DAMAGE = 25;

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
  private construction: ConstructionSystem | null = null;
  /** Fires by id: `starter` on the beach, plus one per campfire the player built. */
  private readonly fires = new Map<string, CampfireSystem>();
  private buildingBook: BuildingBookSystem | null = null;
  private cannibalDirector: CannibalAIDirector | null = null;
  private camps: CannibalCampSystem | null = null;
  private survival = new KallaraSurvivalSystem();
  readonly inventory = new KallaraInventorySystem();
  private wildlife: WildlifeSystem | null = null;
  private fishing: FishingSystem | null = null;
  private cooking: CookingSystem | null = null;
  private perf = new PerformanceMonitor();
  private worldPickups: Array<{ id: string; itemId: string; mesh: Mesh; dropped: boolean }> = [];
  private readonly gathered = new Set<string>();
  private notice = '';
  private noticeTimer = 0;
  private footstepTimer = 0;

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
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(ambient, hemi, this.sun, this.sun.target);

    this.weather = new KallaraWeatherSystem(this.scene, this.sun, hemi, ambient);
    const save = this.saveManager.data;
    for (const id of save.gatheredResources) this.gathered.add(id);

    this.chunks = new KallaraChunkManager(this.scene, this.physics);
    this.camps = new CannibalCampSystem(this.scene, this.physics);
    this.forest = new KallaraForestEcosystem(this.scene, this.physics, new Set(save.environmentalChanges.felledTrees));
    this.trees = new TreeInteractionSystem(this.scene, this.forest, this.gathered);
    this.forest.onFelledTreeLoaded = (tree) => this.trees?.restoreFelled(tree);

    this.player = new KallaraFirstPersonController(this.camera);
    this.player.position.set(...save.player.position);
    [this.player.yaw, this.player.pitch] = save.player.rotation;
    this.player.stamina = save.survival.stamina;
    this.scene.add(this.animator.group);
    this.animator
      .load('/Kairo/models/characters/male.glb')
      .then(() => this.animator.setShadowOnly(true))
      .catch((err) => console.error('Kallara: the player shadow model failed to load', err));

    this.survival = new KallaraSurvivalSystem(save.survival);
    for (const [id, qty] of Object.entries(save.inventory.items)) this.inventory.addItem(id, qty);
    this.weather.timeOfDay = save.world.timeOfDay;
    this.weather.weather = save.world.weather;

    const unlit = new Set(save.environmentalChanges.unlitFires);
    const addFire = (id: string, fire: CampfireSystem) => {
      this.fires.set(id, fire);
      if (unlit.has(id)) fire.toggle();
    };
    addFire('starter', new CampfireSystem(this.scene, 0, 1474));
    this.physics.addStaticCylinder('starter_fire', 0, sampleIslandTerrain(0, 1474).height + 0.15, 1474, 0.15, 0.6);
    this.construction = new ConstructionSystem(this.scene, this.physics, (s) =>
      addFire(s.id, new CampfireSystem(this.scene!, s.position.x, s.position.z, true)),
    );
    this.construction.restore(save.environmentalChanges.builtStructures);
    this.buildingBook = new BuildingBookSystem((recipe) => {
      this.construction?.beginPlacement(recipe.id);
      this.canvas.requestPointerLock?.();
    });

    this.cannibalDirector = new CannibalAIDirector(this.scene, this.physics);
    this.cannibalDirector.spawnPatrolGroup(new Vector3(50, 0, 1430), ['scout', 'hunter', 'warrior'], this.player.position);
    this.cannibalDirector.spawnPatrolGroup(new Vector3(60, 0, 1330), ['leader', 'fire_carrier'], this.player.position);

    // Phase C: Wildlife, Fishing, and Cooking
    this.wildlife = new WildlifeSystem(this.scene);
    this.fishing = new FishingSystem(this.scene);
    this.cooking = new CookingSystem();
    // Spawn initial animals (deer and boar in various locations)
    this.wildlife.spawnAnimal('deer', 120, 1200);
    this.wildlife.spawnAnimal('boar', 180, 1300);
    this.wildlife.spawnAnimal('deer', 70, 1400);

    this.spawnResources();
    save.environmentalChanges.droppedItems.forEach((d, i) => this.spawnWorldPickup(d.itemId, d.x, d.z, `drop_saved_${i}`, true));

    this.bindEvents();
  }

  /** Fixed supply around the landing beach. Each item has a stable id, so a reload cannot refill it. */
  private spawnResources(): void {
    const starters: Array<[string, number, number]> = [
      ['cooked_meat', -1.6, 1473.5],
      ['clean_water', 1.6, 1473.8],
      ['bandage', 0.6, 1475.8],
      ['dirty_water', 9, 1487],
      ['berries', 11, 1462],
      ['medicinal_herbs', -4, 1459],
    ];
    for (const [item, x, z] of starters) this.spawnWorldPickup(item, x, z, `start_${item}`);
    const scatter = (item: string, count: number, seed: number) => {
      for (let i = 0, placed = 0; placed < count && i < count * 6; i++) {
        const a = i * 2.39996 + seed;
        const r = 4 + ((i * 7.3 + seed * 3) % 38);
        const x = Math.cos(a) * r;
        const z = 1478 + Math.sin(a) * r;
        if (sampleIslandTerrain(x, z).height < 0.3 || this.physics.overlapsCircle(x, z, 0.4)) continue;
        this.spawnWorldPickup(item, x, z, `${item}_${i}`);
        placed++;
      }
    };
    // Trees near the beach must exist first, or a stick could land inside a trunk.
    this.forest?.update(0, 1480);
    scatter('stick', 30, 0.4);
    scatter('small_stone', 24, 1.9);
  }

  start(): void {
    if (this.disposed || this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const frameStart = performance.now();
      const interval = now - this.lastTime;
      const dt = Math.max(0, Math.min(0.05, interval / 1000));
      this.lastTime = now;
      this.update(dt);

      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }

      this.perf.recordFrame(interval, performance.now() - frameStart);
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
    if (!this.player || !this.forest || !this.weather || !this.trees || !this.construction || !this.cannibalDirector || !this.camera) {
      return;
    }
    this.elapsed += dt;
    const player = this.player;

    this.physics.step(dt);
    player.update(dt, this.survival.state.dead ? NO_KEYS : this.keys, this.physics);
    this.animator.group.position.set(player.position.x, player.feetY, player.position.z);
    this.animator.group.rotation.y = player.yaw + Math.PI;
    this.animator.update(dt, player.locomotion.state, 0);
    this.chunks?.update(player.position.x, player.position.z, this.elapsed);
    this.forest.update(player.position.x, player.position.z);

    const inCave = KALLARA_CAVE_ENTRANCES.some(
      (c) => Math.hypot(this.player!.position.x - c.position[0], this.player!.position.z - c.position[1]) < 4.5,
    );
    this.weather.update(dt, player.position.x, player.feetY, player.position.z, inCave);
    this.forest.materials.windUniforms.uTime.value = this.elapsed;
    this.forest.materials.windUniforms.uStrength.value = this.weather.windStrength;
    this.forest.materials.windUniforms.uPush.value.set(
      this.player.position.x,
      player.feetY,
      this.player.position.z,
      1.3,
    );
    const isWet = this.weather.weather === 'rain' || this.weather.weather === 'storm' ? 1.0 : 0.0;
    const rainIntensity = this.weather.weather === 'storm' ? 1.0 : (this.weather.weather === 'rain' ? 0.5 : 0);
    this.forest.materials.setWetness(isWet);
    this.trees.update(dt);
    for (const f of this.fires.values()) f.update(dt, this.elapsed, player.position, rainIntensity);

    // Phase C: Update wildlife and cooking
    this.wildlife?.update(dt, player.position);
    const nearFire = this.nearbyFire();
    const fireIntensity = nearFire?.intensity ?? 0;
    const cookingCompleted = this.cooking?.update(dt, fireIntensity) ?? [];
    for (const { from, to } of cookingCompleted) {
      this.inventory.removeStack(from);
      this.inventory.addItem(to);
    }

    this.construction.updateGhost(player.position, player.yaw);

    // Running and hard landings can be heard.
    this.footstepTimer -= dt;
    if ((player.sprinting && this.footstepTimer <= 0) || player.landedSpeed > 4) {
      this.footstepTimer = 0.4;
      this.cannibalDirector.notifySound(player.position, 14);
    }
    const night = this.weather.timeOfDay < 6 || this.weather.timeOfDay > 19.5;
    this.cannibalDirector.update(
      dt,
      player.position,
      night,
      [...this.fires.values()].filter((f) => f.lit).map((f) => f.position),
      (dmg) => {
        this.survival.applyDamage(dmg, true);
        this.say(this.survival.state.dead ? '' : 'You were hit! Use a bandage to stop the bleeding.');
      },
      !this.survival.state.dead,
    );
    const camp = this.camps?.update(player.position);
    if (camp) this.say(`Discovered: ${camp.name}`);
    this.noticeTimer -= dt;

    const terrain = sampleIslandTerrain(this.player.position.x, this.player.position.z);
    const warmthBonus = Math.max(0, ...[...this.fires.values()].map((f) => f.getWarmthBonus(player.position)));
    const nearShelter = this.construction.isSheltered(player.position);
    this.survival.update({
      dt,
      timeOfDay: this.weather.timeOfDay,
      weather: this.weather.weather,
      biome: terrain.biome,
      inCave,
      campfireWarmth: warmthBonus,
      nearShelter,
      nearEnemy: this.cannibalDirector.isHunting,
      sprinting: player.sprinting,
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
        enemyState: this.cannibalDirector.nearestState(player.position),
        heading: ((((-player.yaw * 180) / Math.PI) % 360) + 360) % 360,
        construction: this.constructionStatus(),
        notice: this.noticeTimer > 0 ? this.notice : '',
        warnings,
        dead: s.dead,
        benchmark: this.perf.getSnapshot(this.renderer, this.physics.lastStepMs, this.cannibalDirector.lastUpdateMs),
      });
    }
  }

  private say(text: string): void {
    this.notice = text;
    this.noticeTimer = 3.5;
  }

  /** The unfinished structure in reach, or null while placing or when none is near. */
  private nearbyBlueprint(): Structure | null {
    if (!this.construction || !this.player || this.construction.placing) return null;
    return this.construction.nearest(this.player.position, (s) => !s.completed);
  }

  private constructionStatus(): KallaraHudState['construction'] {
    const s = this.nearbyBlueprint();
    if (!s) return null;
    return Object.entries(s.recipe.requirements).map(([item, need]) => ({
      name: KALLARA_ITEM_REGISTRY[item]?.name ?? item,
      have: s.contributed[item] ?? 0,
      need,
      inPack: this.inventory.getCount(item),
    }));
  }

  private nearbyFire(): CampfireSystem | null {
    for (const f of this.fires.values()) {
      if (Math.hypot(f.position.x - this.player!.position.x, f.position.z - this.player!.position.z) < 2.4) return f;
    }
    return null;
  }

  private computePrompt(): string {
    if (!this.player || !this.trees || !this.construction || !this.camera || this.survival.state.dead) return '';
    const c = this.construction;
    if (c.placing) {
      return c.invalidReason
        ? `${c.invalidReason} · [R] Rotate · [B] Cancel`
        : `[LMB] Place ${c.placing.name} · [R] Rotate · [B] Cancel`;
    }

    const blueprint = this.nearbyBlueprint();
    if (blueprint) {
      const next = Object.keys(blueprint.recipe.requirements).find((i) => c.remaining(blueprint, i) > 0 && this.inventory.getCount(i) > 0);
      if (next) return `[E] Add ${KALLARA_ITEM_REGISTRY[next].name} to ${blueprint.recipe.name}`;
    }
    if (this.trees.getNearbyLog(this.player.position)) return '[E] Collect Log';

    const nearbyPickup = this.getNearbyPickup(this.player.position);
    if (nearbyPickup) return `[E] Pick up ${KALLARA_ITEM_REGISTRY[nearbyPickup.itemId]?.name ?? nearbyPickup.itemId}`;
    if (blueprint) return `${blueprint.recipe.name}: gather the missing materials`;

    const holder = c.nearest(this.player.position, (s) => s.completed && s.recipe.id === 'log_holder');
    if (holder) return `[E] Store Log · [Q] Take Log (${holder.storedLogs}/${LOG_HOLDER_CAPACITY})`;
    const fire = this.nearbyFire();
    if (fire) return fire.lit ? '[E] Extinguish Campfire' : '[E] Light Campfire';
    if (this.cannibalDirector?.getMeleeTarget(this.player.position, this.player.yaw)) return '[LMB] Strike';
    const tree = this.trees.getTargetTree(this.camera);
    if (tree) return `[LMB] Chop Tree (${tree.health}/${tree.maxHealth})`;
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
      this.saveManager.data.gatheredResources = [...this.gathered];
      this.saveManager.data.environmentalChanges = {
        felledTrees: [...(this.forest?.felled ?? [])],
        builtStructures: this.construction?.serialize() ?? [],
        droppedItems: this.worldPickups
          .filter((p) => p.dropped)
          .map((p) => ({ itemId: p.itemId, x: p.mesh.position.x, z: p.mesh.position.z })),
        unlitFires: [...this.fires].filter(([, f]) => !f.lit).map(([id]) => id),
      };
      this.saveManager.data.world.timeOfDay = this.weather.timeOfDay;
      this.saveManager.data.world.weather = this.weather.weather;
    }
    const ok = this.saveManager.save();
    this.say(ok ? 'Progress saved' : 'Could not save: browser storage is blocked or full');
    return ok;
  }

  /** Back to the landing beach after death. The pack, buildings and felled trees are kept. */
  respawn(): void {
    if (!this.player || !this.survival.state.dead) return;
    this.survival.respawn();
    this.player.respawnAt(...KALLARA_CONFIG.defaultSpawn);
    this.keys.clear();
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
    for (const f of this.fires.values()) f.dispose();
    this.fires.clear();
    this.construction?.dispose();
    for (const p of this.worldPickups) this.removePickupMesh(p.mesh);
    this.worldPickups = [];
    this.buildingBook?.dispose();
    this.cannibalDirector?.dispose();
    this.camps?.dispose();
    this.animator.dispose();
    this.physics.dispose();
    this.sun?.dispose();
    this.scene?.environment?.dispose();
    this.scene?.clear();
    this.renderer?.dispose();
  }

  private readonly onResize = () => {
    if (!this.renderer || !this.camera) return;
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return; // Holding a key must not add materials or toggle the book over and over.
    if (this.survival.state.dead) {
      if (e.code === 'Enter') this.respawn();
      return;
    }
    this.keys.add(e.code);
    if (e.code === 'KeyB') {
      if (this.construction?.placing) this.construction.cancelPlacement();
      else this.buildingBook?.toggle();
    } else if (e.code === 'KeyR') {
      this.construction?.rotatePlacement(e.shiftKey ? -1 : 1);
    } else if (e.code === 'KeyQ') {
      const holder = this.construction?.nearest(this.player!.position, (s) => s.completed && s.recipe.id === 'log_holder');
      if (holder && !this.construction!.takeLog(holder, this.inventory)) {
        this.say(holder.storedLogs > 0 ? 'You cannot carry another log' : 'The holder is empty');
      }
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

  /** Keys released while another window has focus never send keyup. */
  private readonly onBlur = () => this.keys.clear();

  private spawnWorldPickup(itemId: string, x: number, z: number, id: string, dropped = false): void {
    if (!this.scene || this.gathered.has(id) || !KALLARA_ITEM_REGISTRY[itemId]) return;
    let mesh: Mesh;
    let lift = 0.12;
    const mat = (color: number, roughness = 0.88) => new MeshStandardMaterial({ color, roughness });
    if (itemId === 'stick') {
      mesh = new Mesh(new CylinderGeometry(0.03, 0.04, 0.75, 6).rotateZ(Math.PI / 2), mat(0x5a4029, 0.92));
      mesh.rotation.y = x * 7.1 + z;
      lift = 0.035;
    } else if (itemId === 'small_stone') {
      mesh = new Mesh(new DodecahedronGeometry(0.13, 0), mat(0x6c7173, 0.9));
      lift = 0.08;
    } else if (itemId === 'log') {
      mesh = new Mesh(new CylinderGeometry(0.14, 0.15, 1.35, 8).rotateZ(Math.PI / 2), mat(0x4a3321, 0.9));
    } else if (itemId === 'clean_water' || itemId === 'dirty_water') {
      mesh = new Mesh(new CylinderGeometry(0.08, 0.08, 0.28, 10), mat(itemId === 'clean_water' ? 0x2c6e8a : 0x5b5a34, 0.3));
      lift = 0.14;
    } else if (itemId === 'bandage') {
      mesh = new Mesh(new BoxGeometry(0.22, 0.08, 0.16), mat(0xd8dad6, 0.85));
      lift = 0.04;
    } else if (itemId === 'berries' || itemId === 'medicinal_herbs') {
      mesh = new Mesh(new DodecahedronGeometry(0.12, 1), mat(itemId === 'berries' ? 0x7a2038 : 0x5f8a4a));
      lift = 0.1;
    } else {
      mesh = new Mesh(new BoxGeometry(0.28, 0.2, 0.28), mat(0x8b6f47, 0.85));
      lift = 0.1;
    }
    mesh.position.set(x, sampleIslandTerrain(x, z).height + lift, z);
    // Dozens lie about; the small ones are not worth a second draw call each in the shadow pass.
    mesh.castShadow = itemId !== 'stick' && itemId !== 'small_stone';
    this.scene.add(mesh);
    this.worldPickups.push({ id, itemId, mesh, dropped });
  }

  private removePickupMesh(mesh: Mesh): void {
    this.scene?.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as MeshStandardMaterial).dispose();
  }

  private getNearbyPickup(pos: Vector3) {
    let best: (typeof this.worldPickups)[number] | null = null;
    let bestDist = 2.6;
    for (const p of this.worldPickups) {
      const d = p.mesh.position.distanceTo(pos);
      if (d < bestDist) {
        best = p;
        bestDist = d;
      }
    }
    return best;
  }

  dropInventoryItem(id: string): boolean {
    if (!this.player || !this.inventory.removeItem(id, 1)) return false;
    const x = this.player.position.x - Math.sin(this.player.yaw) * 1.4;
    const z = this.player.position.z - Math.cos(this.player.yaw) * 1.4;
    this.spawnWorldPickup(id, x, z, `drop_${Date.now()}_${Math.random()}`, true);
    return true;
  }

  consumeInventoryItem(id: string): boolean {
    const def = KALLARA_ITEM_REGISTRY[id];
    // Check it can be used first: a stick is not food and must not vanish.
    if (!def || !(def.foodKind || def.waterKind || def.medicineKind) || this.survival.state.dead) return false;
    if (!this.inventory.removeItem(id, 1)) return false;
    if (def.foodKind) this.survival.consumeFood(def.foodKind);
    else if (def.waterKind) this.survival.drinkWater(def.waterKind);
    else if (def.medicineKind) this.survival.useMedicine(def.medicineKind);
    return true;
  }

  private handleInteract(): void {
    if (!this.player || !this.trees || !this.construction || this.construction.placing) return;
    const pos = this.player.position;

    const blueprint = this.nearbyBlueprint();
    if (blueprint && this.construction.contribute(blueprint, this.inventory)) {
      this.cannibalDirector?.notifySound(blueprint.position, 12);
      if (blueprint.completed) this.say(`${blueprint.recipe.name} complete`);
      return;
    }

    const nearbyLog = this.trees.getNearbyLog(pos);
    if (nearbyLog) {
      if (this.inventory.addItem('log', 1)) this.trees.collectLog(nearbyLog);
      else this.say('You cannot carry another log');
      return;
    }

    const pickup = this.getNearbyPickup(pos);
    if (pickup) {
      if (!this.inventory.addItem(pickup.itemId, 1)) {
        this.say('Your pack is full');
        return;
      }
      if (!pickup.dropped) this.gathered.add(pickup.id);
      this.worldPickups.splice(this.worldPickups.indexOf(pickup), 1);
      this.removePickupMesh(pickup.mesh);
      return;
    }
    if (blueprint) return;

    const holder = this.construction.nearest(pos, (s) => s.completed && s.recipe.id === 'log_holder');
    if (holder) {
      if (!this.construction.storeLog(holder, this.inventory)) {
        this.say(holder.storedLogs >= LOG_HOLDER_CAPACITY ? 'The holder is full' : 'You have no logs to store');
      }
      return;
    }
    this.nearbyFire()?.toggle();
  }

  private readonly onMouseDown = (e: MouseEvent) => {
    if (this.survival.state.dead) return;
    if (e.button === 2) {
      this.construction?.cancelPlacement();
      return;
    }
    if (e.button !== 0) return;
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
      return;
    }
    this.primaryAction();
  };

  private readonly onContextMenu = (e: Event) => e.preventDefault();

  /** Left click while the mouse is captured: place a blueprint, or swing the axe. */
  private primaryAction(): void {
    if (!this.player || !this.camera || !this.trees || !this.construction) return;
    if (this.construction.placing) {
      const placed = this.construction.place();
      if (placed) this.say(`${placed.recipe.name} marked out. Bring materials and press E.`);
      return;
    }
    if (!this.player.triggerSwing()) return;
    const enemy = this.cannibalDirector?.getMeleeTarget(this.player.position, this.player.yaw);
    if (enemy) {
      this.cannibalDirector?.damageAgent(enemy.id, AXE_DAMAGE, this.player.position);
      return;
    }
    const tree = this.trees.getTargetTree(this.camera);
    if (!tree) return;
    this.trees.strikeTree(tree);
    this.cannibalDirector?.notifySound(this.player.position, 24);
  }

  private readonly onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== this.canvas || !this.player || this.survival.state.dead) return;
    const sensitivity = 0.0022;
    this.player.yaw -= e.movementX * sensitivity;
    this.player.pitch = Math.max(-Math.PI * 0.45, Math.min(Math.PI * 0.45, this.player.pitch - e.movementY * sensitivity));
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
  }
}
