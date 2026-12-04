import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against PRODUCTION builds (`next start`), never the dev server.
 *  - port 3100: normal build (`npm run build`), Supabase env vars present (dummy values are fine)
 *  - port 3101: `npm run build:e2e`, built WITHOUT Supabase env vars (NEXT_PUBLIC_* are fixed at build time)
 * The AI endpoint is always mocked inside the tests, so no API credits are spent.
 */
const configured = "http://127.0.0.1:3100";
const unconfigured = "http://127.0.0.1:3101";
const env = { ANTHROPIC_API_KEY: "", PORT: "" };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { trace: "on-first-retry", screenshot: "only-on-failure" },
  projects: [
    { name: "supabase-configured", testIgnore: [/\.unconfigured\.spec\.ts/, /mobile\.spec\.ts/], use: { ...devices["Desktop Chrome"], baseURL: configured } },
    { name: "supabase-missing", testMatch: /\.unconfigured\.spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: unconfigured } },
    { name: "mobile", testMatch: /mobile\.spec\.ts/, use: { ...devices["Pixel 7"], baseURL: configured } },
  ],
  webServer: [
    { command: "npx next start -p 3100 -H 127.0.0.1", url: configured, reuseExistingServer: !process.env.CI, timeout: 60_000, env },
    { command: "NEXT_DIST_DIR=.next-unconfigured npx next start -p 3101 -H 127.0.0.1", url: unconfigured, reuseExistingServer: !process.env.CI, timeout: 60_000, env },
  ],
});
