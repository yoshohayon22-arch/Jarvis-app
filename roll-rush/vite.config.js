import { defineConfig } from 'vite';

// base relative : le dossier dist/ marche tel quel, sur n'importe quel hébergeur ou sous-dossier.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
});
