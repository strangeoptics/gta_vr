# AGENTS.md — PALM CITY '86

Browser-based 3D open-world prototype in the style of GTA Vice City / GTA 6 (1980s Miami coastal district at Golden Hour / Dusk). See `GLOSSAR.md` for shared world terminology (blocks, landmarks, zones).

## Tech Stack & Core Rules
- **Stack:** TypeScript 5 (`strict`), Vite 6 (`base: './'`, split `manualChunks` in `vite.config.ts`), Three.js (WebGL2 + `EffectComposer`, 4× MSAA `HalfFloatType`, half-res `UnrealBloomPass`, `OutputPass`), Web Audio API, vanilla HTML/CSS.
- **Zero External Assets (with K.I.T.T. TTS exception):** 100% procedural geometry, `CanvasTexture`s, GLSL shaders, and Web Audio. Never add `.glb` or image files, and never place raw assets inside `src/`. The sole permitted static assets are pre-generated neural voice clips in `public/audio/kitt/*.mp3` (`npm run generate:voices`).
- **Language:** All visible UI text, prompts, and HUD labels must be in **German**.
- **Verification:** Run `npm run check:all` (`npm run check` + `npm run audit:perf` + `npm run build`) after changes — must pass with **0 TypeScript errors**, **0 rule/VR-budget violations**, and **0 chunk-size warnings**. Use `npm run audit:geometry` (`GeometryAuditor.ts`) when debugging floating, buried, or overlapping 3D geometry.

## Coordinate System & Scale
- **1 unit = 1 meter** (`+X` = East: Boardwalk → Beach → Ocean, `-Z` = North).
- **Single source of truth:** `src/world/CityLayout.ts` (`ROAD_WIDTH = 20`, `BLOCK_SIZE = 96`, 2×2 city grid `[-126, 126]`, boardwalk `x ∈ [126, 142]`, beach `x ∈ [142, 222]`, `WATER_Y = -1.45`). Always derive placements from layout constants rather than hardcoding coordinates.

## Architecture & Module Layers
- `src/main.ts` & `src/types.ts` — Thin entry point (renderer, post-FX, `renderer.compile()`, WebXR hookup, main loop) and shared contracts (`World`, `AABB`, `InputState`, `HudState`, `BlockConfig`). Never put economy, shop, or input logic in `main.ts`.
- `src/game/` — Session & orchestration: `GameSession.ts` (economy, inventory, profile persistence, `WorldHookRouter`, `findNearestInteractable`), `InteractionResolver.ts` (`[F]` priority), `GameplayEvents.ts`, `MenuCoordinator.ts`, `InputController.ts`.
- `src/engine/` — `Physics.ts` (cylinder-vs-AABB sliding + step-up `MAX_STEP_HEIGHT = 0.28`, 2-circle vehicle collision), `RagdollSystem.ts`, `SpatialGrid.ts` (`O(1)` 2D hash grids), `PerfMonitor.ts`, `GeometryAuditor.ts`, `mathUtils.ts`, `storageUtils.ts`.
- `src/world/kit/` — Mandatory procedural kit: `BuildKit.ts` (`WorldBuilder` with `shell`/`detail` LOD tiers, sub-chunking, `flush()` static batching), `MaterialLibrary.ts` (`getSolidMaterial`, `createCanvas`, `getCachedTexture`, bloom guards), `ArchitectureKit.ts`, `PropKit.ts`, `SignageGenerator.ts`, `CharacterFactory.ts`, `AnimalFactory.ts`, `WorldValidator.ts`.
- `src/world/` — `CityBuilder.ts` (orchestrates sky/PMREM, fixed lights, roads, blocks, ocean, spatial grids → returns `World`), `PortalCulling.ts`, `Textures.ts`, plus self-contained district/landmark subfolders (`hotel/`, `harbor/`, `nightclub/`, `supermarket/`, `bazooka/`, `georgian/`, `paynspray/`, `petshop/`, `police/`, `wildlife/`, `prehistoric/`, `backrooms/`, etc.).
- `src/player/`, `src/vehicles/`, `src/police/` — Player controller/avatar/loadout/combat (`WeaponCombat.ts`), land & sea vehicles (`VehicleSystem.ts`, `VesselSystem.ts`, `TrafficController.ts`, `VehicleKit.ts`, K.I.T.T./DeLorean VFX), wanted levels & police AI.
- `src/vr/`, `src/audio/`, `src/hud/` & `src/ui/` — Quest 3 WebXR rig/hands/grab/menus (`VrSystem.ts`), procedural Web Audio + German TTS (`AudioEngine.ts`, `germanSpeech.ts`), rotating 2D radar (`Minimap.ts`), DOM HUD (`HudController.ts`), DevPanel, and shared `domUtils.ts`.

### Docking New Systems
- Attach new world systems to `World` (`colliders`, `solidVehicleColliders`, `worldMeshes`, `queryColliders`, `queryVehicleColliders`, `queryCameraMeshes`, `getGroundHeight(x, z)`, `update(elapsed, dt, playerPos)`). Set `reserved: true` on a `BlockConfig` to clear a block for custom hero landmarks.
- Keep initially hidden markers, VFX pools, and dynamic job props inside a dedicated subsystem `THREE.Group` rather than directly on `scene` (`CityBuilder.ts` wraps 1986 content in `cityEraRoot` so child `.visible = false` states survive era switches).

## Hard Performance & Visual Constraints
- **Fixed light budget:** Never add/remove Three.js lights outside `CityBuilder.ts` or toggle `.visible` at runtime; only modulate `.intensity`.
- **Bloom discipline (`threshold: 0.86`):** Only thin neon tubes, neon signs, lamp bulbs, and vehicle lights may use `emissiveIntensity > 1.0`. Large surfaces (walls, roofs, ground, water) must stay `<= 0.35`.
- **GPU-friendly roads:** Keep asphalt dry and matte (`roughness >= 0.9`, `envMapIntensity = 0`, no puddle roughness/bump maps).
- **Prevent Z-fighting & shadow acne:** Never place coplanar faces at identical coordinates (`>= 0.08 m` vertical gap between exterior volumes and interior slabs, `>= 0.02 m` offset for carpets/decals, `receiveShadow = false` on interior slabs, `sun.shadow.normalBias >= 0.06`).
- **Batching, 2-tier District LOD & Portal Culling (VR critical):**
  - Build every walkable interior inside a dedicated `interiorGroup` (`new WorldBuilder(ctx, '...', interiorGroup)`), register a `PortalZoneSpec` in `PortalCuller` (`CityBuilder.ts`), and wire `setForceAllVisible` for `renderer.compile()` warmup.
  - Always call `wb.flush()` on every `WorldBuilder` (enforced by `npm run check`). Put structural/skyline/glowing meshes in `tier: 'shell'` and sub-meter clutter/trim in `tier: 'detail'` (or `registerDetailLodGroup` for `InstancedMesh` clutter; disable `castShadow` below `0.85 m`). Never leave `> 65` unbatched `THREE.Mesh` siblings under one group (enforced by `npm run audit:perf`).
  - Spawn humanoid NPCs via `CharacterFactory.ts` and animals via `AnimalFactory.ts`. Guard per-frame limb/head rotations with `if (!rig.shouldAnimateJoints) continue;` while keeping root movement separate.
  - Cap `texture.anisotropy <= 4` on color maps and `<= 2` on roughness/data maps, add distance-LOD to procedural shaders, and gate expensive per-frame effects (`Reflector` mirrors, live `CanvasTexture` TVs/minimaps) by room bounds or view hemisphere.
- **Walkable geometry:** Register player-solid boxes in `colliders`, car-solid boxes in `solidVehicleColliders`, and camera-occluding meshes in `worldMeshes`. Keep stair/ramp step rises `<= 0.24 m`.

## Code Quality Guardrails
- **Kit-first & shared helpers:** Build 3D content via `src/world/kit/` instead of raw `new THREE.Mesh` / duplicate material loops. Reuse `domUtils.ts` (`getRequiredElement`, `hexToCss`), `createCanvas` (`MaterialLibrary.ts`), `mathUtils.ts`, and `findNearestInteractable` (`GameSession.ts`).
- **Module & function size:** Split landmarks/systems into focused submodules (`Textures`, `Interior`, `Staff`, etc.) before a file exceeds ~800 lines or a function exceeds ~200 lines. Break large `update()` loops into named phase helpers.
- **Zero hot-loop allocations & dirty-checked UI:** Never allocate `Vector3`/`Matrix4`/`Box3`/`BufferGeometry`/`Material` inside `update()`, `animate()`, or combat/VFX hot paths — use scratch objects and pools. Always dirty-check before mutating DOM in `HudController.ts`.
- **Strict typing, clean lifecycles & zero dead code:** Never use `any`, `as any`, `@ts-ignore`, or `@ts-expect-error` (enforced by `npm run check`). Expose `dispose()` on controllers with `window`/`document` listeners, and delete superseded legacy code in the same change.
