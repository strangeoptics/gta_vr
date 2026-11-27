import * as THREE from 'three';
import {
  CLUB_CEIL_Y,
  CLUB_CENTER_Z,
  CLUB_FLOOR_Y,
  CLUB_MEZZ_Y,
  CLUB_STAGE_Y,
  type ClubStyleDef,
} from './NightclubLayout';

interface FogPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
}

interface ConfettiPiece {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  swayPhase: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface GoldenSpark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

export interface NightclubVfxHandle {
  triggerDrop(style: ClubStyleDef): void;
  triggerVipChampagneShow(style: ClubStyleDef): void;
  update(elapsed: number, dt: number, visible: boolean, style: ClubStyleDef): void;
}

const FOG_POOL_SIZE = 28;
const CONFETTI_POOL_SIZE = 48;
const SPARK_POOL_SIZE = 32;
const DROP_INTERVAL_SEC = 30.0;

/**
 * Pooled, zero-allocation DJ Beat-Drop VFX:
 * Every 30 seconds (or on special hype events), the two DJ stage fog machines release
 * billowing low-lying floor haze while neon confetti flutters down from the overhead truss.
 */
export function buildNightclubVfx(interiorGroup: THREE.Group): NightclubVfxHandle {
  const vfxGroup = new THREE.Group();
  vfxGroup.name = 'Nightclub:Vfx';
  interiorGroup.add(vfxGroup);

  // Pre-allocate fog puff pool
  const fogGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const fogPool: FogPuff[] = [];
  for (let i = 0; i < FOG_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xb8e6ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(fogGeo, mat);
    mesh.visible = false;
    vfxGroup.add(mesh);
    fogPool.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 4.5,
      baseScale: 1,
      active: false,
    });
  }

  // Pre-allocate confetti pool
  const confettiGeo = new THREE.PlaneGeometry(0.16, 0.08);
  const confettiPool: ConfettiPiece[] = [];
  for (let i = 0; i < CONFETTI_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff2ea6,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(confettiGeo, mat);
    mesh.visible = false;
    vfxGroup.add(mesh);
    confettiPool.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      swayPhase: i * 0.7,
      life: 0,
      maxLife: 5.5,
      active: false,
    });
  }

  // Pre-allocate golden VIP champagne fountain sparkler pool
  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  const sparkPool: GoldenSpark[] = [];
  for (let i = 0; i < SPARK_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xffd166 : 0xfff3b0,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.visible = false;
    vfxGroup.add(mesh);
    sparkPool.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 2.2,
      active: false,
    });
  }

  let dropTimer = 22.0; // First beat-drop fires ~8 seconds after entering for immediate wow factor!

  const triggerDrop = (style: ClubStyleDef): void => {
    const palette = [style.primaryHex, style.secondaryHex, style.accentHex, 0xffffff];

    // 1. Burst fog puffs from both DJ stage fog machines (z = 169.5 & z = 180.5)
    for (let i = 0; i < fogPool.length; i++) {
      const f = fogPool[i];
      const machineZ = i % 2 === 0 ? 169.5 : 180.5;
      const spread = ((i * 37) % 100) / 100;
      f.active = true;
      f.maxLife = 3.6 + spread * 1.8;
      f.life = f.maxLife;
      f.baseScale = 0.7 + spread * 0.65;
      f.mesh.visible = true;
      f.mesh.position.set(51.4, CLUB_STAGE_Y + 0.15, machineZ + (spread - 0.5) * 0.4);
      f.mesh.scale.set(f.baseScale, f.baseScale * 0.55, f.baseScale);
      f.vx = 2.6 + spread * 2.8;
      f.vy = -0.25 + (spread - 0.5) * 0.22;
      f.vz = (machineZ < CLUB_CENTER_Z ? 0.55 : -0.55) + (spread - 0.5) * 1.6;
      f.mat.color.setHex(i % 2 === 0 ? style.primaryHex : 0xdbeafe);
      f.mat.opacity = 0.24;
    }

    // 2. Burst neon confetti from overhead lighting truss above the Main Dancefloor
    for (let i = 0; i < confettiPool.length; i++) {
      const c = confettiPool[i];
      const r1 = ((i * 53 + 17) % 100) / 100;
      const r2 = ((i * 79 + 31) % 100) / 100;
      c.active = true;
      c.maxLife = 4.6 + r1 * 1.8;
      c.life = c.maxLife;
      c.mesh.visible = true;
      c.mesh.position.set(
        56.0 + r1 * 16.0,
        CLUB_CEIL_Y - 1.0 - r2 * 0.6,
        166.0 + r2 * 18.0
      );
      c.vx = (r1 - 0.5) * 1.4;
      c.vy = -1.25 - r2 * 0.65;
      c.vz = (r2 - 0.5) * 1.4;
      c.spinX = 3.0 + r1 * 5.0;
      c.spinY = 2.5 + r2 * 4.5;
      c.spinZ = 2.0 + r1 * 4.0;
      c.mat.color.setHex(palette[i % palette.length]);
      c.mat.opacity = 0.95;
    }
  };

  const triggerVipChampagneShow = (style: ClubStyleDef): void => {
    // 1. Golden sparkler & confetti fountain erupting directly from the center VIP table!
    for (let i = 0; i < sparkPool.length; i++) {
      const s = sparkPool[i];
      const ang = (i / sparkPool.length) * Math.PI * 2 + (i % 5) * 0.23;
      const spread = 0.7 + ((i * 29) % 100) / 100 * 1.3;
      s.active = true;
      s.maxLife = 1.6 + ((i * 41) % 100) / 100 * 1.4;
      s.life = s.maxLife;
      s.mesh.visible = true;
      s.mesh.position.set(85.8, CLUB_MEZZ_Y + 0.92, CLUB_CENTER_Z);
      s.vx = Math.cos(ang) * spread;
      s.vy = 2.8 + ((i * 37) % 100) / 100 * 2.4;
      s.vz = Math.sin(ang) * spread;
      s.mat.opacity = 1.0;
    }
    // 2. Also fire a celebratory fog & confetti drop on the Main Floor below!
    triggerDrop(style);
  };

  return {
    triggerDrop,
    triggerVipChampagneShow,

    update(elapsed: number, dt: number, visible: boolean, style: ClubStyleDef): void {
      if (!visible) return;

      dropTimer += dt;
      if (dropTimer >= DROP_INTERVAL_SEC) {
        dropTimer -= DROP_INTERVAL_SEC;
        triggerDrop(style);
      }

      // Update pooled fog puffs
      for (let i = 0; i < fogPool.length; i++) {
        const f = fogPool[i];
        if (!f.active) continue;
        f.life -= dt;
        if (f.life <= 0) {
          f.active = false;
          f.mesh.visible = false;
          continue;
        }
        const frac = 1 - f.life / f.maxLife;
        f.vx *= 1 - Math.min(0.9, dt * 0.72);
        f.vz *= 1 - Math.min(0.9, dt * 0.65);
        f.mesh.position.x += f.vx * dt;
        f.mesh.position.y = Math.max(CLUB_FLOOR_Y + 0.35, f.mesh.position.y + f.vy * dt);
        f.mesh.position.z += f.vz * dt;
        const grow = f.baseScale * (1 + frac * 2.4);
        f.mesh.scale.set(grow, grow * 0.45, grow);
        // Smooth fade in then fade out
        const alpha = frac < 0.15 ? (frac / 0.15) * 0.22 : (1 - frac) * 0.26;
        f.mat.opacity = Math.max(0, alpha);
      }

      // Update pooled confetti strips
      for (let i = 0; i < confettiPool.length; i++) {
        const c = confettiPool[i];
        if (!c.active) continue;
        c.life -= dt;
        if (c.life <= 0 || c.mesh.position.y <= CLUB_FLOOR_Y + 0.05) {
          c.active = false;
          c.mesh.visible = false;
          continue;
        }
        c.mesh.position.x += (c.vx + Math.sin(elapsed * 3.4 + c.swayPhase) * 0.65) * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += (c.vz + Math.cos(elapsed * 2.9 + c.swayPhase) * 0.65) * dt;
        c.mesh.rotation.x += c.spinX * dt;
        c.mesh.rotation.y += c.spinY * dt;
        c.mesh.rotation.z += c.spinZ * dt;
        c.mat.opacity = Math.min(0.95, (c.life / c.maxLife) * 1.4);
      }

      // Update pooled golden VIP champagne sparklers
      for (let i = 0; i < sparkPool.length; i++) {
        const s = sparkPool[i];
        if (!s.active) continue;
        s.life -= dt;
        if (s.life <= 0 || s.mesh.position.y <= CLUB_MEZZ_Y + 0.05) {
          s.active = false;
          s.mesh.visible = false;
          continue;
        }
        s.vy -= 5.8 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += 8.0 * dt;
        s.mesh.rotation.y += 10.0 * dt;
        s.mat.opacity = Math.min(1.0, (s.life / s.maxLife) * 1.5);
      }
    },
  };
}
