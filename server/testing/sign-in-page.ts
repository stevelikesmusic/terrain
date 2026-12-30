/// <reference lib="dom" />
import type { Page, TestInfo } from '@playwright/test';
import { keepDiary } from '../../client/testing/diary.ts';
import tuning from '../../shared/tuning/tuning.json' with { type: 'json' };
import { linkFor } from './visit.ts';

let players = 0;

/**
 * Signs this browser in as a new player. It uses the link without opening the page for it, since that would draw the
 * whole game once more for every test. `e2e/sign-in.spec.ts` presses the buttons.
 */
export async function signIn(page: Page, running: TestInfo) {
  await keepDiary(page, running);
  await atNoon(page);
  await drawLow(page);
  await showPlainShapes(page);
  await noPlants(page);
  const { origin, hash } = new URL(await newLink(`T${process.pid} ${++players}`));
  const answer = await page.request.post(`${origin}/sign-in`, {
    headers: { origin },
    data: { link: hash.slice(1) },
  });
  if (!answer.ok()) throw new Error(`Signing in was answered with ${answer.status()}`);
}

/** Opens the game with this link, as a child does. */
export async function openWithLink(page: Page, link: string, running: TestInfo) {
  await keepDiary(page, running);
  await atNoon(page);
  await drawLow(page);
  await showPlainShapes(page);
  await noPlants(page);
  await page.goto(link);
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForURL((url) => url.pathname === '/');
}

/**
 * Draws in Low, which costs far less without a graphics card, so that how High looks is not decided by what a test
 * machine can draw. A quality chosen in the game, or by the test, still stands. A test about High uses
 * `letTheGameChoose`.
 */
export const drawLow = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('quality')) localStorage.setItem('quality', 'low');
  });

/** As on a device where nobody has chosen a quality: with a mouse, the game then draws in High. */
export const letTheGameChoose = (page: Page) =>
  page.addInitScript(() => {
    // Only when the page first opens, so that what is chosen in the game afterwards is still there.
    if (sessionStorage.getItem('forgot quality')) return;
    sessionStorage.setItem('forgot quality', 'yes');
    localStorage.removeItem('quality');
  });

const PLANT_FILES = '**/plants/**';

/**
 * Keeps the plants from the game, by answering for their files with nothing, which logs no error. Drawing them without a graphics card
 * would make every test several times slower, and `e2e/plants.spec.ts` is the one that looks at them.
 */
const noPlants = (page: Page) => page.route(PLANT_FILES, (route) => route.fulfill({ body: '' }));

/** Lets the plants through again, from the next time the page is loaded. */
export const letPlantsArrive = (page: Page) => page.unroute(PLANT_FILES);

/**
 * Keeps the plants on their way until the returned function is called, so that one page can be looked at both without
 * them and with them. Takes the place of keeping them out.
 */
export async function holdPlants(page: Page) {
  const { promise, resolve: arrive } = Promise.withResolvers<void>();
  await letPlantsArrive(page);
  await page.route(PLANT_FILES, async (route) => {
    await promise;
    await route.continue();
  });
  return arrive;
}

/** The browser tests' server has the longest day allowed, so these are the times of its day. */
const DAY = tuning.sky.dayLightSeconds.max;
export const MIDDAY = DAY / 2;
export const AFTERNOON = DAY * 0.83;

/**
 * Holds the game's sky at midday, unless the address asks for another time. The tests look at colors, and would
 * otherwise see whatever time of day the server had reached.
 */
const atNoon = (page: Page) =>
  page.addInitScript((midday) => {
    const address = new URL(location.href);
    if (address.pathname !== '/' || address.searchParams.has('sky')) return;
    address.searchParams.set('sky', midday);
    history.replaceState(null, '', address);
  }, String(MIDDAY));

/** Creatures are plain shapes, which tests can tell from the ground by their color. Goes with the look-test creature. */
const showPlainShapes = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('body', 'capsule'));

export const newLink = (nickname: string) => linkFor(process.env.SMOKE_DATA ?? '', nickname);
