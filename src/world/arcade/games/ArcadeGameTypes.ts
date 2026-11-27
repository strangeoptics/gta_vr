import type { ArcadeSfxKind } from '../ArcadeSfx';

export const ARCADE_SCREEN_W = 320;
export const ARCADE_SCREEN_H = 240;

export interface ArcadeInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  action: boolean;
  actionJustPressed: boolean;
}

export interface ArcadeGameRuntimeCallbacks {
  onSfx(kind: ArcadeSfxKind): void;
  onGameOver(finalScore: number): void;
}

export interface ArcadeGameInstance {
  reset(): void;
  getScore(): number;
  isGameOver(): boolean;
  update(dt: number, input: ArcadeInputState, callbacks: ArcadeGameRuntimeCallbacks): void;
  render(ctx: CanvasRenderingContext2D, topScore: number): void;
  renderAttract(ctx: CanvasRenderingContext2D, elapsed: number, topScore: number): void;
}

/**
 * Draws subtle CRT scanlines & vignette over a 320x240 arcade screen.
 */
export function drawCrtOverlay(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < ARCADE_SCREEN_H; y += 3) {
    ctx.fillRect(0, y, ARCADE_SCREEN_W, 1);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, ARCADE_SCREEN_W - 4, ARCADE_SCREEN_H - 4);
}
