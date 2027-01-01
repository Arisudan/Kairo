import {
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
} from 'three';
import { KALLARA_CONFIG } from '../core/config';

/**
 * Minimal placeholder environment for Package 00.
 * Provides an atmospheric shoreline, dark ocean, and silhouette trees/monoliths
 * without coupling to KAIRO's shared city or EnvironmentManager.
 */
export class KallaraPlaceholderScene {
  readonly scene: Scene;
  private readonly root = new Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.scene = new Scene();
    this.scene.background = new Color(KALLARA_CONFIG.skyColor);
    this.scene.fog = new FogExp2(KALLARA_CONFIG.fogColor, KALLARA_CONFIG.fogDensity);

    this.setupLights();
    this.buildPlaceholderTerrain();
    this.scene.add(this.root);
  }

  private setupLights() {
    const ambient = new AmbientLight(0x3a4b5c, 0.7);
    const hemi = new HemisphereLight(0x6b8299, 0x1a1f24, 0.65);
    const moon = new DirectionalLight(0xaec6de, 1.25);
    moon.position.set(18, 28, -14);
    this.scene.add(ambient, hemi, moon);
  }

  private buildPlaceholderTerrain() {
    // Dark ocean plane
    const oceanGeo = new PlaneGeometry(400, 400);
    const oceanMat = new MeshStandardMaterial({ color: 0x0b1d26, roughness: 0.35, metalness: 0.15 });
    const ocean = new Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.2;
    this.root.add(ocean);
    this.disposables.push(oceanGeo, oceanMat);

    // Island landing shore
    const shoreGeo = new CylinderGeometry(28, 34, 1.2, 32);
    const shoreMat = new MeshStandardMaterial({ color: 0x2b2d28, roughness: 0.95 });
    const shore = new Mesh(shoreGeo, shoreMat);
    shore.position.set(0, -0.4, 0);
    this.root.add(shore);
    this.disposables.push(shoreGeo, shoreMat);

    // Placeholder pine silhouettes
    const trunkGeo = new CylinderGeometry(0.18, 0.28, 2.2, 6);
    const trunkMat = new MeshStandardMaterial({ color: 0x241c16, roughness: 0.95 });
    const foliageGeo = new ConeGeometry(1.4, 4.2, 7);
    const foliageMat = new MeshStandardMaterial({ color: 0x132419, roughness: 0.9 });
    this.disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat);

    const treeCoords: Array<[number, number]> = [
      [-8, -6], [-12, -10], [-4, -12], [6, -9], [11, -5],
      [9, -14], [-15, 2], [14, 3], [-6, -18], [3, -17],
    ];

    for (const [x, z] of treeCoords) {
      const trunk = new Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, 1.1, z);
      const foliage = new Mesh(foliageGeo, foliageMat);
      foliage.position.set(x, 3.6, z);
      this.root.add(trunk, foliage);
    }

    // Mysterious Kallara monolith marker
    const monolithGeo = new BoxGeometry(1.2, 4.5, 0.6);
    const monolithMat = new MeshStandardMaterial({ color: 0x1b2026, roughness: 0.6, metalness: 0.2 });
    const monolith = new Mesh(monolithGeo, monolithMat);
    monolith.position.set(0, 2.25, -8);
    this.root.add(monolith);
    this.disposables.push(monolithGeo, monolithMat);
  }

  dispose() {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
    this.scene.clear();
  }
}
