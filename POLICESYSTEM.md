# POLICESYSTEM.md — PCPD (Palm City Police Department)

Vollständige Architektur- und Funktionsdokumentation des Polizeisystems in **PALM CITY '86**.  
Alle Module sind 100 % prozedural (Zero External Assets), auf Deutsch lokalisiert und strikt an die Engine-Leitplanken aus `AGENTS.md` (festes Lichtbudget, Bloom-Threshold `0.86`, Zero Hot-Loop Allocations, `npm run check` & `npm run build`) gebunden.

---

## 1. Systemübersicht & Modul-Landkarte

| Modul | Verantwortung |
| :--- | :--- |
| `src/police/WantedSystem.ts` | 1–5-Sterne-Fahndungs-Zustandsmaschine (`none` / `active` / `searching`), Straftat-Cooldowns, Sichtlinien- & Safe-Space-Logik |
| `src/police/PoliceSystem.ts` | Gepoolte PCPD-Streifenwagen (4×), Polizisten zu Fuß (6×), 3-Sterne-Straßensperren, Sichtlinien-Raycasts, Gefechts-KI, Verhaftung & Fahrzeug-vs.-Polizei-Kollision |
| `src/vehicles/PoliceCarBuilder.ts` | Prozeduraler 80er-Streifenwagen (*PCPD Cruiser '86*) mit *PCPD*-Tür-Decals, Rammbügel & Bloom-Blaulichtbalken (0 Extra-Lichter) |
| `src/vehicles/VehicleSystem.ts` | Kaperbarer *PCPD Cruiser '86* vor der Polizeiwache (inkl. zuschaltbarer Sirene & Blaulicht via `[Shift]`) |
| `src/world/PoliceStation.ts` | Begehbares Art-Deco-Hero-Gebäude (**PCPD-Revier**) mit offener Lobby, Empfangstresen, Desk Sergeant und 2 Gefängniszellen (Knast) |
| `src/world/police/PoliceEvidenceFloor.ts` | Begehbarer 1. Stock (**Asservatenkammer**) per PCPD-Aufzug mit Beweismittel-Regalen, Beamtem & interaktivem Schwarzgeld-/Munitions-Raub |
| `src/ui/HudController.ts` / `index.html` / `src/style.css` | Dirty-checked 1–5 Fahndungssterne (blinkend im Suchmodus) sowie Vollbild-Banner *„VERHAFTET“* & *„AUSSER GEFECHT“* |
| `src/hud/Minimap.ts` | Rot-blau blinkende Polizeimarker + Sichtkegel im Suchmodus |
| `src/audio/AudioEngine.ts` | Prozedurale 80er-US-Sirene (Wail/Yelp, distanzabhängig), Polizeifunk-Alarm, Entwarnungs-Akkord & Verhaftungs-Sting |

---

## 2. Fahndungssystem (`src/police/WantedSystem.ts`)

### Fahndungszustände (`WantedPhase`)
1. **`none`** — Keine Fahndung (`level === 0`).
2. **`active`** — Aktive Verfolgung (`PCPD FAHNDUNG`). Sterne leuchten durchgehend; `lastKnownPos` wird laufend aktualisiert.
3. **`searching`** — Sichtkontakt abgebrochen (`SUCHE LÄUFT...`). Sterne blinken; der Abkling-Timer läuft herunter (`1.35×` schneller bei mehr als `45 m` Abstand zum letzten Tatort).

### Hitze-Schwellenwerte (1–5 Sterne)
| Sterne | Benötigte Hitze | Sicht-Haltezeit (`active`) | Suchzeit (`searching`) |
| :---: | :---: | :---: | :---: |
| **★ (1)** | `25` | `7.1 s` | `19 s` |
| **★★ (2)** | `95` | `8.7 s` | `24 s` |
| **★★★ (3)** | `185` | `10.3 s` | `29 s` |
| **★★★★ (4)** | `295` | `11.9 s` | `34 s` |
| **★★★★★ (5)** | `430` | `13.5 s` | `39 s` |

### Straftaten & Cooldowns (`CrimeType`)
| Straftat (`CrimeType`) | Min. Sterne | Hitze | Cooldown | Auslöser |
| :--- | :---: | :---: | :---: | :--- |
| `gunfire` | 1 | `+36` | `2.2 s` | Schusswaffe außerhalb von Zimmer 301 abgefeuert |
| `heavy_crash` | 1 | `+34` | `3.5 s` | Schwerer Fahrzeug-Crash (`damage >= 18 %`) |
| `reckless_driving` | 1 | `+28` | `5.5 s` | Anhaltendes Rasen (`>= 135 km/h` über `2.6 s`) |
| `vehicle_destroyed` | 2 | `+85` | `4.0 s` | Fahrzeug-Totalschaden / Explosion |
| `assault_police` | 2 | `+75` | `2.0 s` | Beschuss auf Beamte, Rammen eines Cruisers, Einbruch/Raub in der Asservatenkammer |
| `kill_police` | 3 | `+120` | `1.5 s` | Ausschalten oder Überfahren eines PCPD-Beamten |

### Safe-Space-Regel (Zimmer 301)
- Schüsse im eigenen **Safe Space (`Hotel Hedera — Safe Space (301)`)** lösen keine Straßenfahndung aus.
- Versteckt sich der Spieler während einer Fahndung `2.5 s` lang im Safe Space, endet die Fahndung sofort (`cleared_safespace`).

---

## 3. Streifenwagen, Einsatzkräfte & Gefechts-KI (`src/police/PoliceSystem.ts`)

### PCPD Cruiser '86 (`src/vehicles/PoliceCarBuilder.ts`)
- Kantige 1980er-US-Streifenlimousine (Weiß/Marineblau/Türkis) mit prozeduralen *PCPD*-Tür-Decals, Chrom-Stoßstangen, Rammbügel, rotierenden Rädern und Bloom-konformem rot-blauem Dach-Lichtbalken (`emissiveIntensity: 2.6`, 0 Extra-Lichter).
- Ein **kaperbarer PCPD Cruiser '86** steht direkt vor der Polizeiwache an der Zentralen Nord-Süd-Straße (`[F]` einsteigen, `[Shift]` Sirene & Blaulicht umschalten).

### Patrouille, Verfolgung & Straßensperren
- **Fester Einheiten-Pool (0 Hot-Loop Allocations):** 4 KI-Streifenwagen (2 auf ruhiger Dauerpatrouille, bis zu 4 im Einsatz) + 6 Polizisten zu Fuß (`CharacterFactory` mit 80er-PCPD-Uniform, Mütze, Sonnenbrille & Dienstpistole) + 10 gepoolte Tracer.
- **Straßen-Navigation:** Fahren entlang des 2×2-Straßenrasters (`ROAD_CENTERS_X/Z`), nutzen `resolveVehicleCollision` gegen `solidVehicleColliders` und bremsen in Spielernähe ab, um Beamte abzusetzen.
- **Ab 3 Sternen:** Vorallokierte **Straßensperren** an nahegelegenen Kreuzungen (2 quer gestellte blinkende PCPD-Cruiser + 6 Pylonen).

### Sichtlinie, Gefecht & Fahrzeug-Kollision
- **Sichtlinien-Check:** Throttled Raycasts (`4 Hz`) gegen `world.queryCameraMeshes(...)` melden `wanted.setHasPoliceLineOfSight(...)`.
- **1 Stern:** Beamte sprinten auf den Spieler zu, rufen Warnungen und leiten im Nahbereich (`< 2.5 m`, `< 10 km/h`) die Verhaftung ein.
- **2–5 Sterne:** Beamte halten Gefechtsabstand (`13.5 m`) und schießen mit gepoolten Tracern (HP-Schaden auf `GameSession.health`).
- **Gegenwehr & Überfahren:**
  - Spielerschüsse auf Beamte ziehen deren HP ab (`assault_police` / `kill_police`).
  - **Überfahren:** Fährt der Spieler mit `>= 3.2 m/s` einen stehenden Beamten an, wird dieser zu Boden geschleudert (`kill_police`); bei Schritttempo wird er sauber zur Seite geschoben. Hartes Rammen eines Cruisers (`>= 5.2 m/s`) löst `assault_police` aus.

---

## 4. Begehbares PCPD-Revier, Knast & Asservatenkammer

### Erdgeschoss: Lobby & Zellentrakt (`src/world/PoliceStation.ts`)
- **Lage:** NO-Ecke von **Block SW (Coral Suites)** an der Kreuzung *Sunset Boulevard* / *Zentrale Nord-Süd-Straße* (`x = -36.5, z = 36.5`).
- **Fassade:** Art-Deco-Revier mit bündiger Eingangstreppe, weit geöffneten Glas-Doppeltüren, goldenem PCPD-Wappen, Dach-Funkturm, rot/cyan Neon-Schildern und 2 geparkten Streifenwagen vor der Nordseite.
- **Begehbare Lobby (`PCPD — Polizeiwache (Lobby)`):** `4.4 m` Deckenhöhe, Terrazzoboden, Empfangstresen mit 80er-CRT-Monitor & animiertem Desk Sergeant, Mugshot-Messwand, *Most Wanted*-Pinnwand, sitzbare Wartebank (`[F]`) und PCPD-Aufzug.
- **Zellentrakt / Knast (`PCPD — Gefängniszelle (Knast)`):**
  - **Zelle 1 (Spielerzelle):** Animierte Schiebe-Gittertür (dynamischer `AABB`-Collider), Stahlpritsche, Toilette. Ohne Haftzeit frei begehbar und per `[F]` bedienbar.
  - **Zelle 2:** Verschlossene Nachbarzelle mit animiertem 80er-Häftling im orangenen Overall.

### 1. Stock: Asservatenkammer (`src/world/police/PoliceEvidenceFloor.ts`)
- Erreichbar über den **PCPD-Aufzug (`[F]`)** in der Südost-Ecke der Lobby (`PCPD — 1. Stock (Asservatenkammer)`).
- Sicherheits-Schleuse mit animiertem Beamten, 4 schwere Beweismittel-Regale, Fall-Tafel (*FALL #86-04*) sowie 2 interaktive Beutetische:
  - **Beschlagnahmtes Schwarzgeld (`[F]`):** `+$350`, löst sofort einen **2-Sterne-Alarm** aus (`90 s` Nachschub-Cooldown).
  - **Konfiszierte Munition (`[F]`):** `+20 Schuss`, löst ebenfalls **Alarm** aus (`60 s` Cooldown).

### Konsequenzen: „VERHAFTET“ & „AUSSER GEFECHT“
- **„VERHAFTET“:** Bleibt ein Beamter `2.1 s` im Nahbereich bei `< 10 km/h` → Vollbild-Banner **„VERHAFTET“**, Synth-Sting, Geldstrafe (`Sterne × $100`, max. `$500`), Fahndung auf 0 und **Spawn direkt in Zelle 1** hinter der verschlossenen Gittertür (`10 + Sterne × 4 s` Haftzeit). Der Spieler kann die Haftzeit absitzen oder per **`[F]` Sofort-Kaution (`$150`)** zahlen.
- **„AUSSER GEFECHT“:** Bei `session.health <= 0` → Vollbild-Banner **„AUSSER GEFECHT“**, Behandlungsgebühr (bis `$150`), HP auf 100, Fahndung auf 0, Respawn am Ocean Drive.

---

## 5. HUD, Minimap & Audio

- **HUD (`HudController.ts`):** Dirty-checked 1–5 Neon-Fahndungssterne oben rechts (`PCPD FAHNDUNG` vs. blinkendes `SUCHE LÄUFT...`) sowie Vollbild-Banner für Verhaftung und Notversorgung.
- **Minimap (`Minimap.ts`):** Polizeimarker (ruhig blau auf Patrouille, rot-blau blinkend im Einsatz) inklusive rot-blau pulsierender **Sichtkegel** im Suchmodus.
- **Audio (`AudioEngine.ts`):** Prozedurale 80er-US-Sirene (Wail bei 1–2★, Yelp bei 3–5★, distanzabhängig zum nächsten Cruiser oder aktiv beim eigenen Fahren des PCPD Cruisers), Polizeifunk-Alarm (`playPoliceRadioAlert`), Entwarnungs-Akkord (`playWantedCleared`) und Verhaftungs-Sting (`playArrestedSting`).
