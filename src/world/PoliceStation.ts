import * as THREE from 'three';
import type { AABB, PoliceStationHooks, WorldInteractable } from '../types';
import { SIDEWALK_HEIGHT } from './CityLayout';
import { getNeonSignTexture } from './Textures';
import { WorldBuilder, type BuildKitContext } from './kit/BuildKit';
import {
  createCanvas,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from './kit/MaterialLibrary';
import { buildCharacterRig, type CharacterRig } from './kit/CharacterFactory';
import { buildPoliceCruiser } from '../vehicles/PoliceCarBuilder';
import { buildPoliceEvidenceFloor } from './police/PoliceEvidenceFloor';

export const POLICE_STATION_CENTER_X = -36.5;
export const POLICE_STATION_CENTER_Z = 36.5;

/** Respawn position outside the PCPD Precinct front steps facing Central Street (+X). */
export const POLICE_STATION_RESPAWN = {
  x: -14.8,
  z: 36.5,
  yaw: -Math.PI * 0.5,
} as const;

/** Spawn position INSIDE Holding Cell 1 (Knast) facing the iron cell bars (+X). */
export const POLICE_JAIL_CELL_SPAWN = {
  x: -44.6,
  y: SIDEWALK_HEIGHT + 0.54,
  z: 29.2,
  yaw: -Math.PI * 0.5,
} as const;

export const JAIL_BAIL_PRICE = 150;

export type { PoliceStationHooks };

export interface PoliceStationHandle {
  readonly groundInteriorGroup: THREE.Group;
  readonly evidenceInteriorGroup: THREE.Group;
  startJailSentence(durationSec?: number): void;
  releaseFromJail(): void;
  setCellDoorClosed(closed: boolean, immediate?: boolean): void;
  isJailed(): boolean;
  getRemainingJailSec(): number;
  setHooks(hooks: PoliceStationHooks): void;
  update(elapsed: number, dt: number): void;
}

export interface PoliceStationBuildContext extends BuildKitContext {
  interactables: WorldInteractable[];
  policeStationHooks?: PoliceStationHooks;
}

function getPcpdBadgeTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-shield-emblem', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#14223b';
    ctx.fillRect(0, 0, 256, 256);

    // Golden 1980s police shield outline
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(128, 22);
    ctx.lineTo(212, 56);
    ctx.lineTo(198, 158);
    ctx.lineTo(128, 234);
    ctx.lineTo(58, 158);
    ctx.lineTo(44, 56);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#182947';
    ctx.beginPath();
    ctx.moveTo(128, 36);
    ctx.lineTo(198, 66);
    ctx.lineTo(186, 152);
    ctx.lineTo(128, 218);
    ctx.lineTo(70, 152);
    ctx.lineTo(58, 66);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd659';
    ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PCPD', 128, 114);

    ctx.fillStyle = '#38d6ff';
    ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('EST. 1986', 128, 156);

    return makeCanvasTexture(c);
  });
}

function getMugshotWallTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-mugshot-wall', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#eceef2';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#182947';
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PCPD BOOKING · PALM CITY POLICE', 256, 22);

    // Height measurement lines
    ctx.strokeStyle = '#94a3b8';
    ctx.fillStyle = '#334155';
    ctx.font = '700 13px monospace';
    ctx.textAlign = 'left';
    const heights = ['200 cm', '190 cm', '180 cm', '170 cm', '160 cm', '150 cm'];
    heights.forEach((label, idx) => {
      const y = 64 + idx * 32;
      ctx.lineWidth = idx % 2 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(494, y);
      ctx.stroke();
      ctx.fillText(label, 22, y - 6);
    });
    return makeCanvasTexture(c);
  });
}

function getWantedBoardTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-wanted-board', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#6b4c35';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#182947';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 498, 242);

    ctx.fillStyle = '#182947';
    ctx.fillRect(110, 18, 292, 34);
    ctx.fillStyle = '#ffd659';
    ctx.font = '900 18px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PALM CITY MOST WANTED', 256, 35);

    const cards = [
      { x: 42, title: 'GESUCHT', sub: 'RASER · $500' },
      { x: 196, title: 'GESUCHT', sub: 'BANKRAUB · $2500' },
      { x: 350, title: 'GESUCHT', sub: 'SCHMUGGEL · $1200' },
    ];
    for (const card of cards) {
      ctx.fillStyle = '#f8f4e8';
      ctx.fillRect(card.x, 68, 120, 152);
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 15px Arial, sans-serif';
      ctx.fillText(card.title, card.x + 60, 86);
      ctx.fillStyle = '#334155';
      ctx.fillRect(card.x + 22, 100, 76, 76);
      ctx.fillStyle = '#e2c2a2';
      ctx.beginPath();
      ctx.arc(card.x + 60, 130, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 10px Arial, sans-serif';
      ctx.fillText(card.sub, card.x + 60, 198);
    }
    return makeCanvasTexture(c);
  });
}

function getLobbyTileTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-lobby-tiles', () => {
    const [c, ctx] = createCanvas(256, 256);
    const step = 64;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        const dark = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = dark ? '#d7dce3' : '#aeb9c7';
        ctx.fillRect(x, y, step, step);
      }
    }
    const tex = makeCanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  });
}

/**
 * Builds the detailed, walkable Art Deco "PCPD — Palm City Police Department" Hero Precinct
 * with open double glass doors, booking lobby, animated Desk Sergeant, and 2 Holding Cells (Knast)
 * where arrested players actually serve a short sentence or pay bail to unlock the cell door.
 */
export function buildPoliceStation(ctx: PoliceStationBuildContext): PoliceStationHandle {
  const extWb = new WorldBuilder(ctx, 'PCPD-PoliceStation');
  const groundIntWb = new WorldBuilder(ctx, 'PCPD:GroundInterior', extWb.group);
  const evidenceIntWb = new WorldBuilder(ctx, 'PCPD:EvidenceInterior', extWb.group);
  let wb = extWb;
  const cx = POLICE_STATION_CENTER_X; // -36.5
  const cz = POLICE_STATION_CENTER_Z; // 36.5
  const baseY = SIDEWALK_HEIGHT;      // 0.18

  ctx.zoneVolumes?.push({
    minX: cx - 19.5,
    maxX: cx + 24.5,
    minZ: cz - 22.5,
    maxZ: cz + 19.5,
    priority: 20,
    resolveName: (wx, wy, wz) => {
      if (
        wy >= baseY + 4.6 &&
        wx >= cx - 13.7 &&
        wx <= cx + 12.3 &&
        wz >= cz - 12.7 &&
        wz <= cz + 12.7
      ) {
        return 'PCPD — 1. Stock (Asservatenkammer)';
      }
      if (wx >= cx - 13.7 && wx <= cx - 3.7 && wz >= cz - 12.5 && wz <= cz + 12.5) {
        return 'PCPD — Gefängniszelle (Knast)';
      }
      if (wx >= cx - 13.7 && wx <= cx + 12.3 && wz >= cz - 12.7 && wz <= cz + 12.7) {
        return 'PCPD — Polizeiwache (Lobby)';
      }
      return 'PCPD — Polizeiwache';
    },
  });

  // 1980s Miami municipal Art Deco palette
  const limestoneMat = getSolidMaterial(0xede7db, 0.76, 0.04);
  const creamAccentMat = getSolidMaterial(0xf7f3ea, 0.72, 0.04);
  const interiorWallMat = getSolidMaterial(0xdbe1e8, 0.84, 0.02);
  const cellConcreteMat = getSolidMaterial(0x8e97a4, 0.9, 0.03);
  const navyMat = getSolidMaterial(0x182947, 0.56, 0.14);
  const slateMat = getSolidMaterial(0x2b3648, 0.72, 0.12);
  const ironBarMat = getSolidMaterial(0x222831, 0.36, 0.78);
  const chromeMat = getSolidMaterial(0xdde3ec, 0.18, 0.88);
  const woodDeskMat = getSolidMaterial(0x6b4428, 0.58, 0.08);
  const goldTrimMat = getSolidMaterial(0xdcb44a, 0.35, 0.65);
  const stepMat = getSolidMaterial(0xcbd1db, 0.82, 0.03);
  const hedgeMat = getSolidMaterial(0x276749, 0.85, 0.02);
  const mattressMat = getSolidMaterial(0x3b6ea5, 0.86, 0.02);
  const pillowMat = getSolidMaterial(0xf1f5f9, 0.85, 0.02);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1a2a42,
    roughness: 0.12,
    metalness: 0.78,
    envMapIntensity: 1.4,
  });
  const doorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.42,
  });
  const lobbyFloorMat = new THREE.MeshStandardMaterial({
    map: getLobbyTileTexture(),
    roughness: 0.52,
    metalness: 0.06,
  });

  // Bloom-enabled thin light sources (0 extra Three.js lights)
  const cyanNeonMat = new THREE.MeshStandardMaterial({
    color: 0x38d6ff,
    emissive: 0x26c6ff,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  const redNeonMat = new THREE.MeshStandardMaterial({
    color: 0xff2b54,
    emissive: 0xff1e46,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const ceilingStripMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    emissive: 0xfff0d4,
    emissiveIntensity: 0.92,
    roughness: 0.3,
  });

  // ── 1. PLINTH & WALKABLE FRONT STAIRS ────────────────────────────────────────
  const plinthH = 0.54;
  const floorY = baseY + plinthH; // 0.72
  const groundH = 4.4;            // 4.4m interior ceiling height for 3rd-person camera
  const ceilY = floorY + groundH; // 5.12
  const mainX = cx - 1.0;         // -37.5 (building spans x ∈ [-50.5, -24.5], z ∈ [23.5, 49.5])
  const frontX = mainX + 13.0;    // -24.5

  const plinthCenterX = cx + 1.0;
  const plinthWidthX = 31.0;
  const plinthEastX = plinthCenterX + plinthWidthX * 0.5; // -20.0
  const stairDepth = 1.8;

  wb.placeBoxOn(plinthWidthX, plinthH, 29.0, plinthCenterX, baseY, cz, stepMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-plinth',
  });

  wb.addStairs({
    x: plinthEastX + stairDepth * 0.5, // West edge sits strictly flush on plinthEastX (-20.0)
    z: cz,
    climbDir: '-X',
    fromY: baseY,
    toY: floorY,
    width: 11.4,
    totalDepth: stairDepth,
    stepMat,
    lipMat: navyMat,
    tag: 'pcpd-steps',
  });

  // Entrance stone planters flanking the stairs
  for (const dz of [-7.6, 7.6]) {
    wb.placeBoxOn(1.8, 0.75, 3.2, frontX + 4.0, floorY, cz + dz, limestoneMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: false,
    });
    wb.placeBoxOn(1.4, 0.65, 2.7, frontX + 4.0, floorY + 0.75, cz + dz, hedgeMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
  }

  // ── 2. HOLLOW GROUND-FLOOR SHELL (WALKABLE INTERIOR) ─────────────────────────
  const wallT = 0.6;
  // North, South, and West perimeter walls
  wb.placeBoxOn(26.0, groundH, wallT, mainX, floorY, cz - 12.7, limestoneMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-wall-n',
  });
  wb.placeBoxOn(26.0, groundH, wallT, mainX, floorY, cz + 12.7, limestoneMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-wall-s',
  });
  wb.placeBoxOn(wallT, groundH, 26.0, mainX - 12.7, floorY, cz, limestoneMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-wall-w',
  });

  // East front wall split around the 4.4m wide open entrance doorway (z ∈ [34.3, 38.7])
  wb.placeBoxOn(wallT, groundH, 10.8, frontX - 0.3, floorY, cz - 7.6, limestoneMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-wall-en',
  });
  wb.placeBoxOn(wallT, groundH, 10.8, frontX - 0.3, floorY, cz + 7.6, limestoneMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-wall-es',
  });
  // Doorway lintel above the 3.6m tall entrance opening
  wb.placeBoxOn(wallT, 0.8, 4.4, frontX - 0.3, floorY + 3.6, cz, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: true,
  });

  // Wide-open double glass entrance doors (angled inward/outward so entrance is unmistakably open!)
  for (const side of [-1, 1]) {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(frontX - 0.1, floorY, cz + side * 2.12);
    doorPivot.rotation.y = side * 1.18; // Swung wide open
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.45, 1.95), doorGlassMat);
    leaf.position.set(0, 1.725, -side * 0.98);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 2.0), chromeMat);
    frameTop.position.set(0, 3.45, -side * 0.98);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.08), chromeMat);
    handle.position.set(0, 1.35, -side * 1.72);
    doorPivot.add(leaf, frameTop, handle);
    wb.group.add(doorPivot);
  }

  // Interior floor inlay (+0.02m) and ceiling slab (>= 0.08m below upper cornice, receiveShadow = false)
  wb.addFloorDecal(24.6, 24.4, mainX, floorY, cz, lobbyFloorMat);
  wb.addInteriorSlab(24.8, 0.12, 24.8, mainX, ceilY - 0.18, cz, interiorWallMat, false, 'pcpd-ceil');

  // Warm recessed ceiling light strips inside Lobby & Cellblock
  for (const lx of [mainX + 6.5, mainX + 1.5, mainX - 6.5]) {
    groundIntWb.placeBoxOn(0.45, 0.08, 16.0, lx, ceilY - 0.26, cz, ceilingStripMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
  }

  // ── 3. WALKABLE 1ST FLOOR (ASSERVATENKAMMER), 2ND FLOOR, TOWER & SIGNAGE ─────
  // 1st floor starts 0.12m above ground-floor interior ceiling (5.24) -> zero Z-fighting
  const firstFloorY = ceilY + 0.12; // 5.24
  const firstFloorH = 4.4;          // 5.24 -> 9.64 (4.4m headroom)
  const evidenceFloor = buildPoliceEvidenceFloor(
    extWb,
    groundIntWb,
    evidenceIntWb,
    ctx.interactables,
    mainX,
    cz,
    firstFloorY,
    firstFloorH,
    floorY
  );

  // 2nd floor solid upper shell starts 0.12m above 1st-floor ceiling (9.76) -> roof at 14.24
  const upperBaseY = firstFloorY;
  const secondFloorY = firstFloorY + firstFloorH + 0.12; // 9.76
  const secondFloorH = 4.48;
  const roofY = secondFloorY + secondFloorH;

  wb.placeBoxOn(26.0, secondFloorH, 26.0, mainX, secondFloorY, cz, limestoneMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'pcpd-upper',
  });
  wb.placeBoxOn(25.2, 0.24, 25.2, mainX, roofY, cz, slateMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
  });

  // Stepped Art Deco central tower + radio dispatch antenna mast
  wb.placeBoxOn(14.6, 5.0, 14.0, mainX, roofY + 0.1, cz, creamAccentMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-tower',
  });
  wb.placeBoxOn(15.2, 0.55, 14.6, mainX, roofY + 5.1, cz, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(0.22, 6.2, 0.22, mainX, roofY + 5.65, cz, chromeMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(0.32, 0.32, 0.32, mainX, roofY + 11.85, cz, redNeonMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Art Deco horizontal trim bands & vertical pilasters
  wb.placeBoxOn(26.7, 0.72, 26.7, mainX, roofY - 0.62, cz, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(26.4, 0.34, 26.4, mainX, upperBaseY - 0.1, cz, goldTrimMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(26.4, 0.26, 26.4, mainX, upperBaseY + 4.4, cz, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  const totalWallH = roofY - floorY;
  for (const dz of [-11.8, -5.8, 5.8, 11.8]) {
    wb.placeBoxOn(0.55, totalWallH - 0.7, 0.9, frontX + 0.18, floorY, cz + dz, creamAccentMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
  }
  for (const dx of [-11.6, -5.6, 0, 5.6, 11.6]) {
    wb.placeBoxOn(0.9, totalWallH - 0.7, 0.55, mainX + dx, floorY, cz - 13.18, creamAccentMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
  }

  // Grand East entrance portico + golden PCPD shield medallion
  wb.placeBoxOn(3.8, 0.65, 12.2, frontX + 1.9, floorY + 4.2, cz, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: true,
  });
  wb.placeBoxOn(3.9, 0.16, 12.3, frontX + 1.9, floorY + 4.85, cz, goldTrimMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(0.12, 0.14, 12.1, frontX + 3.84, floorY + 4.45, cz, cyanNeonMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  for (const dz of [-5.0, -2.5, 2.5, 5.0]) {
    wb.placeBoxOn(0.7, 4.2, 0.7, frontX + 3.1, floorY, cz + dz, creamAccentMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'pcpd-pillar',
    });
  }

  // Golden PCPD Shield emblem centered above portico
  const badgeMat = new THREE.MeshStandardMaterial({
    map: getPcpdBadgeTexture(),
    roughness: 0.32,
    metalness: 0.35,
  });
  const badgeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 2.2), badgeMat);
  badgeMesh.position.set(frontX + 3.82, floorY + 6.1, cz);
  wb.group.add(badgeMesh);

  // Glowing "EINGANG" transom sign above open double doors
  const entryTex = getNeonSignTexture('PCPD REVIER', 'EINGANG · 24H', '#38d6ff', '#ffd659');
  const entrySignMat = new THREE.MeshStandardMaterial({
    map: entryTex,
    emissiveMap: entryTex,
    emissive: new THREE.Color(0x38d6ff),
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const entrySign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 4.6), entrySignMat);
  entrySign.position.set(frontX + 0.14, floorY + 3.92, cz);
  wb.group.add(entrySign);

  // Upper floor recessed windows (East & North) + ground floor lobby windows flanking entrance
  for (const dz of [-8.8, 8.8]) {
    wb.addRecessedWindow({
      x: frontX + 0.04,
      y: floorY + 2.2,
      z: cz + dz,
      width: 3.4,
      height: 2.4,
      facing: '+X',
      frameMat: navyMat,
      glassMat,
      sillMat: slateMat,
      hasMullion: true,
    });
  }
  for (const floorWinY of [upperBaseY + 2.1, upperBaseY + 6.5]) {
    for (const dz of [-8.8, -2.8, 2.8, 8.8]) {
      wb.addRecessedWindow({
        x: frontX + 0.04,
        y: floorWinY,
        z: cz + dz,
        width: 3.1,
        height: 2.3,
        facing: '+X',
        frameMat: navyMat,
        glassMat,
        sillMat: slateMat,
        hasMullion: true,
      });
    }
    for (const dx of [-8.6, -2.8, 2.8, 8.6]) {
      wb.addRecessedWindow({
        x: mainX + dx,
        y: floorWinY,
        z: cz - 13.04,
        width: 3.1,
        height: 2.3,
        facing: '-Z',
        frameMat: navyMat,
        glassMat,
        sillMat: slateMat,
        hasMullion: true,
      });
    }
  }

  // Thin vertical red & cyan neon beacons + main PCPD rooftop signs
  for (const dz of [-6.9, 6.9]) {
    wb.placeBoxOn(
      0.18,
      4.4,
      0.18,
      mainX + 7.42,
      roofY + 0.45,
      cz + dz,
      dz < 0 ? redNeonMat : cyanNeonMat,
      { collidePlayer: false, collideVehicle: false, cameraBlock: false }
    );
  }
  const pcpdSignTex = getNeonSignTexture('PCPD', 'PALM CITY POLICE', '#26c6ff', '#ff3b6b');
  const signMat = new THREE.MeshStandardMaterial({
    map: pcpdSignTex,
    emissiveMap: pcpdSignTex,
    emissive: new THREE.Color(0x4fd8ff),
    emissiveIntensity: 1.55,
    roughness: 0.25,
  });
  const eastSign = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 10.4), signMat);
  eastSign.position.set(mainX + 7.45, roofY + 2.6, cz);
  wb.group.add(eastSign);
  const northSign = new THREE.Mesh(new THREE.BoxGeometry(10.4, 2.6, 0.28), signMat);
  northSign.position.set(mainX, roofY + 2.6, cz - 7.15);
  wb.group.add(northSign);

  // ── 4. WALKABLE LOBBY INTERIOR (BOOKING DESK, MUGSHOT WALL, BENCHES) ─────────
  wb = groundIntWb;
  // Booking desk on North side of lobby (x = -31.5, z = 28.5)
  wb.placeBoxOn(6.2, 1.15, 1.1, mainX + 6.0, floorY, cz - 7.6, woodDeskMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
    tag: 'pcpd-desk',
  });
  wb.placeBoxOn(6.35, 0.12, 1.25, mainX + 6.0, floorY + 1.15, cz - 7.6, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  // Retro 80s CRT computer on booking desk
  wb.placeBoxOn(0.55, 0.48, 0.48, mainX + 7.6, floorY + 1.27, cz - 7.6, creamAccentMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(0.42, 0.34, 0.04, mainX + 7.6, floorY + 1.35, cz - 7.35, cyanNeonMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Animated Desk Sergeant behind the booking counter
  const sergeant: CharacterRig = buildCharacterRig({
    shirtHex: 0x1b345c,
    accentHex: 0xeab308,
    pantsHex: 0x121f38,
    skinHex: 0xdca583,
    hairHex: 0x2a1b14,
    capHex: 0x162642,
    hasGlasses: true,
    hasBeard: true,
    counterArmPose: true,
  });
  sergeant.root.position.set(mainX + 5.6, floorY, cz - 9.1);
  sergeant.root.rotation.y = 0;
  wb.group.add(sergeant.root);

  // Mugshot Height Chart Wall & Most Wanted Bulletin Board
  const mugshotMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.3),
    new THREE.MeshStandardMaterial({ map: getMugshotWallTexture(), roughness: 0.6 })
  );
  mugshotMesh.position.set(mainX + 5.8, floorY + 2.35, cz - 12.35);
  wb.group.add(mugshotMesh);

  const wantedBoardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.3),
    new THREE.MeshStandardMaterial({ map: getWantedBoardTexture(), roughness: 0.72 })
  );
  wantedBoardMesh.position.set(mainX + 6.0, floorY + 2.25, cz + 12.35);
  wantedBoardMesh.rotation.y = Math.PI;
  wb.group.add(wantedBoardMesh);

  // Sittable waiting bench on South side of lobby
  const benchX = mainX + 6.0;
  const benchZ = cz + 9.4;
  wb.placeBoxOn(4.4, 0.52, 0.78, benchX, floorY, benchZ, woodDeskMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
  });
  ctx.interactables.push({
    id: 'pcpd-lobby-bench',
    label: '[F] Hinsetzen — PCPD Wartebank',
    position: new THREE.Vector3(benchX, floorY + 0.6, benchZ - 0.5),
    radius: 2.4,
    seat: {
      seatPosition: new THREE.Vector3(benchX, floorY + 0.54, benchZ),
      facingYaw: Math.PI,
      lateralHalfWidth: 1.6,
      exitPosition: new THREE.Vector3(benchX, floorY, benchZ - 1.35),
    },
  });

  // ── 5. CELLBLOCK / KNAST (WEST WING: 2 HOLDING CELLS) ────────────────────────
  // Partition wall at x = -37.2 with 5.0m wide open archway (z ∈ [34.0, 39.0])
  const cellWallX = mainX + 0.3; // -37.2
  wb.placeBoxOn(0.5, groundH, 10.2, cellWallX, floorY, cz - 7.6, cellConcreteMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-cellblock-n',
  });
  wb.placeBoxOn(0.5, groundH, 10.2, cellWallX, floorY, cz + 7.6, cellConcreteMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-cellblock-s',
  });
  wb.placeBoxOn(0.5, 0.85, 5.0, cellWallX, floorY + 3.55, cz, navyMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: true,
  });

  const cellSignTex = getNeonSignTexture('ZELLENTRAKT', 'PCPD KNAST', '#ff3b6b', '#38d6ff');
  const cellSignMat = new THREE.MeshStandardMaterial({
    map: cellSignTex,
    emissiveMap: cellSignTex,
    emissive: new THREE.Color(0xff4c75),
    emissiveIntensity: 1.3,
    roughness: 0.25,
  });
  const cellSign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 3.8), cellSignMat);
  cellSign.position.set(cellWallX + 0.33, floorY + 3.92, cz);
  wb.group.add(cellSign);

  // Dividing concrete walls between Cell 1 (North), Corridor, and Cell 2 (South)
  // Cell 1 spans x ∈ [-49.8, -40.5], z ∈ [24.2, 33.8]
  // Cell 2 spans x ∈ [-49.8, -40.5], z ∈ [39.2, 48.8]
  const barX = mainX - 3.0; // -40.5
  wb.placeBoxOn(9.5, groundH, 0.45, mainX - 7.8, floorY, cz - 2.7, cellConcreteMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-cell1-south',
  });
  wb.placeBoxOn(9.5, groundH, 0.45, mainX - 7.8, floorY, cz + 2.7, cellConcreteMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-cell2-north',
  });

  // Iron prison bars for Cell 1 (static bars on z ∈ [24.4 .. 30.8], sliding door on z ∈ [30.9 .. 33.4])
  const barGeo = new THREE.CylinderGeometry(0.035, 0.035, groundH - 0.15, 8);
  for (let z = cz - 12.1; z <= cz - 5.6; z += 0.34) {
    wb.addStaticGeometry(barGeo.clone(), ironBarMat, barX, floorY + groundH * 0.5, z, {
      castShadow: false,
      receiveShadow: false,
    });
  }
  // Horizontal rail + collider for static Cell 1 bars
  wb.placeBoxOn(0.14, 0.12, 6.7, barX, floorY + 1.8, cz - 8.85, ironBarMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
    tag: 'pcpd-cell1-bars',
  });
  ctx.colliders.push({
    minX: barX - 0.14,
    maxX: barX + 0.14,
    minY: floorY,
    maxY: ceilY,
    minZ: cz - 12.3,
    maxZ: cz - 5.5,
    tag: 'pcpd-cell1-bars-full',
  });

  // Animated Sliding Iron Cell Door for Cell 1 (z ∈ [31.0 .. 33.4], slides north along -Z when open!)
  const cellDoorGroup = new THREE.Group();
  const doorClosedZ = cz - 4.25; // 32.25
  const doorOpenZ = cz - 6.65;   // 29.85 (slid cleanly behind static bars)
  cellDoorGroup.position.set(barX, floorY, doorOpenZ);
  for (let dz = -1.05; dz <= 1.05; dz += 0.3) {
    const b = new THREE.Mesh(barGeo, ironBarMat);
    b.position.set(0, groundH * 0.5, dz);
    cellDoorGroup.add(b);
  }
  const doorRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.4), ironBarMat);
  doorRailTop.position.set(0, groundH - 0.25, 0);
  const doorRailMid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.4), ironBarMat);
  doorRailMid.position.set(0, 1.5, 0);
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.26), goldTrimMat);
  lockBox.position.set(0, 1.35, 0.95);
  cellDoorGroup.add(doorRailTop, doorRailMid, lockBox);
  wb.group.add(cellDoorGroup);

  // Dynamic collider for Cell 1 door (moved vertically out of overlap when door is open)
  const cellDoorCollider: AABB = {
    minX: barX - 0.16,
    maxX: barX + 0.16,
    minY: -50,
    maxY: -49,
    minZ: cz - 5.55,
    maxZ: cz - 2.9,
    tag: 'pcpd-cell1-door',
  };
  ctx.colliders.push(cellDoorCollider);

  // Cell 1 Furnishings (steel bunk bed + stainless toilet)
  wb.placeBoxOn(2.3, 0.55, 1.05, mainX - 10.6, floorY, cz - 10.6, ironBarMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(2.15, 0.18, 0.95, mainX - 10.6, floorY + 0.55, cz - 10.6, mattressMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(0.45, 0.12, 0.72, mainX - 11.4, floorY + 0.73, cz - 10.6, pillowMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(0.65, 0.62, 0.65, mainX - 11.4, floorY, cz - 4.2, chromeMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Cell 2 (South Cell — permanently locked with animated 80s inmate behind bars!)
  for (let z = cz + 3.0; z <= cz + 12.1; z += 0.34) {
    wb.addStaticGeometry(barGeo.clone(), ironBarMat, barX, floorY + groundH * 0.5, z, {
      castShadow: false,
      receiveShadow: false,
    });
  }
  wb.placeBoxOn(0.14, 0.12, 9.4, barX, floorY + 1.8, cz + 7.55, ironBarMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });
  ctx.colliders.push({
    minX: barX - 0.14,
    maxX: barX + 0.14,
    minY: floorY,
    maxY: ceilY,
    minZ: cz + 2.9,
    maxZ: cz + 12.3,
    tag: 'pcpd-cell2-bars-full',
  });
  wb.placeBoxOn(2.3, 0.55, 1.05, mainX - 10.6, floorY, cz + 10.4, ironBarMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
  });
  wb.placeBoxOn(2.15, 0.18, 0.95, mainX - 10.6, floorY + 0.55, cz + 10.4, mattressMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Animated 80s Miami Vice Inmate inside Cell 2
  const inmate: CharacterRig = buildCharacterRig({
    shirtHex: 0xf97316, // Classic orange prison jumpsuit
    pantsHex: 0xea580c,
    skinHex: 0xc98f68,
    hairHex: 0x1a1512,
    shoeHex: 0x222226,
    hasBeard: true,
  });
  inmate.root.position.set(mainX - 6.8, floorY, cz + 7.2);
  inmate.root.rotation.y = Math.PI * 0.5;
  wb.group.add(inmate.root);

  barGeo.dispose();

  // Batch all static geometry into minimal draw-calls
  extWb.flush();
  groundIntWb.flush();
  evidenceIntWb.flush();

  // ── 6. TWO PARKED PCPD CRUISERS IN NORTH FORECOURT BAY ───────────────────────
  const bayPositions: Array<[number, number, number, string]> = [
    [cx - 6.5, cz - 17.0, Math.PI * 0.5, '86-HQ1'],
    [cx + 3.5, cz - 17.0, Math.PI * 0.5, '86-HQ2'],
  ];
  for (const [bx, bz, byaw, unit] of bayPositions) {
    const parked = buildPoliceCruiser(unit);
    parked.root.position.set(bx, baseY, bz);
    parked.root.rotation.y = byaw;
    ctx.scene.add(parked.root);
    ctx.colliders.push({
      minX: bx - 2.45,
      maxX: bx + 2.45,
      minY: baseY,
      maxY: baseY + 1.75,
      minZ: bz - 1.15,
      maxZ: bz + 1.15,
      tag: `pcpd-parked-${unit}`,
    });
    ctx.solidVehicleColliders.push({
      minX: bx - 2.45,
      maxX: bx + 2.45,
      minY: baseY,
      maxY: baseY + 1.75,
      minZ: bz - 1.15,
      maxZ: bz + 1.15,
      tag: `pcpd-parked-${unit}`,
    });
  }

  // ── 7. JAIL CELL STATE MACHINE & INTERACTABLE ────────────────────────────────
  let jailed = false;
  let jailTimer = 0;
  let doorClosed = false;
  let hooks: PoliceStationHooks | null = null;

  const setDoorLocked = (locked: boolean): void => {
    doorClosed = locked;
    if (locked) {
      cellDoorCollider.minY = floorY;
      cellDoorCollider.maxY = ceilY;
    } else {
      cellDoorCollider.minY = -50;
      cellDoorCollider.maxY = -49;
    }
  };

  ctx.interactables.push({
    id: 'pcpd-cell1-door',
    label: '[F] Zellentür bedienen',
    getLabel: () => {
      if (jailed) {
        const secs = Math.max(1, Math.ceil(jailTimer));
        return `[F] Kaution zahlen ($${JAIL_BAIL_PRICE}) · Haftzeit: ${secs}s`;
      }
      return doorClosed ? '[F] Zellentür öffnen (Zelle 1)' : '[F] Zellentür schließen (Zelle 1)';
    },
    position: new THREE.Vector3(barX, floorY + 1.2, doorClosedZ),
    radius: 2.8,
    onInteract: () => {
      if (jailed) {
        const paid = hooks?.onPayBail() ?? true;
        if (paid) {
          jailed = false;
          jailTimer = 0;
          setDoorLocked(false);
          hooks?.onCellDoorToggled?.(false);
        }
      } else {
        setDoorLocked(!doorClosed);
        hooks?.onCellDoorToggled?.(doorClosed);
      }
    },
  });

  const applyHooks = (nextHooks: PoliceStationHooks): void => {
    hooks = nextHooks;
    evidenceFloor.setHooks({
      onStealCash: nextHooks.onStealEvidenceCash,
      onStealAmmo: nextHooks.onStealEvidenceAmmo,
    });
  };
  if (ctx.policeStationHooks) {
    applyHooks(ctx.policeStationHooks);
  }

  return {
    groundInteriorGroup: groundIntWb.group,
    evidenceInteriorGroup: evidenceIntWb.group,
    startJailSentence(durationSec = 12): void {
      jailed = true;
      jailTimer = durationSec;
      setDoorLocked(true);
      cellDoorGroup.position.z = doorClosedZ;
    },
    releaseFromJail(): void {
      jailed = false;
      jailTimer = 0;
      setDoorLocked(false);
    },
    setCellDoorClosed(closed: boolean, immediate = false): void {
      setDoorLocked(closed);
      if (immediate) {
        cellDoorGroup.position.z = closed ? doorClosedZ : doorOpenZ;
      }
    },
    isJailed(): boolean {
      return jailed;
    },
    getRemainingJailSec(): number {
      return jailTimer;
    },
    setHooks: applyHooks,
    update(elapsed: number, dt: number): void {
      evidenceFloor.update(elapsed, dt);
      // Smoothly slide iron cell door
      const targetZ = doorClosed ? doorClosedZ : doorOpenZ;
      cellDoorGroup.position.z += (targetZ - cellDoorGroup.position.z) * Math.min(1, dt * 6.5);

      // Tick jail sentence countdown
      if (jailed) {
        jailTimer -= dt;
        if (jailTimer <= 0) {
          jailed = false;
          jailTimer = 0;
          setDoorLocked(false);
          hooks?.onJailReleased();
        }
      }

      // Subtle idle animations for Desk Sergeant & Cell 2 Inmate (skipped when culled / distant)
      if (!groundIntWb.group.visible) return;
      if (sergeant.shouldAnimateJoints) {
        sergeant.head.rotation.y = Math.sin(elapsed * 0.9) * 0.28;
        sergeant.torso.rotation.y = Math.sin(elapsed * 0.45) * 0.08;
      }

      if (inmate.lodTier < 2) {
        inmate.root.position.z = cz + 7.2 + Math.sin(elapsed * 0.7) * 1.4;
        if (inmate.shouldAnimateJoints) {
          inmate.head.rotation.y = Math.sin(elapsed * 1.4 + 1.2) * 0.35;
          const paceSwing = Math.cos(elapsed * 0.7) * 0.35;
          inmate.leftLeg.rotation.x = paceSwing;
          inmate.rightLeg.rotation.x = -paceSwing;
        }
      }
    },
  };
}
