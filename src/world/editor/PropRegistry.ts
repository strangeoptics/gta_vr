import * as THREE from 'three';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createCanvas,
  getCachedTexture,
  getSharedMaterials,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import {
  addAFrameSign,
  addCorrugatedDivider,
  addPatioTableSet,
  addTrashCan,
  addUtilityPole,
  addVendingMachine,
} from '../kit/PropKit';
import {
  getPlacedProps,
  type EditableObjectRecord,
  type PlacedPropEntry,
} from './EditorData';
import {
  buildBollard,
  buildCampfire,
  buildCampingTent,
  buildLifeguardTower,
  buildMailbox,
  buildNewspaperBox,
  buildPalletStack,
  buildPhoneBooth,
  buildPunchingBag,
  buildShippingContainer,
  buildStreetLamp,
  buildSurfboard,
  buildSurfboardRack,
  buildWeightBench,
} from './PropCatalogExtra';

export type PropCategory = 'moebel' | 'strasse' | 'natur' | 'deko';

export interface CatalogPropDef {
  readonly type: string;
  readonly label: string;
  readonly category: PropCategory;
  readonly build: (wb: WorldBuilder) => void;
}

export const PROP_CATEGORY_LABELS: Readonly<Record<PropCategory, string>> = {
  moebel: 'Möbel',
  strasse: 'Straße & Stadt',
  natur: 'Natur & Strand',
  deko: "Deko & Retro '86",
};

function getCatalogVendingFrontMat(): THREE.MeshStandardMaterial {
  const tex = getCachedTexture('editor-cat-vending-front', () => {
    const [c, ctx] = createCanvas(256, 512);
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#ec4899');
    grad.addColorStop(0.55, '#db2777');
    grad.addColorStop(1, '#831843');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(20, 26, 216, 120);
    ctx.fillStyle = '#22d3ee';
    ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PALM', 128, 78);
    ctx.fillStyle = '#f472b6';
    ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
    ctx.fillText('COLA 86', 128, 122);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(26, 175, 204, 150);
    const colors = ['#38bdf8', '#f472b6', '#facc15', '#4ade80'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(38, 190 + i * 32, 180, 22);
    }

    ctx.fillStyle = '#090d16';
    ctx.fillRect(34, 360, 188, 92);
    return makeCanvasTexture(c);
  });
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.34,
    roughness: 0.35,
    metalness: 0.15,
  });
}

function getCatalogAFrameMat(): THREE.MeshStandardMaterial {
  const tex = getCachedTexture('editor-cat-aframe', () => {
    const [c, ctx] = createCanvas(256, 384);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 228, 356);
    ctx.fillStyle = '#f472b6';
    ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HAPPY', 128, 118);
    ctx.fillText('HOUR!', 128, 158);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DRINKS $2', 128, 232);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText('PALM CITY', 128, 300);
    return makeCanvasTexture(c);
  });
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.65,
    metalness: 0.05,
  });
}

function buildParkBench(wb: WorldBuilder): void {
  const wood = getSolidMaterial(0x8b5a2b, 0.82, 0.04);
  const iron = getSolidMaterial(0x1f242d, 0.55, 0.65);
  wb.placeBoxOn(1.85, 0.07, 0.46, 0, 0.44, 0, wood, { collidePlayer: true, tag: 'park-bench', tier: 'detail' });
  wb.placeBoxOn(1.85, 0.34, 0.06, 0, 0.52, -0.22, wood, { castShadow: false, tier: 'detail' });
  for (const sx of [-0.74, 0.74]) {
    wb.placeBoxOn(0.08, 0.44, 0.44, sx, 0, 0, iron, { castShadow: false, tier: 'detail' });
    wb.placeBoxOn(0.08, 0.42, 0.07, sx, 0.44, -0.21, iron, { castShadow: false, tier: 'detail' });
  }
}

function buildWoodenCrate(wb: WorldBuilder): void {
  const wood = getSolidMaterial(0x9a6b3e, 0.86, 0.03);
  const trim = getSolidMaterial(0x744d2a, 0.88, 0.03);
  wb.placeBoxOn(1.05, 1.05, 1.05, 0, 0, 0, wood, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'wooden-crate',
    tier: 'detail',
  });
  wb.placeBoxOn(1.11, 0.1, 1.11, 0, 0.02, 0, trim, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(1.11, 0.1, 1.11, 0, 0.93, 0, trim, { castShadow: false, tier: 'detail' });
}

function buildBarTable(wb: WorldBuilder): void {
  const mats = getSharedMaterials();
  const topMat = getSolidMaterial(0xf1f5f9, 0.35, 0.1);
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 12), mats.chrome, 0, 0.02, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.04, 0.04, 1.04, 8), mats.chrome, 0, 0.54, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 14), topMat, 0, 1.07, 0, {
    castShadow: true,
    tier: 'detail',
  });
  wb.addCollider({ minX: -0.42, maxX: 0.42, minY: 0, maxY: 1.1, minZ: -0.42, maxZ: 0.42, tag: 'bar-table' });
}

function buildSunLounger(wb: WorldBuilder): void {
  const frame = getSolidMaterial(0xe5e7eb, 0.48, 0.12);
  const towel = getSolidMaterial(0x06b6d4, 0.88, 0.02);
  wb.placeBoxOn(0.76, 0.08, 1.92, 0, 0.28, 0, frame, { collidePlayer: true, tag: 'sun-lounger', tier: 'detail' });
  wb.placeBoxOn(0.68, 0.04, 1.74, 0, 0.36, 0.02, towel, { castShadow: false, tier: 'detail' });
  wb.addStaticGeometry(new THREE.BoxGeometry(0.72, 0.07, 0.62), frame, 0, 0.52, -0.78, {
    rotX: 0.55,
    castShadow: false,
    tier: 'detail',
  });
  for (const sx of [-0.32, 0.32]) {
    for (const sz of [-0.74, 0.74]) {
      wb.placeBoxOn(0.05, 0.28, 0.05, sx, 0, sz, frame, { castShadow: false, tier: 'detail' });
    }
  }
}

function buildTrafficCone(wb: WorldBuilder): void {
  const orange = getSolidMaterial(0xf97316, 0.52, 0.04);
  const white = getSolidMaterial(0xf8fafc, 0.45, 0.04);
  wb.placeBoxOn(0.38, 0.04, 0.38, 0, 0, 0, orange, { castShadow: false, tier: 'detail' });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.04, 0.14, 0.64, 10), orange, 0, 0.36, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.08, 0.105, 0.13, 10), white, 0, 0.42, 0, {
    castShadow: false,
    tier: 'detail',
  });
}

function buildRoadBarrier(wb: WorldBuilder): void {
  const red = getSolidMaterial(0xdc2626, 0.58, 0.05);
  const white = getSolidMaterial(0xf8fafc, 0.58, 0.05);
  const leg = getSolidMaterial(0x334155, 0.65, 0.4);
  wb.placeBoxOn(2.1, 0.32, 0.09, 0, 0.72, 0, white, {
    collidePlayer: true,
    collideVehicle: true,
    tag: 'road-barrier',
    tier: 'detail',
  });
  for (const sx of [-0.7, 0, 0.7]) {
    wb.placeBoxOn(0.32, 0.33, 0.1, sx, 0.715, 0, red, { castShadow: false, tier: 'detail' });
  }
  for (const sx of [-0.88, 0.88]) {
    wb.placeBoxOn(0.09, 0.92, 0.42, sx, 0, 0, leg, { castShadow: false, tier: 'detail' });
  }
}

function buildFireHydrant(wb: WorldBuilder): void {
  const red = getSolidMaterial(0xc81e1e, 0.45, 0.32);
  const cap = getSolidMaterial(0xd1d5db, 0.4, 0.55);
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.16, 0.19, 0.68, 10), red, 0, 0.34, 0, {
    castShadow: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 10), red, 0, 0.68, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.SphereGeometry(0.15, 10, 8), red, 0, 0.74, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 8), cap, 0, 0.48, 0, {
    rotZ: Math.PI * 0.5,
    castShadow: false,
    tier: 'detail',
  });
  wb.addCollider({ minX: -0.22, maxX: 0.22, minY: 0, maxY: 0.88, minZ: -0.22, maxZ: 0.22, tag: 'hydrant' });
}

function buildPalmTree(wb: WorldBuilder): void {
  const trunk = getSolidMaterial(0x7c5a3e, 0.9, 0.02);
  const leaf = getSolidMaterial(0x2d7a3e, 0.76, 0.04);

  const segments = 5;
  let cx = 0;
  for (let i = 0; i < segments; i++) {
    const h = 1.48;
    const rBot = 0.26 - i * 0.03;
    const rTop = 0.22 - i * 0.03;
    cx += i * 0.06;
    wb.addStaticGeometry(new THREE.CylinderGeometry(rTop, rBot, h, 5, 1, true), trunk, cx, i * 1.4 + h * 0.5, 0, {
      rotZ: -0.055 * i,
      castShadow: true,
      tier: 'detail',
    });
  }

  const topY = segments * 1.4 + 0.1;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const fx = cx + Math.cos(angle) * 1.35;
    const fz = Math.sin(angle) * 1.35;
    wb.addStaticGeometry(new THREE.BoxGeometry(2.7, 0.07, 0.52), leaf, fx, topY - 0.12, fz, {
      rotY: -angle,
      rotZ: -0.32,
      castShadow: true,
      tier: 'detail',
    });
  }
  wb.addCollider({ minX: -0.32, maxX: 0.32, minY: 0, maxY: 4.0, minZ: -0.32, maxZ: 0.32, tag: 'palm-tree' });
}

function buildBeachUmbrella(wb: WorldBuilder): void {
  const pole = getSolidMaterial(0xe2e8f0, 0.4, 0.6);
  const canopy = getSolidMaterial(0xf43f5e, 0.72, 0.04);
  const trim = getSolidMaterial(0xfef08a, 0.72, 0.04);
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.032, 0.036, 2.35, 8), pole, 0, 1.175, 0, {
    castShadow: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.ConeGeometry(1.48, 0.52, 8), canopy, 0, 2.32, 0, {
    castShadow: true,
    tier: 'detail',
  });
  wb.addStaticGeometry(new THREE.CylinderGeometry(1.49, 1.49, 0.08, 8, 1, true), trim, 0, 2.04, 0, {
    castShadow: false,
    tier: 'detail',
  });
  wb.addCollider({ minX: -0.14, maxX: 0.14, minY: 0, maxY: 2.2, minZ: -0.14, maxZ: 0.14, tag: 'beach-umbrella' });
}

function buildPlanterBox(wb: WorldBuilder): void {
  const concrete = getSolidMaterial(0xd6d3cd, 0.88, 0.02);
  const soil = getSolidMaterial(0x3f2e21, 0.95, 0.0);
  const bush = getSolidMaterial(0x2e7d32, 0.82, 0.02);
  wb.placeBoxOn(1.2, 0.56, 1.2, 0, 0, 0, concrete, { collidePlayer: true, tag: 'planter-box', tier: 'detail' });
  wb.placeBoxOn(1.02, 0.06, 1.02, 0, 0.52, 0, soil, { castShadow: false, tier: 'detail' });
  wb.addStaticGeometry(new THREE.DodecahedronGeometry(0.52, 0), bush, 0, 0.92, 0, {
    castShadow: true,
    tier: 'detail',
  });
}

function buildNeonTotem(wb: WorldBuilder): void {
  const base = getSolidMaterial(0x181825, 0.55, 0.45);
  const pinkNeon = new THREE.MeshStandardMaterial({
    color: 0xff70c8,
    emissive: 0xff2a9d,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  const cyanNeon = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  wb.placeBoxOn(0.54, 0.28, 0.54, 0, 0, 0, base, { collidePlayer: true, tag: 'neon-totem', tier: 'detail' });
  wb.placeBoxOn(0.32, 2.4, 0.22, 0, 0.28, 0, base, { castShadow: true, tier: 'detail' });
  wb.placeBoxOn(0.05, 2.24, 0.05, -0.18, 0.36, 0.1, pinkNeon, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.05, 2.24, 0.05, 0.18, 0.36, 0.1, cyanNeon, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.42, 0.05, 0.05, 0, 2.6, 0.1, pinkNeon, { castShadow: false, tier: 'detail' });
}

function buildBoombox(wb: WorldBuilder): void {
  const body = getSolidMaterial(0x27272a, 0.48, 0.35);
  const chrome = getSharedMaterials().chrome;
  const cone = getSolidMaterial(0x111827, 0.65, 0.2);
  wb.placeBoxOn(0.68, 0.32, 0.22, 0, 0, 0, body, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.56, 0.04, 0.04, 0, 0.38, 0, chrome, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.04, 0.1, 0.04, -0.26, 0.32, 0, chrome, { castShadow: false, tier: 'detail' });
  wb.placeBoxOn(0.04, 0.1, 0.04, 0.26, 0.32, 0, chrome, { castShadow: false, tier: 'detail' });
  for (const sx of [-0.21, 0.21]) {
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), cone, sx, 0.16, 0.115, {
      rotX: Math.PI * 0.5,
      castShadow: false,
      tier: 'detail',
    });
  }
}

function buildOilDrum(wb: WorldBuilder): void {
  const blue = getSolidMaterial(0x1d4ed8, 0.52, 0.42);
  const rib = getSolidMaterial(0x1e3a8a, 0.55, 0.5);
  wb.addStaticGeometry(new THREE.CylinderGeometry(0.3, 0.3, 0.92, 12), blue, 0, 0.46, 0, {
    castShadow: true,
    tier: 'detail',
  });
  for (const ry of [0.28, 0.64]) {
    wb.addStaticGeometry(new THREE.CylinderGeometry(0.315, 0.315, 0.04, 12), rib, 0, ry, 0, {
      castShadow: false,
      tier: 'detail',
    });
  }
  wb.addCollider({ minX: -0.32, maxX: 0.32, minY: 0, maxY: 0.92, minZ: -0.32, maxZ: 0.32, tag: 'oil-drum' });
}

function buildWoodenRamp(wb: WorldBuilder): void {
  const wood = getSolidMaterial(0xa47148, 0.85, 0.04);
  const steps = 6;
  const totalLen = 3.2;
  const totalH = 1.1;
  const stepLen = totalLen / steps;
  const stepH = totalH / steps;
  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * stepH;
    const z = -totalLen * 0.5 + (i + 0.5) * stepLen;
    wb.placeBoxOn(2.4, h, stepLen + 0.02, 0, 0, z, wood, {
      collidePlayer: true,
      tag: 'wooden-ramp',
      tier: 'detail',
    });
  }
}

export const PROP_CATALOG: readonly CatalogPropDef[] = [
  // Möbel
  {
    type: 'patio-table',
    label: 'Terrassentisch-Set',
    category: 'moebel',
    build: (wb) => addPatioTableSet(wb, { x: 0, surfaceY: 0, z: 0 }),
  },
  { type: 'park-bench', label: 'Parkbank', category: 'moebel', build: buildParkBench },
  { type: 'wooden-crate', label: 'Holzkiste', category: 'moebel', build: buildWoodenCrate },
  { type: 'bar-table', label: 'Stehtisch', category: 'moebel', build: buildBarTable },
  { type: 'sun-lounger', label: 'Strandliege', category: 'moebel', build: buildSunLounger },

  // Straße & Stadt
  {
    type: 'trash-can',
    label: 'Mülleimer',
    category: 'strasse',
    build: (wb) => addTrashCan(wb, 0, 0, 0),
  },
  {
    type: 'utility-pole',
    label: 'Strommast',
    category: 'strasse',
    build: (wb) => addUtilityPole(wb, 0, 0, 0),
  },
  {
    type: 'vending-machine',
    label: 'Getränkeautomat',
    category: 'strasse',
    build: (wb) =>
      addVendingMachine(wb, 0, 0, 0, getCatalogVendingFrontMat(), getSolidMaterial(0x9d174d, 0.45, 0.25)),
  },
  {
    type: 'a-frame-sign',
    label: 'Aufsteller-Schild',
    category: 'strasse',
    build: (wb) => addAFrameSign(wb, 0, 0, 0, 0, getCatalogAFrameMat()),
  },
  {
    type: 'corrugated-divider',
    label: 'Wellblech-Trennwand',
    category: 'strasse',
    build: (wb) => addCorrugatedDivider(wb, -0.5, 0, 0),
  },
  { type: 'traffic-cone', label: 'Leitkegel', category: 'strasse', build: buildTrafficCone },
  { type: 'road-barrier', label: 'Absperrschranke', category: 'strasse', build: buildRoadBarrier },
  { type: 'fire-hydrant', label: 'Hydrant', category: 'strasse', build: buildFireHydrant },
  { type: 'shipping-container', label: 'Schiffscontainer (20ft)', category: 'strasse', build: buildShippingContainer },
  { type: 'street-lamp', label: 'Straßenlaterne', category: 'strasse', build: buildStreetLamp },
  { type: 'phone-booth', label: 'Telefonzelle', category: 'strasse', build: buildPhoneBooth },
  { type: 'mailbox', label: 'US-Briefkasten', category: 'strasse', build: buildMailbox },
  { type: 'newspaper-box', label: 'Zeitungsautomat', category: 'strasse', build: buildNewspaperBox },
  { type: 'pallet-stack', label: 'Palettenstapel', category: 'strasse', build: buildPalletStack },
  { type: 'bollard', label: 'Metallpoller', category: 'strasse', build: buildBollard },

  // Natur, Strand & Freizeit
  { type: 'palm-tree', label: 'Palme', category: 'natur', build: buildPalmTree },
  { type: 'beach-umbrella', label: 'Sonnenschirm', category: 'natur', build: buildBeachUmbrella },
  { type: 'planter-box', label: 'Pflanzkübel', category: 'natur', build: buildPlanterBox },
  { type: 'surfboard', label: 'Surfbrett', category: 'natur', build: buildSurfboard },
  { type: 'surfboard-rack', label: 'Surfbrett-Ständer', category: 'natur', build: buildSurfboardRack },
  { type: 'lifeguard-tower', label: 'Rettungsschwimmer-Turm', category: 'natur', build: buildLifeguardTower },
  { type: 'weight-bench', label: 'Hantelbank', category: 'natur', build: buildWeightBench },
  { type: 'punching-bag', label: 'Boxsack-Ständer', category: 'natur', build: buildPunchingBag },
  { type: 'camping-tent', label: 'Campingzelt', category: 'natur', build: buildCampingTent },
  { type: 'campfire', label: 'Lagerfeuer', category: 'natur', build: buildCampfire },

  // Deko & Retro '86
  { type: 'neon-totem', label: 'Neon-Stele', category: 'deko', build: buildNeonTotem },
  { type: 'boombox', label: '80s Boombox', category: 'deko', build: buildBoombox },
  { type: 'oil-drum', label: 'Ölfass', category: 'deko', build: buildOilDrum },
  { type: 'wooden-ramp', label: 'Holzrampe', category: 'deko', build: buildWoodenRamp },
];

const catalogByType = new Map<string, CatalogPropDef>();
for (const def of PROP_CATALOG) {
  catalogByType.set(def.type, def);
}

export function getCatalogPropDef(type: string): CatalogPropDef | undefined {
  return catalogByType.get(type);
}

/**
 * Builds all permanently saved catalog props from `placed-props.json` into the world.
 * - Normal game & VR: merged into minimal static draw-calls via `WorldBuilder.flush()`.
 * - Desktop Editor: spawned as individual selectable `THREE.Group`s.
 */
export function buildPlacedProps(ctx: BuildKitContext, parent?: THREE.Object3D): THREE.Group {
  const wb = new WorldBuilder(ctx, 'editor-placed-props', parent);
  const entries = getPlacedProps();
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const def = catalogByType.get(entry.type);
    if (!def) continue;
    wb.placeCatalogEntry(entry, entry.label ?? def.label, () => def.build(wb));
  }
  wb.flush();
  return wb.group;
}

/**
 * Spawns a single new catalog prop live inside the Desktop Editor viewport.
 */
export function spawnEditorCatalogProp(
  scene: THREE.Scene,
  parentGroup: THREE.Group,
  entry: PlacedPropEntry
): EditableObjectRecord | null {
  const def = catalogByType.get(entry.type);
  if (!def) return null;
  const dummyCtx: BuildKitContext = {
    scene,
    colliders: [],
    solidVehicleColliders: [],
    worldMeshes: [],
  };
  const wb = new WorldBuilder(dummyCtx, 'editor-runtime-prop', parentGroup);
  const record = wb.placeCatalogEntry(entry, entry.label ?? def.label, () => def.build(wb));
  wb.flush();
  if (record) {
    parentGroup.add(record.group);
    parentGroup.remove(wb.group);
  }
  return record;
}
