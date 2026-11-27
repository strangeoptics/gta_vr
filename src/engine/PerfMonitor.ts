import type * as THREE from 'three';

export interface PerfSnapshot {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  culledZones: number;
  totalZones: number;
}

const SNAPSHOT_INTERVAL_SEC = 0.35;

/**
 * Zero-allocation frame & WebGL render telemetry tracker.
 * Disables `renderer.info.autoReset` so `beginFrame()` + `endFrame()` capture
 * total draw-calls and triangles across shadow maps + WebXR stereo eyes (or Desktop PostFX).
 */
export class PerfMonitor {
  private readonly renderer: THREE.WebGLRenderer;
  private smoothedDt = 1 / 72;
  private accumSec = SNAPSHOT_INTERVAL_SEC;
  private lastCalls = 0;
  private lastTriangles = 0;

  private readonly snapshot: PerfSnapshot = {
    fps: 72,
    frameMs: 13.9,
    drawCalls: 0,
    triangles: 0,
    culledZones: 0,
    totalZones: 0,
  };

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.renderer.info.autoReset = false;
  }

  public beginFrame(): void {
    this.renderer.info.reset();
  }

  public endFrame(dt: number, culledZones: number, totalZones: number): PerfSnapshot {
    const clampedDt = dt > 0.001 && dt < 0.25 ? dt : this.smoothedDt;
    this.smoothedDt += (clampedDt - this.smoothedDt) * 0.12;
    this.lastCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;

    this.accumSec += clampedDt;
    if (this.accumSec >= SNAPSHOT_INTERVAL_SEC) {
      this.accumSec = 0;
      const safeDt = Math.max(0.001, this.smoothedDt);
      this.snapshot.fps = Math.round(1 / safeDt);
      this.snapshot.frameMs = Math.round(safeDt * 10000) * 0.1;
      this.snapshot.drawCalls = this.lastCalls;
      this.snapshot.triangles = this.lastTriangles;
      this.snapshot.culledZones = culledZones;
      this.snapshot.totalZones = totalZones;
    }

    return this.snapshot;
  }

  public getSnapshot(): PerfSnapshot {
    return this.snapshot;
  }
}
