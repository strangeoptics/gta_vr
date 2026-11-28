import * as THREE from 'three';
import type { HudState, World } from '../types';
import type { AudioEngine } from '../audio/AudioEngine';
import type { WorldVoiceSystem } from '../audio/WorldVoiceSystem';
import type { FireBurpEffect } from '../player/FireBurpEffect';
import type { PlayerController } from '../player/PlayerController';
import type { WeaponId } from '../player/PlayerLoadout';
import type { PlayerSlotId, PlayerSlotSave } from '../player/PlayerProfiles';
import type { ShopId, ShopItemDef } from '../player/ShopCatalog';
import {
  AuditMarkerVisualizer,
  auditWorldGeometry,
  logAuditReportToConsole,
  type AuditFinding,
  type GeometryAuditReport,
} from '../engine/GeometryAuditor';
import type { PerfSnapshot } from '../engine/PerfMonitor';
import type { NewsTvController } from '../world/NewsTvController';
import type { SafeSpaceCameraPreset } from '../world/SafeSpaceRoom';
import { extractRentedVhsIds } from '../world/videostore/VhsCatalog';
import { DevPanelController } from '../ui/DevPanelController';
import { HudController } from '../ui/HudController';
import type { EconomySnapshot } from '../ui/menuViewModels';
import { SafeSpaceUi, type SafeSpaceMode } from '../ui/SafeSpaceUi';
import { VrMenuPanel, type VrMenuMode } from '../vr/VrMenuPanel';
import type { VrSystem } from '../vr/VrSystem';
import type { DefenseSiteId, ZombieDevStatus, ZombiePhaseMode } from '../zombie/ZombieTypes';
import type { GameSession, TransactionOutcome } from './GameSession';

export interface MenuCoordinatorDeps {
  readonly canvas: HTMLCanvasElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly world: World;
  readonly session: GameSession;
  readonly player: PlayerController;
  readonly audio: AudioEngine;
  readonly worldVoices?: WorldVoiceSystem;
  readonly fireBurp: FireBurpEffect;
  readonly persistCurrentPlayer: (markSavedNow?: boolean) => PlayerSlotSave;
  readonly applyProfileToScene: (profile: PlayerSlotSave) => void;
  readonly clearHeldInputs: () => void;
  readonly getZombieStatus?: () => ZombieDevStatus;
  readonly onToggleZombieMode?: (enabled: boolean) => void;
  readonly onSetZombiePhaseMode?: (mode: ZombiePhaseMode) => void;
  readonly onStartZombieDefense?: (siteId: DefenseSiteId) => void;
  readonly onStopZombieDefense?: () => void;
}

/**
 * Coordinates pause/resume state, pointer lock, profile HUD, DevPanel,
 * Desktop `SafeSpaceUi`, and WebXR `VrMenuPanel` behind a single set of
 * economy/wardrobe/TV handlers (eliminating duplicate Desktop vs. VR callback wiring).
 */
export class MenuCoordinator {
  public readonly hud: HudController;
  public readonly devPanel: DevPanelController;
  public readonly safeSpaceUi: SafeSpaceUi;
  public readonly vrMenu: VrMenuPanel;

  private vr: VrSystem | null = null;
  private paused = true;
  private started = false;
  private readonly vrHeadPosTmp = new THREE.Vector3();
  private readonly auditFocusTmp = new THREE.Vector3();
  private readonly auditMarkers: AuditMarkerVisualizer;

  constructor(private readonly deps: MenuCoordinatorDeps) {
    this.hud = new HudController({
      onResumeClick: () => this.requestPlay(),
      onSelectPlayer: (slotId: PlayerSlotId) => {
        if (slotId === deps.session.getActiveSlotId()) return;
        deps.persistCurrentPlayer(false);
        const next = deps.session.profileStore.setActiveSlot(slotId);
        deps.applyProfileToScene(next);
        deps.audio.playUiClick();
        this.safeSpaceUi.showToast(`Spieler gewechselt: ${next.name}`);
      },
      onRenameActivePlayer: (newName: string) => {
        const updated = deps.session.profileStore.renameSlot(
          deps.session.getActiveSlotId(),
          newName
        );
        this.refreshProfiles();
        deps.audio.playUiClick();
        this.safeSpaceUi.showToast(`✓ Spieler umbenannt: ${updated.name}`);
      },
      onResetActivePlayer: () => {
        const fresh = deps.session.profileStore.resetSlot(deps.session.getActiveSlotId());
        deps.applyProfileToScene(fresh);
        deps.audio.playUiClick();
        this.safeSpaceUi.showToast(
          `↺ Spielstand zurückgesetzt — ${fresh.name} startet bei 0`
        );
      },
    });
    this.refreshProfiles();

    this.auditMarkers = new AuditMarkerVisualizer(deps.scene);

    const runAudit = (showMarkers = true): GeometryAuditReport => {
      deps.world.setForceAllVisible?.(true);
      const report = auditWorldGeometry(deps.scene, deps.world);
      deps.world.setForceAllVisible?.(false);
      logAuditReportToConsole(report);
      this.auditMarkers.setFindings(report.findings, showMarkers);
      return report;
    };

    (window as unknown as { __auditWorldGeometry?: () => GeometryAuditReport }).__auditWorldGeometry =
      () => runAudit(true);

    this.devPanel = new DevPanelController({
      onCloseRequest: () => this.closeDevPanel(true),
      getMoney: () => deps.session.money,
      onSetMoney: (amount: number) => {
        deps.session.money = amount;
        deps.persistCurrentPlayer(false);
        this.refreshProfiles();
        deps.audio.playCashRegister();
      },
      onGrantDevArsenal: () => {
        deps.session.grantDevArsenal(50_000);
        deps.persistCurrentPlayer(false);
        this.refreshProfiles();
        deps.audio.playCashRegister();
        this.showToast('🔫 Dev-Arsenal aktiv: Alle Waffen, Munition & $50.000!');
      },
      onRunGeometryAudit: (showMarkers) => runAudit(showMarkers),
      onToggleAuditMarkers: (visible) => this.auditMarkers.setVisible(visible),
      onTeleportToFinding: (finding: AuditFinding) => this.teleportToAuditFinding(finding),
      getVrQualityLabel: () =>
        this.vr ? this.vr.getQualitySummaryLabel() : 'Bereit',
      onCycleVrQuality: () => {
        if (!this.vr) return 'VR nicht initialisiert';
        this.vr.cycleQualityMode();
        deps.audio.playUiClick();
        return this.vr.getQualitySummaryLabel();
      },
      onSetTimeOfDayPreset: (preset) => {
        deps.world.setTimeOfDayPreset?.(preset);
        deps.audio.playUiClick();
        const label =
          preset === 'auto'
            ? 'Dynamischer Zyklus'
            : preset === 'afternoon'
              ? 'Nachmittag'
              : preset === 'golden'
                ? 'Golden Hour'
                : 'Neon-Nacht';
        this.showToast(`🕒 Tageszeit: ${label}`);
      },
      onSetWeatherMode: (mode) => {
        deps.world.setWeatherMode?.(mode);
        deps.audio.playUiClick();
        const label =
          mode === 'auto'
            ? 'Dynamisches Miami-Wetter'
            : mode === 'clear'
              ? 'Klar'
              : mode === 'rain'
                ? 'Tropischer Regenschauer'
                : 'Miami-Sommergewitter';
        this.showToast(`🌦️ Wetter: ${label}`);
      },
      onTriggerLightning: () => {
        deps.world.triggerLightningNow?.();
        this.showToast('⚡ Fernes Wetterleuchten & Donner ausgelöst!');
      },
      getZombieStatus: deps.getZombieStatus,
      onToggleZombieMode: deps.onToggleZombieMode,
      onSetZombiePhaseMode: deps.onSetZombiePhaseMode,
      onStartZombieDefense: deps.onStartZombieDefense,
      onStopZombieDefense: deps.onStopZombieDefense,
    });

    this.safeSpaceUi = new SafeSpaceUi({
      onSelectOutfit: (outfitId) => {
        deps.player.avatar.setOutfit(outfitId);
        deps.audio.playUiClick();
      },
      onUpdateAppearance: (patch) => {
        deps.player.avatar.patchAppearance(patch);
        deps.audio.playUiClick();
      },
      onRotateAvatar: (deltaYaw) => {
        deps.player.rotateShowcaseAvatar(deltaYaw);
        deps.audio.playUiClick();
      },
      onSelectOrBuyWeapon: (weaponId) => this.handleSelectOrBuyWeapon(weaponId),
      onBuyWeaponAmmo: (weaponId) => this.handleBuyWeaponAmmo(weaponId),
      onBuyShopItem: (shopId, item) => this.handleBuyShopItem(shopId, item),
      onTvPrev: () => this.handleTvStep(-1),
      onTvNext: () => this.handleTvStep(1),
      onClose: () => this.exitSafeSpaceMode(true),
    });

    this.vrMenu = new VrMenuPanel(deps.scene, {
      onSelectOutfit: (outfitId) => {
        deps.player.avatar.setOutfit(outfitId);
        this.vr?.setHandSkinColor(deps.player.avatar.getAppearance().skinHex);
        deps.persistCurrentPlayer(false);
        deps.audio.playUiClick();
      },
      onRotateAvatar: (deltaYaw) => {
        deps.player.rotateShowcaseAvatar(deltaYaw);
        deps.audio.playUiClick();
      },
      onSelectOrBuyWeapon: (weaponId) => this.handleSelectOrBuyWeapon(weaponId),
      onBuyWeaponAmmo: (weaponId) => this.handleBuyWeaponAmmo(weaponId),
      onBuyShopItem: (shopId, item) => this.handleBuyShopItem(shopId, item),
      onTvPrev: () => {
        const tv = this.getActiveTv();
        if (!tv) return null;
        deps.audio.playUiClick();
        return tv.prevSegment();
      },
      onTvNext: () => {
        const tv = this.getActiveTv();
        if (!tv) return null;
        deps.audio.playUiClick();
        return tv.nextSegment();
      },
      onClose: () => this.closeVrMenu(),
    });
  }

  public attachVr(vr: VrSystem): void {
    this.vr = vr;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public hasStarted(): boolean {
    return this.started;
  }

  public getSafeSpaceMode(): SafeSpaceMode {
    return this.safeSpaceUi.getMode();
  }

  public isDevPanelOpen(): boolean {
    return this.devPanel.isOpen();
  }

  public isSafeSpaceOpen(): boolean {
    return this.safeSpaceUi.isOpen();
  }

  public isVrMenuOpen(inVr: boolean): boolean {
    return inVr && this.vrMenu.isOpen();
  }

  public getVrMenuMode(): VrMenuMode {
    return this.vrMenu.getMode();
  }

  public refreshProfiles(): void {
    this.hud.renderProfiles(
      this.deps.session.getAllProfiles(),
      this.deps.session.getActiveSlotId()
    );
  }

  public showToast(msg: string): void {
    this.safeSpaceUi.showToast(msg);
    this.vr?.showToast(msg);
  }

  public triggerTimeJumpFlash(): void {
    this.hud.triggerTimeJumpFlash();
  }

  public playOutcomeSound(sound: TransactionOutcome['sound']): void {
    if (sound === 'cash') this.deps.audio.playCashRegister();
    else if (sound === 'save') this.deps.audio.playSaveChime();
    else if (sound === 'empty') this.deps.audio.playEmptyClick();
    else this.deps.audio.playUiClick();
  }

  public requestPlay(): void {
    this.devPanel.setOpen(false);
    this.deps.audio.initOnGesture();
    this.started = true;
    this.paused = false;
    if (document.pointerLockElement !== this.deps.canvas) {
      this.deps.canvas.requestPointerLock();
    }
  }

  public handlePointerLockChange(locked: boolean): void {
    if (!locked) {
      this.paused = true;
      if (this.started) {
        this.deps.persistCurrentPlayer(false);
        this.refreshProfiles();
      }
    } else {
      this.paused = false;
    }
  }

  public closeDevPanel(resumeGame: boolean): void {
    this.devPanel.setOpen(false);
    if (resumeGame && this.started) {
      this.requestPlay();
    }
  }

  private stopTvAudio(): void {
    this.deps.world.safeSpace?.tv.setWatching(false);
    this.deps.world.cliffVilla?.tv.setWatching(false);
    this.deps.audio.setExternalSpeechDucked(false);
  }

  private getActiveTv(): NewsTvController | null {
    return this.activeTvOverride ?? this.deps.world.safeSpace?.tv ?? null;
  }

  public toggleDevPanel(): void {
    if (this.devPanel.isOpen()) {
      this.closeDevPanel(true);
    } else {
      this.stopTvAudio();
      this.devPanel.setOpen(true);
      this.paused = true;
      this.deps.clearHeldInputs();
      if (document.pointerLockElement === this.deps.canvas) {
        document.exitPointerLock();
      }
    }
  }

  public exitSafeSpaceMode(resumeGame: boolean): void {
    if (!this.safeSpaceUi.isOpen()) return;
    this.safeSpaceUi.close();
    this.deps.player.restoreFromShowcase();
    this.stopTvAudio();
    this.getActiveTv()?.setAutoCycle(true);
    this.activeTvOverride = null;
    if (resumeGame && this.started) {
      this.requestPlay();
    }
  }

  public closeVrMenu(): void {
    if (!this.vrMenu.isOpen()) return;
    this.vrMenu.close();
    this.deps.player.restoreFromShowcase();
    this.stopTvAudio();
    this.getActiveTv()?.setAutoCycle(true);
    this.activeTvOverride = null;
    this.deps.audio.playUiClick();
  }

  public handleTvStep(delta: number): void {
    const tv = this.getActiveTv();
    if (!tv) return;
    const seg = delta < 0 ? tv.prevSegment() : tv.nextSegment();
    this.safeSpaceUi.updateTvSegment(seg);
    this.deps.audio.playUiClick();
  }

  private wardrobeOverridePreset: SafeSpaceCameraPreset | null = null;
  private weaponsOverridePreset: SafeSpaceCameraPreset | null = null;
  private tvOverridePreset: SafeSpaceCameraPreset | null = null;
  private activeTvOverride: NewsTvController | null = null;

  public openWardrobe(
    customPreset?: SafeSpaceCameraPreset,
    locationLabel = 'Zimmer 301'
  ): void {
    const safeSpace = this.deps.world.safeSpace;
    const preset = customPreset ?? safeSpace?.wardrobePreset;
    if (!preset) return;
    this.wardrobeOverridePreset = customPreset ?? null;
    this.stopTvAudio();
    if (this.vr?.isPresenting()) {
      if (preset.playerPos && preset.playerYaw !== undefined) {
        this.deps.player.setShowcasePose(preset.playerPos, preset.playerYaw);
      }
      this.vrMenu.openWardrobe(
        this.deps.player.avatar.getAppearance().presetId,
        this.vr.getHeadWorldPosition(this.vrHeadPosTmp),
        this.vr.getHeadWorldYaw()
      );
      this.deps.audio.playUiClick();
      return;
    }
    this.enterDesktopSafeSpaceUi();
    if (preset.playerPos && preset.playerYaw !== undefined) {
      this.deps.player.setShowcasePose(preset.playerPos, preset.playerYaw);
    }
    this.safeSpaceUi.openWardrobe(this.deps.player.avatar.getAppearance(), locationLabel);
    this.deps.audio.playUiClick();
  }

  public openWeapons(
    customPreset?: SafeSpaceCameraPreset,
    locationLabel = 'Zimmer 301'
  ): void {
    const safeSpace = this.deps.world.safeSpace;
    const preset = customPreset ?? safeSpace?.weaponsPreset;
    if (!preset) return;
    this.weaponsOverridePreset = customPreset ?? null;
    this.stopTvAudio();
    const snapshot = this.deps.session.getEconomySnapshot(this.deps.player.avatar.getWeaponId());
    if (this.vr?.isPresenting()) {
      this.vrMenu.openWeapons(
        snapshot,
        this.vr.getHeadWorldPosition(this.vrHeadPosTmp),
        this.vr.getHeadWorldYaw()
      );
      this.deps.audio.playUiClick();
      return;
    }
    this.enterDesktopSafeSpaceUi();
    if (preset.playerPos && preset.playerYaw !== undefined) {
      this.deps.player.setShowcasePose(preset.playerPos, preset.playerYaw);
    }
    this.safeSpaceUi.openWeapons(snapshot, locationLabel);
    this.deps.audio.playUiClick();
  }

  public openTv(customCtx?: {
      preset?: SafeSpaceCameraPreset;
      tv?: NewsTvController;
    }): void {
    const tv = customCtx?.tv ?? this.deps.world.safeSpace?.tv;
    if (!tv) return;
    this.activeTvOverride = customCtx?.tv ?? null;
    this.tvOverridePreset = customCtx?.preset ?? null;
    this.deps.audio.initOnGesture();
    this.deps.audio.setExternalSpeechDucked(true);
    tv.setAutoCycle(true);
    tv.setWatching(true);
    if (this.vr?.isPresenting()) {
      this.vrMenu.openTv(
        tv.getCurrentSegment(),
        this.vr.getHeadWorldPosition(this.vrHeadPosTmp),
        this.vr.getHeadWorldYaw()
      );
      this.deps.audio.playUiClick();
      return;
    }
    this.enterDesktopSafeSpaceUi();
    this.safeSpaceUi.openTv(tv.getCurrentSegment());
    this.deps.audio.playUiClick();
  }

  public openShop(shopId: ShopId): void {
    this.stopTvAudio();
    const snapshot = this.deps.session.getEconomySnapshot(this.deps.player.avatar.getWeaponId());
    if (this.vr?.isPresenting()) {
      this.vrMenu.openShop(
        shopId,
        snapshot,
        this.vr.getHeadWorldPosition(this.vrHeadPosTmp),
        this.vr.getHeadWorldYaw()
      );
      this.deps.audio.playUiClick();
      return;
    }
    this.enterDesktopSafeSpaceUi();
    this.safeSpaceUi.openShop(shopId, snapshot);
    this.deps.audio.playUiClick();
  }

  public onVrSessionStart(): void {
    this.devPanel.setOpen(false);
    this.stopTvAudio();
    if (this.safeSpaceUi.isOpen()) {
      this.safeSpaceUi.close();
      this.deps.player.restoreFromShowcase();
    }
    this.vrMenu.close();
    this.deps.audio.initOnGesture();
    this.started = true;
    this.paused = false;
    this.deps.clearHeldInputs();
  }

  public onVrSessionEnd(): void {
    this.stopTvAudio();
    this.vrMenu.close();
    this.deps.player.restoreFromShowcase();
    this.paused = true;
    this.deps.clearHeldInputs();
    if (this.started) {
      this.deps.persistCurrentPlayer(false);
      this.refreshProfiles();
    }
  }

  public updatePausedShowcaseCamera(dt: number, camera: THREE.PerspectiveCamera): void {
    const ssMode = this.safeSpaceUi.getMode();
    const safeSpace = this.deps.world.safeSpace;
    if (ssMode === 'none' || ssMode === 'shop') return;

    const preset =
      ssMode === 'wardrobe'
          ? (this.wardrobeOverridePreset ?? safeSpace?.wardrobePreset)
          : ssMode === 'weapons'
          ?(this.weaponsOverridePreset ?? safeSpace?.weaponsPreset)
          : (this.tvOverridePreset ?? safeSpace?.tvPreset);
    if (!preset) return;
    camera.position.lerp(preset.cameraPos, Math.min(1, dt * 8));
    camera.lookAt(preset.cameraLookAt);
    this.deps.player.avatar.update(dt, 0, true);
    if (ssMode === 'tv') {
      const tv = this.getActiveTv();
      if (tv) this.safeSpaceUi.updateTvSegment(tv.getCurrentSegment());
    }
  }

  public updateVrMenuFrame(dt: number): void {
        const activeTv = this.getActiveTv();
        if (this.vrMenu.getMode() === 'tv' && activeTv) {
          this.vrMenu.updateTvSegment(activeTv.getCurrentSegment());
          if (!activeTv.isWatching()) {
            this.deps.audio.setExternalSpeechDucked(false);
          }
        } else if (this.vrMenu.getMode() === 'wardrobe') {
          this.deps.player.avatar.update(dt, 0, true);
        }
      }

  public updateDesktopHud(
        state: Omit<HudState, 'visible' | 'paused' | 'hasStarted' | 'devPanelOpen' | 'safeSpaceUiOpen'>,
        focusPos: THREE.Vector3,
        camera: THREE.PerspectiveCamera,
        perf?: PerfSnapshot | null
      ): void {
    this.hud.update({
      visible: this.started,
      paused: this.paused,
      hasStarted: this.started,
      devPanelOpen: this.devPanel.isOpen(),
      safeSpaceUiOpen: this.safeSpaceUi.isOpen(),
      ...state,
    });
    this.devPanel.update(focusPos, camera, this.deps.world, this.started, this.paused, perf);
  }

  private enterDesktopSafeSpaceUi(): void {
    this.devPanel.setOpen(false);
    this.paused = true;
    this.deps.clearHeldInputs();
    if (document.pointerLockElement === this.deps.canvas) {
      document.exitPointerLock();
    }
  }

  private handleSelectOrBuyWeapon(weaponId: WeaponId): EconomySnapshot | null {
    const res = this.deps.session.selectOrBuyWeapon(weaponId, (id) =>
      this.deps.player.avatar.setWeapon(id)
    );
    this.playOutcomeSound(res.sound);
    if (res.ok) this.deps.persistCurrentPlayer(false);
    if (res.toast) this.showToast(res.toast);
    return res.snapshot;
  }

  private handleBuyWeaponAmmo(weaponId: WeaponId): EconomySnapshot | null {
    const res = this.deps.session.buyWeaponAmmo(
      weaponId,
      this.deps.player.avatar.getWeaponId()
    );
    if (!res) return null;
    this.playOutcomeSound(res.sound);
    if (res.ok) this.deps.persistCurrentPlayer(false);
    if (res.toast) this.showToast(res.toast);
    return res.snapshot;
  }

  private handleBuyShopItem(shopId: ShopId, item: ShopItemDef): EconomySnapshot | null {
    const res = this.deps.session.buyShopItem(
      item,
      this.deps.player.avatar.getWeaponId(),
      (id) => this.deps.player.avatar.setWeapon(id)
    );
    if (!res) return null;
    this.playOutcomeSound(res.sound);
    if (shopId === 'supermarket') {
      this.deps.worldVoices?.triggerCheckoutVoice(res.ok ? 'paid' : 'no_money');
    }
    if (res.ok) {
      if (shopId === 'videostore') {
        const rentedVhs = extractRentedVhsIds(this.deps.session.inventory);
        this.deps.world.safeSpace?.tv.setRentedVhsIds(rentedVhs);
        this.deps.world.cliffVilla?.tv.setRentedVhsIds(rentedVhs);
      }
      this.deps.persistCurrentPlayer(false);
    }
    if (res.fireBurp) {
      this.exitSafeSpaceMode(true);
      this.vrMenu.close();
      this.deps.player.avatar.triggerFireBurp();
      this.deps.fireBurp.trigger();
      this.deps.audio.playFireBurp();
    }
    if (res.toast) this.showToast(res.toast);
    return res.snapshot;
  }

  private teleportToAuditFinding(finding: AuditFinding): void {
    const [nx, ny, nz] = finding.normal;
    const horizLen = Math.hypot(nx, nz);
    const dirX = horizLen > 0.2 ? nx / horizLen : 0;
    const dirZ = horizLen > 0.2 ? nz / horizLen : 1;
    const viewDist = 2.2;
    const tx = finding.x + dirX * viewDist;
    const tz = finding.z + dirZ * viewDist;
    const ty = ny < -0.5 ? Math.max(0.18, finding.y - 2.2) : Math.max(0.18, finding.y - 0.8);
    const yaw = Math.atan2(tx - finding.x, tz - finding.z);

    this.deps.player.teleport(tx, ty, tz, yaw);
    this.deps.camera.position.set(tx, ty + 1.45, tz);
    this.deps.camera.lookAt(this.auditFocusTmp.set(finding.x, finding.y, finding.z));
    this.deps.audio.playUiClick();
  }

  public dispose(): void {
    delete (window as unknown as { __auditWorldGeometry?: () => GeometryAuditReport })
      .__auditWorldGeometry;
    this.auditMarkers.dispose();
    this.stopTvAudio();
    this.deps.world.safeSpace?.tv.dispose();
    this.deps.world.cliffVilla?.tv.dispose();
    this.hud.dispose();
    this.devPanel.dispose();
    this.safeSpaceUi.dispose();
  }
}
