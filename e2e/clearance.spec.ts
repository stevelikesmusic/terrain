/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type * as Materials from '../client/testing/plant-materials.ts';
import { colorsAt, drawn } from '../client/testing/see.ts';

declare global {
  interface Window {
    materials: typeof Materials;
  }
}

test.use({ viewport: { width: 400, height: 300 } });

interface Look {
  kind: 'leaves' | 'low' | 'trunk' | 'bigleaf' | 'flowers' | 'mushrooms';
  /** How far ahead of the eye the block stands. */
  block?: number;
  /** Where the middle of a large creature is, to the side and ahead. */
  creature?: [aside: number, ahead: number] | undefined;
  /** A see-through trunk on the spot this far to the side of the block's own. */
  faded?: number | undefined;
}

/** Draws one large block of this material, seen from the middle of the world, with what the plants are told. */
async function block(page: Page, look: Look) {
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
    content: `${built[0]?.output[0].code}\nwindow.materials = { AmbientLight, Group, BoxGeometry, BufferAttribute, DataTexture, leafMaterial, lookThrough, Matrix4, many, newSight, openView, outlineOf, undergrowthMaterials, uniform, Vector3, woodMaterial };`,
  });
  await page.waitForFunction(() => window.materials, undefined, { timeout: 10_000 });
  await page.evaluate(async ({ kind, block = 10, creature, faded }) => {
    const m = window.materials;
    const white = new m.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const sight = m.newSight();
    const scene = {
      focus: m.uniform(new m.Vector3(0, -1000, 0)),
      time: m.uniform(0),
      sight,
    };
    m.lookThrough(
      sight,
      creature &&
        m.outlineOf({ x: creature[0], y: -4, z: -creature[1] }, 0, {
          back: -3,
          front: 3,
          // Wider than all the spots that are looked at.
          side: 8,
          top: 8,
        }),
      faded === undefined ? [] : [{ x: faded, z: -block, kept: 0.3 }],
    );
    const made = () => {
      if (kind === 'trunk') return m.woodMaterial(scene, white, true);
      if (kind === 'leaves' || kind === 'low')
        return m.leafMaterial(scene, 0xffffff, 0xffffff, 0, undefined, false, {
          low: kind === 'low',
        });
      const { bigleaf, flowers, capshroom } = m.undergrowthMaterials(scene);
      return { bigleaf, flowers: flowers[0], mushrooms: capshroom }[kind];
    };
    const material = made();
    const model = new m.BoxGeometry(20, 20, 0.2);
    const points = model.getAttribute('position').count;
    model.setAttribute('color', new m.BufferAttribute(new Float32Array(points * 3).fill(1), 3));
    const mesh = m.many(model, material, 1);
    mesh.setMatrixAt(0, new m.Matrix4().makeTranslation(0, 0, -block));
    mesh.geometry.getAttribute('window').array.set([0, 1, 0, -block]);
    mesh.count = 1;
    const part = { object: new m.Group().add(mesh, new m.AmbientLight(0xffffff, 3)) };
    const settings = { quality: 'low', showFrameRate: false, forceWebGL: true } as const;
    await m.openView(settings, [part], { onFrame() {}, onLost() {}, onError() {} });
  }, look);
  await drawn(page);
}

const SPOTS = Array.from({ length: 40 }, (_, i): [number, number] => [
  100 + (i % 8) * 25,
  100 + Math.floor(i / 8) * 25,
]);
/** How many of the spots, all in the middle of the block, show nothing of it. */
const bare = async (page: Page) =>
  (await colorsAt(page, ...SPOTS)).filter(({ red, green, blue }) => red + green + blue < 15).length;

/** Thinned, and still plainly there: a spot is the average of a small patch, so it gets darker. */
async function brightness(page: Page) {
  const colors = await colorsAt(page, ...SPOTS);
  return colors.reduce((sum, { red, green, blue }) => sum + red + green + blue, 0) / colors.length;
}

async function thinned(page: Page, look: Look) {
  await block(page, { ...look, creature: undefined, faded: undefined });
  const whole = await brightness(page);
  await block(page, look);
  return (await brightness(page)) / whole;
}

test('leaves in front of your creature are thinned, and still there', async ({ page }) => {
  const share = await thinned(page, { kind: 'leaves', creature: [0, 20] });
  expect(share).toBeGreaterThan(0.2);
  expect(share).toBeLessThan(0.55);
});

test('leaves behind or beside your creature stay whole', async ({ page }) => {
  expect(await thinned(page, { kind: 'leaves', creature: [0, 5] })).toBeCloseTo(1, 1);
  expect(await thinned(page, { kind: 'leaves', creature: [60, 20] })).toBeCloseTo(1, 1);
});

test('what grows low is never cleared for your creature', async ({ page }) => {
  expect(await thinned(page, { kind: 'low', creature: [0, 20] })).toBeCloseTo(1, 1);
});

test('big leaves that cover your creature are thinned, and still there', async ({ page }) => {
  const share = await thinned(page, { kind: 'bigleaf', creature: [0, 20] });
  expect(share).toBeGreaterThan(0.2);
  expect(share).toBeLessThan(0.55);
});

test('flowers and mushrooms in front of your creature stay whole', async ({ page }) => {
  expect(await thinned(page, { kind: 'flowers', creature: [0, 20] })).toBeCloseTo(1, 1);
  expect(await thinned(page, { kind: 'mushrooms', creature: [0, 20] })).toBeCloseTo(1, 1);
});

test('only the trunk that is in the way is see-through', async ({ page }) => {
  const share = await thinned(page, { kind: 'trunk', faded: 0 });
  expect(share).toBeGreaterThan(0.2);
  expect(share).toBeLessThan(0.5);
  expect(await thinned(page, { kind: 'trunk', faded: 5 })).toBeCloseTo(1, 1);
});

test('nothing right in front of the eye fills the screen, not even what grows low', async ({
  page,
}) => {
  await block(page, { kind: 'low', block: 0.5 });
  await expect.poll(() => bare(page)).toBe(SPOTS.length);
});
