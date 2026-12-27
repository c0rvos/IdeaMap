import { defineConfig } from "@playwright/test";

const production = process.env.PLAYWRIGHT_PRODUCTION === "1";
const baseURL = production ? "http://localhost:4173" : "http://localhost:5173";

export default defineConfig({
  testDir: "./tests",
  timeout: 30000,
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    headless: true,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  outputDir: "test-results/browser",
  webServer: {
    command: production
      ? "npm run preview -- --host 0.0.0.0 --port 4173"
      : "npm run dev -- --host 0.0.0.0",
    url: baseURL,
    reuseExistingServer: true,
  },
});
