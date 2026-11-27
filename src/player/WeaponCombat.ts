import * as THREE from 'three';
import type { World } from '../types';
import { getWeaponById, type WeaponId } from './PlayerLoadout';

interface PooledTracer {
  line: THREE.Line;
  positions: Float32Array;
  posAttr: THREE.BufferAttribute;
  mat: THREE.LineBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
}

interface PooledSpark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
}

const TRACER_POOL_SIZE = 16;
const SPARK_POOL_SIZE = 12;

/**
 * Lightweight 100% procedural 3D weapon firing & visual feedback system.
 * Uses pre-allocated object pools for tracer beams and impact sparks
 * (zero dynamic Three.js lights and zero per-shot geometry/material allocations).
 */
export class WeaponCombatSystem {
  private readonly raycaster = new THREE.Raycaster();
  private readonly rayOrigin = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly endPoint = new THREE.Vector3();
  private readonly pelletTarget = new THREE.Vector3();
  private readonly hitPointTmp = new THREE.Vector3();
  private readonly nearbyMeshes: THREE.Object3D[] = [];

  private readonly muzzleMesh: THREE.Mesh;
  private readonly muzzleMat: THREE.MeshBasicMaterial;
  private muzzleTimer = 0;

  private readonly tracerPool: PooledTracer[] = [];
  private readonly sparkPool: PooledSpark[] = [];
  private tracerCursor = 0;
  private sparkCursor = 0;

  private cooldown = 0;
  private lastShotRange = 0;

  constructor(scene: THREE.Scene) {
    this.muzzleMat = new THREE.MeshBasicMaterial({
      color: 0xffe49a,
      transparent: true,
      opacity: 0.95,
    });
    this.muzzleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), this.muzzleMat);
    this.muzzleMesh.scale.set(1, 1, 1.8);
    this.muzzleMesh.visible = false;
    scene.add(this.muzzleMesh);

    // Pre-allocate tracer pool (reused across all shots)
    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const positions = new Float32Array(6);
      const posAttr = new THREE.BufferAttribute(positions, 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', posAttr);
      const mat = new THREE.LineBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0.9,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.tracerPool.push({ line, positions, posAttr, mat, active: false, life: 0, maxLife: 0.08 });
    }

    // Pre-allocate impact spark pool with shared geometry
    const sharedSparkGeo = new THREE.SphereGeometry(0.085, 6, 6);
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffae42,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(sharedSparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparkPool.push({ mesh, mat, active: false, life: 0, maxLife: 0.22 });
    }
  }

  public canFire(): boolean {
    return this.cooldown <= 0;
  }

  /** Copies the most recent firearm ray into scratch vectors and returns hit distance in meters. */
  public getLastShotRay(originOut: THREE.Vector3, dirOut: THREE.Vector3): number {
    originOut.copy(this.rayOrigin);
    dirOut.copy(this.rayDir);
    return this.lastShotRange;
  }

  /**
   * Attempts to fire/swing the equipped weapon.
   * Returns `'fired'`, `'empty'`, or `'cooldown'`.
   */
  public tryFire(
    weaponId: WeaponId,
    ammo: Record<WeaponId, number>,
    muzzleWorldPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    world: World,
    aimOverride?: { origin: THREE.Vector3; dir: THREE.Vector3 }
  ): 'fired' | 'empty' | 'cooldown' {
    if (this.cooldown > 0 || weaponId === 'none') return 'cooldown';
    const def = getWeaponById(weaponId);

    if (!def.isMelee) {
      if ((ammo[weaponId] ?? 0) <= 0) {
        this.cooldown = 0.25;
        return 'empty';
      }
      ammo[weaponId] = Math.max(0, ammo[weaponId] - 1);
    }

    this.cooldown = def.fireCooldown;
    if (def.isMelee) return 'fired';

    // Raycast from VR controller aim ray (if provided) or camera center
    if (aimOverride) {
      this.rayOrigin.copy(aimOverride.origin);
      this.rayDir.copy(aimOverride.dir).normalize();
    } else {
      camera.getWorldPosition(this.rayOrigin);
      camera.getWorldDirection(this.rayDir);
    }
    const maxDist = 28 + def.range * 0.95;

    this.endPoint.copy(this.rayOrigin).addScaledVector(this.rayDir, maxDist);
    const candidates = world.queryCameraMeshes(this.rayOrigin, this.endPoint, this.nearbyMeshes);

    this.raycaster.set(this.rayOrigin, this.rayDir);
    this.raycaster.near = 0.4;
    this.raycaster.far = maxDist;
    const hits = this.raycaster.intersectObjects(candidates as THREE.Object3D[], false);

    let hasHit = false;
    this.lastShotRange = maxDist;
    if (hits.length > 0) {
      this.hitPointTmp.copy(hits[0].point);
      this.endPoint.copy(this.hitPointTmp);
      this.lastShotRange = hits[0].distance;
      hasHit = true;
    }

    // Brief emissive muzzle flash mesh (zero Three.js lights added)
    this.muzzleMesh.position.copy(muzzleWorldPos);
    this.muzzleMesh.lookAt(this.endPoint);
    this.muzzleMesh.visible = true;
    this.muzzleTimer = 0.055;

    // Spawn 1 tracer (or 4 pellets for shotgun) from pool
    const pellets = weaponId === 'shotgun' ? 4 : 1;
    for (let i = 0; i < pellets; i++) {
      this.pelletTarget.copy(this.endPoint);
      if (pellets > 1) {
        const spread = 0.06 * muzzleWorldPos.distanceTo(this.pelletTarget);
        this.pelletTarget.x += (Math.random() - 0.5) * spread;
        this.pelletTarget.y += (Math.random() - 0.5) * spread;
        this.pelletTarget.z += (Math.random() - 0.5) * spread;
      }
      this.spawnTracer(muzzleWorldPos, this.pelletTarget);
    }

    if (hasHit) {
      this.spawnImpactSpark(this.hitPointTmp);
    }

    return 'fired';
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3): void {
    const slot = this.tracerPool[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % TRACER_POOL_SIZE;

    slot.positions[0] = from.x;
    slot.positions[1] = from.y;
    slot.positions[2] = from.z;
    slot.positions[3] = to.x;
    slot.positions[4] = to.y;
    slot.positions[5] = to.z;
    slot.posAttr.needsUpdate = true;

    slot.mat.opacity = 0.9;
    slot.life = slot.maxLife;
    slot.active = true;
    slot.line.visible = true;
  }

  private spawnImpactSpark(point: THREE.Vector3): void {
    const slot = this.sparkPool[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;

    slot.mesh.position.copy(point);
    slot.mesh.scale.setScalar(0.5);
    slot.mat.opacity = 0.95;
    slot.life = slot.maxLife;
    slot.active = true;
    slot.mesh.visible = true;
  }

  public update(dt: number): void {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleMesh.visible = false;
      }
    }

    for (let i = 0; i < this.tracerPool.length; i++) {
      const t = this.tracerPool[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.line.visible = false;
      } else {
        t.mat.opacity = (t.life / t.maxLife) * 0.9;
      }
    }

    for (let i = 0; i < this.sparkPool.length; i++) {
      const s = this.sparkPool[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        const k = s.life / s.maxLife;
        s.mat.opacity = k;
        s.mesh.scale.setScalar(0.5 + (1 - k) * 1.4);
      }
    }
  }
}
