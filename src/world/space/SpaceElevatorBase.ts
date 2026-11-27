import * as THREE from 'three';
import type {
  AABB,
  CameraZoneVolume,
  WorldInteractable,
  WorldZoneVolume,
} from '../../types';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';
import {
  SPACE_BASE_APRON_Y,
  SPACE_BASE_CENTER_X,
  SPACE_BASE_CENTER_Z,
  SPACE_BASE_CLIMBER_X,
  SPACE_BASE_CLIMBER_Z,
  SPACE_BASE_HALL_CEIL_Y,
  SPACE_BASE_HALL_FLOOR_Y,
  SPACE_BASE_HALF_D,
  SPACE_BASE_HALF_W,
  SPACE_BASE_PAD_HALF_Z,
  SPACE_BASE_PAD_MAX_X,
  SPACE_BASE_PAD_MIN_X,
  SPACE_TETHER_HEIGHT,
  SPACE_TETHER_RADIUS,
} from './SpaceElevatorLayout';
import {
  getHazardStripeTexture,
  getOrbitalScreenTexture,
  getPalmOrbitalBannerTexture,
  getStationDeckFloorTexture,
  getStationPanelTexture,
  getTetherCableTexture,
} from './SpaceTextures';

export interface SpaceElevatorBaseHandle {
  readonly root: THREE.Group;
  readonly buildingGroup: THREE.Group;
  readonly interiorGroup: THREE.Group;
  readonly climberCabin: THREE.Group;
  shouldShowBuilding(playerPos: THREE.Vector3): boolean;
  shouldShowInterior(playerPos: THREE.Vector3): boolean;
  update(elapsed: number, dt: number): void;
}

/**
 * Builds the 1986 Ground Anchor Complex ("PALM ORBITAL — WELTRAUMLIFT") at the western
 * end of Sunset Boulevard (x ∈ [-214, -126], z ∈ [-48, 48]):
 * - 3-tiered dark-gunmetal stepped octagonal ziggurat fortress with glowing cyan rim strips
 * - Central armored hemisphere dome & glowing electromagnetic plasma containment columns
 * - 4 massive outward-angled counter-tension stabilizer arms with red/blue tip beacons
 * - Framed amber-bordered "PALM ORBITAL" sign, holographic entrance barriers, industrial pipes & crane
 * - Walkable Launch Terminal interior & 4.8m x 4.8m panoramic glass Lift Capsule
 */
export function buildSpaceElevatorBase(
  ctx: BuildKitContext,
  interactables: WorldInteractable[],
  onLaunchToOrbit: () => void
): SpaceElevatorBaseHandle {
  const root = new THREE.Group();
  root.name = 'SpaceElevatorBase';
  ctx.scene.add(root);

  const buildingGroup = new THREE.Group();
  buildingGroup.name = 'SpaceElevatorBase:Building';
  root.add(buildingGroup);

  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'SpaceElevatorBase:Interior';
  root.add(interiorGroup);

  const extCtx: BuildKitContext = {
    scene: root as unknown as THREE.Scene,
    colliders: ctx.colliders,
    solidVehicleColliders: ctx.solidVehicleColliders,
    worldMeshes: ctx.worldMeshes,
  };
  const wbExt = new WorldBuilder(extCtx, 'SpaceBaseExterior', buildingGroup);
  const wbTether = new WorldBuilder(extCtx, 'SpaceBaseTether', root);
  const wbInt = new WorldBuilder(extCtx, 'SpaceBaseInterior', interiorGroup);

  // Materials (dark charcoal/gunmetal sci-fi fortress + strict bloom discipline)
  const apronMat = createWallMaterial({ color: 0x222630, roughness: 0.92, metalness: 0.04 });
  const armorDarkMat = createWallMaterial({ color: 0x262c38, roughness: 0.64, metalness: 0.42 });
  const armorMidMat = createWallMaterial({ color: 0x353d4d, roughness: 0.56, metalness: 0.48 });
  const darkSteelMat = getSolidMaterial(0x1d232e, 0.48, 0.58);
  const titaniumMat = getSolidMaterial(0x98a4b8, 0.38, 0.46);
  const craneYellowMat = getSolidMaterial(0xd99b26, 0.52, 0.32);
  const hallFloorMat = createWallMaterial({
    map: getStationDeckFloorTexture(8, 8),
    roughness: 0.68,
    metalness: 0.25,
  });
  const hallWallMat = createWallMaterial({
    map: getStationPanelTexture(4, 2),
    roughness: 0.62,
    metalness: 0.14,
  });
  const hallCeilMat = createWallMaterial({
    color: 0x232b38,
    emissive: 0x122234,
    emissiveIntensity: 0.22,
    roughness: 0.82,
  });
  const hazardMat = createWallMaterial({
    map: getHazardStripeTexture(6, 1),
    roughness: 0.68,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x88d4f4,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.26,
  });
  const holoGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38f2ff,
    emissive: 0x2cf6ff,
    emissiveIntensity: 1.35,
    roughness: 0.15,
    transparent: true,
    opacity: 0.34,
  });
  const cyanNeonMat = createNeonMaterial(0x2cf6ff, 1.75, undefined, true);
  const amberNeonMat = createNeonMaterial(0xffb338, 1.55);
  const redBeaconMat = createNeonMaterial(0xff2e55, 1.8);
  const blueBeaconMat = createNeonMaterial(0x3b82f6, 1.8);
  const tetherMat = createWallMaterial({
    map: getTetherCableTexture(4, 96),
    roughness: 0.46,
    metalness: 0.52,
  });
  const plasmaBeamMat = new THREE.MeshBasicMaterial({
    color: 0x38f6ff,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cx = SPACE_BASE_CENTER_X;
  const cz = SPACE_BASE_CENTER_Z;
  const apronY = SPACE_BASE_APRON_Y;
  const hallY = SPACE_BASE_HALL_FLOOR_Y;
  const ceilY = SPACE_BASE_HALL_CEIL_Y;
  const halfW = SPACE_BASE_HALF_W;
  const halfD = SPACE_BASE_HALF_D;

  // 1. Extended West Concrete/Asphalt Forecourt connecting seamlessly to Sunset Blvd at x = -126
  const padW = SPACE_BASE_PAD_MAX_X - SPACE_BASE_PAD_MIN_X;
  const padD = SPACE_BASE_PAD_HALF_Z * 2;
  const padCx = (SPACE_BASE_PAD_MIN_X + SPACE_BASE_PAD_MAX_X) * 0.5;
  wbExt.addBox(padW, apronY + 0.4, padD, padCx, apronY - (apronY + 0.4) * 0.5, 0, apronMat, {
    castShadow: false,
    receiveShadow: true,
    cameraBlock: true,
    tag: 'space-base-apron',
    tier: 'shell',
  });

  // Apron border safety curbs
  wbExt.placeBoxOn(padW, 0.55, 0.6, padCx, apronY, -SPACE_BASE_PAD_HALF_Z + 0.3, darkSteelMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'space-apron-curb',
    tier: 'detail',
  });
  wbExt.placeBoxOn(padW, 0.55, 0.6, padCx, apronY, SPACE_BASE_PAD_HALF_Z - 0.3, darkSteelMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'space-apron-curb',
    tier: 'detail',
  });
  wbExt.placeBoxOn(0.6, 0.55, padD, SPACE_BASE_PAD_MIN_X + 0.3, apronY, 0, darkSteelMat, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'space-apron-curb',
    tier: 'detail',
  });

  // ── 2. Stepped 3-Tier Octagonal Sci-Fi Fortress Ziggurat (aligned flat to +X entrance!) ──
  // Rotating an 8-sided cylinder by PI/8 makes flat faces face +X, -X, +Z, -Z!
  const octRotY = Math.PI / 8;

  // Lower interior structural enclosure walls (keeps the walkable hall cleanly enclosed with east doorway)
  const wallT = 0.8;
  const hallWallH = 7.6;
  const doorHalfZ = 4.6;
  const doorH = 4.5;
  const eastX = cx + halfW - wallT * 0.5;

  wbExt.placeBoxOn(wallT, hallWallH, halfD * 2, cx - halfW + wallT * 0.5, apronY, cz, armorDarkMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'space-base-wall-w',
    tier: 'shell',
  });
  for (const sign of [-1, 1]) {
    wbExt.placeBoxOn(halfW * 2, hallWallH, wallT, cx, apronY, cz + sign * (halfD - wallT * 0.5), armorDarkMat, {
      collidePlayer: true,
      collideVehicle: true,
      cameraBlock: true,
      tag: 'space-base-wall-ns',
      tier: 'shell',
    });
  }
  const sideLen = halfD - doorHalfZ;
  wbExt.placeBoxOn(wallT, hallWallH, sideLen, eastX, apronY, cz - doorHalfZ - sideLen * 0.5, armorDarkMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'space-base-wall-e',
    tier: 'shell',
  });
  wbExt.placeBoxOn(wallT, hallWallH, sideLen, eastX, apronY, cz + doorHalfZ + sideLen * 0.5, armorDarkMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'space-base-wall-e',
    tier: 'shell',
  });
  wbExt.placeBoxOn(wallT, hallWallH - doorH, doorHalfZ * 2, eastX, apronY + doorH, cz, armorDarkMat, {
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag: 'space-base-transom',
    tier: 'shell',
  });

  // Stepped Octagonal Sloped Flank Armor Wings (wrapping North, South, West & beveled corners around the hall)
  // Tier 1 sloped apron skirt (outside the hall perimeter, y = 0.22..7.6)
  for (const angDeg of [45, 90, 135, 180, 225, 270, 315]) {
    const rad = (angDeg * Math.PI) / 180;
    const dist = 22.8;
    const px = cx + Math.cos(rad) * dist;
    const pz = cz + Math.sin(rad) * dist;
    wbExt.addStaticGeometry(new THREE.BoxGeometry(6.4, 7.2, 16.5), armorDarkMat, px, apronY + 3.6, pz, {
      rotY: -rad,
      castShadow: true,
      receiveShadow: true,
      tier: 'shell',
    });
    // Glowing cyan horizontal LED accent stripe along Tier 1 bevel
    wbExt.addStaticGeometry(new THREE.BoxGeometry(0.18, 0.24, 15.8), cyanNeonMat, cx + Math.cos(rad) * 26.05, apronY + 5.2, cz + Math.sin(rad) * 26.05, {
      rotY: -rad,
      castShadow: false,
      tier: 'detail',
    });
  }

  // Tier 2: Massive Octagonal Stepped Fortress Mid-Deck (above hall ceiling, y = 7.8..14.6)
  wbExt.addStaticGeometry(
    new THREE.CylinderGeometry(18.6, 24.4, 6.8, 8),
    armorMidMat,
    cx,
    apronY + 7.8 + 3.4,
    cz,
    { rotY: octRotY, castShadow: true, receiveShadow: true, cameraBlock: true, tier: 'shell' }
  );
  // Glowing cyan rim ring encircling Tier 2
  wbExt.addStaticGeometry(
    new THREE.TorusGeometry(20.6, 0.22, 6, 8),
    cyanNeonMat,
    cx,
    apronY + 12.6,
    cz,
    { rotX: Math.PI * 0.5, rotZ: octRotY, castShadow: false, tier: 'detail' }
  );

  // Tier 3: Upper Octagonal Command Deck (y = 14.6..18.8)
  wbExt.addStaticGeometry(
    new THREE.CylinderGeometry(13.8, 17.6, 4.2, 8),
    armorDarkMat,
    cx,
    apronY + 14.6 + 2.1,
    cz,
    { rotY: octRotY, castShadow: true, receiveShadow: true, tier: 'shell' }
  );
  // Glowing cyan rim ring encircling Tier 3 top edge
  wbExt.addStaticGeometry(
    new THREE.TorusGeometry(14.5, 0.2, 6, 8),
    cyanNeonMat,
    cx,
    apronY + 18.6,
    cz,
    { rotX: Math.PI * 0.5, rotZ: octRotY, castShadow: false, tier: 'detail' }
  );

  // Central Armored Hemisphere Dome crowning Tier 3 (y = 18.8..25.8)
  wbExt.addStaticGeometry(
    new THREE.SphereGeometry(8.8, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    armorMidMat,
    cx,
    apronY + 18.6,
    cz,
    { castShadow: true, receiveShadow: true, tier: 'shell' }
  );
  // Bright glowing cyan emitter ring right where the tether erupts from the dome!
  wbExt.addStaticGeometry(
    new THREE.TorusGeometry(SPACE_TETHER_RADIUS + 1.35, 0.34, 6, 16),
    cyanNeonMat,
    cx,
    apronY + 27.0,
    cz,
    { rotX: Math.PI * 0.5, castShadow: false, tier: 'shell' }
  );

  // ── 3. Four Monumental Outward-Angled Counter-Tension Stabilizer Arms (signature V-silhouette!) ──
  // Positioned diagonally around the dome, angled ~36° OUTWARD into the sunset sky!
  const armAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (const ang of armAngles) {
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    // Outward-tilted heavy armored pylon arm (length 18m)
    const armDist = 14.8;
    const armY = apronY + 23.4;
    const tilt = 0.64; // ~36° outward tilt
    wbExt.addStaticGeometry(
      new THREE.BoxGeometry(2.6, 17.5, 2.8),
      darkSteelMat,
      cx + dirX * armDist,
      armY,
      cz + dirZ * armDist,
      {
        rotX: dirZ * tilt,
        rotZ: -dirX * tilt,
        castShadow: true,
        receiveShadow: true,
        tier: 'shell',
      }
    );
    // Secondary titanium rib plate on the pylon
    wbExt.addStaticGeometry(
      new THREE.BoxGeometry(1.1, 15.2, 3.1),
      armorMidMat,
      cx + dirX * (armDist + 0.35),
      armY + 0.3,
      cz + dirZ * (armDist + 0.35),
      {
        rotX: dirZ * tilt,
        rotZ: -dirX * tilt,
        castShadow: false,
        tier: 'detail',
      }
    );
    // Red & Blue/Cyan navigation beacons at the outer tips of each angled stabilizer arm
    const tipDist = armDist + Math.sin(tilt) * 8.6;
    const tipY = armY + Math.cos(tilt) * 8.6;
    wbExt.placeBoxOn(0.55, 0.55, 0.55, cx + dirX * tipDist, tipY, cz + dirZ * tipDist, redBeaconMat, {
      castShadow: false,
      tier: 'detail',
    });
    wbExt.placeBoxOn(
      0.45,
      0.45,
      0.45,
      cx + dirX * (tipDist - 0.8),
      tipY - 0.4,
      cz + dirZ * (tipDist - 0.8),
      blueBeaconMat,
      { castShadow: false, tier: 'detail' }
    );
  }

  // ── 4. Front Facade Details: Framed Amber "PALM ORBITAL" Sign, Holo-Barriers, Pipes, Crane & Flank Towers ──
  // Entrance canopy + glowing cyan strip
  wbExt.placeBoxOn(4.4, 0.45, 11.4, eastX + 2.4, apronY + doorH + 0.05, cz, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbExt.placeBoxOn(0.14, 0.16, 11.6, eastX + 4.6, apronY + doorH + 0.18, cz, cyanNeonMat, {
    castShadow: false,
    tier: 'detail',
  });

  // Heavy framed amber-gold "PALM ORBITAL" banner centered on Tier 2 above the entrance!
  const bannerTex = getPalmOrbitalBannerTexture();
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    emissive: 0xffffff,
    emissiveMap: bannerTex,
    emissiveIntensity: 1.48,
    roughness: 0.28,
  });
  wbExt.addBox(0.85, 4.6, 16.4, eastX + 1.4, apronY + 10.6, cz, darkSteelMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbExt.addBox(0.24, 4.0, 15.6, eastX + 1.85, apronY + 10.6, cz, bannerMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  // Two translucent cyan holographic entrance guide barriers on the forecourt!
  for (const sign of [-1, 1]) {
    wbExt.placeBoxOn(4.4, 0.22, 0.36, eastX + 6.8, apronY, cz + sign * 4.9, darkSteelMat, {
      collidePlayer: true,
      tag: 'space-holo-base',
      tier: 'detail',
    });
    wbExt.placeBoxOn(4.2, 2.2, 0.08, eastX + 6.8, apronY + 0.22, cz + sign * 4.9, holoGlassMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'detail',
    });
    // Hazard-striped traffic barricades flanking the entrance approach
    wbExt.placeBoxOn(0.35, 1.05, 3.2, eastX + 12.2, apronY, cz + sign * 11.5, hazardMat, {
      collidePlayer: true,
      collideVehicle: true,
      tag: 'space-barricade',
      tier: 'detail',
    });
    // Industrial flank generator blockhouses at outer N/S corners
    wbExt.placeBoxOn(7.5, 6.2, 7.5, cx + 12.0, apronY, cz + sign * 29.5, armorDarkMat, {
      collidePlayer: true,
      collideVehicle: true,
      tag: 'space-flank-blockhouse',
      tier: 'detail',
    });
    wbExt.placeBoxOn(0.3, 0.3, 0.3, cx + 15.5, apronY + 6.2, cz + sign * 29.5, amberNeonMat, {
      castShadow: false,
      tier: 'detail',
    });
    // Sloped industrial conduit / staircase buttresses climbing the front flanks
    wbExt.addStaticGeometry(
      new THREE.BoxGeometry(10.5, 1.4, 2.4),
      darkSteelMat,
      eastX + 1.8,
      apronY + 4.8,
      cz + sign * 12.8,
      { rotZ: 0.72, castShadow: false, tier: 'detail' }
    );
  }

  // Yellow industrial maintenance crane perched on the North/right terrace (matching reference image!)
  const craneX = cx + 14.0;
  const craneZ = cz - 22.0;
  wbExt.placeBoxOn(0.7, 7.5, 0.7, craneX, apronY + 6.5, craneZ, craneYellowMat, {
    castShadow: false,
    tier: 'detail',
  });
  wbExt.placeBoxOn(0.6, 0.6, 7.5, craneX, apronY + 13.8, craneZ - 2.2, craneYellowMat, {
    castShadow: false,
    tier: 'detail',
  });

  // ── 5. Circular Braided Tether + Glowing Cyan Plasma Containment Columns ──
  // Thin distant skyline spire always visible even from 600m away at Cliffside Villa (12 tris, strictly inside main lathe)
  wbTether.addStaticGeometry(
    new THREE.CylinderGeometry(0.04, 0.22, SPACE_TETHER_HEIGHT, 6, 1, true),
    tetherMat,
    cx,
    hallY + SPACE_TETHER_HEIGHT * 0.5,
    cz,
    { castShadow: false, receiveShadow: false, tier: 'shell' }
  );
  wbTether.flush();

  // Hyperbolically tapering braided tether & plasma sheath (full 2.2m at base -> hairline 0.10m at top!)
  const tetherBottomY = hallY;
  const tetherTopY = hallY + SPACE_TETHER_HEIGHT;
  const plasmaStartY = apronY + 26;
  const tetherSteps = 22;
  const tetherPts: THREE.Vector2[] = [];
  const plasmaPts: THREE.Vector2[] = [];

  for (let i = 0; i <= tetherSteps; i++) {
    const t = i / tetherSteps; // 0 = base hall, 1 = high sky (680m)
    const r = Math.max(0.09, SPACE_TETHER_RADIUS / (1 + 18.0 * Math.pow(t, 1.35)));
    const y = tetherBottomY + t * SPACE_TETHER_HEIGHT;
    tetherPts.push(new THREE.Vector2(r, y));
    if (y >= plasmaStartY - 1.0) {
      plasmaPts.push(new THREE.Vector2(r * 1.62, Math.max(plasmaStartY, y)));
    }
  }
  if (plasmaPts.length === 0 || plasmaPts[0].y > plasmaStartY) {
    const t0 = (plasmaStartY - tetherBottomY) / SPACE_TETHER_HEIGHT;
    const r0 = Math.max(0.09, SPACE_TETHER_RADIUS / (1 + 18.0 * Math.pow(t0, 1.35)));
    plasmaPts.unshift(new THREE.Vector2(r0 * 1.62, plasmaStartY));
  }

  const taperedTetherMesh = new THREE.Mesh(new THREE.LatheGeometry(tetherPts, 12), tetherMat);
  taperedTetherMesh.name = 'SpaceTetherHyperbolicCore';
  taperedTetherMesh.position.set(cx, 0, cz);
  buildingGroup.add(taperedTetherMesh);

  // Translucent additive cyan plasma energy aura sheath tapering hyperbolically into the sky!
  const plasmaAura = new THREE.Mesh(new THREE.LatheGeometry(plasmaPts, 12), plasmaBeamMat);
  plasmaAura.name = 'SpaceTetherPlasmaSheath';
  plasmaAura.position.set(cx, 0, cz);
  buildingGroup.add(plasmaAura);

  // Two bright flanking cyan energy rails tapering along the hyperbolic tether profile!
  for (const sz of [-1, 1]) {
    const railCurvePts: THREE.Vector3[] = [];
    for (let i = 0; i < plasmaPts.length; i++) {
      const p = plasmaPts[i];
      railCurvePts.push(new THREE.Vector3(cx, p.y, cz + sz * (p.x * 0.82)));
    }
    const railCurve = new THREE.CatmullRomCurve3(railCurvePts);
    const railGeo = new THREE.TubeGeometry(railCurve, 20, 0.18, 5, false);
    const rPos = railGeo.attributes.position;
    for (let v = 0; v < rPos.count; v++) {
      const vy = rPos.getY(v);
      const t = THREE.MathUtils.clamp((vy - plasmaStartY) / (tetherTopY - plasmaStartY), 0, 1);
      const scale = 0.14 + 0.86 * Math.pow(1 - t, 1.2);
      const rCore = Math.max(0.09, SPACE_TETHER_RADIUS / (1 + 18.0 * Math.pow((vy - tetherBottomY) / SPACE_TETHER_HEIGHT, 1.35)));
      const centerZ = cz + sz * rCore * 1.62 * 0.82;
      rPos.setX(v, cx + (rPos.getX(v) - cx) * scale);
      rPos.setZ(v, centerZ + (rPos.getZ(v) - centerZ) * scale);
    }
    rPos.needsUpdate = true;
    const railMesh = new THREE.Mesh(railGeo, cyanNeonMat);
    railMesh.name = sz > 0 ? 'SpaceTetherRailPos' : 'SpaceTetherRailNeg';
    buildingGroup.add(railMesh);
  }

  // Solid AABB around the central tether core inside the hall
  const tetherBox: AABB = {
    minX: cx - SPACE_TETHER_RADIUS - 0.35,
    maxX: cx + SPACE_TETHER_RADIUS + 0.35,
    minY: hallY,
    maxY: ceilY + 2.0,
    minZ: cz - SPACE_TETHER_RADIUS - 0.35,
    maxZ: cz + SPACE_TETHER_RADIUS + 0.35,
    tag: 'space-tether-core',
  };
  ctx.colliders.push(tetherBox);

  // ── 6. Walkable Launch Terminal Interior (in interiorGroup for PortalCuller) ──
  const innerSpanW = halfW * 2 - wallT * 2 - 0.12;
  const innerSpanD = halfD * 2 - wallT * 2 - 0.12;
  wbInt.addInteriorSlab(innerSpanW, 0.2, innerSpanD, cx, hallY - 0.2, cz, hallFloorMat, true, 'space-hall-floor');
  wbInt.addInteriorSlab(innerSpanW, 0.2, innerSpanD, cx, ceilY, cz, hallCeilMat, false, 'space-hall-ceil');

  const linerH = ceilY - hallY;
  wbInt.placeBoxOn(0.16, linerH, innerSpanD - 0.2, cx - halfW + wallT + 0.18, hallY, cz, hallWallMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'shell',
  });
  for (const sign of [-1, 1]) {
    wbInt.placeBoxOn(innerSpanW - 0.2, linerH, 0.16, cx, hallY, cz + sign * (halfD - wallT - 0.18), hallWallMat, {
      castShadow: false,
      receiveShadow: false,
      tier: 'shell',
    });
  }

  for (const lx of [-10, 0, 10]) {
    for (const lz of [-12, 12]) {
      wbInt.placeBoxOn(6.5, 0.12, 0.28, cx + lx, ceilY - 0.14, cz + lz, cyanNeonMat, {
        castShadow: false,
        receiveShadow: false,
        tier: 'shell',
      });
    }
  }

  wbInt.placeBoxOn(10.6, 0.04, 0.45, cx, hallY + 0.02, cz - 5.3, hazardMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });
  wbInt.placeBoxOn(10.6, 0.04, 0.45, cx, hallY + 0.02, cz + 5.3, hazardMat, {
    castShadow: false,
    receiveShadow: false,
    tier: 'detail',
  });

  const statusScreenMat = createNeonMaterial(
    0xffffff,
    1.12,
    getOrbitalScreenTexture(
      'PALM ORBITAL · KONTROLLE',
      [
        'ZIEL: GEOSTATIONÄRER ORBIT',
        'HÖHE: 35.786 KM Ü. NN',
        'TETHER-SPANNUNG: 99,8 % NOMINAL',
        'LIFT-KAPSEL: STARTBEREIT',
      ],
      '#38bdf8'
    )
  );
  const safetyScreenMat = createNeonMaterial(
    0xffffff,
    1.12,
    getOrbitalScreenTexture(
      'EVA-SICHERHEITSHINWEIS',
      [
        '1. LIFT-FAHRT ZUM GEGENGEWICHT',
        '2. RAUMANZUG IN KAMMER ANLEGEN',
        '3. DEKOMPRESSIONSSCHLEUSE NUTZEN',
        '4. SCHUBDÜSEN IM ALL AKTIV',
      ],
      '#f59e0b'
    )
  );

  wbInt.placeBoxOn(9.0, 1.05, 1.4, cx + 4.0, hallY, cz - 14.5, darkSteelMat, {
    collidePlayer: true,
    tag: 'space-control-desk',
    tier: 'detail',
  });
  wbInt.placeBoxOn(6.2, 2.8, 0.18, cx + 4.0, hallY + 2.4, cz - 18.2, statusScreenMat, {
    castShadow: false,
    tier: 'shell',
  });
  wbInt.placeBoxOn(9.0, 1.05, 1.4, cx + 4.0, hallY, cz + 14.5, darkSteelMat, {
    collidePlayer: true,
    tag: 'space-briefing-desk',
    tier: 'detail',
  });
  wbInt.placeBoxOn(6.2, 2.8, 0.18, cx + 4.0, hallY + 2.4, cz + 18.2, safetyScreenMat, {
    castShadow: false,
    tier: 'shell',
  });

  wbInt.placeBoxOn(3.6, 0.18, 4.6, SPACE_BASE_CLIMBER_X + 2.6, hallY, SPACE_BASE_CLIMBER_Z, titaniumMat, {
    collidePlayer: true,
    tag: 'space-boarding-pad',
    tier: 'detail',
  });

  // ── 7. Animated Orbital Climber Capsule (4.8m x 4.8m panoramic glass capsule with glass floor!) ──
  const climberCabin = new THREE.Group();
  climberCabin.name = 'SpaceElevatorClimber';
  climberCabin.position.set(SPACE_BASE_CLIMBER_X, hallY + 0.18, SPACE_BASE_CLIMBER_Z);
  interiorGroup.add(climberCabin);

  const wbCab = new WorldBuilder(
    {
      scene: climberCabin as unknown as THREE.Scene,
      colliders: [],
      solidVehicleColliders: [],
      worldMeshes: [],
    },
    'SpaceClimberCabin',
    climberCabin
  );
  wbCab.placeBoxOn(1.0, 0.22, 4.8, -1.9, 0, 0, darkSteelMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(1.0, 0.22, 4.8, 1.9, 0, 0, darkSteelMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(2.8, 0.22, 1.0, 0, 0, -1.9, darkSteelMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(2.8, 0.22, 1.0, 0, 0, 1.9, darkSteelMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(2.8, 0.12, 2.8, 0, 0.08, 0, glassMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(2.8, 0.14, 0.09, 0, 0.07, 0, titaniumMat, { castShadow: false, tier: 'detail' });
  wbCab.placeBoxOn(0.09, 0.14, 2.8, 0, 0.07, 0, titaniumMat, { castShadow: false, tier: 'detail' });
  wbCab.placeBoxOn(4.8, 0.26, 4.8, 0, 3.4, 0, titaniumMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(1.4, 3.1, 1.5, -2.7, 0.22, 0, darkSteelMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(0.18, 2.9, 1.6, -3.1, 0.32, 0, cyanNeonMat, { castShadow: false, tier: 'shell' });

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      wbCab.placeBoxOn(0.22, 3.2, 0.22, sx * 2.28, 0.22, sz * 2.28, titaniumMat, {
        castShadow: false,
        tier: 'shell',
      });
    }
  }
  wbCab.placeBoxOn(4.35, 3.0, 0.08, 0, 0.3, -2.32, glassMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(4.35, 3.0, 0.08, 0, 0.3, 2.32, glassMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(0.08, 3.0, 4.35, 2.32, 0.3, 0, glassMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(0.1, 3.0, 4.35, -2.32, 0.3, 0, glassMat, { castShadow: false, tier: 'shell' });
  wbCab.placeBoxOn(4.2, 0.08, 0.08, 0, 1.08, -2.16, titaniumMat, { castShadow: false, tier: 'detail' });
  wbCab.placeBoxOn(4.2, 0.08, 0.08, 0, 1.08, 2.16, titaniumMat, { castShadow: false, tier: 'detail' });
  wbCab.placeBoxOn(0.08, 0.08, 4.2, 2.16, 1.08, 0, titaniumMat, { castShadow: false, tier: 'detail' });
  wbCab.placeBoxOn(4.9, 0.14, 4.9, 0, 3.68, 0, cyanNeonMat, { castShadow: false, tier: 'shell' });
  wbCab.flush();

  wbExt.flush();
  wbInt.flush();

  interactables.push({
    id: 'space-elevator-launch',
    label: 'Weltraum-Lift starten (Geostationärer Orbit)',
    position: new THREE.Vector3(SPACE_BASE_CLIMBER_X + 2.0, hallY + 1.2, SPACE_BASE_CLIMBER_Z),
    radius: 3.4,
    onInteract: onLaunchToOrbit,
  });

  if (ctx.cameraZones) {
    const camZone: CameraZoneVolume = {
      id: 'space-elevator-base-hall',
      minX: cx - halfW,
      maxX: cx + halfW,
      minZ: cz - halfD,
      maxZ: cz + halfD,
      maxPlayerY: ceilY + 0.5,
      distance: 4.0,
      height: 1.8,
      maxCamY: ceilY - 0.5,
      yLift: 0.18,
      blendSpeed: 7.0,
      minClipDist: 1.0,
      clipPad: 0.28,
    };
    ctx.cameraZones.push(camZone);
  }

  if (ctx.zoneVolumes) {
    const zone: WorldZoneVolume = {
      minX: SPACE_BASE_PAD_MIN_X,
      maxX: SPACE_BASE_PAD_MAX_X,
      minZ: -SPACE_BASE_PAD_HALF_Z,
      maxZ: SPACE_BASE_PAD_HALF_Z,
      priority: 40,
      resolveName: (x, _y, z) => {
        if (Math.abs(x - cx) <= halfW && Math.abs(z - cz) <= halfD) {
          return 'Weltraum-Lift — Anker-Terminal';
        }
        return 'Palm Orbital — Startgelände';
      },
    };
    ctx.zoneVolumes.push(zone);
  }

  return {
    root,
    buildingGroup,
    interiorGroup,
    climberCabin,
    shouldShowBuilding(playerPos: THREE.Vector3): boolean {
      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      return dx * dx + dz * dz <= 420 * 420;
    },
    shouldShowInterior(playerPos: THREE.Vector3): boolean {
      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      return dx * dx + dz * dz <= 64 * 64;
    },
    update(elapsed: number, _dt: number): void {
      cyanNeonMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.8) * 0.18;
      plasmaBeamMat.opacity = 0.24 + Math.sin(elapsed * 3.4) * 0.05;
    },
  };
}
