import * as THREE from 'three';
import type { PalmPierFishingHandle } from '../world/fishing/PalmPierFishing';

export interface VrFishingInput {
  readonly rightHandWorldPos: THREE.Vector3;
  readonly rightHandWorldQuat: THREE.Quaternion;
  readonly rightTriggerDown: boolean;
}

/**
 * Hands-on Meta Quest 3 VR adapter for Palm Pier fishing:
 * - Mounts the 3D fishing rod directly to the right VR controller when fishing is active.
 * - Detects forward casting flicks (trigger release + hand velocity) to launch the bobber.
 * - Uses right trigger to strike on bite and reel in during the fight.
 */
export class VrFishingSystem {
  private readonly prevHandPos = new THREE.Vector3();
  private readonly handVelocity = new THREE.Vector3();
  private hasPrevPos = false;
  private wasTriggerDown = false;
  private peakFlickSpeed = 0;

  public reset(): void {
    this.hasPrevPos = false;
    this.wasTriggerDown = false;
    this.peakFlickSpeed = 0;
  }

  /**
   * Updates VR rod pose and returns whether the VR action input is currently active.
   */
  public update(dt: number, fishing: PalmPierFishingHandle, input: VrFishingInput): boolean {
    const controller = fishing.controller;
    if (!controller.isFishing()) {
      this.reset();
      return false;
    }

    const clampedDt = Math.max(0.004, Math.min(dt, 0.05));
    if (this.hasPrevPos) {
      this.handVelocity
        .copy(input.rightHandWorldPos)
        .sub(this.prevHandPos)
        .divideScalar(clampedDt);
    } else {
      this.handVelocity.set(0, 0, 0);
      this.hasPrevPos = true;
    }
    this.prevHandPos.copy(input.rightHandWorldPos);

    // Drive 3D rod from right VR controller
    controller.setVrRodTransform(input.rightHandWorldPos, input.rightHandWorldQuat);

    const speed = this.handVelocity.length();
    const phase = controller.getPhase();

    if (input.rightTriggerDown) {
      this.peakFlickSpeed = Math.max(this.peakFlickSpeed, speed);
    }

    // Detect physical casting flick on trigger release while ready/charging
    if (
      !input.rightTriggerDown &&
      this.wasTriggerDown &&
      (phase === 'ready' || phase === 'charging')
    ) {
      if (this.peakFlickSpeed > 1.35) {
        const power = THREE.MathUtils.clamp((this.peakFlickSpeed - 1.1) / 3.4, 0.32, 1.0);
        controller.triggerVrCast(power);
        this.wasTriggerDown = false;
        this.peakFlickSpeed = 0;
        return false;
      }
      this.peakFlickSpeed = 0;
    }

    // Physical upward jerk during a bite also counts as striking!
    const jerkStrike = phase === 'bite' && this.handVelocity.y > 1.6;

    this.wasTriggerDown = input.rightTriggerDown;
    return input.rightTriggerDown || jerkStrike;
  }
}
