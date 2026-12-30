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

/** Draws one large block, made of this material, with this share of the screen's speckle. */
async function block(
  page: Page,
  kind: 'wood' | 'leaves' | 'crown' | 'stem',
  share: [number, number],
  ahead = 10,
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
    content: `${built[0]?.output[0].code}\nwindow.materials = { AmbientLight, Group, BoxGeometry, BufferAttribute, DataTexture, leafMaterial, Matrix4, many, openView, stemMaterial, uniform, Vector3, woodMaterial };`,
  });
  await page.waitForFunction(() => window.materials, undefined, { timeout: 10_000 });
  await page.evaluate(
    async ({ kind, share, ahead }) => {
      const m = window.materials;
      const white = new m.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      white.needsUpdate = true;
      // No creature to clear the way to, and no wind.
      const scene = { focus: m.uniform(new m.Vector3(0, -1000, 0)), time: m.uniform(0) };
      const material =
        kind === 'wood'
          ? m.woodMaterial(scene, white)
          : kind === 'stem'
            ? m.stemMaterial(scene, white)
            : // A crown's leaves are cut out of a picture, which is done by another rule.
              m.leafMaterial(scene, 0xffffff, 0xffffff, 0, kind === 'crown' ? white : undefined);
      // Right at the eye it is thin, so that all of it is that near.
      const model = new m.BoxGeometry(20, 20, ahead < 1 ? 0.1 : 1);
      const points = model.getAttribute('position').count;
      // The plants' models carry their occlusion in the second part of each color.
      model.setAttribute('color', new m.BufferAttribute(new Float32Array(points * 3).fill(1), 3));
      const mesh = m.many(model, material, 1);
      mesh.setMatrixAt(0, new m.Matrix4().makeTranslation(0, 0, -ahead));
      mesh.geometry.getAttribute('window').array.set(share);
      mesh.count = 1;
      // Without a light, a lit material would be as black as nothing at all.
      const part = { object: new m.Group().add(mesh, new m.AmbientLight(0xffffff, 3)) };
      const settings = { quality: 'low', showFrameRate: false, forceWebGL: true } as const;
      await m.openView(settings, [part], { onFrame() {}, onLost() {}, onError() {} });
    },
    { kind, share, ahead },
  );
  await drawn(page);
}

const SPOTS = Array.from({ length: 40 }, (_, i): [number, number] => [
  100 + (i % 8) * 25,
  100 + Math.floor(i / 8) * 25,
]);
/** How many of the spots, all in the middle of the block, show nothing of it. */
const bare = async (page: Page) =>
  (await colorsAt(page, ...SPOTS)).filter(({ red, green, blue }) => red + green + blue < 15).length;

test('a trunk is drawn with a whole share of the screen, and not at all with none', async ({
  page,
}) => {
  await block(page, 'wood', [0, 1]);
  await expect.poll(() => bare(page)).toBe(0);
  await block(page, 'wood', [0, 0]);
  await expect.poll(() => bare(page)).toBe(SPOTS.length);
});

test('leaves are drawn with a whole share of the screen, and not at all with none', async ({
  page,
}) => {
  await block(page, 'leaves', [0, 1]);
  await expect.poll(() => bare(page)).toBe(0);
  await block(page, 'leaves', [0, 0]);
  await expect.poll(() => bare(page)).toBe(SPOTS.length);
});

test('leaves cut from a picture are drawn with a whole share, and not at all with none', async ({
  page,
}) => {
  await block(page, 'crown', [0, 1]);
  await expect.poll(() => bare(page)).toBe(0);
  await block(page, 'crown', [0, 0]);
  await expect.poll(() => bare(page)).toBe(SPOTS.length);
});

test("a sapling's stem is still drawn right at the eye, where neither leaves nor a trunk are", async ({
  page,
}) => {
  for (const kind of ['leaves', 'wood'] as const) {
    await block(page, kind, [0, 1], 0.25);
    await expect.poll(() => bare(page)).toBe(SPOTS.length);
  }
  await block(page, 'stem', [0, 1], 0.25);
  await expect.poll(() => bare(page)).toBeLessThan(SPOTS.length);
});
