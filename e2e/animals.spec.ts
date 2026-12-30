/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { drawn, whereIs } from '../client/testing/see.ts';
import { realServer } from '../server/testing/real-server.ts';
import { openWithLink } from '../server/testing/sign-in-page.ts';
import { linkFor } from '../server/testing/visit.ts';
import tuning from '../shared/tuning/tuning.json' with { type: 'json' };

const PURPLE = { base: '#a030e0', belly: '#a030e0', accent: '#a030e0' };

test('a player who starts in the valley sees animals ahead', async ({ browser }, running) => {
  running.setTimeout(90_000);
  // Where the herd grazes is chance, and far off it can be too small to find. In a home as small as the herd is wide, it
  // is always in the middle.
  const server = await realServer({ homeMetres: tuning.grazers.togetherMetres.value });
  try {
    const context = await browser.newContext({ viewport: { width: 800, height: 640 } });
    const page = await context.newPage();
    // Animals look like the valley, so on their way here they are painted in a color that nothing in it has.
    await page.routeWebSocket(/./, (socket) => {
      const real = socket.connectToServer();
      real.onMessage((text) => {
        const message = JSON.parse(String(text));
        for (const { creature } of message.animals ?? [])
          if (creature) Object.assign(creature.color, PURPLE);
        socket.send(JSON.stringify(message));
      });
    });
    await openWithLink(page, await linkFor(server.data, 'Fern'), running);
    // Real bodies, where other tests show plain shapes.
    await page.addInitScript(() => localStorage.removeItem('body'));
    await page.reload();
    await drawn(page);
    await expect.poll(() => whereIs(page, 'friend'), { timeout: 40_000 }).toBeDefined();
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});
