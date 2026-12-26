import { defineConfig } from '@playwright/test';
import config from '../playwright.config';

export default defineConfig({
  testDir: '.',
  testMatch: 'audio.spec.ts',
  workers: 1,
  timeout: 120000,
  reporter: 'list',
  webServer: { ...(config.webServer as { command: string; url: string }), cwd: '..' },
  use: {
    ...config.use,
    ...config.projects?.[0]?.use,
    trace: 'off',
    video: 'off',
    actionTimeout: 15000,
  },
});
