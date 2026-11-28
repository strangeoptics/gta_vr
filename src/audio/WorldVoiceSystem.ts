import type { AudioEngine, VoiceAudioProfile } from './AudioEngine';
import {
  getAllWorldVoiceClipPaths,
  getWorldVoiceClipPath,
  WORLD_VOICE_LINES,
  type CheckoutVoiceCategory,
  type EnzoVoiceCategory,
  type PayNSprayVoiceCategory,
  type PoliceVoiceCategory,
  type RadioVoiceCategory,
  type SpaceVoiceCategory,
  type ZombieNewsVoiceCategory,
} from './voiceLines';

export interface VoiceSubtitle {
  speaker: string;
  text: string;
}

export interface WorldVoiceUpdateContext {
  readonly paused: boolean;
  readonly in1986Era: boolean;
  readonly inVehicle: boolean;
  readonly musicEnabled: boolean;
  readonly inClub: boolean;
  readonly inSafeSpaceTv: boolean;
  readonly wantedActive: boolean;
  readonly kittSpeaking: boolean;
}

const ALL_WORLD_VOICE_PATHS: readonly string[] = getAllWorldVoiceClipPaths();

const RADIO_INITIAL_MIN_SEC = 28;
const RADIO_INITIAL_MAX_SEC = 48;
const RADIO_INTERVAL_MIN_SEC = 75;
const RADIO_INTERVAL_MAX_SEC = 115;

/**
 * Coordinates pre-generated ElevenLabs voice clips for:
 * - PCPD Police Dispatch (`public/audio/police/*.mp3`, VHF bandpass bus)
 * - Palm FM 86.4 Radio DJ & 80s Commercials (`public/audio/radio/*.mp3`, warm FM bus)
 * - Space Elevator & Orbital Station AI (`public/audio/space/*.mp3`, sci-fi intercom bus)
 * - 24/7 Supermarket Cashier, Enzo (Auto-Export) & Pay 'n' Spray Mechanic (`npc` bus)
 *
 * Zero per-frame allocations; degrades gracefully if clips have not been generated yet.
 */
export class WorldVoiceSystem {
  private readonly lastIndexByKey: Record<string, number> = {};
  private preloadTimerId: number | null = null;

  private subtitleTimer = 0;
  private activeSubtitle: VoiceSubtitle | null = null;
  private policeCooldown = 0;
  private spaceCooldown = 0;
  private checkoutScanCooldown = 0;
  private radioTimer =
    RADIO_INITIAL_MIN_SEC + Math.random() * (RADIO_INITIAL_MAX_SEC - RADIO_INITIAL_MIN_SEC);
  private nextRadioIsAd = false;

  constructor(private readonly audio: AudioEngine) {
    if (typeof window !== 'undefined') {
      // Stagger preloading slightly after K.I.T.T. so initial boot stays snappy
      this.preloadTimerId = window.setTimeout(() => {
        this.preloadTimerId = null;
        this.audio.preloadVoiceClips(ALL_WORLD_VOICE_PATHS);
      }, 1500);
    }
  }

  private pickLine(
    key: string,
    pool: readonly string[]
  ): { index: number; text: string } | null {
    if (pool.length === 0) return null;
    const prevIdx = this.lastIndexByKey[key] ?? -1;
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === prevIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this.lastIndexByKey[key] = idx;
    return { index: idx, text: pool[idx] };
  }

  private playClip(
    clipPath: string,
    speaker: string,
    text: string,
    profile: VoiceAudioProfile,
    delaySec = 0
  ): boolean {
    const duration = this.audio.playVoiceClip(clipPath, { profile, delaySec });
    if (duration === null) return false;
    this.activeSubtitle = { speaker, text };
    this.subtitleTimer = Math.max(2.6, duration + delaySec + 0.35);
    return true;
  }

  /**
   * Triggers a PCPD police radio dispatch callout (plays right after the radio squelch tone).
   */
  public triggerPoliceDispatch(
    category: PoliceVoiceCategory,
    muted = false,
    delaySec = 0.34
  ): boolean {
    if (muted) return false;
    if (category !== 'arrested' && category !== 'evaded' && this.policeCooldown > 0) {
      return false;
    }

    const pool = WORLD_VOICE_LINES.police[category];
    const picked = this.pickLine(`police:${category}`, pool);
    if (!picked) return false;

    const clipPath = getWorldVoiceClipPath('police', category, picked.index);
    const played = this.playClip(
      clipPath,
      'PCPD · FUNKZENTRALE',
      picked.text,
      'police',
      delaySec
    );
    if (played) {
      this.policeCooldown = category === 'arrested' ? 1.5 : 3.2;
    }
    return played;
  }

  /**
   * Maps a 1–5 wanted level to the matching PCPD dispatch category and plays it.
   */
  public triggerWantedLevelDispatch(level: number, muted = false): boolean {
    const clamped = Math.max(1, Math.min(5, Math.round(level)));
    const category = `star${clamped}` as PoliceVoiceCategory;
    return this.triggerPoliceDispatch(category, muted, 0.34);
  }

  /**
   * Triggers a Space Elevator / Orbital Station onboard computer announcement.
   */
  public triggerSpaceAnnouncement(category: SpaceVoiceCategory, muted = false): boolean {
    if (muted) return false;
    if (category === 'airlock_warn' && this.spaceCooldown > 0) return false;

    const pool = WORLD_VOICE_LINES.space[category];
    const picked = this.pickLine(`space:${category}`, pool);
    if (!picked) return false;

    const clipPath = getWorldVoiceClipPath('space', category, picked.index);
    const played = this.playClip(
      clipPath,
      'ORBITAL · BORDCOMPUTER',
      picked.text,
      'space',
      0
    );
    if (played && category === 'airlock_warn') {
      this.spaceCooldown = 5.5;
    }
    return played;
  }

  /**
   * Triggers a 24/7 Supermarket cashier voice line (scan greeting, payment thanks, insufficient cash).
   */
  public triggerCheckoutVoice(category: CheckoutVoiceCategory, muted = false): boolean {
    if (muted) return false;
    if (category === 'scan' && this.checkoutScanCooldown > 0) return false;

    const pool = WORLD_VOICE_LINES.checkout[category];
    const picked = this.pickLine(`checkout:${category}`, pool);
    if (!picked) return false;

    const clipPath = getWorldVoiceClipPath('checkout', category, picked.index);
    const played = this.playClip(
      clipPath,
      '24/7 KIOSK · KASSIERER',
      picked.text,
      'npc',
      0
    );
    if (played && category === 'scan') {
      this.checkoutScanCooldown = 7.0;
    }
    return played;
  }

  /**
   * Triggers Enzo's car-export fence commentary at Vice Cargo Port.
   */
  public triggerEnzoVoice(category: EnzoVoiceCategory, muted = false): boolean {
    if (muted) return false;
    const pool = WORLD_VOICE_LINES.enzo[category];
    const picked = this.pickLine(`enzo:${category}`, pool);
    if (!picked) return false;

    const clipPath = getWorldVoiceClipPath('enzo', category, picked.index);
    return this.playClip(clipPath, 'ENZO · AUTO-EXPORT', picked.text, 'npc', 0.12);
  }

  /**
   * Triggers Pay 'n' Spray mechanic voice lines (entry, respray completion, rejections).
   */
  public triggerPayNSprayVoice(category: PayNSprayVoiceCategory, muted = false): boolean {
    if (muted) return false;
    const pool = WORLD_VOICE_LINES.paynspray[category];
    const picked = this.pickLine(`paynspray:${category}`, pool);
    if (!picked) return false;

    const clipPath = getWorldVoiceClipPath('paynspray', category, picked.index);
    return this.playClip(clipPath, "PAY 'N' SPRAY · MECHANIKER", picked.text, 'npc', 0.1);
  }

  /**
   * Triggers a pre-generated ElevenLabs PCN-86 Zombie Emergency Radio Broadcast
   * with escalating urgency across Phases 1–4 and Co-op Defense events.
   */
  public triggerZombieNews(category: ZombieNewsVoiceCategory, muted = false): boolean {
    if (muted) return false;
    const pool = WORLD_VOICE_LINES.zombie_news[category];
    const picked = this.pickLine(`zombie_news:${category}`, pool);
    if (!picked) return false;

    const speakerMap: Readonly<Record<ZombieNewsVoiceCategory, string>> = {
      phase1: 'PCN-86 · EILMELDUNG',
      phase2: 'PCN-86 · SONDERSENDUNG',
      phase3: 'PCN-86 · QUARANTÄNE-ALARM',
      phase4: 'PCN-86 · AUSNAHMEZUSTAND',
      defense_start: 'PCN-86 · NOTFALL-FUNK',
      defense_clear: 'PCN-86 · NOTFALL-FUNK',
    };

    const clipPath = getWorldVoiceClipPath('zombie_news', category, picked.index);
    return this.playClip(clipPath, speakerMap[category], picked.text, 'radio', 0.25);
  }

  /**
   * Triggers a Palm FM 86.4 DJ bumper or 80s commercial spot on demand.
   */
  public triggerRadioBreak(category?: RadioVoiceCategory, muted = false): boolean {
    if (muted || this.audio.isVoiceBusy()) return false;
    const cat: RadioVoiceCategory = category ?? (this.nextRadioIsAd ? 'ad' : 'dj');
    const pool = WORLD_VOICE_LINES.radio[cat];
    const picked = this.pickLine(`radio:${cat}`, pool);
    if (!picked) return false;

    const clipPath = getWorldVoiceClipPath('radio', cat, picked.index);
    const speaker = cat === 'ad' ? 'PALM FM 86.4 · SPOT' : 'PALM FM 86.4 · DJ';
    const played = this.playClip(clipPath, speaker, picked.text, 'radio', 0);
    if (played) {
      this.nextRadioIsAd = !this.nextRadioIsAd;
      this.radioTimer =
        RADIO_INTERVAL_MIN_SEC +
        Math.random() * (RADIO_INTERVAL_MAX_SEC - RADIO_INTERVAL_MIN_SEC);
    }
    return played;
  }

  /**
   * Advances cooldowns, subtitle lifetime, and periodic Palm FM 86.4 radio breaks.
   * Returns the currently active subtitle or null.
   */
  public update(dt: number, ctx: WorldVoiceUpdateContext): VoiceSubtitle | null {
    if (this.policeCooldown > 0) {
      this.policeCooldown = Math.max(0, this.policeCooldown - dt);
    }
    if (this.spaceCooldown > 0) {
      this.spaceCooldown = Math.max(0, this.spaceCooldown - dt);
    }
    if (this.checkoutScanCooldown > 0) {
      this.checkoutScanCooldown = Math.max(0, this.checkoutScanCooldown - dt);
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer = Math.max(0, this.subtitleTimer - dt);
      if (this.subtitleTimer <= 0) {
        this.activeSubtitle = null;
      }
    }

    const canPlayRadio =
      !ctx.paused &&
      ctx.in1986Era &&
      ctx.inVehicle &&
      ctx.musicEnabled &&
      !ctx.inClub &&
      !ctx.inSafeSpaceTv &&
      !ctx.wantedActive &&
      !ctx.kittSpeaking &&
      !this.audio.isVoiceBusy();

    if (canPlayRadio) {
      // Radio breaks arrive slightly faster when cruising in a vehicle
      const speedFactor = ctx.inVehicle ? 1.35 : 0.65;
      this.radioTimer -= dt * speedFactor;
      if (this.radioTimer <= 0) {
        const played = this.triggerRadioBreak(undefined, false);
        if (!played) {
          // Retry later if audio context is not yet unlocked or clips are still loading
          this.radioTimer = 18;
        }
      }
    }

    return ctx.paused ? null : this.activeSubtitle;
  }

  public dispose(): void {
    if (this.preloadTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.preloadTimerId);
      this.preloadTimerId = null;
    }
    this.activeSubtitle = null;
    this.subtitleTimer = 0;
  }
}
