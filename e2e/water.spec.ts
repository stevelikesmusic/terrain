import { expect, type Page, test } from '@playwright/test';
import { colorsAt, drawn } from '../client/testing/see.ts';
import { letTheGameChoose, signIn } from '../server/testing/sign-in-page.ts';

// How it looks is for people to judge. These show that going under works, in both qualities, with nothing going wrong.
test.use({ viewport: { width: 800, height: 400 }, deviceScaleFactor: 0.25 });

/** The deepest water there is. */
const POOL = { x: 45, z: 150 };

/** Tells the page that its creature is at this place, whatever the server thinks. */
const standAt = (page: Page, place: { x: number; z: number }) =>
  page.routeWebSocket(/\/world/, (socket) => {
    const server = socket.connectToServer();
    let you: number | undefined;
    server.onMessage((text) => {
      const message = JSON.parse(String(text));
      if (message.type === 'welcome') you = message.you;
      for (const player of message.players ?? [])
        if (player.id === you) Object.assign(player, place);
      socket.send(JSON.stringify(message));
    });
  });

for (const quality of ['Low', 'High']) {
  test(`in ${quality}, the camera goes under water with a creature that is deep in it`, async ({
    page,
  }, running) => {
    // Without a graphics card, High takes long to get ready and to draw.
    running.setTimeout(300_000);
    const patient = { timeout: 90_000 };
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    await signIn(page, running);
    if (quality === 'High') await letTheGameChoose(page);
    await standAt(page, POOL);
    await page.goto('/');
    await drawn(page);
    await expect(page.locator('canvas')).toHaveAttribute('data-underwater', 'true', patient);
    // The top of the picture, where the sky was, is the color of water.
    await expect
      .poll(async () => {
        const [top] = await colorsAt(page, [600, 30]);
        return top && top.blue > top.red * 1.5 && top.green > top.red * 1.5;
      }, patient)
      .toBe(true);
    expect(problems).toEqual([]);
  });
}
