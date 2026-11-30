import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { setAuditParts, type AuditPartMeta } from '../../engine/GeometryProvenance';
import type { AABB, CameraZoneVolume, WorldZoneVolume } from '../../types';
import {
  composeOverrideMatrix,
  getWorldOverride,
  isEditorBuildMode,
  registerEditableObject,
  transformAabbByMatrix,
  type EditableObjectRecord,
  type PlacedPropEntry,
} from '../editor/EditorData';

export type LodTier = 'shell' | 'detail';

export interface EditableScopeOptions {
  /** World-space pivot for rotation, scaling, and editor gizmo placement. */
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  /** Human-readable German label shown in the desktop editor. */
  label?: string;
  /** Optional explicit globally unique ID (auto-generated deterministically if omitted). */
  explicitId?: string;
}

interface ActiveEditableScope {
  readonly id: string;
  readonly label: string;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly anchorZ: number;
  readonly matrix: THREE.Matrix4 | null;
  readonly editorGroup: THREE.Group | null;
}

export interface BuildKitContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  cameraZones?: CameraZoneVolume[];
  zoneVolumes?: WorldZoneVolume[];
}

export interface BoxPlaceOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
  collidePlayer?: boolean;
  collideVehicle?: boolean;
  cameraBlock?: boolean;
  tag?: string;
  tier?: LodTier;
}

export interface RecessedWindowOptions {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  facing: '+X' | '-X' | '+Z' | '-Z';
  frameMat: THREE.Material;
  glassMat: THREE.Material;
  sillMat?: THREE.Material;
  hasMullion?: boolean;
}

export interface StaircaseOptions {
  /** World X/Z of the bottom-step front edge center */
  x: number;
  z: number;
  /** Direction the stairs climb toward ('-X' climbs westward into a +X-facing shop) */
  climbDir: '+X' | '-X' | '+Z' | '-Z';
  fromY: number;
  toY: number;
  width: number;
  totalDepth: number;
  stepMat: THREE.Material;
  lipMat?: THREE.Material;
  tag?: string;
}

interface StaticBatchPartInput {
  geometry: THREE.BufferGeometry;
  label: string;
  isInteriorSlab: boolean;
  isSolidBox: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface StaticBatchBucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  cameraBlock: boolean;
  parts: StaticBatchPartInput[];
}

interface DetailLodChunkEntry {
  target: THREE.Object3D;
  ownerGroup: THREE.Object3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  localCenterX: number;
  localCenterZ: number;
  halfRadiusXZ: number;
  distScale: number;
  visible: boolean;
}

const VR_DETAIL_ENTER_DIST = 80;
const VR_DETAIL_EXIT_DIST = 86;
const DESKTOP_DETAIL_ENTER_DIST = 134;
const DESKTOP_DETAIL_EXIT_DIST = 142;
const LARGE_DISTRICT_SPLIT_SPAN = 108;
const DETAIL_CHUNK_SIZE = 96;

const detailLodChunks: DetailLodChunkEntry[] = [];
let forceAllDetailsVisible = false;
let detailLodStatsVisible = 0;
let detailLodStatsCulled = 0;

/**
 * Registers an arbitrary exterior detail/prop group (e.g. instanced beach grass or benches)
 * into the central two-tier District Detail-LOD controller.
 */
export function registerDetailLodGroup(
  target: THREE.Object3D,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  distScale = 1.0,
  ownerGroup?: THREE.Object3D
): void {
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cz = (bounds.minZ + bounds.maxZ) * 0.5;
  const halfRadiusXZ = Math.hypot((bounds.maxX - bounds.minX) * 0.5, (bounds.maxZ - bounds.minZ) * 0.5);
  detailLodChunks.push({
    target,
    ownerGroup: ownerGroup ?? target.parent ?? target,
    minX: bounds.minX,
    maxX: bounds.maxX,
    minZ: bounds.minZ,
    maxZ: bounds.maxZ,
    localCenterX: cx,
    localCenterZ: cz,
    halfRadiusXZ,
    distScale,
    visible: true,
  });
}

/**
 * Forces all registered Tier-1 detail groups visible for `renderer.compile()` warmup
 * and `GeometryAuditor` full-scene inspection.
 */
export function setForceAllDetailsVisible(force: boolean): void {
  if (forceAllDetailsVisible === force) return;
  forceAllDetailsVisible = force;
  if (force) {
    for (let i = 0; i < detailLodChunks.length; i++) {
      const c = detailLodChunks[i];
      c.visible = true;
      c.target.visible = true;
    }
    detailLodStatsVisible = detailLodChunks.length;
    detailLodStatsCulled = 0;
  }
}

export function getDetailLodStats(): {
  readonly visible: number;
  readonly culled: number;
  readonly total: number;
} {
  return {
    visible: detailLodStatsVisible,
    culled: detailLodStatsCulled,
    total: detailLodChunks.length,
  };
}

/**
 * Zero-allocation per-frame visibility pass over all registered Tier-1 district detail groups.
 * Preserves 100% of Tier-0 architectural shells/skylines while culling distant sub-meter props & trim.
 */
export function updateAllDetailLods(playerPos: THREE.Vector3, vrMode: boolean): void {
  if (forceAllDetailsVisible) return;

  const baseEnter = vrMode ? VR_DETAIL_ENTER_DIST : DESKTOP_DETAIL_ENTER_DIST;
  const baseExit = vrMode ? VR_DETAIL_EXIT_DIST : DESKTOP_DETAIL_EXIT_DIST;
  const px = playerPos.x;
  const pz = playerPos.z;

  let visCount = 0;
  let cullCount = 0;

  for (let i = 0; i < detailLodChunks.length; i++) {
    const c = detailLodChunks[i];

    // Check if an ancestor group (e.g. PortalCuller interior or inactive era) is already hidden
    let anc: THREE.Object3D | null = c.ownerGroup;
    let ancestorHidden = false;
    while (anc) {
      if (!anc.visible) {
        ancestorHidden = true;
        break;
      }
      anc = anc.parent;
    }
    if (ancestorHidden) {
      cullCount++;
      continue;
    }

    const enterD = baseEnter * c.distScale;
    const exitD = baseExit * c.distScale;
    const thresh = c.visible ? exitD : enterD;

    const e = c.ownerGroup.matrixWorld.elements;
    const isTransformed =
      Math.abs(e[12]) > 0.01 || Math.abs(e[14]) > 0.01 || e[0] < 0.9999;

    let show: boolean;
    if (isTransformed) {
      // Dynamic / parent-translated group (e.g. moored or sailing harbor vessels)
      const wx = e[0] * c.localCenterX + e[8] * c.localCenterZ + e[12];
      const wz = e[2] * c.localCenterX + e[10] * c.localCenterZ + e[14];
      const dx = px - wx;
      const dz = pz - wz;
      const limit = thresh + c.halfRadiusXZ;
      show = dx * dx + dz * dz <= limit * limit;
    } else {
      const dx = px < c.minX ? c.minX - px : px > c.maxX ? px - c.maxX : 0;
      const dz = pz < c.minZ ? c.minZ - pz : pz > c.maxZ ? pz - c.maxZ : 0;
      show = dx * dx + dz * dz <= thresh * thresh;
    }

    if (c.visible !== show) {
      c.visible = show;
      c.target.visible = show;
    }
    if (show) visCount++;
    else cullCount++;
  }

  detailLodStatsVisible = visCount;
  detailLodStatsCulled = cullCount;
}

function isGlowingMaterial(mat: THREE.Material): boolean {
  if (mat instanceof THREE.MeshStandardMaterial) {
    return mat.emissiveIntensity > 0.38;
  }
  return mat instanceof THREE.MeshBasicMaterial;
}

function isShellDimensions(dx: number, dy: number, dz: number): boolean {
  let d1 = dx;
  let d2 = dy;
  if (d1 > d2) {
    const t = d1;
    d1 = d2;
    d2 = t;
  }
  if (dz > d2) {
    d1 = d2;
    d2 = dz;
  } else if (dz > d1) {
    d1 = dz;
  }
  // Structural / skyline pieces (> 2.45m span or > 0.72m cross-section) stay in Tier 0 shellGroup
  return d2 > 2.45 || d1 > 0.72;
}

function computeGeometryBounds(geo: THREE.BufferGeometry): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
} {
  const pos = geo.attributes.position;
  const vertCount = pos ? pos.count : 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let v = 0; v < vertCount; v++) {
    const px = pos.getX(v);
    const py = pos.getY(v);
    const pz = pos.getZ(v);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function normalizeForMerge(raw: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  geo.applyMatrix4(matrix);
  // Ensure consistent attributes (position, normal, uv) across all merged primitives
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Reusable procedural geometry, collision, and static mesh batching helper.
 * Call `flush()` after adding static parts to merge all single-material geometries
 * per material bucket into minimal draw-calls.
 */
export class WorldBuilder {
  public readonly group: THREE.Group;
  public readonly shellGroup: THREE.Group;
  public readonly detailGroup: THREE.Group;
  private readonly colliders: AABB[];
  private readonly solidVehicleColliders: AABB[];
  private readonly worldMeshes: THREE.Object3D[];
  private readonly shellBuckets = new Map<string, StaticBatchBucket>();
  private readonly detailBuckets = new Map<string, StaticBatchBucket>();
  private readonly extraDetailBounds = {
    hasAny: false,
    minX: Infinity,
    maxX: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  };
  private defaultTier: LodTier | 'auto' = 'auto';
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpAnchorMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpEuler = new THREE.Euler();
  private readonly editableKeyCounts = new Map<string, number>();
  private activeEditableScope: ActiveEditableScope | null = null;

  constructor(ctx: BuildKitContext, name: string, parent?: THREE.Object3D) {
    this.group = new THREE.Group();
    this.group.name = name;
    this.shellGroup = new THREE.Group();
    this.shellGroup.name = `${name}:shell`;
    this.detailGroup = new THREE.Group();
    this.detailGroup.name = `${name}:detail`;
    this.group.add(this.shellGroup, this.detailGroup);
    (parent ?? ctx.scene).add(this.group);
    this.colliders = ctx.colliders;
    this.solidVehicleColliders = ctx.solidVehicleColliders;
    this.worldMeshes = ctx.worldMeshes;
  }

  public setDefaultTier(tier: LodTier | 'auto'): void {
    this.defaultTier = tier;
  }

  public expandDetailBounds(x: number, z: number, pad = 1.0): void {
    this.extraDetailBounds.hasAny = true;
    if (x - pad < this.extraDetailBounds.minX) this.extraDetailBounds.minX = x - pad;
    if (x + pad > this.extraDetailBounds.maxX) this.extraDetailBounds.maxX = x + pad;
    if (z - pad < this.extraDetailBounds.minZ) this.extraDetailBounds.minZ = z - pad;
    if (z + pad > this.extraDetailBounds.maxZ) this.extraDetailBounds.maxZ = z + pad;
  }

  /**
   * Wraps a logical prop or object build call in a deterministic editable scope.
   * - Normal game / VR mode: applies any saved override from `world-overrides.json`
   *   directly to batched geometry and colliders (zero extra draw calls), or skips
   *   the object completely if `deleted: true`.
   * - Desktop Editor mode: emits an individual `THREE.Group` pivoted at the anchor
   *   so raycasting and `TransformControls` can select and move it directly.
   */
  public editable(key: string, opts: EditableScopeOptions, buildFn: () => void): void {
    if (this.activeEditableScope !== null) {
      buildFn();
      return;
    }
    const count = this.editableKeyCounts.get(key) ?? 0;
    this.editableKeyCounts.set(key, count + 1);
    const id = opts.explicitId ?? `${this.group.name}:${key}#${count}`;
    const label = opts.label ?? key;
    const override = getWorldOverride(id);
    const prevScope = this.activeEditableScope;

    if (!isEditorBuildMode()) {
      if (override?.deleted === true) {
        return;
      }
      let matrix: THREE.Matrix4 | null = null;
      if (override) {
        const composed = new THREE.Matrix4();
        if (composeOverrideMatrix(opts.anchorX, opts.anchorY, opts.anchorZ, override, composed)) {
          matrix = composed;
        }
      }
      this.activeEditableScope = {
        id,
        label,
        anchorX: opts.anchorX,
        anchorY: opts.anchorY,
        anchorZ: opts.anchorZ,
        matrix,
        editorGroup: null,
      };
      try {
        buildFn();
      } finally {
        this.activeEditableScope = prevScope;
      }
      return;
    }

    const editorGroup = new THREE.Group();
    editorGroup.name = `editable:${id}`;
    editorGroup.userData.editorId = id;
    editorGroup.userData.editorLabel = label;
    editorGroup.position.set(
      opts.anchorX + (override?.dx ?? 0),
      opts.anchorY + (override?.dy ?? 0),
      opts.anchorZ + (override?.dz ?? 0)
    );
    editorGroup.rotation.set(override?.rotX ?? 0, override?.rotY ?? 0, override?.rotZ ?? 0);
    editorGroup.scale.set(override?.scaleX ?? 1, override?.scaleY ?? 1, override?.scaleZ ?? 1);
    editorGroup.visible = !(override?.deleted === true);
    this.group.add(editorGroup);

    this.activeEditableScope = {
      id,
      label,
      anchorX: opts.anchorX,
      anchorY: opts.anchorY,
      anchorZ: opts.anchorZ,
      matrix: null,
      editorGroup,
    };
    try {
      buildFn();
    } finally {
      this.activeEditableScope = prevScope;
    }

    registerEditableObject({
      id,
      label,
      builderName: this.group.name,
      anchor: new THREE.Vector3(opts.anchorX, opts.anchorY, opts.anchorZ),
      group: editorGroup,
    });
  }

  /**
   * Builds a catalog prop placed via the Desktop Editor (`placed-props.json`).
   * - Normal game / VR mode: transforms all geometry & colliders to the entry's world pose
   *   and merges them into the static batches on `flush()`.
   * - Desktop Editor mode: creates an individual `THREE.Group` so it can be selected, moved,
   *   duplicated, or deleted live.
   */
  public placeCatalogEntry(
    entry: PlacedPropEntry,
    label: string,
    buildFn: () => void
  ): EditableObjectRecord | null {
    const prevScope = this.activeEditableScope;
    const scale = entry.scale ?? 1;

    if (!isEditorBuildMode()) {
      const mat = new THREE.Matrix4();
      this.tmpPos.set(entry.x, entry.y, entry.z);
      this.tmpEuler.set(entry.rotX ?? 0, entry.rotY ?? 0, entry.rotZ ?? 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.set(scale, scale, scale);
      mat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.tmpScale.set(1, 1, 1);

      this.activeEditableScope = {
        id: entry.id,
        label,
        anchorX: 0,
        anchorY: 0,
        anchorZ: 0,
        matrix: mat,
        editorGroup: null,
      };
      try {
        buildFn();
      } finally {
        this.activeEditableScope = prevScope;
      }
      return null;
    }

    const editorGroup = new THREE.Group();
    editorGroup.name = `placed:${entry.id}`;
    editorGroup.userData.editorId = entry.id;
    editorGroup.userData.editorLabel = label;
    editorGroup.userData.isPlacedProp = true;
    editorGroup.position.set(entry.x, entry.y, entry.z);
    editorGroup.rotation.set(entry.rotX ?? 0, entry.rotY ?? 0, entry.rotZ ?? 0);
    editorGroup.scale.set(scale, scale, scale);
    this.group.add(editorGroup);

    this.activeEditableScope = {
      id: entry.id,
      label,
      anchorX: 0,
      anchorY: 0,
      anchorZ: 0,
      matrix: null,
      editorGroup,
    };
    try {
      buildFn();
    } finally {
      this.activeEditableScope = prevScope;
    }

    const record: EditableObjectRecord = {
      id: entry.id,
      label,
      builderName: 'Prop-Katalog',
      anchor: new THREE.Vector3(0, 0, 0),
      group: editorGroup,
      isPlacedProp: true,
      propType: entry.type,
    };
    registerEditableObject(record);
    return record;
  }

  /**
   * Attaches a custom unbatched Object3D (e.g. a small prop group) so it respects
   * any active `editable(...)` scope in both normal game mode and desktop editor mode.
   */
  public addEditableObject(obj: THREE.Object3D, tier: LodTier = 'detail'): void {
    const scope = this.activeEditableScope;
    if (scope?.editorGroup) {
      obj.position.x -= scope.anchorX;
      obj.position.y -= scope.anchorY;
      obj.position.z -= scope.anchorZ;
      obj.traverse((child) => {
        child.userData.editorId = scope.id;
      });
      scope.editorGroup.add(obj);
      return;
    }
    if (scope?.matrix) {
      obj.updateMatrix();
      obj.matrix.premultiply(scope.matrix);
      obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
    }
    if (tier === 'detail') {
      this.detailGroup.add(obj);
    } else {
      this.shellGroup.add(obj);
    }
  }

  public addCollider(box: AABB): void {
    const scopeMatrix = this.activeEditableScope?.matrix;
    this.colliders.push(scopeMatrix ? transformAabbByMatrix(box, scopeMatrix) : box);
  }

  public addVehicleCollider(box: AABB): void {
    const scopeMatrix = this.activeEditableScope?.matrix;
    this.solidVehicleColliders.push(scopeMatrix ? transformAabbByMatrix(box, scopeMatrix) : box);
  }

  /**
   * Queues a static BufferGeometry into the material batcher for merging on `flush()`.
   */
  public addStaticGeometry(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: {
      rotX?: number;
      rotY?: number;
      rotZ?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      cameraBlock?: boolean;
      tag?: string;
      isInteriorSlab?: boolean;
      tier?: LodTier;
    }
  ): void {
    const receiveShadow = opts?.receiveShadow ?? true;
    const cameraBlock = opts?.cameraBlock ?? false;
    const isInteriorSlab = opts?.isInteriorSlab ?? false;

    this.tmpPos.set(x, y, z);
    this.tmpEuler.set(opts?.rotX ?? 0, opts?.rotY ?? 0, opts?.rotZ ?? 0);
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

    const scope = this.activeEditableScope;
    if (scope?.editorGroup) {
      this.tmpAnchorMatrix.makeTranslation(-scope.anchorX, -scope.anchorY, -scope.anchorZ);
      this.tmpMatrix.premultiply(this.tmpAnchorMatrix);
      const localGeo = normalizeForMerge(geo, this.tmpMatrix);
      geo.dispose();
      const mesh = new THREE.Mesh(localGeo, mat);
      mesh.name = opts?.tag ? `${this.group.name}:${opts.tag}` : this.group.name;
      mesh.castShadow = opts?.castShadow ?? true;
      mesh.receiveShadow = receiveShadow;
      mesh.userData.editorId = scope.id;
      scope.editorGroup.add(mesh);
      return;
    }

    if (scope?.matrix) {
      this.tmpMatrix.premultiply(scope.matrix);
    }

    const normalized = normalizeForMerge(geo, this.tmpMatrix);
    geo.dispose();
    const b = computeGeometryBounds(normalized);
    const dx = Math.max(0, b.maxX - b.minX);
    const dy = Math.max(0, b.maxY - b.minY);
    const dz = Math.max(0, b.maxZ - b.minZ);
    const maxDim = Math.max(dx, dy, dz);

    let resolvedTier: LodTier;
    const explicitTier = opts?.tier ?? (this.defaultTier !== 'auto' ? this.defaultTier : undefined);
    if (explicitTier) {
      resolvedTier = cameraBlock || isInteriorSlab ? 'shell' : explicitTier;
    } else if (
      cameraBlock ||
      isInteriorSlab ||
      opts?.tag === 'stairs' ||
      opts?.tag === 'pier-step' ||
      isGlowingMaterial(mat) ||
      isShellDimensions(dx, dy, dz)
    ) {
      resolvedTier = 'shell';
    } else {
      resolvedTier = 'detail';
    }

    // Sub-85cm clutter items in detailGroup skip sun shadow-map casting to halve shadow vertex load
    const castShadow =
      resolvedTier === 'detail' && maxDim < 0.85 ? false : (opts?.castShadow ?? true);

    const targetMap = resolvedTier === 'detail' ? this.detailBuckets : this.shellBuckets;
    const key = `${mat.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}|${cameraBlock ? 1 : 0}`;
    let bucket = targetMap.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow,
        receiveShadow,
        cameraBlock,
        parts: [],
      };
      targetMap.set(key, bucket);
    }

    const isAxisAligned =
      !scope?.matrix &&
      Math.abs(opts?.rotX ?? 0) < 1e-4 &&
      Math.abs(opts?.rotY ?? 0) < 1e-4 &&
      Math.abs(opts?.rotZ ?? 0) < 1e-4;
    const isSolidBox = geo instanceof THREE.BoxGeometry && isAxisAligned && !mat.transparent;
    const label = opts?.tag ? `${this.group.name}:${opts.tag}` : this.group.name;
    bucket.parts.push({
      geometry: normalized,
      label,
      isInteriorSlab,
      isSolidBox,
      minX: b.minX,
      maxX: b.maxX,
      minY: b.minY,
      maxY: b.maxY,
      minZ: b.minZ,
      maxZ: b.maxZ,
    });
  }

  /**
   * Adds a box centered at (x, y, z). Single-material boxes are automatically batched
   * and merged on `flush()` into either `shellGroup` (Tier 0) or `detailGroup` (Tier 1).
   */
  public addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material | THREE.Material[],
    opts?: BoxPlaceOptions
  ): void {
    if (opts?.collidePlayer || opts?.collideVehicle) {
      const box: AABB = {
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        tag: opts.tag ?? this.group.name,
      };
      if (opts.collidePlayer) this.addCollider(box);
      if (opts.collideVehicle) this.addVehicleCollider(box);
    }

    const geo = new THREE.BoxGeometry(w, h, d);
    if (!Array.isArray(mat)) {
      this.addStaticGeometry(geo, mat, x, y, z, {
        castShadow: opts?.castShadow,
        receiveShadow: opts?.receiveShadow,
        cameraBlock: opts?.cameraBlock,
        tag: opts?.tag,
        tier: opts?.tier,
      });
      return;
    }

    // Multi-material boxes stay individual meshes, assigned to shellGroup or detailGroup
    const explicitTier = opts?.tier ?? (this.defaultTier !== 'auto' ? this.defaultTier : undefined);
    const anyGlowing = mat.some(isGlowingMaterial);
    const resolvedTier: LodTier =
      opts?.cameraBlock
        ? 'shell'
        : explicitTier ?? (anyGlowing || isShellDimensions(w, h, d) ? 'shell' : 'detail');

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = opts?.tag ? `${this.group.name}:${opts.tag}` : this.group.name;
    mesh.castShadow =
      resolvedTier === 'detail' && Math.max(w, h, d) < 0.85 ? false : (opts?.castShadow ?? true);
    mesh.receiveShadow = opts?.receiveShadow ?? true;

    const scope = this.activeEditableScope;
    if (scope?.editorGroup) {
      mesh.position.set(x - scope.anchorX, y - scope.anchorY, z - scope.anchorZ);
      mesh.userData.editorId = scope.id;
      scope.editorGroup.add(mesh);
      return;
    }

    mesh.position.set(x, y, z);
    if (scope?.matrix) {
      mesh.updateMatrix();
      mesh.matrix.premultiply(scope.matrix);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    }
    if (resolvedTier === 'detail') {
      this.detailGroup.add(mesh);
      this.expandDetailBounds(mesh.position.x, mesh.position.z, Math.max(w, d) * 0.5);
    } else {
      this.shellGroup.add(mesh);
    }

    if (opts?.cameraBlock) {
      this.worldMeshes.push(mesh);
    }
  }

  /**
   * Grounded box placement: bottom face sits strictly flush on `surfaceY` (prevents floating props).
   */
  public placeBoxOn(
    w: number,
    h: number,
    d: number,
    x: number,
    surfaceY: number,
    z: number,
    mat: THREE.Material | THREE.Material[],
    opts?: BoxPlaceOptions
  ): void {
    this.addBox(w, h, d, x, surfaceY + h * 0.5, z, mat, opts);
  }

  /**
   * Interior floor or ceiling slab with `receiveShadow = false` to prevent shadow acne.
   */
  public addInteriorSlab(
    w: number,
    h: number,
    d: number,
    x: number,
    surfaceY: number,
    z: number,
    mat: THREE.Material,
    collidePlayer = false,
    tag?: string
  ): void {
    const slabTag = tag ?? 'interior-slab';
    if (collidePlayer) {
      this.addCollider({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: surfaceY,
        maxY: surfaceY + h,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        tag: slabTag,
      });
    }
    this.addStaticGeometry(new THREE.BoxGeometry(w, h, d), mat, x, surfaceY + h * 0.5, z, {
      castShadow: false,
      receiveShadow: false,
      tag: slabTag,
      isInteriorSlab: true,
    });
  }

  /**
   * Floor decal / inlay automatically offset +0.02 m above `surfaceY` to prevent Z-fighting.
   */
  public addFloorDecal(
    w: number,
    d: number,
    x: number,
    surfaceY: number,
    z: number,
    mat: THREE.Material
  ): void {
    const geo = new THREE.PlaneGeometry(w, d);
    this.addStaticGeometry(geo, mat, x, surfaceY + 0.02, z, {
      rotX: -Math.PI * 0.5,
      castShadow: false,
      receiveShadow: true,
      tag: 'floor-decal',
    });
  }

  /**
   * Builds a guaranteed-walkable staircase (auto-computes step count so every rise <= 0.24 m).
   */
  public addStairs(opts: StaircaseOptions): void {
    const totalRise = Math.max(0.04, opts.toY - opts.fromY);
    const steps = Math.max(1, Math.ceil(totalRise / 0.22));
    const stepH = totalRise / steps;
    const stepD = opts.totalDepth / steps;

    for (let i = 0; i < steps; i++) {
      const topY = opts.fromY + (i + 1) * stepH;
      const runDepth = opts.totalDepth - i * stepD;
      const centerOffset = (opts.totalDepth - runDepth) * 0.5;

      let sx = opts.x;
      let sz = opts.z;
      let wX = opts.width;
      let wZ = runDepth;

      if (opts.climbDir === '-X' || opts.climbDir === '+X') {
        const dir = opts.climbDir === '-X' ? -1 : 1;
        sx = opts.x + dir * centerOffset;
        wX = runDepth;
        wZ = opts.width;
      } else {
        const dir = opts.climbDir === '-Z' ? -1 : 1;
        sz = opts.z + dir * centerOffset;
      }

      this.placeBoxOn(wX, stepH, wZ, sx, topY - stepH, sz, opts.stepMat, {
        collidePlayer: true,
        tag: opts.tag ?? 'stairs',
      });

      if (opts.lipMat) {
        const lipThick = 0.03;
        let lx = sx;
        let lz = sz;
        let lwX = wX;
        let lwZ = wZ;
        if (opts.climbDir === '-X') {
          lx = sx + wX * 0.5 + lipThick * 0.5;
          lwX = lipThick;
        } else if (opts.climbDir === '+X') {
          lx = sx - wX * 0.5 - lipThick * 0.5;
          lwX = lipThick;
        } else if (opts.climbDir === '-Z') {
          lz = sz + wZ * 0.5 + lipThick * 0.5;
          lwZ = lipThick;
        } else {
          lz = sz - wZ * 0.5 - lipThick * 0.5;
          lwZ = lipThick;
        }
        this.addBox(lwX, 0.04, lwZ, lx, topY - 0.02, lz, opts.lipMat, {
          castShadow: false,
          tag: 'stair-lip',
          tier: 'detail',
        });
      }
    }
  }

  /**
   * Adds a recessed architectural window with frame, dark glass, optional center mullion, and sill.
   */
  public addRecessedWindow(opts: RecessedWindowOptions): void {
    const alongX = opts.facing === '+Z' || opts.facing === '-Z';
    const sign = opts.facing === '+X' || opts.facing === '+Z' ? 1 : -1;
    const frameDepth = 0.08;
    const glassOffset = sign * 0.1;

    if (alongX) {
      this.addBox(opts.width, opts.height, frameDepth, opts.x, opts.y, opts.z + sign * 0.04, opts.frameMat, {
        castShadow: false,
        tag: 'win-frame',
        tier: 'detail',
      });
      this.addBox(opts.width - 0.24, opts.height - 0.22, 0.04, opts.x, opts.y, opts.z + glassOffset, opts.glassMat, {
        castShadow: false,
        tag: 'win-glass',
        tier: 'shell',
      });
      if (opts.hasMullion) {
        this.addBox(0.08, opts.height - 0.26, 0.04, opts.x, opts.y, opts.z + sign * 0.145, opts.frameMat, {
          castShadow: false,
          tag: 'win-mullion',
          tier: 'detail',
        });
      }
      if (opts.sillMat) {
        this.addBox(
          opts.width + 0.28,
          0.16,
          0.34,
          opts.x,
          opts.y - opts.height * 0.5 - 0.085,
          opts.z + sign * 0.17,
          opts.sillMat,
          { castShadow: false, tag: 'win-sill', tier: 'detail' }
        );
      }
    } else {
      this.addBox(frameDepth, opts.height, opts.width, opts.x + sign * 0.04, opts.y, opts.z, opts.frameMat, {
        castShadow: false,
        tag: 'win-frame',
        tier: 'detail',
      });
      this.addBox(0.04, opts.height - 0.22, opts.width - 0.24, opts.x + glassOffset, opts.y, opts.z, opts.glassMat, {
        castShadow: false,
        tag: 'win-glass',
        tier: 'shell',
      });
      if (opts.hasMullion) {
        this.addBox(0.04, opts.height - 0.26, 0.08, opts.x + sign * 0.145, opts.y, opts.z, opts.frameMat, {
          castShadow: false,
          tag: 'win-mullion',
          tier: 'detail',
        });
      }
      if (opts.sillMat) {
        this.addBox(
          0.34,
          0.16,
          opts.width + 0.28,
          opts.x + sign * 0.17,
          opts.y - opts.height * 0.5 - 0.085,
          opts.z,
          opts.sillMat,
          { castShadow: false, tag: 'win-sill', tier: 'detail' }
        );
      }
    }
  }

  private emitBucketMap(
    buckets: Iterable<StaticBatchBucket>,
    targetGroup: THREE.Group
  ): { minX: number; maxX: number; minZ: number; maxZ: number; hasMeshes: boolean } {
    let gMinX = Infinity;
    let gMaxX = -Infinity;
    let gMinZ = Infinity;
    let gMaxZ = -Infinity;
    let hasMeshes = false;

    for (const bucket of buckets) {
      if (bucket.parts.length === 0) continue;
      const geometries: THREE.BufferGeometry[] = [];
      const auditParts: AuditPartMeta[] = [];
      let triCursor = 0;

      for (let i = 0; i < bucket.parts.length; i++) {
        const part = bucket.parts[i];
        const pos = part.geometry.attributes.position;
        const vertCount = pos ? pos.count : 0;
        const triCount = Math.floor(vertCount / 3);
        if (part.minX < gMinX) gMinX = part.minX;
        if (part.maxX > gMaxX) gMaxX = part.maxX;
        if (part.minZ < gMinZ) gMinZ = part.minZ;
        if (part.maxZ > gMaxZ) gMaxZ = part.maxZ;

        if (triCount > 0 && Number.isFinite(part.minX)) {
          auditParts.push({
            label: part.label,
            startTri: triCursor,
            endTri: triCursor + triCount,
            minX: part.minX,
            maxX: part.maxX,
            minY: part.minY,
            maxY: part.maxY,
            minZ: part.minZ,
            maxZ: part.maxZ,
            isInteriorSlab: part.isInteriorSlab,
            isSolidBox: part.isSolidBox,
          });
        }
        triCursor += triCount;
        geometries.push(part.geometry);
      }

      const merged =
        geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);

      if (merged) {
        const mesh = new THREE.Mesh(merged, bucket.material);
        mesh.name = `${this.group.name}:batch`;
        mesh.castShadow = bucket.castShadow;
        mesh.receiveShadow = bucket.receiveShadow;
        setAuditParts(mesh, auditParts);
        targetGroup.add(mesh);
        hasMeshes = true;
        if (bucket.cameraBlock) {
          this.worldMeshes.push(mesh);
        }
      }

      if (geometries.length > 1) {
        for (const g of geometries) g.dispose();
      }
    }

    return { minX: gMinX, maxX: gMaxX, minZ: gMinZ, maxZ: gMaxZ, hasMeshes };
  }

  /**
   * Merges all queued static geometries into `shellGroup` (Tier 0 — always visible)
   * and `detailGroup` (Tier 1 — distance-culled in VR & Desktop; spatial-chunked for mega-districts).
   */
  public flush(): void {
    this.emitBucketMap(this.shellBuckets.values(), this.shellGroup);
    this.shellBuckets.clear();

    // Measure overall detail span to decide whether to sub-chunk large districts (e.g. Harbor)
    let dMinX = this.extraDetailBounds.hasAny ? this.extraDetailBounds.minX : Infinity;
    let dMaxX = this.extraDetailBounds.hasAny ? this.extraDetailBounds.maxX : -Infinity;
    let dMinZ = this.extraDetailBounds.hasAny ? this.extraDetailBounds.minZ : Infinity;
    let dMaxZ = this.extraDetailBounds.hasAny ? this.extraDetailBounds.maxZ : -Infinity;
    let totalDetailParts = 0;

    for (const bucket of this.detailBuckets.values()) {
      for (let i = 0; i < bucket.parts.length; i++) {
        const p = bucket.parts[i];
        if (p.minX < dMinX) dMinX = p.minX;
        if (p.maxX > dMaxX) dMaxX = p.maxX;
        if (p.minZ < dMinZ) dMinZ = p.minZ;
        if (p.maxZ > dMaxZ) dMaxZ = p.maxZ;
        totalDetailParts++;
      }
    }

    const spanX = dMaxX - dMinX;
    const spanZ = dMaxZ - dMinZ;
    const shouldSubChunk =
      totalDetailParts > 0 &&
      !this.extraDetailBounds.hasAny &&
      (spanX > LARGE_DISTRICT_SPLIT_SPAN || spanZ > LARGE_DISTRICT_SPLIT_SPAN);

    if (shouldSubChunk) {
      const cellBuckets = new Map<string, Map<string, StaticBatchBucket>>();
      for (const [bKey, bucket] of this.detailBuckets.entries()) {
        for (let i = 0; i < bucket.parts.length; i++) {
          const part = bucket.parts[i];
          const cx = Math.floor(((part.minX + part.maxX) * 0.5 - dMinX) / DETAIL_CHUNK_SIZE);
          const cz = Math.floor(((part.minZ + part.maxZ) * 0.5 - dMinZ) / DETAIL_CHUNK_SIZE);
          const cellKey = `${cx},${cz}`;
          let subMap = cellBuckets.get(cellKey);
          if (!subMap) {
            subMap = new Map<string, StaticBatchBucket>();
            cellBuckets.set(cellKey, subMap);
          }
          let subBucket = subMap.get(bKey);
          if (!subBucket) {
            subBucket = {
              material: bucket.material,
              castShadow: bucket.castShadow,
              receiveShadow: bucket.receiveShadow,
              cameraBlock: bucket.cameraBlock,
              parts: [],
            };
            subMap.set(bKey, subBucket);
          }
          subBucket.parts.push(part);
        }
      }

      for (const [cellKey, subMap] of cellBuckets.entries()) {
        const chunkGroup = new THREE.Group();
        chunkGroup.name = `${this.group.name}:detail:${cellKey}`;
        this.detailGroup.add(chunkGroup);
        const res = this.emitBucketMap(subMap.values(), chunkGroup);
        if (res.hasMeshes && Number.isFinite(res.minX)) {
          registerDetailLodGroup(chunkGroup, res, 1.0, this.group);
        }
      }
    } else {
      const res = this.emitBucketMap(this.detailBuckets.values(), this.detailGroup);
      const finalMinX = Math.min(res.minX, dMinX);
      const finalMaxX = Math.max(res.maxX, dMaxX);
      const finalMinZ = Math.min(res.minZ, dMinZ);
      const finalMaxZ = Math.max(res.maxZ, dMaxZ);
      if ((res.hasMeshes || this.detailGroup.children.length > 0) && Number.isFinite(finalMinX)) {
        registerDetailLodGroup(
          this.detailGroup,
          { minX: finalMinX, maxX: finalMaxX, minZ: finalMinZ, maxZ: finalMaxZ },
          1.0,
          this.group
        );
      }
    }

    this.detailBuckets.clear();
  }
}
