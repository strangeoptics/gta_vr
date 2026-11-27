import * as THREE from 'three';
import {
  LIFEGUARD_X,
  LIFEGUARD_Z,
  PIER_DECK_Y,
  PIER_END_X,
  PIER_HALF_WIDTH,
  PIER_PLATFORM_HALF_WIDTH,
  PIER_PLATFORM_LENGTH,
  PIER_Z,
  WATERLINE_X,
  WATER_Y,
  createSeededRandom,
  getBeachSandHeight,
} from '../CityLayout';
import {
  clampValue as clamp,
  createCrabRig,
  createDolphinRig,
  createPelicanRig,
  createSeaTurtleRig,
  createSharkFinRig,
  lerpAngle,
  type CrabRig,
  type DolphinRig,
  type PelicanRig,
  type SeaTurtleRig,
  type SharkFinRig,
} from '../kit/AnimalFactory';

export interface CoastalWildlifeContext {
  scene: THREE.Scene;
}

export interface CoastalWildlifeHandle {
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

interface CrabAgent {
  rig: CrabRig;
  homeX: number;
  homeZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  speed: number;
  pauseTimer: number;
  fleeTimer: number;
  phase: number;
}

interface PelicanAgent {
  rig: PelicanRig;
  x: number;
  z: number;
  baseYaw: number;
  phase: number;
}

interface TurtleAgent {
  rig: SeaTurtleRig;
  x: number;
  z: number;
  startX: number;
  endX: number;
  phase: number;
}

interface SharkAgent {
  rig: SharkFinRig;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  angularSpeed: number;
  dir: 1 | -1;
  phase: number;
}

interface DolphinAgent {
  rig: DolphinRig;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  cyclePeriod: number;
  leapDuration: number;
  leapHeight: number;
  travelSpeed: number;
  phase: number;
}

const PIER_RAIL_TOP_Y = PIER_DECK_Y + 0.97;
const PIER_NORTH_RAIL_Z = PIER_Z - (PIER_HALF_WIDTH - 0.08);
const PIER_SOUTH_RAIL_Z = PIER_Z + (PIER_HALF_WIDTH - 0.08);

/**
 * Builds Zone 3 (Palm Beach & Dunes: Sand Crabs, Perched Pelicans, Sea Turtle) and
 * Zone 4 (Ocean & Palm Pier: Circling Shark Fins, Leaping Dolphins — no fish schools).
 */
export function buildCoastalWildlife(ctx: CoastalWildlifeContext): CoastalWildlifeHandle {
  const root = new THREE.Group();
  root.name = 'CoastalWildlife';
  ctx.scene.add(root);

  const rand = createSeededRandom(198677);
  const crabs: CrabAgent[] = [];
  const pelicans: PelicanAgent[] = [];
  const sharks: SharkAgent[] = [];
  const dolphins: DolphinAgent[] = [];

  // ==========================================================================
  // 3. PALM BEACH & DUNES: SAND CRABS, PERCHED PELICANS, SEA TURTLE
  // ==========================================================================

  // 6 Beach Crabs (4 near the wet waterline, 2 near the dune grass)
  const crabZones: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; count: number }> = [
    { minX: WATERLINE_X - 15, maxX: WATERLINE_X - 3, minZ: -28, maxZ: 12, count: 2 },
    { minX: WATERLINE_X - 15, maxX: WATERLINE_X - 3, minZ: 44, maxZ: 74, count: 2 },
    { minX: 147, maxX: 156, minZ: -18, maxZ: 18, count: 2 },
  ];
  const crabColors = [0xc94a29, 0xd46233, 0xb83c24, 0xde7a42];
  for (const zone of crabZones) {
    for (let i = 0; i < zone.count; i++) {
      const cx = zone.minX + rand() * (zone.maxX - zone.minX);
      const cz = zone.minZ + rand() * (zone.maxZ - zone.minZ);
      const rig = createCrabRig(crabColors[crabs.length % crabColors.length]);
      rig.root.position.set(cx, getBeachSandHeight(cx, cz), cz);
      root.add(rig.root);
      crabs.push({
        rig,
        homeX: cx,
        homeZ: cz,
        minX: zone.minX,
        maxX: zone.maxX,
        minZ: zone.minZ,
        maxZ: zone.maxZ,
        x: cx,
        z: cz,
        targetX: cx,
        targetZ: cz,
        yaw: rand() * Math.PI * 2,
        speed: 0.72 + rand() * 0.35,
        pauseTimer: rand() * 1.4,
        fleeTimer: 0,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  // 5 Perched Pelicans (4 on Palm Pier & platform railings + 1 on Lifeguard Tower 19 railing)
  const lifeguardDeckY = getBeachSandHeight(LIFEGUARD_X, LIFEGUARD_Z) + 1.5;
  const lifeguardRailTopY = lifeguardDeckY + 1.0;
  const platNorthRailZ = PIER_Z - (PIER_PLATFORM_HALF_WIDTH - 0.08);
  const platSouthRailZ = PIER_Z + (PIER_PLATFORM_HALF_WIDTH - 0.08);
  const platMidX = PIER_END_X - PIER_PLATFORM_LENGTH * 0.5;
  const pelicanSpots: Array<{ x: number; y: number; z: number; yaw: number }> = [
    { x: 204.0, y: PIER_RAIL_TOP_Y, z: PIER_NORTH_RAIL_Z, yaw: Math.PI * 0.15 },
    { x: 226.0, y: PIER_RAIL_TOP_Y, z: PIER_SOUTH_RAIL_Z, yaw: Math.PI * 0.85 },
    { x: platMidX, y: PIER_RAIL_TOP_Y, z: platNorthRailZ, yaw: Math.PI * 0.35 },
    { x: PIER_END_X - 0.08, y: PIER_RAIL_TOP_Y, z: platSouthRailZ - 1.6, yaw: Math.PI * 0.5 },
    { x: LIFEGUARD_X + 1.82, y: lifeguardRailTopY, z: LIFEGUARD_Z - 1.92, yaw: Math.PI * 0.42 },
  ];
  for (let i = 0; i < pelicanSpots.length; i++) {
    const s = pelicanSpots[i];
    const rig = createPelicanRig();
    rig.root.position.set(s.x, s.y, s.z);
    rig.root.rotation.y = s.yaw;
    root.add(rig.root);
    pelicans.push({
      rig,
      x: s.x,
      z: s.z,
      baseYaw: s.yaw,
      phase: i * 1.9,
    });
  }

  // 1 Sea Turtle crawling slowly toward the ocean on the quiet South Beach
  const turtleRig = createSeaTurtleRig();
  const turtle: TurtleAgent = {
    rig: turtleRig,
    x: WATERLINE_X - 18.0,
    z: 78.0,
    startX: WATERLINE_X - 21.0,
    endX: WATERLINE_X - 3.0,
    phase: 0.4,
  };
  turtleRig.root.position.set(turtle.x, getBeachSandHeight(turtle.x, turtle.z), turtle.z);
  turtleRig.root.rotation.y = Math.PI * 0.5; // Facing +X (toward ocean)
  root.add(turtleRig.root);

  // ==========================================================================
  // 4. OCEAN & PALM PIER: SHARK FINS & LEAPING DOLPHINS
  // ==========================================================================

  // 3 Circling Shark Fins around the Palm Pier & offshore surf
  const sharkSpecs: Array<{
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    dir: 1 | -1;
    scale: number;
    phase: number;
  }> = [
    { cx: 256, cz: 14, rx: 14, rz: 10, speed: 0.24, dir: 1, scale: 1.08, phase: 0.2 },
    { cx: 266, cz: 56, rx: 16, rz: 12, speed: 0.2, dir: -1, scale: 0.96, phase: 2.3 },
    { cx: 244, cz: -24, rx: 12, rz: 14, speed: 0.22, dir: 1, scale: 1.0, phase: 4.1 },
  ];
  for (const s of sharkSpecs) {
    const rig = createSharkFinRig(s.scale);
    rig.root.position.set(s.cx, WATER_Y, s.cz);
    root.add(rig.root);
    sharks.push({
      rig,
      centerX: s.cx,
      centerZ: s.cz,
      radiusX: s.rx,
      radiusZ: s.rz,
      angularSpeed: s.speed,
      dir: s.dir,
      phase: s.phase,
    });
  }

  // 3 Leaping Dolphins in a distant coastal pod (visible from Boardwalk, Beach & Pier)
  const dolphinSpecs: Array<{
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    period: number;
    leapDur: number;
    height: number;
    speed: number;
    scale: number;
    phase: number;
  }> = [
    { cx: 288, cz: 12, rx: 18, rz: 44, period: 6.2, leapDur: 2.1, height: 2.35, speed: 0.13, scale: 1.08, phase: 0.0 },
    { cx: 294, cz: 16, rx: 18, rz: 44, period: 6.2, leapDur: 2.1, height: 2.15, speed: 0.13, scale: 0.98, phase: 0.65 },
    { cx: 284, cz: -26, rx: 16, rz: 36, period: 7.4, leapDur: 2.2, height: 2.45, speed: 0.11, scale: 1.04, phase: 3.1 },
  ];
  for (const d of dolphinSpecs) {
    const rig = createDolphinRig(d.scale);
    rig.root.position.set(d.cx, WATER_Y - 1.5, d.cz);
    root.add(rig.root);
    dolphins.push({
      rig,
      centerX: d.cx,
      centerZ: d.cz,
      radiusX: d.rx,
      radiusZ: d.rz,
      cyclePeriod: d.period,
      leapDuration: d.leapDur,
      leapHeight: d.height,
      travelSpeed: d.speed,
      phase: d.phase,
    });
  }

  // ==========================================================================
  // PER-FRAME UPDATE HELPERS (zero hot-loop allocations, proximity-gated)
  // ==========================================================================

  function updateCrabs(elapsed: number, dt: number, px: number, pz: number): void {
    for (let i = 0; i < crabs.length; i++) {
      const c = crabs[i];
      const dxP = c.x - px;
      const dzP = c.z - pz;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > 2500) continue; // 50m gate

      if (distSqP < 20.25 && c.fleeTimer <= 0) {
        // Player within 4.5 m: scuttle rapidly toward the ocean (+X)
        c.fleeTimer = 1.65;
        c.pauseTimer = 0;
        c.targetX = clamp(c.x + 4.2, c.minX, c.maxX);
        c.targetZ = clamp(c.z + (dzP >= 0 ? 1.5 : -1.5), c.minZ, c.maxZ);
      }

      if (c.fleeTimer > 0) c.fleeTimer -= dt;

      if (c.pauseTimer > 0) {
        c.pauseTimer -= dt;
        const pinch = Math.sin(elapsed * 3.5 + c.phase) * 0.22;
        c.rig.leftClaw.rotation.y = pinch;
        c.rig.rightClaw.rotation.y = -pinch;
        continue;
      }

      const tx = c.targetX - c.x;
      const tz = c.targetZ - c.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.15) {
        c.pauseTimer = c.fleeTimer > 0 ? 0.2 : 0.8 + rand() * 1.8;
        c.targetX = c.minX + rand() * (c.maxX - c.minX);
        c.targetZ = c.minZ + rand() * (c.maxZ - c.minZ);
        continue;
      }

      const curSpeed = c.fleeTimer > 0 ? c.speed * 2.5 : c.speed;
      const step = Math.min(dist, curSpeed * dt);
      c.x += (tx / dist) * step;
      c.z += (tz / dist) * step;

      // Crabs walk sideways: orient body perpendicular to movement direction
      const moveAngle = Math.atan2(tx, tz);
      c.yaw = lerpAngle(c.yaw, moveAngle + Math.PI * 0.5, Math.min(1, dt * 10));
      c.rig.root.position.set(c.x, getBeachSandHeight(c.x, c.z), c.z);
      c.rig.root.rotation.y = c.yaw;

      const scuttle = elapsed * (c.fleeTimer > 0 ? 32 : 18) + c.phase;
      for (let l = 0; l < c.rig.legs.length; l++) {
        c.rig.legs[l].rotation.y = Math.sin(scuttle + l * 1.1) * 0.5;
      }
      c.rig.leftClaw.rotation.x = Math.sin(scuttle * 0.5) * 0.18;
      c.rig.rightClaw.rotation.x = -Math.sin(scuttle * 0.5) * 0.18;
    }
  }

  function updatePelicans(elapsed: number, px: number, pz: number): void {
    for (let i = 0; i < pelicans.length; i++) {
      const p = pelicans[i];
      const dxP = px - p.x;
      const dzP = pz - p.z;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > 4900) continue; // 70m gate

      // Curious head scanning + occasional wing stretch
      p.rig.head.rotation.y = Math.sin(elapsed * 0.75 + p.phase) * 0.45;
      p.rig.head.rotation.x = Math.sin(elapsed * 1.3 + p.phase) * 0.12;

      const stretchWave = Math.sin(elapsed * 0.35 + p.phase * 1.4);
      const wingLift = stretchWave > 0.86 ? (stretchWave - 0.86) * 5.2 : 0;
      p.rig.leftWing.rotation.z = wingLift;
      p.rig.rightWing.rotation.z = -wingLift;
    }
  }

  function updateTurtle(elapsed: number, dt: number, px: number, pz: number): void {
    const dxP = turtle.x - px;
    const dzP = turtle.z - pz;
    if (dxP * dxP + dzP * dzP > 4900) return;

    turtle.x += 0.14 * dt;
    if (turtle.x > turtle.endX) {
      turtle.x = turtle.startX;
    }
    const yNow = getBeachSandHeight(turtle.x, turtle.z);
    const yAhead = getBeachSandHeight(turtle.x + 0.4, turtle.z);
    const slopePitch = Math.atan2(yNow - yAhead, 0.4);

    turtle.rig.root.position.set(turtle.x, yNow, turtle.z);
    turtle.rig.root.rotation.set(slopePitch, Math.PI * 0.5, 0);

    // Slow alternating sea-turtle crawl strokes
    const stroke = elapsed * 2.2 + turtle.phase;
    const frontSwing = Math.sin(stroke) * 0.42;
    const rearSwing = Math.cos(stroke) * 0.3;
    turtle.rig.frontLeftFlipper.rotation.y = frontSwing;
    turtle.rig.frontRightFlipper.rotation.y = -frontSwing;
    turtle.rig.rearLeftFlipper.rotation.y = rearSwing;
    turtle.rig.rearRightFlipper.rotation.y = -rearSwing;
    turtle.rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.16;
  }

  function updateSharks(elapsed: number): void {
    for (let i = 0; i < sharks.length; i++) {
      const s = sharks[i];
      const ang = elapsed * s.angularSpeed * s.dir + s.phase;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const x = s.centerX + cosA * s.radiusX;
      const z = s.centerZ + sinA * s.radiusZ;

      // Tangent direction along ellipse
      const vx = -sinA * s.radiusX * s.dir;
      const vz = cosA * s.radiusZ * s.dir;
      const yaw = Math.atan2(vx, vz);

      const waveY = WATER_Y + Math.sin(elapsed * 1.7 + s.phase) * 0.08;
      s.rig.root.position.set(x, waveY, z);
      s.rig.root.rotation.y = yaw;
      // Subtle predator roll & side-to-side tail sway
      s.rig.body.rotation.z = s.dir * -0.09 + Math.sin(elapsed * 2.6 + s.phase) * 0.05;
      s.rig.wake.scale.set(0.62 + Math.sin(elapsed * 3.1 + s.phase) * 0.08, 2.2, 1);
    }
  }

  function updateDolphins(elapsed: number): void {
    for (let i = 0; i < dolphins.length; i++) {
      const d = dolphins[i];
      const ang = elapsed * d.travelSpeed + d.phase;
      const x = d.centerX + Math.cos(ang) * d.radiusX;
      const z = d.centerZ + Math.sin(ang) * d.radiusZ;
      const vx = -Math.sin(ang) * d.radiusX * d.travelSpeed;
      const vz = Math.cos(ang) * d.radiusZ * d.travelSpeed;
      const yaw = Math.atan2(vx, vz);

      // Periodic graceful leap out of the water
      const cycleT = (elapsed + d.phase * 1.4) % d.cyclePeriod;
      if (cycleT < d.leapDuration) {
        const u = cycleT / d.leapDuration; // 0 .. 1
        const arcY = Math.sin(u * Math.PI) * d.leapHeight - 0.55;
        const pitch = -Math.cos(u * Math.PI) * 0.78;
        d.rig.root.visible = true;
        d.rig.root.position.set(x, WATER_Y + arcY, z);
        d.rig.root.rotation.set(pitch, yaw, 0);
        d.rig.tail.rotation.x = Math.sin(elapsed * 10 + d.phase) * 0.28;
      } else {
        d.rig.root.visible = false;
      }
    }
  }

  return {
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      const clampedDt = Math.min(dt, 0.05);
      const px = playerPos.x;
      const pz = playerPos.z;
      updateCrabs(elapsed, clampedDt, px, pz);
      updatePelicans(elapsed, px, pz);
      updateTurtle(elapsed, clampedDt, px, pz);
      // Ocean wildlife only animates when player is on the east half of the map (visible from city/boardwalk/beach)
      if (px > 60) {
        updateSharks(elapsed);
        updateDolphins(elapsed);
      }
    },
  };
}
