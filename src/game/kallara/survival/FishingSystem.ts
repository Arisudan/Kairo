import { Vector3 } from 'three';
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
}

export const GATHERING_SPOTS: GatheringSpot[] = [
  { id: 'berry_grove_1', position: new Vector3(20, 0, 1510), plant: 'berries', respawnTime: 180, lastHarvest: 0, available: true },
  { id: 'berry_grove_2', position: new Vector3(100, 0, 1350), plant: 'berries', respawnTime: 180, lastHarvest: 0, available: true },
  { id: 'mushroom_forest', position: new Vector3(150, 0, 1200), plant: 'mushroom', respawnTime: 240, lastHarvest: 0, available: true },
  { id: 'herb_meadow', position: new Vector3(70, 0, 1420), plant: 'medicinal_herbs', respawnTime: 300, lastHarvest: 0, available: true },
];

export class FishingSystem {
  private spots = [...FISHING_SPOTS];
  private gatheringSpots = [...GATHERING_SPOTS];
  private lastCatchTime: Record<string, number> = {};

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
