import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const server = {
  host: "127.0.0.1", port: 4302, strictPort: true,
  proxy: { "/v1": "http://127.0.0.1:4310" },
};

export default defineConfig({
  base: "/admin/",
  publicDir: "../../packages/design-system/public",
  plugins: [react()],
  server,
  preview: server,
});
