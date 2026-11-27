import * as THREE from 'three';
import type { ArcadeHooks } from '../../types';
import { createCanvas } from '../kit/MaterialLibrary';
import { ArcadeHighscoreStore } from './ArcadeHighscores';
import {
  ARCADE_COIN_COST,
  HERO_CABINETS,
  isInsideArcadeHall,
  type ArcadeCabinetSpec,
  type ArcadeGameId,
} from './ArcadeLayout';
import { ArcadeSfx } from './ArcadeSfx';
import { ArcadeLeaderboardBoard } from './ArcadeTextures';
import {
  ARCADE_SCREEN_H,
  ARCADE_SCREEN_W,
  type ArcadeGameInstance,
  type ArcadeInputState,
} from './games/ArcadeGameTypes';
import { GalacticInvadersGame } from './games/GalacticInvadersGame';
import { PalmBreakerGame } from './games/PalmBreakerGame';
import { TurboCoastGame } from './games/TurboCoastGame';

interface ManagedCabinet {
  readonly spec: ArcadeCabinetSpec;
  readonly game: ArcadeGameInstance;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
}

export interface ActiveArcadeCameraTarget {
  readonly cameraPos: THREE.Vector3;
  readonly cameraLookAt: THREE.Vector3;
}

/**
 * Manages the 3 playable CRT arcade cabinets:
 * - Offscreen CanvasTextures with throttled attract mode when idle & 60 FPS when active
 * - Coin insert, cash prize payout, localStorage highscores, and live wall leaderboard refresh
 * - Dirty-checked German arcade HUD bar with clean `dispose()`
 */
export class ArcadeCabinetController {
  public readonly highscores = new ArcadeHighscoreStore();
  public readonly leaderboardBoard: ArcadeLeaderboardBoard;

  private readonly cabinets = new Map<ArcadeGameId, ManagedCabinet>();
  private readonly sfx = new ArcadeSfx();
  private readonly inputScratch: ArcadeInputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    action: false,
    actionJustPressed: false,
  };

  private hooks: ArcadeHooks | null = null;
  private activeId: ArcadeGameId | null = null;
  private activeCabinet: ManagedCabinet | null = null;
  private activePaidCoin = false;
  private prevActionDown = false;
  private gameOverRestartTimer = 0;
  private lastAttractDrawTime = -1;

  // Pre-allocated game update callbacks (zero hot-loop allocations)
  private readonly gameCallbacks = {
    onSfx: (kind: Parameters<ArcadeSfx['play']>[0]): void => {
      this.sfx.play(kind);
    },
    onGameOver: (finalScore: number): void => {
      if (this.activeCabinet) {
        this.handleGameOver(this.activeCabinet, finalScore);
      }
    },
  };

  // Compact, dirty-checked German HUD bar shown at the bottom during active arcade play
  private readonly hudEl: HTMLDivElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly scoreEl: HTMLSpanElement;
  private readonly hintEl: HTMLDivElement;
  private lastHudVisible = false;
  private lastTitleText = '';
  private lastScoreText = '';
  private lastHintText = '';

  constructor(hooks?: ArcadeHooks) {
    this.hooks = hooks ?? null;
    this.leaderboardBoard = new ArcadeLeaderboardBoard(this.highscores);

    const factories: Record<ArcadeGameId, () => ArcadeGameInstance> = {
      'turbo-coast': () => new TurboCoastGame(),
      'palm-breaker': () => new PalmBreakerGame(),
      'galactic-invaders': () => new GalacticInvadersGame(),
    };

    for (const spec of HERO_CABINETS) {
      const [canvas, ctx] = createCanvas(ARCADE_SCREEN_W, ARCADE_SCREEN_H);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.NearestFilter;
      texture.magFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;

      const game = factories[spec.id]();
      game.renderAttract(ctx, 0, this.highscores.getTopScore(spec.id));
      texture.needsUpdate = true;

      this.cabinets.set(spec.id, { spec, game, ctx, texture });
    }

    // Build compact German bottom HUD bar
    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);min-width:380px;max-width:92vw;' +
      'padding:10px 16px;border-radius:10px;background:rgba(10,6,24,0.9);' +
      'border:1px solid rgba(44,246,255,0.7);box-shadow:0 0 22px rgba(255,62,157,0.38);' +
      'font-family:"Segoe UI",system-ui,sans-serif;color:#f8fafc;z-index:45;' +
      'pointer-events:none;display:none;text-align:center;';

    const topRow = document.createElement('div');
    topRow.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;gap:16px;font-size:13px;font-weight:800;margin-bottom:4px;';
    this.titleEl = document.createElement('span');
    this.scoreEl = document.createElement('span');
    this.scoreEl.style.color = '#facc15';
    topRow.append(this.titleEl, this.scoreEl);

    this.hintEl = document.createElement('div');
    this.hintEl.style.cssText = 'font-size:11px;color:rgba(226,232,240,0.82);letter-spacing:0.3px;';

    this.hudEl.append(topRow, this.hintEl);
    document.body.appendChild(this.hudEl);
  }

  public setHooks(hooks: ArcadeHooks): void {
    this.hooks = hooks;
  }

  public getScreenTexture(id: ArcadeGameId): THREE.CanvasTexture {
    const cab = this.cabinets.get(id);
    if (!cab) {
      throw new Error(`Unbekannter Arcade-Automat: ${id}`);
    }
    return cab.texture;
  }

  public isPlaying(): boolean {
    return this.activeId !== null;
  }

  public getActiveCameraTarget(): ActiveArcadeCameraTarget | null {
    if (!this.activeId) return null;
    const cab = this.cabinets.get(this.activeId);
    if (!cab) return null;
    return {
      cameraPos: cab.spec.cameraPos,
      cameraLookAt: cab.spec.cameraLookAt,
    };
  }

  public startCabinet(id: ArcadeGameId): void {
    if (this.activeId === id) {
      this.stopPlaying();
      return;
    }
    const cab = this.cabinets.get(id);
    if (!cab) return;

    const paid = this.hooks?.onSpendCoin(ARCADE_COIN_COST, cab.spec.title) ?? false;
    this.activeId = id;
    this.activePaidCoin = paid;
    this.prevActionDown = false;
    this.gameOverRestartTimer = 0;

    cab.game.reset();
    cab.game.render(cab.ctx, this.highscores.getTopScore(id));
    cab.texture.needsUpdate = true;

    this.sfx.play('coin');
    this.hooks?.onStartArcadePlay?.(cab.spec.title);
    this.hooks?.onNotice(
      paid
        ? `🕹️ ${cab.spec.title} gestartet (-$${ARCADE_COIN_COST}) — Preisgeld & Highscore aktiv!`
        : `🕹️ ${cab.spec.title} (Gratis-Trainingsmodus — zu wenig Bargeld für Preisgeld)`
    );
    this.setHudVisible(true);
    this.updateHudText(cab);
  }

  public stopPlaying(): void {
    if (!this.activeId) return;
    this.activeId = null;
    this.activePaidCoin = false;
    this.setHudVisible(false);
    this.hooks?.onStopArcadePlay?.();
  }

  public updateActiveInput(
    dt: number,
    left: boolean,
    right: boolean,
    up: boolean,
    down: boolean,
    action: boolean,
    playerPos: THREE.Vector3
  ): void {
    if (!this.activeId) return;
    const cab = this.cabinets.get(this.activeId);
    if (!cab) return;

    // Auto-exit if player walked away (e.g. in VR roomscale)
    const distSq =
      (playerPos.x - cab.spec.x) * (playerPos.x - cab.spec.x) +
      (playerPos.z - cab.spec.z) * (playerPos.z - cab.spec.z);
    if (distSq > 9.0) {
      this.stopPlaying();
      return;
    }

    const actionJustPressed = action && !this.prevActionDown;
    this.prevActionDown = action;

    if (cab.game.isGameOver()) {
      this.gameOverRestartTimer += dt;
      if (actionJustPressed && this.gameOverRestartTimer > 0.45) {
        const id = this.activeId;
        this.activeId = null;
        this.startCabinet(id);
      }
      return;
    }

    this.inputScratch.left = left;
    this.inputScratch.right = right;
    this.inputScratch.up = up;
    this.inputScratch.down = down;
    this.inputScratch.action = action;
    this.inputScratch.actionJustPressed = actionJustPressed;

    const clampedDt = Math.min(dt, 0.05);
    this.activeCabinet = cab;
    cab.game.update(clampedDt, this.inputScratch, this.gameCallbacks);

    cab.game.render(cab.ctx, this.highscores.getTopScore(cab.spec.id));
    cab.texture.needsUpdate = true;
    this.updateHudText(cab);
  }

  public updateAttract(elapsed: number, playerPos: THREE.Vector3): void {
    if (!isInsideArcadeHall(playerPos, 3.0)) return;
    if (elapsed - this.lastAttractDrawTime < 0.1) return; // ~10 FPS throttled attract mode
    this.lastAttractDrawTime = elapsed;

    for (const [id, cab] of this.cabinets) {
      if (id === this.activeId) continue;
      cab.game.renderAttract(cab.ctx, elapsed, this.highscores.getTopScore(id));
      cab.texture.needsUpdate = true;
    }
  }

  private handleGameOver(cab: ManagedCabinet, finalScore: number): void {
    this.gameOverRestartTimer = 0;
    const playerName = this.hooks?.getPlayerName?.() ?? 'YOU';
    const res = this.highscores.recordScore(
      cab.spec.id,
      finalScore,
      playerName,
      this.activePaidCoin
    );

    if (res.rank > 0) {
      this.leaderboardBoard.refresh(this.highscores);
    }

    if (res.isNewRecord) {
      this.sfx.play('highscore');
    }

    if (res.totalPayout > 0) {
      this.hooks?.onEarnPrize(res.totalPayout, cab.spec.title);
    }

    if (res.isNewRecord) {
      this.hooks?.onNotice(
        res.totalPayout > 0
          ? `🏆 NEUER REKORD in ${cab.spec.title}: ${finalScore} Pkt! +$${res.totalPayout} Preisgeld & Rekord-Bonus!`
          : `🏆 NEUER REKORD in ${cab.spec.title}: ${finalScore} Punkte!`
      );
    } else if (res.totalPayout > 0) {
      this.hooks?.onNotice(
        `🕹️ ${cab.spec.title}: ${finalScore} Punkte — +$${res.totalPayout} Preisgeld gewonnen!`
      );
    } else {
      this.hooks?.onNotice(
        `🕹️ ${cab.spec.title} beendet (${finalScore} Punkte) — [Leertaste] Neue Runde · [Esc/F] Beenden`
      );
    }

    this.updateHudText(cab);
  }

  private setHudVisible(vis: boolean): void {
    if (this.lastHudVisible === vis) return;
    this.lastHudVisible = vis;
    this.hudEl.style.display = vis ? 'block' : 'none';
  }

  private updateHudText(cab: ManagedCabinet): void {
    const title = `🕹️ ${cab.spec.title}${this.activePaidCoin ? '' : ' (Gratis)'}`;
    const score = `Punkte: ${cab.game.getScore()} · Rekord: ${this.highscores.getTopScore(cab.spec.id)}`;
    const hint = cab.game.isGameOver()
      ? '[Leertaste] Neue Runde ($5) · [Esc] oder [F] Automat verlassen'
      : cab.spec.controlsHint;

    if (this.lastTitleText !== title) {
      this.lastTitleText = title;
      this.titleEl.textContent = title;
      this.titleEl.style.color = cab.spec.accentCss;
    }
    if (this.lastScoreText !== score) {
      this.lastScoreText = score;
      this.scoreEl.textContent = score;
    }
    if (this.lastHintText !== hint) {
      this.lastHintText = hint;
      this.hintEl.textContent = hint;
    }
  }

  public dispose(): void {
    this.stopPlaying();
    this.hudEl.remove();
  }
}
