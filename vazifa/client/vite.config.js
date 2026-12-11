import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Ilova connectuz.uz/vazifa yo'lida turadi — barcha asset manzillari shu prefiks bilan
  base: '/vazifa/',
  plugins: [react()],
  server: {
    port: 5273,
    proxy: {
      '/vazifa/api': { target: 'http://127.0.0.1:3400', rewrite: (p) => p.replace(/^\/vazifa/, '') },
      '/vazifa/uploads': { target: 'http://127.0.0.1:3400', rewrite: (p) => p.replace(/^\/vazifa/, '') },
    },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 900 },
});
