import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import { movePlayerCylinder, type CylinderBody } from '../engine/Physics';
import type { MovingVehicleHitbox } from '../engine/RagdollSystem';
import type { AABB, RagdollNpc, TimeEra, World } from '../types';
import type { CharacterRig } from '../world/kit/CharacterFactory';
import { ROAD_CENTERS_X, ROAD_CENTERS_Z } from '../world/CityLayout';
import { AmbulanceTraffic } from './AmbulanceTraffic';
import {
  animateZombieRig,
  buildZombieRig,
  createAcidProjectilePool,
  createAcidPuddlePool,
  type AcidProjectile,
  type AcidPuddle,
} from './ZombieBuilder';
import { ZombieDefenseController } from './ZombieDefenseController';
import { ZombiePerception } from './ZombiePerception';
import {
  DEFENSE_SITES,
  getPhaseConfig,
  pickWeightedArchetype,
  ZOMBIE_ARCHETYPES,
  ZOMBIE_PHASES,
  type DefenseSiteId,
  type MinimapDefenseMarker,
  type MinimapZombieMarker,
  type ZombieAiState,
  type ZombieArchetypeId,
  type ZombieDevStatus,
  type ZombieHudSnapshot,
  type ZombiePhase,
  type ZombiePhaseMode,
} from './ZombieTypes';

export interface ZombieModeCallbacks {
  onPhaseChanged: (phase: ZombiePhase, title: string, toast: string | null) => void;
  onPlayerDamaged: (damage: number, sourceLabel: string) => void;
  onZombieKilled: (rewardCash: number, archetypeName: string, headshot: boolean) => void;
  onDistantSiren: (kind: 'ambulance' | 'wail', distanceNorm: number) => void;
  onZombieGroan: (distance: number, heavy: boolean) => void;
  onZombieScream: (distance: number) => void;
  onNpcPanicScream?: (distance: number, highVoice: boolean) => void;
  onZombieAcidSpit: (distance: number) => void;
  onZombieHitSound: (headshot: boolean) => void;
  onDefenseHorn: (victory: boolean) => void;
  onAllyShotSound: () => void;
  onSupplyClaimed: () => void;
  onDefenseReward: (cash: number, message: string) => void;
  onToast: (message: string) => void;
}

export interface ZombieShotResult {
  hit: boolean;
  killed: boolean;
  headshot: boolean;
  zombieIndex: number;
  archetypeName: string;
  rewardCash: number;
}

/** Compact network sync tuple: [index, archetypeCode, x, y, z, yaw, hp, stateCode] */
export type NetZombieTuple = [number, number, number, number, number, number, number, number];

interface ZombieAgent {
  readonly index: number;
  readonly archetype: ZombieArchetypeId;
  readonly rig: CharacterRig;
  readonly body: CylinderBody;
  active: boolean;
  isDefenseWave: boolean;
  state: ZombieAiState;
  hp: number;
  maxHp: number;
  yaw: number;
  walkPhase: number;
  attackCooldown: number;
  attackAnim: number;
  staggerTimer: number;
  screamCooldown: number;
  screamAnim: number;
  groanTimer: number;
  losTimer: number;
  hasSeenTarget: boolean;
  targetX: number;
  targetY: number;
  targetZ: number;
  wanderTimer: number;
  deathTimer: number;
}

const ARCHETYPE_POOL_LAYOUT: readonly ZombieArchetypeId[] = [
  'walker', 'walker', 'walker', 'walker', 'walker',
  'walker', 'walker', 'walker', 'walker', 'walker',
  'runner', 'runner', 'runner', 'runner', 'runner', 'runner',
  'brute', 'brute', 'brute',
  'spitter', 'spitter', 'spitter',
  'screamer', 'screamer',
];

const ARCHETYPE_CODES: readonly ZombieArchetypeId[] = [
  'walker', 'runner', 'brute', 'spitter', 'screamer',
];

const STATE_CODES: readonly ZombieAiState[] = [
  'wander', 'investigate', 'chase', 'attack', 'stagger', 'dead',
];

const MAX_ZOMBIES = ARCHETYPE_POOL_LAYOUT.length; // 24

/**
 * Core Zombie Outbreak & Co-op Survival Mode orchestrator:
 * - Toggleable from DevPanel (Alt + D)
 * - 4 escalating phases with Radio/TV alerts, ambulances & distant sirens
 * - 5 pooled zombie archetypes (CharacterFactory 3-tier LOD)
 * - Noise + Vision Cone + LOS stealth/aggro perception
 * - Co-op & Solo Survival Defense at 3 Palm City '86 landmarks
 */
export class ZombieModeSystem {
  public readonly root: THREE.Group;
  public readonly perception = new ZombiePerception();
  private readonly ambulances: AmbulanceTraffic;
  private readonly defense: ZombieDefenseController;
  private readonly zombies: ZombieAgent[] = [];
  private readonly acidProjectiles: AcidProjectile[];
  private readonly acidPuddles: AcidPuddle[];

  private enabled = false;
  private phase: ZombiePhase = 0;
  private phaseMode: ZombiePhaseMode = 'auto';
  private outbreakElapsed = 0;
  private spawnTimer = 0.5;
  private pendingInitialBurst = 0;
  private distantSirenTimer = 10.0;
  private kills = 0;
  private downedTimer = 0;
  private acidDamageCooldown = 0;
  private lastEra: TimeEra = '1986';

  // Reusable scratch containers (zero per-frame allocations)
  private readonly colliderScratch: AABB[] = [];
  private readonly minimapMarkers: MinimapZombieMarker[] = [];
  private readonly netSeenScratch = new Uint8Array(MAX_ZOMBIES);
  private readonly npcFleeTimers: number[] = [];
  private readonly npcScreamCooldowns: number[] = [];
  private readonly npcFleePhases: number[] = [];
  private readonly npcFleeDirX: number[] = [];
  private readonly npcFleeDirZ: number[] = [];
  private readonly npcFleeBodyScratch: CylinderBody = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 0.36,
    height: 1.75,
    grounded: true,
  };
  private lastWorldNpcsRef: readonly RagdollNpc[] | null = null;
  private globalNpcScreamCooldown = 0;
  private readonly allyTargetScratch = {
    x: 0,
    z: 0,
    hit: (_dmg: number) => {},
  };
  private allyTargetIndex = -1;

  constructor(scene: THREE.Scene, private readonly callbacks: ZombieModeCallbacks) {
    this.root = new THREE.Group();
    this.root.name = 'ZombieModeSubsystem';
    this.root.visible = false;
    scene.add(this.root);

    this.ambulances = new AmbulanceTraffic(this.root);
    this.acidProjectiles = createAcidProjectilePool(this.root, 8);
    this.acidPuddles = createAcidPuddlePool(this.root, 6);

    this.defense = new ZombieDefenseController(this.root, {
      onToast: (msg) => callbacks.onToast(msg),
      onWaveStart: (wave, siteName) => {
        callbacks.onDefenseHorn(false);
        callbacks.onToast(`☣️ Welle ${wave}/5 startet bei ${siteName}!`);
      },
      onWaveClear: (wave, rewardCash) => {
        callbacks.onDefenseHorn(true);
        callbacks.onDefenseReward(
          rewardCash,
          `✓ Welle ${wave}/5 überlebt (+$${rewardCash})! Nachschubkiste bereit — 14s Pause.`
        );
      },
      onVictory: (siteName, rewardCash) => {
        callbacks.onDefenseHorn(true);
        callbacks.onDefenseReward(
          rewardCash,
          `🏆 SIEG! ${siteName} erfolgreich verteidigt! Belohnung: +$${rewardCash}!`
        );
      },
      onDefeat: (siteName) => {
        callbacks.onDefenseHorn(false);
        callbacks.onToast(`💀 Generator bei ${siteName} zerstört — Verteidigung fehlgeschlagen!`);
      },
      onAllyShoot: (fx, fy, fz) => {
        callbacks.onAllyShotSound();
        this.perception.emitNoise(fx, fy, fz, 36, 4, false);
      },
      onSupplyClaimed: () => callbacks.onSupplyClaimed(),
    });

    // Pre-allocate all 24 pooled zombie rigs (0 runtime allocations)
    for (let i = 0; i < MAX_ZOMBIES; i++) {
      const archetype = ARCHETYPE_POOL_LAYOUT[i];
      const spec = ZOMBIE_ARCHETYPES[archetype];
      const rig = buildZombieRig(archetype, i);
      rig.root.visible = false;
      this.root.add(rig.root);

      this.zombies.push({
        index: i,
        archetype,
        rig,
        body: {
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          radius: spec.radius,
          height: spec.height,
          grounded: true,
        },
        active: false,
        isDefenseWave: false,
        state: 'wander',
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        yaw: 0,
        walkPhase: i * 0.9,
        attackCooldown: 0,
        attackAnim: 0,
        staggerTimer: 0,
        screamCooldown: 0,
        screamAnim: 0,
        groanTimer: 3 + (i % 7) * 1.4,
        losTimer: (i % 6) * 0.05,
        hasSeenTarget: false,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        wanderTimer: 2 + (i % 5),
        deathTimer: 0,
      });
    }

    this.allyTargetScratch.hit = (dmg: number) => {
      if (this.allyTargetIndex >= 0) {
        const z = this.zombies[this.allyTargetIndex];
        if (z && z.active && z.state !== 'dead') {
          this.damageZombie(z, dmg, false, false);
        }
      }
    };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getPhase(): ZombiePhase {
    return this.phase;
  }

  public getPhaseMode(): ZombiePhaseMode {
    return this.phaseMode;
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (enabled) {
      this.outbreakElapsed = 0;
      this.kills = 0;
      this.downedTimer = 0;
      this.spawnTimer = 0.25;
      this.distantSirenTimer = 5.0;
      this.perception.reset();
      this.root.visible = this.lastEra === '1986';
      const targetPhase: ZombiePhase = this.phaseMode === 'auto' ? 1 : this.phaseMode;
      this.applyPhase(targetPhase, true);
    } else {
      this.resetAll();
    }
  }

  public setPhaseMode(mode: ZombiePhaseMode): void {
    this.phaseMode = mode;
    if (mode !== 'auto' && !this.enabled) {
      // Clicking Phase 1-4 in DevPanel auto-activates Zombie Mode immediately
      this.setEnabled(true);
      return;
    }
    if (!this.enabled) return;
    if (mode !== 'auto') {
      this.applyPhase(mode, true);
    }
  }

  public startDefense(siteId: DefenseSiteId, hasRemotePeers = false): void {
    if (!this.enabled) {
      this.setEnabled(true);
    }
    this.defense.start(siteId, hasRemotePeers);
  }

  public stopDefense(): void {
    this.defense.stop();
    for (let i = 0; i < this.zombies.length; i++) {
      if (this.zombies[i].isDefenseWave) {
        this.deactivateZombie(this.zombies[i]);
      }
    }
  }

  public isDefenseActive(): boolean {
    return this.enabled && this.defense.isActive();
  }

  public resetAll(): void {
    this.enabled = false;
    this.phase = 0;
    this.outbreakElapsed = 0;
    this.kills = 0;
    this.downedTimer = 0;
    this.root.visible = false;
    this.perception.reset();
    this.ambulances.reset();
    this.defense.stop();
    for (let i = 0; i < this.zombies.length; i++) {
      this.deactivateZombie(this.zombies[i]);
    }
    for (let i = 0; i < this.acidProjectiles.length; i++) {
      this.acidProjectiles[i].active = false;
      this.acidProjectiles[i].mesh.visible = false;
    }
    for (let i = 0; i < this.acidPuddles.length; i++) {
      this.acidPuddles[i].active = false;
      this.acidPuddles[i].mesh.visible = false;
    }
    if (this.lastWorldNpcsRef) {
      for (let i = 0; i < this.lastWorldNpcsRef.length; i++) {
        this.lastWorldNpcsRef[i].fleeing = false;
      }
    }
    this.npcFleeTimers.fill(0);
    this.callbacks.onPhaseChanged(0, 'Inaktiv', null);
  }

  public emitNoise(
    x: number,
    y: number,
    z: number,
    radius: number,
    priority = 5,
    fromPlayer = false
  ): void {
    if (!this.enabled) return;
    this.perception.emitNoise(x, y, z, radius, priority, fromPlayer);
  }

  public setDowned(seconds: number): void {
    this.downedTimer = Math.max(0, seconds);
  }

  public isDowned(): boolean {
    return this.enabled && this.downedTimer > 0;
  }

  public getNearbyInteractPrompt(px: number, py: number, pz: number): string | null {
    if (!this.enabled || this.lastEra !== '1986') return null;

    const defensePrompt = this.defense.getNearbyPrompt(px, py, pz);
    if (defensePrompt) return defensePrompt;

    // Allow starting Co-op Defense at any of the 3 sites when not already defending
    if (!this.defense.isActive()) {
      const siteIds: readonly DefenseSiteId[] = ['hedera', 'bazooka', 'parking'];
      for (let i = 0; i < siteIds.length; i++) {
        const s = DEFENSE_SITES[siteIds[i]];
        const d = Math.hypot(px - s.coreX, pz - s.coreZ);
        if (d <= 4.0 && Math.abs(py - s.coreY) <= 2.4) {
          return `[F] Koop-Verteidigung starten: ${s.shortName}`;
        }
      }
    }
    return null;
  }

  public tryInteract(px: number, py: number, pz: number, hasRemotePeers: boolean): boolean {
    if (!this.enabled || this.lastEra !== '1986') return false;
    if (this.defense.tryInteract(px, py, pz)) return true;

    if (!this.defense.isActive()) {
      const siteIds: readonly DefenseSiteId[] = ['hedera', 'bazooka', 'parking'];
      for (let i = 0; i < siteIds.length; i++) {
        const s = DEFENSE_SITES[siteIds[i]];
        const d = Math.hypot(px - s.coreX, pz - s.coreZ);
        if (d <= 4.0 && Math.abs(py - s.coreY) <= 2.4) {
          this.startDefense(s.id, hasRemotePeers);
          return true;
        }
      }
    }
    return false;
  }

  public handlePlayerShot(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    maxDist: number,
    baseDamage: number
  ): ZombieShotResult {
    const miss: ZombieShotResult = {
      hit: false,
      killed: false,
      headshot: false,
      zombieIndex: -1,
      archetypeName: '',
      rewardCash: 0,
    };
    if (!this.enabled || this.lastEra !== '1986') return miss;

    let bestIdx = -1;
    let bestT = maxDist;
    let bestHeadshot = false;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active || z.state === 'dead') continue;

      const cx = z.body.x;
      const cz = z.body.z;
      const dx = cx - rayOrigin.x;
      const dz = cz - rayOrigin.z;
      const t = dx * rayDir.x + (z.body.y + z.body.height * 0.55 - rayOrigin.y) * rayDir.y + dz * rayDir.z;
      if (t < 0.3 || t > bestT) continue;

      const px = rayOrigin.x + rayDir.x * t;
      const py = rayOrigin.y + rayDir.y * t;
      const pz = rayOrigin.z + rayDir.z * t;

      const hitRadius = z.body.radius + 0.16;
      const horizDistSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
      if (horizDistSq > hitRadius * hitRadius) continue;
      if (py < z.body.y || py > z.body.y + z.body.height + 0.15) continue;

      bestT = t;
      bestIdx = i;
      bestHeadshot = py >= z.body.y + z.body.height * 0.74;
    }

    if (bestIdx < 0) return miss;

    const target = this.zombies[bestIdx];
    const dmg = bestHeadshot ? baseDamage * 2.2 : baseDamage;
    const killed = this.damageZombie(target, dmg, bestHeadshot, true);
    const spec = ZOMBIE_ARCHETYPES[target.archetype];
    return {
      hit: true,
      killed,
      headshot: bestHeadshot,
      zombieIndex: bestIdx,
      archetypeName: spec.name,
      rewardCash: killed ? spec.rewardCash : 0,
    };
  }

  public handlePlayerMeleeHit(
    hitPos: THREE.Vector3,
    radius: number,
    damage: number
  ): ZombieShotResult {
    const miss: ZombieShotResult = {
      hit: false,
      killed: false,
      headshot: false,
      zombieIndex: -1,
      archetypeName: '',
      rewardCash: 0,
    };
    if (!this.enabled || this.lastEra !== '1986') return miss;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active || z.state === 'dead') continue;
      const d = Math.hypot(z.body.x - hitPos.x, z.body.z - hitPos.z);
      if (d <= radius + z.body.radius && Math.abs(z.body.y - hitPos.y) <= 1.8) {
        const killed = this.damageZombie(z, damage, false, true);
        const spec = ZOMBIE_ARCHETYPES[z.archetype];
        return {
          hit: true,
          killed,
          headshot: false,
          zombieIndex: i,
          archetypeName: spec.name,
          rewardCash: killed ? spec.rewardCash : 0,
        };
      }
    }
    return miss;
  }

  public handleVehicleCollisions(hitboxes: readonly MovingVehicleHitbox[]): void {
    if (!this.enabled || this.lastEra !== '1986') return;
    for (let h = 0; h < hitboxes.length; h++) {
      const box = hitboxes[h];
      const speedAbs = Math.abs(box.speed);
      if (speedAbs < 4.0) continue;
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (!z.active || z.state === 'dead') continue;
        const dx = z.body.x - box.x;
        const dz = z.body.z - box.z;
        const vehRadius = Math.max(box.halfWidth, box.halfLength);
        const hitR = vehRadius + z.body.radius + 0.35;
        if (dx * dx + dz * dz <= hitR * hitR && Math.abs(z.body.y - box.y) < 1.8) {
          const dmg = speedAbs * 8.5;
          // Push zombie sideways out of vehicle path
          const len = Math.hypot(dx, dz) || 1;
          z.body.x += (dx / len) * 1.4;
          z.body.z += (dz / len) * 1.4;
          this.damageZombie(z, dmg, false, box.isPlayer);
        }
      }
    }
  }

  public applyRemoteZombieHit(index: number, damage: number): void {
    const z = this.zombies[index];
    if (!z || !z.active || z.state === 'dead') return;
    this.damageZombie(z, damage, false, false);
  }

  public update(
    elapsed: number,
    dt: number,
    world: World,
    playerPos: THREE.Vector3,
    playerInVehicle: boolean,
    isNight: boolean,
    isHostOrOffline: boolean,
    hasRemotePeers: boolean
  ): void {
    const era = world.getEra();
    this.lastEra = era;
    const activeInWorld = this.enabled && era === '1986';
    if (this.root.visible !== activeInWorld) {
      this.root.visible = activeInWorld;
    }
    if (!activeInWorld) return;

    this.perception.update(dt);
    this.ambulances.update(elapsed, dt);

    if (this.downedTimer > 0) {
      this.downedTimer = Math.max(0, this.downedTimer - dt);
    }
    if (this.acidDamageCooldown > 0) {
      this.acidDamageCooldown = Math.max(0, this.acidDamageCooldown - dt);
    }

    this.updatePhaseAndSirens(dt, isHostOrOffline);
    this.updateSpawning(elapsed, dt, world, playerPos, isHostOrOffline, hasRemotePeers);
    this.updateZombies(dt, world, playerPos, playerInVehicle, isNight, isHostOrOffline);
    this.updateNpcPanicFlee(dt, world, playerPos);
    this.updateAcidHazards(dt, world, playerPos);
  }

  private applyPhase(nextPhase: ZombiePhase, announce: boolean): void {
    if (this.phase === nextPhase) return;
    this.phase = nextPhase;
    const cfg = getPhaseConfig(nextPhase);
    if (!cfg) {
      this.ambulances.reset();
      this.callbacks.onPhaseChanged(0, 'Inaktiv', null);
      return;
    }
    this.ambulances.setCounts(cfg.ambulanceCount, cfg.parkedAmbulanceCount);
    this.pendingInitialBurst = Math.max(this.pendingInitialBurst, Math.min(6, cfg.maxActiveZombies));
    this.spawnTimer = Math.min(this.spawnTimer, 0.25);
    this.callbacks.onPhaseChanged(nextPhase, cfg.title, announce ? cfg.toastMessage : null);
  }

  private updatePhaseAndSirens(dt: number, isHostOrOffline: boolean): void {
    this.outbreakElapsed += dt;

    if (isHostOrOffline && this.phaseMode === 'auto') {
      let desired: ZombiePhase = 1;
      for (let i = ZOMBIE_PHASES.length - 1; i >= 0; i--) {
        if (this.outbreakElapsed >= ZOMBIE_PHASES[i].startElapsedSec) {
          desired = ZOMBIE_PHASES[i].phase;
          break;
        }
      }
      if (desired !== this.phase) {
        this.applyPhase(desired, true);
      }
    }

    const cfg = getPhaseConfig(this.phase);
    if (!cfg) return;

    this.distantSirenTimer -= dt;
    if (this.distantSirenTimer <= 0) {
      this.distantSirenTimer =
        cfg.sirenIntervalMin + Math.random() * (cfg.sirenIntervalMax - cfg.sirenIntervalMin);
      const kind = Math.random() < 0.58 ? 'ambulance' : 'wail';
      const distNorm = 0.35 + Math.random() * 0.5;
      this.callbacks.onDistantSiren(kind, distNorm);
    }
  }

  private updateSpawning(
    elapsed: number,
    dt: number,
    world: World,
    playerPos: THREE.Vector3,
    _isHostOrOffline: boolean,
    hasRemotePeers: boolean
  ): void {
    // 1) Co-op Defense Wave Spawner
    if (this.defense.isActive()) {
      let aliveDefense = 0;
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.active && z.isDefenseWave && z.state !== 'dead') aliveDefense++;
      }

      const order = this.defense.update(
        elapsed,
        dt,
        aliveDefense,
        hasRemotePeers,
        (ax, ay, az, maxR) => this.findNearestZombieForAlly(ax, ay, az, maxR)
      );
      if (order) {
        this.spawnZombie(order.archetype, order.x, order.y, order.z, true, world);
      }
      return;
    }

    // 2) Open-World Phase Spawner
    const cfg = getPhaseConfig(this.phase);
    if (!cfg) return;

    let activeCount = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      if (this.zombies[i].active) activeCount++;
    }
    if (activeCount >= cfg.maxActiveZombies) {
      this.pendingInitialBurst = 0;
      return;
    }

    if (this.pendingInitialBurst > 0) {
      const spawnsNow = Math.min(this.pendingInitialBurst, cfg.maxActiveZombies - activeCount);
      for (let b = 0; b < spawnsNow; b++) {
        const archetype = pickWeightedArchetype(cfg.weights);
        if (this.trySpawnNearPlayer(archetype, playerPos, world)) {
          this.pendingInitialBurst--;
        }
      }
      this.spawnTimer = cfg.spawnIntervalSec * 0.6;
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = cfg.spawnIntervalSec;

    const archetype = pickWeightedArchetype(cfg.weights);
    this.trySpawnNearPlayer(archetype, playerPos, world);
  }

  /**
   * Finds an unobstructed outdoor spawn position (14..34 m around player, never inside
   * a building collider or deep ocean water), with a guaranteed nearest-road fallback.
   */
  private trySpawnNearPlayer(
    archetype: ZombieArchetypeId,
    playerPos: THREE.Vector3,
    world: World
  ): boolean {
    const minX = world.bounds.minX + 4;
    const maxX = Math.min(188, world.bounds.maxX - 4);
    const minZ = world.bounds.minZ + 4;
    const maxZ = world.bounds.maxZ - 4;

    const isClear = (sx: number, sy: number, sz: number): boolean => {
      if (sy < -0.35) return false;
      const nearby = world.queryColliders(sx - 0.85, sx + 0.85, sz - 0.85, sz + 0.85, this.colliderScratch);
      for (let c = 0; c < nearby.length; c++) {
        const box = nearby[c];
        if (sy + 0.35 < box.maxY && sy + 1.75 > box.minY) {
          if (sx + 0.65 > box.minX && sx - 0.65 < box.maxX && sz + 0.65 > box.minZ && sz - 0.65 < box.maxZ) {
            return false;
          }
        }
      }
      return true;
    };

    // 1) Try random open spots in a visible 14..34 m ring around the player
    for (let attempt = 0; attempt < 14; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 14 + Math.random() * 20;
      const sx = Math.max(minX, Math.min(maxX, playerPos.x + Math.cos(angle) * dist));
      const sz = Math.max(minZ, Math.min(maxZ, playerPos.z + Math.sin(angle) * dist));
      const sy = world.getGroundHeight(sx, sz, 0.25);
      if (isClear(sx, sy, sz)) {
        return this.spawnZombie(archetype, sx, sy, sz, false, world, playerPos);
      }
    }

    // 2) Guaranteed fallback: snap onto the nearest 20 m-wide city street near the player
    let bestRoadX: number = ROAD_CENTERS_X[2]; // Ocean Drive default
    let bestDx = Infinity;
    for (let i = 0; i < ROAD_CENTERS_X.length; i++) {
      const d = Math.abs(playerPos.x - ROAD_CENTERS_X[i]);
      if (d < bestDx) {
        bestDx = d;
        bestRoadX = ROAD_CENTERS_X[i];
      }
    }
    let bestRoadZ: number = ROAD_CENTERS_Z[1]; // Sunset Blvd default
    let bestDz = Infinity;
    for (let i = 0; i < ROAD_CENTERS_Z.length; i++) {
      const d = Math.abs(playerPos.z - ROAD_CENTERS_Z[i]);
      if (d < bestDz) {
        bestDz = d;
        bestRoadZ = ROAD_CENTERS_Z[i];
      }
    }

    const offsetSign = Math.random() < 0.5 ? 1 : -1;
    const roadOffset = offsetSign * (16 + Math.random() * 14);
    const rx = bestDx <= bestDz
      ? bestRoadX + (Math.random() - 0.5) * 10
      : Math.max(minX, Math.min(maxX, playerPos.x + roadOffset));
    const rz = bestDx <= bestDz
      ? Math.max(minZ, Math.min(maxZ, playerPos.z + roadOffset))
      : bestRoadZ + (Math.random() - 0.5) * 10;
    const ry = Math.max(0, world.getGroundHeight(rx, rz, 0.25));
    return this.spawnZombie(archetype, rx, ry, rz, false, world, playerPos);
  }

  private spawnZombie(
    archetype: ZombieArchetypeId,
    x: number,
    y: number,
    z: number,
    isDefenseWave: boolean,
    world: World,
    playerPos?: THREE.Vector3
  ): boolean {
    let slot: ZombieAgent | null = null;
    for (let i = 0; i < this.zombies.length; i++) {
      const cand = this.zombies[i];
      if (!cand.active && cand.archetype === archetype) {
        slot = cand;
        break;
      }
    }
    // Fallback to any inactive walker slot if specific archetype pool is full
    if (!slot) {
      for (let i = 0; i < this.zombies.length; i++) {
        if (!this.zombies[i].active) {
          slot = this.zombies[i];
          break;
        }
      }
    }
    if (!slot) return false;

    const spec = ZOMBIE_ARCHETYPES[slot.archetype];
    const groundY = isDefenseWave ? y : world.getGroundHeight(x, z, y);
    slot.active = true;
    slot.isDefenseWave = isDefenseWave;
    slot.state = isDefenseWave ? 'chase' : 'wander';
    slot.hp = spec.maxHp;
    slot.maxHp = spec.maxHp;
    slot.body.x = x;
    slot.body.y = groundY;
    slot.body.z = z;
    slot.body.vx = 0;
    slot.body.vy = 0;
    slot.body.vz = 0;
    slot.yaw = Math.random() * Math.PI * 2;
    slot.attackCooldown = 0.4;
    slot.attackAnim = 0;
    slot.staggerTimer = 0;
    slot.screamCooldown = 2.0;
    slot.screamAnim = 0;
    slot.deathTimer = 0;
    slot.hasSeenTarget = isDefenseWave;
    if (!isDefenseWave && playerPos && this.phase >= 2) {
      // Gently draw newly spawned Phase 2+ zombies onto the street near the player
      slot.state = 'investigate';
      slot.targetX = playerPos.x + (Math.random() - 0.5) * 14;
      slot.targetY = playerPos.y;
      slot.targetZ = playerPos.z + (Math.random() - 0.5) * 14;
      slot.yaw = Math.atan2(slot.targetX - x, slot.targetZ - z);
    } else {
      slot.targetX = x;
      slot.targetY = groundY;
      slot.targetZ = z;
    }

    slot.rig.root.position.set(x, groundY, z);
    slot.rig.root.rotation.set(0, slot.yaw, 0);
    slot.rig.root.visible = true;
    return true;
  }

  private updateZombies(
    dt: number,
    world: World,
    playerPos: THREE.Vector3,
    playerInVehicle: boolean,
    isNight: boolean,
    isHostOrOffline: boolean
  ): void {
    const defenseActive = this.defense.isActive();
    const defenseSpec = defenseActive ? this.defense.getSiteSpec() : null;
    const bazookaDoor = world.bazookaStaffDoor ?? null;
    const bazookaDoorClosed = Boolean(bazookaDoor && bazookaDoor.isClosed());
    const playerInBazooka =
      playerPos.x >= 86.0 &&
      playerPos.x <= 99.6 &&
      playerPos.z >= 15.8 &&
      playerPos.z <= 30.2 &&
      playerPos.y <= 4.5;
    let bazookaDoorPushers = 0;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active) continue;

      if (z.state === 'dead') {
        z.deathTimer += dt;
        const fallT = Math.min(1, z.deathTimer * 3.5);
        z.rig.root.rotation.x = fallT * (Math.PI * 0.48);
        if (z.deathTimer >= 5.0) {
          this.deactivateZombie(z);
        }
        continue;
      }

      const spec = ZOMBIE_ARCHETYPES[z.archetype];

      // Despawn open-world zombies that are very far away
      const distToPlayer = Math.hypot(z.body.x - playerPos.x, z.body.z - playerPos.z);
      if (!z.isDefenseWave && isHostOrOffline && distToPlayer > 115) {
        this.deactivateZombie(z);
        continue;
      }

      if (z.attackCooldown > 0) z.attackCooldown = Math.max(0, z.attackCooldown - dt);
      if (z.attackAnim > 0) z.attackAnim = Math.max(0, z.attackAnim - dt * 2.6);
      if (z.screamCooldown > 0) z.screamCooldown = Math.max(0, z.screamCooldown - dt);
      if (z.screamAnim > 0) z.screamAnim = Math.max(0, z.screamAnim - dt * 1.1);

      // Ambient groans
      z.groanTimer -= dt;
      if (z.groanTimer <= 0) {
        z.groanTimer = 4.5 + Math.random() * 7.5;
        if (distToPlayer < 30) {
          this.callbacks.onZombieGroan(distToPlayer, z.archetype === 'brute');
        }
      }

      if (z.staggerTimer > 0) {
        z.staggerTimer = Math.max(0, z.staggerTimer - dt);
        if (z.rig.shouldAnimateJoints) {
          animateZombieRig(z.rig, z.archetype, z.walkPhase, 0, 0, z.staggerTimer * 2.2, 0);
        }
        continue;
      }

      // 1) Sensory update (staggered vision + noise)
      if (z.isDefenseWave && defenseSpec) {
        // Defense wave zombies head for the core unless the player is closer
        if (distToPlayer < 10.5 && !playerInVehicle) {
          z.targetX = playerPos.x;
          z.targetY = playerPos.y;
          z.targetZ = playerPos.z;
        } else {
          z.targetX = defenseSpec.coreX;
          z.targetY = defenseSpec.coreY;
          z.targetZ = defenseSpec.coreZ;
        }
        z.state = 'chase';
      } else {
        z.losTimer -= dt;
        if (z.losTimer <= 0) {
          z.losTimer = 0.24 + Math.random() * 0.1;
          const seesPlayer = this.perception.canSeeTarget(
            z.body.x,
            z.body.y,
            z.body.z,
            z.yaw,
            playerPos.x,
            playerPos.y,
            playerPos.z,
            spec.visionRange,
            isNight,
            world
          );
          if (seesPlayer) {
            z.hasSeenTarget = true;
            z.state = 'chase';
            z.targetX = playerPos.x;
            z.targetY = playerPos.y;
            z.targetZ = playerPos.z;

            // Screamer alerts entire nearby horde on first sighting!
            if (spec.isScreamer && z.screamCooldown <= 0) {
              z.screamCooldown = 14.0;
              z.screamAnim = 1.0;
              this.callbacks.onZombieScream(distToPlayer);
              this.perception.emitNoise(z.body.x, z.body.y, z.body.z, 85, 10, false);
            }
          } else {
            const noise = this.perception.findAudibleNoise(
              z.body.x,
              z.body.y,
              z.body.z,
              spec.hearingScale
            );
            if (noise) {
              z.state = 'investigate';
              z.targetX = noise.x;
              z.targetY = noise.y;
              z.targetZ = noise.z;
            } else if (z.state === 'chase' && distToPlayer > spec.visionRange * 1.35) {
              z.state = 'wander';
            }
          }
        }
      }

      // 2) Defense barricade blocking check
      if (z.isDefenseWave && defenseActive) {
        const barricade = this.defense.findBlockingBarricade(z.body.x, z.body.y, z.body.z);
        if (barricade) {
          z.yaw = Math.atan2(barricade.x - z.body.x, barricade.z - z.body.z);
          z.rig.root.rotation.y = z.yaw;
          if (z.attackCooldown <= 0) {
            z.attackCooldown = spec.attackCooldown;
            z.attackAnim = 1.0;
            this.defense.damageBarricade(barricade, spec.attackDamage);
          }
          if (z.rig.shouldAnimateJoints) {
            animateZombieRig(z.rig, z.archetype, z.walkPhase, 0, z.attackAnim, 0, z.screamAnim);
          }
          continue;
        }
      }

      // 3) Movement & Attack resolution
      // If player is sheltered inside Bazooka Imbiss with a closed staff door, route outside zombies to the staff door!
      if (bazookaDoor && bazookaDoorClosed && playerInBazooka && z.state === 'chase') {
        const zInsideBazooka =
          z.body.x >= 86.2 && z.body.x <= 99.5 && z.body.z >= 16.2 && z.body.z <= 30.0;
        if (!zInsideBazooka) {
          z.targetX = bazookaDoor.doorX;
          z.targetY = bazookaDoor.doorY;
          z.targetZ = bazookaDoor.doorZ - 0.65;
          const distDoor = Math.hypot(z.body.x - bazookaDoor.doorX, z.body.z - bazookaDoor.doorZ);
          if (distDoor <= 2.9) {
            bazookaDoorPushers++;
            z.yaw = Math.atan2(bazookaDoor.doorX - z.body.x, bazookaDoor.doorZ - z.body.z);
            z.rig.root.rotation.y = z.yaw;
            if (z.attackCooldown <= 0) {
              z.attackCooldown = spec.attackCooldown;
              z.attackAnim = 1.0;
            }
            if (z.rig.shouldAnimateJoints) {
              animateZombieRig(z.rig, z.archetype, z.walkPhase, 0, z.attackAnim, 0, z.screamAnim);
            }
            continue;
          }
        }
      }

      let moveSpeed = 0;
      const toTargetX = z.targetX - z.body.x;
      const toTargetZ = z.targetZ - z.body.z;
      const targetDist = Math.hypot(toTargetX, toTargetZ);

      if (z.state === 'wander') {
        z.wanderTimer -= dt;
        if (z.wanderTimer <= 0 || targetDist < 1.5) {
          z.wanderTimer = 3.5 + Math.random() * 4.5;
          const a = Math.random() * Math.PI * 2;
          z.targetX = Math.max(
            world.bounds.minX + 6,
            Math.min(Math.min(188, world.bounds.maxX - 6), z.body.x + Math.cos(a) * 14)
          );
          z.targetZ = Math.max(
            world.bounds.minZ + 6,
            Math.min(world.bounds.maxZ - 6, z.body.z + Math.sin(a) * 14)
          );
        }
        moveSpeed = spec.walkSpeed;
      } else if (z.state === 'investigate') {
        if (targetDist < 2.2) {
          z.state = 'wander';
        } else {
          moveSpeed = spec.chaseSpeed * 0.78;
        }
      } else if (z.state === 'chase') {
        // Spitter ranged acid attack
        if (spec.isRanged && targetDist <= spec.attackRange && targetDist >= 4.5) {
          z.yaw = Math.atan2(toTargetX, toTargetZ);
          if (z.attackCooldown <= 0) {
            z.attackCooldown = spec.attackCooldown;
            z.attackAnim = 1.0;
            this.fireAcidProjectile(z, z.targetX, z.targetY + 1.0, z.targetZ, distToPlayer);
          }
          moveSpeed = 0;
        } else if (targetDist <= spec.attackRange) {
          z.yaw = Math.atan2(toTargetX, toTargetZ);
          if (z.attackCooldown <= 0) {
            z.attackCooldown = spec.attackCooldown;
            z.attackAnim = 1.0;
            this.executeMeleeAttack(z, spec, playerPos, playerInVehicle, defenseSpec);
          }
          moveSpeed = 0;
        } else {
          moveSpeed = spec.chaseSpeed;
        }
      }

      if (moveSpeed > 0.05 && targetDist > 0.2) {
        const desiredYaw = Math.atan2(toTargetX, toTargetZ);
        const dyaw = wrapAngle(desiredYaw - z.yaw);
        z.yaw = wrapAngle(z.yaw + Math.max(-4.5 * dt, Math.min(4.5 * dt, dyaw)));

        z.body.vx = Math.sin(z.yaw) * moveSpeed;
        z.body.vz = Math.cos(z.yaw) * moveSpeed;
        const colliders = world.queryColliders(
          z.body.x - 2.5,
          z.body.x + 2.5,
          z.body.z - 2.5,
          z.body.z + 2.5,
          this.colliderScratch
        );
        movePlayerCylinder(
          z.body,
          dt,
          colliders,
          world.bounds,
          (gx, gz) => world.getGroundHeight(gx, gz, z.body.y)
        );
        z.walkPhase += dt * (moveSpeed * 2.8);
      }

      z.rig.root.position.set(z.body.x, z.body.y, z.body.z);
      z.rig.root.rotation.set(0, z.yaw, 0);

      if (z.rig.shouldAnimateJoints) {
        animateZombieRig(
          z.rig,
          z.archetype,
          z.walkPhase,
          moveSpeed / Math.max(0.5, spec.chaseSpeed),
          z.attackAnim,
          0,
          z.screamAnim
        );
      }
    }

    // Apply combined zombie door-push pressure against Bazooka staff door (1 + braced props required)
    if (bazookaDoor) {
      const doorRes = bazookaDoor.applyZombieDoorPush(bazookaDoorPushers, world.grabbables, dt);
      if (doorRes === 'forced_open') {
        this.callbacks.onZombieHitSound(false);
      }
    }
  }

  /**
   * Makes ambient pedestrian NPCs panic, scream, and sprint away whenever a zombie
   * comes within 11.5 m. Zero per-frame allocations & LOD-guarded limb animation.
   */
  private updateNpcPanicFlee(dt: number, world: World, playerPos: THREE.Vector3): void {
    const npcs = world.ragdollNpcs;
    this.lastWorldNpcsRef = npcs;
    if (npcs.length === 0) return;

    if (this.globalNpcScreamCooldown > 0) {
      this.globalNpcScreamCooldown = Math.max(0, this.globalNpcScreamCooldown - dt);
    }

    // Grow parallel state arrays lazily once
    while (this.npcFleeTimers.length < npcs.length) {
      this.npcFleeTimers.push(0);
      this.npcScreamCooldowns.push(0);
      this.npcFleePhases.push(Math.random() * Math.PI * 2);
      this.npcFleeDirX.push(0);
      this.npcFleeDirZ.push(1);
    }

    const panicRadiusSq = 11.5 * 11.5;

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (npc.ragdollActive || !npc.rig.root.visible) {
        if (npc.fleeing) npc.fleeing = false;
        continue;
      }

      if (this.npcScreamCooldowns[i] > 0) {
        this.npcScreamCooldowns[i] = Math.max(0, this.npcScreamCooldowns[i] - dt);
      }

      const nx = npc.rig.root.position.x;
      const ny = npc.rig.root.position.y;
      const nz = npc.rig.root.position.z;

      // Check closest living zombie
      let closestDistSq = panicRadiusSq;
      let threatX = 0;
      let threatZ = 0;
      let threatened = false;

      for (let zIdx = 0; zIdx < this.zombies.length; zIdx++) {
        const z = this.zombies[zIdx];
        if (!z.active || z.state === 'dead') continue;
        const dx = nx - z.body.x;
        const dz = nz - z.body.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < closestDistSq && Math.abs(ny - z.body.y) < 3.0) {
          closestDistSq = dSq;
          threatX = z.body.x;
          threatZ = z.body.z;
          threatened = true;
        }
      }

      if (threatened) {
        const wasFleeing = Boolean(npc.fleeing);
        npc.fleeing = true;
        this.npcFleeTimers[i] = 7.5;
        const dx = nx - threatX;
        const dz = nz - threatZ;
        const len = Math.hypot(dx, dz) || 1;
        this.npcFleeDirX[i] = dx / len;
        this.npcFleeDirZ[i] = dz / len;

        // Scream in terror when first spotting a zombie (or periodically while chased)
        if ((!wasFleeing || this.npcScreamCooldowns[i] <= 0) && this.globalNpcScreamCooldown <= 0) {
          this.npcScreamCooldowns[i] = 4.5 + Math.random() * 3.5;
          this.globalNpcScreamCooldown = 0.85;
          const distPlayer = Math.hypot(nx - playerPos.x, nz - playerPos.z);
          this.callbacks.onNpcPanicScream?.(distPlayer, i % 2 === 0);
          // Screaming pedestrian also creates a noise impulse that draws nearby zombies
          this.perception.emitNoise(nx, ny, nz, 26, 6, false);
        }
      }

      if (this.npcFleeTimers[i] > 0) {
        this.npcFleeTimers[i] -= dt;
        if (this.npcFleeTimers[i] <= 0) {
          npc.fleeing = false;
          continue;
        }

        const fleeSpeed = 4.9;
        const body = this.npcFleeBodyScratch;
        body.x = nx;
        body.y = ny;
        body.z = nz;
        body.vx = this.npcFleeDirX[i] * fleeSpeed;
        body.vz = this.npcFleeDirZ[i] * fleeSpeed;

        const colliders = world.queryColliders(
          nx - 2.0,
          nx + 2.0,
          nz - 2.0,
          nz + 2.0,
          this.colliderScratch
        );
        movePlayerCylinder(
          body,
          dt,
          colliders,
          world.bounds,
          (gx, gz) => world.getGroundHeight(gx, gz, ny)
        );

        npc.rig.root.position.set(body.x, body.y, body.z);
        npc.rig.root.rotation.y = Math.atan2(this.npcFleeDirX[i], this.npcFleeDirZ[i]);

        // Panicked sprint animation with arms raised in terror (LOD-guarded)
        this.npcFleePhases[i] += dt * 13.5;
        if (npc.rig.shouldAnimateJoints) {
          const ph = this.npcFleePhases[i];
          const stride = Math.sin(ph);
          npc.rig.torso.rotation.x = 0.22;
          npc.rig.head.rotation.y = Math.sin(ph * 0.6) * 0.35;
          npc.rig.leftLeg.rotation.x = stride * 0.85;
          npc.rig.rightLeg.rotation.x = -stride * 0.85;
          npc.rig.leftArm.rotation.x = -2.45 + Math.sin(ph * 1.4) * 0.35;
          npc.rig.rightArm.rotation.x = -2.45 - Math.sin(ph * 1.4) * 0.35;
          npc.rig.leftArm.rotation.z = 0.35;
          npc.rig.rightArm.rotation.z = -0.35;
        }
      }
    }
  }

  private executeMeleeAttack(
    z: ZombieAgent,
    spec: (typeof ZOMBIE_ARCHETYPES)[ZombieArchetypeId],
    playerPos: THREE.Vector3,
    playerInVehicle: boolean,
    defenseSpec: ReturnType<ZombieDefenseController['getSiteSpec']> | null
  ): void {
    const distPlayer = Math.hypot(z.body.x - playerPos.x, z.body.z - playerPos.z);
    if (!playerInVehicle && distPlayer <= spec.attackRange + 0.5 && Math.abs(z.body.y - playerPos.y) < 1.8) {
      this.callbacks.onPlayerDamaged(spec.attackDamage, spec.name);
      return;
    }
    if (z.isDefenseWave && defenseSpec) {
      const distCore = Math.hypot(z.body.x - defenseSpec.coreX, z.body.z - defenseSpec.coreZ);
      if (distCore <= spec.attackRange + 1.2) {
        this.defense.damageCore(spec.attackDamage);
      }
    }
  }

  private fireAcidProjectile(
    z: ZombieAgent,
    tx: number,
    ty: number,
    tz: number,
    distToPlayer: number
  ): void {
    for (let i = 0; i < this.acidProjectiles.length; i++) {
      const p = this.acidProjectiles[i];
      if (p.active) continue;
      p.active = true;
      p.x = z.body.x;
      p.y = z.body.y + 1.45;
      p.z = z.body.z;
      const dx = tx - p.x;
      const dz = tz - p.z;
      const horiz = Math.hypot(dx, dz) || 1;
      const flightTime = Math.max(0.45, Math.min(1.2, horiz / 13.5));
      p.vx = dx / flightTime;
      p.vz = dz / flightTime;
      p.vy = (ty - p.y + 0.5 * 9.8 * flightTime * flightTime) / flightTime;
      p.life = flightTime + 0.4;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.visible = true;
      this.callbacks.onZombieAcidSpit(distToPlayer);
      return;
    }
  }

  private updateAcidHazards(dt: number, world: World, playerPos: THREE.Vector3): void {
    for (let i = 0; i < this.acidProjectiles.length; i++) {
      const p = this.acidProjectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      const groundY = world.getGroundHeight(p.x, p.z, p.y);
      if (p.y <= groundY + 0.08 || p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        this.spawnAcidPuddle(p.x, groundY + 0.03, p.z);
      }
    }

    for (let i = 0; i < this.acidPuddles.length; i++) {
      const pud = this.acidPuddles[i];
      if (!pud.active) continue;
      pud.life -= dt;
      if (pud.life <= 0) {
        pud.active = false;
        pud.mesh.visible = false;
        continue;
      }
      pud.mat.opacity = Math.min(0.72, (pud.life / pud.maxLife) * 0.9);
      if (this.acidDamageCooldown <= 0) {
        const d = Math.hypot(playerPos.x - pud.x, playerPos.z - pud.z);
        if (d <= pud.radius && Math.abs(playerPos.y - pud.y) < 1.2) {
          this.acidDamageCooldown = 0.85;
          this.callbacks.onPlayerDamaged(8, 'Säurepfütze');
        }
      }
    }
  }

  private spawnAcidPuddle(x: number, y: number, z: number): void {
    for (let i = 0; i < this.acidPuddles.length; i++) {
      const pud = this.acidPuddles[i];
      if (pud.active) continue;
      pud.active = true;
      pud.x = x;
      pud.y = y;
      pud.z = z;
      pud.life = pud.maxLife;
      pud.mesh.position.set(x, y, z);
      pud.mesh.visible = true;
      return;
    }
  }

  private damageZombie(
    z: ZombieAgent,
    damage: number,
    headshot: boolean,
    rewardPlayer: boolean
  ): boolean {
    z.hp -= damage;
    z.staggerTimer = Math.max(z.staggerTimer, headshot ? 0.35 : 0.18);
    this.callbacks.onZombieHitSound(headshot);

    if (z.hp <= 0) {
      z.hp = 0;
      z.state = 'dead';
      z.deathTimer = 0;
      this.kills++;
      if (rewardPlayer) {
        const spec = ZOMBIE_ARCHETYPES[z.archetype];
        this.callbacks.onZombieKilled(spec.rewardCash, spec.name, headshot);
      }
      return true;
    }
    return false;
  }

  private deactivateZombie(z: ZombieAgent): void {
    z.active = false;
    z.isDefenseWave = false;
    z.state = 'wander';
    z.rig.root.visible = false;
    z.rig.root.rotation.set(0, 0, 0);
  }

  private findNearestZombieForAlly(
    ax: number,
    ay: number,
    az: number,
    maxRange: number
  ): { x: number; z: number; hit: (dmg: number) => void } | null {
    let bestDist = maxRange;
    let bestIdx = -1;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active || z.state === 'dead') continue;
      if (Math.abs(z.body.y - ay) > 3.5) continue;
      const d = Math.hypot(z.body.x - ax, z.body.z - az);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return null;
    this.allyTargetIndex = bestIdx;
    this.allyTargetScratch.x = this.zombies[bestIdx].body.x;
    this.allyTargetScratch.z = this.zombies[bestIdx].body.z;
    return this.allyTargetScratch;
  }

  public getNearestAmbulanceSirenSource(
    px: number,
    pz: number,
    out: THREE.Vector3
  ): { pos: THREE.Vector3; dist: number } | null {
    if (!this.enabled || this.lastEra !== '1986') return null;
    return this.ambulances.getNearestSirenSource(px, pz, out);
  }

  public getMinimapMarkers(): readonly MinimapZombieMarker[] {
    this.minimapMarkers.length = 0;
    if (!this.enabled || this.lastEra !== '1986') return this.minimapMarkers;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active || z.state === 'dead') continue;
      this.minimapMarkers.push({
        x: z.body.x,
        z: z.body.z,
        alerted: z.state === 'chase' || z.state === 'investigate',
        archetype: z.archetype,
      });
    }
    this.ambulances.appendMinimapMarkers(this.minimapMarkers);
    return this.minimapMarkers;
  }

  public getDefenseMinimapMarker(): MinimapDefenseMarker | null {
    if (!this.enabled || this.lastEra !== '1986') return null;
    return this.defense.getMinimapMarker();
  }

  public getHudSnapshot(): ZombieHudSnapshot | null {
    if (!this.enabled || this.lastEra !== '1986') return null;

    let activeCount = 0;
    let defenseAlive = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active || z.state === 'dead') continue;
      activeCount++;
      if (z.isDefenseWave) defenseAlive++;
    }

    const cfg = getPhaseConfig(this.phase);
    return {
      enabled: true,
      phase: this.phase,
      phaseTitle: cfg ? cfg.shortLabel : 'AUSBRUCH',
      activeZombies: activeCount,
      kills: this.kills,
      noiseLevel: this.perception.getPlayerNoiseLevel(),
      noiseLabel: this.perception.getPlayerNoiseLabel(),
      defenseActive: this.defense.isActive(),
      defenseSiteName: this.defense.getSiteSpec().shortName,
      defenseWave: this.defense.getWave(),
      defenseMaxWaves: this.defense.getMaxWaves(),
      defenseRemaining: defenseAlive + this.defense.getToSpawnCount(),
      defensePrepSec: this.defense.getPrepRemainingSec(),
      coreHpPct: this.defense.getCoreHpPct(),
      downedTimerSec: Math.ceil(this.downedTimer),
    };
  }

  public getDevStatus(): ZombieDevStatus {
    let activeCount = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      if (this.zombies[i].active && this.zombies[i].state !== 'dead') activeCount++;
    }
    return {
      enabled: this.enabled,
      phase: this.phase,
      phaseMode: this.phaseMode,
      activeZombies: activeCount,
      kills: this.kills,
      noisePct: Math.round(this.perception.getPlayerNoiseLevel() * 100),
      defenseActive: this.defense.isActive(),
      defenseSiteId: this.defense.getSiteId(),
      defenseWave: this.defense.getWave(),
    };
  }

  public buildNetSnapshot(out: NetZombieTuple[]): readonly NetZombieTuple[] {
    out.length = 0;
    if (!this.enabled) return out;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.active) continue;
      out.push([
        z.index,
        ARCHETYPE_CODES.indexOf(z.archetype),
        Math.round(z.body.x * 100) / 100,
        Math.round(z.body.y * 100) / 100,
        Math.round(z.body.z * 100) / 100,
        Math.round(z.yaw * 100) / 100,
        Math.round(z.hp),
        STATE_CODES.indexOf(z.state),
      ]);
    }
    return out;
  }

  public applyNetSnapshot(tuples: readonly NetZombieTuple[]): void {
    if (!this.enabled) return;
    const seen = this.netSeenScratch;
    seen.fill(0);
    for (let i = 0; i < tuples.length; i++) {
      const [idx, , x, y, z, yaw, hp, stateCode] = tuples[i];
      const agent = this.zombies[idx];
      if (!agent) continue;
      seen[idx] = 1;
      agent.active = true;
      agent.body.x = x;
      agent.body.y = y;
      agent.body.z = z;
      agent.yaw = yaw;
      agent.hp = hp;
      agent.state = STATE_CODES[stateCode] ?? 'wander';
      agent.rig.root.position.set(x, y, z);
      agent.rig.root.rotation.set(agent.state === 'dead' ? Math.PI * 0.48 : 0, yaw, 0);
      agent.rig.root.visible = true;
    }
    for (let i = 0; i < this.zombies.length; i++) {
      if (!seen[i] && this.zombies[i].active) {
        this.deactivateZombie(this.zombies[i]);
      }
    }
  }
}
