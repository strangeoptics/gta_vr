import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { SafeSpaceHooks, WorldInteractable } from '../types';
import { buildWeaponMesh, type WeaponId } from '../player/PlayerLoadout';
import { NewsTvController } from './NewsTvController';

export interface SafeSpaceRoomDeps {
  root: THREE.Group;
  hotelCenterX: number;
  hotelBaseY: number;
  hotelCenterZ: number;
  floorY: number;
  ceilingY: number;
  woodMat: THREE.MeshStandardMaterial;
  goldTrimMat: THREE.MeshStandardMaterial;
  darkBronzeMat: THREE.MeshStandardMaterial;
  warmBulbMat: THREE.MeshStandardMaterial;
  beddingMat: THREE.MeshStandardMaterial;
  coralAccentMat: THREE.MeshStandardMaterial;
  mintAccentMat: THREE.MeshStandardMaterial;
  interactables: WorldInteractable[];
  safeSpaceHooks?: SafeSpaceHooks;
  addLocalMesh: (
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    lx: number,
    ly: number,
    lz: number,
    castShadow?: boolean,
    registerWorldMesh?: boolean
  ) => THREE.Mesh;
  addLobbyBox: (
    w: number,
    h: number,
    d: number,
    lx: number,
    ly: number,
    lz: number,
    mat: THREE.Material | THREE.Material[],
    solid?: boolean,
    castShadow?: boolean,
    registerWorldMesh?: boolean,
    tag?: string
  ) => THREE.Mesh;
}

export interface SafeSpaceCameraPreset {
  cameraPos: THREE.Vector3;
  cameraLookAt: THREE.Vector3;
  playerPos?: THREE.Vector3;
  playerYaw?: number;
}

export interface SafeSpaceHandle {
  readonly tv: NewsTvController;
  readonly wardrobePreset: SafeSpaceCameraPreset;
  readonly weaponsPreset: SafeSpaceCameraPreset;
  readonly tvPreset: SafeSpaceCameraPreset;
  setMirrorRenderHooks(onBefore: () => void, onAfter: () => void): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

function createSafeSpaceSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');

  ctx.fillStyle = '#18102b';
  ctx.fillRect(0, 0, 512, 144);

  ctx.strokeStyle = '#ff3e9d';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.strokeStyle = '#2cf6ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 108);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff72b8';
  ctx.font = '900 38px "Segoe UI", sans-serif';
  ctx.fillText('SAFE SPACE · 301', 256, 56);

  ctx.fillStyle = '#7bf5ff';
  ctx.font = '700 18px "Segoe UI", sans-serif';
  ctx.fillText('PALM CITY \'86 · PRIVAT-SUITE', 256, 100);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the player's interactive Safe Space inside Hotel Hedera Room 301 (3rd Floor East-North):
 * - Open Art Deco Wardrobe with hanging 80s clothes
 * - Full-length real-time WebGL Reflector Mirror (active only while inside Room 301)
 * - Illuminated Weapons Cabinet displaying 5 procedural 3D weapons on racks
 * - Large Retro 80s CRT TV running the live GTA-style "PCN 86 — PALM CITY NEWS" broadcast
 * - King-size Art Deco Save Bed & Ocean-View Lounge Sofa
 */
export function buildSafeSpaceRoom301(d: SafeSpaceRoomDeps): SafeSpaceHandle {
  const { floorY, ceilingY, hotelCenterX: cx, hotelBaseY: baseY, hotelCenterZ: cz } = d;
  const toWorld = (lx: number, ly: number, lz: number): THREE.Vector3 =>
    new THREE.Vector3(cx + lx, baseY + ly, cz + lz);

  // Materials
  const rugMat = new THREE.MeshStandardMaterial({
    color: 0x1e5c5a,
    emissive: 0x0b2423,
    emissiveIntensity: 0.2,
    roughness: 0.92,
  });
  const rugBorderMat = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    emissive: 0x33240d,
    emissiveIntensity: 0.18,
    roughness: 0.85,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x4c2c1b,
    emissive: 0x170c06,
    emissiveIntensity: 0.16,
    roughness: 0.65,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    emissive: 0x0c0e12,
    emissiveIntensity: 0.16,
    roughness: 0.42,
    metalness: 0.72,
  });
  const velvetRedMat = new THREE.MeshStandardMaterial({
    color: 0x5c1824,
    emissive: 0x24080d,
    emissiveIntensity: 0.22,
    roughness: 0.92,
  });
  const vanityGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: 0xffd58a,
    emissiveIntensity: 1.4, // Thin accent vanity tubes
    roughness: 0.2,
  });
  const cabinetGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe8c2,
    emissive: 0xffb85c,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc8d2dc,
    roughness: 0.22,
    metalness: 0.88,
  });
  const powerLedMat = new THREE.MeshStandardMaterial({
    color: 0xff3050,
    emissive: 0xff2040,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // 1. Center Art Deco Area Rug (stepped >= 2cm offsets, receiveShadow=false -> zero Z-fighting)
  const rugBorder = d.addLocalMesh(
    new THREE.BoxGeometry(7.2, 0.016, 5.4),
    rugBorderMat,
    9.8,
    floorY + 0.022,
    -6.4,
    false
  );
  rugBorder.receiveShadow = false;
  const rugInner = d.addLocalMesh(
    new THREE.BoxGeometry(6.6, 0.02, 4.8),
    rugMat,
    9.8,
    floorY + 0.046,
    -6.4,
    false
  );
  rugInner.receiveShadow = false;

  // 2. Art Deco "SAFE SPACE · 301" Wall Plaque above the bed area
  const signTex = createSafeSpaceSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  d.addLocalMesh(new THREE.BoxGeometry(2.1, 0.62, 0.08), signMat, 7.4, floorY + 2.55, -0.24, false);

  // 3. KLEIDERSCHRANK (Open Art Deco Wardrobe along North Wall, lx = 6.2, lz = -11.95)
  const wX = 6.2;
  const wZ = -11.95;
  // Back, sides, top, bottom
  d.addLobbyBox(2.1, 2.55, 0.82, wX, floorY + 1.275, wZ, walnutMat, true, true, false, 'r301-wardrobe');
  // Recessed dark interior facade (offset forward so it reads as an open closet)
  d.addLocalMesh(new THREE.BoxGeometry(1.88, 2.26, 0.06), d.darkBronzeMat, wX, floorY + 1.28, wZ + 0.42, false);
  // Brass trim crown & base
  d.addLocalMesh(new THREE.BoxGeometry(2.22, 0.12, 0.92), d.goldTrimMat, wX, floorY + 2.58, wZ, false);
  // Open angled wardrobe doors on left & right
  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.24, 0.85), walnutMat);
  leftDoor.position.set(wX - 1.12, floorY + 1.28, wZ + 0.72);
  leftDoor.rotation.y = -0.36;
  d.root.add(leftDoor);
  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.24, 0.85), walnutMat);
  rightDoor.position.set(wX + 1.12, floorY + 1.28, wZ + 0.72);
  rightDoor.rotation.y = 0.36;
  d.root.add(rightDoor);

  // Brass hanging rod + colorful 1980s blazers & shirts hanging visibly inside!
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.82, 8), d.goldTrimMat);
  rod.rotation.z = Math.PI * 0.5;
  rod.position.set(wX, floorY + 2.1, wZ + 0.48);
  d.root.add(rod);

  const hangerColors = [0xf4eee8, 0xf47ca4, 0xff6f4c, 0x28b8b0, 0x1a1a24, 0xe6d5b2];
  hangerColors.forEach((hex, idx) => {
    const gx = wX - 0.72 + idx * 0.28;
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72 });
    const garment = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.28), mat);
    garment.position.set(gx, floorY + 1.58, wZ + 0.52);
    d.root.add(garment);
  });

  // 4. GROSSE ART-DECO-SPIEGEL (Full-Length Real-Time WebGL Mirror beside Wardrobe, lx = 9.4, lz = -12.30)
  const mX = 9.4;
  const mY = floorY + 1.38;
  const mZ = -12.30;
  const mirrorW = 2.1;
  const mirrorH = 2.55;

  const reflector = new Reflector(new THREE.PlaneGeometry(mirrorW, mirrorH), {
    clipBias: 0.004,
    textureWidth: 512,
    textureHeight: 512,
    color: 0xd6dce6,
  });
  reflector.position.set(mX, mY, mZ + 0.04);
  // Visible ONLY when player is inside Room 301 -> zero FPS cost elsewhere in the city!
  reflector.visible = false;
  d.root.add(reflector);

  // Subtle mirror backing plate (seen from afar when reflector is off)
  const mirrorBackMat = new THREE.MeshStandardMaterial({
    color: 0x8ea8b8,
    roughness: 0.14,
    metalness: 0.85,
  });
  d.addLocalMesh(new THREE.BoxGeometry(mirrorW, mirrorH, 0.04), mirrorBackMat, mX, mY, mZ, false);

  // Stepped Gold Art Deco Mirror Frame (4 non-overlapping bars)
  const frameT = 0.12;
  d.addLocalMesh(new THREE.BoxGeometry(mirrorW + frameT * 2, frameT, 0.12), d.goldTrimMat, mX, mY + mirrorH * 0.5 + frameT * 0.5, mZ + 0.02, false);
  d.addLocalMesh(new THREE.BoxGeometry(mirrorW + frameT * 2, frameT, 0.12), d.goldTrimMat, mX, mY - mirrorH * 0.5 - frameT * 0.5, mZ + 0.02, false);
  d.addLocalMesh(new THREE.BoxGeometry(frameT, mirrorH, 0.12), d.goldTrimMat, mX - mirrorW * 0.5 - frameT * 0.5, mY, mZ + 0.02, false);
  d.addLocalMesh(new THREE.BoxGeometry(frameT, mirrorH, 0.12), d.goldTrimMat, mX + mirrorW * 0.5 + frameT * 0.5, mY, mZ + 0.02, false);

  // Warm vertical vanity accent strips flanking the mirror
  d.addLocalMesh(new THREE.BoxGeometry(0.05, mirrorH - 0.2, 0.05), vanityGlowMat, mX - mirrorW * 0.5 - 0.18, mY, mZ + 0.04, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.05, mirrorH - 0.2, 0.05), vanityGlowMat, mX + mirrorW * 0.5 + 0.18, mY, mZ + 0.04, false);

  // Small plush ottoman bench near the wardrobe
  d.addLobbyBox(1.3, 0.44, 0.55, 11.4, floorY + 0.22, -11.6, d.coralAccentMat, true, false, false, 'r301-bench');

  // 5. WAFFENSCHRANK (Illuminated Gun Locker along West Wall, lx = 3.22, lz = -2.65, facing +X)
  const gX = 3.18;
  const gZ = -2.65;
  // Steel cabinet outer shell
  d.addLobbyBox(0.74, 2.38, 2.25, gX, floorY + 1.19, gZ, gunmetalMat, true, true, false, 'r301-gun-cabinet');
  // Crimson velvet interior backplate
  d.addLocalMesh(new THREE.BoxGeometry(0.06, 2.1, 2.02), velvetRedMat, gX + 0.36, floorY + 1.22, gZ, false);
  // Gold Art Deco top cornice & interior light strip
  d.addLocalMesh(new THREE.BoxGeometry(0.84, 0.1, 2.35), d.goldTrimMat, gX, floorY + 2.42, gZ, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.06, 0.05, 1.94), cabinetGlowMat, gX + 0.37, floorY + 2.24, gZ, false);

  // Open armored side doors swung outward into the room
  const gunDoorN = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.18, 0.07), gunmetalMat);
  gunDoorN.position.set(gX + 0.68, floorY + 1.18, gZ - 1.22);
  gunDoorN.rotation.y = 0.35;
  d.root.add(gunDoorN);
  const gunDoorS = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.18, 0.07), gunmetalMat);
  gunDoorS.position.set(gX + 0.68, floorY + 1.18, gZ + 1.22);
  gunDoorS.rotation.y = -0.35;
  d.root.add(gunDoorS);

  // Mount 5 actual 3D procedural weapons neatly on brass racks inside the cabinet!
  const rackWeapons: Array<{ id: WeaponId; y: number; z: number; rotX?: number }> = [
    { id: 'rifle', y: floorY + 1.92, z: gZ - 0.15 },
    { id: 'shotgun', y: floorY + 1.54, z: gZ - 0.15 },
    { id: 'smg', y: floorY + 1.16, z: gZ - 0.45 },
    { id: 'pistol', y: floorY + 1.16, z: gZ + 0.42 },
    { id: 'bat', y: floorY + 0.80, z: gZ - 0.1, rotX: Math.PI * 0.5 },
  ];
  for (const rw of rackWeapons) {
    // Small brass rack pegs
    d.addLocalMesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), d.goldTrimMat, gX + 0.42, rw.y - 0.05, rw.z - 0.22, false);
    d.addLocalMesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), d.goldTrimMat, gX + 0.42, rw.y - 0.05, rw.z + 0.22, false);

    const mesh = buildWeaponMesh(rw.id);
    mesh.position.set(gX + 0.44, rw.y, rw.z);
    if (rw.rotX !== undefined) {
      mesh.rotation.x = rw.rotX;
    }
    d.root.add(mesh);
  }

  // Olive ammo crates on the lower shelf
  const ammoMat = new THREE.MeshStandardMaterial({ color: 0x3f4c36, roughness: 0.78 });
  d.addLocalMesh(new THREE.BoxGeometry(0.28, 0.22, 0.48), ammoMat, gX + 0.44, floorY + 0.32, gZ - 0.46, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.28, 0.22, 0.48), ammoMat, gX + 0.44, floorY + 0.32, gZ + 0.32, false);

  // 6. SAFE SPACE BETT & SPEICHERPUNKT (King-Size Art Deco Bed, lx = 7.4, lz = -1.65)
  const bedX = 7.4;
  const bedZ = -1.65;
  d.addLobbyBox(2.25, 0.58, 2.35, bedX, floorY + 0.29, bedZ, d.beddingMat, true, true, false, 'r301-bed');
  // Headboard against south dividing wall
  d.addLocalMesh(new THREE.BoxGeometry(2.55, 1.48, 0.22), d.mintAccentMat, bedX, floorY + 0.82, bedZ + 1.24, false);
  d.addLocalMesh(new THREE.BoxGeometry(2.62, 0.08, 0.26), d.goldTrimMat, bedX, floorY + 1.56, bedZ + 1.24, false);
  // Coral Art Deco throw blanket & pillows
  d.addLocalMesh(new THREE.BoxGeometry(2.28, 0.07, 0.82), d.coralAccentMat, bedX, floorY + 0.61, bedZ - 0.65, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.76, 0.18, 0.42), d.coralAccentMat, bedX - 0.52, floorY + 0.68, bedZ + 0.82, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.76, 0.18, 0.42), d.coralAccentMat, bedX + 0.52, floorY + 0.68, bedZ + 0.82, false);

  // Twin nightstands + glowing Art Deco bedside lamps
  for (const sx of [-1.62, 1.62]) {
    d.addLobbyBox(0.68, 0.62, 0.68, bedX + sx, floorY + 0.31, bedZ + 0.84, d.woodMat, true, false, false, 'r301-ns');
    d.addLocalMesh(new THREE.CylinderGeometry(0.06, 0.11, 0.3, 8), d.goldTrimMat, bedX + sx, floorY + 0.78, bedZ + 0.84, false);
    d.addLocalMesh(new THREE.SphereGeometry(0.15, 8, 8), d.warmBulbMat, bedX + sx, floorY + 1.0, bedZ + 0.84, false);
  }

  // 7. GTA-STYLE NACHRICHTEN-FERNSEHER & LOUNGE (East Ocean-View Half!)
  const tvX = 13.4;
  const tvZ = -0.85;
  const tv = new NewsTvController();

  // Walnut & Gold Art Deco TV Credenza
  d.addLobbyBox(2.4, 0.68, 0.86, tvX, floorY + 0.34, tvZ, walnutMat, true, true, false, 'r301-tv-stand');
  d.addLocalMesh(new THREE.BoxGeometry(2.44, 0.05, 0.9), d.goldTrimMat, tvX, floorY + 0.7, tvZ, false);

  // Big 1986 Retro CRT Television Cabinet
  const tvBodyY = floorY + 1.24;
  d.addLocalMesh(new THREE.BoxGeometry(1.52, 1.06, 0.66), d.darkBronzeMat, tvX, tvBodyY, tvZ, true);
  // Right bezel control strip (knobs + speaker grille + red power LED)
  d.addLocalMesh(new THREE.BoxGeometry(0.24, 0.86, 0.04), gunmetalMat, tvX - 0.58, tvBodyY, tvZ - 0.34, false);
  d.addLocalMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 10), chromeMat, tvX - 0.58, tvBodyY + 0.24, tvZ - 0.36, false);
  d.addLocalMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 10), chromeMat, tvX - 0.58, tvBodyY + 0.11, tvZ - 0.36, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.045, 0.025, 0.03), powerLedMat, tvX - 0.58, tvBodyY - 0.32, tvZ - 0.36, false);

  // Live Animated PCN 86 CRT Screen facing -Z (toward the lounge sofa & room center)
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: tv.texture,
    emissive: 0xffffff,
    emissiveMap: tv.texture,
    emissiveIntensity: 0.92,
    roughness: 0.22,
    metalness: 0.08,
  });
  const tvScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.84), tvScreenMat);
  tvScreenMesh.position.set(tvX + 0.1, tvBodyY, tvZ - 0.345);
  tvScreenMesh.rotation.y = Math.PI;
  d.root.add(tvScreenMesh);

  // Retro Chrome Rabbit-Ear V-Antenna on top of the TV
  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.05, 10), gunmetalMat);
  antBase.position.set(tvX, tvBodyY + 0.555, tvZ);
  d.root.add(antBase);
  for (const dir of [-1, 1]) {
    const rodAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.62, 6), chromeMat);
    rodAnt.position.set(tvX + dir * 0.2, tvBodyY + 0.82, tvZ);
    rodAnt.rotation.z = -dir * 0.52;
    d.root.add(rodAnt);
  }

  // Lounge Sofa facing the TV (+Z) with Ocean Window to its left!
  const sofaX = 13.4;
  const sofaZ = -4.9;
  d.addLobbyBox(2.9, 0.46, 1.05, sofaX, floorY + 0.23, sofaZ, d.coralAccentMat, true, true, false, 'r301-sofa');
  d.addLocalMesh(new THREE.BoxGeometry(2.9, 0.54, 0.24), d.coralAccentMat, sofaX, floorY + 0.64, sofaZ - 0.42, false);
  // Armrests
  d.addLocalMesh(new THREE.BoxGeometry(0.24, 0.38, 1.05), d.coralAccentMat, sofaX - 1.35, floorY + 0.54, sofaZ, false);
  d.addLocalMesh(new THREE.BoxGeometry(0.24, 0.38, 1.05), d.coralAccentMat, sofaX + 1.35, floorY + 0.54, sofaZ, false);

  // Brass & Glass Coffee Table between Sofa and TV
  d.addLobbyBox(1.75, 0.42, 0.95, sofaX, floorY + 0.21, -3.25, d.goldTrimMat, true, false, false, 'r301-coffee-table');

  // Warm Room Ceiling Chandelier Ring
  const chRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 20), d.warmBulbMat);
  chRing.rotation.x = Math.PI * 0.5;
  chRing.position.set(9.8, ceilingY - 0.56, -6.2);
  d.root.add(chRing);

  // Camera Presets for Interactive Safe Space Modes (in World Coordinates)
  const wardrobePreset: SafeSpaceCameraPreset = {
    playerPos: toWorld(mX, floorY, -10.35),
    playerYaw: Math.PI, // Facing -Z straight into the full-length mirror!
    cameraPos: toWorld(mX + 1.32, floorY + 1.54, -8.55),
    cameraLookAt: toWorld(mX - 0.05, floorY + 1.24, mZ + 0.04),
  };

  const weaponsPreset: SafeSpaceCameraPreset = {
    playerPos: toWorld(5.15, floorY, gZ + 0.15),
    playerYaw: Math.PI * 0.32, // Angled nicely toward camera & cabinet
    cameraPos: toWorld(6.55, floorY + 1.48, gZ + 1.35),
    cameraLookAt: toWorld(4.15, floorY + 1.24, gZ - 0.05),
  };

  const tvPreset: SafeSpaceCameraPreset = {
    cameraPos: toWorld(tvX + 0.1, floorY + 1.28, tvZ - 1.65),
    cameraLookAt: toWorld(tvX + 0.1, tvBodyY, tvZ - 0.34),
  };

  // Register Safe Space Interactables
  d.interactables.push(
    {
      id: 'safespace-wardrobe',
      label: '[F] Kleiderschrank & Spiegel öffnen',
      position: toWorld(8.1, floorY + 1.0, -10.6),
      radius: 2.8,
      onInteract: () => d.safeSpaceHooks?.onOpenWardrobe(),
    },
    {
      id: 'safespace-weapons',
      label: '[F] Waffenschrank öffnen',
      position: toWorld(4.35, floorY + 1.0, gZ),
      radius: 2.6,
      onInteract: () => d.safeSpaceHooks?.onOpenWeapons(),
    },
    {
      id: 'safespace-tv',
      label: '[F] Fernseher ansehen — PCN 86 News',
      getLabel: () => {
        const vhsCount = tv.getRentedVhsCount();
        return vhsCount > 0
          ? `[F] Fernseher ansehen — PCN 86 + ${vhsCount} VHS-Kassette${vhsCount > 1 ? 'n' : ''}`
          : '[F] Fernseher ansehen — PCN 86 News';
      },
      position: toWorld(tvX, floorY + 1.0, -2.55),
      radius: 2.8,
      onInteract: () => d.safeSpaceHooks?.onWatchTv(),
    },
    {
      id: 'safespace-save-bed',
      label: '[F] Spielstand speichern — Zimmer 301',
      position: toWorld(bedX, floorY + 0.8, -3.1),
      radius: 2.4,
      onInteract: () => d.safeSpaceHooks?.onSaveGame(),
    }
  );

  let onMirrorBeforeRender: (() => void) | null = null;
  let onMirrorAfterRender: (() => void) | null = null;
  const baseReflectorOnBeforeRender = reflector.onBeforeRender;
  reflector.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    onMirrorBeforeRender?.();
    baseReflectorOnBeforeRender.call(reflector, renderer, scene, camera, geometry, material, group);
    onMirrorAfterRender?.();
  };

  return {
    tv,
    wardrobePreset,
    weaponsPreset,
    tvPreset,
    setMirrorRenderHooks(onBefore: () => void, onAfter: () => void): void {
      onMirrorBeforeRender = onBefore;
      onMirrorAfterRender = onAfter;
    },
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      // Check if player is on the 3rd floor inside/near Room 301
      const lx = playerPos.x - cx;
      const lz = playerPos.z - cz;
      const inRoom301 =
        playerPos.y >= baseY + floorY - 1.5 &&
        lx >= 1.5 &&
        lx <= 19.0 &&
        lz >= -13.5 &&
        lz <= 1.0;

      // Only render the real-time WebGL mirror & animate TV canvas when inside Room 301!
      reflector.visible = inRoom301;
      tv.update(elapsed, dt, inRoom301);
    },
  };
}
