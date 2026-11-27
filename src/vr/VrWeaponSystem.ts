import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import { getWeaponById, type WeaponId } from '../player/PlayerLoadout';
import type { RagdollNpc, World } from '../types';
import {
  buildVrHeldMagazine,
  buildVrHeldWeaponRig,
  buildVrHolsterVisual,
  type VrHeldWeaponRig,
  type VrHolsterVisual,
} from './VrWeaponMeshKit';

export interface VrWeaponUpdateInput {
  dt: number;
  elapsed: number;
  active: boolean;
  allowHolsterAndMelee: boolean;
  allowTwoHandAndReload: boolean;
  equippedWeapon: WeaponId;
  ownedWeapons: readonly WeaponId[];
  ammo: Record<WeaponId, number>;
  cameraRig: THREE.Object3D;
  localHeadPos: THREE.Vector3;
  localHeadYaw: number;
  leftGripSpace: THREE.Object3D;
  rightGripSpace: THREE.Object3D;
  rightRaySpace: THREE.Object3D;
  leftGripDown: boolean;
  rightGripDown: boolean;
  leftHoldingProp: boolean;
  rightHoldingProp: boolean;
  world: World;
  pulseHaptics: (hand: 'left' | 'right', intensity: number, durationMs: number) => void;
}

export interface VrWeaponFrameResult {
  /** True when the left grip is occupied by a magazine or foregrip (suppress prop grab). */
  leftGripBusy: boolean;
  /** True when the right grip is hovering/interacting with a body holster (suppress prop grab). */
  rightGripBusy: boolean;
  /** True while holding a long gun with both hands for steadier aim. */
  twoHanded: boolean;
  /** Current magazine round count for the equipped firearm (null for melee/unarmed). */
  magAmmo: number | null;
  /** Max magazine capacity for the equipped firearm (null for melee/unarmed). */
  magCapacity: number | null;
  /** Short German status prompt for the VR wrist HUD. */
  statusHint: string | null;
}

export interface VrWeaponCallbacks {
  onEquipWeapon: (weaponId: WeaponId, fromHolster: boolean) => void;
  onHolsterAudio: (draw: boolean) => void;
  onMagAudio: (stage: 'grab' | 'insert') => void;
  onPumpAudio: (forward: boolean) => void;
  onReloadComplete: (weaponId: WeaponId, loadedRounds: number) => void;
  onMeleeHitNpc: (
    npc: RagdollNpc,
    dirX: number,
    dirZ: number,
    strength: number,
    isBat: boolean,
    isShove: boolean
  ) => void;
  onMeleeHitPolice: (
    hitPos: THREE.Vector3,
    radius: number,
    damage: number,
    isBat: boolean,
    isShove: boolean
  ) => boolean;
  onMeleeHitProp: (isBat: boolean, isShove: boolean, intensity: number) => void;
}

interface HolsterSlot {
  readonly weaponId: WeaponId;
  readonly localOffset: THREE.Vector3;
  readonly reachRadius: number;
  readonly visual: VrHolsterVisual;
  hoveredRight: boolean;
}

interface HandKinematics {
  readonly prevPos: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  hasPrev: boolean;
  meleeCooldown: number;
}

const HOLSTER_SPECS: ReadonlyArray<{
  weaponId: WeaponId;
  label: string;
  accentHex: number;
  x: number;
  y: number;
  z: number;
  reach: number;
}> = [
  { weaponId: 'pistol', label: 'PISTOLE', accentHex: 0x2cf6ff, x: 0.23, y: -0.66, z: -0.02, reach: 0.24 },
  { weaponId: 'smg', label: 'MAC-10', accentHex: 0xff3e9d, x: -0.23, y: -0.66, z: -0.02, reach: 0.24 },
  { weaponId: 'shotgun', label: 'PUMPGUN', accentHex: 0xff9f1c, x: 0.22, y: -0.1, z: 0.16, reach: 0.27 },
  { weaponId: 'rifle', label: 'GEWEHR', accentHex: 0xa78bfa, x: -0.22, y: -0.1, z: 0.16, reach: 0.27 },
  { weaponId: 'bat', label: 'SCHLÄGER', accentHex: 0xff3e9d, x: 0.17, y: -0.56, z: 0.19, reach: 0.24 },
];

const AMMO_POUCH_OFFSET = new THREE.Vector3(-0.14, -0.64, -0.15);
const AMMO_POUCH_REACH = 0.23;
const FOREGRIP_GRAB_RADIUS = 0.21;
const FOREGRIP_RELEASE_DIST = 0.44;
const MAGWELL_INSERT_RADIUS = 0.18;

const PUNCH_MIN_SPEED = 2.35;
const SHOVE_MIN_SPEED = 2.85;
const BAT_MIN_SPEED = 2.05;
const MELEE_COOLDOWN_SEC = 0.36;

/**
 * Full physical VR weapon & body-interaction system:
 * - Hip & shoulder body holsters with haptic proximity pulse and Grip draw/stow
 * - 3D held weapon models in the VR right hand with recoil animation
 * - Two-hand foregrip stabilization for long guns (shotgun & rifle)
 * - Physical belt-pouch magazine reloading + shotgun pump-action racking
 * - Real hand-velocity melee combat (punches, open-hand shoves, baseball bat swings)
 *
 * Zero hot-loop allocations (all meshes and scratch math objects are pre-allocated).
 */
export class VrWeaponSystem {
  private readonly callbacks: VrWeaponCallbacks;
  private readonly bodyHolsterRoot = new THREE.Group();
  private readonly weaponWorldRoot = new THREE.Group();
  private readonly heldMagRoot = new THREE.Group();
  private readonly barrelLaserMesh: THREE.Mesh;
  private readonly barrelLaserMat: THREE.MeshBasicMaterial;

  private readonly holsters: HolsterSlot[] = [];
  private readonly ammoPouchVisual: VrHolsterVisual;
  private ammoPouchHoveredLeft = false;

  private readonly weaponRigs = new Map<WeaponId, VrHeldWeaponRig>();
  private readonly heldMagMeshes = new Map<WeaponId, THREE.Group>();

  private readonly magAmmo: Record<WeaponId, number> = {
    none: 0,
    bat: 0,
    pistol: 0,
    smg: 0,
    shotgun: 0,
    rifle: 0,
  };
  private readonly magInitialized: Record<WeaponId, boolean> = {
    none: true,
    bat: true,
    pistol: false,
    smg: false,
    shotgun: false,
    rifle: false,
  };

  private torsoLocalYaw = 0;
  private hasTorsoYaw = false;
  private prevLeftGripDown = false;
  private prevRightGripDown = false;

  // Two-hand stabilization, pump-action & physical magazine reload state
  private twoHandActive = false;
  private foregripHoveredLeft = false;
  private shotgunNeedsPump = false;
  private pumpPulledBack = false;
  private pumpAnimPos = 0; // 0 = forward, 1 = pulled back
  private heldMagWeapon: WeaponId | null = null;
  private recoilAmount = 0;
  private magInsertPulse = 0;

  private readonly leftKin: HandKinematics = {
    prevPos: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    hasPrev: false,
    meleeCooldown: 0,
  };
  private readonly rightKin: HandKinematics = {
    prevPos: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    hasPrev: false,
    meleeCooldown: 0,
  };

  // Pre-allocated scratch math objects (zero per-frame allocations)
  private readonly leftWorldPos = new THREE.Vector3();
  private readonly leftWorldQuat = new THREE.Quaternion();
  private readonly rightWorldPos = new THREE.Vector3();
  private readonly rightWorldQuat = new THREE.Quaternion();
  private readonly rightRayWorldQuat = new THREE.Quaternion();
  private readonly slotWorldPos = new THREE.Vector3();
  private readonly foregripWorldPos = new THREE.Vector3();
  private readonly magwellWorldPos = new THREE.Vector3();
  private readonly barrelDirTmp = new THREE.Vector3();
  private readonly stabilizedDir = new THREE.Vector3(0, 0, -1);
  private readonly rightUpTmp = new THREE.Vector3();
  private readonly rightSideTmp = new THREE.Vector3();
  private readonly orthoUpTmp = new THREE.Vector3();
  private readonly lookMatTmp = new THREE.Matrix4();
  private readonly lookQuatTmp = new THREE.Quaternion();
  private readonly recoilQuatTmp = new THREE.Quaternion();
  private readonly recoilAxisX = new THREE.Vector3(1, 0, 0);
  private readonly deltaTmp = new THREE.Vector3();
  private readonly meleeHitPosTmp = new THREE.Vector3();
  private readonly npcPosTmp = new THREE.Vector3();
  private readonly propPosTmp = new THREE.Vector3();
  private readonly lastAimOrigin = new THREE.Vector3();
  private readonly lastAimDir = new THREE.Vector3(0, 0, -1);
  private readonly lastMuzzlePos = new THREE.Vector3();
  private hasValidAim = false;

  constructor(scene: THREE.Scene, cameraRig: THREE.Object3D, callbacks: VrWeaponCallbacks) {
    this.callbacks = callbacks;

    this.bodyHolsterRoot.name = 'vr-body-holsters';
    this.bodyHolsterRoot.visible = false;
    cameraRig.add(this.bodyHolsterRoot);

    this.weaponWorldRoot.name = 'vr-held-weapon-root';
    this.weaponWorldRoot.visible = false;
    scene.add(this.weaponWorldRoot);

    this.heldMagRoot.name = 'vr-held-mag-root';
    this.heldMagRoot.visible = false;
    scene.add(this.heldMagRoot);

    // Thin barrel-aligned laser sight (turns crisp cyan when two-hand stabilized)
    const laserGeo = new THREE.CylinderGeometry(0.0018, 0.0018, 12, 6);
    laserGeo.translate(0, 6, 0);
    laserGeo.rotateX(-Math.PI * 0.5);
    this.barrelLaserMat = new THREE.MeshBasicMaterial({
      color: 0xff3e9d,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.barrelLaserMesh = new THREE.Mesh(laserGeo, this.barrelLaserMat);
    this.barrelLaserMesh.visible = false;
    this.weaponWorldRoot.add(this.barrelLaserMesh);

    // Pre-build body holster visuals
    for (let i = 0; i < HOLSTER_SPECS.length; i++) {
      const s = HOLSTER_SPECS[i];
      const visual = buildVrHolsterVisual(s.label, s.accentHex, s.weaponId);
      visual.root.position.set(s.x, s.y, s.z);
      this.bodyHolsterRoot.add(visual.root);
      this.holsters.push({
        weaponId: s.weaponId,
        localOffset: new THREE.Vector3(s.x, s.y, s.z),
        reachRadius: s.reach,
        visual,
        hoveredRight: false,
      });
    }

    this.ammoPouchVisual = buildVrHolsterVisual('MAGAZIN', 0xffd166, 'ammo');
    this.ammoPouchVisual.root.position.copy(AMMO_POUCH_OFFSET);
    this.bodyHolsterRoot.add(this.ammoPouchVisual.root);

    // Pre-build all 5 VR weapon rigs and reloadable magazine meshes
    const weaponIds: ReadonlyArray<WeaponId> = ['pistol', 'smg', 'shotgun', 'rifle', 'bat'];
    for (let i = 0; i < weaponIds.length; i++) {
      const id = weaponIds[i];
      const rig = buildVrHeldWeaponRig(id);
      rig.root.visible = false;
      this.weaponWorldRoot.add(rig.root);
      this.weaponRigs.set(id, rig);

      if (id !== 'bat') {
        const magMesh = buildVrHeldMagazine(id);
        magMesh.visible = false;
        this.heldMagRoot.add(magMesh);
        this.heldMagMeshes.set(id, magMesh);
      }
    }
  }

  public reset(): void {
    this.bodyHolsterRoot.visible = false;
    this.weaponWorldRoot.visible = false;
    this.heldMagRoot.visible = false;
    this.twoHandActive = false;
    this.foregripHoveredLeft = false;
    this.heldMagWeapon = null;
    this.pumpPulledBack = false;
    this.recoilAmount = 0;
    this.magInsertPulse = 0;
    this.hasValidAim = false;
    this.hasTorsoYaw = false;
    this.leftKin.hasPrev = false;
    this.rightKin.hasPrev = false;
    this.ammoPouchHoveredLeft = false;
    for (let i = 0; i < this.holsters.length; i++) {
      this.holsters[i].hoveredRight = false;
    }
  }

  public isTwoHanded(): boolean {
    return this.twoHandActive;
  }

  /**
   * Copies the live 3D weapon muzzle position & (two-hand stabilized) aim direction.
   * Returns false if no VR firearm is currently held.
   */
  public getWeaponAimRay(
    originOut: THREE.Vector3,
    dirOut: THREE.Vector3,
    muzzleOut?: THREE.Vector3
  ): boolean {
    if (!this.hasValidAim) return false;
    originOut.copy(this.lastAimOrigin);
    dirOut.copy(this.lastAimDir);
    if (muzzleOut) muzzleOut.copy(this.lastMuzzlePos);
    return true;
  }

  /**
   * Checks VR magazine & shotgun pump-action chamber state before firing a round.
   * Consumes 1 magazine round and applies visual recoil when ready.
   */
  public tryConsumeVrShot(
    weaponId: WeaponId,
    totalReserve: number
  ): 'ready' | 'need_reload' | 'need_pump' | 'no_ammo' {
    const rig = this.weaponRigs.get(weaponId);
    if (!rig || rig.magCapacity <= 0) return 'ready';

    this.syncMagWithReserve(weaponId, totalReserve);

    if (totalReserve <= 0) return 'no_ammo';
    if (rig.isPumpShotgun && this.shotgunNeedsPump) return 'need_pump';
    if (this.magAmmo[weaponId] <= 0) return 'need_reload';

    this.magAmmo[weaponId] = Math.max(0, this.magAmmo[weaponId] - 1);
    if (rig.isPumpShotgun && this.magAmmo[weaponId] > 0) {
      this.shotgunNeedsPump = true;
      this.pumpPulledBack = false;
    }

    const baseKick =
      weaponId === 'shotgun' ? 1.0 : weaponId === 'rifle' ? 0.58 : weaponId === 'smg' ? 0.38 : 0.52;
    const stabScale = this.twoHandActive ? 0.36 : 1.0;
    this.recoilAmount = Math.min(1.15, this.recoilAmount + baseKick * stabScale);
    return 'ready';
  }

  public update(input: VrWeaponUpdateInput): VrWeaponFrameResult {
    const emptyResult: VrWeaponFrameResult = {
      leftGripBusy: false,
      rightGripBusy: false,
      twoHanded: false,
      magAmmo: null,
      magCapacity: null,
      statusHint: null,
    };

    if (!input.active) {
      this.reset();
      return emptyResult;
    }

    const dt = Math.max(1e-4, Math.min(input.dt, 0.05));
    input.cameraRig.updateMatrixWorld(false);
    input.leftGripSpace.updateMatrixWorld(true);
    input.rightGripSpace.updateMatrixWorld(true);
    input.rightRaySpace.updateMatrixWorld(true);
    input.leftGripSpace.getWorldPosition(this.leftWorldPos);
    input.leftGripSpace.getWorldQuaternion(this.leftWorldQuat);
    input.rightGripSpace.getWorldPosition(this.rightWorldPos);
    input.rightGripSpace.getWorldQuaternion(this.rightWorldQuat);
    input.rightRaySpace.getWorldQuaternion(this.rightRayWorldQuat);

    this.updateHandVelocity(dt, this.leftKin, this.leftWorldPos);
    this.updateHandVelocity(dt, this.rightKin, this.rightWorldPos);

    // Smooth torso yaw so glancing sideways doesn't spin waist holsters away from your hands
    if (!this.hasTorsoYaw) {
      this.torsoLocalYaw = input.localHeadYaw;
      this.hasTorsoYaw = true;
    } else {
      const yawDiff = wrapAngle(input.localHeadYaw - this.torsoLocalYaw);
      const deadzone = 0.36; // ~20 deg free head glance
      if (Math.abs(yawDiff) > deadzone) {
        const excess = yawDiff - Math.sign(yawDiff) * deadzone;
        this.torsoLocalYaw = wrapAngle(this.torsoLocalYaw + excess * Math.min(1, dt * 7.5));
      }
    }
    this.bodyHolsterRoot.position.copy(input.localHeadPos);
    this.bodyHolsterRoot.rotation.set(0, this.torsoLocalYaw, 0);
    this.bodyHolsterRoot.visible = input.allowHolsterAndMelee || input.allowTwoHandAndReload;
    this.bodyHolsterRoot.updateMatrixWorld(true);

    const activeRig =
      input.equippedWeapon !== 'none' ? (this.weaponRigs.get(input.equippedWeapon) ?? null) : null;
    const totalReserve = input.ammo[input.equippedWeapon] ?? 0;
    if (activeRig && activeRig.magCapacity > 0) {
      this.syncMagWithReserve(input.equippedWeapon, totalReserve);
    }

    // 1. Body Holsters (Hip & Shoulder draw / stow)
    const rightHolsterBusy = input.allowHolsterAndMelee
      ? this.updateBodyHolsters(input)
      : this.hideWeaponHolsters();

    // 2. Held 3D Weapon Transform, Two-Hand Foregrip Stabilization & Shotgun Pump
    if (activeRig) {
      this.updateHeldWeaponAndTwoHand(dt, input, activeRig);
    } else {
      this.weaponWorldRoot.visible = false;
      this.twoHandActive = false;
      this.foregripHoveredLeft = false;
      this.hasValidAim = false;
    }

    // 3. Physical Belt Magazine Reload
    const leftMagBusy =
      input.allowTwoHandAndReload && activeRig && activeRig.magCapacity > 0
        ? this.updatePhysicalReload(dt, input, activeRig, totalReserve)
        : this.clearHeldMagazine();

    // 4. Physical Body Melee (Punches, Shoves, Baseball Bat)
    if (input.allowHolsterAndMelee) {
      this.updatePhysicalMelee(input, activeRig, leftMagBusy || this.twoHandActive, rightHolsterBusy);
    }

    this.prevLeftGripDown = input.leftGripDown;
    this.prevRightGripDown = input.rightGripDown;

    // 5. Build Wrist HUD Weapon & Reload Status
    let statusHint: string | null = null;
    if (activeRig && activeRig.magCapacity > 0) {
      const curMag = this.magAmmo[input.equippedWeapon];
      if (totalReserve <= 0) {
        statusHint = 'Leer — Munition im Shop holen';
      } else if (activeRig.isPumpShotgun && this.shotgunNeedsPump) {
        statusHint = 'Pumpgun: Vorderschaft pumpen!';
      } else if (curMag <= 0) {
        statusHint = 'Nachladen: Gürtel [L-Grip] → Waffe';
      } else if (this.heldMagWeapon) {
        statusHint = 'Magazin in Waffe stecken!';
      } else if (this.twoHandActive) {
        statusHint = 'Zweihändig stabilisiert';
      }
    }

    return {
      leftGripBusy: leftMagBusy || this.twoHandActive || this.ammoPouchHoveredLeft || this.foregripHoveredLeft,
      rightGripBusy: rightHolsterBusy,
      twoHanded: this.twoHandActive,
      magAmmo: activeRig && activeRig.magCapacity > 0 ? this.magAmmo[input.equippedWeapon] : null,
      magCapacity: activeRig && activeRig.magCapacity > 0 ? activeRig.magCapacity : null,
      statusHint,
    };
  }

  private syncMagWithReserve(weaponId: WeaponId, totalReserve: number): void {
    const rig = this.weaponRigs.get(weaponId);
    if (!rig || rig.magCapacity <= 0) return;
    if (!this.magInitialized[weaponId]) {
      this.magAmmo[weaponId] = Math.min(rig.magCapacity, Math.max(0, totalReserve));
      this.magInitialized[weaponId] = true;
    } else if (this.magAmmo[weaponId] > totalReserve) {
      this.magAmmo[weaponId] = Math.max(0, totalReserve);
    }
  }

  private hideWeaponHolsters(): boolean {
    for (let i = 0; i < this.holsters.length; i++) {
      this.holsters[i].visual.root.visible = false;
      this.holsters[i].hoveredRight = false;
    }
    return false;
  }

  private updateBodyHolsters(input: VrWeaponUpdateInput): boolean {
    let hoveredSlot: HolsterSlot | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.holsters.length; i++) {
      const slot = this.holsters[i];
      const owned = input.ownedWeapons.includes(slot.weaponId);
      const isEquipped = input.equippedWeapon === slot.weaponId;
      slot.visual.root.visible = owned;
      if (!owned) {
        slot.hoveredRight = false;
        continue;
      }

      // Hide mini weapon silhouette while that weapon is already in hand (show open holster ring for stowing)
      slot.visual.weaponMiniGroup.visible = !isEquipped;

      slot.visual.root.getWorldPosition(this.slotWorldPos);
      const dist = this.rightWorldPos.distanceTo(this.slotWorldPos);

      // Subtle visibility fade based on hand proximity so holsters never clutter the view
      const nearFactor = THREE.MathUtils.clamp(1 - (dist - 0.14) / 0.42, 0, 1);
      slot.visual.ringMat.opacity = 0.12 + nearFactor * 0.68;
      slot.visual.badgeMat.opacity = nearFactor > 0.35 ? (nearFactor - 0.35) * 1.45 : 0;

      const withinReach = !input.rightHoldingProp && dist <= slot.reachRadius;
      if (withinReach && dist < bestDist) {
        bestDist = dist;
        hoveredSlot = slot;
      }
    }

    // Trigger crisp haptic pulse when entering a holster slot
    for (let i = 0; i < this.holsters.length; i++) {
      const slot = this.holsters[i];
      const isHovered = slot === hoveredSlot;
      if (isHovered && !slot.hoveredRight) {
        input.pulseHaptics('right', 0.28, 22);
      }
      slot.hoveredRight = isHovered;
      const scale = isHovered ? 1.18 : 1.0;
      slot.visual.ringMesh.scale.setScalar(scale);
    }

    if (!hoveredSlot) return false;

    const rightGripJustPressed = input.rightGripDown && !this.prevRightGripDown;
    if (rightGripJustPressed) {
      if (input.equippedWeapon === hoveredSlot.weaponId) {
        // Stow weapon back into its holster
        this.twoHandActive = false;
        this.heldMagWeapon = null;
        this.callbacks.onEquipWeapon('none', true);
        this.callbacks.onHolsterAudio(false);
        input.pulseHaptics('right', 0.38, 28);
      } else {
        // Draw weapon from holster
        this.twoHandActive = false;
        this.heldMagWeapon = null;
        this.callbacks.onEquipWeapon(hoveredSlot.weaponId, true);
        this.callbacks.onHolsterAudio(true);
        input.pulseHaptics('right', 0.56, 36);
      }
    }

    return true;
  }

  private updateHeldWeaponAndTwoHand(
    dt: number,
    input: VrWeaponUpdateInput,
    rig: VrHeldWeaponRig
  ): void {
    this.weaponWorldRoot.visible = true;
    for (const [id, r] of this.weaponRigs) {
      r.root.visible = id === rig.weaponId;
    }

    // Decay recoil & mag insert pulse
    this.recoilAmount = Math.max(0, this.recoilAmount - dt * 5.8);
    this.magInsertPulse = Math.max(0, this.magInsertPulse - dt * 4.5);

    // Check two-hand foregrip grab/release on long guns
    const canTwoHand =
      input.allowTwoHandAndReload &&
      rig.supportsTwoHand &&
      rig.foregripLocal !== null &&
      !input.leftHoldingProp &&
      this.heldMagWeapon === null;

    if (canTwoHand && rig.foregripLocal) {
      // Estimate foregrip world position from current weapon transform
      this.weaponWorldRoot.updateMatrixWorld(true);
      this.foregripWorldPos.copy(rig.foregripLocal).applyMatrix4(this.weaponWorldRoot.matrixWorld);
      const leftToForegrip = this.leftWorldPos.distanceTo(this.foregripWorldPos);

      if (this.twoHandActive) {
        if (!input.leftGripDown || leftToForegrip > FOREGRIP_RELEASE_DIST) {
          this.twoHandActive = false;
          this.pumpPulledBack = false;
        }
      } else {
        const nearFg = leftToForegrip <= FOREGRIP_GRAB_RADIUS;
        if (nearFg && !this.foregripHoveredLeft) {
          input.pulseHaptics('left', 0.24, 18);
        }
        this.foregripHoveredLeft = nearFg;
        if (nearFg && input.leftGripDown && !this.prevLeftGripDown) {
          this.twoHandActive = true;
          this.barrelDirTmp.set(0, 0, -1).applyQuaternion(this.rightRayWorldQuat).normalize();
          this.stabilizedDir.copy(this.barrelDirTmp);
          input.pulseHaptics('left', 0.4, 24);
        }
      }
    } else {
      this.twoHandActive = false;
      this.foregripHoveredLeft = false;
    }

    // Compute weapon world position & orientation:
    // Firearms use rightRayWorldQuat (-Z = Quest natural aim axis, +Y = up) anchored at palm center;
    // melee bat uses rightWorldQuat (gripSpace) so the handle sits naturally along the closed fist.
    const baseWeaponQuat = rig.weaponId === 'bat' ? this.rightWorldQuat : this.rightRayWorldQuat;
    this.weaponWorldRoot.position.copy(this.rightWorldPos);

    if (this.twoHandActive) {
      this.deltaTmp.subVectors(this.leftWorldPos, this.rightWorldPos);
      const handSep = this.deltaTmp.length();
      if (handSep > 0.08) {
        this.barrelDirTmp.copy(this.deltaTmp).divideScalar(handSep);
        // Low-pass aim stabilization for steady two-hand sight picture
        const angleDelta = this.stabilizedDir.angleTo(this.barrelDirTmp);
        const smoothRate = angleDelta > 0.14 ? 20 : 10.5;
        this.stabilizedDir.lerp(this.barrelDirTmp, Math.min(1, dt * smoothRate)).normalize();

        // Build orthonormal basis aligned with stabilizedDir (-Z forward) & right-hand aim up
        this.rightUpTmp.set(0, 1, 0).applyQuaternion(baseWeaponQuat).normalize();
        this.rightSideTmp.crossVectors(this.stabilizedDir, this.rightUpTmp);
        if (this.rightSideTmp.lengthSq() < 1e-4) {
          this.rightSideTmp.set(1, 0, 0);
        } else {
          this.rightSideTmp.normalize();
        }
        this.orthoUpTmp.crossVectors(this.rightSideTmp, this.stabilizedDir).normalize();

        // Three.js local -Z points along stabilizedDir => +Z = -stabilizedDir
        this.lookMatTmp.makeBasis(
          this.rightSideTmp,
          this.orthoUpTmp,
          this.deltaTmp.copy(this.stabilizedDir).negate()
        );
        this.lookQuatTmp.setFromRotationMatrix(this.lookMatTmp);
        this.weaponWorldRoot.quaternion.copy(this.lookQuatTmp);
      } else {
        this.weaponWorldRoot.quaternion.copy(baseWeaponQuat);
      }
    } else {
      this.weaponWorldRoot.quaternion.copy(baseWeaponQuat);
    }

    // Apply procedural recoil kickback & muzzle rise
    if (this.recoilAmount > 0.001) {
      this.recoilQuatTmp.setFromAxisAngle(this.recoilAxisX, this.recoilAmount * 0.19);
      this.weaponWorldRoot.quaternion.multiply(this.recoilQuatTmp);
      this.deltaTmp.set(0, 0, this.recoilAmount * 0.032).applyQuaternion(this.weaponWorldRoot.quaternion);
      this.weaponWorldRoot.position.add(this.deltaTmp);
    }

    // Shotgun physical pump-action racking along barrel axis
    if (rig.isPumpShotgun && rig.pumpMesh) {
      if (this.twoHandActive) {
        this.barrelDirTmp.set(0, 0, -1).applyQuaternion(this.weaponWorldRoot.quaternion).normalize();
        this.deltaTmp.subVectors(this.leftWorldPos, this.rightWorldPos);
        const projAlongBarrel = this.deltaTmp.dot(this.barrelDirTmp);

        const targetNorm = THREE.MathUtils.clamp(
          (Math.abs(rig.pumpForwardZ) - projAlongBarrel) /
            Math.max(0.05, Math.abs(rig.pumpForwardZ) - Math.abs(rig.pumpBackZ)),
          0,
          1
        );
        this.pumpAnimPos = THREE.MathUtils.lerp(this.pumpAnimPos, targetNorm, Math.min(1, dt * 22));

        if (!this.pumpPulledBack && targetNorm >= 0.68) {
          this.pumpPulledBack = true;
          this.callbacks.onPumpAudio(false);
          input.pulseHaptics('left', 0.48, 26);
          input.pulseHaptics('right', 0.28, 18);
        } else if (this.pumpPulledBack && targetNorm <= 0.24) {
          this.pumpPulledBack = false;
          this.shotgunNeedsPump = false;
          this.callbacks.onPumpAudio(true);
          input.pulseHaptics('left', 0.64, 34);
          input.pulseHaptics('right', 0.46, 26);
        }
      } else {
        this.pumpAnimPos = THREE.MathUtils.lerp(this.pumpAnimPos, 0, Math.min(1, dt * 12));
      }
      rig.pumpMesh.position.z = THREE.MathUtils.lerp(
        rig.pumpForwardZ,
        rig.pumpBackZ,
        this.pumpAnimPos
      );
    }

    // Visual foregrip guide ring (bright pulsing amber if shotgun needs pumping, cyan when hovering)
    if (rig.foregripRing && rig.foregripRingMat) {
      const showPumpPrompt = rig.isPumpShotgun && this.shotgunNeedsPump;
      if (showPumpPrompt) {
        rig.foregripRing.visible = true;
        rig.foregripRingMat.color.setHex(0xff9f1c);
        rig.foregripRingMat.opacity = 0.55 + Math.sin(input.elapsed * 9) * 0.25;
      } else if (this.foregripHoveredLeft && !this.twoHandActive) {
        rig.foregripRing.visible = true;
        rig.foregripRingMat.color.setHex(0x2cf6ff);
        rig.foregripRingMat.opacity = 0.72;
      } else {
        rig.foregripRing.visible = false;
      }
    }

    // Update live muzzle world position & aim ray for firing
    const isFirearm = !getWeaponById(rig.weaponId).isMelee;
    this.barrelLaserMesh.visible = isFirearm;
    if (isFirearm) {
      this.barrelLaserMesh.position.copy(rig.muzzleLocal);
      this.barrelLaserMat.color.setHex(this.twoHandActive ? 0x2cf6ff : 0xff3e9d);
      this.barrelLaserMat.opacity = this.twoHandActive ? 0.52 : 0.32;
    }
    this.weaponWorldRoot.updateMatrixWorld(true);
    this.lastMuzzlePos.copy(rig.muzzleLocal).applyMatrix4(this.weaponWorldRoot.matrixWorld);
    this.lastAimDir.set(0, 0, -1).applyQuaternion(this.weaponWorldRoot.quaternion).normalize();
    this.lastAimOrigin.copy(this.lastMuzzlePos);
    this.hasValidAim = isFirearm;
  }

  private clearHeldMagazine(): boolean {
    this.heldMagWeapon = null;
    this.heldMagRoot.visible = false;
    this.ammoPouchVisual.root.visible = false;
    this.ammoPouchHoveredLeft = false;
    return false;
  }

  private updatePhysicalReload(
    _dt: number,
    input: VrWeaponUpdateInput,
    rig: VrHeldWeaponRig,
    totalReserve: number
  ): boolean {
    const curMag = this.magAmmo[rig.weaponId];
    const canReload = totalReserve > curMag && curMag < rig.magCapacity;

    // Show belt ammo pouch when the active firearm can be reloaded
    this.ammoPouchVisual.root.visible = canReload || this.heldMagWeapon !== null;
    if (this.ammoPouchVisual.root.visible) {
      this.ammoPouchVisual.root.getWorldPosition(this.slotWorldPos);
      const dist = this.leftWorldPos.distanceTo(this.slotWorldPos);
      const nearFactor = THREE.MathUtils.clamp(1 - (dist - 0.12) / 0.4, 0, 1);
      const emptyPulse = curMag === 0 ? 0.22 + Math.sin(input.elapsed * 7) * 0.14 : 0;
      this.ammoPouchVisual.ringMat.opacity = Math.min(0.9, 0.16 + nearFactor * 0.65 + emptyPulse);
      this.ammoPouchVisual.badgeMat.opacity =
        curMag === 0 ? Math.max(0.5, nearFactor) : nearFactor > 0.35 ? (nearFactor - 0.35) * 1.45 : 0;

      const hovered =
        canReload &&
        !this.twoHandActive &&
        !input.leftHoldingProp &&
        this.heldMagWeapon === null &&
        dist <= AMMO_POUCH_REACH;
      if (hovered && !this.ammoPouchHoveredLeft) {
        input.pulseHaptics('left', 0.28, 22);
      }
      this.ammoPouchHoveredLeft = hovered;
      this.ammoPouchVisual.ringMesh.scale.setScalar(hovered ? 1.2 : 1.0);

      // Grab fresh magazine from belt pouch on Left Grip press
      if (hovered && input.leftGripDown && !this.prevLeftGripDown) {
        this.heldMagWeapon = rig.weaponId;
        this.callbacks.onMagAudio('grab');
        input.pulseHaptics('left', 0.42, 26);
      }
    } else {
      this.ammoPouchHoveredLeft = false;
    }

    // Update magwell ring & inserted magazine visual
    if (rig.insertedMagMesh) {
      rig.insertedMagMesh.visible = curMag > 0 || this.magInsertPulse > 0;
    }

    if (this.heldMagWeapon !== null) {
      // Cancel if weapon switched or grip released
      if (this.heldMagWeapon !== rig.weaponId || !input.leftGripDown) {
        this.heldMagWeapon = null;
        this.heldMagRoot.visible = false;
        if (rig.magwellRing) rig.magwellRing.visible = false;
        return false;
      }

      // Show held magazine in left hand
      this.heldMagRoot.visible = true;
      this.heldMagRoot.position.copy(this.leftWorldPos);
      this.heldMagRoot.quaternion.copy(this.leftWorldQuat);
      for (const [id, mesh] of this.heldMagMeshes) {
        mesh.visible = id === rig.weaponId;
      }

      // Highlight magwell & check physical insertion distance
      if (rig.magwellLocal) {
        this.magwellWorldPos.copy(rig.magwellLocal).applyMatrix4(this.weaponWorldRoot.matrixWorld);
        if (rig.magwellRing && rig.magwellRingMat) {
          rig.magwellRing.visible = true;
          rig.magwellRingMat.opacity = 0.6 + Math.sin(input.elapsed * 10) * 0.25;
        }
        const distToMagwell = this.leftWorldPos.distanceTo(this.magwellWorldPos);
        if (distToMagwell <= MAGWELL_INSERT_RADIUS) {
          const nextMag = Math.min(rig.magCapacity, totalReserve);
          this.magAmmo[rig.weaponId] = nextMag;
          if (rig.isPumpShotgun) {
            this.shotgunNeedsPump = false;
            this.pumpPulledBack = false;
          }
          this.magInsertPulse = 1.0;
          this.heldMagWeapon = null;
          this.heldMagRoot.visible = false;
          if (rig.magwellRing) rig.magwellRing.visible = false;

          this.callbacks.onMagAudio('insert');
          input.pulseHaptics('left', 0.62, 36);
          input.pulseHaptics('right', 0.72, 42);
          this.callbacks.onReloadComplete(rig.weaponId, nextMag);
          return true;
        }
      }
      return true;
    }

    this.heldMagRoot.visible = false;
    if (rig.magwellRing) {
      rig.magwellRing.visible = false;
    }
    return false;
  }

  private updateHandVelocity(dt: number, kin: HandKinematics, currentPos: THREE.Vector3): void {
    if (kin.meleeCooldown > 0) {
      kin.meleeCooldown = Math.max(0, kin.meleeCooldown - dt);
    }
    if (kin.hasPrev) {
      this.deltaTmp.subVectors(currentPos, kin.prevPos).divideScalar(dt);
      // Clamp tracking glitches
      if (this.deltaTmp.lengthSq() > 14 * 14) {
        this.deltaTmp.setLength(14);
      }
      kin.velocity.lerp(this.deltaTmp, Math.min(1, dt * 20));
    } else {
      kin.velocity.set(0, 0, 0);
      kin.hasPrev = true;
    }
    kin.prevPos.copy(currentPos);
  }

  private updatePhysicalMelee(
    input: VrWeaponUpdateInput,
    activeRig: VrHeldWeaponRig | null,
    leftBusy: boolean,
    rightBusy: boolean
  ): void {
    // Left hand unarmed punch or open-hand shove
    if (!leftBusy && !input.leftHoldingProp && this.leftKin.meleeCooldown <= 0) {
      const speed = this.leftKin.velocity.length();
      const isFist = input.leftGripDown;
      const threshold = isFist ? PUNCH_MIN_SPEED : SHOVE_MIN_SPEED;
      if (speed >= threshold) {
        this.tryResolveMeleeStrike(
          'left',
          this.leftWorldPos,
          this.leftKin.velocity,
          speed,
          false,
          !isFist,
          input
        );
      }
    }

    // Right hand: baseball bat swing, or unarmed punch / open-hand shove
    const rightIsBat = input.equippedWeapon === 'bat' && activeRig !== null;
    const rightCanStrike = rightIsBat || input.equippedWeapon === 'none';
    if (!rightBusy && !input.rightHoldingProp && rightCanStrike && this.rightKin.meleeCooldown <= 0) {
      const speed = this.rightKin.velocity.length();
      const isFist = rightIsBat || input.rightGripDown;
      const threshold = rightIsBat ? BAT_MIN_SPEED : isFist ? PUNCH_MIN_SPEED : SHOVE_MIN_SPEED;
      if (speed >= threshold) {
        if (rightIsBat) {
          // Strike with bat barrel tip rather than wrist origin
          this.meleeHitPosTmp.copy(activeRig.muzzleLocal).applyMatrix4(this.weaponWorldRoot.matrixWorld);
        } else {
          this.meleeHitPosTmp.copy(this.rightWorldPos);
        }
        this.tryResolveMeleeStrike(
          'right',
          this.meleeHitPosTmp,
          this.rightKin.velocity,
          speed,
          rightIsBat,
          !isFist,
          input
        );
      }
    }
  }

  private tryResolveMeleeStrike(
    hand: 'left' | 'right',
    hitPos: THREE.Vector3,
    vel: THREE.Vector3,
    speed: number,
    isBat: boolean,
    isShove: boolean,
    input: VrWeaponUpdateInput
  ): void {
    const kin = hand === 'left' ? this.leftKin : this.rightKin;
    const hitRadius = isBat ? 0.72 : 0.48;
    const damage = isBat
      ? Math.round(45 + speed * 8)
      : isShove
        ? Math.round(14 + speed * 3)
        : Math.round(24 + speed * 5.5);

    // 1. Check PCPD Police Officers
    if (this.callbacks.onMeleeHitPolice(hitPos, hitRadius, damage, isBat, isShove)) {
      kin.meleeCooldown = MELEE_COOLDOWN_SEC;
      const haptic = THREE.MathUtils.clamp(0.48 + speed * 0.1, 0.48, 0.96);
      input.pulseHaptics(hand, haptic, isBat ? 85 : 62);
      return;
    }

    // 2. Check outdoor Ragdoll NPCs
    const npcs = input.world.ragdollNpcs;
    const npcReachSq = (hitRadius + 0.36) * (hitRadius + 0.36);
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (npc.hitCooldown > 0) continue;
      if (npc.ragdollActive) {
        this.npcPosTmp.set(npc.comX, npc.comY, npc.comZ);
      } else {
        npc.rig.root.getWorldPosition(this.npcPosTmp);
        this.npcPosTmp.y += 1.12;
      }
      if (hitPos.distanceToSquared(this.npcPosTmp) <= npcReachSq) {
        const strength = isBat ? speed * 1.45 : isShove ? speed * 1.05 : speed * 1.25;
        this.callbacks.onMeleeHitNpc(npc, vel.x, vel.z, strength, isBat, isShove);
        kin.meleeCooldown = MELEE_COOLDOWN_SEC;
        const haptic = THREE.MathUtils.clamp(0.45 + speed * 0.11, 0.45, 0.95);
        input.pulseHaptics(hand, haptic, isBat ? 85 : 58);
        return;
      }
    }

    // 3. Check loose grabbable props (punch a beach ball, bottle, or crate!)
    const props = input.world.grabbables;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.held) continue;
      p.mesh.getWorldPosition(this.propPosTmp);
      this.propPosTmp.y += p.centerOffsetY;
      const reach = hitRadius + p.grabRadius;
      if (hitPos.distanceToSquared(this.propPosTmp) <= reach * reach) {
        const boost = isBat ? 1.8 : 1.35;
        p.velocity.copy(vel).multiplyScalar(boost);
        p.velocity.y = Math.max(p.velocity.y, 1.4 + speed * 0.25);
        if (p.velocity.length() > 16) p.velocity.setLength(16);
        p.angularVelocity.set(speed * 0.9, speed * 0.6, -speed * 0.7);
        p.sleeping = false;
        kin.meleeCooldown = 0.24;
        const intensity = THREE.MathUtils.clamp(0.35 + speed * 0.08, 0.35, 0.85);
        input.pulseHaptics(hand, intensity, 44);
        this.callbacks.onMeleeHitProp(isBat, isShove, intensity);
        return;
      }
    }
  }
}
