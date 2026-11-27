import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

/**
 * Gritty, heavily worn light linoleum floor tiles with scuffs, dark stains,
 * and subtle straw/wood-shaving specks.
 */
export function getPetShopFloorTexture(repeatX = 7, repeatY = 2): THREE.CanvasTexture {
  return getCachedTexture(`petshop-floor-${repeatX}-${repeatY}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9401);

    ctx.fillStyle = '#c9c1ae';
    ctx.fillRect(0, 0, 256, 256);

    const tiles = 4;
    const step = 256 / tiles;
    for (let r = 0; r < tiles; r++) {
      for (let col = 0; col < tiles; col++) {
        const shade = Math.round((rand() - 0.5) * 22);
        const rr = 198 + shade;
        const gg = 190 + shade;
        const bb = 170 + shade;
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.fillRect(col * step + 1, r * step + 1, step - 2, step - 2);

        // Tile grout seams
        ctx.strokeStyle = 'rgba(42, 36, 28, 0.42)';
        ctx.lineWidth = 2;
        ctx.strokeRect(col * step, r * step, step, step);
      }
    }

    // Grime & water-stain blotches
    for (let i = 0; i < 28; i++) {
      const gx = rand() * 256;
      const gy = rand() * 256;
      const gr = 10 + rand() * 26;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      grad.addColorStop(0, `rgba(58, 48, 34, ${0.14 + rand() * 0.14})`);
      grad.addColorStop(1, 'rgba(58, 48, 34, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scuff marks & fine dirt grain
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.35 ? 'rgba(45,38,28,0.14)' : 'rgba(225,212,175,0.15)';
      ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 3, 1 + rand() * 2);
    }

    // Fine scattered straw & wood shavings baked into tile texture
    for (let i = 0; i < 85; i++) {
      ctx.save();
      ctx.translate(rand() * 256, rand() * 256);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = rand() > 0.4 ? '#c2a15b' : '#9c7c3e';
      ctx.fillRect(-5, -1, 6 + rand() * 9, 1.5);
      ctx.restore();
    }

    return makeCanvasTexture(c, repeatX, repeatY);
  });
}

/**
 * Low, slightly water-stained yellowish acoustic ceiling tiles.
 */
export function getPetShopCeilingTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-ceiling', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9402);

    ctx.fillStyle = '#bfb49a';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(72, 62, 46, 0.34)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }

    // Water-leak stains
    for (let i = 0; i < 12; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 14 + rand() * 34;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, 'rgba(92, 74, 44, 0.24)');
      grad.addColorStop(1, 'rgba(92, 74, 44, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = 'rgba(55, 48, 38, 0.1)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    return makeCanvasTexture(c, 5, 2);
  });
}

/**
 * Aged yellowed plaster / wood-scuffed interior wall texture.
 */
export function getPetShopWallTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-wall', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9403);

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#9c8f76');
    grad.addColorStop(0.6, '#877a62');
    grad.addColorStop(1, '#5c513e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,245,220,0.05)' : 'rgba(24,18,12,0.09)';
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 4, 2 + rand() * 4);
    }

    return makeCanvasTexture(c, 4, 2);
  });
}

/**
 * Aged yellowed paper window sign with bold red "PETS" lettering.
 * When `mirrored` is true, renders horizontally flipped (seen from inside the shop).
 */
export function getPetsWindowSignTexture(mirrored: boolean): THREE.CanvasTexture {
  return getCachedTexture(`petshop-sign-pets-${mirrored ? 'mirror' : 'front'}`, () => {
    const [c, ctx] = createCanvas(512, 256);
    const rand = createSeededRandom(9404);

    // Aged yellowed poster board
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#ddd0ae');
    grad.addColorStop(0.5, '#d2c29b');
    grad.addColorStop(1, '#bfa97e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Age grime & sun-fading spots
    for (let i = 0; i < 14; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 18 + rand() * 44;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(92, 68, 34, 0.22)');
      g.addColorStop(1, 'rgba(92, 68, 34, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(80, 58, 32, 0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);

    // Bold weathered red "PETS"
    ctx.save();
    if (mirrored) {
      ctx.translate(512, 0);
      ctx.scale(-1, 1);
    }
    ctx.fillStyle = '#9c241b';
    ctx.font = '900 162px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PETS', 256, 136);
    ctx.restore();

    // Yellowed masking-tape corners
    ctx.fillStyle = 'rgba(218, 198, 138, 0.72)';
    ctx.fillRect(8, 8, 48, 22);
    ctx.fillRect(456, 8, 48, 22);
    ctx.fillRect(8, 226, 48, 22);
    ctx.fillRect(456, 226, 48, 22);

    return makeCanvasTexture(c);
  });
}

/**
 * Yellowed handmade/printed "Puppies & Birds" window sign.
 */
export function getPuppiesBirdsSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-sign-puppies-birds', () => {
    const [c, ctx] = createCanvas(512, 288);
    const rand = createSeededRandom(9405);

    const grad = ctx.createLinearGradient(0, 0, 0, 288);
    grad.addColorStop(0, '#e3d8ba');
    grad.addColorStop(1, '#c9b892');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 288);

    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = 'rgba(72, 56, 36, 0.08)';
      ctx.fillRect(rand() * 512, rand() * 288, 2, 2);
    }

    ctx.strokeStyle = 'rgba(76, 62, 42, 0.45)';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 496, 272);

    ctx.fillStyle = '#1f1b16';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 94px Georgia, "Times New Roman", serif';
    ctx.fillText('Puppies', 256, 98);
    ctx.font = '700 90px Georgia, "Times New Roman", serif';
    ctx.fillText('& Birds', 256, 204);

    // Masking tape strips
    ctx.fillStyle = 'rgba(214, 194, 134, 0.78)';
    ctx.fillRect(14, 6, 52, 20);
    ctx.fillRect(446, 6, 52, 20);

    return makeCanvasTexture(c);
  });
}

/**
 * Small yellowed taped flyer / notice on the window glass.
 */
export function getWindowFlyerTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-window-flyer', () => {
    const [c, ctx] = createCanvas(256, 320);
    ctx.fillStyle = '#dfd3b2';
    ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = '#6c5c42';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 244, 308);

    ctx.fillStyle = '#2c241b';
    ctx.font = '700 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('TROPICAL FISH', 128, 54);
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText('REPTILES & FEED', 128, 92);

    ctx.fillStyle = '#8b261d';
    ctx.font = '900 32px Impact, sans-serif';
    ctx.fillText('OPEN DAILY', 128, 154);

    ctx.fillStyle = '#3b3328';
    ctx.font = '600 18px "Courier New", monospace';
    ctx.fillText('SEED · CAGES · TOYS', 128, 212);
    ctx.fillText('LIVE CRICKETS', 128, 248);
    ctx.fillText('CASH ONLY', 128, 286);

    return makeCanvasTexture(c);
  });
}

/**
 * Weathered 90s New York exterior storefront fascia sign.
 */
export function getPetShopFasciaTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-exterior-fascia', () => {
    const [c, ctx] = createCanvas(1024, 160);
    const rand = createSeededRandom(9406);

    ctx.fillStyle = '#1b241f';
    ctx.fillRect(0, 0, 1024, 160);

    // Grime weathering
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,245,215,0.04)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(rand() * 1024, rand() * 160, 3, 3);
    }

    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 1008, 144);

    ctx.fillStyle = '#e04235';
    ctx.font = '900 72px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('PETS', 38, 82);

    ctx.fillStyle = '#f0e2be';
    ctx.font = '700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PUPPIES · BIRDS · AQUARIUMS', 566, 68);

    ctx.fillStyle = '#c7b589';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('EST. 1984  ·  EXOTIC REPTILES  ·  FEED & SUPPLIES', 566, 120);

    return makeCanvasTexture(c);
  });
}

/**
 * Densely packed colorful pet food bags, seed boxes, and accessories for wooden wall shelves.
 */
export function getPetFoodShelfTexture(seed: number): THREE.CanvasTexture {
  return getCachedTexture(`petshop-food-shelf-${seed}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(seed);

    ctx.fillStyle = '#33281d';
    ctx.fillRect(0, 0, 256, 256);

    const bagColors = [
      '#c9382a', '#d98a1e', '#2c7a3f', '#275ea8', '#b8427a',
      '#d9c64e', '#e36426', '#4c8f78', '#ece2c8', '#7d4c9e',
    ];

    const rows = 5;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      // Wooden shelf plank
      ctx.fillStyle = '#735333';
      ctx.fillRect(0, y + rh - 7, 256, 7);
      ctx.fillStyle = '#47311c';
      ctx.fillRect(0, y + rh - 2, 256, 2);

      let x = 4;
      while (x < 246) {
        const w = 15 + Math.floor(rand() * 20);
        const h = 26 + Math.floor(rand() * 15);
        const clampedW = Math.min(w, 252 - x);
        const col = bagColors[Math.floor(rand() * bagColors.length)];
        ctx.fillStyle = col;
        ctx.fillRect(x, y + rh - 7 - h, clampedW, h);

        // Label stripe on each bag/box
        ctx.fillStyle = 'rgba(255, 248, 226, 0.72)';
        ctx.fillRect(x + 2, y + rh - 7 - h + 6, Math.max(4, clampedW - 4), 8);
        ctx.fillStyle = 'rgba(25, 20, 15, 0.45)';
        ctx.fillRect(x + 4, y + rh - 7 - h + 16, Math.max(3, clampedW - 8), 3);

        x += w + 3;
      }
    }

    return makeCanvasTexture(c, 2, 1);
  });
}

/**
 * Gritty corrugated cardboard box texture with tape & pet-feed markings.
 */
export function getCardboardBoxTexture(seed = 9410): THREE.CanvasTexture {
  return getCachedTexture(`petshop-cardboard-${seed}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(seed);

    ctx.fillStyle = '#9c784c';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,195,0.06)' : 'rgba(42,26,12,0.09)';
      ctx.fillRect(rand() * 256, rand() * 256, 3, 2);
    }

    // Packing tape stripe
    ctx.fillStyle = 'rgba(186, 156, 102, 0.72)';
    ctx.fillRect(0, 26, 256, 22);

    // Shipping label
    ctx.fillStyle = '#e5dcc4';
    ctx.fillRect(24, 72, 110, 62);
    ctx.fillStyle = '#24201b';
    ctx.fillRect(32, 84, 88, 6);
    ctx.fillRect(32, 98, 72, 4);
    ctx.fillRect(32, 110, 92, 4);

    // Stenciled text
    ctx.fillStyle = 'rgba(38, 26, 16, 0.72)';
    ctx.font = '900 28px Impact, sans-serif';
    ctx.fillText('BIRD SEED', 24, 190);
    ctx.font = '700 18px "Courier New", monospace';
    ctx.fillText('NYC SUPPLY CO.', 24, 222);

    return makeCanvasTexture(c);
  });
}

/**
 * Procedural wire-cage mesh texture (transparent openings + metallic wire bars).
 */
export function getWireMeshTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-wire-mesh', () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.clearRect(0, 0, 128, 128);

    // Vertical bars
    ctx.fillStyle = '#b4bcc4';
    for (let x = 0; x < 128; x += 16) {
      ctx.fillRect(x, 0, 3, 128);
    }
    // Horizontal crossbars
    ctx.fillStyle = '#9aa3ad';
    for (let y = 0; y < 128; y += 32) {
      ctx.fillRect(0, y, 128, 3);
    }

    return makeCanvasTexture(c, 2, 2);
  });
}

/**
 * Glowing cyan-blue aquarium water backdrop with aquatic plants and gravel.
 */
export function getAquariumBackdropTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-aquarium-bg', () => {
    const [c, ctx] = createCanvas(256, 160);
    const rand = createSeededRandom(9420);

    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, '#58c4d8');
    grad.addColorStop(0.55, '#1d6c7d');
    grad.addColorStop(0.84, '#134652');
    grad.addColorStop(1, '#5c4e36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);

    // Aquatic plants
    ctx.strokeStyle = '#2f8a4b';
    ctx.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      const px = 14 + i * 18 + (rand() - 0.5) * 6;
      const h = 40 + rand() * 75;
      ctx.beginPath();
      ctx.moveTo(px, 140);
      ctx.quadraticCurveTo(px + (rand() - 0.5) * 24, 140 - h * 0.5, px + (rand() - 0.5) * 16, 140 - h);
      ctx.stroke();
    }

    // Gravel bed
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#8c7a56' : '#4a3d27';
      ctx.fillRect(rand() * 256, 134 + rand() * 26, 3 + rand() * 3, 2 + rand() * 3);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Warm orange-red heat-lamp terrarium backdrop with bedding and rocks.
 */
export function getTerrariumBackdropTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-terrarium-bg', () => {
    const [c, ctx] = createCanvas(256, 160);
    const rand = createSeededRandom(9421);

    const grad = ctx.createRadialGradient(128, 22, 12, 128, 86, 165);
    grad.addColorStop(0, '#ffb45c');
    grad.addColorStop(0.42, '#c85a22');
    grad.addColorStop(0.8, '#592311');
    grad.addColorStop(1, '#2d140a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);

    // Wood-chip & sand bedding
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rand() > 0.45 ? '#b37a42' : '#633c1b';
      ctx.fillRect(rand() * 256, 122 + rand() * 38, 4 + rand() * 6, 2 + rand() * 3);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Slightly dirty, frost-edged glass texture for the NYC storefront window.
 */
export function getGrimyWindowGlassTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-grimy-glass', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9422);

    ctx.clearRect(0, 0, 256, 256);

    // Subtle cold winter condensation/frost around the outer border
    const edgeGrad = ctx.createRadialGradient(128, 128, 72, 128, 128, 178);
    edgeGrad.addColorStop(0, 'rgba(210, 228, 240, 0.06)');
    edgeGrad.addColorStop(0.75, 'rgba(195, 214, 228, 0.16)');
    edgeGrad.addColorStop(1, 'rgba(170, 188, 200, 0.34)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 256, 256);

    // Fine water-streak grime
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = 'rgba(215, 225, 232, 0.12)';
      ctx.fillRect(rand() * 256, rand() * 256, 1.5, 4 + rand() * 14);
    }

    return makeCanvasTexture(c);
  });
}

/**
 * Heavy weathered burgundy woven cotton/linen cloth texture with subtle weave & border hem.
 */
export function getGremlinClothTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-gremlin-cloth', () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(9486);

    // Deep weathered burgundy base
    ctx.fillStyle = '#682128';
    ctx.fillRect(0, 0, 256, 256);

    // Fine woven warp & weft threads
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255, 220, 210, 0.055)' : 'rgba(20, 6, 8, 0.11)';
      ctx.fillRect(0, y, 256, 1.5);
    }
    for (let x = 0; x < 256; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(255, 215, 200, 0.045)' : 'rgba(18, 5, 7, 0.09)';
      ctx.fillRect(x, 0, 1.5, 256);
    }

    // Subtle dusty worn patches & fold shading variation
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(220, 195, 175, 0.04)' : 'rgba(24, 6, 8, 0.07)';
      ctx.fillRect(rand() * 256, rand() * 256, 3 + rand() * 10, 2 + rand() * 6);
    }

    // Darker woven border stripe & stitched hem near all 4 cloth edges
    ctx.strokeStyle = 'rgba(42, 11, 15, 0.65)';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 228, 228);

    ctx.strokeStyle = 'rgba(188, 148, 112, 0.42)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(18, 18, 220, 220);
    ctx.setLineDash([]);

    return makeCanvasTexture(c);
  });
}
