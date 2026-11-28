import * as THREE from 'three';
import { createCanvas, getCachedTexture } from '../kit/MaterialLibrary';

export const VHS_ATLAS_COLS = 4;
export const VHS_ATLAS_ROWS = 3;
export const VHS_ATLAS_COUNT = VHS_ATLAS_COLS * VHS_ATLAS_ROWS; // 12 distinct 80s movie parody covers!

interface CoverCellSpec {
  readonly titleTop: string;
  readonly titleBot: string;
  readonly badge: string;
  readonly bgTop: string;
  readonly bgBot: string;
  readonly accent: string;
  readonly secondary: string;
  readonly motif:
    | 'cobra'
    | 'delorean'
    | 'shark'
    | 'karate'
    | 'terminator'
    | 'pier'
    | 'topsurf'
    | 'palmscop'
    | 'ghost'
    | 'tower'
    | 'gremlins'
    | 'lifeguard';
}

const COVER_SPECS: readonly CoverCellSpec[] = [
  // Row 0 — Rentable Hero Parodies 1..4
  {
    titleTop: 'COBRA',
    titleBot: "COPS '86",
    badge: 'ACTION',
    bgTop: '#190a38',
    bgBot: '#7a1954',
    accent: '#ff3e9d',
    secondary: '#2cf6ff',
    motif: 'cobra',
  },
  {
    titleTop: 'ZURÜCK ZUM',
    titleBot: 'STRAND',
    badge: 'SCI-FI',
    bgTop: '#0a183b',
    bgBot: '#294880',
    accent: '#ff9c38',
    secondary: '#38bdf8',
    motif: 'delorean',
  },
  {
    titleTop: 'DER WEISSE',
    titleBot: 'NEON-HAI IV',
    badge: 'THRILLER',
    bgTop: '#061a2e',
    bgBot: '#10546b',
    accent: '#2cf6ff',
    secondary: '#ff3e9d',
    motif: 'shark',
  },
  {
    titleTop: 'LASER',
    titleBot: "KARATE '86",
    badge: 'KUNG FU',
    bgTop: '#2b0b38',
    bgBot: '#8c2246',
    accent: '#facc15',
    secondary: '#ff3e9d',
    motif: 'karate',
  },
  // Row 1 — Rentable Hero Parodies 5..6 + 2 Bonus 80s Parodies
  {
    titleTop: 'STAHL-',
    titleBot: 'TERMINATOR',
    badge: 'CYBORG',
    bgTop: '#16070c',
    bgBot: '#4a1020',
    accent: '#ff2a4b',
    secondary: '#cbd5e1',
    motif: 'terminator',
  },
  {
    titleTop: 'FREITAG AM',
    titleBot: 'PALM PIER',
    badge: 'HORROR',
    bgTop: '#091412',
    bgBot: '#1f362c',
    accent: '#4ade80',
    secondary: '#a855f7',
    motif: 'pier',
  },
  {
    titleTop: 'TOP SURF',
    titleBot: 'MAVERICK',
    badge: 'ACTION',
    bgTop: '#241438',
    bgBot: '#b84b2c',
    accent: '#ffd166',
    secondary: '#38bdf8',
    motif: 'topsurf',
  },
  {
    titleTop: 'BEVERLY',
    titleBot: 'PALMS COP',
    badge: 'KOMÖDIE',
    bgTop: '#0f2836',
    bgBot: '#1f6e78',
    accent: '#ffae42',
    secondary: '#ff3e9d',
    motif: 'palmscop',
  },
  // Row 2 — 4 More Decorative 80s B-Movie Parodies
  {
    titleTop: 'GHOST-',
    titleBot: 'SURFER',
    badge: 'KULT',
    bgTop: '#110d2e',
    bgBot: '#184a36',
    accent: '#4ade80',
    secondary: '#ff3e9d',
    motif: 'ghost',
  },
  {
    titleTop: 'STIRB',
    titleBot: 'AM STRAND',
    badge: 'ACTION',
    bgTop: '#1c0f18',
    bgBot: '#8f3018',
    accent: '#ff8c38',
    secondary: '#fde047',
    motif: 'tower',
  },
  {
    titleTop: 'GREMLINS',
    titleBot: 'IM HOTEL',
    badge: 'GRUSEL',
    bgTop: '#140c29',
    bgBot: '#381e5c',
    accent: '#a3e635',
    secondary: '#f472b6',
    motif: 'gremlins',
  },
  {
    titleTop: 'ROBO-',
    titleBot: 'LIFEGUARD',
    badge: 'SCI-FI',
    bgTop: '#0c1c36',
    bgBot: '#1f4e78',
    accent: '#38bdf8',
    secondary: '#f43f5e',
    motif: 'lifeguard',
  },
];

function drawCoverMotif(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spec: CoverCellSpec
): void {
  const cx = x + w * 0.5;
  const cy = y + h * 0.54;

  ctx.save();
  // Retro sunset sun disc behind most 80s covers
  if (spec.motif === 'cobra' || spec.motif === 'karate' || spec.motif === 'topsurf' || spec.motif === 'palmscop') {
    const sunGrad = ctx.createLinearGradient(cx, cy - 58, cx, cy + 40);
    sunGrad.addColorStop(0, '#ffe066');
    sunGrad.addColorStop(0.55, '#ff7b47');
    sunGrad.addColorStop(1, '#ff2e88');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 52, 0, Math.PI * 2);
    ctx.fill();
    // Horizontal VHS sunset cutouts
    ctx.fillStyle = spec.bgBot;
    for (let s = 0; s < 4; s++) {
      ctx.fillRect(cx - 56, cy + 4 + s * 11, 112, 3 + s);
    }
  }

  switch (spec.motif) {
    case 'cobra': {
      // Iconic 80s mirror sunglasses + sports car silhouette
      ctx.fillStyle = '#0e0b1a';
      ctx.fillRect(cx - 58, cy - 28, 48, 28);
      ctx.fillRect(cx + 10, cy - 28, 48, 28);
      ctx.fillRect(cx - 10, cy - 22, 20, 6);
      ctx.fillStyle = spec.secondary;
      ctx.fillRect(cx - 54, cy - 24, 40, 8);
      ctx.fillRect(cx + 14, cy - 24, 40, 8);
      ctx.fillStyle = '#f4f7fb';
      ctx.beginPath();
      ctx.moveTo(cx - 64, cy + 48);
      ctx.lineTo(cx - 34, cy + 24);
      ctx.lineTo(cx + 34, cy + 24);
      ctx.lineTo(cx + 64, cy + 48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = spec.accent;
      ctx.fillRect(cx - 54, cy + 36, 18, 6);
      ctx.fillRect(cx + 36, cy + 36, 18, 6);
      break;
    }
    case 'delorean': {
      // Lightning bolt + silver wedge car + flame streaks
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx + 42, cy - 68);
      ctx.lineTo(cx + 8, cy - 18);
      ctx.lineTo(cx + 26, cy - 14);
      ctx.lineTo(cx - 14, cy + 24);
      ctx.stroke();
      ctx.fillStyle = '#ff9c38';
      ctx.fillRect(x + 14, cy + 42, w - 28, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x + 22, cy + 52, w - 44, 5);
      ctx.fillStyle = '#d6dee8';
      ctx.beginPath();
      ctx.moveTo(cx - 62, cy + 40);
      ctx.lineTo(cx - 26, cy + 8);
      ctx.lineTo(cx + 36, cy + 8);
      ctx.lineTo(cx + 66, cy + 32);
      ctx.lineTo(cx + 66, cy + 44);
      ctx.lineTo(cx - 62, cy + 44);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shark': {
      // Moonlit ocean + rising shark fin wearing neon pink sunglasses
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx + 44, cy - 42, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(cx - 46, cy + 44);
      ctx.quadraticCurveTo(cx - 12, cy - 58, cx + 28, cy - 42);
      ctx.quadraticCurveTo(cx + 12, cy + 8, cx + 46, cy + 44);
      ctx.closePath();
      ctx.fill();
      // Neon shades on shark fin
      ctx.fillStyle = spec.secondary;
      ctx.fillRect(cx - 18, cy - 14, 18, 12);
      ctx.fillRect(cx + 4, cy - 14, 18, 12);
      ctx.fillRect(cx - 2, cy - 10, 8, 4);
      ctx.fillStyle = '#2cf6ff';
      ctx.fillRect(x + 10, cy + 40, w - 20, 8);
      break;
    }
    case 'karate': {
      // High-kicking martial artist silhouette + pink headband + laser bolt
      ctx.fillStyle = '#12081e';
      ctx.beginPath();
      ctx.arc(cx - 14, cy - 30, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 24, cy - 12, 24, 44);
      // High kick leg
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#12081e';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 20);
      ctx.lineTo(cx + 52, cy - 22);
      ctx.moveTo(cx - 14, cy + 28);
      ctx.lineTo(cx - 32, cy + 62);
      ctx.stroke();
      // Glowing pink headband
      ctx.fillStyle = '#ff3e9d';
      ctx.fillRect(cx - 30, cy - 38, 32, 6);
      ctx.fillRect(cx - 46, cy - 34, 18, 5);
      // Laser impact star
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx + 54, cy - 24, 12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'terminator': {
      // Chrome cyber skull silhouette + glowing red eyes + targeting reticle
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 8, 42, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 26, cy + 24, 52, 24);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(cx - 22 + i * 10, cy + 26, 6, 18);
      }
      ctx.fillStyle = '#ff1e3c';
      ctx.beginPath();
      ctx.arc(cx - 16, cy - 12, 9, 0, Math.PI * 2);
      ctx.arc(cx + 16, cy - 12, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff2a4b';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 56, cy - 58, 112, 114);
      break;
    }
    case 'pier': {
      // Full moon + eerie hockey mask + wooden pier posts
      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.arc(cx, cy - 32, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 6, 30, 38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090f0d';
      ctx.beginPath();
      ctx.arc(cx - 11, cy - 2, 6, 0, Math.PI * 2);
      ctx.arc(cx + 11, cy - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(cx - 13, cy - 4, 4, 4);
      ctx.fillRect(cx + 9, cy - 4, 4, 4);
      break;
    }
    case 'topsurf': {
      // Swept-wing jet flying over neon surfboard
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 54);
      ctx.lineTo(cx + 50, cy - 6);
      ctx.lineTo(cx + 12, cy - 4);
      ctx.lineTo(cx + 18, cy + 16);
      ctx.lineTo(cx - 18, cy + 16);
      ctx.lineTo(cx - 12, cy - 4);
      ctx.lineTo(cx - 50, cy - 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 42, 54, 12, -0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'palmscop': {
      // Gold police star badge + palm silhouette
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PCPD', cx, cy + 8);
      break;
    }
    case 'ghost': {
      // Glowing green retro ghost + prohibition ring
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 30, Math.PI, 0);
      ctx.lineTo(cx + 30, cy + 36);
      ctx.lineTo(cx - 30, cy + 36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ff3e9d';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 44, 0, Math.PI * 2);
      ctx.moveTo(cx - 30, cy - 26);
      ctx.lineTo(cx + 30, cy + 34);
      ctx.stroke();
      break;
    }
    case 'tower': {
      // Skyscraper silhouette + orange explosion burst
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - 24, cy - 42, 48, 96);
      break;
    }
    case 'gremlins': {
      // Pair of mischievous neon eyes + pointy ears
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.moveTo(cx - 58, cy - 28);
      ctx.lineTo(cx - 22, cy - 14);
      ctx.lineTo(cx - 32, cy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 58, cy - 28);
      ctx.lineTo(cx + 22, cy - 14);
      ctx.lineTo(cx + 32, cy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.ellipse(cx - 18, cy, 14, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 18, cy, 14, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.fillRect(cx - 21, cy - 8, 6, 16);
      ctx.fillRect(cx + 15, cy - 8, 6, 16);
      break;
    }
    case 'lifeguard': {
      // Chrome robo-helmet + neon visor + red rescue buoy
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(cx, cy - 12, 34, Math.PI, 0);
      ctx.lineTo(cx + 34, cy + 20);
      ctx.lineTo(cx - 34, cy + 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 28, cy - 16, 56, 12);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(cx - 42, cy + 32, 84, 16);
      break;
    }
  }
  ctx.restore();
}

/**
 * 1024x1024 4x3 procedural 80s VHS Movie Cover Parody Atlas (12 unique covers in 1 draw call).
 */
export function getVhsCoverAtlasTexture(): THREE.CanvasTexture {
  return getCachedTexture('sunset-video-vhs-cover-atlas-v1', () => {
    const W = 1024;
    const H = 1024;
    const cellW = W / VHS_ATLAS_COLS; // 256
    const cellH = H / VHS_ATLAS_ROWS; // 341.33
    const [canvas, ctx] = createCanvas(W, H);

    ctx.fillStyle = '#0e0a1a';
    ctx.fillRect(0, 0, W, H);

    COVER_SPECS.forEach((spec, idx) => {
      const col = idx % VHS_ATLAS_COLS;
      const row = Math.floor(idx / VHS_ATLAS_COLS);
      const x = col * cellW;
      const y = row * cellH;

      const grad = ctx.createLinearGradient(x, y, x, y + cellH);
      grad.addColorStop(0, spec.bgTop);
      grad.addColorStop(1, spec.bgBot);
      ctx.fillStyle = grad;
      ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);

      // Outer VHS slipcase border
      ctx.strokeStyle = spec.accent;
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 8, y + 8, cellW - 16, cellH - 16);

      // Top VHS Hi-Fi Header strip
      ctx.fillStyle = 'rgba(10, 8, 22, 0.85)';
      ctx.fillRect(x + 10, y + 10, cellW - 20, 28);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 13px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('VHS HI-FI', x + 18, y + 29);
      ctx.fillStyle = spec.accent;
      ctx.textAlign = 'right';
      ctx.fillText(spec.badge, x + cellW - 18, y + 29);

      // Artwork center motif
      drawCoverMotif(ctx, x + 12, y + 42, cellW - 24, cellH - 120, spec);

      // Bold 80s movie title banner at bottom
      ctx.fillStyle = 'rgba(10, 6, 20, 0.88)';
      ctx.fillRect(x + 10, y + cellH - 86, cellW - 20, 76);
      ctx.fillStyle = spec.secondary;
      ctx.font = '900 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(spec.titleTop, x + cellW * 0.5, y + cellH - 54);
      ctx.fillStyle = spec.accent;
      ctx.font = '900 26px "Segoe UI", sans-serif';
      ctx.fillText(spec.titleBot, x + cellW * 0.5, y + cellH - 24);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Iconic tilted royal-blue & golden-yellow ticket-stub hero sign ("SUNSET VIDEO"),
 * inspired by classic 1980s/90s corner video store architecture.
 */
export function getTicketStubSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('sunset-video-ticket-stub-v2', () => {
    const [canvas, ctx] = createCanvas(1024, 384);
    ctx.clearRect(0, 0, 1024, 384);

    // Draw classic notched cinema/video ticket-stub silhouette
    const pad = 18;
    const w = 1024 - pad * 2;
    const h = 384 - pad * 2;
    const notchR = 46;

    const traceTicket = (inset: number): void => {
      const x0 = pad + inset;
      const y0 = pad + inset;
      const x1 = pad + w - inset;
      const y1 = pad + h - inset;
      const midY = (y0 + y1) * 0.5;
      const r = Math.max(16, notchR - inset * 0.35);

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y0);
      ctx.lineTo(x1, midY - r);
      ctx.arc(x1, midY, r, -Math.PI * 0.5, Math.PI * 0.5, true);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x0, y1);
      ctx.lineTo(x0, midY + r);
      ctx.arc(x0, midY, r, Math.PI * 0.5, -Math.PI * 0.5, true);
      ctx.closePath();
    };

    // Outer bright golden-yellow ticket rim
    traceTicket(0);
    ctx.fillStyle = '#facc15';
    ctx.fill();

    // Inner royal blue field
    traceTicket(22);
    const blueGrad = ctx.createLinearGradient(0, pad, 0, pad + h);
    blueGrad.addColorStop(0, '#1350cf');
    blueGrad.addColorStop(1, '#0b3696');
    ctx.fillStyle = blueGrad;
    ctx.fill();

    // Crisp inner yellow hairline frame
    traceTicket(38);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Bold condensed 80s golden-yellow lettering
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#071f5e';
    ctx.font = '900 112px "Segoe UI", Impact, sans-serif';
    ctx.fillText('SUNSET VIDEO', 516, 178);

    ctx.fillStyle = '#fde047';
    ctx.fillText('SUNSET VIDEO', 512, 172);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px "Segoe UI", sans-serif';
    ctx.fillText('VHS VERLEIH · 80ER FILME · BE KIND, REWIND!', 512, 266);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Wide royal-blue fascia banner with bold yellow lettering for the storefront frieze.
 */
export function getVideoStoreFacadeSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('sunset-video-blue-fascia-v2', () => {
    const [canvas, ctx] = createCanvas(1024, 192);

    const bg = ctx.createLinearGradient(0, 0, 0, 192);
    bg.addColorStop(0, '#124cc4');
    bg.addColorStop(1, '#0b3696');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 192);

    // Top & bottom bright yellow architectural trim stripes
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 1024, 18);
    ctx.fillRect(0, 174, 1024, 18);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#07205e';
    ctx.font = '900 84px "Segoe UI", Impact, sans-serif';
    ctx.fillText('SUNSET VIDEO · VHS', 516, 100);
    ctx.fillStyle = '#fde047';
    ctx.fillText('SUNSET VIDEO · VHS', 512, 96);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Procedural coastal slate-blue residential apartment block facade (color + warm evening window emissive)
 * sitting directly above the Sunset Video ground-floor storefront.
 */
export function getApartmentBlockFacadeTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const map = getCachedTexture('sunset-video-apt-facade-map-v1', () => {
    const [canvas, ctx] = createCanvas(512, 512);
    // Coastal dusty slate-blue stucco (matching the upper story in the reference photo)
    ctx.fillStyle = '#476f87';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle plaster variation & floor cornice bands
    for (let i = 0; i < 650; i++) {
      const x = (i * 97) % 512;
      const y = (i * 131) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,28,42,0.045)';
      ctx.fillRect(x, y, 16, 8);
    }

    // 3 apartment stories baked cleanly per tile (4 bays across)
    const rows = 3;
    const cols = 4;
    const rowH = 512 / rows;
    const colW = 512 / cols;

    for (let r = 0; r < rows; r++) {
      const y0 = r * rowH;
      // Subtle horizontal plaster ledge between stories
      ctx.fillStyle = '#2d4658';
      ctx.fillRect(0, y0, 512, 8);
      ctx.fillStyle = '#628ea8';
      ctx.fillRect(0, y0 + 8, 512, 4);

      for (let c = 0; c < cols; c++) {
        const x0 = c * colW;
        const wx = x0 + 18;
        const wy = y0 + 34;
        const ww = colW - 36;
        const wh = rowH - 58;

        // Dark charcoal awning overhang above each apartment window
        ctx.fillStyle = '#1f2630';
        ctx.fillRect(wx - 6, wy - 14, ww + 12, 16);
        // Cream window casing
        ctx.fillStyle = '#e7dfd3';
        ctx.fillRect(wx - 4, wy, ww + 8, wh + 6);
        // Window glass (alternating warm lit evening rooms & cool twilight reflections)
        const isLit = (r * 5 + c * 3) % 3 !== 0;
        ctx.fillStyle = isLit ? '#f4c77b' : '#243a4d';
        ctx.fillRect(wx, wy + 4, ww, wh - 2);
        // Dark window mullions
        ctx.fillStyle = '#1e242c';
        ctx.fillRect(wx + ww * 0.5 - 2, wy + 4, 4, wh - 2);
        ctx.fillRect(wx, wy + wh * 0.55, ww, 4);
        // Subtle dark balcony railing bars across lower window portion
        ctx.fillStyle = '#1b2028';
        ctx.fillRect(wx - 4, wy + wh - 20, ww + 8, 4);
        for (let b = 0; b < 5; b++) {
          ctx.fillRect(wx + 6 + b * ((ww - 14) / 4), wy + wh - 20, 3, 24);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 4;
    return tex;
  });

  const emissiveMap = getCachedTexture('sunset-video-apt-facade-emissive-v1', () => {
    const [canvas, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 3;
    const cols = 4;
    const rowH = 256 / rows;
    const colW = 256 / cols;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isLit = (r * 5 + c * 3) % 3 !== 0;
        if (!isLit) continue;
        const wx = c * colW + 9;
        const wy = r * rowH + 19;
        const ww = colW - 18;
        const wh = rowH - 30;
        ctx.fillStyle = '#ffd58a';
        ctx.fillRect(wx, wy, ww, wh);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 2;
    return tex;
  });

  return { map, emissiveMap };
}

/**
 * 1980s Video Store dark geometric carpet (low brightness/emissive for bloom safety).
 */
export function getVideoStoreCarpetTexture(): THREE.CanvasTexture {
  return getCachedTexture('sunset-video-carpet-v1', () => {
    const [canvas, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#181432';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle woven speckles
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 8) {
        if ((x + y) % 16 === 0) ctx.fillRect(x, y, 4, 4);
      }
    }

    // Retro 80s geometric confetti accents (teal, magenta, gold)
    const accents = ['#2cf6ff', '#ff3e9d', '#facc15'];
    for (let i = 0; i < 24; i++) {
      const px = (i * 53 + 19) % 236;
      const py = (i * 89 + 27) % 236;
      ctx.fillStyle = accents[i % accents.length];
      ctx.globalAlpha = 0.28;
      if (i % 3 === 0) {
        ctx.fillRect(px, py, 14, 3);
      } else if (i % 3 === 1) {
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(px, py - 5);
        ctx.lineTo(px + 6, py + 5);
        ctx.lineTo(px - 6, py + 5);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 8);
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Overhead neon aisle sign texture (e.g. "ACTION & COPS", "SCI-FI & CYBER", "HORROR").
 */
export function getVideoStoreAisleSignTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `sunset-video-aisle-${title}-${accentHex}`;
  return getCachedTexture(key, () => {
    const [canvas, ctx] = createCanvas(512, 128);
    ctx.fillStyle = '#120c24';
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.textAlign = 'center';
    ctx.fillStyle = accentHex;
    ctx.font = '900 40px "Segoe UI", sans-serif';
    ctx.fillText(title, 256, 62);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px "Segoe UI", sans-serif';
    ctx.fillText(subtitle, 256, 98);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

export function getSidewalkAFrameTexture(): THREE.CanvasTexture {
  return getCachedTexture('sunset-video-aframe-v1', () => {
    const [canvas, ctx] = createCanvas(256, 384);
    ctx.fillStyle = '#160c2e';
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 364);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 216, 344);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 26px "Segoe UI", sans-serif';
    ctx.fillText('★ NEUHEITEN ★', 128, 66);

    ctx.fillStyle = '#ff6ab5';
    ctx.font = '900 32px "Segoe UI", sans-serif';
    ctx.fillText('SUNSET', 128, 122);
    ctx.fillText('VIDEO', 128, 158);

    ctx.fillStyle = '#2cf6ff';
    ctx.font = '800 22px "Segoe UI", sans-serif';
    ctx.fillText('VHS AB $10', 128, 212);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 17px "Segoe UI", sans-serif';
    ctx.fillText('• COBRA COPS \'86', 128, 258);
    ctx.fillText('• NEON-HAI IV', 128, 286);
    ctx.fillText('• LASER-KARATE', 128, 314);

    ctx.fillStyle = '#facc15';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('FÜR DEINEN SAFE-SPACE-TV!', 128, 348);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

export function getReturnDropBoxTexture(): THREE.CanvasTexture {
  return getCachedTexture('sunset-video-return-box-v1', () => {
    const [canvas, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 240);

    // Metal drop slot
    ctx.fillStyle = '#090d16';
    ctx.fillRect(36, 98, 184, 34);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 98, 184, 34);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText('24H RÜCKGABE', 128, 52);
    ctx.fillStyle = '#7bf5ff';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('VHS EINWURF', 128, 80);

    ctx.fillStyle = '#ff6ab5';
    ctx.font = '900 20px "Segoe UI", sans-serif';
    ctx.fillText('BE KIND, REWIND!', 128, 186);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14px "Segoe UI", sans-serif';
    ctx.fillText('Bitte vor Rückgabe spulen', 128, 214);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}
