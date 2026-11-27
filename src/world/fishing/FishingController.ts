import * as THREE from 'three';
import { WATER_Y } from '../CityLayout';
import {
  FISHING_CATCHES,
  RARITY_LABELS,
  rollFishingCatch,
  type FishingCatchRoll,
  type FishingHooks,
  type FishingHudSnapshot,
  type FishingPhase,
} from './FishingCatalog';
import {
  buildBobberRig,
  buildCatchPreviewMesh,
  buildFishingRodRig,
  createRipplePool,
  type FishingBobberRig,
  type FishingRodRig,
  type RipplePool,
} from './FishingModels';

export interface FishingSpotSpec {
  readonly id: string;
  readonly label: string;
  readonly standPos: THREE.Vector3;
  readonly facingYaw: number;
  readonly castDirX: number;
  readonly castDirZ: number;
}

const LINE_SEGMENTS = 12;
const BITE_WINDOW_SEC = 2.25;
const CAST_FLIGHT_SEC = 0.68;
const CAUGHT_DISPLAY_SEC = 2.35;
const ESCAPED_DISPLAY_SEC = 1.6;
const MAX_TENSION_SNAP_SEC = 0.72;

/**
 * Pure state machine + zero-allocation 3D visual rig for Palm Pier fishing.
 * Supports both Desktop (hold Space/LMB to charge cast & reel) and VR (hand-held rod & cast flick).
 */
export class FishingController {
  public readonly dynamicRoot: THREE.Group;

  private readonly rodRig: FishingRodRig;
  private readonly bobberRig: FishingBobberRig;
  private readonly ripples: RipplePool;
  private readonly lineGeo: THREE.BufferGeometry;
  private readonly linePositions: Float32Array;
  private readonly lineMesh: THREE.Line;
  private readonly catchPreviewRoot: THREE.Group;
  private readonly catchMeshMap = new Map<string, THREE.Group>();

  private hooks: FishingHooks | null = null;
  private activeSpot: FishingSpotSpec | null = null;
  private phase: FishingPhase = 'idle';
  private phaseTimer = 0;

  // Cast / Wait / Bite / Reel state
  private castPower = 0.5;
  private castChargeDir = 1;
  private waitTargetSec = 4.0;
  private nibbleCooldown = 1.6;
  private activeCatch: FishingCatchRoll | null = null;
  private reelProgress = 0;
  private lineTension = 0;
  private overTensionTimer = 0;
  private fishThrashing = false;
  private thrashTimer = 0;
  private reelTickTimer = 0;
  private lastCatchLabel: string | null = null;
  private wasActionDown = false;
  private vrExternalRodPose = false;

  // Records for the live Palm Pier scoreboard
  private sessionCatches = 0;
  private biggestCatchLabel = 'Noch kein Rekord';
  private biggestWeightKg = 0;

  // Scratch vectors (zero hot-loop allocations)
  private readonly bobberStart = new THREE.Vector3();
  private readonly bobberTarget = new THREE.Vector3();
  private readonly bobberPos = new THREE.Vector3();
  private readonly tipWorldPos = new THREE.Vector3();
  private readonly catchStartPos = new THREE.Vector3();
  private readonly catchEndPos = new THREE.Vector3();

  private onBoardDirty?: () => void;

  constructor(hooks?: FishingHooks, onBoardDirty?: () => void) {
    this.hooks = hooks ?? null;
    this.onBoardDirty = onBoardDirty;

    this.dynamicRoot = new THREE.Group();
    this.dynamicRoot.name = 'PalmPierFishing:Dynamic';
    this.dynamicRoot.visible = false;

    this.rodRig = buildFishingRodRig();
    this.bobberRig = buildBobberRig();
    this.ripples = createRipplePool(10);

    // Pre-allocated fishing line buffer
    this.linePositions = new Float32Array((LINE_SEGMENTS + 1) * 3);
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xe2f4ff,
      transparent: true,
      opacity: 0.82,
    });
    this.lineMesh = new THREE.Line(this.lineGeo, lineMat);
    this.lineMesh.frustumCulled = false;

    // Pre-build all 12 catch preview meshes once so catching never allocates geometry
    this.catchPreviewRoot = new THREE.Group();
    this.catchPreviewRoot.visible = false;
    for (let i = 0; i < FISHING_CATCHES.length; i++) {
      const def = FISHING_CATCHES[i];
      const mesh = buildCatchPreviewMesh(def);
      mesh.visible = false;
      this.catchPreviewRoot.add(mesh);
      this.catchMeshMap.set(def.id, mesh);
    }

    this.dynamicRoot.add(
      this.rodRig.root,
      this.bobberRig.root,
      this.lineMesh,
      this.ripples.group,
      this.catchPreviewRoot
    );
  }

  public setHooks(hooks: FishingHooks): void {
    this.hooks = hooks;
  }

  public isFishing(): boolean {
    return this.phase !== 'idle';
  }

  public getPhase(): FishingPhase {
    return this.phase;
  }

  public getActiveSpot(): FishingSpotSpec | null {
    return this.activeSpot;
  }

  public getScoreboardStats(): { catches: number; biggestLabel: string } {
    return { catches: this.sessionCatches, biggestLabel: this.biggestCatchLabel };
  }

  public startAtSpot(spot: FishingSpotSpec): { standPos: THREE.Vector3; facingYaw: number } {
    this.activeSpot = spot;
    this.phase = 'ready';
    this.phaseTimer = 0;
    this.castPower = 0.5;
    this.castChargeDir = 1;
    this.reelProgress = 0;
    this.lineTension = 0;
    this.overTensionTimer = 0;
    this.fishThrashing = false;
    this.activeCatch = null;
    this.wasActionDown = false;
    this.vrExternalRodPose = false;

    this.dynamicRoot.visible = true;
    this.bobberRig.root.visible = false;
    this.lineMesh.visible = false;
    this.catchPreviewRoot.visible = false;
    this.ripples.clear();
    this.positionRodForDesktop(0);
    this.rodRig.setBend(0);

    this.hooks?.onNotice(
      '🎣 Angelrute bereit! [Leertaste] / [LMB] halten zum Auswerfen · [F] zum Beenden.'
    );
    return { standPos: spot.standPos, facingYaw: spot.facingYaw };
  }

  public stopFishing(): void {
    if (this.phase === 'idle') return;
    this.phase = 'idle';
    this.activeSpot = null;
    this.activeCatch = null;
    this.fishThrashing = false;
    this.vrExternalRodPose = false;
    this.dynamicRoot.visible = false;
    this.bobberRig.root.visible = false;
    this.lineMesh.visible = false;
    this.catchPreviewRoot.visible = false;
    this.ripples.clear();
  }

  /**
   * Allows VrFishingSystem to drive the 3D fishing rod directly from the right VR hand.
   */
  public setVrRodTransform(worldPos: THREE.Vector3, worldQuat: THREE.Quaternion): void {
    this.vrExternalRodPose = true;
    this.rodRig.root.position.copy(worldPos);
    this.rodRig.root.quaternion.copy(worldQuat);
  }

  /**
   * Triggers a cast directly (used by VR hand-flick gesture).
   */
  public triggerVrCast(power01: number): void {
    if (this.phase !== 'ready' && this.phase !== 'charging' && this.phase !== 'caught' && this.phase !== 'escaped') {
      return;
    }
    this.castPower = Math.max(0.25, Math.min(1, power01));
    this.launchCast();
  }

  public update(elapsed: number, dt: number, actionDown: boolean): void {
    if (this.phase === 'idle' || !this.activeSpot) return;
    const clampedDt = Math.min(dt, 0.05);
    const justPressed = actionDown && !this.wasActionDown;
    const justReleased = !actionDown && this.wasActionDown;
    this.wasActionDown = actionDown;

    this.phaseTimer += clampedDt;
    this.ripples.update(clampedDt);

    if (!this.vrExternalRodPose) {
      this.positionRodForDesktop(elapsed);
    }

    switch (this.phase) {
      case 'ready':
        this.rodRig.setBend(0, Math.sin(elapsed * 1.4) * 0.02);
        if (justPressed) {
          this.phase = 'charging';
          this.phaseTimer = 0;
          this.castPower = 0.25;
          this.castChargeDir = 1;
        }
        break;

      case 'charging':
        this.castPower += this.castChargeDir * clampedDt * 1.35;
        if (this.castPower >= 1) {
          this.castPower = 1;
          this.castChargeDir = -1;
        } else if (this.castPower <= 0.18) {
          this.castPower = 0.18;
          this.castChargeDir = 1;
        }
        // Pull rod slightly back while charging
        this.rodRig.setBend(-0.18 * this.castPower, 0);
        if (justReleased) {
          this.launchCast();
        }
        break;

      case 'casting':
        this.updateCastingPhase(clampedDt);
        break;

      case 'waiting':
        this.updateWaitingPhase(elapsed, clampedDt, justPressed);
        break;

      case 'bite':
        this.updateBitePhase(elapsed, clampedDt, justPressed);
        break;

      case 'reeling':
        this.updateReelingPhase(elapsed, clampedDt, actionDown);
        break;

      case 'caught':
        this.updateCaughtPhase(elapsed);
        if (this.phaseTimer > 0.45 && justPressed) {
          this.phase = 'ready';
          this.phaseTimer = 0;
          this.catchPreviewRoot.visible = false;
        } else if (this.phaseTimer >= CAUGHT_DISPLAY_SEC) {
          this.phase = 'ready';
          this.phaseTimer = 0;
          this.catchPreviewRoot.visible = false;
        }
        break;

      case 'escaped':
        this.rodRig.setBend(0);
        if (this.phaseTimer >= ESCAPED_DISPLAY_SEC || (this.phaseTimer > 0.35 && justPressed)) {
          this.phase = 'ready';
          this.phaseTimer = 0;
        }
        break;
    }

    this.vrExternalRodPose = false;
  }

  public getHudSnapshot(): FishingHudSnapshot | null {
    if (this.phase === 'idle') return null;

    const basket = this.hooks?.getBasketSummary() ?? {
      totalCount: 0,
      fishCount: 0,
      easterEggCount: 0,
      baseTotal: 0,
      bazookaTotal: 0,
      harborTotal: 0,
    };

    let statusTitle = 'PALM PIER — BEREIT';
    let hintText = '[Leertaste] / [LMB] halten zum Auswerfen · [F] Beenden';
    let biteUrgency = 0;

    if (this.phase === 'charging') {
      statusTitle = 'WURFSTÄRKE LADEN';
      hintText = 'Loslassen zum Auswerfen!';
    } else if (this.phase === 'casting') {
      statusTitle = 'SCHWIMMER FLIEGT…';
      hintText = 'Gleich landet der Köder im Wasser';
    } else if (this.phase === 'waiting') {
      statusTitle = 'WARTEN AUF BISS…';
      hintText = 'Achte auf den Schwimmer · [Leertaste] zum Einholen';
    } else if (this.phase === 'bite') {
      statusTitle = '⚡ BISS! JETZT ANSCHLAGEN!';
      hintText = 'SOFORT [Leertaste] / [LMB] drücken!';
      biteUrgency = Math.max(0, 1 - this.phaseTimer / BITE_WINDOW_SEC);
    } else if (this.phase === 'reeling') {
      statusTitle = this.fishThrashing ? '🌊 GEGENWEHR — KURZ LOCKER LASSEN!' : '🎣 EINHOLEN!';
      hintText = this.fishThrashing
        ? 'Schnurspannung sinken lassen!'
        : '[Leertaste] / [LMB] halten zum Einkurbeln';
    } else if (this.phase === 'caught') {
      statusTitle = '🏆 FANG GELANDET!';
      hintText = this.lastCatchLabel ?? 'Im Fangkorb verstaut!';
    } else if (this.phase === 'escaped') {
      statusTitle = '💨 ENTKOMMEN!';
      hintText = 'Gleich nochmal auswerfen…';
    }

    return {
      active: true,
      phase: this.phase,
      statusTitle,
      hintText,
      castPower: this.castPower,
      reelProgress: this.reelProgress,
      lineTension: this.lineTension,
      fishThrashing: this.fishThrashing,
      biteUrgency,
      basketCount: basket.totalCount,
      basketValue: basket.baseTotal,
      lastCatchLabel: this.lastCatchLabel,
    };
  }

  private positionRodForDesktop(elapsed: number): void {
    const spot = this.activeSpot;
    if (!spot) return;

    const rightX = Math.cos(spot.facingYaw);
    const rightZ = -Math.sin(spot.facingYaw);
    const fwdX = -Math.sin(spot.facingYaw);
    const fwdZ = -Math.cos(spot.facingYaw);

    this.rodRig.root.position.set(
      spot.standPos.x + rightX * 0.34 + fwdX * 0.32,
      spot.standPos.y + 1.18 + Math.sin(elapsed * 1.8) * 0.012,
      spot.standPos.z + rightZ * 0.34 + fwdZ * 0.32
    );

    const pitchUp =
      this.phase === 'charging'
        ? 0.42 + this.castPower * 0.45
        : this.phase === 'reeling'
          ? 0.38 + this.lineTension * 0.22
          : 0.26;
    this.rodRig.root.rotation.set(pitchUp, spot.facingYaw, -0.08, 'YXZ');
  }

  private launchCast(): void {
    const spot = this.activeSpot;
    if (!spot) return;

    this.phase = 'casting';
    this.phaseTimer = 0;
    this.catchPreviewRoot.visible = false;

    this.rodRig.root.updateMatrixWorld(true);
    this.rodRig.tipAnchor.getWorldPosition(this.bobberStart);

    const dist = 7.5 + this.castPower * 11.5;
    const lateral = (Math.random() - 0.5) * 1.6;
    const perpX = -spot.castDirZ;
    const perpZ = spot.castDirX;

    this.bobberTarget.set(
      spot.standPos.x + spot.castDirX * dist + perpX * lateral,
      WATER_Y + 0.04,
      spot.standPos.z + spot.castDirZ * dist + perpZ * lateral
    );
    this.bobberPos.copy(this.bobberStart);
    this.bobberRig.root.position.copy(this.bobberPos);
    this.bobberRig.root.visible = true;
    this.lineMesh.visible = true;
    this.bobberRig.glowMat.emissive.setHex(0xffd166);
    this.bobberRig.glowMat.emissiveIntensity = 1.45;

    this.hooks?.onPlaySfx?.('cast');
    this.hooks?.onHaptic?.('cast', this.castPower);
  }

  private updateCastingPhase(_dt: number): void {
    const t = Math.min(1, this.phaseTimer / CAST_FLIGHT_SEC);
    const arcH = 3.2 + this.castPower * 2.4;

    this.bobberPos.lerpVectors(this.bobberStart, this.bobberTarget, t);
    this.bobberPos.y += Math.sin(t * Math.PI) * arcH;
    this.bobberRig.root.position.copy(this.bobberPos);
    this.rodRig.setBend(Math.sin(t * Math.PI) * 0.35);
    this.updateLineGeometry(0.15);

    if (t >= 1) {
      this.phase = 'waiting';
      this.phaseTimer = 0;
      this.waitTargetSec = 2.6 + Math.random() * 4.6;
      this.nibbleCooldown = 1.2 + Math.random() * 1.5;
      this.ripples.spawn(this.bobberTarget.x, WATER_Y, this.bobberTarget.z, 5.2);
      this.hooks?.onPlaySfx?.('splash');
    }
  }

  private updateWaitingPhase(elapsed: number, dt: number, justPressed: boolean): void {
    if (justPressed) {
      // Early recall
      this.phase = 'ready';
      this.phaseTimer = 0;
      this.bobberRig.root.visible = false;
      this.lineMesh.visible = false;
      this.rodRig.setBend(0);
      return;
    }

    const waveY =
      WATER_Y +
      Math.sin(this.bobberTarget.x * 0.18 - elapsed * 1.25 + this.bobberTarget.z * 0.06) * 0.11 +
      Math.cos(elapsed * 2.1) * 0.03;

    // Occasional teaser nibble to build anticipation
    this.nibbleCooldown -= dt;
    let nibbleDip = 0;
    if (this.nibbleCooldown <= 0 && this.waitTargetSec - this.phaseTimer > 0.9) {
      nibbleDip = -0.14;
      this.nibbleCooldown = 1.6 + Math.random() * 1.8;
      this.ripples.spawn(this.bobberTarget.x, WATER_Y, this.bobberTarget.z, 2.4);
      this.hooks?.onHaptic?.('tension', 0.25);
    }

    this.bobberPos.set(this.bobberTarget.x, waveY + nibbleDip, this.bobberTarget.z);
    this.bobberRig.root.position.copy(this.bobberPos);
    this.rodRig.setBend(nibbleDip < 0 ? 0.18 : 0.04, Math.sin(elapsed * 1.6) * 0.015);
    this.updateLineGeometry(0.55);

    if (this.phaseTimer >= this.waitTargetSec) {
      const atmosphere = this.hooks?.getAtmosphereBonus?.();
      this.activeCatch = rollFishingCatch(this.castPower, atmosphere);
      this.phase = 'bite';
      this.phaseTimer = 0;
      this.bobberRig.glowMat.emissive.setHex(0xff3e9d);
      this.bobberRig.glowMat.emissiveIntensity = 2.1;
      this.ripples.spawn(this.bobberTarget.x, WATER_Y, this.bobberTarget.z, 6.2);
      this.hooks?.onPlaySfx?.('bite');
      this.hooks?.onHaptic?.('bite', 0.88);
    }
  }

  private updateBitePhase(elapsed: number, _dt: number, justPressed: boolean): void {
    const jitter = Math.sin(elapsed * 32) * 0.09;
    this.bobberPos.set(
      this.bobberTarget.x + jitter,
      WATER_Y - 0.22 + Math.sin(elapsed * 26) * 0.05,
      this.bobberTarget.z + Math.cos(elapsed * 28) * 0.09
    );
    this.bobberRig.root.position.copy(this.bobberPos);
    this.rodRig.setBend(0.58 + Math.sin(elapsed * 24) * 0.14, jitter * 0.6);
    this.updateLineGeometry(0.05);

    if (justPressed && this.activeCatch) {
      this.phase = 'reeling';
      this.phaseTimer = 0;
      this.reelProgress = 0.14;
      this.lineTension = 0.28;
      this.overTensionTimer = 0;
      this.fishThrashing = false;
      this.thrashTimer = 0.8 + Math.random() * 1.1;
      this.reelTickTimer = 0;
      this.ripples.spawn(this.bobberPos.x, WATER_Y, this.bobberPos.z, 5.5);
      this.hooks?.onPlaySfx?.('splash');
      this.hooks?.onHaptic?.('bite', 0.65);
      return;
    }

    if (this.phaseTimer >= BITE_WINDOW_SEC) {
      this.triggerEscape('💨 Zu spät angeschlagen — der Fang ist wieder abgetaucht!');
    }
  }

  private updateReelingPhase(elapsed: number, dt: number, actionDown: boolean): void {
    const roll = this.activeCatch;
    const spot = this.activeSpot;
    if (!roll || !spot) return;

    const fight = roll.def.fightStrength;

    // Toggle between calm & thrashing intervals
    this.thrashTimer -= dt;
    if (this.thrashTimer <= 0) {
      this.fishThrashing = !this.fishThrashing;
      this.thrashTimer = this.fishThrashing
        ? 0.65 + fight * 0.85 + Math.random() * 0.55
        : 1.0 + (1 - fight * 0.45) * 1.15 + Math.random() * 0.6;
      if (this.fishThrashing) {
        this.ripples.spawn(this.bobberPos.x, WATER_Y, this.bobberPos.z, 4.8);
        this.hooks?.onPlaySfx?.('splash');
        this.hooks?.onHaptic?.('tension', 0.55 + fight * 0.35);
      }
    }

    if (actionDown) {
      const progressRate = (1 / roll.def.reelDurationSec) * (this.fishThrashing ? 0.55 : 1.15);
      this.reelProgress = Math.min(1, this.reelProgress + progressRate * dt);
      const tensionGain = (this.fishThrashing ? 0.65 + fight * 0.55 : 0.24 + fight * 0.16) * dt;
      this.lineTension = Math.min(1, this.lineTension + tensionGain);

      this.rodRig.reelCrank.rotation.x += dt * 16;
      this.reelTickTimer -= dt;
      if (this.reelTickTimer <= 0) {
        this.reelTickTimer = this.fishThrashing ? 0.14 : 0.2;
        this.hooks?.onPlaySfx?.('reel');
        this.hooks?.onHaptic?.('tension', 0.18 + this.lineTension * 0.55);
      }
    } else {
      const slip = (this.fishThrashing ? 0.08 + fight * 0.09 : 0.02) * dt;
      this.reelProgress = Math.max(0.02, this.reelProgress - slip);
      this.lineTension = Math.max(0, this.lineTension - 0.58 * dt);
    }

    // Check snap
    if (this.lineTension >= 0.98) {
      this.overTensionTimer += dt;
      if (this.overTensionTimer >= MAX_TENSION_SNAP_SEC) {
        this.hooks?.onPlaySfx?.('snap');
        this.triggerEscape('💥 Schnur gerissen! Bei Gegenwehr kurz locker lassen!');
        return;
      }
    } else {
      this.overTensionTimer = Math.max(0, this.overTensionTimer - dt * 2.0);
    }

    // Move bobber steadily toward pier edge with thrash sway
    const nearX = spot.standPos.x + spot.castDirX * 2.1;
    const nearZ = spot.standPos.z + spot.castDirZ * 2.1;
    const swayAmt = this.fishThrashing ? 1.15 + fight * 0.8 : 0.32;
    const sway = Math.sin(elapsed * (this.fishThrashing ? 9.5 : 3.2)) * swayAmt;
    const perpX = -spot.castDirZ;
    const perpZ = spot.castDirX;

    this.bobberPos.set(
      THREE.MathUtils.lerp(this.bobberTarget.x, nearX, this.reelProgress) + perpX * sway,
      WATER_Y + (this.fishThrashing ? -0.14 + Math.sin(elapsed * 22) * 0.08 : 0.02),
      THREE.MathUtils.lerp(this.bobberTarget.z, nearZ, this.reelProgress) + perpZ * sway
    );
    this.bobberRig.root.position.copy(this.bobberPos);
    this.bobberRig.glowMat.emissive.setHex(this.fishThrashing ? 0xff2a55 : 0x2cf6ff);
    this.bobberRig.glowMat.emissiveIntensity = this.fishThrashing ? 2.2 : 1.5;

    const bend = 0.25 + this.lineTension * 0.82;
    const wobble = this.fishThrashing ? Math.sin(elapsed * 24) * 0.12 : 0;
    this.rodRig.setBend(bend, wobble);
    this.updateLineGeometry(0.02);

    if (this.reelProgress >= 1) {
      this.completeCatch(roll);
    }
  }

  private completeCatch(roll: FishingCatchRoll): void {
    const spot = this.activeSpot;
    if (!spot) return;

    this.phase = 'caught';
    this.phaseTimer = 0;
    this.bobberRig.root.visible = false;
    this.lineMesh.visible = false;
    this.rodRig.setBend(0.1);

    // Activate matching 3D catch preview mesh
    for (const [id, mesh] of this.catchMeshMap) {
      mesh.visible = id === roll.def.id;
    }
    this.catchStartPos.copy(this.bobberPos);
    this.catchEndPos.set(
      spot.standPos.x + spot.castDirX * 1.35,
      spot.standPos.y + 1.38,
      spot.standPos.z + spot.castDirZ * 1.35
    );
    this.catchPreviewRoot.position.copy(this.catchStartPos);
    this.catchPreviewRoot.visible = true;

    const rarityLabel = RARITY_LABELS[roll.def.rarity];
    const weightStr =
      roll.def.category === 'fish' ? `${roll.weightKg.toFixed(1).replace('.', ',')} kg · ` : '';
    const icon = roll.def.category === 'fish' ? '🐟' : '🎁';
    this.lastCatchLabel = `${icon} ${roll.def.name} (${weightStr}${rarityLabel} · $${roll.def.basePrice})`;

    this.sessionCatches++;
    if (roll.def.category === 'fish' && roll.weightKg >= this.biggestWeightKg) {
      this.biggestWeightKg = roll.weightKg;
      this.biggestCatchLabel = `${roll.def.name} (${roll.weightKg.toFixed(1).replace('.', ',')} kg)`;
    } else if (this.biggestWeightKg === 0) {
      this.biggestCatchLabel = roll.def.name;
    }
    this.onBoardDirty?.();

    const isRare = roll.def.rarity === 'rare' || roll.def.rarity === 'legendary';
    this.hooks?.onPlaySfx?.(isRare ? 'catch_rare' : 'catch');
    this.hooks?.onHaptic?.('catch', isRare ? 1.0 : 0.7);
    this.hooks?.onAddCatch(roll.def.id, roll.def.name, roll.def.rarity, roll.def.basePrice);
    this.hooks?.onNotice(`${this.lastCatchLabel} — ${roll.def.flavorText}`);
  }

  private updateCaughtPhase(elapsed: number): void {
    const leapT = Math.min(1, this.phaseTimer / 0.55);
    const ease = 1 - (1 - leapT) * (1 - leapT);
    this.catchPreviewRoot.position.lerpVectors(this.catchStartPos, this.catchEndPos, ease);
    this.catchPreviewRoot.position.y += Math.sin(leapT * Math.PI) * 1.15;
    if (leapT >= 1) {
      this.catchPreviewRoot.position.y += Math.sin(elapsed * 4.2) * 0.04;
    }
    this.catchPreviewRoot.rotation.y = elapsed * 2.6;
    this.catchPreviewRoot.rotation.z = Math.sin(elapsed * 9.0) * 0.12;
  }

  private triggerEscape(message: string): void {
    this.phase = 'escaped';
    this.phaseTimer = 0;
    this.activeCatch = null;
    this.fishThrashing = false;
    this.bobberRig.root.visible = false;
    this.lineMesh.visible = false;
    this.rodRig.setBend(0);
    this.hooks?.onNotice(message);
  }

  private updateLineGeometry(sagMeters: number): void {
    this.rodRig.root.updateMatrixWorld(true);
    this.rodRig.tipAnchor.getWorldPosition(this.tipWorldPos);

    for (let i = 0; i <= LINE_SEGMENTS; i++) {
      const t = i / LINE_SEGMENTS;
      const x = THREE.MathUtils.lerp(this.tipWorldPos.x, this.bobberPos.x, t);
      const z = THREE.MathUtils.lerp(this.tipWorldPos.z, this.bobberPos.z, t);
      const sag = Math.sin(t * Math.PI) * sagMeters;
      const y = THREE.MathUtils.lerp(this.tipWorldPos.y, this.bobberPos.y + 0.16, t) - sag;

      const idx = i * 3;
      this.linePositions[idx] = x;
      this.linePositions[idx + 1] = y;
      this.linePositions[idx + 2] = z;
    }
    this.lineGeo.attributes.position.needsUpdate = true;
  }
}
