import type { AABB, WorldBounds } from '../types';

export const GRAVITY = -22.0;
export const MAX_STEP_HEIGHT = 0.28;

export interface CylinderBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  height: number;
  grounded: boolean;
}

export interface VehicleObstacle {
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  height: number;
}

export interface CylinderObstacle {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

export interface VehicleCollisionResult {
  x: number;
  z: number;
  collided: boolean;
  normalX: number;
  normalZ: number;
}

const obbHitScratch = { hit: false, pushX: 0, pushZ: 0 };
const aabbHitScratch = { hit: false, pushX: 0, pushZ: 0 };

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function circleIntersectsVehicleOBB2D(
  cx: number,
  cz: number,
  radius: number,
  v: VehicleObstacle
): { hit: boolean; pushX: number; pushZ: number } {
  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const rightX = fwdZ;
  const rightZ = -fwdX;

  const dx = cx - v.x;
  const dz = cz - v.z;
  const localX = dx * rightX + dz * rightZ;
  const localZ = dx * fwdX + dz * fwdZ;

  const closestX = clamp(localX, -v.halfWidth, v.halfWidth);
  const closestZ = clamp(localZ, -v.halfLength, v.halfLength);
  const diffX = localX - closestX;
  const diffZ = localZ - closestZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) {
    obbHitScratch.hit = false;
    obbHitScratch.pushX = 0;
    obbHitScratch.pushZ = 0;
    return obbHitScratch;
  }

  let pushLocalX = 0;
  let pushLocalZ = 0;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushLocalX = (diffX / dist) * overlap;
    pushLocalZ = (diffZ / dist) * overlap;
  } else {
    // Player center inside vehicle OBB: push out along shallowest local axis
    const penLeft = localX + v.halfWidth;
    const penRight = v.halfWidth - localX;
    const penBack = localZ + v.halfLength;
    const penFront = v.halfLength - localZ;
    const minPen = Math.min(penLeft, penRight, penBack, penFront);
    if (minPen === penLeft) pushLocalX = -(penLeft + radius);
    else if (minPen === penRight) pushLocalX = penRight + radius;
    else if (minPen === penBack) pushLocalZ = -(penBack + radius);
    else pushLocalZ = penFront + radius;
  }

  obbHitScratch.hit = true;
  obbHitScratch.pushX = rightX * pushLocalX + fwdX * pushLocalZ;
  obbHitScratch.pushZ = rightZ * pushLocalX + fwdZ * pushLocalZ;
  return obbHitScratch;
}

function circleIntersectsAABB2D(
  cx: number,
  cz: number,
  radius: number,
  box: AABB
): { hit: boolean; pushX: number; pushZ: number } {
  const closestX = clamp(cx, box.minX, box.maxX);
  const closestZ = clamp(cz, box.minZ, box.maxZ);
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    aabbHitScratch.hit = false;
    aabbHitScratch.pushX = 0;
    aabbHitScratch.pushZ = 0;
    return aabbHitScratch;
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    aabbHitScratch.hit = true;
    aabbHitScratch.pushX = (dx / dist) * overlap;
    aabbHitScratch.pushZ = (dz / dist) * overlap;
    return aabbHitScratch;
  }

  // Center is inside AABB: push out along shallowest axis
  const penLeft = cx - box.minX;
  const penRight = box.maxX - cx;
  const penBack = cz - box.minZ;
  const penFront = box.maxZ - cz;
  const minPen = Math.min(penLeft, penRight, penBack, penFront);

  aabbHitScratch.hit = true;
  if (minPen === penLeft) {
    aabbHitScratch.pushX = -(penLeft + radius);
    aabbHitScratch.pushZ = 0;
  } else if (minPen === penRight) {
    aabbHitScratch.pushX = penRight + radius;
    aabbHitScratch.pushZ = 0;
  } else if (minPen === penBack) {
    aabbHitScratch.pushX = 0;
    aabbHitScratch.pushZ = -(penBack + radius);
  } else {
    aabbHitScratch.pushX = 0;
    aabbHitScratch.pushZ = penFront + radius;
  }
  return aabbHitScratch;
}

/**
 * Resolves a vertical cylinder body against static AABB colliders + terrain height,
 * supporting smooth wall-sliding and automatic step-up up to `MAX_STEP_HEIGHT`.
 */
export function movePlayerCylinder(
  body: CylinderBody,
  dt: number,
  colliders: readonly AABB[],
  bounds: WorldBounds,
  getGroundHeight: (x: number, z: number) => number,
  vehicleObstacles?: readonly VehicleObstacle[],
  npcObstacles?: readonly CylinderObstacle[],
  swimTargetY?: number
): void {
  const stepDt = Math.min(dt, 0.05);

  // Horizontal integration
  let nx = body.x + body.vx * stepDt;
  let nz = body.z + body.vz * stepDt;

  // Clamp to world play area
  nx = clamp(nx, bounds.minX + body.radius, bounds.maxX - body.radius);
  nz = clamp(nz, bounds.minZ + body.radius, bounds.maxZ - body.radius);

  let stepUpY = body.y;

  // 3 iterations of cylinder-vs-AABB & oriented-vehicle resolution for crisp wall-sliding
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      // Vertical overlap check
      if (box.maxY <= body.y + 0.01 || box.minY >= body.y + body.height - 0.05) {
        continue;
      }

      const res = circleIntersectsAABB2D(nx, nz, body.radius, box);
      if (!res.hit) continue;

      const climbDelta = box.maxY - body.y;
      if (climbDelta > 0 && climbDelta <= MAX_STEP_HEIGHT && body.vy <= 2.5) {
        // Check headroom above the step before stepping up
        stepUpY = Math.max(stepUpY, box.maxY);
        continue;
      }

      nx += res.pushX;
      nz += res.pushZ;

      // Project velocity along wall tangent for clean wall-sliding
      const pushLen = Math.hypot(res.pushX, res.pushZ);
      if (pushLen > 1e-6) {
        const normalX = res.pushX / pushLen;
        const normalZ = res.pushZ / pushLen;
        const vn = body.vx * normalX + body.vz * normalZ;
        if (vn < 0) {
          body.vx -= vn * normalX;
          body.vz -= vn * normalZ;
        }
      }
    }

    if (vehicleObstacles) {
      for (let i = 0; i < vehicleObstacles.length; i++) {
        const v = vehicleObstacles[i];
        const vTop = v.y + v.height;
        if (vTop <= body.y + 0.01 || v.y >= body.y + body.height - 0.05) {
          continue;
        }
        const broad = v.halfLength + v.halfWidth + body.radius;
        if (Math.abs(nx - v.x) > broad || Math.abs(nz - v.z) > broad) {
          continue;
        }

        const res = circleIntersectsVehicleOBB2D(nx, nz, body.radius, v);
        if (!res.hit) continue;

        const climbDelta = vTop - body.y;
        if (climbDelta > 0 && climbDelta <= MAX_STEP_HEIGHT && body.vy <= 2.5) {
          stepUpY = Math.max(stepUpY, vTop);
          continue;
        }

        nx += res.pushX;
        nz += res.pushZ;

        const pushLen = Math.hypot(res.pushX, res.pushZ);
        if (pushLen > 1e-6) {
          const normalX = res.pushX / pushLen;
          const normalZ = res.pushZ / pushLen;
          const vn = body.vx * normalX + body.vz * normalZ;
          if (vn < 0) {
            body.vx -= vn * normalX;
            body.vz -= vn * normalZ;
          }
        }
      }
    }

    if (npcObstacles) {
      for (let i = 0; i < npcObstacles.length; i++) {
        const npc = npcObstacles[i];
        const npcTop = npc.y + npc.height;
        if (npcTop <= body.y + 0.05 || npc.y >= body.y + body.height - 0.05) {
          continue;
        }
        const minDist = body.radius + npc.radius;
        const dx = nx - npc.x;
        const dz = nz - npc.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) {
          continue;
        }

        let normalX = 1;
        let normalZ = 0;
        let overlap = minDist;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          normalX = dx / dist;
          normalZ = dz / dist;
          overlap = minDist - dist;
        }
        nx += normalX * overlap;
        nz += normalZ * overlap;

        const vn = body.vx * normalX + body.vz * normalZ;
        if (vn < 0) {
          body.vx -= vn * normalX;
          body.vz -= vn * normalZ;
        }
      }
    }
  }

  // Re-clamp to bounds after pushout
  nx = clamp(nx, bounds.minX + body.radius, bounds.maxX - body.radius);
  nz = clamp(nz, bounds.minZ + body.radius, bounds.maxZ - body.radius);

  body.x = nx;
  body.z = nz;

  // Apply automatic step-up smoothly (disabled while swimming so players stay in water)
  if (swimTargetY === undefined && stepUpY > body.y) {
    body.y = stepUpY;
    if (body.vy < 0) body.vy = 0;
  }

  // Vertical integration: water buoyancy when swimming, gravity otherwise
  let ny: number;
  if (swimTargetY !== undefined) {
    const depthErr = swimTargetY - body.y;
    body.vy += (depthErr * 16.0 - body.vy * 5.2) * stepDt;
    ny = body.y + body.vy * stepDt;
  } else {
    body.vy += GRAVITY * stepDt;
    ny = body.y + body.vy * stepDt;
  }

  // Compute support height: terrain + any AABB or vehicle top under the player's feet
  let supportY = getGroundHeight(body.x, body.z);
  const footRadius = body.radius * 0.88;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (
      body.x + footRadius > box.minX &&
      body.x - footRadius < box.maxX &&
      body.z + footRadius > box.minZ &&
      body.z - footRadius < box.maxZ
    ) {
      // Standing on top of box
      if (box.maxY <= body.y + MAX_STEP_HEIGHT + 0.04 && box.maxY > supportY) {
        supportY = box.maxY;
      }
      // Ceiling collision when jumping up
      if (
        body.vy > 0 &&
        box.minY >= body.y + body.height - 0.15 &&
        ny + body.height > box.minY
      ) {
        ny = box.minY - body.height;
        body.vy = 0;
      }
    }
  }

  if (vehicleObstacles) {
    for (let i = 0; i < vehicleObstacles.length; i++) {
      const v = vehicleObstacles[i];
      const broad = v.halfLength + v.halfWidth + footRadius;
      if (Math.abs(body.x - v.x) > broad || Math.abs(body.z - v.z) > broad) {
        continue;
      }
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const dx = body.x - v.x;
      const dz = body.z - v.z;
      const localX = dx * fwdZ - dz * fwdX;
      const localZ = dx * fwdX + dz * fwdZ;
      if (
        Math.abs(localX) < v.halfWidth + footRadius &&
        Math.abs(localZ) < v.halfLength + footRadius
      ) {
        const vTop = v.y + v.height;
        if (vTop <= body.y + MAX_STEP_HEIGHT + 0.06 && vTop > supportY) {
          supportY = vTop;
        }
      }
    }
  }

  if (swimTargetY !== undefined) {
    if (ny < supportY) {
      body.y = supportY;
      if (body.vy < 0) body.vy = 0;
    } else {
      body.y = ny;
    }
    body.grounded = false;
  } else if (ny <= supportY + 0.005 && body.vy <= 0) {
    body.y = supportY;
    body.vy = 0;
    body.grounded = true;
  } else {
    body.y = ny;
    body.grounded = false;
  }
}

/**
 * Resolves an oriented vehicle using a two-circle capsule approximation
 * against solid vehicle AABBs and world bounds.
 */
export function resolveVehicleCollision(
  x: number,
  z: number,
  yaw: number,
  halfLength: number,
  radius: number,
  colliders: readonly AABB[],
  bounds: WorldBounds,
  vehicleY = 0
): VehicleCollisionResult {
  let vx = x;
  let vz = z;
  let collided = false;
  let totalNx = 0;
  let totalNz = 0;

  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const offset = Math.max(0.2, halfLength - radius);

  for (let iter = 0; iter < 3; iter++) {
    // Check front & rear circles
    for (let end = -1; end <= 1; end += 2) {
      const cx = vx + fwdX * offset * end;
      const cz = vz + fwdZ * offset * end;

      for (let i = 0; i < colliders.length; i++) {
        const box = colliders[i];
        // Ignore very low curbs or high overhangs relative to vehicle elevation
        if (box.maxY < vehicleY + 0.28 || box.minY > vehicleY + 2.2) continue;

        const res = circleIntersectsAABB2D(cx, cz, radius, box);
        if (res.hit) {
          vx += res.pushX;
          vz += res.pushZ;
          collided = true;
          totalNx += res.pushX;
          totalNz += res.pushZ;
        }
      }
    }

    // Clamp to vehicle bounds
    const clampedX = clamp(vx, bounds.minX, bounds.maxX);
    const clampedZ = clamp(vz, bounds.minZ, bounds.maxZ);
    if (clampedX !== vx) {
      totalNx += clampedX - vx;
      vx = clampedX;
      collided = true;
    }
    if (clampedZ !== vz) {
      totalNz += clampedZ - vz;
      vz = clampedZ;
      collided = true;
    }
  }

  const len = Math.hypot(totalNx, totalNz);
  return {
    x: vx,
    z: vz,
    collided,
    normalX: len > 1e-6 ? totalNx / len : 0,
    normalZ: len > 1e-6 ? totalNz / len : 0,
  };
}
