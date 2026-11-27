import * as THREE from 'three';
import type { AABB, GrabbableProp } from '../../types';
import { WorldBuilder } from '../kit/BuildKit';
import {
  createNeonMaterial,
  createWallMaterial,
  getSolidMaterial,
} from '../kit/MaterialLibrary';

export interface PlayerTentOptions {
  /** Center X of the tent footprint */
  x: number;
  /** Ground Y (sidewalk surface) */
  y: number;
  /** Center Z of the tent footprint */
  z: number;
  /** Shared tent fabric texture (silver-grey & orange) */
  fabricTex: THREE.CanvasTexture;
  /** Scene for dynamic flap/lantern meshes */
  scene: THREE.Scene;
  /** Grabbables array for interior interactive props */
  grabbables?: GrabbableProp[];
}

export interface PlayerTentHandle {
  readonly insideSpot: THREE.Vector3;
  readonly exitSpot: THREE.Vector3;
  readonly zipperHandleWorldPos: THREE.Vector3;
  isFlapOpen(): boolean;
  setFlapClosedImmediate(): void;
  openFlap(): void;
  update(elapsed: number, dt: number): void;
}

/**
 * Builds the player's walkable Skid Row starter tent at z = 90.4:
 * - Hollow double-sided dome shell with open East (+X) doorway arch
 * - 3-wall player colliders (North/South/West) so the player can sit & walk inside
 * - Cozy interior (sleeping bag, pillow, warm camping lantern, backpack, grabbable canteen)
 * - Animated two-wing fabric doorway flaps & interactive orange zipper pull handle
 */
export function buildPlayerTent(
  wb: WorldBuilder,
  opts: PlayerTentOptions
): PlayerTentHandle {
  const depthX = 2.45;
  const widthZ = 2.55;
  const height = 1.66;
  const rx = depthX * 0.5;
  const rz = widthZ * 0.5;
  const cx = opts.x;
  const baseY = opts.y;
  const cz = opts.z;

  const tentRoot = new THREE.Group();
  tentRoot.name = 'PlayerStarterTent';
  tentRoot.position.set(cx, baseY, cz);
  opts.scene.add(tentRoot);

  // Double-sided tent nylon: warm golden-hour translucency inside (emissiveIntensity <= 0.35)
  const fabricMat = createWallMaterial({
    map: opts.fabricTex,
    emissive: 0x452f1b,
    emissiveIntensity: 0.22,
    roughness: 0.78,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const floorMat = getSolidMaterial(0x1a1d24, 0.88, 0.02);
  const poleMat = getSolidMaterial(0x15171c, 0.55, 0.15);
  const sleepingBagMat = getSolidMaterial(0x1e3a5f, 0.85, 0.02);
  const sleepingBagLinerMat = getSolidMaterial(0xc2410c, 0.85, 0.02);
  const pillowMat = getSolidMaterial(0xe7dfd1, 0.9, 0.0);
  const zipperMat = getSolidMaterial(0xf97316, 0.45, 0.12);

  // Helper to deform unit hemisphere vertex into a squarish 4-corner dome
  const deformDome = (geo: THREE.SphereGeometry): void => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i);
      const uy = pos.getY(i);
      const uz = pos.getZ(i);
      const sqFactor = 1.0 + (1.0 - uy) * 0.15 * Math.abs(ux * uz) * 2.0;
      const vx = ux * rx * sqFactor;
      const vz = uz * rz * sqFactor;
      const vy = Math.pow(Math.max(0, uy), 0.76) * height;
      pos.setXYZ(i, vx, vy, vz);
    }
    geo.computeVertexNormals();
  };

  // 1. Main hollow dome shell with open East (+X) doorway gap (phi centered at PI excluded)
  const mainDomeGeo = new THREE.SphereGeometry(
    1,
    20,
    12,
    Math.PI * 1.24,
    Math.PI * 1.52,
    0,
    Math.PI * 0.5
  );
  deformDome(mainDomeGeo);
  wb.addStaticGeometry(mainDomeGeo, fabricMat, cx, baseY, cz, {
    castShadow: true,
    receiveShadow: false,
    cameraBlock: true,
    tag: 'player-tent-shell',
  });

  // 2. Crossed fiberglass dome pole arcs
  const archRadius = Math.max(rx, rz) * 0.98;
  for (const archYaw of [Math.PI * 0.25, -Math.PI * 0.25]) {
    const poleGeo = new THREE.TorusGeometry(archRadius, 0.018, 5, 16, Math.PI);
    poleGeo.scale(1.0, (height + 0.04) / archRadius, 1.0);
    wb.addStaticGeometry(poleGeo, poleMat, cx, baseY + 0.02, cz, { rotY: archYaw });
  }

  // 4. Waterproof interior floor mat (offset +0.02m, receiveShadow = false)
  wb.addInteriorSlab(depthX * 0.88, 0.04, widthZ * 0.88, cx, baseY, cz, floorMat, false, 'player-tent-floor');

  // 5. Interior furnishings: unrolled sleeping bag, pillow, camping lantern & stowed gear
  const bagY = baseY + 0.04;
  wb.placeBoxOn(1.82, 0.09, 0.82, cx - 0.14, bagY, cz, sleepingBagMat, {
    castShadow: false,
    receiveShadow: false,
  });
  // Folded orange liner cuff near the west (head) end
  wb.placeBoxOn(0.36, 0.1, 0.84, cx - 0.56, bagY + 0.01, cz, sleepingBagLinerMat, {
    castShadow: false,
    receiveShadow: false,
  });
  // Pillow at the west (-X) end
  wb.placeBoxOn(0.34, 0.13, 0.52, cx - 0.86, bagY + 0.08, cz, pillowMat, {
    castShadow: false,
    receiveShadow: false,
  });

  // Warm Camping Lantern in the north-west interior corner (zero Three.js lights; thin emissive bulb)
  const lanternX = cx - 0.62;
  const lanternZ = cz - 0.78;
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.08, 0.09, 0.08, 10),
    getSolidMaterial(0x1f2937, 0.55, 0.4),
    lanternX,
    bagY + 0.04,
    lanternZ,
    { castShadow: false }
  );
  wb.addStaticGeometry(
    new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10),
    getSolidMaterial(0xdc2626, 0.5, 0.35),
    lanternX,
    bagY + 0.25,
    lanternZ,
    { castShadow: false }
  );
  const lanternCoreMat = createNeonMaterial(0xffc266, 1.45, undefined, true);
  const lanternCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.15, 8),
    lanternCoreMat
  );
  lanternCore.position.set(lanternX - cx, 0.04 + 0.155, lanternZ - cz);
  tentRoot.add(lanternCore);

  // Grabbable vintage metal canteen inside the south-east corner of the tent
  if (opts.grabbables) {
    const canteenGroup = new THREE.Group();
    canteenGroup.position.set(cx + 0.38, bagY, cz + 0.76);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.19, 10),
      getSolidMaterial(0x3f6212, 0.55, 0.45)
    );
    body.position.y = 0.095;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.035, 8),
      getSolidMaterial(0xd1d5db, 0.35, 0.7)
    );
    cap.position.y = 0.205;
    canteenGroup.add(body, cap);
    opts.scene.add(canteenGroup);
    opts.grabbables.push({
      id: 'player-tent-canteen',
      label: 'Feldflasche',
      mesh: canteenGroup,
      grabRadius: 0.22,
      centerOffsetY: 0.1,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      held: false,
      sleeping: true,
    });
  }

  // 6. Seamless curved doorway fabric panel + interactive orange zipper pull (vanishes cleanly when unzipped)
  const doorFabricMat = createWallMaterial({
    map: opts.fabricTex,
    emissive: 0x452f1b,
    emissiveIntensity: 0.22,
    roughness: 0.8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });

  const doorFabricGeo = new THREE.SphereGeometry(
    1,
    16,
    12,
    Math.PI * 0.745,
    Math.PI * 0.51,
    0,
    Math.PI * 0.5
  );
  deformDome(doorFabricGeo);
  const doorFabricMesh = new THREE.Mesh(doorFabricGeo, doorFabricMat);
  tentRoot.add(doorFabricMesh);

  // Center zipper track & glowing orange pull tab positioned inside the closed curved seam
  const doorXLocal = rx * 0.94;
  const flapH = 1.28;
  const zipperPullMat = createNeonMaterial(0xff8c2b, 1.35, undefined, true);
  const zipperGroup = new THREE.Group();
  zipperGroup.position.set(doorXLocal - 0.04, 0.04, 0);
  const trackMesh = new THREE.Mesh(new THREE.BoxGeometry(0.025, flapH * 0.92, 0.035), zipperMat);
  trackMesh.position.y = flapH * 0.46;
  const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.07), zipperPullMat);
  pullTab.position.set(-0.06, 0.78, 0);
  const pullRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.012, 6, 12),
    getSolidMaterial(0xfef08a, 0.35, 0.5)
  );
  pullRing.position.set(-0.08, 0.70, 0);
  zipperGroup.add(trackMesh, pullTab, pullRing);
  tentRoot.add(zipperGroup);

  // 7. Three-wall player colliders (North, South, West) + full vehicle collider
  const wallThick = 0.22;
  const tentWallColliders: AABB[] = [
    // West back wall
    {
      minX: cx - rx - 0.06,
      maxX: cx - rx + wallThick,
      minY: baseY,
      maxY: baseY + height,
      minZ: cz - rz,
      maxZ: cz + rz,
      tag: 'player-tent-wall-w',
    },
    // North side wall
    {
      minX: cx - rx,
      maxX: cx + rx * 0.85,
      minY: baseY,
      maxY: baseY + height,
      minZ: cz - rz - 0.05,
      maxZ: cz - rz + wallThick,
      tag: 'player-tent-wall-n',
    },
    // South side wall
    {
      minX: cx - rx,
      maxX: cx + rx * 0.85,
      minY: baseY,
      maxY: baseY + height,
      minZ: cz + rz - wallThick,
      maxZ: cz + rz + 0.05,
      tag: 'player-tent-wall-s',
    },
  ];
  for (const box of tentWallColliders) {
    wb.addCollider(box);
  }
  wb.addVehicleCollider({
    minX: cx - rx - 0.1,
    maxX: cx + rx + 0.1,
    minY: baseY,
    maxY: baseY + height,
    minZ: cz - rz - 0.1,
    maxZ: cz + rz + 0.1,
    tag: 'player-tent-vehicle',
  });

  // Flap animation state (starts open by default until wake-up sequence closes it)
  let targetOpen = 1;
  let currentOpen = 1;

  const applyFlapPose = (openAmt: number): void => {
    const opacity = THREE.MathUtils.clamp(1 - openAmt, 0, 1);
    const visible = opacity > 0.02;
    doorFabricMesh.visible = visible;
    doorFabricMat.opacity = opacity;
    zipperGroup.visible = visible;
    if (visible) {
      pullTab.position.y = 0.78 - openAmt * 0.65;
      pullRing.position.y = 0.70 - openAmt * 0.65;
    }
  };
  applyFlapPose(currentOpen);

  const insideSpot = new THREE.Vector3(cx - 0.18, baseY + 0.05, cz);
  const exitSpot = new THREE.Vector3(cx + rx + 1.12, baseY, cz);
  const zipperHandleWorldPos = new THREE.Vector3(cx + doorXLocal - 0.07, baseY + 0.80, cz);

  return {
    insideSpot,
    exitSpot,
    zipperHandleWorldPos,
    isFlapOpen(): boolean {
      return targetOpen > 0.5;
    },
    setFlapClosedImmediate(): void {
      targetOpen = 0;
      currentOpen = 0;
      applyFlapPose(0);
    },
    openFlap(): void {
      targetOpen = 1;
    },
    update(elapsed: number, dt: number): void {
      // Subtle camping lantern warm flicker
      lanternCoreMat.emissiveIntensity = 1.38 + Math.sin(elapsed * 5.2) * 0.12 + Math.cos(elapsed * 8.7) * 0.06;

      // Gently pulse zipper handle when closed so it invites interaction
      if (targetOpen < 0.5) {
        zipperPullMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 4.2) * 0.35;
      }

      if (Math.abs(targetOpen - currentOpen) > 0.002) {
        currentOpen = THREE.MathUtils.lerp(currentOpen, targetOpen, Math.min(1, dt * 5.2));
        if (Math.abs(targetOpen - currentOpen) <= 0.002) {
          currentOpen = targetOpen;
        }
        applyFlapPose(currentOpen);
      }
    },
  };
}
