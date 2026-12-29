/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { colorsAt, drawn, picture, type Spot, wholePicture } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

// In the lighter quality, which is much quicker to draw without a graphics card.
test.use({ viewport: { width: 800, height: 400 } });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('quality', 'low')));

const planted = (page: Page) => page.locator('canvas[data-planted]').waitFor({ timeout: 20_000 });

/** How many of these points of the screen changed color between the two. */
const changed = (before: number[], after: number[]) =>
  before.filter((value, i) => Math.abs(value - (after[i] ?? 0)) > 12).length / 3;

const SPOTS: Spot[] = Array.from({ length: 60 }, (_, i) => [
  40 + (i % 12) * 65,
  150 + Math.floor(i / 12) * 55,
]);
const colors = async (page: Page) =>
  (await colorsAt(page, ...SPOTS)).flatMap(({ red, green, blue }) => [red, green, blue]);

test('trees and grass grow in the valley', async ({ page }, running) => {
  test.slow();
  await signIn(page, running);
  await page.goto('/');
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  const bare = await colors(page);

  await signIn(page, running, { plants: true });
  await page.goto('/');
  await planted(page);
  await expect
    .poll(async () => changed(bare, await colors(page)), { timeout: 20_000 })
    .toBeGreaterThan(3);
});

test('the game is played without plants when their files never arrive', async ({
  page,
}, running) => {
  const asked: string[] = [];
  page.on('requestfailed', (request) => asked.push(new URL(request.url()).pathname));
  await signIn(page, running);
  // Lost on the way, rather than answered with nothing as in the other tests.
  await page.route('**/plants/**', (route) => route.abort());
  await page.goto('/');
  await drawn(page);
  await expect.poll(() => asked).toContain('/plants/plants_low.glb');
  await expect.poll(() => picture(page)).toEqual(wholePicture);
});
