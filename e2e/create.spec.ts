/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { starter } from '../shared/design/starter.ts';
import { drawn, whereIs } from '../client/testing/see.ts';
import { saveDesign } from '../shared/design/save.ts';
import { signIn } from '../server/testing/sign-in-page.ts';
import type { Design } from '../shared/design/format.ts';
import { spineLength } from '../shared/design/rules.ts';

test.beforeEach(({ page }, running) => signIn(page, running));

/** What the page keeps on this device, which is what a player gets back after opening it again. */
const kept = (page: Page): Promise<Design> =>
  page.evaluate(() => {
    const name = Object.keys(localStorage).find((key) => key.startsWith('design of '));
    return JSON.parse((name && localStorage.getItem(name)) ?? 'null');
  });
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

const partOf = (design: Design, type: 'head' | 'tail') =>
  design.parts.find((part) => part.type === type);
const used = (page: Page) =>
  page
    .getByRole('meter', { name: 'Growth used' })
    .evaluate((meter) => (meter as HTMLMeterElement).value);

test('a tail is pulled on its own, and the growth bar shows what that takes before letting go', async ({
  page,
}) => {
  await open(page);
  // Something to compare with, since nothing is kept before the first change.
  await press(page, 'Remove legs');
  const start = await kept(page);
  const before = await used(page);
  const tip = await middleOf(page, 'Tail length');
  const rump = await middleOf(page, 'Stretch the back');
  await page.mouse.move(tip.x, tip.y);
  await page.mouse.down();
  await page.mouse.move(tip.x + Math.sign(tip.x - rump.x) * 220, tip.y, { steps: 4 });
  await expect.poll(() => used(page)).toBeGreaterThan(before);
  await expect(page.locator('.growth .taking')).toHaveCSS('opacity', '1');
  expect(await kept(page)).toEqual(start);
  await page.mouse.up();
  await expect
    .poll(async () => partOf(await kept(page), 'tail')?.length)
    .toBeGreaterThan((partOf(start, 'tail')?.length ?? 0) + 200);
  expect((await kept(page)).spine).toEqual(start.spine);
  await press(page, 'Undo');
  expect(await kept(page)).toEqual(start);
  expect(await used(page)).toBe(before);
});

test('a creature wears the pattern that it was saved with', async ({ page }) => {
  // Nothing else on this page is purple.
  const color = { ...starter.color, pattern: 'bands', accent: '#a030e0' } as const;
  const saved = await page.request.put('/creature', {
    headers: { origin: new URL(test.info().project.use.baseURL ?? '').origin },
    data: saveDesign({ ...starter, color }),
  });
  expect(saved.ok()).toBe(true);
  await open(page);
  await expect.poll(async () => (await whereIs(page, 'friend'))?.size ?? 0).toBeGreaterThan(300);
});

async function expectBarInSight(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await open(page);
  const bar = await page.locator('.growth').boundingBox();
  const track = await page.locator('.growth .track').boundingBox();
  if (!bar || !track) throw new Error('There is no growth bar');
  expect(track.width).toBeGreaterThan(80);
  expect(Math.min(bar.x, bar.y)).toBeGreaterThanOrEqual(0);
  expect(bar.x + bar.width).toBeLessThanOrEqual(width);
  const boxes = await Promise.all(
    (await page.locator('.card').all()).map((button) => button.boundingBox()),
  );
  const covered = boxes.filter(
    (box) =>
      box &&
      box.x < bar.x + bar.width &&
      box.x + box.width > bar.x &&
      box.y < bar.y + bar.height &&
      box.y + box.height > bar.y,
  );
  expect(boxes.length).toBeGreaterThan(10);
  expect(covered).toEqual([]);
}
test('the growth bar is in sight and covers no button on a small phone', ({ page }) =>
  expectBarInSight(page, 360, 640));
test('the growth bar is in sight and covers no button on the smallest phone held sideways', ({
  page,
}) => expectBarInSight(page, 568, 320));
test('the growth bar is in sight and covers no button in a large window', ({ page }) =>
  expectBarInSight(page, 1280, 720));

test('a head gets another style, which can be undone', async ({ page }) => {
  await open(page);
  await press(page, 'Head');
  await press(page, 'Long head');
  expect(partOf(await kept(page), 'head')?.style).toBe('long');
  await expect(dot(page, 'Long head')).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Undo');
  expect(partOf(await kept(page), 'head')?.style).toBe('round');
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

async function expectToFill(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await open(page);
  const long = async () =>
    (await middleOf(page, 'Stretch the back')).x - (await middleOf(page, 'Head length')).x;
  await expect.poll(long).toBeGreaterThan(width / 3);
}
test('the creature fills a large window', ({ page }) => expectToFill(page, 1920, 970));
test('the creature fills a low window', ({ page }) => expectToFill(page, 900, 480));

/** How far it is on the screen from the creature's nose to its rump. */
async function longOnScreen(page: Page) {
  const [nose, rump] = [
    await middleOf(page, 'Stretch the front'),
    await middleOf(page, 'Stretch the back'),
  ];
  return Math.hypot(nose.x - rump.x, nose.y - rump.y);
}
/** How much larger the web page itself has been made by pinching. */
const pageScale = (page: Page) => page.evaluate(() => [visualViewport?.scale, devicePixelRatio]);

test('a mouse wheel looks closer at what is under the pointer, where a pull still follows', async ({
  page,
}) => {
  await open(page);
  const before = await kept(page);
  const long = await longOnScreen(page);
  const scale = await pageScale(page);
  const nose = await middleOf(page, 'Stretch the front');
  await page.mouse.move(nose.x, nose.y);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => longOnScreen(page)).toBeGreaterThan(long * 1.5);
  const near = await middleOf(page, 'Stretch the front');
  expect(Math.hypot(near.x - nose.x, near.y - nose.y)).toBeLessThan(6);
  expect((await dot(page, 'Stretch the front').boundingBox())?.width).toBe(48);
  expect(await pageScale(page)).toEqual(scale);
  // Looking closer is no change to the creature.
  expect(await kept(page)).toEqual(before);
  await expect(dot(page, 'Undo')).toBeDisabled();

  await page.mouse.down();
  await page.mouse.move(nose.x + 60, nose.y, { steps: 4 });
  const pulledBy = async () => (await middleOf(page, 'Stretch the front')).x - near.x;
  // Not all 60, since the pose changes a little too. Without counting the zoom it would be 27 or 130.
  await expect.poll(pulledBy).toBeGreaterThan(40);
  expect(await pulledBy()).toBeLessThan(70);
  await page.mouse.up();
  await expect(dot(page, 'Undo')).toBeEnabled();
  await press(page, 'See all of it');
  await expect.poll(() => longOnScreen(page)).toBeLessThan(long * 1.1);
});

test('buttons and keys look closer and farther away, as far as is useful', async ({ page }) => {
  await open(page);
  const long = await longOnScreen(page);
  await press(page, 'Closer');
  await expect.poll(() => longOnScreen(page)).toBeGreaterThan(long * 1.2);
  await page.keyboard.press('-');
  await expect.poll(() => longOnScreen(page)).toBeLessThan(long * 1.05);
  await page.keyboard.press('+');
  await expect.poll(() => longOnScreen(page)).toBeGreaterThan(long * 1.2);
  for (let i = 0; i < 9; i++) await page.keyboard.press('-');
  await expect(dot(page, 'Farther away')).toBeDisabled();
  await expect.poll(() => longOnScreen(page)).toBeLessThan(long * 0.9);
  expect(await longOnScreen(page)).toBeGreaterThan(long * 0.5);
});

test('a player looks at their creature at each age, and shaping always changes the grown one', async ({
  page,
}) => {
  await open(page);
  const start = await kept(page);
  const pull = dot(page, 'Stretch the front');
  await press(page, 'Ages');
  await expect(dot(page, 'Grown')).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Baby');
  await expect(dot(page, 'Baby')).toHaveAttribute('aria-pressed', 'true');
  await expect(pull).toBeHidden();
  // By keys, from one age to the next. Turning and looking closer don't end it.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dot(page, 'Young')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await page.mouse.move(360, 200, { steps: 3 });
  await page.mouse.up();
  await press(page, 'Closer');
  await expect(dot(page, 'Young')).toHaveAttribute('aria-pressed', 'true');
  expect(await kept(page)).toEqual(start);
  await expect(dot(page, 'Undo')).toBeDisabled();

  await press(page, 'Add legs');
  await expect(pull).toBeVisible();
  await expect(dot(page, 'Young')).toBeHidden();
  const { spine, parts } = await kept(page);
  expect(spine).toEqual(start.spine);
  // A pair of legs with its feet, as large as for a grown one, and nothing else.
  expect(parts.slice(0, start.parts.length)).toEqual(start.parts);
  expect(legs({ ...start, parts })).toHaveLength(legs(start).length + 1);
});

test('the dots stay on the creature when the Tab key reaches one outside the picture', async ({
  page,
}) => {
  await open(page);
  const nose = await middleOf(page, 'Stretch the front');
  await page.mouse.move(nose.x, nose.y);
  await page.mouse.wheel(0, -600);
  await expect.poll(async () => (await middleOf(page, 'Stretch the back')).x).toBeGreaterThan(1280);
  await dot(page, 'Stretch the back').focus();
  for (let i = 0; i < 16; i++) await page.keyboard.press('Tab');
  const { x, y } = await middleOf(page, 'Stretch the front');
  expect(Math.hypot(x - nose.x, y - nose.y)).toBeLessThan(6);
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

  test('a second finger ends a pull, and two fingers look closer without changing the page', async ({
    page,
  }) => {
    await open(page);
    const before = await kept(page);
    const long = await longOnScreen(page);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: object[]) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
    const { x, y } = await middleOf(page, 'Fatten the middle');
    const [one, two] = [
      { id: 1, x, y },
      { id: 2, x: x + 40, y: y + 40 },
    ];
    await touch('touchStart', one);
    await touch('touchStart', one, two);
    for (const by of [20, 40, 60])
      await touch(
        'touchMove',
        { id: 1, x: x - by, y: y - by },
        { id: 2, x: two.x + by, y: two.y + by },
      );
    await touch('touchEnd');
    await expect.poll(() => longOnScreen(page)).toBeGreaterThan(long * 1.5);
    expect(await kept(page)).toEqual(before);
    await expect(dot(page, 'Undo')).toBeDisabled();
    expect((await pageScale(page))[0]).toBe(1);
  });
});
