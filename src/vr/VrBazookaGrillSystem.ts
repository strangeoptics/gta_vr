import * as THREE from 'three';
import type { BazookaActionResult, BazookaCookingService } from '../world/bazooka/BazookaCookingService';
import { INGREDIENTS, type BurgerIngredientId } from '../world/bazooka/BazookaRecipes';
import { SIDEWALK_HEIGHT } from '../world/CityLayout';
import { getSolidMaterial } from '../world/kit/MaterialLibrary';

// Derived directly from StorefrontBlock.ts (blockSE centerX = 58, centerZ = 58 -> frontX = 99.5, kitMinX = 93.2, z0 = 16.0)
const BASE_Y = SIDEWALK_HEIGHT;
const FLOOR_Y = BASE_Y + 0.14;
const COUNTER_TOP_Y = FLOOR_Y + 0.95;
const PREP_X = 94.2;
const Z0 = 16.0;
const SERVE_X = 98.85;
const SERVE_Z = Z0 + 7.0; // 23.0
const SERVE_TOP_Y = BASE_Y + 1.17;
const TRASH_X = 98.35;
const TRASH_Z = Z0 + 10.8; // 26.8

const GRILL_Z = Z0 + 5.6; // 21.6
const GRILL_SURFACE_Y = COUNTER_TOP_Y + 0.08;
const BELL_POS_X = SERVE_X;
const BELL_POS_Y = SERVE_TOP_Y + 0.04;
const BELL_POS_Z = SERVE_Z + 0.44;

const KITCHEN_ACTIVE_RADIUS_SQ = 11.5 * 11.5;
const KITCHEN_CENTER_X = 96.4;
const KITCHEN_CENTER_Z = 23.0;
const COOK_DURATION_PER_SIDE = 1.65;

interface StationZone {
  readonly id: 'bun' | 'patty' | 'cheese' | 'lettuce' | 'spicy';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

const STATIONS: readonly StationZone[] = [
  { id: 'bun', x: PREP_X, y: COUNTER_TOP_Y + 0.16, z: Z0 + 4.2, radius: 0.46 },
  { id: 'patty', x: PREP_X, y: GRILL_SURFACE_Y + 0.06, z: GRILL_Z, radius: 0.56 },
  { id: 'cheese', x: PREP_X, y: COUNTER_TOP_Y + 0.14, z: Z0 + 7.0, radius: 0.44 },
  { id: 'lettuce', x: PREP_X, y: COUNTER_TOP_Y + 0.14, z: Z0 + 8.2, radius: 0.44 },
  { id: 'spicy', x: PREP_X, y: COUNTER_TOP_Y + 0.16, z: Z0 + 9.4, radius: 0.46 },
];

interface HeldIngredient {
  ingredientId: BurgerIngredientId;
  cookA: number; // 0..1 (top side when unflipped)
  cookB: number; // 0..1 (bottom side when flipped)
  flippedNotified: boolean;
  doneNotified: boolean;
  lastUpSign: number;
}

interface GrillPattySlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  cookA: number;
  cookB: number;
  flipped: boolean;
  sizzleTimer: number;
  doneNotified: boolean;
}

interface SteamPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface VrBazookaGrillCallbacks {
  onAction: (res: BazookaActionResult) => void;
  onGrillSizzle: (hand: 'left' | 'right' | 'both', flipBoost: boolean) => void;
  onGrabIngredient: (hand: 'left' | 'right') => void;
  onPlaceIngredient: (hand: 'left' | 'right') => void;
  onBellTap: (hand: 'left' | 'right') => void;
  onNotice: (message: string) => void;
}

export interface VrBazookaGrillUpdateParams {
  dt: number;
  elapsed: number;
  active: boolean;
  playerPos: THREE.Vector3;
  service: BazookaCookingService | null;
  leftGripSpace: THREE.Object3D;
  rightGripSpace: THREE.Object3D;
  leftGripDown: boolean;
  rightGripDown: boolean;
  leftTipWorld: THREE.Vector3;
  rightTipWorld: THREE.Vector3;
}

export interface VrBazookaGrillFrameResult {
  readonly leftGripBusy: boolean;
  readonly rightGripBusy: boolean;
}

const RAW_PATTY_COLOR = new THREE.Color(0x9a3d2e);
const SEARED_PATTY_COLOR = new THREE.Color(0x4a2511);

/**
 * Physical VR Burger Grilling & Stacking system for Bazooka Imbiss.
 *
 * - Grab ingredients (Bun, Patty, Cheddar, Salat, Spicy-Sauce) directly from the prep stations.
 * - Sear patties on the hot grill plate (either held or set down on the plate), flip them to cook
 *   both sides with sizzle audio + rising steam + micro-haptics.
 * - Physically carry and stack ingredients onto the serving tray (zero per-frame allocations).
 * - Tap the physical brass counter bell with your index finger to serve the completed order!
 */
export class VrBazookaGrillSystem {
  private readonly root = new THREE.Group();
  private readonly cylGeo = new THREE.CylinderGeometry(1, 1, 1, 14);
  private readonly cheeseGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly bunTopGeo = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);

  private readonly staticMats: Record<BurgerIngredientId, THREE.MeshStandardMaterial>;
  private readonly leftHeldMesh: THREE.Mesh;
  private readonly rightHeldMesh: THREE.Mesh;
  private readonly leftPattyMat: THREE.MeshStandardMaterial;
  private readonly rightPattyMat: THREE.MeshStandardMaterial;

  private readonly snapRing: THREE.Mesh;
  private readonly snapRingMat: THREE.MeshBasicMaterial;
  private readonly bellCap: THREE.Mesh;
  private readonly bellRingMat: THREE.MeshStandardMaterial;

  private readonly grillSlots: GrillPattySlot[] = [];
  private readonly steamPool: SteamPuff[] = [];
  private steamCursor = 0;

  private leftHeld: HeldIngredient | null = null;
  private rightHeld: HeldIngredient | null = null;
  private prevLeftGrip = false;
  private prevRightGrip = false;
  private leftSizzleTimer = 0;
  private rightSizzleTimer = 0;
  private bellCooldown = 0;
  private bellAnim = 0;

  // Scratch math objects (0 per-frame allocations)
  private readonly handPosTmp = new THREE.Vector3();
  private readonly handQuatTmp = new THREE.Quaternion();
  private readonly upTmp = new THREE.Vector3();
  private readonly colorTmp = new THREE.Color();
  private readonly offsetTmp = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly callbacks: VrBazookaGrillCallbacks
  ) {
    this.root.name = 'VrBazookaGrillRig';
    this.root.visible = false;

    this.staticMats = {
      bun_bottom: getSolidMaterial(INGREDIENTS.bun_bottom.colorHex, 0.75, 0.02),
      patty: getSolidMaterial(INGREDIENTS.patty.colorHex, 0.78, 0.04),
      cheese: getSolidMaterial(INGREDIENTS.cheese.colorHex, 0.45, 0.02),
      lettuce: getSolidMaterial(INGREDIENTS.lettuce.colorHex, 0.72, 0.02),
      spicy: getSolidMaterial(INGREDIENTS.spicy.colorHex, 0.42, 0.08),
      bun_top: getSolidMaterial(INGREDIENTS.bun_top.colorHex, 0.68, 0.02),
    };

    this.leftPattyMat = new THREE.MeshStandardMaterial({
      color: RAW_PATTY_COLOR.clone(),
      roughness: 0.76,
      metalness: 0.04,
    });
    this.rightPattyMat = new THREE.MeshStandardMaterial({
      color: RAW_PATTY_COLOR.clone(),
      roughness: 0.76,
      metalness: 0.04,
    });

    this.leftHeldMesh = new THREE.Mesh(this.cylGeo, this.staticMats.bun_bottom);
    this.leftHeldMesh.visible = false;
    this.rightHeldMesh = new THREE.Mesh(this.cylGeo, this.staticMats.bun_bottom);
    this.rightHeldMesh.visible = false;
    this.root.add(this.leftHeldMesh, this.rightHeldMesh);

    // 3 reusable grill-plate patty slots so player can set patties down to sizzle
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: RAW_PATTY_COLOR.clone(),
        roughness: 0.76,
        metalness: 0.04,
      });
      const mesh = new THREE.Mesh(this.cylGeo, mat);
      const def = INGREDIENTS.patty;
      mesh.scale.set(def.radius, def.thickness, def.radius);
      mesh.visible = false;
      this.root.add(mesh);
      this.grillSlots.push({
        active: false,
        mesh,
        mat,
        x: PREP_X,
        z: GRILL_Z,
        cookA: 0,
        cookB: 0,
        flipped: false,
        sizzleTimer: 0,
        doneNotified: false,
      });
    }

    // Pooled translucent steam puffs above sizzling patties
    const puffGeo = new THREE.SphereGeometry(0.042, 6, 5);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.steamPool.push({ mesh, mat, age: 1, life: 0.7, vx: 0, vy: 0.4, vz: 0 });
    }

    // Glowing cyan/gold snap-target ring above the serving tray
    const ringGeo = new THREE.TorusGeometry(0.18, 0.011, 8, 24);
    ringGeo.rotateX(Math.PI * 0.5);
    this.snapRingMat = new THREE.MeshBasicMaterial({
      color: 0x2cf6ff,
      transparent: true,
      opacity: 0.85,
    });
    this.snapRing = new THREE.Mesh(ringGeo, this.snapRingMat);
    this.snapRing.visible = false;
    this.root.add(this.snapRing);

    // Physical brass service bell next to the burger tray (tap with index finger to serve!)
    const bellBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.075, 0.022, 14),
      getSolidMaterial(0x1f232b, 0.45, 0.72)
    );
    bellBase.position.set(BELL_POS_X, BELL_POS_Y - 0.025, BELL_POS_Z);

    const bellDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      getSolidMaterial(0xd4af37, 0.28, 0.85)
    );
    bellDome.position.set(BELL_POS_X, BELL_POS_Y - 0.014, BELL_POS_Z);

    this.bellCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.024, 10),
      getSolidMaterial(0xf5d428, 0.25, 0.88)
    );
    this.bellCap.position.set(BELL_POS_X, BELL_POS_Y + 0.052, BELL_POS_Z);

    this.bellRingMat = new THREE.MeshStandardMaterial({
      color: 0x2cf6ff,
      emissive: 0x2cf6ff,
      emissiveIntensity: 1.25,
      roughness: 0.3,
    });
    const bellRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.008, 6, 18), this.bellRingMat);
    bellRing.rotation.x = Math.PI * 0.5;
    bellRing.position.set(BELL_POS_X, BELL_POS_Y - 0.032, BELL_POS_Z);

    this.root.add(bellBase, bellDome, this.bellCap, bellRing);
    scene.add(this.root);
  }

  public reset(): void {
    this.leftHeld = null;
    this.rightHeld = null;
    this.leftHeldMesh.visible = false;
    this.rightHeldMesh.visible = false;
    this.snapRing.visible = false;
    this.prevLeftGrip = false;
    this.prevRightGrip = false;
    for (let i = 0; i < this.grillSlots.length; i++) {
      this.grillSlots[i].active = false;
      this.grillSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.steamPool.length; i++) {
      this.steamPool[i].mesh.visible = false;
    }
    this.root.visible = false;
  }

  public update(params: VrBazookaGrillUpdateParams): VrBazookaGrillFrameResult {
    const { active, service, playerPos, dt, elapsed } = params;
    const dx = playerPos.x - KITCHEN_CENTER_X;
    const dz = playerPos.z - KITCHEN_CENTER_Z;
    const nearKitchen = dx * dx + dz * dz <= KITCHEN_ACTIVE_RADIUS_SQ;

    if (!active || !service || !nearKitchen || service.getState() !== 'ShiftActive') {
      if (this.root.visible) this.reset();
      return { leftGripBusy: false, rightGripBusy: false };
    }

    this.root.visible = true;
    const clampedDt = Math.min(dt, 0.05);

    this.updateHand(
      'left',
      clampedDt,
      params.leftGripSpace,
      params.leftGripDown,
      service
    );
    this.updateHand(
      'right',
      clampedDt,
      params.rightGripSpace,
      params.rightGripDown,
      service
    );

    this.updateGrillPatties(clampedDt);
    this.updateSteam(clampedDt);
    this.updateSnapRing(elapsed, service);
    this.updateServiceBell(clampedDt, params.leftTipWorld, params.rightTipWorld, service);

    return {
      leftGripBusy: this.leftHeld !== null,
      rightGripBusy: this.rightHeld !== null,
    };
  }

  private updateHand(
    hand: 'left' | 'right',
    dt: number,
    gripSpace: THREE.Object3D,
    gripDown: boolean,
    service: BazookaCookingService
  ): void {
    const isLeft = hand === 'left';
    const prevGrip = isLeft ? this.prevLeftGrip : this.prevRightGrip;
    let held = isLeft ? this.leftHeld : this.rightHeld;
    const mesh = isLeft ? this.leftHeldMesh : this.rightHeldMesh;
    const pattyMat = isLeft ? this.leftPattyMat : this.rightPattyMat;

    gripSpace.updateMatrixWorld(true);
    gripSpace.getWorldPosition(this.handPosTmp);
    gripSpace.getWorldQuaternion(this.handQuatTmp);

    // Rising edge: grab from a sizzling grill slot first, then from prep station
    if (gripDown && !prevGrip && !held) {
      const pickedSlot = this.tryPickGrillSlot(this.handPosTmp);
      if (pickedSlot) {
        held = {
          ingredientId: 'patty',
          cookA: pickedSlot.cookA,
          cookB: pickedSlot.cookB,
          flippedNotified: pickedSlot.flipped,
          doneNotified: pickedSlot.doneNotified,
          lastUpSign: pickedSlot.flipped ? -1 : 1,
        };
        pickedSlot.active = false;
        pickedSlot.mesh.visible = false;
        this.callbacks.onGrabIngredient(hand);
      } else {
        const station = this.findNearestStation(this.handPosTmp);
        if (station) {
          const ingId: BurgerIngredientId =
            station.id === 'bun'
              ? service.getCurrentLayers().length === 0
                ? 'bun_bottom'
                : 'bun_top'
              : station.id;
          held = {
            ingredientId: ingId,
            cookA: 0,
            cookB: 0,
            flippedNotified: false,
            doneNotified: false,
            lastUpSign: 1,
          };
          this.callbacks.onGrabIngredient(hand);
          if (ingId === 'patty') {
            this.callbacks.onNotice('🔥 Patty gegriffen — auf der Grillplatte braten & wenden!');
          }
        }
      }
      if (held) {
        this.configureHeldMesh(mesh, pattyMat, held);
      }
    }

    // While holding an ingredient
    if (held) {
      if (!gripDown) {
        // Released! Check: (1) Serving tray stack, (2) Hot grill plate (patty only), (3) Trash can
        this.handleRelease(hand, held, this.handPosTmp, service);
        held = null;
        mesh.visible = false;
      } else {
        this.offsetTmp.set(0, 0.015, -0.055).applyQuaternion(this.handQuatTmp);
        mesh.position.copy(this.handPosTmp).add(this.offsetTmp);
        mesh.quaternion.copy(this.handQuatTmp);
        mesh.visible = true;

        // If holding a patty directly on the grill plate, sizzle & detect wrist-flip!
        if (held.ingredientId === 'patty') {
          this.updateHeldPattyOnGrill(hand, dt, held, pattyMat, mesh.position);
        }
      }
    }

    if (isLeft) {
      this.leftHeld = held;
      this.prevLeftGrip = gripDown;
    } else {
      this.rightHeld = held;
      this.prevRightGrip = gripDown;
    }
  }

  private updateHeldPattyOnGrill(
    hand: 'left' | 'right',
    dt: number,
    held: HeldIngredient,
    pattyMat: THREE.MeshStandardMaterial,
    pos: THREE.Vector3
  ): void {
    const onGrill =
      pos.x >= PREP_X - 0.44 &&
      pos.x <= PREP_X + 0.44 &&
      pos.z >= GRILL_Z - 0.62 &&
      pos.z <= GRILL_Z + 0.62 &&
      pos.y >= GRILL_SURFACE_Y - 0.1 &&
      pos.y <= GRILL_SURFACE_Y + 0.24;

    if (!onGrill) return;

    this.upTmp.set(0, 1, 0).applyQuaternion(this.handQuatTmp);
    const upSign = this.upTmp.y >= 0 ? 1 : -1;
    if (upSign !== held.lastUpSign) {
      held.lastUpSign = upSign;
      if (!held.flippedNotified && (held.cookA > 0.35 || held.cookB > 0.35)) {
        held.flippedNotified = true;
        this.callbacks.onGrillSizzle(hand, true);
        this.callbacks.onNotice('🔄 Patty gewendet — zweite Seite brät!');
      }
    }

    if (upSign > 0) {
      held.cookA = Math.min(1, held.cookA + dt / COOK_DURATION_PER_SIDE);
    } else {
      held.cookB = Math.min(1, held.cookB + dt / COOK_DURATION_PER_SIDE);
    }

    this.applyPattyColor(pattyMat, held.cookA, held.cookB);

    const timer = (hand === 'left' ? this.leftSizzleTimer : this.rightSizzleTimer) - dt;
    if (timer <= 0) {
      if (hand === 'left') this.leftSizzleTimer = 0.28;
      else this.rightSizzleTimer = 0.28;
      this.callbacks.onGrillSizzle(hand, false);
      this.spawnSteam(pos.x, pos.y + 0.03, pos.z);
    } else if (hand === 'left') {
      this.leftSizzleTimer = timer;
    } else {
      this.rightSizzleTimer = timer;
    }

    if (!held.doneNotified && held.cookA >= 0.85 && held.cookB >= 0.85) {
      held.doneNotified = true;
      this.callbacks.onGrillSizzle(hand, true);
      this.callbacks.onNotice('🍔 Patty perfekt durchgegrillt! Jetzt aufs Tablett stapeln.');
    }
  }

  private handleRelease(
    hand: 'left' | 'right',
    held: HeldIngredient,
    pos: THREE.Vector3,
    service: BazookaCookingService
  ): void {
    // 1. Check Serving Tray stack zone
    const stackTopY = this.getStackTopY(service);
    const trayDistXZ = Math.hypot(pos.x - SERVE_X, pos.z - SERVE_Z);
    if (trayDistXZ <= 0.44 && Math.abs(pos.y - stackTopY) <= 0.48) {
      const res =
        held.ingredientId === 'bun_bottom' || held.ingredientId === 'bun_top'
          ? service.addSmartBun()
          : service.addIngredient(held.ingredientId);
      this.callbacks.onPlaceIngredient(hand);
      if (held.ingredientId === 'patty' && res.ok) {
        const seared = held.cookA >= 0.7 && held.cookB >= 0.7;
        const msg = seared
          ? `🔥 Perfekt gegrilltes Patty aufgelegt (${service.getCurrentLayers().length} Schichten)`
          : `⚠ Patty noch halb roh aufgelegt (${service.getCurrentLayers().length} Schichten) — Tipp: erst wenden & braten!`;
        this.callbacks.onAction({ ...res, message: msg });
      } else {
        this.callbacks.onAction(res);
      }
      return;
    }

    // 2. Check Grill Plate drop (patty stays on hot grill to keep sizzling!)
    if (
      held.ingredientId === 'patty' &&
      pos.x >= PREP_X - 0.44 &&
      pos.x <= PREP_X + 0.44 &&
      pos.z >= GRILL_Z - 0.6 &&
      pos.z <= GRILL_Z + 0.6 &&
      pos.y >= GRILL_SURFACE_Y - 0.14 &&
      pos.y <= GRILL_SURFACE_Y + 0.32
    ) {
      for (let i = 0; i < this.grillSlots.length; i++) {
        const slot = this.grillSlots[i];
        if (!slot.active) {
          slot.active = true;
          slot.x = THREE.MathUtils.clamp(pos.x, PREP_X - 0.24, PREP_X + 0.24);
          slot.z = THREE.MathUtils.clamp(pos.z, GRILL_Z - 0.42, GRILL_Z + 0.42);
          slot.cookA = held.cookA;
          slot.cookB = held.cookB;
          slot.flipped = held.lastUpSign < 0;
          slot.doneNotified = held.doneNotified;
          slot.sizzleTimer = 0.05;
          slot.mesh.position.set(slot.x, GRILL_SURFACE_Y + INGREDIENTS.patty.thickness * 0.5, slot.z);
          slot.mesh.rotation.set(slot.flipped ? Math.PI : 0, 0, 0);
          this.applyPattyColor(slot.mat, slot.cookA, slot.cookB);
          slot.mesh.visible = true;
          this.callbacks.onGrillSizzle(hand, true);
          return;
        }
      }
    }

    // 3. Check Kitchen Trash Can (discard burger)
    if (Math.hypot(pos.x - TRASH_X, pos.z - TRASH_Z) <= 0.55) {
      this.callbacks.onAction(service.discardBurger());
    }
  }

  private updateGrillPatties(dt: number): void {
    for (let i = 0; i < this.grillSlots.length; i++) {
      const slot = this.grillSlots[i];
      if (!slot.active) continue;

      if (slot.flipped) {
        slot.cookB = Math.min(1, slot.cookB + dt / COOK_DURATION_PER_SIDE);
      } else {
        slot.cookA = Math.min(1, slot.cookA + dt / COOK_DURATION_PER_SIDE);
      }
      this.applyPattyColor(slot.mat, slot.cookA, slot.cookB);

      slot.sizzleTimer -= dt;
      if (slot.sizzleTimer <= 0) {
        slot.sizzleTimer = 0.48;
        this.spawnSteam(slot.x, GRILL_SURFACE_Y + 0.04, slot.z);
      }

      if (!slot.doneNotified && slot.cookA >= 0.85 && slot.cookB >= 0.85) {
        slot.doneNotified = true;
        this.callbacks.onGrillSizzle('both', false);
        this.callbacks.onNotice('🔥 Patty auf dem Grill ist gar! Greifen & aufs Tablett legen.');
      }
    }
  }

  private updateSnapRing(elapsed: number, service: BazookaCookingService): void {
    const holdingAny = this.leftHeld !== null || this.rightHeld !== null;
    if (!holdingAny) {
      this.snapRing.visible = false;
      return;
    }
    const topY = this.getStackTopY(service);
    this.snapRing.position.set(SERVE_X, topY + 0.03, SERVE_Z);
    const pulse = 1 + Math.sin(elapsed * 7.5) * 0.07;
    this.snapRing.scale.setScalar(pulse);
    this.snapRingMat.color.setHex(0x2cf6ff);
    this.snapRing.visible = true;
  }

  private updateServiceBell(
    dt: number,
    leftTip: THREE.Vector3,
    rightTip: THREE.Vector3,
    service: BazookaCookingService
  ): void {
    if (this.bellCooldown > 0) this.bellCooldown = Math.max(0, this.bellCooldown - dt);
    if (this.bellAnim > 0) this.bellAnim = Math.max(0, this.bellAnim - dt * 6);
    this.bellCap.position.y = BELL_POS_Y + 0.052 - this.bellAnim * 0.016;

    const hasBurger = service.getCurrentLayers().length > 0;
    this.bellRingMat.emissiveIntensity = hasBurger ? 1.45 : 0.35;

    if (this.bellCooldown > 0) return;

    const checkTip = (tip: THREE.Vector3, hand: 'left' | 'right'): boolean => {
      const dx = tip.x - BELL_POS_X;
      const dy = tip.y - (BELL_POS_Y + 0.04);
      const dz = tip.z - BELL_POS_Z;
      if (dx * dx + dy * dy + dz * dz <= 0.11 * 0.11) {
        this.bellCooldown = 0.85;
        this.bellAnim = 1;
        this.callbacks.onBellTap(hand);
        this.callbacks.onAction(service.serveCurrentBurger());
        return true;
      }
      return false;
    };

    if (!checkTip(rightTip, 'right')) {
      checkTip(leftTip, 'left');
    }
  }

  private tryPickGrillSlot(handPos: THREE.Vector3): GrillPattySlot | null {
    let best: GrillPattySlot | null = null;
    let bestDistSq = 0.24 * 0.24;
    for (let i = 0; i < this.grillSlots.length; i++) {
      const slot = this.grillSlots[i];
      if (!slot.active) continue;
      const dx = handPos.x - slot.x;
      const dy = handPos.y - (GRILL_SURFACE_Y + 0.03);
      const dz = handPos.z - slot.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = slot;
      }
    }
    return best;
  }

  private findNearestStation(handPos: THREE.Vector3): StationZone | null {
    let best: StationZone | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < STATIONS.length; i++) {
      const s = STATIONS[i];
      const d = Math.hypot(handPos.x - s.x, handPos.y - s.y, handPos.z - s.z);
      if (d <= s.radius && d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  }

  private configureHeldMesh(
    mesh: THREE.Mesh,
    pattyMat: THREE.MeshStandardMaterial,
    held: HeldIngredient
  ): void {
    const def = INGREDIENTS[held.ingredientId];
    if (held.ingredientId === 'cheese') {
      mesh.geometry = this.cheeseGeo;
      const size = def.radius * 1.85;
      mesh.scale.set(size, def.thickness, size);
      mesh.material = this.staticMats.cheese;
    } else if (held.ingredientId === 'bun_top') {
      mesh.geometry = this.bunTopGeo;
      mesh.scale.set(def.radius, def.thickness * 1.45, def.radius);
      mesh.material = this.staticMats.bun_top;
    } else if (held.ingredientId === 'patty') {
      mesh.geometry = this.cylGeo;
      mesh.scale.set(def.radius, def.thickness, def.radius);
      this.applyPattyColor(pattyMat, held.cookA, held.cookB);
      mesh.material = pattyMat;
    } else {
      mesh.geometry = this.cylGeo;
      mesh.scale.set(def.radius, def.thickness, def.radius);
      mesh.material = this.staticMats[held.ingredientId];
    }
  }

  private applyPattyColor(mat: THREE.MeshStandardMaterial, cookA: number, cookB: number): void {
    const avg = (cookA + cookB) * 0.5;
    this.colorTmp.copy(RAW_PATTY_COLOR).lerp(SEARED_PATTY_COLOR, avg);
    mat.color.copy(this.colorTmp);
  }

  private getStackTopY(service: BazookaCookingService): number {
    const layers = service.getCurrentLayers();
    let y = SERVE_TOP_Y + 0.04;
    for (let i = 0; i < layers.length; i++) {
      y += INGREDIENTS[layers[i]].thickness;
    }
    return y;
  }

  private spawnSteam(x: number, y: number, z: number): void {
    const p = this.steamPool[this.steamCursor];
    this.steamCursor = (this.steamCursor + 1) % this.steamPool.length;
    p.age = 0;
    p.life = 0.65;
    p.vx = (Math.random() - 0.5) * 0.08;
    p.vy = 0.38 + Math.random() * 0.16;
    p.vz = (Math.random() - 0.5) * 0.08;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(0.75);
    p.mat.opacity = 0.42;
    p.mesh.visible = true;
  }

  private updateSteam(dt: number): void {
    for (let i = 0; i < this.steamPool.length; i++) {
      const p = this.steamPool[i];
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.75 + t * 1.45);
      p.mat.opacity = (1 - t) * 0.42;
    }
  }
}
