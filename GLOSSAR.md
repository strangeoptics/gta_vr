# GLOSSAR — PALM CITY '86

Gemeinsames Vokabular für Mensch & Coding-Agent. Wenn du diese Begriffe in Prompts verwendest, ist ohne Rückfragen klar, **welcher Ort, welches Objekt und welches System** gemeint ist.

---

## 1. Richtungen & Maßstab
- **Maßstab:** `1 Einheit = 1 Meter` (GTA-6-Küstenmaßstab).
- **Osten (`+X`):** Richtung Strandpromenade → Strand → Meer.
- **Westen (`-X`):** Richtung Stadtinneres / westliche Randstraße.
- **Norden (`-Z`):** Richtung *Sunset Plaza* / *Hotel Palmera*.
- **Süden (`+Z`):** Richtung *Coral Suites* / *Ocean Club*.
- **Höhe (`+Y`):** `y = 0` ist Straßenniveau, Gehwege `y = 0.18`, Promenade `y = 0.22`, Meeresspiegel `y = -1.45`.

---

## 2. Zonen & Straßen (`CityLayout.ts`)

| Begriff (Prompt) | Beschreibung | Bereich / Konstante |
| :--- | :--- | :--- |
| **Stadtnetz / 2×2-Raster** | Gesamter befahrbarer Stadtbereich mit 4 Blöcken und 3×3 Straßenkreuzungen | `x, z ∈ [-126, 126]` |
| **Ocean Drive** | Östliche Hauptstraße direkt neben der Strandpromenade (Parkplatz der Sportwagen) | `x ∈ [106, 126]` (`ROAD_WIDTH = 20`) |
| **Sunset Boulevard** | Zentrale Ost-West-Achse zwischen den nördlichen und südlichen Blöcken | `z ∈ [-10, 10]` |
| **Zentrale Nord-Süd-Straße** | Mittlere Straße zwischen West- und Ost-Blöcken | `x ∈ [-10, 10]` |
| **Strandpromenade / Boardwalk** | Erhöhte Fußgängerpromenade östlich des Ocean Drive mit Palmen, Laternen & Bänken | `x ∈ [126, 142]`, `y = 0.22` |
| **Ufermauer / Seawall** | Niedrige Mauer am Ostrand der Promenade mit 5 begehbaren **Stranddurchgängen** | `x = 142`, Öffnungen bei `z = -84, -42, 0, 42, 84` |
| **Palm Beach / Strand** | Sandstrand bis zur Wasserlinie; geht südlich des Club-Viertels (`z > 242`) in eine Felsenbucht über | `x ∈ [142, 198]` |
| **Küstenstraße / Cliff Drive** | Ansteigende, geschwungene Küstenstraße entlang der südlichen Steilküste bis zur Kap-Wendeschleife | `z ∈ [242, 590]`, `y = 0 → 8.20` |
| **Wasserlinie / Ozean** | Übergang Sand/Felsküste → animierter Abend-Ozean-Shader | `WATERLINE_X = 198` (Klippen `≈ 160`), `WATER_Y = -1.45` |

---

## 3. Die 4 Stadtblöcke (`DEFAULT_BLOCKS`)
Jeder Block ist **`96 m × 96 m`** groß (`BLOCK_SIZE = 96`), umgeben von `5 m` breiten Gehwegen, mit ca. `5 m` breiten begehbaren **Gassen** zwischen den Gebäuden.

| Block-Name | Position (Raster) | Lage | Besonderheit |
| :--- | :--- | :--- | :--- |
| **Block NW — Sunset Plaza** | `col: 0, row: 0` | Nordwest (`-58, -58`) | **Sunset Parkhaus '86** (NW-Ecke, 4 Ebenen + Kurier-Auftrag), **Pay 'n' Spray** (SW-Ecke), Art-Deco-Gebäude (*NEON BAY*) |
| **Block NE — Hotel Palmera** | `col: 1, row: 0` | Nordost (`+58, -58`) | Direkt am Ocean Drive; enthält das **HEDERA Hero-Hotel** an der SO-Ecke |
| **Block SW — Coral Suites** | `col: 0, row: 1` | Südwest (`-58, +58`) | Art-Deco-Gebäude (*CORAL SUITES*), **PCPD-Polizeiwache** (NO-Ecke) & begehbare Neon-Arcade **Pixel Palace '86** (SO-Ecke) |
| **Block SE — Ocean Club** | `col: 1, row: 1` | Südost (`+58, +58`) | Direkt am Ocean Drive; **Ladenzeile (Storefront-Block)** an der NO-Ecke (*Bazooka Imbiss*, *Smoke on the Water*, *24/7 Kiosk*) + *MIAMI STAR* |

- **Reservierter Block (`reserved: true`):** Hält einen Block frei (nur Gehweg-Platte), um dort später ein eigenes Hero-Gebäude oder einen begehbaren Innenraum einzubauen.

---

## 4. Markante Orte & Bauwerke (Landmarks)
- **HEDERA-Hotel (`ArtDecoHotel.ts`):** 7-stöckiges türkis-cremefarbenes Art-Deco-Hero-Hotel an der SO-Ecke von Block NE (`x ≈ 78, z ≈ -31.5`), Front Richtung Ocean Drive (`+X`), mit **begehbarer Café-Terrasse**, gelber **HEDERA-Markise**, Bistro-Tischen, zwei hohen Fächerpalmen, **nahtlos begehbarer Art-Deco-Hotel-Lobby** (`Hotel Hedera — Lobby`, Rezeption, Cocktailbar *HEDERA LOUNGE*, Aufzüge) sowie funktionierendem **Aufzug (`[F]`) in den 3. Stock** (zentraler **Mittel-Flur** mit 4 begehbaren Zimmern: **Zimmer 301** als privater **Safe Space**, **Zimmer 302** mit Meerblick, **Zimmer 303 & 304** zur Stadtseite).
- **Safe Space / Zimmer 301 (`SafeSpaceRoom.ts`, `NewsTvController.ts`, `SafeSpaceUi.ts`):** Privates Spieler-Apartment im 3. Stock des HEDERA-Hotels (`Hotel Hedera — Safe Space (301)`) mit **Kleiderschrank & Echtzeit-Spiegel** (6 Outfits + 360°-Drehung), **Waffenschrank** (5 prozedurale 3D-Waffen + Unbewaffnet), **Retro-Fernseher** mit animiertem GTA-Nachrichtensender **PCN 86 — PALM CITY NEWS** (5 rotierende Segmente + Eilmeldungs-Ticker, per `[F]` im TV-Modus umschaltbar) sowie **Speicherbett** (`[F]`, speichert Outfit & Waffe im `localStorage`).
- **Ocean Drive Ladenzeile / Storefront-Block (`StorefrontBlock.ts`):** 44 m breite Küsten-Ladenzeile an der NO-Ecke von Block SE (`x ∈ [62, 99.5]`, `z ∈ [16, 60]`) direkt gegenüber dem HEDERA-Hotel, bestehend aus:
  - **Bazooka Imbiss (`z = 16..30`):** Eck-Imbiss mit offenen Bedienungsfenstern Richtung Ocean Drive & Sunset Boulevard, einsehbarer 3D-Küche, gewölbter lila Markise, segmentierten Abluftrohren, Außentischen, 2 Mitarbeitern & Kunden.
  - **Smoke on the Water (`z = 30..44`):** Begehbarer Marihuana-Shop über 2 Backsteinstufen mit plastischem 3D-Neon-Cannabisblatt, Sticker-Theke, Vitrinen, Verkäufer, rotem *eCola*-Automaten, *PIPE SHOP*-Aufsteller & Straßenbesuchern.
  - **24/7 Kiosk / Supermarket (`z = 44..60`):** Begehbarer 24h-Supermarkt mit breiter grüner *24/7*-Markise, offenen Glas-Schiebetüren, Gondelregalen, beleuchteter Getränke-Kühlwand, Kasse mit Kassierer & Walk-of-Fame-Sternen auf dem Gehweg.
- **Lifeguardhaus / Tower 19 (`BeachProps.ts`):** Hellblaues Venice-/Vespucci-Beach-Rettungsschwimmerhaus auf Stelzen mit X-Streben (`x = 180, z = -38`), **meerseitiger begehbarer Holzrampe (`+X`)**, Flaggenmast und **sitzendem Lifeguard mit Fernglas** auf einem Ausguck-Stuhl vor dem Geländer.
- **Muscle Beach '86 (`src/world/gym/`):** 80er-Freiluft-Gym direkt östlich der Strandpromenade (`x ∈ [143.5, 155.5]`, `z ∈ [-74, -52]`) mit **physikalischem Boxsack** (2-Achsen-Pendel + echtes Quest-3-VR-Zuschlagen inkl. Haptik), **Hantelbank** (animierte Langhantel), **Klimmzugstange**, 4 greifbaren Kurzhanteln, Wasserspender (`+25 HP`) und Live-Fitness-Tafel. Trainiert dauerhaft gespeicherte Boni für **Kraft** (bis `+80 %` Nahkampfschaden) und **Ausdauer** (bis `+25 %` Sprint-/Schwimm-Tempo & `+10 %` Sprungkraft).
- **Palm Pier (`BeachProps.ts`):** 86 m langer, beleuchteter, begehbarer Holzpier (`z = 34`, `x = 166..252`) mit Geländern, Holzpfählen und warmen Laternen.
- **Palm Harbor (`src/world/harbor/` & `src/vehicles/VesselSystem.ts`):** 240 m langes nördliches Hafenviertel (`z ∈ [-366, -126]`), bestehend aus:
  - **Palm Bay Marina (`z ∈ [-246, -126]`):** Geschwungene **Süd-Hakenmole**, zweistöckige *PALM MARINA*-Capitaneria, 74-m-Hauptpier mit begehbarer **und frei steuerbarer** 44-m-Superyacht **MY Palm Royale** (Gangway, 3 Decks, Jacuzzi, Helipad & `$500`-Koffer), 3 Schwimmstege sowie **2 befahrbare Segelschiffe** (*SY Mistral '86*, *SY Paradiso*) und **6 befahrbare 80er-Motoryachten** (`[F]` Ein-/Aussteigen, `[Shift]` Schiffshorn).
  - **Vice Frachthafen (`z ∈ [-366, -246]`):** Trenn-Fingerpier, über 215 m lange **Außenmole** mit 32-m-Leuchtturm (rotierende Fresnel-Linse), 2 Container-Portalkräne, **frei steuerbares** 78-m-Containerschiff **MV Atlantic Star**, Containerhof sowie **Vice Auto-Export** (`x = 88, z = -302`) zum Verkaufen geklauter Autos bei Hehler *Enzo*.
- **Cliffside Villa & Südliche Felsküste (`src/world/cliffcoast/`, siehe `CliffsideSafehouse.md`):** Rund 300 m südlich vom **Club Eclipse** (`z ∈ [488, 554]`, `y = 8.22..17.64 m`) direkt in die Steilküste über dem Meer gebaute zweistöckige Luxusvilla (**3. Safehouse**, mietbar für **`$5.000`** an der Gegensprechanlage nach Besitz von Hotelzimmer 301). Umfasst **4 Privat-Stellplätze** vor dem Haus (inkl. Fahrzeug-Speicherung im Spielstand + exklusivem **Stinger GT '86**), **schwimmbaren Infinity-Pool**, **Whirlpool/Jacuzzi**, **Teakholz-Sonnendeck** mit Cabana-Pergola, Sonnenliegen & Feuerstelle, offene **Marmor-Küche & Hausbar** (`♥ 100`), **PCN-86-Heimkino**, **Büro mit Wandtresor (`+$750`) & begehbarer Waffenkammer**, sowie im 1. OG **Master Suite mit Speicherbett**, **Spa-Bad**, **umlaufenem Glas-Panoramabalkon** und **begehbarem Kleiderschrank mit Echtzeit-Spiegel**.
- **Sunset Parkhaus '86 (`src/world/parking/`):** 4-stöckiges, voll befahr- und begehbares 80er-Betonparkhaus (`54 m × 44,5 m`) in der NW-Ecke von Block NW (`x ∈ [-102, -48]`, `z ∈ [-102, -57.5]`, weit weg vom Palm Pier) mit automatischer Einfahrtsschranke, 3 befahrbaren Rampen bis aufs offene **Dachdeck** (inkl. geparktem *Banshee '86*), begehbarem Treppenhaus und dem wiederholbaren **Parkhaus-Kurier-Auftrag** (`$450` + bis zu `$150` Zeitbonus) bei Parkwächter *Vinnie* im EG-Kassenhäuschen.
- **Strand-Props:** Instanziierte **Sonnenschirm-Inseln** (mit je 2 Liegen) und **Dünengras** nahe der Ufermauer.

---

## 5. Fahrzeuge, Spieler & Audio
- **Cheetah '86:** Weißer 80er-Keil-Sportwagen, geparkt am Ocean Drive (`x = 121, z = 16`, Blick nach Norden).
- **Infernus '86:** Flamingo-pinker 80er-Sportwagen, geparkt am Ocean Drive (`x = 121, z = -28`, Blick nach Süden).
- **Avatar / Protagonist (`PlayerAvatar.ts`, `PlayerLoadout.ts`):** 80er-Figur mit **6 wählbaren Outfits** (Standard: *Ocean Drive Classic* — weißer Blazer, türkises Shirt, Sonnenbrille) und **5 ausrüstbaren 3D-Waffen** aus dem Safe Space, sichtbar in der **3rd-Person-Ansicht** (`V`) sowie im **Echtzeit-Spiegel** in Zimmer 301.
- **Audio-Kanäle (`AudioEngine.ts`):** **Meeresrauschen** (distanzabhängig zur Wasserlinie), **Motorensound** (beim Fahren) und **80er-Synth-Loop** (umschaltbar mit `M`).

---

## 6. Technik- & Engine-Begriffe (für präzise Änderungswünsche)

| Begriff | Bedeutung im Projekt |
| :--- | :--- |
| **Hero-Gebäude** | Einzeln und detailliert modelliertes Spezialgebäude (wie das *HEDERA-Hotel*) statt Standard-Blockbox |
| **Innenraum / Interior** | Begehbarer Raum innerhalb eines Gebäudes (braucht mind. `3.8–4.5 m` Deckenhöhe für die 3rd-Person-Kamera) |
| **Begehbar (Step-Up)** | Flächen/Stufen mit Stufenhöhe `<= 0.24 m`, damit der Spieler automatisch hochlaufen kann (`MAX_STEP_HEIGHT = 0.28`) |
| **Player-Collider (`colliders`)** | AABB-Boxen, die den Spieler blockieren oder tragen (z. B. Gebäude, Geländer, Rampen, Treppen) |
| **Auto-Collider (`solidVehicleColliders`)** | AABB-Boxen, die Fahrzeuge blockieren (z. B. Gebäude, Promenaden-Kante) |
| **Kamera-Blocker (`worldMeshes`)** | Meshes, an denen die 3rd-Person-Kamera per Raycast abprallt, damit sie nicht durch Wände clippt |
| **InstancedMesh** | Performance-Technik für viele gleiche Objekte in einem Draw-Call (Palmen, Laternen, Promenadenbänke, Dünengras) |
| **Procedural-Kit (`src/world/kit/`)** | Wiederverwendbarer Baukasten (`WorldBuilder` mit Grounding & `flush()`-Static-Batching, `MaterialLibrary`, `ArchitectureKit`, `PropKit`, `SignageGenerator`, `CharacterFactory`) |
| **Spatial-Grid (`SpatialGrid.ts`)** | `16 m × 16 m` 2D-Hash-Grid für `O(1)`-Abfragen von Kollisionen (`queryColliders`) und Kamera-Raycasts (`queryCameraMeshes`) |
| **Regel-Check (`npm run check`)** | Automatisches Prüfskript (`scripts/check-rules.mjs`) + `WorldValidator.ts` für Zero-Assets, Lichtbudget, Asphalt, Shadow-Bias & Collider-Bounds |
| **Bloom-Elemente** | Nur dünne Lichtquellen (`emissiveIntensity > 1.0`: Neonröhren, Schilder, Laternen-Glühbirnen, Scheinwerfer) |
| **HUD / Minimap** | Deutsches 80er-Neon-Interface (Overlay, Interaktions-Prompt unten mittig, Tacho, rotierendes 2D-Radar oben rechts) |

---

## 7. Beispiele für präzise Prompts
- *„Ersetze das Eckgebäude in **Block SW (Coral Suites)** mit dem **Procedural-Kit** durch ein begehbares **Hero-Gebäude** mit **Innenraum** (Bar & Tanzfläche, Front Richtung **Sunset Boulevard**).“*
- *„Stelle eine **Sonnenschirm-Insel** südlich vom **Palm Pier** auf **Palm Beach** auf und füge einen zweiten **Cheetah '86** am **Sunset Boulevard** hinzu.“*
- *„Mach die **Café-Terrasse** am **HEDERA-Hotel** abends stimmungsvoller mit warmen **Bloom-Elementen** (Lichterkette unter der Markise), ohne neue Three.js-Lichter hinzuzufügen.“*
