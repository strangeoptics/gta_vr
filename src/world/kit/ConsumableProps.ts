import * as THREE from 'three';
import type { ConsumablePropSpec, GrabbableProp } from '../../types';
import {
  LIFEGUARD_X,
  LIFEGUARD_Z,
  PIER_DECK_Y,
  PIER_END_X,
  PIER_PLATFORM_HALF_WIDTH,
  PIER_Z,
  SIDEWALK_HEIGHT,
  getBeachSandHeight,
} from '../CityLayout';
import { VILLA_DECK_Y, VILLA_GF_Y } from '../cliffcoast/CliffCoastLayout';
import { registerDetailLodGroup } from './BuildKit';
import { createNeonMaterial, getSolidMaterial } from './MaterialLibrary';

type ConsumableVisualKind =
  | 'slushie'
  | 'donut'
  | 'cocktail'
  | 'espresso'
  | 'herbal-tea'
  | 'wine-glass'
  | 'khachapuri'
  | 'wings-box';

function buildConsumableMesh(kind: ConsumableVisualKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'slushie') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.036, 0.16, 8),
      getSolidMaterial(0x1e293b, 0.3, 0.15)
    );
    cup.position.y = 0.08;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.049, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),
      createNeonMaterial(0x2cf6ff, 1.15)
    );
    dome.position.y = 0.16;
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.12, 5),
      getSolidMaterial(0xff3e9d, 0.35, 0.05)
    );
    straw.position.set(0.01, 0.21, 0);
    straw.rotation.z = -0.18;
    g.add(cup, dome, straw);
  } else if (kind === 'donut') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.075, 0.014, 8),
      getSolidMaterial(0xf8fafc, 0.35, 0.05)
    );
    plate.position.y = 0.007;
    const dough = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.018, 5, 10),
      getSolidMaterial(0xd99b43, 0.75, 0.02)
    );
    dough.rotation.x = Math.PI * 0.5;
    dough.position.y = 0.032;
    const glaze = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.015, 5, 10),
      getSolidMaterial(0xff66b2, 0.32, 0.05)
    );
    glaze.rotation.x = Math.PI * 0.5;
    glaze.position.y = 0.04;
    g.add(plate, dough, glaze);
  } else if (kind === 'cocktail') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.042, 0.01, 6),
      getSolidMaterial(0xe2e8f0, 0.18, 0.5)
    );
    base.position.y = 0.005;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.095, 5),
      getSolidMaterial(0xe2e8f0, 0.18, 0.5)
    );
    stem.position.y = 0.052;
    const bowl = new THREE.Mesh(
      new THREE.ConeGeometry(0.062, 0.085, 6),
      getSolidMaterial(0xff5fa2, 0.2, 0.1)
    );
    bowl.rotation.x = Math.PI;
    bowl.position.y = 0.135;
    const garnish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.006, 6),
      getSolidMaterial(0xfacc15, 0.5, 0.02)
    );
    garnish.position.set(0.05, 0.175, 0);
    garnish.rotation.z = 0.5;
    g.add(base, stem, bowl, garnish);
  } else if (kind === 'espresso') {
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.05, 0.01, 6),
      getSolidMaterial(0xf8fafc, 0.25, 0.1)
    );
    saucer.position.y = 0.005;
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.03, 0.075, 6),
      getSolidMaterial(0xf8fafc, 0.25, 0.1)
    );
    cup.position.y = 0.048;
    const crema = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.008, 6),
      getSolidMaterial(0x4a2511, 0.5, 0.02)
    );
    crema.position.y = 0.084;
    g.add(saucer, cup, crema);
  } else if (kind === 'herbal-tea') {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.04, 0.16, 8),
      getSolidMaterial(0x22c55e, 0.25, 0.12)
    );
    bottle.position.y = 0.08;
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.024, 0.05, 6),
      getSolidMaterial(0x16a34a, 0.25, 0.12)
    );
    neck.position.y = 0.185;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.018, 6),
      getSolidMaterial(0xfacc15, 0.4, 0.1)
    );
    cap.position.y = 0.215;
    g.add(bottle, neck, cap);
  } else if (kind === 'wine-glass') {
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.04, 0.01, 8),
      getSolidMaterial(0xe2e8f0, 0.18, 0.4)
    );
    foot.position.y = 0.005;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.095, 5),
      getSolidMaterial(0xe2e8f0, 0.18, 0.4)
    );
    stem.position.y = 0.052;
    const wine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.03, 0.095, 8),
      getSolidMaterial(0x7c1228, 0.16, 0.15)
    );
    wine.position.y = 0.145;
    g.add(foot, stem, wine);
  } else if (kind === 'khachapuri') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.095, 0.014, 8),
      getSolidMaterial(0xf3eee3, 0.4, 0.04)
    );
    plate.position.y = 0.007;
    const bread = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.038, 0.11),
      getSolidMaterial(0xd99b43, 0.78, 0.02)
    );
    bread.position.y = 0.034;
    const cheese = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.016, 0.068),
      getSolidMaterial(0xfef08a, 0.42, 0.02)
    );
    cheese.position.y = 0.056;
    const yolk = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 6, 5),
      getSolidMaterial(0xf59e0b, 0.32, 0.04)
    );
    yolk.scale.set(1, 0.55, 1);
    yolk.position.y = 0.066;
    g.add(plate, bread, cheese, yolk);
  } else {
    // wings-box (Bazooka Napalm Wings)
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.075, 0.13),
      getSolidMaterial(0xdc2626, 0.55, 0.05)
    );
    box.position.y = 0.038;
    const wings = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.035, 0.1),
      getSolidMaterial(0x9a3412, 0.7, 0.04)
    );
    wings.position.y = 0.088;
    g.add(box, wings);
  }

  return g;
}

/**
 * Procedural 1980s coastal binoculars mesh (twin dark-rubberized barrels,
 * central focus bridge, cyan accent trim rings & reflective objective lenses).
 */
export function buildBinocularsMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = getSolidMaterial(0x1b2029, 0.62, 0.25);
  const trimMat = getSolidMaterial(0x2cf6ff, 0.35, 0.45);
  const lensMat = getSolidMaterial(0x1d4ed8, 0.08, 0.85);
  const rubberMat = getSolidMaterial(0x111419, 0.85, 0.05);

  const barrelGeo = new THREE.CylinderGeometry(0.026, 0.034, 0.16, 6);
  barrelGeo.rotateX(Math.PI * 0.5);
  const lensGeo = new THREE.CylinderGeometry(0.029, 0.029, 0.008, 6);
  lensGeo.rotateX(Math.PI * 0.5);
  const eyeGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.026, 6);
  eyeGeo.rotateX(Math.PI * 0.5);
  const ringGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.008, 6);
  ringGeo.rotateX(Math.PI * 0.5);

  for (const side of [-1, 1]) {
    const x = side * 0.038;
    const barrel = new THREE.Mesh(barrelGeo, bodyMat);
    barrel.position.set(x, 0.038, 0);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(x, 0.038, -0.082);
    const eye = new THREE.Mesh(eyeGeo, rubberMat);
    eye.position.set(x, 0.038, 0.088);
    const ring = new THREE.Mesh(ringGeo, trimMat);
    ring.position.set(x, 0.038, -0.068);
    g.add(barrel, lens, eye, ring);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.05), bodyMat);
  bridge.position.set(0, 0.042, 0.01);
  const focusWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.042, 6),
    getSolidMaterial(0xd4af37, 0.32, 0.8)
  );
  focusWheel.rotation.x = Math.PI * 0.5;
  focusWheel.position.set(0, 0.056, 0.018);
  g.add(bridge, focusWheel);

  return g;
}

/**
 * Populates grabbable, mouth-consumable snacks/drinks across all 5 iconic venues
 * (24/7 Kiosk, HEDERA Lounge, Smoke on the Water, The Georgian Room, Cliffside Villa Hausbar + Bazooka)
 * and 3 grabbable telephoto binoculars (Tower 19, Palm Pier, Cliffside Villa).
 */
export function populateHandsOnWorldProps(
  parentGroup: THREE.Group,
  grabbables: GrabbableProp[]
): void {
  const container = new THREE.Group();
  container.name = 'HandsOnPropsRoot';
  parentGroup.add(container);

  const downtownGroup = new THREE.Group();
  downtownGroup.name = 'HandsOnProps:Downtown';
  container.add(downtownGroup);

  const villaGroup = new THREE.Group();
  villaGroup.name = 'HandsOnProps:CliffVilla';
  container.add(villaGroup);

  const addConsumable = (
    targetGroup: THREE.Group,
    id: string,
    label: string,
    visual: ConsumableVisualKind,
    x: number,
    y: number,
    z: number,
    spec: Omit<ConsumablePropSpec, 'respawnPos'>
  ): void => {
    const mesh = buildConsumableMesh(visual);
    mesh.position.set(x, y, z);
    targetGroup.add(mesh);

    grabbables.push({
      id,
      label,
      mesh,
      grabRadius: 0.2,
      centerOffsetY: 0.08,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.22,
      held: false,
      sleeping: true,
      consumable: {
        ...spec,
        respawnPos: new THREE.Vector3(x, y, z),
      },
    });
  };

  // 1. 24/7 Kiosk (checkout counter next to Neon Slushie machine)
  const kioskTopY = SIDEWALK_HEIGHT + 0.06 + 1.06;
  addConsumable(downtownGroup, 'consume-247-slushie', 'Neon Slushie (24/7)', 'slushie', 96.88, kioskTopY, 46.32, {
    kind: 'drink',
    healAmount: 20,
    venueLabel: '24/7 Kiosk',
  });
  addConsumable(downtownGroup, 'consume-247-donut', 'Miami Glaze Donut (24/7)', 'donut', 96.32, kioskTopY, 46.32, {
    kind: 'food',
    healAmount: 25,
    venueLabel: '24/7 Kiosk',
  });

  // 2. HEDERA Lounge (South-Wing Cocktail Bar counter)
  const hederaBarY = SIDEWALK_HEIGHT + 0.66 + 1.2;
  addConsumable(downtownGroup, 'consume-hedera-cocktail', 'Miami Sunset Cocktail (HEDERA)', 'cocktail', 78.2, hederaBarY, -21.55, {
    kind: 'drink',
    healAmount: 30,
    effect: 'tipsy',
    venueLabel: 'HEDERA Lounge',
  });
  addConsumable(downtownGroup, 'consume-hedera-espresso', 'Espresso Tonic (HEDERA)', 'espresso', 79.35, hederaBarY, -21.55, {
    kind: 'drink',
    healAmount: 25,
    venueLabel: 'HEDERA Lounge',
  });

  // 3. Smoke on the Water (small sidewalk tasting counter right in front of the dispensary)
  const smokeStandH = 0.92;
  const smokeStand = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, smokeStandH, 1.15),
    getSolidMaterial(0x335d30, 0.72, 0.08)
  );
  smokeStand.position.set(100.12, SIDEWALK_HEIGHT + smokeStandH * 0.5, 36.2);
  downtownGroup.add(smokeStand);
  const smokeTopY = SIDEWALK_HEIGHT + smokeStandH;
  addConsumable(downtownGroup, 'consume-smoke-tea', 'Herbal Sunset Tea (Smoke on the Water)', 'herbal-tea', 100.12, smokeTopY, 35.95, {
    kind: 'drink',
    healAmount: 30,
    effect: 'chill',
    venueLabel: 'Smoke on the Water',
  });
  addConsumable(downtownGroup, 'consume-smoke-snack', 'Herb-Donut (Smoke on the Water)', 'donut', 100.12, smokeTopY, 36.45, {
    kind: 'food',
    healAmount: 35,
    effect: 'chill',
    venueLabel: 'Smoke on the Water',
  });

  // 4. Georgisches Restaurant / The Georgian Room (Art Deco Cocktail Bar counter)
  const georgianBarY = SIDEWALK_HEIGHT + 0.72 + 1.17;
  addConsumable(downtownGroup, 'consume-georgian-wine', 'Saperavi-Rotwein (Georgian Room)', 'wine-glass', 86.65, georgianBarY, -64.23, {
    kind: 'drink',
    healAmount: 30,
    effect: 'tipsy',
    venueLabel: 'The Georgian Room',
  });
  addConsumable(downtownGroup, 'consume-georgian-khachapuri', 'Chatschapuri (Georgian Room)', 'khachapuri', 87.85, georgianBarY, -64.23, {
    kind: 'food',
    healAmount: 45,
    venueLabel: 'The Georgian Room',
  });

  // 5. Cliffside Villa Hausbar (Carrara Marble Kitchen Island)
  const villaBarY = VILLA_GF_Y + 0.96;
  addConsumable(villaGroup, 'consume-villa-espresso', 'Siebträger-Espresso (Cliffside Villa)', 'espresso', 142.15, villaBarY, 497.35, {
    kind: 'drink',
    healAmount: 45,
    venueLabel: 'Cliffside Villa Hausbar',
  });
  addConsumable(villaGroup, 'consume-villa-cocktail', 'Reserve Martini (Cliffside Villa)', 'cocktail', 143.25, villaBarY, 497.35, {
    kind: 'drink',
    healAmount: 55,
    effect: 'tipsy',
    venueLabel: 'Cliffside Villa Hausbar',
  });

  // 6. Bonus: Bazooka Imbiss Serving Window (Napalm Wings -> triggers Fire Burp!)
  const bazookaCounterY = SIDEWALK_HEIGHT + 1.17;
  addConsumable(downtownGroup, 'consume-bazooka-wings', "Napalm Wings '86 (Bazooka)", 'wings-box', 99.66, bazookaCounterY, 24.05, {
    kind: 'food',
    healAmount: 45,
    effect: 'fire-burp',
    venueLabel: 'Bazooka Imbiss',
  });

  // ============================================================================
  // Grabbable Optical Binoculars (Tower 19, Palm Pier, Cliffside Villa)
  // ============================================================================
  const addBinoculars = (
    targetGroup: THREE.Group,
    id: string,
    label: string,
    x: number,
    y: number,
    z: number,
    rotY: number
  ): void => {
    const mesh = buildBinocularsMesh();
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    targetGroup.add(mesh);

    grabbables.push({
      id,
      label,
      mesh,
      grabRadius: 0.24,
      centerOffsetY: 0.04,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.2,
      held: false,
      sleeping: true,
      isBinoculars: true,
    });
  };

  // Tower 19 lookout deck (right beside the lifeguard chair overlooking the ocean)
  const towerDeckY = getBeachSandHeight(LIFEGUARD_X, LIFEGUARD_Z) + 1.5;
  addBinoculars(
    downtownGroup,
    'binoculars-tower19',
    'Fernglas (Tower 19)',
    LIFEGUARD_X + 1.38,
    towerDeckY,
    LIFEGUARD_Z + 0.35,
    -Math.PI * 0.5
  );

  // Palm Pier ocean-end viewing platform bench
  addBinoculars(
    downtownGroup,
    'binoculars-palm-pier',
    'Fernglas (Palm Pier)',
    PIER_END_X - 3.6,
    PIER_DECK_Y + 0.5,
    PIER_Z - PIER_PLATFORM_HALF_WIDTH + 1.35,
    -Math.PI * 0.45
  );

  // Cliffside Villa infinity-pool sun deck overlooking the bay & yacht cove
  addBinoculars(
    villaGroup,
    'binoculars-cliff-villa',
    'Fernglas (Cliffside Villa)',
    138.9,
    VILLA_DECK_Y,
    535.0,
    -Math.PI * 0.5
  );

  // Distance-cull downtown vs. Cliffside Villa prop clusters so each district stays well inside VR triangle budgets
  registerDetailLodGroup(downtownGroup, { minX: 74, maxX: 252, minZ: -70, maxZ: 60 }, 1.25);
  registerDetailLodGroup(villaGroup, { minX: 132, maxX: 152, minZ: 492, maxZ: 545 }, 1.2);
}
