import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createCanvas,
  getCachedTexture,
  makeCanvasTexture,
} from '../world/kit/MaterialLibrary';
import type { BuiltCar } from './CarBuilder';

export interface BeachCruiserStyle {
  name: string;
  frameColor: number;
  accentColor: number;
  saddleColor?: number;
  hasBasket?: boolean;
  tankTitle?: string;
}

export const BICYCLE_WHEEL_RADIUS = 0.34;
export const BICYCLE_STEER_PIVOT_Z = 0.39;
export const BICYCLE_BB_Y = 0.295;
export const BICYCLE_BB_Z = -0.06;
export const BICYCLE_CRANK_RADIUS = 0.165;

interface SharedBicycleGeometries {
  wheelChromeGeo: THREE.BufferGeometry;
  wheelTireGeo: THREE.BufferGeometry;
  wheelWhitewallGeo: THREE.BufferGeometry;
  wheelReflectorGeo: THREE.BufferGeometry;
  framePaintGeo: THREE.BufferGeometry;
  frameChromeGeo: THREE.BufferGeometry;
  frameAccentGeo: THREE.BufferGeometry;
  chainGeo: THREE.BufferGeometry;
  tankPlateGeo: THREE.BufferGeometry;
  saddleCushionGeo: THREE.BufferGeometry;
  rearReflectorGeo: THREE.BufferGeometry;
  crankChromeGeo: THREE.BufferGeometry;
  pedalRubberGeo: THREE.BufferGeometry;
  pedalChromeGeo: THREE.BufferGeometry;
  pedalReflectorGeo: THREE.BufferGeometry;
  forkPaintGeo: THREE.BufferGeometry;
  forkChromeGeo: THREE.BufferGeometry;
  forkRubberGeo: THREE.BufferGeometry;
  headlampLensGeo: THREE.BufferGeometry;
  basketWeaveGeo: THREE.BufferGeometry;
  basketStrapGeo: THREE.BufferGeometry;
  kickstandChromeGeo: THREE.BufferGeometry;
  kickstandFootGeo: THREE.BufferGeometry;
  uLockShackleChromeGeo: THREE.BufferGeometry;
  uLockBodyYellowGeo: THREE.BufferGeometry;
  uLockCableRubberGeo: THREE.BufferGeometry;
  uLockAccentRedGeo: THREE.BufferGeometry;
}

interface SharedBicycleMaterials {
  chromeMat: THREE.MeshStandardMaterial;
  darkChainMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  whitewallMat: THREE.MeshStandardMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  amberReflectorMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  basketMat: THREE.MeshStandardMaterial;
  leatherStrapMat: THREE.MeshStandardMaterial;
  lockYellowMat: THREE.MeshStandardMaterial;
  lockRedMat: THREE.MeshStandardMaterial;
}

let cachedGeos: SharedBicycleGeometries | null = null;
let cachedMats: SharedBicycleMaterials | null = null;

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) {
      nonIdx.computeVertexNormals();
    }
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  for (let i = 0; i < parts.length; i++) {
    if (normalized[i] !== parts[i]) normalized[i].dispose();
    parts[i].dispose();
  }
  if (!merged) {
    return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  }
  merged.computeBoundingSphere();
  return merged;
}

function makeTubeFromPoints(
  pts: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 20,
  radialSegments = 8,
  closed = false
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    closed
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
}

function makeStraightStrut(
  p0: [number, number, number],
  p1: [number, number, number],
  r0: number,
  r1 = r0,
  radialSegments = 7
): THREE.BufferGeometry {
  const a = new THREE.Vector3(p0[0], p0[1], p0[2]);
  const b = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length());
  const geo = new THREE.CylinderGeometry(r1, r0, len, radialSegments);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

function getSaddleLeatherTexture(): THREE.CanvasTexture {
  return getCachedTexture('bicycle-saddle-leather', () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);

    // Subtle diamond-quilted vintage cruiser stitching
    ctx.strokeStyle = 'rgba(60, 35, 18, 0.34)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    for (let k = -128; k <= 256; k += 24) {
      ctx.beginPath();
      ctx.moveTo(k, 0);
      ctx.lineTo(k + 128, 128);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(k, 128);
      ctx.lineTo(k + 128, 0);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(40, 22, 10, 0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 116, 116);
    return makeCanvasTexture(c);
  });
}

function getWickerBasketTexture(): THREE.CanvasTexture {
  return getCachedTexture('bicycle-wicker-basket', () => {
    const [c, ctx] = createCanvas(128, 128);
    ctx.fillStyle = '#d6b17e';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      for (let x = 0; x < 128; x += 16) {
        const odd = ((x + y) / 16) % 2 === 0;
        ctx.fillStyle = odd ? '#DFBE8F' : '#ba925c';
        ctx.fillRect(x + 1, y + 1, 14, 6);
        ctx.fillStyle = odd ? '#a87f49' : '#cfa874';
        ctx.fillRect(x + 1, y + 9, 14, 6);
      }
    }
    return makeCanvasTexture(c, 2, 2);
  });
}

function getTankBadgeTexture(
  frameColorHex: number,
  accentColorHex: number,
  title: string
): THREE.CanvasTexture {
  const key = `bicycle-tank-${frameColorHex.toString(16)}-${accentColorHex.toString(16)}-${title}`;
  return getCachedTexture(key, () => {
    const [c, ctx] = createCanvas(256, 96);
    const baseCol = '#' + frameColorHex.toString(16).padStart(6, '0');
    const accCol = '#' + accentColorHex.toString(16).padStart(6, '0');

    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(0, 0, 256, 96);

    // 80s Miami two-tone racing stripes
    ctx.fillStyle = baseCol;
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 78, 256, 18);
    ctx.fillStyle = accCol;
    ctx.fillRect(0, 18, 256, 7);
    ctx.fillRect(0, 71, 256, 7);

    ctx.fillStyle = '#18181b';
    ctx.font = 'italic 900 26px Georgia, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 128, 49);
    return makeCanvasTexture(c);
  });
}

function getSharedMaterials(): SharedBicycleMaterials {
  if (cachedMats) return cachedMats;
  cachedMats = {
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.14,
      metalness: 0.94,
      envMapIntensity: 1.5,
    }),
    darkChainMat: new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.44,
      metalness: 0.78,
    }),
    tireMat: new THREE.MeshStandardMaterial({
      color: 0x18181c,
      roughness: 0.86,
      metalness: 0.04,
    }),
    whitewallMat: new THREE.MeshStandardMaterial({
      color: 0xf7f3e8,
      roughness: 0.62,
      metalness: 0.02,
    }),
    rubberMat: new THREE.MeshStandardMaterial({
      color: 0x1c1c22,
      roughness: 0.78,
      metalness: 0.06,
    }),
    amberReflectorMat: new THREE.MeshStandardMaterial({
      color: 0xff9500,
      emissive: 0xff7b00,
      emissiveIntensity: 0.34,
      roughness: 0.22,
      metalness: 0.25,
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      metalness: 0.88,
    }),
    basketMat: new THREE.MeshStandardMaterial({
      map: getWickerBasketTexture(),
      roughness: 0.8,
      metalness: 0.02,
    }),
    leatherStrapMat: new THREE.MeshStandardMaterial({
      color: 0x5c3419,
      roughness: 0.65,
      metalness: 0.05,
    }),
    lockYellowMat: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.36,
      metalness: 0.12,
    }),
    lockRedMat: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.35,
      metalness: 0.15,
    }),
  };
  return cachedMats;
}

function getSharedGeometries(): SharedBicycleGeometries {
  if (cachedGeos) return cachedGeos;

  // -------------------------------------------------------------------------
  // 1. HIGH-DETAIL 26" SPOKED WHITEWALL CRUISER WHEEL (centered at axle 0,0,0)
  // -------------------------------------------------------------------------
  const wheelTireGeo = new THREE.TorusGeometry(0.304, 0.036, 10, 26);
  wheelTireGeo.rotateY(Math.PI * 0.5);

  const wwParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.025, 0.025]) {
    const ww = new THREE.TorusGeometry(0.292, 0.0155, 6, 26);
    ww.rotateY(Math.PI * 0.5);
    ww.translate(sx, 0, 0);
    wwParts.push(ww);
  }
  const wheelWhitewallGeo = mergeParts(wwParts);

  const wheelChromeParts: THREE.BufferGeometry[] = [];
  const rim = new THREE.TorusGeometry(0.268, 0.013, 6, 26);
  rim.rotateY(Math.PI * 0.5);
  wheelChromeParts.push(rim);

  const hubBarrel = new THREE.CylinderGeometry(0.019, 0.019, 0.092, 10);
  hubBarrel.rotateZ(Math.PI * 0.5);
  wheelChromeParts.push(hubBarrel);

  for (const sx of [-1, 1]) {
    const flange = new THREE.CylinderGeometry(0.035, 0.035, 0.005, 12);
    flange.rotateZ(Math.PI * 0.5);
    flange.translate(sx * 0.034, 0, 0);
    wheelChromeParts.push(flange);

    const axleNut = new THREE.CylinderGeometry(0.011, 0.013, 0.022, 7);
    axleNut.rotateZ(Math.PI * 0.5);
    axleNut.translate(sx * 0.067, 0, 0);
    wheelChromeParts.push(axleNut);

    // 12 tangent cross-laced stainless steel spokes per side (24 spokes per wheel!)
    const spokeCount = 12;
    for (let s = 0; s < spokeCount; s++) {
      const a0 = (s / spokeCount) * Math.PI * 2 + (sx > 0 ? 0.13 : 0);
      const crossDir = s % 2 === 0 ? 1 : -1;
      const a1 = a0 + crossDir * 0.58;
      const p0: [number, number, number] = [
        sx * 0.034,
        Math.sin(a0) * 0.031,
        Math.cos(a0) * 0.031,
      ];
      const p1: [number, number, number] = [
        sx * 0.003,
        Math.sin(a1) * 0.264,
        Math.cos(a1) * 0.264,
      ];
      wheelChromeParts.push(makeStraightStrut(p0, p1, 0.0022, 0.0022, 4));
    }
  }
  // Schrader valve stem at bottom of rim
  wheelChromeParts.push(makeStraightStrut([0, -0.264, 0], [0, -0.228, 0], 0.004, 0.0035, 6));
  const wheelChromeGeo = mergeParts(wheelChromeParts);

  const reflParts: THREE.BufferGeometry[] = [];
  for (const sy of [-0.19, 0.19]) {
    const refl = new THREE.BoxGeometry(0.009, 0.026, 0.062);
    refl.translate(0, sy, 0);
    reflParts.push(refl);
  }
  const wheelReflectorGeo = mergeParts(reflParts);

  // -------------------------------------------------------------------------
  // 2. CURVED 1980s CANTILEVER BEACH CRUISER FRAME + FENDERS + RACK
  // -------------------------------------------------------------------------
  const framePaintParts: THREE.BufferGeometry[] = [];
  const frameChromeParts: THREE.BufferGeometry[] = [];

  // Head tube (angled steering column housing)
  framePaintParts.push(
    makeStraightStrut([0, 0.568, 0.421], [0, 0.762, 0.349], 0.022, 0.022, 12)
  );
  // Chrome headset bearing cups
  frameChromeParts.push(
    makeStraightStrut([0, 0.556, 0.425], [0, 0.57, 0.42], 0.025, 0.025, 12),
    makeStraightStrut([0, 0.76, 0.35], [0, 0.775, 0.344], 0.025, 0.025, 12)
  );

  // Bottom bracket shell + chrome bearing cups
  const bbShell = new THREE.CylinderGeometry(0.027, 0.027, 0.074, 12);
  bbShell.rotateZ(Math.PI * 0.5);
  bbShell.translate(0, BICYCLE_BB_Y, BICYCLE_BB_Z);
  framePaintParts.push(bbShell);

  const bbCups = new THREE.CylinderGeometry(0.023, 0.023, 0.088, 12);
  bbCups.rotateZ(Math.PI * 0.5);
  bbCups.translate(0, BICYCLE_BB_Y, BICYCLE_BB_Z);
  frameChromeParts.push(bbCups);

  // Seat tube + chrome seatpost collar + chrome seatpost
  framePaintParts.push(
    makeStraightStrut([0, BICYCLE_BB_Y, BICYCLE_BB_Z], [0, 0.725, -0.212], 0.017, 0.017, 10)
  );
  frameChromeParts.push(
    makeStraightStrut([0, 0.718, -0.209], [0, 0.736, -0.216], 0.021, 0.021, 10),
    makeStraightStrut([0, 0.73, -0.214], [0, 0.85, -0.256], 0.0135, 0.0135, 10)
  );

  // Sweeping S-curve Down Tube
  framePaintParts.push(
    makeTubeFromPoints(
      [
        [0, 0.59, 0.412],
        [0, 0.485, 0.285],
        [0, 0.355, 0.11],
        [0, BICYCLE_BB_Y, BICYCLE_BB_Z],
      ],
      0.0175,
      20,
      9
    )
  );

  // Iconic arched Cantilever Top Tube
  framePaintParts.push(
    makeTubeFromPoints(
      [
        [0, 0.742, 0.356],
        [0, 0.778, 0.165],
        [0, 0.746, -0.035],
        [0, 0.702, -0.204],
      ],
      0.0165,
      20,
      9
    )
  );

  // Twin-bar Cantilever Mid-Stay sweeping smoothly through the frame
  framePaintParts.push(
    makeTubeFromPoints(
      [
        [0, 0.662, 0.386],
        [0, 0.674, 0.175],
        [0, 0.635, -0.025],
        [0, 0.59, -0.165],
      ],
      0.013,
      18,
      8
    )
  );

  // Dual Rear Chainstays & Seatstays + Dropouts
  for (const sx of [-1, 1]) {
    framePaintParts.push(
      makeTubeFromPoints(
        [
          [sx * 0.028, BICYCLE_BB_Y, BICYCLE_BB_Z],
          [sx * 0.056, 0.312, -0.28],
          [sx * 0.054, BICYCLE_WHEEL_RADIUS, -0.56],
        ],
        0.0105,
        14,
        7
      ),
      makeTubeFromPoints(
        [
          [sx * 0.02, 0.692, -0.202],
          [sx * 0.048, 0.525, -0.385],
          [sx * 0.054, BICYCLE_WHEEL_RADIUS, -0.56],
        ],
        0.0095,
        14,
        7
      )
    );

    const dropout = new THREE.BoxGeometry(0.008, 0.046, 0.054);
    dropout.translate(sx * 0.054, BICYCLE_WHEEL_RADIUS, -0.56);
    framePaintParts.push(dropout);
  }
  // Seatstay brake bridge
  framePaintParts.push(makeStraightStrut([-0.038, 0.585, -0.325], [0.038, 0.585, -0.325], 0.008, 0.008, 6));

  // Curved Painted Rear Fender + V-Stays
  const rearFender = new THREE.TorusGeometry(0.362, 0.024, 8, 24, Math.PI * 0.98);
  rearFender.rotateY(Math.PI * 0.5);
  rearFender.rotateX(-Math.PI * 0.08);
  rearFender.scale(1.85, 1, 1);
  rearFender.translate(0, BICYCLE_WHEEL_RADIUS, -0.56);
  framePaintParts.push(rearFender);

  for (const sx of [-1, 1]) {
    frameChromeParts.push(
      makeStraightStrut([sx * 0.058, BICYCLE_WHEEL_RADIUS, -0.56], [sx * 0.038, 0.51, -0.88], 0.0035, 0.0035, 5),
      makeStraightStrut([sx * 0.058, BICYCLE_WHEEL_RADIUS, -0.56], [sx * 0.038, 0.64, -0.76], 0.0035, 0.0035, 5)
    );
  }

  // Painted Hockey-Stick Chainguard (right side = -X)
  const guardFront = new THREE.CylinderGeometry(0.106, 0.106, 0.016, 18, 1, false, 0, Math.PI * 1.25);
  guardFront.rotateZ(Math.PI * 0.5);
  guardFront.rotateX(-0.35);
  guardFront.translate(-0.064, BICYCLE_BB_Y + 0.008, BICYCLE_BB_Z);
  framePaintParts.push(guardFront);

  const guardBar = new THREE.BoxGeometry(0.014, 0.052, 0.48);
  guardBar.rotateX(-0.08);
  guardBar.translate(-0.064, 0.365, -0.295);
  framePaintParts.push(guardBar);

  // Chainguard contrasting accent trim stripe
  const guardStripe = new THREE.BoxGeometry(0.006, 0.018, 0.45);
  guardStripe.rotateX(-0.08);
  guardStripe.translate(-0.073, 0.366, -0.295);
  const frameAccentGeo = mergeParts([guardStripe]);

  // Tubular Chrome Rear Luggage Rack (Gepäckträger)
  const rackY = 0.728;
  for (const sx of [-0.072, 0.072]) {
    frameChromeParts.push(
      makeStraightStrut([sx, rackY, -0.34], [sx, rackY, -0.78], 0.0055, 0.0055, 6),
      makeStraightStrut([sx, rackY, -0.72], [sx * 0.82, BICYCLE_WHEEL_RADIUS, -0.56], 0.005, 0.005, 6),
      makeStraightStrut([sx, rackY, -0.34], [sx * 0.32, 0.695, -0.21], 0.005, 0.005, 6)
    );
  }
  for (const rz of [-0.38, -0.5, -0.62, -0.74]) {
    frameChromeParts.push(makeStraightStrut([-0.072, rackY, rz], [0.072, rackY, rz], 0.0045, 0.0045, 6));
  }
  // Upturned rear rack spring-stop hoop
  frameChromeParts.push(
    makeTubeFromPoints(
      [
        [-0.072, rackY, -0.36],
        [-0.065, rackY + 0.036, -0.34],
        [0.065, rackY + 0.036, -0.34],
        [0.072, rackY, -0.36],
      ],
      0.0045,
      10,
      6
    )
  );

  // Saddle Rails + Twin Helical Chrome Cruiser Springs!
  for (const sx of [-0.056, 0.056]) {
    frameChromeParts.push(
      makeStraightStrut([sx * 0.35, 0.835, -0.18], [sx, 0.815, -0.315], 0.004, 0.004, 6)
    );
    // 3.5-turn helical spring coil under rear of saddle
    const springPts: Array<[number, number, number]> = [];
    const turns = 14;
    for (let i = 0; i <= turns; i++) {
      const t = i / turns;
      const ang = t * Math.PI * 2 * 3.5;
      const r = 0.016 * (1 - Math.abs(t - 0.5) * 0.35);
      springPts.push([
        sx + Math.cos(ang) * r,
        0.808 + t * 0.052,
        -0.315 + Math.sin(ang) * r,
      ]);
    }
    frameChromeParts.push(makeTubeFromPoints(springPts, 0.0032, 16, 4));
  }
  // 5 Chrome rivets along rear skirt of leather saddle
  for (let rv = -2; rv <= 2; rv++) {
    const a = rv * 0.38;
    const rivet = new THREE.SphereGeometry(0.0055, 6, 5);
    rivet.translate(Math.sin(a) * 0.106, 0.862, -0.338 - Math.cos(a) * 0.018);
    frameChromeParts.push(rivet);
  }

  const framePaintGeo = mergeParts(framePaintParts);
  const frameChromeGeo = mergeParts(frameChromeParts);

  // Retro Cruiser Tank Plate (proud between top tube & mid-stay, zero Z-fighting)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.02, 0.642);
  tankShape.quadraticCurveTo(0.16, 0.682, 0.34, 0.668);
  tankShape.lineTo(0.325, 0.735);
  tankShape.quadraticCurveTo(0.16, 0.768, -0.03, 0.736);
  tankShape.closePath();
  const tankPlateGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  tankPlateGeo.translate(0, 0, -0.019);
  tankPlateGeo.rotateY(-Math.PI * 0.5);
  // Normalize UVs to [0..1] along Z (horizontal) and Y (vertical) for crisp lettering
  tankPlateGeo.computeVertexNormals();
  const tpPos = tankPlateGeo.attributes.position;
  const tpNorm = tankPlateGeo.attributes.normal;
  const tpUv = tankPlateGeo.attributes.uv;
  for (let i = 0; i < tpPos.count; i++) {
    const z = tpPos.getZ(i);
    const y = tpPos.getY(i);
    const nx = tpNorm ? tpNorm.getX(i) : tpPos.getX(i);
    const u = (z + 0.04) / 0.39;
    const v = (y - 0.635) / 0.14;
    tpUv.setXY(i, nx >= 0 ? 1 - u : u, v);
  }

  // Wide Quilted Anatomical Cruiser Saddle Cushion
  const saddleShape = new THREE.Shape();
  saddleShape.moveTo(0, 0.12); // Narrow front nose (+Z)
  saddleShape.bezierCurveTo(0.036, 0.115, 0.042, 0.03, 0.112, -0.035);
  saddleShape.bezierCurveTo(0.128, -0.085, 0.092, -0.125, 0, -0.122);
  saddleShape.bezierCurveTo(-0.092, -0.125, -0.128, -0.085, -0.112, -0.035);
  saddleShape.bezierCurveTo(-0.042, 0.03, -0.036, 0.115, 0, 0.12);
  const saddleCushionGeo = new THREE.ExtrudeGeometry(saddleShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  saddleCushionGeo.rotateX(Math.PI * 0.5);
  saddleCushionGeo.translate(0, 0.888, -0.245);

  // Rear Ruby Reflector / Taillight on rear fender
  const rearReflectorGeo = new THREE.CylinderGeometry(0.018, 0.021, 0.016, 12);
  rearReflectorGeo.rotateX(Math.PI * 0.42);
  rearReflectorGeo.translate(0, 0.525, -0.892);

  // -------------------------------------------------------------------------
  // 3. 3D ROLLER CHAIN + REAR SPROCKET COG (Right side x = -0.048)
  // -------------------------------------------------------------------------
  const chainParts: THREE.BufferGeometry[] = [];
  const rearCog = new THREE.CylinderGeometry(0.039, 0.039, 0.008, 16);
  rearCog.rotateZ(Math.PI * 0.5);
  rearCog.translate(-0.048, BICYCLE_WHEEL_RADIUS, -0.56);
  chainParts.push(rearCog);

  chainParts.push(
    makeTubeFromPoints(
      [
        [-0.048, BICYCLE_BB_Y + 0.088, BICYCLE_BB_Z],
        [-0.048, BICYCLE_WHEEL_RADIUS + 0.037, -0.56],
        [-0.048, BICYCLE_WHEEL_RADIUS, -0.598],
        [-0.048, BICYCLE_WHEEL_RADIUS - 0.037, -0.56],
        [-0.048, BICYCLE_BB_Y - 0.088, BICYCLE_BB_Z],
        [-0.048, BICYCLE_BB_Y, BICYCLE_BB_Z + 0.09],
      ],
      0.0055,
      36,
      6,
      true
    )
  );
  const chainGeo = mergeParts(chainParts);

  // -------------------------------------------------------------------------
  // 4. ANIMATED CRANKSET & COUNTER-ROTATING PLATFORM PEDALS
  // -------------------------------------------------------------------------
  const crankParts: THREE.BufferGeometry[] = [];
  const spindle = new THREE.CylinderGeometry(0.011, 0.011, 0.128, 10);
  spindle.rotateZ(Math.PI * 0.5);
  crankParts.push(spindle);

  // Machined 5-spoke Starburst Chainring (r = 0.091 at x = -0.048)
  const chainringRim = new THREE.TorusGeometry(0.088, 0.006, 6, 24);
  chainringRim.rotateY(Math.PI * 0.5);
  chainringRim.translate(-0.048, 0, 0);
  crankParts.push(chainringRim);
  for (let sp = 0; sp < 5; sp++) {
    const ang = (sp / 5) * Math.PI * 2;
    crankParts.push(
      makeStraightStrut(
        [-0.048, 0, 0],
        [-0.048, Math.sin(ang) * 0.086, Math.cos(ang) * 0.086],
        0.007,
        0.005,
        6
      )
    );
  }

  // Right crank arm (-X, +Z) & Left crank arm (+X, -Z)
  crankParts.push(
    makeStraightStrut([-0.058, 0, -0.012], [-0.068, 0, BICYCLE_CRANK_RADIUS], 0.012, 0.009, 8),
    makeStraightStrut([0.058, 0, 0.012], [0.068, 0, -BICYCLE_CRANK_RADIUS], 0.012, 0.009, 8)
  );
  const crankChromeGeo = mergeParts(crankParts);

  // Platform Pedal centered at (0, 0, 0)
  const pSpin = new THREE.CylinderGeometry(0.006, 0.006, 0.058, 8);
  pSpin.rotateZ(Math.PI * 0.5);
  const pCage = new THREE.BoxGeometry(0.092, 0.022, 0.074);
  const pedalChromeGeo = mergeParts([pSpin, pCage]);

  const pRub1 = new THREE.BoxGeometry(0.084, 0.028, 0.024);
  pRub1.translate(0, 0, 0.02);
  const pRub2 = new THREE.BoxGeometry(0.084, 0.028, 0.024);
  pRub2.translate(0, 0, -0.02);
  const pedalRubberGeo = mergeParts([pRub1, pRub2]);

  const pRef1 = new THREE.BoxGeometry(0.056, 0.012, 0.005);
  pRef1.translate(0, 0, 0.039);
  const pRef2 = new THREE.BoxGeometry(0.056, 0.012, 0.005);
  pRef2.translate(0, 0, -0.039);
  const pedalReflectorGeo = mergeParts([pRef1, pRef2]);

  // -------------------------------------------------------------------------
  // 5. STEERABLE FRONT FORK, FENDER, GULLWING BARS, BRAKES, BELL & HEADLAMP
  //    (All local to frontSteerPivot at world z = BICYCLE_STEER_PIVOT_Z = +0.39)
  // -------------------------------------------------------------------------
  const wheelLocalZ = 0.56 - BICYCLE_STEER_PIVOT_Z; // +0.17 m forward fork rake!
  const forkPaintParts: THREE.BufferGeometry[] = [];
  const forkChromeParts: THREE.BufferGeometry[] = [];
  const forkRubberParts: THREE.BufferGeometry[] = [];

  // Sculpted fork crown
  const forkCrown = new THREE.BoxGeometry(0.118, 0.034, 0.044);
  forkCrown.translate(0, 0.552, 0.032);
  forkPaintParts.push(forkCrown);

  // Twin tapered curved fork blades with forward rake to front axle
  for (const sx of [-1, 1]) {
    forkPaintParts.push(
      makeTubeFromPoints(
        [
          [sx * 0.048, 0.552, 0.032],
          [sx * 0.054, 0.445, 0.085],
          [sx * 0.054, BICYCLE_WHEEL_RADIUS, wheelLocalZ],
        ],
        0.0125,
        14,
        8
      )
    );
  }

  // Curved Painted Front Fender + Chrome Stays
  const frontFender = new THREE.TorusGeometry(0.362, 0.024, 8, 22, Math.PI * 0.88);
  frontFender.rotateY(Math.PI * 0.5);
  frontFender.rotateX(Math.PI * 0.16);
  frontFender.scale(1.85, 1, 1);
  frontFender.translate(0, BICYCLE_WHEEL_RADIUS, wheelLocalZ);
  forkPaintParts.push(frontFender);

  for (const sx of [-1, 1]) {
    forkChromeParts.push(
      makeStraightStrut(
        [sx * 0.058, BICYCLE_WHEEL_RADIUS, wheelLocalZ],
        [sx * 0.038, 0.48, wheelLocalZ - 0.33],
        0.0035,
        0.0035,
        5
      ),
      makeStraightStrut(
        [sx * 0.058, BICYCLE_WHEEL_RADIUS, wheelLocalZ],
        [sx * 0.038, 0.62, wheelLocalZ - 0.22],
        0.0035,
        0.0035,
        5
      )
    );
  }

  // Chrome Quill Stem rising cleanly out of the head tube + forward gooseneck
  forkChromeParts.push(
    makeStraightStrut([0, 0.76, -0.038], [0, 0.905, -0.072], 0.0135, 0.0135, 10),
    makeStraightStrut([0, 0.902, -0.074], [0, 0.922, -0.025], 0.016, 0.015, 10)
  );

  // Swept-back 1980s Gullwing Beach Cruiser Handlebars (world grip at ±0.31, 0.98, +0.14)
  forkChromeParts.push(
    makeTubeFromPoints(
      [
        [-0.315, 0.98, -0.25],
        [-0.24, 0.992, -0.14],
        [-0.135, 0.955, -0.045],
        [0, 0.922, -0.025],
        [0.135, 0.955, -0.045],
        [0.24, 0.992, -0.14],
        [0.315, 0.98, -0.25],
      ],
      0.0115,
      28,
      8
    )
  );

  // Ribbed Ergonomic Rubber Grips + Alloy Brake Levers + Coiled Brake Cables
  for (const sx of [-1, 1]) {
    forkRubberParts.push(
      makeStraightStrut([sx * 0.248, 0.99, -0.152], [sx * 0.328, 0.978, -0.268], 0.0165, 0.0165, 10)
    );
    const endPlug = new THREE.SphereGeometry(0.0175, 8, 6);
    endPlug.translate(sx * 0.328, 0.978, -0.268);
    forkChromeParts.push(endPlug);

    // Brake lever bracket + curved alloy blade
    forkChromeParts.push(
      makeStraightStrut([sx * 0.235, 0.988, -0.135], [sx * 0.275, 0.962, -0.11], 0.0045, 0.003, 6)
    );
    // Swooping black brake cable housing down into head tube / front caliper
    forkRubberParts.push(
      makeTubeFromPoints(
        [
          [sx * 0.228, 0.982, -0.12],
          [sx * 0.11, 0.86, 0.04],
          [sx * 0.03, 0.69, 0.05],
          [0, 0.57, 0.035],
        ],
        0.0032,
        14,
        5
      )
    );
  }

  // Classic Chrome Dome Bicycle Bell ("Ring-Ring!" on right handlebar -X)
  const bellDome = new THREE.SphereGeometry(0.024, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  bellDome.translate(-0.185, 0.985, -0.085);
  forkChromeParts.push(bellDome);
  forkChromeParts.push(
    makeStraightStrut([-0.185, 0.97, -0.085], [-0.165, 0.975, -0.11], 0.003, 0.003, 5)
  );

  // Vintage Chrome Bullet Dynamo Headlamp on swan-neck bracket + fork dynamo
  forkChromeParts.push(
    makeTubeFromPoints(
      [
        [0, 0.565, 0.04],
        [0, 0.64, 0.095],
        [0, 0.685, 0.085],
      ],
      0.005,
      8,
      6
    )
  );
  const lampHousing = new THREE.CylinderGeometry(0.032, 0.022, 0.068, 14);
  lampHousing.rotateX(Math.PI * 0.5);
  lampHousing.translate(0, 0.705, 0.092);
  forkChromeParts.push(lampHousing);

  // Side bottle dynamo on left fork blade
  const dynamoBody = new THREE.CylinderGeometry(0.014, 0.016, 0.055, 10);
  dynamoBody.rotateZ(0.22);
  dynamoBody.translate(0.068, 0.48, 0.095);
  forkRubberParts.push(dynamoBody);

  const headlampLensGeo = new THREE.CircleGeometry(0.029, 14);
  headlampLensGeo.translate(0, 0.705, 0.127);

  // Woven Coastal Cruiser Front Basket + Leather Straps
  const basketOuter = new THREE.BoxGeometry(0.29, 0.19, 0.21);
  basketOuter.translate(0, 0.835, 0.095);
  const basketRim = new THREE.BoxGeometry(0.308, 0.022, 0.226);
  basketRim.translate(0, 0.928, 0.095);
  const basketWeaveGeo = mergeParts([basketOuter, basketRim]);

  const strapParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.085, 0.085]) {
    const strap = new THREE.TorusGeometry(0.024, 0.006, 6, 12);
    strap.rotateY(Math.PI * 0.5);
    strap.translate(sx, 0.922, -0.01);
    strapParts.push(strap);
  }
  const basketStrapGeo = mergeParts(strapParts);

  const forkPaintGeo = mergeParts(forkPaintParts);
  const forkChromeGeo = mergeParts(forkChromeParts);
  const forkRubberGeo = mergeParts(forkRubberParts);

  // -------------------------------------------------------------------------
  // 6. FOLDING CHROME KICKSTAND (Pivoted at +0.042, 0.285, -0.14)
  // -------------------------------------------------------------------------
  const kickstandChromeGeo = makeStraightStrut([0, 0, 0], [0.095, -0.275, -0.08], 0.006, 0.005, 7);
  const kickstandFootGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.032, 8);
  kickstandFootGeo.translate(0.098, -0.278, -0.082);

  // -------------------------------------------------------------------------
  // 7. HEAVY-DUTY 1980s U-LOCK (BÜGELSCHLOSS) + BRAIDED SECURITY CABLE
  //    (Clamps sideways from bicycle frame/front wheel around adjacent rack hoop at x_local ≈ -0.10)
  // -------------------------------------------------------------------------
  const uLockCableRubberGeo = mergeParts([
    // Thick vinyl-coated U-shackle clamping bicycle down-tube/wheel sideways around steel rack post
    makeTubeFromPoints(
      [
        [0.025, 0.455, 0.34],
        [-0.08, 0.465, 0.53],
        [-0.145, 0.455, 0.49],
        [-0.125, 0.445, 0.36],
        [0.025, 0.435, 0.31],
      ],
      0.0125,
      20,
      8
    ),
    // Secondary braided security cable looping through spoked front wheel & rack hoop
    makeTubeFromPoints(
      [
        [0.018, 0.44, 0.33],
        [0.048, 0.35, 0.52],
        [-0.04, 0.27, 0.62],
        [-0.13, 0.34, 0.5],
        [-0.02, 0.44, 0.33],
      ],
      0.008,
      22,
      7
    ),
  ]);

  // Bright yellow hardened crossbar cylinder body on bicycle down-tube (unmistakable lock indicator!)
  const crossbarBody = new THREE.CylinderGeometry(0.024, 0.024, 0.165, 12);
  crossbarBody.rotateX(0.35);
  crossbarBody.translate(0.028, 0.448, 0.325);
  const uLockBodyYellowGeo = mergeParts([crossbarBody]);

  // Chrome lock cylinder ends + keyhole cap
  const lockEndTop = new THREE.CylinderGeometry(0.025, 0.025, 0.022, 12);
  lockEndTop.rotateX(0.35);
  lockEndTop.translate(0.028, 0.528, 0.354);
  const lockEndBot = new THREE.CylinderGeometry(0.025, 0.025, 0.022, 12);
  lockEndBot.rotateX(0.35);
  lockEndBot.translate(0.028, 0.368, 0.296);
  const uLockShackleChromeGeo = mergeParts([lockEndTop, lockEndBot]);

  // Red security lock-ring collar on crossbar
  const lockRing = new THREE.CylinderGeometry(0.0265, 0.0265, 0.018, 12);
  lockRing.rotateX(0.35);
  lockRing.translate(0.028, 0.495, 0.342);
  const uLockAccentRedGeo = mergeParts([lockRing]);

  cachedGeos = {
    wheelChromeGeo,
    wheelTireGeo,
    wheelWhitewallGeo,
    wheelReflectorGeo,
    framePaintGeo,
    frameChromeGeo,
    frameAccentGeo,
    chainGeo,
    tankPlateGeo,
    saddleCushionGeo,
    rearReflectorGeo,
    crankChromeGeo,
    pedalRubberGeo,
    pedalChromeGeo,
    pedalReflectorGeo,
    forkPaintGeo,
    forkChromeGeo,
    forkRubberGeo,
    headlampLensGeo,
    basketWeaveGeo,
    basketStrapGeo,
    kickstandChromeGeo,
    kickstandFootGeo,
    uLockShackleChromeGeo,
    uLockBodyYellowGeo,
    uLockCableRubberGeo,
    uLockAccentRedGeo,
  };
  return cachedGeos;
}

function populateCruiserWheel(
  spinGroup: THREE.Group,
  geos: SharedBicycleGeometries,
  mats: SharedBicycleMaterials
): void {
  const tire = new THREE.Mesh(geos.wheelTireGeo, mats.tireMat);
  tire.castShadow = true;
  const whitewall = new THREE.Mesh(geos.wheelWhitewallGeo, mats.whitewallMat);
  const spokesAndHub = new THREE.Mesh(geos.wheelChromeGeo, mats.chromeMat);
  const reflectors = new THREE.Mesh(geos.wheelReflectorGeo, mats.amberReflectorMat);
  spinGroup.add(tire, whitewall, spokesAndHub, reflectors);
}

/**
 * Builds a high-detail 1980s Miami Beach Cruiser bicycle (rideable or static locked variant).
 * Uses merged per-material sub-assemblies (~19 meshes total) for crisp 90+ part detail
 * while staying strictly within Quest 3 VR draw-call and shadow budgets.
 */
export function buildBeachCruiser(
  style: BeachCruiserStyle,
  options: { withLock?: boolean } = {}
): BuiltCar {
  const geos = getSharedGeometries();
  const mats = getSharedMaterials();

  const root = new THREE.Group();
  root.name = `Bicycle-${style.name}`;

  const paintMat = new THREE.MeshStandardMaterial({
    color: style.frameColor,
    roughness: 0.2,
    metalness: 0.55,
    envMapIntensity: 1.45,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: style.accentColor,
    roughness: 0.32,
    metalness: 0.35,
  });

  const saddleMat = new THREE.MeshStandardMaterial({
    color: style.saddleColor ?? 0x8b4a24,
    map: getSaddleLeatherTexture(),
    roughness: 0.58,
    metalness: 0.04,
  });

  const tankDecalMat = new THREE.MeshStandardMaterial({
    map: getTankBadgeTexture(
      style.frameColor,
      style.accentColor,
      style.tankTitle ?? "PALM '86"
    ),
    roughness: 0.28,
    metalness: 0.22,
  });

  // Small dynamo headlamp & ruby rear reflector (bloom-safe until ridden)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe29a,
    emissiveIntensity: 0.65,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b4a,
    emissive: 0xff1e42,
    emissiveIntensity: 0.75,
    roughness: 0.22,
  });

  // 1. Main Cantilever Frame, Rear Fender, Rack, Saddle & Chain
  const framePaintMesh = new THREE.Mesh(geos.framePaintGeo, paintMat);
  framePaintMesh.castShadow = true;
  framePaintMesh.receiveShadow = true;

  const frameChromeMesh = new THREE.Mesh(geos.frameChromeGeo, mats.chromeMat);

  const frameAccentMesh = new THREE.Mesh(geos.frameAccentGeo, accentMat);
  const chainMesh = new THREE.Mesh(geos.chainGeo, mats.darkChainMat);
  const tankMesh = new THREE.Mesh(geos.tankPlateGeo, tankDecalMat);
  const saddleMesh = new THREE.Mesh(geos.saddleCushionGeo, saddleMat);
  const rearReflectorMesh = new THREE.Mesh(geos.rearReflectorGeo, taillightMat);

  root.add(
    framePaintMesh,
    frameChromeMesh,
    frameAccentMesh,
    chainMesh,
    tankMesh,
    saddleMesh,
    rearReflectorMesh
  );

  // 2. Rear Spoked Wheel
  const rearWheelPivot = new THREE.Group();
  rearWheelPivot.position.set(0, BICYCLE_WHEEL_RADIUS, -0.56);
  const rearSpinGroup = new THREE.Group();
  populateCruiserWheel(rearSpinGroup, geos, mats);
  rearWheelPivot.add(rearSpinGroup);
  root.add(rearWheelPivot);

  // 3. Steerable Front Fork + Gullwing Handlebars + Basket + Headlamp + Front Wheel
  const frontSteerPivot = new THREE.Group();
  frontSteerPivot.position.set(0, 0, BICYCLE_STEER_PIVOT_Z);

  const forkPaintMesh = new THREE.Mesh(geos.forkPaintGeo, paintMat);
  forkPaintMesh.castShadow = true;
  const forkChromeMesh = new THREE.Mesh(geos.forkChromeGeo, mats.chromeMat);
  const forkRubberMesh = new THREE.Mesh(geos.forkRubberGeo, mats.rubberMat);
  const headlampLensMesh = new THREE.Mesh(geos.headlampLensGeo, headlightMat);
  frontSteerPivot.add(forkPaintMesh, forkChromeMesh, forkRubberMesh, headlampLensMesh);

  if (style.hasBasket !== false) {
    const basketMesh = new THREE.Mesh(geos.basketWeaveGeo, mats.basketMat);
    const strapMesh = new THREE.Mesh(geos.basketStrapGeo, mats.leatherStrapMat);
    frontSteerPivot.add(basketMesh, strapMesh);
  }

  const frontSpinGroup = new THREE.Group();
  frontSpinGroup.position.set(0, BICYCLE_WHEEL_RADIUS, 0.56 - BICYCLE_STEER_PIVOT_Z);
  populateCruiserWheel(frontSpinGroup, geos, mats);
  frontSteerPivot.add(frontSpinGroup);
  root.add(frontSteerPivot);

  // 4. Animated Crankset + Counter-Rotating Platform Pedals
  const crankPivot = new THREE.Group();
  crankPivot.position.set(0, BICYCLE_BB_Y, BICYCLE_BB_Z);
  const crankMesh = new THREE.Mesh(geos.crankChromeGeo, mats.chromeMat);
  crankPivot.add(crankMesh);

  const pedalPivots: THREE.Object3D[] = [];
  const pedalCoords: Array<[number, number]> = [
    [-0.105, BICYCLE_CRANK_RADIUS],
    [0.105, -BICYCLE_CRANK_RADIUS],
  ];
  for (const [px, pz] of pedalCoords) {
    const pPivot = new THREE.Group();
    pPivot.position.set(px, 0, pz);
    pPivot.add(
      new THREE.Mesh(geos.pedalChromeGeo, mats.chromeMat),
      new THREE.Mesh(geos.pedalRubberGeo, mats.rubberMat),
      new THREE.Mesh(geos.pedalReflectorGeo, mats.amberReflectorMat)
    );
    crankPivot.add(pPivot);
    pedalPivots.push(pPivot);
  }
  root.add(crankPivot);

  // 5. Folding Chrome Kickstand (deployed while parked, folded up while riding)
  const kickstandPivot = new THREE.Group();
  kickstandPivot.position.set(0.042, 0.285, -0.14);
  kickstandPivot.add(
    new THREE.Mesh(geos.kickstandChromeGeo, mats.chromeMat),
    new THREE.Mesh(geos.kickstandFootGeo, mats.rubberMat)
  );
  if (options.withLock) {
    // Folded up neatly when standing upright inside a bike rack slot
    kickstandPivot.rotation.set(-1.18, 0, -0.35);
  }
  root.add(kickstandPivot);

  // 6. Optional Heavy-Duty U-Lock (Bügelschloss) + Braided Security Cable for locked rack bikes
  if (options.withLock) {
    const lockGroup = new THREE.Group();
    lockGroup.name = 'BicycleULock';
    lockGroup.add(
      new THREE.Mesh(geos.uLockCableRubberGeo, mats.rubberMat),
      new THREE.Mesh(geos.uLockBodyYellowGeo, mats.lockYellowMat),
      new THREE.Mesh(geos.uLockShackleChromeGeo, mats.chromeMat),
      new THREE.Mesh(geos.uLockAccentRedGeo, mats.lockRedMat)
    );
    root.add(lockGroup);
  }

  return {
    root,
    wheels: [frontSpinGroup, rearSpinGroup],
    frontWheelPivots: [frontSteerPivot],
    headlightMat,
    taillightMat,
    primaryPaintMat: paintMat,
    secondaryPaintMat: accentMat,
    crankPivot,
    pedalPivots,
    kickstandPivot,
  };
}
