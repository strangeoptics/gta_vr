import * as THREE from 'three';
import type { SupermarketCheckoutHandle, SupermarketProductRecord } from '../types';
import {
  createCanvas,
  getCachedTexture,
  makeCanvasTexture,
} from '../world/kit/MaterialLibrary';
import type { VrGrabSystem } from './VrGrabSystem';

export interface VrSupermarketCheckoutUpdateInput {
  readonly dt: number;
  readonly elapsed: number;
  readonly active: boolean;
  readonly checkout: SupermarketCheckoutHandle | null | undefined;
  readonly vrGrab: VrGrabSystem;
  readonly cameraRig: THREE.Object3D;
  readonly localHeadPos: THREE.Vector3;
  readonly localHeadYaw: number;
  readonly leftGripSpace: THREE.Object3D;
  readonly rightGripSpace: THREE.Object3D;
  readonly leftGripDown: boolean;
  readonly rightGripDown: boolean;
}

export interface VrSupermarketCheckoutFrameResult {
  readonly leftGripBusy: boolean;
  readonly rightGripBusy: boolean;
}

export interface VrSupermarketCheckoutCallbacks {
  onScanProduct: (
    hand: 'left' | 'right',
    record: SupermarketProductRecord,
    totalDue: number
  ) => void;
  onGrabCashBill: (hand: 'left' | 'right', totalDue: number) => void;
  onCashHandover: (hand: 'left' | 'right', totalDue: number) => boolean;
}

const SCANNER_RADIUS_SQ = 0.27 * 0.27;
const HANDOVER_RADIUS_SQ = 0.48 * 0.48;
const HIP_GRAB_RADIUS_SQ = 0.28 * 0.28;
const CHECKOUT_NEAR_DIST_SQ = 4.2 * 4.2;

function getDollarBillTexture(): THREE.CanvasTexture {
  return getCachedTexture('vr-dollar-bill-86', () => {
    const [canvas, ctx] = createCanvas(128, 64);
    ctx.fillStyle = '#3b7a46';
    ctx.fillRect(0, 0, 128, 64);

    // Ornate cream inner border
    ctx.strokeStyle = '#d9f2d0';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 116, 52);

    // Center portrait oval
    ctx.fillStyle = '#24522d';
    ctx.beginPath();
    ctx.ellipse(64, 32, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp "$" emblem & corner numerals
    ctx.fillStyle = '#ecfccb';
    ctx.font = 'bold 26px serif';
    ctx.textAlign = 'center';
    ctx.fillText('$', 64, 41);
    ctx.font = 'bold 12px monospace';
    ctx.fillText('20', 18, 21);
    ctx.fillText('20', 110, 52);

    return makeCanvasTexture(canvas, 1, 1);
  });
}

function createCashBillMesh(): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: getDollarBillTexture(),
    roughness: 0.72,
    metalness: 0.02,
    emissive: 0x166534,
    emissiveIntensity: 0.22,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.004, 0.068), mat);
  mesh.castShadow = false;
  return mesh;
}

/**
 * Physical VR Self-Checkout controller for the 24/7 Supermarket:
 * - Pull grabbed drinks/snacks over the red barcode scanner laser ("Piep!" + haptics + POS CRT update)
 * - When a total is due, a glowing cash-bill indicator appears at your hips; grab from either hip
 *   to pull out a 3D green dollar bill, then hand it over the counter to pay in cash!
 * Zero per-frame allocations.
 */
export class VrSupermarketCheckoutSystem {
  private readonly heldBillMesh: THREE.Mesh;
  private readonly hipHintGroup = new THREE.Group();
  private readonly hipHintBill: THREE.Mesh;
  private readonly hipHintRing: THREE.Mesh;

  private billHand: 'left' | 'right' | null = null;
  private prevLeftGrip = false;
  private prevRightGrip = false;
  private handoverCooldown = 0;

  // Scratch vectors (0 per-frame allocations)
  private readonly propPosTmp = new THREE.Vector3();
  private readonly handWorldPosTmp = new THREE.Vector3();
  private readonly leftHipWorldTmp = new THREE.Vector3();
  private readonly rightHipWorldTmp = new THREE.Vector3();
  private readonly rigPosTmp = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly callbacks: VrSupermarketCheckoutCallbacks
  ) {
    this.heldBillMesh = createCashBillMesh();
    this.heldBillMesh.visible = false;
    scene.add(this.heldBillMesh);

    // Floating hip cash-pouch prompt attached dynamically to cameraRig when totalDue > 0
    this.hipHintBill = createCashBillMesh();
    this.hipHintBill.rotation.x = Math.PI * 0.45;
    this.hipHintGroup.add(this.hipHintBill);

    const ringGeo = new THREE.TorusGeometry(0.095, 0.007, 6, 18);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.85,
    });
    this.hipHintRing = new THREE.Mesh(ringGeo, ringMat);
    this.hipHintGroup.add(this.hipHintRing);
    this.hipHintGroup.visible = false;
  }

  public reset(): void {
    this.billHand = null;
    this.prevLeftGrip = false;
    this.prevRightGrip = false;
    this.handoverCooldown = 0;
    this.heldBillMesh.visible = false;
    this.hipHintGroup.visible = false;
    if (this.heldBillMesh.parent) {
      this.heldBillMesh.parent.remove(this.heldBillMesh);
    }
    if (this.hipHintGroup.parent) {
      this.hipHintGroup.parent.remove(this.hipHintGroup);
    }
  }

  public update(input: VrSupermarketCheckoutUpdateInput): VrSupermarketCheckoutFrameResult {
    const {
      dt,
      elapsed,
      active,
      checkout,
      vrGrab,
      cameraRig,
      localHeadPos,
      localHeadYaw,
      leftGripSpace,
      rightGripSpace,
      leftGripDown,
      rightGripDown,
    } = input;

    if (!active || !checkout || !checkout.isActive()) {
      this.dropBill();
      this.hipHintGroup.visible = false;
      this.prevLeftGrip = leftGripDown;
      this.prevRightGrip = rightGripDown;
      return { leftGripBusy: false, rightGripBusy: false };
    }

    const clampedDt = Math.min(dt, 0.05);
    if (this.handoverCooldown > 0) {
      this.handoverCooldown -= clampedDt;
    }

    // ------------------------------------------------------------------
    // 1. Optical Barcode Scanning (either held hand OR resting on scanner)
    // ------------------------------------------------------------------
    const leftHeld = vrGrab.getLeftHeldProp();
    const rightHeld = vrGrab.getRightHeldProp();

    if (leftHeld) {
      leftHeld.mesh.getWorldPosition(this.propPosTmp);
      if (this.propPosTmp.distanceToSquared(checkout.scannerWorldPos) <= SCANNER_RADIUS_SQ) {
        const scanned = checkout.tryScanProduct(leftHeld.id);
        if (scanned) {
          this.callbacks.onScanProduct('left', scanned, checkout.getTotalDue());
        }
      }
    }
    if (rightHeld) {
      rightHeld.mesh.getWorldPosition(this.propPosTmp);
      if (this.propPosTmp.distanceToSquared(checkout.scannerWorldPos) <= SCANNER_RADIUS_SQ) {
        const scanned = checkout.tryScanProduct(rightHeld.id);
        if (scanned) {
          this.callbacks.onScanProduct('right', scanned, checkout.getTotalDue());
        }
      }
    }

    // Also scan any unheld product placed directly onto the scanner plate
    for (let i = 0; i < checkout.products.length; i++) {
      const rec = checkout.products[i];
      if (rec.scanned || rec.paid || rec.prop.held || !rec.prop.mesh.visible) continue;
      rec.prop.mesh.getWorldPosition(this.propPosTmp);
      if (this.propPosTmp.distanceToSquared(checkout.scannerWorldPos) <= SCANNER_RADIUS_SQ * 0.72) {
        const scanned = checkout.tryScanProduct(rec.prop.id);
        if (scanned) {
          this.callbacks.onScanProduct('right', scanned, checkout.getTotalDue());
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. Hip Cash Wallet Indicator & Pulling Out a 3D Dollar Bill
    // ------------------------------------------------------------------
    const totalDue = checkout.getTotalDue();
    cameraRig.getWorldPosition(this.rigPosTmp);
    const nearCheckout =
      this.rigPosTmp.distanceToSquared(checkout.handoverWorldPos) <= CHECKOUT_NEAR_DIST_SQ;

    if (totalDue <= 0 || !nearCheckout) {
      this.dropBill();
      this.hipHintGroup.visible = false;
      this.prevLeftGrip = leftGripDown;
      this.prevRightGrip = rightGripDown;
      return { leftGripBusy: false, rightGripBusy: false };
    }

    // Compute left & right hip positions in cameraRig local space, then transform to world
    const cosY = Math.cos(localHeadYaw);
    const sinY = Math.sin(localHeadYaw);
    const hipY = Math.max(0.55, localHeadPos.y - 0.64);
    const hipOffX = 0.24;

    const rHipLx = localHeadPos.x + cosY * hipOffX;
    const rHipLz = localHeadPos.z - sinY * hipOffX;
    const lHipLx = localHeadPos.x - cosY * hipOffX;
    const lHipLz = localHeadPos.z + sinY * hipOffX;

    this.rightHipWorldTmp.set(rHipLx, hipY, rHipLz);
    cameraRig.localToWorld(this.rightHipWorldTmp);
    this.leftHipWorldTmp.set(lHipLx, hipY, lHipLz);
    cameraRig.localToWorld(this.leftHipWorldTmp);

    // Show floating green hip cash hint on right hip when not yet holding a bill
    if (this.hipHintGroup.parent !== cameraRig) {
      cameraRig.add(this.hipHintGroup);
    }
    this.hipHintGroup.visible = this.billHand === null;
    if (this.hipHintGroup.visible) {
      this.hipHintGroup.position.set(rHipLx, hipY + Math.sin(elapsed * 4.2) * 0.015, rHipLz);
      this.hipHintGroup.rotation.y = localHeadYaw + elapsed * 1.4;
      const pulse = 0.92 + Math.sin(elapsed * 6.0) * 0.1;
      this.hipHintRing.scale.setScalar(pulse);
    }

    // Check rising edge of Grip near either hip to pull out a 3D dollar bill
    if (this.billHand === null) {
      if (rightGripDown && !this.prevRightGrip && !rightHeld) {
        rightGripSpace.getWorldPosition(this.handWorldPosTmp);
        if (
          this.handWorldPosTmp.distanceToSquared(this.rightHipWorldTmp) <= HIP_GRAB_RADIUS_SQ ||
          this.handWorldPosTmp.distanceToSquared(this.leftHipWorldTmp) <= HIP_GRAB_RADIUS_SQ
        ) {
          this.attachBill('right', rightGripSpace);
          this.callbacks.onGrabCashBill('right', totalDue);
        }
      } else if (leftGripDown && !this.prevLeftGrip && !leftHeld) {
        leftGripSpace.getWorldPosition(this.handWorldPosTmp);
        if (
          this.handWorldPosTmp.distanceToSquared(this.leftHipWorldTmp) <= HIP_GRAB_RADIUS_SQ ||
          this.handWorldPosTmp.distanceToSquared(this.rightHipWorldTmp) <= HIP_GRAB_RADIUS_SQ
        ) {
          this.attachBill('left', leftGripSpace);
          this.callbacks.onGrabCashBill('left', totalDue);
        }
      }
    } else {
      const activeGripDown = this.billHand === 'left' ? leftGripDown : rightGripDown;
      const activeGripSpace = this.billHand === 'left' ? leftGripSpace : rightGripSpace;
      activeGripSpace.getWorldPosition(this.handWorldPosTmp);

      // Handing the cash bill over the counter into the cashier handover zone!
      if (
        this.handoverCooldown <= 0 &&
        this.handWorldPosTmp.distanceToSquared(checkout.handoverWorldPos) <= HANDOVER_RADIUS_SQ
      ) {
        const hand = this.billHand;
        const paidOk = this.callbacks.onCashHandover(hand, totalDue);
        this.handoverCooldown = 1.2;
        if (paidOk) {
          this.dropBill();
        }
      } else if (!activeGripDown) {
        // Released away from counter -> tuck bill back into hip wallet
        this.dropBill();
      }
    }

    this.prevLeftGrip = leftGripDown;
    this.prevRightGrip = rightGripDown;

    return {
      leftGripBusy: this.billHand === 'left',
      rightGripBusy: this.billHand === 'right',
    };
  }

  private attachBill(hand: 'left' | 'right', gripSpace: THREE.Object3D): void {
    this.billHand = hand;
    gripSpace.add(this.heldBillMesh);
    this.heldBillMesh.position.set(0, -0.015, -0.085);
    this.heldBillMesh.rotation.set(0.18, hand === 'right' ? -0.15 : 0.15, 0);
    this.heldBillMesh.visible = true;
  }

  private dropBill(): void {
    if (this.billHand === null) return;
    this.billHand = null;
    this.heldBillMesh.visible = false;
    if (this.heldBillMesh.parent) {
      this.heldBillMesh.parent.remove(this.heldBillMesh);
    }
  }
}
