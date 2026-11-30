import type { HudState } from '../types';
import {
  formatPlayTime,
  type PlayerSlotId,
  type PlayerSlotSave,
} from '../player/PlayerProfiles';
import { formatMoney } from '../player/ShopCatalog';
import { INGREDIENTS } from '../world/bazooka/BazookaRecipes';
import { getRequiredElement, hexToCss } from './domUtils';

export interface HudCallbacks {
  onResumeClick: () => void;
  onSelectPlayer: (slotId: PlayerSlotId) => void;
  onRenameActivePlayer: (newName: string) => void;
  onResetActivePlayer: () => void;
}

/**
 * Dirty-checked DOM controller for the 80s neon HUD and Start/Pause overlay
 * (including multi-player profile switching and Reset-to-0 controls).
 */
export class HudController {
  private readonly hudEl: HTMLElement;
  private readonly overlayEl: HTMLElement;
  private readonly overlaySubtitleEl: HTMLElement;
  private readonly startBtnEl: HTMLButtonElement;
  private readonly resetBtnEl: HTMLButtonElement;
  private readonly profilesEl: HTMLElement;
  private readonly renameInputEl: HTMLInputElement;
  private readonly renameBtnEl: HTMLButtonElement;
  private readonly brandEl: HTMLElement;
  private readonly moneyEl: HTMLElement;
  private readonly healthEl: HTMLElement;
  private readonly fluxEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly wakeEyelidEl: HTMLElement;
  private readonly cameraEl: HTMLElement;
  private readonly audioEl: HTMLElement;
  private readonly weatherEl: HTMLElement;
  private readonly multiplayerEl: HTMLElement;
  private readonly weaponEl: HTMLElement;
  private readonly weaponCrosshairEl: HTMLElement;
  private readonly zoneEl: HTMLElement;
  private readonly promptEl: HTMLElement;
  private readonly kittSubtitleEl: HTMLElement;
  private readonly kittSpeakerEl: HTMLElement;
  private readonly kittTextEl: HTMLElement;
  private readonly speedBoxEl: HTMLElement;
  private readonly speedValEl: HTMLElement;
  private readonly controlsHintEl: HTMLElement;
  private readonly wantedPanelEl: HTMLElement;
  private readonly wantedStatusEl: HTMLElement;
  private readonly wantedStarEls: HTMLElement[];
  private readonly policeBannerEl: HTMLElement;
  private readonly policeBannerTitleEl: HTMLElement;
  private readonly policeBannerSubEl: HTMLElement;
  private readonly orderTicketEl: HTMLElement;
  private readonly orderProgressEl: HTMLElement;
  private readonly orderNameEl: HTMLElement;
  private readonly orderLayersEl: HTMLElement;
  private readonly fishingHudEl: HTMLElement;
  private readonly fishingTitleEl: HTMLElement;
  private readonly fishingBasketEl: HTMLElement;
  private readonly fishingCastRowEl: HTMLElement;
  private readonly fishingCastFillEl: HTMLElement;
  private readonly fishingReelRowsEl: HTMLElement;
  private readonly fishingProgressFillEl: HTMLElement;
  private readonly fishingTensionFillEl: HTMLElement;
  private readonly fishingHintEl: HTMLElement;
  private readonly zombieHudEl: HTMLElement;
  private readonly zombiePhaseEl: HTMLElement;
  private readonly zombieKillsEl: HTMLElement;
  private readonly zombieCountEl: HTMLElement;
  private readonly zombieNoiseEl: HTMLElement;
  private readonly zombieDefenseBoxEl: HTMLElement;
  private readonly zombieDefSiteEl: HTMLElement;
  private readonly zombieDefWaveEl: HTMLElement;
  private readonly zombieCoreFillEl: HTMLElement;
  private readonly zombieDefSubEl: HTMLElement;

  private lastState: Partial<HudState> = {};
  private lastOrderTicketKey = '';
  private lastFishingKey = '';
  private lastZombieKey = '';
  private lastWakeBlackout = -1;
  private resetConfirmArmed = false;
  private resetConfirmTimer: number | null = null;
  private crosshairRecoilTimer: number | null = null;
  private readonly abortController = new AbortController();

  constructor(private readonly callbacks: HudCallbacks) {
    this.hudEl = this.getEl('hud');
    this.overlayEl = this.getEl('overlay');
    this.overlaySubtitleEl = this.getEl('overlay-subtitle');
    this.startBtnEl = this.getEl('start-btn') as HTMLButtonElement;
    this.resetBtnEl = this.getEl('reset-save-btn') as HTMLButtonElement;
    this.profilesEl = this.getEl('overlay-profiles');
    this.renameInputEl = this.getEl('profile-rename-input') as HTMLInputElement;
    this.renameBtnEl = this.getEl('profile-rename-btn') as HTMLButtonElement;
    this.brandEl = this.getEl('hud-brand');
    this.moneyEl = this.getEl('hud-money');
    this.healthEl = this.getEl('hud-health');
    this.fluxEl = this.getEl('hud-flux');
    this.flashEl = this.getEl('timejump-flash');
    this.wakeEyelidEl = this.getEl('wake-eyelid-overlay');
    this.cameraEl = this.getEl('hud-camera');
    this.audioEl = this.getEl('hud-audio');
    this.weatherEl = this.getEl('hud-weather');
    this.multiplayerEl = this.getEl('hud-multiplayer');
    this.weaponEl = this.getEl('hud-weapon');
    this.weaponCrosshairEl = this.getEl('weapon-crosshair');
    this.zoneEl = this.getEl('hud-zone');
    this.promptEl = this.getEl('hud-prompt');
    this.kittSubtitleEl = this.getEl('hud-kitt-subtitle');
    this.kittSpeakerEl = this.getEl('hud-kitt-speaker');
    this.kittTextEl = this.getEl('hud-kitt-text');
    this.speedBoxEl = this.getEl('hud-speed-box');
    this.speedValEl = this.getEl('hud-speed-value');
    this.controlsHintEl = this.getEl('hud-controls-hint');
    this.wantedPanelEl = this.getEl('hud-wanted');
    this.wantedStatusEl = this.getEl('hud-wanted-status');
    this.wantedStarEls = Array.from(
      this.getEl('hud-wanted-stars').querySelectorAll<HTMLElement>('.wanted-star')
    );
    this.policeBannerEl = this.getEl('hud-police-banner');
    this.policeBannerTitleEl = this.getEl('hud-police-banner-title');
    this.policeBannerSubEl = this.getEl('hud-police-banner-sub');
    this.orderTicketEl = this.getEl('hud-order-ticket');
    this.orderProgressEl = this.getEl('hud-order-progress');
    this.orderNameEl = this.getEl('hud-order-name');
    this.orderLayersEl = this.getEl('hud-order-layers');
    this.fishingHudEl = this.getEl('hud-fishing');
    this.fishingTitleEl = this.getEl('hud-fishing-title');
    this.fishingBasketEl = this.getEl('hud-fishing-basket');
    this.fishingCastRowEl = this.getEl('hud-fishing-cast-row');
    this.fishingCastFillEl = this.getEl('hud-fishing-cast-fill');
    this.fishingReelRowsEl = this.getEl('hud-fishing-reel-rows');
    this.fishingProgressFillEl = this.getEl('hud-fishing-progress-fill');
    this.fishingTensionFillEl = this.getEl('hud-fishing-tension-fill');
    this.fishingHintEl = this.getEl('hud-fishing-hint');
    this.zombieHudEl = this.getEl('hud-zombie');
    this.zombiePhaseEl = this.getEl('hud-zombie-phase');
    this.zombieKillsEl = this.getEl('hud-zombie-kills');
    this.zombieCountEl = this.getEl('hud-zombie-count');
    this.zombieNoiseEl = this.getEl('hud-zombie-noise');
    this.zombieDefenseBoxEl = this.getEl('hud-zombie-defense');
    this.zombieDefSiteEl = this.getEl('hud-zombie-def-site');
    this.zombieDefWaveEl = this.getEl('hud-zombie-def-wave');
    this.zombieCoreFillEl = this.getEl('hud-zombie-core-fill');
    this.zombieDefSubEl = this.getEl('hud-zombie-def-sub');

    const { signal } = this.abortController;

    this.startBtnEl.addEventListener(
      'click',
      () => {
        this.disarmResetConfirm();
        this.callbacks.onResumeClick();
      },
      { signal }
    );

    this.resetBtnEl.addEventListener(
      'click',
      () => {
        if (!this.resetConfirmArmed) {
          this.armResetConfirm();
          return;
        }
        this.disarmResetConfirm();
        this.callbacks.onResetActivePlayer();
      },
      { signal }
    );

    const commitRename = (): void => {
      this.callbacks.onRenameActivePlayer(this.renameInputEl.value);
      this.renameInputEl.blur();
    };
    this.renameBtnEl.addEventListener('click', commitRename, { signal });
    this.renameInputEl.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitRename();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.renameInputEl.blur();
        }
      },
      { signal }
    );
  }

  private getEl(id: string): HTMLElement {
    return getRequiredElement(id, 'HUD');
  }

  public triggerTimeJumpFlash(): void {
    this.flashEl.classList.remove('is-active');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('is-active');
  }

  public setWakeBlackout(alpha: number): void {
    const clamped = Math.max(0, Math.min(1, alpha));
    if (Math.abs(clamped - this.lastWakeBlackout) < 0.005) return;
    this.lastWakeBlackout = clamped;
    this.wakeEyelidEl.style.opacity = clamped <= 0.005 ? '0' : clamped.toFixed(3);
  }

  private armResetConfirm(): void {
    this.resetConfirmArmed = true;
    this.resetBtnEl.classList.add('is-confirm');
    this.resetBtnEl.textContent = '⚠ Wirklich auf 0 zurücksetzen? Nochmal klicken';
    if (this.resetConfirmTimer !== null) {
      window.clearTimeout(this.resetConfirmTimer);
    }
    this.resetConfirmTimer = window.setTimeout(() => {
      this.disarmResetConfirm();
    }, 4500);
  }

  private disarmResetConfirm(): void {
    this.resetConfirmArmed = false;
    this.resetBtnEl.classList.remove('is-confirm');
    this.resetBtnEl.textContent = '↺ Spielstand zurücksetzen (Start bei 0)';
    if (this.resetConfirmTimer !== null) {
      window.clearTimeout(this.resetConfirmTimer);
      this.resetConfirmTimer = null;
    }
  }

  /** Renders the 3 selectable player profile cards and their individual save states in the ESC menu. */
  public renderProfiles(profiles: readonly PlayerSlotSave[], activeSlotId: PlayerSlotId): void {
    this.profilesEl.innerHTML = '';

    const activeProfile = profiles.find((p) => p.slotId === activeSlotId);
    if (activeProfile && document.activeElement !== this.renameInputEl) {
      this.renameInputEl.value = activeProfile.name;
    }

    for (const profile of profiles) {
      const isActive = profile.slotId === activeSlotId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `profile-card${isActive ? ' is-active' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'profile-card-top';

      const swatch = document.createElement('span');
      swatch.className = 'profile-swatch';
      swatch.style.background = `linear-gradient(135deg, ${hexToCss(profile.appearance.shirtHex)} 52%, ${hexToCss(profile.appearance.innerTeeHex)} 52%)`;

      const nameWrap = document.createElement('div');
      nameWrap.className = 'profile-name-wrap';

      const nameEl = document.createElement('div');
      nameEl.className = 'profile-name';
      nameEl.textContent = profile.name;

      const typeEl = document.createElement('div');
      typeEl.className = 'profile-type';
      typeEl.textContent = profile.appearance.bodyType === 'female' ? 'Weiblich' : 'Männlich';

      nameWrap.append(nameEl, typeEl);
      topRow.append(swatch, nameWrap);

      if (isActive) {
        const badge = document.createElement('span');
        badge.className = 'profile-active-badge';
        badge.textContent = 'AKTIV';
        topRow.append(badge);
      }

      const metaEl = document.createElement('div');
      metaEl.className = 'profile-meta';
      const cashStr = formatMoney(profile.money);
      if (profile.isFresh) {
        metaEl.textContent = `${cashStr} · Start bei 0`;
      } else {
        const timeStr = formatPlayTime(profile.playTimeSec);
        metaEl.textContent = `${cashStr} · ${profile.zoneName} · ${timeStr}`;
      }

      btn.append(topRow, metaEl);
      btn.addEventListener('click', () => {
        this.disarmResetConfirm();
        if (!isActive) {
          this.callbacks.onSelectPlayer(profile.slotId);
        }
      });

      this.profilesEl.append(btn);
    }
  }

  public update(state: HudState): void {
    const prev = this.lastState;

    if (prev.visible !== state.visible) {
      this.hudEl.classList.toggle('hidden', !state.visible);
      prev.visible = state.visible;
    }

    if (
      prev.paused !== state.paused ||
      prev.hasStarted !== state.hasStarted ||
      prev.devPanelOpen !== state.devPanelOpen ||
      prev.safeSpaceUiOpen !== state.safeSpaceUiOpen
    ) {
      const showOverlay =
        state.paused && (!state.hasStarted || (!state.devPanelOpen && !state.safeSpaceUiOpen));
      this.overlayEl.classList.toggle('hidden', !showOverlay);
      if (!showOverlay) {
        this.disarmResetConfirm();
      }
      if (state.hasStarted) {
        this.startBtnEl.textContent = 'WEITERSPIELEN';
        this.overlaySubtitleEl.textContent =
          'Pausiert — Spieler wechseln, Spielstand zurücksetzen oder fortsetzen.';
      } else {
        this.startBtnEl.textContent = 'SPIEL STARTEN';
        this.overlaySubtitleEl.textContent =
          'Erkunde den sonnengetränkten Ocean Drive kurz nach dem Sommerregen.';
      }
      prev.paused = state.paused;
      prev.hasStarted = state.hasStarted;
      prev.devPanelOpen = state.devPanelOpen;
      prev.safeSpaceUiOpen = state.safeSpaceUiOpen;
    }

    if (prev.timeEra !== state.timeEra) {
      const isDino = state.timeEra === 'cretaceous';
      this.brandEl.textContent =
        state.timeEra === 'orbit'
          ? 'GEOSTATIONÄRER ORBIT · 35.786 KM'
          : state.timeEra === 'backrooms'
            ? 'THE BACKROOMS · LEVEL 0'
            : isDino
              ? 'KREIDEZEIT · 66 MIO. V. CHR.'
              : "PALM CITY '86";
      this.brandEl.classList.toggle('is-cretaceous', isDino);
    }

    if (
      prev.timeEra !== state.timeEra ||
      prev.isDelorean !== state.isDelorean ||
      prev.fluxCooldownSec !== state.fluxCooldownSec ||
      prev.fluxReady !== state.fluxReady
    ) {
      const showFlux = state.isDelorean || state.timeEra === 'cretaceous';
      this.fluxEl.classList.toggle('hidden', !showFlux);
      if (showFlux) {
        if (state.fluxCooldownSec > 0) {
          const mins = Math.floor(state.fluxCooldownSec / 60);
          const secs = String(state.fluxCooldownSec % 60).padStart(2, '0');
          this.fluxEl.textContent = `⚡ Flux: ${mins}:${secs}`;
          this.fluxEl.classList.add('is-charging');
        } else {
          this.fluxEl.textContent =
            state.timeEra === 'cretaceous' ? '⚡ Flux: BEREIT (88 MPH)' : '⚡ Flux: BEREIT';
          this.fluxEl.classList.remove('is-charging');
        }
      }
      prev.fluxCooldownSec = state.fluxCooldownSec;
      prev.fluxReady = state.fluxReady;
    }

    if (
      prev.cameraMode !== state.cameraMode ||
      prev.inVehicle !== state.inVehicle ||
      prev.isBicycle !== state.isBicycle ||
      prev.isDelorean !== state.isDelorean ||
      prev.isKitt !== state.isKitt ||
      prev.isZeroG !== state.isZeroG ||
      prev.timeEra !== state.timeEra
    ) {
      if (state.inVehicle) {
        this.cameraEl.textContent = 'Kamera: Verfolger';
        const jumpLabel =
          state.timeEra === 'cretaceous' ? 'Rücksprung (88 MPH)' : 'Zeitsprung (88 MPH)';
        this.controlsHintEl.textContent = state.isBicycle
          ? '[WASD] Radfahren · [Shift] Sprint & Klingel · [Leertaste] Bunny-Hop · [F] Absteigen · [M] Synth · [Esc] Pause'
          : state.isDelorean
            ? `[WASD] Fahren · [Shift] ${jumpLabel} · [Leertaste] Drift · [R] Radio · [F] Aussteigen · [M] Ton · [Esc] Pause`
            : state.isKitt
              ? '[WASD] Fahren · [Shift] Turbo-Boost · [Leertaste] Drift · [R] Radio · [F] Aussteigen · [M] Ton · [Esc] Pause'
              : '[WASD] Fahren · [Leertaste] Handbremse/Drift · [R] Radio · [F] Aussteigen · [M] Ton · [Esc] Pause';
      } else {
        this.cameraEl.textContent =
          state.cameraMode === 'first' ? 'Kamera: 1. Person' : 'Kamera: 3. Person';
        this.controlsHintEl.textContent =
          state.isZeroG
            ? '[WASD] Kleine Steuerdüsen · [Leertaste] Hoch / Abstoßen · [Shift] Runter · [F] Schleuse · [V] Kamera · [Esc] Pause'
            : state.timeEra === 'orbit'
              ? '[WASD] Raumstation erkunden · [F] Raumanzug / Schleuse / Rückfahrt · [V] Kamera · [Esc] Pause'
              : state.timeEra === 'cretaceous'
                ? '[WASD] Steppe/Urwald erkunden · [F] In DeLorean einsteigen · [V] Kamera · [Esc] Pause'
                : '[WASD] Laufen · [LMB] Waffe/Aufheben · [1-6] Wechseln · [F] Shop/Auto · [V] Kamera · [Esc] Pause';
      }
      prev.cameraMode = state.cameraMode;
      prev.isBicycle = state.isBicycle;
      prev.isDelorean = state.isDelorean;
      prev.isKitt = state.isKitt;
      prev.isZeroG = state.isZeroG;
      prev.timeEra = state.timeEra;
    }

    if (prev.money !== state.money) {
      this.moneyEl.textContent = formatMoney(state.money);
      prev.money = state.money;
    }

    if (prev.health !== state.health) {
      this.healthEl.textContent = `♥ ${Math.round(state.health)}`;
      prev.health = state.health;
    }

    if (
      prev.musicEnabled !== state.musicEnabled ||
      prev.radioStationLabel !== state.radioStationLabel
    ) {
      if (state.radioStationLabel) {
        this.audioEl.textContent = state.musicEnabled
          ? `📻 ${state.radioStationLabel}`
          : '📻 Radio: Aus';
        this.audioEl.classList.remove('hidden');
      } else {
        this.audioEl.classList.add('hidden');
      }
      prev.musicEnabled = state.musicEnabled;
      prev.radioStationLabel = state.radioStationLabel;
    }

    if (prev.weatherClockLabel !== state.weatherClockLabel) {
      if (state.weatherClockLabel) {
        this.weatherEl.textContent = state.weatherClockLabel;
        this.weatherEl.classList.remove('hidden');
      } else {
        this.weatherEl.classList.add('hidden');
      }
      prev.weatherClockLabel = state.weatherClockLabel;
    }

    if (prev.multiplayerLabel !== state.multiplayerLabel) {
      if (state.multiplayerLabel) {
        this.multiplayerEl.textContent = state.multiplayerLabel;
        this.multiplayerEl.classList.remove('hidden');
      } else {
        this.multiplayerEl.classList.add('hidden');
      }
      prev.multiplayerLabel = state.multiplayerLabel;
    }

    if (prev.weaponName !== state.weaponName || prev.weaponAmmo !== state.weaponAmmo) {
      if (state.weaponName) {
        this.weaponEl.textContent =
          state.weaponAmmo !== null
            ? `Waffe: ${state.weaponName} · ${state.weaponAmmo}`
            : `Waffe: ${state.weaponName}`;
        this.weaponEl.classList.remove('hidden');
      } else {
        this.weaponEl.classList.add('hidden');
      }
      prev.weaponName = state.weaponName;
      prev.weaponAmmo = state.weaponAmmo;
    }

    const showCrosshair = Boolean(
      state.visible &&
      !state.paused &&
      !state.safeSpaceUiOpen &&
      !state.devPanelOpen &&
      state.showCrosshair
    );
    if (prev.showCrosshair !== showCrosshair) {
      this.weaponCrosshairEl.classList.toggle('hidden', !showCrosshair);
      prev.showCrosshair = showCrosshair;
    }
    const isShotgun = Boolean(state.crosshairShotgun);
    if (prev.crosshairShotgun !== isShotgun) {
      this.weaponCrosshairEl.classList.toggle('is-shotgun', isShotgun);
      prev.crosshairShotgun = isShotgun;
    }

    if (prev.zoneName !== state.zoneName) {
      this.zoneEl.textContent = state.zoneName;
      prev.zoneName = state.zoneName;
    }

    if (prev.promptText !== state.promptText) {
      if (state.promptText) {
        this.promptEl.textContent = state.promptText;
        this.promptEl.classList.remove('hidden');
      } else {
        this.promptEl.classList.add('hidden');
      }
      prev.promptText = state.promptText;
    }

    if (
      prev.kittSubtitle?.speaker !== state.kittSubtitle?.speaker ||
      prev.kittSubtitle?.text !== state.kittSubtitle?.text
    ) {
      if (state.kittSubtitle) {
        this.kittSpeakerEl.textContent = state.kittSubtitle.speaker;
        this.kittTextEl.textContent = state.kittSubtitle.text;
        this.kittSubtitleEl.classList.remove('hidden');
      } else {
        this.kittSubtitleEl.classList.add('hidden');
      }
      prev.kittSubtitle = state.kittSubtitle;
    }

    if (prev.inVehicle !== state.inVehicle) {
      this.speedBoxEl.classList.toggle('hidden', !state.inVehicle);
      prev.inVehicle = state.inVehicle;
    }

    if (state.inVehicle && prev.speedKmh !== state.speedKmh) {
      this.speedValEl.textContent = String(state.speedKmh);
      prev.speedKmh = state.speedKmh;
    }

    if (prev.wantedLevel !== state.wantedLevel || prev.wantedPhase !== state.wantedPhase) {
      const active = state.wantedLevel > 0;
      this.wantedPanelEl.classList.toggle('hidden', !active);
      this.wantedPanelEl.classList.toggle('is-searching', active && state.wantedPhase === 'searching');
      if (active) {
        for (let i = 0; i < this.wantedStarEls.length; i++) {
          this.wantedStarEls[i].classList.toggle('is-lit', i < state.wantedLevel);
        }
        this.wantedStatusEl.textContent =
          state.wantedPhase === 'searching' ? 'SUCHE LÄUFT...' : 'PCPD FAHNDUNG';
      }
      prev.wantedLevel = state.wantedLevel;
      prev.wantedPhase = state.wantedPhase;
    }

    if (
      prev.policeBanner?.title !== state.policeBanner?.title ||
      prev.policeBanner?.subtitle !== state.policeBanner?.subtitle ||
      prev.policeBanner?.variant !== state.policeBanner?.variant
    ) {
      if (state.policeBanner) {
        this.policeBannerTitleEl.textContent = state.policeBanner.title;
        this.policeBannerSubEl.textContent = state.policeBanner.subtitle;
        this.policeBannerEl.classList.toggle('is-wasted', state.policeBanner.variant === 'wasted');
        this.policeBannerEl.classList.remove('hidden');
      } else {
        this.policeBannerEl.classList.add('hidden');
      }
      prev.policeBanner = state.policeBanner;
    }

    const order = state.bazookaOrder;
    const parkingMission = !order ? (state.parkingMission ?? null) : null;
    const orderKey = order
      ? `b:${order.orderIndex}/${order.totalOrders}:${order.recipeName}:${order.currentLayers.join(',')}`
      : parkingMission
        ? `p:${parkingMission.phase}:${parkingMission.collectedCount}/${parkingMission.totalDrops}:${parkingMission.objective}:${parkingMission.timeRemainingSec ?? ''}`
        : '';
    if (this.lastOrderTicketKey !== orderKey) {
      this.lastOrderTicketKey = orderKey;
      if (!order && !parkingMission) {
        this.orderTicketEl.classList.add('hidden');
      } else if (order) {
        this.orderProgressEl.textContent = `Auftrag ${order.orderIndex} / ${order.totalOrders}`;
        this.orderNameEl.textContent = order.recipeName;
        this.orderLayersEl.textContent = '';
        for (let i = 0; i < order.targetLayers.length; i++) {
          const targetId = order.targetLayers[i];
          const chip = document.createElement('span');
          chip.className = 'order-layer-chip';
          const placedId = order.currentLayers[i];
          if (placedId !== undefined) {
            if (placedId === targetId) {
              chip.classList.add('is-done');
              chip.textContent = `✓ ${INGREDIENTS[targetId].shortLabel}`;
            } else {
              chip.classList.add('is-wrong');
              chip.textContent = `✗ ${INGREDIENTS[targetId].shortLabel}`;
            }
          } else if (i === order.currentLayers.length) {
            chip.classList.add('is-next');
            chip.textContent = `${i + 1}. ${INGREDIENTS[targetId].shortLabel}`;
          } else {
            chip.textContent = `${i + 1}. ${INGREDIENTS[targetId].shortLabel}`;
          }
          this.orderLayersEl.appendChild(chip);
        }
        this.orderTicketEl.classList.remove('hidden');
      } else if (parkingMission) {
        this.orderProgressEl.textContent =
          parkingMission.timeRemainingSec !== null
            ? `${parkingMission.title} · ⏱ ${parkingMission.timeRemainingSec}s`
            : `${parkingMission.title} · ${parkingMission.collectedCount} / ${parkingMission.totalDrops}`;
        this.orderNameEl.textContent = parkingMission.objective;
        this.orderLayersEl.textContent = '';
        const stageLabels = ['Ebene 1', 'Ebene 2', 'Dachdeck', 'Ausfahrt'];
        for (let i = 0; i < stageLabels.length; i++) {
          const chip = document.createElement('span');
          chip.className = 'order-layer-chip';
          const isDone =
            i < parkingMission.collectedCount &&
            (i < 3 || parkingMission.phase !== 'delivering');
          const isNext =
            (parkingMission.phase === 'collecting' && i === parkingMission.collectedCount) ||
            (parkingMission.phase === 'delivering' && i === 3);
          if (isDone) {
            chip.classList.add('is-done');
            chip.textContent = `✓ ${stageLabels[i]}`;
          } else if (isNext) {
            chip.classList.add('is-next');
            chip.textContent = `▶ ${stageLabels[i]}`;
          } else {
            chip.textContent = stageLabels[i];
          }
          this.orderLayersEl.appendChild(chip);
        }
        this.orderTicketEl.classList.remove('hidden');
      }
    }

    const fish = state.fishing ?? null;
    const fishKey = fish
      ? `${fish.phase}:${fish.statusTitle}:${fish.hintText}:${Math.round(fish.castPower * 50)}:${Math.round(fish.reelProgress * 100)}:${Math.round(fish.lineTension * 100)}:${fish.fishThrashing ? 1 : 0}:${fish.basketCount}:${fish.basketValue}`
      : '';
    if (this.lastFishingKey !== fishKey) {
      this.lastFishingKey = fishKey;
      if (!fish) {
        this.fishingHudEl.classList.add('hidden');
      } else {
        this.fishingHudEl.classList.remove('hidden');
        this.fishingHudEl.classList.toggle('is-bite', fish.phase === 'bite');
        this.fishingHudEl.classList.toggle('is-thrash', fish.phase === 'reeling' && fish.fishThrashing);
        this.fishingTitleEl.textContent = fish.statusTitle;
        this.fishingBasketEl.textContent = `🧺 ${fish.basketCount} · ${formatMoney(fish.basketValue)}`;
        this.fishingHintEl.textContent = fish.hintText;

        const showCast = fish.phase === 'charging';
        const showReel = fish.phase === 'reeling';
        this.fishingCastRowEl.classList.toggle('hidden', !showCast);
        this.fishingReelRowsEl.classList.toggle('hidden', !showReel);

        if (showCast) {
          this.fishingCastFillEl.style.width = `${Math.round(fish.castPower * 100)}%`;
        }
        if (showReel) {
          this.fishingProgressFillEl.style.width = `${Math.round(fish.reelProgress * 100)}%`;
          this.fishingTensionFillEl.style.width = `${Math.round(fish.lineTension * 100)}%`;
          this.fishingTensionFillEl.classList.toggle('is-danger', fish.lineTension > 0.72);
        }
      }
    }

    const zm = state.zombie ?? null;
    const zombieKey = zm
      ? `${zm.phase}:${zm.activeZombies}:${zm.kills}:${zm.noiseLabel}:${zm.defenseActive ? 1 : 0}:${zm.defenseSiteName}:${zm.defenseWave}:${zm.defenseRemaining}:${zm.defensePrepSec}:${zm.coreHpPct}:${zm.downedTimerSec}`
      : '';
    if (this.lastZombieKey !== zombieKey) {
      this.lastZombieKey = zombieKey;
      if (!zm || !zm.enabled) {
        this.zombieHudEl.classList.add('hidden');
      } else {
        this.zombieHudEl.classList.remove('hidden');
        this.zombiePhaseEl.textContent = `☣ ${zm.phaseTitle}`;
        this.zombieKillsEl.textContent = `☠ ${zm.kills}`;
        this.zombieCountEl.textContent =
          zm.downedTimerSec > 0
            ? `🩸 Am Boden (${zm.downedTimerSec}s)`
            : `Infizierte: ${zm.activeZombies}`;
        this.zombieNoiseEl.textContent = `🔊 ${zm.noiseLabel}`;
        this.zombieNoiseEl.classList.toggle('is-audible', zm.noiseLabel === 'HÖRBAR');
        this.zombieNoiseEl.classList.toggle('is-loud', zm.noiseLabel === 'LAUT');

        this.zombieDefenseBoxEl.classList.toggle('hidden', !zm.defenseActive);
        if (zm.defenseActive) {
          this.zombieDefSiteEl.textContent = `🛡️ ${zm.defenseSiteName}`;
          this.zombieDefWaveEl.textContent = `Welle ${zm.defenseWave}/${zm.defenseMaxWaves}`;
          this.zombieCoreFillEl.style.width = `${zm.coreHpPct}%`;
          this.zombieDefSubEl.textContent =
            zm.defensePrepSec > 0
              ? `Vorbereitung: ${zm.defensePrepSec}s · Generator ${zm.coreHpPct}%`
              : `Übrig: ${zm.defenseRemaining} · Generator ${zm.coreHpPct}%`;
        }
      }
    }
  }

  /** Briefly expands the weapon crosshair on fire and flashes a hitmarker on hit/headshot. */
  public triggerCrosshairShot(hit = false, headshot = false): void {
    this.weaponCrosshairEl.classList.add('is-firing');
    this.weaponCrosshairEl.classList.toggle('is-hit', hit && !headshot);
    this.weaponCrosshairEl.classList.toggle('is-headshot', hit && headshot);
    if (this.crosshairRecoilTimer !== null) {
      window.clearTimeout(this.crosshairRecoilTimer);
    }
    this.crosshairRecoilTimer = window.setTimeout(() => {
      this.weaponCrosshairEl.classList.remove('is-firing', 'is-hit', 'is-headshot');
      this.crosshairRecoilTimer = null;
    }, hit ? 140 : 95);
  }

  public dispose(): void {
    this.abortController.abort();
    this.disarmResetConfirm();
    if (this.crosshairRecoilTimer !== null) {
      window.clearTimeout(this.crosshairRecoilTimer);
      this.crosshairRecoilTimer = null;
    }
    this.profilesEl.innerHTML = '';
  }
}
