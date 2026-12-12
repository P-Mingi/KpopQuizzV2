import { defineConfig, devices } from '@playwright/test';

// ADS-READY-1 part B (lane C): the Playwright harness of the side ad test. Run from apps/quiz (see e2e/o1/ADS/README-RUN.txt for the three servers):
//   npx playwright test -c e2e/o1/ADS/playwright.ads.config.ts
// Only *.ads.ts files, so neither playwright.config.ts (*.spec.ts) nor playwright.o1.config.ts (*.o1.ts) collects them.
// No real request to Google: the ad script and the consent message are answered by a local stub (side-ad.ads.ts routes both hosts).
// Browser: the Chromium build of the installed Playwright (no download), or ADS_CHROMIUM when set.
const EXEC = process.env.ADS_CHROMIUM || undefined;
const LAUNCH = EXEC ? { launchOptions: { executablePath: EXEC } } : {};

export default defineConfig({
  testDir: '.',
  testMatch: /\.ads\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [['line']],
  outputDir: process.env.ADS_PW_OUT || 'test-results/ads',
  use: { headless: true, actionTimeout: 15_000, navigationTimeout: 60_000, ...devices['Desktop Chrome'], deviceScaleFactor: 1, ...LAUNCH },
});
