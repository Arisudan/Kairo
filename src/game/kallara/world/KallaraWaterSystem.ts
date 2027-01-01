import * as THREE from 'three';
import type { KallaraPBRMaterials } from './KallaraPBRMaterials';

/**
 * KallaraWaterSystem: Realistic water with wave simulation, reflections, and weather effects.
 */
export class KallaraWaterSystem {
  private waterMesh: THREE.Mesh | null = null;
  private materials: KallaraPBRMaterials;
  private waterLevel = 0; // Adjustable for flooding/rain

  constructor(private scene: THREE.Scene, materials: KallaraPBRMaterials) {
    this.materials = materials;
  }

  /**
   * Create water geometry for lakes/rivers in the world.
   * Placed at specific locations from the island map.
   */
  createWaterBodies(): void {
    // Main lake at center (from island map)
    this.createWaterPlane(0, 0, 100, 150, 'lake');

    // Shallow stream to the east
    this.createWaterPlane(80, 0, 20, 300, 'stream');

    // Beach/shallow water to south
    this.createWaterPlane(0, -100, 150, 50, 'beach');
  }

  /**
   * Create a single water plane with wave animation.
   */
  private createWaterPlane(x: number, z: number, width: number, length: number, type: string): void {
    const geometry = new THREE.PlaneGeometry(width, length, 64, 64);
    geometry.rotateX(-Math.PI / 2); // Lay flat
    geometry.translate(x, this.waterLevel, z);

    const waterMat = this.materials.createWaterMaterial();
    const water = new THREE.Mesh(geometry, waterMat);

    water.name = `water-${type}`;
    water.castShadow = false;
    water.receiveShadow = true;
    water.renderOrder = -5; // Before terrain, after background

    this.scene.add(water);

    // Store reference for updates
    if (type === 'lake') {
      this.waterMesh = water;
    }
  }

  /**
   * Update water effects based on time and weather.
   */
  update(dt: number, elapsedTime: number, weather: string): void {
    this.materials.updateWater(dt, elapsedTime, weather === 'storm' ? 1.0 : weather === 'rain' ? 0.5 : 0.0);

    // Water level rises slightly in heavy rain (visual flooding effect)
    const targetLevel = weather === 'storm' ? 0.3 : weather === 'rain' ? 0.1 : 0;
    this.waterLevel = THREE.MathUtils.lerp(this.waterLevel, targetLevel, dt * 0.5);
  }

  /**
   * Dispose water resources.
   */
  dispose(): void {
    if (this.waterMesh) {
      (this.waterMesh.geometry as THREE.BufferGeometry).dispose();
      (this.waterMesh.material as THREE.Material).dispose();
    }
  }
}
