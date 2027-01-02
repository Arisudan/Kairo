import * as THREE from 'three';
import { KallaraTerrainMaterial } from './KallaraTerrainMaterial';

/**
 * KallaraTerrainBuilder: Creates a textured ground plane covering the playable world.
 * Uses the island repo textures for realistic grass/moss coverage.
 */
export class KallaraTerrainBuilder {
  private terrainMesh: THREE.Mesh | null = null;
  private material: KallaraTerrainMaterial | null = null;

  /**
   * Build and return the terrain mesh with realistic texturing.
   */
  async build(): Promise<THREE.Mesh> {
    // Create terrain material with loaded textures
    this.material = new KallaraTerrainMaterial();
    const shaderMat = await this.material.loadAndCreate();

    // Create a large plane to cover the playable world
    // The island terrain extends roughly ±128m from origin
    const geometry = new THREE.PlaneGeometry(512, 512, 128, 128);
    geometry.rotateX(-Math.PI / 2); // Lay flat
    geometry.translate(0, -0.05, 0); // Slight offset to prevent z-fighting

    this.terrainMesh = new THREE.Mesh(geometry, shaderMat);
    this.terrainMesh.name = 'kallara-terrain';
    this.terrainMesh.castShadow = true;
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.renderOrder = -10; // Render before other objects

    return this.terrainMesh;
  }

  /**
   * Update terrain effects (wetness from weather, time for animations).
   */
  update(dt: number, wetness: number, elapsedTime: number): void {
    if (this.material) {
      this.material.setWetness(wetness);
      this.material.updateTime(elapsedTime);
    }
  }

  /**
   * Get the terrain mesh.
   */
  getMesh(): THREE.Mesh | null {
    return this.terrainMesh;
  }

  /**
   * Dispose resources.
   */
  dispose(): void {
    if (this.terrainMesh) {
      (this.terrainMesh.geometry as THREE.BufferGeometry).dispose();
    }
    this.material?.dispose();
  }
}
