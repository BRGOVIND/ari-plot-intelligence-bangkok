import {defineConfig} from 'vite';

export default defineConfig({
  build: {rollupOptions: {output: {manualChunks(id) {
    if (id.includes('/node_modules/maplibre-gl/')) return 'maplibre';
    if (id.includes('/node_modules/three/')) return 'three';
  }}}},
});
