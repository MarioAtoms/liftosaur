import { defineConfig, devices } from "@playwright/test";

const port = 4173;

export default defineConfig({
  testDir: "tests-pages",
  outputDir: "test-results/pages",
  timeout: 60000,
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"]],
  use: {
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    baseURL: `http://localhost:${port}`,
    testIdAttribute: "data-testid",
    serviceWorkers: "allow",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node scripts/servePages.js",
    url: `http://localhost:${port}/liftosaur/app/`,
    reuseExistingServer: !process.env.CI,
  },
});
