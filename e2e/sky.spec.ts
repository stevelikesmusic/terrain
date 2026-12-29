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
  await expect.poll(() => skyBlue(page), PATIENT).toBeGreaterThan(180);
});

test('the low sun glints on the river without turning it white', async ({ page }) => {
  // Several readings of a large screen, which at two frames a second take longer than other tests may.
  test.slow();
  await page.setViewportSize({ width: 1000, height: 560 });
  // A tenth of the way through the test server's long day, with the camera turned to the east.
  await page.goto('/?sky=360');
  await drawn(page);
  /** The share of the river whose red, green and blue are all above `least`. */
  const brighterThan = async (least: number) => {
    const river = await page.screenshot({ clip: { x: 0, y: 250, width: 1000, height: 70 } });
    return page.evaluate(
      async ([png, above]) => {
        const bytes = Uint8Array.from(atob(png as string), (letter) => letter.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes]));
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
        context?.drawImage(bitmap, 0, 0);
        const { data = [] } = context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? {};
        let bright = 0;
        for (let i = 0; i < data.length; i += 4)
          if (Math.min(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) > (above as number))
            bright++;
        return bright / (data.length / 4);
      },
      [river.toString('base64'), least] as const,
    );
  };
  await page.mouse.move(700, 350);
  await page.mouse.down();
  await page.mouse.move(410, 350, { steps: 12 });
  await page.mouse.up();
  // The glint is there, so the camera has turned to the sun.
  await expect.poll(() => brighterThan(180), PATIENT).toBeGreaterThan(0.01);
  expect(await brighterThan(250)).toBeLessThan(0.01);
});
