import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';

const textureCache = new Map<string, THREE.CanvasTexture>();
const solidMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const staticNeonMaterialCache = new Map<string, THREE.MeshStandardMaterial>();

/**
 * Returns a cached flat-color MeshStandardMaterial to avoid duplicate shader/material allocations.
 */
export function getSolidMaterial(
  hex: number,
  roughness = 0.7,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  const key = `solid-${hex}-${roughness.toFixed(2)}-${metalness.toFixed(2)}`;
  const existing = solidMaterialCache.get(key);
  if (existing) return existing;
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
  solidMaterialCache.set(key, mat);
  return mat;
}

export function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');
  return [c, ctx];
}

export function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function getCachedTexture(key: string, factory: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const created = factory();
  textureCache.set(key, created);
  return created;
}

export function getStuccoTexture(baseHex: string, seed: number, rx = 2, ry = 2): THREE.CanvasTexture {
  return getCachedTexture(`stucco-${baseHex}-${seed}-${rx}-${ry}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(seed);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.065)' : 'rgba(25,18,16,0.075)';
      ctx.fillRect(x, y, 2 + rand() * 2, 2 + rand() * 2);
    }
    return makeCanvasTexture(c, rx, ry);
  });
}

export function getFloorTileTexture(
  colA: string,
  colB: string,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  return getCachedTexture(`tile-${colA}-${colB}-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.fillStyle = colA;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = colB;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 64, 64);
    ctx.strokeRect(64, 64, 64, 64);
    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

export function getBrickTexture(repeatX = 5, repeatY = 1): THREE.CanvasTexture {
  return getCachedTexture(`brick-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 128);
    const rand = createSeededRandom(7321);
    ctx.fillStyle = '#9a8c82';
    ctx.fillRect(0, 0, 256, 128);
    const rows = 4;
    const cols = 6;
    const rh = 128 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const d = Math.round((rand() - 0.5) * 26);
        ctx.fillStyle = `rgb(${150 + d}, ${68 + Math.round(d * 0.5)}, ${56 + Math.round(d * 0.4)})`;
        ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Large-surface material factory that strictly enforces Bloom discipline (emissiveIntensity <= 0.35).
 */
export function createWallMaterial(
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const safeIntensity =
    params.emissiveIntensity !== undefined ? Math.min(0.35, params.emissiveIntensity) : 0;
  return new THREE.MeshStandardMaterial({
    roughness: 0.78,
    metalness: 0.04,
    ...params,
    emissiveIntensity: safeIntensity,
  });
}

/**
 * Thin neon / glowing sign / bulb material factory (> 1.0 triggers crisp UnrealBloomPass halo).
 * Set `unique = true` if the caller animates `.emissiveIntensity` per frame.
 */
export function createNeonMaterial(
  hex: number,
  intensity = 1.65,
  map?: THREE.Texture,
  unique = false
): THREE.MeshStandardMaterial {
  if (!map && !unique) {
    const key = `neon-${hex}-${intensity.toFixed(2)}`;
    const existing = staticNeonMaterialCache.get(key);
    if (existing) return existing;
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.22,
    });
    staticNeonMaterialCache.set(key, mat);
    return mat;
  }
  return new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : hex,
    map,
    emissive: map ? 0xffffff : hex,
    emissiveMap: map,
    emissiveIntensity: intensity,
    roughness: 0.22,
  });
}

export interface SharedMaterials {
  roof: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  whiteTrim: THREE.MeshStandardMaterial;
  creamStucco: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshStandardMaterial;
  darkWindowGlass: THREE.MeshStandardMaterial;
  fluorStrip: THREE.MeshStandardMaterial;
}

let cachedShared: SharedMaterials | null = null;

export function getSharedMaterials(): SharedMaterials {
  if (cachedShared) return cachedShared;
  cachedShared = {
    roof: new THREE.MeshStandardMaterial({ color: 0x3f3742, roughness: 0.9 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.45, metalness: 0.65 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 }),
    whiteTrim: new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.55 }),
    creamStucco: createWallMaterial({ map: getStuccoTexture('#e6dfd1', 5101, 4, 2), roughness: 0.78 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x99d6ea,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.3,
    }),
    frostedGlass: new THREE.MeshStandardMaterial({
      color: 0xdbe6ef,
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.48,
    }),
    darkWindowGlass: createWallMaterial({
      color: 0x28324a,
      roughness: 0.22,
      metalness: 0.4,
      emissive: 0xffc684,
      emissiveIntensity: 0.22,
    }),
    fluorStrip: createNeonMaterial(0xf4fbff, 1.55),
  };
  return cachedShared;
}
