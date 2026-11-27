import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const LINES_FILE = join(ROOT, 'src', 'vehicles', 'kittLines.ts');
const OUT_DIR = join(ROOT, 'public', 'audio', 'kitt');

// Premade cultured/calm male voices well-suited for 1980s K.I.T.T. in German
const PREFERRED_VOICE_NAMES = ['daniel', 'george', 'brian', 'liam', 'chris', 'eric', 'callum'];
const FALLBACK_DANIEL_VOICE_ID = 'onwK4e9ZLuTAKqWW03F9'; // ElevenLabs premade "Daniel"

function loadLocalEnv() {
  const env = { ...process.env };
  for (const fileName of ['.env', '.env.local']) {
    const fullPath = join(ROOT, fileName);
    if (!existsSync(fullPath)) continue;
    const raw = readFileSync(fullPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  }
  return env;
}

function loadKittLines() {
  const src = readFileSync(LINES_FILE, 'utf8');
  const startMarker = '// @kitt-lines-start';
  const endMarker = '// @kitt-lines-end';
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);
  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    throw new Error('Marker @kitt-lines-start / @kitt-lines-end in kittLines.ts nicht gefunden.');
  }
  const block = src.slice(startIdx + startMarker.length, endIdx);
  const firstBrace = block.indexOf('{');
  const lastBrace = block.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace < 0) {
    throw new Error('JSON-Block für KITT_LINES konnte nicht gelesen werden.');
  }
  return JSON.parse(block.slice(firstBrace, lastBrace + 1));
}

async function resolveVoiceId(apiKey, explicitVoiceId, listOnly) {
  if (explicitVoiceId && !listOnly) {
    return { id: explicitVoiceId, name: 'Konfigurierte Voice-ID' };
  }

  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': apiKey },
    });
    if (res.ok) {
      const data = await res.json();
      const voices = Array.isArray(data.voices) ? data.voices : [];
      if (listOnly) {
        console.log('Verfügbare ElevenLabs-Stimmen:');
        for (const v of voices) {
          const gender = v.labels?.gender ?? '-';
          const desc = v.labels?.description ?? v.category ?? '';
          console.log(`  ${v.voice_id}  |  ${v.name} (${gender}, ${desc})`);
        }
        process.exit(0);
      }

      for (const preferred of PREFERRED_VOICE_NAMES) {
        const hit = voices.find((v) => String(v.name ?? '').toLowerCase().startsWith(preferred));
        if (hit) {
          return { id: hit.voice_id, name: hit.name };
        }
      }
      const anyMale = voices.find((v) => v.labels?.gender === 'male');
      if (anyMale) {
        return { id: anyMale.voice_id, name: anyMale.name };
      }
      if (voices.length > 0) {
        return { id: voices[0].voice_id, name: voices[0].name };
      }
    } else if (listOnly) {
      const errText = await res.text();
      throw new Error(`Voices-Abfrage fehlgeschlagen (${res.status}): ${errText}`);
    }
  } catch (err) {
    if (listOnly) throw err;
  }

  return { id: FALLBACK_DANIEL_VOICE_ID, name: 'Daniel (Premade Fallback)' };
}

async function synthesizeClip(apiKey, voiceId, text) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_64`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.62,
        similarity_boost: 0.78,
        style: 0.15,
        use_speaker_boost: true,
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`ElevenLabs TTS Fehler (${res.status}): ${errBody}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const listOnly = args.includes('--list-voices');
  const voiceArg = args.find((a) => a.startsWith('--voice='))?.slice('--voice='.length);

  const env = loadLocalEnv();
  const apiKey = env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    console.error(
      'Fehler: ELEVENLABS_API_KEY fehlt. Bitte in .env.local hinterlegen (ELEVENLABS_API_KEY=sk_...).'
    );
    process.exit(1);
  }

  const voice = await resolveVoiceId(apiKey, voiceArg || env.ELEVENLABS_VOICE_ID, listOnly);
  console.log(`Verwende ElevenLabs-Stimme: ${voice.name} (${voice.id})`);

  const linesByCategory = loadKittLines();
  mkdirSync(OUT_DIR, { recursive: true });

  let generatedCount = 0;
  let skippedCount = 0;
  let totalBytes = 0;

  for (const [category, lines] of Object.entries(linesByCategory)) {
    for (let idx = 0; idx < lines.length; idx++) {
      const clipId = `${category}_${idx}`;
      const outFile = join(OUT_DIR, `${clipId}.mp3`);
      if (!force && existsSync(outFile)) {
        skippedCount++;
        continue;
      }

      const text = lines[idx];
      process.stdout.write(`  Generiere ${clipId}.mp3 ... `);
      const mp3Buffer = await synthesizeClip(apiKey, voice.id, text);
      writeFileSync(outFile, mp3Buffer);
      generatedCount++;
      totalBytes += mp3Buffer.byteLength;
      console.log(`OK (${(mp3Buffer.byteLength / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(
    `\nFertig! Neu generiert: ${generatedCount}, übersprungen (bereits vorhanden): ${skippedCount}, Volumen neu: ${(totalBytes / 1024).toFixed(1)} KB.`
  );
}

main().catch((err) => {
  console.error('\nSprachgenerierung fehlgeschlagen:', err instanceof Error ? err.message : err);
  process.exit(1);
});
