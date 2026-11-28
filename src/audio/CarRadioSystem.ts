import type { AudioEngine, RadioChannelId } from './AudioEngine';
import { GermanSpeechSpeaker, type PreferredVoiceGender } from './germanSpeech';
import type { VoiceSubtitle } from './WorldVoiceSystem';

export interface RadioStationDef {
  readonly id: RadioChannelId;
  readonly name: string;
  readonly shortName: string;
  readonly frequency: string;
  readonly tagline: string;
}

export const RADIO_STATIONS: readonly RadioStationDef[] = [
  {
    id: 'synthwave',
    name: 'Synthwave FM',
    shortName: 'Synthwave FM',
    frequency: '86.4 MHz',
    tagline: 'Neon-Outrun & Miami Sunset Synth',
  },
  {
    id: 'funk',
    name: 'Miami Funk',
    shortName: 'Miami Funk',
    frequency: '92.8 MHz',
    tagline: '80s Slap-Bass, Disco & Ocean Drive Groove',
  },
  {
    id: 'nightdrive',
    name: 'Night Drive',
    shortName: 'Night Drive',
    frequency: '104.2 MHz',
    tagline: 'Midnight Cruiser & Dark Synth',
  },
  {
    id: 'talk',
    name: 'PCN-86 Talkradio',
    shortName: 'PCN-86 Talk',
    frequency: '101.6 MHz',
    tagline: 'Live-Nachrichten, Hörer-Hotline & Stadt-Talk',
  },
];

export type RadioDeedKind =
  | 'wanted_level'
  | 'car_theft'
  | 'space_flight'
  | 'time_jump'
  | 'weather_storm'
  | 'car_export'
  | 'paynspray'
  | 'zombie_phase_1'
  | 'zombie_phase_2'
  | 'zombie_phase_3'
  | 'zombie_phase_4'
  | 'zombie_defense_start'
  | 'zombie_defense_clear';

export interface RadioDeedEvent {
  readonly kind: RadioDeedKind;
  readonly detail?: string;
  readonly level?: number;
  readonly zoneName?: string;
}

export interface CarRadioUpdateContext {
  readonly paused: boolean;
  readonly in1986Era: boolean;
  readonly inRadioVehicle: boolean;
  readonly inClub: boolean;
  readonly inSafeSpaceTv: boolean;
  readonly kittSpeaking: boolean;
  readonly wantedLevel: number;
  readonly zoneName: string;
  readonly isNight: boolean;
  readonly isStorm: boolean;
}

interface PendingTalkLine {
  readonly speaker: string;
  readonly text: string;
  readonly gender: PreferredVoiceGender;
  readonly priority: number;
}

const GENERAL_TALK_LINES: ReadonlyArray<{
  speaker: string;
  gender: PreferredVoiceGender;
  text: string;
}> = [
  {
    speaker: 'PCN-86 · RICK STERLING',
    gender: 'male',
    text: 'Willkommen zurück bei PCN-86 Talkradio! Die Stromrechnung für den Ocean Drive hat diesen Monat wieder alle Rekorde gebrochen — aber hey, ohne Neon wäre Palm City einfach nicht dasselbe!',
  },
  {
    speaker: 'PCN-86 · SANDRA VEGA',
    gender: 'female',
    text: 'Kurzer Tipp aus der Redaktion: Bei Bazooka Burgers gibt es heute wieder die berüchtigten Napalm Wings 86. Unsere Praktikantin behauptet, danach könne man buchstäblich Feuer spucken!',
  },
  {
    speaker: 'PCN-86 · HÖRER-HOTLINE',
    gender: 'male',
    text: 'Hallo Studio, hier ist Dieter vom Palm Harbor! Steht da am Hafen eigentlich wirklich ein riesiger Weltraum-Aufzug, oder habe ich zu lange in der Sonne gelegen?',
  },
  {
    speaker: 'PCN-86 · SANDRA VEGA',
    gender: 'female',
    text: 'Nachtleben-Check: Im Club Eclipse im Süden der Stadt legt der DJ heute zwischen Synthwave, 80er-Disco und Acid-Techno auf. Parkplätze sind wie immer Mangelware.',
  },
  {
    speaker: 'PCN-86 · RICK STERLING',
    gender: 'male',
    text: 'Immobilien-Update: Das legendäre Hedera Hotel am Ocean Drive vermietet Zimmer 301 inklusive Privat-Tresor, während oben auf den Klippen die Cliffside Villa neue Nachbarn sucht.',
  },
  {
    speaker: 'PCN-86 · HÖRER-HOTLINE',
    gender: 'female',
    text: 'Ich wollte nur kurz sagen: Wer am Strand von Palm City seinen Sportwagen im Sand versenkt, sollte besser direkt bei Pay n Spray vorbeischauen — die stellen keine Fragen!',
  },
];

const NIGHT_TALK_LINES: readonly string[] = [
  'Es ist spät in Palm City, die Neonröhren spiegeln sich auf dem Asphalt und Sie hören PCN-86 Late Night Talk. Fahren Sie vorsichtig am Ocean Drive!',
  'Mitternachts-Grüße aus dem PCN-86 Studio! Draußen funkeln die Sterne über dem Atlantik, während die ganze Stadt im pinken und türkisen Neonlicht glüht.',
];

/**
 * 1980s Multi-Channel Car Radio controller:
 * - Cycles through Synthwave FM, Miami Funk, Night Drive, and PCN-86 Talkradio while driving
 * - Dynamically generates German TTS news/talk commentary on PCN-86 reacting to player deeds
 *   (wanted levels, car theft, orbital space flight, DeLorean time jumps, Miami storms)
 * - Clean lifecycle with zero hot-loop allocations
 */
export class CarRadioSystem {
  private stationIndex = 0;
  private readonly speaker = new GermanSpeechSpeaker();

  private readonly eventQueue: PendingTalkLine[] = [];
  private activeSubtitle: VoiceSubtitle | null = null;
  private subtitleTimer = 0;
  private talkCooldown = 3.5;
  private generalLineCursor = 0;
  private wasInRadioVehicle = false;
  private speakingTalk = false;

  constructor(private readonly audio: AudioEngine) {
    this.audio.setRadioChannel(RADIO_STATIONS[this.stationIndex].id);
    this.audio.setRadioVehicleActive(false);
  }

  public getCurrentStation(): RadioStationDef {
    return RADIO_STATIONS[this.stationIndex];
  }

  public getStationIndex(): number {
    return this.stationIndex;
  }

  public setStationIndex(index: number): void {
    const normalized = ((Math.floor(index) % RADIO_STATIONS.length) + RADIO_STATIONS.length) % RADIO_STATIONS.length;
    if (normalized === this.stationIndex) return;
    this.stationIndex = normalized;
    const station = RADIO_STATIONS[this.stationIndex];
    if (station.id !== 'talk') {
      this.stopTalkSpeech();
    } else {
      this.talkCooldown = Math.min(this.talkCooldown, 1.1);
    }
    this.audio.setRadioChannel(station.id);
    this.audio.playRadioTuneClick();
  }

  public isTalkRadioActive(): boolean {
    return RADIO_STATIONS[this.stationIndex].id === 'talk';
  }

  public cycleStation(delta: 1 | -1 = 1, enableIfOff = true): RadioStationDef {
    if (enableIfOff && !this.audio.isMusicEnabled()) {
      this.audio.setMusicEnabled(true);
    } else {
      this.stationIndex =
        (this.stationIndex + delta + RADIO_STATIONS.length) % RADIO_STATIONS.length;
    }

    const station = RADIO_STATIONS[this.stationIndex];
    if (station.id !== 'talk') {
      this.stopTalkSpeech();
    } else {
      // Trigger a snappy host greeting / breaking news soon after tuning in
      this.talkCooldown = Math.min(this.talkCooldown, 1.1);
    }

    this.audio.setRadioChannel(station.id);
    this.audio.playRadioTuneClick();
    return station;
  }

  public recordDeed(event: RadioDeedEvent): void {
    const line = this.composeDeedLine(event);
    if (!line) return;

    // Avoid flooding the queue; keep highest-priority recent deeds (max 4 queued)
    if (this.eventQueue.length >= 4) {
      this.eventQueue.shift();
    }
    this.eventQueue.push(line);
    this.eventQueue.sort((a, b) => b.priority - a.priority);

    // If the player is already tuned to PCN-86 Talkradio, react quickly!
    if (this.isTalkRadioActive() && !this.speakingTalk) {
      this.talkCooldown = Math.min(this.talkCooldown, 1.4);
    }
  }

  private composeDeedLine(event: RadioDeedEvent): PendingTalkLine | null {
    const zone = event.zoneName || 'Ocean Drive';
    switch (event.kind) {
      case 'wanted_level': {
        const lvl = Math.max(1, Math.min(5, Math.round(event.level ?? 1)));
        if (lvl >= 4) {
          return {
            speaker: 'PCN-86 · EILMELDUNG',
            gender: 'female',
            priority: 10,
            text: `Eilmeldung bei PCN-86! Ausnahmezustand in ${zone}! Das PCPD hat Fahndungsstufe ${lvl} ausgerufen — schwere Einheiten und Straßensperren sind unterwegs. Bitte bleiben Sie in den Häusern!`,
          };
        }
        return {
          speaker: 'PCN-86 · VERKEHRSFUNK',
          gender: 'male',
          priority: 8,
          text: `Achtung Autofahrer! Uns erreicht eine Polizeimeldung aus dem Bereich ${zone}: Fahndungsstufe ${lvl} nach einem flüchtigen Verdächtigen. Machen Sie bitte Platz für die Sirenen!`,
        };
      }
      case 'car_theft': {
        const carLabel = event.detail || 'ein hochwertiger Sportwagen';
        return {
          speaker: 'PCN-86 · EILMELDUNG',
          gender: 'male',
          priority: 9,
          text: `Unglaubliche Szenen in ${zone}! Laut Augenzeugen wurde soeben ${carLabel} mitten am helllichten Tag entwendet. Die Polizei von Palm City fahndet auf allen Kanälen!`,
        };
      }
      case 'space_flight': {
        return {
          speaker: 'PCN-86 · SONDERSENDUNG',
          gender: 'female',
          priority: 10,
          text: `Historischer Moment für Palm City! Der Weltraum-Aufzug am Hafen meldet einen erfolgreichen Raumflug in den geostationären Orbit. Unsere Hörer-Leitungen glühen — 1986 schreiben wir Geschichte!`,
        };
      }
      case 'time_jump': {
        return {
          speaker: 'PCN-86 · MYSTERY-HOTLINE',
          gender: 'male',
          priority: 9,
          text: `Kuriose Anrufe bei PCN-86: Mehrere Passanten schwören, ein silberner Sportwagen sei bei 88 Meilen pro Stunde in einem blauen Blitz spurlos verschwunden — zurück blieben nur zwei brennende Reifenspuren!`,
        };
      }
      case 'weather_storm': {
        return {
          speaker: 'PCN-86 · WETTERSTUDIO',
          gender: 'female',
          priority: 7,
          text: `Wetter-Warnung von PCN-86: Über der Küste von Palm City entlädt sich ein kräftiges Miami-Sommergewitter mit Starkregen und Blitzen. Nehmen Sie bitte den Fuß vom Gas!`,
        };
      }
      case 'car_export': {
        return {
          speaker: 'PCN-86 · HAFEN-REPORT',
          gender: 'male',
          priority: 6,
          text: `Gerüchte vom Frachthafen: Am Vice Cargo Port sollen schon wieder heiße Luxuskarossen in Übersee-Containern verschwunden sein. Die Hafenbehörde schweigt bislang.`,
        };
      }
      case 'paynspray': {
        return {
          speaker: 'PCN-86 · STADTGEFLÜSTER',
          gender: 'female',
          priority: 5,
          text: `Ein Hörer schreibt uns: Wer eben noch von der Polizei gejagt wurde, fährt einfach kurz bei Pay n Spray rein und kommt zehn Sekunden später in frischem Pastell-Lack wieder raus. Typisch Palm City!`,
        };
      }
      case 'zombie_phase_1': {
        return {
          speaker: 'PCN-86 · EILMELDUNG',
          gender: 'female',
          priority: 10,
          text: `Eilmeldung bei PCN-86! Aus dem Bereich Ocean Drive und den Seitengassen erreichen uns verstörende Notrufe: Mehrere desorientierte, aggressive Personen sollen Passanten angefallen haben. Krankenwagen sind im Einsatz — bitte meiden Sie dunkle Gassen!`,
        };
      }
      case 'zombie_phase_2': {
        return {
          speaker: 'PCN-86 · SONDERSENDUNG',
          gender: 'male',
          priority: 10,
          text: `Achtung, hier ist eine dringende Sondersendung von PCN-86! Die Vorfälle breiten sich rasant über ganz Palm City aus! Rettungskräfte berichten von extrem schnellen Angreifern, die massiv auf Lärm und Schüsse reagieren. Vermeiden Sie unnötigen Krach!`,
        };
      }
      case 'zombie_phase_3': {
        return {
          speaker: 'PCN-86 · NOTFALL-FUNK',
          gender: 'female',
          priority: 10,
          text: `Quarantäne-Warnung für Palm City! Die Behörden haben alle Brücken abgeriegelt. Augenzeugen melden gewaltige, schwer zu stoppende Kolosse und Infizierte, die ätzende Säure spucken. Suchen Sie befestigte Positionen auf!`,
        };
      }
      case 'zombie_phase_4': {
        return {
          speaker: 'PCN-86 · KATASTROPHEN-ALARM',
          gender: 'male',
          priority: 10,
          text: `Ausnahmezustand in Palm City! Dies ist kein Test! Das Studio evakuiert — auf den Straßen herrscht das pure Chaos, und schrille Kreischer locken ganze Horden an. Sollten Sie dies noch hören: Halten Sie zusammen und überleben Sie!`,
        };
      }
      case 'zombie_defense_start': {
        const site = event.detail || 'einem Notfall-Stützpunkt';
        return {
          speaker: 'PCN-86 · NOTFALL-FUNK',
          gender: 'male',
          priority: 10,
          text: `Funkspruch empfangen! Überlebende haben bei ${site} ein Notfall-Leuchtfeuer aktiviert und verteidigen die Stellung gegen die Horden. Alle Einsatzkräfte in der Nähe: Unterstützen Sie die Verteidigung!`,
        };
      }
      case 'zombie_defense_clear': {
        const site = event.detail || 'dem Stützpunkt';
        return {
          speaker: 'PCN-86 · NOTFALL-FUNK',
          gender: 'female',
          priority: 10,
          text: `Großartige Nachrichten über den Notfall-Kanal! Die Verteidiger bei ${site} haben alle Wellen zurückgeschlagen und das Gebiet vorerst gesichert. Palm City gibt nicht auf!`,
        };
      }
      default:
        return null;
    }
  }

  public stopTalkSpeech(): void {
    if (this.speakingTalk || this.speaker.isSpeaking()) {
      this.speaker.cancel();
      this.speakingTalk = false;
      this.audio.setExternalSpeechDucked(false);
    }
    this.activeSubtitle = null;
    this.subtitleTimer = 0;
  }

  public update(dt: number, ctx: CarRadioUpdateContext): VoiceSubtitle | null {
    // Enable car radio strictly while inside a motorized vehicle / vessel (never on foot)
    this.audio.setRadioVehicleActive(ctx.inRadioVehicle);
    if (ctx.inRadioVehicle !== this.wasInRadioVehicle) {
      this.wasInRadioVehicle = ctx.inRadioVehicle;
      if (!ctx.inRadioVehicle) {
        this.stopTalkSpeech();
      } else {
        this.audio.setRadioChannel(RADIO_STATIONS[this.stationIndex].id);
        if (this.isTalkRadioActive()) {
          this.talkCooldown = Math.min(this.talkCooldown, 1.3);
        }
      }
    }

    if (this.subtitleTimer > 0) {
      this.subtitleTimer = Math.max(0, this.subtitleTimer - dt);
      if (this.subtitleTimer <= 0 && !this.speakingTalk) {
        this.activeSubtitle = null;
      }
    }

    const canRunTalk =
      !ctx.paused &&
      ctx.in1986Era &&
      ctx.inRadioVehicle &&
      this.audio.isMusicEnabled() &&
      this.isTalkRadioActive() &&
      !ctx.inClub &&
      !ctx.inSafeSpaceTv;

    if (!canRunTalk) {
      if (this.speakingTalk) {
        this.stopTalkSpeech();
      }
      return null;
    }

    if (ctx.kittSpeaking || this.audio.isVoiceBusy()) {
      return this.activeSubtitle;
    }

    if (!this.speakingTalk) {
      this.talkCooldown -= dt;
      if (this.talkCooldown <= 0) {
        this.triggerNextTalkSegment(ctx);
      }
    }

    return this.activeSubtitle;
  }

  private triggerNextTalkSegment(ctx: CarRadioUpdateContext): void {
    let next: PendingTalkLine | undefined = this.eventQueue.shift();

    if (!next) {
      if (ctx.wantedLevel > 0) {
        next = this.composeDeedLine({
          kind: 'wanted_level',
          level: ctx.wantedLevel,
          zoneName: ctx.zoneName,
        }) ?? undefined;
      } else if (ctx.isStorm && Math.random() < 0.45) {
        next = this.composeDeedLine({ kind: 'weather_storm' }) ?? undefined;
      } else if (ctx.isNight && Math.random() < 0.4) {
        const text = NIGHT_TALK_LINES[this.generalLineCursor % NIGHT_TALK_LINES.length];
        this.generalLineCursor++;
        next = {
          speaker: 'PCN-86 · LATE NIGHT',
          gender: 'female',
          priority: 1,
          text,
        };
      } else {
        const item = GENERAL_TALK_LINES[this.generalLineCursor % GENERAL_TALK_LINES.length];
        this.generalLineCursor++;
        next = {
          speaker: item.speaker,
          gender: item.gender,
          priority: 1,
          text: item.text,
        };
      }
    }

    if (!next) return;

    this.activeSubtitle = { speaker: next.speaker, text: next.text };
    this.subtitleTimer = Math.max(4.5, Math.min(11.5, next.text.length * 0.062));
    this.speakingTalk = true;
    this.audio.setExternalSpeechDucked(true);

    this.speaker.speak({
      text: next.text,
      preferredGender: next.gender,
      rate: 1.03,
      pitch: 1.0,
      volume: 0.94,
      onEnd: () => {
        this.speakingTalk = false;
        this.audio.setExternalSpeechDucked(false);
        this.subtitleTimer = Math.min(this.subtitleTimer, 1.2);
        this.talkCooldown = 6.5 + Math.random() * 5.5;
      },
    });
  }

  public dispose(): void {
    this.stopTalkSpeech();
    this.speaker.dispose();
  }
}
