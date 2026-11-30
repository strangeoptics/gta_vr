import './editor.css';
import * as THREE from 'three';
import {
  TransformControls,
  type TransformControlsMode,
} from 'three/examples/jsm/controls/TransformControls.js';
import { getRequiredElement } from '../ui/domUtils';
import type { TimeOfDayPreset } from '../world/AtmosphereWeatherSystem';
import { buildWorld } from '../world/CityBuilder';
import {
  clearEditableObjects,
  getEditableObjectById,
  getEditableObjects,
  getPlacedPropById,
  getWorldOverride,
  removePlacedProp,
  replaceWorldOverrides,
  saveEditorDataToDevServer,
  setEditorBuildMode,
  setPlacedProps,
  setWorldOverride,
  unregisterEditableObject,
  upsertPlacedProp,
  type EditableObjectRecord,
  type PlacedPropEntry,
  type WorldObjectOverride,
  type WorldOverridesMap,
} from '../world/editor/EditorData';
import { getCatalogPropDef, spawnEditorCatalogProp } from '../world/editor/PropRegistry';
import { EditorCameraController } from './EditorCameraController';
import { cloneOverride, clonePlacedProp, EditorHistory } from './EditorHistory';
import { EditorUiController } from './EditorUiController';
import { renderPropCatalogThumbnails } from './PropThumbnailRenderer';

interface TeleportPreset {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

const TELEPORT_PRESETS: Record<string, TeleportPreset> = {
  'ocean-drive': { x: 118, y: 12, z: 32, yaw: -0.7, pitch: -0.32 },
  bazooka: { x: 105, y: 7, z: -38, yaw: -0.9, pitch: -0.25 },
  hedera: { x: 114, y: 14, z: 12, yaw: 1.5, pitch: -0.28 },
  georgian: { x: 114, y: 14, z: -82, yaw: 1.5, pitch: -0.28 },
  police: { x: -34, y: 14, z: 72, yaw: -2.4, pitch: -0.3 },
  harbor: { x: 96, y: 18, z: 175, yaw: -0.6, pitch: -0.32 },
  'skid-row': { x: -72, y: 12, z: -62, yaw: -0.7, pitch: -0.3 },
  club: { x: -86, y: 14, z: 46, yaw: 0.9, pitch: -0.3 },
  'cliff-villa': { x: 35, y: 24, z: -215, yaw: 0.4, pitch: -0.32 },
};

function isFormTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function readOverrideFromRecord(record: EditableObjectRecord): WorldObjectOverride {
  const g = record.group;
  const prev = getWorldOverride(record.id);
  return {
    dx: g.position.x - record.anchor.x,
    dy: g.position.y - record.anchor.y,
    dz: g.position.z - record.anchor.z,
    rotX: g.rotation.x,
    rotY: g.rotation.y,
    rotZ: g.rotation.z,
    scaleX: g.scale.x,
    scaleY: g.scale.y,
    scaleZ: g.scale.z,
    deleted: prev?.deleted,
  };
}

function readPlacedPropFromRecord(record: EditableObjectRecord): PlacedPropEntry {
  const g = record.group;
  const avgScale = (g.scale.x + g.scale.y + g.scale.z) / 3;
  return {
    id: record.id,
    type: record.propType ?? 'wooden-crate',
    x: g.position.x,
    y: g.position.y,
    z: g.position.z,
    rotX: g.rotation.x,
    rotY: g.rotation.y,
    rotZ: g.rotation.z,
    scale: avgScale,
    label: record.label,
  };
}

function applyOverrideToRecord(
  record: EditableObjectRecord,
  override: WorldObjectOverride | null
): void {
  setWorldOverride(record.id, override);
  const effective = getWorldOverride(record.id);
  const g = record.group;
  g.position.set(
    record.anchor.x + (effective?.dx ?? 0),
    record.anchor.y + (effective?.dy ?? 0),
    record.anchor.z + (effective?.dz ?? 0)
  );
  g.rotation.set(effective?.rotX ?? 0, effective?.rotY ?? 0, effective?.rotZ ?? 0);
  g.scale.set(effective?.scaleX ?? 1, effective?.scaleY ?? 1, effective?.scaleZ ?? 1);
  g.visible = !(effective?.deleted === true);
  g.updateMatrixWorld(true);
}

function applyPlacedPoseToRecord(record: EditableObjectRecord, entry: PlacedPropEntry): void {
  const g = record.group;
  const s = entry.scale ?? 1;
  g.position.set(entry.x, entry.y, entry.z);
  g.rotation.set(entry.rotX ?? 0, entry.rotY ?? 0, entry.rotZ ?? 0);
  g.scale.set(s, s, s);
  g.visible = true;
  g.updateMatrixWorld(true);
}

function disposeObjectGroup(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
  group.parent?.remove(group);
}

function makeUniquePlacedPropId(type: string): string {
  const suffix = Math.random().toString(36).slice(2, 7);
  return `prop:${type}:${Date.now().toString(36)}-${suffix}`;
}

async function syncInitialDataFromDevServer(): Promise<void> {
  try {
    const res = await fetch('/__editor/data');
    if (!res.ok) return;
    const data: unknown = await res.json();
    if (typeof data !== 'object' || data === null) return;
    const rec = data as { overrides?: WorldOverridesMap; placedProps?: PlacedPropEntry[] };
    if (rec.overrides && typeof rec.overrides === 'object') {
      replaceWorldOverrides(rec.overrides);
    }
    if (Array.isArray(rec.placedProps)) {
      setPlacedProps(rec.placedProps);
    }
  } catch {
    // Fallback to static JSON imports bundled by Vite
  }
}

async function bootstrapEditor(): Promise<void> {
  const canvas = getRequiredElement<HTMLCanvasElement>('editor-canvas');
  const viewportEl = getRequiredElement<HTMLElement>('editor-viewport');

  await syncInitialDataFromDevServer();
  clearEditableObjects();
  setEditorBuildMode(true);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    60,
    Math.max(1, viewportEl.clientWidth) / Math.max(1, viewportEl.clientHeight),
    0.15,
    1400
  );

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(viewportEl.clientWidth, viewportEl.clientHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const world = buildWorld(scene, renderer);
  world.setForceAllVisible?.(true);

  const runtimePlacedRoot = new THREE.Group();
  runtimePlacedRoot.name = 'EditorRuntimePlacedProps';
  scene.add(runtimePlacedRoot);

  const camCtrl = new EditorCameraController(camera, canvas);
  const startPreset = TELEPORT_PRESETS['ocean-drive'];
  camCtrl.teleportTo(startPreset.x, startPreset.y, startPreset.z, startPreset.yaw, startPreset.pitch);

  const transformControls = new TransformControls(camera, canvas);
  transformControls.setSize(0.85);
  scene.add(transformControls.getHelper());

  const selectionHelper = new THREE.BoxHelper(new THREE.Object3D(), 0x22d3ee);
  selectionHelper.visible = false;
  scene.add(selectionHelper);

  const history = new EditorHistory();
  let selectedRecord: EditableObjectRecord | null = null;
  let dragStartOverride: WorldObjectOverride | null = null;
  let dragStartPlaced: PlacedPropEntry | null = null;
  let isDirty = false;
  let snapEnabled = false;
  let currentSpace: 'world' | 'local' = 'world';
  let isDraggingGizmo = false;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const spawnDir = new THREE.Vector3();
  const editableRootGroups: THREE.Object3D[] = [];

  const rebuildRaycastRoots = (): void => {
    editableRootGroups.length = 0;
    const records = getEditableObjects();
    for (let i = 0; i < records.length; i++) {
      editableRootGroups.push(records[i].group);
    }
  };
  rebuildRaycastRoots();

  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownButton = -1;

  const markDirty = (dirty: boolean): void => {
    isDirty = dirty;
    ui.setDirty(dirty);
  };

  const refreshSelectionVisuals = (): void => {
    if (!selectedRecord || !selectedRecord.group.visible) {
      selectionHelper.visible = false;
      if (!selectedRecord) {
        transformControls.detach();
      }
      return;
    }
    selectionHelper.setFromObject(selectedRecord.group);
    selectionHelper.visible = true;
  };

  const selectObjectById = (id: string | null): void => {
    const rec = id ? getEditableObjectById(id) ?? null : null;
    selectedRecord = rec;
    if (rec) {
      transformControls.attach(rec.group);
    } else {
      transformControls.detach();
    }
    refreshSelectionVisuals();
    ui.setSelectedRecord(rec);
  };

  const applyPlacedPropState = (id: string, entry: PlacedPropEntry | null): EditableObjectRecord | null => {
    const existing = getEditableObjectById(id);
    if (!entry) {
      if (existing) {
        if (selectedRecord?.id === id) {
          selectObjectById(null);
        }
        disposeObjectGroup(existing.group);
        unregisterEditableObject(id);
      }
      removePlacedProp(id);
      rebuildRaycastRoots();
      ui.setRecords(getEditableObjects());
      return null;
    }

    upsertPlacedProp(entry);
    if (existing) {
      applyPlacedPoseToRecord(existing, entry);
      return existing;
    }

    const spawned = spawnEditorCatalogProp(scene, runtimePlacedRoot, entry);
    if (spawned) {
      rebuildRaycastRoots();
      ui.setRecords(getEditableObjects());
    }
    return spawned;
  };

  const commitOverrideChange = (
    rec: EditableObjectRecord,
    nextOverride: WorldObjectOverride | null,
    recordHistory = true
  ): void => {
    const before = cloneOverride(getWorldOverride(rec.id));
    applyOverrideToRecord(rec, nextOverride);
    const after = cloneOverride(getWorldOverride(rec.id));
    if (recordHistory) {
      history.push({ kind: 'override', id: rec.id, label: rec.label, before, after });
      ui.setHistoryState(history.canUndo(), history.canRedo());
    }
    markDirty(true);
    refreshSelectionVisuals();
    ui.syncInspectorFromRecord();
    ui.renderObjectList();
  };

  const commitPlacedPropChange = (
    id: string,
    label: string,
    nextEntry: PlacedPropEntry | null,
    recordHistory = true
  ): EditableObjectRecord | null => {
    const before = clonePlacedProp(getPlacedPropById(id));
    const rec = applyPlacedPropState(id, nextEntry);
    const after = clonePlacedProp(getPlacedPropById(id));
    if (recordHistory) {
      history.push({ kind: 'placed', id, label, before, after });
      ui.setHistoryState(history.canUndo(), history.canRedo());
    }
    markDirty(true);
    refreshSelectionVisuals();
    ui.syncInspectorFromRecord();
    ui.renderObjectList();
    return rec;
  };

  const handleSpawnCatalogProp = (type: string): void => {
    const def = getCatalogPropDef(type);
    if (!def) return;
    camera.getWorldDirection(spawnDir);
    const sx = camera.position.x + spawnDir.x * 6.5;
    const sz = camera.position.z + spawnDir.z * 6.5;
    const sy = world.getGroundHeight(sx, sz, camera.position.y);
    const entry: PlacedPropEntry = {
      id: makeUniquePlacedPropId(def.type),
      type: def.type,
      x: sx,
      y: sy,
      z: sz,
      rotY: 0,
      scale: 1,
      label: def.label,
    };
    const rec = commitPlacedPropChange(entry.id, def.label, entry, true);
    if (rec) {
      selectObjectById(rec.id);
      ui.showToast(`Eingefügt: ${def.label}`);
    }
  };

  const handleDuplicateSelected = (): void => {
    if (!selectedRecord || !selectedRecord.isPlacedProp) return;
    const src = readPlacedPropFromRecord(selectedRecord);
    const copy: PlacedPropEntry = {
      ...src,
      id: makeUniquePlacedPropId(src.type),
      x: src.x + 1.0,
    };
    const rec = commitPlacedPropChange(copy.id, selectedRecord.label, copy, true);
    if (rec) {
      selectObjectById(rec.id);
      ui.showToast(`Dupliziert: ${selectedRecord.label}`);
    }
  };

  const handleSave = async (): Promise<void> => {
    ui.setSaving(true);
    const res = await saveEditorDataToDevServer();
    ui.setSaving(false);
    if (res.ok) {
      markDirty(false);
      ui.showToast(
        `Gespeichert (${res.overrideCount ?? 0} Overrides, ${res.placedPropCount ?? 0} Props)`
      );
    } else {
      ui.showToast(`Speichern fehlgeschlagen: ${res.error ?? 'Unbekannter Fehler'}`, true);
    }
  };

  const handleUndo = (): void => {
    const entry = history.undo();
    if (!entry) return;
    if (entry.kind === 'override') {
      const rec = getEditableObjectById(entry.id);
      if (rec) {
        applyOverrideToRecord(rec, entry.before);
        selectObjectById(rec.id);
      }
    } else {
      const rec = applyPlacedPropState(entry.id, entry.before);
      selectObjectById(rec ? rec.id : null);
    }
    markDirty(true);
    ui.showToast(`Rückgängig: ${entry.label}`);
    ui.setHistoryState(history.canUndo(), history.canRedo());
  };

  const handleRedo = (): void => {
    const entry = history.redo();
    if (!entry) return;
    if (entry.kind === 'override') {
      const rec = getEditableObjectById(entry.id);
      if (rec) {
        applyOverrideToRecord(rec, entry.after);
        selectObjectById(rec.id);
      }
    } else {
      const rec = applyPlacedPropState(entry.id, entry.after);
      selectObjectById(rec ? rec.id : null);
    }
    markDirty(true);
    ui.showToast(`Wiederhergestellt: ${entry.label}`);
    ui.setHistoryState(history.canUndo(), history.canRedo());
  };

  const handleSnapToGround = (): void => {
    if (!selectedRecord) return;
    const g = selectedRecord.group;
    const groundY = world.getGroundHeight(g.position.x, g.position.z, g.position.y);
    if (selectedRecord.isPlacedProp) {
      const next = readPlacedPropFromRecord(selectedRecord);
      next.y = groundY;
      commitPlacedPropChange(selectedRecord.id, selectedRecord.label, next);
    } else {
      const next = readOverrideFromRecord(selectedRecord);
      next.dy = groundY - selectedRecord.anchor.y;
      commitOverrideChange(selectedRecord, next);
    }
    ui.showToast(`Auf Boden abgesetzt (Y = ${groundY.toFixed(2)} m)`);
  };

  const handleToggleDeleteSelected = (): void => {
    if (!selectedRecord) return;
    if (selectedRecord.isPlacedProp) {
      const label = selectedRecord.label;
      commitPlacedPropChange(selectedRecord.id, label, null);
      ui.showToast(`Gelöscht: ${label}`);
      return;
    }
    const cur = readOverrideFromRecord(selectedRecord);
    const nextDeleted = !(cur.deleted === true);
    cur.deleted = nextDeleted ? true : undefined;
    commitOverrideChange(selectedRecord, cur);
    ui.showToast(
      nextDeleted ? `Ausgeblendet: ${selectedRecord.label}` : `Eingeblendet: ${selectedRecord.label}`
    );
  };

  const handleResetSelected = (): void => {
    if (!selectedRecord || selectedRecord.isPlacedProp) return;
    commitOverrideChange(selectedRecord, null);
    ui.showToast(`Zurückgesetzt: ${selectedRecord.label}`);
  };

  const setTransformMode = (mode: TransformControlsMode): void => {
    transformControls.setMode(mode);
    ui.setTransformMode(mode);
  };

  const toggleSpace = (): void => {
    currentSpace = currentSpace === 'world' ? 'local' : 'world';
    transformControls.setSpace(currentSpace);
    ui.setTransformSpace(currentSpace);
  };

  const toggleSnap = (): void => {
    snapEnabled = !snapEnabled;
    transformControls.setTranslationSnap(snapEnabled ? 0.25 : null);
    transformControls.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
    transformControls.setScaleSnap(snapEnabled ? 0.05 : null);
    ui.setSnapEnabled(snapEnabled);
  };

  const ui = new EditorUiController({
    onSelectObject: (id) => selectObjectById(id),
    onFocusObject: (id) => {
      const rec = getEditableObjectById(id);
      if (rec) camCtrl.focusOnObject(rec.group);
    },
    onSpawnCatalogProp: handleSpawnCatalogProp,
    onDuplicateSelected: handleDuplicateSelected,
    onSetMode: setTransformMode,
    onToggleSpace: toggleSpace,
    onToggleSnap: toggleSnap,
    onSnapToGround: handleSnapToGround,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onTeleport: (presetId) => {
      const p = TELEPORT_PRESETS[presetId];
      if (p) camCtrl.teleportTo(p.x, p.y, p.z, p.yaw, p.pitch);
    },
    onTimeOfDayChange: (preset: TimeOfDayPreset) => {
      world.setTimeOfDayPreset?.(preset);
    },
    onSave: () => {
      void handleSave();
    },
    onInspectorTransformChange: (next) => {
      if (!selectedRecord) return;
      if (selectedRecord.isPlacedProp) {
        const avgScale =
          ((next.scaleX ?? 1) + (next.scaleY ?? 1) + (next.scaleZ ?? 1)) / 3;
        commitPlacedPropChange(selectedRecord.id, selectedRecord.label, {
          id: selectedRecord.id,
          type: selectedRecord.propType ?? 'wooden-crate',
          x: selectedRecord.anchor.x + (next.dx ?? 0),
          y: selectedRecord.anchor.y + (next.dy ?? 0),
          z: selectedRecord.anchor.z + (next.dz ?? 0),
          rotX: next.rotX,
          rotY: next.rotY,
          rotZ: next.rotZ,
          scale: avgScale,
          label: selectedRecord.label,
        });
      } else {
        commitOverrideChange(selectedRecord, next);
      }
    },
    onToggleDeleteSelected: handleToggleDeleteSelected,
    onResetSelected: handleResetSelected,
  });

  ui.setRecords(getEditableObjects());
  ui.setCatalogThumbnails(renderPropCatalogThumbnails(renderer, scene));
  ui.setHistoryState(false, false);
  ui.hideLoading();

  // TransformControls events
  transformControls.addEventListener('dragging-changed', (ev) => {
    const dragging = Boolean(ev.value);
    isDraggingGizmo = dragging;
    if (dragging && selectedRecord) {
      if (selectedRecord.isPlacedProp) {
        dragStartPlaced = clonePlacedProp(getPlacedPropById(selectedRecord.id));
        dragStartOverride = null;
      } else {
        dragStartOverride = cloneOverride(getWorldOverride(selectedRecord.id));
        dragStartPlaced = null;
      }
    } else if (!dragging && selectedRecord) {
      if (selectedRecord.isPlacedProp) {
        const next = readPlacedPropFromRecord(selectedRecord);
        upsertPlacedProp(next);
        const after = clonePlacedProp(getPlacedPropById(selectedRecord.id));
        history.push({
          kind: 'placed',
          id: selectedRecord.id,
          label: selectedRecord.label,
          before: dragStartPlaced,
          after,
        });
        dragStartPlaced = null;
      } else {
        const next = readOverrideFromRecord(selectedRecord);
        setWorldOverride(selectedRecord.id, next);
        const after = cloneOverride(getWorldOverride(selectedRecord.id));
        history.push({
          kind: 'override',
          id: selectedRecord.id,
          label: selectedRecord.label,
          before: dragStartOverride,
          after,
        });
        dragStartOverride = null;
      }
      ui.setHistoryState(history.canUndo(), history.canRedo());
      markDirty(true);
      ui.renderObjectList();
    }
  });

  transformControls.addEventListener('objectChange', () => {
    if (!selectedRecord) return;
    refreshSelectionVisuals();
    ui.syncInspectorFromRecord();
  });

  // Left-click Raycast Selection
  canvas.addEventListener('mousedown', (e) => {
    pointerDownButton = e.button;
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || pointerDownButton !== 0 || isDraggingGizmo) return;
    const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dist > 5) return;

    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(editableRootGroups, true);
    let foundId: string | null = null;
    for (let i = 0; i < hits.length; i++) {
      let cur: THREE.Object3D | null = hits[i].object;
      while (cur) {
        const eid = cur.userData.editorId;
        if (typeof eid === 'string' && cur.visible) {
          foundId = eid;
          break;
        }
        cur = cur.parent;
      }
      if (foundId) break;
    }
    selectObjectById(foundId);
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        void handleSave();
      } else if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      } else if (k === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      }
      return;
    }

    if (isFormTarget(e.target)) return;

    switch (e.code) {
      case 'Digit1':
        setTransformMode('translate');
        break;
      case 'Digit2':
        setTransformMode('rotate');
        break;
      case 'Digit3':
        setTransformMode('scale');
        break;
      case 'KeyX':
        toggleSpace();
        break;
      case 'KeyG':
        toggleSnap();
        break;
      case 'KeyB':
        handleSnapToGround();
        break;
      case 'KeyF':
        if (selectedRecord) camCtrl.focusOnObject(selectedRecord.group);
        break;
      case 'Delete':
      case 'Backspace':
        handleToggleDeleteSelected();
        break;
      case 'Escape':
        selectObjectById(null);
        break;
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (isDirty) {
      e.preventDefault();
    }
  });

  const handleResize = (): void => {
    const w = Math.max(1, viewportEl.clientWidth);
    const h = Math.max(1, viewportEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  window.addEventListener('resize', handleResize);
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(viewportEl);

  // Main render loop (no gameplay physics, traffic, audio, or VR overhead)
  let lastTime = performance.now();
  let statusTick = 0;

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
    lastTime = now;

    camCtrl.update(dt);
    renderer.render(scene, camera);

    statusTick += dt;
    if (statusTick >= 0.12) {
      statusTick = 0;
      const p = camera.position;
      const zone = world.getZoneName(p.x, p.y, p.z);
      ui.updateStatusBar(p, zone, camCtrl.getFlySpeed());
    }
  };
  requestAnimationFrame(animate);
}

void bootstrapEditor();
