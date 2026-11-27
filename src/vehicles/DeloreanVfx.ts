import * as THREE from 'three';

interface FireStripSlot {
  active: boolean;
  age: number;
  lifetime: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
}

interface ScorchSlot {
  active: boolean;
  age: number;
  lifetime: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface SparkSlot {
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
  gravity: number;
}

interface LightningSlot {
  active: boolean;
  age: number;
  lifetime: number;
  line: THREE.Line;
  positions: Float32Array;
  material: THREE.LineBasicMaterial;
}

const MAX_FIRE_STRIPS = 240;
const MAX_SCORCH_MARKS = 64;
const MAX_SPARKS = 180;
const MAX_LIGHTNING_ARCS = 32;
const LIGHTNING_VERTS = 6;

const FIRE_BASE_COLOR = new THREE.Color('#ffae33');
const EMBER_COLORS = [new THREE.Color('#ff9922'), new THREE.Color('#ff4411')];
const ELECTRIC_SPARK_COLORS = [
  new THREE.Color('#7ef9ff'),
  new THREE.Color('#ffffff'),
  new THREE.Color('#ffe082'),
];

/**
 * Object-pooled 88-MPH VFX system for the DeLorean DMC-12:
 * - Twin burning fire trails (+ scorch marks on departure/arrival) via InstancedMesh
 * - Rising embers & electric flying sparks via InstancedMesh
 * - Jagged cyan mini-lightning arcs via pooled THREE.Line objects
 * Zero per-frame allocations / zero GC hiccups.
 */
export class DeloreanVfx {
  private readonly fireMesh: THREE.InstancedMesh;
  private readonly fireSlots: FireStripSlot[] = [];
  private fireCursor = 0;

  private readonly scorchMesh: THREE.InstancedMesh;
  private readonly scorchSlots: ScorchSlot[] = [];
  private scorchCursor = 0;

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkSlots: SparkSlot[] = [];
  private sparkCursor = 0;

  private readonly lightningSlots: LightningSlot[] = [];
  private lightningCursor = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    // 1. Fire trail strips (additive orange-gold flames flat on asphalt)
    const fireGeo = new THREE.PlaneGeometry(0.42, 1.48);
    fireGeo.rotateX(-Math.PI * 0.5);
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.fireMesh = new THREE.InstancedMesh(fireGeo, fireMat, MAX_FIRE_STRIPS);
    this.fireMesh.frustumCulled = false;
    this.fireMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_FIRE_STRIPS; i++) {
      this.fireMesh.setMatrixAt(i, this.dummy.matrix);
      this.fireMesh.setColorAt(i, FIRE_BASE_COLOR);
      this.fireSlots.push({
        active: false,
        age: 0,
        lifetime: 2.5,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        phase: 0,
      });
    }
    scene.add(this.fireMesh);

    // 2. Dark asphalt scorch / skid marks under time-jump trails
    const scorchGeo = new THREE.PlaneGeometry(0.36, 1.55);
    scorchGeo.rotateX(-Math.PI * 0.5);
    const scorchMat = new THREE.MeshBasicMaterial({
      color: '#120d16',
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.scorchMesh = new THREE.InstancedMesh(scorchGeo, scorchMat, MAX_SCORCH_MARKS);
    this.scorchMesh.frustumCulled = false;
    this.scorchMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_SCORCH_MARKS; i++) {
      this.scorchMesh.setMatrixAt(i, this.dummy.matrix);
      this.scorchSlots.push({
        active: false,
        age: 0,
        lifetime: 4.5,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
      });
    }
    scene.add(this.scorchMesh);

    // 3. Embers & electric sparks (additive glowing cubes)
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparkMesh.setColorAt(i, EMBER_COLORS[0]);
      this.sparkSlots.push({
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
        g: 1,
        b: 1,
        gravity: 0,
      });
    }
    scene.add(this.sparkMesh);

    // 4. Pooled jagged electric lightning lines (6 vertices each)
    for (let i = 0; i < MAX_LIGHTNING_ARCS; i++) {
      const positions = new Float32Array(LIGHTNING_VERTS * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: '#8cf8ff',
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);

      this.lightningSlots.push({
        active: false,
        age: 0,
        lifetime: 0.1,
        line,
        positions,
        material: mat,
      });
    }
  }

  /**
   * Spawns twin burning fire strips behind the rear wheels (side = +-0.92, 1.45 m behind center).
   * Optionally spawns rising embers (45% chance per wheel) and asphalt scorch marks.
   */
  public spawnFireTrailPair(
    carX: number,
    groundY: number,
    carZ: number,
    yaw: number,
    backOffset = 1.45,
    withScorch = false
  ): void {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    // Right vector in local car space (+X when yaw = 0 -> (-cos, sin)? Wait:
    // rotateY(yaw) maps local (1,0,0) -> (cos(yaw), 0, -sin(yaw))
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (const side of [-0.92, 0.92]) {
      const px = carX - fwdX * backOffset + rightX * side;
      const pz = carZ - fwdZ * backOffset + rightZ * side;

      const slot = this.fireSlots[this.fireCursor];
      this.fireCursor = (this.fireCursor + 1) % MAX_FIRE_STRIPS;
      slot.active = true;
      slot.age = 0;
      slot.lifetime = 2.5;
      slot.x = px;
      slot.y = groundY + 0.045;
      slot.z = pz;
      slot.yaw = yaw;
      slot.phase = Math.random() * Math.PI * 2;

      if (withScorch) {
        const sc = this.scorchSlots[this.scorchCursor];
        this.scorchCursor = (this.scorchCursor + 1) % MAX_SCORCH_MARKS;
        sc.active = true;
        sc.age = 0;
        sc.lifetime = 4.5;
        sc.x = px;
        sc.y = groundY + 0.025;
        sc.z = pz;
        sc.yaw = yaw;
      }

      // 45% chance of rising ember/spark particle above the flame trail
      if (Math.random() < 0.45) {
        const c = EMBER_COLORS[Math.random() < 0.5 ? 0 : 1];
        this.spawnSpark(
          px + (Math.random() - 0.5) * 0.25,
          groundY + 0.08,
          pz + (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.9,
          1.4 + Math.random() * 2.1,
          (Math.random() - 0.5) * 0.9,
          0.45 + Math.random() * 0.45,
          0.9 + Math.random() * 0.7,
          c,
          -1.2
        );
      }
    }
  }

  /**
   * Spawns a jagged 6-vertex electric lightning arc around the stainless steel body.
   */
  public spawnLightningArc(carX: number, carY: number, carZ: number, yaw: number, spread = 1.0): void {
    const slot = this.lightningSlots[this.lightningCursor];
    this.lightningCursor = (this.lightningCursor + 1) % MAX_LIGHTNING_ARCS;

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // Random start & end points on the DeLorean chassis envelope
    const sx = (Math.random() * 2 - 1) * 1.08 * spread;
    const sy = 0.38 + Math.random() * 0.92;
    const sz = (Math.random() * 2 - 1) * 2.15 * spread;

    const ex = sx + (Math.random() * 2 - 1) * 1.2 * spread;
    const ey = 0.35 + Math.random() * 1.05;
    const ez = sz + (Math.random() * 2 - 1) * 1.6 * spread;

    const pos = slot.positions;
    for (let i = 0; i < LIGHTNING_VERTS; i++) {
      const t = i / (LIGHTNING_VERTS - 1);
      const jitterScale = i === 0 || i === LIGHTNING_VERTS - 1 ? 0 : 0.32 * spread;
      const lx = sx + (ex - sx) * t + (Math.random() - 0.5) * jitterScale;
      const ly = sy + (ey - sy) * t + (Math.random() - 0.5) * jitterScale;
      const lz = sz + (ez - sz) * t + (Math.random() - 0.5) * jitterScale;

      pos[i * 3] = carX + rightX * lx + fwdX * lz;
      pos[i * 3 + 1] = carY + ly;
      pos[i * 3 + 2] = carZ + rightZ * lx + fwdZ * lz;
    }

    const posAttr = slot.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    slot.active = true;
    slot.age = 0;
    slot.lifetime = 0.08 + Math.random() * 0.04; // 0.08 - 0.12 s
    slot.material.opacity = 1.0;
    slot.line.visible = true;
  }

  /**
   * Spawns 3 electric sparks flying outward from the stainless steel chassis.
   */
  public spawnElectricSparks(carX: number, carY: number, carZ: number, yaw: number, count = 3): void {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (let i = 0; i < count; i++) {
      const lx = (Math.random() * 2 - 1) * 1.05;
      const ly = 0.45 + Math.random() * 0.85;
      const lz = (Math.random() * 2 - 1) * 2.1;

      const wx = carX + rightX * lx + fwdX * lz;
      const wy = carY + ly;
      const wz = carZ + rightZ * lx + fwdZ * lz;

      const outX = rightX * Math.sign(lx || 1) * (2.5 + Math.random() * 3.5) - fwdX * (2.0 + Math.random() * 3.0);
      const outY = 1.2 + Math.random() * 3.0;
      const outZ = rightZ * Math.sign(lx || 1) * (2.5 + Math.random() * 3.5) - fwdZ * (2.0 + Math.random() * 3.0);

      const c = ELECTRIC_SPARK_COLORS[i % ELECTRIC_SPARK_COLORS.length];
      this.spawnSpark(
        wx,
        wy,
        wz,
        outX,
        outY,
        outZ,
        0.22 + Math.random() * 0.22,
        0.85 + Math.random() * 0.55,
        c,
        -7.5
      );
    }
  }

  /**
   * Spawns a burst of twin fire trails (+ optional scorch marks) and lightning arcs
   * for Time Jump departure (6 trail steps + 8 arcs) or arrival (5 trail steps + 6 arcs).
   */
  public spawnTimeJumpBurst(
    carX: number,
    groundY: number,
    carZ: number,
    yaw: number,
    trailSteps: number,
    lightningCount: number,
    withScorch: boolean
  ): void {
    for (let s = 0; s < trailSteps; s++) {
      const backOffset = 1.45 + s * 1.35;
      this.spawnFireTrailPair(carX, groundY, carZ, yaw, backOffset, withScorch);
    }
    for (let i = 0; i < lightningCount; i++) {
      this.spawnLightningArc(carX, groundY, carZ, yaw, 1.35);
    }
    this.spawnElectricSparks(carX, groundY, carZ, yaw, 12);
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    lifetime: number,
    size: number,
    color: THREE.Color,
    gravity: number
  ): void {
    const slot = this.sparkSlots[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.size = size;
    slot.r = color.r;
    slot.g = color.g;
    slot.b = color.b;
    slot.gravity = gravity;
  }

  public update(dt: number, elapsed: number): void {
    // Update fire strips
    let fireDirty = false;
    for (let i = 0; i < MAX_FIRE_STRIPS; i++) {
      const slot = this.fireSlots[i];
      if (!slot.active) continue;
      fireDirty = true;
      slot.age += dt;
      if (slot.age >= slot.lifetime) {
        slot.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.fireMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const lifeRatio = 1 - slot.age / slot.lifetime;
      const flicker = 0.72 + 0.28 * Math.sin(elapsed * 28 + slot.phase);
      const intensity = lifeRatio * lifeRatio * flicker * 1.35;
      const widthScale = 0.75 + 0.4 * lifeRatio * flicker;

      this.dummy.position.set(slot.x, slot.y, slot.z);
      this.dummy.rotation.set(0, slot.yaw, 0);
      this.dummy.scale.set(widthScale, 1, 1.0);
      this.dummy.updateMatrix();
      this.fireMesh.setMatrixAt(i, this.dummy.matrix);

      // Additive fade-out by scaling RGB towards black
      this.tempColor.setRGB(
        FIRE_BASE_COLOR.r * intensity,
        FIRE_BASE_COLOR.g * intensity * (0.65 + 0.35 * lifeRatio),
        FIRE_BASE_COLOR.b * intensity * lifeRatio
      );
      this.fireMesh.setColorAt(i, this.tempColor);
    }
    if (fireDirty) {
      this.fireMesh.instanceMatrix.needsUpdate = true;
      if (this.fireMesh.instanceColor) {
        this.fireMesh.instanceColor.needsUpdate = true;
      }
    }

    // Update scorch marks
    let scorchDirty = false;
    for (let i = 0; i < MAX_SCORCH_MARKS; i++) {
      const slot = this.scorchSlots[i];
      if (!slot.active) continue;
      scorchDirty = true;
      slot.age += dt;
      if (slot.age >= slot.lifetime) {
        slot.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.scorchMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const lifeRatio = 1 - slot.age / slot.lifetime;
      const shrink = lifeRatio < 0.25 ? lifeRatio / 0.25 : 1.0;
      this.dummy.position.set(slot.x, slot.y, slot.z);
      this.dummy.rotation.set(0, slot.yaw, 0);
      this.dummy.scale.set(shrink, 1, shrink);
      this.dummy.updateMatrix();
      this.scorchMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (scorchDirty) {
      this.scorchMesh.instanceMatrix.needsUpdate = true;
    }

    // Update embers & electric sparks
    let sparkDirty = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const slot = this.sparkSlots[i];
      if (!slot.active) continue;
      sparkDirty = true;
      slot.age += dt;
      if (slot.age >= slot.lifetime) {
        slot.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      slot.vy += slot.gravity * dt;
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;

      const lifeRatio = 1 - slot.age / slot.lifetime;
      const sc = slot.size * (0.4 + 0.6 * lifeRatio);
      this.dummy.position.set(slot.x, slot.y, slot.z);
      this.dummy.rotation.set(slot.age * 8, slot.age * 11, 0);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);

      this.tempColor.setRGB(slot.r * lifeRatio * 1.4, slot.g * lifeRatio * 1.4, slot.b * lifeRatio * 1.4);
      this.sparkMesh.setColorAt(i, this.tempColor);
    }
    if (sparkDirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) {
        this.sparkMesh.instanceColor.needsUpdate = true;
      }
    }

    // Update lightning arcs
    for (let i = 0; i < MAX_LIGHTNING_ARCS; i++) {
      const slot = this.lightningSlots[i];
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.lifetime) {
        slot.active = false;
        slot.line.visible = false;
        continue;
      }
      slot.material.opacity = 1 - slot.age / slot.lifetime;
    }
  }
}
