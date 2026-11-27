import type * as THREE from 'three';

export interface PortalZoneSpec {
  readonly id: string;
  readonly group: THREE.Object3D;
  /** Optional dark doorway/window shadow baffle shown only while `group` is culled. */
  readonly culledBackdrop?: THREE.Object3D;
  /** Zero-allocation predicate returning true when the interior should be rendered. */
  readonly shouldShow: (playerPos: THREE.Vector3) => boolean;
}

/**
 * Manages distance-, floor-, and doorway-gated visibility for walkable interiors
 * plus reverse exterior occlusion when the player is deep inside windowless Club Eclipse.
 *
 * Keeps all physics colliders (`SpatialAABBGrid`) 100% active at all times while cutting
 * thousands of occluded interior/exterior draw-calls and shadow-map submissions in VR.
 */
export class PortalCuller {
  private readonly zones: PortalZoneSpec[] = [];
  private cityExteriorRoots: THREE.Object3D[] = [];
  private exteriorHidden = false;
  private forceAllVisible = false;
  private culledCount = 0;

  public registerZone(spec: PortalZoneSpec): void {
    this.zones.push(spec);
  }

  public setCityExteriorRoots(roots: THREE.Object3D[]): void {
    this.cityExteriorRoots = roots;
  }

  /**
   * Temporarily forces all interiors and exterior roots visible for `renderer.compile()`
   * shader warmup and `GeometryAuditor` full-world checks, preventing first-visit stutter.
   */
  public setForceAllVisible(force: boolean): void {
    if (this.forceAllVisible === force) return;
    this.forceAllVisible = force;
    if (force) {
      if (this.exteriorHidden) {
        for (let i = 0; i < this.cityExteriorRoots.length; i++) {
          this.cityExteriorRoots[i].visible = true;
        }
        this.exteriorHidden = false;
      }
      for (let i = 0; i < this.zones.length; i++) {
        const z = this.zones[i];
        z.group.visible = true;
        if (z.culledBackdrop) z.culledBackdrop.visible = false;
      }
      this.culledCount = 0;
    }
  }

  public update(
    playerPos: THREE.Vector3,
    occludeCityExterior: boolean,
    clubInteriorId = 'club-interior'
  ): void {
    if (this.forceAllVisible) return;

    if (this.exteriorHidden !== occludeCityExterior) {
      this.exteriorHidden = occludeCityExterior;
      const showExt = !occludeCityExterior;
      for (let i = 0; i < this.cityExteriorRoots.length; i++) {
        this.cityExteriorRoots[i].visible = showExt;
      }
    }

    let culled = occludeCityExterior && this.cityExteriorRoots.length > 0 ? 1 : 0;

    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      const show =
        occludeCityExterior ? z.id === clubInteriorId : z.shouldShow(playerPos);
      if (z.group.visible !== show) {
        z.group.visible = show;
      }
      if (z.culledBackdrop) {
        const showBackdrop = !show;
        if (z.culledBackdrop.visible !== showBackdrop) {
          z.culledBackdrop.visible = showBackdrop;
        }
      }
      if (!show) {
        culled++;
      }
    }

    this.culledCount = culled;
  }

  public isExteriorOccluded(): boolean {
    return this.exteriorHidden && !this.forceAllVisible;
  }

  public getCulledCount(): number {
    return this.culledCount;
  }

  public getTotalCount(): number {
    return this.zones.length + (this.cityExteriorRoots.length > 0 ? 1 : 0);
  }
}
