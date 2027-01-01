import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
} from 'three';
import type { KallaraPhysics } from '../physics/KallaraPhysics';

export interface HarvestableTree {
  id: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  health: number;
  maxHealth: number;
  felled: boolean;
  fallProgress: number;
  fallAngle: number;
  shakeTimer: number;
  group: Group;
  logsSpawned: boolean;
}

export function getTerrainHeight(x: number, z: number): number {
  // Beach slopes down toward +Z (z > 16)
  const beachSlope = z > 12 ? -(z - 12) * 0.14 : 0;
  // Gentle hills + forest unevenness
  const hill = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 1.4 + Math.sin(x * 0.22 + z * 0.17) * 0.35;
  // Flatten central clearing around (0, 2)
  const distClearing = Math.hypot(x, z - 2);
  const clearingBlend = Math.min(1, Math.max(0, (distClearing - 4) / 8));
  return beachSlope + hill * clearingBlend;
}

export class KallaraSliceWorld {
  readonly trees: HarvestableTree[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private grassMesh: InstancedMesh | null = null;
  private grassBaseMatrices: Matrix4[] = [];
  private readonly caveCenter = { x: 16, z: -16 };

  constructor(
    private readonly scene: Scene,
    private readonly physics: KallaraPhysics,
  ) {
    this.buildTerrain();
    this.buildOcean();
    this.buildTrees();
    this.buildInstancedVegetation();
    this.buildRocks();
    this.buildCaveEntrance();
  }

  isInsideCave(x: number, z: number): boolean {
    return Math.hypot(x - this.caveCenter.x, z - (this.caveCenter.z - 2.5)) < 4.2;
  }

  private buildTerrain(): void {
    const size = 110;
    const segs = 96;
    const geo = new PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand = new Color(0x6e624c);
    const cGrass = new Color(0x233320);
    const cRock = new Color(0x3a3d3b);
    const tmp = new Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      if (z > 13 || y < -0.25) {
        tmp.copy(cSand);
      } else if (y > 1.3) {
        tmp.copy(cRock);
      } else {
        tmp.copy(cGrass);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new (geo.attributes.position.constructor as typeof Float32BufferAttribute)(colors, 3));
    geo.computeVertexNormals();

    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
    const mesh = new Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.disposables.push(geo, mat);
  }

  private buildOcean(): void {
    const geo = new PlaneGeometry(260, 260);
    geo.rotateX(-Math.PI / 2);
    const mat = new MeshStandardMaterial({ color: 0x0b222e, roughness: 0.25, metalness: 0.25 });
    const ocean = new Mesh(geo, mat);
    ocean.position.y = -0.55;
    this.scene.add(ocean);
    this.disposables.push(geo, mat);
  }

  private buildTrees(): void {
    const trunkGeo = new CylinderGeometry(0.22, 0.36, 4.2, 8);
    trunkGeo.translate(0, 2.1, 0);
    const trunkMat = new MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });

    const crown1Geo = new ConeGeometry(2.1, 4.6, 8);
    crown1Geo.translate(0, 5.2, 0);
    const crown2Geo = new ConeGeometry(1.55, 3.8, 8);
    crown2Geo.translate(0, 7.1, 0);
    const crownMat = new MeshStandardMaterial({ color: 0x182e1d, roughness: 0.88 });

    this.disposables.push(trunkGeo, trunkMat, crown1Geo, crown2Geo, crownMat);

    // Deterministic forest ring around clearing
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2 + (i % 3) * 0.12;
      const radius = 9 + (i % 5) * 4.5;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 2;
      if (z > 12 || this.isInsideCave(x, z)) continue;

      const y = getTerrainHeight(x, z);
      const scale = 0.85 + (i % 4) * 0.16;
      const id = `tree_${i}`;

      const group = new Group();
      group.position.set(x, y, z);
      group.scale.setScalar(scale);

      const trunk = new Mesh(trunkGeo, trunkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      trunk.userData.treeId = id;

      const c1 = new Mesh(crown1Geo, crownMat);
      c1.castShadow = true;
      const c2 = new Mesh(crown2Geo, crownMat);
      c2.castShadow = true;

      group.add(trunk, c1, c2);
      this.scene.add(group);

      this.physics.addStaticCylinder(id, x, y + 2, z, 2.0, 0.38 * scale);

      this.trees.push({
        id,
        x,
        y,
        z,
        scale,
        health: 4,
        maxHealth: 4,
        felled: false,
        fallProgress: 0,
        fallAngle: angle + Math.PI * 0.5,
        shakeTimer: 0,
        group,
        logsSpawned: false,
      });
    }
  }

  private buildInstancedVegetation(): void {
    const count = 450;
    const geo = new ConeGeometry(0.18, 0.75, 4);
    geo.translate(0, 0.37, 0);
    const mat = new MeshStandardMaterial({ color: 0x264023, roughness: 0.9 });
    const inst = new InstancedMesh(geo, mat, count);
    inst.receiveShadow = true;

    const m = new Matrix4();
    for (let i = 0; i < count; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 2 - 1;
      const rz = ((Math.sin(i * 78.233) * 43758.5453) % 1) * 2 - 1;
      const x = rx * 28;
      const z = rz * 24 - 2;
      const y = getTerrainHeight(x, z);
      m.makeTranslation(x, y, z);
      inst.setMatrixAt(i, m);
      this.grassBaseMatrices.push(m.clone());
    }
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    this.grassMesh = inst;
    this.disposables.push(geo, mat);
  }

  private buildRocks(): void {
    const geo = new DodecahedronGeometry(1.0, 1);
    const mat = new MeshStandardMaterial({ color: 0x4b4f4d, roughness: 0.92 });
    this.disposables.push(geo, mat);

    const rockCoords: Array<[number, number, number]> = [
      [-6, 4, 1.1], [7, 5, 0.9], [-11, -3, 1.4], [10, -8, 1.2], [4, 11, 0.85], [-3, -10, 1.3],
    ];

    rockCoords.forEach(([x, z, s], idx) => {
      const y = getTerrainHeight(x, z);
      const rock = new Mesh(geo, mat);
      rock.position.set(x, y + s * 0.45, z);
      rock.scale.set(s * 1.2, s * 0.8, s);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
      this.physics.addStaticSphere(`rock_${idx}`, x, y + s * 0.45, z, s * 0.95);
    });
  }

  private buildCaveEntrance(): void {
    const { x, z } = this.caveCenter;
    const y = getTerrainHeight(x, z);
    const rockMat = new MeshStandardMaterial({ color: 0x262829, roughness: 0.95 });
    const wallGeo = new BoxGeometry(1.8, 4.2, 6.5);
    const roofGeo = new BoxGeometry(6.2, 1.6, 6.5);
    this.disposables.push(rockMat, wallGeo, roofGeo);

    const leftWall = new Mesh(wallGeo, rockMat);
    leftWall.position.set(x - 2.4, y + 1.8, z - 2.5);
    const rightWall = new Mesh(wallGeo, rockMat);
    rightWall.position.set(x + 2.4, y + 1.8, z - 2.5);
    const roof = new Mesh(roofGeo, rockMat);
    roof.position.set(x, y + 3.8, z - 2.5);

    this.scene.add(leftWall, rightWall, roof);
    this.physics.addStaticBox('cave_left', x - 2.4, y + 1.8, z - 2.5, 0.9, 2.1, 3.25);
    this.physics.addStaticBox('cave_right', x + 2.4, y + 1.8, z - 2.5, 0.9, 2.1, 3.25);
    this.physics.addStaticBox('cave_back', x, y + 1.8, z - 5.8, 2.6, 2.1, 0.6);
  }

  updateWind(time: number, windStrength: number): void {
    if (!this.grassMesh) return;
    // Lightweight wind sway on subset of grass instances
    const m = new Matrix4();
    const rot = new Matrix4();
    const count = Math.min(120, this.grassBaseMatrices.length);
    for (let i = 0; i < count; i++) {
      const sway = Math.sin(time * 2.2 + i * 0.5) * 0.08 * windStrength;
      rot.makeRotationZ(sway);
      m.multiplyMatrices(this.grassBaseMatrices[i], rot);
      this.grassMesh.setMatrixAt(i, m);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
