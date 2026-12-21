import { defineConfig, devices } from '@playwright/test';

const staging = process.env.E2E_MODE === 'staging';
const baseURL = staging ? process.env.E2E_BASE_URL : 'http://127.0.0.1:3100';

if (staging && !baseURL) {
  throw new Error('E2E_BASE_URL is required when E2E_MODE=staging');
}

export default defineConfig({
  testDir: './e2e',
  testMatch: staging ? ['**/staging-smoke.spec.ts', '**/vendor-licensing.spec.ts', '**/compatibility-licensing.spec.ts', '**/guide-licensing.spec.ts', '**/rating-licensing.spec.ts', '**/customer-licensing.spec.ts', '**/admin-licensing.spec.ts', '**/blog-live.spec.ts'] : ['**/blog-live.spec.ts', '**/journeys.spec.ts', '**/help-center.spec.ts', '**/api-reference.spec.ts', '**/mobile-bottom-navigation.spec.ts', '**/product-reactions.spec.ts', '**/promotional-carousel.spec.ts', '**/header-navigation.spec.ts', '**/tripgic.spec.ts', '**/startup-storage.spec.ts'],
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
    serviceWorkers: staging ? 'allow' : 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: process.env.PLAYWRIGHT_SKIP_VIDEO === '1' ? 'off' : 'retain-on-failure',
    // Optional preinstalled browser for restricted/offline development images.
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {
      launchOptions: {
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
      },
    } : {}),
  },
  // Loaded CI/dev boxes serve cold route chunks slowly; polls return as soon
  // as the condition holds, so a generous ceiling only slows real failures.
  expect: { timeout: 30_000 },
  timeout: 120_000,
  projects: [
    {
      name: staging ? 'staging-chromium' : 'mocked-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: staging
    ? undefined
    : {
        command: 'npm run dev -- --hostname 0.0.0.0 --port 3100',
        env: {
          ...process.env,
          NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=3072',
        },
        url: 'http://127.0.0.1:3100/portal',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
