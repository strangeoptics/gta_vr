import * as THREE from 'three';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

/**
 * Textured dark rubber gym mat tiles with subtle turquoise court border lines.
 */
export function getGymRubberMatTexture(): THREE.CanvasTexture {
  return getCachedTexture('muscle-beach-rubber-mat', () => {
    const [canvas, ctx] = createCanvas(512, 512);
    ctx.fillStyle = '#1e2433';
    ctx.fillRect(0, 0, 512, 512);

    // Rubber mat tile seams
    ctx.strokeStyle = 'rgba(15, 19, 28, 0.72)';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Subtle rubber speckle
    let seed = 860519;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 5 === 0 ? 'rgba(44, 246, 255, 0.14)' : 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
    }

    return makeCanvasTexture(canvas, 4, 7);
  });
}

/**
 * Overhead entrance arch sign ("MUSCLE BEACH '86").
 */
export function getMuscleBeachSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('muscle-beach-arch-sign', () => {
    const [canvas, ctx] = createCanvas(1024, 256);
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#0f2744');
    bg.addColorStop(1, '#1a1138');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 976, 208);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff3e9d';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px "Segoe UI", Arial, sans-serif';
    ctx.fillText("MUSCLE BEACH '86", 512, 106);

    ctx.shadowColor = '#2cf6ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
    ctx.fillText('FREILUFT-GYM · KRAFT & AUSDAUER · PALM BEACH', 512, 188);

    return makeCanvasTexture(canvas);
  });
}

/**
 * Dynamic fitness progress board showing the player's current permanent
 * Strength (Nahkampf) and Stamina (Sprint) levels.
 */
export class MuscleBeachFitnessBoard {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lastStrength = -1;
  private lastStamina = -1;

  constructor() {
    const [canvas, ctx] = createCanvas(512, 384);
    this.canvas = canvas;
    this.ctx = ctx;
    this.texture = makeCanvasTexture(canvas);
    this.refresh(0, 0);
  }

  public refresh(strength: number, stamina: number): void {
    const s = Math.round(Math.max(0, Math.min(100, strength)));
    const a = Math.round(Math.max(0, Math.min(100, stamina)));
    if (s === this.lastStrength && a === this.lastStamina) return;
    this.lastStrength = s;
    this.lastStamina = a;

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0c1022';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
    ctx.fillText('★ FITNESS-STATUS ★', w * 0.5, 52);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DAUERHAFTE SPIELER-BONI (GESPEICHERT)', w * 0.5, 82);

    // Strength bar
    const dmgBonus = Math.round((s / 100) * 80);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff72c0';
    ctx.font = '800 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`💪 KRAFT (BOXSACK / BANK): ${s}%`, 34, 140);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(34, 156, w - 68, 28);
    ctx.fillStyle = '#ff3e9d';
    ctx.fillRect(34, 156, ((w - 68) * s) / 100, 28);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Nahkampfschaden: +${dmgBonus}%`, 34, 206);

    // Stamina bar
    const sprintBonus = Math.round((a / 100) * 25);
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '800 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`🏃 AUSDAUER (KLIMMZÜGE): ${a}%`, 34, 258);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(34, 274, w - 68, 28);
    ctx.fillStyle = '#2cf6ff';
    ctx.fillRect(34, 274, ((w - 68) * a) / 100, 28);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Sprint- & Schwimm-Tempo: +${sprintBonus}%`, 34, 324);

    if (s >= 100 && a >= 100) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.font = '900 18px "Segoe UI", Arial, sans-serif';
      ctx.fillText("🏆 CHAMPION VON MUSCLE BEACH '86!", w * 0.5, 358);
    }

    this.texture.needsUpdate = true;
  }
}
