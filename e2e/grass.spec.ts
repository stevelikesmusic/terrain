/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type * as Grass from '../client/testing/grass.ts';
import { colorsAt, drawn } from '../client/testing/see.ts';

declare global {
  interface Window {
    meadow: typeof Grass;
  }
}

test.use({ viewport: { width: 400, height: 300 } });

/** Draws a meadow ahead of and below the eye, after something has stood on this spot of it. */
async function meadow(page: Page, stoodAt: [x: number, z: number] | undefined, weight = 1) {
  const built = (await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: 'client/testing/grass.ts', formats: ['es'] },
    },
  })) as Rollup.RollupOutput[];
  await page.setContent('<style>body{margin:0;background:#000}</style><body></body>');
  await page.addScriptTag({
    type: 'module',
    content: `${built[0]?.output[0].code}\nwindow.meadow = { AmbientLight, BoxGeometry, BufferAttribute, DataTexture, DataUtils, Group, grass, HalfFloatType, newTouch, openView, RGFormat, uniform, Vector3 };`,
  });
  await page.waitForFunction(() => window.meadow, undefined, { timeout: 10_000 });
  await page.evaluate(
    async ({ stoodAt, weight }) => {
      const m = window.meadow;
      const touch = m.newTouch();
      const middle = { x: 0, z: -8 };
      touch.map.pass(0, middle);
      for (let i = 0; stoodAt && i < 30; i++) {
        const at = { x: stoodAt[0], z: stoodAt[1] };
        touch.map.press({ from: at, to: at, fromRadius: 5, toRadius: 5, weight });
        touch.map.pass(1 / 60, middle);
      }
      touch.show(middle);
      // Ground that is flat, two metres below the eye, and grassy all over.
      const level = Uint16Array.from([-2, 1, -2, 1, -2, 1, -2, 1], (v) =>
        m.DataUtils.toHalfFloat(v),
      );
      const ground = new m.DataTexture(level, 2, 2, m.RGFormat, m.HalfFloatType);
      ground.needsUpdate = true;
      const scene = { focus: m.uniform(new m.Vector3(0, 0, -8)), time: m.uniform(0), touch };
      const blade = new m.BoxGeometry(0.1, 1, 0.1).translate(0, 0.5, 0);
      const points = blade.getAttribute('position').count;
      blade.setAttribute('color', new m.BufferAttribute(new Float32Array(points * 3).fill(1), 3));
      const field = m.grass(
        scene,
        blade,
        1600,
        { tile: 8, inside: 0, tall: 1, cells: 1, edge: { scatter: 0, over: 0.1, inside: [0, 0] } },
        { texture: ground, side: 2, half: 1000, spacing: 2000 },
        false,
      );
      const object = new m.Group().add(...field.meshes, new m.AmbientLight(0xffffff, 3));
      const settings = { quality: 'low', showFrameRate: false, forceWebGL: true } as const;
      await m.openView(settings, [{ object }], { onFrame() {}, onLost() {}, onError() {} });
    },
    { stoodAt, weight },
  );
  await drawn(page);
}

/** Level with the tips of standing grass. */
const TIPS = Array.from({ length: 120 }, (_, i): [number, number] => [
  140 + (i % 30) * 4,
  172 + Math.floor(i / 30) * 4,
]);
const standing = async (page: Page) =>
  (await colorsAt(page, ...TIPS)).filter(({ red, green, blue }) => red + green + blue > 15).length;

test('grass lies flat where something stands on it, and stays up elsewhere', async ({ page }) => {
  await meadow(page, undefined);
  const whole = await standing(page);
  expect(whole).toBeGreaterThan(40);
  await meadow(page, [0, -8]);
  expect(await standing(page)).toBeLessThan(whole * 0.4);
  await meadow(page, [14, -8]);
  expect(await standing(page)).toBeGreaterThan(whole * 0.9);
});

/** Lower down, where grass that is only half laid still stands. */
const HALFWAY = Array.from({ length: 60 }, (_, i): [number, number] => [80 + i * 4, 196]);
const halfway = async (page: Page) =>
  (await colorsAt(page, ...HALFWAY)).filter(({ red, green, blue }) => red + green + blue > 15)
    .length;

test('a small creature lays grass as flat as a large one', async ({ page }) => {
  await meadow(page, [0, -8]);
  const underHeavy = await halfway(page);
  await meadow(page, [0, -8], 0.5);
  expect(await halfway(page)).toBeLessThanOrEqual(underHeavy + 2);
});
