import { type Browser, expect, type Page, type TestInfo, test } from '@playwright/test';
import { changed, drawn } from '../client/testing/see.ts';
import { askForAdministratorLink } from '../server/commands.ts';
import { type RealServer, realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// Drawing without a graphics card costs time for every point of the screen.
const SMALL = { viewport: { width: 300, height: 200 } };

let server: RealServer;
// A page left open goes on drawing, and slows down every test after it.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
  await server.close();
});

async function child(
  browser: Browser,
  running: TestInfo,
  nickname: string,
  isNew = true,
  reducedMotion: 'reduce' | 'no-preference' = 'no-preference',
): Promise<Page> {
  const page = await (await browser.newContext({ ...SMALL, reducedMotion })).newPage();
  await openWithLink(page, await linkFor(server.data, nickname, isNew), running);
  await drawn(page);
  return page;
}

test('a child who is paused is asked to talk to the grown-up, at once', async ({
  browser,
}, running) => {
  server = await realServer();
  const fern = await child(browser, running, 'Fern');
  const administrator = await (await browser.newContext(SMALL)).newPage();
  const answer = await askForAdministratorLink(server.data);
  await administrator.goto('link' in answer ? answer.link : '');
  await administrator.getByRole('button', { name: 'Pause' }).click();
  await expect(fern.getByRole('status')).toHaveText(/ask the grown-up who runs Terrain/);
});

test('when the world is full, a child waits and gets in once someone leaves', async ({
  browser,
}, running) => {
  server = await realServer({ mostPlayers: 1 });
  const fern = await child(browser, running, 'Fern');
  const moss = await child(browser, running, 'Moss');
  await expect(moss.getByRole('alert')).toHaveText(/full/);
  await fern.close();
  await expect(moss.getByRole('alert')).toHaveCount(0, { timeout: 15_000 });
});

test('a connection that goes quiet without closing is noticed and replaced', async ({
  browser,
}, running) => {
  server = await realServer();
  const page = await (await browser.newContext(SMALL)).newPage();
  let connections = 0;
  await page.routeWebSocket('**/world*', (device) => {
    const isFirst = ++connections === 1;
    const world = device.connectToServer();
    let messages = 0;
    world.onMessage((message) => {
      // As on a phone that loses its network: nothing says so.
      if (!isFirst || ++messages < 30) device.send(message);
    });
  });
  await openWithLink(page, await linkFor(server.data, 'Fern'), running);
  await expect.poll(() => connections, { timeout: 15_000 }).toBe(2);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a question to the server that is never answered does not stop a device from joining again', async ({
  browser,
}, running) => {
  server = await realServer();
  const page = await (await browser.newContext(SMALL)).newPage();
  let connections = 0;
  await page.routeWebSocket('**/world*', (device) => {
    connections++;
    const world = device.connectToServer();
    if (connections === 1) setTimeout(() => device.close({ code: 1012 }), 1000);
    world.onMessage((message) => device.send(message));
  });
  await page.route('**/sky', () => {});
  await openWithLink(page, await linkFor(server.data, 'Fern'), running);
  await expect.poll(() => connections, { timeout: 15_000 }).toBe(2);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('while the game keeps trying, it says so once and not again at every try', async ({
  browser,
}, running) => {
  server = await realServer();
  const fern = await child(browser, running, 'Fern');
  let tries = 0;
  fern.on('requestfailed', (request) => {
    if (new URL(request.url()).pathname === '/sky') tries++;
  });
  await server.kill();
  const alert = fern.getByRole('alert');
  await expect(alert).toHaveText(/Looking for Terrain/);
  // A screen reader speaks each new message, so this has to stay the same one.
  const first = await alert.elementHandle();
  const already = tries;
  await expect.poll(() => tries, { timeout: 15_000 }).toBeGreaterThan(already + 1);
  await fern.waitForTimeout(1500);
  expect(await first?.evaluate((message) => message.isConnected)).toBe(true);
});

test('a device that was signed out while it was away gets the sign-in page', async ({
  browser,
}, running) => {
  server = await realServer();
  const fern = await child(browser, running, 'Fern');
  await server.kill();
  await expect(fern.getByRole('alert')).toBeVisible();
  await fern.context().clearCookies();
  await server.start();
  await expect(fern.getByRole('status')).toHaveText(/ask the grown-up who runs Terrain/, {
    timeout: 15_000,
  });
});

test('while the connection is lost, your creature stands still', async ({ browser }, running) => {
  server = await realServer();
  // The water moves on without the server. Asked for less motion, it holds still, and only the creature could move.
  const fern = await child(browser, running, 'Fern', true, 'reduce');
  await fern.keyboard.down('KeyD');
  await expect(async () => {
    const before = await fern.screenshot();
    await fern.waitForTimeout(200);
    expect(before.equals(await fern.screenshot())).toBe(false);
  }).toPass();
  // After a stall the server refuses some steps, and the creature glides back to where the server has it.
  await server.stall(1000);
  await fern.waitForTimeout(100);
  await server.kill();
  await expect(fern.getByRole('alert')).toBeVisible();
  // It goes no further, though the key is still down. The end of a glide can still change a few points, about 0.02% of
  // them. Walking on changes 11% or more in the first second, and sliding at 3 cm a second 0.15% in the two after it.
  const first = await fern.screenshot();
  await fern.waitForTimeout(1000);
  const second = await fern.screenshot();
  await fern.waitForTimeout(2000);
  const third = await fern.screenshot();
  // Kept with a failure, to see what moved.
  for (const [name, body] of Object.entries({ first, second, third }))
    await running.attach(name, { body, contentType: 'image/png' });
  expect(await changed(fern, first, second)).toBeLessThan(0.01);
  expect(await changed(fern, second, third)).toBeLessThan(0.001);
});

test('the longer the server is away, the less often a device tries', async ({
  browser,
}, running) => {
  server = await realServer();
  const fern = await child(browser, running, 'Fern');
  const tries: number[] = [];
  fern.on('requestfailed', (request) => {
    if (new URL(request.url()).pathname === '/sky') tries.push(performance.now());
  });
  await server.kill();
  await expect.poll(() => tries.length, { timeout: 25_000 }).toBe(4);
  const [first = 0, second = 0, third = 0, fourth = 0] = tries;
  expect(fourth - third).toBeGreaterThan(1.5 * (second - first));
});

test('of two devices that wait for a full world, the one opened last gets in', async ({
  browser,
}, running) => {
  server = await realServer({ mostPlayers: 1 });
  const fern = await child(browser, running, 'Fern');
  const phone = await child(browser, running, 'Moss');
  await expect(phone.getByRole('alert')).toHaveText(/full/);
  // By now the phone tries less often, so the tablet gets in first and the phone comes after it.
  await phone.waitForTimeout(3700);
  const tablet = await child(browser, running, 'Moss', false);
  await expect(tablet.getByRole('alert')).toHaveText(/full/);
  await fern.close();
  await expect(tablet.getByRole('alert')).toHaveCount(0, { timeout: 15_000 });
  await expect(phone.getByRole('alert')).toHaveText(/playing on another device/, {
    timeout: 15_000,
  });
  expect(await tablet.getByRole('alert').count()).toBe(0);
});
