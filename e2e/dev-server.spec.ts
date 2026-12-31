import { type ChildProcess, spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import { newLink, openWithLink } from '../server/testing/sign-in-page.ts';

/** The ports right after the game's are for the administrator's page. */
const port = Number(process.env.SMOKE_PORT) + 10;
let client: ChildProcess;

test.beforeAll(async () => {
  // Someone may have `pnpm dev` open at the same time.
  const options = ['--port', String(port), '--strictPort', '--bypass-lock'];
  client = spawn('pnpm', ['exec', 'vite', ...options], {
    cwd: 'client',
    env: { ...process.env, PORT: process.env.SMOKE_PORT },
    // In a group of its own, so that everything it starts ends with it.
    detached: true,
  });
  const answers = () =>
    fetch(`http://localhost:${port}`).then(
      () => true, // A stranger gets the page that says how to get in.
      () => false,
    );
  await expect.poll(answers, { timeout: 20_000 }).toBe(true);
});
test.afterAll(() => {
  if (client.pid) process.kill(-client.pid);
});

test('the game can be played with `pnpm dev`', async ({ page }, running) => {
  const link = new URL(await newLink('Alder'));
  link.host = `localhost:${port}`;
  await openWithLink(page, link.href, running);
  await drawn(page);
  await expect(page.getByRole('link', { name: 'Shape a creature' })).toBeVisible();
  // Only the server knows how much water a creature has, so this shows that it has joined.
  await expect(page.getByRole('meter', { name: 'Water' })).toBeVisible();
});

test('a device that is not signed in is told how to get in, and is left alone', async ({
  page,
}) => {
  let opened = 0;
  page.on('load', () => opened++);
  for (const path of ['/', '/create']) {
    await page.goto(`http://localhost:${port}${path}`);
    await expect(page.getByRole('status')).toHaveText(/ask the grown-up who runs Terrain/);
  }
  expect(opened).toBe(2);
});
