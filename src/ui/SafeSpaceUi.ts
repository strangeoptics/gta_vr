import {
  appearanceFromOutfit,
  HAIR_COLOR_SWATCHES,
  OUTFITS,
  PANTS_COLOR_SWATCHES,
  SHIRT_COLOR_SWATCHES,
  SHOE_COLOR_SWATCHES,
  SKIN_COLOR_SWATCHES,
  TEE_COLOR_SWATCHES,
  type BeardStyle,
  type BodyType,
  type CharacterAppearance,
  type ColorSwatchOption,
  type FabricPattern,
  type GlassesStyle,
  type HairStyle,
  type OutfitId,
  type OutfitStyle,
  type WeaponId,
} from '../player/PlayerLoadout';
import {
  formatMoney,
  SHOPS,
  type ShopId,
  type ShopItemDef,
} from '../player/ShopCatalog';
import type { NewsTvSegmentInfo } from '../world/NewsTvController';
import { getRequiredElement, hexToCss } from './domUtils';
import {
  buildShopItemViews,
  buildWeaponCardViews,
  type EconomySnapshot,
} from './menuViewModels';

export type { EconomySnapshot };

export type SafeSpaceMode = 'none' | 'wardrobe' | 'weapons' | 'shop' | 'tv';
type WardrobeTab = 'presets' | 'customize';

export interface SafeSpaceUiCallbacks {
  onSelectOutfit: (id: OutfitId) => void;
  onUpdateAppearance: (patch: Partial<CharacterAppearance>) => void;
  onRotateAvatar: (deltaYaw: number) => void;
  onSelectOrBuyWeapon: (id: WeaponId) => EconomySnapshot | null;
  onBuyWeaponAmmo: (id: WeaponId) => EconomySnapshot | null;
  onBuyShopItem: (shopId: ShopId, item: ShopItemDef) => EconomySnapshot | null;
  onTvPrev: () => void;
  onTvNext: () => void;
  onClose: () => void;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Manages the 1980s neon Safe Space UI panels (Wardrobe + Live Mirror Character Configurator,
 * Weapons Cabinet, GTA News TV remote bar, and Save Toast notification).
 */
export class SafeSpaceUi {
  private readonly panelEl: HTMLElement;
  private readonly panelTitleEl: HTMLElement;
  private readonly panelSubtitleEl: HTMLElement;
  private readonly panelBodyEl: HTMLElement;
  private readonly panelFooterEl: HTMLElement;
  private readonly tvBarEl: HTMLElement;
  private readonly tvTitleEl: HTMLElement;
  private readonly tvSubtitleEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  private mode: SafeSpaceMode = 'none';
  private wardrobeTab: WardrobeTab = 'presets';
  private activeLocationLabel = 'Zimmer 301';
  private currentAppearance: CharacterAppearance = appearanceFromOutfit('ocean-classic');
  private toastTimeout: number | null = null;
  private readonly abortController = new AbortController();

  constructor(private readonly callbacks: SafeSpaceUiCallbacks) {
    this.panelEl = this.getEl('safespace-panel');
    this.panelTitleEl = this.getEl('safespace-panel-title');
    this.panelSubtitleEl = this.getEl('safespace-panel-subtitle');
    this.panelBodyEl = this.getEl('safespace-panel-body');
    this.panelFooterEl = this.getEl('safespace-panel-footer');
    this.tvBarEl = this.getEl('safespace-tv-bar');
    this.tvTitleEl = this.getEl('safespace-tv-title');
    this.tvSubtitleEl = this.getEl('safespace-tv-subtitle');
    this.toastEl = this.getEl('safespace-toast');

    const { signal } = this.abortController;
    this.getEl('safespace-panel-close').addEventListener('click', () => this.callbacks.onClose(), {
      signal,
    });
    this.getEl('safespace-tv-prev').addEventListener('click', () => this.callbacks.onTvPrev(), {
      signal,
    });
    this.getEl('safespace-tv-next').addEventListener('click', () => this.callbacks.onTvNext(), {
      signal,
    });
    this.getEl('safespace-tv-close').addEventListener('click', () => this.callbacks.onClose(), {
      signal,
    });
  }

  public dispose(): void {
    this.abortController.abort();
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
    this.panelBodyEl.innerHTML = '';
    this.panelFooterEl.innerHTML = '';
  }

  private getEl(id: string): HTMLElement {
    return getRequiredElement(id, 'Safe-Space');
  }

  public getMode(): SafeSpaceMode {
    return this.mode;
  }

  public isOpen(): boolean {
    return this.mode !== 'none';
  }

  public openWardrobe(currentAppearance: CharacterAppearance, locationLabel = 'Zimmer 301'): void {
    this.mode = 'wardrobe';
    this.activeLocationLabel = locationLabel;
    this.currentAppearance = { ...currentAppearance };
    this.tvBarEl.classList.add('hidden');
    this.panelEl.classList.remove('hidden');
    this.panelTitleEl.textContent = 'KLEIDERSCHRANK & SPIEGEL';
    this.panelSubtitleEl.textContent = `${locationLabel} · Live-Charakter-Konfigurator`;
    this.renderWardrobe();
  }

  public openWeapons(snapshot: EconomySnapshot, locationLabel = 'Zimmer 301'): void {
    this.mode = 'weapons';
    this.activeLocationLabel = locationLabel;
    this.tvBarEl.classList.add('hidden');
    this.panelEl.classList.remove('hidden');
    this.panelTitleEl.textContent = 'WAFFENSCHRANK & ARSENAL';
    this.panelSubtitleEl.textContent = `${locationLabel} · Bargeld: ${formatMoney(snapshot.money)}`;
    this.renderWeapons(snapshot);
  }

  public openShop(shopId: ShopId, snapshot: EconomySnapshot): void {
    const shop = SHOPS[shopId];
    this.mode = 'shop';
    this.tvBarEl.classList.add('hidden');
    this.panelEl.classList.remove('hidden');
    this.panelTitleEl.textContent = shop.title;
    this.panelSubtitleEl.textContent = `${shop.subtitle} · Bargeld: ${formatMoney(snapshot.money)}`;
    this.renderShop(shopId, snapshot);
  }

  public openTv(segment: NewsTvSegmentInfo): void {
    this.mode = 'tv';
    this.panelEl.classList.add('hidden');
    this.tvBarEl.classList.remove('hidden');
    this.updateTvSegment(segment);
  }

  public updateTvSegment(segment: NewsTvSegmentInfo): void {
    this.tvTitleEl.textContent = segment.title;
    this.tvSubtitleEl.textContent = segment.subtitle;
  }

  public close(): void {
    this.mode = 'none';
    this.panelEl.classList.add('hidden');
    this.tvBarEl.classList.add('hidden');
  }

  public showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimeout = null;
    }, 6400);
  }

  private applyPatch(patch: Partial<CharacterAppearance>): void {
    this.currentAppearance = {
      ...this.currentAppearance,
      ...patch,
      presetId: patch.presetId ?? 'custom',
    };
    this.callbacks.onUpdateAppearance(patch);
    this.renderWardrobe();
  }

  private renderWardrobe(): void {
    this.panelBodyEl.innerHTML = '';

    // Mode tabs: Outfits (Presets) | Anpassen (Konfigurator)
    const tabBar = document.createElement('div');
    tabBar.className = 'ss-tab-bar';

    const makeTab = (tab: WardrobeTab, label: string): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ss-tab-btn${this.wardrobeTab === tab ? ' is-active' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.wardrobeTab = tab;
        this.renderWardrobe();
      });
      return btn;
    };

    tabBar.append(makeTab('presets', '80s Outfits'), makeTab('customize', 'Konfigurator'));
    this.panelBodyEl.append(tabBar);

    if (this.wardrobeTab === 'presets') {
      this.renderPresetsList();
    } else {
      this.renderCustomizer();
    }

    // Mirror rotation controls + Done button
    this.panelFooterEl.innerHTML = '';

    const rotRow = document.createElement('div');
    rotRow.className = 'ss-rot-row';

    const rotLeft = document.createElement('button');
    rotLeft.type = 'button';
    rotLeft.className = 'ss-secondary-btn';
    rotLeft.textContent = '↺ Links drehen [A]';
    rotLeft.addEventListener('click', () => this.callbacks.onRotateAvatar(-0.55));

    const rotRight = document.createElement('button');
    rotRight.type = 'button';
    rotRight.className = 'ss-secondary-btn';
    rotRight.textContent = '↻ Rechts drehen [D]';
    rotRight.addEventListener('click', () => this.callbacks.onRotateAvatar(0.55));

    rotRow.append(rotLeft, rotRight);

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'ss-primary-btn';
    doneBtn.textContent = 'Übernehmen & Schließen [Esc]';
    doneBtn.addEventListener('click', () => this.callbacks.onClose());

    this.panelFooterEl.append(rotRow, doneBtn);
  }

  private renderPresetsList(): void {
    const activeId = this.currentAppearance.presetId;

    for (const outfit of OUTFITS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ss-item-card${outfit.id === activeId ? ' is-active' : ''}`;

      const swatch = document.createElement('div');
      swatch.className = 'ss-swatch';
      swatch.style.background = `linear-gradient(135deg, ${outfit.swatchPrimary} 52%, ${outfit.swatchSecondary} 52%)`;

      const textWrap = document.createElement('div');
      textWrap.className = 'ss-item-text';

      const nameEl = document.createElement('div');
      nameEl.className = 'ss-item-name';
      nameEl.textContent = outfit.name;

      const subEl = document.createElement('div');
      subEl.className = 'ss-item-sub';
      subEl.textContent = outfit.subtitle;

      textWrap.append(nameEl, subEl);
      btn.append(swatch, textWrap);

      if (outfit.id === activeId) {
        const tag = document.createElement('span');
        tag.className = 'ss-active-tag';
        tag.textContent = 'AKTIV';
        btn.append(tag);
      }

      btn.addEventListener('click', () => {
        this.currentAppearance = appearanceFromOutfit(outfit.id);
        this.callbacks.onSelectOutfit(outfit.id);
        this.renderWardrobe();
      });

      this.panelBodyEl.append(btn);
    }
  }

  private renderCustomizer(): void {
    const a = this.currentAppearance;

    // 0. Geschlecht (Männlich / Weiblich)
    this.appendChoiceGroup<BodyType>(
      'Charakter-Typ',
      [
        { value: 'male', label: 'Männlich' },
        { value: 'female', label: 'Weiblich' },
      ],
      a.bodyType,
      (val) => {
        if (val === a.bodyType) return;
        const maleHairs: HairStyle[] = ['swept80s', 'mullet', 'slickback', 'short'];
        const femaleHairs: HairStyle[] = ['longWaves', 'ponytail', 'bob80s'];
        if (val === 'female') {
          this.applyPatch({
            bodyType: 'female',
            beardStyle: 'none',
            hairStyle: maleHairs.includes(a.hairStyle) ? 'longWaves' : a.hairStyle,
          });
        } else {
          this.applyPatch({
            bodyType: 'male',
            hairStyle: femaleHairs.includes(a.hairStyle) ? 'swept80s' : a.hairStyle,
          });
        }
      }
    );

    // 1. Schnitt (Blazer / Strand-Hemd)
    this.appendChoiceGroup<OutfitStyle>(
      'Oberteil-Schnitt',
      [
        { value: 'blazer', label: '80s Blazer' },
        { value: 'shirt', label: 'Strand-Hemd' },
      ],
      a.outfitStyle,
      (val) => this.applyPatch({ outfitStyle: val })
    );

    // 1b. Stoff-Muster (Leinen / 80s-Streifen / Miami-Palmen / Verschmutzt)
    this.appendChoiceGroup<FabricPattern>(
      'Stoff-Muster',
      [
        { value: 'solid', label: 'Leinen' },
        { value: 'stripes', label: '80s-Streifen' },
        { value: 'tropical', label: 'Palmen' },
        { value: 'dirty', label: 'Verschmutzt' },
      ],
      a.fabricPattern,
      (val) => this.applyPatch({ fabricPattern: val })
    );

    // 2. Frisur (alle 80s-Styles verfügbar)
    this.appendChoiceGroup<HairStyle>(
      'Frisur',
      [
        { value: 'messy', label: 'Zerzaust' },
        { value: 'swept80s', label: 'Miami Wave' },
        { value: 'mullet', label: 'Vokuhila' },
        { value: 'slickback', label: 'Slickback' },
        { value: 'short', label: 'Kurzhaar' },
        { value: 'longWaves', label: '80s Wellen' },
        { value: 'ponytail', label: 'Pferdeschwanz' },
        { value: 'bob80s', label: '80s Bob' },
      ],
      a.hairStyle,
      (val) => this.applyPatch({ hairStyle: val })
    );

    // 3. Brille
    this.appendChoiceGroup<GlassesStyle>(
      'Sonnenbrille',
      [
        { value: 'wayfarer', label: 'Wayfarer' },
        { value: 'aviator', label: 'Pilotenbrille' },
        { value: 'none', label: 'Keine' },
      ],
      a.glassesStyle,
      (val) => this.applyPatch({ glassesStyle: val })
    );

    // 4. Bart (bei Männlich)
    if (a.bodyType === 'male') {
      this.appendChoiceGroup<BeardStyle>(
        'Bart',
        [
          { value: 'none', label: 'Glatt' },
          { value: 'stubble', label: '3-Tage' },
          { value: 'mustache', label: 'Schnauzer' },
          { value: 'full', label: 'Vollbart' },
        ],
        a.beardStyle,
        (val) => this.applyPatch({ beardStyle: val })
      );
    }

    // 5. Extras (Basecap & Gold-Uhr)
    const extrasGroup = document.createElement('div');
    extrasGroup.className = 'ss-cfg-group';
    const extrasLabel = document.createElement('div');
    extrasLabel.className = 'ss-cfg-label';
    extrasLabel.textContent = 'Accessoires';

    const extrasRow = document.createElement('div');
    extrasRow.className = 'ss-chip-grid';

    const capBtn = document.createElement('button');
    capBtn.type = 'button';
    capBtn.className = `ss-chip-btn${a.hasCap ? ' is-active' : ''}`;
    capBtn.textContent = a.hasCap ? 'Basecap: An' : 'Basecap: Aus';
    capBtn.addEventListener('click', () => this.applyPatch({ hasCap: !a.hasCap }));

    const watchBtn = document.createElement('button');
    watchBtn.type = 'button';
    watchBtn.className = `ss-chip-btn${a.hasWatch ? ' is-active' : ''}`;
    watchBtn.textContent = a.hasWatch ? 'Gold-Uhr: An' : 'Gold-Uhr: Aus';
    watchBtn.addEventListener('click', () => this.applyPatch({ hasWatch: !a.hasWatch }));

    extrasRow.append(capBtn, watchBtn);
    extrasGroup.append(extrasLabel, extrasRow);
    this.panelBodyEl.append(extrasGroup);

    // 6. Farbpaletten
    this.appendSwatchGroup(
      a.outfitStyle === 'blazer' ? 'Blazer-Farbe' : 'Hemd-Farbe',
      SHIRT_COLOR_SWATCHES,
      a.shirtHex,
      (hex) => this.applyPatch({ shirtHex: hex })
    );
    this.appendSwatchGroup('Innen-Shirt & Akzent', TEE_COLOR_SWATCHES, a.innerTeeHex, (hex) =>
      this.applyPatch({ innerTeeHex: hex })
    );
    this.appendSwatchGroup('Hose', PANTS_COLOR_SWATCHES, a.pantsHex, (hex) =>
      this.applyPatch({ pantsHex: hex })
    );
    this.appendSwatchGroup('Sneaker', SHOE_COLOR_SWATCHES, a.shoeHex, (hex) =>
      this.applyPatch({ shoeHex: hex })
    );
    this.appendSwatchGroup('Haarfarbe', HAIR_COLOR_SWATCHES, a.hairHex, (hex) =>
      this.applyPatch({ hairHex: hex })
    );
    this.appendSwatchGroup('Hautton', SKIN_COLOR_SWATCHES, a.skinHex, (hex) =>
      this.applyPatch({ skinHex: hex })
    );

    // Randomize 80s Look button
    const randBtn = document.createElement('button');
    randBtn.type = 'button';
    randBtn.className = 'ss-secondary-btn ss-random-btn';
    randBtn.textContent = '🎲 Zufälliger 80s-Look';
    randBtn.addEventListener('click', () => {
      const styles: OutfitStyle[] = ['blazer', 'shirt'];
      const patterns: FabricPattern[] = ['solid', 'stripes', 'tropical'];
      const hairs: HairStyle[] =
        a.bodyType === 'female'
          ? ['longWaves', 'ponytail', 'bob80s', 'short']
          : ['swept80s', 'mullet', 'slickback', 'short'];
      const glasses: GlassesStyle[] = ['wayfarer', 'aviator', 'none'];
      const beards: BeardStyle[] =
        a.bodyType === 'female' ? ['none'] : ['none', 'stubble', 'mustache', 'full'];
      this.applyPatch({
        presetId: 'custom',
        outfitStyle: pickRandom(styles),
        fabricPattern: pickRandom(patterns),
        hairStyle: pickRandom(hairs),
        glassesStyle: pickRandom(glasses),
        beardStyle: pickRandom(beards),
        hasCap: Math.random() < 0.25,
        hasWatch: Math.random() < 0.75,
        shirtHex: pickRandom(SHIRT_COLOR_SWATCHES).hex,
        innerTeeHex: pickRandom(TEE_COLOR_SWATCHES).hex,
        pantsHex: pickRandom(PANTS_COLOR_SWATCHES).hex,
        shoeHex: pickRandom(SHOE_COLOR_SWATCHES).hex,
        hairHex: pickRandom(HAIR_COLOR_SWATCHES).hex,
        skinHex: pickRandom(SKIN_COLOR_SWATCHES).hex,
      });
    });
    this.panelBodyEl.append(randBtn);
  }

  private appendChoiceGroup<T extends string>(
    label: string,
    options: ReadonlyArray<{ value: T; label: string }>,
    activeValue: T,
    onSelect: (val: T) => void
  ): void {
    const group = document.createElement('div');
    group.className = 'ss-cfg-group';

    const lbl = document.createElement('div');
    lbl.className = 'ss-cfg-label';
    lbl.textContent = label;

    const row = document.createElement('div');
    row.className = 'ss-chip-grid';

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ss-chip-btn${opt.value === activeValue ? ' is-active' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => onSelect(opt.value));
      row.append(btn);
    }

    group.append(lbl, row);
    this.panelBodyEl.append(group);
  }

  private appendSwatchGroup(
    label: string,
    swatches: readonly ColorSwatchOption[],
    activeHex: number,
    onSelect: (hex: number) => void
  ): void {
    const group = document.createElement('div');
    group.className = 'ss-cfg-group';

    const lbl = document.createElement('div');
    lbl.className = 'ss-cfg-label';
    lbl.textContent = label;

    const row = document.createElement('div');
    row.className = 'ss-swatch-row';

    for (const sw of swatches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ss-color-dot${sw.hex === activeHex ? ' is-active' : ''}`;
      btn.style.backgroundColor = hexToCss(sw.hex);
      btn.title = sw.label;
      btn.setAttribute('aria-label', `${label}: ${sw.label}`);
      btn.addEventListener('click', () => onSelect(sw.hex));
      row.append(btn);
    }

    group.append(lbl, row);
    this.panelBodyEl.append(group);
  }

  private renderWeapons(snapshot: EconomySnapshot): void {
    this.panelSubtitleEl.textContent = `${this.activeLocationLabel} · Bargeld: ${formatMoney(snapshot.money)}`;
    this.panelBodyEl.innerHTML = '';

    const cashBanner = document.createElement('div');
    cashBanner.className = 'ss-cash-banner';
    cashBanner.innerHTML = `<span>Verfügbares Bargeld</span><strong>${formatMoney(snapshot.money)}</strong>`;
    this.panelBodyEl.append(cashBanner);

    for (const view of buildWeaponCardViews(snapshot)) {
      const { weapon } = view;

      const card = document.createElement('div');
      card.className = `ss-item-card ss-weapon-card${view.isActive ? ' is-active' : ''}${view.mainActionDisabled ? ' is-locked' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'ss-weapon-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'ss-item-name';
      nameEl.textContent = weapon.name;

      const catEl = document.createElement('span');
      catEl.className = 'ss-cat-pill';
      catEl.textContent = view.domPillText;

      topRow.append(nameEl, catEl);

      const descEl = document.createElement('div');
      descEl.className = 'ss-item-sub';
      descEl.textContent = weapon.description;

      const statsEl = document.createElement('div');
      statsEl.className = 'ss-stats';
      statsEl.append(
        this.makeStatBar('Schaden', weapon.damage),
        this.makeStatBar('Feuerrate', weapon.fireRate),
        this.makeStatBar('Reichweite', weapon.range)
      );

      const actionRow = document.createElement('div');
      actionRow.className = 'ss-weapon-actions';

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = `ss-secondary-btn ss-action-flex${view.isActive ? ' is-equipped' : ''}`;
      mainBtn.textContent = view.domMainActionLabel;
      mainBtn.disabled = view.mainActionDisabled;
      mainBtn.addEventListener('click', () => {
        const next = this.callbacks.onSelectOrBuyWeapon(weapon.id);
        if (next) this.renderWeapons(next);
      });
      actionRow.append(mainBtn);

      if (view.canBuyAmmo) {
        const ammoBtn = document.createElement('button');
        ammoBtn.type = 'button';
        ammoBtn.className = 'ss-secondary-btn ss-ammo-btn';
        ammoBtn.textContent = `+${weapon.ammoPackSize} Schuss (${view.ammoPriceFormatted})`;
        ammoBtn.disabled = !view.canAffordAmmo;
        ammoBtn.addEventListener('click', () => {
          const next = this.callbacks.onBuyWeaponAmmo(weapon.id);
          if (next) this.renderWeapons(next);
        });
        actionRow.append(ammoBtn);
      }

      card.append(topRow, descEl, statsEl, actionRow);
      this.panelBodyEl.append(card);
    }

    this.panelFooterEl.innerHTML = '';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'ss-primary-btn';
    doneBtn.textContent = 'Schließen [Esc]';
    doneBtn.addEventListener('click', () => this.callbacks.onClose());
    this.panelFooterEl.append(doneBtn);
  }

  private renderShop(shopId: ShopId, snapshot: EconomySnapshot): void {
    const shop = SHOPS[shopId];
    this.panelSubtitleEl.textContent = `${shop.subtitle} · Bargeld: ${formatMoney(snapshot.money)}`;
    this.panelBodyEl.innerHTML = '';

    const cashBanner = document.createElement('div');
    cashBanner.className = 'ss-cash-banner';
    cashBanner.innerHTML = `<span>Bargeld · Energie ♥ ${Math.round(snapshot.health)}</span><strong>${formatMoney(snapshot.money)}</strong>`;
    this.panelBodyEl.append(cashBanner);

    for (const view of buildShopItemViews(shopId, snapshot)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ss-item-card ss-shop-card${view.disabled ? ' is-locked' : ''}`;
      btn.disabled = view.disabled;

      const textWrap = document.createElement('div');
      textWrap.className = 'ss-item-text';

      const nameEl = document.createElement('div');
      nameEl.className = 'ss-item-name';
      nameEl.textContent = view.displayName;

      const subEl = document.createElement('div');
      subEl.className = 'ss-item-sub';
      subEl.textContent = view.subtitle;

      textWrap.append(nameEl, subEl);

      const pricePill = document.createElement('span');
      pricePill.className = 'ss-price-pill';
      pricePill.textContent = view.badgeText;

      btn.append(textWrap, pricePill);
      btn.addEventListener('click', () => {
        const next = this.callbacks.onBuyShopItem(shopId, view.item);
        if (next) this.renderShop(shopId, next);
      });

      this.panelBodyEl.append(btn);
    }

    this.panelFooterEl.innerHTML = '';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'ss-primary-btn';
    doneBtn.textContent = 'Laden verlassen [Esc]';
    doneBtn.addEventListener('click', () => this.callbacks.onClose());
    this.panelFooterEl.append(doneBtn);
  }

  private makeStatBar(label: string, value: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'ss-stat-row';

    const lbl = document.createElement('span');
    lbl.className = 'ss-stat-label';
    lbl.textContent = label;

    const track = document.createElement('div');
    track.className = 'ss-stat-track';

    const fill = document.createElement('div');
    fill.className = 'ss-stat-fill';
    fill.style.width = `${Math.max(6, Math.min(100, value))}%`;

    track.append(fill);
    row.append(lbl, track);
    return row;
  }
}
