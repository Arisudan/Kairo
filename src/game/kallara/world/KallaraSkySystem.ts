import * as THREE from 'three';
import type { KallaraPBRMaterials } from './KallaraPBRMaterials';

/**
 * KallaraSkySystem: Dynamic sky dome that responds to time of day and weather.
 */
export class KallaraSkySystem {
  private skyMesh: THREE.Mesh | null = null;
  private materials: KallaraPBRMaterials;

  constructor(private scene: THREE.Scene, materials: KallaraPBRMaterials, private camera: THREE.Camera) {
    this.materials = materials;
  }

  /**
   * Create sky dome (large sphere that follows camera).
   */
  createSkyDome(): void {
    const geometry = new THREE.IcosahedronGeometry(500, 4); // Large sphere
    const skyMat = this.materials.createSkyMaterial();

    this.skyMesh = new THREE.Mesh(geometry, skyMat);
    this.skyMesh.name = 'sky-dome';
    this.skyMesh.castShadow = false;
    this.skyMesh.receiveShadow = false;
    this.skyMesh.renderOrder = -100; // Render first (background)

    this.scene.add(this.skyMesh);
  }

  /**
   * Update sky to follow camera and respond to time/weather.
   */
  update(dt: number, timeOfDay: number, weather: string): void {
    if (!this.skyMesh) return;

    // Sky follows camera
    this.skyMesh.position.copy(this.camera.position);

    // Update colors based on time and weather
    this.materials.updateSky(dt, timeOfDay, weather);
  }

  /**
   * Dispose sky resources.
   */
  dispose(): void {
    if (this.skyMesh) {
      (this.skyMesh.geometry as THREE.BufferGeometry).dispose();
      (this.skyMesh.material as THREE.Material).dispose();
    }
  }
}
