import * as THREE from 'three';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';
import type { ArcadeHighscoreStore } from './ArcadeHighscores';
import { HERO_CABINETS, type ArcadeGameId } from './ArcadeLayout';

/**
 * Classic 1980s bowling/arcade UV carpet with dark indigo base and geometric neon shapes.
 */
export function getArcadeCarpetTexture(): THREE.CanvasTexture {
  return getCachedTexture('arcade-carpet-86', () => {
    const [canvas, ctx] = createCanvas(512, 512);
    ctx.fillStyle = '#120d26';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle dark purple grid
    ctx.strokeStyle = 'rgba(72, 40, 128, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Deterministic 80s geometric confetti: triangles, squiggles, rings, dots
    const colors = ['#ff3e9d', '#2cf6ff', '#facc15', '#a855f7', '#4ade80'];
    let seed = 198604;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 64; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const c = colors[i % colors.length];
      const kind = i % 4;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.strokeStyle = c;
      ctx.fillStyle = c;
      ctx.lineWidth = 2.5;
      if (kind === 0) {
        // Neon triangle outline
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(10, 9);
        ctx.lineTo(-10, 9);
        ctx.closePath();
        ctx.stroke();
      } else if (kind === 1) {
        // Zig-zag squiggle
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-6, -6);
        ctx.lineTo(2, 6);
        ctx.lineTo(10, -6);
        ctx.lineTo(16, 0);
        ctx.stroke();
      } else if (kind === 2) {
        // Hollow ring
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Confetti bar
        ctx.fillRect(-7, -2.5, 14, 5);
      }
      ctx.restore();
    }

    const tex = makeCanvasTexture(canvas, 7, 7);
    return tex;
  });
}

/**
 * Exterior facade neon marquee sign ("PIXEL PALACE '86").
 */
export function getArcadeFacadeSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('arcade-facade-sign', () => {
    const [canvas, ctx] = createCanvas(1024, 256);
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#14092a');
    bg.addColorStop(1, '#260d42');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 256);

    // Synthwave horizon grid behind title
    ctx.strokeStyle = 'rgba(44, 246, 255, 0.28)';
    ctx.lineWidth = 2;
    for (let y = 148; y <= 256; y += 18) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(1004, y);
      ctx.stroke();
    }

    // Outer neon border
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 976, 208);

    // Main title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff3e9d';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ff72c0';
    ctx.font = '900 92px "Segoe UI", Arial, sans-serif';
    ctx.fillText("PIXEL PALACE '86", 512, 104);

    // Subtitle
    ctx.shadowColor = '#2cf6ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#7bf5ff';
    ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
    ctx.fillText('NEON ARCADE · VIDEO GAMES · HIGHSCORES · $5 EINWURF', 512, 190);

    return makeCanvasTexture(canvas);
  });
}

/**
 * Top marquee texture for an individual arcade cabinet.
 */
export function getCabinetMarqueeTexture(
  key: string,
  title: string,
  accentCss: string
): THREE.CanvasTexture {
  return getCachedTexture(`arcade-marquee-${key}`, () => {
    const [canvas, ctx] = createCanvas(512, 144);
    ctx.fillStyle = '#0e0820';
    ctx.fillRect(0, 0, 512, 144);

    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 128);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accentCss;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, 256, 62);

    ctx.shadowBlur = 0;
    ctx.fillStyle = accentCss;
    ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
    ctx.fillText('INSERT COIN · $5', 256, 108);

    return makeCanvasTexture(canvas);
  });
}

export interface DecoCabinetAtlasSpec {
  readonly title: string;
  readonly accentCss: string;
}

/**
 * Packed vertical texture atlas for all decorative arcade cabinet marquees
 * (1 texture + 1 material + 1 batched draw call instead of 10 separate textures/meshes).
 */
export function getDecoMarqueeAtlasTexture(
  specs: readonly DecoCabinetAtlasSpec[]
): THREE.CanvasTexture {
  return getCachedTexture(`arcade-deco-marquee-atlas-${specs.length}`, () => {
    const rowW = 512;
    const rowH = 128;
    const [canvas, ctx] = createCanvas(rowW, rowH * specs.length);

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const y0 = i * rowH;

      ctx.fillStyle = '#0e0820';
      ctx.fillRect(0, y0, rowW, rowH);

      ctx.strokeStyle = s.accentCss;
      ctx.lineWidth = 8;
      ctx.strokeRect(8, y0 + 8, rowW - 16, rowH - 16);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = s.accentCss;
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px "Segoe UI", Arial, sans-serif';
      ctx.fillText(s.title, rowW * 0.5, y0 + 54);

      ctx.shadowBlur = 0;
      ctx.fillStyle = s.accentCss;
      ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
      ctx.fillText('INSERT COIN · $5', rowW * 0.5, y0 + 96);
    }

    return makeCanvasTexture(canvas);
  });
}

/**
 * Packed vertical texture atlas for all decorative background CRT attract screens
 * (1 texture + 1 material + 1 batched draw call instead of 10 separate textures/meshes).
 */
export function getDecoScreenAtlasTexture(
  specs: readonly DecoCabinetAtlasSpec[]
): THREE.CanvasTexture {
  return getCachedTexture(`arcade-deco-screen-atlas-${specs.length}`, () => {
    const rowW = 256;
    const rowH = 192;
    const [canvas, ctx] = createCanvas(rowW, rowH * specs.length);

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const y0 = i * rowH;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, rowW, rowH);
      ctx.clip();

      ctx.fillStyle = '#070615';
      ctx.fillRect(0, y0, rowW, rowH);

      // Retro horizon / starfield
      ctx.strokeStyle = s.accentCss;
      ctx.lineWidth = 2;
      for (let y = 110; y <= rowH; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y0 + y);
        ctx.lineTo(rowW, y0 + y);
        ctx.stroke();
      }
      for (let x = -40; x <= 296; x += 36) {
        ctx.beginPath();
        ctx.moveTo(128, y0 + 110);
        ctx.lineTo(x, y0 + rowH);
        ctx.stroke();
      }

      ctx.fillStyle = s.accentCss;
      ctx.beginPath();
      ctx.arc(128, y0 + 84, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 22px monospace';
      ctx.fillText(s.title, 128, y0 + 40);

      ctx.fillStyle = '#facc15';
      ctx.font = '700 14px monospace';
      ctx.fillText('DEMO MODE', 128, y0 + 166);

      ctx.restore();
    }

    return makeCanvasTexture(canvas);
  });
}

/**
 * Retro wall poster texture inside the arcade hall.
 */
export function getArcadePosterTexture(
  id: string,
  title: string,
  tagline: string,
  primaryCss: string,
  secondaryCss: string
): THREE.CanvasTexture {
  return getCachedTexture(`arcade-poster-${id}`, () => {
    const [canvas, ctx] = createCanvas(256, 384);
    const g = ctx.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, '#120826');
    g.addColorStop(0.55, primaryCss);
    g.addColorStop(1, '#090616');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = secondaryCss;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 364);

    // Sun disc
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(128, 175, 58, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#120826';
    for (let y = 165; y < 235; y += 12) {
      ctx.fillRect(60, y, 136, 4);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, 128, 72);

    ctx.fillStyle = secondaryCss;
    ctx.font = '800 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText(tagline, 128, 326);

    return makeCanvasTexture(canvas);
  });
}

/**
 * Dynamic wall leaderboard displaying live Top-5 Highscores for all 3 playable games.
 */
export class ArcadeLeaderboardBoard {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(store: ArcadeHighscoreStore) {
    const [canvas, ctx] = createCanvas(1024, 512);
    this.canvas = canvas;
    this.ctx = ctx;
    this.texture = makeCanvasTexture(canvas);
    this.refresh(store);
  }

  public refresh(store: ArcadeHighscoreStore): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#090617';
    ctx.fillRect(0, 0, w, h);

    // Outer neon frame
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 38px "Segoe UI", Arial, sans-serif';
    ctx.fillText("★ PIXEL PALACE '86 — HALL OF FAME ★", w * 0.5, 68);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('NEUER REKORD = +$100 BONUS · PREISGELD BIS $200 PRO RUNDE', w * 0.5, 102);

    const colW = (w - 84) / 3;
    HERO_CABINETS.forEach((cab, idx) => {
      const cx = 42 + idx * colW;
      const boxW = colW - 16;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(cx, 128, boxW, 344);
      ctx.strokeStyle = cab.accentCss;
      ctx.lineWidth = 3;
      ctx.strokeRect(cx, 128, boxW, 344);

      ctx.textAlign = 'center';
      ctx.fillStyle = cab.accentCss;
      ctx.font = '900 22px "Segoe UI", Arial, sans-serif';
      ctx.fillText(cab.title, cx + boxW * 0.5, 166);

      const entries = store.getEntries(cab.id as ArcadeGameId);
      entries.forEach((entry, rankIdx) => {
        const y = 224 + rankIdx * 50;
        const isFirst = rankIdx === 0;
        ctx.fillStyle = isFirst ? 'rgba(250, 204, 21, 0.14)' : 'rgba(255, 255, 255, 0.03)';
        ctx.fillRect(cx + 12, y - 24, boxW - 24, 38);

        ctx.textAlign = 'left';
        ctx.fillStyle = isFirst ? '#facc15' : '#94a3b8';
        ctx.font = '800 22px monospace';
        ctx.fillText(`${rankIdx + 1}. ${entry.initials}`, cx + 26, y + 3);

        ctx.textAlign = 'right';
        ctx.fillStyle = isFirst ? '#ffffff' : '#e2e8f0';
        ctx.fillText(String(entry.score).padStart(5, '0'), cx + boxW - 26, y + 3);
      });
    });

    this.texture.needsUpdate = true;
  }
}
