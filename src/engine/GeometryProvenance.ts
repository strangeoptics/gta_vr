import type * as THREE from 'three';

export interface AuditPartMeta {
  readonly label: string;
  readonly startTri: number;
  readonly endTri: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly isInteriorSlab: boolean;
  readonly isSolidBox: boolean;
}

const KEY_AUDIT_PARTS = 'auditParts';
const KEY_WORLD_ROOT = 'isWorldRoot';
const KEY_AUDIT_SKIP = 'auditSkip';

export function setAuditParts(obj: THREE.Object3D, parts: readonly AuditPartMeta[]): void {
  obj.userData[KEY_AUDIT_PARTS] = parts;
}

export function getAuditParts(obj: THREE.Object3D): readonly AuditPartMeta[] | undefined {
  const raw: unknown = obj.userData[KEY_AUDIT_PARTS];
  return Array.isArray(raw) ? (raw as readonly AuditPartMeta[]) : undefined;
}

export function markWorldRoot(obj: THREE.Object3D): void {
  obj.userData[KEY_WORLD_ROOT] = true;
}

export function isWorldRoot(obj: THREE.Object3D): boolean {
  return obj.userData[KEY_WORLD_ROOT] === true;
}

export function markAuditSkip(obj: THREE.Object3D): void {
  obj.userData[KEY_AUDIT_SKIP] = true;
}

export function isAuditSkipped(obj: THREE.Object3D): boolean {
  return obj.userData[KEY_AUDIT_SKIP] === true;
}
