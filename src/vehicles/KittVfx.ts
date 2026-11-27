import * as THREE from 'three';

interface TurbineParticleSlot {
  active: boolean;
  age: number;
  lifetime: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

const MAX_TURBINE_PARTICLES = 64;
const BOOST_BURST_COUNT = 14;

const TURBINE_COLORS: readonly THREE.Color[] = [
  new THREE.Color('#ff2a4a'), // Red
  new THREE.Color('#ff9f43'), // Orange
  new THREE.Color('#36f1e6'), // Cyan
];

/**
 * Object-pooled turbine exhaust VFX for K.I.T.T.'s Turbo-Boost jump.
 * Zero per-frame allocations / zero GC hiccups.
 */
export class KittVfx {
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly slots: TurbineParticleSlot[] = [];
  private cursor = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.22);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_TURBINE_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_TURBINE_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, TURBINE_COLORS[0]);
      this.slots.push({
        active: false,
        age: 0,
        lifetime: 0.5,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        r: 1,
        g: 0.2,
        b: 0.3,
      });
    }
    scene.add(this.particleMesh);
  }

  /**
   * Emits 14 pooled turbine exhaust particles ~2.1 m behind K.I.T.T.'s rear,
   * shooting backward and slightly upward in Red, Orange, and Cyan (life: 0.4–0.65 s).
   */
  public spawnTurboBoostBurst(carX: number, carY: number, carZ: number, yaw: number): void {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const originX = carX - fwdX * 2.1;
    const originY = carY + 0.38;
    const originZ = carZ - fwdZ * 2.1;

    for (let i = 0; i < BOOST_BURST_COUNT; i++) {
      const slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_TURBINE_PARTICLES;

      const lateralOffset = (Math.random() - 0.5) * 0.95;
      const verticalOffset = (Math.random() - 0.3) * 0.26;
      const backSpeed = 8.5 + Math.random() * 8.5;
      const lateralSpread = (Math.random() - 0.5) * 3.4;
      const upSpeed = 1.6 + Math.random() * 3.2;

      const color = TURBINE_COLORS[i % TURBINE_COLORS.length];

      slot.active = true;
      slot.age = 0;
      slot.lifetime = 0.4 + Math.random() * 0.25; // 0.4–0.65 s
      slot.x = originX + rightX * lateralOffset;
      slot.y = originY + verticalOffset;
      slot.z = originZ + rightZ * lateralOffset;
      slot.vx = -fwdX * backSpeed + rightX * lateralSpread;
      slot.vy = upSpeed;
      slot.vz = -fwdZ * backSpeed + rightZ * lateralSpread;
      slot.size = 0.85 + Math.random() * 0.85;
      slot.r = color.r;
      slot.g = color.g;
      slot.b = color.b;
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_TURBINE_PARTICLES; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;
      dirty = true;
      slot.age += dt;
      if (slot.age >= slot.lifetime) {
        slot.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const drag = Math.max(0, 1 - dt * 2.8);
      slot.vx *= drag;
      slot.vz *= drag;
      slot.vy += 1.4 * dt; // slight buoyant rise of hot turbine exhaust
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;

      const lifeRatio = 1 - slot.age / slot.lifetime;
      const sc = slot.size * (0.35 + 0.95 * lifeRatio);
      this.dummy.position.set(slot.x, slot.y, slot.z);
      this.dummy.rotation.set(slot.age * 7, slot.age * 10, slot.age * 5);
      this.dummy.scale.set(sc, sc, sc * 1.4);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);

      const glow = lifeRatio * 1.65;
      this.tempColor.setRGB(slot.r * glow, slot.g * glow, slot.b * glow);
      this.particleMesh.setColorAt(i, this.tempColor);
    }

    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
