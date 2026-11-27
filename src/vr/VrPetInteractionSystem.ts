import * as THREE from 'three';
import type { PetShopInteractiveHandle, PettableAnimalHandle } from '../types';

export interface VrPetInteractionCallbacks {
  onPetStroke: (hand: 'left' | 'right', pet: PettableAnimalHandle, intensity: number) => void;
  onPetAudio: (pet: PettableAnimalHandle) => void;
  onPetDelight: (pet: PettableAnimalHandle) => void;
}

interface HandPetState {
  readonly hand: 'left' | 'right';
  readonly prevPos: THREE.Vector3;
  hasPrev: boolean;
  activePetId: string | null;
  strokeAccum: number;
  hapticCooldown: number;
  audioCooldown: number;
  heartCooldown: number;
  toastCooldown: number;
}

const MIN_STROKE_SPEED = 0.045;
const MAX_STROKE_SPEED = 3.2;
const DELIGHT_STROKE_SEC = 0.85;
const DELIGHT_TOAST_COOLDOWN_SEC = 8.0;

/**
 * Physical VR hand-stroking detector for the NY Pet Shop companions (dog "Bello" & cat "Mimi").
 *
 * - Move either VR hand gently over a pet's back/head to pet them directly.
 * - Triggers species-specific haptic purring/wagging, procedural Web Audio purr/yip,
 *   heart particles, and tail-wag / purr-lean animations.
 * - Zero hot-loop allocations.
 */
export class VrPetInteractionSystem {
  private readonly leftState: HandPetState = this.createHandState('left');
  private readonly rightState: HandPetState = this.createHandState('right');
  private readonly petPosTmp = new THREE.Vector3();

  constructor(private readonly callbacks: VrPetInteractionCallbacks) {}

  public reset(): void {
    this.resetHandState(this.leftState);
    this.resetHandState(this.rightState);
  }

  public update(
    dt: number,
    active: boolean,
    petShop: PetShopInteractiveHandle | null | undefined,
    leftHandPos: THREE.Vector3,
    rightHandPos: THREE.Vector3,
    leftHoldingProp: boolean,
    rightHoldingProp: boolean
  ): void {
    if (!active || !petShop || !petShop.isActive()) {
      this.leftState.hasPrev = false;
      this.rightState.hasPrev = false;
      return;
    }

    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.updateHand(this.leftState, clampedDt, petShop.pets, leftHandPos, leftHoldingProp);
    this.updateHand(this.rightState, clampedDt, petShop.pets, rightHandPos, rightHoldingProp);
  }

  private createHandState(hand: 'left' | 'right'): HandPetState {
    return {
      hand,
      prevPos: new THREE.Vector3(),
      hasPrev: false,
      activePetId: null,
      strokeAccum: 0,
      hapticCooldown: 0,
      audioCooldown: 0,
      heartCooldown: 0,
      toastCooldown: 0,
    };
  }

  private resetHandState(state: HandPetState): void {
    state.hasPrev = false;
    state.activePetId = null;
    state.strokeAccum = 0;
    state.hapticCooldown = 0;
    state.audioCooldown = 0;
    state.heartCooldown = 0;
    state.toastCooldown = 0;
  }

  private updateHand(
    state: HandPetState,
    dt: number,
    pets: readonly PettableAnimalHandle[],
    handPos: THREE.Vector3,
    holdingProp: boolean
  ): void {
    if (state.hapticCooldown > 0) state.hapticCooldown -= dt;
    if (state.audioCooldown > 0) state.audioCooldown -= dt;
    if (state.heartCooldown > 0) state.heartCooldown -= dt;
    if (state.toastCooldown > 0) state.toastCooldown -= dt;

    if (!state.hasPrev) {
      state.prevPos.copy(handPos);
      state.hasPrev = true;
      return;
    }

    const moved = handPos.distanceTo(state.prevPos);
    const speed = moved / dt;
    state.prevPos.copy(handPos);

    if (holdingProp) {
      state.activePetId = null;
      state.strokeAccum = 0;
      return;
    }

    // Find the closest pet within reach of this VR hand
    let nearestPet: PettableAnimalHandle | null = null;
    let nearestDistSq = Infinity;
    for (let i = 0; i < pets.length; i++) {
      const pet = pets[i];
      pet.getPetWorldPosition(this.petPosTmp);
      const distSq = handPos.distanceToSquared(this.petPosTmp);
      const rSq = pet.petRadius * pet.petRadius;
      if (distSq <= rSq && distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearestPet = pet;
      }
    }

    if (!nearestPet) {
      state.activePetId = null;
      state.strokeAccum = Math.max(0, state.strokeAccum - dt * 1.4);
      return;
    }

    if (state.activePetId !== nearestPet.id) {
      state.activePetId = nearestPet.id;
      state.strokeAccum = 0;
    }

    // Detect gentle back-and-forth stroking motion over the pet's fur
    if (speed >= MIN_STROKE_SPEED && speed <= MAX_STROKE_SPEED) {
      const intensity = THREE.MathUtils.clamp(speed / 0.65, 0.3, 1.0);
      const spawnHeart = state.heartCooldown <= 0;
      if (spawnHeart) {
        state.heartCooldown = 0.44;
      }

      nearestPet.applyPetting(intensity, spawnHeart);

      // Rhythmic purr (cat) or lively wag (dog) controller haptics
      if (state.hapticCooldown <= 0) {
        state.hapticCooldown = nearestPet.species === 'cat' ? 0.115 : 0.155;
        this.callbacks.onPetStroke(state.hand, nearestPet, intensity);
      }

      // Soft procedural purr or happy yip audio
      if (state.audioCooldown <= 0) {
        state.audioCooldown = nearestPet.species === 'cat' ? 0.52 : 0.92;
        this.callbacks.onPetAudio(nearestPet);
      }

      // Trigger a warm German VR toast once the player strokes for ~0.85s
      state.strokeAccum += dt;
      if (state.strokeAccum >= DELIGHT_STROKE_SEC && state.toastCooldown <= 0) {
        state.toastCooldown = DELIGHT_TOAST_COOLDOWN_SEC;
        this.callbacks.onPetDelight(nearestPet);
      }
    }
  }
}
