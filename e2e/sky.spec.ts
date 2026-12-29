import { expect, type Page, test } from '@playwright/test';
import { colorsAt, drawn } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

test.beforeEach(({ page }, running) => signIn(page, running));

const SKY = [440, 80] as const;
/** A machine without a graphics card draws two frames a second, and reading its screen takes several. */
const PATIENT = { timeout: 20_000 };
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
  // The test server's day lasts an hour, and this is midnight after it. The time is set, not added to the
  // server's, which has run for as long as the tests before took: the night is short, and it would be day again.
  let tickSeconds = 0;
  await changeMessages(page, (message) => {
    if (message.type === 'welcome') tickSeconds = message.tickSeconds as number;
    if (message.type === 'world') message.tick = Math.round((3600 + 120) / tickSeconds);
    return message;
  });
  // Not held still, unlike in the other tests.
  await page.goto('/?sky=server');
  await drawn(page);
  await expect.poll(() => skyBlue(page), PATIENT).toBeLessThan(90);
  // The night sky, and not a screen with nothing on it.
  expect(await skyBlue(page)).toBeGreaterThan(30);
});

test('a server that says nothing does not keep the game from opening, by daylight', async ({
  page,
}) => {
  await changeMessages(page, () => undefined);
  await page.goto('/?sky=server');
  await drawn(page);
  // Silence is also a lost connection, so the game says it is looking, and darkens everything behind the words. A
  // slow computer can take that long to show the sky, so wait for the words and look past them.
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('alert').evaluate((notice) => notice.remove());
  await expect.poll(() => skyBlue(page), PATIENT).toBeGreaterThan(180);
});
