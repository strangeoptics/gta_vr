import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import {
  createCanvas,
  createWallMaterial,
  getCachedTexture,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

/**
 * Generates a weathered, fire-damaged cream/ash stucco texture with heavy black soot plumes,
 * blistered/peeling plaster patches, and vertical smoke streaks matching the burned hotel facade.
 */
export function getCharredStuccoTexture(
  variant: 'heavy' | 'medium' | 'light',
  repeatX = 2,
  repeatY = 2
): THREE.CanvasTexture {
  return getCachedTexture(`ruined-hotel-stucco-${variant}-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    const seed = variant === 'heavy' ? 9101 : variant === 'medium' ? 9102 : 9103;
    const rand = createSeededRandom(seed);

    // Base weathered off-white / ash-beige historic plaster
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    if (variant === 'heavy') {
      baseGrad.addColorStop(0, '#5a5753');
      baseGrad.addColorStop(0.45, '#7e7a74');
      baseGrad.addColorStop(1, '#4c4946');
    } else if (variant === 'medium') {
      baseGrad.addColorStop(0, '#8f8a82');
      baseGrad.addColorStop(0.5, '#a8a298');
      baseGrad.addColorStop(1, '#7a756e');
    } else {
      baseGrad.addColorStop(0, '#aba59a');
      baseGrad.addColorStop(0.6, '#bab4a8');
      baseGrad.addColorStop(1, '#8c867e');
    }
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Fine stucco grit
    for (let i = 0; i < 3600; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,242,0.06)' : 'rgba(20,18,16,0.09)';
      ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
    }

    // Blistered / spalled plaster patches (pale exposed lime under dark soot)
    const patchCount = variant === 'heavy' ? 28 : variant === 'medium' ? 18 : 10;
    for (let i = 0; i < patchCount; i++) {
      const px = rand() * 512;
      const py = rand() * 512;
      const rx = 14 + rand() * 44;
      const ry = 10 + rand() * 34;
      ctx.fillStyle = rand() > 0.4 ? 'rgba(204, 198, 188, 0.24)' : 'rgba(42, 39, 36, 0.34)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Heavy billowing black soot plumes (especially rising upward)
    const sootCount = variant === 'heavy' ? 26 : variant === 'medium' ? 14 : 7;
    for (let i = 0; i < sootCount; i++) {
      const sx = rand() * 512;
      const sy = rand() * 512;
      const rad = 28 + rand() * 78;
      const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, rad);
      const alpha = variant === 'heavy' ? 0.52 + rand() * 0.32 : variant === 'medium' ? 0.34 + rand() * 0.24 : 0.18 + rand() * 0.18;
      g.addColorStop(0, `rgba(18, 17, 17, ${alpha.toFixed(2)})`);
      g.addColorStop(0.55, `rgba(34, 32, 31, ${(alpha * 0.55).toFixed(2)})`);
      g.addColorStop(1, 'rgba(34, 32, 31, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vertical smoke / rain-runoff soot streaks
    const streakCount = variant === 'heavy' ? 42 : 24;
    for (let i = 0; i < streakCount; i++) {
      const x = rand() * 512;
      const y = rand() * 320;
      const w = 3 + rand() * 14;
      const h = 70 + rand() * 190;
      const sg = ctx.createLinearGradient(0, y, 0, y + h);
      sg.addColorStop(0, 'rgba(15, 14, 14, 0)');
      sg.addColorStop(0.25, `rgba(15, 14, 14, ${(0.18 + rand() * 0.28).toFixed(2)})`);
      sg.addColorStop(1, 'rgba(15, 14, 14, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x, y, w, h);
    }

    // Hairline heat cracks
    ctx.strokeStyle = 'rgba(20, 18, 17, 0.42)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 14; i++) {
      let cx = rand() * 512;
      let cy = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rand() - 0.5) * 32;
        cy += 12 + rand() * 24;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Generates an ornate scorched baroque/Spanish-Revival carved plaster relief texture
 * for the parapet crests, upper wall pilasters, and column capitals.
 */
export function getOrnateReliefTexture(): THREE.CanvasTexture {
  return getCachedTexture('ruined-hotel-ornate-relief', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9207);

    // Dark soot-choked carved stone background
    ctx.fillStyle = '#534f4a';
    ctx.fillRect(0, 0, 256, 256);

    // Recessed ornamental frame
    ctx.strokeStyle = '#242220';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.strokeStyle = '#8b857c';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 212, 212);

    // Symmetrical baroque scroll / cartouche motif
    ctx.strokeStyle = '#9c968d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(128, 128, 52, 74, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#2d2a28';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(128, 128, 36, 56, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Fluted vertical relief ribs
    for (let x = 40; x <= 216; x += 22) {
      ctx.fillStyle = 'rgba(20, 18, 17, 0.32)';
      ctx.fillRect(x, 30, 5, 196);
      ctx.fillStyle = 'rgba(195, 188, 176, 0.22)';
      ctx.fillRect(x + 5, 30, 3, 196);
    }

    // Heavy soot wash over top & edges
    const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 155);
    grad.addColorStop(0, 'rgba(22, 20, 19, 0.15)');
    grad.addColorStop(1, 'rgba(16, 15, 15, 0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(10,10,10,0.08)';
      ctx.fillRect(rand() * 256, rand() * 256, 3, 3);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Generates an ash-covered, cracked lobby floor texture with charred debris speckles.
 */
export function getAshFloorTexture(repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  return getCachedTexture(`ruined-hotel-ash-floor-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9311);

    ctx.fillStyle = '#3c3936';
    ctx.fillRect(0, 0, 256, 256);

    // Faint surviving checkerboard lobby tiles beneath the ash
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? 'rgba(96, 90, 82, 0.45)' : 'rgba(54, 51, 48, 0.5)';
        ctx.fillRect(col * 64 + 2, row * 64 + 2, 60, 60);
      }
    }

    // Ash drifts and charred patches
    for (let i = 0; i < 18; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 18 + rand() * 48;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const isAsh = rand() > 0.45;
      g.addColorStop(0, isAsh ? 'rgba(124, 120, 114, 0.45)' : 'rgba(18, 16, 15, 0.6)');
      g.addColorStop(1, 'rgba(30, 28, 26, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine rubble grit
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(160,155,148,0.12)' : 'rgba(12,11,10,0.2)';
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 3, 2 + rand() * 3);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

export interface RuinedHotelMaterials {
  stuccoHeavy: THREE.MeshStandardMaterial;
  stuccoMedium: THREE.MeshStandardMaterial;
  stuccoLight: THREE.MeshStandardMaterial;
  ornateRelief: THREE.MeshStandardMaterial;
  ashFloor: THREE.MeshStandardMaterial;
  charredWood: THREE.MeshStandardMaterial;
  burntSteel: THREE.MeshStandardMaterial;
  rubbleDark: THREE.MeshStandardMaterial;
  rubbleAsh: THREE.MeshStandardMaterial;
  ironRailing: THREE.MeshStandardMaterial;
  scorchedHedge: THREE.MeshStandardMaterial;
}

export function createRuinedHotelMaterials(): RuinedHotelMaterials {
  return {
    stuccoHeavy: createWallMaterial({
      map: getCharredStuccoTexture('heavy', 2, 2),
      roughness: 0.92,
      metalness: 0.02,
    }),
    stuccoMedium: createWallMaterial({
      map: getCharredStuccoTexture('medium', 2, 2),
      roughness: 0.88,
      metalness: 0.02,
    }),
    stuccoLight: createWallMaterial({
      map: getCharredStuccoTexture('light', 2, 2),
      roughness: 0.85,
      metalness: 0.02,
    }),
    ornateRelief: createWallMaterial({
      map: getOrnateReliefTexture(),
      roughness: 0.9,
      metalness: 0.03,
    }),
    ashFloor: createWallMaterial({
      map: getAshFloorTexture(7, 7),
      roughness: 0.95,
      metalness: 0.0,
    }),
    charredWood: createWallMaterial({
      color: 0x1b1918,
      roughness: 0.95,
      metalness: 0.02,
    }),
    burntSteel: createWallMaterial({
      color: 0x2c2827,
      roughness: 0.72,
      metalness: 0.55,
    }),
    rubbleDark: createWallMaterial({
      color: 0x2d2a28,
      roughness: 0.96,
      metalness: 0.02,
    }),
    rubbleAsh: createWallMaterial({
      color: 0x625d58,
      roughness: 0.94,
      metalness: 0.01,
    }),
    ironRailing: createWallMaterial({
      color: 0x1d1f22,
      roughness: 0.58,
      metalness: 0.62,
    }),
    scorchedHedge: createWallMaterial({
      color: 0x24291e,
      roughness: 0.94,
      metalness: 0.0,
    }),
  };
}
