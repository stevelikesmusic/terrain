/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { saveDesign } from '../shared/design/save.ts';
import { starter } from '../shared/design/starter.ts';
import { drawn, whereIs } from '../client/testing/see.ts';
import { realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';

// One look at the picture takes up to three seconds on a busy computer that draws without a graphics card.
const PATIENT = { timeout: 20_000 };
/** The one color that nothing in the valley has. */
const purple = {
  ...starter,
  color: { ...starter.color, base: '#a030e0', belly: '#a030e0', accent: '#a030e0' },
};

test('a player sees a friend as the creature they made, also after they made another', async ({
  browser,
}, running) => {
  running.setTimeout(120_000);
  const server = await realServer();
  try {
    const join = async (nickname: string) => {
      const context = await browser.newContext({ viewport: { width: 300, height: 200 } });
      const page = await context.newPage();
      await openWithLink(page, await linkFor(server.data, nickname), running);
      // Real bodies, where other tests show plain shapes.
      await page.addInitScript(() => localStorage.removeItem('body'));
      await page.reload();
      await drawn(page);
      return page;
    };
    const seesPurple = (page: Page) => whereIs(page, 'friend');
    // Fern is there first, so Moss starts beside them, on the left. A little ahead, no button is in front of them.
    const fern = await join('Fern');
    const moss = await join('Moss');
    await moss.keyboard.down('KeyW');
    await moss.waitForTimeout(500);
    await moss.keyboard.up('KeyW');
    expect(await seesPurple(fern)).toBeUndefined();

    const saved = await moss.request.put(`${server.address}/creature`, {
      headers: { origin: server.address },
      data: saveDesign(purple),
    });
    expect(saved.status()).toBe(200);
    await moss.reload();
    await expect.poll(() => seesPurple(fern), PATIENT).toBeDefined();
    // It is Moss whom Fern sees, since they are gone when Moss is.
    await moss.close();
    await expect.poll(() => seesPurple(fern), PATIENT).toBeUndefined();
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});
