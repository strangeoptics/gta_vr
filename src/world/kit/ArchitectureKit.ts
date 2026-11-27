import * as THREE from 'three';
import type { WorldBuilder } from './BuildKit';
import { getSharedMaterials, getSolidMaterial } from './MaterialLibrary';

export interface CurvedAwningOptions {
  wallX: number;
  baseY: number;
  centerZ: number;
  widthZ: number;
  mat: THREE.Material;
}

/**
 * Sculpted multi-segment curved canvas awning projecting in +X with closed side gussets,
 * front valance flap, and underside steel support struts (batched via WorldBuilder).
 */
export function addCurvedAwning(kit: WorldBuilder, opts: CurvedAwningOptions): void {
  const mats = getSharedMaterials();
  const { wallX, baseY, centerZ, widthZ, mat } = opts;

  kit.addStaticGeometry(new THREE.BoxGeometry(1.35, 0.1, widthZ), mat, wallX + 0.65, baseY + 3.92, centerZ, {
    rotZ: -0.22,
    castShadow: true,
  });
  kit.addStaticGeometry(new THREE.BoxGeometry(1.15, 0.1, widthZ), mat, wallX + 1.72, baseY + 3.55, centerZ, {
    rotZ: -0.52,
    castShadow: true,
  });

  kit.addBox(0.08, 0.44, widthZ, wallX + 2.22, baseY + 3.06, centerZ, mat, { castShadow: false });
  for (const side of [-1, 1]) {
    kit.addBox(2.04, 0.82, 0.08, wallX + 1.05, baseY + 3.54, centerZ + side * (widthZ * 0.5 - 0.08), mat, {
      castShadow: false,
    });
  }
  for (const az of [centerZ - widthZ * 0.38, centerZ, centerZ + widthZ * 0.38]) {
    kit.addStaticGeometry(new THREE.BoxGeometry(1.85, 0.06, 0.06), mats.darkMetal, wallX + 0.92, baseY + 3.36, az, {
      rotZ: 0.25,
      castShadow: false,
      tier: 'detail',
    });
  }
}

export interface SlopedCanopyAwningOptions {
  wallX: number;
  ceilY: number;
  centerZ: number;
  widthZ: number;
  topMat: THREE.Material;
  fasciaMat: THREE.Material;
}

/**
 * Commercial sloped canopy awning projecting in +X with crisp front fascia,
 * closed side end-caps, and underside metal frame ribs (batched).
 */
export function addSlopedCanopyAwning(kit: WorldBuilder, opts: SlopedCanopyAwningOptions): void {
  const mats = getSharedMaterials();
  const { wallX, ceilY, centerZ, widthZ, topMat, fasciaMat } = opts;

  kit.addStaticGeometry(new THREE.BoxGeometry(2.55, 0.12, widthZ), topMat, wallX + 1.15, ceilY + 0.52, centerZ, {
    rotZ: -0.36,
    castShadow: true,
    receiveShadow: true,
    tier: 'shell',
  });

  kit.addBox(0.12, 1.05, widthZ, wallX + 2.34, ceilY - 0.26, centerZ, [
    fasciaMat, topMat, topMat, topMat, topMat, topMat,
  ], { tier: 'shell' });
  for (const side of [-1, 1]) {
    kit.addBox(2.22, 0.98, 0.1, wallX + 1.14, ceilY, centerZ + side * (widthZ * 0.5 - 0.09), topMat, {
      castShadow: false,
      tier: 'shell',
    });
  }
  const ribCount = Math.max(3, Math.floor(widthZ / 3.0));
  const stepZ = widthZ / (ribCount + 1);
  for (let i = 1; i <= ribCount; i++) {
    const rz = centerZ - widthZ * 0.5 + i * stepZ;
    kit.addBox(2.25, 0.06, 0.06, wallX + 1.12, ceilY - 0.22, rz, mats.darkMetal, {
      castShadow: false,
      tier: 'detail',
    });
  }
}

export interface ExhaustDuctOptions {
  x: number;
  baseY: number;
  wallZ: number;
  roofY: number;
}

/**
 * Segmented galvanized industrial exhaust duct on a -Z wall with protruding
 * sheet-metal flange collars and rooftop exhaust fan cowl (cached materials + batched).
 */
export function addSegmentedExhaustDuct(kit: WorldBuilder, opts: ExhaustDuctOptions): void {
  const ductMat = getSolidMaterial(0xb8bec6, 0.45, 0.62);
  const flangeMat = getSolidMaterial(0x8d95a0, 0.5, 0.72);
  const { x, baseY, wallZ, roofY } = opts;

  const riserBottomY = baseY + 3.3;
  const riserHeight = Math.max(2.0, roofY - riserBottomY + 0.25);

  kit.addBox(0.84, 0.74, 1.18, x, baseY + 3.4, wallZ - 0.56, ductMat, { tier: 'shell' });
  kit.placeBoxOn(0.84, riserHeight, 0.74, x, riserBottomY, wallZ - 0.78, ductMat, { tier: 'shell' });

  for (let fy = riserBottomY + 0.5; fy <= riserBottomY + riserHeight - 0.2; fy += 0.95) {
    kit.addBox(0.94, 0.08, 0.84, x, fy, wallZ - 0.78, flangeMat, { castShadow: false, tier: 'detail' });
  }
  kit.placeBoxOn(1.15, 0.75, 1.15, x, roofY + 0.18, wallZ + 0.4, ductMat, { tier: 'shell' });
}

export interface RusticatedPilasterOptions {
  x: number;
  baseY: number;
  floorY: number;
  height: number;
  z: number;
  stoneMat: THREE.Material;
  plinthMat: THREE.Material;
}

/**
 * Stepped commercial limestone pilaster with dark stone base plinth and horizontal rustication grooves.
 */
export function addRusticatedPilaster(kit: WorldBuilder, opts: RusticatedPilasterOptions): void {
  const mats = getSharedMaterials();
  const { x, baseY, floorY, height, z, stoneMat, plinthMat } = opts;

  kit.placeBoxOn(0.98, height, 1.36, x, floorY, z, stoneMat, { collidePlayer: true, cameraBlock: true });
  kit.placeBoxOn(1.08, 0.72, 1.48, x, baseY, z, plinthMat, { castShadow: false, tier: 'shell' });
  for (let ry = baseY + 1.25; ry <= baseY + height - 0.5; ry += 0.75) {
    kit.addBox(1.06, 0.04, 1.44, x, ry, z, mats.darkMetal, { castShadow: false, tier: 'detail' });
  }
}
