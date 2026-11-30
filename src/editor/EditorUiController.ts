import * as THREE from 'three';
import type { TransformControlsMode } from 'three/examples/jsm/controls/TransformControls.js';
import { getRequiredElement } from '../ui/domUtils';
import type { TimeOfDayPreset } from '../world/AtmosphereWeatherSystem';
import {
  getWorldOverride,
  type EditableObjectRecord,
  type WorldObjectOverride,
} from '../world/editor/EditorData';
import {
  PROP_CATALOG,
  PROP_CATEGORY_LABELS,
  type PropCategory,
} from '../world/editor/PropRegistry';

export type ObjectListFilter = 'all' | 'modified' | 'deleted';

export interface EditorUiCallbacks {
  onSelectObject(id: string): void;
  onFocusObject(id: string): void;
  onSpawnCatalogProp(type: string): void;
  onDuplicateSelected(): void;
  onSetMode(mode: TransformControlsMode): void;
  onToggleSpace(): void;
  onToggleSnap(): void;
  onSnapToGround(): void;
  onUndo(): void;
  onRedo(): void;
  onTeleport(presetId: string): void;
  onTimeOfDayChange(preset: TimeOfDayPreset): void;
  onSave(): void;
  onInspectorTransformChange(next: WorldObjectOverride): void;
  onToggleDeleteSelected(): void;
  onResetSelected(): void;
}

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

function formatNum(n: number, digits = 2): string {
  const rounded = Math.abs(n) < 1e-4 ? 0 : n;
  return rounded.toFixed(digits);
}

/**
 * Manages the Desktop World Editor DOM panels (Toolbar, Object List, Inspector, Status Bar).
 */
export class EditorUiController {
  private readonly callbacks: EditorUiCallbacks;
  private readonly btnTranslate = getRequiredElement<HTMLButtonElement>('btn-mode-translate');
  private readonly btnRotate = getRequiredElement<HTMLButtonElement>('btn-mode-rotate');
  private readonly btnScale = getRequiredElement<HTMLButtonElement>('btn-mode-scale');
  private readonly btnSpace = getRequiredElement<HTMLButtonElement>('btn-space-toggle');
  private readonly btnSnap = getRequiredElement<HTMLButtonElement>('btn-snap-toggle');
  private readonly btnGroundSnap = getRequiredElement<HTMLButtonElement>('btn-ground-snap');
  private readonly btnUndo = getRequiredElement<HTMLButtonElement>('btn-undo');
  private readonly btnRedo = getRequiredElement<HTMLButtonElement>('btn-redo');
  private readonly selectTeleport = getRequiredElement<HTMLSelectElement>('select-teleport');
  private readonly selectTime = getRequiredElement<HTMLSelectElement>('select-time');
  private readonly dirtyIndicator = getRequiredElement<HTMLSpanElement>('dirty-indicator');
  private readonly btnSave = getRequiredElement<HTMLButtonElement>('btn-save');

  private readonly tabObjects = getRequiredElement<HTMLButtonElement>('tab-world-objects');
  private readonly tabCatalog = getRequiredElement<HTMLButtonElement>('tab-prop-catalog');
  private readonly paneObjects = getRequiredElement<HTMLDivElement>('pane-objects');
  private readonly paneCatalog = getRequiredElement<HTMLDivElement>('pane-catalog');
  private readonly objCountBadge = getRequiredElement<HTMLSpanElement>('obj-count-badge');
  private readonly catalogCountBadge = getRequiredElement<HTMLSpanElement>('catalog-count-badge');
  private readonly inputSearch = getRequiredElement<HTMLInputElement>('input-search');
  private readonly inputCatalogSearch = getRequiredElement<HTMLInputElement>('input-catalog-search');
  private readonly filterButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.filter-btn')
  );
  private readonly catButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.cat-btn')
  );
  private readonly objectListEl = getRequiredElement<HTMLDivElement>('object-list');
  private readonly catalogListEl = getRequiredElement<HTMLDivElement>('catalog-list');

  private readonly loadingOverlay = getRequiredElement<HTMLDivElement>('loading-overlay');
  private readonly toastEl = getRequiredElement<HTMLDivElement>('editor-toast');
  private readonly statusCoords = getRequiredElement<HTMLSpanElement>('status-coords');
  private readonly statusZone = getRequiredElement<HTMLSpanElement>('status-zone');
  private readonly statusSpeed = getRequiredElement<HTMLSpanElement>('status-speed');

  private readonly inspectorEmpty = getRequiredElement<HTMLDivElement>('inspector-empty');
  private readonly inspectorBody = getRequiredElement<HTMLDivElement>('inspector-body');
  private readonly inspLabel = getRequiredElement<HTMLDivElement>('insp-label');
  private readonly inspId = getRequiredElement<HTMLDivElement>('insp-id');
  private readonly inspBuilder = getRequiredElement<HTMLDivElement>('insp-builder');
  private readonly inspDelta = getRequiredElement<HTMLDivElement>('insp-delta');
  private readonly inspPosX = getRequiredElement<HTMLInputElement>('insp-pos-x');
  private readonly inspPosY = getRequiredElement<HTMLInputElement>('insp-pos-y');
  private readonly inspPosZ = getRequiredElement<HTMLInputElement>('insp-pos-z');
  private readonly inspRotX = getRequiredElement<HTMLInputElement>('insp-rot-x');
  private readonly inspRotY = getRequiredElement<HTMLInputElement>('insp-rot-y');
  private readonly inspRotZ = getRequiredElement<HTMLInputElement>('insp-rot-z');
  private readonly inspScaleX = getRequiredElement<HTMLInputElement>('insp-scale-x');
  private readonly inspScaleY = getRequiredElement<HTMLInputElement>('insp-scale-y');
  private readonly inspScaleZ = getRequiredElement<HTMLInputElement>('insp-scale-z');
  private readonly btnInspFocus = getRequiredElement<HTMLButtonElement>('btn-insp-focus');
  private readonly btnInspGround = getRequiredElement<HTMLButtonElement>('btn-insp-ground');
  private readonly btnInspDuplicate = getRequiredElement<HTMLButtonElement>('btn-insp-duplicate');
  private readonly btnInspToggleDelete = getRequiredElement<HTMLButtonElement>('btn-insp-toggle-delete');
  private readonly btnInspReset = getRequiredElement<HTMLButtonElement>('btn-insp-reset');

  private activeFilter: ObjectListFilter = 'all';
  private searchQuery = '';
  private activeCategory: 'all' | PropCategory = 'all';
  private catalogQuery = '';
  private catalogThumbnails: ReadonlyMap<string, string> = new Map();
  private selectedRecord: EditableObjectRecord | null = null;
  private allRecords: readonly EditableObjectRecord[] = [];
  private toastTimer: number | null = null;
  private lastCoordsText = '';
  private lastZoneText = '';
  private lastSpeedText = '';

  constructor(callbacks: EditorUiCallbacks) {
    this.callbacks = callbacks;
    this.bindEvents();
    this.renderCatalogList();
  }

  public hideLoading(): void {
    this.loadingOverlay.classList.add('hidden');
  }

  public setRecords(records: readonly EditableObjectRecord[]): void {
    this.allRecords = records;
    this.renderObjectList();
  }

  public setCatalogThumbnails(thumbnails: ReadonlyMap<string, string>): void {
    this.catalogThumbnails = thumbnails;
    this.renderCatalogList();
  }

  public setSelectedRecord(record: EditableObjectRecord | null): void {
    this.selectedRecord = record;
    this.btnGroundSnap.disabled = record === null;
    this.syncInspectorFromRecord();
    this.renderObjectList();
  }

  public syncInspectorFromRecord(): void {
    const rec = this.selectedRecord;
    if (!rec) {
      this.inspectorEmpty.classList.remove('hidden');
      this.inspectorBody.classList.add('hidden');
      return;
    }

    this.inspectorEmpty.classList.add('hidden');
    this.inspectorBody.classList.remove('hidden');

    const g = rec.group;
    const ov = getWorldOverride(rec.id);
    const dx = g.position.x - rec.anchor.x;
    const dy = g.position.y - rec.anchor.y;
    const dz = g.position.z - rec.anchor.z;

    this.inspLabel.textContent = rec.label;
    this.inspId.textContent = rec.id;
    this.inspBuilder.textContent = rec.isPlacedProp
      ? `Typ: ${rec.propType ?? 'Prop'} (Neu platziert)`
      : `Bereich: ${rec.builderName}`;
    this.inspDelta.textContent = rec.isPlacedProp
      ? 'Katalog-Prop (wird in placed-props.json gespeichert)'
      : `Versatz: Δ${formatNum(dx)} / Δ${formatNum(dy)} / Δ${formatNum(dz)} m`;

    this.setInputIfUnfocused(this.inspPosX, formatNum(g.position.x));
    this.setInputIfUnfocused(this.inspPosY, formatNum(g.position.y));
    this.setInputIfUnfocused(this.inspPosZ, formatNum(g.position.z));

    this.setInputIfUnfocused(this.inspRotX, formatNum(g.rotation.x * RAD_TO_DEG, 1));
    this.setInputIfUnfocused(this.inspRotY, formatNum(g.rotation.y * RAD_TO_DEG, 1));
    this.setInputIfUnfocused(this.inspRotZ, formatNum(g.rotation.z * RAD_TO_DEG, 1));

    this.setInputIfUnfocused(this.inspScaleX, formatNum(g.scale.x));
    this.setInputIfUnfocused(this.inspScaleY, formatNum(g.scale.y));
    this.setInputIfUnfocused(this.inspScaleZ, formatNum(g.scale.z));

    this.btnInspDuplicate.classList.toggle('hidden', !rec.isPlacedProp);
    this.btnInspReset.classList.toggle('hidden', Boolean(rec.isPlacedProp));

    if (rec.isPlacedProp) {
      this.btnInspToggleDelete.innerHTML = 'Endgültig löschen <kbd>Entf</kbd>';
    } else {
      const isDeleted = ov?.deleted === true;
      this.btnInspToggleDelete.innerHTML = isDeleted
        ? 'Objekt wieder einblenden <kbd>Entf</kbd>'
        : 'Objekt ausblenden <kbd>Entf</kbd>';
    }
  }

  public renderObjectList(): void {
    const q = this.searchQuery.trim().toLowerCase();
    const frag = document.createDocumentFragment();
    let shown = 0;

    for (let i = 0; i < this.allRecords.length; i++) {
      const rec = this.allRecords[i];
      const ov = getWorldOverride(rec.id);
      const isDeleted = !rec.isPlacedProp && ov?.deleted === true;
      const isModified = rec.isPlacedProp === true || ov !== undefined;

      if (this.activeFilter === 'modified' && !isModified) continue;
      if (this.activeFilter === 'deleted' && !isDeleted) continue;
      if (
        q.length > 0 &&
        !rec.label.toLowerCase().includes(q) &&
        !rec.id.toLowerCase().includes(q) &&
        !rec.builderName.toLowerCase().includes(q)
      ) {
        continue;
      }

      shown++;
      const row = document.createElement('div');
      row.className = 'obj-row';
      if (this.selectedRecord?.id === rec.id) row.classList.add('selected');
      if (isDeleted) row.classList.add('deleted');
      row.dataset.id = rec.id;

      const main = document.createElement('div');
      main.className = 'obj-row-main';
      const nameEl = document.createElement('div');
      nameEl.className = 'obj-name';
      nameEl.textContent = rec.label;
      const subEl = document.createElement('div');
      subEl.className = 'obj-sub';
      subEl.textContent = rec.id;
      main.append(nameEl, subEl);
      row.appendChild(main);

      if (rec.isPlacedProp) {
        const tag = document.createElement('span');
        tag.className = 'obj-tag obj-tag-new';
        tag.textContent = 'Neu';
        row.appendChild(tag);
      } else if (isDeleted) {
        const tag = document.createElement('span');
        tag.className = 'obj-tag obj-tag-del';
        tag.textContent = 'Aus';
        row.appendChild(tag);
      } else if (isModified) {
        const tag = document.createElement('span');
        tag.className = 'obj-tag obj-tag-mod';
        tag.textContent = 'Geändert';
        row.appendChild(tag);
      }

      frag.appendChild(row);
    }

    this.objectListEl.replaceChildren(frag);
    this.objCountBadge.textContent = `${shown}/${this.allRecords.length}`;
  }

  public renderCatalogList(): void {
    const q = this.catalogQuery.trim().toLowerCase();
    const frag = document.createDocumentFragment();
    let shown = 0;

    for (let i = 0; i < PROP_CATALOG.length; i++) {
      const def = PROP_CATALOG[i];
      if (this.activeCategory !== 'all' && def.category !== this.activeCategory) continue;
      if (
        q.length > 0 &&
        !def.label.toLowerCase().includes(q) &&
        !def.type.toLowerCase().includes(q) &&
        !PROP_CATEGORY_LABELS[def.category].toLowerCase().includes(q)
      ) {
        continue;
      }

      shown++;
      const row = document.createElement('div');
      row.className = 'catalog-row';

      const thumbUrl = this.catalogThumbnails.get(def.type);
      const thumbEl = document.createElement('img');
      thumbEl.className = 'catalog-thumb';
      thumbEl.alt = def.label;
      if (thumbUrl) {
        thumbEl.src = thumbUrl;
      }

      const main = document.createElement('div');
      main.className = 'obj-row-main';
      const nameEl = document.createElement('div');
      nameEl.className = 'obj-name';
      nameEl.textContent = def.label;
      const subEl = document.createElement('div');
      subEl.className = 'obj-sub';
      subEl.textContent = PROP_CATEGORY_LABELS[def.category];
      main.append(nameEl, subEl);

      const addBtn = document.createElement('button');
      addBtn.className = 'catalog-add-btn';
      addBtn.dataset.propType = def.type;
      addBtn.textContent = '+';
      addBtn.title = `${def.label} einfügen`;
      addBtn.setAttribute('aria-label', `${def.label} einfügen`);

      row.append(thumbEl, main, addBtn);
      frag.appendChild(row);
    }

    this.catalogListEl.replaceChildren(frag);
    this.catalogCountBadge.textContent = String(shown);
  }

  public setTransformMode(mode: TransformControlsMode): void {
    this.btnTranslate.classList.toggle('active', mode === 'translate');
    this.btnRotate.classList.toggle('active', mode === 'rotate');
    this.btnScale.classList.toggle('active', mode === 'scale');
  }

  public setTransformSpace(space: 'world' | 'local'): void {
    this.btnSpace.innerHTML =
      space === 'world' ? 'Raum: Welt <kbd>X</kbd>' : 'Raum: Lokal <kbd>X</kbd>';
    this.btnSpace.classList.toggle('active', space === 'local');
  }

  public setSnapEnabled(enabled: boolean): void {
    this.btnSnap.innerHTML = enabled
      ? 'Raster: 0,25 m <kbd>G</kbd>'
      : 'Raster: Aus <kbd>G</kbd>';
    this.btnSnap.classList.toggle('active', enabled);
  }

  public setHistoryState(canUndo: boolean, canRedo: boolean): void {
    this.btnUndo.disabled = !canUndo;
    this.btnRedo.disabled = !canRedo;
  }

  public setDirty(dirty: boolean): void {
    this.dirtyIndicator.classList.toggle('hidden', !dirty);
  }

  public setSaving(saving: boolean): void {
    this.btnSave.disabled = saving;
  }

  public updateStatusBar(camPos: THREE.Vector3, zoneName: string, flySpeed: number): void {
    const coordsText = `X: ${camPos.x.toFixed(1)} · Y: ${camPos.y.toFixed(1)} · Z: ${camPos.z.toFixed(1)}`;
    if (coordsText !== this.lastCoordsText) {
      this.lastCoordsText = coordsText;
      this.statusCoords.textContent = coordsText;
    }
    const zoneText = `Zone: ${zoneName}`;
    if (zoneText !== this.lastZoneText) {
      this.lastZoneText = zoneText;
      this.statusZone.textContent = zoneText;
    }
    const speedText = `Tempo: ${Math.round(flySpeed)} m/s`;
    if (speedText !== this.lastSpeedText) {
      this.lastSpeedText = speedText;
      this.statusSpeed.textContent = speedText;
    }
  }

  public showToast(message: string, isError = false): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('error', isError);
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimer = null;
    }, 2800);
  }

  private setInputIfUnfocused(input: HTMLInputElement, value: string): void {
    if (document.activeElement !== input) {
      input.value = value;
    }
  }

  private commitInspectorInputs(): void {
    const rec = this.selectedRecord;
    if (!rec) return;

    const px = Number(this.inspPosX.value);
    const py = Number(this.inspPosY.value);
    const pz = Number(this.inspPosZ.value);
    const rx = Number(this.inspRotX.value) * DEG_TO_RAD;
    const ry = Number(this.inspRotY.value) * DEG_TO_RAD;
    const rz = Number(this.inspRotZ.value) * DEG_TO_RAD;
    const sx = Math.max(0.05, Number(this.inspScaleX.value));
    const sy = Math.max(0.05, Number(this.inspScaleY.value));
    const sz = Math.max(0.05, Number(this.inspScaleZ.value));

    if (
      !Number.isFinite(px) ||
      !Number.isFinite(py) ||
      !Number.isFinite(pz) ||
      !Number.isFinite(rx) ||
      !Number.isFinite(ry) ||
      !Number.isFinite(rz) ||
      !Number.isFinite(sx) ||
      !Number.isFinite(sy) ||
      !Number.isFinite(sz)
    ) {
      return;
    }

    const existing = getWorldOverride(rec.id);
    this.callbacks.onInspectorTransformChange({
      dx: px - rec.anchor.x,
      dy: py - rec.anchor.y,
      dz: pz - rec.anchor.z,
      rotX: rx,
      rotY: ry,
      rotZ: rz,
      scaleX: sx,
      scaleY: sy,
      scaleZ: sz,
      deleted: existing?.deleted,
    });
  }

  private bindEvents(): void {
    this.btnTranslate.addEventListener('click', () => this.callbacks.onSetMode('translate'));
    this.btnRotate.addEventListener('click', () => this.callbacks.onSetMode('rotate'));
    this.btnScale.addEventListener('click', () => this.callbacks.onSetMode('scale'));
    this.btnSpace.addEventListener('click', () => this.callbacks.onToggleSpace());
    this.btnSnap.addEventListener('click', () => this.callbacks.onToggleSnap());
    this.btnGroundSnap.addEventListener('click', () => this.callbacks.onSnapToGround());
    this.btnUndo.addEventListener('click', () => this.callbacks.onUndo());
    this.btnRedo.addEventListener('click', () => this.callbacks.onRedo());
    this.btnSave.addEventListener('click', () => this.callbacks.onSave());

    this.selectTeleport.addEventListener('change', () => {
      const val = this.selectTeleport.value;
      if (val) {
        this.callbacks.onTeleport(val);
        this.selectTeleport.value = '';
      }
    });

    this.selectTime.addEventListener('change', () => {
      const val = this.selectTime.value as TimeOfDayPreset;
      this.callbacks.onTimeOfDayChange(val);
    });

    this.tabObjects.addEventListener('click', () => {
      this.tabObjects.classList.add('active');
      this.tabCatalog.classList.remove('active');
      this.paneObjects.classList.remove('hidden');
      this.paneCatalog.classList.add('hidden');
    });

    this.tabCatalog.addEventListener('click', () => {
      this.tabCatalog.classList.add('active');
      this.tabObjects.classList.remove('active');
      this.paneCatalog.classList.remove('hidden');
      this.paneObjects.classList.add('hidden');
    });

    this.inputSearch.addEventListener('input', () => {
      this.searchQuery = this.inputSearch.value;
      this.renderObjectList();
    });

    this.inputCatalogSearch.addEventListener('input', () => {
      this.catalogQuery = this.inputCatalogSearch.value;
      this.renderCatalogList();
    });

    for (const btn of this.catButtons) {
      btn.addEventListener('click', () => {
        const next = btn.dataset.cat as 'all' | PropCategory | undefined;
        if (!next) return;
        this.activeCategory = next;
        for (const other of this.catButtons) {
          other.classList.toggle('active', other === btn);
        }
        this.renderCatalogList();
      });
    }

    this.catalogListEl.addEventListener('click', (e) => {
      const btn =
        e.target instanceof HTMLElement ? e.target.closest<HTMLButtonElement>('.catalog-add-btn') : null;
      const type = btn?.dataset.propType;
      if (type) this.callbacks.onSpawnCatalogProp(type);
    });

    for (const btn of this.filterButtons) {
      btn.addEventListener('click', () => {
        const next = btn.dataset.filter as ObjectListFilter | undefined;
        if (!next) return;
        this.activeFilter = next;
        for (const other of this.filterButtons) {
          other.classList.toggle('active', other === btn);
        }
        this.renderObjectList();
      });
    }

    this.objectListEl.addEventListener('click', (e) => {
      const target = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('.obj-row') : null;
      const id = target?.dataset.id;
      if (id) this.callbacks.onSelectObject(id);
    });

    this.objectListEl.addEventListener('dblclick', (e) => {
      const target = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('.obj-row') : null;
      const id = target?.dataset.id;
      if (id) {
        this.callbacks.onSelectObject(id);
        this.callbacks.onFocusObject(id);
      }
    });

    const numInputs = [
      this.inspPosX,
      this.inspPosY,
      this.inspPosZ,
      this.inspRotX,
      this.inspRotY,
      this.inspRotZ,
      this.inspScaleX,
      this.inspScaleY,
      this.inspScaleZ,
    ];
    for (const input of numInputs) {
      input.addEventListener('change', () => this.commitInspectorInputs());
    }

    this.btnInspFocus.addEventListener('click', () => {
      if (this.selectedRecord) this.callbacks.onFocusObject(this.selectedRecord.id);
    });
    this.btnInspGround.addEventListener('click', () => this.callbacks.onSnapToGround());
    this.btnInspDuplicate.addEventListener('click', () => this.callbacks.onDuplicateSelected());
    this.btnInspToggleDelete.addEventListener('click', () => this.callbacks.onToggleDeleteSelected());
    this.btnInspReset.addEventListener('click', () => this.callbacks.onResetSelected());
  }
}
