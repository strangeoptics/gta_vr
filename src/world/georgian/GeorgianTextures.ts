import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

/**
 * Main signature Georgian Hotel aquamarine/turquoise stucco with subtle horizontal
 * architectural ashlar reveal seams and fine coastal plaster grain.
 */
export function getGeorgianTurquoiseStuccoTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-turquoise-stucco', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(193301);

    ctx.fillStyle = '#63aeb0';
    ctx.fillRect(0, 0, 256, 256);

    const courses = 8;
    const step = 256 / courses;
    for (let i = 0; i < courses; i++) {
      const shade = Math.round((rand() - 0.5) * 8);
      ctx.fillStyle = `rgb(${97 + shade}, ${174 + shade}, ${176 + shade})`;
      ctx.fillRect(0, i * step + 1, 256, step - 2);

      // Subtle recessed horizontal stucco reveal line
      ctx.fillStyle = 'rgba(26, 66, 70, 0.24)';
      ctx.fillRect(0, i * step, 256, 2);
      ctx.fillStyle = 'rgba(220, 248, 248, 0.14)';
      ctx.fillRect(0, i * step + 2, 256, 1);
    }

    for (let i = 0; i < 1800; i++) {
      const px = rand() * 256;
      const py = rand() * 256;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(20,54,58,0.065)';
      ctx.fillRect(px, py, 2, 2);
    }

    return makeCanvasTexture(c, 3, 5);
  });
}

/**
 * Lighter sky-aqua stucco used on the lower Floor 2 band beneath the gold cornice.
 */
export function getGeorgianLowerStuccoTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-lower-stucco', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(193302);

    ctx.fillStyle = '#9ac8ce';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(30,72,78,0.06)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, 4, 1);
  });
}

/**
 * Warm ivory/cream carved cast-stone texture for the central vertical spine,
 * arched penthouse spandrels, window sills, and Floor 2 balconettes.
 */
export function getGeorgianCreamStoneTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-cream-stone', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(193303);

    ctx.fillStyle = '#efe5d2';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,252,244,0.08)' : 'rgba(130,112,86,0.07)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, 2, 2);
  });
}

/**
 * Intricate Art Deco bronze-and-gold scrollwork filigree grille texture
 * for the 7 vertical central spine bays of The Georgian Hotel.
 */
export function getGeorgianFiligreeGrilleTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-filigree-grille', () => {
    const [c, ctx] = createCanvas(256, 384);

    // Cream outer stone reveal border
    ctx.fillStyle = '#eee3ce';
    ctx.fillRect(0, 0, 256, 384);

    // Deep recessed dark-espresso interior backing
    ctx.fillStyle = '#241812';
    ctx.fillRect(16, 16, 224, 352);

    // Outer gilt-bronze frame
    ctx.strokeStyle = '#d7a84a';
    ctx.lineWidth = 7;
    ctx.strokeRect(22, 22, 212, 340);

    // Upper geometric Art Deco lattice band
    ctx.strokeStyle = '#c8963c';
    ctx.lineWidth = 4;
    ctx.strokeRect(30, 30, 196, 76);
    for (let x = 46; x <= 210; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x + 14, 68);
      ctx.lineTo(x, 106);
      ctx.lineTo(x - 14, 68);
      ctx.closePath();
      ctx.stroke();
    }

    // Center ornate Baroque/Art Deco lyre & heart-scroll medallion
    const cx = 128;
    const cy = 200;
    ctx.strokeStyle = '#e0b354';
    ctx.lineWidth = 6;

    // Symmetrical S-scrolls forming the signature Georgian lyre/crest
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 68);
      ctx.bezierCurveTo(cx + dir * 74, cy - 66, cx + dir * 82, cy + 4, cx + dir * 32, cy + 22);
      ctx.bezierCurveTo(cx + dir * 72, cy + 38, cx + dir * 64, cy + 88, cx, cy + 84);
      ctx.stroke();

      // Inner curled volute spirals
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx + dir * 38, cy - 28, 18, 0, Math.PI * 1.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + dir * 30, cy + 52, 14, 0.3, Math.PI * 1.85);
      ctx.stroke();
      ctx.lineWidth = 6;
    }

    // Center vertical spear & starburst finial
    ctx.beginPath();
    ctx.moveTo(cx, cy - 78);
    ctx.lineTo(cx, cy + 90);
    ctx.stroke();

    ctx.fillStyle = '#e7be62';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 22);
    ctx.lineTo(cx + 16, cy);
    ctx.lineTo(cx, cy + 22);
    ctx.lineTo(cx - 16, cy);
    ctx.closePath();
    ctx.fill();

    // Lower geometric Art Deco fretwork band
    ctx.strokeStyle = '#c8963c';
    ctx.lineWidth = 4;
    ctx.strokeRect(30, 304, 196, 50);
    for (let x = 44; x <= 212; x += 24) {
      ctx.strokeRect(x - 8, 312, 16, 34);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Sculpted golden-yellow terracotta Art Deco parapet frieze texture for the
 * raised central crown of The Georgian Hotel.
 */
export function getGeorgianGoldCrestTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-gold-crest', () => {
    const [c, ctx] = createCanvas(1024, 256);

    // Rich sunlit golden-ochre terracotta base
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#f7c52b');
    grad.addColorStop(0.55, '#edb214');
    grad.addColorStop(1, '#d99a0b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    // Recessed shadow grooves for sculpted Art Deco relief depth
    ctx.strokeStyle = 'rgba(136, 82, 0, 0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 18, 1000, 220);
    ctx.strokeRect(24, 30, 976, 196);

    // Horizontal dentil & chevron molding bands
    ctx.fillStyle = 'rgba(148, 92, 0, 0.36)';
    for (let x = 36; x < 988; x += 28) {
      ctx.fillRect(x, 200, 14, 22);
      ctx.fillRect(x, 34, 14, 16);
    }

    // Repeating sculpted Art Deco palmette / sunburst medallions
    const medallions = [110, 270, 512, 754, 914];
    for (const mx of medallions) {
      const r = mx === 512 ? 64 : 44;
      ctx.strokeStyle = 'rgba(132, 78, 0, 0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(mx, 128, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 236, 150, 0.55)';
      ctx.lineWidth = 3;
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(mx + Math.cos(ang) * 14, 128 + Math.sin(ang) * 14);
        ctx.lineTo(mx + Math.cos(ang) * (r - 6), 128 + Math.sin(ang) * (r - 6));
        ctx.stroke();
      }
    }

    // Twin outer sculpted winged-crest pilaster panels
    for (const px of [36, 924]) {
      ctx.fillStyle = 'rgba(148, 88, 0, 0.24)';
      ctx.fillRect(px, 46, 64, 156);
      ctx.strokeStyle = 'rgba(255, 234, 138, 0.5)';
      ctx.lineWidth = 4;
      ctx.strokeRect(px + 6, 52, 52, 144);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Iconic gold metallic `"the GEORGIAN"` Art Deco facade lettering on the light-aqua
 * frieze band directly below the Floor 2 gold cornice.
 */
export function getGeorgianSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-facade-sign', () => {
    const [c, ctx] = createCanvas(1024, 192);

    // Light turquoise-aqua background matching the Floor 2 frieze
    ctx.fillStyle = '#8ec2c8';
    ctx.fillRect(0, 0, 1024, 192);

    // Subtle molded upper shadow under the gold cornice
    const topShadow = ctx.createLinearGradient(0, 0, 0, 32);
    topShadow.addColorStop(0, 'rgba(22, 56, 60, 0.35)');
    topShadow.addColorStop(1, 'rgba(22, 56, 60, 0)');
    ctx.fillStyle = topShadow;
    ctx.fillRect(0, 0, 1024, 32);

    // Crisp metallic gold gradient for raised 3D lettering illusion
    const goldGrad = ctx.createLinearGradient(0, 42, 0, 156);
    goldGrad.addColorStop(0, '#ffe484');
    goldGrad.addColorStop(0.45, '#e8ae28');
    goldGrad.addColorStop(0.85, '#b87c12');
    goldGrad.addColorStop(1, '#f0c44c');

    ctx.textBaseline = 'middle';

    // Small italic "the" script prefix on the left
    ctx.save();
    ctx.font = 'italic 700 44px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(26, 46, 48, 0.58)';
    ctx.fillText('the', 228, 86);
    ctx.fillStyle = goldGrad;
    ctx.fillText('the', 224, 82);
    ctx.restore();

    // Bold Art Deco serif "GEORGIAN" across the center
    const word = 'GEORGIAN';
    ctx.font = '700 108px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    const startX = 278;
    const stepX = 76;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      const lx = startX + i * stepX;
      // Drop shadow cast downward-right
      ctx.fillStyle = 'rgba(20, 44, 48, 0.62)';
      ctx.fillText(ch, lx + 5, 114);
      // Warm gold face
      ctx.fillStyle = goldGrad;
      ctx.fillText(ch, lx, 108);
      // Crisp bright bevel edge
      ctx.strokeStyle = 'rgba(255, 242, 180, 0.65)';
      ctx.lineWidth = 2;
      ctx.strokeText(ch, lx, 108);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Iconic crisp black-and-white vertical striped canvas awning texture
 * (used on vertical valance flaps and the curved barrel-vault entrance arch).
 */
export function getGeorgianAwningStripeTexture(repeatX = 12, repeatY = 1): THREE.CanvasTexture {
  return getCachedTexture(`georgian-awning-stripes-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(193308);

    // Alternating deep navy-black and crisp warm-white stripes along U
    const stripes = 4;
    const sw = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#181c26' : '#f4f2ec';
      ctx.fillRect(i * sw, 0, sw, 256);
    }

    // Subtle woven canvas grain
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Horizontal-striped awning texture so that on the sloped wing roof boxes
 * (where top-face V runs along Z), the stripes run cleanly DOWN the slope
 * from the hotel facade toward Ocean Drive.
 */
export function getGeorgianAwningRoofStripeTexture(repeatZ = 11): THREE.CanvasTexture {
  return getCachedTexture(`georgian-awning-roof-stripes-${repeatZ}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(193309);

    const stripes = 4;
    const sh = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#181c26' : '#f4f2ec';
      ctx.fillRect(0, i * sh, 256, sh);
    }

    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, 1, repeatZ);
  });
}

/**
 * Paired window glass map + emissiveMap with white Art Deco transom/mullions,
 * sheer ivory curtains, and subtle warm interior lighting (strictly bloom-safe).
 */
export function getGeorgianWindowTextures(lit: boolean): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const key = lit ? 'georgian-win-lit' : 'georgian-win-dim';
  const map = getCachedTexture(`${key}-map`, () => {
    const [c, ctx] = createCanvas(128, 192);

    // Interior room backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    if (lit) {
      grad.addColorStop(0, '#5a4a38');
      grad.addColorStop(0.55, '#c49860');
      grad.addColorStop(1, '#7a5c3c');
    } else {
      grad.addColorStop(0, '#16222c');
      grad.addColorStop(0.55, '#243542');
      grad.addColorStop(1, '#121b24');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 192);

    // Sheer light curtains draped on left & right inside glass
    ctx.fillStyle = lit ? 'rgba(248, 242, 224, 0.52)' : 'rgba(218, 232, 232, 0.28)';
    ctx.fillRect(10, 42, 24, 140);
    ctx.fillRect(94, 42, 24, 140);

    // Crisp white outer sash & horizontal upper transom bar + center vertical mullion
    ctx.fillStyle = '#f4f2eb';
    ctx.fillRect(0, 0, 128, 10);
    ctx.fillRect(0, 182, 128, 10);
    ctx.fillRect(0, 0, 10, 192);
    ctx.fillRect(118, 0, 10, 192);
    // Upper transom horizontal rail
    ctx.fillRect(6, 40, 116, 8);
    // Center vertical mullion
    ctx.fillRect(60, 44, 8, 142);

    return makeCanvasTexture(c);
  });

  const emissiveMap = getCachedTexture(`${key}-emissive`, () => {
    const [c, ctx] = createCanvas(128, 192);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 128, 192);

    if (lit) {
      const g = ctx.createLinearGradient(0, 46, 0, 182);
      g.addColorStop(0, '#ffd494');
      g.addColorStop(1, '#b87638');
      ctx.fillStyle = g;
      ctx.fillRect(12, 48, 46, 132);
      ctx.fillRect(70, 48, 46, 132);
      ctx.fillStyle = '#d49e58';
      ctx.fillRect(12, 12, 104, 26);
    } else {
      ctx.fillStyle = '#1b2b36';
      ctx.fillRect(12, 48, 46, 132);
      ctx.fillRect(70, 48, 46, 132);
    }
    return makeCanvasTexture(c);
  });

  return { map, emissiveMap };
}

/**
 * American flag texture for the tall rooftop flagpole above The Georgian crown.
 */
export function getGeorgianFlagTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-us-flag', () => {
    const [c, ctx] = createCanvas(256, 144);
    const stripeH = 144 / 13;
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#b22234' : '#f4f2ec';
      ctx.fillRect(0, i * stripeH, 256, stripeH + 0.5);
    }
    // Blue canton
    ctx.fillStyle = '#1f3264';
    ctx.fillRect(0, 0, 108, stripeH * 7);

    // Star grid
    ctx.fillStyle = '#f8f7f2';
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 6; col++) {
        ctx.beginPath();
        ctx.arc(10 + col * 17.5, 9 + r * 14.5, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return makeCanvasTexture(c);
  });
}

/**
 * Art Deco cream, turquoise, and gold geometric marble lobby floor texture.
 */
export function getGeorgianLobbyFloorTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-lobby-floor', () => {
    const [c, ctx] = createCanvas(512, 512);
    ctx.fillStyle = '#ede3cf';
    ctx.fillRect(0, 0, 512, 512);

    const step = 128;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = alt ? '#e8dcc4' : '#f3ebda';
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);

        ctx.strokeStyle = 'rgba(202, 152, 46, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 10, y + 10, step - 20, step - 20);

        ctx.fillStyle = '#3c898d';
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 2);
        ctx.lineTo(x + step * 0.5 + 10, y + 12);
        ctx.lineTo(x + step * 0.5, y + 22);
        ctx.lineTo(x + step * 0.5 - 10, y + 12);
        ctx.closePath();
        ctx.fill();
      }
    }
    return makeCanvasTexture(c, 5, 5);
  });
}

/**
 * Small vintage cream-and-gold sidewalk menu pedestal sign positioned on the left
 * in front of the turquoise planter boxes.
 */
export function getGeorgianMenuStandTexture(): THREE.CanvasTexture {
  return getCachedTexture('georgian-menu-stand', () => {
    const [c, ctx] = createCanvas(192, 256);
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(0, 0, 192, 256);

    ctx.strokeStyle = '#c89834';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 172, 236);

    ctx.fillStyle = '#2d686c';
    ctx.textAlign = 'center';
    ctx.font = 'italic 700 18px Georgia, serif';
    ctx.fillText('the', 96, 40);
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText('GEORGIAN', 96, 66);

    ctx.fillStyle = '#c89834';
    ctx.fillRect(42, 78, 108, 3);

    ctx.fillStyle = '#334155';
    ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SIRENA · VERANDA', 96, 106);
    ctx.fillText('THE GEORGIAN ROOM', 96, 128);
    ctx.fillText('COCKTAILS & DINING', 96, 150);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 11px "Segoe UI", Arial, sans-serif';
    ctx.fillText('OCEAN DRIVE · 1933', 96, 214);

    return makeCanvasTexture(c);
  });
}

/**
 * Illuminated Art Deco interior signage (Reception & "The Georgian Room" Cocktail Bar).
 */
export function getGeorgianLobbySignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  return getCachedTexture(`georgian-lobby-sign-${title}`, () => {
    const [c, ctx] = createCanvas(512, 144);
    ctx.fillStyle = '#143338';
    ctx.fillRect(0, 0, 512, 144);

    // Double Art Deco gold border with stepped corners
    ctx.strokeStyle = '#e8ba48';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 128);
    ctx.strokeStyle = 'rgba(232, 186, 72, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, 480, 112);

    ctx.fillStyle = '#f8d778';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 40px Georgia, "Times New Roman", serif';
    ctx.fillText(title, 256, 58);

    ctx.fillStyle = '#b4e8e6';
    ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subtitle, 256, 102);

    return makeCanvasTexture(c);
  });
}

/**
 * Framed 1930s Coastal Art Deco geometric sunburst & palm mural for the lobby walls.
 */
export function getGeorgianMuralTexture(variant: number): THREE.CanvasTexture {
  return getCachedTexture(`georgian-mural-${variant}`, () => {
    const [c, ctx] = createCanvas(256, 384);
    const grad = ctx.createLinearGradient(0, 0, 0, 384);
    if (variant === 0) {
      grad.addColorStop(0, '#173842');
      grad.addColorStop(0.52, '#3d8e92');
      grad.addColorStop(0.8, '#e8a45a');
      grad.addColorStop(1, '#204a50');
    } else {
      grad.addColorStop(0, '#2a2244');
      grad.addColorStop(0.48, '#a84d6c');
      grad.addColorStop(0.78, '#f0b85c');
      grad.addColorStop(1, '#1e424c');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 384);

    // Art Deco golden sunburst rays
    ctx.save();
    ctx.translate(128, 250);
    ctx.fillStyle = '#f6cc68';
    ctx.beginPath();
    ctx.arc(0, 0, 48, Math.PI, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(246, 204, 104, 0.52)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 56, Math.sin(a) * 56);
      ctx.lineTo(Math.cos(a) * 195, Math.sin(a) * 195);
      ctx.stroke();
    }
    ctx.restore();

    // Stylized Deco ocean wave chevrons
    ctx.strokeStyle = '#e8d8b0';
    ctx.lineWidth = 3;
    for (let y = 274; y <= 354; y += 20) {
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 32) {
        ctx.lineTo(x, y + (x % 64 === 0 ? -6 : 6));
      }
      ctx.stroke();
    }

    ctx.strokeStyle = '#e0b246';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 368);

    return makeCanvasTexture(c);
  });
}

/**
 * Iconic liminal mono-yellow striped chevron/arrow wallpaper (Backrooms Level 0 style)
 * with subtle vertical seams, repeating ochre arrow/diamond motifs, and light aging.
 */
export function getGeorgianLiminalWallpaperTexture(repeatX = 4, repeatY = 1): THREE.CanvasTexture {
  return getCachedTexture(`georgian-liminal-wallpaper-ao-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(198600);

    // Iconic mono-yellow Backrooms Level 0 base
    ctx.fillStyle = '#e0d16c';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle paper grain & light warm aging
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,248,185,0.09)' : 'rgba(112,98,28,0.09)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    // Repeating vertical stripes + chevron/arrow & dot columns matching the reference photos
    const colW = 32;
    for (let x = 0; x < 256; x += colW) {
      ctx.fillStyle = 'rgba(168, 152, 60, 0.30)';
      ctx.fillRect(x + 13, 0, 6, 256);

      ctx.strokeStyle = 'rgba(128, 114, 40, 0.65)';
      ctx.lineWidth = 2.2;
      for (let y = 8; y < 256; y += 24) {
        ctx.beginPath();
        ctx.moveTo(x + 16, y);
        ctx.lineTo(x + 22, y + 7);
        ctx.moveTo(x + 16, y);
        ctx.lineTo(x + 10, y + 7);
        ctx.moveTo(x + 16, y + 5);
        ctx.lineTo(x + 16, y + 15);
        ctx.stroke();

        ctx.fillStyle = 'rgba(136, 120, 44, 0.52)';
        ctx.fillRect(x + 1, y + 10, 3, 3);
      }
    }

    // Subtle vertical wallpaper seam
    ctx.fillStyle = 'rgba(104, 92, 32, 0.22)';
    ctx.fillRect(0, 0, 2, 256);

    // Realistic vertical Ambient Occlusion (ceiling crease shadow at top, floor contact shadow at bottom)
    const aoGrad = ctx.createLinearGradient(0, 0, 0, 256);
    aoGrad.addColorStop(0.0, 'rgba(34, 30, 10, 0.42)');
    aoGrad.addColorStop(0.11, 'rgba(34, 30, 10, 0.08)');
    aoGrad.addColorStop(0.32, 'rgba(255, 250, 200, 0.08)');
    aoGrad.addColorStop(0.76, 'rgba(0, 0, 0, 0.0)');
    aoGrad.addColorStop(0.92, 'rgba(42, 34, 12, 0.16)');
    aoGrad.addColorStop(1.0, 'rgba(28, 22, 8, 0.44)');
    ctx.fillStyle = aoGrad;
    ctx.fillRect(0, 0, 256, 256);

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Muted brownish-beige commercial corridor carpet with subtle mottled wear.
 */
export function getGeorgianLiminalCarpetTexture(repeatX = 6, repeatY = 12): THREE.CanvasTexture {
  return getCachedTexture(`georgian-liminal-carpet-clean-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(198601);

    // Clean warm honey-tan / golden-beige commercial carpet (matching Reference Images #1, #2 & #4)
    ctx.fillStyle = '#c8b06c';
    ctx.fillRect(0, 0, 256, 256);

    // Very subtle soft light/shadow tonal variation (no dark dirty blotches!)
    for (let i = 0; i < 16; i++) {
      const px = rand() * 256;
      const py = rand() * 256;
      const r = 24 + rand() * 48;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, rand() > 0.5 ? 'rgba(232, 214, 152, 0.12)' : 'rgba(156, 134, 74, 0.08)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine tight commercial loop-pile weave
    ctx.fillStyle = 'rgba(148, 128, 72, 0.06)';
    for (let y = 0; y < 256; y += 4) {
      ctx.fillRect(0, y, 256, 1);
    }
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(244,230,176,0.11)' : 'rgba(142,120,66,0.09)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Suspended acoustic drop-ceiling tile grid matching the reference photo.
 */
export function getGeorgianDropCeilingTexture(repeatX = 6, repeatY = 12): THREE.CanvasTexture {
  return getCachedTexture(`georgian-drop-ceiling-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(198602);

    ctx.fillStyle = '#b4ab76';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(72,66,36,0.14)' : 'rgba(225,218,168,0.08)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    // Acoustic tile grid seams
    ctx.strokeStyle = 'rgba(76, 70, 38, 0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}
