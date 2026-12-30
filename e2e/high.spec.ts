import { expect, type Page, test } from '@playwright/test';
import { colorsIn, isPlainShape, type Spot } from '../client/testing/see.ts';
import { holdPlants, letTheGameChoose, signIn } from '../server/testing/sign-in-page.ts';

// The other tests draw Low. This one shows that what only High draws still works. How it looks is for people to judge.
test.use({ viewport: { width: 800, height: 400 }, deviceScaleFactor: 0.25 });

/** Close together on the ground round your creature, where the grass is thickest. */
const NEAR_SPOTS: Spot[] = Array.from({ length: 240 }, (_, i) => [
  20 + (i % 24) * 33,
  290 + Math.floor(i / 24) * 11,
]);
/**
 * What one screenshot shows: the colors of the near ground, which points are blue sky, and how many are the purple or
 * pink of a flower, which nothing else in the valley is. One serves for all, since with plants each takes long.
 */
async function look(page: Page) {
  const picture = await page.screenshot({ scale: 'css' });
  const near = await colorsIn(page, picture, ...NEAR_SPOTS);
  const seen = await page.evaluate(async (png) => {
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
  }, picture.toString('base64'));
  return { near, ...seen };
}

/** How many of the near points differ clearly between the two looks. */
const changed = (before: Look, now: Look) =>
  now.near.filter((color, i) => {
    const was = before.near[i];
    return (['red', 'green', 'blue'] as const).some(
      (part) => Math.abs(color[part] - (was?.[part] ?? 0)) > 24,
    );
  }).length;

type Look = Awaited<ReturnType<typeof look>>;

async function faceTheForest(page: Page) {
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(560, 300, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(3000);
}

// One test with one load, since High takes long: the plants are held back, and the page is looked at without them
// and then with them.
test('High grows trees, flowers and thick grass round a body, and nothing goes wrong', async ({
  page,
}, running) => {
  // Without a graphics card, High takes long to get ready and to draw.
  running.setTimeout(300_000);
  const patient = { timeout: 90_000 };
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  // Grass that sways changes which points it covers from one moment to the next, so it is held still.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, running);
  await letTheGameChoose(page);
  const letThemArrive = await holdPlants(page);
  await page.goto('/?body=four&fps');
  await expect(page.getByLabel('Frame rate')).toHaveText(/High/, patient);
  await page.locator('canvas[data-textured]').waitFor(patient);
  await expect.poll(() => isPlainShape(page), patient).toBe(false);
  // Turning is done before the plants are drawn, while frames are still quick.
  await faceTheForest(page);
  const bare = await look(page);
  const skyBefore = bare.sky.filter(Boolean).length;

  letThemArrive();
  await page.locator('canvas[data-planted]').waitFor(patient);
  await expect(async () => {
    const now = await look(page);
    // Most of the near ground is covered. With only the grass further out, far less of it would be.
    expect(changed(bare, now)).toBeGreaterThan(130);
    // Only trees stand high enough to hide much of the sky.
    const hidden = bare.sky.filter((blue, i) => blue && !now.sky[i]).length;
    expect(hidden / skyBefore).toBeGreaterThan(0.25);
    expect(now.flowers - bare.flowers).toBeGreaterThan(150);
  }).toPass(patient);
  // A part that cannot be drawn shows up with the first frame that has it, and many have been drawn by now.
  expect(problems).toEqual([]);
});
