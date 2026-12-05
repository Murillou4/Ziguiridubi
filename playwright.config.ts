import { defineConfig, devices } from '@playwright/test';

const testUrl = process.env.ZIGUIRIDUBI_TEST_URL;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: testUrl ?? 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        browserName: 'chromium',
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 }
      }
    },
    {
      name: 'mobile-chromium',
      use: {
        browserName: 'chromium',
        ...devices['iPhone 13']
      }
    },
    ...(process.env.ZIGUIRIDUBI_BROWSER_MATRIX ? [
      { name: 'mobile-webkit', testMatch: ['**/mobile-rendering.spec.ts', '**/title-menu.spec.ts'], use: { ...devices['iPhone 13'] } },
      { name: 'desktop-firefox', testMatch: ['**/mobile-rendering.spec.ts', '**/title-menu.spec.ts'], use: { ...devices['Desktop Firefox'] } }
    ] : [])
  ],
  webServer: testUrl ? undefined : {
    command: 'npm run dev -- --host 127.0.0.1',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
