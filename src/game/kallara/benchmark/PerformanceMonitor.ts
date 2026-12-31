import type { WebGLRenderer } from 'three';

export type QualityPreset = 'high' | 'medium' | 'low';

export interface BenchmarkSnapshot {
  preset: QualityPreset;
  /** Frames actually shown per second, from the time between frames. */
  fps: number;
  onePercentLowFps: number;
  /** Time between frames, including GPU work and vsync. */
  frameMs: { p50: number; p95: number; p99: number };
  /** JavaScript time inside a frame. It says nothing about GPU cost. */
  cpuFrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  physicsMs: number;
  aiMs: number;
}

export function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  return sortedAsc[Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil(p * sortedAsc.length) - 1))];
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

export class PerformanceMonitor {
  private readonly intervals: number[] = [];
  private readonly cpu: number[] = [];
  private readonly maxSamples = 600;
  private warmupFrames = 15;
  preset: QualityPreset = 'high';

  reset(): void {
    this.intervals.length = 0;
    this.cpu.length = 0;
    this.warmupFrames = 15;
  }

  /** @param intervalMs time since the previous frame began  @param cpuMs script time in this frame */
  recordFrame(intervalMs: number, cpuMs: number): void {
    if (this.warmupFrames > 0) {
      this.warmupFrames--;
      return;
    }
    this.intervals.push(intervalMs);
    this.cpu.push(cpuMs);
    if (this.intervals.length > this.maxSamples) {
      this.intervals.shift();
      this.cpu.shift();
    }
  }

  getSnapshot(renderer: WebGLRenderer, physicsMs: number, aiMs: number): BenchmarkSnapshot {
    const sorted = [...this.intervals].sort((a, b) => a - b);
    const avg = mean(sorted);
    const slowest = mean(sorted.slice(-Math.max(1, Math.ceil(sorted.length * 0.01))));
    const round = (v: number) => Number(v.toFixed(2));
    return {
      preset: this.preset,
      fps: avg > 0 ? Math.round(1000 / avg) : 0,
      onePercentLowFps: slowest > 0 ? Math.round(1000 / slowest) : 0,
      frameMs: { p50: round(percentile(sorted, 0.5)), p95: round(percentile(sorted, 0.95)), p99: round(percentile(sorted, 0.99)) },
      cpuFrameMs: round(mean(this.cpu)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      physicsMs: round(physicsMs),
      aiMs: round(aiMs),
    };
  }
}
