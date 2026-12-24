import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests (spec §15.3). They start the mock API and the dev server unless they
 * are already running. Override the ports with E2E_WEB_PORT / E2E_API_PORT.
 * Data is reset from mock-api/db.seed.json by `npm run e2e` before every run.
 */
const webPort = Number(process.env['E2E_WEB_PORT'] ?? 4200);
const apiPort = Number(process.env['E2E_API_PORT'] ?? 3000);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1, // tests share one JSON Server database
  retries: process.env['CI'] ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${webPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // Uses the installed Google Chrome; run `npx playwright install chromium` and drop `channel` to use bundled Chromium.
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1366, height: 900 } },
    },
  ],
  webServer: [
    {
      command: 'node mock-api/server.js',
      url: `http://localhost:${apiPort}/health`,
      reuseExistingServer: true,
      env: { PORT: String(apiPort), DELAY: '0' },
    },
    {
      command: `npx ng serve --port ${webPort} --proxy-config proxy.conf.json`,
      url: `http://localhost:${webPort}`,
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
});
