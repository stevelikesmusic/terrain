// TEMPORARY, for one CI run: how fast a test machine draws at each scale. To be removed.
import { test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

test.describe.configure({ mode: 'serial' });

for (const scale of [1, 0.5])
  for (const [width, height] of [
    [1280, 720],
    [800, 400],
    [300, 200],
  ] as const)
    test(`probe ${width}x${height} at ${scale}`, async ({ browser }, running) => {
      const page = await (
        await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })
      ).newPage();
      await signIn(page, running);
      await page.goto('/');
      await drawn(page);
      await page.waitForTimeout(2000);
      const fps = await page.evaluate(
        () =>
          new Promise<number>((done) => {
            let frames = 0;
            const from = performance.now();
            const count = () => {
              frames++;
              const passed = performance.now() - from;
              if (passed < 5000) requestAnimationFrame(count);
              else done((frames * 1000) / passed);
            };
            requestAnimationFrame(count);
          }),
      );
      await page.context().close();
      console.log(`PROBE ${width}x${height} at ${scale}: ${fps.toFixed(1)} frames a second`);
    });
