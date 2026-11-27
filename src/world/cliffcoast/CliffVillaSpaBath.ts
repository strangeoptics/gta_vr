import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import { VILLA_UF_CEIL_Y, VILLA_UF_Y } from './CliffCoastLayout';
import { getCarraraMarbleTexture, getTeakDeckTexture } from './CliffCoastTextures';

export interface CliffVillaSpaBathContext {
  wbUf: WorldBuilder;
  interactables: WorldInteractable[];
  onHealAtVilla: (sourceLabel: string) => void;
}

export function buildCliffVillaSpaBath(ctx: CliffVillaSpaBathContext): void {
  const { wbUf, interactables } = ctx;
  const shared = getSharedMaterials();

  const floorY = VILLA_UF_Y; // 13.00
  const ceilY = VILLA_UF_CEIL_Y; // 17.10

  const plasterWallMat = createWallMaterial({
    color: 0xece5da,
    emissive: 0x382b1e,
    emissiveIntensity: 0.22,
    roughness: 0.72,
  });
  const marbleMat = createWallMaterial({
    map: getCarraraMarbleTexture(2, 2),
    emissive: 0x2a2824,
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.08,
  });
  const walnutMat = createWallMaterial({
    map: getTeakDeckTexture(2, 3),
    emissive: 0x24140b,
    emissiveIntensity: 0.16,
    roughness: 0.54,
  });
  const creamRugMat = createWallMaterial({
    color: 0xf0ebe1,
    emissive: 0x302a22,
    emissiveIntensity: 0.16,
    roughness: 0.92,
  });
  const tealTowelMat = getSolidMaterial(0x1f7a8c, 0.84, 0.02);
  const ceramicWhiteMat = getSolidMaterial(0xf5f2ec, 0.24, 0.08);
  const brassMat = getSolidMaterial(0xd4af37, 0.28, 0.84);
  const darkMetalMat = getSolidMaterial(0x1a1f28, 0.4, 0.74);
  const spaWaterMat = createWallMaterial({
    color: 0x34c6d8,
    emissive: 0x168a9c,
    emissiveIntensity: 0.32,
    roughness: 0.12,
  });
  const glassPartitionMat = new THREE.MeshStandardMaterial({
    color: 0xb8e4ef,
    roughness: 0.08,
    metalness: 0.22,
    transparent: true,
    opacity: 0.28,
  });
  const frostedGlassMat = new THREE.MeshStandardMaterial({
    color: 0xd8eef5,
    roughness: 0.48,
    metalness: 0.08,
    transparent: true,
    opacity: 0.58,
  });
  const plantLeafMat = getSolidMaterial(0x2f6b44, 0.8, 0.02);
  const warmCoveMat = createNeonMaterial(0xffd28a, 1.42);
  const candleFlameMat = createNeonMaterial(0xffb347, 1.85);

  // ==========================================================================
  // 1. SOUTH BATHROOM PARTITION WALLS & BOOKMATCHED CARRARA MARBLE CLADDING
  // ==========================================================================
  // South Bathroom Partition Wall with doorway at x = 141.2..143.4
  wbUf.placeBoxOn(3.1, ceilY - floorY, 0.26, 139.55, floorY, 501.8, plasterWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-bath-wall-sw',
  });
  wbUf.placeBoxOn(4.4, ceilY - floorY, 0.26, 145.7, floorY, 501.8, plasterWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-bath-wall-se',
  });
  // Full-height Carrara Marble Feature Wall along North Spa Wall (z = 492.58, proud of structural North wall)
  wbUf.placeBoxOn(9.8, ceilY - floorY - 0.12, 0.06, 143.0, floorY + 0.04, 492.58, marbleMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-bath-north-marble',
  });

  // Plush Cream Bath Mat in front of Vanity + Slatted Teak Spa Platform under Bathtub
  wbUf.placeBoxOn(3.4, 0.02, 0.95, 141.3, floorY + 0.024, 494.15, creamRugMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-bath-rug',
  });
  wbUf.placeBoxOn(2.15, 0.04, 2.9, 146.2, floorY + 0.024, 497.4, walnutMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-bath-tub-teak-mat',
  });

  // ==========================================================================
  // 2. FREESTANDING OCEAN-VIEW SOAKING BATHTUB, BRASS FILLER & SPA CADDY
  // ==========================================================================
  const tubX = 146.25;
  const tubZ = 497.4;
  // Sculptural oval soaking tub shell (12-seg faceted cylinder scaled oval -> sleek & VR-light!)
  const tubGeo = new THREE.CylinderGeometry(0.64, 0.54, 0.62, 12);
  tubGeo.scale(1.0, 1.0, 1.62);
  wbUf.addStaticGeometry(tubGeo, ceramicWhiteMat, tubX, floorY + 0.37, tubZ, {
    tier: 'detail',
    tag: 'villa-ocean-bathtub',
  });
  // Warm glowing turquoise bathwater surface recessed cleanly inside tub rim
  const waterGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.04, 12);
  waterGeo.scale(1.0, 1.0, 1.5);
  wbUf.addStaticGeometry(waterGeo, spaWaterMat, tubX, floorY + 0.62, tubZ, {
    castShadow: false,
    tier: 'detail',
  });
  wbUf.addCollider({
    minX: tubX - 0.66,
    maxX: tubX + 0.66,
    minY: floorY,
    maxY: floorY + 0.7,
    minZ: tubZ - 1.05,
    maxZ: tubZ + 1.05,
    tag: 'villa-bathtub-collider',
  });
  // Floor-Mounted Brushed-Brass Freestanding Tub Filler Column & Spout
  wbUf.addStaticGeometry(new THREE.CylinderGeometry(0.032, 0.045, 0.92, 6), brassMat, tubX - 0.82, floorY + 0.52, tubZ, {
    castShadow: false,
    tier: 'detail',
  });
  wbUf.addBox(0.32, 0.035, 0.04, tubX - 0.66, floorY + 0.96, tubZ, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Floating Walnut Bath Caddy Tray bridging across tub with glowing spa candle & folded towel
  wbUf.placeBoxOn(1.22, 0.04, 0.28, tubX, floorY + 0.7, tubZ + 0.25, walnutMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbUf.addStaticGeometry(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 6), ceramicWhiteMat, tubX - 0.22, floorY + 0.79, tubZ + 0.25, {
    castShadow: false,
    tier: 'detail',
  });
  wbUf.addBox(0.025, 0.04, 0.025, tubX - 0.22, floorY + 0.87, tubZ + 0.25, candleFlameMat, {
    castShadow: false,
  });
  wbUf.placeBoxOn(0.28, 0.06, 0.2, tubX + 0.24, floorY + 0.74, tubZ + 0.25, tealTowelMat, {
    castShadow: false,
    tier: 'detail',
  });

  // ==========================================================================
  // 3. DOUBLE FLOATING MARBLE & WALNUT VANITY WITH BACKLIT MIRRORS
  // ==========================================================================
  const vanX = 141.3;
  const vanZ = 493.02;
  // Floating walnut cabinetry with brass drawer pulls + warm under-vanity floor LED glow!
  wbUf.placeBoxOn(4.0, 0.48, 0.66, vanX, floorY + 0.34, vanZ, walnutMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-bath-vanity-cab',
  });
  wbUf.addBox(3.8, 0.03, 0.04, vanX, floorY + 0.32, vanZ + 0.24, warmCoveMat, { castShadow: false });
  // Thick Honed Carrara Marble Vanity Top
  wbUf.placeBoxOn(4.08, 0.08, 0.72, vanX, floorY + 0.82, vanZ + 0.02, marbleMat, {
    collidePlayer: true,
    tag: 'villa-bath-vanity',
  });
  // Twin Vessel Sinks, Brass Wall Faucets, Backlit Mirrors & Vertical Brass Sconces!
  for (const sx of [140.25, 142.35]) {
    wbUf.addBox(0.95, 0.025, 0.04, sx, floorY + 0.7, vanZ + 0.36, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Ceramic Oval Vessel Basin
    const sinkGeo = new THREE.CylinderGeometry(0.28, 0.22, 0.14, 10);
    sinkGeo.scale(1.25, 1.0, 0.92);
    wbUf.addStaticGeometry(sinkGeo, ceramicWhiteMat, sx, floorY + 0.97, vanZ + 0.05, {
      castShadow: false,
      tier: 'detail',
    });
    // Brushed Brass Faucet Spout
    wbUf.addBox(0.035, 0.14, 0.035, sx, floorY + 0.98, vanZ - 0.22, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbUf.addBox(0.035, 0.03, 0.18, sx, floorY + 1.04, vanZ - 0.14, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Backlit Frameless Vanity Mirror with Warm Halo
    wbUf.addBox(1.26, 1.18, 0.03, sx, floorY + 1.72, 492.64, warmCoveMat, { castShadow: false });
    wbUf.addBox(1.18, 1.1, 0.04, sx, floorY + 1.72, 492.69, shared.chrome, {
      castShadow: false,
      tag: 'villa-bath-mirror',
    });
  }
  // Vertical Brass Vanity Sconce Lights flanking & between the mirrors
  for (const lx of [139.42, 141.3, 143.18]) {
    wbUf.addBox(0.04, 0.56, 0.05, lx, floorY + 1.72, 492.68, brassMat, { castShadow: false, tier: 'detail' });
    wbUf.addBox(0.03, 0.44, 0.04, lx, floorY + 1.72, 492.73, warmCoveMat, { castShadow: false });
  }

  // ==========================================================================
  // 4. WALK-IN FRAMELESS GLASS RAIN SHOWER (NE Corner: x = 144.4..147.8, z = 492.6..495.2)
  // ==========================================================================
  // Raised marble shower curb + linear brass floor drain
  wbUf.placeBoxOn(0.14, 0.08, 2.55, 144.42, floorY, 493.88, marbleMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbUf.addBox(0.08, 0.02, 1.4, 146.9, floorY + 0.025, 493.85, brassMat, { castShadow: false, tier: 'detail' });
  // Frameless glass shower screen + vertical brushed-brass edge channel
  wbUf.placeBoxOn(0.08, 2.42, 2.35, 144.42, floorY + 0.08, 493.85, glassPartitionMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-rain-shower-glass',
  });
  wbUf.placeBoxOn(0.1, 2.44, 0.06, 144.42, floorY + 0.08, 495.09, brassMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Overhead Square Brushed-Brass Rain Shower Head + Wall Mixer & Illuminated Spa Niche!
  wbUf.addStaticGeometry(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), brassMat, 146.15, ceilY - 0.78, 493.85, {
    castShadow: false,
    tier: 'detail',
  });
  wbUf.addBox(0.42, 0.04, 0.42, 146.15, ceilY - 1.52, 493.85, brassMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-rain-shower-head',
  });
  wbUf.addBox(0.28, 0.16, 0.05, 146.15, floorY + 1.24, 492.66, brassMat, { castShadow: false, tier: 'detail' });
  // Illuminated recessed marble shampoo niche with spa bottles
  wbUf.addBox(0.76, 0.36, 0.06, 145.45, floorY + 1.42, 492.66, darkMetalMat, { castShadow: false, tier: 'detail' });
  wbUf.addBox(0.7, 0.025, 0.03, 145.45, floorY + 1.58, 492.71, warmCoveMat, { castShadow: false });
  for (let b = 0; b < 3; b++) {
    wbUf.addStaticGeometry(
      new THREE.CylinderGeometry(0.032, 0.036, 0.16, 6),
      b === 1 ? tealTowelMat : ceramicWhiteMat,
      145.25 + b * 0.2,
      floorY + 1.33,
      492.72,
      { castShadow: false, tier: 'detail' }
    );
  }

  // ==========================================================================
  // 5. HEATED TOWEL WARMER, TEAK SPA BENCH, PRIVATE WC ALCOVE & TROPICAL PLANTER
  // ==========================================================================
  // Wall-Mounted Brushed-Brass Heated Towel Warmer Ladder (West Wall, x = 138.05, z = 496.6)
  for (const tz of [496.25, 496.95]) {
    wbUf.addBox(0.04, 1.35, 0.04, 138.06, floorY + 1.42, tz, brassMat, { castShadow: false, tier: 'detail' });
  }
  for (let r = 0; r < 5; r++) {
    wbUf.addBox(0.03, 0.03, 0.72, 138.08, floorY + 0.92 + r * 0.25, 496.6, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Plush draped towels on heated warmer
  wbUf.addBox(0.08, 0.34, 0.42, 138.12, floorY + 1.62, 496.6, ceramicWhiteMat, { castShadow: false, tier: 'detail' });
  wbUf.addBox(0.08, 0.28, 0.38, 138.12, floorY + 1.15, 496.6, tealTowelMat, { castShadow: false, tier: 'detail' });

  // Sculptural Teak Spa Dressing Bench (center-south, x = 142.8, z = 498.6)
  wbUf.placeBoxOn(1.45, 0.08, 0.52, 142.8, floorY + 0.38, 498.6, walnutMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-spa-bench',
  });
  for (const bx of [142.22, 143.38]) {
    wbUf.placeBoxOn(0.08, 0.38, 0.46, bx, floorY, 498.6, darkMetalMat, { castShadow: false, tier: 'detail' });
  }
  wbUf.placeBoxOn(0.36, 0.1, 0.28, 143.25, floorY + 0.46, 498.6, ceramicWhiteMat, { castShadow: false, tier: 'detail' });

  // Private Wall-Hung Designer Porcelain WC behind Frosted-Glass Privacy Screen (SW corner: x = 138.6, z = 500.6)
  wbUf.placeBoxOn(1.55, 2.05, 0.08, 138.85, floorY, 499.3, frostedGlassMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-bath-wc-screen',
  });
  wbUf.placeBoxOn(0.56, 0.34, 0.42, 138.45, floorY + 0.12, 500.55, ceramicWhiteMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-bath-wc',
  });
  wbUf.addBox(0.03, 0.14, 0.24, 138.02, floorY + 1.05, 500.55, shared.chrome, { castShadow: false, tier: 'detail' });

  // Tropical Spa Bamboo Planter by the Panoramic Ocean Window (SE corner: x = 147.2, z = 500.8)
  wbUf.addStaticGeometry(new THREE.CylinderGeometry(0.32, 0.26, 0.52, 8), ceramicWhiteMat, 147.2, floorY + 0.26, 500.8, {
    tier: 'detail',
  });
  for (let s = 0; s < 4; s++) {
    const ang = (s / 4) * Math.PI * 2 + 0.3;
    wbUf.addStaticGeometry(
      new THREE.ConeGeometry(0.18, 1.15, 4),
      plantLeafMat,
      147.2 + Math.cos(ang) * 0.16,
      floorY + 1.02 + (s % 2) * 0.12,
      500.8 + Math.sin(ang) * 0.16,
      { rotZ: Math.cos(ang) * 0.35, rotX: Math.sin(ang) * 0.35, castShadow: false, tier: 'detail' }
    );
  }

  // ==========================================================================
  // 6. INTERACTABLE: OCEAN-VIEW SPA BATH FULL HEAL
  // ==========================================================================
  interactables.push({
    id: 'villa-spa-ocean-bath',
    label: '[F] Meerblick-Wannenbad nehmen — ♥ Vollheilung (100 HP)',
    position: new THREE.Vector3(tubX - 0.55, floorY + 0.75, tubZ),
    radius: 2.35,
    onInteract: () => ctx.onHealAtVilla('Marmor-Spa Meerblick-Bad'),
    seat: {
      seatPosition: new THREE.Vector3(tubX, floorY + 0.08, tubZ - 0.22),
      facingYaw: Math.PI * 0.5,
      exitPosition: new THREE.Vector3(tubX - 1.35, floorY, tubZ),
    },
  });
}
