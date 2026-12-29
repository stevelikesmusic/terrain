import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import tuning from './shared/tuning/tuning.json' with { type: 'json' };

// A random port, so two sessions on one computer can test at once. Playwright's workers inherit it.
process.env.SMOKE_PORT ??= String(20_000 + Math.floor(Math.random() * 20_000));
const port = process.env.SMOKE_PORT;
// The real saved game and history are in `data/`, and a test must never touch them.
process.env.SMOKE_DATA ??= mkdtempSync(join(tmpdir(), 'terrain-smoke-'));
const data = process.env.SMOKE_DATA;
// The longest day allowed, so that the sun is still rising however long the tests before take.
const longDay = join(data, 'tuning.json');
const { dayLightSeconds } = tuning.sky;
writeFileSync(
  longDay,
  JSON.stringify({
    ...tuning,
    sky: { ...tuning.sky, dayLightSeconds: { ...dayLightSeconds, value: dayLightSeconds.max } },
  }),
);

// Proves the built game loads and responds. Without a real graphics card it says nothing about looks or speed.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*', // Every file here is a browser test, whatever it is called.
  forbidOnly: true,
  // Many tests mostly wait, for example for a lost connection to be noticed, so CI's two processors can run two.
  ...(process.env.CI ? { workers: 2 } : {}),
  reporter: [
    ['list'],
    ['./scripts/guard/skipped-browser-tests.ts'],
    ['./scripts/testing/what-happened.ts'],
  ],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm --filter @terrain/server run start',
    env: { PORT: port, TERRAIN_DATA: data, TERRAIN_TUNING: longDay },
    url: `http://127.0.0.1:${port}`,
  },
});
