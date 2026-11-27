import {
  ARCADE_SCREEN_H,
  ARCADE_SCREEN_W,
  drawCrtOverlay,
  type ArcadeGameInstance,
  type ArcadeGameRuntimeCallbacks,
  type ArcadeInputState,
} from './ArcadeGameTypes';

interface RivalCar {
  lane: number; // -0.75 .. 0.75
  z: number; // 0 (near) .. 1 (horizon)
  speed: number;
  color: string;
  passed: boolean;
}

/**
 * TURBO COAST '86 — 1980s OutRun-inspired pseudo-3D synthwave coastal racer.
 */
export class TurboCoastGame implements ArcadeGameInstance {
  private playerX = 0; // -1 .. 1
  private speed = 0;
  private maxSpeed = 240;
  private roadPos = 0;
  private curve = 0;
  private curveTarget = 0;
  private curveTimer = 0;
  private timeLeft = 36;
  private checkpointDist = 900;
  private nextCheckpoint = 900;
  private turboCharge = 1;
  private turboActive = false;
  private crashTimer = 0;
  private score = 0;
  private gameOver = false;
  private checkpointFlash = 0;
  private rivals: RivalCar[] = [];
  private spawnTimer = 0.8;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.playerX = 0;
    this.speed = 80;
    this.roadPos = 0;
    this.curve = 0;
    this.curveTarget = 0;
    this.curveTimer = 2.0;
    this.timeLeft = 36;
    this.nextCheckpoint = this.checkpointDist;
    this.turboCharge = 1;
    this.turboActive = false;
    this.crashTimer = 0;
    this.score = 0;
    this.gameOver = false;
    this.checkpointFlash = 0;
    this.rivals = [];
    this.spawnTimer = 0.9;
  }

  public getScore(): number {
    return Math.floor(this.score);
  }

  public isGameOver(): boolean {
    return this.gameOver;
  }

  public update(
    dt: number,
    input: ArcadeInputState,
    callbacks: ArcadeGameRuntimeCallbacks
  ): void {
    if (this.gameOver) return;

    this.timeLeft -= dt;
    if (this.checkpointFlash > 0) this.checkpointFlash = Math.max(0, this.checkpointFlash - dt);
    if (this.crashTimer > 0) this.crashTimer = Math.max(0, this.crashTimer - dt);

    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.gameOver = true;
      callbacks.onSfx('gameover');
      callbacks.onGameOver(this.getScore());
      return;
    }

    // Turbo boost
    const wantsTurbo = input.action && this.turboCharge > 0.08 && this.crashTimer <= 0;
    this.turboActive = wantsTurbo;
    if (this.turboActive) {
      this.turboCharge = Math.max(0, this.turboCharge - dt * 0.42);
    } else {
      this.turboCharge = Math.min(1, this.turboCharge + dt * 0.14);
    }

    const targetTop = this.turboActive ? 320 : this.maxSpeed;
    const accel = input.up || this.turboActive ? 155 : 75;
    if (this.crashTimer > 0) {
      this.speed = Math.max(45, this.speed - 220 * dt);
    } else if (input.down) {
      this.speed = Math.max(40, this.speed - 240 * dt);
    } else {
      this.speed = Math.min(targetTop, this.speed + accel * dt);
    }

    // Off-road slowdown
    if (Math.abs(this.playerX) > 1.02) {
      this.speed = Math.max(65, this.speed - 190 * dt);
    }

    // Curve generator
    this.curveTimer -= dt;
    if (this.curveTimer <= 0) {
      this.curveTimer = 2.6 + Math.random() * 2.4;
      const dir = Math.random() < 0.35 ? 0 : Math.random() < 0.5 ? -1 : 1;
      this.curveTarget = dir * (0.45 + Math.random() * 0.55);
    }
    this.curve += (this.curveTarget - this.curve) * Math.min(1, dt * 1.6);

    // Steering + centrifugal pull
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.playerX += steer * dt * 1.75;
    this.playerX -= this.curve * (this.speed / 280) * dt * 0.72;
    this.playerX = Math.max(-1.35, Math.min(1.35, this.playerX));

    // Distance & score
    const distStep = this.speed * dt;
    this.roadPos += distStep;
    this.score += distStep * (this.turboActive ? 0.42 : 0.28);

    // Checkpoint check
    if (this.roadPos >= this.nextCheckpoint) {
      this.nextCheckpoint += this.checkpointDist;
      this.timeLeft = Math.min(45, this.timeLeft + 14);
      this.score += 250;
      this.checkpointFlash = 1.6;
      callbacks.onSfx('checkpoint');
    }

    // Rival spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.rivals.length < 5) {
      this.spawnTimer = Math.max(0.55, 1.35 - this.roadPos * 0.00008);
      const lanes = [-0.62, 0, 0.62];
      const colors = ['#2cf6ff', '#facc15', '#a855f7', '#4ade80'];
      this.rivals.push({
        lane: lanes[Math.floor(Math.random() * lanes.length)],
        z: 1.0,
        speed: 90 + Math.random() * 65,
        color: colors[Math.floor(Math.random() * colors.length)],
        passed: false,
      });
    }

    // Move & collide rivals
    for (let i = this.rivals.length - 1; i >= 0; i--) {
      const r = this.rivals[i];
      const relSpeed = (this.speed - r.speed) * 0.0034;
      r.z -= relSpeed * dt;

      if (!r.passed && r.z < 0.14) {
        r.passed = true;
        if (Math.abs(r.lane - this.playerX) < 0.34 && this.crashTimer <= 0) {
          this.crashTimer = 0.85;
          this.speed = 55;
          this.timeLeft = Math.max(1, this.timeLeft - 2.5);
          callbacks.onSfx('explosion');
        } else {
          this.score += 75; // Clean overtake bonus
          callbacks.onSfx('bounce');
        }
      }

      if (r.z < -0.15 || r.z > 1.25) {
        this.rivals.splice(i, 1);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, topScore: number): void {
    const w = ARCADE_SCREEN_W;
    const h = ARCADE_SCREEN_H;
    const horizonY = 104;

    // 80s Sunset Sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#12082a');
    sky.addColorStop(0.55, '#6b1d68');
    sky.addColorStop(1, '#ff6b4a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY);

    // Striped Synthwave Sun
    const sunX = w * 0.5 - this.curve * 38;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(sunX, horizonY - 18, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b1d68';
    for (let sy = horizonY - 18; sy < horizonY + 12; sy += 6) {
      ctx.fillRect(sunX - 30, sy, 60, 2);
    }

    // Coastal palm silhouette mountains
    ctx.fillStyle = '#1f103d';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(50, horizonY - 18);
    ctx.lineTo(115, horizonY - 6);
    ctx.lineTo(190, horizonY - 22);
    ctx.lineTo(265, horizonY - 10);
    ctx.lineTo(w, horizonY - 16);
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();

    // Pseudo-3D Road Strips
    const strips = 46;
    const roadH = h - horizonY;
    for (let i = 0; i < strips; i++) {
      const t0 = i / strips;
      const t1 = (i + 1) / strips;
      const y0 = horizonY + t0 * roadH;
      const y1 = horizonY + t1 * roadH;
      const persp = Math.pow(t0, 1.45);
      const roadW = 24 + persp * 265;
      const curveOffset = this.curve * Math.pow(1 - t0, 2) * 84;
      const centerX = w * 0.5 + curveOffset - this.playerX * persp * 92;

      const stripePhase = Math.floor(this.roadPos * 0.065 + (1 - t0) * 14) % 2;

      // Sand / Ocean side strip
      ctx.fillStyle = stripePhase === 0 ? '#1e2f4d' : '#182540';
      ctx.fillRect(0, y0, w, y1 - y0 + 1);
      ctx.fillStyle = stripePhase === 0 ? '#d9a066' : '#c78c52';
      ctx.fillRect(centerX + roadW * 0.5 + 8, y0, w, y1 - y0 + 1);

      // Rumblestrips
      const curbW = 4 + persp * 10;
      ctx.fillStyle = stripePhase === 0 ? '#ff3e9d' : '#ffffff';
      ctx.fillRect(centerX - roadW * 0.5 - curbW, y0, curbW, y1 - y0 + 1);
      ctx.fillRect(centerX + roadW * 0.5, y0, curbW, y1 - y0 + 1);

      // Asphalt
      ctx.fillStyle = stripePhase === 0 ? '#242038' : '#1d1930';
      ctx.fillRect(centerX - roadW * 0.5, y0, roadW, y1 - y0 + 1);

      // Center dashed lane
      if (stripePhase === 0) {
        const dashW = Math.max(1, persp * 5);
        ctx.fillStyle = '#2cf6ff';
        ctx.fillRect(centerX - dashW * 0.5, y0, dashW, y1 - y0 + 1);
      }

      // Roadside neon palm poles every few stripes
      if (i % 9 === 3) {
        const palmH = 6 + persp * 38;
        const leftX = centerX - roadW * 0.5 - curbW - 8 - persp * 18;
        ctx.fillStyle = '#0f0a20';
        ctx.fillRect(leftX, y0 - palmH, Math.max(2, persp * 4), palmH);
        ctx.fillStyle = '#ff3e9d';
        ctx.fillRect(leftX - persp * 8, y0 - palmH, persp * 18, Math.max(2, persp * 4));
      }
    }

    // Rival cars sorted far -> near
    const sorted = [...this.rivals].sort((a, b) => b.z - a.z);
    for (const r of sorted) {
      if (r.z < 0 || r.z > 1) continue;
      const t = 1 - r.z;
      const persp = Math.pow(t, 1.45);
      const y = horizonY + t * roadH;
      const roadW = 24 + persp * 265;
      const curveOffset = this.curve * Math.pow(1 - t, 2) * 84;
      const centerX = w * 0.5 + curveOffset - this.playerX * persp * 92;
      const carX = centerX + r.lane * roadW * 0.42;
      const cw = 8 + persp * 44;
      const ch = 6 + persp * 24;

      ctx.fillStyle = r.color;
      ctx.fillRect(carX - cw * 0.5, y - ch, cw, ch);
      ctx.fillStyle = '#111827';
      ctx.fillRect(carX - cw * 0.34, y - ch * 0.85, cw * 0.68, ch * 0.36);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(carX - cw * 0.44, y - ch * 0.35, cw * 0.22, ch * 0.2);
      ctx.fillRect(carX + cw * 0.22, y - ch * 0.35, cw * 0.22, ch * 0.2);
    }

    // Player 80s wedge sports car (bottom center)
    const shake = this.crashTimer > 0 ? Math.sin(this.crashTimer * 50) * 5 : 0;
    const px = w * 0.5 + shake;
    const py = h - 34;
    if (this.turboActive) {
      ctx.fillStyle = '#2cf6ff';
      ctx.fillRect(px - 18, py + 14, 10, 8 + Math.random() * 6);
      ctx.fillRect(px + 8, py + 14, 10, 8 + Math.random() * 6);
    }
    ctx.fillStyle = this.crashTimer > 0 ? '#ef4444' : '#ff3e9d';
    ctx.fillRect(px - 28, py, 56, 18);
    ctx.fillStyle = '#fdf2f8';
    ctx.fillRect(px - 22, py - 9, 44, 10);
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(px - 16, py - 7, 32, 7);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px - 24, py + 6, 10, 5);
    ctx.fillRect(px + 14, py + 6, 10, 5);

    // Top HUD bar
    ctx.fillStyle = 'rgba(10, 6, 24, 0.78)';
    ctx.fillRect(0, 0, w, 28);
    ctx.font = '900 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff72c0';
    ctx.fillText(`SCORE ${String(this.getScore()).padStart(5, '0')}`, 8, 18);
    ctx.textAlign = 'center';
    ctx.fillStyle = this.timeLeft < 8 ? '#ef4444' : '#facc15';
    ctx.fillText(`ZEIT ${Math.ceil(this.timeLeft)}s`, w * 0.5, 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2cf6ff';
    ctx.fillText(`${Math.round(this.speed)} KM/H`, w - 8, 18);

    // Turbo gauge
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(8, 32, 72, 6);
    ctx.fillStyle = this.turboActive ? '#facc15' : '#2cf6ff';
    ctx.fillRect(8, 32, 72 * this.turboCharge, 6);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 10px monospace';
    ctx.fillText(`HI ${topScore}`, w - 8, 39);

    if (this.checkpointFlash > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.font = '900 20px monospace';
      ctx.fillText('CHECKPOINT! +14s', w * 0.5, 76);
    }

    if (this.gameOver) {
      ctx.fillStyle = 'rgba(8, 4, 20, 0.76)';
      ctx.fillRect(42, 82, w - 84, 76);
      ctx.strokeStyle = '#ff3e9d';
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 82, w - 84, 76);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff3e9d';
      ctx.font = '900 22px monospace';
      ctx.fillText('ZEIT ABGELAUFEN!', w * 0.5, 112);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px monospace';
      ctx.fillText(`PUNKTE: ${this.getScore()}`, w * 0.5, 136);
    }

    drawCrtOverlay(ctx);
  }

  public renderAttract(ctx: CanvasRenderingContext2D, elapsed: number, topScore: number): void {
    this.roadPos = elapsed * 140;
    this.curve = Math.sin(elapsed * 0.8) * 0.55;
    this.playerX = Math.sin(elapsed * 1.1) * 0.35;
    this.speed = 195;
    this.rivals = [];
    this.render(ctx, topScore);

    ctx.fillStyle = 'rgba(10, 6, 26, 0.62)';
    ctx.fillRect(28, 66, ARCADE_SCREEN_W - 56, 98);
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 66, ARCADE_SCREEN_W - 56, 98);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff72c0';
    ctx.font = '900 24px monospace';
    ctx.fillText("TURBO COAST '86", ARCADE_SCREEN_W * 0.5, 100);
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '700 12px monospace';
    ctx.fillText(`REKORD: ${topScore}`, ARCADE_SCREEN_W * 0.5, 124);
    if (Math.floor(elapsed * 2.2) % 2 === 0) {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 13px monospace';
      ctx.fillText('[F] SPIELEN ($5)', ARCADE_SCREEN_W * 0.5, 148);
    }
    drawCrtOverlay(ctx);
  }
}
