import type { VhsTapeSpec } from './VhsCatalog';

function formatVhsCounter(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60) % 60;
  const rem = s % 60;
  return `00:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function drawCobraCopsScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
  sky.addColorStop(0, '#140930');
  sky.addColorStop(0.55, '#59164e');
  sky.addColorStop(1, '#ff5f6d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Retro synthwave sun
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(w * 0.5, 145, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#59164e';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(w * 0.5 - 64, 152 + i * 12, 128, 4 + i);
  }

  // Scrolling neon highway
  ctx.fillStyle = '#141226';
  ctx.fillRect(0, 200, w, h - 200);
  ctx.strokeStyle = '#ff3e9d';
  ctx.lineWidth = 2;
  const horizonY = 200;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + i * 16, horizonY);
    ctx.lineTo(w * 0.5 + i * 95, h);
    ctx.stroke();
  }
  const scroll = (t * 110) % 28;
  for (let y = horizonY + scroll; y < h; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // White 80s hero sports car weaving with cyan nitro beams
  const carX = w * 0.5 + Math.sin(t * 2.4) * 58;
  const carY = 266 + Math.sin(t * 6.0) * 3;
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(carX - 62, carY + 18);
  ctx.lineTo(carX - 42, carY - 12);
  ctx.lineTo(carX + 42, carY - 12);
  ctx.lineTo(carX + 62, carY + 18);
  ctx.closePath();
  ctx.fill();
  // Tail lights
  ctx.fillStyle = '#ff2a4b';
  ctx.fillRect(carX - 52, carY + 4, 24, 8);
  ctx.fillRect(carX + 28, carY + 4, 24, 8);
  // Twin nitro flames
  const flame = 12 + Math.abs(Math.sin(t * 18)) * 16;
  ctx.fillStyle = '#2cf6ff';
  ctx.fillRect(carX - 24, carY + 16, 12, flame);
  ctx.fillRect(carX + 12, carY + 16, 12, flame);

  // Palm silhouettes passing on left & right
  const palmShift = (t * 95) % 180;
  ctx.fillStyle = '#0c0618';
  for (const side of [-1, 1]) {
    const px = w * 0.5 + side * (140 + palmShift * 0.65);
    ctx.fillRect(px - 4, 118, 8, 92);
    ctx.beginPath();
    ctx.arc(px, 118, 24, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChronoTurboScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  ctx.fillStyle = '#07122b';
  ctx.fillRect(0, 0, w, h);

  // Warp starfield lines
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const r0 = ((t * 120 + i * 31) % 140) + 18;
    const r1 = r0 + 36;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + Math.cos(ang) * r0, 155 + Math.sin(ang) * r0 * 0.65);
    ctx.lineTo(w * 0.5 + Math.cos(ang) * r1, 155 + Math.sin(ang) * r1 * 0.65);
    ctx.stroke();
  }

  // Twin burning tire tracks
  ctx.fillStyle = '#ff8c24';
  ctx.fillRect(28, 252, w - 56, 10);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(28, 266, w - 56, 7);

  // Silver time-machine wedge accelerating across
  const carX = ((t * 210) % (w + 180)) - 90;
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(carX, 248);
  ctx.lineTo(carX + 34, 212);
  ctx.lineTo(carX + 102, 212);
  ctx.lineTo(carX + 138, 234);
  ctx.lineTo(carX + 138, 250);
  ctx.lineTo(carX, 250);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2cf6ff';
  ctx.fillRect(carX + 18, 224, 96, 8);

  // Time-circuit digital readout box
  ctx.fillStyle = 'rgba(10, 14, 28, 0.88)';
  ctx.fillRect(136, 74, 240, 68);
  ctx.strokeStyle = '#ff9c38';
  ctx.lineWidth = 3;
  ctx.strokeRect(136, 74, 240, 68);
  ctx.textAlign = 'center';
  const mph = Math.min(88, Math.floor(62 + ((t * 14) % 30)));
  ctx.fillStyle = mph >= 88 ? '#4ade80' : '#ff9c38';
  ctx.font = '900 28px monospace';
  ctx.fillText(`${mph} MPH · 1986`, 256, 108);
  ctx.fillStyle = '#7bf5ff';
  ctx.font = '700 13px monospace';
  ctx.fillText('FLUX-STRAND-MODUS AKTIV', 256, 130);
}

function drawNeonSharkScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#041428');
  bg.addColorStop(0.5, '#0b3550');
  bg.addColorStop(1, '#105e70');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Full moon
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(395, 102, 34, 0, Math.PI * 2);
  ctx.fill();

  // Animated turquoise ocean waves
  for (let layer = 0; layer < 3; layer++) {
    const baseY = 185 + layer * 44;
    ctx.fillStyle = layer === 0 ? '#0c4a6e' : layer === 1 ? '#0e7490' : '#155e75';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const wy = baseY + Math.sin(x * 0.03 + t * (2.6 + layer) + layer) * 10;
      ctx.lineTo(x, wy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Shark fin with pink sunglasses between wave layer 0 and 1
    if (layer === 1) {
      const sx = ((t * 95) % (w + 140)) - 70;
      const sy = 214 + Math.sin(t * 4.2) * 8;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(sx - 34, sy + 28);
      ctx.quadraticCurveTo(sx - 6, sy - 54, sx + 26, sy - 38);
      ctx.quadraticCurveTo(sx + 10, sy + 4, sx + 38, sy + 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff3e9d';
      ctx.fillRect(sx - 12, sy - 14, 16, 10);
      ctx.fillRect(sx + 8, sy - 14, 16, 10);
      ctx.fillStyle = '#2cf6ff';
      ctx.fillRect(sx - 10, sy - 12, 12, 4);
      ctx.fillRect(sx + 10, sy - 12, 12, 4);
    }
  }

  // Flashing warning text
  if (Math.floor(t * 2.5) % 2 === 0) {
    ctx.fillStyle = '#ff3e9d';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ ACHTUNG: COOLER HAI IM WASSER! ⚠', w * 0.5, 96);
  }
}

function drawLaserKarateScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#240736');
  bg.addColorStop(0.6, '#7a1948');
  bg.addColorStop(1, '#1a0b24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Synthwave dojo grid floor
  ctx.fillStyle = '#180c2c';
  ctx.fillRect(0, 238, w, h - 238);
  ctx.strokeStyle = '#2cf6ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 238);
  ctx.lineTo(w, 238);
  ctx.stroke();

  // Animated fighter left & ninja right
  const kickPhase = Math.sin(t * 5.2);
  const hx = 176 + Math.max(0, kickPhase) * 26;
  const hy = 186;
  ctx.fillStyle = '#0e071a';
  ctx.beginPath();
  ctx.arc(hx, hy - 34, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(hx - 14, hy - 16, 28, 46);
  ctx.strokeStyle = '#0e071a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(hx + 6, hy + 18);
  ctx.lineTo(hx + 48 + kickPhase * 18, hy - 8 - kickPhase * 14);
  ctx.moveTo(hx - 4, hy + 28);
  ctx.lineTo(hx - 16, hy + 68);
  ctx.stroke();
  // Pink headband
  ctx.fillStyle = '#ff3e9d';
  ctx.fillRect(hx - 17, hy - 42, 34, 6);

  // Opponent ninja right
  const nx = 330 + Math.max(0, kickPhase) * 20;
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.arc(nx, hy - 30, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(nx - 14, hy - 14, 28, 48);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(nx - 10, hy - 34, 20, 5);

  // Comic impact burst when kick lands
  if (kickPhase > 0.35) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(262, 174, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff2a4b';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KICK!', 262, 182);
  }
}

function drawCyberBotScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  // Red cyborg HUD vision
  ctx.fillStyle = '#24050a';
  ctx.fillRect(0, 0, w, h);

  // Sweeping horizontal scan beam
  const scanY = 58 + ((t * 120) % 240);
  ctx.fillStyle = 'rgba(255, 42, 75, 0.24)';
  ctx.fillRect(0, scanY, w, 18);

  // Targeting crosshair locking onto a palm city sports car silhouette
  const tx = 256 + Math.sin(t * 2.1) * 52;
  const ty = 178 + Math.cos(t * 1.6) * 22;
  ctx.strokeStyle = '#ff3b5c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(tx, ty, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tx - 72, ty);
  ctx.lineTo(tx - 32, ty);
  ctx.moveTo(tx + 32, ty);
  ctx.lineTo(tx + 72, ty);
  ctx.moveTo(tx, ty - 72);
  ctx.lineTo(tx, ty - 32);
  ctx.moveTo(tx, ty + 32);
  ctx.lineTo(tx, ty + 72);
  ctx.stroke();

  // Telemetry readouts
  ctx.fillStyle = '#ff6b81';
  ctx.font = '700 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CYBER-OS v86.4 // SCAN AKTIV', 22, 92);
  ctx.fillText('OBJEKT: WEISSER BLAZER', 22, 114);
  ctx.fillText('GEFAHRENSTUFE: 80ER-COOL', 22, 136);
  ctx.fillText('BEFEHL: KASSETTE ZURÜCKSPULEN', 22, 286);
}

function drawNightCampScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const lightning = Math.sin(t * 3.7) > 0.92;
  ctx.fillStyle = lightning ? '#334155' : '#081210';
  ctx.fillRect(0, 0, w, h);

  // Eerie full moon
  ctx.fillStyle = '#bbf7d0';
  ctx.beginPath();
  ctx.arc(112, 114, 32, 0, Math.PI * 2);
  ctx.fill();

  // Foggy wooden pier deck & posts
  ctx.fillStyle = '#182420';
  ctx.fillRect(0, 232, w, h - 232);
  for (let x = 40; x < w; x += 84) {
    ctx.fillStyle = '#253830';
    ctx.fillRect(x, 188, 12, 62);
  }

  // Drifting mist bands
  ctx.fillStyle = 'rgba(134, 239, 172, 0.12)';
  const fogX = (t * 28) % w;
  ctx.fillRect(fogX - w, 210, w, 34);
  ctx.fillRect(fogX, 210, w, 34);

  // Shadow figure with glowing green hockey mask eyes
  const fx = 286 + Math.sin(t * 1.2) * 14;
  ctx.fillStyle = '#050a08';
  ctx.fillRect(fx - 26, 152, 52, 98);
  ctx.fillStyle = '#dcfce7';
  ctx.beginPath();
  ctx.ellipse(fx, 136, 22, 27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#050a08';
  ctx.fillRect(fx - 12, 130, 8, 7);
  ctx.fillRect(fx + 4, 130, 8, 7);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(fx - 9, 132, 3, 3);
  ctx.fillRect(fx + 7, 132, 3, 3);
}

/**
 * Draws an animated 80s VHS movie clip with authentic VCR OSD ("▶ PLAY SP 00:00:xx")
 * onto the Safe Space Retro-TV canvas.
 */
export function drawVhsClipFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tape: VhsTapeSpec,
  t: number,
  clipElapsed: number
): void {
  switch (tape.id) {
    case 'vhs-miami-cobra':
      drawCobraCopsScene(ctx, w, h, t);
      break;
    case 'vhs-chrono-turbo':
      drawChronoTurboScene(ctx, w, h, t);
      break;
    case 'vhs-neon-shark':
      drawNeonSharkScene(ctx, w, h, t);
      break;
    case 'vhs-kung-fury':
      drawLaserKarateScene(ctx, w, h, t);
      break;
    case 'vhs-cyber-bot':
      drawCyberBotScene(ctx, w, h, t);
      break;
    default:
      drawNightCampScene(ctx, w, h, t);
      break;
  }

  // Subtle VHS analog tracking glitch band near bottom
  const trackY = h - 54 + Math.sin(t * 17) * 4;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, trackY, w, 4);

  // Top-left classic green VCR OSD ("▶ PLAY  SP  00:00:xx")
  ctx.fillStyle = 'rgba(6, 12, 10, 0.72)';
  ctx.fillRect(14, 14, 212, 34);
  ctx.fillStyle = '#4ade80';
  ctx.font = '800 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`▶ PLAY  SP  ${formatVhsCounter(clipElapsed)}`, 22, 37);

  // Top-right VHS HI-FI STEREO badge
  ctx.fillStyle = 'rgba(14, 8, 28, 0.82)';
  ctx.fillRect(w - 156, 14, 142, 34);
  ctx.strokeStyle = tape.accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(w - 156, 14, 142, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VHS HI-FI', w - 85, 36);

  // Bottom VHS Movie Title Bar
  ctx.fillStyle = 'rgba(10, 6, 22, 0.9)';
  ctx.fillRect(0, h - 46, w, 46);
  ctx.fillStyle = tape.accentHex;
  ctx.fillRect(0, h - 48, w, 3);

  ctx.textAlign = 'left';
  ctx.fillStyle = tape.accentHex;
  ctx.font = '900 18px "Segoe UI", sans-serif';
  ctx.fillText(`📼 ${tape.title}`, 18, h - 22);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.fillText(`${tape.genre.toUpperCase()} · ${tape.year} · ${tape.tagline}`, 18, h - 7);
}

/**
 * Looping retro in-store preview CRT screen shown on the Sunset Video counter monitor.
 */
export function drawVideoStorePromoScreen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#14082e');
  bg.addColorStop(1, '#361052');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#ff3e9d';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = '#2cf6ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  const slides: ReadonlyArray<[string, string, string]> = [
    ['SUNSET VIDEO', '6 KULT-KASSETTEN AUF LAGER', 'Ab $10 an der Verleih-Theke!'],
    ['HEIMKINO-TIPP', 'SPIELBAR IM SAFE SPACE', 'Zimmer 301 & Cliffside Villa TV!'],
    ['BE KIND, REWIND!', 'NEUHEITEN DER WOCHE', "Cobra Cops '86 · Neon-Hai IV"],
  ];
  const [title, sub, foot] = slides[Math.floor(t / 3.5) % slides.length];

  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15';
  ctx.font = '800 14px "Segoe UI", sans-serif';
  ctx.fillText('★ PALM CITY \'86 · VHS VERLEIH ★', w * 0.5, 58);

  ctx.fillStyle = '#ff6ab5';
  ctx.font = '900 30px "Segoe UI", sans-serif';
  ctx.fillText(title, w * 0.5, 110);

  ctx.fillStyle = '#2cf6ff';
  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText(sub, w * 0.5, 148);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 14px "Segoe UI", sans-serif';
  ctx.fillText(foot, w * 0.5, 184);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1.5);
  }
}
