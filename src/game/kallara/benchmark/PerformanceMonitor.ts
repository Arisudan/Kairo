import type { WebGLRenderer } from 'three';

export type QualityPreset = 'high' | 'medium' | 'low';

export interface BenchmarkSnapshot {
  preset: QualityPreset;
  fps: number;
  onePercentLowFps: number;
  cpuFrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  physicsMs: number;
  aiMs: number;
}

export class PerformanceMonitor {
  private frameTimes: number[] = [];
  private readonly maxSamples = 120;
  private warmupFrames = 15;
  preset: QualityPreset = 'high';

  reset(): void {
    this.frameTimes.length = 0;
  }

  recordFrame(frameMs: number): void {
    if (this.warmupFrames > 0) {
      this.warmupFrames--;
      return;
    }
    this.frameTimes.push(frameMs);
    if (this.frameTimes.length > this.maxSamples) {
      this.frameTimes.shift();
    }
  }

  getSnapshot(renderer: WebGLRenderer, physicsMs: number, aiMs: number): BenchmarkSnapshot {
    const count = this.frameTimes.length || 1;
    const avgMs = this.frameTimes.reduce((a, b) => a + b, 0) / count;
    const sorted = [...this.frameTimes].sort((a, b) => b - a);
    const p99Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.01))] ?? avgMs;

    return {
      preset: this.preset,
      fps: avgMs > 0 ? Math.round(1000 / avgMs) : 0,
      onePercentLowFps: p99Ms > 0 ? Math.round(1000 / p99Ms) : 0,
      cpuFrameMs: Number(avgMs.toFixed(2)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      physicsMs: Number(physicsMs.toFixed(2)),
      aiMs: Number(aiMs.toFixed(2)),
    };
  }
}
