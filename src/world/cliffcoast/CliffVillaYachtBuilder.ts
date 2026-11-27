import * as THREE from 'three';
import { markAuditSkip } from '../../engine/GeometryProvenance';
import type { AABB, DrivableVesselSpec, WorldInteractable } from '../../types';
import { WATER_Y } from '../CityLayout';
import {
  createLoftedDeckGeometry,
  createLoftedHullGeometry,
} from '../harbor/NavalHullGeometry';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  VILLA_PIER_DECK_Y,
  VILLA_PIER_FINGER_MAX_X,
  VILLA_YACHT_BEAM,
  VILLA_YACHT_CENTER_X,
  VILLA_YACHT_CENTER_Z,
  VILLA_YACHT_FLYBRIDGE_Y,
  VILLA_YACHT_LENGTH,
  VILLA_YACHT_MAIN_DECK_Y,
} from './CliffCoastLayout';
import { getTeakDeckTexture } from './CliffCoastTextures';

export interface CliffVillaYachtContext {
  scene: THREE.Scene;
  parentGroup: THREE.Group;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
}

export interface CliffVillaYachtHandle {
  readonly vessel: DrivableVesselSpec;
  update(elapsed: number): void;
}

function getYachtNameplateTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-yacht-nameplate-v2', () => {
    const [canvas, ctx] = createCanvas(512, 128);
    ctx.fillStyle = '#0c192c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MY CLIFFSIDE HORIZON', 256, 52);

    ctx.fillStyle = '#d8b474';
    ctx.font = '600 17px "Segoe UI", sans-serif';
    ctx.fillText('PALM CITY  ·  SPORTFLY 86', 256, 92);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

function getQuiltedTanCushionTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-yacht-quilted-tan', () => {
    const [canvas, ctx] = createCanvas(256, 256);
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#dfc08b');
    grad.addColorStop(0.5, '#d2ad71');
    grad.addColorStop(1, '#c39a5c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Parallel stitched upholstery pleats (signature ribbed sunpad look!)
    for (let x = 0; x < 256; x += 24) {
      ctx.fillStyle = 'rgba(255, 246, 224, 0.16)';
      ctx.fillRect(x + 2, 0, 9, 256);
      ctx.fillStyle = 'rgba(92, 62, 26, 0.24)';
      ctx.fillRect(x, 0, 2, 256);
    }
    // Subtle cross-seam stitching
    ctx.fillStyle = 'rgba(92, 62, 26, 0.15)';
    ctx.fillRect(0, 84, 256, 2);
    ctx.fillRect(0, 172, 256, 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  });
}

function getHelmChartplotterTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-yacht-chartplotter', () => {
    const [canvas, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#071826';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 1.5;
    for (let x = 24; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    for (let y = 24; y < 128; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(82, 64, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(82, 64, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#22ff88';
    ctx.beginPath();
    ctx.arc(96, 48, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 15px monospace';
    ctx.fillText('HDG 180° S', 142, 34);
    ctx.fillStyle = '#2cf6ff';
    ctx.fillText('DEPTH 14.2m', 142, 60);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('RPM  0 / IDLE', 142, 86);
    ctx.fillStyle = '#34d399';
    ctx.fillText('GPS  LOCK OK', 142, 110);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}

/**
 * Creates a sculpted extruded side-profile mesh aligned to local YZ (extruded along X),
 * centered at X = 0. Points are given as `[localZ, localY]`.
 */
function createProfileExtrudeX(
  shape: THREE.Shape,
  thicknessX: number,
  bevel = false
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessX,
    bevelEnabled: bevel,
    bevelThickness: bevel ? 0.04 : 0,
    bevelSize: bevel ? 0.03 : 0,
    bevelSegments: bevel ? 2 : 0,
    curveSegments: 14,
  });
  // ExtrudeGeometry builds in XY with extrusion along +Z -> rotateY(-PI/2) maps +X_shape -> +Z_world, +Y_shape -> +Y_world, +Z_depth -> -X_world
  geo.translate(0, 0, -thicknessX * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates the approximate half-beam of our lofted Sportfly hull at world Z
 * so sculpted hull windows and curved bow rails hug the hull contour closely.
 */
function evalSportHullHalfBeam(localZ: number, length: number, beam: number): number {
  const s = THREE.MathUtils.clamp((localZ + length * 0.5) / length, 0, 1);
  const halfB = beam * 0.5;
  if (s < 0.28) {
    const t = s / 0.28;
    const smooth = t * t * (3 - 2 * t);
    return halfB * (0.83 + 0.17 * smooth);
  }
  if (s <= 0.52) return halfB;
  const tBow = (s - 0.52) / 0.48;
  return halfB * Math.max(0.03, 1.0 - Math.pow(tBow, 1.42));
}

export function buildCliffVillaYacht(ctx: CliffVillaYachtContext): CliffVillaYachtHandle {
  const startColliderIdx = ctx.colliders.length;
  const wb = new WorldBuilder(ctx, 'CliffVillaLuxuryYacht', ctx.parentGroup);
  const mooringWb = new WorldBuilder(ctx, 'CliffVillaYachtMooring', ctx.parentGroup);
  const shared = getSharedMaterials();

  // Signature Italian Sportfly Material Palette (matching reference photo!)
  const hullWhiteMat = createWallMaterial({ color: 0xfafcff, roughness: 0.16, metalness: 0.14 });
  const hullNavyMat = getSolidMaterial(0x0c1f3d, 0.3, 0.22);
  const jetGlassMat = createWallMaterial({
    color: 0x091018,
    emissive: 0x101c28,
    emissiveIntensity: 0.14,
    roughness: 0.06,
    metalness: 0.72,
  });
  const smokedPerspexMat = new THREE.MeshStandardMaterial({
    color: 0x13202e,
    roughness: 0.08,
    metalness: 0.48,
    transparent: true,
    opacity: 0.68,
  });
  const warmSalonGlassMat = createWallMaterial({
    color: 0x101a26,
    emissive: 0xffc478,
    emissiveIntensity: 0.18,
    roughness: 0.1,
    metalness: 0.56,
  });
  const darkTrimMat = getSolidMaterial(0x141a24, 0.26, 0.44);
  const teakMat = createWallMaterial({
    map: getTeakDeckTexture(5, 10),
    roughness: 0.6,
    metalness: 0.04,
  });
  const teakTrimMat = getSolidMaterial(0x9b6b3c, 0.48, 0.06);
  const quiltedTanMat = createWallMaterial({
    map: getQuiltedTanCushionTexture(),
    roughness: 0.72,
    metalness: 0.02,
  });
  const tanLeatherMat = getSolidMaterial(0xd0aa6e, 0.68, 0.02);
  const darkBolsterMat = getSolidMaterial(0x8e6b3a, 0.74, 0.03);
  const nameplateMat = createWallMaterial({
    map: getYachtNameplateTexture(),
    emissive: 0xffffff,
    emissiveMap: getYachtNameplateTexture(),
    emissiveIntensity: 0.28,
    roughness: 0.28,
  });
  const chartplotterMat = createWallMaterial({
    map: getHelmChartplotterTexture(),
    emissive: 0xffffff,
    emissiveMap: getHelmChartplotterTexture(),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const aquaLedMat = createNeonMaterial(0x2cf6ff, 1.55);
  const warmLedMat = createNeonMaterial(0xffd28a, 1.42);
  const portRedMat = createNeonMaterial(0xff2e4c, 1.9);
  const stbdGreenMat = createNeonMaterial(0x22ff88, 1.9);
  const fenderNavyMat = getSolidMaterial(0x142238, 0.78, 0.08);
  const ropeMat = getSolidMaterial(0xd6c3a0, 0.9, 0.02);
  const burgeeBlackMat = getSolidMaterial(0x18202c, 0.65, 0.1);

  const cx = VILLA_YACHT_CENTER_X; // 180.0
  const cz = VILLA_YACHT_CENTER_Z; // 538.0
  const len = VILLA_YACHT_LENGTH; // 26.5 (stern z = 524.75, bow z = 551.25)
  const beam = VILLA_YACHT_BEAM; // 6.4 (port x = 176.8, stbd x = 183.2)
  const halfL = len * 0.5;
  const halfB = beam * 0.5;
  const mainY = VILLA_YACHT_MAIN_DECK_Y; // +0.03
  const flyY = VILLA_YACHT_FLYBRIDGE_Y; // +2.37
  const swimY = VILLA_PIER_DECK_Y; // -0.93

  // ==========================================================================
  // 1. SLEEK DEEP-V SPORT HULL, HULL-HUGGING WINDOWS & BOWSPRIT ANCHOR
  // ==========================================================================
  const hullOpts = {
    length: len,
    beam,
    keelY: WATER_Y - 0.95,
    sheerY: mainY + 0.16,
    bowSheerLift: 0.76,
    sternSheerLift: 0.04,
    transomWidthRatio: 0.83,
    style: 'yacht' as const,
    closeDeck: false,
  };
  const upperHullGeo = createLoftedHullGeometry({
    ...hullOpts,
    yMin: WATER_Y + 0.1,
    yMax: mainY + 1.05,
  });
  wb.addStaticGeometry(upperHullGeo, hullWhiteMat, cx, 0, cz, {
    cameraBlock: true,
    tag: 'sportfly-hull-white',
  });

  // Deep Midnight-Navy Antifouling Underwater Hull (exact same lofted stem -> zero forked bow!)
  const lowerHullGeo = createLoftedHullGeometry({
    ...hullOpts,
    yMin: WATER_Y - 0.98,
    yMax: WATER_Y + 0.12,
  });
  wb.addStaticGeometry(lowerHullGeo, hullNavyMat, cx, 0, cz, {
    castShadow: false,
    tag: 'sportfly-hull-navy',
  });

  // Seamless Flush White Lofted Foredeck matching exact bow sheerline & pointed bow tip!
  const whiteForedeckGeo = createLoftedDeckGeometry({
    ...hullOpts,
    length: len - 0.16,
    beam: beam - 0.14,
    sheerY: mainY + 0.08,
    bowSheerLift: 0.74,
  });
  wb.addStaticGeometry(whiteForedeckGeo, hullWhiteMat, cx, 0, cz, {
    castShadow: false,
    tag: 'sportfly-foredeck-white',
  });

  // Helper: creates a curved dark-glass window ribbon hugging the exact lofted hull contour!
  const addHullContourWindow = (
    side: -1 | 1,
    stations: ReadonlyArray<readonly [number, number, number]>, // [localZ, bottomY, topY]
    mat: THREE.Material,
    outwardOffset = 0.028
  ): void => {
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < stations.length; i++) {
      const [lz, botY, topY] = stations[i];
      const u = stations.length > 1 ? i / (stations.length - 1) : 0;
      const s = THREE.MathUtils.clamp((lz + halfL) / len, 0, 1);
      const sheerYAtZ = mainY + 0.16 + Math.pow(s, 2.3) * 0.76 + Math.pow(1 - s, 2.6) * 0.04;
      const hb = evalSportHullHalfBeam(lz, len, beam);
      // Slight inward hull taper below sheerline
      const botFrac = THREE.MathUtils.clamp((botY - (WATER_Y - 0.2)) / (sheerYAtZ - (WATER_Y - 0.2)), 0.3, 1);
      const topFrac = THREE.MathUtils.clamp((topY - (WATER_Y - 0.2)) / (sheerYAtZ - (WATER_Y - 0.2)), 0.3, 1);
      const bx = side * (hb * (0.86 + 0.14 * botFrac) + outwardOffset);
      const tx = side * (hb * (0.86 + 0.14 * topFrac) + outwardOffset);
      pos.push(bx, botY, lz, tx, topY, lz);
      uvs.push(u, 0, u, 1);
      if (i > 0) {
        const a = (i - 1) * 2;
        const b = a + 1;
        const c = i * 2;
        const d = c + 1;
        if (side > 0) {
          idx.push(a, b, c, b, d, c);
        } else {
          idx.push(a, c, b, b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    wb.addStaticGeometry(geo, mat, cx, 0, cz, { castShadow: false, tier: 'shell', tag: 'sportfly-hull-window' });
  };

  for (const side of [-1, 1] as const) {
    // 1. Signature Tapered Black Hull Window Band (wider aft, tapering to a sharp spear forward!)
    addHullContourWindow(
      side,
      [
        [-5.2, WATER_Y + 0.56, WATER_Y + 1.18],
        [-3.4, WATER_Y + 0.44, WATER_Y + 1.16],
        [-1.4, WATER_Y + 0.66, WATER_Y + 1.12],
        [0.8, WATER_Y + 0.72, WATER_Y + 1.08],
        [2.8, WATER_Y + 0.8, WATER_Y + 1.04],
        [4.2, WATER_Y + 0.88, WATER_Y + 0.99],
      ],
      jetGlassMat
    );
    // 2 Circular Chrome-Rimmed Opening Portholes inset inside the tapered hull glass!
    for (const [pz, py] of [
      [-3.8, WATER_Y + 0.84],
      [-1.1, WATER_Y + 0.9],
    ] as const) {
      const pX = evalSportHullHalfBeam(pz, len, beam) * 0.96 + 0.04;
      wb.addStaticGeometry(
        new THREE.TorusGeometry(0.15, 0.025, 8, 16),
        shared.chrome,
        cx + side * pX,
        py,
        cz + pz,
        { rotY: Math.PI * 0.5, castShadow: false, tier: 'detail' }
      );
    }
    // 2. Forward VIP Chevron Hull Window hugging the tapered bow!
    addHullContourWindow(
      side,
      [
        [6.1, WATER_Y + 0.96, WATER_Y + 1.28],
        [7.2, WATER_Y + 0.98, WATER_Y + 1.32],
        [8.3, WATER_Y + 1.06, WATER_Y + 1.34],
      ],
      jetGlassMat
    );
    // 3. Aft Engine-Room Slatted Air Intake Grille hugging the stern chine!
    addHullContourWindow(
      side,
      [
        [-9.2, mainY - 0.34, mainY - 0.08],
        [-7.8, mainY - 0.34, mainY - 0.08],
        [-6.6, mainY - 0.34, mainY - 0.08],
      ],
      darkTrimMat,
      0.024
    );
  }

  // Protruding Stainless Bowsprit Anchor Roller + Polished Delta Anchor at Pointed Bow Tip (z = cz + halfL)
  const bowTipZ = cz + halfL;
  wb.addBox(0.24, 0.09, 1.15, cx, mainY + 0.84, bowTipZ + 0.25, shared.chrome, {
    castShadow: false,
    tier: 'detail',
    tag: 'sportfly-bowsprit-roller',
  });
  wb.addStaticGeometry(
    new THREE.ConeGeometry(0.22, 0.62, 4),
    shared.chrome,
    cx,
    mainY + 0.58,
    bowTipZ + 0.7,
    { rotX: 0.62, castShadow: false, tier: 'detail', tag: 'sportfly-delta-anchor' }
  );

  // Stern Transom Nameplate + Underwater Turquoise Transom Glow
  wb.addBox(2.55, 0.5, 0.06, cx, mainY - 0.22, cz - halfL + 1.85, nameplateMat, {
    castShadow: false,
    tag: 'sportfly-nameplate',
  });
  wb.addBox(4.2, 0.07, 0.07, cx, WATER_Y + 0.08, cz - halfL + 0.2, aquaLedMat, {
    castShadow: false,
    tag: 'sportfly-underwater-led',
  });

  // ==========================================================================
  // 2. HYDRAULIC TEAK SWIM PLATFORM & CURVED TRANSOM STAIRS
  // ==========================================================================
  wb.placeBoxOn(5.1, 0.24, 2.24, cx, swimY - 0.24, cz - halfL + 1.06, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'sportfly-swim-platform',
  });
  // Twin Transom Stairs climbing +Z from Swim Platform (-0.93) to Main Aft Cockpit (+0.03)
  for (const sx of [cx - 1.88, cx + 1.88]) {
    wb.addStairs({
      x: sx,
      z: cz - halfL + 3.0,
      climbDir: '+Z',
      fromY: swimY,
      toY: mainY,
      width: 0.96,
      totalDepth: 1.35,
      stepMat: teakMat,
      lipMat: shared.chrome,
      tag: 'sportfly-transom-stairs',
    });
  }
  wb.placeBoxOn(2.65, mainY - swimY, 0.2, cx, swimY, cz - halfL + 2.42, hullWhiteMat, {
    collidePlayer: true,
    tag: 'sportfly-transom-garage',
  });

  // ==========================================================================
  // 3. WALKABLE MAIN DECK, FOREDECK RIBBED SUNPAD & CURVED BOW PULPIT RAILING
  // ==========================================================================
  // Visible teak inlay strictly inside the aft cockpit (well inside curved hull sides!)
  wb.placeBoxOn(4.8, 0.06, 5.2, cx, mainY + 0.05, cz - 7.1, teakMat, {
    castShadow: false,
    tag: 'sportfly-aft-teak-inlay',
  });
  // Invisible stepped walkable colliders matching the tapered lofted deck (zero protruding boxes!)
  const deckColliderSlices: Array<[number, number, number, number]> = [
    // [zMin, zMax, halfWidth, topY]
    [528.45, 539.5, 2.75, mainY + 0.11],
    [539.52, 544.5, 2.45, mainY + 0.22],
    [544.52, 548.2, 1.85, mainY + 0.36],
    [548.22, 550.8, 1.05, mainY + 0.56],
  ];
  for (const [z0, z1, hw, topY] of deckColliderSlices) {
    wb.addCollider({
      minX: cx - hw,
      maxX: cx + hw,
      minY: topY - 0.25,
      maxY: topY,
      minZ: z0,
      maxZ: z1,
      tag: 'sportfly-main-deck-col',
    });
  }

  // 3a. Aft Cockpit Camel-Tan Lounge Sunbed & Teak Table (z = cz - 9.2 .. cz - 6.2)
  wb.placeBoxOn(2.65, 0.42, 0.92, cx - 0.18, mainY + 0.11, cz - 8.6, quiltedTanMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'sportfly-aft-sofa',
  });
  wb.placeBoxOn(2.65, 0.4, 0.2, cx - 0.18, mainY + 0.53, cz - 9.0, tanLeatherMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.placeBoxOn(1.75, 0.08, 0.92, cx, mainY + 0.81, cz - 7.25, teakTrimMat, {
    collidePlayer: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.08, 0.2, 0.7, 10), shared.chrome, cx, mainY + 0.46, cz - 7.25, {
    castShadow: false,
    tier: 'detail',
  });
  ctx.interactables.push({
    id: 'villa-yacht-aft-lounge',
    label: '[F] Hinsetzen — Yacht Achterdeck-Lounge',
    position: new THREE.Vector3(cx, mainY + 0.72, cz - 8.1),
    radius: 2.2,
    seat: {
      seatPosition: new THREE.Vector3(cx, mainY + 0.11, cz - 8.6),
      facingYaw: 0,
      lateralHalfWidth: 0.9,
      exitPosition: new THREE.Vector3(cx, mainY + 0.11, cz - 7.8),
    },
  });

  // 3b. Signature Foredeck Rounded Ribbed Camel-Tan Sunpad + Sleek Black Central Skylight Stripe!
  const sunpadShape = new THREE.Shape();
  sunpadShape.moveTo(-1.32, -1.55);
  sunpadShape.lineTo(1.32, -1.55);
  sunpadShape.lineTo(1.18, 0.75);
  sunpadShape.quadraticCurveTo(0, 1.75, -1.18, 0.75);
  sunpadShape.closePath();
  const sunpadGeo = new THREE.ExtrudeGeometry(sunpadShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 14,
  });
  sunpadGeo.rotateX(Math.PI * 0.5);
  wb.addStaticGeometry(sunpadGeo, quiltedTanMat, cx, mainY + 0.56, cz + 6.75, {
    rotX: -0.055,
    tier: 'shell',
    tag: 'sportfly-foredeck-sunpad',
  });
  // Angled bolster headrest at aft edge of foredeck sunpad
  wb.addStaticGeometry(
    new THREE.BoxGeometry(2.42, 0.26, 0.4),
    darkBolsterMat,
    cx,
    mainY + 0.58,
    cz + 5.32,
    { rotX: 0.3, castShadow: false, tier: 'detail' }
  );
  // Teak coaming trim strips flanking sunpad (matching photo!)
  for (const side of [-1, 1]) {
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.14, 0.06, 2.75),
      teakTrimMat,
      cx + side * 1.4,
      mainY + 0.44,
      cz + 6.55,
      { rotX: -0.055, castShadow: false, tier: 'detail' }
    );
  }
  // Sleek Tapered Black Central Foredeck Skylight Stripe running from Sunpad toward Anchor Windlass!
  const skylightShape = new THREE.Shape();
  skylightShape.moveTo(-0.5, 0);
  skylightShape.lineTo(0.5, 0);
  skylightShape.lineTo(0.18, 2.55);
  skylightShape.lineTo(-0.18, 2.55);
  skylightShape.closePath();
  const skylightGeo = new THREE.ExtrudeGeometry(skylightShape, { depth: 0.05, bevelEnabled: false });
  skylightGeo.rotateX(Math.PI * 0.5);
  wb.addStaticGeometry(skylightGeo, jetGlassMat, cx, mainY + 0.62, cz + 8.35, {
    rotX: -0.085,
    castShadow: false,
    tier: 'detail',
    tag: 'sportfly-foredeck-skylight',
  });
  // Chrome Anchor Windlass & Bow Cleats sitting flush on rising white bow deck
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.14, 0.18, 0.32, 10), shared.chrome, cx, mainY + 0.88, cz + 11.45, {
    castShadow: false,
    tier: 'detail',
  });
  for (const side of [-1, 1]) {
    wb.addBox(0.24, 0.06, 0.1, cx + side * 0.52, mainY + 0.78, cz + 11.15, shared.chrome, {
      castShadow: false,
      tier: 'detail',
    });
  }
  ctx.interactables.push({
    id: 'villa-yacht-bow-lounge',
    label: '[F] Hinsetzen — Bug-Sonnenliege',
    position: new THREE.Vector3(cx, mainY + 0.85, cz + 6.5),
    radius: 2.3,
    seat: {
      seatPosition: new THREE.Vector3(cx, mainY + 0.42, cz + 6.3),
      facingYaw: 0,
      lateralHalfWidth: 0.8,
      exitPosition: new THREE.Vector3(cx, mainY + 0.28, cz + 4.85),
    },
  });

  // 3c. Continuous Curved Stainless-Steel Bow Pulpit Railing looping cleanly around the pointed bow!
  const pulpitTopPts: THREE.Vector3[] = [];
  const pulpitWirePts: THREE.Vector3[] = [];
  const railZSteps = [-3.8, -1.2, 1.5, 4.2, 6.8, 9.2, 11.2, 12.6];
  const samplePulpitPoint = (side: -1 | 1, lz: number): { top: THREE.Vector3; wire: THREE.Vector3; deckY: number; x: number } => {
    const hb = Math.max(0.24, evalSportHullHalfBeam(lz, len, beam) - 0.14);
    const s = THREE.MathUtils.clamp((lz + halfL) / len, 0, 1);
    const deckY = mainY + 0.16 + Math.pow(s, 2.3) * 0.74;
    const h = 0.68 + s * 0.14;
    const px = cx + side * hb;
    return {
      top: new THREE.Vector3(px, deckY + h, cz + lz),
      wire: new THREE.Vector3(px, deckY + h * 0.52, cz + lz),
      deckY,
      x: px,
    };
  };
  // Port side going forward to bow tip
  for (let i = 0; i < railZSteps.length; i++) {
    const p = samplePulpitPoint(-1, railZSteps[i]);
    pulpitTopPts.push(p.top);
    pulpitWirePts.push(p.wire);
    if (i % 2 === 0 || i === railZSteps.length - 1) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.017, 0.017, p.top.y - p.deckY, 6),
        shared.chrome,
        p.x,
        (p.deckY + p.top.y) * 0.5,
        cz + railZSteps[i],
        { castShadow: false, tier: 'detail' }
      );
    }
  }
  // Rounded bow pulpit nose loop right above the bowsprit anchor
  pulpitTopPts.push(new THREE.Vector3(cx, mainY + 1.66, bowTipZ + 0.42));
  pulpitWirePts.push(new THREE.Vector3(cx, mainY + 1.32, bowTipZ + 0.34));
  // Starboard side returning aft
  for (let i = railZSteps.length - 1; i >= 0; i--) {
    const p = samplePulpitPoint(1, railZSteps[i]);
    pulpitTopPts.push(p.top);
    pulpitWirePts.push(p.wire);
    if (i % 2 === 0 || i === railZSteps.length - 1) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.017, 0.017, p.top.y - p.deckY, 6),
        shared.chrome,
        p.x,
        (p.deckY + p.top.y) * 0.5,
        cz + railZSteps[i],
        { castShadow: false, tier: 'detail' }
      );
    }
  }
  wb.addStaticGeometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pulpitTopPts), 36, 0.025, 6, false), shared.chrome, 0, 0, 0, {
    castShadow: false,
    tier: 'shell',
    tag: 'sportfly-bow-pulpit',
  });
  wb.addStaticGeometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pulpitWirePts), 30, 0.013, 5, false), shared.chrome, 0, 0, 0, {
    castShadow: false,
    tier: 'detail',
  });
  // Bow Burgee Staff & Pennant Flag mounted cleanly at the apex of the stainless bow pulpit loop
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.014, 0.018, 0.75, 6), shared.chrome, cx, mainY + 2.0, bowTipZ + 0.46, {
    rotX: 0.14,
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.025, 0.24, 0.48, cx, mainY + 2.24, bowTipZ + 0.24, burgeeBlackMat, {
    castShadow: false,
    tier: 'detail',
  });

  // ==========================================================================
  // 4. ICONIC CURVED ARCHED SPORT-COUPE SUPERSTRUCTURE & CRESCENT WINDOWS
  // ==========================================================================
  const coupeH = flyY - mainY; // 2.34m
  // Inner solid core for walk/camera collision (recessed cleanly inside sculpted curved outer shell)
  wb.placeBoxOn(3.95, coupeH - 0.18, 8.6, cx, mainY, cz - 1.2, hullWhiteMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'sportfly-salon-core',
  });

  // Sculpted Parabolic White Side Roof Arches + Flared Aft Spoiler Wings (signature silhouette from photo!)
  const archWallShape = new THREE.Shape();
  archWallShape.moveTo(-6.2, 0.0);
  archWallShape.lineTo(-5.8, 1.05);
  archWallShape.quadraticCurveTo(-7.1, 1.75, -7.8, 2.34); // flared aft spoiler wing!
  archWallShape.lineTo(-4.8, 2.38);
  archWallShape.quadraticCurveTo(-0.4, 2.68, 3.8, 1.28);  // sweeping aerodynamic coupe roof curve!
  archWallShape.lineTo(5.1, 0.16);
  archWallShape.lineTo(4.2, 0.0);
  archWallShape.closePath();

  // Lower Elongated Crescent Dark Salon Window
  const lowerWinShape = new THREE.Shape();
  lowerWinShape.moveTo(-5.2, 0.18);
  lowerWinShape.quadraticCurveTo(-1.0, 1.32, 3.35, 0.42);
  lowerWinShape.lineTo(3.65, 0.18);
  lowerWinShape.closePath();

  // Upper Shark-Fin Crescent Dark Salon Window
  const upperWinShape = new THREE.Shape();
  upperWinShape.moveTo(-3.9, 1.38);
  upperWinShape.quadraticCurveTo(-0.5, 2.26, 2.85, 1.12);
  upperWinShape.quadraticCurveTo(-0.4, 1.56, -3.9, 1.38);
  upperWinShape.closePath();

  for (const side of [-1, 1]) {
    const sideX = cx + side * 2.02;
    wb.addStaticGeometry(createProfileExtrudeX(archWallShape, 0.28, true), hullWhiteMat, sideX, mainY, cz, {
      cameraBlock: true,
      tier: 'shell',
      tag: 'sportfly-coupe-arch',
    });
    wb.addStaticGeometry(createProfileExtrudeX(lowerWinShape, 0.04), warmSalonGlassMat, sideX + side * 0.21, mainY, cz, {
      castShadow: false,
      tier: 'shell',
      tag: 'sportfly-salon-win-lower',
    });
    wb.addStaticGeometry(createProfileExtrudeX(upperWinShape, 0.04), jetGlassMat, sideX + side * 0.21, mainY, cz, {
      castShadow: false,
      tier: 'shell',
      tag: 'sportfly-salon-win-upper',
    });
    // Warm recessed LED strip under aft cockpit wing overhang
    wb.addBox(0.05, 0.05, 6.2, sideX + side * 0.14, flyY - 0.16, cz - 4.2, warmLedMat, {
      castShadow: false,
    });
  }

  // Steeply Raked Curved 3-Panel Wraparound Windshield + Dual Chrome Wipers + Glossy Black Roof Sunroof!
  wb.addStaticGeometry(
    new THREE.BoxGeometry(3.85, 2.15, 0.14),
    jetGlassMat,
    cx,
    mainY + 1.18,
    cz + 3.95,
    { rotX: -0.78, castShadow: false, tier: 'shell', tag: 'sportfly-windshield-center' }
  );
  // Subtle curved white brow header over windshield + glossy black central sunroof pane
  wb.addStaticGeometry(
    new THREE.BoxGeometry(4.15, 0.24, 1.95),
    hullWhiteMat,
    cx,
    mainY + 2.18,
    cz + 2.65,
    { rotX: 0.24, tier: 'shell', tag: 'sportfly-coupe-brow' }
  );
  wb.addStaticGeometry(
    new THREE.BoxGeometry(2.15, 0.06, 1.85),
    jetGlassMat,
    cx,
    mainY + 2.28,
    cz + 2.75,
    { rotX: 0.26, castShadow: false, tier: 'detail', tag: 'sportfly-sunroof-glass' }
  );
  // Dual Stainless Windshield Wipers resting on the raked glass (photo detail!)
  for (const wx of [-0.68, 0.68]) {
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.04, 1.05, 0.04),
      shared.chrome,
      cx + wx,
      mainY + 0.85,
      cz + 4.38,
      { rotX: -0.78, rotZ: 0.18, castShadow: false, tier: 'detail' }
    );
  }
  // Aft Sliding Glass Salon Doors
  wb.addBox(3.15, coupeH * 0.78, 0.08, cx, mainY + coupeH * 0.42, cz - 5.52, warmSalonGlassMat, {
    castShadow: false,
  });

  // ==========================================================================
  // 5. SLEEK SPORT-FLYBRIDGE, CAMEL-TAN LOUNGE, HELM & TUBULAR STAINLESS ARCH
  // ==========================================================================
  // Starboard Aft Teak Staircase climbing +Z from Aft Cockpit (+0.03) up to Sport-Flybridge (+2.37)
  wb.addStairs({
    x: cx + 1.9,
    z: cz - 7.05,
    climbDir: '+Z',
    fromY: mainY + 0.11,
    toY: flyY,
    width: 0.92,
    totalDepth: 2.75,
    stepMat: teakMat,
    lipMat: shared.chrome,
    tag: 'sportfly-flybridge-stairs',
  });

  // Walkable Sport-Flybridge Deck (cleanly split around starboard stair cutout!)
  wb.placeBoxOn(4.05, 0.18, 6.2, cx, flyY - 0.18, cz - 1.5, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'sportfly-fb-deck-fwd',
  });
  wb.placeBoxOn(2.65, 0.18, 3.0, cx - 0.7, flyY - 0.18, cz - 6.12, teakMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'sportfly-fb-deck-aft',
  });

  // Sculpted Low White Flybridge Coaming Wings + Curved Smoked Perspex Wind Deflector!
  const fbWingShape = new THREE.Shape();
  fbWingShape.moveTo(-7.7, -0.05);
  fbWingShape.lineTo(-8.25, 0.78);
  fbWingShape.lineTo(-4.8, 0.72);
  fbWingShape.quadraticCurveTo(-0.5, 0.62, 1.75, 0.54);
  fbWingShape.lineTo(1.75, -0.05);
  fbWingShape.closePath();
  for (const side of [-1, 1]) {
    wb.addStaticGeometry(createProfileExtrudeX(fbWingShape, 0.18), hullWhiteMat, cx + side * 2.02, flyY, cz, {
      tier: 'shell',
      tag: 'sportfly-fb-coaming',
    });
    wb.addCollider({
      minX: cx + side * 2.02 - 0.12,
      maxX: cx + side * 2.02 + 0.12,
      minY: flyY,
      maxY: flyY + 0.85,
      minZ: cz - 7.6,
      maxZ: cz + 1.65,
      tag: 'sportfly-fb-rail-col',
    });
  }
  // Curved Smoked-Glass Flybridge Wind Deflector across front brow (z = cz + 1.65)
  wb.addStaticGeometry(
    new THREE.BoxGeometry(3.85, 0.62, 0.08),
    smokedPerspexMat,
    cx,
    flyY + 0.56,
    cz + 1.65,
    { rotX: -0.48, castShadow: false, tier: 'shell', tag: 'sportfly-fb-windscreen' }
  );

  // Camel-Tan Quilted U-Shaped Flybridge Lounge Sofa + Teak Cockpit Table
  wb.placeBoxOn(2.35, 0.42, 0.85, cx - 0.65, flyY, cz - 6.65, quiltedTanMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'sportfly-fb-sofa-aft',
  });
  wb.placeBoxOn(0.82, 0.42, 3.6, cx - 1.48, flyY, cz - 4.4, quiltedTanMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'sportfly-fb-sofa-port',
  });
  wb.placeBoxOn(1.1, 0.07, 1.55, cx - 0.15, flyY + 0.68, cz - 4.6, teakTrimMat, {
    collidePlayer: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.06, 0.16, 0.68, 8), shared.chrome, cx - 0.15, flyY + 0.34, cz - 4.6, {
    castShadow: false,
    tier: 'detail',
  });
  ctx.interactables.push({
    id: 'villa-yacht-flybridge-seat',
    label: '[F] Hinsetzen — Flybridge-Lounge',
    position: new THREE.Vector3(cx - 0.7, flyY + 0.6, cz - 5.9),
    radius: 2.3,
    seat: {
      seatPosition: new THREE.Vector3(cx - 0.65, flyY, cz - 6.65),
      facingYaw: 0,
      lateralHalfWidth: 0.7,
      exitPosition: new THREE.Vector3(cx - 0.3, flyY, cz - 5.5),
    },
  });

  // Compact Sport-Flybridge Captain's Helm Console + Twin Camel-Tan Helm Seats
  wb.placeBoxOn(2.1, 0.88, 0.72, cx + 0.25, flyY, cz + 0.92, hullWhiteMat, {
    collidePlayer: true,
    tag: 'sportfly-helm-console',
  });
  wb.addBox(1.85, 0.36, 0.06, cx + 0.25, flyY + 0.82, cz + 0.54, darkTrimMat, { castShadow: false });
  wb.addBox(0.76, 0.28, 0.04, cx - 0.18, flyY + 0.84, cz + 0.5, chartplotterMat, { castShadow: false });
  wb.addBox(0.76, 0.28, 0.04, cx + 0.68, flyY + 0.84, cz + 0.5, chartplotterMat, { castShadow: false });
  wb.addStaticGeometry(new THREE.TorusGeometry(0.21, 0.022, 8, 16), shared.chrome, cx + 0.12, flyY + 0.86, cz + 0.38, {
    rotX: 0.36,
    castShadow: false,
    tier: 'detail',
  });
  for (const tx of [0.46, 0.56]) {
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.015, 0.018, 0.24, 6), shared.chrome, cx + tx, flyY + 0.96, cz + 0.62, {
      rotX: -0.25,
      castShadow: false,
      tier: 'detail',
    });
  }
  for (const hx of [-0.15, 0.72]) {
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.05, 0.14, 0.5, 8), shared.chrome, cx + hx, flyY + 0.25, cz - 0.22, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.56, 0.14, 0.54, cx + hx, flyY + 0.5, cz - 0.22, tanLeatherMat, { tier: 'detail' });
    wb.placeBoxOn(0.56, 0.62, 0.12, cx + hx, flyY + 0.62, cz - 0.48, tanLeatherMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // Slender Tubular Stainless-Steel Sport-Arch Hoop + Open-Array Radar + Satcom Dome + Twin VHF Whips (exact photo!)
  const archZ = cz - 5.15;
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(cx - 1.98, flyY + 0.58, archZ - 0.45),
    new THREE.Vector3(cx - 1.88, flyY + 1.88, archZ - 0.05),
    new THREE.Vector3(cx - 1.15, flyY + 2.26, archZ + 0.15),
    new THREE.Vector3(cx, flyY + 2.34, archZ + 0.2),
    new THREE.Vector3(cx + 1.15, flyY + 2.26, archZ + 0.15),
    new THREE.Vector3(cx + 1.88, flyY + 1.88, archZ - 0.05),
    new THREE.Vector3(cx + 1.98, flyY + 0.58, archZ - 0.45),
  ]);
  wb.addStaticGeometry(new THREE.TubeGeometry(hoopCurve, 26, 0.048, 8, false), shared.chrome, 0, 0, 0, {
    tier: 'shell',
    tag: 'sportfly-stainless-hoop-arch',
  });
  // Secondary aft support struts for the tubular stainless arch
  for (const side of [-1, 1]) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.032, 0.032, 1.55, 6),
      shared.chrome,
      cx + side * 1.92,
      flyY + 1.24,
      archZ - 0.72,
      { rotX: 0.44, castShadow: false, tier: 'detail' }
    );
    // Tall slender white fiberglass VHF Whip Antennas (matching photo!)
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.012, 0.024, 3.1, 6),
      hullWhiteMat,
      cx + side * 1.72,
      flyY + 3.45,
      archZ - 0.05,
      { rotX: -0.08, castShadow: false, tier: 'detail' }
    );
  }
  // Compact White Satcom Dome + White Radar Mast Base + Navigation Lights
  wb.addStaticGeometry(new THREE.SphereGeometry(0.28, 12, 10), hullWhiteMat, cx + 0.85, flyY + 2.52, archZ + 0.15, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.12, 0.12, 0.18, cx - 2.08, flyY + 0.48, cz + 1.05, portRedMat, { castShadow: false });
  wb.addBox(0.12, 0.12, 0.18, cx + 2.08, flyY + 0.48, cz + 1.05, stbdGreenMat, { castShadow: false });
  wb.addBox(0.1, 0.14, 0.1, cx, flyY + 3.18, archZ + 0.2, warmLedMat, { castShadow: false });

  wb.flush();

  // ==========================================================================
  // 6. WALKABLE PIER-TO-YACHT GANGWAY, MOORING LINES & PNEUMATIC FENDERS
  // ==========================================================================
  const gangwayZ = cz - halfL + 1.2; // 525.95
  mooringWb.placeBoxOn(2.05, 0.12, 1.55, 176.82, swimY - 0.06, gangwayZ, teakMat, {
    collidePlayer: true,
    tag: 'villa-yacht-gangway',
  });
  for (const gz of [gangwayZ - 0.72, gangwayZ + 0.72]) {
    mooringWb.addBox(1.95, 0.04, 0.04, 176.82, swimY + 0.9, gz, shared.chrome, { castShadow: false });
    for (const gx of [176.02, 177.55]) {
      mooringWb.placeBoxOn(0.04, 0.9, 0.04, gx, swimY, gz, shared.chrome, { castShadow: false, tier: 'detail' });
    }
  }
  // 4 Plump Dark-Navy Pneumatic Yokohama Dock Fenders between Pier (x = 176.0) & Yacht Port Hull (x = 176.8)
  for (const fz of [529.8, 534.8, 539.8, 544.5]) {
    mooringWb.addStaticGeometry(new THREE.CylinderGeometry(0.26, 0.26, 0.9, 10), fenderNavyMat, 176.42, WATER_Y + 0.42, fz, {
      castShadow: false,
      tier: 'detail',
    });
  }
  // Thick Braided Mooring Hawser Lines tying Bow, Spring & Stern to Pier Bollards
  const addMooringLine = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const lineLen = Math.hypot(dx, dy, dz);
    const geo = new THREE.CylinderGeometry(0.03, 0.03, lineLen, 6);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx, dy, dz).normalize()
    );
    geo.applyQuaternion(quat);
    mooringWb.addStaticGeometry(geo, ropeMat, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5, {
      castShadow: false,
      tier: 'detail',
    });
  };
  addMooringLine(175.42, swimY + 0.34, 526.2, cx - 2.35, swimY + 0.08, cz - halfL + 0.5);
  addMooringLine(175.42, swimY + 0.34, 532.8, cx - halfB + 0.22, mainY + 0.14, 531.5);
  addMooringLine(175.42, swimY + 0.34, 539.5, cx - halfB + 0.22, mainY + 0.14, 542.0);
  addMooringLine(175.42, swimY + 0.34, 546.2, cx - 1.35, mainY + 0.35, cz + 10.6);

  mooringWb.flush();

  // Capture all moored walkable colliders so they disable cleanly while sailing and restore at dock!
  const mooredColliders: Array<{ box: AABB; minY: number; maxY: number }> = [];
  for (let i = startColliderIdx; i < ctx.colliders.length; i++) {
    const b = ctx.colliders[i];
    mooredColliders.push({ box: b, minY: b.minY, maxY: b.maxY });
  }

  // Animated Rotating Horizontal Open-Array Marine Radar Scanner atop Stainless Sport-Arch
  const radarGroup = new THREE.Group();
  radarGroup.position.set(cx, flyY + 2.52, archZ + 0.2);
  markAuditSkip(radarGroup);
  const radarPed = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.32, 10), hullWhiteMat);
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.16), hullWhiteMat);
  radarBar.position.y = 0.2;
  radarGroup.add(radarPed, radarBar);
  wb.group.add(radarGroup);

  // Wrap yacht geometry inside a movable naval pivot at (cx, WATER_Y, cz), yaw = 0 (bow pointing +Z)
  const pivot = new THREE.Group();
  pivot.name = 'CliffVillaYachtPivot';
  pivot.position.set(cx, WATER_Y, cz);
  ctx.parentGroup.remove(wb.group);
  wb.group.position.set(-cx, -WATER_Y, -cz);
  pivot.add(wb.group);
  ctx.parentGroup.add(pivot);

  const vessel: DrivableVesselSpec = {
    id: 'vessel-villa-horizon',
    name: 'MY Cliffside Horizon (Sportfly 86 Yacht)',
    kind: 'superyacht',
    root: pivot,
    homeX: cx,
    homeZ: cz,
    homeYaw: 0,
    length: len,
    beam,
    draftRadius: 3.2,
    maxForwardSpeed: 19.5,
    maxReverseSpeed: -5.8,
    accel: 7.4,
    turnRate: 0.86,
    chaseDist: 23.5,
    chaseHeight: 8.8,
    lookAhead: 7.5,
    helmOffset: { x: 0.15, y: flyY - WATER_Y + 0.85, z: -0.2 },
    boardOffsets: [
      { x: 0.15, y: flyY - WATER_Y + 0.85, z: -0.2, radius: 5.2 },
      { x: -2.8, y: swimY - WATER_Y + 0.8, z: -12.0, radius: 5.0 },
    ],
    homeDockExit: {
      x: VILLA_PIER_FINGER_MAX_X - 1.6,
      y: VILLA_PIER_DECK_Y,
      z: 526.2,
      yaw: -Math.PI * 0.5,
    },
    setMooredAtHome(moored: boolean): void {
      mooringWb.group.visible = moored;
      for (let i = 0; i < mooredColliders.length; i++) {
        const entry = mooredColliders[i];
        entry.box.minY = moored ? entry.minY : -999;
        entry.box.maxY = moored ? entry.maxY : -998;
      }
    },
  };

  return {
    vessel,
    update(elapsed: number): void {
      radarGroup.rotation.y = elapsed * 2.1;
    },
  };
}
