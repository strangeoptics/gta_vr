import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { AABB, WorldInteractable } from '../../types';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  VILLA_DECK_MAX_X,
  VILLA_DECK_MAX_Z,
  VILLA_DECK_MIN_X,
  VILLA_DECK_MIN_Z,
  VILLA_DECK_Y,
  VILLA_JACUZZI_MAX_X,
  VILLA_JACUZZI_MAX_Z,
  VILLA_JACUZZI_MIN_X,
  VILLA_JACUZZI_MIN_Z,
  VILLA_LANAI_Y,
  VILLA_POOL_FLOOR_Y,
  VILLA_POOL_MAX_X,
  VILLA_POOL_MAX_Z,
  VILLA_POOL_MIN_X,
  VILLA_POOL_MIN_Z,
  VILLA_POOL_WATER_Y,
} from './CliffCoastLayout';
import {
  getBoardFormedConcreteTexture,
  getTeakDeckTexture,
  getTravertineTileTexture,
} from './CliffCoastTextures';

export interface CliffVillaPoolContext {
  scene: THREE.Scene;
  parentGroup: THREE.Group;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  onHealAtVilla: (sourceLabel: string) => void;
  onToggleFirePit?: (lit: boolean) => void;
}

export interface CliffVillaPoolHandle {
  setForceCompileVisible(force: boolean): void;
  setFirePitLit(lit: boolean, immediate?: boolean): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

function createInfinityPoolWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#27b9cf') },
      uDeep: { value: new THREE.Color('#0c698b') },
      uHighlight: { value: new THREE.Color('#a6f4ff') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float ripple = sin(wp.x * 2.1 + uTime * 2.2) * 0.018
                     + cos(wp.z * 1.8 - uTime * 1.7) * 0.014;
        wp.y += ripple;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uHighlight;
      varying vec3 vWorldPos;
      void main() {
        float c1 = sin(vWorldPos.x * 3.4 + uTime * 2.1) * cos(vWorldPos.z * 3.1 - uTime * 1.6);
        float c2 = sin((vWorldPos.x + vWorldPos.z) * 2.6 - uTime * 2.4);
        float caustic = smoothstep(0.35, 0.88, c1 * 0.55 + c2 * 0.45);
        float eastGrad = clamp((vWorldPos.x - 140.0) / 12.6, 0.0, 1.0);
        vec3 col = mix(uShallow, uDeep, eastGrad * 0.72);
        col = mix(col, uHighlight, caustic * 0.26);
        gl_FragColor = vec4(col, 0.80);
      }
    `,
  });
}

export function buildCliffVillaPoolDeck(ctx: CliffVillaPoolContext): CliffVillaPoolHandle {
  const wb = new WorldBuilder(ctx, 'CliffVillaPoolDeck', ctx.parentGroup);

  const teakMat = createWallMaterial({
    map: getTeakDeckTexture(5, 8),
    roughness: 0.72,
    metalness: 0.04,
  });
  const concreteMat = createWallMaterial({
    map: getBoardFormedConcreteTexture(3, 2),
    roughness: 0.76,
    metalness: 0.05,
  });
  const travertineMat = createWallMaterial({
    map: getTravertineTileTexture(3, 3),
    roughness: 0.45,
  });
  const poolTileMat = createWallMaterial({
    color: 0x167896,
    emissive: 0x073b4c,
    emissiveIntensity: 0.24,
    roughness: 0.32,
  });
  const charcoalMetalMat = getSolidMaterial(0x1f242d, 0.38, 0.74);
  const cabanaRoofMat = getSolidMaterial(0xdbe2ea, 0.48, 0.18);
  const cushionWhiteMat = getSolidMaterial(0xf3efe8, 0.82, 0.02);
  const sofaGreyMat = getSolidMaterial(0x6c727d, 0.84, 0.02);
  const towelCyanMat = getSolidMaterial(0x28b8c8, 0.85, 0.02);
  const oliveTrunkMat = getSolidMaterial(0x5c4938, 0.9, 0.02);
  const oliveLeafMat = getSolidMaterial(0x5d7552, 0.85, 0.02);
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: 0xc2e9f2,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.32,
  });

  // ==========================================================================
  // 1. DARK IPE / TEAK HARDWOOD SUN DECK (x = 127.0 .. 139.96, z = 527.54 .. 551.5)
  // ==========================================================================
  const deckW = VILLA_DECK_MAX_X - VILLA_DECK_MIN_X - 0.04;
  const deckD = VILLA_DECK_MAX_Z - VILLA_DECK_MIN_Z - 0.04;
  wb.placeBoxOn(
    deckW,
    0.24,
    deckD,
    (VILLA_DECK_MIN_X + VILLA_DECK_MAX_X - 0.04) * 0.5,
    VILLA_DECK_Y - 0.24,
    (VILLA_DECK_MIN_Z + 0.04 + VILLA_DECK_MAX_Z) * 0.5,
    teakMat,
    { collidePlayer: true, cameraBlock: true, tag: 'villa-teak-sundeck' }
  );

  // Frameless Glass Cliff Railings around South Perimeter — split at x = 136.8..139.0 for Cliffside Stairs to Ocean Pier!
  const stairGateMinX = 136.82;
  const stairGateMaxX = 139.18;
  const railZ = VILLA_DECK_MAX_Z - 0.08;
  wb.placeBoxOn(stairGateMinX - VILLA_DECK_MIN_X, 1.06, 0.08, (VILLA_DECK_MIN_X + stairGateMinX) * 0.5, VILLA_DECK_Y, railZ, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'sundeck-rail-south-w',
  });
  wb.placeBoxOn((VILLA_POOL_MAX_X - 0.04) - stairGateMaxX, 1.06, 0.08, (stairGateMaxX + VILLA_POOL_MAX_X - 0.04) * 0.5, VILLA_DECK_Y, railZ, glassRailMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'sundeck-rail-south-e',
  });
  // Sleek charcoal portal posts framing the descent to the Ocean Pier & Yacht
  for (const gx of [stairGateMinX, stairGateMaxX]) {
    wb.placeBoxOn(0.12, 1.12, 0.12, gx, VILLA_DECK_Y, railZ, charcoalMetalMat, {
      collidePlayer: true,
      tier: 'detail',
      tag: 'sundeck-stair-portal-post',
    });
  }
  // West raised concrete planter wall separating Forecourt from Teak Sun Deck (with 3 Olive Trees!)
  wb.placeBoxOn(1.15, 0.78, deckD - 0.4, VILLA_DECK_MIN_X + 0.58, VILLA_DECK_Y, 539.5, concreteMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'sundeck-west-planter',
  });
  const soilMat = getSolidMaterial(0x3a2a1d, 0.95);
  wb.placeBoxOn(0.85, 0.06, deckD - 0.8, VILLA_DECK_MIN_X + 0.58, VILLA_DECK_Y + 0.78, 539.5, soilMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'sundeck-planter-soil',
  });

  // 3 Sculpted Mediterranean Olive Trees along the planter wall (matching photo right edge!)
  for (const tz of [531.5, 539.5, 547.2]) {
    const tx = VILLA_DECK_MIN_X + 0.58;
    const baseTreeY = VILLA_DECK_Y + 0.82;
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.11, 0.16, 1.85, 7), oliveTrunkMat, tx, baseTreeY + 0.9, tz, {
      rotZ: 0.08,
      tier: 'detail',
      tag: 'olive-trunk',
    });
    for (const [ox, oy, oz, r] of [
      [0.0, 2.15, 0.0, 1.05],
      [0.52, 1.88, 0.36, 0.78],
      [-0.45, 1.92, -0.34, 0.82],
    ] as const) {
      wb.addStaticGeometry(new THREE.DodecahedronGeometry(r, 1), oliveLeafMat, tx + ox, baseTreeY + oy, tz + oz, {
        castShadow: true,
        tier: 'shell',
        tag: 'olive-canopy',
      });
    }
  }

  // ==========================================================================
  // 2. CANTILEVERED CABANA PERGOLA, OUTDOOR DINING & LANAI LOUNGE
  // ==========================================================================
  // Lanai Covered Outdoor White L-Sectional Sofa + Teak Coffee Table (z = 522.0..526.0, x = 141.0..146.5)
  wb.placeBoxOn(3.6, 0.44, 1.05, 143.6, VILLA_LANAI_Y, 525.2, cushionWhiteMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'lanai-sofa-main',
  });
  wb.placeBoxOn(3.6, 0.42, 0.24, 143.6, VILLA_LANAI_Y + 0.44, 525.6, cushionWhiteMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'lanai-sofa-back',
  });
  wb.placeBoxOn(1.05, 0.44, 2.2, 141.3, VILLA_LANAI_Y, 523.6, cushionWhiteMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'lanai-sofa-wing',
  });
  wb.placeBoxOn(1.65, 0.38, 0.95, 143.8, VILLA_LANAI_Y, 523.4, teakMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'lanai-coffee-table',
  });
  ctx.interactables.push({
    id: 'villa-lanai-sofa',
    label: '[F] Hinsetzen — Überdachte Meerblick-Lanai',
    position: new THREE.Vector3(143.6, VILLA_LANAI_Y + 0.65, 524.5),
    radius: 2.3,
    seat: {
      seatPosition: new THREE.Vector3(143.6, VILLA_LANAI_Y, 525.0),
      facingYaw: Math.PI * 0.5,
      lateralHalfWidth: 1.1,
      exitPosition: new THREE.Vector3(143.6, VILLA_LANAI_Y, 524.0),
    },
  });

  // Cantilevered Dark-Framed Shade Cabana Canopy (x = 128.4..136.0, z = 528.8..536.6)
  const cabMinX = 128.4;
  const cabMaxX = 136.0;
  const cabMinZ = 528.8;
  const cabMaxZ = 536.6;
  const cabTopY = VILLA_DECK_Y + 2.95;
  for (const [px, pz] of [
    [cabMinX + 0.2, cabMinZ + 0.2],
    [cabMinX + 0.2, cabMaxZ - 0.2],
    [cabMaxX - 0.2, cabMinZ + 0.2],
    [cabMaxX - 0.2, cabMaxZ - 0.2],
  ] as const) {
    wb.placeBoxOn(0.16, 2.95, 0.16, px, VILLA_DECK_Y, pz, charcoalMetalMat, {
      collidePlayer: true,
      tag: 'cabana-post',
    });
  }
  wb.placeBoxOn(cabMaxX - cabMinX + 0.4, 0.18, cabMaxZ - cabMinZ + 0.4, (cabMinX + cabMaxX) * 0.5, cabTopY, (cabMinZ + cabMaxZ) * 0.5, charcoalMetalMat, {
    cameraBlock: true,
    tag: 'cabana-frame',
  });
  wb.placeBoxOn(cabMaxX - cabMinX + 0.1, 0.08, cabMaxZ - cabMinZ + 0.1, (cabMinX + cabMaxX) * 0.5, cabTopY + 0.19, (cabMinZ + cabMaxZ) * 0.5, cabanaRoofMat, {
    castShadow: true,
    tag: 'cabana-canopy',
  });

  // Outdoor 6-Seat Dining Table & Wet-Bar Grill under Cabana
  wb.placeBoxOn(1.25, 0.76, 2.6, 132.8, VILLA_DECK_Y, 532.7, teakMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'cabana-dining-table',
  });
  for (const cz of [531.7, 532.7, 533.7]) {
    wb.placeBoxOn(0.52, 0.46, 0.52, 131.7, VILLA_DECK_Y, cz, charcoalMetalMat, { tier: 'detail' });
    wb.placeBoxOn(0.52, 0.46, 0.52, 133.9, VILLA_DECK_Y, cz, charcoalMetalMat, { tier: 'detail' });
  }
  wb.placeBoxOn(0.82, 0.94, 2.4, 129.2, VILLA_DECK_Y, 532.7, concreteMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'cabana-bbq-counter',
  });

  // ==========================================================================
  // 3. 4 RESORT SUN LOUNGERS, CONCRETE FIRE PIT & CORNER SOFA LOUNGE
  // ==========================================================================
  const loungerZs = [530.4, 532.8, 537.2, 539.6];
  loungerZs.forEach((lz, idx) => {
    const lx = 138.0;
    wb.placeBoxOn(1.95, 0.28, 0.78, lx, VILLA_DECK_Y, lz, teakMat, {
      collidePlayer: true,
      tier: 'detail',
      tag: `pool-lounger-${idx}`,
    });
    wb.placeBoxOn(1.35, 0.09, 0.72, lx + 0.24, VILLA_DECK_Y + 0.28, lz, cushionWhiteMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Angled headrest cushion on West (-X) end so user reclines facing East (+X) Infinity Pool!
    wb.addStaticGeometry(new THREE.BoxGeometry(0.56, 0.09, 0.72), cushionWhiteMat, lx - 0.66, VILLA_DECK_Y + 0.44, lz, {
      rotZ: -0.45,
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.46, 0.03, 0.68, lx + 0.55, VILLA_DECK_Y + 0.375, lz, towelCyanMat, {
      castShadow: false,
      tier: 'detail',
    });

    ctx.interactables.push({
      id: `villa-sun-lounger-${idx}`,
      label: '[F] Auf Sonnenliege entspannen — Meerblick',
      position: new THREE.Vector3(lx, VILLA_DECK_Y + 0.55, lz),
      radius: 1.75,
      seat: {
        seatPosition: new THREE.Vector3(lx + 0.1, VILLA_DECK_Y, lz),
        facingYaw: Math.PI * 0.5,
        exitPosition: new THREE.Vector3(lx - 1.25, VILLA_DECK_Y, lz),
      },
    });
  });

  // Square White Concrete Fire Pit (Feuerstelle, x = 136.4, z = 544.4 — ignitable via [F]!)
  const fpX = 136.4;
  const fpZ = 544.4;
  wb.placeBoxOn(1.75, 0.48, 1.75, fpX, VILLA_DECK_Y, fpZ, travertineMat, {
    collidePlayer: true,
    tier: 'shell',
    tag: 'villa-fire-pit',
  });
  // Unlit dark volcanic basalt stone bed + brass gas burner ring inside the pit
  const lavaStoneMat = getSolidMaterial(0x282422, 0.92, 0.04);
  wb.placeBoxOn(1.15, 0.07, 1.15, fpX, VILLA_DECK_Y + 0.48, fpZ, lavaStoneMat, {
    castShadow: false,
    tag: 'villa-fire-lava-stones',
  });
  wb.addStaticGeometry(
    new THREE.TorusGeometry(0.34, 0.022, 6, 16),
    getSolidMaterial(0x8a6d3b, 0.42, 0.78),
    fpX,
    VILLA_DECK_Y + 0.565,
    fpZ,
    { rotX: Math.PI * 0.5, castShadow: false, tier: 'detail', tag: 'villa-fire-burner-ring' }
  );

  let fireLit = false;
  let igniteBlend = 0;
  let flareWhoosh = 0;

  ctx.interactables.push({
    id: 'villa-firepit-toggle',
    label: '[F] Feuerstelle anzünden',
    getLabel: () =>
      fireLit ? '🔥 [F] Feuerstelle löschen' : '[F] Feuerstelle anzünden',
    position: new THREE.Vector3(fpX, VILLA_DECK_Y + 0.58, fpZ),
    radius: 2.35,
    onInteract: () => {
      fireLit = !fireLit;
      if (fireLit) {
        flareWhoosh = 1.0;
      }
      ctx.onToggleFirePit?.(fireLit);
    },
  });

  // Southern Corner L-Shaped Lounge Sofa Pit (x = 128.6..134.8, z = 543.5..550.2)
  wb.placeBoxOn(4.4, 0.44, 1.05, 131.6, VILLA_DECK_Y, 549.4, sofaGreyMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'deck-corner-sofa-s',
  });
  wb.placeBoxOn(4.4, 0.44, 0.24, 131.6, VILLA_DECK_Y + 0.44, 549.8, sofaGreyMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(1.05, 0.44, 4.6, 133.3, VILLA_DECK_Y, 546.6, sofaGreyMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'deck-corner-sofa-e',
  });
  wb.placeBoxOn(0.24, 0.44, 4.6, 133.7, VILLA_DECK_Y + 0.44, 546.6, sofaGreyMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(1.35, 0.36, 1.35, 131.2, VILLA_DECK_Y, 546.8, charcoalMetalMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'deck-corner-table',
  });
  ctx.interactables.push({
    id: 'villa-firepit-lounge',
    label: '[F] Hinsetzen — Feuerstellen-Lounge',
    position: new THREE.Vector3(131.6, VILLA_DECK_Y + 0.65, 548.4),
    radius: 2.5,
    seat: {
      seatPosition: new THREE.Vector3(131.6, VILLA_DECK_Y, 549.1),
      facingYaw: 0,
      lateralHalfWidth: 1.2,
      exitPosition: new THREE.Vector3(131.6, VILLA_DECK_Y, 547.9),
    },
  });

  // ==========================================================================
  // 4. SWIMMABLE INFINITY POOL BASIN, SUBMERGED STEPS & RAISED JACUZZI
  // ==========================================================================
  const poolW = VILLA_POOL_MAX_X - VILLA_POOL_MIN_X;
  const poolD = VILLA_POOL_MAX_Z - VILLA_POOL_MIN_Z;
  const poolCx = (VILLA_POOL_MIN_X + VILLA_POOL_MAX_X) * 0.5;
  const poolCz = (VILLA_POOL_MIN_Z + VILLA_POOL_MAX_Z) * 0.5;
  const wallH = VILLA_DECK_Y - VILLA_POOL_FLOOR_Y;

  // Tiled Pool Floor (y = 6.72m)
  wb.placeBoxOn(poolW, 0.16, poolD, poolCx, VILLA_POOL_FLOOR_Y - 0.16, poolCz, poolTileMat, {
    collidePlayer: true,
    tag: 'villa-pool-floor',
  });
  // North & West Basin Walls (inset cleanly before East infinity weir at x = 152.22 -> zero corner overlap!)
  wb.placeBoxOn(poolW - 0.42, wallH, 0.36, poolCx - 0.21, VILLA_POOL_FLOOR_Y, VILLA_POOL_MIN_Z + 0.18, poolTileMat, {
    collidePlayer: true,
    tag: 'villa-pool-wall-n',
  });
  wb.placeBoxOn(0.36, wallH, poolD - 0.72, VILLA_POOL_MIN_X + 0.18, VILLA_POOL_FLOOR_Y, poolCz, poolTileMat, {
    collidePlayer: true,
    tag: 'villa-pool-wall-w',
  });
  // East & South Infinity Weir Walls (top sits right at VILLA_POOL_WATER_Y + 0.04 = 8.28m!)
  const weirH = VILLA_POOL_WATER_Y + 0.04 - VILLA_POOL_FLOOR_Y;
  wb.placeBoxOn(0.38, weirH, poolD, VILLA_POOL_MAX_X - 0.19, VILLA_POOL_FLOOR_Y, poolCz, concreteMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-pool-infinity-east',
  });
  wb.placeBoxOn(poolW - 0.74, weirH, 0.38, poolCx, VILLA_POOL_FLOOR_Y, VILLA_POOL_MAX_Z - 0.19, concreteMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-pool-infinity-south',
  });
  // Subtle perimeter safety lip collider (+0.48m invisible curb at cliff infinity edge so swimmers don't drift off!)
  ctx.colliders.push(
    {
      minX: VILLA_POOL_MAX_X - 0.32,
      maxX: VILLA_POOL_MAX_X + 0.08,
      minY: VILLA_POOL_FLOOR_Y,
      maxY: VILLA_DECK_Y + 0.55,
      minZ: VILLA_POOL_MIN_Z,
      maxZ: VILLA_POOL_MAX_Z,
      tag: 'pool-infinity-swim-guard-e',
    },
    {
      minX: VILLA_POOL_MIN_X,
      maxX: VILLA_POOL_MAX_X,
      minY: VILLA_POOL_FLOOR_Y,
      maxY: VILLA_DECK_Y + 0.55,
      minZ: VILLA_POOL_MAX_Z - 0.32,
      maxZ: VILLA_POOL_MAX_Z + 0.08,
      tag: 'pool-infinity-swim-guard-s',
    }
  );

  // Walk-in Submerged Pool Steps (NW corner: x = 140.4..143.0, z = 527.9..531.3)
  wb.addStairs({
    x: 141.7,
    z: 529.6,
    climbDir: '-Z',
    fromY: VILLA_POOL_FLOOR_Y,
    toY: VILLA_DECK_Y,
    width: 2.4,
    totalDepth: 3.4,
    stepMat: travertineMat,
    tag: 'villa-pool-entry-stairs',
  });

  // Integrated Square Raised Jacuzzi / Spa in NE Pool Corner (as seen in reference photo!)
  const jacW = VILLA_JACUZZI_MAX_X - VILLA_JACUZZI_MIN_X;
  const jacD = VILLA_JACUZZI_MAX_Z - VILLA_JACUZZI_MIN_Z;
  const jacCx = (VILLA_JACUZZI_MIN_X + VILLA_JACUZZI_MAX_X) * 0.5;
  const jacCz = (VILLA_JACUZZI_MIN_Z + VILLA_JACUZZI_MAX_Z) * 0.5;
  wb.placeBoxOn(jacW, VILLA_POOL_WATER_Y - 0.52 - VILLA_POOL_FLOOR_Y, jacD, jacCx, VILLA_POOL_FLOOR_Y, jacCz, poolTileMat, {
    collidePlayer: true,
    tag: 'villa-jacuzzi-bench',
  });
  // Thin travertine divider rim framing the square spa inside the infinity pool (non-overlapping corner!)
  wb.placeBoxOn(jacW + 0.24, 0.58, 0.22, jacCx, VILLA_POOL_WATER_Y - 0.52, VILLA_JACUZZI_MAX_Z, travertineMat, {
    collidePlayer: true,
    tag: 'villa-jacuzzi-rim-s',
  });
  wb.placeBoxOn(0.22, 0.58, jacD - 0.16, VILLA_JACUZZI_MIN_X, VILLA_POOL_WATER_Y - 0.52, jacCz - 0.08, travertineMat, {
    collidePlayer: true,
    tag: 'villa-jacuzzi-rim-w',
  });

  ctx.interactables.push({
    id: 'villa-jacuzzi-relax',
    label: '[F] Im Whirlpool entspannen — ♥ Vollheilung',
    position: new THREE.Vector3(jacCx, VILLA_POOL_WATER_Y + 0.35, jacCz),
    radius: 2.8,
    onInteract: () => ctx.onHealAtVilla('Infinity-Whirlpool'),
    seat: {
      seatPosition: new THREE.Vector3(jacCx, VILLA_POOL_WATER_Y - 0.48, jacCz),
      facingYaw: Math.PI * 0.35,
      exitPosition: new THREE.Vector3(139.2, VILLA_DECK_Y, 529.2),
    },
  });

  wb.flush();

  // ==========================================================================
  // 5. ANIMATED WATER SHADER, FIRE-PIT FLAMES & JACUZZI BUBBLES
  // ==========================================================================
  const fxGroup = new THREE.Group();
  fxGroup.name = 'CliffVilla:PoolAndFireFx';
  ctx.parentGroup.add(fxGroup);

  const waterMat = createInfinityPoolWaterMaterial();
  const waterGeo = new THREE.PlaneGeometry(poolW - 0.32, poolD - 0.32, 16, 22);
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(poolCx, VILLA_POOL_WATER_Y, poolCz);
  markAuditSkip(waterMesh);
  fxGroup.add(waterMesh);

  // Ignitable Fire-Pit VFX (initially unlit; pre-warmed via setForceCompileVisible)
  const fireVfxGroup = new THREE.Group();
  fireVfxGroup.name = 'CliffVilla:FirePitVfx';
  fireVfxGroup.visible = false;
  markAuditSkip(fireVfxGroup);
  fxGroup.add(fireVfxGroup);

  const emberGlowMat = createNeonMaterial(0xff5a18, 1.45, undefined, true);
  const emberBedMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.026, 1.04), emberGlowMat);
  emberBedMesh.position.set(fpX, VILLA_DECK_Y + 0.568, fpZ);
  fireVfxGroup.add(emberBedMesh);

  const flameMat = createNeonMaterial(0xff9f2e, 1.9, undefined, true);
  const flameCoreMat = createNeonMaterial(0xffe27a, 2.2, undefined, true);
  const flameGeo = new THREE.ConeGeometry(0.11, 0.52, 5);
  const flameCoreGeo = new THREE.ConeGeometry(0.08, 0.36, 5);
  const flames: Array<{ mesh: THREE.Mesh; phase: number; baseH: number; isCore: boolean }> = [];
  const flameOffsets: Array<[number, number, number, boolean]> = [
    [0, 0, 1.15, false],
    [0, 0, 0.95, true],
    [-0.22, -0.18, 0.86, false],
    [0.24, 0.16, 0.92, false],
    [-0.18, 0.22, 0.8, false],
    [0.2, -0.2, 0.84, false],
  ];
  flameOffsets.forEach(([ox, oz, baseH, isCore], i) => {
    const fm = new THREE.Mesh(isCore ? flameCoreGeo : flameGeo, isCore ? flameCoreMat : flameMat);
    fm.position.set(fpX + ox, VILLA_DECK_Y + (isCore ? 0.69 : 0.74), fpZ + oz);
    fireVfxGroup.add(fm);
    flames.push({ mesh: fm, phase: i * 1.37, baseH, isCore });
  });

  // Jacuzzi rising foam bubble rings (3 pooled torus rings)
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.45,
  });
  const bubbleGeo = new THREE.TorusGeometry(0.45, 0.025, 6, 16);
  bubbleGeo.rotateX(Math.PI * 0.5);
  const bubbleRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(bubbleGeo, bubbleMat);
    ring.position.set(jacCx, VILLA_POOL_WATER_Y + 0.02, jacCz);
    markAuditSkip(ring);
    fxGroup.add(ring);
    bubbleRings.push(ring);
  }

  let forceCompile = false;

  return {
    setForceCompileVisible(force: boolean): void {
      forceCompile = force;
      fireVfxGroup.visible = force || igniteBlend > 0.01;
    },
    setFirePitLit(lit: boolean, immediate = false): void {
      if (fireLit === lit && !immediate) return;
      fireLit = lit;
      if (immediate) {
        igniteBlend = lit ? 1 : 0;
        flareWhoosh = 0;
        if (!forceCompile) {
          fireVfxGroup.visible = lit;
        }
      } else if (lit) {
        flareWhoosh = 1.0;
      }
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      const targetBlend = fireLit ? 1 : 0;
      if (igniteBlend !== targetBlend) {
        const rate = fireLit ? 4.8 : 3.2;
        const step = Math.min(1, dt * rate);
        igniteBlend += (targetBlend - igniteBlend) * step;
        if (Math.abs(targetBlend - igniteBlend) < 0.005) {
          igniteBlend = targetBlend;
        }
      }
      if (flareWhoosh > 0) {
        flareWhoosh = Math.max(0, flareWhoosh - dt * 2.4);
      }
      if (!forceCompile) {
        fireVfxGroup.visible = igniteBlend > 0.01;
      }

      const dx = playerPos.x - poolCx;
      const dz = playerPos.z - poolCz;
      if (dx * dx + dz * dz > 140 * 140) return;

      waterMat.uniforms.uTime.value = elapsed;

      if (fireVfxGroup.visible) {
        const whooshBoost = 1 + flareWhoosh * 0.48;
        const flicker = Math.sin(elapsed * 9.5) * 0.22 + Math.cos(elapsed * 14.3) * 0.1;
        emberGlowMat.emissiveIntensity = igniteBlend * (1.35 + flicker * 0.45);
        flameMat.emissiveIntensity = igniteBlend * (1.82 + flicker) * whooshBoost;
        flameCoreMat.emissiveIntensity = igniteBlend * (2.15 + flicker * 0.8) * whooshBoost;

        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          const wave = 0.84 + Math.sin(elapsed * 8.4 + f.phase) * 0.22;
          const sy = Math.max(0.04, f.baseH * wave * igniteBlend * whooshBoost);
          const sxz = Math.max(0.15, (0.65 + 0.35 * igniteBlend) * (1 + flareWhoosh * 0.22));
          f.mesh.scale.set(sxz, sy, sxz);
          f.mesh.rotation.z = Math.sin(elapsed * 5.4 + f.phase) * 0.13;
          f.mesh.rotation.x = Math.cos(elapsed * 4.7 + f.phase) * 0.1;
        }
      }

      for (let i = 0; i < bubbleRings.length; i++) {
        const cyc = (elapsed * 0.65 + i * 0.333) % 1;
        const sc = 0.45 + cyc * 1.45;
        bubbleRings[i].scale.set(sc, 1, sc);
      }
    },
  };
}
