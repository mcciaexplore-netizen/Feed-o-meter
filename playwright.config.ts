import { defineConfig } from "@playwright/test";

/**
 * End-to-end test of the main flows (see e2e/ and README "Run the end-to-end test").
 * It starts the app with the mock backend (or reuses one that is already running on port 3000).
 *
 * Browser: by default Playwright's own Chromium (install once with `npx playwright install chromium`).
 * To use a browser you already have, set PW_CHANNEL, for example `PW_CHANNEL=msedge` (Windows) or `chrome`.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // the tests share one mock backend and reset it
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.PW_CHANNEL || undefined,
    trace: "retain-on-failure",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000",
        // the tests use the made-up sample events, never the real MCCIA website (set in .env.development)
        env: { EVENTS_API_URL: "" },
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
