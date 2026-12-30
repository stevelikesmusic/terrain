/// <reference lib="dom" />
import { type Browser, expect, type Page, type TestInfo, test } from '@playwright/test';
import { drawn, whereIs } from '../client/testing/see.ts';
import { realServer } from '../server/testing/real-server.ts';
import { openWithLink, signIn } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// One look at the picture takes up to three seconds on a busy computer that draws without a graphics card.
const PATIENT = { timeout: 20_000 };
const PLAY = 'Play as this creature';
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Shows the real body, where other tests show plain shapes. */
const showBodies = (page: Page) => page.addInitScript(() => localStorage.removeItem('body'));
/** Purple is the one color to choose that nothing in the valley has, and no friend is here to be taken for it. */
const seesPurple = (page: Page) =>
  expect.poll(() => whereIs(page, 'friend'), PATIENT).toBeDefined();

/** One more device of this player, which has never seen the game. */
async function device(browser: Browser, running: TestInfo, link: string) {
  const context = await browser.newContext({ viewport: { width: 500, height: 400 } });
  const page = await context.newPage();
  await openWithLink(page, link, running);
  await showBodies(page);
  return page;
}

test('a player walks in the valley as the creature they made, also on another device after the server restarted', async ({
  browser,
}, running) => {
  running.setTimeout(90_000);
  const server = await realServer();
  try {
    const page = await device(browser, running, await linkFor(server.data, 'Fern'));
    await page.goto(new URL('/create', page.url()).href);
    await drawn(page);
    await press(page, 'Color');
    await press(page, 'Purple');
    await press(page, PLAY);
    await page.waitForURL((url) => url.pathname === '/');
    await seesPurple(page);
    const from = await whereIs(page, 'friend');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1000);
    await page.keyboard.up('KeyW');
    // The camera goes with it.
    const { x = 0 } = (await whereIs(page, 'friend')) ?? {};
    expect(Math.abs(x - (from?.x ?? 0))).toBeLessThan(40);
    await page.context().close();

    await server.kill();
    await server.start();
    const other = await device(browser, running, await linkFor(server.data, 'Fern', false));
    await other.reload();
    await drawn(other);
    await seesPurple(other);
    await other.goto(new URL('/create', other.url()).href);
    await drawn(other);
    await press(other, 'Color');
    await expect(other.getByRole('button', { name: 'Purple' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});

test('an unsaved creature stays with the player who made it when others use the same device', async ({
  browser,
}, running) => {
  running.setTimeout(90_000);
  const server = await realServer();
  try {
    const page = await device(browser, running, await linkFor(server.data, 'Fern'));
    const isPurple = async () => {
      await page.goto(new URL('/create', page.url()).href);
      await drawn(page);
      await press(page, 'Color');
      const purple = page.getByRole('button', { name: 'Purple' });
      return (await purple.getAttribute('aria-pressed')) === 'true';
    };
    expect(await isPurple()).toBe(false);
    await press(page, 'Purple');
    expect(await isPurple()).toBe(true);
    await openWithLink(page, await linkFor(server.data, 'Moss'), running);
    expect(await isPurple()).toBe(false);
    await press(page, 'Blue');
    await openWithLink(page, await linkFor(server.data, 'Fern', false), running);
    expect(await isPurple()).toBe(true);
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});

test.describe('while shaping', () => {
  test.beforeEach(async ({ page }, running) => {
    await signIn(page, running);
    await page.goto('/create');
    await drawn(page);
    await expect(page.getByRole('button', { name: 'Leg length 2' })).toBeVisible();
  });

  test('a creature stops growing before it is too big to play as', async ({ page }) => {
    const dot = page.getByRole('button', { name: 'Fatten the middle' });
    const box = await dot.boundingBox();
    const [x, y] = [(box?.x ?? 0) + 24, (box?.y ?? 0) + 24];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, 2, { steps: 5 });
    await expect(page.getByText("That's all it can grow.")).toBeVisible();
    await page.mouse.up();
    await press(page, PLAY);
    await page.waitForURL((url) => url.pathname === '/');
  });

  test('without the server, the creature is kept and the button can be pressed again', async ({
    page,
  }) => {
    await press(page, 'Color');
    await press(page, 'Purple');
    await page.route('/creature', (route) => route.abort());
    await press(page, PLAY);
    await expect(page.getByText("Terrain can't be reached. Press again")).toBeVisible();
    await page.unroute('/creature');
    await press(page, PLAY);
    await page.waitForURL((url) => url.pathname === '/');
  });

  test('on the smallest phone held sideways, the button to play covers no other button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    const boxes = await page.locator('.tools button, .zoom button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const { left, right, top, bottom } = button.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    );
    const play = await page.getByRole('button', { name: PLAY }).boundingBox();
    if (!play) throw new Error('There is no button to play');
    const covered = boxes.filter(
      ({ left, right, top, bottom }) =>
        left < play.x + play.width &&
        right > play.x &&
        top < play.y + play.height &&
        bottom > play.y,
    );
    expect(boxes).toHaveLength(10);
    expect(covered).toEqual([]);
    expect(play.height).toBeGreaterThanOrEqual(44);
  });

  test('a change made after coming back to the page as it was left is kept', async ({ page }) => {
    await press(page, 'Color');
    await press(page, 'Purple');
    // Some browsers bring a page back as it was when Back is pressed. Chrome loads it anew here, so the page is kept
    // from being left, and told that it came back.
    await page.route('/', (route) => route.fulfill({ status: 204 }));
    const saved = page.waitForResponse((answer) => answer.request().method() === 'PUT');
    await press(page, PLAY);
    expect((await saved).status()).toBe(200);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await press(page, 'Blue');
    await page.goto('/create');
    await drawn(page);
    await press(page, 'Color');
    await expect(page.getByRole('button', { name: 'Blue', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
