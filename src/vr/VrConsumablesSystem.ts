import * as THREE from 'three';
import type { GrabbableProp } from '../types';
import type { VrGrabSystem } from './VrGrabSystem';

export interface VrConsumableCallbacks {
  onConsume: (prop: GrabbableProp, hand: 'left' | 'right') => void;
}

interface PendingRespawn {
  prop: GrabbableProp;
  timer: number;
}

const MOUTH_TRIGGER_RADIUS = 0.22;
const MOUTH_HOLD_SEC = 0.26;
const DEFAULT_RESPAWN_SEC = 12.0;

/**
 * Physical VR Eating & Drinking system.
 *
 * When the player holds a grabbable food/drink prop (`prop.consumable`) in either VR hand
 * and brings it directly to their mouth (`getHeadWorldPosition` offset slightly down/forward),
 * it triggers healing/effects, audio, haptics, and schedules a clean respawn on the bar/counter.
 * Zero per-frame allocations.
 */
export class VrConsumablesSystem {
  private readonly respawns: PendingRespawn[] = [];
  private leftMouthTimer = 0;
  private rightMouthTimer = 0;
  private leftTrackedProp: GrabbableProp | null = null;
  private rightTrackedProp: GrabbableProp | null = null;

  // Scratch vectors (0 per-frame allocations)
  private readonly mouthPosTmp = new THREE.Vector3();
  private readonly mouthOffsetTmp = new THREE.Vector3();
  private readonly propPosTmp = new THREE.Vector3();

  constructor(private readonly callbacks: VrConsumableCallbacks) {}

  public reset(): void {
    this.leftMouthTimer = 0;
    this.rightMouthTimer = 0;
    this.leftTrackedProp = null;
    this.rightTrackedProp = null;
  }

  public update(
    dt: number,
    inVr: boolean,
    vrGrab: VrGrabSystem,
    headWorldPos: THREE.Vector3,
    headWorldQuat: THREE.Quaternion
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    // 1. Tick pending bar/counter respawns (works in both VR and desktop)
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      const entry = this.respawns[i];
      entry.timer -= clampedDt;
      if (entry.timer <= 0) {
        const p = entry.prop;
        if (p.consumable) {
          p.mesh.position.copy(p.consumable.respawnPos);
        }
        p.mesh.rotation.set(0, 0, 0);
        p.velocity.set(0, 0, 0);
        p.angularVelocity.set(0, 0, 0);
        p.held = false;
        p.sleeping = true;
        p.mesh.visible = true;
        this.respawns.splice(i, 1);
      }
    }

    if (!inVr) {
      this.reset();
      return;
    }

    // Compute world-space mouth target slightly below & in front of HMD center
    this.mouthOffsetTmp.set(0, -0.105, -0.065).applyQuaternion(headWorldQuat);
    this.mouthPosTmp.copy(headWorldPos).add(this.mouthOffsetTmp);

    this.checkHand('left', clampedDt, vrGrab, vrGrab.getLeftHeldProp());
    this.checkHand('right', clampedDt, vrGrab, vrGrab.getRightHeldProp());
  }

  private checkHand(
    hand: 'left' | 'right',
    dt: number,
    vrGrab: VrGrabSystem,
    prop: GrabbableProp | null
  ): void {
    const isLeft = hand === 'left';
    const tracked = isLeft ? this.leftTrackedProp : this.rightTrackedProp;
    let timer = isLeft ? this.leftMouthTimer : this.rightMouthTimer;

    if (!prop || !prop.consumable) {
      if (isLeft) {
        this.leftTrackedProp = null;
        this.leftMouthTimer = 0;
      } else {
        this.rightTrackedProp = null;
        this.rightMouthTimer = 0;
      }
      return;
    }

    if (tracked !== prop) {
      timer = 0;
    }

    prop.mesh.getWorldPosition(this.propPosTmp);
    this.propPosTmp.y += prop.centerOffsetY;
    const dist = this.propPosTmp.distanceTo(this.mouthPosTmp);

    if (dist <= MOUTH_TRIGGER_RADIUS) {
      timer += dt;
      if (timer >= MOUTH_HOLD_SEC) {
        // Consume!
        vrGrab.forceReleaseProp(prop);
        prop.mesh.visible = false;
        prop.sleeping = true;
        prop.velocity.set(0, 0, 0);
        prop.angularVelocity.set(0, 0, 0);
        this.respawns.push({
          prop,
          timer: prop.consumable.respawnDelaySec ?? DEFAULT_RESPAWN_SEC,
        });
        this.callbacks.onConsume(prop, hand);
        timer = 0;
        if (isLeft) {
          this.leftTrackedProp = null;
          this.leftMouthTimer = 0;
        } else {
          this.rightTrackedProp = null;
          this.rightMouthTimer = 0;
        }
        return;
      }
    } else {
      timer = Math.max(0, timer - dt * 2.5);
    }

    if (isLeft) {
      this.leftTrackedProp = prop;
      this.leftMouthTimer = timer;
    } else {
      this.rightTrackedProp = prop;
      this.rightMouthTimer = timer;
    }
  }
}
