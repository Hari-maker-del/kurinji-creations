import { defineConfig } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";

// Tests run against the local stack only; .env.local is written by scripts/local-stack/start.sh.
if (existsSync(".env.local")) for (const line of readFileSync(".env.local", "utf8").split("\n")) { const m = /^([A-Z_]+)=(.*)$/.exec(line); if (m) process.env[m[1]] ??= m[2]; }
const db = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/127\.0\.0\.1|localhost/.test(db)) throw new Error("End-to-end tests place orders, so they only run against the local stack. Start it with scripts/local-stack/start.sh.");

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
export default defineConfig({
  testDir: "tests/e2e", timeout: 45_000, expect: { timeout: 10_000 }, workers: 4, fullyParallel: false, reporter: [["list"]],
  use: { baseURL: "http://localhost:3000", trace: "off", screenshot: "only-on-failure", launchOptions: existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {}, ...phone },
  webServer: { command: "npx next start -p 3000", url: "http://localhost:3000", reuseExistingServer: true, timeout: 60_000 },
});
