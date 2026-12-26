/**
 * Streams the world in square chunks round the explorer. A far chunk shows a low
 * silhouette in place of its detail and has no colliders. The ground is never streamed.
 */

export const CHUNK_SIZE = 128;
/** A chunk loads when the explorer is this near to it... */
export const LOAD_DISTANCE = 260;
/** ...and unloads only when it is farther than this, so walking a border changes nothing. */
export const UNLOAD_DISTANCE = 340;

export const chunkKey = (x: number, z: number): string =>
  `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;

export type Chunk<Solid = unknown> = {
  key: string;
  /** Holds everything in the chunk, which may reach past its grid cell. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  detail: { visible: boolean } | null;
  silhouette: { visible: boolean } | null;
  solids: Solid[];
};

/** Metres from a point to the chunk's rectangle; 0 inside it. */
export const chunkDistance = ({ bounds: b }: Chunk, x: number, z: number): number =>
  Math.hypot(Math.max(0, b.minX - x, x - b.maxX), Math.max(0, b.minZ - z, z - b.maxZ));

export class WorldStreamer<Solid = unknown> {
  private near = new Set<string>();

  constructor(
    readonly chunks: readonly Chunk<Solid>[],
    private hooks: { load(chunk: Chunk<Solid>): void; unload(chunk: Chunk<Solid>): void },
  ) {}

  isLoaded(key: string): boolean {
    return this.near.has(key);
  }

  /**
   * Call with the explorer's position. `showAll` keeps every chunk's detail on screen,
   * for the Town View that looks across the whole town; colliders still follow the explorer.
   */
  update(x: number, z: number, showAll = false): void {
    for (const chunk of this.chunks) {
      const d = chunkDistance(chunk, x, z);
      const was = this.near.has(chunk.key);
      const is = was ? d <= UNLOAD_DISTANCE : d <= LOAD_DISTANCE;
      if (is && !was) {
        this.near.add(chunk.key);
        this.hooks.load(chunk);
      } else if (!is && was) {
        this.near.delete(chunk.key);
        this.hooks.unload(chunk);
      }
      if (chunk.detail) chunk.detail.visible = is || showAll;
      if (chunk.silhouette) chunk.silhouette.visible = !is && !showAll;
    }
  }
}
