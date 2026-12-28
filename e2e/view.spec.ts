/// <reference lib="dom" />
import { expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type * as ViewParts from '../client/testing/view-parts.ts';
import type { Frame, Picture } from '../client/view/view.ts';

test.use({ viewport: { width: 800, height: 400 } });

type Spot = [x: number, y: number];

/** What a player sees at these spots: 'sky', 'ground' or something else. */
async function seenAt(page: Page, ...spots: Spot[]) {
  return (await colorsAt(page, ...spots)).map(({ red, green, blue }) => {
    if (blue > green + 20 && green > red + 20) return 'sky';
    if (green > blue + 20 && green > red + 10) return 'ground';
    return `red ${red}, green ${green}, blue ${blue}`;
  });
}

/** The average colors of small patches of the screen as a player sees them, from 0 to 255 each. */
async function colorsAt(page: Page, ...spots: Spot[]) {
  const picture = await page.screenshot({ scale: 'css' });
  return page.evaluate(
    async ({ png, places }) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${png}`)).blob(),
      );
      const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
      return places.map(([x, y]) => {
        context?.drawImage(bitmap, x - 3, y - 3, 6, 6, 0, 0, 1, 1);
        const [red = 0, green = 0, blue = 0] = context?.getImageData(0, 0, 1, 1).data ?? [];
        return { red, green, blue };
      });
    },
    { png: picture.toString('base64'), places: spots },
  );
}

const drawn = (page: Page) => page.locator('canvas[data-drawn]').waitFor();
const sizeOf = (page: Page) =>
  page.locator('canvas').evaluate((canvas) => {
    const { x, y, width, height } = canvas.getBoundingClientRect();
    return { x, y, width, height };
  });

// Where the hill, and the sky on both sides of it, are on a wide screen.
const HILLTOP: Spot = [322, 142];
const BESIDE_THE_HILL: Spot[] = [
  [116, 142],
  [640, 142],
];
const wholePicture = ['ground', 'sky', 'sky', 'ground'];
const picture = (page: Page) => seenAt(page, HILLTOP, ...BESIDE_THE_HILL, [600, 380]);

test('the game opens on a green hill under a blue sky', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  // The first frame can take a moment to reach the screen.
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  expect(await seenAt(page, [600, 20])).toEqual(['sky']);
});

test('the sun lights one side of the hill more than the other', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  const [away, towards] = await colorsAt(page, [200, 185], [440, 185]);
  expect(towards?.green).toBeGreaterThan((away?.green ?? 0) + 10);
});

test('a tall screen sees more of the world, not a thin slice', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto('/');
  await drawn(page);
  const spots: Spot[] = [
    [98, 325],
    [300, 325],
    [300, 500],
  ];
  await expect.poll(() => seenAt(page, ...spots)).toEqual(['ground', 'sky', 'ground']);
  expect(await seenAt(page, [300, 20])).toEqual(['sky']);
});

test('the picture fills the screen, also after the phone is turned', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  expect(await sizeOf(page)).toEqual({ x: 0, y: 0, width: 800, height: 400 });
  await page.setViewportSize({ width: 400, height: 800 });
  await expect.poll(() => sizeOf(page)).toEqual({ x: 0, y: 0, width: 400, height: 800 });
  // The drawing itself has turned too, instead of being stretched.
  const shape = await page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width / c.height);
  expect(shape).toBeCloseTo(0.5);
});

test('with ?fps, the screen shows a frame rate, what draws it and the quality', async ({
  page,
}) => {
  await page.goto('/?fps');
  const shown = page.getByLabel('Frame rate');
  await expect(shown).toHaveText(/[1-9]\d* fps/);
  await expect(shown).toHaveText(/WebGL2|WebGPU/);
  await expect(shown).toHaveText(/High/);
  await page.goto('/');
  await drawn(page);
  expect(await shown.count()).toBe(0);
});

test('switching to Low draws fewer pixels, and is remembered', async ({ page }) => {
  // As sharp as a phone's screen.
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 400,
    height: 200,
    deviceScaleFactor: 3,
    mobile: false,
  });
  const pixels = async () => {
    await drawn(page);
    return page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width * c.height);
  };
  await page.goto('/?fps');
  const onHigh = await pixels();
  await page.getByRole('button', { name: 'High' }).click();
  await expect(page.getByRole('button', { name: 'Low' })).toBeVisible();
  const onLow = await pixels();
  expect(onLow).toBeLessThan(onHigh);
  await page.reload();
  expect(await pixels()).toBe(onLow);
});

test('a device that cannot draw the game says so, instead of showing nothing', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
    Object.defineProperty(navigator, 'gpu', { value: undefined });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText(/cannot draw/);
});

/** Takes the graphics away, as phones do to pages in the background. */
const loseGraphics = (page: Page) =>
  page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
const hide = (page: Page, hidden: boolean) =>
  page.evaluate(
    (state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    },
    hidden ? 'hidden' : 'visible',
  );

test('after losing its graphics the game comes back, once someone is looking', async ({ page }) => {
  await page.goto('/');
  await drawn(page);
  await hide(page, true);
  let opened = 0;
  page.on('load', () => opened++);
  await loseGraphics(page);
  await page.waitForTimeout(500);
  expect(opened).toBe(0);
  await hide(page, false);
  await expect.poll(() => opened).toBe(1);
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('graphics that keep getting lost leave a message and a way back, not a loop', async ({
  page,
}) => {
  await page.goto('/');
  for (let loss = 0; loss < 3; loss++) {
    await drawn(page);
    const again = loss < 2 && page.waitForEvent('load');
    await loseGraphics(page);
    await again;
  }
  await expect(page.getByRole('alert')).toHaveText(/safe/);
  await page.getByRole('button', { name: 'Open the game again' }).click();
  await drawn(page);
  await expect.poll(() => picture(page)).toEqual(wholePicture);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('WebGPU that never answers is given up for WebGL2', async ({ page }) => {
  await page.addInitScript(() => {
    const gpu = { requestAdapter: () => new Promise(() => {}), getPreferredCanvasFormat: () => '' };
    Object.defineProperty(navigator, 'gpu', { value: gpu });
  });
  await page.goto('/?fps');
  await drawn(page);
  await expect(page.getByLabel('Frame rate')).toHaveText(/WebGL2/);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('a browser that refuses to remember anything still plays', async ({ page }) => {
  await page.addInitScript(() => {
    for (const storage of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, storage, {
        get() {
          throw new DOMException('Not allowed', 'SecurityError');
        },
      });
  });
  await page.goto('/');
  await drawn(page);
  expect(await page.getByRole('alert').count()).toBe(0);
  // Without a memory it cannot count, so it asks instead of risking a loop.
  await loseGraphics(page);
  await expect(page.getByRole('button', { name: 'Open the game again' })).toBeVisible();
});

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
