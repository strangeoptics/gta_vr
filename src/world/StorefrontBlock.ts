import * as THREE from 'three';
import type {
  AABB,
  BazookaStaffDoorHandle,
  CameraZoneVolume,
  GrabbableProp,
  PetShopInteractiveHandle,
  RagdollNpc,
  ShopHooks,
  SupermarketCheckoutHandle,
  WorldInteractable,
  WorldZoneVolume,
} from '../types';
import { createRagdollNpc } from '../engine/RagdollSystem';
import { SIDEWALK_HEIGHT, createSeededRandom } from './CityLayout';
import { WorldBuilder } from './kit/BuildKit';
import { createCharacter, type AnimatedCharacter, type CharacterSpec } from './kit/CharacterFactory';
import {
  addCurvedAwning,
  addSegmentedExhaustDuct,
} from './kit/ArchitectureKit';
import {
  addAFrameSign,
  addCorrugatedDivider,
  addPatioTableSet,
  addTrashCan,
  addUtilityPole,
  addVendingMachine,
} from './kit/PropKit';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getBrickTexture,
  getCachedTexture,
  getFloorTileTexture,
  getSharedMaterials,
  getStuccoTexture,
  makeCanvasTexture,
} from './kit/MaterialLibrary';
import {
  getAFrameBoardTexture,
  getFasciaBannerTexture,
  getMenuStripTexture,
  getPosterCardTexture,
  getVerticalNeonSignTexture,
} from './kit/SignageGenerator';
import type { BazookaCookingService } from './bazooka/BazookaCookingService';
import type { FishingHooks } from './fishing/FishingCatalog';
import { buildBazookaKitchen3D, type BazookaKitchenHandle } from './bazooka/BazookaKitchen3D';
import { buildBazookaBackroom, type BazookaBackroomHandle } from './bazooka/BazookaBackroom';
import { buildNyPetShop, type NyPetShopHandle } from './petshop/NyPetShop';
import { buildSupermarket247, type Supermarket247Handle } from './supermarket/Supermarket247';

export interface StorefrontBlockContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables?: WorldInteractable[];
  grabbables?: GrabbableProp[];
  ragdollNpcs?: RagdollNpc[];
  cameraZones?: CameraZoneVolume[];
  zoneVolumes?: WorldZoneVolume[];
  shopHooks?: ShopHooks;
  bazookaCooking?: BazookaCookingService;
  fishingHooks?: FishingHooks;
}

export interface StorefrontBlockOptions {
  /** West (back) edge X of the block footprint */
  minX: number;
  /** East (front / Ocean Drive) face X of the storefronts */
  frontX: number;
  /** North (Sunset Blvd corner) edge Z */
  minZ: number;
  /** South edge Z */
  maxZ: number;
  baseY?: number;
}

export interface StorefrontBlockHandle {
  readonly bazookaBackroomGroup: THREE.Group | null;
  readonly bazookaBackroom: BazookaBackroomHandle | null;
  readonly bazookaStaffDoor: BazookaStaffDoorHandle | null;
  readonly petShopInteriorGroup: THREE.Group | null;
  readonly petShopInteractive: PetShopInteractiveHandle | null;
  readonly supermarketInteriorGroup: THREE.Group | null;
  readonly supermarketCheckout: SupermarketCheckoutHandle | null;
  update(elapsed: number, dt?: number, playerPos?: THREE.Vector3): void;
}

// ============================================================================
// Shop-Specific Procedural Signage & Texture Generators
// ============================================================================

function createBazookaSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-bazooka-sign', () => {
    const [c, ctx] = createCanvas(512, 192);
    ctx.fillStyle = '#141518';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#f5d428';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.strokeStyle = '#f5d428';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(82, 96, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(82, 96, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(82, 42);
    ctx.lineTo(82, 150);
    ctx.moveTo(28, 96);
    ctx.lineTo(136, 96);
    ctx.stroke();
    ctx.fillStyle = '#141518';
    ctx.beginPath();
    ctx.arc(82, 96, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5d428';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('B', 82, 97);

    ctx.textAlign = 'left';
    ctx.font = '900 68px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = '#f5d428';
    ctx.fillText('BAZOOKA', 146, 86);

    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#f3ebd0';
    ctx.fillText('FRIED CHICKEN  &  BURGER', 150, 142);

    return makeCanvasTexture(c);
  });
}

function createBazookaMenuStripTexture(): THREE.CanvasTexture {
  return getMenuStripTexture([
    { name: 'CRISP BUCKET', price: '$6.95', accentHex: '#d97706' },
    { name: 'DOUBLE BURGER', price: '$4.50', accentHex: '#b45309' },
    { name: 'SPICY WINGS', price: '$5.25', accentHex: '#dc2626' },
    { name: 'COMBO BOX', price: '$7.90', accentHex: '#ca8a04' },
  ]);
}

function createBazookaPosterTexture(variant: number): THREE.CanvasTexture {
  return getPosterCardTexture(
    variant === 0
      ? { title: 'CRISPY BOOM!', price: '$4.99', bgHex: '#1e1b18', borderHex: '#f5d428', circleHex: '#ea580c' }
      : { title: 'MAXI COMBO', price: '$3.49', bgHex: '#1d4ed8', borderHex: '#f5d428', circleHex: '#facc15' }
  );
}

function createPurpleAwningTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-purple-awning', () => {
    const [c, ctx] = createCanvas(512, 256);
    const rand = createSeededRandom(8841);
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#5a47a3');
    grad.addColorStop(0.75, '#725dc4');
    grad.addColorStop(1, '#503d94');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = 'rgba(30, 20, 65, 0.28)';
    ctx.lineWidth = 3;
    for (let x = 64; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = rand() > 0.3 ? 'rgba(255,255,255,0.08)' : 'rgba(20,14,45,0.08)';
      ctx.fillRect(rand() * 512, rand() * 256, 3, 3);
    }
    return makeCanvasTexture(c);
  });
}

function createSmokeFasciaTexture(): THREE.CanvasTexture {
  return getFasciaBannerTexture({
    title: 'SMOKE ON THE WATER',
    bgHex: '#335d30',
    trimHex: '#244522',
    textHex: '#f4f2e8',
  });
}

function createSmokeUpperFacadeTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-smoke-upper-facade', () => {
    const [c, ctx] = createCanvas(1024, 384);
    const rand = createSeededRandom(42086);

    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#7ab855');
    grad.addColorStop(0.45, '#b8cf9c');
    grad.addColorStop(0.75, '#e5e0cf');
    grad.addColorStop(1, '#ded8c4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 384);

    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(35,45,25,0.06)';
      ctx.fillRect(rand() * 1024, rand() * 384, 3, 3);
    }

    ctx.save();
    ctx.translate(460, 290);
    ctx.fillStyle = 'rgba(65, 118, 48, 0.24)';
    const angles = [-1.1, -0.65, -0.28, 0, 0.28, 0.65, 1.1];
    const lengths = [120, 170, 215, 245, 215, 170, 120];
    angles.forEach((ang, i) => {
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, -lengths[i] * 0.5, 18, lengths[i] * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();

    ctx.fillStyle = '#e5f048';
    ctx.fillRect(28, 128, 440, 165);
    ctx.strokeStyle = '#6da632';
    ctx.lineWidth = 5;
    ctx.strokeRect(32, 132, 432, 157);

    ctx.fillStyle = '#2d7a22';
    ctx.font = '900 44px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MEDICAL MARIJUANA', 248, 196);
    ctx.font = '700 30px "Segoe UI", Arial, sans-serif';
    ctx.fillText('EVALUATION CENTER', 248, 252);

    ctx.fillStyle = '#47853a';
    ctx.font = '900 38px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESCRIPTION CANNABIS', 752, 322);

    return makeCanvasTexture(c);
  });
}

function createVerticalMedicalNeonTexture(): THREE.CanvasTexture {
  return getVerticalNeonSignTexture('MEDICAL', '#2eff64', '#d9ffe2', '#0e1a10');
}

function createPipeShopBoardTexture(): THREE.CanvasTexture {
  return getAFrameBoardTexture({
    headingLines: ['PIPE', 'SHOP'],
    items: ['WATER PIPES', 'VAPORIZERS', 'HAND PIPES', 'ACCESSORIES'],
    bgHex: '#f5d428',
    textHex: '#181818',
    arrowHex: '#dc2626',
  });
}

function createVendingMachineTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-vending-machine', () => {
    const [c, ctx] = createCanvas(256, 512);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, 16, 512);
    ctx.fillRect(240, 0, 16, 512);

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(128, 145, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 62px Georgia, serif';
    ctx.fillText('e', 128, 142);
    ctx.font = 'italic 700 32px Georgia, serif';
    ctx.fillText('Cola', 128, 194);

    ctx.font = 'italic 700 24px Georgia, serif';
    ctx.fillText('Deliciously', 128, 274);
    ctx.fillText('Infectious!', 128, 304);

    ctx.fillStyle = '#1f2937';
    ctx.fillRect(36, 344, 184, 52);
    ctx.fillStyle = '#9ca3af';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(48 + i * 42, 356, 30, 28);
    }
    ctx.fillStyle = '#111827';
    ctx.fillRect(42, 418, 172, 66);

    return makeCanvasTexture(c);
  });
}

function createStickerCounterTexture(): THREE.CanvasTexture {
  return getCachedTexture('storefront-sticker-counter', () => {
    const [c, ctx] = createCanvas(512, 128);
    const rand = createSeededRandom(4219);
    ctx.fillStyle = '#202622';
    ctx.fillRect(0, 0, 512, 128);
    const cols = ['#22c55e', '#facc15', '#ef4444', '#38bdf8', '#f97316', '#e879f9', '#f8fafc'];
    for (let i = 0; i < 32; i++) {
      ctx.save();
      ctx.translate(24 + rand() * 464, 18 + rand() * 92);
      ctx.rotate((rand() - 0.5) * 0.7);
      ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
      if (rand() > 0.45) ctx.fillRect(-16, -10, 32, 20);
      else {
        ctx.beginPath();
        ctx.arc(0, 0, 11 + rand() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    return makeCanvasTexture(c);
  });
}

// ============================================================================
// Helper: Sculpted 3D Neon Cannabis Leaf (7 glowing leaf-blade tubes on pins)
// ============================================================================

function build3DNeonLeaf(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  neonMat: THREE.MeshStandardMaterial,
  darkMat: THREE.Material
): void {
  const leafGroup = new THREE.Group();
  leafGroup.position.set(x, y, z);
  parent.add(leafGroup);

  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 2.25, 2.25),
    createWallMaterial({ color: 0x0b1f10, emissive: 0x165e24, emissiveIntensity: 0.3, roughness: 0.85 })
  );
  leafGroup.add(plaque);

  const blades = [
    { angle: -1.30, len: 0.55, w: 0.10 },
    { angle: -0.82, len: 0.86, w: 0.13 },
    { angle: -0.38, len: 1.12, w: 0.16 },
    { angle: 0.0, len: 1.32, w: 0.18 },
    { angle: 0.38, len: 1.12, w: 0.16 },
    { angle: 0.82, len: 0.86, w: 0.13 },
    { angle: 1.30, len: 0.55, w: 0.10 },
  ];

  const baseY = -0.58;
  for (const b of blades) {
    const bladeHolder = new THREE.Group();
    bladeHolder.position.set(0.09, baseY, 0);
    bladeHolder.rotation.x = b.angle;
    leafGroup.add(bladeHolder);

    for (const side of [-1, 1]) {
      const lowerSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, b.len * 0.54, 6), neonMat);
      lowerSeg.position.set(0, b.len * 0.25, side * b.w * 0.45);
      lowerSeg.rotation.x = -side * 0.24;
      bladeHolder.add(lowerSeg);

      const upperSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, b.len * 0.56, 6), neonMat);
      upperSeg.position.set(0, b.len * 0.74, side * b.w * 0.42);
      upperSeg.rotation.x = side * 0.22;
      bladeHolder.add(upperSeg);
    }

    const vein = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, b.len * 0.88, 6), neonMat);
    vein.position.set(0, b.len * 0.45, 0);
    bladeHolder.add(vein);

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), darkMat);
    pin.rotation.z = Math.PI * 0.5;
    pin.position.set(-0.045, b.len * 0.5, 0);
    bladeHolder.add(pin);
  }

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 6), neonMat);
  stem.position.set(0.09, baseY - 0.17, 0);
  leafGroup.add(stem);
}

// ============================================================================
// Main Builder
// ============================================================================

export function buildStorefrontBlock(
  ctx: StorefrontBlockContext,
  opts: StorefrontBlockOptions
): StorefrontBlockHandle {
  const baseY = opts.baseY ?? SIDEWALK_HEIGHT;
  const { minX, frontX, minZ, maxZ } = opts;

  const kit = new WorldBuilder(ctx, 'StorefrontBlock-SE');
  const mats = getSharedMaterials();
  const animatedNeons: Array<{ mat: THREE.MeshStandardMaterial; base: number; phase: number }> = [];
  const staffNpcs: Array<{ char: AnimatedCharacter; ragdoll: RagdollNpc | null }> = [];
  const spawnStorefrontNpc = (spec: CharacterSpec): void => {
    const char = createCharacter(kit.group, spec);
    let ragdoll: RagdollNpc | null = null;
    if (ctx.ragdollNpcs && char.rig) {
      ragdoll = createRagdollNpc(char.rig);
      ctx.ragdollNpcs.push(ragdoll);
    }
    staffNpcs.push({ char, ragdoll });
  };
  let bazookaKitchen: BazookaKitchenHandle | null = null;
  let bazookaBackroom: BazookaBackroomHandle | null = null;
  let nyPetShop: NyPetShopHandle | null = null;
  let supermarket247: Supermarket247Handle | null = null;

  // Single vehicle collider around the entire building footprint
  kit.addVehicleCollider({
    minX,
    maxX: frontX + 0.6,
    minY: baseY,
    maxY: baseY + 9.5,
    minZ,
    maxZ,
    tag: 'storefront-block-vehicle',
  });

  const zBazEnd = minZ + 14.0;      // 30
  const zSmokeEnd = zBazEnd + 14.0; // 44

  ctx.zoneVolumes?.push({
    minX: frontX - 15.5,
    maxX: frontX + 5.5,
    minZ: minZ - 3.0,
    maxZ: maxZ + 1.0,
    priority: 20,
    resolveName: (_wx, _wy, wz) => {
      if (wz < zBazEnd) return 'Bazooka Imbiss';
      if (wz < zSmokeEnd) return 'Smoke on the Water';
      return '24/7 Kiosk';
    },
  });

  // ==========================================================================
  // 1. BAZOOKA FRIED CHICKEN & BURGER — Corner Imbiss with Open Serving Windows
  // ==========================================================================
  {
    const z0 = minZ;
    const z1 = zBazEnd;
    const zMid = (z0 + z1) * 0.5;
    const wZ = z1 - z0;
    const dX = frontX - minX;
    const xMid = (minX + frontX) * 0.5;

    const terracottaMat = createWallMaterial({ map: getStuccoTexture('#a8503c', 5102, 3, 2), roughness: 0.82 });
    const blueTrimMat = new THREE.MeshStandardMaterial({ color: 0x4563b8, roughness: 0.6 });
    const kitchenWallMat = createWallMaterial({
      color: 0xede6d8,
      emissive: 0xfff0cc,
      emissiveIntensity: 0.28,
      roughness: 0.65,
    });

    const lowerH = 4.3;
    const upperY0 = baseY + lowerH + 0.08;
    const upperH = 4.4;

    const kitMinX = frontX - 6.3;

    // Carve out the walkable narrow NY Pet Shop ("Puppies & Birds") along the North wall
    // directly beside Bazooka: x ∈ [71.0, 86.2], z ∈ [z0, z0 + 4.6]
    const petMinX = Math.max(minX + 4.0, kitMinX - 22.2); // 71.0
    const petMaxX = kitMinX - 7.0;                        // 86.2
    const petMaxZ = z0 + 4.6;                             // 20.6

    // Solid rear terracotta building core partitioned cleanly around the Pet Shop cavity
    const westCoreW = petMinX - minX;
    if (westCoreW > 0.2) {
      kit.placeBoxOn(westCoreW, lowerH, wZ, minX + westCoreW * 0.5, baseY, zMid, terracottaMat, {
        collidePlayer: true,
        cameraBlock: true,
        tag: 'bazooka-rear-core-w',
      });
    }
    const southCoreD = z1 - petMaxZ;
    kit.placeBoxOn(petMaxX - petMinX, lowerH, southCoreD, (petMinX + petMaxX) * 0.5, baseY, petMaxZ + southCoreD * 0.5, terracottaMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'bazooka-rear-core-s',
    });

    // Hollow walkable Backroom + Walk-in Freezer ("Bazooka Imbiss — Hinterzimmer & Kühlraum")
    bazookaBackroom = buildBazookaBackroom({
      scene: ctx.scene,
      colliders: ctx.colliders,
      solidVehicleColliders: ctx.solidVehicleColliders,
      worldMeshes: ctx.worldMeshes,
      interactables: ctx.interactables,
      grabbables: ctx.grabbables,
      cameraZones: ctx.cameraZones,
      zoneVolumes: ctx.zoneVolumes,
      onNotice: (msg) => ctx.shopHooks?.onJobNotice?.(msg),
      minX: petMaxX,
      maxX: kitMinX,
      minZ: z0,
      maxZ: z1,
      baseY,
      lowerH,
      roofY: upperY0 + upperH,
      terracottaMat,
      kitchenWallMat,
    });

    nyPetShop = buildNyPetShop(
      {
        scene: ctx.scene,
        colliders: ctx.colliders,
        solidVehicleColliders: ctx.solidVehicleColliders,
        worldMeshes: ctx.worldMeshes,
        interactables: ctx.interactables,
        grabbables: ctx.grabbables,
        cameraZones: ctx.cameraZones,
        zoneVolumes: ctx.zoneVolumes,
        shopHooks: ctx.shopHooks,
      },
      {
        minX: petMinX,
        maxX: petMaxX,
        minZ: z0,
        maxZ: petMaxZ,
        baseY,
      }
    );

    ctx.cameraZones?.push({
      id: 'bazooka-kitchen',
      minX: kitMinX - 0.2,
      maxX: frontX + 0.1,
      minZ: z0 - 0.2,
      maxZ: z1 + 0.2,
      maxPlayerY: baseY + lowerH - 0.25,
      distance: 2.15,
      height: 1.62,
      maxCamY: 3.45,
      yLift: 0.14,
      blendSpeed: 8.5,
      minClipDist: 0.65,
      clipPad: 0.3,
    });

    // Kitchen floor & ceiling slabs (receiveShadow = false; ceiling blocks 3rd-person camera clipping)
    const kitFloorMat = createWallMaterial({ map: getFloorTileTexture('#d8d4cc', '#beb8ad', 4, 6), roughness: 0.65 });
    kit.addInteriorSlab(6.2, 0.14, wZ - 0.4, (kitMinX + frontX) * 0.5, baseY, zMid, kitFloorMat);
    kit.placeBoxOn(6.2, 0.16, wZ - 0.4, (kitMinX + frontX) * 0.5, baseY + lowerH - 0.16, zMid, kitchenWallMat, {
      castShadow: false,
      receiveShadow: false,
      cameraBlock: true,
    });

    // Kitchen south divider wall (west divider & doorway to Backroom are built in BazookaBackroom.ts)
    kit.placeBoxOn(6.2, lowerH, 0.45, (kitMinX + frontX) * 0.5, baseY, z1 - 0.225, terracottaMat, {
      collidePlayer: true,
      cameraBlock: true,
    });

    // Kitchen fluorescent tubes + stainless equipment + raised fume hood & heat lamp (unobstructed camera sightlines)
    kit.addBox(0.2, 0.06, 8.6, frontX - 1.6, baseY + lowerH - 0.2, z0 + 6.4, mats.fluorStrip, { castShadow: false });
    kit.addBox(0.2, 0.06, 8.6, frontX - 4.0, baseY + lowerH - 0.2, z0 + 6.4, mats.fluorStrip, { castShadow: false });
    kit.placeBoxOn(1.15, 0.95, 6.4, kitMinX + 1.0, baseY + 0.14, z0 + 6.8, mats.chrome, { castShadow: false });
    kit.addBox(1.15, 0.56, 6.6, kitMinX + 0.95, baseY + 3.35, z0 + 6.8, mats.chrome, { castShadow: false });
    kit.addBox(0.12, 0.06, 5.4, kitMinX + 1.25, baseY + 3.02, z0 + 6.8, createNeonMaterial(0xff9d3b, 1.45), { castShadow: false });

    // East Front Wall with REAL OPEN SERVING WINDOWS (+X) — closed to public (entry only via North staff door)
    const eastWinZ = z0 + 7.2;
    const eastWinW = 8.4;
    kit.placeBoxOn(0.55, lowerH, 3.0, frontX - 0.275, baseY, z0 + 1.5, terracottaMat, { collidePlayer: true, cameraBlock: true });
    kit.placeBoxOn(0.55, lowerH, 2.6, frontX - 0.275, baseY, z1 - 1.3, terracottaMat, { collidePlayer: true, cameraBlock: true });

    kit.placeBoxOn(0.55, 1.08, eastWinW, frontX - 0.275, baseY, eastWinZ, terracottaMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'bazooka-east-wall',
    });
    kit.placeBoxOn(0.55, 0.75, eastWinW, frontX - 0.275, baseY + 3.55, eastWinZ, terracottaMat, { cameraBlock: true });

    // Stainless serving counter + white window mullions
    kit.placeBoxOn(1.05, 0.1, eastWinW + 0.2, frontX - 0.05, baseY + 1.07, eastWinZ, mats.chrome, {
      collidePlayer: true,
      tag: 'bazooka-counter',
    });
    kit.addBox(0.14, 2.38, 0.16, frontX - 0.04, baseY + 2.36, eastWinZ - eastWinW * 0.5 + 0.08, mats.whiteTrim, { castShadow: false });
    kit.addBox(0.14, 2.38, 0.16, frontX - 0.04, baseY + 2.36, eastWinZ + eastWinW * 0.5 - 0.08, mats.whiteTrim, { castShadow: false });
    kit.addBox(0.14, 2.38, 0.18, frontX - 0.04, baseY + 2.36, eastWinZ, mats.whiteTrim, { castShadow: false });
    kit.addBox(0.12, 0.12, eastWinW - 0.34, frontX - 0.06, baseY + 2.24, eastWinZ, mats.whiteTrim, { castShadow: false });
    kit.addBox(0.12, 0.12, eastWinW - 0.34, frontX - 0.06, baseY + 2.92, eastWinZ, mats.whiteTrim, { castShadow: false });

    // Backlit Menu Strip above open cutouts + Frosted Transom Panes (staggered in X so nothing is coplanar)
    const menuStripTex = createBazookaMenuStripTexture();
    const menuStripMat = new THREE.MeshStandardMaterial({
      map: menuStripTex,
      emissive: 0xfff0c8,
      emissiveMap: menuStripTex,
      emissiveIntensity: 0.82,
      roughness: 0.3,
    });
    kit.addBox(0.14, 0.54, eastWinW - 0.34, frontX - 0.005, baseY + 2.58, eastWinZ, menuStripMat, { castShadow: false });
    kit.addBox(0.04, 0.52, eastWinW - 0.34, frontX - 0.15, baseY + 3.24, eastWinZ, mats.frostedGlass, { castShadow: false });
    for (let m = -2; m <= 2; m++) {
      kit.addBox(0.08, 0.52, 0.08, frontX - 0.07, baseY + 3.24, eastWinZ + m * 1.55, mats.whiteTrim, { castShadow: false });
    }

    // Countertop props (napkin dispensers, registers, burger tray & cup)
    const counterTopY = baseY + 1.17;
    for (const nz of [eastWinZ - 2.6, eastWinZ + 1.1]) {
      kit.placeBoxOn(0.16, 0.22, 0.14, frontX + 0.18, counterTopY, nz, mats.chrome, { castShadow: false });
      kit.placeBoxOn(0.32, 0.28, 0.36, frontX - 0.32, counterTopY, nz + 0.9, mats.darkMetal, { castShadow: false });
    }
    kit.placeBoxOn(0.34, 0.02, 0.44, frontX + 0.16, counterTopY, eastWinZ - 0.6, new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }), { castShadow: false });
    kit.placeBoxOn(0.14, 0.09, 0.14, frontX + 0.16, counterTopY + 0.02, eastWinZ - 0.68, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }), { castShadow: false });
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.035, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    cup.position.set(frontX + 0.16, counterTopY + 0.09, eastWinZ - 0.48);
    kit.group.add(cup);

    // North Wall with REAL OPEN SERVING WINDOW (-Z) + Walkable Staff Door at x = 93.55..94.90
    // Corner piece starts cleanly west of the 0.55m East wall to avoid NE corner Z-fighting
    const nWinX = frontX - 2.9;
    const nWinW = 3.2;
    kit.placeBoxOn(0.75, lowerH, 0.55, frontX - 0.925, baseY, z0 + 0.275, terracottaMat, { collidePlayer: true, cameraBlock: true });
    kit.placeBoxOn(nWinW, 1.08, 0.55, nWinX, baseY, z0 + 0.275, terracottaMat, { collidePlayer: true, cameraBlock: true });
    kit.placeBoxOn(nWinW, 1.38, 0.55, nWinX, baseY + 2.92, z0 + 0.275, terracottaMat, { cameraBlock: true });
    kit.placeBoxOn(nWinW + 0.2, 0.1, 0.92, nWinX, baseY + 1.07, z0 + 0.05, mats.chrome, {
      collidePlayer: true,
      tag: 'bazooka-north-counter',
    });
    kit.addBox(0.14, 1.80, 0.16, nWinX - nWinW * 0.5 + 0.07, baseY + 2.01, z0 + 0.02, mats.whiteTrim, { castShadow: false });
    kit.addBox(0.14, 1.80, 0.16, nWinX + nWinW * 0.5 - 0.07, baseY + 2.01, z0 + 0.02, mats.whiteTrim, { castShadow: false });
    kit.addBox(nWinW - 0.3, 0.54, 0.12, nWinX, baseY + 2.6, z0 - 0.02, menuStripMat, { castShadow: false });
    kit.placeBoxOn(0.16, 0.22, 0.14, nWinX + 0.8, counterTopY, z0 - 0.18, mats.chrome, { castShadow: false });

    if (ctx.bazookaCooking) {
      bazookaKitchen = buildBazookaKitchen3D({
        kit,
        interactables: ctx.interactables,
        baseY,
        frontX,
        kitMinX,
        z0,
        lowerH,
        terracottaMat,
        whiteTrimMat: mats.whiteTrim,
        chromeMat: mats.chrome,
        darkMetalMat: mats.darkMetal,
        service: ctx.bazookaCooking,
        onAction: (res) => ctx.shopHooks?.onBazookaAction?.(res),
      });
    } else {
      kit.placeBoxOn(1.8, lowerH, 0.55, kitMinX + 0.9, baseY, z0 + 0.275, terracottaMat, {
        collidePlayer: true,
        cameraBlock: true,
      });
    }

    // Second north takeout window + vertical white pillar banner
    kit.placeBoxOn(0.75, 2.75, 0.1, frontX - 6.6, baseY + 0.12, z0 - 0.06, mats.whiteTrim, { castShadow: false });
    kit.addBox(3.6, 1.85, 0.18, frontX - 9.4, baseY + 2.05, z0 - 0.06, mats.whiteTrim, { castShadow: false });
    kit.addBox(3.2, 0.62, 0.08, frontX - 9.4, baseY + 2.55, z0 - 0.14, menuStripMat, { castShadow: false });
    kit.addBox(3.2, 0.95, 0.08, frontX - 9.4, baseY + 1.65, z0 - 0.12, mats.darkWindowGlass, { castShadow: false });
    kit.placeBoxOn(3.8, 0.12, 0.48, frontX - 9.4, baseY + 1.06, z0 - 0.22, mats.chrome, { castShadow: false });

    // 2 Organic Animated Bazooka Staff NPCs (positioned clear of North staff door & East burger tray)
    spawnStorefrontNpc({
      x: frontX - 1.35,
      y: baseY + 0.14,
      z: eastWinZ + 2.4,
      yaw: Math.PI * 0.5,
      shirtHex: 0x18191d,
      accentHex: 0xf5d428,
      pantsHex: 0x20232a,
      skinHex: 0xd99e76,
      hairHex: 0x241812,
      capHex: 0x18191d,
      hasApron: true,
      apronHex: 0xeab308,
      phase: 0.4,
    });
    spawnStorefrontNpc({
      x: nWinX + 0.35,
      y: baseY + 0.14,
      z: z0 + 1.55,
      yaw: Math.PI,
      shirtHex: 0x18191d,
      accentHex: 0xf5d428,
      pantsHex: 0x20232a,
      skinHex: 0xc5855c,
      hairHex: 0x1c1410,
      capHex: 0xf5d428,
      hasApron: true,
      apronHex: 0x1e2026,
      phase: 2.1,
    });

    // Upper 2nd-Story Cream Volume & Walkable Roof (y = upperY0 + upperH ≈ 8.96 m)
    const roofY = upperY0 + upperH;
    kit.placeBoxOn(dX, upperH, wZ, xMid, upperY0, zMid, [
      mats.creamStucco, mats.creamStucco, mats.roof, mats.roof, mats.creamStucco, mats.creamStucco,
    ], { collidePlayer: true, cameraBlock: true, tag: 'bazooka-upper-roof' });
    kit.addBox(dX + 0.26, 0.22, wZ + 0.26, xMid, upperY0 - 0.04, zMid, mats.creamStucco, { castShadow: false });
    kit.placeBoxOn(dX + 0.28, 0.26, wZ + 0.28, xMid, roofY - 0.28, zMid, blueTrimMat, { castShadow: false });

    // Rooftop HVAC Escape Vent Housing (aligned with Backroom West wall vent at x = petMaxX + 1.25, z = z0 + 6.85)
    const roofVentX = petMaxX + 1.25;
    const roofVentZ = z0 + 6.85;
    kit.placeBoxOn(1.35, 1.05, 1.35, roofVentX, roofY, roofVentZ, mats.chrome, {
      collidePlayer: true,
      castShadow: false,
      tier: 'detail',
      tag: 'bazooka-roof-vent-box',
    });
    kit.addBox(0.08, 0.72, 0.88, roofVentX + 0.68, roofY + 0.52, roofVentZ, mats.darkMetal, {
      castShadow: false,
      tier: 'detail',
    });

    ctx.zoneVolumes?.push({
      minX: minX - 0.5,
      maxX: frontX + 0.5,
      minZ: z0 - 0.5,
      maxZ: z1 + 0.5,
      priority: 28,
      resolveName: (wx, wy, wz) => {
        if (wy >= roofY - 0.8) return 'Bazooka Imbiss — Dach';
        if (wx >= petMaxX && wx < kitMinX) {
          return wz < z0 + 5.4 ? 'Bazooka Imbiss — Kühlraum (-18°C)' : 'Bazooka Imbiss — Hinterzimmer';
        }
        return 'Bazooka Imbiss';
      },
    });

    for (let i = 0; i < 3; i++) {
      kit.addRecessedWindow({
        x: frontX, y: upperY0 + 2.45, z: z0 + 2.8 + i * 4.2,
        width: 2.38, height: 1.72, facing: '+X',
        frameMat: mats.whiteTrim, glassMat: mats.darkWindowGlass, sillMat: blueTrimMat, hasMullion: true,
      });
    }
    for (let i = 0; i < 4; i++) {
      kit.addRecessedWindow({
        x: frontX - 3.6 - i * 7.5, y: upperY0 + 2.45, z: z0,
        width: 2.38, height: 1.72, facing: '-Z',
        frameMat: mats.whiteTrim, glassMat: mats.darkWindowGlass, sillMat: blueTrimMat, hasMullion: true,
      });
    }

    // BAZOOKA Signage, Curved Purple Awning & Posters
    const bazSignMat = createNeonMaterial(0xffffff, 1.18, createBazookaSignTexture(), true);
    animatedNeons.push({ mat: bazSignMat, base: 1.18, phase: 0.4 });
    kit.placeBoxOn(0.08, 0.92, 6.2, frontX + 0.04, baseY + 0.08, eastWinZ, bazSignMat, { castShadow: false });
    kit.addBox(0.24, 1.72, 5.65, frontX + 0.08, upperY0 + 0.96, eastWinZ, mats.darkMetal, { castShadow: false });
    kit.addBox(0.1, 1.54, 5.45, frontX + 0.18, upperY0 + 0.96, eastWinZ, bazSignMat, { castShadow: false });

    const purpleAwningMat = new THREE.MeshStandardMaterial({ map: createPurpleAwningTexture(), roughness: 0.84 });
    addCurvedAwning(kit, { wallX: frontX, baseY, centerZ: eastWinZ, widthZ: 9.2, mat: purpleAwningMat });

    const poster0Mat = new THREE.MeshStandardMaterial({ map: createBazookaPosterTexture(0), roughness: 0.55 });
    const poster1Mat = new THREE.MeshStandardMaterial({ map: createBazookaPosterTexture(1), roughness: 0.55 });
    kit.addBox(0.06, 1.32, 1.05, frontX + 0.04, baseY + 1.92, z0 + 1.5, poster0Mat, { castShadow: false });
    kit.addBox(0.06, 1.1, 1.05, frontX + 0.04, baseY + 0.65, z0 + 1.5, poster1Mat, { castShadow: false });
    kit.addBox(0.82, 1.32, 0.06, frontX - 0.56, baseY + 1.92, z0 - 0.04, poster0Mat, { castShadow: false });
    kit.addBox(0.82, 1.1, 0.06, frontX - 0.56, baseY + 0.65, z0 - 0.04, poster1Mat, { castShadow: false });

    // Corner sconce lamp
    kit.addBox(0.2, 0.28, 0.2, frontX + 0.1, baseY + 3.05, z0 + 1.5, mats.darkMetal, { castShadow: false });
    const sconceBulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), createNeonMaterial(0xffb85c, 1.75));
    sconceBulb.position.set(frontX + 0.18, baseY + 2.88, z0 + 1.5);
    kit.group.add(sconceBulb);

    // Segmented Galvanized Exhaust Ducts via ArchitectureKit
    for (let i = 0; i < 2; i++) {
      addSegmentedExhaustDuct(kit, {
        x: frontX - 6.6 - i * 5.2,
        baseY,
        wallZ: z0,
        roofY: upperY0 + upperH,
      });
    }

    // Outdoor Patio Tables, Trash Cans & Utility Pole via PropKit
    const tablePositions: Array<[number, number]> = [
      [frontX + 2.85, z0 + 5.0],
      [frontX + 2.85, z0 + 9.0],
      [frontX + 2.85, z0 + 12.2],
    ];
      tablePositions.forEach(([tx, tz], ti) => {
        addPatioTableSet(kit, { x: tx, surfaceY: baseY, z: tz, cupColor: ti % 2 === 0 ? 0xdc2626 : 0xfacc15 });
      });

    const trashCoords: Array<[number, number]> = [
      [frontX + 0.58, z0 + 2.5],
      [frontX + 0.58, z0 + 11.4],
      [frontX - 11.4, z0 - 0.58],
    ];
    for (const [bx, bz] of trashCoords) {
      addTrashCan(kit, bx, baseY, bz);
    }

    addUtilityPole(kit, frontX + 1.1, baseY, z0 - 1.1);

    // Customer ordering at the Bazooka open east counter
    spawnStorefrontNpc({
      x: frontX + 1.15,
      y: baseY,
      z: eastWinZ - 1.25,
      yaw: -Math.PI * 0.5, // Facing -X toward cashier
      shirtHex: 0x38bdf8,
      pantsHex: 0x334155,
      skinHex: 0xe0ac88,
      hairHex: 0x4a3220,
      hasGlasses: true,
      behavior: 'idleStanding',
      phase: 0.9,
    });

    // Bazooka Imbiss Fresh-Fish Buyback Counter (+20% bonus for fresh fish from Palm Pier!)
    if (ctx.interactables && ctx.fishingHooks) {
      const fHooks = ctx.fishingHooks;
      ctx.interactables.push({
        id: 'bazooka-fish-buyer',
        label: '[F] Fang verkaufen — Bazooka Imbiss (+20 % auf frische Fische)',
        getLabel: () => {
          const b = fHooks.getBasketSummary();
          if (b.totalCount === 0) {
            return '[F] Bazooka Fisch-Ankauf — Fangkorb leer (+20 % für frische Fische)';
          }
          return `[F] Fang verkaufen — Bazooka Imbiss (${b.totalCount} Teile · $${b.bazookaTotal})`;
        },
        position: new THREE.Vector3(frontX + 1.25, baseY + 1.05, eastWinZ + 1.65),
        radius: 2.5,
        onInteract: () => {
          fHooks.onSellAll('bazooka');
        },
      });
    }
  }

  // ==========================================================================
  // 2. SMOKE ON THE WATER — Walkable Dispensary with 3D Neon Leaf & Clerk
  // ==========================================================================
  {
    const z0 = zBazEnd;
    const z1 = zSmokeEnd;
    const zMid = (z0 + z1) * 0.5;
    const wZ = z1 - z0;
    const interiorMinX = frontX - 10.5;
    const rearDepthX = interiorMinX - minX;
    const rearMidX = (minX + interiorMinX) * 0.5;
    const floorY = baseY + 0.32;
    const ceilY = baseY + 4.42;

    kit.placeBoxOn(rearDepthX, 8.78, wZ, rearMidX, baseY, zMid, [
      mats.creamStucco, mats.creamStucco, mats.roof, mats.roof, mats.creamStucco, mats.creamStucco,
    ], { collidePlayer: true, cameraBlock: true, tag: 'smoke-rear-core' });

    const upperFrontH = 8.78 - (ceilY - baseY) - 0.08;
    const upperFrontDepth = frontX - interiorMinX;
    const upperFrontMidX = (interiorMinX + frontX) * 0.5;
    const smokeUpperMat = createWallMaterial({ map: createSmokeUpperFacadeTexture(), roughness: 0.78 });
    kit.placeBoxOn(upperFrontDepth, upperFrontH, wZ, upperFrontMidX, ceilY + 0.08, zMid, [
      smokeUpperMat, mats.creamStucco, mats.roof, mats.roof, mats.creamStucco, mats.creamStucco,
    ], { collidePlayer: true, cameraBlock: true, tag: 'smoke-upper-roof' });

    const intWallMat = createWallMaterial({
      color: 0x16301a,
      emissive: 0x103516,
      emissiveIntensity: 0.28,
      roughness: 0.82,
    });
    const wallH = ceilY - floorY;
    const smokeSideSpanX = upperFrontDepth - 0.88;
    const smokeSideMidX = interiorMinX + smokeSideSpanX * 0.5;
    kit.placeBoxOn(smokeSideSpanX, wallH, 0.5, smokeSideMidX, floorY, z0 + 0.25, intWallMat, { collidePlayer: true, cameraBlock: true, tag: 'smoke-wall-n' });
    kit.placeBoxOn(smokeSideSpanX, wallH, 0.5, smokeSideMidX, floorY, z1 - 0.25, intWallMat, { collidePlayer: true, cameraBlock: true, tag: 'smoke-wall-s' });
    kit.placeBoxOn(0.4, wallH, wZ - 1.02, interiorMinX + 0.2, floorY, zMid, intWallMat, { collidePlayer: true, cameraBlock: true, tag: 'smoke-wall-back' });

    // Interior floor & ceiling slabs
    const smokeFloorMat = createWallMaterial({ map: getFloorTileTexture('#c2b59b', '#b5a78c', 6, 8), roughness: 0.76 });
    kit.addInteriorSlab(upperFrontDepth - 0.3, 0.32, wZ - 0.6, upperFrontMidX + 0.1, baseY, zMid, smokeFloorMat, true, 'smoke-floor');
    const intCeilMat = createWallMaterial({ color: 0x223824, emissive: 0x18301b, emissiveIntensity: 0.22, roughness: 0.85 });
    kit.addInteriorSlab(upperFrontDepth - 0.2, 0.16, wZ - 0.6, upperFrontMidX, ceilY - 0.16, zMid, intCeilMat);

    // Guaranteed-walkable Red-Brick Steps via BuildKit.addStairs
    const brickMat = createWallMaterial({ map: getBrickTexture(5, 1), roughness: 0.86 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xb8a995, roughness: 0.72 });
    kit.addStairs({
      x: frontX + 0.48,
      z: zMid,
      climbDir: '-X',
      fromY: baseY,
      toY: floorY,
      width: wZ - 0.8,
      totalDepth: 0.96,
      stepMat: brickMat,
      lipMat,
      tag: 'smoke-steps',
    });

    // Front Columns with Plinth & Capital Trim
    for (const pz of [z0 + 0.55, z0 + 4.6, z1 - 0.55]) {
      kit.placeBoxOn(0.88, wallH, 1.12, frontX - 0.42, floorY, pz, mats.creamStucco, { collidePlayer: true, cameraBlock: true });
      kit.placeBoxOn(0.96, 0.26, 1.2, frontX - 0.42, floorY, pz, lipMat, { castShadow: false });
      kit.placeBoxOn(0.96, 0.18, 1.2, frontX - 0.42, ceilY - 0.18, pz, lipMat, { castShadow: false });
    }
    // ATM & decal boxes on center pillar
    kit.addBox(0.1, 0.42, 0.34, frontX + 0.04, floorY + 2.15, z0 + 4.6, new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x3b82f6, emissiveIntensity: 0.65, roughness: 0.3 }), { castShadow: false });
    kit.addBox(0.1, 0.36, 0.34, frontX + 0.04, floorY + 1.65, z0 + 4.6, new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 }), { castShadow: false });

    // Thick Dark-Green Fascia / Awning
    const fasciaGreenMat = new THREE.MeshStandardMaterial({ color: 0x2d542a, roughness: 0.78 });
    const smokeFasciaTex = createSmokeFasciaTexture();
    const smokeFasciaMat = createWallMaterial({
      map: smokeFasciaTex,
      emissive: 0xdfffe2,
      emissiveMap: smokeFasciaTex,
      emissiveIntensity: 0.34,
      roughness: 0.65,
    });
    kit.addBox(1.88, 1.14, wZ - 0.08, frontX + 0.9, ceilY + 0.18, zMid, [
      smokeFasciaMat, fasciaGreenMat, fasciaGreenMat, fasciaGreenMat, fasciaGreenMat, fasciaGreenMat,
    ]);
    kit.addBox(1.94, 0.1, wZ, frontX + 0.9, ceilY - 0.38, zMid, mats.darkMetal, { castShadow: false });

    // Vertical Glowing Green Neon "MEDICAL" Sign
    const medNeonMat = createNeonMaterial(0xffffff, 1.75, createVerticalMedicalNeonTexture(), true);
    animatedNeons.push({ mat: medNeonMat, base: 1.75, phase: 1.6 });
    kit.addBox(0.14, 2.55, 0.48, frontX + 0.06, floorY + 1.85, z1 - 0.55, medNeonMat, { castShadow: false });

    // Sculpted 3D Glowing Neon Cannabis Leaf
    const leafTubeMat = createNeonMaterial(0x24ff58, 1.9, undefined, true);
    animatedNeons.push({ mat: leafTubeMat, base: 1.9, phase: 2.8 });
    const mainBayZ = z0 + 9.0;
    build3DNeonLeaf(kit.group, interiorMinX + 0.44, floorY + 2.38, mainBayZ, leafTubeMat, mats.darkMetal);

    // Organic Animated Dispensary Clerk behind the Counter
    spawnStorefrontNpc({
      x: interiorMinX + 1.95,
      y: floorY,
      z: mainBayZ - 0.25,
      yaw: Math.PI * 0.5,
      shirtHex: 0x252a2e,
      accentHex: 0x3b8c42,
      pantsHex: 0x363b42,
      skinHex: 0xdca480,
      hairHex: 0x3a2618,
      hasGlasses: true,
      hasBeard: true,
      phase: 1.3,
    });

    // Sticker-bombed Dispensary Counter + Glass Showcase + Jars + Register
    const counterWoodMat = new THREE.MeshStandardMaterial({ color: 0x202522, roughness: 0.68 });
    const stickerFrontMat = new THREE.MeshStandardMaterial({ map: createStickerCounterTexture(), roughness: 0.55 });
    kit.placeBoxOn(0.95, 1.04, 6.2, interiorMinX + 3.05, floorY, mainBayZ, [
      stickerFrontMat, counterWoodMat, counterWoodMat, counterWoodMat, counterWoodMat, counterWoodMat,
    ], { collidePlayer: true, tag: 'smoke-counter' });
    kit.placeBoxOn(0.76, 0.36, 3.8, interiorMinX + 3.05, floorY + 1.04, mainBayZ, mats.glass, { castShadow: false });
    const jarColors = [0x22c55e, 0xfacc15, 0x38bdf8, 0xe879f9, 0xf97316, 0x4ade80];
    for (let j = 0; j < 6; j++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: jarColors[j], roughness: 0.35 })
      );
      jar.position.set(interiorMinX + 3.05, floorY + 1.12, mainBayZ - 1.45 + j * 0.58);
      kit.group.add(jar);
    }
    kit.placeBoxOn(0.42, 0.34, 0.44, interiorMinX + 3.02, floorY + 1.04, mainBayZ + 2.35, mats.darkMetal, { castShadow: false });

    // Tall Display Cabinets + Green Ceiling Tube
    for (const cz of [mainBayZ - 2.65, mainBayZ + 2.65]) {
      kit.placeBoxOn(0.76, 2.15, 1.36, interiorMinX + 0.92, floorY, cz, counterWoodMat, { collidePlayer: true, tag: 'smoke-display' });
      kit.addBox(0.06, 1.65, 1.18, interiorMinX + 1.31, floorY + 1.15, cz, mats.glass, { castShadow: false });
      for (let sy = 0; sy < 3; sy++) {
        kit.addBox(0.6, 0.04, 1.18, interiorMinX + 0.96, floorY + 0.65 + sy * 0.52, cz, mats.whiteTrim, { castShadow: false });
      }
    }
    kit.addBox(0.14, 0.08, 6.2, interiorMinX + 4.8, ceilY - 0.22, mainBayZ, createNeonMaterial(0x33ff66, 1.45), { castShadow: false });

    // Red "eCola" Vending Machine, Corrugated Divider & A-Frame Sign via PropKit
    const vendTex = createVendingMachineTexture();
    const vendMat = new THREE.MeshStandardMaterial({
      map: vendTex,
      emissive: 0xffcccc,
      emissiveMap: vendTex,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    const vendSideMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 });
    addVendingMachine(kit, frontX - 2.0, floorY, z0 + 2.1, vendMat, vendSideMat, 'ecola-vending');
    addCorrugatedDivider(kit, frontX, baseY, z1 - 0.14);
    addAFrameSign(kit, frontX + 1.8, baseY, z0 + 5.7, 0.32, new THREE.MeshStandardMaterial({ map: createPipeShopBoardTexture(), roughness: 0.55 }));

    // Two iconic boardwalk visitors hanging out in front of Smoke on the Water (like Image 2!)
    spawnStorefrontNpc({
      x: frontX + 1.9,
      y: baseY,
      z: z1 - 3.0,
      yaw: Math.PI * 0.42,
      shirtHex: 0x3b4252,
      pantsHex: 0x64748b,
      skinHex: 0xdca583,
      hairHex: 0x3b2a1e,
      hasGlasses: true,
      hasBeard: true,
      behavior: 'idleStanding',
      phase: 2.4,
    });
    spawnStorefrontNpc({
      x: frontX + 2.2,
      y: baseY,
      z: z0 + 1.2,
      yaw: Math.PI * 0.55,
      shirtHex: 0xd69a72, // Sun-tanned beachgoer vibe
      pantsHex: 0x38bdf8,
      skinHex: 0xd69a72,
      hairHex: 0xb88b4a,
      behavior: 'idleStanding',
      phase: 4.1,
    });
  }

  // ==========================================================================
  // 3. 24/7 SUPERMARKET — Walkable 24h Supermarket (dedicated submodule)
  // ==========================================================================
  supermarket247 = buildSupermarket247(
    {
      scene: ctx.scene,
      colliders: ctx.colliders,
      solidVehicleColliders: ctx.solidVehicleColliders,
      worldMeshes: ctx.worldMeshes,
      grabbables: ctx.grabbables,
      cameraZones: ctx.cameraZones,
      zoneVolumes: ctx.zoneVolumes,
    },
    {
      minX,
      frontX,
      z0: zSmokeEnd,
      z1: maxZ,
      baseY,
    }
  );

  // Register interactive shop counters for Bazooka Imbiss, Smoke on the Water & 24/7 Supermarket
  if (ctx.interactables && ctx.shopHooks) {
    const hooks = ctx.shopHooks;
    ctx.interactables.push(
      {
        id: 'shop-bazooka',
        label: '[F] Einkaufen — Bazooka Imbiss',
        position: new THREE.Vector3(frontX + 1.0, baseY + 1.0, minZ + 7.0),
        radius: 3.4,
        onInteract: () => hooks.onOpenShop('bazooka'),
      },
      {
        id: 'shop-smoke',
        label: '[F] Einkaufen — Smoke on the Water',
        position: new THREE.Vector3(frontX - 4.0, baseY + 1.1, zBazEnd + 7.0),
        radius: 3.4,
        onInteract: () => hooks.onOpenShop('smoke'),
      },
      {
        id: 'shop-supermarket',
        label: '[F] Einkaufen — 24/7 Supermarkt',
        position: new THREE.Vector3(frontX - 3.6, baseY + 1.1, zSmokeEnd + 3.5),
        radius: 3.5,
        onInteract: () => hooks.onOpenShop('supermarket'),
      }
    );
  }

  // Merge all static single-material geometries into minimal draw-calls
  kit.flush();

  return {
    bazookaBackroomGroup: bazookaBackroom?.group ?? null,
    bazookaBackroom,
    bazookaStaffDoor: bazookaKitchen?.staffDoor ?? null,
    petShopInteriorGroup: nyPetShop?.interiorGroup ?? null,
    petShopInteractive: nyPetShop?.interactive ?? null,
    supermarketInteriorGroup: supermarket247?.interiorGroup ?? null,
    supermarketCheckout: supermarket247?.checkout ?? null,
    update(elapsed: number, dt = 0.016, playerPos?: THREE.Vector3): void {
      for (const n of animatedNeons) {
        n.mat.emissiveIntensity = n.base + Math.sin(elapsed * 2.6 + n.phase) * 0.1;
      }
      if (!playerPos || (Math.abs(playerPos.x - frontX) < 68 && Math.abs(playerPos.z - (minZ + maxZ) * 0.5) < 68)) {
        for (const npc of staffNpcs) {
          if (npc.ragdoll?.ragdollActive || npc.ragdoll?.fleeing) continue;
          npc.char.update(elapsed);
        }
      }
      bazookaKitchen?.update(elapsed, dt, playerPos);
      bazookaBackroom?.update(elapsed, dt, playerPos);
      nyPetShop?.update(elapsed, dt, playerPos);
      supermarket247?.update(elapsed, dt);
    },
  };
}
