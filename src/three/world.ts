import * as THREE from 'three';
import { GOLD } from './materials';
import {
  plinth, createRadio, createFlightController, createJetson, createDepthCamera, createLidar,
  createPointCloud, createSurveyMap, createBeam, rng, type Prop,
} from './props';

export type Station = {
  id: string;
  label: string;
  /** DOM id of the project card this station opens. */
  target: string;
  anchor: THREE.Vector3;
  group: THREE.Group;
};

export type World = {
  group: THREE.Group;
  stations: Station[];
  pad: THREE.Group;
  waypoints: { os: THREE.Group; journey: THREE.Group };
  update(t: number, dt: number, camera: THREE.Camera, fades: { os: number; journey: number }): void;
};

function padTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0c0f15';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#ffc857';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(256, 256, 236, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(256, 256, 205, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#ffc857';
  g.font = 'bold 220px ui-monospace, Menlo, Consolas, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', 256, 270);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createWorld(): World {
  const group = new THREE.Group();

  // Floor: dark glossy disc with a faint gold grid.
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(90, 96),
    new THREE.MeshStandardMaterial({ color: 0x07090d, roughness: 0.5, metalness: 0.55, envMapIntensity: 0.35 }),
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);
  const grid = new THREE.GridHelper(180, 90, GOLD, GOLD);
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.05;
  grid.position.y = 0.01;
  group.add(grid);

  // Landing pad in the middle, where the drone starts and ends.
  const pad = new THREE.Group();
  const padDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.5, 0.12, 64),
    [new THREE.MeshStandardMaterial({ color: 0x0c0f15, roughness: 0.5, metalness: 0.5 }),
      new THREE.MeshBasicMaterial({ map: padTexture(), toneMapped: false }),
      new THREE.MeshStandardMaterial({ color: 0x0c0f15 })],
  );
  padDisc.position.y = 0.06;
  pad.add(padDisc);
  group.add(pad);

  const stations: Station[] = [];
  const mount = (
    id: string, label: string, target: string, at: THREE.Vector3, radius: number,
    props: { prop: Prop; offset?: THREE.Vector3; scale?: number; lift?: number; yaw?: number }[],
    anchorLift = 2,
  ) => {
    const g = new THREE.Group();
    g.position.copy(at);
    g.add(plinth(radius));
    for (const p of props) {
      p.prop.group.position.copy(p.offset ?? new THREE.Vector3());
      p.prop.group.position.y += p.lift ?? 0;
      p.prop.group.scale.setScalar(p.scale ?? 1);
      p.prop.group.rotation.y += p.yaw ?? 0;
      g.add(p.prop.group);
      props_.push(p.prop);
    }
    group.add(g);
    stations.push({ id, label, target, anchor: at.clone().add(new THREE.Vector3(0, anchorLift, 0)), group: g });
  };
  const props_: Prop[] = [];

  mount('map', 'SweepSAR · survey planner', 'p-sweepsar', new THREE.Vector3(-10, 0, -4), 4.8,
    [{ prop: createSurveyMap(), lift: 0.3, yaw: 0.3 }], 2.4);
  mount('autonomy', 'Drone 1.5 · indoor autonomy', 'p-drone15', new THREE.Vector3(-4, 0, -11), 4.6, [
    { prop: createJetson(), offset: new THREE.Vector3(-1.2, 0, 0.5), lift: 0.3, scale: 0.8 },
    { prop: createDepthCamera(), offset: new THREE.Vector3(1.4, 0, -1.3), lift: 0.3, scale: 0.75, yaw: -0.4 },
    { prop: createLidar(), offset: new THREE.Vector3(1.7, 0, 1.4), lift: 0.3, scale: 0.7 },
  ], 2.6);
  mount('radio', 'Walle GCS · radio and ground station', 'p-walle', new THREE.Vector3(6.5, 0, -9), 3.2,
    [{ prop: createRadio(), lift: 0.3, yaw: 0.35 }], 2.4);
  mount('fc', 'droneforge-toolkit · flight logs', 'p-toolkit', new THREE.Vector3(11, 0, -1.5), 3.4,
    [{ prop: createFlightController(), lift: 0.3 }], 2.2);
  mount('slam', 'Visual SLAM · ORB-SLAM3', 'p-slam', new THREE.Vector3(0, 0, -17), 6.2,
    [{ prop: createPointCloud(), lift: 0.3 }], 3.5);

  // Waypoint beams for the open-source and journey chapters.
  const mkBeams = (pts: [number, number][], ringCol = GOLD) => {
    const g = new THREE.Group();
    pts.forEach(([x, z]) => {
      const beam = createBeam(7);
      beam.position.set(x, 3.5, z);
      g.add(beam);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 0.95, 40),
        new THREE.MeshBasicMaterial({ color: ringCol, side: THREE.DoubleSide, transparent: true }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.03, z);
      g.add(ring);
    });
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, 0.05, z))),
      new THREE.LineBasicMaterial({ color: GOLD, transparent: true }),
    );
    g.add(line);
    return g;
  };
  const os = mkBeams([[-3.8, -5], [0, -7.2], [3.8, -5]]);
  const journey = mkBeams([[-6.5, 2.5], [-2.2, 0.6], [2.2, 0.6], [6.5, 2.5]]);
  group.add(os, journey);

  // Drifting dust, seeded so every load looks the same.
  const rand = rng(5);
  const N = 260;
  const dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) dp.set([(rand() - 0.5) * 60, rand() * 9, (rand() - 0.5) * 60 - 8], i * 3);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(
    dg,
    new THREE.PointsMaterial({ color: GOLD, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }),
  );
  group.add(dust);

  const world: World = {
    group, stations, pad, waypoints: { os, journey },
    update(t, dt, _camera, fades) {
      for (const p of props_) p.update(t, dt, 1);
      dust.rotation.y = t * 0.01;
      dust.position.y = Math.sin(t * 0.2) * 0.2;
      for (const [grp, f] of [[os, fades.os], [journey, fades.journey]] as const) {
        grp.visible = f > 0.01;
        grp.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material | undefined;
          if (m) {
            if (m instanceof THREE.MeshBasicMaterial && m.blending === THREE.AdditiveBlending) m.opacity = 0.55 * f;
            else (m as THREE.Material & { opacity: number }).opacity = f;
          }
        });
      }
    },
  };
  return world;
}
