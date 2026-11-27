import * as THREE from 'three';

export type NavalHullStyle = 'yacht' | 'sailboat' | 'cargo';

export interface LoftedHullOptions {
  /** Total hull length along local Z (stern at -length/2, bow at +length/2) */
  length: number;
  /** Maximum midship beam (width along local X) */
  beam: number;
  /** Lowest keel Y in local coordinates */
  keelY: number;
  /** Midship gunwale/deck sheer height in local coordinates */
  sheerY: number;
  /** Extra sheer height lift at the bow tip */
  bowSheerLift: number;
  /** Extra sheer height lift at the stern transom */
  sternSheerLift: number;
  /** Transom width as fraction of full beam (0.55 .. 0.88) */
  transomWidthRatio: number;
  /** Cross-sectional hull form */
  style: NavalHullStyle;
  /** Adds an authentic merchant-ship bulbous forefoot below waterline */
  bulbousBow?: boolean;
  /** Whether to close the top deck with triangles (set false if placing a custom recessed teak deck) */
  closeDeck?: boolean;
  /** Optional recessed deck drop relative to sheerY when closeDeck is true */
  deckRecessY?: number;
  /** Optional vertical clip bounds (slices a seamless horizontal band from the full lofted hull) */
  yMin?: number;
  yMax?: number;
  /** Optional outward X offset in meters (useful for flush waterline boot-stripes without Z-fighting) */
  sideOffset?: number;
}

function createHullEvaluator(opts: LoftedHullOptions) {
  const halfL = opts.length * 0.5;
  const halfB = opts.beam * 0.5;
  const sideOffset = opts.sideOffset ?? 0;

  return (s: number, u: number, out: { x: number; y: number; z: number }): void => {
    const a = Math.abs(u);
    const sign = u < 0 ? -1 : u > 0 ? 1 : 0;

    // 1. Half-beam waterline envelope along hull length
    let wFactor: number;
    const bowStart = opts.style === 'cargo' ? 0.72 : 0.52;
    if (s < 0.28) {
      const tStern = s / 0.28;
      const smooth = tStern * tStern * (3 - 2 * tStern);
      wFactor = opts.transomWidthRatio + (1.0 - opts.transomWidthRatio) * smooth;
    } else if (s <= bowStart) {
      wFactor = 1.0;
    } else {
      const tBow = Math.max(0, Math.min(1, (s - bowStart) / (1.0 - bowStart)));
      const sharp = opts.style === 'cargo' ? 1.55 : opts.style === 'sailboat' ? 1.28 : 1.42;
      wFactor = Math.max(0.008, 1.0 - Math.pow(tBow, sharp));
    }
    const stationHalfW = halfB * wFactor;

    // 2. Sheerline height (graceful naval sheer curve)
    const bowCurve = Math.pow(Math.max(0, s), 2.3) * opts.bowSheerLift;
    const sternCurve = Math.pow(Math.max(0, 1.0 - s), 2.6) * opts.sternSheerLift;
    const topY = opts.sheerY + bowCurve + sternCurve;

    // 3. Keel & raked stem bottom profile
    let botY = opts.keelY;
    if (s < 0.14) {
      // Stern counter / skeg rise toward transom
      const ts = Math.max(0, 1.0 - s / 0.14);
      botY += ts * ts * (opts.sheelLiftOverride ?? (opts.sheerY - opts.keelY) * 0.34);
    } else if (s > 0.78 && !opts.bulbousBow) {
      const tb = Math.max(0, (s - 0.78) / 0.22);
      botY += Math.pow(tb, 1.85) * (topY - opts.keelY) * 0.68;
    } else if (s > 0.88 && opts.bulbousBow) {
      const tb = Math.max(0, (s - 0.88) / 0.12);
      botY += Math.pow(tb, 2.2) * (opts.sheerY - opts.keelY) * 0.22;
    }

    // 4. Longitudinal Z with raked stem overhang near the bow
    let z = -halfL + s * opts.length;
    if (s > 0.78) {
      const rakeT = (s - 0.78) / 0.22;
      const stemRake =
        opts.style === 'cargo'
          ? opts.length * 0.035
          : opts.style === 'sailboat'
            ? opts.length * 0.045
            : opts.length * 0.065;
      z += rakeT * a * stemRake;
    }

    // 5. Cross-section rib geometry (keel a=0 -> chine/bilge -> flared sheer a=1)
    let x = 0;
    let y = botY;

    if (opts.style === 'yacht') {
      // Deep-V planing hull with hard chine & flared bow topsides
      const chineA = 0.52;
      const deadriseFrac = 0.26 + 0.22 * Math.max(0, (s - 0.45) / 0.55);
      const chineY = botY + (topY - botY) * deadriseFrac;
      const chineW = stationHalfW * (0.86 - 0.16 * Math.max(0, (s - 0.5) / 0.5));

      if (a <= chineA) {
        const tc = a / chineA;
        x = sign * chineW * tc;
        y = botY + (chineY - botY) * Math.pow(tc, 0.92);
      } else {
        const tt = (a - chineA) / (1.0 - chineA);
        // Concave bow flare near forward third
        const flarePow = s > 0.55 ? 1.45 : 0.85;
        x = sign * (chineW + (stationHalfW - chineW) * Math.pow(tt, flarePow));
        y = chineY + (topY - chineY) * tt;
      }
    } else if (opts.style === 'sailboat') {
      // Rounded U/wineglass displacement sailboat hull
      x = sign * stationHalfW * Math.sin(a * Math.PI * 0.5);
      y = botY + (topY - botY) * Math.pow(a, 1.55);
    } else {
      // Merchant Cargo Ship: true flat-bottom box-bilge with vertical midship sides,
      // smoothly morphing into a flared V-bow + underwater bulbous forefoot
      const bowMorph = Math.max(0, (s - 0.64) / 0.36);
      const sternMorph = Math.max(0, (0.18 - s) / 0.18);

      // Box-bilge profile (a=0..0.24 flat bottom, 0.24..0.44 rounded bilge turn, 0.44..1.0 vertical side)
      let boxXFrac: number;
      let boxYFrac: number;
      if (a <= 0.24) {
        boxXFrac = (a / 0.24) * 0.82;
        boxYFrac = 0;
      } else if (a <= 0.44) {
        const phi = ((a - 0.24) / 0.2) * (Math.PI * 0.5);
        boxXFrac = 0.82 + 0.18 * Math.sin(phi);
        boxYFrac = 0.14 * (1.0 - Math.cos(phi));
      } else {
        const ts = (a - 0.44) / 0.56;
        boxXFrac = 1.0;
        boxYFrac = 0.14 + 0.86 * ts;
      }

      // Flared V-bow cross-section
      const vXFrac = Math.pow(a, 0.9) * (1.0 + Math.pow(a, 2.2) * 0.22);
      const vYFrac = a;

      const morph = Math.min(1, bowMorph + sternMorph * 0.32);
      const xFrac = boxXFrac * (1 - morph) + vXFrac * morph;
      const yFrac = boxYFrac * (1 - morph) + vYFrac * morph;

      x = sign * (stationHalfW * xFrac);
      y = botY + (topY - botY) * yFrac;

      // Underwater teardrop Bulbous Bow (Bugwulst)
      if (opts.bulbousBow && s > 0.84 && a < 0.48) {
        const sb = (s - 0.84) / 0.16;
        const ab = 1.0 - a / 0.48;
        const bulbProfile = Math.sin(Math.min(1, sb) * Math.PI * 0.88) * ab;
        x += sign * halfB * 0.16 * bulbProfile;
        z += opts.length * 0.036 * Math.pow(sb, 1.4) * ab;
        y -= 0.25 * bulbProfile;
      }
    }

    if (sideOffset !== 0 && sign !== 0) {
      x += sign * sideOffset;
    }

    out.x = x;
    out.y = y;
    out.z = z;
  };
}

function solveRibAForY(
  evalHullPoint: (s: number, u: number, out: { x: number; y: number; z: number }) => void,
  s: number,
  targetY: number,
  scratch: { x: number; y: number; z: number }
): number {
  evalHullPoint(s, 0, scratch);
  if (targetY <= scratch.y) return 0;
  evalHullPoint(s, 1, scratch);
  if (targetY >= scratch.y) return 1;

  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 14; iter++) {
    const mid = (lo + hi) * 0.5;
    evalHullPoint(s, mid, scratch);
    if (scratch.y < targetY) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) * 0.5;
}

/**
 * Generates a smooth, continuously lofted 3D marine hull BufferGeometry with:
 * - Curved waterlines, flared bow topsides, V-deadrise / wineglass / box-bilge cross-sections
 * - Raked stem profile & optional merchant bulbous bow
 * - Watertight transom stern cap and optional recessed deck cap
 * - Optional yMin/yMax horizontal slicing for seamless two-tone hulls & curved waterline stripes
 */
export function createLoftedHullGeometry(opts: LoftedHullOptions): THREE.BufferGeometry {
  const nStations = 30;
  const halfRibs = 10; // 10 segments per side
  const hasLowerClip = opts.yMin !== undefined;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalHullPoint = createHullEvaluator(opts);
  const pt = { x: 0, y: 0, z: 0 };

  if (!hasLowerClip) {
    // Full bottom-to-top (or keel-to-yMax) continuous hull skin
    const nRibVerts = halfRibs * 2 + 1;
    for (let i = 0; i <= nStations; i++) {
      const s = i / nStations;
      const aMax = opts.yMax !== undefined ? solveRibAForY(evalHullPoint, s, opts.yMax, pt) : 1.0;
      for (let j = 0; j < nRibVerts; j++) {
        const u = ((j - halfRibs) / halfRibs) * aMax; // -aMax .. +aMax
        evalHullPoint(s, u, pt);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(s * 4.0, (j / (nRibVerts - 1)));
      }
    }

    for (let i = 0; i < nStations; i++) {
      for (let j = 0; j < nRibVerts - 1; j++) {
        const a = i * nRibVerts + j;
        const b = (i + 1) * nRibVerts + j;
        const c = (i + 1) * nRibVerts + (j + 1);
        const d = i * nRibVerts + (j + 1);
        // Outward-facing winding (port -X, bottom -Y, starboard +X)
        indices.push(a, d, c);
        indices.push(a, c, b);
      }
    }

    // Watertight Stern Transom Cap (s = 0, facing -Z)
    const transomStartIdx = positions.length / 3;
    const sternAMax = opts.yMax !== undefined ? solveRibAForY(evalHullPoint, 0, opts.yMax, pt) : 1.0;
    evalHullPoint(0, -sternAMax, pt);
    const sternTopY = pt.y;
    const sternZ = pt.z;
    positions.push(0, sternTopY, sternZ);
    uvs.push(0.5, 1.0);

    for (let j = 0; j < nRibVerts; j++) {
      const u = ((j - halfRibs) / halfRibs) * sternAMax;
      evalHullPoint(0, u, pt);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push((j / (nRibVerts - 1)), (pt.y - opts.keelY) / Math.max(0.1, sternTopY - opts.keelY));
    }
    for (let j = 0; j < nRibVerts - 1; j++) {
      const v0 = transomStartIdx;
      const v1 = transomStartIdx + 1 + j;
      const v2 = transomStartIdx + 1 + j + 1;
      indices.push(v0, v2, v1);
    }
  } else {
    // Upper/mid horizontal hull band (two separate port & starboard side strips, no interior bottom sheet)
    const sideVerts = halfRibs + 1;
    const yMin = opts.yMin!;

    // Port strip: u goes from -aMax down to -aMin (matches outward winding of full hull)
    const portBase = positions.length / 3;
    for (let i = 0; i <= nStations; i++) {
      const s = i / nStations;
      const aMin = solveRibAForY(evalHullPoint, s, yMin, pt);
      const aMax = opts.yMax !== undefined ? solveRibAForY(evalHullPoint, s, opts.yMax, pt) : 1.0;
      for (let j = 0; j < sideVerts; j++) {
        const t = j / halfRibs; // 0 (top) -> 1 (bottom)
        const a = aMax + (aMin - aMax) * t;
        evalHullPoint(s, -a, pt);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(s * 4.0, 1 - t);
      }
    }
    for (let i = 0; i < nStations; i++) {
      for (let j = 0; j < sideVerts - 1; j++) {
        const a = portBase + i * sideVerts + j;
        const b = portBase + (i + 1) * sideVerts + j;
        const c = portBase + (i + 1) * sideVerts + (j + 1);
        const d = portBase + i * sideVerts + (j + 1);
        indices.push(a, d, c);
        indices.push(a, c, b);
      }
    }

    // Starboard strip: u goes from +aMin up to +aMax
    const stbdBase = positions.length / 3;
    for (let i = 0; i <= nStations; i++) {
      const s = i / nStations;
      const aMin = solveRibAForY(evalHullPoint, s, yMin, pt);
      const aMax = opts.yMax !== undefined ? solveRibAForY(evalHullPoint, s, opts.yMax, pt) : 1.0;
      for (let j = 0; j < sideVerts; j++) {
        const t = j / halfRibs; // 0 (bottom) -> 1 (top)
        const a = aMin + (aMax - aMin) * t;
        evalHullPoint(s, a, pt);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(s * 4.0, t);
      }
    }
    for (let i = 0; i < nStations; i++) {
      for (let j = 0; j < sideVerts - 1; j++) {
        const a = stbdBase + i * sideVerts + j;
        const b = stbdBase + (i + 1) * sideVerts + j;
        const c = stbdBase + (i + 1) * sideVerts + (j + 1);
        const d = stbdBase + i * sideVerts + (j + 1);
        indices.push(a, d, c);
        indices.push(a, c, b);
      }
    }

    // Stern Transom Band Cap (s = 0, facing -Z)
    const sternAMin = solveRibAForY(evalHullPoint, 0, yMin, pt);
    const sternAMax = opts.yMax !== undefined ? solveRibAForY(evalHullPoint, 0, opts.yMax, pt) : 1.0;
    const transomStartIdx = positions.length / 3;
    const transomZOff = opts.sideOffset ? -opts.sideOffset : 0;
    evalHullPoint(0, -sternAMax, pt);
    const sternTopY = pt.y;
    const sternZ = pt.z + transomZOff;
    positions.push(0, sternTopY, sternZ);
    uvs.push(0.5, 1.0);

    // Perimeter: port top -> port bottom -> stbd bottom -> stbd top
    const perimCount = sideVerts * 2;
    for (let j = 0; j < sideVerts; j++) {
      const a = sternAMax + (sternAMin - sternAMax) * (j / halfRibs);
      evalHullPoint(0, -a, pt);
      positions.push(pt.x, pt.y, pt.z + transomZOff);
      uvs.push(0, 1 - j / halfRibs);
    }
    for (let j = 0; j < sideVerts; j++) {
      const a = sternAMin + (sternAMax - sternAMin) * (j / halfRibs);
      evalHullPoint(0, a, pt);
      positions.push(pt.x, pt.y, pt.z + transomZOff);
      uvs.push(1, j / halfRibs);
    }
    for (let j = 0; j < perimCount - 1; j++) {
      const v0 = transomStartIdx;
      const v1 = transomStartIdx + 1 + j;
      const v2 = transomStartIdx + 1 + j + 1;
      indices.push(v0, v2, v1);
    }
  }

  // Optional Recessed Top Deck Cap (separate UV space for clean wood/steel plank tiling!)
  if (opts.closeDeck) {
    const deckStartIdx = positions.length / 3;
    const recess = opts.deckRecessY ?? 0.06;
    for (let i = 0; i <= nStations; i++) {
      const s = i / nStations;
      evalHullPoint(s, -1, pt);
      const portX = pt.x * 0.985;
      const portZ = pt.z;
      const deckY = pt.y - recess;
      evalHullPoint(s, 1, pt);
      const stbdX = pt.x * 0.985;
      const stbdZ = pt.z;

      positions.push(portX, deckY, portZ);
      uvs.push(s * (opts.length / 4.0), 0);
      positions.push(stbdX, deckY, stbdZ);
      uvs.push(s * (opts.length / 4.0), 1);
    }
    for (let i = 0; i < nStations; i++) {
      const p0 = deckStartIdx + i * 2;
      const s0 = p0 + 1;
      const p1 = deckStartIdx + (i + 1) * 2;
      const s1 = p1 + 1;
      indices.push(p0, p1, s1);
      indices.push(p0, s1, s0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a standalone lofted deck surface matching the exact sheerline of createLoftedHullGeometry,
 * so the deck can use its own steel/teak material with zero bow overhang and zero stern/bow gaps.
 */
export function createLoftedDeckGeometry(opts: LoftedHullOptions): THREE.BufferGeometry {
  const nStations = 30;
  const evalHullPoint = createHullEvaluator(opts);
  const pt = { x: 0, y: 0, z: 0 };
  const recess = opts.deckRecessY ?? 0.06;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= nStations; i++) {
    const s = i / nStations;
    evalHullPoint(s, -1, pt);
    const portX = pt.x * 0.992;
    const portZ = pt.z;
    const deckY = pt.y - recess;
    evalHullPoint(s, 1, pt);
    const stbdX = pt.x * 0.992;
    const stbdZ = pt.z;

    positions.push(portX, deckY, portZ);
    uvs.push(s * (opts.length / 4.0), 0);
    positions.push(stbdX, deckY, stbdZ);
    uvs.push(s * (opts.length / 4.0), 1);
  }
  for (let i = 0; i < nStations; i++) {
    const p0 = i * 2;
    const s0 = p0 + 1;
    const p1 = (i + 1) * 2;
    const s1 = p1 + 1;
    indices.push(p0, p1, s1);
    indices.push(p0, s1, s0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

declare module './NavalHullGeometry' {
  interface LoftedHullOptions {
    sheelLiftOverride?: number;
  }
}
