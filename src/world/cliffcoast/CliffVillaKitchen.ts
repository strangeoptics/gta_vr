import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import { VILLA_GF_CEIL_Y, VILLA_GF_Y } from './CliffCoastLayout';
import { getCarraraMarbleTexture, getTeakDeckTexture } from './CliffCoastTextures';

export interface CliffVillaKitchenContext {
  wbGf: WorldBuilder;
  interactables: WorldInteractable[];
  onHealAtVilla: (sourceLabel: string) => void;
}

function getInductionCooktopTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-induction-cooktop', () => {
    const [canvas, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#0d1016';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 120);

    // 4 Induction Burner Rings (one warm active glow!)
    const burners: Array<[number, number, number, string]> = [
      [64, 42, 24, '#64748b'],
      [64, 92, 18, '#64748b'],
      [152, 46, 26, '#fb923c'],
      [212, 82, 20, '#64748b'],
    ];
    for (const [bx, by, r, col] of burners) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.52, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Touch control dots along front edge
    ctx.fillStyle = '#ef4444';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(92 + i * 12, 114, 6, 4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}

export function buildCliffVillaKitchen(ctx: CliffVillaKitchenContext): void {
  const { wbGf, interactables } = ctx;
  const shared = getSharedMaterials();

  const floorY = VILLA_GF_Y; // 8.38
  const ceilY = VILLA_GF_CEIL_Y; // 12.68

  // Cohesive Italian / 1986 Miami Luxury Kitchen Materials
  const charcoalCabMat = createWallMaterial({
    color: 0x1d222b,
    emissive: 0x0b0e14,
    emissiveIntensity: 0.14,
    roughness: 0.44,
    metalness: 0.24,
  });
  const walnutMat = createWallMaterial({
    map: getTeakDeckTexture(2, 4),
    emissive: 0x26150b,
    emissiveIntensity: 0.16,
    roughness: 0.54,
  });
  const marbleMat = createWallMaterial({
    map: getCarraraMarbleTexture(2, 2),
    emissive: 0x2a2824,
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.08,
  });
  const cognacLeatherMat = createWallMaterial({
    color: 0x9c5a2c,
    emissive: 0x291508,
    emissiveIntensity: 0.16,
    roughness: 0.54,
    metalness: 0.06,
  });
  const brassMat = getSolidMaterial(0xd4af37, 0.28, 0.84);
  const copperMat = getSolidMaterial(0xc87442, 0.26, 0.82);
  const darkMetalMat = getSolidMaterial(0x141820, 0.38, 0.72);
  const ceramicWhiteMat = getSolidMaterial(0xf2ede4, 0.3, 0.06);
  const redCrossMat = getSolidMaterial(0xdc2626, 0.42, 0.08);
  const cooktopMat = createWallMaterial({
    map: getInductionCooktopTexture(),
    emissive: 0xffffff,
    emissiveMap: getInductionCooktopTexture(),
    emissiveIntensity: 0.32,
    roughness: 0.16,
    metalness: 0.25,
  });
  const wineGlassFrontMat = new THREE.MeshStandardMaterial({
    color: 0x101c26,
    roughness: 0.08,
    metalness: 0.4,
    transparent: true,
    opacity: 0.36,
  });
  const wineEmeraldMat = createWallMaterial({
    color: 0x0f6b4b,
    emissive: 0x063827,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.2,
  });
  const wineBurgundyMat = createWallMaterial({
    color: 0x6b1428,
    emissive: 0x360814,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.2,
  });
  const citrusOrangeMat = getSolidMaterial(0xf59e0b, 0.62, 0.02);
  const limeGreenMat = getSolidMaterial(0x65a30d, 0.64, 0.02);
  const warmCoveMat = createNeonMaterial(0xffd28a, 1.42);
  const lampShadeMat = createNeonMaterial(0xffe7b8, 1.5);
  const fridgeCyanLedMat = createNeonMaterial(0x38bdf8, 1.45);
  const ovenAmberLedMat = createNeonMaterial(0xffa940, 1.48);

  // ==========================================================================
  // 1. REAR ARCHITECTURAL CABINETRY WALL (North Wall, z = 492.6 .. 493.55)
  // ==========================================================================
  // 1a. Built-in Sub-Zero Style French-Door Brushed-Chrome Refrigerator (x = 138.35)
  const fridgeX = 138.35;
  wbGf.placeBoxOn(1.56, 2.58, 0.82, fridgeX, floorY, 493.02, charcoalCabMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-fridge-surround',
  });
  // Left & Right Brushed Chrome French Doors + Vertical Bar Handles
  for (const side of [-1, 1]) {
    wbGf.placeBoxOn(0.68, 1.72, 0.08, fridgeX + side * 0.36, floorY + 0.72, 493.48, shared.chrome, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addBox(0.035, 0.76, 0.05, fridgeX + side * 0.08, floorY + 1.42, 493.56, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Lower Chrome Freezer Drawer + Horizontal Handle
  wbGf.placeBoxOn(1.4, 0.62, 0.08, fridgeX, floorY + 0.06, 493.48, shared.chrome, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.76, 0.035, 0.05, fridgeX, floorY + 0.56, 493.56, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Recessed Ice/Water Dispenser Alcove with Cyan Status LED
  wbGf.addBox(0.28, 0.38, 0.05, fridgeX - 0.36, floorY + 1.48, 493.54, darkMetalMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.18, 0.04, 0.03, fridgeX - 0.36, floorY + 1.62, 493.57, fridgeCyanLedMat, {
    castShadow: false,
  });

  // 1b. Central Chef's Cooking Station (x = 139.25 .. 146.35, z = 492.65 .. 493.45)
  const cookCx = 142.8;
  const cookW = 7.05;
  // Lower matte-charcoal cabinetry + toe-kick plinth
  wbGf.placeBoxOn(cookW, 0.88, 0.76, cookCx, floorY, 493.02, charcoalCabMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-kitchen-base-cabs',
  });
  // Individual drawer fronts & slim brushed-brass pulls across lower cabinetry
  for (let i = 0; i < 6; i++) {
    const dx = 139.85 + i * 1.18;
    if (i === 2 || i === 3) continue; // Center occupied by built-in double wall oven!
    wbGf.addBox(0.68, 0.03, 0.04, dx, floorY + 0.74, 493.44, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addBox(0.68, 0.03, 0.04, dx, floorY + 0.38, 493.44, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Built-in Stainless Double Oven centered below cooktop (x = 142.8)
  wbGf.placeBoxOn(1.18, 0.78, 0.08, cookCx, floorY + 0.08, 493.44, shared.chrome, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-kitchen-oven',
  });
  wbGf.addBox(0.92, 0.42, 0.04, cookCx, floorY + 0.42, 493.5, darkMetalMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.84, 0.035, 0.05, cookCx, floorY + 0.68, 493.54, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.24, 0.05, 0.03, cookCx, floorY + 0.79, 493.5, ovenAmberLedMat, {
    castShadow: false,
  });

  // Honed Carrara Marble Countertop & Full-Height Bookmatched Backsplash
  wbGf.placeBoxOn(cookW + 0.06, 0.06, 0.84, cookCx, floorY + 0.88, 493.06, marbleMat, {
    collidePlayer: true,
    tag: 'villa-kitchen-countertop',
  });
  wbGf.placeBoxOn(cookW, 0.96, 0.06, cookCx, floorY + 0.94, 492.68, marbleMat, {
    castShadow: false,
    tag: 'villa-kitchen-backsplash',
  });

  // Recessed 4-Zone Black Ceramic Induction Cooktop + Copper Sauté Pan & Stainless Stockpot!
  wbGf.placeBoxOn(1.22, 0.025, 0.62, cookCx, floorY + 0.94, 493.08, cooktopMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-kitchen-cooktop',
  });
  // Copper Sauté Pan on active burner
  wbGf.addStaticGeometry(
    new THREE.CylinderGeometry(0.16, 0.14, 0.07, 14),
    copperMat,
    cookCx + 0.14,
    floorY + 1.0,
    493.02,
    { castShadow: false, tier: 'detail' }
  );
  wbGf.addBox(0.24, 0.02, 0.03, cookCx + 0.36, floorY + 1.02, 493.02, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Brushed Stainless Stockpot with Lid on left burner
  wbGf.addStaticGeometry(
    new THREE.CylinderGeometry(0.14, 0.13, 0.18, 12),
    shared.chrome,
    cookCx - 0.32,
    floorY + 1.05,
    492.98,
    { castShadow: false, tier: 'detail' }
  );
  // Magnetic Walnut Knife Strip & Spice Canisters along Backsplash
  wbGf.addBox(0.56, 0.07, 0.04, cookCx - 1.95, floorY + 1.38, 492.74, walnutMat, {
    castShadow: false,
    tier: 'detail',
  });
  for (let k = 0; k < 4; k++) {
    wbGf.addBox(0.03, 0.22, 0.02, cookCx - 2.12 + k * 0.11, floorY + 1.36, 492.77, shared.chrome, {
      castShadow: false,
      tier: 'detail',
    });
  }
  for (let sp = 0; sp < 4; sp++) {
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.045, 0.045, 0.14, 8),
      sp % 2 === 0 ? brassMat : ceramicWhiteMat,
      cookCx + 1.85 + sp * 0.16,
      floorY + 1.01,
      492.84,
      { castShadow: false, tier: 'detail' }
    );
  }

  // Sculpted Floating Range Hood Canopy & Upper Fluted-Walnut Cabinets + Under-Cabinet Warm LED!
  wbGf.placeBoxOn(1.55, 0.72, 0.68, cookCx, floorY + 1.98, 492.98, charcoalCabMat, {
    cameraBlock: true,
    tag: 'villa-kitchen-range-hood',
  });
  wbGf.placeBoxOn(0.58, ceilY - (floorY + 2.7), 0.42, cookCx, floorY + 2.7, 492.88, charcoalCabMat, {
    castShadow: false,
    tag: 'villa-kitchen-hood-chimney',
  });
  wbGf.addBox(1.58, 0.04, 0.04, cookCx, floorY + 2.0, 493.34, brassMat, { castShadow: false, tier: 'detail' });
  wbGf.addBox(1.36, 0.03, 0.05, cookCx, floorY + 1.95, 493.12, warmCoveMat, { castShadow: false });

  // Flanking Upper Walnut Floating Cabinets & Backlit Glassware Shelves (Left & Right of Range Hood)
  for (const wingX of [140.45, 145.15]) {
    wbGf.placeBoxOn(2.35, 0.96, 0.46, wingX, floorY + 2.05, 492.86, walnutMat, {
      cameraBlock: true,
      tag: 'villa-kitchen-upper-cab',
    });
    // Under-cabinet warm LED strip illuminating marble backsplash
    wbGf.addBox(2.22, 0.035, 0.05, wingX, floorY + 2.02, 492.92, warmCoveMat, { castShadow: false });
    // Open display shelf below upper cabinet with porcelain bowls & glassware
    wbGf.placeBoxOn(2.15, 0.04, 0.28, wingX, floorY + 1.62, 492.82, walnutMat, {
      castShadow: false,
      tier: 'detail',
    });
    for (let g = 0; g < 5; g++) {
      wbGf.addStaticGeometry(
        new THREE.CylinderGeometry(0.05, 0.04, 0.14, 8),
        g % 2 === 0 ? ceramicWhiteMat : wineGlassFrontMat,
        wingX - 0.8 + g * 0.4,
        floorY + 1.73,
        492.82,
        { castShadow: false, tier: 'detail' }
      );
    }
  }

  // 1c. Illuminated Glass-Front Wine Climate Showcase Tower (East end of back wall, x = 147.25)
  const wineX = 147.25;
  wbGf.placeBoxOn(1.32, 2.65, 0.78, wineX, floorY, 493.02, charcoalCabMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-wine-tower',
  });
  // Recessed interior warm vertical wine-cabinet LED & 5 angled bottle shelves!
  wbGf.addBox(0.04, 2.2, 0.04, wineX - 0.56, floorY + 1.35, 493.34, warmCoveMat, { castShadow: false });
  wbGf.addBox(0.04, 2.2, 0.04, wineX + 0.56, floorY + 1.35, 493.34, warmCoveMat, { castShadow: false });
  for (let row = 0; row < 5; row++) {
    const ry = floorY + 0.44 + row * 0.42;
    wbGf.placeBoxOn(1.06, 0.035, 0.46, wineX, ry, 493.16, walnutMat, {
      castShadow: false,
      tier: 'detail',
    });
    for (let b = 0; b < 5; b++) {
      wbGf.addStaticGeometry(
        new THREE.CylinderGeometry(0.036, 0.038, 0.26, 7),
        (row + b) % 2 === 0 ? wineEmeraldMat : wineBurgundyMat,
        wineX - 0.4 + b * 0.2,
        ry + 0.08,
        493.2,
        { rotX: Math.PI * 0.42, castShadow: false, tier: 'detail' }
      );
    }
  }
  // Smoked glass showcase door + brass handle
  wbGf.addBox(1.16, 2.38, 0.04, wineX, floorY + 1.34, 493.45, wineGlassFrontMat, {
    castShadow: false,
    receiveShadow: false,
  });
  wbGf.addBox(0.035, 0.64, 0.05, wineX - 0.48, floorY + 1.32, 493.5, brassMat, {
    castShadow: false,
    tier: 'detail',
  });

  // First-Aid Wall Kit neatly framed on Kitchen West Pillar (x = 136.84, z = 495.4)
  wbGf.addBox(0.1, 0.46, 0.38, 136.84, floorY + 1.52, 495.4, shared.whiteTrim, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.03, 0.22, 0.07, 136.92, floorY + 1.52, 495.4, redCrossMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.03, 0.07, 0.22, 136.92, floorY + 1.52, 495.4, redCrossMat, {
    castShadow: false,
    tier: 'detail',
  });

  // ==========================================================================
  // 2. CARRARA MARBLE WATERFALL ISLAND, ESPRESSO BAR & 4 DESIGNER BARSTOOLS
  // ==========================================================================
  const islX = 142.7;
  const islZ = 497.1;
  const islW = 4.9;
  const islD = 1.42;
  // Core fluted-walnut & charcoal island body + mitered Carrara marble waterfall slab
  wbGf.placeBoxOn(islW - 0.18, 0.88, islD - 0.22, islX, floorY, islZ - 0.04, charcoalCabMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-kitchen-island-core',
  });
  // Fluted walnut vertical slats along South bar overhang front
  for (let sx = islX - 2.2; sx <= islX + 2.22; sx += 0.16) {
    wbGf.placeBoxOn(0.08, 0.84, 0.06, sx, floorY + 0.02, islZ + 0.56, walnutMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Warm under-bar LED cove strip beneath marble overhang
  wbGf.addBox(islW - 0.32, 0.035, 0.04, islX, floorY + 0.86, islZ + 0.64, warmCoveMat, { castShadow: false });
  // Thick Honed Carrara Marble Countertop + Twin Waterfall Side Slabs!
  wbGf.placeBoxOn(islW, 0.09, islD, islX, floorY + 0.88, islZ, marbleMat, {
    collidePlayer: true,
    tag: 'villa-kitchen-island-top',
  });
  for (const side of [-1, 1]) {
    wbGf.placeBoxOn(0.09, 0.88, islD, islX + side * (islW * 0.5 - 0.045), floorY, islZ, marbleMat, {
      collidePlayer: true,
      tag: 'villa-kitchen-island-waterfall',
    });
  }

  // Under-Mount Brushed-Steel Prep Sink & High-Arc Gooseneck Brass Faucet (x = islX + 0.95)
  const sinkX = islX + 0.95;
  wbGf.placeBoxOn(0.84, 0.025, 0.54, sinkX, floorY + 0.97, islZ - 0.14, darkMetalMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-kitchen-sink',
  });
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sinkX, floorY + 0.97, islZ - 0.46),
    new THREE.Vector3(sinkX, floorY + 1.34, islZ - 0.46),
    new THREE.Vector3(sinkX, floorY + 1.44, islZ - 0.32),
    new THREE.Vector3(sinkX, floorY + 1.26, islZ - 0.2),
  ]);
  wbGf.addStaticGeometry(new THREE.TubeGeometry(faucetCurve, 14, 0.02, 6, false), brassMat, 0, 0, 0, {
    castShadow: false,
    tier: 'detail',
  });

  // High-Detail Italian Chrome Siebträger Espresso Machine + Grinder + Porcelain Cups (x = islX - 1.35)
  const espX = islX - 1.35;
  const espZ = islZ - 0.12;
  wbGf.placeBoxOn(0.66, 0.44, 0.48, espX, floorY + 0.97, espZ, shared.chrome, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-espresso-machine',
  });
  // Top brass cup-warmer rail + 3 stacked white porcelain espresso cups
  wbGf.addBox(0.62, 0.03, 0.42, espX, floorY + 1.44, espZ, brassMat, { castShadow: false, tier: 'detail' });
  for (let c = 0; c < 3; c++) {
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.042, 0.034, 0.075, 8),
      ceramicWhiteMat,
      espX - 0.16 + c * 0.16,
      floorY + 1.45,
      espZ - 0.04,
      { castShadow: false, tier: 'detail' }
    );
  }
  // Dual Portafilter Group Heads + Steam Wand
  for (const gx of [-0.14, 0.14]) {
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.045, 0.042, 0.07, 8),
      darkMetalMat,
      espX + gx,
      floorY + 1.18,
      espZ + 0.27,
      { castShadow: false, tier: 'detail' }
    );
    wbGf.addBox(0.03, 0.03, 0.14, espX + gx, floorY + 1.16, espZ + 0.35, walnutMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Coffee Grinder with Glass Bean Hopper right beside Espresso Machine
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.08, 0.095, 0.26, 10), darkMetalMat, espX - 0.46, floorY + 1.1, espZ - 0.04, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(new THREE.ConeGeometry(0.1, 0.18, 10), wineGlassFrontMat, espX - 0.46, floorY + 1.32, espZ - 0.04, {
    rotX: Math.PI,
    castShadow: false,
    tier: 'detail',
  });

  // Ceramic Tropical Fruit Bowl & Cocktail Shaker Tray on Marble Island
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.22, 0.12, 0.11, 12), ceramicWhiteMat, islX - 0.12, floorY + 1.03, islZ + 0.12, {
    castShadow: false,
    tier: 'detail',
  });
  for (const [fx, fz, mat] of [
    [-0.18, 0.1, citrusOrangeMat],
    [-0.06, 0.14, limeGreenMat],
    [-0.12, 0.04, citrusOrangeMat],
  ] as const) {
    wbGf.addStaticGeometry(new THREE.SphereGeometry(0.06, 8, 6), mat, islX + fx, floorY + 1.1, islZ + fz, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Brass Cocktail Bar Tray + Chrome Shaker & 2 Martini Glasses
  wbGf.placeBoxOn(0.52, 0.025, 0.36, islX + 1.82, floorY + 0.97, islZ + 0.18, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.042, 0.052, 0.22, 10), shared.chrome, islX + 1.72, floorY + 1.1, islZ + 0.18, {
    castShadow: false,
    tier: 'detail',
  });
  for (const mx of [1.9, 2.0]) {
    wbGf.addStaticGeometry(new THREE.ConeGeometry(0.05, 0.07, 8), wineGlassFrontMat, islX + mx, floorY + 1.12, islZ + 0.18, {
      rotX: Math.PI,
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.008, 0.032, 0.09, 6), wineGlassFrontMat, islX + mx, floorY + 1.04, islZ + 0.18, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // 4 Designer Swivel Barstools (Brass Pedestal, Footrest Ring, Cognac Seat & Curved Walnut Backrest)
  for (let i = 0; i < 4; i++) {
    const bx = islX - 1.56 + i * 1.04;
    const bz = islZ + 1.06;
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.04, 0.19, 0.68, 10), darkMetalMat, bx, floorY + 0.34, bz, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addStaticGeometry(new THREE.TorusGeometry(0.17, 0.014, 6, 14), brassMat, bx, floorY + 0.26, bz, {
      rotX: Math.PI * 0.5,
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.24, 0.22, 0.1, 12), cognacLeatherMat, bx, floorY + 0.72, bz, {
      castShadow: false,
      tier: 'detail',
    });
    // Low curved walnut backrest shell
    wbGf.placeBoxOn(0.42, 0.24, 0.07, bx, floorY + 0.74, bz + 0.2, walnutMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // ==========================================================================
  // 3. SUSPENDED BRASS LINEAR PENDANT CHANDELIER OVER ISLAND
  // ==========================================================================
  const pendY = ceilY - 1.12;
  for (const rx of [islX - 1.35, islX + 1.35]) {
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.014, 0.014, 1.08, 6), brassMat, rx, ceilY - 0.56, islZ, {
      castShadow: false,
      tier: 'detail',
    });
  }
  wbGf.addBox(3.6, 0.05, 0.05, islX, pendY, islZ, brassMat, { castShadow: false, tier: 'detail' });
  for (let i = 0; i < 4; i++) {
    const lx = islX - 1.44 + i * 0.96;
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 10), lampShadeMat, lx, pendY - 0.14, islZ, {
      castShadow: false,
    });
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 10), brassMat, lx, pendY - 0.02, islZ, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // ==========================================================================
  // 4. PANORAMIC OCEAN-VIEW BREAKFAST / DINING NOOK (East Glass, x = 146.9, z = 501.6)
  // ==========================================================================
  const dineX = 146.85;
  const dineZ = 501.6;
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.18, 0.34, 0.74, 12), walnutMat, dineX, floorY + 0.37, dineZ, {
    tier: 'detail',
  });
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.88, 0.86, 0.06, 18), marbleMat, dineX, floorY + 0.77, dineZ, {
    tier: 'detail',
    tag: 'villa-kitchen-dining-table',
  });
  wbGf.addCollider({
    minX: dineX - 0.88,
    maxX: dineX + 0.88,
    minY: floorY,
    maxY: floorY + 0.82,
    minZ: dineZ - 0.88,
    maxZ: dineZ + 0.88,
    tag: 'villa-kitchen-dining-col',
  });
  // Ceramic Vase & 2 Wine Glasses on Ocean Dining Table
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10), ceramicWhiteMat, dineX, floorY + 0.91, dineZ, {
    castShadow: false,
    tier: 'detail',
  });
  // 2 Cognac-Leather Dining Chairs flanking the Round Marble Bistro Table
  for (const [cxOff, czOff, rotY] of [
    [-0.95, 0.35, Math.PI * 0.4],
    [0.0, 1.05, Math.PI],
  ] as const) {
    const chX = dineX + cxOff;
    const chZ = dineZ + czOff;
    wbGf.placeBoxOn(0.54, 0.09, 0.52, chX, floorY + 0.44, chZ, cognacLeatherMat, {
      collidePlayer: true,
      tier: 'detail',
    });
    wbGf.addStaticGeometry(new THREE.BoxGeometry(0.52, 0.42, 0.08), walnutMat, chX - Math.sin(rotY) * 0.24, floorY + 0.68, chZ - Math.cos(rotY) * 0.24, {
      rotY,
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.04, 0.16, 0.44, 8), darkMetalMat, chX, floorY + 0.22, chZ, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // ==========================================================================
  // 5. INTERACTABLES (ESPRESSO BAR HEAL, BARSTOOL & OCEAN DINING SEAT)
  // ==========================================================================
  interactables.push(
    {
      id: 'villa-kitchen-espresso-heal',
      label: '[F] Espresso & Hausbar — Kostenlose Erfrischung (♥ 100)',
      position: new THREE.Vector3(espX, floorY + 1.05, islZ + 0.85),
      radius: 2.5,
      onInteract: () => ctx.onHealAtVilla('Hausbar & Siebträger-Espresso'),
    },
    {
      id: 'villa-kitchen-barstool',
      label: '[F] An die Marmor-Hausbar setzen',
      position: new THREE.Vector3(islX + 0.52, floorY + 0.85, islZ + 1.08),
      radius: 2.1,
      seat: {
        seatPosition: new THREE.Vector3(islX + 0.52, floorY + 0.22, islZ + 1.06),
        facingYaw: Math.PI,
        lateralHalfWidth: 0.7,
        exitPosition: new THREE.Vector3(islX + 0.52, floorY, islZ + 1.9),
      },
    },
    {
      id: 'villa-kitchen-dining-seat',
      label: '[F] Hinsetzen — Meerblick-Essplatz',
      position: new THREE.Vector3(dineX - 0.95, floorY + 0.65, dineZ + 0.35),
      radius: 1.9,
      seat: {
        seatPosition: new THREE.Vector3(dineX - 0.95, floorY + 0.06, dineZ + 0.35),
        facingYaw: Math.PI * 0.45,
        exitPosition: new THREE.Vector3(dineX - 1.65, floorY, dineZ + 0.35),
      },
    }
  );
}
