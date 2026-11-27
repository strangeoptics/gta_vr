import * as THREE from 'three';
import type { AABB, World } from '../types';

export interface VrZeroGPushOffCallbacks {
  onPushOff?: (
    hand: 'left' | 'right',
    impulseX: number,
    impulseY: number,
    impulseZ: number,
    strength: number
  ) => void;
}

const HAND_SURFACE_REACH = 0.28; // m proximity to hull/wall/truss required to push off
const PUSH_SPEED_MIN = 0.48; // m/s minimum hand push speed
const PUSH_IMPULSE_GAIN = 1.65;
const PUSH_IMPULSE_MAX = 3.2;
const HAND_COOLDOWN_SEC = 0.32;

/**
 * Physical VR Zero-G Surface Push-Off ("Abstoßen").
 *
 * In vacuum there is nothing to swim against — waving your hands in open space produces
 * zero thrust. Only when a VR hand is within reach of a solid station hull, bulkhead,
 * airlock wall, or truss can you physically push off it to impart a reaction impulse
 * in the opposite direction (Newton's 3rd law). Zero per-frame allocations.
 */
export class VrZeroGPushOff {
  private readonly prevLeftLocal = new THREE.Vector3();
  private readonly prevRightLocal = new THREE.Vector3();
  private hasPrev = false;
  private leftCooldown = 0;
  private rightCooldown = 0;

  // Scratch math objects (0 per-frame allocations)
  private readonly handWorldPos = new THREE.Vector3();
  private readonly velLocalTmp = new THREE.Vector3();
  private readonly velWorldTmp = new THREE.Vector3();
  private readonly rigQuatTmp = new THREE.Quaternion();
  private readonly surfaceNormalTmp = new THREE.Vector3();
  private readonly nearbyColliders: AABB[] = [];

  constructor(private readonly callbacks: VrZeroGPushOffCallbacks = {}) {}

  public reset(): void {
    this.hasPrev = false;
    this.leftCooldown = 0;
    this.rightCooldown = 0;
  }

  public update(
    dt: number,
    isZeroG: boolean,
    world: World,
    cameraRig: THREE.Group,
    leftGripSpace: THREE.Object3D,
    rightGripSpace: THREE.Object3D
  ): void {
    if (!isZeroG) {
      if (this.hasPrev) this.reset();
      return;
    }

    const clampedDt = Math.min(Math.max(dt, 1e-4), 0.05);
    this.leftCooldown = Math.max(0, this.leftCooldown - clampedDt);
    this.rightCooldown = Math.max(0, this.rightCooldown - clampedDt);

    if (!this.hasPrev) {
      this.prevLeftLocal.copy(leftGripSpace.position);
      this.prevRightLocal.copy(rightGripSpace.position);
      this.hasPrev = true;
      return;
    }

    cameraRig.getWorldQuaternion(this.rigQuatTmp);

    this.processHand('left', clampedDt, world, leftGripSpace, this.prevLeftLocal);
    this.processHand('right', clampedDt, world, rightGripSpace, this.prevRightLocal);
  }

  private processHand(
    hand: 'left' | 'right',
    dt: number,
    world: World,
    gripSpace: THREE.Object3D,
    prevLocal: THREE.Vector3
  ): void {
    this.velLocalTmp.subVectors(gripSpace.position, prevLocal).divideScalar(dt);
    prevLocal.copy(gripSpace.position);

    // Ignore tracking glitches / teleports
    if (this.velLocalTmp.lengthSq() > 49) return;

    const cd = hand === 'left' ? this.leftCooldown : this.rightCooldown;
    if (cd > 0) return;

    const handSpeed = this.velLocalTmp.length();
    if (handSpeed < PUSH_SPEED_MIN) return;

    gripSpace.getWorldPosition(this.handWorldPos);
    const local = world.queryColliders(
      this.handWorldPos.x - HAND_SURFACE_REACH,
      this.handWorldPos.x + HAND_SURFACE_REACH,
      this.handWorldPos.z - HAND_SURFACE_REACH,
      this.handWorldPos.z + HAND_SURFACE_REACH,
      this.nearbyColliders
    );
    if (local.length === 0) return;

    if (!this.findClosestSurfaceNormal(this.handWorldPos, local, this.surfaceNormalTmp)) {
      return;
    }

    // Hand velocity in world space; pushing INTO or ALONG the surface pushes the astronaut away
    this.velWorldTmp.copy(this.velLocalTmp).applyQuaternion(this.rigQuatTmp);
    const reactionX = -this.velWorldTmp.x;
    const reactionY = -this.velWorldTmp.y;
    const reactionZ = -this.velWorldTmp.z;

    // Require reaction vector to have a positive outward component away from the surface
    const outwardDot =
      reactionX * this.surfaceNormalTmp.x +
      reactionY * this.surfaceNormalTmp.y +
      reactionZ * this.surfaceNormalTmp.z;
    if (outwardDot <= 0.2) return;

    const impulseMag = Math.min(
      PUSH_IMPULSE_MAX,
      (handSpeed - PUSH_SPEED_MIN + 0.35) * PUSH_IMPULSE_GAIN
    );
    // Blend 65% physical opposite hand velocity + 35% surface normal so push-offs always clear the wall
    const rLen = Math.hypot(reactionX, reactionY, reactionZ) || 1;
    let dirX = (reactionX / rLen) * 0.65 + this.surfaceNormalTmp.x * 0.35;
    let dirY = (reactionY / rLen) * 0.65 + this.surfaceNormalTmp.y * 0.35;
    let dirZ = (reactionZ / rLen) * 0.65 + this.surfaceNormalTmp.z * 0.35;
    const dLen = Math.hypot(dirX, dirY, dirZ) || 1;
    dirX /= dLen;
    dirY /= dLen;
    dirZ /= dLen;

    if (hand === 'left') {
      this.leftCooldown = HAND_COOLDOWN_SEC;
    } else {
      this.rightCooldown = HAND_COOLDOWN_SEC;
    }

    const strength = THREE.MathUtils.clamp(impulseMag / PUSH_IMPULSE_MAX, 0.25, 1);
    this.callbacks.onPushOff?.(
      hand,
      dirX * impulseMag,
      dirY * impulseMag,
      dirZ * impulseMag,
      strength
    );
  }

  private findClosestSurfaceNormal(
    pos: THREE.Vector3,
    colliders: readonly AABB[],
    outNormal: THREE.Vector3
  ): boolean {
    let bestDistSq = HAND_SURFACE_REACH * HAND_SURFACE_REACH;
    let found = false;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const qx = THREE.MathUtils.clamp(pos.x, b.minX, b.maxX);
      const qy = THREE.MathUtils.clamp(pos.y, b.minY, b.maxY);
      const qz = THREE.MathUtils.clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - qx;
      const dy = pos.y - qy;
      const dz = pos.z - qz;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < bestDistSq && distSq > 1e-8) {
        bestDistSq = distSq;
        const inv = 1 / Math.sqrt(distSq);
        nx = dx * inv;
        ny = dy * inv;
        nz = dz * inv;
        found = true;
      }
    }

    if (found) {
      outNormal.set(nx, ny, nz);
    }
    return found;
  }
}
