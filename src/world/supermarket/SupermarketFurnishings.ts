import * as THREE from 'three';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  create247CoolerTexture,
  create247ShelfTexture,
  createAtmScreenTexture,
  createCheckoutBackwallTexture,
  createCoolerHeaderTexture,
  createDepartmentSignTexture,
  createIceChestTexture,
  createMagazineRackTexture,
  createNewspaperBoxTexture,
  createWallClockTexture,
} from './SupermarketTextures';

export interface SupermarketLayoutBounds {
  interiorMinX: number;
  frontX: number;
  z0: number;
  z1: number;
  zMid: number;
  baseY: number;
  floorY: number;
  ceilY: number;
}

export interface SupermarketAnimatedRefs {
  cctvLedMat: THREE.MeshStandardMaterial;
  slushRedMat: THREE.MeshStandardMaterial;
  slushBlueMat: THREE.MeshStandardMaterial;
}

/**
 * Ceiling acoustic grid, recessed fluorescent troffers, AC vents, hanging department signs,
 * CCTV dome camera, and convex corner security mirror.
 */
export function buildSupermarketCeilingAndBranding(
  kit: WorldBuilder,
  b: SupermarketLayoutBounds
): THREE.MeshStandardMaterial {
  const mats = getSharedMaterials();
  const { interiorMinX, frontX, z0, z1, zMid, floorY, ceilY } = b;
  const shopDepth = frontX - interiorMinX;
  const shopMidX = (interiorMinX + frontX) * 0.5;
  const wZ = z1 - z0;

  // Ceiling acoustic grid runners
  const gridMat = getSolidMaterial(0xcbd5e1, 0.72, 0.15);
  for (let gx = interiorMinX + 1.5; gx < frontX - 0.6; gx += 2.0) {
    kit.addBox(0.05, 0.03, wZ - 1.1, gx, ceilY - 0.155, zMid, gridMat, { castShadow: false });
  }
  for (let gz = z0 + 1.5; gz < z1 - 0.8; gz += 2.2) {
    kit.addBox(shopDepth - 0.9, 0.03, 0.05, shopMidX, ceilY - 0.155, gz, gridMat, { castShadow: false });
  }

  // Recessed fluorescent troffer housings + glowing tubes
  for (const fx of [interiorMinX + 2.8, interiorMinX + 6.4, interiorMinX + 10.2]) {
    for (const fz of [zMid - 3.8, zMid, zMid + 3.8]) {
      kit.addBox(0.56, 0.05, 2.75, fx, ceilY - 0.17, fz, mats.whiteTrim, { castShadow: false });
      kit.addBox(0.18, 0.04, 2.55, fx, ceilY - 0.195, fz, mats.fluorStrip, { castShadow: false });
    }
  }

  // Ceiling AC diffuser vents
  const ventMat = getSolidMaterial(0x94a3b8, 0.55, 0.35);
  for (const [vx, vz] of [
    [interiorMinX + 4.6, zMid - 2.0],
    [interiorMinX + 8.4, zMid + 2.0],
  ]) {
    kit.addBox(0.68, 0.06, 0.68, vx, ceilY - 0.17, vz, ventMat, { castShadow: false });
    kit.addBox(0.46, 0.07, 0.46, vx, ceilY - 0.18, vz, mats.darkMetal, { castShadow: false });
  }

  // Iconic 24/7 triple-color upper wall stripe (orange, red, green) + dark baseboards
  const stripeOrange = getSolidMaterial(0xf97316, 0.62, 0.04);
  const stripeRed = getSolidMaterial(0xdc2626, 0.62, 0.04);
  const stripeGreen = getSolidMaterial(0x16a34a, 0.62, 0.04);
  const baseboardMat = getSolidMaterial(0x334155, 0.72, 0.08);
  const stripeMats = [stripeOrange, stripeRed, stripeGreen];

  stripeMats.forEach((sMat, idx) => {
    const sy = ceilY - 0.42 - idx * 0.12;
    // North & South inner wall stripes (+0.03m offset off wall face)
    kit.addBox(shopDepth - 1.0, 0.1, 0.03, shopMidX, sy, z0 + 0.52, sMat, { castShadow: false });
    kit.addBox(shopDepth - 1.0, 0.1, 0.03, shopMidX, sy, z1 - 0.52, sMat, { castShadow: false });
    // West back wall stripe
    kit.addBox(0.03, 0.1, wZ - 1.1, interiorMinX + 0.42, sy, zMid, sMat, { castShadow: false });
  });

  // Baseboards along North, South, West walls
  kit.placeBoxOn(shopDepth - 1.0, 0.14, 0.04, shopMidX, floorY, z0 + 0.52, baseboardMat, { castShadow: false });
  kit.placeBoxOn(shopDepth - 1.0, 0.14, 0.04, shopMidX, floorY, z1 - 0.52, baseboardMat, { castShadow: false });
  kit.placeBoxOn(0.04, 0.14, wZ - 1.1, interiorMinX + 0.42, floorY, zMid, baseboardMat, { castShadow: false });

  // Hanging Department Signs suspended from ceiling on chrome rods
  const addHangingSign = (
    x: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    title: string,
    sub: string,
    accentHex: string
  ) => {
    const tex = createDepartmentSignTexture(title, sub, accentHex);
    const signMat = createWallMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.3,
      roughness: 0.45,
    });
    const signY = ceilY - 0.72;
    const rodH = ceilY - 0.16 - (signY + h * 0.5);
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    for (const side of [-1, 1]) {
      const off = side * (w * 0.36);
      kit.addStaticGeometry(
        new THREE.CylinderGeometry(0.014, 0.014, rodH, 6),
        mats.chrome,
        x + cos * off,
        signY + h * 0.5 + rodH * 0.5,
        z - sin * off,
        { castShadow: false }
      );
    }
    kit.addStaticGeometry(new THREE.BoxGeometry(w, h, 0.06), signMat, x, signY, z, {
      rotY,
      castShadow: false,
    });
  };

  addHangingSign(interiorMinX + 6.2, zMid - 2.5, 1.9, 0.44, Math.PI * 0.5, 'AISLE 1', 'SNACKS · CHIPS · CANDY', '#f97316');
  addHangingSign(interiorMinX + 6.2, zMid + 2.5, 1.9, 0.44, Math.PI * 0.5, 'AISLE 2', 'GROCERY · HOME · HEALTH', '#38bdf8');
  addHangingSign(frontX - 3.6, z0 + 2.5, 1.7, 0.42, 0, 'CHECKOUT', '24/7 EXPRESS LANE', '#ef4444');
  addHangingSign(interiorMinX + 7.2, z1 - 1.35, 2.0, 0.42, 0, 'COFFEE & BAKERY', 'FRESH DONUTS · HOT DOGS', '#f59e0b');

  // Convex Security Mirror in SW back corner
  kit.addStaticGeometry(
    new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    mats.chrome,
    interiorMinX + 0.75,
    ceilY - 0.72,
    z1 - 0.85,
    { rotX: Math.PI * 0.65, rotZ: -Math.PI * 0.25, castShadow: false }
  );

  // Ceiling CCTV Dome Camera with animated recording LED
  const camX = frontX - 1.8;
  const camZ = z0 + 1.6;
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12),
    mats.whiteTrim,
    camX,
    ceilY - 0.18,
    camZ,
    { castShadow: false }
  );
  kit.addStaticGeometry(
    new THREE.SphereGeometry(0.11, 12, 8),
    mats.darkMetal,
    camX,
    ceilY - 0.25,
    camZ,
    { castShadow: false }
  );
  const cctvLedMat = createNeonMaterial(0xef4444, 1.8, undefined, true);
  const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), cctvLedMat);
  ledMesh.position.set(camX - 0.06, ceilY - 0.28, camZ + 0.08);
  kit.group.add(ledMesh);

  return cctvLedMat;
}

/**
 * West wall: 6-door illuminated beverage cooler bank, restock crate corner with hand-truck,
 * and Palm Bank 24h ATM.
 */
export function buildSupermarketWestWall(kit: WorldBuilder, b: SupermarketLayoutBounds): void {
  const mats = getSharedMaterials();
  const { interiorMinX, z0, z1, zMid, floorY } = b;

  // 6-door beverage cooler bank (z ∈ [46.3, 57.7], length 11.4m)
  const coolerTex = create247CoolerTexture();
  const coolerMat = new THREE.MeshStandardMaterial({
    map: coolerTex,
    emissive: 0xdbeafe,
    emissiveMap: coolerTex,
    emissiveIntensity: 0.62,
    roughness: 0.24,
  });
  const headerTex = createCoolerHeaderTexture();
  const headerMat = createWallMaterial({
    map: headerTex,
    emissive: 0xffffff,
    emissiveMap: headerTex,
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });

  const coolerX = interiorMinX + 0.92;
  const coolerLen = 11.4;
  kit.placeBoxOn(0.92, 2.38, coolerLen, coolerX, floorY, zMid, [
    coolerMat, mats.darkMetal, mats.darkMetal, mats.darkMetal, mats.darkMetal, mats.darkMetal,
  ], { collidePlayer: true, tag: 'kiosk-coolers' });

  // Bottom compressor grille + illuminated top header valance
  kit.placeBoxOn(0.96, 0.22, coolerLen + 0.04, coolerX + 0.02, floorY, zMid, mats.darkMetal, { castShadow: false });
  kit.placeBoxOn(0.98, 0.36, coolerLen + 0.06, coolerX + 0.02, floorY + 2.38, zMid, [
    headerMat, mats.darkMetal, mats.darkMetal, mats.darkMetal, mats.darkMetal, mats.darkMetal,
  ], { castShadow: false });

  // 3D aluminum mullions & chrome vertical handles for 6 doors
  const doorStep = coolerLen / 6;
  for (let d = 0; d <= 6; d++) {
    const dz = zMid - coolerLen * 0.5 + d * doorStep;
    kit.placeBoxOn(0.08, 2.16, 0.07, coolerX + 0.48, floorY + 0.22, dz, mats.darkMetal, { castShadow: false });
    if (d < 6) {
      kit.addBox(0.07, 0.58, 0.035, coolerX + 0.53, floorY + 1.32, dz + doorStep - 0.18, mats.chrome, { castShadow: false });
    }
  }

  // NW Restock Crate Corner (stacked plastic beverage crates + soda bottles + leaning hand-truck)
  const crateX = interiorMinX + 0.95;
  const crateZ = z0 + 1.1;
  const crateBlue = getSolidMaterial(0x1d4ed8, 0.65, 0.05);
  const crateRed = getSolidMaterial(0xb91c1c, 0.65, 0.05);
  kit.placeBoxOn(0.52, 0.34, 0.42, crateX, floorY, crateZ, crateBlue, { collidePlayer: true, tag: 'kiosk-crates' });
  kit.placeBoxOn(0.52, 0.34, 0.42, crateX, floorY + 0.34, crateZ, crateRed, { castShadow: false });
  kit.placeBoxOn(0.52, 0.34, 0.42, crateX + 0.58, floorY, crateZ - 0.06, crateRed, { collidePlayer: true, tag: 'kiosk-crates' });
  // Bottle tops peeking out of top crate
  const bottleGreen = getSolidMaterial(0x22c55e, 0.35, 0.08);
  for (let bx = -0.14; bx <= 0.14; bx += 0.14) {
    for (let bz = -0.1; bz <= 0.1; bz += 0.1) {
      kit.addStaticGeometry(
        new THREE.CylinderGeometry(0.032, 0.036, 0.14, 6),
        bottleGreen,
        crateX + bx,
        floorY + 0.72,
        crateZ + bz,
        { castShadow: false }
      );
    }
  }
  // Red steel hand-truck leaning against west wall
  const truckMat = getSolidMaterial(0xdc2626, 0.48, 0.55);
  kit.addStaticGeometry(new THREE.BoxGeometry(0.04, 1.18, 0.04), truckMat, interiorMinX + 0.56, floorY + 0.59, crateZ + 0.52, {
    rotZ: 0.12,
    castShadow: false,
  });
  kit.addStaticGeometry(new THREE.BoxGeometry(0.04, 1.18, 0.04), truckMat, interiorMinX + 0.56, floorY + 0.59, crateZ + 0.86, {
    rotZ: 0.12,
    castShadow: false,
  });
  kit.placeBoxOn(0.32, 0.03, 0.42, interiorMinX + 0.72, floorY, crateZ + 0.69, mats.darkMetal, { castShadow: false });

  // SW Corner: Palm Bank 24h ATM
  const atmX = interiorMinX + 0.92;
  const atmZ = z1 - 1.15;
  const atmBodyMat = getSolidMaterial(0x1e3a5f, 0.45, 0.32);
  const atmScreenTex = createAtmScreenTexture();
  const atmScreenMat = new THREE.MeshStandardMaterial({
    map: atmScreenTex,
    emissive: 0x38bdf8,
    emissiveMap: atmScreenTex,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  kit.placeBoxOn(0.76, 1.72, 0.82, atmX, floorY, atmZ, atmBodyMat, { collidePlayer: true, tag: 'kiosk-atm' });
  kit.addBox(0.06, 0.44, 0.48, atmX + 0.39, floorY + 1.24, atmZ, atmScreenMat, { castShadow: false });
  // Keypad shelf & cash slot
  kit.addBox(0.24, 0.06, 0.56, atmX + 0.44, floorY + 0.92, atmZ, mats.chrome, { castShadow: false });
  kit.addBox(0.06, 0.08, 0.28, atmX + 0.39, floorY + 0.72, atmZ, mats.darkMetal, { castShadow: false });
}

/**
 * Center floor: 2 detailed double-sided grocery gondolas with 3D stocked merchandise,
 * price rails, and promotional endcaps facing both the entrance and coolers.
 */
export function buildSupermarketGondolas(kit: WorldBuilder, b: SupermarketLayoutBounds): void {
  const mats = getSharedMaterials();
  const { interiorMinX, zMid, floorY } = b;

  const shelfSnackMat = new THREE.MeshStandardMaterial({
    map: create247ShelfTexture(9201, 'snacks'),
    roughness: 0.62,
  });
  const shelfGroceryMat = new THREE.MeshStandardMaterial({
    map: create247ShelfTexture(9202, 'grocery'),
    roughness: 0.62,
  });
  const shelfHouseMat = new THREE.MeshStandardMaterial({
    map: create247ShelfTexture(9203, 'household'),
    roughness: 0.62,
  });

  const priceRailMat = getSolidMaterial(0xfef08a, 0.55, 0.04);
  const endcapRedMat = getSolidMaterial(0xdc2626, 0.55, 0.06);
  const endcapGreenMat = getSolidMaterial(0x15803d, 0.55, 0.06);
  const prodPalette = [
    0xef4444, 0x3b82f6, 0xf59e0b, 0x22c55e, 0xe879f9, 0xf97316, 0x06b6d4, 0xfacc15, 0xec4899,
  ];

  const gondolaLen = 5.2;
  const gondolaCenterX = interiorMinX + 6.2; // x ∈ [89.6, 94.8]

  for (let i = 0; i < 2; i++) {
    const gz = zMid + (i === 0 ? -2.5 : 2.5);
    const matNorth = i === 0 ? shelfSnackMat : shelfGroceryMat;
    const matSouth = i === 0 ? shelfGroceryMat : shelfHouseMat;

    // Kick plinth + double-sided gondola core
    kit.placeBoxOn(gondolaLen + 0.1, 0.14, 1.14, gondolaCenterX, floorY, gz, mats.darkMetal, { castShadow: false });
    kit.placeBoxOn(gondolaLen, 1.56, 0.96, gondolaCenterX, floorY + 0.14, gz, [
      mats.whiteTrim, mats.whiteTrim, mats.whiteTrim, mats.whiteTrim, matSouth, matNorth,
    ], { collidePlayer: true, tag: 'kiosk-aisle' });

    // 4 horizontal protruding shelves + yellow price rails on both faces
    for (let sy = 0; sy < 4; sy++) {
      const shelfY = floorY + 0.44 + sy * 0.39;
      kit.addBox(gondolaLen + 0.04, 0.035, 1.12, gondolaCenterX, shelfY, gz, mats.whiteTrim, { castShadow: false });
      for (const side of [-1, 1]) {
        kit.addBox(gondolaLen + 0.02, 0.03, 0.02, gondolaCenterX, shelfY - 0.005, gz + side * 0.565, priceRailMat, {
          castShadow: false,
        });
      }
    }

    // 3D stocked products along top shelf + protruding lower-shelf boxes/cans
    for (let p = 0; p < 11; p++) {
      const px = gondolaCenterX - gondolaLen * 0.5 + 0.34 + p * 0.45;
      const colA = prodPalette[(p + i * 3) % prodPalette.length];
      const colB = prodPalette[(p * 2 + i + 4) % prodPalette.length];

      // Top tier cereal/chip boxes on both sides
      kit.placeBoxOn(0.24, 0.28 + (p % 3) * 0.05, 0.16, px, floorY + 1.7, gz - 0.24, getSolidMaterial(colA, 0.48, 0.04), {
        castShadow: false,
      });
      kit.placeBoxOn(0.22, 0.24 + ((p + 1) % 3) * 0.06, 0.16, px + 0.06, floorY + 1.7, gz + 0.24, getSolidMaterial(colB, 0.48, 0.04), {
        castShadow: false,
      });

      // Mid-shelf 3D cans & bottles peeking out slightly past the shelf face
      if (p % 2 === 0) {
        kit.addStaticGeometry(
          new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8),
          getSolidMaterial(colB, 0.38, 0.12),
          px,
          floorY + 1.32,
          gz + 0.5,
          { castShadow: false }
        );
        kit.addStaticGeometry(
          new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8),
          getSolidMaterial(colA, 0.38, 0.12),
          px + 0.12,
          floorY + 0.93,
          gz - 0.5,
          { castShadow: false }
        );
      }
    }

    // East & West Promotional Endcaps
    for (const endDir of [-1, 1]) {
      const ex = gondolaCenterX + endDir * (gondolaLen * 0.5 + 0.26);
      const headerMat = endDir === 1 ? endcapRedMat : endcapGreenMat;
      kit.placeBoxOn(0.46, 1.48, 1.02, ex, floorY, gz, mats.whiteTrim, { collidePlayer: true, tag: 'kiosk-endcap' });
      kit.placeBoxOn(0.48, 0.26, 1.04, ex, floorY + 1.48, gz, headerMat, { castShadow: false });
      // Stacked promo soda 12-packs on endcap shelves
      for (let tier = 0; tier < 3; tier++) {
        const ty = floorY + 0.22 + tier * 0.42;
        kit.addBox(0.5, 0.03, 1.04, ex, ty, gz, mats.darkMetal, { castShadow: false });
        for (let k = -1; k <= 1; k++) {
          const packCol = prodPalette[(tier * 3 + k + 2 + i) % prodPalette.length];
          kit.placeBoxOn(
            0.34,
            0.22,
            0.26,
            ex + endDir * 0.04,
            ty + 0.015,
            gz + k * 0.32,
            getSolidMaterial(packCol, 0.45, 0.05),
            { castShadow: false }
          );
        }
      }
    }
  }
}

/**
 * South wall: Self-serve Coffee, Donut Case & Hot Dog Roller Bar + 80s Magazine Rack.
 */
export function buildSupermarketSouthWall(kit: WorldBuilder, b: SupermarketLayoutBounds): void {
  const mats = getSharedMaterials();
  const { interiorMinX, frontX, z1, floorY } = b;

  // Coffee, Donut & Hot Dog Bar (x ∈ [90.0, 94.8], against South wall z1 - 0.5)
  const barX = interiorMinX + 6.4;
  const barZ = z1 - 0.94;
  const barLen = 4.6;
  const woodFrontMat = getSolidMaterial(0x7c4a28, 0.72, 0.04);
  const counterTopMat = getSolidMaterial(0xd6d3cd, 0.45, 0.12);

  kit.placeBoxOn(barLen, 0.96, 0.82, barX, floorY, barZ, woodFrontMat, { collidePlayer: true, tag: 'kiosk-coffee-bar' });
  kit.placeBoxOn(barLen + 0.08, 0.06, 0.9, barX, floorY + 0.96, barZ, counterTopMat, { castShadow: false });
  // Backsplash
  kit.placeBoxOn(barLen, 0.42, 0.05, barX, floorY + 1.02, z1 - 0.54, mats.chrome, { castShadow: false });
  const barTopY = floorY + 1.02;

  // 1. Dual Coffee Carafe Brewer (West end of bar)
  const brewX = barX - 1.55;
  kit.placeBoxOn(0.56, 0.58, 0.44, brewX, barTopY, barZ + 0.14, mats.chrome, { castShadow: false });
  kit.placeBoxOn(0.58, 0.08, 0.46, brewX, barTopY + 0.52, barZ + 0.12, mats.darkMetal, { castShadow: false });
  const coffeeDarkMat = getSolidMaterial(0x27150a, 0.25, 0.1);
  for (const cx of [-0.14, 0.14]) {
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.08, 0.09, 0.16, 10),
      coffeeDarkMat,
      brewX + cx,
      barTopY + 0.1,
      barZ - 0.1,
      { castShadow: false }
    );
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.075, 0.08, 0.09, 10),
      mats.glass,
      brewX + cx,
      barTopY + 0.22,
      barZ - 0.1,
      { castShadow: false }
    );
  }

  // 2. Cup & Lid Dispenser Tower
  const cupX = barX - 0.8;
  kit.placeBoxOn(0.42, 0.46, 0.34, cupX, barTopY, barZ + 0.12, mats.darkMetal, { castShadow: false });
  for (const cy of [0.14, 0.32]) {
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.055, 0.048, 0.14, 8),
      mats.whiteTrim,
      cupX - 0.08,
      barTopY + cy,
      barZ - 0.08,
      { rotX: Math.PI * 0.5, castShadow: false }
    );
  }

  // 3. Acrylic Donut & Pastry Display Case with 3D Glazed Donuts!
  const donutX = barX + 0.15;
  kit.placeBoxOn(1.16, 0.62, 0.56, donutX, barTopY, barZ + 0.04, mats.glass, { castShadow: false });
  kit.placeBoxOn(1.2, 0.04, 0.6, donutX, barTopY + 0.62, barZ + 0.04, mats.chrome, { castShadow: false });
  const glazeCols = [0xf472b6, 0x78350f, 0xfef08a, 0xf8fafc, 0xfb923c];
  for (let tray = 0; tray < 3; tray++) {
    const ty = barTopY + 0.14 + tray * 0.17;
    kit.addBox(1.04, 0.02, 0.44, donutX, ty, barZ + 0.04, mats.chrome, { castShadow: false });
    for (let d = 0; d < 5; d++) {
      const dx = donutX - 0.38 + d * 0.19;
      kit.addStaticGeometry(
        new THREE.TorusGeometry(0.048, 0.022, 6, 10),
        getSolidMaterial(glazeCols[(tray * 3 + d) % glazeCols.length], 0.38, 0.05),
        dx,
        ty + 0.032,
        barZ + (d % 2 === 0 ? -0.06 : 0.1),
        { rotX: Math.PI * 0.5, castShadow: false }
      );
    }
  }

  // 4. Hot Dog Roller Grill + Warm Sneeze Guard + Heat Lamp (East end of bar)
  const grillX = barX + 1.48;
  kit.placeBoxOn(0.92, 0.2, 0.54, grillX, barTopY, barZ + 0.06, mats.chrome, { castShadow: false });
  kit.placeBoxOn(0.92, 0.34, 0.54, grillX, barTopY + 0.2, barZ + 0.06, mats.glass, { castShadow: false });
  const hotdogMat = getSolidMaterial(0xb44326, 0.42, 0.08);
  for (let r = 0; r < 5; r++) {
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6),
      hotdogMat,
      grillX,
      barTopY + 0.23,
      barZ - 0.1 + r * 0.08,
      { rotZ: Math.PI * 0.5, castShadow: false }
    );
  }
  kit.addBox(0.74, 0.03, 0.04, grillX, barTopY + 0.51, barZ + 0.06, createNeonMaterial(0xff9b3d, 1.35), {
    castShadow: false,
  });

  // 5. Stepped 80s Magazine & Newspaper Rack near South Front Window
  const magX = frontX - 2.35;
  const magZ = z1 - 0.85;
  const magMat = new THREE.MeshStandardMaterial({ map: createMagazineRackTexture(), roughness: 0.5 });
  kit.placeBoxOn(2.1, 1.46, 0.56, magX, floorY, magZ, mats.darkMetal, { collidePlayer: true, tag: 'kiosk-magazines' });
  kit.addStaticGeometry(new THREE.BoxGeometry(1.96, 1.24, 0.05), magMat, magX, floorY + 0.82, magZ - 0.27, {
    rotX: -0.18,
    castShadow: false,
  });

  // 6. Shopping Basket Stack near Entrance (South of doorway)
  const basketX = frontX - 1.35;
  const basketZ = z1 - 4.4;
  const basketGreen = getSolidMaterial(0x16a34a, 0.52, 0.05);
  kit.placeBoxOn(0.46, 0.08, 0.36, basketX, floorY, basketZ, mats.darkMetal, { collidePlayer: true, tag: 'kiosk-baskets' });
  for (let s = 0; s < 5; s++) {
    kit.placeBoxOn(0.44, 0.14, 0.32, basketX, floorY + 0.08 + s * 0.09, basketZ, basketGreen, { castShadow: false });
  }
}

/**
 * North-East Checkout Counter: conveyor belt, barcode scanner, retro POS register,
 * dual-tank neon slushie machine, impulse candy rack, bag stand, back-wall cigarette/lotto rack,
 * locked medkit & ammo cabinet, and wall clock.
 */
export function buildSupermarketCheckout(
  kit: WorldBuilder,
  b: SupermarketLayoutBounds
): { slushRedMat: THREE.MeshStandardMaterial; slushBlueMat: THREE.MeshStandardMaterial } {
  const mats = getSharedMaterials();
  const { frontX, z0, floorY } = b;

  const counterGreenMat = getSolidMaterial(0x166534, 0.56, 0.06);
  const beltMat = getSolidMaterial(0x18181b, 0.82, 0.08);
  const chkX = frontX - 3.6;
  const chkZ = z0 + 2.25;

  // Main checkout counter body + chrome kickplate + white laminate top (solid collider so dropped items rest flush!)
  kit.placeBoxOn(3.9, 1.0, 0.96, chkX, floorY, chkZ, counterGreenMat, { collidePlayer: true, tag: 'kiosk-checkout' });
  kit.placeBoxOn(3.92, 0.12, 0.98, chkX, floorY, chkZ, mats.chrome, { castShadow: false });
  kit.placeBoxOn(4.02, 0.06, 1.06, chkX, floorY + 1.0, chkZ, mats.whiteTrim, {
    castShadow: false,
    collidePlayer: true,
    tag: 'kiosk-checkout-top',
  });

  // Return side wing (L-extension towards north wall on west end of counter)
  kit.placeBoxOn(0.76, 1.0, 1.35, chkX - 1.58, floorY, chkZ - 1.12, counterGreenMat, {
    collidePlayer: true,
    tag: 'kiosk-checkout-wing',
  });
  kit.placeBoxOn(0.82, 0.06, 1.42, chkX - 1.58, floorY + 1.0, chkZ - 1.12, mats.whiteTrim, {
    castShadow: false,
    collidePlayer: true,
    tag: 'kiosk-checkout-wing-top',
  });

  const chkTopY = floorY + 1.06;

  // Black Conveyor Belt + chrome divider bar + recessed barcode scanner with red laser line
  kit.placeBoxOn(1.55, 0.03, 0.58, chkX - 0.95, chkTopY, chkZ + 0.05, beltMat, { castShadow: false });
  kit.placeBoxOn(0.05, 0.05, 0.44, chkX - 0.65, chkTopY + 0.03, chkZ + 0.05, getSolidMaterial(0xfacc15, 0.4, 0.05), {
    castShadow: false,
  });
  kit.placeBoxOn(0.28, 0.02, 0.28, chkX - 0.05, chkTopY, chkZ + 0.06, mats.chrome, { castShadow: false });
  kit.addBox(0.18, 0.015, 0.02, chkX - 0.05, chkTopY + 0.02, chkZ + 0.06, createNeonMaterial(0xff1e3c, 1.7), {
    castShadow: false,
  });

  // Retro 80s POS Cash Register + glowing CRT display + receipt printer
  kit.placeBoxOn(0.48, 0.14, 0.44, chkX + 0.36, chkTopY, chkZ - 0.04, mats.darkMetal, { castShadow: false });
  kit.placeBoxOn(0.38, 0.28, 0.09, chkX + 0.36, chkTopY + 0.14, chkZ - 0.12, mats.darkMetal, { castShadow: false });
  kit.addBox(0.32, 0.2, 0.03, chkX + 0.36, chkTopY + 0.28, chkZ - 0.07, createNeonMaterial(0x38bdf8, 1.15), {
    castShadow: false,
  });
  kit.placeBoxOn(0.16, 0.12, 0.2, chkX + 0.72, chkTopY, chkZ - 0.1, mats.whiteTrim, { castShadow: false });
  kit.placeBoxOn(0.08, 0.1, 0.02, chkX + 0.72, chkTopY + 0.12, chkZ - 0.08, mats.whiteTrim, { castShadow: false });

  // Countertop Impulse Candy & Gum Rack
  const candyRackMat = new THREE.MeshStandardMaterial({
    map: create247ShelfTexture(9209, 'snacks'),
    roughness: 0.55,
  });
  kit.placeBoxOn(0.95, 0.28, 0.24, chkX - 0.95, chkTopY, chkZ + 0.36, candyRackMat, { castShadow: false });

  // Plastic Bag Stand
  kit.placeBoxOn(0.28, 0.04, 0.28, chkX + 0.88, chkTopY, chkZ + 0.22, mats.chrome, { castShadow: false });
  kit.addBox(0.03, 0.34, 0.03, chkX + 0.88, chkTopY + 0.18, chkZ + 0.22, mats.chrome, { castShadow: false });
  kit.addBox(0.22, 0.26, 0.06, chkX + 0.88, chkTopY + 0.22, chkZ + 0.22, mats.whiteTrim, { castShadow: false });

  // Dual-Tank Neon Slushie Machine (ties into '247-slushie' in ShopCatalog)
  const slushX = chkX + 1.46;
  kit.placeBoxOn(0.56, 0.26, 0.5, slushX, chkTopY, chkZ - 0.06, mats.chrome, { castShadow: false });
  kit.placeBoxOn(0.54, 0.06, 0.48, slushX, chkTopY + 0.62, chkZ - 0.06, mats.whiteTrim, { castShadow: false });
  const slushRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xff2a4b,
    emissiveIntensity: 0.72,
    transparent: true,
    opacity: 0.82,
    roughness: 0.22,
  });
  const slushBlueMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.72,
    transparent: true,
    opacity: 0.82,
    roughness: 0.22,
  });
  const tankRed = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.26), slushRedMat);
  tankRed.position.set(slushX - 0.13, chkTopY + 0.44, chkZ - 0.04);
  const tankBlue = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.26), slushBlueMat);
  tankBlue.position.set(slushX + 0.13, chkTopY + 0.44, chkZ - 0.04);
  kit.group.add(tankRed, tankBlue);

  // Back-of-Counter Wall (z0 + 0.52): Cigarette & Lotto Overhead Rack + Locked Medkit/Ammo Cabinet + Clock
  const backWallMat = new THREE.MeshStandardMaterial({ map: createCheckoutBackwallTexture(), roughness: 0.55 });
  kit.placeBoxOn(3.6, 1.52, 0.36, chkX + 0.1, floorY + 1.12, z0 + 0.72, [
    mats.darkMetal, mats.darkMetal, mats.darkMetal, mats.darkMetal, backWallMat, mats.darkMetal,
  ], { castShadow: false });

  // Lower Locked First-Aid & Ammo Steel Cabinet behind cashier
  kit.placeBoxOn(2.4, 0.96, 0.42, chkX + 0.45, floorY, z0 + 0.74, mats.darkMetal, { castShadow: false });
  kit.addBox(2.2, 0.74, 0.05, chkX + 0.45, floorY + 0.5, z0 + 0.96, mats.glass, { castShadow: false });
  // Green medkit box + brass ammo boxes visible inside
  kit.placeBoxOn(0.38, 0.26, 0.24, chkX - 0.18, floorY + 0.22, z0 + 0.78, getSolidMaterial(0x16a34a, 0.5, 0.06), {
    castShadow: false,
  });
  kit.addBox(0.14, 0.04, 0.03, chkX - 0.18, floorY + 0.35, z0 + 0.91, mats.whiteTrim, { castShadow: false });
  kit.addBox(0.04, 0.14, 0.03, chkX - 0.18, floorY + 0.35, z0 + 0.91, mats.whiteTrim, { castShadow: false });
  const ammoMat = getSolidMaterial(0x4d5d3b, 0.65, 0.25);
  for (let a = 0; a < 3; a++) {
    kit.placeBoxOn(0.32, 0.2, 0.22, chkX + 0.42 + a * 0.38, floorY + 0.22, z0 + 0.78, ammoMat, { castShadow: false });
  }

  // Round Wall Clock above back rack
  const clockMat = new THREE.MeshStandardMaterial({
    map: createWallClockTexture(),
    transparent: true,
    roughness: 0.45,
  });
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16),
    mats.darkMetal,
    chkX + 2.25,
    floorY + 2.92,
    z0 + 0.56,
    { rotX: Math.PI * 0.5, castShadow: false }
  );
  kit.addStaticGeometry(
    new THREE.CircleGeometry(0.22, 16),
    clockMat,
    chkX + 2.25,
    floorY + 2.92,
    z0 + 0.595,
    { castShadow: false }
  );

  return { slushRedMat, slushBlueMat };
}

/**
 * Exterior sidewalk props: Blue/White "ICE" chest, 2 retro newspaper dispenser boxes,
 * and 2 nested metal shopping carts parked neatly against the south bay window.
 */
export function buildSupermarketExteriorProps(kit: WorldBuilder, b: SupermarketLayoutBounds): void {
  const mats = getSharedMaterials();
  const { frontX, z0, z1, baseY } = b;

  // 1. "ICE" Chest against North front bay (clear of entrance & cash pickup at x=103.8)
  const iceTex = createIceChestTexture();
  const iceFrontMat = new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.42 });
  const iceBodyMat = getSolidMaterial(0xe2e8f0, 0.48, 0.12);
  const iceX = frontX + 0.58;
  const iceZ = z0 + 2.35;
  kit.placeBoxOn(0.86, 1.08, 1.56, iceX, baseY, iceZ, [
    iceFrontMat, iceBodyMat, iceBodyMat, iceBodyMat, iceBodyMat, iceBodyMat,
  ], { collidePlayer: true, tag: 'kiosk-ice-chest' });
  kit.addStaticGeometry(new THREE.BoxGeometry(0.92, 0.08, 1.62), getSolidMaterial(0x0284c7, 0.45, 0.12), iceX + 0.02, baseY + 1.12, iceZ, {
    rotZ: -0.14,
    castShadow: true,
  });

  // 2. Retro Newspaper Dispenser Boxes (South front bay)
  const newsBoxSpecs = [
    { z: z1 - 1.95, title: 'MIAMI SUN', bg: '#dc2626', accent: '#991b1b', side: 0xb91c1c },
    { z: z1 - 2.62, title: 'PALM NEWS', bg: '#2563eb', accent: '#1e3a8a', side: 0x1d4ed8 },
  ];
  for (const nb of newsBoxSpecs) {
    const frontMat = new THREE.MeshStandardMaterial({
      map: createNewspaperBoxTexture(nb.title, nb.bg, nb.accent),
      roughness: 0.5,
    });
    const sideMat = getSolidMaterial(nb.side, 0.55, 0.2);
    kit.placeBoxOn(0.46, 0.32, 0.52, frontX + 0.45, baseY, nb.z, mats.darkMetal, { castShadow: false });
    kit.placeBoxOn(0.52, 0.86, 0.54, frontX + 0.45, baseY + 0.32, nb.z, [
      frontMat, sideMat, sideMat, sideMat, sideMat, sideMat,
    ], { collidePlayer: true, tag: 'kiosk-newsbox' });
  }

  // 3. Two Nested Metal Shopping Carts parked along the South window
  const handleRed = getSolidMaterial(0xdc2626, 0.45, 0.08);
  const cartX = frontX + 0.96;
  for (let c = 0; c < 2; c++) {
    const cz = z1 - 4.35 - c * 0.42;
    // Lower frame + 4 caster wheels
    kit.placeBoxOn(0.54, 0.04, 0.84, cartX, baseY + 0.14, cz, mats.chrome, { castShadow: false });
    for (const wx of [-0.22, 0.22]) {
      for (const wz of [-0.34, 0.34]) {
        kit.addStaticGeometry(
          new THREE.CylinderGeometry(0.055, 0.055, 0.03, 8),
          mats.darkMetal,
          cartX + wx,
          baseY + 0.055,
          cz + wz,
          { rotZ: Math.PI * 0.5, castShadow: false }
        );
      }
    }
    // Basket rails (top/bottom perimeter + vertical struts)
    for (const ry of [0.46, 0.86]) {
      kit.addBox(0.56, 0.03, 0.03, cartX, baseY + ry, cz - 0.38, mats.chrome, { castShadow: false });
      kit.addBox(0.56, 0.03, 0.03, cartX, baseY + ry, cz + 0.38, mats.chrome, { castShadow: false });
      kit.addBox(0.03, 0.03, 0.78, cartX - 0.27, baseY + ry, cz, mats.chrome, { castShadow: false });
      kit.addBox(0.03, 0.03, 0.78, cartX + 0.27, baseY + ry, cz, mats.chrome, { castShadow: false });
    }
    for (const sx of [-0.26, 0.26]) {
      kit.addBox(0.03, 0.82, 0.03, cartX + sx, baseY + 0.55, cz + 0.38, mats.chrome, { castShadow: false });
      kit.addBox(0.03, 0.42, 0.03, cartX + sx, baseY + 0.66, cz - 0.38, mats.chrome, { castShadow: false });
    }
    // Red push handle
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.024, 0.024, 0.56, 8),
      handleRed,
      cartX,
      baseY + 0.96,
      cz + 0.44,
      { rotZ: Math.PI * 0.5, castShadow: false }
    );
  }
  kit.addCollider({
    minX: cartX - 0.35,
    maxX: cartX + 0.35,
    minY: baseY,
    maxY: baseY + 1.05,
    minZ: z1 - 5.2,
    maxZ: z1 - 3.85,
    tag: 'kiosk-shopping-carts',
  });
}
