/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import { foodPlantsOf } from '../shared/world/food-plants.ts';
import { theValley } from '../shared/world/valley.ts';
import { openSaves } from '../server/saves.ts';
import { realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// One look at the picture takes up to three seconds on a busy computer that draws without a graphics card.
const PATIENT = { timeout: 20_000 };
const plant = foodPlantsOf(theValley()).find(({ kind }) => kind === 'skyplum') as {
  x: number;
  z: number;
};
const beside = { x: plant.x - 1, z: plant.z, heading: Math.PI / 2 };
const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 };

test('a hungry child in front of a plant eats, with the button', async ({ browser }, running) => {
  running.setTimeout(90_000);
  const server = await realServer();
  try {
    await linkFor(server.data, 'Fern');
    await server.kill();
    // Puts Fern in front of a plant with little food left, as if they had walked there.
    const saves = openSaves(server.data, settings);
    const player = saves.playerNamed('Fern') as string;
    saves.savePlaces(new Map([[player, beside]]));
    saves.saveFood(new Map([[player, { share: 0.1, digesting: 0, hunger: 0 }]]));
    saves.close();
    await server.start();

    const context = await browser.newContext({ viewport: { width: 500, height: 400 } });
    const page = await context.newPage();
    await openWithLink(page, await linkFor(server.data, 'Fern', false), running);
    await drawn(page);
    const fruit = page.getByRole('meter', { name: 'Food' });
    const left = async () => Number(await fruit.getAttribute('aria-valuenow'));
    await expect(fruit).toHaveClass(/low/, PATIENT);
    await page.screenshot({ path: running.outputPath('hungry.png') });

    await page.getByRole('button', { name: 'Eat' }).click();
    await expect.poll(left, PATIENT).toBeGreaterThan(40);
    await expect(fruit).not.toHaveClass(/low/);
    await page.screenshot({ path: running.outputPath('fed.png') });
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});
