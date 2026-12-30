import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // rutas relativas: funciona en GitHub Pages (subcarpeta) y en local
  server: { port: 5173, open: false },
  build: { chunkSizeWarningLimit: 1500, target: 'es2022' },
});
