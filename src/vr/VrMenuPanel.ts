import * as THREE from 'three';
import { OUTFITS, type OutfitId, type WeaponId } from '../player/PlayerLoadout';
import { formatMoney, SHOPS, type ShopId, type ShopItemDef } from '../player/ShopCatalog';
import {
  buildShopItemViews,
  buildWeaponCardViews,
  type EconomySnapshot,
} from '../ui/menuViewModels';
import type { NewsTvSegmentInfo } from '../world/NewsTvController';

export type VrMenuMode = 'none' | 'shop' | 'wardrobe' | 'weapons' | 'tv';

interface CanvasButton {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sublabel?: string;
  badge?: string;
  accent?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface VrMenuCallbacks {
  onSelectOutfit: (outfitId: OutfitId) => void;
  onRotateAvatar: (deltaYaw: number) => void;
  onSelectOrBuyWeapon: (weaponId: WeaponId) => EconomySnapshot | null;
  onBuyWeaponAmmo: (weaponId: WeaponId) => EconomySnapshot | null;
  onBuyShopItem: (shopId: ShopId, item: ShopItemDef) => EconomySnapshot | null;
  onTvPrev: () => NewsTvSegmentInfo | null;
  onTvNext: () => NewsTvSegmentInfo | null;
  onClose: () => void;
}

const CANVAS_W = 1024;
const CANVAS_H = 704;
const PANEL_W = 1.38;
const PANEL_H = (PANEL_W * CANVAS_H) / CANVAS_W;

/**
 * Interactive 3D floating WebXR menu panel operated with the right VR controller's laser pointer.
 * Replaces invisible HTML overlays (`SafeSpaceUi`) for Shops, Wardrobe, Weapons Cabinet & PCN 86 TV in VR.
 */
export class VrMenuPanel {
  public readonly root = new THREE.Group();

  private readonly callbacks: VrMenuCallbacks;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly screenMesh: THREE.Mesh;
  private readonly hitDot: THREE.Mesh;

  private readonly raycaster = new THREE.Raycaster();
  private readonly hitList: THREE.Intersection[] = [];
  private readonly forwardTmp = new THREE.Vector3();

  private mode: VrMenuMode = 'none';
  private activeShopId: ShopId | null = null;
  private activeOutfitId: OutfitId | 'custom' = 'ocean-classic';
  private snapshot: EconomySnapshot | null = null;
  private tvSegment: NewsTvSegmentInfo | null = null;

  private buttons: CanvasButton[] = [];
  private hoveredIndex = -1;
  private needsRedraw = false;

  constructor(scene: THREE.Scene, callbacks: VrMenuCallbacks) {
    this.callbacks = callbacks;
    this.root.name = 'vr-menu-panel';
    this.root.visible = false;

    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D-Kontext für VR-Menü-Panel konnte nicht erstellt werden.');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.anisotropy = 4;

    // Backing chassis (dark retro slate, low emissive)
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0e0c1b,
      roughness: 0.65,
      metalness: 0.25,
    });
    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(PANEL_W + 0.05, PANEL_H + 0.05, 0.025),
      frameMat
    );
    frameMesh.position.z = -0.016;
    this.root.add(frameMesh);

    // Interactive screen plane
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
    });
    this.screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), screenMat);
    this.root.add(this.screenMesh);

    // Laser pointer cursor dot on the panel surface
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x2cf6ff });
    this.hitDot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), dotMat);
    this.hitDot.visible = false;
    this.root.add(this.hitDot);

    scene.add(this.root);
  }

  public isOpen(): boolean {
    return this.mode !== 'none';
  }

  public getMode(): VrMenuMode {
    return this.mode;
  }

  public openShop(
    shopId: ShopId,
    snapshot: EconomySnapshot,
    headPos: THREE.Vector3,
    headYaw: number
  ): void {
    this.mode = 'shop';
    this.activeShopId = shopId;
    this.snapshot = snapshot;
    this.placeInFrontOfHead(headPos, headYaw);
    this.rebuildButtons();
    this.root.visible = true;
  }

  public openWardrobe(
    currentOutfit: OutfitId | 'custom',
    headPos: THREE.Vector3,
    headYaw: number
  ): void {
    this.mode = 'wardrobe';
    this.activeOutfitId = currentOutfit;
    this.placeInFrontOfHead(headPos, headYaw);
    this.rebuildButtons();
    this.root.visible = true;
  }

  public openWeapons(
    snapshot: EconomySnapshot,
    headPos: THREE.Vector3,
    headYaw: number
  ): void {
    this.mode = 'weapons';
    this.snapshot = snapshot;
    this.placeInFrontOfHead(headPos, headYaw);
    this.rebuildButtons();
    this.root.visible = true;
  }

  public openTv(
    segment: NewsTvSegmentInfo,
    headPos: THREE.Vector3,
    headYaw: number
  ): void {
    this.mode = 'tv';
    this.tvSegment = segment;
    this.placeInFrontOfHead(headPos, headYaw);
    this.rebuildButtons();
    this.root.visible = true;
  }

  public updateTvSegment(segment: NewsTvSegmentInfo): void {
    if (this.mode !== 'tv') return;
    if (this.tvSegment && this.tvSegment.index === segment.index) return;
    this.tvSegment = segment;
    this.needsRedraw = true;
  }

  public close(): void {
    this.mode = 'none';
    this.activeShopId = null;
    this.hoveredIndex = -1;
    this.buttons = [];
    this.hitDot.visible = false;
    this.root.visible = false;
  }

  /**
   * Intersects the right VR controller ray with the floating 3D menu.
   * Returns `true` if the ray currently hits the panel, and triggers click when `selectPressed` is true.
   */
  public updatePointer(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    selectPressed: boolean
  ): boolean {
    if (!this.isOpen()) return false;

    this.raycaster.set(rayOrigin, rayDir);
    this.raycaster.near = 0.05;
    this.raycaster.far = 4.5;
    this.hitList.length = 0;
    this.raycaster.intersectObject(this.screenMesh, false, this.hitList);

    let nextHover = -1;
    let isHit = false;

    if (this.hitList.length > 0 && this.hitList[0].uv) {
      isHit = true;
      const hit = this.hitList[0];
      const uv = hit.uv!;
      const px = uv.x * CANVAS_W;
      const py = (1 - uv.y) * CANVAS_H;

      // Position laser dot in panel-local space
      this.hitDot.position.set(
        (uv.x - 0.5) * PANEL_W,
        (uv.y - 0.5) * PANEL_H,
        0.008
      );
      this.hitDot.visible = true;

      for (let i = 0; i < this.buttons.length; i++) {
        const b = this.buttons[i];
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          nextHover = i;
          break;
        }
      }
    } else {
      this.hitDot.visible = false;
    }

    if (nextHover !== this.hoveredIndex) {
      this.hoveredIndex = nextHover;
      this.needsRedraw = true;
    }

    if (selectPressed && nextHover >= 0) {
      const btn = this.buttons[nextHover];
      if (btn && !btn.disabled) {
        btn.onClick();
      }
    }

    if (this.needsRedraw) {
      this.renderCanvas();
      this.needsRedraw = false;
    }

    return isHit;
  }

  private placeInFrontOfHead(headPos: THREE.Vector3, headYaw: number): void {
    const dist = 1.48;
    this.forwardTmp.set(-Math.sin(headYaw), 0, -Math.cos(headYaw));
    this.root.position.set(
      headPos.x + this.forwardTmp.x * dist,
      headPos.y - 0.06,
      headPos.z + this.forwardTmp.z * dist
    );
    this.root.rotation.set(0, headYaw, 0);
  }

  private rebuildButtons(): void {
    this.buttons = [];
    this.hoveredIndex = -1;

    // Close button (top-right, always present)
    this.buttons.push({
      x: CANVAS_W - 216,
      y: 26,
      w: 186,
      h: 54,
      label: '✕ SCHLIESSEN',
      accent: '#ff3e9d',
      onClick: () => this.callbacks.onClose(),
    });

    if (this.mode === 'shop' && this.activeShopId && this.snapshot) {
      const cols = 2;
      const padX = 30;
      const gapX = 20;
      const gapY = 18;
      const cardW = (CANVAS_W - padX * 2 - gapX) / cols;
      const cardH = 148;
      const startY = 128;

      buildShopItemViews(this.activeShopId, this.snapshot).forEach((view, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        this.buttons.push({
          x: padX + col * (cardW + gapX),
          y: startY + row * (cardH + gapY),
          w: cardW,
          h: cardH,
          label: view.displayName,
          sublabel: view.subtitle,
          badge: view.badgeText,
          accent: view.canAfford ? '#2cf6ff' : '#64748b',
          disabled: view.disabled,
          onClick: () => {
            if (!this.activeShopId) return;
            const next = this.callbacks.onBuyShopItem(this.activeShopId, view.item);
            if (next) {
              this.snapshot = next;
              if (this.isOpen()) this.rebuildButtons();
            }
          },
        });
      });
    } else if (this.mode === 'wardrobe') {
      const cols = 3;
      const padX = 30;
      const gapX = 16;
      const gapY = 16;
      const cardW = (CANVAS_W - padX * 2 - gapX * (cols - 1)) / cols;
      const cardH = 132;
      const startY = 126;

      OUTFITS.forEach((outfit, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        this.buttons.push({
          x: padX + col * (cardW + gapX),
          y: startY + row * (cardH + gapY),
          w: cardW,
          h: cardH,
          label: outfit.name,
          sublabel: outfit.subtitle,
          badge: this.activeOutfitId === outfit.id ? 'AKTIV' : 'ANPROBIEREN',
          accent: outfit.swatchPrimary,
          active: this.activeOutfitId === outfit.id,
          onClick: () => {
            this.activeOutfitId = outfit.id;
            this.callbacks.onSelectOutfit(outfit.id);
            this.rebuildButtons();
          },
        });
      });

      // Avatar rotation controls at bottom
      const rotY = CANVAS_H - 94;
      this.buttons.push({
        x: 30,
        y: rotY,
        w: 260,
        h: 62,
        label: '◀ AVATAR DREHEN',
        accent: '#2cf6ff',
        onClick: () => this.callbacks.onRotateAvatar(-0.6),
      });
      this.buttons.push({
        x: 310,
        y: rotY,
        w: 260,
        h: 62,
        label: 'AVATAR DREHEN ▶',
        accent: '#2cf6ff',
        onClick: () => this.callbacks.onRotateAvatar(0.6),
      });
    } else if (this.mode === 'weapons' && this.snapshot) {
      const cols = 2;
      const padX = 30;
      const gapX = 20;
      const gapY = 16;
      const cardW = (CANVAS_W - padX * 2 - gapX) / cols;
      const cardH = 152;
      const startY = 126;

      buildWeaponCardViews(this.snapshot).forEach((view, idx) => {
        const wDef = view.weapon;
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = padX + col * (cardW + gapX);
        const y = startY + row * (cardH + gapY);

        const mainW = view.canBuyAmmo ? cardW - 148 : cardW;

        this.buttons.push({
          x,
          y,
          w: mainW,
          h: cardH,
          label: wDef.name,
          sublabel: view.vrSublabel,
          badge: view.vrBadgeText,
          accent: view.isActive
            ? '#4ade80'
            : view.isOwned
              ? '#2cf6ff'
              : view.canAfford
                ? '#ff3e9d'
                : '#64748b',
          active: view.isActive,
          disabled: view.mainActionDisabled,
          onClick: () => {
            const next = this.callbacks.onSelectOrBuyWeapon(wDef.id);
            if (next) {
              this.snapshot = next;
              this.rebuildButtons();
            }
          },
        });

        if (view.canBuyAmmo) {
          this.buttons.push({
            x: x + mainW + 10,
            y,
            w: 138,
            h: cardH,
            label: `+${wDef.ammoPackSize}`,
            sublabel: 'Munition',
            badge: view.ammoPriceFormatted,
            accent: view.canAffordAmmo ? '#fde047' : '#64748b',
            disabled: !view.canAffordAmmo,
            onClick: () => {
              const next = this.callbacks.onBuyWeaponAmmo(wDef.id);
              if (next) {
                this.snapshot = next;
                this.rebuildButtons();
              }
            },
          });
        }
      });
    } else if (this.mode === 'tv') {
      const btnY = CANVAS_H - 130;
      this.buttons.push({
        x: 60,
        y: btnY,
        w: 420,
        h: 82,
        label: '◀ VORHERIGER BEITRAG',
        accent: '#2cf6ff',
        onClick: () => {
          const seg = this.callbacks.onTvPrev();
          if (seg) {
            this.tvSegment = seg;
            this.needsRedraw = true;
          }
        },
      });
      this.buttons.push({
        x: CANVAS_W - 480,
        y: btnY,
        w: 420,
        h: 82,
        label: 'NÄCHSTER BEITRAG ▶',
        accent: '#2cf6ff',
        onClick: () => {
          const seg = this.callbacks.onTvNext();
          if (seg) {
            this.tvSegment = seg;
            this.needsRedraw = true;
          }
        },
      });
    }

    this.needsRedraw = true;
    this.renderCanvas();
  }

  private renderCanvas(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    bg.addColorStop(0, 'rgba(18, 12, 36, 0.96)');
    bg.addColorStop(1, 'rgba(10, 8, 22, 0.96)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Outer neon border
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, CANVAS_W - 6, CANVAS_H - 6);

    // Header bar
    let title = 'MENÜ';
    let subtitle = 'Laser auf Option richten & Trigger drücken · [B] Schließen';
    if (this.mode === 'shop' && this.activeShopId) {
      const shop = SHOPS[this.activeShopId];
      title = shop.title;
      subtitle = `${shop.subtitle} · Bargeld: ${formatMoney(this.snapshot?.money ?? 0)} · ♥ ${Math.round(this.snapshot?.health ?? 100)}`;
    } else if (this.mode === 'wardrobe') {
      title = 'KLEIDERSCHRANK · ZIMMER 301';
      subtitle = 'Wähle ein Outfit — dein Avatar wird live im Spiegel aktualisiert';
    } else if (this.mode === 'weapons') {
      title = 'WAFFENSCHRANK · ZIMMER 301';
      subtitle = `Bargeld: ${formatMoney(this.snapshot?.money ?? 0)} · Kaufen, Ausrüsten & Munition nachfüllen`;
    } else if (this.mode === 'tv') {
      title = 'PCN 86 — ABENDNACHRICHTEN';
      subtitle = 'Live vom Ocean Drive · Fernbedienung';
    }

    ctx.fillStyle = '#2cf6ff';
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, 30, 56);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 30, 92);

    // Header divider
    ctx.strokeStyle = 'rgba(44, 246, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, 108);
    ctx.lineTo(CANVAS_W - 30, 108);
    ctx.stroke();

    // TV mode center info card
    if (this.mode === 'tv' && this.tvSegment) {
      ctx.fillStyle = 'rgba(255, 62, 157, 0.14)';
      ctx.fillRect(60, 170, CANVAS_W - 120, 320);
      ctx.strokeStyle = '#ff3e9d';
      ctx.lineWidth = 3;
      ctx.strokeRect(60, 170, CANVAS_W - 120, 320);

      ctx.fillStyle = '#ff3e9d';
      ctx.font = '900 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`● LIVE  ·  KANAL ${this.tvSegment.index + 1}`, 92, 224);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 36px system-ui, -apple-system, sans-serif';
      ctx.fillText(this.tvSegment.title.slice(0, 42), 92, 290);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(this.tvSegment.subtitle.slice(0, 62), 92, 344);
    }

    // Draw all interactive buttons
    for (let i = 0; i < this.buttons.length; i++) {
      const b = this.buttons[i];
      const hovered = i === this.hoveredIndex && !b.disabled;

      ctx.fillStyle = hovered
        ? 'rgba(44, 246, 255, 0.24)'
        : b.active
          ? 'rgba(74, 222, 128, 0.16)'
          : b.disabled
            ? 'rgba(30, 41, 59, 0.45)'
            : 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(b.x, b.y, b.w, b.h);

      ctx.strokeStyle = hovered ? '#2cf6ff' : (b.accent ?? 'rgba(255, 255, 255, 0.24)');
      ctx.lineWidth = hovered ? 4 : 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      if (b.sublabel) {
        ctx.fillStyle = b.disabled ? '#94a3b8' : '#ffffff';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(b.label.slice(0, 26), b.x + 16, b.y + 42);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(b.sublabel.slice(0, 42), b.x + 16, b.y + 76);

        if (b.badge) {
          ctx.fillStyle = b.disabled ? '#94a3b8' : (b.accent ?? '#2cf6ff');
          ctx.font = '900 22px system-ui, -apple-system, sans-serif';
          ctx.fillText(b.badge, b.x + 16, b.y + b.h - 20);
        }
      } else {
        ctx.fillStyle = hovered ? '#ffffff' : (b.accent ?? '#ffffff');
        ctx.font = '800 22px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.label, b.x + b.w * 0.5, b.y + b.h * 0.5 + 8);
        ctx.textAlign = 'left';
      }
    }

    this.texture.needsUpdate = true;
  }
}
