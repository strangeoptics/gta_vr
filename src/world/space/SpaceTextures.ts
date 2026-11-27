import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

/**
 * Procedural CanvasTextures for the Space Elevator tether, anchor concrete/titanium,
 * geostationary space station interior/exterior, Earth, Moon, and retro-80s CRT displays.
 * All color maps stay at anisotropy <= 4 (enforced by makeCanvasTexture).
 */

export function getTetherCableTexture(repeatX = 4, repeatY = 80): THREE.CanvasTexture {
  return getCachedTexture(`space-tether-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#252b36';
    ctx.fillRect(0, 0, 256, 256);

    // Braided carbon-nanotube / steel helical strands
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 10;
    for (let i = -256; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
    ctx.strokeStyle = '#181e28';
    ctx.lineWidth = 4;
    for (let i = -256; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i + 12, 0);
      ctx.lineTo(i + 268, 256);
      ctx.stroke();
    }
    // Cross-weave metallic glint
    ctx.strokeStyle = 'rgba(148, 197, 238, 0.22)';
    ctx.lineWidth = 3;
    for (let i = -256; i < 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
    // Horizontal tension bands
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 120, 256, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 125, 256, 4);

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

export function getStationPanelTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getCachedTexture(`space-station-panel-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#d8dee8';
    ctx.fillRect(0, 0, 256, 256);

    // Modular 80s NASA bulkhead seams
    ctx.strokeStyle = '#8b97ab';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 248);
    ctx.beginPath();
    ctx.moveTo(128, 4);
    ctx.lineTo(128, 252);
    ctx.moveTo(4, 128);
    ctx.lineTo(252, 128);
    ctx.stroke();

    // Subtle recessed inner plates & rivets
    ctx.fillStyle = '#e6ebf2';
    for (const [qx, qy] of [
      [14, 14],
      [140, 14],
      [14, 140],
      [140, 140],
    ]) {
      ctx.fillRect(qx, qy, 102, 102);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(qx + 6, qy + 6, 4, 4);
      ctx.fillRect(qx + 92, qy + 6, 4, 4);
      ctx.fillRect(qx + 6, qy + 92, 4, 4);
      ctx.fillRect(qx + 92, qy + 92, 4, 4);
      ctx.fillStyle = '#e6ebf2';
    }

    // Accent stripe
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(4, 198, 248, 12);

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

export function getStationDeckFloorTexture(repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  return getCachedTexture(`space-station-floor-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#333b48';
    ctx.fillRect(0, 0, 256, 256);

    // Metallic deck grating & tread tiles
    ctx.strokeStyle = '#1e2530';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 2, 124, 124);
    ctx.strokeRect(2, 130, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);

    ctx.fillStyle = '#475569';
    for (let y = 14; y < 256; y += 22) {
      for (let x = 14; x < 256; x += 22) {
        ctx.fillRect(x, y, 8, 3);
      }
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

export function getHazardStripeTexture(repeatX = 4, repeatY = 1): THREE.CanvasTexture {
  return getCachedTexture(`space-hazard-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#18181b';
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i + 144, 128);
      ctx.lineTo(i + 128, 128);
      ctx.closePath();
      ctx.fill();
    }
    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

export function getSolarPanelTexture(repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  return getCachedTexture(`space-solar-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#0c1f4a';
    ctx.fillRect(0, 0, 256, 256);

    // Photovoltaic cell grid with gold interconnects
    ctx.strokeStyle = '#d4a644';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    for (let y = 0; y <= 256; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

// Fast deterministic 3D value noise for seamless spherical planet generation
function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3D(x: number, y: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise3D(x * freq, y * freq, z * freq) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum / norm;
}

export interface EarthTextureSet {
  readonly map: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly cloudMap: THREE.CanvasTexture;
}

let cachedEarthSet: EarthTextureSet | null = null;

/**
 * Generates a realistic, seamless spherical Earth texture set (albedo, ocean-vs-land roughness,
 * and translucent swirling cloud layer) with a guaranteed coastal continent directly beneath
 * the Space Elevator anchor point (unit vector (0, 0, -1) before +PI/2 X-rotation).
 */
export function getEarthTextures(): EarthTextureSet {
  if (cachedEarthSet) return cachedEarthSet;

  const w = 1024;
  const h = 512;
  const [albedoC, albedoCtx] = createCanvas(w, h);
  const [roughC, roughCtx] = createCanvas(w, h);
  const [cloudC, cloudCtx] = createCanvas(w, h);

  const albedoImg = albedoCtx.createImageData(w, h);
  const roughImg = roughCtx.createImageData(w, h);
  const cloudImg = cloudCtx.createImageData(w, h);
  const aData = albedoImg.data;
  const rData = roughImg.data;
  const cData = cloudImg.data;

  for (let py = 0; py < h; py++) {
    // Match Three.js SphereGeometry UV mapping (theta = 0 at top py = 0, PI at bottom)
    const theta = ((py + 0.5) / h) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const absLat = Math.abs(cosT);

    for (let px = 0; px < w; px++) {
      const phi = ((px + 0.5) / w) * Math.PI * 2;
      const nx = -Math.cos(phi) * sinT;
      const ny = cosT;
      const nz = Math.sin(phi) * sinT;

      // Multi-scale continental elevation + biome moisture
      const baseElev = fbm3D(nx * 2.4 + 4.1, ny * 2.4 - 1.7, nz * 2.4 + 2.3, 5);
      const detail = fbm3D(nx * 9.5 - 3.2, ny * 9.5 + 5.1, nz * 9.5 - 1.4, 3);
      const moisture = fbm3D(nx * 3.1 - 7.4, ny * 3.1 + 2.8, nz * 3.1 + 6.2, 4);

      // Anchor continent boost centered slightly west-south of (0, 0, -1) so the tether
      // lands solidly on a lush coastal continent with open Atlantic Ocean to the east (+X)!
      const dAnchorX = nx + 0.14;
      const dAnchorY = ny - 0.04;
      const dAnchorZ = nz + 0.99;
      const anchorDist = Math.hypot(dAnchorX, dAnchorY, dAnchorZ);
      const anchorContinent = Math.max(0, 1 - anchorDist / 0.56) * 0.42;
      // Carve a realistic Atlantic coastline just east (+X) of the anchor point
      const eastOceanCarve =
        nz < -0.55 && nx > 0.09 ? Math.min(0.28, (nx - 0.09) * 0.95) : 0;

      const elev = baseElev * 0.84 + detail * 0.16 + anchorContinent - eastOceanCarve;
      const seaLevel = 0.505;
      const idx = (py * w + px) * 4;

      // Polar ice cap threshold with organic jagged edges
      const iceThresh = 0.835 + (detail - 0.5) * 0.09;
      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 220;

      if (absLat > iceThresh) {
        // Polar ice sheet
        const shade = 0.9 + detail * 0.1;
        r = Math.round(226 * shade);
        g = Math.round(236 * shade);
        b = Math.round(246 * shade);
        rough = 195;
      } else if (elev < seaLevel) {
        // Ocean bathymetry: deep abyssal blue -> continental shelf -> turquoise shallows
        const depth = Math.min(1, (seaLevel - elev) / 0.24);
        const shallow = Math.pow(1 - depth, 3.2);
        r = Math.round(7 + shallow * 28);
        g = Math.round(26 + (1 - depth) * 44 + shallow * 72);
        b = Math.round(62 + (1 - depth) * 58 + shallow * 54);
        rough = 72; // Glossy specular ocean surface
      } else {
        // Land biomes: coastal lowlands -> forests -> savanna/desert -> rocky mountains -> snow peaks
        const landH = Math.min(1, (elev - seaLevel) / 0.32);
        if (landH > 0.72) {
          // Snow-capped high mountain ridges
          const snow = Math.min(1, (landH - 0.72) / 0.18);
          r = Math.round(126 + snow * 108);
          g = Math.round(122 + snow * 114);
          b = Math.round(116 + snow * 124);
          rough = 235;
        } else if (landH > 0.46) {
          // Mountain foothills & highlands
          const t = (landH - 0.46) / 0.26;
          r = Math.round(76 + t * 50);
          g = Math.round(92 + t * 30);
          b = Math.round(58 + t * 54);
          rough = 228;
        } else {
          // Lowlands & plains blended by moisture & latitude (subtropical greens vs arid deserts)
          const arid = Math.max(0, Math.min(1, (0.56 - moisture) * 2.4 + (0.45 - Math.abs(absLat - 0.34)) * 0.35));
          const lushR = 34 + detail * 28;
          const lushG = 86 + detail * 34 - landH * 22;
          const lushB = 42 + detail * 16;
          const dryR = 168 + detail * 32;
          const dryG = 142 + detail * 24;
          const dryB = 96 + detail * 18;
          r = Math.round(lushR + (dryR - lushR) * arid);
          g = Math.round(lushG + (dryG - lushG) * arid);
          b = Math.round(lushB + (dryB - lushB) * arid);
          rough = 222;
        }
      }

      aData[idx] = Math.max(0, Math.min(255, r));
      aData[idx + 1] = Math.max(0, Math.min(255, g));
      aData[idx + 2] = Math.max(0, Math.min(255, b));
      aData[idx + 3] = 255;

      rData[idx] = rough;
      rData[idx + 1] = rough;
      rData[idx + 2] = rough;
      rData[idx + 3] = 255;

      // Swirling realistic cloud layer (with a clearer opening directly over the tether anchor)
      const swirl = fbm3D(nx * 3.6 + ny * 1.4, ny * 5.2, nz * 3.6 - nx * 1.1, 4);
      const wisps = fbm3D(nx * 10.2 + 2.1, ny * 10.2, nz * 10.2 - 3.3, 3);
      let cloudDensity = swirl * 0.72 + wisps * 0.28 - 0.51;
      // Keep the anchor point slightly clearer so the continent & coastline shine through!
      const anchorClear = Math.max(0, 1 - anchorDist / 0.22) * 0.16;
      cloudDensity = Math.max(0, cloudDensity - anchorClear);
      const alpha = Math.min(235, Math.round(Math.pow(Math.min(1, cloudDensity * 3.8), 1.35) * 235));

      cData[idx] = 244;
      cData[idx + 1] = 248;
      cData[idx + 2] = 255;
      cData[idx + 3] = alpha;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  cloudCtx.putImageData(cloudImg, 0, 0);

  const map = makeCanvasTexture(albedoC);
  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.anisotropy = 2; // Data map anisotropy <= 2
  roughnessMap.needsUpdate = true;

  const cloudMap = makeCanvasTexture(cloudC);

  cachedEarthSet = { map, roughnessMap, cloudMap };
  return cachedEarthSet;
}

export function getMoonSurfaceTexture(): THREE.CanvasTexture {
  return getCachedTexture('space-moon-surface', () => {
    const [c, ctx] = createCanvas(512, 256);
    const rand = createSeededRandom(19690720);

    ctx.fillStyle = '#aeb4bc';
    ctx.fillRect(0, 0, 512, 256);

    // Dark lunar maria
    for (let i = 0; i < 16; i++) {
      const x = rand() * 512;
      const y = 30 + rand() * 196;
      const r = 18 + rand() * 38;
      ctx.fillStyle = `rgba(110, 116, 126, ${(0.28 + rand() * 0.25).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Impact craters with bright rim & darker floor
    for (let i = 0; i < 85; i++) {
      const x = rand() * 512;
      const y = 12 + rand() * 232;
      const r = 2 + rand() * 11;
      ctx.fillStyle = 'rgba(84, 89, 98, 0.55)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(222, 228, 236, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    return makeCanvasTexture(c);
  });
}

export function getPalmOrbitalBannerTexture(): THREE.CanvasTexture {
  return getCachedTexture('space-palm-orbital-banner', () => {
    const [c, ctx] = createCanvas(1024, 256);
    // Dark armored panel backing
    ctx.fillStyle = '#141a24';
    ctx.fillRect(0, 0, 1024, 256);

    // Subtle horizontal tech grid
    ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    for (let y = 0; y < 256; y += 8) {
      ctx.fillRect(0, y, 1024, 2);
    }

    // Outer double amber-gold neon frame (matching reference sign)
    ctx.strokeStyle = '#ffbe42';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 988, 220);
    ctx.strokeStyle = '#ffd97d';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, 960, 192);

    // Bold bright white main title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 94px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PALM ORBITAL', 512, 106);

    // Subtitle in crisp white/cyan
    ctx.fillStyle = '#d8f3ff';
    ctx.font = '700 32px "Courier New", monospace';
    ctx.fillText('WELTRAUMLIFT · GEO 35.786 KM', 512, 184);

    return makeCanvasTexture(c);
  });
}

export function getOrbitalScreenTexture(
  title: string,
  lines: readonly string[],
  accentHex = '#38bdf8'
): THREE.CanvasTexture {
  const key = `space-screen-${title}-${accentHex}-${lines.join('|')}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#07131f';
    ctx.fillRect(0, 0, 512, 256);

    // Retro CRT scanlines
    ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    for (let y = 0; y < 256; y += 6) {
      ctx.fillRect(0, y, 512, 2);
    }

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 26px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(title, 26, 48);

    ctx.fillStyle = '#d8f3ff';
    ctx.font = '600 18px "Courier New", monospace';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 26, 92 + idx * 32);
    });

    return makeCanvasTexture(c);
  });
}
