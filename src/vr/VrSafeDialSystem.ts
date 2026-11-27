import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import type { CliffVillaSafeHandle } from '../types';

export interface VrSafeDialCallbacks {
  onDialGrab: (hand: 'left' | 'right', combo: readonly [number, number, number], stage: number) => void;
  onDialTick: (hand: 'left' | 'right', isTarget: boolean) => void;
  onStageLocked: (hand: 'left' | 'right', stageIndex: number, digit: number, nextDigit: number | null) => void;
  onUnlocked: () => void;
}

export interface VrSafeDialFrameResult {
  readonly leftGripBusy: boolean;
  readonly rightGripBusy: boolean;
}

const DIAL_GRAB_RADIUS_SQ = 0.28 * 0.28;
const DIAL_STEPS = 100;
const RAD_PER_STEP = (Math.PI * 2) / DIAL_STEPS;
const TARGET_HOLD_SEC = 0.36;

/**
 * Physical VR Rotary Combination Safe Dial controller for the Cliffside Villa Wall Safe.
 *
 * - Reach your hand to the brushed-steel safe dial and hold Grip to turn it.
 * - Rotating your wrist turns the 0..99 combination wheel with crisp audio + haptic clicks
 *   on every detent, and a heavier tumbler drop click when crossing the target digit.
 * - Pausing briefly on each target number (19 -> 86 -> 07) locks the tumbler in green;
 *   all 3 tumblers swing the armored steel door open and unlock the Villa cash reserve!
 * Zero per-frame allocations.
 */
export class VrSafeDialSystem {
  private grabbingHand: 'left' | 'right' | null = null;
  private prevLeftGrip = false;
  private prevRightGrip = false;

  private dialAngle = 0; // radians, continuous
  private lastTickIndex = 0;
  private stage = 0; // 0, 1, 2 -> 3 = unlocked
  private targetHoldTimer = 0;
  private prevWristRoll = 0;
  private doorOpenAmount = 0;

  // Scratch math objects (0 per-frame allocations)
  private readonly handPosTmp = new THREE.Vector3();
  private readonly handQuatTmp = new THREE.Quaternion();
  private readonly handUpTmp = new THREE.Vector3();

  constructor(private readonly callbacks: VrSafeDialCallbacks) {}

  public reset(): void {
    this.grabbingHand = null;
    this.prevLeftGrip = false;
    this.prevRightGrip = false;
    this.targetHoldTimer = 0;
  }

  public update(
    dt: number,
    active: boolean,
    safe: CliffVillaSafeHandle | null | undefined,
    leftGripSpace: THREE.Object3D,
    rightGripSpace: THREE.Object3D,
    leftGripDown: boolean,
    rightGripDown: boolean
  ): VrSafeDialFrameResult {
    if (!safe) {
      return { leftGripBusy: false, rightGripBusy: false };
    }

    const clampedDt = Math.min(dt, 0.05);

    // Smoothly animate the hinged armored safe door whenever unlocked (from VR dial OR desktop [F])
    const targetOpen = safe.isUnlocked() ? 1 : 0;
    this.doorOpenAmount += (targetOpen - this.doorOpenAmount) * Math.min(1, clampedDt * 5.5);
    safe.doorPivot.rotation.y = this.doorOpenAmount * (Math.PI * 0.58);

    // Sync the 3 stage LEDs
    for (let i = 0; i < safe.ledMats.length; i++) {
      const lit = safe.isUnlocked() || i < this.stage;
      const mat = safe.ledMats[i];
      if (lit) {
        mat.color.setHex(0x22c55e);
        mat.emissive.setHex(0x22c55e);
        mat.emissiveIntensity = 1.55;
      } else {
        mat.color.setHex(0xef4444);
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = 0.75;
      }
    }

    if (!active || safe.isUnlocked()) {
      this.grabbingHand = null;
      this.prevLeftGrip = leftGripDown;
      this.prevRightGrip = rightGripDown;
      return { leftGripBusy: false, rightGripBusy: false };
    }

    // Check grab start on rising edge of either grip near the dial
    if (!this.grabbingHand) {
      if (rightGripDown && !this.prevRightGrip && this.isHandNearDial(rightGripSpace, safe.dialWorldPos)) {
        this.startGrab('right', rightGripSpace, safe);
      } else if (leftGripDown && !this.prevLeftGrip && this.isHandNearDial(leftGripSpace, safe.dialWorldPos)) {
        this.startGrab('left', leftGripSpace, safe);
      }
    }

    // Update active dial turning
    if (this.grabbingHand) {
      const gripDown = this.grabbingHand === 'left' ? leftGripDown : rightGripDown;
      const gripSpace = this.grabbingHand === 'left' ? leftGripSpace : rightGripSpace;

      if (!gripDown || !this.isHandNearDial(gripSpace, safe.dialWorldPos, 0.48)) {
        this.grabbingHand = null;
        this.targetHoldTimer = 0;
      } else {
        const currentRoll = this.sampleWristRoll(gripSpace);
        const deltaRoll = wrapAngle(currentRoll - this.prevWristRoll);
        this.prevWristRoll = currentRoll;

        // Amplify wrist twist slightly (1.45x) for effortless one-hand spinning in VR
        this.dialAngle += deltaRoll * 1.45;
        safe.setDialAngle(this.dialAngle);

        const rawStep = Math.round(this.dialAngle / RAD_PER_STEP);
        const currentNumber = ((rawStep % DIAL_STEPS) + DIAL_STEPS) % DIAL_STEPS;
        const targetNumber = safe.combination[this.stage];

        if (rawStep !== this.lastTickIndex) {
          this.lastTickIndex = rawStep;
          const isTarget = currentNumber === targetNumber;
          this.callbacks.onDialTick(this.grabbingHand, isTarget);
          this.targetHoldTimer = 0;
        }

        // Lock in the digit when resting on the target number (tolerance ±1 for comfortable VR ergonomics)
        const diff = Math.min(
          Math.abs(currentNumber - targetNumber),
          DIAL_STEPS - Math.abs(currentNumber - targetNumber)
        );
        if (diff <= 1) {
          this.targetHoldTimer += clampedDt;
          if (this.targetHoldTimer >= TARGET_HOLD_SEC) {
            this.targetHoldTimer = 0;
            const lockedStage = this.stage;
            this.stage++;
            const nextDigit = this.stage < 3 ? safe.combination[this.stage] : null;
            this.callbacks.onStageLocked(this.grabbingHand, lockedStage, targetNumber, nextDigit);

            if (this.stage >= 3) {
              safe.setUnlocked(true);
              safe.onUnlockCollect();
              this.callbacks.onUnlocked();
              this.grabbingHand = null;
            }
          }
        } else {
          this.targetHoldTimer = 0;
        }
      }
    }

    this.prevLeftGrip = leftGripDown;
    this.prevRightGrip = rightGripDown;

    return {
      leftGripBusy: this.grabbingHand === 'left',
      rightGripBusy: this.grabbingHand === 'right',
    };
  }

  private startGrab(
    hand: 'left' | 'right',
    gripSpace: THREE.Object3D,
    safe: CliffVillaSafeHandle
  ): void {
    this.grabbingHand = hand;
    this.prevWristRoll = this.sampleWristRoll(gripSpace);
    this.targetHoldTimer = 0;
    this.callbacks.onDialGrab(hand, safe.combination, this.stage);
  }

  private isHandNearDial(
    gripSpace: THREE.Object3D,
    dialWorldPos: THREE.Vector3,
    radiusOverride?: number
  ): boolean {
    gripSpace.updateMatrixWorld(true);
    gripSpace.getWorldPosition(this.handPosTmp);
    const dx = this.handPosTmp.x - dialWorldPos.x;
    const dy = this.handPosTmp.y - dialWorldPos.y;
    const dz = this.handPosTmp.z - dialWorldPos.z;
    const limSq = radiusOverride !== undefined ? radiusOverride * radiusOverride : DIAL_GRAB_RADIUS_SQ;
    return dx * dx + dy * dy + dz * dz <= limSq;
  }

  private sampleWristRoll(gripSpace: THREE.Object3D): number {
    gripSpace.getWorldQuaternion(this.handQuatTmp);
    // Project hand's local +Y vector onto the safe door plane (Y-Z plane, since safe faces +X)
    this.handUpTmp.set(0, 1, 0).applyQuaternion(this.handQuatTmp);
    return Math.atan2(this.handUpTmp.z, this.handUpTmp.y);
  }
}
