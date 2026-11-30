import * as THREE from 'three';
import type { AABB, BazookaStaffDoorHandle, GrabbableProp, WorldInteractable } from '../../types';
import type { WorldBuilder } from '../kit/BuildKit';
import {
  createCanvas,
  createNeonMaterial,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import {
  INGREDIENTS,
  type BurgerIngredientId,
} from './BazookaRecipes';
import type { BazookaActionResult, BazookaCookingService } from './BazookaCookingService';

export interface BazookaKitchenDeps {
  kit: WorldBuilder;
  interactables?: WorldInteractable[];
  baseY: number;
  frontX: number;
  kitMinX: number;
  z0: number;
  lowerH: number;
  terracottaMat: THREE.Material;
  whiteTrimMat: THREE.Material;
  chromeMat: THREE.Material;
  darkMetalMat: THREE.Material;
  service: BazookaCookingService;
  onAction: (result: BazookaActionResult) => void;
}

export interface BazookaKitchenHandle {
  readonly staffDoor: BazookaStaffDoorHandle;
  update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void;
  syncBurgerVisuals(): void;
}

function getStaffSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('bazooka-staff-door-sign', () => {
    const [c, ctx] = createCanvas(256, 80);
    ctx.fillStyle = '#141518';
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = '#f5d428';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 72);
    ctx.fillStyle = '#f5d428';
    ctx.font = '900 34px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PERSONAL', 128, 42);
    return makeCanvasTexture(c);
  });
}

function getStationTagTexture(key: string, title: string, accentHex: string): THREE.CanvasTexture {
  return getCachedTexture(`bazooka-station-tag-${key}`, () => {
    const [c, ctx] = createCanvas(256, 72);
    ctx.fillStyle = '#181920';
    ctx.fillRect(0, 0, 256, 72);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 128, 38);
    return makeCanvasTexture(c);
  });
}

/**
 * Builds the walkable North-wall staff door, 5 3D ingredient stations,
 * pooled live 3D burger assembly stack, and kitchen [F] interactables inside Bazooka Imbiss.
 */
export function buildBazookaKitchen3D(deps: BazookaKitchenDeps): BazookaKitchenHandle {
  const {
    kit,
    interactables,
    baseY,
    frontX,
    kitMinX,
    z0,
    lowerH,
    terracottaMat,
    whiteTrimMat,
    chromeMat,
    darkMetalMat,
    service,
    onAction,
  } = deps;

  const floorY = baseY + 0.14;
  const counterTopY = floorY + 0.95; // Stainless prep counter sits at baseY + 0.14, height 0.95
  const prepX = kitMinX + 1.0;       // 94.2

  // 1. North-Wall Staff Door opening at x ∈ [93.55, 94.90] (width 1.35m, height 2.45m)
  const doorMinX = kitMinX + 0.35;   // 93.55
  const doorW = 1.35;
  const doorMaxX = doorMinX + doorW; // 94.90
  const doorCenterX = (doorMinX + doorMaxX) * 0.5;
  const doorH = 2.45;

  // Solid West jamb pillar (x = 93.2 .. 93.55) & upper lintel above door
  kit.placeBoxOn(0.35, lowerH, 0.55, kitMinX + 0.175, baseY, z0 + 0.275, terracottaMat, {
    collidePlayer: true,
    cameraBlock: true,
    tag: 'bazooka-north-jamb-w',
  });
  kit.placeBoxOn(doorW, lowerH - doorH, 0.55, doorCenterX, baseY + doorH, z0 + 0.275, terracottaMat, {
    cameraBlock: true,
  });
  // White door frame jambs + header
  kit.addBox(0.08, doorH, 0.24, doorMinX + 0.04, baseY + doorH * 0.5, z0 + 0.16, whiteTrimMat, {
    castShadow: false,
  });
  kit.addBox(0.08, doorH, 0.24, doorMaxX - 0.04, baseY + doorH * 0.5, z0 + 0.16, whiteTrimMat, {
    castShadow: false,
  });
  kit.addBox(doorW, 0.08, 0.24, doorCenterX, baseY + doorH - 0.04, z0 + 0.16, whiteTrimMat, {
    castShadow: false,
  });

  // Yellow/Black "PERSONAL" sign above North staff door
  const staffSignMat = new THREE.MeshStandardMaterial({
    map: getStaffSignTexture(),
    roughness: 0.45,
  });
  kit.addBox(1.26, 0.38, 0.08, doorCenterX, baseY + doorH + 0.28, z0 - 0.04, staffSignMat, {
    castShadow: false,
  });

  // Dynamic Player Collider for the Staff Door (closed blocks, open drops below floor)
  const doorCollider: AABB = {
    minX: doorMinX,
    maxX: doorMaxX,
    minY: baseY,
    maxY: baseY + doorH,
    minZ: z0 - 0.05,
    maxZ: z0 + 0.55,
    tag: 'bazooka-staff-door',
  };
  kit.addCollider(doorCollider);

  // Solid player collider for the stainless prep counter so player walks neatly in the kitchen aisle
  kit.addCollider({
    minX: kitMinX + 0.42,
    maxX: kitMinX + 1.58,
    minY: floorY,
    maxY: counterTopY + 0.2,
    minZ: z0 + 3.6,
    maxZ: z0 + 10.0,
    tag: 'bazooka-prep-counter',
  });

  // Animated swinging staff door leaf (pivots inward around West jamb)
  const doorPivot = new THREE.Group();
  doorPivot.name = 'Bazooka-StaffDoor-Pivot';
  doorPivot.position.set(doorMinX + 0.06, baseY, z0 + 0.24);

  const doorLeafMat = getSolidMaterial(0x2b2f3a, 0.55, 0.35);
  const doorClearY = 0.17;
  const leafH = doorH - doorClearY - 0.04;
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.18, leafH, 0.065), doorLeafMat);
  doorLeaf.position.set((doorW - 0.14) * 0.5, doorClearY + leafH * 0.5, 0);
  doorLeaf.castShadow = true;
  doorPivot.add(doorLeaf);

  // Door window & stainless handle
  const doorWindow = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.54, 0.115),
    getSolidMaterial(0x94a3b8, 0.2, 0.7)
  );
  doorWindow.position.set((doorW - 0.14) * 0.5, 1.58, 0);
  doorPivot.add(doorWindow);

  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.16), chromeMat);
  doorHandle.position.set(doorW - 0.28, 1.04, 0);
  doorPivot.add(doorHandle);
  kit.group.add(doorPivot);

  // Pulsing yellow entry marker outside North staff door when JobAccepted
  const entryMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xf5d428,
    emissive: 0xf5d428,
    emissiveIntensity: 1.4,
    roughness: 0.3,
    transparent: true,
    opacity: 0.88,
  });
  const entryMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.66, 24).rotateX(-Math.PI * 0.5),
    entryMarkerMat
  );
  entryMarker.position.set(doorCenterX, baseY + 0.03, z0 - 0.85);
  entryMarker.visible = false;
  kit.group.add(entryMarker);

  // 2. Five 3D Ingredient Stations along the Stainless Prep Counter (x = 94.2, z = 20.2 .. 25.4)
  const bunMat = getSolidMaterial(0xdfa147, 0.72, 0.02);
  const basketMat = getSolidMaterial(0x7c4a24, 0.86, 0.02);
  const grillMat = getSolidMaterial(0x1f2026, 0.62, 0.65);
  const pattyMat = getSolidMaterial(0x4a2511, 0.78, 0.04);
  const cheeseMat = getSolidMaterial(0xfacc15, 0.48, 0.02);
  const lettuceMat = getSolidMaterial(0x22c55e, 0.72, 0.02);
  const spicyBottleMat = getSolidMaterial(0xdc2626, 0.35, 0.1);
  const jalapenoMat = getSolidMaterial(0x15803d, 0.6, 0.04);

  const addStationLabel = (z: number, key: string, title: string, accentHex: string): void => {
    const tagMat = new THREE.MeshStandardMaterial({
      map: getStationTagTexture(key, title, accentHex),
      roughness: 0.45,
    });
    kit.addBox(0.04, 0.24, 0.86, kitMinX + 0.4, counterTopY + 0.48, z, tagMat, {
      castShadow: false,
    });
  };

  // Station 1: Brötchen-Korb (z = 20.2)
  const zBun = z0 + 4.2;
  kit.placeBoxOn(0.56, 0.16, 0.78, prepX, counterTopY, zBun, basketMat, { castShadow: false });
  for (const dz of [-0.2, 0.0, 0.2]) {
    kit.placeBoxOn(0.24, 0.1, 0.22, prepX + 0.04, counterTopY + 0.16, zBun + dz, bunMat, {
      castShadow: false,
    });
  }
  addStationLabel(zBun, 'bun', 'BRÖTCHEN', '#f5d428');

  // Station 2: Grill-Platte (z = 21.6)
  const zGrill = z0 + 5.6;
  kit.placeBoxOn(0.76, 0.08, 1.12, prepX, counterTopY, zGrill, grillMat, { castShadow: false });
  kit.addBox(
    0.04,
    0.04,
    0.96,
    prepX + 0.38,
    counterTopY + 0.04,
    zGrill,
    createNeonMaterial(0xff5a1f, 1.3),
    { castShadow: false }
  );
  for (const [dx, dz] of [[-0.14, -0.26], [0.14, -0.26], [-0.14, 0.26], [0.14, 0.26]]) {
    kit.placeBoxOn(0.22, 0.045, 0.22, prepX + dx, counterTopY + 0.08, zGrill + dz, pattyMat, {
      castShadow: false,
    });
  }
  addStationLabel(zGrill, 'grill', 'GRILL · PATTY', '#f97316');

  // Station 3: Käse-Behälter (z = 23.0)
  const zCheese = z0 + 7.0;
  kit.placeBoxOn(0.52, 0.12, 0.72, prepX, counterTopY, zCheese, chromeMat, { castShadow: false });
  kit.placeBoxOn(0.42, 0.08, 0.62, prepX, counterTopY + 0.08, zCheese, cheeseMat, {
    castShadow: false,
  });
  addStationLabel(zCheese, 'cheese', 'CHEDDAR-KÄSE', '#facc15');

  // Station 4: Salat-Behälter (z = 24.2)
  const zLettuce = z0 + 8.2;
  kit.placeBoxOn(0.52, 0.12, 0.72, prepX, counterTopY, zLettuce, chromeMat, { castShadow: false });
  kit.placeBoxOn(0.42, 0.09, 0.62, prepX, counterTopY + 0.08, zLettuce, lettuceMat, {
    castShadow: false,
  });
  addStationLabel(zLettuce, 'lettuce', 'SALAT', '#22c55e');

  // Station 5: Bazooka-Sauce & Jalapeños (z = 25.4)
  const zSpicy = z0 + 9.4;
  kit.placeBoxOn(0.46, 0.1, 0.56, prepX, counterTopY, zSpicy + 0.12, chromeMat, { castShadow: false });
  kit.placeBoxOn(0.36, 0.06, 0.46, prepX, counterTopY + 0.07, zSpicy + 0.12, jalapenoMat, {
    castShadow: false,
  });
  kit.placeBoxOn(0.11, 0.26, 0.11, prepX + 0.06, counterTopY, zSpicy - 0.26, spicyBottleMat, {
    castShadow: false,
  });
  addStationLabel(zSpicy, 'spicy', 'SPICY-SAUCE', '#ef4444');

  // 3. Kitchen Trash Can near East counter south end (x = 98.35, z = 26.8)
  const trashX = frontX - 1.15;
  const trashZ = z0 + 10.8;
  kit.placeBoxOn(0.54, 0.76, 0.54, trashX, floorY, trashZ, darkMetalMat, {
    castShadow: true,
    receiveShadow: true,
    collidePlayer: true,
    tag: 'bazooka-kitchen-trash',
  });
  kit.placeBoxOn(0.44, 0.04, 0.44, trashX, floorY + 0.76, trashZ, getSolidMaterial(0x111216, 0.9, 0.1), {
    castShadow: false,
  });

  // 3b. Wall-mounted Time Clock ("STEMPELUHR") next to the North door for clocking out early
  const clockZ = z0 + 2.3;
  kit.addBox(0.14, 0.46, 0.34, kitMinX + 0.42, floorY + 1.48, clockZ, darkMetalMat, {
    castShadow: false,
  });
  kit.addBox(
    0.04,
    0.16,
    0.26,
    kitMinX + 0.5,
    floorY + 1.56,
    clockZ,
    new THREE.MeshStandardMaterial({
      map: getStationTagTexture('timeclock', 'ABSTEMPELN', '#ef4444'),
      roughness: 0.4,
    }),
    { castShadow: false }
  );
  const clockLedMat = createNeonMaterial(0xef4444, 1.35);
  const clockLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.08), clockLedMat);
  clockLed.position.set(kitMinX + 0.5, floorY + 1.38, clockZ);
  kit.group.add(clockLed);

  // 3c. In-World 3D Kitchen Order Monitor (readable directly in VR & Desktop!)
  const [monitorCanvas, monitorCtx] = createCanvas(512, 256);
  const monitorTex = makeCanvasTexture(monitorCanvas);
  const monitorScreenMat = new THREE.MeshStandardMaterial({
    map: monitorTex,
    emissive: 0xffffff,
    emissiveMap: monitorTex,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });
  const monitorZ = z0 + 7.0; // Centered above prep stations
  const monitorY = counterTopY + 1.08;
  kit.addBox(0.1, 0.88, 1.74, kitMinX + 0.42, monitorY, monitorZ, darkMetalMat, {
    castShadow: false,
  });
  const monitorScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.78), monitorScreenMat);
  monitorScreen.position.set(kitMinX + 0.48, monitorY, monitorZ);
  monitorScreen.rotation.y = Math.PI * 0.5; // Facing +X toward player in kitchen aisle
  kit.group.add(monitorScreen);

  let lastMonitorKey = '';
  const redrawOrderMonitor = (): void => {
    const snap = service.getHudSnapshot();
    const key = snap
      ? `${snap.orderIndex}/${snap.totalOrders}:${snap.recipeName}:${snap.currentLayers.join(',')}`
      : `idle:${service.getState()}`;
    if (key === lastMonitorKey) return;
    lastMonitorKey = key;

    const ctx = monitorCtx;
    ctx.fillStyle = '#0f111a';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = snap ? '#f5d428' : '#2cf6ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 246);

    if (!snap) {
      ctx.fillStyle = '#f5d428';
      ctx.font = '900 32px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BAZOOKA BESTELLMONITOR', 256, 86);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        service.getState() === 'Cooldown'
          ? 'Pause — nächste Schicht bald bereit'
          : 'Keine offene Bestellung',
        256,
        148
      );
      ctx.fillStyle = '#2cf6ff';
      ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Job am Anzeigenbrett (Ocean Drive, z 64) annehmen', 256, 196);
      ctx.textAlign = 'left';
      monitorTex.needsUpdate = true;
      return;
    }

    // Active order header
    ctx.fillStyle = '#1b1e2e';
    ctx.fillRect(10, 10, 492, 54);
    ctx.fillStyle = '#f5d428';
    ctx.font = '900 24px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🍔 AUFTRAG ${snap.orderIndex} / ${snap.totalOrders}`, 22, 46);
    ctx.fillStyle = '#2cf6ff';
    ctx.textAlign = 'right';
    ctx.fillText(snap.recipeName.toUpperCase(), 490, 46);
    ctx.textAlign = 'left';

    // Ingredient checklist grid (2 columns, bottom-to-top order)
    const layers = snap.targetLayers;
    const current = snap.currentLayers;
    for (let i = 0; i < layers.length; i++) {
      const targetId = layers[i];
      const placedId = current[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = 18 + col * 242;
      const by = 78 + row * 54;
      const bw = 232;
      const bh = 44;

      let bg = 'rgba(255,255,255,0.07)';
      let border = 'rgba(255,255,255,0.22)';
      let textCol = '#e2e8f0';
      let prefix = `${i + 1}. `;

      if (placedId !== undefined) {
        if (placedId === targetId) {
          bg = 'rgba(34, 197, 94, 0.28)';
          border = '#22c55e';
          textCol = '#bbf7d0';
          prefix = '✓ ';
        } else {
          bg = 'rgba(239, 68, 68, 0.3)';
          border = '#ef4444';
          textCol = '#fecaca';
          prefix = '✗ ';
        }
      } else if (i === current.length) {
        bg = 'rgba(245, 212, 40, 0.24)';
        border = '#f5d428';
        textCol = '#fef08a';
        prefix = '▶ ';
      }

      ctx.fillStyle = bg;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = textCol;
      ctx.font = '800 21px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`${prefix}${INGREDIENTS[targetId].shortLabel}`, bx + 12, by + 29);
    }

    monitorTex.needsUpdate = true;
  };
  redrawOrderMonitor();

  // 4. Live 3D Burger Assembly Tray on the East Serving Counter (x = 98.85, z = 23.0)
  const serveX = frontX - 0.65; // 98.85
  const serveZ = z0 + 7.0;      // 23.0
  const serveTopY = baseY + 1.17;

  kit.placeBoxOn(0.46, 0.03, 0.62, serveX, serveTopY, serveZ, getSolidMaterial(0xdc2626, 0.42, 0.08), {
    castShadow: false,
  });
  kit.placeBoxOn(0.38, 0.01, 0.52, serveX, serveTopY + 0.03, serveZ, getSolidMaterial(0xfef9c3, 0.85, 0.0), {
    castShadow: false,
  });

  // Pre-allocated pooled 3D Burger Layer Meshes (zero hot-loop allocations)
  const burgerGroup = new THREE.Group();
  burgerGroup.name = 'Bazooka-LiveBurgerStack';
  burgerGroup.position.set(serveX, serveTopY + 0.04, serveZ);
  kit.group.add(burgerGroup);

  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 14);
  const cheeseGeo = new THREE.BoxGeometry(1, 1, 1);
  const bunTopGeo = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);

  const ingredientMats: Record<BurgerIngredientId, THREE.MeshStandardMaterial> = {
    bun_bottom: getSolidMaterial(INGREDIENTS.bun_bottom.colorHex, 0.75, 0.02),
    patty: getSolidMaterial(INGREDIENTS.patty.colorHex, 0.8, 0.04),
    cheese: getSolidMaterial(INGREDIENTS.cheese.colorHex, 0.45, 0.02),
    lettuce: getSolidMaterial(INGREDIENTS.lettuce.colorHex, 0.72, 0.02),
    spicy: getSolidMaterial(INGREDIENTS.spicy.colorHex, 0.42, 0.08),
    bun_top: getSolidMaterial(INGREDIENTS.bun_top.colorHex, 0.68, 0.02),
  };

  const layerPool: THREE.Mesh[] = [];
  for (let i = 0; i < service.config.maxBurgerLayers; i++) {
    const mesh = new THREE.Mesh(cylGeo, ingredientMats.patty);
    mesh.visible = false;
    mesh.castShadow = true;
    burgerGroup.add(mesh);
    layerPool.push(mesh);
  }

  const syncBurgerVisuals = (): void => {
    const layers = service.getCurrentLayers();
    let curY = 0;
    for (let i = 0; i < layerPool.length; i++) {
      const mesh = layerPool[i];
      if (i >= layers.length) {
        mesh.visible = false;
        continue;
      }
      const id = layers[i];
      const def = INGREDIENTS[id];
      mesh.visible = true;
      mesh.material = ingredientMats[id];
      mesh.rotation.set(0, 0, 0);

      if (id === 'cheese') {
        mesh.geometry = cheeseGeo;
        const size = def.radius * 1.85;
        mesh.scale.set(size, def.thickness, size);
        mesh.position.set(0, curY + def.thickness * 0.5, 0);
        mesh.rotation.y = (i % 2 === 0 ? 0.25 : -0.3);
      } else if (id === 'bun_top') {
        mesh.geometry = bunTopGeo;
        mesh.scale.set(def.radius, def.thickness * 1.45, def.radius);
        mesh.position.set(0, curY, 0);
      } else {
        mesh.geometry = cylGeo;
        mesh.scale.set(def.radius, def.thickness, def.radius);
        mesh.position.set(0, curY + def.thickness * 0.5, 0);
      }
      curY += def.thickness;
    }
  };

  const triggerAndSync = (res: BazookaActionResult): void => {
    syncBurgerVisuals();
    onAction(res);
  };

  let playerInsideKitchen = false;
  let onDoorChanged: ((open: boolean, broken: boolean) => void) | null = null;

  // 5. Register all Kitchen & Door Interactables
  if (interactables) {
    interactables.push(
      {
        id: 'bazooka-staff-door',
        label: '[F] Bazooka Personaltür öffnen',
        getLabel: () => {
          if (service.getState() === 'JobAccepted') {
            return '[F] Bazooka-Küche betreten & Schicht starten';
          }
          if (doorBrokenOpen) {
            return doorManualOpen ? '[F] Personaltür schließen' : '[F] Personaltür öffnen';
          }
          if (service.isDoorOpen()) {
            return '[F] Personaltür schließen';
          }
          if (playerInsideKitchen) {
            return '[F] Personaltür öffnen (Küche verlassen)';
          }
          if (service.isJobActive()) {
            return '[F] Personaltür öffnen';
          }
          return breakInHits === 0
            ? '[F] Personaltür aufbrechen (verschlossen)'
            : `[F] Personaltür aufbrechen (${breakInHits}/3)`;
        },
        position: new THREE.Vector3(doorCenterX, baseY + 1.1, z0 + 0.18),
        radius: 2.45,
        onInteract: () => {
          if (service.getState() === 'JobAccepted') {
            doorManualOpen = true;
            triggerAndSync(service.interactStaffDoor(playerInsideKitchen));
            onDoorChanged?.(true, doorBrokenOpen);
            return;
          }
          if (doorBrokenOpen) {
            doorManualOpen = !doorManualOpen;
            onDoorChanged?.(doorManualOpen, true);
            onAction({
              ok: true,
              sound: 'ui',
              message: doorManualOpen
                ? '🚪 Personaltür geöffnet.'
                : '🚪 Personaltür geschlossen — Zugang blockiert.',
            });
            return;
          }
          if (service.isJobActive() || service.isDoorOpen()) {
            triggerAndSync(service.interactStaffDoor(playerInsideKitchen));
            onDoorChanged?.(service.isDoorOpen(), doorBrokenOpen);
            return;
          }
          if (playerInsideKitchen) {
            doorBrokenOpen = true;
            doorManualOpen = true;
            onDoorChanged?.(true, true);
            onAction({
              ok: true,
              sound: 'ui',
              message: '🚪 Personaltür von innen entriegelt & geöffnet.',
            });
            return;
          }
          breakInHits++;
          doorShakeTimer = 0.28;
          if (breakInHits >= 3) {
            doorBrokenOpen = true;
            doorManualOpen = true;
            onDoorChanged?.(true, true);
            onAction({
              ok: true,
              sound: 'place',
              message: '💥 KRACH! Personaltür aufgebrochen — mit [F] kannst du sie jederzeit schließen/öffnen!',
            });
          } else {
            onAction({
              ok: false,
              sound: 'empty',
              message: `🚪 Du rüttelst am Schloss der Personaltür (${breakInHits}/3) — noch fester!`,
            });
          }
        },
      },
      {
        id: 'bazooka-station-bun',
        label: '[F] Brötchen auflegen',
        getLabel: () =>
          service.getCurrentLayers().length === 0
            ? '[F] Brötchen-Boden auflegen'
            : '[F] Brötchen-Deckel auflegen',
        position: new THREE.Vector3(prepX + 0.55, floorY + 1.0, zBun),
        radius: 1.55,
        onInteract: () => triggerAndSync(service.addSmartBun()),
      },
      {
        id: 'bazooka-station-patty',
        label: '[F] Grill-Patty auflegen',
        position: new THREE.Vector3(prepX + 0.55, floorY + 1.0, zGrill),
        radius: 1.55,
        onInteract: () => triggerAndSync(service.addIngredient('patty')),
      },
      {
        id: 'bazooka-station-cheese',
        label: '[F] Cheddar-Käse auflegen',
        position: new THREE.Vector3(prepX + 0.55, floorY + 1.0, zCheese),
        radius: 1.45,
        onInteract: () => triggerAndSync(service.addIngredient('cheese')),
      },
      {
        id: 'bazooka-station-lettuce',
        label: '[F] Frischen Salat auflegen',
        position: new THREE.Vector3(prepX + 0.55, floorY + 1.0, zLettuce),
        radius: 1.45,
        onInteract: () => triggerAndSync(service.addIngredient('lettuce')),
      },
      {
        id: 'bazooka-station-spicy',
        label: '[F] Bazooka-Sauce & Jalapeños auflegen',
        position: new THREE.Vector3(prepX + 0.55, floorY + 1.0, zSpicy),
        radius: 1.55,
        onInteract: () => triggerAndSync(service.addIngredient('spicy')),
      },
      {
        id: 'bazooka-station-serve',
        label: '[F] Burger am Fenster servieren',
        getLabel: () => {
          const order = service.getCurrentOrder();
          return order
            ? `[F] Burger servieren — ${order.name} (+$${order.basePay})`
            : '[F] Ausgabe-Tablett (keine offene Bestellung)';
        },
        position: new THREE.Vector3(serveX - 0.55, floorY + 1.0, serveZ),
        radius: 2.05,
        onInteract: () => triggerAndSync(service.serveCurrentBurger()),
      },
      {
        id: 'bazooka-station-trash',
        label: '[F] Burger wegwerfen & neu anfangen',
        position: new THREE.Vector3(trashX - 0.15, floorY + 0.85, trashZ),
        radius: 1.85,
        onInteract: () => triggerAndSync(service.discardBurger()),
      },
      {
        id: 'bazooka-timeclock',
        label: '[F] Stempeluhr — Schicht vorzeitig beenden',
        getLabel: () =>
          service.isJobActive()
            ? '[F] Stempeluhr — Bazooka-Schicht vorzeitig beenden / kündigen'
            : '[F] Stempeluhr — Aktuell keine laufende Schicht',
        position: new THREE.Vector3(kitMinX + 0.9, floorY + 1.1, clockZ),
        radius: 1.7,
        onInteract: () => triggerAndSync(service.cancelJob()),
      }
    );
  }

  let doorOpenAmount = 0;
  let doorBrokenOpen = false;
  let doorManualOpen = false;
  let breakInHits = 0;
  let doorShakeTimer = 0;
  let zombiePushProgress = 0;
  let zombieDoorToastCooldown = 0;
  let lastSyncedLayerCount = -1;
  const bracePosTmp = new THREE.Vector3();

  const isPropBracingDoor = (prop: GrabbableProp): boolean => {
    if (prop.held) return false;
    prop.mesh.getWorldPosition(bracePosTmp);
    return (
      bracePosTmp.x >= doorMinX - 0.55 &&
      bracePosTmp.x <= doorMaxX + 0.65 &&
      bracePosTmp.z >= z0 + 0.15 &&
      bracePosTmp.z <= z0 + 2.75 &&
      bracePosTmp.y >= baseY - 0.1 &&
      bracePosTmp.y <= baseY + 2.3
    );
  };

  const staffDoor: BazookaStaffDoorHandle = {
    doorX: doorCenterX,
    doorY: baseY,
    doorZ: z0,
    isClosed: () => doorOpenAmount < 0.55,
    setDoorState: (open: boolean, broken: boolean, immediate = false) => {
      doorBrokenOpen = broken || open;
      doorManualOpen = open;
      if (immediate) {
        doorOpenAmount = open ? 1 : 0;
        doorPivot.rotation.y = -doorOpenAmount * (Math.PI * 0.56);
        if (doorOpenAmount > 0.6) {
          doorCollider.minY = -20;
          doorCollider.maxY = -19;
        } else {
          doorCollider.minY = baseY;
          doorCollider.maxY = baseY + doorH;
        }
      }
    },
    setOnDoorChanged: (cb) => {
      onDoorChanged = cb;
    },
    countBracingProps: (grabbables) => {
      let count = 0;
      for (let i = 0; i < grabbables.length; i++) {
        if (isPropBracingDoor(grabbables[i])) count++;
      }
      return count;
    },
    applyZombieDoorPush: (pushingZombieCount, grabbables, dt) => {
      if (doorOpenAmount >= 0.55 || pushingZombieCount <= 0) {
        zombiePushProgress = Math.max(0, zombiePushProgress - dt * 0.25);
        return 'idle';
      }

      const bracingCount = staffDoor.countBracingProps(grabbables);
      const requiredZombies = 1 + bracingCount;
      doorShakeTimer = Math.max(doorShakeTimer, 0.22);

      if (pushingZombieCount < requiredZombies) {
        zombiePushProgress = Math.max(0, zombiePushProgress - dt * 0.15);
        if (zombieDoorToastCooldown <= 0) {
          zombieDoorToastCooldown = 4.0;
          onAction({
            ok: true,
            sound: 'empty',
            message: `🛡️ Personaltür hält stand! (${pushingZombieCount}/${requiredZombies} Zombies — ${bracingCount} ${
              bracingCount === 1 ? 'Gegenstand blockiert' : 'Gegenstände blockieren'
            })`,
          });
        }
        return 'blocked';
      }

      // Enough zombies are pushing! Progress accelerates with extra zombies above threshold.
      const extraFactor = 1 + (pushingZombieCount - requiredZombies) * 0.4;
      zombiePushProgress += (dt / 4.2) * extraFactor;

      if (zombiePushProgress >= 1.0) {
        zombiePushProgress = 0;
        doorBrokenOpen = true;
        doorManualOpen = true;
        onDoorChanged?.(true, true);
        // Shove all bracing props inward (+Z) as the door bursts open!
        for (let i = 0; i < grabbables.length; i++) {
          const prop = grabbables[i];
          if (isPropBracingDoor(prop)) {
            prop.sleeping = false;
            prop.velocity.set((Math.random() - 0.5) * 1.4, 1.4, 2.4 + Math.random() * 1.2);
          }
        }
        onAction({
          ok: false,
          sound: 'place',
          message: '💥 Zombies haben die Personaltür aufgedrückt!',
        });
        return 'forced_open';
      }

      if (zombieDoorToastCooldown <= 0) {
        zombieDoorToastCooldown = 2.6;
        const pct = Math.min(99, Math.round(zombiePushProgress * 100));
        onAction({
          ok: false,
          sound: 'empty',
          message: `⚠️ Zombies drücken die Personaltür auf (${pct}%) — stell mehr Gegenstände dagegen!`,
        });
      }
      return 'rattling';
    },
  };

  return {
    staffDoor,
    syncBurgerVisuals,
    update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void {
      service.update(dt);
      if (zombieDoorToastCooldown > 0) {
        zombieDoorToastCooldown = Math.max(0, zombieDoorToastCooldown - dt);
      }

      if (playerPos) {
        playerInsideKitchen =
          playerPos.x >= kitMinX - 0.2 &&
          playerPos.x <= frontX + 0.1 &&
          playerPos.z > z0 + 0.35 &&
          playerPos.z <= z0 + 14.2;
      }

      if (doorShakeTimer > 0) {
        doorShakeTimer = Math.max(0, doorShakeTimer - dt);
      }

      const targetOpen = doorBrokenOpen ? (doorManualOpen ? 1 : 0) : service.isDoorOpen() ? 1 : 0;
      const step = Math.min(1, dt * 6.5);
      doorOpenAmount += (targetOpen - doorOpenAmount) * step;
      // Swing inward (+Z) around West hinge (+ brief rattle when prying lock)
      const rattle = doorShakeTimer > 0 ? Math.sin(elapsed * 55) * 0.06 * (doorShakeTimer / 0.28) : 0;
      doorPivot.rotation.y = -doorOpenAmount * (Math.PI * 0.56) + rattle;

      // Update dynamic door collider height (keeps X/Z intact for SpatialAABBGrid)
      if (doorOpenAmount > 0.6) {
        doorCollider.minY = -20;
        doorCollider.maxY = -19;
      } else {
        doorCollider.minY = baseY;
        doorCollider.maxY = baseY + doorH;
      }

      const showEntryMarker = service.getState() === 'JobAccepted';
      entryMarker.visible = showEntryMarker;
      if (showEntryMarker) {
        const pulse = 1 + Math.sin(elapsed * 4.5) * 0.1;
        entryMarker.scale.setScalar(pulse);
        entryMarkerMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 4.5) * 0.25;
      }

      // Sync burger tray & 3D order monitor (handles both [F] and VR physical stacking)
      const layerCount = service.getCurrentLayers().length;
      if (layerCount !== lastSyncedLayerCount) {
        lastSyncedLayerCount = layerCount;
        syncBurgerVisuals();
      }
      redrawOrderMonitor();
      clockLedMat.emissiveIntensity = service.isJobActive() ? 1.45 : 0.15;
    },
  };
}
