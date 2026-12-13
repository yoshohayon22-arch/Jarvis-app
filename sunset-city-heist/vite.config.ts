import { defineConfig } from 'vite';

// Rapier est livré en WebAssembly inclus (version -compat) : aucune config spéciale.
export default defineConfig({
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
});
