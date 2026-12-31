/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { colorsAt, drawn } from '../client/testing/see.ts';
import type * as InWater from '../client/testing/seen-in-water.ts';

declare global {
  interface Window {
    inWater: typeof InWater;
  }
}

test.use({ viewport: { width: 800, height: 400 } });

for (const quality of ['high', 'low'] as const)
  test(`in ${quality}, legs show through the water, but not through what stands in front of them`, async ({
    page,
  }) => {
    const built = (await build({
      configFile: false,
      logLevel: 'silent',
      build: {
        write: false,
        minify: false,
        lib: { entry: 'client/testing/seen-in-water.ts', formats: ['es'] },
      },
    })) as Rollup.RollupOutput[];
    await page.setContent('<body style="margin:0"></body>');
    const content = `${built[0]?.output[0].code}\nwindow.inWater = { showInWater };`;
    await page.addScriptTag({ type: 'module', content });
    await page.waitForFunction(() => window.inWater);
    await page.evaluate((chosen) => window.inWater.showInWater(chosen), quality);
    await drawn(page);
    const [leg, post, river] = await colorsAt(page, [330, 200], [485, 200], [330, 380]);
    // Orange through blue water, where the river itself is blue.
    expect(leg?.red).toBeGreaterThan((river?.red ?? 255) + 60);
    expect(river?.blue).toBeGreaterThan((river?.red ?? 255) + 60);
    expect(post).toEqual({ red: 255, green: 0, blue: 0 });
  });
