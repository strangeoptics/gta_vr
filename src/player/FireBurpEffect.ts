import * as THREE from 'three';

interface FlameParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  isEmber: boolean;
}

const COLOR_CORE = new THREE.Color(0xfff4b0);
const COLOR_MID = new THREE.Color(0xff7a18);
const COLOR_TAIL = new THREE.Color(0xd9260a);
const COLOR_SMOKE = new THREE.Color(0x2c1b18);

/**
 * 100% procedural 3D fire-burp particle effect triggered after eating Napalm Wings '86.
 * Zero dynamic Three.js lights (uses bright emissive-like MeshBasicMaterial flame puffs
 * that naturally trigger subtle UnrealBloom glow and fade into rising embers/smoke).
 */
export class FireBurpEffect {
  private readonly scene: THREE.Scene;
  private readonly particles: FlameParticle[] = [];
  private readonly puffGeo = new THREE.SphereGeometry(0.11, 7, 6);
  private readonly emberGeo = new THREE.SphereGeometry(0.032, 5, 4);

  private emitTimer = 0;
  private emitDuration = 0;
  private spawnAccum = 0;

  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public isActive(): boolean {
    return this.emitTimer > 0 || this.particles.length > 0;
  }

  /** Starts a ~1.05s roaring flame-burp stream from the character's mouth. */
  public trigger(): void {
    this.emitDuration = 1.05;
    this.emitTimer = this.emitDuration;
    this.spawnAccum = 0.05; // Spawn an immediate ignition puff on the first frame
  }

  public update(dt: number, origin: THREE.Vector3, forwardDir: THREE.Vector3): void {
    // Emit new flame puffs & embers while the burp is active
    if (this.emitTimer > 0) {
      this.emitTimer = Math.max(0, this.emitTimer - dt);
      const progress = 1 - this.emitTimer / Math.max(0.001, this.emitDuration);
      // Strongest flame jet in the middle of the belch, tapering off cleanly
      const intensity = Math.sin(Math.min(1, progress) * Math.PI);
      const rate = 34 + intensity * 42;
      this.spawnAccum += dt * rate;

      this.tmpRight.crossVectors(forwardDir, this.worldUp);
      if (this.tmpRight.lengthSq() < 1e-4) {
        this.tmpRight.set(1, 0, 0);
      } else {
        this.tmpRight.normalize();
      }
      this.tmpUp.crossVectors(this.tmpRight, forwardDir).normalize();

      while (this.spawnAccum >= 1) {
        this.spawnAccum -= 1;
        this.spawnFlamePuff(origin, forwardDir, intensity);
        if (Math.random() < 0.45) {
          this.spawnEmber(origin, forwardDir, intensity);
        }
      }
    }

    // Update active flame & ember particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }

      const t = 1 - p.life / p.maxLife; // 0 -> 1
      // Air drag + hot flame buoyancy
      const drag = Math.exp(-dt * (p.isEmber ? 1.8 : 2.9));
      p.velocity.multiplyScalar(drag);
      p.velocity.y += (p.isEmber ? 1.8 : 1.35) * dt;

      p.mesh.position.addScaledVector(p.velocity, dt);

      const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
      p.mesh.scale.setScalar(scale);

      if (p.isEmber) {
        p.mat.color.copy(COLOR_CORE).lerp(COLOR_MID, Math.min(1, t * 1.4));
        p.mat.opacity = (1 - t) * 0.95;
      } else {
        // Color ramp: hot white-yellow core -> bright orange -> deep red -> dark smoke
        if (t < 0.28) {
          p.mat.color.copy(COLOR_CORE).lerp(COLOR_MID, t / 0.28);
        } else if (t < 0.68) {
          p.mat.color.copy(COLOR_MID).lerp(COLOR_TAIL, (t - 0.28) / 0.4);
        } else {
          p.mat.color.copy(COLOR_TAIL).lerp(COLOR_SMOKE, (t - 0.68) / 0.32);
        }
        p.mat.opacity = t < 0.15 ? (t / 0.15) * 0.92 : (1 - (t - 0.15) / 0.85) * 0.92;
      }
    }
  }

  private spawnFlamePuff(
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    intensity: number
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: COLOR_CORE.clone(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.puffGeo, mat);

    const spreadR = (Math.random() - 0.5) * 0.12;
    const spreadU = (Math.random() - 0.5) * 0.1;
    mesh.position
      .copy(origin)
      .addScaledVector(forwardDir, 0.08 + Math.random() * 0.12)
      .addScaledVector(this.tmpRight, spreadR)
      .addScaledVector(this.tmpUp, spreadU);

    const speed = 3.8 + intensity * 3.4 + Math.random() * 1.4;
    const velocity = new THREE.Vector3()
      .copy(forwardDir)
      .multiplyScalar(speed)
      .addScaledVector(this.tmpRight, (Math.random() - 0.5) * 1.25)
      .addScaledVector(this.tmpUp, (Math.random() - 0.35) * 1.05);

    const maxLife = 0.34 + Math.random() * 0.24;
    const startScale = 0.55 + Math.random() * 0.35;
    const endScale = 2.1 + intensity * 1.45 + Math.random() * 0.7;
    mesh.scale.setScalar(startScale);

    this.scene.add(mesh);
    this.particles.push({
      mesh,
      mat,
      velocity,
      life: maxLife,
      maxLife,
      startScale,
      endScale,
      isEmber: false,
    });
  }

  private spawnEmber(
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    intensity: number
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: COLOR_CORE.clone(),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.emberGeo, mat);
    mesh.position.copy(origin).addScaledVector(forwardDir, 0.12);

    const speed = 4.6 + intensity * 3.8 + Math.random() * 2.2;
    const velocity = new THREE.Vector3()
      .copy(forwardDir)
      .multiplyScalar(speed)
      .addScaledVector(this.tmpRight, (Math.random() - 0.5) * 2.1)
      .addScaledVector(this.tmpUp, (Math.random() - 0.2) * 1.6);

    const maxLife = 0.45 + Math.random() * 0.35;
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      mat,
      velocity,
      life: maxLife,
      maxLife,
      startScale: 1.0,
      endScale: 0.2,
      isEmber: true,
    });
  }
}
