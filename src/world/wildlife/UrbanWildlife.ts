import * as THREE from 'three';
import { wrapAngle } from '../../engine/mathUtils';
import type { ShopHooks, WorldInteractable } from '../../types';
import {
  BOARDWALK_HEIGHT,
  BOARDWALK_MAX_X,
  SIDEWALK_HEIGHT,
  createSeededRandom,
} from '../CityLayout';
import {
  clampValue as clamp,
  createCatRig,
  createDogRig,
  createIguanaRig,
  createPigeonRig,
  createRatRig,
  createRoachRig,
  lerpAngle,
  type CatRig,
  type DogRig,
  type IguanaRig,
  type PigeonRig,
  type RatRig,
  type RoachRig,
} from '../kit/AnimalFactory';

export interface UrbanWildlifeContext {
  scene: THREE.Scene;
  interactables: WorldInteractable[];
  shopHooks?: ShopHooks;
}

export interface UrbanWildlifeHandle {
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

interface RatAgent {
  rig: RatRig;
  homeX: number;
  homeZ: number;
  baseY: number;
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

interface RoachAgent {
  rig: RoachRig;
  homeX: number;
  homeZ: number;
  baseY: number;
  radius: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  speed: number;
  pauseTimer: number;
}

interface CatAgent {
  rig: CatRig;
  seated: boolean;
  baseY: number;
  x: number;
  z: number;
  yaw: number;
  patrolStartX: number;
  patrolStartZ: number;
  patrolEndX: number;
  patrolEndZ: number;
  patrolT: number;
  patrolDir: 1 | -1;
  phase: number;
}

interface PigeonAgent {
  rig: PigeonRig;
  homeX: number;
  homeZ: number;
  baseY: number;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  state: 'ground' | 'flying' | 'landing';
  stateTimer: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitHeight: number;
  orbitDir: 1 | -1;
  phase: number;
}

interface IguanaAgent {
  rig: IguanaRig;
  x: number;
  y: number;
  z: number;
  minZ: number;
  maxZ: number;
  yaw: number;
  fleeVelZ: number;
  fleeTimer: number;
  phase: number;
}

interface DogAgent {
  rig: DogRig;
  name: string;
  lyingDown: boolean;
  x: number;
  y: number;
  z: number;
  minZ: number;
  maxZ: number;
  dirZ: 1 | -1;
  yaw: number;
  pauseTimer: number;
  happyUntil: number;
  phase: number;
  interactPos: THREE.Vector3;
}

const ACTIVE_RADIUS_SQ = 46 * 46;
const SEAWALL_TOP_Y = BOARDWALK_HEIGHT + 0.68;
const SEAWALL_CENTER_X = BOARDWALK_MAX_X - 0.26;

/**
 * Builds Zone 1 (Skid Row / Alleys: Rats, Stray Cats, Cockroaches) and
 * Zone 2 (Ocean Drive / Storefront / Seawall: Pigeons, Green Iguanas, Stray Dogs).
 */
export function buildUrbanWildlife(ctx: UrbanWildlifeContext): UrbanWildlifeHandle {
  const root = new THREE.Group();
  root.name = 'UrbanWildlife';
  ctx.scene.add(root);

  const rand = createSeededRandom(198642);
  const rats: RatAgent[] = [];
  const roaches: RoachAgent[] = [];
  const cats: CatAgent[] = [];
  const pigeons: PigeonAgent[] = [];
  const iguanas: IguanaAgent[] = [];
  const dogs: DogAgent[] = [];

  // ==========================================================================
  // 1. SKID ROW TENTS & ALLEYS: RATS, COCKROACHES, STRAY CATS
  // ==========================================================================

  // 5 Rats scurrying between tents, trash barrels & alleys
  const ratZones: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; count: number }> = [
    // Skid Row encampment sidewalk (between tents & curb)
    { minX: 100.8, maxX: 105.2, minZ: 65.5, maxZ: 79.5, count: 2 },
    { minX: 100.8, maxX: 105.2, minZ: 81.0, maxZ: 96.5, count: 2 },
    // Alley between 24/7 Kiosk & Miami Star / Skid Row
    { minX: 88.0, maxX: 99.0, minZ: 60.8, maxZ: 63.6, count: 1 },
  ];
  const ratColors = [0x4b4642, 0x3b3531, 0x5c554e, 0x453d37];
  for (const zone of ratZones) {
    for (let i = 0; i < zone.count; i++) {
      const x = zone.minX + rand() * (zone.maxX - zone.minX);
      const z = zone.minZ + rand() * (zone.maxZ - zone.minZ);
      const rig = createRatRig(ratColors[rats.length % ratColors.length]);
      rig.root.position.set(x, SIDEWALK_HEIGHT, z);
      root.add(rig.root);
      rats.push({
        rig,
        homeX: x,
        homeZ: z,
        baseY: SIDEWALK_HEIGHT,
        minX: zone.minX,
        maxX: zone.maxX,
        minZ: zone.minZ,
        maxZ: zone.maxZ,
        x,
        z,
        targetX: zone.minX + rand() * (zone.maxX - zone.minX),
        targetZ: zone.minZ + rand() * (zone.maxZ - zone.minZ),
        yaw: rand() * Math.PI * 2,
        speed: 0.95 + rand() * 0.55,
        pauseTimer: rand() * 1.4,
        fleeTimer: 0,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  // 8 Subtle Cockroaches / Beetles near Skid Row trash & alley walls
  const roachPockets: Array<[number, number, number]> = [
    [101.2, 68.5, 2],
    [101.0, 82.8, 2],
    [101.3, 94.2, 2],
    [97.2, 62.2, 2],
  ];
  for (const [px, pz, count] of roachPockets) {
    for (let i = 0; i < count; i++) {
      const rx = px + (rand() - 0.5) * 1.6;
      const rz = pz + (rand() - 0.5) * 1.6;
      const rig = createRoachRig();
      rig.root.position.set(rx, SIDEWALK_HEIGHT, rz);
      root.add(rig.root);
      roaches.push({
        rig,
        homeX: px,
        homeZ: pz,
        baseY: SIDEWALK_HEIGHT,
        radius: 1.5,
        x: rx,
        z: rz,
        targetX: rx,
        targetZ: rz,
        yaw: rand() * Math.PI * 2,
        speed: 0.65 + rand() * 0.45,
        pauseTimer: rand() * 1.2,
      });
    }
  }

  // 2 Stray Cats (prowling alley + seated near NY Pet Shop window)
  const catSpecs: Array<{
    x: number;
    y: number;
    z: number;
    endX: number;
    endZ: number;
    yaw: number;
    coat: number;
    accent: number;
    seated: boolean;
  }> = [
    // Prowling black-and-white tuxedo cat in the alley between 24/7 & Skid Row
    { x: 91.5, y: SIDEWALK_HEIGHT, z: 62.5, endX: 98.4, endZ: 62.5, yaw: Math.PI * 0.5, coat: 0x1e2024, accent: 0xebeef2, seated: false },
    // Seated orange tabby gazing toward the NY Pet Shop storefront window on Sunset Blvd
    { x: 76.2, y: SIDEWALK_HEIGHT, z: 14.3, endX: 76.2, endZ: 14.3, yaw: 0.08, coat: 0xc9732b, accent: 0xf0d8b8, seated: true },
  ];
  for (let i = 0; i < catSpecs.length; i++) {
    const s = catSpecs[i];
    const rig = createCatRig(s.coat, s.accent, s.seated);
    rig.root.position.set(s.x, s.y, s.z);
    rig.root.rotation.y = s.yaw;
    root.add(rig.root);
    cats.push({
      rig,
      seated: s.seated,
      baseY: s.y,
      x: s.x,
      z: s.z,
      yaw: s.yaw,
      patrolStartX: s.x,
      patrolStartZ: s.z,
      patrolEndX: s.endX,
      patrolEndZ: s.endZ,
      patrolT: 0,
      patrolDir: 1,
      phase: i * 1.7,
    });
  }

  // ==========================================================================
  // 2. OCEAN DRIVE, STOREFRONT & SEAWALL: PIGEONS, GREEN IGUANAS, STRAY DOGS
  // ==========================================================================

  // 12 Pigeons in 3 flocks (Bazooka Imbiss, 24/7 Kiosk, HEDERA Hotel sidewalk)
  const pigeonFlocks: Array<{ cx: number; cz: number; spreadX: number; spreadZ: number; count: number }> = [
    { cx: 103.6, cz: 23.0, spreadX: 1.5, spreadZ: 3.4, count: 4 },  // Bazooka crumbs
    { cx: 103.8, cz: 48.0, spreadX: 1.4, spreadZ: 3.5, count: 4 },  // 24/7 Kiosk
    { cx: 103.2, cz: -23.0, spreadX: 1.5, spreadZ: 3.2, count: 4 }, // HEDERA terrace sidewalk
  ];
  for (const flock of pigeonFlocks) {
    for (let i = 0; i < flock.count; i++) {
      const px = flock.cx + (rand() - 0.5) * 2 * flock.spreadX;
      const pz = flock.cz + (rand() - 0.5) * 2 * flock.spreadZ;
      const rig = createPigeonRig(pigeons.length);
      rig.root.position.set(px, SIDEWALK_HEIGHT, pz);
      root.add(rig.root);
      pigeons.push({
        rig,
        homeX: flock.cx,
        homeZ: flock.cz,
        baseY: SIDEWALK_HEIGHT,
        x: px,
        y: SIDEWALK_HEIGHT,
        z: pz,
        targetX: px,
        targetZ: pz,
        yaw: rand() * Math.PI * 2,
        state: 'ground',
        stateTimer: 1.0 + rand() * 2.5,
        orbitAngle: rand() * Math.PI * 2,
        orbitRadius: 4.5 + rand() * 3.5,
        orbitHeight: 4.8 + rand() * 3.2,
        orbitDir: rand() > 0.5 ? 1 : -1,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  // 5 Miami Green Iguanas basking on solid Seawall segments (between openings at -84, -42, 0, 42, 84)
  const iguanaSpecs: Array<{ z: number; minZ: number; maxZ: number; scale: number }> = [
    { z: -64, minZ: -77, maxZ: -49, scale: 1.05 },
    { z: -22, minZ: -35, maxZ: -8, scale: 0.98 },
    { z: 18, minZ: 8, maxZ: 35, scale: 1.02 },
    { z: 31, minZ: 8, maxZ: 35, scale: 0.9 },
    { z: 62, minZ: 49, maxZ: 77, scale: 1.08 },
  ];
  for (let i = 0; i < iguanaSpecs.length; i++) {
    const s = iguanaSpecs[i];
    const rig = createIguanaRig(s.scale);
    const yaw = i % 2 === 0 ? 0.12 : Math.PI - 0.12;
    rig.root.position.set(SEAWALL_CENTER_X, SEAWALL_TOP_Y, s.z);
    rig.root.rotation.y = yaw;
    root.add(rig.root);
    iguanas.push({
      rig,
      x: SEAWALL_CENTER_X,
      y: SEAWALL_TOP_Y,
      z: s.z,
      minZ: s.minZ,
      maxZ: s.maxZ,
      yaw,
      fleeVelZ: 0,
      fleeTimer: 0,
      phase: i * 1.35,
    });
  }

  // 1 Friendly Stray Dog (strolling along Ocean Drive)
  const dogSpecs: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    minZ: number;
    maxZ: number;
    coatHex: number;
    collarHex: number;
    lyingDown: boolean;
  }> = [
    {
      id: 'wildlife-dog-bello',
      name: 'Bello',
      x: 104.3,
      z: 38.0,
      minZ: 31.0,
      maxZ: 55.0,
      coatHex: 0xc29355,
      collarHex: 0xdc2626,
      lyingDown: false,
    },
  ];
  for (let i = 0; i < dogSpecs.length; i++) {
    const s = dogSpecs[i];
    const rig = createDogRig(s.coatHex, s.collarHex, s.lyingDown);
    const startYaw = s.lyingDown ? Math.PI * 0.55 : 0;
    rig.root.position.set(s.x, SIDEWALK_HEIGHT, s.z);
    rig.root.rotation.y = startYaw;
    root.add(rig.root);

    const agent: DogAgent = {
      rig,
      name: s.name,
      lyingDown: s.lyingDown,
      x: s.x,
      y: SIDEWALK_HEIGHT,
      z: s.z,
      minZ: s.minZ,
      maxZ: s.maxZ,
      dirZ: 1,
      yaw: startYaw,
      pauseTimer: 0,
      happyUntil: 0,
      phase: i * 2.1,
      interactPos: new THREE.Vector3(s.x, SIDEWALK_HEIGHT + 0.55, s.z),
    };
    dogs.push(agent);

    ctx.interactables.push({
      id: s.id,
      label: `[F] Streuner ${s.name} streicheln`,
      position: agent.interactPos,
      radius: 2.3,
      onInteract: () => {
        agent.happyUntil = performance.now() * 0.001 + 5.0;
        ctx.shopHooks?.onJobNotice?.(`🐕 ${s.name} wedelt fröhlich mit dem Schwanz!`);
      },
    });
  }

  // ==========================================================================
  // PER-FRAME UPDATE HELPERS (zero hot-loop allocations, proximity-gated)
  // ==========================================================================

  function updateRats(elapsed: number, dt: number, px: number, pz: number): void {
    for (let i = 0; i < rats.length; i++) {
      const r = rats[i];
      const dxP = r.x - px;
      const dzP = r.z - pz;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > ACTIVE_RADIUS_SQ) continue;

      if (distSqP < 20.25 && r.fleeTimer <= 0) {
        // Player within 4.5 m: bolt away inside rat's corridor
        r.fleeTimer = 1.6 + (i % 3) * 0.35;
        r.pauseTimer = 0;
        const inv = 1 / Math.max(0.1, Math.sqrt(distSqP));
        r.targetX = clamp(r.x + dxP * inv * 3.8, r.minX, r.maxX);
        r.targetZ = clamp(r.z + dzP * inv * 4.8, r.minZ, r.maxZ);
      }

      if (r.fleeTimer > 0) {
        r.fleeTimer -= dt;
      }

      if (r.pauseTimer > 0) {
        r.pauseTimer -= dt;
        r.rig.body.position.y = Math.sin(elapsed * 8 + r.phase) * 0.003;
        r.rig.tail.rotation.y = Math.sin(elapsed * 5 + r.phase) * 0.14;
        continue;
      }

      const tx = r.targetX - r.x;
      const tz = r.targetZ - r.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.16) {
        r.pauseTimer = r.fleeTimer > 0 ? 0.15 : 0.6 + ((i * 7 + elapsed) % 1.8);
        r.targetX = r.minX + rand() * (r.maxX - r.minX);
        r.targetZ = r.minZ + rand() * (r.maxZ - r.minZ);
        continue;
      }

      const curSpeed = r.fleeTimer > 0 ? r.speed * 2.5 : r.speed;
      const step = Math.min(dist, curSpeed * dt);
      r.x += (tx / dist) * step;
      r.z += (tz / dist) * step;

      const targetYaw = Math.atan2(tx, tz);
      r.yaw = lerpAngle(r.yaw, targetYaw, Math.min(1, dt * 14));
      r.rig.root.position.set(r.x, r.baseY, r.z);
      r.rig.root.rotation.y = r.yaw;

      const stride = elapsed * (r.fleeTimer > 0 ? 34 : 18) + r.phase;
      r.rig.body.position.y = Math.abs(Math.sin(stride)) * 0.012;
      r.rig.tail.rotation.y = Math.sin(stride * 0.7) * 0.34;
      for (let l = 0; l < r.rig.legs.length; l++) {
        r.rig.legs[l].rotation.x = Math.sin(stride + l * Math.PI * 0.5) * 0.7;
      }
    }
  }

  function updateRoaches(dt: number, px: number, pz: number): void {
    for (let i = 0; i < roaches.length; i++) {
      const c = roaches[i];
      const dxP = c.x - px;
      const dzP = c.z - pz;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > 484) continue; // Only animate within 22m

      if (distSqP < 7.84) {
        // Scatter away quickly when player steps close
        const inv = 1 / Math.max(0.1, Math.sqrt(distSqP));
        c.targetX = clamp(c.x + dxP * inv * 1.4, c.homeX - c.radius, c.homeX + c.radius);
        c.targetZ = clamp(c.z + dzP * inv * 1.4, c.homeZ - c.radius, c.homeZ + c.radius);
        c.pauseTimer = 0;
      }

      if (c.pauseTimer > 0) {
        c.pauseTimer -= dt;
        continue;
      }

      const tx = c.targetX - c.x;
      const tz = c.targetZ - c.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.08) {
        c.pauseTimer = 0.25 + rand() * 0.9;
        c.targetX = c.homeX + (rand() - 0.5) * 2 * c.radius;
        c.targetZ = c.homeZ + (rand() - 0.5) * 2 * c.radius;
        continue;
      }

      const step = Math.min(dist, c.speed * (distSqP < 7.84 ? 2.4 : 1.0) * dt);
      c.x += (tx / dist) * step;
      c.z += (tz / dist) * step;
      c.yaw = Math.atan2(tx, tz);
      c.rig.root.position.set(c.x, c.baseY, c.z);
      c.rig.root.rotation.y = c.yaw;
    }
  }

  function updateCats(elapsed: number, dt: number, px: number, pz: number): void {
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i];
      const dxP = px - c.x;
      const dzP = pz - c.z;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > ACTIVE_RADIUS_SQ) continue;

      // Lazy tail sway
      c.rig.tail.rotation.z = Math.sin(elapsed * 2.1 + c.phase) * 0.26;

      if (!c.seated) {
        // Slow prowling patrol when player isn't directly blocking
        if (distSqP > 4.0) {
          c.patrolT += c.patrolDir * dt * 0.14;
          if (c.patrolT >= 1) {
            c.patrolT = 1;
            c.patrolDir = -1;
          } else if (c.patrolT <= 0) {
            c.patrolT = 0;
            c.patrolDir = 1;
          }
          const nx = c.patrolStartX + (c.patrolEndX - c.patrolStartX) * c.patrolT;
          const nz = c.patrolStartZ + (c.patrolEndZ - c.patrolStartZ) * c.patrolT;
          const moveDx = nx - c.x;
          const moveDz = nz - c.z;
          if (moveDx * moveDx + moveDz * moveDz > 1e-7) {
            c.yaw = lerpAngle(c.yaw, Math.atan2(moveDx, moveDz), Math.min(1, dt * 6));
          }
          c.x = nx;
          c.z = nz;
          c.rig.root.position.set(c.x, c.baseY, c.z);
          c.rig.root.rotation.y = c.yaw;

          const walk = elapsed * 7.5 + c.phase;
          for (let l = 0; l < c.rig.legs.length; l++) {
            c.rig.legs[l].rotation.x = Math.sin(walk + l * Math.PI * 0.5) * 0.42;
          }
        } else {
          for (let l = 0; l < c.rig.legs.length; l++) {
            c.rig.legs[l].rotation.x *= 0.85;
          }
        }
      }

      // Watch player curiously when within 10 m
      if (distSqP < 100) {
        const worldAngle = Math.atan2(dxP, dzP);
        const rel = wrapAngle(worldAngle - c.yaw);
        c.rig.head.rotation.y = lerpAngle(c.rig.head.rotation.y, clamp(rel, -0.95, 0.95), Math.min(1, dt * 5));
      } else {
        c.rig.head.rotation.y = Math.sin(elapsed * 0.65 + c.phase) * 0.35;
      }
    }
  }

  function updatePigeons(elapsed: number, dt: number, px: number, pz: number): void {
    for (let i = 0; i < pigeons.length; i++) {
      const p = pigeons[i];
      const dxP = p.x - px;
      const dzP = p.z - pz;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > ACTIVE_RADIUS_SQ && p.state === 'ground') continue;

      if (p.state === 'ground') {
        // Startle into flight if player walks within 3.8 m
        if (distSqP < 14.44) {
          p.state = 'flying';
          p.stateTimer = 5.5 + rand() * 3.5;
          p.orbitAngle = Math.atan2(p.z - p.homeZ, p.x - p.homeX);
          continue;
        }

        // Folded wings on ground
        p.rig.leftWing.rotation.z = 1.25;
        p.rig.rightWing.rotation.z = -1.25;

        p.stateTimer -= dt;
        const tx = p.targetX - p.x;
        const tz = p.targetZ - p.z;
        const dist = Math.hypot(tx, tz);
        if (dist > 0.08) {
          const step = Math.min(dist, 0.45 * dt);
          p.x += (tx / dist) * step;
          p.z += (tz / dist) * step;
          p.yaw = lerpAngle(p.yaw, Math.atan2(tx, tz), Math.min(1, dt * 8));
          p.rig.head.rotation.x = Math.sin(elapsed * 11 + p.phase) * 0.25;
        } else {
          // Pecking crumbs
          const peck = Math.sin(elapsed * 5.2 + p.phase);
          p.rig.head.rotation.x = peck > 0.35 ? (peck - 0.35) * 1.15 : 0;
          if (p.stateTimer <= 0) {
            p.stateTimer = 1.6 + rand() * 2.4;
            p.targetX = p.homeX + (rand() - 0.5) * 3.0;
            p.targetZ = p.homeZ + (rand() - 0.5) * 6.0;
          }
        }
        p.rig.root.position.set(p.x, p.baseY, p.z);
        p.rig.root.rotation.set(0, p.yaw, 0);
      } else if (p.state === 'flying') {
        p.stateTimer -= dt;
        p.orbitAngle += p.orbitDir * dt * 1.35;
        const goalX = p.homeX + Math.cos(p.orbitAngle) * p.orbitRadius;
        const goalZ = p.homeZ + Math.sin(p.orbitAngle) * p.orbitRadius;
        const goalY = p.baseY + p.orbitHeight + Math.sin(elapsed * 2.2 + p.phase) * 0.4;

        const vx = goalX - p.x;
        const vy = goalY - p.y;
        const vz = goalZ - p.z;
        p.x += vx * Math.min(1, dt * 2.6);
        p.y += vy * Math.min(1, dt * 2.4);
        p.z += vz * Math.min(1, dt * 2.6);
        p.yaw = lerpAngle(p.yaw, Math.atan2(vx, vz), Math.min(1, dt * 8));

        const flap = Math.sin(elapsed * 22 + p.phase) * 0.72;
        p.rig.leftWing.rotation.z = flap;
        p.rig.rightWing.rotation.z = -flap;
        p.rig.head.rotation.x = 0;

        p.rig.root.position.set(p.x, p.y, p.z);
        p.rig.root.rotation.set(0, p.yaw, p.orbitDir * -0.22);

        if (p.stateTimer <= 0 && distSqP > 30) {
          p.state = 'landing';
          p.targetX = p.homeX + (rand() - 0.5) * 2.6;
          p.targetZ = p.homeZ + (rand() - 0.5) * 5.2;
        }
      } else {
        // Gliding smoothly back down to sidewalk
        const vx = p.targetX - p.x;
        const vz = p.targetZ - p.z;
        const vy = p.baseY - p.y;
        p.x += vx * Math.min(1, dt * 2.2);
        p.z += vz * Math.min(1, dt * 2.2);
        p.y += vy * Math.min(1, dt * 2.4);
        p.yaw = lerpAngle(p.yaw, Math.atan2(vx, vz), Math.min(1, dt * 8));

        const flap = Math.sin(elapsed * 16 + p.phase) * 0.45;
        p.rig.leftWing.rotation.z = flap;
        p.rig.rightWing.rotation.z = -flap;

        p.rig.root.position.set(p.x, p.y, p.z);
        p.rig.root.rotation.set(0, p.yaw, 0);

        if (Math.abs(p.y - p.baseY) < 0.05) {
          p.y = p.baseY;
          p.state = 'ground';
          p.stateTimer = 2.0 + rand() * 2.5;
        }
      }
    }
  }

  function updateIguanas(elapsed: number, dt: number, px: number, pz: number): void {
    for (let i = 0; i < iguanas.length; i++) {
      const ig = iguanas[i];
      const dxP = ig.x - px;
      const dzP = ig.z - pz;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > ACTIVE_RADIUS_SQ) continue;

      if (distSqP < 17.64 && ig.fleeTimer <= 0) {
        // Bolt along the seawall away from player
        const dir = dzP >= 0 ? 1 : -1;
        // If already near that end of the solid seawall segment, dart the other way
        const canGoDir = dir > 0 ? ig.z < ig.maxZ - 2.0 : ig.z > ig.minZ + 2.0;
        ig.fleeVelZ = (canGoDir ? dir : -dir) * 3.4;
        ig.fleeTimer = 1.45;
      }

      if (ig.fleeTimer > 0) {
        ig.fleeTimer -= dt;
        const nextZ = clamp(ig.z + ig.fleeVelZ * dt, ig.minZ, ig.maxZ);
        if (Math.abs(nextZ - ig.z) < 0.001) {
          ig.fleeTimer = 0;
        } else {
          ig.z = nextZ;
          const targetYaw = ig.fleeVelZ > 0 ? 0 : Math.PI;
          ig.yaw = lerpAngle(ig.yaw, targetYaw, Math.min(1, dt * 14));
          const scuttle = elapsed * 24 + ig.phase;
          ig.rig.tail.rotation.y = Math.sin(scuttle) * 0.42;
          for (let l = 0; l < ig.rig.legs.length; l++) {
            ig.rig.legs[l].rotation.x = Math.sin(scuttle + l * Math.PI * 0.5) * 0.65;
          }
        }
      } else {
        // Basking still with occasional Florida iguana head-bob
        const bobCycle = Math.sin(elapsed * 0.8 + ig.phase);
        ig.rig.head.rotation.x = bobCycle > 0.72 ? Math.sin(elapsed * 14) * 0.22 : 0;
        ig.rig.tail.rotation.y = Math.sin(elapsed * 0.9 + ig.phase) * 0.06;
        for (let l = 0; l < ig.rig.legs.length; l++) {
          ig.rig.legs[l].rotation.x *= 0.88;
        }
      }

      ig.rig.root.position.set(ig.x, ig.y, ig.z);
      ig.rig.root.rotation.y = ig.yaw;
    }
  }

  function updateDogs(elapsed: number, dt: number, px: number, pz: number): void {
    const nowSec = performance.now() * 0.001;
    for (let i = 0; i < dogs.length; i++) {
      const d = dogs[i];
      const dxP = px - d.x;
      const dzP = pz - d.z;
      const distSqP = dxP * dxP + dzP * dzP;
      if (distSqP > ACTIVE_RADIUS_SQ) continue;

      const isHappy = nowSec < d.happyUntil;
      const tailFreq = isHappy ? 15.0 : distSqP < 16 ? 7.5 : 3.2;
      const tailAmp = isHappy ? 0.55 : distSqP < 16 ? 0.35 : 0.16;
      d.rig.tail.rotation.z = Math.sin(elapsed * tailFreq + d.phase) * tailAmp;

      if (!d.lyingDown) {
        if (isHappy || distSqP < 6.25) {
          // Stop & happily face player when petted or close
          const toPlayerYaw = Math.atan2(dxP, dzP);
          d.yaw = lerpAngle(d.yaw, toPlayerYaw, Math.min(1, dt * 5));
          for (let l = 0; l < d.rig.legs.length; l++) {
            d.rig.legs[l].rotation.x *= 0.85;
          }
        } else if (d.pauseTimer > 0) {
          d.pauseTimer -= dt;
          d.rig.head.rotation.x = 0.28 + Math.sin(elapsed * 4 + d.phase) * 0.08;
          for (let l = 0; l < d.rig.legs.length; l++) {
            d.rig.legs[l].rotation.x *= 0.85;
          }
        } else {
          d.rig.head.rotation.x = 0;
          d.z += d.dirZ * 0.88 * dt;
          if (d.z >= d.maxZ) {
            d.z = d.maxZ;
            d.dirZ = -1;
            d.pauseTimer = 2.4;
          } else if (d.z <= d.minZ) {
            d.z = d.minZ;
            d.dirZ = 1;
            d.pauseTimer = 2.4;
          }
          const walkYaw = d.dirZ > 0 ? 0 : Math.PI;
          d.yaw = lerpAngle(d.yaw, walkYaw, Math.min(1, dt * 6));
          const stride = elapsed * 7.2 + d.phase;
          for (let l = 0; l < d.rig.legs.length; l++) {
            d.rig.legs[l].rotation.x = Math.sin(stride + l * Math.PI * 0.5) * 0.45;
          }
        }
        d.interactPos.set(d.x, d.y + 0.55, d.z);
      } else {
        // Lounging dog looks up gently toward nearby player
        if (distSqP < 36) {
          const rel = clamp(Math.atan2(dxP, dzP) - d.yaw, -0.8, 0.8);
          d.rig.head.rotation.y = lerpAngle(d.rig.head.rotation.y, rel, Math.min(1, dt * 4));
          d.rig.head.rotation.x = isHappy ? -0.18 + Math.sin(elapsed * 6) * 0.08 : -0.08;
        } else {
          d.rig.head.rotation.y = Math.sin(elapsed * 0.5 + d.phase) * 0.2;
          d.rig.head.rotation.x = 0.08;
        }
      }

      d.rig.root.position.set(d.x, d.y, d.z);
      d.rig.root.rotation.y = d.yaw;
    }
  }

  return {
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      const clampedDt = Math.min(dt, 0.05);
      const px = playerPos.x;
      const pz = playerPos.z;
      updateRats(elapsed, clampedDt, px, pz);
      updateRoaches(clampedDt, px, pz);
      updateCats(elapsed, clampedDt, px, pz);
      updatePigeons(elapsed, clampedDt, px, pz);
      updateIguanas(elapsed, clampedDt, px, pz);
      updateDogs(elapsed, clampedDt, px, pz);
    },
  };
}
