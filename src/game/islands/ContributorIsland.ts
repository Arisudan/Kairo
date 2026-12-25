import { CITY_MODEL_SCALE, worldY } from '../world/scale.ts';
import * as THREE from 'three';
import {
  CONTRIBUTOR_PLOTS,
  HOUSE_ACCENT_HEX,
  type HouseAccent,
  type HouseStyle,
} from '../../data/contributorRegistry';
import { TOWN_PLOTS } from '../economy/TownshipManager';
import { ISLAND_OFFSET } from '../world/land.ts';

export interface ContributorIslandHandle {
  group: THREE.Group;
  plotAnchors: { houseId: string; label: string; position: THREE.Vector3 }[];
  updateHouseStyle: (style: HouseStyle, accent: HouseAccent) => void;
  updateTownPlot: (plotId: string, buildingId: string | null) => void;
  /** Buildings made in code that the player must not walk through. */
  collisionRoots: () => THREE.Object3D[];
  dispose: () => void;
}

function makeBox(
  w: number,
  h: number,
  d: number,
  color: number,
  roughness = 0.78,
  metalness = 0.05,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildContributorHouseMesh(style: HouseStyle, accent: HouseAccent): THREE.Group {
  const root = new THREE.Group();
  root.name = 'ContributorHouse_Sample';
  const accentHex = HOUSE_ACCENT_HEX[accent]?.hex ?? 0xc84b31;

  // Stone plinth
  const plinth = makeBox(2.5, 0.22, 2.1, 0x8d887e, 0.88);
  plinth.position.y = 0.11;
  root.add(plinth);

  if (style === 'cottage') {
    const body = makeBox(2.15, 1.35, 1.75, 0xf2ead9, 0.75);
    body.position.y = 0.22 + 0.675;
    root.add(body);

    // Pitched roof (two sloped halves via rotated boxes)
    const roofL = makeBox(2.35, 0.14, 1.25, accentHex, 0.68);
    roofL.position.set(0, 1.88, -0.45);
    roofL.rotation.x = 0.52;
    root.add(roofL);

    const roofR = makeBox(2.35, 0.14, 1.25, accentHex, 0.68);
    roofR.position.set(0, 1.88, 0.45);
    roofR.rotation.x = -0.52;
    root.add(roofR);

    // Ridge beam
    const ridge = makeBox(2.38, 0.12, 0.18, accentHex, 0.65);
    ridge.position.set(0, 2.2, 0);
    root.add(ridge);
  } else if (style === 'modern') {
    const lower = makeBox(2.25, 1.15, 1.85, 0xe8e2d5, 0.7);
    lower.position.y = 0.22 + 0.575;
    root.add(lower);

    const upper = makeBox(1.6, 0.85, 1.45, 0xd8d0c1, 0.68);
    upper.position.set(-0.2, 1.37 + 0.425, 0);
    root.add(upper);

    const trim = makeBox(2.35, 0.12, 1.95, accentHex, 0.55, 0.15);
    trim.position.set(0, 1.4, 0);
    root.add(trim);

    const topCap = makeBox(1.74, 0.1, 1.58, accentHex, 0.55, 0.15);
    topCap.position.set(-0.2, 2.25, 0);
    root.add(topCap);
  } else {
    // studio: Harbour Loft
    const body = makeBox(2.2, 1.65, 1.8, 0xede6d8, 0.72);
    body.position.y = 0.22 + 0.825;
    root.add(body);

    const roof = makeBox(2.4, 0.14, 2.05, accentHex, 0.62);
    roof.position.set(0, 1.98, 0);
    roof.rotation.z = -0.14;
    root.add(roof);

    const skylight = makeBox(0.95, 0.18, 0.85, 0x8dc2d9, 0.2, 0.25);
    skylight.position.set(0.25, 2.05, 0);
    skylight.rotation.z = -0.14;
    root.add(skylight);
  }

  // Door & windows
  const door = makeBox(0.46, 0.86, 0.08, accentHex, 0.65);
  door.position.set(0, 0.65, 0.9);
  root.add(door);

  for (const wx of [-0.66, 0.66]) {
    const win = makeBox(0.42, 0.42, 0.08, 0x7cb7d4, 0.22, 0.2);
    win.position.set(wx, 0.95, 0.9);
    root.add(win);
  }

  // Porch lantern
  const lantern = makeBox(0.12, 0.16, 0.12, 0xffd57e, 0.35);
  lantern.position.set(0.36, 1.05, 0.96);
  root.add(lantern);

  return root;
}

function buildTownBuildingMesh(buildingId: string): THREE.Group {
  const g = new THREE.Group();
  g.name = `TownBuilt_${buildingId}`;
  if (buildingId === 'town_workshop') {
    const base = makeBox(2.0, 0.18, 1.7, 0x7d786e, 0.86);
    base.position.y = 0.09;
    g.add(base);

    const hall = makeBox(1.75, 1.15, 1.4, 0xd8b27c, 0.72);
    hall.position.y = 0.18 + 0.575;
    g.add(hall);

    const roof = makeBox(1.92, 0.14, 1.56, 0xc84b31, 0.66);
    roof.position.y = 1.4;
    g.add(roof);

    const awning = makeBox(1.2, 0.08, 0.48, 0x2c6e7a, 0.6);
    awning.position.set(0, 1.02, 0.86);
    awning.rotation.x = 0.22;
    g.add(awning);

    const stack = makeBox(0.24, 0.55, 0.24, 0x5c574f, 0.82);
    stack.position.set(0.55, 1.72, -0.35);
    g.add(stack);
  } else {
    const base = makeBox(1.85, 0.16, 1.6, 0x7d786e, 0.86);
    base.position.y = 0.08;
    g.add(base);

    const body = makeBox(1.55, 1.05, 1.3, 0xf0e7d5, 0.74);
    body.position.y = 0.16 + 0.525;
    g.add(body);

    const roof = makeBox(1.75, 0.2, 1.48, 0x2c6e7a, 0.64);
    roof.position.y = 1.3;
    g.add(roof);
  }
  return g;
}

export function buildContributorIsland(scene: THREE.Scene): ContributorIslandHandle {
  const group = new THREE.Group();
  group.name = 'ContributorIslandRoot';
  // Everything below is laid out at diorama size; the group is enlarged like the city models.
  group.scale.setScalar(CITY_MODEL_SCALE);
  group.position.y = worldY(0);
  /** Plot coordinates are in metres; inside the group they are diorama units. */
  const local = (metres: number) => metres / CITY_MODEL_SCALE;

  // The island's own parts, laid out where it first stood and moved out to sea together.
  // The town plots further down belong to KAIRO Central and stay where they are.
  const isle = new THREE.Group();
  isle.name = 'ContributorIsle';
  isle.position.set(local(ISLAND_OFFSET.x), 0, local(ISLAND_OFFSET.z));
  group.add(isle);

  // 1. Jetty on the west shore, where the ferry from the harbour ties up
  const jetty = makeBox(4.2, 0.18, 1.5, 0xb88b5a, 0.8);
  jetty.position.set(22.5, 0.09, 4.3);
  jetty.name = 'ContributorIsland_Jetty';
  isle.add(jetty);
  for (const bx of [20.8, 22.5, 24.0]) {
    for (const bz of [3.7, 4.9]) {
      const pile = makeBox(0.18, 0.9, 0.18, 0x6d4b2f, 0.85);
      pile.position.set(bx, -0.32, bz);
      isle.add(pile);
    }
  }

  // 2. Contributor Island landmass (x: 24.4..37.2, z: -3.0..7.2)
  const stoneBase = makeBox(13.0, 0.64, 10.4, 0x8a8378, 0.9);
  stoneBase.position.set(30.8, -0.24, 2.1);
  stoneBase.name = 'ContributorIsland_Base';
  isle.add(stoneBase);

  const turf = makeBox(12.4, 0.14, 9.8, 0x739c58, 0.88);
  turf.position.set(30.8, 0.11, 2.1);
  turf.name = 'ContributorIsland_Turf';
  isle.add(turf);

  // Promenade walkway from bridge across Contributor Island
  const promenade = makeBox(10.6, 0.04, 1.7, 0xd8cfc0, 0.85);
  promenade.position.set(29.8, 0.18, 4.3);
  promenade.name = 'ContributorIsland_Promenade';
  isle.add(promenade);

  const northPath = makeBox(1.5, 0.04, 4.4, 0xd8cfc0, 0.85);
  northPath.position.set(30.0, 0.18, 2.1);
  isle.add(northPath);

  // Plaza sign / welcome arch
  const signPostL = makeBox(0.12, 1.35, 0.12, 0x4b3b2c, 0.8);
  signPostL.position.set(25.1, 0.75, 3.45);
  const signPostR = makeBox(0.12, 1.35, 0.12, 0x4b3b2c, 0.8);
  signPostR.position.set(25.1, 0.75, 5.15);
  const signBoard = makeBox(0.16, 0.42, 1.9, 0x2c6e7a, 0.55);
  signBoard.position.set(25.1, 1.45, 4.3);
  isle.add(signPostL, signPostR, signBoard);

  // Trees & benches
  for (const [tx, tz] of [
    [25.6, -1.6],
    [35.8, -1.5],
    [35.6, 5.8],
    [26.2, 6.1],
  ] as [number, number][]) {
    const trunk = makeBox(0.24, 0.9, 0.24, 0x6f4d32, 0.85);
    trunk.position.set(tx, 0.55, tz);
    const crown = makeBox(1.15, 1.15, 1.15, 0x4e7c44, 0.85);
    crown.position.set(tx, 1.4, tz);
    isle.add(trunk, crown);
  }

  // 3. Contributor Plots + Sample House
  const plotAnchors: { houseId: string; label: string; position: THREE.Vector3 }[] = [];
  const houseHolder = new THREE.Group();
  houseHolder.position.set(28.0, 0.16, 1.0);
  isle.add(houseHolder);

  let currentHouse: THREE.Group | null = buildContributorHouseMesh('cottage', 'terracotta');
  houseHolder.add(currentHouse);

  for (const p of CONTRIBUTOR_PLOTS) {
    const px = local(p.position[0] - ISLAND_OFFSET.x);
    const pz = local(p.position[2] - ISLAND_OFFSET.z);
    const pad = makeBox(2.8, 0.05, 2.3, p.houseId === 'plot_contrib_01' ? 0xc7bea9 : 0xb5ad9a, 0.85);
    pad.position.set(px, 0.18, pz);
    pad.name = `PlotPad_${p.houseId}`;
    isle.add(pad);

    if (p.houseId !== 'plot_contrib_01') {
      // Open plot corner stakes
      for (const [ox, oz] of [
        [-1.2, -0.95],
        [1.2, -0.95],
        [-1.2, 0.95],
        [1.2, 0.95],
      ]) {
        const stake = makeBox(0.1, 0.36, 0.1, 0xc84b31, 0.7);
        stake.position.set(px + ox, 0.34, pz + oz);
        isle.add(stake);
      }
    }

    plotAnchors.push({
      houseId: p.houseId,
      label: p.label,
      position: new THREE.Vector3(p.position[0], p.position[1], p.position[2]),
    });
  }

  // 4. Township Plots on KAIRO Central
  const townPlotMeshes = new Map<string, THREE.Group>();
  for (const tp of TOWN_PLOTS) {
    const padColor = tp.waterBlocked ? 0x2f6c80 : 0xc5bba6;
    const pad = makeBox(2.3, 0.05, 1.9, padColor, 0.86);
    pad.position.set(local(tp.position[0]), tp.waterBlocked ? -0.02 : 0.18, local(tp.position[2]));
    pad.name = `TownPlotPad_${tp.id}`;
    group.add(pad);

    if (!tp.waterBlocked) {
      for (const [ox, oz] of [
        [-1.0, -0.8],
        [1.0, -0.8],
        [-1.0, 0.8],
        [1.0, 0.8],
      ]) {
        const post = makeBox(0.09, 0.3, 0.09, 0xd99b26, 0.7);
        post.position.set(local(tp.position[0]) + ox, 0.32, local(tp.position[2]) + oz);
        group.add(post);
      }
    }
  }

  scene.add(group);

  const disposeObject = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat.dispose());
      }
    });
  };

  return {
    group,
    plotAnchors,
    collisionRoots: () => [houseHolder, ...townPlotMeshes.values()],
    updateHouseStyle: (style: HouseStyle, accent: HouseAccent) => {
      if (currentHouse) {
        houseHolder.remove(currentHouse);
        disposeObject(currentHouse);
      }
      currentHouse = buildContributorHouseMesh(style, accent);
      houseHolder.add(currentHouse);
    },
    updateTownPlot: (plotId: string, buildingId: string | null) => {
      const existing = townPlotMeshes.get(plotId);
      if (existing) {
        group.remove(existing);
        disposeObject(existing);
        townPlotMeshes.delete(plotId);
      }
      if (!buildingId) return;
      const def = TOWN_PLOTS.find((p) => p.id === plotId);
      if (!def || def.waterBlocked) return;
      const built = buildTownBuildingMesh(buildingId);
      built.userData.plotId = plotId;
      built.position.set(local(def.position[0]), def.position[1], local(def.position[2]));
      group.add(built);
      townPlotMeshes.set(plotId, built);
    },
    dispose: () => {
      scene.remove(group);
      disposeObject(group);
    },
  };
}
