import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const apiTarget = process.env.API_PROXY_TARGET || "http://127.0.0.1:8001";
const proxy = { "/api": apiTarget, "^/admin(?:/|$)": { target: apiTarget, changeOrigin: false } };

export default defineConfig({
  plugins: [reactRouter()],
  css: { postcss: { plugins: [] } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "127.0.0.1", port: 4190, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 4191, strictPort: true, proxy },
});


