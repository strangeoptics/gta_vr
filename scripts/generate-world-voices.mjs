import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const LINES_FILE = join(ROOT, 'src', 'audio', 'voiceLines.ts');
const AUDIO_ROOT = join(ROOT, 'public', 'audio');

// Distinct premade ElevenLabs voices per role for rich 1986 character contrast
const PACK_CONFIG = {
  police: {
    envVoiceVar: 'ELEVENLABS_VOICE_POLICE',
    preferredNames: ['charlotte', 'alice', 'sarah', 'matilda', 'rachel', 'aria'],
    preferredGender: 'female',
    fallbackVoiceId: 'XB0fDUnXU5powFXDhCwa', // Charlotte
    voiceSettings: {
      stability: 0.72,
      similarity_boost: 0.8,
      style: 0.12,
      use_speaker_boost: true,
    },
  },
  radio: {
    envVoiceVar: 'ELEVENLABS_VOICE_RADIO',
    preferredNames: ['charlie', 'chris', 'liam', 'josh', 'brian', 'adam'],
    preferredGender: 'male',
    fallbackVoiceId: 'IKne3meq5aSn9XLyUdCD', // Charlie
    voiceSettings: {
      stability: 0.48,
      similarity_boost: 0.78,
      style: 0.42,
      use_speaker_boost: true,
    },
  },
  space: {
    envVoiceVar: 'ELEVENLABS_VOICE_SPACE',
    preferredNames: ['lily', 'sarah', 'rachel', 'george', 'daniel', 'dorothy'],
    preferredGender: 'female',
    fallbackVoiceId: 'EXAVITQu4vr4xnSDxMaL', // Sarah
    voiceSettings: {
      stability: 0.82,
      similarity_boost: 0.76,
      style: 0.05,
      use_speaker_boost: true,
    },
  },
  checkout: {
    envVoiceVar: 'ELEVENLABS_VOICE_CHECKOUT',
    preferredNames: ['liam', 'will', 'eric', 'jessica', 'matilda', 'chris'],
    preferredGender: 'male',
    fallbackVoiceId: 'TX3LPaxmHKxFdv7VOQHJ', // Liam
    voiceSettings: {
      stability: 0.58,
      similarity_boost: 0.78,
      style: 0.25,
      use_speaker_boost: true,
    },
  },
  enzo: {
    envVoiceVar: 'ELEVENLABS_VOICE_ENZO',
    preferredNames: ['george', 'callum', 'bill', 'adam', 'brian', 'roger'],
    preferredGender: 'male',
    fallbackVoiceId: 'JBFqnCBsd6RMkjVDRZzb', // George
    voiceSettings: {
      stability: 0.54,
      similarity_boost: 0.8,
      style: 0.34,
      use_speaker_boost: true,
    },
  },
  paynspray: {
    envVoiceVar: 'ELEVENLABS_VOICE_PAYNSPRAY',
    preferredNames: ['brian', 'chris', 'roger', 'bill', 'eric', 'daniel'],
    preferredGender: 'male',
    fallbackVoiceId: 'nPczCjzI2devNBz1zQrb', // Brian
    voiceSettings: {
      stability: 0.56,
      similarity_boost: 0.78,
      style: 0.28,
      use_speaker_boost: true,
    },
  },
  zombie_news: {
    envVoiceVar: 'ELEVENLABS_VOICE_ZOMBIE_NEWS',
    preferredNames: ['daniel', 'adam', 'bill', 'chris', 'eric', 'brian'],
    preferredGender: 'male',
    fallbackVoiceId: 'onwK4e9ZLuTAKqWW03F9', // Daniel — authoritative news anchor that scales into dramatic urgency
    voiceSettings: {
      stability: 0.6,
      similarity_boost: 0.8,
      style: 0.35,
      use_speaker_boost: true,
    },
    // Escalating vocal urgency per outbreak phase (lower stability + higher style + faster pace)
    categoryVoiceSettings: {
      phase1: { stability: 0.74, similarity_boost: 0.8, style: 0.14, speed: 1.0, use_speaker_boost: true },
      phase2: { stability: 0.5, similarity_boost: 0.8, style: 0.45, speed: 1.06, use_speaker_boost: true },
      phase3: { stability: 0.34, similarity_boost: 0.82, style: 0.72, speed: 1.12, use_speaker_boost: true },
      phase4: { stability: 0.22, similarity_boost: 0.84, style: 0.9, speed: 1.17, use_speaker_boost: true },
      defense_start: { stability: 0.36, similarity_boost: 0.82, style: 0.68, speed: 1.1, use_speaker_boost: true },
      defense_clear: { stability: 0.46, similarity_boost: 0.8, style: 0.56, speed: 1.04, use_speaker_boost: true },
    },
  },
};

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

function loadVoicePacks() {
  const src = readFileSync(LINES_FILE, 'utf8');
  const startMarker = '// @voice-packs-start';
  const endMarker = '// @voice-packs-end';
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);
  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    throw new Error('Marker @voice-packs-start / @voice-packs-end in voiceLines.ts nicht gefunden.');
  }
  const block = src.slice(startIdx + startMarker.length, endIdx);
  const firstBrace = block.indexOf('{');
  const lastBrace = block.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace < 0) {
    throw new Error('JSON-Block für WORLD_VOICE_LINES konnte nicht gelesen werden.');
  }
  return JSON.parse(block.slice(firstBrace, lastBrace + 1));
}

async function fetchAvailableVoices(apiKey) {
  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': apiKey },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.voices) ? data.voices : [];
  } catch {
    return [];
  }
}

function resolvePackVoice(packName, voices, env, usedVoiceIds) {
  const cfg = PACK_CONFIG[packName];
  const explicitId = env[cfg.envVoiceVar];
  if (explicitId) {
    return { id: explicitId, name: `${cfg.envVoiceVar}` };
  }

  for (const preferred of cfg.preferredNames) {
    const hit = voices.find(
      (v) =>
        String(v.name ?? '').toLowerCase().startsWith(preferred) &&
        !usedVoiceIds.has(v.voice_id)
    );
    if (hit) {
      usedVoiceIds.add(hit.voice_id);
      return { id: hit.voice_id, name: hit.name };
    }
  }

  const genderMatch = voices.find(
    (v) => v.labels?.gender === cfg.preferredGender && !usedVoiceIds.has(v.voice_id)
  );
  if (genderMatch) {
    usedVoiceIds.add(genderMatch.voice_id);
    return { id: genderMatch.voice_id, name: genderMatch.name };
  }

  return { id: cfg.fallbackVoiceId, name: `${packName} (Premade Fallback)` };
}

async function synthesizeClip(apiKey, voiceId, text, voiceSettings) {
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
      voice_settings: voiceSettings,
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
  const packArg = args.find((a) => a.startsWith('--pack='))?.slice('--pack='.length);
  const selectedPacks =
    packArg && packArg !== 'all'
      ? packArg.split(',').map((s) => s.trim())
      : ['police', 'radio', 'space', 'checkout', 'enzo', 'paynspray', 'zombie_news'];

  const env = loadLocalEnv();
  const apiKey = env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    console.error(
      'Fehler: ELEVENLABS_API_KEY fehlt. Bitte in .env.local hinterlegen (ELEVENLABS_API_KEY=sk_...).'
    );
    process.exit(1);
  }

  const allPacks = loadVoicePacks();
  const voices = await fetchAvailableVoices(apiKey);
  const usedVoiceIds = new Set();

  let generatedCount = 0;
  let skippedCount = 0;
  let totalBytes = 0;
  let totalChars = 0;

  for (const packName of selectedPacks) {
    const categories = allPacks[packName];
    const cfg = PACK_CONFIG[packName];
    if (!categories || !cfg) {
      throw new Error(`Unbekanntes Voice-Pack: ${packName}`);
    }

    const voice = resolvePackVoice(packName, voices, env, usedVoiceIds);
    const outDir = join(AUDIO_ROOT, packName);
    mkdirSync(outDir, { recursive: true });
    console.log(`\n=== Pack "${packName}" · Stimme: ${voice.name} (${voice.id}) ===`);

    for (const [category, lines] of Object.entries(categories)) {
      for (let idx = 0; idx < lines.length; idx++) {
        const clipId = `${category}_${idx}`;
        const outFile = join(outDir, `${clipId}.mp3`);
        if (!force && existsSync(outFile)) {
          skippedCount++;
          continue;
        }

        const text = lines[idx];
        totalChars += text.length;
        const effectiveSettings = cfg.categoryVoiceSettings?.[category] ?? cfg.voiceSettings;
        process.stdout.write(`  Generiere ${packName}/${clipId}.mp3 (${text.length} Zeichen) ... `);
        const mp3Buffer = await synthesizeClip(apiKey, voice.id, text, effectiveSettings);
        writeFileSync(outFile, mp3Buffer);
        generatedCount++;
        totalBytes += mp3Buffer.byteLength;
        console.log(`OK (${(mp3Buffer.byteLength / 1024).toFixed(1)} KB)`);
      }
    }
  }

  console.log(
    `\nFertig! Neu generiert: ${generatedCount} (${totalChars} Zeichen), übersprungen: ${skippedCount}, Volumen neu: ${(totalBytes / 1024).toFixed(1)} KB.`
  );
}

main().catch((err) => {
  console.error('\nSprachgenerierung fehlgeschlagen:', err instanceof Error ? err.message : err);
  process.exit(1);
});
