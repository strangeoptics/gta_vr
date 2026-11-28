export type VhsTapeId =
  | 'vhs-miami-cobra'
  | 'vhs-chrono-turbo'
  | 'vhs-neon-shark'
  | 'vhs-kung-fury'
  | 'vhs-cyber-bot'
  | 'vhs-night-camp';

export interface VhsTapeSpec {
  readonly id: VhsTapeId;
  readonly title: string;
  readonly genre: string;
  readonly year: string;
  readonly runtime: string;
  readonly price: number;
  readonly tagline: string;
  readonly tvSubtitle: string;
  readonly voiceScript: string;
  readonly preferredGender: 'male' | 'female';
  readonly accentHex: string;
  readonly secondaryHex: string;
  readonly bgTopHex: string;
  readonly bgBottomHex: string;
}

export const VHS_TAPES: readonly VhsTapeSpec[] = [
  {
    id: 'vhs-miami-cobra',
    title: "COBRA COPS '86",
    genre: 'Action',
    year: '1986',
    runtime: '94 MIN',
    price: 12,
    tagline: 'Zwei weiße Blazer. Null Gnade. 100% Synth-Bass.',
    tvSubtitle: 'VHS-Kassette · 80er-Cop-Action · Sunset Video Verleih',
    voiceScript:
      'Sunset Video präsentiert: Cobra Cops sechsundachtzig! Zwei knallharte Ermittler in weißen Blazern jagen das Neon-Syndikat über den Ocean Drive. Mit Vollgas, Sonnenbrille und explosivem Synth-Soundtrack!',
    preferredGender: 'male',
    accentHex: '#ff3e9d',
    secondaryHex: '#2cf6ff',
    bgTopHex: '#180c36',
    bgBottomHex: '#5c1848',
  },
  {
    id: 'vhs-chrono-turbo',
    title: 'ZURÜCK ZUM STRAND',
    genre: 'Sci-Fi',
    year: '1985',
    runtime: '116 MIN',
    price: 14,
    tagline: '88 Meilen pro Stunde — direkt in die Sommerferien!',
    tvSubtitle: 'VHS-Kassette · 80er-Zeitreise-Komödie · Sunset Video Verleih',
    voiceScript:
      'Jetzt auf VHS: Zurück zum Strand! Wenn dieser silberne Sportwagen achtundachtzig Meilen pro Stunde erreicht, brennt der Asphalt und die achtziger Jahre werden Geschichte. Bitte nach dem Ansehen zurückspulen!',
    preferredGender: 'male',
    accentHex: '#ff9c38',
    secondaryHex: '#38bdf8',
    bgTopHex: '#0b1838',
    bgBottomHex: '#263868',
  },
  {
    id: 'vhs-neon-shark',
    title: 'DER WEISSE NEON-HAI IV',
    genre: 'Thriller',
    year: '1986',
    runtime: '89 MIN',
    price: 12,
    tagline: 'Diesmal trägt er eine verspiegelte Sonnenbrille.',
    tvSubtitle: 'VHS-Kassette · 80er-Küsten-Thriller · Sunset Video Verleih',
    voiceScript:
      'Du dachtest, Palm Beach wäre sicher? Falsch gedacht! Der Weiße Neon-Hai Vier kehrt an den Palm Pier zurück – schneller, hungriger und mit verspiegelter achtziger Jahre Sonnenbrille!',
    preferredGender: 'male',
    accentHex: '#2cf6ff',
    secondaryHex: '#ff3e9d',
    bgTopHex: '#061a2e',
    bgBottomHex: '#0e475c',
  },
  {
    id: 'vhs-kung-fury',
    title: "LASER-KARATE '86",
    genre: 'Martial Arts',
    year: '1986',
    runtime: '82 MIN',
    price: 15,
    tagline: 'Schwarzer Gürtel. Pinkes Stirnband. Tödliche Kicks.',
    tvSubtitle: 'VHS-Kassette · 80er-Action-Trash · Sunset Video Verleih',
    voiceScript:
      'Laser-Karate sechsundachtzig – der ultimative Videotheken-Geheimtipp! Nur ein Kämpfer mit pinkem Stirnband kann die Arcade-Ninjas stoppen. Vollgepackt mit Zeitlupen-Kicks und Laser-Blitzen!',
    preferredGender: 'female',
    accentHex: '#facc15',
    secondaryHex: '#ff3e9d',
    bgTopHex: '#2b0b38',
    bgBottomHex: '#7a1c44',
  },
  {
    id: 'vhs-cyber-bot',
    title: 'STAHL-TERMINATOR 2000',
    genre: 'Sci-Fi Action',
    year: '1984',
    runtime: '108 MIN',
    price: 16,
    tagline: 'Ich komme wieder — nach dem Zurückspulen.',
    tvSubtitle: 'VHS-Kassette · 80er-Cyborg-Klassiker · Sunset Video Verleih',
    voiceScript:
      'Stahl-Terminator Zweitausend! Aus der Zukunft nach Palm City geschickt, mit rotem Laser-Visier und unaufhaltsamer Chrom-Panzerung. Sein legendärer Satz: Ich komme wieder – aber erst nach dem Zurückspulen!',
    preferredGender: 'male',
    accentHex: '#ff2a4b',
    secondaryHex: '#94a3b8',
    bgTopHex: '#18080e',
    bgBottomHex: '#3a101c',
  },
  {
    id: 'vhs-night-camp',
    title: 'FREITAG AM PALM PIER',
    genre: 'Horror',
    year: '1986',
    runtime: '91 MIN',
    price: 10,
    tagline: 'Geh nach Sonnenuntergang niemals allein angeln!',
    tvSubtitle: 'VHS-Kassette · 80er-Slasher-Parodie · Sunset Video Verleih',
    voiceScript:
      'Freitag am Palm Pier – ab achtzehn in der Horror-Ecke! Wenn der Nebel über den Holzpier zieht und der Blitz einschlägt, wartet ein unheimlicher Schatten mit Hockey-Maske direkt neben dem Köder-Eimer!',
    preferredGender: 'female',
    accentHex: '#4ade80',
    secondaryHex: '#a855f7',
    bgTopHex: '#0a1414',
    bgBottomHex: '#1e2c26',
  },
];

const VHS_MAP: ReadonlyMap<string, VhsTapeSpec> = new Map(VHS_TAPES.map((t) => [t.id, t]));

export function getVhsTapeById(id: string): VhsTapeSpec | null {
  return VHS_MAP.get(id) ?? null;
}

export function extractRentedVhsIds(inventory: Readonly<Record<string, number>>): VhsTapeId[] {
  const rented: VhsTapeId[] = [];
  for (let i = 0; i < VHS_TAPES.length; i++) {
    const tape = VHS_TAPES[i];
    if ((inventory[tape.id] ?? 0) > 0) {
      rented.push(tape.id);
    }
  }
  return rented;
}
