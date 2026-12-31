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
// A page left open goes on drawing, and slows down every test after it.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
  await server.close();
});

/** A child at a device of their own, signed in and in the world. */
async function child(
  browser: Browser,
  running: TestInfo,
  nickname: string,
  isNew = true,
): Promise<Page> {
  // Small, since drawing without a graphics card costs time for every point of the screen.
  const context = await browser.newContext({ viewport: { width: 300, height: 200 } });
  const page = await context.newPage();
  await openWithLink(page, await linkFor(server.data, nickname, isNew), running);
  await drawn(page);
  await expect.poll(() => whereIs(page, 'you'), PATIENT).toBeDefined();
  return page;
}

/** Turns the view this far to the right, in radians, by dragging. */
async function lookRight(page: Page, radians: number) {
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(150, 180);
    await page.mouse.down();
    await page.mouse.move(150 + radians * 100, 180, { steps: 4 });
    await page.mouse.up();
  }
}

test('two children see each other walk', async ({ browser }, running) => {
  // Fern is there first, so Moss starts beside them, on the left.
  const fern = await child(browser, running, 'Fern');
  const moss = await child(browser, running, 'Moss');
  const seenBy = async (page: Page) => (await whereIs(page, 'friend'))?.x ?? Number.NaN;
  await lookRight(fern, 1);
  await fern.keyboard.down('KeyW');
  await expect.poll(() => seenBy(moss), PATIENT).toBeGreaterThan(165);
  await expect.poll(() => seenBy(moss), PATIENT).toBeGreaterThan(190);
  await fern.keyboard.up('KeyW');
  // The camera stays with your own creature.
  expect(Math.abs(((await whereIs(fern, 'you'))?.x ?? 0) - 150)).toBeLessThan(10);

  // Now the other way round. Fern looks back to where they came from.
  // Not quite straight back, or Moss would be hidden right behind Fern.
  await lookRight(fern, Math.PI - 0.15);
  const before = await seenBy(fern);
  expect(before).toBeGreaterThan(0);
  await moss.keyboard.down('KeyW');
  await expect
    .poll(async () => Math.abs((await seenBy(fern)) - before), PATIENT)
    .toBeGreaterThan(20);
  await moss.keyboard.up('KeyW');

  await fern.close();
  await expect.poll(() => whereIs(moss, 'friend'), PATIENT).toBeUndefined();
});

test('when the server crashes and comes back, everyone goes on where they were', async ({
  browser,
}, running) => {
  // Fern is there first, so Moss starts beside them, on the left.
  const fern = await child(browser, running, 'Fern');
  const moss = await child(browser, running, 'Moss');
  await lookRight(fern, 1);
  await fern.keyboard.down('KeyW');
  // Not far, since Moss has to see them walk on after this.
  await fern.waitForTimeout(500);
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
  expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeLessThan(2.5);
  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(2.5);

  await fern.keyboard.down('KeyW');
  await expect
    .poll(async () => (await whereIs(moss, 'friend'))?.x, PATIENT)
    .toBeGreaterThan((after?.x ?? 0) + 10);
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
    viewport: { width: 300, height: 200 },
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
  const thumb = { id: 1, x: 75, y: 130 };
  const finger = { id: 2, x: 160, y: 100 };
  await touch('touchStart', thumb);
  await touch('touchStart', thumb, finger);
  await touch('touchMove', { ...thumb, y: 90 }, { ...finger, x: 290 });
  await expect.poll(async () => (await whereIs(moss, 'friend'))?.x, PATIENT).toBeGreaterThan(170);
});

/** A child whose network can go quiet and come back, as on a phone. Nothing says so. */
async function childOnThePhone(browser: Browser, running: TestInfo, { losesWelcome = false } = {}) {
  const page = await (
    await browser.newContext({ viewport: { width: 300, height: 200 } })
  ).newPage();
  const network = { quiet: false };
  let hasLostIt = false;
  await page.routeWebSocket('**/world*', (device) => {
    if (network.quiet) return;
    const world = device.connectToServer();
    world.onMessage((message) => {
      // The network goes just before the first answer arrives, so the page never learns its turn.
      if (losesWelcome && !hasLostIt) network.quiet = hasLostIt = true;
      if (!network.quiet) device.send(message);
    });
    device.onMessage((message) => network.quiet || world.send(message));
    world.onClose(
      (code, reason) => network.quiet || device.close({ code: code ?? 1000, reason: reason ?? '' }),
    );
  });
  await page.route('**/sky', (route) => (network.quiet ? route.abort() : route.continue()));
  await openWithLink(page, await linkFor(server.data, 'Fern'), running);
  await drawn(page);
  // Nobody is anywhere before the first answer.
  if (!losesWelcome) await expect.poll(() => whereIs(page, 'you'), PATIENT).toBeDefined();
  return { page, network };
}

test('a phone that gets its network back does not take the game from the tablet', async ({
  browser,
}, running) => {
  const { page: phone, network } = await childOnThePhone(browser, running);
  network.quiet = true;
  await expect(phone.getByRole('alert')).toHaveText(/Looking for Terrain/, { timeout: 15_000 });
  const tablet = await child(browser, running, 'Fern', false);
  network.quiet = false;
  await expect(phone.getByRole('alert')).toHaveText(/playing on another device/, {
    timeout: 15_000,
  });
  expect(await tablet.getByRole('alert').count()).toBe(0);
  await phone.getByRole('button', { name: 'Play here' }).click();
  await expect(tablet.getByRole('alert')).toHaveText(/playing on another device/);
});

test('a phone whose first answer got lost does not take the game from the tablet either', async ({
  browser,
}, running) => {
  const { page: phone, network } = await childOnThePhone(browser, running, { losesWelcome: true });
  await expect(phone.getByRole('alert')).toHaveText(/Looking for Terrain/, { timeout: 15_000 });
  const tablet = await child(browser, running, 'Fern', false);
  network.quiet = false;
  await expect(phone.getByRole('alert')).toHaveText(/playing on another device/, {
    timeout: 15_000,
  });
  expect(await tablet.getByRole('alert').count()).toBe(0);
});

test('a phone whose first answer got lost goes on by itself when nobody plays elsewhere', async ({
  browser,
}, running) => {
  const { page: phone, network } = await childOnThePhone(browser, running, { losesWelcome: true });
  await expect(phone.getByRole('alert')).toHaveText(/Looking for Terrain/, { timeout: 15_000 });
  network.quiet = false;
  await expect.poll(() => whereIs(phone, 'you'), PATIENT).toBeDefined();
  expect(await phone.getByRole('alert').count()).toBe(0);
});

test('a phone that gets its own network back goes on by itself', async ({ browser }, running) => {
  const { page: phone, network } = await childOnThePhone(browser, running);
  network.quiet = true;
  await expect(phone.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  network.quiet = false;
  await expect(phone.getByRole('alert')).toHaveCount(0, { timeout: 15_000 });
});

/** The phone takes the graphics away from a page in the background. */
async function losesGraphics(phone: Page) {
  const show = (state: string) =>
    phone.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await show('hidden');
  await phone.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  return { show };
}

test('a phone that never got its first answer does not take the game when it opens itself again', async ({
  browser,
}, running) => {
  const { page: phone, network } = await childOnThePhone(browser, running, { losesWelcome: true });
  const { show } = await losesGraphics(phone);
  const tablet = await child(browser, running, 'Fern', false);
  network.quiet = false;
  const opened = phone.waitForEvent('load');
  await show('visible');
  await opened;
  await expect(phone.getByRole('alert')).toHaveText(/playing on another device/, {
    timeout: 15_000,
  });
  expect(await tablet.getByRole('alert').count()).toBe(0);
});

test('a phone that opens the game again by itself, after losing its graphics, does not take it either', async ({
  browser,
}, running) => {
  const phone = await child(browser, running, 'Fern');
  const { show } = await losesGraphics(phone);
  const tablet = await child(browser, running, 'Fern', false);
  const opened = phone.waitForEvent('load');
  await show('visible');
  await opened;
  await expect(phone.getByRole('alert')).toHaveText(/playing on another device/, {
    timeout: 15_000,
  });
  expect(await tablet.getByRole('alert').count()).toBe(0);
  // Reloading the page is a choice again.
  await phone.reload();
  await expect(tablet.getByRole('alert')).toHaveText(/playing on another device/, {
    timeout: 15_000,
  });
});
