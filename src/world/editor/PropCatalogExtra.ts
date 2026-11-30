import * as THREE from 'three';
import type { WorldBuilder } from '../kit/BuildKit';
import { getSharedMaterials, getSolidMaterial } from '../kit/MaterialLibrary';

// ── Stadt, Straße & Hafen ──────────────────────────────────────────────────

export function buildShippingContainer(wb: WorldBuilder): void {
  const bodyMat = getSolidMaterial(0xc2410c, 0.68, 0.38);
  const ribMat = getSolidMaterial(0x9a3412, 0.72, 0.42);
  const frameMat = getSolidMaterial(0x431407, 0.62, 0.5);
  const chrome = getSharedMaterials().chrome;

  wb.placeBoxOn(2.44, 2.59, 6.06, 0, 0, 0, bodyMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'shipping-container',
    tier: 'detail',
  });
  // Corner posts & side corrugation ribs
  for (const sx of [-1.2, 1.2]) {
    for (const sz of [-2.98, 2.98]) {
      wb.placeBoxOn(0.14, 2.61, 0.14, sx, 0, sz, frameMat, { castShadow: false, tier: 'detail' });
    }
    for (let z = -2.4; z <= 2.41; z += 0.6) {
      wb.placeBoxOn(0.06, 2.36, 0.16, sx * 1.02, 0.12, z, ribMat, { castShadow: false, tier: 'detail' });
    }
  }
  // Rear double-door locking bars
  for (const bx of [-0.45, -0.15, 0.15, 0.45]) {
    wb.placeBoxOn(0.04, 2.32, 0.05, bx, 0.14, 3.04, chrome, { castShadow: false, tier: 'detail' });
  }
}

export function buildStreetLamp(wb: WorldBuilder): void {
  const poleMat = getSolidMaterial(0x272c38, 0.52, 0.68);
  const hoodMat = getSolidMaterial(0x1e293b, 0.48, 0.65);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffb347,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  wb.addStaticGeometry(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 8), poleMat, 0, 0.225, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.075, 0.12, 6.4, 8), poleMat, 0, 3.4, 0, {
    castShadow: true,
    tier: 'detail',
  });
  wb.placeBoxOn(1.5, 0.1, 0.1, 0.7, 6.48, 0, poleMat, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.46, 0.14, 0.28, 1.38, 6.42, 0, hoodMat, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.32, 0.06, 0.18, 1.38, 6.36, 0, bulbMat, { castShadow: false, tier: 'detail' });
  wb.addCollider({ minX: -0.22, maxX: 0.22, minY: 0, maxY: 4.0, minZ: -0.22, maxZ: 0.22, tag: 'street-lamp' });
}

export function buildPhoneBooth(wb: WorldBuilder): void {
  const frameMat = getSolidMaterial(0x1e3a8a, 0.48, 0.55);
  const roofSignMat = getSolidMaterial(0x38bdf8, 0.42, 0.15);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.15,
    metalness: 0.2,
    transparent: true,
    opacity: 0.35,
  });
  const phoneMat = getSolidMaterial(0x18181b, 0.5, 0.45);
  const chrome = getSharedMaterials().chrome;

  wb.placeBoxOn(1.06, 0.08, 1.06, 0, 0, 0, frameMat, { collidePlayer: true, tag: 'phone-booth', tier: 'detail' });
  wb.placeBoxOn(1.12, 0.16, 1.12, 0, 2.24, 0, frameMat, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(0.96, 0.12, 0.96, 0, 2.4, 0, roofSignMat, { castShadow: false, tier: 'detail' });
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.48, 0.48]) {
      wb.placeBoxOn(0.08, 2.2, 0.08, sx, 0.06, sz, frameMat, { castShadow: false, tier: 'detail' });
    }
  }
  // Side & rear glass panes (front +Z stays open)
  wb.placeBoxOn(0.03, 1.98, 0.88, -0.48, 0.16, 0, glassMat, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.03, 1.98, 0.88, 0.48, 0.16, 0, glassMat, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.88, 1.98, 0.03, 0, 0.16, -0.48, glassMat, { castShadow: false, tier: 'detail' });
  // Shelf + payphone box
  wb.placeBoxOn(0.76, 0.06, 0.34, 0, 1.02, -0.28, chrome, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.28, 0.44, 0.16, 0, 1.24, -0.36, phoneMat, { castShadow: false, tier: 'detail' });
  wb.addCollider({ minX: -0.54, maxX: 0.54, minY: 0, maxY: 2.5, minZ: -0.54, maxZ: 0.54, tag: 'phone-booth' });
}

export function buildMailbox(wb: WorldBuilder): void {
  const blueMat = getSolidMaterial(0x1d4ed8, 0.48, 0.42);
  const darkMat = getSolidMaterial(0x1e3a8a, 0.52, 0.45);
  for (const sx of [-0.22, 0.22]) {
    for (const sz of [-0.2, 0.2]) {
      wb.placeBoxOn(0.05, 0.36, 0.05, sx, 0, sz, darkMat, { castShadow: false, tier: 'detail' });
    }
  }
  wb.placeBoxOn(0.56, 0.72, 0.52, 0, 0.36, 0, blueMat, { collidePlayer: true, tag: 'mailbox', tier: 'detail' });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.26, 0.26, 0.56, 10, 1, false, 0, Math.PI), blueMat, 0, 1.08, 0, {
    rotZ: Math.PI * 0.5,
    castShadow: true,
    tier: 'detail',
  });
  wb.placeBoxOn(0.44, 0.12, 0.14, 0, 0.96, 0.28, darkMat, { castShadow: false, tier: 'detail' });
}

export function buildNewspaperBox(wb: WorldBuilder): void {
  const yellowMat = getSolidMaterial(0xeab308, 0.46, 0.22);
  const darkMat = getSolidMaterial(0x1f2937, 0.58, 0.35);
  const paperMat = getSolidMaterial(0xf1f5f9, 0.88, 0.02);

  wb.placeBoxOn(0.52, 0.48, 0.42, 0, 0, 0, darkMat, { collidePlayer: true, tag: 'newspaper-box', tier: 'detail' });
  wb.placeBoxOn(0.56, 0.64, 0.46, 0, 0.48, 0, yellowMat, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(0.42, 0.34, 0.04, 0, 0.64, 0.22, paperMat, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.46, 0.06, 0.06, 0, 0.54, 0.23, darkMat, { castShadow: false, tier: 'detail' });
}

export function buildPalletStack(wb: WorldBuilder): void {
  const woodMat = getSolidMaterial(0xa17247, 0.88, 0.02);
  const crateMat = getSolidMaterial(0x8a5e36, 0.85, 0.04);
  const strapMat = getSolidMaterial(0x1e293b, 0.55, 0.4);

  for (let p = 0; p < 2; p++) {
    const py = p * 0.15;
    for (const sz of [-0.46, 0, 0.46]) {
      wb.placeBoxOn(1.2, 0.09, 0.12, 0, py, sz, woodMat, { castShadow: false, tier: 'detail' });
    }
    for (const sx of [-0.48, -0.16, 0.16, 0.48]) {
      wb.placeBoxOn(0.22, 0.04, 1.06, sx, py + 0.09, 0, woodMat, { castShadow: false, tier: 'detail' });
    }
  }
  wb.placeBoxOn(0.54, 0.56, 0.88, -0.28, 0.28, 0, crateMat, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(0.52, 0.44, 0.72, 0.28, 0.28, -0.06, crateMat, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(1.12, 0.04, 0.05, 0, 0.56, 0, strapMat, { castShadow: false, tier: 'detail' });
  wb.addCollider({ minX: -0.62, maxX: 0.62, minY: 0, maxY: 0.88, minZ: -0.56, maxZ: 0.56, tag: 'pallet-stack' });
}

export function buildBollard(wb: WorldBuilder): void {
  const metalMat = getSolidMaterial(0x1e2430, 0.48, 0.62);
  const stripeMat = getSolidMaterial(0xfacc15, 0.42, 0.08);
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.11, 0.13, 0.88, 10), metalMat, 0, 0.44, 0, {
    castShadow: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.116, 0.116, 0.14, 10), stripeMat, 0, 0.68, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.SphereGeometry(0.11, 10, 6), metalMat, 0, 0.88, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addCollider({
    minX: -0.16,
    maxX: 0.16,
    minY: 0,
    maxY: 0.98,
    minZ: -0.16,
    maxZ: 0.16,
    tag: 'bollard',
  });
  wb.addVehicleCollider({
    minX: -0.16,
    maxX: 0.16,
    minY: 0,
    maxY: 0.98,
    minZ: -0.16,
    maxZ: 0.16,
    tag: 'bollard',
  });
}

// ── Strand, Freizeit & Sport ───────────────────────────────────────────────

function addSingleSurfboard(
  wb: WorldBuilder,
  x: number,
  y: number,
  z: number,
  bodyHex: number,
  stripeHex: number,
  rotY = 0
): void {
  const boardMat = getSolidMaterial(bodyHex, 0.28, 0.08);
  const stripeMat = getSolidMaterial(stripeHex, 0.3, 0.08);
  wb.addStaticGeometry(new THREE.BoxGeometry(0.52, 1.95, 0.07), boardMat, x, y + 1.02, z, {
    rotY,
    castShadow: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.ConeGeometry(0.27, 0.38, 4), boardMat, x, y + 2.16, z, {
    rotY: rotY + Math.PI * 0.25,
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.BoxGeometry(0.11, 1.85, 0.082), stripeMat, x, y + 1.04, z, {
    rotY,
    castShadow: false,
    tier: 'detail',
  });
}

export function buildSurfboard(wb: WorldBuilder): void {
  addSingleSurfboard(wb, 0, 0, 0, 0x22d3ee, 0xf43f5e, 0);
  wb.addCollider({ minX: -0.3, maxX: 0.3, minY: 0, maxY: 2.2, minZ: -0.15, maxZ: 0.15, tag: 'surfboard' });
}

export function buildSurfboardRack(wb: WorldBuilder): void {
  const woodMat = getSolidMaterial(0x9a6b3e, 0.84, 0.03);
  wb.placeBoxOn(1.9, 0.08, 0.68, 0, 0, 0, woodMat, { collidePlayer: true, tag: 'surfboard-rack', tier: 'detail' });
  for (const sx of [-0.88, 0.88]) {
    wb.placeBoxOn(0.08, 1.24, 0.08, sx, 0.08, -0.24, woodMat, { castShadow: false, tier: 'detail' });
  }
  wb.placeBoxOn(1.88, 0.08, 0.08, 0, 1.18, -0.24, woodMat, { castShadow: false, tier: 'detail' });
  addSingleSurfboard(wb, -0.56, 0.08, 0.02, 0xf43f5e, 0xfef08a, 0.08);
  addSingleSurfboard(wb, 0, 0.08, 0.02, 0x22d3ee, 0xffffff, 0);
  addSingleSurfboard(wb, 0.56, 0.08, 0.02, 0xfacc15, 0xec4899, -0.08);
}

export function buildLifeguardTower(wb: WorldBuilder): void {
  const woodMat = getSolidMaterial(0xc2956b, 0.84, 0.03);
  const wallMat = getSolidMaterial(0xf8fafc, 0.72, 0.04);
  const roofMat = getSolidMaterial(0x06b6d4, 0.55, 0.12);
  const redMat = getSolidMaterial(0xef4444, 0.5, 0.08);

  // 4 stilts
  for (const sx of [-1.05, 1.05]) {
    for (const sz of [-1.05, 1.05]) {
      wb.placeBoxOn(0.16, 2.2, 0.16, sx, 0, sz, woodMat, { castShadow: true, tier: 'detail' });
    }
  }
  // Deck & cabin
  wb.placeBoxOn(2.6, 0.18, 2.6, 0, 2.2, 0, woodMat, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(2.0, 1.1, 2.0, 0, 2.38, -0.1, wallMat, { castShadow: true, tier: 'detail' });
  for (const sx of [-0.94, 0.94]) {
    for (const sz of [-1.04, 0.84]) {
      wb.placeBoxOn(0.1, 1.1, 0.1, sx, 3.48, sz, wallMat, { castShadow: false, tier: 'detail' });
    }
  }
  wb.placeBoxOn(2.65, 0.18, 2.55, 0, 4.58, -0.08, roofMat, { castShadow: true, tier: 'detail' });
  // Lifebuoy accent on front wall
  wb.addStaticGeometry(new THREE.TorusGeometry(0.24, 0.06, 6, 12), redMat, 0, 2.95, 0.94, {
    castShadow: false,
    tier: 'detail',
  });
  // Front ladder
  for (const lx of [-0.3, 0.3]) {
    wb.placeBoxOn(0.06, 2.35, 0.06, lx, 0, 1.32, woodMat, { castShadow: false, tier: 'detail' });
  }
  for (let r = 0; r < 6; r++) {
    wb.placeBoxOn(0.62, 0.05, 0.06, 0, 0.32 + r * 0.35, 1.32, woodMat, { castShadow: false, tier: 'detail' });
  }
  wb.addCollider({
    minX: -1.3,
    maxX: 1.3,
    minY: 0,
    maxY: 4.8,
    minZ: -1.3,
    maxZ: 1.4,
    tag: 'lifeguard-tower',
  });
}

export function buildWeightBench(wb: WorldBuilder): void {
  const steelMat = getSolidMaterial(0x1f2937, 0.48, 0.65);
  const padMat = getSolidMaterial(0xb91c1c, 0.68, 0.06);
  const chrome = getSharedMaterials().chrome;
  const plateMat = getSolidMaterial(0x111827, 0.55, 0.58);

  wb.placeBoxOn(0.42, 0.1, 1.45, 0, 0.42, 0, padMat, { collidePlayer: true, tag: 'weight-bench', tier: 'detail' });
  for (const sz of [-0.52, 0.52]) {
    wb.placeBoxOn(0.36, 0.42, 0.08, 0, 0, sz, steelMat, { castShadow: false, tier: 'detail' });
  }
  // Barbell rack uprights
  for (const sx of [-0.46, 0.46]) {
    wb.placeBoxOn(0.07, 1.18, 0.07, sx, 0, -0.58, steelMat, { castShadow: false, tier: 'detail' });
  }
  // Barbell + weight plates
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 8), chrome, 0, 1.18, -0.58, {
    rotZ: Math.PI * 0.5,
    castShadow: false,
    tier: 'detail',
  });
  for (const side of [-1, 1]) {
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), plateMat, side * 0.78, 1.18, -0.58, {
      rotZ: Math.PI * 0.5,
      castShadow: false,
      tier: 'detail',
    });
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), plateMat, side * 0.86, 1.18, -0.58, {
      rotZ: Math.PI * 0.5,
      castShadow: false,
      tier: 'detail',
    });
  }
}

export function buildPunchingBag(wb: WorldBuilder): void {
  const frameMat = getSolidMaterial(0x1e293b, 0.48, 0.65);
  const bagMat = getSolidMaterial(0xdc2626, 0.55, 0.12);
  const chrome = getSharedMaterials().chrome;

  wb.placeBoxOn(1.15, 0.08, 1.15, 0, 0, 0, frameMat, { collidePlayer: true, tag: 'punching-bag', tier: 'detail' });
  wb.placeBoxOn(0.09, 2.35, 0.09, 0, 0.08, -0.48, frameMat, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(0.09, 0.09, 0.72, 0, 2.34, -0.18, frameMat, { castShadow: false, tier: 'detail' });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 6), chrome, 0, 2.16, 0.12, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.2, 0.2, 1.12, 10), bagMat, 0, 1.44, 0.12, {
    castShadow: true,
    tier: 'detail',
  });
}

export function buildCampingTent(wb: WorldBuilder): void {
  const tentMat = getSolidMaterial(0xea580c, 0.84, 0.02);
  const trimMat = getSolidMaterial(0xfef08a, 0.84, 0.02);
  const doorMat = getSolidMaterial(0x1e293b, 0.9, 0.02);

  // Classic A-frame / ridge tent prism via 3-sided cylinder
  wb.addStaticGeometry(new THREE.CylinderGeometry(1.18, 1.18, 2.45, 3), tentMat, 0, 0.58, 0, {
    rotX: Math.PI * 0.5,
    castShadow: true,
    tier: 'detail',
  });
  wb.placeBoxOn(0.08, 0.08, 2.52, 0, 1.66, 0, trimMat, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.86, 0.98, 0.06, 0, 0, 1.22, doorMat, { castShadow: false, tier: 'detail' });
  wb.addCollider({ minX: -1.1, maxX: 1.1, minY: 0, maxY: 1.7, minZ: -1.25, maxZ: 1.25, tag: 'camping-tent' });
}

export function buildCampfire(wb: WorldBuilder): void {
  const stoneMat = getSolidMaterial(0x64748b, 0.92, 0.02);
  const logMat = getSolidMaterial(0x5c3a21, 0.9, 0.02);
  const flameOuter = new THREE.MeshStandardMaterial({
    color: 0xff6b00,
    emissive: 0xff4500,
    emissiveIntensity: 1.45,
    roughness: 0.3,
  });
  const flameInner = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });

  // Ring of stones
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    wb.addStaticGeometry(
      new THREE.DodecahedronGeometry(0.16, 0),
      stoneMat,
      Math.cos(a) * 0.56,
      0.11,
      Math.sin(a) * 0.56,
      { castShadow: false, tier: 'detail' }
    );
  }
  // Crossed logs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.06, 0.07, 0.86, 6), logMat, 0, 0.14, 0, {
      rotZ: Math.PI * 0.42,
      rotY: a,
      castShadow: false,
      tier: 'detail',
    });
  }
  // Stylized glowing flames
  wb.addStaticGeometry(new THREE.ConeGeometry(0.24, 0.62, 6), flameOuter, 0, 0.42, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.ConeGeometry(0.14, 0.44, 6), flameInner, 0.03, 0.36, -0.02, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addCollider({ minX: -0.62, maxX: 0.62, minY: 0, maxY: 0.5, minZ: -0.62, maxZ: 0.62, tag: 'campfire' });
}
