import * as THREE from 'three';
import type { AABB, RagdollNpc, ShopHooks, WorldInteractable } from '../types';
import { createRagdollNpc } from '../engine/RagdollSystem';
import {
  BOARDWALK_HEIGHT,
  BOARDWALK_MAX_X,
  createSeededRandom,
  getBeachSandHeight,
} from './CityLayout';
import { buildBeachCruiser, type BeachCruiserStyle } from '../vehicles/BicycleBuilder';
import { WorldBuilder } from './kit/BuildKit';
import { buildCharacterRig, type CharacterRig } from './kit/CharacterFactory';
import {
  createCanvas,
  createWallMaterial,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from './kit/MaterialLibrary';

export interface BoardwalkLifeContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  ragdollNpcs?: RagdollNpc[];
  shopHooks?: ShopHooks;
}

export interface BoardwalkLifeHandle {
  update(elapsed: number, playerPos?: THREE.Vector3): void;
}

interface WalkerNpc {
  rig: CharacterRig;
  ragdoll?: RagdollNpc;
  x: number;
  minZ: number;
  maxZ: number;
  speed: number;
  phase: number;
  isJogger: boolean;
}

interface StaticNpc {
  rig: CharacterRig;
  ragdoll?: RagdollNpc;
  mode: 'seated' | 'chat' | 'dancer' | 'clap' | 'vendor' | 'artist';
  phase: number;
  baseY: number;
}

interface Seagull {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  altitude: number;
  speed: number;
  phase: number;
}

interface RoamingIceVendor {
  group: THREE.Group;
  vendorRig: CharacterRig;
  wheels: THREE.Group[];
  interactable: WorldInteractable;
  x: number;
  z: number;
  minZ: number;
  maxZ: number;
  dir: 1 | -1;
  speed: number;
  isBeach: boolean;
  pauseUntil: number;
  wheelAngle: number;
  walkCycle: number;
}

// ============================================================================
// Procedural Textures for Boardwalk Street-Life Props
// ============================================================================

function getRoamingCartMenuTexture(): THREE.CanvasTexture {
  return getCachedTexture('roaming-icecream-menu', () => {
    const [c, ctx] = createCanvas(256, 96);
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(0, 78, 256, 18);

    // Colorful popsicles & ice-cream cones graphics
    const pops: Array<[number, string]> = [
      [26, '#78350f'], [58, '#f472b6'], [90, '#fb923c'], [122, '#38bdf8'],
      [154, '#facc15'], [186, '#ef4444'], [218, '#a855f7'],
    ];
    for (const [px, col] of pops) {
      ctx.fillStyle = '#d6b285';
      ctx.fillRect(px - 2, 54, 4, 18);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(px - 10, 14, 20, 42, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(px - 6, 19, 4, 28);
    }
    return makeCanvasTexture(c);
  });
}

function getRoamingCartSideTexture(): THREE.CanvasTexture {
  return getCachedTexture('roaming-icecream-side', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 128);
    // Classic red round soda/ice emblem
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(178, 64, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PALM', 178, 54);
    ctx.fillText('COLA', 178, 76);

    // Heart ice-cream logo on left
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(62, 64, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText('EIS', 62, 66);
    return makeCanvasTexture(c);
  });
}

function getBeachUmbrellaPatternTexture(): THREE.CanvasTexture {
  return getCachedTexture('roaming-icecream-umbrella', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    const rings: Array<[number, number, number, string]> = [
      [52, 62, 22, '#38bdf8'], [128, 48, 26, '#facc15'], [202, 72, 20, '#38bdf8'],
      [74, 154, 28, '#facc15'], [172, 162, 24, '#38bdf8'], [126, 214, 20, '#fb923c'],
      [34, 198, 18, '#38bdf8'], [220, 204, 18, '#facc15'],
    ];
    for (const [rx, ry, rr, col] of rings) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    return makeCanvasTexture(c, 2, 1);
  });
}

function createRoamingIceVendor(
  parent: THREE.Object3D,
  interactables: WorldInteractable[],
  shopHooks: ShopHooks | undefined,
  opts: {
    id: string;
    x: number;
    startZ: number;
    minZ: number;
    maxZ: number;
    dir: 1 | -1;
    speed: number;
    isBeach: boolean;
    shirtHex: number;
    hairHex: number;
  }
): RoamingIceVendor {
  const group = new THREE.Group();
  parent.add(group);

  const whiteSteelMat = getSolidMaterial(0xf1f5f9, 0.45, 0.35);
  const tireMat = getSolidMaterial(0x18181b, 0.86, 0.04);
  const rimMat = getSolidMaterial(0xd4d4d8, 0.35, 0.78);
  const basketMat = getSolidMaterial(0xf8fafc, 0.65, 0.04);
  const sideMat = createWallMaterial({ map: getRoamingCartSideTexture(), roughness: 0.48 });
  const menuMat = createWallMaterial({ map: getRoamingCartMenuTexture(), roughness: 0.52 });
  const yellowMat = getSolidMaterial(0xfacc15, 0.48, 0.05);
  const umbrellaMat = createWallMaterial({
    map: getBeachUmbrellaPatternTexture(),
    roughness: 0.68,
    side: THREE.DoubleSide,
  });

  // Cart sits forward (+Z), vendor walks right behind it (-Z) pushing the handlebar!
  const cartGroup = new THREE.Group();
  cartGroup.position.set(0, 0, 0.42);
  group.add(cartGroup);

  // 2 large spoked bicycle wheels on left & right sides (x = ±0.48)
  const wheels: THREE.Group[] = [];
  const tireGeo = new THREE.TorusGeometry(0.31, 0.036, 7, 18);
  tireGeo.rotateY(Math.PI * 0.5);
  const spokeGeo = new THREE.BoxGeometry(0.015, 0.58, 0.015);

  for (const wx of [-0.46, 0.46]) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.33, 0.05);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    wGroup.add(tire);
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (s / 4) * Math.PI;
      wGroup.add(spoke);
    }
    cartGroup.add(wGroup);
    wheels.push(wGroup);
  }

  // Yellow insulated cooler box
  const cooler = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.62, 1.05),
    [sideMat, sideMat, yellowMat, yellowMat, sideMat, sideMat]
  );
  cooler.position.set(0, 0.68, 0.06);
  cooler.castShadow = true;
  cooler.receiveShadow = true;
  cartGroup.add(cooler);

  // Upper ice-cream menu display panel (colorful popsicles & cones)
  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.34, 1.08),
    [menuMat, menuMat, whiteSteelMat, whiteSteelMat, menuMat, menuMat]
  );
  menuBoard.position.set(0, 1.16, 0.06);
  menuBoard.castShadow = true;
  cartGroup.add(menuBoard);

  // White tubular frame & push handlebar toward vendor (-Z)
  for (const fx of [-0.38, 0.38]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 6), whiteSteelMat);
    bar.rotation.x = Math.PI * 0.5;
    bar.position.set(fx, 0.96, -0.58);
    cartGroup.add(bar);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), whiteSteelMat);
  handle.rotation.z = Math.PI * 0.5;
  handle.position.set(0, 0.96, -0.8);
  cartGroup.add(handle);

  // White front/rear utility basket hanging near the push handle
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.28), basketMat);
  basket.position.set(0, 0.88, -0.62);
  basket.castShadow = true;
  cartGroup.add(basket);

  // Tall white umbrella pole + big patterned beach umbrella (white with blue/yellow rings)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.65, 8), whiteSteelMat);
  pole.position.set(0, 1.72, -0.08);
  cartGroup.add(pole);

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.38, 10, 1, true), umbrellaMat);
  canopy.position.set(0, 2.48, -0.08);
  canopy.castShadow = true;
  cartGroup.add(canopy);

  // Vendor pushing the cart from behind (z = -0.65, facing +Z)
  const vendorRig = buildCharacterRig({
    shirtHex: opts.shirtHex,
    pantsHex: 0x3b5998, // Classic denim skirt/shorts
    skinHex: 0xdca583,
    hairHex: opts.hairHex,
    shoeHex: 0xdca583, // Barefoot on beach / sandals
    hasGlasses: true,
    counterArmPose: true,
  });
  // Sculpted wavy shoulder hair locks for the beach vendor
  const hairMat = getSolidMaterial(opts.hairHex, 0.78, 0.02);
  for (const sx of [-0.11, 0.0, 0.11]) {
    const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.16, 4, 8), hairMat);
    lock.position.set(sx, 0.04, -0.095);
    lock.rotation.x = 0.2;
    vendorRig.head.add(lock);
  }
  vendorRig.root.position.set(0, 0, -0.66);
  group.add(vendorRig.root);

  const flavors = [
    'Erdbeer-Waffeleis',
    'Mango-Sorbet',
    'Miami-Schoko-Cornetto',
    'Kokos-Eis am Stiel',
    'Pistazien-Gelato',
  ];
  let flavorIdx = 0;

  const initY = opts.isBeach ? getBeachSandHeight(opts.x, opts.startZ) : BOARDWALK_HEIGHT;
  group.position.set(opts.x, initY, opts.startZ);

  const interactable: WorldInteractable = {
    id: opts.id,
    label: '[F] Eis kaufen ($4) — Mobiler Eiswagen (+20 HP)',
    position: new THREE.Vector3(opts.x, initY + 1.0, opts.startZ),
    radius: 3.4,
    onInteract: () => {
      const flavor = flavors[flavorIdx % flavors.length];
      flavorIdx++;
      vendor.pauseUntil = lastElapsed + 2.4;
      shopHooks?.onBuyIceCream?.(4, flavor);
    },
  };
  interactables.push(interactable);

  const vendor: RoamingIceVendor = {
    group,
    vendorRig,
    wheels,
    interactable,
    x: opts.x,
    z: opts.startZ,
    minZ: opts.minZ,
    maxZ: opts.maxZ,
    dir: opts.dir,
    speed: opts.speed,
    isBeach: opts.isBeach,
    pauseUntil: 0,
    wheelAngle: 0,
    walkCycle: 0,
  };
  return vendor;
}

let lastElapsed = 0;

function getIceCreamSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('boardwalk-icecream-sign', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 116);
    ctx.fillStyle = '#0d9488';
    ctx.font = '900 36px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PALM ICE', 128, 46);
    ctx.fillStyle = '#db2777';
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText('GELATO · LIMO · $3', 128, 92);
    return makeCanvasTexture(c);
  });
}

function getSunsetPaintingTexture(): THREE.CanvasTexture {
  return getCachedTexture('boardwalk-sunset-painting', () => {
    const [c, ctx] = createCanvas(128, 160);
    const grad = ctx.createLinearGradient(0, 0, 0, 110);
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(0.5, '#db2777');
    grad.addColorStop(1, '#fb923c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 110);
    // Sun disc
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(64, 78, 22, 0, Math.PI * 2);
    ctx.fill();
    // Ocean
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 108, 128, 52);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(46, 114, 36, 4);
    ctx.fillRect(52, 124, 24, 3);
    // Palm silhouette
    ctx.fillStyle = '#18181b';
    ctx.fillRect(20, 44, 6, 90);
    ctx.beginPath();
    ctx.ellipse(24, 44, 22, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(24, 44, 20, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    return makeCanvasTexture(c);
  });
}

function getBoomboxFaceTexture(): THREE.CanvasTexture {
  return getCachedTexture('boardwalk-boombox-face', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#27272a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);
    // Twin round speakers
    for (const sx of [54, 202]) {
      ctx.fillStyle = '#111114';
      ctx.beginPath();
      ctx.arc(sx, 70, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d4d4d8';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#3f3f46';
      ctx.beginPath();
      ctx.arc(sx, 70, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cassette deck & tuner bar
    ctx.fillStyle = '#18181b';
    ctx.fillRect(102, 52, 52, 42);
    ctx.strokeStyle = '#71717a';
    ctx.lineWidth = 2;
    ctx.strokeRect(102, 52, 52, 42);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(104, 24, 48, 12);
    return makeCanvasTexture(c);
  });
}

// ============================================================================
// Procedural Boardwalk Street-Life Props
// ============================================================================

function addIceCreamCart(wb: WorldBuilder, x: number, y: number, z: number): void {
  const bodyMat = getSolidMaterial(0x2dd4bf, 0.48, 0.08);
  const trimMat = getSolidMaterial(0xf472b6, 0.45, 0.06);
  const chromeMat = getSolidMaterial(0xd1d5db, 0.32, 0.78);
  const wheelMat = getSolidMaterial(0x18181b, 0.85, 0.04);
  const signMat = createWallMaterial({ map: getIceCreamSignTexture(), roughness: 0.5 });

  // Wheels
  for (const wz of [-0.55, 0.55]) {
    const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 12);
    wGeo.rotateZ(Math.PI * 0.5);
    wb.addStaticGeometry(wGeo, wheelMat, x - 0.54, y + 0.24, z + wz);
    wb.addStaticGeometry(wGeo.clone(), wheelMat, x + 0.54, y + 0.24, z + wz);
  }

  // Insulated cooler cart body
  wb.placeBoxOn(1.02, 0.88, 1.55, x, y + 0.22, z, bodyMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'boardwalk-icecream-cart',
  });
  wb.placeBoxOn(1.08, 0.08, 1.62, x, y + 1.08, z, trimMat);

  // Sign on west-facing front (-X)
  wb.addStaticGeometry(new THREE.BoxGeometry(0.04, 0.56, 1.12), signMat, x - 0.53, y + 0.72, z, {
    castShadow: false,
  });

  // Push handle on north end
  const handleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8);
  handleGeo.rotateZ(Math.PI * 0.5);
  wb.addStaticGeometry(handleGeo, chromeMat, x, y + 1.05, z - 0.96);

  // Umbrella pole + bright striped canopy
  const poleGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.35, 8);
  wb.addStaticGeometry(poleGeo, chromeMat, x, y + 1.45, z);
  const canopyGeo = new THREE.ConeGeometry(1.38, 0.44, 8);
  wb.addStaticGeometry(canopyGeo, trimMat, x, y + 2.68, z);
}

function addArtistEasel(wb: WorldBuilder, x: number, y: number, z: number): void {
  const woodMat = getSolidMaterial(0x7c5334, 0.84, 0.02);
  const paintMat = createWallMaterial({ map: getSunsetPaintingTexture(), roughness: 0.72 });

  // Tripod legs
  const legGeo = new THREE.BoxGeometry(0.05, 1.58, 0.05);
  wb.addStaticGeometry(legGeo, woodMat, x - 0.16, y + 0.76, z - 0.26, { rotZ: -0.16, rotX: 0.12 });
  wb.addStaticGeometry(legGeo.clone(), woodMat, x - 0.16, y + 0.76, z + 0.26, { rotZ: -0.16, rotX: -0.12 });
  wb.addStaticGeometry(legGeo.clone(), woodMat, x + 0.34, y + 0.76, z, { rotZ: 0.32 });

  // Canvas frame + painting facing west (-X)
  wb.addStaticGeometry(new THREE.BoxGeometry(0.06, 0.78, 0.62), woodMat, x - 0.12, y + 1.12, z, { rotZ: -0.18 });
  wb.addStaticGeometry(new THREE.BoxGeometry(0.03, 0.72, 0.56), paintMat, x - 0.16, y + 1.12, z, {
    rotZ: -0.18,
    castShadow: false,
  });

  const box: AABB = {
    minX: x - 0.42,
    maxX: x + 0.48,
    minY: y,
    maxY: y + 1.55,
    minZ: z - 0.42,
    maxZ: z + 0.42,
    tag: 'boardwalk-easel',
  };
  wb.addCollider(box);
}

function addBoombox(wb: WorldBuilder, x: number, y: number, z: number, rotY: number): void {
  const bodyMat = getSolidMaterial(0x27272a, 0.45, 0.45);
  const faceMat = createWallMaterial({ map: getBoomboxFaceTexture(), roughness: 0.42, metalness: 0.2 });
  const handleMat = getSolidMaterial(0xd4d4d8, 0.32, 0.75);

  wb.addStaticGeometry(new THREE.BoxGeometry(0.24, 0.3, 0.62), bodyMat, x, y + 0.15, z, { rotY });
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  wb.addStaticGeometry(
    new THREE.BoxGeometry(0.02, 0.26, 0.58),
    faceMat,
    x - cos * 0.125,
    y + 0.15,
    z + sin * 0.125,
    { rotY, castShadow: false }
  );
  wb.addStaticGeometry(new THREE.BoxGeometry(0.04, 0.04, 0.46), handleMat, x, y + 0.34, z, { rotY });
}

export interface BoulevardBikeStationSpec {
  readonly stationId: string;
  readonly rackX: number;
  readonly rackZ: number;
  readonly lockedZ: number;
  readonly unlockedX: number;
  readonly unlockedZ: number;
  readonly unlockedYaw: number;
  readonly lockedStyle: BeachCruiserStyle;
  readonly unlockedStyle: BeachCruiserStyle;
}

const RACK_EAST_X = BOARDWALK_MAX_X - 2.55; // 139.45 along promenade east lane

export const BOULEVARD_BIKE_STATIONS: readonly BoulevardBikeStationSpec[] = [
  {
    stationId: 'north',
    rackX: RACK_EAST_X,
    rackZ: -14.0,
    lockedZ: -14.54,
    unlockedX: RACK_EAST_X - 1.1,
    unlockedZ: -13.4,
    unlockedYaw: -Math.PI * 0.5, // Facing West (-X) toward promenade & Sunset Boulevard
    lockedStyle: {
      name: "Flamingo Cruiser '86",
      frameColor: 0xf472b6,
      accentColor: 0x38bdf8,
      saddleColor: 0xf5f0e6,
      hasBasket: true,
      tankTitle: 'FLAMINGO',
    },
    unlockedStyle: {
      name: "Ocean Cruiser '86",
      frameColor: 0x14b8a6,
      accentColor: 0xf43f5e,
      saddleColor: 0x8b4a24,
      hasBasket: true,
      tankTitle: "OCEAN '86",
    },
  },
  {
    stationId: 'south',
    rackX: RACK_EAST_X,
    rackZ: 26.0,
    lockedZ: 25.46,
    unlockedX: RACK_EAST_X - 1.1,
    unlockedZ: 26.6,
    unlockedYaw: -Math.PI * 0.5, // Facing West (-X) toward promenade & Ocean Drive
    lockedStyle: {
      name: "Sunburst Cruiser '86",
      frameColor: 0xfbbf24,
      accentColor: 0xef4444,
      saddleColor: 0x6b3718,
      hasBasket: false,
      tankTitle: 'SUNBURST',
    },
    unlockedStyle: {
      name: "Vice Mint Cruiser '86",
      frameColor: 0x2dd4bf,
      accentColor: 0xff3e9d,
      saddleColor: 0xf5f0e6,
      hasBasket: true,
      tankTitle: "VICE '86",
    },
  },
];

interface LockedBikeVisual {
  root: THREE.Group;
  baseYaw: number;
  rattleTimer: number;
}

function addBoulevardBikeStation(
  wb: WorldBuilder,
  spec: BoulevardBikeStationSpec,
  y: number,
  interactables: WorldInteractable[],
  shopHooks: ShopHooks | undefined,
  lockedBikesOut: LockedBikeVisual[]
): void {
  const steelMat = getSolidMaterial(0xd4d4d8, 0.26, 0.86);
  const darkBaseMat = getSolidMaterial(0x3f3f46, 0.48, 0.72);

  // Grounded heavy steel base rail & anchor plates bolted to the boardwalk deck
  wb.placeBoxOn(0.26, 0.024, 2.24, spec.rackX, y, spec.rackZ, darkBaseMat);
  for (const bz of [-0.98, 0, 0.98]) {
    wb.placeBoxOn(0.32, 0.036, 0.12, spec.rackX, y, spec.rackZ + bz, steelMat);
  }

  // Two heavy tubular galvanized Sheffield U-hoops (Anlehnbügel):
  // Hoop 1 stands right alongside the locked cruiser (+0.10m Z offset so the U-lock wraps around its front post without intersecting the tire!)
  // Hoop 2 stands at the southern slot beside the unlocked rideable cruiser
  const hoopZs = [spec.lockedZ + 0.1, spec.unlockedZ + 0.24];
  for (const cz of hoopZs) {
    const hoop = new THREE.TorusGeometry(0.34, 0.026, 8, 18, Math.PI);
    wb.addStaticGeometry(hoop, steelMat, spec.rackX - 0.14, y + 0.44, cz);
    for (const postX of [spec.rackX - 0.48, spec.rackX + 0.2]) {
      wb.addStaticGeometry(
        new THREE.CylinderGeometry(0.026, 0.026, 0.44, 10),
        steelMat,
        postX,
        y + 0.22,
        cz
      );
    }
    // Horizontal cross-bar inside the U-hoop for locking frames
    wb.addStaticGeometry(
      new THREE.BoxGeometry(0.64, 0.026, 0.026),
      steelMat,
      spec.rackX - 0.14,
      y + 0.42,
      cz
    );
  }

  // High-detail locked 1980s Beach Cruiser wheeled nose-in (+X) with hardened U-Lock & security cable around the rack hoop!
  const lockedBike = buildBeachCruiser(spec.lockedStyle, { withLock: true });
  const lockedX = spec.rackX - 0.98;
  const baseYaw = Math.PI * 0.5; // Nose (+Z) faces East (+X) directly into the steel U-hoop at rackX - 0.48!
  lockedBike.root.position.set(lockedX, y, spec.lockedZ);
  lockedBike.root.rotation.y = baseYaw;
  lockedBike.frontWheelPivots[0].rotation.y = 0.12;
  wb.group.add(lockedBike.root);

  const visualState: LockedBikeVisual = {
    root: lockedBike.root,
    baseYaw,
    rattleTimer: 0,
  };
  lockedBikesOut.push(visualState);

  interactables.push({
    id: `locked-bike-${spec.stationId}`,
    label: `🔒 [F] ${spec.lockedStyle.name} — Mit Bügelschloss angeschlossen`,
    position: new THREE.Vector3(lockedX, y + 0.75, spec.lockedZ),
    radius: 2.05,
    onInteract: () => {
      visualState.rattleTimer = 0.42;
      shopHooks?.onLockedBike?.(spec.lockedStyle.name);
    },
  });

  // Collider covers ONLY the northern locked bike + eastern steel rack posts so the southern unlocked bike rides out cleanly!
  const lockedBox: AABB = {
    minX: lockedX - 0.88,
    maxX: spec.rackX + 0.26,
    minY: y,
    maxY: y + 1.02,
    minZ: spec.rackZ - 1.05,
    maxZ: spec.rackZ - 0.1,
    tag: `boardwalk-bikerack-locked-${spec.stationId}`,
  };
  wb.addCollider(lockedBox);
  wb.addVehicleCollider(lockedBox);

  const southRackHoopBox: AABB = {
    minX: spec.rackX - 0.54,
    maxX: spec.rackX + 0.26,
    minY: y,
    maxY: y + 0.85,
    minZ: spec.rackZ - 0.1,
    maxZ: spec.rackZ + 1.05,
    tag: `boardwalk-bikerack-hoop-${spec.stationId}`,
  };
  wb.addCollider(southRackHoopBox);
  wb.addVehicleCollider(southRackHoopBox);
}

// ============================================================================
// Main Boardwalk Life Builder
// ============================================================================

export function buildBoardwalkLife(ctx: BoardwalkLifeContext): BoardwalkLifeHandle {
  const wb = new WorldBuilder(ctx, 'BoardwalkLife');
  const y0 = BOARDWALK_HEIGHT;
  const rand = createSeededRandom(198688);

  // 1. Static Boardwalk Street-Life Props (batched via WorldBuilder.flush())
  addIceCreamCart(wb, 139.2, y0, -56.0);
  addBoombox(wb, 139.0, y0, -28.0, 0.0);
  addArtistEasel(wb, 139.4, y0, 54.0);

  const lockedBikes: LockedBikeVisual[] = [];
  for (const station of BOULEVARD_BIKE_STATIONS) {
    addBoulevardBikeStation(wb, station, y0, ctx.interactables, ctx.shopHooks, lockedBikes);
  }

  // Glowing boombox power LED (tiny bloom accent, zero new Three.js lights)
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xff2e93,
    emissive: 0xff2e93,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.06), ledMat);
  ledMesh.position.set(138.86, y0 + 0.24, -28.0);
  wb.group.add(ledMesh);

  wb.flush();

  // 2. 14 Walking & Jogging Strollers along the Boardwalk Lanes (x ∈ [131.2, 136.6])
  const shirtPalette = [
    0xf47ca4, 0x2de0e8, 0xffd166, 0x7ae5c4, 0xff6f4c, 0xf4eee8, 0x9c82e8, 0x38bdf8, 0xfb7185, 0xa3e635,
  ];
  const pantsPalette = [0xf2eee8, 0x2f5380, 0xd8c39e, 0x2b2738, 0x1e293b, 0x475569];
  const skinPalette = [0xeac2a6, 0xdca583, 0xc88d64, 0x9c6544, 0x6b412b];
  const hairPalette = [0x2a1b14, 0x171416, 0x5c3622, 0xc89e52, 0x78350f];

  const walkers: WalkerNpc[] = [];
  const walkerDefs: Array<{
    x: number;
    minZ: number;
    maxZ: number;
    speed: number;
    phase: number;
    isJogger: boolean;
  }> = [
      // South-to-North & North-to-South strollers
      { x: 131.5, minZ: -108, maxZ: 108, speed: 1.45, phase: 0.08, isJogger: false },
      { x: 132.3, minZ: -108, maxZ: 108, speed: 1.45, phase: 0.085, isJogger: false }, // Strolling couple
      { x: 131.8, minZ: -105, maxZ: 105, speed: 1.55, phase: 0.52, isJogger: false },
      { x: 133.2, minZ: -110, maxZ: 110, speed: 2.95, phase: 0.22, isJogger: true },  // Jogger 1
      { x: 133.6, minZ: -110, maxZ: 110, speed: 2.75, phase: 0.74, isJogger: true },  // Jogger 2
      { x: 134.5, minZ: -100, maxZ: 106, speed: 1.38, phase: 0.34, isJogger: false },
      { x: 135.3, minZ: -100, maxZ: 106, speed: 1.38, phase: 0.345, isJogger: false }, // Strolling couple 2
      { x: 134.9, minZ: -108, maxZ: 102, speed: 1.62, phase: 0.86, isJogger: false },
      { x: 136.2, minZ: -108, maxZ: 108, speed: 3.15, phase: 0.44, isJogger: true },  // Fast Jogger 3
      { x: 136.4, minZ: -104, maxZ: 104, speed: 1.48, phase: 0.92, isJogger: false },
      { x: 132.7, minZ: -96, maxZ: 96, speed: 1.52, phase: 0.63, isJogger: false },
      { x: 135.8, minZ: -96, maxZ: 96, speed: 1.42, phase: 0.16, isJogger: false },
      { x: 131.4, minZ: -90, maxZ: 95, speed: 2.85, phase: 0.68, isJogger: true },   // Jogger 4
      { x: 134.1, minZ: -95, maxZ: 95, speed: 1.5, phase: 0.48, isJogger: false },
    ];

  const buildCycle: ReadonlyArray<'slim' | 'average' | 'heavy'> = [
    'average',
    'heavy',
    'slim',
    'average',
    'heavy',
    'average',
  ];
  const hairCycle: ReadonlyArray<'short' | 'wavy' | 'ponytail' | 'long'> = [
    'short',
    'wavy',
    'ponytail',
    'long',
  ];

  for (let i = 0; i < walkerDefs.length; i++) {
    const d = walkerDefs[i];
    const isFemale = i % 2 === 1;
    const bodyBuild = d.isJogger ? (i % 3 === 0 ? 'average' : 'slim') : buildCycle[i % buildCycle.length];
    const rig = buildCharacterRig({
      shirtHex: shirtPalette[i % shirtPalette.length],
      pantsHex: pantsPalette[(i * 2) % pantsPalette.length],
      skinHex: skinPalette[(i * 3) % skinPalette.length],
      hairHex: hairPalette[(i * 2 + 1) % hairPalette.length],
      shoeHex: d.isJogger ? 0xf8fafc : 0x26262a,
      capHex: d.isJogger || i % 4 === 0 ? shirtPalette[(i + 3) % shirtPalette.length] : undefined,
      hasGlasses: i % 2 === 0,
      counterArmPose: false,
      bodyBuild,
      bodyType: isFemale ? 'female' : 'male',
      hairStyle: isFemale ? (i % 4 === 1 ? 'ponytail' : 'long') : hairCycle[i % 2],
    });
    rig.root.position.set(d.x, y0, 0);
    wb.group.add(rig.root);
    const ragdoll = createRagdollNpc(rig);
    ctx.ragdollNpcs?.push(ragdoll);
    walkers.push({ rig, ragdoll, ...d });
  }

  // 3. Static & Activity NPCs (Bench sitters, Boombox Dancer & Crowd, Ice Cream Vendor, Artist, Seawall Chatters)
  const staticNpcs: StaticNpc[] = [];
  let staticIdx = 0;
  const addStaticNpc = (spec: {
    x: number;
    z: number;
    yaw: number;
    mode: StaticNpc['mode'];
    shirtHex: number;
    pantsHex: number;
    skinHex: number;
    hairHex: number;
    capHex?: number;
    hasGlasses?: boolean;
    hasApron?: boolean;
    apronHex?: number;
    phase: number;
  }): void => {
    const idx = staticIdx++;
    const isFemale = idx % 2 === 0;
    const bodyBuild =
      spec.mode === 'dancer'
        ? 'slim'
        : idx % 3 === 1
          ? 'heavy'
          : 'average';
    const rig = buildCharacterRig({
      shirtHex: spec.shirtHex,
      pantsHex: spec.pantsHex,
      skinHex: spec.skinHex,
      hairHex: spec.hairHex,
      capHex: spec.capHex,
      hasGlasses: spec.hasGlasses,
      hasApron: spec.hasApron,
      apronHex: spec.apronHex,
      counterArmPose: spec.mode === 'vendor' || spec.mode === 'artist',
      bodyBuild,
      bodyType: isFemale ? 'female' : 'male',
      hairStyle: isFemale ? (idx % 4 === 0 ? 'long' : 'ponytail') : idx % 3 === 0 ? 'wavy' : 'short',
    });

    const baseY = spec.mode === 'seated' ? y0 - 0.34 : y0;
    rig.root.position.set(spec.x, baseY, spec.z);
    rig.root.rotation.y = spec.yaw;

    if (spec.mode === 'seated') {
      rig.leftLeg.rotation.x = -1.42;
      rig.rightLeg.rotation.x = -1.36;
      rig.leftShin.rotation.x = 1.42;
      rig.rightShin.rotation.x = 1.36;
      rig.leftLeg.position.z = 0.08;
      rig.rightLeg.position.z = 0.08;
    }

    wb.group.add(rig.root);
    const ragdoll = createRagdollNpc(rig);
    ctx.ragdollNpcs?.push(ragdoll);
    staticNpcs.push({ rig, ragdoll, mode: spec.mode, phase: spec.phase, baseY });
  };

  // Bench sitters (seated on one end of select benches at x = 128.8 so player still has room!)
  addStaticNpc({
    x: 128.82, z: -80.45, yaw: Math.PI * 0.5, mode: 'seated',
    shirtHex: 0x7ae5c4, pantsHex: 0xf2eee8, skinHex: 0xdca583, hairHex: 0x5c3622, hasGlasses: true, phase: 0.4,
  });
  addStaticNpc({
    x: 128.82, z: -23.55, yaw: Math.PI * 0.5, mode: 'seated',
    shirtHex: 0xf47ca4, pantsHex: 0x2f5380, skinHex: 0xc88d64, hairHex: 0x171416, hasGlasses: true, phase: 1.7,
  });
  addStaticNpc({
    x: 128.82, z: 32.45, yaw: Math.PI * 0.5, mode: 'seated',
    shirtHex: 0xffd166, pantsHex: 0x2b2738, skinHex: 0xeac2a6, hairHex: 0xc89e52, capHex: 0x28b8b0, phase: 2.9,
  });

  // Boombox Street Dancer & 2 Spectators (z = -28, across from HEDERA Hotel)
  addStaticNpc({
    x: 137.4, z: -28.0, yaw: -Math.PI * 0.5, mode: 'dancer',
    shirtHex: 0xff2e93, pantsHex: 0xf2eee8, skinHex: 0x9c6544, hairHex: 0x171416, capHex: 0x2de0e8, hasGlasses: true, phase: 0.0,
  });
  addStaticNpc({
    x: 137.8, z: -26.1, yaw: -2.4, mode: 'clap',
    shirtHex: 0x2de0e8, pantsHex: 0x2f5380, skinHex: 0xdca583, hairHex: 0x2a1b14, hasGlasses: true, phase: 0.8,
  });
  addStaticNpc({
    x: 137.9, z: -29.8, yaw: -0.7, mode: 'clap',
    shirtHex: 0xffd166, pantsHex: 0xd8c39e, skinHex: 0xeac2a6, hairHex: 0x5c3622, phase: 1.5,
  });

  // Ice Cream Vendor behind cart (z = -56) + Customer
  addStaticNpc({
    x: 140.25, z: -56.0, yaw: -Math.PI * 0.5, mode: 'vendor',
    shirtHex: 0xfaf7f2, pantsHex: 0x1e293b, skinHex: 0xc88d64, hairHex: 0x2a1b14,
    capHex: 0xec4899, hasApron: true, apronHex: 0x0d9488, phase: 0.6,
  });
  addStaticNpc({
    x: 137.95, z: -55.7, yaw: Math.PI * 0.45, mode: 'chat',
    shirtHex: 0x9c82e8, pantsHex: 0xf2eee8, skinHex: 0xeac2a6, hairHex: 0xc89e52, hasGlasses: true, phase: 2.2,
  });

  // Street Painter at Easel (z = 54)
  addStaticNpc({
    x: 138.35, z: 54.0, yaw: Math.PI * 0.5, mode: 'artist',
    shirtHex: 0xf4eee8, pantsHex: 0x3b2c26, skinHex: 0xdca583, hairHex: 0x5c3622,
    capHex: 0x18181b, hasApron: true, apronHex: 0x4b5563, phase: 1.1,
  });

  // Ocean-gazing chatting pairs near the Seawall (clear of openings at -84, -42, 0, 42, 84)
  addStaticNpc({
    x: 140.6, z: 34.2, yaw: 1.35, mode: 'chat',
    shirtHex: 0xff6f4c, pantsHex: 0xf2eee8, skinHex: 0xdca583, hairHex: 0x2a1b14, hasGlasses: true, phase: 0.9,
  });
  addStaticNpc({
    x: 140.6, z: 35.4, yaw: 1.85, mode: 'chat',
    shirtHex: 0x28b8b0, pantsHex: 0xd8c39e, skinHex: 0xc88d64, hairHex: 0x171416, phase: 2.4,
  });
  addStaticNpc({
    x: 140.5, z: -6.5, yaw: 1.45, mode: 'chat',
    shirtHex: 0xf47ca4, pantsHex: 0x2b2738, skinHex: 0x9c6544, hairHex: 0x171416, hasGlasses: true, phase: 3.3,
  });

  // 4. Circling Coastal Seagulls overhead (lightweight V-wing silhouettes)
  const gullMat = getSolidMaterial(0xf1f5f9, 0.72, 0.02);
  const wingGeo = new THREE.BoxGeometry(0.42, 0.025, 0.14);
  wingGeo.translate(0.21, 0, 0);
  const bodyGeo = new THREE.ConeGeometry(0.06, 0.34, 5);
  bodyGeo.rotateX(Math.PI * 0.5);

  const seagulls: Seagull[] = [];
  for (let i = 0; i < 6; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, gullMat);
    const leftWing = new THREE.Mesh(wingGeo, gullMat);
    const rightWing = new THREE.Mesh(wingGeo, gullMat);
    rightWing.scale.x = -1;
    group.add(body, leftWing, rightWing);
    wb.group.add(group);

    seagulls.push({
      group,
      leftWing,
      rightWing,
      centerX: 138 + rand() * 24,
      centerZ: -70 + i * 28,
      radius: 10 + rand() * 9,
      altitude: 13 + rand() * 8,
      speed: 0.24 + rand() * 0.14,
      phase: rand() * Math.PI * 2,
    });
  }

  // 5. Two Roaming Ice-Cream Vendors pushing wheeled umbrella carts (Boardwalk + Beach Shoreline)
  const roamingVendors: RoamingIceVendor[] = [
    createRoamingIceVendor(wb.group, ctx.interactables, ctx.shopHooks, {
      id: 'ice-vendor-boardwalk',
      x: 132.4,
      startZ: 18.0,
      minZ: -86.0,
      maxZ: 210.0,
      dir: -1,
      speed: 1.25,
      isBeach: false,
      shirtHex: 0xf0abfc, // Lavender-pink top like reference photo
      hairHex: 0xc89e52,
    }),
    createRoamingIceVendor(wb.group, ctx.interactables, ctx.shopHooks, {
      id: 'ice-vendor-beach',
      x: 207.5, // Right along the sandy shoreline next to the waves!
      startZ: -12.0,
      minZ: -78.0,
      maxZ: 204.0,
      dir: 1,
      speed: 1.1,
      isBeach: true,
      shirtHex: 0xf9a8d4,
      hairHex: 0xb48440,
    }),
  ];

  let prevElapsed = 0;

  return {
      update(elapsed: number, playerPos ?: THREE.Vector3): void {
        const dt = prevElapsed > 0 ? Math.min(0.05, Math.max(0, elapsed - prevElapsed)) : 0.016;
        prevElapsed = elapsed;
        lastElapsed = elapsed;

        // Update roaming ice-cream vendors & their moving interaction points
        for(const rv of roamingVendors) {
          const paused = elapsed < rv.pauseUntil;
          if (!paused) {
            rv.z += rv.dir * rv.speed * dt;
            if (rv.z >= rv.maxZ) {
              rv.z = rv.maxZ;
              rv.dir = -1;
            } else if (rv.z <= rv.minZ) {
              rv.z = rv.minZ;
              rv.dir = 1;
            }
            rv.wheelAngle += (rv.speed * dt) / 0.31;
            rv.walkCycle += dt * 5.2;
          }

          const gy = rv.isBeach ? getBeachSandHeight(rv.x, rv.z) : y0;
          rv.group.position.set(rv.x, gy, rv.z);
          rv.group.rotation.y = rv.dir > 0 ? 0 : Math.PI;
          rv.interactable.position.set(rv.x, gy + 1.0, rv.z);

            if (rv.vendorRig.lodTier < 2) {
              for (const w of rv.wheels) {
                w.rotation.x = rv.wheelAngle;
              }
            }
            if (!rv.vendorRig.shouldAnimateJoints) continue;

            if (paused) {
              rv.vendorRig.leftLeg.rotation.x *= 0.85;
              rv.vendorRig.rightLeg.rotation.x *= 0.85;
              rv.vendorRig.head.rotation.x = Math.sin(elapsed * 7.5) * 0.16;
              rv.vendorRig.head.rotation.y = Math.sin(elapsed * 2.0) * 0.18;
            } else {
              const swing = Math.sin(rv.walkCycle) * 0.46;
              rv.vendorRig.leftLeg.rotation.x = swing;
              rv.vendorRig.rightLeg.rotation.x = -swing;
              rv.vendorRig.leftArm.rotation.x = -0.68;
              rv.vendorRig.rightArm.rotation.x = -0.68;
              rv.vendorRig.torso.rotation.x = 0.08;
              rv.vendorRig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.22;
              rv.vendorRig.head.rotation.x = 0;
            }
          }

          // Animate walking & jogging strollers back and forth along the boardwalk
          for (const w of walkers) {
            if (w.ragdoll?.ragdollActive || w.ragdoll?.fleeing || w.rig.lodTier === 2) continue;
            const span = w.maxZ - w.minZ;
            const cycleDuration = (span * 2) / w.speed;
            const tNorm = ((elapsed / cycleDuration) + w.phase) % 1;
            const goingSouth = tNorm < 0.5;
            const legFrac = goingSouth ? tNorm * 2 : (1 - tNorm) * 2;
            const wz = w.minZ + legFrac * span;

            if (!w.rig.shouldAnimateJoints) {
              // LOD 1 / throttled frame: keep root moving smoothly without limb joint trigonometry!
              w.rig.root.position.set(w.x, y0, wz);
              w.rig.root.rotation.y = goingSouth ? 0 : Math.PI;
              continue;
            }

            const strideFreq = w.isJogger ? 9.8 : 5.6;
            const strideAmp = w.isJogger ? 0.78 : 0.44;
            const armAmp = w.isJogger ? 0.85 : 0.38;
            const swing = Math.sin(elapsed * strideFreq + w.phase * 20);
            const bob = Math.abs(Math.cos(elapsed * strideFreq + w.phase * 20)) * (w.isJogger ? 0.055 : 0.022);

            w.rig.root.position.set(w.x, y0 + bob, wz);
            w.rig.root.rotation.y = goingSouth ? 0 : Math.PI;
            w.rig.leftLeg.rotation.x = swing * strideAmp;
            w.rig.rightLeg.rotation.x = -swing * strideAmp;
            w.rig.leftShin.rotation.x = Math.max(0.06, -Math.sin(elapsed * strideFreq + w.phase * 20 - 0.6) * (w.isJogger ? 0.92 : 0.45));
            w.rig.rightShin.rotation.x = Math.max(0.06, Math.sin(elapsed * strideFreq + w.phase * 20 - 0.6) * (w.isJogger ? 0.92 : 0.45));
            w.rig.leftArm.rotation.x = -swing * armAmp - (w.isJogger ? 0.45 : 0);
            w.rig.rightArm.rotation.x = swing * armAmp - (w.isJogger ? 0.45 : 0);
            w.rig.leftForearm.rotation.x = w.isJogger ? -1.1 : -(0.2 + Math.max(0, -swing) * 0.25);
            w.rig.rightForearm.rotation.x = w.isJogger ? -1.1 : -(0.2 + Math.max(0, swing) * 0.25);
            w.rig.torso.rotation.x = w.isJogger ? 0.12 : 0.02;
            w.rig.head.rotation.y = Math.sin(elapsed * 0.7 + w.phase * 10) * 0.16;
          }

          // Animate static & street-performance NPCs (throttled / skipped by central LOD)
          for (const s of staticNpcs) {
            if (s.ragdoll?.ragdollActive || s.ragdoll?.fleeing || !s.rig.shouldAnimateJoints) continue;
            const t = elapsed + s.phase;
            if (s.mode === 'dancer') {
              const beat = elapsed * 6.4;
              s.rig.root.position.y = s.baseY + Math.abs(Math.sin(beat)) * 0.08;
              s.rig.torso.rotation.z = Math.sin(beat * 0.5) * 0.16;
              s.rig.torso.rotation.y = Math.sin(beat * 0.5) * 0.25;
              s.rig.leftArm.rotation.x = -0.9 + Math.sin(beat) * 0.65;
              s.rig.rightArm.rotation.x = -0.9 - Math.sin(beat) * 0.65;
              s.rig.leftLeg.rotation.x = Math.sin(beat) * 0.32;
              s.rig.rightLeg.rotation.x = -Math.sin(beat) * 0.32;
              s.rig.head.rotation.x = Math.sin(beat * 2) * 0.12;
            } else if (s.mode === 'clap') {
              const beat = elapsed * 6.4 + s.phase;
              s.rig.leftArm.rotation.x = -0.85 + Math.sin(beat) * 0.14;
              s.rig.rightArm.rotation.x = -0.85 + Math.sin(beat) * 0.14;
              s.rig.leftArm.rotation.z = -0.22 + Math.abs(Math.sin(beat)) * 0.16;
              s.rig.rightArm.rotation.z = 0.22 - Math.abs(Math.sin(beat)) * 0.16;
              s.rig.torso.position.y = 0.9 + Math.abs(Math.sin(beat)) * 0.02;
            } else if (s.mode === 'artist') {
              s.rig.rightArm.rotation.x = -0.65 + Math.sin(t * 3.2) * 0.18;
              s.rig.rightArm.rotation.z = -0.15 + Math.cos(t * 2.1) * 0.12;
              s.rig.head.rotation.y = Math.sin(t * 0.8) * 0.14;
            } else {
              s.rig.head.rotation.y = Math.sin(t * 0.75) * 0.24;
              s.rig.head.rotation.x = Math.sin(t * 1.1) * 0.05;
              s.rig.torso.position.y = 0.9 + Math.sin(t * 1.9) * 0.012;
              s.rig.leftArm.rotation.x = (s.mode === 'seated' ? -0.22 : 0) + Math.sin(t * 1.3) * 0.08;
              s.rig.rightArm.rotation.x = (s.mode === 'seated' ? -0.22 : 0) - Math.sin(t * 1.5 + 0.7) * 0.1;
            }
          }

          // Subtle shake feedback when player tugs on a U-locked bicycle at a boulevard rack
          for (const lb of lockedBikes) {
            if (lb.rattleTimer > 0) {
              lb.rattleTimer = Math.max(0, lb.rattleTimer - dt);
              const decay = lb.rattleTimer / 0.42;
              lb.root.rotation.z = Math.sin(elapsed * 48) * 0.045 * decay;
              lb.root.rotation.y = lb.baseYaw + Math.cos(elapsed * 38) * 0.025 * decay;
            } else if (lb.root.rotation.z !== 0) {
              lb.root.rotation.z = 0;
              lb.root.rotation.y = lb.baseYaw;
            }
          }

          // Subtle boombox LED pulse
          ledMat.emissiveIntensity = 1.2 + Math.abs(Math.sin(elapsed * 6.4)) * 0.7;

          // Overhead gliding seagulls (skip when player is far inland west of x = 35)
          if (playerPos && playerPos.x < 35) return;
          for (const g of seagulls) {
            const a = elapsed * g.speed + g.phase;
            const gx = g.centerX + Math.cos(a) * g.radius;
            const gz = g.centerZ + Math.sin(a) * g.radius;
            const gy = g.altitude + Math.sin(elapsed * 0.9 + g.phase) * 0.8;
            g.group.position.set(gx, gy, gz);
            // Tangent heading along circle
            g.group.rotation.y = -a;
            g.group.rotation.z = 0.18;
            const flap = Math.sin(elapsed * 5.2 + g.phase * 3) * 0.32;
            g.leftWing.rotation.z = flap;
            g.rightWing.rotation.z = -flap;
          }
        },
      };
    }
