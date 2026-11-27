import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, 'src');

const FORBIDDEN_ASSET_EXTS = new Set([
  '.glb', '.gltf', '.obj', '.fbx',
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg',
  '.mp3', '.wav', '.ogg', '.flac',
]);

function walkFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

const errors = [];
const allSrcFiles = walkFiles(SRC_DIR);

// 1. Zero external assets check
for (const file of allSrcFiles) {
  const ext = extname(file).toLowerCase();
  if (FORBIDDEN_ASSET_EXTS.has(ext)) {
    errors.push(`[Zero-Assets] Externe Asset-Datei gefunden: ${relative(ROOT, file)}`);
  }
}

// 2. Fixed light budget check (lights only allowed in CityBuilder.ts)
const lightRegex = /new\s+THREE\.(DirectionalLight|HemisphereLight|PointLight|SpotLight|AmbientLight)\s*\(/g;
for (const file of allSrcFiles) {
  if (!file.endsWith('.ts')) continue;
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  const matches = [...content.matchAll(lightRegex)];
  if (matches.length > 0 && rel !== 'src/world/CityBuilder.ts') {
    errors.push(`[Light-Budget] Zusätzliche Three.js-Lichter außerhalb von CityBuilder.ts in ${rel} (${matches.length}x)`);
  }
}

// 3. Dry matte asphalt & sun shadow.normalBias check in CityBuilder.ts
const cityBuilder = readFileSync(join(SRC_DIR, 'world', 'CityBuilder.ts'), 'utf8');
const normalBiasMatch = cityBuilder.match(/sun\.shadow\.normalBias\s*=\s*([0-9.]+)/);
if (!normalBiasMatch || Number(normalBiasMatch[1]) < 0.06) {
  errors.push(`[Shadow-Acne] sun.shadow.normalBias muss >= 0.06 sein (gefunden: ${normalBiasMatch?.[1] ?? 'fehlt'})`);
}
if (!cityBuilder.includes('envMapIntensity: 0.0') || !/roughness:\s*0\.9[0-9]*/.test(cityBuilder)) {
  errors.push('[Asphalt] Asphalt-Material in CityBuilder.ts muss trocken/matt sein (roughness >= 0.9, envMapIntensity: 0.0)');
}

// 4. Walkable step height check in Physics.ts
const physics = readFileSync(join(SRC_DIR, 'engine', 'Physics.ts'), 'utf8');
const stepMatch = physics.match(/MAX_STEP_HEIGHT\s*=\s*([0-9.]+)/);
if (!stepMatch || Number(stepMatch[1]) < 0.24) {
  errors.push(`[Step-Up] MAX_STEP_HEIGHT in Physics.ts unerwartet: ${stepMatch?.[1] ?? 'fehlt'}`);
}

// 5. Bloom threshold check in main.ts
const mainTs = readFileSync(join(SRC_DIR, 'main.ts'), 'utf8');
if (!mainTs.includes('0.86')) {
  errors.push('[Bloom] Erwarteter UnrealBloomPass-Threshold 0.86 in src/main.ts nicht gefunden');
}

// 6. Strict TypeScript discipline (no any / @ts-ignore / @ts-expect-error)
const tsEscapeRegex = /(:\s*any\b|\bas\s+any\b|@ts-ignore|@ts-expect-error)/g;
for (const file of allSrcFiles) {
  if (!file.endsWith('.ts')) continue;
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  const matches = [...content.matchAll(tsEscapeRegex)];
  if (matches.length > 0) {
    errors.push(`[TypeSafety] Verbotenes TypeScript-Escape (${matches[0][0].trim()}) in ${rel} (${matches.length}x)`);
  }
}

// 7. Mobile-VR Anisotropy cap (never set texture.anisotropy > 4)
const anisotropyRegex = /\.anisotropy\s*=\s*(\d+)/g;
for (const file of allSrcFiles) {
  if (!file.endsWith('.ts')) continue;
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  for (const m of content.matchAll(anisotropyRegex)) {
    const val = Number(m[1]);
    if (val > 4) {
      errors.push(`[VR-Anisotropy] Zu hohe anisotrope Filterung (${val} > 4) in ${rel}`);
    }
  }
}

// 8. WorldBuilder.flush() discipline (every file constructing WorldBuilder must flush its static batches)
for (const file of allSrcFiles) {
  if (!file.endsWith('.ts')) continue;
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (rel === 'src/world/kit/BuildKit.ts') continue;
  const content = readFileSync(file, 'utf8');
  if (content.includes('new WorldBuilder(') && !content.includes('.flush()')) {
    errors.push(`[WorldBuilder-Flush] 'new WorldBuilder(' ohne '.flush()' in ${rel} — statische Geometrie bleibt ungemergt!`);
  }
}

// 9. Core VR culling & LOD hooks wired in CityBuilder.ts
for (const requiredHook of ['portalCuller.update(', 'updateAllDetailLods(', 'updateAllNpcLods(']) {
  if (!cityBuilder.includes(requiredHook)) {
    errors.push(`[VR-LOD-Wiring] Pflicht-Aufruf '${requiredHook}' fehlt in src/world/CityBuilder.ts`);
  }
}

if (errors.length > 0) {
  console.error('Engine-Regel-Check FEHLGESCHLAGEN:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

console.log(`Engine-Regel-Check bestanden (${allSrcFiles.length} Dateien geprüft, 0 Verstöße).`);
