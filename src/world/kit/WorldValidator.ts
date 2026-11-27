import type { AABB } from '../../types';

/**
 * Lightweight dev-time integrity check for world colliders.
 * Verifies every AABB has finite, non-inverted bounds (min < max).
 */
export function validateColliders(colliders: readonly AABB[], label: string): number {
  let issues = 0;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const invalid =
      !Number.isFinite(b.minX) ||
      !Number.isFinite(b.maxX) ||
      !Number.isFinite(b.minY) ||
      !Number.isFinite(b.maxY) ||
      !Number.isFinite(b.minZ) ||
      !Number.isFinite(b.maxZ) ||
      b.minX >= b.maxX ||
      b.minY >= b.maxY ||
      b.minZ >= b.maxZ;
    if (invalid) {
      issues++;
      console.warn(`[WorldValidator] Ungültiger Collider in ${label}[${i}] (${b.tag ?? 'untagged'}):`, b);
    }
  }
  return issues;
}
