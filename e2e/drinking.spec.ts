/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import map from '../shared/world/valley.json' with { type: 'json' };
import { openSaves } from '../server/saves.ts';
import { realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// One look at the picture takes up to three seconds on a busy computer that draws without a graphics card.
const PATIENT = { timeout: 20_000 };
// On dry land, a step from the edge of a pond.
const pond = map.ponds[5] as (typeof map.ponds)[number];
const beside = { x: pond.x - pond.radius - 0.5, z: pond.z, heading: Math.PI / 2 };
const settings = { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 };

test('a thirsty child by the water drinks, with the button and with the key', async ({
  browser,
}, running) => {
  running.setTimeout(90_000);
  const server = await realServer();
  try {
    await linkFor(server.data, 'Fern');
    await server.kill();
    /** Puts Fern beside a pond with little water left, as if they had walked there. */
    const thirstyByTheRiver = () => {
      const saves = openSaves(server.data, settings);
      const player = saves.playerNamed('Fern') as string;
      saves.savePlaces(new Map([[player, beside]]));
      saves.saveWater(new Map([[player, { share: 0.1, thirst: 0 }]]));
      saves.close();
    };
    thirstyByTheRiver();
    await server.start();

    const context = await browser.newContext({ viewport: { width: 500, height: 400 } });
    const page = await context.newPage();
    await openWithLink(page, await linkFor(server.data, 'Fern', false), running);
    await drawn(page);
    const drop = page.getByRole('meter', { name: 'Water' });
    const left = async () => Number(await drop.getAttribute('aria-valuenow'));
    await expect(drop).toHaveClass(/low/, PATIENT);
    expect(await left()).toBeLessThanOrEqual(10);

    await page.getByRole('button', { name: 'Drink' }).click();
    await expect.poll(left, PATIENT).toBeGreaterThan(90);
    await expect(drop).not.toHaveClass(/low/);

    await page.context().close();
    await server.kill();
    thirstyByTheRiver();
    await server.start();
    const again = await (await browser.newContext()).newPage();
    await openWithLink(again, await linkFor(server.data, 'Fern', false), running);
    await drawn(again);
    await expect(again.getByRole('button', { name: 'Drink' })).toBeVisible(PATIENT);
    await again.keyboard.press('KeyE');
    await expect
      .poll(
        async () =>
          Number(await again.getByRole('meter', { name: 'Water' }).getAttribute('aria-valuenow')),
        PATIENT,
      )
      .toBeGreaterThan(90);
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});
