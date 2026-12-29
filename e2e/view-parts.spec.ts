/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type * as ViewParts from '../client/testing/view-parts.ts';
import type { Frame, Picture } from '../client/view/view.ts';

declare global {
  interface Window {
    view: typeof ViewParts;
  }
}

/** Opens the view alone, on an empty page, so that a test can give it parts of its own. */
async function viewAlone(page: Page) {
  const built = (await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: 'client/testing/view-parts.ts', formats: ['es'] },
    },
  })) as Rollup.RollupOutput[];
  const script = built[0]?.output[0].code;
  await page.setContent('<body></body>');
  await page.addScriptTag({
    type: 'module',
    content: `${script}\nwindow.view = { Object3D, openView };`,
  });
  await page.waitForFunction(() => window.view, undefined, { timeout: 10_000 });
}

test('each part is set up once before the first frame, then told about every frame', async ({
  page,
}) => {
  await viewAlone(page);
  const { events, frames } = await page.evaluate(async () => {
    const { Object3D, openView } = window.view;
    const events: string[] = [];
    const frames: Pick<Frame, 'seconds' | 'quality'>[] = [];
    const object = new Object3D();
    const part = {
      object,
      async setup({ renderer, scene, quality }: Picture) {
        events.push(`setup ${quality}, ${renderer.initialized}, ${object.parent === scene}`);
        await new Promise((later) => setTimeout(later, 300));
        events.push('ready');
      },
      update({ seconds, quality, camera }: Frame) {
        if (frames.length === 0) events.push(`first frame, ${camera.type}`);
        frames.push({ seconds, quality });
      },
    };
    const settings = { quality: 'low', showFrameRate: false, forceWebGL: true } as const;
    await openView(settings, [part], { onFrame() {}, onLost() {}, onError() {} });
    while (frames.length < 20) await new Promise(requestAnimationFrame);
    return { events, frames };
  });
  expect(events).toEqual(['setup low, true, true', 'ready', 'first frame, PerspectiveCamera']);
  expect(new Set(frames.map(({ quality }) => quality))).toEqual(new Set(['low']));
  const passed = frames.reduce((total, { seconds }) => total + seconds, 0);
  expect(passed).toBeGreaterThan(0.1);
});

test('a part that fails while drawing is reported once, and drawing stops', async ({ page }) => {
  await viewAlone(page);
  const { errors, updates } = await page.evaluate(async () => {
    const { Object3D, openView } = window.view;
    const errors: string[] = [];
    let updates = 0;
    const part = {
      object: new Object3D(),
      update() {
        updates++;
        if (updates === 3) throw new Error('broken part');
      },
    };
    const settings = { quality: 'low', showFrameRate: false, forceWebGL: true } as const;
    await openView(settings, [part], {
      onFrame() {},
      onLost() {},
      onError: (error) => errors.push(String(error)),
    });
    await new Promise((later) => setTimeout(later, 1000));
    return { errors, updates };
  });
  expect(errors).toEqual(['Error: broken part']);
  expect(updates).toBe(3);
});

test('graphics lost while a part is still getting ready are reported, not left as an empty screen', async ({
  page,
}) => {
  await viewAlone(page);
  const { lost, frames } = await page.evaluate(async () => {
    const { Object3D, openView } = window.view;
    let [lost, frames] = [0, 0];
    const part = {
      object: new Object3D(),
      async setup({ renderer }: Picture) {
        const context = renderer.domElement.getContext('webgl2');
        context?.getExtension('WEBGL_lose_context')?.loseContext();
        await new Promise((later) => setTimeout(later, 300));
      },
    };
    const settings = { quality: 'low', showFrameRate: false, forceWebGL: true } as const;
    await openView(settings, [part], {
      onFrame: () => frames++,
      onLost: () => lost++,
      onError() {},
    });
    await new Promise((later) => setTimeout(later, 500));
    return { lost, frames };
  });
  expect(lost).toBe(1);
  expect(frames).toBe(0);
});
