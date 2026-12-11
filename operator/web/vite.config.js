import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Yig'ish sozlamasi.
 *
 * `base` — panel nginx orqali `/operator/` ostida turadi, ya'ni yig'ilgan
 * JS va CSS havolalari ham shu prefiks bilan boshlanishi kerak. Usiz
 * brauzer ularni saytning ildizidan qidirardi va sahifa bo'sh ochilardi.
 *
 * `proxy` — faqat ishlab chiqish uchun: `npm run web:dev` da interfeys
 * 5173-portda, API esa 3500-da turadi. Proksisiz brauzer so'rovni
 * boshqa manbaga (origin) yuborgan bo'lardi va cookie ketmasdi.
 */
export default defineConfig({
  plugins: [react()],
  base: '/operator/',
  server: {
    port: 5173,
    proxy: {
      '/operator/api': {
        target: 'http://127.0.0.1:3500',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
