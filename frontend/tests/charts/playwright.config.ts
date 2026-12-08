import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: process.env.CHART_TEST_BASE_URL ?? "http://127.0.0.1:1421",
    headless: true,
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.CHART_TEST_BASE_URL
    ? undefined
    : {
        cwd: fileURLToPath(new URL("../../", import.meta.url)),
        command: "bun x vite --config tests/table/vite.config.ts",
        url: "http://127.0.0.1:1421/tests/charts/renderer.html",
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
      },
});
