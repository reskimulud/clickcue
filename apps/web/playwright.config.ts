import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3177';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
// Use the full Chromium renderer for consistent font metrics in headless runs.
const chromium = { channel: 'chromium', launchOptions: { executablePath } };
const fullSuite = process.env.FULL_BROWSER_SUITE === '1';
const smokeOnly = fullSuite ? undefined : /@smoke/;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  updateSnapshots: 'none',
  failOnFlakyTests: !!process.env.CI,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 6_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.001 },
  },
  snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
  reporter: [
    [process.env.GITHUB_ACTIONS ? 'github' : 'list'],
    ['html', { open: 'never', outputFolder: './playwright-report' }],
  ],
  use: {
    baseURL,
    locale: 'en-US',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    video: process.env.CI ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
    actionTimeout: 7_000,
  },
  webServer: {
    command: 'npx --no-install next start -H 127.0.0.1 -p 3177',
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...chromium, viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', grep: /@mobile/, use: { ...devices['Pixel 7'], ...chromium } },
    {
      name: 'firefox',
      grep: smokeOnly,
      testIgnore: /(visual|offline)\.spec\.ts$/,
      use: { browserName: 'firefox' },
    },
    {
      name: 'webkit',
      grep: smokeOnly,
      testIgnore: /(visual|offline)\.spec\.ts$/,
      use: { browserName: 'webkit' },
    },
    ...(fullSuite
      ? [{ name: 'mobile-webkit', grep: /@mobile/, use: { ...devices['iPhone 13'] } }]
      : []),
  ],
});
