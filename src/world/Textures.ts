import * as THREE from 'three';
import { createSeededRandom } from './CityLayout';
import { createCanvas } from './kit/MaterialLibrary';

export interface AsphaltTextures {
  map: THREE.CanvasTexture;
}

export interface SurfaceTexturePair {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface FacadeTextures {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, unknown>();

function configureRepeatingTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  // Keep anisotropic tap count mobile-VR friendly (4x color / 2x roughness maps instead of 16x)
  tex.anisotropy = isColor ? 4 : 2;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);

  const n00 = hash2D(ix, iy, period, seed);
  const n10 = hash2D(ix + 1, iy, period, seed);
  const n01 = hash2D(ix, iy + 1, period, seed);
  const n11 = hash2D(ix + 1, iy + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileableFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let value = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    value += tileableValueNoise(u, v, period, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return value / norm;
}

/**
 * Lightweight seamless dry asphalt texture (no puddle reflections or bump/roughness maps).
 */
export function getAsphaltTextures(): AsphaltTextures {
  const key = 'dry-asphalt';
  const cached = textureCache.get(key) as AsphaltTextures | undefined;
  if (cached) return cached;

  const size = 512;
  const [albedoCanvas, albedoCtx] = createCanvas(size, size);
  const albedoImg = albedoCtx.createImageData(size, size);
  const aData = albedoImg.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const grain = tileableFbm(u, v, 32, 3, 211);
      const micro = hash2D(x, y, size, 307);
      const tone = 42 + grain * 18 + (micro - 0.5) * 10;

      aData[idx] = Math.round(tone * 0.96);
      aData[idx + 1] = Math.round(tone * 0.95);
      aData[idx + 2] = Math.round(tone * 1.04);
      aData[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);

  const result: AsphaltTextures = {
    map: configureRepeatingTexture(albedoCanvas, 22, 22, true),
  };

  textureCache.set(key, result);
  return result;
}

export function getSidewalkTextures(): SurfaceTexturePair {
  const key = 'sidewalk-tiles';
  const cached = textureCache.get(key) as SurfaceTexturePair | undefined;
  if (cached) return cached;

  const size = 512;
  const [albedoCanvas, aCtx] = createCanvas(size, size);
  const [roughCanvas, rCtx] = createCanvas(size, size);
  const rand = createSeededRandom(4401);

  aCtx.fillStyle = '#c9bdb0';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = Math.round((rand() - 0.5) * 14);
      const r = 198 + shade;
      const g = 185 + shade;
      const b = 174 + shade;
      aCtx.fillStyle = `rgb(${r},${g},${b})`;
      aCtx.fillRect(tx * step + 4, ty * step + 4, step - 8, step - 8);

      const rv = Math.round(135 + (rand() - 0.5) * 32);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(tx * step + 4, ty * step + 4, step - 8, step - 8);
    }
  }

  // Subtle damp sheen spots & terrazzo speckles
  for (let i = 0; i < 2200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const spSize = rand() > 0.7 ? 3 : 2;
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(255,245,235,0.18)' : 'rgba(70,60,65,0.16)';
    aCtx.fillRect(px, py, spSize, spSize);
  }

  aCtx.strokeStyle = 'rgba(62, 54, 58, 0.48)';
  aCtx.lineWidth = 5;
  rCtx.strokeStyle = 'rgb(215,215,215)';
  rCtx.lineWidth = 5;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    aCtx.beginPath();
    aCtx.moveTo(p, 0);
    aCtx.lineTo(p, size);
    aCtx.moveTo(0, p);
    aCtx.lineTo(size, p);
    aCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(p, 0);
    rCtx.lineTo(p, size);
    rCtx.moveTo(0, p);
    rCtx.lineTo(size, p);
    rCtx.stroke();
  }

  const result: SurfaceTexturePair = {
    map: configureRepeatingTexture(albedoCanvas, 20, 20, true),
    roughnessMap: configureRepeatingTexture(roughCanvas, 20, 20, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getBoardwalkTextures(): SurfaceTexturePair {
  const key = 'boardwalk-tiles';
  const cached = textureCache.get(key) as SurfaceTexturePair | undefined;
  if (cached) return cached;

  const size = 512;
  const [albedoCanvas, aCtx] = createCanvas(size, size);
  const [roughCanvas, rCtx] = createCanvas(size, size);
  const rand = createSeededRandom(8602);

  aCtx.fillStyle = '#d4bca8';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9c9c9c';
  rCtx.fillRect(0, 0, size, size);

  // Warm Miami pastel promenade pavers (offset brick layout)
  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const tint = rand();
      const baseR = tint > 0.72 ? 224 : 209;
      const baseG = tint > 0.72 ? 190 : 184;
      const baseB = tint > 0.72 ? 176 : 168;
      const delta = Math.round((rand() - 0.5) * 12);
      aCtx.fillStyle = `rgb(${baseR + delta},${baseG + delta},${baseB + delta})`;
      aCtx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);

      const roughV = Math.round(122 + (rand() - 0.5) * 34);
      rCtx.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      rCtx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
    }
  }

  // Subtle post-rain damp gloss patches
  for (let i = 0; i < 6; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const rad = 56 + rand() * 72;
    const grad = rCtx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    grad.addColorStop(0, 'rgba(35,35,35,0.65)');
    grad.addColorStop(1, 'rgba(130,130,130,0)');
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(gx, gy, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const result: SurfaceTexturePair = {
    map: configureRepeatingTexture(albedoCanvas, 6, 76, true),
    roughnessMap: configureRepeatingTexture(roughCanvas, 6, 76, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getSandTextures(): SurfaceTexturePair {
  const key = 'beach-sand';
  const cached = textureCache.get(key) as SurfaceTexturePair | undefined;
  if (cached) return cached;

  const size = 512;
  const [albedoCanvas, aCtx] = createCanvas(size, size);
  const [roughCanvas, rCtx] = createCanvas(size, size);

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const ripple = Math.sin(u * Math.PI * 16 + tileableFbm(u, v, 4, 2, 71) * 4.0) * 0.5 + 0.5;
      const grain = hash2D(x, y, size, 991);
      const n = tileableFbm(u, v, 8, 3, 131);

      const shade = 0.88 + ripple * 0.08 + (n - 0.5) * 0.09 + (grain - 0.5) * 0.05;
      aImg.data[idx] = Math.min(255, Math.round(226 * shade));
      aImg.data[idx + 1] = Math.min(255, Math.round(196 * shade));
      aImg.data[idx + 2] = Math.min(255, Math.round(154 * shade));
      aImg.data[idx + 3] = 255;

      const rByte = Math.round((0.84 + grain * 0.1) * 255);
      rImg.data[idx] = rByte;
      rImg.data[idx + 1] = rByte;
      rImg.data[idx + 2] = rByte;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const result: SurfaceTexturePair = {
    map: configureRepeatingTexture(albedoCanvas, 32, 54, true),
    roughnessMap: configureRepeatingTexture(roughCanvas, 32, 54, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getWoodTextures(): SurfaceTexturePair {
  const key = 'pier-wood';
  const cached = textureCache.get(key) as SurfaceTexturePair | undefined;
  if (cached) return cached;

  const size = 512;
  const [albedoCanvas, aCtx] = createCanvas(size, size);
  const [roughCanvas, rCtx] = createCanvas(size, size);
  const rand = createSeededRandom(5519);

  aCtx.fillStyle = '#75533d';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  const planks = 8;
  const plankH = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const d = Math.round((rand() - 0.5) * 24);
    aCtx.fillStyle = `rgb(${124 + d},${90 + d},${66 + d})`;
    aCtx.fillRect(0, y + 2, size, plankH - 4);

    // Subtle wood grain streaks
    for (let s = 0; s < 24; s++) {
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(42,26,18,0.18)' : 'rgba(210,170,130,0.12)';
      aCtx.fillRect(0, y + 4 + rand() * (plankH - 8), size, 2.5);
    }

    const rv = Math.round(180 + (rand() - 0.5) * 35);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y + 2, size, plankH - 4);

    aCtx.fillStyle = '#2d1d14';
    aCtx.fillRect(0, y, size, 3);
  }

  const result: SurfaceTexturePair = {
    map: configureRepeatingTexture(albedoCanvas, 8, 2, true),
    roughnessMap: configureRepeatingTexture(roughCanvas, 8, 2, false),
  };
  textureCache.set(key, result);
  return result;
}

/**
 * Paired Art Deco facade diffuse + emissive window texture.
 */
export function getFacadeTextures(
  variant: number,
  baseHex: string,
  trimHex: string
): FacadeTextures {
  const key = `facade-${variant}-${baseHex}-${trimHex}`;
  const cached = textureCache.get(key) as FacadeTextures | undefined;
  if (cached) return cached;

  const size = 512;
  const [albedoCanvas, aCtx] = createCanvas(size, size);
  const [emissiveCanvas, eCtx] = createCanvas(size, size);
  const rand = createSeededRandom(1986 + variant * 7919);

  // Base pastel Art Deco stucco
  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);

  // Dark emissive base (only windows emit)
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Subtle stucco texture noise
  for (let i = 0; i < 1800; i++) {
    const px = rand() * size;
    const py = rand() * size;
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,25,45,0.06)';
    aCtx.fillRect(px, py, 3, 3);
  }

  const cols = 4;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;

  // Horizontal Art Deco belt trim & fluted pilasters
  aCtx.fillStyle = trimHex;
  for (let r = 0; r < rows; r++) {
    const y = r * cellH;
    aCtx.fillRect(0, y, size, 8);
    aCtx.fillStyle = 'rgba(255,255,255,0.22)';
    aCtx.fillRect(0, y + 8, size, 3);
    aCtx.fillStyle = trimHex;
  }

  for (let c = 0; c < cols; c++) {
    const x = c * cellW;
    aCtx.fillStyle = 'rgba(255,255,255,0.12)';
    aCtx.fillRect(x + 4, 0, 6, size);
    aCtx.fillStyle = 'rgba(35,20,45,0.12)';
    aCtx.fillRect(x + 10, 0, 3, size);
  }

  const warmGlows = ['#ffd28a', '#ffb86b', '#ffe5b0', '#ff9f87', '#9df5ff'];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 24;
      const wy = r * cellH + 26;
      const ww = cellW - 48;
      const wh = cellH - 42;

      // Window recessed frame & eyebrow ledge
      aCtx.fillStyle = trimHex;
      aCtx.fillRect(wx - 6, wy - 7, ww + 12, 6);
      aCtx.fillStyle = '#2d233a';
      aCtx.fillRect(wx - 3, wy - 2, ww + 6, wh + 4);

      const isLit = rand() < 0.46;
      if (isLit) {
        const glowColor = warmGlows[Math.floor(rand() * warmGlows.length)];
        const grad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, '#d87b4a');
        aCtx.fillStyle = grad;
        aCtx.fillRect(wx, wy, ww, wh);

        const eGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
        eGrad.addColorStop(0, glowColor);
        eGrad.addColorStop(1, '#b86238');
        eCtx.fillStyle = eGrad;
        eCtx.fillRect(wx, wy, ww, wh);

        // Venetian blind / mullion detail
        aCtx.fillStyle = 'rgba(30, 18, 35, 0.25)';
        eCtx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        aCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        eCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        aCtx.fillRect(wx, wy + wh * 0.45, ww, 3);
        eCtx.fillRect(wx, wy + wh * 0.45, ww, 3);
      } else {
        // Dark twilight-tinted glass
        const glassGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        glassGrad.addColorStop(0, '#2a2244');
        glassGrad.addColorStop(0.5, '#3b2d56');
        glassGrad.addColorStop(1, '#1c162e');
        aCtx.fillStyle = glassGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        aCtx.fillStyle = 'rgba(255, 190, 150, 0.14)';
        aCtx.fillRect(wx + 4, wy + 4, ww * 0.35, wh - 8);
      }
    }
  }

  const result: FacadeTextures = {
    map: configureRepeatingTexture(albedoCanvas, 1, 1, true),
    emissiveMap: configureRepeatingTexture(emissiveCanvas, 1, 1, true),
  };
  textureCache.set(key, result);
  return result;
}

/**
 * Generates a glowing 80s neon hotel/club sign CanvasTexture.
 */
export function getNeonSignTexture(
  title: string,
  subtitle: string,
  primaryHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `neon-${title}-${subtitle}-${primaryHex}-${accentHex}`;
  const cached = textureCache.get(key) as THREE.CanvasTexture | undefined;
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(512, 160);

  // Dark enameled backing
  ctx.fillStyle = '#130b20';
  ctx.fillRect(0, 0, 512, 160);

  // Double neon Art Deco border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 14;
  ctx.strokeRect(12, 12, 488, 136);

  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 10;
  ctx.strokeRect(22, 22, 468, 116);

  // Main neon title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 46px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = primaryHex;
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 18;
  ctx.fillText(title, 256, 70);

  // Crisp inner white-hot core
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff5fb';
  ctx.globalAlpha = 0.72;
  ctx.fillText(title, 256, 70);
  ctx.globalAlpha = 1.0;

  // Subtitle
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = accentHex;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 12;
  ctx.fillText(subtitle, 256, 116);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}
