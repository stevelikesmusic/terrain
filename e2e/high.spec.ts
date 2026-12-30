import { expect, type Page, test } from '@playwright/test';
import { colorsAt, isPlainShape, type Spot } from '../client/testing/see.ts';
import { letPlantsArrive, letTheGameChoose, signIn } from '../server/testing/sign-in-page.ts';

// The other tests draw Low. This one shows that what only High draws still works. How it looks is for people to judge.
test.use({ viewport: { width: 800, height: 400 } });

test('High draws the valley with its plants and a body, and nothing goes wrong', async ({
  page,
}, running) => {
  // Without a graphics card, High takes long to get ready and to draw.
  running.setTimeout(180_000);
  const patient = { timeout: 90_000 };
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await signIn(page, running);
  await letTheGameChoose(page);
  await letPlantsArrive(page);

  await page.goto('/?body=four&fps');
  await expect(page.getByLabel('Frame rate')).toHaveText(/High/, patient);
  await page.locator('canvas[data-planted]').waitFor(patient);
  await page.locator('canvas[data-textured]').waitFor(patient);
  await expect.poll(() => isPlainShape(page), patient).toBe(false);
  // A part that cannot be drawn shows up with the first frame that has it.
  await page.waitForTimeout(2000);
  expect(problems).toEqual([]);
});

/** Close together on the ground round your creature, where the grass is thickest. */
const NEAR_SPOTS: Spot[] = Array.from({ length: 240 }, (_, i) => [
  20 + (i % 24) * 33,
  290 + Math.floor(i / 24) * 11,
]);
/** How many of these points of the screen differ clearly between the two. */
const changed = async (page: Page, before: Awaited<ReturnType<typeof colorsAt>>, spots: Spot[]) =>
  (await colorsAt(page, ...spots)).filter((now, i) => {
    const was = before[i];
    return (['red', 'green', 'blue'] as const).some(
      (part) => Math.abs(now[part] - (was?.[part] ?? 0)) > 24,
    );
  }).length;

/**
 * Which points of the screen are blue sky, and how many are the purple or pink of a flower, which nothing else in
 * the valley is.
 */
async function skyAndFlowers(page: Page) {
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  return page.evaluate(async (png) => {
    const bytes = Uint8Array.from(atob(png), (letter) => letter.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context?.drawImage(bitmap, 0, 0);
    const { data = [] } = context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? {};
    const sky: boolean[] = [];
    let flowers = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [red = 0, green = 0, blue = 0] = [data[i], data[i + 1], data[i + 2]];
      sky.push(blue > green + 20 && green > red + 10);
      if (red > green + 25 && blue > green + 25 && blue > 140) flowers++;
    }
    return { sky, flowers };
  }, png);
}

async function faceTheForest(page: Page) {
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(560, 300, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(3000);
}

test('High grows trees, flowers, and thick grass round your creature', async ({
  page,
}, running) => {
  running.setTimeout(400_000);
  const patient = { timeout: 90_000 };
  // Grass that sways changes which points it covers from one moment to the next, so it is held still.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, running);
  await page.addInitScript(() => localStorage.setItem('quality', 'high'));
  await page.goto('/?body=four');
  await page.locator('canvas[data-textured]').waitFor(patient);
  await page.waitForTimeout(3000);
  const bareNear = await colorsAt(page, ...NEAR_SPOTS);
  await faceTheForest(page);
  const bareForest = await skyAndFlowers(page);

  await letPlantsArrive(page);
  await page.goto('/?body=four');
  await page.locator('canvas[data-planted]').waitFor(patient);
  await page.locator('canvas[data-textured]').waitFor(patient);
  // Most of the near ground is covered. With only the grass further out, far less of it would be.
  await expect.poll(() => changed(page, bareNear, NEAR_SPOTS), patient).toBeGreaterThan(130);
  await faceTheForest(page);
  // Only trees stand high enough to hide much of the sky.
  const hidden = async () => {
    const { sky } = await skyAndFlowers(page);
    const was = bareForest.sky.filter(Boolean).length;
    return bareForest.sky.filter((blue, i) => blue && !sky[i]).length / was;
  };
  await expect.poll(hidden, patient).toBeGreaterThan(0.25);
  const flowers = async () => (await skyAndFlowers(page)).flowers - bareForest.flowers;
  await expect.poll(flowers, patient).toBeGreaterThan(150);
});
