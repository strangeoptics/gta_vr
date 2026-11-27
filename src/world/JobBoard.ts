import * as THREE from 'three';
import type { AABB, ShopHooks, WorldInteractable } from '../types';
import { SIDEWALK_HEIGHT } from './CityLayout';
import { WorldBuilder } from './kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from './kit/MaterialLibrary';
import type { BazookaCookingService } from './bazooka/BazookaCookingService';

export interface JobBoardContext {
  scene: THREE.Scene;
  colliders: AABB[];
  solidVehicleColliders: AABB[];
  worldMeshes: THREE.Object3D[];
  interactables: WorldInteractable[];
  shopHooks?: ShopHooks;
  bazookaCooking?: BazookaCookingService;
}

export interface JobBoardHandle {
  update(elapsed: number, dt: number): void;
}

/** Exact wall-mount anchor at Miami Star NE corner (x ≈ 99.4..100, z ≈ 64). */
export const JOB_BOARD_WALL_X = 99.42;
export const JOB_BOARD_Z = 64.75;

function getJobBoardTexture(): THREE.CanvasTexture {
  return getCachedTexture('palmcity-job-board-v1', () => {
    const [c, ctx] = createCanvas(512, 384);

    // Warm corkboard background
    ctx.fillStyle = '#9c6e44';
    ctx.fillRect(0, 0, 512, 384);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 73) % 512;
      const y = (i * 41) % 384;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,205,0.1)' : 'rgba(55,32,16,0.14)';
      ctx.fillRect(x, y, 3, 2);
    }

    // Header strip: ARBEITSMARKT / STELLENANZEIGEN
    ctx.fillStyle = '#18191f';
    ctx.fillRect(14, 12, 484, 52);
    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 14, 480, 48);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 26px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STELLENANZEIGEN · ARBEIT', 256, 39);

    // Main highlighted flyer: BAZOOKA IMBISS JOB
    ctx.save();
    ctx.translate(162, 212);
    ctx.rotate(-0.025);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-132, -124, 264, 248);
    ctx.strokeStyle = '#18191d';
    ctx.lineWidth = 5;
    ctx.strokeRect(-128, -120, 256, 240);

    // Flyer top black/yellow Bazooka header
    ctx.fillStyle = '#141518';
    ctx.fillRect(-124, -116, 248, 52);
    ctx.fillStyle = '#f5d428';
    ctx.font = '900 32px Impact, "Arial Black", sans-serif';
    ctx.fillText('BAZOOKA', 0, -90);

    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.fillText('AUSHILFE GESUCHT!', 0, -40);

    ctx.fillStyle = '#18191d';
    ctx.font = '700 17px "Segoe UI", sans-serif';
    ctx.fillText('Küche & Ausgabefenster', 0, -8);
    ctx.fillText('Sofortstart · Keine Erfahrung', 0, 18);

    // Pay badge
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-98, 38, 196, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText('LOHN: $85 / SCHICHT', 0, 59);

    ctx.fillStyle = '#334155';
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.fillText('Ocean Drive · Ecke Sunset Blvd', 0, 100);

    // Red pushpin
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, -112, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Secondary atmospheric pinned note #1 (top-right)
    ctx.save();
    ctx.translate(400, 145);
    ctx.rotate(0.05);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-84, -56, 168, 112);
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 2;
    ctx.strokeRect(-84, -56, 168, 112);
    ctx.fillStyle = '#0c4a6e';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('STRAND-SERVICE', 0, -24);
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText('Liegen aufstellen', 0, 2);
    ctx.fillText('(Bald verfügbar)', 0, 24);
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(0, -48, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Secondary atmospheric pinned note #2 (bottom-right)
    ctx.save();
    ctx.translate(398, 286);
    ctx.rotate(-0.04);
    ctx.fillStyle = '#fce7f3';
    ctx.fillRect(-84, -54, 168, 108);
    ctx.strokeStyle = '#be185d';
    ctx.lineWidth = 2;
    ctx.strokeRect(-84, -54, 168, 108);
    ctx.fillStyle = '#831843';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('KURIERFAHRER', 0, -22);
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText('Eigener Wagen nötig', 0, 4);
    ctx.fillText('(Bald verfügbar)', 0, 26);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(0, -46, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    return makeCanvasTexture(c);
  });
}

/**
 * Builds the wall-mounted job bulletin board ("Schwarzes Brett — Arbeitsmarkt")
 * on the house wall at x ≈ 99.4..100, z ≈ 64, offering a playable shift job at Bazooka Imbiss.
 */
export function buildJobBoard(ctx: JobBoardContext): JobBoardHandle {
  const wb = new WorldBuilder(ctx, 'JobBoard');
  const baseY = SIDEWALK_HEIGHT;
  const boardX = JOB_BOARD_WALL_X;
  const boardZ = JOB_BOARD_Z;
  const boardCenterY = baseY + 1.65;

  const woodFrameMat = getSolidMaterial(0x4a2f1d, 0.76, 0.06);
  const darkMetalMat = getSolidMaterial(0x23262e, 0.52, 0.55);
  const boardFaceMat = new THREE.MeshStandardMaterial({
    map: getJobBoardTexture(),
    roughness: 0.72,
    metalness: 0.02,
  });
  const warmLightBarMat = createNeonMaterial(0xffe4a8, 1.35);

  // Outer wooden cabinet frame mounted flush to the east house wall (+X facing sidewalk)
  wb.addBox(0.1, 1.34, 1.74, boardX + 0.05, boardCenterY, boardZ, woodFrameMat, {
    castShadow: true,
    receiveShadow: true,
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Recessed corkboard & flyers face (+X proud of frame to prevent Z-fighting)
  wb.addBox(0.03, 1.18, 1.58, boardX + 0.11, boardCenterY, boardZ, boardFaceMat, {
    castShadow: false,
    receiveShadow: true,
    collidePlayer: false,
    collideVehicle: false,
    cameraBlock: false,
  });

  // Small protective rain hood & thin warm lamp tube above the board
  wb.addBox(0.28, 0.08, 1.82, boardX + 0.14, boardCenterY + 0.71, boardZ, darkMetalMat, {
    castShadow: true,
    receiveShadow: true,
  });
  wb.addBox(0.05, 0.05, 1.44, boardX + 0.2, boardCenterY + 0.65, boardZ, warmLightBarMat, {
    castShadow: false,
    receiveShadow: false,
  });

  wb.flush();

  const cooking = ctx.bazookaCooking;

  // Bulletin Board Interactable at x ≈ 100, z ≈ 64.75 (unlocks Bazooka North staff door & shift)
  ctx.interactables.push({
    id: 'job-board-bazooka',
    label: '[F] Stellenanzeigen — Küchen-Job im Bazooka annehmen',
    getLabel: () => {
      if (cooking) {
        const st = cooking.getState();
        if (st === 'JobAccepted' || st === 'ShiftActive') {
          return '[F] Bazooka-Job vorzeitig kündigen / abbrechen';
        }
        if (st === 'Cooldown') {
          const secs = Math.max(1, Math.ceil(cooking.getCooldownRemaining()));
          return `⏳ Nächste Bazooka-Schicht verfügbar in ${secs}s`;
        }
      }
      return '[F] Stellenanzeigen — Burger-Job im Bazooka Imbiss annehmen';
    },
    position: new THREE.Vector3(boardX + 0.85, baseY + 1.1, boardZ),
    radius: 2.8,
    onInteract: () => {
      if (cooking) {
        const res = cooking.isJobActive() ? cooking.cancelJob() : cooking.acceptJobFromBoard();
        ctx.shopHooks?.onBazookaAction?.(res);
      } else {
        ctx.shopHooks?.onJobNotice?.('📋 Aktuell sind keine Stellenanzeigen aktiv.');
      }
    },
  });

  return {
    update(_elapsed: number, _dt: number): void {
      // BazookaCookingService is ticked by StorefrontBlock's kitchen controller
    },
  };
}
