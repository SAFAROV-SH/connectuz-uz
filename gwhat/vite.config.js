import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Sayt connectuz.uz/gwhat/ manzilida ishlaydi
export default defineConfig({
  base: "/gwhat/",
  plugins: [react()],
  build: { outDir: "dist", assetsDir: "assets", emptyOutDir: true },
});
