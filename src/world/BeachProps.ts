import * as THREE from 'three';
import type { AABB, GrabbableProp } from '../types';
import {
  BEACH_START_X,
  LIFEGUARD_X,
  LIFEGUARD_Z,
  PIER_DECK_Y,
  PIER_END_X,
  PIER_HALF_WIDTH,
  PIER_PLATFORM_HALF_WIDTH,
  PIER_PLATFORM_LENGTH,
  PIER_START_X,
  PIER_Z,
  SEAWALL_OPENINGS_Z,
  SEAWALL_OPENING_HALF_WIDTH,
  createSeededRandom,
  getBeachSandHeight,
} from './CityLayout';
import { getWoodTextures } from './Textures';
import { WorldBuilder, registerDetailLodGroup } from './kit/BuildKit';
import { getSolidMaterial } from './kit/MaterialLibrary';
import {
  GYM_CLEAR_MAX_X,
  GYM_CLEAR_MAX_Z,
  GYM_CLEAR_MIN_X,
  GYM_CLEAR_MIN_Z,
} from './gym/MuscleBeachLayout';

export interface BeachPropsHandle {
  update(elapsed: number): void;
}

export interface BeachPropsContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders?: AABB[];
  worldMeshes: THREE.Object3D[];
  grabbables?: GrabbableProp[];
}

function buildWoodenPier(ctx: BeachPropsContext, wb: WorldBuilder): void {
  const wood = getWoodTextures();
  const deckMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    roughnessMap: wood.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
  });
  const pilingMat = new THREE.MeshStandardMaterial({
    color: 0x4b3528,
    roughness: 0.9,
    metalness: 0.02,
  });
  const lanternPostMat = new THREE.MeshStandardMaterial({
    color: 0x262230,
    roughness: 0.5,
    metalness: 0.65,
  });
  // Thin lantern bulb allowed > 1.0 emissive for bloom
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffb347,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });

  const platformStartX = PIER_END_X - PIER_PLATFORM_LENGTH;
  const walkwayLen = platformStartX - PIER_START_X;
  const walkwayCenterX = (PIER_START_X + platformStartX) * 0.5;
  const pierWidth = PIER_HALF_WIDTH * 2;
  const platformWidth = PIER_PLATFORM_HALF_WIDTH * 2;
  const platformCenterX = (platformStartX + PIER_END_X) * 0.5;
  const deckThick = 0.24;

  // Main walkable pier walkway (moved closer to the waterline)
  wb.addBox(
    walkwayLen,
    deckThick,
    pierWidth,
    walkwayCenterX,
    PIER_DECK_Y - deckThick * 0.5,
    PIER_Z,
    deckMat,
    { collidePlayer: true, cameraBlock: true, castShadow: true, tag: 'pier-deck', tier: 'shell' }
  );

  // Wide ocean-end viewing & diving platform
  wb.addBox(
    PIER_PLATFORM_LENGTH,
    deckThick,
    platformWidth,
    platformCenterX,
    PIER_DECK_Y - deckThick * 0.5,
    PIER_Z,
    deckMat,
    { collidePlayer: true, cameraBlock: true, castShadow: true, tag: 'pier-platform', tier: 'shell' }
  );

  // Walkable approach steps from beach sand up to PIER_DECK_Y (each step <= 0.18 m)
  const sandAtStart = getBeachSandHeight(PIER_START_X - 0.6, PIER_Z);
  const rise = Math.max(0.2, PIER_DECK_Y - sandAtStart);
  const stepCount = Math.max(2, Math.ceil(rise / 0.18));
  const stepRise = rise / stepCount;
  const stepDepth = 0.55;

  for (let i = 0; i < stepCount; i++) {
    const topY = sandAtStart + (i + 1) * stepRise;
    const stepX = PIER_START_X - (stepCount - i) * stepDepth + stepDepth * 0.5;
    const h = 0.65;
    wb.addBox(
      stepDepth,
      h,
      pierWidth - 0.2,
      stepX,
      topY - h * 0.5,
      PIER_Z,
      deckMat,
      { collidePlayer: true, cameraBlock: true, castShadow: true, tag: 'pier-step', tier: 'shell' }
    );
  }

  // Deep timber pilings extending down into the deeper seabed
  const pilingH = 12.2;
  const pilingY = PIER_DECK_Y - pilingH * 0.5 - 0.1;

  for (let x = PIER_START_X + 1.2; x <= platformStartX - 0.6; x += 5.2) {
    for (const side of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.18, 0.22, pilingH, 8),
        pilingMat,
        x,
        pilingY,
        PIER_Z + side * (PIER_HALF_WIDTH - 0.24),
        { castShadow: true, receiveShadow: true, tag: 'pier-piling', tier: 'shell' }
      );
    }
  }

  // Platform support pilings (4 rows across the wider end deck)
  const platPilingZs = [
    PIER_Z - PIER_PLATFORM_HALF_WIDTH + 0.35,
    PIER_Z - PIER_HALF_WIDTH + 0.24,
    PIER_Z + PIER_HALF_WIDTH - 0.24,
    PIER_Z + PIER_PLATFORM_HALF_WIDTH - 0.35,
  ];
  for (let x = platformStartX + 0.6; x <= PIER_END_X - 0.4; x += 5.4) {
    for (const pz of platPilingZs) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.18, 0.22, pilingH, 8),
        pilingMat,
        x,
        pilingY,
        pz,
        { castShadow: true, receiveShadow: true, tag: 'pier-plat-piling', tier: 'shell' }
      );
    }
  }

  // Helper to build timber railing segments + matching solid collider
  const railHeight = 0.92;
  const addRailSegment = (x0: number, z0: number, x1: number, z1: number, tag: string): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.15) return;
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);

    wb.addBox(
      alongX ? len : 0.1,
      0.1,
      alongX ? 0.1 : len,
      mx,
      PIER_DECK_Y + railHeight,
      mz,
      pilingMat,
      { cameraBlock: true, castShadow: false, tag: `${tag}-top`, tier: 'shell' }
    );
    wb.addBox(
      alongX ? len : 0.08,
      0.08,
      alongX ? 0.08 : len,
      mx,
      PIER_DECK_Y + railHeight * 0.5,
      mz,
      pilingMat,
      { castShadow: false, tag: `${tag}-mid`, tier: 'detail' }
    );

    const posts = Math.max(2, Math.round(len / 3.2));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      wb.addBox(
        0.1,
        railHeight,
        0.1,
        x0 + (x1 - x0) * t,
        PIER_DECK_Y + railHeight * 0.5,
        z0 + (z1 - z0) * t,
        pilingMat,
        { castShadow: false, tag: `${tag}-post`, tier: 'detail' }
      );
    }

    ctx.colliders.push({
      minX: Math.min(x0, x1) - (alongX ? 0 : 0.14),
      maxX: Math.max(x0, x1) + (alongX ? 0 : 0.14),
      minY: PIER_DECK_Y,
      maxY: PIER_DECK_Y + railHeight + 0.1,
      minZ: Math.min(z0, z1) - (alongX ? 0.14 : 0),
      maxZ: Math.max(z0, z1) + (alongX ? 0.14 : 0),
      tag,
    });
  };

  // Walkway side railings
  for (const side of [-1, 1]) {
    const rz = PIER_Z + side * (PIER_HALF_WIDTH - 0.08);
    addRailSegment(PIER_START_X, rz, platformStartX, rz, 'pier-rail');
  }

  // Platform perimeter railings (with central 4.8m ocean-facing swim/jump opening on the east edge!)
  const platNorthZ = PIER_Z - (PIER_PLATFORM_HALF_WIDTH - 0.08);
  const platSouthZ = PIER_Z + (PIER_PLATFORM_HALF_WIDTH - 0.08);
  const platWestX = platformStartX + 0.08;
  const platEastX = PIER_END_X - 0.08;
  const swimGapHalfZ = 2.4;

  // Platform North & South sides
  addRailSegment(platWestX, platNorthZ, platEastX, platNorthZ, 'pier-platform-rail');
  addRailSegment(platWestX, platSouthZ, platEastX, platSouthZ, 'pier-platform-rail');
  // Platform West wing returns (connecting walkway width out to platform width)
  addRailSegment(platWestX, platNorthZ, platWestX, PIER_Z - (PIER_HALF_WIDTH - 0.08), 'pier-platform-rail');
  addRailSegment(platWestX, PIER_Z + (PIER_HALF_WIDTH - 0.08), platWestX, platSouthZ, 'pier-platform-rail');
  // Platform East wings (leaving center open so the player can dive straight into the deep ocean)
  addRailSegment(platEastX, platNorthZ, platEastX, PIER_Z - swimGapHalfZ, 'pier-end-rail');
  addRailSegment(platEastX, PIER_Z + swimGapHalfZ, platEastX, platSouthZ, 'pier-end-rail');

  // Heavy wooden mooring bollards flanking the ocean-end swim jump opening
  for (const side of [-1, 1]) {
    const bz = PIER_Z + side * (swimGapHalfZ + 0.22);
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.16, 0.18, 0.78, 8),
      pilingMat,
      platEastX - 0.25,
      PIER_DECK_Y + 0.39,
      bz,
      { castShadow: false, tag: 'pier-bollard', tier: 'detail' }
    );
  }

  // Two rustic timber viewing benches on the north & south wings of the end platform
  for (const side of [-1, 1]) {
    const bz = PIER_Z + side * (PIER_PLATFORM_HALF_WIDTH - 1.35);
    const bx = platformCenterX;
    wb.addBox(2.8, 0.1, 0.56, bx, PIER_DECK_Y + 0.45, bz, deckMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: true,
      tag: 'pier-bench',
      tier: 'shell',
    });
    for (const lx of [-1.05, 1.05]) {
      wb.addBox(0.12, 0.42, 0.46, bx + lx, PIER_DECK_Y + 0.21, bz, pilingMat, {
        castShadow: false,
        tag: 'pier-bench-leg',
        tier: 'detail',
      });
    }
  }

  // Warm illuminated pier lanterns along the walkway & at all 4 outer corners of the end platform
  const placeLantern = (lx: number, lz: number): void => {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.06, 0.07, 2.35, 8),
      lanternPostMat,
      lx,
      PIER_DECK_Y + 1.18,
      lz,
      { castShadow: true, tag: 'pier-lantern-post', tier: 'shell' }
    );
    wb.addStaticGeometry(
      new THREE.SphereGeometry(0.14, 10, 8),
      lanternBulbMat,
      lx,
      PIER_DECK_Y + 2.42,
      lz,
      { castShadow: false, receiveShadow: false, tag: 'pier-lantern-bulb', tier: 'shell' }
    );
    wb.addStaticGeometry(
      new THREE.ConeGeometry(0.24, 0.18, 8),
      lanternPostMat,
      lx,
      PIER_DECK_Y + 2.58,
      lz,
      { castShadow: false, tag: 'pier-lantern-cap', tier: 'detail' }
    );
  };

  for (let x = PIER_START_X + 2.5; x <= platformStartX - 2.0; x += 8.0) {
    for (const side of [-1, 1]) {
      placeLantern(x, PIER_Z + side * (PIER_HALF_WIDTH - 0.14));
    }
  }
  for (const lx of [platformStartX + 0.6, PIER_END_X - 0.6]) {
    for (const side of [-1, 1]) {
      placeLantern(lx, PIER_Z + side * (PIER_PLATFORM_HALF_WIDTH - 0.22));
    }
  }
}

function createLifeguardWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');
  const rand = createSeededRandom(19019);

  // Sun-bleached pale Venice/Vespucci Beach cyan-blue painted wood
  ctx.fillStyle = '#8cc7cd';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const d = Math.round((rand() - 0.5) * 14);
    ctx.fillStyle = `rgb(${138 + d}, ${198 + d}, ${205 + d})`;
    ctx.fillRect(0, i * ph + 1, 256, ph - 2);
    ctx.fillStyle = 'rgba(50, 82, 88, 0.25)';
    ctx.fillRect(0, i * ph, 256, 2);
  }

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(65,90,95,0.12)';
    ctx.fillRect(rand() * 256, rand() * 256, 6 + rand() * 14, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLifeguardShutterSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');

  ctx.fillStyle = '#8bc6cc';
  ctx.fillRect(0, 0, 512, 384);

  // Vertical shutter panel seams & hinge hardware
  ctx.strokeStyle = 'rgba(42, 70, 76, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 364);
  ctx.beginPath();
  ctx.moveTo(174, 10);
  ctx.lineTo(174, 374);
  ctx.moveTo(338, 10);
  ctx.lineTo(338, 374);
  ctx.stroke();

  // Weathered stencil warning lettering matching the reference photo
  ctx.fillStyle = '#1f2b30';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('LIFEGUARD', 256, 118);
  ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText('OFF DUTY', 256, 152);

  ctx.fillStyle = 'rgba(31, 43, 48, 0.72)';
  ctx.fillRect(198, 174, 116, 4);

  ctx.fillStyle = '#1f2b30';
  ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText('TOWER 19', 256, 206);
  ctx.font = '900 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText('KEEP OFF', 256, 248);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createTowerNumberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');

  ctx.fillStyle = '#8ac5cb';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1a252a';
  ctx.font = '900 76px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('19', 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildLifeguardTower(ctx: BeachPropsContext, wb: WorldBuilder): THREE.Group {
  const sandY = getBeachSandHeight(LIFEGUARD_X, LIFEGUARD_Z);
  const deckH = 1.50;
  const deckY = sandY + deckH;

  const wood = getWoodTextures();
  const rampDeckMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    roughnessMap: wood.roughnessMap,
    color: 0xd4c8b4, // Sun-bleached sandy timber planks
    roughness: 0.86,
  });
  const blueWoodMat = new THREE.MeshStandardMaterial({
    map: createLifeguardWoodTexture(),
    roughness: 0.78,
    metalness: 0.02,
  });
  const blueTrimMat = new THREE.MeshStandardMaterial({
    color: 0x7cb9c0,
    roughness: 0.76,
  });
  const shutterFrontMat = new THREE.MeshStandardMaterial({
    map: createLifeguardShutterSignTexture(),
    roughness: 0.75,
  });
  const numberMat = new THREE.MeshStandardMaterial({
    map: createTowerNumberTexture(),
    roughness: 0.75,
  });
  const roofTopMat = new THREE.MeshStandardMaterial({
    color: 0xaed4d8,
    roughness: 0.82,
  });

  const deckW = 3.8; // X (east-west)
  const deckD = 4.0; // Z (north-south)

  // 1. Main elevated wooden deck + pale-blue fascia frame
  wb.addBox(
    deckW,
    0.22,
    deckD,
    LIFEGUARD_X,
    deckY - 0.11,
    LIFEGUARD_Z,
    [blueTrimMat, blueTrimMat, rampDeckMat, blueTrimMat, blueTrimMat, blueTrimMat],
    { collidePlayer: true, cameraBlock: true, castShadow: true, tag: 'lifeguard-deck', tier: 'shell' }
  );

  // "19" corner stencil plate on the southeast ocean-facing fascia corner
  const numPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), numberMat);
  numPlate.position.set(LIFEGUARD_X + deckW * 0.5 + 0.02, deckY - 0.35, LIFEGUARD_Z + deckD * 0.5 - 0.45);
  numPlate.rotation.y = Math.PI * 0.5;
  wb.detailGroup.add(numPlate);
  wb.expandDetailBounds(LIFEGUARD_X, LIFEGUARD_Z, 3.0);

  // 2. Heavy timber skids on the sand + 4 corner stilts + authentic X-cross-bracing
  for (const sz of [-1.55, 1.55]) {
    wb.addBox(
      deckW + 0.6,
      0.16,
      0.24,
      LIFEGUARD_X,
      sandY + 0.06,
      LIFEGUARD_Z + sz,
      blueTrimMat,
      { cameraBlock: true, tag: 'lifeguard-skid', tier: 'shell' }
    );
  }

  const stiltXs = [-1.55, 1.55];
  const stiltZs = [-1.55, 1.55];
  for (const sx of stiltXs) {
    for (const sz of stiltZs) {
      wb.addBox(
        0.18,
        deckH + 0.6,
        0.18,
        LIFEGUARD_X + sx,
        deckY - (deckH + 0.6) * 0.5,
        LIFEGUARD_Z + sz,
        blueWoodMat,
        { collidePlayer: true, cameraBlock: true, castShadow: true, tag: 'lifeguard-stilt', tier: 'shell' }
      );
    }
  }

  // Diagonal X-cross-braces between stilts under the platform
  for (const sz of stiltZs) {
    for (const dir of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.BoxGeometry(3.2, 0.11, 0.09),
        blueTrimMat,
        LIFEGUARD_X,
        sandY + deckH * 0.48,
        LIFEGUARD_Z + sz,
        { rotZ: dir * 0.42, castShadow: false, tag: 'lifeguard-brace', tier: 'detail' }
      );
    }
  }
  for (const sx of stiltXs) {
    for (const dir of [-1, 1]) {
      wb.addStaticGeometry(
        new THREE.BoxGeometry(0.09, 0.11, 3.2),
        blueTrimMat,
        LIFEGUARD_X + sx,
        sandY + deckH * 0.48,
        LIFEGUARD_Z,
        { rotX: dir * 0.42, castShadow: false, tag: 'lifeguard-side-brace', tier: 'detail' }
      );
    }
  }

  // 3. Long Walkable Angled Wooden Access Ramp pointing EAST (+X) toward the ocean!
  const rampRun = 4.9;
  const rampW = 1.42;
  const rampZ = LIFEGUARD_Z + 1.08;
  const rampTopX = LIFEGUARD_X + deckW * 0.5;
  const rampBotX = rampTopX + rampRun;
  const sandAtRampBot = getBeachSandHeight(rampBotX, rampZ);
  const rampRise = deckY - sandAtRampBot;
  const rampHyp = Math.hypot(rampRun, rampRise);
  const rampAngle = -Math.atan2(rampRise, rampRun); // Slopes down toward +X (ocean)

  // Sloped wooden ramp planks
  wb.addStaticGeometry(
    new THREE.BoxGeometry(rampHyp, 0.14, rampW),
    rampDeckMat,
    (rampTopX + rampBotX) * 0.5,
    (deckY + sandAtRampBot) * 0.5 - 0.085,
    rampZ,
    { rotZ: rampAngle, cameraBlock: true, castShadow: true, receiveShadow: true, tag: 'lifeguard-ramp-deck', tier: 'shell' }
  );

  // Side stringers & angled pale-blue handrails on both sides of the ramp
  const railH = 0.96;
  for (const side of [-1, 1]) {
    const rz = rampZ + side * (rampW * 0.5 + 0.075);

    wb.addStaticGeometry(
      new THREE.BoxGeometry(rampHyp, 0.18, 0.1),
      blueWoodMat,
      (rampTopX + rampBotX) * 0.5,
      (deckY + sandAtRampBot) * 0.5 - 0.06,
      rz,
      { rotZ: rampAngle, castShadow: true, tag: 'lifeguard-stringer', tier: 'shell' }
    );

    for (const hOff of [railH, railH * 0.52]) {
      wb.addStaticGeometry(
        new THREE.BoxGeometry(rampHyp + 0.18, 0.09, 0.12),
        blueWoodMat,
        (rampTopX + rampBotX) * 0.5,
        (deckY + sandAtRampBot) * 0.5 + hOff,
        rz,
        { rotZ: rampAngle, castShadow: false, tag: 'lifeguard-ramp-rail', tier: 'detail' }
      );
    }

    for (let p = 1; p <= 3; p++) {
      const t = p / 3;
      const px = rampTopX + t * rampRun;
      const py = deckY - t * rampRise;
      const postH = railH + 0.65;
      wb.addBox(0.11, postH, 0.11, px, py + railH - postH * 0.5, rz, blueWoodMat, {
        castShadow: false,
        tag: 'lifeguard-ramp-post',
        tier: 'detail',
      });
    }
  }

  // Smooth walkable ramp collision (12 micro-steps of ~0.14m <= 0.28m step-up)
  const microSteps = 12;
  const stepRun = rampRun / microSteps;
  for (let i = 0; i < microSteps; i++) {
    // i = 0 is top (near deck), i = microSteps - 1 is bottom (ocean sand)
    const topY = deckY - (i / microSteps) * rampRise;
    const minX = rampTopX + i * stepRun;
    ctx.colliders.push({
      minX: minX - 0.04,
      maxX: minX + stepRun + 0.04,
      minY: sandAtRampBot - 0.4,
      maxY: topY,
      minZ: rampZ - rampW * 0.5,
      maxZ: rampZ + rampW * 0.5,
      tag: 'lifeguard-ramp',
    });
  }

  // 4. Deck Perimeter Railings (leaving ramp entrance open on the southeast ocean side)
  const addDeckRail = (x0: number, z0: number, x1: number, z1: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.15) return;
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const isAlongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);

    wb.addBox(
      isAlongX ? len : 0.11,
      0.09,
      isAlongX ? 0.11 : len,
      mx,
      deckY + railH,
      mz,
      blueWoodMat,
      { castShadow: true, tag: 'lifeguard-rail-top', tier: 'shell' }
    );
    wb.addBox(
      isAlongX ? len : 0.11,
      0.09,
      isAlongX ? 0.11 : len,
      mx,
      deckY + railH * 0.5,
      mz,
      blueWoodMat,
      { castShadow: false, tag: 'lifeguard-rail-mid', tier: 'detail' }
    );

    const count = Math.max(2, Math.floor(len / 0.55));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      wb.addBox(
        0.08,
        railH,
        0.08,
        x0 + (x1 - x0) * t,
        deckY + railH * 0.5,
        z0 + (z1 - z0) * t,
        blueTrimMat,
        { castShadow: false, tag: 'lifeguard-baluster', tier: 'detail' }
      );
    }

    ctx.colliders.push({
      minX: Math.min(x0, x1) - 0.1,
      maxX: Math.max(x0, x1) + 0.1,
      minY: deckY,
      maxY: deckY + railH,
      minZ: Math.min(z0, z1) - 0.1,
      maxZ: Math.max(z0, z1) + 0.1,
      tag: 'lifeguard-rail',
    });
  };

  const dx0 = LIFEGUARD_X - deckW * 0.5 + 0.08;
  const dx1 = LIFEGUARD_X + deckW * 0.5 - 0.08;
  const dz0 = LIFEGUARD_Z - deckD * 0.5 + 0.08;
  const dz1 = LIFEGUARD_Z + deckD * 0.5 - 0.08;

  // East (ocean-facing) railing north of the ramp opening
  addDeckRail(dx1, dz0, dx1, rampZ - rampW * 0.5 - 0.06);
  // West, North, and South deck railings (trimmed between East/West rails to avoid corner overlap)
  addDeckRail(dx0, dz0, dx0, dz1);
  addDeckRail(dx0 + 0.12, dz0, dx1 - 0.12, dz0);
  addDeckRail(dx0 + 0.12, dz1, dx1 - 0.12, dz1);

  // 5. Shuttered Pale-Blue Lifeguard Cabin (positioned on west/back side so front porch faces ocean +X)
  const cabinW = 2.25;
  const cabinD = 2.45;
  const cabinH = 2.18;
  const cabinX = LIFEGUARD_X - 0.48;
  const cabinZ = LIFEGUARD_Z - 0.35;

  const cabinMats = [
    shutterFrontMat, // +X (ocean-facing front!)
    blueWoodMat,     // -X (back)
    blueWoodMat,     // +Y
    blueWoodMat,     // -Y
    shutterFrontMat, // +Z (south side)
    blueWoodMat,     // -Z (north side)
  ];

  wb.addBox(
    cabinW,
    cabinH,
    cabinD,
    cabinX,
    deckY + cabinH * 0.5,
    cabinZ,
    cabinMats,
    { collidePlayer: true, cameraBlock: true, castShadow: true, tag: 'lifeguard-cabin', tier: 'shell' }
  );

  // Gently pitched overhanging shed roof
  const roofGroup = new THREE.Group();
  roofGroup.position.set(cabinX + 0.08, deckY + cabinH + 0.18, cabinZ);
  roofGroup.rotation.z = 0.09; // Slight pitch toward the back (-X), higher overhang facing ocean

  const roofSlab = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW + 1.15, 0.16, cabinD + 1.1),
    [blueTrimMat, blueTrimMat, roofTopMat, blueWoodMat, blueTrimMat, blueTrimMat]
  );
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  roofGroup.add(roofSlab);
  wb.shellGroup.add(roofGroup);

  // 6. Tall Vertical Flagpole / Radio Mast at the back-west corner
  const poleH = 4.9;
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.045, 0.06, poleH, 8),
    blueTrimMat,
    dx0 + 0.1,
    deckY + poleH * 0.5 - 0.2,
    dz1 - 0.18,
    { castShadow: true, tag: 'lifeguard-flagpole', tier: 'shell' }
  );

  // 7. Wooden Lookout Chair right in front of the ocean-facing railing (+X) + Sitting Lifeguard with Binoculars!
  const chairX = dx1 - 0.62;
  const chairZ = LIFEGUARD_Z - 0.85;
  const lifeguardHeadPivot = buildSeatedLifeguardWithChair(wb.detailGroup, chairX, deckY, chairZ);
  return lifeguardHeadPivot;
}

function buildSeatedLifeguardWithChair(
  root: THREE.Group,
  x: number,
  deckY: number,
  z: number
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, deckY, z);
  // Local +X faces the ocean directly in front of the railing!

  const chairWoodMat = getSolidMaterial(0xeae2d2, 0.72, 0.02);
  const canvasMat = getSolidMaterial(0xd9383a, 0.8, 0.02);
  const skinMat = getSolidMaterial(0xcf916c, 0.72, 0.02);
  const shirtMat = getSolidMaterial(0xe0282c, 0.68, 0.02); // Classic red lifeguard tank
  const shortsMat = getSolidMaterial(0xb81d22, 0.75, 0.02);
  const hairMat = getSolidMaterial(0x3b2616, 0.82, 0.02);
  const binocMat = getSolidMaterial(0x181a20, 0.35, 0.6);
  const lensMat = getSolidMaterial(0x265c7a, 0.1, 0.9);

  // Director/beach lookout chair facing +X (ocean)
  const seatY = 0.48;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.56), canvasMat);
  seat.position.set(0, seatY, 0);
  seat.castShadow = true;
  group.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.56), canvasMat);
  backrest.position.set(-0.24, seatY + 0.28, 0);
  backrest.rotation.z = 0.12;
  backrest.castShadow = true;
  group.add(backrest);

  // 4 chair legs + armrests
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.25, 0.25]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, seatY, 0.05), chairWoodMat);
      leg.position.set(lx, seatY * 0.5, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }
  for (const lz of [-0.27, 0.27]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.06), chairWoodMat);
    arm.position.set(0, seatY + 0.22, lz);
    group.add(arm);
  }

  // Seated Lifeguard Figure (organic sculpted style matching CharacterFactory, facing +X)
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.15, 10), shortsMat);
  hips.scale.set(0.9, 1, 1.15);
  hips.position.set(-0.04, seatY + 0.11, 0);
  hips.castShadow = true;
  group.add(hips);

  // Sculpted capsule thighs & calves
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 4, 8), skinMat);
    thigh.rotation.z = Math.PI * 0.5;
    thigh.position.set(0.18, seatY + 0.1, side * 0.11);
    thigh.castShadow = true;
    group.add(thigh);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), skinMat);
    calf.position.set(0.36, seatY - 0.15, side * 0.11);
    calf.castShadow = true;
    group.add(calf);
  }

  // Tapered red lifeguard torso + rounded shoulders
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.48, 10), shirtMat);
  torso.scale.set(0.68, 1, 1.12);
  torso.position.set(-0.04, seatY + 0.42, 0);
  torso.rotation.z = -0.08;
  torso.castShadow = true;
  group.add(torso);
  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 8), skinMat);
    sh.position.set(-0.02, seatY + 0.62, side * 0.21);
    group.add(sh);
  }

  // Head + Binoculars pivot (gently scans left & right over the ocean!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0.0, seatY + 0.72, 0);
  group.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), skinMat);
  head.scale.set(0.96, 1.08, 0.92);
  head.position.set(0, 0.11, 0);
  head.castShadow = true;
  headPivot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.129, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(-0.01, 0.125, 0);
  headPivot.add(hair);

  // Twin-barrel Binoculars (Fernglas) held right up to the eyes facing +X
  const barrelGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.18, 10);
  barrelGeo.rotateZ(Math.PI * 0.5);
  const lensGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.02, 10);
  lensGeo.rotateZ(Math.PI * 0.5);

  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(barrelGeo, binocMat);
    barrel.position.set(0.18, 0.12, side * 0.048);
    headPivot.add(barrel);

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(0.27, 0.12, side * 0.048);
    headPivot.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.09), binocMat);
  bridge.position.set(0.18, 0.12, 0);
  headPivot.add(bridge);

  // Raised arms holding the binoculars up
  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.10), skinMat);
    upperArm.position.set(0.08, -0.05, side * 0.22);
    upperArm.rotation.z = 0.35;
    headPivot.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.09), skinMat);
    forearm.position.set(0.18, 0.06, side * 0.14);
    forearm.rotation.y = -side * 0.55;
    forearm.rotation.z = 0.5;
    headPivot.add(forearm);
  }

  root.add(group);
  return headPivot;
}

function buildUmbrellasAndLoungers(
  ctx: BeachPropsContext,
  shellRoot: THREE.Group,
  detailRoot: THREE.Group
): void {
  const spots: Array<{ x: number; z: number; rot: number; color: number }> = [
    { x: 164, z: -102, rot: 0.2, color: 0xff6b9d },
    { x: 174, z: -86, rot: -0.15, color: 0x35d6ed },
    { x: 166, z: -68, rot: 0.12, color: 0xffb347 },
    { x: 178, z: -52, rot: -0.18, color: 0x62e3c6 },
    { x: 168, z: -20, rot: -0.22, color: 0xff6b9d },
    { x: 184, z: -6, rot: 0.14, color: 0x62e3c6 },
    { x: 170, z: 12, rot: -0.1, color: 0xffb347 },
    { x: 172, z: 52, rot: 0.25, color: 0x35d6ed },
    { x: 184, z: 68, rot: -0.18, color: 0xff6b9d },
    { x: 166, z: 84, rot: 0.15, color: 0x62e3c6 },
    { x: 178, z: 102, rot: -0.12, color: 0xffb347 },
    // Extended Southern Palm Beach along the Nightclub District (z = 126..236)
    { x: 168, z: 136, rot: 0.18, color: 0xff3e9d },
    { x: 180, z: 154, rot: -0.14, color: 0x35d6ed },
    { x: 166, z: 174, rot: 0.22, color: 0x9c82e8 },
    { x: 178, z: 194, rot: -0.16, color: 0x62e3c6 },
    { x: 170, z: 214, rot: 0.12, color: 0xffb347 },
    { x: 182, z: 230, rot: -0.2, color: 0xff6b9d },
  ];

  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6);
  const canopyGeo = new THREE.ConeGeometry(1.55, 0.55, 8);
  const loungerGeo = new THREE.BoxGeometry(1.85, 0.14, 0.68);
  const cushionGeo = new THREE.BoxGeometry(1.75, 0.08, 0.6);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.55 });
  const canopyMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  const loungerMat = new THREE.MeshStandardMaterial({ color: 0xf0e7dc, roughness: 0.65 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x45c4d6, roughness: 0.78 });

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, spots.length);
  const loungers = new THREE.InstancedMesh(loungerGeo, loungerMat, spots.length * 2);
  const cushions = new THREE.InstancedMesh(cushionGeo, cushionMat, spots.length * 2);

  poles.castShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;
  loungers.castShadow = true;
  loungers.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  spots.forEach((s, i) => {
    const sy = getBeachSandHeight(s.x, s.z);

    dummy.position.set(s.x, sy + 1.1, s.z);
    dummy.rotation.set(0.06, s.rot, -0.08);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(s.x - 0.08, sy + 2.22, s.z + 0.05);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    color.setHex(s.color);
    canopies.setColorAt(i, color);

    // Light pole collider
    ctx.colliders.push({
      minX: s.x - 0.25,
      maxX: s.x + 0.25,
      minY: sy,
      maxY: sy + 2.2,
      minZ: s.z - 0.25,
      maxZ: s.z + 0.25,
      tag: 'umbrella-pole',
    });

    // Two loungers beside each umbrella
    for (let j = 0; j < 2; j++) {
      const dz = j === 0 ? -1.15 : 1.15;
      const lx = s.x + 0.45;
      const lz = s.z + dz;
      const ly = getBeachSandHeight(lx, lz);
      dummy.position.set(lx, ly + 0.2, lz);
      dummy.rotation.set(0, s.rot * 0.4, -0.05);
      dummy.updateMatrix();
      loungers.setMatrixAt(i * 2 + j, dummy.matrix);

      dummy.position.set(lx, ly + 0.29, lz);
      dummy.updateMatrix();
      cushions.setMatrixAt(i * 2 + j, dummy.matrix);
    }
  });

  poles.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  loungers.instanceMatrix.needsUpdate = true;
  cushions.instanceMatrix.needsUpdate = true;

  shellRoot.add(poles, canopies);
  detailRoot.add(loungers, cushions);
}

function buildDuneGrass(root: THREE.Group): void {
  const rand = createSeededRandom(7331);
  const bladePositions: Array<{ x: number; y: number; z: number; rotY: number; scale: number }> = [];

  for (let i = 0; i < 600; i++) {
    const x = BEACH_START_X + 1.0 + rand() * 14.5;
    const z = -120 + rand() * 356;

    // Keep seawall beach openings and pier entrance clear
    let blocked = false;
    for (const openZ of SEAWALL_OPENINGS_Z) {
      if (Math.abs(z - openZ) < SEAWALL_OPENING_HALF_WIDTH + 1.0) {
        blocked = true;
        break;
      }
    }
    if (Math.abs(z - PIER_Z) < PIER_HALF_WIDTH + 2.0) blocked = true;
    if (
      x >= GYM_CLEAR_MIN_X &&
      x <= GYM_CLEAR_MAX_X &&
      z >= GYM_CLEAR_MIN_Z &&
      z <= GYM_CLEAR_MAX_Z
    ) {
      blocked = true;
    }
    if (blocked) continue;

    bladePositions.push({
      x,
      y: getBeachSandHeight(x, z),
      z,
      rotY: rand() * Math.PI * 2,
      scale: 0.7 + rand() * 0.75,
    });
  }

  // Simple 3-blade grass tuft geometry
  const tuftGeo = new THREE.ConeGeometry(0.14, 0.72, 4);
  tuftGeo.translate(0, 0.34, 0);

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x5c7d48,
    roughness: 0.9,
    metalness: 0.0,
  });

  const mesh = new THREE.InstancedMesh(tuftGeo, grassMat, bladePositions.length * 3);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  let idx = 0;
  for (const p of bladePositions) {
    for (let b = 0; b < 3; b++) {
      const a = p.rotY + b * 2.1;
      dummy.position.set(p.x + Math.cos(a) * 0.12, p.y - 0.03, p.z + Math.sin(a) * 0.12);
      dummy.rotation.set(0.24, a, 0.18);
      dummy.scale.set(p.scale, p.scale * (0.85 + b * 0.12), p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      color.setHSL(0.24 + (b - 1) * 0.02, 0.34, 0.32 + b * 0.03);
      mesh.setColorAt(idx, color);
      idx++;
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  root.add(mesh);
}

function buildGrabbableBeachItems(ctx: BeachPropsContext): void {
  const { scene, grabbables } = ctx;
  if (!grabbables) return;

  // 1. Bouncy 80s Beach Balls (6x along Palm Beach umbrellas)
  const ballColors = [0xff3e9d, 0x2cf6ff, 0xfacc15, 0xff6f4c, 0x62e3c6, 0x9c82e8];
  const ballPositions: Array<[number, number]> = [
    [168.5, -54.0],
    [176.2, -16.5],
    [170.5, 22.0],
    [174.0, 50.5],
    [182.5, 67.2],
    [168.0, 82.8],
  ];
  const whiteMat = getSolidMaterial(0xf8fafc, 0.35, 0.05);
  ballPositions.forEach(([bx, bz], idx) => {
    const sy = getBeachSandHeight(bx, bz);
    const group = new THREE.Group();
    group.name = `beach-ball-${idx + 1}`;
    group.position.set(bx, sy, bz);

    const accentMat = getSolidMaterial(ballColors[idx % ballColors.length], 0.32, 0.05);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), accentMat);
    sphere.position.y = 0.22;
    sphere.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.025, 6, 16), whiteMat);
    stripe.position.y = 0.22;
    group.add(sphere, stripe);
    scene.add(group);

    grabbables.push({
      id: `beach-ball-${idx + 1}`,
      label: 'Strandball',
      mesh: group,
      grabRadius: 0.32,
      centerOffsetY: 0.22,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.74,
      held: false,
      sleeping: true,
    });
  });

  // 2. Retro 80s Beach Coolers (4x beside beach umbrellas)
  const coolerPositions: Array<[number, number, number]> = [
    [165.0, -32.0, 0x2cf6ff],
    [173.5, 12.0, 0xff4c7c],
    [171.2, 53.5, 0x28b8b0],
    [179.0, 100.5, 0xffb347],
  ];
  coolerPositions.forEach(([cx, cz, hex], idx) => {
    const sy = getBeachSandHeight(cx, cz);
    const group = new THREE.Group();
    group.name = `beach-cooler-${idx + 1}`;
    group.position.set(cx, sy, cz);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.32, 0.3),
      getSolidMaterial(hex, 0.45, 0.05)
    );
    body.position.y = 0.16;
    body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.32), whiteMat);
    lid.position.y = 0.34;
    group.add(body, lid);
    scene.add(group);

    grabbables.push({
      id: `beach-cooler-${idx + 1}`,
      label: 'Kühlbox',
      mesh: group,
      grabRadius: 0.36,
      centerOffsetY: 0.2,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.26,
      held: false,
      sleeping: true,
    });
  });

  // 3. Orange/White Lifebuoy Rings (2x near Lifeguard Tower #19 & Pier)
  const buoyMat = getSolidMaterial(0xf97316, 0.45, 0.05);
  const buoySpots: Array<[number, number]> = [
    [LIFEGUARD_X - 2.6, LIFEGUARD_Z + 1.8],
    [PIER_START_X + 2.5, PIER_Z + 2.2],
  ];
  buoySpots.forEach(([bx, bz], idx) => {
    const sy = getBeachSandHeight(bx, bz);
    const group = new THREE.Group();
    group.name = `beach-lifebuoy-${idx + 1}`;
    group.position.set(bx, sy, bz);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 8, 18), buoyMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.08;
    ring.castShadow = true;
    group.add(ring);
    scene.add(group);

    grabbables.push({
      id: `beach-lifebuoy-${idx + 1}`,
      label: 'Rettungsring',
      mesh: group,
      grabRadius: 0.38,
      centerOffsetY: 0.1,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.45,
      held: false,
      sleeping: true,
    });
  });
}

export function buildBeachProps(ctx: BeachPropsContext): BeachPropsHandle {
  const startColliderIdx = ctx.colliders.length;
  const root = new THREE.Group();
  root.name = 'BeachProps';
  ctx.scene.add(root);

  const wb = new WorldBuilder(
    {
      scene: ctx.scene,
      colliders: ctx.colliders,
      solidVehicleColliders: [],
      worldMeshes: ctx.worldMeshes,
    },
    'BeachPierAndTower',
    root
  );
  buildWoodenPier(ctx, wb);
  const lifeguardHead = buildLifeguardTower(ctx, wb);
  wb.flush();

  const beachClutterDetail = new THREE.Group();
  beachClutterDetail.name = 'BeachProps:clutter-detail';
  root.add(beachClutterDetail);

  buildUmbrellasAndLoungers(ctx, root, beachClutterDetail);
  buildDuneGrass(beachClutterDetail);
  registerDetailLodGroup(
    beachClutterDetail,
    { minX: BEACH_START_X, maxX: 186, minZ: -120, maxZ: 236 },
    0.92,
    root
  );

  buildGrabbableBeachItems(ctx);

  // Register solid beach structures (pier, lifeguard tower, umbrella poles) for vehicle collisions too
  if (ctx.solidVehicleColliders) {
    for (let i = startColliderIdx; i < ctx.colliders.length; i++) {
      ctx.solidVehicleColliders.push(ctx.colliders[i]);
    }
  }

  return {
    update(elapsed: number): void {
      if (!wb.detailGroup.visible) return;
      // Lifeguard gently scans the ocean horizon with binoculars
      lifeguardHead.rotation.y = Math.sin(elapsed * 0.45) * 0.36;
    },
  };
}
