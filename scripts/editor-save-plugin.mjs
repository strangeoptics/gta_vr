import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap
const EPS = 1e-4;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function roundCoord(n) {
  return Math.round(n * 10000) / 10000;
}

function sanitizeOverrides(raw) {
  if (!isPlainObject(raw)) {
    throw new Error('Feld "overrides" muss ein JSON-Objekt sein.');
  }
  const clean = {};
  const keys = Object.keys(raw).sort();
  for (const id of keys) {
    if (typeof id !== 'string' || id.length === 0) continue;
    const entry = raw[id];
    if (!isPlainObject(entry)) continue;
    const out = {};
    if (isFiniteNumber(entry.dx) && Math.abs(entry.dx) >= EPS) out.dx = roundCoord(entry.dx);
    if (isFiniteNumber(entry.dy) && Math.abs(entry.dy) >= EPS) out.dy = roundCoord(entry.dy);
    if (isFiniteNumber(entry.dz) && Math.abs(entry.dz) >= EPS) out.dz = roundCoord(entry.dz);
    if (isFiniteNumber(entry.rotX) && Math.abs(entry.rotX) >= EPS) out.rotX = roundCoord(entry.rotX);
    if (isFiniteNumber(entry.rotY) && Math.abs(entry.rotY) >= EPS) out.rotY = roundCoord(entry.rotY);
    if (isFiniteNumber(entry.rotZ) && Math.abs(entry.rotZ) >= EPS) out.rotZ = roundCoord(entry.rotZ);
    if (isFiniteNumber(entry.scaleX) && Math.abs(entry.scaleX - 1) >= EPS) out.scaleX = roundCoord(entry.scaleX);
    if (isFiniteNumber(entry.scaleY) && Math.abs(entry.scaleY - 1) >= EPS) out.scaleY = roundCoord(entry.scaleY);
    if (isFiniteNumber(entry.scaleZ) && Math.abs(entry.scaleZ - 1) >= EPS) out.scaleZ = roundCoord(entry.scaleZ);
    if (entry.deleted === true) out.deleted = true;
    if (Object.keys(out).length > 0) {
      clean[id] = out;
    }
  }
  return clean;
}

function sanitizePlacedProps(raw) {
  if (!Array.isArray(raw)) {
    throw new Error('Feld "placedProps" muss ein JSON-Array sein.');
  }
  const clean = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    if (
      typeof item.id !== 'string' ||
      item.id.length === 0 ||
      typeof item.type !== 'string' ||
      item.type.length === 0 ||
      !isFiniteNumber(item.x) ||
      !isFiniteNumber(item.y) ||
      !isFiniteNumber(item.z)
    ) {
      continue;
    }
    const out = {
      id: item.id,
      type: item.type,
      x: roundCoord(item.x),
      y: roundCoord(item.y),
      z: roundCoord(item.z),
    };
    if (isFiniteNumber(item.rotX) && Math.abs(item.rotX) >= EPS) out.rotX = roundCoord(item.rotX);
    if (isFiniteNumber(item.rotY) && Math.abs(item.rotY) >= EPS) out.rotY = roundCoord(item.rotY);
    if (isFiniteNumber(item.rotZ) && Math.abs(item.rotZ) >= EPS) out.rotZ = roundCoord(item.rotZ);
    if (isFiniteNumber(item.scale) && Math.abs(item.scale - 1) >= EPS) out.scale = roundCoord(item.scale);
    if (typeof item.label === 'string' && item.label.length > 0) out.label = item.label;
    clean.push(out);
  }
  return clean;
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Anfrage überschreitet das 2-MB-Limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Vite dev-server plugin that persists desktop world-editor changes directly to:
 * - `src/world/editor/world-overrides.json`
 * - `src/world/editor/placed-props.json`
 * Only active during `vite` dev server sessions (never bundled into production).
 */
export function editorSavePlugin() {
  return {
    name: 'palm-city-editor-save',
    apply: 'serve',
    configureServer(server) {
      const rootDir = server.config.root || process.cwd();
      const overridesPath = join(rootDir, 'src', 'world', 'editor', 'world-overrides.json');
      const placedPropsPath = join(rootDir, 'src', 'world', 'editor', 'placed-props.json');

      server.middlewares.use('/__editor/data', (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        try {
          const overrides = JSON.parse(readFileSync(overridesPath, 'utf8'));
          const placedProps = JSON.parse(readFileSync(placedPropsPath, 'utf8'));
          sendJson(res, 200, { ok: true, overrides, placedProps });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : 'Fehler beim Lesen der Editor-Dateien.',
          });
        }
      });

      server.middlewares.use('/__editor/save', async (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        try {
          const rawBody = await readRequestBody(req);
          const parsed = JSON.parse(rawBody);
          if (!isPlainObject(parsed)) {
            sendJson(res, 400, { ok: false, error: 'Ungültiges JSON-Payload.' });
            return;
          }

          const overrides = sanitizeOverrides(parsed.overrides ?? {});
          const placedProps = sanitizePlacedProps(parsed.placedProps ?? []);

          mkdirSync(dirname(overridesPath), { recursive: true });
          writeFileSync(overridesPath, `${JSON.stringify(overrides, null, 2)}\n`, 'utf8');
          writeFileSync(placedPropsPath, `${JSON.stringify(placedProps, null, 2)}\n`, 'utf8');

          sendJson(res, 200, {
            ok: true,
            overrideCount: Object.keys(overrides).length,
            placedPropCount: placedProps.length,
          });
        } catch (err) {
          sendJson(res, 400, {
            ok: false,
            error: err instanceof Error ? err.message : 'Fehler beim Speichern der Editor-Dateien.',
          });
        }
      });
    },
  };
}
