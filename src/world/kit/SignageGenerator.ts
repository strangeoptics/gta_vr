import * as THREE from 'three';
import { createCanvas, getCachedTexture, makeCanvasTexture } from './MaterialLibrary';

export interface PosterCardOptions {
  title: string;
  price: string;
  bgHex: string;
  borderHex: string;
  circleHex: string;
  accentHex?: string;
}

/**
 * Generates a cached promotional storefront poster CanvasTexture.
 */
export function getPosterCardTexture(opts: PosterCardOptions): THREE.CanvasTexture {
  const key = `poster-${opts.title}-${opts.price}-${opts.bgHex}-${opts.circleHex}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(192, 256);
    ctx.fillStyle = opts.bgHex;
    ctx.fillRect(0, 0, 192, 256);

    ctx.strokeStyle = opts.borderHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 180, 244);

    ctx.fillStyle = opts.borderHex;
    ctx.font = '900 24px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.title, 96, 42);

    ctx.fillStyle = opts.circleHex;
    ctx.beginPath();
    ctx.arc(96, 132, 54, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = opts.accentHex ?? '#78350f';
    ctx.fillRect(54, 124, 84, 18);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText(opts.price, 96, 228);

    return makeCanvasTexture(c);
  });
}

export interface MenuStripItem {
  name: string;
  price: string;
  accentHex: string;
}

/**
 * Generates a cached horizontal backlit fast-food / cafe menu strip CanvasTexture.
 */
export function getMenuStripTexture(
  items: readonly MenuStripItem[],
  bgHex = '#181b22',
  priceHex = '#f5d428'
): THREE.CanvasTexture {
  const key = `menustrip-${bgHex}-${items.map((i) => `${i.name}:${i.price}`).join('|')}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(512, 128);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);

    const count = Math.max(1, items.length);
    const pad = 10;
    const gap = 8;
    const cardW = (512 - pad * 2 - gap * (count - 1)) / count;

    items.forEach((it, idx) => {
      const x = pad + idx * (cardW + gap);
      const cx = x + cardW * 0.5;

      ctx.fillStyle = '#282d38';
      ctx.fillRect(x, 8, cardW, 112);

      ctx.fillStyle = it.accentHex;
      ctx.fillRect(x + 6, 14, cardW - 12, 54);

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, 41, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(cx - 20, 39, 40, 10);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(it.name, cx, 88);

      ctx.fillStyle = priceHex;
      ctx.font = '900 16px Arial, sans-serif';
      ctx.fillText(it.price, cx, 110);
    });

    return makeCanvasTexture(c);
  });
}

export interface FasciaBannerOptions {
  title: string;
  bgHex: string;
  trimHex: string;
  textHex: string;
  fontSize?: number;
}

/**
 * Generates a cached wide storefront fascia / awning banner CanvasTexture.
 */
export function getFasciaBannerTexture(opts: FasciaBannerOptions): THREE.CanvasTexture {
  const key = `fascia-${opts.title}-${opts.bgHex}-${opts.textHex}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(1024, 192);
    ctx.fillStyle = opts.bgHex;
    ctx.fillRect(0, 0, 1024, 192);

    ctx.fillStyle = opts.trimHex;
    ctx.fillRect(0, 0, 1024, 18);
    ctx.fillRect(0, 174, 1024, 18);

    ctx.fillStyle = opts.textHex;
    ctx.font = `900 ${opts.fontSize ?? 90}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.title, 512, 102);

    return makeCanvasTexture(c);
  });
}

/**
 * Generates a cached vertical glowing neon sign texture (stacked letters).
 */
export function getVerticalNeonSignTexture(
  text: string,
  neonHex: string,
  coreHex = '#e6ffec',
  bgHex = '#0e1a10'
): THREE.CanvasTexture {
  const key = `vneon-${text}-${neonHex}-${bgHex}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(96, 512);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 96, 512);

    const chars = text.split('');
    const step = 460 / Math.max(1, chars.length);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.min(54, Math.floor(step * 0.82))}px Arial, sans-serif`;

    chars.forEach((ch, idx) => {
      const y = 26 + step * (idx + 0.5);
      ctx.shadowColor = neonHex;
      ctx.shadowBlur = 16;
      ctx.fillStyle = neonHex;
      ctx.fillText(ch, 48, y);
      ctx.shadowBlur = 0;
      ctx.fillStyle = coreHex;
      ctx.fillText(ch, 48, y);
    });

    return makeCanvasTexture(c);
  });
}

export interface AFrameBoardOptions {
  headingLines: readonly string[];
  items: readonly string[];
  bgHex?: string;
  textHex?: string;
  arrowHex?: string;
}

/**
 * Generates a cached sidewalk A-frame sandwich board CanvasTexture.
 */
export function getAFrameBoardTexture(opts: AFrameBoardOptions): THREE.CanvasTexture {
  const key = `aframe-${opts.headingLines.join('_')}-${opts.items.join('_')}-${opts.bgHex ?? ''}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(256, 384);
    ctx.fillStyle = opts.bgHex ?? '#f5d428';
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = opts.textHex ?? '#222222';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 368);

    ctx.fillStyle = opts.textHex ?? '#181818';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Impact, Arial, sans-serif';
    opts.headingLines.forEach((line, i) => {
      ctx.fillText(line, 128, 72 + i * 50);
    });

    ctx.font = '700 20px Arial, sans-serif';
    const itemStart = 72 + opts.headingLines.length * 50 + 6;
    opts.items.forEach((it, i) => {
      ctx.fillText(it, 128, itemStart + i * 36);
    });

    if (opts.arrowHex) {
      ctx.fillStyle = opts.arrowHex;
      ctx.fillRect(48, 326, 130, 14);
      ctx.beginPath();
      ctx.moveTo(178, 314);
      ctx.lineTo(212, 333);
      ctx.lineTo(178, 352);
      ctx.closePath();
      ctx.fill();
    }

    return makeCanvasTexture(c);
  });
}
