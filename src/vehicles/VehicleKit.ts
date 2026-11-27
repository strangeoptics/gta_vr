import * as THREE from 'three';
import type { BuiltCar } from './CarBuilder';

export interface WheelSpec {
  x: number;
  z: number;
  front: boolean;
}

export interface AttachedWheels {
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
}

/**
 * Attaches a multi-wheel assembly using the shared `pivot -> spinGroup` hierarchy
 * so steering (`pivot.rotation.y`) and rolling (`spinGroup.rotation.x`) stay decoupled.
 */
export function attachWheelSet(
  root: THREE.Group,
  specs: readonly WheelSpec[],
  wheelY: number,
  populateWheel: (spinGroup: THREE.Group, spec: WheelSpec) => void
): AttachedWheels {
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const pivot = new THREE.Group();
    pivot.position.set(spec.x, wheelY, spec.z);

    const spinGroup = new THREE.Group();
    populateWheel(spinGroup, spec);

    pivot.add(spinGroup);
    root.add(pivot);

    wheels.push(spinGroup);
    if (spec.front) {
      frontWheelPivots.push(pivot);
    }
  }

  return { wheels, frontWheelPivots };
}

/**
 * Advances wheel rolling rotation and front steering pivot yaw for any `BuiltCar`.
 */
export function updateWheelSpinAndSteer(
  car: Pick<BuiltCar, 'wheels' | 'frontWheelPivots'>,
  speed: number,
  dt: number,
  wheelRadius: number,
  steerAngle: number,
  steerScale = 1
): void {
  const wheelSpin = (speed * dt) / wheelRadius;
  for (let i = 0; i < car.wheels.length; i++) {
    car.wheels[i].rotation.x += wheelSpin;
  }
  const pivotYaw = steerAngle * steerScale;
  for (let i = 0; i < car.frontWheelPivots.length; i++) {
    car.frontWheelPivots[i].rotation.y = pivotYaw;
  }
}

/**
 * Updates Bloom-only red/blue police roof lightbar materials without extra Three.js lights.
 */
export function updatePoliceLightbar(
  car: Pick<BuiltCar, 'redLightMat' | 'blueLightMat'>,
  active: boolean,
  elapsed: number
): void {
  if (!car.redLightMat || !car.blueLightMat) return;
  if (active) {
    const flash = Math.floor(elapsed * 7.5) % 2 === 0;
    car.redLightMat.emissiveIntensity = flash ? 2.6 : 0.15;
    car.blueLightMat.emissiveIntensity = flash ? 0.15 : 2.6;
  } else {
    car.redLightMat.emissiveIntensity = 0.2;
    car.blueLightMat.emissiveIntensity = 0.2;
  }
}
