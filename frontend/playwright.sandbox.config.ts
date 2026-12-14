import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/licensing-sandbox.spec.ts',
  workers: 1,
  timeout: 100_000,
  expect: { timeout: 8000 },
  webServer: {
    command: 'npm --prefix ../backend run -s license:dashboard',
    url: baseURL,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 20000 },
  },
  use: {
    baseURL,
    serviceWorkers: 'block',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
});
