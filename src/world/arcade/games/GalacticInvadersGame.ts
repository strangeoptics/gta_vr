import {
  ARCADE_SCREEN_H,
  ARCADE_SCREEN_W,
  drawCrtOverlay,
  type ArcadeGameInstance,
  type ArcadeGameRuntimeCallbacks,
  type ArcadeInputState,
} from './ArcadeGameTypes';

interface Alien {
  x: number;
  y: number;
  row: number;
  alive: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vy: number;
  fromPlayer: boolean;
}

interface Bunker {
  x: number;
  y: number;
  hp: number;
}

/**
 * GALACTIC INVADERS '86 — Retro Space-Invaders clone with marching alien waves,
 * destructible neon shields, and bonus saucer UFOs.
 */
export class GalacticInvadersGame implements ArcadeGameInstance {
  private playerX = ARCADE_SCREEN_W * 0.5;
  private shootCooldown = 0;
  private lives = 3;
  private wave = 1;
  private score = 0;
  private gameOver = false;
  private aliens: Alien[] = [];
  private alienDir = 1;
  private alienStepTimer = 0;
  private alienFrame = 0;
  private enemyFireTimer = 1.2;
  private bullets: Bullet[] = [];
  private bunkers: Bunker[] = [];
  private ufoActive = false;
  private ufoX = -20;
  private ufoTimer = 8.0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.playerX = ARCADE_SCREEN_W * 0.5;
    this.shootCooldown = 0;
    this.lives = 3;
    this.wave = 1;
    this.score = 0;
    this.gameOver = false;
    this.bullets = [];
    this.ufoActive = false;
    this.ufoTimer = 8.0;
    this.buildBunkers();
    this.buildWave();
  }

  private buildBunkers(): void {
    this.bunkers = [
      { x: 64, y: 184, hp: 5 },
      { x: 160, y: 184, hp: 5 },
      { x: 256, y: 184, hp: 5 },
    ];
  }

  private buildWave(): void {
    this.aliens = [];
    const cols = 8;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.aliens.push({
          x: 42 + c * 32,
          y: 50 + r * 22,
          row: r,
          alive: true,
        });
      }
    }
    this.alienDir = 1;
    this.alienStepTimer = 0;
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

    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.playerX = Math.max(18, Math.min(ARCADE_SCREEN_W - 18, this.playerX + move * 185 * dt));

    if (this.shootCooldown > 0) this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    if ((input.action || input.actionJustPressed) && this.shootCooldown <= 0) {
      this.shootCooldown = 0.28;
      this.bullets.push({ x: this.playerX, y: ARCADE_SCREEN_H - 28, vy: -275, fromPlayer: true });
      callbacks.onSfx('shoot');
    }

    // UFO bonus saucer
    if (!this.ufoActive) {
      this.ufoTimer -= dt;
      if (this.ufoTimer <= 0) {
        this.ufoActive = true;
        this.ufoX = -18;
        this.ufoTimer = 11 + Math.random() * 6;
      }
    } else {
      this.ufoX += 72 * dt;
      if (this.ufoX > ARCADE_SCREEN_W + 24) {
        this.ufoActive = false;
      }
    }

    // Alien march speed accelerates as fewer remain
    const aliveAliens = this.aliens.filter((a) => a.alive);
    if (aliveAliens.length === 0) {
      this.wave += 1;
      this.score += 250;
      this.bullets = [];
      this.buildWave();
      callbacks.onSfx('checkpoint');
      return;
    }

    const stepInterval = Math.max(0.09, (0.55 - (this.wave - 1) * 0.05) * (aliveAliens.length / 32 + 0.2));
    this.alienStepTimer += dt;
    if (this.alienStepTimer >= stepInterval) {
      this.alienStepTimer = 0;
      this.alienFrame = 1 - this.alienFrame;
      let hitEdge = false;
      for (const a of aliveAliens) {
        const nextX = a.x + this.alienDir * 10;
        if (nextX < 18 || nextX > ARCADE_SCREEN_W - 18) {
          hitEdge = true;
          break;
        }
      }
      if (hitEdge) {
        this.alienDir = -this.alienDir;
        for (const a of aliveAliens) {
          a.y += 12;
          if (a.y >= 178) {
            this.gameOver = true;
            callbacks.onSfx('gameover');
            callbacks.onGameOver(this.getScore());
            return;
          }
        }
      } else {
        for (const a of aliveAliens) {
          a.x += this.alienDir * 10;
        }
      }
    }

    // Alien fire
    this.enemyFireTimer -= dt;
    if (this.enemyFireTimer <= 0) {
      this.enemyFireTimer = Math.max(0.42, 1.25 - this.wave * 0.12);
      const shooter = aliveAliens[Math.floor(Math.random() * aliveAliens.length)];
      this.bullets.push({ x: shooter.x, y: shooter.y + 8, vy: 145 + this.wave * 12, fromPlayer: false });
    }

    // Bullet updates & collisions
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.y += b.vy * dt;

      if (b.y < 26 || b.y > ARCADE_SCREEN_H) {
        this.bullets.splice(i, 1);
        continue;
      }

      // Bunker hit
      let hitBunker = false;
      for (const bk of this.bunkers) {
        if (bk.hp > 0 && Math.abs(b.x - bk.x) < 18 && Math.abs(b.y - bk.y) < 8) {
          bk.hp -= 1;
          this.bullets.splice(i, 1);
          hitBunker = true;
          break;
        }
      }
      if (hitBunker) continue;

      if (b.fromPlayer) {
        // UFO hit
        if (this.ufoActive && Math.abs(b.x - this.ufoX) < 14 && Math.abs(b.y - 36) < 8) {
          this.ufoActive = false;
          this.score += 200;
          this.bullets.splice(i, 1);
          callbacks.onSfx('powerup');
          continue;
        }
        // Alien hit
        for (const a of aliveAliens) {
          if (Math.abs(b.x - a.x) < 11 && Math.abs(b.y - a.y) < 8) {
            a.alive = false;
            this.score += (4 - a.row) * 25;
            this.bullets.splice(i, 1);
            callbacks.onSfx('brick');
            break;
          }
        }
      } else {
        // Player hit
        if (Math.abs(b.x - this.playerX) < 13 && Math.abs(b.y - (ARCADE_SCREEN_H - 22)) < 9) {
          this.bullets.splice(i, 1);
          this.lives -= 1;
          callbacks.onSfx('explosion');
          if (this.lives <= 0) {
            this.gameOver = true;
            callbacks.onSfx('gameover');
            callbacks.onGameOver(this.getScore());
            return;
          }
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, topScore: number): void {
    const w = ARCADE_SCREEN_W;
    const h = ARCADE_SCREEN_H;

    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, w, h);

    // Starfield
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    for (let i = 0; i < 28; i++) {
      const sx = (i * 73 + 19) % w;
      const sy = 32 + ((i * 47 + 11) % (h - 40));
      ctx.fillRect(sx, sy, 2, 2);
    }

    // HUD
    ctx.fillStyle = 'rgba(8, 12, 28, 0.92)';
    ctx.fillRect(0, 0, w, 26);
    ctx.font = '900 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`SCORE ${String(this.getScore()).padStart(5, '0')}`, 8, 17);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.fillText(`WELLE ${this.wave}`, w * 0.5, 17);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff3e9d';
    ctx.fillText(`♥ ${this.lives}  HI ${topScore}`, w - 8, 17);

    // UFO
    if (this.ufoActive) {
      ctx.fillStyle = '#ff3e9d';
      ctx.fillRect(this.ufoX - 12, 33, 24, 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(this.ufoX - 6, 30, 12, 3);
    }

    // Aliens
    const rowColors = ['#ff3e9d', '#facc15', '#2cf6ff', '#4ade80'];
    for (const a of this.aliens) {
      if (!a.alive) continue;
      ctx.fillStyle = rowColors[a.row % rowColors.length];
      ctx.fillRect(a.x - 8, a.y - 5, 16, 10);
      // Pixel eyes
      ctx.fillStyle = '#050814';
      ctx.fillRect(a.x - 5, a.y - 2, 3, 3);
      ctx.fillRect(a.x + 2, a.y - 2, 3, 3);
      // Animated legs
      ctx.fillStyle = rowColors[a.row % rowColors.length];
      const legOff = this.alienFrame === 0 ? 7 : 4;
      ctx.fillRect(a.x - legOff, a.y + 5, 3, 3);
      ctx.fillRect(a.x + legOff - 3, a.y + 5, 3, 3);
    }

    // Bunkers
    for (const bk of this.bunkers) {
      if (bk.hp <= 0) continue;
      ctx.fillStyle = bk.hp >= 3 ? '#4ade80' : '#facc15';
      ctx.fillRect(bk.x - 16, bk.y - 5, 32, 10);
      ctx.fillStyle = '#050814';
      ctx.fillRect(bk.x - 6, bk.y + 1, 12, 5);
    }

    // Player laser cannon
    const py = h - 22;
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(this.playerX - 12, py, 24, 8);
    ctx.fillRect(this.playerX - 3, py - 6, 6, 6);

    // Bullets
    for (const b of this.bullets) {
      ctx.fillStyle = b.fromPlayer ? '#2cf6ff' : '#ff3e9d';
      ctx.fillRect(b.x - 1.5, b.y - 4, 3, 8);
    }

    if (this.gameOver) {
      ctx.fillStyle = 'rgba(5, 8, 20, 0.8)';
      ctx.fillRect(46, 82, w - 92, 76);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 82, w - 92, 76);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 22px monospace';
      ctx.fillText('GAME OVER', w * 0.5, 112);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px monospace';
      ctx.fillText(`PUNKTE: ${this.getScore()}`, w * 0.5, 136);
    }

    drawCrtOverlay(ctx);
  }

  public renderAttract(ctx: CanvasRenderingContext2D, elapsed: number, topScore: number): void {
    this.playerX = ARCADE_SCREEN_W * 0.5 + Math.sin(elapsed * 1.4) * 90;
    this.render(ctx, topScore);

    ctx.fillStyle = 'rgba(5, 8, 20, 0.72)';
    ctx.fillRect(20, 72, ARCADE_SCREEN_W - 40, 96);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 72, ARCADE_SCREEN_W - 40, 96);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 20px monospace';
    ctx.fillText("GALACTIC INVADERS '86", ARCADE_SCREEN_W * 0.5, 104);
    ctx.fillStyle = '#2cf6ff';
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
