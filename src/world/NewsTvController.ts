import * as THREE from 'three';
import { GermanSpeechSpeaker, type PreferredVoiceGender } from '../audio/germanSpeech';
import {
  getVhsTapeById,
  type VhsTapeId,
  type VhsTapeSpec,
} from './videostore/VhsCatalog';
import { drawVhsClipFrame } from './videostore/VhsTvRenderer';

export interface NewsTvSegmentInfo {
  index: number;
  title: string;
  subtitle: string;
}

interface NewsTvSegmentVoiceSpec extends NewsTvSegmentInfo {
  voiceScript: string;
  preferredGender: PreferredVoiceGender;
  rate: number;
  pitch: number;
}

const SEGMENTS: readonly NewsTvSegmentVoiceSpec[] = [
  {
    index: 0,
    title: 'PCN 86 — ABENDNACHRICHTEN',
    subtitle: 'Eilmeldung: DeLorean mit 88 MPH am Ocean Drive gesichtet!',
    voiceScript:
      'Guten Abend aus Studio A, hier ist Rick Vega mit den P C N sechsundachtzig Abendnachrichten. ' +
      'Unsere Eilmeldung vom Ocean Drive: Ein silberner DeLorean wurde soeben mit achtundachtzig Meilen pro Stunde geblitzt – zurück blieben zwei brennende Feuerspuren auf dem Asphalt.',
    preferredGender: 'male',
    rate: 1.01,
    pitch: 0.98,
  },
  {
    index: 1,
    title: 'CHOPPER 4 — LIVE-VERFOLGUNG',
    subtitle: 'Flamingo-Sportwagen entkommt Streife am Sunset Boulevard',
    voiceScript:
      'Hier ist Chopper Vier live über dem Sunset Boulevard! Ein pinkfarbener Sportwagen liefert sich eine rasante Verfolgungsjagd mit den Einsatzwagen der Polizei quer durch das abendliche Neonlicht.',
    preferredGender: 'male',
    rate: 1.07,
    pitch: 1.02,
  },
  {
    index: 2,
    title: 'PALM BEACH WETTERBERICHT',
    subtitle: '31°C · Tropische Abendbrise · Hohe Neon-Dichte erwartet',
    voiceScript:
      'Das Palm Beach Wetter: Auch am Abend tropische einunddreißig Grad, eine warme Brise an der Strandpromenade und dauerhafte Golden Hour. Ideale Brandung zum Surfen bei extrem hohem Neon-Index.',
    preferredGender: 'female',
    rate: 1.01,
    pitch: 1.02,
  },
  {
    index: 3,
    title: 'WERBUNG — PALM CITY SPOTS',
    subtitle: 'Sunwave Surf Rental · Bazooka Imbiss · Hotel Hedera',
    voiceScript:
      'Palm City Werbepause! Hol dir dein Surfbrett bei Sunwave Surf Rental – jetzt mit vierzig Prozent weniger Haien! Danach ein scharfer Chili-Burger beim Bazooka Imbiss, und ab in die diskreten Suiten im dritten Stock des Hotel Hedera!',
    preferredGender: 'male',
    rate: 1.06,
    pitch: 1.03,
  },
  {
    index: 4,
    title: 'BÖRSE & STADTREPORT \'86',
    subtitle: 'Pastell-Blazer +340% · Parkplätze am Boardwalk knapp',
    voiceScript:
      'Zum Palm City Wirtschafts-Ticker sechsundachtzig: Weiße Pastell-Blazer und Neonröhren steigen um über dreihundertvierzig Prozent. Gleichzeitig meldet die Verkehrsleitstelle akute Parkplatznot entlang des gesamten Boardwalks.',
    preferredGender: 'female',
    rate: 1.03,
    pitch: 1.0,
  },
];

const TICKER_TEXT =
  '   +++ EILMELDUNG: UNBEKANNTER IN WEISSEM BLAZER AM OCEAN DRIVE GESICHTET ' +
  '+++ POLIZEI RÄTSELHAFT: FEUERSPUREN AUF DEM ASPHALT NACH 88-MPH-MANÖVER ' +
  '+++ HOTEL HEDERA FEIERT NEUE VIP-SUITE IM 3. STOCK ' +
  '+++ BAZOOKA IMBISS: NEUER CHILI-BURGER JETZT NOCH SCHÄRFER ' +
  '+++ WETTER: SONNENUNTERGANG HÄLT LAUT EXPERTEN DEN GANZEN ABEND AN ' +
  '+++ SUNWAVE SURF RENTAL: 40% WENIGER HAIE AM PALM PIER GARANTIERT ' +
  '+++ BÜRGERMEISTER: „MEHR NEON LÖST ALLE VERKEHRSPROBLEME!“   ';

const ZOMBIE_TICKER_BY_PHASE: Readonly<Record<1 | 2 | 3 | 4, string>> = {
  1:
    '   +++ EILMELDUNG: MYSTERIÖSE BEISS-VORFÄLLE AM OCEAN DRIVE & STRAND ' +
    '+++ PCFD RESCUE IM DAUEREINSATZ — KRANKENWAGEN RÜCKEN AUS ' +
    '+++ POLIZEI BITTET BEVÖLKERUNG UM RUHE: DUNKLE GASSEN MEIDEN   ',
  2:
    '   +++ BIO-WARNUNG STUFE 2: AUSBRUCH IN PALM CITY BESTÄTIGT ' +
    '+++ SCHNELLE INFIZIERTE REAGIEREN MASSIV AUF LÄRM & SCHÜSSE ' +
    '+++ BLEIBEN SIE IN GESICHERTEN GEBÄUDEN — NOTRUF ÜBERLASTET   ',
  3:
    '   +++ QUARANTÄNE AUSGERUFEN: ALLE BRÜCKEN & HAFEN ABGERIEGELT ' +
    '+++ WARNUNG VOR KOLOSSEN & SÄURE-SPUCKERN AM SUNSET BOULEVARD ' +
    '+++ NOTFALL-STÜTZPUNKTE BEI HOTEL HEDERA, BAZOOKA & PARKHAUS-DACH   ',
  4:
    '   +++ AUSNAHMEZUSTAND: EVAKUIERUNG GESCHEITERT — HORDE IM STADTZENTRUM ' +
    '+++ ACHTUNG KREISCHER: SCHREIE LOCKEN ALLE INFIZIERTEN IM UMKREIS AN ' +
    '+++ PCN 86 SENDET AUF NOTSTROM — HALTEN SIE ZUSAMMEN UND ÜBERLEBEN SIE   ',
};

const ZOMBIE_TV_SEGMENTS: Readonly<Record<1 | 2 | 3 | 4, NewsTvSegmentVoiceSpec>> = {
  1: {
    index: 0,
    title: 'PCN 86 — EILMELDUNG (PHASE 1)',
    subtitle: 'Mysteriöse Vorfälle am Ocean Drive · Krankenwagen im Dauereinsatz',
    voiceScript:
      'Wir unterbrechen das laufende Programm für eine Eilmeldung von P C N sechsundachtzig! ' +
      'Aus mehreren Stadtteilen von Palm City werden bizarre Angriffe durch stark desorientierte Personen gemeldet. ' +
      'Krankenwagen und Polizei sind im Dauereinsatz. Bitte bleiben Sie wachsam und meiden Sie abgelegene Gassen.',
    preferredGender: 'male',
    rate: 1.04,
    pitch: 0.96,
  },
  2: {
    index: 0,
    title: 'PCN 86 — SONDERSENDUNG: AUSBRUCH',
    subtitle: 'Infektionswelle breitet sich aus · Lärm lockt Sprinter an!',
    voiceScript:
      'P C N sechsundachtzig Sondersendung! Die Lage in Palm City eskaliert: ' +
      'Das Gesundheitsamt bestätigt eine unbekannte Infektionswelle. Augenzeugen berichten von extrem schnellen Sprintern, ' +
      'die sofort auf Schüsse, Motorenlärm und Rufe reagieren. Verbarrikadieren Sie Türen und bleiben Sie leise!',
    preferredGender: 'female',
    rate: 1.05,
    pitch: 0.98,
  },
  3: {
    index: 0,
    title: 'PCN 86 — QUARANTÄNE-ALARM',
    subtitle: 'Stadt abgeriegelt · Kolosse & Säure-Spucker gesichtet',
    voiceScript:
      'Quarantäne-Alarm für ganz Palm City! Alle Zufahrtsstraßen wurden gesperrt. ' +
      'Auf den Straßen patrouillieren nun riesige Kolosse sowie hochgefährliche Säure-Spucker. ' +
      'Überlebende sammeln sich an den Notfall-Stützpunkten beim Hotel Hedera, beim Bazooka Imbiss und auf dem Dach des Sunset Parkhauses.',
    preferredGender: 'male',
    rate: 1.05,
    pitch: 0.94,
  },
  4: {
    index: 0,
    title: 'PCN 86 — AUSNAHMEZUSTAND',
    subtitle: 'Notstrombetrieb · Kreischer rufen Horden herbei!',
    voiceScript:
      'Achtung, dies ist eine automatische Notfall-Durchsage von P C N sechsundachtzig. ' +
      'Über Palm City wurde der totale Ausnahmezustand verhängt. Schalten Sie Kreischer sofort aus, bevor ihre Schreie die gesamte Horde alarmieren. ' +
      'Kämpfen Sie gemeinsam und halten Sie die Verteidigungslinien!',
    preferredGender: 'female',
    rate: 1.02,
    pitch: 0.95,
  },
};

/**
 * Procedural 1986 GTA-style animated TV News Channel ("PCN 86 — PALM CITY NEWS").
 * Renders onto an offscreen 512x384 CanvasTexture with ~18 FPS throttling when active.
 */
export class NewsTvController {
  public readonly texture: THREE.CanvasTexture;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w = 512;
  private readonly h = 384;
  private readonly speaker = new GermanSpeechSpeaker();

  private segmentIndex = 0;
  private segmentTimer = 0;
  private readonly autoCycleSeconds = 13.5;
  private readonly maxWatchedSegmentSeconds = 20.0;
  private autoCycle = true;
  private watching = false;
  private staticFlash = 0;
  private lastDrawTime = -1;
  private tickerOffset = 0;
  private rentedTapes: VhsTapeSpec[] = [];
  private zombiePhase: 0 | 1 | 2 | 3 | 4 = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D Canvas Context für Fernseher konnte nicht erstellt werden.');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.drawFrame(0);
  }

  public setRentedVhsIds(ids: readonly VhsTapeId[]): void {
    const next: VhsTapeSpec[] = [];
    for (let i = 0; i < ids.length; i++) {
      const spec = getVhsTapeById(ids[i]);
      if (spec) next.push(spec);
    }
    this.rentedTapes = next;
    const total = this.getSegmentCount();
    if (this.segmentIndex >= total) {
      this.segmentIndex = 0;
      this.segmentTimer = 0;
    }
  }

  public getRentedVhsCount(): number {
    return this.rentedTapes.length;
  }

  private getActiveVhsTape(): VhsTapeSpec | null {
    if (this.segmentIndex < SEGMENTS.length) return null;
    return this.rentedTapes[this.segmentIndex - SEGMENTS.length] ?? null;
  }

  public setZombiePhase(phase: 0 | 1 | 2 | 3 | 4): void {
    if (this.zombiePhase === phase) return;
    this.zombiePhase = phase;
    if (phase > 0) {
      this.segmentIndex = 0;
      this.segmentTimer = 0;
      this.staticFlash = 0.32;
      if (this.watching) {
        this.speakCurrentSegment();
      }
    }
    this.drawFrame(this.lastDrawTime < 0 ? 0 : this.lastDrawTime);
  }

  public getCurrentSegment(): NewsTvSegmentInfo {
    const tape = this.getActiveVhsTape();
    if (tape) {
      return {
        index: this.segmentIndex,
        title: `📼 VHS · ${tape.title}`,
        subtitle: tape.tvSubtitle,
      };
    }
    const zPhase = this.zombiePhase;
    if (zPhase !== 0 && this.segmentIndex === 0) {
      return ZOMBIE_TV_SEGMENTS[zPhase];
    }
    return SEGMENTS[this.segmentIndex] ?? SEGMENTS[0];
  }

  public getSegmentCount(): number {
    return SEGMENTS.length + this.rentedTapes.length;
  }

  public nextSegment(): NewsTvSegmentInfo {
    const total = this.getSegmentCount();
    this.segmentIndex = (this.segmentIndex + 1) % total;
    this.segmentTimer = 0;
    this.staticFlash = 0.28;
    if (this.watching) {
      this.speakCurrentSegment();
    }
    return this.getCurrentSegment();
  }

  public prevSegment(): NewsTvSegmentInfo {
    const total = this.getSegmentCount();
    this.segmentIndex = (this.segmentIndex - 1 + total) % total;
    this.segmentTimer = 0;
    this.staticFlash = 0.28;
    if (this.watching) {
      this.speakCurrentSegment();
    }
    return this.getCurrentSegment();
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
  }

  /**
   * Enables or disables spoken German TV commentary (Option A ranked Web Speech API).
   * Active while the player is watching TV in Room 301; immediately cancels speech on exit.
   */
  public setWatching(enabled: boolean): void {
    if (this.watching === enabled) {
      if (enabled && !this.speaker.isSpeaking()) {
        this.speakCurrentSegment();
      }
      return;
    }
    this.watching = enabled;
    if (enabled) {
      this.segmentTimer = 0;
      this.speakCurrentSegment();
    } else {
      this.speaker.cancel();
    }
  }

  public isWatching(): boolean {
    return this.watching;
  }

  private speakCurrentSegment(): void {
    const tape = this.getActiveVhsTape();
    if (tape) {
      this.speaker.speak({
        text: tape.voiceScript,
        preferredGender: tape.preferredGender,
        rate: 1.03,
        pitch: 0.96,
        volume: 0.92,
      });
      return;
    }
    const zPhase = this.zombiePhase;
    const seg =
      zPhase !== 0 && this.segmentIndex === 0
        ? ZOMBIE_TV_SEGMENTS[zPhase]
        : (SEGMENTS[this.segmentIndex] ?? SEGMENTS[0]);
    this.speaker.speak({
      text: seg.voiceScript,
      preferredGender: seg.preferredGender,
      rate: seg.rate,
      pitch: seg.pitch,
      volume: 0.92,
    });
  }

  public dispose(): void {
    this.watching = false;
    this.speaker.dispose();
  }

  public update(elapsed: number, dt: number, isActive: boolean): void {
    if (!isActive) {
      if (this.watching) {
        this.setWatching(false);
      }
      return;
    }

    this.tickerOffset += dt * 78;
    if (this.staticFlash > 0) {
      this.staticFlash = Math.max(0, this.staticFlash - dt);
    }

    if (this.autoCycle) {
      this.segmentTimer += dt;
      // Wait for presenter to finish speaking (up to safety cap) before switching segments
      const waitForSpeech =
        this.watching &&
        this.speaker.isSpeaking() &&
        this.segmentTimer < this.maxWatchedSegmentSeconds;
      if (this.segmentTimer >= this.autoCycleSeconds && !waitForSpeech) {
        this.segmentTimer = 0;
        this.segmentIndex = (this.segmentIndex + 1) % this.getSegmentCount();
        this.staticFlash = 0.24;
        if (this.watching) {
          this.speakCurrentSegment();
        }
      }
    }

    // Throttle canvas redraws to ~18 FPS for smooth TV motion with minimal CPU cost
    if (this.lastDrawTime < 0 || elapsed - this.lastDrawTime >= 0.055) {
      this.lastDrawTime = elapsed;
      this.drawFrame(elapsed);
    }
  }

  private drawFrame(t: number): void {
    const ctx = this.ctx;
    const { w, h } = this;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    const activeTape = this.getActiveVhsTape();
    if (activeTape) {
      drawVhsClipFrame(ctx, w, h, activeTape, t, this.segmentTimer);
    } else {
      // Draw current PCN 86 broadcast segment
      switch (this.segmentIndex) {
        case 0: {
          const zPhase = this.zombiePhase;
          if (zPhase !== 0) {
            this.drawZombieEmergencyBroadcast(ctx, t, zPhase);
          } else {
            this.drawAnchorDesk(ctx, t);
          }
          break;
        }
        case 1:
          this.drawChopperCam(ctx, t);
          break;
        case 2:
          this.drawWeatherReport(ctx, t);
          break;
        case 3:
          this.drawCommercial(ctx, t);
          break;
        default:
          this.drawMarketReport(ctx, t);
          break;
      }
    }

    // Channel switch VHS static burst
    if (this.staticFlash > 0) {
      const alpha = Math.min(0.9, this.staticFlash * 3.2);
      ctx.fillStyle = `rgba(210, 225, 240, ${alpha * 0.45})`;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const y = Math.floor(((i * 53 + t * 900) % h));
        const barH = 2 + (i % 5);
        ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(30,220,255,${alpha * 0.7})`;
        ctx.fillRect(0, y, w, barH);
      }
    }

    // Persistent PCN 86 Broadcast Overlay (only for live TV channels, not VHS tapes)
    if (!activeTape) {
      this.drawBroadcastHud(ctx, t);
    }

    // Subtle 1986 CRT scanlines + vignette
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1.5);
    }

    ctx.restore();
    this.texture.needsUpdate = true;
  }

  private drawAnchorDesk(ctx: CanvasRenderingContext2D, t: number): void {
    const { w, h } = this;
    // Retro 80s studio backdrop gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#10193d');
    bg.addColorStop(0.55, '#2b1c5a');
    bg.addColorStop(1, '#5d245c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle neon grid behind anchor
    ctx.strokeStyle = 'rgba(44, 246, 255, 0.18)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 260);
      ctx.stroke();
    }
    for (let y = 30; y < 260; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Over-the-shoulder breaking news box (right side)
    ctx.fillStyle = '#140c2b';
    ctx.fillRect(298, 66, 192, 132);
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 3;
    ctx.strokeRect(298, 66, 192, 132);

    ctx.fillStyle = '#ff3e9d';
    ctx.fillRect(298, 66, 192, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EILMELDUNG · OCEAN DR.', 394, 83);

    // Stylized DeLorean silhouette + 88 MPH flame streaks in OTS box
    const carX = 350 + Math.sin(t * 2.2) * 8;
    ctx.fillStyle = '#ff9c38';
    ctx.fillRect(310, 162, 65, 6);
    ctx.fillStyle = '#2cf6ff';
    ctx.fillRect(316, 170, 55, 4);
    ctx.fillStyle = '#cfd8e4';
    ctx.beginPath();
    ctx.moveTo(carX, 162);
    ctx.lineTo(carX + 24, 136);
    ctx.lineTo(carX + 78, 136);
    ctx.lineTo(carX + 104, 152);
    ctx.lineTo(carX + 104, 166);
    ctx.lineTo(carX, 166);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffea80';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('88 MPH!', 394, 122);

    // 80s News Anchor (left-center)
    const bob = Math.sin(t * 3.1) * 2.2;
    const ax = 164;
    const ay = 132 + bob;

    // Shoulders & teal 80s suit jacket
    ctx.fillStyle = '#1f7a7c';
    ctx.beginPath();
    ctx.roundRect(ax - 74, ay + 54, 148, 105, 18);
    ctx.fill();
    // White shirt V & pink tie
    ctx.fillStyle = '#f5f2ec';
    ctx.beginPath();
    ctx.moveTo(ax - 22, ay + 54);
    ctx.lineTo(ax + 22, ay + 54);
    ctx.lineTo(ax, ay + 114);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff3e9d';
    ctx.beginPath();
    ctx.moveTo(ax - 7, ay + 58);
    ctx.lineTo(ax + 7, ay + 58);
    ctx.lineTo(ax + 5, ay + 118);
    ctx.lineTo(ax - 5, ay + 118);
    ctx.closePath();
    ctx.fill();

    // Neck & Head
    ctx.fillStyle = '#dfa785';
    ctx.fillRect(ax - 12, ay + 36, 24, 24);
    ctx.beginPath();
    ctx.ellipse(ax, ay + 8, 32, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big 80s news anchor hair
    ctx.fillStyle = '#2d1c14';
    ctx.beginPath();
    ctx.ellipse(ax, ay - 22, 38, 20, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(ax - 35, ay - 20, 12, 26);
    ctx.fillRect(ax + 23, ay - 20, 12, 26);

    // Eyes & animated talking mouth (synced to live speech state while watching)
    ctx.fillStyle = '#141218';
    ctx.fillRect(ax - 15, ay - 2, 7, 5);
    ctx.fillRect(ax + 8, ay - 2, 7, 5);
    const anchorTalking = this.watching ? this.speaker.isSpeaking() : this.segmentTimer < 9.5;
    const mouthOpen = anchorTalking ? 3 + Math.abs(Math.sin(t * 11.5)) * 7 : 2.2;
    ctx.fillStyle = '#5a1e24';
    ctx.beginPath();
    ctx.ellipse(ax, ay + 22, 10, mouthOpen * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Anchor Desk
    const deskGrad = ctx.createLinearGradient(0, 232, 0, 315);
    deskGrad.addColorStop(0, '#2a2248');
    deskGrad.addColorStop(1, '#120d24');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, 234, w, 90);
    ctx.fillStyle = '#2cf6ff';
    ctx.fillRect(0, 234, w, 4);

    // Desk label
    ctx.fillStyle = '#ffae42';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('PALM CITY NEWS · STUDIO A', 22, 268);
    ctx.fillStyle = '#d8e6f8';
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText('Moderator: Rick Vega — Live vom Ocean Drive', 22, 290);
  }

  private drawChopperCam(ctx: CanvasRenderingContext2D, t: number): void {
    const { w, h } = this;
    // Aerial night/dusk asphalt + ocean strip
    ctx.fillStyle = '#1b1d28';
    ctx.fillRect(0, 0, w, h);

    // Scrolling road lanes & boardwalk
    const scroll = (t * 140) % 64;
    ctx.fillStyle = '#262938';
    ctx.fillRect(110, 0, 240, h);
    ctx.fillStyle = '#383044';
    ctx.fillRect(350, 0, 62, h);
    ctx.fillStyle = '#173e52';
    ctx.fillRect(412, 0, 100, h);

    // Yellow dashed centerline
    ctx.fillStyle = '#e6b64c';
    for (let y = -64 + scroll; y < h; y += 64) {
      ctx.fillRect(226, y, 8, 34);
    }

    // Pink Infernus suspect car weaving slightly
    const sx = 248 + Math.sin(t * 2.4) * 28;
    const sy = 128 + Math.cos(t * 1.7) * 14;
    ctx.fillStyle = '#ff4fa3';
    ctx.fillRect(sx - 14, sy - 26, 28, 52);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(sx - 12, sy - 30, 8, 6);
    ctx.fillRect(sx + 4, sy - 30, 8, 6);

    // Police cruiser chasing with alternating red/blue lightbar
    const px = 248 + Math.sin(t * 2.4 - 0.5) * 24;
    const py = 232 + Math.cos(t * 1.9) * 8;
    ctx.fillStyle = '#e8ecf2';
    ctx.fillRect(px - 14, py - 26, 28, 52);
    const flash = Math.floor(t * 9) % 2 === 0;
    ctx.fillStyle = flash ? '#ff2a4b' : '#2680ff';
    ctx.fillRect(px - 12, py - 4, 12, 8);
    ctx.fillStyle = flash ? '#2680ff' : '#ff2a4b';
    ctx.fillRect(px, py - 4, 12, 8);

    // Helicopter camera targeting reticle & telemetry
    ctx.strokeStyle = 'rgba(110, 255, 180, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 64, sy);
    ctx.lineTo(sx - 30, sy);
    ctx.moveTo(sx + 30, sy);
    ctx.lineTo(sx + 64, sy);
    ctx.moveTo(sx, sy - 64);
    ctx.lineTo(sx, sy - 30);
    ctx.moveTo(sx, sy + 30);
    ctx.lineTo(sx, sy + 64);
    ctx.stroke();

    ctx.fillStyle = 'rgba(12, 22, 18, 0.78)';
    ctx.fillRect(16, 62, 198, 56);
    ctx.fillStyle = '#74ffb8';
    ctx.font = '700 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('CHOPPER 4 · CAM-IR', 24, 82);
    ctx.fillText(`GESCHW: ${Math.round(142 + Math.sin(t * 3) * 18)} KM/H`, 24, 102);
  }

  private drawWeatherReport(ctx: CanvasRenderingContext2D, t: number): void {
    const { w, h } = this;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#132a4f');
    grad.addColorStop(1, '#265c78');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Stylized coastline map
    ctx.fillStyle = '#387e66';
    ctx.beginPath();
    ctx.moveTo(0, 50);
    ctx.lineTo(240, 50);
    ctx.lineTo(270, 145);
    ctx.lineTo(250, 240);
    ctx.lineTo(285, 330);
    ctx.lineTo(0, 330);
    ctx.closePath();
    ctx.fill();

    // Animated warm golden-hour sun icon
    const sunX = 372;
    const sunY = 148;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(t * 0.45);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.lineTo(Math.cos(a) * 60, Math.sin(a) * 60);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#ffae42';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Temperature & forecast cards
    ctx.fillStyle = 'rgba(14, 10, 30, 0.78)';
    ctx.fillRect(24, 78, 224, 186);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 78, 224, 186);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('PALM CITY WETTER', 38, 106);

    ctx.fillStyle = '#ffd166';
    ctx.font = '800 52px "Segoe UI", sans-serif';
    ctx.fillText('31°C', 38, 166);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px "Segoe UI", sans-serif';
    ctx.fillText('• Golden Hour: Dauerhaft', 38, 202);
    ctx.fillText('• Brandung: Ideal zum Surfen', 38, 226);
    ctx.fillText('• Neon-Index: EXTREM', 38, 250);
  }

  private drawCommercial(ctx: CanvasRenderingContext2D, t: number): void {
    const { w, h } = this;
    const spot = Math.floor(t / 4) % 3;

    const palettes: Array<[string, string, string, string, string]> = [
      ['#1a0f36', '#ff3e9d', 'SUNWAVE SURF RENTAL', 'JETZT MIT 40% WENIGER HAIEN!', 'Direkt an der Strandpromenade · Palm Beach'],
      ['#2b1218', '#ffae42', 'BAZOOKA IMBISS', 'SCHÄRFER ALS DER OCEAN DRIVE!', 'Chili-Burger & Cold Drinks · Block SE'],
      ['#0e2b2b', '#2cf6ff', 'HOTEL HEDERA', 'DISKRETE SUITEN IM 3. STOCK', 'Meerblick · Bar · Privater Safe Space'],
    ];
    const [bgHex, accent, title, slogan, foot] = palettes[spot];

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    // Pulsing retro sunburst stripes
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 68, w - 52, 228);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + pulse * 0.45})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 78, w - 72, 208);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillText('★ WERBUNG · PALM CITY TV ★', w * 0.5, 112);

    ctx.fillStyle = accent;
    ctx.font = '900 34px "Segoe UI", sans-serif';
    ctx.fillText(title, w * 0.5, 168);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Segoe UI", sans-serif';
    ctx.fillText(slogan, w * 0.5, 212);

    ctx.fillStyle = '#b9d4e8';
    ctx.font = '600 14px "Segoe UI", sans-serif';
    ctx.fillText(foot, w * 0.5, 254);
  }

  private drawMarketReport(ctx: CanvasRenderingContext2D, t: number): void {
    const { w, h } = this;
    ctx.fillStyle = '#0e1326';
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('PALM CITY WIRTSCHAFTS-TICKER \'86', 26, 92);

    const bars: Array<{ label: string; pct: number; color: string }> = [
      { label: 'NEON-RÖHREN', pct: 0.88 + Math.sin(t * 2) * 0.06, color: '#ff3e9d' },
      { label: 'WEISSE BLAZER', pct: 0.74 + Math.cos(t * 1.8) * 0.08, color: '#2cf6ff' },
      { label: 'SPORTWAGEN', pct: 0.92 + Math.sin(t * 2.5) * 0.04, color: '#ffae42' },
      { label: 'HOTEL-SUITEN', pct: 0.68 + Math.sin(t * 1.4) * 0.05, color: '#58e89e' },
    ];

    bars.forEach((b, i) => {
      const y = 124 + i * 44;
      ctx.fillStyle = '#dce8f8';
      ctx.font = '700 13px monospace';
      ctx.fillText(b.label, 26, y + 18);

      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(166, y + 4, 290, 20);

      ctx.fillStyle = b.color;
      ctx.fillRect(166, y + 4, Math.max(20, 290 * b.pct), 20);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(`+${Math.round(b.pct * 380)}%`, 462, y + 18);
    });
  }

  private drawZombieEmergencyBroadcast(
    ctx: CanvasRenderingContext2D,
    t: number,
    phase: 1 | 2 | 3 | 4
  ): void {
    const { w, h } = this;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a0812');
    bg.addColorStop(0.6, '#180914');
    bg.addColorStop(1, '#0c060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle red hazard pulse border
    const pulse = 0.45 + 0.55 * Math.sin(t * 5.2);
    ctx.strokeStyle = `rgba(255, 42, 75, ${0.4 + pulse * 0.55})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 52, w - 20, h - 102);

    // Top emergency header banner
    ctx.fillStyle = '#c81d3e';
    ctx.fillRect(24, 62, w - 48, 36);
    ctx.fillStyle = '#ffea80';
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`☣ BIO-NOTFALL · STUFE ${phase} / 4 · PALM CITY ☣`, w * 0.5, 86);

    // Left: Stylized Palm City quarantine radar map
    ctx.fillStyle = '#111622';
    ctx.fillRect(28, 112, 210, 170);
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 112, 210, 170);

    // Stylized city blocks & pulsing infection zones
    ctx.fillStyle = '#232c40';
    ctx.fillRect(46, 128, 66, 62);
    ctx.fillRect(122, 128, 66, 62);
    ctx.fillRect(46, 200, 66, 62);
    ctx.fillRect(122, 200, 66, 62);
    ctx.fillStyle = '#143850';
    ctx.fillRect(198, 114, 38, 166);

    const hotspotCount = phase + 1;
    const hotspots: Array<[number, number]> = [
      [155, 160],
      [155, 224],
      [82, 160],
      [82, 232],
      [194, 192],
    ];
    for (let i = 0; i < hotspotCount; i++) {
      const [hx, hy] = hotspots[i];
      const rad = 10 + ((t * 16 + i * 7) % 18);
      ctx.strokeStyle = `rgba(255, 58, 72, ${0.85 - (rad - 10) / 22})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ff2a4b';
      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Right: Phase status card
    ctx.fillStyle = 'rgba(20, 10, 18, 0.88)';
    ctx.fillRect(252, 112, 232, 170);
    ctx.strokeStyle = '#ffae42';
    ctx.lineWidth = 2;
    ctx.strokeRect(252, 112, 232, 170);

    const seg = ZOMBIE_TV_SEGMENTS[phase];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffae42';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillText('PCN-86 KRISENSTAB', 266, 138);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px "Segoe UI", sans-serif';
    ctx.fillText(`• Alarmstufe: Phase ${phase}`, 266, 168);
    ctx.fillText('• Lärm & Sicht meiden!', 266, 192);
    ctx.fillText('• Krankenwagen unterwegs', 266, 216);
    ctx.fillText(phase >= 3 ? '• Stützpunkte verteidigen!' : '• Türen verriegeln!', 266, 240);

    ctx.fillStyle = '#ff6b81';
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.fillText(seg.subtitle.slice(0, 34), 266, 268);

    // Bottom studio caption bar
    ctx.fillStyle = '#1b0a14';
    ctx.fillRect(24, 294, w - 48, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillText('LIVE-SONDERSENDUNG · NOTFALLKANAL 86', 36, 316);
  }

  private drawBroadcastHud(ctx: CanvasRenderingContext2D, t: number): void {
    const { w, h } = this;

    // Top-left PCN 86 Logo Bug
    ctx.fillStyle = '#c81d3e';
    ctx.fillRect(16, 14, 118, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 19px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('PCN 86', 26, 37);

    // Top-right Blinking LIVE Indicator
    const blink = Math.floor(t * 2.2) % 2 === 0;
    ctx.fillStyle = 'rgba(12, 10, 24, 0.82)';
    ctx.fillRect(w - 118, 14, 102, 30);
    ctx.fillStyle = blink ? '#ff2a4b' : '#7a1626';
    ctx.beginPath();
    ctx.arc(w - 98, 29, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillText('LIVE', w - 84, 34);

    // Bottom Breaking-News Scrolling Ticker
    ctx.fillStyle = '#b81734';
    ctx.fillRect(0, h - 42, w, 42);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, h - 44, w, 3);

    ctx.save();
    ctx.beginPath();
    ctx.rect(108, h - 42, w - 108, 42);
    ctx.clip();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    const zPhase = this.zombiePhase;
    const activeTicker =
      zPhase !== 0 ? ZOMBIE_TICKER_BY_PHASE[zPhase] : TICKER_TEXT;
    const textW = ctx.measureText(activeTicker).width;
    const x = w - (this.tickerOffset % (textW + w));
    ctx.fillText(activeTicker, x, h - 15);
    ctx.restore();

    // Left ticker tag
    ctx.fillStyle = '#140c24';
    ctx.fillRect(0, h - 42, 108, 42);
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEWS', 54, h - 16);
  }
}
