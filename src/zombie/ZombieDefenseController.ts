import * as THREE from 'three';
import { buildCharacterRig, type CharacterRig } from '../world/kit/CharacterFactory';
import { getSolidMaterial } from '../world/kit/MaterialLibrary';
import {
  DEFENSE_SITES,
  type DefenseSiteId,
  type DefenseSiteSpec,
  type MinimapDefenseMarker,
  type ZombieArchetypeId,
} from './ZombieTypes';

export interface BarricadeRuntime {
  readonly id: string;
  readonly label: string;
  readonly root: THREE.Group;
  readonly planks: THREE.Mesh[];
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  hp: number;
  maxHp: number;
}

interface SoloAllyAgent {
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  fireCooldown: number;
}

export interface DefenseWaveSpawnOrder {
  archetype: ZombieArchetypeId;
  x: number;
  y: number;
  z: number;
}

export interface DefenseCallbacks {
  onToast: (msg: string) => void;
  onWaveStart: (wave: number, siteName: string) => void;
  onWaveClear: (wave: number, rewardCash: number) => void;
  onVictory: (siteName: string, rewardCash: number) => void;
  onDefeat: (siteName: string) => void;
  onAllyShoot: (fromX: number, fromY: number, fromZ: number) => void;
  onSupplyClaimed: () => void;
}

const MAX_WAVES = 5;
const PREP_DURATION_SEC = 14;
const BARRICADE_MAX_HP = 120;
const CORE_MAX_HP = 250;

const WAVE_COUNTS = [8, 12, 16, 20, 24] as const;

/**
 * Co-op & Solo Survival Defense Controller:
 * - Supports 3 iconic Palm City '86 defense sites (Hotel Hedera, Bazooka Imbiss, Sunset Parkhaus)
 * - Procedural emergency generator beacon, repairable barricades ([F]), supply crate ([F])
 * - 5 escalating waves with prep breaks, cash/ammo rewards, and 2 AI allies when playing solo
 * - Zero extra Three.js lights (emissive-only beacon bulb) and zero per-frame allocations
 */
export class ZombieDefenseController {
  private readonly root: THREE.Group;
  private readonly beaconGroup: THREE.Group;
  private readonly beaconBulbMat: THREE.MeshStandardMaterial;
  private readonly supplyCrateGroup: THREE.Group;
  private readonly supplyLidMat: THREE.MeshStandardMaterial;
  private readonly barricadePool: BarricadeRuntime[] = [];
  private readonly soloAllies: SoloAllyAgent[] = [];

  private active = false;
  private siteId: DefenseSiteId = 'hedera';
  private wave = 0;
  private prepTimer = 0;
  private toSpawnInWave = 0;
  private spawnTimer = 0;
  private coreHp = CORE_MAX_HP;
  private supplyAvailable = false;
  private activeBarricadeCount = 0;
  private soloAlliesEnabled = false;

  constructor(parent: THREE.Group, private readonly callbacks: DefenseCallbacks) {
    this.root = new THREE.Group();
    this.root.name = 'ZombieDefenseRoot';
    this.root.visible = false;
    parent.add(this.root);

    // Procedural Emergency Generator & Radio Beacon
    this.beaconGroup = new THREE.Group();
    const genMat = getSolidMaterial(0xd97706, 0.55, 0.45);
    const darkMetal = getSolidMaterial(0x1f242c, 0.5, 0.65);
    this.beaconBulbMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2222,
      emissiveIntensity: 1.65,
      roughness: 0.18,
    });

    const genBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.78), genMat);
    genBase.position.set(0, 0.425, 0);
    genBase.castShadow = true;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.35, 8), darkMetal);
    mast.position.set(0, 1.55, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this.beaconBulbMat);
    bulb.position.set(0, 2.75, 0);
    this.beaconGroup.add(genBase, mast, bulb);
    this.root.add(this.beaconGroup);

    // Procedural Ammo & Medkit Supply Crate (lights up between waves)
    this.supplyCrateGroup = new THREE.Group();
    const crateMat = getSolidMaterial(0x2f4f38, 0.72, 0.2);
    this.supplyLidMat = new THREE.MeshStandardMaterial({
      color: 0x38f29c,
      emissive: 0x1ee688,
      emissiveIntensity: 1.25,
      roughness: 0.3,
    });
    const crateBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.62), crateMat);
    crateBox.position.set(0, 0.26, 0);
    crateBox.castShadow = true;
    const crateStrip = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.08, 0.14), this.supplyLidMat);
    crateStrip.position.set(0, 0.53, 0);
    this.supplyCrateGroup.add(crateBox, crateStrip);
    this.supplyCrateGroup.visible = false;
    this.root.add(this.supplyCrateGroup);

    // Pre-allocate 3 repairable wooden/metal barricades
    const postMat = getSolidMaterial(0x3a3228, 0.85, 0.1);
    const plankMat = getSolidMaterial(0x8c6239, 0.88, 0.05);
    const warnMat = getSolidMaterial(0xeab308, 0.65, 0.15);

    for (let i = 0; i < 3; i++) {
      const bRoot = new THREE.Group();
      const postGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
      const postL = new THREE.Mesh(postGeo, postMat);
      postL.position.set(-1.85, 0.575, 0);
      const postR = new THREE.Mesh(postGeo, postMat);
      postR.position.set(1.85, 0.575, 0);
      bRoot.add(postL, postR);

      const planks: THREE.Mesh[] = [];
      for (let p = 0; p < 3; p++) {
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(3.85, 0.22, 0.09),
          p === 1 ? warnMat : plankMat
        );
        plank.position.set(0, 0.28 + p * 0.32, 0);
        plank.castShadow = true;
        bRoot.add(plank);
        planks.push(plank);
      }

      bRoot.visible = false;
      this.root.add(bRoot);
      this.barricadePool.push({
        id: `barricade-${i}`,
        label: 'Barrikade',
        root: bRoot,
        planks,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        width: 4.2,
        hp: BARRICADE_MAX_HP,
        maxHp: BARRICADE_MAX_HP,
      });
    }

    // Pre-allocate 2 Solo Co-op AI Defenders (PCPD Officer + Hotel Security)
    const allyConfigs = [
      { shirtHex: 0x1b345c, pantsHex: 0x121f38, skinHex: 0xe6b48e, hairHex: 0x241a14, capHex: 0x162642 },
      { shirtHex: 0x234e4d, pantsHex: 0x1c1e26, skinHex: 0xc98f68, hairHex: 0x18161a, capHex: 0x1a3838 },
    ];
    const gunMat = getSolidMaterial(0x1e222b, 0.35, 0.72);
    const gunGeo = new THREE.BoxGeometry(0.06, 0.1, 0.34);

    for (let i = 0; i < allyConfigs.length; i++) {
      const cfg = allyConfigs[i];
      const rig = buildCharacterRig({
        shirtHex: cfg.shirtHex,
        pantsHex: cfg.pantsHex,
        skinHex: cfg.skinHex,
        hairHex: cfg.hairHex,
        capHex: cfg.capHex,
        shoeHex: 0x141418,
        hasGlasses: true,
      });
      const rifle = new THREE.Mesh(gunGeo, gunMat);
      rifle.position.set(0, -0.22, 0.14);
      rig.rightForearm.add(rifle);
      rig.root.visible = false;
      this.root.add(rig.root);

      this.soloAllies.push({
        rig,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        fireCooldown: 0.6 + i * 0.4,
      });
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public getSiteId(): DefenseSiteId {
    return this.siteId;
  }

  public getSiteSpec(): DefenseSiteSpec {
    return DEFENSE_SITES[this.siteId];
  }

  public getWave(): number {
    return this.wave;
  }

  public getMaxWaves(): number {
    return MAX_WAVES;
  }

  public getPrepRemainingSec(): number {
    return Math.ceil(this.prepTimer);
  }

  public getToSpawnCount(): number {
    return this.toSpawnInWave;
  }

  public getCoreHpPct(): number {
    return Math.max(0, Math.round((this.coreHp / CORE_MAX_HP) * 100));
  }

  public start(siteId: DefenseSiteId, hasRemotePeers: boolean): void {
    this.siteId = siteId;
    const spec = DEFENSE_SITES[siteId];
    this.active = true;
    this.wave = 1;
    this.prepTimer = 6; // Short initial countdown
    this.toSpawnInWave = WAVE_COUNTS[0];
    this.spawnTimer = 0.5;
    this.coreHp = CORE_MAX_HP;
    this.supplyAvailable = false;

    this.root.visible = true;
    this.beaconGroup.position.set(spec.coreX, spec.coreY, spec.coreZ);
    this.supplyCrateGroup.position.set(spec.supplyX, spec.supplyY, spec.supplyZ);
    this.supplyCrateGroup.visible = false;

    // Position barricades for this site
    this.activeBarricadeCount = Math.min(this.barricadePool.length, spec.barricades.length);
    for (let i = 0; i < this.barricadePool.length; i++) {
      const b = this.barricadePool[i];
      if (i < this.activeBarricadeCount) {
        const bSpec = spec.barricades[i];
        b.x = bSpec.x;
        b.y = bSpec.y;
        b.z = bSpec.z;
        b.yaw = bSpec.yaw;
        b.width = bSpec.width;
        b.hp = BARRICADE_MAX_HP;
        b.root.position.set(b.x, b.y, b.z);
        b.root.rotation.y = b.yaw;
        b.root.visible = true;
        this.syncBarricadePlanks(b);
      } else {
        b.root.visible = false;
      }
    }

    // Spawn 2 AI allies when playing solo (hidden when real co-op players are present)
    this.soloAlliesEnabled = !hasRemotePeers;
    for (let i = 0; i < this.soloAllies.length; i++) {
      const ally = this.soloAllies[i];
      const pos = spec.allyPositions[i];
      if (this.soloAlliesEnabled && pos) {
        ally.x = pos.x;
        ally.y = pos.y;
        ally.z = pos.z;
        ally.yaw = pos.yaw;
        ally.rig.root.position.set(pos.x, pos.y, pos.z);
        ally.rig.root.rotation.y = pos.yaw;
        ally.rig.root.visible = true;
      } else {
        ally.rig.root.visible = false;
      }
    }

    this.callbacks.onToast(
      `🛡️ Koop-Verteidigung gestartet: ${spec.name}! Halte 5 Wellen stand & repariere Barrikaden mit [F].`
    );
  }

  public stop(): void {
    this.active = false;
    this.wave = 0;
    this.prepTimer = 0;
    this.toSpawnInWave = 0;
    this.supplyAvailable = false;
    this.root.visible = false;
    this.supplyCrateGroup.visible = false;
    for (let i = 0; i < this.barricadePool.length; i++) {
      this.barricadePool[i].root.visible = false;
    }
    for (let i = 0; i < this.soloAllies.length; i++) {
      this.soloAllies[i].rig.root.visible = false;
    }
  }

  private syncBarricadePlanks(b: BarricadeRuntime): void {
    const ratio = b.hp / b.maxHp;
    b.planks[0].visible = ratio > 0.05;
    b.planks[1].visible = ratio > 0.35;
    b.planks[2].visible = ratio > 0.68;
  }

  /** Checks if a zombie is close enough to attack a standing barricade. */
  public findBlockingBarricade(zx: number, zy: number, zz: number): BarricadeRuntime | null {
    if (!this.active) return null;
    for (let i = 0; i < this.activeBarricadeCount; i++) {
      const b = this.barricadePool[i];
      if (b.hp <= 0) continue;
      if (Math.abs(b.y - zy) > 2.0) continue;
      const distSq = (b.x - zx) * (b.x - zx) + (b.z - zz) * (b.z - zz);
      if (distSq <= 2.3 * 2.3) {
        return b;
      }
    }
    return null;
  }

  public damageBarricade(barricade: BarricadeRuntime, dmg: number): void {
    if (barricade.hp <= 0) return;
    barricade.hp = Math.max(0, barricade.hp - dmg);
    this.syncBarricadePlanks(barricade);
    if (barricade.hp <= 0) {
      this.callbacks.onToast('⚠️ Eine Barrikade wurde durchbrochen — mit [F] wieder aufbauen!');
    }
  }

  public damageCore(dmg: number): void {
    if (!this.active || this.coreHp <= 0) return;
    this.coreHp = Math.max(0, this.coreHp - dmg);
    if (this.coreHp <= 0) {
      const name = DEFENSE_SITES[this.siteId].name;
      this.stop();
      this.callbacks.onDefeat(name);
    }
  }

  /** Returns an interaction prompt if the player is near a damaged barricade or active supply crate. */
  public getNearbyPrompt(px: number, py: number, pz: number): string | null {
    if (!this.active) return null;

    if (this.supplyAvailable) {
      const spec = DEFENSE_SITES[this.siteId];
      const d = Math.hypot(px - spec.supplyX, pz - spec.supplyZ);
      if (d <= 2.6 && Math.abs(py - spec.supplyY) <= 2.0) {
        return '[F] Nachschubkiste öffnen (+Munition & +50 HP)';
      }
    }

    for (let i = 0; i < this.activeBarricadeCount; i++) {
      const b = this.barricadePool[i];
      if (b.hp >= b.maxHp) continue;
      const d = Math.hypot(px - b.x, pz - b.z);
      if (d <= 2.9 && Math.abs(py - b.y) <= 2.0) {
        const pct = Math.round((b.hp / b.maxHp) * 100);
        return `[F] Barrikade reparieren (${pct}%)`;
      }
    }

    return null;
  }

  /** Handles `[F]` interaction for supply crates and barricades. Returns true if consumed. */
  public tryInteract(px: number, py: number, pz: number): boolean {
    if (!this.active) return false;

    if (this.supplyAvailable) {
      const spec = DEFENSE_SITES[this.siteId];
      const d = Math.hypot(px - spec.supplyX, pz - spec.supplyZ);
      if (d <= 2.6 && Math.abs(py - spec.supplyY) <= 2.0) {
        this.supplyAvailable = false;
        this.supplyCrateGroup.visible = false;
        this.callbacks.onSupplyClaimed();
        return true;
      }
    }

    for (let i = 0; i < this.activeBarricadeCount; i++) {
      const b = this.barricadePool[i];
      if (b.hp >= b.maxHp) continue;
      const d = Math.hypot(px - b.x, pz - b.z);
      if (d <= 2.9 && Math.abs(py - b.y) <= 2.0) {
        b.hp = Math.min(b.maxHp, b.hp + 45);
        this.syncBarricadePlanks(b);
        this.callbacks.onToast(`🔨 Barrikade verstärkt (${Math.round((b.hp / b.maxHp) * 100)}%)`);
        return true;
      }
    }

    return false;
  }

  public repairBarricadeByIndex(index: number): void {
    const b = this.barricadePool[index];
    if (!b || !this.active) return;
    b.hp = Math.min(b.maxHp, b.hp + 45);
    this.syncBarricadePlanks(b);
  }

  /**
   * Advances defense wave timers, pulses beacon, updates solo allies, and returns
   * a spawn order when a new wave zombie should be spawned (or null).
   */
  public update(
    elapsed: number,
    dt: number,
    aliveDefenseZombies: number,
    hasRemotePeers: boolean,
    findNearestZombie: (x: number, y: number, z: number, maxRange: number) => {
      x: number;
      z: number;
      hit: (dmg: number) => void;
    } | null
  ): DefenseWaveSpawnOrder | null {
    if (!this.active) return null;

    // Pulse emergency beacon bulb (emissive only, zero lights)
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.5);
    this.beaconBulbMat.emissiveIntensity = 0.6 + pulse * 1.35;

    // Toggle solo allies dynamically if a co-op peer joins/leaves
    const shouldShowAllies = !hasRemotePeers;
    if (shouldShowAllies !== this.soloAlliesEnabled) {
      this.soloAlliesEnabled = shouldShowAllies;
      for (let i = 0; i < this.soloAllies.length; i++) {
        this.soloAllies[i].rig.root.visible = shouldShowAllies;
      }
    }

    // Update solo AI defenders
    if (this.soloAlliesEnabled) {
      for (let i = 0; i < this.soloAllies.length; i++) {
        const ally = this.soloAllies[i];
        ally.fireCooldown = Math.max(0, ally.fireCooldown - dt);
        const target = findNearestZombie(ally.x, ally.y, ally.z, 26);
        if (target) {
          ally.yaw = Math.atan2(target.x - ally.x, target.z - ally.z);
          ally.rig.root.rotation.y = ally.yaw;
          if (ally.rig.shouldAnimateJoints) {
            ally.rig.rightArm.rotation.x = -1.45;
            ally.rig.leftArm.rotation.x = -1.15;
          }
          if (ally.fireCooldown <= 0) {
            ally.fireCooldown = 0.95 + Math.random() * 0.45;
            target.hit(24);
            this.callbacks.onAllyShoot(ally.x, ally.y + 1.45, ally.z);
          }
        } else if (ally.rig.shouldAnimateJoints) {
          ally.rig.rightArm.rotation.x = -0.35;
          ally.rig.leftArm.rotation.x = -0.2;
        }
      }
    }

    // Prep break countdown between waves
    if (this.prepTimer > 0) {
      this.prepTimer -= dt;
      if (this.prepTimer <= 0) {
        this.prepTimer = 0;
        this.callbacks.onWaveStart(this.wave, DEFENSE_SITES[this.siteId].name);
      }
      return null;
    }

    // Spawn remaining zombies for current wave
    if (this.toSpawnInWave > 0 && aliveDefenseZombies < 18) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.85, 2.1 - this.wave * 0.22);
        this.toSpawnInWave--;
        const spec = DEFENSE_SITES[this.siteId];
        const pt = spec.spawnPoints[Math.floor(Math.random() * spec.spawnPoints.length)];
        return {
          archetype: this.pickWaveArchetype(this.wave),
          x: pt.x + (Math.random() - 0.5) * 3.2,
          y: pt.y,
          z: pt.z + (Math.random() - 0.5) * 3.2,
        };
      }
      return null;
    }

    // Wave cleared?
    if (this.toSpawnInWave === 0 && aliveDefenseZombies === 0) {
      const reward = 250 + this.wave * 150;
      if (this.wave >= MAX_WAVES) {
        const name = DEFENSE_SITES[this.siteId].name;
        this.stop();
        this.callbacks.onVictory(name, reward + 500);
        return null;
      }
      this.callbacks.onWaveClear(this.wave, reward);
      this.wave++;
      this.prepTimer = PREP_DURATION_SEC;
      this.toSpawnInWave = WAVE_COUNTS[this.wave - 1] ?? 24;
      this.supplyAvailable = true;
      this.supplyCrateGroup.visible = true;
    }

    return null;
  }

  private pickWaveArchetype(wave: number): ZombieArchetypeId {
    const r = Math.random();
    if (wave <= 1) return r < 0.78 ? 'walker' : 'runner';
    if (wave === 2) return r < 0.55 ? 'walker' : r < 0.88 ? 'runner' : 'spitter';
    if (wave === 3) return r < 0.42 ? 'walker' : r < 0.7 ? 'runner' : r < 0.86 ? 'spitter' : 'brute';
    if (wave === 4) {
      if (r < 0.34) return 'walker';
      if (r < 0.62) return 'runner';
      if (r < 0.78) return 'spitter';
      if (r < 0.92) return 'brute';
      return 'screamer';
    }
    if (r < 0.28) return 'walker';
    if (r < 0.54) return 'runner';
    if (r < 0.72) return 'spitter';
    if (r < 0.88) return 'brute';
    return 'screamer';
  }

  public getMinimapMarker(): MinimapDefenseMarker | null {
    if (!this.active) return null;
    const spec = DEFENSE_SITES[this.siteId];
    return {
      x: spec.coreX,
      z: spec.coreZ,
      radius: spec.defenseRadius,
      active: true,
      label: spec.shortName,
    };
  }
}
