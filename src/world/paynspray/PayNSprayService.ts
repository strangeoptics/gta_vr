import { formatMoney } from '../../player/ShopCatalog';
import {
  DEFAULT_PAY_N_SPRAY_CONFIG,
  type PaintSwatch,
  type PayNSprayConfig,
} from './PayNSprayConfig';

export type PayNSprayState = 'Idle' | 'Entering' | 'Processing' | 'Exiting' | 'Cooldown';

export type PayNSprayRejectionReason =
  | 'insufficient_funds'
  | 'police_spotted'
  | 'vehicle_destroyed'
  | 'police_vehicle_denied'
  | 'cooldown';

export type PayNSprayEvent =
  | { type: 'rejected'; reason: PayNSprayRejectionReason; message: string }
  | { type: 'sequence_started'; paint: PaintSwatch }
  | { type: 'door_closing' }
  | { type: 'processing_started'; durationSec: number; paint: PaintSwatch }
  | { type: 'apply_effects'; cost: number; paint: PaintSwatch }
  | { type: 'door_opening' }
  | { type: 'sequence_completed'; paint: PaintSwatch; cost: number };

export interface PayNSprayUpdateInput {
  dt: number;
  hasVehicle: boolean;
  vehicleDestroyed: boolean;
  isPoliceVehicle: boolean;
  currentPrimaryHex?: number;
  inTriggerZone: boolean;
  inAutoBayZone: boolean;
  speedKmh: number;
  interactPressed: boolean;
  playerMoney: number;
  wantedLevel: number;
  policeHasLineOfSight: boolean;
  entryDriveComplete: boolean;
  exitDriveComplete: boolean;
}

/**
 * Pure business-logic state machine for the Pay 'n' Spray workshop.
 * Decoupled from Three.js meshes, camera, and audio — emits typed events
 * and exposes normalized animation progress for the visual presenter.
 */
export class PayNSprayService {
  public readonly config: PayNSprayConfig;

  private state: PayNSprayState = 'Idle';
  private stateTimer = 0;
  private doorClosedProgress = 0; // 0 = fully open, 1 = fully closed
  private doorSubPhase: 'driving' | 'closing' | 'opening' = 'driving';
  private activePaint: PaintSwatch | null = null;
  private effectsApplied = false;
  private rejectionCooldown = 0;
  private lastPaletteIndex = -1;

  // Reusable zero-allocation event buffers
  private readonly pendingEvents: PayNSprayEvent[] = [];
  private readonly deliveredEvents: PayNSprayEvent[] = [];

  constructor(config: Partial<PayNSprayConfig> = {}) {
    this.config = {
      ...DEFAULT_PAY_N_SPRAY_CONFIG,
      ...config,
    };
  }

  public getState(): PayNSprayState {
    return this.state;
  }

  public isBusy(): boolean {
    return this.state === 'Entering' || this.state === 'Processing' || this.state === 'Exiting';
  }

  public isVehicleDrivingIn(): boolean {
    return this.state === 'Entering' && this.doorSubPhase === 'driving';
  }

  public isVehicleDrivingOut(): boolean {
    return this.state === 'Exiting' && this.doorSubPhase === 'driving';
  }

  public isSprayMistActive(): boolean {
    return this.state === 'Processing';
  }

  public getDoorClosedProgress(): number {
    return this.doorClosedProgress;
  }

  public getActivePaint(): PaintSwatch | null {
    return this.activePaint;
  }

  public getCooldownRemaining(): number {
    return this.state === 'Cooldown' ? Math.max(0, this.stateTimer) : 0;
  }

  public reset(): void {
    this.state = 'Idle';
    this.stateTimer = 0;
    this.doorClosedProgress = 0;
    this.doorSubPhase = 'driving';
    this.activePaint = null;
    this.effectsApplied = false;
    this.rejectionCooldown = 0;
    this.pendingEvents.length = 0;
    this.deliveredEvents.length = 0;
  }

  /**
   * Returns a localized German HUD prompt when the player is in or near the trigger zone.
   */
  public getPromptText(inTriggerZone: boolean, hasVehicle: boolean, wantedLevel: number): string | null {
    if (!inTriggerZone && !this.isBusy()) return null;

    if (this.state === 'Entering') {
      return '🔧 Pay \'n\' Spray — Fahrzeug wird in die Halle gefahren...';
    }
    if (this.state === 'Processing') {
      return '🎨 Reparatur & Neulackierung läuft...';
    }
    if (this.state === 'Exiting') {
      return '✨ Frisch lackiert! Ausfahrt wird freigegeben...';
    }
    if (!hasVehicle) return null;

    if (this.state === 'Cooldown') {
      const secs = Math.max(1, Math.ceil(this.stateTimer));
      return `⏳ Pay 'n' Spray bereit in ${secs}s`;
    }

    const priceTag = formatMoney(this.config.cost);
    if (wantedLevel > 0) {
      return `[F] Pay 'n' Spray — Umlackieren & Fahndung löschen (${priceTag})`;
    }
    return `[F] Pay 'n' Spray — Reparatur & Neulackierung (${priceTag})`;
  }

  public update(input: PayNSprayUpdateInput): readonly PayNSprayEvent[] {
    const dt = Math.min(Math.max(input.dt, 0), 0.1);
    if (this.rejectionCooldown > 0) {
      this.rejectionCooldown = Math.max(0, this.rejectionCooldown - dt);
    }

    switch (this.state) {
      case 'Idle':
        this.updateIdle(input);
        break;
      case 'Entering':
        this.updateEntering(dt, input.entryDriveComplete);
        break;
      case 'Processing':
        this.updateProcessing(dt);
        break;
      case 'Exiting':
        this.updateExiting(dt, input.exitDriveComplete);
        break;
      case 'Cooldown':
        this.updateCooldown(dt, input);
        break;
    }

    return this.flushEvents();
  }

  private updateIdle(input: PayNSprayUpdateInput): void {
    if (!input.hasVehicle || !input.inTriggerZone) return;

    const autoTriggered =
      input.inAutoBayZone && input.speedKmh <= this.config.maxEntrySpeedKmh;
    const manualTriggered = input.interactPressed;
    if (!autoTriggered && !manualTriggered) return;

    if (input.vehicleDestroyed) {
      this.emitRejection(
        'vehicle_destroyed',
        '💥 Totalschaden! Dieses Wrack kann nicht mehr repariert werden.'
      );
      return;
    }

    if (input.isPoliceVehicle && !this.config.allowPoliceVehicles) {
      this.emitRejection(
        'police_vehicle_denied',
        '🚫 Keine Polizeifahrzeuge! Pay \'n\' Spray lackiert keine Streifenwagen.'
      );
      return;
    }

    if (
      this.config.requireOutOfPoliceSight &&
      input.wantedLevel > 0 &&
      input.policeHasLineOfSight
    ) {
      this.emitRejection(
        'police_spotted',
        '🚨 Die Polizei hat dich gesehen! Schüttle die Verfolger erst außer Sichtweite ab.'
      );
      return;
    }

    if (input.playerMoney < this.config.cost) {
      this.emitRejection(
        'insufficient_funds',
        `💸 Nicht genug Bargeld! Pay 'n' Spray kostet ${formatMoney(this.config.cost)}.`
      );
      return;
    }

    const paint = this.pickNextPaint(input.currentPrimaryHex);
    this.activePaint = paint;
    this.effectsApplied = false;
    this.state = 'Entering';
    this.doorSubPhase = 'driving';
    this.stateTimer = 0;
    this.doorClosedProgress = 0;
    this.pendingEvents.push({ type: 'sequence_started', paint });
  }

  private updateEntering(dt: number, entryDriveComplete: boolean): void {
    this.stateTimer += dt;

    if (this.doorSubPhase === 'driving') {
      // Fallback timeout (3.5s) guarantees the sequence can never stall
      if (entryDriveComplete || this.stateTimer >= 3.5) {
        this.doorSubPhase = 'closing';
        this.stateTimer = 0;
        this.pendingEvents.push({ type: 'door_closing' });
      }
      return;
    }

    if (this.doorSubPhase === 'closing') {
      const dur = Math.max(0.15, this.config.doorAnimDurationSec);
      this.doorClosedProgress = Math.min(1, this.doorClosedProgress + dt / dur);
      if (this.doorClosedProgress >= 1) {
        this.doorClosedProgress = 1;
        this.state = 'Processing';
        this.stateTimer = 0;
        if (this.activePaint) {
          this.pendingEvents.push({
            type: 'processing_started',
            durationSec: this.config.processingDurationSec,
            paint: this.activePaint,
          });
        }
      }
    }
  }

  private updateProcessing(dt: number): void {
    this.stateTimer += dt;
    const total = Math.max(0.6, this.config.processingDurationSec);

    // Apply repaint/repair/wanted-reset at ~70% while the door is still fully shut
    if (!this.effectsApplied && this.stateTimer >= total * 0.7 && this.activePaint) {
      this.effectsApplied = true;
      this.pendingEvents.push({
        type: 'apply_effects',
        cost: this.config.cost,
        paint: this.activePaint,
      });
    }

    if (this.stateTimer >= total) {
      if (!this.effectsApplied && this.activePaint) {
        this.effectsApplied = true;
        this.pendingEvents.push({
          type: 'apply_effects',
          cost: this.config.cost,
          paint: this.activePaint,
        });
      }
      this.state = 'Exiting';
      this.doorSubPhase = 'opening';
      this.stateTimer = 0;
      this.pendingEvents.push({ type: 'door_opening' });
    }
  }

  private updateExiting(dt: number, exitDriveComplete: boolean): void {
    this.stateTimer += dt;

    if (this.doorSubPhase === 'opening') {
      const dur = Math.max(0.15, this.config.doorAnimDurationSec);
      this.doorClosedProgress = Math.max(0, this.doorClosedProgress - dt / dur);
      if (this.doorClosedProgress <= 0) {
        this.doorClosedProgress = 0;
        this.doorSubPhase = 'driving';
        this.stateTimer = 0;
      }
      return;
    }

    if (exitDriveComplete || this.stateTimer >= 3.0) {
      const finishedPaint = this.activePaint ?? this.config.paintPalette[0];
      this.state = 'Cooldown';
      this.stateTimer = this.config.cooldownDurationSec;
      this.activePaint = null;
      this.pendingEvents.push({
        type: 'sequence_completed',
        paint: finishedPaint,
        cost: this.config.cost,
      });
    }
  }

  private updateCooldown(dt: number, input: PayNSprayUpdateInput): void {
    this.stateTimer -= dt;
    if (this.stateTimer <= 0) {
      this.stateTimer = 0;
      this.state = 'Idle';
      return;
    }

    if (input.hasVehicle && input.inTriggerZone && input.interactPressed) {
      const secs = Math.max(1, Math.ceil(this.stateTimer));
      this.emitRejection(
        'cooldown',
        `⏳ Werkstatt lüftet noch aus — erneut verfügbar in ${secs}s.`
      );
    }
  }

  private emitRejection(reason: PayNSprayRejectionReason, message: string): void {
    if (this.rejectionCooldown > 0) return;
    this.rejectionCooldown = this.config.rejectionToastCooldownSec;
    this.pendingEvents.push({ type: 'rejected', reason, message });
  }

  private pickNextPaint(currentPrimaryHex?: number): PaintSwatch {
    const palette = this.config.paintPalette;
    if (palette.length <= 1) {
      this.lastPaletteIndex = 0;
      return palette[0];
    }

    // Pick a random swatch different from both the previous respray and current car body color
    for (let attempt = 0; attempt < 8; attempt++) {
      const idx = Math.floor(Math.random() * palette.length);
      const swatch = palette[idx];
      if (idx !== this.lastPaletteIndex && swatch.primaryHex !== currentPrimaryHex) {
        this.lastPaletteIndex = idx;
        return swatch;
      }
    }

    const fallbackIdx = (this.lastPaletteIndex + 1) % palette.length;
    this.lastPaletteIndex = fallbackIdx;
    return palette[fallbackIdx];
  }

  private flushEvents(): readonly PayNSprayEvent[] {
    this.deliveredEvents.length = 0;
    for (let i = 0; i < this.pendingEvents.length; i++) {
      this.deliveredEvents.push(this.pendingEvents[i]);
    }
    this.pendingEvents.length = 0;
    return this.deliveredEvents;
  }
}
