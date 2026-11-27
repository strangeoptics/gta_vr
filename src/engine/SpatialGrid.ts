import * as THREE from 'three';
import type { AABB } from '../types';

function cellKey(cx: number, cz: number): number {
  // Packs signed 16-bit cell coordinates into a single integer key (supports +-32767 cells)
  return ((cx + 32768) << 16) | ((cz + 32768) & 0xffff);
}

/**
 * Zero-allocation-per-query 2D spatial hash grid for static AABB colliders.
 */
export class SpatialAABBGrid {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cells = new Map<number, number[]>();
  private readonly items: readonly AABB[];
  private readonly stamps: Int32Array;
  private stamp = 0;

  constructor(items: readonly AABB[], cellSize = 16) {
    this.items = items;
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
    this.stamps = new Int32Array(items.length);

    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      const x0 = Math.floor(b.minX * this.invCellSize);
      const x1 = Math.floor(b.maxX * this.invCellSize);
      const z0 = Math.floor(b.minZ * this.invCellSize);
      const z1 = Math.floor(b.maxZ * this.invCellSize);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const k = cellKey(cx, cz);
          let list = this.cells.get(k);
          if (!list) {
            list = [];
            this.cells.set(k, list);
          }
          list.push(i);
        }
      }
    }
  }

  public query(minX: number, maxX: number, minZ: number, maxZ: number, out: AABB[] = []): AABB[] {
    out.length = 0;
    const x0 = Math.floor(minX * this.invCellSize);
    const x1 = Math.floor(maxX * this.invCellSize);
    const z0 = Math.floor(minZ * this.invCellSize);
    const z1 = Math.floor(maxZ * this.invCellSize);

    const s = ++this.stamp;
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const list = this.cells.get(cellKey(cx, cz));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const idx = list[j];
          if (this.stamps[idx] !== s) {
            this.stamps[idx] = s;
            out.push(this.items[idx]);
          }
        }
      }
    }
    return out;
  }

  public get size(): number {
    return this.cellSize;
  }
}

/**
 * Zero-allocation-per-query 2D spatial hash grid for static camera-occluding meshes.
 */
export class SpatialMeshGrid {
  private readonly invCellSize: number;
  private readonly cells = new Map<number, number[]>();
  private readonly items: readonly THREE.Object3D[];
  private readonly stamps: Int32Array;
  private stamp = 0;

  constructor(meshes: readonly THREE.Object3D[], cellSize = 16) {
    this.items = meshes;
    this.invCellSize = 1 / cellSize;
    this.stamps = new Int32Array(meshes.length);
    const box = new THREE.Box3();

    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      m.updateWorldMatrix(true, false);
      box.setFromObject(m);
      if (box.isEmpty()) continue;

      const x0 = Math.floor(box.min.x * this.invCellSize);
      const x1 = Math.floor(box.max.x * this.invCellSize);
      const z0 = Math.floor(box.min.z * this.invCellSize);
      const z1 = Math.floor(box.max.z * this.invCellSize);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const k = cellKey(cx, cz);
          let list = this.cells.get(k);
          if (!list) {
            list = [];
            this.cells.set(k, list);
          }
          list.push(i);
        }
      }
    }
  }

  public querySegment(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    pad = 1.0,
    out: THREE.Object3D[] = []
  ): THREE.Object3D[] {
    out.length = 0;
    const minX = Math.min(p0.x, p1.x) - pad;
    const maxX = Math.max(p0.x, p1.x) + pad;
    const minZ = Math.min(p0.z, p1.z) - pad;
    const maxZ = Math.max(p0.z, p1.z) + pad;

    const x0 = Math.floor(minX * this.invCellSize);
    const x1 = Math.floor(maxX * this.invCellSize);
    const z0 = Math.floor(minZ * this.invCellSize);
    const z1 = Math.floor(maxZ * this.invCellSize);

    const s = ++this.stamp;
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const list = this.cells.get(cellKey(cx, cz));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const idx = list[j];
          if (this.stamps[idx] !== s) {
            this.stamps[idx] = s;
            out.push(this.items[idx]);
          }
        }
      }
    }
    return out;
  }
}
