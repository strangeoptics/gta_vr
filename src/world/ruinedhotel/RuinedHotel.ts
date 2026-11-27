import * as THREE from 'three';
import type { AABB, WorldZoneVolume } from '../../types';
import { SIDEWALK_HEIGHT, createSeededRandom } from '../CityLayout';
import { WorldBuilder } from '../kit/BuildKit';
import { createRuinedHotelMaterials, type RuinedHotelMaterials } from './RuinedHotelTextures';

export interface RuinedHotelContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  zoneVolumes?: WorldZoneVolume[];
}

export interface RuinedHotelOptions {
  /** West rear boundary X of the hotel footprint */
  minX: number;
  /** East front facade X (flush behind the Skid Row tents) */
  frontX: number;
  /** North boundary Z */
  minZ: number;
  /** South boundary Z */
  maxZ: number;
  baseY?: number;
}

export interface RuinedHotelHandle {
  update(elapsed: number): void;
}

/**
 * Creates a true 3D arch spandrel geometry (solid rectangular wall with a semicircular arch cutout)
 * oriented so its front/back faces point along +X/-X and its width spans along Z.
 */
function createArchSpandrelGeometry(
  spanZ: number,
  spandrelHeight: number,
  archRadius: number,
  thicknessX: number
): THREE.BufferGeometry {
  const halfW = spanZ * 0.5;
  const r = Math.min(archRadius, halfW - 0.02);
  const topY = Math.max(spandrelHeight, r + 0.18);

  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(-r, 0);
  shape.absarc(0, 0, r, Math.PI, 0, true);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, topY);
  shape.lineTo(-halfW, topY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessX,
    bevelEnabled: false,
    curveSegments: 14,
  });

  // Center extrusion along local Z, then rotate +90deg around Y so width is along world Z & thickness along world X
  geo.translate(0, 0, -thicknessX * 0.5);
  geo.rotateY(Math.PI * 0.5);

  // Normalize UVs to world-meter scale (~4.5m per tile)
  const uv = geo.attributes.uv;
  if (uv) {
    const scale = 1 / 4.5;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds a sculpted baroque / Spanish-Colonial parapet crest centered at (x, baseY, z).
 */
function addBaroqueCrest(
  wb: WorldBuilder,
  mats: RuinedHotelMaterials,
  x: number,
  topY: number,
  z: number,
  widthZ: number,
  height: number,
  thicknessX: number
): void {
  // Lower stepped pedestal
  wb.placeBoxOn(thicknessX + 0.12, height * 0.42, widthZ, x, topY, z, mats.ornateRelief, {
    cameraBlock: true,
  });
  // Upper narrower scroll crown
  wb.placeBoxOn(
    thicknessX + 0.18,
    height * 0.36,
    widthZ * 0.62,
    x,
    topY + height * 0.42,
    z,
    mats.stuccoHeavy,
    { cameraBlock: true }
  );
  // Curved finial cap
  const capGeo = new THREE.CylinderGeometry(widthZ * 0.24, widthZ * 0.28, thicknessX + 0.2, 10);
  capGeo.rotateZ(Math.PI * 0.5);
  wb.addStaticGeometry(capGeo, mats.ornateRelief, x, topY + height * 0.78, z);

  // Flanking side volutes
  for (const dir of [-1, 1]) {
    wb.placeBoxOn(
      thicknessX + 0.08,
      height * 0.3,
      widthZ * 0.22,
      x,
      topY + height * 0.36,
      z + dir * widthZ * 0.42,
      mats.stuccoMedium
    );
  }
}

/**
 * Adds a fluted ground-floor arcade pier with plinth base and ornate scrolled capital.
 */
function addArcadePier(
  wb: WorldBuilder,
  mats: RuinedHotelMaterials,
  x: number,
  baseY: number,
  z: number,
  widthZ: number,
  height: number,
  thicknessX: number,
  stuccoMat: THREE.Material
): void {
  // Solid structural pier with player & vehicle collision
  wb.placeBoxOn(thicknessX, height, widthZ, x, baseY, z, stuccoMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'ruined-hotel-pier',
  });

  // Molded stone plinth base
  wb.placeBoxOn(thicknessX + 0.24, 0.58, widthZ + 0.22, x, baseY, z, mats.stuccoLight);
  wb.placeBoxOn(thicknessX + 0.14, 0.16, widthZ + 0.12, x, baseY + 0.58, z, mats.stuccoMedium);

  // Proud front pilaster shaft + vertical fluting ribs
  const frontFaceX = x + thicknessX * 0.5;
  wb.placeBoxOn(0.14, height - 1.35, widthZ * 0.74, frontFaceX + 0.07, baseY + 0.74, z, mats.stuccoMedium);

  // Ornate Corinthian/baroque capital at top of pier
  const capBaseY = baseY + height - 0.62;
  wb.placeBoxOn(thicknessX + 0.22, 0.44, widthZ + 0.2, x, capBaseY, z, mats.ornateRelief);
  wb.placeBoxOn(thicknessX + 0.34, 0.18, widthZ + 0.32, x, capBaseY + 0.44, z, mats.stuccoLight);
}

/**
 * Adds a semicircular arch bay (spandrel + proud molded archivolt ring) between two piers.
 */
function addArchBay(
  wb: WorldBuilder,
  mats: RuinedHotelMaterials,
  centerX: number,
  springY: number,
  centerZ: number,
  spanZ: number,
  spandrelHeight: number,
  thicknessX: number,
  spandrelMat: THREE.Material,
  withArchivolt = true
): void {
  const radius = spanZ * 0.5;
  const spandrelGeo = createArchSpandrelGeometry(spanZ, spandrelHeight, radius, thicknessX);
  wb.addStaticGeometry(spandrelGeo, spandrelMat, centerX, springY, centerZ, {
    cameraBlock: true,
    tag: 'ruined-hotel-arch',
  });

  if (withArchivolt) {
    const ringGeo = new THREE.TorusGeometry(radius + 0.06, 0.1, 6, 16, Math.PI);
    ringGeo.rotateY(Math.PI * 0.5);
    wb.addStaticGeometry(
      ringGeo,
      mats.stuccoLight,
      centerX + thicknessX * 0.5 + 0.04,
      springY,
      centerZ,
      { castShadow: false }
    );
  }
}

/**
 * Builds the 2nd-floor continuous wrought-iron balcony railing across the central facade,
 * with subtle heat-warped & bent sections matching the fire-damaged hotel.
 */
function addWroughtIronBalcony(
  wb: WorldBuilder,
  mats: RuinedHotelMaterials,
  railX: number,
  ledgeY: number,
  minZ: number,
  maxZ: number
): void {
  const railH = 1.05;
  const span = maxZ - minZ;

  // Top and bottom horizontal iron rails
  wb.addBox(0.05, 0.05, span, railX, ledgeY + railH, (minZ + maxZ) * 0.5, mats.ironRailing, {
    castShadow: false,
  });
  wb.addBox(0.04, 0.04, span, railX, ledgeY + 0.1, (minZ + maxZ) * 0.5, mats.ironRailing, {
    castShadow: false,
  });

  // Vertical balusters (with a couple slightly bent/missing from fire heat)
  const rand = createSeededRandom(9401);
  const step = 0.24;
  for (let z = minZ + 0.12; z <= maxZ - 0.12; z += step) {
    if (rand() < 0.06) continue; // occasional missing bar
    const leanZ = rand() < 0.12 ? (rand() - 0.5) * 0.16 : 0;
    const barGeo = new THREE.BoxGeometry(0.025, railH, 0.025);
    wb.addStaticGeometry(barGeo, mats.ironRailing, railX, ledgeY + railH * 0.5, z, {
      rotX: leanZ,
      castShadow: false,
    });
  }

  // End return bars tying railing back into facade
  for (const ez of [minZ, maxZ]) {
    wb.addBox(0.32, 0.05, 0.05, railX - 0.16, ledgeY + railH, ez, mats.ironRailing, {
      castShadow: false,
    });
  }
}

/**
 * Builds a single singed / fire-scorched tall coastal palm tree (matching the photo's left silhouette).
 */
function addScorchedPalm(
  wb: WorldBuilder,
  mats: RuinedHotelMaterials,
  x: number,
  baseY: number,
  z: number
): void {
  const trunkH = 11.4;
  const segs = 7;
  const segH = trunkH / segs;

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const rBot = 0.24 * (1 - t0 * 0.42);
    const rTop = 0.24 * (1 - t1 * 0.42);
    const swayX = Math.sin(t0 * 1.4) * 0.22;
    const swayZ = Math.cos(t0 * 1.1) * 0.14;
    const cyl = new THREE.CylinderGeometry(rTop, rBot, segH + 0.06, 8);
    wb.addStaticGeometry(cyl, mats.rubbleDark, x + swayX, baseY + segH * (i + 0.5), z + swayZ);
  }

  // Sparse drooping charred fronds at the crown
  const crownX = x + Math.sin(1.4) * 0.22;
  const crownY = baseY + trunkH;
  const crownZ = z + Math.cos(1.1) * 0.14;
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2 + 0.3;
    const droop = 0.55 + (i % 3) * 0.22;
    const frondLen = 1.9 + (i % 2) * 0.55;
    const frondGeo = new THREE.BoxGeometry(frondLen, 0.04, 0.24);
    frondGeo.translate(frondLen * 0.5, 0, 0);
    wb.addStaticGeometry(frondGeo, mats.scorchedHedge, crownX, crownY, crownZ, {
      rotY: yaw,
      rotZ: -droop,
    });
  }

  const box: AABB = {
    minX: x - 0.3,
    maxX: x + 0.3,
    minY: baseY,
    maxY: baseY + trunkH,
    minZ: z - 0.3,
    maxZ: z + 0.3,
    tag: 'ruined-hotel-palm',
  };
  wb.addCollider(box);
  wb.addVehicleCollider(box);
}

/**
 * Builds the burned-out historic Spanish-Revival / Art-Deco Hotel ruin behind Skid Row.
 * Features open ground-floor arches, hollowed-out 2nd-floor windows open to the sunset sky,
 * baroque parapet crests, wrought-iron balcony, recessed interior ruin arches, collapsed beams,
 * rubble piles, and subtle smoldering embers.
 */
export function buildRuinedHotel(
  ctx: RuinedHotelContext,
  opts: RuinedHotelOptions
): RuinedHotelHandle {
  const baseY = opts.baseY ?? SIDEWALK_HEIGHT;
  const { minX, frontX, minZ, maxZ } = opts;
  const wb = new WorldBuilder(ctx, 'RuinedHotel');
  const mats = createRuinedHotelMaterials();
  const rand = createSeededRandom(8642);

  // Register German zone volume for the explorable ruined courtyard
  ctx.zoneVolumes?.push({
    minX: minX + 0.5,
    maxX: frontX - 0.2,
    minZ: minZ + 0.5,
    maxZ: maxZ - 0.5,
    priority: 18,
    resolveName: () => 'Ausgebranntes Hotel — Ruine',
  });

  // --------------------------------------------------------------------------
  // 1. Walkable Scorched Ash & Broken-Tile Interior Floor Slab (+0.04m above sidewalk)
  // --------------------------------------------------------------------------
  const footprintW = frontX - minX;
  const footprintD = maxZ - minZ;
  wb.addInteriorSlab(
    footprintW - 0.4,
    0.04,
    footprintD - 0.4,
    (minX + frontX) * 0.5,
    baseY,
    (minZ + maxZ) * 0.5,
    mats.ashFloor
  );

  // --------------------------------------------------------------------------
  // 2. EAST FRONT FACADE (facing +X toward Skid Row tents & Ocean Drive)
  //    Right (North) = 1-story arched colonnade wing (z: 64.0..71.5)
  //    Center        = 2-story grand baroque facade with 3 arches & 4 open windows (z: 71.5..92.5)
  //    Left (South)  = Slightly recessed 2-story stepped wing (z: 92.5..99.0)
  // --------------------------------------------------------------------------
  const wallT = 0.9;
  const mainWallX = frontX - wallT * 0.5; // east face sits strictly at frontX (99.3)
  const gfHeight = 5.75;
  const springY = baseY + 2.85;
  const spandrelH = baseY + gfHeight - springY; // 2.90m

  // --- 2A. North (Right) 1-Story Arched Colonnade Wing (z = 64.0 .. 71.5) ---
  // Solid NE corner pier (z = 64.0..66.2) -> cleanly supports JobBoard at z = 64.75, x = 99.42
  addArcadePier(wb, mats, mainWallX, baseY, 65.1, 2.2, gfHeight, wallT, mats.stuccoMedium);
  // Wide right-wing open arch (z = 66.2..70.6, span = 4.4m)
  addArchBay(wb, mats, mainWallX, springY, 68.4, 4.4, spandrelH, wallT, mats.stuccoLight, true);
  // North wing cornice & low parapet (no 2nd floor -> open sky above)
  wb.placeBoxOn(wallT + 0.36, 0.34, 7.6, mainWallX + 0.08, baseY + gfHeight, 67.8, mats.stuccoLight, {
    cameraBlock: true,
  });
  wb.placeBoxOn(wallT + 0.1, 0.48, 7.3, mainWallX, baseY + gfHeight + 0.34, 67.7, mats.stuccoMedium, {
    cameraBlock: true,
  });

  // --- 2B. Central Main 2-Story Block — Ground Floor Arcade (z = 70.6 .. 92.5) ---
  const mainPiers: Array<{ z: number; w: number; mat: THREE.Material }> = [
    { z: 71.35, w: 1.5, mat: mats.stuccoMedium },
    { z: 78.05, w: 1.5, mat: mats.stuccoLight },
    { z: 84.75, w: 1.5, mat: mats.stuccoMedium },
    { z: 91.6, w: 1.8, mat: mats.stuccoHeavy },
  ];
  for (const p of mainPiers) {
    addArcadePier(wb, mats, mainWallX, baseY, p.z, p.w, gfHeight, wallT, p.mat);
  }

  // 3 grand semicircular arches spanning between the 4 piers
  const mainArches: Array<{ z: number; span: number; mat: THREE.Material }> = [
    { z: 74.7, span: 5.2, mat: mats.stuccoMedium },
    { z: 81.4, span: 5.2, mat: mats.stuccoHeavy },
    { z: 88.1, span: 5.2, mat: mats.stuccoHeavy },
  ];
  for (const a of mainArches) {
    addArchBay(wb, mats, mainWallX, springY, a.z, a.span, spandrelH, wallT, a.mat, true);
  }

  // Heavy projecting stringcourse / mid-floor cornice dividing GF and 2nd floor
  const f2FloorY = baseY + gfHeight;
  wb.placeBoxOn(wallT + 0.48, 0.42, 22.1, mainWallX + 0.14, f2FloorY, 81.55, mats.stuccoLight, {
    cameraBlock: true,
  });
  wb.placeBoxOn(wallT + 0.24, 0.22, 21.8, mainWallX + 0.06, f2FloorY - 0.22, 81.55, mats.stuccoHeavy);

  // --- 2C. Central Main 2-Story Block — Upper Floor with 4 Hollowed-Out Windows ---
  const f2WallStartY = f2FloorY + 0.42;
  const winBottomY = f2WallStartY + 0.12;
  const winTopY = f2WallStartY + 3.95; // 3.83m tall open window cutouts
  const f2TopY = f2WallStartY + 5.95; // parapet top ~12.3m above sidewalk

  // Low sill band under windows
  wb.placeBoxOn(wallT, 0.14, 21.8, mainWallX, f2WallStartY, 81.55, mats.stuccoHeavy, {
    cameraBlock: true,
  });

  // 5 vertical wall piers framing the 4 open 2nd-floor windows (sky visible right through them!)
  // Windows at: [73.3..76.1], [78.3..80.9], [82.6..85.2], [87.4..90.2]
  const f2Piers: Array<{ z0: number; z1: number; mat: THREE.Material; ornate?: boolean }> = [
    { z0: 70.65, z1: 73.3, mat: mats.stuccoMedium },
    { z0: 76.1, z1: 78.3, mat: mats.stuccoHeavy, ornate: true },
    { z0: 80.9, z1: 82.6, mat: mats.stuccoHeavy, ornate: true },
    { z0: 85.2, z1: 87.4, mat: mats.stuccoHeavy, ornate: true },
    { z0: 90.2, z1: 92.5, mat: mats.stuccoHeavy },
  ];
  const winH = winTopY - winBottomY;
  for (const p of f2Piers) {
    const pw = p.z1 - p.z0;
    const pz = (p.z0 + p.z1) * 0.5;
    wb.placeBoxOn(wallT, winH, pw, mainWallX, winBottomY, pz, p.mat, {
      cameraBlock: true,
      tag: 'ruined-hotel-f2-pier',
    });
    if (p.ornate) {
      // Proud carved relief pilaster on central upper piers
      wb.placeBoxOn(0.18, winH + 1.5, pw * 0.72, frontX + 0.09, winBottomY, pz, mats.ornateRelief);
    }
  }

  // Charred window reveals / dark scorched lintels & sills around each of the 4 open windows
  const winOpenings: Array<[number, number]> = [
    [73.3, 76.1],
    [78.3, 80.9],
    [82.6, 85.2],
    [87.4, 90.2],
  ];
  for (const [wz0, wz1] of winOpenings) {
    const ww = wz1 - wz0;
    const wz = (wz0 + wz1) * 0.5;
    // Charred header lintel trim
    wb.placeBoxOn(wallT + 0.12, 0.14, ww + 0.24, mainWallX, winTopY, wz, mats.charredWood);
    // Occasional hanging bent conduit / burned window frame remnant inside opening
    if (wz > 75 && wz < 89) {
      const rodGeo = new THREE.BoxGeometry(0.05, 1.35, 0.05);
      wb.addStaticGeometry(rodGeo, mats.burntSteel, mainWallX - 0.1, winTopY - 0.55, wz + 0.35, {
        rotX: 0.32,
        rotZ: -0.18,
      });
    }
  }

  // Upper spandrel / frieze wall above the 4 windows
  wb.placeBoxOn(wallT, f2TopY - winTopY, 21.85, mainWallX, winTopY, 81.58, mats.stuccoHeavy, {
    cameraBlock: true,
  });

  // Heavy moulded top parapet cornice
  wb.placeBoxOn(wallT + 0.44, 0.38, 22.3, mainWallX + 0.12, f2TopY, 81.58, mats.stuccoMedium, {
    cameraBlock: true,
  });

  // Two prominent sculpted baroque parapet crests (iconic twin-crest silhouette from the photo)
  addBaroqueCrest(wb, mats, mainWallX + 0.08, f2TopY + 0.38, 79.6, 3.8, 1.45, wallT);
  addBaroqueCrest(wb, mats, mainWallX + 0.08, f2TopY + 0.38, 84.1, 3.8, 1.45, wallT);

  // Subtle corner parapet caps on the central block
  wb.placeBoxOn(wallT + 0.22, 0.45, 1.2, mainWallX + 0.04, f2TopY + 0.38, 71.3, mats.stuccoMedium);
  wb.placeBoxOn(wallT + 0.22, 0.45, 1.2, mainWallX + 0.04, f2TopY + 0.38, 91.9, mats.stuccoHeavy);

  // Continuous wrought-iron balcony railing across the 2nd floor
  addWroughtIronBalcony(wb, mats, frontX + 0.28, f2FloorY + 0.42, 71.8, 91.4);

  // --- 2D. South (Left) Slightly Recessed 2-Story Wing (z = 92.5 .. 99.0) ---
  const southWallX = mainWallX - 0.45;
  const southGfH = 5.1;
  const southSpringY = baseY + 2.6;
  const southSpandrelH = baseY + southGfH - southSpringY;

  // South corner pier (z = 97.2..99.0)
  addArcadePier(wb, mats, southWallX, baseY, 98.1, 1.8, southGfH, wallT, mats.stuccoHeavy);
  // Connector pier next to central block (z = 92.5..93.6)
  addArcadePier(wb, mats, southWallX, baseY, 93.05, 1.1, southGfH, wallT, mats.stuccoHeavy);
  // Narrower left-wing arch (z = 93.6..97.2, span = 3.6m)
  addArchBay(wb, mats, southWallX, southSpringY, 95.4, 3.6, southSpandrelH, wallT, mats.stuccoHeavy, true);

  // South wing mid cornice
  const southF2Y = baseY + southGfH;
  wb.placeBoxOn(wallT + 0.3, 0.3, 6.7, southWallX + 0.08, southF2Y, 95.75, mats.stuccoMedium, {
    cameraBlock: true,
  });

  // South wing 2nd floor with 1 hollowed-out tall window (z = 94.3..96.6)
  const sWinBot = southF2Y + 0.3;
  const sWinTop = sWinBot + 3.1;
  const sParapetTop = sWinTop + 1.4;
  wb.placeBoxOn(wallT, 3.1, 1.8, southWallX, sWinBot, 93.4, mats.stuccoHeavy, { cameraBlock: true });
  wb.placeBoxOn(wallT, 3.1, 2.4, southWallX, sWinBot, 97.8, mats.stuccoHeavy, { cameraBlock: true });
  wb.placeBoxOn(wallT, 1.4, 6.5, southWallX, sWinTop, 95.75, mats.stuccoHeavy, { cameraBlock: true });
  wb.placeBoxOn(wallT + 0.28, 0.28, 6.8, southWallX + 0.06, sParapetTop, 95.75, mats.stuccoMedium);
  // Stepped baroque crest on South wing
  addBaroqueCrest(wb, mats, southWallX + 0.04, sParapetTop + 0.28, 95.5, 2.6, 1.05, wallT);

  // --------------------------------------------------------------------------
  // 3. SIDE WALLS (North z = 64.0, South z = 99.0) & REAR WALL (West x = minX)
  //    Partially collapsed jagged-top 2-story ruin shell with open burned windows
  // --------------------------------------------------------------------------
  const sideT = 0.8;
  const shellDepth = frontX - minX;

  // North side wall (stepped down from 6m colonnade to ~8.5m ruin wall toward rear)
  const northSegs: Array<{ x0: number; x1: number; h: number }> = [
    { x0: minX, x1: minX + 9.0, h: 8.8 },
    { x0: minX + 9.0, x1: minX + 18.0, h: 6.4 },
    { x0: minX + 18.0, x1: minX + 27.0, h: 7.4 },
    { x0: minX + 27.0, x1: frontX - 0.4, h: 5.9 },
  ];
  for (const s of northSegs) {
    const sw = s.x1 - s.x0;
    wb.placeBoxOn(sw, s.h, sideT, (s.x0 + s.x1) * 0.5, baseY, minZ + sideT * 0.5, mats.stuccoMedium, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'ruined-hotel-north-wall',
    });
  }

  // South side wall (facing alley / South street, dramatic jagged ruin profile)
  const southSegs: Array<{ x0: number; x1: number; h: number }> = [
    { x0: minX, x1: minX + 10.0, h: 9.2 },
    { x0: minX + 10.0, x1: minX + 20.0, h: 7.2 },
    { x0: minX + 20.0, x1: minX + 29.0, h: 8.4 },
    { x0: minX + 29.0, x1: frontX - 0.5, h: 9.8 },
  ];
  for (const s of southSegs) {
    const sw = s.x1 - s.x0;
    wb.placeBoxOn(sw, s.h, sideT, (s.x0 + s.x1) * 0.5, baseY, maxZ - sideT * 0.5, mats.stuccoHeavy, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'ruined-hotel-south-wall',
    });
  }

  // Rear West wall (x = minX) with jagged collapsed top
  const westSegs: Array<{ z0: number; z1: number; h: number }> = [
    { z0: minZ, z1: minZ + 11.0, h: 9.4 },
    { z0: minZ + 11.0, z1: minZ + 23.0, h: 11.2 },
    { z0: minZ + 23.0, z1: maxZ, h: 8.6 },
  ];
  for (const s of westSegs) {
    const sd = s.z1 - s.z0;
    wb.placeBoxOn(sideT, s.h, sd, minX + sideT * 0.5, baseY, (s.z0 + s.z1) * 0.5, mats.stuccoHeavy, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'ruined-hotel-west-wall',
    });
  }

  // --------------------------------------------------------------------------
  // 4. GUTTED INTERIOR: Secondary Ruined Arches, Broken Mezzanine, Collapsed Beams & Rubble
  //    (Visible right through the front arches & upper windows for rich parallax!)
  // --------------------------------------------------------------------------
  // Recessed interior ruined arcade wall at x = frontX - 11.5 (visible through front arches!)
  const innerWallX = frontX - 11.5;
  addArcadePier(wb, mats, innerWallX, baseY, 74.0, 1.3, 5.2, 0.7, mats.stuccoHeavy);
  addArcadePier(wb, mats, innerWallX, baseY, 80.5, 1.3, 5.2, 0.7, mats.stuccoHeavy);
  addArcadePier(wb, mats, innerWallX, baseY, 87.0, 1.3, 5.2, 0.7, mats.stuccoHeavy);
  addArchBay(wb, mats, innerWallX, baseY + 2.6, 77.25, 5.2, 2.6, 0.7, mats.stuccoHeavy, false);
  addArchBay(wb, mats, innerWallX, baseY + 2.6, 83.75, 5.2, 2.6, 0.7, mats.stuccoHeavy, false);
  // Broken jagged 2nd-floor interior wall fragment above the inner arcade
  wb.placeBoxOn(0.65, 3.2, 7.6, innerWallX, baseY + 5.2, 82.0, mats.stuccoHeavy, {
    cameraBlock: true,
  });

  // Partial collapsed 2nd-floor concrete mezzanine slab along the rear wall
  wb.addInteriorSlab(
    9.5,
    0.26,
    24.0,
    minX + 5.4,
    baseY + 5.4,
    (minZ + maxZ) * 0.5,
    mats.rubbleAsh
  );

  // Tangled diagonal charred roof rafters & fallen steel I-beams inside the gutted shell
  const beamSpecs: Array<{
    x: number;
    y: number;
    z: number;
    len: number;
    thick: number;
    rx: number;
    ry: number;
    rz: number;
    steel: boolean;
  }> = [
    // Fallen girders visible directly behind the 3 front arches
    { x: frontX - 4.2, y: baseY + 2.4, z: 75.2, len: 8.6, thick: 0.22, rx: 0.22, ry: 0.35, rz: -0.58, steel: true },
    { x: frontX - 5.1, y: baseY + 3.1, z: 81.2, len: 9.4, thick: 0.24, rx: -0.18, ry: -0.25, rz: 0.48, steel: true },
    { x: frontX - 4.6, y: baseY + 2.2, z: 87.6, len: 8.2, thick: 0.2, rx: 0.3, ry: 0.42, rz: -0.52, steel: false },
    // Upper charred roof trusses sagging behind the 2nd floor windows (visible against the sky!)
    { x: frontX - 3.6, y: baseY + 8.6, z: 76.5, len: 7.4, thick: 0.16, rx: 0.45, ry: 0.18, rz: -0.36, steel: true },
    { x: frontX - 4.0, y: baseY + 9.1, z: 83.8, len: 8.2, thick: 0.18, rx: -0.38, ry: -0.22, rz: 0.28, steel: false },
    { x: frontX - 3.2, y: baseY + 8.2, z: 88.8, len: 6.5, thick: 0.15, rx: 0.52, ry: 0.15, rz: -0.44, steel: true },
    // Deeper courtyard wreckage beams
    { x: frontX - 15.5, y: baseY + 2.8, z: 72.4, len: 10.2, thick: 0.24, rx: 0.15, ry: 0.65, rz: -0.45, steel: true },
    { x: frontX - 18.0, y: baseY + 3.4, z: 85.0, len: 11.0, thick: 0.26, rx: -0.24, ry: -0.4, rz: 0.42, steel: false },
    { x: frontX - 24.0, y: baseY + 4.8, z: 79.5, len: 10.5, thick: 0.22, rx: 0.32, ry: 0.28, rz: -0.35, steel: true },
    // Wreckage peeking over the 1-story North colonnade parapet (matching right side of photo)
    { x: frontX - 5.0, y: baseY + 4.5, z: 68.4, len: 7.2, thick: 0.18, rx: 0.4, ry: 0.35, rz: -0.55, steel: true },
    { x: frontX - 6.8, y: baseY + 3.6, z: 67.2, len: 6.4, thick: 0.2, rx: -0.25, ry: -0.45, rz: 0.48, steel: false },
  ];
  for (const b of beamSpecs) {
    const geo = new THREE.BoxGeometry(b.len, b.thick, b.thick * 1.15);
    wb.addStaticGeometry(geo, b.steel ? mats.burntSteel : mats.charredWood, b.x, b.y, b.z, {
      rotX: b.rx,
      rotY: b.ry,
      rotZ: b.rz,
      cameraBlock: true,
    });
  }

  // Rubble mounds & fallen masonry debris piles inside the gutted lobby/courtyard
  // (Placed so a walkable path still weaves through the arches into the ruins!)
  const rubbleMounds: Array<{ x: number; z: number; rx: number; h: number; rz: number }> = [
    { x: frontX - 6.2, z: 75.5, rx: 2.6, h: 1.45, rz: 2.8 },
    { x: frontX - 6.8, z: 87.2, rx: 2.8, h: 1.65, rz: 3.1 },
    { x: frontX - 16.5, z: 80.5, rx: 4.2, h: 2.15, rz: 4.6 },
    { x: frontX - 22.0, z: 71.0, rx: 3.6, h: 1.85, rz: 3.4 },
    { x: frontX - 24.5, z: 90.0, rx: 3.8, h: 1.95, rz: 3.8 },
  ];
  for (const m of rubbleMounds) {
    const moundGeo = new THREE.DodecahedronGeometry(1, 1);
    moundGeo.scale(m.rx, m.h * 0.75, m.rz);
    wb.addStaticGeometry(moundGeo, mats.rubbleDark, m.x, baseY + m.h * 0.32, m.z, {
      rotY: rand() * Math.PI,
      cameraBlock: true,
    });

    // Scattered jagged concrete chunks on & around each mound
    for (let c = 0; c < 6; c++) {
      const ang = rand() * Math.PI * 2;
      const dist = 0.5 + rand() * Math.min(m.rx, m.rz) * 0.9;
      const cw = 0.38 + rand() * 0.65;
      const ch = 0.22 + rand() * 0.42;
      const cd = 0.35 + rand() * 0.62;
      const cGeo = new THREE.BoxGeometry(cw, ch, cd);
      wb.addStaticGeometry(
        cGeo,
        c % 2 === 0 ? mats.rubbleAsh : mats.rubbleDark,
        m.x + Math.cos(ang) * dist,
        baseY + ch * 0.45 + rand() * m.h * 0.35,
        m.z + Math.sin(ang) * dist,
        {
          rotX: (rand() - 0.5) * 0.7,
          rotY: rand() * Math.PI,
          rotZ: (rand() - 0.5) * 0.7,
        }
      );
    }

    // Player & vehicle collider around the core of each tall rubble mound
    const box: AABB = {
      minX: m.x - m.rx * 0.72,
      maxX: m.x + m.rx * 0.72,
      minY: baseY,
      maxY: baseY + m.h,
      minZ: m.z - m.rz * 0.72,
      maxZ: m.z + m.rz * 0.72,
      tag: 'ruined-hotel-rubble',
    };
    wb.addCollider(box);
    wb.addVehicleCollider(box);
  }

  // Scattered low loose charred timber planks & fallen stucco blocks across the ash floor
  for (let i = 0; i < 18; i++) {
    const px = minX + 3.0 + rand() * (shellDepth - 6.0);
    const pz = minZ + 3.0 + rand() * (footprintD - 6.0);
    const plankLen = 1.2 + rand() * 2.4;
    const plankGeo = new THREE.BoxGeometry(plankLen, 0.09, 0.16 + rand() * 0.12);
    wb.addStaticGeometry(plankGeo, i % 3 === 0 ? mats.rubbleAsh : mats.charredWood, px, baseY + 0.09, pz, {
      rotY: rand() * Math.PI,
      castShadow: false,
    });
  }

  // --------------------------------------------------------------------------
  // 5. Singed Coastal Palm Tree at the South-East Corner (matching photo's left edge)
  // --------------------------------------------------------------------------
  addScorchedPalm(wb, mats, frontX + 1.4, baseY, maxZ + 0.4);

  // Flush all batched static ruined-hotel geometry into minimal draw-calls
  wb.flush();

  // --------------------------------------------------------------------------
  // 6. Subtle Smoldering Embers deep inside 2 rubble piles (zero lights, tiny bloom accents)
  // --------------------------------------------------------------------------
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff4d12,
    emissive: 0xff3b08,
    emissiveIntensity: 1.25,
    roughness: 0.7,
  });
  const emberSpots: Array<[number, number, number]> = [
    [frontX - 6.0, baseY + 0.65, 75.8],
    [frontX - 6.5, baseY + 0.75, 87.0],
    [frontX - 15.8, baseY + 0.95, 80.8],
  ];
  for (const [ex, ey, ez] of emberSpots) {
    const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), emberMat);
    ember.position.set(ex, ey, ez);
    ember.scale.set(1.3, 0.45, 1.1);
    wb.group.add(ember);
  }

  return {
    update(elapsed: number): void {
      // Gentle slow smoldering ember pulse
      emberMat.emissiveIntensity = 1.1 + Math.sin(elapsed * 2.4) * 0.22 + Math.cos(elapsed * 5.1) * 0.08;
    },
  };
}
