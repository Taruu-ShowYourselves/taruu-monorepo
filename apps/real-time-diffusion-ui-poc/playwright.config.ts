import { defineConfig } from '@playwright/test';

/**
 * The browser acceptance (docs/REAL_TIME_DIFFUSION_UI.md §10) runs against the
 * one-origin dev server (`pnpm dev`, port 3200, fronting the site's dev
 * server). Stable Chrome, headed, on the device's GPU, as residents run it:
 * headless Chrome takes another compositing path, which measures the environment.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3200',
    channel: 'chrome',
    headless: false,
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
});
