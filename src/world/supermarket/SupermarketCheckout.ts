import * as THREE from 'three';
import type {
  GrabbableProp,
  SupermarketCheckoutHandle,
  SupermarketProductRecord,
} from '../../types';
import {
  createCanvas,
  createNeonMaterial,
  getCachedTexture,
  getSolidMaterial,
  makeCanvasTexture,
} from '../kit/MaterialLibrary';
import type { SupermarketLayoutBounds } from './SupermarketFurnishings';

export interface SupermarketCheckoutBuildOptions {
  readonly parent: THREE.Group;
  readonly grabbables?: GrabbableProp[];
  readonly bounds: SupermarketLayoutBounds;
}

interface ProductSpec {
  readonly id: string;
  readonly label: string;
  readonly shortName: string;
  readonly price: number;
  readonly healAmount: number;
  readonly kind: 'drink' | 'food';
  readonly shape: 'can' | 'bag' | 'pack' | 'donut' | 'cup';
  readonly primaryCss: string;
  readonly accentCss: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function createProductLabelTexture(
  cacheKey: string,
  title: string,
  price: number,
  bgCss: string,
  accentCss: string
): THREE.CanvasTexture {
  return getCachedTexture(cacheKey, () => {
    const [canvas, ctx] = createCanvas(128, 64);
    ctx.fillStyle = bgCss;
    ctx.fillRect(0, 0, 128, 64);

    // Bold 80s diagonal accent stripe
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, 44, 128, 20);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 64, 24);

    // Barcode graphic on back/bottom strip
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 47, 56, 14);
    ctx.fillStyle = '#111827';
    for (let i = 0; i < 12; i++) {
      const bw = i % 3 === 0 ? 3 : 1.5;
      ctx.fillRect(13 + i * 4.2, 48, bw, 12);
    }

    // Price badge
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`$${price}`, 98, 59);

    return makeCanvasTexture(canvas, 1, 1);
  });
}

function getProductHalfHeight(shape: ProductSpec['shape']): number {
  if (shape === 'can') return 0.063;
  if (shape === 'cup') return 0.075;
  if (shape === 'donut') return 0.02;
  if (shape === 'pack') return 0.015;
  return 0.095; // snack bag
}

function buildProductMesh(spec: ProductSpec): THREE.Object3D {
  const tex = createProductLabelTexture(
    `sm247-prod-${spec.id}`,
    spec.shortName,
    spec.price,
    spec.primaryCss,
    spec.accentCss
  );
  const labelMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.36,
    metalness: spec.shape === 'can' ? 0.32 : 0.04,
  });
  const chromeMat = getSolidMaterial(0xd1d5db, 0.28, 0.8);

  // All product meshes are strictly bottom-grounded (local y = 0 is the resting base)
  // so VrGrabSystem surface landing places them flush on counters, shelves & floors!
  if (spec.shape === 'can') {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.125, 10), labelMat);
    body.position.y = 0.0625;
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.01, 10), chromeMat);
    topCap.position.y = 0.1285;
    g.add(body, topCap);
    return g;
  }

  if (spec.shape === 'cup') {
    const g = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.034, 0.15, 10), labelMat);
    cup.position.y = 0.075;
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), chromeMat);
    lid.position.y = 0.147;
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6),
      getSolidMaterial(0xf43f5e, 0.4, 0.05)
    );
    straw.position.set(0.008, 0.2, 0);
    straw.rotation.z = -0.18;
    g.add(cup, lid, straw);
    return g;
  }

  if (spec.shape === 'donut') {
    const g = new THREE.Group();
    const dough = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.02, 7, 12),
      getSolidMaterial(0xd99b52, 0.78)
    );
    dough.rotation.x = Math.PI * 0.5;
    dough.position.y = 0.02;
    const glaze = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.016, 6, 12),
      getSolidMaterial(0xf472b6, 0.32)
    );
    glaze.rotation.x = Math.PI * 0.5;
    glaze.position.y = 0.028;
    g.add(dough, glaze);
    return g;
  }

  if (spec.shape === 'pack') {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.055), labelMat);
    box.position.y = 0.015;
    g.add(box);
    return g;
  }

  // Snack bag
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.19, 0.055), labelMat);
  bag.position.y = 0.095;
  g.add(bag);
  return g;
}

/**
 * Interactive 24/7 Kiosk Self-Checkout subsystem:
 * - 7 grabbable 3D drinks & snacks stocked on the front aisle shelf & counter
 * - Reactive barcode scanner laser (flashes emerald-green on scan)
 * - Live customer-facing POS CRT screen showing last item, total due, and payment status
 * - Glowing cash-handover tray on the counter when payment is due
 */
export function buildSupermarketCheckoutInteractive(
  opts: SupermarketCheckoutBuildOptions
): SupermarketCheckoutHandle {
  const { parent, grabbables, bounds } = opts;
  const { interiorMinX, frontX, z0, z1, zMid, floorY } = bounds;

  const chkX = frontX - 3.6;
  const chkZ = z0 + 2.25;
  const chkTopY = floorY + 1.06;

  const scannerWorldPos = new THREE.Vector3(chkX - 0.05, chkTopY + 0.09, chkZ + 0.06);
  const handoverWorldPos = new THREE.Vector3(chkX + 0.24, chkTopY + 0.16, chkZ + 0.2);

  // 1. Reactive Barcode Scanner Laser Glow + Cash Handover Pad
  const scannerLaserMat = createNeonMaterial(0xff1e3c, 1.65, undefined, true);
  const scannerLaserMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.028), scannerLaserMat);
  scannerLaserMesh.position.set(chkX - 0.05, chkTopY + 0.032, chkZ + 0.06);
  parent.add(scannerLaserMesh);

  const handoverPadMat = new THREE.MeshStandardMaterial({
    color: 0x14532d,
    emissive: 0x22c55e,
    emissiveIntensity: 0.08,
    roughness: 0.42,
    metalness: 0.12,
  });
  const handoverPad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.014, 0.2), handoverPadMat);
  handoverPad.position.set(chkX + 0.24, chkTopY + 0.012, chkZ + 0.24);
  parent.add(handoverPad);

  // 2. Live Customer-Facing POS Register CRT Screen (facing +Z toward customer)
  const [crtCanvas, crtCtx] = createCanvas(256, 160);
  const crtTexture = makeCanvasTexture(crtCanvas, 1, 1);
  const crtMat = new THREE.MeshStandardMaterial({
    map: crtTexture,
    emissive: 0xffffff,
    emissiveMap: crtTexture,
    emissiveIntensity: 0.72,
    roughness: 0.28,
  });
  const crtMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), crtMat);
  crtMesh.position.set(chkX + 0.36, chkTopY + 0.28, chkZ + 0.02);
  parent.add(crtMesh);

  // 3. Stock 7 Grabbable 24/7 Products on reachable shelves & counter
  const gondolaCenterX = interiorMinX + 6.2;
  const gondolaNorthZ = zMid - 2.5 - 0.52;
  const shelfMidY = floorY + 1.24;
  const barX = interiorMinX + 6.4;
  const barZ = z1 - 0.94;
  const barTopY = floorY + 1.02;

  const productSpecs: ProductSpec[] = [
    {
      id: 'sm247-ecola-1',
      label: 'eCola-Dose ($3)',
      shortName: 'eCOLA',
      price: 3,
      healAmount: 14,
      kind: 'drink',
      shape: 'can',
      primaryCss: '#dc2626',
      accentCss: '#f8fafc',
      x: gondolaCenterX + 1.65,
      y: shelfMidY,
      z: gondolaNorthZ,
    },
    {
      id: 'sm247-sprunk-1',
      label: 'Sprunk-Dose ($3)',
      shortName: 'SPRUNK',
      price: 3,
      healAmount: 14,
      kind: 'drink',
      shape: 'can',
      primaryCss: '#16a34a',
      accentCss: '#bef264',
      x: gondolaCenterX + 1.18,
      y: shelfMidY,
      z: gondolaNorthZ,
    },
    {
      id: 'sm247-energy-1',
      label: "Energy '86 ($5)",
      shortName: 'NEON 86',
      price: 5,
      healAmount: 22,
      kind: 'drink',
      shape: 'can',
      primaryCss: '#0891b2',
      accentCss: '#ec4899',
      x: gondolaCenterX + 2.84,
      y: floorY + 1.08,
      z: zMid - 2.5 - 0.24,
    },
    {
      id: 'sm247-chips-1',
      label: 'Chili-Chips ($4)',
      shortName: 'CHIPS',
      price: 4,
      healAmount: 18,
      kind: 'food',
      shape: 'bag',
      primaryCss: '#ea580c',
      accentCss: '#facc15',
      x: gondolaCenterX + 0.55,
      y: shelfMidY,
      z: gondolaNorthZ,
    },
    {
      id: 'sm247-pretzel-1',
      label: 'Salz-Brezel ($3)',
      shortName: 'BREZEL',
      price: 3,
      healAmount: 15,
      kind: 'food',
      shape: 'bag',
      primaryCss: '#2563eb',
      accentCss: '#fde047',
      x: gondolaCenterX - 0.05,
      y: shelfMidY,
      z: gondolaNorthZ,
    },
    {
      id: 'sm247-gum-1',
      label: 'Kaugummi-Pack ($2)',
      shortName: 'GUM 86',
      price: 2,
      healAmount: 8,
      kind: 'food',
      shape: 'pack',
      primaryCss: '#ec4899',
      accentCss: '#38bdf8',
      x: chkX - 0.85,
      y: chkTopY,
      z: chkZ + 0.14,
    },
    {
      id: 'sm247-slushie-1',
      label: '24/7 Slushie ($4)',
      shortName: 'SLUSH',
      price: 4,
      healAmount: 20,
      kind: 'drink',
      shape: 'cup',
      primaryCss: '#0ea5e9',
      accentCss: '#ef4444',
      x: chkX + 1.12,
      y: chkTopY,
      z: chkZ + 0.22,
    },
    {
      id: 'sm247-donut-1',
      label: 'Neon-Donut ($3)',
      shortName: 'DONUT',
      price: 3,
      healAmount: 16,
      kind: 'food',
      shape: 'donut',
      primaryCss: '#f472b6',
      accentCss: '#fef08a',
      x: barX + 0.15,
      y: barTopY,
      z: barZ - 0.34,
    },
  ];

  const products: SupermarketProductRecord[] = [];
  const productById = new Map<string, SupermarketProductRecord>();

  if (grabbables) {
    for (const spec of productSpecs) {
      const mesh = buildProductMesh(spec);
      mesh.position.set(spec.x, spec.y, spec.z);
      parent.add(mesh);

      const respawnPos = new THREE.Vector3(spec.x, spec.y, spec.z);
      const prop: GrabbableProp = {
        id: spec.id,
        label: spec.label,
        mesh,
        grabRadius: 0.17,
        centerOffsetY: getProductHalfHeight(spec.shape),
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        bounciness: 0.26,
        held: false,
        sleeping: true,
      };
      grabbables.push(prop);

      const rec: SupermarketProductRecord = {
        prop,
        price: spec.price,
        healAmount: spec.healAmount,
        kind: spec.kind,
        respawnPos,
        scanned: false,
        paid: false,
      };
      products.push(rec);
      productById.set(spec.id, rec);
    }
  }

  // Register state
  let totalDue = 0;
  let scannedCount = 0;
  let lastLine = 'BEREIT ZUM SCANNEN';
  let statusLine = 'ARTIKEL ÜBER SCANNER ZIEHEN';
  let statusColor = '#38bdf8';
  let scannerFlashTimer = 0;
  let scannerFlashColor = 0x22c55e;
  let paidBannerTimer = 0;

  function redrawCrt(): void {
    crtCtx.fillStyle = '#07141d';
    crtCtx.fillRect(0, 0, 256, 160);

    // Header bar
    crtCtx.fillStyle = '#15803d';
    crtCtx.fillRect(0, 0, 256, 28);
    crtCtx.fillStyle = '#ffffff';
    crtCtx.font = 'bold 16px monospace';
    crtCtx.textAlign = 'left';
    crtCtx.fillText('24/7 EXPRESS KASSE', 10, 20);

    // Last scanned item line
    crtCtx.fillStyle = '#e2e8f0';
    crtCtx.font = 'bold 15px monospace';
    crtCtx.fillText(lastLine, 10, 58);

    // Divider
    crtCtx.fillStyle = '#1e3a5f';
    crtCtx.fillRect(10, 72, 236, 2);

    // Total due
    crtCtx.fillStyle = totalDue > 0 ? '#facc15' : '#4ade80';
    crtCtx.font = 'bold 28px monospace';
    crtCtx.fillText(`SUMME: $${totalDue}`, 10, 110);

    // Action prompt
    crtCtx.fillStyle = statusColor;
    crtCtx.font = 'bold 13px monospace';
    crtCtx.fillText(statusLine, 10, 144);

    crtTexture.needsUpdate = true;
  }

  redrawCrt();

  return {
    scannerWorldPos,
    handoverWorldPos,
    products,
    isActive: () => parent.visible,
    getTotalDue: () => totalDue,
    getScannedCount: () => scannedCount,
    tryScanProduct(propId: string): SupermarketProductRecord | null {
      const rec = productById.get(propId);
      if (!rec || rec.scanned || rec.paid) return null;

      rec.scanned = true;
      totalDue += rec.price;
      scannedCount += 1;
      paidBannerTimer = 0;
      lastLine = `${rec.prop.label.slice(0, 21)}`;
      statusLine = 'GELDSCHEIN AUS HÜFTE REICHEN';
      statusColor = '#4ade80';
      scannerFlashColor = 0x22c55e;
      scannerFlashTimer = 0.34;
      redrawCrt();
      return rec;
    },
    completePayment(): { paidTotal: number; itemCount: number } {
      const paidTotal = totalDue;
      const itemCount = scannedCount;
      for (let i = 0; i < products.length; i++) {
        const rec = products[i];
        if (rec.scanned && !rec.paid) {
          rec.paid = true;
          // Unlock VR mouth consumption for paid items!
          rec.prop.consumable = {
            kind: rec.kind,
            healAmount: rec.healAmount,
            venueLabel: '24/7 Kiosk',
            respawnPos: rec.respawnPos.clone(),
            respawnDelaySec: 8,
          };
        }
      }
      totalDue = 0;
      scannedCount = 0;
      lastLine = `BEZAHLT: $${paidTotal} (${itemCount} ART.)`;
      statusLine = 'DANKE! GUTEN APPETIT ✓';
      statusColor = '#4ade80';
      paidBannerTimer = 5.5;
      scannerFlashColor = 0x22c55e;
      scannerFlashTimer = 0.55;
      redrawCrt();
      return { paidTotal, itemCount };
    },
    triggerScannerFlash(colorHex: number): void {
      scannerFlashColor = colorHex;
      scannerFlashTimer = 0.35;
    },
    update(elapsed: number, dt: number): void {
      if (!parent.visible) return;
      const clampedDt = Math.min(dt, 0.05);

      // Scanner laser flash animation
      if (scannerFlashTimer > 0) {
        scannerFlashTimer = Math.max(0, scannerFlashTimer - clampedDt);
        scannerLaserMat.color.setHex(scannerFlashColor);
        scannerLaserMat.emissive.setHex(scannerFlashColor);
        scannerLaserMat.emissiveIntensity = 2.2;
      } else {
        scannerLaserMat.color.setHex(0xff1e3c);
        scannerLaserMat.emissive.setHex(0xff1e3c);
        scannerLaserMat.emissiveIntensity = 1.45 + Math.sin(elapsed * 7.5) * 0.22;
      }

      // Pulse the cash handover tray softly when payment is due
      if (totalDue > 0) {
        handoverPadMat.emissiveIntensity = 0.38 + Math.sin(elapsed * 5.2) * 0.24;
      } else {
        handoverPadMat.emissiveIntensity = 0.06;
      }

      // Reset CRT back to ready state a few seconds after payment
      if (paidBannerTimer > 0) {
        paidBannerTimer -= clampedDt;
        if (paidBannerTimer <= 0 && totalDue === 0) {
          lastLine = 'BEREIT ZUM SCANNEN';
          statusLine = 'ARTIKEL ÜBER SCANNER ZIEHEN';
          statusColor = '#38bdf8';
          redrawCrt();
        }
      }

      // If a paid consumable was eaten and respawned by VrConsumablesSystem, reset its scan state
      for (let i = 0; i < products.length; i++) {
        const rec = products[i];
        if (rec.paid && !rec.prop.held && rec.prop.mesh.visible) {
          const dSq = rec.prop.mesh.position.distanceToSquared(rec.respawnPos);
          if (dSq < 0.002 && rec.prop.sleeping && !rec.prop.consumable) {
            rec.paid = false;
            rec.scanned = false;
          }
        }
        // Respawn stray products carried/thrown > 20 m away from checkout
        if (!rec.prop.held && rec.prop.mesh.visible) {
          const awaySq = rec.prop.mesh.position.distanceToSquared(scannerWorldPos);
          if (awaySq > 20 * 20) {
            rec.prop.mesh.position.copy(rec.respawnPos);
            rec.prop.mesh.rotation.set(0, 0, 0);
            rec.prop.velocity.set(0, 0, 0);
            rec.prop.sleeping = true;
            if (!rec.paid && rec.scanned) {
              totalDue = Math.max(0, totalDue - rec.price);
              scannedCount = Math.max(0, scannedCount - 1);
              redrawCrt();
            }
            rec.scanned = false;
            rec.paid = false;
            rec.prop.consumable = undefined;
          }
        }
      }
    },
  };
}
