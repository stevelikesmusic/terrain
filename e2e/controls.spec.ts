/// <reference lib="dom" />
import { type CDPSession, expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type { Asked, Controls } from '../client/input/controls.ts';

declare global {
  interface Window {
    controls: Controls;
  }
}

test.setTimeout(10_000);
test.use({ hasTouch: true, viewport: { width: 800, height: 400 } });

let script: string;
test.beforeAll(async () => {
  const built = (await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: 'client/input/controls.ts', formats: ['es'] },
    },
  })) as Rollup.RollupOutput[];
  script = built[0]?.output[0].code ?? '';
});

// The page is taller than the screen, so that anything the controls fail to catch scrolls it.
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.setContent(
    '<body style="margin:0;height:3000px"><input style="position:fixed;z-index:1">' +
      '<main style="position:fixed;inset:0"></main></body>',
  );
  await page.addScriptTag({
    type: 'module',
    content: `${script}\nwindow.controls = new Controls(document.querySelector('main'));`,
  });
  await page.waitForFunction(() => window.controls);
});

/** Reads the controls as the game does, once in a frame. Browsers hold back finger moves until the next one. */
const asked = (page: Page): Promise<Asked> =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    return window.controls.read();
  });
const rounded = ({ right, forward, run }: Asked) => ({
  right: Number(right.toFixed(2)) + 0,
  forward: Number(forward.toFixed(2)) + 0,
  run,
});
const still = { right: 0, forward: 0, run: false };

type Finger = { id: number; x: number; y: number };
/** Says which fingers are on the screen now, as the screen itself would. */
async function touchscreen(page: Page) {
  const session: CDPSession = await page.context().newCDPSession(page);
  return (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    ...touchPoints: Finger[]
  ) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
}
const thumb = (x: number, y: number): Finger => ({ id: 1, x, y });
const otherThumb = (x: number, y: number): Finger => ({ id: 2, x, y });

const ways = [
  { keys: ['KeyW'], arrows: ['ArrowUp'], right: 0, forward: 1 },
  { keys: ['KeyS'], arrows: ['ArrowDown'], right: 0, forward: -1 },
  { keys: ['KeyA'], arrows: ['ArrowLeft'], right: -1, forward: 0 },
  { keys: ['KeyD'], arrows: ['ArrowRight'], right: 1, forward: 0 },
  { keys: ['KeyW', 'KeyD'], arrows: ['ArrowUp', 'ArrowRight'], right: 0.71, forward: 0.71 },
];
/** Goes every way by letters, by arrows and by thumb, stopping in between, and checks that all ask for the same. */
async function goEveryWay(page: Page, run: boolean) {
  const touch = await touchscreen(page);
  const push = run ? 90 : 30;
  for (const { keys, arrows, right, forward } of ways) {
    const wanted = { right, forward, run };
    for (const held of [keys, arrows]) {
      const all = run ? ['ShiftLeft', ...held] : held;
      for (const key of all) await page.keyboard.down(key);
      expect(rounded(await asked(page)), all.join('+')).toEqual(wanted);
      for (const key of all) await page.keyboard.up(key);
      expect(rounded(await asked(page)), `after ${all.join('+')}`).toEqual(still);
      expect(await page.evaluate(() => window.scrollY), 'the page stays put').toBe(0);
    }
    await touch('touchStart', thumb(150, 250));
    expect(rounded(await asked(page)), 'thumb landing').toEqual(still);
    await touch('touchMove', thumb(150 + right * push, 250 - forward * push));
    expect(rounded(await asked(page)), `thumb instead of ${keys.join('+')}`).toEqual(wanted);
    await touch('touchEnd');
    expect(rounded(await asked(page)), 'thumb lifted').toEqual(still);
  }
}

test('walking is the same by letters, by arrows and by thumb', async ({ page }) => {
  await goEveryWay(page, false);
});

test('running is the same by letters, by arrows and by thumb', async ({ page }) => {
  await goEveryWay(page, true);
});

test('a thumb at the edge of the stick does not flicker between walking and running', async ({
  page,
}) => {
  const touch = await touchscreen(page);
  const running = async (y: number) => {
    await touch('touchMove', thumb(150, y));
    return (await asked(page)).run;
  };
  await touch('touchStart', thumb(150, 250));
  let changes = 0;
  let before = false;
  for (let y = 230; y >= 150; y -= 5)
    for (const wobble of [0, 6, 0]) {
      const now = await running(y + wobble);
      if (now !== before) changes++;
      before = now;
    }
  expect(changes).toBe(1);
  expect(await running(240)).toBe(false);
});

test('a thumb that lands at the very edge of the screen can still run that way', async ({
  page,
}) => {
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(10, 250));
  await touch('touchMove', thumb(0, 250));
  expect(rounded(await asked(page))).toEqual({ right: -1, forward: 0, run: true });
});

test('dragging looks around by the same amount with a mouse and with a finger, and only once', async ({
  page,
}) => {
  await page.mouse.move(500, 200);
  await page.mouse.move(520, 200);
  expect((await asked(page)).look).toEqual({ right: 0, up: 0 });
  await page.mouse.down();
  await page.mouse.move(620, 150, { steps: 5 });
  const byMouse = await asked(page);
  await page.mouse.up();
  expect(byMouse.look.right).toBeGreaterThan(0);
  expect(byMouse.look.up).toBeCloseTo(byMouse.look.right / 2);
  expect((await asked(page)).look).toEqual({ right: 0, up: 0 });

  const touch = await touchscreen(page);
  await touch('touchStart', thumb(520, 200));
  await touch('touchMove', thumb(570, 175));
  await touch('touchMove', thumb(620, 150));
  const byFinger = await asked(page);
  await touch('touchEnd');
  expect(byFinger.look.right).toBeCloseTo(byMouse.look.right);
  expect(byFinger.look.up).toBeCloseTo(byMouse.look.up);
  expect(rounded(byFinger)).toEqual(still);
});

test('a mouse looks around from anywhere, and never moves the stick', async ({ page }) => {
  await page.mouse.move(150, 250);
  await page.mouse.down();
  await page.mouse.move(150, 150);
  const seen = await asked(page);
  expect(rounded(seen)).toEqual(still);
  expect(seen.look.up).toBeGreaterThan(0);
});

test('a drag let go of over something else, such as a menu, is over', async ({ page }) => {
  await page.mouse.move(500, 200);
  await page.mouse.down();
  await page.getByRole('textbox').hover();
  await page.mouse.up();
  await asked(page);
  await page.mouse.move(600, 250);
  expect((await asked(page)).look).toEqual({ right: 0, up: 0 });
});

test('one thumb moves while the other looks, and each lets go by itself', async ({ page }) => {
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(150, 250));
  await touch('touchMove', thumb(150, 220));
  await touch('touchStart', thumb(150, 220), otherThumb(600, 200));
  await touch('touchMove', thumb(150, 220), otherThumb(650, 200));
  const both = await asked(page);
  expect(rounded(both)).toEqual({ right: 0, forward: 1, run: false });
  expect(both.look.right).toBeGreaterThan(0);

  // The finger that is left out has been lifted.
  await touch('touchMove', thumb(150, 220));
  expect(rounded(await asked(page))).toEqual({ right: 0, forward: 1, run: false });
  await touch('touchEnd');
  expect(rounded(await asked(page))).toEqual(still);
});

test('a touch the phone takes away, as for a notification, stops the player', async ({ page }) => {
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(150, 250));
  await touch('touchMove', thumb(150, 160));
  expect((await asked(page)).forward).toBe(1);
  await touch('touchCancel');
  expect(rounded(await asked(page))).toEqual(still);
});

test('a key held while switching to something else does not stay held', async ({ page }) => {
  await page.keyboard.down('KeyW');
  expect((await asked(page)).forward).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect(rounded(await asked(page))).toEqual(still);
});

// A Mac never says that a key was let go while Command is down.
test('a browser shortcut does not move the player, or leave a key held', async ({ page }) => {
  await page.keyboard.down('KeyW');
  await page.keyboard.down('Meta');
  expect(rounded(await asked(page))).toEqual(still);
  await page.keyboard.down('KeyD');
  await page.keyboard.up('Meta');
  expect(rounded(await asked(page))).toEqual(still);
});

test('typing a name does not move the player', async ({ page }) => {
  const name = page.getByRole('textbox');
  await name.focus();
  await page.keyboard.down('KeyW');
  expect(rounded(await asked(page))).toEqual(still);
  await expect(name).toHaveValue('w');
});
