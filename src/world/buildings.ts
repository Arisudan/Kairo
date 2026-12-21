import {
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  type Material,
} from 'three';
import type { PaletteMaterials } from './materials';
import { box, createHvacUnit, createSolarArray, cyl, shadow } from './urban';

/** Recessed window bay with outer frame, mullion, glass, sill, and lintel. */
function addWindowRow(
  g: Group,
  count: number,
  span: number,
  y: number,
  z: number,
  winW: number,
  winH: number,
  mats: PaletteMaterials,
  warm = false,
) {
  const step = span / count;
  const start = -span / 2 + step / 2;
  const dir = z >= 0 ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const x = start + i * step;
    // Dark window casing frame
    g.add(box(winW + 0.06, winH + 0.06, 0.05, mats.darkMetal, x, y, z));
    // Glass pane
    g.add(box(winW - 0.02, winH - 0.02, 0.065, warm && i % 3 === 0 ? mats.warmGlass : mats.glass, x, y, z + dir * 0.005));
    // Sill & lintel
    g.add(box(winW + 0.12, 0.05, 0.11, mats.sandstone, x, y - winH / 2 - 0.03, z + dir * 0.03));
    g.add(box(winW + 0.1, 0.04, 0.09, mats.concreteMid, x, y + winH / 2 + 0.03, z + dir * 0.02));
    // Center mullion
    g.add(box(0.03, winH, 0.08, mats.darkMetal, x, y, z + dir * 0.01));
  }
}

/** 1. Central Engineering HQ — stepped modern glass-and-concrete campus building. */
export function buildEngineeringHQ(mats: PaletteMaterials): Group {
  const g = new Group();

  // Podium + entry stairs
  g.add(box(4.6, 0.18, 3.6, mats.curb, 0, 0.09, 0));
  g.add(box(1.8, 0.08, 0.45, mats.sandstone, 0, 0.04, 1.98));
  g.add(box(1.8, 0.14, 0.25, mats.sandstone, 0, 0.07, 1.85));

  // Ground-floor recessed lobby
  g.add(box(4.1, 1.0, 3.1, mats.darkMetal, 0, 0.68, 0));
  g.add(box(4.16, 0.82, 2.8, mats.glass, 0, 0.66, 0));
  g.add(box(3.8, 0.82, 3.16, mats.glass, 0, 0.66, 0));

  for (const x of [-1.95, -0.65, 0.65, 1.95]) {
    for (const z of [-1.52, 1.52]) {
      g.add(box(0.18, 1.06, 0.18, mats.concreteLight, x, 0.7, z));
    }
  }
  // Cantilevered entrance canopy
  g.add(box(2.2, 0.12, 0.95, mats.concreteLight, 0, 1.14, 1.95));
  g.add(box(2.24, 0.04, 0.98, mats.accentGold, 0, 1.2, 1.95));

  // Main upper volume (3 floors)
  g.add(box(4.0, 2.32, 3.0, mats.concreteLight, -0.1, 2.38, 0));
  for (let f = 0; f < 3; f++) {
    const fy = 1.66 + f * 0.72;
    g.add(box(4.06, 0.42, 3.06, mats.glass, -0.1, fy, 0));
    // Front & back sun-shading fins
    for (let i = -4; i <= 4; i++) {
      g.add(box(0.055, 0.56, 0.13, mats.concreteMid, -0.1 + i * 0.42, fy, 1.56));
      g.add(box(0.055, 0.56, 0.13, mats.concreteMid, -0.1 + i * 0.42, fy, -1.56));
    }
    // Side-wall vertical mullions so sides have crisp architectural rhythm
    for (const sz of [-1.0, -0.35, 0.35, 1.0]) {
      g.add(box(0.12, 0.56, 0.055, mats.concreteMid, 1.92, fy, sz));
      g.add(box(0.12, 0.56, 0.055, mats.concreteMid, -2.12, fy, sz));
    }
  }

  // Balcony terrace on 3rd floor right
  g.add(box(0.75, 0.1, 1.8, mats.concreteMid, 2.08, 3.48, 0.2));
  g.add(box(0.04, 0.28, 1.8, mats.darkMetal, 2.43, 3.64, 0.2));

  // Stepped 4th-floor penthouse
  g.add(box(2.5, 0.85, 2.2, mats.concreteMid, -0.65, 3.94, -0.2));
  g.add(box(2.56, 0.48, 2.26, mats.glass, -0.65, 3.96, -0.2));
  g.add(box(2.62, 0.1, 2.32, mats.concreteLight, -0.65, 4.4, -0.2));

  // Rooftop atrium skylight + solar array + HVAC
  g.add(box(1.1, 0.24, 1.0, mats.glass, -0.65, 4.52, -0.2));
  g.add(box(1.16, 0.06, 1.06, mats.darkMetal, -0.65, 4.64, -0.2));

  const solar = createSolarArray(mats, 3);
  solar.position.set(1.15, 3.54, -0.45);
  solar.scale.setScalar(0.85);
  g.add(solar);

  const hvac = createHvacUnit(mats, 0.8);
  hvac.position.set(1.15, 3.54, 0.75);
  g.add(hvac);

  return shadow(g);
}

/** 2. Rounded-corner modern urban building (with ground-floor storefront, awning & balcony). */
export function buildRoundedCornerBuilding(
  mats: PaletteMaterials,
  accentMat: Material = mats.accentRed,
): Group {
  const g = new Group();
  const h = 2.6;
  const r = 0.55;
  const w = 2.5;
  const d = 2.1;

  g.add(box(w + 0.16, 0.14, d + 0.16, mats.curb, 0, 0.07, 0));
  g.add(box(w - r * 2, h, d, mats.concreteLight, 0, h / 2 + 0.14, 0));
  g.add(box(w, h, d - r * 2, mats.concreteLight, 0, h / 2 + 0.14, 0));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(r, r, h, 16, mats.concreteLight, sx * (w / 2 - r), h / 2 + 0.14, sz * (d / 2 - r)));
    }
  }

  // Ground floor storefront glass & recessed door
  g.add(box(w - 0.3, 0.76, d + 0.04, mats.glass, 0, 0.58, 0));
  g.add(box(w + 0.04, 0.76, d - 0.3, mats.glass, 0, 0.58, 0));
  g.add(box(0.46, 0.72, 0.08, mats.darkMetal, -0.55, 0.56, d / 2 + 0.02));
  const awning = box(1.35, 0.08, 0.44, accentMat, 0.25, 1.04, d / 2 + 0.18);
  awning.rotation.x = 0.22;
  g.add(awning);

  for (const fy of [1.56, 2.2]) {
    addWindowRow(g, 3, w - 0.5, fy, d / 2 + 0.01, 0.42, 0.36, mats, true);
    addWindowRow(g, 3, w - 0.5, fy, -d / 2 - 0.01, 0.42, 0.36, mats, false);
  }

  g.add(box(1.4, 0.2, 0.08, accentMat, 0, 1.16, d / 2 + 0.04));

  // Parapet, rooftop railing & stairwell + HVAC
  g.add(box(w - 0.15, 0.16, d - 0.15, mats.concreteMid, 0, h + 0.22, 0));
  g.add(box(0.85, 0.48, 0.75, mats.concreteLight, -0.5, h + 0.46, -0.3));
  const hvac = createHvacUnit(mats, 0.65);
  hvac.position.set(0.55, h + 0.24, 0.25);
  g.add(hvac);

  return shadow(g);
}

/** 3. Warm brick studio / workspace building with balcony, skylight & water tank. */
export function buildBrickStudio(mats: PaletteMaterials, floors = 3): Group {
  const g = new Group();
  const w = 2.8;
  const d = 2.2;
  const floorH = 0.78;
  const totalH = floors * floorH + 0.25;

  g.add(box(w + 0.18, 0.2, d + 0.18, mats.sandstone, 0, 0.1, 0));
  g.add(box(w, totalH, d, mats.brickRed, 0, totalH / 2 + 0.2, 0));
  g.add(box(w + 0.14, 0.14, d + 0.14, mats.sandstone, 0, totalH + 0.25, 0));

  for (let f = 0; f < floors; f++) {
    const fy = 0.64 + f * floorH;
    addWindowRow(g, 4, w - 0.35, fy, d / 2 + 0.01, 0.36, 0.42, mats, true);
    addWindowRow(g, 4, w - 0.35, fy, -d / 2 - 0.01, 0.36, 0.42, mats, false);
  }

  // Second-floor Juliet balcony
  if (floors >= 2) {
    g.add(box(1.1, 0.07, 0.28, mats.sandstone, 0, 1.18, d / 2 + 0.14));
    g.add(box(1.1, 0.22, 0.04, mats.darkMetal, 0, 1.32, d / 2 + 0.26));
  }

  // Ground-floor entrance door & canopy
  g.add(box(0.58, 0.66, 0.1, mats.darkMetal, 0, 0.53, d / 2 + 0.02));
  g.add(box(0.88, 0.08, 0.38, mats.slateRoof, 0, 0.92, d / 2 + 0.18));

  const tankY = totalH + 0.32;
  for (const lx of [-0.18, 0.18]) {
    for (const lz of [-0.18, 0.18]) {
      g.add(box(0.06, 0.34, 0.06, mats.darkMetal, -0.7 + lx, tankY + 0.17, -0.35 + lz));
    }
  }
  g.add(cyl(0.28, 0.28, 0.42, 14, mats.timber, -0.7, tankY + 0.5, -0.35));
  g.add(cyl(0.04, 0.31, 0.14, 14, mats.slateRoof, -0.7, tankY + 0.78, -0.35));

  g.add(box(1.1, 0.2, 0.7, mats.glass, 0.5, totalH + 0.4, 0.1));
  g.add(box(1.16, 0.05, 0.76, mats.darkMetal, 0.5, totalH + 0.5, 0.1));

  return shadow(g);
}

/** 4. Signature Robotics & UAV Hangar with ribbed vault, open bay, and telemetry mast. */
export function buildRoboticsHangar(mats: PaletteMaterials): Group {
  const g = new Group();
  const w = 4.2;
  const d = 3.0;

  g.add(box(w + 0.24, 0.16, d + 0.24, mats.concreteMid, 0, 0.08, 0));
  // Left, right & back walls (leaving front bay recessed/open)
  g.add(box(0.24, 1.5, d, mats.concreteLight, -w / 2 + 0.12, 0.9, 0));
  g.add(box(0.24, 1.5, d, mats.concreteLight, w / 2 - 0.12, 0.9, 0));
  g.add(box(w, 1.5, 0.24, mats.concreteLight, 0, 0.9, -d / 2 + 0.12));
  // Hangar floor + interior workbench glow
  g.add(box(w - 0.4, 0.04, d - 0.3, mats.concreteDark, 0, 0.18, 0.05));
  g.add(box(2.4, 0.36, 0.45, mats.timber, 0, 0.38, -d / 2 + 0.55));
  g.add(box(0.8, 0.26, 0.04, mats.warmGlass, 0, 0.74, -d / 2 + 0.4));

  // Barrel-vaulted metal roof
  const vault = new Mesh(new CylinderGeometry(d / 2, d / 2, w + 0.2, 20, 1, false, 0, Math.PI), mats.metalRoof);
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.scale.set(1, 1, 0.56);
  vault.position.set(0, 1.64, 0);
  vault.castShadow = true;
  vault.receiveShadow = true;
  g.add(vault);

  // Structural steel ribs
  for (let i = -3; i <= 3; i++) {
    g.add(box(0.08, 1.54, d + 0.08, mats.darkMetal, i * 0.62, 0.92, 0));
  }

  // Partially raised hangar bay door header + hazard stripe
  g.add(box(2.9, 0.32, 0.12, mats.slateRoof, 0, 1.48, d / 2 - 0.05));
  g.add(box(3.0, 0.12, 0.14, mats.accentGold, 0, 1.68, d / 2 - 0.04));

  // Side clerestory windows
  addWindowRow(g, 3, d - 0.8, 1.15, 0, 0.42, 0.32, mats, true);

  // Telemetry antenna mast & radar dish on roof corner
  g.add(cyl(0.035, 0.055, 1.35, 8, mats.brushedSteel, -w / 2 + 0.32, 2.25, -d / 2 + 0.32));
  g.add(cyl(0.22, 0.05, 0.14, 12, mats.concreteLight, -w / 2 + 0.32, 2.85, -d / 2 + 0.32));

  return shadow(g);
}

/** 5. CV / SLAM Research Institute with rooftop sensor dome and louvered sunshades. */
export function buildResearchLab(mats: PaletteMaterials): Group {
  const g = new Group();
  const w = 3.2;
  const d = 2.4;

  g.add(box(w + 0.2, 0.18, d + 0.2, mats.curb, 0, 0.09, 0));
  g.add(box(w, 2.15, d, mats.concreteMid, 0, 1.25, 0));
  g.add(box(w + 0.06, 0.5, d + 0.06, mats.glass, 0, 1.68, 0));
  g.add(box(w + 0.06, 0.5, d + 0.06, mats.glass, 0, 0.86, 0));

  for (let i = -5; i <= 5; i++) {
    g.add(box(0.06, 1.84, 0.14, mats.concreteLight, i * 0.28, 1.25, d / 2 + 0.06));
  }
  g.add(box(1.2, 0.1, 0.5, mats.concreteLight, 0, 1.05, d / 2 + 0.25));

  // Rooftop observatory / sensor dome
  g.add(box(1.1, 0.35, 1.1, mats.concreteLight, -0.7, 2.5, -0.2));
  const dome = new Mesh(new SphereGeometry(0.45, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.concreteLight);
  dome.position.set(-0.7, 2.67, -0.2);
  dome.castShadow = true;
  g.add(dome);

  const hvac = createHvacUnit(mats, 0.85);
  hvac.position.set(0.75, 2.35, 0.25);
  g.add(hvac);

  return shadow(g);
}

/** 6. Academic Hall (SJCE / PSG Tech) with colonnade, entry steps, and clock tower. */
export function buildAcademicHall(mats: PaletteMaterials): Group {
  const g = new Group();
  const w = 3.4;
  const d = 2.3;

  g.add(box(w + 0.24, 0.22, d + 0.24, mats.sandstone, 0, 0.11, 0));
  g.add(box(1.8, 0.1, 0.35, mats.sandstone, 0, 0.05, d / 2 + 0.52));
  g.add(box(w, 1.9, d, mats.brickWarm, 0, 1.17, 0));
  g.add(box(w + 0.16, 0.16, d + 0.16, mats.sandstone, 0, 2.18, 0));

  for (const x of [-1.2, -0.6, 0, 0.6, 1.2]) {
    g.add(cyl(0.09, 0.11, 1.1, 10, mats.sandstone, x, 0.77, d / 2 + 0.28));
  }
  g.add(box(2.8, 0.18, 0.6, mats.sandstone, 0, 1.38, d / 2 + 0.25));

  addWindowRow(g, 5, w - 0.5, 1.75, d / 2 + 0.01, 0.32, 0.4, mats, true);

  g.add(box(0.82, 1.15, 0.82, mats.brickWarm, 0, 2.82, -0.1));
  g.add(box(0.9, 0.14, 0.9, mats.sandstone, 0, 3.44, -0.1));
  g.add(cyl(0.18, 0.18, 0.08, 16, mats.warmGlass, 0, 3.0, 0.34));
  const spire = cyl(0.04, 0.58, 0.65, 4, mats.slateRoof, 0, 3.82, -0.1);
  spire.rotation.y = Math.PI / 4;
  g.add(spire);

  return shadow(g);
}

/** 7. Personal Residence / Studio with pitched terracotta roof, timber deck & railings. */
export function buildPersonalResidence(mats: PaletteMaterials): Group {
  const g = new Group();
  const w = 2.4;
  const d = 1.9;

  g.add(box(w + 0.7, 0.16, d + 0.8, mats.timber, 0, 0.08, 0.15));
  // Deck steps & railing
  g.add(box(1.1, 0.08, 0.28, mats.timber, 0, 0.04, d / 2 + 0.62));
  g.add(box(w + 0.6, 0.22, 0.04, mats.darkMetal, 0, 0.27, d / 2 + 0.52));

  g.add(box(w, 1.25, d, mats.concreteLight, 0, 0.78, -0.05));
  addWindowRow(g, 3, w - 0.4, 0.82, d / 2 - 0.04, 0.4, 0.46, mats, true);

  const roofL = box(w + 0.35, 0.12, 1.25, mats.terracotta, 0, 1.62, -0.45);
  roofL.rotation.x = -0.42;
  g.add(roofL);
  const roofR = box(w + 0.35, 0.12, 1.25, mats.terracotta, 0, 1.62, 0.35);
  roofR.rotation.x = 0.42;
  g.add(roofR);
  g.add(box(w + 0.36, 0.1, 0.14, mats.terracotta, 0, 1.88, -0.05));
  g.add(box(0.28, 0.65, 0.28, mats.brickRed, -0.75, 1.85, -0.35));

  return shadow(g);
}
