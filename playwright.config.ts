import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { everyoneIsGrown } from './server/testing/grown.ts';
import tuning from './shared/tuning/tuning.json' with { type: 'json' };

// A random port, so two sessions on one computer can test at once. Playwright's workers inherit it.
process.env.SMOKE_PORT ??= String(20_000 + Math.floor(Math.random() * 20_000));
const port = process.env.SMOKE_PORT;
// The real saved game and history are in `data/`, and a test must never touch them.
if (!process.env.SMOKE_DATA) {
  process.env.SMOKE_DATA = mkdtempSync(join(tmpdir(), 'terrain-smoke-'));
  everyoneIsGrown(process.env.SMOKE_DATA);
}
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
  reporter: [
    ['list'],
    ['./scripts/guard/skipped-browser-tests.ts'],
    ['./scripts/testing/what-happened.ts'],
  ],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  // Test machines have no graphics card, and draw a full picture only twice a second. The game is drawn here with a
  // quarter of the points, and everything keeps its place and size on the screen.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], deviceScaleFactor: 0.5 } }],
  webServer: {
    command: 'pnpm --filter @terrain/server run start',
    env: { PORT: port, TERRAIN_DATA: data, TERRAIN_TUNING: longDay },
    url: `http://127.0.0.1:${port}`,
  },
});
