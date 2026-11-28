import { readStorage, writeStorage } from '../engine/storageUtils';
import {
  appearanceFromOutfit,
  createDefaultAmmoMap,
  getWeaponById,
  sanitizeAppearance,
  type CharacterAppearance,
  type OutfitId,
  type WeaponId,
} from './PlayerLoadout';

export type PlayerSlotId = 'p1' | 'p2' | 'p3';

export const STARTING_MONEY = 25;
export const HOTEL_ROOM_PRICE = 500;
export const VILLA_RENT_PRICE = 5000;

export interface SavedVillaVehicle {
  vehicleId: string;
  x: number;
  z: number;
  yaw: number;
  primaryPaintHex?: number;
  health?: number;
}

export interface PlayerPositionSave {
  x: number;
  y: number;
  z: number;
}

export interface PlayerSlotSave {
  slotId: PlayerSlotId;
  name: string;
  defaultOutfit: OutfitId;
  appearance: CharacterAppearance;
  weaponId: WeaponId;
  ownedWeapons: WeaponId[];
  ammo: Record<WeaponId, number>;
  money: number;
  health: number;
  fitnessStamina: number;
  fitnessStrength: number;
  hasHotelRoomKey: boolean;
  hasVillaKey: boolean;
  savedVillaVehicles: SavedVillaVehicle[];
  inventory: Record<string, number>;
  collectedPickups: string[];
  position: PlayerPositionSave;
  yaw: number;
  pitch: number;
  zoneName: string;
  playTimeSec: number;
  savedAt: string | null;
  isFresh: boolean;
}

interface StoredProfilesPayload {
  activeSlotId: PlayerSlotId;
  slots: Record<PlayerSlotId, PlayerSlotSave>;
}

export const DEFAULT_SPAWN = {
  x: 103.8,
  z: 90.4,
  yaw: -1.35,
  pitch: 0.04,
  zoneName: 'Skid Row — Ocean Drive Süd',
} as const;

interface SlotTemplate {
  slotId: PlayerSlotId;
  name: string;
  defaultOutfit: OutfitId;
}

const SLOT_TEMPLATES: readonly SlotTemplate[] = [
  { slotId: 'p1', name: 'Rico Vega', defaultOutfit: 'skidrow-drifter' },
  { slotId: 'p2', name: 'Elena Cruz', defaultOutfit: 'skidrow-drifter-f' },
  { slotId: 'p3', name: 'Alex Mercer', defaultOutfit: 'skidrow-drifter' },
];

const PROFILES_STORAGE_KEY = 'palm-city-86-profiles-v2';

function createFreshSlot(template: SlotTemplate, groundY: number): PlayerSlotSave {
  return {
    slotId: template.slotId,
    name: template.name,
    defaultOutfit: template.defaultOutfit,
    appearance: appearanceFromOutfit(template.defaultOutfit),
    weaponId: 'none',
    ownedWeapons: ['none'],
    ammo: createDefaultAmmoMap(),
    money: STARTING_MONEY,
    health: 100,
    fitnessStamina: 0,
    fitnessStrength: 0,
    hasHotelRoomKey: false,
    hasVillaKey: false,
    savedVillaVehicles: [],
    inventory: {},
    collectedPickups: [],
    position: { x: DEFAULT_SPAWN.x, y: groundY, z: DEFAULT_SPAWN.z },
    yaw: DEFAULT_SPAWN.yaw,
    pitch: DEFAULT_SPAWN.pitch,
    zoneName: DEFAULT_SPAWN.zoneName,
    playTimeSec: 0,
    savedAt: null,
    isFresh: true,
  };
}

function sanitizeSlot(
  raw: Partial<PlayerSlotSave> | undefined,
  template: SlotTemplate,
  groundY: number
): PlayerSlotSave {
  const fresh = createFreshSlot(template, groundY);
  if (!raw) return fresh;

  const num = (v: unknown, fb: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fb;

  const pos = raw.position;
  const cleanName =
    typeof raw.name === 'string' && raw.name.trim().length > 0
      ? raw.name.trim().slice(0, 20)
      : fresh.name;

  const rawOwned = Array.isArray(raw.ownedWeapons) ? raw.ownedWeapons : [];
  const ownedSet = new Set<WeaponId>(['none']);
  for (const w of rawOwned) {
    ownedSet.add(getWeaponById(String(w)).id);
  }
  const activeWeapon = getWeaponById(raw.weaponId ?? 'none').id;
  ownedSet.add(activeWeapon);

  const ammo = createDefaultAmmoMap();
  if (raw.ammo && typeof raw.ammo === 'object') {
    for (const key of Object.keys(ammo) as WeaponId[]) {
      ammo[key] = Math.max(0, Math.floor(num((raw.ammo as Record<string, unknown>)[key], 0)));
    }
  }

  const inventory: Record<string, number> = {};
  if (raw.inventory && typeof raw.inventory === 'object') {
    for (const [k, v] of Object.entries(raw.inventory)) {
      const count = Math.max(0, Math.floor(num(v, 0)));
      if (count > 0) inventory[k] = count;
    }
  }

  const collectedPickups = Array.isArray(raw.collectedPickups)
    ? raw.collectedPickups.filter((id): id is string => typeof id === 'string')
    : [];

  const savedVillaVehicles: SavedVillaVehicle[] = [];
  if (Array.isArray(raw.savedVillaVehicles)) {
    for (const item of raw.savedVillaVehicles.slice(0, 3)) {
      if (item && typeof item === 'object' && typeof item.vehicleId === 'string') {
        savedVillaVehicles.push({
          vehicleId: item.vehicleId,
          x: num(item.x, 122.2),
          z: num(item.z, 499.8),
          yaw: num(item.yaw, -Math.PI * 0.5),
          primaryPaintHex:
            typeof item.primaryPaintHex === 'number' && Number.isFinite(item.primaryPaintHex)
              ? item.primaryPaintHex
              : undefined,
          health:
            typeof item.health === 'number' && Number.isFinite(item.health)
              ? Math.max(15, Math.min(100, Math.round(item.health)))
              : 100,
        });
      }
    }
  }

  const migratedAppearance =
    template.slotId === 'p2' &&
    raw.appearance?.presetId === 'skidrow-drifter' &&
    raw.appearance.bodyType === 'male'
      ? appearanceFromOutfit(template.defaultOutfit)
      : sanitizeAppearance(raw.appearance, template.defaultOutfit);

  return {
    slotId: template.slotId,
    name: cleanName,
    defaultOutfit: template.defaultOutfit,
    appearance: migratedAppearance,
    weaponId: activeWeapon,
    ownedWeapons: Array.from(ownedSet),
    ammo,
    money: Math.max(0, Math.floor(num(raw.money, STARTING_MONEY))),
    health: Math.max(10, Math.min(100, Math.floor(num(raw.health, 100)))),
    fitnessStamina: Math.max(0, Math.min(100, num(raw.fitnessStamina, 0))),
    fitnessStrength: Math.max(0, Math.min(100, num(raw.fitnessStrength, 0))),
    hasHotelRoomKey: typeof raw.hasHotelRoomKey === 'boolean' ? raw.hasHotelRoomKey : false,
    hasVillaKey: typeof raw.hasVillaKey === 'boolean' ? raw.hasVillaKey : false,
    savedVillaVehicles,
    inventory,
    collectedPickups,
    position: {
      x: num(pos?.x, fresh.position.x),
      y: num(pos?.y, fresh.position.y),
      z: num(pos?.z, fresh.position.z),
    },
    yaw: num(raw.yaw, fresh.yaw),
    pitch: num(raw.pitch, fresh.pitch),
    zoneName: typeof raw.zoneName === 'string' && raw.zoneName.length > 0 ? raw.zoneName : fresh.zoneName,
    playTimeSec: Math.max(0, num(raw.playTimeSec, 0)),
    savedAt: typeof raw.savedAt === 'string' && raw.savedAt.length > 0 ? raw.savedAt : null,
    isFresh: typeof raw.isFresh === 'boolean' ? raw.isFresh : false,
  };
}

export function formatPlayTime(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
}

/**
 * Manages independent localStorage save states for multiple playable characters
 * (switchable in the ESC Pause Menu, plus full Reset-to-0 support per player).
 */
export class PlayerProfileStore {
  private activeSlotId: PlayerSlotId = 'p1';
  private slots: Record<PlayerSlotId, PlayerSlotSave>;
  private readonly defaultGroundY: number;

  constructor(defaultGroundY: number) {
    this.defaultGroundY = defaultGroundY;
    this.slots = {
      p1: createFreshSlot(SLOT_TEMPLATES[0], defaultGroundY),
      p2: createFreshSlot(SLOT_TEMPLATES[1], defaultGroundY),
      p3: createFreshSlot(SLOT_TEMPLATES[2], defaultGroundY),
    };
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    const raw = readStorage(PROFILES_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredProfilesPayload>;
      const validActive: PlayerSlotId =
        parsed.activeSlotId === 'p1' ||
        parsed.activeSlotId === 'p2' ||
        parsed.activeSlotId === 'p3'
          ? parsed.activeSlotId
          : 'p1';
      this.activeSlotId = validActive;
      for (const tpl of SLOT_TEMPLATES) {
        this.slots[tpl.slotId] = sanitizeSlot(parsed.slots?.[tpl.slotId], tpl, this.defaultGroundY);
      }
    } catch {
      // Ignore malformed JSON gracefully
    }
  }

  private persist(): void {
    const payload: StoredProfilesPayload = {
      activeSlotId: this.activeSlotId,
      slots: this.slots,
    };
    writeStorage(PROFILES_STORAGE_KEY, JSON.stringify(payload));
  }

  public getActiveSlotId(): PlayerSlotId {
    return this.activeSlotId;
  }

  public getActiveProfile(): PlayerSlotSave {
    return this.slots[this.activeSlotId];
  }

  public getAllProfiles(): PlayerSlotSave[] {
    return [this.slots.p1, this.slots.p2, this.slots.p3];
  }

  public setActiveSlot(slotId: PlayerSlotId): PlayerSlotSave {
    this.activeSlotId = slotId;
    this.persist();
    return this.slots[slotId];
  }

  public saveActiveState(
    update: {
      appearance: CharacterAppearance;
      weaponId: WeaponId;
      ownedWeapons: WeaponId[];
      ammo: Record<WeaponId, number>;
      money: number;
      health: number;
      fitnessStamina: number;
      fitnessStrength: number;
      hasHotelRoomKey: boolean;
      hasVillaKey: boolean;
      savedVillaVehicles: SavedVillaVehicle[];
      inventory: Record<string, number>;
      collectedPickups: string[];
      position: PlayerPositionSave;
      yaw: number;
      pitch: number;
      zoneName: string;
      playTimeSec: number;
    },
    markSavedNow = false
  ): PlayerSlotSave {
    const slot = this.slots[this.activeSlotId];
    slot.appearance = { ...update.appearance };
    slot.weaponId = update.weaponId;
    slot.ownedWeapons = [...update.ownedWeapons];
    slot.ammo = { ...update.ammo };
    slot.money = Math.max(0, Math.floor(update.money));
    slot.health = Math.max(10, Math.min(100, Math.floor(update.health)));
    slot.fitnessStamina = Math.max(0, Math.min(100, update.fitnessStamina));
    slot.fitnessStrength = Math.max(0, Math.min(100, update.fitnessStrength));
    slot.hasHotelRoomKey = update.hasHotelRoomKey;
    slot.hasVillaKey = update.hasVillaKey;
    slot.savedVillaVehicles = update.savedVillaVehicles.map((v) => ({ ...v }));
    slot.inventory = { ...update.inventory };
    slot.collectedPickups = [...update.collectedPickups];
    slot.position = { ...update.position };
    slot.yaw = update.yaw;
    slot.pitch = update.pitch;
    slot.zoneName = update.zoneName;
    slot.playTimeSec = Math.max(0, update.playTimeSec);
    if (markSavedNow || slot.playTimeSec >= 1) {
      slot.isFresh = false;
    }
    if (markSavedNow) {
      slot.savedAt = new Date().toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    this.persist();
    return slot;
  }

  public renameSlot(slotId: PlayerSlotId, rawName: string): PlayerSlotSave {
    const tpl = SLOT_TEMPLATES.find((t) => t.slotId === slotId) ?? SLOT_TEMPLATES[0];
    const trimmed = rawName.trim().slice(0, 20);
    this.slots[slotId].name = trimmed.length > 0 ? trimmed : tpl.name;
    this.persist();
    return this.slots[slotId];
  }

  public resetSlot(slotId: PlayerSlotId): PlayerSlotSave {
    const tpl = SLOT_TEMPLATES.find((t) => t.slotId === slotId) ?? SLOT_TEMPLATES[0];
    const keptName = this.slots[slotId].name;
    this.slots[slotId] = createFreshSlot(tpl, this.defaultGroundY);
    this.slots[slotId].name = keptName;
    this.persist();
    return this.slots[slotId];
  }
}
