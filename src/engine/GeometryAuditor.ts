import * as THREE from 'three';
import {
  getAuditParts,
  isAuditSkipped,
  isWorldRoot,
  type AuditPartMeta,
} from './GeometryProvenance';
import {
  AUDIT_MARKER_GROUP_NAME,
  AuditMarkerVisualizer,
  formatAuditReportMarkdown,
  logAuditReportToConsole,
} from './GeometryAuditVisualizer';
import type { World } from '../types';

export { AuditMarkerVisualizer, formatAuditReportMarkdown, logAuditReportToConsole };

export type AuditFindingCategory = 'z-fighting' | 'shadow-acne';
export type AuditSeverity = 'critical' | 'warning';

export interface AuditFinding {
  readonly id: string;
  readonly category: AuditFindingCategory;
  readonly severity: AuditSeverity;
  readonly rule: string;
  readonly partA: string;
  readonly partB: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly zone: string;
  readonly gapMeters: number;
  readonly overlapAreaM2: number;
  readonly normal: readonly [number, number, number];
  readonly extentX: number;
  readonly extentY: number;
  readonly extentZ: number;
  readonly summary: string;
  readonly recommendation: string;
}

export interface GeometryAuditReport {
  readonly durationMs: number;
  readonly scannedMeshes: number;
  readonly scannedTriangles: number;
  readonly scannedParts: number;
  readonly criticalCount: number;
  readonly warningCount: number;
  readonly findings: readonly AuditFinding[];
}

interface ExtractedTriangle {
  readonly partId: number;
  readonly partLabel: string;
  readonly partHeightY: number;
  readonly materialUuid: string;
  readonly hasTexture: boolean;
  readonly polygonOffsetFactor: number;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly isInteriorSlab: boolean;
  readonly ax: number;
  readonly ay: number;
  readonly az: number;
  readonly bx: number;
  readonly by: number;
  readonly bz: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly planeD: number;
  readonly area: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

interface PartVolumeRecord {
  readonly partId: number;
  readonly label: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly isInteriorSlab: boolean;
  readonly isSolidBox: boolean;
}

interface ClusterAccumulator {
  category: AuditFindingCategory;
  severity: AuditSeverity;
  rule: string;
  partA: string;
  partB: string;
  nx: number;
  ny: number;
  nz: number;
  minGap: number;
  totalArea: number;
  weightedX: number;
  weightedY: number;
  weightedZ: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  summary: string;
  recommendation: string;
}

const MIN_TRI_AREA_M2 = 0.01;
const MIN_OVERLAP_AREA_M2 = 0.015;
const EDGE_TOUCH_INSET_M = 0.004;
const ZFIGHT_CRITICAL_GAP_M = 0.004;
const ZFIGHT_MAX_GAP_M = 0.014;
const NORMAL_DOT_MIN = 0.9992;
const GRID_CELL_SIZE = 8.0;
const INV_GRID_CELL = 1.0 / GRID_CELL_SIZE;

function findAuditPartForTri(
  parts: readonly AuditPartMeta[],
  triIndex: number
): { index: number; meta: AuditPartMeta } | null {
  let lo = 0;
  let hi = parts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = parts[mid];
    if (triIndex < p.startTri) hi = mid - 1;
    else if (triIndex >= p.endTri) lo = mid + 1;
    else return { index: mid, meta: p };
  }
  return null;
}

function resolveHierarchyLabel(obj: THREE.Object3D): string {
  const names: string[] = [];
  let cur: THREE.Object3D | null = obj;
  while (cur && !(cur instanceof THREE.Scene)) {
    if (cur.name && !cur.name.endsWith(':batch')) {
      names.unshift(cur.name);
    } else if (cur.name) {
      const prefix = cur.name.slice(0, -6);
      if (prefix && names[0] !== prefix) names.unshift(prefix);
    }
    cur = cur.parent;
  }
  return names.length > 0 ? names.join('/') : `${obj.type}#${obj.id}`;
}

function materialHasTexture(mat: THREE.Material): boolean {
  if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial) {
    return Boolean(mat.map || ('emissiveMap' in mat && mat.emissiveMap));
  }
  return mat instanceof THREE.ShaderMaterial;
}

function shouldSkipMaterial(mat: THREE.Material): boolean {
  if (!mat.visible || !mat.colorWrite || !mat.depthWrite || !mat.depthTest) return true;
  if (mat instanceof THREE.ShaderMaterial) {
    if ('uWaterlineX' in mat.uniforms || 'uZenithColor' in mat.uniforms) return true;
  }
  return false;
}

function resolveTriangleMaterial(
  geo: THREE.BufferGeometry,
  matOrArr: THREE.Material | THREE.Material[],
  vertStart: number
): THREE.Material | null {
  if (!Array.isArray(matOrArr)) return matOrArr;
  for (let g = 0; g < geo.groups.length; g++) {
    const grp = geo.groups[g];
    if (vertStart >= grp.start && vertStart < grp.start + grp.count) {
      return matOrArr[grp.materialIndex ?? 0] ?? matOrArr[0] ?? null;
    }
  }
  return matOrArr[0] ?? null;
}

function isMatrixAxisAligned(m: THREE.Matrix4): boolean {
  const e = m.elements;
  return (
    Math.abs(e[1]) +
      Math.abs(e[2]) +
      Math.abs(e[4]) +
      Math.abs(e[6]) +
      Math.abs(e[8]) +
      Math.abs(e[9]) <
    1e-4
  );
}

function isMeshMaterialOpaque(matOrArr: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(matOrArr)) {
    return matOrArr.length > 0 && matOrArr.every((m) => !m.transparent && m.visible && m.depthWrite);
  }
  return !matOrArr.transparent && matOrArr.visible && matOrArr.depthWrite;
}

function collectWorldGeometry(scene: THREE.Scene): {
  triangles: ExtractedTriangle[];
  parts: PartVolumeRecord[];
  scannedMeshes: number;
} {
  scene.updateMatrixWorld(true);
  const triangles: ExtractedTriangle[] = [];
  const parts: PartVolumeRecord[] = [];
  const registeredPartIds = new Map<string, number>();
  let nextPartId = 1;
  let scannedMeshes = 0;

  const hasTaggedRoots = scene.children.some((c) => isWorldRoot(c));
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const worldMat = new THREE.Matrix4();
  const instMat = new THREE.Matrix4();
  const localBox = new THREE.Box3();

  const pushTri = (
    partId: number,
    partLabel: string,
    partHeightY: number,
    mat: THREE.Material,
    hasTex: boolean,
    polyFactor: number,
    castShadow: boolean,
    receiveShadow: boolean,
    isInteriorSlab: boolean,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    nx: number,
    ny: number,
    nz: number,
    area: number
  ): void => {
    triangles.push({
      partId,
      partLabel,
      partHeightY,
      materialUuid: mat.uuid,
      hasTexture: hasTex,
      polygonOffsetFactor: polyFactor,
      castShadow,
      receiveShadow,
      isInteriorSlab,
      ax,
      ay,
      az,
      bx,
      by,
      bz,
      cx,
      cy,
      cz,
      nx,
      ny,
      nz,
      planeD: nx * ax + ny * ay + nz * az,
      area,
      minX: Math.min(ax, bx, cx),
      maxX: Math.max(ax, bx, cx),
      minY: Math.min(ay, by, cy),
      maxY: Math.max(ay, by, cy),
      minZ: Math.min(az, bz, cz),
      maxZ: Math.max(az, bz, cz),
    });
  };

  const visitNode = (node: THREE.Object3D): void => {
    if (!node.visible || node.name === AUDIT_MARKER_GROUP_NAME || isAuditSkipped(node)) return;

    if (node instanceof THREE.Mesh) {
      const geo = node.geometry as THREE.BufferGeometry | undefined;
      const pos = geo?.attributes.position;
      if (geo && pos && pos.count >= 3) {
        scannedMeshes++;
        const indexAttr = geo.index;
        const triCount = Math.floor((indexAttr ? indexAttr.count : pos.count) / 3);
        const auditParts = getAuditParts(node);
        const baseLabel = resolveHierarchyLabel(node);
        const isInstanced = node instanceof THREE.InstancedMesh;
        const instanceCount = isInstanced ? node.count : 1;
        const isBoxGeo = geo instanceof THREE.BoxGeometry;
        const isOpaqueMesh = isMeshMaterialOpaque(node.material);
        if (!geo.boundingBox) geo.computeBoundingBox();
        const geoHeight = geo.boundingBox ? geo.boundingBox.max.y - geo.boundingBox.min.y : 1;

        for (let instIdx = 0; instIdx < instanceCount; instIdx++) {
          if (isInstanced) {
            node.getMatrixAt(instIdx, instMat);
            worldMat.multiplyMatrices(node.matrixWorld, instMat);
          } else {
            worldMat.copy(node.matrixWorld);
          }
          const axisAligned = isMatrixAxisAligned(worldMat);
          const scaleY = Math.hypot(worldMat.elements[4], worldMat.elements[5], worldMat.elements[6]);
          const fallbackHeightY = geoHeight * scaleY;

          let meshMinX = Infinity;
          let meshMaxX = -Infinity;
          let meshMinY = Infinity;
          let meshMaxY = -Infinity;
          let meshMinZ = Infinity;
          let meshMaxZ = -Infinity;
          const fallbackKey = isInstanced ? `${node.uuid}#i${instIdx}` : node.uuid;
          const fallbackLabel = isInstanced ? `${baseLabel}#${instIdx}` : baseLabel;
          let fallbackPartId = registeredPartIds.get(fallbackKey);
          if (fallbackPartId === undefined) {
            fallbackPartId = nextPartId++;
            registeredPartIds.set(fallbackKey, fallbackPartId);
          }

          for (let t = 0; t < triCount; t++) {
            const vStart = t * 3;
            const mat = resolveTriangleMaterial(geo, node.material, vStart);
            if (!mat || shouldSkipMaterial(mat)) continue;

            const i0 = indexAttr ? indexAttr.getX(vStart) : vStart;
            const i1 = indexAttr ? indexAttr.getX(vStart + 1) : vStart + 1;
            const i2 = indexAttr ? indexAttr.getX(vStart + 2) : vStart + 2;
            vA.fromBufferAttribute(pos, i0).applyMatrix4(worldMat);
            vB.fromBufferAttribute(pos, i1).applyMatrix4(worldMat);
            vC.fromBufferAttribute(pos, i2).applyMatrix4(worldMat);

            meshMinX = Math.min(meshMinX, vA.x, vB.x, vC.x);
            meshMaxX = Math.max(meshMaxX, vA.x, vB.x, vC.x);
            meshMinY = Math.min(meshMinY, vA.y, vB.y, vC.y);
            meshMaxY = Math.max(meshMaxY, vA.y, vB.y, vC.y);
            meshMinZ = Math.min(meshMinZ, vA.z, vB.z, vC.z);
            meshMaxZ = Math.max(meshMaxZ, vA.z, vB.z, vC.z);

            e1.subVectors(vB, vA);
            e2.subVectors(vC, vA);
            nrm.crossVectors(e1, e2);
            const twiceArea = nrm.length();
            const area = twiceArea * 0.5;
            if (area < MIN_TRI_AREA_M2 || twiceArea < 1e-8) continue;
            nrm.multiplyScalar(1.0 / twiceArea);

            let partId = fallbackPartId;
            let partLabel = fallbackLabel;
            let partHeightY = fallbackHeightY;
            let isInteriorSlab = false;

            if (auditParts && !isInstanced) {
              const found = findAuditPartForTri(auditParts, t);
              if (found) {
                const pKey = `${node.uuid}#p${found.index}`;
                let pid = registeredPartIds.get(pKey);
                const pMinX = found.meta.minX + worldMat.elements[12];
                const pMaxX = found.meta.maxX + worldMat.elements[12];
                const pMinY = found.meta.minY + worldMat.elements[13];
                const pMaxY = found.meta.maxY + worldMat.elements[13];
                const pMinZ = found.meta.minZ + worldMat.elements[14];
                const pMaxZ = found.meta.maxZ + worldMat.elements[14];
                if (pid === undefined) {
                  pid = nextPartId++;
                  registeredPartIds.set(pKey, pid);
                  parts.push({
                    partId: pid,
                    label: found.meta.label,
                    minX: pMinX,
                    maxX: pMaxX,
                    minY: pMinY,
                    maxY: pMaxY,
                    minZ: pMinZ,
                    maxZ: pMaxZ,
                    castShadow: node.castShadow,
                    receiveShadow: node.receiveShadow,
                    isInteriorSlab: found.meta.isInteriorSlab,
                    isSolidBox: found.meta.isSolidBox && axisAligned,
                  });
                }
                partId = pid;
                partLabel = found.meta.label;
                partHeightY = pMaxY - pMinY;
                isInteriorSlab = found.meta.isInteriorSlab;
              }
            }

            const hasTex = materialHasTexture(mat);
            const polyFactor = mat.polygonOffset ? mat.polygonOffsetFactor : 0;

            if (mat.side === THREE.FrontSide || mat.side === THREE.DoubleSide) {
              pushTri(
                partId, partLabel, partHeightY, mat, hasTex, polyFactor,
                node.castShadow, node.receiveShadow, isInteriorSlab,
                vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z,
                nrm.x, nrm.y, nrm.z, area
              );
            }
            if (mat.side === THREE.BackSide || mat.side === THREE.DoubleSide) {
              pushTri(
                partId, partLabel, partHeightY, mat, hasTex, polyFactor,
                node.castShadow, node.receiveShadow, isInteriorSlab,
                vA.x, vA.y, vA.z, vC.x, vC.y, vC.z, vB.x, vB.y, vB.z,
                -nrm.x, -nrm.y, -nrm.z, area
              );
            }
          }

          if (!auditParts && Number.isFinite(meshMinX)) {
            if (isBoxGeo && axisAligned && geo.boundingBox) {
              localBox.copy(geo.boundingBox).applyMatrix4(worldMat);
              meshMinX = localBox.min.x;
              meshMaxX = localBox.max.x;
              meshMinY = localBox.min.y;
              meshMaxY = localBox.max.y;
              meshMinZ = localBox.min.z;
              meshMaxZ = localBox.max.z;
            }
            parts.push({
              partId: fallbackPartId,
              label: fallbackLabel,
              minX: meshMinX,
              maxX: meshMaxX,
              minY: meshMinY,
              maxY: meshMaxY,
              minZ: meshMinZ,
              maxZ: meshMaxZ,
              castShadow: node.castShadow,
              receiveShadow: node.receiveShadow,
              isInteriorSlab: false,
              isSolidBox: isBoxGeo && axisAligned && isOpaqueMesh,
            });
          }
        }
      }
    }

    for (let i = 0; i < node.children.length; i++) visitNode(node.children[i]);
  };

  for (let i = 0; i < scene.children.length; i++) {
    const child = scene.children[i];
    if (hasTaggedRoots && !isWorldRoot(child)) continue;
    visitNode(child);
  }
  return { triangles, parts, scannedMeshes };
}

function computeCoplanarTriangleOverlap(
  t1: ExtractedTriangle,
  t2: ExtractedTriangle,
  outCenter: THREE.Vector3
): number {
  let ux: number;
  let uy: number;
  let uz: number;
  if (Math.abs(t1.ny) < 0.9) {
    const invLen = 1.0 / Math.hypot(-t1.nz, t1.nx);
    ux = -t1.nz * invLen;
    uy = 0;
    uz = t1.nx * invLen;
  } else {
    const invLen = 1.0 / Math.hypot(t1.nz, -t1.ny);
    ux = 0;
    uy = t1.nz * invLen;
    uz = -t1.ny * invLen;
  }
  const vx = t1.ny * uz - t1.nz * uy;
  const vy = t1.nz * ux - t1.nx * uz;
  const vz = t1.nx * uy - t1.ny * ux;

  const ox = t1.ax;
  const oy = t1.ay;
  const oz = t1.az;

  let p1u = (t1.bx - ox) * ux + (t1.by - oy) * uy + (t1.bz - oz) * uz;
  let p1v = (t1.bx - ox) * vx + (t1.by - oy) * vy + (t1.bz - oz) * vz;
  let p2u = (t1.cx - ox) * ux + (t1.cy - oy) * uy + (t1.cz - oz) * uz;
  let p2v = (t1.cx - ox) * vx + (t1.cy - oy) * vy + (t1.cz - oz) * vz;

  const signed2 = p1u * p2v - p1v * p2u;
  if (Math.abs(signed2) < 1e-6) return 0;
  if (signed2 < 0) {
    const tu = p1u;
    const tv = p1v;
    p1u = p2u;
    p1v = p2v;
    p2u = tu;
    p2v = tv;
  }

  const clipEdges: Array<[number, number, number, number]> = [
    [0, 0, p1u, p1v],
    [p1u, p1v, p2u, p2v],
    [p2u, p2v, 0, 0],
  ];

  let polyU = [
    (t2.ax - ox) * ux + (t2.ay - oy) * uy + (t2.az - oz) * uz,
    (t2.bx - ox) * ux + (t2.by - oy) * uy + (t2.bz - oz) * uz,
    (t2.cx - ox) * ux + (t2.cy - oy) * uy + (t2.cz - oz) * uz,
  ];
  let polyV = [
    (t2.ax - ox) * vx + (t2.ay - oy) * vy + (t2.az - oz) * vz,
    (t2.bx - ox) * vx + (t2.by - oy) * vy + (t2.bz - oz) * vz,
    (t2.cx - ox) * vx + (t2.cy - oy) * vy + (t2.cz - oz) * vz,
  ];

  for (let e = 0; e < 3; e++) {
    const [eau, eav, ebu, ebv] = clipEdges[e];
    const edx = ebu - eau;
    const edy = ebv - eav;
    const len = Math.hypot(edx, edy);
    if (len < 1e-6) return 0;
    const inU = -edy / len;
    const inV = edx / len;

    const nextU: number[] = [];
    const nextV: number[] = [];
    const count = polyU.length;
    if (count < 3) return 0;

    for (let i = 0; i < count; i++) {
      const prevIdx = (i + count - 1) % count;
      const su = polyU[prevIdx];
      const sv = polyV[prevIdx];
      const eu = polyU[i];
      const ev = polyV[i];
      const sd = (su - eau) * inU + (sv - eav) * inV - EDGE_TOUCH_INSET_M;
      const ed = (eu - eau) * inU + (ev - eav) * inV - EDGE_TOUCH_INSET_M;

      if (ed >= 0) {
        if (sd < 0) {
          const t = sd / (sd - ed);
          nextU.push(su + (eu - su) * t);
          nextV.push(sv + (ev - sv) * t);
        }
        nextU.push(eu);
        nextV.push(ev);
      } else if (sd >= 0) {
        const t = sd / (sd - ed);
        nextU.push(su + (eu - su) * t);
        nextV.push(sv + (ev - sv) * t);
      }
    }
    polyU = nextU;
    polyV = nextV;
    if (polyU.length < 3) return 0;
  }

  let twicePolyArea = 0;
  let sumU = 0;
  let sumV = 0;
  for (let i = 0; i < polyU.length; i++) {
    const j = (i + 1) % polyU.length;
    const cross = polyU[i] * polyV[j] - polyU[j] * polyV[i];
    twicePolyArea += cross;
    sumU += (polyU[i] + polyU[j]) * cross;
    sumV += (polyV[i] + polyV[j]) * cross;
  }

  const area = Math.abs(twicePolyArea) * 0.5;
  if (area < 1e-5) return 0;

  const inv6A = 1.0 / (3.0 * twicePolyArea);
  const cu = sumU * inv6A;
  const cv = sumV * inv6A;
  const midOffset = (t2.planeD - t1.planeD) * 0.5;

  outCenter.set(
    ox + ux * cu + vx * cv + t1.nx * midOffset,
    oy + uy * cu + vy * cv + t1.ny * midOffset,
    oz + uz * cu + vz * cv + t1.nz * midOffset
  );
  return area;
}

function upsertCluster(
  clusters: Map<string, ClusterAccumulator>,
  key: string,
  init: Omit<
    ClusterAccumulator,
    | 'totalArea'
    | 'weightedX'
    | 'weightedY'
    | 'weightedZ'
    | 'minX'
    | 'maxX'
    | 'minY'
    | 'maxY'
    | 'minZ'
    | 'maxZ'
  >,
  area: number,
  cx: number,
  cy: number,
  cz: number,
  spanPad: number
): void {
  const existing = clusters.get(key);
  if (!existing) {
    clusters.set(key, {
      ...init,
      totalArea: area,
      weightedX: cx * area,
      weightedY: cy * area,
      weightedZ: cz * area,
      minX: cx - spanPad,
      maxX: cx + spanPad,
      minY: cy - spanPad,
      maxY: cy + spanPad,
      minZ: cz - spanPad,
      maxZ: cz + spanPad,
    });
    return;
  }
  if (init.severity === 'critical') existing.severity = 'critical';
  if (init.minGap < existing.minGap) {
    existing.minGap = init.minGap;
    existing.summary = init.summary;
  }
  existing.totalArea += area;
  existing.weightedX += cx * area;
  existing.weightedY += cy * area;
  existing.weightedZ += cz * area;
  existing.minX = Math.min(existing.minX, cx - spanPad);
  existing.maxX = Math.max(existing.maxX, cx + spanPad);
  existing.minY = Math.min(existing.minY, cy - spanPad);
  existing.maxY = Math.max(existing.maxY, cy + spanPad);
  existing.minZ = Math.min(existing.minZ, cz - spanPad);
  existing.maxZ = Math.max(existing.maxZ, cz + spanPad);
}

function buildSolidBoxGrid(parts: readonly PartVolumeRecord[]): Map<string, PartVolumeRecord[]> {
  const grid = new Map<string, PartVolumeRecord[]>();
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.isSolidBox) continue;
    if (p.maxX - p.minX < 0.08 || p.maxY - p.minY < 0.08 || p.maxZ - p.minZ < 0.08) continue;
    const gx0 = Math.floor(p.minX * INV_GRID_CELL);
    const gx1 = Math.floor(p.maxX * INV_GRID_CELL);
    const gz0 = Math.floor(p.minZ * INV_GRID_CELL);
    const gz1 = Math.floor(p.maxZ * INV_GRID_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        let list = grid.get(key);
        if (!list) {
          list = [];
          grid.set(key, list);
        }
        list.push(p);
      }
    }
  }
  return grid;
}

const PROBE_DISTANCES_M = [0.035, 0.14] as const;

function isSurfaceProbeBuried(
  solidGrid: Map<string, PartVolumeRecord[]>,
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
  ignorePartA: number,
  ignorePartB: number
): boolean {
  if (ny < -0.95 && py <= 0.015) return true;

  const margin = 0.012;
  for (let d = 0; d < PROBE_DISTANCES_M.length; d++) {
    const step = PROBE_DISTANCES_M[d];
    const qx = px + nx * step;
    const qy = py + ny * step;
    const qz = pz + nz * step;
    const cell = solidGrid.get(`${Math.floor(qx * INV_GRID_CELL)},${Math.floor(qz * INV_GRID_CELL)}`);
    if (!cell) continue;
    for (let i = 0; i < cell.length; i++) {
      const b = cell[i];
      if (b.partId === ignorePartA || b.partId === ignorePartB) continue;
      if (
        qx > b.minX + margin &&
        qx < b.maxX - margin &&
        qy > b.minY + margin &&
        qy < b.maxY - margin &&
        qz > b.minZ + margin &&
        qz < b.maxZ - margin
      ) {
        return true;
      }
    }
  }
  return false;
}

function detectCoplanarAndSlabIssues(
  triangles: readonly ExtractedTriangle[],
  parts: readonly PartVolumeRecord[],
  clusters: Map<string, ClusterAccumulator>
): void {
  const solidGrid = buildSolidBoxGrid(parts);
  const grid = new Map<string, number[]>();
  const eps = 0.08;

  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    const gx0 = Math.floor((t.minX - eps) * INV_GRID_CELL);
    const gx1 = Math.floor((t.maxX + eps) * INV_GRID_CELL);
    const gz0 = Math.floor((t.minZ - eps) * INV_GRID_CELL);
    const gz1 = Math.floor((t.maxZ + eps) * INV_GRID_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const cellKey = `${gx},${gz}`;
        let bucket = grid.get(cellKey);
        if (!bucket) {
          bucket = [];
          grid.set(cellKey, bucket);
        }
        bucket.push(i);
      }
    }
  }

  const centerScratch = new THREE.Vector3();

  for (const [cellKey, indices] of grid) {
    const commaIdx = cellKey.indexOf(',');
    const cellX = Number(cellKey.slice(0, commaIdx));
    const cellZ = Number(cellKey.slice(commaIdx + 1));
    const count = indices.length;

    for (let a = 0; a < count; a++) {
      const t1 = triangles[indices[a]];

      for (let b = a + 1; b < count; b++) {
        const t2 = triangles[indices[b]];
        if (t1.partId === t2.partId) continue;

        if (
          t1.maxX + eps < t2.minX ||
          t2.maxX + eps < t1.minX ||
          t1.maxY + eps < t2.minY ||
          t2.maxY + eps < t1.minY ||
          t1.maxZ + eps < t2.minZ ||
          t2.maxZ + eps < t1.minZ
        ) {
          continue;
        }

        const ox0 = Math.max(t1.minX - eps, t2.minX - eps);
        const oz0 = Math.max(t1.minZ - eps, t2.minZ - eps);
        if (Math.floor(ox0 * INV_GRID_CELL) !== cellX || Math.floor(oz0 * INV_GRID_CELL) !== cellZ) {
          continue;
        }

        const dot = t1.nx * t2.nx + t1.ny * t2.ny + t1.nz * t2.nz;
        if (dot >= NORMAL_DOT_MIN) {
          const gap = Math.abs(t1.planeD - t2.planeD);
          if (gap <= ZFIGHT_MAX_GAP_M) {
            if (t1.polygonOffsetFactor !== t2.polygonOffsetFactor) continue;
            if (
              !t1.hasTexture &&
              !t2.hasTexture &&
              t1.materialUuid === t2.materialUuid &&
              t1.receiveShadow === t2.receiveShadow &&
              gap < 0.0005
            ) {
              continue;
            }

            const overlap = computeCoplanarTriangleOverlap(t1, t2, centerScratch);
            if (overlap < MIN_OVERLAP_AREA_M2) continue;
            if (
              isSurfaceProbeBuried(
                solidGrid,
                centerScratch.x,
                centerScratch.y,
                centerScratch.z,
                t1.nx,
                t1.ny,
                t1.nz,
                t1.partId,
                t2.partId
              )
            ) {
              continue;
            }

            const [partA, partB] =
              t1.partLabel <= t2.partLabel
                ? [t1.partLabel, t2.partLabel]
                : [t2.partLabel, t1.partLabel];
            const severity: AuditSeverity = gap <= ZFIGHT_CRITICAL_GAP_M ? 'critical' : 'warning';
            const cKey = `zf|${partA}|${partB}|${Math.round(t1.nx * 5)},${Math.round(t1.ny * 5)},${Math.round(t1.nz * 5)}|${Math.round(t1.planeD * 10)}|${Math.floor(centerScratch.x * 0.125)},${Math.floor(centerScratch.z * 0.125)}`;

            upsertCluster(
              clusters,
              cKey,
              {
                category: 'z-fighting',
                severity,
                rule: gap <= ZFIGHT_CRITICAL_GAP_M ? 'coplanar-overlap' : 'near-coplanar-decal',
                partA,
                partB,
                nx: t1.nx,
                ny: t1.ny,
                nz: t1.nz,
                minGap: gap,
                summary: `Koplanare Flächenüberlappung (Abstand ${(gap * 1000).toFixed(1)} mm)`,
                recommendation:
                  'Flächen mindestens >= 0.02 m versetzen (z. B. addFloorDecal) oder überlappendes Volumen kürzen.',
              },
              overlap,
              centerScratch.x,
              centerScratch.y,
              centerScratch.z,
              Math.max(0.18, Math.sqrt(overlap) * 0.5)
            );
          } else if (
            gap < 0.045 &&
            Math.abs(t1.ny) > 0.99 &&
            t1.area >= 1.5 &&
            t2.area >= 1.5 &&
            ((t1.planeD > t2.planeD && t1.castShadow && t2.receiveShadow) ||
              (t2.planeD > t1.planeD && t2.castShadow && t1.receiveShadow))
          ) {
            const overlap = computeCoplanarTriangleOverlap(t1, t2, centerScratch);
            if (overlap >= 1.2) {
              const [partA, partB] =
                t1.partLabel <= t2.partLabel
                  ? [t1.partLabel, t2.partLabel]
                  : [t2.partLabel, t1.partLabel];
              upsertCluster(
                clusters,
                `sa-contact|${partA}|${partB}|${Math.round(centerScratch.y * 4)}`,
                {
                  category: 'shadow-acne',
                  severity: 'warning',
                  rule: 'close-shadow-caster-slab',
                  partA,
                  partB,
                  nx: t1.nx,
                  ny: t1.ny,
                  nz: t1.nz,
                  minGap: gap,
                  summary: `Schattenwerfende Platte nur ${(gap * 1000).toFixed(0)} mm über Schattenempfänger`,
                  recommendation:
                    'castShadow auf flachen Auflagen/Decals deaktivieren oder vertikalen Abstand >= 0.08 m wählen.',
                },
                overlap,
                centerScratch.x,
                centerScratch.y,
                centerScratch.z,
                Math.max(0.25, Math.sqrt(overlap) * 0.45)
              );
            }
          }
        } else if (
          dot <= -NORMAL_DOT_MIN &&
          Math.abs(t1.ny) > 0.99 &&
          t1.partHeightY <= 0.8 &&
          t2.partHeightY <= 0.8 &&
          t1.area >= 3.0 &&
          t2.area >= 3.0 &&
          (t1.isInteriorSlab || t2.isInteriorSlab)
        ) {
          const gap = Math.abs(t1.ay - t2.ay);
          if (gap > 0.001 && gap < 0.075 && (t1.receiveShadow || t2.receiveShadow)) {
            const flippedT2: ExtractedTriangle = {
              ...t2,
              bx: t2.cx,
              by: t2.cy,
              bz: t2.cz,
              cx: t2.bx,
              cy: t2.by,
              cz: t2.bz,
              nx: t1.nx,
              ny: t1.ny,
              nz: t1.nz,
              planeD: -t2.planeD,
            };
            const overlap = computeCoplanarTriangleOverlap(t1, flippedT2, centerScratch);
            if (overlap >= 2.0) {
              const [partA, partB] =
                t1.partLabel <= t2.partLabel
                  ? [t1.partLabel, t2.partLabel]
                  : [t2.partLabel, t1.partLabel];
              upsertCluster(
                clusters,
                `sa-slabgap|${partA}|${partB}|${Math.round(centerScratch.y * 4)}`,
                {
                  category: 'shadow-acne',
                  severity: 'warning',
                  rule: 'interior-exterior-slab-gap',
                  partA,
                  partB,
                  nx: 0,
                  ny: 1,
                  nz: 0,
                  minGap: gap,
                  summary: `Innen-/Außendecken-Abstand nur ${(gap * 1000).toFixed(0)} mm (< 80 mm) mit receiveShadow`,
                  recommendation:
                    'Mindestens >= 0.08 m Abstand zwischen Außenhülle und Innen-Slab lassen und receiveShadow = false auf Innen-Slabs setzen.',
                },
                overlap,
                centerScratch.x,
                centerScratch.y,
                centerScratch.z,
                Math.max(0.35, Math.sqrt(overlap) * 0.45)
              );
            }
          }
        }
      }
    }
  }
}

function detectShadowVolumeAndLightIssues(
  scene: THREE.Scene,
  parts: readonly PartVolumeRecord[],
  clusters: Map<string, ClusterAccumulator>
): void {
  scene.traverse((obj) => {
    if (obj instanceof THREE.DirectionalLight && obj.castShadow) {
      const normalBias = obj.shadow.normalBias;
      if (normalBias < 0.06) {
        upsertCluster(
          clusters,
          `sa-light|${obj.uuid}`,
          {
            category: 'shadow-acne',
            severity: 'critical',
            rule: 'sun-normal-bias',
            partA: obj.name || 'DirectionalLight',
            partB: 'ShadowMap',
            nx: 0,
            ny: 1,
            nz: 0,
            minGap: normalBias,
            summary: `DirectionalLight shadow.normalBias (${normalBias.toFixed(3)}) ist < 0.06`,
            recommendation: 'sun.shadow.normalBias >= 0.06 setzen, um flächige Shadow Acne zu verhindern.',
          },
          1,
          0,
          10,
          0,
          0.6
        );
      }
    }
  });

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.isInteriorSlab && p.receiveShadow) {
      const cx = (p.minX + p.maxX) * 0.5;
      const cy = (p.minY + p.maxY) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      upsertCluster(
        clusters,
        `sa-intslab|${p.partId}`,
        {
          category: 'shadow-acne',
          severity: 'warning',
          rule: 'interior-slab-receive-shadow',
          partA: p.label,
          partB: p.label,
          nx: 0,
          ny: 1,
          nz: 0,
          minGap: p.maxY - p.minY,
          summary: 'Innenraum-Slab hat receiveShadow = true aktiviert',
          recommendation: 'addInteriorSlab / receiveShadow = false für Innenböden und -decken nutzen.',
        },
        Math.max(0.1, (p.maxX - p.minX) * (p.maxZ - p.minZ)),
        cx,
        cy,
        cz,
        0.45
      );
    }

    if (!p.castShadow || !p.receiveShadow) continue;
    const dx = p.maxX - p.minX;
    const dy = p.maxY - p.minY;
    const dz = p.maxZ - p.minZ;
    const dims = [dx, dy, dz].sort((a, b) => a - b);
    const thin = dims[0];
    const mid = dims[1];
    const wide = dims[2];

    if (mid >= 1.8 && wide >= 1.8 && mid * wide >= 5.0 && thin < 0.075) {
      const cx = (p.minX + p.maxX) * 0.5;
      const cy = (p.minY + p.maxY) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      upsertCluster(
        clusters,
        `sa-thin|${p.label}|${Math.round(cx * 0.25)},${Math.round(cy * 0.25)},${Math.round(cz * 0.25)}`,
        {
          category: 'shadow-acne',
          severity: thin < 0.03 ? 'critical' : 'warning',
          rule: 'thin-dual-shadow-plate',
          partA: p.label,
          partB: 'castShadow + receiveShadow',
          nx: dx === thin ? 1 : 0,
          ny: dy === thin ? 1 : 0,
          nz: dz === thin ? 1 : 0,
          minGap: thin,
          summary: `Dünne Großfläche (${(thin * 1000).toFixed(0)} mm Dicke, ${mid.toFixed(1)}×${wide.toFixed(1)} m) wirft & empfängt Schatten`,
          recommendation:
            'Wand-/Plattendicke >= 0.08 m wählen oder castShadow bzw. receiveShadow auf einseitigen Verkleidungen deaktivieren.',
        },
        mid * wide,
        cx,
        cy,
        cz,
        Math.min(1.6, wide * 0.25)
      );
    }
  }
}

export function auditWorldGeometry(
  scene: THREE.Scene,
  world?: Pick<World, 'getZoneName'>
): GeometryAuditReport {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { triangles, parts, scannedMeshes } = collectWorldGeometry(scene);
  const clusters = new Map<string, ClusterAccumulator>();

  detectCoplanarAndSlabIssues(triangles, parts, clusters);
  detectShadowVolumeAndLightIssues(scene, parts, clusters);

  const rawFindings: AuditFinding[] = [];
  for (const c of clusters.values()) {
    const invArea = c.totalArea > 0 ? 1.0 / c.totalArea : 1.0;
    const x = c.weightedX * invArea;
    const y = c.weightedY * invArea;
    const z = c.weightedZ * invArea;
    rawFindings.push({
      id: '',
      category: c.category,
      severity: c.severity,
      rule: c.rule,
      partA: c.partA,
      partB: c.partB,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      zone: world ? world.getZoneName(x, y, z) : 'Palm City',
      gapMeters: Number(c.minGap.toFixed(4)),
      overlapAreaM2: Number(c.totalArea.toFixed(3)),
      normal: [Number(c.nx.toFixed(2)), Number(c.ny.toFixed(2)), Number(c.nz.toFixed(2))],
      extentX: Number(Math.max(0.28, c.maxX - c.minX).toFixed(2)),
      extentY: Number(Math.max(0.28, c.maxY - c.minY).toFixed(2)),
      extentZ: Number(Math.max(0.28, c.maxZ - c.minZ).toFixed(2)),
      summary: c.summary,
      recommendation: c.recommendation,
    });
  }

  rawFindings.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    if (a.category !== b.category) return a.category === 'z-fighting' ? -1 : 1;
    return b.overlapAreaM2 - a.overlapAreaM2;
  });

  const findings: AuditFinding[] = rawFindings.map((f, i) => ({
    ...f,
    id: `F-${String(i + 1).padStart(3, '0')}`,
  }));

  let criticalCount = 0;
  let warningCount = 0;
  for (let i = 0; i < findings.length; i++) {
    if (findings[i].severity === 'critical') criticalCount++;
    else warningCount++;
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    durationMs: Number((t1 - t0).toFixed(1)),
    scannedMeshes,
    scannedTriangles: triangles.length,
    scannedParts: parts.length,
    criticalCount,
    warningCount,
    findings,
  };
}
