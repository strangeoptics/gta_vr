import type {
  AABB,
  DrivableVesselSpec,
  RagdollNpc,
  ShopHooks,
  UpdatableWorldSubsystem,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import { OUTER_MOLE_MAX_X } from '../CityLayout';
import type { BuildKitContext } from '../kit/BuildKit';
import type { FishingHooks } from '../fishing/FishingCatalog';
import { buildCargoPort } from './CargoPortBuilder';
import {
  CARGO_YARD_MIN_X,
  CAR_EXPORT_TRIGGER_ZONE,
  FINGER_PIER_HALF_W,
  FINGER_PIER_Z,
  HARBOR_MAX_Z,
  HARBOR_MIN_Z,
  HARBOR_QUAY_X,
  MAIN_MARINA_PIER_HALF_W,
  MAIN_MARINA_PIER_Z,
  MARINA_MIN_Z,
  PONTOON_ZS,
  SUPERYACHT_BEAM_Z,
  SUPERYACHT_CENTER_X,
  SUPERYACHT_CENTER_Z,
  SUPERYACHT_LENGTH_X,
} from './HarborLayout';
import { buildMarina } from './MarinaBuilder';
import { buildHarborVessels } from './HarborVessels';

export interface HarborDistrictContext extends BuildKitContext {
  interactables: WorldInteractable[];
  ragdollNpcs?: RagdollNpc[];
  zoneVolumes?: WorldZoneVolume[];
  shopHooks?: ShopHooks;
  fishingHooks?: FishingHooks;
}

/**
 * Builds the complete 240m northern "Palm Harbor" district (z ∈ [-366, -126]):
 * - Right (+Z): Curved Hook Breakwater connecting flush to Palm Beach & Ocean Drive / Strandpromenade
 * - Center: Palm Bay Marina (Main Pier + walkable 44m Superyacht, 3 Floating Pontoons, 2 Sailboats, 6 Motor Yachts)
 * - Left (-Z): Vice Cargo Port (Separating Finger Pier, 215m Outer Breakwater Mole, 2 Gantry Cranes,
 *   78m Container Ship "MV Atlantic Star", Container Yard & Stolen Car Export Bay)
 */
export interface HarborDistrictHandle extends UpdatableWorldSubsystem {
  readonly vessels: readonly DrivableVesselSpec[];
}

export function buildHarborDistrict(ctx: HarborDistrictContext): HarborDistrictHandle {
  const marina = buildMarina(ctx);
  const cargoPort = buildCargoPort({
    ...ctx,
    onEnzoGreet: () => {
      ctx.shopHooks?.onJobNotice?.(
        '🚢 Enzo: „Park irgendeinen heißen Schlitten auf der gelben Markierung und drück [F] — ich zahl sofort bar!“'
      );
    },
  });
  const vessels = buildHarborVessels(ctx);

  // Continuous player water-edge barrier along Quay x = 142 (z ∈ [HARBOR_MIN_Z, HARBOR_MAX_Z]),
  // leaving clean walkable openings strictly at the 7 pier, pontoon, and breakwater entrances!
  const rawOpenings: Array<[number, number]> = [
    [HARBOR_MIN_Z + 1.2, HARBOR_MIN_Z + 6.8], // Outer Breakwater Mole stairs
    [FINGER_PIER_Z - (FINGER_PIER_HALF_W - 0.25), FINGER_PIER_Z + (FINGER_PIER_HALF_W - 0.25)],
    [PONTOON_ZS[2] - 1.0, PONTOON_ZS[2] + 1.0],
    [PONTOON_ZS[1] - 1.0, PONTOON_ZS[1] + 1.0],
    [
      MAIN_MARINA_PIER_Z - (MAIN_MARINA_PIER_HALF_W - 0.35),
      MAIN_MARINA_PIER_Z + (MAIN_MARINA_PIER_HALF_W - 0.35),
    ],
    [PONTOON_ZS[0] - 1.0, PONTOON_ZS[0] + 1.0],
    [-130.5, -126.5], // Curved Southern Hook Breakwater stairs
  ];
  const openings = rawOpenings.sort((a, b) => a[0] - b[0]);

  let cursorZ = HARBOR_MIN_Z;
  const pushQuayWaterBarrier = (z0: number, z1: number): void => {
    if (z1 - z0 <= 0.15) return;
    const barrier: AABB = {
      minX: HARBOR_QUAY_X + 0.05,
      maxX: HARBOR_QUAY_X + 0.9,
      minY: -3.5,
      maxY: 1.45,
      minZ: z0,
      maxZ: z1,
      tag: 'harbor-quay-water-barrier',
    };
    ctx.colliders.push(barrier);
  };

  for (const [openMinZ, openMaxZ] of openings) {
    pushQuayWaterBarrier(cursorZ, openMinZ);
    cursorZ = openMaxZ;
  }
  pushQuayWaterBarrier(cursorZ, HARBOR_MAX_Z);

  // Register Landmark WorldZoneVolumes for crisp German HUD location readout
  ctx.zoneVolumes?.push(
    {
      minX: SUPERYACHT_CENTER_X - SUPERYACHT_LENGTH_X * 0.5 - 1.0,
      maxX: SUPERYACHT_CENTER_X + SUPERYACHT_LENGTH_X * 0.5 + 1.0,
      minZ: SUPERYACHT_CENTER_Z - SUPERYACHT_BEAM_Z * 0.5 - 1.0,
      maxZ: SUPERYACHT_CENTER_Z + SUPERYACHT_BEAM_Z * 0.5 + 1.0,
      priority: 30,
      resolveName: () => 'MY Palm Royale (Superyacht)',
    },
    {
      minX: CAR_EXPORT_TRIGGER_ZONE.minX - 4.0,
      maxX: CAR_EXPORT_TRIGGER_ZONE.maxX + 12.0,
      minZ: CAR_EXPORT_TRIGGER_ZONE.minZ - 3.0,
      maxZ: CAR_EXPORT_TRIGGER_ZONE.maxZ + 3.0,
      priority: 28,
      resolveName: () => 'Vice Auto-Export (Frachthafen)',
    },
    {
      minX: CARGO_YARD_MIN_X,
      maxX: OUTER_MOLE_MAX_X,
      minZ: HARBOR_MIN_Z,
      maxZ: MARINA_MIN_Z,
      priority: 15,
      resolveName: (x) => (x > HARBOR_QUAY_X + 20 ? 'Außenmole — Frachthafen' : 'Vice Frachthafen'),
    },
    {
      minX: 126.0,
      maxX: OUTER_MOLE_MAX_X,
      minZ: MARINA_MIN_Z,
      maxZ: HARBOR_MAX_Z,
      priority: 15,
      resolveName: () => 'Palm Bay Marina',
    }
  );

  return {
    vessels: vessels.vessels,
      update(elapsed: number, _dt ?: number, playerPos ?: { x: number; y: number; z: number }): void {
        // Skip distant pier/crane beacon & harbor NPC loops when player is deep in south city/club
        if(!playerPos || playerPos.z < -25) {
        marina.update(elapsed);
        cargoPort.update(elapsed);
      }
      vessels.update(elapsed);
    },
  };
}
