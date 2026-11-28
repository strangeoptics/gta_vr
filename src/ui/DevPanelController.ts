import * as THREE from 'three';
import {
  formatAuditReportMarkdown,
  type AuditFinding,
  type GeometryAuditReport,
} from '../engine/GeometryAuditor';
import type { PerfSnapshot } from '../engine/PerfMonitor';
import { readStoredBool, writeStoredBool } from '../engine/storageUtils';
import type { World } from '../types';
import type { TimeOfDayPreset, WeatherMode } from '../world/AtmosphereWeatherSystem';
import type { DefenseSiteId, ZombieDevStatus, ZombiePhaseMode } from '../zombie/ZombieTypes';
import { isInsideBlock } from '../world/CityLayout';
import { getDetailLodStats } from '../world/kit/BuildKit';
import { getNpcLodStats } from '../world/kit/CharacterFactory';
import { getRequiredElement } from './domUtils';

const STORAGE_KEY_PERF = 'palmcity86.dev.showPerfHud';
const STORAGE_KEY_COORDS = 'palmcity86.dev.showWorldCoords';
const STORAGE_KEY_TARGET = 'palmcity86.dev.showTargetPoint';
const MAX_TARGET_DISTANCE = 180;

interface HeadingInfo {
  shortLabel: string;
  fullLabel: string;
  degrees: number;
}

const COMPASS_SECTORS: ReadonlyArray<{ shortLabel: string; fullLabel: string }> = [
  { shortLabel: 'N (-Z)', fullLabel: 'Norden (-Z)' },
  { shortLabel: 'NO (+X/-Z)', fullLabel: 'Nordosten (+X/-Z)' },
  { shortLabel: 'O (+X)', fullLabel: 'Osten (+X)' },
  { shortLabel: 'SO (+X/+Z)', fullLabel: 'Südosten (+X/+Z)' },
  { shortLabel: 'S (+Z)', fullLabel: 'Süden (+Z)' },
  { shortLabel: 'SW (-X/+Z)', fullLabel: 'Südwesten (-X/+Z)' },
  { shortLabel: 'W (-X)', fullLabel: 'Westen (-X)' },
  { shortLabel: 'NW (-X/-Z)', fullLabel: 'Nordwesten (-X/-Z)' },
];

function getHeadingInfo(dirX: number, dirZ: number): HeadingInfo {
  const rad = Math.atan2(dirX, -dirZ);
  const degrees = Math.round(((rad * 180) / Math.PI + 360) % 360) % 360;
  const sectorIdx = Math.round(degrees / 45) % 8;
  const sector = COMPASS_SECTORS[sectorIdx];
  return {
    shortLabel: `${sector.shortLabel} · ${degrees}°`,
    fullLabel: `${sector.fullLabel} · ${degrees}°`,
    degrees,
  };
}

function formatLocation(world: World, x: number, y: number, z: number): string {
  const zone = world.getZoneName(x, y, z);
  const block = isInsideBlock(x, z);
  if (!block) {
    return zone;
  }
  const blockTag =
    block.col === 0 && block.row === 0
      ? 'Block NW'
      : block.col === 1 && block.row === 0
        ? 'Block NE'
        : block.col === 0 && block.row === 1
          ? 'Block SW'
          : 'Block SE';
  return `${zone} (${blockTag}: ${block.name})`;
}

export interface DevPanelCallbacks {
  onCloseRequest: () => void;
  getMoney: () => number;
  onSetMoney: (amount: number) => void;
  onGrantDevArsenal: () => void;
  onRunGeometryAudit: (showMarkers: boolean) => GeometryAuditReport;
  onToggleAuditMarkers: (visible: boolean) => void;
  onTeleportToFinding: (finding: AuditFinding) => void;
  getVrQualityLabel: () => string;
  onCycleVrQuality: () => string;
  onSetTimeOfDayPreset?: (preset: TimeOfDayPreset) => void;
  onSetWeatherMode?: (mode: WeatherMode) => void;
  onTriggerLightning?: () => void;
  getZombieStatus?: () => ZombieDevStatus;
  onToggleZombieMode?: (enabled: boolean) => void;
  onSetZombiePhaseMode?: (mode: ZombiePhaseMode) => void;
  onStartZombieDefense?: (siteId: DefenseSiteId) => void;
  onStopZombieDefense?: () => void;
}

/**
 * Dirty-checked Dev-Panel (Alt + D) and live World Coordinates HUD.
 * Helps pinpoint exact X/Y/Z coordinates, compass direction, zone/block,
 * looked-at target point, and developer economy overrides.
 */
export class DevPanelController {
  private readonly panelEl: HTMLElement;
  private readonly closeBtnEl: HTMLButtonElement;
  private readonly togglePerfEl: HTMLInputElement;
  private readonly toggleCoordsEl: HTMLInputElement;
  private readonly toggleTargetEl: HTMLInputElement;
  private readonly moneyInputEl: HTMLInputElement;
  private readonly moneyApplyBtnEl: HTMLButtonElement;
  private readonly moneyZeroBtnEl: HTMLButtonElement;
  private readonly moneyPlus500BtnEl: HTMLButtonElement;
  private readonly moneyPlus5000BtnEl: HTMLButtonElement;
  private readonly grantArsenalBtnEl: HTMLButtonElement;
  private readonly panelPosEl: HTMLElement;
  private readonly panelTargetEl: HTMLElement;
  private readonly panelHeadingEl: HTMLElement;
  private readonly panelLocationEl: HTMLElement;
  private readonly panelWeatherEl: HTMLElement;
  private readonly toggleZombieEl: HTMLInputElement;
  private readonly panelZombieEl: HTMLElement;
  private readonly getZombieStatus?: () => ZombieDevStatus;
  private readonly panelPerfEl: HTMLElement;
  private readonly panelCullingEl: HTMLElement;
  private readonly panelDetailLodEl: HTMLElement;
  private readonly panelNpcLodEl: HTMLElement;
  private readonly panelVrScaleEl: HTMLElement;
  private readonly vrQualityBtnEl: HTMLButtonElement;
  private readonly copyPosBtnEl: HTMLButtonElement;
  private readonly copyTargetBtnEl: HTMLButtonElement;
  private readonly copyStatusEl: HTMLElement;
  private readonly auditRunBtnEl: HTMLButtonElement;
  private readonly auditCopyBtnEl: HTMLButtonElement;
  private readonly toggleAuditMarkersEl: HTMLInputElement;
  private readonly auditSummaryEl: HTMLElement;
  private readonly auditListEl: HTMLElement;
  private readonly getMoney: () => number;
  private readonly onSetMoney: (amount: number) => void;
  private readonly onTeleportToFinding: (finding: AuditFinding) => void;
  private readonly getVrQualityLabel: () => string;
  private latestAuditReport: GeometryAuditReport | null = null;

  private readonly coordsHudEl: HTMLElement;
  private readonly hudPerfRowEl: HTMLElement;
  private readonly hudPerfEl: HTMLElement;
  private readonly hudPosRowEl: HTMLElement;
  private readonly hudPosEl: HTMLElement;
  private readonly hudTargetRowEl: HTMLElement;
  private readonly hudTargetEl: HTMLElement;
  private readonly hudMetaRowEl: HTMLElement;
  private readonly hudHeadingEl: HTMLElement;
  private readonly hudLocationEl: HTMLElement;
  private readonly crosshairEl: HTMLElement;

  private open = false;
  private showPerfHud: boolean;
  private showWorldCoords: boolean;
  private showTargetPoint: boolean;
  private copyStatusTimer: number | null = null;
  private readonly abortController = new AbortController();

  // Scratch objects (zero allocations per frame)
  private readonly lookDir = new THREE.Vector3();
  private readonly rayEnd = new THREE.Vector3();
  private readonly targetPoint = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly meshBuffer: THREE.Object3D[] = [];
  private hasTargetHit = false;

  // Latest formatted state for clipboard copy & dirty-checking
  private lastHudVisible = false;
  private lastPerfRowVisible = false;
  private lastPosRowVisible = true;
  private lastMetaRowVisible = true;
  private lastCrosshairVisible = false;
  private lastTargetRowVisible = false;
  private lastHudPerf = '';
  private lastHudPos = '';
  private lastHudTarget = '';
  private lastHudHeading = '';
  private lastHudLocation = '';
  private lastPanelPos = '';
  private lastPanelTarget = '';
  private lastPanelHeading = '';
  private lastPanelLocation = '';
  private lastPanelWeather = '';
  private lastPanelZombie = '';
  private lastPanelPerf = '';
  private lastPanelCulling = '';
  private lastPanelDetailLod = '';
  private lastPanelNpcLod = '';
  private lastPanelVrScale = '';
  private lastCopyTargetDisabled = true;

  private latestPosText = '';
  private latestTargetText = '';
  private latestHeadingFull = '';
  private latestLocation = '';
  private latestTargetZone = '';

  constructor(callbacks: DevPanelCallbacks) {
    this.getMoney = callbacks.getMoney;
    this.onSetMoney = callbacks.onSetMoney;
    this.onTeleportToFinding = callbacks.onTeleportToFinding;
    this.getVrQualityLabel = callbacks.getVrQualityLabel;
    this.getZombieStatus = callbacks.getZombieStatus;

    this.panelEl = this.getEl('dev-panel');
    this.closeBtnEl = this.getEl('dev-panel-close') as HTMLButtonElement;
    this.togglePerfEl = this.getEl('dev-toggle-perf') as HTMLInputElement;
    this.toggleCoordsEl = this.getEl('dev-toggle-coords') as HTMLInputElement;
    this.toggleTargetEl = this.getEl('dev-toggle-target') as HTMLInputElement;
    this.vrQualityBtnEl = this.getEl('dev-vr-quality-btn') as HTMLButtonElement;
    this.moneyInputEl = this.getEl('dev-money-input') as HTMLInputElement;
    this.moneyApplyBtnEl = this.getEl('dev-money-apply') as HTMLButtonElement;
    this.moneyZeroBtnEl = this.getEl('dev-money-zero') as HTMLButtonElement;
    this.moneyPlus500BtnEl = this.getEl('dev-money-plus500') as HTMLButtonElement;
    this.moneyPlus5000BtnEl = this.getEl('dev-money-plus5000') as HTMLButtonElement;
    this.grantArsenalBtnEl = this.getEl('dev-grant-arsenal') as HTMLButtonElement;
    this.panelPosEl = this.getEl('dev-panel-pos');
    this.panelTargetEl = this.getEl('dev-panel-target');
    this.panelHeadingEl = this.getEl('dev-panel-heading');
    this.panelLocationEl = this.getEl('dev-panel-location');
    this.panelWeatherEl = this.getEl('dev-panel-weather');
    this.toggleZombieEl = this.getEl('dev-toggle-zombie') as HTMLInputElement;
    this.panelZombieEl = this.getEl('dev-panel-zombie');
    this.panelPerfEl = this.getEl('dev-panel-perf');
    this.panelCullingEl = this.getEl('dev-panel-culling');
    this.panelDetailLodEl = this.getEl('dev-panel-detaillod');
    this.panelNpcLodEl = this.getEl('dev-panel-npclod');
    this.panelVrScaleEl = this.getEl('dev-panel-vrscale');
    this.copyPosBtnEl = this.getEl('dev-copy-pos') as HTMLButtonElement;
    this.copyTargetBtnEl = this.getEl('dev-copy-target') as HTMLButtonElement;
    this.copyStatusEl = this.getEl('dev-copy-status');
    this.auditRunBtnEl = this.getEl('dev-audit-run') as HTMLButtonElement;
    this.auditCopyBtnEl = this.getEl('dev-audit-copy') as HTMLButtonElement;
    this.toggleAuditMarkersEl = this.getEl('dev-toggle-audit-markers') as HTMLInputElement;
    this.auditSummaryEl = this.getEl('dev-audit-summary');
    this.auditListEl = this.getEl('dev-audit-list');

    this.coordsHudEl = this.getEl('dev-coords-hud');
    this.hudPerfRowEl = this.getEl('dev-hud-perf-row');
    this.hudPerfEl = this.getEl('dev-hud-perf');
    this.hudPosRowEl = this.getEl('dev-hud-pos-row');
    this.hudPosEl = this.getEl('dev-hud-pos');
    this.hudTargetRowEl = this.getEl('dev-hud-target-row');
    this.hudTargetEl = this.getEl('dev-hud-target');
    this.hudMetaRowEl = this.getEl('dev-hud-meta-row');
    this.hudHeadingEl = this.getEl('dev-hud-heading');
    this.hudLocationEl = this.getEl('dev-hud-location');
    this.crosshairEl = this.getEl('dev-crosshair');

    this.showPerfHud = readStoredBool(STORAGE_KEY_PERF, false);
    this.showWorldCoords = readStoredBool(STORAGE_KEY_COORDS, false);
    this.showTargetPoint = readStoredBool(STORAGE_KEY_TARGET, true);

    this.togglePerfEl.checked = this.showPerfHud;
    this.toggleCoordsEl.checked = this.showWorldCoords;
    this.toggleTargetEl.checked = this.showTargetPoint;
    this.copyTargetBtnEl.disabled = true;

    const { signal } = this.abortController;

    this.closeBtnEl.addEventListener(
      'click',
      () => {
        callbacks.onCloseRequest();
      },
      { signal }
    );

    const bindTimeBtn = (id: string, preset: TimeOfDayPreset): void => {
      this.getEl(id).addEventListener(
        'click',
        () => callbacks.onSetTimeOfDayPreset?.(preset),
        { signal }
      );
    };
    bindTimeBtn('dev-time-auto', 'auto');
    bindTimeBtn('dev-time-afternoon', 'afternoon');
    bindTimeBtn('dev-time-golden', 'golden');
    bindTimeBtn('dev-time-night', 'night');

    const bindWeatherBtn = (id: string, mode: WeatherMode): void => {
      this.getEl(id).addEventListener(
        'click',
        () => callbacks.onSetWeatherMode?.(mode),
        { signal }
      );
    };
    bindWeatherBtn('dev-weather-auto', 'auto');
    bindWeatherBtn('dev-weather-clear', 'clear');
    bindWeatherBtn('dev-weather-rain', 'rain');
    bindWeatherBtn('dev-weather-storm', 'storm');

    this.getEl('dev-weather-lightning').addEventListener(
      'click',
      () => callbacks.onTriggerLightning?.(),
      { signal }
    );

    this.toggleZombieEl.addEventListener(
      'change',
      () => {
        callbacks.onToggleZombieMode?.(this.toggleZombieEl.checked);
        this.showStatusMessage(
          this.toggleZombieEl.checked
            ? '☣️ Zombie-Ausbruch aktiviert!'
            : '✓ Zombie-Modus deaktiviert & zurückgesetzt.'
        );
      },
      { signal }
    );

    const bindZombiePhase = (id: string, mode: ZombiePhaseMode): void => {
      this.getEl(id).addEventListener(
        'click',
        () => {
          callbacks.onSetZombiePhaseMode?.(mode);
          this.showStatusMessage(
            mode === 'auto' ? '☣️ Zombie-Phasen: Automatisch' : `☣️ Zombie-Phase ${mode} erzwungen.`
          );
        },
        { signal }
      );
    };
    bindZombiePhase('dev-zombie-phase-auto', 'auto');
    bindZombiePhase('dev-zombie-phase-1', 1);
    bindZombiePhase('dev-zombie-phase-2', 2);
    bindZombiePhase('dev-zombie-phase-3', 3);
    bindZombiePhase('dev-zombie-phase-4', 4);

    const bindDefenseBtn = (id: string, siteId: DefenseSiteId, label: string): void => {
      this.getEl(id).addEventListener(
        'click',
        () => {
          this.toggleZombieEl.checked = true;
          callbacks.onStartZombieDefense?.(siteId);
          this.showStatusMessage(`🛡️ Koop-Verteidigung gestartet: ${label}`);
        },
        { signal }
      );
    };
    bindDefenseBtn('dev-zombie-def-hedera', 'hedera', 'Hotel Hedera');
    bindDefenseBtn('dev-zombie-def-bazooka', 'bazooka', 'Bazooka Imbiss');
    bindDefenseBtn('dev-zombie-def-parking', 'parking', 'Sunset Parkhaus');

    this.getEl('dev-zombie-def-stop').addEventListener(
      'click',
      () => {
        callbacks.onStopZombieDefense?.();
        this.showStatusMessage('🛡️ Koop-Verteidigung gestoppt.');
      },
      { signal }
    );

    this.togglePerfEl.addEventListener(
      'change',
      () => {
        this.showPerfHud = this.togglePerfEl.checked;
        writeStoredBool(STORAGE_KEY_PERF, this.showPerfHud);
      },
      { signal }
    );

    this.toggleCoordsEl.addEventListener(
      'change',
      () => {
        this.showWorldCoords = this.toggleCoordsEl.checked;
        writeStoredBool(STORAGE_KEY_COORDS, this.showWorldCoords);
      },
      { signal }
    );

    this.toggleTargetEl.addEventListener(
      'change',
      () => {
        this.showTargetPoint = this.toggleTargetEl.checked;
        writeStoredBool(STORAGE_KEY_TARGET, this.showTargetPoint);
      },
      { signal }
    );

    this.vrQualityBtnEl.addEventListener(
      'click',
      () => {
        const nextLabel = callbacks.onCycleVrQuality();
        this.panelVrScaleEl.textContent = nextLabel;
        this.lastPanelVrScale = nextLabel;
        this.showStatusMessage(`VR-Grafikmodus: ${nextLabel}`);
      },
      { signal }
    );

    const applyMoneyFromInput = (): void => {
      const parsed = Math.floor(Number(this.moneyInputEl.value));
      if (!Number.isFinite(parsed)) return;
      const clamped = Math.max(0, Math.min(9_999_999, parsed));
      this.moneyInputEl.value = String(clamped);
      this.onSetMoney(clamped);
      this.showStatusMessage(`Bargeld auf $${clamped.toLocaleString('de-DE')} gesetzt.`);
    };

    this.moneyApplyBtnEl.addEventListener('click', applyMoneyFromInput, { signal });
    this.moneyInputEl.addEventListener(
      'keydown',
      (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          applyMoneyFromInput();
        }
      },
      { signal }
    );

    this.moneyZeroBtnEl.addEventListener(
      'click',
      () => {
        this.moneyInputEl.value = '0';
        this.onSetMoney(0);
        this.showStatusMessage('Bargeld auf $0 gesetzt.');
      },
      { signal }
    );

    this.moneyPlus500BtnEl.addEventListener(
      'click',
      () => {
        const next = Math.min(9_999_999, Math.max(0, Math.floor(this.getMoney()) + 500));
        this.moneyInputEl.value = String(next);
        this.onSetMoney(next);
        this.showStatusMessage(`+$500 hinzugefügt (neu: $${next.toLocaleString('de-DE')}).`);
      },
      { signal }
    );

    this.grantArsenalBtnEl.addEventListener(
      'click',
      () => {
        callbacks.onGrantDevArsenal();
        const curMoney = Math.max(0, Math.floor(this.getMoney()));
        this.moneyInputEl.value = String(curMoney);
        this.showStatusMessage('Alle Waffen, volle Munition & min. $50.000 freigeschaltet.');
      },
      { signal }
    );

    this.moneyPlus5000BtnEl.addEventListener(
      'click',
      () => {
        const next = Math.min(9_999_999, Math.max(0, Math.floor(this.getMoney()) + 5000));
        this.moneyInputEl.value = String(next);
        this.onSetMoney(next);
        this.showStatusMessage(`+$5.000 hinzugefügt (neu: $${next.toLocaleString('de-DE')}).`);
      },
      { signal }
    );

    this.copyPosBtnEl.addEventListener(
      'click',
      () => {
        const snippet = `Position: (${this.latestPosText}), Richtung: ${this.latestHeadingFull}, Zone: ${this.latestLocation}`;
        this.copyToClipboard(snippet, 'Position in Zwischenablage kopiert.');
      },
      { signal }
    );

    this.copyTargetBtnEl.addEventListener(
      'click',
      () => {
        if (!this.hasTargetHit) return;
        const snippet = `Zielpunkt: (${this.latestTargetText}), Zone: ${this.latestTargetZone}`;
        this.copyToClipboard(snippet, 'Blickpunkt in Zwischenablage kopiert.');
      },
      { signal }
    );

    this.auditRunBtnEl.addEventListener(
      'click',
      () => {
        const report = callbacks.onRunGeometryAudit(this.toggleAuditMarkersEl.checked);
        this.latestAuditReport = report;
        this.auditCopyBtnEl.disabled = false;
        this.renderAuditReport(report);
        this.showStatusMessage(
          `Audit fertig: ${report.findings.length} Findings (${report.durationMs} ms) — siehe Konsole.`
        );
      },
      { signal }
    );

    this.auditCopyBtnEl.addEventListener(
      'click',
      () => {
        if (!this.latestAuditReport) return;
        const md = formatAuditReportMarkdown(this.latestAuditReport);
        this.copyToClipboard(md, 'Geometrie-Bericht als Markdown kopiert.');
      },
      { signal }
    );

    this.toggleAuditMarkersEl.addEventListener(
      'change',
      () => {
        callbacks.onToggleAuditMarkers(this.toggleAuditMarkersEl.checked);
      },
      { signal }
    );
  }

  private renderAuditReport(report: GeometryAuditReport): void {
    this.auditSummaryEl.textContent = `${report.findings.length} Treffer · ${report.criticalCount} Kritisch · ${report.warningCount} Warnungen (${report.durationMs} ms)`;
    this.auditSummaryEl.classList.remove('hidden');

    this.auditListEl.replaceChildren();
    if (report.findings.length === 0) {
      this.auditListEl.classList.add('hidden');
      return;
    }

    const limit = Math.min(report.findings.length, 60);
    for (let i = 0; i < limit; i++) {
      const f = report.findings[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dev-audit-item';
      btn.title = 'Klicken zum Hinfliegen / Fokussieren';

      const top = document.createElement('div');
      top.className = 'dev-audit-item-top';
      const badge = document.createElement('span');
      badge.className = `dev-audit-badge ${f.severity === 'critical' ? 'is-critical' : 'is-warning'}`;
      badge.textContent = `${f.id} · ${f.category === 'z-fighting' ? 'Z-FIGHT' : 'SHADOW'}`;
      const stats = document.createElement('span');
      stats.textContent = `${f.overlapAreaM2.toFixed(2)} m² · ${(f.gapMeters * 1000).toFixed(1)} mm`;
      top.append(badge, stats);

      const parts = document.createElement('div');
      parts.className = 'dev-audit-item-parts';
      parts.textContent = f.partA === f.partB ? f.partA : `${f.partA} ↔ ${f.partB}`;

      const meta = document.createElement('div');
      meta.className = 'dev-audit-item-meta';
      meta.textContent = `(${f.x.toFixed(1)}, ${f.y.toFixed(2)}, ${f.z.toFixed(1)}) · ${f.zone}`;

      btn.append(top, parts, meta);
      btn.addEventListener('click', () => {
        this.onTeleportToFinding(f);
        this.showStatusMessage(`Teleportiert zu ${f.id} (${f.zone}).`);
      });
      this.auditListEl.appendChild(btn);
    }
    this.auditListEl.classList.remove('hidden');
  }

  public dispose(): void {
    this.abortController.abort();
    if (this.copyStatusTimer !== null) {
      window.clearTimeout(this.copyStatusTimer);
      this.copyStatusTimer = null;
    }
  }

  private getEl(id: string): HTMLElement {
    return getRequiredElement(id, 'Dev-Panel');
  }

  public isOpen(): boolean {
    return this.open;
  }

  public setOpen(open: boolean): void {
    if (this.open === open) return;
    this.open = open;
    this.panelEl.classList.toggle('hidden', !open);
    if (open) {
      this.moneyInputEl.value = String(Math.max(0, Math.floor(this.getMoney())));
    }
  }

  public update(
    pos: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    world: World,
    hasStarted: boolean,
    isPaused: boolean,
    perf?: PerfSnapshot | null
  ): void {
    const hudVisible = (this.showWorldCoords || this.showPerfHud) && (hasStarted || this.open);
    if (this.lastHudVisible !== hudVisible) {
      this.coordsHudEl.classList.toggle('hidden', !hudVisible);
      this.lastHudVisible = hudVisible;
    }

    const perfRowVisible = hudVisible && this.showPerfHud;
    if (this.lastPerfRowVisible !== perfRowVisible) {
      this.hudPerfRowEl.classList.toggle('hidden', !perfRowVisible);
      this.lastPerfRowVisible = perfRowVisible;
    }

    const coordsRowsVisible = hudVisible && this.showWorldCoords;
    if (this.lastPosRowVisible !== coordsRowsVisible) {
      this.hudPosRowEl.classList.toggle('hidden', !coordsRowsVisible);
      this.lastPosRowVisible = coordsRowsVisible;
    }
    if (this.lastMetaRowVisible !== coordsRowsVisible) {
      this.hudMetaRowEl.classList.toggle('hidden', !coordsRowsVisible);
      this.lastMetaRowVisible = coordsRowsVisible;
    }

    const crosshairVisible = this.showWorldCoords && this.showTargetPoint && hasStarted && !isPaused;
    if (this.lastCrosshairVisible !== crosshairVisible) {
      this.crosshairEl.classList.toggle('hidden', !crosshairVisible);
      this.lastCrosshairVisible = crosshairVisible;
    }

    const targetRowVisible = coordsRowsVisible && this.showTargetPoint;
    if (this.lastTargetRowVisible !== targetRowVisible) {
      this.hudTargetRowEl.classList.toggle('hidden', !targetRowVisible);
      this.lastTargetRowVisible = targetRowVisible;
    }

    // Skip all computation when neither the Dev-Panel nor the HUD is visible
    if (!this.open && !hudVisible) {
      return;
    }

    if (perf) {
      const triK = Math.max(1, Math.round(perf.triangles / 1000));
      if (perfRowVisible) {
        const cullPart = perf.totalZones > 0 ? ` · Culling ${perf.culledZones}/${perf.totalZones}` : '';
        const hudPerf = `${perf.fps} FPS (${perf.frameMs.toFixed(1)} ms) · ${perf.drawCalls} Calls · ${triK}k Δ${cullPart}`;
        if (this.lastHudPerf !== hudPerf) {
          this.hudPerfEl.textContent = hudPerf;
          this.lastHudPerf = hudPerf;
        }
      }
      if (this.open) {
        const panelPerf = `${perf.fps} FPS (${perf.frameMs.toFixed(1)} ms) · ${perf.drawCalls} Draw-Calls · ${triK}k Dreiecke`;
        if (this.lastPanelPerf !== panelPerf) {
          this.panelPerfEl.textContent = panelPerf;
          this.lastPanelPerf = panelPerf;
        }
        const panelCulling =
          perf.totalZones > 0
            ? `${perf.culledZones} von ${perf.totalZones} Zonen ausgeblendet`
            : 'Inaktiv';
        if (this.lastPanelCulling !== panelCulling) {
          this.panelCullingEl.textContent = panelCulling;
          this.lastPanelCulling = panelCulling;
        }
        const detailLod = getDetailLodStats();
        const panelDetailLod = `Aktiv ${detailLod.visible} · Aus ${detailLod.culled} (∑ ${detailLod.total})`;
        if (this.lastPanelDetailLod !== panelDetailLod) {
          this.panelDetailLodEl.textContent = panelDetailLod;
          this.lastPanelDetailLod = panelDetailLod;
        }
        const npcLod = getNpcLodStats();
        const panelNpcLod = `Voll ${npcLod.full} · Proxy ${npcLod.proxy} · Aus ${npcLod.culled} (∑ ${npcLod.total})`;
        if (this.lastPanelNpcLod !== panelNpcLod) {
          this.panelNpcLodEl.textContent = panelNpcLod;
          this.lastPanelNpcLod = panelNpcLod;
        }
        const vrScaleLabel = this.getVrQualityLabel();
        if (this.lastPanelVrScale !== vrScaleLabel) {
          this.panelVrScaleEl.textContent = vrScaleLabel;
          this.lastPanelVrScale = vrScaleLabel;
        }
      }
    }

    if (!this.open && !coordsRowsVisible) {
      return;
    }

    camera.getWorldDirection(this.lookDir);
    const heading = getHeadingInfo(this.lookDir.x, this.lookDir.z);
    const location = formatLocation(world, pos.x, pos.y, pos.z);

    const px = pos.x.toFixed(1);
    const py = pos.y.toFixed(2);
    const pz = pos.z.toFixed(1);

    this.latestPosText = `x: ${px}, y: ${py}, z: ${pz}`;
    this.latestHeadingFull = heading.fullLabel;
    this.latestLocation = location;

    // Raycast looked-at point when Dev-Panel is open or target readout is enabled
    if (this.open || this.showTargetPoint) {
      this.computeTargetPoint(camera, world);
    } else {
      this.hasTargetHit = false;
    }

    if (coordsRowsVisible) {
      const hudPos = `X ${px} · Y ${py} · Z ${pz}`;
      if (this.lastHudPos !== hudPos) {
        this.hudPosEl.textContent = hudPos;
        this.lastHudPos = hudPos;
      }

      if (this.lastHudHeading !== heading.shortLabel) {
        this.hudHeadingEl.textContent = heading.shortLabel;
        this.lastHudHeading = heading.shortLabel;
      }

      if (this.lastHudLocation !== location) {
        this.hudLocationEl.textContent = location;
        this.lastHudLocation = location;
      }

      if (targetRowVisible) {
        const hudTarget = this.hasTargetHit
          ? `X ${this.targetPoint.x.toFixed(1)} · Y ${this.targetPoint.y.toFixed(2)} · Z ${this.targetPoint.z.toFixed(1)}`
          : '—';
        if (this.lastHudTarget !== hudTarget) {
          this.hudTargetEl.textContent = hudTarget;
          this.lastHudTarget = hudTarget;
        }
      }
    }

    if (this.open) {
      if (this.lastPanelPos !== this.latestPosText) {
        this.panelPosEl.textContent = this.latestPosText;
        this.lastPanelPos = this.latestPosText;
      }

      const panelTarget = this.hasTargetHit ? this.latestTargetText : 'Kein Treffer';
      if (this.lastPanelTarget !== panelTarget) {
        this.panelTargetEl.textContent = panelTarget;
        this.lastPanelTarget = panelTarget;
      }

      if (this.lastPanelHeading !== heading.fullLabel) {
        this.panelHeadingEl.textContent = heading.fullLabel;
        this.lastPanelHeading = heading.fullLabel;
      }

      if (this.lastPanelLocation !== location) {
        this.panelLocationEl.textContent = location;
        this.lastPanelLocation = location;
      }

      const atmo = world.getAtmosphereSnapshot?.();
      if (atmo) {
        const weatherText = `${atmo.clockText} · ${atmo.phaseLabel} · ${atmo.weatherLabel}`;
        if (this.lastPanelWeather !== weatherText) {
          this.panelWeatherEl.textContent = weatherText;
          this.lastPanelWeather = weatherText;
        }
      }

      const zStat = this.getZombieStatus?.();
      if (zStat) {
        if (this.toggleZombieEl.checked !== zStat.enabled) {
          this.toggleZombieEl.checked = zStat.enabled;
        }
        const zText = !zStat.enabled
          ? 'Inaktiv'
          : `Ph ${zStat.phase} (${zStat.phaseMode}) · ${zStat.activeZombies} aktiv · ${zStat.kills} Kills · Lärm ${zStat.noisePct}%${
              zStat.defenseActive ? ` · 🛡️ W${zStat.defenseWave}` : ''
            }`;
        if (this.lastPanelZombie !== zText) {
          this.panelZombieEl.textContent = zText;
          this.lastPanelZombie = zText;
        }
      }

      const targetDisabled = !this.hasTargetHit;
      if (this.lastCopyTargetDisabled !== targetDisabled) {
        this.copyTargetBtnEl.disabled = targetDisabled;
        this.lastCopyTargetDisabled = targetDisabled;
      }
    }
  }

  private computeTargetPoint(camera: THREE.PerspectiveCamera, world: World): void {
    const origin = camera.position;
    this.rayEnd.copy(origin).addScaledVector(this.lookDir, MAX_TARGET_DISTANCE);

    // 1) Mesh raycast via spatial hash grid
    let bestDist = Infinity;
    this.raycaster.set(origin, this.lookDir);
    this.raycaster.near = 0.35;
    this.raycaster.far = MAX_TARGET_DISTANCE;

    const candidates = world.queryCameraMeshes(origin, this.rayEnd, this.meshBuffer);
    if (candidates.length > 0) {
      const hits = this.raycaster.intersectObjects(candidates as THREE.Object3D[], false);
      if (hits.length > 0) {
        bestDist = hits[0].distance;
        this.targetPoint.copy(hits[0].point);
      }
    }

    // 2) Analytical terrain/ground intersection if ray points downward
    if (this.lookDir.y < -0.01) {
      const maxGroundDist = Math.min(bestDist, MAX_TARGET_DISTANCE);
      let prevT = 0.5;
      for (let t = 2.0; t <= maxGroundDist; t += 2.0) {
        const rx = origin.x + this.lookDir.x * t;
        const ry = origin.y + this.lookDir.y * t;
        const rz = origin.z + this.lookDir.z * t;
        const groundY = world.getGroundHeight(rx, rz);
        if (ry <= groundY) {
          // Refine intersection via binary search
          let lo = prevT;
          let hi = t;
          for (let i = 0; i < 6; i++) {
            const mid = (lo + hi) * 0.5;
            const mx = origin.x + this.lookDir.x * mid;
            const my = origin.y + this.lookDir.y * mid;
            const mz = origin.z + this.lookDir.z * mid;
            if (my <= world.getGroundHeight(mx, mz)) {
              hi = mid;
            } else {
              lo = mid;
            }
          }
          if (hi < bestDist) {
            bestDist = hi;
            const gx = origin.x + this.lookDir.x * hi;
            const gz = origin.z + this.lookDir.z * hi;
            this.targetPoint.set(gx, world.getGroundHeight(gx, gz), gz);
          }
          break;
        }
        prevT = t;
      }
    }

    this.hasTargetHit = bestDist < Infinity;
    if (this.hasTargetHit) {
      this.latestTargetText = `x: ${this.targetPoint.x.toFixed(1)}, y: ${this.targetPoint.y.toFixed(2)}, z: ${this.targetPoint.z.toFixed(1)}`;
      this.latestTargetZone = formatLocation(
        world,
        this.targetPoint.x,
        this.targetPoint.y,
        this.targetPoint.z
      );
    }
  }

  private showStatusMessage(msg: string): void {
    this.copyStatusEl.textContent = msg;
    if (this.copyStatusTimer !== null) {
      window.clearTimeout(this.copyStatusTimer);
    }
    this.copyStatusTimer = window.setTimeout(() => {
      this.copyStatusEl.textContent = '';
      this.copyStatusTimer = null;
    }, 2200);
  }

  private copyToClipboard(text: string, successMessage: string): void {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => this.showStatusMessage(successMessage))
        .catch(() => this.showStatusMessage('Kopieren fehlgeschlagen — bitte manuell markieren.'));
    } else {
      this.showStatusMessage('Zwischenablage nicht verfügbar — bitte manuell markieren.');
    }
  }
}
