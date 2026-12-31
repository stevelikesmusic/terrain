import { expect, type Page, type TestInfo, test } from '@playwright/test';
import { colorsAt, drawn, type Spot } from '../client/testing/see.ts';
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

/** Opens the game with the creature in the deepest water. Returns what went wrong since. */
async function openInThePool(page: Page, running: TestInfo, quality: 'Low' | 'High') {
  // Without a graphics card, High takes long to get ready and to draw.
  running.setTimeout(300_000);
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
  // The creature floats, so the player looks up at it from below.
  await page.mouse.move(400, 380);
  await page.mouse.down();
  await page.mouse.move(400, 20, { steps: 6 });
  await page.mouse.up();
  return problems;
}

/** Whether the top of the picture, where the sky would be, is the color of water. */
const looksUnderWater = async (page: Page) => {
  const [top] = await colorsAt(page, [600, 30]);
  return top !== undefined && top.blue > top.red * 1.5 && top.green > top.red * 1.5;
};

const PATIENT = { timeout: 90_000 };

test('in Low, the camera goes under water with a creature that is deep in it', async ({
  page,
}, running) => {
  const problems = await openInThePool(page, running, 'Low');
  await expect(page.locator('canvas')).toHaveAttribute('data-underwater', 'true', PATIENT);
  await expect.poll(() => looksUnderWater(page), PATIENT).toBe(true);
  expect(problems).toEqual([]);
});

test('in High, the camera goes under water with a creature that is deep in it', async ({
  page,
}, running) => {
  const problems = await openInThePool(page, running, 'High');
  await expect(page.locator('canvas')).toHaveAttribute('data-underwater', 'true', PATIENT);
  await expect.poll(() => looksUnderWater(page), PATIENT).toBe(true);
  expect(problems).toEqual([]);
});

test('where less motion is asked for, the surface seen from below holds still', async ({
  page,
}, running) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await openInThePool(page, running, 'Low');
  await expect(page.locator('canvas')).toHaveAttribute('data-underwater', 'true', PATIENT);
  await expect.poll(() => looksUnderWater(page), PATIENT).toBe(true);
  // Points across the upper part of the picture, where only the surface and the water are.
  const above: Spot[] = Array.from({ length: 60 }, (_, i) => [
    220 + (i % 20) * 28,
    15 + Math.floor(i / 20) * 45,
  ]);
  // The camera comes to rest first.
  await page.waitForTimeout(3000);
  const first = await colorsAt(page, ...above);
  await page.waitForTimeout(1500);
  expect(await colorsAt(page, ...above)).toEqual(first);
  expect(problems).toEqual([]);
});
