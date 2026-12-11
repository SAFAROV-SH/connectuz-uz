import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Sayt connectuz.uz/founder/ ostida joylashgan
export default defineConfig({
  base: '/founder/',
  plugins: [react()],
})
