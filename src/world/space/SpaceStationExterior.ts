import * as THREE from 'three';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  STATION_AIRLOCK_MAX_X,
  STATION_AIRLOCK_MIN_X,
  STATION_CEIL_Y,
  STATION_FLOOR_Y,
  STATION_HUB_HALF,
  STATION_OBS_MAX_X,
  STATION_OBS_MIN_X,
} from './SpaceElevatorLayout';
import { getSolarPanelTexture } from './SpaceTextures';

/**
 * Builds the 3D exterior counterweight superstructure of the Geostationary Space Station
 * so players floating outside in Zero-G EVA see massive solar wings, counterweight truss rings,
 * exterior handrails, docking beacons, communications dishes, and the lower tether anchor node.
 */
export function buildSpaceStationExterior(ctx: BuildKitContext, parent: THREE.Group): void {
  const wb = new WorldBuilder(ctx, 'SpaceStationExterior', parent);

  const hullWhiteMat = createWallMaterial({ color: 0xdce2ec, roughness: 0.44, metalness: 0.28 });
  const hullDarkMat = getSolidMaterial(0x2a3342, 0.5, 0.58);
  const goldFoilMat = getSolidMaterial(0xd4a438, 0.28, 0.78);
  const trussMat = getSolidMaterial(0x6c7a8e, 0.52, 0.62);
  const solarMat = createWallMaterial({
    map: getSolarPanelTexture(6, 2),
    roughness: 0.26,
    metalness: 0.45,
  });
  const cyanBeaconMat = createNeonMaterial(0x2cf6ff, 1.7);
  const redBeaconMat = createNeonMaterial(0xff385c, 1.7);
  const amberBeaconMat = createNeonMaterial(0xffaa33, 1.6);

  // 1. Lower Tether Anchor Node (underneath the central hub at y = -4.2 .. -0.3)
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(6.8, 4.2, 3.8, 16),
    hullDarkMat,
    0,
    STATION_FLOOR_Y - 2.1,
    0,
    { castShadow: false, receiveShadow: true, cameraBlock: true, tier: 'shell' }
  );
  wb.addStaticGeometry(
    new THREE.TorusGeometry(6.9, 0.22, 8, 24),
    cyanBeaconMat,
    0,
    STATION_FLOOR_Y - 1.2,
    0,
    { rotX: Math.PI * 0.5, castShadow: false, tier: 'shell' }
  );

  // 2. Upper Counterweight Ring & Ballast Mast (above the central hub at y = +5.2 .. +18)
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(3.4, 5.6, 5.2, 16),
    hullWhiteMat,
    0,
    STATION_CEIL_Y + 2.8,
    0,
    { castShadow: false, receiveShadow: true, cameraBlock: true, tier: 'shell' }
  );
  wb.addStaticGeometry(
    new THREE.TorusGeometry(13.5, 1.1, 10, 28),
    hullWhiteMat,
    0,
    STATION_CEIL_Y + 9.2,
    0,
    { rotX: Math.PI * 0.5, castShadow: false, receiveShadow: true, tier: 'shell' }
  );
  // 4 spokes connecting the mast to the counterweight ring
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    wb.addStaticGeometry(
      new THREE.BoxGeometry(12.8, 0.85, 0.85),
      trussMat,
      Math.cos(ang) * 6.4,
      STATION_CEIL_Y + 9.2,
      Math.sin(ang) * 6.4,
      { rotY: -ang, castShadow: false, tier: 'shell' }
    );
  }
  // Gold thermal-foil comms antenna spire atop the counterweight mast
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.45, 1.2, 11.0, 10),
    goldFoilMat,
    0,
    STATION_CEIL_Y + 11.0,
    0,
    { castShadow: false, tier: 'shell' }
  );
  wb.placeBoxOn(0.6, 0.6, 0.6, 0, STATION_CEIL_Y + 16.5, 0, redBeaconMat, {
    castShadow: false,
    tier: 'shell',
  });

  // 3. Massive North & South Solar Array Wings (z = ±11 .. ±46)
  for (const side of [-1, 1]) {
    const baseZ = side * (STATION_HUB_HALF + 0.5);
    // Main truss boom extending 36 m outward
    wb.addBox(1.2, 1.2, 36.0, 0, STATION_FLOOR_Y + 2.4, baseZ + side * 18.0, trussMat, {
      collidePlayer: true,
      cameraBlock: true,
      castShadow: false,
      tag: 'station-solar-boom',
      tier: 'shell',
    });

    // 2 paired solar wings per side (East & West of the truss boom)
    for (const wingX of [-6.4, 6.4]) {
      wb.addBox(9.8, 0.16, 29.0, wingX, STATION_FLOOR_Y + 2.4, baseZ + side * 20.5, solarMat, {
        collidePlayer: true,
        cameraBlock: true,
        castShadow: false,
        tag: 'station-solar-wing',
        tier: 'shell',
      });
      // Outer tip navigation beacon
      wb.addBox(0.45, 0.45, 0.45, wingX, STATION_FLOOR_Y + 2.6, baseZ + side * 35.4, side < 0 ? cyanBeaconMat : redBeaconMat, {
        castShadow: false,
        tier: 'shell',
      });
    }
  }

  // 4. Exterior EVA Docking Gantry & Handrails right outside the West Airlock Hatch (x = -24..-31)
  wb.placeBoxOn(6.5, 0.24, 5.2, STATION_AIRLOCK_MIN_X - 3.3, STATION_FLOOR_Y - 0.24, 0, hullDarkMat, {
    collidePlayer: true,
    cameraBlock: true,
    castShadow: false,
    tag: 'station-eva-platform',
    tier: 'shell',
  });
  // Gold EVA handrails & flood-beacon posts around the exterior airlock porch
  for (const side of [-1, 1]) {
    wb.placeBoxOn(6.2, 0.12, 0.12, STATION_AIRLOCK_MIN_X - 3.3, STATION_FLOOR_Y + 1.05, side * 2.45, goldFoilMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.14, 1.1, 0.14, STATION_AIRLOCK_MIN_X - 6.3, STATION_FLOOR_Y, side * 2.45, trussMat, {
      castShadow: false,
      tier: 'detail',
    });
    wb.placeBoxOn(0.28, 0.28, 0.28, STATION_AIRLOCK_MIN_X - 6.3, STATION_FLOOR_Y + 1.12, side * 2.45, amberBeaconMat, {
      castShadow: false,
      tier: 'shell',
    });
  }

  // Exterior hull collar ribs around the Observation Wing & Airlock Module
  for (const rx of [STATION_OBS_MIN_X + 4, STATION_OBS_MAX_X - 2, STATION_AIRLOCK_MAX_X + 3]) {
    wb.addBox(0.55, 0.55, 18.4, rx, STATION_CEIL_Y + 0.55, 0, hullDarkMat, {
      castShadow: false,
      tier: 'shell',
    });
  }

  wb.flush();
}
