import type { Page, TestInfo } from '@playwright/test';
import { keepDiary } from '../../client/testing/diary.ts';
import { linkFor } from './visit.ts';

let players = 0;

/**
 * Signs this browser in as a new player. It uses the link without opening the page for it, since that would draw the
 * whole game once more for every test. `e2e/sign-in.spec.ts` presses the buttons.
 */
export async function signIn(page: Page, running: TestInfo) {
  await keepDiary(page, running);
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
  await page.goto(link);
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForURL((url) => url.pathname === '/');
}

export const newLink = (nickname: string) => linkFor(process.env.SMOKE_DATA ?? '', nickname);
