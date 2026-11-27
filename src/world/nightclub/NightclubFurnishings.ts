import * as THREE from 'three';
import type { AABB, WorldInteractable } from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import {
  CLUB_FLOOR_Y,
  CLUB_MEZZ_Y,
  CLUB_STAGE_Y,
  OFFICE_MIN_X,
  OFFICE_MIN_Z,
  RESTROOM_MIN_X,
  VESTIBULE_MIN_Z,
} from './NightclubLayout';

function getNeonLabelTexture(key: string, text: string, accentHex: string): THREE.CanvasTexture {
  return getCachedTexture(`club-label-${key}`, () => {
    const [c, ctx] = createCanvas(512, 128);
    ctx.fillStyle = '#090812';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#f8ffff';
    ctx.fillText(text, 256, 66);
    return makeCanvasTexture(c);
  });
}

function addNeonSignBox(
  parent: THREE.Group,
  key: string,
  text: string,
  accentHex: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY = 0
): void {
  const tex = getNeonLabelTexture(key, text, accentHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.45,
    roughness: 0.28,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
}

/**
 * Adds high-detail interior furnishings & decor to Club Eclipse:
 * - Cloakroom (Garderobe) with coat racks, 14 hanging 80s jackets, ticket cubbies & full-length mirror
 * - Main Bar taps, cash register, cocktail glass stacks, hanging rack & high-top tables
 * - Dancefloor palm planters, cocktail tables, DJ fog machines & vinyl crates
 * - Restroom sinks, faucets, hand dryers, stall doors & WC sign
 * - Mezzanine lighting console, VIP velvet rugs, pillows & golden champagne towers
 * - Manager's Office executive chair, filing cabinets, coffee machine & EXIT sign
 */
export function buildNightclubFurnishings(
  ctx: BuildKitContext,
  interiorGroup: THREE.Group,
  interactables?: WorldInteractable[]
): void {
  const wb = new WorldBuilder(ctx, 'Nightclub:Furnishings');
  interiorGroup.add(wb.group);

  const chromeMat = getSolidMaterial(0xd4dce6, 0.24, 0.88);
  const darkMetal = getSolidMaterial(0x181a24, 0.38, 0.78);
  const goldMat = getSolidMaterial(0xdca849, 0.26, 0.86);
  const woodMat = getSolidMaterial(0x2a1c26, 0.52, 0.08);
  const ceramicMat = getSolidMaterial(0xe5edf2, 0.28, 0.05);
  const foliageMat = getSolidMaterial(0x236b46, 0.72, 0.04);
  const rugMat = getSolidMaterial(0x3b0f2c, 0.9, 0.02);
  const pillowMat = getSolidMaterial(0xd946ef, 0.75, 0.04);
  const pillowGold = getSolidMaterial(0xf59e0b, 0.75, 0.04);
  const neonCyan = createNeonMaterial(0x2cf6ff, 1.75);
  const neonMagenta = createNeonMaterial(0xff2ea6, 1.75);
  const neonAmber = createNeonMaterial(0xffa947, 1.55);
  const neonGreen = createNeonMaterial(0x22c55e, 1.65);

  // ============================================================================
  // 1. GARDEROBE (Cloakroom right after the entrance in the Vestibule)
  // ============================================================================
  addNeonSignBox(
    wb.group,
    'garderobe',
    'GARDEROBE',
    '#ff2ea6',
    3.2,
    0.72,
    87.5,
    CLUB_FLOOR_Y + 2.75,
    VESTIBULE_MIN_Z + 0.24,
    0
  );

  // Chrome coat rail + hanging colorful 80s jackets/coats behind the cloakroom counter
  wb.placeBoxOn(4.2, 0.05, 0.05, 87.5, CLUB_FLOOR_Y + 1.85, VESTIBULE_MIN_Z + 0.55, chromeMat);
  for (const px of [85.45, 89.55]) {
    wb.placeBoxOn(0.06, 1.9, 0.06, px, CLUB_FLOOR_Y, VESTIBULE_MIN_Z + 0.55, chromeMat);
  }
  const jacketColors = [
    0x18181b, 0xff3e9d, 0x2cf6ff, 0x7c2d12, 0xf8fafc, 0x312e81, 0xbe123c,
    0x1e293b, 0xf59e0b, 0x14532d, 0x6b21a8, 0x334155, 0xdb2777, 0x0f766e,
  ];
  for (let i = 0; i < jacketColors.length; i++) {
    const jx = 85.7 + i * 0.28;
    const jMat = getSolidMaterial(jacketColors[i], 0.65, 0.08);
    // Coat hanger hook + draped jacket shoulders/body
    wb.placeBoxOn(0.03, 0.14, 0.03, jx, CLUB_FLOOR_Y + 1.72, VESTIBULE_MIN_Z + 0.55, chromeMat);
    wb.placeBoxOn(0.2, 0.72, 0.34, jx, CLUB_FLOOR_Y + 1.0, VESTIBULE_MIN_Z + 0.55, jMat);
  }

  // Numbered ticket cubby shelf + brass service bell on cloakroom counter
  wb.placeBoxOn(1.1, 0.42, 0.32, 85.8, CLUB_FLOOR_Y + 1.08, 170.3, woodMat);
  wb.placeBoxOn(0.14, 0.08, 0.14, 88.8, CLUB_FLOOR_Y + 1.08, 170.5, goldMat);

  // Full-length illuminated dressing mirror on East Vestibule wall (x = 91.1, z = 171.2)
  wb.placeBoxOn(0.08, 2.2, 1.15, 91.12, CLUB_FLOOR_Y + 0.25, 171.2, darkMetal);
  wb.placeBoxOn(0.04, 2.05, 1.0, 91.06, CLUB_FLOOR_Y + 0.32, 171.2, chromeMat);
  wb.placeBoxOn(0.05, 2.1, 0.05, 91.06, CLUB_FLOOR_Y + 0.3, 170.64, neonAmber);
  wb.placeBoxOn(0.05, 2.1, 0.05, 91.06, CLUB_FLOOR_Y + 0.3, 171.76, neonAmber);

  // ============================================================================
  // 2. MAIN BAR & LOUNGE FURNISHINGS (Ground Floor South & North Alcoves)
  // ============================================================================
  addNeonSignBox(
    wb.group,
    'bar-drinks',
    'BAR · DRINKS $25',
    '#2cf6ff',
    4.6,
    0.82,
    69.5,
    CLUB_FLOOR_Y + 3.65,
    202.7,
    Math.PI
  );

  // Chrome 3-tap draft beer tower, cocktail shaker & retro cash register on Main Bar
  wb.placeBoxOn(0.42, 0.48, 0.22, 66.5, CLUB_FLOOR_Y + 1.12, 197.6, chromeMat);
  for (const tx of [-0.14, 0, 0.14]) {
    wb.placeBoxOn(0.04, 0.18, 0.06, 66.5 + tx, CLUB_FLOOR_Y + 1.54, 197.45, goldMat);
  }
  // Retro cash register with green glowing display
  wb.placeBoxOn(0.52, 0.32, 0.42, 72.8, CLUB_FLOOR_Y + 1.12, 197.6, darkMetal);
  wb.placeBoxOn(0.32, 0.12, 0.06, 72.8, CLUB_FLOOR_Y + 1.44, 197.42, neonGreen);
  // Overhead hanging glass rack above the bar
  wb.placeBoxOn(12.0, 0.12, 0.9, 69.5, CLUB_FLOOR_Y + 3.15, 197.6, darkMetal);
  for (const rx of [64.2, 69.5, 74.8]) {
    wb.placeBoxOn(0.06, 1.0, 0.06, rx, CLUB_FLOOR_Y + 3.25, 197.6, chromeMat);
  }

  // 6 Illuminated Cocktail High-Top Tables around the Dancefloor & Bar perimeter
  const highTopSpots: Array<[number, number]> = [
    [74.2, 166.0], [74.2, 171.5], [74.2, 178.5], [74.2, 184.0],
    [60.0, 192.2], [74.5, 192.2],
  ];
  for (let i = 0; i < highTopSpots.length; i++) {
    const [tx, tz] = highTopSpots[i];
    wb.placeBoxOn(0.46, 0.06, 0.46, tx, CLUB_FLOOR_Y, tz, darkMetal);
    wb.placeBoxOn(0.1, 1.02, 0.1, tx, CLUB_FLOOR_Y + 0.06, tz, chromeMat);
    wb.placeBoxOn(0.76, 0.07, 0.76, tx, CLUB_FLOOR_Y + 1.08, tz, darkMetal, {
      collidePlayer: true,
      tag: 'club-hightop',
    });
    wb.placeBoxOn(0.22, 0.03, 0.22, tx, CLUB_FLOOR_Y + 1.15, tz, i % 2 === 0 ? neonCyan : neonMagenta);
  }

  // 6 Art-Deco Illuminated Palm Planters framing the Dancefloor & Vestibule exit
  const planterSpots: Array<[number, number]> = [
    [53.2, 161.2], [53.2, 188.8], [82.6, 165.0], [82.6, 185.0], [54.5, 148.5], [79.5, 199.5],
  ];
  for (const [px, pz] of planterSpots) {
    wb.placeBoxOn(0.86, 0.88, 0.86, px, CLUB_FLOOR_Y, pz, darkMetal, {
      collidePlayer: true,
      tag: 'club-planter',
    });
    wb.placeBoxOn(0.88, 0.06, 0.88, px, CLUB_FLOOR_Y + 0.84, pz, neonCyan);
    // Stylized multi-tiered indoor palm fronds
    wb.placeBoxOn(0.16, 1.15, 0.16, px, CLUB_FLOOR_Y + 0.88, pz, woodMat);
    wb.placeBoxOn(1.15, 0.26, 0.34, px, CLUB_FLOOR_Y + 1.95, pz, foliageMat);
    wb.placeBoxOn(0.34, 0.26, 1.15, px, CLUB_FLOOR_Y + 2.08, pz, foliageMat);
    wb.placeBoxOn(0.82, 0.22, 0.82, px, CLUB_FLOOR_Y + 2.24, pz, foliageMat);
  }

  // DJ Stage Extras: 2 Floor Fog Machines, Monitor Wedges & Vinyl Crates
  for (const fz of [169.5, 180.5]) {
    wb.placeBoxOn(0.54, 0.28, 0.42, 51.0, CLUB_STAGE_Y, fz, darkMetal);
    wb.placeBoxOn(0.12, 0.08, 0.18, 51.28, CLUB_STAGE_Y + 0.1, fz, neonCyan);
  }
  // Vinyl record crates behind DJ
  for (const vz of [172.2, 177.8]) {
    wb.placeBoxOn(0.48, 0.42, 0.48, 47.4, CLUB_STAGE_Y, vz, woodMat);
  }

  // ============================================================================
  // 3. RESTROOMS DETAILS (WC Neon Sign, Sinks, Faucets, Hand Dryers, Stall Doors)
  // ============================================================================
  addNeonSignBox(
    wb.group,
    'wc-sign',
    'WC',
    '#2cf6ff',
    1.25,
    0.58,
    RESTROOM_MIN_X - 0.14,
    CLUB_FLOOR_Y + 2.95,
    159.0,
    -Math.PI * 0.5
  );
  // 3 Porcelain sinks + chrome faucets along East vanity
  for (const sz of [153.2, 155.5, 157.8]) {
    wb.placeBoxOn(0.56, 0.14, 0.62, 90.15, CLUB_FLOOR_Y + 0.9, sz, ceramicMat);
    wb.placeBoxOn(0.12, 0.18, 0.06, 90.48, CLUB_FLOOR_Y + 0.96, sz, chromeMat);
  }
  // Wall hand dryer & trash bin
  wb.placeBoxOn(0.24, 0.36, 0.32, 90.75, CLUB_FLOOR_Y + 1.25, 160.4, chromeMat);
  wb.placeBoxOn(0.42, 0.68, 0.42, 89.8, CLUB_FLOOR_Y, 160.4, darkMetal);
  // Stall doors with chrome handles
  for (let i = 0; i < 3; i++) {
    wb.placeBoxOn(2.3, 1.9, 0.08, 79.5 + i * 2.6, CLUB_FLOOR_Y + 0.2, 151.0, darkMetal);
    wb.placeBoxOn(0.08, 0.14, 0.12, 80.35 + i * 2.6, CLUB_FLOOR_Y + 1.05, 151.05, chromeMat);
  }

  // ============================================================================
  // 4. MEZZANINE & VIP LOUNGE FURNISHINGS (y = CLUB_MEZZ_Y = 4.64)
  // ============================================================================
  // Plush VIP Velvet Rugs (offset +0.02m above mezzanine floor -> 0 Z-fighting)
  for (const vz of [166.5, 175.0, 183.5]) {
    wb.placeBoxOn(5.2, 0.025, 6.2, 86.4, CLUB_MEZZ_Y + 0.02, vz, rugMat, {
      receiveShadow: false,
    });
    // Decorative pillows on VIP sofas
    wb.placeBoxOn(0.32, 0.32, 0.44, 88.2, CLUB_MEZZ_Y + 0.56, vz - 1.6, pillowMat);
    wb.placeBoxOn(0.32, 0.32, 0.44, 88.2, CLUB_MEZZ_Y + 0.56, vz + 1.6, pillowGold);
    // Golden Champagne Pyramid / Ice Stand beside each VIP table
    wb.placeBoxOn(0.34, 0.82, 0.34, 85.8, CLUB_MEZZ_Y, vz - 1.85, chromeMat);
    wb.placeBoxOn(0.42, 0.28, 0.42, 85.8, CLUB_MEZZ_Y + 0.82, vz - 1.85, goldMat);
  }

  // Mezzanine Lighting & Sound Control Console (North Mezzanine overlooking Main Floor, clear of stairs)
  wb.placeBoxOn(2.2, 1.05, 0.85, 69.0, CLUB_MEZZ_Y, 156.9, darkMetal, {
    collidePlayer: true,
    tag: 'club-light-console',
  });
  wb.placeBoxOn(1.8, 0.08, 0.52, 69.0, CLUB_MEZZ_Y + 1.06, 156.9, neonCyan);

  // Additional Mezzanine High-Top Cocktail Tables along South Gallery
  for (const mx of [63.0, 69.5, 75.0]) {
    wb.placeBoxOn(0.1, 1.02, 0.1, mx, CLUB_MEZZ_Y, 194.2, chromeMat);
    wb.placeBoxOn(0.76, 0.07, 0.76, mx, CLUB_MEZZ_Y + 1.02, 194.2, darkMetal, {
      collidePlayer: true,
      tag: 'club-mezz-hightop',
    });
    wb.placeBoxOn(0.2, 0.03, 0.2, mx, CLUB_MEZZ_Y + 1.09, 194.2, neonMagenta);
  }

  // ============================================================================
  // 5. MANAGER'S OFFICE & BACKSTAGE FURNISHINGS (NW Mezzanine)
  // ============================================================================
  // Executive leather swivel chair behind desk
  wb.placeBoxOn(0.68, 0.5, 0.68, 46.5, CLUB_MEZZ_Y, 148.0, darkMetal);
  wb.placeBoxOn(0.68, 0.78, 0.14, 46.5, CLUB_MEZZ_Y + 0.5, 147.7, woodMat);
  // Metal filing cabinets along North office wall
  for (const fx of [50.8, 51.7]) {
    wb.placeBoxOn(0.76, 1.42, 0.68, fx, CLUB_MEZZ_Y, OFFICE_MIN_Z + 0.5, darkMetal, {
      collidePlayer: true,
      tag: 'club-office-cabinet',
    });
  }
  // Mini-fridge & retro coffee maker in office
  wb.placeBoxOn(0.72, 1.05, 0.65, 53.6, CLUB_MEZZ_Y, OFFICE_MIN_Z + 0.5, ceramicMat, {
    collidePlayer: true,
    tag: 'club-office-fridge',
  });
  wb.placeBoxOn(0.32, 0.38, 0.28, 53.6, CLUB_MEZZ_Y + 1.05, OFFICE_MIN_Z + 0.5, darkMetal);
  // Green illuminated EXIT sign above Backstage Staircase
  addNeonSignBox(
    wb.group,
    'backstage-exit',
    'EXIT',
    '#22c55e',
    1.1,
    0.42,
    OFFICE_MIN_X + 4.0,
    CLUB_MEZZ_Y + 3.1,
    157.5,
    Math.PI
  );

  // Small collider guard for the Cloakroom rack behind counter
  const rackGuard: AABB = {
    minX: 85.2,
    maxX: 89.8,
    minY: CLUB_FLOOR_Y,
    maxY: CLUB_FLOOR_Y + 2.2,
    minZ: VESTIBULE_MIN_Z + 0.2,
    maxZ: VESTIBULE_MIN_Z + 0.85,
    tag: 'club-cloakroom-rack',
  };
  wb.addCollider(rackGuard);

  // ============================================================================
  // 6. INTERACTIVE SEAT TARGETS (Barstools, Lounge Booths & VIP Sofas)
  // ============================================================================
  if (interactables) {
    // 8 Main Bar Barstools (facing South toward bar & bartenders)
    let stoolIdx = 0;
    for (let bx = 62.5; bx <= 76.0; bx += 1.85) {
      interactables.push({
        id: `club-barstool-${stoolIdx++}`,
        label: '[F] Hinsetzen — Barhocker',
        position: new THREE.Vector3(bx, CLUB_FLOOR_Y + 0.75, 196.1),
        radius: 1.5,
        seat: {
          seatPosition: new THREE.Vector3(bx, CLUB_FLOOR_Y + 0.28, 196.1),
          facingYaw: 0, // Facing +Z (South toward Main Bar)
          exitPosition: new THREE.Vector3(bx, CLUB_FLOOR_Y, 194.9),
        },
      });
    }

    // 3 Ground-Floor North Leather Lounge Booths (facing South toward Dancefloor)
    const loungeXs = [60.0, 66.5, 72.5];
    loungeXs.forEach((lx, idx) => {
      interactables.push({
        id: `club-lounge-booth-${idx}`,
        label: '[F] Hinsetzen — Lounge-Sofa',
        position: new THREE.Vector3(lx, CLUB_FLOOR_Y + 0.65, 148.8),
        radius: 2.0,
        seat: {
          seatPosition: new THREE.Vector3(lx, CLUB_FLOOR_Y, 148.65),
          facingYaw: 0, // Facing +Z (South toward table & Main Floor)
          lateralHalfWidth: 1.2,
          exitPosition: new THREE.Vector3(lx, CLUB_FLOOR_Y, 149.4),
        },
      });
    });

    // 3 Mezzanine VIP Velvet Sofas (facing West overlooking Main Floor & DJ!)
    const vipZs = [166.5, 175.0, 183.5];
    vipZs.forEach((vz, idx) => {
      interactables.push({
        id: `club-vip-sofa-${idx}`,
        label: '[F] Hinsetzen — VIP-Sofa',
        position: new THREE.Vector3(88.2, CLUB_MEZZ_Y + 0.7, vz),
        radius: 2.3,
        seat: {
          seatPosition: new THREE.Vector3(88.35, CLUB_MEZZ_Y, vz),
          facingYaw: -Math.PI * 0.5, // Facing -X (West toward Dancefloor & DJ)
          lateralHalfWidth: 1.6,
          exitPosition: new THREE.Vector3(87.2, CLUB_MEZZ_Y, vz),
        },
      });
    });
  }

  wb.flush();
}
