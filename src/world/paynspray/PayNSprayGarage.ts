import * as THREE from 'three';
import { SIDEWALK_HEIGHT } from '../CityLayout';
import { WorldBuilder, type BuildKitContext } from '../kit/BuildKit';
import {
  createCanvas,
  getCachedTexture,
  getSolidMaterial,
  getStuccoTexture,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

/** World coordinates of the Pay 'n' Spray workshop in Block NW (SW corner, facing Sunset Blvd). */
export const PAY_N_SPRAY_CENTER_X = -79.8;
export const PAY_N_SPRAY_CENTER_Z = -35.8;
export const PAY_N_SPRAY_BAY_X = -75.0;
export const PAY_N_SPRAY_FRONT_Z = -16.5;

export interface PayNSprayRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface PayNSprayHandle {
  /** Outer apron + bay trigger area (shows HUD prompt & allows manual [F] activation). */
  readonly triggerZone: PayNSprayRect;
  /** Deeper bay interior where driving below speed threshold auto-triggers service. */
  readonly autoBayZone: PayNSprayRect;
  /** Target position where the vehicle stops inside the garage bay. */
  readonly bayCenter: THREE.Vector3;
  /** Yaw while driving into the bay (facing North, -Z). */
  readonly entryYaw: number;
  /** Target position outside on the apron where autopilot finishes exit. */
  readonly exitPoint: THREE.Vector3;
  /** Yaw while driving out of the bay (facing South, +Z toward Sunset Blvd). */
  readonly exitYaw: number;
  /** Exterior cinematic camera position during the workshop sequence. */
  readonly cameraPos: THREE.Vector3;
  /** Exterior cinematic camera look-at target during the workshop sequence. */
  readonly cameraLookAt: THREE.Vector3;
  /** Sets rolling shutter closed progress: 0 = fully open, 1 = fully closed. */
  setDoorClosedProgress(progress: number): void;
  /** Updates pooled aerosol paint-mist particles inside/under the bay. */
  updateSprayMist(dt: number, active: boolean, colorHex: number): void;
}

interface MistParticle {
  mesh: THREE.Mesh;
  phase: number;
  speed: number;
  baseX: number;
  baseZ: number;
  driftX: number;
}

function getMainSignTexture(): THREE.CanvasTexture {
  return getCachedTexture('paynspray-main-sign', () => {
    const [c, ctx] = createCanvas(1024, 256);

    // Classic weathered cream sign backing with subtle 80s Art Deco border
    ctx.fillStyle = '#e8dfd1';
    ctx.fillRect(0, 0, 1024, 256);

    // Subtle horizontal weathered streaks
    ctx.fillStyle = 'rgba(72, 54, 42, 0.08)';
    for (let y = 0; y < 256; y += 8) {
      ctx.fillRect(0, y, 1024, 2);
    }

    // Double retro border (red + turquoise)
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);
    ctx.strokeStyle = '#0ea5a4';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 976, 208);

    // Main title: PAY 'N' SPRAY
    ctx.fillStyle = '#8b1620';
    ctx.font = '900 108px "Impact", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("PAY 'N' SPRAY", 512, 106);

    // Subtitle
    ctx.fillStyle = '#1f2937';
    ctx.font = '800 38px "Segoe UI", Arial, sans-serif';
    ctx.fillText('THE ONE STOP AUTOSHOP  ·  $100', 512, 192);

    return makeCanvasTexture(c);
  });
}

function getServiceBoardTexture(): THREE.CanvasTexture {
  return getCachedTexture('paynspray-price-board', () => {
    const [c, ctx] = createCanvas(256, 384);
    ctx.fillStyle = '#ddd6c7';
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 368);

    ctx.fillStyle = '#8b1620';
    ctx.font = '900 28px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SERVICE', 128, 52);

    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    const lines = [
      '• VOLLREPARATUR',
      '• NEULACKIERUNG',
      '• KEINE FRAGEN',
      '• 24h GEÖFFNET',
      '',
      'PAUSCHALPREIS:',
      '$100',
    ];
    lines.forEach((line, idx) => {
      if (line === '$100') {
        ctx.fillStyle = '#0f766e';
        ctx.font = '900 44px "Impact", sans-serif';
      }
      ctx.fillText(line, 128, 108 + idx * 38);
    });

    return makeCanvasTexture(c);
  });
}

function getShutterTexture(tintHex: string): THREE.CanvasTexture {
  return getCachedTexture(`paynspray-shutter-${tintHex}`, () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = tintHex;
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 14) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(0, y, 256, 4);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.fillRect(0, y + 10, 256, 4);
    }

    // Subtle vertical seam lines
    ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
    ctx.fillRect(126, 0, 4, 256);
    return makeCanvasTexture(c, 2, 2);
  });
}

function getConcreteFloorTexture(): THREE.CanvasTexture {
  return getCachedTexture('paynspray-concrete-floor', () => {
    const [c, ctx] = createCanvas(256, 256);
    ctx.fillStyle = '#6c6a66';
    ctx.fillRect(0, 0, 256, 256);

    // Oil stain & expansion joints
    ctx.fillStyle = 'rgba(30, 30, 34, 0.22)';
    ctx.beginPath();
    ctx.ellipse(128, 138, 46, 28, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(40, 40, 44, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    return makeCanvasTexture(c, 2, 3);
  });
}

/**
 * Builds the procedural 1980s Palm City "Pay 'n' Spray" workshop in Block NE (SW corner),
 * facing South onto Sunset Boulevard with an open drive-in garage bay, animated Rolltor,
 * classic illuminated sign, workshop props, and pooled paint-mist VFX.
 */
export function buildPayNSprayGarage(ctx: BuildKitContext): PayNSprayHandle {
  const wb = new WorldBuilder(ctx, 'PayNSprayGarage');
  const baseY = SIDEWALK_HEIGHT;

  ctx.zoneVolumes?.push({
    minX: PAY_N_SPRAY_CENTER_X - 19.2,
    maxX: PAY_N_SPRAY_CENTER_X + 19.3,
    minZ: PAY_N_SPRAY_CENTER_Z - 18.7,
    maxZ: -10.0,
    priority: 20,
    resolveName: () => "Pay 'n' Spray — Werkstatt",
  });

  // Materials (all cached or single-instance, bloom-compliant)
  const stuccoMat = new THREE.MeshStandardMaterial({
    map: getStuccoTexture('#d8c7ad', 8642, 3, 2),
    roughness: 0.84,
    metalness: 0.04,
  });
  const upperStuccoMat = new THREE.MeshStandardMaterial({
    map: getStuccoTexture('#e5cfb8', 8643, 4, 3),
    roughness: 0.8,
    metalness: 0.04,
  });
  const trimMat = getSolidMaterial(0xf2e8d9, 0.68, 0.06);
  const darkTrimMat = getSolidMaterial(0x2a2d36, 0.72, 0.25);
  const interiorWallMat = getSolidMaterial(0xb4b8be, 0.84, 0.05);
  const roofMat = getSolidMaterial(0x453b4a, 0.88, 0.05);
  const concreteFloorMat = new THREE.MeshStandardMaterial({
    map: getConcreteFloorTexture(),
    roughness: 0.9,
    metalness: 0.04,
    envMapIntensity: 0.15,
  });
  const closedBayShutterMat = new THREE.MeshStandardMaterial({
    map: getShutterTexture('#638994'),
    roughness: 0.56,
    metalness: 0.48,
  });
  const activeShutterMat = new THREE.MeshStandardMaterial({
    map: getShutterTexture('#9aa4b0'),
    roughness: 0.48,
    metalness: 0.58,
  });
  const neonCoralMat = new THREE.MeshStandardMaterial({
    color: 0xff3e9d,
    emissive: 0xff3e9d,
    emissiveIntensity: 1.55,
    roughness: 0.25,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: 0x2cf6ff,
    emissive: 0x2cf6ff,
    emissiveIntensity: 1.55,
    roughness: 0.25,
  });
  const interiorStripMat = new THREE.MeshStandardMaterial({
    color: 0xfff7e6,
    emissive: 0xffedd5,
    emissiveIntensity: 0.35, // Kept <= 0.35 for large interior light panels
    roughness: 0.3,
  });

  // Lot footprint in Block NW (SW corner): x ∈ [-99.0, -61.0], z ∈ [-54.5, -16.5]
  // Garage Bay opening: x ∈ [-78.8, -71.2] (width 7.6m), z ∈ [-31.5, -16.5] (depth 15.0m), height 4.8m
  const bayX = PAY_N_SPRAY_BAY_X; // -75.0
  const lotCenterX = bayX - 5.0;  // -80.0 (spans -99.0 .. -61.0)
  const bayHalfW = 3.8;           // x = -78.8 .. -71.2
  const bayFrontZ = PAY_N_SPRAY_FRONT_Z; // -16.5
  const bayBackZ = -31.5;
  const bayHeight = 4.8;

  const solidWall = (tag: string) => ({
    castShadow: true,
    receiveShadow: true,
    collidePlayer: true,
    collideVehicle: true,
    cameraBlock: true,
    tag,
  });

  // 1. Rear solid building volume (z = -54.5 .. -31.5, full width x = -99.0 .. -61.0)
  wb.placeBoxOn(38.0, 16.5, 23.0, lotCenterX, baseY, -43.0, upperStuccoMat, solidWall('paynspray-rear-block'));
  wb.placeBoxOn(36.2, 1.0, 21.2, lotCenterX, baseY + 16.5, -43.0, trimMat, {
    castShadow: true,
    receiveShadow: true,
  });
  wb.placeBoxOn(35.4, 0.16, 20.4, lotCenterX, baseY + 17.5, -43.0, roofMat, {
    castShadow: false,
    receiveShadow: true,
  });

  // 2. Left wing (x = -99.0 .. -78.8, z = -31.5 .. -16.5) — adjacent closed shutter bay + upper stories
  wb.placeBoxOn(20.2, 14.2, 15.0, lotCenterX - 8.9, baseY, -24.0, stuccoMat, solidWall('paynspray-left-wing'));
  wb.placeBoxOn(19.6, 0.45, 14.6, lotCenterX - 8.9, baseY + 14.2, -24.0, trimMat, {
    castShadow: true,
    receiveShadow: true,
  });
  // Recessed closed corrugated shutter on the left wing (nod to classic Pay 'n' Spray facade)
  wb.placeBoxOn(12.4, 4.1, 0.28, lotCenterX - 9.5, baseY, -16.38, closedBayShutterMat, {
    castShadow: false,
    receiveShadow: true,
  });
  wb.placeBoxOn(13.0, 0.36, 0.52, lotCenterX - 9.5, baseY + 4.15, -16.22, darkTrimMat, {
    castShadow: true,
    receiveShadow: true,
  });

  // 3. Right wing / pillar (x = -71.2 .. -61.0, z = -31.5 .. -16.5)
  wb.placeBoxOn(10.2, 10.6, 15.0, lotCenterX + 13.9, baseY, -24.0, stuccoMat, solidWall('paynspray-right-wing'));

  // 4. Upper header block directly above the open garage bay (y = baseY + 4.94 .. baseY + 10.6)
  // Vertical gap >= 0.14m above interior ceiling slab prevents Z-fighting
  wb.placeBoxOn(
    bayHalfW * 2,
    5.66,
    15.0,
    bayX,
    baseY + bayHeight + 0.14,
    -24.0,
    stuccoMat,
    solidWall('paynspray-bay-header')
  );
  // Parapet trim on top of garage bay + right wing (slight +X cornice overhang avoids coplanar seam)
  wb.placeBoxOn(17.92, 0.42, 15.16, lotCenterX + 10.16, baseY + 10.6, -23.92, trimMat, {
    castShadow: true,
    receiveShadow: true,
  });
  wb.placeBoxOn(17.2, 0.14, 14.6, lotCenterX + 10.1, baseY + 11.02, -23.92, roofMat, {
    castShadow: false,
    receiveShadow: true,
  });

  // 5. Garage bay interior floor, ceiling & light panels (grounded flush on baseY, top +0.05m above sidewalk)
  wb.addInteriorSlab(bayHalfW * 2 - 0.08, 0.05, 14.8, bayX, baseY, -24.0, concreteFloorMat);
  wb.addInteriorSlab(
    bayHalfW * 2 - 0.08,
    0.08,
    14.8,
    bayX,
    baseY + bayHeight - 0.08,
    -24.0,
    interiorWallMat
  );
  // Interior bright workshop ceiling light panels (emissiveIntensity <= 0.35)
  for (const lz of [-20.0, -24.2, -28.4]) {
    wb.addInteriorSlab(4.4, 0.06, 0.65, bayX, baseY + bayHeight - 0.16, lz, interiorStripMat);
  }

  // 6. Concrete driveway apron bridging sidewalk to Sunset Boulevard (z = -16.5 .. -10.0)
  wb.placeBoxOn(8.6, 0.04, 6.5, bayX, baseY + 0.02, -13.25, concreteFloorMat, {
    castShadow: false,
    receiveShadow: true,
  });
  // Painted yellow entry guide lines on the apron
  const guideYellowMat = getSolidMaterial(0xeab308, 0.62, 0.05);
  for (const sx of [-3.55, 3.55]) {
    wb.placeBoxOn(0.22, 0.02, 5.8, bayX + sx, baseY + 0.06, -13.5, guideYellowMat, {
      castShadow: false,
      receiveShadow: false,
    });
  }
  // Protective safety bollards flanking the bay pillars
  const bollardMat = getSolidMaterial(0xf59e0b, 0.5, 0.35);
  for (const sx of [-4.15, 4.15]) {
    wb.placeBoxOn(0.28, 0.92, 0.28, bayX + sx, baseY, bayFrontZ + 0.45, bollardMat, {
      castShadow: true,
      receiveShadow: true,
      collidePlayer: true,
      tag: 'paynspray-bollard',
    });
  }

  // 7. Interior workshop props (workbench, tool chest, oil drums — kept clear of vehicle lane)
  const toolRedMat = getSolidMaterial(0xc81e1e, 0.45, 0.55);
  const drumTealMat = getSolidMaterial(0x0d9488, 0.5, 0.42);
  const metalGrayMat = getSolidMaterial(0x4b5563, 0.42, 0.72);

  // Rear workbench & tool cabinet at z = -30.6
  wb.placeBoxOn(5.4, 0.95, 0.9, bayX, baseY + 0.06, -30.6, metalGrayMat, {
    castShadow: false,
    receiveShadow: true,
  });
  wb.placeBoxOn(1.1, 1.35, 0.75, bayX - 2.4, baseY + 0.06, -30.4, toolRedMat, {
    castShadow: false,
    receiveShadow: true,
  });
  // Oil drums & air compressor tucked against side bay walls
  wb.placeBoxOn(0.62, 0.98, 0.62, bayX - 3.35, baseY + 0.06, -27.5, drumTealMat, {
    castShadow: false,
    receiveShadow: true,
  });
  wb.placeBoxOn(0.62, 0.98, 0.62, bayX - 3.35, baseY + 0.06, -26.4, toolRedMat, {
    castShadow: false,
    receiveShadow: true,
  });
  wb.placeBoxOn(0.68, 1.15, 1.35, bayX + 3.32, baseY + 0.06, -28.6, toolRedMat, {
    castShadow: false,
    receiveShadow: true,
  });

  // 8. Bold illuminated "PAY 'N' SPRAY" main sign & pillar service board
  const signTex = getMainSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xfff5e4,
    emissiveMap: signTex,
    emissiveIntensity: 1.25, // Crisp bloom on thin sign face
    roughness: 0.35,
  });
  wb.placeBoxOn(9.2, 2.35, 0.28, bayX, baseY + 5.15, bayFrontZ + 0.24, signMat, {
    castShadow: false,
    receiveShadow: false,
  });

  // Service info sign on left bay pillar
  const boardTex = getServiceBoardTexture();
  const boardMat = new THREE.MeshStandardMaterial({
    map: boardTex,
    roughness: 0.55,
  });
  wb.placeBoxOn(1.35, 2.05, 0.08, bayX - 4.75, baseY + 1.55, bayFrontZ + 0.12, boardMat, {
    castShadow: false,
    receiveShadow: true,
  });

  // Thin 80s neon roof-edge accents (bloom > 1.0)
  wb.placeBoxOn(9.6, 0.12, 0.12, bayX, baseY + 7.62, bayFrontZ + 0.26, neonCoralMat, {
    castShadow: false,
    receiveShadow: false,
  });
  wb.placeBoxOn(9.6, 0.1, 0.1, bayX, baseY + 5.02, bayFrontZ + 0.26, neonCyanMat, {
    castShadow: false,
    receiveShadow: false,
  });

  // Shutter housing box above the door opening
  wb.placeBoxOn(bayHalfW * 2 + 0.2, 0.42, 0.55, bayX, baseY + bayHeight - 0.12, bayFrontZ - 0.15, darkTrimMat, {
    castShadow: true,
    receiveShadow: true,
  });

  // Flush all static workshop geometry into minimal batched draw calls
  wb.flush();

  // 9. Animated Rolling Shutter Door (Rolltor) — top-pivoted so scale.y rolls smoothly from lintel to floor
  const doorHeight = bayHeight - 0.14;
  const doorPivot = new THREE.Group();
  doorPivot.name = 'PayNSpray-Rolltor-Pivot';
  doorPivot.position.set(bayX, baseY + bayHeight - 0.14, bayFrontZ - 0.2);

  const doorGeo = new THREE.BoxGeometry(bayHalfW * 2 + 0.04, doorHeight, 0.18);
  doorGeo.translate(0, -doorHeight * 0.5, 0);
  const doorMesh = new THREE.Mesh(doorGeo, activeShutterMat);
  doorMesh.castShadow = true;
  doorMesh.receiveShadow = true;
  doorPivot.add(doorMesh);

  // Bottom rubber/metal handle bar on the shutter (hung strictly below doorMesh to avoid squashed Z-fighting)
  const doorBottomBar = new THREE.Mesh(
    new THREE.BoxGeometry(bayHalfW * 2 + 0.06, 0.14, 0.24),
    darkTrimMat
  );
  doorBottomBar.position.set(0, -doorHeight - 0.08, 0);
  doorPivot.add(doorBottomBar);
  doorPivot.scale.y = 0.05; // Start open (tucked into lintel)
  wb.group.add(doorPivot);

  // 10. Pooled Aerosol Paint-Mist Particle VFX (zero per-frame allocations)
  const mistGroup = new THREE.Group();
  mistGroup.name = 'PayNSpray-MistVfx';
  mistGroup.visible = false;
  wb.group.add(mistGroup);

  const mistGeo = new THREE.DodecahedronGeometry(0.62, 1);
  const mistMat = new THREE.MeshStandardMaterial({
    color: 0xff4c7c,
    emissive: 0xff4c7c,
    emissiveIntensity: 0.22,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const mistParticles: MistParticle[] = [];
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(mistGeo, mistMat);
    const laneOffset = ((i % 4) - 1.5) * 1.65;
    const isUnderDoor = i >= 10;
    const baseZ = isUnderDoor ? bayFrontZ + 0.35 + (i - 10) * 0.12 : -22.5 + ((i % 5) - 2) * 1.5;
    mistGroup.add(mesh);
    mistParticles.push({
      mesh,
      phase: (i / 16) * Math.PI * 2,
      speed: 1.4 + (i % 4) * 0.35,
      baseX: bayX + laneOffset,
      baseZ,
      driftX: (i % 2 === 0 ? 1 : -1) * 0.45,
    });
  }

  let mistElapsed = 0;

  return {
    triggerZone: {
      minX: bayX - 4.4,
      maxX: bayX + 4.4,
      minZ: bayBackZ + 1.0,
      maxZ: -10.2,
    },
    autoBayZone: {
      minX: bayX - 3.6,
      maxX: bayX + 3.6,
      minZ: bayBackZ + 1.0,
      maxZ: bayFrontZ + 1.2,
    },
    bayCenter: new THREE.Vector3(bayX, baseY, -23.6),
    entryYaw: Math.PI, // Facing North (-Z) into bay
    exitPoint: new THREE.Vector3(bayX, 0, -11.4),
    exitYaw: 0, // Facing South (+Z) out onto Sunset Boulevard
    cameraPos: new THREE.Vector3(bayX + 2.2, 3.6, -5.8),
    cameraLookAt: new THREE.Vector3(bayX, 2.3, -19.5),

    setDoorClosedProgress(progress: number): void {
      const clamped = Math.max(0, Math.min(1, progress));
      // Smooth ease-in-out curve for the rolling shutter
      const eased = clamped * clamped * (3 - 2 * clamped);
      doorPivot.scale.y = 0.05 + eased * 0.95;
    },

    updateSprayMist(dt: number, active: boolean, colorHex: number): void {
      mistGroup.visible = active;
      if (!active) return;

      mistElapsed += dt;
      mistMat.color.setHex(colorHex);
      mistMat.emissive.setHex(colorHex);

      for (let i = 0; i < mistParticles.length; i++) {
        const p = mistParticles[i];
        const cycle = ((mistElapsed * p.speed + p.phase) % 2.0) * 0.5; // 0..1
        const isUnderDoor = i >= 10;
        const y = isUnderDoor
          ? baseY + 0.25 + cycle * 0.95
          : baseY + 0.7 + cycle * 2.4;
        const z = isUnderDoor
          ? p.baseZ + cycle * 1.8
          : p.baseZ + Math.sin(mistElapsed * 1.8 + p.phase) * 0.55;
        const x = p.baseX + Math.sin(mistElapsed * 2.2 + p.phase) * p.driftX;
        const scale = isUnderDoor
          ? 0.45 + cycle * 1.15
          : 0.7 + Math.sin(cycle * Math.PI) * 1.3;

        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(scale);
      }
    },
  };
}
