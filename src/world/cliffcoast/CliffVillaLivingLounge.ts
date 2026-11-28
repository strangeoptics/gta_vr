import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { WorldInteractable } from '../../types';
import { NewsTvController } from '../NewsTvController';
import type { SafeSpaceCameraPreset } from '../SafeSpaceRoom';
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

export interface CliffVillaLivingLoungeContext {
  wbGf: WorldBuilder;
  groundInteriorGroup: THREE.Group;
  interactables: WorldInteractable[];
  onWatchTv: () => void;
  onHealAtVilla: (sourceLabel: string) => void;
}

export interface CliffVillaLivingLoungeHandle {
  readonly tv: NewsTvController;
  readonly tvPreset: SafeSpaceCameraPreset;
  update(elapsed: number, dt: number, inGroundLounge: boolean): void;
}

function getLuxuryLoungeRugTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-lounge-rug-v2', () => {
    const [canvas, ctx] = createCanvas(512, 512);
    // Warm sand-ivory woven wool field
    ctx.fillStyle = '#ddd3c2';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle woven herringbone fibers
    ctx.fillStyle = 'rgba(130, 114, 92, 0.09)';
    for (let y = 0; y < 512; y += 6) {
      ctx.fillRect(0, y, 512, 2);
    }
    ctx.fillStyle = 'rgba(255, 250, 240, 0.14)';
    for (let x = 0; x < 512; x += 12) {
      ctx.fillRect(x, 0, 3, 512);
    }

    // Art-Deco Miami Coastal Geometric Gold & Deep-Teal Double Border
    ctx.strokeStyle = '#c9a45c';
    ctx.lineWidth = 10;
    ctx.strokeRect(22, 22, 468, 468);
    ctx.strokeStyle = '#1b4d5c';
    ctx.lineWidth = 4;
    ctx.strokeRect(38, 38, 436, 436);

    // Subtle tonal geometric diamond motif in center
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.28)';
    ctx.lineWidth = 3;
    for (let cx = 128; cx <= 384; cx += 128) {
      for (let cy = 128; cy <= 384; cy += 128) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 44);
        ctx.lineTo(cx + 44, cy);
        ctx.lineTo(cx, cy + 44);
        ctx.lineTo(cx - 44, cy);
        ctx.closePath();
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

function getVintageHifiFaceplateTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-hifi-amp-1986', () => {
    const [canvas, ctx] = createCanvas(256, 64);
    ctx.fillStyle = '#191e26';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, 250, 58);

    // Twin Warm Amber & Cyan 1986 Analog VU Meters
    for (const mx of [24, 96]) {
      ctx.fillStyle = '#1c150c';
      ctx.fillRect(mx, 12, 58, 28);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mx, 12, 58, 28);
      ctx.strokeStyle = '#ffbe55';
      ctx.beginPath();
      ctx.arc(mx + 29, 38, 20, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      // Needle
      ctx.strokeStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.moveTo(mx + 29, 38);
      ctx.lineTo(mx + 41, 18);
      ctx.stroke();
    }
    // Equalizer LED bars
    const barColors = ['#22c55e', '#22c55e', '#84cc16', '#facc15', '#fb923c', '#f43f5e'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = barColors[i];
      const h = 10 + ((i * 7 + 5) % 20);
      ctx.fillRect(172 + i * 11, 42 - h, 7, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}

export function buildCliffVillaLivingLounge(
  ctx: CliffVillaLivingLoungeContext
): CliffVillaLivingLoungeHandle {
  const { wbGf, groundInteriorGroup, interactables } = ctx;
  const shared = getSharedMaterials();

  // Cohesive Luxury 1986 Miami Coastal Material Palette
  const walnutMat = createWallMaterial({
    map: getTeakDeckTexture(2, 4),
    emissive: 0x26150b,
    emissiveIntensity: 0.16,
    roughness: 0.52,
  });
  const marbleMat = createWallMaterial({
    map: getCarraraMarbleTexture(2, 3),
    emissive: 0x2a2824,
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.08,
  });
  const rugMat = createWallMaterial({
    map: getLuxuryLoungeRugTexture(),
    emissive: 0x2b251c,
    emissiveIntensity: 0.16,
    roughness: 0.92,
  });
  const creamBoucleMat = createWallMaterial({
    color: 0xf4efe6,
    emissive: 0x332d24,
    emissiveIntensity: 0.18,
    roughness: 0.86,
  });
  const cognacLeatherMat = createWallMaterial({
    color: 0x9c5a2c,
    emissive: 0x291508,
    emissiveIntensity: 0.16,
    roughness: 0.54,
    metalness: 0.06,
  });
  const tealVelvetMat = createWallMaterial({
    color: 0x1a5666,
    emissive: 0x081e24,
    emissiveIntensity: 0.18,
    roughness: 0.88,
  });
  const terracottaPillowMat = createWallMaterial({
    color: 0xc26542,
    emissive: 0x2a140b,
    emissiveIntensity: 0.16,
    roughness: 0.84,
  });
  const brassMat = getSolidMaterial(0xd4af37, 0.28, 0.84);
  const gunmetalMat = getSolidMaterial(0x1b2028, 0.36, 0.76);
  const darkPebbleMat = getSolidMaterial(0x262321, 0.92, 0.04);
  const speakerGrilleMat = getSolidMaterial(0x171a20, 0.88, 0.12);
  const smokedGlassMat = new THREE.MeshStandardMaterial({
    color: 0x16222c,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.42,
  });
  const clearGlassGuardMat = new THREE.MeshStandardMaterial({
    color: 0xbce8f5,
    roughness: 0.06,
    metalness: 0.2,
    transparent: true,
    opacity: 0.28,
  });
  const hifiFaceMat = createWallMaterial({
    map: getVintageHifiFaceplateTexture(),
    emissive: 0xffffff,
    emissiveMap: getVintageHifiFaceplateTexture(),
    emissiveIntensity: 0.72,
    roughness: 0.26,
  });
  const warmCoveMat = createNeonMaterial(0xffd28a, 1.42);
  const lampGlobeMat = createNeonMaterial(0xffe7b8, 1.52);
  const hearthEmberMat = createNeonMaterial(0xff6b22, 1.62);
  const hearthFlameMat = createNeonMaterial(0xffa438, 1.95, undefined, true);
  const plantLeafMat = getSolidMaterial(0x2e6440, 0.78, 0.02);
  const ceramicWhiteMat = getSolidMaterial(0xeee9e0, 0.32, 0.08);
  const amberBottleMat = createWallMaterial({
    color: 0xb45309,
    emissive: 0x78350f,
    emissiveIntensity: 0.26,
    roughness: 0.14,
    metalness: 0.18,
  });
  const emeraldBottleMat = createWallMaterial({
    color: 0x0f766e,
    emissive: 0x115e59,
    emissiveIntensity: 0.24,
    roughness: 0.14,
    metalness: 0.18,
  });

  const floorY = VILLA_GF_Y; // 8.38
  const ceilY = VILLA_GF_CEIL_Y; // 12.68
  const tvWallX = 137.4;
  const tvWallZ = 511.6;

  // ==========================================================================
  // 1. WOVEN ART-DECO COASTAL AREA RUG (z = 507.2 .. 516.0, x = 138.8 .. 146.8)
  // ==========================================================================
  const rugCx = 142.8;
  const rugCz = 511.6;
  wbGf.placeBoxOn(7.8, 0.024, 8.6, rugCx, floorY + 0.022, rugCz, rugMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-living-rug',
  });

  // ==========================================================================
  // 2. FLUTED-WALNUT & CARRARA-MARBLE MEDIA / BIO-FIREPLACE FEATURE WALL
  // ==========================================================================
  // Full-height central Carrara marble monolith (x = 137.4, z = 509.3 .. 513.9, height 4.18m)
  wbGf.placeBoxOn(0.66, ceilY - floorY - 0.12, 4.5, tvWallX, floorY, tvWallZ, marbleMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-media-marble-wall',
  });
  // Flanking vertical architectural walnut fluted acoustic slat wings (North & South of marble!)
  for (const wingZ of [tvWallZ - 2.9, tvWallZ + 2.9]) {
    wbGf.placeBoxOn(0.54, ceilY - floorY - 0.12, 1.24, tvWallX - 0.04, floorY, wingZ, gunmetalMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'villa-media-wing-back',
    });
    for (let s = -0.5; s <= 0.52; s += 0.16) {
      wbGf.placeBoxOn(0.08, ceilY - floorY - 0.18, 0.08, tvWallX + 0.27, floorY + 0.02, wingZ + s, walnutMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
  }
  // Vertical warm recessed LED accent coves separating marble monolith from walnut slats
  for (const coveZ of [tvWallZ - 2.27, tvWallZ + 2.27]) {
    wbGf.addBox(0.04, ceilY - floorY - 0.35, 0.04, tvWallX + 0.36, floorY + (ceilY - floorY) * 0.5, coveZ, warmCoveMat, {
      castShadow: false,
      tag: 'villa-media-cove-led',
    });
  }

  // Built-in Backlit Display Niche on North Side of Media Wall (z = 507.2 .. 508.1)
  for (let i = 0; i < 4; i++) {
    const sy = floorY + 0.92 + i * 0.72;
    wbGf.placeBoxOn(0.42, 0.05, 1.15, tvWallX + 0.48, sy, tvWallZ - 2.9, walnutMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addBox(0.03, 0.025, 1.02, tvWallX + 0.42, sy - 0.02, tvWallZ - 2.9, warmCoveMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Curated art vases & books on each shelf
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.07, 0.1, 0.28, 10),
      i % 2 === 0 ? ceramicWhiteMat : brassMat,
      tvWallX + 0.5,
      sy + 0.19,
      tvWallZ - 3.15 + (i % 2) * 0.48,
      { castShadow: false, tier: 'detail' }
    );
  }

  // Floating Walnut & Brushed-Brass Media Credenza + 1986 High-End Hi-Fi Audio Stack!
  wbGf.placeBoxOn(0.76, 0.36, 5.4, tvWallX + 0.52, floorY + 0.14, tvWallZ, walnutMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-hifi-credenza',
  });
  // Sleek brass plinth legs & top trim
  for (const lz of [tvWallZ - 2.35, tvWallZ, tvWallZ + 2.35]) {
    wbGf.placeBoxOn(0.58, 0.14, 0.06, tvWallX + 0.52, floorY, lz, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Vintage 1986 Brushed-Aluminum Stereo Amplifier with glowing VU meters
  wbGf.placeBoxOn(0.38, 0.16, 0.62, tvWallX + 0.62, floorY + 0.5, tvWallZ + 1.55, gunmetalMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-hifi-amp',
  });
  wbGf.addBox(0.03, 0.13, 0.56, tvWallX + 0.83, floorY + 0.58, tvWallZ + 1.55, hifiFaceMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Direct-Drive Vinyl Turntable with Black LP Record & Chrome Tonearm
  wbGf.placeBoxOn(0.42, 0.08, 0.54, tvWallX + 0.62, floorY + 0.5, tvWallZ - 1.55, gunmetalMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(
    new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16),
    speakerGrilleMat,
    tvWallX + 0.62,
    floorY + 0.6,
    tvWallZ - 1.55,
    { castShadow: false, tier: 'detail' }
  );
  wbGf.addStaticGeometry(
    new THREE.CylinderGeometry(0.05, 0.05, 0.024, 10),
    terracottaPillowMat,
    tvWallX + 0.62,
    floorY + 0.604,
    tvWallZ - 1.55,
    { castShadow: false, tier: 'detail' }
  );
  // Twin Floorstanding Walnut & Black-Grille Hi-Fi Tower Speakers flanking the Media Wall
  for (const sz of [tvWallZ - 3.25, tvWallZ + 3.25]) {
    wbGf.placeBoxOn(0.46, 1.38, 0.42, tvWallX + 0.62, floorY, sz, walnutMat, {
      collidePlayer: true,
      tier: 'detail',
      tag: 'villa-hifi-speaker',
    });
    wbGf.addBox(0.04, 1.2, 0.34, tvWallX + 0.87, floorY + 0.72, sz, speakerGrilleMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addStaticGeometry(
      new THREE.TorusGeometry(0.11, 0.015, 6, 14),
      brassMat,
      tvWallX + 0.9,
      floorY + 0.58,
      sz,
      { rotY: Math.PI * 0.5, castShadow: false, tier: 'detail' }
    );
    wbGf.addStaticGeometry(
      new THREE.TorusGeometry(0.075, 0.012, 6, 12),
      brassMat,
      tvWallX + 0.9,
      floorY + 0.96,
      sz,
      { rotY: Math.PI * 0.5, castShadow: false, tier: 'detail' }
    );
  }

  // Linear Glass-Front Bio-Ethanol Fireplace with Animated Dancing Flame Tongues!
  wbGf.addBox(0.14, 0.42, 2.5, tvWallX + 0.34, floorY + 0.82, tvWallZ, gunmetalMat, {
    castShadow: false,
    tag: 'villa-hearth-recess',
  });
  wbGf.addBox(0.16, 0.07, 2.2, tvWallX + 0.38, floorY + 0.66, tvWallZ, darkPebbleMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.04, 0.05, 2.05, tvWallX + 0.43, floorY + 0.72, tvWallZ, hearthEmberMat, {
    castShadow: false,
    tag: 'villa-hearth-ember-line',
  });
  // Tempered glass fireplace guard panel
  wbGf.addBox(0.03, 0.32, 2.35, tvWallX + 0.49, floorY + 0.78, tvWallZ, clearGlassGuardMat, {
    castShadow: false,
    receiveShadow: false,
  });

  // Animated linear bio-ethanol flame cones (pooled inside groundInteriorGroup, zero hot-loop allocs)
  const hearthFlames: Array<{ mesh: THREE.Mesh; phase: number; baseH: number }> = [];
  const flameGeo = new THREE.ConeGeometry(0.055, 0.24, 5);
  for (let i = 0; i < 7; i++) {
    const fz = tvWallZ - 0.9 + i * 0.3;
    const fm = new THREE.Mesh(flameGeo, hearthFlameMat);
    fm.position.set(tvWallX + 0.43, floorY + 0.82, fz);
    markAuditSkip(fm);
    groundInteriorGroup.add(fm);
    hearthFlames.push({ mesh: fm, phase: i * 1.17, baseH: 0.78 + (i % 3) * 0.16 });
  }

  // Live Animated PCN 86 Widescreen Home Theater TV with Ambient Bias-Light Halo!
  const tv = new NewsTvController();
  const tvBezelY = floorY + 2.02;
  wbGf.addBox(0.04, 1.48, 2.36, tvWallX + 0.36, tvBezelY, tvWallZ, warmCoveMat, {
    castShadow: false,
    tag: 'villa-tv-bias-halo',
  });
  wbGf.addBox(0.14, 1.42, 2.28, tvWallX + 0.42, tvBezelY, tvWallZ, gunmetalMat, {
    castShadow: false,
    tag: 'villa-tv-bezel',
  });
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: tv.texture,
    emissive: 0xffffff,
    emissiveMap: tv.texture,
    emissiveIntensity: 0.92,
    roughness: 0.18,
    metalness: 0.08,
  });
  const tvScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.24), tvScreenMat);
  tvScreenMesh.position.set(tvWallX + 0.51, tvBezelY, tvWallZ);
  tvScreenMesh.rotation.y = Math.PI * 0.5;
  markAuditSkip(tvScreenMesh);
  groundInteriorGroup.add(tvScreenMesh);

  // ==========================================================================
  // 3. SCULPTED ITALIAN DESIGNER MODULAR L-SECTIONAL SOFA & READING CHAIR
  // ==========================================================================
  const sofaBaseY = floorY + 0.06;
  // Floating walnut plinth base + recessed brass feet (non-overlapping L-corner!)
  wbGf.placeBoxOn(1.18, 0.12, 5.1, 143.75, sofaBaseY + 0.08, tvWallZ + 0.1, walnutMat, {
    collidePlayer: true,
    tag: 'villa-living-sofa-plinth',
  });
  wbGf.placeBoxOn(2.16, 0.12, 1.18, 142.02, sofaBaseY + 0.08, tvWallZ - 2.35, walnutMat, {
    collidePlayer: true,
    tag: 'villa-living-chaise-plinth',
  });
  // 4 Segmented Plush Cream Bouclé Main Seat Cushions + 2 Chaise Cushions
  for (let i = 0; i < 4; i++) {
    const cz = tvWallZ - 1.7 + i * 1.22;
    wbGf.placeBoxOn(1.08, 0.28, 1.16, 143.7, sofaBaseY + 0.2, cz, creamBoucleMat, {
      collidePlayer: true,
      receiveShadow: false,
      tier: 'detail',
    });
    // Angled plush backrest cushion
    wbGf.addStaticGeometry(
      new THREE.BoxGeometry(0.28, 0.52, 1.14),
      creamBoucleMat,
      144.14,
      sofaBaseY + 0.68,
      cz,
      { rotZ: -0.14, castShadow: false, tier: 'detail' }
    );
  }
  for (let i = 0; i < 2; i++) {
    const cxChaise = 141.6 + i * 1.3;
    wbGf.placeBoxOn(1.24, 0.28, 1.08, cxChaise, sofaBaseY + 0.2, tvWallZ - 2.35, creamBoucleMat, {
      collidePlayer: true,
      receiveShadow: false,
      tier: 'detail',
    });
  }
  // Sculpted Armrests & Draped Deep-Teal Cashmere Throw Blanket
  wbGf.placeBoxOn(1.14, 0.44, 0.24, 143.72, sofaBaseY + 0.2, tvWallZ + 2.7, creamBoucleMat, {
    collidePlayer: true,
    tier: 'detail',
  });
  wbGf.placeBoxOn(0.76, 0.06, 1.14, 141.35, sofaBaseY + 0.48, tvWallZ - 2.35, tealVelvetMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Accent Designer Throw Pillows (Teal Velvet, Terracotta Sunset & Brass-Gold)
  const pillowSpecs: Array<[number, number, number, THREE.Material]> = [
    [143.92, tvWallZ - 1.55, 0.22, tealVelvetMat],
    [143.92, tvWallZ - 0.35, -0.18, terracottaPillowMat],
    [143.92, tvWallZ + 1.05, 0.24, tealVelvetMat],
    [143.92, tvWallZ + 2.15, -0.22, terracottaPillowMat],
    [142.85, tvWallZ - 2.68, 0.16, terracottaPillowMat],
  ];
  for (const [px, pz, ry, mat] of pillowSpecs) {
    wbGf.addStaticGeometry(
      new THREE.BoxGeometry(0.16, 0.36, 0.42),
      mat,
      px,
      sofaBaseY + 0.64,
      pz,
      { rotY: ry, rotZ: -0.24, castShadow: false, tier: 'detail' }
    );
  }

  // Sculptural Mid-Century Cognac-Leather Lounge Accent Chair & Ottoman (facing Ocean & Pool!)
  const chairX = 144.8;
  const chairZ = 516.3;
  wbGf.placeBoxOn(0.92, 0.34, 0.88, chairX, floorY + 0.14, chairZ, cognacLeatherMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-living-accent-chair',
  });
  wbGf.addStaticGeometry(
    new THREE.BoxGeometry(0.88, 0.56, 0.22),
    cognacLeatherMat,
    chairX - 0.18,
    floorY + 0.68,
    chairZ - 0.34,
    { rotY: 0.42, rotX: -0.22, castShadow: false, tier: 'detail' }
  );
  wbGf.placeBoxOn(0.68, 0.28, 0.56, chairX + 0.72, floorY + 0.12, chairZ + 0.62, cognacLeatherMat, {
    collidePlayer: true,
    tier: 'detail',
  });

  // ==========================================================================
  // 4. TWO-TIER CARRARA MARBLE & BRUSHED-BRASS COFFEE TABLE + TABLETOP STYLING
  // ==========================================================================
  const tblX = 141.15;
  const tblZ = tvWallZ + 0.25;
  // Honed Carrara marble top + lower smoked glass display shelf + slender brass sled legs
  wbGf.placeBoxOn(1.32, 0.08, 2.38, tblX, sofaBaseY + 0.36, tblZ, marbleMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-living-coffee-table',
  });
  wbGf.placeBoxOn(1.16, 0.03, 2.18, tblX, sofaBaseY + 0.16, tblZ, smokedGlassMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });
  for (const lx of [-0.56, 0.56]) {
    for (const lz of [-1.04, 1.04]) {
      wbGf.placeBoxOn(0.04, 0.36, 0.04, tblX + lx, sofaBaseY, tblZ + lz, brassMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
  }
  // Stacked Art-Deco Hardcover Coffee Table Books
  wbGf.placeBoxOn(0.36, 0.04, 0.46, tblX - 0.24, sofaBaseY + 0.44, tblZ - 0.58, tealVelvetMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.placeBoxOn(0.32, 0.035, 0.42, tblX - 0.22, sofaBaseY + 0.48, tblZ - 0.56, ceramicWhiteMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Brass Serving Tray with Crystal Whiskey Decanter & 2 Tumbler Glasses
  wbGf.placeBoxOn(0.46, 0.025, 0.58, tblX + 0.22, sofaBaseY + 0.44, tblZ + 0.48, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(
    new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8),
    amberBottleMat,
    tblX + 0.22,
    sofaBaseY + 0.57,
    tblZ + 0.38,
    { castShadow: false, tier: 'detail' }
  );
  for (const gx of [0.14, 0.3]) {
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.038, 0.034, 0.09, 8),
      clearGlassGuardMat,
      tblX + gx,
      sofaBaseY + 0.51,
      tblZ + 0.62,
      { castShadow: false, tier: 'detail' }
    );
  }
  // Sculptural Ceramic Centerpiece Vase with Tropical Fronds
  wbGf.addStaticGeometry(
    new THREE.CylinderGeometry(0.08, 0.13, 0.26, 12),
    ceramicWhiteMat,
    tblX - 0.14,
    sofaBaseY + 0.57,
    tblZ + 0.06,
    { castShadow: false, tier: 'detail' }
  );
  for (let f = 0; f < 4; f++) {
    const ang = (f / 4) * Math.PI * 2 + 0.3;
    wbGf.addStaticGeometry(
      new THREE.ConeGeometry(0.08, 0.36, 4),
      plantLeafMat,
      tblX - 0.14 + Math.cos(ang) * 0.1,
      sofaBaseY + 0.78,
      tblZ + 0.06 + Math.sin(ang) * 0.1,
      { rotZ: Math.cos(ang) * 0.55, rotX: Math.sin(ang) * 0.55, castShadow: false, tier: 'detail' }
    );
  }

  // ==========================================================================
  // 5. COFFERED WALNUT CEILING CANOPY, LINEAR GLOBE CHANDELIER & ARCO LAMP
  // ==========================================================================
  // Floating Coffered Walnut-Slat Ceiling Feature directly over the Lounge (y = ceilY - 0.14)
  wbGf.addBox(7.2, 0.1, 7.0, 142.4, ceilY - 0.1, tvWallZ, walnutMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-lounge-ceiling-canopy',
  });
  // Perimeter Warm Cove LED Glow Framing the Floating Ceiling Canopy
  wbGf.addBox(7.28, 0.04, 0.05, 142.4, ceilY - 0.13, tvWallZ - 3.52, warmCoveMat, { castShadow: false });
  wbGf.addBox(7.28, 0.04, 0.05, 142.4, ceilY - 0.13, tvWallZ + 3.52, warmCoveMat, { castShadow: false });
  wbGf.addBox(0.05, 0.04, 7.08, 138.78, ceilY - 0.13, tvWallZ, warmCoveMat, { castShadow: false });
  wbGf.addBox(0.05, 0.04, 7.08, 146.02, ceilY - 0.13, tvWallZ, warmCoveMat, { castShadow: false });

  // Mid-Century Brushed-Brass Linear Mobile Chandelier with 6 Glowing Frosted Glass Globes!
  const chandY = ceilY - 0.98;
  for (const rz of [tblZ - 0.72, tblZ + 0.72]) {
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6),
      brassMat,
      tblX,
      ceilY - 0.55,
      rz,
      { castShadow: false, tier: 'detail' }
    );
  }
  wbGf.addBox(0.05, 0.05, 2.35, tblX, chandY, tblZ, brassMat, { castShadow: false, tier: 'detail' });
  for (let i = 0; i < 3; i++) {
    const gz = tblZ - 0.82 + i * 0.82;
    wbGf.addBox(0.88, 0.03, 0.03, tblX, chandY, gz, brassMat, { castShadow: false, tier: 'detail' });
    for (const gx of [-0.46, 0.46]) {
      wbGf.addStaticGeometry(
        new THREE.SphereGeometry(0.125, 10, 8),
        lampGlobeMat,
        tblX + gx,
        chandY - 0.04,
        gz,
        { castShadow: false }
      );
    }
  }

  // Iconic Arching Brushed-Brass Arco Floor Lamp rising from a Carrara Marble Plinth!
  const arcoX = 144.85;
  const arcoZ = tvWallZ - 2.65;
  wbGf.placeBoxOn(0.32, 0.52, 0.32, arcoX, floorY, arcoZ, marbleMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-arco-lamp-plinth',
  });
  const arcoCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(arcoX, floorY + 0.52, arcoZ),
    new THREE.Vector3(arcoX, floorY + 1.85, arcoZ),
    new THREE.Vector3(arcoX - 0.45, floorY + 2.48, arcoZ + 0.45),
    new THREE.Vector3(arcoX - 1.25, floorY + 2.38, arcoZ + 0.95),
  ]);
  wbGf.addStaticGeometry(new THREE.TubeGeometry(arcoCurve, 18, 0.022, 6, false), shared.chrome, 0, 0, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(
    new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    brassMat,
    arcoX - 1.25,
    floorY + 2.26,
    arcoZ + 0.95,
    { castShadow: false, tier: 'detail' }
  );
  wbGf.addStaticGeometry(
    new THREE.SphereGeometry(0.11, 8, 8),
    lampGlobeMat,
    arcoX - 1.25,
    floorY + 2.18,
    arcoZ + 0.95,
    { castShadow: false }
  );

  // ==========================================================================
  // 6. 1986 BRASS ROLLING BAR CART & ARCHITECTURAL TROPICAL INDOOR PLANTERS
  // ==========================================================================
  const cartX = 147.2;
  const cartZ = tvWallZ + 0.4;
  wbGf.placeBoxOn(0.62, 0.04, 1.05, cartX, floorY + 0.78, cartZ, smokedGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
    tag: 'villa-lounge-bar-cart',
  });
  wbGf.placeBoxOn(0.62, 0.04, 1.05, cartX, floorY + 0.28, cartZ, smokedGlassMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });
  for (const cxOff of [-0.28, 0.28]) {
    for (const czOff of [-0.48, 0.48]) {
      wbGf.placeBoxOn(0.03, 0.84, 0.03, cartX + cxOff, floorY + 0.04, cartZ + czOff, brassMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
  }
  // Stocked liquor bottles & chrome ice bucket on bar cart
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.045, 0.055, 0.28, 8), amberBottleMat, cartX - 0.08, floorY + 0.96, cartZ - 0.26, { castShadow: false, tier: 'detail' });
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.042, 0.052, 0.3, 8), emeraldBottleMat, cartX + 0.08, floorY + 0.97, cartZ - 0.12, { castShadow: false, tier: 'detail' });
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.11, 0.09, 0.2, 10), shared.chrome, cartX, floorY + 0.92, cartZ + 0.24, { castShadow: false, tier: 'detail' });

  // Twin Sculptural Travertine Indoor Tropical Planters framing the Panoramic Ocean Glass!
  for (const [px, pz] of [
    [147.7, 506.8],
    [147.7, 517.4],
  ] as const) {
    wbGf.addStaticGeometry(
      new THREE.CylinderGeometry(0.42, 0.34, 0.62, 12),
      ceramicWhiteMat,
      px,
      floorY + 0.31,
      pz,
      { tier: 'detail', tag: 'villa-lounge-planter' }
    );
    wbGf.addCollider({
      minX: px - 0.42,
      maxX: px + 0.42,
      minY: floorY,
      maxY: floorY + 0.65,
      minZ: pz - 0.42,
      maxZ: pz + 0.42,
      tag: 'villa-lounge-planter-col',
    });
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2 + 0.2;
      wbGf.addStaticGeometry(
        new THREE.ConeGeometry(0.24, 1.35, 5),
        plantLeafMat,
        px + Math.cos(ang) * 0.26,
        floorY + 1.25 + (f % 2) * 0.16,
        pz + Math.sin(ang) * 0.26,
        { rotZ: Math.cos(ang) * 0.42, rotX: Math.sin(ang) * 0.42, castShadow: false, tier: 'detail' }
      );
    }
  }

  // ==========================================================================
  // 7. INTERACTABLES (TV, L-SOFA, OCEAN READING CHAIR & BAR CART REFRESHMENT)
  // ==========================================================================
  interactables.push(
    {
      id: 'villa-home-theater-tv',
      label: '[F] Heimkino-TV ansehen — PCN 86 News',
      getLabel: () => {
        const vhsCount = tv.getRentedVhsCount();
        return vhsCount > 0
          ? `[F] Heimkino-TV ansehen — PCN 86 + ${vhsCount} VHS-Kassette${vhsCount > 1 ? 'n' : ''}`
          : '[F] Heimkino-TV ansehen — PCN 86 News';
      },
      position: new THREE.Vector3(140.1, floorY + 1.1, tvWallZ),
      radius: 3.1,
      onInteract: () => ctx.onWatchTv(),
    },
    {
      id: 'villa-living-sofa-seat',
      label: '[F] Hinsetzen — Panorama-Wohnlounge',
      position: new THREE.Vector3(143.2, floorY + 0.65, tvWallZ + 0.5),
      radius: 2.3,
      seat: {
        seatPosition: new THREE.Vector3(143.55, floorY + 0.12, tvWallZ + 0.5),
        facingYaw: -Math.PI * 0.5,
        lateralHalfWidth: 1.35,
        exitPosition: new THREE.Vector3(142.35, floorY + 0.05, tvWallZ + 0.5),
      },
    },
    {
      id: 'villa-living-reading-chair',
      label: '[F] Hinsetzen — Panorama-Lesesessel (Meerblick)',
      position: new THREE.Vector3(chairX, floorY + 0.65, chairZ),
      radius: 1.95,
      seat: {
        seatPosition: new THREE.Vector3(chairX, floorY + 0.14, chairZ),
        facingYaw: Math.PI * 0.25,
        exitPosition: new THREE.Vector3(chairX - 0.9, floorY + 0.05, chairZ - 0.5),
      },
    },
    {
      id: 'villa-lounge-barcart-drink',
      label: '[F] Cocktail vom Barwagen — Kostenlose Erfrischung (♥ 100)',
      position: new THREE.Vector3(cartX - 0.4, floorY + 0.9, cartZ),
      radius: 2.1,
      onInteract: () => ctx.onHealAtVilla('Panorama-Lounge Barwagen'),
    }
  );

  const tvPreset: SafeSpaceCameraPreset = {
    cameraPos: new THREE.Vector3(tvWallX + 2.45, floorY + 1.56, tvWallZ),
    cameraLookAt: new THREE.Vector3(tvWallX + 0.51, tvBezelY, tvWallZ),
  };

  return {
    tv,
    tvPreset,
    update(elapsed: number, dt: number, inGroundLounge: boolean): void {
      tv.update(elapsed, dt, inGroundLounge);
      if (!inGroundLounge) return;

      const flicker = Math.sin(elapsed * 9.8) * 0.18 + Math.cos(elapsed * 14.6) * 0.09;
      hearthFlameMat.emissiveIntensity = 1.85 + flicker;
      for (let i = 0; i < hearthFlames.length; i++) {
        const f = hearthFlames[i];
        const sy = f.baseH * (0.82 + Math.sin(elapsed * 8.6 + f.phase) * 0.24);
        f.mesh.scale.set(1, sy, 1);
        f.mesh.rotation.z = Math.sin(elapsed * 5.2 + f.phase) * 0.12;
      }
    },
  };
}
