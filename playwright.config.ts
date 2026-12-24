import { defineConfig, devices } from "@playwright/test";

// Regression pack. Runs against a site that is already running
// (default http://localhost:3001, override with E2E_BASE_URL) and the
// database in DATABASE_URL, which must be a local or dev database, never
// production. See docs/REGRESSION.md.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3001";

export default defineConfig({
  testDir: "e2e",
  // One worker: tests share one database, and the discount rules depend on
  // which addresses and phones have already ordered.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e-report" }]],
  outputDir: "e2e-results",
  use: {
    baseURL,
    // Uses the Chrome already installed, so no browser download is needed.
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "logic", testDir: "e2e/logic", use: { channel: undefined } },
    { name: "setup", testMatch: /global\.setup\.ts/, teardown: "teardown" },
    { name: "teardown", testMatch: /global\.teardown\.ts/ },
    {
      name: "laptop",
      testIgnore: /logic\//,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1366, height: 900 } },
    },
    {
      name: "mobile",
      testIgnore: /logic\//,
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"], channel: "chrome" },
    },
  ],
});
