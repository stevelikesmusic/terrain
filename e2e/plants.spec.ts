/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { colorsAt, drawn, picture, type Spot, wholePicture } from '../client/testing/see.ts';
import { letPlantsArrive, signIn } from '../server/testing/sign-in-page.ts';

// In the lighter quality, which is much quicker to draw without a graphics card.
test.use({ viewport: { width: 800, height: 400 } });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('quality', 'low')));

const planted = (page: Page) => page.locator('canvas[data-planted]').waitFor({ timeout: 20_000 });

/** Turns the view to the right, away from the river and into the forest. */
async function faceTheForest(page: Page) {
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(560, 300, { steps: 4 });
  await page.mouse.up();
}

/** How many of these points of the screen changed color between the two. */
const changed = (before: number[], after: number[]) =>
  before.filter((value, i) => Math.abs(value - (after[i] ?? 0)) > 12).length / 3;

const SPOTS: Spot[] = Array.from({ length: 60 }, (_, i) => [
  40 + (i % 12) * 65,
  150 + Math.floor(i / 12) * 55,
]);
/** High on the screen, where nothing that grows low can be seen. */
const HIGH_SPOTS: Spot[] = Array.from({ length: 80 }, (_, i) => [
  20 + (i % 16) * 50,
  30 + Math.floor(i / 16) * 25,
]);
/** Close together on the ground round your creature, where nothing but grass grows: tufts are thin, and easily missed. */
const NEAR_SPOTS: Spot[] = Array.from({ length: 240 }, (_, i) => [
  20 + (i % 24) * 33,
  290 + Math.floor(i / 24) * 11,
]);
const colors = async (page: Page, spots = SPOTS) =>
  (await colorsAt(page, ...spots)).flatMap(({ red, green, blue }) => [red, green, blue]);

test('trees and grass grow in the valley', async ({ page }, running) => {
  test.slow();
  // Grass that sways changes which points it covers from one moment to the next, so it is held still.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, running);
  await page.goto('/');
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  const bare = await colors(page);
  const bareNear = await colors(page, NEAR_SPOTS);
  await faceTheForest(page);
  await page.waitForTimeout(1000);
  const bareForest = await colors(page, HIGH_SPOTS);

  // The same player again. Signing in as another would make this page load itself anew, at any moment.
  await letPlantsArrive(page);
  await page.goto('/');
  await planted(page);
  await expect
    .poll(async () => changed(bare, await colors(page)), { timeout: 20_000 })
    .toBeGreaterThan(3);
  // Enough of it to be seen as grass, and not a tuft here and there.
  await expect
    .poll(async () => changed(bareNear, await colors(page, NEAR_SPOTS)), { timeout: 20_000 })
    .toBeGreaterThan(9);
  // Trees by themselves: only they stand high enough to be seen up here.
  await faceTheForest(page);
  await expect
    .poll(async () => changed(bareForest, await colors(page, HIGH_SPOTS)), { timeout: 20_000 })
    .toBeGreaterThan(10);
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

test('Low downloads none of what only High draws', async ({ page }, running) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await signIn(page, running);
  await letPlantsArrive(page);
  await page.goto('/');
  await planted(page);
  expect(asked).toContain('/plants/plants_low.glb');
  expect(asked.filter((path) => path.startsWith('/ground/'))).toEqual([]);
  expect(asked).not.toContain('/plants/rock.jpg');
});
