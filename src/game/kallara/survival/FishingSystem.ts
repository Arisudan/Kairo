import { Vector3, Group, Mesh, SphereGeometry, MeshStandardMaterial, BoxGeometry, Scene } from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';

export interface FishingSpot {
  id: string;
  position: Vector3;
  type: 'river' | 'coast';
  fishPerDay: number;
}

export const FISHING_SPOTS: FishingSpot[] = [
  { id: 'beach_shallows', position: new Vector3(5, 0, 1485), type: 'coast', fishPerDay: 3 },
  { id: 'north_cove', position: new Vector3(80, 0, 1250), type: 'coast', fishPerDay: 2 },
  { id: 'river_north', position: new Vector3(140, 0, 1100), type: 'river', fishPerDay: 4 },
  { id: 'river_east', position: new Vector3(180, 0, 1400), type: 'river', fishPerDay: 3 },
];

export interface GatheringSpot {
  id: string;
  position: Vector3;
  plant: 'berries' | 'mushroom' | 'medicinal_herbs';
  respawnTime: number; // seconds
  lastHarvest: number; // time
  available: boolean;
  visual?: Group; // 3D visualization
}

export const GATHERING_SPOTS: GatheringSpot[] = [
  { id: 'berry_grove_1', position: new Vector3(20, 0, 1510), plant: 'berries', respawnTime: 180, lastHarvest: 0, available: true },
  { id: 'berry_grove_2', position: new Vector3(100, 0, 1350), plant: 'berries', respawnTime: 180, lastHarvest: 0, available: true },
  { id: 'mushroom_forest', position: new Vector3(150, 0, 1200), plant: 'mushroom', respawnTime: 240, lastHarvest: 0, available: true },
  { id: 'herb_meadow', position: new Vector3(70, 0, 1420), plant: 'medicinal_herbs', respawnTime: 300, lastHarvest: 0, available: true },
];

export class FishingSystem {
  private spots = [...FISHING_SPOTS];
  private gatheringSpots: GatheringSpot[] = [];
  private lastCatchTime: Record<string, number> = {};
  private disposables: Array<{ dispose: () => void }> = [];
  private elapsed = 0;

  constructor(scene: Scene) {
    // Create visual plants for gathering spots
    this.gatheringSpots = GATHERING_SPOTS.map(spot => ({
      ...spot,
      visual: this.createPlantVisual(spot, scene),
    }));
  }

  private createPlantVisual(spot: GatheringSpot, scene: Scene): Group {
    const visual = new Group();
    visual.position.copy(spot.position);

    if (spot.plant === 'berries') {
      // Berry bush: cluster of small spheres
      const berryMat = new MeshStandardMaterial({ color: 0x8b1a1a, roughness: 0.6 });
      this.disposables.push(berryMat);
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const radius = 0.4;
        const berryGeo = new SphereGeometry(0.15, 6, 6);
        const berry = new Mesh(berryGeo, berryMat);
        berry.position.set(Math.cos(angle) * radius, 0.3 + Math.sin(angle * 2) * 0.2, Math.sin(angle) * radius);
        berry.castShadow = true;
        visual.add(berry);
        this.disposables.push(berryGeo);
      }
      // Bush stem
      const stemGeo = new BoxGeometry(0.3, 0.6, 0.3);
      const stemMat = new MeshStandardMaterial({ color: 0x3a5a2a, roughness: 0.9 });
      const stem = new Mesh(stemGeo, stemMat);
      stem.position.y = 0.3;
      stem.castShadow = true;
      visual.add(stem);
      this.disposables.push(stemGeo, stemMat);
    } else if (spot.plant === 'mushroom') {
      // Mushroom cluster
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const mushroomGeo = new SphereGeometry(0.2, 8, 6);
        const capMat = new MeshStandardMaterial({ color: 0xaa4444, roughness: 0.8 });
        const cap = new Mesh(mushroomGeo, capMat);
        cap.scale.y = 0.6;
        cap.position.set(Math.cos(angle) * 0.3, 0.2, Math.sin(angle) * 0.3);
        cap.castShadow = true;
        visual.add(cap);
        this.disposables.push(mushroomGeo, capMat);
      }
    } else if (spot.plant === 'medicinal_herbs') {
      // Herb patch: tall thin stems with leaves
      const herbMat = new MeshStandardMaterial({ color: 0x4a7a3a, roughness: 0.9 });
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const stemGeo = new BoxGeometry(0.08, 0.5, 0.08);
        const herb = new Mesh(stemGeo, herbMat);
        herb.position.set(Math.cos(angle) * 0.25, 0.25, Math.sin(angle) * 0.25);
        herb.castShadow = true;
        visual.add(herb);
        this.disposables.push(stemGeo);
      }
      this.disposables.push(herbMat);
    }

    scene.add(visual);
    return visual;
  }

  /**
   * Try to catch fish at a spot. Returns null if unavailable or time since last catch is too short.
   */
  tryFish(spotId: string, currentTime: number): { item: 'fish'; count: number } | null {
    const spot = this.spots.find((s) => s.id === spotId);
    if (!spot) return null;

    const lastCatch = this.lastCatchTime[spotId] ?? 0;
    const timeSinceLastCatch = currentTime - lastCatch;
    const minTime = 60 / spot.fishPerDay; // Inversely proportional to fish density

    if (timeSinceLastCatch < minTime) return null; // Too soon

    // 70% chance to catch something
    if (Math.random() < 0.7) {
      this.lastCatchTime[spotId] = currentTime;
      return { item: 'fish', count: 1 };
    }
    return null;
  }

  getNearbyFishingSpot(pos: Vector3, range = 3): FishingSpot | null {
    for (const spot of this.spots) {
      if (pos.distanceTo(spot.position) < range) return spot;
    }
    return null;
  }

  /**
   * Gather plants at a spot. Returns null if unavailable or not yet respawned.
   */
  tryGather(spotId: string, currentTime: number): { item: string; count: number } | null {
    const spot = this.gatheringSpots.find((s) => s.id === spotId);
    if (!spot || !spot.available) return null;

    // Mark as harvested
    spot.available = false;
    spot.lastHarvest = currentTime;

    // Respawn timer started
    setTimeout(
      () => {
        spot.available = true;
      },
      spot.respawnTime * 1000,
    );

    // Gather 1–3 of the plant
    const count = 1 + Math.floor(Math.random() * 2);
    return { item: spot.plant, count };
  }

  getNearbyGatheringSpot(pos: Vector3, range = 3): GatheringSpot | null {
    for (const spot of this.gatheringSpots) {
      if (spot.available && pos.distanceTo(spot.position) < range) return spot;
    }
    return null;
  }

  /**
   * Check if a gathering spot is ready to harvest.
   */
  isSpotAvailable(spotId: string): boolean {
    const spot = this.gatheringSpots.find((s) => s.id === spotId);
    return spot ? spot.available : false;
  }

  /**
   * Get all gathering spots within a range, available or not.
   */
  getNearbyGatheringSpots(pos: Vector3, range = 50): GatheringSpot[] {
    return this.gatheringSpots.filter((s) => pos.distanceTo(s.position) < range);
  }

  /**
   * Get all fishing spots within a range.
   */
  getNearbyFishingSpots(pos: Vector3, range = 50): FishingSpot[] {
    return this.spots.filter((s) => pos.distanceTo(s.position) < range);
  }
}
