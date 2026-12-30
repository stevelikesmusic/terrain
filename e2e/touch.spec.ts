/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type * as Materials from '../client/testing/plant-materials.ts';
import { colorsAt, drawn } from '../client/testing/see.ts';

declare global {
  interface Window {
    materials: typeof Materials;
    /** A creature is now this far to the side of the plant, a frame after it was last placed. */
    walk: (x: number) => Promise<void>;
  }
}

test.use({ viewport: { width: 400, height: 300 } });

/** Draws one tall upright plant ahead of the eye, after something has pressed the ground at this spot. */
async function plant(
  page: Page,
  pressedAt: [x: number, z: number] | undefined,
  { weight = 1, age = 0, calm = false } = {},
) {
  const built = (await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: 'client/testing/plant-materials.ts', formats: ['es'] },
    },
  })) as Rollup.RollupOutput[];
  await page.setContent('<style>body{margin:0;background:#000}</style><body></body>');
  await page.addScriptTag({
    type: 'module',
    content: `${built[0]?.output[0].code}\nwindow.materials = { AmbientLight, Group, BoxGeometry, BufferAttribute, leafMaterial, Matrix4, many, newTouch, openView, uniform, Vector3 };`,
  });
  await page.waitForFunction(() => window.materials, undefined, { timeout: 10_000 });
  await page.evaluate(
    async ({ pressedAt, weight, age, calm }) => {
      const m = window.materials;
      const touch = m.newTouch({ calm });
      window.walk = async (x) => {
        const at = { x, z: -10 };
        for (const layer of ['ground', 'body'] as const)
          touch.map.press({
            layer,
            from: at,
            to: at,
            fromRadius: 1,
            toRadius: 1,
            weight: 0.5,
            going: { x: 1, z: 0 },
          });
        touch.map.pass(1 / 60, { x: 0, z: -10 });
        touch.show({ x: 0, z: -10 });
        for (let i = 0; i < 2; i++) await new Promise((next) => requestAnimationFrame(next));
      };
      touch.map.pass(0, { x: 0, z: -10 });
      // Stood on for half a second, so that it gets all the way over, and then left alone for this long.
      for (let i = 0; pressedAt && i < 30; i++) {
        const [x, z] = pressedAt;
        for (const layer of ['ground', 'body'] as const)
          touch.map.press({
            layer,
            from: { x, z },
            to: { x, z },
            fromRadius: 1.5,
            toRadius: 1.5,
            weight,
          });
        touch.map.pass(1 / 60, { x: 0, z: -10 });
      }
      touch.map.pass(age, { x: 0, z: -10 });
      touch.show({ x: 0, z: -10 });
      const scene = { focus: m.uniform(new m.Vector3(0, -1000, 0)), time: m.uniform(0), touch };
      const material = m.leafMaterial(scene, 0xffffff, 0xffffff, 0, undefined, false, {
        low: true,
        gives: 'saplings',
      });
      const model = new m.BoxGeometry(2, 6, 0.2).translate(0, 3, 0);
      const points = model.getAttribute('position').count;
      model.setAttribute('color', new m.BufferAttribute(new Float32Array(points * 3).fill(1), 3));
      const mesh = m.many(model, material, 1);
      mesh.setMatrixAt(0, new m.Matrix4().makeTranslation(0, -3, -10));
      mesh.geometry.getAttribute('window').array.set([0, 1, 0, -10]);
      mesh.geometry.getAttribute('root').array.set([-3]);
      mesh.count = 1;
      const part = { object: new m.Group().add(mesh, new m.AmbientLight(0xffffff, 3)) };
      const settings = { quality: 'high', showFrameRate: false, forceWebGL: true } as const;
      await m.openView(settings, [part], { onFrame() {}, onLost() {}, onError() {} });
    },
    { pressedAt, weight, age, calm },
  );
  await drawn(page);
}

/** Where the top of the plant is while it stands upright. */
const lit = async (page: Page) => {
  const [top] = await colorsAt(page, [200, 90]);
  return (top?.red ?? 0) + (top?.green ?? 0) + (top?.blue ?? 0) > 15;
};

test('a plant bends away from what presses beside it', async ({ page }) => {
  await plant(page, [-0.7, -10]);
  await expect.poll(() => lit(page)).toBe(false);
});

test('a plant that nothing has touched stands upright', async ({ page }) => {
  await plant(page, undefined);
  await expect.poll(() => lit(page)).toBe(true);
  await plant(page, [8, -10]);
  await expect.poll(() => lit(page)).toBe(true);
});

/** How far from the left of the screen the plant begins, level with the upper part of it. */
async function leftEdge(page: Page) {
  const row = Array.from({ length: 150 }, (_, i): [number, number] => [60 + i * 2, 135]);
  const colors = await colorsAt(page, ...row);
  const first = colors.findIndex(({ red, green, blue }) => red + green + blue > 15);
  return first < 0 ? Number.NaN : (row[first]?.[0] ?? Number.NaN);
}

test('no plant jumps as a creature walks through it', async ({ page }) => {
  await plant(page, undefined);
  const edges: number[] = [];
  // Walks from one side of the plant to the other, a sixtieth of a second at a time.
  for (let i = 0; i < 120; i++) {
    await page.evaluate((x) => window.walk(x), -3 + i * 0.05);
    edges.push(await leftEdge(page));
  }
  const moved = edges.slice(1).map((edge, i) => Math.abs(edge - (edges[i] as number)));
  expect(Math.max(...edges) - Math.min(...edges)).toBeGreaterThan(20);
  expect(Math.max(...moved)).toBeLessThanOrEqual(10);
});

test('a plant let go of swings past upright, but not with reduced motion', async ({ page }) => {
  const pressed = { weight: 0.6, age: 0.55 };
  await plant(page, [-0.7, -10], { ...pressed, calm: true });
  const calm = await leftEdge(page);
  await plant(page, [-0.7, -10], pressed);
  // Swung back past upright, towards where it was pressed from.
  expect(calm - (await leftEdge(page))).toBeGreaterThanOrEqual(6);
});
