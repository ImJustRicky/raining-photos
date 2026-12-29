import { defineConfig } from "vite";

const server = `http://127.0.0.1:${process.env["RAINING_PHOTOS_PORT"] ?? 7246}`;

export default defineConfig({
  build: {
    outDir: "dist/page",
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
  },
  server: {
    host: "127.0.0.1",
    proxy: { "/api": { target: server, changeOrigin: true } },
  },
});
