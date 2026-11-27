import * as THREE from 'three';

export interface VrSwimCallbacks {
  onStrokeHaptics?: (hand: 'left' | 'right', strength: number) => void;
  onWaterStrokeAudio?: (strength: number) => void;
}

export interface VrSwimResult {
  readonly active: boolean;
  readonly velX: number;
  readonly velZ: number;
}

const STROKE_SPEED_MIN = 0.42; // m/s backward pull threshold
const MAX_SWIM_SPEED = 5.4;
const WATER_DRAG = 2.6;
const THRUST_GAIN = 2.35;

/**
 * Physical VR Arm-Stroke Swimming system (Breaststroke & Freestyle Crawl).
 *
 * Tracks both VR hands in `cameraRig`-local space (so rig translation never creates feedback loops).
 * Pulling either or both hands backward (or sweeping outward-and-back for breaststroke) relative
 * to your gaze direction propels you smoothly forward through the ocean or Cliffside Villa
 * infinity pool with water-resistance haptics and splash audio. Zero per-frame allocations.
 */
export class VrSwimSystem {
  private prevLeftLocal = new THREE.Vector3();
  private prevRightLocal = new THREE.Vector3();
  private hasPrev = false;

  private swimVelX = 0;
  private swimVelZ = 0;
  private leftHapticCd = 0;
  private rightHapticCd = 0;
  private audioCd = 0;

  // Scratch math objects (0 per-frame allocations)
  private readonly velLocalTmp = new THREE.Vector3();
  private readonly velWorldTmp = new THREE.Vector3();
  private readonly rigQuatTmp = new THREE.Quaternion();

  constructor(private readonly callbacks: VrSwimCallbacks = {}) {}

  public reset(): void {
    this.hasPrev = false;
    this.swimVelX = 0;
    this.swimVelZ = 0;
    this.leftHapticCd = 0;
    this.rightHapticCd = 0;
    this.audioCd = 0;
  }

  public update(
    dt: number,
    isSwimming: boolean,
    cameraRig: THREE.Group,
    headWorldYaw: number,
    leftGripSpace: THREE.Object3D,
    rightGripSpace: THREE.Object3D
  ): VrSwimResult {
    if (!isSwimming) {
      if (this.hasPrev) this.reset();
      return { active: false, velX: 0, velZ: 0 };
    }

    const clampedDt = Math.min(Math.max(dt, 1e-4), 0.05);
    this.leftHapticCd = Math.max(0, this.leftHapticCd - clampedDt);
    this.rightHapticCd = Math.max(0, this.rightHapticCd - clampedDt);
    this.audioCd = Math.max(0, this.audioCd - clampedDt);

    if (!this.hasPrev) {
      this.prevLeftLocal.copy(leftGripSpace.position);
      this.prevRightLocal.copy(rightGripSpace.position);
      this.hasPrev = true;
      return { active: false, velX: 0, velZ: 0 };
    }

    // Apply natural water drag
    const drag = Math.exp(-WATER_DRAG * clampedDt);
    this.swimVelX *= drag;
    this.swimVelZ *= drag;

    cameraRig.getWorldQuaternion(this.rigQuatTmp);
    const fwdX = -Math.sin(headWorldYaw);
    const fwdZ = -Math.cos(headWorldYaw);

    let maxStrokeStrength = 0;

    maxStrokeStrength = Math.max(
      maxStrokeStrength,
      this.processHandStroke(
        'left',
        clampedDt,
        leftGripSpace.position,
        this.prevLeftLocal,
        fwdX,
        fwdZ
      )
    );
    maxStrokeStrength = Math.max(
      maxStrokeStrength,
      this.processHandStroke(
        'right',
        clampedDt,
        rightGripSpace.position,
        this.prevRightLocal,
        fwdX,
        fwdZ
      )
    );

    if (maxStrokeStrength > 0.28 && this.audioCd <= 0) {
      this.audioCd = 0.42;
      this.callbacks.onWaterStrokeAudio?.(maxStrokeStrength);
    }

    // Clamp max horizontal arm-stroke swim velocity
    const speed = Math.hypot(this.swimVelX, this.swimVelZ);
    if (speed > MAX_SWIM_SPEED) {
      const s = MAX_SWIM_SPEED / speed;
      this.swimVelX *= s;
      this.swimVelZ *= s;
    }

    return {
      active: speed > 0.12,
      velX: this.swimVelX,
      velZ: this.swimVelZ,
    };
  }

  private processHandStroke(
    hand: 'left' | 'right',
    dt: number,
    curLocal: THREE.Vector3,
    prevLocal: THREE.Vector3,
    fwdX: number,
    fwdZ: number
  ): number {
    this.velLocalTmp.subVectors(curLocal, prevLocal).divideScalar(dt);
    prevLocal.copy(curLocal);

    // Ignore tracking glitches / teleports
    if (this.velLocalTmp.lengthSq() > 49) return 0;

    this.velWorldTmp.copy(this.velLocalTmp).applyQuaternion(this.rigQuatTmp);

    // Backward pull along gaze (crawl & breaststroke) + slight downward paddle component
    const backPull = -(this.velWorldTmp.x * fwdX + this.velWorldTmp.z * fwdZ);
    const downPull = Math.max(0, -this.velWorldTmp.y) * 0.35;
    const effectivePull = backPull + downPull;

    if (effectivePull <= STROKE_SPEED_MIN) return 0;

    const excess = Math.min(3.2, effectivePull - STROKE_SPEED_MIN);
    const impulse = excess * THRUST_GAIN * dt;

    // Blend 80% along gaze forward + 20% opposite horizontal hand pull for natural steering
    const oppX = -this.velWorldTmp.x;
    const oppZ = -this.velWorldTmp.z;
    const oppLen = Math.hypot(oppX, oppZ);
    const dirX = oppLen > 0.1 ? fwdX * 0.8 + (oppX / oppLen) * 0.2 : fwdX;
    const dirZ = oppLen > 0.1 ? fwdZ * 0.8 + (oppZ / oppLen) * 0.2 : fwdZ;
    const dirLen = Math.hypot(dirX, dirZ) || 1;

    this.swimVelX += (dirX / dirLen) * impulse;
    this.swimVelZ += (dirZ / dirLen) * impulse;

    const strength = THREE.MathUtils.clamp(excess / 2.2, 0.15, 1);
    if (hand === 'left' && this.leftHapticCd <= 0) {
      this.leftHapticCd = 0.16;
      this.callbacks.onStrokeHaptics?.('left', strength);
    } else if (hand === 'right' && this.rightHapticCd <= 0) {
      this.rightHapticCd = 0.16;
      this.callbacks.onStrokeHaptics?.('right', strength);
    }

    return strength;
  }
}
