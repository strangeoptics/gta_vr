import * as THREE from 'three';
import type { WorldInteractable } from '../../types';
import {
  PIER_DECK_Y,
  PIER_END_X,
  PIER_PLATFORM_HALF_WIDTH,
  PIER_PLATFORM_LENGTH,
  PIER_Z,
} from '../CityLayout';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import { createCanvas, createNeonMaterial, getSolidMaterial } from '../kit/MaterialLibrary';
import type { FishingHooks } from './FishingCatalog';
import { FishingController, type FishingSpotSpec } from './FishingController';

export interface PalmPierFishingContext extends BuildKitContext {
  interactables: WorldInteractable[];
  fishingHooks?: FishingHooks;
}

export interface PalmPierFishingHandle {
  readonly controller: FishingController;
  readonly root: THREE.Group;
  setHooks(hooks: FishingHooks): void;
  refreshScoreboard(): void;
  update(elapsed: number, dt: number, actionDown: boolean): void;
  dispose(): void;
}

class PierCatchBoard {
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    const [canvas, ctx] = createCanvas(512, 256);
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 2;
    this.redraw(0, 'Noch kein Rekord', 0, 0);
  }

  public redraw(
    sessionCatches: number,
    biggestLabel: string,
    basketCount: number,
    basketValue: number
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0d1b2a';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#2cf6ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#ff5db1';
    ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("PALM PIER '86 — ANGEL-TAFEL", 256, 48);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Verkauf: Bazooka (+20 % Fisch) · Hafen (+25 % Raritäten)', 256, 80);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#2cf6ff';
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Fänge heute: ${sessionCatches}`, 32, 130);

    ctx.fillStyle = '#fde047';
    ctx.fillText(`Fangkorb: ${basketCount} Teile ($${basketValue})`, 32, 168);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Rekord: ${biggestLabel.slice(0, 34)}`, 32, 212);

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

/**
 * Builds the Palm Pier Bait & Tackle station, live catch scoreboard, and 3 ocean-facing
 * fishing spots along the end platform railings (x ∈ [244, 256], z ∈ [26.6, 41.4]).
 */
export function buildPalmPierFishing(ctx: PalmPierFishingContext): PalmPierFishingHandle {
  const wb = new WorldBuilder(ctx, 'PalmPierFishing');
  const board = new PierCatchBoard();
  let currentHooks: FishingHooks | undefined = ctx.fishingHooks;

  const refreshBoard = (): void => {
    const stats = controller.getScoreboardStats();
    const basket = currentHooks?.getBasketSummary();
    board.redraw(
      stats.catches,
      stats.biggestLabel,
      basket?.totalCount ?? 0,
      basket?.baseTotal ?? 0
    );
  };

  const controller = new FishingController(currentHooks, refreshBoard);
  wb.group.add(controller.dynamicRoot);

  const platformStartX = PIER_END_X - PIER_PLATFORM_LENGTH; // 244
  const platNorthZ = PIER_Z - (PIER_PLATFORM_HALF_WIDTH - 0.08); // 26.68
  const platSouthZ = PIER_Z + (PIER_PLATFORM_HALF_WIDTH - 0.08); // 41.32
  const platEastX = PIER_END_X - 0.08; // 255.92

  const woodMat = getSolidMaterial(0x6b4730, 0.86, 0.04);
  const darkWoodMat = getSolidMaterial(0x473022, 0.88, 0.03);
  const bucketMat = getSolidMaterial(0xf1f5f9, 0.45, 0.05);
  const redBoxMat = getSolidMaterial(0xdc2626, 0.42, 0.12);
  const tealRodMat = getSolidMaterial(0x14b8a6, 0.36, 0.25);
  const chromeMat = getSolidMaterial(0xdbe4f0, 0.28, 0.82);
  const neonCyanMat = createNeonMaterial(0x2cf6ff, 1.38);

  // =========================================================================
  // 1. Bait & Tackle Station + Live Scoreboard on NW corner of Pier Platform
  //    (x = 246.0, z = 27.9 — clear of benches at x = 250 and walkway entrance)
  // =========================================================================
  const stX = platformStartX + 2.0; // 246.0
  const stZ = platNorthZ + 1.15; // 27.83

  // Wooden rod rack & tackle table
  wb.placeBoxOn(1.55, 0.78, 0.68, stX, PIER_DECK_Y, stZ, woodMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'pier-tackle-table',
    tier: 'shell',
  });
  // Red tackle box & white bait bucket on table
  wb.placeBoxOn(0.42, 0.22, 0.26, stX - 0.36, PIER_DECK_Y + 0.78, stZ, redBoxMat, {
    castShadow: false,
    tag: 'pier-tackle-box',
    tier: 'detail',
  });
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.15, 0.12, 0.28, 10),
    bucketMat,
    stX + 0.36,
    PIER_DECK_Y + 0.78 + 0.14,
    stZ,
    { castShadow: false, tag: 'pier-bait-bucket', tier: 'detail' }
  );

  // 3 spare fishing rods leaning in the side rack
  for (let i = 0; i < 3; i++) {
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.01, 0.018, 2.05, 6),
      tealRodMat,
      stX + 0.92,
      PIER_DECK_Y + 1.02,
      stZ - 0.18 + i * 0.18,
      { rotZ: -0.14, castShadow: false, tag: 'pier-spare-rod', tier: 'detail' }
    );
  }

  // Live Scoreboard mounted cleanly behind the tackle station facing South (+Z toward walkway)
  const boardZ = stZ - 0.44;
  for (const px of [-0.72, 0.72]) {
    wb.placeBoxOn(0.1, 2.15, 0.1, stX + px, PIER_DECK_Y, boardZ, darkWoodMat, {
      castShadow: true,
      tag: 'pier-board-post',
      tier: 'shell',
    });
  }
  wb.placeBoxOn(1.72, 0.92, 0.1, stX, PIER_DECK_Y + 1.25, boardZ, darkWoodMat, {
    castShadow: true,
    cameraBlock: true,
    tag: 'pier-board-frame',
    tier: 'shell',
  });
  wb.addBox(1.68, 0.04, 0.06, stX, PIER_DECK_Y + 2.21, boardZ + 0.06, neonCyanMat, {
    castShadow: false,
    tag: 'pier-board-neon',
    tier: 'shell',
  });

  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.8),
    new THREE.MeshBasicMaterial({ map: board.texture })
  );
  boardFace.position.set(stX, PIER_DECK_Y + 1.71, boardZ + 0.075);
  wb.group.add(boardFace);

  // =========================================================================
  // 2. Three Ocean-Facing Fishing Spots along the Pier End Platform Railings
  // =========================================================================
  const spots: readonly FishingSpotSpec[] = [
    {
      id: 'palm-pier-fishing-se',
      label: '[F] Angeln — Palm Pier (Südost-Reling)',
      standPos: new THREE.Vector3(platEastX - 0.95, PIER_DECK_Y, PIER_Z + 4.8),
      facingYaw: -Math.PI * 0.5, // Facing +X (East open ocean)
      castDirX: 1,
      castDirZ: 0,
    },
    {
      id: 'palm-pier-fishing-ne',
      label: '[F] Angeln — Palm Pier (Nordost-Reling)',
      standPos: new THREE.Vector3(platEastX - 0.95, PIER_DECK_Y, PIER_Z - 4.8),
      facingYaw: -Math.PI * 0.5, // Facing +X (East open ocean)
      castDirX: 1,
      castDirZ: 0,
    },
    {
      id: 'palm-pier-fishing-south',
      label: '[F] Angeln — Palm Pier (Süd-Reling)',
      standPos: new THREE.Vector3(PIER_END_X - 3.2, PIER_DECK_Y, platSouthZ - 0.95),
      facingYaw: Math.PI, // Facing +Z (South coastal waters)
      castDirX: 0,
      castDirZ: 1,
    },
  ];

  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i];
    const railX = spot.standPos.x + spot.castDirX * 0.85;
    const railZ = spot.standPos.z + spot.castDirZ * 0.85;

    // Chrome PVC rod holder tube clamped to the railing
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8),
      chromeMat,
      railX,
      PIER_DECK_Y + 0.78,
      railZ,
      {
        rotZ: spot.castDirX !== 0 ? -0.32 : 0,
        rotX: spot.castDirZ !== 0 ? 0.32 : 0,
        castShadow: false,
        tag: `pier-rod-holder-${i}`,
        tier: 'detail',
      }
    );

    // Bait bucket sitting on deck beside the spot
    const perpX = -spot.castDirZ;
    const perpZ = spot.castDirX;
    wb.addStaticGeometry(
      new THREE.CylinderGeometry(0.14, 0.11, 0.26, 8),
      bucketMat,
      spot.standPos.x + perpX * 0.65,
      PIER_DECK_Y + 0.13,
      spot.standPos.z + perpZ * 0.65,
      { castShadow: false, tag: `pier-spot-bucket-${i}`, tier: 'detail' }
    );

    ctx.interactables.push({
      id: spot.id,
      label: spot.label,
      getLabel: () => (controller.isFishing() ? '[F] Angeln beenden' : spot.label),
      position: new THREE.Vector3(spot.standPos.x, PIER_DECK_Y + 0.9, spot.standPos.z),
      radius: 2.35,
      onInteract: () => {
        if (controller.isFishing()) {
          controller.stopFishing();
          currentHooks?.onNotice('🎣 Angelrute verstaut.');
        } else {
          const pose = controller.startAtSpot(spot);
          currentHooks?.onTeleportToSpot?.(
            pose.standPos.x,
            pose.standPos.y,
            pose.standPos.z,
            pose.facingYaw
          );
        }
      },
    });
  }

  wb.flush();

  return {
    controller,
    root: wb.group,
    setHooks(hooks: FishingHooks): void {
      currentHooks = hooks;
      controller.setHooks(hooks);
      refreshBoard();
    },
    refreshScoreboard: refreshBoard,
    update(elapsed: number, dt: number, actionDown: boolean): void {
      controller.update(elapsed, dt, actionDown);
    },
    dispose(): void {
      controller.stopFishing();
      board.dispose();
    },
  };
}
