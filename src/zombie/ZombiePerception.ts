import * as THREE from 'three';
import type { World } from '../types';

export interface NoiseEventSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  priority: number;
  age: number;
  ttl: number;
}

const NOISE_POOL_SIZE = 16;
const VISION_COS_HALF_ANGLE = Math.cos((58 * Math.PI) / 180); // ~116 deg horizontal FOV

/**
 * Zero-allocation sensory perception system for zombies:
 * - Pooled Noise Event Bus (gunshots, vehicles, sprinting, thrown props, screamer calls)
 * - Vision Cone + staggered Raycast Line-of-Sight against city geometry
 */
export class ZombiePerception {
  private readonly noisePool: NoiseEventSlot[] = [];
  private noiseCursor = 0;
  private recentPlayerNoiseLevel = 0;

  // Scratch objects (0 per-frame allocations)
  private readonly raycaster = new THREE.Raycaster();
  private readonly originTmp = new THREE.Vector3();
  private readonly targetTmp = new THREE.Vector3();
  private readonly dirTmp = new THREE.Vector3();
  private readonly meshScratch: THREE.Object3D[] = [];

  constructor() {
    for (let i = 0; i < NOISE_POOL_SIZE; i++) {
      this.noisePool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        radius: 0,
        priority: 0,
        age: 0,
        ttl: 0,
      });
    }
  }

  public reset(): void {
    for (let i = 0; i < this.noisePool.length; i++) {
      this.noisePool[i].active = false;
    }
    this.recentPlayerNoiseLevel = 0;
  }

  /**
   * Emits a world-space noise impulse that attracts zombies within `radius` meters.
   * `priority` (1..10) lets louder events (gunshots, screamer) override footsteps.
   */
  public emitNoise(
    x: number,
    y: number,
    z: number,
    radius: number,
    priority = 5,
    fromPlayer = false
  ): void {
    if (radius <= 0.5) return;
    const slot = this.noisePool[this.noiseCursor];
    this.noiseCursor = (this.noiseCursor + 1) % NOISE_POOL_SIZE;

    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.radius = radius;
    slot.priority = priority;
    slot.age = 0;
    slot.ttl = Math.min(6.5, Math.max(1.8, radius * 0.08));

    if (fromPlayer) {
      const normalized = Math.min(1, radius / 70);
      if (normalized > this.recentPlayerNoiseLevel) {
        this.recentPlayerNoiseLevel = normalized;
      }
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.noisePool.length; i++) {
      const n = this.noisePool[i];
      if (!n.active) continue;
      n.age += dt;
      if (n.age >= n.ttl) {
        n.active = false;
      }
    }
    if (this.recentPlayerNoiseLevel > 0) {
      this.recentPlayerNoiseLevel = Math.max(0, this.recentPlayerNoiseLevel - dt * 0.45);
    }
  }

  public getPlayerNoiseLevel(): number {
    return this.recentPlayerNoiseLevel;
  }

  public getPlayerNoiseLabel(): 'LEISE' | 'HÖRBAR' | 'LAUT' {
    if (this.recentPlayerNoiseLevel >= 0.55) return 'LAUT';
    if (this.recentPlayerNoiseLevel >= 0.16) return 'HÖRBAR';
    return 'LEISE';
  }

  /**
   * Finds the highest-priority audible noise for a zombie at (zx, zy, zz).
   * Returns the matching slot or null (zero allocations).
   */
  public findAudibleNoise(
    zx: number,
    zy: number,
    zz: number,
    hearingScale: number
  ): NoiseEventSlot | null {
    let best: NoiseEventSlot | null = null;
    let bestScore = -1;

    for (let i = 0; i < this.noisePool.length; i++) {
      const n = this.noisePool[i];
      if (!n.active) continue;
      const effRadius = n.radius * hearingScale;
      const dx = n.x - zx;
      const dy = (n.y - zy) * 1.4;
      const dz = n.z - zz;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > effRadius * effRadius) continue;

      const dist = Math.sqrt(distSq);
      const freshness = 1 - n.age / n.ttl;
      const score = n.priority * 2.0 + (1 - dist / effRadius) * 3.0 + freshness;
      if (score > bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  /**
   * Checks whether a zombie at (zx, zy, zz) facing `yaw` can see a target at (tx, ty, tz).
   * Performs cheap distance + FOV cone check first, then raycasts against city meshes.
   */
  public canSeeTarget(
    zx: number,
    zy: number,
    zz: number,
    yaw: number,
    tx: number,
    ty: number,
    tz: number,
    visionRange: number,
    isNight: boolean,
    world: World
  ): boolean {
    const effRange = isNight ? visionRange * 0.72 : visionRange;
    const dx = tx - zx;
    const dy = ty - zy;
    const dz = tz - zz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq > effRange * effRange) return false;

    const dist = Math.sqrt(distSq);
    // Very close proximity (< 3.2 m) triggers 360° awareness
    if (dist > 3.2) {
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const horizLen = Math.hypot(dx, dz) || 1;
      const dot = (dx * fwdX + dz * fwdZ) / horizLen;
      if (dot < VISION_COS_HALF_ANGLE) return false;
    }

    // Raycast eye-to-chest for real building/wall occlusion
    this.originTmp.set(zx, zy + 1.55, zz);
    this.targetTmp.set(tx, ty + 1.15, tz);
    this.dirTmp.subVectors(this.targetTmp, this.originTmp);
    const rayLen = this.dirTmp.length();
    if (rayLen < 0.6) return true;
    this.dirTmp.multiplyScalar(1 / rayLen);

    const candidates = world.queryCameraMeshes(this.originTmp, this.targetTmp, this.meshScratch);
    if (candidates.length === 0) return true;

    this.raycaster.set(this.originTmp, this.dirTmp);
    this.raycaster.near = 0.35;
    this.raycaster.far = Math.max(0.4, rayLen - 0.45);
    const hits = this.raycaster.intersectObjects(candidates as THREE.Object3D[], false);
    return hits.length === 0;
  }
}
