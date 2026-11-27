import * as THREE from 'three';
import type { GymHooks } from '../../types';
import {
  BENCH_BAR_REST_Y,
  BENCH_X,
  BENCH_Z,
  PUNCHBAG_X,
  PUNCHBAG_Z,
  PULLUP_X,
  PULLUP_Z,
  type GymStationId,
} from './MuscleBeachLayout';
import { MuscleBeachFitnessBoard } from './MuscleBeachTextures';

export interface GymRigRefs {
  readonly punchBagPivot: THREE.Group;
  readonly barbellGroup: THREE.Group;
  readonly fitnessBoard: MuscleBeachFitnessBoard;
}

/**
 * Manages Muscle Beach '86 physics & interactive workouts:
 * - 2-axis damped pendulum simulation for the heavy punching bag (driven by VR punches or Desktop combos)
 * - Animated barbell press & pull-up timing mini-games
 * - Procedural WebAudio gym SFX (leather thud, iron clank, rep chime)
 * - Dirty-checked German training HUD bar with clean `dispose()`
 */
export class MuscleBeachController {
  private hooks: GymHooks | null = null;
  private activeStation: GymStationId | null = null;

  // Punching bag 2-axis pendulum state (tilt around X and Z axes)
  private bagAngleX = 0;
  private bagAngleZ = 0;
  private bagVelX = 0;
  private bagVelZ = 0;
  private bagPunchCooldown = 0;

  // Barbell visual lift animation (0 = rack rest, 1 = full press)
  private barbellLift = 0;
  private barbellTargetLift = 0;

  // Desktop workout timing bar state
  private barPhase = 0;
  private repsThisSet = 0;
  private wasActionDown = false;
  private feedbackText = '';
  private feedbackColor = '#2cf6ff';
  private feedbackTimer = 0;

  // Lazy procedural WebAudio context for gym SFX
  private audioCtx: AudioContext | null = null;

  // Compact German HUD bar shown during active desktop workout
  private readonly hudEl: HTMLDivElement;
  private readonly headerEl: HTMLDivElement;
  private readonly trackEl: HTMLDivElement;
  private readonly dotEl: HTMLDivElement;
  private readonly feedbackEl: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private lastHudVisible = false;
  private lastHeaderText = '';
  private lastFeedbackText = '';

  constructor(private readonly rigs: GymRigRefs, hooks?: GymHooks) {
    this.hooks = hooks ?? null;

    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);width:360px;max-width:92vw;' +
      'padding:10px 14px;border-radius:10px;background:rgba(10,14,28,0.9);' +
      'border:1px solid rgba(44,246,255,0.7);box-shadow:0 0 20px rgba(255,62,157,0.34);' +
      'font-family:"Segoe UI",system-ui,sans-serif;color:#f8fafc;z-index:44;' +
      'pointer-events:none;display:none;text-align:center;';

    this.headerEl = document.createElement('div');
    this.headerEl.style.cssText = 'font-size:13px;font-weight:800;margin-bottom:6px;color:#2cf6ff;';

    this.trackEl = document.createElement('div');
    this.trackEl.style.cssText =
      'position:relative;height:18px;border-radius:9px;background:rgba(255,255,255,0.12);overflow:hidden;margin:4px 0 6px;';
    const targetZone = document.createElement('div');
    targetZone.style.cssText =
      'position:absolute;left:50%;top:0;width:58px;height:100%;transform:translateX(-50%);' +
      'background:rgba(74,222,128,0.32);border-left:2px solid #4ade80;border-right:2px solid #4ade80;';
    this.dotEl = document.createElement('div');
    this.dotEl.style.cssText =
      'position:absolute;top:2px;left:0;width:14px;height:14px;border-radius:50%;' +
      'background:#ff3e9d;box-shadow:0 0 10px #ff3e9d;will-change:transform;';
    this.trackEl.append(targetZone, this.dotEl);

    this.feedbackEl = document.createElement('div');
    this.feedbackEl.style.cssText = 'font-size:12px;font-weight:800;min-height:16px;';

    this.hintEl = document.createElement('div');
    this.hintEl.style.cssText = 'font-size:11px;color:rgba(226,232,240,0.8);margin-top:2px;';
    this.hintEl.textContent = '[Leertaste] Im grünen Bereich drücken · [F]/[Esc] Beenden';

    this.hudEl.append(this.headerEl, this.trackEl, this.feedbackEl, this.hintEl);
    document.body.appendChild(this.hudEl);
  }

  public setHooks(hooks: GymHooks): void {
    this.hooks = hooks;
    this.refreshFitnessBoard();
  }

  public isWorkingOut(): boolean {
    return this.activeStation !== null;
  }

  public refreshFitnessBoard(): void {
    const strength = this.hooks?.getFitnessStrength() ?? 0;
    const stamina = this.hooks?.getFitnessStamina() ?? 0;
    this.rigs.fitnessBoard.refresh(strength, stamina);
  }

  public toggleStation(station: GymStationId): void {
    if (this.activeStation === station) {
      this.stopWorkout();
      this.hooks?.onNotice('🏋️ Training beendet — Fortschritt automatisch gespeichert!');
      return;
    }
    this.activeStation = station;
    this.repsThisSet = 0;
    this.barPhase = 0;
    this.wasActionDown = false;
    this.feedbackText = 'BEREIT — IM TAKT DRÜCKEN!';
    this.feedbackColor = '#2cf6ff';
    this.feedbackTimer = 1.1;
    this.setHudVisible(true);

    const names: Record<GymStationId, string> = {
      punchbag: '🥊 Boxsack-Training aktiv (trainiert Nahkampfschaden) — [Leertaste] Schlagen!',
      bench: '🏋️ Bankdrücken aktiv (trainiert Nahkampfschaden) — [Leertaste] Stemmen!',
      pullup: '💪 Klimmzüge aktiv (trainiert Sprint-Ausdauer) — [Leertaste] Hochziehen!',
    };
    this.hooks?.onNotice(names[station]);
  }

  public stopWorkout(): void {
    if (!this.activeStation) return;
    this.activeStation = null;
    this.barbellTargetLift = 0;
    this.setHudVisible(false);
  }

  /**
   * Applies a physical 3D punch impulse to the heavy bag (called by Quest 3 VR hand punches
   * or desktop punch combos / melee hits) and awards Strength XP.
   */
  public applyPunchBagHit(dirX: number, dirZ: number, strengthNorm: number): void {
    const power = Math.max(0.3, Math.min(1.6, strengthNorm));
    // Impulse tilts the bag away from punch direction
    this.bagVelZ += -dirX * power * 5.2;
    this.bagVelX += dirZ * power * 5.2;
    this.playGymSfx('punch', power);

    if (this.bagPunchCooldown <= 0) {
      this.bagPunchCooldown = 0.35;
      const gain = Math.max(1.5, Math.min(4.0, power * 2.5));
      this.hooks?.onGainStrength(gain, 'Boxsack');
      this.refreshFitnessBoard();
    }
  }

  /**
   * Direct VR rep award for physical bench press or pull-up motions.
   */
  public recordVrRep(station: 'bench' | 'pullup'): void {
    if (station === 'bench') {
      this.barbellTargetLift = 1;
      this.playGymSfx('clank', 1);
      this.hooks?.onGainStrength(3.5, 'Hantelbank');
    } else {
      this.playGymSfx('chime', 1);
      this.hooks?.onGainStamina(4.0, 'Klimmzugstange');
    }
    this.refreshFitnessBoard();
  }

  public setVrBarbellLift(norm01: number): void {
    this.barbellTargetLift = Math.max(0, Math.min(1, norm01));
  }

  public update(dt: number, playerPos: THREE.Vector3, actionDown: boolean): void {
    const clampedDt = Math.min(dt, 0.05);
    if (this.bagPunchCooldown > 0) {
      this.bagPunchCooldown = Math.max(0, this.bagPunchCooldown - clampedDt);
    }

    // 1. Damped pendulum physics for heavy punching bag
    const stiffness = 14.0;
    const damping = 2.6;
    const accX = -stiffness * this.bagAngleX - damping * this.bagVelX;
    const accZ = -stiffness * this.bagAngleZ - damping * this.bagVelZ;
    this.bagVelX += accX * clampedDt;
    this.bagVelZ += accZ * clampedDt;
    this.bagAngleX = Math.max(-0.68, Math.min(0.68, this.bagAngleX + this.bagVelX * clampedDt));
    this.bagAngleZ = Math.max(-0.68, Math.min(0.68, this.bagAngleZ + this.bagVelZ * clampedDt));
    this.rigs.punchBagPivot.rotation.set(this.bagAngleX, 0, this.bagAngleZ);

    // 2. Smooth barbell elevation
    this.barbellLift += (this.barbellTargetLift - this.barbellLift) * Math.min(1, clampedDt * 12);
    this.rigs.barbellGroup.position.y = BENCH_BAR_REST_Y + this.barbellLift * 0.48;
    if (this.barbellTargetLift > 0 && this.activeStation !== 'bench') {
      this.barbellTargetLift = Math.max(0, this.barbellTargetLift - clampedDt * 1.4);
    }

    // 3. Active desktop workout loop
    if (!this.activeStation) {
      this.wasActionDown = actionDown;
      return;
    }

    const anchorX =
      this.activeStation === 'punchbag'
        ? PUNCHBAG_X
        : this.activeStation === 'bench'
          ? BENCH_X
          : PULLUP_X;
    const anchorZ =
      this.activeStation === 'punchbag'
        ? PUNCHBAG_Z
        : this.activeStation === 'bench'
          ? BENCH_Z
          : PULLUP_Z;
    if (Math.hypot(playerPos.x - anchorX, playerPos.z - anchorZ) > 3.6) {
      this.stopWorkout();
      return;
    }

    const speed = this.activeStation === 'pullup' ? 1.55 : 1.35;
    this.barPhase = (this.barPhase + clampedDt * speed) % 1;
    const pingPong = this.barPhase < 0.5 ? this.barPhase * 2 : (1 - this.barPhase) * 2;
    const dotX = Math.round(pingPong * (332 - 14));
    this.dotEl.style.transform = `translate3d(${dotX}px, 0, 0)`;

    const actionJustPressed = actionDown && !this.wasActionDown;
    this.wasActionDown = actionDown;

    if (actionJustPressed) {
      const distCenter = Math.abs(pingPong - 0.5);
      if (distCenter <= 0.17) {
        this.repsThisSet += 1;
        this.feedbackText = `★ STARK! (${this.repsThisSet} Wdh.)`;
        this.feedbackColor = '#4ade80';
        this.feedbackTimer = 0.7;
        this.triggerRepSuccess(1.1);
      } else if (distCenter <= 0.3) {
        this.repsThisSet += 1;
        this.feedbackText = `✓ GUT (${this.repsThisSet} Wdh.)`;
        this.feedbackColor = '#2cf6ff';
        this.feedbackTimer = 0.65;
        this.triggerRepSuccess(0.75);
      } else {
        this.feedbackText = '✗ DANEBEN — RHYTHMUS HALTEN!';
        this.feedbackColor = '#f97316';
        this.feedbackTimer = 0.6;
      }
    }

    if (this.feedbackTimer > 0) {
      this.feedbackTimer = Math.max(0, this.feedbackTimer - clampedDt);
      if (this.feedbackTimer === 0) this.feedbackText = '';
    }

    // Dirty-checked HUD update
    const strength = Math.round(this.hooks?.getFitnessStrength() ?? 0);
    const stamina = Math.round(this.hooks?.getFitnessStamina() ?? 0);
    const header =
      this.activeStation === 'pullup'
        ? `💪 KLIMMZÜGE · Ausdauer: ${stamina}% · Wdh.: ${this.repsThisSet}`
        : this.activeStation === 'bench'
          ? `🏋️ BANKDRÜCKEN · Kraft: ${strength}% · Wdh.: ${this.repsThisSet}`
          : `🥊 BOXSACK · Kraft: ${strength}% · Treffer: ${this.repsThisSet}`;

    if (this.lastHeaderText !== header) {
      this.lastHeaderText = header;
      this.headerEl.textContent = header;
    }
    if (this.lastFeedbackText !== this.feedbackText) {
      this.lastFeedbackText = this.feedbackText;
      this.feedbackEl.textContent = this.feedbackText;
      this.feedbackEl.style.color = this.feedbackColor;
    }
  }

  private triggerRepSuccess(quality: number): void {
    if (this.activeStation === 'punchbag') {
      const side = this.repsThisSet % 2 === 0 ? 1 : -1;
      this.applyPunchBagHit(1, side * 0.28, quality);
    } else if (this.activeStation === 'bench') {
      this.barbellTargetLift = 1;
      this.playGymSfx('clank', quality);
      this.hooks?.onGainStrength(3.0 * quality, 'Hantelbank');
      this.refreshFitnessBoard();
    } else if (this.activeStation === 'pullup') {
      this.playGymSfx('chime', quality);
      this.hooks?.onGainStamina(3.5 * quality, 'Klimmzugstange');
      this.refreshFitnessBoard();
    }
  }

  private playGymSfx(kind: 'punch' | 'clank' | 'chime', intensity: number): void {
    if (typeof window === 'undefined') return;
    if (!this.audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.audioCtx = new Ctor();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const vol = Math.min(0.14, 0.07 * Math.max(0.5, intensity));

    if (kind === 'punch') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'clank') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
      gain.gain.setValueAtTime(vol * 0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.12);
      gain.gain.setValueAtTime(vol * 0.8, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  private setHudVisible(vis: boolean): void {
    if (this.lastHudVisible === vis) return;
    this.lastHudVisible = vis;
    this.hudEl.style.display = vis ? 'block' : 'none';
  }

  public dispose(): void {
    this.stopWorkout();
    this.hudEl.remove();
  }
}
