import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import { getNeonSignTexture } from '../Textures';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import { buildCharacterRig, type CharacterRig } from '../kit/CharacterFactory';

export interface EvidenceFloorHooks {
  onStealCash: () => boolean;
  onStealAmmo: () => boolean;
}

export interface EvidenceFloorHandle {
  setHooks(hooks: EvidenceFloorHooks): void;
  update(elapsed: number, dt: number): void;
}

function getEvidenceBoxTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-evidence-box', () => {
    const [c, ctx] = createCanvas(256, 128);
    ctx.fillStyle = '#c8a97e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#7c5d36';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 122);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(28, 22, 200, 84);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(28, 22, 200, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PCPD · BEWEISMITTEL', 128, 34);

    ctx.fillStyle = '#1e293b';
    ctx.font = '700 13px monospace';
    ctx.fillText('AKTE #86-0419', 128, 66);
    ctx.fillText('KONFISZIERT', 128, 88);
    return makeCanvasTexture(c);
  });
}

function getEvidenceBoardTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-evidence-caseboard', () => {
    const [c, ctx] = createCanvas(512, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 248);

    ctx.fillStyle = '#eab308';
    ctx.fillRect(22, 18, 468, 36);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 20px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ASSERVATENKAMMER · FALL #86-04', 256, 36);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 15px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('• POS 01: BESCHLAGNAHMTES SCHWARZGELD ($350)', 34, 86);
    ctx.fillText('• POS 02: KONFISZIERTE MUNITION (9MM / .45)', 34, 122);
    ctx.fillText('• POS 03: SCHMUGGELWARE — OCEAN DRIVE', 34, 158);
    ctx.fillText('• POS 04: ZUTRITT NUR MIT DIENSTAUSWEIS', 34, 194);

    ctx.fillStyle = '#ef4444';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.fillText('⚠ VIDEOÜBERWACHT · ALARMGESICHERT', 34, 228);
    return makeCanvasTexture(c);
  });
}

function getConcreteFloorTexture(): THREE.CanvasTexture {
  return getCachedTexture('pcpd-evidence-floor', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 2, 124, 124);
    ctx.strokeRect(2, 130, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);
    const tex = makeCanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  });
}

/**
 * Builds the walkable 1st-floor PCPD Evidence Room ("Asservatenkammer")
 * directly above the ground-floor lobby, accessible via the PCPD elevator.
 */
export function buildPoliceEvidenceFloor(
  extWb: WorldBuilder,
  groundIntWb: WorldBuilder,
  evidenceIntWb: WorldBuilder,
  interactables: WorldInteractable[],
  mainX: number,
  cz: number,
  firstFloorY: number,
  floorH: number,
  lobbyFloorY: number
): EvidenceFloorHandle {
  const ceilY = firstFloorY + floorH; // 5.24 + 4.4 = 9.64

  const limestoneMat = getSolidMaterial(0xede7db, 0.76, 0.04);
  const concreteMat = getSolidMaterial(0x7c8796, 0.88, 0.03);
  const steelMat = getSolidMaterial(0x334155, 0.42, 0.68);
  const navyMat = getSolidMaterial(0x182947, 0.56, 0.14);
  const chromeMat = getSolidMaterial(0xdde3ec, 0.2, 0.85);
  const hazardYellowMat = getSolidMaterial(0xeab308, 0.48, 0.12);
  const cashGreenMat = getSolidMaterial(0x22c55e, 0.55, 0.05);
  const ammoCrateMat = getSolidMaterial(0x365314, 0.72, 0.12);
  const contrabandPinkMat = getSolidMaterial(0xec4899, 0.45, 0.15);

  const evidenceBoxMat = new THREE.MeshStandardMaterial({
    map: getEvidenceBoxTexture(),
    roughness: 0.78,
  });
  const floorDecalMat = new THREE.MeshStandardMaterial({
    map: getConcreteFloorTexture(),
    roughness: 0.74,
    metalness: 0.05,
  });
  const glassCaseMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
  });
  const ceilingStripMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    emissive: 0xfff0d4,
    emissiveIntensity: 0.92,
    roughness: 0.3,
  });

  // ── 1. HOLLOW 1ST-FLOOR EXTERIOR SHELL & SLABS ───────────────────────────────
  const wallT = 0.6;
  // Walkable floor slab (collidePlayer = true, receiveShadow = false to prevent shadow acne)
  extWb.addInteriorSlab(25.6, 0.16, 25.6, mainX, firstFloorY - 0.16, cz, concreteMat, true, 'pcpd-1f-floor');
  extWb.addFloorDecal(24.6, 24.4, mainX, firstFloorY, cz, floorDecalMat);
  extWb.addInteriorSlab(25.2, 0.12, 25.2, mainX, ceilY - 0.12, cz, concreteMat, false, 'pcpd-1f-ceil');

  // 4 solid perimeter walls for 1st floor (x ∈ [-50.5, -24.5], z ∈ [23.5, 49.5])
  extWb.placeBoxOn(26.0, floorH, wallT, mainX, firstFloorY, cz - 12.7, limestoneMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-1f-wall-n',
  });
  extWb.placeBoxOn(26.0, floorH, wallT, mainX, firstFloorY, cz + 12.7, limestoneMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-1f-wall-s',
  });
  extWb.placeBoxOn(wallT, floorH, 26.0, mainX - 12.7, firstFloorY, cz, limestoneMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-1f-wall-w',
  });
  extWb.placeBoxOn(wallT, floorH, 26.0, mainX + 12.7, firstFloorY, cz, limestoneMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-1f-wall-e',
  });

  // All interior 1st-floor fixtures, cages, racks, tables & clerk go into `evidenceIntWb`
  const wb = evidenceIntWb;

  // Recessed fluorescent ceiling light strips
  for (const lx of [mainX + 7.2, mainX + 0.5, mainX - 6.8]) {
    wb.placeBoxOn(0.42, 0.08, 17.0, lx, ceilY - 0.2, cz, ceilingStripMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
  }

  // ── 2. PCPD ELEVATOR (GROUND FLOOR LOBBY <-> 1ST FLOOR EVIDENCE ROOM) ────────
  const elevX = mainX + 10.6; // -26.9 (SE corner inside building)
  const elevZ = cz + 11.95;   // 48.45 (flush against south interior wall)

  for (const [ey, tag, targetWb] of [
    [lobbyFloorY, 'pcpd-elev-gf', groundIntWb],
    [firstFloorY, 'pcpd-elev-1f', evidenceIntWb],
  ] as const) {
    targetWb.placeBoxOn(2.6, 3.0, 0.3, elevX, ey, elevZ, chromeMat, {
      collidePlayer: true,
      collideVehicle: false,
      cameraBlock: false,
      tag,
    });
    targetWb.placeBoxOn(2.9, 3.2, 0.16, elevX, ey, elevZ + 0.14, navyMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
    targetWb.placeBoxOn(0.08, 2.85, 0.34, elevX, ey, elevZ - 0.02, steelMat, {
      collidePlayer: false,
      collideVehicle: false,
      cameraBlock: false,
    });
  }

  const elevSignTex = getNeonSignTexture('AUFZUG', '1. STOCK · ASSERVATEN', '#38d6ff', '#ffd659');
  const elevSignMat = new THREE.MeshStandardMaterial({
    map: elevSignTex,
    emissiveMap: elevSignTex,
    emissive: new THREE.Color(0x38d6ff),
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  const gfElevSign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 0.1), elevSignMat);
  gfElevSign.position.set(elevX, lobbyFloorY + 3.45, elevZ - 0.14);
  groundIntWb.group.add(gfElevSign);

  const f1ElevSign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 0.1), elevSignMat);
  f1ElevSign.position.set(elevX, firstFloorY + 3.45, elevZ - 0.14);
  wb.group.add(f1ElevSign);

  // Elevator teleporters (automatically chime via main.ts handleInteraction!)
  interactables.push({
    id: 'pcpd-elev-up',
    label: '[F] Aufzug — 1. Stock (Asservatenkammer)',
    position: new THREE.Vector3(elevX, lobbyFloorY + 1.2, elevZ - 0.9),
    radius: 2.6,
    targetPosition: new THREE.Vector3(elevX, firstFloorY, elevZ - 2.2),
    targetYaw: 0,
  });
  interactables.push({
    id: 'pcpd-elev-down',
    label: '[F] Aufzug — Erdgeschoss (PCPD Lobby)',
    position: new THREE.Vector3(elevX, firstFloorY + 1.2, elevZ - 0.9),
    radius: 2.6,
    targetPosition: new THREE.Vector3(elevX, lobbyFloorY, elevZ - 2.2),
    targetYaw: 0,
  });

  // ── 3. SECURITY CAGE PARTITION & SIGNAGE ─────────────────────────────────────
  const cageX = mainX + 3.8; // -33.7 (separates East vestibule from West Evidence Vault)
  wb.placeBoxOn(0.35, floorH, 9.8, cageX, firstFloorY, cz - 7.6, steelMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-1f-cage-n',
  });
  wb.placeBoxOn(0.35, floorH, 9.8, cageX, firstFloorY, cz + 7.6, steelMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: true,
    tag: 'pcpd-1f-cage-s',
  });
  wb.placeBoxOn(0.35, 0.85, 5.4, cageX, firstFloorY + 3.55, cz, hazardYellowMat, {
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: true,
  });

  const vaultSignTex = getNeonSignTexture('ASSERVATENKAMMER', 'BEWEISMITTEL · PCPD', '#ffd659', '#ff3b6b');
  const vaultSignMat = new THREE.MeshStandardMaterial({
    map: vaultSignTex,
    emissiveMap: vaultSignTex,
    emissive: new THREE.Color(0xffd659),
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const vaultSign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 4.4), vaultSignMat);
  vaultSign.position.set(cageX + 0.24, firstFloorY + 3.92, cz);
  wb.group.add(vaultSign);

  // Check-in counter + animated Evidence Clerk in East vestibule
  wb.placeBoxOn(1.1, 1.1, 4.2, mainX + 8.6, firstFloorY, cz - 7.2, navyMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
  });
  const clerk: CharacterRig = buildCharacterRig({
    shirtHex: 0x1b345c,
    accentHex: 0xeab308,
    pantsHex: 0x121f38,
    skinHex: 0xe8b892,
    hairHex: 0x3b2618,
    capHex: 0x162642,
    hasGlasses: true,
    counterArmPose: true,
  });
  clerk.root.position.set(mainX + 10.1, firstFloorY, cz - 7.2);
  clerk.root.rotation.y = -Math.PI * 0.5;
  wb.group.add(clerk.root);

  // ── 4. HEAVY EVIDENCE SHELVING RACKS & CASEBOARD ─────────────────────────────
  const shelfRows: Array<[number, number]> = [
    [mainX - 1.5, cz - 8.8],
    [mainX - 7.5, cz - 8.8],
    [mainX - 1.5, cz + 8.8],
    [mainX - 7.5, cz + 8.8],
  ];
  for (const [sx, sz] of shelfRows) {
    // 4 upright steel posts
    for (const dx of [-2.1, 2.1]) {
      for (const dz of [-0.55, 0.55]) {
        wb.placeBoxOn(0.1, 2.9, 0.1, sx + dx, firstFloorY, sz + dz, steelMat, {
          collidePlayer: false,
          collideVehicle: false,
          cameraBlock: false,
        });
      }
    }
    // 3 shelf decks + evidence boxes
    for (const sy of [0.35, 1.25, 2.15]) {
      wb.placeBoxOn(4.4, 0.08, 1.25, sx, firstFloorY + sy, sz, steelMat, {
        collidePlayer: sy < 1.0,
        collideVehicle: false,
        cameraBlock: false,
      });
      for (const bx of [-1.4, 0, 1.4]) {
        wb.placeBoxOn(0.95, 0.62, 0.78, sx + bx, firstFloorY + sy + 0.08, sz, evidenceBoxMat, {
          collidePlayer: false,
          collideVehicle: false,
          cameraBlock: false,
        });
      }
    }
    // Single combined collider per shelf rack
    wb.addCollider({
      minX: sx - 2.25,
      maxX: sx + 2.25,
      minY: firstFloorY,
      maxY: firstFloorY + 2.95,
      minZ: sz - 0.68,
      maxZ: sz + 0.68,
      tag: 'pcpd-evidence-rack',
    });
  }

  // West wall Caseboard ("ASSERVATENKAMMER · FALL #86-04")
  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 2.6),
    new THREE.MeshStandardMaterial({ map: getEvidenceBoardTexture(), roughness: 0.65 })
  );
  boardMesh.position.set(mainX - 12.32, firstFloorY + 2.35, cz);
  boardMesh.rotation.y = Math.PI * 0.5;
  wb.group.add(boardMesh);

  // ── 5. INTERACTIVE EVIDENCE TABLES (STOLEN CASH & CONFISCATED AMMO) ──────────
  // Table A: Confiscated Cash Stacks (x = -41.5, z = 34.0)
  const cashTableX = mainX - 4.0;
  const cashTableZ = cz - 2.6;
  wb.placeBoxOn(2.6, 0.95, 1.3, cashTableX, firstFloorY, cashTableZ, steelMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
    tag: 'pcpd-cash-table',
  });
  const cashStackGroup = new THREE.Group();
  cashStackGroup.position.set(cashTableX, firstFloorY + 0.96, cashTableZ);
  for (let i = 0; i < 6; i++) {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.18), cashGreenMat);
    stack.position.set(-0.7 + (i % 3) * 0.48, 0.07 + Math.floor(i / 3) * 0.14, (i % 2 === 0 ? -0.16 : 0.16));
    cashStackGroup.add(stack);
  }
  // Confiscated 80s neon briefcase next to cash
  const briefcase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.42), contrabandPinkMat);
  briefcase.position.set(0.72, 0.09, 0);
  cashStackGroup.add(briefcase);
  wb.group.add(cashStackGroup);

  // Glass vitrine hood over cash table
  const cashGlass = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.72, 1.22), glassCaseMat);
  cashGlass.position.set(cashTableX, firstFloorY + 1.32, cashTableZ);
  wb.group.add(cashGlass);

  // Table B: Confiscated Ammo Crates (x = -41.5, z = 39.2)
  const ammoTableX = mainX - 4.0;
  const ammoTableZ = cz + 2.6;
  wb.placeBoxOn(2.6, 0.95, 1.3, ammoTableX, firstFloorY, ammoTableZ, steelMat, {
    collidePlayer: true,
    collideVehicle: false,
    cameraBlock: false,
    tag: 'pcpd-ammo-table',
  });
  const ammoGroup = new THREE.Group();
  ammoGroup.position.set(ammoTableX, firstFloorY + 0.96, ammoTableZ);
  for (const dx of [-0.65, 0.1, 0.8]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.42), ammoCrateMat);
    crate.position.set(dx, 0.17, 0);
    ammoGroup.add(crate);
  }
  wb.group.add(ammoGroup);

  // State & Cooldowns for evidence heist interactions
  let hooks: EvidenceFloorHooks | null = null;
  let cashCooldown = 0;
  let ammoCooldown = 0;

  interactables.push({
    id: 'pcpd-evidence-cash',
    label: '[F] Beschlagnahmtes Schwarzgeld klauen (+$350)',
    getLabel: () =>
      cashCooldown > 0
        ? `Asservaten-Tresor leer (Nachschub in ${Math.ceil(cashCooldown)}s)`
        : '[F] Beschlagnahmtes Schwarzgeld klauen (+$350 · ⚠ ALARM)',
    position: new THREE.Vector3(cashTableX, firstFloorY + 1.1, cashTableZ),
    radius: 2.6,
    onInteract: () => {
      if (cashCooldown > 0) return;
      if (hooks?.onStealCash()) {
        cashCooldown = 90;
        cashStackGroup.visible = false;
      }
    },
  });

  interactables.push({
    id: 'pcpd-evidence-ammo',
    label: '[F] Konfiszierte Munition mitnehmen (+20 Schuss)',
    getLabel: () =>
      ammoCooldown > 0
        ? `Munitionskiste leer (Nachschub in ${Math.ceil(ammoCooldown)}s)`
        : '[F] Konfiszierte Munition mitnehmen (+20 Schuss · ⚠ ALARM)',
    position: new THREE.Vector3(ammoTableX, firstFloorY + 1.1, ammoTableZ),
    radius: 2.6,
    onInteract: () => {
      if (ammoCooldown > 0) return;
      if (hooks?.onStealAmmo()) {
        ammoCooldown = 60;
        ammoGroup.visible = false;
      }
    },
  });

  return {
    setHooks(nextHooks: EvidenceFloorHooks): void {
      hooks = nextHooks;
    },
    update(elapsed: number, dt: number): void {
      if (cashCooldown > 0) {
        cashCooldown = Math.max(0, cashCooldown - dt);
        if (cashCooldown <= 0) cashStackGroup.visible = true;
      }
      if (ammoCooldown > 0) {
        ammoCooldown = Math.max(0, ammoCooldown - dt);
        if (ammoCooldown <= 0) ammoGroup.visible = true;
      }
      if (!wb.group.visible || !clerk.shouldAnimateJoints) return;
      clerk.head.rotation.y = Math.sin(elapsed * 0.85 + 0.7) * 0.28;
      clerk.torso.rotation.y = Math.sin(elapsed * 0.4) * 0.08;
    },
  };
}
