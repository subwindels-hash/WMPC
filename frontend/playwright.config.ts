import { defineConfig, devices } from '@playwright/test';

const staging = process.env.E2E_MODE === 'staging';
const baseURL = staging ? process.env.E2E_BASE_URL : 'http://127.0.0.1:3100';

if (staging && !baseURL) {
  throw new Error('E2E_BASE_URL is required when E2E_MODE=staging');
}

export default defineConfig({
  testDir: './e2e',
  testMatch: staging ? '**/staging-smoke.spec.ts' : '**/journeys.spec.ts',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [['github'], ['line'], ['html', { outputFolder: 'playwright-report', open: 'never' }]]
    : [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  expect: { timeout: 10_000 },
  timeout: 45_000,
  projects: [
    {
      name: staging ? 'staging-chromium' : 'mocked-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: staging
    ? undefined
    : {
        command: 'npm run dev -- --hostname 127.0.0.1 --port 3100',
        url: 'http://127.0.0.1:3100/portal',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
