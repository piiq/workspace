import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
const root = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig({
  root,
  cacheDir: `${root}node_modules/.vite-table-tests`,
  plugins: [react()],
  resolve: { alias: { "~": `${root}src` } },
  server: { host: "127.0.0.1", port: 1421, strictPort: true, hmr: false },
  optimizeDeps: { entries: ["tests/table/renderer.html"] },
  worker: { format: "es" },
});
