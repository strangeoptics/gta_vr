import * as THREE from 'three';
import { lerpAngle } from '../../engine/mathUtils';
import {
  buildCharacterRig,
  type CharacterRig,
  type NpcBodyBuild,
  type NpcBodyType,
  type NpcHairStyle,
} from '../kit/CharacterFactory';
import { getSolidMaterial } from '../kit/MaterialLibrary';

export interface AnimatedNpc {
  rig: CharacterRig;
  head: THREE.Group;
  rightArm?: THREE.Group;
  isIndoor: boolean;
  baseArmX: number;
  headSpeed: number;
  headAmp: number;
  armSpeed: number;
  armAmp: number;
  phase: number;
}

interface AnimatedWaiter {
  update(elapsed: number): void;
}

interface HotelCharactersResult {
  npcs: AnimatedNpc[];
  waiter: AnimatedWaiter;
}

interface NpcSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: 'seated' | 'standing' | 'stool';
  topColor: number;
  bottomColor: number;
  skinColor: number;
  hairColor: number;
  sunglasses?: boolean;
  chefHat?: boolean;
  apron?: boolean;
  cookingSpoon?: boolean;
  gesture?: 'chat' | 'bartend' | 'desk' | 'cook';
  phase: number;
}

export function buildHotelCharacters(
  parent: THREE.Group,
  layout: { terraceCenterX: number; terraceH: number; widthZ: number; floorY: number },
  indoorParent?: THREE.Group
): HotelCharactersResult {
  const npcs: AnimatedNpc[] = [];
  const indoorGroup = indoorParent ?? parent;
  const { terraceCenterX, terraceH, widthZ, floorY } = layout;
  const tx = terraceCenterX + 0.1;
  const barZ = widthZ * 0.5 - 3.0;

  const specs: NpcSpec[] = [
    // --- Café Terrace Guests (seated at the 4 bistro tables under the yellow HEDERA awning) ---
    { x: tx - 0.82, y: terraceH, z: -8.5, yaw: Math.PI * 0.5, pose: 'seated', topColor: 0xff6b9d, bottomColor: 0xf4eee6, skinColor: 0xdca583, hairColor: 0x3b2416, sunglasses: true, gesture: 'chat', phase: 0.4 },
    { x: tx + 0.82, y: terraceH, z: -8.5, yaw: -Math.PI * 0.5, pose: 'seated', topColor: 0x45d6d6, bottomColor: 0x2a293a, skinColor: 0xc98c68, hairColor: 0x1e1614, sunglasses: true, gesture: 'chat', phase: 1.9 },
    { x: tx - 0.82, y: terraceH, z: -5.0, yaw: Math.PI * 0.5, pose: 'seated', topColor: 0xf5d487, bottomColor: 0x34465e, skinColor: 0xe3b391, hairColor: 0x6e4726, sunglasses: true, gesture: 'chat', phase: 3.1 },
    { x: tx + 0.82, y: terraceH, z: 5.0, yaw: -Math.PI * 0.5, pose: 'seated', topColor: 0xc996eb, bottomColor: 0xf2ece4, skinColor: 0xd49b76, hairColor: 0x261a14, sunglasses: true, gesture: 'chat', phase: 4.2 },
    { x: tx - 0.82, y: terraceH, z: 8.5, yaw: Math.PI * 0.5, pose: 'seated', topColor: 0xf7f2eb, bottomColor: 0x2f6b66, skinColor: 0xc68862, hairColor: 0x1b1512, sunglasses: true, gesture: 'chat', phase: 5.0 },
    { x: tx + 0.82, y: terraceH, z: 8.5, yaw: -Math.PI * 0.5, pose: 'seated', topColor: 0xff8b6b, bottomColor: 0x2c2838, skinColor: 0xe0ae8c, hairColor: 0x4d301d, sunglasses: false, gesture: 'chat', phase: 2.6 },

    // --- Lobby Staff: Receptionist behind counter + Check-in Guest ---
    { x: -9.75, y: floorY, z: 0.0, yaw: Math.PI * 0.5, pose: 'standing', topColor: 0x1f6b64, bottomColor: 0x1e1d26, skinColor: 0xdba482, hairColor: 0x2b1d14, gesture: 'desk', phase: 0.8 },
    { x: -7.2, y: floorY, z: 0.4, yaw: -Math.PI * 0.5, pose: 'standing', topColor: 0xf4c27a, bottomColor: 0x323b4f, skinColor: 0xcf936e, hairColor: 0x4a2f1e, gesture: 'chat', phase: 2.1 },

    // --- Kitchen Staff: Chef (Koch) standing at the stove stirring pots ---
    { x: -14.35, y: floorY, z: 5.2, yaw: -Math.PI * 0.5, pose: 'standing', topColor: 0xfaf8f2, bottomColor: 0x252630, skinColor: 0xd9a07c, hairColor: 0x2b1c14, chefHat: true, apron: true, cookingSpoon: true, gesture: 'cook', phase: 1.7 },

    // --- Lobby Staff: Bartender behind HEDERA LOUNGE bar + 2 Guests on Bar Stools ---
    { x: 0.5, y: floorY, z: barZ + 1.05, yaw: Math.PI, pose: 'standing', topColor: 0xf7f4ef, bottomColor: 0x1e1c24, skinColor: 0xd69b78, hairColor: 0x211712, gesture: 'bartend', phase: 1.2 },
    { x: -1.15, y: floorY, z: barZ - 1.05, yaw: 0, pose: 'stool', topColor: 0xff5e94, bottomColor: 0x2b2538, skinColor: 0xe3b18f, hairColor: 0x5c3820, gesture: 'chat', phase: 3.5 },
    { x: 2.15, y: floorY, z: barZ - 1.05, yaw: 0, pose: 'stool', topColor: 0x56d8c9, bottomColor: 0x262936, skinColor: 0xc98a66, hairColor: 0x1b1512, gesture: 'chat', phase: 4.8 },

    // --- Lobby Lounge Guests seated on North-East & South-East Sofas ---
    { x: 8.6, y: floorY, z: -7.6, yaw: Math.PI, pose: 'seated', topColor: 0xf5e9d6, bottomColor: 0x3b4a62, skinColor: 0xdca480, hairColor: 0x3a2518, gesture: 'chat', phase: 1.5 },
    { x: 9.8, y: floorY, z: -10.8, yaw: 0, pose: 'seated', topColor: 0xf27d92, bottomColor: 0x2e283a, skinColor: 0xcf926d, hairColor: 0x211612, gesture: 'chat', phase: 2.9 },
    { x: 8.8, y: floorY, z: 7.6, yaw: 0, pose: 'seated', topColor: 0x62d6cc, bottomColor: 0x2b2b3a, skinColor: 0xe2b08d, hairColor: 0x664225, gesture: 'chat', phase: 0.3 },
    { x: 9.8, y: floorY, z: 10.8, yaw: Math.PI, pose: 'seated', topColor: 0xe3a8f0, bottomColor: 0x332d42, skinColor: 0xd19470, hairColor: 0x241914, gesture: 'chat', phase: 4.1 },

    // --- Bellhop / Guest near the Lobby Brass Elevators ---
    { x: -3.6, y: floorY, z: -10.0, yaw: 0.4, pose: 'standing', topColor: 0x226e67, bottomColor: 0x1c1c26, skinColor: 0xc88965, hairColor: 0x1a1412, gesture: 'desk', phase: 5.4 },
  ];

  // Small glasses / cups on terrace tables & cocktail bar for liveliness
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.3 });
  const cocktailMat = new THREE.MeshStandardMaterial({
    color: 0xff66a3,
    emissive: 0xff3e88,
    emissiveIntensity: 0.32,
    roughness: 0.2,
  });
  for (const tz of [-8.5, -5.0, 5.0, 8.5]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), cupMat);
    cup.position.set(tx - 0.18, terraceH + 0.93, tz + 0.14);
    parent.add(cup);
    const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.04, 0.16, 8), cocktailMat);
    drink.position.set(tx + 0.16, terraceH + 0.94, tz - 0.12);
    parent.add(drink);
  }
  // Vintage suitcase next to the check-in guest
  const suitcase = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.52, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x8b4c2e, roughness: 0.72 })
  );
  suitcase.position.set(-7.0, floorY + 0.26, 1.15);
  suitcase.castShadow = true;
  indoorGroup.add(suitcase);

  const chefWhiteMat = getSolidMaterial(0xfbfaf6, 0.72);
  const woodSpoonMat = getSolidMaterial(0xa46b3c, 0.78);
  const hairStyles: ReadonlyArray<NpcHairStyle> = ['short', 'wavy', 'ponytail', 'long'];
  const builds: ReadonlyArray<NpcBodyBuild> = ['average', 'slim', 'average', 'heavy'];

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const isFemale = i % 2 === 0 && !sp.chefHat && sp.gesture !== 'bartend';
    const bodyType: NpcBodyType = isFemale ? 'female' : 'male';
    const hairStyle: NpcHairStyle = isFemale
      ? i % 4 === 0
        ? 'long'
        : 'ponytail'
      : hairStyles[i % 2];
    const bodyBuild: NpcBodyBuild = sp.chefHat ? 'heavy' : builds[i % builds.length];

    const rig = buildCharacterRig({
      shirtHex: sp.topColor,
      pantsHex: sp.bottomColor,
      skinHex: sp.skinColor,
      hairHex: sp.hairColor,
      hasGlasses: sp.sunglasses,
      hasApron: sp.apron,
      apronHex: 0xfbfaf6,
      counterArmPose: sp.pose !== 'standing' || sp.gesture === 'bartend' || sp.gesture === 'desk',
      bodyBuild,
      bodyType,
      hairStyle,
    });

    // Ground standing rigs flush at sp.y; lower & bend knees cleanly for seated / bar-stool poses
    const yOffset = sp.pose === 'seated' ? -0.36 : sp.pose === 'stool' ? -0.12 : 0;
    rig.root.position.set(sp.x, sp.y + yOffset, sp.z);
    rig.root.rotation.y = sp.yaw;

    if (sp.pose === 'seated') {
      rig.leftLeg.rotation.x = -1.42;
      rig.rightLeg.rotation.x = -1.42;
      rig.leftShin.rotation.x = 1.42;
      rig.rightShin.rotation.x = 1.42;
    } else if (sp.pose === 'stool') {
      rig.leftLeg.rotation.x = -1.12;
      rig.rightLeg.rotation.x = -1.12;
      rig.leftShin.rotation.x = 1.12;
      rig.rightShin.rotation.x = 1.12;
    }

    // Tall white chef toque hat (Kochmütze) attached cleanly to sculpted head
    if (sp.chefHat) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.122, 0.11, 12), chefWhiteMat);
      band.position.set(0, 0.24, 0);
      rig.head.add(band);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 8), chefWhiteMat);
      puff.scale.set(1.0, 0.72, 1.0);
      puff.position.set(0, 0.35, 0);
      rig.head.add(puff);
    }

    // Wooden cooking spoon held in the chef's right hand
    if (sp.cookingSpoon) {
      const spoon = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 6), woodSpoonMat);
      spoon.position.set(0, -0.25, 0.12);
      spoon.rotation.x = Math.PI * 0.38;
      rig.rightForearm.add(spoon);
    }

    const isIndoor = sp.x < terraceCenterX - 3.0;
    (isIndoor ? indoorGroup : parent).add(rig.root);

    const isBartend = sp.gesture === 'bartend';
    const isCook = sp.gesture === 'cook';
    npcs.push({
      rig,
      head: rig.head,
      rightArm: rig.rightArm,
      isIndoor,
      baseArmX: isCook ? -0.92 : isBartend ? -0.82 : sp.pose === 'standing' ? -0.22 : -0.62,
      headSpeed: isCook ? 0.85 : isBartend ? 0.9 : 0.55 + (sp.phase % 0.4),
      headAmp: isCook ? 0.22 : isBartend ? 0.35 : 0.26,
      armSpeed: isCook ? 3.8 : isBartend ? 3.2 : 1.1,
      armAmp: isCook ? 0.24 : isBartend ? 0.3 : 0.12,
      phase: sp.phase,
    });
  }

  // --- Animated Waiter (Kellner) bringing dishes from the Kitchen to the 4 Terrace Tables ---
  const waiter = buildAnimatedTerraceWaiter(parent, floorY, terraceCenterX);

  return { npcs, waiter };
}

/**
 * Builds an animated 1980s hotel waiter who picks up dishes at the kitchen pass-through,
 * walks out through the lobby onto the café terrace, serves each bistro table in rotation,
 * and returns to the kitchen for the next order.
 */
function buildAnimatedTerraceWaiter(
  parent: THREE.Group,
  floorY: number,
  terraceCenterX: number
): AnimatedWaiter {
  const rig = buildCharacterRig({
    shirtHex: 0x1b1a22, // Classic black waiter vest
    innerTeeHex: 0xf8f6f0, // Crisp white dress shirt front
    pantsHex: 0x191820,
    skinHex: 0xdca480,
    hairHex: 0x221814,
    hasApron: true,
    apronHex: 0xf8f6f0,
    bodyBuild: 'slim',
    bodyType: 'male',
    hairStyle: 'short',
  });
  const group = rig.root;
  group.name = 'HederaTerraceWaiter';

  const bowTieMat = getSolidMaterial(0xb8283e, 0.65);
  const trayMat = getSolidMaterial(0xdce2e8, 0.2, 0.88);
  const plateMat = getSolidMaterial(0xfaf8f2, 0.28);
  const clocheMat = getSolidMaterial(0xe6be5c, 0.24, 0.82);
  const drinkMat = new THREE.MeshStandardMaterial({
    color: 0xff6b9d,
    emissive: 0xff3e88,
    emissiveIntensity: 0.32,
    roughness: 0.2,
  });

  // Crimson bow tie at collar
  const bowTie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.036), bowTieMat);
  bowTie.position.set(0, 0.49, 0.135);
  rig.torso.add(bowTie);

  // Right arm bent forward to carry the silver serving tray
  rig.rightArm.rotation.x = -0.35;
  rig.rightForearm.rotation.x = -1.15;

  // Silver serving tray + cloche & drink held on right hand
  const trayGroup = new THREE.Group();
  trayGroup.position.set(0.03, -0.24, 0.04);
  trayGroup.rotation.x = 1.5; // Keep tray level while forearm points forward
  const trayDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.025, 16), trayMat);
  trayGroup.add(trayDisc);

  const dishGroup = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.025, 12), plateMat);
  plate.position.set(-0.04, 0.025, -0.02);
  const cloche = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), clocheMat);
  cloche.position.set(-0.04, 0.035, -0.02);
  const clocheKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), clocheMat);
  clocheKnob.position.set(-0.04, 0.175, -0.02);
  const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.14, 8), drinkMat);
  drink.position.set(0.13, 0.08, 0.06);
  dishGroup.add(plate, cloche, clocheKnob, drink);
  trayGroup.add(dishGroup);

  rig.rightForearm.add(trayGroup);
  parent.add(group);

  // Build deterministic cyclic timeline across all 4 terrace tables
  interface WaiterStep {
    kind: 'walk' | 'pause';
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    yaw: number;
    duration: number;
    hasDish: boolean;
    serving: boolean;
  }

  const walkSpeed = 2.35; // m/s brisk waiter pace
  const terraceLaneX = terraceCenterX - 1.9; // Clean aisle between hotel wall and inner chairs
  const tableZs = [-8.5, -5.0, 5.0, 8.5];

  const steps: WaiterStep[] = [];
  const addWalkChain = (pts: Array<[number, number]>, hasDish: boolean): void => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const dist = Math.hypot(x1 - x0, z1 - z0);
      if (dist < 0.05) continue;
      steps.push({
        kind: 'walk',
        x0,
        z0,
        x1,
        z1,
        yaw: Math.atan2(x1 - x0, z1 - z0),
        duration: dist / walkSpeed,
        hasDish,
        serving: false,
      });
    }
  };

  for (const tz of tableZs) {
    // 1. Pause at kitchen pass-through counter to pick up fresh order
    steps.push({
      kind: 'pause',
      x0: -12.1,
      z0: 4.5,
      x1: -12.1,
      z1: 4.5,
      yaw: Math.PI, // Facing north towards the pass-through counter
      duration: 1.8,
      hasDish: true,
      serving: false,
    });

    // 2. Walk from kitchen -> lobby south-center aisle -> main entrance -> terrace table
    addWalkChain(
      [
        [-12.1, 4.5],
        [-11.7, 7.6],
        [-7.2, 7.6],
        [-6.2, 3.2],
        [5.8, 3.2],
        [15.0, 0.4],
        [terraceLaneX, 0.0],
        [terraceLaneX, tz],
      ],
      true
    );

    // 3. Pause at bistro table to serve guests
    steps.push({
      kind: 'pause',
      x0: terraceLaneX,
      z0: tz,
      x1: terraceLaneX,
      z1: tz,
      yaw: Math.PI * 0.5, // Facing east towards the bistro table
      duration: 2.2,
      hasDish: true,
      serving: true,
    });

    // 4. Return with empty tray to the kitchen
    addWalkChain(
      [
        [terraceLaneX, tz],
        [terraceLaneX, 0.0],
        [15.0, 0.4],
        [5.8, 3.2],
        [-6.2, 3.2],
        [-7.2, 7.6],
        [-11.7, 7.6],
        [-12.1, 4.5],
      ],
      false
    );
  }

  let totalDuration = 0;
  for (const st of steps) totalDuration += st.duration;

  let smoothYaw = Math.PI;
  let yawInit = false;

  return {
    update(elapsed: number): void {
      let t = elapsed % totalDuration;
      let cur = steps[0];
      for (let i = 0; i < steps.length; i++) {
        if (t <= steps[i].duration || i === steps.length - 1) {
          cur = steps[i];
          break;
        }
        t -= steps[i].duration;
      }

      const frac = cur.duration > 0 ? Math.min(1, t / cur.duration) : 0;
      const wx = cur.x0 + (cur.x1 - cur.x0) * frac;
      const wz = cur.z0 + (cur.z1 - cur.z0) * frac;

      // Smooth shortest-angle yaw interpolation
      if (!yawInit) {
        smoothYaw = cur.yaw;
        yawInit = true;
      } else {
        smoothYaw = lerpAngle(smoothYaw, cur.yaw, 0.14);
      }

      const isWalking = cur.kind === 'walk';
      if (rig.lodTier === 2) return;
      if (!rig.shouldAnimateJoints) {
        group.position.set(wx, floorY, wz);
        group.rotation.y = smoothYaw;
        return;
      }

      const walkCycle = elapsed * 8.2;
      const bob = isWalking ? Math.abs(Math.sin(walkCycle)) * 0.04 : 0;

      group.position.set(wx, floorY + bob, wz);
      group.rotation.y = smoothYaw;

      if (isWalking) {
        const swing = Math.sin(walkCycle) * 0.48;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftShin.rotation.x = Math.max(0, -swing) * 0.65;
        rig.rightShin.rotation.x = Math.max(0, swing) * 0.65;
        rig.leftArm.rotation.x = -swing * 0.6;
        rig.rightArm.rotation.x = -0.35 + Math.sin(walkCycle) * 0.04;
      } else {
        rig.leftLeg.rotation.x *= 0.85;
        rig.rightLeg.rotation.x *= 0.85;
        rig.leftShin.rotation.x *= 0.85;
        rig.rightShin.rotation.x *= 0.85;
        rig.leftArm.rotation.x *= 0.85;
        rig.rightArm.rotation.x = -0.35 + (cur.serving ? -0.16 * Math.sin(frac * Math.PI) : 0);
      }

      rig.head.rotation.y = Math.sin(elapsed * 1.1) * 0.16;
      // Dish disappears halfway through serving pause as it's placed for the guests
      dishGroup.visible = cur.hasDish && (!cur.serving || frac < 0.65);
    },
  };
}

export function buildFrontPalms(parent: THREE.Group, lx: number, lz: number): void {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f5542, roughness: 0.92 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3b693c, roughness: 0.84 });

  const specs = [
    { x: lx, z: lz, h: 17.5, leanZ: 0.12 },
    { x: lx + 0.6, z: lz + 1.3, h: 10.5, leanZ: -0.08 },
  ];

  const frondGeo = new THREE.ConeGeometry(0.45, 3.6, 4);
  frondGeo.rotateX(Math.PI * 0.5);
  frondGeo.scale(1, 0.22, 1);
  frondGeo.translate(0, 0, 1.7);

  for (const sp of specs) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, sp.h, 8), trunkMat);
    trunk.position.set(sp.x, sp.h * 0.5, sp.z);
    trunk.rotation.x = sp.leanZ * 0.15;
    trunk.castShadow = true;
    parent.add(trunk);

    for (let f = 0; f < 9; f++) {
      const frond = new THREE.Mesh(frondGeo, frondMat);
      frond.position.set(sp.x, sp.h - 0.1, sp.z);
      frond.rotation.order = 'YXZ';
      frond.rotation.set(0.32 + (f % 3) * 0.14, (f / 9) * Math.PI * 2, 0);
      frond.castShadow = true;
      parent.add(frond);
    }
  }
}

