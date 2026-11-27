import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

/**
 * Installs a lightweight headless HTMLCanvasElement / 2D context shim so procedural
 * CanvasTexture generators in `src/world/` run in Node without a browser or GPU.
 */
function installHeadlessDomShim() {
  const gradientStub = { addColorStop() {} };
  const make2dContext = (canvas) => {
    const base = {
      canvas,
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '16px sans-serif',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      shadowColor: 'rgba(0,0,0,0)',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      createLinearGradient: () => gradientStub,
      createRadialGradient: () => gradientStub,
      createConicGradient: () => gradientStub,
      createPattern: () => ({}),
      measureText: (text) => ({ width: String(text ?? '').length * 8 }),
      getLineDash: () => [],
      getImageData: (_x, _y, w, h) => ({
        data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
        width: w,
        height: h,
      }),
      createImageData: (w, h) => ({
        data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
        width: w,
        height: h,
      }),
    };
    return new Proxy(base, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    });
  };

  const makeDomStub = () =>
    new Proxy(
      {
        style: {},
        dataset: {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          return () => {};
        },
        set(target, prop, value) {
          target[prop] = value;
          return true;
        },
      }
    );

  globalThis.document = {
    body: makeDomStub(),
    getElementById: () => makeDomStub(),
    querySelector: () => makeDomStub(),
    addEventListener() {},
    removeEventListener() {},
    createElement(tag) {
      if (String(tag).toLowerCase() === 'canvas') {
        const canvas = {
          width: 256,
          height: 256,
          style: {},
          getContext(type) {
            return type === '2d' ? make2dContext(canvas) : null;
          },
          addEventListener() {},
          removeEventListener() {},
        };
        return canvas;
      }
      return makeDomStub();
    },
  };

  if (typeof globalThis.window === 'undefined') {
    globalThis.window = globalThis;
  }
}

async function main() {
  installHeadlessDomShim();

  const args = process.argv.slice(2);
  const outFlagIdx = args.indexOf('--out');
  const outFile = outFlagIdx >= 0 && args[outFlagIdx + 1] ? resolve(args[outFlagIdx + 1]) : null;
  const jsonMode = args.includes('--json');

  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });

  try {
    const THREE = await import('three');
    const { buildWorld } = await vite.ssrLoadModule('/src/world/CityBuilder.ts');
    const { auditWorldGeometry, formatAuditReportMarkdown } = await vite.ssrLoadModule(
      '/src/engine/GeometryAuditor.ts'
    );

    const scene = new THREE.Scene();
    const world = buildWorld(scene, null, {});
    world.setForceAllVisible?.(true);
    const report = auditWorldGeometry(scene, world);
    world.setForceAllVisible?.(false);

    if (jsonMode) {
      const payload = JSON.stringify(report, null, 2);
      if (outFile) writeFileSync(outFile, payload, 'utf8');
      else console.log(payload);
      return;
    }

    const markdown = formatAuditReportMarkdown(report);
    if (outFile) {
      writeFileSync(outFile, markdown, 'utf8');
      console.log(`Geometrie-Audit Bericht gespeichert unter: ${outFile}`);
    }
    console.log(markdown);
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error('Fehler beim Ausführen des Geometrie-Audits:', err);
  process.exit(1);
});
