import * as THREE from 'three';
import {
  createCanvas,
  getCachedTexture,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

/**
 * Weathered concrete parking deck texture with subtle tire tracks & expansion joints.
 */
export function getConcreteDeckTexture(): THREE.CanvasTexture {
  return getCachedTexture('parking-concrete-deck-v1', () => {
    const [c, ctx] = createCanvas(512, 512);
    ctx.fillStyle = '#5c5a63';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concrete aggregate noise
    for (let i = 0; i < 3600; i++) {
      const x = (i * 97) % 512;
      const y = (i * 53) % 512;
      const light = i % 3 === 0;
      ctx.fillStyle = light ? 'rgba(210, 206, 218, 0.09)' : 'rgba(28, 26, 34, 0.11)';
      ctx.fillRect(x, y, 3, 3);
    }

    // Concrete expansion grid lines
    ctx.strokeStyle = 'rgba(30, 28, 36, 0.35)';
    ctx.lineWidth = 3;
    for (let p = 0; p <= 512; p += 128) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }

    // Subtle dark oil stains / tire scuffs
    ctx.fillStyle = 'rgba(24, 22, 30, 0.14)';
    ctx.fillRect(150, 0, 26, 512);
    ctx.fillRect(336, 0, 26, 512);

    const tex = makeCanvasTexture(c, 6, 6);
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Ribbed 1980s concrete facade texture for exterior parapets & stair tower.
 */
export function getBrutalistConcreteTexture(): THREE.CanvasTexture {
  return getCachedTexture('parking-brutalist-wall-v1', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#b9b2a8';
    ctx.fillRect(0, 0, 256, 256);

    // Vertical fluted ribs
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(255, 250, 244, 0.14)';
      ctx.fillRect(x, 0, 5, 256);
      ctx.fillStyle = 'rgba(54, 48, 56, 0.16)';
      ctx.fillRect(x + 11, 0, 4, 256);
    }

    // Horizontal formwork seam
    ctx.fillStyle = 'rgba(48, 42, 50, 0.22)';
    ctx.fillRect(0, 126, 256, 4);

    const tex = makeCanvasTexture(c, 4, 1);
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Glowing 80s Miami rooftop neon sign: "SUNSET PARKHAUS '86".
 */
export function getRooftopSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('parking-rooftop-sign-v1', () => {
    const [c, ctx] = createCanvas(1024, 256);
    ctx.fillStyle = '#121324';
    ctx.fillRect(0, 0, 1024, 256);

    // Neon cyan outer border + magenta inner accent
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, 972, 204);

    // Big blue/cyan P badge on left
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(46, 46, 164, 164);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(52, 52, 152, 152);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 132px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 128, 134);

    // Title
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '900 76px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText("SUNSET PARKHAUS '86", 242, 108);

    // Subtitle
    ctx.fillStyle = '#ff7bc2';
    ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
    ctx.fillText('24H GEÖFFNET  ·  4 PARKDECKS  ·  EINFAHRT FREI', 246, 178);

    const tex = makeCanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Entry gantry sign above the West drive-in entrance ("EINFAHRT · FREI").
 */
export function getEntrySignTexture(): THREE.CanvasTexture {
  return getCachedTexture('parking-entry-sign-v1', () => {
    const [c, ctx] = createCanvas(512, 128);
    ctx.fillStyle = '#141724';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(20, 24, 116, 80);
    ctx.fillStyle = '#052e16';
    ctx.font = '900 36px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FREI', 78, 65);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 38px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('PARKHAUS EINFAHRT', 156, 52);

    ctx.fillStyle = '#facc15';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('MAX. HÖHE 3,80 m  ·  SCHRITTTEMPO', 156, 92);

    const tex = makeCanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Per-level painted wall sign ("EG", "EBENE 1", "EBENE 2", "DACHDECK").
 */
export function getLevelBadgeTexture(levelText: string, accentHex: string): THREE.CanvasTexture {
  return getCachedTexture(`parking-level-badge-${levelText}`, () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#1a1d2b';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 110, 256, 18);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(levelText, 128, 66);

    const tex = makeCanvasTexture(c);
    tex.anisotropy = 2;
    return tex;
  });
}
