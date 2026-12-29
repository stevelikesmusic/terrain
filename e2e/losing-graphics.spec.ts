/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { drawn, picture, wholePicture } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

test.use({ viewport: { width: 800, height: 400 } });
test.beforeEach(({ page }, running) => signIn(page, running));

/** Takes the graphics away, as phones do to pages in the background. */
const loseGraphics = (page: Page) =>
  page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
const hide = (page: Page, hidden: boolean) =>
  page.evaluate(
    (state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    },
    hidden ? 'hidden' : 'visible',
  );

test('after losing its graphics the game comes back, once someone is looking', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  await hide(page, true);
  let opened = 0;
  page.on('load', () => opened++);
  await loseGraphics(page);
  await page.waitForTimeout(500);
  expect(opened).toBe(0);
  await hide(page, false);
  await expect.poll(() => opened).toBe(1);
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('graphics that keep getting lost leave a message and a way back, not a loop', async ({
  page,
}) => {
  await page.goto('/');
  for (let loss = 0; loss < 3; loss++) {
    await drawn(page);
    const again = loss < 2 && page.waitForEvent('load');
    await loseGraphics(page);
    await again;
  }
  await expect(page.getByRole('alert')).toHaveText(/safe/);
  await page.getByRole('button', { name: 'Open the game again' }).click();
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('WebGPU that never answers is given up for WebGL2', async ({ page }) => {
  await page.addInitScript(() => {
    const gpu = { requestAdapter: () => new Promise(() => {}), getPreferredCanvasFormat: () => '' };
    Object.defineProperty(navigator, 'gpu', { value: gpu });
  });
  await page.goto('/?fps');
  await drawn(page);
  await expect(page.getByLabel('Frame rate')).toHaveText(/WebGL2/);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('a browser that refuses to remember anything still plays', async ({ page }) => {
  await page.addInitScript(() => {
    for (const storage of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, storage, {
        get() {
          throw new DOMException('Not allowed', 'SecurityError');
        },
      });
  });
  await page.goto('/');
  await drawn(page);
  expect(await page.getByRole('alert').count()).toBe(0);
  // Without a memory it cannot count, so it asks instead of risking a loop.
  await loseGraphics(page);
  await expect(page.getByRole('button', { name: 'Open the game again' })).toBeVisible();
});

test('losing the graphics before the game has joined does not leave it waiting for a choice', async ({
  page,
}) => {
  let connections = 0;
  await page.routeWebSocket('**/world*', (device) => {
    // The first one never gets an answer.
    if (++connections > 1) device.connectToServer();
  });
  await page.goto('/');
  await drawn(page);
  const opened = page.waitForEvent('load');
  await loseGraphics(page);
  await opened;
  await drawn(page);
  await expect.poll(() => connections).toBe(2);
  await page.waitForTimeout(1000);
  expect(await page.getByRole('alert').count()).toBe(0);
});
