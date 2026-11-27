import * as THREE from 'three';
import { lerpAngle } from '../../engine/mathUtils';
import type {
  GrabbableProp,
  PetShopInteractiveHandle,
  PettableAnimalHandle,
} from '../../types';
import { createCatRig, createDogRig, type CatRig, type DogRig } from '../kit/AnimalFactory';
import {
  createCanvas,
  getCachedTexture,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';

export interface PetShopCompanionsOptions {
  readonly parent: THREE.Group;
  readonly grabbables?: GrabbableProp[];
  readonly floorY: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly counterX: number;
  readonly counterZ: number;
  readonly counterTopY: number;
}

export interface PetShopCompanionsRuntime {
  readonly interactive: PetShopInteractiveHandle;
  readonly dogHomePos: THREE.Vector3;
  readonly catHomePos: THREE.Vector3;
  triggerDesktopPet(species: 'dog' | 'cat'): void;
  update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void;
}

interface HeartParticle {
  readonly mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

type DogFetchState = 'idle' | 'chasing' | 'returning' | 'celebrating';

const HEART_POOL_SIZE = 8;
const BALL_RADIUS = 0.048;

function getTennisBallTexture(): THREE.CanvasTexture {
  return getCachedTexture('petshop-tennis-ball', () => {
    const [canvas, ctx] = createCanvas(128, 64);
    ctx.fillStyle = '#c8f028';
    ctx.fillRect(0, 0, 128, 64);

    // Subtle felt fuzz grain
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 180; i++) {
      const x = (i * 37) % 128;
      const y = (i * 53) % 64;
      ctx.fillRect(x, y, 2, 1);
    }

    // Classic white curved tennis ball seam
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.bezierCurveTo(22, 6, 42, 6, 64, 32);
    ctx.bezierCurveTo(86, 58, 106, 58, 128, 32);
    ctx.stroke();

    return makeCanvasTexture(canvas, 1, 1);
  });
}

function createHeartGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.024);
  shape.bezierCurveTo(0.028, -0.004, 0.036, 0.022, 0.016, 0.03);
  shape.bezierCurveTo(0.005, 0.034, 0, 0.022, 0, 0.016);
  shape.bezierCurveTo(0, 0.022, -0.005, 0.034, -0.016, 0.03);
  shape.bezierCurveTo(-0.036, 0.022, -0.028, -0.004, 0, -0.024);
  return new THREE.ShapeGeometry(shape, 6);
}

/**
 * Interactive Pet Shop companions:
 * - Shop dog "Bello" in the aisle (pettable with VR hands + chases & fetches thrown tennis ball)
 * - Counter cat "Mimi" perched on the wooden counter (pettable at comfortable standing height, purrs & leans)
 * - Grabbable bouncy neon-yellow tennis ball (`petshop-fetch-ball`)
 * - Pooled floating coral-pink hearts (zero hot-loop allocations)
 */
export function buildPetShopCompanions(opts: PetShopCompanionsOptions): PetShopCompanionsRuntime {
  const { parent, grabbables, floorY, minX, minZ, maxZ, counterX, counterZ, counterTopY } = opts;

  // Walkable aisle bounds inside the Pet Shop + doorway corridor onto Sunset Blvd sidewalk
  const aisleMinX = minX + 1.25;
  const aisleMaxX = minX + 9.8;
  const aisleMinZ = minZ + 1.28;
  const aisleMaxZ = maxZ - 1.72;
  const doorMinX = minX + 0.55;
  const doorMaxX = minX + 1.55;
  const outsideMinX = minX - 7.5;
  const outsideMaxX = minX + 14.5;
  const outsideMinZ = minZ - 12.5;
  const outsideFloorY = floorY - 0.04;

  // 1. Friendly Golden Shop Dog "Bello" in the open aisle
  const dogHomePos = new THREE.Vector3(minX + 3.85, floorY, minZ + 2.02);
  const dogRig: DogRig = createDogRig(0xd49a52, 0xe11d48, false);
  dogRig.root.scale.setScalar(0.92);
  dogRig.root.position.copy(dogHomePos);
  dogRig.root.rotation.y = -Math.PI * 0.55; // Facing entrance
  parent.add(dogRig.root);

  // 2. Warm Orange Tabby Counter Cat "Mimi" seated on the wooden counter
  const catHomePos = new THREE.Vector3(counterX + 0.86, counterTopY, counterZ - 0.06);
  const catRig: CatRig = createCatRig(0xe07b39, 0xf7e7ce, true);
  catRig.root.scale.setScalar(0.96);
  catRig.root.position.copy(catHomePos);
  catRig.root.rotation.y = Math.PI; // Facing -Z toward aisle
  parent.add(catRig.root);

  // 3. Grabbable bouncy Tennis Ball right beside Bello
  let fetchBall: GrabbableProp | null = null;
  const ballHomePos = new THREE.Vector3(minX + 3.22, floorY + BALL_RADIUS, minZ + 1.88);
  if (grabbables) {
    const ballMat = new THREE.MeshStandardMaterial({
      map: getTennisBallTexture(),
      roughness: 0.78,
      metalness: 0.02,
      emissive: 0x3b4d08,
      emissiveIntensity: 0.14,
    });
    const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 12, 10), ballMat);
    ballMesh.position.copy(ballHomePos);
    ballMesh.castShadow = false;
    parent.add(ballMesh);

    fetchBall = {
      id: 'petshop-fetch-ball',
      label: 'Tennisball (Apportieren)',
      mesh: ballMesh,
      grabRadius: 0.16,
      centerOffsetY: 0,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      bounciness: 0.68,
      held: false,
      sleeping: true,
    };
    grabbables.push(fetchBall);
  }

  // 4. Pooled floating heart particles (0 per-frame allocations)
  const heartGroup = new THREE.Group();
  parent.add(heartGroup);
  const heartGeo = createHeartGeometry();
  const heartMat = new THREE.MeshBasicMaterial({
    color: 0xff5c9a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const hearts: HeartParticle[] = [];
  for (let i = 0; i < HEART_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(heartGeo, heartMat);
    mesh.visible = false;
    heartGroup.add(mesh);
    hearts.push({
      mesh,
      active: false,
      age: 0,
      life: 0.9,
      vx: 0,
      vy: 0.45,
      vz: 0,
    });
  }
  let nextHeartIndex = 0;

  function spawnHeartAt(x: number, y: number, z: number): void {
    const h = hearts[nextHeartIndex];
    nextHeartIndex = (nextHeartIndex + 1) % HEART_POOL_SIZE;
    h.active = true;
    h.age = 0;
    h.life = 0.85 + (nextHeartIndex % 3) * 0.14;
    const angle = nextHeartIndex * 1.9;
    h.vx = Math.cos(angle) * 0.14;
    h.vy = 0.42 + (nextHeartIndex % 2) * 0.1;
    h.vz = Math.sin(angle) * 0.14;
    h.mesh.position.set(x, y, z);
    h.mesh.scale.setScalar(0.8);
    h.mesh.visible = true;
  }

  // Companion runtime state
  let dogPetLevel = 0;
  let catPetLevel = 0;
  let fetchState: DogFetchState = 'idle';
  let fetchTimer = 0;
  let celebrateTimer = 0;
  let ballWasHeld = false;
  let ballArmedForFetch = false;
  let fetchHooks: {
    onDogBark?: (happy: boolean) => void;
    onDogFetchReturn?: (dogName: string) => void;
  } = {};

  const dogPosTmp = new THREE.Vector3();
  const targetTmp = new THREE.Vector3();
  const mouthOffsetTmp = new THREE.Vector3();

  function clampDogNavPosition(pos: THREE.Vector3): void {
    // Allow dog inside the shop aisle OR outside on the sidewalk via the doorway
    if (pos.z < minZ + 0.55) {
      pos.x = THREE.MathUtils.clamp(pos.x, outsideMinX, outsideMaxX);
      pos.z = THREE.MathUtils.clamp(pos.z, outsideMinZ, minZ + 0.55);
      pos.y = outsideFloorY;
    } else if (pos.z < aisleMinZ) {
      // Passing through the doorway threshold
      pos.x = THREE.MathUtils.clamp(pos.x, doorMinX, doorMaxX);
      pos.y = floorY;
    } else {
      pos.x = THREE.MathUtils.clamp(pos.x, aisleMinX, aisleMaxX);
      pos.z = THREE.MathUtils.clamp(pos.z, aisleMinZ, aisleMaxZ);
      pos.y = floorY;
    }
  }

  function stepDogToward(
    destX: number,
    destZ: number,
    speed: number,
    dt: number,
    elapsed: number
  ): number {
    const curX = dogRig.root.position.x;
    const curZ = dogRig.root.position.z;

    // Route through the doorway waypoint when crossing between inside & outside
    let goalX = destX;
    let goalZ = destZ;
    const dogInside = curZ >= minZ + 0.35;
    const destInside = destZ >= minZ + 0.35;
    if (dogInside !== destInside) {
      const doorMidX = (doorMinX + doorMaxX) * 0.5;
      const inDoorBand = curX >= doorMinX - 0.15 && curX <= doorMaxX + 0.15;
      if (!inDoorBand) {
        goalX = doorMidX;
        goalZ = dogInside ? aisleMinZ + 0.1 : minZ - 0.55;
      }
    }

    const dx = goalX - curX;
    const dz = goalZ - curZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.03) {
      const step = Math.min(dist, speed * dt);
      dogRig.root.position.x += (dx / dist) * step;
      dogRig.root.position.z += (dz / dist) * step;
      clampDogNavPosition(dogRig.root.position);
      const targetYaw = Math.atan2(dx, dz);
      dogRig.root.rotation.y = lerpAngle(dogRig.root.rotation.y, targetYaw, Math.min(1, dt * 9.5));

      // Lively four-legged trot/gallop cycle
      const stride = elapsed * (speed * 4.2);
      const legAmp = 0.52;
      if (dogRig.legs.length >= 4) {
        dogRig.legs[0].rotation.x = Math.sin(stride) * legAmp;
        dogRig.legs[1].rotation.x = Math.sin(stride + Math.PI) * legAmp;
        dogRig.legs[2].rotation.x = Math.sin(stride + Math.PI) * legAmp;
        dogRig.legs[3].rotation.x = Math.sin(stride) * legAmp;
      }
      dogRig.root.position.y += Math.abs(Math.sin(stride)) * 0.032;
    }

    return Math.hypot(destX - dogRig.root.position.x, destZ - dogRig.root.position.z);
  }

  function updateMouthBallPosition(): void {
    if (!fetchBall) return;
    const yaw = dogRig.root.rotation.y;
    // Dog snout sits ~0.46 m forward & 0.50 m up in scaled rig space
    mouthOffsetTmp.set(Math.sin(yaw) * 0.45, 0.49, Math.cos(yaw) * 0.45);
    fetchBall.mesh.position.copy(dogRig.root.position).add(mouthOffsetTmp);
    fetchBall.velocity.set(0, 0, 0);
    fetchBall.angularVelocity.set(0, 0, 0);
    fetchBall.sleeping = true;
  }

  const dogHandle: PettableAnimalHandle = {
    id: 'petshop-dog-bello',
    name: 'Bello',
    species: 'dog',
    petRadius: 0.36,
    getPetWorldPosition(out: THREE.Vector3): THREE.Vector3 {
      return out.set(
        dogRig.root.position.x,
        dogRig.root.position.y + 0.46,
        dogRig.root.position.z
      );
    },
    applyPetting(intensity: number, spawnHeart = false): void {
      dogPetLevel = Math.min(1, Math.max(dogPetLevel, intensity));
      if (spawnHeart) {
        spawnHeartAt(
          dogRig.root.position.x,
          dogRig.root.position.y + 0.72,
          dogRig.root.position.z
        );
      }
    },
  };

  const catHandle: PettableAnimalHandle = {
    id: 'petshop-cat-mimi',
    name: 'Mimi',
    species: 'cat',
    petRadius: 0.32,
    getPetWorldPosition(out: THREE.Vector3): THREE.Vector3 {
      return out.set(catHomePos.x, catHomePos.y + 0.28, catHomePos.z);
    },
    applyPetting(intensity: number, spawnHeart = false): void {
      catPetLevel = Math.min(1, Math.max(catPetLevel, intensity));
      if (spawnHeart) {
        spawnHeartAt(catHomePos.x, catHomePos.y + 0.54, catHomePos.z);
      }
    },
  };

  const interactive: PetShopInteractiveHandle = {
    pets: [dogHandle, catHandle],
    fetchBall,
    isActive: () => parent.visible,
    bindFetchEvents(hooks): void {
      fetchHooks = hooks;
    },
  };

  return {
    interactive,
    dogHomePos: dogHomePos.clone(),
    catHomePos: catHomePos.clone(),
    triggerDesktopPet(species: 'dog' | 'cat'): void {
      if (species === 'dog') {
        dogPetLevel = 1;
        spawnHeartAt(dogRig.root.position.x, dogRig.root.position.y + 0.72, dogRig.root.position.z);
      } else {
        catPetLevel = 1;
        spawnHeartAt(catHomePos.x, catHomePos.y + 0.54, catHomePos.z);
      }
    },
    update(elapsed: number, dt: number, playerPos?: THREE.Vector3): void {
      const clampedDt = Math.min(dt, 0.05);

      // Decay petting excitement smoothly
      dogPetLevel = Math.max(0, dogPetLevel - clampedDt * 1.15);
      catPetLevel = Math.max(0, catPetLevel - clampedDt * 0.9);

      // ------------------------------------------------------------------
      // 1. Update Fetch Ball & Dog State Machine
      // ------------------------------------------------------------------
      if (fetchBall) {
        if (fetchBall.held) {
          ballWasHeld = true;
          ballArmedForFetch = false;
          if (fetchState === 'chasing' || fetchState === 'returning') {
            fetchState = 'idle';
          }
        } else if (ballWasHeld) {
          // Ball was just released/thrown!
          ballWasHeld = false;
          const speedSq = fetchBall.velocity.lengthSq();
          const distFromDog = fetchBall.mesh.position.distanceTo(dogRig.root.position);
          if (speedSq > 1.2 || distFromDog > 1.15) {
            ballArmedForFetch = true;
          }
        }

        // Reset ball if it somehow rolled way out of bounds (> 26 m from shop)
        const ballDistFromHomeSq =
          (fetchBall.mesh.position.x - dogHomePos.x) ** 2 +
          (fetchBall.mesh.position.z - dogHomePos.z) ** 2;
        if (!fetchBall.held && ballDistFromHomeSq > 26 * 26) {
          fetchBall.mesh.position.copy(ballHomePos);
          fetchBall.velocity.set(0, 0, 0);
          fetchBall.sleeping = true;
          ballArmedForFetch = false;
          fetchState = 'idle';
        }

        if (ballArmedForFetch && fetchState === 'idle') {
          const bPos = fetchBall.mesh.position;
          const distToBall = Math.hypot(
            bPos.x - dogRig.root.position.x,
            bPos.z - dogRig.root.position.z
          );
          // Start chasing once the ball has travelled a bit or landed
          if (distToBall > 0.9 || fetchBall.sleeping) {
            fetchState = 'chasing';
            fetchTimer = 0;
            ballArmedForFetch = false;
            fetchHooks.onDogBark?.(true);
          }
        }
      }

      if (fetchState === 'chasing' && fetchBall) {
        fetchTimer += clampedDt;
        const bPos = fetchBall.mesh.position;
        const dist = stepDogToward(bPos.x, bPos.z, 4.15, clampedDt, elapsed);
        dogRig.tail.rotation.y = Math.sin(elapsed * 16.0) * 0.58;
        dogRig.head.rotation.x = 0.16;

        // Pick up ball once close enough (or if stuck after 4.8 s)
        if ((dist < 0.68 && bPos.y < dogRig.root.position.y + 0.95) || fetchTimer > 4.8) {
          fetchState = 'returning';
          fetchTimer = 0;
          updateMouthBallPosition();
          fetchHooks.onDogBark?.(false);
        }
      } else if (fetchState === 'returning' && fetchBall) {
        fetchTimer += clampedDt;
        const destX = playerPos ? playerPos.x : dogHomePos.x;
        const destZ = playerPos ? playerPos.z : dogHomePos.z;
        const dist = stepDogToward(destX, destZ, 3.35, clampedDt, elapsed);
        updateMouthBallPosition();
        dogRig.tail.rotation.y = Math.sin(elapsed * 18.0) * 0.65;
        dogRig.head.rotation.x = -0.14;

        if (dist < 1.25 || fetchTimer > 6.0) {
          // Drop ball playfully at the player's feet!
          const yaw = dogRig.root.rotation.y;
          const dropX = dogRig.root.position.x + Math.sin(yaw) * 0.52;
          const dropZ = dogRig.root.position.z + Math.cos(yaw) * 0.52;
          const dropY = (dropZ < minZ + 0.35 ? outsideFloorY : floorY) + BALL_RADIUS + 0.08;
          fetchBall.mesh.position.set(dropX, dropY, dropZ);
          fetchBall.velocity.set(Math.sin(yaw) * 0.45, 1.05, Math.cos(yaw) * 0.45);
          fetchBall.sleeping = false;

          fetchState = 'celebrating';
          celebrateTimer = 1.85;
          spawnHeartAt(dogRig.root.position.x, dogRig.root.position.y + 0.74, dogRig.root.position.z);
          fetchHooks.onDogFetchReturn?.('Bello');
        }
      } else {
        // Idle or Celebrating
        if (fetchState === 'celebrating') {
          celebrateTimer -= clampedDt;
          if (celebrateTimer <= 0) {
            fetchState = 'idle';
          }
        }

        // Reset leg rotation smoothly
        for (let i = 0; i < dogRig.legs.length; i++) {
          dogRig.legs[i].rotation.x *= Math.max(0, 1 - clampedDt * 10);
        }

        const baseFloor = dogRig.root.position.z < minZ + 0.55 ? outsideFloorY : floorY;
        const happyEnergy = Math.max(dogPetLevel, fetchState === 'celebrating' ? 0.9 : 0);

        // Excited hop when celebrating or being petted
        const hop = happyEnergy > 0.1 ? Math.abs(Math.sin(elapsed * 11.5)) * 0.045 * happyEnergy : 0;
        dogRig.root.position.y = baseFloor + hop;

        // Tail wagging speeds up dramatically when petted or celebrating
        const wagFreq = 4.2 + happyEnergy * 14.5;
        const wagAmp = 0.22 + happyEnergy * 0.52;
        dogRig.tail.rotation.y = Math.sin(elapsed * wagFreq) * wagAmp;

        // Turn gently toward player when close
        if (playerPos) {
          dogPosTmp.copy(dogRig.root.position);
          const dx = playerPos.x - dogPosTmp.x;
          const dz = playerPos.z - dogPosTmp.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 22 && distSq > 0.25) {
            const desiredYaw = Math.atan2(dx, dz);
            dogRig.root.rotation.y = lerpAngle(
              dogRig.root.rotation.y,
              desiredYaw,
              Math.min(1, clampedDt * (2.6 + happyEnergy * 3.5))
            );
          }
        }
        dogRig.head.rotation.x = -happyEnergy * 0.26 + Math.sin(elapsed * 2.4) * 0.04;
        dogRig.head.rotation.z = Math.sin(elapsed * (2.2 + happyEnergy * 6.0)) * (0.04 + happyEnergy * 0.1);
      }

      // ------------------------------------------------------------------
      // 2. Counter Cat "Mimi" Animation (Purring, Head Tracking, Tail Sway)
      // ------------------------------------------------------------------
      const purr = catPetLevel;
      // Subtle purr body rise & cozy vibration when stroked
      catRig.root.position.y =
        catHomePos.y + purr * 0.016 + (purr > 0.1 ? Math.sin(elapsed * 28.0) * 0.0025 * purr : 0);
      catRig.tail.rotation.y = Math.sin(elapsed * (1.8 + purr * 4.5)) * (0.22 + purr * 0.28);
      catRig.head.rotation.x = -purr * 0.22 + Math.sin(elapsed * 1.6) * 0.03;
      catRig.head.rotation.z = purr > 0.08 ? Math.sin(elapsed * 3.2) * 0.16 * purr : 0;

      if (playerPos) {
        const dx = playerPos.x - catHomePos.x;
        const dz = playerPos.z - catHomePos.z;
        if (dx * dx + dz * dz < 20) {
          // Cat sits facing -Z (root yaw = PI), so local +Z is world -Z
          const desiredLocalYaw = THREE.MathUtils.clamp(Math.atan2(-dx, -dz), -0.85, 0.85);
          catRig.head.rotation.y += (desiredLocalYaw - catRig.head.rotation.y) * Math.min(1, clampedDt * 4.5);
        }
      }

      // ------------------------------------------------------------------
      // 3. Pooled Floating Heart Particles
      // ------------------------------------------------------------------
      for (let i = 0; i < hearts.length; i++) {
        const h = hearts[i];
        if (!h.active) continue;
        h.age += clampedDt;
        if (h.age >= h.life) {
          h.active = false;
          h.mesh.visible = false;
          continue;
        }
        const t = h.age / h.life;
        h.mesh.position.x += h.vx * clampedDt;
        h.mesh.position.y += h.vy * clampedDt;
        h.mesh.position.z += h.vz * clampedDt;
        const scale = (1 - t * 0.45) * (0.75 + Math.sin(t * Math.PI) * 0.45);
        h.mesh.scale.setScalar(scale);
        if (playerPos) {
          targetTmp.set(playerPos.x, h.mesh.position.y, playerPos.z);
          h.mesh.lookAt(targetTmp);
        } else {
          h.mesh.rotation.y = elapsed * 2.0 + i;
        }
      }
    },
  };
}
