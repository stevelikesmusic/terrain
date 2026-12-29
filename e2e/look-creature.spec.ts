import { expect, type Page, test } from '@playwright/test';
import { colorsAt, drawn } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

// Goes with the look-test creature, in `client/look-creature`. Whether it looks right is for people to judge.

// The files of the creature, and not those of the plants.
const FILES = /\/(four-legs|no-legs|skin)-[^/]*$/;
// A computer without a graphics card takes long to get such a skin ready.
const PATIENT = { timeout: 60_000 };

test.use({ viewport: { width: 800, height: 400 } });
test.beforeEach(({ page }, running) => {
  running.setTimeout(120_000);
  return signIn(page, running);
});

/** The plain shape is one deep yellow from top to bottom. Sand and the body's own colors are far paler. */
const isPlainShape = async (page: Page) =>
  (await colorsAt(page, [400, 190], [400, 240], [400, 285])).every(
    ({ red, blue }) => red > 3 * blue,
  );

test('a body takes the place of the plain shape once it has loaded', async ({ page }) => {
  let deliver = () => {};
  const ready = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route(FILES, async (route) => {
    await ready;
    await route.continue();
  });
  await page.goto('/?body=four');
  await drawn(page);
  await expect.poll(() => isPlainShape(page), PATIENT).toBe(true);
  deliver();
  await expect.poll(() => isPlainShape(page), PATIENT).toBe(false);
  // Its dark back is where the camera looks, and not only the ground behind it.
  const [back, ground] = await colorsAt(page, [400, 215], [400, 390]);
  expect(back?.green).toBeLessThan((ground?.green ?? 0) - 15);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('without its files, the plain shape stays and the game goes on', async ({ page }) => {
  await page.route(FILES, (route) => route.abort());
  const failed = page.waitForEvent('requestfailed');
  await page.goto('/?body=four');
  await drawn(page);
  await failed;
  await expect.poll(() => isPlainShape(page), PATIENT).toBe(true);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

/** The names of the creature's files that a device asks for when it draws in this quality. */
async function askedFor(page: Page, quality: 'high' | 'low'): Promise<string[]> {
  await page.addInitScript((chosen) => localStorage.setItem('quality', chosen), quality);
  const asked: string[] = [];
  // The names are enough. Nothing has to be drawn.
  await page.route(FILES, (route) => {
    asked.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await page.goto('/?body=four');
  await expect.poll(() => asked.length, PATIENT).toBe(2);
  return asked;
}

test('a device that draws in high quality downloads only that version', async ({ page }) => {
  for (const file of await askedFor(page, 'high')) expect(file).toContain('-high-');
});

test('a device that draws in low quality downloads only that version', async ({ page }) => {
  for (const file of await askedFor(page, 'low')) expect(file).toContain('-low-');
});
