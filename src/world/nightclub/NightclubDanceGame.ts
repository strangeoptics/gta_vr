import type * as THREE from 'three';
import { CLUB_CENTER_Z, CLUB_FLOOR_Y, type ClubStyleDef } from './NightclubLayout';

export const DANCEFLOOR_ANCHOR_X = 64.5;
export const DANCEFLOOR_ANCHOR_Y = CLUB_FLOOR_Y;
export const DANCEFLOOR_ANCHOR_Z = CLUB_CENTER_Z;

export interface DanceGameCallbacks {
  onTipEarned(amount: number, combo: number): void;
  onBeatFeedback(quality: 'perfect' | 'good' | 'miss'): void;
  onNotice(message: string): void;
}

export interface ClubDanceGameHandle {
  isDancing(): boolean;
  getBeatPhase(): number;
  getHype(): number;
  toggle(playerPos: THREE.Vector3): void;
  stop(): void;
  update(
    elapsed: number,
    dt: number,
    playerPos: THREE.Vector3,
    style: ClubStyleDef,
    spaceDown: boolean
  ): void;
  dispose(): void;
}

/**
 * Interactive Club Eclipse Main Floor Rhythm & Dance Mini-Game.
 * Press [F] on the dancefloor to join the crowd, then press [Leertaste] on the beat
 * to build Combo & Beliebtheit (Hype) and earn cash tips from the crowd.
 */
export function createClubDanceGame(callbacks: DanceGameCallbacks): ClubDanceGameHandle {
  let active = false;
  let combo = 0;
  let hype = 20;
  let beatPhase = 0;
  let lastBeatIndex = -1;
  let hitThisBeat = false;
  let wasSpaceDown = false;
  let feedbackText = '';
  let feedbackColor = '#2cf6ff';
  let feedbackTimer = 0;

  // Compact, dirty-checked German Neon Beat-Bar HUD
  const rootEl = document.createElement('div');
  rootEl.style.cssText =
    'position:fixed;left:50%;bottom:88px;transform:translateX(-50%);width:340px;' +
    'padding:10px 14px;border-radius:10px;background:rgba(10,8,22,0.86);' +
    'border:1px solid rgba(44,246,255,0.65);box-shadow:0 0 18px rgba(255,46,166,0.32);' +
    'font-family:"Segoe UI",system-ui,sans-serif;color:#f8fafc;z-index:40;' +
    'pointer-events:none;display:none;text-align:center;';

  const headerEl = document.createElement('div');
  headerEl.style.cssText =
    'display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:6px;';
  const styleLabelEl = document.createElement('span');
  const statsLabelEl = document.createElement('span');
  headerEl.append(styleLabelEl, statsLabelEl);

  const trackEl = document.createElement('div');
  trackEl.style.cssText =
    'position:relative;height:18px;border-radius:9px;background:rgba(255,255,255,0.1);' +
    'overflow:hidden;margin:4px 0 6px;';
  const targetZoneEl = document.createElement('div');
  targetZoneEl.style.cssText =
    'position:absolute;left:50%;top:0;width:44px;height:100%;transform:translateX(-50%);' +
    'background:rgba(44,246,255,0.28);border-left:2px solid #2cf6ff;border-right:2px solid #2cf6ff;';
  const dotEl = document.createElement('div');
  dotEl.style.cssText =
    'position:absolute;top:2px;left:0;width:14px;height:14px;border-radius:50%;' +
    'background:#ff2ea6;box-shadow:0 0 10px #ff2ea6;will-change:transform;';
  trackEl.append(targetZoneEl, dotEl);

  const feedbackEl = document.createElement('div');
  feedbackEl.style.cssText = 'font-size:12px;font-weight:800;min-height:16px;letter-spacing:0.5px;';

  const hintEl = document.createElement('div');
  hintEl.style.cssText = 'font-size:11px;color:rgba(226,232,240,0.75);margin-top:2px;';
  hintEl.textContent = '[Leertaste] Im Takt treffen · [F] Beenden';

  rootEl.append(headerEl, trackEl, feedbackEl, hintEl);
  document.body.appendChild(rootEl);

  let lastStyleText = '';
  let lastStatsText = '';
  let lastFeedbackText = '';
  let lastVisible = false;

  const setHudVisible = (vis: boolean): void => {
    if (lastVisible === vis) return;
    lastVisible = vis;
    rootEl.style.display = vis ? 'block' : 'none';
  };

  const stop = (): void => {
    if (!active) return;
    active = false;
    combo = 0;
    feedbackText = '';
    setHudVisible(false);
  };

  return {
    isDancing(): boolean {
      return active;
    },

    getBeatPhase(): number {
      return beatPhase;
    },

    getHype(): number {
      return active ? hype / 100 : 0;
    },

    toggle(playerPos: THREE.Vector3): void {
      if (active) {
        stop();
        callbacks.onNotice('🕺 Tanz-Modus beendet.');
        return;
      }
      const dist = Math.hypot(playerPos.x - DANCEFLOOR_ANCHOR_X, playerPos.z - DANCEFLOOR_ANCHOR_Z);
      if (dist > 8.5 || Math.abs(playerPos.y - DANCEFLOOR_ANCHOR_Y) > 1.2) {
        callbacks.onNotice('🕺 Stell dich auf die Haupttanzfläche, um mitzutanzen!');
        return;
      }
      active = true;
      combo = 0;
      hype = Math.max(20, hype);
      hitThisBeat = false;
      feedbackText = 'IM TAKT BLEIBEN!';
      feedbackColor = '#2cf6ff';
      feedbackTimer = 1.2;
      setHudVisible(true);
      callbacks.onNotice('🕺 Tanz-Modus aktiv! Drücke [Leertaste] im Takt für Trinkgeld!');
    },

    stop,

    update(
      elapsed: number,
      dt: number,
      playerPos: THREE.Vector3,
      style: ClubStyleDef,
      spaceDown: boolean
    ): void {
      const beats = (elapsed * style.bpm) / 60;
      const curBeatIndex = Math.floor(beats);
      beatPhase = beats - curBeatIndex;

      if (curBeatIndex !== lastBeatIndex) {
        lastBeatIndex = curBeatIndex;
        hitThisBeat = false;
      }

      if (!active) {
        wasSpaceDown = spaceDown;
        return;
      }

      // Auto-stop if player walks off the dancefloor
      const dist = Math.hypot(playerPos.x - DANCEFLOOR_ANCHOR_X, playerPos.z - DANCEFLOOR_ANCHOR_Z);
      if (dist > 8.2 || Math.abs(playerPos.y - DANCEFLOOR_ANCHOR_Y) > 1.4) {
        stop();
        return;
      }

      // Gently decay hype when idle
      hype = Math.max(10, hype - dt * 2.2);

      // Evaluate Spacebar beat hit on rising edge
      const spaceJustPressed = spaceDown && !wasSpaceDown;
      wasSpaceDown = spaceDown;

      if (spaceJustPressed && !hitThisBeat) {
        hitThisBeat = true;
        // Target center is at phase 0.5 (smooth ping-pong or linear sweep across track)
        const distFromCenter = Math.abs(beatPhase - 0.5);
        if (distFromCenter <= 0.14) {
          combo += 1;
          hype = Math.min(100, hype + 12);
          feedbackText = `★ PERFEKT! (${combo}x Kombo)`;
          feedbackColor = style.primaryCss;
          feedbackTimer = 0.75;
          callbacks.onBeatFeedback('perfect');
          if (combo % 4 === 0) {
            const tip = Math.min(35, 15 + Math.floor(combo / 4) * 5);
            callbacks.onTipEarned(tip, combo);
          }
        } else if (distFromCenter <= 0.27) {
          combo += 1;
          hype = Math.min(100, hype + 6);
          feedbackText = `✓ GUT! (${combo}x Kombo)`;
          feedbackColor = '#4ade80';
          feedbackTimer = 0.65;
          callbacks.onBeatFeedback('good');
          if (combo % 4 === 0) {
            const tip = Math.min(30, 12 + Math.floor(combo / 4) * 4);
            callbacks.onTipEarned(tip, combo);
          }
        } else {
          combo = 0;
          hype = Math.max(10, hype - 10);
          feedbackText = '✕ DANEBEN — Takt verloren!';
          feedbackColor = '#f87171';
          feedbackTimer = 0.7;
          callbacks.onBeatFeedback('miss');
        }
      }

      if (feedbackTimer > 0) {
        feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (feedbackTimer === 0) feedbackText = '';
      }

      // Smooth beat marker motion (0..312px across track width, center = 156px at beatPhase = 0.5)
      const trackPx = 312;
      const xPx = Math.round(beatPhase * (trackPx - 14));
      dotEl.style.transform = `translateX(${xPx}px)`;
      dotEl.style.background = style.secondaryCss;

      // Dirty-checked text updates
      const nextStyle = `♫ ${style.label} · ${style.bpm} BPM`;
      if (nextStyle !== lastStyleText) {
        lastStyleText = nextStyle;
        styleLabelEl.textContent = nextStyle;
        styleLabelEl.style.color = style.primaryCss;
      }
      const nextStats = `Kombo: ${combo}x · Hype: ${Math.round(hype)}%`;
      if (nextStats !== lastStatsText) {
        lastStatsText = nextStats;
        statsLabelEl.textContent = nextStats;
      }
      if (feedbackText !== lastFeedbackText) {
        lastFeedbackText = feedbackText;
        feedbackEl.textContent = feedbackText;
        feedbackEl.style.color = feedbackColor;
      }
    },

    dispose(): void {
      rootEl.remove();
    },
  };
}
