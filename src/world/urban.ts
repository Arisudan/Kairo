import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type Material,
} from 'three';
import type { PaletteMaterials } from './materials';

export function shadow(obj: Group | Mesh, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

export function box(w: number, h: number, d: number, mat: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function cyl(rt: number, rb: number, h: number, seg: number, mat: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(new CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Raised diorama block with stone edge curb and paved/grass top. */
export function createDistrictBase(
  w: number,
  d: number,
  mats: PaletteMaterials,
  topMat: Material = mats.stonePlaza,
): Group {
  const g = new Group();
  g.add(box(w + 0.3, 0.72, d + 0.3, mats.earthEdge, 0, -0.36, 0));
  g.add(box(w, 0.14, d, mats.curb, 0, 0.05, 0));
  g.add(box(w - 0.24, 0.06, d - 0.24, topMat, 0, 0.12, 0));
  return shadow(g, false, true);
}

/** Asphalt road strip with dashed center markings and optional crosswalks. */
export function createRoad(
  length: number,
  width: number,
  mats: PaletteMaterials,
  axis: 'x' | 'z' = 'x',
  crosswalkEnds = false,
): Group {
  const g = new Group();
  g.add(box(length, 0.04, width, mats.road, 0, 0.15, 0));

  const dashCount = Math.floor(length / 1.15);
  const start = -length / 2 + 0.58;
  for (let i = 0; i < dashCount; i++) {
    if (crosswalkEnds && (i === 0 || i === dashCount - 1)) continue;
    g.add(box(0.48, 0.012, 0.08, mats.roadYellow, start + i * 1.15, 0.174, 0));
  }

  if (crosswalkEnds) {
    for (const side of [-1, 1]) {
      const cx = side * (length / 2 - 0.6);
      const stripes = Math.floor((width - 0.36) / 0.36);
      for (let s = 0; s < stripes; s++) {
        const cz = -width / 2 + 0.34 + s * 0.36;
        g.add(box(0.54, 0.012, 0.18, mats.roadLine, cx, 0.174, cz));
      }
    }
  }

  if (axis === 'z') g.rotation.y = Math.PI / 2;
  return shadow(g, false, true);
}

/** Clean 4-way asphalt intersection box with stop bars and crosswalks. */
export function createIntersection(size: number, mats: PaletteMaterials): Group {
  const g = new Group();
  g.add(box(size, 0.044, size, mats.road, 0, 0.152, 0));
  const stripes = Math.floor((size - 0.36) / 0.36);
  for (const side of [-1, 1]) {
    for (let s = 0; s < stripes; s++) {
      const offset = -size / 2 + 0.34 + s * 0.36;
      g.add(box(0.46, 0.012, 0.17, mats.roadLine, side * (size / 2 - 0.32), 0.177, offset));
      g.add(box(0.17, 0.012, 0.46, mats.roadLine, offset, 0.177, side * (size / 2 - 0.32)));
    }
  }
  return shadow(g, false, true);
}

/** Urban street bridge over canal with sidewalks, lampposts, and railings. */
export function createBridge(length: number, width: number, mats: PaletteMaterials): Group {
  const g = new Group();
  const segs = 9;
  const step = length / segs;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const arch = Math.sin(t * Math.PI) * 0.24;
    const x = -length / 2 + (i + 0.5) * step;
    g.add(box(step + 0.04, 0.18, width, mats.sandstone, x, 0.12 + arch, 0));
    g.add(box(step + 0.02, 0.04, width - 0.44, mats.road, x, 0.22 + arch, 0));
    for (const sz of [-1, 1]) {
      const z = sz * (width / 2 - 0.09);
      g.add(box(0.1, 0.3, 0.1, mats.curb, x, 0.34 + arch, z));
      g.add(box(step + 0.04, 0.055, 0.08, mats.curb, x, 0.48 + arch, z));
    }
  }
  for (const px of [-length * 0.3, length * 0.3]) {
    g.add(box(0.28, 0.85, width - 0.2, mats.earthEdge, px, -0.35, 0));
  }
  return shadow(g);
}

/** Sculpted architectural tree (deciduous, pine, autumn, or blossom). */
export function createTree(
  variant: 'oak' | 'pine' | 'autumn' | 'blossom',
  mats: PaletteMaterials,
  scale = 1,
): Group {
  const g = new Group();
  const leafMat =
    variant === 'pine'
      ? mats.leafPine
      : variant === 'autumn'
      ? mats.leafAutumn
      : variant === 'blossom'
      ? mats.leafBlossom
      : mats.leafGreen;

  if (variant === 'pine') {
    g.add(cyl(0.06, 0.1, 0.55, 8, mats.trunk, 0, 0.27, 0));
    const tiers = [
      { y: 0.72, r: 0.46, h: 0.52 },
      { y: 1.05, r: 0.36, h: 0.48 },
      { y: 1.35, r: 0.24, h: 0.42 },
    ];
    for (const t of tiers) {
      g.add(cyl(0.04, t.r, t.h, 9, leafMat, 0, t.y, 0));
    }
  } else {
    g.add(cyl(0.055, 0.09, 0.65, 8, mats.trunk, 0, 0.32, 0));
    const blobs: [number, number, number, number][] = [
      [0, 0.86, 0, 0.38],
      [-0.22, 0.76, 0.14, 0.27],
      [0.24, 0.78, -0.1, 0.28],
      [0.06, 0.98, 0.15, 0.25],
      [-0.1, 0.95, -0.18, 0.24],
    ];
    for (const [bx, by, bz, br] of blobs) {
      const s = new Mesh(new SphereGeometry(br, 12, 10), leafMat);
      s.position.set(bx, by, bz);
      s.scale.y = 0.82;
      s.castShadow = true;
      s.receiveShadow = true;
      g.add(s);
    }
  }
  g.scale.setScalar(scale);
  return shadow(g);
}

/** Raised stone planter with ornamental greenery. */
export function createPlanter(w: number, d: number, mats: PaletteMaterials, autumn = false): Group {
  const g = new Group();
  g.add(box(w, 0.2, d, mats.curb, 0, 0.1, 0));
  g.add(box(w - 0.12, 0.08, d - 0.12, mats.trunk, 0, 0.18, 0));
  const count = Math.max(2, Math.floor(w / 0.45));
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + 0.25 + (i * (w - 0.5)) / Math.max(1, count - 1);
    const s = new Mesh(new SphereGeometry(0.16, 10, 8), autumn ? mats.leafAutumn : mats.leafOlive);
    s.position.set(x, 0.26, 0);
    s.scale.y = 0.78;
    s.castShadow = true;
    g.add(s);
  }
  return shadow(g);
}

/** Slim dark-iron streetlight with warm lantern head. */
export function createStreetlight(mats: PaletteMaterials): Group {
  const g = new Group();
  g.add(cyl(0.04, 0.06, 0.16, 8, mats.darkMetal, 0, 0.08, 0));
  g.add(cyl(0.024, 0.032, 1.35, 8, mats.darkMetal, 0, 0.78, 0));
  g.add(box(0.28, 0.03, 0.04, mats.darkMetal, 0.12, 1.44, 0));
  g.add(box(0.14, 0.05, 0.1, mats.darkMetal, 0.22, 1.42, 0));
  g.add(box(0.1, 0.03, 0.07, mats.warmGlass, 0.22, 1.38, 0));
  return shadow(g);
}

/** Wooden park bench with cast-iron legs. */
export function createBench(mats: PaletteMaterials): Group {
  const g = new Group();
  g.add(box(0.68, 0.04, 0.24, mats.timber, 0, 0.22, 0));
  g.add(box(0.68, 0.18, 0.04, mats.timber, 0, 0.34, -0.1));
  for (const x of [-0.28, 0.28]) {
    g.add(box(0.04, 0.22, 0.24, mats.darkMetal, x, 0.11, 0));
    g.add(box(0.04, 0.26, 0.04, mats.darkMetal, x, 0.28, -0.1));
  }
  return shadow(g);
}

/** Detailed miniature vehicle (sedan, van, or autonomous rover). */
export function createVehicle(
  type: 'sedan' | 'van' | 'rover',
  bodyColor: number,
  mats: PaletteMaterials,
): Group {
  const g = new Group();
  const paint = new MeshStandardMaterial({ color: bodyColor, roughness: 0.38, metalness: 0.25 });

  if (type === 'rover') {
    g.add(box(0.68, 0.18, 0.46, paint, 0, 0.17, 0));
    g.add(box(0.5, 0.09, 0.36, mats.darkMetal, 0, 0.3, 0));
    // Sensor mast & LiDAR puck
    g.add(cyl(0.025, 0.03, 0.2, 8, mats.brushedSteel, 0.14, 0.42, 0));
    g.add(cyl(0.075, 0.075, 0.08, 12, mats.brushedSteel, 0.14, 0.54, 0));
    g.add(cyl(0.06, 0.06, 0.025, 12, mats.accentBlue, 0.14, 0.59, 0));
    for (const x of [-0.24, 0, 0.24]) {
      for (const z of [-0.25, 0.25]) {
        const w = cyl(0.1, 0.1, 0.065, 12, mats.darkMetal, x, 0.1, z);
        w.rotation.x = Math.PI / 2;
        g.add(w);
      }
    }
    return shadow(g);
  }

  const len = type === 'van' ? 1.18 : 1.0;
  const wid = 0.52;
  g.add(box(len, 0.22, wid, paint, 0, 0.18, 0));
  const cabLen = type === 'van' ? 0.88 : 0.54;
  const cabX = type === 'van' ? -0.05 : -0.04;
  g.add(box(cabLen, 0.2, wid - 0.06, paint, cabX, 0.38, 0));
  g.add(box(cabLen + 0.02, 0.12, wid - 0.04, mats.glass, cabX, 0.38, 0));
  for (const z of [-0.16, 0.16]) {
    g.add(box(0.03, 0.06, 0.09, mats.warmGlass, len / 2 + 0.005, 0.19, z));
    g.add(box(0.03, 0.06, 0.09, mats.accentRed, -len / 2 - 0.005, 0.19, z));
  }
  for (const x of [-len * 0.31, len * 0.31]) {
    for (const z of [-wid / 2 - 0.01, wid / 2 + 0.01]) {
      const w = cyl(0.095, 0.095, 0.06, 14, mats.darkMetal, x, 0.095, z);
      w.rotation.x = Math.PI / 2;
      g.add(w);
    }
  }
  return shadow(g);
}

/** Detailed quadrotor UAV with landing skids, RealSense/LiDAR pod, carbon arms, and rotors. */
export function createQuadrotor(mats: PaletteMaterials, scale = 1): Group {
  const g = new Group();
  // Carbon center plate & companion computer stack
  g.add(box(0.32, 0.08, 0.22, mats.darkMetal, 0, 0.08, 0));
  g.add(box(0.18, 0.055, 0.15, mats.accentGold, 0, 0.145, 0));
  // Top 2D/3D LiDAR puck
  g.add(cyl(0.055, 0.055, 0.05, 12, mats.brushedSteel, 0, 0.195, 0));
  // Front stereo depth camera (RealSense D435i style)
  g.add(box(0.05, 0.045, 0.14, mats.brushedSteel, 0.17, 0.08, 0));
  g.add(cyl(0.014, 0.014, 0.02, 8, mats.accentBlue, 0.196, 0.08, -0.04));
  g.add(cyl(0.014, 0.014, 0.02, 8, mats.accentBlue, 0.196, 0.08, 0.04));

  // Landing skids
  for (const sz of [-1, 1]) {
    g.add(box(0.34, 0.02, 0.025, mats.darkMetal, 0, 0.01, sz * 0.13));
    for (const sx of [-0.09, 0.09]) {
      g.add(box(0.02, 0.08, 0.02, mats.darkMetal, sx, 0.045, sz * 0.11));
    }
  }

  const arms: [number, number][] = [
    [0.24, 0.24],
    [0.24, -0.24],
    [-0.24, 0.24],
    [-0.24, -0.24],
  ];
  for (const [ax, az] of arms) {
    const arm = box(0.34, 0.03, 0.035, mats.darkMetal, ax * 0.5, 0.085, az * 0.5);
    arm.rotation.y = Math.atan2(az, ax);
    g.add(arm);
    g.add(cyl(0.042, 0.042, 0.06, 10, mats.brushedSteel, ax, 0.11, az));
    const ring = new Mesh(new TorusGeometry(0.14, 0.01, 6, 20), mats.brushedSteel);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(ax, 0.145, az);
    g.add(ring);
  }
  g.scale.setScalar(scale);
  return shadow(g);
}

/** Properly modelled drone testing cage with truss posts and translucent safety netting. */
export function createDroneTestCage(mats: PaletteMaterials): Group {
  const g = new Group();
  const w = 3.2;
  const h = 1.95;
  const d = 2.6;

  g.add(box(w + 0.16, 0.08, d + 0.16, mats.concreteMid, 0, 0.14, 0));
  // Safety pad border
  g.add(box(w - 0.15, 0.02, d - 0.15, mats.concreteDark, 0, 0.19, 0));

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(0.045, 0.045, h, 8, mats.darkMetal, sx * (w / 2 - 0.06), h / 2 + 0.18, sz * (d / 2 - 0.06)));
    }
  }
  // Mid & top frame beams
  for (const y of [h * 0.52 + 0.18, h + 0.18]) {
    for (const sz of [-1, 1]) g.add(box(w, 0.05, 0.05, mats.darkMetal, 0, y, sz * (d / 2 - 0.06)));
    for (const sx of [-1, 1]) g.add(box(0.05, 0.05, d, mats.darkMetal, sx * (w / 2 - 0.06), y, 0));
  }
  // Subtle translucent netting panels
  const netMat = new MeshStandardMaterial({
    color: 0xdbe5eb,
    transparent: true,
    opacity: 0.15,
    roughness: 0.9,
  });
  for (const sz of [-1, 1]) {
    g.add(box(w - 0.14, h - 0.1, 0.02, netMat, 0, h / 2 + 0.18, sz * (d / 2 - 0.06)));
  }
  for (const sx of [-1, 1]) {
    g.add(box(0.02, h - 0.1, d - 0.14, netMat, sx * (w / 2 - 0.06), h / 2 + 0.18, 0));
  }
  return shadow(g);
}

/** Checkerboard / AprilTag calibration stand for CV & Visual SLAM testing. */
export function createCalibrationTarget(mats: PaletteMaterials): Group {
  const g = new Group();
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#1f2329' : '#f4f0e8';
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  const boardMat = new MeshStandardMaterial({ map: tex, roughness: 0.6 });

  g.add(cyl(0.025, 0.04, 0.72, 8, mats.darkMetal, 0, 0.36, 0));
  g.add(box(0.54, 0.42, 0.04, mats.brushedSteel, 0, 0.66, 0));
  g.add(box(0.48, 0.36, 0.05, boardMat, 0, 0.66, 0.005));
  return shadow(g);
}

/** Engineering workstation: workbench, dual monitors, equipment rack, and storage crates. */
export function createWorkstation(mats: PaletteMaterials): Group {
  const g = new Group();
  // Workbench
  g.add(box(1.4, 0.06, 0.62, mats.timber, 0, 0.46, 0));
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.24, 0.24]) {
      g.add(box(0.06, 0.46, 0.06, mats.darkMetal, sx, 0.23, sz));
    }
  }
  // Dual telemetry monitors
  for (const mx of [-0.28, 0.22]) {
    g.add(box(0.42, 0.28, 0.03, mats.darkMetal, mx, 0.68, -0.15));
    g.add(box(0.38, 0.23, 0.035, mats.accentBlue, mx, 0.68, -0.145));
    g.add(box(0.06, 0.1, 0.06, mats.darkMetal, mx, 0.52, -0.16));
  }
  // Equipment rack & storage crates beside bench
  g.add(box(0.46, 0.88, 0.48, mats.darkMetal, 1.05, 0.44, 0));
  g.add(box(0.38, 0.12, 0.5, mats.accentGold, 1.05, 0.68, 0.01));
  g.add(box(0.38, 0.12, 0.5, mats.brushedSteel, 1.05, 0.46, 0.01));
  g.add(box(0.44, 0.28, 0.36, mats.accentRed, -1.02, 0.14, 0.05));
  g.add(box(0.38, 0.24, 0.32, mats.concreteMid, -1.02, 0.4, 0.05));
  return shadow(g);
}

/** Rooftop HVAC mechanical unit. */
export function createHvacUnit(mats: PaletteMaterials, scale = 1): Group {
  const g = new Group();
  g.add(box(0.62, 0.34, 0.44, mats.concreteMid, 0, 0.17, 0));
  g.add(box(0.66, 0.04, 0.48, mats.brushedSteel, 0, 0.35, 0));
  g.add(cyl(0.13, 0.13, 0.05, 12, mats.darkMetal, -0.14, 0.38, 0));
  g.add(cyl(0.13, 0.13, 0.05, 12, mats.darkMetal, 0.15, 0.38, 0));
  g.scale.setScalar(scale);
  return shadow(g);
}

/** Rooftop solar panel array. */
export function createSolarArray(mats: PaletteMaterials, count = 3): Group {
  const g = new Group();
  for (let i = 0; i < count; i++) {
    const p = new Group();
    p.add(box(0.55, 0.03, 0.38, mats.accentBlue, 0, 0.12, 0));
    p.add(box(0.58, 0.02, 0.41, mats.brushedSteel, 0, 0.1, 0));
    p.rotation.x = 0.35;
    p.position.set(0, 0, (i - (count - 1) / 2) * 0.55);
    g.add(p);
  }
  return shadow(g);
}
