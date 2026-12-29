/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import {
  colorsAt,
  drawn,
  picture,
  type Spot,
  seenAt,
  wholePicture,
} from '../client/testing/see.ts';
import { AFTERNOON, MIDDAY, signIn } from '../server/testing/sign-in-page.ts';

test.use({ viewport: { width: 800, height: 400 } });
test.beforeEach(({ page }, running) => signIn(page, running));

const sizeOf = (page: Page) =>
  page.locator('canvas').evaluate((canvas) => {
    const { x, y, width, height } = canvas.getBoundingClientRect();
    return { x, y, width, height };
  });

test('the game opens in the valley under a blue sky', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  // The first frame can take a moment to reach the screen.
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  expect(await seenAt(page, [600, 20])).toEqual(['sky']);
});

test('from the start, the river is to the left and the forest to the right', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  const [river, forest] = await colorsAt(page, [40, 190], [700, 250]);
  expect(river?.blue).toBeGreaterThan((river?.red ?? 0) + 20);
  expect(forest?.green).toBeGreaterThan((forest?.blue ?? 0) + 15);
});

test('the sun lights one side of a creature more than the other', async ({ page }) => {
  // The sun is then in the west.
  await page.goto(`/?sky=${AFTERNOON}`);
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  const [away, towards] = await colorsAt(page, [383, 250], [417, 250]);
  expect(towards?.red).toBeGreaterThan((away?.red ?? 0) + 30);
});

test('a tall screen sees more of the world, not a thin slice', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto('/');
  await drawn(page);
  const spots: Spot[] = [
    [360, 330],
    [300, 200],
    [300, 600],
  ];
  await expect.poll(() => seenAt(page, ...spots)).toEqual(['ground', 'sky', 'ground']);
  expect(await seenAt(page, [300, 20])).toEqual(['sky']);
});

test('the picture fills the screen, also after the phone is turned', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  expect(await sizeOf(page)).toEqual({ x: 0, y: 0, width: 800, height: 400 });
  await page.setViewportSize({ width: 400, height: 800 });
  await expect.poll(() => sizeOf(page)).toEqual({ x: 0, y: 0, width: 400, height: 800 });
  // The drawing itself has turned too, instead of being stretched.
  const shape = await page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width / c.height);
  expect(shape).toBeCloseTo(0.5);
});

test('with ?fps, the screen shows a frame rate, what draws it and the quality', async ({
  page,
}) => {
  await page.goto('/?fps');
  const shown = page.getByLabel('Frame rate');
  await expect(shown).toHaveText(/[1-9]\d* fps/);
  await expect(shown).toHaveText(/WebGL2|WebGPU/);
  await expect(shown).toHaveText(/High/);
  await page.goto('/');
  await drawn(page);
  expect(await shown.count()).toBe(0);
});

test('switching to Low draws fewer pixels, and is remembered', async ({ page }) => {
  // As sharp as a phone's screen.
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 400,
    height: 200,
    deviceScaleFactor: 3,
    mobile: false,
  });
  const pixels = async () => {
    await drawn(page);
    return page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width * c.height);
  };
  await page.goto('/?fps');
  const onHigh = await pixels();
  await page.getByRole('button', { name: 'High' }).click();
  await expect(page.getByRole('button', { name: 'Low' })).toBeVisible();
  const onLow = await pixels();
  expect(onLow).toBeLessThan(onHigh);
  await page.reload();
  expect(await pixels()).toBe(onLow);
});

test('a device that cannot draw the game says so, instead of showing nothing', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
    Object.defineProperty(navigator, 'gpu', { value: undefined });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText(/cannot draw/);
});

test('at night the sky is dark', async ({ page }) => {
  // Early in the night that follows the server's long day.
  await page.goto(`/?sky=${MIDDAY * 2 + 120}`);
  await drawn(page);
  const sky = async () => (await colorsAt(page, [440, 80]))[0];
  await expect.poll(async () => (await sky())?.blue ?? 255).toBeLessThan(90);
});

for (const [motion, does] of [
  ['no-preference', 'moves'],
  ['reduce', 'holds still for someone who asks for less motion'],
] as const)
  test(`the river ${does}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/');
    await drawn(page);
    // The sky is held, so only the water can change. This is a part of the river to the left.
    const river = () => page.screenshot({ clip: { x: 0, y: 165, width: 240, height: 60 } });
    await page.waitForTimeout(1500);
    const before = await river();
    await page.waitForTimeout(1500);
    expect(before.equals(await river())).toBe(motion === 'reduce');
  });
