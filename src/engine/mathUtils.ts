const TWO_PI = Math.PI * 2;

/**
 * Wraps an angle in radians into [-PI, PI] in O(1) without unbounded loops.
 */
export function wrapAngle(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  let d = (rad + Math.PI) % TWO_PI;
  if (d < 0) d += TWO_PI;
  return d - Math.PI;
}

/**
 * Shortest-path angular interpolation from `current` toward `target` by factor `alpha` in [0, 1].
 */
export function lerpAngle(current: number, target: number, alpha: number): number {
  return current + wrapAngle(target - current) * alpha;
}
