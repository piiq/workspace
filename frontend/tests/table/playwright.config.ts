import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: process.env.TABLE_TEST_BASE_URL ?? "http://127.0.0.1:1421",
    headless: true,
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: process.env.TABLE_TEST_BASE_URL
    ? undefined
    : {
        cwd: fileURLToPath(new URL("../../", import.meta.url)),
        command: "bun x vite --config tests/table/vite.config.ts",
        url: "http://127.0.0.1:1421/tests/table/renderer.html",
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
      },
});
