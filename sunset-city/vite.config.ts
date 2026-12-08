import { defineConfig } from 'vite';

// Configuration Vite : chemins relatifs pour pouvoir héberger le jeu n'importe où.
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 6000 },
});
