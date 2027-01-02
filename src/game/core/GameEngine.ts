import { CITY_MODEL_SCALE, worldY } from '../world/scale.ts';
import { parseSettings, pixelRatioFor, SETTINGS_STORAGE_KEY, type EntrySettings } from '../entry/settings';
import { buildNorthQuarter } from '../world/NorthQuarter.ts';
import { drawByKinds } from '../world/firstPicture';
import { PictureQueue } from './PictureQueue';
import { buildDistricts, LANDMARKS } from '../world/Districts.ts';
import { createLooks, on as looksOn, type Looks } from '../render/looks.js';
import { SkyLight } from '../render/SkyLight.ts';
import { clearTownStreets, parkedCars, RoadLights } from '../world/Roads.ts';
import { boardsAtNight } from '../world/city/Boards.ts';
import { facadesAtNight } from '../world/city/Facade.ts';
import { WorldStreamer } from '../world/WorldStreamer.ts';
import { Color,
  AmbientLight,
  Camera,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  Plane,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
 type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getExhibitByPinId } from '../../data/kairoRegistry';
import {
  CONTRIBUTOR_PLOTS,
  HOUSE_ACCENT_HEX,
  HOUSE_STYLE_LABELS,
  getContributionsForContributor,
  getContributorForPlot,
  isSafeHttpUrl,
  validateContributorRegistry,
  type HouseAccent,
  type HouseStyle,
} from '../../data/contributorRegistry';
import { CameraManager } from '../camera/CameraManager';
import { CharacterController, type InputState } from '../characters/CharacterController';
import { AudioManager } from '../audio/AudioManager';
import { moveToSpawn } from './travelTransition';
import { EventBus } from './EventBus';
import { GameClock } from './GameClock';
import { GameState } from './GameState';
import type { CharacterGender, DistrictDef, GameMode, MarkerAnchor, PinData, WorldData } from './types';
import { EconomyManager } from '../economy/EconomyManager';
import { TOWN_PLOTS, TownshipManager } from '../economy/TownshipManager';
import { buildContributorIsland } from '../islands/ContributorIsland';
import { getIslandConfig } from '../islands/IslandRegistry';
import { islandAt, islandPlace, planRoute, type MapPlace } from '../map/mapModel';
import { WorldMap } from '../map/WorldMap';
import { MissionManager } from '../missions/MissionManager';
import { DeliveryManager } from '../economy/DeliveryManager';
import { RampDuty, RAMP_JOBS } from '../economy/RampDuty';
import { FreightDuty } from '../economy/FreightDuty';
import { FreightTracker } from '../ui/FreightTracker';
import { PortDressing } from '../transport/PortDressing';
import { ImportedDressing } from '../world/ImportedDressing';
import { DeliveryBeacon } from '../world/DeliveryBeacon';
import { DeliveryTracker } from '../ui/DeliveryTracker';
import { NavigationManager } from '../navigation/NavigationManager';
import { setSurfaceBase } from '../world/PbrSurface.ts';

import { RouteGuide } from '../navigation/RouteGuide';
import { NPCManager } from '../npcs/NPCManager';
import { createCardFocus } from './cardFocus';
import type { NPCController } from '../npcs/NPCController';
import type { VehicleSample } from '../npcs/NPCBehaviourManager';
import { colliderBoxes, PhysicsWorld } from '../physics/PhysicsWorld';
import { SaveManager } from '../save/SaveManager';
import { contextAction } from './contextAction';
import { RideManager } from '../transport/RideManager';
import { Airfield, airSpotAt } from '../transport/Airfield';
import { Railway } from '../transport/Railway';
import { flightHazards } from '../transport/metro/MetroLine';
import { MetroSound } from '../transport/metro/MetroSound';
import { MetroHUD } from '../ui/MetroHUD';
import { Crowd } from '../crowd/Crowd';
import { meadow, skyDome } from '../world/Nature';
import { Sea } from '../world/look/Sea';
import { relayGround, updateGround } from '../world/look/Ground';
import { CabHUD } from '../ui/CabHUD';
import { CockpitHUD } from '../ui/CockpitHUD';
import { TrainCab } from '../vehicles/interior/TrainCab';
import { CENTRE } from '../../data/metroPlan';
import { stamina } from '../characters/locomotion';
import { Minimap } from '../ui/Minimap';
import { TouchHUD } from '../ui/TouchHUD';
import { stickVector } from '../ui/touchInput';
import { AirsideWatch } from '../transport/airside';
import { buildCrowdGrid } from '../crowd/grid';
import { Scenery } from '../world/Scenery';
import { SignalClient } from '../traffic/SignalClient';
import { PolicePriority } from '../traffic/PolicePriority';
import { CROSSINGS, SignalLights } from '../traffic/SignalLights';
import { JUNCTIONS } from '../traffic/junctions';
import { MODES, waitsAtKerb } from '../traffic/signals';
import { CROSSERS, PASSENGERS } from '../npcs/Passengers';
import { CHECK_IN, GATE, ISLAND_BOARD, STANDS, TERMINAL } from '../../data/airportPlan';
import { indoors } from '../airport/AirportScene.ts';
import { AirportDoors } from '../airport/entranceDoors.ts';
import { Ferry } from '../transport/Ferry';
import { Boats } from '../transport/boats/Boats.ts';
import { ferryRoute, TransportManager } from '../transport/TransportManager';
import { GameHUD } from '../ui/GameHUD';
import { footprintOf, TrafficManager, VEHICLES } from '../vehicles/TrafficManager';
import { DriverView } from '../vehicles/interior/DriverView';
import { isAboveGround, isOnRaisedGround, terrainHeight } from '../world/terrain';
import { VehicleController } from '../vehicles/VehicleController';
import { AIR_WING, HANGAR, HELIPORT, RAMP_FLEET } from '../../data/airportFleet.ts';
import { VIEW_NAMES } from '../camera/CraftCamera.ts';
import { CAB_FARE, QuickRide } from '../transport/QuickRide.ts';
import { fade, VehiclePanel } from '../ui/VehiclePanel.ts';
import { shopAt } from '../../data/airportShops.ts';
import { buy } from '../economy/Shops.ts';
import { AtcRadio, callsign, FREQUENCY } from '../transport/AtcRadio.ts';
import { LIFT, MOVER, SHUTTLE_STOPS, TAXI_RANK } from '../../data/airportPlan';
import { Fleet, type Action } from '../vehicles/Fleet.ts';
import { FleetScene } from '../vehicles/FleetScene.ts';
import { Airspace, groundAt, type Block } from '../vehicles/flight/airspace.ts';
import { TAXI_POWER } from '../vehicles/flight/AircraftController.ts';
import { HANDS_OFF, type Controls } from '../vehicles/flight/pilot.ts';
import { EnvironmentManager } from '../world/EnvironmentManager';
import { batchStaticCityMeshes } from '../world/StaticMeshBatcher';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The keys that work a train's controls. */
const DESK_KEYS = new Set(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'Space', 'KeyT', 'KeyQ', 'KeyC', 'KeyG']);
/** And those that work only a metro train's. */
const METRO_KEYS = new Set(['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', 'KeyE', 'KeyF', 'KeyR', 'KeyH', 'KeyN']);

/** The metro's viaducts this near, in metres, are in the first picture; the others follow it. */
const METRO_AT_ONCE = 150;
const GREETINGS = ['Morning!', 'Lovely day for it.', 'Trains are on time, for once.', 'Seen the view from the metro?', 'Busy shift today.', 'Mind how you go.', 'The island line is worth a ride.', 'Hello there!'];

export async function startGame(canvas: HTMLCanvasElement, data: WorldData, baseUrl = '/Kairo') {
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = new SaveManager();
  // Chosen on the title menu before there was a game to apply them to.
  try {
    const chosen = parseSettings(localStorage.getItem(SETTINGS_STORAGE_KEY));
    if (Object.keys(chosen).length) save.update(chosen);
    localStorage.removeItem(SETTINGS_STORAGE_KEY);
  } catch { /* Settings are optional; the saved ones stay. */ }

  // Ask for everything first play needs before building the world, which holds the main thread
  // for a while: the downloads run meanwhile. CharacterController can move with
  // NavigationManager until Rapier becomes available and is attached below.
  const island = getIslandConfig(save.data.islandId);
  const loader = new GLTFLoader();
  const cleanBase = baseUrl.replace(/\/$/, '');
  setSurfaceBase(cleanBase);
  const bootSpan = document.querySelector('#world-boot span');
  const setBootPhase = (phase: string) => {
    if (bootSpan) bootSpan.textContent = phase;
    document.dispatchEvent(new CustomEvent('kairo:loading', { detail: { phase } }));
  };
  const markerAnchors: MarkerAnchor[] = [];
  const urlParams = new URLSearchParams(location.search);
  const requestedNpcs = Math.max(1, Math.min(75, Number(urlParams.get('npcs') || (coarse ? 5 : 8))));
  // A profile avatar is an identity choice; update only that field in the existing game save.
  try {
    const profile = JSON.parse(localStorage.getItem('kairo_profile_v1') || 'null');
    if (profile?.gender === 'male' || profile?.gender === 'female') {
      if (profile.gender !== save.data.character) save.update({ character: profile.gender });
    }
  } catch { /* A malformed local profile must never block loading the game save. */ }
  const charCtrl = new CharacterController(baseUrl);
  setBootPhase('Preparing your explorer…');
  const characterReady = charCtrl.init(save.data.character, save.data.position, save.data.yaw, save.data.partnerPosition, save.data.partnerYaw);
  characterReady.catch(() => {}); // handled where it is awaited, below

  setBootPhase('Loading the coastal township…');
  // The north quarter's kit downloads beside the city, not after it.
  const kitLoad = loader.loadAsync(cleanBase + '/models/district_architecture.glb');
  kitLoad.catch(() => {}); // handled where it is awaited, below
  const islandLoads = island.models.map(async (file, i) => {
    setBootPhase('Loading ' + file.replace('.glb', '') + ' (' + (i + 1) + '/' + island.models.length + ')…');
    const gltf = await loader.loadAsync(cleanBase + '/models/' + file, (progress) => {
      if (!progress.lengthComputable || progress.total <= 0) return;
      document.dispatchEvent(new CustomEvent('kairo:progress', {
        detail: {
          file,
          loaded: progress.loaded,
          total: progress.total,
          percent: progress.loaded / progress.total,
        },
      }));
    });
    const root = gltf.scene;
    root.scale.setScalar(CITY_MODEL_SCALE);
    root.position.y = worldY(0);
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.name.startsWith('MARKER_')) {
        const pinId = obj.name.slice('MARKER_'.length);
        const pos = new Vector3();
        obj.getWorldPosition(pos);
        markerAnchors.push({ pinId, position: pos });
      }
    });
    return root;
  });
  for (const load of islandLoads) load.catch(() => {}); // handled where they are awaited, below

  const bus = new EventBus();
  const clock = new GameClock(save.data.timeOfDay);
  const gameState = new GameState(save, bus);
  const audio = new AudioManager(save.data.muted, (muted) => save.update({ muted }));
  const economy = new EconomyManager(gameState, bus);
  const township = new TownshipManager(gameState, save, bus);
  const missions = new MissionManager(save, gameState, bus);
  const deliveries = new DeliveryManager(save, bus);
  const ramp = new RampDuty(save, bus);
  const transport = new TransportManager();
  const rides = new RideManager();
  const railway = new Railway(matchMedia('(pointer: coarse)').matches);
  const metro = railway.metro;
  metro.sound = new MetroSound(audio);
  const metroHud = new MetroHUD();
  const freight = new FreightDuty(save, bus, railway.sim);
  const portDressing = new PortDressing();
  const cabHud = new CabHUD(matchMedia('(pointer: coarse)').matches);
  const cockpit = coarse ? new CockpitHUD({
    press: (code) => workDesk(code),
    handle: (notch) => railway.cab?.handle(notch),
    command: (name) => {
      if (name === 'menu') touchHud?.open(true);
      else if (name === 'inventory') { touchHud?.open(true); hud.togglePanel(true); }
      else if (name === 'map') worldMap.open();
      else {
        const { cab } = railway;
        if (cab) bus.emit('toast', { message: `Control: ${cab.target.name} in ${Math.round(cab.distance)} m, signal ${cab.aspect === 'red' ? 'at red' : 'clear'}.` });
      }
    },
  }) : null;
  const crowd = new Crowd();
  const airside = new AirsideWatch();
  let wasInHall = false;
  const aboard = () => rides.active || boats.riding || airfield.flying || railway.riding || fleet.aboard || airfield.life.lift.riding || airfield.life.mover.riding;
  const ferryBoat = new Ferry();
  const airfield = new Airfield(coarse);
  const signals = new SignalClient();
  const scenery = new Scenery();
  const signalLights = new SignalLights();
  const roadLights = new RoadLights();
  const police = new PolicePriority(signalLights, signals);
  let ferryDestination: 'main_city' | 'contributor_island' = 'contributor_island';
  ferryBoat.moor(save.data.islandId === 'contributor_island' ? 'contributor_island' : 'main_city'); // it waits wherever the player is
  airfield.moor(save.data.islandId === 'contributor_island' ? 'contributor_island' : 'main_city');
  airfield.restoreFreight(save.data.freight);
  const nav = new NavigationManager();
  const physWorld = new PhysicsWorld();
  const airportDoors = new AirportDoors();
  airfield.group.add(airportDoors.group);
  airportDoors.system.restore(save.data.doors);
  const camMgr = new CameraManager();
  const npcMgr = new NPCManager();
  const trafficMgr = new TrafficManager();
  // A creeping driver stops for townspeople and residents; the player has a stop of their own.
  trafficMgr.someoneOnFoot = (test) => crowd.some(test) || npcMgr.getAll().some((n) => test(n.position.x, n.position.z));
  const vehicleCtrl = new VehicleController(bus);
  // The aircraft and helicopters that can be boarded.
  const airspace = new Airspace();
  const fleet: Fleet = new Fleet(airfield.runway, airspace, {
    say: (message) => bus.emit('toast', { message }),
    fade,
    route: (from, to) => {
      // Round the craft's own body, not through it.
      const body = fleet.solids().filter((h) => h.y0 < 2.1 && h.halfLength > 0.5 && Math.hypot(h.x - from.x, h.z - from.z) < 60).map((h) => {
        const [sin, cos] = [Math.abs(Math.sin(h.yaw)), Math.abs(Math.cos(h.yaw))];
        const [rx, rz] = [cos * h.halfWidth + sin * h.halfLength, sin * h.halfWidth + cos * h.halfLength];
        return { minX: h.x - rx, maxX: h.x + rx, minZ: h.z - rz, maxZ: h.z + rz };
      });
      return nav.findPath(new Vector3(from.x, from.y, from.z), new Vector3(to.x, 0.16, to.z), body).map((p) => ({ x: p.x, y: from.y, z: p.z }));
    },
    footing: (at) => !nav.isPointBlocked(...nav.snapToWalkable(at.x, at.z)),
    alight: (at, yaw) => {
      const [x, z] = nav.snapToWalkable(at.x, at.z);
      charCtrl.alight(new Vector3(x, at.y, z));
      charCtrl.yaw = yaw;
    },
  });
  const ownSolids = airspace.others;
  airspace.others = (self) => [...ownSolids(self), ...airfield.hulls(), ...trafficMgr.cars.filter((c) => c.airside).map((c) => ({ ...footprintOf(c), y0: 0, y1: 1.8 }))];
  const fleetScene = new FleetScene(fleet, loader, cleanBase, coarse);
  const vehiclePanel = new VehiclePanel((action) => chooseVehicle(action));
  /** An airport vehicle the player has chosen to get into and is walking to. */
  let boardingCar: { car: (typeof trafficMgr.cars)[number]; drive: boolean; left: number } | null = null;

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatioFor(save.data.quality, devicePixelRatio, coarse));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // the first picture does without shadows
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new Scene();
  const hemi = new HemisphereLight(0xf6efe4, 0xc4b39e, 1.38);
  const ambient = new AmbientLight(0xffffff, 0.14);
  const fill = new DirectionalLight(0xb9cce8, 0.48);
  fill.position.set(-20, 14, -16);

  const sun = new DirectionalLight(0xffe6c4, 2.35);
  sun.position.set(36, 52, 28);
  sun.castShadow = true;
  const sres = coarse ? 1024 : 2048;
  sun.shadow.mapSize.set(sres, sres);
  sun.shadow.camera.left = -50;
  sun.shadow.camera.right = 50;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -50;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 180;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  scene.add(hemi, ambient, fill, sun, sun.target);
  const driverView = new DriverView(scene, camMgr);
  const envMgr = new EnvironmentManager(scene, sun, hemi, ambient);
  // The sky as light: sky-coloured fill on upward faces, and softer sun shadows at the edges.
  const skyLight = new SkyLight(renderer, scene);
  scene.environmentIntensity = 0.12;
  sun.shadow.radius = 3;
  envMgr.setWeather(save.data.weather);
  const hud = new GameHUD(bus, gameState, clock, envMgr, economy, missions, audio, township, deliveries);
  const deliveryTracker = new DeliveryTracker(document.getElementById('world'), () => deliveries.cancel(), coarse);
  const freightTracker = new FreightTracker(document.getElementById('world'));
  scene.add(portDressing.group);
  const deliveryBeacon = new DeliveryBeacon();
  scene.add(deliveryBeacon.group);

  const sea = new Sea();
  scene.add(sea.mesh);
  const boats = new Boats((x, z, time) => sea.heightAt(x, z, time));
  scene.add(boats.group);
  // Clouds and grass move on the graphics card from their own clocks.
  const seaTime = { value: 0 };
  const sky = skyDome();
  scene.add(sky);
  scene.add(meadow(seaTime));

  // Point-and-click destination ring
  const ringGeo = new RingGeometry(0.36, 0.56, 24);
  const ringMat = new MeshBasicMaterial({ color: 0xc4452f, transparent: true, opacity: 0.0 });
  const destRing = new Mesh(ringGeo, ringMat);
  destRing.rotation.x = -Math.PI / 2;
  destRing.position.y = 0.19;
  scene.add(destRing);
  let ringAlpha = 0;
  const routeGuide = new RouteGuide();
  scene.add(routeGuide.group);

  const loadedRoots: Group[] = [];
  const islandRoots = await Promise.all(islandLoads);
  for (const root of islandRoots) {
    scene.add(root);
    loadedRoots.push(root);
  }

  // The new quarter north of the city. If its model fails to load, the city still plays.
  let quarter: ReturnType<typeof buildNorthQuarter> | null = null;
  try {
    const kit = (await kitLoad).scene;
    quarter = buildNorthQuarter(scene, kit);
  } catch (error) {
    console.warn('KAIRO: the north quarter could not be loaded', error);
  }
  clearTownStreets(loadedRoots);
  const districtsBuilt = buildDistricts(scene, { x: save.data.position[0], z: save.data.position[2] });
  const quarterCollision = [...(quarter?.collisionRoots ?? []), ...districtsBuilt.collisionRoots];
  for (const l of LANDMARKS) markerAnchors.push({ pinId: l.id, position: new Vector3(l.x, 0.16, l.z) });
  // The follow camera tests the buildings themselves: their collision boxes stop at head height.
  const cameraColliders: Object3D[] = [
    ...loadedRoots, ...(quarter?.cameraRoots ?? []), ...districtsBuilt.cameraRoots, ...airfield.airport.cameraRoots,
  ];

  const contribIsland = buildContributorIsland(scene);
  contribIsland.updateHouseStyle(
    save.data.contributorHouseCustom.style,
    save.data.contributorHouseCustom.accent,
  );
  for (const tp of TOWN_PLOTS) {
    const st = township.getPlotState(tp.id);
    contribIsland.updateTownPlot(tp.id, st.buildingId);
  }
  // Replaced as a set each time, so a removed building leaves no collider behind.
  const rebuildCollision = () => {
    const roots = contribIsland.collisionRoots();
    nav.setBuildingRoots(roots);
    physWorld.setBuildingRoots(roots);
  };
  bus.on('township:changed', () => {
    for (const tp of TOWN_PLOTS) {
      contribIsland.updateTownPlot(tp.id, township.getPlotState(tp.id).buildingId);
    }
    rebuildCollision();
    unstickPlayer();
  });

  nav.buildFromRoots([...loadedRoots, ...quarterCollision]);
  await characterReady;
  // Measured now, while the city meshes are still unbatched. District colliders are not
  // static: they come and go with their chunks.
  const staticBoxes = colliderBoxes([...loadedRoots, ...(quarter?.collisionRoots ?? [])]);
  {
    // What a pilot can fly into, measured from the buildings themselves.
    const blocks: Block[] = [];
    const box = new Box3();
    for (const root of cameraColliders) {
      root.updateWorldMatrix(true, true);
      root.traverse((o) => {
        if (!(o instanceof Mesh) || /road|ground|terrain|water|marking|land|lawn|path/i.test(o.name)) return;
        box.setFromObject(o);
        const { min, max } = box;
        if (max.y - min.y > 1 && max.x - min.x < 90 && max.z - min.z < 90) blocks.push({ minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z, y0: min.y, y1: max.y });
      });
    }
    for (const b of colliderBoxes(contribIsland.collisionRoots())) blocks.push({ minX: b.x - b.hx, maxX: b.x + b.hx, minZ: b.z - b.hz, maxZ: b.z + b.hz, y0: 0, y1: b.y + b.hy });
    for (const s of districtsBuilt.solids) blocks.push({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, y0: 0, y1: s.height });
    blocks.push({ minX: TERMINAL.minX, maxX: TERMINAL.maxX, minZ: TERMINAL.minZ, maxZ: TERMINAL.maxZ, y0: 0, y1: 13 });
    for (const x of AIR_WING.hangars) blocks.push({ minX: x - HANGAR.width / 2, maxX: x + HANGAR.width / 2, minZ: HANGAR.minZ - 1.6, maxZ: HANGAR.maxZ, y0: HANGAR.eave - 0.6, y1: HANGAR.eave + 2.8 });
    const { building: b } = HELIPORT;
    blocks.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ - 1.6, maxZ: b.maxZ, y0: b.eave - 0.6, y1: b.eave + 2.8 });
    airspace.add(blocks);
  }
  rebuildCollision();
  airspace.add(flightHazards());
  const streamer = new WorldStreamer(districtsBuilt.chunks, {
    load: (chunk) => physWorld.addChunk(chunk.key, chunk.solids),
    unload: (chunk) => physWorld.removeChunk(chunk.key),
  });
  const streamWorld = () => streamer.update(charCtrl.position.x, charCtrl.position.z, camMgr.currentMode === 'town');
  streamWorld();
  // Find static/parked vehicle colliders from city models
  const parked = parkedCars(loadedRoots);
  const vehicleSamples: VehicleSample[] = parked.map(({ id, x, z }) => ({ id, x, z, vx: 0, vz: 0 }));


  unstickPlayer(); // a saved position can now be inside a building

  // Rapier is the largest download, and walking works without it (NavigationManager keeps
  // the player out of buildings), so it loads once the first frame is on screen.
  let physicsAttached: Promise<void> | null = null;
  const attachPhysics = () => physicsAttached ??= physWorld.init().then(() => {
    physWorld.buildStatic(staticBoxes, 0.16);
    physWorld.setBuildingRoots(contribIsland.collisionRoots());
    for (const chunk of districtsBuilt.chunks) {
      if (streamer.isLoaded(chunk.key)) physWorld.addChunk(chunk.key, chunk.solids);
    }
    for (const v of parked) physWorld.syncKinematicVehicle(v.id, v.x, v.y, v.z, v.yaw);
    charCtrl.attachPhysics(physWorld);
  }).catch((error) => {
    console.error('KAIRO: physics could not be loaded; walking continues without it', error);
  });
  envMgr.registerWorldObjects(quarter ? [...loadedRoots, quarter.group] : loadedRoots);
  batchStaticCityMeshes(loadedRoots);
  relayGround(scene);
  trafficMgr.solid = (x, z, halfWidth) => nav.isPointBlocked(x, z, halfWidth) || isOnRaisedGround(x, z, halfWidth);
  trafficMgr.init(physWorld);
  for (const at of RAMP_FLEET) trafficMgr.addParked(physWorld, at);
  void trafficMgr.loadModels(loader, cleanBase); // not awaited: the placeholders drive until the models arrive
  void trafficMgr.loadParkedBikes(loader, cleanBase);
  scene.add(trafficMgr.group);
  scene.add(ferryBoat.group);
  void ferryBoat.load(loader, cleanBase);
  scene.add(airfield.group);
  scene.add(fleetScene.group);
  railway.layNear(charCtrl.position.x, charCtrl.position.z, METRO_AT_ONCE);
  scene.add(railway.group);
  scene.add(crowd.group);
  scene.add(signalLights.group);
  scene.add(roadLights.group);
  scene.add(scenery.group);
  void airfield.load(loader, cleanBase);
  const dressing = new ImportedDressing();
  scene.add(dressing.group);
  charCtrl.vehicleBoxes = () => [...(trafficPaused ? [] : trafficMgr.boxes()), ...railway.boxes()];
  charCtrl.walkway = (at, dx, dz, dt) => metro.ride.step(at, dx, dz, dt);
  scene.add(charCtrl.group);
  scene.add(npcMgr.group);

  // Restore saved mode
  const setMode = (mode: GameMode) => {
    camMgr.setMode(mode, charCtrl.position);
    if (mode === 'town' && document.pointerLockElement) document.exitPointerLock();
    document.documentElement.classList.toggle('adventure-on', mode === 'adventure');
    $('w-mode-town')?.classList.toggle('active', mode === 'town');
    $('w-mode-adv')?.classList.toggle('active', mode === 'adventure');
    save.update({ mode });
  };
  setMode(save.data.mode);

  const setCharacter = async (gender: CharacterGender) => {
    // Switching swaps places with the partner, who is not on board.
    if (aboard()) return;
    const btn = $<HTMLButtonElement>('w-char-switch');
    if (btn) btn.disabled = true;
    try {
      await charCtrl.setGender(gender);
      if (btn) btn.textContent = gender === 'male' ? 'Explorer: Male' : 'Explorer: Female';
      save.update({ character: gender });
      try {
        const storedProfile = JSON.parse(localStorage.getItem('kairo_profile_v1') || 'null');
        if (storedProfile?.version === 1 && typeof storedProfile.name === 'string') {
          localStorage.setItem('kairo_profile_v1', JSON.stringify({ ...storedProfile, gender }));
        }
      } catch { /* Profile storage must never block a gameplay avatar switch. */ }
    } finally {
      if (btn) btn.disabled = false;
    }
  };
  await setCharacter(save.data.character);

  const islandBadge = $('w-island-name');
  if (islandBadge) islandBadge.textContent = island.name;

  const districts: DistrictDef[] = [
    { id: 'engineering', name: 'Engineering', center: new Vector3(0, 1.0, 0), pillPos: new Vector3(0, 0.2, 18.6), zoom: 0.55 },
    { id: 'robotics', name: 'Robotics Yard', center: new Vector3(39, 1.0, 0), pillPos: new Vector3(39, 0.2, 18.6), zoom: 0.55 },
    { id: 'quarter', name: 'Coastal Quarter', center: new Vector3(20, 1.0, -44), pillPos: new Vector3(20, 0.2, -66), zoom: 0.4 },
    { id: 'contributor', name: 'Contributor Island', center: new Vector3(391.5, 1.0, 96.3), pillPos: new Vector3(391.5, 0.2, 108.6), zoom: 0.55 },
    { id: 'hospital', name: 'Hospital', center: new Vector3(-70, 1.0, -30), pillPos: new Vector3(-72, 0.2, -5), zoom: 0.3 },
    { id: 'station', name: 'Railway Station', center: new Vector3(14, 1.0, -102), pillPos: new Vector3(14, 0.2, -78), zoom: 0.3 },
    { id: 'airport', name: 'Airport', center: new Vector3(15, 1.0, -185), pillPos: new Vector3(15, 0.2, -250), zoom: 0.11 },
    { id: 'beach', name: 'Beach', center: new Vector3(-20, 1.0, 44), pillPos: new Vector3(-20, 0.2, 60), zoom: 0.25 },
    { id: 'port', name: 'Port & Harbour', center: new Vector3(120, 1.0, -20), pillPos: new Vector3(130, 0.2, -70), zoom: 0.3 },
  ];

  // Resize handling
  const resize = () => {
    // Zooming or moving to another display changes devicePixelRatio without changing the canvas's CSS size.
    renderer.setPixelRatio(pixelRatioFor(save.data.quality, devicePixelRatio, coarse));
    renderer.setSize(innerWidth, innerHeight, false);
    looks?.setSize(innerWidth, innerHeight);
    camMgr.resize();
  };
  addEventListener('resize', resize);
  // Ambient occlusion, bloom and the air pass. Fog stays with EnvironmentManager (weather), so the air pass's fog is off.
  let looks: Looks | null = null;
  looks = createLooks(renderer, scene, camMgr.activeCamera, sun, { exposure: 1.04, bloom: 0.5, aoStrength: 3 });
  looksOn.fog.value = 0;
  resize();
  const renderLooks = (cam: Camera, dt: number) => {
    const [base, air] = looks!.composer.passes;
    if (base) base.camera = cam;
    if (air) air.camera = cam;
    looks!.render(dt);
  };

  sun.castShadow = save.data.quality !== 'low';
  document.addEventListener('kairo:settings', (event) => {
    const { muted, quality } = (event as CustomEvent<EntrySettings>).detail;
    if (muted !== undefined) audio.setMuted(muted);
    if (quality) {
      save.update({ quality });
      sun.castShadow = quality !== 'low';
      renderer.setPixelRatio(pixelRatioFor(quality, devicePixelRatio, coarse));
      resize();
    }
  });

  // Keyboard & Virtual Joystick state
  const touchPad = document.getElementById('w-touch');
  const keys = new Set<string>();
  let joyX = 0;
  let joyY = 0;
  let joySprint = false;
  let touchRun = false;
  let touchJump = false;
  let touchGas = false;
  let touchBack = false;
  let touchLeft = false;
  let touchRight = false;
  let touchHandbrake = false;
  let touchCrouch = false;
  let touchClimb = false;
  let touchDescend = false;
  /** The interact control, as this screen names it. */
  const USE = coarse ? 'Interact' : 'Press E';
  /** Breath for running; only the touch screen shows it, and only there does it run out. */
  let breath = { level: 1, spent: false };

  /** Takes over the train standing at this platform. False when there is none to take. */
  function takeTrain(): boolean {
    if (vehicleCtrl.isDriving || aboard() || !railway.takeControls(railway.stationAt(charCtrl.position))) return false;
    if (camMgr.currentMode !== 'adventure') setMode('adventure');
    camMgr.cabOutside = false;
    keys.clear();
    return true;
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    const active = document.activeElement;
    const textEntry = 'input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"]';
    if (target?.closest(textEntry) || active?.closest(textEntry)) return;
    const entryOverlay = document.getElementById('entry-screen');
    if (entryOverlay && !entryOverlay.hidden && !entryOverlay.classList.contains('is-exiting')) return;
    if (!document.documentElement.classList.contains('world-on')) return; // reading the plain page
    if (worldMap.isOpen) return; // the map has the keyboard
    if (touchHud?.blocked) return; // the phone is upright
    // In a train's cab the keys work the desk.
    // Only the desk's own keys are taken: Tab, Enter, Esc and the browser's keys carry on as usual.
    if (railway.cab && (DESK_KEYS.has(e.code) || (metro.ride.driving && METRO_KEYS.has(e.code)))) {
      e.preventDefault();
      if (!e.repeat) workDesk(e.code);
      return;
    }
    // Nothing else is done from the desk but closing what is open.
    if (railway.cab && e.code !== 'Escape') return;
    if (shopPanel.open && shopPanel.key(e.code)) {
      e.preventDefault();
      return;
    }
    if (vehiclePanel.open && vehiclePanel.key(e.code)) {
      e.preventDefault();
      return;
    }
    keys.add(e.code);
    if (e.repeat) return;
    if (fleet.seated && (e.code === 'KeyC' || e.code === 'KeyV')) {
      camMgr.craft.cycle();
      return;
    }
    if (e.code === 'KeyG' && takeTrain()) return;
    if (e.code === 'Escape') {
      closeCard();
      toggleWorkMenu(false);
    }
    if (e.code === 'KeyC' && camMgr.currentMode === 'adventure') {
      nextView();
    }
    if (e.code === 'KeyV' && camMgr.currentMode === 'adventure') {
      if (vehicleCtrl.isDriving) driverView.toggle();
      else camMgr.toggleFirstPerson();
    }
    if (e.code === 'KeyE') {
      handleContextualInteract();
    }
    if (e.code === 'KeyF' && !isAboveGround(charCtrl.position)) toggleVehicle();
    if (e.code === 'KeyR' && camMgr.currentMode === 'adventure' && !vehicleCtrl.isDriving && !aboard() && !quickRide.due && !isAboveGround(charCtrl.position)) {
      void charCtrl.triggerRagdoll().catch((error) => {
        console.error('Could not initialize ragdoll physics:', error);
        bus.emit('toast', { message: 'Ragdoll physics could not be initialized.' });
      });
    }
  });
  /** What each key of a train's desk does; the buttons of a touch screen send the same. */
  function workDesk(code: string) {
    const { cab } = railway;
    if (!cab) return;
    if (code === 'KeyW' || code === 'ArrowUp') cab.power(1);
    else if (code === 'KeyS' || code === 'ArrowDown') cab.power(-1);
    else if (code === 'Space') cab.brakeHard();
    else if (code === 'KeyT' || code === 'KeyF') cab.doors();
    else if (code === 'KeyR') cab.graph();
    else if (code === 'KeyH') cab.lights = !cab.lights;
    else if (code === 'KeyN') metro.sound?.horn();
    else if (code === 'KeyA' || code === 'KeyD' || code === 'ArrowLeft' || code === 'ArrowRight') {
      bus.emit('toast', { message: 'The signals set the route: this train runs on to the next station.' });
    } else if (code === 'KeyQ') cab.acknowledge();
    else if (code === 'KeyC') camMgr.cabOutside = !camMgr.cabOutside;
    else if (code === 'KeyG' || code === 'KeyE') leaveCab();
  }
  /** Out of the driver's seat of a train, where it may be left. */
  function leaveCab() {
    const spot = railway.leaveControls();
    if (spot === 'aboard') bus.emit('toast', { message: 'You are back in the passenger car. The timetable has the train.' });
    else if (spot) charCtrl.alight(new Vector3(spot.x, 0.16, spot.z));
    else bus.emit('toast', { message: 'Stop at a station and open the doors first.' });
  }

  /** What is at hand to board: a craft, or one of the airport's own vehicles. */
  type AtHand = { craft: (typeof fleet.crafts)[number]; inside: boolean } | { car: (typeof trafficMgr.cars)[number] };
  function vehicleAtHand(): AtHand | null {
    if (camMgr.currentMode !== 'adventure' || charCtrl.ragdollState !== 'inactive') return null;
    if (vehicleCtrl.isDriving) return vehicleCtrl.activeCar!.airside ? { car: vehicleCtrl.activeCar! } : null;
    if (aboard()) return fleet.seated ? { craft: fleet.craft!, inside: false } : null;
    const car = trafficMgr.getNearestAvailable(charCtrl.position, 3.5);
    if (car?.airside) return { car };
    return fleet.near(charCtrl.position);
  }

  /** Keeps the card in step with what is beside the player, and closes it when they walk off. */
  function showVehicle() {
    const at = vehicleAtHand();
    if (!at) vehiclePanel.close();
    else if ('craft' in at) vehiclePanel.showCraft(at.craft.spec, fleet.state(at.craft), fleet.choices(at.craft));
    else {
      const { car } = at;
      const { halfExtents, drive } = VEHICLES[car.kind];
      const mine = vehicleCtrl.activeCar === car;
      vehiclePanel.show({
        id: car.id, over: 'Airport vehicle', name: RAMP_FLEET.find((v) => v.id === car.id)?.name ?? VEHICLES[car.kind].name,
        note: 'For use on the aprons, the service road and the roads round the airport.',
        facts: [['State', mine ? (Math.abs(vehicleCtrl.forwardSpeed) > 0.3 ? 'Moving' : 'You are aboard') : 'Parked'], ['Length', `${(halfExtents[2] * 2).toFixed(1)} m`], ['Top speed', `${Math.round((drive?.top ?? 16) * 3.6)} km/h`]],
      }, mine
        ? [...(vehicleCtrl.idle ? [{ action: 'pilot' as const, label: 'Drive' }] : []), { action: 'exit', label: 'Exit vehicle' }]
        : [{ action: 'enter', label: 'Enter vehicle' }, { action: 'pilot', label: 'Drive' }]);
    }
  }

  function chooseVehicle(action: Action) {
    const at = vehicleAtHand();
    vehiclePanel.close();
    if (!at) return;
    // Keys held for walking must not become the throttle.
    keys.clear();
    if ('craft' in at) {
      if (document.pointerLockElement && action === 'inspect') document.exitPointerLock();
      charCtrl.setPath([]);
      fleet.choose(at.craft, action, charCtrl.position, at.inside);
    } else if (action === 'exit') toggleVehicle();
    else if (vehicleCtrl.isDriving) vehicleCtrl.idle = false;
    else {
      const { car } = at;
      const side = VEHICLES[car.kind].halfExtents[0] + 0.7;
      routeGuide.clear();
      charCtrl.setPath([new Vector3(car.position.x + Math.cos(car.yaw) * side, 0.16, car.position.z - Math.sin(car.yaw) * side)]);
      boardingCar = { car, drive: action === 'pilot', left: 5 };
    }
  }

  /** What the pilot's keys, or the stick and buttons of a phone, ask of the craft. */
  function pilotControls(): Controls {
    if (!fleet.piloting || vehiclePanel.open) return HANDS_OFF;
    const two = (more: string, less: string) => Number(keys.has(more)) - Number(keys.has(less));
    const heli = fleet.craft!.spec.category === 'helicopter';
    const air = fleet.craft!.airborne;
    return {
      power: clamp(two('KeyW', 'KeyS') + Number(touchGas) - Number(touchBack) + (heli || !air ? joyY : 0), -1, 1),
      turn: clamp(two('KeyD', 'KeyA') + joyX, -1, 1),
      climb: clamp(two('ArrowUp', 'ArrowDown') + (heli ? Number(touchClimb) - Number(touchDescend) : air || joyY < 0 ? -joyY : 0), -1, 1),
      slide: two('ArrowRight', 'ArrowLeft'),
      brake: keys.has('Space') || touchHandbrake,
      free: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    };
  }

  /** The next of the camera's distances: a boat has its own. */
  const nextView = () => (boats.riding ? boats.cycleView() : camMgr.cycleThirdPersonPreset());
  /** Takes the helm of the boat at hand, or steps off the one being driven. False when there is neither. */
  function useBoat(): boolean {
    if (camMgr.currentMode !== 'adventure' || quickRide.due) return false;
    if (boats.riding) {
      const spot = boats.leave((x, z) => !nav.isPointBlocked(x, z, 0.4));
      if (spot === 'moving') bus.emit('toast', { message: `Slow down first${coarse ? '' : ': Space stops the boat'}.` });
      else if (spot === 'at sea') bus.emit('toast', { message: 'Come alongside a pier, a quay or a beach to step off.' });
      else charCtrl.alight(new Vector3(spot.x, 0.16 + terrainHeight(spot.x, spot.z), spot.z));
      return true;
    }
    const boat = boatHere();
    if (!boat) return false;
    boats.board(boat, charCtrl.position);
    keys.clear();
    bus.emit('toast', { message: `At the helm: ${boats.name}${coarse ? '' : ' (W/S throttle, A/D steer, Space to stop, C for the camera, E to step off)'}` });
    return true;
  }
  const boatHere = () => (camMgr.currentMode !== 'adventure' || aboard() || vehicleCtrl.isDriving || charCtrl.ragdollState !== 'inactive' ? null : boats.near(charCtrl.position));

  /** Gets into the car at hand, or out of the one being driven. False when there is neither. */
  let trainCab: TrainCab | null = null;
  function updateTrainCab(dt: number) {
    const drive = railway.cab;
    const eye = camMgr.cab;
    if (!drive || !eye || camMgr.cabOutside) {
      if (trainCab) trainCab.group.visible = false;
      if (!drive) {
        trainCab?.dispose();
        trainCab = null;
      }
      return;
    }
    const metroCab = metro.ride.driving;
    if (trainCab && trainCab.metro !== metroCab) {
      trainCab.dispose();
      trainCab = null;
    }
    if (!trainCab) scene.add((trainCab = new TrainCab(metroCab)).group);
    trainCab.group.visible = true;
    trainCab.group.position.set(eye.x, eye.y, eye.z);
    trainCab.group.rotation.y = eye.yaw;
    trainCab.update(dt, drive, envMgr.weather === 'rain');
  }

  function toggleVehicle(): boolean {
    if (useBoat()) return true;
    if (camMgr.currentMode !== 'adventure' || aboard() || quickRide.due) return false;
    if (vehicleCtrl.isDriving) {
      const exitPos = vehicleCtrl.exit();
      if (exitPos) {
        charCtrl.setDriving(false);
        charCtrl.teleport(exitPos);
        bus.emit('toast', { message: 'Exited vehicle' });
      }
      return true;
    }
    const nearCar = trafficMgr.getNearestAvailable(charCtrl.position, 4.5);
    if (!nearCar || charCtrl.ragdollState !== 'inactive') return false;
    vehicleCtrl.enter(nearCar);
    charCtrl.setDriving(true);
    bus.emit('toast', { message: `Driving ${VEHICLES[nearCar.kind].name}${coarse ? '' : ' (W/S/A/D, V for the driver\'s view, F to exit)'}` });
    return true;
  }
  addEventListener('keyup', (e) => keys.delete(e.code));
  /** Made further down; letting go of the controls can be asked for while it is still being made. */
  let touchHud: TouchHUD | null = null;
  // A key or button released while the page is not focused never reports it.
  const releaseInput = () => {
    keys.clear();
    touchJump = false;
    touchGas = false;
    touchBack = false;
    touchLeft = touchRight = touchHandbrake = touchClimb = touchDescend = touchCrouch = false;
    document.querySelectorAll('#w-touch .held, #w-touch button[data-action="crouch"].on').forEach((el) => el.classList.remove('held', 'on'));
    if (touchHud?.prefs.sprintHold) holdSprint(false);
    cockpit?.release();
    resetJoy();
  };
  addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', releaseInput);
  // Drop focus after a mouse or touch click, so Space jumps instead of pressing the button again.
  addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest?.('button');
    if (e.detail === 0 || !btn) return;
    // Closing a card or choosing from the World menu also hands focus to another button.
    const active = document.activeElement as HTMLElement | null;
    const handedBack = btn.matches('#w-card .c-close') || (active?.id === 'w-work' && !!btn.closest('#w-work-menu'));
    if (active === btn || (handedBack && active?.tagName === 'BUTTON')) active?.blur();
  });

  // Touch Virtual Joystick (Adventure Mode)
  const joyEl = document.querySelector('#w-touch .joy') as HTMLElement | null;
  const joyKnob = joyEl?.querySelector('i') as HTMLElement | null;
  let joyPid: number | null = null;
  const resetJoy = () => {
    joyPid = null;
    joyX = 0;
    joyY = 0;
    joySprint = false;
    if (joyKnob) joyKnob.style.transform = '';
    joyEl?.classList.remove('held');
  };
  if (joyEl && joyKnob) {
    const updateJoy = (cx: number, cy: number) => {
      const r = joyEl.getBoundingClientRect();
      const stick = stickVector(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2), r.width * 0.36, touchHud?.prefs.stick);
      joyKnob.style.transform = `translate(${stick.knobX}px, ${stick.knobY}px)`;
      joyX = stick.x;
      joyY = stick.y;
      joySprint = stick.sprint;
    };
    joyEl.addEventListener('pointerdown', (e) => {
      if (joyPid !== null) return; // a second finger does not take the stick
      joyPid = e.pointerId;
      joyEl.classList.add('held');
      joyEl.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointermove', (e) => {
      if (joyPid === e.pointerId) updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e: PointerEvent) => {
      if (joyPid === e.pointerId) resetJoy();
    };
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);
    joyEl.addEventListener('lostpointercapture', endJoy);
  }

  /** Where the explorer is being led: a place picked on the map, else the next step of a flight. */
  function heading(): { x: number; z: number } | null {
    if (guideTo) return guideTo;
    if (!atAirport()) return null;
    return airfield.checkedIn ? GATE : CHECK_IN;
  }
  const atAirport = () => !aboard() && !vehicleCtrl.isDriving && Math.hypot(charCtrl.position.x - CHECK_IN.x, charCtrl.position.z - CHECK_IN.z) < 250;
  function touchObjective(mission: ReturnType<typeof missions.getActiveMission>) {
    if (guideTo) return { title: `Head to ${guideTo.name}`, detail: 'Follow the pin on the minimap.' };
    if (atAirport()) return { title: 'Explore the Airport', detail: airfield.checkedIn ? 'Go through security to gate C.' : 'Reach the check-in hall.' };
    return mission && { title: mission.def.title, detail: `${mission.def.description} (${mission.progress}/${mission.def.target})` };
  }

  function holdSprint(on: boolean) {
    touchRun = on;
    document.querySelector('#w-touch button[data-action="run"]')?.classList.toggle('on', on);
  }

  document.querySelectorAll<HTMLButtonElement>('#w-touch button[data-action]').forEach((btn) => {
    const act = btn.dataset.action;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('held');
      if (act === 'run') {
        holdSprint(touchHud?.prefs.sprintHold ? true : !touchRun);
      } else if (act === 'jump') {
        touchJump = true;
      } else if (act === 'gas') {
        touchGas = true;
      } else if (act === 'brake') {
        touchBack = true;
      } else if (act === 'left') {
        touchLeft = true;
      } else if (act === 'right') {
        touchRight = true;
      } else if (act === 'handbrake') {
        touchHandbrake = true;
      } else if (act === 'crouch') {
        touchCrouch = !touchCrouch;
        btn.classList.toggle('on', touchCrouch);
      } else if (act === 'climb') {
        touchClimb = true;
      } else if (act === 'descend') {
        touchDescend = true;
      } else if (act === 'horn') {
        audio.horn();
      } else if (act === 'interact') {
        // Touch has no F key, so a car at hand comes first, unless it is on the ground below.
        if (vehicleAtHand() || fleet.inspecting || isAboveGround(charCtrl.position) || !toggleVehicle()) handleContextualInteract();
      } else if (act === 'cam' && fleet.seated) {
        camMgr.craft.cycle();
      } else if (act === 'cam') {
        nextView();
      } else if (act === 'view') {
        if (camMgr.currentMode === 'adventure' && vehicleCtrl.isDriving) driverView.toggle();
      }
      // A finger that slides off the button still ends its own press.
      if (e.isTrusted) btn.setPointerCapture(e.pointerId);
    });
    const release = () => {
      btn.classList.remove('held');
      if (act === 'jump') touchJump = false;
      else if (act === 'gas') touchGas = false;
      else if (act === 'brake') touchBack = false;
      else if (act === 'left') touchLeft = false;
      else if (act === 'right') touchRight = false;
      else if (act === 'handbrake') touchHandbrake = false;
      else if (act === 'climb') touchClimb = false;
      else if (act === 'descend') touchDescend = false;
      else if (act === 'run' && touchHud?.prefs.sprintHold) holdSprint(false);
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    // A long press must not open the browser's menu over the controls.
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  const worldEl = $('world');
  const minimap = new Minimap({
    obstacles: () => nav.getObstacles(),
    places: () => markerEls.map((m) => m.anchor.position),
    player: () => ({ x: charCtrl.position.x, z: charCtrl.position.z, yaw: charCtrl.yaw }),
    target: () => heading(),
    route: () => (railway.cab?.train.plan.electric ? CENTRE.points : null),
  }, () => worldMap.open());
  driverView.mapCanvas = minimap.canvas;
  touchHud = worldEl ? new TouchHUD(
    worldEl,
    () => releaseInput(),
    (key) => (railway.cab ? workDesk(key) : key === 'KeyG' && takeTrain()),
    minimap,
    (name) => {
      if (name === 'inventory') { touchHud?.open(true); hud.togglePanel(true); }
      else if (name === 'camera' && fleet.seated) camMgr.craft.cycle();
      else if (name === 'camera') nextView();
      else if (vehicleCtrl.isDriving) driverView.toggle();
      else if (!fleet.seated) camMgr.toggleFirstPerson();
    },
  ) : null;

  // Pointer Pan / Orbit / Point-and-Click
  const raycaster = new Raycaster();
  const groundPlane = new Plane(new Vector3(0, 1, 0), -0.16);
  const pointers = new Map<number, { x: number; y: number }>();
  let downPos = { x: 0, y: 0 };
  let moved = false;
  let lastPinchDist = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (document.pointerLockElement === canvas) return; // the mouse is already steering the view
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downPos = { x: e.clientX, y: e.clientY };
    moved = false;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const prevPt = pointers.get(e.pointerId);
    if (!prevPt) return;

    if (pointers.size === 2) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) camMgr.zoomBy(dist / lastPinchDist);
      lastPinchDist = dist;
      moved = true;
      return;
    }

    const dx = e.clientX - prevPt.x;
    const dy = e.clientY - prevPt.y;
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) moved = true;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (camMgr.currentMode === 'town') camMgr.panTown(dx, dy);
    else {
      const touch = e.pointerType === 'touch' ? touchHud?.prefs : undefined;
      camMgr.orbitThirdPerson(dx * (touch?.look ?? 1), dy * (touch?.look ?? 1) * (touch?.invertY ? -1 : 1));
    }
  });

  const endDrag = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (pointers.size === 0) canvas.style.cursor = 'grab';
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);

    // A click in Adventure Mode takes hold of the mouse; Esc lets go of it.
    if (!moved && e.type === 'pointerup' && e.pointerType === 'mouse' && camMgr.currentMode === 'adventure') {
      holdMouse();
    }

    // Point-and-click in Town View: check NPC pick first, then walkable ground
    if (!moved && camMgr.currentMode === 'town' && pointers.size === 0) {
      const ndc = new Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      const pickedNpc = npcMgr.pickAtScreen(ndc, camMgr.ortho);
      if (pickedNpc) {
        openNpcDialogue(pickedNpc);
        const path = nav.findPath(charCtrl.position, pickedNpc.position);
        if (path.length > 0) {
          routeGuide.clear();
          charCtrl.setPath(path);
        }
        return;
      }

      raycaster.setFromCamera(ndc, camMgr.ortho);
      const contribHits = raycaster.intersectObjects(contribIsland.group.children, true);
      for (const hit of contribHits) {
        let cur: typeof hit.object | null = hit.object;
        while (cur) {
          if (cur.name === 'ContributorHouse_Sample') {
            inspectContributorPlot('plot_contrib_01');
            return;
          }
          if (cur.name.startsWith('PlotPad_')) {
            inspectContributorPlot(cur.name.slice('PlotPad_'.length));
            return;
          }
          if (cur.name.startsWith('TownPlotPad_')) {
            township.selectedPlotId = cur.name.slice('TownPlotPad_'.length);
            hud.togglePanel(true);
            return;
          }
          if (typeof cur.userData?.plotId === 'string') {
            township.selectedPlotId = cur.userData.plotId;
            hud.togglePanel(true);
            return;
          }
          cur = cur.parent as typeof cur;
        }
      }
      const hitPt = new Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
        const path = nav.findPath(charCtrl.position, hitPt);
        if (path.length > 0) {
          charCtrl.setPath(path);
          routeGuide.set([{ x: charCtrl.position.x, z: charCtrl.position.z }, ...path]);
          const last = path[path.length - 1];
          destRing.position.set(last.x, 0.19, last.z);
          ringAlpha = 0.95;
        }
      }
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // The mouse steers the view only while the game holds it, and a browser grants that on a click.
  const lookHint = document.createElement('div');
  lookHint.textContent = 'Click to look with the mouse. Esc frees it.';
  lookHint.style.cssText = 'position:fixed;left:50%;top:118px;transform:translateX(-50%);z-index:20;background:#16323acc;color:#fff;'
    + 'border-radius:99px;padding:6px 14px;font:600 13px system-ui,sans-serif;pointer-events:none';
  document.body.append(lookHint);
  // Declared before the first look hint, which runs at once when a save opens in Adventure Mode.
  const titleCard = $('w-title');
  const showLookHint = () => {
    lookHint.hidden = !matchMedia('(pointer: fine)').matches || camMgr.currentMode !== 'adventure'
      || document.pointerLockElement === canvas || !titleCard?.classList.contains('gone');
  };
  const holdMouse = () => {
    // A thumb has no mouse to hold, and a held pointer would send every tap to the canvas.
    if (matchMedia('(pointer: coarse)').matches) return;
    // Refused in some browsers and in automation: dragging still turns the view.
    void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
  };
  document.addEventListener('pointerlockchange', showLookHint);
  setInterval(showLookHint, 500);
  showLookHint();

  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    // Finer than a drag: the whole desk is there to move the mouse on.
    camMgr.orbitThirdPerson(e.movementX * 0.4, e.movementY * 0.4);
  });
  // Hold the right button to aim.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2 && camMgr.currentMode === 'adventure') camMgr.aiming = true;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 2) camMgr.aiming = false;
  });
  addEventListener('blur', () => (camMgr.aiming = false));

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      camMgr.zoomBy(e.deltaY > 0 ? 0.9 : 1.11);
    },
    { passive: false },
  );

  // District pills
  const pillsEl = $('world-pills');
  const pinsLayer = $('world-pins');
  const focusDistrict = (d: DistrictDef) => {
    camMgr.focusPoint(d.center.x, d.center.z, d.zoom, false);
    document.querySelectorAll('#world-pills .pill').forEach((el) => {
      el.classList.toggle('on', (el as HTMLElement).dataset.id === d.id);
    });
  };

  const districtPills: { el: HTMLButtonElement; d: DistrictDef }[] = [];
  if (pillsEl) {
    pillsEl.innerHTML = '';
    for (const d of districts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill' + (d.id === districts[0].id ? ' on' : '');
      btn.dataset.id = d.id;
      btn.innerHTML = `<i></i><span>${d.name}</span>`;
      btn.addEventListener('click', () => focusDistrict(d));
      pillsEl.appendChild(btn);
      districtPills.push({ el: btn, d });
    }
  }

  // Update Start/Continue label from save state
  const startBtn = $('w-start');
  if (startBtn && save.hasExistingSave) {
    startBtn.textContent = 'Continue';
  }
  const islandNameEl = $('w-island-name');
  if (islandNameEl) {
    islandNameEl.textContent = getIslandConfig(save.data.islandId).name;
  }

  // Project Detail Sheet
  const card = $('w-card');
  const cardFocus = card ? createCardFocus(card) : null;
  const openPinCard = (pin: PinData) => {
    if (!card) return;
    const ex = getExhibitByPinId(pin.id);
    card.querySelector('.c-kicker')!.textContent = ex ? `${pin.kicker} · [${ex.tier}] ${ex.tierLabel}` : pin.kicker;
    card.querySelector('.c-title')!.textContent = pin.title;
    card.querySelector('.c-text')!.textContent = pin.text;

    const factsEl = card.querySelector('.c-facts') as HTMLElement;
    factsEl.replaceChildren();
    if (pin.facts && pin.facts.length) {
      factsEl.hidden = false;
      for (const [k, v] of pin.facts) {
        const dt = document.createElement('dt');
        dt.textContent = k;
        const dd = document.createElement('dd');
        dd.textContent = v;
        factsEl.append(dt, dd);
      }
    } else {
      factsEl.hidden = true;
    }

    const tagsEl = card.querySelector('.c-tags')!;
    tagsEl.replaceChildren();
    for (const t of pin.tags) {
      const li = document.createElement('li');
      li.textContent = t;
      tagsEl.appendChild(li);
    }

    const linksEl = card.querySelector('.c-links')!;
    linksEl.replaceChildren();
    for (const l of pin.links ?? []) {
      if (!isSafeHttpUrl(l.href)) continue;
      const a = document.createElement('a');
      a.href = l.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `${l.label} →`;
      linksEl.appendChild(a);
    }

    cardFocus?.open(pin.title);
  };

  const closeCard = () => {
    markerEls.forEach((m) => m.el.classList.remove('active'));
    npcMgr.endDialogue();
    if (!card?.classList.contains('on')) return;
    cardFocus?.close();
    camMgr.restoreSavedView();
  };
  card?.querySelector('[data-close]')?.addEventListener('click', closeCard);

  const openNpcDialogue = (npc: NPCController) => {
    if (!card) return;
    const dlg = npcMgr.beginDialogue(npc, charCtrl.position);
    missions.recordNpcTalk();
    audio.playChime(540, 0.12);
    card.querySelector('.c-kicker')!.textContent = `${npc.def.role} · ${npc.def.category.replace('_', ' ')}`;
    card.querySelector('.c-title')!.textContent = npc.def.role;
    card.querySelector('.c-text')!.textContent = `${dlg.greeting} ${dlg.body}`;

    const factsEl = card.querySelector('.c-facts') as HTMLElement;
    factsEl.hidden = true;
    factsEl.innerHTML = '';

    card.querySelector('.c-tags')!.innerHTML = `<li>${npc.def.category}</li><li>${npc.fsm.state}</li>`;
    const linksEl = card.querySelector('.c-links')!;
    linksEl.innerHTML = '';
    if (dlg.pinId && dlg.hint) {
      const targetMarker = markerEls.find((m) => m.pin.id === dlg.pinId);
      if (targetMarker) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'c-action-btn';
        btn.textContent = `${dlg.hint} →`;
        btn.addEventListener('click', () => {
          npcMgr.endDialogue();
          selectProjectMarker(targetMarker);
        });
        linksEl.appendChild(btn);
      }
    }
    cardFocus?.open(npc.def.role);
  };

  // Project markers
  const markerEls: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData }[] = [];
  const selectProjectMarker = (m: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData }) => {
    markerEls.forEach((item) => item.el.classList.toggle('active', item === m));
    if (camMgr.currentMode === 'town') {
      camMgr.focusPoint(m.anchor.position.x, m.anchor.position.z, 0.8, true);
    }
    openPinCard(m.pin);
  };

  if (pinsLayer) {
    pinsLayer.innerHTML = '';
    for (const anchor of markerAnchors) {
      const pin = data.pins.find((p) => p.id === anchor.pinId);
      if (!pin) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin';
      btn.setAttribute('aria-label', pin.title);
      btn.innerHTML = `<span class="pin-dot"></span><span class="pin-label">${pin.title}</span>`;
      const entry = { el: btn, anchor, pin };
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectProjectMarker(entry);
      });
      pinsLayer.appendChild(btn);
      markerEls.push(entry);
    }

    // Contributor Island plot markers
    for (const cAnchor of contribIsland.plotAnchors) {
      const contributor = getContributorForPlot(cAnchor.houseId);
      const title = contributor ? contributor.displayName : cAnchor.label;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin contrib-pin';
      btn.setAttribute('aria-label', title);
      const dot = document.createElement('span');
      dot.className = 'pin-dot';
      const lbl = document.createElement('span');
      lbl.className = 'pin-label';
      lbl.textContent = title;
      btn.append(dot, lbl);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        inspectContributorPlot(cAnchor.houseId);
      });
      pinsLayer.appendChild(btn);
      markerEls.push({
        el: btn,
        anchor: { pinId: cAnchor.houseId, position: cAnchor.position },
        pin: {
          id: cAnchor.houseId,
          place: 3,
          kicker: 'Contributor Island',
          title,
          text: contributor?.bio ?? 'Open opt-in contributor plot.',
          tags: contributor?.roleTags ?? ['Open Plot'],
        },
      });
    }
  }

  /** A building that appears around the player would otherwise pin them in place. */
  function unstickPlayer() {
    const { x, y, z } = charCtrl.position;
    if (vehicleCtrl.isDriving || isAboveGround(charCtrl.position) || !nav.isPointBlocked(x, z)) return;
    const [nx, nz] = nav.snapToWalkable(x, z);
    charCtrl.teleport(new Vector3(nx, y - terrainHeight(x, z) + terrainHeight(nx, nz), nz));
  }

  function travelToIsland(islandId: 'main_city' | 'contributor_island') {
    const cfg = getIslandConfig(islandId);
    if (rides.active) {
      rides.cancel();
      charCtrl.alight(charCtrl.position.clone());
    }
    if (airfield.flying) charCtrl.alight(charCtrl.position.clone());
    if (railway.riding) {
      railway.quit();
      charCtrl.alight(charCtrl.position.clone());
    }
    if (fleet.aboard) charCtrl.alight(charCtrl.position.clone());
    fleet.quit();
    airfield.moor(islandId);
    ferryBoat.moor(islandId);
    save.update({ islandId });
    const badge = $('w-island-name');
    if (badge) badge.textContent = cfg.name;
    moveToSpawn(charCtrl, vehicleCtrl, new Vector3(cfg.spawn[0], cfg.spawn[1], cfg.spawn[2]));
    if (camMgr.currentMode === 'town') {
      if (islandId === 'contributor_island') {
        camMgr.focusPoint(390.6, 96.3, 0.55);
      } else {
        camMgr.focusPoint(15, 0.6, 0.5);
      }
    }
    bus.emit('toast', { message: `Arrived at ${cfg.name}` });
  }

  function customizeContributorHouse(style: HouseStyle, accent: HouseAccent) {
    contribIsland.updateHouseStyle(style, accent);
    rebuildCollision();
    unstickPlayer();
    save.update({ contributorHouseCustom: { style, accent } });
    bus.emit('toast', {
      message: `Updated house: ${HOUSE_STYLE_LABELS[style]} · ${HOUSE_ACCENT_HEX[accent].label}`,
    });
  }

  function inspectContributorPlot(houseId: string) {
    const plotDef = CONTRIBUTOR_PLOTS.find((p) => p.houseId === houseId);
    if (plotDef && camMgr.currentMode === 'town') {
      camMgr.focusPoint(plotDef.position[0], plotDef.position[2], 0.8, true);
    }
    const contributor = getContributorForPlot(houseId);
    if (!contributor) {
      openPinCard({
        id: houseId,
        place: 3,
        kicker: 'Contributor Island · Open Plot',
        title: plotDef?.label ?? 'Open Contributor Plot',
        text: 'This opt-in plot is reserved for future community contributors (PRs, models, animations, docs, audio, or testing).',
        tags: ['Opt-in Only', 'Open Plot'],
        links: [],
      });
      return;
    }

    const contributions = getContributionsForContributor(contributor.id);
    const safeLinks = contributor.links.filter((l) => isSafeHttpUrl(l.url)).map((l) => ({
      label: l.label,
      href: l.url,
    }));

    openPinCard({
      id: contributor.id,
      place: 3,
      kicker: contributor.isSample ? 'Contributor Island · Sample QA House' : 'Contributor Island',
      title: contributor.displayName,
      text: contributor.bio ?? 'Community contributor.',
      tags: contributor.roleTags,
      facts: contributions.map((c) => [c.category.toUpperCase(), `${c.title} — ${c.summary}`]),
      links: safeLinks,
    });

    const card = $('w-card');
    const linksEl = card?.querySelector('.c-links');
    if (linksEl) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:grid;gap:6px;width:100%;margin-top:8px;padding-top:8px;border-top:1px solid rgba(74,61,51,0.14);';
      wrap.innerHTML = `
        <div style="font-size:12px;font-weight:600;">Catalogue House Customisation</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <select id="w-house-style" aria-label="House style" style="padding:4px 7px;border-radius:7px;background:#fffaf0;color:#2a2521;border:1px solid rgba(74,61,51,0.2);font-size:12px;">
            ${(Object.keys(HOUSE_STYLE_LABELS) as HouseStyle[])
              .map((s) => `<option value="${s}" ${save.data.contributorHouseCustom.style === s ? 'selected' : ''}>${HOUSE_STYLE_LABELS[s]}</option>`)
              .join('')}
          </select>
          <select id="w-house-accent" aria-label="House accent" style="padding:4px 7px;border-radius:7px;background:#fffaf0;color:#2a2521;border:1px solid rgba(74,61,51,0.2);font-size:12px;">
            ${(Object.keys(HOUSE_ACCENT_HEX) as HouseAccent[])
              .map((a) => `<option value="${a}" ${save.data.contributorHouseCustom.accent === a ? 'selected' : ''}>${HOUSE_ACCENT_HEX[a].label}</option>`)
              .join('')}
          </select>
          <button type="button" id="w-house-apply" class="c-action-btn">Apply Style</button>
        </div>
      `;
      linksEl.appendChild(wrap);
      wrap.querySelector('#w-house-apply')?.addEventListener('click', () => {
        const s = (wrap.querySelector('#w-house-style') as HTMLSelectElement).value as HouseStyle;
        const a = (wrap.querySelector('#w-house-accent') as HTMLSelectElement).value as HouseAccent;
        customizeContributorHouse(s, a);
      });
    }
  }

  // World Map: the place being guided to in Adventure Mode, if any.
  let guideTo: MapPlace | null = null;
  const guideEl = document.createElement('div');
  guideEl.className = 'tile wguide';
  guideEl.hidden = true;
  const guideText = document.createElement('span');
  guideText.setAttribute('role', 'status');
  const guideStop = document.createElement('button');
  guideStop.type = 'button';
  guideStop.textContent = '×';
  guideStop.setAttribute('aria-label', 'Stop guidance');
  guideStop.addEventListener('click', () => {
    guideTo = null;
    guideEl.hidden = true;
  });
  guideEl.append(guideText, guideStop);
  $('world')?.appendChild(guideEl);

  // Says why a click-to-move walk stopped short. Always in the page, so screen readers hear the change.
  const blockedEl = document.createElement('p');
  blockedEl.className = 'tile wblocked';
  blockedEl.setAttribute('role', 'status');
  $('world')?.appendChild(blockedEl);
  let wasBlocked = false;
  let blockedFor = 0;

  const routeTo = (place: MapPlace) =>
    planRoute(
      nav,
      (from, to) => nav.findPath(new Vector3(from.x, 0.16, from.z), new Vector3(to.x, 0.16, to.z)),
      charCtrl.position,
      place,
    );
  const showDestination = (x: number, z: number) => {
    destRing.position.set(x, 0.19, z);
    ringAlpha = 0.95;
  };
  const worldMap = new WorldMap($('world'), {
    anchors: () => markerEls.map((m) => ({
      id: m.anchor.pinId,
      name: m.pin.title,
      x: m.anchor.position.x,
      z: m.anchor.position.z,
    })),
    bounds: () => nav.getBounds(),
    obstacles: () => nav.getObstacles(),
    player: () => ({ x: charCtrl.position.x, z: charCtrl.position.z, yaw: charCtrl.yaw }),
    route: routeTo,
    mode: () => camMgr.currentMode,
    driving: () => vehicleCtrl.isDriving,
    goal: () => deliveries.active,
    walk: (place) => {
      const route = routeTo(place);
      // Across the sea only the way to the pier can be walked; boarding is the player's own press.
      const points = route.status === 'ok' ? route.points : route.status === 'ferry' ? route.legs[0].points : [];
      if (!points.length || vehicleCtrl.isDriving) return;
      guideTo = null;
      guideEl.hidden = true;
      charCtrl.setPath(points.map((p) => new Vector3(p.x, 0.16, p.z)));
      routeGuide.set([{ x: charCtrl.position.x, z: charCtrl.position.z }, ...points]);
      const end = points[points.length - 1];
      showDestination(end.x, end.z);
      const seen = route.status === 'ferry' ? end : place;
      camMgr.focusPoint(seen.x, seen.z, camMgr.isoZoom, false);
    },
    guide: (place) => {
      guideTo = place;
      guideEl.hidden = false;
    },
    canOpen: () => {
      if (!document.documentElement.classList.contains('world-on')) return false;
      const entryOverlay = document.getElementById('entry-screen');
      return !entryOverlay || Boolean(entryOverlay.hidden) || entryOverlay.classList.contains('is-exiting');
    },
    opened: () => {
      releaseInput();
      closeCard();
      toggleWorkMenu(false);
      titleCard?.classList.add('gone');
    },
  });
  $('w-map-open')?.addEventListener('click', () => worldMap.open());

  // World menu and Community: the way to an island is shown, and the player makes the journey.
  function guideToIsland(islandId: 'main_city' | 'contributor_island') {
    const { name } = getIslandConfig(islandId);
    const town = camMgr.currentMode === 'town';
    if (!aboard() && islandAt(charCtrl.position.x, charCtrl.position.z) === islandId) {
      guideTo = null;
      guideEl.hidden = true;
      if (town) {
        if (islandId === 'contributor_island') camMgr.focusPoint(390.6, 96.3, 0.55);
        else camMgr.focusPoint(15, 0.6, 0.5);
      }
      bus.emit('toast', { message: `You are on ${name}` });
      return;
    }
    guideTo = islandPlace(islandId);
    guideEl.hidden = false;
    if (aboard()) return;
    const pier = ferryRoute(islandId).from;
    if (town) {
      camMgr.focusPoint(pier.x, pier.z, camMgr.isoZoom, false);
      showDestination(pier.x, pier.z);
    }
    bus.emit('toast', { message: `Ferry to ${name}: walk to the pier and press E` });
  }

  // Contextual interaction (E key / Interact button near NPC or marker)
  const promptEl = $('w-prompt');
  let nearestMarker: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData } | null = null;
  let nearestNpc: NPCController | null = null;
  /** A driven police car is given the green ahead of it; a post that is hit puts its junction into fault. */
  function steerSignals() {
    const car = vehicleCtrl.isDriving ? trafficMgr.cars.find((c) => c.occupiedByPlayer) ?? null : null;
    if (car) {
      const struck = signalLights.hit(car.position.x, car.position.z);
      if (struck !== null) {
        signals.override(struck, MODES.FAULT);
        bus.emit('toast', { message: 'Signal knocked down: that junction is flashing red' });
      }
    }
    police.steer(car?.kind === 'police' ? { x: car.position.x, z: car.position.z, yaw: car.yaw } : null);
  }

  let wasOnMetro = false;
  /** Set only by the browser checks. */
  let metroPush: { u: number; v: number } | null = null;
  let heldView: { from: [number, number, number]; to: [number, number, number]; fov: number } | null = null;
  let eyesBefore = false;
  /** In a train the view is through the explorer's eyes; V steps back to look over their shoulder. */
  function enterMetro() {
    wasOnMetro = true;
    eyesBefore = camMgr.firstPerson;
    if (!eyesBefore) camMgr.toggleFirstPerson();
    camMgr.faceHeading(metro.ride.yaw);
  }
  function leaveMetro() {
    wasOnMetro = false;
    if (camMgr.firstPerson !== eyesBefore) camMgr.toggleFirstPerson();
    const here = islandAt(charCtrl.position.x, charCtrl.position.z);
    if (here !== save.data.islandId) bus.emit('toast', { message: `Welcome to ${getIslandConfig(here).name}` });
  }

  /** What E does in the metro, for someone on foot there or in one of its trains; not from a car or an aircraft. */
  const metroHere = () => (vehicleCtrl.isDriving || (aboard() && !metro.aboard) ? null : metro.action(charCtrl.position));

  // The terminal's lift, the people mover, the cab rank, the shuttle and the shops.
  const quickRide = new QuickRide(fade);
  const liftDoors = [{ x: (LIFT.minX + LIFT.maxX) / 2, y: 0.16, z: LIFT.minZ - 1.6 }, { x: (LIFT.minX + LIFT.maxX) / 2, y: 5.4, z: LIFT.maxZ + 2 }] as const;
  const platforms = MOVER.stations.map(({ x }) => ({ x, y: 0.16, z: MOVER.z - 1.7 }));
  const shopPanel = new VehiclePanel<string>((id) => {
    buy(save, bus, id);
    showShop();
  }, 'w-shop', 'Shop');
  function showShop() {
    const shop = shopAt(charCtrl.position);
    if (!shop) return shopPanel.close();
    const { currency, shopping = {} } = save.data;
    shopPanel.show({
      id: shop.name, over: 'KAIRO Airport shops', name: shop.name, note: 'Paid for in town coins.',
      facts: [['Your coins', String(currency)], ['Bought here', String(shop.items.reduce((n, i) => n + (shopping[i.id] ?? 0), 0))]],
    }, shop.items.map((i) => ({ action: i.id, label: `${i.name} · ${i.price}`, ...(currency < i.price && { blocked: 'Not enough coins' }) })));
  }
  const within = (at: { x: number; y?: number; z: number }, reach: number) =>
    Math.hypot(charCtrl.position.x - at.x, charCtrl.position.z - at.z) < reach && Math.abs(charCtrl.position.y - (at.y ?? 0.16)) < 1;
  function facilityAction(): { label: string; run: () => void } | null {
    if (quickRide.due) return { label: 'On the way', run: () => {} };
    if (aboard() || vehicleCtrl.isDriving || charCtrl.ragdollState !== 'inactive') return null;
    const { lift, mover } = airfield.life;
    for (const [carriage, doors, what, reach] of [[lift, liftDoors, 'lift', 2.2], [mover, platforms, 'people mover', 2.8]] as const) {
      const stop = doors.findIndex((d) => within(d, reach)) as -1 | 0 | 1;
      if (stop < 0) continue;
      const here = carriage.at === stop;
      return {
        label: carriage.moving ? `The ${what} is on its way` : here ? `Take the ${what}` : `Call the ${what}`,
        run: () => {
          if (carriage.press(stop as 0 | 1) === 'boarded') keys.clear();
        },
      };
    }
    if (within(TAXI_RANK, 3)) {
      return {
        label: `Take a cab into town (${CAB_FARE} coins)`,
        run: () => void quickRide.cab(save, bus, () => charCtrl.teleport(new Vector3(-3.6, 0.16, 6.6))),
      };
    }
    const at = SHUTTLE_STOPS.findIndex((s) => within(s, 3));
    if (at >= 0) {
      const to = SHUTTLE_STOPS[1 - at]!;
      return {
        label: `Free shuttle to the ${at ? 'terminal' : 'car park'}`,
        run: () => void quickRide.go(() => charCtrl.teleport(new Vector3(to.x, 0.16, to.z - 1.4))),
      };
    }
    const shop = shopAt(charCtrl.position);
    if (shop) return { label: `Shop at ${shop.name}`, run: () => (shopPanel.open ? shopPanel.close() : showShop()) };
    return null;
  }

  // The tower, heard by anyone at the airport.
  const radio = new AtcRadio();
  const radioEl = document.createElement('div');
  radioEl.id = 'w-atc';
  radioEl.hidden = true;
  const radioText = document.createElement('span');
  const radioSwitch = document.createElement('button');
  radioSwitch.type = 'button';
  radioSwitch.textContent = 'Radio off';
  radioSwitch.addEventListener('click', () => {
    radio.on = !radio.on;
    radioSwitch.textContent = radio.on ? 'Radio off' : 'Radio on';
    radioText.textContent = radio.on ? `Tower ${FREQUENCY}` : '';
    if (!radio.on) window.speechSynthesis?.cancel();
  });
  radioEl.append(radioText, radioSwitch);
  document.body.append(radioEl);
  function listen(dt: number) {
    const heard = radio.update(dt, [
      ...([['KA 317', airfield.second], ['KA 204', airfield.flight], ['KA 101', airfield.ride]] as const)
        .flatMap(([code, state]) => (state ? [{ id: code, name: callsign(code), phase: state.phase }] : [])),
      ...fleet.crafts.map((c) => ({ id: c.spec.id, name: c.spec.name, phase: fleet.state(c) })),
    ]);
    const near = charCtrl.position.z < -540;
    radioEl.hidden = !near;
    if (!near || !heard) return;
    radioText.textContent = `Tower ${FREQUENCY} · ${heard}`;
    if (!audio.isMuted && window.speechSynthesis) {
      const voice = new SpeechSynthesisUtterance(heard);
      voice.rate = 1.15;
      voice.volume = 0.7;
      window.speechSynthesis.speak(voice);
    }
  }

  const atGuardPost = () => !aboard() && !vehicleCtrl.isDriving && Math.hypot(charCtrl.position.x - AIR_WING.guard.x, charCtrl.position.z - (AIR_WING.guard.z - 2.6)) < 2.6;

  /** Where a game saved in the lift or the people mover resumes: the doors it left from. */
  function carriageDoor() {
    const { lift, mover } = airfield.life;
    if (lift.riding) return liftDoors[lift.at < 0.5 ? 0 : 1];
    if (mover.riding) return platforms[mover.at < 0.5 ? 0 : 1];
    return undefined;
  }

  function handleContextualInteract() {
    if (fleet.inspecting) {
      fleet.inspecting = null;
      return;
    }
    if (fleet.walk) {
      fleet.turnBack();
      return;
    }
    if (fleet.seated || vehicleCtrl.activeCar?.airside) {
      if (vehiclePanel.open) vehiclePanel.close();
      else showVehicle();
      return;
    }
    if (useBoat()) return;
    const onMetro = metroHere();
    if (onMetro) {
      if (onMetro.run) {
        if (!metro.aboard) charCtrl.triggerInteract();
        onMetro.run();
        if (railway.cab) {
          if (camMgr.currentMode !== 'adventure') setMode('adventure');
          camMgr.cabOutside = false;
          keys.clear();
        }
      }
      return;
    }
    const facility = facilityAction();
    if (facility) {
      charCtrl.triggerInteract();
      facility.run();
      return;
    }
    // Upstairs, nothing on the floor below is within reach.
    if (isAboveGround(charCtrl.position) && !aboard()) return;
    if (atGuardPost()) {
      charCtrl.triggerInteract();
      fleet.signIn();
      return;
    }
    if (railway.riding) {
      railway.alight();
      return;
    }
    if (airfield.flying) {
      airfield.skip();
      return;
    }
    if (rides.active) {
      rides.skip();
      return;
    }
    if (!vehicleCtrl.isDriving && ramp.work(airfield.stands, charCtrl.position)) {
      charCtrl.triggerInteract();
      return;
    }
    if (!vehicleCtrl.isDriving && freight.work(charCtrl.position)) {
      charCtrl.triggerInteract();
      return;
    }
    const spot = vehicleCtrl.isDriving ? null : airSpotAt(charCtrl.position);
    if (spot) {
      charCtrl.triggerInteract();
      if (spot === 'ramp') {
        ramp.toggle();
      } else if (spot === 'check-in') {
        bus.emit('toast', { message: airfield.checkIn('desk') });
      } else if (spot === 'kiosk') {
        bus.emit('toast', { message: airfield.checkIn('kiosk') });
      } else if (spot === 'cargo') {
        if (!airfield.freightWaiting) bus.emit('toast', { message: 'No freight yet. It comes in with the next flight.' });
        else if (deliveries.start(airfield.freight.id, { freight: { arrivals: airfield.arrivals, waiting: false } }).ok) airfield.freightWaiting = false;
      } else if (spot === 'baggage') {
        if (!airfield.bagWaiting) bus.emit('toast', { message: 'No bags on the carousel.' });
        else {
          airfield.bagWaiting = false;
          bus.emit('toast', { message: 'You collected your bag. Welcome back.' });
        }
      } else if (spot === 'gate' && !airfield.checkedIn) {
        bus.emit('toast', { message: 'No boarding pass yet: check in at the desk or a kiosk by the entrance.' });
      } else {
        airfield.depart(spot === 'gate' ? 'contributor_island' : 'main_city');
      }
      return;
    }
    if (vehicleAtHand()) {
      if (vehiclePanel.open) vehiclePanel.close();
      else showVehicle();
      return;
    }
    const station = vehicleCtrl.isDriving ? null : railway.stationAt(charCtrl.position);
    if (station) {
      if (railway.enter(station)) charCtrl.triggerInteract();
      else bus.emit('toast', { message: `Next train in about ${Math.ceil(railway.service(station)!.seconds / 10) * 10} seconds.` });
      return;
    }
    const driving = vehicleCtrl.isDriving;
    const ferry = transport.getNearestTerminal(charCtrl.position, 4);
    const nearBld = economy.getNearestBuilding(charCtrl.position, 8);
    const nearTerm = transport.getNearestTerminal(charCtrl.position, 6);
    const passerby = driving ? null : crowd.nearest(charCtrl.position.x, charCtrl.position.z);
    const action = contextAction({
      npc: Boolean(nearestNpc),
      ferry: Boolean(ferry?.to) && !driving,
      marker: Boolean(nearestMarker),
      collect: Boolean(nearBld && economy.getReadyCount(nearBld.id) > 0),
      terminal: Boolean(nearTerm),
      passerby: Boolean(passerby),
    });
    if (action === 'npc') {
      charCtrl.triggerInteract();
      openNpcDialogue(nearestNpc!);
    } else if (action === 'ferry') {
      const to = ferry!.to!;
      if (!rides.start(ferryRoute(to))) return;
      ferryDestination = to;
      // Look forward over the deck from the stern.
      const [[ax, az], [bx, bz]] = ferryRoute(to).path;
      camMgr.faceHeading(Math.atan2(bx - ax, bz - az));
    } else if (action === 'marker') {
      charCtrl.triggerInteract();
      selectProjectMarker(nearestMarker!);
    } else if (action === 'collect') {
      economy.collect(nearBld!.id);
    } else if (action === 'terminal') {
      const dests = transport.getDestinations(save.data.unlockedIslands);
      const unlockedNames = dests.filter((d) => d.unlocked).map((d) => d.name).join(', ');
      bus.emit('toast', { message: `${nearTerm!.name}: Available (${unlockedNames})` });
    } else if (action === 'passerby') {
      charCtrl.triggerInteract();
      crowd.greet(charCtrl.position.x, charCtrl.position.z);
      bus.emit('toast', { message: GREETINGS[passerby!.variant % GREETINGS.length]! });
    }
  }

  // Floating Work dropdown
  const workBtn = $('w-work');
  const workMenu = $('w-work-menu');
  const toggleWorkMenu = (open?: boolean) => {
    if (!workMenu || !workBtn) return;
    const next = open ?? workMenu.hidden;
    // A hidden item cannot keep focus, or be returned to when its card closes.
    if (!next && workMenu.contains(document.activeElement)) workBtn.focus({ preventScroll: true });
    workMenu.hidden = !next;
    workBtn.setAttribute('aria-expanded', String(next));
  };
  if (workMenu) {
    workMenu.replaceChildren();
    const appendMenuBtn = (titleText: string, subText: string, id?: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      if (id) btn.id = id;
      btn.setAttribute('role', 'menuitem');
      const b = document.createElement('b');
      b.textContent = titleText;
      const span = document.createElement('span');
      span.textContent = subText;
      btn.append(b, span);
      workMenu.appendChild(btn);
      return btn;
    };

    for (const dest of [
      { id: 'main_city' as const, title: 'KAIRO Central', sub: 'Main Township & Exhibits' },
      { id: 'contributor_island' as const, title: 'Contributor Island', sub: 'Opt-in Community Houses & Plots' },
    ]) {
      const btn = appendMenuBtn(dest.title, dest.sub);
      btn.addEventListener('click', () => {
        toggleWorkMenu(false);
        titleCard?.classList.add('gone');
        guideToIsland(dest.id);
      });
    }
    for (const m of markerEls) {
      if (m.pin.place === 3) continue;
      const ex = getExhibitByPinId(m.pin.id);
      const badge = ex ? `[${ex.tier}] ${ex.tierLabel}` : m.pin.kicker;
      const item = appendMenuBtn(m.pin.title, `${badge} · ${m.pin.tags.slice(0, 2).join(', ')}`);
      item.addEventListener('click', (e) => {
        toggleWorkMenu(false);
        titleCard?.classList.add('gone');
        // Keyboard only: the menu item is now hidden, so the card returns focus to the menu button.
        if (e.detail === 0) workBtn?.focus({ preventScroll: true });
        selectProjectMarker(m);
      });
    }
    appendMenuBtn('Credits', 'Open-source licences & attributions', 'w-about');
    appendMenuBtn('About KAIRO', 'Game attribution & world overview', 'w-resume');
  }
  workBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleWorkMenu();
  });
  addEventListener('click', (e) => {
    if (workMenu && !workMenu.hidden && !workMenu.contains(e.target as Node) && e.target !== workBtn) {
      toggleWorkMenu(false);
    }
  });

  // Top-level Game Nav: Build & Community
  $('w-nav-build')?.addEventListener('click', () => {
    titleCard?.classList.add('gone');
    hud.togglePanel(true);
  });
  $('w-nav-community')?.addEventListener('click', () => {
    titleCard?.classList.add('gone');
    guideToIsland('contributor_island');
  });

  // Mode Switch & Character Switch buttons
  $('w-mode-town')?.addEventListener('click', () => setMode('town'));
  $('w-mode-adv')?.addEventListener('click', () => {
    titleCard?.classList.add('gone');
    setMode('adventure');
    holdMouse();
  });
  $('w-char-switch')?.addEventListener('click', () => {
    void setCharacter(charCtrl.gender === 'male' ? 'female' : 'male').catch((error) => {
      console.error('Could not load the selected explorer:', error);
      bus.emit('toast', { message: 'The other explorer could not be loaded. Please try again.' });
    });
  });

  // Corner controls
  $('w-zin')?.addEventListener('click', () => camMgr.zoomBy(1.25));
  $('w-zout')?.addEventListener('click', () => camMgr.zoomBy(0.8));
  $('w-fit')?.addEventListener('click', () => camMgr.focusOverview());
  $('w-home')?.addEventListener('click', () => {
    if (camMgr.currentMode === 'town') focusDistrict(districts[0]);
    else camMgr.cycleThirdPersonPreset();
  });

  // Credits & About KAIRO (game-only, no résumé dump)
  $('w-about')?.addEventListener('click', () => {
    toggleWorkMenu(false);
    openPinCard({
      id: 'kairo-credits',
      place: 0,
      kicker: 'Open-Source Licences & Attributions',
      title: 'KAIRO World Credits',
      text: 'KAIRO is built with open-source 3D, physics, and web tooling. No third-party proprietary models or scraped contributor profiles are used.',
      tags: ['Three.js (MIT)', 'Rapier3D (Apache-2.0)', 'Blender 4.2 (GPL)', 'MPFB2 / MakeHuman (CC0)', 'Astro (MIT)'],
      facts: [
        ['3D Pipeline', 'Blender 4.2.9 LTS → glTF/GLB · procedural coastal township & Contributor Island'],
        ['Physics & Nav', 'Rapier3D rigid-body & capsule collision · A* grid navigation'],
        ['Contributor Data', 'Opt-in registry only (Seeded QA Sample included)'],
        ['Models, CC BY 4.0 (modified)', 'Traffic Props by Blender3D · Gravel Rally tree pack by deni_spa · SPY-HYPERSPORT by Amvall (all on Sketchfab)'],
      ],
    });
  });

  $('w-resume')?.addEventListener('click', () => {
    toggleWorkMenu(false);
    openPinCard({
      id: 'about-kairo',
      place: 0,
      kicker: 'Explore. Build. Live.',
      title: 'About KAIRO',
      text: `KAIRO is an interactive coastal township & open-world exploration game created by ${data.about.name}. Switch between Town View and Adventure Mode, run the sawmill-to-order economy, and visit Contributor Island.`,
      tags: ['Town View', 'Adventure Mode', 'Township Economy', 'Contributor Island'],
      links: [
        { label: 'GitHub', href: data.about.github },
      ],
    });
  });

  // Intro card
  $('w-start')?.addEventListener('click', () => titleCard?.classList.add('gone'));
  $('w-seework')?.addEventListener('click', () => {
    titleCard?.classList.add('gone');
    const targetPin = markerEls.find((m) => m.pin.id === 'toolkit') ?? markerEls[0];
    if (targetPin) selectProjectMarker(targetPin);
  });

  $('w-plain')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('kairo:open-menu'));
  });

  const proj = new Vector3();
  const projectToScreen = (worldPos: Vector3) => {
    proj.copy(worldPos).project(camMgr.activeCamera);
    return {
      x: (proj.x * 0.5 + 0.5) * innerWidth,
      y: (-proj.y * 0.5 + 0.5) * innerHeight,
      visible: proj.z < 1 && proj.z > -1,
    };
  };

  $('world')?.classList.add('ready');

  let prev = performance.now();
  let saveTimer = 0;
  let rafId = 0;
  let manualStepping = false;
  let simClockSec = 0;
  let trafficPaused = false;
  let pilotPreviewGroup: Group | null = null;

  let firstRenderSent = false;
  let fleetDressed = false;
  let residentsWarmupStarted = false;
  let debugApi: object | undefined;
  let debugApiPublished = false;
  let frame = { rawDtMs: 0, dt: 0, npcUpdateMs: 0 };
  /** Adds one more kind of material to the picture, until everything is drawn. */
  let addKind = () => {};
  /** Has the shaders of these meshes made, without holding up the game. */
  const prepare = (meshes: Object3D[]) => {
    const kinds = new Group();
    kinds.children = meshes; // borrowed: they stay where they are in the scene
    return renderer.compileAsync(kinds, camMgr.activeCamera, scene);
  };
  const pictures = new PictureQueue(renderer.getContext() as WebGL2RenderingContext);
  const stepFrame = (dt: number, t: number, rawDtMs: number, skipRender = false) => {
    // Input aggregation
    const forward =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) +
      joyY +
      (touchGas ? 1 : 0) -
      (touchBack ? 1 : 0);
    const right =
      (touchRight ? 1 : 0) - (touchLeft ? 1 : 0) +
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) +
      joyX;
    const wantsRun = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRun || joySprint;
    if (touchHud?.active) {
      const running = wantsRun && !vehicleCtrl.isDriving && charCtrl.speed > 3.5;
      breath = stamina(breath.level, breath.spent, running, dt);
    }
    const input: InputState = {
      forward: clamp(forward, -1, 1),
      right: clamp(right, -1, 1),
      run: wantsRun && !breath.spent,
      jump: keys.has('Space') || touchJump,
      crouch: touchCrouch,
    };

    clock.update(dt);
    economy.update(dt);
    hud.update(dt);
    // The player, the other explorer, residents and townspeople all work the doors.
    const atDoors: { id: string; x: number; y: number; z: number; radius: number }[] = [];
    const atDoor = (id: string, x: number, y: number, z: number) => {
      if (airportDoors.near(x, z)) atDoors.push({ id, x, y, z, radius: 0.35 });
    };
    atDoor('player', charCtrl.position.x, charCtrl.position.y, charCtrl.position.z);
    const [px, py, pz] = charCtrl.getPartnerTransform().position;
    atDoor('partner', px, py, pz);
    npcMgr.getAll().forEach((n, i) => atDoor(`resident:${i}`, n.position.x, n.position.y, n.position.z));
    crowd.some((x, z) => { atDoor(`crowd:${atDoors.length}`, x, 0, z); return false; });
    airportDoors.update(dt, atDoors);
    for (const leaf of airportDoors.colliders()) physWorld.syncKinematicBox(leaf.key, leaf);
    physWorld.step(dt);

    signals.update(dt);
    signalLights.update(signals.state);
    roadLights.update(clock.isNight);
    facadesAtNight(clock.isNight);
    boardsAtNight(clock.isNight);
    trafficMgr.signals = signals.state;
    npcMgr.holds = (from, to) => waitsAtKerb(CROSSINGS, signals.state, from, to);
    steerSignals();
    // The player on the line, on foot or at the wheel, stops the train.
    const hour = clock.timeOfDay;
    const arrived = railway.update(dt, airfield.flying || rides.active || fleet.aboard || boats.riding ? null : charCtrl.position, trafficPaused ? [] : trafficMgr.cars, {
      dark: hour < 5 || hour >= 19 ? 1 : hour < 7 ? (7 - hour) / 2 : hour >= 17 ? (hour - 17) / 2 : 0,
      wet: envMgr.weather === 'rain' ? 1 : 0,
    });
    const dusk = hour < 5 || hour >= 20 ? 1 : hour < 7 ? (7 - hour) / 2 : hour >= 17 ? (hour - 17) / 3 : 0;
    const inLift = metro.ride.updateLifts(dt);
    if (arrived) {
      charCtrl.alight(new Vector3(arrived.spot.x, 0.16, arrived.spot.z));
      bus.emit('toast', { message: `${arrived.name}. Mind the gap.` });
    }
    trafficMgr.crossingClosed = railway.sim.crossings.get('road')!.closed;
    const railCall = railway.announcement();
    if (railCall) bus.emit('toast', { message: railCall });
    const cabCall = railway.cab?.message();
    if (cabCall) bus.emit('toast', { message: cabCall });
    // A good stop is paid for.
    const leg = railway.cab?.finished();
    if (leg && leg.score > 0) {
      const currency = save.data.currency + Math.round(leg.score / 4);
      if (save.commit({ currency })) bus.emit('economy:changed', { currency, reputation: save.data.reputation });
    }
    cabHud.update(railway.cab, !camMgr.cabOutside);
    cockpit?.update(railway.cab, camMgr.cabOutside);
    if (!coarse) updateTrainCab(dt);
    camMgr.cab = railway.driverEye;
    driverView.update(dt, camMgr.currentMode === 'adventure' ? vehicleCtrl.activeCar : null, vehicleCtrl.forwardSpeed, input.right, minimap.takeChanged());
    touchPad?.classList.toggle('driving', vehicleCtrl.isDriving || boats.riding);
    const liveTraffic = trafficPaused ? [] : trafficMgr.update(dt, physWorld, charCtrl.position);
    const allVehicles = trafficPaused ? [] : [...vehicleSamples, ...liveTraffic];

    fleet.update(dt, pilotControls(), charCtrl.position);
    airfield.docked = STANDS.slice(3).map((x) => fleet.crafts.some((c) => c.spec.home.x === x && c.home && c.steps > 0.5));
    airfield.islandTaken = fleet.islandTaken;
    airfield.boardable = fleet.crafts.filter((c) => c.spec.category === 'commercial')
      .map((c) => (c.airborne ? null : { x: c.pose.x, z: c.pose.z, atGate: c.home && !c.moving ? c.spec.stand : null }));
    const arrivals = airfield.arrivals;
    airfield.update(dt, charCtrl.position, airside.trespassing ? charCtrl.position : null, clock.timeOfDay, envMgr.weather, camMgr.activeCamera.position);
    ramp.update(airfield.stands);
    freight.update();
    portDressing.mark(freight.current());
    freightTracker.update(freight, charCtrl.position);
    dressing.update(charCtrl.position);
    airfield.showMarks(ramp.open(airfield.stands, charCtrl.position).slice(0, 3));
    // A new load is kept the moment it lands, so a reload neither loses nor repeats one.
    if (airfield.arrivals !== arrivals) save.update({ freight: { arrivals: airfield.arrivals, waiting: true } });
    const flight = airfield.ride;
    const call = airfield.announcement();
    if (call) bus.emit('toast', { message: call });
    boats.update(dt, reduce ? seaTime.value : t, camMgr.currentMode === 'adventure'
      ? { throttle: input.forward, steer: input.right, stop: input.jump || touchHandbrake }
      : { throttle: 0, steer: 0, stop: false },
    { x: ferryBoat.group.position.x, z: ferryBoat.group.position.z, yaw: ferryBoat.group.rotation.y, halfWidth: 3.6, halfLength: 9 },
    sky.material.uniforms.uLight.value, reduce);
    const ride = rides.update(dt);
    if (flight) {
      const to = airfield.destination!;
      if (flight.done) {
        const cfg = getIslandConfig(to);
        const at = to === 'main_city' ? GATE : ISLAND_BOARD;
        charCtrl.alight(new Vector3(at.x, 0.16, at.z));
        save.update({ islandId: to });
        const badge = $('w-island-name');
        if (badge) badge.textContent = cfg.name;
        bus.emit('toast', { message: `Landed at ${cfg.name}` });
        ferryBoat.moor(to);
        airfield.moor(to);
      } else {
        charCtrl.ride(dt, { x: flight.x, y: flight.y + 2.5, z: flight.z }, flight.yaw, true);
      }
      charCtrl.updateInactivePartner(dt, nav);
    } else if (ride) {
      ferryBoat.place(ride.vehicle, ride.gangway);
      if (ride.finished) {
        const cfg = getIslandConfig(ferryDestination);
        charCtrl.alight(new Vector3(ride.player.x, ride.player.y, ride.player.z));
        save.update({ islandId: ferryDestination });
        const badge = $('w-island-name');
        if (badge) badge.textContent = cfg.name;
        bus.emit('toast', { message: `Arrived at ${cfg.name}` });
        ferryBoat.moor(ferryDestination);
        airfield.moor(ferryDestination);
        // Look back at the boat from the pier, so that its roof and funnel are never in the way.
        if (!camMgr.firstPerson) {
          camMgr.faceHeading(Math.atan2(ride.vehicle.x - ride.player.x, ride.vehicle.z - ride.player.z));
        }
      } else {
        charCtrl.ride(dt, ride.player, ride.player.yaw, ride.seated);
      }
      charCtrl.updateInactivePartner(dt, nav);
    } else if (inLift) {
      if (inLift.done) charCtrl.alight(new Vector3(inLift.spot.x, inLift.spot.y, inLift.spot.z));
      else charCtrl.ride(dt, inLift.spot, charCtrl.yaw, false, 0);
      charCtrl.updateInactivePartner(dt, nav);
    } else if (metro.ride.train) {
      // Aboard the metro: walking about in the car, or in one of its seats.
      if (!wasOnMetro) enterMetro();
      const pace = input.run ? 3.4 : 1.9;
      const [sin, cos] = [Math.sin(camMgr.adventureYaw), Math.cos(camMgr.adventureYaw)];
      const [ahead, across] = [input.forward, input.right];
      const size = Math.max(1, Math.hypot(ahead, across));
      let [wx, wz] = [((-sin * ahead + cos * across) / size) * pace, ((-cos * ahead - sin * across) / size) * pace];
      if (metroPush) {
        const { yaw } = metro.seatOf(metro.ride.train);
        [wx, wz] = [(Math.sin(yaw) * metroPush.u - Math.cos(yaw) * metroPush.v) * pace, (Math.cos(yaw) * metroPush.u + Math.sin(yaw) * metroPush.v) * pace];
      }
      const moved = metro.ride.carry(dt, wx, wz);
      camMgr.turn(metro.ride.turned);
      if ('off' in moved) charCtrl.alight(new Vector3(moved.off.x, moved.off.y, moved.off.z));
      else if (metro.ride.driving) charCtrl.ride(dt, metro.seatOf(metro.ride.train), moved.on.yaw, true);
      else charCtrl.ride(dt, moved.on, moved.on.yaw, moved.on.seated, moved.on.speed);
      charCtrl.updateInactivePartner(dt, nav);
    } else if (fleet.aboard) {
      const seat = fleet.seat!;
      charCtrl.ride(dt, seat.place, seat.yaw, !seat.standing);
      charCtrl.updateInactivePartner(dt, nav);
    } else if (boats.riding) {
      const seat = boats.seat;
      charCtrl.ride(dt, seat.place, seat.yaw, seat.seated, 0);
      charCtrl.updateInactivePartner(dt, nav);
    } else if (railway.riding) {
      const seat = railway.seat;
      charCtrl.ride(dt, seat, seat.yaw, true);
      charCtrl.updateInactivePartner(dt, nav);
    } else if (vehicleCtrl.isDriving) {
      const carPos = vehicleCtrl.update(
        dt,
        { throttle: input.forward, steer: input.right, brake: input.jump || touchHandbrake },
        nav,
        physWorld,
        { collides: (car, pose) => trafficMgr.collides(car, pose) || fleet.hitsCar(pose, footprintOf(car)) || railway.stops(pose, footprintOf(car)) },
      );
      if (carPos) {
        charCtrl.position.copy(carPos);
      }
      charCtrl.updateInactivePartner(dt, nav);
    } else if (airfield.life.lift.riding || airfield.life.mover.riding) {
      const carriage = airfield.life.lift.riding ? airfield.life.lift : airfield.life.mover;
      const arrived = carriage.update(dt);
      if (arrived === null) charCtrl.ride(dt, carriage.position, charCtrl.yaw);
      else {
        const door = carriage === airfield.life.lift ? liftDoors[arrived] : platforms[arrived]!;
        charCtrl.alight(new Vector3(door.x, door.y, door.z));
      }
      charCtrl.updateInactivePartner(dt, nav);
    } else {
      charCtrl.update(dt, nav, input, camMgr.adventureYaw, nearestNpc?.position ?? null);
    }
    if (wasOnMetro && !metro.ride.train) leaveMetro();
    railway.show(dt, charCtrl.position);
    metroHud.update(aboard() && !metro.aboard ? null : railway.cab ? null : metro.status(charCtrl.position, 'passenger'));
    // A car that was called travels empty.
    for (const carriage of [airfield.life.lift, airfield.life.mover]) if (!carriage.riding) carriage.update(dt);
    listen(dt);
    // Only the corridor test fixture pauses traffic, and it hides the cars too: nothing to walk round.
    const standing = trafficPaused ? [] : trafficMgr.standingBoxes();
    crowd.update(dt, {
      x: charCtrl.position.x, z: charCtrl.position.z, hour: clock.timeOfDay, signals: signals.state,
      crossingClosed: railway.sim.crossings.get('road')!.closed,
      vehicles: Float32Array.from(allVehicles.flatMap((v) => [v.x, v.z, v.vx, v.vz])),
      standing,
    }, camMgr.currentMode === 'adventure');
    // Only walkers and drivers are watched, and only while they are playing as one.
    const watched = aboard() || vehicleCtrl.activeCar?.airside || camMgr.currentMode !== 'adventure' ? null : charCtrl.position;
    const security = airside.update(dt, watched);
    if (security.say) bus.emit('toast', { message: security.say });
    if (security.escort) {
      if (vehicleCtrl.isDriving) {
        vehicleCtrl.exit();
        charCtrl.setDriving(false);
      }
      charCtrl.teleport(new Vector3(CHECK_IN.x + 6, 0.16, CHECK_IN.z));
    }
    const npcT0 = performance.now();
    npcMgr.update(dt, nav, charCtrl.position, allVehicles, standing);
    const npcUpdateMs = Number((performance.now() - npcT0).toFixed(2));

    const inAir = flight && !flight.done ? { x: flight.x, y: flight.y, z: flight.z, yaw: flight.yaw, reach: 2.6 } : null;
    // The bridge is a way over on foot or by car: note which side the player has reached.
    if (!aboard()) {
      const here = islandAt(charCtrl.position.x, charCtrl.position.z);
      if (here !== save.data.islandId) {
        save.update({ islandId: here });
        const badge = $('w-island-name');
        if (badge) badge.textContent = getIslandConfig(here).name;
        ferryBoat.moor(here);
        airfield.moor(here);
      }
    }
    if (boardingCar) {
      const { car, drive } = boardingCar;
      const away = Math.hypot(charCtrl.position.x - car.position.x, charCtrl.position.z - car.position.z) - VEHICLES[car.kind].halfExtents[0];
      if (away < 1.1 || (boardingCar.left -= dt) <= 0) {
        boardingCar = null;
        if (away < 5 && !vehicleCtrl.isDriving && !aboard()) {
          vehicleCtrl.enter(car);
          vehicleCtrl.idle = !drive;
          charCtrl.setDriving(true);
          bus.emit('toast', { message: drive ? `Driving the ${VEHICLES[car.kind].name}.` : 'You are at the wheel. Press E to drive.' });
        }
      }
    }
    if (vehiclePanel.open) showVehicle();
    const subject = camMgr.currentMode !== 'adventure' ? null : fleet.seated ? fleet.craft : fleet.inspecting;
    camMgr.craft.set(subject && {
      at: (p) => subject.at(p), yaw: subject.pose.yaw, view: subject.spec.view, middle: subject.spec.door.y * 0.8,
      pilot: subject.spec.pilot, passenger: subject.spec.passenger, onGround: !subject.airborne,
      role: subject === fleet.inspecting ? 'inspect' : fleet.role === 'pilot' || !subject.spec.passenger ? 'pilot' : 'seat',
      ground: (x, z) => groundAt(x, z).y,
    });
    camMgr.indoors = metro.ride.boom(charCtrl.position, camMgr.adventureYaw);
    camMgr.seated = metro.ride.seat !== null;
    camMgr.setRide(inAir ?? (boats.riding ? boats.vehicle : metro.aboard ? (metro.ride.driving ? { ...railway.seat, reach: 1.6 } : null) : railway.riding ? { ...railway.seat, reach: 1.4 } : ride && !ride.finished ? ride.vehicle : null));
    const needsThirdPerson = vehicleCtrl.isDriving || charCtrl.ragdollState !== 'inactive';
    camMgr.drivingSpeed = vehicleCtrl.isDriving ? vehicleCtrl.forwardSpeed : boats.speed;
    camMgr.lookBehind = keys.has('KeyB');
    camMgr.vehicles = camMgr.currentMode !== 'adventure' || vehicleCtrl.isDriving ? [] : trafficMgr.cars
      .filter((c) => Math.hypot(c.position.x - charCtrl.position.x, c.position.z - charCtrl.position.z) < 30)
      .map((c) => ({ ...footprintOf(c), height: VEHICLES[c.kind].halfExtents[1] * 2 })).concat(boats.riding ? [] : boats.bodies);
    // Give the pointer back when a card or the map comes up to be clicked.
    if (document.pointerLockElement && (worldMap.isOpen || $('w-card')?.classList.contains('on'))) document.exitPointerLock();
    // Aiming turns the explorer to face the way the camera looks.
    if (camMgr.aiming && !needsThirdPerson && !aboard()) charCtrl.yaw = camMgr.lookHeading;
    const inHall = indoors({ x: charCtrl.position.x, z: charCtrl.position.z });
    if (inHall && !wasInHall && camMgr.currentMode === 'adventure') camMgr.level();
    wasInHall = inHall;
    const lookPt = camMgr.update(dt, charCtrl.position, cameraColliders, needsThirdPerson);
    if (heldView) {
      camMgr.hold(heldView.from, heldView.to, heldView.fov);
      lookPt.set(...heldView.from);
    }
    const filling = districtsBuilt.fillNext(charCtrl.position.x, charCtrl.position.z);
    if (!filling && firstRenderSent) railway.layNext(charCtrl.position.x, charCtrl.position.z, prepare);
    streamWorld();
    if (airfield.paint && !fleetDressed) {
      fleetDressed = true;
      fleetScene.dress(airfield.paint);
    }
    fleetScene.update(dt, camMgr.activeCamera.position, camMgr.craft.inside ? camMgr.craft.name : null, trafficMgr);
    fleetScene.solid(physWorld);
    document.documentElement.classList.toggle('in-craft', fleet.seated && camMgr.currentMode === 'adventure');
    const flown = fleet.piloting ? fleet.craft! : null;
    const heli = flown?.spec.category === 'helicopter';
    vehiclePanel.fly(flown && camMgr.currentMode === 'adventure' ? {
      name: flown.spec.name, speed: flown.speed, height: Math.max(0, flown.pose.y - groundAt(flown.pose.x, flown.pose.z).y),
      heading: (((180 - (flown.pose.yaw * 180) / Math.PI) % 360) + 360) % 360, power: heli ? flown.spin : flown.control.throttle, rise: flown.control.rise,
      view: VIEW_NAMES[camMgr.craft.name ?? 'chase'], helicopter: heli, note: heli ? (flown.airborne || flown.spin > 0.95 ? '' : fleet.roofed ? 'Hold W to be towed out of the hangar, clear of the roof' : 'Hold ↑ to start the rotor')
        : flown.airborne ? '' : flown.control.throttle < 0.02 ? '' : flown.control.throttle < TAXI_POWER ? 'Taxi power' : 'Take-off power',
      keys: heli ? 'W S forward, back · A D turn · ↑ ↓ up, down · ← → sideways'
        : flown.airborne ? 'W S power · A D bank · ↑ ↓ climb, dive · ← → rudder · Space air brake' : 'W power · S slow, then push back · A D steer · Space brake · ↑ lift off',
    } : null);
    charCtrl.setBodyHidden(airfield.flying || (railway.riding && !metro.aboard) || metro.ride.driving || driverView.active || (fleet.seated && (camMgr.craft.inside || fleet.craft!.spec.category === 'commercial')) || camMgr.isAtEyes(needsThirdPerson));
    envMgr.eyeHeight = camMgr.craft.active ? camMgr.activeCamera.position.y : 0;
    envMgr.update(dt, t, clock, lookPt);
    skyLight.update(scene.background as Color, hemi.groundColor, dt);
    // The dome goes with the eye; from above, in Town View, there is no sky to see.
    sky.visible = camMgr.currentMode === 'adventure';
    sky.position.copy(charCtrl.position);
    sky.material.uniforms.uSky.value.copy(scene.background as Color);
    sky.material.uniforms.uCover.value = envMgr.weather === 'sunny' ? 0.45 : envMgr.weather === 'cloudy' ? 0.68 : 0.8;
    sky.material.uniforms.uLight.value = (0.1 + 0.9 * (1 - dusk)) * (envMgr.weather === 'rain' ? 0.45 : 1);
    if (!reduce) sky.material.uniforms.uTime.value = seaTime.value = t;
    sun.target.position.copy(lookPt);
    sun.position.copy(lookPt).add(new Vector3(36, 52, 28));
    updateGround(scene.background as Color, envMgr.weather === 'rain' ? 1 : 0, dt);
    sea.update(lookPt, scene.background as Color, sky.material.uniforms.uSun.value, sky.material.uniforms.uLight.value, seaTime.value);

    if (charCtrl.walking) routeGuide.update(charCtrl.position);
    else routeGuide.clear();

    if (ringAlpha > 0) {
      ringAlpha = Math.max(0, ringAlpha - dt * 0.9);
      ringMat.opacity = ringAlpha;
      destRing.scale.setScalar(1.0 + (1.0 - ringAlpha) * 0.4);
    }

    const car = vehicleCtrl.activeCar;
    const carSpeed = car ? Math.hypot(car.vx, car.vz) : 0;
    if (car) deliveries.arrive(car.position.x, car.position.z, carSpeed);
    deliveryBeacon.update(t, deliveries.active);
    deliveryTracker.update(deliveries.active, {
      x: charCtrl.position.x,
      z: charCtrl.position.z,
      car: car ? { yaw: car.yaw, speed: carSpeed } : null,
      adventure: camMgr.currentMode === 'adventure',
    });
    worldMap.tick();
    const mission = missions.getActiveMission();
    touchHud?.update({
      cab: Boolean(railway.cab),
      electric: Boolean(railway.cab?.train.plan.electric),
      trainHere: camMgr.currentMode === 'adventure' && !vehicleCtrl.isDriving && !aboard()
        && Boolean(railway.drivable(railway.stationAt(charCtrl.position))),
      mapped: camMgr.currentMode === 'adventure' && !railway.riding,
      driving: vehicleCtrl.isDriving || boats.riding,
      aboard: aboard(),
      piloting: fleet.piloting ? (fleet.craft!.spec.category === 'helicopter' ? 'heli' : 'plane') : null,
      speed: vehicleCtrl.isDriving ? vehicleCtrl.forwardSpeed : boats.speed,
      objective: touchObjective(mission),
      distance: (() => {
        const to = heading();
        return to ? Math.hypot(to.x - charCtrl.position.x, to.z - charCtrl.position.z) : null;
      })(),
      stamina: breath.level,
      spent: breath.spent,
      usable: !promptEl?.hidden && Boolean(promptEl?.textContent),
      ready: economy.anyReady(),
    });
    if (charCtrl.pathBlocked !== wasBlocked) {
      wasBlocked = charCtrl.pathBlocked;
      blockedFor = wasBlocked ? 4 : 0;
      blockedEl.textContent = wasBlocked ? 'Path blocked — choose another spot' : '';
    } else if (blockedFor > 0 && (blockedFor -= dt) <= 0) {
      blockedEl.textContent = '';
    }
    // An island is reached by setting foot on it; a single place keeps its guidance until dismissed.
    if (guideTo?.id.startsWith('island:') && !aboard() && islandAt(charCtrl.position.x, charCtrl.position.z) === guideTo.islandId) {
      guideTo = null;
      guideEl.hidden = true;
    }
    if (guideTo) {
      // With the sea in between, lead to the ferry pier first.
      const overSea = !boats.riding && islandAt(charCtrl.position.x, charCtrl.position.z) !== guideTo.islandId;
      const target = overSea ? ferryRoute(guideTo.islandId).from : guideTo;
      const away = Math.hypot(target.x - charCtrl.position.x, target.z - charCtrl.position.z);
      // Compass words match the north-up map.
      const dz = target.z - charCtrl.position.z;
      const dx = target.x - charCtrl.position.x;
      const bearing = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][
        (Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8
      ];
      const there = away < 6 ? `Arrived at ${guideTo.name}` : `${guideTo.name}: ${Math.round(away)} m ${bearing}`;
      const toPier = away < 4 ? `${guideTo.name}: board the ferry` : `${guideTo.name}: ferry pier ${Math.round(away)} m ${bearing}`;
      const text = aboard() && !boats.riding ? `${guideTo.name}: on the ${airfield.flying || fleet.aboard ? 'flight' : 'ferry'}` : overSea ? toPier : there;
      if (guideText.textContent !== text) guideText.textContent = text;
    }

    // Nearest NPC or marker proximity prompt
    nearestNpc = npcMgr.getNearest(charCtrl.position, 2.4);
    let best: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData } | null = null;
    let bestDist = 8;
    for (const m of markerEls) {
      const d = Math.hypot(charCtrl.position.x - m.anchor.position.x, charCtrl.position.z - m.anchor.position.z);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    nearestMarker = best;
    if (promptEl) {
      const ferry = transport.getNearestTerminal(charCtrl.position, 4);
      const nearCar = camMgr.currentMode === 'adventure' && !vehicleCtrl.isDriving
        ? trafficMgr.getNearestAvailable(charCtrl.position, 4.5)
        : null;
      const onMetro = metroHere();
      const atHand = vehicleAtHand();
      const facility = facilityAction();
      if (shopPanel.open && !shopAt(charCtrl.position)) shopPanel.close();
      if (boats.riding) {
        promptEl.textContent = `${boats.name} · ${Math.round(Math.abs(boats.speed) * 1.94)} knots — ${USE} to step off at a pier or beach`;
        promptEl.classList.add('on');
      } else if (boatHere()) {
        promptEl.textContent = `${USE} — Take the helm of the ${boatHere()!.spec.name.toLowerCase()}`;
        promptEl.classList.toggle('on', !card?.classList.contains('on'));
      } else if (onMetro) {
        const show = Boolean(onMetro.label) && !railway.cab && !card?.classList.contains('on');
        promptEl.textContent = show ? `${coarse ? 'Interact' : 'Press E'} — ${onMetro.label}` : '';
        promptEl.classList.toggle('on', show);
      } else if (airfield.life.lift.riding || airfield.life.mover.riding) {
        promptEl.classList.remove('on');
      } else if (facility || (isAboveGround(charCtrl.position) && !aboard())) {
        promptEl.textContent = facility ? `${USE} — ${facility.label}` : '';
        promptEl.classList.toggle('on', Boolean(facility) && !shopPanel.open && !card?.classList.contains('on'));
      } else if (fleet.walk) {
        promptEl.textContent = fleet.role === 'seated' && fleet.walk.pace ? 'On foot…' : '';
        promptEl.classList.toggle('on', false);
      } else if (fleet.aboard) {
        promptEl.textContent = `${USE} — ${fleet.craft!.travel ? 'Skip the flight' : 'Options'} · ${coarse ? 'camera' : 'C'} for another view`;
        promptEl.classList.toggle('on', !fleet.piloting && !vehiclePanel.open);
      } else if (fleet.inspecting) {
        promptEl.textContent = `Looking over the ${fleet.inspecting.spec.name} — drag to go round, ${coarse ? 'Interact' : 'E'} to finish`;
        promptEl.classList.add('on');
      } else if (vehiclePanel.open) {
        promptEl.classList.remove('on');
      } else if (atGuardPost()) {
        promptEl.textContent = `${USE} — Sign ${fleet.cleared ? 'out' : 'in'} at the air wing`;
        promptEl.classList.add('on');
      } else if (atHand && !vehicleCtrl.isDriving && !airSpotAt(charCtrl.position) && !card?.classList.contains('on')) {
        promptEl.textContent = `${USE} — ${'craft' in atHand ? atHand.craft.spec.name : RAMP_FLEET.find((v) => v.id === atHand.car.id)?.name}`;
        promptEl.classList.add('on');
      } else if (railway.riding) {
        promptEl.textContent = railway.cab ? '' : railway.ridePrompt;
        promptEl.classList.add('on');
      } else if (airfield.flying) {
        promptEl.textContent = `Flight to ${getIslandConfig(airfield.destination!).name} — ${USE} to skip`;
        promptEl.classList.add('on');
      } else if (rides.active) {
        const view = camMgr.currentMode === 'adventure' ? `, C to change view (${camMgr.rideView})` : '';
        promptEl.textContent = `Ferry to ${getIslandConfig(ferryDestination).name} — ${USE} to skip${view}`;
        promptEl.classList.add('on');
      } else if (vehicleCtrl.isDriving) {
        promptEl.textContent = coarse ? 'Driving — Exit to get out' : 'Driving — Press F to exit vehicle';
        promptEl.classList.add('on');
      } else if (nearCar && !card?.classList.contains('on')) {
        promptEl.textContent = `${coarse ? 'Interact' : 'Press F'} — Drive ${VEHICLES[nearCar.kind].name}`;
        promptEl.classList.add('on');
      } else if (ramp.jobAt(airfield.stands, charCtrl.position) && !card?.classList.contains('on')) {
        promptEl.textContent = `${USE} — ${RAMP_JOBS[ramp.jobAt(airfield.stands, charCtrl.position)!.job].do}`;
        promptEl.classList.add('on');
      } else if (freight.prompt(charCtrl.position) && !card?.classList.contains('on')) {
        promptEl.textContent = `${USE} — ${freight.prompt(charCtrl.position)![0]!.toUpperCase()}${freight.prompt(charCtrl.position)!.slice(1)}`;
        promptEl.classList.add('on');
      } else if (airSpotAt(charCtrl.position) && !card?.classList.contains('on')) {
        const spot = airSpotAt(charCtrl.position);
        promptEl.textContent = spot === 'ramp'
          ? (ramp.onShift ? `${USE} — Sign off the ramp` : `${USE} — Sign on for ramp duty`)
          : spot === 'cargo'
          ? (deliveries.active ? 'Air cargo: finish your current delivery first'
            : airfield.freightWaiting ? `${USE} — Take ${airfield.freight.title.toLowerCase()} to ${airfield.freight.place} (+${airfield.freight.coins})`
            : 'Air cargo: waiting for the next flight')
          : spot === 'baggage' ? (airfield.bagWaiting ? `${USE} — Collect your bag` : 'Baggage claim')
          : spot === 'check-in' ? (airfield.bagDropped ? 'Checked in — boarding at gate C' : airfield.checkedIn ? `${USE} — Drop a bag` : `${USE} — Check in`)
          : spot === 'kiosk' ? (airfield.checkedIn ? 'Checked in — boarding at gate C' : `${USE} — Self check-in, hand luggage only`)
          : spot === 'island' ? `${USE} — Board the flight to KAIRO Central`
          : airfield.checkedIn ? `${USE} — Board the flight to Contributor Island` : 'Gate C — check in at the desk or a kiosk first';
        promptEl.classList.add('on');
      } else if (railway.stationAt(charCtrl.position) && !card?.classList.contains('on')) {
        const service = railway.service(railway.stationAt(charCtrl.position)!)!;
        promptEl.textContent = service.open ? `${USE} — Board the ${service.train.plan.name}${railway.drivable(railway.stationAt(charCtrl.position)) && !coarse ? ' · G to drive it' : ''}` : service.seconds < 5 ? `${service.train.plan.name} arriving` : `${service.train.plan.name} in ${Math.ceil(service.seconds / 10) * 10} s`;
        promptEl.classList.add('on');
      } else if (ferry?.to && !card?.classList.contains('on')) {
        promptEl.textContent = `${USE} — Ferry to ${getIslandConfig(ferry.to).name}`;
        promptEl.classList.add('on');
      } else if (nearestNpc && !card?.classList.contains('on')) {
        promptEl.textContent = `${USE} — Talk to ${nearestNpc.def.role}`;
        promptEl.classList.add('on');
      } else if (best && !card?.classList.contains('on')) {
        promptEl.textContent = `${USE} to inspect ${best.pin.title}`;
        promptEl.classList.add('on');
      } else {
        promptEl.classList.remove('on');
      }
    }

    // Built once, on first read: the GL queries are too costly to repeat. Values that change are getters.
    const buildDebugApi = () => {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      const countMeshes = (obj: Group) => {
        let c = 0;
        obj.traverse((o) => { if (o instanceof Mesh && o.visible) c++; });
        return c;
      };

      const apiObj = {
        brand: 'KAIRO',
        tagline: 'Explore. Build. Live.',
        saveKey: 'kairo_save_v1',
        get saveVersion() { return save.data.version; },
        get saveError() { return save.lastSaveError; },
        resetSave: () => save.reset(),
        get islandId() { return save.data.islandId; },
        get hasExistingSave() { return save.hasExistingSave; },
        get migratedFrom() { return save.migratedFrom; },
        travelToIsland,
      teleportPlayer: (x: number, z: number) => charCtrl.teleport(new Vector3(x, 0.16, z)),
      setPlayerGender: (gender: 'male' | 'female') => setCharacter(gender),
      /** For browser checks: stands a resident, or parks a free car, beside the player. */
      bringToPlayer: (what: 'npc' | 'car') => {
        const { x, z } = charCtrl.position;
        if (what === 'npc') npcMgr.getAll()[0]!.position.set(x + 1.5, 0.16, z);
        else {
          const car = trafficMgr.cars.find((c) => c.kind === 'sedan' && !c.occupiedByPlayer)!;
          car.parked = true;
          car.position.set(x + 3, car.position.y, z);
        }
      },
      walkPlayerTo: (x: number, z: number) => {
        const path = nav.findPath(charCtrl.position, new Vector3(x, 0.16, z));
        charCtrl.setPath(path);
        return path.length;
      },
        inspectContributorPlot,
        customizeContributorHouse,
        township: {
          getState: () => ({
            inventory: { ...gameState.inventory },
            currency: gameState.currency,
            reputation: gameState.reputation,
            plots: { ...save.data.plots },
            completedOrders: [...save.data.completedOrders],
          }),
          processSawmill: () => township.processSawmill(),
          validatePlacement: (plotId: string, recipeId: string) => township.validatePlacement(plotId, recipeId),
          buildOnPlot: (plotId: string, recipeId: string) => township.buildOnPlot(plotId, recipeId),
          completeOrder: (orderId: string) => township.completeOrder(orderId),
        },
        deliveries: {
          start: (runId: string) => deliveries.start(runId),
          cancel: () => deliveries.cancel(),
          get active() { return deliveries.active?.id ?? null; },
        },
        validateContributorRegistry,
        isWalkable: (x: number, z: number) => !nav.isPointBlocked(x, z),
        projectWorldToScreen: (x: number, y: number, z: number) => {
          const p = projectToScreen(new Vector3(x, y, z));
          return { x: p.x, y: p.y, visible: p.visible };
        },
        get mode() { return camMgr.currentMode; },
        get firstPerson() { return camMgr.firstPerson; },
        get character() { return charCtrl.gender; },
        get isDriving() { return vehicleCtrl.isDriving; },
        get driverView() { return driverView.active; },
        get seatLook() { return camMgr.seatLook; },
        get flight() { return airfield.flight && { ...airfield.flight }; },
        get flightBoard() { return airfield.listings(); },
        get crews() { return { emergency: airfield.dispatch.emergency, ...structuredClone(airfield.dispatch.poses) }; },
        get signals() { return JUNCTIONS.map((j, i) => ({ id: j.id, state: [...signals.state.subarray(i * 4, i * 4 + 4)] })); },
        get cab() { const c = railway.cab; return c && { speed: c.train.speed, notch: c.notch, distance: c.distance, doors: c.train.doors, limit: c.limit }; },
        get metro() {
          const { ride } = metro;
          return {
            aboard: ride.aboard, driving: ride.driving, seat: ride.seat, at: ride.at, lifts: ride.lifts, live: railway.sim.live,
            trains: metro.trains.map((t) => ({ id: t.plan.id, s: t.s, speed: t.speed, phase: t.phase, stop: t.plan.stops[t.stop]!.id, doors: t.doors, pantograph: t.pantograph })),
            people: metro.passengers.people.map((p) => ({ phase: p.phase, station: p.station, place: metro.passengers.place(p) })),
          };
        },
        /** For checks: walks along (`u`) and across (`v`) the metro train the player is in. */
        metroWalk: (u: number, v: number) => { metroPush = u || v ? { u, v } : null; },
        /** For checks: holds the camera at a place, looking at another; no arguments lets it go. */
        lookFrom: (from?: [number, number, number], to?: [number, number, number], fov = 55) => { heldView = from && to ? { from, to, fov } : null; },
        /** For checks: a place on a metro platform, or any height. */
        teleportTo: (x: number, y: number, z: number) => charCtrl.teleport(new Vector3(x, y, z)),
        /** For checks: stands one of the cars at a place. */
        standCar: (x: number, z: number) => { trafficMgr.cars[0]!.position.set(x, trafficMgr.cars[0]!.position.y, z); },
        setClock: (hour: number) => { clock.timeOfDay = hour; },
        setWeather: (kind: 'sunny' | 'cloudy' | 'rain' | 'fog') => envMgr.setWeather(kind),
        get rail() { return { riding: railway.riding, barrier: railway.sim.crossings.get('road')!.barrier, cargoBarrier: railway.sim.crossings.get('cargo')!.barrier, trains: railway.sim.trains.map((t) => ({ id: t.plan.id, s: Math.round(t.s), phase: t.phase, stop: t.plan.stops[t.stop]!.id, held: t.held })) }; },
        get crowd() { return { count: crowd.count, rigged: crowd.rigged }; },
        get passengerFlight() { return airfield.ride && { ...airfield.ride }; },
        /** The boats a player can take out, and the one they are at the helm of. */
        get boats() { return {
          driving: boats.driving?.berth.id ?? null, safeSpot: boats.safeSpot,
          crafts: boats.crafts.map((c) => ({ id: c.berth.id, ...c.hull, y: c.y })),
        }; },
        placeBoat: (id: string, x: number, z: number, yaw: number) => {
          Object.assign(boats.crafts.find((c) => c.berth.id === id)!.hull, { x, z, yaw, ahead: 0, side: 0, spin: 0, power: 0 });
        },
        get fleet() { return {
          aboard: fleet.craft?.spec.id ?? null, role: fleet.role, walking: !!fleet.walk, cleared: fleet.cleared, view: camMgr.craft.name, panel: vehiclePanel.open, inspecting: fleet.inspecting?.spec.id ?? null,
          doors: fleet.doors.map((d) => [d.id, Number(d.open.toFixed(2))]),
          crafts: fleet.crafts.map((c) => ({ id: c.spec.id, state: fleet.state(c), home: c.home, steps: c.steps, spin: c.spin, speed: c.speed, gear: c.gear, travel: c.travel?.to ?? null, clear: !airspace.hits(c.spec, c.pose), ...c.pose })),
        }; },
        get isRiding() { return rides.active; },
        get rideView() { return camMgr.rideView; },
        cycleCamera: () => camMgr.cycleThirdPersonPreset(),
        /** Turns the player's camera, as dragging the mouse does; `tilt` is in pixels. */
        faceCamera: (heading: number, tilt = 0) => { camMgr.faceHeading(heading); camMgr.orbitThirdPerson(0, tilt); },
        /** Draws one frame from anywhere, for screenshots and measurements; the game's camera is unchanged. */
        viewFrom: (from: [number, number, number], to: [number, number, number], fov = 48) => {
          const eye = new PerspectiveCamera(fov, innerWidth / Math.max(1, innerHeight), 0.15, 1600);
          eye.position.set(...from);
          eye.lookAt(...to);
          sun.target.position.set(...to);
          sun.position.set(...to).add(new Vector3(36, 52, 28));
          sky.visible = true;
          sky.position.copy(eye.position);
          sea.mesh.position.set(from[0], sea.mesh.position.y, from[2]);
          renderLooks(eye, 0);
          renderer.getContext().getError();
          return { drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures };
        },
        get currency() { return gameState.currency; },
        get reputation() { return gameState.reputation; },
        get timeOfDay() { return Number(clock.timeOfDay.toFixed(2)); },
        get weather() { return envMgr.weather; },
        get activeMission() { return missions.getActiveMission()?.def.id ?? null; },
        // Published once per rendered frame, so movement and input are live by now.
        playerPlayable: true,
        get standInReady() { return charCtrl.isStandInActive; },
        get authoredAvatarReady() { return charCtrl.isAuthoredAvatarReady; },
        get detailedExplorerReady() { return charCtrl.isDetailedExplorerReady; },
        get authoredAvatarFailed() { return charCtrl.authoredAvatarFailed; },
        get ragdollState() { return charCtrl.ragdollState; },
        get clipCount() { return charCtrl.getActiveClipNames().length; },
        get morphTargets() { return charCtrl.getActiveMorphNames(); },
        triggerRagdoll: () => attachPhysics().then(() => charCtrl.triggerRagdoll()),
        get rawFrameMs() { return Number(frame.rawDtMs.toFixed(1)); },
        get simDtMs() { return Number((frame.dt * 1000).toFixed(1)); },
        get frameMs() { return Number((frame.dt * 1000).toFixed(1)); },
        get npcUpdateMs() { return frame.npcUpdateMs; },
        /** Pictures drawn so far: none are while the menu or the plain page hides the world. */
        get framesDrawn() { return renderer.info.render.frame; },
        get drawCalls() { return renderer.info.render.calls; },
        get triangles() { return renderer.info.render.triangles; },
        get geometries() { return renderer.info.memory.geometries; },
        get textures() { return renderer.info.memory.textures; },
        glRenderer,
        get meshCounts() { return {
          cityRoots: loadedRoots.reduce((s, r) => s + countMeshes(r), 0),
          npcs: countMeshes(npcMgr.group),
          characters: countMeshes(charCtrl.group),
          traffic: countMeshes(trafficMgr.group),
        }; },
        get viewYaw() { return camMgr.adventureYaw; },
        get playerPos() { return [charCtrl.position.x, charCtrl.position.y, charCtrl.position.z]; },
        get playerYaw() { return charCtrl.yaw; },
        get playerClip() { return charCtrl.getCurrentClipName(); },
        get partnerPos() { return charCtrl.getPartnerTransform().position; },
        get cars() { return trafficMgr.cars.map((c) => ({ id: c.id, pos: [Number(c.position.x.toFixed(2)), Number(c.position.z.toFixed(2))], footprint: footprintOf(c), wheelSpin: c.wheels[0]?.rotation.x ?? 0 })); },
        get npcs() { return npcMgr.getAll().map((n) => ({
          id: n.def.id,
          name: n.def.role,
          archetype: n.def.archetype,
          state: n.fsm.state,
          pos: [Number(n.position.x.toFixed(2)), Number(n.position.z.toFixed(2))],
          target: n.getCurrentTarget(),
          pathLen: n.getPathLength(),
          stuckCount: n.stuckCount,
          repathCount: n.repathCount,
          destinationsReached: n.destinationsReached,
        })); },
        setManualStepping: (enabled: boolean) => {
          manualStepping = enabled;
          if (!enabled && rafId === 0) {
            prev = performance.now();
            rafId = requestAnimationFrame(loop);
          } else if (enabled && rafId !== 0) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        walkStraightTo: (x: number, z: number) => charCtrl.setPath([new Vector3(x, 0.16, z)]),
        stepSimulation: (steps: number, fixedDt = 0.05, afterStep?: () => void) => {
          manualStepping = true;
          for (let i = 0; i < steps; i++) {
            simClockSec += fixedDt;
            stepFrame(fixedDt, simClockSec, fixedDt * 1000, i < steps - 1);
            afterStep?.();
          }
          renderer.getContext().getError(); // wait for the GPU, so automation cannot queue frames without limit
          return (window as unknown as Record<string, unknown>).__ARISUDAN_WORLD__;
        },
        setupGateACorridorFixture: () => {
          trafficPaused = true;
          trafficMgr.group.visible = false;
          npcMgr.setupCorridorTestFixture();
          camMgr.setMode('town');
          camMgr.focusPoint(4.5, 6, coarse ? 0.33 : 0.4);
          camMgr.isoTarget.set(4.5, 1.0, 6);
          camMgr.isoZoom = coarse ? 0.33 : 0.4;
          stepFrame(0.016, simClockSec, 16);
          return (window as unknown as Record<string, unknown>).__ARISUDAN_WORLD__;
        },
        loadGlbSmokeTest: async (url: string) => {
          if (pilotPreviewGroup) {
            scene.remove(pilotPreviewGroup);
            pilotPreviewGroup = null;
          }
          const gltf = await loader.loadAsync(url);
          const root = gltf.scene;
          let meshCount = 0;
          let totalVerts = 0;
          let withNormals = 0;
          let withUVs = 0;
          const materialNames: string[] = [];
          const externalTextures: string[] = [];
          root.traverse((obj) => {
            if (obj instanceof Mesh) {
              meshCount++;
              obj.castShadow = true;
              obj.receiveShadow = true;
              const pos = obj.geometry.getAttribute('position');
              if (pos) totalVerts += pos.count;
              if (obj.geometry.getAttribute('normal')) withNormals++;
              if (obj.geometry.getAttribute('uv')) withUVs++;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m?.name && !materialNames.includes(m.name)) materialNames.push(m.name);
                const std = m as MeshStandardMaterial;
                for (const mapKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
                  const tex = std?.[mapKey];
                  const src = (tex?.image as { src?: string } | undefined)?.src;
                if (src) externalTextures.push(src);
                }
              }
            }
          });
          const bbox = new Box3().setFromObject(root);
          const size = new Vector3();
          bbox.getSize(size);
          pilotPreviewGroup = new Group();
          pilotPreviewGroup.name = 'GlbSmokeTestPreview';
          pilotPreviewGroup.add(root);
          pilotPreviewGroup.position.set(1.5, 0.25, 2.5);
          scene.add(pilotPreviewGroup);
          camMgr.setMode('town');
          camMgr.focusPoint(1.5, 2.5, 1.55);
          camMgr.isoTarget.set(1.5, 0.4, 2.5);
          camMgr.isoZoom = 1.55;
          camMgr.update(0.1, charCtrl.position, cameraColliders);
          renderer.render(scene, camMgr.activeCamera);
          return {
            url,
            meshCount,
            totalVerts,
            withNormals,
            withUVs,
            materialNames,
            externalTextures,
            boundsSize: [Number(size.x.toFixed(3)), Number(size.y.toFixed(3)), Number(size.z.toFixed(3))],
            animations: gltf.animations.length,
          };
        },
      };
      // Hooks that move things about are for the QA scripts only, which open the page with `?qa`.
      // Defined by descriptor, so that `townspeople` stays a live getter.
      if (new URLSearchParams(location.search).has('qa')) Object.defineProperties(apiObj, Object.getOwnPropertyDescriptors({
        get townspeople() { return crowd.positions(); },
        /** Leaves a car standing where a browser check wants one. */
        parkCar: (id: string, x: number, z: number, yaw: number) => {
          const car = trafficMgr.cars.find((c) => c.id === id);
          if (!car) return false;
          car.parked = true;
          car.vx = car.vz = 0;
          car.position.x = x;
          car.position.z = z;
          car.yaw = yaw;
          car.group.position.copy(car.position);
          car.group.rotation.y = yaw;
          return true;
        },
        /** Puts the town camera over a spot, for a picture of it. */
        lookAt: (x: number, z: number, zoom: number) => {
          camMgr.setMode('town');
          camMgr.focusPoint(x, z, zoom);
          camMgr.isoTarget.set(x, 1, z);
          camMgr.isoZoom = zoom;
        },
      }));
      return apiObj;
    };
    frame = { rawDtMs, dt, npcUpdateMs };
    if (!debugApiPublished) {
      debugApiPublished = true;
      for (const name of ['__KAIRO__', '__ARISUDAN_WORLD__']) {
        Object.defineProperty(window, name, { configurable: true, get: () => (debugApi ??= buildDebugApi()) });
      }
    }

    // Periodic save
    saveTimer += dt;
    if (saveTimer > 1.5) {
      saveTimer = 0;
      const partnerT = charCtrl.getPartnerTransform();
      // A game saved mid-crossing resumes at the pier it left from.
      // A game saved in the air resumes where the flight was boarded.
      const boarded = airfield.destination === 'contributor_island' ? GATE : ISLAND_BOARD;
      const at = airfield.flying ? { x: boarded.x, y: 0.16, z: boarded.z } : fleet.safeSpot ?? boats.safeSpot ?? carriageDoor() ?? rides.departure ?? (railway.safeSpot ? { x: railway.safeSpot.x, y: railway.safeSpot.y ?? 0.16, z: railway.safeSpot.z } : charCtrl.position);
      save.update({
        position: [
          Number(at.x.toFixed(2)),
          Number(at.y.toFixed(2)),
          Number(at.z.toFixed(2)),
        ],
        yaw: Number(charCtrl.yaw.toFixed(2)),
        partnerPosition: partnerT.position,
        partnerYaw: partnerT.yaw,
        timeOfDay: Number(clock.timeOfDay.toFixed(2)),
        weather: envMgr.weather,
        doors: airportDoors.system.serialize(),
      });
    }

    if (!skipRender) {
      if (firstRenderSent) {
        renderer.shadowMap.autoUpdate = true;
        // Beside a picture that takes a second, preparing a few more kinds hardly shows.
        for (let i = pictures.slow ? 3 : 1; i > 0; i--) addKind();
      } else {
        scene.updateMatrixWorld();
        addKind = drawByKinds(scene, charCtrl.position, prepare);
      }
      renderLooks(camMgr.activeCamera, dt);
      if (!firstRenderSent) {
        firstRenderSent = true;
        try { performance.mark('kairo:first-scene-render'); } catch {}
        document.dispatchEvent(new CustomEvent('kairo:first-render'));
        setTimeout(() => void attachPhysics(), 0);
        const warmResidents = () => {
          if (residentsWarmupStarted) return;
          residentsWarmupStarted = true;
          const upgradeExplorer = () => void charCtrl.upgradeMaleExplorer(prepare).catch((error) => {
            console.error('Detailed explorer failed to load; keeping the light one:', error);
          });
          upgradeExplorer(); // a male player: at once, alongside the companion
          void (async () => {
            // Stream the inactive player rig first, but keep it invisible until selected.
            setBootPhase('Streaming your second explorer in the background…');
            try {
              await charCtrl.preloadInactiveGender();
              document.dispatchEvent(new CustomEvent('kairo:companion-ready'));
              upgradeExplorer(); // a female player: the male companion has only now arrived
            } catch (error) {
              console.error('Inactive explorer preload failed:', error);
              document.dispatchEvent(new CustomEvent('kairo:companion-error'));
            }

            // Resident archetypes are batched after the companion to avoid competing GLB decodes.
            setBootPhase('Bringing residents into the township…');
            try {
              await npcMgr.init(baseUrl, requestedNpcs, (loaded, total) => {
                document.dispatchEvent(new CustomEvent('kairo:residents-progress', { detail: { loaded, total } }));
              });
              npcMgr.addResidents([...PASSENGERS, ...CROSSERS]);
              void scenery.load(loader, cleanBase);
              // The modelled trains can wait too: plain carriages run until they arrive.
              void railway.load(loader, cleanBase);
              void dressing.load(loader, cleanBase);
              airfield.airport.populate = async () => (await loader.loadAsync(`${cleanBase}/models/npcs/travellers.glb`)).scene;
              crowd.useRigs(npcMgr.bundles);
              crowd.start(buildCrowdGrid(nav.getObstacles()));
              document.dispatchEvent(new CustomEvent('kairo:residents-ready'));
              bus.emit('toast', { message: 'Residents have joined the township' });
            } catch (error) {
              console.error('Resident background loading failed:', error);
              document.dispatchEvent(new CustomEvent('kairo:residents-error'));
            }
          })();
        };
        const idleWindow = window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number };
        if (idleWindow.requestIdleCallback) idleWindow.requestIdleCallback(warmResidents, { timeout: 2200 });
        else window.setTimeout(warmResidents, 1100);
      }
    }

    // District pills (Town View only)
    const showPills = camMgr.currentMode === 'town' && camMgr.isoZoom < (coarse ? 0.26 : 0.4);
    for (const { el, d } of districtPills) {
      const p = projectToScreen(d.pillPos);
      const cx = clamp(p.x, 76, innerWidth - 76);
      const cy = clamp(p.y, 70, innerHeight - 70);
      el.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
      el.style.opacity = showPills && p.visible ? '1' : '0';
      el.style.pointerEvents = showPills && p.visible ? 'auto' : 'none';
    }

    for (const { el, anchor } of markerEls) {
      const p = projectToScreen(anchor.position);
      if (metro.ride.aboard) p.visible = false; // pins would show through the carriage
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      el.style.opacity = p.visible ? '1' : '0';
      el.style.pointerEvents = p.visible ? 'auto' : 'none';
    }
  };

  const loop = (now: number) => {
    if (manualStepping) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(loop);
    const rawDtMs = now - prev;
    prev = now;
    // An upright phone holds the world still, once there has been a first picture of it.
    if (touchHud?.blocked && firstRenderSent) return;
    // Never negative: the first frame is stamped with when it was due, before a long load ended.
    const dt = Math.max(0, Math.min(0.08, rawDtMs / 1000));
    const t = now / 1000;
    // Behind the menu or the plain page nothing is seen, and pictures drawn there only pile up in the
    // graphics process: coming back then froze for as long as it took to work through them.
    const hidden = firstRenderSent && !document.documentElement.classList.contains('world-on');
    const draw = !hidden && pictures.hasRoom(performance.now());
    stepFrame(dt, t, rawDtMs, !draw);
    if (draw) pictures.add(performance.now());
  };
  rafId = requestAnimationFrame(loop);

  addEventListener('pagehide', (e) => {
    // A page kept in the back/forward cache is shown again as it is, so keep it alive.
    if (e.persisted) return;
    cancelAnimationFrame(rafId);
    sea.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    charCtrl.dispose();
    npcMgr.dispose();
    signals.dispose();
    contribIsland.dispose();
    for (const root of loadedRoots) {
      root.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else if (m) m.dispose();
        }
      });
    }
    renderer.dispose();
  });
}
