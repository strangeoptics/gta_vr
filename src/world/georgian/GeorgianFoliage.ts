import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import type { WorldBuilder } from '../kit/BuildKit';
import { getSolidMaterial } from '../kit/MaterialLibrary';
import { getGeorgianMenuStandTexture } from './GeorgianTextures';

export interface GeorgianFoliageLayout {
  frontX: number;
  centerZ: number;
  baseY: number;
  widthZ: number;
}

/**
 * Adds a procedural palm tree (trunk + multi-tiered frond crown) batched directly
 * into the WorldBuilder so it casts crisp shadows across the turquoise hotel facade.
 */
function addHeroPalm(
  kit: WorldBuilder,
  x: number,
  baseY: number,
  z: number,
  height: number,
  leanX: number,
  leanZ: number,
  frondScale: number,
  seed: number
): void {
  const trunkMat = getSolidMaterial(0x7c5f48, 0.92, 0.02);
  const crownBaseMat = getSolidMaterial(0x5d4532, 0.9, 0.02);
  const frondMatA = getSolidMaterial(0x3a6434, 0.8, 0.03);
  const frondMatB = getSolidMaterial(0x4a783b, 0.78, 0.03);
  const rand = createSeededRandom(seed);

  const segments = Math.max(8, Math.round(height / 1.45));
  const segH = height / segments;
  let cx = x;
  let cy = baseY;
  let cz = z;

  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const rBot = (0.31 - t * 0.11) * Math.max(0.85, frondScale * 0.75);
    const rTop = (0.29 - t * 0.11) * Math.max(0.85, frondScale * 0.75);
    const dx = leanX * (0.35 + t * 0.85) * (segH / height);
    const dz = leanZ * (0.35 + t * 0.85) * (segH / height);

    kit.addStaticGeometry(
      new THREE.CylinderGeometry(rTop, rBot, segH * 1.06, 8),
      trunkMat,
      cx + dx * 0.5,
      cy + segH * 0.5,
      cz + dz * 0.5,
      {
        rotX: dz * 0.45,
        rotZ: -dx * 0.45,
        castShadow: true,
        receiveShadow: true,
        tag: 'georgian-palm-trunk',
      }
    );

    cx += dx;
    cy += segH * 0.98;
    cz += dz;
  }

  // Fibrous palm skirt / crownshaft collar
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.24, 0.34, 0.85, 8),
    crownBaseMat,
    cx,
    cy - 0.15,
    cz,
    { castShadow: true, tag: 'georgian-palm-crown' }
  );

  // Solid player & vehicle collider around the base of the trunk
  kit.addCollider({
    minX: x - 0.36,
    maxX: x + 0.36,
    minY: baseY,
    maxY: baseY + 3.4,
    minZ: z - 0.36,
    maxZ: z + 0.36,
    tag: 'georgian-palm-trunk',
  });
  kit.addVehicleCollider({
    minX: x - 0.38,
    maxX: x + 0.38,
    minY: baseY,
    maxY: baseY + 3.4,
    minZ: z - 0.38,
    maxZ: z + 0.38,
    tag: 'georgian-palm-trunk',
  });

  // 3-tiered radiating palm frond crown
  const tiers: Array<{ count: number; pitch: number; yOff: number; len: number }> = [
    { count: 8, pitch: 0.78, yOff: -0.05, len: 3.1 * frondScale },
    { count: 9, pitch: 0.36, yOff: 0.24, len: 3.45 * frondScale },
    { count: 6, pitch: -0.22, yOff: 0.48, len: 2.55 * frondScale },
  ];

  tiers.forEach((tier, tIdx) => {
    for (let f = 0; f < tier.count; f++) {
      const yaw = (f / tier.count) * Math.PI * 2 + tIdx * 0.42 + (rand() - 0.5) * 0.18;
      const frondGeo = new THREE.ConeGeometry(0.46 * frondScale, tier.len, 4);
      frondGeo.rotateX(Math.PI * 0.5);
      frondGeo.scale(1.0, 0.18, 1.0);
      frondGeo.translate(0, 0, tier.len * 0.48);

      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tier.pitch, yaw, 0, 'YXZ'));
      const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');

      kit.addStaticGeometry(
        frondGeo,
        (f + tIdx) % 2 === 0 ? frondMatA : frondMatB,
        cx,
        cy + tier.yOff,
        cz,
        {
          rotX: e.x,
          rotY: e.y,
          rotZ: e.z,
          castShadow: true,
          receiveShadow: false,
          tag: 'georgian-palm-frond',
        }
      );
    }
  });
}

/**
 * Adds a lush cluster of tropical coastal shrubs, palm fronds, and agave leaves
 * rooted inside a street-front planter box.
 */
function addPlanterGreenery(
  kit: WorldBuilder,
  x: number,
  soilY: number,
  z: number,
  spanZ: number,
  seed: number
): void {
  const leafDark = getSolidMaterial(0x28562b, 0.82, 0.02);
  const leafMid = getSolidMaterial(0x3f7836, 0.78, 0.02);
  const leafBright = getSolidMaterial(0x63943c, 0.76, 0.02);
  const mats = [leafDark, leafMid, leafBright];
  const rand = createSeededRandom(seed);

  const clusterCount = Math.max(2, Math.round(spanZ / 1.05));
  for (let i = 0; i < clusterCount; i++) {
    const cz = z - spanZ * 0.42 + (spanZ * 0.84 * i) / Math.max(1, clusterCount - 1) + (rand() - 0.5) * 0.18;
    const cx = x + (rand() - 0.5) * 0.32;
    const r = 0.34 + rand() * 0.22;

    // Rounded tropical bush mass
    kit.addStaticGeometry(
      new THREE.DodecahedronGeometry(r, 1),
      mats[i % mats.length],
      cx,
      soilY + r * 0.72,
      cz,
      { castShadow: true, receiveShadow: true, tag: 'georgian-shrub' }
    );

    // Tall fanned bird-of-paradise / palm blades rising above the planter
    const bladeCount = 3 + (i % 2);
    for (let b = 0; b < bladeCount; b++) {
      const ang = (b / bladeCount) * Math.PI * 2 + rand() * 0.6;
      const bladeH = 0.75 + rand() * 0.55;
      const bladeGeo = new THREE.ConeGeometry(0.14, bladeH, 4);
      bladeGeo.scale(1.0, 1.0, 0.28);
      bladeGeo.translate(0, bladeH * 0.45, 0);
      kit.addStaticGeometry(
        bladeGeo,
        mats[(i + b + 1) % mats.length],
        cx + Math.cos(ang) * 0.12,
        soilY + 0.18,
        cz + Math.sin(ang) * 0.12,
        {
          rotX: Math.sin(ang) * 0.35,
          rotY: ang,
          rotZ: -Math.cos(ang) * 0.35,
          castShadow: false,
          tag: 'georgian-blade',
        }
      );
    }
  }
}

/**
 * Builds the iconic street-front landscape of The Georgian Hotel:
 * - Row of coastal turquoise rectangular planter boxes flanking the central marble steps
 * - White ceramic entry pots right next to the steps
 * - Sidewalk menu pedestal stand on the left (+Z)
 * - Towering Mexican Fan Palm on the left (+Z) sidewalk & lush Date Palm on the right (-Z)
 */
export function buildGeorgianFoliage(kit: WorldBuilder, layout: GeorgianFoliageLayout): void {
  const { frontX, centerZ, baseY, widthZ } = layout;

  const planterMat = getSolidMaterial(0x4b93b5, 0.62, 0.06);
  const planterTrimMat = getSolidMaterial(0x3a7a99, 0.68, 0.08);
  const soilMat = getSolidMaterial(0x3a2c20, 0.95, 0.0);
  const ceramicWhiteMat = getSolidMaterial(0xf3efe4, 0.42, 0.06);
  const woodStandMat = getSolidMaterial(0x6c4a30, 0.75, 0.04);

  const planterX = frontX + 4.35;
  const planterDepthX = 1.08;
  const planterH = 0.88;
  const entryHalfGap = 2.45; // Keeps the central marble steps wide open!

  // Left (+Z) and Right (-Z) runs of turquoise rectangular planter boxes
  const wingRunZ = widthZ * 0.5 - entryHalfGap + 1.8;
  const boxCountPerWing = 4;
  const boxGap = 0.14;
  const boxLenZ = (wingRunZ - boxGap * (boxCountPerWing - 1)) / boxCountPerWing;

  for (const side of [-1, 1]) {
    for (let i = 0; i < boxCountPerWing; i++) {
      const bz =
        centerZ +
        side * (entryHalfGap + boxLenZ * 0.5 + i * (boxLenZ + boxGap));

      // Main turquoise planter body (solid collider for player & vehicles)
      kit.placeBoxOn(planterDepthX, planterH, boxLenZ, planterX, baseY, bz, planterMat, {
        collidePlayer: true,
        collideVehicle: true,
        cameraBlock: true,
        tag: 'georgian-planter',
      });
      // Subtle top coping rim
      kit.placeBoxOn(
        planterDepthX + 0.08,
        0.07,
        boxLenZ + 0.08,
        planterX,
        baseY + planterH,
        bz,
        planterTrimMat,
        { castShadow: false, tag: 'georgian-planter-rim' }
      );
      // Recessed dark soil bed (strictly above rim top to avoid coplanar Z-fighting)
      kit.placeBoxOn(
        planterDepthX - 0.16,
        0.025,
        boxLenZ - 0.16,
        planterX,
        baseY + planterH + 0.072,
        bz,
        soilMat,
        { castShadow: false, tag: 'georgian-planter-soil' }
      );

      addPlanterGreenery(
        kit,
        planterX,
        baseY + planterH + 0.05,
        bz,
        boxLenZ - 0.25,
        193350 + (side > 0 ? 100 : 0) + i * 17
      );
    }
  }

  // White ceramic potted plants flanking the bottom of the central marble staircase
  const potOffsets: Array<[number, number, number]> = [
    [frontX + 4.35, centerZ + 2.15, 0.26],
    [frontX + 4.78, centerZ + 1.92, 0.2],
    [frontX + 4.35, centerZ - 2.15, 0.26],
    [frontX + 4.78, centerZ - 1.92, 0.2],
  ];
  for (let i = 0; i < potOffsets.length; i++) {
    const [px, pz, rad] = potOffsets[i];
    const potH = rad * 1.95;
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(rad, rad * 0.72, potH, 10),
      ceramicWhiteMat,
      px,
      baseY + potH * 0.5,
      pz,
      { castShadow: true, receiveShadow: true, tag: 'georgian-entry-pot' }
    );
    kit.addStaticGeometry(
      new THREE.DodecahedronGeometry(rad * 1.18, 1),
      getSolidMaterial(0x3a6e34, 0.8, 0.02),
      px,
      baseY + potH + rad * 0.65,
      pz,
      { castShadow: false, tag: 'georgian-entry-pot-plant' }
    );
  }

  // Small vintage cream-and-wood sidewalk menu pedestal stand on the left (+Z)
  const standX = frontX + 5.25;
  const standZ = centerZ + 6.9;
  kit.placeBoxOn(0.32, 0.08, 0.32, standX, baseY, standZ, woodStandMat, { tag: 'georgian-menu-base' });
  kit.placeBoxOn(0.08, 1.15, 0.08, standX, baseY + 0.08, standZ, woodStandMat, { tag: 'georgian-menu-post' });
  const menuMat = new THREE.MeshStandardMaterial({
    map: getGeorgianMenuStandTexture(),
    roughness: 0.55,
  });
  kit.addBox(0.08, 0.68, 0.52, standX + 0.04, baseY + 1.32, standZ, [
    menuMat,
    woodStandMat,
    woodStandMat,
    woodStandMat,
    woodStandMat,
    woodStandMat,
  ], {
    collidePlayer: true,
    tag: 'georgian-menu-stand',
  });

  // Signature towering Mexican Fan Palm on the left (+Z) sidewalk — rises ~25.5m high
  addHeroPalm(kit, frontX + 6.1, baseY, centerZ + 11.4, 25.5, 0.5, -0.8, 1.15, 193391);

  // Secondary lush shorter Canary Island Date Palm on the right (-Z) side corner
  addHeroPalm(kit, frontX + 1.6, baseY, centerZ - widthZ * 0.5 - 2.4, 6.4, 0.9, -0.6, 1.32, 193392);
}
