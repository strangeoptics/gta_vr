import * as THREE from 'three';
import type { AABB } from '../../types';
import rawPlacedProps from './placed-props.json';
import rawOverrides from './world-overrides.json';

export interface WorldObjectOverride {
  dx?: number;
  dy?: number;
  dz?: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  deleted?: boolean;
}

export type WorldOverridesMap = Record<string, WorldObjectOverride>;

export interface PlacedPropEntry {
  id: string;
  type: string;
  x: number;
  y: number;
  z: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  scale?: number;
  label?: string;
}

export interface EditableObjectRecord {
  readonly id: string;
  readonly label: string;
  readonly builderName: string;
  readonly anchor: THREE.Vector3;
  readonly group: THREE.Group;
  readonly isPlacedProp?: boolean;
  readonly propType?: string;
}

export interface EditorSavePayload {
  overrides: WorldOverridesMap;
  placedProps: PlacedPropEntry[];
}

export interface EditorSaveResult {
  ok: boolean;
  overrideCount?: number;
  placedPropCount?: number;
  error?: string;
}

const EPS = 1e-4;

// Scratch objects for build-time override composition (zero hot-loop allocations)
const scratchPos = new THREE.Vector3();
const scratchEuler = new THREE.Euler();
const scratchQuat = new THREE.Quaternion();
const scratchScale = new THREE.Vector3();
const scratchToOrigin = new THREE.Matrix4();
const scratchTransform = new THREE.Matrix4();
const scratchCorner = new THREE.Vector3();

let editorBuildMode = false;
const editableObjects: EditableObjectRecord[] = [];
const editableObjectsById = new Map<string, EditableObjectRecord>();

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeOverride(raw: unknown): WorldObjectOverride | null {
  if (!isRecord(raw)) return null;
  const out: WorldObjectOverride = {};
  if (isFiniteNumber(raw.dx) && Math.abs(raw.dx) >= EPS) out.dx = raw.dx;
  if (isFiniteNumber(raw.dy) && Math.abs(raw.dy) >= EPS) out.dy = raw.dy;
  if (isFiniteNumber(raw.dz) && Math.abs(raw.dz) >= EPS) out.dz = raw.dz;
  if (isFiniteNumber(raw.rotX) && Math.abs(raw.rotX) >= EPS) out.rotX = raw.rotX;
  if (isFiniteNumber(raw.rotY) && Math.abs(raw.rotY) >= EPS) out.rotY = raw.rotY;
  if (isFiniteNumber(raw.rotZ) && Math.abs(raw.rotZ) >= EPS) out.rotZ = raw.rotZ;
  if (isFiniteNumber(raw.scaleX) && Math.abs(raw.scaleX - 1) >= EPS) out.scaleX = raw.scaleX;
  if (isFiniteNumber(raw.scaleY) && Math.abs(raw.scaleY - 1) >= EPS) out.scaleY = raw.scaleY;
  if (isFiniteNumber(raw.scaleZ) && Math.abs(raw.scaleZ - 1) >= EPS) out.scaleZ = raw.scaleZ;
  if (raw.deleted === true) out.deleted = true;
  return Object.keys(out).length > 0 ? out : null;
}

function sanitizePlacedProp(raw: unknown): PlacedPropEntry | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    raw.id.length === 0 ||
    typeof raw.type !== 'string' ||
    raw.type.length === 0 ||
    !isFiniteNumber(raw.x) ||
    !isFiniteNumber(raw.y) ||
    !isFiniteNumber(raw.z)
  ) {
    return null;
  }
  const entry: PlacedPropEntry = {
    id: raw.id,
    type: raw.type,
    x: raw.x,
    y: raw.y,
    z: raw.z,
  };
  if (isFiniteNumber(raw.rotX) && Math.abs(raw.rotX) >= EPS) entry.rotX = raw.rotX;
  if (isFiniteNumber(raw.rotY) && Math.abs(raw.rotY) >= EPS) entry.rotY = raw.rotY;
  if (isFiniteNumber(raw.rotZ) && Math.abs(raw.rotZ) >= EPS) entry.rotZ = raw.rotZ;
  if (isFiniteNumber(raw.scale) && Math.abs(raw.scale - 1) >= EPS) entry.scale = raw.scale;
  if (typeof raw.label === 'string' && raw.label.length > 0) entry.label = raw.label;
  return entry;
}

function loadInitialOverrides(): WorldOverridesMap {
  const map: WorldOverridesMap = {};
  if (!isRecord(rawOverrides)) return map;
  for (const [id, val] of Object.entries(rawOverrides)) {
    const clean = sanitizeOverride(val);
    if (clean) map[id] = clean;
  }
  return map;
}

function loadInitialPlacedProps(): PlacedPropEntry[] {
  if (!Array.isArray(rawPlacedProps)) return [];
  const list: PlacedPropEntry[] = [];
  for (const item of rawPlacedProps) {
    const clean = sanitizePlacedProp(item);
    if (clean) list.push(clean);
  }
  return list;
}

let overridesState: WorldOverridesMap = loadInitialOverrides();
let placedPropsState: PlacedPropEntry[] = loadInitialPlacedProps();

export function setEditorBuildMode(enabled: boolean): void {
  editorBuildMode = enabled;
}

export function isEditorBuildMode(): boolean {
  return editorBuildMode;
}

export function getWorldOverrides(): Readonly<WorldOverridesMap> {
  return overridesState;
}

export function getWorldOverride(id: string): WorldObjectOverride | undefined {
  return overridesState[id];
}

export function setWorldOverride(id: string, override: WorldObjectOverride | null): void {
  if (!override) {
    delete overridesState[id];
    return;
  }
  const clean = sanitizeOverride(override);
  if (clean) {
    overridesState[id] = clean;
  } else {
    delete overridesState[id];
  }
}

export function replaceWorldOverrides(next: WorldOverridesMap): void {
  const sanitized: WorldOverridesMap = {};
  for (const [id, val] of Object.entries(next)) {
    const clean = sanitizeOverride(val);
    if (clean) sanitized[id] = clean;
  }
  overridesState = sanitized;
}

export function getPlacedProps(): readonly PlacedPropEntry[] {
  return placedPropsState;
}

export function getPlacedPropById(id: string): PlacedPropEntry | undefined {
  return placedPropsState.find((p) => p.id === id);
}

export function upsertPlacedProp(entry: PlacedPropEntry): void {
  const clean = sanitizePlacedProp(entry);
  if (!clean) return;
  const idx = placedPropsState.findIndex((p) => p.id === clean.id);
  if (idx >= 0) {
    placedPropsState[idx] = clean;
  } else {
    placedPropsState.push(clean);
  }
}

export function removePlacedProp(id: string): boolean {
  const idx = placedPropsState.findIndex((p) => p.id === id);
  if (idx < 0) return false;
  placedPropsState.splice(idx, 1);
  return true;
}

export function setPlacedProps(entries: readonly PlacedPropEntry[]): void {
  const sanitized: PlacedPropEntry[] = [];
  for (const item of entries) {
    const clean = sanitizePlacedProp(item);
    if (clean) sanitized.push(clean);
  }
  placedPropsState = sanitized;
}

export function registerEditableObject(record: EditableObjectRecord): void {
  const existingIdx = editableObjects.findIndex((r) => r.id === record.id);
  if (existingIdx >= 0) {
    editableObjects[existingIdx] = record;
  } else {
    editableObjects.push(record);
  }
  editableObjectsById.set(record.id, record);
}

export function unregisterEditableObject(id: string): void {
  const idx = editableObjects.findIndex((r) => r.id === id);
  if (idx >= 0) {
    editableObjects.splice(idx, 1);
  }
  editableObjectsById.delete(id);
}

export function getEditableObjects(): readonly EditableObjectRecord[] {
  return editableObjects;
}

export function getEditableObjectById(id: string): EditableObjectRecord | undefined {
  return editableObjectsById.get(id);
}

export function clearEditableObjects(): void {
  editableObjects.length = 0;
  editableObjectsById.clear();
}

export function hasOverrideTransform(override: WorldObjectOverride | undefined): boolean {
  if (!override) return false;
  return (
    Math.abs(override.dx ?? 0) >= EPS ||
    Math.abs(override.dy ?? 0) >= EPS ||
    Math.abs(override.dz ?? 0) >= EPS ||
    Math.abs(override.rotX ?? 0) >= EPS ||
    Math.abs(override.rotY ?? 0) >= EPS ||
    Math.abs(override.rotZ ?? 0) >= EPS ||
    Math.abs((override.scaleX ?? 1) - 1) >= EPS ||
    Math.abs((override.scaleY ?? 1) - 1) >= EPS ||
    Math.abs((override.scaleZ ?? 1) - 1) >= EPS
  );
}

/**
 * Composes a world-space delta transform matrix around the object's anchor point:
 * M = T(anchor + delta) * R(rotX, rotY, rotZ) * S(scaleX, scaleY, scaleZ) * T(-anchor)
 * Returns true if the resulting matrix is non-identity.
 */
export function composeOverrideMatrix(
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  override: WorldObjectOverride | undefined,
  outMatrix: THREE.Matrix4
): boolean {
  if (!override || !hasOverrideTransform(override)) {
    outMatrix.identity();
    return false;
  }

  scratchPos.set(
    anchorX + (override.dx ?? 0),
    anchorY + (override.dy ?? 0),
    anchorZ + (override.dz ?? 0)
  );
  scratchEuler.set(override.rotX ?? 0, override.rotY ?? 0, override.rotZ ?? 0);
  scratchQuat.setFromEuler(scratchEuler);
  scratchScale.set(override.scaleX ?? 1, override.scaleY ?? 1, override.scaleZ ?? 1);
  scratchTransform.compose(scratchPos, scratchQuat, scratchScale);
  scratchToOrigin.makeTranslation(-anchorX, -anchorY, -anchorZ);
  outMatrix.multiplyMatrices(scratchTransform, scratchToOrigin);
  return true;
}

/**
 * Transforms an axis-aligned bounding box by an arbitrary affine matrix and returns
 * the tight world-space enclosing AABB.
 */
export function transformAabbByMatrix(box: AABB, matrix: THREE.Matrix4): AABB {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const xs = [box.minX, box.maxX];
  const ys = [box.minY, box.maxY];
  const zs = [box.minZ, box.maxZ];

  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        scratchCorner.set(xs[ix], ys[iy], zs[iz]).applyMatrix4(matrix);
        if (scratchCorner.x < minX) minX = scratchCorner.x;
        if (scratchCorner.x > maxX) maxX = scratchCorner.x;
        if (scratchCorner.y < minY) minY = scratchCorner.y;
        if (scratchCorner.y > maxY) maxY = scratchCorner.y;
        if (scratchCorner.z < minZ) minZ = scratchCorner.z;
        if (scratchCorner.z > maxZ) maxZ = scratchCorner.z;
      }
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    tag: box.tag,
  };
}

/**
 * Persists the current overrides and placed props permanently to the repository
 * via the local Vite editor dev-server endpoint (`POST /__editor/save`).
 */
export async function saveEditorDataToDevServer(
  payload?: EditorSavePayload
): Promise<EditorSaveResult> {
  const body: EditorSavePayload = payload ?? {
    overrides: overridesState,
    placedProps: placedPropsState,
  };
  try {
    const res = await fetch('/__editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data: unknown = await res.json();
    if (!res.ok) {
      const errMsg =
        isRecord(data) && typeof data.error === 'string'
          ? data.error
          : `HTTP ${res.status}`;
      return { ok: false, error: errMsg };
    }
    return {
      ok: true,
      overrideCount:
        isRecord(data) && isFiniteNumber(data.overrideCount) ? data.overrideCount : undefined,
      placedPropCount:
        isRecord(data) && isFiniteNumber(data.placedPropCount) ? data.placedPropCount : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Verbindung zum Vite-Dev-Server fehlgeschlagen',
    };
  }
}
