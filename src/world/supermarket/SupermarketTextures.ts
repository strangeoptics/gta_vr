import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import {
  createCanvas,
  getCachedTexture,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

export function create247AwningTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-247-awning', () => {
    const [c, ctx] = createCanvas(1024, 144);
    ctx.fillStyle = '#147b43';
    ctx.fillRect(0, 0, 1024, 144);

    const fy = 8;
    const fh = 128;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, fy, 1016, fh);

    const draw247Badge = (bx: number) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, fy + 6, 128, fh - 12);
      ctx.font = 'italic 900 66px Impact, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f97316';
      ctx.fillText('2', bx + 28, fy + fh * 0.52);
      ctx.fillStyle = '#dc2626';
      ctx.fillText('4', bx + 64, fy + fh * 0.52);
      ctx.fillStyle = '#16a34a';
      ctx.fillText('7', bx + 100, fy + fh * 0.52);
    };

    draw247Badge(12);
    draw247Badge(884);

    const drawDayNight = (sx: number) => {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(sx, fy + 6, 108, fh - 12);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx + 30, fy + 48, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + 78, fy + 48, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#147b43';
      ctx.beginPath();
      ctx.arc(sx + 85, fy + 43, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DAY   NIGHT', sx + 54, fy + 98);
    };

    drawDayNight(150);
    drawDayNight(766);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S U P E R M A R K E T', 512, fy + fh * 0.53);

    return makeCanvasTexture(c);
  });
}

export function create247WindowBadgeTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-247-window-badge', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#135c34';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 244, 116);

    ctx.font = 'italic 900 58px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f97316';
    ctx.fillText('2', 82, 54);
    ctx.fillStyle = '#ef4444';
    ctx.fillText('4', 126, 54);
    ctx.fillStyle = '#4ade80';
    ctx.fillText('7', 170, 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText('SUPERMARKET', 128, 100);
    return makeCanvasTexture(c);
  });
}

export function create247PromoPosterTexture(variant: number): THREE.CanvasTexture {
  return getCachedTexture(`supermarket-promo-poster-${variant}`, () => {
    const [c, ctx] = createCanvas(192, 256);
    const configs = [
      {
        bg: '#0c4a6e',
        border: '#38bdf8',
        top: 'ICE COLD',
        sub: 'eCOLA 6-PACK',
        price: '$2.49',
        badge: '#ef4444',
      },
      {
        bg: '#7c2d12',
        border: '#facc15',
        top: 'FRESH HOT',
        sub: 'COFFEE & DONUT',
        price: '$1.25',
        badge: '#f59e0b',
      },
      {
        bg: '#14532d',
        border: '#4ade80',
        top: '24/7 DEALS',
        sub: 'CHIPS & SNACKS',
        price: '2/$3',
        badge: '#f97316',
      },
      {
        bg: '#4c1d95',
        border: '#f472b6',
        top: 'NEON SLUSH',
        sub: 'CHERRY · BLUE',
        price: '99¢',
        badge: '#06b6d4',
      },
    ];
    const cfg = configs[variant % configs.length];

    ctx.fillStyle = cfg.bg;
    ctx.fillRect(0, 0, 192, 256);
    ctx.strokeStyle = cfg.border;
    ctx.lineWidth = 7;
    ctx.strokeRect(7, 7, 178, 242);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cfg.top, 96, 44);

    ctx.fillStyle = cfg.border;
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText(cfg.sub, 96, 70);

    // Starburst price badge
    ctx.fillStyle = cfg.badge;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? 56 : 42;
      const a = (i * Math.PI) / 8;
      const px = 96 + Math.cos(a) * r;
      const py = 148 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Impact, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.price, 96, 150);

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('24/7 PALM CITY', 96, 234);

    return makeCanvasTexture(c);
  });
}

export function createOpen24NeonTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-open-24-neon', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, 256, 128);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 240, 112);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff3b6b';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff5a82';
    ctx.font = '900 50px Impact, Arial, sans-serif';
    ctx.fillText('OPEN', 128, 48);

    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#67e8f9';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText('24 HOURS', 128, 94);
    ctx.shadowBlur = 0;

    return makeCanvasTexture(c);
  });
}

export function create247ShelfTexture(seed: number, theme: 'snacks' | 'grocery' | 'household'): THREE.CanvasTexture {
  return getCachedTexture(`supermarket-shelf-v2-${seed}-${theme}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(seed);

    // Light perforated pegboard backing
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(100,116,139,0.22)';
    for (let y = 12; y < 512; y += 16) {
      for (let x = 12; x < 512; x += 16) {
        ctx.fillRect(x, y, 3, 3);
      }
    }

    const palettes: Record<typeof theme, string[]> = {
      snacks: ['#ef4444', '#f59e0b', '#facc15', '#ec4899', '#f97316', '#8b5cf6', '#22c55e'],
      grocery: ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#eab308', '#0284c7', '#b45309'],
      household: ['#0ea5e9', '#14b8a6', '#6366f1', '#f43f5e', '#84cc16', '#f59e0b', '#38bdf8'],
    };
    const colors = palettes[theme];

    const rows = 4;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      // Dark shadow under shelf
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(0, y, 512, 12);

      // Products along shelf
      let x = 8;
      while (x < 498) {
        const bw = 24 + Math.floor(rand() * 28);
        const bh = 44 + Math.floor(rand() * 44);
        const w = Math.min(bw, 502 - x);
        const col = colors[Math.floor(rand() * colors.length)];
        const py = y + rh - 14 - bh;

        ctx.fillStyle = col;
        ctx.fillRect(x, py, w, bh);
        // Side highlight & label band
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, py, 4, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.fillRect(x + 3, py + Math.floor(bh * 0.22), Math.max(6, w - 6), Math.max(8, Math.floor(bh * 0.28)));
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x + 6, py + Math.floor(bh * 0.32), Math.max(4, w - 12), 4);
        x += bw + 4;
      }

      // Metal shelf lip + yellow price rail
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, y + rh - 14, 512, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, y + rh - 11, 512, 7);
      // Individual price tags
      ctx.fillStyle = '#dc2626';
      for (let tx = 14; tx < 496; tx += 46) {
        ctx.fillRect(tx, y + rh - 11, 18, 7);
      }
    }
    return makeCanvasTexture(c, 2, 1);
  });
}

export function create247CoolerTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-cooler-v2', () => {
    const [c, ctx] = createCanvas(1024, 512);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 1024, 512);

    const doors = 6;
    const dw = 1024 / doors;
    const doorThemes = [
      ['#ef4444', '#dc2626', '#f87171', '#ef4444'], // Cola
      ['#22c55e', '#16a34a', '#84cc16', '#4ade80'], // Lemon-lime / Energy
      ['#f97316', '#facc15', '#fb923c', '#eab308'], // Juice / Citrus
      ['#38bdf8', '#0ea5e9', '#60a5fa', '#bae6fd'], // Water / Sports
      ['#f8fafc', '#e2e8f0', '#fef08a', '#bae6fd'], // Milk & Dairy
      ['#b45309', '#d97706', '#15803d', '#ca8a04'], // Beer 6-packs
    ];

    for (let d = 0; d < doors; d++) {
      const x0 = d * dw + 6;
      const innerW = dw - 12;

      // Chilled backlit interior
      const grad = ctx.createLinearGradient(x0, 16, x0, 496);
      grad.addColorStop(0, '#eff6ff');
      grad.addColorStop(1, '#bfdbfe');
      ctx.fillStyle = grad;
      ctx.fillRect(x0, 16, innerW, 480);

      const cols = doorThemes[d];
      for (let row = 0; row < 5; row++) {
        const ry = 32 + row * 90;
        // Wire rack shelf + price strip
        ctx.fillStyle = '#334155';
        ctx.fillRect(x0 + 4, ry + 70, innerW - 8, 7);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(x0 + 6, ry + 71, innerW - 12, 4);

        const count = d >= 4 ? 5 : 7;
        const step = (innerW - 16) / count;
        for (let b = 0; b < count; b++) {
          const bx = x0 + 8 + b * step;
          const bw = Math.max(10, step - 4);
          const bh = row === 4 ? 54 : 46;
          const col = cols[(row + b) % cols.length];
          ctx.fillStyle = col;
          ctx.fillRect(bx, ry + 70 - bh, bw, bh);
          // Bottle neck / cap
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx + bw * 0.25, ry + 70 - bh - 7, bw * 0.5, 7);
          // Label stripe
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(bx + 2, ry + 70 - bh * 0.58, bw - 4, bh * 0.22);
        }
      }

      // Subtle glass sheen diagonal
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(x0, 16);
      ctx.lineTo(x0 + innerW * 0.45, 16);
      ctx.lineTo(x0, 260);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 6;
      ctx.strokeRect(x0, 16, innerW, 480);
    }
    return makeCanvasTexture(c);
  });
}

export function createCoolerHeaderTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-cooler-header', () => {
    const [c, ctx] = createCanvas(1024, 96);
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(0.5, '#15803d');
    grad.addColorStop(1, '#0369a1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 96);

    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, 1024, 8);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 88, 1024, 8);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ICE COLD DRINKS   ·   SODA   ·   JUICE   ·   DAIRY   ·   BEER', 512, 50);

    return makeCanvasTexture(c);
  });
}

export function createDepartmentSignTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  return getCachedTexture(`supermarket-dept-${title}-${accentHex}`, () => {
    const [c, ctx] = createCanvas(512, 128);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 112, 512, 16);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 54);

    ctx.fillStyle = '#fde68a';
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText(subtitle, 256, 94);

    return makeCanvasTexture(c);
  });
}

export function createMagazineRackTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-magazine-rack', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 256);

    const titles = [
      { name: 'VICE', bg: '#ec4899', fg: '#ffffff' },
      { name: 'TURBO', bg: '#ef4444', fg: '#facc15' },
      { name: 'PALM', bg: '#06b6d4', fg: '#ffffff' },
      { name: 'SURF', bg: '#f59e0b', fg: '#0f172a' },
      { name: 'SYNTH', bg: '#8b5cf6', fg: '#67e8f9' },
      { name: 'NEWS', bg: '#f8fafc', fg: '#dc2626' },
    ];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 6; col++) {
        const t = titles[(col + row * 3) % titles.length];
        const x = 10 + col * 83;
        const y = 10 + row * 124;
        ctx.fillStyle = t.bg;
        ctx.fillRect(x, y, 74, 112);
        ctx.fillStyle = t.fg;
        ctx.font = '900 18px Impact, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(t.name, x + 37, y + 26);
        ctx.fillStyle = 'rgba(15,23,42,0.35)';
        ctx.fillRect(x + 8, y + 36, 58, 52);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(x + 8, y + 94, 42, 6);
      }
    }
    return makeCanvasTexture(c);
  });
}

export function createAtmScreenTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-atm-screen', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 240);

    ctx.fillStyle = '#facc15';
    ctx.font = '900 28px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PALM BANK', 128, 52);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 20px monospace';
    ctx.fillText('24H CASH ATM', 128, 92);

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(36, 126, 184, 38);
    ctx.fillStyle = '#052e16';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('INSERT CARD', 128, 151);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 15px monospace';
    ctx.fillText('FAST CASH · $20 · $50', 128, 210);
    return makeCanvasTexture(c);
  });
}

export function createIceChestTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-ice-chest', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillRect(0, 214, 512, 42);

    // Icicles along top band
    ctx.fillStyle = '#38bdf8';
    for (let x = 16; x < 500; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 42);
      ctx.lineTo(x + 24, 42);
      ctx.lineTo(x + 12, 74);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#0369a1';
    ctx.font = '900 104px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('I C E', 256, 134);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText('CRYSTAL CLEAR · 10 LB BAGS', 256, 236);
    return makeCanvasTexture(c);
  });
}

export function createNewspaperBoxTexture(title: string, bgHex: string, accentHex: string): THREE.CanvasTexture {
  return getCachedTexture(`supermarket-newsbox-${title}`, () => {
    const [c, ctx] = createCanvas(192, 256);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 192, 256);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(20, 20, 152, 92);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 96, 52);
    ctx.fillStyle = '#475569';
    ctx.fillRect(32, 64, 128, 8);
    ctx.fillRect(32, 78, 96, 8);
    ctx.fillRect(32, 92, 112, 8);

    ctx.fillStyle = accentHex;
    ctx.fillRect(20, 134, 152, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Impact, Arial, sans-serif';
    ctx.fillText('50¢ DAILY', 96, 163);
    return makeCanvasTexture(c);
  });
}

export function createCheckoutBackwallTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-checkout-backwall', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 512, 256);

    // Top LOTTO header
    ctx.fillStyle = '#facc15';
    ctx.fillRect(12, 12, 488, 44);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 30px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LOTTO · TOBACCO · FILM · BATTERIES', 256, 35);

    // Rows of cigarette/film packs
    const packCols = ['#dc2626', '#16a34a', '#2563eb', '#f59e0b', '#f8fafc', '#0f766e', '#ea580c'];
    for (let r = 0; r < 4; r++) {
      const y = 70 + r * 44;
      ctx.fillStyle = '#475569';
      ctx.fillRect(14, y + 34, 484, 5);
      for (let p = 0; p < 16; p++) {
        const px = 18 + p * 30;
        ctx.fillStyle = packCols[(r * 5 + p) % packCols.length];
        ctx.fillRect(px, y + 4, 22, 30);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(px + 2, y + 8, 18, 7);
      }
    }
    return makeCanvasTexture(c);
  });
}

export function createEntranceMatTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-entrance-mat', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 24; y < 236; y += 12) {
      ctx.fillRect(20, y, 216, 4);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 32px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WELCOME 24/7', 128, 128);
    return makeCanvasTexture(c);
  });
}

export function createWallClockTexture(): THREE.CanvasTexture {
  return getCachedTexture('supermarket-wall-clock', () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
      ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
      ctx.stroke();
    }
    // 17:42 Golden Hour hands
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 + 14, 64 + 26);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 - 28, 64 + 18);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(64, 64, 4, 0, Math.PI * 2);
    ctx.fill();

    return makeCanvasTexture(c);
  });
}

export function createStarInlayTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-star-inlay', () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.clearRect(0, 0, 128, 128);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 54 : 22;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = 64 + Math.cos(a) * r;
      const py = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#d96b6b';
    ctx.fill();
    ctx.strokeStyle = '#e5c158';
    ctx.lineWidth = 5;
    ctx.stroke();
    return makeCanvasTexture(c);
  });
}
