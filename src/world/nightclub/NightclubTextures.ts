import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

/** Dark architectural poured concrete for modern club exterior */
export function getClubConcreteTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-dark-concrete', () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(8611);
    ctx.fillStyle = '#1e2028';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle form-tie concrete panel grid
    ctx.strokeStyle = 'rgba(10, 11, 16, 0.55)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 0; x < 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }

    // Form tie-holes & fine matte grain
    ctx.fillStyle = '#12141a';
    for (let y = 64; y < 512; y += 128) {
      for (let x = 64; x < 512; x += 128) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 3);
    }
    return makeCanvasTexture(c, 4, 2);
  });
}

/** Ribbed black acoustic wall cladding for interior soundproofing */
export function getAcousticPanelTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-acoustic-panel', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#12131a';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = '#1b1d28';
      ctx.fillRect(x, 0, 10, 256);
      ctx.fillStyle = '#090a0f';
      ctx.fillRect(x + 10, 0, 6, 256);
    }
    // Horizontal seam
    ctx.fillStyle = '#07080d';
    ctx.fillRect(0, 126, 256, 4);
    return makeCanvasTexture(c, 6, 3);
  });
}

/** Glossy dark terrazzo / polished club dancefloor tiles */
export function getDancefloorTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-dancefloor', () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(8642);
    ctx.fillStyle = '#10121c';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(44, 246, 255, 0.14)';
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
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 62, 157, 0.05)' : 'rgba(44, 246, 255, 0.05)';
      ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
    }
    return makeCanvasTexture(c, 5, 5);
  });
}

/** Cool restroom ceramic tile texture */
export function getRestroomTileTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-restroom-tile', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#b9cbd4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#6c7e88';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    return makeCanvasTexture(c, 4, 2);
  });
}

/** Glowing 80s neon marquee sign for "CLUB ECLIPSE" */
export function getClubMarqueeTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-eclipse-marquee', () => {
    const [c, ctx] = createCanvas(1024, 256);
    ctx.fillStyle = '#090712';
    ctx.fillRect(0, 0, 1024, 256);

    // Outer neon border
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 996, 228);
    ctx.strokeStyle = '#ff2ea6';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, 972, 204);

    // Eclipse ring emblem on left
    ctx.save();
    ctx.translate(120, 128);
    ctx.strokeStyle = '#ff2ea6';
    ctx.lineWidth = 10;
    ctx.shadowColor = '#ff2ea6';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#090712';
    ctx.beginPath();
    ctx.arc(10, -4, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Main title
    ctx.font = '900 96px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#2cf6ff';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#e8ffff';
    ctx.fillText('CLUB ECLIPSE', 570, 104);

    // Subtitle
    ctx.font = '700 32px "Segoe UI", Arial, sans-serif';
    ctx.shadowColor = '#ff2ea6';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff8ed4';
    ctx.fillText('NIGHTCLUB  ·  VIP LOUNGE  ·  LIVE DJ', 570, 188);

    return makeCanvasTexture(c);
  });
}

/** VIP neon sign texture */
export function getVipSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-vip-sign', () => {
    const [c, ctx] = createCanvas(512, 160);
    ctx.fillStyle = '#0d0914';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 140);
    ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#ffe7b3';
    ctx.fillText('★ V.I.P. ★', 256, 82);
    return makeCanvasTexture(c);
  });
}

/** Backlit liquor bottle shelf texture for the Main Bar rear wall */
export function getBottleShelfTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-bottle-shelf', () => {
    const [c, ctx] = createCanvas(512, 256);
    const rand = createSeededRandom(8686);
    ctx.fillStyle = '#120d1c';
    ctx.fillRect(0, 0, 512, 256);

    const shelfYs = [72, 148, 224];
    const bottleColors = ['#ff3e9d', '#2cf6ff', '#ffb347', '#34d399', '#a855f7', '#f87171', '#facc15'];
    for (const sy of shelfYs) {
      // Warm amber backlight glow strip
      const grad = ctx.createLinearGradient(0, sy - 58, 0, sy);
      grad.addColorStop(0, 'rgba(255, 166, 70, 0.05)');
      grad.addColorStop(1, 'rgba(255, 166, 70, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, sy - 58, 512, 58);

      // Bottle silhouettes
      for (let x = 14; x < 498; x += 22) {
        const bh = 32 + rand() * 18;
        const bw = 11 + rand() * 5;
        ctx.fillStyle = bottleColors[Math.floor(rand() * bottleColors.length)];
        ctx.fillRect(x, sy - bh, bw, bh - 4);
        ctx.fillRect(x + bw * 0.3, sy - bh - 12, bw * 0.4, 12);
        // Label highlight
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(x + 2, sy - bh * 0.62, bw - 4, 8);
      }

      // Shelf plank
      ctx.fillStyle = '#2a2235';
      ctx.fillRect(0, sy - 4, 512, 6);
    }
    return makeCanvasTexture(c, 3, 1);
  });
}

/** Gritty Skidrow-transition graffiti panel for the north alley wall */
export function getAlleyGraffitiTexture(): THREE.CanvasTexture {
  return getCachedTexture('club-alley-graffiti', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#25262e';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = 'rgba(255, 62, 157, 0.28)';
    ctx.beginPath();
    ctx.ellipse(160, 130, 110, 55, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(44, 246, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(360, 125, 100, 50, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '900 72px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#09090d';
    ctx.lineWidth = 8;
    ctx.fillStyle = '#ff3e9d';
    ctx.strokeText('ECLIPSE 86', 256, 115);
    ctx.fillText('ECLIPSE 86', 256, 115);

    ctx.font = '700 28px monospace';
    ctx.fillStyle = '#2cf6ff';
    ctx.fillText('NO ENTRY · STAFF ONLY', 256, 192);
    return makeCanvasTexture(c);
  });
}
