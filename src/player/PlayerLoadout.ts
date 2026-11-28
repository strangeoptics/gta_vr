import * as THREE from 'three';

export type OutfitId =
  | 'skidrow-drifter'
  | 'skidrow-drifter-f'
  | 'ocean-classic'
  | 'miami-pastel'
  | 'sunset-street'
  | 'midnight-syndicate'
  | 'palm-surfer'
  | 'golden-boss'
  | 'miami-glam'
  | 'vice-diva';

export type BodyType = 'male' | 'female';
export type OutfitStyle = 'blazer' | 'shirt';
export type FabricPattern = 'solid' | 'stripes' | 'tropical' | 'dirty';
export type HairStyle =
  | 'messy'
  | 'swept80s'
  | 'mullet'
  | 'slickback'
  | 'short'
  | 'longWaves'
  | 'ponytail'
  | 'bob80s';
export type GlassesStyle = 'wayfarer' | 'aviator' | 'none';
export type BeardStyle = 'none' | 'stubble' | 'mustache' | 'full';

export interface CharacterAppearance {
  presetId: OutfitId | 'custom';
  bodyType: BodyType;
  outfitStyle: OutfitStyle;
  fabricPattern: FabricPattern;
  shirtHex: number;
  innerTeeHex: number;
  pantsHex: number;
  shoeHex: number;
  skinHex: number;
  hairHex: number;
  hairStyle: HairStyle;
  glassesStyle: GlassesStyle;
  beardStyle: BeardStyle;
  hasCap: boolean;
  capHex: number;
  hasWatch: boolean;
}

export interface ColorSwatchOption {
  label: string;
  hex: number;
}

export const SHIRT_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Miami Weiß', hex: 0xf4eee8 },
  { label: 'Flamingo Pink', hex: 0xf47ca4 },
  { label: 'Koralle', hex: 0xff6f4c },
  { label: 'Ozean Türkis', hex: 0x28b8b0 },
  { label: 'Creme Gold', hex: 0xe6d5b2 },
  { label: 'Mitternacht', hex: 0x1a1a24 },
  { label: 'Pastell Mint', hex: 0x7ae5c4 },
  { label: 'Lavendel \'86', hex: 0x9c82e8 },
];

export const TEE_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Neon Cyan', hex: 0x2de0e8 },
  { label: 'Reinweiß', hex: 0xfaf7f2 },
  { label: 'Sonnengelb', hex: 0xffd166 },
  { label: 'Neon Magenta', hex: 0xff2e93 },
  { label: 'Gold', hex: 0xd99b26 },
  { label: 'Tiefschwarz', hex: 0x181820 },
  { label: 'Korallenrot', hex: 0xff5a6e },
];

export const PANTS_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Nachtblau', hex: 0x2b2738 },
  { label: 'Leinen Weiß', hex: 0xf2eee8 },
  { label: 'Vintage Jeans', hex: 0x2f5380 },
  { label: 'Sand Beige', hex: 0xd8c39e },
  { label: 'Espresso', hex: 0x3b2c26 },
  { label: 'Anthrazit', hex: 0x16161e },
];

export const SHOE_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Retro Weiß', hex: 0xf0ece6 },
  { label: 'Schwarz', hex: 0x181820 },
  { label: 'Braun Leder', hex: 0x3c261c },
  { label: 'Pastell Cyan', hex: 0x4adce4 },
  { label: 'Koralle', hex: 0xf26457 },
];

export const HAIR_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Dunkelbraun', hex: 0x2a1b14 },
  { label: 'Tiefschwarz', hex: 0x171416 },
  { label: 'Kastanie', hex: 0x5c3622 },
  { label: 'Sonnenblond', hex: 0xc89e52 },
  { label: 'Silbergrau', hex: 0x989ca6 },
];

export const SKIN_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Hell', hex: 0xeac2a6 },
  { label: 'Sonnengebräunt', hex: 0xdca583 },
  { label: 'Oliv', hex: 0xc88d64 },
  { label: 'Bronze', hex: 0x9c6544 },
  { label: 'Tiefbraun', hex: 0x6b412b },
];

export interface OutfitDef {
  id: OutfitId;
  name: string;
  subtitle: string;
  bodyType: BodyType;
  outfitStyle: OutfitStyle;
  fabricPattern: FabricPattern;
  shirtHex: number;
  innerTeeHex?: number;
  pantsHex: number;
  skinHex: number;
  hairHex: number;
  hairStyle: HairStyle;
  shoeHex: number;
  capHex?: number;
  glassesStyle: GlassesStyle;
  beardStyle: BeardStyle;
  hasWatch: boolean;
  swatchPrimary: string;
  swatchSecondary: string;
}

export const OUTFITS: readonly OutfitDef[] = [
  {
    id: 'skidrow-drifter',
    name: 'Skid Row Streuner',
    subtitle: 'Zerzaust · Verschmutztes Hemd · Abgetragene Hose',
    bodyType: 'male',
    outfitStyle: 'shirt',
    fabricPattern: 'dirty',
    shirtHex: 0x6f685c,
    innerTeeHex: 0x524c44,
    pantsHex: 0x3b3730,
    skinHex: 0xcf9b7b,
    hairHex: 0x261a14,
    hairStyle: 'messy',
    shoeHex: 0x36302a,
    glassesStyle: 'none',
    beardStyle: 'full',
    hasWatch: false,
    swatchPrimary: '#6f685c',
    swatchSecondary: '#3b3730',
  },
  {
    id: 'skidrow-drifter-f',
    name: 'Skid Row Streunerin',
    subtitle: 'Weiblich · Verschmutztes Hemd · Lange Wellen',
    bodyType: 'female',
    outfitStyle: 'shirt',
    fabricPattern: 'dirty',
    shirtHex: 0x76645b,
    innerTeeHex: 0x544842,
    pantsHex: 0x393533,
    skinHex: 0xd49c7a,
    hairHex: 0x221612,
    hairStyle: 'longWaves',
    shoeHex: 0x38312d,
    glassesStyle: 'none',
    beardStyle: 'none',
    hasWatch: false,
    swatchPrimary: '#76645b',
    swatchSecondary: '#393533',
  },
  {
    id: 'ocean-classic',
    name: 'Ocean Drive Classic',
    subtitle: 'Männlich · Weißer Blazer · Türkises Shirt',
    bodyType: 'male',
    outfitStyle: 'blazer',
    fabricPattern: 'solid',
    shirtHex: 0xf4eee8,
    innerTeeHex: 0x2de0e8,
    pantsHex: 0x2b2738,
    skinHex: 0xdca583,
    hairHex: 0x2a1b14,
    hairStyle: 'swept80s',
    shoeHex: 0xf0ece6,
    glassesStyle: 'wayfarer',
    beardStyle: 'stubble',
    hasWatch: true,
    swatchPrimary: '#f4eee8',
    swatchSecondary: '#2de0e8',
  },
  {
    id: 'miami-glam',
    name: 'Ocean Drive Glam',
    subtitle: 'Weiblich · Flamingo-Blazer · 80s Wellen',
    bodyType: 'female',
    outfitStyle: 'blazer',
    fabricPattern: 'solid',
    shirtHex: 0xf47ca4,
    innerTeeHex: 0xfaf7f2,
    pantsHex: 0xf2eee8,
    skinHex: 0xdca583,
    hairHex: 0x5c3622,
    hairStyle: 'longWaves',
    shoeHex: 0xfaf7f2,
    glassesStyle: 'aviator',
    beardStyle: 'none',
    hasWatch: true,
    swatchPrimary: '#f47ca4',
    swatchSecondary: '#faf7f2',
  },
  {
    id: 'vice-diva',
    name: 'Neon Vice \'86',
    subtitle: 'Weiblich · Pastell-Mint · Pferdeschwanz',
    bodyType: 'female',
    outfitStyle: 'shirt',
    fabricPattern: 'tropical',
    shirtHex: 0x7ae5c4,
    innerTeeHex: 0xff2e93,
    pantsHex: 0x2f5380,
    skinHex: 0xc88d64,
    hairHex: 0x171416,
    hairStyle: 'ponytail',
    shoeHex: 0xf0ece6,
    glassesStyle: 'wayfarer',
    beardStyle: 'none',
    hasWatch: true,
    swatchPrimary: '#7ae5c4',
    swatchSecondary: '#ff2e93',
  },
  {
    id: 'miami-pastel',
    name: 'Miami Vice Pastell',
    subtitle: 'Männlich · Flamingo-Blazer · Weiße Hose',
    bodyType: 'male',
    outfitStyle: 'blazer',
    fabricPattern: 'solid',
    shirtHex: 0xf47ca4,
    innerTeeHex: 0xfaf7f2,
    pantsHex: 0xf2eee8,
    skinHex: 0xdca583,
    hairHex: 0x2a1b14,
    hairStyle: 'swept80s',
    shoeHex: 0xfaf7f2,
    glassesStyle: 'wayfarer',
    beardStyle: 'none',
    hasWatch: true,
    swatchPrimary: '#f47ca4',
    swatchSecondary: '#faf7f2',
  },
  {
    id: 'sunset-street',
    name: 'Sunset Streetwear',
    subtitle: 'Männlich · Korallen-Hemd · Vintage-Jeans',
    bodyType: 'male',
    outfitStyle: 'shirt',
    fabricPattern: 'stripes',
    shirtHex: 0xff6f4c,
    innerTeeHex: 0xffd166,
    pantsHex: 0x2f5380,
    skinHex: 0xdca583,
    hairHex: 0x2a1b14,
    hairStyle: 'mullet',
    shoeHex: 0xf2f0eb,
    glassesStyle: 'aviator',
    beardStyle: 'mustache',
    hasWatch: true,
    swatchPrimary: '#ff6f4c',
    swatchSecondary: '#2f5380',
  },
  {
    id: 'midnight-syndicate',
    name: 'Midnight Syndicate',
    subtitle: 'Männlich · Schwarzer Anzug · Neon-Magenta',
    bodyType: 'male',
    outfitStyle: 'blazer',
    fabricPattern: 'stripes',
    shirtHex: 0x1a1a24,
    innerTeeHex: 0xff2e93,
    pantsHex: 0x16161e,
    skinHex: 0xdca583,
    hairHex: 0x1d1410,
    hairStyle: 'slickback',
    shoeHex: 0x14141a,
    glassesStyle: 'wayfarer',
    beardStyle: 'stubble',
    hasWatch: true,
    swatchPrimary: '#1a1a24',
    swatchSecondary: '#ff2e93',
  },
  {
    id: 'palm-surfer',
    name: 'Palm Beach Surfer',
    subtitle: 'Männlich · Türkises Strand-Shirt · Basecap',
    bodyType: 'male',
    outfitStyle: 'shirt',
    fabricPattern: 'tropical',
    shirtHex: 0x28b8b0,
    innerTeeHex: 0xfaf7f2,
    pantsHex: 0xd8c39e,
    skinHex: 0xdca583,
    hairHex: 0x3a2618,
    hairStyle: 'short',
    shoeHex: 0xeae5dc,
    capHex: 0xff4c8b,
    glassesStyle: 'wayfarer',
    beardStyle: 'none',
    hasWatch: false,
    swatchPrimary: '#28b8b0',
    swatchSecondary: '#ff4c8b',
  },
  {
    id: 'golden-boss',
    name: 'Hotel-Pate \'86',
    subtitle: 'Männlich · Creme-Anzug · Vollbart',
    bodyType: 'male',
    outfitStyle: 'blazer',
    fabricPattern: 'solid',
    shirtHex: 0xe6d5b2,
    innerTeeHex: 0xd99b26,
    pantsHex: 0x3b2c26,
    skinHex: 0xdca583,
    hairHex: 0x241914,
    hairStyle: 'slickback',
    shoeHex: 0x2c1e18,
    glassesStyle: 'aviator',
    beardStyle: 'full',
    hasWatch: true,
    swatchPrimary: '#e6d5b2',
    swatchSecondary: '#d99b26',
  },
];

export function appearanceFromOutfit(id: OutfitId): CharacterAppearance {
  const o = getOutfitById(id);
  return {
    presetId: o.id,
    bodyType: o.bodyType,
    outfitStyle: o.outfitStyle,
    fabricPattern: o.fabricPattern,
    shirtHex: o.shirtHex,
    innerTeeHex: o.innerTeeHex ?? 0xfaf7f2,
    pantsHex: o.pantsHex,
    shoeHex: o.shoeHex,
    skinHex: o.skinHex,
    hairHex: o.hairHex,
    hairStyle: o.hairStyle,
    glassesStyle: o.glassesStyle,
    beardStyle: o.beardStyle,
    hasCap: o.capHex !== undefined,
    capHex: o.capHex ?? 0xff4c8b,
    hasWatch: o.hasWatch,
  };
}

export function sanitizeAppearance(
  raw: Partial<CharacterAppearance> | undefined,
  fallbackOutfitId: OutfitId = 'ocean-classic'
): CharacterAppearance {
  const base = appearanceFromOutfit(fallbackOutfitId);
  if (!raw) return base;

  const validBody: BodyType =
    raw.bodyType === 'female' ? 'female' : raw.bodyType === 'male' ? 'male' : base.bodyType;
  const validStyle: OutfitStyle = raw.outfitStyle === 'shirt' ? 'shirt' : raw.outfitStyle === 'blazer' ? 'blazer' : base.outfitStyle;
  const validPattern: FabricPattern =
    raw.fabricPattern === 'solid' ||
    raw.fabricPattern === 'stripes' ||
    raw.fabricPattern === 'tropical' ||
    raw.fabricPattern === 'dirty'
      ? raw.fabricPattern
      : base.fabricPattern;
  const validHair: HairStyle =
    raw.hairStyle === 'messy' ||
    raw.hairStyle === 'swept80s' ||
    raw.hairStyle === 'mullet' ||
    raw.hairStyle === 'slickback' ||
    raw.hairStyle === 'short' ||
    raw.hairStyle === 'longWaves' ||
    raw.hairStyle === 'ponytail' ||
    raw.hairStyle === 'bob80s'
      ? raw.hairStyle
      : base.hairStyle;
  const validGlasses: GlassesStyle =
    raw.glassesStyle === 'wayfarer' || raw.glassesStyle === 'aviator' || raw.glassesStyle === 'none'
      ? raw.glassesStyle
      : base.glassesStyle;
  const validBeard: BeardStyle =
    raw.beardStyle === 'none' ||
    raw.beardStyle === 'stubble' ||
    raw.beardStyle === 'mustache' ||
    raw.beardStyle === 'full'
      ? raw.beardStyle
      : base.beardStyle;

  const num = (v: unknown, fb: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v & 0xffffff : fb;

  return {
    presetId: raw.presetId === 'custom' ? 'custom' : getOutfitById(raw.presetId ?? base.presetId).id,
    bodyType: validBody,
    outfitStyle: validStyle,
    fabricPattern: validPattern,
    shirtHex: num(raw.shirtHex, base.shirtHex),
    innerTeeHex: num(raw.innerTeeHex, base.innerTeeHex),
    pantsHex: num(raw.pantsHex, base.pantsHex),
    shoeHex: num(raw.shoeHex, base.shoeHex),
    skinHex: num(raw.skinHex, base.skinHex),
    hairHex: num(raw.hairHex, base.hairHex),
    hairStyle: validHair,
    glassesStyle: validGlasses,
    beardStyle: validBeard,
    hasCap: typeof raw.hasCap === 'boolean' ? raw.hasCap : base.hasCap,
    capHex: num(raw.capHex, base.capHex),
    hasWatch: typeof raw.hasWatch === 'boolean' ? raw.hasWatch : base.hasWatch,
  };
}

export type WeaponId = 'none' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'bat';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: string;
  description: string;
  price: number;
  ammoPrice: number;
  ammoPackSize: number;
  initialAmmo: number;
  fireCooldown: number;
  isMelee: boolean;
  damage: number;   // 0..100
  fireRate: number; // 0..100
  range: number;    // 0..100
}

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'none',
    name: 'Unbewaffnet',
    category: 'Freie Hände',
    description: 'Entspannt über den Ocean Drive schlendern.',
    price: 0,
    ammoPrice: 0,
    ammoPackSize: 0,
    initialAmmo: 0,
    fireCooldown: 0.4,
    isMelee: true,
    damage: 15,
    fireRate: 50,
    range: 10,
  },
  {
    id: 'bat',
    name: 'Palm-City-Schläger',
    category: 'Nahkampf',
    description: 'Klassischer Aluminium-Baseballschläger mit Neon-Grip.',
    price: 120,
    ammoPrice: 0,
    ammoPackSize: 0,
    initialAmmo: 0,
    fireCooldown: 0.48,
    isMelee: true,
    damage: 60,
    fireRate: 48,
    range: 18,
  },
  {
    id: 'pistol',
    name: '9mm Vice-Pistole',
    category: 'Pistole',
    description: 'Verchromte 80er-Halbautomatik — kompakt & präzise.',
    price: 250,
    ammoPrice: 35,
    ammoPackSize: 24,
    initialAmmo: 36,
    fireCooldown: 0.28,
    isMelee: false,
    damage: 45,
    fireRate: 62,
    range: 55,
  },
  {
    id: 'smg',
    name: 'Mac-10 MP',
    category: 'Maschinenpistole',
    description: 'Ikonische 80er-Kompakt-SMG mit langem Magazin.',
    price: 480,
    ammoPrice: 55,
    ammoPackSize: 45,
    initialAmmo: 90,
    fireCooldown: 0.11,
    isMelee: false,
    damage: 52,
    fireRate: 92,
    range: 48,
  },
  {
    id: 'shotgun',
    name: 'Pumpgun 870',
    category: 'Schrotflinte',
    description: 'Schwere Polizeiflinte mit Walnuss-Schaft.',
    price: 650,
    ammoPrice: 60,
    ammoPackSize: 12,
    initialAmmo: 24,
    fireCooldown: 0.72,
    isMelee: false,
    damage: 90,
    fireRate: 30,
    range: 35,
  },
  {
    id: 'rifle',
    name: 'Carbine \'86',
    category: 'Sturmgewehr',
    description: 'Taktisches Langgewehr für heikle Deals in Palm City.',
    price: 950,
    ammoPrice: 75,
    ammoPackSize: 45,
    initialAmmo: 90,
    fireCooldown: 0.15,
    isMelee: false,
    damage: 78,
    fireRate: 76,
    range: 88,
  },
];

export function createDefaultAmmoMap(): Record<WeaponId, number> {
  return {
    none: 0,
    bat: 0,
    pistol: 0,
    smg: 0,
    shotgun: 0,
    rifle: 0,
  };
}

export function getOutfitById(id: string): OutfitDef {
  return OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
}

export function getWeaponById(id: string): WeaponDef {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

/**
 * Builds a procedural 3D weapon mesh oriented along +Z (barrel forward, grip at origin)
 * for both the PlayerAvatar's hand and the Safe Space weapons cabinet racks.
 */
export function buildWeaponMesh(weaponId: WeaponId): THREE.Group {
  const group = new THREE.Group();
  if (weaponId === 'none') return group;

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    roughness: 0.38,
    metalness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc8d0d8,
    roughness: 0.22,
    metalness: 0.9,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x1a171b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3d22,
    roughness: 0.72,
    metalness: 0.05,
  });
  const neonPinkGripMat = new THREE.MeshStandardMaterial({
    color: 0xff3e9d,
    emissive: 0xff2e88,
    emissiveIntensity: 0.34,
    roughness: 0.5,
  });

  if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.052, 0.24), chromeMat);
    slide.position.set(0, 0.055, 0.07);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.032, 0.21), gunmetalMat);
    frame.position.set(0, 0.02, 0.06);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.055), gripMat);
    grip.position.set(0, -0.04, -0.015);
    grip.rotation.x = 0.24;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 8), gunmetalMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.055, 0.2);
    group.add(slide, frame, grip, barrel);
  } else if (weaponId === 'smg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.085, 0.28), gunmetalMat);
    body.position.set(0, 0.06, 0.07);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), gunmetalMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.068, 0.26);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.052), gripMat);
    grip.position.set(0, -0.03, 0.01);
    grip.rotation.x = 0.12;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.042), gunmetalMat);
    mag.position.set(0, -0.11, 0.015);
    mag.rotation.x = 0.12;
    group.add(body, barrel, grip, mag);
  } else if (weaponId === 'shotgun') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.075, 0.26), gunmetalMat);
    receiver.position.set(0, 0.055, 0.05);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.58, 8), gunmetalMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.072, 0.44);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), chromeMat);
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, 0.038, 0.37);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.2), woodMat);
    pump.position.set(0, 0.036, 0.34);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.28), woodMat);
    stock.position.set(0, 0.01, -0.18);
    stock.rotation.x = 0.18;
    group.add(receiver, barrel, tube, pump, stock);
  } else if (weaponId === 'rifle') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.082, 0.32), gunmetalMat);
    receiver.position.set(0, 0.06, 0.07);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.062, 0.26), gripMat);
    handguard.position.set(0, 0.062, 0.34);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 8), gunmetalMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.066, 0.55);
    const carryHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.2), gunmetalMat);
    carryHandle.position.set(0, 0.12, 0.08);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.18, 0.068), gunmetalMat);
    mag.position.set(0, -0.06, 0.14);
    mag.rotation.x = -0.18;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.1, 0.048), gripMat);
    grip.position.set(0, -0.025, -0.01);
    grip.rotation.x = 0.25;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.26), gripMat);
    stock.position.set(0, 0.042, -0.2);
    group.add(receiver, handguard, barrel, carryHandle, mag, grip, stock);
  } else if (weaponId === 'bat') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.26, 10), neonPinkGripMat);
    handle.position.set(0, 0.08, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.017, 0.56, 10), chromeMat);
    barrel.position.set(0, 0.48, 0);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 10), gripMat);
    knob.position.set(0, -0.055, 0);
    group.add(handle, barrel, knob);
    // Tilt slightly forward in hand
    group.rotation.x = Math.PI * 0.38;
  }

  return group;
}
