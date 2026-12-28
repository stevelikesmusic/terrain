import { defineConfig, devices } from '@playwright/test';

// A random port, so two sessions on one computer can test at once. Playwright's workers inherit it.
process.env.SMOKE_PORT ??= String(20_000 + Math.floor(Math.random() * 20_000));
const port = process.env.SMOKE_PORT;

// Proves the built game loads and responds. Without a real graphics card it says nothing about looks or speed.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*', // Every file here is a browser test, whatever it is called.
  forbidOnly: true,
  reporter: [['list'], ['./scripts/guard/skipped-browser-tests.ts']],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm --filter @terrain/server run start',
    env: { PORT: port },
    url: `http://127.0.0.1:${port}`,
  },
});
