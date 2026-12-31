/// <reference lib="dom" />
import { type CDPSession, expect, type Page, test } from '@playwright/test';
import { build, type Rollup } from 'vite';
import type { Asked, Controls, Move } from '../client/input/controls.ts';

declare global {
  interface Window {
    controls: Controls;
  }
}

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
  await page.setContent(
    '<body style="margin:0;height:3000px"><input style="position:fixed;z-index:1">' +
      '<main style="position:fixed;inset:0"></main></body>',
  );
  await page.addScriptTag({
    type: 'module',
    content: `${script}\nwindow.controls = new Controls(document.querySelector('main'));`,
  });
  await page.waitForFunction(() => window.controls, undefined, { timeout: 5000 });
});

/** Reads the controls as the game does, once in a frame. Browsers hold back finger moves until the next one. */
const asked = (page: Page): Promise<Asked> =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    return window.controls.read();
  });
const rounded = ({ right, forward, run }: Asked): Move => ({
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
  { letters: ['KeyW'], arrows: ['ArrowUp'], right: 0, forward: 1 },
  { letters: ['KeyS'], arrows: ['ArrowDown'], right: 0, forward: -1 },
  { letters: ['KeyA'], arrows: ['ArrowLeft'], right: -1, forward: 0 },
  { letters: ['KeyD'], arrows: ['ArrowRight'], right: 1, forward: 0 },
  { letters: ['KeyW', 'KeyD'], arrows: ['ArrowUp', 'ArrowRight'], right: 0.71, forward: 0.71 },
];
const everyWay = (run: boolean) => ways.map(({ right, forward }) => ({ right, forward, run }));

/** Goes every way with these keys, and returns what was asked for each time and after letting go. */
async function byKeys(page: Page, which: 'letters' | 'arrows', run: boolean) {
  const going: Move[] = [];
  const after: (Move & { scrolled: number })[] = [];
  for (const way of ways) {
    const keys = run ? ['ShiftLeft', ...way[which]] : way[which];
    for (const key of keys) await page.keyboard.down(key);
    going.push(rounded(await asked(page)));
    for (const key of keys) await page.keyboard.up(key);
    const scrolled = await page.evaluate(() => window.scrollY);
    after.push({ ...rounded(await asked(page)), scrolled });
  }
  return { going, after };
}

/** The same with a thumb, which lands, pushes and lifts. */
async function byThumb(page: Page, run: boolean) {
  const touch = await touchscreen(page);
  const push = run ? 90 : 30;
  const going: Move[] = [];
  const landedAndLifted: Move[] = [];
  for (const { right, forward } of ways) {
    await touch('touchStart', thumb(150, 250));
    landedAndLifted.push(rounded(await asked(page)));
    await touch('touchMove', thumb(150 + right * push, 250 - forward * push));
    going.push(rounded(await asked(page)));
    await touch('touchEnd');
    landedAndLifted.push(rounded(await asked(page)));
  }
  return { going, landedAndLifted };
}

test('letters and arrows walk and run every way, and stop without scrolling the page', async ({
  page,
}) => {
  const stopped = ways.map(() => ({ ...still, scrolled: 0 }));
  for (const run of [false, true]) {
    const asExpected = { going: everyWay(run), after: stopped };
    expect(await byKeys(page, 'letters', run)).toEqual(asExpected);
    expect(await byKeys(page, 'arrows', run)).toEqual(asExpected);
  }
});

test('a thumb walks and runs every way that keys can, and stops', async ({ page }) => {
  for (const run of [false, true]) {
    const { going, landedAndLifted } = await byThumb(page, run);
    expect(going).toEqual(everyWay(run));
    expect(landedAndLifted).toEqual(ways.flatMap(() => [still, still]));
  }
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

test('landing near an edge does nothing until the thumb pushes, and it can still push that way', async ({
  page,
}) => {
  const touch = await touchscreen(page);
  const landings = [];
  for (const [x, y] of [
    [20, 200],
    [5, 395],
    [150, 5],
  ] as const) {
    await touch('touchStart', thumb(x, y));
    landings.push(rounded(await asked(page)));
    await touch('touchEnd');
  }
  expect(landings).toEqual([still, still, still]);

  await touch('touchStart', thumb(30, 370));
  await touch('touchMove', thumb(0, 370));
  expect(rounded(await asked(page))).toEqual({ right: -1, forward: 0, run: true });
  await touch('touchMove', thumb(30, 400));
  expect(rounded(await asked(page))).toEqual({ right: 0, forward: -1, run: true });
  // The other way there is plenty of room, so it takes a whole push to run.
  await touch('touchMove', thumb(60, 370));
  expect(rounded(await asked(page))).toEqual({ right: 1, forward: 0, run: false });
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

/** One thumb walks forward and the other looks to the right. */
async function moveAndLook(page: Page) {
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(150, 250));
  await touch('touchMove', thumb(150, 220));
  await touch('touchStart', thumb(150, 220), otherThumb(600, 200));
  await touch('touchMove', thumb(150, 220), otherThumb(650, 200));
  return touch;
}
const walking = { right: 0, forward: 1, run: false };

test('one thumb moves while the other looks, and lifting the looking one keeps moving', async ({
  page,
}) => {
  const touch = await moveAndLook(page);
  const both = await asked(page);
  expect(rounded(both)).toEqual(walking);
  expect(both.look.right).toBeGreaterThan(0);

  await touch('touchEnd', otherThumb(650, 200));
  expect(rounded(await asked(page))).toEqual(walking);
  await touch('touchEnd', thumb(150, 220));
  expect(rounded(await asked(page))).toEqual(still);
});

test('lifting the moving thumb stops, and the other goes on looking', async ({ page }) => {
  const touch = await moveAndLook(page);
  await touch('touchEnd', thumb(150, 220));
  expect(rounded(await asked(page))).toEqual(still);
  await touch('touchMove', otherThumb(700, 200));
  expect((await asked(page)).look.right).toBeGreaterThan(0);
});

test('a second finger on the left does not take over the stick', async ({ page }) => {
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(150, 250));
  await touch('touchMove', thumb(150, 220));
  await touch('touchStart', thumb(150, 220), otherThumb(250, 150));
  await touch('touchMove', thumb(150, 220), otherThumb(250, 250));
  expect(rounded(await asked(page))).toEqual(walking);
});

test('turning the phone lets go of the stick until the thumb lands again', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(150, 650));
  await touch('touchMove', thumb(150, 560));
  expect((await asked(page)).run).toBe(true);
  await page.setViewportSize({ width: 800, height: 400 });
  expect(rounded(await asked(page))).toEqual(still);
  await touch('touchMove', thumb(150, 300));
  expect(rounded(await asked(page))).toEqual(still);
  await touch('touchEnd');
  await touch('touchStart', thumb(150, 250));
  await touch('touchMove', thumb(150, 220));
  expect(rounded(await asked(page))).toEqual(walking);
});

test('a touch the phone takes away, as for a notification, stops the player', async ({ page }) => {
  const touch = await touchscreen(page);
  await touch('touchStart', thumb(150, 250));
  await touch('touchMove', thumb(150, 160));
  expect((await asked(page)).forward).toBe(1);
  await touch('touchCancel');
  expect(rounded(await asked(page))).toEqual(still);
});

test('losing the screen lets go of everything, even if the browser never says so', async ({
  page,
}) => {
  // What the page hears when another window, tab or app takes over. A test cannot really switch away.
  const losses = {
    blur: () => {
      window.dispatchEvent(new Event('blur'));
    },
    hidden: () => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    },
    pagehide: () => {
      window.dispatchEvent(new Event('pagehide'));
    },
  };
  const touch = await touchscreen(page);
  for (const lose of Object.values(losses)) {
    await page.keyboard.down('KeyD');
    await touch('touchStart', thumb(150, 250));
    await touch('touchMove', thumb(150, 160));
    await touch('touchStart', thumb(150, 160), otherThumb(600, 200));
    expect((await asked(page)).run).toBe(true);
    await page.evaluate(lose);
    expect(rounded(await asked(page)), lose.name).toEqual(still);
    await touch('touchMove', thumb(150, 150), otherThumb(700, 200));
    expect(await asked(page), lose.name).toEqual({ ...still, look: { right: 0, up: 0 } });
    await touch('touchEnd');
    await page.keyboard.up('KeyD');
  }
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

test('a wheel, two keys and two fingers beside each other zoom, and walking while looking never does', async ({
  page,
}) => {
  /** How many times closer to look since the last time. */
  const closer = async () => {
    await asked(page);
    return page.evaluate(() => window.controls.closer());
  };
  await page.mouse.move(500, 200);
  await page.mouse.wheel(0, -100);
  expect(await closer()).toBeGreaterThan(1.1);
  expect(await closer()).toBe(1);
  await page.mouse.wheel(0, 100);
  expect(await closer()).toBeLessThan(0.9);
  await page.keyboard.press('+');
  expect(await closer()).toBeGreaterThan(1.1);
  await page.keyboard.press('-');
  expect(await closer()).toBeLessThan(0.9);

  // Two thumbs that move apart, one on the stick and the other looking around.
  const touch = await moveAndLook(page);
  await touch('touchMove', thumb(100, 220), otherThumb(750, 200));
  expect(await closer()).toBe(1);
  await touch('touchEnd');

  await asked(page);
  await touch('touchStart', thumb(550, 200));
  await touch('touchStart', thumb(550, 200), otherThumb(650, 200));
  await touch('touchMove', thumb(500, 200), otherThumb(700, 200));
  const pinched = await asked(page);
  expect(pinched).toEqual({ ...still, look: { right: 0, up: 0 } });
  expect(await closer()).toBeCloseTo(2);
  // The finger that stays looks around from where it is.
  await touch('touchEnd', otherThumb(700, 200));
  await touch('touchMove', otherThumb(720, 200));
  expect((await asked(page)).look.right).toBeCloseTo(0.1);
  expect(await closer()).toBe(1);
  await touch('touchEnd');
});
