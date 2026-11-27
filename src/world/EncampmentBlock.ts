import * as THREE from 'three';
import type {
  AABB,
  GrabbableProp,
  RagdollNpc,
  SafeSpaceHooks,
  ShopHooks,
  WorldInteractable,
  WorldZoneVolume,
} from '../types';
import { createRagdollNpc } from '../engine/RagdollSystem';
import { SIDEWALK_HEIGHT, createSeededRandom } from './CityLayout';
import { WorldBuilder } from './kit/BuildKit';
import { buildCharacterRig, type CharacterRig } from './kit/CharacterFactory';
import {
  createCanvas,
  createWallMaterial,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from './kit/MaterialLibrary';
import { buildPlayerTent, type PlayerTentHandle } from './tent/PlayerTent';

export interface EncampmentBlockContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  grabbables?: GrabbableProp[];
  ragdollNpcs?: RagdollNpc[];
  zoneVolumes?: WorldZoneVolume[];
  shopHooks?: ShopHooks;
  safeSpaceHooks?: SafeSpaceHooks;
}

export interface EncampmentBlockOptions {
  /** East face X of the building wall the tents back up against */
  wallX: number;
  /** North Z start of the encampment along the wall */
  minZ: number;
  /** South Z end of the encampment along the wall */
  maxZ: number;
  baseY?: number;
}

export interface EncampmentBlockHandle {
  readonly playerTent: PlayerTentHandle;
  update(elapsed: number, dt?: number, playerPos?: THREE.Vector3): void;
}

interface EncampmentNpc {
  id: string;
  rig: CharacterRig;
  ragdoll?: RagdollNpc;
  mode: 'standing' | 'seated' | 'warming';
  phase: number;
  thankUntil: number;
}

// ============================================================================
// Procedural Canvas Textures (Skid Row Sign, Tent Fabrics, Grime)
// ============================================================================

function getSkidRowSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('skidrow-city-limit-sign', () => {
    const [c, ctx] = createCanvas(512, 256);
    const rand = createSeededRandom(8691);

    // Concrete wall surround
    ctx.fillStyle = '#7c7872';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,18,16,0.08)';
      ctx.fillRect(rand() * 512, rand() * 256, 3, 3);
    }

    // Classic green highway-style "Skid Row CITY LIMIT" painted wall sign
    ctx.fillStyle = '#1f5e3b';
    ctx.fillRect(26, 26, 460, 204);
    ctx.strokeStyle = '#e7ece8';
    ctx.lineWidth = 6;
    ctx.strokeRect(34, 34, 444, 188);

    // Top city seal emblem
    ctx.fillStyle = '#d9c79e';
    ctx.beginPath();
    ctx.arc(256, 36, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b2620';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(244, 24, 12, 12);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(256, 24, 12, 12);
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(244, 36, 24, 12);

    // Bold white sign lettering
    ctx.fillStyle = '#f2f4f1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 66px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('Skid Row', 256, 108);

    ctx.font = '700 40px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('CITY LIMIT', 256, 168);

    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillStyle = '#dbe4dd';
    ctx.fillText('POP. —   PALM CITY SOUTH   ELEV. 2 FT', 256, 205);

    // Blue spray-paint tag over lower-left corner (inspired by photo #2)
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(92, 165, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(64, 188);
    ctx.quadraticCurveTo(96, 134, 128, 182);
    ctx.stroke();
    ctx.restore();

    // Subtle weathering streaks
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(20, 18, 16, 0.14)';
      ctx.fillRect(30 + rand() * 452, 28 + rand() * 60, 2 + rand() * 3, 40 + rand() * 110);
    }

    return makeCanvasTexture(c);
  });
}

function getTentFabricTexture(
  primaryHex: string,
  accentHex: string,
  seed: number,
  hasSprayMark = false
): THREE.CanvasTexture {
  return getCachedTexture(`tent-fabric-${primaryHex}-${accentHex}-${seed}-${hasSprayMark ? 1 : 0}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    const rand = createSeededRandom(seed);

    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, 256, 256);

    // Lower waterproof dark tub hem
    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(0, 206, 256, 50);

    // Accent panel band
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 256, 26);
    ctx.fillRect(0, 198, 256, 9);

    // Fabric creases & nylon wrinkle lines
    for (let i = 0; i < 42; i++) {
      const x0 = rand() * 256;
      const y0 = 26 + rand() * 170;
      const len = 30 + rand() * 90;
      const angle = (rand() - 0.5) * 1.1;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.5 + rand() * 2.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(angle) * len, y0 + Math.sin(angle) * len);
      ctx.stroke();
    }

    // Vertical stitched seam lines
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    for (const sx of [64, 128, 192]) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, 206);
      ctx.stroke();
    }

    // Optional weathered spray-paint mark on tent fabric
    if (hasSprayMark) {
      ctx.strokeStyle = 'rgba(30, 18, 18, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(128, 108, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(128, 74);
      ctx.lineTo(148, 136);
      ctx.lineTo(98, 98);
      ctx.lineTo(158, 98);
      ctx.lineTo(108, 136);
      ctx.closePath();
      ctx.stroke();
    }

    // Dirt & dust near ground edge
    const dirt = ctx.createLinearGradient(0, 175, 0, 256);
    dirt.addColorStop(0, 'rgba(35, 30, 24, 0)');
    dirt.addColorStop(1, 'rgba(22, 18, 14, 0.55)');
    ctx.fillStyle = dirt;
    ctx.fillRect(0, 175, 256, 81);

    return makeCanvasTexture(c);
  });
}

function getBlanketTexture(): THREE.CanvasTexture {
  return getCachedTexture('skidrow-draped-blanket', () => {
    const [c, ctx] = createCanvas(128, 128);
    const rand = createSeededRandom(3119);
    ctx.fillStyle = '#8b8382';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 600; i++) {
      const palette = ['#6d5d63', '#a69896', '#b56d72', '#524b4d', '#c4bab4'];
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(rand() * 128, rand() * 128, 3 + rand() * 3, 2 + rand() * 3);
    }
    return makeCanvasTexture(c, 2, 2);
  });
}

function getSidewalkGrimeTexture(seed: number): THREE.CanvasTexture {
  return getCachedTexture(`skidrow-grime-${seed}`, () => {
    const [c, ctx] = createCanvas(128, 128);
    const rand = createSeededRandom(seed);
    ctx.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 14; i++) {
      const x = 24 + rand() * 80;
      const y = 24 + rand() * 80;
      const r = 10 + rand() * 26;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(22, 20, 18, 0.42)');
      g.addColorStop(1, 'rgba(22, 20, 18, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return makeCanvasTexture(c);
  });
}

// ============================================================================
// Procedural Tent & Prop Geometry Builders
// ============================================================================

/**
 * Builds a sculpted dome tent (curved nylon dome + dark waterproof tub base +
 * crossed fiberglass pole arcs + dark front doorway flap + optional draped blanket).
 */
function addDomeTent(
  wb: WorldBuilder,
  opts: {
    x: number;
    y: number;
    z: number;
    depthX: number;
    widthZ: number;
    height: number;
    rotY: number;
    primaryHex: string;
    accentHex: string;
    zipperHex?: number;
    hasBlanket?: boolean;
    hasSprayMark?: boolean;
    seed: number;
  }
): void {
  const fabricTex = getTentFabricTexture(opts.primaryHex, opts.accentHex, opts.seed, opts.hasSprayMark);
  const fabricMat = createWallMaterial({ map: fabricTex, roughness: 0.78, metalness: 0.03 });
  const baseMat = getSolidMaterial(0x1a1c21, 0.88, 0.02);
  const poleMat = getSolidMaterial(0x15171c, 0.55, 0.15);
  const doorMat = getSolidMaterial(0x0d0f13, 0.92, 0.0);

  const rx = opts.depthX * 0.5;
  const rz = opts.widthZ * 0.5;

  // 1. Sculpted dome shell (upper hemisphere deformed into a grounded squarish dome)
  const domeGeo = new THREE.SphereGeometry(1, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const pos = domeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    // Gently square off the lower footprint so it looks like a real 4-corner dome tent
    const sqFactor = 1.0 + (1.0 - uy) * 0.16 * Math.abs(ux * uz) * 2.0;
    const vx = ux * rx * sqFactor;
    const vz = uz * rz * sqFactor;
    const vy = Math.pow(Math.max(0, uy), 0.78) * opts.height;
    pos.setXYZ(i, vx, vy, vz);
  }
  domeGeo.computeVertexNormals();
  wb.addStaticGeometry(domeGeo, fabricMat, opts.x, opts.y, opts.z, {
    rotY: opts.rotY,
    cameraBlock: true,
  });

  // 2. Waterproof dark tub floor collar
  const tubGeo = new THREE.BoxGeometry(opts.depthX * 0.96, 0.16, opts.widthZ * 0.96);
  wb.addStaticGeometry(tubGeo, baseMat, opts.x, opts.y + 0.08, opts.z, { rotY: opts.rotY });

  // 3. Crossed fiberglass dome pole arcs (2 thin arches over the canopy)
  const archRadius = Math.max(rx, rz) * 0.98;
  for (const archYaw of [Math.PI * 0.25, -Math.PI * 0.25]) {
    const poleGeo = new THREE.TorusGeometry(archRadius, 0.018, 5, 16, Math.PI);
    poleGeo.scale(1.0, (opts.height + 0.04) / archRadius, 1.0);
    wb.addStaticGeometry(poleGeo, poleMat, opts.x, opts.y + 0.02, opts.z, {
      rotY: opts.rotY + archYaw,
    });
  }

  // 4. Recessed dark tent entrance facing +X (toward sidewalk/Ocean Drive)
  const cos = Math.cos(opts.rotY);
  const sin = Math.sin(opts.rotY);
  const frontDist = rx * 0.86;
  const doorX = opts.x + cos * frontDist;
  const doorZ = opts.z - sin * frontDist;
  const doorGeo = new THREE.ConeGeometry(opts.widthZ * 0.26, opts.height * 0.62, 3);
  doorGeo.scale(0.18, 1.0, 1.0);
  wb.addStaticGeometry(doorGeo, doorMat, doorX, opts.y + opts.height * 0.34, doorZ, {
    rotY: opts.rotY,
    castShadow: false,
  });

  if (opts.zipperHex !== undefined) {
    const zipMat = getSolidMaterial(opts.zipperHex, 0.6, 0.05);
    const zipGeo = new THREE.BoxGeometry(0.03, opts.height * 0.56, 0.04);
    wb.addStaticGeometry(zipGeo, zipMat, doorX + cos * 0.05, opts.y + opts.height * 0.32, doorZ - sin * 0.05, {
      rotY: opts.rotY,
      castShadow: false,
    });
  }

  // 5. Optional draped blanket over the top (like the blue/white tent in photo #2)
  if (opts.hasBlanket) {
    const blanketMat = createWallMaterial({ map: getBlanketTexture(), roughness: 0.92, metalness: 0.0 });
    const bGeo = new THREE.SphereGeometry(1, 12, 8, -Math.PI * 0.35, Math.PI * 1.15, 0, Math.PI * 0.48);
    const bp = bGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const ux = bp.getX(i);
      const uy = bp.getY(i);
      const uz = bp.getZ(i);
      bp.setXYZ(
        i,
        ux * (rx + 0.06),
        Math.pow(Math.max(0, uy), 0.76) * (opts.height + 0.07),
        uz * (rz + 0.06)
      );
    }
    bGeo.computeVertexNormals();
    wb.addStaticGeometry(bGeo, blanketMat, opts.x, opts.y, opts.z, { rotY: opts.rotY + 0.25 });
  }

  // Player & vehicle AABB collider
  const padX = opts.depthX * 0.52;
  const padZ = opts.widthZ * 0.52;
  const box: AABB = {
    minX: opts.x - padX,
    maxX: opts.x + padX,
    minY: opts.y,
    maxY: opts.y + opts.height,
    minZ: opts.z - padZ,
    maxZ: opts.z + padZ,
    tag: 'skidrow-tent',
  };
  wb.addCollider(box);
  wb.addVehicleCollider(box);
}

/**
 * Builds a classic A-Frame / triangular ridge tent.
 */
function addAFrameTent(
  wb: WorldBuilder,
  opts: {
    x: number;
    y: number;
    z: number;
    depthX: number;
    widthZ: number;
    height: number;
    rotY: number;
    primaryHex: string;
    accentHex: string;
    seed: number;
  }
): void {
  const fabricTex = getTentFabricTexture(opts.primaryHex, opts.accentHex, opts.seed);
  const fabricMat = createWallMaterial({ map: fabricTex, roughness: 0.8, metalness: 0.02 });
  const doorMat = getSolidMaterial(0x0d0f13, 0.92, 0.0);

  // 3-sided cylinder lying on its side = triangular prism (ridge along X)
  const prismGeo = new THREE.CylinderGeometry(opts.widthZ * 0.58, opts.widthZ * 0.58, opts.depthX, 3, 1);
  prismGeo.rotateZ(Math.PI * 0.5);
  prismGeo.rotateX(Math.PI);
  // Normalize bottom to y = 0 and scale height
  prismGeo.computeBoundingBox();
  const bb = prismGeo.boundingBox!;
  const curH = bb.max.y - bb.min.y;
  prismGeo.translate(0, -bb.min.y, 0);
  prismGeo.scale(1, opts.height / curH, 1);

  wb.addStaticGeometry(prismGeo, fabricMat, opts.x, opts.y, opts.z, {
    rotY: opts.rotY,
    cameraBlock: true,
  });

  // Dark doorway triangle on +X face
  const cos = Math.cos(opts.rotY);
  const sin = Math.sin(opts.rotY);
  const frontDist = opts.depthX * 0.49;
  const doorGeo = new THREE.ConeGeometry(opts.widthZ * 0.28, opts.height * 0.72, 3);
  doorGeo.scale(0.12, 1, 1);
  wb.addStaticGeometry(
    doorGeo,
    doorMat,
    opts.x + cos * frontDist,
    opts.y + opts.height * 0.36,
    opts.z - sin * frontDist,
    { rotY: opts.rotY, castShadow: false }
  );

  const box: AABB = {
    minX: opts.x - opts.depthX * 0.52,
    maxX: opts.x + opts.depthX * 0.52,
    minY: opts.y,
    maxY: opts.y + opts.height,
    minZ: opts.z - opts.widthZ * 0.52,
    maxZ: opts.z + opts.widthZ * 0.52,
    tag: 'skidrow-aframe-tent',
  };
  wb.addCollider(box);
  wb.addVehicleCollider(box);
}

/**
 * Builds an improvised plastic tarp lean-to anchored against the building wall.
 */
function addTarpShelter(
  wb: WorldBuilder,
  opts: {
    wallX: number;
    y: number;
    z: number;
    depthX: number;
    widthZ: number;
    wallAttachY: number;
    frontPoleH: number;
    tarpHex: string;
    seed: number;
  }
): void {
  const tarpTex = getTentFabricTexture(opts.tarpHex, '#1e293b', opts.seed);
  const tarpMat = createWallMaterial({
    map: tarpTex,
    roughness: 0.62,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const poleMat = getSolidMaterial(0x4b4640, 0.85, 0.1);
  const matMat = getSolidMaterial(0x52525b, 0.92, 0.0);
  const bagMat = getSolidMaterial(0x7c2d12, 0.88, 0.02);

  const dx = opts.depthX;
  const dy = opts.wallAttachY - opts.frontPoleH;
  const slopeLen = Math.hypot(dx, dy);
  const pitch = Math.atan2(dy, dx);

  // Sloped tarp roof
  const tarpGeo = new THREE.BoxGeometry(slopeLen, 0.04, opts.widthZ);
  wb.addStaticGeometry(
    tarpGeo,
    tarpMat,
    opts.wallX + dx * 0.5,
    opts.y + (opts.wallAttachY + opts.frontPoleH) * 0.5,
    opts.z,
    { rotZ: -pitch, cameraBlock: true }
  );

  // Side windbreak flap on north side
  const sideGeo = new THREE.BoxGeometry(dx * 0.9, opts.frontPoleH * 0.95, 0.04);
  wb.addStaticGeometry(
    sideGeo,
    tarpMat,
    opts.wallX + dx * 0.45,
    opts.y + opts.frontPoleH * 0.5,
    opts.z - opts.widthZ * 0.48
  );

  // Two front support poles + two rear support poles (self-supporting in front of open arches)
  for (const sz of [-opts.widthZ * 0.46, opts.widthZ * 0.46]) {
    const pGeo = new THREE.CylinderGeometry(0.025, 0.028, opts.frontPoleH, 6);
    wb.addStaticGeometry(pGeo, poleMat, opts.wallX + dx - 0.06, opts.y + opts.frontPoleH * 0.5, opts.z + sz);
    const rGeo = new THREE.CylinderGeometry(0.025, 0.028, opts.wallAttachY, 6);
    wb.addStaticGeometry(rGeo, poleMat, opts.wallX + 0.06, opts.y + opts.wallAttachY * 0.5, opts.z + sz);
  }

  // Ground mattress + rolled sleeping bag underneath
  wb.placeBoxOn(dx * 0.72, 0.1, opts.widthZ * 0.68, opts.wallX + dx * 0.42, opts.y, opts.z, matMat);
  const rollGeo = new THREE.CylinderGeometry(0.14, 0.14, opts.widthZ * 0.52, 8);
  rollGeo.rotateX(Math.PI * 0.5);
  wb.addStaticGeometry(rollGeo, bagMat, opts.wallX + 0.42, opts.y + 0.22, opts.z);

  const box: AABB = {
    minX: opts.wallX,
    maxX: opts.wallX + dx,
    minY: opts.y,
    maxY: opts.y + opts.wallAttachY,
    minZ: opts.z - opts.widthZ * 0.5,
    maxZ: opts.z + opts.widthZ * 0.5,
    tag: 'skidrow-tarp',
  };
  wb.addCollider(box);
  wb.addVehicleCollider(box);
}

function createGrabbableTrafficCone(
  scene: THREE.Scene,
  grabbables: GrabbableProp[] | undefined,
  id: string,
  x: number,
  y: number,
  z: number
): void {
  const orangeMat = getSolidMaterial(0xf97316, 0.52, 0.04);
  const whiteMat = getSolidMaterial(0xf1f5f9, 0.45, 0.05);
  const baseMat = getSolidMaterial(0x1e2024, 0.85, 0.04);

  const coneGroup = new THREE.Group();
  coneGroup.name = id;
  coneGroup.position.set(x, y, z);

  const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.32), baseMat);
  baseMesh.position.y = 0.02;
  baseMesh.castShadow = true;
  coneGroup.add(baseMesh);

  const coneMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.135, 0.58, 10), orangeMat);
  coneMesh.position.y = 0.33;
  coneMesh.castShadow = true;
  coneGroup.add(coneMesh);

  const stripeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.095, 0.12, 10), whiteMat);
  stripeMesh.position.y = 0.41;
  coneGroup.add(stripeMesh);

  scene.add(coneGroup);

  grabbables?.push({
    id,
    label: 'Verkehrspylone',
    mesh: coneGroup,
    grabRadius: 0.34,
    centerOffsetY: 0.3,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    held: false,
    sleeping: true,
  });
}

function createGrabbableBucket(
  scene: THREE.Scene,
  grabbables: GrabbableProp[] | undefined,
  id: string,
  x: number,
  y: number,
  z: number,
  hex: number
): void {
  const mat = getSolidMaterial(hex, 0.55, 0.04);
  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, y, z);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.36, 10), mat);
  mesh.position.y = 0.18;
  mesh.castShadow = true;
  group.add(mesh);
  scene.add(group);
  grabbables?.push({
    id,
    label: 'Eimer',
    mesh: group,
    grabRadius: 0.28,
    centerOffsetY: 0.18,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    held: false,
    sleeping: true,
  });
}

function addShoppingCart(wb: WorldBuilder, x: number, y: number, z: number, rotY: number): void {
  const chromeMat = getSolidMaterial(0x9ca3af, 0.38, 0.72);
  const handleMat = getSolidMaterial(0xdc2626, 0.5, 0.05);
  const wheelMat = getSolidMaterial(0x18181b, 0.85, 0.05);
  const bagMatA = getSolidMaterial(0x1d4ed8, 0.78, 0.02);
  const bagMatB = getSolidMaterial(0x27272a, 0.82, 0.02);

  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const lx = (ox: number, oz: number) => x + ox * cos + oz * sin;
  const lz = (ox: number, oz: number) => z - ox * sin + oz * cos;

  // Lower frame + 4 wheels
  for (const wx of [-0.24, 0.24]) {
    for (const wz of [-0.36, 0.36]) {
      const wGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.03, 8);
      wGeo.rotateZ(Math.PI * 0.5);
      wb.addStaticGeometry(wGeo, wheelMat, lx(wx, wz), y + 0.055, lz(wx, wz), { rotY });
      const legGeo = new THREE.BoxGeometry(0.025, 0.42, 0.025);
      wb.addStaticGeometry(legGeo, chromeMat, lx(wx, wz), y + 0.28, lz(wx, wz), { rotY });
    }
  }

  // Basket rim bars (open cage feel)
  const bottomGeo = new THREE.BoxGeometry(0.54, 0.03, 0.82);
  wb.addStaticGeometry(bottomGeo, chromeMat, x, y + 0.48, z, { rotY });
  for (const side of [-0.27, 0.27]) {
    const sGeo = new THREE.BoxGeometry(0.025, 0.38, 0.82);
    wb.addStaticGeometry(sGeo, chromeMat, lx(side, 0), y + 0.68, lz(side, 0), { rotY });
  }
  for (const end of [-0.41, 0.41]) {
    const eGeo = new THREE.BoxGeometry(0.54, 0.38, 0.025);
    wb.addStaticGeometry(eGeo, chromeMat, lx(0, end), y + 0.68, lz(0, end), { rotY });
  }
  // Red push handle
  const hGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8);
  hGeo.rotateZ(Math.PI * 0.5);
  wb.addStaticGeometry(hGeo, handleMat, lx(0, -0.46), y + 0.94, lz(0, -0.46), { rotY });

  // Bags & belongings stacked inside the cart
  const b1 = new THREE.DodecahedronGeometry(0.24, 1);
  b1.scale(1.0, 0.85, 1.15);
  wb.addStaticGeometry(b1, bagMatA, lx(-0.04, 0.08), y + 0.72, lz(-0.04, 0.08), { rotY });
  const b2 = new THREE.DodecahedronGeometry(0.2, 1);
  wb.addStaticGeometry(b2, bagMatB, lx(0.06, -0.16), y + 0.68, lz(0.06, -0.16), { rotY });

  const box: AABB = {
    minX: x - 0.44,
    maxX: x + 0.44,
    minY: y,
    maxY: y + 0.96,
    minZ: z - 0.48,
    maxZ: z + 0.48,
    tag: 'skidrow-cart',
  };
  wb.addCollider(box);
  wb.addVehicleCollider(box);
}

function createGrabbableTrashBag(
  scene: THREE.Scene,
  grabbables: GrabbableProp[] | undefined,
  id: string,
  x: number,
  y: number,
  z: number,
  hex: number,
  scale = 1.0
): void {
  const mat = getSolidMaterial(hex, 0.52, 0.08);
  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, y, z);
  const geo = new THREE.DodecahedronGeometry(0.22 * scale, 1);
  geo.scale(1.15, 0.78, 1.05);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.16 * scale;
  mesh.castShadow = true;
  group.add(mesh);
  scene.add(group);
  grabbables?.push({
    id,
    label: 'Müllsack',
    mesh: group,
    grabRadius: 0.32 * scale,
    centerOffsetY: 0.16 * scale,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    bounciness: 0.2,
    held: false,
    sleeping: true,
  });
}

function createGrabbableMilkCrate(
  scene: THREE.Scene,
  grabbables: GrabbableProp[] | undefined,
  id: string,
  x: number,
  y: number,
  z: number,
  hex: number
): void {
  const mat = getSolidMaterial(hex, 0.72, 0.02);
  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, y, z);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), mat);
  mesh.position.y = 0.17;
  mesh.castShadow = true;
  group.add(mesh);
  scene.add(group);
  grabbables?.push({
    id,
    label: 'Milchkiste',
    mesh: group,
    grabRadius: 0.32,
    centerOffsetY: 0.17,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    held: false,
    sleeping: true,
  });
}

function createGrabbableCardboardBox(
  scene: THREE.Scene,
  grabbables: GrabbableProp[] | undefined,
  id: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rotY: number
): void {
  const mat = getSolidMaterial(0x9a7b56, 0.9, 0.01);
  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.y = h * 0.5;
  mesh.castShadow = true;
  group.add(mesh);
  scene.add(group);
  grabbables?.push({
    id,
    label: 'Pappkarton',
    mesh: group,
    grabRadius: Math.max(w, h, d) * 0.65,
    centerOffsetY: h * 0.5,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    bounciness: 0.22,
    held: false,
    sleeping: true,
  });
}

function createGrabbableMetalCan(
  scene: THREE.Scene,
  grabbables: GrabbableProp[] | undefined,
  id: string,
  x: number,
  y: number,
  z: number
): void {
  const mat = getSolidMaterial(0x94a3b8, 0.45, 0.65);
  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, y, z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.78, 12), mat);
  body.position.y = 0.39;
  body.castShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 12), mat);
  lid.position.y = 0.8;
  group.add(body, lid);
  scene.add(group);
  grabbables?.push({
    id,
    label: 'Metall-Mülleimer',
    mesh: group,
    grabRadius: 0.42,
    centerOffsetY: 0.4,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    bounciness: 0.28,
    held: false,
    sleeping: true,
  });
}

// ============================================================================
// Main Encampment Builder
// ============================================================================

export function buildEncampmentBlock(
  ctx: EncampmentBlockContext,
  opts: EncampmentBlockOptions
): EncampmentBlockHandle {
  const baseY = opts.baseY ?? SIDEWALK_HEIGHT;
  const wb = new WorldBuilder(ctx, 'SkidRowEncampment');
  const wallX = opts.wallX;

  ctx.zoneVolumes?.push({
    minX: wallX - 0.3,
    maxX: wallX + 7.7,
    minZ: opts.minZ - 1.5,
    maxZ: opts.maxZ + 2.5,
    priority: 20,
    resolveName: () => 'Skid Row — Ocean Drive Süd',
  });

  // 1. Iconic green "Skid Row — CITY LIMIT" sign mounted on weathered steel posts near z = 93.4
  // (Leaves the ruined hotel's open ground-floor arches fully visible behind the tents)
  const signMat = createWallMaterial({
    map: getSkidRowSignTexture(),
    roughness: 0.82,
    metalness: 0.02,
  });
  const signPostMat = getSolidMaterial(0x3a3d42, 0.65, 0.55);
  const signX = wallX + 0.18;
  const signZ = 93.4;
  for (const pz of [signZ - 1.55, signZ + 1.55]) {
    const postGeo = new THREE.CylinderGeometry(0.045, 0.05, 3.3, 8);
    wb.addStaticGeometry(postGeo, signPostMat, signX - 0.04, baseY + 1.65, pz);
  }
  const signGeo = new THREE.BoxGeometry(0.06, 2.15, 4.3);
  wb.addStaticGeometry(signGeo, signMat, signX, baseY + 2.25, signZ, {
    castShadow: true,
    receiveShadow: true,
  });

  // 3. Weathered sidewalk grime decals (+0.02m above sidewalk, zero Z-fighting)
  for (let i = 0; i < 6; i++) {
    const gz = opts.minZ + 2.8 + i * 5.2;
    const grimeMat = new THREE.MeshStandardMaterial({
      map: getSidewalkGrimeTexture(501 + i),
      transparent: true,
      roughness: 0.94,
      metalness: 0.0,
      depthWrite: false,
    });
    wb.addFloorDecal(3.8, 3.6, wallX + 3.2, baseY, gz, grimeMat);
  }

  // 4. Full-length row of 9 varied tents along the wall (z = 66.2 .. 97.4)
  // Leaves a clear walkable sidewalk corridor along x ∈ [103.4, 106.0]
  addDomeTent(wb, {
    x: wallX + 1.55,
    y: baseY,
    z: 66.8,
    depthX: 2.35,
    widthZ: 2.55,
    height: 1.48,
    rotY: 0.08,
    primaryHex: '#5b8fb9', // Light blue dome (photo #2)
    accentHex: '#1e3a5f',
    seed: 101,
  });

  addDomeTent(wb, {
    x: wallX + 1.5,
    y: baseY,
    z: 70.1,
    depthX: 2.25,
    widthZ: 2.35,
    height: 1.38,
    rotY: -0.06,
    primaryHex: '#525e47', // Olive green dome (photo #2)
    accentHex: '#2f3628',
    seed: 102,
  });

  addAFrameTent(wb, {
    x: wallX + 1.45,
    y: baseY,
    z: 73.2,
    depthX: 2.3,
    widthZ: 2.15,
    height: 1.42,
    rotY: 0.04,
    primaryHex: '#4c356e', // Deep purple tent (photo #1)
    accentHex: '#1f1929',
    seed: 103,
  });

  addTarpShelter(wb, {
    wallX: wallX + 0.08,
    y: baseY,
    z: 76.6,
    depthX: 2.6,
    widthZ: 3.1,
    wallAttachY: 1.95,
    frontPoleH: 1.18,
    tarpHex: '#1d4ed8', // Bright blue poly tarp (photo #2)
    seed: 104,
  });

  addDomeTent(wb, {
    x: wallX + 1.6,
    y: baseY,
    z: 80.3,
    depthX: 2.55,
    widthZ: 2.75,
    height: 1.56,
    rotY: -0.05,
    primaryHex: '#c93b3b', // Red & grey dome with spray mark (photo #2)
    accentHex: '#6b7280',
    hasSprayMark: true,
    seed: 105,
  });

  // Open gathering pocket around z = 83.2..85.8 for the burn barrel & residents

  addDomeTent(wb, {
    x: wallX + 1.55,
    y: baseY,
    z: 87.2,
    depthX: 2.45,
    widthZ: 2.6,
    height: 1.48,
    rotY: 0.07,
    primaryHex: '#1e3a6e', // Deep navy blue dome (photo #1)
    accentHex: '#d97706',
    zipperHex: 0xf97316,
    seed: 106,
  });

  const playerTent = buildPlayerTent(wb, {
    x: wallX + 1.48,
    y: baseY,
    z: 90.4,
    fabricTex: getTentFabricTexture('#8c9299', '#c2410c', 107),
    scene: ctx.scene,
    grabbables: ctx.grabbables,
  });

  addDomeTent(wb, {
    x: wallX + 1.52,
    y: baseY,
    z: 93.7,
    depthX: 2.25,
    widthZ: 2.35,
    height: 1.38,
    rotY: 0.09,
    primaryHex: '#1e3a8a', // Blue/white tent with yellow zipper + draped blanket under Skid Row sign (photo #2)
    accentHex: '#e2e8f0',
    zipperHex: 0xfacc15,
    hasBlanket: true,
    seed: 108,
  });

  addTarpShelter(wb, {
    wallX: wallX + 0.08,
    y: baseY,
    z: 97.0,
    depthX: 2.35,
    widthZ: 2.7,
    wallAttachY: 1.75,
    frontPoleH: 1.05,
    tarpHex: '#23262d', // Black plastic tarp shelter (photo #1)
    seed: 109,
  });

  // 5. Street Props: Traffic Cones, Buckets, Shopping Carts, Trash Bags, Metal Can, Crates, Boxes
  const conePositions: Array<[number, number]> = [
    [wallX + 3.25, 69.2],
    [wallX + 3.35, 75.0],
    [wallX + 3.35, 78.6],
    [wallX + 3.4, 81.9],
    [wallX + 3.2, 88.8],
    [wallX + 3.3, 92.3],
  ];
  conePositions.forEach(([cx, cz], idx) => {
    createGrabbableTrafficCone(ctx.scene, ctx.grabbables, `skidrow-cone-${idx + 1}`, cx, baseY, cz);
  });

  createGrabbableBucket(ctx.scene, ctx.grabbables, 'skidrow-bucket-1', wallX + 3.15, baseY, 76.2, 0xea580c);
  createGrabbableBucket(ctx.scene, ctx.grabbables, 'skidrow-bucket-2', wallX + 3.25, baseY, 77.1, 0xe5e7eb);
  createGrabbableBucket(ctx.scene, ctx.grabbables, 'skidrow-bucket-3', wallX + 2.95, baseY, 91.6, 0xea580c);

  createGrabbableMetalCan(ctx.scene, ctx.grabbables, 'skidrow-trashcan-1', wallX + 3.05, baseY, 81.1);

  addShoppingCart(wb, wallX + 3.25, baseY, 72.1, 0.35);
  addShoppingCart(wb, wallX + 3.15, baseY, 95.3, -0.42);

  // Trash bags (black & red — all grabbable & throwable in VR)
  createGrabbableTrashBag(ctx.scene, ctx.grabbables, 'skidrow-bag-1', wallX + 2.95, baseY, 68.5, 0x18181b, 1.0);
  createGrabbableTrashBag(ctx.scene, ctx.grabbables, 'skidrow-bag-2', wallX + 3.0, baseY, 86.2, 0xb91c1c, 0.95);
  createGrabbableTrashBag(ctx.scene, ctx.grabbables, 'skidrow-bag-3', wallX + 2.85, baseY, 88.9, 0x18181b, 1.1);
  createGrabbableTrashBag(ctx.scene, ctx.grabbables, 'skidrow-bag-4', wallX + 2.95, baseY, 92.7, 0xdc2626, 0.85);
  createGrabbableTrashBag(ctx.scene, ctx.grabbables, 'skidrow-bag-5', wallX + 2.85, baseY, 96.1, 0x18181b, 1.0);

  // Cardboard boxes & milk crates (grabbable in VR)
  createGrabbableCardboardBox(ctx.scene, ctx.grabbables, 'skidrow-box-1', wallX + 2.9, baseY, 65.4, 0.56, 0.42, 0.44, 0.22);
  createGrabbableCardboardBox(ctx.scene, ctx.grabbables, 'skidrow-box-2', wallX + 2.8, baseY, 74.6, 0.52, 0.36, 0.48, -0.3);
  createGrabbableCardboardBox(ctx.scene, ctx.grabbables, 'skidrow-box-3', wallX + 2.75, baseY, 85.7, 0.48, 0.38, 0.42, 0.15);

  createGrabbableMilkCrate(ctx.scene, ctx.grabbables, 'skidrow-crate-1', wallX + 2.9, baseY, 83.4, 0x1e40af);
  createGrabbableMilkCrate(ctx.scene, ctx.grabbables, 'skidrow-crate-2', wallX + 3.1, baseY, 93.6, 0x991b1b);

  // Player's Starter Home Tent markers at z = 90.4 (grabbable rolled mat + backpack + cardboard sign)
  const matRollGroup = new THREE.Group();
  matRollGroup.position.set(wallX + 2.72, baseY, 90.05);
  const matRollMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.68, 8).rotateX(Math.PI * 0.5),
    getSolidMaterial(0x1e3a5f, 0.85, 0.02)
  );
  matRollMesh.position.y = 0.11;
  matRollMesh.castShadow = true;
  matRollGroup.add(matRollMesh);
  ctx.scene.add(matRollGroup);
  ctx.grabbables?.push({
    id: 'skidrow-sleeping-mat',
    label: 'Isomatte',
    mesh: matRollGroup,
    grabRadius: 0.36,
    centerOffsetY: 0.11,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    held: false,
    sleeping: true,
  });

  const backpackGroup = new THREE.Group();
  backpackGroup.position.set(wallX + 2.75, baseY, 90.85);
  const backpackMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.42, 0.24),
    getSolidMaterial(0x57534e, 0.86, 0.02)
  );
  backpackMesh.position.y = 0.21;
  backpackMesh.castShadow = true;
  backpackGroup.add(backpackMesh);
  ctx.scene.add(backpackGroup);
  ctx.grabbables?.push({
    id: 'skidrow-backpack',
    label: 'Rucksack',
    mesh: backpackGroup,
    grabRadius: 0.32,
    centerOffsetY: 0.21,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    held: false,
    sleeping: true,
  });
  const [signC, signCtx] = createCanvas(256, 128);
  signCtx.fillStyle = '#a3825c';
  signCtx.fillRect(0, 0, 256, 128);
  signCtx.strokeStyle = '#6b5134';
  signCtx.lineWidth = 6;
  signCtx.strokeRect(6, 6, 244, 116);
  signCtx.fillStyle = '#18181b';
  signCtx.font = '900 38px Arial, sans-serif';
  signCtx.textAlign = 'center';
  signCtx.textBaseline = 'middle';
  signCtx.fillText('MEIN ZELT', 128, 48);
  signCtx.font = '700 22px Arial, sans-serif';
  signCtx.fillText('SAFE ZONE', 128, 92);
  const homeSignMat = createWallMaterial({ map: makeCanvasTexture(signC), roughness: 0.92 });
  wb.addStaticGeometry(
    new THREE.BoxGeometry(0.03, 0.36, 0.68),
    homeSignMat,
    wallX + 2.82,
    baseY + 0.24,
    90.45,
    { rotZ: 0.24 }
  );

  // 6. Burn Barrel (Wärmetonne) at z = 84.5 — zero Three.js lights, thin emissive flames for subtle bloom
  const barrelX = wallX + 2.85;
  const barrelZ = 84.5;
  const drumMat = getSolidMaterial(0x3a2e28, 0.86, 0.45);
  const drumGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.92, 14);
  wb.addStaticGeometry(drumGeo, drumMat, barrelX, baseY + 0.46, barrelZ);
  const barrelBox: AABB = {
    minX: barrelX - 0.34,
    maxX: barrelX + 0.34,
    minY: baseY,
    maxY: baseY + 0.95,
    minZ: barrelZ - 0.34,
    maxZ: barrelZ + 0.34,
    tag: 'skidrow-burn-barrel',
  };
  wb.addCollider(barrelBox);
  wb.addVehicleCollider(barrelBox);

  // Animated fire core + flickering flame strips (kept small & thin so bloom stays crisp)
  const fireGroup = new THREE.Group();
  fireGroup.position.set(barrelX, baseY + 0.9, barrelZ);
  wb.group.add(fireGroup);

  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff4d12,
    emissiveIntensity: 1.45,
    roughness: 0.6,
  });
  const emberBed = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 10), emberMat);
  fireGroup.add(emberBed);

  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffa928,
    emissive: 0xff7b1c,
    emissiveIntensity: 1.7,
    roughness: 0.35,
  });
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.34, 5), flameMat);
    const ang = (i / 4) * Math.PI * 2;
    f.position.set(Math.cos(ang) * 0.08, 0.16, Math.sin(ang) * 0.08);
    fireGroup.add(f);
    flames.push(f);
  }

  // Flush all batched static tent, graffiti & prop geometry into minimal draw-calls
  wb.flush();

  // 7. Animated Resident NPCs (standing, warming by barrel, and seated on milk crates)
  const npcs: EncampmentNpc[] = [];

  const spawnNpc = (spec: {
    id: string;
    x: number;
    z: number;
    yaw: number;
    mode: 'standing' | 'seated' | 'warming';
    shirtHex: number;
    pantsHex: number;
    skinHex: number;
    hairHex: number;
    capHex?: number;
    hasBeard?: boolean;
    phase: number;
  }): EncampmentNpc => {
    const rig = buildCharacterRig({
      shirtHex: spec.shirtHex,
      pantsHex: spec.pantsHex,
      skinHex: spec.skinHex,
      hairHex: spec.hairHex,
      capHex: spec.capHex,
      hasBeard: spec.hasBeard,
      counterArmPose: spec.mode === 'warming',
      bodyBuild: spec.id === 'marcus' || spec.id === 'sam' ? 'heavy' : 'average',
      bodyType: spec.id === 'elena' ? 'female' : 'male',
      hairStyle: spec.id === 'elena' ? 'long' : 'short',
    });

    if (spec.mode === 'seated') {
      // Pose seated cleanly on the 0.34m milk crate
      rig.root.position.set(spec.x, baseY - 0.38, spec.z);
      rig.leftLeg.rotation.x = -1.42;
      rig.rightLeg.rotation.x = -1.36;
      rig.leftShin.rotation.x = 1.42;
      rig.rightShin.rotation.x = 1.36;
      rig.leftLeg.position.z = 0.08;
      rig.rightLeg.position.z = 0.08;
    } else {
      rig.root.position.set(spec.x, baseY, spec.z);
    }
    rig.root.rotation.y = spec.yaw;
    wb.group.add(rig.root);
    const ragdoll = createRagdollNpc(rig);
    ctx.ragdollNpcs?.push(ragdoll);

    const npc: EncampmentNpc = {
      id: spec.id,
      rig,
      ragdoll,
      mode: spec.mode,
      phase: spec.phase,
      thankUntil: 0,
    };
    npcs.push(npc);
    return npc;
  };

  // Resident 1: Marcus — seated on red milk crate under the Skid Row sign (z = 93.6)
  const npcMarcus = spawnNpc({
    id: 'marcus',
    x: wallX + 3.15,
    z: 93.6,
    yaw: Math.PI * 0.45,
    mode: 'seated',
    shirtHex: 0x4b5563,
    pantsHex: 0x1f2937,
    skinHex: 0x8d5524,
    hairHex: 0x1c1917,
    capHex: 0x374151,
    hasBeard: true,
    phase: 0.4,
  });

  // Resident 2: Elena — standing near the burn barrel warming her hands (z = 84.5)
  const npcElena = spawnNpc({
    id: 'elena',
    x: wallX + 2.95,
    z: 85.45,
    yaw: Math.PI,
    mode: 'warming',
    shirtHex: 0x7f1d1d,
    pantsHex: 0x292524,
    skinHex: 0xd9a07c,
    hairHex: 0x2c1b12,
    phase: 1.9,
  });

  // Resident 3: Seated resident warming next to the burn barrel on blue crate (z = 83.4)
  spawnNpc({
    id: 'sam',
    x: wallX + 2.9,
    z: 83.4,
    yaw: 0.15,
    mode: 'seated',
    shirtHex: 0x3f4f3c,
    pantsHex: 0x334155,
    skinHex: 0xc68642,
    hairHex: 0x44403c,
    hasBeard: true,
    phase: 3.1,
  });

  // Resident 4: Ray — standing by the shopping cart near the north tents (z = 72.5)
  const npcRay = spawnNpc({
    id: 'ray',
    x: wallX + 3.35,
    z: 73.1,
    yaw: Math.PI * 0.55,
    mode: 'standing',
    shirtHex: 0x3b4d63,
    pantsHex: 0x1e293b,
    skinHex: 0xe0ac69,
    hairHex: 0x57534e,
    capHex: 0x78350f,
    phase: 4.5,
  });

  // 8. Donation Interactables ([F] $10 spenden)
  let currentElapsed = 0;

  const registerDonationPoint = (
    npc: EncampmentNpc,
    recipientName: string,
    x: number,
    z: number,
    amount = 10
  ): void => {
    ctx.interactables.push({
      id: `donate-${npc.id}`,
      label: `[F] $${amount} spenden — ${recipientName}`,
      position: new THREE.Vector3(x, baseY + 1.0, z),
      radius: 3.0,
      onInteract: () => {
        npc.thankUntil = currentElapsed + 2.4;
        ctx.shopHooks?.onDonate?.(npc.id, amount, recipientName);
      },
    });
  };

  // Starter Safe Zone inside the player's own tent at z = 90.4
  ctx.interactables.push({
    id: 'skidrow-tent-save',
    label: '[F] Mein Zelt — Ausruhen & Speichern (Safe Zone)',
    position: new THREE.Vector3(wallX + 2.9, baseY + 0.9, 90.4),
    radius: 2.6,
    onInteract: () => {
      if (ctx.safeSpaceHooks?.onRestInTent) {
        ctx.safeSpaceHooks.onRestInTent();
      } else {
        ctx.safeSpaceHooks?.onSaveGame();
      }
    },
  });

  registerDonationPoint(npcMarcus, 'Marcus', wallX + 3.35, 93.6, 10);
  registerDonationPoint(npcElena, 'Elena', wallX + 3.2, 85.3, 10);
  registerDonationPoint(npcRay, 'Ray', wallX + 3.45, 73.1, 10);

  return {
    playerTent,
      update(elapsed: number, dt = 0.016, playerPos ?: THREE.Vector3): void {
        currentElapsed = elapsed;
        playerTent.update(elapsed, dt);

        if(playerPos) {
          const dx = playerPos.x - (wallX + 3.0);
          const dz = playerPos.z - (opts.minZ + opts.maxZ) * 0.5;
          if (dx * dx + dz * dz > 90 * 90) {
            return;
          }
        }

      // Subtle burn barrel flame flicker
      for(let i = 0; i <flames.length; i++) {
        const f = flames[i];
        const flicker = 0.78 + Math.sin(elapsed * 9.5 + i * 2.1) * 0.28 + Math.cos(elapsed * 14.0 + i) * 0.12;
        f.scale.set(0.9 + flicker * 0.14, flicker, 0.9 + flicker * 0.14);
        f.position.y = 0.12 + flicker * 0.08;
      }
      emberMat.emissiveIntensity = 1.35 + Math.sin(elapsed * 6.5) * 0.18;

      // Calm NPC idle & gratitude animations (throttled by central NPC LOD)
      for (const npc of npcs) {
        if (npc.ragdoll?.ragdollActive) continue;
        const isThanking = elapsed < npc.thankUntil;
        if (!isThanking && !npc.rig.shouldAnimateJoints) continue;
        const t = elapsed + npc.phase;

        if (isThanking) {
          // Grateful nod & wave when receiving a donation
          npc.rig.head.rotation.x = Math.sin(elapsed * 8.0) * 0.24;
          npc.rig.head.rotation.y = 0;
          npc.rig.rightArm.rotation.x = -1.25 + Math.sin(elapsed * 10.0) * 0.25;
          npc.rig.leftArm.rotation.x = Math.sin(t * 1.2) * 0.06;
        } else if (npc.mode === 'warming') {
          npc.rig.head.rotation.y = Math.sin(t * 0.7) * 0.18;
          npc.rig.head.rotation.x = 0.08 + Math.sin(t * 1.1) * 0.04;
          npc.rig.leftArm.rotation.x = -0.35 + Math.sin(t * 3.4) * 0.06;
          npc.rig.rightArm.rotation.x = -0.35 - Math.sin(t * 3.4) * 0.06;
        } else if (npc.mode === 'seated') {
          npc.rig.head.rotation.y = Math.sin(t * 0.65) * 0.28;
          npc.rig.head.rotation.x = Math.sin(t * 1.0) * 0.06;
          npc.rig.torso.position.y = 0.9 + Math.sin(t * 1.7) * 0.01;
          npc.rig.leftArm.rotation.x = -0.25 + Math.sin(t * 1.1) * 0.04;
          npc.rig.rightArm.rotation.x = -0.22 - Math.sin(t * 1.1) * 0.04;
        } else {
          npc.rig.head.rotation.y = Math.sin(t * 0.8) * 0.24;
          npc.rig.head.rotation.x = Math.sin(t * 1.2) * 0.05;
          npc.rig.torso.position.y = 0.9 + Math.sin(t * 2.0) * 0.012;
          npc.rig.leftArm.rotation.x = Math.sin(t * 1.3) * 0.07;
          npc.rig.rightArm.rotation.x = -Math.sin(t * 1.3 + 0.6) * 0.09;
        }
      }
    },
  };
}
