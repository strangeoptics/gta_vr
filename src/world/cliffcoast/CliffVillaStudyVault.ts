import * as THREE from 'three';
import { buildWeaponMesh, type WeaponId } from '../../player/PlayerLoadout';
import type { CliffVillaSafeHandle, WorldInteractable } from '../../types';
import type { SafeSpaceCameraPreset } from '../SafeSpaceRoom';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  createWallMaterial,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  VILLA_GF_CEIL_Y,
  VILLA_GF_Y,
  VILLA_SAFE_CASH_AMOUNT,
  VILLA_SAFE_CASH_ID,
} from './CliffCoastLayout';
import { getTeakDeckTexture } from './CliffCoastTextures';

export interface CliffVillaStudyVaultContext {
  wbGf: WorldBuilder;
  groundInteriorGroup: THREE.Group;
  interactables: WorldInteractable[];
  onOpenWeapons: () => void;
  onCollectWallSafe: (pickupId: string, amount: number, label: string) => void;
  isWallSafeCollected: () => boolean;
}

export interface CliffVillaStudyVaultHandle {
  readonly weaponsPreset: SafeSpaceCameraPreset;
  readonly wallSafe: CliffVillaSafeHandle;
}

function getSafeDialTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-safe-dial', () => {
    const [canvas, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#e2e8f0';
    for (let i = 0; i < 100; i += 2) {
      const ang = (i / 100) * Math.PI * 2 - Math.PI * 0.5;
      const major = i % 10 === 0;
      const r0 = major ? 82 : 96;
      const r1 = 110;
      ctx.lineWidth = major ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(ang) * r0, 128 + Math.sin(ang) * r0);
      ctx.lineTo(128 + Math.cos(ang) * r1, 128 + Math.sin(ang) * r1);
      ctx.stroke();

      if (major) {
        ctx.save();
        ctx.translate(128 + Math.cos(ang) * 62, 128 + Math.sin(ang) * 62);
        ctx.rotate(ang + Math.PI * 0.5);
        ctx.font = '700 18px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i).padStart(2, '0'), 0, 0);
        ctx.restore();
      }
    }

    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(128, 128, 22, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}

function getRetroTerminalTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-1986-crt-terminal', () => {
    const [canvas, ctx] = createCanvas(256, 192);
    ctx.fillStyle = '#05140b';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 184);

    ctx.fillStyle = '#22c55e';
    ctx.font = '700 13px monospace';
    ctx.fillText('PALM CITY HOLDINGS OS v2.4', 14, 26);
    ctx.fillStyle = '#4ade80';
    ctx.font = '12px monospace';
    ctx.fillText('------------------------------', 14, 42);
    ctx.fillText('KONTO: CAYMAN-86     $482,900', 14, 62);
    ctx.fillText('IMMOBILIE: CLIFFSIDE    AKTIV', 14, 82);
    ctx.fillText('YACHT: HORIZON 86     BEREIT', 14, 102);
    ctx.fillText('TRESOR-STATUS:      GESICHERT', 14, 122);
    ctx.fillStyle = '#86efac';
    ctx.fillText('> READY_', 14, 156);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}

function getVaultKeypadTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-vault-keypad', () => {
    const [canvas, ctx] = createCanvas(128, 192);
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 0, 128, 192);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 120, 184);

    ctx.fillStyle = '#062814';
    ctx.fillRect(14, 16, 100, 34);
    ctx.fillStyle = '#22ff88';
    ctx.font = '700 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TRESOR FREI', 64, 38);

    // 3×4 illuminated keypad matrix
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(20 + c * 32, 66 + r * 26, 22, 18);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(28 + c * 32, 73 + r * 26, 6, 4);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  });
}

function getArsenalPlaqueTexture(): THREE.CanvasTexture {
  return getCachedTexture('cliff-villa-arsenal-plaque', () => {
    const [canvas, ctx] = createCanvas(512, 96);
    ctx.fillStyle = '#141820';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 84);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 26px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PRIVATES ARSENAL · CLIFFSIDE VILLA', 256, 48);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

export function buildCliffVillaStudyAndVault(
  ctx: CliffVillaStudyVaultContext
): CliffVillaStudyVaultHandle {
  const { wbGf, groundInteriorGroup, interactables } = ctx;
  const shared = getSharedMaterials();

  const floorY = VILLA_GF_Y; // 8.38
  const ceilY = VILLA_GF_CEIL_Y; // 12.68

  const plasterWallMat = createWallMaterial({
    color: 0xece5da,
    emissive: 0x382b1e,
    emissiveIntensity: 0.22,
    roughness: 0.72,
  });
  const walnutMat = createWallMaterial({
    map: getTeakDeckTexture(2, 3),
    emissive: 0x24140b,
    emissiveIntensity: 0.16,
    roughness: 0.54,
  });
  const cognacLeatherMat = createWallMaterial({
    color: 0x8f4e24,
    emissive: 0x261206,
    emissiveIntensity: 0.16,
    roughness: 0.56,
    metalness: 0.06,
  });
  const deskBlotterMat = createWallMaterial({
    color: 0x164234,
    emissive: 0x071a14,
    emissiveIntensity: 0.16,
    roughness: 0.84,
  });
  const studyRugMat = createWallMaterial({
    color: 0x4f1c26,
    emissive: 0x1c080d,
    emissiveIntensity: 0.16,
    roughness: 0.92,
  });
  const velvetCrimsonMat = createWallMaterial({
    color: 0x5c1624,
    emissive: 0x22070d,
    emissiveIntensity: 0.2,
    roughness: 0.92,
  });
  const gunmetalMat = getSolidMaterial(0x1e232b, 0.38, 0.76);
  const darkSteelMat = getSolidMaterial(0x13171e, 0.42, 0.78);
  const brassMat = getSolidMaterial(0xd4af37, 0.3, 0.84);
  const beigePcMat = getSolidMaterial(0xd6cfc2, 0.58, 0.08);
  const ammoCrateMat = getSolidMaterial(0x3b4932, 0.8, 0.08);
  const kevlarMat = getSolidMaterial(0x232930, 0.78, 0.14);
  const dossierPaperMat = getSolidMaterial(0xf3eee3, 0.85, 0.02);
  const glassPartitionMat = new THREE.MeshStandardMaterial({
    color: 0xb8e4ef,
    roughness: 0.08,
    metalness: 0.24,
    transparent: true,
    opacity: 0.28,
  });
  const crtScreenMat = createWallMaterial({
    map: getRetroTerminalTexture(),
    emissive: 0xffffff,
    emissiveMap: getRetroTerminalTexture(),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const keypadMat = createWallMaterial({
    map: getVaultKeypadTexture(),
    emissive: 0xffffff,
    emissiveMap: getVaultKeypadTexture(),
    emissiveIntensity: 0.78,
    roughness: 0.26,
  });
  const plaqueMat = createWallMaterial({
    map: getArsenalPlaqueTexture(),
    emissive: 0xffffff,
    emissiveMap: getArsenalPlaqueTexture(),
    emissiveIntensity: 0.42,
    roughness: 0.3,
  });
  const warmCoveMat = createNeonMaterial(0xffd28a, 1.44);
  const bankerGreenGlowMat = createNeonMaterial(0x22c55e, 1.38);
  const vaultRedLedMat = createNeonMaterial(0xef4444, 1.5);

  // ==========================================================================
  // 1. STUDY PARTITION WALLS & EXECUTIVE RUG (x = 129.1 .. 136.6, z = 496.9 .. 501.8)
  // ==========================================================================
  // East Study Partition Wall along x = 136.65 (open doorway at z = 498.8..501.2)
  wbGf.placeBoxOn(0.28, ceilY - floorY, 6.1, 136.65, floorY, 495.65, plasterWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-study-east-wall',
  });
  // South Study Partition Wall along z = 501.8 (separating study from staircase landing)
  wbGf.placeBoxOn(3.9, ceilY - floorY, 0.28, 134.55, floorY, 501.8, plasterWallMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-study-south-wall',
  });

  // Deep Burgundy Executive Study Rug (offset +24mm -> zero Z-fighting!)
  wbGf.placeBoxOn(4.4, 0.02, 3.6, 132.2, floorY + 0.024, 499.4, studyRugMat, {
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-study-rug',
  });

  // ==========================================================================
  // 2. EXECUTIVE BOSS DESK, 1986 CRT COMPUTER, BANKER'S LAMP & LEATHER CHAIRS
  // ==========================================================================
  const deskX = 132.0;
  const deskZ = 499.4;
  // Twin walnut drawer pedestals + thick walnut desktop + dark green leather desk blotter
  wbGf.placeBoxOn(0.84, 0.72, 0.56, deskX, floorY + 0.04, deskZ - 0.84, walnutMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-study-desk-ped-n',
  });
  wbGf.placeBoxOn(0.84, 0.72, 0.56, deskX, floorY + 0.04, deskZ + 0.84, walnutMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-study-desk-ped-s',
  });
  wbGf.placeBoxOn(0.12, 0.66, 1.12, deskX + 0.36, floorY + 0.06, deskZ, walnutMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.placeBoxOn(1.04, 0.07, 2.38, deskX, floorY + 0.76, deskZ, walnutMat, {
    collidePlayer: true,
    tag: 'villa-study-desk',
  });
  wbGf.placeBoxOn(0.58, 0.02, 0.96, deskX - 0.06, floorY + 0.83, deskZ, deskBlotterMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Brass drawer pulls on both pedestals
  for (const pz of [deskZ - 0.84, deskZ + 0.84]) {
    for (const py of [0.26, 0.52]) {
      wbGf.addBox(0.03, 0.025, 0.24, deskX - 0.44, floorY + py, pz, brassMat, {
        castShadow: false,
        tier: 'detail',
      });
    }
  }

  // 1986 Executive Personal Computer (CRT Monitor with Glowing Green Terminal + Floppy Box + Keyboard)
  const pcX = deskX + 0.08;
  const pcZ = deskZ - 0.72;
  wbGf.placeBoxOn(0.42, 0.11, 0.48, pcX, floorY + 0.83, pcZ, beigePcMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.placeBoxOn(0.36, 0.34, 0.38, pcX + 0.02, floorY + 0.94, pcZ, beigePcMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-study-crt',
  });
  wbGf.addBox(0.03, 0.24, 0.3, pcX - 0.17, floorY + 1.12, pcZ, crtScreenMat, {
    castShadow: false,
  });
  wbGf.placeBoxOn(0.18, 0.035, 0.44, pcX - 0.3, floorY + 0.83, pcZ, beigePcMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Iconic Emerald-Green Banker's Desk Lamp on Brass Stem (South corner of desk)
  const lampX = deskX + 0.2;
  const lampZ = deskZ + 0.86;
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.08, 0.11, 0.05, 8), brassMat, lampX, floorY + 0.855, lampZ, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 6), brassMat, lampX, floorY + 1.06, lampZ, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addBox(0.16, 0.1, 0.28, lampX - 0.04, floorY + 1.26, lampZ, bankerGreenGlowMat, {
    castShadow: false,
  });

  // Stacked Offshore Dossiers & Vintage Desk Phone
  wbGf.placeBoxOn(0.28, 0.04, 0.36, deskX + 0.12, floorY + 0.855, deskZ + 0.16, dossierPaperMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.placeBoxOn(0.22, 0.09, 0.24, deskX - 0.16, floorY + 0.83, deskZ + 0.88, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });

  // High-Back Cognac-Leather Executive Swivel Chair behind Desk (x = 130.65)
  const execChairX = 130.65;
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.05, 0.24, 0.44, 6), darkSteelMat, execChairX, floorY + 0.22, deskZ, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.placeBoxOn(0.64, 0.14, 0.64, execChairX, floorY + 0.44, deskZ, cognacLeatherMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-study-chair',
  });
  wbGf.placeBoxOn(0.14, 0.72, 0.62, execChairX - 0.26, floorY + 0.58, deskZ, cognacLeatherMat, {
    castShadow: false,
    tier: 'detail',
  });
  // 2 Guest Cognac-Leather Club Chairs facing the Desk (x = 133.6)
  for (const gz of [deskZ - 0.75, deskZ + 0.75]) {
    wbGf.placeBoxOn(0.62, 0.38, 0.62, 133.65, floorY + 0.06, gz, cognacLeatherMat, {
      collidePlayer: true,
      tier: 'detail',
    });
    wbGf.placeBoxOn(0.14, 0.48, 0.62, 133.9, floorY + 0.44, gz, cognacLeatherMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // Built-in Backlit Walnut Law-Library Bookshelf along South Study Wall (z = 501.42, x = 133.2..135.9)
  wbGf.placeBoxOn(2.65, 2.55, 0.42, 134.55, floorY, 501.42, walnutMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-study-bookshelf',
  });
  const bookColors = [0x7c2d12, 0x1e3a5f, 0x14532d, 0x4c1d95, 0x854d0e];
  for (let row = 0; row < 4; row++) {
    const ry = floorY + 0.45 + row * 0.54;
    wbGf.addBox(2.4, 0.025, 0.03, 134.55, ry + 0.46, 501.17, warmCoveMat, { castShadow: false });
    for (let b = 0; b < 5; b++) {
      wbGf.placeBoxOn(
        0.34,
        0.26 + ((row + b) % 2) * 0.05,
        0.24,
        133.55 + b * 0.5,
        ry,
        501.28,
        getSolidMaterial(bookColors[(row + b) % bookColors.length], 0.78),
        { castShadow: false, tier: 'detail' }
      );
    }
  }

  // ==========================================================================
  // 3. RECESSED ARMORED BRUSHED-STEEL WALL SAFE WITH ROTATABLE COMBINATION DIAL
  //    (West Wall, x = 129.14, z = 499.4 — Combination: 19 - 86 - 07)
  // ==========================================================================
  wbGf.addBox(0.18, 0.84, 0.84, 129.14, floorY + 1.44, deskZ, darkSteelMat, {
    castShadow: false,
    tag: 'villa-wall-safe-frame',
  });
  // Recessed interior cavity + stacked green cash bundles visible when door swings open
  const safeCavityGroup = new THREE.Group();
  safeCavityGroup.position.set(129.2, floorY + 1.44, deskZ);
  const cashMat = getSolidMaterial(0x16a34a, 0.72, 0.04);
  const cashBandMat = getSolidMaterial(0xfacc15, 0.45, 0.1);
  for (let b = 0; b < 3; b++) {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.18), cashMat);
    stack.position.set(0.01, -0.18, -0.2 + b * 0.2);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.084, 0.036), cashBandMat);
    band.position.copy(stack.position);
    safeCavityGroup.add(stack, band);
  }
  groundInteriorGroup.add(safeCavityGroup);

  // Hinged armored safe door pivoting around North edge (z = deskZ - 0.35)
  const safeDoorPivot = new THREE.Group();
  safeDoorPivot.name = 'CliffVillaSafeDoorPivot';
  safeDoorPivot.position.set(129.24, floorY + 1.44, deskZ - 0.35);

  const safeDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.7, 0.7), shared.chrome);
  safeDoorMesh.position.set(0, 0, 0.35);
  safeDoorPivot.add(safeDoorMesh);

  // 12-o'clock brass index triangle above the dial
  const indexMark = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 0.016), brassMat);
  indexMark.position.set(0.055, 0.138, 0.35);
  safeDoorPivot.add(indexMark);

  // Rotatable 0..99 numbered combination dial wheel
  const dialGroup = new THREE.Group();
  dialGroup.position.set(0.068, 0, 0.35);
  const dialFaceMat = new THREE.MeshStandardMaterial({
    map: getSafeDialTexture(),
    roughness: 0.32,
    metalness: 0.45,
  });
  const dialCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.115, 0.045, 10),
    [brassMat, dialFaceMat, brassMat]
  );
  dialCyl.rotation.z = -Math.PI * 0.5;
  const dialKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.05, 6), brassMat);
  dialKnob.rotation.z = -Math.PI * 0.5;
  dialKnob.position.set(0.038, 0, 0);
  dialGroup.add(dialCyl, dialKnob);
  safeDoorPivot.add(dialGroup);

  // 3 Tumbler status LEDs along top right of the safe door
  const safeLedMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.032), ledMat);
    led.position.set(0.046, 0.25, 0.46 + i * 0.065);
    safeDoorPivot.add(led);
    safeLedMats.push(ledMat);
  }
  groundInteriorGroup.add(safeDoorPivot);

  let safeUnlocked = ctx.isWallSafeCollected();
  const collectSafeCash = (): void => {
    safeUnlocked = true;
    ctx.onCollectWallSafe(
      VILLA_SAFE_CASH_ID,
      VILLA_SAFE_CASH_AMOUNT,
      'Wandtresor (Cliffside Villa)'
    );
  };

  const wallSafe: CliffVillaSafeHandle = {
    dialWorldPos: new THREE.Vector3(129.34, floorY + 1.44, deskZ),
    dialMesh: dialGroup,
    doorPivot: safeDoorPivot,
    ledMats: safeLedMats,
    combination: [19, 86, 7],
    isUnlocked: () => safeUnlocked || ctx.isWallSafeCollected(),
    setUnlocked: (u: boolean) => {
      safeUnlocked = u;
    },
    setDialAngle: (angleRad: number) => {
      dialGroup.rotation.x = angleRad;
    },
    onUnlockCollect: collectSafeCash,
  };

  // ==========================================================================
  // 4. ARMORED WALK-IN WEAPON VAULT (z = 492.6 .. 496.8, x = 129.1 .. 136.5)
  // ==========================================================================
  // Ballistic Glass Security Partition + Steel Mullions + Open Armored Vault Doorframe (x = 133.65..136.3)
  wbGf.placeBoxOn(4.45, ceilY - floorY - 0.15, 0.1, 131.38, floorY, 496.8, glassPartitionMat, {
    collidePlayer: true,
    castShadow: false,
    receiveShadow: false,
    tag: 'villa-vault-glass-wall',
  });
  for (const mx of [129.22, 131.4, 133.62, 136.42]) {
    wbGf.placeBoxOn(0.18, ceilY - floorY - 0.12, 0.2, mx, floorY, 496.8, darkSteelMat, {
      collidePlayer: true,
      cameraBlock: true,
      tag: 'villa-vault-steel-post',
    });
  }
  wbGf.placeBoxOn(2.58, 0.34, 0.22, 135.02, floorY + 2.58, 496.8, darkSteelMat, {
    cameraBlock: true,
    tag: 'villa-vault-door-header',
  });
  // Electronic Security Keypad Panel mounted on Vault Doorpost (x = 133.62, z = 496.94)
  wbGf.addBox(0.16, 0.28, 0.05, 133.62, floorY + 1.42, 496.93, keypadMat, {
    castShadow: false,
  });

  // Illuminated Gunmetal & Crimson-Velvet Tactical Arsenal Wall along North Wall (z = 492.95, x = 132.8)
  const vaultX = 132.8;
  const vaultZ = 492.95;
  wbGf.placeBoxOn(5.1, 2.75, 0.52, vaultX, floorY, vaultZ, gunmetalMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'villa-weapon-vault-cabinet',
  });
  wbGf.addBox(4.7, 2.25, 0.06, vaultX, floorY + 1.32, vaultZ + 0.28, velvetCrimsonMat, {
    castShadow: false,
    tag: 'villa-weapon-vault-velvet',
  });
  // Backlit Brass-Trimmed Arsenal Plaque + Overhead & Floor Accent LED Strips
  wbGf.addBox(2.4, 0.36, 0.05, vaultX, floorY + 2.52, vaultZ + 0.3, plaqueMat, {
    castShadow: false,
    tag: 'villa-weapon-vault-plaque',
  });
  wbGf.addBox(4.6, 0.045, 0.05, vaultX, floorY + 2.3, vaultZ + 0.31, warmCoveMat, {
    castShadow: false,
    tag: 'villa-weapon-vault-led-top',
  });
  wbGf.addBox(4.6, 0.035, 0.05, vaultX, floorY + 0.12, vaultZ + 0.31, vaultRedLedMat, {
    castShadow: false,
    tag: 'villa-weapon-vault-led-bot',
  });

  // Olive-Drab Military Ammo Crates with Brass Latches along Lower Vault Bench
  for (const ax of [-1.75, -0.88, 0.12, 1.02, 1.82]) {
    wbGf.placeBoxOn(0.62, 0.28, 0.38, vaultX + ax, floorY + 0.16, vaultZ + 0.42, ammoCrateMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addBox(0.46, 0.04, 0.03, vaultX + ax, floorY + 0.36, vaultZ + 0.62, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
  }

  // Mount all 5 procedural 3D Weapons onto the Tactical Arsenal Rack!
  const vaultWeapons: Array<{ id: WeaponId; x: number; y: number; rotZ?: number }> = [
    { id: 'rifle', x: vaultX - 1.15, y: floorY + 1.96 },
    { id: 'shotgun', x: vaultX - 1.15, y: floorY + 1.46 },
    { id: 'smg', x: vaultX + 1.15, y: floorY + 1.92 },
    { id: 'pistol', x: vaultX + 1.15, y: floorY + 1.44 },
    { id: 'bat', x: vaultX, y: floorY + 1.06, rotZ: Math.PI * 0.5 },
  ];
  for (const vw of vaultWeapons) {
    wbGf.addBox(0.05, 0.04, 0.16, vw.x - 0.24, vw.y - 0.05, vaultZ + 0.34, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbGf.addBox(0.05, 0.04, 0.16, vw.x + 0.24, vw.y - 0.05, vaultZ + 0.34, brassMat, {
      castShadow: false,
      tier: 'detail',
    });
    const wMesh = buildWeaponMesh(vw.id);
    wMesh.position.set(vw.x, vw.y, vaultZ + 0.38);
    wMesh.rotation.y = Math.PI * 0.5;
    if (vw.rotZ !== undefined) wMesh.rotation.z = vw.rotZ;
    groundInteriorGroup.add(wMesh);
  }

  // Gunsmith Reloading Workbench & Tactical Kevlar Armor Display along West Vault Wall (x = 129.55, z = 493.8..496.2)
  wbGf.placeBoxOn(0.76, 0.88, 2.25, 129.55, floorY, 495.0, darkSteelMat, {
    collidePlayer: true,
    tier: 'detail',
    tag: 'villa-vault-workbench',
  });
  wbGf.placeBoxOn(0.8, 0.06, 2.3, 129.55, floorY + 0.88, 495.0, walnutMat, {
    castShadow: false,
    tier: 'detail',
  });
  // Spare ammo boxes & tactical Kevlar Body Armor Vest on display stand
  wbGf.placeBoxOn(0.32, 0.18, 0.42, 129.58, floorY + 0.94, 494.35, ammoCrateMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.addStaticGeometry(new THREE.CylinderGeometry(0.04, 0.16, 0.52, 6), darkSteelMat, 129.55, floorY + 1.2, 495.55, {
    castShadow: false,
    tier: 'detail',
  });
  wbGf.placeBoxOn(0.28, 0.56, 0.46, 129.55, floorY + 1.44, 495.55, kevlarMat, {
    castShadow: false,
    tier: 'detail',
    tag: 'villa-vault-kevlar-vest',
  });
  wbGf.addBox(0.32, 0.08, 0.34, 129.55, floorY + 1.62, 495.55, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Overhead Industrial Track Spotlight Rail inside Vault (zero Three.js lights!)
  wbGf.addBox(3.8, 0.06, 0.08, vaultX, ceilY - 0.12, 494.35, darkSteelMat, { castShadow: false });
  for (let i = 0; i < 4; i++) {
    const sx = vaultX - 1.35 + i * 0.9;
    wbGf.addBox(0.12, 0.12, 0.14, sx, ceilY - 0.22, 494.35, darkSteelMat, { castShadow: false, tier: 'detail' });
    wbGf.addBox(0.08, 0.04, 0.08, sx, ceilY - 0.29, 494.32, warmCoveMat, { castShadow: false });
  }

  // ==========================================================================
  // 5. INTERACTABLES (WALL SAFE, EXECUTIVE DESK CHAIR & WEAPON VAULT ARSENAL)
  // ==========================================================================
  interactables.push(
    {
      id: 'villa-study-wall-safe',
      label: `[F] Wandtresor öffnen — +$${VILLA_SAFE_CASH_AMOUNT} Notgroschen`,
      getLabel: () =>
        ctx.isWallSafeCollected()
          ? '[F] Wandtresor — Bereits geleert'
          : `[F] Wandtresor öffnen — +$${VILLA_SAFE_CASH_AMOUNT} Villen-Reserve entnehmen`,
      position: new THREE.Vector3(129.9, floorY + 1.2, deskZ),
      radius: 2.2,
      onInteract: collectSafeCash,
    },
    {
      id: 'villa-study-desk-seat',
      label: '[F] Hinsetzen — Chef-Schreibtisch',
      position: new THREE.Vector3(execChairX, floorY + 0.75, deskZ),
      radius: 1.9,
      seat: {
        seatPosition: new THREE.Vector3(execChairX, floorY + 0.08, deskZ),
        facingYaw: Math.PI * 0.5,
        exitPosition: new THREE.Vector3(execChairX, floorY, deskZ + 1.15),
      },
    },
    {
      id: 'villa-weapon-vault-open',
      label: '[F] Waffenkammer & Arsenal öffnen — Cliffside Villa',
      position: new THREE.Vector3(vaultX, floorY + 1.0, 494.6),
      radius: 2.9,
      onInteract: () => ctx.onOpenWeapons(),
    }
  );

  const weaponsPreset: SafeSpaceCameraPreset = {
    playerPos: new THREE.Vector3(vaultX - 0.55, floorY, 495.0),
    playerYaw: Math.PI * 0.85,
    cameraPos: new THREE.Vector3(vaultX + 1.2, floorY + 1.5, 496.25),
    cameraLookAt: new THREE.Vector3(vaultX - 0.05, floorY + 1.48, vaultZ + 0.35),
  };

  return { weaponsPreset, wallSafe };
}
