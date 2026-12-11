import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: [
        fileURLToPath(new URL("./index.html", import.meta.url)),
        fileURLToPath(new URL("./admin/index.html", import.meta.url)),
      ],
    },
  },
  server: {
    host: "127.0.0.1",
    port: 4300,
    strictPort: true,
    proxy: { "/v1": "http://127.0.0.1:4310" },
  },
  preview: {
    host: "127.0.0.1",
    port: 4300,
    strictPort: true,
    proxy: { "/v1": "http://127.0.0.1:4310" },
  },
});
