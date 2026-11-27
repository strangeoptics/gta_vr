export type PreferredVoiceGender = 'male' | 'female' | 'any';

export interface GermanSpeechOptions {
  text: string;
  preferredGender?: PreferredVoiceGender;
  rate?: number;
  pitch?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

const MALE_VOICE_HINTS = [
  'conrad',
  'killian',
  'florian',
  'stefan',
  'markus',
  'yannick',
  'martin',
  'klaus',
  'daniel',
  'christoph',
  'lukas',
  'jonas',
];

const FEMALE_VOICE_HINTS = [
  'katja',
  'amala',
  'seraphina',
  'maja',
  'tanja',
  'hedda',
  'anna',
  'petra',
  'helena',
  'vicki',
  'marlene',
  'claudia',
];

function inferVoiceGender(nameLower: string): 'male' | 'female' | 'unknown' {
  for (let i = 0; i < MALE_VOICE_HINTS.length; i++) {
    if (nameLower.includes(MALE_VOICE_HINTS[i])) return 'male';
  }
  for (let i = 0; i < FEMALE_VOICE_HINTS.length; i++) {
    if (nameLower.includes(FEMALE_VOICE_HINTS[i])) return 'female';
  }
  return 'unknown';
}

function isNeuralOrRemoteVoice(voice: SpeechSynthesisVoice): boolean {
  const n = voice.name.toLowerCase();
  return (
    !voice.localService ||
    n.includes('natural') ||
    n.includes('online') ||
    n.includes('neural') ||
    n.includes('google') ||
    n.includes('premium') ||
    n.includes('enhanced') ||
    n.includes('erweitert')
  );
}

/**
 * Option A — Intelligent German Web Speech API voice ranking:
 * Prioritizes neural/natural browser voices (Edge Natural Online, macOS Premium/Enhanced,
 * Chrome Google Deutsch) over legacy local SAPI5 voices (like Hedda Desktop), while
 * applying a moderate gender preference bonus so speaker roles sound varied when multiple
 * high-quality voices exist without ever downgrading from neural to robotic SAPI.
 */
export function selectBestGermanVoice(
  voices: readonly SpeechSynthesisVoice[],
  preferredGender: PreferredVoiceGender = 'any'
): SpeechSynthesisVoice | null {
  const deVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('de'));
  if (deVoices.length === 0) return null;

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < deVoices.length; i++) {
    const v = deVoices[i];
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase();

    let score = lang === 'de-de' || lang === 'de_de' ? 14 : 6;

    // Quality tier scoring
    if (name.includes('natural') || name.includes('neural')) {
      score += 65;
    } else if (name.includes('online')) {
      score += 55;
    } else if (
      name.includes('premium') ||
      name.includes('enhanced') ||
      name.includes('erweitert') ||
      name.includes('siri')
    ) {
      score += 42;
    } else if (name.includes('google')) {
      score += 34;
    } else if (!v.localService) {
      score += 28;
    } else if (name.includes('desktop')) {
      // Legacy Windows SAPI5 desktop voices sound noticeably more metallic
      score -= 8;
    }

    // Moderate gender match bonus (switches between e.g. Conrad Natural & Katja Natural,
    // without letting a legacy SAPI5 voice beat a neural voice)
    if (preferredGender !== 'any') {
      const detected = inferVoiceGender(name);
      if (detected === preferredGender) {
        score += 18;
      } else if (detected !== 'unknown') {
        score -= 6;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
    }
  }

  return bestVoice;
}

/**
 * Reusable Web Speech API controller with intelligent German voice ranking,
 * Chromium `cancel()` -> `speak()` race protection, pitch clamping for neural voices,
 * and clean event listener lifecycle (`dispose()`).
 */
export class GermanSpeechSpeaker {
  private cachedVoices: readonly SpeechSynthesisVoice[] = [];
  private speakTimerId: number | null = null;
  private activeToken = 0;
  private speaking = false;
  private readonly handleVoicesChanged: () => void;

  constructor() {
    this.handleVoicesChanged = () => {
      this.refreshVoices();
    };

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', this.handleVoicesChanged);
    }
  }

  public isSpeaking(): boolean {
    return this.speaking;
  }

  private refreshVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      this.cachedVoices = list;
    }
  }

  public speak(options: GermanSpeechOptions): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      options.onEnd?.();
      return;
    }

    const token = ++this.activeToken;
    this.clearPendingTimer();

    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech synthesis cancel errors
    }

    this.speaking = false;

    // Short 35 ms delay avoids the Chromium bug where speak() right after cancel() drops the utterance
    this.speakTimerId = window.setTimeout(() => {
      this.speakTimerId = null;
      if (token !== this.activeToken) return;

      try {
        const synth = window.speechSynthesis;
        if (this.cachedVoices.length === 0) {
          this.refreshVoices();
        }

        const voice = selectBestGermanVoice(this.cachedVoices, options.preferredGender ?? 'any');
        const utterance = new SpeechSynthesisUtterance(options.text);
        utterance.lang = voice?.lang || 'de-DE';
        if (voice) {
          utterance.voice = voice;
        }

        const rawPitch = options.pitch ?? 1.0;
        // Neural/online voices sound most natural near pitch 1.0 (avoid phase artifacts)
        utterance.pitch =
          voice && isNeuralOrRemoteVoice(voice)
            ? Math.max(0.95, Math.min(1.05, rawPitch))
            : Math.max(0.85, Math.min(1.15, rawPitch));
        utterance.rate = Math.max(0.85, Math.min(1.2, options.rate ?? 1.02));
        utterance.volume = Math.max(0, Math.min(1, options.volume ?? 0.92));

        utterance.onstart = () => {
          if (token !== this.activeToken) return;
          this.speaking = true;
          options.onStart?.();
        };

        const finish = (): void => {
          if (token !== this.activeToken) return;
          this.speaking = false;
          options.onEnd?.();
        };
        utterance.onend = finish;
        utterance.onerror = finish;

        this.speaking = true;
        synth.speak(utterance);
      } catch {
        this.speaking = false;
        options.onEnd?.();
      }
    }, 35);
  }

  public cancel(): void {
    this.activeToken++;
    this.clearPendingTimer();
    this.speaking = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  private clearPendingTimer(): void {
    if (this.speakTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.speakTimerId);
      this.speakTimerId = null;
    }
  }

  public dispose(): void {
    this.cancel();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.removeEventListener?.('voiceschanged', this.handleVoicesChanged);
    }
  }
}
