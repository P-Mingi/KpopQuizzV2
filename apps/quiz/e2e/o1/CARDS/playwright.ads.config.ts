import { defineConfig, devices } from '@playwright/test';

// ADS-READY-1 lane B: the harness of playwright.kpopcards.config.ts for the ads spec only, with a browser path from the environment
// (ADS_CHROMIUM) for a machine whose cached Chromium is not the one this Playwright version expects. Run from apps/quiz:
//   ADS_CHROMIUM=<path to chrome-headless-shell> KC_BASE_URL=http://127.0.0.1:3171 ./node_modules/.bin/playwright test -c e2e/o1/CARDS/playwright.ads.config.ts
export default defineConfig({
  testDir: './kpopcards',
  testMatch: /ads-shards\.kc\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [['line']],
  use: {
    headless: true,
    actionTimeout: 15_000,
    navigationTimeout: 90_000,
    ...devices['Desktop Chrome'],
    deviceScaleFactor: 1,
    viewport: { width: 1280, height: 860 },
    ...(process.env.ADS_CHROMIUM ? { launchOptions: { executablePath: process.env.ADS_CHROMIUM } } : {}),
  },
  projects: [{ name: 'chromium' }],
});
