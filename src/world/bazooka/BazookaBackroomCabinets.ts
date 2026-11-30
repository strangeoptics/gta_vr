import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

export interface BazookaBackroomCabinetsDeps {
  wb: WorldBuilder;
  interiorGroup: THREE.Group;
  interactables?: WorldInteractable[];
  onNotice?: (message: string) => void;
  shelfX: number;
  floorY: number;
  northShelfZ: number;
  southCabinetZ: number;
  northCabinetH: number;
  southCabinetH: number;
}

export interface BazookaBackroomCabinetsHandle {
  setCabinetOpen(id: string, open: boolean, immediate?: boolean): void;
  setOnCabinetToggled(cb: (id: 'bazooka-cab-north' | 'bazooka-cab-south', open: boolean) => void): void;
  update(dt: number): void;
}

interface OpenableCabinetRuntime {
  id: 'bazooka-cab-north' | 'bazooka-cab-south';
  leftPivot: THREE.Group;
  rightPivot: THREE.Group;
  open: boolean;
  openAmount: number;
}

function getCabinetDoorTexture(
  key: string,
  baseHex: string,
  badgeText: string,
  badgeBg: string,
  badgeFg: string
): THREE.CanvasTexture {
  return getCachedTexture(`bazooka-cab-door-${key}`, () => {
    const [c, ctx] = createCanvas(256, 512);
    // Brushed industrial enamel door surface
    const grad = ctx.createLinearGradient(0, 0, 256, 512);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.5, '#4b5563');
    grad.addColorStop(1, '#333b48');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // Outer recessed door bevel frame
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 492);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, 220, 476);

    // Upper & lower ventilation louver slits
    ctx.fillStyle = '#181e27';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(42, 44 + i * 16, 172, 7);
      ctx.fillRect(42, 374 + i * 16, 172, 7);
    }

    // Center metallic placard badge
    ctx.fillStyle = badgeBg;
    ctx.fillRect(36, 170, 184, 46);
    ctx.strokeStyle = badgeFg;
    ctx.lineWidth = 3;
    ctx.strokeRect(38, 172, 180, 42);
    ctx.fillStyle = badgeFg;
    ctx.font = '900 20px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 128, 194);

    return makeCanvasTexture(c);
  });
}

/**
 * Builds 2 high-detail hollow industrial steel cabinets along the West wall of the Bazooka Backroom:
 * - North Cabinet ("Vorratsschrank", 2.00 m tall, far right directly beneath the Escape Vent)
 * - South Cabinet ("Stahlschrank", 1.85 m tall, next to the Manager's Desk for easy step-up climbing)
 * Both feature outward-swinging double doors ([F] open/close) and stocked 3-tier interiors.
 * Zero extra Three.js lights; lives inside portal-culled `interiorGroup`.
 */
export function buildBazookaBackroomCabinets(
  deps: BazookaBackroomCabinetsDeps
): BazookaBackroomCabinetsHandle {
  const {
    wb,
    interiorGroup,
    interactables,
    onNotice,
    shelfX,
    floorY,
    northShelfZ,
    southCabinetZ,
    northCabinetH,
    southCabinetH,
  } = deps;

  const mats = getSharedMaterials();
  const bodySteelMat = getSolidMaterial(0x475260, 0.5, 0.58);
  const darkPlinthMat = getSolidMaterial(0x1f252e, 0.65, 0.5);
  const innerWallMat = getSolidMaterial(0x313946, 0.62, 0.42);
  const shelfPlateMat = getSolidMaterial(0x64748b, 0.46, 0.62);
  const redBoxMat = getSolidMaterial(0xc81e1e, 0.55, 0.25);
  const yellowCanMat = getSolidMaterial(0xeab308, 0.45, 0.15);
  const blueBottleMat = getSolidMaterial(0x2563eb, 0.42, 0.12);
  const greenTinMat = getSolidMaterial(0x365314, 0.65, 0.35);
  const whiteMat = getSolidMaterial(0xf1f5f9, 0.55, 0.08);
  const cardboardMat = getSolidMaterial(0xb08960, 0.88, 0.04);

  const northDoorMat = new THREE.MeshStandardMaterial({
    map: getCabinetDoorTexture('north', '#525f70', 'VORRAT · 01', '#181b22', '#f5d428'),
    roughness: 0.44,
    metalness: 0.48,
  });
  const southDoorMat = new THREE.MeshStandardMaterial({
    map: getCabinetDoorTexture('south', '#3f5266', 'NOTFALL · 02', '#172538', '#38bdf8'),
    roughness: 0.44,
    metalness: 0.5,
  });

  const cabinets: OpenableCabinetRuntime[] = [];
  let onCabinetToggled: ((id: 'bazooka-cab-north' | 'bazooka-cab-south', open: boolean) => void) | null = null;

  const buildCabinet = (opts: {
    id: 'bazooka-cab-north' | 'bazooka-cab-south';
    name: string;
    cx: number;
    cz: number;
    depthX: number;
    height: number;
    widthZ: number;
    doorMat: THREE.Material;
    tag: string;
    populateInterior: (innerX: number, innerMinZ: number, innerMaxZ: number, shelfYs: number[]) => void;
  }): void => {
    const { id, name, cx, cz, depthX, height, widthZ, doorMat, tag, populateInterior } = opts;
    const wallT = 0.06;
    const plinthH = 0.12;
    const frontFaceX = cx + depthX * 0.5;
    const backFaceX = cx - depthX * 0.5;

    // Single crisp player collider matching the outer cabinet envelope (climbable top surface!)
    wb.addCollider({
      minX: backFaceX,
      maxX: frontFaceX,
      minY: floorY,
      maxY: floorY + height,
      minZ: cz - widthZ * 0.5,
      maxZ: cz + widthZ * 0.5,
      tag,
    });

    // Dark recessed steel base plinth
    wb.placeBoxOn(depthX - 0.04, plinthH, widthZ - 0.04, cx - 0.01, floorY, cz, darkPlinthMat, {
      castShadow: false,
      tier: 'detail',
    });

    // Hollow Cabinet Shell: Back wall, Left (-Z) & Right (+Z) side walls, Bottom floor, Top roof cap
    const bodyH = height - plinthH;
    const bodyBaseY = floorY + plinthH;
    wb.placeBoxOn(wallT, bodyH, widthZ, backFaceX + wallT * 0.5, bodyBaseY, cz, innerWallMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(depthX, bodyH, wallT, cx, bodyBaseY, cz - widthZ * 0.5 + wallT * 0.5, bodySteelMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(depthX, bodyH, wallT, cx, bodyBaseY, cz + widthZ * 0.5 - wallT * 0.5, bodySteelMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(depthX - 0.06, 0.05, widthZ - wallT * 2, cx - 0.02, bodyBaseY, cz, innerWallMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Sturdy top plate with subtle front lip
    wb.placeBoxOn(depthX + 0.02, 0.06, widthZ + 0.02, cx + 0.01, floorY + height - 0.06, cz, bodySteelMat, {
      castShadow: false,
      tier: 'detail',
    });

    // 2 Interior Adjustable Steel Shelves
    const shelf1Y = bodyBaseY + bodyH * 0.34;
    const shelf2Y = bodyBaseY + bodyH * 0.67;
    for (const sy of [shelf1Y, shelf2Y]) {
      wb.placeBoxOn(depthX - 0.14, 0.035, widthZ - wallT * 2 - 0.02, cx - 0.03, sy, cz, shelfPlateMat, {
        castShadow: false,
        tier: 'detail',
      });
    }

    // Populate custom detailed supplies on the 3 interior levels
    populateInterior(
      cx - 0.02,
      cz - widthZ * 0.5 + wallT + 0.14,
      cz + widthZ * 0.5 - wallT - 0.14,
      [bodyBaseY + 0.05, shelf1Y + 0.035, shelf2Y + 0.035]
    );

    // Double Swinging Doors (pivoting outward into +X around their outer Z corners)
    const doorH = bodyH - 0.08;
    const halfW = (widthZ - wallT * 2) * 0.5 - 0.015;
    const doorY = bodyBaseY + doorH * 0.5 + 0.01;
    const doorT = 0.045;
    const doorGeo = new THREE.BoxGeometry(doorT, doorH, halfW);
    const handleGeo = new THREE.BoxGeometry(0.05, 0.24, 0.03);
    const lockGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8);
    lockGeo.rotateZ(Math.PI * 0.5);

    // Left door (hinged at -Z corner)
    const leftPivot = new THREE.Group();
    leftPivot.position.set(frontFaceX - 0.02, doorY, cz - widthZ * 0.5 + wallT);
    const leftLeaf = new THREE.Mesh(doorGeo, doorMat);
    leftLeaf.position.set(0, 0, halfW * 0.5);
    const leftHandle = new THREE.Mesh(handleGeo, mats.chrome);
    leftHandle.position.set(0.04, 0.04, halfW - 0.09);
    leftPivot.add(leftLeaf, leftHandle);
    interiorGroup.add(leftPivot);

    // Right door (hinged at +Z corner)
    const rightPivot = new THREE.Group();
    rightPivot.position.set(frontFaceX - 0.02, doorY, cz + widthZ * 0.5 - wallT);
    const rightLeaf = new THREE.Mesh(doorGeo, doorMat);
    rightLeaf.position.set(0, 0, -halfW * 0.5);
    const rightHandle = new THREE.Mesh(handleGeo, mats.chrome);
    rightHandle.position.set(0.04, 0.04, -(halfW - 0.09));
    const lockCyl = new THREE.Mesh(lockGeo, mats.chrome);
    lockCyl.position.set(0.03, -0.14, -(halfW - 0.09));
    rightPivot.add(rightLeaf, rightHandle, lockCyl);
    interiorGroup.add(rightPivot);

    const runtime: OpenableCabinetRuntime = {
      id,
      leftPivot,
      rightPivot,
      open: false,
      openAmount: 0,
    };
    cabinets.push(runtime);

    // Floor-level [F] interactable (positioned at floorY + 0.95 so standing ON TOP of the 1.85m cabinet
    // does not conflict with the ventilation shaft at y = 3.22 m)
    interactables?.push({
      id,
      label: `[F] ${name} öffnen`,
      getLabel: () => (runtime.open ? `[F] ${name} schließen` : `[F] ${name} öffnen`),
      position: new THREE.Vector3(frontFaceX + 0.45, floorY + 0.95, cz),
      radius: 1.75,
      onInteract: () => {
        runtime.open = !runtime.open;
        onCabinetToggled?.(id, runtime.open);
        onNotice?.(runtime.open ? `🗄️ ${name} geöffnet.` : `🗄️ ${name} geschlossen.`);
      },
    });
  };

  // 1. North Supply Cabinet (far right, 2.00 m tall, clear climbable top directly beneath the Escape Vent!)
  buildCabinet({
    id: 'bazooka-cab-north',
    name: 'Vorratsschrank',
    cx: shelfX,
    cz: northShelfZ,
    depthX: 0.84,
    height: northCabinetH,
    widthZ: 2.15,
    doorMat: northDoorMat,
    tag: 'bazooka-climb-cabinet',
    populateInterior: (ix, minZ, maxZ, [y0, y1, y2]) => {
      // Bottom shelf: Oil jerrycan + beverage crate
      wb.placeBoxOn(0.32, 0.42, 0.24, ix, y0, minZ + 0.25, yellowCanMat, { castShadow: false, tier: 'detail' });
      wb.placeBoxOn(0.42, 0.34, 0.54, ix, y0, maxZ - 0.38, redBoxMat, { castShadow: false, tier: 'detail' });
      // Middle shelf: Red metal toolbox + stacked burger boxes + blue cleaner bottle
      wb.placeBoxOn(0.28, 0.22, 0.5, ix, y1, minZ + 0.36, redBoxMat, { castShadow: false, tier: 'detail' });
      wb.placeBoxOn(0.38, 0.26, 0.48, ix, y1, (minZ + maxZ) * 0.5 + 0.12, cardboardMat, { castShadow: false, tier: 'detail' });
      wb.placeBoxOn(0.14, 0.3, 0.14, ix, y1, maxZ - 0.18, blueBottleMat, { castShadow: false, tier: 'detail' });
      // Top shelf: Paper towel rolls & sauce tubs
      for (let r = 0; r < 3; r++) {
        wb.placeBoxOn(0.2, 0.28, 0.2, ix, y2, minZ + 0.22 + r * 0.28, whiteMat, { castShadow: false, tier: 'detail' });
      }
      wb.placeBoxOn(0.36, 0.32, 0.44, ix, y2, maxZ - 0.36, yellowCanMat, { castShadow: false, tier: 'detail' });
    },
  });

  // 2. South Emergency Steel Cabinet (1.85 m tall, right beside North Cabinet & Manager's Desk)
  buildCabinet({
    id: 'bazooka-cab-south',
    name: 'Stahlschrank',
    cx: shelfX,
    cz: southCabinetZ,
    depthX: 0.84,
    height: southCabinetH,
    widthZ: 2.15,
    doorMat: southDoorMat,
    tag: 'bazooka-climb-cabinet-south',
    populateInterior: (ix, minZ, maxZ, [y0, y1, y2]) => {
      // Bottom shelf: Heavy military-green utility/ammo tin + cardboard supply box
      wb.placeBoxOn(0.34, 0.28, 0.52, ix, y0, minZ + 0.36, greenTinMat, { castShadow: false, tier: 'detail' });
      wb.placeBoxOn(0.44, 0.34, 0.62, ix, y0, maxZ - 0.42, cardboardMat, { castShadow: false, tier: 'detail' });
      // Middle shelf: White First-Aid Medkit with red cross + black flashlight
      wb.placeBoxOn(0.3, 0.24, 0.42, ix, y1, minZ + 0.34, whiteMat, { castShadow: false, tier: 'detail' });
      wb.addBox(0.03, 0.14, 0.04, ix + 0.16, y1 + 0.12, minZ + 0.34, redBoxMat, { castShadow: false, tier: 'detail' });
      wb.addBox(0.03, 0.04, 0.14, ix + 0.16, y1 + 0.12, minZ + 0.34, redBoxMat, { castShadow: false, tier: 'detail' });
      wb.placeBoxOn(0.28, 0.1, 0.32, ix, y1, maxZ - 0.34, mats.darkMetal, { castShadow: false, tier: 'detail' });
      // Top shelf: Canned food rows + blue water jug
      for (let c = 0; c < 4; c++) {
        wb.placeBoxOn(0.14, 0.18, 0.14, ix, y2, minZ + 0.18 + c * 0.2, redBoxMat, { castShadow: false, tier: 'detail' });
      }
      wb.placeBoxOn(0.3, 0.36, 0.3, ix, y2, maxZ - 0.28, blueBottleMat, { castShadow: false, tier: 'detail' });
    },
  });

  return {
    setCabinetOpen(id: string, open: boolean, immediate = false): void {
      for (let i = 0; i < cabinets.length; i++) {
        const cab = cabinets[i];
        if (cab.id !== id) continue;
        cab.open = open;
        if (immediate) {
          cab.openAmount = open ? 1 : 0;
          const angle = cab.openAmount * 1.82;
          cab.leftPivot.rotation.y = angle;
          cab.rightPivot.rotation.y = -angle;
        }
        break;
      }
    },
    setOnCabinetToggled(cb): void {
      onCabinetToggled = cb;
    },
    update(dt: number): void {
      const step = Math.min(1, dt * 6.0);
      for (let i = 0; i < cabinets.length; i++) {
        const cab = cabinets[i];
        const target = cab.open ? 1 : 0;
        if (Math.abs(target - cab.openAmount) < 0.001) continue;
        cab.openAmount += (target - cab.openAmount) * step;
        const angle = cab.openAmount * 1.82; // ~104 deg outward swing (+X)
        cab.leftPivot.rotation.y = angle;
        cab.rightPivot.rotation.y = -angle;
      }
    },
  };
}
