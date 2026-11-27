import type { AudioEngine } from '../audio/AudioEngine';
import { GermanSpeechSpeaker } from '../audio/germanSpeech';
import {
  getAllKittClipIds,
  getKittClipId,
  KITT_LINES,
  type KittAiCategory,
} from './kittLines';

export type { KittAiCategory };

export interface KittSubtitle {
  speaker: 'K.I.T.T. · KI';
  text: string;
}

const KITT_VOICE_PATHS: readonly string[] = getAllKittClipIds().map((id) => `kitt/${id}`);

/**
 * Sarcastic German 1980s AI voice & HUD subtitle system for K.I.T.T.
 * Plays pre-generated neural voice clips (`public/audio/kitt/*.mp3`) through `AudioEngine`'s
 * cockpit voice bus (with automatic music ducking and exact subtitle timing), falling back
 * to ranked browser Web Speech API (`de-DE`) voices if clips are unavailable.
 */
export class KittAiSystem {
  private readonly lastIndexByCategory: Partial<Record<KittAiCategory, number>> = {};
  private readonly fallbackSpeaker = new GermanSpeechSpeaker();
  private cooldownTimer = 0;
  private subtitleTimer = 0;
  private activeSubtitle: KittSubtitle | null = null;
  private preloadTimerId: number | null = null;

  constructor(private readonly audio?: AudioEngine) {
    if (typeof window !== 'undefined' && this.audio) {
      this.preloadTimerId = window.setTimeout(() => {
        this.preloadTimerId = null;
        this.audio?.preloadVoiceClips(KITT_VOICE_PATHS);
      }, 750);
    }
  }

  /**
   * Triggers a sarcastic German quip for the given event category.
   * Respects anti-repeat and cooldown (`1.8 s` for `'boost'`, `4.5 s` otherwise).
   */
  public trigger(category: KittAiCategory, audioMuted = false): boolean {
    if (this.cooldownTimer > 0) return false;

    const pool = KITT_LINES[category];
    if (pool.length === 0) return false;

    const prevIdx = this.lastIndexByCategory[category] ?? -1;
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === prevIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this.lastIndexByCategory[category] = idx;

    const text = pool[idx];
    const clipPath = `kitt/${getKittClipId(category, idx)}`;

    this.cooldownTimer = category === 'boost' ? 1.8 : 4.5;
    this.subtitleTimer = Math.min(6.8, Math.max(3.6, text.length * 0.068));
    this.activeSubtitle = {
      speaker: 'K.I.T.T. · KI',
      text,
    };

    if (!audioMuted) {
      const clipDuration = this.audio?.playVoiceClip(clipPath) ?? null;
      if (clipDuration !== null) {
        this.fallbackSpeaker.cancel();
        this.subtitleTimer = Math.max(2.8, clipDuration + 0.35);
        this.cooldownTimer = Math.max(this.cooldownTimer, clipDuration * 0.85);
      } else {
        this.fallbackSpeaker.speak({
          text,
          preferredGender: 'male',
          rate: 1.02,
          pitch: 0.96,
          volume: 0.9,
        });
      }
    }
    return true;
  }

  /** Stops any ongoing speech output and clears the current subtitle. */
  public silence(): void {
    this.audio?.stopVoice();
    this.fallbackSpeaker.cancel();
    this.activeSubtitle = null;
    this.subtitleTimer = 0;
  }

  /** Advances cooldown and subtitle timers; returns the active HUD subtitle or null. */
  public update(dt: number): KittSubtitle | null {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    }

    if (this.subtitleTimer > 0) {
      this.subtitleTimer = Math.max(0, this.subtitleTimer - dt);
      if (this.subtitleTimer <= 0) {
        this.activeSubtitle = null;
      }
    }

    return this.activeSubtitle;
  }

  public dispose(): void {
    if (this.preloadTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.preloadTimerId);
      this.preloadTimerId = null;
    }
    this.silence();
    this.fallbackSpeaker.dispose();
  }
}
