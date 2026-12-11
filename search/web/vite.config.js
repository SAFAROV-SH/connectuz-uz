import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Ilova nginx orqasida `/search/` ostida turadi. `base` shu prefiksni
// bundle manzillariga yozadi, `import.meta.env.BASE_URL` esa ish vaqtida
// API va router uchun ishlatiladi — prefiks bir joyda boshqariladi.
const BASE = `${(process.env.BASE_PATH || '/search').replace(/\/+$/, '')}/`;

export default defineConfig({
  base: BASE,
  plugins: [react()],
  build: {
    // Express `public/` ni statik beradi — build to'g'ridan o'sha yerga tushadi
    outDir: '../public',
    emptyOutDir: true,
    sourcemap: false,
    // Fayl nomlarida hash bor, shuning uchun Cloudflare ularni bemalol
    // keshlashi mumkin: kod o'zgarsa nom o'zgaradi.
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: {
    port: 5300,
    proxy: { [`${BASE}api`]: { target: 'http://127.0.0.1:3300', changeOrigin: true } },
  },
});
