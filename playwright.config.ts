import { defineConfig, devices } from "@playwright/test";
import {
  API_PORT,
  API_URL,
  API_VARS,
  IDP_PORT,
  IDP_URL,
  PERSIST_DIR,
  SPA_PORT,
  SPA_URL,
} from "./e2e/stack.mjs";

// Run with `pnpm e2e` (it builds the SPA in e2e mode and wipes state first). This file is
// evaluated by the runner and by every worker: keep it free of side effects.
const SYNC = /sync\.spec\.ts/;
const varFlags = Object.entries(API_VARS)
  .map(([k, v]) => `--var ${k}:${v}`)
  .join(" ");

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["json", { outputFile: "test-results/results.json" }],
  ],
  use: {
    baseURL: SPA_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] }, testIgnore: SYNC },
    { name: "pixel-7", use: { ...devices["Pixel 7"] }, testIgnore: SYNC },
    // iPhone viewport/UA on chromium: only the chromium build is installed locally and in CI.
    {
      name: "iphone-15",
      use: { ...devices["iPhone 15"], browserName: "chromium" },
      testIgnore: SYNC,
    },
    // Cross-device stories: one run, each test opens its own phone (Pixel 7) and laptop contexts.
    { name: "cross-device", use: { ...devices["Desktop Chrome"] }, testMatch: SYNC },
  ],
  webServer: [
    {
      name: "fake-google",
      command: "node tools/fake-google/server.mjs",
      env: { FAKE_IDP_PORT: String(IDP_PORT) },
      url: `${IDP_URL}/healthz`,
      reuseExistingServer: false,
      stdout: "pipe",
    },
    {
      name: "api",
      command: `apps/api/node_modules/.bin/wrangler dev --config apps/api/wrangler.jsonc --port ${API_PORT} --ip localhost ${varFlags} --persist-to ${PERSIST_DIR} --show-interactive-dev-session=false`,
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      stdout: "pipe",
      timeout: 60_000,
    },
    {
      name: "spa",
      command: `node_modules/.bin/vp preview --outDir dist-e2e --port ${SPA_PORT} --strictPort`,
      cwd: "apps/web",
      url: SPA_URL,
      reuseExistingServer: false,
      stdout: "pipe",
    },
  ],
});
