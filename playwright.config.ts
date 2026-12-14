import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end suite. Runs the production build against a local PostgreSQL +
 * PostgREST stack built from the real migrations, with a mock Razorpay API.
 * Requires: local PostgreSQL (PGHOST/PGPORT), PostgREST binary (POSTGREST_BIN).
 */
const APP = "http://localhost:3210";

export default defineConfig({
  testDir: "e2e/tests",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: APP, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "tablet", use: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
    { name: "desktop", use: { viewport: { width: 1366, height: 900 } } },
  ],
  webServer: [
    { command: "node e2e/stack/gateway.mjs", port: 54321, reuseExistingServer: true },
    { command: "./e2e/stack/postgrest.sh", url: "http://localhost:54330/", reuseExistingServer: true },
    { command: "./e2e/stack/app.sh", url: APP, timeout: 300_000, reuseExistingServer: true },
  ],
});
