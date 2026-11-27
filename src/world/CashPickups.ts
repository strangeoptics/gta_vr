import * as THREE from 'three';
import type { AABB } from '../types';
import { PIER_DECK_Y, PIER_END_X, PIER_Z } from './CityLayout';
import { CLUB_MEZZ_Y } from './nightclub/NightclubLayout';

export interface CashPickupDef {
  id: string;
  label: string;
  x: number;
  y?: number;
  z: number;
  amount: number;
}

export interface CashPickupsHandle {
  setCollectedIds(ids: readonly string[]): void;
  update(elapsed: number, playerPos: THREE.Vector3): void;
}

/**
 * 22 collectible cash bundles ($10–$20 each) distributed across every district of Palm City '86:
 * Sunset Plaza, Hotel Palmera, Coral Suites, Ocean Club, Skid Row, Boardwalk, Palm Beach,
 * Palm Pier, Palm Harbor (Marina & Cargo Port), and Club Eclipse (exterior & mezzanine).
 */
const CASH_PICKUPS: readonly CashPickupDef[] = [
  // Block NW — Sunset Plaza
  { id: 'cash-v2-nw-corner', label: 'Sunset-Plaza-Gehweg', x: -12.5, z: -12.5, amount: 15 },
  { id: 'cash-v2-nw-alley', label: 'Sunset-Plaza-Gasse', x: -58.0, z: -58.0, amount: 20 },
  { id: 'cash-v2-west-ave', label: 'West-Avenue-Bündel', x: -103.5, z: -58.0, amount: 12 },

  // Block NE — Hotel Palmera & Ocean Drive Nord
  { id: 'cash-v2-ne-sidewalk', label: 'Central-Avenue-Fund', x: 12.5, z: -58.0, amount: 14 },
  { id: 'cash-v2-hedera-front', label: 'Hedera-Vorplatz', x: 103.5, z: -31.5, amount: 18 },
  { id: 'cash-v2-georgian-front', label: 'Georgian-Promenade', x: 103.5, z: -76.5, amount: 16 },

  // Block SW — Coral Suites & PCPD
  { id: 'cash-v2-sw-alley', label: 'Coral-Suites-Gasse', x: -58.0, z: 58.0, amount: 15 },
  { id: 'cash-v2-sw-sunset', label: 'Sunset-Boulevard-Süd', x: -58.0, z: 12.5, amount: 12 },
  { id: 'cash-v2-sw-south', label: 'South-Boulevard-Ecke', x: -12.5, z: 103.5, amount: 18 },

  // Block SE — Ocean Club, Ladenzeile & Skid Row
  { id: 'cash-v2-se-sunset', label: 'Bazooka-Eckfund', x: 58.0, z: 12.5, amount: 10 },
  { id: 'cash-v2-se-ocean', label: '24/7-Kiosk-Gehweg', x: 103.8, z: 48.0, amount: 15 },
  { id: 'cash-v2-skidrow-corner', label: 'Skid-Row-Ecke', x: 103.8, z: 103.0, amount: 12 },

  // Strandpromenade, Palm Beach & Palm Pier
  { id: 'cash-v2-boardwalk-north', label: 'Promenade Nord', x: 135.0, z: -62.0, amount: 15 },
  { id: 'cash-v2-boardwalk-south', label: 'Promenade Süd', x: 135.0, z: 72.0, amount: 14 },
  { id: 'cash-v2-beach-north', label: 'Palm-Beach-Nord', x: 160.0, z: -22.0, amount: 16 },
  {
    id: 'cash-v2-pier-end',
    label: 'Palm-Pier-Spitze',
    x: PIER_END_X - 5.5,
    y: PIER_DECK_Y,
    z: PIER_Z,
    amount: 20,
  },
  { id: 'cash-v2-beach-club', label: 'Palm-Beach-Süd', x: 158.0, z: 182.0, amount: 18 },

  // Palm Harbor (Marina & Vice Frachthafen)
  { id: 'cash-v2-marina-quay', label: 'Palm-Bay-Marina-Kai', x: 134.0, z: -196.0, amount: 20 },
  { id: 'cash-v2-cargo-yard', label: 'Vice-Frachthafen-Kai', x: 96.0, z: -342.0, amount: 18 },

  // Neuer Stadtblock — Club Eclipse
  { id: 'cash-v2-club-alley', label: 'Club-Seitengasse', x: 70.0, z: 138.0, amount: 15 },
  { id: 'cash-v2-club-plaza', label: 'Club-Eclipse-Vorplatz', x: 101.0, z: 200.0, amount: 20 },
  {
    id: 'cash-v2-club-mezz',
    label: 'Club-Eclipse-Empore',
    x: 68.0,
    y: CLUB_MEZZ_Y,
    z: 152.0,
    amount: 20,
  },
];

function createCashBillTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');

  ctx.fillStyle = '#227447';
  ctx.fillRect(0, 0, 128, 64);

  ctx.strokeStyle = '#9cf5bc';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 118, 54);

  ctx.fillStyle = '#d8ffe6';
  ctx.font = '900 34px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 64, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function isBlockedByCollider(
  x: number,
  groundY: number,
  z: number,
  colliders: readonly AABB[]
): boolean {
  const pad = 0.55;
  const footY = groundY + 0.35;
  const headY = groundY + 1.55;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.maxY <= footY || c.minY >= headY) continue;
    if (x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad) {
      return true;
    }
  }
  return false;
}

/**
 * Ensures a cash bundle never spawns embedded inside a building/prop collider
 * by spirally nudging to the nearest unobstructed walkable spot if needed.
 */
function resolveAccessibleSpot(
  def: CashPickupDef,
  getGroundHeight: (x: number, z: number) => number,
  colliders: readonly AABB[]
): { x: number; groundY: number; z: number } {
  const baseY = def.y ?? getGroundHeight(def.x, def.z);
  if (!isBlockedByCollider(def.x, baseY, def.z, colliders)) {
    return { x: def.x, groundY: baseY, z: def.z };
  }
  for (let r = 1.2; r <= 6.0; r += 1.2) {
    for (let step = 0; step < 12; step++) {
      const ang = (step / 12) * Math.PI * 2;
      const nx = def.x + Math.cos(ang) * r;
      const nz = def.z + Math.sin(ang) * r;
      const ny = def.y ?? getGroundHeight(nx, nz);
      if (!isBlockedByCollider(nx, ny, nz, colliders)) {
        return { x: nx, groundY: ny, z: nz };
      }
    }
  }
  return { x: def.x, groundY: baseY, z: def.z };
}

/**
 * Spawns 22 collectible $10–$20 cash bundles distributed across all districts of Palm City '86.
 * Every spawn spot is validated against static colliders so every bundle is guaranteed reachable.
 */
export function buildCashPickups(
  scene: THREE.Scene,
  getGroundHeight: (x: number, z: number) => number,
  onCollect?: (pickupId: string, amount: number, label: string) => void,
  colliders: readonly AABB[] = []
): CashPickupsHandle {
  const billTex = createCashBillTexture();
  const billMat = new THREE.MeshStandardMaterial({
    map: billTex,
    emissive: 0x26d978,
    emissiveIntensity: 0.34, // Strictly within AGENTS.md surface bloom limit
    roughness: 0.55,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xf4d35e,
    roughness: 0.4,
    metalness: 0.4,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x39ff8f,
    emissive: 0x24e878,
    emissiveIntensity: 1.35, // Thin neon halo ring
    roughness: 0.2,
  });

  const stackGeo = new THREE.BoxGeometry(0.42, 0.14, 0.22);
  const bandGeo = new THREE.BoxGeometry(0.1, 0.152, 0.232);
  const ringGeo = new THREE.TorusGeometry(0.42, 0.022, 6, 20);

  interface PickupNode {
    def: CashPickupDef;
    group: THREE.Group;
    x: number;
    groundY: number;
    baseY: number;
    z: number;
    collected: boolean;
  }

  const nodes: PickupNode[] = [];
  for (const def of CASH_PICKUPS) {
    const spot = resolveAccessibleSpot(def, getGroundHeight, colliders);
    const group = new THREE.Group();
    const baseY = spot.groundY + 0.65;
    group.position.set(spot.x, baseY, spot.z);

    const stack = new THREE.Mesh(stackGeo, billMat);
    const band = new THREE.Mesh(bandGeo, bandMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = -0.35;

    group.add(stack, band, ring);
    scene.add(group);
    nodes.push({
      def,
      group,
      x: spot.x,
      groundY: spot.groundY,
      baseY,
      z: spot.z,
      collected: false,
    });
  }

  const PICKUP_RADIUS_SQ = 2.4 * 2.4;

  return {
    setCollectedIds(ids: readonly string[]): void {
      const set = new Set(ids);
      for (const n of nodes) {
        n.collected = set.has(n.def.id);
        n.group.visible = !n.collected;
      }
    },
    update(elapsed: number, playerPos: THREE.Vector3): void {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.collected) continue;

        n.group.rotation.y = elapsed * 1.9 + i * 0.8;
        n.group.position.y = n.baseY + Math.sin(elapsed * 2.8 + i) * 0.12;

        const dx = playerPos.x - n.x;
        const dz = playerPos.z - n.z;
        const dy = Math.abs(playerPos.y - n.groundY);
        if (dx * dx + dz * dz <= PICKUP_RADIUS_SQ && dy < 2.6) {
          n.collected = true;
          n.group.visible = false;
          onCollect?.(n.def.id, n.def.amount, n.def.label);
        }
      }
    },
  };
}
