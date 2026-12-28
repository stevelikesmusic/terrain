/// <reference lib="dom" />
import { type Browser, expect, type Page, test } from '@playwright/test';
import { drawn, whereIs } from '../client/testing/see.ts';
import { type RealServer, realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

let server: RealServer;
test.beforeEach(async () => {
  server = await realServer();
});
test.afterEach(() => server.close());

/** A child at a device of their own, signed in and in the world. */
async function child(browser: Browser, nickname: string, isNew = true): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 600, height: 400 } });
  const page = await context.newPage();
  await openWithLink(page, await linkFor(server.data, nickname, isNew));
  await drawn(page);
  await expect.poll(() => whereIs(page, 'you')).toBeDefined();
  return page;
}

test('two children see each other walk', async ({ browser }) => {
  const [fern, moss] = await Promise.all([child(browser, 'Fern'), child(browser, 'Moss')]);
  // They start in the same place, so one goes ahead first.
  await fern.keyboard.down('KeyW');
  await expect.poll(() => whereIs(moss, 'friend')).toBeDefined();
  const near = await whereIs(moss, 'friend');
  await fern.waitForTimeout(1500);
  const far = await whereIs(moss, 'friend');
  await fern.keyboard.up('KeyW');
  // Further away looks smaller.
  expect(far?.size).toBeLessThan((near?.size ?? 0) * 0.7);

  // The other one follows, and the friend grows again.
  await moss.keyboard.down('KeyW');
  await moss.waitForTimeout(1000);
  await moss.keyboard.up('KeyW');
  expect((await whereIs(moss, 'friend'))?.size).toBeGreaterThan((far?.size ?? 0) * 1.2);
  // The camera stays with your own.
  const own = await whereIs(moss, 'you');
  expect(Math.abs((own?.x ?? 0) - 300)).toBeLessThan(40);

  await fern.close();
  await expect.poll(() => whereIs(moss, 'friend')).toBeUndefined();
});

test('when the server crashes and comes back, everyone goes on where they were', async ({
  browser,
}) => {
  const [fern, moss] = await Promise.all([child(browser, 'Fern'), child(browser, 'Moss')]);
  await fern.keyboard.down('KeyW');
  await fern.waitForTimeout(2500);
  await fern.keyboard.up('KeyW');
  // Saved every second.
  await fern.waitForTimeout(1500);
  const before = await whereIs(moss, 'friend');

  await server.kill();
  await expect(moss.getByRole('alert')).toHaveText(/Looking for Terrain/);
  await server.start();
  await expect(moss.getByRole('alert')).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => whereIs(moss, 'friend'), { timeout: 15_000 }).toBeDefined();
  const after = await whereIs(moss, 'friend');
  expect(Math.abs((after?.size ?? 0) - (before?.size ?? 0))).toBeLessThan(
    (before?.size ?? 0) * 0.1,
  );
  expect(after?.x).toBeCloseTo(before?.x ?? 0, -1);

  await fern.keyboard.down('KeyW');
  await expect
    .poll(async () => (await whereIs(moss, 'friend'))?.size)
    .toBeLessThan((after?.size ?? 0) * 0.8);
});

test('going on on another device ends the game on the first, which can take it back', async ({
  browser,
}) => {
  const first = await child(browser, 'Fern');
  const second = await child(browser, 'Fern', false);
  await expect(first.getByRole('alert')).toHaveText(/playing on another device/);
  // It stays that way, instead of the two taking turns.
  await first.waitForTimeout(2000);
  expect(await second.getByRole('alert').count()).toBe(0);
  await first.getByRole('button', { name: 'Play here' }).click();
  await expect(second.getByRole('alert')).toHaveText(/playing on another device/);
});
