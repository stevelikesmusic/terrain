/// <reference lib="dom" />
import { type Browser, expect, type Page, type TestInfo, test } from '@playwright/test';
import { drawn, whereIs } from '../client/testing/see.ts';
import { type RealServer, realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// One look at the picture takes up to three seconds on a busy computer that draws without a graphics card.
const PATIENT = { timeout: 20_000 };

let server: RealServer;
test.beforeEach(async ({ browserName: _ }, running) => {
  running.setTimeout(90_000);
  server = await realServer();
});
test.afterEach(() => server.close());

/** A child at a device of their own, signed in and in the world. */
async function child(
  browser: Browser,
  running: TestInfo,
  nickname: string,
  isNew = true,
): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 600, height: 400 } });
  const page = await context.newPage();
  await openWithLink(page, await linkFor(server.data, nickname, isNew), running);
  await drawn(page);
  await expect.poll(() => whereIs(page, 'you'), PATIENT).toBeDefined();
  return page;
}

/** Turns the view this far to the right, in radians, by dragging. */
async function lookRight(page: Page, radians: number) {
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(300, 350);
    await page.mouse.down();
    await page.mouse.move(300 + radians * 100, 350, { steps: 4 });
    await page.mouse.up();
  }
}

test('two children see each other walk', async ({ browser }, running) => {
  const [fern, moss] = await Promise.all([
    child(browser, running, 'Fern'),
    child(browser, running, 'Moss'),
  ]);
  const seenBy = async (page: Page) => (await whereIs(page, 'friend'))?.x ?? Number.NaN;
  await lookRight(fern, 1);
  await fern.keyboard.down('KeyW');
  await expect.poll(() => seenBy(moss), PATIENT).toBeGreaterThan(330);
  await expect.poll(() => seenBy(moss), PATIENT).toBeGreaterThan(380);
  await fern.keyboard.up('KeyW');
  // The camera stays with your own creature.
  expect(Math.abs(((await whereIs(fern, 'you'))?.x ?? 0) - 300)).toBeLessThan(20);

  // Now the other way round. Fern looks back to where they came from.
  await lookRight(fern, Math.PI);
  const before = await seenBy(fern);
  expect(before).toBeGreaterThan(0);
  await moss.keyboard.down('KeyW');
  await expect
    .poll(async () => Math.abs((await seenBy(fern)) - before), PATIENT)
    .toBeGreaterThan(40);
  await moss.keyboard.up('KeyW');

  await fern.close();
  await expect.poll(() => whereIs(moss, 'friend'), PATIENT).toBeUndefined();
});

test('when the server crashes and comes back, everyone goes on where they were', async ({
  browser,
}, running) => {
  const [fern, moss] = await Promise.all([
    child(browser, running, 'Fern'),
    child(browser, running, 'Moss'),
  ]);
  await lookRight(fern, 1);
  await fern.keyboard.down('KeyW');
  await fern.waitForTimeout(1500);
  await fern.keyboard.up('KeyW');
  // The game is saved every second.
  await fern.waitForTimeout(1500);
  const before = await whereIs(moss, 'friend');
  expect(before).toBeDefined();

  await server.kill();
  await expect(moss.getByRole('alert')).toHaveText(/Looking for Terrain/);
  await server.start();
  await expect(moss.getByRole('alert')).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => whereIs(moss, 'friend'), { timeout: 15_000 }).toBeDefined();
  const after = await whereIs(moss, 'friend');
  expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeLessThan(5);
  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(5);

  await fern.keyboard.down('KeyW');
  await expect
    .poll(async () => (await whereIs(moss, 'friend'))?.x)
    .toBeGreaterThan((after?.x ?? 0) + 20);
});

test('going on on another device ends the game on the first, which can take it back', async ({
  browser,
}, running) => {
  const first = await child(browser, running, 'Fern');
  const second = await child(browser, running, 'Fern', false);
  await expect(first.getByRole('alert')).toHaveText(/playing on another device/);
  // It stays that way, instead of the two taking turns.
  await first.waitForTimeout(2000);
  expect(await second.getByRole('alert').count()).toBe(0);
  await first.getByRole('button', { name: 'Play here' }).click();
  await expect(second.getByRole('alert')).toHaveText(/playing on another device/);
});

test('on a phone, one thumb walks while a finger looks around', async ({ browser }, running) => {
  const context = await browser.newContext({
    viewport: { width: 600, height: 300 },
    hasTouch: true,
    isMobile: true,
  });
  const fern = await context.newPage();
  await openWithLink(fern, await linkFor(server.data, 'Fern'), running);
  await drawn(fern);
  const moss = await child(browser, running, 'Moss');
  const session = await context.newCDPSession(fern);
  const touch = (type: 'touchStart' | 'touchMove', ...touchPoints: object[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
  const thumb = { id: 1, x: 150, y: 200 };
  const finger = { id: 2, x: 400, y: 150 };
  await touch('touchStart', thumb);
  await touch('touchStart', thumb, finger);
  await touch('touchMove', { ...thumb, y: 160 }, { ...finger, x: 580 });
  await expect.poll(async () => (await whereIs(moss, 'friend'))?.x, PATIENT).toBeGreaterThan(340);
});
