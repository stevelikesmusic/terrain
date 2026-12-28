import { defineConfig, devices } from '@playwright/test';

const port = 4173;

// Proves the built game loads and responds. Without a real graphics card it says nothing about looks or speed.
export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm --filter @terrain/server run start',
    env: { PORT: String(port) },
    url: `http://127.0.0.1:${port}`,
  },
});
