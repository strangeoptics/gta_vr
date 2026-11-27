import * as THREE from 'three';
import type { FabricPattern } from './PlayerLoadout';

const textureCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateTexture(
  key: string,
  width: number,
  height: number,
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');

  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  textureCache.set(key, tex);
  return tex;
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return a < 1
    ? `rgba(${clamp(r)},${clamp(g)},${clamp(b)},${a})`
    : `rgb(${clamp(r)},${clamp(g)},${clamp(b)})`;
}

/** Deterministic fast hash for grain/weave noise (zero external assets, repeatable). */
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Shared seamless linen / cotton weave bump map.
 */
export function getLinenBumpMap(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'bump:linen',
    128,
    128,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);

      for (let y = 0; y < h; y += 2) {
        const tone = y % 4 === 0 ? 148 : 112;
        ctx.fillStyle = rgbStr(tone, tone, tone, 0.55);
        ctx.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 2) {
        const tone = x % 4 === 0 ? 152 : 108;
        ctx.fillStyle = rgbStr(tone, tone, tone, 0.45);
        ctx.fillRect(x, 0, 1, h);
      }
      for (let i = 0; i < 650; i++) {
        const px = Math.floor(hash2d(i, 1) * w);
        const py = Math.floor(hash2d(i, 2) * h);
        const v = 95 + Math.floor(hash2d(i, 3) * 65);
        ctx.fillStyle = rgbStr(v, v, v, 0.35);
        ctx.fillRect(px, py, 2, 1);
      }
    },
    3,
    3
  );
}

/**
 * Shared diagonal twill / denim weave bump map for trousers.
 */
export function getTwillBumpMap(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'bump:twill',
    128,
    128,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#7e7e7e';
      ctx.fillRect(0, 0, w, h);

      ctx.lineWidth = 1.5;
      for (let i = -h; i < w + h; i += 4) {
        ctx.strokeStyle = i % 8 === 0 ? 'rgba(170,170,170,0.55)' : 'rgba(92,92,92,0.5)';
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
      }
    },
    4,
    4
  );
}

/**
 * Shared vertical hair-strand bump map.
 */
export function getHairBumpMap(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'bump:hair',
    128,
    128,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 2) {
        const v = 86 + Math.floor(hash2d(x, 9) * 84);
        ctx.fillStyle = rgbStr(v, v, v, 0.72);
        ctx.fillRect(x, 0, 1, h);
      }
    },
    2,
    1
  );
}

/**
 * Shared fine leather / sneaker grain bump map.
 */
export function getLeatherBumpMap(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'bump:leather',
    128,
    128,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#828282';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const px = Math.floor(hash2d(i, 11) * w);
        const py = Math.floor(hash2d(i, 12) * h);
        const v = 104 + Math.floor(hash2d(i, 13) * 48);
        ctx.fillStyle = rgbStr(v, v, v, 0.45);
        ctx.fillRect(px, py, 2, 2);
      }
    },
    2,
    2
  );
}

/**
 * Procedural blazer / camp-shirt fabric color map with linen weave, tailoring seam
 * accents, and optional 1980s Miami stripes or tropical palm frond motif.
 */
export function getOuterwearTexture(
  baseHex: number,
  accentHex: number,
  pattern: FabricPattern
): THREE.CanvasTexture {
  const key = `outer:${baseHex.toString(16)}:${accentHex.toString(16)}:${pattern}`;
  return getOrCreateTexture(
    key,
    256,
    256,
    true,
    (ctx, w, h) => {
      const [r, g, b] = hexToRgb(baseHex);
      const [ar, ag, ab] = hexToRgb(accentHex);

      // Base linen fill
      ctx.fillStyle = rgbStr(r, g, b);
      ctx.fillRect(0, 0, w, h);

      // Subtle linen crosshatch texture
      for (let y = 0; y < h; y += 3) {
        const delta = y % 6 === 0 ? 7 : -7;
        ctx.fillStyle = rgbStr(r + delta, g + delta, b + delta, 0.35);
        ctx.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 3) {
        const delta = x % 6 === 0 ? 6 : -6;
        ctx.fillStyle = rgbStr(r + delta, g + delta, b + delta, 0.28);
        ctx.fillRect(x, 0, 1, h);
      }

      if (pattern === 'stripes') {
        // Crisp 1980s Miami resort vertical pinstripes
        for (let x = 0; x < w; x += 16) {
          ctx.fillStyle = rgbStr(ar, ag, ab, 0.42);
          ctx.fillRect(x, 0, 4, h);
          ctx.fillStyle = rgbStr(255, 255, 255, 0.2);
          ctx.fillRect(x + 5, 0, 1.5, h);
        }
      } else if (pattern === 'dirty') {
        // Heavy street grime, mud blotches, sweat stains & worn-out dark patches
        for (let i = 0; i < 28; i++) {
          const sx = hash2d(i, 41) * w;
          const sy = hash2d(i, 42) * h;
          const sr = 10 + hash2d(i, 43) * 34;
          const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
          const dark = i % 3 === 0 ? 'rgba(34,26,18,0.52)' : 'rgba(56,44,32,0.38)';
          grad.addColorStop(0, dark);
          grad.addColorStop(1, 'rgba(34,26,18,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
        // Frayed scuff marks & dirt speckles
        for (let i = 0; i < 420; i++) {
          const px = hash2d(i, 51) * w;
          const py = hash2d(i, 52) * h;
          ctx.fillStyle = i % 4 === 0 ? 'rgba(24,18,12,0.45)' : 'rgba(84,70,52,0.32)';
          ctx.fillRect(px, py, 2 + hash2d(i, 53) * 4, 1 + hash2d(i, 54) * 3);
        }
        // Torn/patched dark streaks
        ctx.strokeStyle = 'rgba(22,16,12,0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const x0 = hash2d(i, 61) * w;
          const y0 = hash2d(i, 62) * h;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + 12 + hash2d(i, 63) * 20, y0 + (hash2d(i, 64) - 0.5) * 14);
          ctx.stroke();
        }
      } else if (pattern === 'tropical') {
        // Stylized 80s Miami palm frond silhouettes (tone-on-tone + accent)
        const fronds: Array<[number, number, number, number]> = [
          [42, 48, 0.3, 1],
          [164, 72, -0.45, 0.92],
          [98, 152, 0.55, 1.05],
          [214, 186, -0.25, 0.95],
          [26, 210, 0.15, 0.85],
        ];
        for (const [fx, fy, rot, sc] of fronds) {
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(rot);
          ctx.scale(sc, sc);
          ctx.strokeStyle = rgbStr(ar, ag, ab, 0.55);
          ctx.fillStyle = rgbStr(ar, ag, ab, 0.36);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-26, 10);
          ctx.quadraticCurveTo(0, -14, 28, 6);
          ctx.stroke();

          for (let k = -20; k <= 20; k += 8) {
            ctx.beginPath();
            ctx.ellipse(k, -2, 3, 12, k * 0.03, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Subtle vertical tailoring seam shading
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(255,255,255,0.06)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.09)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    1,
    1
  );
}

/**
 * Procedural inner tee texture: fine ribbed cotton knit + subtle 1980s chest stripe band
 * that peeks cleanly through the open blazer V-front.
 */
export function getInnerTeeTexture(teeHex: number, blazerHex: number): THREE.CanvasTexture {
  const key = `tee:${teeHex.toString(16)}:${blazerHex.toString(16)}`;
  return getOrCreateTexture(
    key,
    256,
    256,
    true,
    (ctx, w, h) => {
      const [r, g, b] = hexToRgb(teeHex);
      const [br, bg, bb] = hexToRgb(blazerHex);

      ctx.fillStyle = rgbStr(r, g, b);
      ctx.fillRect(0, 0, w, h);

      // Fine vertical knit ribbing
      for (let x = 0; x < w; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(x, 0, 2, h);
      }

      // Minimalist 1980s retro horizon chest band (visible in V-opening around y = 62..106)
      ctx.fillStyle = rgbStr(br, bg, bb, 0.28);
      ctx.fillRect(0, 68, w, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fillRect(0, 82, w, 5);
      ctx.fillStyle = rgbStr(br, bg, bb, 0.18);
      ctx.fillRect(0, 91, w, 3);
    },
    1,
    1
  );
}

/**
 * Procedural trousers twill / denim texture with diagonal weave and subtle pressed crease.
 */
export function getPantsTexture(pantsHex: number): THREE.CanvasTexture {
  const key = `pants:${pantsHex.toString(16)}`;
  return getOrCreateTexture(
    key,
    128,
    128,
    true,
    (ctx, w, h) => {
      const [r, g, b] = hexToRgb(pantsHex);
      ctx.fillStyle = rgbStr(r, g, b);
      ctx.fillRect(0, 0, w, h);

      ctx.lineWidth = 1.2;
      for (let i = -h; i < w + h; i += 5) {
        ctx.strokeStyle =
          i % 10 === 0
            ? rgbStr(r + 12, g + 12, b + 12, 0.28)
            : rgbStr(r - 12, g - 12, b - 12, 0.28);
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
      }
    },
    2,
    3
  );
}

/**
 * Procedural hair strands texture with subtle sheen variation and darker roots.
 */
export function getHairTexture(hairHex: number): THREE.CanvasTexture {
  const key = `hair:${hairHex.toString(16)}`;
  return getOrCreateTexture(
    key,
    128,
    128,
    true,
    (ctx, w, h) => {
      const [r, g, b] = hexToRgb(hairHex);
      ctx.fillStyle = rgbStr(r, g, b);
      ctx.fillRect(0, 0, w, h);

      for (let x = 0; x < w; x += 2) {
        const n = hash2d(x, 42);
        const delta = (n - 0.45) * 34;
        ctx.fillStyle = rgbStr(r + delta, g + delta, b + delta, 0.55);
        ctx.fillRect(x, 0, 1.5, h);
      }

      // Subtle crown highlight sheen
      const sheen = ctx.createLinearGradient(0, 0, 0, h);
      sheen.addColorStop(0, 'rgba(255,245,230,0.14)');
      sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
    },
    2,
    1
  );
}

/**
 * Procedural 80s sneaker leather upper texture with stitched seam lines and micro-perforations.
 */
export function getSneakerTexture(shoeHex: number, accentHex: number): THREE.CanvasTexture {
  const key = `shoe:${shoeHex.toString(16)}:${accentHex.toString(16)}`;
  return getOrCreateTexture(
    key,
    128,
    128,
    true,
    (ctx, w, h) => {
      const [r, g, b] = hexToRgb(shoeHex);
      const [ar, ag, ab] = hexToRgb(accentHex);

      ctx.fillStyle = rgbStr(r, g, b);
      ctx.fillRect(0, 0, w, h);

      // Stitched leather panel borders
      ctx.strokeStyle = rgbStr(r - 28, g - 28, b - 28, 0.55);
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(8, 12, w - 16, h - 24);
      ctx.setLineDash([]);

      // Subtle retro accent piping along lower edge
      ctx.fillStyle = rgbStr(ar, ag, ab, 0.35);
      ctx.fillRect(0, h - 18, w, 6);

      // Breathable toe/side micro-perforations
      ctx.fillStyle = rgbStr(r - 45, g - 45, b - 45, 0.45);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          ctx.beginPath();
          ctx.arc(28 + col * 18, 36 + row * 16, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    1,
    1
  );
}

/**
 * Procedural 1980s sunglasses gradient tint (warm amber for Aviators, ocean slate for Wayfarers).
 */
export function getSunglassesLensTexture(style: 'wayfarer' | 'aviator'): THREE.CanvasTexture {
  const key = `lens:${style}`;
  return getOrCreateTexture(
    key,
    64,
    64,
    true,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (style === 'aviator') {
        grad.addColorStop(0, '#3a220e');
        grad.addColorStop(0.55, '#6e4722');
        grad.addColorStop(1, '#c28b42');
      } else {
        grad.addColorStop(0, '#0d1522');
        grad.addColorStop(0.6, '#1a283d');
        grad.addColorStop(1, '#304964');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Crisp diagonal retro specular glint
      ctx.fillStyle = 'rgba(255, 240, 210, 0.22)';
      ctx.beginPath();
      ctx.moveTo(w * 0.12, 0);
      ctx.lineTo(w * 0.34, 0);
      ctx.lineTo(w * 0.08, h * 0.55);
      ctx.lineTo(0, h * 0.4);
      ctx.closePath();
      ctx.fill();
    },
    1,
    1
  );
}


