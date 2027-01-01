import { defineConfig } from '@playwright/test';
import web from '../web/playwright.config';

const baseURL = 'http://127.0.0.1:3178';

export default defineConfig({
  ...web,
  testDir: './e2e',
  reporter: web.reporter,
  use: { ...web.use, baseURL, serviceWorkers: 'allow' },
  webServer: [
    { ...(web.webServer as { command: string; url: string }), cwd: '../web' },
    {
      command: 'node --import tsx e2e/server.ts',
      url: `${baseURL}/account/ok`,
      reuseExistingServer: false,
    },
  ],
  projects: web.projects?.filter((project) => project.name === 'chromium'),
});
