import * as THREE from 'three';

export type WantedPhase = 'none' | 'active' | 'searching';

export type CrimeType =
  | 'gunfire'
  | 'heavy_crash'
  | 'hit_pedestrian'
  | 'vehicle_destroyed'
  | 'reckless_driving'
  | 'assault_police'
  | 'kill_police';

export type WantedEvent =
  | { type: 'level_up'; level: number; reason: string }
  | { type: 'evaded' }
  | { type: 'cleared_safespace'; label?: string };

interface CrimeConfig {
  minLevel: number;
  heat: number;
  cooldownSec: number;
  reason: string;
}

const CRIME_CONFIG: Readonly<Record<CrimeType, CrimeConfig>> = {
  gunfire: {
    minLevel: 1,
    heat: 36,
    cooldownSec: 2.2,
    reason: 'Schüsse in der Öffentlichkeit gemeldet',
  },
  heavy_crash: {
    minLevel: 0,
    heat: 14,
    cooldownSec: 5.0,
    reason: 'Schwerer Verkehrsunfall mit Sachschaden',
  },
  hit_pedestrian: {
    minLevel: 1,
    heat: 28,
    cooldownSec: 4.0,
    reason: 'Fahrerflucht — Fußgänger angefahren',
  },
  reckless_driving: {
    minLevel: 1,
    heat: 28,
    cooldownSec: 7.5,
    reason: 'Rücksichtsloses Rasen im Stadtgebiet',
  },
  vehicle_destroyed: {
    minLevel: 2,
    heat: 85,
    cooldownSec: 4.0,
    reason: 'Fahrzeugzerstörung gemeldet',
  },
  assault_police: {
    minLevel: 2,
    heat: 75,
    cooldownSec: 2.0,
    reason: 'Angriff auf Einsatzkräfte der PCPD',
  },
  kill_police: {
    minLevel: 3,
    heat: 120,
    cooldownSec: 1.5,
    reason: 'Schwerer Angriff — Verstärkung angefordert',
  },
};

// Heat thresholds for wanted stars 1..5
const STAR_THRESHOLDS = [0, 25, 95, 185, 295, 430] as const;
const MAX_WANTED_LEVEL = 5;
const SAFE_SPACE_ZONE = 'Hotel Hedera — Safe Space (301)';

function resolvePrivateSafehouseLabel(zoneName: string): string | null {
  if (zoneName === SAFE_SPACE_ZONE) return 'Safe Space (Zimmer 301)';
  if (
    zoneName === 'Cliffside Villa — Wohnlounge' ||
    zoneName === 'Cliffside Villa — Designer-Küche & Bar' ||
    zoneName === 'Cliffside Villa — Büro & Waffenkammer' ||
    zoneName === 'Cliffside Villa — Master Suite' ||
    zoneName === 'Cliffside Villa — Ankleide & Spiegel' ||
    zoneName === 'Cliffside Villa — Marmor-Spa-Bad'
  ) {
    return 'Cliffside Villa';
  }
  return null;
}

/**
 * GTA-style 1–5 star wanted level state machine for PALM CITY '86.
 * Zero per-frame allocations; ready to integrate with Phase 2 police units
 * via `reportPoliceSighting()` and `setHasPoliceLineOfSight()`.
 */
export class WantedSystem {
  private level = 0;
  private heat = 0;
  private phase: WantedPhase = 'none';

  /** Seconds remaining before active pursuit drops to 'searching' if no police see the player. */
  private sightHoldTimer = 0;
  /** Seconds remaining in 'searching' before the wanted level clears. */
  private evadeTimer = 0;
  /** Seconds spent continuously inside Safe Space (Room 301). */
  private safeSpaceHideTimer = 0;
  /** Accumulated reckless high-speed driving seconds. */
  private speedingAccum = 0;
  /** Whether any live police unit currently has direct line of sight (used in Phase 2+). */
  private hasLivePoliceLos = false;

  /** Last known world coordinates of the player reported to PCPD dispatch. */
  public readonly lastKnownPos = new THREE.Vector3();

  private readonly crimeCooldowns: Record<CrimeType, number> = {
    gunfire: 0,
    heavy_crash: 0,
    hit_pedestrian: 0,
    vehicle_destroyed: 0,
    reckless_driving: 0,
    assault_police: 0,
    kill_police: 0,
  };

  private readonly pendingEvents: WantedEvent[] = [];
  private readonly deliveredEvents: WantedEvent[] = [];

  public getLevel(): number {
    return this.level;
  }

  public getPhase(): WantedPhase {
    return this.phase;
  }

  public isWanted(): boolean {
    return this.level > 0;
  }

  /** Resets wanted state completely (e.g. profile switch, reset, or arrest/respawn). */
  public reset(): void {
    this.level = 0;
    this.heat = 0;
    this.phase = 'none';
    this.sightHoldTimer = 0;
    this.evadeTimer = 0;
    this.safeSpaceHideTimer = 0;
    this.speedingAccum = 0;
    this.hasLivePoliceLos = false;
    this.pendingEvents.length = 0;
    this.deliveredEvents.length = 0;
    this.crimeCooldowns.gunfire = 0;
    this.crimeCooldowns.heavy_crash = 0;
    this.crimeCooldowns.hit_pedestrian = 0;
    this.crimeCooldowns.vehicle_destroyed = 0;
    this.crimeCooldowns.reckless_driving = 0;
    this.crimeCooldowns.assault_police = 0;
    this.crimeCooldowns.kill_police = 0;
  }

  /**
   * Clears all wanted stars and heat immediately after a Pay 'n' Spray respray.
   * Returns the previous star count so callers can show contextual feedback.
   */
  public clearByPayNSpray(): number {
    const prevLevel = this.level;
    this.reset();
    return prevLevel;
  }

  /**
   * Called by Phase 2 police units each frame to inform whether at least one
   * active officer/cruiser currently has direct line-of-sight on the player.
   */
  public setHasPoliceLineOfSight(hasLos: boolean, playerPos?: THREE.Vector3): void {
    this.hasLivePoliceLos = hasLos;
    if (hasLos && this.level > 0 && playerPos) {
      this.lastKnownPos.copy(playerPos);
      this.phase = 'active';
      this.sightHoldTimer = this.getSightHoldDuration(this.level);
      this.evadeTimer = this.getEvadeDuration(this.level);
    }
  }

  /**
   * Reports a crime committed by the player.
   * Respects per-crime cooldowns so automatic weapons don't instantly spike to 5 stars.
   */
  public reportCrime(crime: CrimeType, pos: THREE.Vector3, zoneName: string): boolean {
      // Firing inside your own hotel Safe Space or rented Cliffside Villa doesn't alert street patrols
      if (crime === 'gunfire' && resolvePrivateSafehouseLabel(zoneName) !== null) {
        return false;
      }

      if (this.crimeCooldowns[crime] > 0) {
        // Refresh pursuit timers even during crime cooldown
        if (this.level > 0) {
          this.lastKnownPos.copy(pos);
          this.phase = 'active';
          this.sightHoldTimer = Math.max(this.sightHoldTimer, this.getSightHoldDuration(this.level));
          this.evadeTimer = this.getEvadeDuration(this.level);
        }
        return false;
      }

      const cfg = CRIME_CONFIG[crime];
      this.crimeCooldowns[crime] = cfg.cooldownSec;

      const prevLevel = this.level;
      this.heat = Math.min(STAR_THRESHOLDS[MAX_WANTED_LEVEL] + 80, this.heat + cfg.heat);

      // Ensure heat matches at least the crime's minimum star threshold
      const minHeat = STAR_THRESHOLDS[cfg.minLevel];
      if (this.heat < minHeat) {
        this.heat = minHeat;
      }

      let nextLevel = prevLevel;
      for (let s = MAX_WANTED_LEVEL; s >= 1; s--) {
        if (this.heat >= STAR_THRESHOLDS[s]) {
          nextLevel = Math.max(nextLevel, s);
          break;
        }
      }

      this.level = nextLevel;
      if (this.level > 0) {
        this.phase = 'active';
        this.lastKnownPos.copy(pos);
        this.sightHoldTimer = this.getSightHoldDuration(this.level);
        this.evadeTimer = this.getEvadeDuration(this.level);
        this.safeSpaceHideTimer = 0;
      }

      if (this.level > prevLevel) {
        this.pendingEvents.push({
          type: 'level_up',
          level: this.level,
          reason: cfg.reason,
        });
        return true;
      }
      return false;
    }

  /**
   * Advances timers, reckless driving checks, Safe Space hiding, and returns
   * any events triggered this frame (reusing internal array).
   */
  public update(
      dt: number,
      playerPos: THREE.Vector3,
      zoneName: string,
      inVehicle: boolean,
      speedKmh: number
    ): readonly WantedEvent[] {
    // Tick per-crime cooldowns
    if (this.crimeCooldowns.gunfire > 0) this.crimeCooldowns.gunfire = Math.max(0, this.crimeCooldowns.gunfire - dt);
    if (this.crimeCooldowns.heavy_crash > 0) this.crimeCooldowns.heavy_crash = Math.max(0, this.crimeCooldowns.heavy_crash - dt);
    if (this.crimeCooldowns.hit_pedestrian > 0) this.crimeCooldowns.hit_pedestrian = Math.max(0, this.crimeCooldowns.hit_pedestrian - dt);
    if (this.crimeCooldowns.vehicle_destroyed > 0) this.crimeCooldowns.vehicle_destroyed = Math.max(0, this.crimeCooldowns.vehicle_destroyed - dt);
    if (this.crimeCooldowns.reckless_driving > 0) this.crimeCooldowns.reckless_driving = Math.max(0, this.crimeCooldowns.reckless_driving - dt);
    if (this.crimeCooldowns.assault_police > 0) this.crimeCooldowns.assault_police = Math.max(0, this.crimeCooldowns.assault_police - dt);
    if (this.crimeCooldowns.kill_police > 0) this.crimeCooldowns.kill_police = Math.max(0, this.crimeCooldowns.kill_police - dt);

    // Sustained extreme speeding (> 142 km/h for 4.5 s) triggers reckless driving
    if (inVehicle && speedKmh >= 142) {
      this.speedingAccum += dt;
      if (this.speedingAccum >= 4.5) {
        this.speedingAccum = 0;
        this.reportCrime('reckless_driving', playerPos, zoneName);
      }
    } else {
      this.speedingAccum = Math.max(0, this.speedingAccum - dt * 1.5);
    }

    if (this.level <= 0) {
      this.phase = 'none';
      if (this.heat > 0) {
        this.heat = Math.max(0, this.heat - dt * 1.4);
      }
      return this.flushEvents();
    }

      // Hiding inside Safe Space (Room 301) or Cliffside Villa clears pursuit quickly
      const safeLabel = resolvePrivateSafehouseLabel(zoneName);
      if (safeLabel !== null) {
        this.safeSpaceHideTimer += dt;
        if (this.safeSpaceHideTimer >= 2.5) {
          this.reset();
          this.pendingEvents.push({ type: 'cleared_safespace', label: safeLabel });
          return this.flushEvents();
        }
      } else {
        this.safeSpaceHideTimer = 0;
      }

      if (this.hasLivePoliceLos) {
        this.phase = 'active';
        this.sightHoldTimer = this.getSightHoldDuration(this.level);
        this.evadeTimer = this.getEvadeDuration(this.level);
        this.lastKnownPos.copy(playerPos);
        return this.flushEvents();
      }

      if (this.phase === 'active') {
        this.sightHoldTimer -= dt;
        if (this.sightHoldTimer <= 0) {
          this.phase = 'searching';
          this.evadeTimer = this.getEvadeDuration(this.level);
        }
      } else if (this.phase === 'searching') {
        // Moving away from last known crime scene accelerates evasion slightly
        const distSq =
          (playerPos.x - this.lastKnownPos.x) * (playerPos.x - this.lastKnownPos.x) +
          (playerPos.z - this.lastKnownPos.z) * (playerPos.z - this.lastKnownPos.z);
        const rate = distSq > 45 * 45 ? 1.35 : 1.0;
        this.evadeTimer -= dt * rate;
        if (this.evadeTimer <= 0) {
          this.reset();
          this.pendingEvents.push({ type: 'evaded' });
        }
      }

      return this.flushEvents();
    }

  private flushEvents(): readonly WantedEvent[] {
    this.deliveredEvents.length = 0;
    for (let i = 0; i < this.pendingEvents.length; i++) {
      this.deliveredEvents.push(this.pendingEvents[i]);
    }
    this.pendingEvents.length = 0;
    return this.deliveredEvents;
  }

  /**
   * Computes procedural siren loudness (0..1) and urgency (0..1) for AudioEngine.
   */
  public getSirenAudioParams(): { intensity: number; urgency: number } {
    if (this.level <= 0) {
      return { intensity: 0, urgency: 0 };
    }
    const baseIntensity = this.phase === 'active' ? 0.38 + this.level * 0.11 : 0.14 + this.level * 0.04;
    const urgency = Math.min(1, (this.level - 1) / 3);
    return {
      intensity: Math.min(1, baseIntensity),
      urgency,
    };
  }

  private getSightHoldDuration(level: number): number {
    return 5.5 + level * 1.6;
  }

  private getEvadeDuration(level: number): number {
    return 14 + level * 5;
  }
}
