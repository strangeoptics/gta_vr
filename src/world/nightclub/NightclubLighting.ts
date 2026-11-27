import * as THREE from 'three';
import { createCanvas, getSolidMaterial } from '../kit/MaterialLibrary';
import {
  CLUB_CEIL_Y,
  CLUB_CENTER_X,
  CLUB_CENTER_Z,
  CLUB_FLOOR_Y,
  CLUB_IN_MIN_X,
  CLUB_MEZZ_Y,
  OFFICE_MIN_X,
  OFFICE_MIN_Z,
  type ClubStyleDef,
} from './NightclubLayout';

export interface ClubDynamicLightHint {
  active: boolean;
  posA: [number, number, number];
  colorA: number;
  intensityA: number;
  posB: [number, number, number];
  colorB: number;
  intensityB: number;
}

export interface NightclubLightingHandle {
  update(
    elapsed: number,
    dt: number,
    playerPos: THREE.Vector3,
    insideClub: boolean,
    style: ClubStyleDef
  ): void;
  getDynamicLightHint(elapsed: number, insideClub: boolean, style: ClubStyleDef): ClubDynamicLightHint;
}

interface MovingHeadRig {
  pivot: THREE.Group;
  coneMat: THREE.ShaderMaterial;
  baseYaw: number;
  phase: number;
  speed: number;
}

function createVolumetricConeMaterial(hex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uOpacity: { value: 0.22 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalMatrix * normal;
        vViewDir = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // Guard normalize() & pow() strictly against 0.0 to prevent NaN in HalfFloat UnrealBloomPass (Windows ANGLE/D3D)
        float nLen = length(vNormalView);
        float vLen = length(vViewDir);
        vec3 n = nLen > 0.0001 ? (vNormalView / nLen) : vec3(0.0, 0.0, 1.0);
        vec3 v = vLen > 0.0001 ? (vViewDir / vLen) : vec3(0.0, 0.0, 1.0);
        float ndotv = max(abs(dot(n, v)), 0.0001);
        float edge = pow(ndotv, 1.35);
        float uy = clamp(vUv.y, 0.0001, 1.0);
        float vertical = smoothstep(0.0, 0.22, uy) * pow(uy, 0.85);
        float alpha = clamp(edge * vertical * uOpacity, 0.0, 0.65);
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Builds dynamic club lighting with ZERO extra Three.js lights:
 * - Overhead steel truss rig with 6 sweeping moving-head spotlights + additive volumetric haze cones
 * - Overhead cyan & magenta laser beams above guests' heads
 * - Eye-safe rhythmic strobe bar
 * - Animated 16m × 5.4m DJ LED Visual Wall (throttled ~15 FPS, proximity-gated)
 * - 3 live-animated CCTV security monitors in the Manager's Office
 */
export function buildNightclubLighting(
  interiorGroup: THREE.Group,
  alleyLampMat: THREE.MeshStandardMaterial,
  restroomTubeMat: THREE.MeshStandardMaterial,
  marqueeMat: THREE.MeshStandardMaterial
): NightclubLightingHandle {
  const lightGroup = new THREE.Group();
  lightGroup.name = 'Nightclub:Lighting';
  interiorGroup.add(lightGroup);

  const trussMat = getSolidMaterial(0x1f2430, 0.38, 0.82);
  const trussY = CLUB_CEIL_Y - 0.85; // 8.59m

  // Overhead rectangular steel lighting truss above the Main Dancefloor
  const trussLong = new THREE.BoxGeometry(20.0, 0.24, 0.24);
  const trussCross = new THREE.BoxGeometry(0.24, 0.24, 18.0);
  for (const tz of [166.0, 184.0]) {
    const bar = new THREE.Mesh(trussLong, trussMat);
    bar.position.set(64.0, trussY, tz);
    lightGroup.add(bar);
  }
  for (const tx of [54.0, 64.0, 74.0]) {
    const bar = new THREE.Mesh(trussCross, trussMat);
    bar.position.set(tx, trussY, CLUB_CENTER_Z);
    lightGroup.add(bar);
  }

  // 6 Moving-Head Spotlights with Volumetric Additive Haze Cones
  const coneGeo = new THREE.ConeGeometry(2.8, 8.6, 16, 1, true);
  coneGeo.translate(0, -4.3, 0);
  const headGeo = new THREE.BoxGeometry(0.38, 0.42, 0.38);
  const movingHeads: MovingHeadRig[] = [];
  const headSpecs: Array<[number, number, number, number]> = [
    [56.0, 166.5, 0x2cf6ff, 0.0],
    [64.0, 166.5, 0xff2ea6, 1.1],
    [72.0, 166.5, 0x9d4edd, 2.2],
    [56.0, 183.5, 0xff2ea6, 3.1],
    [64.0, 183.5, 0x2cf6ff, 4.2],
    [72.0, 183.5, 0xffa947, 5.1],
  ];

  for (const [hx, hz, hex, phase] of headSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(hx, trussY - 0.2, hz);
    const housing = new THREE.Mesh(headGeo, trussMat);
    const coneMat = createVolumetricConeMaterial(hex);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    pivot.add(housing, cone);
    lightGroup.add(pivot);
    movingHeads.push({
      pivot,
      coneMat,
      baseYaw: hz < CLUB_CENTER_Z ? 0 : Math.PI,
      phase,
      speed: 0.9 + (phase % 1.1) * 0.4,
    });
  }

  // Overhead Sweeping Laser Beams (safely above guests' heads at y = 6.6..7.6)
  const laserPivot = new THREE.Group();
  laserPivot.position.set(50.6, CLUB_FLOOR_Y + 6.9, CLUB_CENTER_Z);
  const laserMatCyan = new THREE.MeshBasicMaterial({
    color: 0x2cf6ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const laserMatMagenta = new THREE.MeshBasicMaterial({
    color: 0xff2ea6,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const laserGeo = new THREE.CylinderGeometry(0.025, 0.055, 25.0, 5);
  laserGeo.rotateZ(-Math.PI * 0.5);
  laserGeo.translate(12.5, 0, 0);
  for (let i = -3; i <= 3; i++) {
    const beam = new THREE.Mesh(laserGeo, i % 2 === 0 ? laserMatCyan : laserMatMagenta);
    beam.rotation.y = i * 0.14;
    beam.rotation.z = -0.08;
    laserPivot.add(beam);
  }
  lightGroup.add(laserPivot);

  // Subtle Eye-Safe Strobe Bar mounted on center truss
  const strobeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff8ff,
    emissiveIntensity: 0.5,
    roughness: 0.2,
  });
  const strobeBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 8.5), strobeMat);
  strobeBar.position.set(64.0, trussY - 0.22, CLUB_CENTER_Z);
  lightGroup.add(strobeBar);

  // Huge Animated DJ LED Visual Wall behind the DJ Booth (x = 41.2, y = 4.6, z = 175)
  const [ledCanvas, ledCtx] = createCanvas(256, 128);
  const ledTex = new THREE.CanvasTexture(ledCanvas);
  ledTex.colorSpace = THREE.SRGBColorSpace;
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: 0xffffff,
    emissiveMap: ledTex,
    emissiveIntensity: 0.82, // Kept <= 0.85 so large wall glows vibrantly without blinding bloom
    roughness: 0.35,
  });
  const ledWall = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 5.4), ledMat);
  ledWall.rotation.y = Math.PI * 0.5;
  ledWall.position.set(CLUB_IN_MIN_X + 0.35, CLUB_FLOOR_Y + 4.5, CLUB_CENTER_Z);
  lightGroup.add(ledWall);

  // 3 Live CCTV Security Monitors in Manager's Office (mounted on North wall)
  const [cctvCanvas, cctvCtx] = createCanvas(192, 64);
  const cctvTex = new THREE.CanvasTexture(cctvCanvas);
  cctvTex.colorSpace = THREE.SRGBColorSpace;
  const cctvMat = new THREE.MeshStandardMaterial({
    map: cctvTex,
    emissive: 0xffffff,
    emissiveMap: cctvTex,
    emissiveIntensity: 0.72,
    roughness: 0.3,
  });
  const cctvBank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.78, 0.12), cctvMat);
  cctvBank.position.set(OFFICE_MIN_X + 6.0, CLUB_MEZZ_Y + 2.05, OFFICE_MIN_Z + 0.2);
  lightGroup.add(cctvBank);

  let ledTimer = 0;
  let lastStyleId = '';
  const lightHint: ClubDynamicLightHint = {
    active: false,
    posA: [58.0, CLUB_FLOOR_Y + 6.4, 170.0],
    colorA: 0x2cf6ff,
    intensityA: 78,
    posB: [69.0, CLUB_FLOOR_Y + 6.2, 181.0],
    colorB: 0xff2ea6,
    intensityB: 78,
  };

  const applyStylePalette = (style: ClubStyleDef): void => {
    if (lastStyleId === style.id) return;
    lastStyleId = style.id;
    const palette = [style.primaryHex, style.secondaryHex, style.accentHex];
    for (let i = 0; i < movingHeads.length; i++) {
      (movingHeads[i].coneMat.uniforms.uColor.value as THREE.Color).setHex(palette[i % palette.length]);
    }
    laserMatCyan.color.setHex(style.primaryHex);
    laserMatMagenta.color.setHex(style.secondaryHex);
    lightHint.colorA = style.primaryHex;
    lightHint.colorB = style.secondaryHex;
  };

  const redrawLedWallAndCctv = (elapsed: number, style?: ClubStyleDef): void => {
    const bpm = style?.bpm ?? 126;
    const primaryCss = style?.primaryCss ?? '#2cf6ff';
    const secondaryCss = style?.secondaryCss ?? '#ff2ea6';
    const beat = (elapsed * bpm) / 60;
    const pulse = Math.pow(Math.max(0, Math.sin(beat * Math.PI)), 2);

    // 1. DJ LED Visual Wall (Synthwave Grid + Pulsing Eclipse Ring + Equalizer Bars)
    ledCtx.fillStyle = '#070512';
    ledCtx.fillRect(0, 0, 256, 128);

    // Perspective horizon grid
    ledCtx.strokeStyle = primaryCss;
    ledCtx.globalAlpha = 0.32;
    ledCtx.lineWidth = 1.5;
    for (let y = 76; y <= 128; y += 13) {
      ledCtx.beginPath();
      ledCtx.moveTo(0, y);
      ledCtx.lineTo(256, y);
      ledCtx.stroke();
    }
    ledCtx.globalAlpha = 1;

    // Pulsing central neon eclipse ring
    const ringR = 26 + pulse * 8;
    ledCtx.strokeStyle = secondaryCss;
    ledCtx.lineWidth = 5;
    ledCtx.beginPath();
    ledCtx.arc(128, 52, ringR, 0, Math.PI * 2);
    ledCtx.stroke();
    ledCtx.strokeStyle = primaryCss;
    ledCtx.lineWidth = 2.5;
    ledCtx.beginPath();
    ledCtx.arc(128, 52, ringR + 8, elapsed * 1.4, elapsed * 1.4 + Math.PI * 1.2);
    ledCtx.stroke();

    // 16 beat-reactive frequency bars
    for (let i = 0; i < 16; i++) {
      const h =
        16 +
        Math.abs(Math.sin(beat * 1.5 + i * 0.65)) * 42 +
        pulse * 22 * (1 - Math.abs(i - 7.5) / 8);
      ledCtx.fillStyle = i % 2 === 0 ? primaryCss : secondaryCss;
      ledCtx.fillRect(6 + i * 15.5, 124 - h, 11, h);
    }
    ledTex.needsUpdate = true;

    // 2. CCTV Security Monitors (3 green-tinted camera feeds: CAM 01 FLOOR, CAM 02 ENTRY, CAM 03 VIP)
    cctvCtx.fillStyle = '#06120c';
    cctvCtx.fillRect(0, 0, 192, 64);
    const labels = ['CAM 01 FLOOR', 'CAM 02 ENTRY', 'CAM 03 VIP'];
    for (let c = 0; c < 3; c++) {
      const ox = c * 64;
      cctvCtx.strokeStyle = '#22c55e';
      cctvCtx.lineWidth = 2;
      cctvCtx.strokeRect(ox + 2, 2, 60, 60);
      // Moving radar dots simulating guests
      cctvCtx.fillStyle = '#4ade80';
      for (let d = 0; d < 5; d++) {
        const dx = ox + 14 + ((Math.sin(elapsed * (0.8 + d * 0.2) + c * 2 + d) * 0.5 + 0.5) * 36);
        const dy = 20 + ((Math.cos(elapsed * (0.7 + d * 0.15) + d * 1.7) * 0.5 + 0.5) * 30);
        cctvCtx.fillRect(dx, dy, 3, 3);
      }
      cctvCtx.fillStyle = '#86efac';
      cctvCtx.font = 'bold 7px monospace';
      cctvCtx.fillText(labels[c], ox + 5, 12);
    }
    cctvTex.needsUpdate = true;
  };

  redrawLedWallAndCctv(0);

  return {
    update(
      elapsed: number,
      dt: number,
      playerPos: THREE.Vector3,
      insideClub: boolean,
      style: ClubStyleDef
    ): void {
      applyStylePalette(style);

      // Interior Culling: hide interior group when player is far outside (> 72m) for 0 FPS cost
      const distSq =
        (playerPos.x - CLUB_CENTER_X) * (playerPos.x - CLUB_CENTER_X) +
        (playerPos.z - CLUB_CENTER_Z) * (playerPos.z - CLUB_CENTER_Z);
      interiorGroup.visible = insideClub || distSq < 72 * 72;

      // Exterior marquee subtle hum + alley lamp realistic flicker
      marqueeMat.emissiveIntensity = 1.48 + Math.sin(elapsed * 3.1) * 0.12;
      const alleyFlicker = Math.sin(elapsed * 19.0) * Math.sin(elapsed * 7.3) > 0.72 ? 0.35 : 1.55;
      alleyLampMat.emissiveIntensity = alleyFlicker;

      if (!interiorGroup.visible) return;

      // Restroom cool fluorescent slight flicker
      const rrFlicker = Math.sin(elapsed * 23.0) * Math.cos(elapsed * 5.7) > 0.82 ? 0.75 : 1.65;
      restroomTubeMat.emissiveIntensity = rrFlicker;

      // BPM-synced rhythmic moving-head sweeps
      const beat = (elapsed * style.bpm) / 60;
      const beatPulse = Math.pow(Math.max(0, Math.sin(beat * Math.PI)), 2);
      for (let i = 0; i < movingHeads.length; i++) {
        const mh = movingHeads[i];
        mh.pivot.rotation.x = Math.sin(elapsed * mh.speed + mh.phase) * 0.42;
        mh.pivot.rotation.z = Math.cos(elapsed * (mh.speed * 0.78) + mh.phase) * 0.48;
        mh.coneMat.uniforms.uOpacity.value = 0.16 + beatPulse * 0.12;
      }

      // Sweeping overhead laser fan
      laserPivot.rotation.z = Math.sin(elapsed * 1.15) * 0.16 - 0.06;
      laserPivot.rotation.y = Math.sin(elapsed * 0.65) * 0.24;

      // Eye-safe gentle strobe accent (1 pulse per 4 beats, capped well below harsh flash rates)
      const barFrac = (beat * 0.25) % 1;
      strobeMat.emissiveIntensity = barFrac < 0.09 ? 1.85 : 0.28;

      // Throttled ~15 FPS LED Visual Wall & CCTV monitor redraw (gated to near/inside club)
      if (insideClub || distSq < 42 * 42) {
        ledTimer += dt;
        if (ledTimer >= 1 / 15) {
          ledTimer = 0;
          redrawLedWallAndCctv(elapsed, style);
        }
      }
    },

    getDynamicLightHint(
      elapsed: number,
      insideClub: boolean,
      style: ClubStyleDef
    ): ClubDynamicLightHint {
      applyStylePalette(style);
      lightHint.active = insideClub;
      if (!insideClub) return lightHint;
      const beat = (elapsed * style.bpm) / 60;
      const pulse = 0.78 + Math.pow(Math.max(0, Math.sin(beat * Math.PI)), 2) * 0.45;
      lightHint.posA[0] = 60.0 + Math.sin(elapsed * 0.9) * 6.5;
      lightHint.posA[2] = 171.0 + Math.cos(elapsed * 0.7) * 6.0;
      lightHint.intensityA = 85 * pulse;

      lightHint.posB[0] = 68.0 + Math.cos(elapsed * 0.8) * 6.5;
      lightHint.posB[2] = 179.0 + Math.sin(elapsed * 1.0) * 6.0;
      lightHint.intensityB = 85 * pulse;
      return lightHint;
    },
  };
}
