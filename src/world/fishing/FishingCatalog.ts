export type FishingCatchCategory = 'fish' | 'easter_egg';

export type FishingRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export type FishingSellVenue = 'bazooka' | 'harbor';

export type FishingPhase =
  | 'idle'
  | 'ready'
  | 'charging'
  | 'casting'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'caught'
  | 'escaped';

export interface FishingCatchDef {
  readonly id: string;
  readonly name: string;
  readonly category: FishingCatchCategory;
  readonly rarity: FishingRarity;
  readonly basePrice: number;
  readonly weight: number;
  readonly minKg: number;
  readonly maxKg: number;
  readonly fightStrength: number;
  readonly reelDurationSec: number;
  readonly flavorText: string;
  readonly primaryHex: number;
  readonly accentHex: number;
  readonly emissiveHex?: number;
}

export interface FishingCatchRoll {
  readonly def: FishingCatchDef;
  readonly weightKg: number;
  readonly isTrophy: boolean;
}

export interface FishingBasketSummary {
  readonly totalCount: number;
  readonly fishCount: number;
  readonly easterEggCount: number;
  readonly baseTotal: number;
  readonly bazookaTotal: number;
  readonly harborTotal: number;
}

export interface FishingSellResult {
  readonly soldCount: number;
  readonly totalEarned: number;
  readonly bonusEarned: number;
  readonly message: string;
}

export interface FishingHudSnapshot {
  readonly active: boolean;
  readonly phase: FishingPhase;
  readonly statusTitle: string;
  readonly hintText: string;
  readonly castPower: number;
  readonly reelProgress: number;
  readonly lineTension: number;
  readonly fishThrashing: boolean;
  readonly biteUrgency: number;
  readonly basketCount: number;
  readonly basketValue: number;
  readonly lastCatchLabel: string | null;
}

export interface FishingHooks {
  onAddCatch: (catchId: string, label: string, rarity: FishingRarity, basePrice: number) => void;
  onSellAll: (venue: FishingSellVenue) => FishingSellResult;
  getBasketSummary: () => FishingBasketSummary;
  onNotice: (message: string) => void;
  onPlaySfx?: (kind: 'cast' | 'splash' | 'bite' | 'reel' | 'catch' | 'catch_rare' | 'snap') => void;
  onHaptic?: (kind: 'cast' | 'bite' | 'tension' | 'catch', strength?: number) => void;
  getAtmosphereBonus?: () => { isNight: boolean; isStorm: boolean };
  onTeleportToSpot?: (x: number, y: number, z: number, yaw: number) => void;
}

export const FISH_INVENTORY_PREFIX = 'fish:';

export const RARITY_LABELS: Readonly<Record<FishingRarity, string>> = {
  common: 'Gewöhnlich',
  uncommon: 'Ungewöhnlich',
  rare: 'Selten',
  legendary: 'Legendär',
};

export const FISHING_CATCHES: readonly FishingCatchDef[] = [
  // === 6 Klassische Miami-Fische ===
  {
    id: 'palm_sardine',
    name: 'Palm-Sardine',
    category: 'fish',
    rarity: 'common',
    basePrice: 18,
    weight: 26,
    minKg: 0.3,
    maxKg: 0.9,
    fightStrength: 0.25,
    reelDurationSec: 2.6,
    flavorText: 'Silbrig, flink und direkt aus der Brandung.',
    primaryHex: 0x94b8d0,
    accentHex: 0xe2f1ff,
  },
  {
    id: 'red_snapper',
    name: 'Miami Red Snapper',
    category: 'fish',
    rarity: 'common',
    basePrice: 35,
    weight: 22,
    minKg: 1.2,
    maxKg: 3.4,
    fightStrength: 0.42,
    reelDurationSec: 3.4,
    flavorText: 'Der Klassiker für jeden Küsten-Grill.',
    primaryHex: 0xe04f46,
    accentHex: 0xffb199,
  },
  {
    id: 'neon_barracuda',
    name: 'Neon-Barrakuda',
    category: 'fish',
    rarity: 'uncommon',
    basePrice: 65,
    weight: 15,
    minKg: 2.8,
    maxKg: 6.5,
    fightStrength: 0.62,
    reelDurationSec: 4.4,
    flavorText: 'Pfeilschnell mit messerscharfen Zähnen.',
    primaryHex: 0x38bdf8,
    accentHex: 0xf472b6,
  },
  {
    id: 'reef_lionfish',
    name: 'Riff-Rotfeuerfisch',
    category: 'fish',
    rarity: 'rare',
    basePrice: 95,
    weight: 8,
    minKg: 0.8,
    maxKg: 1.9,
    fightStrength: 0.58,
    reelDurationSec: 4.5,
    flavorText: 'Vorsicht vor den Stacheln — echte Riff-Schönheit!',
    primaryHex: 0xd9463e,
    accentHex: 0xfef3c7,
  },
  {
    id: 'golden_mahi',
    name: 'Goldener Mahi-Mahi',
    category: 'fish',
    rarity: 'rare',
    basePrice: 115,
    weight: 7,
    minKg: 4.2,
    maxKg: 11.5,
    fightStrength: 0.74,
    reelDurationSec: 5.4,
    flavorText: 'Der Traum jedes Imbiss-Kochs am Ocean Drive.',
    primaryHex: 0xfacc15,
    accentHex: 0x14b8a6,
  },
  {
    id: 'king_marlin_86',
    name: "Königs-Marlin '86",
    category: 'fish',
    rarity: 'legendary',
    basePrice: 260,
    weight: 3,
    minKg: 34.0,
    maxKg: 78.0,
    fightStrength: 0.94,
    reelDurationSec: 7.2,
    flavorText: 'Trophäen-Legende vor Palm Pier!',
    primaryHex: 0x1d4ed8,
    accentHex: 0x38bdf8,
  },

  // === 6 Schräge 80er- & PALM-CITY-Easter-Egg-Funde ===
  {
    id: 'neon_sneaker',
    name: "Durchnässter Neon-Sneaker ('84)",
    category: 'easter_egg',
    rarity: 'common',
    basePrice: 12,
    weight: 8,
    minKg: 0.6,
    maxKg: 0.8,
    fightStrength: 0.18,
    reelDurationSec: 2.2,
    flavorText: 'Größe 44, linker Schuh. Riecht nach Seetang und Aerobic.',
    primaryHex: 0xff3e9d,
    accentHex: 0x2cf6ff,
  },
  {
    id: 'vhs_vice_cop',
    name: 'VHS-Kassette „Vice Cop III“',
    category: 'easter_egg',
    rarity: 'uncommon',
    basePrice: 28,
    weight: 6,
    minKg: 0.3,
    maxKg: 0.4,
    fightStrength: 0.22,
    reelDurationSec: 2.5,
    flavorText: 'Nicht zurückgespult! Die Videothek sucht die seit 1985.',
    primaryHex: 0x1f2430,
    accentHex: 0xf97316,
  },
  {
    id: 'pcpd_radio',
    name: 'PCPD-Funkgerät (leicht salzig)',
    category: 'easter_egg',
    rarity: 'uncommon',
    basePrice: 45,
    weight: 5,
    minKg: 0.7,
    maxKg: 0.9,
    fightStrength: 0.3,
    reelDurationSec: 2.9,
    flavorText: 'Knistert noch leise: „Einheit 4, bitte kommen… blubb.“',
    primaryHex: 0x1e293b,
    accentHex: 0x38bdf8,
  },
  {
    id: 'kitt_scanner',
    name: 'K.I.T.T.-Scanner-Ersatzmodul',
    category: 'easter_egg',
    rarity: 'rare',
    basePrice: 85,
    weight: 3.5,
    minKg: 1.4,
    maxKg: 1.8,
    fightStrength: 0.45,
    reelDurationSec: 3.8,
    flavorText: 'Wasserdicht?! Ein rotes LED-Auge blinkt noch immer.',
    primaryHex: 0x111318,
    accentHex: 0xef4444,
    emissiveHex: 0xff1e27,
  },
  {
    id: 'golden_rolex',
    name: 'Verlorene Goldene Rolex',
    category: 'easter_egg',
    rarity: 'rare',
    basePrice: 190,
    weight: 2.4,
    minKg: 0.2,
    maxKg: 0.2,
    fightStrength: 0.35,
    reelDurationSec: 3.4,
    flavorText: 'Eingraviert: „Ocean Drive VIP 1986“ — läuft noch sekundengenau!',
    primaryHex: 0xf5b942,
    accentHex: 0x10b981,
  },
  {
    id: 'flux_prototype',
    name: 'Versunkener Flux-Kondensator',
    category: 'easter_egg',
    rarity: 'legendary',
    basePrice: 240,
    weight: 1.6,
    minKg: 4.5,
    maxKg: 5.2,
    fightStrength: 0.76,
    reelDurationSec: 5.8,
    flavorText: 'Summt mit exakt 1,21 Gigawatt Unterwasser-Resonanz!',
    primaryHex: 0x475569,
    accentHex: 0x2cf6ff,
    emissiveHex: 0x38e8ff,
  },
];

const CATCH_BY_ID: ReadonlyMap<string, FishingCatchDef> = new Map(
  FISHING_CATCHES.map((entry) => [entry.id, entry])
);

export function getFishingCatchById(id: string): FishingCatchDef | null {
  return CATCH_BY_ID.get(id) ?? null;
}

export function toFishInventoryKey(catchId: string): string {
  return `${FISH_INVENTORY_PREFIX}${catchId}`;
}

export function getPriceForVenue(def: FishingCatchDef, venue: FishingSellVenue): number {
  if (venue === 'bazooka') {
    // Bazooka Imbiss pays +20% for fresh fish (Fish-Burger Specials!)
    return def.category === 'fish' ? Math.round(def.basePrice * 1.2) : def.basePrice;
  }
  // Harbor (Palm Bay Marina) pays +25% for rare/legendary catches & quirky Easter-Eggs
  const isHarborSpecialty =
    def.category === 'easter_egg' || def.rarity === 'rare' || def.rarity === 'legendary';
  return isHarborSpecialty ? Math.round(def.basePrice * 1.25) : def.basePrice;
}

export function summarizeFishingBasket(inventory: Readonly<Record<string, number>>): FishingBasketSummary {
  let totalCount = 0;
  let fishCount = 0;
  let easterEggCount = 0;
  let baseTotal = 0;
  let bazookaTotal = 0;
  let harborTotal = 0;

  for (const [key, count] of Object.entries(inventory)) {
    if (!key.startsWith(FISH_INVENTORY_PREFIX) || count <= 0) continue;
    const def = getFishingCatchById(key.slice(FISH_INVENTORY_PREFIX.length));
    if (!def) continue;
    totalCount += count;
    if (def.category === 'fish') {
      fishCount += count;
    } else {
      easterEggCount += count;
    }
    baseTotal += def.basePrice * count;
    bazookaTotal += getPriceForVenue(def, 'bazooka') * count;
    harborTotal += getPriceForVenue(def, 'harbor') * count;
  }

  return {
    totalCount,
    fishCount,
    easterEggCount,
    baseTotal,
    bazookaTotal,
    harborTotal,
  };
}

export function rollFishingCatch(
  castPower: number,
  atmosphere?: { isNight: boolean; isStorm: boolean }
): FishingCatchRoll {
  const powerBoost = Math.max(0, Math.min(1, castPower));
  const nightBonus = atmosphere?.isNight ? 1.25 : 1.0;
  const stormBonus = atmosphere?.isStorm ? 1.35 : 1.0;
  const rareFactor = (0.85 + powerBoost * 0.45) * nightBonus * stormBonus;

  let totalWeight = 0;
  const weights: number[] = [];
  for (let i = 0; i < FISHING_CATCHES.length; i++) {
    const item = FISHING_CATCHES[i];
    const mult =
      item.rarity === 'legendary' || item.rarity === 'rare'
        ? rareFactor
        : item.rarity === 'uncommon'
          ? 0.95 + powerBoost * 0.2
          : 1.0;
    const w = item.weight * mult;
    weights.push(w);
    totalWeight += w;
  }

  let cursor = Math.random() * totalWeight;
  let picked = FISHING_CATCHES[0];
  for (let i = 0; i < FISHING_CATCHES.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) {
      picked = FISHING_CATCHES[i];
      break;
    }
  }

  const sizeRoll = Math.random();
  const weightKg = Number(
    (picked.minKg + (picked.maxKg - picked.minKg) * (0.2 + sizeRoll * 0.8)).toFixed(1)
  );
  const isTrophy = sizeRoll > 0.85 || picked.rarity === 'legendary';

  return { def: picked, weightKg, isTrophy };
}
