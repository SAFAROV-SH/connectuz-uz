import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Ilova `connectuz.uz/bot/` ostida yashaydi — `base` shuning uchun.
// Yig'ilgan fayllar `dist/` ga tushadi, Express o'shani tarqatadi.
export default defineConfig({
  plugins: [react()],
  base: '/bot/',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Manba xaritalari kerak emas: sahifa telefonda ochiladi
    sourcemap: false,
  },
  server: {
    // `npm run dev` da API ni ishlab turgan serverdan olamiz
    proxy: { '/bot/api': 'http://127.0.0.1:3310', '/bot/thumb': 'http://127.0.0.1:3310' },
  },
});
