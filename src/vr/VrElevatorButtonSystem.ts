import * as THREE from 'three';
import type { PhysicalElevatorButton } from '../types';

export interface VrElevatorButtonCallbacks {
  hasHotelRoomKey: () => boolean;
  onActivate: (button: PhysicalElevatorButton, hand: 'left' | 'right') => void;
  onRejected: (button: PhysicalElevatorButton, hand: 'left' | 'right') => void;
}

const TOUCH_RADIUS_SQ = 0.115 * 0.115;
const TRIGGER_COOLDOWN_SEC = 1.4;

/**
 * Physical finger-press controller for the Art Deco call buttons
 * flanking the HEDERA Hotel elevators (Lobby & 3rd Floor).
 * Zero per-frame allocations.
 */
export class VrElevatorButtonSystem {
  private cooldown = 0;
  private readonly pressAnim = new Map<string, number>();
  private readonly rejectFlash = new Map<string, number>();

  constructor(private readonly callbacks: VrElevatorButtonCallbacks) {}

  public reset(): void {
    this.cooldown = 0;
    this.pressAnim.clear();
    this.rejectFlash.clear();
  }

  public update(
    dt: number,
    active: boolean,
    buttons: readonly PhysicalElevatorButton[] | undefined,
    leftTipWorld: THREE.Vector3,
    rightTipWorld: THREE.Vector3
  ): void {
    if (!buttons || buttons.length === 0) return;

    const clampedDt = Math.min(dt, 0.05);
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - clampedDt);
    }

    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      let anim = this.pressAnim.get(btn.id) ?? 0;
      let rej = this.rejectFlash.get(btn.id) ?? 0;

      if (anim > 0) {
        anim = Math.max(0, anim - clampedDt * 5.2);
        this.pressAnim.set(btn.id, anim);
      }
      if (rej > 0) {
        rej = Math.max(0, rej - clampedDt * 2.8);
        this.rejectFlash.set(btn.id, rej);
      }

      // Physical button travel into the brass escutcheon plate
      btn.buttonMesh.position.z = btn.baseLocalZ - anim * 0.018;

      if (rej > 0.01) {
        btn.ringMat.color.setHex(0xef4444);
        btn.ringMat.emissive.setHex(0xef4444);
        btn.ringMat.emissiveIntensity = 1.6;
      } else if (anim > 0.05) {
        btn.ringMat.color.setHex(0x22c55e);
        btn.ringMat.emissive.setHex(0x22c55e);
        btn.ringMat.emissiveIntensity = 1.75;
      } else {
        btn.ringMat.color.setHex(0x2cf6ff);
        btn.ringMat.emissive.setHex(0x2cf6ff);
        btn.ringMat.emissiveIntensity = 1.15;
      }

      if (!active || this.cooldown > 0) continue;

      const pressedHand = this.checkTipHit(btn.worldPos, rightTipWorld, leftTipWorld);
      if (!pressedHand) continue;

      this.cooldown = TRIGGER_COOLDOWN_SEC;
      this.pressAnim.set(btn.id, 1);

      if (btn.requiresHotelKey && !this.callbacks.hasHotelRoomKey()) {
        this.rejectFlash.set(btn.id, 1);
        this.callbacks.onRejected(btn, pressedHand);
      } else {
        this.callbacks.onActivate(btn, pressedHand);
      }
    }
  }

  private checkTipHit(
    target: THREE.Vector3,
    rightTip: THREE.Vector3,
    leftTip: THREE.Vector3
  ): 'left' | 'right' | null {
    const rdx = rightTip.x - target.x;
    const rdy = rightTip.y - target.y;
    const rdz = rightTip.z - target.z;
    if (rdx * rdx + rdy * rdy + rdz * rdz <= TOUCH_RADIUS_SQ) {
      return 'right';
    }
    const ldx = leftTip.x - target.x;
    const ldy = leftTip.y - target.y;
    const ldz = leftTip.z - target.z;
    if (ldx * ldx + ldy * ldy + ldz * ldz <= TOUCH_RADIUS_SQ) {
      return 'left';
    }
    return null;
  }
}
