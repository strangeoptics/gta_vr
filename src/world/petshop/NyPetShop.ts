import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  GrabbableProp,
  PetShopInteractiveHandle,
  ShopHooks,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import { createSeededRandom } from '../CityLayout';
import { createGremlinRig } from '../kit/AnimalFactory';
import { WorldBuilder } from '../kit/BuildKit';
import {
  buildCharacterRig,
  createCharacter,
  type AnimatedCharacter,
  type CharacterRig,
} from '../kit/CharacterFactory';
import {
  createNeonMaterial,
  createWallMaterial,
  getBrickTexture,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  getCardboardBoxTexture,
  getGremlinClothTexture,
  getGrimyWindowGlassTexture,
  getPetFoodShelfTexture,
  getPetShopCeilingTexture,
  getPetShopFasciaTexture,
  getPetShopFloorTexture,
  getPetShopWallTexture,
  getPetsWindowSignTexture,
  getPuppiesBirdsSignTexture,
  getWindowFlyerTexture,
  getWireMeshTexture,
} from './PetShopTextures';
import {
  createPetShopAnimalBuilder,
  type AnimatedPetShopLife,
} from './PetShopAnimals';
import { buildPetShopCompanions } from './PetShopCompanions';

export interface NyPetShopContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables?: WorldInteractable[];
  grabbables?: GrabbableProp[];
  cameraZones?: CameraZoneVolume[];
  zoneVolumes?: WorldZoneVolume[];
  shopHooks?: ShopHooks;
}

export interface NyPetShopOptions {
  /** West X edge of the pet shop footprint */
  minX: number;
  /** East X edge (back storage wall) */
  maxX: number;
  /** North Z edge (flush with Sunset Blvd north wall) */
  minZ: number;
  /** South Z edge (interior back wall) */
  maxZ: number;
  baseY: number;
}

export interface NyPetShopHandle {
  readonly interiorGroup: THREE.Group;
  readonly interactive: PetShopInteractiveHandle;
  update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void;
}

interface FloorLitterSpec {
  x: number;
  z: number;
  len: number;
  w: number;
  rotY: number;
  kind: 'straw' | 'paper';
}

function createDrapedCageClothGeometry(
  cageW: number,
  cageH: number,
  cageD: number,
  trayTopY: number
): THREE.BufferGeometry {
  const hw = cageW * 0.5 + 0.022;
  const hd = cageD * 0.5 + 0.022;
  const topY = trayTopY + cageH + 0.02;
  const drop = cageH - 0.02;
  const rBevel = 0.048;

  const spanX = (hw + drop) * 2;
  const spanZ = (hd + drop) * 2;
  const geo = new THREE.PlaneGeometry(spanX, spanZ, 44, 44);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sz = pos.getZ(i);

    const cx = Math.max(-hw, Math.min(hw, sx));
    const cz = Math.max(-hd, Math.min(hd, sz));
    const ox = sx - cx;
    const oz = sz - cz;
    const overhang = Math.hypot(ox, oz);

    if (overhang <= 1e-5) {
      // Gentle natural fabric sag & soft wrinkles on top of the cage
      const nx = sx / hw;
      const nz = sz / hd;
      const centerWeight = Math.max(0, 1 - (nx * nx + nz * nz) * 0.7);
      const ripple =
        Math.sin(sx * 16 + sz * 9) * 0.0045 + Math.cos(sx * 11 - sz * 15) * 0.0035;
      pos.setXYZ(i, sx, topY - centerWeight * 0.014 + ripple, sz);
      continue;
    }

    const t = Math.min(1, overhang / drop);
    const dirX = ox / overhang;
    const dirZ = oz / overhang;
    const ang = Math.atan2(sz, sx);

    // Smooth curved roll-over at the cage rim
    const bend = Math.min(overhang, rBevel);
    const straight = Math.max(0, overhang - rBevel);
    const bendAngle = (bend / rBevel) * Math.PI * 0.5;
    const outDist = Math.sin(bendAngle) * rBevel;
    let dropY = (1 - Math.cos(bendAngle)) * rBevel + straight;

    // Organic hanging pleats + deeper diagonal folds gathered at the 4 corners
    const cornerFactor = Math.sin(2 * ang) * Math.sin(2 * ang);
    const pleat =
      Math.sin(ang * 14 + 0.35) * 0.45 +
      Math.sin(ang * 23 - 1.1) * 0.32 +
      Math.cos(ang * 9 + 0.85) * 0.23;

    const flare = t * (0.024 + cornerFactor * 0.068);
    const foldAmp = Math.pow(t, 1.25) * (0.024 + cornerFactor * 0.022);
    const radial = Math.max(0.008, outDist + flare + pleat * foldAmp);

    // Slightly uneven, hand-draped wavy bottom hem
    const hemWave = (Math.sin(ang * 7 + 0.9) * 0.028 + Math.cos(ang * 12) * 0.014) * t;
    dropY = Math.max(0, dropY - hemWave);

    pos.setXYZ(i, cx + dirX * radial, topY - dropY, cz + dirZ * radial);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildWireRack(
  kit: WorldBuilder,
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  d: number,
  shelfYs: number[],
  totalH: number,
  chromeMat: THREE.Material,
  collideTag?: string
): void {
  const postT = 0.032;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.placeBoxOn(
        postT,
        totalH,
        postT,
        cx + sx * (w * 0.5 - 0.02),
        baseY,
        cz + sz * (d * 0.5 - 0.02),
        chromeMat,
        { castShadow: false }
      );
    }
  }
  for (const sy of shelfYs) {
    kit.placeBoxOn(w, 0.028, d, cx, baseY + sy, cz, chromeMat, { castShadow: false });
  }
  if (collideTag) {
    kit.addCollider({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minY: baseY,
      maxY: baseY + totalH,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      tag: collideTag,
    });
  }
}

function buildFloorLitter(
  parent: THREE.Group,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  floorY: number
): void {
  const rand = createSeededRandom(9455);
  const specs: FloorLitterSpec[] = [];
  for (let i = 0; i < 120; i++) {
    specs.push({
      x: minX + 0.35 + rand() * (maxX - minX - 0.7),
      z: minZ + 0.1 + rand() * (maxZ - minZ - 0.2),
      len: 0.05 + rand() * 0.11,
      w: 0.012 + rand() * 0.016,
      rotY: rand() * Math.PI,
      kind: rand() > 0.18 ? 'straw' : 'paper',
    });
  }

  const strawSpecs = specs.filter((s) => s.kind === 'straw');
  const paperSpecs = specs.filter((s) => s.kind === 'paper');
  const dummy = new THREE.Object3D();

  const strawMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.008, 1),
    getSolidMaterial(0xc4a259, 0.92),
    strawSpecs.length
  );
  strawSpecs.forEach((s, i) => {
    dummy.position.set(s.x, floorY + 0.02 + (i % 7) * 0.0012, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.scale.set(s.len, 1, s.w);
    dummy.updateMatrix();
    strawMesh.setMatrixAt(i, dummy.matrix);
  });
  strawMesh.instanceMatrix.needsUpdate = true;
  parent.add(strawMesh);

  const paperMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.005, 1),
    getSolidMaterial(0xdfd8c6, 0.88),
    paperSpecs.length
  );
  paperSpecs.forEach((s, i) => {
    dummy.position.set(s.x, floorY + 0.022 + (i % 7) * 0.0012, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.scale.set(s.len * 0.95, 1, s.w * 2.8);
    dummy.updateMatrix();
    paperMesh.setMatrixAt(i, dummy.matrix);
  });
  paperMesh.instanceMatrix.needsUpdate = true;
  parent.add(paperMesh);
}

function buildCustomerWithBackpack(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  yaw: number
): AnimatedCharacter {
  const rig: CharacterRig = buildCharacterRig({
    shirtHex: 0x4c4430, // Olive-brown thick winter parka
    accentHex: 0x3b3525,
    pantsHex: 0x1e293b,
    skinHex: 0xdca583,
    hairHex: 0x1e1612,
    shoeHex: 0x18181b,
    bodyType: 'female',
    hairStyle: 'ponytail',
  });
  rig.root.position.set(x, y, z);
  rig.root.rotation.y = yaw;
  parent.add(rig.root);

  // Sculpted fur-trimmed winter parka hood collar around shoulders/neck
  const furMat = getSolidMaterial(0x9a8262, 0.94);
  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.042, 7, 14), furMat);
  hoodCollar.rotation.x = Math.PI * 0.5;
  hoodCollar.position.set(0, 0.51, -0.02);
  rig.torso.add(hoodCollar);

  // Sculpted blue backpack on back (-Z in local rig space since character faces +Z)
  const packMat = getSolidMaterial(0x254e8c, 0.78);
  const packPocketMat = getSolidMaterial(0x1d3f73, 0.8);
  const strapMat = getSolidMaterial(0x181c24, 0.85);

  const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.14), packMat);
  packMain.position.set(0, 0.29, -0.18);
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.06), packPocketMat);
  packPocket.position.set(0, 0.19, -0.26);
  const packTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.06, 8), packMat);
  packTop.scale.set(1.0, 1.0, 0.5);
  packTop.position.set(0, 0.48, -0.18);
  rig.torso.add(packMain, packPocket, packTop);

  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.34, 0.025), strapMat);
    strap.position.set(side * 0.11, 0.31, 0.12);
    rig.torso.add(strap);
  }

  const phase = 1.4;
  return {
    root: rig.root,
    update(elapsed: number): void {
      const t = elapsed + phase;
      rig.head.rotation.y = Math.sin(t * 0.7) * 0.18;
      rig.head.rotation.x = Math.sin(t * 1.1) * 0.06;
      rig.torso.rotation.y = Math.sin(t * 0.45) * 0.05;
      rig.rightArm.rotation.x = -0.35 + Math.sin(t * 1.4) * 0.08;
      rig.leftArm.rotation.x = -0.15 + Math.cos(t * 1.1) * 0.05;
    },
  };
}

/**
 * Builds the very old Chinese elder shopkeeper behind the counter:
 * gently stooped posture, grey Mandarin-collar tunic, silver-white wispy hair,
 * bushy white eyebrows, long drooping white mustache & wispy beard, and round wire glasses.
 */
function buildElderShopkeeper(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  yaw: number
): AnimatedCharacter {
  const rig: CharacterRig = buildCharacterRig({
    shirtHex: 0x4b5158, // Simple dark-grey long-sleeve tunic/shirt
    accentHex: 0x353a40,
    pantsHex: 0x1f2227,
    skinHex: 0xdcb995, // Weathered warm light-tan skin
    hairHex: 0xd8dce0, // Silver-white hair
    shoeHex: 0x17181c,
    bodyBuild: 'slim',
    counterArmPose: true,
  });
  rig.root.position.set(x, y, z);
  rig.root.rotation.y = yaw;
  rig.root.scale.set(0.94, 0.92, 0.94); // Slightly smaller, elderly frame
  parent.add(rig.root);

  // Subtle elderly stoop & Mandarin stand-up collar + traditional frog-button placket
  rig.torso.rotation.x = 0.14;
  const collarMat = getSolidMaterial(0x363b42, 0.82);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.055, 12), collarMat);
  collar.position.set(0, 0.535, 0.01);
  rig.torso.add(collar);

  const buttonMat = getSolidMaterial(0x23262b, 0.7);
  for (let i = 0; i < 4; i++) {
    const frog = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.014), buttonMat);
    frog.position.set(0, 0.46 - i * 0.085, 0.165);
    rig.torso.add(frog);
  }

  // Sculpted elder facial details attached to rig.head
  const whiteHairMat = getSolidMaterial(0xe4e8ec, 0.88);
  const wireGlassMat = getSolidMaterial(0xa8986c, 0.35, 0.72);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xd8eef5,
    transparent: true,
    opacity: 0.32,
    roughness: 0.15,
  });

  // Receding silver-white side hair tufts & subtle bald pate highlight
  const pateMat = getSolidMaterial(0xdcb995, 0.68);
  const pate = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 8), pateMat);
  pate.scale.set(0.92, 0.62, 0.92);
  pate.position.set(0, 0.17, 0.01);
  rig.head.add(pate);

  for (const side of [-1, 1]) {
    // Silver side hair tufts above ears
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), whiteHairMat);
    tuft.scale.set(0.7, 0.9, 1.35);
    tuft.position.set(side * 0.105, 0.11, -0.025);
    rig.head.add(tuft);

    // Bushy white elder eyebrows
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.015, 0.018), whiteHairMat);
    brow.position.set(side * 0.036, 0.148, 0.112);
    brow.rotation.z = side * -0.14;
    rig.head.add(brow);

    // Thin round wire-rimmed glasses
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0032, 6, 14), wireGlassMat);
    rim.position.set(side * 0.036, 0.118, 0.122);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), lensMat);
    lens.position.set(side * 0.036, 0.118, 0.123);
    rig.head.add(rim, lens);

    // Long drooping white mustache tails
    const stache = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.095, 6), whiteHairMat);
    stache.position.set(side * 0.034, 0.042, 0.116);
    stache.rotation.z = side * 0.24;
    stache.rotation.x = Math.PI;
    rig.head.add(stache);
  }

  // Glasses bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.004), wireGlassMat);
  bridge.position.set(0, 0.122, 0.124);
  rig.head.add(bridge);

  // Upper mustache bar
  const stacheTop = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.016), whiteHairMat);
  stacheTop.position.set(0, 0.078, 0.118);
  rig.head.add(stacheTop);

  // Long wispy white chin beard
  const beardUpper = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 7), whiteHairMat);
  beardUpper.rotation.x = Math.PI;
  beardUpper.position.set(0, 0.005, 0.105);
  const beardTip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 6), whiteHairMat);
  beardTip.rotation.x = Math.PI;
  beardTip.position.set(0, -0.065, 0.102);
  rig.head.add(beardUpper, beardTip);

  const phase = 0.6;
  return {
    root: rig.root,
    update(elapsed: number): void {
      const t = elapsed + phase;
      // Calm, slow, dignified elderly counter posture & gentle nodding
      rig.torso.rotation.x = 0.14 + Math.sin(t * 0.65) * 0.02;
      rig.torso.rotation.y = Math.sin(t * 0.35) * 0.05;
      rig.head.rotation.y = Math.sin(t * 0.48) * 0.22;
      rig.head.rotation.x = -0.06 + Math.sin(t * 0.9) * 0.07;
      rig.leftArm.rotation.x = -0.52 + Math.sin(t * 0.8) * 0.06;
      rig.rightArm.rotation.x = -0.58 + Math.cos(t * 0.95) * 0.07;
    },
  };
}

/**
 * Builds the narrow, gritty, claustrophobic 90s/2000s New York Pet Shop
 * ("PETS · Puppies & Birds") along the North Wall next to Bazooka Imbiss.
 */
export function buildNyPetShop(ctx: NyPetShopContext, opts: NyPetShopOptions): NyPetShopHandle {
  const { minX, maxX, minZ, maxZ, baseY } = opts;
  const floorY = baseY + 0.04;
  const ceilY = floorY + 3.45;
  const wallH = ceilY - floorY;
  const totalDepthZ = maxZ - minZ; // 4.6 m
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;

  const facadeKit = new WorldBuilder(ctx, 'NYPetShop');
  const intKit = new WorldBuilder(ctx, 'NYPetShop:Interior', facadeKit.group);
  let kit = facadeKit;
  const animals = createPetShopAnimalBuilder(intKit.group);
  const npcs: AnimatedCharacter[] = [];

  ctx.cameraZones?.push({
    id: 'ny-pet-shop',
    minX: minX - 0.2,
    maxX: maxX + 0.2,
    minZ: minZ - 0.2,
    maxZ: maxZ + 0.2,
    maxPlayerY: ceilY + 0.35,
    distance: 1.48,
    height: 1.56,
    maxCamY: 3.12,
    yLift: 0.08,
    blendSpeed: 11.0,
    minClipDist: 0.46,
    clipPad: 0.22,
  });

  ctx.zoneVolumes?.push({
    minX,
    maxX,
    minZ: minZ - 0.4,
    maxZ: maxZ + 0.2,
    priority: 30,
    resolveName: () => 'NY Zooladen — Puppies & Birds',
  });

  // Shared gritty, dim interior materials (low envMapIntensity keeps outdoor sky from washing out the dark interior)
  const floorMat = createWallMaterial({
    map: getPetShopFloorTexture(7, 2),
    color: 0x7a7365,
    emissive: 0x1a150e,
    emissiveIntensity: 0.03,
    roughness: 0.84,
  });
  floorMat.envMapIntensity = 0.14;
  const ceilMat = createWallMaterial({
    map: getPetShopCeilingTexture(),
    color: 0x6b6354,
    emissive: 0x3b311e,
    emissiveIntensity: 0.05,
    roughness: 0.92,
  });
  ceilMat.envMapIntensity = 0.12;
  const intWallMat = createWallMaterial({
    map: getPetShopWallTexture(),
    color: 0x5c5346,
    emissive: 0x1c160e,
    emissiveIntensity: 0.03,
    roughness: 0.92,
  });
  intWallMat.envMapIntensity = 0.12;
  const brickMat = createWallMaterial({
    map: getBrickTexture(4, 2),
    roughness: 0.88,
  });
  const darkTrimMat = getSolidMaterial(0x1f2326, 0.58, 0.35);
  const chromeMat = getSolidMaterial(0x8c939b, 0.42, 0.65);
  const woodCounterMat = new THREE.MeshStandardMaterial({
    color: 0x3b2718,
    roughness: 0.84,
    metalness: 0.03,
    envMapIntensity: 0.16,
  });
  const woodShelfMat = new THREE.MeshStandardMaterial({
    color: 0x4a3420,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.16,
  });
  const beigePlasticMat = getSolidMaterial(0x9e9784, 0.62, 0.04);
  const cableBlackMat = getSolidMaterial(0x141518, 0.72, 0.1);
  const cardboardMat = new THREE.MeshStandardMaterial({
    map: getCardboardBoxTexture(9410),
    color: 0x7c6f5e,
    roughness: 0.9,
    envMapIntensity: 0.16,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    map: getWireMeshTexture(),
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.45,
    metalness: 0.6,
  });
  const grimyGlassMat = new THREE.MeshStandardMaterial({
    map: getGrimyWindowGlassTexture(),
    color: 0xdbe9f2,
    transparent: true,
    opacity: 0.42,
    roughness: 0.18,
    metalness: 0.1,
    depthWrite: false,
  });

  // ==========================================================================
  // 1. ARCHITECTURAL SHELL (Narrow Tube, Storefront Window, Open Door, Ceiling)
  // ==========================================================================

  // North Facade Wall (z = minZ = 16.0):
  // - Entrance doorway opening: x ∈ [71.30, 72.70] (width 1.40m, height 2.55m)
  // - Huge storefront window:   x ∈ [72.88, 79.45] (width 6.57m, y = floorY + 0.42 .. ceilY - 0.14)
  // - Solid brick pier east:    x ∈ [79.45, 86.20]
  const doorMinX = minX + 0.30; // 71.30
  const doorMaxX = minX + 1.70; // 72.70
  const doorMidX = (doorMinX + doorMaxX) * 0.5;
  const winMinX = doorMaxX + 0.18; // 72.88
  const winMaxX = minX + 8.45;     // 79.45
  const winW = winMaxX - winMinX;  // 6.57 m
  const winMidX = (winMinX + winMaxX) * 0.5;

  // Inset interior cavity bounds (prevents coplanar Z-fighting against outer terracotta cores & north brick wall)
  const wallInset = 0.02;
  const intWallT = 0.22;
  const intMinX = minX + wallInset;
  const intMaxX = maxX - wallInset;
  const intMinZ = minZ + 0.28;
  const intMaxZ = maxZ - wallInset;
  const intInnerMinX = intMinX + intWallT;
  const intInnerMaxX = intMaxX - intWallT;
  const intInnerMaxZ = intMaxZ - intWallT;
  const sideWallD = intInnerMaxZ - intMinZ;
  const sideWallMidZ = (intMinZ + intInnerMaxZ) * 0.5;
  const innerSpanX = intInnerMaxX - intInnerMinX;
  const innerMidX = (intInnerMinX + intInnerMaxX) * 0.5;
  const innerSpanZ = intInnerMaxZ - intMinZ;
  const innerMidZ = (intMinZ + intInnerMaxZ) * 0.5;

  // Floor & stained ceiling slabs strictly inset inside walls (receiveShadow = false to prevent shadow acne)
  kit.addInteriorSlab(innerSpanX, 0.04, innerSpanZ, innerMidX, baseY, innerMidZ, floorMat, true, 'petshop-floor');
  // Doorway threshold floor strip
  kit.addInteriorSlab(doorMaxX - doorMinX, 0.04, 0.26, doorMidX, baseY, minZ + 0.15, floorMat, true, 'petshop-door-floor');
  kit.placeBoxOn(innerSpanX, 0.14, innerSpanZ, innerMidX, ceilY, innerMidZ, ceilMat, {
    castShadow: false,
    receiveShadow: false,
    cameraBlock: true,
    tag: 'petshop-ceiling',
  });

  // Interior West, South, and East (back storage) walls — non-overlapping corners & clear of outer cores
  kit.placeBoxOn(intWallT, wallH, sideWallD, intMinX + intWallT * 0.5, floorY, sideWallMidZ, intWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-wall-w',
  });
  kit.placeBoxOn(intMaxX - intMinX, wallH, intWallT, midX, floorY, intMaxZ - intWallT * 0.5, intWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-wall-s',
  });
  kit.placeBoxOn(intWallT, wallH, sideWallD, intMaxX - intWallT * 0.5, floorY, sideWallMidZ, intWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-wall-e',
  });

  // Facade height stops cleanly below the upper cream cornice (baseY + 4.23)
  const facadeTopY = baseY + 4.22;

  // West brick jamb & lintel over entrance door (non-overlapping widths, 1cm clear of west core)
  kit.placeBoxOn(0.29, facadeTopY - baseY, 0.28, minX + 0.155, baseY, minZ + 0.14, brickMat, {
    collidePlayer: true,
    cameraBlock: true,
  });
  const lintelBottomY = floorY + 2.55;
  kit.placeBoxOn(doorMaxX - doorMinX, facadeTopY - lintelBottomY, 0.28, doorMidX, lintelBottomY, minZ + 0.14, brickMat, {
    cameraBlock: true,
  });
  // Mullion post between door and storefront window
  kit.placeBoxOn(0.18, (baseY + 3.35) - floorY, 0.24, doorMaxX + 0.09, floorY, minZ + 0.12, darkTrimMat, {
    collidePlayer: true,
    cameraBlock: true,
  });
  // Low brick bulkhead under storefront window + upper header above window
  kit.placeBoxOn(winW, 0.44, 0.26, winMidX, baseY, minZ + 0.13, brickMat, {
    collidePlayer: true,
    cameraBlock: true,
  });
  kit.placeBoxOn(winW, facadeTopY - (baseY + 3.35), 0.26, winMidX, baseY + 3.35, minZ + 0.13, brickMat, {
    cameraBlock: true,
  });
  // Transparent grimy storefront glass + vertical mullions
  kit.placeBoxOn(winW, 2.9, 0.04, winMidX, floorY + 0.4, minZ + 0.1, grimyGlassMat, {
    castShadow: false,
    receiveShadow: false,
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-window-glass',
  });
  for (const mx of [winMinX + 2.2, winMinX + 4.4]) {
    kit.placeBoxOn(0.06, 2.9, 0.09, mx, floorY + 0.4, minZ + 0.1, darkTrimMat, { castShadow: false });
  }
  // Solid east north-wall section (back half of shop along street, 1cm clear of east core)
  const eastWallW = maxX - 0.01 - winMaxX;
  kit.placeBoxOn(eastWallW, facadeTopY - baseY, 0.28, winMaxX + eastWallW * 0.5, baseY, minZ + 0.14, brickMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-wall-n-east',
  });

  // Exterior weathered NY Pet Shop fascia sign above the window & doorway (cleanly under cream cornice)
  const fasciaTex = getPetShopFasciaTexture();
  const fasciaMat = createWallMaterial({
    map: fasciaTex,
    emissive: 0xffe4b8,
    emissiveMap: fasciaTex,
    emissiveIntensity: 0.34,
    roughness: 0.68,
  });
  kit.addBox(9.2, 0.84, 0.26, minX + 4.7, baseY + 3.76, minZ - 0.13, [
    darkTrimMat, darkTrimMat, darkTrimMat, darkTrimMat, darkTrimMat, fasciaMat,
  ]);
  // Small glowing red "OPEN" neon sign inside upper door transom
  const openNeonMat = createNeonMaterial(0xff382e, 1.55);
  kit.addBox(0.54, 0.18, 0.04, doorMidX, floorY + 2.38, minZ + 0.18, openNeonMat, { castShadow: false });

  // Open weathered entrance door swung ajar inward against west wall (clear of jamb & west wall)
  kit.placeBoxOn(0.06, 2.48, 1.12, minX + 0.30, floorY, minZ + 0.86, darkTrimMat, { castShadow: false });
  kit.placeBoxOn(0.066, 1.45, 0.86, minX + 0.30, floorY + 0.92, minZ + 0.86, grimyGlassMat, { castShadow: false });
  // Worn rubber threshold mat (raised cleanly above floor slab to avoid Z-fighting)
  kit.placeBoxOn(1.26, 0.018, 0.65, doorMidX, floorY + 0.004, minZ + 0.44, getSolidMaterial(0x282726, 0.95), { castShadow: false });

  // Window Signs taped to inside of glass (z = minZ + 0.15):
  // Mirrored red "PETS" sign (reads "PETS" from outside -Z, mirrored "2TƎꟼ" from inside +Z!)
  const petsFrontMat = new THREE.MeshStandardMaterial({ map: getPetsWindowSignTexture(false), roughness: 0.75 });
  const petsMirrorMat = new THREE.MeshStandardMaterial({ map: getPetsWindowSignTexture(true), roughness: 0.75 });
  kit.addBox(1.18, 0.62, 0.012, winMinX + 0.82, floorY + 2.52, minZ + 0.15, [
    beigePlasticMat, beigePlasticMat, beigePlasticMat, beigePlasticMat, petsMirrorMat, petsFrontMat,
  ], { castShadow: false });

  // "Puppies & Birds" yellowed sign right below "PETS"
  const pubMat = new THREE.MeshStandardMaterial({ map: getPuppiesBirdsSignTexture(), roughness: 0.78 });
  kit.addBox(1.16, 0.66, 0.012, winMinX + 0.82, floorY + 1.82, minZ + 0.15, [
    beigePlasticMat, beigePlasticMat, beigePlasticMat, beigePlasticMat, pubMat, pubMat,
  ], { castShadow: false });

  // Yellowed handwritten flyers taped next to them
  const flyerMat = new THREE.MeshStandardMaterial({ map: getWindowFlyerTexture(), roughness: 0.8 });
  kit.addBox(0.52, 0.64, 0.01, winMinX + 1.72, floorY + 1.85, minZ + 0.15, flyerMat, { castShadow: false });
  kit.addBox(0.46, 0.54, 0.01, winMinX + 2.32, floorY + 2.02, minZ + 0.15, flyerMat, { castShadow: false });

  // Switch builder to culled interior group for all cages, racks, litter, animals & NPCs
  kit = intKit;

  // Flickering yellowish ceiling fluorescent light fixtures (3 along the narrow aisle)
  const fluorTubeMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const fx = minX + 3.4 + i * 3.9;
    const fz = minZ + 2.12;
    kit.addBox(1.45, 0.06, 0.22, fx, ceilY - 0.04, fz, getSolidMaterial(0x9a9586, 0.6), { castShadow: false });
    const tubeMat = createNeonMaterial(0xffe9a3, 1.48, undefined, true);
    fluorTubeMats.push(tubeMat);
    kit.addBox(1.36, 0.035, 0.08, fx, ceilY - 0.08, fz, tubeMat, { castShadow: false });
  }

  // Scattered straw, wood shavings & paper scraps along the narrow center aisle
  buildFloorLitter(kit.group, minX + 0.8, maxX - 1.5, minZ + 1.25, maxZ - 1.35, floorY);

  // ==========================================================================
  // 2. LEFT SIDE (z = 16.25 .. 17.32): Metal Racks, Bird Cages, Terrariums, Boxes
  // ==========================================================================
  const leftRackZ = minZ + 0.66; // 16.66

  // Foreground window bird cages stacked on low stand (x = 73.4 .. 75.1)
  buildWireRack(kit, minX + 2.75, floorY, leftRackZ, 1.55, 0.68, [0.12, 0.82, 1.58], 1.66, chromeMat, 'petshop-left-rack-0');
  animals.addBirdCage({
    x: minX + 2.42, baseY: floorY + 0.85, z: leftRackZ,
    w: 0.66, h: 0.66, d: 0.46, trayHex: 0x0f766e, archedTop: true,
    budgieColors: [0x84cc16, 0xfacc15, 0x38bdf8], phaseOffset: 0.4,
  });
  animals.addBirdCage({
    x: minX + 3.16, baseY: floorY + 0.85, z: leftRackZ,
    w: 0.56, h: 0.54, d: 0.42, trayHex: 0xdc2626,
    budgieColors: [0xa3e635, 0xfef08a], phaseOffset: 1.7,
  });
  animals.addBirdCage({
    x: minX + 2.78, baseY: floorY + 1.61, z: leftRackZ,
    w: 0.72, h: 0.68, d: 0.48, trayHex: 0x15803d,
    budgieColors: [0x4ade80, 0xfacc15, 0x60a5fa], phaseOffset: 2.8,
  });
  // Open cardboard box & blue plastic bin underneath
  kit.placeBoxOn(0.56, 0.46, 0.48, minX + 2.38, floorY + 0.14, leftRackZ + 0.04, cardboardMat, { castShadow: false });
  kit.placeBoxOn(0.58, 0.44, 0.48, minX + 3.12, floorY + 0.14, leftRackZ + 0.04, getSolidMaterial(0x334e68, 0.6), { castShadow: false });

  // Tall Left Metal Rack #1 (x = 75.6 .. 78.2): Terrariums + Bird Cages stacked high!
  buildWireRack(kit, minX + 5.15, floorY, leftRackZ, 2.35, 0.72, [0.1, 0.76, 1.42, 2.08, 2.74], 3.15, chromeMat, 'petshop-left-rack-1');
  animals.addTerrarium({
    x: minX + 4.58, baseY: floorY + 0.79, z: leftRackZ,
    w: 1.02, h: 0.52, d: 0.54, facing: '+Z', occupant: 'turtle', phaseOffset: 0.6,
  });
  animals.addTerrarium({
    x: minX + 5.72, baseY: floorY + 0.79, z: leftRackZ,
    w: 1.02, h: 0.52, d: 0.54, facing: '+Z', occupant: 'lizard', phaseOffset: 2.1,
  });
  animals.addTerrarium({
    x: minX + 4.58, baseY: floorY + 1.45, z: leftRackZ,
    w: 1.02, h: 0.50, d: 0.54, facing: '+Z', occupant: 'lizard', phaseOffset: 3.4,
  });
  animals.addAquarium({
    x: minX + 5.72, baseY: floorY + 1.45, z: leftRackZ,
    w: 1.02, h: 0.52, d: 0.54, facing: '+Z', phaseOffset: 1.2,
  });
  animals.addBirdCage({
    x: minX + 4.62, baseY: floorY + 2.11, z: leftRackZ,
    w: 0.84, h: 0.58, d: 0.50, trayHex: 0x2563eb,
    budgieColors: [0x38bdf8, 0xfef08a], phaseOffset: 4.0,
  });
  animals.addBirdCage({
    x: minX + 5.68, baseY: floorY + 2.11, z: leftRackZ,
    w: 0.84, h: 0.58, d: 0.50, trayHex: 0x0d9488,
    budgieColors: [0x84cc16, 0x22c55e], phaseOffset: 5.1,
  });
  animals.addBirdCage({
    x: minX + 4.65, baseY: floorY + 2.77, z: leftRackZ,
    w: 0.78, h: 0.56, d: 0.48, trayHex: 0xbe185d, archedTop: true,
    budgieColors: [0xfacc15, 0x4ade80], phaseOffset: 6.2,
  });
  // Cardboard boxes & storage bins under Rack #1
  kit.placeBoxOn(0.68, 0.52, 0.54, minX + 4.45, floorY + 0.12, leftRackZ + 0.06, cardboardMat, { castShadow: false });
  kit.placeBoxOn(0.66, 0.54, 0.52, minX + 5.22, floorY + 0.12, leftRackZ + 0.06, getSolidMaterial(0x475569, 0.62), { castShadow: false });
  kit.placeBoxOn(0.62, 0.48, 0.50, minX + 5.95, floorY + 0.12, leftRackZ + 0.06, cardboardMat, { castShadow: false });

  // Tall Left Metal Rack #2 (x = 78.3 .. 80.7): More aquariums & high cages
  buildWireRack(kit, minX + 7.95, floorY, leftRackZ, 2.2, 0.72, [0.1, 0.82, 1.56, 2.28], 3.1, chromeMat, 'petshop-left-rack-2');
  animals.addAquarium({
    x: minX + 7.95, baseY: floorY + 0.85, z: leftRackZ,
    w: 1.85, h: 0.60, d: 0.56, facing: '+Z', phaseOffset: 2.9,
  });
  animals.addBirdCage({
    x: minX + 7.45, baseY: floorY + 1.59, z: leftRackZ,
    w: 0.86, h: 0.62, d: 0.50, trayHex: 0xd97706,
    budgieColors: [0xfacc15, 0x84cc16], phaseOffset: 7.0,
  });
  animals.addBirdCage({
    x: minX + 8.45, baseY: floorY + 1.59, z: leftRackZ,
    w: 0.86, h: 0.62, d: 0.50, trayHex: 0x16a34a,
    budgieColors: [0x60a5fa, 0x4ade80], phaseOffset: 8.1,
  });
  kit.placeBoxOn(0.92, 0.58, 0.56, minX + 7.45, floorY + 0.12, leftRackZ, cardboardMat, { castShadow: false });
  kit.placeBoxOn(0.88, 0.54, 0.54, minX + 8.45, floorY + 0.12, leftRackZ, cardboardMat, { castShadow: false });
  kit.placeBoxOn(0.84, 0.58, 0.52, minX + 7.95, floorY + 2.31, leftRackZ, cardboardMat, { castShadow: false });

  // ==========================================================================
  // 3. RIGHT SIDE (z = 18.80 .. 20.42): Hero Monkey Cage, Aquariums, Counter, Shelves
  // ==========================================================================
  const rightSideZ = maxZ - 1.0; // 19.60 (clean >= 4cm gap in front of rear wooden shelves)

  // A. Foreground Right Focus: Lower large wire crate + Upper Hero Capuchin Monkey Cage!
  const monkeyX = minX + 2.35; // 73.35
  const monkeyZ = maxZ - 0.96; // 19.64
  // Lower galvanized wire crate (with bottom tray & >= 2cm inset wire mesh to prevent DoubleSide Z-fighting)
  kit.placeBoxOn(0.98, 0.03, 0.88, monkeyX, floorY, monkeyZ, darkTrimMat, { castShadow: false });
  kit.placeBoxOn(0.94, 0.76, 0.84, monkeyX, floorY + 0.055, monkeyZ, wireMat, {
    castShadow: false,
    collidePlayer: true,
    tag: 'petshop-monkey-crate',
  });
  kit.placeBoxOn(0.98, 0.04, 0.88, monkeyX, floorY + 0.84, monkeyZ, darkTrimMat, { castShadow: false });
  // Small cardboard box grounded right beside the crate
  kit.placeBoxOn(0.42, 0.34, 0.38, monkeyX + 0.74, floorY, monkeyZ - 0.22, cardboardMat, { castShadow: false });

  const { doorPivot: monkeyDoorPivot, monkeyWorldPos } = animals.addMonkeyCage(
    monkeyX,
    floorY + 0.88,
    monkeyZ
  );
  let monkeyDoorOpen = false;
  let monkeyDoorAngle = 0;

  // A2. Shadowy South-West Corner: Mystery Covered Gremlin Cage!
  const gremlinX = minX + 0.86;
  const gremlinZ = maxZ - 0.72;
  const gremlinStandH = 0.72;
  kit.placeBoxOn(0.78, gremlinStandH, 0.68, gremlinX, floorY, gremlinZ, woodCounterMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-gremlin-stand',
  });

  const gremlinCageY = floorY + gremlinStandH;
  const gCageW = 0.66;
  const gCageH = 0.66;
  const gCageD = 0.58;
  const gremlinCageGroup = new THREE.Group();
  gremlinCageGroup.position.set(gremlinX, gremlinCageY, gremlinZ);
  kit.group.add(gremlinCageGroup);

  // Dark tray + non-overlapping metal frame + inset wire panels
  const gTray = new THREE.Mesh(
    new THREE.BoxGeometry(gCageW + 0.04, 0.06, gCageD + 0.04),
    darkTrimMat
  );
  gTray.position.y = 0.03;
  gremlinCageGroup.add(gTray);

  const gPostT = 0.018;
  const gPostH = gCageH - gPostT;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(gPostT, gPostH, gPostT), darkTrimMat);
      post.position.set(sx * (gCageW * 0.5), 0.06 + gPostH * 0.5, sz * (gCageD * 0.5));
      gremlinCageGroup.add(post);
    }
  }
  const gTopF = new THREE.Mesh(new THREE.BoxGeometry(gCageW + gPostT, gPostT, gPostT), darkTrimMat);
  gTopF.position.set(0, 0.06 + gCageH - gPostT * 0.5, -gCageD * 0.5);
  const gTopB = gTopF.clone();
  gTopB.position.z = gCageD * 0.5;
  const gTopL = new THREE.Mesh(new THREE.BoxGeometry(gPostT, gPostT, gCageD - gPostT), darkTrimMat);
  gTopL.position.set(-gCageW * 0.5, 0.06 + gCageH - gPostT * 0.5, 0);
  const gTopR = gTopL.clone();
  gTopR.position.x = gCageW * 0.5;
  gremlinCageGroup.add(gTopF, gTopB, gTopL, gTopR);

  const gWireW = gCageW - gPostT;
  const gWireH = gCageH - gPostT;
  const gWireD = gCageD - gPostT;
  const gFrontWire = new THREE.Mesh(new THREE.PlaneGeometry(gWireW, gWireH), wireMat);
  gFrontWire.position.set(0, 0.06 + gWireH * 0.5, -gCageD * 0.5 + 0.002);
  const gBackWire = new THREE.Mesh(new THREE.PlaneGeometry(gWireW, gWireH), wireMat);
  gBackWire.position.set(0, 0.06 + gWireH * 0.5, gCageD * 0.5 - 0.002);
  const gLeftWire = new THREE.Mesh(new THREE.PlaneGeometry(gWireD, gWireH), wireMat);
  gLeftWire.rotation.y = Math.PI * 0.5;
  gLeftWire.position.set(-gCageW * 0.5 + 0.002, 0.06 + gWireH * 0.5, 0);
  const gRightWire = gLeftWire.clone();
  gRightWire.position.x = gCageW * 0.5 - 0.002;
  const gTopWire = new THREE.Mesh(new THREE.PlaneGeometry(gWireW, gWireD), wireMat);
  gTopWire.rotation.x = Math.PI * 0.5;
  gTopWire.position.set(0, 0.06 + gCageH - gPostT * 0.5, 0);
  gremlinCageGroup.add(gFrontWire, gBackWire, gLeftWire, gRightWire, gTopWire);

  // Sculpted 1980s Gremlin crouched inside the cage facing NE toward the aisle
  const gremlin = createGremlinRig(1.04);
  gremlin.root.position.set(0, 0.06, 0.02);
  gremlin.root.rotation.y = Math.PI * 0.78;
  gremlinCageGroup.add(gremlin.root);

  // Removable weathered burgundy cloth draped organically with natural folds over the cage
  const clothMat = new THREE.MeshStandardMaterial({
    map: getGremlinClothTexture(),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
    side: THREE.DoubleSide,
  });
  const gremlinClothGroup = new THREE.Group();
  const drapedClothMesh = new THREE.Mesh(
    createDrapedCageClothGeometry(gCageW, gCageH, gCageD, 0.06),
    clothMat
  );
  drapedClothMesh.castShadow = false;
  drapedClothMesh.receiveShadow = false;
  gremlinClothGroup.add(drapedClothMesh);
  gremlinCageGroup.add(gremlinClothGroup);

  // Soft layered folded cloth bundle resting on the stand beside the cage once removed
  const foldedCloth = new THREE.Group();
  foldedCloth.position.set(0.24, 0.04, 0.18);
  foldedCloth.rotation.y = 0.32;
  foldedCloth.visible = false;
  const foldBase = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 7), clothMat);
  foldBase.scale.set(1.15, 0.34, 0.95);
  const foldTop = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 7), clothMat);
  foldTop.scale.set(1.02, 0.28, 0.88);
  foldTop.position.set(-0.02, 0.042, 0.015);
  foldTop.rotation.y = -0.35;
  foldedCloth.add(foldBase, foldTop);
  gremlinCageGroup.add(foldedCloth);

  let gremlinClothRemoved = false;
  let gremlinClothLift = 0;

  // B. Right Aquarium & Heat-Lamp Terrarium Rack (x = 74.55 .. 76.55)
  const aquaRackX = minX + 4.45; // 75.45
  buildWireRack(kit, aquaRackX, floorY, rightSideZ, 1.95, 0.72, [0.1, 0.76, 1.54, 2.32], 3.18, chromeMat, 'petshop-right-aqua-rack');
  // Bottom blue plastic bin & supply box
  kit.placeBoxOn(0.82, 0.54, 0.54, aquaRackX - 0.45, floorY + 0.12, rightSideZ, getSolidMaterial(0x1d4ed8, 0.58), { castShadow: false });
  kit.placeBoxOn(0.78, 0.52, 0.54, aquaRackX + 0.45, floorY + 0.12, rightSideZ, cardboardMat, { castShadow: false });
  // Mid tier: Red-orange heat-lamp Terrarium with 3D Turtle on bedding!
  animals.addTerrarium({
    x: aquaRackX, baseY: floorY + 0.79, z: rightSideZ,
    w: 1.72, h: 0.62, d: 0.58, facing: '-Z', occupant: 'turtle', phaseOffset: 1.1,
  });
  // Upper tier: Cyan-blue glowing Aquarium with animated Goldfish & Tropical Fish!
  animals.addAquarium({
    x: aquaRackX, baseY: floorY + 1.57, z: rightSideZ,
    w: 1.72, h: 0.66, d: 0.58, facing: '-Z', phaseOffset: 0.3,
  });
  // Top tier: Extra bird cages stacked near ceiling
  animals.addBirdCage({
    x: aquaRackX - 0.42, baseY: floorY + 2.35, z: rightSideZ,
    w: 0.78, h: 0.62, d: 0.48, trayHex: 0x16a34a,
    budgieColors: [0x84cc16, 0xfacc15], phaseOffset: 3.3,
  });
  animals.addBirdCage({
    x: aquaRackX + 0.45, baseY: floorY + 2.35, z: rightSideZ,
    w: 0.74, h: 0.58, d: 0.46, trayHex: 0x2563eb,
    budgieColors: [0x38bdf8, 0xa3e635], phaseOffset: 4.6,
  });

  // C. Old Cluttered Wooden Counter + Clunky Beige 90s Cash Register (x = 76.9 .. 80.5)
  const counterX = minX + 7.75; // 78.75
  const counterZ = maxZ - 1.38; // 19.22
  const counterW = 3.55;
  const counterH = 0.98;
  const counterD = 0.76;
  kit.placeBoxOn(counterW, counterH, counterD, counterX, floorY, counterZ, woodCounterMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'petshop-counter',
  });
  // Worn counter overhang top
  kit.placeBoxOn(counterW + 0.08, 0.05, counterD + 0.08, counterX, floorY + counterH, counterZ, woodShelfMat, {
    castShadow: false,
  });
  const counterTopY = floorY + counterH + 0.05;

  // Clunky Beige 90s Cash Register
  const regX = counterX + 0.35;
  const regZ = counterZ - 0.02;
  kit.placeBoxOn(0.48, 0.14, 0.46, regX, counterTopY, regZ, beigePlasticMat, { castShadow: false });
  kit.placeBoxOn(0.42, 0.24, 0.32, regX, counterTopY + 0.14, regZ + 0.04, beigePlasticMat, { castShadow: false });
  // Angled dark keypad & glowing green LCD price display
  kit.addBox(0.34, 0.12, 0.16, regX, counterTopY + 0.22, regZ - 0.08, darkTrimMat, { castShadow: false });
  kit.addBox(0.24, 0.06, 0.04, regX, counterTopY + 0.40, regZ + 0.06, createNeonMaterial(0x4ade80, 1.15), { castShadow: false });
  // Paper receipt roll
  kit.placeBoxOn(0.08, 0.12, 0.08, regX - 0.15, counterTopY + 0.36, regZ + 0.08, getSolidMaterial(0xf5f1e6, 0.8), { castShadow: false });
  // Counter clutter: cardboard box, stacked flyers, plastic jars
  kit.placeBoxOn(0.42, 0.24, 0.34, counterX - 1.15, counterTopY, counterZ + 0.04, cardboardMat, { castShadow: false });
  kit.placeBoxOn(0.32, 0.06, 0.26, counterX - 0.52, counterTopY, counterZ - 0.1, getSolidMaterial(0xe2d8c0, 0.85), { castShadow: false });
  kit.placeBoxOn(0.22, 0.26, 0.22, counterX + 1.25, counterTopY, counterZ + 0.06, getSolidMaterial(0xc9382a, 0.55), { castShadow: false });

  // D. Floor-to-Ceiling Wooden Wall Shelves behind & above the counter (clear of south wall, non-overlapping)
  const wallShelfZ = maxZ - 0.40;
  const shelfTexMatA = new THREE.MeshStandardMaterial({
    map: getPetFoodShelfTexture(9431),
    color: 0x787064,
    roughness: 0.82,
    envMapIntensity: 0.15,
  });
  const shelfTexMatB = new THREE.MeshStandardMaterial({
    map: getPetFoodShelfTexture(9432),
    color: 0x787064,
    roughness: 0.82,
    envMapIntensity: 0.15,
  });
  kit.placeBoxOn(5.5, 3.25, 0.30, minX + 8.41, floorY + 0.1, wallShelfZ, [
    woodShelfMat, woodShelfMat, woodShelfMat, woodShelfMat, woodShelfMat, shelfTexMatA,
  ], { castShadow: false });
  kit.placeBoxOn(2.6, 3.25, 0.30, minX + 4.35, floorY + 0.1, wallShelfZ, [
    woodShelfMat, woodShelfMat, woodShelfMat, woodShelfMat, woodShelfMat, shelfTexMatB,
  ], { castShadow: false });

  // 3D wooden shelf planks & hanging colorful leashes + tangled black power cables
  for (let sy = 0; sy < 5; sy++) {
    kit.addBox(8.2, 0.04, 0.34, minX + 7.1, floorY + 0.65 + sy * 0.56, wallShelfZ - 0.035, woodShelfMat, { castShadow: false });
  }
  const leashColors = [0xdc2626, 0x2563eb, 0xfacc15, 0x16a34a, 0xf97316, 0x9333ea];
  for (let l = 0; l < 10; l++) {
    const lx = minX + 5.75 + l * 0.24;
    const lh = 0.52 + (l % 3) * 0.16;
    kit.addBox(0.035, lh, 0.025, lx, floorY + 2.08 - lh * 0.5, wallShelfZ - 0.24, getSolidMaterial(leashColors[l % leashColors.length], 0.6), {
      castShadow: false,
    });
  }
  // Tangled black power cables & power strip snaking down between racks & wall shelves
  for (let c = 0; c < 6; c++) {
    const cx = minX + 5.38 + (c % 3) * 0.07;
    kit.addBox(0.014, 1.85, 0.014, cx, floorY + 1.35 + (c % 2) * 0.12, wallShelfZ - 0.28, cableBlackMat, {
      castShadow: false,
    });
  }
  kit.addBox(0.06, 0.32, 0.04, minX + 5.42, floorY + 1.48, wallShelfZ - 0.26, beigePlasticMat, { castShadow: false });

  // ==========================================================================
  // 4. BACK STORAGE AREA (x = 81.8 .. 85.9): Dim, Floor-to-Ceiling Clutter
  // ==========================================================================
  const storeX0 = maxX - 3.6;
  kit.addCollider({
    minX: storeX0 - 0.35,
    maxX: maxX,
    minY: floorY,
    maxY: ceilY,
    minZ: minZ,
    maxZ: maxZ,
    tag: 'petshop-back-storage',
  });

  // Floor-to-ceiling stacked cardboard boxes, crates & cages closing off the rear tube
  const stackPositions: Array<[number, number, number, number, number, number]> = [
    // [x, y, z, w, h, d]
    [storeX0 + 0.35, floorY, minZ + 0.85, 0.95, 0.72, 0.82],
    [storeX0 + 0.35, floorY + 0.72, minZ + 0.85, 0.88, 0.68, 0.76],
    [storeX0 + 0.35, floorY + 1.40, minZ + 0.85, 0.82, 0.62, 0.72],
    [storeX0 + 0.35, floorY + 2.02, minZ + 0.85, 0.76, 0.64, 0.66],
    [storeX0 + 0.55, floorY, midZ + 0.15, 1.05, 0.76, 0.92],
    [storeX0 + 0.55, floorY + 0.76, midZ + 0.15, 0.92, 0.70, 0.82],
    [storeX0 + 0.55, floorY + 1.46, midZ + 0.15, 0.86, 0.66, 0.76],
    [storeX0 + 0.45, floorY, maxZ - 0.95, 0.98, 0.74, 0.86],
    [storeX0 + 0.45, floorY + 0.74, maxZ - 0.95, 0.90, 0.68, 0.78],
    [storeX0 + 0.45, floorY + 1.42, maxZ - 0.95, 0.84, 0.66, 0.72],
    [storeX0 + 1.88, floorY, midZ - 0.4, 1.45, 2.85, 1.65],
    [storeX0 + 1.92, floorY, maxZ - 1.1, 1.35, 2.75, 1.35],
  ];
  for (let i = 0; i < stackPositions.length; i++) {
    const [sx, sy, sz, sw, sh, sd] = stackPositions[i];
    const isWire = i % 3 === 1;
    const mat = isWire ? wireMat : cardboardMat;
    // Clean vertical inset on DoubleSide wire crates avoids coplanar faces with floor & cardboard boxes
    const yOff = isWire ? 0.024 : 0;
    const hAdj = isWire ? sh - 0.048 : sh;
    kit.placeBoxOn(sw, hAdj, sd, sx, sy + yOff, sz, mat, { castShadow: false });
  }
  // Extra small stacked bird cages high up in the back storage view
  animals.addBirdCage({
    x: storeX0 + 0.35, baseY: floorY + 2.66, z: minZ + 0.85,
    w: 0.72, h: 0.56, d: 0.48, trayHex: 0xd97706,
    budgieColors: [0xfacc15], phaseOffset: 9.0,
  });
  animals.addBirdCage({
    x: storeX0 + 0.55, baseY: floorY + 2.12, z: midZ + 0.15,
    w: 0.74, h: 0.60, d: 0.48, trayHex: 0x0f766e,
    budgieColors: [0x4ade80], phaseOffset: 9.8,
  });

  // ==========================================================================
  // 5. NPCs: Ancient Chinese Elder Shopkeeper + 2 Winter-Jacket Customers
  // ==========================================================================
  npcs.push(buildElderShopkeeper(kit.group, counterX + 0.35, floorY, counterZ + 0.64, Math.PI));

  // Customer 1: Thick winter parka with fur-trimmed hood & blue backpack
  npcs.push(buildCustomerWithBackpack(kit.group, counterX - 0.52, floorY, counterZ - 0.82, 0.18));

  // Customer 2: Thick black winter jacket talking to shopkeeper
  npcs.push(
    createCharacter(kit.group, {
      x: counterX + 0.32,
      y: floorY,
      z: counterZ - 0.78,
      yaw: -0.15, // Facing +Z toward shopkeeper
      shirtHex: 0x181a1f,
      pantsHex: 0x272a30,
      skinHex: 0xc8926e,
      hairHex: 0x1c1512,
      bodyBuild: 'average',
      behavior: 'idleStanding',
      phase: 2.3,
    })
  );

  // ==========================================================================
  // 6. GRABBABLE VR PROPS (Pet Food Bags & Cardboard Boxes on Floor)
  // ==========================================================================
  if (ctx.grabbables) {
    const foodBags: Array<{ id: string; label: string; x: number; z: number; hex: number }> = [
      { id: 'petshop-food-bag-1', label: 'Vogelfutter-Beutel', x: minX + 3.62, z: minZ + 1.24, hex: 0xc9382a },
      { id: 'petshop-food-bag-2', label: 'Hundefutter-Sack', x: minX + 6.45, z: minZ + 1.26, hex: 0x2c7a3f },
    ];
    for (const bag of foodBags) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), getSolidMaterial(bag.hex, 0.75));
      mesh.position.set(bag.x, floorY + 0.17, bag.z);
      mesh.rotation.y = 0.35;
      kit.group.add(mesh);
      ctx.grabbables.push({
        id: bag.id,
        label: bag.label,
        mesh,
        grabRadius: 0.28,
        centerOffsetY: 0,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.22,
        held: false,
        sleeping: true,
      });
    }

    const grabBoxes: Array<{ id: string; label: string; x: number; z: number }> = [
      { id: 'petshop-box-1', label: 'Futter-Karton', x: minX + 2.95, z: maxZ - 1.48 },
      { id: 'petshop-box-2', label: 'Vogelsand-Karton', x: minX + 6.12, z: maxZ - 1.45 },
    ];
    for (const bx of grabBoxes) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), cardboardMat);
      mesh.position.set(bx.x, floorY + 0.12, bx.z);
      mesh.rotation.y = -0.22;
      kit.group.add(mesh);
      ctx.grabbables.push({
        id: bx.id,
        label: bx.label,
        mesh,
        grabRadius: 0.3,
        centerOffsetY: 0,
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.28,
        held: false,
        sleeping: true,
      });
    }
  }

  // ==========================================================================
  // 7. INTERACTIVE COMPANIONS (Shop Dog "Bello", Counter Cat "Mimi", Fetch Ball)
  // ==========================================================================
  const companions = buildPetShopCompanions({
    parent: intKit.group,
    grabbables: ctx.grabbables,
    floorY,
    minX,
    maxX,
    minZ,
    maxZ,
    counterX,
    counterZ,
    counterTopY,
  });

  // ==========================================================================
  // 8. INTERACTABLES ([F] Monkey Greet, Cage Door, Petting, Pet Shop Counter)
  // ==========================================================================
  const life: AnimatedPetShopLife = animals.finish();

  if (ctx.interactables) {
    ctx.interactables.push(
      {
        id: 'petshop-pet-dog',
        label: '[F] Hund Bello streicheln',
        position: companions.dogHomePos.clone().add(new THREE.Vector3(0, 0.5, 0)),
        radius: 1.9,
        onInteract: () => {
          companions.triggerDesktopPet('dog');
          ctx.shopHooks?.onJobNotice?.(
            '🐶 Bello wedelt begeistert mit dem Schwanz! Wirf den gelben Tennisball zum Apportieren!'
          );
        },
      },
      {
        id: 'petshop-pet-cat',
        label: '[F] Katze Mimi streicheln',
        position: companions.catHomePos.clone().add(new THREE.Vector3(0, 0.25, -0.45)),
        radius: 1.85,
        onInteract: () => {
          companions.triggerDesktopPet('cat');
          ctx.shopHooks?.onJobNotice?.('🐱 Mimi schließt die Augen und schnurrt zufrieden auf dem Tresen!');
        },
      },
      {
        id: 'petshop-monkey-greet',
        label: '[F] Kapuzineräffchen begrüßen',
        position: monkeyWorldPos.clone().add(new THREE.Vector3(0, 0, -0.55)),
        radius: 2.0,
        onInteract: () => {
          life.triggerMonkeyGreet();
          ctx.shopHooks?.onJobNotice?.('🐒 Das Kapuzineräffchen klatscht neugierig und schnattert dich an!');
        },
      },
      {
        id: 'petshop-monkey-door',
        label: '[F] Käfigtür bewegen',
        getLabel: () => (monkeyDoorOpen ? '[F] Käfigtür schließen' : '[F] Käfigtür leicht öffnen'),
        position: monkeyWorldPos.clone().add(new THREE.Vector3(-0.32, -0.05, -0.58)),
        radius: 1.85,
        onInteract: () => {
          monkeyDoorOpen = !monkeyDoorOpen;
        },
      },
      {
        id: 'petshop-gremlin-cloth',
        label: '[F] Tuch vom Käfig nehmen',
        getLabel: () =>
          gremlinClothRemoved ? '[F] Tuch wieder über den Käfig legen' : '[F] Tuch vom Käfig nehmen',
        position: new THREE.Vector3(gremlinX + 0.15, floorY + 1.05, gremlinZ - 0.45),
        radius: 2.1,
        onInteract: () => {
          gremlinClothRemoved = !gremlinClothRemoved;
          if (gremlinClothRemoved) {
            ctx.shopHooks?.onJobNotice?.(
              '👹 Ein Gremlin! Nicht dem Licht aussetzen, nicht nass machen — und niemals nach Mitternacht füttern!'
            );
          } else {
            ctx.shopHooks?.onJobNotice?.('🧣 Du deckst den Käfig schnell wieder mit dem Tuch ab...');
          }
        },
      }
    );

    if (ctx.shopHooks) {
      const hooks = ctx.shopHooks;
      ctx.interactables.push({
        id: 'shop-petshop',
        label: '[F] Einkaufen — NY Zooladen (Puppies & Birds)',
        position: new THREE.Vector3(counterX - 0.1, floorY + 1.1, counterZ - 0.75),
        radius: 2.6,
        onInteract: () => hooks.onOpenShop('petshop'),
      });
    }
  }

  // Invisible camera-occluding proxy volumes around all wire racks, cages, aquariums & back storage
  // so the 3rd-person camera never clips inside a cage or behind a shelving unit.
  const camProxyMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const addCamBlocker = (w: number, h: number, d: number, cx: number, cyBottom: number, cz: number): void => {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), camProxyMat);
    proxy.position.set(cx, cyBottom + h * 0.5, cz);
    kit.group.add(proxy);
    ctx.worldMeshes.push(proxy);
  };
  // Left wall wire racks, stacked bird cages & terrariums
  addCamBlocker(7.35, wallH, 1.06, minX + 5.55, floorY, minZ + 0.68);
  // Right foreground monkey crate & hero capuchin cage
  addCamBlocker(1.18, 1.95, 1.08, monkeyX, floorY, monkeyZ);
  // South-west corner Gremlin stand & covered cage
  addCamBlocker(0.9, 1.55, 0.8, gremlinX, floorY, gremlinZ);
  // Right aquarium & heat-lamp terrarium rack
  addCamBlocker(2.12, wallH, 0.94, aquaRackX, floorY, rightSideZ);
  // Rear back storage stacked cages & boxes
  addCamBlocker(4.15, wallH, totalDepthZ, storeX0 + 1.65, floorY, midZ);

  // Merge all static single-material geometries into minimal draw-calls
  facadeKit.flush();
  intKit.flush();

  const shopCenterX = midX;
  const shopCenterZ = midZ;

  return {
    interiorGroup: intKit.group,
    interactive: companions.interactive,
    update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void {
      if (!intKit.group.visible) return;
      // Proximity gate: skip per-frame animations when player is > 28m away
      if (playerPos) {
        const dx = playerPos.x - shopCenterX;
        const dz = playerPos.z - shopCenterZ;
        if (dx * dx + dz * dz > 784) {
          return;
        }
      }

      // Smoothly animate interactive monkey cage door
      const targetAngle = monkeyDoorOpen ? -1.15 : 0;
      monkeyDoorAngle += (targetAngle - monkeyDoorAngle) * Math.min(1, dt * 6.5);
      monkeyDoorPivot.rotation.y = monkeyDoorAngle;

      // Smoothly animate removable cloth cover & mischievous Gremlin in SW corner
      const targetLift = gremlinClothRemoved ? 1 : 0;
      gremlinClothLift += (targetLift - gremlinClothLift) * Math.min(1, dt * 5.5);
      const clothHidden = gremlinClothLift > 0.92;
      gremlinClothGroup.visible = !clothHidden;
      foldedCloth.visible = gremlinClothRemoved && gremlinClothLift > 0.55;
      if (!clothHidden) {
        gremlinClothGroup.position.set(
          gremlinClothLift * 0.22,
          gremlinClothLift * 0.42,
          gremlinClothLift * 0.12
        );
        const s = 1 - gremlinClothLift * 0.55;
        gremlinClothGroup.scale.set(s, Math.max(0.15, 1 - gremlinClothLift * 0.8), s);
      }
      if (gremlinClothRemoved) {
        gremlin.body.position.y = Math.abs(Math.sin(elapsed * 5.2)) * 0.032;
        gremlin.head.rotation.y = Math.sin(elapsed * 3.1) * 0.34;
        gremlin.head.rotation.x = Math.sin(elapsed * 4.4) * 0.14;
        gremlin.leftEar.rotation.z = Math.sin(elapsed * 9.5) * 0.18;
        gremlin.rightEar.rotation.z = -Math.sin(elapsed * 9.5 + 0.6) * 0.18;
        gremlin.leftArm.rotation.x = -0.55 + Math.sin(elapsed * 7.8) * 0.38;
        gremlin.rightArm.rotation.x = -0.55 + Math.cos(elapsed * 7.8) * 0.38;
      } else {
        gremlin.body.position.y = Math.sin(elapsed * 1.4) * 0.005;
        gremlin.head.rotation.y = 0;
        gremlin.head.rotation.x = 0.08;
        gremlin.leftArm.rotation.x = 0;
        gremlin.rightArm.rotation.x = 0;
      }

      // Flickering yellowish fluorescent ceiling tubes (tube #1 has authentic 90s ballast flicker)
      for (let i = 0; i < fluorTubeMats.length; i++) {
        if (i === 1) {
          const wave = Math.sin(elapsed * 23.0) * Math.sin(elapsed * 7.3);
          const dip = wave > 0.72 ? 0.55 : 0;
          fluorTubeMats[i].emissiveIntensity = 1.15 - dip;
        } else {
          fluorTubeMats[i].emissiveIntensity = 1.15 + Math.sin(elapsed * 5.2 + i * 2.1) * 0.04;
        }
      }

      // Animate all living animals (monkey, budgies, fish, bubbles, turtle/lizards)
      life.update(elapsed, dt, playerPos);
      companions.update(elapsed, dt, playerPos);

      // Animate NPCs
      for (let i = 0; i < npcs.length; i++) {
        npcs[i].update(elapsed);
      }
    },
  };
}
