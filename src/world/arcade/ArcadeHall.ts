import * as THREE from 'three';
import type { ArcadeHooks, WorldInteractable } from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import { createCharacter, type AnimatedCharacter } from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  createWallMaterial,
  getSharedMaterials,
  getSolidMaterial,
  getStuccoTexture,
} from '../kit/MaterialLibrary';
import { ArcadeCabinetController } from './ArcadeCabinetController';
import {
  ARCADE_BASE_Y,
  ARCADE_CEIL_Y,
  ARCADE_CENTER_X,
  ARCADE_CENTER_Z,
  ARCADE_COIN_COST,
  ARCADE_DOOR_HEIGHT,
  ARCADE_DOOR_Z_MAX,
  ARCADE_DOOR_Z_MIN,
  ARCADE_FLOOR_Y,
  ARCADE_INT_MAX_X,
  ARCADE_INT_MAX_Z,
  ARCADE_INT_MIN_X,
  ARCADE_INT_MIN_Z,
  ARCADE_MAX_X,
  ARCADE_MAX_Z,
  ARCADE_MIN_X,
  ARCADE_MIN_Z,
  ARCADE_ROOF_Y,
  HERO_CABINETS,
  type ArcadeCabinetSpec,
} from './ArcadeLayout';
import {
  getArcadeCarpetTexture,
  getArcadeFacadeSignTexture,
  getArcadePosterTexture,
  getCabinetMarqueeTexture,
  getDecoMarqueeAtlasTexture,
  getDecoScreenAtlasTexture,
} from './ArcadeTextures';

export interface ArcadeHallBuildContext extends BuildKitContext {
  interactables: WorldInteractable[];
  arcadeHooks?: ArcadeHooks;
}

export interface ArcadeHallHandle {
  readonly interiorGroup: THREE.Group;
  readonly controller: ArcadeCabinetController;
  setHooks(hooks: ArcadeHooks): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
  dispose(): void;
}

function createAtlasRowPlaneGeometry(
  width: number,
  height: number,
  rowIndex: number,
  totalRows: number
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv;
  const pad = 0.0015;
  const vMax = 1 - rowIndex / totalRows - pad;
  const vMin = 1 - (rowIndex + 1) / totalRows + pad;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) > 0.5 ? vMax : vMin);
  }
  uv.needsUpdate = true;
  return geo;
}

interface CabinetScreenBinding {
  readonly marqueeMat: THREE.Material;
  readonly screenMat: THREE.Material;
  readonly atlasRow?: number;
  readonly atlasTotalRows?: number;
}

function placeArcadeCabinetMesh(
  intKit: WorldBuilder,
  x: number,
  z: number,
  facing: '+X' | '+Z' | '-Z',
  bodyHex: number,
  accentHex: number,
  binding: CabinetScreenBinding,
  isHero: boolean,
  tag: string
): void {
  const bodyMat = getSolidMaterial(bodyHex, 0.52, 0.14);
  const darkTrimMat = getSolidMaterial(0x110e1c, 0.65, 0.2);
  const neonTrimMat = createNeonMaterial(accentHex, 1.45);

  const baseY = ARCADE_FLOOR_Y;
  const cabH = 1.98;
  const cabW = 0.88; // width across screen
  const cabD = 0.84; // depth front-to-back

  const sizeX = facing === '+X' ? cabD : cabW;
  const sizeZ = facing === '+X' ? cabW : cabD;

  // Main upright cabinet body
  intKit.placeBoxOn(sizeX, cabH, sizeZ, x, baseY, z, bodyMat, {
    collidePlayer: true,
    cameraBlock: false,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag,
  });

  // Control deck ledge (sticking out on the front)
  const deckW = facing === '+X' ? 0.26 : cabW - 0.06;
  const deckD = facing === '+X' ? cabW - 0.06 : 0.26;
  const deckOffX = facing === '+X' ? cabD * 0.5 + 0.12 : 0;
  const deckOffZ = facing === '+Z' ? cabD * 0.5 + 0.12 : facing === '-Z' ? -(cabD * 0.5 + 0.12) : 0;

  intKit.placeBoxOn(deckW, 0.12, deckD, x + deckOffX, baseY + 0.88, z + deckOffZ, darkTrimMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  // Joystick & arcade button nubs on control deck
  const stickX = x + deckOffX + (facing === '+X' ? 0.02 : -0.18);
  const stickZ = z + deckOffZ + (facing === '+X' ? -0.18 : 0.02);
  intKit.placeBoxOn(0.04, 0.1, 0.04, stickX, baseY + 1.0, stickZ, neonTrimMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  const btnX = x + deckOffX + (facing === '+X' ? 0.02 : 0.16);
  const btnZ = z + deckOffZ + (facing === '+X' ? 0.16 : 0.02);
  intKit.placeBoxOn(0.07, 0.03, 0.07, btnX, baseY + 1.0, btnZ, neonTrimMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  // Front CRT screen & illuminated marquee header (batched via WorldBuilder for zero extra draw calls!)
  const faceX = facing === '+X' ? x + cabD * 0.5 + 0.02 : x;
  const faceZ = facing === '+Z' ? z + cabD * 0.5 + 0.02 : facing === '-Z' ? z - cabD * 0.5 - 0.02 : z;
  const rotY = facing === '+X' ? Math.PI * 0.5 : facing === '-Z' ? Math.PI : 0;

  const hasAtlas = binding.atlasRow !== undefined && binding.atlasTotalRows !== undefined;
  const screenGeo = hasAtlas
    ? createAtlasRowPlaneGeometry(0.68, 0.52, binding.atlasRow!, binding.atlasTotalRows!)
    : new THREE.PlaneGeometry(0.68, 0.52);
  intKit.addStaticGeometry(screenGeo, binding.screenMat, faceX, baseY + 1.38, faceZ, {
    rotY,
    castShadow: false,
    receiveShadow: false,
    tier: isHero ? 'shell' : 'detail',
    tag: `${tag}:CRT`,
  });

  const marqGeo = hasAtlas
    ? createAtlasRowPlaneGeometry(0.78, 0.22, binding.atlasRow!, binding.atlasTotalRows!)
    : new THREE.PlaneGeometry(0.78, 0.22);
  intKit.addStaticGeometry(marqGeo, binding.marqueeMat, faceX, baseY + 1.82, faceZ, {
    rotY,
    castShadow: false,
    receiveShadow: false,
    tier: isHero ? 'shell' : 'detail',
    tag: `${tag}:Marquee`,
  });

  // Thin vertical neon edge trims on hero cabinets
  if (isHero) {
    const trimX = x + cabD * 0.5 + 0.01;
    intKit.placeBoxOn(0.03, cabH - 0.08, 0.03, trimX, baseY + 0.04, z - cabW * 0.5 - 0.01, neonTrimMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'shell',
    });
    intKit.placeBoxOn(0.03, cabH - 0.08, 0.03, trimX, baseY + 0.04, z + cabW * 0.5 + 0.01, neonTrimMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'shell',
    });
    // Glowing standing-pad strip on carpet in front of playable cabinet
    intKit.placeBoxOn(0.06, 0.02, 0.96, x + 1.15, baseY + 0.02, z, neonTrimMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'detail',
    });
  }
}

/**
 * Builds the walkable 1980s Neon Arcade Hall ("PIXEL PALACE '86") in Block SW (Coral Suites SE corner),
 * complete with 3 playable live-CRT Hero Cabinets, 10 decorative cabinets, live Highscore Wall,
 * Token/Prize Counter, animated 80s NPCs, Portal Culling group, and Camera/Zone volumes.
 */
export function buildArcadeHall(ctx: ArcadeHallBuildContext): ArcadeHallHandle {
  const controller = new ArcadeCabinetController(ctx.arcadeHooks);
  const kit = new WorldBuilder(ctx, 'Arcade-PixelPalace');
  const intKit = new WorldBuilder(ctx, 'Arcade-PixelPalace:Interior', kit.group);
  const mats = getSharedMaterials();
  const npcs: AnimatedCharacter[] = [];

  // Register smooth indoor 3rd-person camera framing & zone name
  ctx.cameraZones?.push({
    id: 'pixel-palace-arcade',
    minX: ARCADE_INT_MIN_X - 0.2,
    maxX: ARCADE_MAX_X + 0.2,
    minZ: ARCADE_INT_MIN_Z - 0.2,
    maxZ: ARCADE_INT_MAX_Z + 0.2,
    maxPlayerY: ARCADE_CEIL_Y - 0.25,
    distance: 2.85,
    height: 1.72,
    maxCamY: ARCADE_CEIL_Y - 0.65,
    yLift: 0.16,
    blendSpeed: 7.5,
    minClipDist: 0.65,
    clipPad: 0.28,
  });

  ctx.zoneVolumes?.push({
    minX: ARCADE_INT_MIN_X - 0.3,
    maxX: ARCADE_MAX_X + 0.4,
    minZ: ARCADE_INT_MIN_Z - 0.3,
    maxZ: ARCADE_INT_MAX_Z + 0.3,
    priority: 25,
    resolveName: () => "Pixel Palace '86 — Neon Arcade",
  });

  // Materials
  const facadeMat = createWallMaterial({
    map: getStuccoTexture('#2b1a4a', 8601, 4, 2),
    roughness: 0.78,
  });
  const facadeTrimMat = getSolidMaterial(0x1b1233, 0.68, 0.12);
  const interiorWallMat = getSolidMaterial(0x160f2b, 0.84, 0.06);
  const ceilingMat = getSolidMaterial(0x0c081a, 0.9, 0.04);
  const neonPinkMat = createNeonMaterial(0xff3e9d, 1.48);
  const neonCyanMat = createNeonMaterial(0x2cf6ff, 1.45);
  const neonGoldMat = createNeonMaterial(0xfacc15, 1.38);

  const carpetMat = new THREE.MeshStandardMaterial({
    map: getArcadeCarpetTexture(),
    roughness: 0.9,
    metalness: 0.02,
    emissive: new THREE.Color(0x1a0e36),
    emissiveIntensity: 0.18, // <= 0.35 bloom safety for large surfaces
  });

  const extW = ARCADE_MAX_X - ARCADE_MIN_X; // 36
  const extD = ARCADE_MAX_Z - ARCADE_MIN_Z; // 36
  const rearDepthX = ARCADE_INT_MIN_X - ARCADE_MIN_X; // 8
  const wallH = ARCADE_CEIL_Y - ARCADE_BASE_Y; // 4.88
  const intW = ARCADE_INT_MAX_X - ARCADE_INT_MIN_X; // 27.4
  const intD = ARCADE_INT_MAX_Z - ARCADE_INT_MIN_Z; // 30.0
  const intMidX = (ARCADE_INT_MIN_X + ARCADE_INT_MAX_X) * 0.5;
  const intMidZ = ARCADE_CENTER_Z;

  // === EXTERIOR SHELL ===
  // Solid rear service core (West side x ∈ [-54, -46])
  kit.placeBoxOn(
    rearDepthX,
    ARCADE_ROOF_Y - ARCADE_BASE_Y,
    extD,
    ARCADE_MIN_X + rearDepthX * 0.5,
    ARCADE_BASE_Y,
    ARCADE_CENTER_Z,
    [facadeMat, facadeMat, mats.roof, mats.roof, facadeMat, facadeMat],
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'arcade-rear-core' }
  );

  // North & South solid flank walls (wrapping interior from x = -46 to -18)
  const flankLenX = ARCADE_MAX_X - ARCADE_INT_MIN_X; // 28
  const flankMidX = (ARCADE_INT_MIN_X + ARCADE_MAX_X) * 0.5;
  const northThickZ = ARCADE_INT_MIN_Z - ARCADE_MIN_Z; // 3.0
  const southThickZ = ARCADE_MAX_Z - ARCADE_INT_MAX_Z; // 3.0

  kit.placeBoxOn(
    flankLenX,
    wallH,
    northThickZ,
    flankMidX,
    ARCADE_BASE_Y,
    ARCADE_MIN_Z + northThickZ * 0.5,
    facadeMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'arcade-north-wall' }
  );
  kit.placeBoxOn(
    flankLenX,
    wallH,
    southThickZ,
    flankMidX,
    ARCADE_BASE_Y,
    ARCADE_INT_MAX_Z + southThickZ * 0.5,
    facadeMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'arcade-south-wall' }
  );

  // East Front Facade (x = -18.6 .. -18.0) with 6m wide open entrance (z ∈ [77, 83])
  // Bounded strictly between ARCADE_INT_MIN_Z and ARCADE_INT_MAX_Z to avoid corner overlap with flank walls
  const frontThickX = 0.6;
  const frontMidX = ARCADE_MAX_X - frontThickX * 0.5;
  const northFrontZ = ARCADE_DOOR_Z_MIN - ARCADE_INT_MIN_Z; // 12
  const southFrontZ = ARCADE_INT_MAX_Z - ARCADE_DOOR_Z_MAX; // 12

  kit.placeBoxOn(
    frontThickX,
    wallH,
    northFrontZ,
    frontMidX,
    ARCADE_BASE_Y,
    ARCADE_INT_MIN_Z + northFrontZ * 0.5,
    facadeMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'arcade-front-north' }
  );
  kit.placeBoxOn(
    frontThickX,
    wallH,
    southFrontZ,
    frontMidX,
    ARCADE_BASE_Y,
    ARCADE_DOOR_Z_MAX + southFrontZ * 0.5,
    facadeMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'arcade-front-south' }
  );
  // Lintel above open entrance doorway
  const lintelH = ARCADE_CEIL_Y - (ARCADE_BASE_Y + ARCADE_DOOR_HEIGHT);
  kit.placeBoxOn(
    frontThickX,
    lintelH,
    ARCADE_DOOR_Z_MAX - ARCADE_DOOR_Z_MIN,
    frontMidX,
    ARCADE_BASE_Y + ARCADE_DOOR_HEIGHT,
    ARCADE_CENTER_Z,
    facadeTrimMat,
    { collidePlayer: true, collideVehicle: true, cameraBlock: true, tag: 'arcade-door-lintel' }
  );

  // Upper 2nd-story Art-Deco marquee shell (starts >= 0.12m above interior ceiling)
  const upperBottomY = ARCADE_CEIL_Y + 0.12;
  const upperH = ARCADE_ROOF_Y - upperBottomY;
  kit.placeBoxOn(
    flankLenX,
    upperH,
    extD,
    flankMidX,
    upperBottomY,
    ARCADE_CENTER_Z,
    [facadeMat, facadeMat, mats.roof, mats.roof, facadeMat, facadeMat],
    { collideVehicle: true, cameraBlock: true, tag: 'arcade-upper-shell' }
  );

  // Cantilevered entrance awning & glowing "PIXEL PALACE '86" marquee sign
  kit.placeBoxOn(
    2.2,
    0.28,
    14.0,
    ARCADE_MAX_X + 1.1,
    ARCADE_BASE_Y + ARCADE_DOOR_HEIGHT + 0.1,
    ARCADE_CENTER_Z,
    facadeTrimMat,
    { castShadow: true, cameraBlock: false, tier: 'detail', tag: 'arcade-awning' }
  );
  kit.placeBoxOn(
    0.08,
    0.08,
    14.0,
    ARCADE_MAX_X + 2.22,
    ARCADE_BASE_Y + ARCADE_DOOR_HEIGHT + 0.2,
    ARCADE_CENTER_Z,
    neonPinkMat,
    { castShadow: false, tier: 'detail' }
  );

  // Giant neon facade sign facing Central Ave (+X)
  const signTex = getArcadeFacadeSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: signTex,
    emissiveIntensity: 1.25,
    roughness: 0.3,
  });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 3.2), signMat);
  signMesh.position.set(ARCADE_MAX_X + 0.12, upperBottomY + upperH * 0.52, ARCADE_CENTER_Z);
  signMesh.rotation.y = Math.PI * 0.5;
  signMesh.name = 'ArcadeFacadeSign';
  kit.group.add(signMesh);

  // Exterior neon horizontal accent tubes along roofline
  kit.placeBoxOn(0.1, 0.1, extD + 0.2, ARCADE_MAX_X + 0.08, ARCADE_ROOF_Y - 0.22, ARCADE_CENTER_Z, neonCyanMat, {
    castShadow: false,
    tier: 'detail',
  });
  kit.placeBoxOn(extW + 0.2, 0.1, 0.1, ARCADE_CENTER_X, ARCADE_ROOF_Y - 0.22, ARCADE_MAX_Z + 0.08, neonPinkMat, {
    castShadow: false,
    tier: 'detail',
  });

  // === WALKABLE INTERIOR ===
  // Carpet floor slab (0.08m above sidewalk to prevent Z-fighting, receiveShadow = false)
  intKit.placeBoxOn(intW, 0.08, intD, intMidX, ARCADE_BASE_Y, intMidZ, carpetMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag: 'arcade-floor',
  });

  // Dark acoustic ceiling slab
  intKit.placeBoxOn(intW, 0.1, intD, intMidX, ARCADE_CEIL_Y - 0.1, intMidZ, ceilingMat, {
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
    tier: 'shell',
  });

  // Inner dark wall linings (0.06m inset so zero coplanar faces with exterior)
  intKit.placeBoxOn(0.1, wallH - 0.2, intD - 0.1, ARCADE_INT_MIN_X + 0.06, ARCADE_FLOOR_Y, intMidZ, interiorWallMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });

  // Overhead neon ceiling light strips (thin tubes > 1.0 bloom, no new Three.js lights)
  for (let i = 0; i < 4; i++) {
    const lx = ARCADE_INT_MIN_X + 4.5 + i * 6.5;
    const stripMat = i % 2 === 0 ? neonCyanMat : neonPinkMat;
    intKit.placeBoxOn(0.12, 0.06, intD - 6.0, lx, ARCADE_CEIL_Y - 0.18, intMidZ, stripMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'shell',
    });
  }

  // === 3 PLAYABLE HERO CABINETS ===
  for (const spec of HERO_CABINETS) {
    const marqueeTex = getCabinetMarqueeTexture(spec.id, spec.title, spec.accentCss);
    const screenTex = controller.getScreenTexture(spec.id);
    const heroMarqueeMat = new THREE.MeshStandardMaterial({
      map: marqueeTex,
      emissive: new THREE.Color(spec.accentHex),
      emissiveMap: marqueeTex,
      emissiveIntensity: 0.95,
      roughness: 0.35,
    });
    const heroScreenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: screenTex,
      emissiveIntensity: 0.82,
      roughness: 0.22,
      metalness: 0.05,
    });
    placeArcadeCabinetMesh(
      intKit,
      spec.x,
      spec.z,
      '+X',
      spec.bodyHex,
      spec.accentHex,
      { marqueeMat: heroMarqueeMat, screenMat: heroScreenMat },
      true,
      `arcade-hero-${spec.id}`
    );

    const cabRef: ArcadeCabinetSpec = spec;
    ctx.interactables.push({
      id: `arcade-play-${cabRef.id}`,
      label: `[F] ${cabRef.title} spielen ($${ARCADE_COIN_COST})`,
      getLabel: () =>
        controller.isPlaying()
          ? `[F] ${cabRef.title} beenden`
          : `[F] ${cabRef.title} spielen ($${ARCADE_COIN_COST} · Rekord: ${controller.highscores.getTopScore(cabRef.id)})`,
      position: cabRef.interactPos.clone(),
      radius: 2.15,
      onInteract: () => controller.startCabinet(cabRef.id),
    });
  }

  // === 10 DECORATIVE RETRO CABINETS ALONG NORTH & SOUTH WALLS ===
  // Packed into 2 shared texture atlases (2 batched draw calls instead of 20 unbatched meshes & textures)
  const decoSpecs = [
    { title: 'VICE FIGHTER', accent: 0xff3e9d, accentCss: '#ff3e9d', body: 0x26143a },
    { title: 'MIAMI DRIFT', accent: 0x2cf6ff, accentCss: '#2cf6ff', body: 0x14263a },
    { title: 'CYBER KONG', accent: 0xfacc15, accentCss: '#facc15', body: 0x2a2012 },
    { title: 'LASER QUEST', accent: 0x4ade80, accentCss: '#4ade80', body: 0x132b22 },
    { title: 'NEON NINJA', accent: 0xa855f7, accentCss: '#a855f7', body: 0x221438 },
  ];
  const decoMarqueeAtlasTex = getDecoMarqueeAtlasTexture(decoSpecs);
  const decoScreenAtlasTex = getDecoScreenAtlasTexture(decoSpecs);
  const decoMarqueeAtlasMat = new THREE.MeshStandardMaterial({
    map: decoMarqueeAtlasTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: decoMarqueeAtlasTex,
    emissiveIntensity: 0.92,
    roughness: 0.35,
  });
  const decoScreenAtlasMat = new THREE.MeshStandardMaterial({
    map: decoScreenAtlasTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: decoScreenAtlasTex,
    emissiveIntensity: 0.68,
    roughness: 0.22,
    metalness: 0.05,
  });

  // 5 along North wall (facing +Z)
  for (let i = 0; i < 5; i++) {
    const d = decoSpecs[i];
    const cx = -41.5 + i * 4.4;
    const cz = ARCADE_INT_MIN_Z + 0.9;
    placeArcadeCabinetMesh(
      intKit,
      cx,
      cz,
      '+Z',
      d.body,
      d.accent,
      {
        marqueeMat: decoMarqueeAtlasMat,
        screenMat: decoScreenAtlasMat,
        atlasRow: i,
        atlasTotalRows: decoSpecs.length,
      },
      false,
      `arcade-deco-n-${i}`
    );
  }

  // 5 along South-West wall (facing -Z)
  for (let i = 0; i < 5; i++) {
    const specIdx = (i + 2) % decoSpecs.length;
    const d = decoSpecs[specIdx];
    const cx = -42.0 + i * 2.4;
    const cz = ARCADE_INT_MAX_Z - 0.9;
    placeArcadeCabinetMesh(
      intKit,
      cx,
      cz,
      '-Z',
      d.body,
      d.accent,
      {
        marqueeMat: decoMarqueeAtlasMat,
        screenMat: decoScreenAtlasMat,
        atlasRow: specIdx,
        atlasTotalRows: decoSpecs.length,
      },
      false,
      `arcade-deco-s-${i}`
    );
  }

  // === LIVE HIGHSCORE WALL LEADERBOARD (West Back Wall, facing +X) ===
  const boardMat = new THREE.MeshStandardMaterial({
    map: controller.leaderboardBoard.texture,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: controller.leaderboardBoard.texture,
    emissiveIntensity: 0.78,
    roughness: 0.3,
  });
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.4), boardMat);
  boardMesh.position.set(ARCADE_INT_MIN_X + 0.18, ARCADE_FLOOR_Y + 2.45, ARCADE_CENTER_Z);
  boardMesh.rotation.y = Math.PI * 0.5;
  boardMesh.name = 'ArcadeHighscoreBoard';
  intKit.group.add(boardMesh);

  // Retro posters flanking the highscore board
  const poster1 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.2),
    new THREE.MeshStandardMaterial({
      map: getArcadePosterTexture('outrun', 'TURBO 86', 'SUNSET EDITION', '#ff3e9d', '#2cf6ff'),
      roughness: 0.5,
    })
  );
  poster1.position.set(ARCADE_INT_MIN_X + 0.18, ARCADE_FLOOR_Y + 2.3, ARCADE_CENTER_Z - 6.2);
  poster1.rotation.y = Math.PI * 0.5;
  intKit.group.add(poster1);

  const poster2 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.2),
    new THREE.MeshStandardMaterial({
      map: getArcadePosterTexture('invaders', 'INVADERS', 'HIGHSCORE BONUS', '#4ade80', '#facc15'),
      roughness: 0.5,
    })
  );
  poster2.position.set(ARCADE_INT_MIN_X + 0.18, ARCADE_FLOOR_Y + 2.3, ARCADE_CENTER_Z + 6.2);
  poster2.rotation.y = Math.PI * 0.5;
  intKit.group.add(poster2);

  // === TOKEN & PRIZE COUNTER (South-East corner inside hall) ===
  const counterX = -24.5;
  const counterZ = ARCADE_INT_MAX_Z - 3.2;
  const counterMat = getSolidMaterial(0x1f1438, 0.55, 0.15);
  intKit.placeBoxOn(6.2, 1.05, 1.1, counterX, ARCADE_FLOOR_Y, counterZ, counterMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
    tag: 'arcade-prize-counter',
  });
  intKit.placeBoxOn(6.24, 0.05, 0.06, counterX, ARCADE_FLOOR_Y + 1.04, counterZ - 0.55, neonGoldMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  // === ANIMATED 80s NPCs (Attendant + 2 Arcade Players) ===
  const attendant = createCharacter(intKit.group, {
    x: counterX,
    y: ARCADE_FLOOR_Y,
    z: counterZ + 1.1,
    yaw: Math.PI,
    shirtHex: 0xff3e9d,
    innerTeeHex: 0x2cf6ff,
    pantsHex: 0x1e293b,
    skinHex: 0xf1c29b,
    hairHex: 0x2a1b12,
    hairStyle: 'wavy',
    bodyType: 'female',
    behavior: 'idleCounter',
    counterArmPose: true,
    phase: 0.4,
  });
  npcs.push(attendant);

  const gamer1 = createCharacter(intKit.group, {
    x: -37.1,
    y: ARCADE_FLOOR_Y,
    z: ARCADE_INT_MIN_Z + 2.0,
    yaw: Math.PI,
    shirtHex: 0x2cf6ff,
    pantsHex: 0x1f2937,
    skinHex: 0xd99b72,
    hairHex: 0x1c1410,
    hasGlasses: true,
    behavior: 'idleStanding',
    phase: 1.7,
  });
  npcs.push(gamer1);

  const gamer2 = createCharacter(intKit.group, {
    x: -28.3,
    y: ARCADE_FLOOR_Y,
    z: ARCADE_INT_MIN_Z + 2.0,
    yaw: Math.PI,
    shirtHex: 0xfacc15,
    pantsHex: 0x312e81,
    skinHex: 0xf2c8a4,
    hairHex: 0x5c3a21,
    hairStyle: 'ponytail',
    bodyType: 'female',
    behavior: 'idleStanding',
    phase: 3.1,
  });
  npcs.push(gamer2);

  // Flush both WorldBuilders for static batching & LOD compliance
  kit.flush();
  intKit.flush();

  return {
    interiorGroup: intKit.group,
    controller,
    setHooks(hooks: ArcadeHooks): void {
      controller.setHooks(hooks);
    },
    update(elapsed: number, _dt: number, playerPos: THREE.Vector3): void {
      controller.updateAttract(elapsed, playerPos);
      for (let i = 0; i < npcs.length; i++) {
        npcs[i].update(elapsed);
      }
    },
    dispose(): void {
      controller.dispose();
    },
  };
}
