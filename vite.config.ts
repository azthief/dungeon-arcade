import { defineConfig } from 'vite';
import { optimizeAssets } from './scripts/optimize-assets.mjs';

const release = process.env.RENDER_GIT_COMMIT?.slice(0, 12) ?? '';

export default defineConfig({
  base: './',
  plugins: [optimizeAssets(release, process.env.RENDER_GIT_COMMIT)],
  define: { 'import.meta.env.VITE_ASSET_VERSION': JSON.stringify(release) },
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: ['index.html', 'boss-preview.html', 'spell-preview.html'],
      output: {
        manualChunks: {
          phaser: ['phaser'],
          three: ['three'],
        },
      },
    },
  },
});
