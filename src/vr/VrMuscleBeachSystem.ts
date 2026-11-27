import * as THREE from 'three';
import type { MuscleBeachHandle } from '../world/gym/MuscleBeachGym';
import {
  BENCH_BAR_REST_Y,
  BENCH_X,
  BENCH_Z,
  isNearMuscleBeach,
  PULLUP_BAR_Y,
  PULLUP_X,
  PULLUP_Z,
  PUNCHBAG_CENTER_Y,
  PUNCHBAG_HALF_HEIGHT,
  PUNCHBAG_RADIUS,
  PUNCHBAG_X,
  PUNCHBAG_Z,
} from '../world/gym/MuscleBeachLayout';

export interface VrMuscleBeachCallbacks {
  onPunchHaptic(hand: 'left' | 'right', strength: number): void;
  onRepHaptic(strength: number): void;
}

/**
 * Meta Quest 3 VR Hands-On Workout System for Muscle Beach '86:
 * - Physical Punching Bag: tracks 3D velocity of both hands and applies real punch impulse + haptics
 * - Physical Bench Press: tracks raising/lowering both hands above the barbell rack
 * - Physical Pull-Up Bar: tracks reaching up to the bar and pulling both hands downward
 * Zero per-frame heap allocations.
 */
export class VrMuscleBeachSystem {
  private readonly prevLeft = new THREE.Vector3();
  private readonly prevRight = new THREE.Vector3();
  private initialized = false;

  private leftPunchCooldown = 0;
  private rightPunchCooldown = 0;

  // Bench press & pull-up physical cycle latches
  private benchPhase: 'low' | 'high' = 'low';
  private pullupPhase: 'high' | 'low' = 'low';

  public reset(): void {
    this.initialized = false;
    this.leftPunchCooldown = 0;
    this.rightPunchCooldown = 0;
    this.benchPhase = 'low';
    this.pullupPhase = 'low';
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    leftHandPos: THREE.Vector3,
    rightHandPos: THREE.Vector3,
    gym: MuscleBeachHandle | null,
    callbacks: VrMuscleBeachCallbacks
  ): void {
    if (!gym || dt <= 0.0001 || !isNearMuscleBeach(playerPos, 3.5)) {
      this.initialized = false;
      return;
    }

    if (!this.initialized) {
      this.prevLeft.copy(leftHandPos);
      this.prevRight.copy(rightHandPos);
      this.initialized = true;
      return;
    }

    if (this.leftPunchCooldown > 0) this.leftPunchCooldown = Math.max(0, this.leftPunchCooldown - dt);
    if (this.rightPunchCooldown > 0) this.rightPunchCooldown = Math.max(0, this.rightPunchCooldown - dt);

    const invDt = 1 / Math.min(dt, 0.05);

    // 1. Physical Punching Bag collision & velocity impulse
    this.checkHandPunch('left', leftHandPos, this.prevLeft, invDt, gym, callbacks);
    this.checkHandPunch('right', rightHandPos, this.prevRight, invDt, gym, callbacks);

    // 2. Physical Bench Press (both hands near barbell, pushing up > 0.34m and lowering back)
    const benchDist = Math.hypot(playerPos.x - BENCH_X, playerPos.z - BENCH_Z);
    if (benchDist < 1.9) {
      const avgY = (leftHandPos.y + rightHandPos.y) * 0.5;
      const liftNorm = (avgY - (BENCH_BAR_REST_Y - 0.1)) / 0.42;
      gym.controller.setVrBarbellLift(liftNorm);
      if (this.benchPhase === 'low' && liftNorm >= 0.85) {
        this.benchPhase = 'high';
        gym.controller.recordVrRep('bench');
        callbacks.onRepHaptic(0.65);
      } else if (this.benchPhase === 'high' && liftNorm <= 0.25) {
        this.benchPhase = 'low';
      }
    }

    // 3. Physical Pull-Up Bar (reach high near bar, pull down past chest height)
    const pullDist = Math.hypot(playerPos.x - PULLUP_X, playerPos.z - PULLUP_Z);
    if (pullDist < 1.8) {
      const avgY = (leftHandPos.y + rightHandPos.y) * 0.5;
      if (this.pullupPhase === 'low' && avgY >= PULLUP_BAR_Y - 0.36) {
        this.pullupPhase = 'high';
      } else if (this.pullupPhase === 'high' && avgY <= PULLUP_BAR_Y - 0.72) {
        this.pullupPhase = 'low';
        gym.controller.recordVrRep('pullup');
        callbacks.onRepHaptic(0.6);
      }
    }

    this.prevLeft.copy(leftHandPos);
    this.prevRight.copy(rightHandPos);
  }

  private checkHandPunch(
    hand: 'left' | 'right',
    cur: THREE.Vector3,
    prev: THREE.Vector3,
    invDt: number,
    gym: MuscleBeachHandle,
    callbacks: VrMuscleBeachCallbacks
  ): void {
    const cooldown = hand === 'left' ? this.leftPunchCooldown : this.rightPunchCooldown;
    if (cooldown > 0) return;

    const dx = cur.x - PUNCHBAG_X;
    const dz = cur.z - PUNCHBAG_Z;
    const horizDist = Math.hypot(dx, dz);
    const vertDist = Math.abs(cur.y - PUNCHBAG_CENTER_Y);

    if (horizDist <= PUNCHBAG_RADIUS + 0.16 && vertDist <= PUNCHBAG_HALF_HEIGHT + 0.1) {
      const vx = (cur.x - prev.x) * invDt;
      const vz = (cur.z - prev.z) * invDt;
      const speed = Math.hypot(vx, vz);
      if (speed >= 1.35) {
        const dirX = vx / speed;
        const dirZ = vz / speed;
        const strength = Math.min(1.5, (speed - 0.8) / 2.6);
        gym.controller.applyPunchBagHit(dirX, dirZ, strength);
        callbacks.onPunchHaptic(hand, Math.min(1, 0.35 + strength * 0.5));
        if (hand === 'left') {
          this.leftPunchCooldown = 0.24;
        } else {
          this.rightPunchCooldown = 0.24;
        }
      }
    }
  }
}
