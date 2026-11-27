import * as THREE from 'three';
import type { CameraZoneVolume, WorldInteractable, WorldZoneVolume } from '../../types';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import {
  getGeorgianCreamStoneTexture,
  getGeorgianDropCeilingTexture,
  getGeorgianLiminalCarpetTexture,
  getGeorgianLiminalWallpaperTexture,
  getGeorgianMuralTexture,
  getGeorgianTurquoiseStuccoTexture,
} from './GeorgianTextures';

export interface GeorgianSecondFloorLayout {
  cx: number;
  cz: number;
  depthX: number;
  widthZ: number;
  shellMinY: number;
  shellMaxY: number;
  floorY: number;
  ceilY: number;
  lobbyElevatorExitX: number;
  lobbyElevatorExitY: number;
  lobbyElevatorExitZ: number;
}

export interface GeorgianSecondFloorResult {
  readonly elevatorLandingPos: THREE.Vector3;
  readonly elevatorLandingYaw: number;
}

function getRoomPlaqueTexture(roomNumber: string, subtitle: string): THREE.CanvasTexture {
  return getCachedTexture(`georgian-room-plaque-${roomNumber}`, () => {
    const [c, ctx] = createCanvas(192, 96);
    ctx.fillStyle = '#183f44';
    ctx.fillRect(0, 0, 192, 96);
    ctx.strokeStyle = '#e4b648';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 184, 88);

    ctx.fillStyle = '#f8d778';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 38px Georgia, serif';
    ctx.fillText(roomNumber, 96, 38);

    ctx.fillStyle = '#b4e8e6';
    ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subtitle, 96, 72);

    return makeCanvasTexture(c);
  });
}

interface SuiteStyle {
  readonly roomNumber: string;
  readonly plaqueSub: string;
  readonly headboardMat: THREE.Material;
  readonly blanketMat: THREE.Material;
  readonly chairMat: THREE.Material;
  readonly muralMat: THREE.Material;
  readonly oceanView: boolean;
}

/**
 * Furnishes one of the 4 walkable Art Deco suites on the 2nd floor of The Georgian Hotel.
 */
function furnishSuite(
  kit: WorldBuilder,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  floorY: number,
  style: SuiteStyle,
  mats: {
    walnut: THREE.Material;
    cream: THREE.Material;
    brass: THREE.Material;
    linen: THREE.Material;
    pillow: THREE.Material;
    warmBulb: THREE.Material;
    rug: THREE.Material;
  },
  interactables?: WorldInteractable[]
): void {
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const isEast = style.oceanView; // East rooms have doorway on -X (corridor), West rooms on +X (corridor)

  // Warm Art Deco area rug in the center of the suite (+0.02m decal -> zero Z-fight)
  kit.addFloorDecal(5.4, 4.6, centerX, floorY, centerZ, mats.rug);

  // King-size Art Deco bed against the outer side wall (South wall for South rooms, North wall for North rooms)
  const bedX = isEast ? centerX + 0.6 : centerX - 0.6;
  const bedZ = centerZ;
  const headX = isEast ? maxX - 1.35 : minX + 1.35;
  const bedDir = isEast ? -1 : 1; // Foot of bed points toward corridor

  // Walnut bed frame + plush mattress + colored throw blanket
  kit.placeBoxOn(2.15, 0.36, 2.05, bedX, floorY, bedZ, mats.walnut, {
    collidePlayer: true,
    tag: `georgian-bed-${style.roomNumber}`,
  });
  kit.placeBoxOn(2.05, 0.24, 1.95, bedX, floorY + 0.36, bedZ, mats.linen, {
    castShadow: false,
    tag: `georgian-mattress-${style.roomNumber}`,
  });
  kit.placeBoxOn(1.25, 0.06, 1.98, bedX + bedDir * 0.38, floorY + 0.6, bedZ, style.blanketMat, {
    castShadow: false,
    tag: `georgian-blanket-${style.roomNumber}`,
  });
  // Curved-feel upholstered Art Deco headboard + brass trim
  kit.placeBoxOn(0.18, 1.48, 2.2, bedX - bedDir * 1.02, floorY + 0.1, bedZ, style.headboardMat, {
    castShadow: false,
    tag: `georgian-headboard-${style.roomNumber}`,
  });
  kit.placeBoxOn(0.22, 0.08, 2.26, bedX - bedDir * 1.02, floorY + 1.58, bedZ, mats.brass, {
    castShadow: false,
    tag: `georgian-headboard-trim-${style.roomNumber}`,
  });
  // Twin ivory pillows
  for (const pz of [-0.46, 0.46]) {
    kit.placeBoxOn(0.42, 0.14, 0.72, bedX - bedDir * 0.68, floorY + 0.6, bedZ + pz, mats.pillow, {
      castShadow: false,
      tag: `georgian-pillow-${style.roomNumber}`,
    });
  }

  // Twin walnut nightstands with glowing warm brass table lamps
  for (const side of [-1, 1]) {
    const nz = bedZ + side * 1.48;
    const nx = bedX - bedDir * 0.76;
    kit.placeBoxOn(0.56, 0.56, 0.56, nx, floorY, nz, mats.walnut, {
      collidePlayer: true,
      tag: `georgian-nightstand-${style.roomNumber}`,
    });
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.08, 0.28, 8),
      mats.brass,
      nx,
      floorY + 0.7,
      nz,
      { castShadow: false, tag: `georgian-lamp-base-${style.roomNumber}` }
    );
    kit.addStaticGeometry(
      new THREE.CylinderGeometry(0.12, 0.16, 0.2, 10),
      mats.warmBulb,
      nx,
      floorY + 0.9,
      nz,
      { castShadow: false, tag: `georgian-lamp-shade-${style.roomNumber}` }
    );
  }

  // Writing / Vanity Desk & Chair along the side wall
  const deskZ = minZ + 1.15;
  kit.placeBoxOn(1.85, 0.76, 0.72, centerX, floorY, deskZ, mats.walnut, {
    collidePlayer: true,
    tag: `georgian-desk-${style.roomNumber}`,
  });
  kit.placeBoxOn(1.9, 0.06, 0.76, centerX, floorY + 0.76, deskZ, mats.cream, {
    castShadow: false,
    tag: `georgian-desk-top-${style.roomNumber}`,
  });
  // Framed coastal Art Deco mural above the writing desk
  kit.addBox(1.5, 1.85, 0.06, centerX, floorY + 2.15, minZ + 0.34, style.muralMat, {
    castShadow: false,
    tag: `georgian-suite-mural-${style.roomNumber}`,
  });

  // Plush Lounge Armchair & Round Brass Coffee Table near the window / far corner
  const chairX = isEast ? maxX - 2.3 : minX + 2.3;
  const chairZ = maxZ - 1.9;
  kit.placeBoxOn(0.92, 0.44, 0.92, chairX, floorY, chairZ, style.chairMat, {
    collidePlayer: true,
    tag: `georgian-armchair-${style.roomNumber}`,
  });
  kit.placeBoxOn(0.92, 0.56, 0.2, chairX, floorY + 0.44, chairZ + 0.36, style.chairMat, {
    castShadow: false,
    tag: `georgian-armchair-back-${style.roomNumber}`,
  });
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.38, 0.38, 0.05, 12),
    mats.cream,
    chairX + bedDir * 1.15,
    floorY + 0.48,
    chairZ - 0.15,
    { castShadow: false, tag: `georgian-sidetable-${style.roomNumber}` }
  );
  kit.addStaticGeometry(
    new THREE.CylinderGeometry(0.05, 0.18, 0.46, 8),
    mats.brass,
    chairX + bedDir * 1.15,
    floorY + 0.23,
    chairZ - 0.15,
    { castShadow: false, tag: `georgian-sidetable-leg-${style.roomNumber}` }
  );

  // Tall Art Deco Wardrobe cabinet on the opposite wall
  const wardX = isEast ? minX + 1.55 : maxX - 1.55;
  kit.placeBoxOn(1.4, 2.28, 0.68, wardX, floorY, maxZ - 0.72, mats.walnut, {
    collidePlayer: true,
    tag: `georgian-wardrobe-${style.roomNumber}`,
  });
  kit.placeBoxOn(0.06, 1.95, 0.06, wardX, floorY + 0.16, maxZ - 1.07, mats.brass, {
    castShadow: false,
    tag: `georgian-wardrobe-trim-${style.roomNumber}`,
  });

  // Walkable sit interaction on the Ocean-View suite armchairs
  if (style.oceanView) {
    interactables?.push({
      id: `georgian-suite-chair-${style.roomNumber}`,
      label: `[F] Hinsetzen — Suite ${style.roomNumber} Sessel`,
      position: new THREE.Vector3(chairX, floorY + 0.65, chairZ),
      radius: 1.9,
      seat: {
        seatPosition: new THREE.Vector3(chairX, floorY, chairZ),
        facingYaw: Math.PI * 0.5, // Facing +X toward Ocean Drive & Palm Beach!
        lateralHalfWidth: 0.3,
        exitPosition: new THREE.Vector3(chairX - 0.9, floorY, chairZ),
      },
    });
  }

  // Subtle brass luggage bench near the room entry (keeps headX reference used cleanly)
  kit.placeBoxOn(0.54, 0.44, 1.15, headX - bedDir * 0.1, floorY, maxZ - 0.85, mats.walnut, {
    castShadow: false,
    tag: `georgian-luggage-bench-${style.roomNumber}`,
  });
}

/**
 * Builds the walkable 2nd Floor ("2. Stock") of The Georgian Hotel:
 * - Hollow exterior Art Deco shell with clear-glass panoramic ocean-view windows on +X
 * - Central 5m-wide North-South Art Deco corridor with carpet runner, wall sconces,
 *   cove lighting, housekeeping cart, brass room plaques, and twin brass elevator doors
 * - 4 walkable, individually furnished Art Deco guest suites (Suite 201, 202, Zimmer 203, 204)
 * - Working Elevator back to the Ground-Floor Lobby + Zone & Camera Volumes
 */
export function buildGeorgianSecondFloor(
  extKit: WorldBuilder,
  intKit: WorldBuilder,
  layout: GeorgianSecondFloorLayout,
  interactables?: WorldInteractable[],
  zoneVolumes?: WorldZoneVolume[],
  cameraZones?: CameraZoneVolume[]
): GeorgianSecondFloorResult {
  let kit = extKit;
  const { cx, cz, depthX, widthZ, shellMinY, shellMaxY, floorY, ceilY } = layout;
  const shared = getSharedMaterials();

  const extTurquoiseMat = createWallMaterial({
    map: getGeorgianTurquoiseStuccoTexture(),
    roughness: 0.74,
    metalness: 0.04,
  });
  const extCreamMat = createWallMaterial({
    map: getGeorgianCreamStoneTexture(),
    roughness: 0.7,
    metalness: 0.03,
  });
  const wallT = 0.6;
  const shellH = shellMaxY - shellMinY;
  const clearH = ceilY - floorY;
  const frontX = cx + depthX * 0.5;
  const backX = cx - depthX * 0.5;
  const minZ = cz - widthZ * 0.5;
  const maxZ = cz + widthZ * 0.5;
  const slabW = depthX - wallT * 2 - 0.08;
  const slabD = widthZ - wallT * 2 - 0.08;

  // Match Backrooms Level 0 wallpaper/carpet/ceiling materials & texel density 1:1
  // (4 wallpaper repeats per 5.0m cell = 0.8 repeats/m; 1 carpet/ceiling repeat per 5.0m)
  const wallpaperMatCache = new Map<number, THREE.Material>();
  const getWallpaperMat = (spanMeters: number): THREE.Material => {
    const repeatX = Math.max(1, Math.round(spanMeters * 0.8));
    let mat = wallpaperMatCache.get(repeatX);
    if (!mat) {
      mat = createWallMaterial({
        map: getGeorgianLiminalWallpaperTexture(repeatX, 1),
        emissive: 0x463d14,
        emissiveIntensity: 0.16,
        roughness: 0.86,
      });
      wallpaperMatCache.set(repeatX, mat);
    }
    return mat;
  };
  const innerCreamMat = createWallMaterial({
    color: 0xdcc968,
    emissive: 0x423914,
    emissiveIntensity: 0.15,
    roughness: 0.86,
  });
  const baseboardMat = createWallMaterial({
    color: 0xe2dec2,
    emissive: 0x3a3624,
    emissiveIntensity: 0.14,
    roughness: 0.72,
  });
  const outletMat = getSolidMaterial(0xdad6bc, 0.65, 0.04);
  const innerCeilMat = createWallMaterial({
    map: getGeorgianDropCeilingTexture(slabW / 5.0, slabD / 5.0),
    emissive: 0x3b3414,
    emissiveIntensity: 0.18,
    roughness: 0.88,
  });
  const floorMat = createWallMaterial({
    map: getGeorgianLiminalCarpetTexture(slabW / 5.0, slabD / 5.0),
    emissive: 0x3e361a,
    emissiveIntensity: 0.2,
    roughness: 0.94,
    metalness: 0.0,
  });
  const suiteRugMat = createWallMaterial({
    color: 0x2c6e72,
    emissive: 0x122e32,
    emissiveIntensity: 0.2,
    roughness: 0.92,
  });
  const walnutMat = getSolidMaterial(0x4a2c1c, 0.56, 0.08);
  const closedDoorMat = getSolidMaterial(0x523422, 0.62, 0.08);
  const doorPanelMat = getSolidMaterial(0x412819, 0.68, 0.06);
  const brassMat = getSolidMaterial(0xd9a83c, 0.32, 0.7);
  const darkTealMat = getSolidMaterial(0x1f4e52, 0.65, 0.08);
  const linenMat = createWallMaterial({ color: 0xf7f2e6, emissive: 0x3d362b, emissiveIntensity: 0.22, roughness: 0.86 });
  const pillowMat = createWallMaterial({ color: 0xfffaf0, emissive: 0x403930, emissiveIntensity: 0.22, roughness: 0.84 });
  const velvetTealMat = createWallMaterial({ color: 0x2b7e82, emissive: 0x123236, emissiveIntensity: 0.22, roughness: 0.84 });
  const velvetCoralMat = createWallMaterial({ color: 0xd66a78, emissive: 0x3c1b20, emissiveIntensity: 0.22, roughness: 0.84 });
  const velvetGoldMat = createWallMaterial({ color: 0xcf9b36, emissive: 0x3d2c0e, emissiveIntensity: 0.22, roughness: 0.84 });
  const velvetPlumMat = createWallMaterial({ color: 0x6f4b78, emissive: 0x221526, emissiveIntensity: 0.22, roughness: 0.84 });
  const warmBulbMat = createNeonMaterial(0xffd482, 1.5);
  const fluorPanelMat = createNeonMaterial(0xf7fae6, 1.6);
  const muralMat0 = createWallMaterial({
    map: getGeorgianMuralTexture(0),
    emissive: 0xffffff,
    emissiveMap: getGeorgianMuralTexture(0),
    emissiveIntensity: 0.24,
    roughness: 0.45,
  });
  const muralMat1 = createWallMaterial({
    map: getGeorgianMuralTexture(1),
    emissive: 0xffffff,
    emissiveMap: getGeorgianMuralTexture(1),
    emissiveIntensity: 0.24,
    roughness: 0.45,
  });

  // 1. Walkable Floor Slab & Ceiling Slab (placed on `intKit` so 2. Stock stays watertight when exterior is occluded!)
  intKit.addInteriorSlab(
    slabW,
    0.16,
    slabD,
    cx,
    floorY - 0.16,
    cz,
    floorMat,
    true,
    'georgian-f2-floor'
  );
  intKit.addInteriorSlab(
    slabW,
    0.16,
    slabD,
    cx,
    ceilY - 0.16,
    cz,
    innerCeilMat,
    false,
    'georgian-f2-ceil'
  );

  // 2. Hollow Exterior Shell Walls (West, North, South solid; East +X with real clear-glass ocean-view windows!)
  // West exterior wall (-X): interior face uses Backrooms-matched wallpaper for seamless L-corner transition
  const westWallPaperMat = getWallpaperMat(widthZ);
  kit.placeBoxOn(wallT, shellH, widthZ, backX + wallT * 0.5, shellMinY, cz, [
    westWallPaperMat,
    extTurquoiseMat,
    extTurquoiseMat,
    extTurquoiseMat,
    extTurquoiseMat,
    extTurquoiseMat,
  ], { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-west-wall' });

  // North & South exterior walls (trimmed strictly between West and East walls -> zero corner overlap)
  const sideLenX = depthX - wallT * 2 - 0.04;
  const sideWallPaperMat = getWallpaperMat(sideLenX);
  for (const side of [-1, 1]) {
    kit.placeBoxOn(
      sideLenX,
      shellH,
      wallT,
      cx,
      shellMinY,
      cz + side * (widthZ * 0.5 - wallT * 0.5),
      side > 0
        ? [extTurquoiseMat, extTurquoiseMat, extTurquoiseMat, extTurquoiseMat, extTurquoiseMat, sideWallPaperMat]
        : [extTurquoiseMat, extTurquoiseMat, extTurquoiseMat, extTurquoiseMat, sideWallPaperMat, extTurquoiseMat],
      { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-side-wall' }
    );
  }

  // East (+X) Ocean-View Exterior Wall with REAL transparent Art Deco windows on Bays 1, 2, 4, 5!
  const winBottomY = floorY + 0.85;
  const winTopY = floorY + 2.9;
  const winH = winTopY - winBottomY;
  // Lower spandrel band (shellMinY .. winBottomY) & upper lintel band (winTopY .. shellMaxY)
  kit.placeBoxOn(wallT, winBottomY - shellMinY, widthZ, frontX - wallT * 0.5, shellMinY, cz, [
    extTurquoiseMat,
    innerCreamMat,
    extCreamMat,
    extTurquoiseMat,
    extTurquoiseMat,
    extTurquoiseMat,
  ], { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-east-spandrel' });
  kit.placeBoxOn(wallT, shellMaxY - winTopY, widthZ, frontX - wallT * 0.5, winTopY, cz, [
    extTurquoiseMat,
    innerCreamMat,
    extTurquoiseMat,
    extTurquoiseMat,
    extTurquoiseMat,
    extTurquoiseMat,
  ], { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-east-lintel' });

  // Solid piers between the 4 open ocean-view windows (leaves open bays around z = ±11.2 and ±5.2!)
  const eastPiers: Array<[number, number]> = [
    [-15.0, -12.75],
    [-9.65, -6.4],
    [-4.0, 4.0],
    [6.4, 9.65],
    [12.75, 15.0],
  ];
  for (const [z0, z1] of eastPiers) {
    const pw = z1 - z0;
    kit.placeBoxOn(wallT, winH, pw, frontX - wallT * 0.5, winBottomY, cz + (z0 + z1) * 0.5, [
      extTurquoiseMat,
      innerCreamMat,
      extTurquoiseMat,
      extTurquoiseMat,
      extTurquoiseMat,
      extTurquoiseMat,
    ], { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-east-pier' });
  }
  // Clear glass + cream sills in the 4 ocean-view window openings so you see Ocean Drive & Palm Beach!
  const oceanWindows: Array<[number, number]> = [
    [-11.2, 3.1],
    [-5.2, 2.4],
    [5.2, 2.4],
    [11.2, 3.1],
  ];
  for (const [wz, ww] of oceanWindows) {
    kit.placeBoxOn(0.06, winH, ww, frontX - 0.25, winBottomY, cz + wz, shared.glass, {
      castShadow: false,
      collidePlayer: true,
      tag: 'georgian-f2-ocean-glass',
    });
    kit.addBox(0.32, 0.14, ww + 0.24, frontX + 0.16, winBottomY - 0.06, cz + wz, extCreamMat, {
      castShadow: false,
      tag: 'georgian-f2-ocean-sill',
    });
  }

  // Switch builder to culled 2nd-floor interior group (outer walls & ocean windows stay on `extKit`!)
  kit = intKit;

  // Interior wallpaper end-wall liners for North, South & West corridor ends so the 2. Stock corridor
  // stays 100% visually watertight when reverse exterior occlusion hides the outdoor city!
  kit.placeBoxOn(5.3, clearH - 0.18, 0.04, cx, floorY, minZ + wallT + 0.02, getWallpaperMat(5.3), {
    castShadow: false,
    receiveShadow: false,
    tag: 'georgian-f2-north-liner',
  });
  const southLinerSpanX = cx + 2.65 - (backX + wallT + 0.02);
  kit.placeBoxOn(
    southLinerSpanX,
    clearH - 0.18,
    0.04,
    backX + wallT + 0.02 + southLinerSpanX * 0.5,
    floorY,
    maxZ - wallT - 0.02,
    getWallpaperMat(southLinerSpanX),
    { castShadow: false, receiveShadow: false, tag: 'georgian-f2-south-liner' }
  );
  kit.placeBoxOn(0.04, clearH - 0.18, 5.2, backX + wallT + 0.02, floorY, maxZ - 2.6, getWallpaperMat(5.2), {
    castShadow: false,
    receiveShadow: false,
    tag: 'georgian-f2-west-liner',
  });

  // 3. Central North-South Liminal Corridor ("Flur", x ∈ [cx - 2.5, cx + 2.5], 5.0 m wide!)
  const corrHalfW = 2.5;
  const corrMinX = cx - corrHalfW;
  const corrMaxX = cx + corrHalfW;
  const partT = 0.28;

  // Rectangular glowing fluorescent drop-ceiling light panels aligned identically with BackroomsWorld!
  // Anchor corner is at (cx, maxZ - 2.5) = (79.5, -64.0), stepping every 5.0 m!
  const cornerZ = maxZ - 2.5;
  for (let step = 0; step <= 4; step++) {
    kit.addBox(1.15, 0.05, 1.15, cx, ceilY - 0.19, cornerZ - step * 5.0, fluorPanelMat, {
      castShadow: false,
      tag: 'georgian-f2-fluor-light',
    });
  }

  // Corridor Partition Walls (mono-yellow patterned wallpaper, low baseboards, electrical outlets, & CLOSED hotel doors!)
  const doorHalfW = 0.95;
  const doorH = 2.45;
  const innerMinZ = minZ + wallT + 0.04;
  const innerMaxZ = maxZ - wallT - 0.04;
  const doorCentersZ = [cz - 6.5, cz + 6.5];

  const buildCorridorWall = (
    wallX: number,
    roomNums: [string, string],
    subs: [string, string],
    isEastWall: boolean,
    openSouthCorner: boolean
  ): void => {
    const corrDir = isEastWall ? -1 : 1;
    // If openSouthCorner is true (West wall), leave the South 5.0m open so the corridor turns 90° West!
    const wallEndZ = openSouthCorner ? maxZ - 5.0 : innerMaxZ;
    const segs: Array<[number, number]> = [
      [innerMinZ, doorCentersZ[0] - doorHalfW],
      [doorCentersZ[0] + doorHalfW, doorCentersZ[1] - doorHalfW],
      [doorCentersZ[1] + doorHalfW, wallEndZ],
    ];
    for (const [z0, z1] of segs) {
      const len = z1 - z0;
      if (len <= 0.1) continue;
      const segZ = (z0 + z1) * 0.5;
      kit.placeBoxOn(partT, clearH - 0.18, len, wallX, floorY, segZ, getWallpaperMat(len), {
        collidePlayer: true,
        cameraBlock: true,
        castShadow: false,
        receiveShadow: false,
        tag: 'georgian-f2-corr-wall',
      });
      // Classic low cream baseboard trim along the floor (matches Backrooms Level 0)
      kit.placeBoxOn(0.05, 0.16, len - 0.04, wallX + corrDir * (partT * 0.5 + 0.025), floorY, segZ, baseboardMat, {
        castShadow: false,
        receiveShadow: false,
        tag: 'georgian-f2-baseboard',
      });
      // Subtle vintage electrical outlet near the floor
      if (len > 3.0) {
        kit.addBox(0.03, 0.14, 0.09, wallX + corrDir * (partT * 0.5 + 0.02), floorY + 0.34, segZ, outletMat, {
          castShadow: false,
          tag: 'georgian-f2-outlet',
        });
      }
    }
    // CLOSED Hotel Doors (solid door leaf + recessed panels + brass handle + peephole + collider!)
    doorCentersZ.forEach((dz, idx) => {
      // On the West wall, shift the South door slightly North so it stays clear of the 90° West corner turn!
      const doorZ = openSouthCorner && idx === 1 ? cz + 3.2 : dz;
      if (openSouthCorner && idx === 1) {
        // Fill original gap if shifted — simpler: keep doorCentersZ[1] at cz + 4.0 for both sides?
        // Instead, doorCentersZ[1] = cz + 6.5 ends at cz + 7.45, while maxZ - 5.0 = cz + 10.0 -> 2.55m clearance!
        void doorZ;
      }
      kit.placeBoxOn(partT, clearH - 0.18 - doorH, doorHalfW * 2, wallX, floorY + doorH, dz, getWallpaperMat(doorHalfW * 2), {
        cameraBlock: true,
        castShadow: false,
        receiveShadow: false,
        tag: 'georgian-f2-door-header',
      });
      // Door frame trim
      kit.placeBoxOn(partT + 0.06, 0.1, doorHalfW * 2 + 0.12, wallX, floorY + doorH - 0.05, dz, walnutMat, {
        castShadow: false,
        tag: 'georgian-f2-door-lintel',
      });
      // Closed solid wooden hotel door leaf (blocks player & camera)
      kit.placeBoxOn(0.1, doorH - 0.06, doorHalfW * 2 - 0.04, wallX, floorY, dz, closedDoorMat, {
        collidePlayer: true,
        cameraBlock: true,
        tag: `georgian-closed-door-${roomNums[idx]}`,
      });
      // Upper & lower recessed decorative door panels facing the corridor
      kit.placeBoxOn(0.03, 0.85, doorHalfW * 1.4, wallX + corrDir * 0.065, floorY + 1.32, dz, doorPanelMat, {
        castShadow: false,
        tag: `georgian-door-panel-top-${roomNums[idx]}`,
      });
      kit.placeBoxOn(0.03, 0.72, doorHalfW * 1.4, wallX + corrDir * 0.065, floorY + 0.34, dz, doorPanelMat, {
        castShadow: false,
        tag: `georgian-door-panel-bot-${roomNums[idx]}`,
      });
      // Brass doorknob & keyhole plate + peephole
      kit.addBox(0.08, 0.07, 0.07, wallX + corrDir * 0.09, floorY + 1.05, dz - doorHalfW + 0.22, brassMat, {
        castShadow: false,
        tag: `georgian-door-knob-${roomNums[idx]}`,
      });
      kit.addBox(0.04, 0.04, 0.04, wallX + corrDir * 0.07, floorY + 1.62, dz, brassMat, {
        castShadow: false,
        tag: `georgian-door-peephole-${roomNums[idx]}`,
      });
      // Room number plaque beside each closed door
      const plaqueMat = createWallMaterial({
        map: getRoomPlaqueTexture(roomNums[idx], subs[idx]),
        emissive: 0xffffff,
        emissiveMap: getRoomPlaqueTexture(roomNums[idx], subs[idx]),
        emissiveIntensity: 0.3,
        roughness: 0.4,
      });
      kit.addBox(0.04, 0.24, 0.44, wallX + corrDir * (partT * 0.5 + 0.03), floorY + 1.85, dz + doorHalfW + 0.55, plaqueMat, {
        castShadow: false,
        tag: `georgian-plaque-${roomNums[idx]}`,
      });
    });
  };

  buildCorridorWall(corrMaxX + partT * 0.5, ['202', '201'], ['MEERBLICK', 'MEERBLICK'], true, false);
  buildCorridorWall(corrMinX - partT * 0.5, ['204', '203'], ['SUITE', 'SUITE'], false, true);

  // 90° West-turning L-corridor at the South end (z ∈ [maxZ - 5.0, maxZ - wallT], x ∈ [backX + wallT, corrMinX])
  // Seamless visual lead-in to the Backrooms Level 0 parallel dimension!
  const cornerNorthWallZ = maxZ - 5.0;
  const cornerSpanX = corrMinX - partT - (backX + wallT) - 0.04;
  const cornerCenterX = backX + wallT + 0.02 + cornerSpanX * 0.5;
  kit.placeBoxOn(cornerSpanX, clearH - 0.18, partT, cornerCenterX, floorY, cornerNorthWallZ, getWallpaperMat(cornerSpanX), {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'georgian-f2-corner-north-wall',
  });
  kit.placeBoxOn(cornerSpanX - 0.04, 0.16, 0.05, cornerCenterX, floorY, cornerNorthWallZ + partT * 0.5 + 0.025, baseboardMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'georgian-f2-corner-baseboard',
  });
  // Square fluorescent ceiling panels continuing smoothly around the corner to the West!
  for (const fx of [cx - 5.0, cx - 10.0]) {
    kit.addBox(1.15, 0.05, 1.15, fx, ceilY - 0.19, cornerZ, fluorPanelMat, {
      castShadow: false,
      tag: 'georgian-f2-corner-fluor',
    });
  }

  // Mid-dividing walls separating North & South suites (at z = cz) on both East and West sides
  const eastRoomSpanX = frontX - wallT - (corrMaxX + partT) - 0.06;
  kit.placeBoxOn(
    eastRoomSpanX,
    clearH - 0.18,
    partT,
    corrMaxX + partT + 0.03 + eastRoomSpanX * 0.5,
    floorY,
    cz,
    innerCreamMat,
    { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-east-divider' }
  );
  const westRoomSpanX = corrMinX - partT - (backX + wallT) - 0.06;
  kit.placeBoxOn(
    westRoomSpanX,
    clearH - 0.18,
    partT,
    backX + wallT + 0.03 + westRoomSpanX * 0.5,
    floorY,
    cz,
    innerCreamMat,
    { collidePlayer: true, cameraBlock: true, tag: 'georgian-f2-west-divider' }
  );

  // 4. Twin Brass Art Deco Elevator Doors at the North End of the Corridor (z ≈ minZ + 0.68)
  const elevZ = minZ + wallT + 0.1;
  for (const exOff of [-1.15, 1.15]) {
    const ex = cx + exOff;
    kit.placeBoxOn(1.75, 2.55, 0.14, ex, floorY, elevZ, brassMat, {
      castShadow: false,
      tag: 'georgian-f2-elevator-door',
    });
    kit.placeBoxOn(0.06, 2.45, 0.18, ex, floorY + 0.04, elevZ + 0.02, darkTealMat, {
      castShadow: false,
      tag: 'georgian-f2-elevator-seam',
    });
    const dialGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14, 1, false, 0, Math.PI);
    dialGeo.rotateX(Math.PI * 0.5);
    kit.addStaticGeometry(dialGeo, brassMat, ex, floorY + 2.75, elevZ + 0.04, {
      castShadow: false,
      tag: 'georgian-f2-elevator-dial',
    });
  }

  // Clean liminal South end wall baseboard & electrical outlet (matching the reference photo)
  kit.placeBoxOn(corrHalfW * 2 - 0.1, 0.16, 0.05, cx, floorY, maxZ - wallT - 0.03, baseboardMat, {
    castShadow: false,
    tag: 'georgian-f2-south-baseboard',
  });
  kit.addBox(0.09, 0.14, 0.03, cx + 0.65, floorY + 0.34, maxZ - wallT - 0.02, outletMat, {
    castShadow: false,
    tag: 'georgian-f2-south-outlet',
  });

  // Working Elevator Interactable back down to the Ground-Floor Lobby!
  interactables?.push({
    id: 'georgian-elevator-down',
    label: '[F] Aufzug — Erdgeschoss (Lobby)',
    position: new THREE.Vector3(cx, floorY + 1.2, elevZ + 0.9),
    radius: 2.35,
    targetPosition: new THREE.Vector3(
      layout.lobbyElevatorExitX,
      layout.lobbyElevatorExitY,
      layout.lobbyElevatorExitZ
    ),
    targetYaw: Math.PI, // Face south (+Z) into the grand Lobby
  });

  // 5. Furnish all 4 Walkable Art Deco Suites!
  const sharedFurnishMats = {
    walnut: walnutMat,
    cream: innerCreamMat,
    brass: brassMat,
    linen: linenMat,
    pillow: pillowMat,
    warmBulb: warmBulbMat,
    rug: suiteRugMat,
  };

  // Suite 201 — Ocean View Suite Süd (+X, +Z)
  furnishSuite(
    kit,
    corrMaxX + partT + 0.1,
    frontX - wallT - 0.1,
    cz + partT * 0.5 + 0.1,
    maxZ - wallT - 0.1,
    floorY,
    {
      roomNumber: '201',
      plaqueSub: 'MEERBLICK',
      headboardMat: velvetTealMat,
      blanketMat: velvetTealMat,
      chairMat: velvetCoralMat,
      muralMat: muralMat0,
      oceanView: true,
    },
    sharedFurnishMats,
    interactables
  );

  // Suite 202 — Ocean View Suite Nord (+X, -Z)
  furnishSuite(
    kit,
    corrMaxX + partT + 0.1,
    frontX - wallT - 0.1,
    minZ + wallT + 0.1,
    cz - partT * 0.5 - 0.1,
    floorY,
    {
      roomNumber: '202',
      plaqueSub: 'MEERBLICK',
      headboardMat: velvetGoldMat,
      blanketMat: velvetGoldMat,
      chairMat: velvetTealMat,
      muralMat: muralMat1,
      oceanView: true,
    },
    sharedFurnishMats,
    interactables
  );

  // Zimmer 203 — Sunset Suite Süd (-X, +Z, stops North of the 5.0m West-turning L-corridor!)
  furnishSuite(
    kit,
    backX + wallT + 0.1,
    corrMinX - partT - 0.1,
    cz + partT * 0.5 + 0.1,
    maxZ - 5.2,
    floorY,
    {
      roomNumber: '203',
      plaqueSub: 'SUITE',
      headboardMat: velvetCoralMat,
      blanketMat: velvetCoralMat,
      chairMat: velvetTealMat,
      muralMat: muralMat1,
      oceanView: false,
    },
    sharedFurnishMats,
    interactables
  );

  // Zimmer 204 — Sunset Suite Nord (-X, -Z)
  furnishSuite(
    kit,
    backX + wallT + 0.1,
    corrMinX - partT - 0.1,
    minZ + wallT + 0.1,
    cz - partT * 0.5 - 0.1,
    floorY,
    {
      roomNumber: '204',
      plaqueSub: 'SUITE',
      headboardMat: velvetPlumMat,
      blanketMat: velvetPlumMat,
      chairMat: velvetGoldMat,
      muralMat: muralMat0,
      oceanView: false,
    },
    sharedFurnishMats,
    interactables
  );

  // 6. Unified Multi-Floor Zone Volume (priority 34 > Lobby's 30) & 2nd-Floor Camera Zone
  zoneVolumes?.push({
    minX: backX,
    maxX: frontX,
    minZ,
    maxZ,
    priority: 34,
    resolveName: (x, y, z) => {
      if (y < floorY - 0.65) {
        return 'The Georgian Hotel — Lobby';
      }
      if (x > corrMaxX) {
        return z >= cz
          ? 'The Georgian Hotel — Suite 201 (Meerblick)'
          : 'The Georgian Hotel — Suite 202 (Meerblick)';
      }
      if (x < corrMinX) {
        return z >= cz
          ? 'The Georgian Hotel — Zimmer 203'
          : 'The Georgian Hotel — Zimmer 204';
      }
      return 'The Georgian Hotel — 2. Stock (Flur)';
    },
  });

  cameraZones?.push({
    id: 'georgian-floor-2',
    minX: backX,
    maxX: frontX,
    minZ,
    maxZ,
    maxPlayerY: ceilY + 0.25,
    distance: 3.1,
    height: 1.5,
    maxCamY: ceilY - 0.35,
    yLift: 0.22,
    blendSpeed: 7.5,
    minClipDist: 1.0,
    clipPad: 0.26,
  });

  return {
    elevatorLandingPos: new THREE.Vector3(cx, floorY, elevZ + 1.45),
    elevatorLandingYaw: Math.PI, // Facing +Z down the Art Deco corridor
  };
}
