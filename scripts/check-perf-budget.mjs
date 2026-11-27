import { createServer } from 'vite';

/**
 * Headless DOM / 2D Canvas / Storage shim so the entire procedural PALM CITY '86
 * world (`buildWorld`) builds and updates in Node without a browser or GPU (~1.3s).
 */
function installHeadlessEnvShim() {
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

  const memoryStore = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memoryStore.has(k) ? memoryStore.get(k) : null),
    setItem: (k, v) => memoryStore.set(k, String(v)),
    removeItem: (k) => memoryStore.delete(k),
  };

  const makeClassList = () => ({
    add() {},
    remove() {},
    toggle() {},
    contains: () => false,
  });

  const makeDomStub = () =>
    new Proxy(
      {
        style: {},
        dataset: {},
        classList: makeClassList(),
        children: [],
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
          classList: makeClassList(),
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

const VR_SHADOW_HALF_EXTENT = 68; // Matches CityBuilder VR_SHADOW_HALF_EXTENT = 64m + margin

/**
 * Traverses only visible scene subtrees (`obj.visible === true`) and counts:
 * - `meshObjects`: active Three.js Mesh / InstancedMesh nodes in the scene graph
 * - `localShadowCasters`: active shadow-casting meshes within the ±68m VR sun shadow box
 * - `triangles`: active triangles across all visible geometry
 */
function measureVisibleScene(scene, focusPos, shadowAutoUpdate) {
  let meshObjects = 0;
  let localShadowCasters = 0;
  let triangles = 0;

  const walk = (obj) => {
    if (!obj.visible) return;

    if (obj.isMesh) {
      const geo = obj.geometry;
      const pos = geo?.attributes?.position;
      const triPerInstance = geo?.index
        ? Math.floor(geo.index.count / 3)
        : pos
          ? Math.floor(pos.count / 3)
          : 0;
      const instanceCount = obj.isInstancedMesh ? obj.count : 1;

      if (instanceCount > 0 && triPerInstance > 0) {
        meshObjects++;
        triangles += triPerInstance * instanceCount;

        if (shadowAutoUpdate && obj.castShadow) {
          if (!focusPos || obj.isInstancedMesh) {
            localShadowCasters++;
          } else {
            if (!geo.boundingSphere) geo.computeBoundingSphere();
            const bs = geo.boundingSphere;
            const e = obj.matrixWorld.elements;
            const wx = bs ? e[0] * bs.center.x + e[4] * bs.center.y + e[8] * bs.center.z + e[12] : e[12];
            const wz = bs ? e[2] * bs.center.x + e[6] * bs.center.y + e[10] * bs.center.z + e[14] : e[14];
            const rad = bs ? bs.radius : 8;
            if (
              Math.abs(wx - focusPos.x) <= VR_SHADOW_HALF_EXTENT + rad &&
              Math.abs(wz - focusPos.z) <= VR_SHADOW_HALF_EXTENT + rad
            ) {
              localShadowCasters++;
            }
          }
        }
      }
    }

    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i]);
    }
  };

  walk(scene);
  return { meshObjects, localShadowCasters, triangles };
}

/**
 * Legacy pre-WorldBuilder groups have fixed frozen ceilings so they cannot grow worse;
 * every NEW group in the project must stay <= 65 direct plain Mesh children!
 */
const LEGACY_GROUP_MESH_CAPS = new Map([
  ['CityEra1986Root', 115],
  ['HederaArtDecoHotel', 350],
  ['HederaLobbyInterior', 345],
  ['HederaFloor3Interior', 165],
  ['SunwaveSurfRental', 95],
  ['Nightclub:Vfx', 120], // Pooled laser/confetti/spot VFX nodes
]);

function findUnbatchedMeshExplosions(scene, defaultCap = 65) {
  const offenders = [];
  const walk = (obj, path) => {
    const name = obj.name || '';
    const label = name ? `${path}/${name}` : path;

    // WorldBuilder `:shell` and `:detail` buckets hold merged meshes + multi-material boxes (e.g. ISO containers)
    const isBuilderTierGroup = name.endsWith(':shell') || name.endsWith(':detail');
    if (!isBuilderTierGroup) {
      let directPlainMeshes = 0;
      for (let i = 0; i < obj.children.length; i++) {
        const ch = obj.children[i];
        if (ch.isMesh && !ch.isInstancedMesh) {
          directPlainMeshes++;
        }
      }
      const cap = LEGACY_GROUP_MESH_CAPS.get(name) ?? defaultCap;
      if (directPlainMeshes > cap) {
        offenders.push({ path: label, count: directPlainMeshes, cap });
      }
    }

    for (let i = 0; i < obj.children.length; i++) {
      const ch = obj.children[i];
      if (!ch.isMesh) walk(ch, label);
    }
  };
  walk(scene, 'Scene');
  return offenders;
}

const VR_BUDGETS = {
  maxVisibleMeshesOutdoor: 3250, // 360° active scene graph (before camera frustum culling); unculled baseline is ~6,521
  maxVisibleMeshesClub: 800,
  maxLocalShadowCastersOutdoor: 520,
  maxVisibleTrianglesOutdoor: 345_000,
  maxVisibleTrianglesClub: 125_000,
  minPortalZones: 10,
  minDetailLodChunks: 18,
  minManagedNpcs: 90,
};

async function main() {
  installHeadlessEnvShim();
  const jsonMode = process.argv.includes('--json');
  const origWarn = console.warn;
  console.warn = (...args) => {
    if (typeof args[0] === 'string' && args[0].includes("parameter '")) return;
    origWarn(...args);
  };

  const t0 = performance.now();
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });

  try {
    const THREE = await import('three');
    const { buildWorld } = await vite.ssrLoadModule('/src/world/CityBuilder.ts');
    const { getDetailLodStats } = await vite.ssrLoadModule('/src/world/kit/BuildKit.ts');
    const { getNpcLodStats } = await vite.ssrLoadModule('/src/world/kit/CharacterFactory.ts');

    const mockRenderer = {
      shadowMap: { enabled: true, autoUpdate: true, needsUpdate: false },
    };

    const scene = new THREE.Scene();
    const world = buildWorld(scene, mockRenderer, {});
    scene.updateMatrixWorld(true);

    const errors = [];

    // 1. Unbatched sibling mesh explosion check
    const explosions = findUnbatchedMeshExplosions(scene, 65);
    for (const ex of explosions) {
      errors.push(
        `[Unbatched-Meshes] Gruppe '${ex.path}' enthält ${ex.count} direkte Einzel-Meshes (Limit: ${ex.cap}) — bitte WorldBuilder + flush() oder InstancedMesh nutzen!`
      );
    }

    // 2. Measure 100% unculled baseline for comparison
    world.setForceAllVisible?.(true);
    mockRenderer.shadowMap.autoUpdate = true;
    const baseline = measureVisibleScene(scene, null, true);
    world.setForceAllVisible?.(false);

    // 3. Registry health checks
    const initProbe = new THREE.Vector3(172, 0.6, 15);
    world.setVrMode?.(true, initProbe);
    world.update(1.0, 0.016, initProbe);

    const portalInit = world.getPortalCullingStats?.() ?? { culled: 0, total: 0 };
    const detailInit = getDetailLodStats();
    const npcInit = getNpcLodStats();

    if (portalInit.total < VR_BUDGETS.minPortalZones) {
      errors.push(
        `[Portal-Culling] Zu wenige Portal-Zonen registriert (${portalInit.total} < ${VR_BUDGETS.minPortalZones})`
      );
    }
    if (detailInit.total < VR_BUDGETS.minDetailLodChunks) {
      errors.push(
        `[Detail-LOD] Zu wenige Bezirks-Detail-Chunks registriert (${detailInit.total} < ${VR_BUDGETS.minDetailLodChunks})`
      );
    }
    if (npcInit.total < VR_BUDGETS.minManagedNpcs) {
      errors.push(
        `[NPC-LOD] Zu wenige verwaltete NPCs registriert (${npcInit.total} < ${VR_BUDGETS.minManagedNpcs})`
      );
    }

    // 4. Evaluate 5 representative VR hotspots
    const hotspots = [
      {
        name: 'Palm Beach (Ufer)',
        pos: new THREE.Vector3(172, 0.6, 15),
        indoorClub: false,
        minPortalCulled: 9,
      },
      {
        name: 'Ocean Drive Mitte (Hotel Hedera)',
        pos: new THREE.Vector3(116, 0.2, -10),
        indoorClub: false,
        minPortalCulled: 7,
      },
      {
        name: 'Club Eclipse — Tanzfläche (Innen)',
        pos: new THREE.Vector3(62, 0.3, 175),
        indoorClub: true,
        minPortalCulled: 9,
      },
      {
        name: 'Palm Harbor (Marina / Frachthafen)',
        pos: new THREE.Vector3(135, 0.3, -245),
        indoorClub: false,
        minPortalCulled: 8,
      },
      {
        name: 'Skid Row (Zeltlager)',
        pos: new THREE.Vector3(-58, 0.2, 86),
        indoorClub: false,
        minPortalCulled: 8,
      },
      {
        name: 'Cliffside Villa (Felsküste / Pool)',
        pos: new THREE.Vector3(138, 8.4, 522),
        indoorClub: false,
        minPortalCulled: 9,
      },
    ];

    const results = [];
    for (const spot of hotspots) {
      world.setVrMode?.(true, spot.pos);
      world.update(2.0, 0.016, spot.pos);
      scene.updateMatrixWorld(true);

      const metrics = measureVisibleScene(scene, spot.pos, mockRenderer.shadowMap.autoUpdate);
      const portal = world.getPortalCullingStats?.() ?? { culled: 0, total: 0 };
      const detail = getDetailLodStats();
      const npc = getNpcLodStats();

      const maxMeshes = spot.indoorClub
        ? VR_BUDGETS.maxVisibleMeshesClub
        : VR_BUDGETS.maxVisibleMeshesOutdoor;
      const maxTris = spot.indoorClub
        ? VR_BUDGETS.maxVisibleTrianglesClub
        : VR_BUDGETS.maxVisibleTrianglesOutdoor;

      if (metrics.meshObjects > maxMeshes) {
        errors.push(
          `[VR-Mesh-Budget] '${spot.name}' überschreitet sichtbares Mesh-Budget (${metrics.meshObjects} > ${maxMeshes})`
        );
      }
      if (!spot.indoorClub && metrics.localShadowCasters > VR_BUDGETS.maxLocalShadowCastersOutdoor) {
        errors.push(
          `[VR-Shadow-Budget] '${spot.name}' überschreitet lokales VR-Shadow-Caster-Budget (${metrics.localShadowCasters} > ${VR_BUDGETS.maxLocalShadowCastersOutdoor})`
        );
      }
      if (spot.indoorClub && mockRenderer.shadowMap.autoUpdate) {
        errors.push(
          `[Club-Occlusion] Sonnen-Shadow-Map wurde im fensterlosen Club Eclipse nicht pausiert!`
        );
      }
      if (metrics.triangles > maxTris) {
        errors.push(
          `[VR-Triangle-Budget] '${spot.name}' überschreitet Dreiecks-Budget (${metrics.triangles} > ${maxTris})`
        );
      }
      if (portal.culled < spot.minPortalCulled) {
        errors.push(
          `[Portal-Culling] '${spot.name}' blendet zu wenige Innenräume aus (${portal.culled}/${portal.total}, erwartet >= ${spot.minPortalCulled})`
        );
      }

      results.push({
        spot: spot.name,
        meshObjects: metrics.meshObjects,
        meshSavedPct: Math.round((1 - metrics.meshObjects / baseline.meshObjects) * 100),
        localShadowCasters: metrics.localShadowCasters,
        triangles: metrics.triangles,
        triSavedPct: Math.round((1 - metrics.triangles / baseline.triangles) * 100),
        portal: `${portal.culled}/${portal.total}`,
        detailCulled: `${detail.culled}/${detail.total}`,
        npc: `V:${npc.full} P:${npc.proxy} A:${npc.culled}`,
      });
    }

    const durationMs = Math.round(performance.now() - t0);

    if (jsonMode) {
      console.log(JSON.stringify({ ok: errors.length === 0, durationMs, baseline, results, errors }, null, 2));
    } else {
      console.log(
        `\nVR-Performance-Budget-Audit (${durationMs} ms) — Ungecullte 100%-Baseline: ${baseline.meshObjects} Meshes | ${(baseline.triangles / 1000).toFixed(1)}k Dreiecke\n`
      );
      for (const r of results) {
        console.log(
          `  • ${r.spot.padEnd(35)} | ${String(r.meshObjects).padStart(4)} Meshes (-${String(r.meshSavedPct).padStart(2)}%) | ${String(r.localShadowCasters).padStart(3)} VR-Shadow | ${(r.triangles / 1000).toFixed(1).padStart(5)}k Δ (-${String(r.triSavedPct).padStart(2)}%) | Portal ${r.portal} | Detail-Aus ${r.detailCulled} | NPC [${r.npc}]`
        );
      }
      console.log('');
    }

    if (errors.length > 0) {
      console.error('VR-Performance-Budget-Check FEHLGESCHLAGEN:\n' + errors.map((e) => '  - ' + e).join('\n'));
      process.exitCode = 1;
    } else if (!jsonMode) {
      console.log('✓ Alle VR-Performance-Budgets, Portal-Zonen und LOD-Stufen eingehalten.');
    }
  } finally {
    console.warn = origWarn;
    await vite.close();
  }
}

main().catch((err) => {
  console.error('Fehler beim Ausführen des VR-Performance-Audits:', err);
  process.exit(1);
});
