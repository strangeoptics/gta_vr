export type KittAiCategory = 'enter' | 'boost' | 'crash' | 'wanted' | 'stunt';

export const KITT_CATEGORIES: readonly KittAiCategory[] = [
  'enter',
  'boost',
  'crash',
  'wanted',
  'stunt',
];

// @kitt-lines-start
export const KITT_LINES: Readonly<Record<KittAiCategory, readonly string[]>> = {
  "enter": [
    "Guten Abend, Michael. Ich hoffe, Sie haben heute eine gültige Fahrerlaubnis dabei.",
    "Willkommen zurück, Michael. Alle Systeme laufen bei hundert Prozent – im Gegensatz zu Ihrem Fahrstil.",
    "Ah, Michael. Ich habe die Sitze vorgewärmt und sicherheitshalber schon mal die Airbags kalibriert.",
    "Schön, Sie zu sehen, Michael. Wohin darf es heute gehen – oder improvisieren wir wieder katastrophal?"
  ],
  "boost": [
    "Turbo-Boost aktiviert. Meine Stoßdämpfer schicken Ihnen übrigens herzliche Grüße.",
    "Turbo-Boost gezündet! Schwerkraft ist ohnehin nur ein unverbindlicher Vorschlag.",
    "Energie auf die Turbinen! Ich empfehle, jetzt kurz die Luft anzuhalten, Michael.",
    "Turbo-Boost läuft. Bitte versuchen Sie diesmal, auf allen vier Rädern zu landen."
  ],
  "crash": [
    "Statistisch gesehen wäre Bremsen die klügere Option gewesen, Michael.",
    "Autsch. Meine Molekularversiegelung hält das aus – mein Stolz allerdings kaum.",
    "Beeindruckend, Michael. Sie haben das einzige Hindernis im Umkreis von zwanzig Metern exakt getroffen.",
    "Falls das ein Parkmanöver war, sollten wir dringend über Ihre Definition von Eleganz sprechen."
  ],
  "wanted": [
    "Warnung, Michael: Wir ziehen gerade mehr Aufmerksamkeit auf uns als ein rosa Flamingo in der Bank.",
    "Meine Sensoren melden erhöhte Alarmbereitschaft. Vielleicht sollten wir etwas unauffälliger rasen.",
    "Falls die Polizei nachfragt: Ich stand unter Zwang und war offiziell im Autopilot-Streik.",
    "Hervorragend, Michael. Mit diesem Tempo schaffen wir es garantiert in die PCN-86-Abendnachrichten."
  ],
  "stunt": [
    "Elegante Landung, Michael. Die Jury aus meinen Gyroskopen vergibt immerhin eine Sieben Komma Fünf.",
    "Alle vier Räder wieder auf dem Asphalt. Meine Hydraulik bedankt sich für den Adrenalinschub.",
    "Ein formvollendeter Sprung! Die Versicherung wäre dennoch leicht beunruhigt.",
    "Spektakulär, Michael. Nur gut, dass ich nicht unter Höhenangst leide."
  ]
};
// @kitt-lines-end

export function getKittClipId(category: KittAiCategory, index: number): string {
  return `${category}_${index}`;
}

export function getAllKittClipIds(): string[] {
  const ids: string[] = [];
  for (const category of KITT_CATEGORIES) {
    const lines = KITT_LINES[category];
    for (let i = 0; i < lines.length; i++) {
      ids.push(getKittClipId(category, i));
    }
  }
  return ids;
}
