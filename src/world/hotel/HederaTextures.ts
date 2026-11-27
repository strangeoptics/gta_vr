import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas } from '../kit/MaterialLibrary';

function makeRepeatTexture(canvas: HTMLCanvasElement, rx: number, ry: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTealStuccoTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const rand = createSeededRandom(8611);

  ctx.fillStyle = '#3b9b8e';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal Art Deco stone/stucco courses & coastal weathering
  const courses = 8;
  const step = 256 / courses;
  for (let i = 0; i < courses; i++) {
    const shade = Math.round((rand() - 0.5) * 10);
    ctx.fillStyle = `rgb(${58 + shade}, ${154 + shade}, ${141 + shade})`;
    ctx.fillRect(0, i * step + 1, 256, step - 2);

    ctx.fillStyle = 'rgba(20, 52, 48, 0.28)';
    ctx.fillRect(0, i * step, 256, 2);
  }

  for (let i = 0; i < 1600; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(18,45,42,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  return makeRepeatTexture(canvas, 3, 4);
}

export function createLimestoneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const rand = createSeededRandom(8612);

  ctx.fillStyle = '#c9c2ad';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const d = Math.round((rand() - 0.5) * 12);
      ctx.fillStyle = `rgb(${198 + d}, ${191 + d}, ${170 + d})`;
      ctx.fillRect(c * 64 + offset + 1, r * rh + 1, 62, rh - 2);
    }
    ctx.fillStyle = 'rgba(82, 76, 62, 0.25)';
    ctx.fillRect(0, r * rh, 256, 2);
  }

  return makeRepeatTexture(canvas, 3, 2);
}

export function createOrnamentalSpineTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 512);

  // Cream carved limestone vertical strip
  ctx.fillStyle = '#d8cfb8';
  ctx.fillRect(0, 0, 128, 512);

  // Alternating terracotta/bronze Art Deco filigree grilles & carved stone medallions
  const floors = 5;
  const fh = 512 / floors;
  for (let i = 0; i < floors; i++) {
    const y = i * fh;

    // Carved stone chevron frame
    ctx.strokeStyle = '#9c8e72';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, y + 6, 108, fh - 12);

    // Upper terracotta/bronze ornate lattice grille
    ctx.fillStyle = '#3d241b';
    ctx.fillRect(18, y + 14, 92, fh * 0.52);

    ctx.strokeStyle = '#c47a44';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, y + 16, 88, fh * 0.52 - 4);

    // Filigree diamond/sunburst motif
    const cx = 64;
    const cy = y + 14 + fh * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx, y + 18);
    ctx.lineTo(104, cy);
    ctx.lineTo(cx, y + 12 + fh * 0.52);
    ctx.lineTo(24, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();

    // Lower stone relief diamond
    ctx.strokeStyle = '#a89a7e';
    ctx.lineWidth = 2.5;
    const ly = y + fh * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, ly - 12);
    ctx.lineTo(cx + 28, ly);
    ctx.lineTo(cx, ly + 12);
    ctx.lineTo(cx - 28, ly);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createHederaAwningTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 512);
  const rand = createSeededRandom(8613);

  // Iconic pale butter-yellow canvas awning
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#dbd57c');
  grad.addColorStop(0.75, '#ece694');
  grad.addColorStop(1, '#dfd882');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle canvas seam lines & light coastal patina
  ctx.strokeStyle = 'rgba(130, 122, 62, 0.22)';
  ctx.lineWidth = 3;
  for (let x = 128; x < 1024; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  for (let i = 0; i < 45; i++) {
    const px = rand() * 1024;
    const py = rand() * 512;
    const r = 18 + rand() * 52;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(142, 134, 68, 0.14)');
    g.addColorStop(1, 'rgba(142, 134, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right-side "HEDERA" Art Deco emblem & lettering on the sloped canopy
  const logoX = 760;
  const logoY = 392;
  ctx.strokeStyle = '#8b8348';
  ctx.fillStyle = '#7e763e';
  ctx.lineWidth = 4;

  // Geometric Art Deco diamond emblem
  ctx.beginPath();
  ctx.moveTo(logoX - 115, logoY - 22);
  ctx.lineTo(logoX - 95, logoY);
  ctx.lineTo(logoX - 115, logoY + 22);
  ctx.lineTo(logoX - 135, logoY);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(logoX - 115, logoY, 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '700 44px "Segoe UI", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HEDERA', logoX - 80, logoY + 2);

  // Subtle trim line along bottom edge
  ctx.fillStyle = 'rgba(122, 114, 56, 0.35)';
  ctx.fillRect(0, 494, 1024, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createTerraceMosaicTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 64);

  // Dark bronze & gold Art Deco geometric diamond border
  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(0, 0, 256, 64);

  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 4, 252, 56);

  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x + 16, 8);
    ctx.lineTo(x + 30, 32);
    ctx.lineTo(x + 16, 56);
    ctx.lineTo(x + 2, 32);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#9c7834';
    ctx.beginPath();
    ctx.arc(x + 16, 32, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  return makeRepeatTexture(canvas, 6, 1);
}

export function createLobbyFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);

  // Cream Art Deco marble & dark espresso-gold geometric tile pattern
  ctx.fillStyle = '#e6dcc8';
  ctx.fillRect(0, 0, 512, 512);

  const step = 128;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const dark = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = dark ? '#dfd3bc' : '#ebe3d2';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);

      // Gold Art Deco corner inlay
      ctx.strokeStyle = 'rgba(196, 152, 62, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 10, y + 10, step - 20, step - 20);

      // Small dark-teal diamond cabochon at tile intersections
      ctx.fillStyle = '#2d5a58';
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x, y + 10);
      ctx.lineTo(x - 10, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  return makeRepeatTexture(canvas, 8, 6);
}

export function createKitchenTileTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const dark = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = dark ? '#cfd5d8' : '#3a424a';
      ctx.fillRect(x, y, step, step);
      ctx.strokeStyle = 'rgba(20, 24, 28, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  return makeRepeatTexture(canvas, 3, 6);
}

export function createLobbySignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 160);
  ctx.fillStyle = '#1d3b39';
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = '#d4a64a';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 120);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f6d687';
  ctx.font = '800 44px "Segoe UI", Georgia, serif';
  ctx.fillText(title, 256, 66);

  ctx.fillStyle = '#8be4dc';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 256, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createArtDecoPaintingTexture(variant: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 320);

  // Retro 1986 Miami Sunset / Palm / Geometric Art Deco poster art
  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  if (variant % 2 === 0) {
    grad.addColorStop(0, '#2a1a4a');
    grad.addColorStop(0.5, '#d95384');
    grad.addColorStop(1, '#ffb35c');
  } else {
    grad.addColorStop(0, '#163c48');
    grad.addColorStop(0.55, '#3aa89d');
    grad.addColorStop(1, '#f4d38c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  // Stylized Art Deco sun disc & horizontal retro stripes
  ctx.fillStyle = variant % 2 === 0 ? '#ffe094' : '#ff85a1';
  ctx.beginPath();
  ctx.arc(128, 138, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = variant % 2 === 0 ? '#b84274' : '#2a7d7a';
  for (let y = 148; y < 200; y += 12) {
    ctx.fillRect(58, y, 140, 4);
  }

  // Stylized palm silhouette & gold Art Deco border
  ctx.fillStyle = '#181424';
  ctx.beginPath();
  ctx.moveTo(0, 240);
  ctx.lineTo(256, 224);
  ctx.lineTo(256, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#d4a64a';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 300);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createWindowGlassTextures(lit: boolean): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const [aCanvas, aCtx] = createCanvas(256, 256);
  const [eCanvas, eCtx] = createCanvas(256, 256);

  // Dark bronze Art Deco casement outer frame
  aCtx.fillStyle = '#2a2224';
  aCtx.fillRect(0, 0, 256, 256);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 256);

  const drawInteriorRoom = (ctx: CanvasRenderingContext2D, isEmissive: boolean): void => {
    const x0 = 16;
    const y0 = 16;
    const w = 224;
    const h = 224;

    if (lit) {
      // Warm perspective Art Deco hotel room ceiling, walls & floor
      const wallGrad = ctx.createLinearGradient(x0, y0, x0, y0 + h);
      wallGrad.addColorStop(0, isEmissive ? '#c9945b' : '#dfd0b4');
      wallGrad.addColorStop(0.62, isEmissive ? '#a87442' : '#c7b08e');
      wallGrad.addColorStop(1, isEmissive ? '#5e3c24' : '#7a5a40');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(x0, y0, w, h);

      // Perspective ceiling plane & teal accent back wall
      ctx.fillStyle = isEmissive ? '#e0b37a' : '#efe3cc';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + w, y0);
      ctx.lineTo(x0 + w - 26, y0 + 44);
      ctx.lineTo(x0 + 26, y0 + 44);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isEmissive ? '#4c756f' : '#4a8f86';
      ctx.fillRect(x0 + 26, y0 + 44, w - 52, 118);

      // Warm glowing bedside lamp & ceiling halo inside fake room
      const lampGrad = ctx.createRadialGradient(170, 148, 4, 170, 148, 56);
      lampGrad.addColorStop(0, '#fff2c8');
      lampGrad.addColorStop(0.45, 'rgba(255, 198, 118, 0.7)');
      lampGrad.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = lampGrad;
      ctx.fillRect(x0, y0, w, h);

      // Headboard / bed silhouette at lower room edge
      ctx.fillStyle = isEmissive ? '#5e2c36' : '#9c4b5c';
      ctx.fillRect(x0 + 42, y0 + 148, 108, 42);
      ctx.fillStyle = isEmissive ? '#8f7b68' : '#e8dfd4';
      ctx.fillRect(x0 + 36, y0 + 178, 126, 46);
    } else {
      // Dim twilight hotel room interior (subtle depth, drapes & shadowy furniture)
      const dimGrad = ctx.createLinearGradient(x0, y0, x0, y0 + h);
      dimGrad.addColorStop(0, isEmissive ? '#242236' : '#2a2a40');
      dimGrad.addColorStop(0.65, isEmissive ? '#1b2030' : '#23283c');
      dimGrad.addColorStop(1, isEmissive ? '#10121c' : '#181a28');
      ctx.fillStyle = dimGrad;
      ctx.fillRect(x0, y0, w, h);

      // Subtle teal back wall & bed outline in twilight
      ctx.fillStyle = isEmissive ? '#192a2c' : '#22383c';
      ctx.fillRect(x0 + 28, y0 + 44, w - 56, 116);
      ctx.fillStyle = isEmissive ? '#14121f' : '#1e1c2b';
      ctx.fillRect(x0 + 42, y0 + 158, 120, 56);
    }

    // Pastel-coral side curtains framing every hotel room window (matching 3rd floor!)
    ctx.fillStyle = lit ? (isEmissive ? '#753442' : '#c96277') : (isEmissive ? '#24151e' : '#3d2534');
    ctx.fillRect(x0, y0, 26, h);
    ctx.fillRect(x0 + w - 26, y0, 26, h);

    // Subtle glass reflection diagonal
    if (!isEmissive) {
      ctx.fillStyle = 'rgba(180, 224, 240, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x0 + 14, y0);
      ctx.lineTo(x0 + 68, y0);
      ctx.lineTo(x0 + 24, y0 + h);
      ctx.lineTo(x0, y0 + h);
      ctx.closePath();
      ctx.fill();
    }

    // Matching dark-bronze Art Deco cross mullions
    ctx.fillStyle = isEmissive ? '#000000' : '#231b1e';
    ctx.fillRect(123, y0, 10, h);
    ctx.fillRect(x0, 94, w, 10);
  };

  drawInteriorRoom(aCtx, false);
  drawInteriorRoom(eCtx, true);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  return { map, emissiveMap };
}
