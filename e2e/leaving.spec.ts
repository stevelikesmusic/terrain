import { type Browser, expect, type Page, type TestInfo, test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import { askForAdministratorLink } from '../server/commands.ts';
import { type RealServer, realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

let server: RealServer;
test.afterEach(() => server.close());

async function child(browser: Browser, running: TestInfo, nickname: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await openWithLink(page, await linkFor(server.data, nickname), running);
  await drawn(page);
  return page;
}

test('a child who is paused is asked to talk to the grown-up, at once', async ({
  browser,
}, running) => {
  server = await realServer();
  const fern = await child(browser, running, 'Fern');
  const administrator = await (await browser.newContext()).newPage();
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
  const page = await (await browser.newContext()).newPage();
  let connections = 0;
  await page.routeWebSocket('**/world', (device) => {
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
  const page = await (await browser.newContext()).newPage();
  let connections = 0;
  await page.routeWebSocket('**/world', (device) => {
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
