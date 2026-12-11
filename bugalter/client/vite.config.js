import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Panel connectuz.uz/bugalter yo'lida turadi
export default defineConfig({
  base: '/bugalter/',
  plugins: [react()],
  server: {
    port: 5373,
    proxy: { '/bugalter/api': { target: 'http://127.0.0.1:3700', rewrite: (p) => p.replace(/^\/bugalter/, '') } },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1200 },
});
