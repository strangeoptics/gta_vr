import {
  ARCADE_SCREEN_H,
  ARCADE_SCREEN_W,
  drawCrtOverlay,
  type ArcadeGameInstance,
  type ArcadeGameRuntimeCallbacks,
  type ArcadeInputState,
} from './ArcadeGameTypes';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  color: string;
  points: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
}

interface PowerUp {
  x: number;
  y: number;
  kind: 'wide' | 'multi' | 'slow';
}

const ROW_COLORS = ['#ff3e9d', '#ff7b54', '#facc15', '#4ade80', '#2cf6ff'];

/**
 * PALM BREAKER — 1980s Neon Arkanoid / Breakout with multi-ball & wide-paddle power-ups.
 */
export class PalmBreakerGame implements ArcadeGameInstance {
  private paddleX = ARCADE_SCREEN_W * 0.5;
  private paddleW = 58;
  private wideTimer = 0;
  private slowTimer = 0;
  private lives = 3;
  private level = 1;
  private combo = 0;
  private score = 0;
  private gameOver = false;
  private bricks: Brick[] = [];
  private balls: Ball[] = [];
  private powerUps: PowerUp[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.paddleX = ARCADE_SCREEN_W * 0.5;
    this.paddleW = 58;
    this.wideTimer = 0;
    this.slowTimer = 0;
    this.lives = 3;
    this.level = 1;
    this.combo = 0;
    this.score = 0;
    this.gameOver = false;
    this.powerUps = [];
    this.buildLevel(1);
    this.spawnStuckBall();
  }

  private buildLevel(lvl: number): void {
    this.bricks = [];
    const cols = 8;
    const rows = 5;
    const padX = 14;
    const gap = 4;
    const bw = (ARCADE_SCREEN_W - padX * 2 - gap * (cols - 1)) / cols;
    const bh = 12;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.bricks.push({
          x: padX + c * (bw + gap),
          y: 42 + r * (bh + gap),
          w: bw,
          h: bh,
          hp: r === 0 && lvl >= 2 ? 2 : 1,
          color: ROW_COLORS[r % ROW_COLORS.length],
          points: (rows - r) * 20,
        });
      }
    }
  }

  private spawnStuckBall(): void {
    this.balls = [
      {
        x: this.paddleX,
        y: ARCADE_SCREEN_H - 28,
        vx: 110,
        vy: -155,
        stuck: true,
      },
    ];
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

    if (this.wideTimer > 0) {
      this.wideTimer = Math.max(0, this.wideTimer - dt);
      this.paddleW = this.wideTimer > 0 ? 84 : 58;
    }
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
    }

    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.paddleX += move * 240 * dt;
    const halfW = this.paddleW * 0.5;
    this.paddleX = Math.max(halfW + 6, Math.min(ARCADE_SCREEN_W - halfW - 6, this.paddleX));

    const speedMul = this.slowTimer > 0 ? 0.72 : 1 + (this.level - 1) * 0.1;

    for (let bi = this.balls.length - 1; bi >= 0; bi--) {
      const b = this.balls[bi];
      if (b.stuck) {
        b.x = this.paddleX;
        b.y = ARCADE_SCREEN_H - 28;
        if (input.actionJustPressed) {
          b.stuck = false;
          b.vx = (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 40);
          b.vy = -165;
          callbacks.onSfx('bounce');
        }
        continue;
      }

      b.x += b.vx * speedMul * dt;
      b.y += b.vy * speedMul * dt;

      // Wall bounces
      if (b.x < 8) {
        b.x = 8;
        b.vx = Math.abs(b.vx);
        callbacks.onSfx('bounce');
      } else if (b.x > ARCADE_SCREEN_W - 8) {
        b.x = ARCADE_SCREEN_W - 8;
        b.vx = -Math.abs(b.vx);
        callbacks.onSfx('bounce');
      }
      if (b.y < 32) {
        b.y = 32;
        b.vy = Math.abs(b.vy);
        callbacks.onSfx('bounce');
      }

      // Paddle collision
      const paddleY = ARCADE_SCREEN_H - 22;
      if (
        b.vy > 0 &&
        b.y >= paddleY - 5 &&
        b.y <= paddleY + 8 &&
        b.x >= this.paddleX - halfW - 4 &&
        b.x <= this.paddleX + halfW + 4
      ) {
        const hitNorm = (b.x - this.paddleX) / Math.max(1, halfW);
        b.vx = hitNorm * 195;
        b.vy = -Math.max(140, Math.abs(b.vy));
        b.y = paddleY - 5;
        this.combo = 0;
        callbacks.onSfx('bounce');
      }

      // Brick collisions
      for (let i = this.bricks.length - 1; i >= 0; i--) {
        const br = this.bricks[i];
        if (b.x + 4 >= br.x && b.x - 4 <= br.x + br.w && b.y + 4 >= br.y && b.y - 4 <= br.y + br.h) {
          const overlapX = Math.min(b.x + 4 - br.x, br.x + br.w - (b.x - 4));
          const overlapY = Math.min(b.y + 4 - br.y, br.y + br.h - (b.y - 4));
          if (overlapX < overlapY) {
            b.vx = -b.vx;
          } else {
            b.vy = -b.vy;
          }
          br.hp -= 1;
          if (br.hp <= 0) {
            this.combo += 1;
            this.score += br.points + Math.min(60, this.combo * 5);
            this.bricks.splice(i, 1);
            callbacks.onSfx('brick');
            if (Math.random() < 0.2) {
              const kinds: Array<PowerUp['kind']> = ['wide', 'multi', 'slow'];
              this.powerUps.push({
                x: br.x + br.w * 0.5,
                y: br.y + br.h * 0.5,
                kind: kinds[Math.floor(Math.random() * kinds.length)],
              });
            }
          } else {
            callbacks.onSfx('bounce');
          }
          break;
        }
      }

      // Missed bottom
      if (b.y > ARCADE_SCREEN_H + 8) {
        this.balls.splice(bi, 1);
      }
    }

    // Power-up drops
    const paddleY = ARCADE_SCREEN_H - 22;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.y += 88 * dt;
      if (
        p.y >= paddleY - 6 &&
        p.y <= paddleY + 10 &&
        Math.abs(p.x - this.paddleX) <= halfW + 8
      ) {
        this.powerUps.splice(i, 1);
        this.score += 50;
        callbacks.onSfx('powerup');
        if (p.kind === 'wide') {
          this.wideTimer = 10;
          this.paddleW = 84;
        } else if (p.kind === 'slow') {
          this.slowTimer = 8;
        } else if (p.kind === 'multi' && this.balls.length > 0 && this.balls.length < 4) {
          const base = this.balls[0];
          this.balls.push({
            x: base.x,
            y: base.y,
            vx: -base.vx || 120,
            vy: -Math.abs(base.vy) || -160,
            stuck: false,
          });
        }
      } else if (p.y > ARCADE_SCREEN_H + 12) {
        this.powerUps.splice(i, 1);
      }
    }

    // Check life loss
    if (this.balls.length === 0) {
      this.lives -= 1;
      if (this.lives <= 0) {
        this.gameOver = true;
        callbacks.onSfx('gameover');
        callbacks.onGameOver(this.getScore());
        return;
      }
      callbacks.onSfx('explosion');
      this.spawnStuckBall();
    }

    // Level cleared
    if (this.bricks.length === 0) {
      this.level += 1;
      this.score += 300;
      this.buildLevel(this.level);
      this.spawnStuckBall();
      callbacks.onSfx('checkpoint');
    }
  }

  public render(ctx: CanvasRenderingContext2D, topScore: number): void {
    const w = ARCADE_SCREEN_W;
    const h = ARCADE_SCREEN_H;

    ctx.fillStyle = '#09071a';
    ctx.fillRect(0, 0, w, h);

    // Subtle neon grid backdrop
    ctx.strokeStyle = 'rgba(44, 246, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 28; y <= h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Top HUD
    ctx.fillStyle = 'rgba(12, 8, 30, 0.9)';
    ctx.fillRect(0, 0, w, 28);
    ctx.font = '900 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2cf6ff';
    ctx.fillText(`SCORE ${String(this.getScore()).padStart(5, '0')}`, 8, 18);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.fillText(`LVL ${this.level}`, w * 0.5, 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff3e9d';
    ctx.fillText(`♥ ${this.lives}  HI ${topScore}`, w - 8, 18);

    // Bricks
    for (const br of this.bricks) {
      ctx.fillStyle = br.color;
      ctx.fillRect(br.x, br.y, br.w, br.h);
      if (br.hp > 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(br.x + 1, br.y + 1, br.w - 2, br.h - 2);
      }
    }

    // Power-ups
    for (const p of this.powerUps) {
      ctx.fillStyle = p.kind === 'wide' ? '#2cf6ff' : p.kind === 'multi' ? '#ff3e9d' : '#facc15';
      ctx.fillRect(p.x - 9, p.y - 5, 18, 10);
      ctx.fillStyle = '#09071a';
      ctx.font = '900 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.kind === 'wide' ? 'W' : p.kind === 'multi' ? 'M' : 'S', p.x, p.y + 3);
    }

    // Paddle
    const paddleY = h - 22;
    ctx.fillStyle = this.wideTimer > 0 ? '#facc15' : '#2cf6ff';
    ctx.fillRect(this.paddleX - this.paddleW * 0.5, paddleY, this.paddleW, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.paddleX - this.paddleW * 0.5 + 4, paddleY + 2, this.paddleW - 8, 2);

    // Balls
    for (const b of this.balls) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.balls.some((b) => b.stuck) && !this.gameOver) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.font = '800 12px monospace';
      ctx.fillText('[LEERTASTE] BALL STARTEN', w * 0.5, h - 46);
    }

    if (this.gameOver) {
      ctx.fillStyle = 'rgba(8, 4, 20, 0.78)';
      ctx.fillRect(46, 82, w - 92, 76);
      ctx.strokeStyle = '#2cf6ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 82, w - 92, 76);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2cf6ff';
      ctx.font = '900 22px monospace';
      ctx.fillText('GAME OVER', w * 0.5, 112);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px monospace';
      ctx.fillText(`PUNKTE: ${this.getScore()}`, w * 0.5, 136);
    }

    drawCrtOverlay(ctx);
  }

  public renderAttract(ctx: CanvasRenderingContext2D, elapsed: number, topScore: number): void {
    this.paddleX = ARCADE_SCREEN_W * 0.5 + Math.sin(elapsed * 1.8) * 84;
    this.render(ctx, topScore);

    ctx.fillStyle = 'rgba(10, 6, 26, 0.68)';
    ctx.fillRect(28, 72, ARCADE_SCREEN_W - 56, 96);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 72, ARCADE_SCREEN_W - 56, 96);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#2cf6ff';
    ctx.font = '900 24px monospace';
    ctx.fillText('PALM BREAKER', ARCADE_SCREEN_W * 0.5, 104);
    ctx.fillStyle = '#ff72c0';
    ctx.font = '700 12px monospace';
    ctx.fillText(`REKORD: ${topScore}`, ARCADE_SCREEN_W * 0.5, 128);
    if (Math.floor(elapsed * 2.2) % 2 === 0) {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 13px monospace';
      ctx.fillText('[F] SPIELEN ($5)', ARCADE_SCREEN_W * 0.5, 152);
    }
    drawCrtOverlay(ctx);
  }
}
