export type ArcadeSfxKind =
  | 'coin'
  | 'shoot'
  | 'bounce'
  | 'brick'
  | 'powerup'
  | 'explosion'
  | 'checkpoint'
  | 'gameover'
  | 'highscore';

/**
 * Lightweight procedural 8-bit chiptune Web Audio synthesizer for Pixel Palace '86.
 * Lazily opens its own Web Audio context on first user gesture and never allocates outside SFX triggers.
 */
export class ArcadeSfx {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public play(kind: ArcadeSfxKind): void {
    switch (kind) {
      case 'coin':
        this.playTone(988, 988, 0.08, 'square', 0.09, 0);
        this.playTone(1319, 1319, 0.24, 'square', 0.09, 0.08);
        break;
      case 'shoot':
        this.playTone(960, 220, 0.09, 'square', 0.06, 0);
        break;
      case 'bounce':
        this.playTone(440, 520, 0.06, 'triangle', 0.08, 0);
        break;
      case 'brick':
        this.playTone(640, 880, 0.08, 'square', 0.07, 0);
        break;
      case 'powerup':
        this.playTone(523, 523, 0.07, 'square', 0.07, 0);
        this.playTone(659, 659, 0.07, 'square', 0.07, 0.06);
        this.playTone(784, 1046, 0.14, 'square', 0.08, 0.12);
        break;
      case 'explosion':
        this.playTone(190, 48, 0.22, 'sawtooth', 0.1, 0);
        break;
      case 'checkpoint':
        this.playTone(587, 587, 0.08, 'square', 0.08, 0);
        this.playTone(880, 880, 0.16, 'square', 0.08, 0.08);
        break;
      case 'gameover':
        this.playTone(392, 392, 0.14, 'sawtooth', 0.08, 0);
        this.playTone(349, 349, 0.14, 'sawtooth', 0.08, 0.15);
        this.playTone(311, 220, 0.34, 'sawtooth', 0.08, 0.30);
        break;
      case 'highscore':
        this.playTone(523, 523, 0.09, 'square', 0.09, 0);
        this.playTone(659, 659, 0.09, 'square', 0.09, 0.09);
        this.playTone(784, 784, 0.09, 'square', 0.09, 0.18);
        this.playTone(1046, 1046, 0.28, 'square', 0.1, 0.27);
        break;
    }
  }
}
