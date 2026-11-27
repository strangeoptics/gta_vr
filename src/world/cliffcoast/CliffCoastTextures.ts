import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

/**
 * Stratified golden-ochre & warm umber California/Mediterranean coastal cliff rock texture.
 */
export function getCoastalCliffRockTexture(repeatX = 6, repeatY = 4): THREE.CanvasTexture {
  return getCachedTexture(`cliff-rock-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(860401);

    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0.0, '#9e7d56');
    baseGrad.addColorStop(0.35, '#866746');
    baseGrad.addColorStop(0.7, '#73573c');
    baseGrad.addColorStop(1.0, '#5a4636');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Sedimentary rock strata bands with slight natural dip
    for (let b = 0; b < 34; b++) {
      const y0 = (b / 34) * 512 + (rand() - 0.5) * 10;
      const bh = 6 + rand() * 16;
      const warm = Math.round((rand() - 0.45) * 34);
      ctx.fillStyle = `rgba(${148 + warm}, ${114 + Math.round(warm * 0.72)}, ${78 + Math.round(warm * 0.5)}, 0.42)`;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 32; x <= 512; x += 32) {
        ctx.lineTo(x, y0 + Math.sin(x * 0.025 + b) * 5 + (rand() - 0.5) * 4);
      }
      ctx.lineTo(512, y0 + bh);
      ctx.lineTo(0, y0 + bh);
      ctx.closePath();
      ctx.fill();
    }

    // Cracks, crevices & mineral grain
    ctx.strokeStyle = 'rgba(34, 24, 18, 0.36)';
    for (let f = 0; f < 48; f++) {
      let fx = rand() * 512;
      let fy = rand() * 512;
      ctx.lineWidth = 1 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      for (let s = 0; s < 5; s++) {
        fx += (rand() - 0.42) * 36;
        fy += 14 + rand() * 24;
        ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }

    for (let i = 0; i < 3600; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle =
        rand() > 0.52 ? 'rgba(238, 206, 158, 0.08)' : 'rgba(28, 20, 15, 0.10)';
      ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Architectural board-formed concrete texture (matching the retaining walls & villa volumes).
 */
export function getBoardFormedConcreteTexture(repeatX = 3, repeatY = 2): THREE.CanvasTexture {
  return getCachedTexture(`board-concrete-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(512, 256);
    const rand = createSeededRandom(860402);

    ctx.fillStyle = '#aba69e';
    ctx.fillRect(0, 0, 512, 256);

    const planks = 8;
    const ph = 256 / planks;
    for (let p = 0; p < planks; p++) {
      const shade = Math.round((rand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${168 + shade}, ${163 + shade}, ${155 + shade})`;
      ctx.fillRect(0, p * ph + 1, 512, ph - 2);
      ctx.fillStyle = 'rgba(55, 52, 48, 0.24)';
      ctx.fillRect(0, p * ph, 512, 1.5);
    }

    // Subtle tie-rod cone holes
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 4; col++) {
        const hx = 64 + col * 128;
        const hy = 64 + r * 128;
        ctx.fillStyle = 'rgba(48, 45, 42, 0.42)';
        ctx.beginPath();
        ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(30,28,25,0.055)';
      ctx.fillRect(rand() * 512, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Rich dark Ipe / Teak hardwood plank deck texture (for the poolside sun deck & soffits).
 */
export function getTeakDeckTexture(repeatX = 4, repeatY = 6): THREE.CanvasTexture {
  return getCachedTexture(`teak-deck-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(860403);

    ctx.fillStyle = '#3b261b';
    ctx.fillRect(0, 0, 512, 512);

    const boards = 16;
    const bw = 512 / boards;
    for (let b = 0; b < boards; b++) {
      const x0 = b * bw;
      const tone = Math.round((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${84 + tone}, ${54 + Math.round(tone * 0.65)}, ${37 + Math.round(tone * 0.45)})`;
      ctx.fillRect(x0 + 1.5, 0, bw - 3, 512);

      // Wood grain streaks
      for (let g = 0; g < 18; g++) {
        const gx = x0 + 2 + rand() * (bw - 5);
        ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 88, 58, 0.18)' : 'rgba(32, 18, 10, 0.22)';
        ctx.fillRect(gx, rand() * 420, 1.4, 40 + rand() * 90);
      }

      // Dark plank seam
      ctx.fillStyle = '#1e120c';
      ctx.fillRect(x0, 0, 2, 512);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Warm cream-ivory Travertine stone tile texture for Villa floors & covered Lanai.
 */
export function getTravertineTileTexture(repeatX = 5, repeatY = 5): THREE.CanvasTexture {
  return getCachedTexture(`travertine-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(860404);

    ctx.fillStyle = '#dfd4c1';
    ctx.fillRect(0, 0, 512, 512);

    const cells = 4;
    const sz = 512 / cells;
    for (let r = 0; r < cells; r++) {
      for (let col = 0; col < cells; col++) {
        const d = Math.round((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${224 + d}, ${212 + d}, ${193 + d})`;
        ctx.fillRect(col * sz + 2, r * sz + 2, sz - 4, sz - 4);

        // Soft mineral veining
        ctx.strokeStyle = 'rgba(168, 150, 126, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const vy = r * sz + 24 + rand() * (sz - 48);
        ctx.moveTo(col * sz + 4, vy);
        ctx.bezierCurveTo(
          col * sz + sz * 0.35,
          vy - 8 + rand() * 16,
          col * sz + sz * 0.7,
          vy - 8 + rand() * 16,
          (col + 1) * sz - 4,
          vy + (rand() - 0.5) * 10
        );
        ctx.stroke();
      }
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Dark slate architectural driveway & parking forecourt texture.
 */
export function getSlateForecourtTexture(repeatX = 5, repeatY = 12): THREE.CanvasTexture {
  return getCachedTexture(`slate-forecourt-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(860405);

    ctx.fillStyle = '#474c54';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(28, 31, 36, 0.32)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 256; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(256, g);
      ctx.stroke();
    }

    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(15,18,22,0.06)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Carrara white marble with grey-gold veining for the luxury kitchen island & Master Spa Bath.
 */
export function getCarraraMarbleTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getCachedTexture(`carrara-marble-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(860406);

    ctx.fillStyle = '#f2efe9';
    ctx.fillRect(0, 0, 256, 256);

    for (let v = 0; v < 14; v++) {
      ctx.strokeStyle =
        v % 4 === 0 ? 'rgba(186, 154, 98, 0.24)' : 'rgba(120, 126, 136, 0.26)';
      ctx.lineWidth = 1 + rand() * 2.2;
      ctx.beginPath();
      let x = rand() * 60;
      let y = rand() * 256;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += 45 + rand() * 30;
        y += (rand() - 0.45) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Luxury Real-Estate Sign & Intercom Plaque ("ROCA LUXURY ESTATES · CLIFFSIDE VILLA · $5.000").
 */
export function getVillaRealtySignTexture(rented: boolean): THREE.CanvasTexture {
  return getCachedTexture(`villa-realty-sign-${rented ? 'owned' : 'for-rent'}`, () => {
    const [c, ctx] = createCanvas(512, 256);

    ctx.fillStyle = '#12151c';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.strokeStyle = rented ? '#34d399' : '#2cf6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 216);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#d4af37';
    ctx.font = '700 20px "Segoe UI", sans-serif';
    ctx.fillText('ROCA LUXURY ESTATES · PALM CITY', 256, 52);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 40px "Segoe UI", sans-serif';
    ctx.fillText('CLIFFSIDE VILLA', 256, 106);

    ctx.fillStyle = rented ? '#4ade80' : '#ff5fa2';
    ctx.font = '800 28px "Segoe UI", sans-serif';
    ctx.fillText(
      rented ? '✓ PRIVATBESITZ · VERMIETET' : 'ZU VERMIETEN · $5.000',
      256,
      162
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 17px "Segoe UI", sans-serif';
    ctx.fillText('INFINITY-POOL · WAFFENKAMMER · 4 STELLPLÄTZE', 256, 208);

    return makeCanvasTexture(c, 1, 1);
  });
}

/**
 * Large 1980s Sunset Coast Modern Canvas Painting for the Villa Foyer & Master Suite.
 */
export function getVillaCanvasArtTexture(): THREE.CanvasTexture {
  return getCachedTexture('villa-sunset-art-86', () => {
    const [c, ctx] = createCanvas(512, 256);

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#18143b');
    grad.addColorStop(0.45, '#8a2b6b');
    grad.addColorStop(0.76, '#ff7348');
    grad.addColorStop(1.0, '#123e54');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Sun disc
    ctx.fillStyle = '#ffd67a';
    ctx.beginPath();
    ctx.arc(176, 132, 48, 0, Math.PI * 2);
    ctx.fill();

    // Horizon ocean shimmer bars
    ctx.fillStyle = '#123e54';
    ctx.fillRect(0, 168, 512, 88);
    ctx.fillStyle = '#ffae5c';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(128 + i * 6, 174 + i * 11, 96 - i * 12, 4);
    }

    // Abstract coastal mountain silhouette
    ctx.fillStyle = '#1a1528';
    ctx.beginPath();
    ctx.moveTo(260, 168);
    ctx.lineTo(355, 86);
    ctx.lineTo(430, 118);
    ctx.lineTo(512, 62);
    ctx.lineTo(512, 168);
    ctx.closePath();
    ctx.fill();

    return makeCanvasTexture(c, 1, 1);
  });
}
