import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

export interface DetailedPbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const pbrSetCache = new Map<string, DetailedPbrTextureSet>();

function makeRepeatingTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = isColor ? 4 : 2;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-resolution (1024x1024) weathered coastal pier & pontoon timber planking
 * with staggered butt-joints, multi-layered wood grain fibers, knots, sun-silvered
 * plank bevels, recessed gaps, and galvanized dual lag-bolts at joist crossings.
 * Returns paired Albedo + Roughness + Bump maps with 16x anisotropic filtering.
 */
export function getDetailedDockWoodTextures(
  repeatX = 6,
  repeatY = 1.5
): DetailedPbrTextureSet {
  const key = `harbor-dock-wood-hd-${repeatX}-${repeatY}`;
  const cached = pbrSetCache.get(key);
  if (cached) return cached;

  const S = 1024;
  const [aCanvas, aCtx] = createCanvas(S, S);
  const [rCanvas, rCtx] = createCanvas(S, S);
  const [bCanvas, bCtx] = createCanvas(S, S);
  const rand = createSeededRandom(86911);

  // Deep dark gap base between planks
  aCtx.fillStyle = '#1d1612';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#f2f2f2';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, S, S);

  const numPlanks = 14;
  const plankH = S / numPlanks;
  const gap = 5.0;
  const joistXs = [128, 384, 640, 896];

  for (let p = 0; p < numPlanks; p++) {
    const py = p * plankH + gap * 0.5;
    const ph = plankH - gap;

    // Staggered butt-joint along one of the 4 underlying joists (seamless wrap at x = 0/1024)
    const jointX = joistXs[(p * 3 + 1) % joistXs.length];
    const segments: Array<[number, number]> = [
      [0, jointX - 2.5],
      [jointX + 2.5, S],
    ];

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const [x0, x1] = segments[sIdx];
      const sw = x1 - x0;
      // Wrap-consistent tone so left & right edges across 0/1024 match seamlessly!
      const boardSeed = sIdx === 0 || sIdx === 1 ? p * 17 : p * 31;
      const localRand = createSeededRandom(8800 + boardSeed + (sIdx === 1 ? 0 : 0));
      const warmShift = Math.round((rand() - 0.5) * 26);
      const silverMix = rand() * 0.35;

      const baseR = Math.round((146 + warmShift) * (1 - silverMix) + 148 * silverMix);
      const baseG = Math.round((112 + warmShift * 0.78) * (1 - silverMix) + 142 * silverMix);
      const baseB = Math.round((82 + warmShift * 0.55) * (1 - silverMix) + 134 * silverMix);

      // Base plank fill
      aCtx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      aCtx.fillRect(x0, py, sw, ph);

      rCtx.fillStyle = `rgb(${Math.round(188 + (localRand() - 0.5) * 24)}, 188, 188)`;
      rCtx.fillRect(x0, py, sw, ph);

      // Crowned plank profile in bump map (bright center, beveled chamfer at top/bottom edges)
      const bGrad = bCtx.createLinearGradient(0, py, 0, py + ph);
      bGrad.addColorStop(0.0, '#686868');
      bGrad.addColorStop(0.12, '#d6d6d6');
      bGrad.addColorStop(0.5, '#eaeaea');
      bGrad.addColorStop(0.88, '#d2d2d2');
      bGrad.addColorStop(1.0, '#606060');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(x0, py, sw, ph);

      // Sun-bleached top bevel highlight & bottom shadow edge in albedo
      aCtx.fillStyle = 'rgba(235, 226, 212, 0.22)';
      aCtx.fillRect(x0, py, sw, 3.5);
      aCtx.fillStyle = 'rgba(28, 18, 12, 0.34)';
      aCtx.fillRect(x0, py + ph - 4.0, sw, 4.0);

      // Fine longitudinal cathedral wood-grain fibers
      const grainLines = 34;
      for (let g = 0; g < grainLines; g++) {
        const gy = py + 3 + ((g + rand() * 0.8) / grainLines) * (ph - 6);
        const darkGrain = g % 2 === 0;
        const alpha = 0.06 + rand() * 0.11;
        aCtx.strokeStyle = darkGrain
          ? `rgba(48, 30, 16, ${alpha.toFixed(3)})`
          : `rgba(224, 204, 178, ${(alpha * 0.65).toFixed(3)})`;
        aCtx.lineWidth = 0.9 + rand() * 1.6;
        aCtx.beginPath();
        const waveAmp = 1.2 + rand() * 3.2;
        const waveFreq = (Math.PI * 2 * (1 + Math.floor(rand() * 3))) / S;
        const phase = rand() * Math.PI * 2;
        for (let gx = x0; gx <= x1; gx += 16) {
          const wy = gy + Math.sin(gx * waveFreq + phase) * waveAmp;
          if (gx === x0) aCtx.moveTo(gx, wy);
          else aCtx.lineTo(gx, wy);
        }
        aCtx.stroke();

        if (darkGrain) {
          bCtx.strokeStyle = 'rgba(95, 95, 95, 0.22)';
          bCtx.lineWidth = 1.1;
          bCtx.stroke();
        }
      }

      // Realistic wood knots with concentric growth rings
      const knotCount = sw > 350 ? 2 : 1;
      for (let k = 0; k < knotCount; k++) {
        const kx = x0 + 48 + rand() * Math.max(20, sw - 96);
        const ky = py + 12 + rand() * (ph - 24);
        const krX = 7 + rand() * 9;
        const krY = 4 + rand() * 4.5;

        for (let ring = 3; ring >= 1; ring--) {
          aCtx.strokeStyle = `rgba(52, 31, 16, ${(0.22 + (4 - ring) * 0.12).toFixed(2)})`;
          aCtx.lineWidth = 1.6;
          aCtx.beginPath();
          aCtx.ellipse(kx, ky, krX * ring * 0.55, krY * ring * 0.52, 0, 0, Math.PI * 2);
          aCtx.stroke();
        }
        aCtx.fillStyle = '#362012';
        aCtx.beginPath();
        aCtx.ellipse(kx, ky, krX * 0.42, krY * 0.42, 0, 0, Math.PI * 2);
        aCtx.fill();

        bCtx.fillStyle = '#8a8a8a';
        bCtx.beginPath();
        bCtx.ellipse(kx, ky, krX * 0.5, krY * 0.5, 0, 0, Math.PI * 2);
        bCtx.fill();
      }
    }

    // Butt-joint dark vertical seam & weathered end-grain darkening
    aCtx.fillStyle = '#1a130f';
    aCtx.fillRect(jointX - 2.5, py, 5.0, ph);
    aCtx.fillStyle = 'rgba(40, 26, 16, 0.25)';
    aCtx.fillRect(jointX - 16, py, 13, ph);
    aCtx.fillRect(jointX + 3, py, 13, ph);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(jointX - 2.5, py, 5.0, ph);

    // Galvanized dual lag-bolts / deck screws along every joist line
    for (const jx of joistXs) {
      const offsets = Math.abs(jx - jointX) < 4 ? [-18, 18] : [0];
      for (const ox of offsets) {
        for (const oy of [py + ph * 0.26, py + ph * 0.74]) {
          const bx = jx + ox;
          // Subtle iron oxide / moisture halo around bolt recess
          aCtx.fillStyle = 'rgba(45, 36, 30, 0.38)';
          aCtx.beginPath();
          aCtx.arc(bx, oy, 5.2, 0, Math.PI * 2);
          aCtx.fill();

          // Countersunk galvanized hex/screw head
          aCtx.fillStyle = '#6c737d';
          aCtx.beginPath();
          aCtx.arc(bx, oy, 3.4, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.fillStyle = '#aeb6c2';
          aCtx.beginPath();
          aCtx.arc(bx - 0.8, oy - 0.8, 1.5, 0, Math.PI * 2);
          aCtx.fill();

          // Low roughness (metallic glint) & recessed dimple in bump map
          rCtx.fillStyle = '#585858';
          rCtx.beginPath();
          rCtx.arc(bx, oy, 3.6, 0, Math.PI * 2);
          rCtx.fill();

          bCtx.fillStyle = '#505050';
          bCtx.beginPath();
          bCtx.arc(bx, oy, 4.2, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    }
  }

  // Subtle coastal salt & algae patina micro-speckle
  for (let i = 0; i < 3600; i++) {
    const sx = rand() * S;
    const sy = rand() * S;
    aCtx.fillStyle =
      rand() > 0.5 ? 'rgba(232, 228, 220, 0.06)' : 'rgba(38, 46, 34, 0.065)';
    aCtx.fillRect(sx, sy, 3 + rand() * 7, 1.5 + rand() * 2.5);
  }

  const result: DetailedPbrTextureSet = {
    map: makeRepeatingTex(aCanvas, repeatX, repeatY, true),
    roughnessMap: makeRepeatingTex(rCanvas, repeatX, repeatY, false),
    bumpMap: makeRepeatingTex(bCanvas, repeatX, repeatY, false),
  };
  pbrSetCache.set(key, result);
  return result;
}

/**
 * High-resolution (1024x1024) luxury Burmese yacht teak decking with crisp black
 * Sikaflex caulking seams, staggered wooden bungs, and satin varnish sheen.
 */
export function getDetailedYachtTeakTextures(
  repeatX = 5,
  repeatY = 2
): DetailedPbrTextureSet {
  const key = `harbor-yacht-teak-hd-${repeatX}-${repeatY}`;
  const cached = pbrSetCache.get(key);
  if (cached) return cached;

  const S = 1024;
  const [aCanvas, aCtx] = createCanvas(S, S);
  const [rCanvas, rCtx] = createCanvas(S, S);
  const [bCanvas, bCtx] = createCanvas(S, S);
  const rand = createSeededRandom(86922);

  // Black marine Sikaflex caulk base
  aCtx.fillStyle = '#181412';
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, S, S);

  const strips = 22;
  const stripH = S / strips;
  const caulk = 4.0;

  for (let i = 0; i < strips; i++) {
    const sy = i * stripH + caulk * 0.5;
    const sh = stripH - caulk;
    const tone = Math.round((rand() - 0.5) * 22);
    const r = 192 + tone;
    const g = 138 + Math.round(tone * 0.72);
    const b = 86 + Math.round(tone * 0.48);

    aCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    aCtx.fillRect(0, sy, S, sh);

    rCtx.fillStyle = `rgb(${128 + Math.round((rand() - 0.5) * 18)}, 128, 128)`;
    rCtx.fillRect(0, sy, S, sh);

    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, sy + 1, S, sh - 2);

    // Fine straight teak pores & warm golden streaks
    for (let gIdx = 0; gIdx < 18; gIdx++) {
      const gy = sy + 2 + rand() * (sh - 4);
      aCtx.fillStyle =
        gIdx % 2 === 0 ? 'rgba(92, 54, 24, 0.14)' : 'rgba(238, 192, 134, 0.11)';
      aCtx.fillRect(0, gy, S, 1.2 + rand() * 1.4);
    }

    // Staggered butt-seam with teak wooden bungs
    const buttX = ((i * 211 + 120) % (S - 160)) + 80;
    aCtx.fillStyle = '#181412';
    aCtx.fillRect(buttX - 2, sy, 4, sh);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(buttX - 2, sy, 4, sh);
    for (const bx of [buttX - 12, buttX + 12]) {
      aCtx.fillStyle = `rgb(${r - 18}, ${g - 14}, ${b - 10})`;
      aCtx.beginPath();
      aCtx.arc(bx, sy + sh * 0.5, 3.2, 0, Math.PI * 2);
      aCtx.fill();
    }
  }

  const result: DetailedPbrTextureSet = {
    map: makeRepeatingTex(aCanvas, repeatX, repeatY, true),
    roughnessMap: makeRepeatingTex(rCanvas, repeatX, repeatY, false),
    bumpMap: makeRepeatingTex(bCanvas, repeatX, repeatY, false),
  };
  pbrSetCache.set(key, result);
  return result;
}

export function getYachtTeakTexture(repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  return getDetailedYachtTeakTextures(repeatX, repeatY).map;
}

/**
 * Weathered concrete quay & breakwater slab texture with aggregate bump detail.
 */
export function getHarborConcreteTexture(repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  return getCachedTexture(`harbor-concrete-hd-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    const rand = createSeededRandom(86401);
    ctx.fillStyle = '#92959a';
    ctx.fillRect(0, 0, 512, 512);

    // Formwork panel joints & tie-rod dimples
    ctx.strokeStyle = 'rgba(38, 42, 48, 0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 508, 508);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();

    for (const tx of [64, 192, 320, 448]) {
      for (const ty of [64, 192, 320, 448]) {
        ctx.fillStyle = 'rgba(42, 46, 52, 0.35)';
        ctx.beginPath();
        ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < 6500; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle =
        rand() > 0.52 ? 'rgba(238, 240, 244, 0.085)' : 'rgba(28, 30, 36, 0.095)';
      ctx.fillRect(x, y, 2 + rand() * 4, 2 + rand() * 4);
    }
    return makeRepeatingTex(c, repeatX, repeatY, true);
  });
}

/**
 * Corrugated ISO shipping container side texture + bump map for crisp 3D rib shadows.
 */
export function getContainerSideTexture(
  baseHex: string,
  brand: string,
  accentHex = '#f8fafc'
): THREE.CanvasTexture {
  return getCachedTexture(`harbor-iso-container-hd-${baseHex}-${brand}`, () => {
    const [c, ctx] = createCanvas(1024, 512);
    const rand = createSeededRandom(baseHex.charCodeAt(1) * 977 + brand.length * 131);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 1024, 512);

    // Crisp trapezoidal corrugation ribs
    const ribs = 36;
    const rw = 1024 / ribs;
    for (let i = 0; i < ribs; i++) {
      const rx = i * rw;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(rx, 26, rw * 0.24, 460);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(rx + rw * 0.24, 26, rw * 0.26, 460);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(rx + rw * 0.5, 26, rw * 0.24, 460);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
      ctx.fillRect(rx + rw * 0.74, 26, rw * 0.26, 460);
    }

    // Heavy top & bottom ISO rails + corner casting blocks
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.fillRect(0, 0, 1024, 26);
    ctx.fillRect(0, 486, 1024, 26);
    // Forklift pockets along bottom rail
    ctx.fillStyle = '#14161a';
    ctx.fillRect(360, 490, 78, 18);
    ctx.fillRect(586, 490, 78, 18);

    // Bold 1980s shipping line logo & BIC container code
    ctx.fillStyle = accentHex;
    ctx.font = '900 88px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brand, 76, 224);

    ctx.font = '800 28px "Courier New", monospace';
    ctx.fillText('PCU 864291 [0]', 760, 96);
    ctx.font = '700 22px "Courier New", monospace';
    ctx.fillText('45G1 · MAX GROSS 32.500 KG', 760, 132);
    ctx.fillText('TARE 3.780 KG · NET 28.720 KG', 80, 312);

    // Yellow/black height warning chevron on top corners
    ctx.fillStyle = '#facc15';
    ctx.fillRect(948, 30, 56, 36);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('2.9m', 952, 48);

    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = rand() > 0.42 ? 'rgba(92, 44, 22, 0.18)' : 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(rand() * 1024, 420 + rand() * 88, 6 + rand() * 22, 4 + rand() * 12);
    }

    return makeCanvasTexture(c);
  });
}

export function getContainerBumpTexture(): THREE.CanvasTexture {
  return getCachedTexture('harbor-iso-container-bump', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 512, 256);
    const ribs = 36;
    const rw = 512 / ribs;
    for (let i = 0; i < ribs; i++) {
      ctx.fillStyle = '#e6e6e6';
      ctx.fillRect(i * rw, 14, rw * 0.46, 228);
      ctx.fillStyle = '#282828';
      ctx.fillRect(i * rw + rw * 0.5, 14, rw * 0.46, 228);
    }
    return makeRepeatingTex(c, 1, 1, false);
  });
}

/**
 * Authentic ISO double cargo door end texture with 4 galvanized vertical locking rods,
 * rubber perimeter gaskets, cam keepers, hinges, and CSC data plates.
 */
export function getContainerDoorTexture(baseHex: string): THREE.CanvasTexture {
  return getCachedTexture(`harbor-iso-door-${baseHex}`, () => {
    const [c, ctx] = createCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    // Outer corner posts & header/sill
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, 0, 512, 28);
    ctx.fillRect(0, 484, 512, 28);
    ctx.fillRect(0, 0, 28, 512);
    ctx.fillRect(484, 0, 28, 512);

    // Horizontal pressed door ribs
    for (let r = 0; r < 5; r++) {
      const ry = 64 + r * 84;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(36, ry, 440, 26);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(36, ry + 26, 440, 22);
    }

    // Black rubber center & perimeter weather-seal gaskets
    ctx.strokeStyle = '#141619';
    ctx.lineWidth = 10;
    ctx.strokeRect(32, 32, 448, 448);
    ctx.fillStyle = '#141619';
    ctx.fillRect(251, 28, 10, 456);

    // 4 vertical galvanized steel locking bars + handles + cam keepers
    for (const lx of [118, 204, 308, 394]) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(lx - 5, 28, 10, 456);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(lx + 1, 28, 4, 456);
      for (const ky of [42, 168, 336, 458]) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(lx - 11, ky - 8, 22, 16);
      }
      // Lever handle
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(lx - 4, 286, 36, 12);
    }

    // CSC Safety Approval Plate & Weight Stencil
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(62, 356, 76, 54);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 20px "Courier New", monospace';
    ctx.fillText('PCU 864291', 286, 98);
    ctx.fillText('32.500 KG', 286, 128);

    return makeCanvasTexture(c);
  });
}

/**
 * Dacron Sailcloth texture with horizontal sail-panel seams, batten pockets,
 * draft stripes, and racing sail numbers ("US 86").
 */
export function getSailclothTexture(): THREE.CanvasTexture {
  return getCachedTexture('harbor-dacron-sailcloth', () => {
    const [c, ctx] = createCanvas(512, 1024);
    ctx.fillStyle = '#faf8f2';
    ctx.fillRect(0, 0, 512, 1024);

    // Horizontal stitched Dacron cloth panels
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    for (let y = 48; y < 1024; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // 4 full-width fiberglass batten pockets
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.52)';
    ctx.lineWidth = 5;
    for (const by of [210, 420, 640, 840]) {
      ctx.beginPath();
      ctx.moveTo(16, by);
      ctx.lineTo(496, by);
      ctx.stroke();
    }

    // Navy & turquoise 1986 regatta trim stripes + sail insignia "US 86"
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 690, 512, 22);
    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(0, 718, 512, 12);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
    ctx.fillText('US 86', 84, 360);

    // Corner reinforcement patches (head, tack, clew)
    ctx.fillStyle = 'rgba(226, 222, 210, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 1024, 96, 0, Math.PI * 2);
    ctx.arc(512, 1024, 96, 0, Math.PI * 2);
    ctx.arc(0, 0, 84, 0, Math.PI * 2);
    ctx.fill();

    return makeCanvasTexture(c);
  });
}

/**
 * Yellow-and-black hazard drop-off zone pavement decal for the Stolen Car Export Bay.
 */
export function getExportBayFloorTexture(): THREE.CanvasTexture {
  return getCachedTexture('harbor-export-bay-floor', () => {
    const [c, ctx] = createCanvas(512, 512);
    ctx.fillStyle = '#24262d';
    ctx.fillRect(0, 0, 512, 512);

    const border = 34;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 512, 512);
    ctx.rect(border, border, 512 - border * 2, 512 - border * 2);
    ctx.clip('evenodd');

    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#18181b';
    for (let s = -512; s < 1024; s += 48) {
      ctx.beginPath();
      ctx.moveTo(s, 0);
      ctx.lineTo(s + 24, 0);
      ctx.lineTo(s - 256 + 24, 512);
      ctx.lineTo(s - 256, 512);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.strokeRect(border + 8, border + 8, 512 - (border + 8) * 2, 512 - (border + 8) * 2);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.88)';
    ctx.font = '900 44px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AUTO EXPORT', 256, 208);
    ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.fillText('VERLADEZONE · [F]', 256, 266);
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(44, 246, 255, 0.85)';
    ctx.fillText('BARGELD SOFORT', 256, 314);

    return makeCanvasTexture(c);
  });
}

/**
 * Superyacht Helipad circle ("H") decal texture.
 */
export function getHelipadDecalTexture(): THREE.CanvasTexture {
  return getCachedTexture('harbor-helipad-decal', () => {
    const [c, ctx] = createCanvas(512, 512);
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(256, 256, 216, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([28, 18]);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 256, 182, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(176, 144, 36, 224);
    ctx.fillRect(300, 144, 36, 224);
    ctx.fillRect(176, 238, 160, 36);

    return makeCanvasTexture(c);
  });
}

/**
 * Ship hull name stencil texture (e.g. "MV ATLANTIC STAR" or "MY PALM ROYALE").
 */
export function getVesselNameplateTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  textHex: string
): THREE.CanvasTexture {
  return getCachedTexture(`harbor-vessel-plate-${title}-${bgHex}`, () => {
    const [c, ctx] = createCanvas(512, 128);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, 256, 52);
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subtitle, 256, 94);

    return makeCanvasTexture(c);
  });
}

/**
 * High-resolution weathered ashlar masonry & painted brickwork textureSet for the
 * monumental Harbor Entrance Lighthouse (both crimson-red and sea-salt-white bands).
 */
export function getLighthouseMasonryTextures(
  baseHex: string,
  repeatX = 4,
  repeatY = 2
): DetailedPbrTextureSet {
  const key = `harbor-lighthouse-masonry-${baseHex}-${repeatX}-${repeatY}`;
  const cached = pbrSetCache.get(key);
  if (cached) return cached;

  const S = 512;
  const [aCanvas, aCtx] = createCanvas(S, S);
  const [rCanvas, rCtx] = createCanvas(S, S);
  const [bCanvas, bCtx] = createCanvas(S, S);
  const rand = createSeededRandom(baseHex.charCodeAt(1) * 431 + 1926);

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#525252';
  bCtx.fillRect(0, 0, S, S);

  const rows = 10;
  const cols = 8;
  const rh = S / rows;
  const cw = S / cols;
  const mortar = 3.5;

  // Recessed mortar base
  aCtx.fillStyle = 'rgba(30, 28, 32, 0.28)';
  aCtx.fillRect(0, 0, S, S);

  for (let r = 0; r < rows; r++) {
    const offX = (r % 2) * (cw * 0.5);
    const by = r * rh + mortar * 0.5;
    const bh = rh - mortar;

    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offX + mortar * 0.5;
      const bw = cw - mortar;

      aCtx.fillStyle = baseHex;
      aCtx.fillRect(bx, by, bw, bh);

      const shade = (rand() - 0.5) * 0.14;
      aCtx.fillStyle =
        shade > 0
          ? `rgba(255, 255, 255, ${shade.toFixed(3)})`
          : `rgba(18, 16, 22, ${(-shade).toFixed(3)})`;
      aCtx.fillRect(bx, by, bw, bh);

      // Subtle beveled ashlar block face in bump & roughness maps
      bCtx.fillStyle = `rgb(${Math.round(196 + (rand() - 0.5) * 26)}, 196, 196)`;
      bCtx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      rCtx.fillStyle = `rgb(${Math.round(176 + (rand() - 0.5) * 32)}, 176, 176)`;
      rCtx.fillRect(bx, by, bw, bh);
    }
  }

  // Coastal sea-spray weathering & lime streaks
  for (let i = 0; i < 2200; i++) {
    const sx = rand() * S;
    const sy = rand() * S;
    aCtx.fillStyle =
      rand() > 0.48 ? 'rgba(248, 250, 252, 0.08)' : 'rgba(28, 25, 24, 0.085)';
    aCtx.fillRect(sx, sy, 2 + rand() * 5, 3 + rand() * 8);
  }

  const result: DetailedPbrTextureSet = {
    map: makeRepeatingTex(aCanvas, repeatX, repeatY, true),
    roughnessMap: makeRepeatingTex(rCanvas, repeatX, repeatY, false),
    bumpMap: makeRepeatingTex(bCanvas, repeatX, repeatY, false),
  };
  pbrSetCache.set(key, result);
  return result;
}
