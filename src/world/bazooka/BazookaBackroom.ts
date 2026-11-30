import * as THREE from 'three';
import type { AABB, CameraZoneVolume, GrabbableProp, WorldInteractable, WorldZoneVolume } from '../../types';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getCachedTexture,
  getFloorTileTexture,
  getSharedMaterials,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import { buildBazookaFreezerDetail } from './BazookaFreezerDetail';
import { buildBazookaBackroomCabinets } from './BazookaBackroomCabinets';

export interface BazookaBackroomDeps {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables?: WorldInteractable[];
  grabbables?: GrabbableProp[];
  cameraZones?: CameraZoneVolume[];
  zoneVolumes?: WorldZoneVolume[];
  onNotice?: (message: string) => void;
  minX: number; // 86.2
  maxX: number; // 93.2 (kitMinX)
  minZ: number; // 16.0 (z0)
  maxZ: number; // 30.0 (z1)
  baseY: number;
  lowerH: number;
  roofY: number;
  terracottaMat: THREE.Material;
  kitchenWallMat: THREE.Material;
}

export interface BazookaBackroomSyncHooks {
  onFreezerDoorToggled?: (open: boolean) => void;
  onVentCoverRemoved?: () => void;
  onCabinetToggled?: (id: 'bazooka-cab-north' | 'bazooka-cab-south', open: boolean) => void;
}

export interface BazookaBackroomHandle {
  readonly group: THREE.Group;
  setFreezerDoorOpen(open: boolean, immediate?: boolean): void;
  setVentCoverRemoved(removed: boolean): void;
  setCabinetOpen(id: 'bazooka-cab-north' | 'bazooka-cab-south', open: boolean, immediate?: boolean): void;
  setSyncHooks(hooks: BazookaBackroomSyncHooks): void;
  update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void;
}

function getBackroomSignTexture(
  key: string,
  text: string,
  bgHex: string,
  fgHex: string
): THREE.CanvasTexture {
  return getCachedTexture(`bazooka-backroom-sign-${key}`, () => {
    const [c, ctx] = createCanvas(256, 72);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 72);
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 64);
    ctx.fillStyle = fgHex;
    ctx.font = '900 28px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 38);
    return makeCanvasTexture(c);
  });
}

/**
 * Builds the partitioned rear interior of Bazooka Imbiss inside a portal-culled group:
 * - South half (z ∈ [21.4, 30.0]): Compact Backroom ("Bazooka Imbiss — Hinterzimmer")
 *   connected to the kitchen via a 1.70 m doorway at z ∈ [27.15, 28.85].
 * - North half (z ∈ [16.0, 21.4]): Walkable Walk-in Freezer ("Bazooka Imbiss — Kühlraum")
 *   with a swinging steel freezer door ([F] open/close from both sides + dynamic collider),
 *   frosted stainless walls, evaporator fan unit, and frozen supply racks.
 */
export function buildBazookaBackroom(deps: BazookaBackroomDeps): BazookaBackroomHandle {
  const {
    minX,
    maxX,
    minZ,
    maxZ,
    baseY,
    lowerH,
    roofY,
    terracottaMat,
    kitchenWallMat,
  } = deps;

  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'BazookaBackroomInterior';
  deps.scene.add(interiorGroup);
  const wb = new WorldBuilder(deps, 'Bazooka-Backroom', interiorGroup);
  const mats = getSharedMaterials();

  const roomW = maxX - minX; // 7.0
  const xMid = (minX + maxX) * 0.5;
  const floorY = baseY + 0.14;
  const wallT = 0.42;

  // Partition line between Walk-in Freezer (North) and compact Backroom (South)
  const freezerSplitZ = minZ + 5.4; // 21.4
  const freezerD = freezerSplitZ - minZ; // 5.4
  const backroomD = maxZ - freezerSplitZ; // 8.6
  const freezerMidZ = (minZ + freezerSplitZ) * 0.5;
  const backroomMidZ = (freezerSplitZ + maxZ) * 0.5;

  const backFloorMat = createWallMaterial({
    map: getFloorTileTexture('#b8b4aa', '#9f9b92', 4, 5),
    roughness: 0.72,
  });
  const freezerFloorMat = createWallMaterial({
    map: getFloorTileTexture('#c4d6e3', '#a3bac9', 4, 3),
    roughness: 0.42,
  });
  const backWallMat = createWallMaterial({
    color: 0xd9d2c4,
    emissive: 0xffe8c2,
    emissiveIntensity: 0.22,
    roughness: 0.74,
  });
  const freezerWallMat = createWallMaterial({
    color: 0xd8eaf5,
    emissive: 0xaad8ff,
    emissiveIntensity: 0.26,
    roughness: 0.38,
  });
  const shelfSteelMat = getSolidMaterial(0x525a66, 0.55, 0.55);
  const crateRedMat = getSolidMaterial(0xb91c1c, 0.75, 0.08);
  const crateBlueMat = getSolidMaterial(0x1d4ed8, 0.75, 0.08);
  const deskWoodMat = getSolidMaterial(0x6b442a, 0.76, 0.08);
  const freezerMetalMat = getSolidMaterial(0xcbd5e1, 0.3, 0.78);

  // Zones & 3rd-Person Camera Volume
  deps.zoneVolumes?.push(
    {
      minX: minX + 0.2,
      maxX: maxX - 0.1,
      minZ: minZ + 0.2,
      maxZ: freezerSplitZ - 0.1,
      priority: 26,
      resolveName: () => 'Bazooka Imbiss — Kühlraum (-18°C)',
    },
    {
      minX: minX + 0.2,
      maxX: maxX - 0.1,
      minZ: freezerSplitZ,
      maxZ: maxZ - 0.2,
      priority: 25,
      resolveName: () => 'Bazooka Imbiss — Hinterzimmer',
    }
  );

  deps.cameraZones?.push({
    id: 'bazooka-backroom',
    minX: minX - 0.1,
    maxX: maxX + 0.2,
    minZ: minZ - 0.1,
    maxZ: maxZ + 0.1,
    maxPlayerY: baseY + lowerH - 0.25,
    distance: 2.15,
    height: 1.6,
    maxCamY: 3.4,
    yLift: 0.14,
    blendSpeed: 8.5,
    minClipDist: 0.62,
    clipPad: 0.28,
  });

  // Separate Floor Slabs (Freezer icy tiles vs. Backroom warm tiles; receiveShadow = false)
  wb.addInteriorSlab(roomW - 0.2, 0.14, freezerD - 0.2, xMid, baseY, freezerMidZ, freezerFloorMat);
  wb.addInteriorSlab(roomW - 0.2, 0.14, backroomD - 0.2, xMid, baseY, backroomMidZ, backFloorMat);

  // Ceiling Slabs (cameraBlock = true)
  wb.placeBoxOn(roomW - 0.2, 0.16, freezerD - 0.2, xMid, baseY + lowerH - 0.16, freezerMidZ, freezerWallMat, {
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
  });
  wb.placeBoxOn(roomW - 0.2, 0.16, backroomD - 0.2, xMid, baseY + lowerH - 0.16, backroomMidZ, backWallMat, {
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
  });

  // Outer Perimeter Walls (West split into freezer/backroom colors, North freezer wall, South backroom wall)
  wb.placeBoxOn(wallT, lowerH, freezerD, minX + wallT * 0.5, baseY, freezerMidZ, [
    freezerWallMat, terracottaMat, terracottaMat, terracottaMat, terracottaMat, terracottaMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bazooka-freezer-wall-w',
  });
  wb.placeBoxOn(wallT, lowerH, backroomD, minX + wallT * 0.5, baseY, backroomMidZ, [
    backWallMat, terracottaMat, terracottaMat, terracottaMat, terracottaMat, terracottaMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bazooka-backroom-wall-w',
  });

  wb.placeBoxOn(roomW, lowerH, 0.52, xMid, baseY, minZ + 0.26, [
    terracottaMat, terracottaMat, terracottaMat, terracottaMat, freezerWallMat, terracottaMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bazooka-freezer-wall-n',
  });

  wb.placeBoxOn(roomW, lowerH, 0.45, xMid, baseY, maxZ - 0.225, [
    terracottaMat, terracottaMat, terracottaMat, terracottaMat, terracottaMat, backWallMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bazooka-backroom-wall-s',
  });

  // ============================================================================
  // Partition Wall between Walk-in Freezer (North) & Backroom (South) at z = 21.4
  // ============================================================================
  const fDoorMinX = minX + 2.8; // 89.0
  const fDoorW = 1.5;
  const fDoorMaxX = fDoorMinX + fDoorW; // 90.5
  const fDoorCenterX = (fDoorMinX + fDoorMaxX) * 0.5;
  const fDoorH = 2.4;
  const fWallT = 0.34;

  // West segment of freezer wall
  const fWestW = fDoorMinX - (minX + wallT);
  wb.placeBoxOn(fWestW, lowerH - 0.1, fWallT, minX + wallT + fWestW * 0.5, baseY + 0.05, freezerSplitZ, [
    freezerWallMat, freezerWallMat, freezerWallMat, freezerWallMat, backWallMat, freezerWallMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'bazooka-freezer-divider-w',
  });

  // East segment of freezer wall
  const fEastW = (maxX - 0.18) - fDoorMaxX;
  wb.placeBoxOn(fEastW, lowerH - 0.1, fWallT, fDoorMaxX + fEastW * 0.5, baseY + 0.05, freezerSplitZ, [
    freezerWallMat, freezerWallMat, freezerWallMat, freezerWallMat, backWallMat, freezerWallMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'bazooka-freezer-divider-e',
  });

  // Lintel above freezer door
  wb.placeBoxOn(fDoorW, lowerH - fDoorH - 0.1, fWallT, fDoorCenterX, baseY + fDoorH, freezerSplitZ, [
    freezerWallMat, freezerWallMat, freezerWallMat, freezerWallMat, backWallMat, freezerWallMat,
  ], {
    cameraBlock: true,
    castShadow: false,
    receiveShadow: false,
  });

  // Steel freezer doorframe + "KÜHLRAUM -18°C" sign + green LED
  wb.addBox(0.08, fDoorH, 0.38, fDoorMinX + 0.04, baseY + fDoorH * 0.5, freezerSplitZ, mats.chrome, { castShadow: false });
  wb.addBox(0.08, fDoorH, 0.38, fDoorMaxX - 0.04, baseY + fDoorH * 0.5, freezerSplitZ, mats.chrome, { castShadow: false });
  wb.addBox(fDoorW, 0.08, 0.38, fDoorCenterX, baseY + fDoorH - 0.04, freezerSplitZ, mats.chrome, { castShadow: false });

  const freezerSignMat = new THREE.MeshStandardMaterial({
    map: getBackroomSignTexture('freezer', 'KÜHLRAUM -18°C', '#0f2744', '#38bdf8'),
    roughness: 0.35,
  });
  wb.addBox(1.3, 0.3, 0.05, fDoorCenterX, baseY + fDoorH + 0.24, freezerSplitZ + 0.19, freezerSignMat, {
    castShadow: false,
  });
  wb.addBox(0.08, 0.08, 0.06, fDoorMaxX + 0.24, baseY + fDoorH - 0.12, freezerSplitZ + 0.19, createNeonMaterial(0x22ff66, 1.5), {
    castShadow: false,
  });

  // Animated Heavy Steel Walk-in Freezer Door (pivots outward into Backroom around West hinge)
  const freezerDoorPivot = new THREE.Group();
  freezerDoorPivot.name = 'Bazooka-FreezerDoor-Pivot';
  freezerDoorPivot.position.set(fDoorMinX + 0.06, floorY, freezerSplitZ + 0.08);
  const fLeafH = fDoorH - 0.18;
  const fLeafW = fDoorW - 0.16;
  const fDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(fLeafW, fLeafH, 0.12), freezerMetalMat);
  fDoorLeaf.position.set(fLeafW * 0.5, fLeafH * 0.5, 0);
  freezerDoorPivot.add(fDoorLeaf);
  const fHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.22), mats.chrome);
  fHandle.position.set(fLeafW - 0.16, 1.08, 0);
  freezerDoorPivot.add(fHandle);
  interiorGroup.add(freezerDoorPivot);

  // Dynamic collider for the walk-in freezer door
  const freezerDoorCollider: AABB = {
    minX: fDoorMinX,
    maxX: fDoorMaxX,
    minY: baseY,
    maxY: baseY + fDoorH,
    minZ: freezerSplitZ - 0.2,
    maxZ: freezerSplitZ + 0.2,
    tag: 'bazooka-freezer-door',
  };
  wb.addCollider(freezerDoorCollider);

  let freezerDoorOpen = false;
  let freezerDoorAmount = 0;
  let syncHooks: BazookaBackroomSyncHooks = {};

  deps.interactables?.push({
    id: 'bazooka-freezer-door-toggle',
    label: '[F] Kühlraum-Tür öffnen',
    getLabel: () => (freezerDoorOpen ? '[F] Kühlraum-Tür schließen' : '[F] Kühlraum-Tür öffnen'),
    position: new THREE.Vector3(fDoorCenterX, floorY + 1.1, freezerSplitZ),
    radius: 2.35,
    onInteract: () => {
      freezerDoorOpen = !freezerDoorOpen;
      syncHooks.onFreezerDoorToggled?.(freezerDoorOpen);
      deps.onNotice?.(
        freezerDoorOpen
          ? '❄️ Kühlraum-Tür geöffnet (-18°C).'
          : '❄️ Kühlraum-Tür geschlossen — luftdicht verriegelt.'
      );
    },
  });

  // ============================================================================
  // Shared Kitchen ↔ Backroom/Freezer Wall at x = maxX (93.2)
  // ============================================================================
  const doorMinZ = maxZ - 2.85; // 27.15
  const doorMaxZ = maxZ - 1.15; // 28.85
  const doorW = doorMaxZ - doorMinZ; // 1.70
  const doorMidZ = (doorMinZ + doorMaxZ) * 0.5;
  const doorH = 2.6;

  // North segment of partition wall (z = 16.52 .. 27.15)
  const northSegD = doorMinZ - (minZ + 0.52);
  wb.placeBoxOn(0.36, lowerH - 0.1, northSegD, maxX, baseY + 0.05, minZ + 0.52 + northSegD * 0.5, [
    kitchenWallMat, backWallMat, kitchenWallMat, kitchenWallMat, kitchenWallMat, kitchenWallMat,
  ], {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'bazooka-kitchen-backroom-divider-n',
  });

  // South segment of partition wall (z = 28.85 .. 29.55)
  const southSegD = (maxZ - 0.45) - doorMaxZ;
  if (southSegD > 0.1) {
    wb.placeBoxOn(0.36, lowerH - 0.1, southSegD, maxX, baseY + 0.05, doorMaxZ + southSegD * 0.5, [
      kitchenWallMat, backWallMat, kitchenWallMat, kitchenWallMat, kitchenWallMat, kitchenWallMat,
    ], {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      receiveShadow: false,
      tag: 'bazooka-kitchen-backroom-divider-s',
    });
  }

  // Lintel above kitchen↔backroom doorway
  wb.placeBoxOn(0.36, lowerH - doorH - 0.1, doorW, maxX, baseY + doorH, doorMidZ, kitchenWallMat, {
    cameraBlock: true,
    castShadow: false,
    receiveShadow: false,
  });

  // Door frame & "HINTERZIMMER" sign on kitchen side
  wb.addBox(0.4, doorH, 0.08, maxX, baseY + doorH * 0.5, doorMinZ + 0.04, mats.whiteTrim, { castShadow: false });
  wb.addBox(0.4, doorH, 0.08, maxX, baseY + doorH * 0.5, doorMaxZ - 0.04, mats.whiteTrim, { castShadow: false });
  wb.addBox(0.4, 0.08, doorW, maxX, baseY + doorH - 0.04, doorMidZ, mats.whiteTrim, { castShadow: false });

  const lagerSignMat = new THREE.MeshStandardMaterial({
    map: getBackroomSignTexture('lager', 'HINTERZIMMER', '#181a20', '#f5d428'),
    roughness: 0.4,
  });
  wb.addBox(0.06, 0.34, 1.32, maxX + 0.21, baseY + doorH + 0.26, doorMidZ, lagerSignMat, { castShadow: false });

  // ============================================================================
  // High-Detail Walk-in Freezer Furnishings (North Half: z ∈ [16.5, 21.1])
  // ============================================================================
  const freezerDetail = buildBazookaFreezerDetail({
    wb,
    interiorGroup,
    minX,
    maxX,
    minZ,
    freezerSplitZ,
    baseY,
    floorY,
    lowerH,
    fDoorMinX,
    fDoorW,
    fDoorH,
  });

  // ============================================================================
  // Compact Backroom Furnishings (South Half: z ∈ [21.6, 29.5])
  // ============================================================================
  wb.addBox(0.18, 0.06, 4.4, xMid + 0.2, baseY + lowerH - 0.2, backroomMidZ, mats.fluorStrip, {
    castShadow: false,
  });

  // 2 High-Detail Openable Industrial Steel Cabinets along West wall
  // (North Cabinet 2.00 m far right directly under Escape Vent; South Cabinet 1.85 m beside Desk)
  const shelfX = minX + 0.92;
  const northShelfZ = freezerSplitZ + 1.45; // 22.85 — far right, directly beneath the Escape Vent!
  const southCabinetZ = northShelfZ + 2.25; // 25.10 — right next to the North cabinet
  const northCabinetH = 2.0;
  const southCabinetH = 1.85;
  const cabinetTopY = floorY + northCabinetH;

  const backroomCabinets = buildBazookaBackroomCabinets({
    wb,
    interiorGroup,
    interactables: deps.interactables,
    onNotice: deps.onNotice,
    shelfX,
    floorY,
    northShelfZ,
    southCabinetZ,
    northCabinetH,
    southCabinetH,
  });

  // ============================================================================
  // Escape Ventilation Shaft & Removable Grate high on West Back Wall (far right, above North Cabinet)
  // ============================================================================
  const ventZ = northShelfZ;
  const ventY = cabinetTopY + 1.05; // ~3.19 m (eye/chest level when standing on top of North cabinet!)
  const ventW = 0.96;
  const ventH = 0.78;
  const wallInnerX = minX + wallT; // 86.62

  const ventMetalMat = getSolidMaterial(0x64748b, 0.42, 0.72);
  const ventDarkShaftMat = getSolidMaterial(0x0b0e14, 0.95, 0.05);

  // Dark recessed shaft opening & galvanized frame mounted on West wall
  wb.addBox(0.08, ventH - 0.08, ventW - 0.08, wallInnerX + 0.02, ventY, ventZ, ventDarkShaftMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.12, 0.06, ventW + 0.06, wallInnerX + 0.05, ventY + ventH * 0.5, ventZ, ventMetalMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.12, 0.06, ventW + 0.06, wallInnerX + 0.05, ventY - ventH * 0.5, ventZ, ventMetalMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.12, ventH, 0.06, wallInnerX + 0.05, ventY, ventZ - ventW * 0.5, ventMetalMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.12, ventH, 0.06, wallInnerX + 0.05, ventY, ventZ + ventW * 0.5, ventMetalMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Removable Slatted Vent Cover (Verblendung) — detaches and drops to floor as a GrabbableProp!
  const ventCoverGroup = new THREE.Group();
  ventCoverGroup.name = 'Bazooka-VentCover';
  const coverFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, ventH - 0.04, ventW - 0.04), mats.chrome);
  ventCoverGroup.add(coverFrame);
  const slatGeo = new THREE.BoxGeometry(0.055, 0.035, ventW - 0.14);
  for (let s = -2; s <= 2; s++) {
    const slat = new THREE.Mesh(slatGeo, ventMetalMat);
    slat.position.set(0.01, s * 0.125, 0);
    slat.rotation.z = 0.25;
    ventCoverGroup.add(slat);
  }
  ventCoverGroup.position.set(wallInnerX + 0.11, ventY, ventZ);
  interiorGroup.add(ventCoverGroup);

  let ventCoverRemoved = false;
  let playerOnCabinet = false;
  let ventCoverProp: GrabbableProp | null = null;

  const ventEscapeInteractable: WorldInteractable = {
    id: 'bazooka-vent-escape',
    label: '[F] Durch Lüftungsschacht aufs Dach entkommen',
    getLabel: () => {
      if (!ventCoverRemoved) return '';
      return playerOnCabinet
        ? '[F] Durch Lüftungsschacht aufs Dach entkommen'
        : '[F] Lüftungsschacht (zu hoch — klettere auf den Schrank!)';
    },
    position: new THREE.Vector3(wallInnerX + 0.45, ventY - 0.2, ventZ),
    radius: 0, // Activated once vent cover is removed
    targetPosition: new THREE.Vector3(minX + 2.8, roofY + 0.05, ventZ),
    targetYaw: Math.PI * 0.5,
    onInteract: () => {
      deps.onNotice?.('🪜 Durch den Lüftungsschacht aufs Bazooka-Dach entkommen!');
    },
  };

  const roofReturnInteractable: WorldInteractable = {
    id: 'bazooka-roof-vent-return',
    label: '[F] Durch Lüftungsschacht zurück ins Hinterzimmer',
    getLabel: () =>
      ventCoverRemoved ? '[F] Durch Lüftungsschacht zurück ins Hinterzimmer' : '',
    position: new THREE.Vector3(minX + 1.6, roofY + 0.7, ventZ),
    radius: 0, // Activated once vent cover is removed
    targetPosition: new THREE.Vector3(minX + 2.25, floorY + 0.05, ventZ),
    targetYaw: Math.PI * 0.5,
    onInteract: () => {
      deps.onNotice?.('🪜 Durch den Lüftungsschacht zurück ins Bazooka-Hinterzimmer geklettert.');
    },
  };

  const applyVentCoverRemoved = (fromRemote: boolean): void => {
    if (ventCoverRemoved) return;
    ventCoverRemoved = true;
    ventRemoveInteractable.radius = 0; // Disable so escape interactable takes priority immediately
    ventEscapeInteractable.radius = 2.45;
    roofReturnInteractable.radius = 2.45;
    if (deps.grabbables && !ventCoverProp) {
      ventCoverProp = {
        id: 'bazooka-vent-cover-prop',
        label: 'Lüftungsgitter',
        mesh: ventCoverGroup,
        grabRadius: 0.52,
        centerOffsetY: 0,
        velocity: new THREE.Vector3(1.4, 0.55, 0.25),
        angularVelocity: new THREE.Vector3(1.8, 0.6, -2.2),
        bounciness: 0.28,
        held: false,
        sleeping: false,
      };
      deps.grabbables.push(ventCoverProp);
    } else {
      ventCoverGroup.position.set(wallInnerX + 1.5, floorY + 0.05, ventZ);
      ventCoverGroup.rotation.z = Math.PI * 0.5;
    }
    if (!fromRemote) {
      syncHooks.onVentCoverRemoved?.();
    }
  };

  const ventRemoveInteractable: WorldInteractable = {
    id: 'bazooka-vent-remove-cover',
    label: '[F] Lüftungs-Verblendung entfernen',
    getLabel: () => {
      if (ventCoverRemoved) return '';
      return playerOnCabinet
        ? '[F] Lüftungs-Verblendung entfernen'
        : '[F] Lüftungsschacht (klettere erst auf den Schrank!)';
    },
    position: new THREE.Vector3(wallInnerX + 0.45, ventY - 0.2, ventZ),
    radius: 2.35,
    onInteract: () => {
      if (ventCoverRemoved) return;
      if (!playerOnCabinet) {
        deps.onNotice?.('🪜 Zu hoch! Springe erst über den Schreibtisch auf den Schrank.');
        return;
      }
      applyVentCoverRemoved(false);
      deps.onNotice?.('🔧 Lüftungs-Verblendung entfernt! Drücke nochmal [F] zum Einsteigen aufs Dach.');
    },
  };

  if (deps.interactables) {
    deps.interactables.push(
      ventRemoveInteractable,
      ventEscapeInteractable,
      roofReturnInteractable
    );
  }

  // Manager's Desk & Retro CRT Monitor positioned close to the 2nd steel cabinet
  const deskX = minX + 1.25;
  const deskZ = southCabinetZ + 1.8; // 26.90 — right beside the 2nd cabinet with door clearance
  wb.placeBoxOn(1.5, 0.78, 0.85, deskX, floorY, deskZ, deskWoodMat, {
    collidePlayer: true,
    castShadow: false,
    tier: 'detail',
    tag: 'bazooka-manager-desk',
  });
  wb.placeBoxOn(0.42, 0.36, 0.38, deskX - 0.25, floorY + 0.78, deskZ - 0.08, mats.darkMetal, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.32, 0.24, 0.03, deskX - 0.25, floorY + 0.98, deskZ + 0.12, createNeonMaterial(0x2cf6ff, 0.9), {
    castShadow: false,
    tier: 'detail',
  });

  // Wall-mounted First-Aid Cabinet on East partition wall inside Backroom
  const medZ = freezerSplitZ + 2.8;
  wb.addBox(0.18, 0.56, 0.46, maxX - 0.28, floorY + 1.55, medZ, mats.whiteTrim, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.03, 0.26, 0.08, maxX - 0.38, floorY + 1.55, medZ, crateRedMat, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addBox(0.03, 0.08, 0.26, maxX - 0.38, floorY + 1.55, medZ, crateRedMat, {
    castShadow: false,
    tier: 'detail',
  });

  // ============================================================================
  // Movable & Grabbable Furniture (Chairs, Stool, Heavy Crates, Utility Cart)
  // Can be carried & placed against the North Staff Door to block Zombies!
  // ============================================================================
  if (deps.grabbables) {
    const chairWoodMat = getSolidMaterial(0x7c4f2b, 0.78, 0.06);
    const chairSeatMat = getSolidMaterial(0x991b1b, 0.72, 0.05);
    const legGeo = new THREE.BoxGeometry(0.05, 0.46, 0.05);
    const seatGeo = new THREE.BoxGeometry(0.46, 0.06, 0.46);
    const backGeo = new THREE.BoxGeometry(0.46, 0.44, 0.05);

    const spawnChair = (id: string, label: string, x: number, z: number, yaw: number): void => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(seatGeo, chairSeatMat);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(backGeo, chairWoodMat);
      back.position.set(0, 0.71, -0.2);
      g.add(seat, back);
      for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
        const leg = new THREE.Mesh(legGeo, chairWoodMat);
        leg.position.set(lx, 0.23, lz);
        g.add(leg);
      }
      g.position.set(x, floorY, z);
      g.rotation.y = yaw;
      interiorGroup.add(g);
      deps.grabbables!.push({
        id,
        label,
        mesh: g,
        grabRadius: 0.52,
        centerOffsetY: 0.44,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.2,
        held: false,
        sleeping: true,
      });
    };

    const spawnStool = (id: string, x: number, z: number): void => {
      const g = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 8), chairSeatMat);
      top.position.y = 0.58;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 6), mats.chrome);
      stem.position.y = 0.28;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 8), mats.chrome);
      base.position.y = 0.02;
      g.add(top, stem, base);
      g.position.set(x, floorY, z);
      interiorGroup.add(g);
      deps.grabbables!.push({
        id,
        label: 'Metall-Hocker',
        mesh: g,
        grabRadius: 0.42,
        centerOffsetY: 0.3,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.22,
        held: false,
        sleeping: true,
      });
    };

    const spawnCrate = (id: string, label: string, x: number, z: number, mat: THREE.Material): void => {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.48), mat);
      box.position.y = 0.22;
      g.add(box);
      g.position.set(x, floorY, z);
      interiorGroup.add(g);
      deps.grabbables!.push({
        id,
        label,
        mesh: g,
        grabRadius: 0.48,
        centerOffsetY: 0.22,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.15,
        held: false,
        sleeping: true,
      });
    };

    const spawnCart = (id: string, x: number, z: number): void => {
      const g = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 0.5), mats.chrome);
      top.position.y = 0.74;
      const mid = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.46), mats.chrome);
      mid.position.y = 0.36;
      g.add(top, mid);
      const postGeo = new THREE.BoxGeometry(0.04, 0.74, 0.04);
      for (const [lx, lz] of [[-0.36, -0.22], [0.36, -0.22], [-0.36, 0.22], [0.36, 0.22]]) {
        const p = new THREE.Mesh(postGeo, shelfSteelMat);
        p.position.set(lx, 0.37, lz);
        g.add(p);
      }
      g.position.set(x, floorY, z);
      interiorGroup.add(g);
      deps.grabbables!.push({
        id,
        label: 'Servierwagen',
        mesh: g,
        grabRadius: 0.58,
        centerOffsetY: 0.38,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.14,
        held: false,
        sleeping: true,
      });
    };

    // Backroom chairs, stool, crate & cart (desk chair placed on +Z / left side facing the CRT monitor)
    spawnChair('bazooka-chair-1', 'Holzstuhl', deskX - 0.2, deskZ + 0.82, Math.PI - 0.15);
    spawnChair('bazooka-chair-2', 'Holzstuhl', maxX - 1.15, freezerSplitZ + 1.35, -1.2);
    spawnStool('bazooka-stool-1', maxX - 1.25, freezerSplitZ + 4.1);
    spawnCrate('bazooka-crate-1', 'Schwere Getränkekiste', minX + 2.25, freezerSplitZ + 2.2, crateRedMat);
    spawnCrate('bazooka-crate-2', 'Tiefkühl-Vorratskiste', xMid + 0.3, freezerMidZ - 0.6, crateBlueMat);
    spawnCart('bazooka-cart-1', xMid + 0.65, freezerSplitZ + 3.2);
  }

  wb.flush();

  return {
    group: interiorGroup,
    setFreezerDoorOpen(open: boolean, immediate = false): void {
      freezerDoorOpen = open;
      if (immediate) {
        freezerDoorAmount = open ? 1 : 0;
        freezerDoorPivot.rotation.y = -freezerDoorAmount * (Math.PI * 0.55);
        if (freezerDoorAmount > 0.6) {
          freezerDoorCollider.minY = -20;
          freezerDoorCollider.maxY = -19;
        } else {
          freezerDoorCollider.minY = baseY;
          freezerDoorCollider.maxY = baseY + fDoorH;
        }
      }
    },
    setVentCoverRemoved(removed: boolean): void {
      if (removed) {
        applyVentCoverRemoved(true);
      }
    },
    setCabinetOpen(id, open, immediate = false): void {
      backroomCabinets.setCabinetOpen(id, open, immediate);
    },
    setSyncHooks(hooks: BazookaBackroomSyncHooks): void {
      syncHooks = hooks;
      backroomCabinets.setOnCabinetToggled((id, open) => {
        syncHooks.onCabinetToggled?.(id, open);
      });
    },
    update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void {
      freezerDetail.update(elapsed, dt);
      backroomCabinets.update(dt);
      if (playerPos) {
        playerOnCabinet =
          playerPos.y >= floorY + 1.65 &&
          playerPos.y <= floorY + 2.9 &&
          playerPos.x >= minX &&
          playerPos.x <= minX + 2.4 &&
          Math.abs(playerPos.z - ventZ) <= 2.2;
        // Only expose escape teleport once standing on the cabinet & cover removed
        if (ventCoverRemoved) {
          ventEscapeInteractable.radius = playerOnCabinet ? 2.25 : 0;
        }
      }
      const target = freezerDoorOpen ? 1 : 0;
      const step = Math.min(1, dt * 5.5);
      freezerDoorAmount += (target - freezerDoorAmount) * step;
      // Swing outward into Backroom (+Z) around West hinge
      freezerDoorPivot.rotation.y = -freezerDoorAmount * (Math.PI * 0.55);

      if (freezerDoorAmount > 0.6) {
        freezerDoorCollider.minY = -20;
        freezerDoorCollider.maxY = -19;
      } else {
        freezerDoorCollider.minY = baseY;
        freezerDoorCollider.maxY = baseY + fDoorH;
      }
    },
  };
}
