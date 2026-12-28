/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 800, height: 400 } });

/** The average color of a small patch of the screen as a player sees it, from 0 to 255 each. */
async function colorAt(page: Page, x: number, y: number) {
  const picture = await page.screenshot({ clip: { x, y, width: 8, height: 8 }, scale: 'css' });
  return page.evaluate(async (png) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${png}`)).blob(),
    );
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    context?.drawImage(bitmap, 0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0] = context?.getImageData(0, 0, 1, 1).data ?? [];
    return { red, green, blue };
  }, picture.toString('base64'));
}

const drawn = (page: Page) => page.locator('canvas[data-drawn]').waitFor();
const sizeOf = (page: Page) =>
  page.locator('canvas').evaluate((canvas) => {
    const { x, y, width, height } = canvas.getBoundingClientRect();
    return { x, y, width, height };
  });

test('the game opens on a green hill under a blue sky', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  const sky = await colorAt(page, 600, 20);
  const ground = await colorAt(page, 600, 380);
  expect(sky.blue).toBeGreaterThan(sky.green);
  expect(ground.green).toBeGreaterThan(ground.blue + 20);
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
    width: 800,
    height: 400,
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
