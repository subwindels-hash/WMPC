import { defineConfig, devices } from '@playwright/test';

// Real API / real local PostgreSQL. Start both servers and run the local-only
// seed-assistant-evidence.ts first. No response interception or fake catalogue.
export default defineConfig({
  testDir: './e2e', testMatch: '**/assistant-real.spec.ts', workers: 1, fullyParallel: false,
  timeout: 90000, expect: { timeout: 15000 }, reporter: [['list']],
  outputDir: 'test-results/assistant-real',
  use: { baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3000', trace: 'retain-on-failure', screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote', '--use-gl=angle', '--use-angle=swiftshader'] } : {},
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }, { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }],
});
