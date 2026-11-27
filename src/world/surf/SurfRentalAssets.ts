import * as THREE from 'three';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';

export function createWeatheredSteelTexture(
  baseHex: string,
  rustTint: string,
  verticalStreaks: boolean
): THREE.CanvasTexture {
  return getCachedTexture(
    `surf-steel-${baseHex}-${rustTint}-${verticalStreaks ? 1 : 0}`,
    () => {
      const [canvas, ctx] = createCanvas(256, 256);

      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);

      // Subtle coastal salt & grime variation
      for (let i = 0; i < 420; i++) {
        const x = (i * 73) % 256;
        const y = (i * 137) % 256;
        const w = verticalStreaks ? 3 + (i % 6) : 10 + (i % 18);
        const h = verticalStreaks ? 24 + (i % 48) : 4 + (i % 10);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(20,18,16,0.06)';
        ctx.fillRect(x, y, w, h);
      }

      // Bottom rust & weathering drip gradient
      const gradBottom = ctx.createLinearGradient(0, 170, 0, 256);
      gradBottom.addColorStop(0, 'rgba(0,0,0,0)');
      gradBottom.addColorStop(1, rustTint);
      ctx.fillStyle = gradBottom;
      ctx.fillRect(0, 170, 256, 86);

      // Subtle top rain-streak patina
      const gradTop = ctx.createLinearGradient(0, 0, 0, 56);
      gradTop.addColorStop(0, 'rgba(38, 30, 24, 0.28)');
      gradTop.addColorStop(1, 'rgba(38, 30, 24, 0)');
      ctx.fillStyle = gradTop;
      ctx.fillRect(0, 0, 256, 56);

      return makeCanvasTexture(canvas);
    }
  );
}

export function createBannerTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-banner', () => {
    const [canvas, ctx] = createCanvas(1024, 288);

    // Base warm sun-yellow vinyl background
    const bgGrad = ctx.createLinearGradient(0, 0, 1024, 288);
    bgGrad.addColorStop(0, '#e3c734');
    bgGrad.addColorStop(0.5, '#f0d846');
    bgGrad.addColorStop(1, '#d8b728');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 288);

    // Stylized coastal blue wave arc across the center-right (matching reference composition)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(220, 48);
    ctx.bezierCurveTo(430, -10, 740, -10, 995, 58);
    ctx.lineTo(1010, 210);
    ctx.bezierCurveTo(750, 240, 460, 232, 235, 190);
    ctx.closePath();
    const skyGrad = ctx.createLinearGradient(240, 20, 980, 220);
    skyGrad.addColorStop(0, '#5a9fd4');
    skyGrad.addColorStop(0.55, '#8ac4ea');
    skyGrad.addColorStop(1, '#4a8bc2');
    ctx.fillStyle = skyGrad;
    ctx.fill();

    // Golden sun rays radiating from upper-right inside the blue wave
    ctx.clip();
    const sunX = 830;
    const sunY = 44;
    ctx.fillStyle = 'rgba(255, 222, 92, 0.34)';
    for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * Math.PI * 2;
      const a1 = a0 + 0.14;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a0) * 520, sunY + Math.sin(a0) * 520);
      ctx.lineTo(sunX + Math.cos(a1) * 520, sunY + Math.sin(a1) * 520);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle horizontal vinyl folds & tension creases
    for (let y = 26; y < 280; y += 34) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
      ctx.fillRect(0, y, 1024, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.fillRect(0, y + 6, 1024, 4);
    }

    // Left services list (bold condensed dark navy)
    ctx.fillStyle = '#182436';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '900 32px Impact, "Arial Narrow", sans-serif';
    ctx.fillText('BOARDS', 34, 34);
    ctx.fillText('KAYAKS', 34, 78);
    ctx.fillText('STAND-UP', 34, 122);
    ctx.font = '800 26px Impact, "Arial Narrow", sans-serif';
    ctx.fillText('HOURLY & DAILY RENTAL', 34, 192);

    // Palm Beach location stamp
    ctx.fillStyle = '#18375a';
    ctx.font = '800 28px Georgia, serif';
    ctx.fillText('PALM BEACH', 748, 42);

    // Main hero brand title ("SUNWAVE / SURF RENTAL")
    ctx.fillStyle = '#122c52';
    ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
    ctx.shadowBlur = 4;
    ctx.font = '900 78px Georgia, "Times New Roman", serif';
    ctx.fillText('SUNWAVE', 258, 22);
    ctx.font = '900 76px Georgia, "Times New Roman", serif';
    ctx.fillText('SURF RENTAL', 382, 114);
    ctx.shadowBlur = 0;

    // Bottom-right retro tagline
    ctx.fillStyle = '#8b5e12';
    ctx.font = 'italic 700 28px Georgia, serif';
    ctx.fillText('CATCH THE GOLDEN WAVE', 564, 222);

    // Brass grommets along top & bottom edges
    ctx.fillStyle = '#2d3138';
    ctx.strokeStyle = '#a9a28d';
    ctx.lineWidth = 3;
    for (let gx = 28; gx <= 996; gx += 121) {
      for (const gy of [14, 274]) {
        ctx.beginPath();
        ctx.arc(gx, gy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    return makeCanvasTexture(canvas);
  });
}

export function createSurfboardTexture(
  variant: 'wood' | 'repairs' | 'lessons' | 'lessons-wide'
): THREE.CanvasTexture {
  return getCachedTexture(`surf-board-${variant}`, () => {
    const [canvas, ctx] = createCanvas(256, 768);

    if (variant === 'wood') {
      const grad = ctx.createLinearGradient(0, 0, 256, 0);
      grad.addColorStop(0, '#5a341c');
      grad.addColorStop(0.45, '#7e4d2a');
      grad.addColorStop(0.5, '#d9b583'); // center wood stringer
      grad.addColorStop(0.55, '#7e4d2a');
      grad.addColorStop(1, '#522e18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 768);

      // Wood grain lines
      ctx.strokeStyle = 'rgba(35, 16, 6, 0.26)';
      ctx.lineWidth = 2;
      for (let x = 14; x < 246; x += 14) {
        if (Math.abs(x - 128) < 10) continue;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 6, 250, x - 6, 520, x, 768);
        ctx.stroke();
      }
      return makeCanvasTexture(canvas);
    }

    // Sun-bleached fiberglass white base with subtle coastal patina
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 768);
    baseGrad.addColorStop(0, '#e9e6dc');
    baseGrad.addColorStop(0.75, '#ddd8cc');
    baseGrad.addColorStop(1, '#cbc4b4');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 256, 768);

    // Subtle rail accent stripes
    ctx.fillStyle = variant === 'repairs' ? 'rgba(34, 88, 134, 0.32)' : 'rgba(182, 46, 42, 0.25)';
    ctx.fillRect(0, 0, 20, 768);
    ctx.fillRect(236, 0, 20, 768);

    // Thin center stringer line
    ctx.fillStyle = 'rgba(110, 95, 76, 0.35)';
    ctx.fillRect(126, 0, 4, 768);

    // Vertical stacked retro lettering ("REPAIRS" or "LESSONS")
    const word = variant === 'repairs' ? 'REPAIRS' : 'LESSONS';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font =
      variant === 'lessons-wide' ? '900 84px Impact, sans-serif' : '900 76px Impact, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#5c1514';
    ctx.fillStyle = '#c4322b';

    const startY = 128;
    const stepY = (768 - 220) / word.length;
    for (let i = 0; i < word.length; i++) {
      const cy = startY + i * stepY;
      ctx.strokeText(word[i], 128, cy);
      ctx.fillText(word[i], 128, cy);
    }

    // Wax & sand scuffs near tail
    ctx.fillStyle = 'rgba(92, 82, 66, 0.14)';
    for (let i = 0; i < 45; i++) {
      ctx.beginPath();
      ctx.arc(((i * 59) % 240) + 8, 420 + ((i * 83) % 320), 6 + (i % 14), 0, Math.PI * 2);
      ctx.fill();
    }

    return makeCanvasTexture(canvas);
  });
}

export function createMapPosterTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-map-poster', () => {
    const [canvas, ctx] = createCanvas(512, 768);

    // Header bar
    ctx.fillStyle = '#204578';
    ctx.fillRect(0, 0, 512, 768);

    // Map frame area
    ctx.fillStyle = '#2d7a7e'; // Ocean (west/left visual strip like reference)
    ctx.fillRect(20, 56, 150, 628);

    // Sand beach strip
    ctx.fillStyle = '#d9c675';
    ctx.fillRect(170, 56, 118, 628);

    // Palm City coastal blocks (yellow/ochre)
    ctx.fillStyle = '#c7a93a';
    ctx.fillRect(288, 56, 204, 628);

    // Boardwalk highlight line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(276, 56);
    ctx.lineTo(276, 684);
    ctx.stroke();

    // Street grid lines
    ctx.strokeStyle = '#474233';
    ctx.lineWidth = 4;
    for (let x = 310; x <= 470; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 56);
      ctx.lineTo(x, 684);
      ctx.stroke();
    }
    for (let y = 110; y <= 650; y += 72) {
      ctx.beginPath();
      ctx.moveTo(288, y);
      ctx.lineTo(492, y);
      ctx.stroke();
    }

    // Pier jutting into water
    ctx.fillStyle = '#73573b';
    ctx.fillRect(92, 460, 90, 14);

    // Legend inset top-right
    ctx.fillStyle = 'rgba(246, 242, 224, 0.92)';
    ctx.fillRect(322, 74, 154, 152);
    ctx.strokeStyle = '#204578';
    ctx.lineWidth = 3;
    ctx.strokeRect(322, 74, 154, 152);
    ctx.fillStyle = '#1d2d44';
    ctx.font = '800 18px sans-serif';
    ctx.fillText('PALM COAST', 336, 100);
    ctx.font = '600 14px sans-serif';
    ctx.fillText('• Surf Zone', 336, 128);
    ctx.fillText('• Palm Pier', 336, 152);
    ctx.fillText('• Ocean Drive', 336, 176);
    ctx.fillText('• Tower #19', 336, 200);

    // "You are here" red star
    ctx.fillStyle = '#e02828';
    ctx.beginPath();
    ctx.arc(276, 392, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(276, 392, 4, 0, Math.PI * 2);
    ctx.fill();

    // Top title
    ctx.fillStyle = '#f5e169';
    ctx.textAlign = 'center';
    ctx.font = '900 28px Impact, sans-serif';
    ctx.fillText('PALM BEACH SURF & CYCLE MAP', 256, 38);

    // Bottom brand strip
    ctx.fillStyle = '#f2d949';
    ctx.fillRect(20, 692, 472, 58);
    ctx.fillStyle = '#15345c';
    ctx.font = '900 28px Georgia, serif';
    ctx.fillText('SUNWAVE SURF RENTAL', 256, 730);

    return makeCanvasTexture(canvas);
  });
}

export function createInfoBoardTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-info-board', () => {
    const [canvas, ctx] = createCanvas(256, 320);

    ctx.fillStyle = '#f0ebd9';
    ctx.fillRect(0, 0, 256, 320);

    ctx.fillStyle = '#e6c838';
    ctx.fillRect(0, 0, 256, 72);

    ctx.fillStyle = '#163252';
    ctx.textAlign = 'center';
    ctx.font = '900 24px Impact, sans-serif';
    ctx.fillText('VERLEIH-PREISE', 128, 44);

    ctx.textAlign = 'left';
    ctx.font = '700 17px sans-serif';
    ctx.fillStyle = '#1f2933';
    const lines = [
      'Longboard ...... $12/h',
      'Shortboard ..... $10/h',
      'Bodyboard ....... $6/h',
      'Neopren ......... $5/h',
      'Surfkurs ....... $35/h',
      'Reparatur ..... ab $15',
    ];
    lines.forEach((line, i) => {
      ctx.fillText(line, 20, 108 + i * 32);
    });

    ctx.fillStyle = '#2d7a7e';
    ctx.fillRect(14, 290, 228, 16);

    return makeCanvasTexture(canvas);
  });
}

export function createUmbrellaCanopyTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-umbrella-canopy', () => {
    const [canvas, ctx] = createCanvas(512, 256);

    ctx.fillStyle = '#146b32';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle fabric panel seams
    ctx.strokeStyle = '#0d4a22';
    ctx.lineWidth = 4;
    for (let x = 0; x <= 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }

    // White coastal surf logo on lower valance band
    ctx.fillStyle = '#f2f7f0';
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 28px Georgia, serif';
    for (let i = 0; i < 4; i++) {
      ctx.fillText('Sunwave', 64 + i * 128, 224);
    }

    return makeCanvasTexture(canvas);
  });
}

export function createAtmScreenTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-atm-screen', () => {
    const [canvas, ctx] = createCanvas(256, 192);

    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, '#0f3c73');
    grad.addColorStop(1, '#1a6fa8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 192);

    ctx.fillStyle = '#9ceeff';
    ctx.textAlign = 'center';
    ctx.font = '800 22px monospace';
    ctx.fillText('PALM BANK ATM', 128, 54);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px monospace';
    ctx.fillText('KARTE EINFÜHREN', 128, 108);
    ctx.fillStyle = '#ffd56b';
    ctx.font = '700 14px monospace';
    ctx.fillText('24H CASH SERVICE', 128, 148);

    return makeCanvasTexture(canvas);
  });
}

export function createAtmSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-atm-sign', () => {
    const [canvas, ctx] = createCanvas(256, 96);

    ctx.fillStyle = '#0e2848';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#4ad2ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 84);

    ctx.fillStyle = '#7de6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px Impact, sans-serif';
    ctx.fillText('ATM', 128, 50);

    return makeCanvasTexture(canvas);
  });
}

export function createIsoDoorStencilTexture(): THREE.CanvasTexture {
  return getCachedTexture('surf-iso-door-stencil', () => {
    const [canvas, ctx] = createCanvas(256, 192);

    ctx.clearRect(0, 0, 256, 192);
    ctx.fillStyle = '#1e2228';
    ctx.font = '800 22px monospace';
    ctx.fillText('SWCU 864219 [6]', 16, 36);
    ctx.font = '700 15px monospace';
    ctx.fillText('45G1  PALM CITY', 16, 64);

    ctx.fillStyle = '#2d323a';
    ctx.font = '700 13px monospace';
    ctx.fillText('MAX GROSS  30,480 KG', 16, 102);
    ctx.fillText('TARE        3,750 KG', 16, 124);
    ctx.fillText('NET        26,730 KG', 16, 146);

    // Yellow-black caution stripe badge
    ctx.fillStyle = '#e5bd28';
    ctx.fillRect(16, 162, 118, 18);
    ctx.fillStyle = '#14161a';
    ctx.font = '900 11px sans-serif';
    ctx.fillText('CAUTION · HEAVY DOOR', 21, 175);

    return makeCanvasTexture(canvas);
  });
}

/**
 * Builds a true sculpted surfboard geometry (pointed nose, curved rails, squash tail)
 * standing upright along +Y with flat deck facing -X (toward the promenade).
 */
export function createSurfboardGeometry(height: number, maxWidth: number, thickness: number): THREE.ExtrudeGeometry {
  const halfW = maxWidth * 0.5;
  const shape = new THREE.Shape();

  // Drawn in XY (X = width, Y = 0..height), then rotated so face points toward -X
  shape.moveTo(-halfW * 0.42, 0);
  shape.lineTo(halfW * 0.42, 0);
  shape.bezierCurveTo(halfW * 0.96, height * 0.22, halfW * 1.04, height * 0.62, halfW * 0.46, height * 0.88);
  shape.quadraticCurveTo(halfW * 0.14, height * 0.985, 0, height);
  shape.quadraticCurveTo(-halfW * 0.14, height * 0.985, -halfW * 0.46, height * 0.88);
  shape.bezierCurveTo(-halfW * 1.04, height * 0.62, -halfW * 0.96, height * 0.22, -halfW * 0.42, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 16,
  });

  // Normalize UVs so front/back faces map cleanly to [0..1]
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uv.setXY(i, (px + halfW) / maxWidth, py / height);
  }
  uv.needsUpdate = true;

  // Center thickness & rotate so front deck faces -X (west, toward boardwalk)
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  return geo;
}

/**
 * Builds a sculpted bodyboard (boogie board) geometry standing upright facing -X.
 */
export function createBodyboardGeometry(height: number, width: number, thickness: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const shape = new THREE.Shape();

  // Subtle crescent tail at bottom, rounded broad nose at top
  shape.moveTo(-hw * 0.72, 0);
  shape.quadraticCurveTo(0, 0.055, hw * 0.72, 0);
  shape.bezierCurveTo(hw * 0.98, height * 0.28, hw * 1.02, height * 0.72, hw * 0.64, height * 0.92);
  shape.quadraticCurveTo(0, height * 1.02, -hw * 0.64, height * 0.92);
  shape.bezierCurveTo(-hw * 1.02, height * 0.72, -hw * 0.98, height * 0.28, -hw * 0.72, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  return geo;
}
