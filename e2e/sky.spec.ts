import { expect, type Page, test } from '@playwright/test';
import { colorsAt, drawn } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

test.beforeEach(({ page }, running) => signIn(page, running));

const SKY = [440, 80] as const;
const skyBlue = async (page: Page) => (await colorsAt(page, [...SKY]))[0]?.blue;

/** Stands between the page and its server, and may change or hold back what the server says. */
const changeMessages = (page: Page, change: (message: Record<string, unknown>) => unknown) =>
  page.routeWebSocket(/\/world/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((text) => {
      const changed = change(JSON.parse(String(text)));
      if (changed) socket.send(JSON.stringify(changed));
    });
  });

test("the sky follows the server's time and the server's days", async ({ page }) => {
  // The test server's day lasts an hour. This puts its clock two minutes into the night after.
  let ticksLater = 0;
  await changeMessages(page, (message) => {
    if (message.type === 'welcome') ticksLater = (3600 + 120) / (message.tickSeconds as number);
    if (message.type === 'world') message.tick = (message.tick as number) + ticksLater;
    return message;
  });
  // Not held still, unlike in the other tests.
  await page.goto('/?sky=server');
  await drawn(page);
  await expect.poll(() => skyBlue(page)).toBeLessThan(90);
});

test('a server that says nothing does not keep the game from opening, by daylight', async ({
  page,
}) => {
  await changeMessages(page, () => undefined);
  await page.goto('/?sky=server');
  await drawn(page);
  await expect.poll(() => skyBlue(page)).toBeGreaterThan(180);
});
