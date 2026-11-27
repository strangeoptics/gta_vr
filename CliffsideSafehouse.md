# CliffsideSafehouse.md — Südliche Felsküste, Küstenstraße & Cliffside Villa (3. Safehouse)

Vollständige Architektur-, Koordinaten- und Funktionsdokumentation der südlichen Küstenerweiterung und der **Cliffside Villa** in **PALM CITY '86**.  
Alle Module sind 100 % prozedural (Zero External Assets), auf Deutsch lokalisiert und strikt an die Engine-Leitplanken aus `AGENTS.md` gebunden (0 zusätzliche Three.js-Lichter, Bloom-Threshold `0.86`, Zero Hot-Loop Allocations, `npm run check:all` & `npm run audit:geometry`).

---

## 1. Systemübersicht & Modul-Landkarte

| Modul | Verantwortung |
| :--- | :--- |
| `src/world/cliffcoast/CliffCoastLayout.ts` | **Single Source of Truth** für alle Koordinaten, Straßenkurven/-höhen (`getCoastalRoadCenterX`, `getCoastalRoadHalfWidth`, `getCoastalRoadElevation`), Terrain-/Wasserhöhen (`getCliffCoastGroundHeight`, `getCliffCoastWaterSurfaceY`), Stellplätze, `CameraZoneVolume`s & `WorldZoneVolume`s |
| `src/world/cliffcoast/CliffCoastTextures.ts` | Gecachte prozedurale `CanvasTexture`s (`anisotropy <= 4`): geschichteter Küstenfels, Sichtbeton (*Board-Formed Concrete*), dunkles Ipe-/Teakholz, Travertin, Schiefer-Vorplatz, Carrara-Marmor, Maklerschild (*ROCA LUXURY ESTATES*) & 80s-Wandkunst |
| `src/world/cliffcoast/RockyCoastBuilder.ts` | Südliche Felsküste (`z = 242..626`), auslaufende Sandbucht, durchgehende Küstenstraße inkl. Tropfen-Wendeschleife (`z = 548..588`), Sichtbeton-Stützmauern, Verkehrsinsel mit Olivenbaum & Laterne, Leitplanken, Brandungsfelsen, Agaven/Chaparral & **2-Stufen-Distanz-LOD** |
| `src/world/cliffcoast/CliffVillaArchitecture.ts` | Zweistöckige Sichtbeton-/Glas-Architektur der Villa, Klippenfundamente, Vorplatz mit **4 markierten Stellplätzen**, Holzlamellen-Dachpergola, überdachte Lanai, Außentreppe ins 1. OG sowie animierte Pivot-Haustür, Seitentor & Gegensprechanlage |
| `src/world/cliffcoast/CliffVillaPoolDeck.ts` | Dunkles Teakholz-Sonnendeck, Cabana-Pergola mit Outdoor-Essplatz & Grill, **4 benutzbare Sonnenliegen**, animierte Beton-Feuerstelle, Eck-Lounge, 3 Küsten-Olivenbäume sowie **schwimmbarer Infinity-Pool** + integrierter **Whirlpool/Jacuzzi** |
| `src/world/cliffcoast/CliffVillaInterior.ts` | Begehbares Erdgeschoss (`CliffVillaGroundInterior`) & 1. Obergeschoss (`CliffVillaUpperInterior`): Schwebe-Treppe, Marmor-Küche & Hausbar, PCN-86-Heimkino, Büro mit Wandtresor & begehbarer Waffenkammer, Master Suite mit Speicherbett, Spa-Bad & Ankleide mit Echtzeit-Spiegel (`Reflector`) |
| `src/world/cliffcoast/CliffCoastDistrict.ts` | Orchestriert alle Submodule, steuert das Küsten-Distanz-LOD, Tür-/Tor-Animationen, Pool-/Feuer-VFX sowie das Raum-Gating für Spiegel und TV |
| `src/world/CityBuilder.ts` & `src/world/CityLayout.ts` | Weltgrenzen (`PLAYER_BOUNDS.maxZ = 606`, `VEHICLE_BOUNDS.maxZ = 590`), Ozean-Verlängerung (`oceanMaxZ = 780`), `PortalCuller`-Zonen (`cliff-villa-ground`, `cliff-villa-upper`), `world.cliffVilla` & `world.getWaterSurfaceY(x, z)` |
| `src/player/PlayerProfiles.ts` & `src/game/GameSession.ts` | Persistenz von `hasVillaKey: boolean` (`VILLA_RENT_PRICE = 5000`) und `savedVillaVehicles: SavedVillaVehicle[]` (bis zu 3 gespeicherte Vorplatz-Autos pro Profil-Slot) + Miet-Prüfung (`rentCliffVilla()`) |
| `src/vehicles/VehicleSystem.ts` & `src/engine/Physics.ts` | Exklusiver **Stinger GT '86** (`car-villa-stinger`, `requiresVillaKey: true`), Fahrzeug-Speicherung auf dem Vorplatz (`captureVillaParkedVehicles` / `applyVillaSavedVehicles`), höhenrelative Fahrzeug-Kollision (`vehicleY`) & sanfte Straßenneigungs-Anpassung (Pitch + Bergab-Haftung) |
| `src/player/PlayerController.ts` | Schwimm-Physik auf beliebiger Wasserhöhe via `world.getWaterSurfaceY(x, z)` (erlaubt nahtloses Schwimmen im erhöhten Infinity-Pool auf Desktop & in VR) |
| `src/game/MenuCoordinator.ts` & `src/ui/SafeSpaceUi.ts` | Multi-Safehouse-Unterstützung mit dynamischen Standort-Untertiteln (`Cliffside Villa` vs. `Zimmer 301`), eigenen Showcase-Kamera-Presets und getrennter TV-Instanzsteuerung für Desktop & Quest 3 VR (`VrMenuPanel`) |
| `src/police/WantedSystem.ts` | Fahndungs-Schutz (`cleared_safespace` nach `2.5 s`) und Schusswaffen-Abschirmung in allen Innenräumen der Cliffside Villa |
| `src/vehicles/VesselSystem.ts` & `src/hud/Minimap.ts` | Erweiterte Schifffahrtsgrenze entlang der Felsküste (`z <= 620`) sowie Kartendarstellung von Felsküste, Küstenstraße, Wendeschleife, Villa, Infinity-Pool und Safehouse-Icon (`⌂`) |

---

## 2. Koordinatensystem, Küstenverlauf & Höhenprofil

Maßstab: **`1 Einheit = 1 Meter`** (`+X` = Osten / Ozean, `-X` = Westen / Felshänge, `+Z` = Süden Richtung Kap).

### Küstenabschnitte von Nord nach Süd (`z ∈ [242, 626]`)
| Abschnitt | Z-Bereich | X-Bereich | Höhe (`Y`) | Beschreibung |
| :--- | :---: | :---: | :---: | :--- |
| **Promenaden-Bastion** | `242 .. 252` | `126 .. 142` | `0.22 m` | Südlicher Stein-Abschluss der Strandpromenade mit Brüstung |
| **Auslaufende Sandbucht** | `242 .. 308` | `132 .. 198→160` | `0.22 → -1.45 m` | *Palm Beach* verjüngt sich organisch in die geschichtete Felsküste |
| **Ansteigende Küstenstraße** | `242 .. 486` | `cx: 116 → 121 → 105.5` | `0.00 → 8.20 m` | Zweispurige Asphaltstraße (`15 m` breit ab `z = 290`), S-Kurve & sanfte Steigung (~3,5 %) |
| **Cliffside Villa Anwesen** | `488 .. 554` | `113 .. 153` | `8.22 .. 17.64 m` | **~300 m südlich vom Club Eclipse (`z = 204`)** in die Felskante gebaut |
| **Kap-Wendeschleife (Overlook)** | `548 .. 588` | `95 .. 127` (`cx = 111`) | `8.20 m` | `32 m` breite Tropfen-Wendeschleife mit bepflanzter Verkehrsinsel, Leitplanke & Aussichtsbank |
| **Südliches Felskap** | `588 .. 626` | `46 .. 165` | `-1.45 .. 22 m` | Geschlossener Felsrücken, der West- und Ostklippe im Meer zusammenführt |

### Exakte Gebäudemaße & Etagenhöhen der Villa (`CliffCoastLayout.ts`)
Um Z-Fighting und Shadow-Acne auszuschließen (`>= 0.08 m` Decken-/Plattenabstand, `receiveShadow = false` auf Innenplatten, Treppenstufen `<= 0.22 m`), gelten folgende feste Höhenkoten:

- **Küstenstraße vor der Villa:** `x ∈ [98.0, 113.0]`, `VILLA_ROAD_Y = 8.20 m` (`9.65 m` über `WATER_Y = -1.45`).
- **Schiefer-Vorplatz & 4 Stellplätze:** `x ∈ [113.0, 128.5]`, `z ∈ [488.0, 548.0]`, `VILLA_FORECOURT_Y = 8.22 m`.
- **Hauptgebäude (2 Etagen):** `x ∈ [128.5, 149.5]`, `z ∈ [492.0, 520.0]` (`21 m × 28 m`, Wandstärke `0.50 m`):
  - **Erdgeschoss:** Boden `VILLA_GF_Y = 8.38 m`, Decke `VILLA_GF_CEIL_Y = 12.68 m` (`4.30 m` lichte Höhe für 3rd-Person-Kamera).
  - **1. Obergeschoss (Master Suite):** Boden `VILLA_UF_Y = 13.00 m`, Decke `VILLA_UF_CEIL_Y = 17.10 m` (`4.10 m` lichte Höhe), Flachdach-Oberkante `VILLA_ROOF_TOP_Y = 17.64 m` mit zentralem **Holzlamellen-Oberlicht** (`x ∈ [136.2, 145.4], z ∈ [504.5, 514.5]`).
  - **Umlaufender 1.-OG-Panoramabalkon:** Ostseite bis `x = 152.2`, Südseite bis `z = 527.4` (mit rahmenloser Glasbrüstung und direkter Außentreppe zum Pooldeck).
- **Überdachte Naturstein-Lanai:** `x ∈ [128.5, 152.2]`, `z ∈ [520.0, 527.5]`, `VILLA_LANAI_Y = 8.36 m`.
- **Dunkles Teakholz-Sonnendeck:** `x ∈ [127.0, 140.0]`, `z ∈ [527.5, 551.5]`, `VILLA_DECK_Y = 8.38 m`.
- **Schwimmbarer Infinity-Pool & Whirlpool:** `x ∈ [140.0, 152.6]`, `z ∈ [527.5, 550.2]`, Wasserspiegel `VILLA_POOL_WATER_Y = 8.24 m`, Beckenboden `VILLA_POOL_FLOOR_Y = 6.72 m` (`1.52 m` Wassertiefe), integrierter **Jacuzzi** in der NO-Ecke (`x ∈ [145.6, 150.2], z ∈ [528.2, 532.8]`).

---

## 3. Safehouse-Progression, Miete (`$5.000`) & Fahrzeug-Speicherung

### Dreistufige Safehouse-Reihenfolge
1. **Safehouse #1 — Skid Row Zelt** (`$0`, Startpunkt)
2. **Safehouse #2 — Hotel Hedera, Zimmer 301** (`$500`, `session.hasHotelRoomKey`)
3. **Safehouse #3 — Cliffside Villa** (`$5.000`, `session.hasVillaKey`)

### Miet- & Türlogik (`GameSession.rentCliffVilla()` & `CliffVillaArchitecture.ts`)
- **Vor dem Mieten (`!hasVillaKey`):**
  - Küstenstraße, Wendeschleife und der gesamte **Vorplatz inkl. Parkplätzen** sind frei befahr- und begehbar; man kann durch die bodentiefen Glasfronten ins beleuchtete Haus schauen.
  - Die große Walnuss-Pivot-Haustür (`x = 128.5, z = 516.2`) und das seitliche Glas-Terrassentor zum Pooldeck (`x = 128.75, z = 523.6`) sind geschlossen und durch dynamische `AABB`-Collider (`frontDoorLockCollider`, `sideGateLockCollider`) blockiert.
  - Der auf Stellplatz 0 geparkte **Stinger GT '86** ist per elektronischer Wegfahrsperre gesichert.
- **Voraussetzung:** Besitzt der Spieler noch keinen Schlüssel für Zimmer 301 (`!hasHotelRoomKey`), lehnt das Maklerbüro Roca an der Gegensprechanlage die Vermietung mit entsprechendem Hinweis ab.
- **Nach dem Mieten (`$5.000`):**
  - `hasVillaKey = true` wird dauerhaft im aktiven Spielerprofil (`PlayerSlotSave`) gespeichert.
  - Haustür und Pooldeck-Tor schwingen sanft auf (Lock-Collider werden auf `y = -200` verschoben), das Maklerschild wechselt auf *„✓ PRIVATBESITZ · VERMIETET“* und der **Stinger GT '86** ist frei fahrbar.

### Parkplätze & Fahrzeug-Speicherung (`VILLA_PARKING_BAYS` & `savedVillaVehicles`)
Auf dem Vorplatz vor der Westfassade liegen 4 markierte Stellplätze (`x = 122.2`, `z = 494.5, 499.8, 505.1, 510.4`):
- **Stellplatz 0 (`z = 494.5`):** Stammplatz des champagner-silbernen **Stinger GT '86** (`id: 'car-villa-stinger'`).
- **Stellplätze 1–3 (`VILLA_SAVE_PARKING_BOUNDS`: `x ∈ [114.2, 127.8], z ∈ [490.0, 545.0]`):**
  - Beim Speichern (`session.persist(...)` im Jahr 1986) erfasst `vehicles.captureVillaParkedVehicles()` bis zu **3 auf dem Vorplatz abgestellte Fahrzeuge** (ausgenommen Fahrräder, zerstörte Wracks und der ohnehin dort beheimatete `car-villa-stinger`).
  - Gespeichert werden `vehicleId`, `x`, `z`, `yaw`, `health` sowie eine eventuelle *Pay 'n' Spray*-Umlackierung (`primaryPaintHex`).
  - Beim Spielstart und bei jedem Profilwechsel im ESC-Menü stellt `vehicles.applyVillaSavedVehicles(...)` diese Fahrzeuge exakt auf dem Vorplatz wieder her (und gibt ggf. deren KI-Verkehrsslots sauber frei).

---

## 4. Alle Interaktionen (`WorldInteractable`-Übersicht)

| Interactable-ID | Ort / Etage | Funktion (`[F]`) |
| :--- | :--- | :--- |
| `cliff-villa-intercom-rent` | Vorplatz / Haupteingang | Villa für `$5.000` mieten & aufschließen (`Roca Luxury Estates`) |
| `cliff-villa-poolgate-rent` | Seitentor zum Pooldeck | Statusanzeige bzw. Mieten der Villa am Terrassentor |
| `villa-kitchen-espresso-heal` | EG — Designer-Küche | Siebträger-Espresso & Hausbar → kostenlose Vollheilung (`♥ 100`) |
| `villa-kitchen-barstool` | EG — Kücheninsel | Hinsetzen an die Carrara-Marmor-Hausbar (`seat`) |
| `villa-home-theater-tv` | EG — Wohnlounge | Großer Rückprojektions-TV mit live **PCN 86 News** + Sprachausgabe |
| `villa-living-sofa-seat` | EG — Wohnlounge | Hinsetzen auf die cremefarbene Designer-Wohnlandschaft (`seat`) |
| `villa-study-wall-safe` | EG — Büro | Eingelassener Wandtresor → einmalig `+$750` Notgroschen (`cliff-villa-wall-safe`) |
| `villa-weapon-vault-open` | EG — Waffenkammer | Begehbarer Panzerglas-Waffenraum → Waffenschrank & Munitionskauf öffnen |
| `villa-master-save-bed` | 1. OG — Master Suite | Ausruhen (`♥ 100`) & Spielstand inkl. Vorplatz-Autos speichern |
| `villa-walkin-wardrobe-mirror` | 1. OG — Ankleide | Begehbarer Kleiderschrank & `Reflector`-Echtzeitspiegel (Outfits & Charakter-Editor) |
| `villa-balcony-seat-east` / `-south` | 1. OG — Panoramabalkon | 2 Loungesessel mit Ozean- bzw. Pool-/Klippenblick (`seat`) |
| `villa-lanai-sofa` | Außen — Überdachte Lanai | Weiße L-Outdoor-Lounge unter dem Balkonüberhang (`seat`) |
| `villa-sun-lounger-0..3` | Außen — Teak-Sonnendeck | 4 weiße Sonnenliegen direkt am Infinity-Pool (`seat`) |
| `villa-firepit-toggle` | Außen — Teak-Sonnendeck | Gas-Feuerstelle anzünden / wieder löschen (Piezo-Zündsound, Lavaglut & Flammen) |
| `villa-firepit-lounge` | Außen — Südspitze Deck | Große Eck-Sofalandschaft neben der Feuerstelle (`seat`) |
| `villa-jacuzzi-relax` | Außen — Infinity-Pool NO | Im Whirlpool sitzen (`seat`) + sofortige Vollheilung (`♥ 100`) |
| `cliff-stairs-mid-bench` | Steilküstentreppe — Mitte | Teak-Aussichtsbank auf der mittleren Klippenterrasse (`y = 3.90`, `seat`) |
| `villa-yacht-aft-lounge` | Privat-Yacht — Achterdeck | C-Lounge auf dem Achterdeck der *MY Cliffside Horizon* (`seat`) |
| `villa-yacht-bow-lounge` | Privat-Yacht — Bugdeck | Bug-Sonnenlounge mit Liegen auf der *MY Cliffside Horizon* (`seat`) |
| `villa-yacht-flybridge-seat` | Privat-Yacht — Flybridge | Sonnenliege auf dem Oberdeck neben Whirlpool & Steuerstand (`seat`) |
| `vessel-villa-horizon` | Privater Bootssteg (`x = 180.5`) | 32 m Tri-Deck Luxusyacht *MY Cliffside Horizon* — komplett begehbar & per `[F]` fahrbar |
| `cape-overlook-bench` | Südende Küstenstraße | Steinbank am Kap-Aussichtspunkt (`z = 577.5`) mit Blick aufs Meer (`seat`) |

---

## 5. VR-Performance-, Chunking- & Geometrie-Regeln (Pflicht bei Änderungen!)

Beim Weiterentwickeln der Villa oder der Felsküste müssen folgende Architektur-Garantien erhalten bleiben:

1. **2-Stufen-Distanz-LOD der Felsküste (`COAST_LOD_NEAR_Z = 115`):**
   - Am Innenstadt-Hotspot *Ocean Drive Mitte (`z = -10`)* liegt das globale VR-Dreiecksbudget bereits bei `~338.8k / 345k`.
   - Deshalb hängen das detaillierte Küstenterrain, die Villen-Außenhülle und das Pooldeck unter `rockyCoast.nearGroup` (aktiv ab `playerPos.z >= 115`), während nördlich davon nur `RockyCoast:FarSilhouette` (`< 650` Dreiecke, markiert mit `markAuditSkip`) sichtbar ist.
   - `world.setForceAllVisible(true)` schaltet über `cliffCoast.setForceAllVisible(true)` zwingend das volle Detailmodell für `renderer.compile()` und `GeometryAuditor` frei.
2. **Portal-Culling & Raum-Gating:**
   - Alle Innenraummöbel müssen in `groundInteriorGroup` (`cliff-villa-ground`, Sichtradius `64 m`) oder `upperInteriorGroup` (`cliff-villa-upper`, Sichtradius `46 m` bzw. `68 m` auf OG-Höhe) liegen.
   - Der WebGL-`Reflector`-Spiegel (`512×512`) darf **nur** `visible = true` sein, solange sich der Spieler im 1. OG der Villa befindet (`inUpperFloor`), und der `NewsTvController` zeichnet nur im EG (`inGroundLounge`).
   - Jeder neue `WorldBuilder` **muss** mit `wb.flush()` abgeschlossen werden (`<= 65` unbatchte direkte `Mesh`-Kinder pro Gruppe).
3. **Vite-Chunk-Architektur (`vite.config.ts`):**
   - `CliffCoastLayout.ts` liegt zusammen mit `CityLayout.ts`, `Textures.ts`, `NewsTvController.ts` und `PlayerLoadout.ts` im Basis-Chunk `'world-kit'`.
   - Alle übrigen Dateien unter `src/world/cliffcoast/` bilden den eigenen Chunk `'world-cliffcoast'`.
   - **Wichtig:** Dateien in `src/world/cliffcoast/` dürfen **keine** Module aus dem Haupt-`'world'`-Chunk (wie `CityBuilder.ts` oder andere Stadtbezirke) importieren, damit keine Rollup-*Circular-Chunk*-Warnung entsteht!
4. **Licht- & Geometrie-Disziplin:**
   - **0 neue Three.js-Lichter** (`PointLight`, `SpotLight` etc. sind außerhalb von `CityBuilder.ts` verboten). Stimmung entsteht über warm selbstleuchtende Oberflächen (`emissiveIntensity <= 0.35`) und schmale LED-Vouten / Flammen / Pollerleuchten (`emissiveIntensity > 1.0`).
   - Nach jeder Änderung immer ausführen:
     ```bash
     npm run check:all
     node scripts/audit-geometry.mjs | Select-String -Pattern "CliffVilla|Villa|RockyCoast|Felsküste|Küstenstraße"
     ```
     Beide Kommandos müssen mit **0 Fehlern, 0 Warnungen und 0 Geometrie-Findings** durchlaufen.

---

## 6. Anknüpfungspunkte für zukünftige Features

- **Privater Bootsanleger / Felsen-Treppe zum Meer:** Serpentine oder Fels-Aufzug von der Südseite des Sonnendecks (`z ≈ 550`) hinunter auf eine kleine Beton-Mole (`x ≈ 166, y = -0.8 m`) mit eigenem Schnellboot/Jet-Ski (`DrivableVesselSpec` in `VesselSystem.ts`).
- **Geschlossene Luxus-Doppelgarage oder Helipad:** Erweiterung am nördlichen Felshang des Vorplatzes (`z ≈ 476..488`) mit automatischem Sektionaltor oder Klippen-Helipad.
- **Belebtes Anwesen nach dem Kauf:** Optionale Personal-/Gäste-NPCs (Pool-Party, Butler an der Hausbar, privater Sicherheitsdienst am Eingang) über `CharacterFactory.ts` (`if (!rig.shouldAnimateJoints) continue;`).
- **Exklusive VIP-Aufträge / Heist-Planungsraum:** Interaktives Planungsboard im Büro neben der Waffenkammer (`x ≈ 134, z ≈ 499`) für hochdotierte Missionen ab Safehouse-Stufe 3.
