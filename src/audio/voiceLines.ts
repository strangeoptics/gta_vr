export type PoliceVoiceCategory =
  | 'star1'
  | 'star2'
  | 'star3'
  | 'star4'
  | 'star5'
  | 'evaded'
  | 'arrested';

export type RadioVoiceCategory = 'dj' | 'ad';

export type SpaceVoiceCategory =
  | 'launch_up'
  | 'karman'
  | 'approach'
  | 'arrived_orbit'
  | 'launch_down'
  | 'arrived_earth'
  | 'airlock_warn';

export type VoicePackName = 'police' | 'radio' | 'space';

export interface VoicePackCatalog {
  readonly police: Readonly<Record<PoliceVoiceCategory, readonly string[]>>;
  readonly radio: Readonly<Record<RadioVoiceCategory, readonly string[]>>;
  readonly space: Readonly<Record<SpaceVoiceCategory, readonly string[]>>;
}

// @voice-packs-start
export const WORLD_VOICE_LINES: VoicePackCatalog = {
  "police": {
    "star1": [
      "Zentrale an alle Einheiten: Ruhestörung im Stadtgebiet gemeldet. Bitte Lage prüfen.",
      "PCPD-Leitstelle an Streife: Verdächtiger gesichtet. Routinekontrolle einleiten."
    ],
    "star2": [
      "Achtung, Code zwei! Verdächtiger widersetzt sich – weitere Streifenwagen anfordern.",
      "Zentrale an alle Einheiten: Fahndung Stufe zwei aktiv. Zugriff autorisiert."
    ],
    "star3": [
      "Alarmstufe drei! Verdächtiger extrem gefährlich – Straßensperren vorbereiten!"
    ],
    "star4": [
      "Priorität eins, Code vier! Bewaffneter Flüchtiger – alle verfügbaren Einheiten sofort ausrücken!"
    ],
    "star5": [
      "Notfallprotokoll Stufe fünf! Gesamte PCPD-Flotte mobilisieren – Zielperson unter allen Umständen stoppen!"
    ],
    "evaded": [
      "An alle Einheiten: Sichtkontakt verloren. Fahndung vorerst eingestellt.",
      "Zentrale meldet: Zielperson untergetaucht. Einheiten zurück auf reguläre Streife."
    ],
    "arrested": [
      "Verdächtiger gesichert und in Gewahrsam. Gute Arbeit, Kollegen."
    ]
  },
  "radio": {
    "dj": [
      "Ihr hört Palm F M sechsundachtzig Punkt vier – die heißeste Synth-Frequenz zwischen Ocean Drive und Sonnenuntergang!",
      "Willkommen zurück bei Palm F M! Die Palmen glühen, das Neon summt – perfekt für eine Spritztour am Boardwalk.",
      "Palm City sechsundachtzig live aus dem Studio! Schnallt euch an, denn diese Nacht kennt kein Tempolimit.",
      "Grüße an alle Nachtschwärmer am Palm Beach! Bleibt cool, bleibt schnell – hier kommt der nächste Synth-Beat!"
    ],
    "ad": [
      "Hunger nach einer wilden Verfolgungsjagd? Bazooka Imbiss am Ocean Drive – schärfer als die Polizei erlaubt!",
      "Sunwave Surf Rental am Palm Pier! Hol dir dein Brett – jetzt garantiert mit vierzig Prozent weniger Haien!",
      "Lust auf Bass und Neon? Club Eclipse öffnet die Türen! Dresscode: Pastell-Blazer und gute Laune.",
      "Neu in der Stadt? Das Hotel Hedera bietet diskrete Suiten im dritten Stock – inklusive Meerblick und eigenem Waffenschrank!"
    ]
  },
  "space": {
    "launch_up": [
      "Weltraum-Lift aktiviert. Aufstieg zum geostationären Orbit eingeleitet. Genießen Sie die Aussicht auf Palm City."
    ],
    "karman": [
      "Höhe einhundert Kilometer. Kármán-Linie überschritten – Atmosphäre erfolgreich verlassen."
    ],
    "approach": [
      "Höhe achtundzwanzigtausend Kilometer. Endanflug auf die Orbitalstation. Magnetbremsen aktiv."
    ],
    "arrived_orbit": [
      "Andocken abgeschlossen. Willkommen auf der Palm-City-Orbitalstation im geostationären Orbit."
    ],
    "launch_down": [
      "Rückkehrsequenz gestartet. Abstieg Richtung Palm City sechsundachtzig eingeleitet."
    ],
    "arrived_earth": [
      "Ankunft am Bodenanker-Terminal. Schwerkraft normalisiert. Willkommen zurück auf der Erde."
    ],
    "airlock_warn": [
      "Warnung! Äußere Luftschleuse ohne Raumanzug nicht betreten. Lebensgefahr im Vakuum."
    ]
  }
};
// @voice-packs-end

export function getWorldVoiceClipPath(
  pack: VoicePackName,
  category: string,
  index: number
): string {
  return `${pack}/${category}_${index}`;
}

export function getAllWorldVoiceClipPaths(pack?: VoicePackName): string[] {
  const paths: string[] = [];
  const packs: readonly VoicePackName[] = pack ? [pack] : ['police', 'radio', 'space'];
  for (let p = 0; p < packs.length; p++) {
    const packName = packs[p];
    const categories = WORLD_VOICE_LINES[packName];
    for (const [category, lines] of Object.entries(categories)) {
      for (let i = 0; i < lines.length; i++) {
        paths.push(getWorldVoiceClipPath(packName, category, i));
      }
    }
  }
  return paths;
}
