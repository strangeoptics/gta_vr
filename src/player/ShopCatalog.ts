import type { WeaponId } from './PlayerLoadout';
import { VHS_TAPES } from '../world/videostore/VhsCatalog';

export type ShopId = 'bazooka' | 'smoke' | 'supermarket' | 'surf' | 'petshop' | 'videostore';

export interface ShopItemDef {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  category: string;
  healAmount?: number;
  effect?: 'fire-burp';
  grantWeapon?: WeaponId;
  grantAmmo?: { weaponId: WeaponId; amount: number };
  inventoryItem?: boolean;
  /** True for one-time unlocks stored in inventory (e.g. VHS cassettes). */
  uniqueInventory?: boolean;
}

export interface ShopDef {
  id: ShopId;
  title: string;
  subtitle: string;
  items: readonly ShopItemDef[];
}

export const SHOPS: Record<ShopId, ShopDef> = {
  bazooka: {
    id: 'bazooka',
    title: 'BAZOOKA IMBISS',
    subtitle: 'Ocean Drive · Fried Chicken & Burger',
    items: [
      {
        id: 'bazooka-burger',
        name: 'Double Burger',
        subtitle: 'Frisch vom Grill · +25 Energie',
        price: 8,
        category: 'Snack',
        healAmount: 25,
      },
      {
        id: 'bazooka-wings',
        name: 'Spicy Wings',
        subtitle: 'Scharf & knusprig · +35 Energie',
        price: 10,
        category: 'Snack',
        healAmount: 35,
      },
      {
        id: 'bazooka-napalm-wings',
        name: "Napalm Wings '86",
        subtitle: 'Extrem scharf (Stufe 11) · +45 Energie · 🔥 Vorsicht!',
        price: 12,
        category: 'Extrem',
        healAmount: 45,
        effect: 'fire-burp',
      },
      {
        id: 'bazooka-bucket',
        name: 'Crisp Bucket',
        subtitle: 'Der Ocean-Drive-Klassiker · +55 Energie',
        price: 14,
        category: 'Menü',
        healAmount: 55,
      },
      {
        id: 'bazooka-combo',
        name: 'Bazooka Combo Box',
        subtitle: 'Burger, Wings & Cola · Volle Energie (+100)',
        price: 18,
        category: 'Menü',
        healAmount: 100,
      },
    ],
  },
  smoke: {
    id: 'smoke',
    title: 'SMOKE ON THE WATER',
    subtitle: 'Ocean Drive · Strand-Dispensary',
    items: [
      {
        id: 'smoke-chill-drink',
        name: 'Herbal Sunset Tea',
        subtitle: 'Eiskalter Kräuter-Mix · +20 Energie',
        price: 15,
        category: 'Drink',
        healAmount: 20,
        inventoryItem: true,
      },
      {
        id: 'smoke-palm-haze',
        name: 'Palm City Haze',
        subtitle: 'Entspannt nach Sonnenuntergang · +35 Energie',
        price: 35,
        category: 'Spezial',
        healAmount: 35,
        inventoryItem: true,
      },
      {
        id: 'smoke-miami-kush',
        name: 'Miami Gold Reserve',
        subtitle: 'Exklusive 86er-Auslese · +50 Energie',
        price: 55,
        category: 'Premium',
        healAmount: 50,
        inventoryItem: true,
      },
      {
        id: 'smoke-vip-box',
        name: 'Ocean Breeze Collector Box',
        subtitle: 'Sammlerstück für Zimmer 301 · +100 Energie',
        price: 85,
        category: 'VIP',
        healAmount: 100,
        inventoryItem: true,
      },
    ],
  },
  supermarket: {
    id: 'supermarket',
    title: '24/7 SUPERMARKT',
    subtitle: 'Ocean Drive · Snacks, Medkits & Munition',
    items: [
      {
        id: '247-slushie',
        name: 'Neon Slushie',
        subtitle: 'Eisgekühlt · +15 Energie',
        price: 5,
        category: 'Drink',
        healAmount: 15,
      },
      {
        id: '247-medkit',
        name: 'Erste-Hilfe-Set',
        subtitle: 'Stellt sofort volle 100 Energie her',
        price: 45,
        category: 'Medizin',
        healAmount: 100,
        inventoryItem: true,
      },
      {
        id: '247-ammo-pistol',
        name: '9mm Munition (24 Schuss)',
        subtitle: 'Für die 9mm Vice-Pistole',
        price: 35,
        category: 'Munition',
        grantAmmo: { weaponId: 'pistol', amount: 24 },
      },
      {
        id: '247-ammo-smg',
        name: 'MP-Magazin (45 Schuss)',
        subtitle: 'Für die Mac-10 MP',
        price: 55,
        category: 'Munition',
        grantAmmo: { weaponId: 'smg', amount: 45 },
      },
      {
        id: '247-ammo-shotgun',
        name: 'Schrotpatronen (12 Schuss)',
        subtitle: 'Für die Pumpgun 870',
        price: 60,
        category: 'Munition',
        grantAmmo: { weaponId: 'shotgun', amount: 12 },
      },
      {
        id: '247-ammo-rifle',
        name: 'Gewehr-Magazin (45 Schuss)',
        subtitle: 'Für das Carbine \'86',
        price: 75,
        category: 'Munition',
        grantAmmo: { weaponId: 'rifle', amount: 45 },
      },
    ],
  },
  surf: {
    id: 'surf',
    title: 'PALM BEACH SURF RENTAL',
    subtitle: 'Strandpromenade · Beach Gear & Verleih',
    items: [
      {
        id: 'surf-sunscreen',
        name: 'Coconut Sunblock \'86',
        subtitle: 'Sonnenschutz für die Promenade · +15 Energie',
        price: 12,
        category: 'Strand',
        healAmount: 15,
        inventoryItem: true,
      },
      {
        id: 'surf-wax',
        name: 'Tropical Surf-Wachs',
        subtitle: 'Für perfekten Grip auf den Wellen',
        price: 20,
        category: 'Zubehör',
        inventoryItem: true,
      },
      {
        id: 'surf-pass',
        name: 'Tages-Surfpass',
        subtitle: 'Unbegrenzter Board-Verleih am Palm Beach',
        price: 45,
        category: 'Verleih',
        inventoryItem: true,
      },
      {
        id: 'surf-bat',
        name: 'Palm-City-Schläger',
        subtitle: 'Aluminium-Baseballschläger mit Neon-Grip (Waffe)',
        price: 120,
        category: 'Waffe',
        grantWeapon: 'bat',
      },
    ],
  },
  petshop: {
    id: 'petshop',
    title: 'NY ZOOLADEN — PUPPIES & BIRDS',
    subtitle: 'Sunset Blvd · Vögel, Aquarien, Reptilien & Zubehör',
    items: [
      {
        id: 'pet-birdseed',
        name: 'Wellensittich-Körnermix',
        subtitle: 'Abgepackt in brauner Papiertüte · Leckerbissen für Vögel',
        price: 6,
        category: 'Futter',
        inventoryItem: true,
      },
      {
        id: 'pet-monkey-treats',
        name: 'Kapuziner-Bananenchips',
        subtitle: 'Süßer Snack (auch für Zweibeiner) · +20 Energie',
        price: 9,
        category: 'Snack',
        healAmount: 20,
        inventoryItem: true,
      },
      {
        id: 'pet-turtle-food',
        name: 'Schildkröten-Pellets',
        subtitle: 'Mit Kalzium & getrockneten Shrimps',
        price: 11,
        category: 'Reptilien',
        inventoryItem: true,
      },
      {
        id: 'pet-goldfish-bag',
        name: 'Goldfisch im Beutel',
        subtitle: 'Frisch aus dem Aquarium · Glücksbringer fürs Apartment',
        price: 18,
        category: 'Aquaristik',
        inventoryItem: true,
      },
      {
        id: 'pet-leather-leash',
        name: 'NYC Leder-Hundeleine',
        subtitle: 'Robuste 90er-Jahre-Qualität mit Messingkarabiner',
        price: 24,
        category: 'Zubehör',
        inventoryItem: true,
      },
    ],
  },
  videostore: {
    id: 'videostore',
    title: 'SUNSET VIDEO — VHS VERLEIH',
    subtitle: 'Sunset Blvd · Ausgeliehene Kassetten laufen auf dem Safe-Space-TV',
    items: VHS_TAPES.map((tape) => ({
      id: tape.id,
      name: `📼 ${tape.title}`,
      subtitle: `${tape.genre} (${tape.year}) · ${tape.tagline}`,
      price: tape.price,
      category: tape.genre,
      inventoryItem: true,
      uniqueInventory: true,
    })),
  },
};

export function formatMoney(amount: number): string {
  return `$${Math.max(0, Math.floor(amount)).toLocaleString('de-DE')}`;
}
