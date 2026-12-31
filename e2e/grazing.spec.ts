/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import { openSaves } from '../server/saves.ts';
import { realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// One look at the picture takes up to three seconds on a busy computer that draws without a graphics card.
const PATIENT = { timeout: 20_000 };
/** On the open ground where players start: grass, and no fruit anywhere near. */
const meadow = { x: 3.5, z: 3.5, heading: 0 };
const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 };

test('a hungry child with no fruit about eats grass, with the same button', async ({
  browser,
}, running) => {
  running.setTimeout(90_000);
  const server = await realServer();
  try {
    await linkFor(server.data, 'Fern');
    await server.kill();
    const saves = openSaves(server.data, settings);
    const player = saves.playerNamed('Fern') as string;
    saves.savePlaces(new Map([[player, meadow]]));
    saves.saveFood(new Map([[player, { share: 0.3, digesting: 0, hunger: 0 }]]));
    saves.close();
    await server.start();

    const context = await browser.newContext({ viewport: { width: 500, height: 400 } });
    const page = await context.newPage();
    await openWithLink(page, await linkFor(server.data, 'Fern', false), running);
    await drawn(page);
    const food = page.getByRole('meter', { name: 'Food' });
    const left = async () => Number(await food.getAttribute('aria-valuenow'));
    await expect.poll(left, PATIENT).toBeLessThan(31);

    await page.getByRole('button', { name: 'Eat' }).click();
    await expect.poll(left, PATIENT).toBeGreaterThan(34);
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});
