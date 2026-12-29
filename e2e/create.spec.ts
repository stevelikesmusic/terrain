/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import type { Design } from '../shared/design/format.ts';
import { spineLength } from '../shared/design/rules.ts';
import { starter } from '../client/builder/starter.ts';
import { drawn } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

test.beforeEach(({ page }, running) => signIn(page, running));

/** What the page keeps on this device, which is what a player gets back after opening it again. */
const kept = (page: Page): Promise<Design> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('design') ?? 'null'));
const starterLegs = starter.parts.find(({ type }) => type === 'leg')?.length;
const legs = (design: Design) => design.parts.filter(({ type }) => type === 'leg');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const dot = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function middleOf(page: Page, name: string) {
  const box = await dot(page, name).boundingBox();
  if (!box) throw new Error(`Nothing called ${name} is on the screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function open(page: Page) {
  // Test machines draw without a graphics card, and the shape is the same in both.
  await page.addInitScript(() => localStorage.setItem('quality', 'low'));
  await page.goto('/create');
  await drawn(page);
  // Two legs of its own on each side, so the last dot is there once the creature is.
  await expect(dot(page, 'Leg length 2')).toBeVisible();
}

test('a player stretches a body with a mouse, takes it back and does it again', async ({
  page,
}) => {
  await open(page);
  await press(page, 'Add legs');
  const start = await kept(page);
  expect(legs(start)).toHaveLength(3);

  const nose = await middleOf(page, 'Stretch the front');
  const rump = await middleOf(page, 'Stretch the back');
  await page.mouse.move(nose.x, nose.y);
  await page.mouse.down();
  await page.mouse.move(nose.x + Math.sign(nose.x - rump.x) * 60, nose.y, { steps: 4 });
  // The rest of the body moves with the finger, before it lets go.
  await expect
    .poll(async () => Math.abs((await middleOf(page, 'Stretch the front')).x - nose.x))
    .toBeGreaterThan(20);
  await page.mouse.up();
  await expect
    .poll(async () => spineLength((await kept(page)).spine))
    .toBeGreaterThan(spineLength(start.spine) + 30);
  const long = await kept(page);

  await press(page, 'Undo');
  expect(await kept(page)).toEqual(start);
  await press(page, 'Redo');
  expect(await kept(page)).toEqual(long);
});

test('a creature keeps its color and legs when the page is opened again', async ({ page }) => {
  await open(page);
  await press(page, 'Color');
  await press(page, 'Blue');
  await press(page, 'Remove legs');
  const last = await kept(page);
  expect(last.color.base).not.toBe(starter.color.base);
  expect(legs(last)).toHaveLength(1);

  await page.reload();
  await drawn(page);
  await press(page, 'Add legs');
  expect((await kept(page)).color).toEqual(last.color);
  expect(legs(await kept(page))).toHaveLength(2);
});

test('the arrow keys do what a mouse does, and starting again by mistake can be undone', async ({
  page,
}) => {
  await open(page);
  await dot(page, 'Leg length 1').focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect.poll(async () => legs(await kept(page))[0]?.length).toBeGreaterThan(450);
  await press(page, 'Start again');
  expect(legs(await kept(page))[0]?.length).toBe(starterLegs);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => legs(await kept(page))[0]?.length).toBeGreaterThan(450);
});

for (const [name, width, height] of [
  ['a large window', 1920, 970],
  ['a low window', 900, 480],
] as const)
  test(`the creature fills ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const long = async () =>
      (await middleOf(page, 'Stretch the back')).x - (await middleOf(page, 'Stretch the front')).x;
    await expect.poll(long).toBeGreaterThan(width / 3);
  });

test('the game leads to shaping a creature, and back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Shape a creature' }).click();
  await drawn(page);
  await page.getByRole('link', { name: 'Back to the game' }).click();
  await expect(page.getByRole('heading', { name: 'Terrain' })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });

  test('a finger shapes the body, and everything to press is big enough for it', async ({
    page,
  }) => {
    await open(page);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });

    const back = await middleOf(page, 'Fatten the middle');
    await touch('touchStart', back);
    for (const up of [10, 20, 30]) await touch('touchMove', { x: back.x, y: back.y - up });
    await touch('touchEnd');
    await expect
      .poll(async () => Math.max(...((await kept(page))?.spine ?? []).map(({ width }) => width)))
      .toBeGreaterThan(470);

    for (const button of await page.getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    }
    // Nothing is cut off, and the page can't be dragged away.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(412);
  });
});
