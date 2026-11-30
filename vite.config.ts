import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { multiplayerRelayPlugin } from './scripts/mp-relay.mjs';
import { editorSavePlugin } from './scripts/editor-save-plugin.mjs';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins:
    mode === 'vr'
      ? [basicSsl(), multiplayerRelayPlugin(), editorSavePlugin()]
      : [multiplayerRelayPlugin(), editorSavePlugin()],
  server: mode === 'vr' ? { host: true } : undefined,
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 550,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/jsm/postprocessing') ||
            id.includes('node_modules/three/examples/jsm/shaders')) {
            return 'three-postfx';
          }
          if (id.includes('node_modules/three')) {
            return 'three-core';
          }
          if (
            id.includes('/src/net/') ||
            id.includes('\\src\\net\\')
          ) {
            return 'multiplayer';
          }
          if (
            id.includes('/src/zombie/') ||
            id.includes('\\src\\zombie\\')
          ) {
            return 'zombie';
          }
          if (
            id.includes('/src/world/kit/') ||
            id.includes('\\src\\world\\kit\\') ||
            id.includes('/src/world/editor/') ||
            id.includes('\\src\\world\\editor\\') ||
            id.includes('/src/engine/') ||
            id.includes('\\src\\engine\\') ||
            id.includes('CityLayout.ts') ||
              id.includes('CliffCoastLayout.ts') ||
              id.endsWith('/src/world/Textures.ts') ||
              id.endsWith('\\src\\world\\Textures.ts') ||
              id.includes('NewsTvController.ts') ||
              id.includes('VhsCatalog.ts') ||
              id.includes('VhsTvRenderer.ts') ||
              id.includes('germanSpeech.ts') ||
              id.includes('PlayerLoadout.ts') ||
              id.includes('NavalHullGeometry.ts') ||
              id.includes('WildlifeModels.ts')
          ) {
  return 'world-kit';
}
          if (
            id.includes('/src/world/space/') ||
            id.includes('\\src\\world\\space\\')
          ) {
            return 'world-space';
          }
          if (
  id.includes('/src/world/cliffcoast/') ||
  id.includes('\\src\\world\\cliffcoast\\')
) {
  return 'world-cliffcoast';
}
if (
  id.includes('/src/world/nightclub/') ||
  id.includes('\\src\\world\\nightclub\\')
) {
  return 'world-nightclub';
}
if (
  id.includes('/src/world/supermarket/') ||
  id.includes('\\src\\world\\supermarket\\') ||
  id.includes('/src/world/bazooka/') ||
  id.includes('\\src\\world\\bazooka\\') ||
  id.includes('/src/world/petshop/') ||
  id.includes('\\src\\world\\petshop\\') ||
  id.includes('/src/world/videostore/') ||
  id.includes('\\src\\world\\videostore\\') ||
  id.includes('StorefrontBlock.ts')
) {
  return 'world-storefronts';
}
if (
  id.includes('/src/world/harbor/') ||
  id.includes('\\src\\world\\harbor\\') ||
  id.includes('/src/world/fishing/') ||
  id.includes('\\src\\world\\fishing\\')
) {
  return 'world-harbor';
}
if (id.includes('/src/world/') || id.includes('\\src\\world\\')) {
  return 'world';
}
return undefined;
        },
      },
    },
  },
}));
