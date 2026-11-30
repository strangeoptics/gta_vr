import type { TimeEra, VesselKind } from '../types';
import { WATERLINE_X } from '../world/CityLayout';
import { CLUB_STYLES, type ClubAudioHint, type ClubStyleId } from '../world/nightclub/NightclubLayout';
import { getJungleWeight } from '../world/prehistoric/PrehistoricLayout';
import { SpatialAudioRig, type SpatialAudioFrameInput } from './SpatialAudioRig';

interface ToneFilterSpec {
  type: BiquadFilterType;
  freq: number;
  endFreq?: number;
  endFreqAt?: number;
  q?: number;
}

interface ToneSpec {
  type: OscillatorType;
  freq: number;
  endFreq?: number;
  endFreqAt?: number;
  detune?: number;
  startTime: number;
  attack?: number;
  peakGain: number;
  holdUntil?: number;
  holdGain?: number;
  linearHold?: boolean;
  duration: number;
  dest?: AudioNode;
  filter?: ToneFilterSpec;
}

interface NoiseBurstSpec {
  startTime: number;
  duration: number;
  attack?: number;
  peakGain: number;
  holdUntil?: number;
  holdGain?: number;
  buffer?: AudioBuffer;
  randomOffset?: boolean;
  dest?: AudioNode;
  filter: {
    type: BiquadFilterType;
    freq: number;
    midFreq?: number;
    midAt?: number;
    endFreq?: number;
    endFreqAt?: number;
    linearRamp?: boolean;
    q?: number;
  };
}

export type VoiceAudioProfile = 'kitt' | 'police' | 'radio' | 'space' | 'npc';
export type RadioChannelId = 'synthwave' | 'funk' | 'nightdrive' | 'talk';

export interface PlayVoiceClipOptions {
  readonly profile?: VoiceAudioProfile;
  readonly delaySec?: number;
}

const WHITE_NOISE_BUFFER_SEC = 2.0;
const GARAGE_DOOR_DURATION_SEC = 0.72;

/**
 * Pure Web Audio API procedural soundscape:
 * - Distance-dependent ocean surf at the beach
 * - Responsive 80s sports car engine synth while driving
 * - Optional muteable 1980s synthwave ambient loop (M key)
 * - Cached noise buffers & shared synth envelope helpers (zero runtime buffer allocations)
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tentMuffleFilter: BiquadFilterNode | null = null;
  private spatialRig: SpatialAudioRig | null = null;
  private lastTentMuffle = -1;

  // Ocean surf & tropical rain ambience nodes
  private oceanGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;

  // Engine synth nodes
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Procedural 1980s PCPD police siren nodes (Wail / Yelp)
  private sirenLfo: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;

  // NY Pet Shop ambiance (fluorescent hum + aquarium bubbling + budgie chirps)
  private petShopGain: GainNode | null = null;
  private nextBirdChirpTime = 0;

  // Cretaceous prehistoric nature bus (no continuous surf-like noise; crisp calls & cicadas only)
  private prehistoricGain: GainNode | null = null;
  private nextDinoCallTime = 0;
  private nextPrehistoricInsectTime = 0;
  private wasInCretaceous = false;

  // Backrooms Level 0 incessant 60Hz/120Hz fluorescent ballast hum bus
  private backroomsGain: GainNode | null = null;
  private wasInBackrooms = false;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private backroomsDistortionCurve: Float32Array<ArrayBuffer> | null = null;

  // Club Eclipse zone-occluded 126 BPM electronic music + crowd ambience bus
  private clubMusicFilter: BiquadFilterNode | null = null;
  private clubMusicGain: GainNode | null = null;
  private clubCrowdGain: GainNode | null = null;
  private clubDuckedOpenWorld = false;
  private nextClubStepTime = 0;
  private clubStepIndex = 0;

  // 80s Multi-Channel Car Radio loop nodes (active only inside motorized vehicles / vessels)
  private musicGain: GainNode | null = null;
  private musicEnabled = true;
  private radioVehicleActive = false;
  private radioChannel: RadioChannelId = 'synthwave';
  private nextNoteTime = 0;
  private stepIndex = 0;

  // Pre-generated neural voice buses & decoded buffer cache (K.I.T.T., PCPD, Palm FM, Orbital AI)
  private voiceInput: AudioNode | null = null;
  private policeVoiceInput: AudioNode | null = null;
  private radioVoiceInput: AudioNode | null = null;
  private spaceVoiceInput: AudioNode | null = null;
  private npcVoiceInput: AudioNode | null = null;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private isVoicePlaying = false;
  private externalSpeechDucked = false;
  private readonly voiceRawBuffers = new Map<string, ArrayBuffer>();
  private readonly voiceBuffers = new Map<string, AudioBuffer>();
  private readonly voicePending = new Set<string>();

  // Cached noise buffers reused across all one-shot SFX (zero per-trigger allocations)
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private garageRattleBuffer: AudioBuffer | null = null;

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public initOnGesture(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.65;
    const tentFilter = ctx.createBiquadFilter();
    tentFilter.type = 'lowpass';
    tentFilter.frequency.value = 22000;
    tentFilter.Q.value = 0.65;
    master.connect(tentFilter);
    tentFilter.connect(ctx.destination);
    this.masterGain = master;
    this.tentMuffleFilter = tentFilter;
    const spatial = new SpatialAudioRig(ctx, master);
    this.spatialRig = spatial;

    this.setupOceanSurf(ctx, spatial.oceanPanner);
    this.setupRainAmbiance(ctx, master);
    this.setupEngine(ctx, spatial.enginePanner);
    this.setupPoliceSiren(ctx, spatial.sirenPanner);
    this.setupPetShopAmbiance(ctx, spatial.petShopPanner);
    this.setupPrehistoricAmbiance(ctx, master);
    this.setupBackroomsHum(ctx, master);
    this.setupClubAudioBus(ctx, spatial.clubMusicPanner, spatial.clubCrowdPanner);
    this.setupMusicBus(ctx, master);
    this.setupVoiceBus(ctx, spatial.voicePanner);
    this.decodeQueuedVoiceBuffers();

    this.nextNoteTime = ctx.currentTime + 0.15;
    this.nextClubStepTime = ctx.currentTime + 0.15;
  }

  /**
   * Updates Web Audio HRTF 3D AudioListener pose and spatial source positions.
   */
  public updateSpatial(input: SpatialAudioFrameInput): void {
    this.spatialRig?.update(input);
  }

  public toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    this.syncMusicGainTarget();
    return this.musicEnabled;
  }

  public setMusicEnabled(enabled: boolean): void {
    if (this.musicEnabled === enabled) return;
    this.musicEnabled = enabled;
    this.syncMusicGainTarget();
  }

  public getRadioChannel(): RadioChannelId {
    return this.radioChannel;
  }

  public setRadioChannel(channel: RadioChannelId): void {
    if (this.radioChannel === channel) return;
    this.radioChannel = channel;
    this.stepIndex = 0;
    this.syncMusicGainTarget();
  }

  /** Enables or mutes the car radio music bus depending on whether the player is in a vehicle. */
  public setRadioVehicleActive(active: boolean): void {
    if (this.radioVehicleActive === active) return;
    this.radioVehicleActive = active;
    this.syncMusicGainTarget();
  }

  /** Authentic 1980s FM car radio tuner static burst + relay click on station switch. */
  public playRadioTuneClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'triangle',
      freq: 980,
      endFreq: 420,
      endFreqAt: 0.03,
      startTime: now,
      attack: 0.002,
      peakGain: 0.11,
      duration: 0.04,
    });
    this.playNoiseBurst({
      startTime: now + 0.015,
      duration: 0.16,
      attack: 0.012,
      peakGain: 0.14,
      filter: { type: 'bandpass', freq: 2400, endFreq: 1350, endFreqAt: 0.15, q: 1.3 },
    });
  }

  /** Procedural distant Miami summer thunderstorm rumble (sub-bass + rolling bandpass roar). */
  public playThunder(distanceNorm = 0.5): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const d = Math.max(0, Math.min(1, distanceNorm));
    const amp = 0.42 - d * 0.22;
    const dur = 2.6 + d * 1.6;

    // Initial crack (sharper when closer)
    if (d < 0.55) {
      this.playNoiseBurst({
        startTime: now,
        duration: 0.34,
        attack: 0.01,
        peakGain: amp * (1.0 - d) * 0.9,
        filter: { type: 'bandpass', freq: 920 - d * 420, endFreq: 210, endFreqAt: 0.32, q: 0.9 },
      });
    }

    // Rolling low-frequency thunder body
    this.playNoiseBurst({
      startTime: now + 0.08,
      duration: dur,
      attack: 0.24,
      peakGain: amp,
      holdUntil: dur * 0.42,
      holdGain: amp * 0.72,
      filter: { type: 'lowpass', freq: 260 - d * 95, endFreq: 75, endFreqAt: dur, q: 0.85 },
    });

    // Deep atmospheric sub-bass boom
    this.playTone({
      type: 'sine',
      freq: 56 - d * 12,
      endFreq: 26,
      endFreqAt: dur * 0.85,
      startTime: now + 0.04,
      attack: 0.16,
      peakGain: amp * 0.75,
      duration: dur * 0.9,
    });
  }

  /** Deep seismic tremor / distant volcanic rumble in the Cretaceous era. */
  public playVolcanoRumble(intensity = 0.65): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const amp = 0.24 + Math.max(0, Math.min(1, intensity)) * 0.28;
    const dur = 3.2;
    this.playNoiseBurst({
      startTime: now,
      duration: dur,
      attack: 0.45,
      peakGain: amp,
      holdUntil: dur * 0.55,
      holdGain: amp * 0.78,
      filter: { type: 'lowpass', freq: 145, endFreq: 52, endFreqAt: dur, q: 1.1 },
    });
    this.playTone({
      type: 'sine',
      freq: 44,
      endFreq: 24,
      endFreqAt: dur * 0.9,
      startTime: now,
      attack: 0.3,
      peakGain: amp * 0.85,
      duration: dur,
    });
  }

  /** Massive volcanic eruption blast (explosive shockwave + pyroclastic roar). */
  public playVolcanoEruption(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Initial shockwave blast
    this.playNoiseBurst({
      startTime: now,
      duration: 0.95,
      attack: 0.02,
      peakGain: 0.62,
      filter: { type: 'bandpass', freq: 620, endFreq: 130, endFreqAt: 0.9, q: 0.7 },
    });
    // Prolonged pyroclastic roar
    this.playNoiseBurst({
      startTime: now + 0.08,
      duration: 5.4,
      attack: 0.25,
      peakGain: 0.52,
      holdUntil: 2.6,
      holdGain: 0.42,
      filter: { type: 'lowpass', freq: 290, endFreq: 68, endFreqAt: 5.2, q: 0.9 },
    });
    // Sub-bass earth-shaker
    this.playTone({
      type: 'sine',
      freq: 62,
      endFreq: 22,
      endFreqAt: 4.5,
      startTime: now,
      attack: 0.08,
      peakGain: 0.58,
      duration: 4.8,
    });
  }

  private setupRainAmbiance(ctx: AudioContext, master: GainNode): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getWhiteNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1650;
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();

    this.rainFilter = filter;
    this.rainGain = gain;
  }

  private getBackroomsDistortionCurve(): Float32Array<ArrayBuffer> {
    if (!this.backroomsDistortionCurve) {
      const n = 512;
      const curve = new Float32Array(new ArrayBuffer(n * 4));
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / (n - 1) - 1;
        // Asymmetric hard-clip + harsh harmonic fold for mechanical VHS-distorted screech/roar
        const driven = x * 18.0;
        curve[i] = Math.tanh(driven + 0.35 * Math.sin(driven * 1.7));
      }
      this.backroomsDistortionCurve = curve;
    }
    return this.backroomsDistortionCurve;
  }

  /**
   * Procedural 3D HRTF Backrooms Level 0 ambient & creature cues:
   * - 'footsteps': heavy muffled steps on damp commercial carpet in an adjacent hallway
   * - 'movement': distinct distant wall-scrape / dry rustle / hollow floor creak
   * - 'retreat': heavy deliberate 3-step lumbering retreat behind a wall corner
   * - 'shriek': loud, distorted, mechanical-sounding Bacteria screech & roar (during chase or distant echo)
   */
  public playBackroomsAmbientCue(
    kind: 'footsteps' | 'movement' | 'retreat' | 'shriek',
    x: number,
    y: number,
    z: number,
    gainScale = 1
  ): void {
    if (!this.ctx || !this.masterGain || !this.wasInBackrooms) return;
    const now = this.ctx.currentTime;
    this.spatialRig?.setBackroomsCuePosition(x, y, z);

    const dist = Math.hypot(x - this.lastPlayerX, z - this.lastPlayerZ);
    const distAtten = Math.max(0.42, Math.min(1.0, 1.0 - (dist - 6.0) / 28.0));
    const amp = distAtten * Math.max(0.35, Math.min(1.4, gainScale));
    const dest = this.spatialRig?.backroomsPanner ?? this.masterGain;

    if (kind === 'shriek') {
      const ctx = this.ctx;
      const dur = 1.45 + Math.random() * 0.55;
      const t0 = now + 0.015;

      // Dedicated distortion & formant-filter bus for blown-out mechanical roar + screech
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.getBackroomsDistortionCurve();
      shaper.oversample = '2x';

      const outFilter = ctx.createBiquadFilter();
      outFilter.type = 'bandpass';
      outFilter.frequency.setValueAtTime(1950 + Math.random() * 550, t0);
      outFilter.frequency.exponentialRampToValueAtTime(1080 + Math.random() * 260, t0 + dur);
      outFilter.Q.value = 0.65;

      const busGain = ctx.createGain();
      busGain.gain.setValueAtTime(0.001, t0);
      busGain.gain.linearRampToValueAtTime(0.56 * amp, t0 + 0.05);
      busGain.gain.setValueAtTime(0.52 * amp, t0 + dur * 0.62);
      busGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      shaper.connect(outFilter);
      outFilter.connect(busGain);
      busGain.connect(dest);

      // 1. High-pitched mechanical FM-modulated screech (carrier sweeping up into piercing 2.3..3.1 kHz!)
      const screechOsc = ctx.createOscillator();
      screechOsc.type = 'sawtooth';
      const baseScreech = 1220 + Math.random() * 380;
      screechOsc.frequency.setValueAtTime(baseScreech, t0);
      screechOsc.frequency.exponentialRampToValueAtTime(baseScreech * 1.92, t0 + dur * 0.26);
      screechOsc.frequency.exponentialRampToValueAtTime(baseScreech * 0.82, t0 + dur);

      const fmLfo = ctx.createOscillator();
      fmLfo.type = 'square';
      fmLfo.frequency.setValueAtTime(58 + Math.random() * 32, t0);
      fmLfo.frequency.linearRampToValueAtTime(34 + Math.random() * 20, t0 + dur);
      const fmDepth = ctx.createGain();
      fmDepth.gain.setValueAtTime(420 + Math.random() * 200, t0);
      fmLfo.connect(fmDepth);
      fmDepth.connect(screechOsc.frequency);

      const screechGain = ctx.createGain();
      screechGain.gain.value = 0.62;
      screechOsc.connect(screechGain);
      screechGain.connect(shaper);
      screechOsc.start(t0);
      fmLfo.start(t0);
      screechOsc.stop(t0 + dur + 0.04);
      fmLfo.stop(t0 + dur + 0.04);

      // 1b. Piercing ultra-high metallic scream harmonic (2.1..3.5 kHz) for chilling mechanical shriek
      const highScreamOsc = ctx.createOscillator();
      highScreamOsc.type = 'triangle';
      const highStart = 2050 + Math.random() * 480;
      highScreamOsc.frequency.setValueAtTime(highStart, t0);
      highScreamOsc.frequency.exponentialRampToValueAtTime(highStart * 1.48, t0 + dur * 0.22);
      highScreamOsc.frequency.exponentialRampToValueAtTime(highStart * 0.78, t0 + dur);
      const highScreamGain = ctx.createGain();
      highScreamGain.gain.value = 0.48;
      highScreamOsc.connect(highScreamGain);
      highScreamGain.connect(shaper);
      highScreamOsc.start(t0);
      highScreamOsc.stop(t0 + dur + 0.04);

      // 2. Dissonant guttural roar pair (tritone interval driven hard into distortion)
      for (const ratio of [1.0, 1.414]) {
        const roarOsc = ctx.createOscillator();
        roarOsc.type = 'sawtooth';
        const fStart = (145 + Math.random() * 32) * ratio;
        roarOsc.frequency.setValueAtTime(fStart, t0);
        roarOsc.frequency.exponentialRampToValueAtTime(fStart * 1.42, t0 + dur * 0.22);
        roarOsc.frequency.exponentialRampToValueAtTime(fStart * 0.68, t0 + dur);
        const rGain = ctx.createGain();
        rGain.gain.value = ratio === 1.0 ? 0.5 : 0.36;
        roarOsc.connect(rGain);
        rGain.connect(shaper);
        roarOsc.start(t0);
        roarOsc.stop(t0 + dur + 0.04);
      }

      // 3. Harsh high-pitched metallic tearing static into the same distortion bus
      this.playNoiseBurst({
        startTime: t0,
        duration: dur * 0.92,
        attack: 0.035,
        peakGain: 0.56,
        randomOffset: true,
        dest: shaper,
        filter: {
          type: 'bandpass',
          freq: 2900 + Math.random() * 700,
          endFreq: 1350,
          q: 2.2,
        },
      });
      return;
    }

    if (kind === 'footsteps') {
      const steps = 3 + Math.floor(Math.random() * 3); // 3..5 heavy muffled steps on damp carpet
      let t = now + 0.02;
      for (let i = 0; i < steps; i++) {
        // Gentle rise-and-fall arc so steps feel like something passing an adjacent corridor
        const arc = Math.sin(((i + 0.5) / steps) * Math.PI);
        const stepAmp = amp * (0.68 + arc * 0.45);
        const pitch = 78 + Math.random() * 24;
        // Heavy low heel thump
        this.playTone({
          type: 'sine',
          freq: pitch,
          endFreq: pitch * 0.48,
          startTime: t,
          attack: 0.01,
          peakGain: 0.34 * stepAmp,
          duration: 0.14,
          dest,
          filter: { type: 'lowpass', freq: 260 },
        });
        // Audible mid-band carpet scuff / weight shift (cuts cleanly above the 60/120Hz hum)
        this.playNoiseBurst({
          startTime: t + 0.006,
          duration: 0.12,
          attack: 0.012,
          peakGain: 0.24 * stepAmp,
          randomOffset: true,
          dest,
          filter: { type: 'bandpass', freq: 880 + Math.random() * 320, endFreq: 460, q: 1.2 },
        });
        // Subtle crisp heel-grit transient for clear 3D HRTF directional localization
        this.playNoiseBurst({
          startTime: t,
          duration: 0.048,
          attack: 0.005,
          peakGain: 0.1 * stepAmp,
          randomOffset: true,
          dest,
          filter: { type: 'highpass', freq: 1450 },
        });
        t += 0.52 + Math.random() * 0.22;
      }
      return;
    }

    if (kind === 'retreat') {
      // Heavy, deliberate 3-step lumbering retreat behind the wall corner (~1.0s)
      const offsets = [0.02, 0.32, 0.64];
      const decay = [1.0, 0.76, 0.52];
      for (let i = 0; i < offsets.length; i++) {
        const t = now + offsets[i];
        const stepAmp = amp * decay[i];
        this.playTone({
          type: 'sine',
          freq: 84 + Math.random() * 20,
          endFreq: 42,
          startTime: t,
          attack: 0.012,
          peakGain: 0.38 * stepAmp,
          duration: 0.15,
          dest,
          filter: { type: 'lowpass', freq: 280 },
        });
        this.playNoiseBurst({
          startTime: t + 0.005,
          duration: 0.15,
          attack: 0.012,
          peakGain: 0.26 * stepAmp,
          randomOffset: true,
          dest,
          filter: { type: 'bandpass', freq: 960 + Math.random() * 280, endFreq: 420, q: 1.3 },
        });
      }
      return;
    }

    // 'movement': distinct distant wall-scrape / dry dragging rustle / hollow floor creak
    this.playNoiseBurst({
      startTime: now + 0.02,
      duration: 0.58 + Math.random() * 0.32,
      attack: 0.1,
      peakGain: 0.2 * amp,
      randomOffset: true,
      dest,
      filter: {
        type: 'bandpass',
        freq: 1120 + Math.random() * 340,
        endFreq: 520 + Math.random() * 140,
        q: 1.6,
      },
    });
    if (Math.random() < 0.65) {
      this.playTone({
        type: 'sawtooth',
        freq: 185 + Math.random() * 40,
        endFreq: 122 + Math.random() * 24,
        startTime: now + 0.08,
        attack: 0.08,
        peakGain: 0.14 * amp,
        duration: 0.48,
        dest,
        filter: { type: 'bandpass', freq: 520, q: 2.2 },
      });
    }
  }

  /**
   * Softly muffles world audio while inside the closed starter tent (0 = open air, 1 = zipped shut).
   */
  public setTentMuffle(amount: number): void {
    const clamped = Math.max(0, Math.min(1, amount));
    if (Math.abs(clamped - this.lastTentMuffle) < 0.01) return;
    this.lastTentMuffle = clamped;
    if (!this.ctx || !this.tentMuffleFilter) return;
    const targetFreq = clamped <= 0.01 ? 22000 : 22000 * Math.pow(460 / 22000, clamped);
    this.tentMuffleFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
  }

  /**
   * Procedural nylon tent zipper pull sound (rapid metallic teeth zip + fabric rustle).
   */
  public playTentZipper(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Rapid metallic zipper teeth sweep
    this.playNoiseBurst({
      startTime: now,
      duration: 0.42,
      attack: 0.02,
      peakGain: 0.24,
      filter: {
        type: 'bandpass',
        freq: 2600,
        endFreq: 4800,
        endFreqAt: 0.38,
        q: 3.2,
      },
    });
    // Nylon canvas parting rustle
    this.playNoiseBurst({
      startTime: now + 0.14,
      duration: 0.48,
      attack: 0.06,
      peakGain: 0.14,
      filter: {
        type: 'bandpass',
        freq: 920,
        endFreq: 1450,
        endFreqAt: 0.42,
        q: 1.1,
      },
    });
    // Subtle metallic pull-tab click at the end
    this.playTone({
      type: 'triangle',
      freq: 1480,
      endFreq: 920,
      endFreqAt: 0.04,
      startTime: now + 0.38,
      attack: 0.004,
      peakGain: 0.09,
      duration: 0.06,
    });
  }

  private setupBackroomsHum(ctx: AudioContext, master: GainNode): void {
    const humGain = ctx.createGain();
    humGain.gain.value = 0.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 390;
    filter.Q.value = 1.4;
    filter.connect(humGain);
    humGain.connect(master);

    // Classic 60Hz + 120.4Hz + 240Hz fluorescent ballast buzz
    const freqs: Array<{ f: number; type: OscillatorType; g: number }> = [
      { f: 60, type: 'sine', g: 0.24 },
      { f: 120.4, type: 'sawtooth', g: 0.14 },
      { f: 240.0, type: 'triangle', g: 0.07 },
    ];
    for (const spec of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = spec.type;
      osc.frequency.value = spec.f;
      g.gain.value = spec.g;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    }

    this.backroomsGain = humGain;
  }

  private setupClubAudioBus(
    ctx: AudioContext,
    musicDest: AudioNode,
    crowdDest: AudioNode
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    filter.connect(gain);
    gain.connect(musicDest);

    // Warm muffled crowd ambience loop (bandpass-filtered white noise)
    const crowdNoise = ctx.createBufferSource();
    crowdNoise.buffer = this.getWhiteNoiseBuffer(ctx);
    crowdNoise.loop = true;

    const crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 640;
    crowdFilter.Q.value = 1.2;

    const crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;

    crowdNoise.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(crowdDest);
    crowdNoise.start();

    this.clubMusicFilter = filter;
    this.clubMusicGain = gain;
    this.clubCrowdGain = crowdGain;
  }

  private scheduleClubBeatStep(time: number, step: number, style: ClubStyleId = 'synthwave'): void {
    if (!this.ctx || !this.clubMusicFilter) return;
    const beatInBar = step % 16;
    const bar = Math.floor(step / 16) % 4;

    // Punchy 4-on-the-floor electronic club kick (harder for Acid Techno)
    if (beatInBar % 4 === 0) {
      this.playTone({
        type: 'sine',
        freq: style === 'techno' ? 168 : 145,
        endFreq: style === 'techno' ? 38 : 42,
        endFreqAt: 0.11,
        startTime: time,
        attack: 0.004,
        peakGain: style === 'techno' ? 0.58 : 0.52,
        duration: 0.17,
        dest: this.clubMusicFilter,
      });
    }

    if (style === 'techno') {
      // Squelchy 303 Acid Techno 16th-note resonant bassline
      const acidNotes = [55.0, 55.0, 65.41, 55.0, 73.42, 55.0, 82.41, 65.41];
      if (beatInBar % 2 === 1 || beatInBar === 6 || beatInBar === 14) {
        this.playTone({
          type: 'sawtooth',
          freq: acidNotes[(step + bar) % acidNotes.length] * (beatInBar === 14 ? 2.0 : 1.0),
          startTime: time,
          attack: 0.005,
          peakGain: 0.25,
          duration: 0.11,
          dest: this.clubMusicFilter,
          filter: { type: 'lowpass', freq: 1350, endFreq: 260, endFreqAt: 0.1, q: 7.5 },
        });
      }
      // Crisp 16th-note techno hi-hats
      if (beatInBar % 2 === 0) {
        this.playNoiseBurst({
          startTime: time,
          duration: beatInBar % 4 === 2 ? 0.07 : 0.035,
          attack: 0.002,
          peakGain: beatInBar % 4 === 2 ? 0.13 : 0.06,
          dest: this.clubMusicFilter,
          filter: { type: 'highpass', freq: 7000 },
        });
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playNoiseBurst({
          startTime: time,
          duration: 0.09,
          attack: 0.003,
          peakGain: 0.17,
          dest: this.clubMusicFilter,
          filter: { type: 'bandpass', freq: 2100, q: 1.5 },
        });
      }
      return;
    }

    if (style === 'disco') {
      // Funky 80s Disco octave bassline + bright chord stabs
      const discoRoots = [65.41, 73.42, 82.41, 73.42]; // C2, D2, E2, D2
      const root = discoRoots[bar];
      if (beatInBar % 2 === 0) {
        this.playTone({
          type: 'sawtooth',
          freq: beatInBar % 4 === 2 ? root * 2 : root,
          startTime: time,
          attack: 0.006,
          peakGain: 0.24,
          duration: 0.16,
          dest: this.clubMusicFilter,
          filter: { type: 'lowpass', freq: 680, endFreq: 240, endFreqAt: 0.15, q: 2.2 },
        });
      }
      if (beatInBar % 4 === 2) {
        this.playNoiseBurst({
          startTime: time,
          duration: 0.09,
          attack: 0.004,
          peakGain: 0.12,
          dest: this.clubMusicFilter,
          filter: { type: 'highpass', freq: 5800 },
        });
      }
      // Classic bright 80s Disco synth brass stab on offbeats
      if (beatInBar === 2 || beatInBar === 6 || beatInBar === 10 || beatInBar === 14) {
        const chord = [261.63, 329.63, 392.0];
        const freq = chord[(beatInBar / 2 + bar) % chord.length];
        this.playTone({
          type: 'triangle',
          freq,
          startTime: time,
          attack: 0.008,
          peakGain: 0.14,
          duration: 0.18,
          dest: this.clubMusicFilter,
        });
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playNoiseBurst({
          startTime: time,
          duration: 0.12,
          attack: 0.004,
          peakGain: 0.17,
          dest: this.clubMusicFilter,
          filter: { type: 'bandpass', freq: 1650, q: 1.3 },
        });
      }
      return;
    }

    // Default: Miami Synthwave (126 BPM)
    const bassFreqs = [55.0, 55.0, 65.41, 49.0]; // A1, A1, C2, G1
    if (beatInBar % 2 === 1) {
      this.playTone({
        type: 'sawtooth',
        freq: bassFreqs[bar] * (beatInBar % 4 === 3 ? 1.5 : 1.0),
        startTime: time,
        attack: 0.008,
        peakGain: 0.24,
        duration: 0.14,
        dest: this.clubMusicFilter,
        filter: { type: 'lowpass', freq: 720, endFreq: 210, endFreqAt: 0.13, q: 3.0 },
      });
    }
    if (beatInBar % 4 === 2) {
      this.playNoiseBurst({
        startTime: time,
        duration: 0.065,
        attack: 0.003,
        peakGain: 0.11,
        dest: this.clubMusicFilter,
        filter: { type: 'highpass', freq: 6200 },
      });
    }
    if (beatInBar === 4 || beatInBar === 12) {
      this.playNoiseBurst({
        startTime: time,
        duration: 0.11,
        attack: 0.004,
        peakGain: 0.16,
        dest: this.clubMusicFilter,
        filter: { type: 'bandpass', freq: 1850, q: 1.4 },
      });
    }
    const arpNotes = [220, 261.63, 329.63, 392, 440, 329.63, 293.66, 261.63];
    if (beatInBar % 2 === 0) {
      this.playTone({
        type: 'triangle',
        freq: arpNotes[(beatInBar / 2 + bar) % arpNotes.length],
        startTime: time,
        attack: 0.006,
        peakGain: 0.11,
        duration: 0.16,
        dest: this.clubMusicFilter,
      });
    }
  }

  private syncMusicGainTarget(): void {
    if (!this.musicGain || !this.ctx) return;
    if (!this.radioVehicleActive || this.wasInBackrooms || this.clubDuckedOpenWorld) {
      this.musicGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.16);
      return;
    }
    const ducked = this.isVoicePlaying || this.externalSpeechDucked;
    const baseTarget = this.radioChannel === 'talk' ? 0.11 : 0.22;
    const target = !this.musicEnabled ? 0.0 : ducked ? Math.min(0.055, baseTarget * 0.32) : baseTarget;
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
  }

  /** Ducks background synthwave music while external speech (e.g. Room 301 News TV) is active. */
  public setExternalSpeechDucked(ducked: boolean): void {
    if (this.externalSpeechDucked === ducked) return;
    this.externalSpeechDucked = ducked;
    this.syncMusicGainTarget();
  }

  private setupVoiceBus(ctx: AudioContext, dest: AudioNode): void {
    // Subtle 1982 cockpit dashboard speaker coloration (warm clarity + crisp articulation)
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 135;

    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 2350;
    presence.Q.value = 1.05;
    presence.gain.value = 2.2;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 7200;

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0.96;

    highpass.connect(presence);
    presence.connect(lowpass);
    lowpass.connect(voiceGain);
    voiceGain.connect(dest);

    this.voiceInput = highpass;

    // 1980s VHF police dispatch radio bandpass (420 Hz - 2.9 kHz)
    const policeHp = ctx.createBiquadFilter();
    policeHp.type = 'highpass';
    policeHp.frequency.value = 420;
    const policeMid = ctx.createBiquadFilter();
    policeMid.type = 'peaking';
    policeMid.frequency.value = 1650;
    policeMid.Q.value = 1.4;
    policeMid.gain.value = 4.5;
    const policeLp = ctx.createBiquadFilter();
    policeLp.type = 'lowpass';
    policeLp.frequency.value = 2950;
    const policeGain = ctx.createGain();
    policeGain.gain.value = 0.88;
    policeHp.connect(policeMid);
    policeMid.connect(policeLp);
    policeLp.connect(policeGain);
    policeGain.connect(dest);
    this.policeVoiceInput = policeHp;

    // Warm 1986 FM broadcast radio bus (Palm FM 86.4)
    const radioHp = ctx.createBiquadFilter();
    radioHp.type = 'highpass';
    radioHp.frequency.value = 90;
    const radioWarm = ctx.createBiquadFilter();
    radioWarm.type = 'peaking';
    radioWarm.frequency.value = 240;
    radioWarm.Q.value = 0.85;
    radioWarm.gain.value = 1.8;
    const radioLp = ctx.createBiquadFilter();
    radioLp.type = 'lowpass';
    radioLp.frequency.value = 11500;
    const radioGain = ctx.createGain();
    radioGain.gain.value = 0.94;
    radioHp.connect(radioWarm);
    radioWarm.connect(radioLp);
    radioLp.connect(radioGain);
    radioGain.connect(dest);
    this.radioVoiceInput = radioHp;

    // Crisp orbital sci-fi intercom bus (Space Elevator / Station AI)
    const spaceHp = ctx.createBiquadFilter();
    spaceHp.type = 'highpass';
    spaceHp.frequency.value = 190;
    const spaceCrisp = ctx.createBiquadFilter();
    spaceCrisp.type = 'peaking';
    spaceCrisp.frequency.value = 3100;
    spaceCrisp.Q.value = 1.25;
    spaceCrisp.gain.value = 3.0;
    const spaceLp = ctx.createBiquadFilter();
    spaceLp.type = 'lowpass';
    spaceLp.frequency.value = 6800;
    const spaceGain = ctx.createGain();
    spaceGain.gain.value = 0.92;
    spaceHp.connect(spaceCrisp);
    spaceCrisp.connect(spaceLp);
    spaceLp.connect(spaceGain);
    spaceGain.connect(dest);
    this.spaceVoiceInput = spaceHp;

    // Natural face-to-face NPC voice bus (Checkout cashier, Enzo, Pay 'n' Spray mechanic)
    const npcHp = ctx.createBiquadFilter();
    npcHp.type = 'highpass';
    npcHp.frequency.value = 105;
    const npcGain = ctx.createGain();
    npcGain.gain.value = 0.96;
    npcHp.connect(npcGain);
    npcGain.connect(dest);
    this.npcVoiceInput = npcHp;
  }

  public isVoiceBusy(): boolean {
    return this.isVoicePlaying || this.externalSpeechDucked;
  }

  private decodeQueuedVoiceBuffers(): void {
    if (!this.ctx || this.voiceRawBuffers.size === 0) return;
    const ctx = this.ctx;
    for (const [clipPath, raw] of this.voiceRawBuffers.entries()) {
      this.voiceRawBuffers.delete(clipPath);
      void ctx
        .decodeAudioData(raw)
        .then((decoded) => {
          this.voiceBuffers.set(clipPath, decoded);
        })
        .catch(() => {
          // Ignore missing or invalid optional voice asset; fallback handles it
        });
    }
  }

  /** Asynchronously fetches and decodes pre-generated voice clips from `./audio/<clipPath>.mp3`. */
  public preloadVoiceClips(clipPaths: readonly string[]): void {
    for (let i = 0; i < clipPaths.length; i++) {
      const clipPath = clipPaths[i];
      if (
        this.voiceBuffers.has(clipPath) ||
        this.voiceRawBuffers.has(clipPath) ||
        this.voicePending.has(clipPath)
      ) {
        continue;
      }
      this.voicePending.add(clipPath);
      void fetch(`./audio/${clipPath}.mp3`)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((raw) => {
          if (this.ctx) {
            return this.ctx.decodeAudioData(raw).then((decoded) => {
              this.voiceBuffers.set(clipPath, decoded);
            });
          }
          this.voiceRawBuffers.set(clipPath, raw);
        })
        .catch(() => {
          // Optional pre-generated voice clip missing; runtime falls back gracefully
        })
        .finally(() => {
          this.voicePending.delete(clipPath);
        });
    }
  }

  /**
   * Plays a preloaded neural voice clip through the cockpit voice bus with automatic music ducking.
   * Returns the exact clip duration in seconds if played, or `null` if the buffer is unavailable.
   */
  public playVoiceClip(clipPath: string, options?: PlayVoiceClipOptions): number | null {
    if (!this.ctx || !this.voiceInput) return null;
    const buffer = this.voiceBuffers.get(clipPath);
    if (!buffer) {
      this.preloadVoiceClips([clipPath]);
      return null;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.stopVoice();

    const profile = options?.profile ?? 'kitt';
    const targetInput =
      profile === 'police'
        ? (this.policeVoiceInput ?? this.voiceInput)
        : profile === 'radio'
          ? (this.radioVoiceInput ?? this.voiceInput)
          : profile === 'space'
            ? (this.spaceVoiceInput ?? this.voiceInput)
            : profile === 'npc'
              ? (this.npcVoiceInput ?? this.voiceInput)
              : this.voiceInput;

    const delaySec = Math.max(0, options?.delaySec ?? 0);
    const startAt = this.ctx.currentTime + delaySec;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(targetInput);
    this.activeVoiceSource = src;
    this.isVoicePlaying = true;
    this.syncMusicGainTarget();

    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
        this.isVoicePlaying = false;
        this.syncMusicGainTarget();
      }
    };

    src.start(startAt);
    return buffer.duration;
  }

  /** Immediately stops any currently playing voice clip and restores music volume. */
  public stopVoice(): void {
    if (this.activeVoiceSource) {
      const prev = this.activeVoiceSource;
      this.activeVoiceSource = null;
      try {
        prev.stop();
      } catch {
        // Ignore if already ended
      }
    }
    if (this.isVoicePlaying) {
      this.isVoicePlaying = false;
      this.syncMusicGainTarget();
    }
  }

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.whiteNoiseBuffer) {
      const length = Math.ceil(ctx.sampleRate * WHITE_NOISE_BUFFER_SEC);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.whiteNoiseBuffer = buf;
    }
    return this.whiteNoiseBuffer;
  }

  private getGarageRattleBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.garageRattleBuffer) {
      const len = Math.max(1, Math.floor(ctx.sampleRate * GARAGE_DOOR_DURATION_SEC));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const rattle = 0.55 + 0.45 * Math.sin(t * Math.PI * 26);
        data[i] = (Math.random() * 2 - 1) * rattle;
      }
      this.garageRattleBuffer = buf;
    }
    return this.garageRattleBuffer;
  }

  private playTone(spec: ToneSpec): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const t = spec.startTime;
    const osc = ctx.createOscillator();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freq, t);
    if (spec.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        spec.endFreq,
        t + (spec.endFreqAt ?? spec.duration)
      );
    }
    if (spec.detune !== undefined) {
      osc.detune.setValueAtTime(spec.detune, t);
    }

    const env = ctx.createGain();
    if (spec.attack && spec.attack > 0) {
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(spec.peakGain, t + spec.attack);
    } else {
      env.gain.setValueAtTime(spec.peakGain, t);
    }
    if (spec.holdUntil !== undefined && spec.holdGain !== undefined) {
      if (spec.linearHold) {
        env.gain.linearRampToValueAtTime(spec.holdGain, t + spec.holdUntil);
      } else {
        env.gain.setValueAtTime(spec.holdGain, t + spec.holdUntil);
      }
    }
    env.gain.exponentialRampToValueAtTime(0.001, t + spec.duration);

    if (spec.filter) {
      const filt = ctx.createBiquadFilter();
      filt.type = spec.filter.type;
      filt.frequency.setValueAtTime(spec.filter.freq, t);
      if (spec.filter.q !== undefined) {
        filt.Q.value = spec.filter.q;
      }
      if (spec.filter.endFreq !== undefined) {
        filt.frequency.exponentialRampToValueAtTime(
          spec.filter.endFreq,
          t + (spec.filter.endFreqAt ?? spec.duration)
        );
      }
      osc.connect(filt);
      filt.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(spec.dest ?? this.masterGain);
    osc.start(t);
    osc.stop(t + spec.duration + 0.03);
  }

  private playNoiseBurst(spec: NoiseBurstSpec): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const t = spec.startTime;
    const buffer = spec.buffer ?? this.getWhiteNoiseBuffer(ctx);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filt = ctx.createBiquadFilter();
    filt.type = spec.filter.type;
    if (spec.filter.q !== undefined) {
      filt.Q.value = spec.filter.q;
    }
    filt.frequency.setValueAtTime(spec.filter.freq, t);
    if (spec.filter.midFreq !== undefined && spec.filter.midAt !== undefined) {
      if (spec.filter.linearRamp) {
        filt.frequency.linearRampToValueAtTime(spec.filter.midFreq, t + spec.filter.midAt);
      } else {
        filt.frequency.exponentialRampToValueAtTime(spec.filter.midFreq, t + spec.filter.midAt);
      }
    }
    if (spec.filter.endFreq !== undefined) {
      const endAt = t + (spec.filter.endFreqAt ?? spec.duration);
      if (spec.filter.linearRamp) {
        filt.frequency.linearRampToValueAtTime(spec.filter.endFreq, endAt);
      } else {
        filt.frequency.exponentialRampToValueAtTime(spec.filter.endFreq, endAt);
      }
    }

    const env = ctx.createGain();
    if (spec.attack && spec.attack > 0) {
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(spec.peakGain, t + spec.attack);
    } else {
      env.gain.setValueAtTime(spec.peakGain, t);
    }
    if (spec.holdUntil !== undefined && spec.holdGain !== undefined) {
      env.gain.setValueAtTime(spec.holdGain, t + spec.holdUntil);
    }
    env.gain.exponentialRampToValueAtTime(0.001, t + spec.duration);

    src.connect(filt);
    filt.connect(env);
    env.connect(spec.dest ?? this.masterGain);

    const maxOffset = Math.max(0, buffer.duration - spec.duration - 0.04);
    const offset = spec.randomOffset !== false && maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(t, offset);
    src.stop(t + spec.duration + 0.02);
  }

  /** Classic warm 2-tone hotel elevator arrival chime ("Ding-Dong"). */
  public playElevatorChime(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [880.0, 659.25]; // A5 -> E5 classic brass chime
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: 'sine',
        freq: notes[i],
        startTime: now + i * 0.22,
        attack: 0.015,
        peakGain: 0.18,
        duration: 0.65,
      });
    }
  }

  /** Crisp 80s synth UI confirmation blip (wardrobe / weapons / TV channel switch). */
  public playUiClick(): void {
    if (!this.ctx) return;
    this.playTone({
      type: 'triangle',
      freq: 620,
      endFreq: 920,
      endFreqAt: 0.06,
      startTime: this.ctx.currentTime,
      attack: 0.01,
      peakGain: 0.12,
      duration: 0.09,
    });
  }

  /** Warm 1986 Safe Space save-game arpeggio chime. */
  public playSaveChime(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 -> E5 -> G5 -> C6
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: 'triangle',
        freq: notes[i],
        startTime: now + i * 0.09,
        attack: 0.015,
        peakGain: 0.16,
        duration: 0.55,
      });
    }
  }

  /**
   * Procedural Fire-Burp SFX after eating Napalm Wings '86:
   * 1) Deep guttural modulated belch through a vocal formant bandpass
   * 2) Sub-bass ignition thump
   * 3) Roaring flame-jet noise whoosh
   */
  public playFireBurp(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Guttural burp (sawtooth + flutter LFO through resonant vocal bandpass)
    const burpOsc = ctx.createOscillator();
    burpOsc.type = 'sawtooth';
    burpOsc.frequency.setValueAtTime(98, now);
    burpOsc.frequency.exponentialRampToValueAtTime(64, now + 0.25);
    burpOsc.frequency.exponentialRampToValueAtTime(76, now + 0.55);
    burpOsc.frequency.exponentialRampToValueAtTime(46, now + 0.95);

    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'sine';
    flutterLfo.frequency.setValueAtTime(28, now);
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.setValueAtTime(16, now);
    flutterLfo.connect(flutterDepth);
    flutterDepth.connect(burpOsc.frequency);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 3.8;
    formant.frequency.setValueAtTime(280, now);
    formant.frequency.exponentialRampToValueAtTime(540, now + 0.22);
    formant.frequency.exponentialRampToValueAtTime(220, now + 0.95);

    const burpGain = ctx.createGain();
    burpGain.gain.setValueAtTime(0.001, now);
    burpGain.gain.linearRampToValueAtTime(0.38, now + 0.08);
    burpGain.gain.setValueAtTime(0.34, now + 0.52);
    burpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);

    burpOsc.connect(formant);
    formant.connect(burpGain);
    burpGain.connect(this.masterGain);
    burpOsc.start(now);
    flutterLfo.start(now);
    burpOsc.stop(now + 1.02);
    flutterLfo.stop(now + 1.02);

    // 2. Flame ignition sub-thump
    this.playTone({
      type: 'sine',
      freq: 130,
      endFreq: 36,
      endFreqAt: 0.36,
      startTime: now + 0.06,
      attack: 0.03,
      peakGain: 0.45,
      duration: 0.39,
    });

    // 3. Roaring flame-jet noise whoosh (reusing cached white-noise buffer)
    this.playNoiseBurst({
      startTime: now + 0.04,
      duration: 1.14,
      attack: 0.12,
      peakGain: 0.55,
      holdUntil: 0.58,
      holdGain: 0.46,
      filter: {
        type: 'bandpass',
        q: 1.1,
        freq: 420,
        midFreq: 1450,
        midAt: 0.2,
        endFreq: 380,
        endFreqAt: 1.11,
      },
    });
  }

  /**
   * Procedural 88-MPH DeLorean Time Jump SFX (3 simultaneous layers):
   * 1) Sub-bass thunderclap (160 Hz -> 28 Hz sine in 0.72 s)
   * 2) Electric lightning crackle (white noise -> bandpass 2600 Hz -> 280 Hz in 0.65 s)
   * 3) 80s retrowave warp arpeggio (ascending sawtooth notes through 3200 Hz lowpass)
   */
  public playDeloreanTimeJump(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.playTone({
      type: 'sine',
      freq: 160,
      endFreq: 28,
      startTime: now,
      peakGain: 0.85,
      duration: 0.72,
    });

    this.playNoiseBurst({
      startTime: now,
      duration: 0.65,
      peakGain: 0.62,
      filter: { type: 'bandpass', q: 1.4, freq: 2600, endFreq: 280 },
    });

    const arpNotes = [220, 329.63, 440, 659.25, 880, 1318.5];
    const arpFilter = ctx.createBiquadFilter();
    arpFilter.type = 'lowpass';
    arpFilter.frequency.setValueAtTime(3200, now);
    arpFilter.connect(this.masterGain);

    for (let idx = 0; idx < arpNotes.length; idx++) {
      const freq = arpNotes[idx];
      this.playTone({
        type: 'sawtooth',
        freq,
        endFreq: freq * 1.06,
        startTime: now + idx * 0.065,
        attack: 0.015,
        peakGain: 0.16,
        duration: 0.42,
        dest: arpFilter,
      });
    }
  }

  /**
   * Procedural K.I.T.T. Turbo-Boost SFX (2 simultaneous layers):
   * 1) Sci-Fi turbine whine: sawtooth -> bandpass (Q=3.0, 420 -> 2400 Hz in 0.42s),
   *    pitch 190 -> 1120 Hz (0.36s) -> 340 Hz (0.65s), gain 0.28 -> 0.001 (0.68s)
   * 2) Jet-whoosh noise burst: white noise -> bandpass (Q=1.2, 650 -> 2800 Hz in 0.25s),
   *    gain 0.36 -> 0.001 (0.52s)
   */
  public playKittTurboBoost(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const turbineOsc = ctx.createOscillator();
    turbineOsc.type = 'sawtooth';
    turbineOsc.frequency.setValueAtTime(190, now);
    turbineOsc.frequency.exponentialRampToValueAtTime(1120, now + 0.36);
    turbineOsc.frequency.exponentialRampToValueAtTime(340, now + 0.65);

    const turbineFilter = ctx.createBiquadFilter();
    turbineFilter.type = 'bandpass';
    turbineFilter.Q.value = 3.0;
    turbineFilter.frequency.setValueAtTime(420, now);
    turbineFilter.frequency.exponentialRampToValueAtTime(2400, now + 0.42);

    const turbineGain = ctx.createGain();
    turbineGain.gain.setValueAtTime(0.28, now);
    turbineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

    turbineOsc.connect(turbineFilter);
    turbineFilter.connect(turbineGain);
    turbineGain.connect(this.masterGain);
    turbineOsc.start(now);
    turbineOsc.stop(now + 0.7);

    this.playNoiseBurst({
      startTime: now,
      duration: 0.52,
      peakGain: 0.36,
      filter: { type: 'bandpass', q: 1.2, freq: 650, endFreq: 2800, endFreqAt: 0.25 },
    });
  }

  private setupOceanSurf(ctx: AudioContext, dest: AudioNode): void {
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);

    // Pink-ish smoothed noise for warm coastal surf
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 1.4;
    }

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.7;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 240;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    src.start();
    lfo.start();
    this.oceanGain = gain;
  }

  private setupEngine(ctx: AudioContext, dest: AudioNode): void {
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 54;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 108;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    filter.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc1.start();
    osc2.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  private setupPetShopAmbiance(ctx: AudioContext, dest: AudioNode): void {
    const bus = ctx.createGain();
    bus.gain.value = 0.0;
    bus.connect(dest);

    // 1. Subtle 60 Hz + 120 Hz yellowish fluorescent ballast hum
    const hum1 = ctx.createOscillator();
    hum1.type = 'sine';
    hum1.frequency.value = 60;
    const hum2 = ctx.createOscillator();
    hum2.type = 'triangle';
    hum2.frequency.value = 120;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.045;
    hum1.connect(humGain);
    hum2.connect(humGain);
    humGain.connect(bus);
    hum1.start();
    hum2.start();

    // 2. Continuous aquarium air-stone bubbling (modulated bandpass noise using cached buffer)
    const noise = ctx.createBufferSource();
    noise.buffer = this.getWhiteNoiseBuffer(ctx);
    noise.loop = true;

    const bubbleFilter = ctx.createBiquadFilter();
    bubbleFilter.type = 'bandpass';
    bubbleFilter.frequency.value = 820;
    bubbleFilter.Q.value = 3.2;

    const bubbleLfo = ctx.createOscillator();
    bubbleLfo.type = 'sine';
    bubbleLfo.frequency.value = 5.4;
    const bubbleLfoGain = ctx.createGain();
    bubbleLfoGain.gain.value = 260;
    bubbleLfo.connect(bubbleLfoGain);
    bubbleLfoGain.connect(bubbleFilter.frequency);

    const bubbleGain = ctx.createGain();
    bubbleGain.gain.value = 0.045;

    noise.connect(bubbleFilter);
    bubbleFilter.connect(bubbleGain);
    bubbleGain.connect(bus);
    noise.start();
    bubbleLfo.start();

    this.petShopGain = bus;
  }

  private setupPrehistoricAmbiance(ctx: AudioContext, master: GainNode): void {
    // Dedicated bus for discrete prehistoric wildlife calls (zero continuous noise loops,
    // avoiding any psychoacoustic resemblance to beach/ocean surf!).
    const bus = ctx.createGain();
    bus.gain.value = 0.0;
    bus.connect(master);
    this.prehistoricGain = bus;
  }

  private schedulePrehistoricCicadaOrBird(now: number, jungleFactor: number): void {
    if (!this.ctx || !this.prehistoricGain) return;
    if (jungleFactor > 0.25 && Math.random() < 0.48) {
      // Exotic primeval jungle bird / pterosaur call (2-3 descending warble notes)
      const startFreq = 1350 + Math.random() * 650;
      const count = 2 + (Math.random() > 0.5 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const t = now + i * 0.16;
        this.playTone({
          type: 'sine',
          freq: startFreq * (1 - i * 0.08),
          endFreq: startFreq * (0.68 - i * 0.06),
          endFreqAt: 0.13,
          startTime: t,
          attack: 0.018,
          peakGain: 0.075 + jungleFactor * 0.05,
          duration: 0.15,
          dest: this.prehistoricGain,
        });
      }
      return;
    }

    // Warm steppe cricket / cicada chirp pulse (short crisp high-pitched tonal pulses at ~4.4 kHz)
    const chirpFreq = 4200 + Math.random() * 700;
    const pulses = 3 + Math.floor(Math.random() * 3);
    for (let p = 0; p < pulses; p++) {
      this.playTone({
        type: 'sine',
        freq: chirpFreq,
        startTime: now + p * 0.048,
        attack: 0.006,
        peakGain: 0.028 + jungleFactor * 0.02,
        duration: 0.036,
        dest: this.prehistoricGain,
      });
    }
  }

  private scheduleDistantDinoCall(now: number): void {
    if (!this.ctx || !this.prehistoricGain) return;
    // Resonant low prehistoric sauropod / Parasaurolophus horn call across the steppe
    const base = 95 + Math.random() * 55;
    this.playTone({
      type: 'sawtooth',
      freq: base,
      endFreq: base * 0.68,
      endFreqAt: 1.35,
      startTime: now,
      attack: 0.28,
      peakGain: 0.22,
      holdUntil: 0.95,
      holdGain: 0.18,
      linearHold: true,
      duration: 1.55,
      dest: this.prehistoricGain,
      filter: { type: 'lowpass', freq: 380, endFreq: 190, endFreqAt: 1.45, q: 2.6 },
    });
  }

  /** Shimmering ascending Flux Capacitor ready chime when 60-second recharge completes. */
  public playFluxReadyChime(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [587.33, 880.0, 1174.66, 1760.0]; // D5 -> A5 -> D6 -> A6
    for (let i = 0; i < freqs.length; i++) {
      this.playTone({
        type: 'triangle',
        freq: freqs[i],
        startTime: now + i * 0.075,
        attack: 0.012,
        peakGain: 0.15,
        duration: 0.45,
      });
    }
  }

  /** Thunderous guttural T-Rex roar (modulated sawtooth + sub-bass chest rumble + breath). */
  public playTrexRoar(distance = 25): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const safeDist = Number.isFinite(distance) ? distance : 25;
    const atten = Math.max(0.2, Math.min(1.0, 1.18 - safeDist / 135));

    const roarOsc = ctx.createOscillator();
    roarOsc.type = 'sawtooth';
    roarOsc.frequency.setValueAtTime(175, now);
    roarOsc.frequency.exponentialRampToValueAtTime(108, now + 0.45);
    roarOsc.frequency.exponentialRampToValueAtTime(52, now + 1.35);

    const growlLfo = ctx.createOscillator();
    growlLfo.type = 'sine';
    growlLfo.frequency.setValueAtTime(31, now);
    const growlDepth = ctx.createGain();
    growlDepth.gain.setValueAtTime(22, now);
    growlLfo.connect(growlDepth);
    growlDepth.connect(roarOsc.frequency);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 2.4;
    formant.frequency.setValueAtTime(520, now);
    formant.frequency.exponentialRampToValueAtTime(230, now + 1.35);

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.001, now);
    roarGain.gain.linearRampToValueAtTime(0.42 * atten, now + 0.12);
    roarGain.gain.setValueAtTime(0.36 * atten, now + 0.78);
    roarGain.gain.exponentialRampToValueAtTime(0.001, now + 1.42);

    roarOsc.connect(formant);
    formant.connect(roarGain);
    roarGain.connect(this.masterGain);
    roarOsc.onended = () => {
      growlLfo.disconnect();
      growlDepth.disconnect();
      roarOsc.disconnect();
      formant.disconnect();
      roarGain.disconnect();
    };
    roarOsc.start(now);
    growlLfo.start(now);
    roarOsc.stop(now + 1.46);
    growlLfo.stop(now + 1.46);

    this.playTone({
      type: 'sine',
      freq: 84,
      endFreq: 32,
      endFreqAt: 1.25,
      startTime: now,
      attack: 0.08,
      peakGain: 0.48 * atten,
      duration: 1.32,
    });

    this.playNoiseBurst({
      startTime: now + 0.05,
      duration: 1.15,
      attack: 0.1,
      peakGain: 0.28 * atten,
      holdUntil: 0.65,
      holdGain: 0.22 * atten,
      filter: { type: 'bandpass', q: 1.3, freq: 740, endFreq: 250, endFreqAt: 1.1 },
    });
  }

  /** Deep earth-shaking sub-bass T-Rex footfall thud scaled by player proximity. */
  public playTrexFootstep(distance: number): void {
    if (!this.ctx) return;
    const prox = Math.max(0, 1 - distance / 85);
    if (prox <= 0.03) return;
    const gain = prox * prox;
    const now = this.ctx.currentTime;

    this.playTone({
      type: 'sine',
      freq: 66,
      endFreq: 24,
      endFreqAt: 0.22,
      startTime: now,
      attack: 0.01,
      peakGain: 0.42 * gain,
      duration: 0.25,
    });
    this.playNoiseBurst({
      startTime: now,
      duration: 0.11,
      peakGain: 0.14 * gain,
      filter: { type: 'lowpass', freq: 180 },
    });
  }

  /** Heavy snapping jaw crunch + low snarl when the T-Rex bites player or car. */
  public playTrexBite(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.16,
      peakGain: 0.36,
      filter: { type: 'bandpass', freq: 920, q: 1.4 },
    });
    this.playTone({
      type: 'sawtooth',
      freq: 138,
      endFreq: 52,
      endFreqAt: 0.32,
      startTime: now,
      attack: 0.015,
      peakGain: 0.28,
      duration: 0.35,
      filter: { type: 'lowpass', freq: 480 },
    });
  }

  /** Crisp double ratchet wrench click while repairing a damaged engine at the hood. */
  public playHoodWrench(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [1220, 1520];
    for (let i = 0; i < freqs.length; i++) {
      this.playTone({
        type: 'square',
        freq: freqs[i],
        endFreq: freqs[i] * 0.52,
        endFreqAt: 0.05,
        startTime: now + i * 0.11,
        attack: 0.005,
        peakGain: 0.12,
        duration: 0.06,
        filter: { type: 'highpass', freq: 720 },
      });
    }
  }

  private scheduleBudgieChirp(ctx: AudioContext, dest: GainNode, now: number): void {
    const baseFreq = 2600 + Math.random() * 1100;
    const notes = Math.random() > 0.45 ? 2 : 3;
    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(
        baseFreq * (1.28 + Math.random() * 0.2),
        t + 0.035
      );
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.88, t + 0.07);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.085, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

      osc.connect(env);
      env.connect(dest);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  private setupMusicBus(ctx: AudioContext, master: GainNode): void {
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    gain.connect(master);
    this.musicGain = gain;
  }

  private getRadioStepDuration(): number {
    if (this.radioChannel === 'funk') return 60 / (114 * 4);
    if (this.radioChannel === 'nightdrive') return 60 / (84 * 4);
    if (this.radioChannel === 'talk') return 60 / (88 * 4);
    return 60 / (96 * 4); // Synthwave FM (96 BPM)
  }

  private scheduleSynthStep(time: number, step: number): void {
    if (!this.ctx || !this.musicGain || !this.musicEnabled) return;

    const bar = Math.floor(step / 16) % 4;
    const beatInBar = step % 16;

    if (this.radioChannel === 'funk') {
      // Miami Funk 92.8 (114 BPM): Slap octave bass, syncopated 80s clav/brass stabs, disco-funk drums
      const funkRoots = [65.41, 73.42, 82.41, 77.78]; // C2, D2, E2, Eb2
      const root = funkRoots[bar];
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6 || beatInBar === 8 || beatInBar === 10 || beatInBar === 14) {
        const slapOctave = beatInBar === 6 || beatInBar === 14 ? 2.0 : 1.0;
        this.playTone({
          type: 'sawtooth',
          freq: root * slapOctave,
          startTime: time,
          attack: 0.005,
          peakGain: 0.25,
          duration: 0.13,
          dest: this.musicGain,
          filter: { type: 'lowpass', freq: 1150, endFreq: 260, endFreqAt: 0.12, q: 2.8 },
        });
      }
      // Punchy 80s funk kick + snappy snare + 16th hi-hats
      if (beatInBar === 0 || beatInBar === 6 || beatInBar === 8 || beatInBar === 10) {
        this.playTone({
          type: 'sine',
          freq: 142,
          endFreq: 42,
          endFreqAt: 0.09,
          startTime: time,
          attack: 0.003,
          peakGain: 0.34,
          duration: 0.12,
          dest: this.musicGain,
        });
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playNoiseBurst({
          startTime: time,
          duration: 0.11,
          attack: 0.003,
          peakGain: 0.16,
          dest: this.musicGain,
          filter: { type: 'bandpass', freq: 1850, q: 1.4 },
        });
      }
      if (beatInBar % 2 === 0) {
        this.playNoiseBurst({
          startTime: time,
          duration: beatInBar % 4 === 2 ? 0.065 : 0.032,
          attack: 0.002,
          peakGain: beatInBar % 4 === 2 ? 0.075 : 0.04,
          dest: this.musicGain,
          filter: { type: 'highpass', freq: 6800 },
        });
      }
      // Syncopated 80s synth-brass / clavinet stabs
      if (beatInBar === 2 || beatInBar === 7 || beatInBar === 11 || beatInBar === 15) {
        const funkChords = [
          [261.63, 311.13, 392.0], // Cm7
          [293.66, 349.23, 440.0], // Dm7
          [329.63, 392.0, 493.88], // Em7
          [311.13, 392.0, 466.16], // EbMaj7
        ];
        const ch = funkChords[bar];
        for (let i = 0; i < ch.length; i++) {
          this.playTone({
            type: 'triangle',
            freq: ch[i],
            startTime: time,
            attack: 0.006,
            peakGain: 0.075,
            duration: 0.14,
            dest: this.musicGain,
          });
        }
      }
      return;
    }

    if (this.radioChannel === 'nightdrive') {
      // Night Drive 104.2 (84 BPM): Dark, moody Kavinsky / Miami Vice midnight cruiser
      const darkRoots = [49.0, 49.0, 38.89, 43.65]; // G1, G1, Eb1, F1
      const leadNotes = [
        [392.0, 466.16, 587.33, 466.16],
        [392.0, 349.23, 311.13, 293.66],
        [311.13, 392.0, 466.16, 392.0],
        [349.23, 440.0, 523.25, 440.0],
      ];
      // Deep hypnotic 8th-note sub pulse
      if (beatInBar % 2 === 0) {
        this.playTone({
          type: 'sawtooth',
          freq: darkRoots[bar],
          startTime: time,
          attack: 0.012,
          peakGain: 0.26,
          duration: 0.24,
          dest: this.musicGain,
          filter: { type: 'lowpass', freq: 260, endFreq: 110, endFreqAt: 0.22, q: 2.2 },
        });
      }
      // Deep midnight kick + gated rimshot
      if (beatInBar === 0 || beatInBar === 8) {
        this.playTone({
          type: 'sine',
          freq: 112,
          endFreq: 36,
          endFreqAt: 0.13,
          startTime: time,
          attack: 0.004,
          peakGain: 0.34,
          duration: 0.18,
          dest: this.musicGain,
        });
      }
      if (beatInBar === 4 || beatInBar === 12) {
        this.playNoiseBurst({
          startTime: time,
          duration: 0.19,
          attack: 0.005,
          peakGain: 0.14,
          dest: this.musicGain,
          filter: { type: 'bandpass', freq: 1150, endFreq: 680, endFreqAt: 0.18, q: 1.5 },
        });
      }
      // Haunting slow lead melody
      if (beatInBar % 4 === 0) {
        const note = leadNotes[bar][(beatInBar / 4) % 4];
        this.playTone({
          type: 'sawtooth',
          freq: note,
          detune: 5,
          startTime: time,
          attack: 0.06,
          peakGain: 0.072,
          holdUntil: 0.35,
          holdGain: 0.055,
          linearHold: true,
          duration: 0.62,
          dest: this.musicGain,
          filter: { type: 'lowpass', freq: 980, endFreq: 420, endFreqAt: 0.58 },
        });
      }
      // Dark atmospheric pad on bar downbeat
      if (beatInBar === 0) {
        const padFreqs = [darkRoots[bar] * 2, darkRoots[bar] * 3, darkRoots[bar] * 3.56];
        for (let i = 0; i < padFreqs.length; i++) {
          this.playTone({
            type: 'triangle',
            freq: padFreqs[i],
            detune: (i - 1) * 9,
            startTime: time,
            attack: 0.55,
            peakGain: 0.058,
            holdUntil: 2.1,
            holdGain: 0.045,
            linearHold: true,
            duration: 2.8,
            dest: this.musicGain,
            filter: { type: 'lowpass', freq: 520 },
          });
        }
      }
      return;
    }

    if (this.radioChannel === 'talk') {
      // PCN-86 Talkradio 101.6: Subtle smooth 80s newsroom / late-night studio underscore bed
      if (beatInBar === 0) {
        const studioChords = [
          [174.61, 220.0, 261.63, 329.63], // Fmaj7
          [146.83, 174.61, 220.0, 261.63], // Dm7
          [196.0, 246.94, 293.66, 349.23], // G7
          [130.81, 164.81, 196.0, 246.94], // Cmaj7
        ];
        const ch = studioChords[bar];
        for (let i = 0; i < ch.length; i++) {
          this.playTone({
            type: 'sine',
            freq: ch[i],
            startTime: time,
            attack: 0.25,
            peakGain: 0.042,
            holdUntil: 1.5,
            holdGain: 0.03,
            linearHold: true,
            duration: 2.4,
            dest: this.musicGain,
          });
        }
      }
      return;
    }

    // Default: Synthwave FM 86.4 (96 BPM) — Dreamy 80s Miami Outrun progression
    const bassRoots = [55.0, 43.65, 65.41, 49.0]; // A1, F1, C2, G1
    const arpChords = [
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 392.0],  // G
    ];

    // Warm rolling 8th-note analog bass + soft glass-bell 80s arpeggio
    if (beatInBar % 2 === 0) {
      this.playTone({
        type: 'sawtooth',
        freq: bassRoots[bar],
        startTime: time,
        attack: 0.015,
        peakGain: 0.24,
        duration: 0.26,
        dest: this.musicGain,
        filter: { type: 'lowpass', freq: 340, endFreq: 140, endFreqAt: 0.24 },
      });

      const notes = arpChords[bar];
      const freq = notes[(beatInBar / 2) % notes.length];
      this.playTone({
        type: 'triangle',
        freq,
        startTime: time,
        attack: 0.02,
        peakGain: 0.085,
        duration: 0.42,
        dest: this.musicGain,
      });
    }

    // Lush warm synth pad at the start of every bar
    if (beatInBar === 0) {
      const chord = arpChords[bar];
      for (let i = 0; i < 3; i++) {
        this.playTone({
          type: 'sawtooth',
          freq: chord[i] * 0.5,
          detune: (i - 1) * 7,
          startTime: time,
          attack: 0.45,
          peakGain: 0.055,
          holdUntil: 1.85,
          holdGain: 0.045,
          linearHold: true,
          duration: 2.55,
          dest: this.musicGain,
          filter: { type: 'lowpass', freq: 620 },
        });
      }
    }
  }

  public playSpaceElevatorHum(durationSec = 6.5): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + durationSec * 0.65);
    osc.frequency.exponentialRampToValueAtTime(64, now + durationSec);
    sub.frequency.setValueAtTime(34, now);
    sub.frequency.exponentialRampToValueAtTime(72, now + durationSec * 0.6);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(840, now + durationSec * 0.6);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.6);
    gain.gain.setValueAtTime(0.16, now + Math.max(0.7, durationSec - 0.8));
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    sub.start(now);
    osc.stop(now + durationSec + 0.05);
    sub.stop(now + durationSec + 0.05);
  }

  public playAirlockHiss(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dur = 2.8;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.7;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(2200, now);
    band.frequency.exponentialRampToValueAtTime(420, now + dur);
    band.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(band);
    band.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  /** Short pressurized cold-gas nitrogen puff for EVA micro-thrusters (RCS). */
  public playEvaThrusterPuff(strength = 0.7): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dur = 0.16;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2800, now);
    hp.frequency.exponentialRampToValueAtTime(1400, now + dur);
    hp.Q.value = 1.2;

    const amp = 0.055 + Math.min(1, Math.max(0, strength)) * 0.065;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Muted suit-conducted metallic thump when pushing off a station hull or bulkhead in Zero-G. */
  public playEvaPushOff(strength = 0.8): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    const amp = 0.09 + Math.min(1, Math.max(0, strength)) * 0.12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playAirlockWarning(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.22;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, t0);
      osc.frequency.setValueAtTime(440, t0 + 0.09);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.12, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    }
  }

  public update(
    playerX: number,
    engine: { active: boolean; speedRatio: number; throttle: number },
    paused: boolean,
    siren?: { intensity: number; urgency: number },
    playerZ?: number,
    era: TimeEra = '1986',
    clubAudio?: ClubAudioHint
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.lastPlayerX = playerX;
    if (playerZ !== undefined) this.lastPlayerZ = playerZ;

    this.masterGain.gain.setTargetAtTime(paused ? 0.0 : 0.65, now, 0.1);
    if (paused) return;

    const inCretaceous = era === 'cretaceous';
    const inBackrooms = era === 'backrooms';
    const notInCity = era !== '1986';
    const eraChanged = inCretaceous !== this.wasInCretaceous || inBackrooms !== this.wasInBackrooms;
    this.wasInCretaceous = inCretaceous;
    if (inBackrooms !== this.wasInBackrooms) {
      this.wasInBackrooms = inBackrooms;
      this.syncMusicGainTarget();
    }

    if (this.backroomsGain) {
      this.backroomsGain.gain.setTargetAtTime(inBackrooms ? 0.3 : 0.0, now, 0.28);
    }

    if (this.prehistoricGain) {
      this.prehistoricGain.gain.setTargetAtTime(inCretaceous ? 0.55 : 0.0, now, 0.08);
      if (inCretaceous) {
        if (now >= this.nextDinoCallTime) {
          if (this.nextDinoCallTime > 0) {
            this.scheduleDistantDinoCall(now);
          }
          this.nextDinoCallTime = now + 5.5 + Math.random() * 6.5;
        }
        if (now >= this.nextPrehistoricInsectTime) {
          const jungle = playerZ !== undefined ? getJungleWeight(playerX, playerZ) : 0;
          if (this.nextPrehistoricInsectTime > 0) {
            this.schedulePrehistoricCicadaOrBird(now, jungle);
          }
          this.nextPrehistoricInsectTime = now + (1.6 - jungle * 0.7) + Math.random() * 2.2;
        }
      }
    }

    // Proximity-based NY Pet Shop 3D soundscape (hum + aquarium bubbles + budgie chirps)
    if (this.petShopGain && playerZ !== undefined) {
      if (notInCity) {
        if (eraChanged) {
          this.petShopGain.gain.cancelScheduledValues(now);
          this.petShopGain.gain.setValueAtTime(0.0, now);
        } else {
          this.petShopGain.gain.setTargetAtTime(0.0, now, 0.04);
        }
      } else {
        const dx = Math.max(0, 71.0 - playerX, playerX - 86.2);
        const dz = Math.max(0, 16.0 - playerZ, playerZ - 20.6);
        const dist = Math.hypot(dx, dz);
        const petProx = Math.max(0, 1 - dist / 6.5);
        this.petShopGain.gain.setTargetAtTime(petProx * 0.72, now, 0.18);
        if (petProx > 0.25 && now >= this.nextBirdChirpTime) {
          this.scheduleBudgieChirp(this.ctx, this.petShopGain, now);
          this.nextBirdChirpTime = now + 0.85 + Math.random() * 1.55;
        }
      }
    }

    // Distance-dependent ocean surf volume (strictly muted in Cretaceous & Backrooms!)
    if (this.oceanGain) {
      if (notInCity) {
        if (eraChanged) {
          this.oceanGain.gain.cancelScheduledValues(now);
          this.oceanGain.gain.setValueAtTime(0.0, now);
        } else {
          this.oceanGain.gain.setTargetAtTime(0.0, now, 0.04);
        }
      } else {
        const distToWater = Math.max(0, WATERLINE_X - playerX);
        const proximity = Math.max(0, 1 - distToWater / 165);
        const surfVol = proximity * proximity * 0.34;
        this.oceanGain.gain.setTargetAtTime(surfVol, now, 0.12);
      }
    }

    // Procedural PCPD police siren (Wail at 1-2 stars, faster Yelp at 3-5 stars)
    if (this.sirenGain && this.sirenLfo && this.sirenFilter) {
      const intensity = !notInCity && siren ? Math.max(0, Math.min(1, siren.intensity)) : 0;
      const urgency = !notInCity && siren ? Math.max(0, Math.min(1, siren.urgency)) : 0;
      const targetVol = intensity > 0.01 ? 0.02 + intensity * 0.075 : 0.0;
      this.sirenGain.gain.setTargetAtTime(targetVol, now, 0.18);
      this.sirenLfo.frequency.setTargetAtTime(0.24 + urgency * 0.38, now, 0.2);
      this.sirenFilter.frequency.setTargetAtTime(880 + intensity * 720, now, 0.2);
    }

    // Vehicle engine sound
    if (this.engineOsc1 && this.engineOsc2 && this.engineFilter && this.engineGain) {
      if (engine.active) {
        const baseFreq = 52 + engine.speedRatio * 128;
        this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
        this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(220 + engine.speedRatio * 780, now, 0.08);
        this.engineGain.gain.setTargetAtTime(0.09 + engine.speedRatio * 0.07, now, 0.08);
      } else {
        this.engineGain.gain.setTargetAtTime(0.0, now, 0.1);
      }
    }

    // Lookahead multi-channel 80s car radio step scheduler (only active inside a vehicle)
    if (this.radioVehicleActive && this.musicEnabled) {
      const stepDuration = this.getRadioStepDuration();
      if (this.nextNoteTime < now - 0.5) {
        this.nextNoteTime = now + 0.05;
      }
      while (this.nextNoteTime < now + 0.16) {
        this.scheduleSynthStep(this.nextNoteTime, this.stepIndex);
        this.nextNoteTime += stepDuration;
        this.stepIndex++;
      }
    } else {
      this.nextNoteTime = now + 0.05;
    }

    // Zone-based Club Eclipse audio occlusion & 126 BPM procedural beat scheduler
    if (this.clubMusicGain && this.clubMusicFilter && this.clubCrowdGain) {
      const clubActive = !notInCity && clubAudio && (clubAudio.zone !== 'outside' || clubAudio.exteriorWeight > 0.01);
      const shouldDuckOpenWorld = Boolean(
        !notInCity && clubAudio && (clubAudio.zone !== 'outside' || clubAudio.exteriorWeight > 0.35)
      );
      if (shouldDuckOpenWorld !== this.clubDuckedOpenWorld) {
        this.clubDuckedOpenWorld = shouldDuckOpenWorld;
        this.syncMusicGainTarget();
      }

      if (clubActive && clubAudio) {
        let targetGain = 0;
        let targetFreq = 200;
        let targetCrowd = 0;
        if (clubAudio.zone === 'main') {
          targetGain = 0.62 + clubAudio.subBoost * 0.16;
          targetFreq = 16000;
          targetCrowd = 0.095;
        } else if (clubAudio.zone === 'muffled') {
          targetGain = 0.36;
          targetFreq = 680;
          targetCrowd = 0.035;
        } else {
          targetGain = clubAudio.exteriorWeight * 0.38;
          targetFreq = 165 + clubAudio.exteriorWeight * 95;
          targetCrowd = clubAudio.exteriorWeight * 0.02;
        }
        this.clubMusicGain.gain.setTargetAtTime(targetGain, now, 0.16);
        this.clubMusicFilter.frequency.setTargetAtTime(targetFreq, now, 0.16);
        this.clubCrowdGain.gain.setTargetAtTime(targetCrowd, now, 0.18);

        // Dynamic BPM 16th-note step duration based on active DJ Club Style
        const activeBpm = CLUB_STYLES[clubAudio.style]?.bpm ?? 126;
        const clubStepDur = 60 / (activeBpm * 4);
        if (this.nextClubStepTime < now - 0.5) {
          this.nextClubStepTime = now + 0.04;
        }
        while (this.nextClubStepTime < now + 0.15) {
          this.scheduleClubBeatStep(this.nextClubStepTime, this.clubStepIndex, clubAudio.style);
          this.nextClubStepTime += clubStepDur;
          this.clubStepIndex++;
        }
      } else {
        this.clubMusicGain.gain.setTargetAtTime(0.0, now, 0.15);
        this.clubCrowdGain.gain.setTargetAtTime(0.0, now, 0.15);
      }
    }
  }

  /** Smoothly updates Miami tropical rain audio ambience (muffled inside vehicles/clubs). */
  public updateRainAudio(rainIntensity: number, inVehicle: boolean, muted: boolean): void {
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.ctx.currentTime;
    const clamped = muted ? 0 : Math.max(0, Math.min(1, rainIntensity));
    const targetGain = clamped > 0.01 ? clamped * (inVehicle ? 0.085 : 0.155) : 0.0;
    const targetFreq = inVehicle ? 680 : 1650;
    this.rainGain.gain.setTargetAtTime(targetGain, now, 0.22);
    this.rainFilter.frequency.setTargetAtTime(targetFreq, now, 0.22);
  }

  /** Soft physical thud when a thrown prop bounces off the ground or a wall. */
  public playPropImpact(impactSpeed: number, heavy: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const norm = Math.max(0.15, Math.min(1, (impactSpeed - 1.0) / 10));
    this.playTone({
      type: 'sine',
      freq: heavy ? 115 : 220,
      endFreq: heavy ? 42 : 85,
      endFreqAt: heavy ? 0.095 : 0.06,
      startTime: now,
      attack: 0.004,
      peakGain: (heavy ? 0.22 : 0.14) * norm,
      duration: heavy ? 0.11 : 0.075,
    });
    this.playNoiseBurst({
      startTime: now,
      duration: heavy ? 0.07 : 0.045,
      peakGain: (heavy ? 0.13 : 0.09) * norm,
      filter: { type: 'bandpass', freq: heavy ? 520 : 1280, q: 1.2 },
    });
  }

  /** Crisp glass bottle shatter SFX for destructible bar/VIP bottles. */
  public playGlassBreak(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.22,
      attack: 0.004,
      peakGain: 0.26,
      filter: { type: 'highpass', freq: 3600 },
    });
    const pings = [2900, 4150, 5400];
    for (let i = 0; i < pings.length; i++) {
      this.playTone({
        type: 'sine',
        freq: pings[i],
        startTime: now + i * 0.025,
        attack: 0.003,
        peakGain: 0.08,
        duration: 0.14,
      });
    }
  }

  /** Refreshing cocktail clink & sip SFX at the Club Eclipse bar. */
  public playDrinkSip(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'sine',
      freq: 2150,
      startTime: now,
      attack: 0.005,
      peakGain: 0.12,
      duration: 0.18,
    });
    this.playTone({
      type: 'sine',
      freq: 2680,
      startTime: now + 0.06,
      attack: 0.005,
      peakGain: 0.1,
      duration: 0.16,
    });
  }

  /** Authentic VIP champagne cork pop + effervescent fizz + golden celebration chime. */
  public playChampagnePop(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Hollow cork pop transient
    this.playTone({
      type: 'sine',
      freq: 520,
      endFreq: 140,
      endFreqAt: 0.055,
      startTime: now,
      attack: 0.002,
      peakGain: 0.42,
      duration: 0.075,
    });
    // Effervescent champagne fizz burst
    this.playNoiseBurst({
      startTime: now + 0.03,
      duration: 0.55,
      attack: 0.015,
      peakGain: 0.18,
      filter: { type: 'highpass', freq: 4400 },
    });
    // Celebratory golden triad sparkle
    const notes = [587.33, 880.0, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: 'triangle',
        freq: notes[i],
        startTime: now + 0.09 + i * 0.065,
        attack: 0.008,
        peakGain: 0.12,
        duration: 0.36,
      });
    }
  }

  /** Crisp 1980s cash-register chime for shop purchases and cash pickups. */
  public playCashRegister(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [1046.5, 1318.5, 1567.98]; // C6 -> E6 -> G6
    for (let idx = 0; idx < notes.length; idx++) {
      this.playTone({
        type: 'triangle',
        freq: notes[idx],
        startTime: now + idx * 0.055,
        peakGain: 0.14,
        duration: 0.22,
      });
    }
  }

  /** Subtle dry metallic click when firing with 0 ammo. */
  public playEmptyClick(): void {
    if (!this.ctx) return;
    this.playTone({
      type: 'square',
      freq: 920,
      endFreq: 320,
      endFreqAt: 0.03,
      startTime: this.ctx.currentTime,
      peakGain: 0.08,
      duration: 0.035,
    });
  }

  /** Procedural Web Audio gunshot / melee bat whoosh SFX per weapon type. */
  public playWeaponFire(weaponId: string): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (weaponId === 'bat') {
      this.playTone({
        type: 'sine',
        freq: 280,
        endFreq: 85,
        endFreqAt: 0.14,
        startTime: now,
        peakGain: 0.16,
        duration: 0.15,
      });
      return;
    }

    const duration =
      weaponId === 'shotgun' ? 0.26 : weaponId === 'rifle' ? 0.17 : weaponId === 'smg' ? 0.09 : 0.13;
    const filterFreq =
      weaponId === 'shotgun' ? 520 : weaponId === 'rifle' ? 1100 : weaponId === 'smg' ? 1450 : 950;
    const vol = weaponId === 'shotgun' ? 0.34 : weaponId === 'rifle' ? 0.26 : 0.2;

    this.playNoiseBurst({
      startTime: now,
      duration,
      peakGain: vol,
      filter: { type: 'bandpass', freq: filterFreq, q: 0.8 },
    });

    this.playTone({
      type: 'triangle',
      freq: weaponId === 'shotgun' ? 135 : 175,
      endFreq: 38,
      endFreqAt: 0.1,
      startTime: now,
      peakGain: vol * 0.75,
      duration: 0.11,
    });
  }

  /** Crisp leather/nylon draw or stow sound for VR body holsters. */
  public playHolsterSnap(draw: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.08,
      attack: 0.008,
      peakGain: 0.12,
      filter: {
        type: 'bandpass',
        freq: draw ? 1200 : 850,
        endFreq: draw ? 2100 : 520,
        endFreqAt: 0.07,
        q: 1.4,
      },
    });
    this.playTone({
      type: 'triangle',
      freq: draw ? 520 : 390,
      endFreq: draw ? 760 : 240,
      endFreqAt: 0.045,
      startTime: now + 0.015,
      peakGain: 0.09,
      duration: 0.055,
    });
  }

  /** Metallic magazine click-in or belt pouch grab sound for VR physical reloading. */
  public playMagReload(stage: 'grab' | 'insert'): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (stage === 'grab') {
      this.playTone({
        type: 'triangle',
        freq: 440,
        endFreq: 680,
        endFreqAt: 0.04,
        startTime: now,
        peakGain: 0.08,
        duration: 0.045,
      });
      return;
    }
    // Two-stage metallic clack + bolt click
    this.playTone({
      type: 'square',
      freq: 780,
      endFreq: 320,
      endFreqAt: 0.035,
      startTime: now,
      peakGain: 0.11,
      duration: 0.04,
    });
    this.playNoiseBurst({
      startTime: now + 0.045,
      duration: 0.065,
      attack: 0.004,
      peakGain: 0.16,
      filter: { type: 'bandpass', freq: 2400, q: 1.8 },
    });
    this.playTone({
      type: 'triangle',
      freq: 1120,
      endFreq: 620,
      endFreqAt: 0.05,
      startTime: now + 0.05,
      peakGain: 0.1,
      duration: 0.055,
    });
  }

  /** Mechanical shotgun pump-action rack sound (back = CHK, forward = CHAK). */
  public playShotgunPump(forward: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.085,
      attack: 0.005,
      peakGain: 0.2,
      filter: {
        type: 'bandpass',
        freq: forward ? 1850 : 1350,
        endFreq: forward ? 2600 : 980,
        endFreqAt: 0.075,
        q: 1.5,
      },
    });
    this.playTone({
      type: 'sawtooth',
      freq: forward ? 640 : 480,
      endFreq: forward ? 980 : 320,
      endFreqAt: 0.055,
      startTime: now + 0.01,
      peakGain: 0.09,
      duration: 0.065,
    });
  }

  /** Physical punch, open-hand shove, or baseball-bat melee impact SFX. */
  public playMeleeHit(isBat: boolean, isShove: boolean, intensity = 0.8): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const gain = Math.max(0.25, Math.min(1.0, intensity));
    if (isBat) {
      this.playTone({
        type: 'triangle',
        freq: 520,
        endFreq: 185,
        endFreqAt: 0.09,
        startTime: now,
        peakGain: 0.26 * gain,
        duration: 0.13,
      });
      this.playNoiseBurst({
        startTime: now,
        duration: 0.1,
        peakGain: 0.22 * gain,
        filter: { type: 'bandpass', freq: 1400, q: 1.2 },
      });
      return;
    }
    this.playTone({
      type: 'sine',
      freq: isShove ? 120 : 165,
      endFreq: 42,
      endFreqAt: 0.09,
      startTime: now,
      peakGain: (isShove ? 0.24 : 0.32) * gain,
      duration: 0.12,
    });
    this.playNoiseBurst({
      startTime: now,
      duration: isShove ? 0.09 : 0.07,
      peakGain: (isShove ? 0.15 : 0.22) * gain,
      filter: { type: 'lowpass', freq: isShove ? 650 : 1050, q: 0.9 },
    });
  }

  private setupPoliceSiren(ctx: AudioContext, dest: AudioNode): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 920;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.26;

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 340;
    lfo.connect(lfoDepth);
    lfoDepth.connect(osc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start();
    lfo.start();

    this.sirenLfo = lfo;
    this.sirenFilter = filter;
    this.sirenGain = gain;
  }

  /** Crisp 1980s police radio squelch + dispatch alert tone when wanted level increases. */
  public playPoliceRadioAlert(level: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.playNoiseBurst({
      startTime: now,
      duration: 0.09,
      peakGain: 0.09,
      filter: { type: 'bandpass', freq: 2100, q: 2.2 },
    });

    const baseFreq = 740 + Math.min(4, Math.max(0, level - 1)) * 70;
    const freqs = [baseFreq, baseFreq * 1.25];
    for (let idx = 0; idx < freqs.length; idx++) {
      this.playTone({
        type: 'square',
        freq: freqs[idx],
        startTime: now + 0.06 + idx * 0.11,
        attack: 0.012,
        peakGain: 0.11,
        duration: 0.16,
        filter: { type: 'lowpass', freq: 2400 },
      });
    }
  }

  /** Relieving 80s synth triad when the player successfully evades the police. */
  public playWantedCleared(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25]; // A4 -> C#5 -> E5
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: 'triangle',
        freq: notes[i],
        startTime: now + i * 0.075,
        attack: 0.015,
        peakGain: 0.12,
        duration: 0.42,
      });
    }
  }

  /** Dramatic 1980s low synth brass sting when arrested or incapacitated. */
  public playArrestedSting(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [220, 196, 146.83]; // A3 -> G3 -> D3
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: 'sawtooth',
        freq: notes[i],
        startTime: now + i * 0.18,
        attack: 0.025,
        peakGain: 0.18,
        duration: 0.6,
        filter: { type: 'lowpass', freq: 920, endFreq: 240, endFreqAt: 0.55 },
      });
    }
  }

  /** Procedural metallic rolling garage shutter rumble (Pay 'n' Spray Rolltor). */
  public playGarageDoor(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = GARAGE_DOOR_DURATION_SEC;

    this.playNoiseBurst({
      startTime: now,
      duration: dur,
      attack: 0.08,
      peakGain: 0.24,
      holdUntil: dur - 0.14,
      holdGain: 0.2,
      buffer: this.getGarageRattleBuffer(this.ctx),
      randomOffset: false,
      filter: { type: 'bandpass', freq: 240, endFreq: 160, linearRamp: true, q: 2.4 },
    });

    this.playTone({
      type: 'triangle',
      freq: 185,
      endFreq: 68,
      endFreqAt: 0.12,
      startTime: now + dur - 0.08,
      attack: 0.02,
      peakGain: 0.22,
      duration: 0.14,
    });
  }

  /**
   * Procedural Pay 'n' Spray workshop sequence SFX:
   * - Metallic wrench / impact-ratchet bursts
   * - Pressurized aerosol paint-gun hiss sweeps
   */
  public playPayNSprayService(durationSec = 2.4): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const wrenchTimes = [0.12, 0.24, 0.36, 0.56, 0.68, 0.8];
    for (let i = 0; i < wrenchTimes.length; i++) {
      if (wrenchTimes[i] > durationSec - 0.3) break;
      const baseF = i % 2 === 0 ? 1180 : 1480;
      this.playTone({
        type: 'square',
        freq: baseF,
        endFreq: baseF * 0.52,
        endFreqAt: 0.055,
        startTime: now + wrenchTimes[i],
        attack: 0.006,
        peakGain: 0.11,
        duration: 0.065,
        filter: { type: 'highpass', freq: 720 },
      });
    }

    const sprayBursts: Array<[number, number]> = [
      [0.45, Math.min(0.75, durationSec * 0.32)],
      [Math.min(1.3, durationSec * 0.54), Math.min(0.85, durationSec * 0.36)],
    ];
    for (const [offset, burstDur] of sprayBursts) {
      this.playNoiseBurst({
        startTime: now + offset,
        duration: burstDur,
        attack: 0.06,
        peakGain: 0.17,
        holdUntil: Math.max(0.07, burstDur - 0.1),
        holdGain: 0.15,
        filter: {
          type: 'bandpass',
          q: 1.6,
          freq: 3400,
          midFreq: 4800,
          midAt: burstDur * 0.5,
          endFreq: 3100,
          linearRamp: true,
        },
      });
    }
  }

  /** Procedural sizzling grill burst when taking a hot burger patty off the Bazooka griddle. */
  public playGrillSizzle(): void {
    if (!this.ctx) return;
    this.playNoiseBurst({
      startTime: this.ctx.currentTime,
      duration: 0.42,
      attack: 0.03,
      peakGain: 0.18,
      filter: { type: 'highpass', freq: 2800 },
    });
  }

  /** Soft tactile pop when placing a burger ingredient onto the assembly stack. */
  public playIngredientPlace(): void {
    if (!this.ctx) return;
    this.playTone({
      type: 'sine',
      freq: 340,
      endFreq: 520,
      endFreqAt: 0.055,
      startTime: this.ctx.currentTime,
      attack: 0.01,
      peakGain: 0.14,
      duration: 0.08,
    });
  }

  /** Classic diner counter service bell ("Ding!") when a Bazooka order arrives or is served. */
  public playOrderBell(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [1567.98, 3135.96]; // G6 + harmonic overtone
    for (let idx = 0; idx < freqs.length; idx++) {
      this.playTone({
        type: 'sine',
        freq: freqs[idx],
        startTime: now,
        attack: 0.008,
        peakGain: idx === 0 ? 0.16 : 0.06,
        duration: idx === 0 ? 0.72 : 0.35,
      });
    }
  }

  /** Classic chrome cruiser bicycle bell ("Ring-Ring!" double brass dome chime on [Shift]). */
  public playBikeBell(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const strikes = [0, 0.115];
    const partials: Array<[number, number, number]> = [
      [2489.02, 0.15, 0.58], // Eb7 fundamental dome ring
      [3729.31, 0.085, 0.42], // Bb7 bright fifth overtone
      [5274.04, 0.045, 0.24], // E8 metallic shimmer
    ];
    for (const offset of strikes) {
      this.playNoiseBurst({
        startTime: now + offset,
        duration: 0.024,
        peakGain: 0.08,
        filter: { type: 'bandpass', freq: 4800, q: 3.5 },
      });
      for (const [freq, gain, dur] of partials) {
        this.playTone({
          type: 'sine',
          freq,
          startTime: now + offset,
          attack: 0.003,
          peakGain: gain,
          duration: dur,
        });
      }
    }
  }

  /** Heavy hardened steel U-lock clank & rack rattle when tugging a locked boulevard bicycle. */
  public playBikeLockRattle(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const clanks = [0, 0.085, 0.18];
    const freqs = [880, 1140, 760];
    for (let i = 0; i < clanks.length; i++) {
      this.playNoiseBurst({
        startTime: now + clanks[i],
        duration: 0.05,
        peakGain: 0.12,
        filter: { type: 'bandpass', freq: 2400 + i * 350, q: 2.8 },
      });
      this.playTone({
        type: 'triangle',
        freq: freqs[i],
        endFreq: freqs[i] * 0.62,
        endFreqAt: 0.055,
        startTime: now + clanks[i],
        attack: 0.003,
        peakGain: 0.13,
        duration: 0.07,
      });
    }
  }

  /**
   * Authentic procedural Maritime Horn on [Shift]:
   * - 'cargo': Deep resonant 65 Hz + 82 Hz diaphone ship foghorn blast
   * - 'superyacht': Rich dual-trumpet luxury marine chord (146 Hz + 185 Hz)
   * - 'yacht' / 'sailboat': Crisp dual chrome air-horn (311 Hz + 392 Hz)
   */
  public playShipHorn(kind: VesselKind): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const freqs =
      kind === 'cargo'
        ? [65.41, 82.41]
        : kind === 'superyacht'
          ? [146.83, 185.0]
          : [311.13, 392.0];
    const dur = kind === 'cargo' ? 1.45 : kind === 'superyacht' ? 0.95 : 0.62;
    const lpFreq = kind === 'cargo' ? 380 : kind === 'superyacht' ? 760 : 1450;

    for (let i = 0; i < freqs.length; i++) {
      this.playTone({
        type: 'sawtooth',
        freq: freqs[i],
        detune: i === 1 ? 6 : -4,
        startTime: now,
        attack: kind === 'cargo' ? 0.09 : 0.035,
        peakGain: kind === 'cargo' ? 0.28 : 0.19,
        holdUntil: dur - 0.18,
        holdGain: kind === 'cargo' ? 0.25 : 0.16,
        duration: dur,
        filter: { type: 'lowpass', freq: lpFreq, q: 1.8 },
      });
    }
  }

  /**
   * Procedural gas fire-pit piezo igniter spark + warm flame whoosh (or valve shutoff hiss).
   */
  public playFirePitToggle(lit: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Piezo igniter / brass valve click
    this.playTone({
      type: 'triangle',
      freq: lit ? 2750 : 1420,
      endFreq: lit ? 1550 : 880,
      endFreqAt: 0.035,
      startTime: now,
      attack: 0.003,
      peakGain: 0.11,
      duration: 0.045,
    });

    if (lit) {
      // Second piezo spark + warm low-mid gas flare whoosh
      this.playTone({
        type: 'triangle',
        freq: 3100,
        endFreq: 1700,
        endFreqAt: 0.03,
        startTime: now + 0.055,
        attack: 0.003,
        peakGain: 0.1,
        duration: 0.04,
      });
      this.playNoiseBurst({
        startTime: now + 0.075,
        duration: 0.58,
        attack: 0.05,
        peakGain: 0.28,
        holdUntil: 0.22,
        holdGain: 0.16,
        filter: {
          type: 'bandpass',
          freq: 240,
          midFreq: 640,
          midAt: 0.16,
          endFreq: 280,
          endFreqAt: 0.54,
          q: 0.95,
        },
      });
    } else {
      // Soft gas shutoff hiss
      this.playNoiseBurst({
        startTime: now + 0.02,
        duration: 0.26,
        attack: 0.015,
        peakGain: 0.12,
        filter: {
          type: 'bandpass',
          freq: 1650,
          endFreq: 680,
          endFreqAt: 0.24,
          q: 1.6,
        },
      });
    }
  }

  /** Crisp procedural bite/crunch sound when eating snacks directly at the mouth in VR. */
  public playFoodBite(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.095;
      this.playNoiseBurst({
        startTime: t,
        duration: 0.075,
        attack: 0.004,
        peakGain: i === 0 ? 0.22 : 0.16,
        filter: {
          type: 'bandpass',
          freq: i === 0 ? 1850 : 1420,
          endFreq: 620,
          endFreqAt: 0.07,
          q: 1.9,
        },
      });
    }
  }

  /** Mechanical metallic detent click for the Cliffside Villa rotary combination safe dial. */
  public playSafeDialClick(isTarget = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'triangle',
      freq: isTarget ? 920 : 2180,
      endFreq: isTarget ? 340 : 1120,
      endFreqAt: isTarget ? 0.055 : 0.018,
      startTime: now,
      attack: 0.002,
      peakGain: isTarget ? 0.18 : 0.085,
      duration: isTarget ? 0.075 : 0.024,
    });
    if (isTarget) {
      this.playTone({
        type: 'sine',
        freq: 1380,
        endFreq: 1640,
        endFreqAt: 0.06,
        startTime: now + 0.025,
        attack: 0.004,
        peakGain: 0.11,
        duration: 0.08,
      });
    }
  }

  /** Heavy steel bolt slide & chime when unlocking the Cliffside Villa wall safe. */
  public playSafeUnlock(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.16,
      attack: 0.008,
      peakGain: 0.19,
      filter: {
        type: 'bandpass',
        freq: 520,
        endFreq: 1180,
        endFreqAt: 0.14,
        q: 2.4,
      },
    });
    this.playTone({
      type: 'triangle',
      freq: 260,
      endFreq: 140,
      endFreqAt: 0.11,
      startTime: now + 0.05,
      attack: 0.005,
      peakGain: 0.16,
      duration: 0.13,
    });
    this.playTone({
      type: 'sine',
      freq: 880,
      endFreq: 1320,
      endFreqAt: 0.18,
      startTime: now + 0.15,
      attack: 0.01,
      peakGain: 0.12,
      duration: 0.24,
    });
  }

  /** Soft filtered water splash/whoosh for VR arm-stroke swimming. */
  public playWaterStroke(strength = 0.6): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, strength));
    this.playNoiseBurst({
      startTime: now,
      duration: 0.26 + s * 0.12,
      attack: 0.025,
      peakGain: 0.09 + s * 0.13,
      holdUntil: 0.1,
      holdGain: 0.06 + s * 0.07,
      filter: {
        type: 'bandpass',
        freq: 380 + s * 220,
        midFreq: 860 + s * 320,
        midAt: 0.09,
        endFreq: 260,
        endFreqAt: 0.28,
        q: 1.15,
      },
    });
  }

  /** Warm, soft procedural cat purr rumble when stroking Mimi in the Pet Shop. */
  public playCatPurr(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Layered low-frequency purr harmonics (27 Hz + 54 Hz) with gentle breath swell
    this.playTone({
      type: 'triangle',
      freq: 27,
      endFreq: 25,
      endFreqAt: 0.42,
      startTime: now,
      attack: 0.07,
      peakGain: 0.11,
      holdUntil: 0.26,
      holdGain: 0.09,
      duration: 0.44,
      filter: { type: 'lowpass', freq: 180, q: 1.4 },
    });
    this.playTone({
      type: 'sawtooth',
      freq: 54,
      endFreq: 49,
      endFreqAt: 0.4,
      startTime: now + 0.015,
      attack: 0.08,
      peakGain: 0.045,
      duration: 0.4,
      filter: { type: 'bandpass', freq: 135, q: 2.2 },
    });
    this.playNoiseBurst({
      startTime: now + 0.02,
      duration: 0.34,
      attack: 0.08,
      peakGain: 0.026,
      filter: { type: 'bandpass', freq: 260, q: 1.8 },
    });
  }

  /** Playful procedural dog bark (single or excited double-woof) for fetch & greeting. */
  public playDogBark(doubleWoof = true): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const emitWoof = (offset: number, baseFreq: number, gain: number): void => {
      this.playTone({
        type: 'sawtooth',
        freq: baseFreq,
        endFreq: baseFreq * 0.56,
        endFreqAt: 0.11,
        startTime: now + offset,
        attack: 0.012,
        peakGain: gain,
        duration: 0.135,
        filter: {
          type: 'bandpass',
          freq: baseFreq * 2.1,
          endFreq: baseFreq * 1.15,
          endFreqAt: 0.11,
          q: 2.3,
        },
      });
      this.playNoiseBurst({
        startTime: now + offset,
        duration: 0.09,
        attack: 0.008,
        peakGain: gain * 0.45,
        filter: { type: 'bandpass', freq: 720, q: 1.6 },
      });
    };
    emitWoof(0, 390, 0.15);
    if (doubleWoof) {
      emitWoof(0.165, 435, 0.13);
    }
  }

  /** Soft happy yip / excited breath when petting Bello in the Pet Shop. */
  public playDogHappy(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'triangle',
      freq: 460,
      endFreq: 640,
      endFreqAt: 0.085,
      startTime: now,
      attack: 0.014,
      peakGain: 0.085,
      duration: 0.115,
      filter: { type: 'bandpass', freq: 880, q: 1.8 },
    });
  }

  /** Crisp 2400 Hz supermarket barcode scanner "Piep!" confirmation tone. */
  public playScannerBeep(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'sine',
      freq: 2420,
      startTime: now,
      attack: 0.004,
      peakGain: 0.16,
      holdUntil: 0.095,
      holdGain: 0.15,
      duration: 0.125,
    });
    this.playTone({
      type: 'triangle',
      freq: 4840,
      startTime: now,
      attack: 0.004,
      peakGain: 0.035,
      duration: 0.09,
    });
  }

  /** Crisp paper-bill rustle when pulling cash from the hip wallet in VR. */
  public playCashRustle(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.11,
      attack: 0.012,
      peakGain: 0.11,
      filter: {
        type: 'bandpass',
        freq: 2600,
        endFreq: 4200,
        endFreqAt: 0.09,
        q: 1.4,
      },
    });
  }

  /** Elastic rod-whip & line whoosh when casting at Palm Pier. */
  public playFishingCast(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst({
      startTime: now,
      duration: 0.24,
      attack: 0.02,
      peakGain: 0.16,
      filter: { type: 'bandpass', freq: 520, endFreq: 2100, endFreqAt: 0.19, q: 1.8 },
    });
    this.playTone({
      type: 'sine',
      freq: 260,
      endFreq: 560,
      endFreqAt: 0.16,
      startTime: now,
      attack: 0.01,
      peakGain: 0.07,
      duration: 0.18,
    });
  }

  /** Water plop & splash when bobber lands or fish thrashes. */
  public playFishingSplash(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'sine',
      freq: 240,
      endFreq: 520,
      endFreqAt: 0.09,
      startTime: now,
      attack: 0.005,
      peakGain: 0.14,
      duration: 0.11,
    });
    this.playNoiseBurst({
      startTime: now + 0.02,
      duration: 0.28,
      attack: 0.015,
      peakGain: 0.15,
      filter: { type: 'bandpass', freq: 1100, endFreq: 480, endFreqAt: 0.24, q: 0.9 },
    });
  }

  /** Urgent bite alert: crisp double-chime + water plunge splash. */
  public playFishingBite(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playFishingSplash();
    this.playTone({
      type: 'triangle',
      freq: 880,
      startTime: now,
      attack: 0.004,
      peakGain: 0.16,
      duration: 0.09,
    });
    this.playTone({
      type: 'triangle',
      freq: 1320,
      startTime: now + 0.085,
      attack: 0.004,
      peakGain: 0.18,
      duration: 0.13,
    });
  }

  /** Mechanical spinning-reel click while cranking a catch in. */
  public playFishingReelTick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'square',
      freq: 1450,
      endFreq: 920,
      endFreqAt: 0.025,
      startTime: now,
      attack: 0.002,
      peakGain: 0.055,
      duration: 0.032,
    });
  }

  /** Celebratory 80s synth arpeggio when landing a fish or rare Easter-Egg catch. */
  public playFishingCatch(rare = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = rare ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 554.37, 659.25, 880];
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: rare ? 'triangle' : 'sine',
        freq: notes[i],
        startTime: now + i * 0.068,
        attack: 0.006,
        peakGain: rare ? 0.15 : 0.12,
        duration: i === notes.length - 1 ? 0.34 : 0.12,
      });
    }
  }

  /** Sharp line-snap twang when tension stays maxed too long. */
  public playFishingSnap(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'sawtooth',
      freq: 980,
      endFreq: 180,
      endFreqAt: 0.14,
      startTime: now,
      attack: 0.003,
      peakGain: 0.16,
      duration: 0.16,
    });
    this.playNoiseBurst({
      startTime: now,
      duration: 0.09,
      attack: 0.003,
      peakGain: 0.14,
      filter: { type: 'highpass', freq: 1800, q: 1.0 },
    });
  }

  /**
   * Distant atmospheric emergency siren (ambulance Hi-Lo or distant police wail)
   * filtered through a lowpass for realistic city-block reverberation.
   */
  public playDistantEmergencySiren(kind: 'ambulance' | 'wail', distanceNorm = 0.65): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const gainScale = Math.max(0.035, (1 - Math.min(0.9, distanceNorm)) * 0.14);
    const cutoff = 720 + (1 - distanceNorm) * 950;

    if (kind === 'ambulance') {
      // Classic alternating two-tone rescue horn (Hi-Lo)
      const tones = [660, 495, 660, 495, 660, 495];
      for (let i = 0; i < tones.length; i++) {
        this.playTone({
          type: 'sawtooth',
          freq: tones[i],
          startTime: now + i * 0.42,
          attack: 0.04,
          peakGain: gainScale,
          holdUntil: 0.34,
          holdGain: gainScale * 0.9,
          duration: 0.41,
          filter: { type: 'lowpass', freq: cutoff, q: 1.1 },
        });
      }
    } else {
      // Long distant rising/falling wail
      this.playTone({
        type: 'triangle',
        freq: 520,
        endFreq: 960,
        endFreqAt: 1.35,
        startTime: now,
        attack: 0.18,
        peakGain: gainScale * 1.05,
        duration: 1.45,
        filter: { type: 'lowpass', freq: cutoff, q: 0.9 },
      });
      this.playTone({
        type: 'triangle',
        freq: 960,
        endFreq: 480,
        endFreqAt: 1.55,
        startTime: now + 1.38,
        attack: 0.06,
        peakGain: gainScale,
        duration: 1.65,
        filter: { type: 'lowpass', freq: cutoff * 0.85, q: 0.9 },
      });
    }
  }

  /** Low guttural zombie groan/snarl, attenuated by distance. */
  public playZombieGroan(distance: number, heavy = false): void {
    if (!this.ctx || !this.masterGain || distance > 34) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.04, 1 - distance / 34);
    const baseFreq = heavy ? 78 : 118 + Math.random() * 26;
    this.playTone({
      type: 'sawtooth',
      freq: baseFreq,
      endFreq: baseFreq * 0.68,
      endFreqAt: 0.48,
      startTime: now,
      attack: 0.06,
      peakGain: (heavy ? 0.18 : 0.12) * atten,
      duration: 0.56,
      filter: { type: 'bandpass', freq: heavy ? 260 : 420, q: 2.2 },
    });
    this.playNoiseBurst({
      startTime: now + 0.03,
      duration: 0.36,
      attack: 0.05,
      peakGain: 0.09 * atten,
      filter: { type: 'bandpass', freq: heavy ? 320 : 620, q: 1.6 },
    });
  }

  /** Piercing Screamer zombie shriek that alerts the surrounding horde. */
  public playZombieScream(distance: number): void {
    if (!this.ctx || !this.masterGain || distance > 85) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.08, 1 - distance / 85);
    this.playTone({
      type: 'sawtooth',
      freq: 620,
      endFreq: 1480,
      endFreqAt: 0.45,
      startTime: now,
      attack: 0.03,
      peakGain: 0.22 * atten,
      holdUntil: 0.72,
      holdGain: 0.16 * atten,
      duration: 1.05,
      filter: { type: 'bandpass', freq: 1350, endFreq: 2100, endFreqAt: 0.85, q: 2.6 },
    });
    this.playNoiseBurst({
      startTime: now + 0.02,
      duration: 0.88,
      attack: 0.04,
      peakGain: 0.14 * atten,
      filter: { type: 'highpass', freq: 1600, q: 1.1 },
    });
  }

  /** Acid spit hiss & splatter for Spitter zombies. */
  public playZombieAcidSpit(distance: number): void {
    if (!this.ctx || !this.masterGain || distance > 40) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.06, 1 - distance / 40);
    this.playNoiseBurst({
      startTime: now,
      duration: 0.28,
      attack: 0.015,
      peakGain: 0.16 * atten,
      filter: { type: 'bandpass', freq: 2400, endFreq: 860, endFreqAt: 0.26, q: 1.8 },
    });
  }

  /** Crisp impact / headshot confirmation when hitting a zombie. */
  public playZombieHit(headshot = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: headshot ? 'triangle' : 'sine',
      freq: headshot ? 940 : 185,
      endFreq: headshot ? 420 : 82,
      endFreqAt: headshot ? 0.08 : 0.07,
      startTime: now,
      attack: 0.003,
      peakGain: headshot ? 0.18 : 0.13,
      duration: 0.09,
    });
  }

  /** Emergency defense beacon / wave start horn. */
  public playDefenseHorn(victory = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [392, 523.25, 659.25] : [220, 196, 174.6];
    for (let i = 0; i < notes.length; i++) {
      this.playTone({
        type: 'sawtooth',
        freq: notes[i],
        startTime: now + i * 0.22,
        attack: 0.03,
        peakGain: 0.13,
        duration: 0.28,
        filter: { type: 'lowpass', freq: 950, q: 1.2 },
      });
    }
  }

  /** Panicked pedestrian scream when fleeing from an approaching zombie. */
  public playNpcPanicScream(distance: number, highVoice = false): void {
    if (!this.ctx || !this.masterGain || distance > 48) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.05, 1 - distance / 48);
    const startF = highVoice ? 760 + Math.random() * 140 : 440 + Math.random() * 90;
    const peakF = startF * 1.48;
    const endF = startF * 0.82;

    this.playTone({
      type: 'sawtooth',
      freq: startF,
      endFreq: peakF,
      endFreqAt: 0.18,
      startTime: now,
      attack: 0.03,
      peakGain: 0.14 * atten,
      duration: 0.24,
      filter: { type: 'bandpass', freq: highVoice ? 1650 : 1050, q: 2.8 },
    });
    this.playTone({
      type: 'sawtooth',
      freq: peakF,
      endFreq: endF,
      endFreqAt: 0.42,
      startTime: now + 0.19,
      attack: 0.02,
      peakGain: 0.12 * atten,
      duration: 0.46,
      filter: { type: 'bandpass', freq: highVoice ? 1450 : 920, q: 2.4 },
    });
  }
}
