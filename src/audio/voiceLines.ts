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

export type CheckoutVoiceCategory = 'scan' | 'paid' | 'no_money';

export type EnzoVoiceCategory =
  | 'sold_good'
  | 'sold_damaged'
  | 'reject_unique'
  | 'reject_bike'
  | 'reject_police';

export type PayNSprayVoiceCategory =
  | 'start'
  | 'done_wanted'
  | 'done_clean'
  | 'reject_police_car'
  | 'reject_spotted'
  | 'reject_money';

export type ZombieNewsVoiceCategory =
  | 'phase1'
  | 'phase2'
  | 'phase3'
  | 'phase4'
  | 'defense_start'
  | 'defense_clear';

export type VoicePackName =
  | 'police'
  | 'radio'
  | 'space'
  | 'checkout'
  | 'enzo'
  | 'paynspray'
  | 'zombie_news';

export interface VoicePackCatalog {
  readonly police: Readonly<Record<PoliceVoiceCategory, readonly string[]>>;
  readonly radio: Readonly<Record<RadioVoiceCategory, readonly string[]>>;
  readonly space: Readonly<Record<SpaceVoiceCategory, readonly string[]>>;
  readonly checkout: Readonly<Record<CheckoutVoiceCategory, readonly string[]>>;
  readonly enzo: Readonly<Record<EnzoVoiceCategory, readonly string[]>>;
  readonly paynspray: Readonly<Record<PayNSprayVoiceCategory, readonly string[]>>;
  readonly zombie_news: Readonly<Record<ZombieNewsVoiceCategory, readonly string[]>>;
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
  },
  "checkout": {
    "scan": [
      "Hallo! Einmal eingescannt – kommt sonst noch was dazu?",
      "Gute Wahl, ist heute frisch reingekommen. Einfach bar am Tresen zahlen."
    ],
    "paid": [
      "Vielen Dank, passt genau! Schönen Abend noch am Ocean Drive!",
      "Alles bezahlt, lass es dir schmecken! Bis zum nächsten Mal im vierundzwanzig-sieben."
    ],
    "no_money": [
      "Tut mir leid, Chef – da reicht das Bargeld leider nicht ganz.",
      "Sorry, ohne Bares kein Snack. Hier gibt's leider keinen Deckel."
    ]
  },
  "enzo": {
    "sold_good": [
      "Bellissimo! Ein echtes Sahnestück – der geht heute Nacht noch auf den Frachter. Hier ist dein Geld.",
      "Saubere Arbeit! Keine Kratzer, kein Ärger. Mit dir mache ich gern Geschäfte."
    ],
    "sold_damaged": [
      "Mamma mia, was hast du mit der Karre angestellt? Na gut, ich nehm ihn – aber mit Abschlag.",
      "Sieht aus wie nach einer Verfolgungsjagd. Egal, mein Schweißer richtet das schon."
    ],
    "reject_unique": [
      "Bist du wahnsinnig? Die Kiste ist viel zu auffällig – damit hab ich in fünf Minuten das ganze PCPD am Hafen!"
    ],
    "reject_bike": [
      "Ein Strandfahrrad? Ich verschiffe Sportwagen, keine Drahtesel!"
    ],
    "reject_police": [
      "Zu heiß! Du hast die Cops noch im Nacken – schüttle sie erst ab und komm dann wieder!"
    ]
  },
  "paynspray": {
    "start": [
      "Fahr rein, Kumpel! Einmal neuer Lack und die Kiste glänzt wie frisch aus dem Werk."
    ],
    "done_wanted": [
      "Wie neu! Mit der Farbe erkennen dich die Cops garantiert nicht mehr wieder.",
      "Frischer Lack, null Fahndung – und jetzt schön unauffällig rausfahren!"
    ],
    "done_clean": [
      "Fertig! Alle Beulen raus, Lack sitzt perfekt. Gute Fahrt in Palm City!"
    ],
    "reject_police_car": [
      "Vergiss es! Polizeiwagen fassen wir hier nicht an – such dir 'ne andere Karre."
    ],
    "reject_spotted": [
      "Die Bullen haben dich gesehen! Fahr erst 'ne Runde um den Block, bis die Luft rein ist."
    ],
    "reject_money": [
      "Ohne Kohle bleibt die Spritzpistole kalt, Kumpel. Komm wieder, wenn die Kasse stimmt."
    ]
  },
  "zombie_news": {
    "phase1": [
      "Hier ist P C N sechsundachtzig mit einer aktuellen Eilmeldung. Aus dem Bereich Ocean Drive erreichen uns erste beunruhigende Berichte über stark desorientierte, aggressive Personen. Krankenwagen sind bereits unterwegs – bitte meiden Sie vorerst abgelegene Gassen."
    ],
    "phase2": [
      "Achtung, wir unterbrechen das Programm! Hier ist eine dringende Sondersendung von P C N sechsundachtzig! Die Vorfälle breiten sich rasant über ganz Palm City aus! Rettungskräfte melden extrem schnelle Angreifer, die sofort auf Schüsse und Motorenlärm reagieren – bleiben Sie leise und suchen Sie Schutz!"
    ],
    "phase3": [
      "Quarantäne-Alarm für ganz Palm City! Das ist keine Übung! Alle Brücken sind abgeriegelt, die Notrufleitungen brechen zusammen! Augenzeugen berichten von riesigen, kaum zu stoppenden Kolossen und Infizierten, die ätzende Säure spucken! Verbarrikadieren Sie sich sofort an den Notfall-Stützpunkten!"
    ],
    "phase4": [
      "Ausnahmezustand! Hört mich noch jemand?! Hier spricht P C N sechsundachtzig auf Notstrom – das Studio wird geräumt! Überall sind Horden, und diese schrillen Kreischer locken sie alle an! Haltet zusammen, verteidigt eure Stellung und überlebt diese Nacht!"
    ],
    "defense_start": [
      "Notfall-Funkspruch empfangen! Überlebende haben ein Leuchtfeuer gezündet und verteidigen ihre Stellung gegen die anrückenden Wellen! Alle bewaffneten Kräfte in der Nähe: Sofort unterstützen und die Barrikaden halten!"
    ],
    "defense_clear": [
      "Unglaublich – wir bekommen gerade die Bestätigung über Funk! Die Verteidiger haben sämtliche Wellen zurückgeschlagen und das Gebiet gesichert! Palm City gibt nicht auf!"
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
  const packs: readonly VoicePackName[] = pack
    ? [pack]
    : ['police', 'radio', 'space', 'checkout', 'enzo', 'paynspray', 'zombie_news'];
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
