import { Group, Mesh, PlaneGeometry, Vector3 } from 'three';
import {
  buildAcademicHall,
  buildBrickStudio,
  buildEngineeringHQ,
  buildPersonalResidence,
  buildResearchLab,
  buildRoboticsHangar,
  buildRoundedCornerBuilding,
} from './buildings';
import { createPaletteMaterials, type PaletteMaterials } from './materials';
import {
  box,
  createBench,
  createCalibrationTarget,
  createDistrictBase,
  createDroneTestCage,
  createIntersection,
  createPlanter,
  createQuadrotor,
  createRoad,
  createStreetlight,
  createTree,
  createVehicle,
  createWorkstation,
  shadow,
} from './urban';

export type DistrictDef = {
  id: string;
  name: string;
  subtitle: string;
  center: Vector3;
  zoom: number;
};

export type MarkerAnchor = {
  pinId: string;
  position: Vector3;
  districtId: string;
};

export type CityWorld = {
  group: Group;
  mats: PaletteMaterials;
  districts: DistrictDef[];
  markers: MarkerAnchor[];
  update: (t: number, dt: number) => void;
  dispose: () => void;
};

function createHelipad(mats: PaletteMaterials): Group {
  const g = new Group();
  g.add(box(3.2, 0.05, 3.2, mats.concreteDark, 0, 0.145, 0));
  g.add(box(2.85, 0.02, 0.12, mats.accentGold, 0, 0.17, 1.4));
  g.add(box(2.85, 0.02, 0.12, mats.accentGold, 0, 0.17, -1.4));
  g.add(box(0.12, 0.02, 2.85, mats.accentGold, 1.4, 0.17, 0));
  g.add(box(0.12, 0.02, 2.85, mats.accentGold, -1.4, 0.17, 0));
  g.add(box(0.18, 0.02, 1.2, mats.roadLine, -0.42, 0.175, 0));
  g.add(box(0.18, 0.02, 1.2, mats.roadLine, 0.42, 0.175, 0));
  g.add(box(1.0, 0.02, 0.18, mats.roadLine, 0, 0.175, 0));
  return shadow(g, false, true);
}

export function createCity(_fullCity = true): CityWorld {
  const mats = createPaletteMaterials();
  const group = new Group();
  const markers: MarkerAnchor[] = [];
  const animatedCars: { mesh: Group; axis: 'x' | 'z'; min: number; max: number; speed: number; phase: number }[] = [];
  const hoverDrones: { mesh: Group; baseY: number; phase: number }[] = [];

  // Calm architectural water surrounding the unified city peninsula
  const waterMesh = new Mesh(new PlaneGeometry(420, 420), mats.water);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.32;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // =========================================================
  // UNIFIED MINIATURE CITY PENINSULA (41 x 27.5 units)
  // =========================================================
  group.add(createDistrictBase(41.0, 27.5, mats, mats.stonePlaza));

  // Continuous Main East-West Boulevard (z = 0.0) & North-South Avenues (x = -6.8, x = 6.8)
  const mainAve = createRoad(40.6, 2.1, mats, 'x', true);
  mainAve.position.set(0, 0.01, 0);
  group.add(mainAve);

  const westAve = createRoad(27.1, 2.0, mats, 'z', true);
  westAve.position.set(-6.8, 0.01, 0);
  group.add(westAve);

  const eastAve = createRoad(27.1, 2.0, mats, 'z', true);
  eastAve.position.set(6.8, 0.01, 0);
  group.add(eastAve);

  // Proper 4-way intersections
  for (const ix of [-6.8, 6.8]) {
    const inter = createIntersection(2.2, mats);
    inter.position.set(ix, 0.015, 0);
    group.add(inter);
  }

  // Streetlights along main boulevard
  for (const lx of [-16.5, -11.5, -3.5, 3.5, 11.5, 16.5]) {
    const sl = createStreetlight(mats);
    sl.position.set(lx, 0.15, -1.32);
    sl.rotation.y = Math.PI / 2;
    group.add(sl);
  }
  for (const lz of [-9.5, -4.5, 4.5, 9.5]) {
    for (const sx of [-5.5, 5.5]) {
      const sl = createStreetlight(mats);
      sl.position.set(sx, 0.15, lz);
      sl.rotation.y = sx > 0 ? Math.PI : 0;
      group.add(sl);
    }
  }

  // Continuous avenue traffic
  const carA = createVehicle('sedan', 0x355c7d, mats);
  carA.position.set(-10, 0.17, 0.48);
  group.add(carA);
  animatedCars.push({ mesh: carA, axis: 'x', min: -18.5, max: 18.5, speed: 1.35, phase: 0 });

  const carB = createVehicle('van', 0xe8e2d5, mats);
  carB.position.set(8, 0.17, -0.48);
  carB.rotation.y = Math.PI;
  group.add(carB);
  animatedCars.push({ mesh: carB, axis: 'x', min: -18.5, max: 18.5, speed: -1.1, phase: 11.0 });

  const carC = createVehicle('sedan', 0xc24834, mats);
  carC.position.set(7.25, 0.17, -6);
  carC.rotation.y = Math.PI / 2;
  group.add(carC);
  animatedCars.push({ mesh: carC, axis: 'z', min: -12.0, max: 12.0, speed: 1.0, phase: 4.5 });

  // =========================================================
  // 01 — ENGINEERING DISTRICT (North-Center: x: 0, z: -7.2)
  // =========================================================
  const hq = buildEngineeringHQ(mats);
  hq.position.set(-0.4, 0.15, -9.0);
  group.add(hq);

  const cornerStudio = buildRoundedCornerBuilding(mats, mats.accentBlue);
  cornerStudio.position.set(3.2, 0.15, -3.5);
  group.add(cornerStudio);

  const engPark = box(3.6, 0.05, 4.2, mats.grass, -3.4, 0.145, -4.6);
  engPark.receiveShadow = true;
  group.add(engPark);
  for (let i = 0; i < 4; i++) {
    group.add(box(0.45, 0.025, 0.35, mats.sidewalk, -4.2 + i * 0.55, 0.17, -3.2 - i * 0.6));
  }
  const bEng = createBench(mats);
  bEng.position.set(-1.1, 0.15, -3.0);
  group.add(bEng);
  const pEng = createPlanter(1.7, 0.45, mats, false);
  pEng.position.set(-0.4, 0.15, -5.8);
  group.add(pEng);

  const introDrone = createQuadrotor(mats, 1.05);
  introDrone.position.set(-1.2, 2.35, -3.4);
  group.add(introDrone);
  hoverDrones.push({ mesh: introDrone, baseY: 2.35, phase: 0.4 });

  // =========================================================
  // 02 — ROBOTICS & UAV SIGNATURE DISTRICT (North-East: x: 13.8, z: -7.2)
  // =========================================================
  const hangar = buildRoboticsHangar(mats);
  hangar.position.set(13.6, 0.15, -9.6);
  group.add(hangar);

  const helipad = createHelipad(mats);
  helipad.position.set(10.8, 0.02, -4.2);
  group.add(helipad);

  // Large, unmistakable Drone 1.5 quadrotor on helipad
  const drone15 = createQuadrotor(mats, 1.5);
  drone15.position.set(10.8, 0.2, -4.2);
  drone15.rotation.y = 0.4;
  group.add(drone15);

  // Properly modelled netted Drone Test Cage with hovering UAV
  const testCage = createDroneTestCage(mats);
  testCage.position.set(15.8, 0.02, -4.3);
  group.add(testCage);

  const cageDrone = createQuadrotor(mats, 1.25);
  cageDrone.position.set(15.8, 1.05, -4.3);
  group.add(cageDrone);
  hoverDrones.push({ mesh: cageDrone, baseY: 1.05, phase: 1.8 });

  // Engineering workstation & equipment rack (droneforge-toolkit)
  const workstation = createWorkstation(mats);
  workstation.position.set(10.8, 0.15, -7.8);
  workstation.rotation.y = Math.PI / 4;
  group.add(workstation);

  // Autonomous UGV rover + sensor calibration target
  const rover1 = createVehicle('rover', 0xd9a13b, mats);
  rover1.position.set(13.2, 0.16, -3.5);
  rover1.rotation.y = -0.35;
  group.add(rover1);

  const cal1 = createCalibrationTarget(mats);
  cal1.position.set(13.4, 0.15, -6.2);
  cal1.rotation.y = -0.3;
  group.add(cal1);

  const gcsVan = createVehicle('van', 0x2c3038, mats);
  gcsVan.position.set(18.0, 0.17, -8.5);
  gcsVan.rotation.y = Math.PI / 2;
  group.add(gcsVan);

  // =========================================================
  // 03 — RESEARCH DISTRICT (South-East: x: 13.8, z: 7.2)
  // =========================================================
  const cvLab = buildResearchLab(mats);
  cvLab.position.set(14.5, 0.15, 6.2);
  group.add(cvLab);

  const auxLab = buildBrickStudio(mats, 2);
  auxLab.position.set(16.8, 0.15, 10.6);
  auxLab.scale.setScalar(0.88);
  group.add(auxLab);

  // Calibration courtyard
  group.add(box(4.2, 0.05, 4.4, mats.grass, 10.8, 0.145, 7.2));
  const rover2 = createVehicle('rover', 0x3a6a8c, mats);
  rover2.position.set(10.8, 0.16, 7.2);
  rover2.rotation.y = 0.7;
  group.add(rover2);

  const cal2 = createCalibrationTarget(mats);
  cal2.position.set(10.2, 0.15, 5.2);
  cal2.rotation.y = 0.5;
  group.add(cal2);

  // =========================================================
  // 04 — OPEN-SOURCE DISTRICT (South-Center: x: 0, z: 7.2)
  // =========================================================
  const ossStudio = buildBrickStudio(mats, 3);
  ossStudio.position.set(-2.2, 0.15, 6.2);
  group.add(ossStudio);

  const cafeCorner = buildRoundedCornerBuilding(mats, mats.accentRed);
  cafeCorner.position.set(2.4, 0.15, 7.6);
  group.add(cafeCorner);

  group.add(box(4.4, 0.05, 3.0, mats.grass, -2.2, 0.145, 10.4));
  for (const bx of [0.8, 2.5]) {
    const b = createBench(mats);
    b.position.set(bx, 0.15, 10.8);
    group.add(b);
  }

  // =========================================================
  // 05 — EDUCATION & CAREER DISTRICT (South-West: x: -13.8, z: 7.2)
  // =========================================================
  const academicHall = buildAcademicHall(mats);
  academicHall.position.set(-14.8, 0.15, 6.2);
  group.add(academicHall);

  const industryWing = buildRoundedCornerBuilding(mats, mats.accentGold);
  industryWing.position.set(-10.5, 0.15, 9.2);
  group.add(industryWing);

  group.add(box(4.6, 0.05, 3.4, mats.grass, -15.4, 0.145, 10.4));

  // =========================================================
  // 06 — PERSONAL DISTRICT (North-West: x: -13.8, z: -7.2)
  // =========================================================
  group.add(box(11.4, 0.04, 11.4, mats.grass, -13.8, 0.14, -7.2));
  group.add(box(6.0, 0.04, 4.6, mats.stonePlaza, -13.2, 0.155, -6.2));

  const home = buildPersonalResidence(mats);
  home.position.set(-14.2, 0.15, -7.8);
  group.add(home);

  const pCar = createVehicle('sedan', 0xd9a13b, mats);
  pCar.position.set(-10.8, 0.17, -4.6);
  pCar.rotation.y = 0.25;
  group.add(pCar);

  const hb = createBench(mats);
  hb.position.set(-13.8, 0.15, -4.0);
  group.add(hb);

  // =========================================================
  // LANDSCAPING TREES ACROSS NEIGHBOURHOODS
  // =========================================================
  const trees: [number, number, 'oak' | 'pine' | 'autumn' | 'blossom', number][] = [
    [-4.6, -5.8, 'oak', 1.15],
    [-2.5, -3.2, 'autumn', 1.0],
    [-4.8, -3.0, 'pine', 0.95],
    [3.8, -7.6, 'oak', 1.0],
    [4.4, -5.8, 'blossom', 0.92],
    [18.2, -2.5, 'pine', 1.05],
    [8.8, -11.2, 'pine', 1.0],
    [18.4, 4.0, 'oak', 1.05],
    [9.2, 9.2, 'autumn', 1.0],
    [12.2, 10.6, 'blossom', 0.9],
    [-4.2, 10.4, 'oak', 1.1],
    [-0.4, 11.0, 'autumn', 0.95],
    [4.4, 4.2, 'blossom', 0.95],
    [-17.6, 10.2, 'oak', 1.1],
    [-13.6, 11.2, 'autumn', 0.95],
    [-18.0, 4.2, 'pine', 1.0],
    [-17.6, -9.8, 'blossom', 1.15],
    [-17.8, -4.8, 'oak', 1.05],
    [-10.2, -10.4, 'pine', 1.05],
    [-9.8, -8.2, 'blossom', 0.9],
  ];
  for (const [tx, tz, v, sc] of trees) {
    const t = createTree(v, mats, sc);
    t.position.set(tx, 0.15, tz);
    group.add(t);
  }

  // =========================================================
  // MARKERS & DISTRICTS
  // =========================================================
  markers.push(
    { pinId: 'sweepsar', position: new Vector3(-0.4, 5.15, -9.0), districtId: 'engineering' },
    { pinId: 'walle', position: new Vector3(3.2, 3.35, -3.5), districtId: 'engineering' },
    { pinId: 'drone15', position: new Vector3(10.8, 1.35, -4.2), districtId: 'robotics' },
    { pinId: 'toolkit', position: new Vector3(10.8, 1.35, -7.8), districtId: 'robotics' },
    { pinId: 'slam', position: new Vector3(14.5, 3.35, 6.2), districtId: 'research' },
    { pinId: 'more', position: new Vector3(16.8, 2.55, 10.6), districtId: 'research' },
    { pinId: 'oss', position: new Vector3(-2.2, 3.45, 6.2), districtId: 'opensource' },
    { pinId: 'ieee', position: new Vector3(-14.8, 4.35, 6.2), districtId: 'education' },
    { pinId: 'embedded', position: new Vector3(-9.4, 3.35, 9.2), districtId: 'education' },
    { pinId: 'stack', position: new Vector3(-16.8, 1.4, 11.4), districtId: 'education' },
    { pinId: 'hello', position: new Vector3(-14.2, 2.65, -7.8), districtId: 'personal' },
  );

  const districts: DistrictDef[] = [
    { id: 'engineering', name: 'Engineering', subtitle: 'Identity & flight software', center: new Vector3(0, 0.8, -6.5), zoom: 1.15 },
    { id: 'robotics', name: 'Robotics & UAV', subtitle: 'Autonomous flight & hardware', center: new Vector3(13.8, 0.8, -6.5), zoom: 1.18 },
    { id: 'research', name: 'Research Lab', subtitle: 'Visual SLAM, ROS 2 & edge AI', center: new Vector3(13.8, 0.8, 6.8), zoom: 1.15 },
    { id: 'opensource', name: 'Open Source', subtitle: 'Upstream PRs & community tools', center: new Vector3(0, 0.8, 7.2), zoom: 1.15 },
    { id: 'education', name: 'Education & Career', subtitle: 'SJCE, Jayem, PSG Tech & HTIC', center: new Vector3(-13.8, 0.8, 7.2), zoom: 1.15 },
    { id: 'personal', name: 'Personal Studio', subtitle: 'Home workspace & contact', center: new Vector3(-13.8, 0.8, -6.5), zoom: 1.18 },
  ];

  const update = (t: number, _dt: number) => {
    for (const c of animatedCars) {
      const span = c.max - c.min;
      const raw = (t * Math.abs(c.speed) + c.phase) % span;
      c.mesh.position[c.axis] = c.speed > 0 ? c.min + raw : c.max - raw;
    }
    for (const d of hoverDrones) {
      d.mesh.position.y = d.baseY + Math.sin(t * 2.1 + d.phase) * 0.09;
      d.mesh.rotation.y = t * 0.45;
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else if (m) m.dispose();
      }
    });
    Object.values(mats).forEach((m) => {
      if ('map' in m && m.map) m.map.dispose();
      m.dispose();
    });
  };

  return { group, mats, districts, markers, update, dispose };
}
