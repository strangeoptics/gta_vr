import * as THREE from 'three';
import type { RagdollNpc } from '../../types';
import { createRagdollNpc } from '../../engine/RagdollSystem';
import { createSeededRandom } from '../CityLayout';
import { buildCharacterRig, type CharacterRig } from '../kit/CharacterFactory';
import {
  CLUB_CENTER_Z,
  CLUB_FLOOR_Y,
  CLUB_MAX_X,
  CLUB_MEZZ_Y,
  CLUB_MIN_X,
  CLUB_MIN_Z,
  CLUB_MAX_Z,
  CLUB_SIDEWALK_Y,
  CLUB_STAGE_Y,
  CLUB_VIP_BOUNCER_X,
  CLUB_VIP_BOUNCER_Z,
} from './NightclubLayout';

type ClubNpcRole =
  | 'queue'
  | 'bouncer'
  | 'vipBouncer'
  | 'dj'
  | 'bartender'
  | 'cloakroom'
  | 'waiter'
  | 'tech'
  | 'manager'
  | 'dancer'
  | 'balcony'
  | 'vip';

interface ClubNpc {
  role: ClubNpcRole;
  isExterior: boolean;
  rig: CharacterRig;
  ragdoll?: RagdollNpc;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeYaw: number;
  x: number;
  y: number;
  z: number;
  phase: number;
  style: number;
  panicking: boolean;
  crouching: boolean;
}

export interface NightclubNpcsHandle {
  update(
    elapsed: number,
    dt: number,
    playerPos: THREE.Vector3,
    insideClub: boolean,
    bpm?: number,
    hypeBoost?: number,
    interiorVisible?: boolean
  ): void;
  triggerPanic(threatPos: THREE.Vector3, alertSecurity: boolean): void;
  isPanicActive(): boolean;
}

export function buildNightclubNpcs(
  exteriorGroup: THREE.Group,
  interiorGroup: THREE.Group,
  ragdollNpcs: RagdollNpc[] | undefined,
  onBouncerAttack: (damage: number, dirX: number, dirZ: number) => void
): NightclubNpcsHandle {
  const rand = createSeededRandom(198699);
  const npcs: ClubNpc[] = [];
  let panicTimer = 0;
  let securityHostileTimer = 0;
  let bouncerAttackCooldown = 0;

  const skinPalette = [0xf2c8a8, 0xdca583, 0xc68860, 0x996240, 0x6b422a];
  const hairPalette = [0x171416, 0x3b2619, 0x9c7238, 0xd6b060, 0x7c2d12, 0x261a2e];
  const clubShirtPalette = [0xff3e9d, 0x2cf6ff, 0x9d4edd, 0xfacc15, 0xf8fafc, 0x1e293b, 0xf43f5e, 0x34d399];
  const pantsPalette = [0x14161f, 0x222638, 0x332740, 0xe2e8f0, 0x1e293b];

  const spawnNpc = (
    parent: THREE.Group,
    role: ClubNpcRole,
    x: number,
    y: number,
    z: number,
    yaw: number,
    opts?: {
      shirtHex?: number;
      pantsHex?: number;
      glasses?: boolean;
      heavy?: boolean;
      registerRagdoll?: boolean;
    }
  ): void => {
    const isFemale = role !== 'bouncer' && role !== 'vipBouncer' && rand() > 0.48;
    const rig = buildCharacterRig({
      shirtHex: opts?.shirtHex ?? clubShirtPalette[Math.floor(rand() * clubShirtPalette.length)],
      pantsHex: opts?.pantsHex ?? pantsPalette[Math.floor(rand() * pantsPalette.length)],
      skinHex: skinPalette[Math.floor(rand() * skinPalette.length)],
      hairHex: hairPalette[Math.floor(rand() * hairPalette.length)],
      hasGlasses: opts?.glasses ?? rand() > 0.72,
      bodyBuild: opts?.heavy ? 'heavy' : isFemale ? 'slim' : 'average',
      bodyType: isFemale ? 'female' : 'male',
      hairStyle: isFemale ? (rand() > 0.5 ? 'long' : 'ponytail') : rand() > 0.5 ? 'short' : 'wavy',
    });
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    parent.add(rig.root);

    let ragdoll: RagdollNpc | undefined;
    if (opts?.registerRagdoll && ragdollNpcs) {
      ragdoll = createRagdollNpc(rig);
      ragdollNpcs.push(ragdoll);
    }

    npcs.push({
      role,
      isExterior: parent === exteriorGroup,
      rig,
      ragdoll,
      homeX: x,
      homeY: y,
      homeZ: z,
      homeYaw: yaw,
      x,
      y,
      z,
      phase: rand() * Math.PI * 2,
      style: Math.floor(rand() * 3),
      panicking: false,
      crouching: rand() > 0.45,
    });
  };

  // 1. Exterior Queue (8 NPCs waiting along the red carpet & velvet ropes)
  const queueSpots: Array<[number, number, number]> = [
    [95.4, 174.2, -Math.PI * 0.5],
    [95.6, 175.8, -Math.PI * 0.5],
    [97.1, 174.4, -Math.PI * 0.45],
    [97.3, 175.9, -Math.PI * 0.55],
    [98.9, 174.3, -Math.PI * 0.5],
    [99.2, 175.7, -Math.PI * 0.5],
    [100.8, 174.5, -Math.PI * 0.48],
    [101.2, 175.8, -Math.PI * 0.52],
  ];
  for (const [qx, qz, qyaw] of queueSpots) {
    spawnNpc(exteriorGroup, 'queue', qx, CLUB_SIDEWALK_Y, qz, qyaw, { registerRagdoll: true });
  }

  // 2. Entrance Bouncers (2x Exterior flanking the double doors + 1x Interior Floor Security)
  spawnNpc(exteriorGroup, 'bouncer', CLUB_MAX_X + 1.4, CLUB_SIDEWALK_Y, CLUB_CENTER_Z - 2.1, Math.PI * 0.42, {
    shirtHex: 0x11131a,
    pantsHex: 0x0d0f14,
    glasses: true,
    heavy: true,
  });
  spawnNpc(exteriorGroup, 'bouncer', CLUB_MAX_X + 1.4, CLUB_SIDEWALK_Y, CLUB_CENTER_Z + 2.1, Math.PI * 0.58, {
    shirtHex: 0x11131a,
    pantsHex: 0x0d0f14,
    glasses: true,
    heavy: true,
  });
  spawnNpc(interiorGroup, 'bouncer', 55.2, CLUB_FLOOR_Y, 191.2, Math.PI * 0.35, {
    shirtHex: 0x11131a,
    pantsHex: 0x0d0f14,
    glasses: true,
    heavy: true,
  });

  // 3. VIP Bouncer (Mezzanine VIP velvet rope checkpoint)
  spawnNpc(interiorGroup, 'vipBouncer', CLUB_VIP_BOUNCER_X, CLUB_MEZZ_Y, CLUB_VIP_BOUNCER_Z, Math.PI, {
    shirtHex: 0x14121f,
    pantsHex: 0x0d0f14,
    glasses: true,
    heavy: true,
  });

  // 4. Resident DJ (behind decks on raised DJ Stage, facing East toward dancefloor)
  spawnNpc(interiorGroup, 'dj', 48.6, CLUB_STAGE_Y, CLUB_CENTER_Z, Math.PI * 0.5, {
    shirtHex: 0xff2ea6,
    pantsHex: 0x11131a,
    glasses: true,
  });

  // 5. Bartenders (2x behind Main Bar serving drinks)
  spawnNpc(interiorGroup, 'bartender', 67.5, CLUB_FLOOR_Y, 199.0, Math.PI, {
    shirtHex: 0xf8fafc,
    pantsHex: 0x14161f,
  });
  spawnNpc(interiorGroup, 'bartender', 74.5, CLUB_FLOOR_Y, 199.0, Math.PI, {
    shirtHex: 0x18181b,
    pantsHex: 0x14161f,
  });

  // 5b. Cloakroom Attendant (Garderobe right after the entrance), VIP Waiter, Light Tech & Club Manager
  spawnNpc(interiorGroup, 'cloakroom', 87.5, CLUB_FLOOR_Y, 169.7, 0, {
    shirtHex: 0x9d4edd,
    pantsHex: 0x14161f,
  });
  spawnNpc(interiorGroup, 'waiter', 83.8, CLUB_MEZZ_Y, 175.0, Math.PI * 0.5, {
    shirtHex: 0xf8fafc,
    pantsHex: 0x11131a,
  });
  spawnNpc(interiorGroup, 'tech', 69.0, CLUB_MEZZ_Y, 155.9, 0, {
    shirtHex: 0x1e293b,
    pantsHex: 0x14161f,
    glasses: true,
  });
  spawnNpc(interiorGroup, 'manager', 49.2, CLUB_MEZZ_Y, 150.4, -Math.PI * 0.3, {
    shirtHex: 0x3b0f2c,
    pantsHex: 0x14161f,
    glasses: true,
  });

  // 6. Main Floor Dancers (14 NPCs spread across the dancefloor facing the DJ)
  const dancerCoords: Array<[number, number]> = [
    [56.5, 169.5], [58.2, 173.2], [56.8, 177.0], [58.5, 180.8],
    [61.5, 166.8], [62.2, 171.2], [61.8, 175.4], [62.6, 179.8], [61.4, 183.6],
    [66.2, 168.5], [67.0, 173.5], [66.5, 178.2], [67.8, 182.5], [71.5, 175.0],
  ];
  for (const [dx, dz] of dancerCoords) {
    const yawToDj = Math.atan2(49.5 - dx, CLUB_CENTER_Z - dz);
    spawnNpc(interiorGroup, 'dancer', dx, CLUB_FLOOR_Y, dz, yawToDj);
  }

  // 7. Bar & Lounge Guests (4 NPCs)
  spawnNpc(interiorGroup, 'queue', 64.5, CLUB_FLOOR_Y, 195.2, 0);
  spawnNpc(interiorGroup, 'queue', 72.0, CLUB_FLOOR_Y, 195.2, 0);
  spawnNpc(interiorGroup, 'queue', 60.2, CLUB_FLOOR_Y, 151.6, Math.PI);
  spawnNpc(interiorGroup, 'queue', 72.4, CLUB_FLOOR_Y, 151.6, Math.PI);

  // 8. Mezzanine Balcony Spectators (5 NPCs leaning at balustrade watching Main Floor & DJ)
  const balconySpots: Array<[number, number, number]> = [
    [67.2, 156.9, 0],
    [71.8, 156.9, 0],
    [74.8, 156.9, 0.3],
    [65.5, 193.1, Math.PI],
    [72.5, 193.1, Math.PI],
  ];
  for (const [bx, bz, byaw] of balconySpots) {
    spawnNpc(interiorGroup, 'balcony', bx, CLUB_MEZZ_Y, bz, byaw);
  }

  // 9. VIP Lounge Guests (3 NPCs on East Mezzanine overlooking DJ)
  spawnNpc(interiorGroup, 'vip', 79.0, CLUB_MEZZ_Y, 168.0, -Math.PI * 0.5);
  spawnNpc(interiorGroup, 'vip', 79.2, CLUB_MEZZ_Y, 175.0, -Math.PI * 0.5);
  spawnNpc(interiorGroup, 'vip', 79.0, CLUB_MEZZ_Y, 182.5, -Math.PI * 0.5);

  return {
    triggerPanic(_threatPos: THREE.Vector3, alertSecurity: boolean): void {
      panicTimer = 20.0;
      if (alertSecurity) {
        securityHostileTimer = 24.0;
      }
      for (let i = 0; i < npcs.length; i++) {
        if (npcs[i].role !== 'bouncer' && npcs[i].role !== 'vipBouncer') {
          npcs[i].panicking = true;
        }
      }
    },

    isPanicActive(): boolean {
      return panicTimer > 0;
    },

    update(
      elapsed: number,
      dt: number,
      playerPos: THREE.Vector3,
      insideClub: boolean,
      bpm = 126,
      hypeBoost = 0,
      interiorVisible = true
    ): void {
      if (panicTimer > 0) {
        panicTimer = Math.max(0, panicTimer - dt);
        if (panicTimer === 0) {
          for (let i = 0; i < npcs.length; i++) {
            const n = npcs[i];
            n.panicking = false;
            n.x = n.homeX;
            n.y = n.homeY;
            n.z = n.homeZ;
            n.rig.root.position.set(n.homeX, n.homeY, n.homeZ);
            n.rig.root.rotation.y = n.homeYaw;
            n.rig.torso.rotation.x = 0;
            n.rig.torso.rotation.z = 0;
          }
        }
      }
      if (securityHostileTimer > 0) {
        securityHostileTimer = Math.max(0, securityHostileTimer - dt);
      }
      if (bouncerAttackCooldown > 0) {
        bouncerAttackCooldown = Math.max(0, bouncerAttackCooldown - dt);
      }

      // Skip interior NPC animation when player is far outside
      const nearClub =
        insideClub ||
        (Math.abs(playerPos.x - 75) < 58 && Math.abs(playerPos.z - CLUB_CENTER_Z) < 58);
      if (!nearClub) return;

      const beat = (elapsed * bpm) / 60;
      const beatWave = Math.sin(beat * Math.PI);
      const energy = 1 + hypeBoost * 0.45;

      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.ragdoll?.ragdollActive) continue;
        if (!interiorVisible && !n.isExterior && !n.panicking && securityHostileTimer <= 0) {
          continue;
        }
        const r = n.rig;
        const t = elapsed + n.phase;

        // Hostile Bouncer AI when security is alerted
        if ((n.role === 'bouncer' || n.role === 'vipBouncer') && securityHostileTimer > 0) {
          const sameLevel = Math.abs(playerPos.y - n.y) < 1.8;
          const dist = Math.hypot(playerPos.x - n.x, playerPos.z - n.z);
          if (sameLevel && dist < 24) {
            const dirX = (playerPos.x - n.x) / Math.max(0.01, dist);
            const dirZ = (playerPos.z - n.z) / Math.max(0.01, dist);
            r.root.rotation.y = Math.atan2(dirX, dirZ);
            if (dist > 1.35) {
              const step = Math.min(dist - 1.2, 4.2 * dt);
              const nx = THREE.MathUtils.clamp(n.x + dirX * step, CLUB_MIN_X + 1.5, CLUB_MAX_X + 12);
              const nz = THREE.MathUtils.clamp(n.z + dirZ * step, CLUB_MIN_Z + 1.5, CLUB_MAX_Z - 1.5);
              n.x = nx;
              n.z = nz;
              r.root.position.set(n.x, n.y, n.z);
              const stride = Math.sin(elapsed * 9.5 + n.phase) * 0.55;
              r.leftLeg.rotation.x = stride;
              r.rightLeg.rotation.x = -stride;
              r.leftArm.rotation.x = -stride * 0.7;
              r.rightArm.rotation.x = stride * 0.7;
            } else if (bouncerAttackCooldown <= 0) {
              bouncerAttackCooldown = 1.4;
              r.rightArm.rotation.x = -1.35;
              onBouncerAttack(12, dirX, dirZ);
            }
            continue;
          }
        }

        // Panic / Flee / Duck animation for club guests
        if (n.panicking) {
          if (n.crouching || n.role === 'dj' || n.role === 'bartender') {
            // Ducking / covering head in fear
            r.root.position.set(n.x, n.y - 0.32, n.z);
            r.torso.rotation.x = 0.48;
            r.leftArm.rotation.x = -2.3;
            r.rightArm.rotation.x = -2.3;
            r.head.rotation.y = Math.sin(elapsed * 7.0 + n.phase) * 0.3;
          } else {
            // Running toward East entrance exit
            const exitX = n.role === 'queue' ? CLUB_MAX_X + 14.0 : 88.0;
            const exitZ = CLUB_CENTER_Z + (n.phase % 2) - 1;
            const dx = exitX - n.x;
            const dz = exitZ - n.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 1.2) {
              const spd = 4.6 * dt;
              n.x += (dx / dist) * spd;
              n.z += (dz / dist) * spd;
              r.root.position.set(n.x, n.y + Math.abs(Math.sin(elapsed * 11 + n.phase)) * 0.06, n.z);
              r.root.rotation.y = Math.atan2(dx, dz);
              const runSwing = Math.sin(elapsed * 11.5 + n.phase) * 0.75;
              r.leftLeg.rotation.x = runSwing;
              r.rightLeg.rotation.x = -runSwing;
              r.leftArm.rotation.x = -1.6 + runSwing * 0.4;
              r.rightArm.rotation.x = -1.6 - runSwing * 0.4;
            }
          }
          continue;
        }

        // Calm / Normal Role Animations (throttled / skipped by central NPC LOD)
        if (!r.shouldAnimateJoints) continue;
        if (n.role === 'dancer') {
          const bounce = Math.abs(beatWave) * 0.065 * energy;
          r.root.position.y = n.homeY + bounce;
          r.torso.rotation.z = Math.sin(beat * Math.PI * 0.5 + n.phase) * 0.14 * energy;
          r.head.rotation.x = Math.sin(beat * Math.PI + n.phase) * 0.15;
          if (n.style === 0) {
            // Hands up rave groove
            r.leftArm.rotation.x = -2.1 + Math.sin(beat * Math.PI + n.phase) * 0.35;
            r.rightArm.rotation.x = -2.1 - Math.sin(beat * Math.PI + n.phase) * 0.35;
          } else if (n.style === 1) {
            // Side-to-side synthwave sway
            r.leftArm.rotation.x = -0.85 + Math.sin(beat * Math.PI + n.phase) * 0.5;
            r.rightArm.rotation.x = -0.85 - Math.sin(beat * Math.PI + n.phase) * 0.5;
            r.torso.rotation.y = Math.sin(beat * Math.PI * 0.5 + n.phase) * 0.25;
          } else {
            // Shoulder groove
            r.leftArm.rotation.x = -0.5 + beatWave * 0.28;
            r.rightArm.rotation.x = -1.4 - beatWave * 0.32;
          }
        } else if (n.role === 'dj') {
          r.head.rotation.x = Math.sin(beat * Math.PI) * 0.2;
          r.leftArm.rotation.x = -0.85 + Math.sin(elapsed * 3.8) * 0.18;
          r.rightArm.rotation.x = -0.95 + Math.cos(elapsed * 4.4) * 0.22;
          r.torso.rotation.z = Math.sin(beat * Math.PI * 0.5) * 0.08;
        } else if (n.role === 'bartender' || n.role === 'cloakroom' || n.role === 'waiter') {
          r.rightArm.rotation.x = -0.75 + Math.sin(elapsed * 3.2 + n.phase) * 0.25;
          r.leftArm.rotation.x = -0.45;
          r.head.rotation.y = Math.sin(t * 0.9) * 0.28;
        } else if (n.role === 'tech' || n.role === 'manager') {
          r.leftArm.rotation.x = -0.7 + Math.sin(elapsed * 2.4 + n.phase) * 0.15;
          r.rightArm.rotation.x = -0.75 + Math.cos(elapsed * 2.9 + n.phase) * 0.18;
          r.head.rotation.y = Math.sin(t * 0.7) * 0.26;
        } else if (n.role === 'bouncer' || n.role === 'vipBouncer') {
          // Imposing stance, scanning the crowd
          r.leftArm.rotation.x = -0.55;
          r.rightArm.rotation.x = -0.55;
          r.leftArm.rotation.z = -0.25;
          r.rightArm.rotation.z = 0.25;
          r.head.rotation.y = Math.sin(t * 0.65) * 0.32;
        } else {
          // Queue, Balcony & VIP idle/grooving
          r.head.rotation.x = Math.sin(beat * Math.PI * 0.5 + n.phase) * 0.09;
          r.head.rotation.y = Math.sin(t * 0.8) * 0.22;
          r.torso.rotation.z = Math.sin(beat * Math.PI * 0.5 + n.phase) * 0.05;
        }
      }
    },
  };
}
