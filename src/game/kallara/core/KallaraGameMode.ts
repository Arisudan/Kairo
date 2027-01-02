import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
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
// TODO: Re-enable when @dgreenheck/ez-tree is available
// import { KallaraForestEcosystem } from '../world/KallaraForestEcosystem';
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
import { ConstructionSystem, type Site } from '../building/ConstructionSystem';
import { isBuildable, isComplete, LOG_HOLDER_CAPACITY, materialLines, nextMaterial, progress, recipeFor } from '../building/construction';
import { GatheringSystem } from '../world/GatheringSystem';
import { CannibalAIDirector, type CannibalArchetype } from '../enemies/CannibalAIDirector';
import { CannibalCampSystem } from '../world/CannibalCampSystem';
import { loadCampProps } from '../world/campProps';
import { KallaraAudio } from '../audio/KallaraAudio';
import { surfaceAt } from '../audio/soundscape';
import { BuildingBookSystem } from '../building/BuildingBookSystem';
import { PerformanceMonitor, type BenchmarkSnapshot, type QualityPreset } from '../benchmark/PerformanceMonitor';
import { KallaraTerrainTextures } from '../world/KallaraForestSystem';
import { KallaraTerrainBuilder } from '../world/KallaraTerrainBuilder';
import { KallaraEnemyManager } from '../enemies/KallaraEnemyManager';
import { KallaraCombatSystem } from '../enemies/KallaraCombatSystem';
import { KallaraPBRMaterials } from '../world/KallaraPBRMaterials';
import { KallaraWaterSystem } from '../world/KallaraWaterSystem';
import { KallaraSkySystem } from '../world/KallaraSkySystem';
import { KallaraHUD } from '../ui/KallaraHUD';
import { KallaraPostProcessing } from '../rendering/KallaraPostProcessing';
import { KallaraVolumetricFog } from '../rendering/KallaraVolumetricFog';

/** Ground distance within which an item counts as underfoot. */
const AT_FEET = 1.1;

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
  /** The structure within reach, with its material counts. */
  construction: string;
  notice: string;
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
  private ambient: AmbientLight | null = null;
  private hemi: HemisphereLight | null = null;

  private physics = new KallaraPhysics();
  private forest: any | null = null;
  private chunks: KallaraChunkManager | null = null;
  private weather: KallaraWeatherSystem | null = null;
  private player: KallaraFirstPersonController | null = null;
  private animator = new KallaraCharacterAnimator();
  private trees: TreeInteractionSystem | null = null;
  private campfire: CampfireSystem | null = null;
  private building: ConstructionSystem | null = null;
  private gathering: GatheringSystem | null = null;
  private buildingBook: BuildingBookSystem | null = null;
  private cannibalDirector: CannibalAIDirector | null = null;
  private camps: CannibalCampSystem | null = null;
  private survival = new KallaraSurvivalSystem();
  private audio: KallaraAudio | null = null;
  readonly inventory = new KallaraInventorySystem();
  private perf = new PerformanceMonitor();
  private terrainTextures: KallaraTerrainTextures | null = null;
  private terrainBuilder: KallaraTerrainBuilder | null = null;
  private enemies: KallaraEnemyManager | null = null;
  private combat: KallaraCombatSystem | null = null;
  private pbrMaterials: KallaraPBRMaterials | null = null;
  private water: KallaraWaterSystem | null = null;
  private sky: KallaraSkySystem | null = null;
  private hud: KallaraHUD | null = null;
  private postProcessing: KallaraPostProcessing | null = null;
  private volumetricFog: KallaraVolumetricFog | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private disposed = false;
  private notice = '';
  private noticeTimer = 0;
  private noiseTimer = 0;
  private autosaveTimer = 0;
  private demolishArmed: { site: Site; until: number } | null = null;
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

    this.ambient = new AmbientLight(0x3a4b5c, 0.35);
    this.hemi = new HemisphereLight(0x6b8299, 0x1a1f24, 0.55);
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
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.ambient, this.hemi, this.sun, this.sun.target);

    this.weather = new KallaraWeatherSystem(this.scene, this.sun, this.hemi, this.ambient);
    this.chunks = new KallaraChunkManager(this.scene);

    // PBR materials for realistic rendering
    this.pbrMaterials = new KallaraPBRMaterials();

    this.terrainTextures = new KallaraTerrainTextures();
    this.terrainTextures.setRenderer(this.renderer);
    void this.terrainTextures.loadGrassTextures().catch(() => {});
    this.terrainBuilder = new KallaraTerrainBuilder();
    void this.terrainBuilder.build().then((terrainMesh) => {
      if (!this.disposed) this.scene!.add(terrainMesh);
    }).catch(() => {});

    // Water and sky systems
    this.water = new KallaraWaterSystem(this.scene, this.pbrMaterials);
    this.water.createWaterBodies();
    this.sky = new KallaraSkySystem(this.scene, this.pbrMaterials, this.camera!);
    this.sky.createSkyDome();

    // HUD for survival stats
    this.hud = new KallaraHUD(this.canvas);
    this.hud.init();

    // Post-processing for cinematic visuals (bloom, SSAO, color grading)
    this.postProcessing = new KallaraPostProcessing(
      this.renderer,
      window.innerWidth,
      window.innerHeight,
    );
    this.postProcessing.init(this.scene, this.camera);

    // Volumetric fog and god rays for atmospheric depth
    // TODO: Enable after fixing ShaderPass integration with EffectComposer
    // this.volumetricFog = new KallaraVolumetricFog();

    // TODO: Re-enable when @dgreenheck/ez-tree is available
    // this.forest = new KallaraForestEcosystem(this.scene, this.physics);
    // this.forest.loadGLBAssets('/Kairo').catch(() => {});
    this.forest = null;
    this.enemies = new KallaraEnemyManager(this.scene, this.physics, this.pbrMaterials);
    this.combat = new KallaraCombatSystem(this.scene);
    this.player = new KallaraFirstPersonController(this.camera);
    this.scene.add(this.animator.group);
    this.animator
      .load('/Kairo/models/characters/male.glb')
      .then(() => this.animator.setShadowOnly(true))
      .catch(() => {});
    const gathering = new GatheringSystem(this.scene);
    this.gathering = gathering;
    this.trees = new TreeInteractionSystem(this.physics, (x, z) => gathering.drop('log', x, z));
    this.campfire = new CampfireSystem(this.scene, 0, 1474);
    const camps = new CannibalCampSystem(this.scene);
    this.camps = camps;
    void loadCampProps(this.renderer).then((props) => { if (!this.disposed) camps.furnish(props); });
    this.audio = new KallaraAudio();
    this.cannibalDirector = new CannibalAIDirector(this.scene, this.physics);
    this.building = new ConstructionSystem({
      scene: this.scene,
      physics: this.physics,
      height: (x, z) => sampleIslandTerrain(x, z).height,
      obstacles: () => [
        ...(this.forest?.harvestableTrees ?? []).filter((t: any) => !t.felled).map((t: any) => ({ x: t.x, z: t.z, radius: 0.35 * t.scale + 0.1 })),
        ...(this.camps?.camps ?? []).map((c: any) => ({ x: c.position.x, z: c.position.z, radius: 3.5 })),
        { x: this.campfire!.position.x, z: this.campfire!.position.z, radius: 0.8 },
      ],
      createFire: (x, z) => new CampfireSystem(this.scene!, x, z),
    });
    this.buildingBook = new BuildingBookSystem((recipe) => {
      if (!this.building?.startPlacement(recipe.id)) this.say(`${recipe.name} cannot be built yet`);
    });

    const save = this.saveManager.data;
    this.player.position.set(...save.player.position);
    [this.player.yaw, this.player.pitch] = save.player.rotation;
    void this.enemies.spawnInitialPatrols(this.player.position).catch(() => {});
    this.survival = new KallaraSurvivalSystem(save.survival);
    for (const [id, qty] of Object.entries(save.inventory.items)) {
      this.inventory.addItem(id, qty);
    }
    this.weather.timeOfDay = save.world.timeOfDay;
    this.weather.weather = save.world.weather;

    // Grow the forest first so trees felled earlier can be cleared again.
<<<<<<< HEAD
    this.forest?.update(this.player.position.x, this.player.position.z);
    for (const tree of this.forest?.harvestableTrees ?? []) {
=======
    this.forest.update(this.player.position.x, this.player.position.z);
    for (const tree of this.forest.harvestableTrees) {
>>>>>>> kallara-integration
      if (save.environmentalChanges.felledTrees.includes(tree.id)) this.trees.restoreFelled(tree);
    }
    gathering.populate(save.gatheredResources, save.environmentalChanges.looseItems ?? []);
    this.building.restore(save.environmentalChanges.builtStructures as any);

    // Patrols around the three camps: all five archetypes.
    const groups: Array<[number, CannibalArchetype[]]> = [
      // The eastern camp is nearest the beach, so the first encounter happens there.
      [1, ['scout', 'hunter', 'warrior']],
      [0, ['hunter', 'fire_carrier']],
      [2, ['leader', 'warrior', 'fire_carrier']],
    ];
    for (const [camp, archetypes] of groups) {
      this.cannibalDirector.spawnPatrolGroup(this.camps.camps[camp].position.clone(), archetypes, this.player.position);
    }
    this.cannibalDirector.restoreDead(
      Object.keys(save.story.flags).filter((k) => k.startsWith('dead:') && save.story.flags[k]).map((k) => k.slice(5)),
    );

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

      if (this.renderer && this.scene && this.camera && this.postProcessing) {
        this.postProcessing.render();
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
    if (!this.player || !this.weather || !this.trees || !this.campfire || !this.building || !this.cannibalDirector || !this.camera) {
      return;
    }

    this.physics.step(dt);
    const fromX = this.player.position.x;
    const fromZ = this.player.position.z;
    this.player.update(dt, this.keys, this.physics);
    this.cannibalDirector.pushOut(this.player.position);
    this.animator.group.visible = true;
    this.animator.group.position.set(this.player.position.x, this.player.position.y - 1.7, this.player.position.z);
    this.animator.group.rotation.y = this.player.yaw + Math.PI;
    this.animator.update(dt, this.player.locomotion.state, 0);
    this.chunks?.update(this.player.position.x, this.player.position.z, this.elapsed);
    this.forest?.update(this.player.position.x, this.player.position.z);

    const inCave = KALLARA_CAVE_ENTRANCES.some(
      (c) => Math.hypot(this.player!.position.x - c.position[0], this.player!.position.z - c.position[1]) < 4.5,
    );
    this.weather.update(dt, this.player.position.x, this.player.position.z, inCave);
    const under = sampleIslandTerrain(this.player.position.x, this.player.position.z);
    const onGround = this.player.position.y - 1.7 - under.height < 0.05;
    this.audio?.update(dt, {
      timeOfDay: this.weather.timeOfDay,
      weather: this.weather.weather,
      inCave,
      walked: onGround ? Math.hypot(this.player.position.x - fromX, this.player.position.z - fromZ) : 0,
      surface: surfaceAt(under.biome, under.height, under.waterLevel),
    });
    // The shadow box is small, so it travels with the player.
    this.sun!.position.add(this.player.position);
    this.sun!.target.position.copy(this.player.position);
    const isWet = this.weather.weather === 'rain' || this.weather.weather === 'storm' ? 1.0 : 0.0;
    if (this.forest) {
      this.forest.materials.windUniforms.uTime.value = this.elapsed;
      this.forest.materials.windUniforms.uStrength.value = this.weather.windStrength;
      this.forest.materials.windUniforms.uPush.value.set(
        this.player.position.x,
        this.player.position.y - 1.7,
        this.player.position.z,
        1.4,
      );
      this.forest.materials.setWetness(isWet);
    }
    this.trees.update(dt, this.forest?.harvestableTrees ?? []);
    this.campfire.update(dt, this.elapsed, this.player.position);
    this.building.update(dt, this.elapsed, this.player.position);
    this.building.updateGhost(this.player.position, this.player.yaw);
    this.camps?.update(this.player.position);
    this.makeFootstepNoise(dt);

    const fires = [this.campfire, ...this.building.fires].filter((f) => f.lit);
    const night = this.weather.timeOfDay < 6 || this.weather.timeOfDay > 19.5;
    this.cannibalDirector.update(
      dt,
      this.player.position,
      night,
      fires.map((f) => f.position),
      (dmg) => this.survival.applyDamage(dmg, false),
      !this.survival.state.dead,
    );
    this.enemies?.update(dt, this.player.position);
    this.combat?.update(dt);
<<<<<<< HEAD
    this.terrainBuilder?.update(dt, isWet, this.elapsed);
=======
    this.terrainBuilder?.update(dt, isWet ? 1.0 : 0.0, this.elapsed);
>>>>>>> kallara-integration
    this.water?.update(dt, this.elapsed, this.weather.weather);
    this.sky?.update(dt, this.weather.timeOfDay, this.weather.weather);
    this.hud?.updateStats(
      this.survival.state.health,
      this.survival.state.hunger ?? 50,
      this.survival.state.thirst ?? 50,
      this.player.stamina,
    );
    this.noticeTimer = Math.max(0, this.noticeTimer - dt);
    this.autosaveTimer += dt;
    if (this.autosaveTimer > 20 && !this.survival.state.dead) this.saveProgress();
    const threat = this.cannibalDirector.threat;

    const terrain = sampleIslandTerrain(this.player.position.x, this.player.position.z);
    const warmthBonus = Math.max(
      this.campfire.getWarmthBonus(this.player.position),
      ...this.building.fires.map((f) => (f.lit ? Math.max(0, 1 - f.position.distanceTo(this.player!.position) / 6) : 0)),
    );
    const nearShelter = this.building.completedShelters.some(
      (s) => Math.hypot(s.state.position[0] - this.player!.position.x, s.state.position[2] - this.player!.position.z) < 3,
    );
    this.survival.update({
      dt,
      timeOfDay: this.weather.timeOfDay,
      weather: this.weather.weather,
      biome: terrain.biome,
      inCave,
      campfireWarmth: warmthBonus,
      nearShelter,
      nearEnemy: threat === 'chase' || threat === 'attack',
      sprinting: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    });

    // Update dynamic lighting based on time of day and weather
    this.updateDynamicLighting(dt);

    // Update post-processing based on environment
    this.postProcessing?.update(dt, this.weather.weather, this.weather.timeOfDay);

    // Update volumetric fog and god rays
    // TODO: Re-enable after fixing ShaderPass integration
    // this.volumetricFog?.update(dt, this.weather.weather, this.weather.timeOfDay, this.sun!.position, this.camera!);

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
        enemyState: threat,
        construction: this.describeSite(),
        notice: this.noticeTimer > 0 ? this.notice : '',
        warnings,
        dead: s.dead,
        benchmark: this.perf.getSnapshot(this.renderer, this.physics.lastStepMs, this.cannibalDirector.lastUpdateMs),
      });
      this.hud?.updateStats(
        Math.round(s.hunger),
        Math.round(s.thirst),
        Math.round(s.health),
        Math.round(this.player.stamina),
      );
    }
  }

  private computePrompt(): string {
<<<<<<< HEAD
    if (!this.player || !this.trees || !this.campfire || !this.building || !this.gathering || !this.camera) return '';
=======
    if (!this.player || !this.forest || !this.trees || !this.campfire || !this.building || !this.gathering || !this.camera) return '';
>>>>>>> kallara-integration
    if (this.survival.state.dead) return 'You were overpowered · [Enter] Wake on the beach';
    if (this.building.placing) {
      const name = recipeFor(this.building.placing).name;
      const state = this.building.placementValid ? `[LMB] Place ${name}` : this.building.placementReason;
      return `${state} · [R] Rotate · [B] Cancel`;
    }
    const pos = this.player.position;
    const atFeet = this.gathering.nearest(pos, AT_FEET);
    if (atFeet) return `[E] Pick up ${KALLARA_ITEM_REGISTRY[atFeet.itemId]?.name ?? atFeet.itemId}`;
    const unfinished = this.building.nearest(pos, true, this.player.yaw);
    if (unfinished && nextMaterial(unfinished.state, this.inventory)) {
      const item = nextMaterial(unfinished.state, this.inventory)!;
      return `[E] Add ${KALLARA_ITEM_REGISTRY[item].name} · [X] Remove blueprint`;
    }
    const loose = this.gathering.nearest(pos);
    if (loose) return `[E] Pick up ${KALLARA_ITEM_REGISTRY[loose.itemId]?.name ?? loose.itemId}`;
    if (unfinished) {
      const need = materialLines(unfinished.state).filter((l) => l.remaining > 0)
        .map((l) => `${l.remaining} × ${KALLARA_ITEM_REGISTRY[l.item].name}`).join(', ');
      return `You need ${need} · [X] Remove blueprint`;
    }
    const site = this.building.nearest(pos, false, this.player.yaw);
    if (site?.state.type === 'temporary_shelter') return '[E] Rest for two hours · [X] Dismantle';
    if (site?.state.type === 'campfire') return `[E] ${site.state.lit ? 'Extinguish' : 'Light'} Campfire · [X] Dismantle`;
    if (site?.state.type === 'log_holder') return `[E] Store log · [F] Take log (${site.state.stored}/${LOG_HOLDER_CAPACITY}) · [X] Dismantle`;
    if (site) return '[X] Dismantle';
    if (pos.distanceTo(this.campfire.position) < 2.8) {
      return this.campfire.lit ? '[E] Extinguish Campfire' : '[E] Light Campfire';
    }
<<<<<<< HEAD
    const targetTree = this.trees.getTargetTree(this.camera, this.forest?.harvestableTrees ?? []);
=======
    const targetTree = this.trees.getTargetTree(this.camera, this.forest.harvestableTrees);
>>>>>>> kallara-integration
    if (targetTree) return `[LMB] Chop Tree (${targetTree.health}/${targetTree.maxHealth})`;

    return '';
  }

  /** Required, added and remaining materials for the structure within reach. */
  private describeSite(): string {
    const site = this.player && this.building?.nearest(this.player.position, false, this.player.yaw);
    if (!site) return '';
    const { name } = recipeFor(site.state.type);
    if (isComplete(site.state)) return `${name} · complete`;
    const lines = materialLines(site.state).map(
      (l) => `${KALLARA_ITEM_REGISTRY[l.item].name}: ${l.contributed}/${l.required} added · ${l.remaining} left · ${this.inventory.getCount(l.item)} carried`,
    );
    return [`${name} · ${Math.round(progress(site.state) * 100)}%`, ...lines].join('\n');
  }

  private say(text: string): void {
    this.notice = text;
    this.noticeTimer = 3;
  }

  private noise(radius: number): void {
    if (this.player) this.cannibalDirector?.notifySound(this.player.position, radius);
  }

  private makeFootstepNoise(dt: number): void {
    this.noiseTimer -= dt;
    const state = this.player!.locomotion.state;
    if (this.noiseTimer > 0 || state === 'idle') return;
    this.noiseTimer = 0.5;
    this.noise(state === 'sprint' ? 18 : state === 'landing' ? 12 : 7);
  }

  private wake(): void {
    if (!this.player || !this.survival.state.dead) return;
    this.survival.respawn();
    this.player.position.set(...KALLARA_CONFIG.defaultSpawn);
    this.player.stamina = 100;
    this.cannibalDirector?.calm();
    this.saveProgress();
  }

  saveProgress(): boolean {
    this.autosaveTimer = 0;
    if (this.player && this.weather && this.building && this.gathering) {
      const data = this.saveManager.data;
      data.player.position = [this.player.position.x, this.player.position.y, this.player.position.z];
      data.player.rotation = [this.player.yaw, this.player.pitch];
      data.survival = { ...this.survival.state, stamina: this.player.stamina };
      data.inventory.items = this.inventory.toRecord();
      data.world.timeOfDay = this.weather.timeOfDay;
      data.world.weather = this.weather.weather;
      data.gatheredResources = [...this.gathering.collected];
      data.environmentalChanges.builtStructures = this.building.serialize();
      data.environmentalChanges.looseItems = this.gathering.droppedRecords();
      const felled = new Set(data.environmentalChanges.felledTrees);
      for (const t of this.forest?.harvestableTrees ?? []) if (t.felled) felled.add(t.id);
      data.environmentalChanges.felledTrees = [...felled];
      for (const a of this.cannibalDirector?.agents ?? []) {
        if (a.brain.state === 'dead') data.story.flags[`dead:${a.id}`] = true;
      }
    }
    return this.saveManager.save();
  }

  exit(): void {
    this.saveProgress();
    this.dispose();
    this.onExit?.();
  }

  private updateDynamicLighting(_dt: number): void {
    if (!this.sun || !this.ambient || !this.hemi) return;

    const time = this.weather?.timeOfDay ?? 12;
    const weather = this.weather?.weather ?? 'clear';

    // Sun position follows time-of-day (rises at 6am, peaks at 12pm, sets at 6pm)
    const elevation = Math.sin((time - 6) / 12 * Math.PI) * Math.PI / 2;
    const azimuth = (time / 24) * Math.PI * 2;
    const sunRadius = 100;

    this.sun.position.set(
      Math.cos(azimuth) * Math.cos(elevation) * sunRadius,
      Math.sin(elevation) * sunRadius,
      Math.sin(azimuth) * Math.cos(elevation) * sunRadius,
    );
    this.sun.target.position.copy(this.camera?.position ?? new Vector3(0, 0, 0));

    // Sun intensity and color vary with elevation
    const elevationFactor = Math.max(0.1, Math.sin(elevation));

    let baseIntensity = 1.3;
    if (weather === 'storm') baseIntensity *= 0.4;
    else if (weather === 'rain') baseIntensity *= 0.7;
    else if (weather === 'fog') baseIntensity *= 0.85;

    this.sun.intensity = elevationFactor * baseIntensity;

    // Sun color: orange at low angles, white at noon
    const hue = 0.1; // Yellow hue
    const saturation = 0.5 + (1 - elevationFactor) * 0.5; // More saturated (orange) at low angles
    this.sun.color.setHSL(hue, saturation, 0.5);

    // Shadow map quality varies with sun angle
    const shadowQuality = elevationFactor < 0.3 ? 4096 : 2048;
    if (this.sun.shadow.mapSize.x !== shadowQuality) {
      this.sun.shadow.mapSize.set(shadowQuality, shadowQuality);
      this.sun.shadow.camera.updateProjectionMatrix();
    }

    // Ambient light responds to time of day
    let ambientColor = 0x3a4b5c;
    let ambientIntensity = 0.35;

    if (time >= 5 && time < 7) {
      // Dawn: warm orange
      ambientColor = 0xff8844;
      ambientIntensity = 0.5;
    } else if (time >= 7 && time < 12) {
      // Morning: bright white
      ambientColor = 0xccddff;
      ambientIntensity = 0.5;
    } else if (time >= 12 && time < 17) {
      // Afternoon: slightly warm white
      ambientColor = 0xeedd99;
      ambientIntensity = 0.4;
    } else if (time >= 17 && time < 19) {
      // Dusk: warm orange
      ambientColor = 0xff7744;
      ambientIntensity = 0.5;
    } else {
      // Night: cool blue
      ambientColor = 0x0d1f3c;
      ambientIntensity = 0.15;
    }

    // Weather adjusts ambient intensity
    if (weather === 'storm') ambientIntensity *= 0.6;
    else if (weather === 'rain') ambientIntensity *= 0.8;
    else if (weather === 'fog') ambientIntensity *= 0.9;

    this.ambient.color.setHex(ambientColor);
    this.ambient.intensity = ambientIntensity;
  }

  dispose(): void {
    this.audio?.dispose();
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
    // TreeInteractionSystem has no dispose method
    this.campfire?.dispose();
    this.building?.dispose();
    this.gathering?.dispose();
    this.buildingBook?.dispose();
    this.cannibalDirector?.dispose();
    this.camps?.dispose();
    this.enemies?.dispose();
    this.combat?.dispose();
    this.terrainTextures?.dispose();
    this.terrainBuilder?.dispose();
    this.water?.dispose();
    this.sky?.dispose();
    this.postProcessing?.dispose();
    this.volumetricFog?.dispose();
    this.pbrMaterials?.dispose();
    this.hud?.dispose();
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
    this.postProcessing?.setSize(window.innerWidth, window.innerHeight);
  };

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyB' && !e.repeat) {
      this.building?.cancelPlacement();
      this.keys.clear();
      this.buildingBook?.toggle();
      return;
    }
    if (this.buildingBook?.isOpen) return;
    this.keys.add(e.code);
    if (e.code === 'KeyR') {
      this.building?.rotate(e.shiftKey ? -1 : 1);
    } else if (e.repeat) {
      return;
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
    } else if (e.code === 'KeyF') {
      this.handleTake();
    } else if (e.code === 'KeyX') {
      this.handleDemolish();
    } else if (e.code === 'Enter') {
      this.wake();
    }
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (e.deltaY) this.building?.rotate(Math.sign(e.deltaY));
  };

  private readonly onPageHide = () => {
    this.saveProgress();
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  dropInventoryItem(id: string): boolean {
    if (!this.player || !this.gathering || !this.inventory.removeItem(id, 1)) return false;
    const dx = -Math.sin(this.player.yaw) * 1.4;
    const dz = -Math.cos(this.player.yaw) * 1.4;
    this.gathering.drop(id, this.player.position.x + dx, this.player.position.z + dz);
    this.saveProgress();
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
    if (!this.player || !this.campfire || !this.building || !this.gathering || this.survival.state.dead) return;
    const pos = this.player.position;

    // Something right at the player's feet is picked up before anything is built.
    const atFeet = this.gathering.nearest(pos, AT_FEET);
    if (atFeet && this.inventory.addItem(atFeet.itemId, 1)) {
      this.gathering.take(atFeet);
      this.saveProgress();
      return;
    }

    const unfinished = this.building.nearest(pos, true, this.player.yaw);
    if (unfinished && this.building.contribute(unfinished, this.inventory)) {
      if (isComplete(unfinished.state)) this.say(`${recipeFor(unfinished.state.type).name} finished`);
      this.noise(14);
      this.saveProgress();
      return;
    }

    const loose = this.gathering.nearest(pos);
    if (loose) {
      if (this.inventory.addItem(loose.itemId, 1)) {
        this.gathering.take(loose);
        this.saveProgress();
      } else {
        this.say('Your pack cannot take any more of that');
      }
      return;
    }

    if (unfinished) {
      this.say('You do not carry any of the materials it still needs');
      return;
    }

    const site = this.building.nearest(pos, false, this.player.yaw);
    if (site?.state.type === 'temporary_shelter') {
      if (this.cannibalDirector?.threat === 'chase' || this.cannibalDirector?.threat === 'attack') {
        this.say('You cannot rest while you are hunted');
        return;
      }
      this.survival.rest(2);
      if (this.weather) this.weather.timeOfDay = (this.weather.timeOfDay + 2) % 24;
      this.say('You rest for two hours');
      this.saveProgress();
    } else if (site?.state.type === 'campfire') {
      this.building.toggleFire(site);
      this.saveProgress();
    } else if (site?.state.type === 'log_holder') {
      if (!this.building.storeLog(site, this.inventory)) this.say('No log to store, or the holder is full');
      this.saveProgress();
    } else if (pos.distanceTo(this.campfire.position) < 2.8) {
      this.campfire.toggle();
    }
  }

  private handleTake(): void {
    const site = this.player && this.building?.nearest(this.player.position, false, this.player.yaw);
    if (site && this.building!.takeLog(site, this.inventory)) this.saveProgress();
  }

  private handleDemolish(): void {
    if (!this.player || !this.building || !this.gathering) return;
    const site = this.building.nearest(this.player.position, false, this.player.yaw);
    if (!site) return;
    // Finished work is only torn down on a second press.
    if (isComplete(site.state) && !(this.demolishArmed?.site === site && this.elapsed < this.demolishArmed.until)) {
      this.demolishArmed = { site, until: this.elapsed + 3 };
      this.say('Press [X] again to dismantle it');
      return;
    }
    const refund = this.building.remove(site);
    for (const [item, qty] of Object.entries(refund)) {
      for (let i = 0; i < qty; i++) this.gathering.drop(item, site.state.position[0], site.state.position[2]);
    }
    this.demolishArmed = null;
    this.saveProgress();
  }

  private readonly onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
      return;
    }

    if (this.survival.state.dead) return;
    if (this.building?.placing) {
      if (this.building.place()) {
        this.noise(10);
        this.saveProgress();
      } else {
        this.say(this.building.placementReason);
      }
      return;
    }

<<<<<<< HEAD
    if (this.player?.triggerSwing() && this.camera && this.trees) {
=======
    if (this.player?.triggerSwing() && this.camera && this.forest && this.trees) {
>>>>>>> kallara-integration
      const enemy = this.cannibalDirector?.agentInFront(this.player.position, this.player.yaw);
      if (enemy) {
        this.cannibalDirector!.damageAgent(enemy.id, 34, this.player.position);
        return;
      }
<<<<<<< HEAD
      const target = this.trees.getTargetTree(this.camera, this.forest?.harvestableTrees ?? []);
=======
      const target = this.trees.getTargetTree(this.camera, this.forest.harvestableTrees);
>>>>>>> kallara-integration
      if (target) {
        this.trees.strikeTree(target);
        this.noise(26);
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
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('pagehide', this.onPageHide);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pagehide', this.onPageHide);
  }
}
