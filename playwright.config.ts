import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

for (const f of [".env.test.local", ".env.local"]) if (existsSync(f)) process.loadEnvFile(f);
const baseURL = process.env.APP_URL ?? "http://localhost:3000";

/**
 * E2E tests run against a real Next.js server + local Supabase (no mocks).
 * Start Supabase (`npm run db:start`), create the test owner (see TEST_PLAN.md), then `npm run test:e2e`.
 * If nothing listens on APP_URL, Playwright builds nothing — it starts `next start` (run `npm run build` first).
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["json", { outputFile: "reports/e2e.json" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: { command: "npm run start", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"], testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, dependencies: ["setup"], testMatch: /mobile\.spec\.ts/ },
  ],
});
