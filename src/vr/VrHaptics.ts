import * as THREE from 'three';
import type { WeaponId } from '../player/PlayerLoadout';

export type HapticHand = 'left' | 'right' | 'both';
export type HapticPulseFn = (hand: 'left' | 'right', intensity: number, durationMs: number) => void;

export interface EngineHapticsState {
  readonly active: boolean;
  readonly speedKmh: number;
  readonly isElectric: boolean;
  readonly isBicycle: boolean;
  readonly isVessel: boolean;
  readonly throttle: number;
  readonly leftOnWheel: boolean;
  readonly rightOnWheel: boolean;
}

interface ScheduledPulse {
  active: boolean;
  delaySec: number;
  hand: HapticHand;
  intensity: number;
  durationMs: number;
}

const MAX_SCHEDULED_PULSES = 24;
const GEAR_THRESHOLDS_KMH = [28, 56, 88, 124];
const GEAR_HYSTERESIS_KMH = 4.5;

/**
 * Differentiated WebXR Haptic Signature Sequencer for PALM CITY '86.
 *
 * Delivers tailored multi-stage haptic micro-patterns on Meta Quest Touch Plus
 * controllers with zero hot-loop allocations:
 * - Weapon recoil profiles (pistol snap, SMG burst, heavy shotgun kick, rifle cycle)
 * - Combustion engine idle purr + automatic gearbox shift clunk
 * - Physical prop grab, throw release, and thrown-prop wall/ground impact feedback
 * - Hotel elevator deceleration + 2-tone "Ding-Dong" arrival cadence
 * - K.I.T.T. Turbo-Boost turbine surge & DeLorean 88-MPH Flux jump
 */
export class VrHaptics {
  private readonly queue: ScheduledPulse[] = [];
  private engineIdleTimer = 0;
  private currentGear = 1;
  private shiftCooldown = 0;
  private wasEngineActive = false;

  constructor(private readonly pulse: HapticPulseFn) {
    for (let i = 0; i < MAX_SCHEDULED_PULSES; i++) {
      this.queue.push({
        active: false,
        delaySec: 0,
        hand: 'both',
        intensity: 0,
        durationMs: 20,
      });
    }
  }

  public reset(): void {
    for (let i = 0; i < this.queue.length; i++) {
      this.queue[i].active = false;
    }
    this.engineIdleTimer = 0;
    this.currentGear = 1;
    this.shiftCooldown = 0;
    this.wasEngineActive = false;
  }

  /**
   * Advances queued multi-stage haptic patterns (zero allocations).
   */
  public update(dt: number, active: boolean): void {
    if (!active) return;
    const clampedDt = Math.min(dt, 0.05);
    for (let i = 0; i < this.queue.length; i++) {
      const slot = this.queue[i];
      if (!slot.active) continue;
      slot.delaySec -= clampedDt;
      if (slot.delaySec <= 0) {
        slot.active = false;
        this.emitNow(slot.hand, slot.intensity, slot.durationMs);
      }
    }
  }

  /**
   * Differentiated weapon recoil signature per firearm/melee class & two-handed grip.
   */
  public playWeaponRecoil(weaponId: WeaponId, twoHanded: boolean): void {
    if (weaponId === 'shotgun') {
      const rightKick = twoHanded ? 0.86 : 0.96;
      const leftKick = twoHanded ? 0.64 : 0.24;
      this.emitNow('right', rightKick, 66);
      this.emitNow('left', leftKick, twoHanded ? 48 : 30);
      this.schedule(0.078, twoHanded ? 'both' : 'right', 0.42, 36);
      return;
    }

    if (weaponId === 'rifle') {
      this.emitNow('right', twoHanded ? 0.62 : 0.74, 42);
      if (twoHanded) {
        this.emitNow('left', 0.42, 32);
      }
      this.schedule(0.062, 'right', 0.24, 18);
      return;
    }

    if (weaponId === 'smg') {
      this.emitNow('right', twoHanded ? 0.36 : 0.44, 22);
      if (twoHanded) {
        this.emitNow('left', 0.22, 18);
      }
      return;
    }

    if (weaponId === 'pistol') {
      this.emitNow('right', 0.58, 34);
      this.schedule(0.055, 'right', 0.2, 16);
      return;
    }

    if (weaponId === 'bat') {
      this.emitNow('right', 0.34, 28);
    }
  }

  /**
   * Subtle combustion engine idle purr + distinct automatic gearbox shift clunk.
   */
  public updateVehicleEngine(dt: number, state: EngineHapticsState): void {
    if (!state.active || state.isBicycle) {
      this.wasEngineActive = false;
      this.currentGear = 1;
      this.engineIdleTimer = 0;
      this.shiftCooldown = 0;
      return;
    }

    const clampedDt = Math.min(dt, 0.05);
    const absSpeed = Math.abs(state.speedKmh);

    if (!this.wasEngineActive) {
      this.wasEngineActive = true;
      this.currentGear = this.computeTargetGear(absSpeed, 1);
      this.shiftCooldown = 0.45;
      this.engineIdleTimer = 0.12;
      // Subtle starter ignition rumble when entering a combustion vehicle/vessel
      if (!state.isElectric) {
        this.emitNow('both', 0.24, 48);
        this.schedule(0.08, 'both', 0.14, 34);
      }
      return;
    }

    if (this.shiftCooldown > 0) {
      this.shiftCooldown -= clampedDt;
    }

    // Electric vehicles (Cybertruck) have no combustion idle or multi-gear shifts
    if (state.isElectric) return;

    // 1. Virtual 5-speed automatic gear shift clunk (land vehicles only)
    if (!state.isVessel && this.shiftCooldown <= 0) {
      const nextGear = this.computeTargetGear(absSpeed, this.currentGear);
      if (nextGear !== this.currentGear) {
        const upshift = nextGear > this.currentGear;
        this.currentGear = nextGear;
        this.shiftCooldown = 0.52;
        const primary = upshift ? 0.36 : 0.26;
        const follow = upshift ? 0.2 : 0.14;
        this.emitNow('both', primary, 28);
        this.schedule(0.052, 'both', follow, 18);
        this.engineIdleTimer = 0.18;
        return;
      }
    }

    // 2. Rhythmic engine idle / RPM vibration (tactile on wheel hands, soft ambient otherwise)
    const speedNorm = THREE.MathUtils.clamp(absSpeed / 140, 0, 1);
    const interval = state.isVessel
      ? THREE.MathUtils.lerp(0.22, 0.12, speedNorm)
      : THREE.MathUtils.lerp(0.165, 0.088, speedNorm);

    this.engineIdleTimer -= clampedDt;
    if (this.engineIdleTimer <= 0) {
      this.engineIdleTimer = interval;
      const baseIntensity =
        (state.isVessel ? 0.05 : 0.042) +
        speedNorm * 0.04 +
        THREE.MathUtils.clamp(state.throttle, 0, 1) * 0.018;
      const durMs = Math.round(THREE.MathUtils.lerp(20, 14, speedNorm));

      if (state.leftOnWheel || state.rightOnWheel) {
        if (state.leftOnWheel) this.emitNow('left', baseIntensity * 1.45, durMs);
        if (state.rightOnWheel) this.emitNow('right', baseIntensity * 1.45, durMs);
      } else {
        this.emitNow('both', baseIntensity, durMs);
      }
    }
  }

  /**
   * Tactile grab snap when picking up a physical prop in VR.
   */
  public playPropGrab(hand: 'left' | 'right'): void {
    this.emitNow(hand, 0.32, 22);
  }

  /**
   * Release flick when throwing a physical prop in VR.
   */
  public playPropThrow(hand: 'left' | 'right', speed: number): void {
    const strength = THREE.MathUtils.clamp(0.24 + speed * 0.032, 0.24, 0.54);
    this.emitNow(hand, strength, 26);
  }

  /**
   * Differentiated impact thud when a player-thrown prop hits the ground or a wall.
   */
  public playPropImpact(
    preferredHand: 'left' | 'right' | 'both',
    impactSpeed: number,
    heavy: boolean,
    surface: 'ground' | 'wall',
    distanceToPlayer: number
  ): void {
    const distAtten = THREE.MathUtils.clamp(1 - distanceToPlayer / 24, 0.18, 1);
    const speedNorm = THREE.MathUtils.clamp((impactSpeed - 1.1) / 9.5, 0.15, 1);
    const base = (heavy ? 0.44 : 0.28) + speedNorm * (heavy ? 0.36 : 0.28);
    const intensity = THREE.MathUtils.clamp(base * distAtten, 0.14, 0.82);
    const durationMs = Math.round((heavy ? 46 : 26) + speedNorm * (surface === 'wall' ? 14 : 20));

    if (preferredHand === 'both') {
      this.emitNow('both', intensity, durationMs);
    } else {
      const other: 'left' | 'right' = preferredHand === 'left' ? 'right' : 'left';
      this.emitNow(preferredHand, intensity, durationMs);
      this.emitNow(other, intensity * 0.55, Math.max(16, durationMs - 8));
    }
  }

  /**
   * Hotel elevator hydraulic stop + 2-tone "Ding-Dong" arrival cadence.
   */
  public playElevatorArrival(): void {
    this.emitNow('both', 0.28, 56);
    this.schedule(0.09, 'right', 0.44, 28);
    this.schedule(0.09, 'left', 0.3, 22);
    this.schedule(0.31, 'left', 0.36, 36);
    this.schedule(0.31, 'right', 0.24, 26);
  }

  /**
   * K.I.T.T. Turbo-Boost 3-stage turbine spool-up, afterburner kick & lift-off tail.
   */
  public playKittTurboBoost(): void {
    this.emitNow('both', 0.48, 48);
    this.schedule(0.055, 'both', 0.96, 118);
    this.schedule(0.195, 'both', 0.52, 72);
  }

  /**
   * DeLorean 88-MPH Flux Capacitor time-jump surge.
   */
  public playDeloreanTimeJump(): void {
    this.emitNow('both', 0.66, 62);
    this.schedule(0.075, 'both', 0.98, 135);
    this.schedule(0.24, 'both', 0.46, 78);
  }

  /**
   * Vehicle collision impact scaled by crash severity.
   */
  public playVehicleCrash(damage: number, justDestroyed: boolean): void {
    const intensity = justDestroyed
      ? 0.96
      : THREE.MathUtils.clamp(0.36 + damage * 0.01, 0.36, 0.92);
    const durationMs = justDestroyed ? 185 : 95;
    this.emitNow('both', intensity, durationMs);
    if (justDestroyed) {
      this.schedule(0.21, 'both', 0.58, 90);
    }
  }

  /** Tactile micro-sizzle pulse when grilling or flipping a burger patty. */
  public playGrillSizzle(hand: HapticHand, flipBoost = false): void {
    if (flipBoost) {
      this.emitNow(hand, 0.42, 34);
      this.schedule(0.055, hand, 0.24, 24);
    } else {
      this.emitNow(hand, 0.14, 18);
    }
  }

  /** Crisp button depression click for physical VR switches & elevator buttons. */
  public playButtonPress(hand: 'left' | 'right', rejected = false): void {
    if (rejected) {
      this.emitNow(hand, 0.42, 30);
      this.schedule(0.06, hand, 0.36, 26);
    } else {
      this.emitNow(hand, 0.38, 22);
    }
  }

  /** Mechanical detent tick for the Cliffside Villa rotary safe dial. */
  public playSafeDialTick(hand: 'left' | 'right', isTarget: boolean): void {
    if (isTarget) {
      this.emitNow(hand, 0.54, 34);
      this.schedule(0.045, hand, 0.28, 18);
    } else {
      this.emitNow(hand, 0.16, 12);
    }
  }

  /** Heavy steel bolt release cadence when cracking the Cliffside Villa safe. */
  public playSafeUnlock(): void {
    this.emitNow('both', 0.58, 48);
    this.schedule(0.09, 'both', 0.72, 62);
    this.schedule(0.21, 'both', 0.34, 38);
  }

  /** Gentle tactile gulp/bite pulse when consuming food or drink at the mouth. */
  public playConsume(hand: 'left' | 'right', kind: 'drink' | 'food'): void {
    if (kind === 'food') {
      this.emitNow(hand, 0.32, 24);
      this.schedule(0.09, hand, 0.24, 20);
    } else {
      this.emitNow(hand, 0.22, 36);
      this.schedule(0.11, hand, 0.16, 28);
    }
  }

  /** Soft rushing-water resistance pulse during VR arm-stroke swimming. */
  public playSwimStroke(hand: 'left' | 'right', strength: number): void {
    const intensity = THREE.MathUtils.clamp(0.12 + strength * 0.26, 0.12, 0.42);
    this.emitNow(hand, intensity, 28);
  }

  /** Subtle cold-gas micro-thruster buzz during Zero-G EVA maneuvering. */
  public playEvaThrusterPulse(strength: number): void {
    const intensity = THREE.MathUtils.clamp(0.07 + strength * 0.12, 0.07, 0.22);
    this.emitNow('both', intensity, 35);
  }

  /** Crisp suit-conducted thump when pushing off a solid station surface in Zero-G. */
  public playEvaPushOff(hand: HapticHand, strength: number): void {
    const intensity = THREE.MathUtils.clamp(0.24 + strength * 0.32, 0.24, 0.62);
    this.emitNow(hand, intensity, 32);
  }

  /** Soft, warm rhythmic purring buzz when stroking a cat in VR. */
  public playPetPurr(hand: 'left' | 'right', strength = 0.5): void {
    const intensity = THREE.MathUtils.clamp(0.065 + strength * 0.065, 0.06, 0.15);
    this.emitNow(hand, intensity, 38);
  }

  /** Friendly, lively micro-pulse when petting a wagging dog in VR. */
  public playPetWag(hand: 'left' | 'right', strength = 0.6): void {
    const intensity = THREE.MathUtils.clamp(0.09 + strength * 0.09, 0.08, 0.2);
    this.emitNow(hand, intensity, 26);
  }

  /** Cheerful double-tap when the shop dog brings the fetched ball back to your feet. */
  public playFetchReturn(): void {
    this.emitNow('both', 0.24, 26);
    this.schedule(0.09, 'both', 0.34, 30);
  }

  /** Crisp optical barcode scanner confirmation pulse at the 24/7 checkout. */
  public playScannerBeep(hand: 'left' | 'right'): void {
    this.emitNow(hand, 0.36, 24);
  }

  /** Mechanical cash-register drawer pop & bell chime cadence on payment. */
  public playCashRegister(): void {
    this.emitNow('both', 0.32, 32);
    this.schedule(0.075, 'both', 0.46, 40);
  }

  /** Elastic rod-whip release when casting the Palm Pier fishing line. */
  public playFishingCast(power = 0.6): void {
    const strength = THREE.MathUtils.clamp(0.22 + power * 0.32, 0.22, 0.56);
    this.emitNow('right', strength, 36);
    this.schedule(0.06, 'right', strength * 0.45, 22);
  }

  /** Sharp double-tug on the rod when a fish bites at Palm Pier. */
  public playFishingBite(strength = 0.85): void {
    const clamped = THREE.MathUtils.clamp(strength, 0.45, 1.0);
    this.emitNow('right', clamped, 62);
    this.emitNow('left', clamped * 0.55, 42);
    this.schedule(0.095, 'right', clamped * 0.78, 52);
  }

  /** Subtle line-tension / reel-crank vibration while fighting a fish. */
  public playFishingTension(strength = 0.4): void {
    const clamped = THREE.MathUtils.clamp(strength, 0.1, 0.88);
    this.emitNow('right', clamped, 28);
    if (clamped > 0.5) {
      this.emitNow('left', clamped * 0.45, 22);
    }
  }

  /** Celebratory two-beat pulse when landing a catch at Palm Pier. */
  public playFishingCatch(rare = false): void {
    this.emitNow('both', rare ? 0.68 : 0.45, 46);
    this.schedule(0.1, 'both', rare ? 0.82 : 0.52, 64);
  }

  private computeTargetGear(speedKmh: number, current: number): number {
    let gear = current;
    while (gear <= GEAR_THRESHOLDS_KMH.length && speedKmh >= GEAR_THRESHOLDS_KMH[gear - 1] + GEAR_HYSTERESIS_KMH) {
      gear++;
    }
    while (gear > 1 && speedKmh < GEAR_THRESHOLDS_KMH[gear - 2] - GEAR_HYSTERESIS_KMH) {
      gear--;
    }
    return gear;
  }

  private schedule(
    delaySec: number,
    hand: HapticHand,
    intensity: number,
    durationMs: number
  ): void {
    for (let i = 0; i < this.queue.length; i++) {
      const slot = this.queue[i];
      if (!slot.active) {
        slot.active = true;
        slot.delaySec = delaySec;
        slot.hand = hand;
        slot.intensity = intensity;
        slot.durationMs = durationMs;
        return;
      }
    }
  }

  private emitNow(hand: HapticHand, intensity: number, durationMs: number): void {
    const clamped = THREE.MathUtils.clamp(intensity, 0.02, 1.0);
    if (hand === 'both') {
      this.pulse('left', clamped, durationMs);
      this.pulse('right', clamped, durationMs);
    } else {
      this.pulse(hand, clamped, durationMs);
    }
  }
}
