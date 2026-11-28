# PALM CITY '86

Ein browserbasiertes **3D-Open-World-Spiel** im Stil von *GTA Vice City / GTA 6* (1980er-Miami-Küstenviertel zur Golden Hour) – spielbar am **Desktop** sowie vollwertig in **WebXR (Meta Quest 3)**.

Die gesamte 3D-Welt, Texturen, Shader, Musik und Soundeffekte entstehen **zu 100 % prozedural im Code** (Three.js, `CanvasTexture`, GLSL & Web Audio API) – einzige Ausnahme sind die vorgenerierten deutschen K.I.T.T.-Sprachclips.

- **Direkt im Browser spielen (Desktop & Quest 3):** https://strangeoptics.github.io/gta_vr/
- **Ausführliches Spielhandbuch & Weltatlas (HTML):** [docs/index.html](docs/index.html) *(online unter https://strangeoptics.github.io/gta_vr/docs/)*

![PALM CITY '86 — Palm Beach & Ocean Drive](palm_beach_screen_shot_01.png)

---

## Spielwelt & Highlights

### Stadt, Hotels, Läden & Küste
- **3-stufige Safehouse-Progression:** Start im **Skid-Row-Zelt** ($25 Startgeld, interaktives Aufwachen) → **Hotel Hedera, Zimmer 301** ($500, Kleiderschrank mit Echtzeit-Spiegel, Waffenschrank, PCN-86-News-TV) → **Cliffside Villa** ($5.000, Infinity-Pool, Fahrzeug-Speicherung, *Stinger GT '86*, Wandtresor & eigene 26,5-m-Yacht *MY Cliffside Horizon*).
- **Ocean Drive Ladenzeile:** **Bazooka Imbiss** (Tresen-Menü inkl. *Napalm Wings '86* mit Feuerrülpser + begehbare Küche mit Burger-Job-Minispiel), **Smoke on the Water** (begehbarer Shop) und **24/7 Supermarkt** (Munition, Medkit & Hands-On-Scannerkasse).
- **New York Pet Shop:** Aquarien, Terrarien, Wellensittiche, Kapuzineraffe, versteckter Gremlin, Hund *Bello* & Katze *Mimi* (streichelbar, Tennisball-Apportieren).
- **The Georgian Hotel:** 1933er Art-Deco-Hotel mit spielbarem 25-Tasten-Konzertflügel (Desktop & VR) und nahtlosem Übergang im 2. Stock in **The Backrooms**.
- **Club Eclipse (Nachtclub):** 2 Etagen mit Mezzanin-VIP-Lounge, 3 umschaltbaren DJ-Musikstilen, Tanz-Minispiel, Flyer-/Türsteher-Jobs und kaufbarem Club ($1.500) für passives Safe-Einkommen.
- **Pixel Palace '86 (Neon-Arcade):** Begehbare 80er-Spielhalle in Block SW mit 3 direkt am 3D-CRT-Automaten spielbaren Canvas-Minispielen (*Turbo Coast '86*, *Palm Breaker*, *Galactic Invaders '86*), Live-Highscore-Wandtafel (`localStorage`), Preisgeld & 8-Bit-WebAudio-SFX (Desktop & VR).
- **Muscle Beach '86 (Freiluft-Gym):** Open-Air-Gym an der Strandpromenade mit physikalisch schwingendem Boxsack (echtes VR-Zuschlagen mit Haptik), Hantelbank und Klimmzugstange — trainiert dauerhaft gespeicherte Boni für Nahkampfschaden (+80 %) und Sprint-/Schwimm-Tempo (+25 %).
- **Palm Harbor (Nord):** *Palm Bay Marina* & *Vice Frachthafen* mit 32-m-Leuchtturm, 2 Container-Portalkränen, 10 steuerbaren Schiffen (inkl. 44-m-Superyacht *MY Palm Royale* & 78-m-Frachter *MV Atlantic Star*) und **Vice Auto-Export** bei Hehler *Enzo*.
- **Weitere Orte:** **Pay 'n' Spray** ($100 Reparatur, 12 80er-Lackierungen & Fahndung löschen), **Ruined Hotel**, **Palm Beach**, **Lifeguard-Turm 19**, **Palm Pier**, **Sunwave Surf-Verleih**, Fahrradständer und Küsten-/Stadt-Wildlife.

### 3 Bonus-Dimensionen
- **Kreidezeit (66 Mio. v. Chr.):** Mit dem **DeLorean DMC-12** auf **88 MPH** beschleunigen + `Shift` → Zeitsprung in eine Urzeit-Landschaft mit Vulkan, 5 friedlichen Dino-Arten und einer dynamischen **T-Rex-Jagd** (+$250 je Sprung).
- **The Backrooms (Level 0):** Nicht-euklidischer Übergang im 2. Stock des *The Georgian Hotel* in ein 145 × 145 m großes Labyrinth mit Leuchtstoff-Brummen, gestörter Minimap und Aufzug-Ausweg nach 60 Sekunden.
- **Weltraumlift (*PALM ORBITAL*) & Raumstation *GEO-1*:** Am Westende des Sunset Boulevards in 12 Sekunden in den geostationären Orbit fahren, Raumanzug *EMU-86* anlegen, Dekompressionsschleuse öffnen und in **Schwerelosigkeit (Zero-G EVA)** mit Kaltgasdüsen & physikalischem Abstoßen um die Station schweben.

---

## Kernsysteme

- **Fahrzeugsystem:** 80er-Sportwagen (*Cheetah '86*, *Infernus '86*, *Stinger GT '86*), **K.I.T.T.** (Turbo-Boost, Scanner & sarkastische deutsche KI-Stimme), **DeLorean DMC-12**, **Tesla Cybertruck**, **Fleetwood Bounder '86** (RV), **PCPD Cruiser '86**, **Beach-Cruiser-Fahrräder**, 11 steuerbare Wasserfahrzeuge, Schadens-/Brandmodell, Motorhauben-Reparatur und autonomer KI-Verkehr.
- **Polizeisystem (PCPD):** 1–5-Sterne-Fahndung mit Sichtlinien-KI, Streifenwagen, Straßensperren ab 3 Sternen, begehbarem **PCPD-Revier** (Lobby, Knast mit Kaution, 1. Stock **Asservatenkammer** zum Ausrauben) sowie Safe-Space-Schutz.
- **Meta Quest 3 / WebXR VR:** 120-Hz-Bewegung, artikulierte 3D-Hände, physisches 3D-Cockpit-Lenkrad & Dashboard-Buttons, **5 Körper-Holster**, Zwei-Hand-Waffenstabilisierung & physisches Nachladen, Handgelenk-HUD, differenzierte Haptik sowie **9 Hands-On-Interaktionen** (Bazooka-Grill, Supermarkt-Barcode-Scanner, Villa-Tresor-Wählscheibe, Aufzugtaster, Piano, Fernglas, Haustiere, Essen/Trinken, Schwimmen & Zero-G-Abstoßen).
- **Audio, TV & HUD:** Web-Audio-`HRTF`-3D-Sound, 80er-Synthwave, *PCN 86 News*-Fernsehsender mit deutscher Sprachausgabe, rotierende 2D-Minimap, 3 Speicherprofile (`localStorage`: *Rico Vega*, *Elena Cruz* [weiblich], *Alex Mercer*) und DevPanel (`Alt + D`).
- **LAN-Multiplayer:** Zero-Dependency-WebSocket-Relay (`/ws-mp`) direkt im Vite-Dev-Server für bis zu **8 Spieler** im selben WLAN (Desktop & Meta Quest 3):
  - **Flüssiger Snapshot-Interpolation-Buffer** (20 Hz, Live-Ping/Jitter-Anzeige im HUD, Backpressure-Schutz).
  - **Synchronisierte Avatare & Aktionen:** Vollständiges Kleiderschrank-Aussehen, realistisches Waffen-Zielen (Arm/Hand/Lauf + 3D-Tracer & Sounds), Club-Tanzen, Raumanzug, **VR-Hand- & Kopf-Tracking-Sync** (Quest-3-Gesten live sichtbar am PC), 80s-Neon-Namensschilder & Cyan/Magenta-Minimap-Marker.
  - **Fahrzeuge, Beifahrer-Sitz, KI-Verkehr & Schiffe:** Alle Autos, Fahrräder und 11 Boote/Yachten synchronisiert inkl. **Beifahrer-Sitz (`[F]` Mitfahren — Desktop & VR)** sowie Host-gesteuertem KI-Straßenverkehr.
  - **Gemeinsame Welt & Chat:** Host-Synchronisation für Tageszeit & Wetter (Golden Hour, Nacht, Tropengewitter) sowie integrierter 80s-Neon-Live-Chat (**`[T]`**) und freie Lobbys (`?room=...`).

---

## Steuerung (Kurzübersicht)

| Aktion | Desktop | Meta Quest 3 (WebXR) |
| :--- | :--- | :--- |
| **Bewegen / Fahren** | `W A S D` / Pfeiltasten | Linker Stick · Rechter Stick X (Snap-Turn) · Lenkrad greifen |
| **Sprint / Boost / Spezial** | `Shift` (Sprint, Turbo-Boost, 88 MPH, Sirene, Horn) | Linker Trigger · Cockpit-Tasten (`TURBO`, `88 MPH`, `SIRENE`) |
| **Springen / Drift / Hoch** | `Leertaste` | `B` · Hand-Abstoßen im Orbit |
| **Interagieren / Einsteigen** | `F` oder `E` | `A` oder direkter physischer Handkontakt |
| **Waffen / Schießen** | `1`–`6` / Mausrad · `LMB` | `X` / Körper-Holster (Grip) · Rechter Trigger |
| **Greifen / Werfen** | Slot `1`: `LMB` / `RMB` | Linker & rechter Grip |
| **Ansicht / Musik / Menü / Dev** | `V` · `M` · `ESC` · `Alt + D` | `Y` (Musik) · `L3`/`R3` · VR-Laserpointer-Menü |
| **Multiplayer-Chat / Mitfahren** | `T` (Chat) · `F` (Beifahrer-Sitz) | `A` (Beifahrer-Sitz) · Live-Hand-/Kopf-Tracking |

---

## Lokal starten & bauen

Voraussetzung: **Node.js 20+**

```bash
# Abhängigkeiten installieren
npm install

# Entwicklungsserver starten (Desktop, nur lokal)
npm run dev

# Entwicklungsserver für LAN-Multiplayer (im WLAN freigegeben auf Port 5175)
npm run dev:mp

# Optional mit eigenem Port (z. B. 8080)
npm run dev -- --host --port 8080

# Entwicklungsserver mit HTTPS im lokalen Netzwerk (für Meta Quest 3 & VR-Multiplayer)
npm run dev:vr

# Vollständige Prüfung (Engine-Regeln + VR-Performance-Budget + Production-Build)
npm run check:all

# Production-Build (Ausgabe in dist/)
npm run build
```

### LAN-Multiplayer (2+ PCs oder PC + Meta Quest 3)
1. **Nur auf PC 1 (Host)** `npm run dev:mp` (Desktop) oder `npm run dev:vr` (mit Quest 3) starten und ggf. den Zugriff in der Windows-Firewall zulassen.
2. Auf **allen Geräten im selben WLAN** (auch auf PC 1) die im Terminal angezeigte `Network`-Adresse öffnen, z. B. `http://<IP-von-PC-1>:5175/` (oder `https://<IP-von-PC-1>:5173/` bei `dev:vr`).
3. Optional lässt sich über `?room=meinraum` eine eigene Lobby wählen. Bei aktiver Verbindung zeigt das HUD oben links **`🌐 Online · X Spieler`**.

---

## Tech-Stack & Weitere Dokumentation

- **Stack:** TypeScript 5 (`strict`), Vite 6, Three.js (WebGL2 + `EffectComposer`, 4× MSAA, `UnrealBloomPass`), WebXR, Web Audio API, Vanilla HTML/CSS.
- **[docs/index.html](docs/index.html)** — Verknüpftes HTML-Spielhandbuch (alle Orte, Preise, Jobs, Fahrzeuge, VR-Features & Steuerung).
- **[GLOSSAR.md](GLOSSAR.md)** — Weltkoordinaten, Blöcke, Landmarks & Engine-Begriffe.
- **[POLICESYSTEM.md](POLICESYSTEM.md)** — Architektur des PCPD-Polizeisystems.
- **[CliffsideSafehouse.md](CliffsideSafehouse.md)** — Dokumentation der südlichen Felsküste & Cliffside Villa.
- **[AGENTS.md](AGENTS.md)** — Architektur- und Performance-Leitplanken des Projekts.
