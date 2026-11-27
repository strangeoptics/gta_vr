import * as THREE from 'three';

export interface BounderTextureSet {
  lowerStripeTex: THREE.CanvasTexture;
  upperSidingTex: THREE.CanvasTexture;
  doorTex: THREE.CanvasTexture;
  plateTex: THREE.CanvasTexture;
  blindsTex: THREE.CanvasTexture;
  awningTex: THREE.CanvasTexture;
}

let cachedTextures: BounderTextureSet | null = null;

function createCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D-Kontext für Fleetwood-Bounder-Textur konnte nicht erstellt werden.');
  }
  return { canvas, ctx };
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lower hull belt (y = 0.56..1.68): sun-weathered aluminum siding with the iconic
 * 1986 Fleetwood Bounder 4-band stripes (espresso, burnt orange, mustard gold, warm brown),
 * basement storage compartment hatches, and New Mexico desert dust near the bottom.
 */
function createLowerStripeTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(1024, 256);

  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0.0, '#e3d8be');
  baseGrad.addColorStop(0.72, '#d2c4a6');
  baseGrad.addColorStop(1.0, '#b39f7e');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 1024, 256);

  // Fine horizontal aluminum siding ribs
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(0, y, 1024, 2);
    ctx.fillStyle = 'rgba(65, 50, 32, 0.08)';
    ctx.fillRect(0, y + 3, 1024, 1);
  }

  // Iconic 1986 Fleetwood Bounder 4-band stripes
  ctx.fillStyle = '#3d2a1c'; // Espresso top pinstripe
  ctx.fillRect(0, 16, 1024, 7);
  ctx.fillStyle = '#bf5624'; // Burnt orange / rust
  ctx.fillRect(0, 28, 1024, 34);
  ctx.fillStyle = '#d69734'; // Mustard gold / amber
  ctx.fillRect(0, 62, 1024, 32);
  ctx.fillStyle = '#744b2b'; // Warm saddle brown
  ctx.fillRect(0, 94, 1024, 28);
  ctx.fillStyle = '#382518'; // Lower dark pinstripe
  ctx.fillRect(0, 126, 1024, 6);

  // Basement storage compartment hatches along lower skirt
  ctx.strokeStyle = 'rgba(42, 32, 22, 0.48)';
  ctx.lineWidth = 2.5;
  const compartments: Array<[number, number, number, number]> = [
    [168, 154, 144, 82],
    [338, 154, 154, 82],
    [518, 154, 152, 82],
    [698, 154, 134, 82],
  ];
  for (const [cx, cy, cw, ch] of compartments) {
    ctx.strokeRect(cx, cy, cw, ch);
    ctx.fillStyle = '#d4d8de';
    ctx.fillRect(cx + cw * 0.5 - 7, cy + 12, 14, 6);
    ctx.fillStyle = '#24262b';
    ctx.fillRect(cx + cw * 0.5 - 2, cy + 14, 4, 2);
  }

  // Subtle desert weathering & rain streaks
  for (let i = 0; i < 120; i++) {
    const x = (i * 79) % 1024;
    const h = 16 + ((i * 23) % 52);
    const y = (i * 37) % (256 - h);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 72, 48, 0.055)' : 'rgba(255, 248, 232, 0.045)';
    ctx.fillRect(x, y, 2 + (i % 3), h);
  }

  return finalizeTexture(canvas);
}

/**
 * Upper cream aluminum siding (y = 1.68..2.98) with panel seams and retro BOUNDER script.
 */
function createUpperSidingTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(1024, 256);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#ece4cf');
  grad.addColorStop(1.0, '#e0d6bc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.fillRect(0, y, 1024, 2);
    ctx.fillStyle = 'rgba(65, 50, 32, 0.07)';
    ctx.fillRect(0, y + 3, 1024, 1);
  }

  // Vertical aluminum panel seams
  ctx.strokeStyle = 'rgba(54, 42, 28, 0.20)';
  ctx.lineWidth = 2;
  for (const sx of [160, 340, 520, 700, 860]) {
    ctx.beginPath();
    ctx.moveTo(sx, 6);
    ctx.lineTo(sx, 250);
    ctx.stroke();
  }

  // Retro 1986 "BOUNDER" script badge
  ctx.save();
  ctx.font = 'italic 900 38px Georgia, serif';
  ctx.fillStyle = '#4a2b18';
  ctx.fillText('BOUNDER', 72, 212);
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.fillStyle = '#7d4623';
  ctx.fillText('BY FLEETWOOD', 82, 232);
  ctx.restore();

  return finalizeTexture(canvas);
}

/**
 * Camper entry door with the iconic Breaking Bad detail:
 * 5 bullet holes patched over with strips of beige masking tape!
 */
function createEntryDoorTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 512);

  // Cream aluminum door skin matching the Bounder siding
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#e8e0ca');
  grad.addColorStop(0.65, '#dbd0b4');
  grad.addColorStop(1, '#c3b292');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Outer aluminum door frame
  ctx.strokeStyle = '#9aa0a8';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 502);

  // Matching side stripes continuing across the door
  ctx.fillStyle = '#3d2a1c';
  ctx.fillRect(10, 220, 236, 9);
  ctx.fillStyle = '#bf5624';
  ctx.fillRect(10, 234, 236, 36);
  ctx.fillStyle = '#d69734';
  ctx.fillRect(10, 270, 236, 34);
  ctx.fillStyle = '#744b2b';
  ctx.fillRect(10, 304, 236, 30);

  // Upper frosted RV door window cutout
  ctx.fillStyle = '#1b2432';
  ctx.fillRect(36, 44, 184, 146);
  ctx.strokeStyle = '#b4bac2';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 44, 184, 146);
  // Subtle Venetian blind slats inside door window
  ctx.fillStyle = 'rgba(222, 212, 190, 0.28)';
  for (let y = 56; y < 182; y += 12) {
    ctx.fillRect(42, y, 172, 4);
  }

  // Iconic Breaking Bad detail: 5 bullet holes patched with criss-cross beige masking tape!
  const bulletHoles: Array<[number, number, number]> = [
    [98, 252, -0.18],
    [146, 268, 0.22],
    [118, 296, 0.08],
    [164, 312, -0.26],
    [104, 332, 0.15],
  ];
  for (const [bx, by, angle] of bulletHoles) {
    // Dark jagged bullet dent peeking slightly beneath tape edge
    ctx.fillStyle = '#1d1612';
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();

    // Beige masking tape strip over the hole
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);
    ctx.fillStyle = '#dfd1a7';
    ctx.fillRect(-16, -7, 32, 14);
    ctx.strokeStyle = 'rgba(130, 112, 74, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-16, -7, 32, 14);
    // Faint dark shadow of the hole showing through the tape
    ctx.fillStyle = 'rgba(38, 28, 18, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Chrome paddle latch handle
  ctx.fillStyle = '#25282e';
  ctx.fillRect(26, 258, 22, 34);
  ctx.fillStyle = '#d4dae2';
  ctx.fillRect(30, 264, 14, 22);

  return finalizeTexture(canvas);
}

/**
 * Classic 1980s New Mexico yellow/red license plate ("LAND OF ENCHANTMENT").
 */
function createLicensePlateTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 128);

  // Warm golden-yellow New Mexico plate background
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(0, 0, 256, 128);

  // Red border
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);

  // Top header
  ctx.fillStyle = '#b91c1c';
  ctx.font = '800 18px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEW MEXICO', 128, 29);

  // Plate number (classic 80s Albuquerque RV tag)
  ctx.font = '900 48px Consolas, monospace';
  ctx.fillStyle = '#991b1b';
  ctx.fillText('247·RVW', 128, 86);

  // Footer
  ctx.font = '700 12px "Segoe UI", sans-serif';
  ctx.fillStyle = '#b91c1c';
  ctx.fillText('LAND OF ENCHANTMENT · 86', 128, 110);

  return finalizeTexture(canvas);
}

/**
 * Warm tan Venetian blinds visible behind tinted camper windows.
 */
function createBlindsTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(128, 128);
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 4; y < 124; y += 9) {
    ctx.fillStyle = '#cfc2a3';
    ctx.fillRect(4, y, 120, 5);
    ctx.fillStyle = '#8b7b5c';
    ctx.fillRect(4, y + 5, 120, 1.5);
  }
  // Vertical blind cords
  ctx.fillStyle = '#e8dfc8';
  ctx.fillRect(28, 0, 2, 128);
  ctx.fillRect(98, 0, 2, 128);

  return finalizeTexture(canvas);
}

/**
 * Rolled-up retro striped RV awning fabric (cream, burnt orange, brown).
 */
function createAwningTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256, 64);
  const stripes = ['#efe6cf', '#c45d28', '#d99a36', '#744b2b'];
  const stripeW = 16;
  for (let x = 0; x < 256; x += stripeW) {
    ctx.fillStyle = stripes[(x / stripeW) % stripes.length];
    ctx.fillRect(x, 0, stripeW, 64);
  }
  return finalizeTexture(canvas);
}

export function getBounderTextures(): BounderTextureSet {
  if (!cachedTextures) {
    cachedTextures = {
      lowerStripeTex: createLowerStripeTexture(),
      upperSidingTex: createUpperSidingTexture(),
      doorTex: createEntryDoorTexture(),
      plateTex: createLicensePlateTexture(),
      blindsTex: createBlindsTexture(),
      awningTex: createAwningTexture(),
    };
  }
  return cachedTextures;
}
