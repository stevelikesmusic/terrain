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
